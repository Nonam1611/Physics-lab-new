import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shield,
} from 'lucide-react';
import { compileAuthoringPackageToSimulation } from '../../../chemistry/reactionChamber/simulation/authoringAdapter';
import { evaluateSimulationFrame } from '../../../chemistry/reactionChamber/simulation/frameEvaluator';
import type {
  ChamberCameraState,
  ChamberViewSettings,
} from '../../../chemistry/reactionChamber/simulation/types';
import type {
  AuthoringAuditEntry,
  AuthoringRole,
  AuthoringWorkflowStatus,
  ReactionAuthoringPackage,
  ReactionVersionSnapshot,
} from '../../../chemistry/reactionChamber/authoring/types';
import { validateReactionAuthoringPackage } from '../../../chemistry/reactionChamber/authoring/validationEnginePart03';
import type { ReactionChamberDatabase } from '../../../chemistry/reactionChamber/types';
import { ReactionViewport25D } from '../ReactionViewport25D';
import { AuthoringTabsPartA } from './AuthoringTabsPartA';
import { AuthoringTabsPartB } from './AuthoringTabsPartB';
import { AuthoringTabValidationAndWorkflow } from './AuthoringTabValidationAndWorkflow';
import { type RoleStatusMap, RoleSessionModal } from './RoleSessionModal';

type StudioTab =
  | 'info'
  | 'equation'
  | 'conditions'
  | 'mechanism'
  | 'observations'
  | 'timeline'
  | 'validation';

interface AuthoringStudioPageProps {
  p1Db: ReactionChamberDatabase;
  onRefreshPublishedAndP1: () => Promise<void>;
}

const PREVIEW_CAMERA_DEFAULT: ChamberCameraState = {
  zoom: 0.78,
  panX: 0,
  panY: 0,
  tiltDeg: 10,
  yawDeg: 0,
};

const PREVIEW_VIEW_SETTINGS: ChamberViewSettings = {
  showLabels: true,
  showBonds: true,
  showCharges: true,
  showLonePairs: true,
  showSolvent: true,
  showObservations: true,
  showSpeciesHighlight: true,
  indicator: 'none',
  equationMode: 'molecular',
  playbackSpeed: 1,
};

const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: 'info', label: '01. Info & Participants' },
  { id: 'equation', label: '02. Equation Builder' },
  { id: 'conditions', label: '03. Conditions' },
  { id: 'mechanism', label: '04. Mechanism & Mapping' },
  { id: 'observations', label: '05. Observations & Colors' },
  { id: 'timeline', label: '06. 2.5D Timeline' },
  { id: 'validation', label: '07. Validation & Publish' },
];

export function AuthoringStudioPage({
  p1Db,
  onRefreshPublishedAndP1,
}: AuthoringStudioPageProps) {
  // Server-verified role & in-memory Bearer token (never persisted to localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<AuthoringRole>('VIEWER');
  const [actor, setActor] = useState<string>('viewer');
  const [rolesConfigured, setRolesConfigured] = useState<RoleStatusMap>({
    EDITOR: { configured: false, envManaged: false },
    REVIEWER: { configured: false, envManaged: false },
    ADMIN: { configured: false, envManaged: false },
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Authoring Registry State
  const [packages, setPackages] = useState<ReactionAuthoringPackage[]>([]);
  const [snapshots, setSnapshots] = useState<ReactionVersionSnapshot[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuthoringAuditEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | AuthoringWorkflowStatus>('ALL');
  const [selectedAuthoringId, setSelectedAuthoringId] = useState<string>('');
  const [workingDraft, setWorkingDraft] = useState<ReactionAuthoringPackage | null>(null);
  const [dirty, setDirty] = useState(false);

  // Studio UI controls
  const [activeTab, setActiveTab] = useState<StudioTab>('info');
  const [previewOpen, setPreviewOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Create / Import Inline Panels
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importP1Id, setImportP1Id] = useState(p1Db.reactions[0]?.id ?? '');

  // Live Part 02 Preview Viewport State
  const [previewCamera, setPreviewCamera] = useState<ChamberCameraState>(PREVIEW_CAMERA_DEFAULT);
  const [previewProgress, setPreviewProgress] = useState(0.5);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewClock, setPreviewClock] = useState(0);
  const [selAtomUid, setSelAtomUid] = useState<string | null>(null);
  const [selBondUid, setSelBondUid] = useState<string | null>(null);
  const [selMolUid, setSelMolUid] = useState<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const authHeaders = useCallback(
    (activeToken: string | null = token): HeadersInit => {
      const h: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeToken) h.Authorization = `Bearer ${activeToken}`;
      return h;
    },
    [token]
  );

  const loadAuthStatus = useCallback(
    async (activeToken: string | null = token) => {
      const res = await fetch('/api/chem/reaction-chamber/authoring/auth/status', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        role: AuthoringRole;
        actor: string;
        roles: RoleStatusMap;
      };
      setRole(data.role);
      setActor(data.actor);
      setRolesConfigured(data.roles);
    },
    [token]
  );

  const loadAuthoringState = useCallback(
    async (activeToken: string | null = token, focusAuthoringId?: string) => {
      const res = await fetch('/api/chem/reaction-chamber/authoring/state', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        role: AuthoringRole;
        actor: string;
        packages: ReactionAuthoringPackage[];
        snapshots: ReactionVersionSnapshot[];
        audit_logs: AuthoringAuditEntry[];
      };
      setRole(data.role);
      setActor(data.actor);
      setPackages(data.packages);
      setSnapshots(data.snapshots);
      setAuditLogs(data.audit_logs);

      const targetId =
        focusAuthoringId && data.packages.some((p) => p.authoring_id === focusAuthoringId)
          ? focusAuthoringId
          : selectedAuthoringId && data.packages.some((p) => p.authoring_id === selectedAuthoringId)
            ? selectedAuthoringId
            : data.packages[0]?.authoring_id ?? '';

      setSelectedAuthoringId(targetId);
      const selectedPkg = data.packages.find((p) => p.authoring_id === targetId) ?? null;
      setWorkingDraft(selectedPkg ? (JSON.parse(JSON.stringify(selectedPkg)) as ReactionAuthoringPackage) : null);
      setDirty(false);
    },
    [token, selectedAuthoringId]
  );

  useEffect(() => {
    void loadAuthStatus(null);
    void loadAuthoringState(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live preview playback loop
  useEffect(() => {
    if (!previewOpen) return;
    const step = (now: number) => {
      if (lastTickRef.current === null) lastTickRef.current = now;
      const dt = Math.min(0.08, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      setPreviewClock((c) => c + dt);
      if (previewPlaying) {
        setPreviewProgress((prev) => {
          const next = prev + dt / 14;
          if (next >= 1) {
            setPreviewPlaying(false);
            return 1;
          }
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(step);
    };
    lastTickRef.current = null;
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [previewOpen, previewPlaying]);

  const selectPackage = (pkg: ReactionAuthoringPackage) => {
    setSelectedAuthoringId(pkg.authoring_id);
    setWorkingDraft(JSON.parse(JSON.stringify(pkg)) as ReactionAuthoringPackage);
    setDirty(false);
    setBanner(null);
  };

  const liveValidationReport = useMemo(() => {
    if (!workingDraft) return null;
    return validateReactionAuthoringPackage(workingDraft, p1Db);
  }, [workingDraft, p1Db]);

  const previewSimulation = useMemo(() => {
    if (!previewOpen || !workingDraft) return null;
    return compileAuthoringPackageToSimulation(p1Db, workingDraft);
  }, [previewOpen, workingDraft, p1Db]);

  const previewFrame = useMemo(() => {
    if (!previewSimulation) return null;
    return evaluateSimulationFrame(previewSimulation, previewProgress, previewClock, 'none');
  }, [previewSimulation, previewProgress, previewClock]);

  const filteredPackages = useMemo(() => {
    if (statusFilter === 'ALL') return packages;
    return packages.filter((p) => p.workflow_status === statusFilter);
  }, [packages, statusFilter]);

  const canEditRole = role === 'EDITOR' || role === 'ADMIN';
  const isDraftEditable =
    canEditRole &&
    workingDraft !== null &&
    workingDraft.workflow_status !== 'PUBLISHED' &&
    workingDraft.workflow_status !== 'ARCHIVED';
  const readOnly = !isDraftEditable;

  const handleDraftChange = (
    updater: (prev: ReactionAuthoringPackage) => ReactionAuthoringPackage
  ) => {
    if (readOnly) return;
    setWorkingDraft((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/authoring/packages', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          reaction_name: newName.trim(),
          reaction_code: newCode.trim(),
        }),
      });
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Failed to create draft.' });
        return;
      }
      setNewName('');
      setNewCode('');
      setCreateOpen(false);
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Created draft "${data.package.info.reaction_name}" (${data.package.version}).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportP1 = async () => {
    if (!importP1Id) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/authoring/packages/import-p1', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ p1_reaction_id: importP1Id, as_new_copy: false }),
      });
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Failed to import Part 01 reaction.' });
        return;
      }
      setImportOpen(false);
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Imported editable draft from Part 01 (${data.package.info.reaction_code}).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloneToDraft = async (asNewReaction: boolean) => {
    if (!workingDraft) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/clone`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ as_new_reaction: asNewReaction }),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Unable to clone record.' });
        return;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Created editable draft ${data.package.info.reaction_code} (${data.package.version}).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!workingDraft || readOnly) return false;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}`,
        {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({ package: workingDraft }),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Save failed.' });
        return false;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({ kind: 'ok', text: `Saved draft ${data.package.info.reaction_code}.` });
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleRunValidation = async () => {
    if (!workingDraft) return;
    if (dirty && !readOnly) {
      const saved = await handleSaveDraft();
      if (!saved) return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/validate`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Validation request failed.' });
        return;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setActiveTab('validation');
      setBanner({
        kind: data.package.last_validation?.overall_status === 'FAILED' ? 'err' : 'ok',
        text: `Validation finished: ${data.package.last_validation?.overall_status ?? 'DONE'}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!workingDraft) return;
    if (dirty && !readOnly) {
      const saved = await handleSaveDraft();
      if (!saved) return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/submit`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        await loadAuthoringState(token, workingDraft.authoring_id);
        setBanner({ kind: 'err', text: data.error ?? 'Submission blocked by validation.' });
        return;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({ kind: 'ok', text: `Submitted ${data.package.info.reaction_code} to PENDING_REVIEW.` });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDecision = async (decision: 'approve' | 'reject', notes: string) => {
    if (!workingDraft) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/review`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ decision, notes }),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Review decision failed.' });
        return;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text:
          decision === 'approve'
            ? `Approved ${data.package.info.reaction_code} for publication.`
            : `Returned ${data.package.info.reaction_code} to DRAFT.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!workingDraft) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/publish`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Publication failed.' });
        return;
      }
      await onRefreshPublishedAndP1();
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Published ${data.package.info.reaction_code} v${data.package.version} to Part 01/02 Reaction Library.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!workingDraft) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/packages/${encodeURIComponent(
          workingDraft.authoring_id
        )}/archive`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Archive failed.' });
        return;
      }
      await onRefreshPublishedAndP1();
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Archived ${data.package.info.reaction_code} (${data.package.version}).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/chem/reaction-chamber/authoring/snapshots/${encodeURIComponent(snapshotId)}/restore`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { package?: ReactionAuthoringPackage; error?: string };
      if (!res.ok || !data.package) {
        setBanner({ kind: 'err', text: data.error ?? 'Restore snapshot failed.' });
        return;
      }
      await loadAuthoringState(token, data.package.authoring_id);
      setBanner({
        kind: 'ok',
        text: `Restored snapshot into new draft ${data.package.version}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col bg-[#040814] text-slate-100">
      {/* Authoring Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-[#050B1A] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400/12 px-3 py-1.5 font-mono text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/22 whitespace-nowrap"
          >
            <Shield className="h-3.5 w-3.5 text-cyan-300" />
            <span>
              Role: {role} ({actor})
            </span>
          </button>

          {workingDraft && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="font-semibold text-cyan-200">{workingDraft.info.reaction_code}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">v{workingDraft.version}</span>
              <span className="text-slate-500">·</span>
              <span
                className={
                  workingDraft.workflow_status === 'PUBLISHED'
                    ? 'text-emerald-400'
                    : workingDraft.workflow_status === 'VALIDATION_FAILED'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }
              >
                {workingDraft.workflow_status}
              </span>
              {dirty && <span className="text-amber-300">(Unsaved changes)</span>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workingDraft && !readOnly && (
            <button
              type="button"
              disabled={busy || !dirty}
              onClick={() => void handleSaveDraft()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-45 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Draft</span>
            </button>
          )}

          {workingDraft &&
            canEditRole &&
            (workingDraft.workflow_status === 'PUBLISHED' ||
              workingDraft.workflow_status === 'ARCHIVED') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloneToDraft(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 font-mono text-[11px] text-amber-100 hover:bg-amber-400/25 whitespace-nowrap"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                <span>Clone v{workingDraft.version} to Draft</span>
              </button>
            )}

          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[11px] whitespace-nowrap ${
              previewOpen
                ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-100'
                : 'border-cyan-500/25 bg-[#0A1224] text-slate-300'
            }`}
          >
            {previewOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{previewOpen ? 'Hide P2 Live Preview' : 'Show P2 Live Preview'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2 border-b px-4 py-2 font-mono text-[11px] ${
            banner.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {banner.kind === 'ok' ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Main 3-Pane Studio Layout */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Left Sidebar: Draft & Published Registry */}
        <aside className="w-full shrink-0 border-b border-cyan-500/20 bg-[#070E1F] p-3 lg:w-72 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Reaction Registry ({filteredPackages.length})
            </span>
            {canEditRole && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen((v) => !v);
                    setImportOpen(false);
                  }}
                  title="Create new reaction draft"
                  className="inline-flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-400/15 px-2 py-1 font-mono text-[10px] text-cyan-100 whitespace-nowrap"
                >
                  <FilePlus2 className="h-3 w-3" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportOpen((v) => !v);
                    setCreateOpen(false);
                  }}
                  title="Import reaction from Part 01"
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-[10px] text-slate-200 whitespace-nowrap"
                >
                  <Download className="h-3 w-3" />
                  <span>Import P1</span>
                </button>
              </div>
            )}
          </div>

          {createOpen && canEditRole && (
            <form
              onSubmit={handleCreateDraft}
              className="mb-3 space-y-2 rounded-lg border border-cyan-400/30 bg-[#040814] p-2.5 text-xs"
            >
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Code (e.g. RXN-08)"
                className="h-7 w-full rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-[11px] text-slate-100"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Reaction name"
                className="h-7 w-full rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-[11px] text-slate-100"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-7 w-full rounded bg-cyan-400 font-mono text-[11px] font-semibold text-[#040814]"
              >
                Create Draft
              </button>
            </form>
          )}

          {importOpen && canEditRole && (
            <div className="mb-3 space-y-2 rounded-lg border border-cyan-400/30 bg-[#040814] p-2.5 text-xs">
              <select
                value={importP1Id}
                onChange={(e) => setImportP1Id(e.target.value)}
                className="h-7 w-full rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-[11px] text-slate-100"
              >
                {p1Db.reactions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reaction_code}: {r.reaction_name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleImportP1()}
                className="h-7 w-full rounded bg-cyan-400 font-mono text-[11px] font-semibold text-[#040814]"
              >
                Import as Draft
              </button>
            </div>
          )}

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | AuthoringWorkflowStatus)
            }
            aria-label="Filter reactions by workflow status"
            className="mb-2.5 h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 font-mono text-[11px] text-slate-200"
          >
            <option value="ALL">All Statuses ({packages.length})</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PENDING_REVIEW">PENDING_REVIEW</option>
            <option value="APPROVED">APPROVED</option>
            <option value="VALIDATION_FAILED">VALIDATION_FAILED</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>

          <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
            {filteredPackages.map((item) => {
              const selected = item.authoring_id === workingDraft?.authoring_id;
              return (
                <button
                  key={item.authoring_id}
                  type="button"
                  onClick={() => selectPackage(item)}
                  className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-cyan-400 bg-cyan-500/12'
                      : 'border-cyan-500/15 bg-[#040814] hover:border-cyan-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="font-semibold text-cyan-300">{item.info.reaction_code}</span>
                    <span
                      className={
                        item.workflow_status === 'PUBLISHED'
                          ? 'text-emerald-400'
                          : item.workflow_status === 'VALIDATION_FAILED'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }
                    >
                      {item.workflow_status}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs font-medium text-slate-100">
                    {item.info.reaction_name}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-400">
                    v{item.version} · {item.declarative_stages.length} stages
                  </div>
                </button>
              );
            })}
          </div>

          {workingDraft && canEditRole && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCloneToDraft(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#040814] px-3 py-1.5 font-mono text-[11px] text-slate-200 hover:border-cyan-400/50"
            >
              <CopyPlus className="h-3.5 w-3.5 text-cyan-400" />
              <span>Duplicate as New Reaction</span>
            </button>
          )}
        </aside>

        {/* Center Studio Tabs */}
        <section className="flex min-w-0 flex-1 flex-col">
          {/* Sub-Tab Strip */}
          <div className="flex flex-wrap gap-1 border-b border-cyan-500/20 bg-[#070E1F] px-4 py-2 font-mono text-[11px]">
            {STUDIO_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-cyan-400 font-semibold text-[#040814]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-cyan-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {!workingDraft ? (
              <div className="rounded-xl border border-cyan-500/20 bg-[#070E1F] p-8 text-center text-xs text-slate-400">
                Select a reaction from the left registry or sign in as EDITOR / ADMIN to create a new
                reaction draft.
              </div>
            ) : activeTab === 'info' || activeTab === 'equation' || activeTab === 'conditions' ? (
              <AuthoringTabsPartA
                activeTab={activeTab}
                pkg={workingDraft}
                p1Db={p1Db}
                readOnly={readOnly}
                onChange={handleDraftChange}
              />
            ) : activeTab === 'mechanism' ||
              activeTab === 'observations' ||
              activeTab === 'timeline' ? (
              <AuthoringTabsPartB
                activeTab={activeTab}
                pkg={workingDraft}
                p1Db={p1Db}
                readOnly={readOnly}
                onChange={handleDraftChange}
              />
            ) : (
              liveValidationReport && (
                <AuthoringTabValidationAndWorkflow
                  pkg={workingDraft}
                  report={liveValidationReport}
                  role={role}
                  snapshots={snapshots}
                  auditLogs={auditLogs}
                  busy={busy}
                  onRunValidation={handleRunValidation}
                  onSubmitForReview={handleSubmitForReview}
                  onReviewDecision={handleReviewDecision}
                  onPublish={handlePublish}
                  onArchive={handleArchive}
                  onCloneToDraft={handleCloneToDraft}
                  onRestoreSnapshot={handleRestoreSnapshot}
                />
              )
            )}
          </div>
        </section>

        {/* Right Collapsible Live Part 02 Preview */}
        {previewOpen && workingDraft && previewSimulation && previewFrame && (
          <aside className="flex w-full shrink-0 flex-col border-t border-cyan-500/20 bg-[#050B1A] p-3 lg:w-[410px] lg:border-t-0 lg:border-l">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-cyan-300">
                Live Part 02 2.5D Preview
              </span>
              <span className="text-[10px] text-slate-400">
                {previewSimulation.overall_representation_status}
              </span>
            </div>

            <div className="h-[360px]">
              <ReactionViewport25D
                simulation={previewSimulation}
                frame={previewFrame}
                camera={previewCamera}
                onCameraChange={setPreviewCamera}
                onResetCamera={() => setPreviewCamera(PREVIEW_CAMERA_DEFAULT)}
                viewSettings={PREVIEW_VIEW_SETTINGS}
                selectedAtomUid={selAtomUid}
                selectedBondUid={selBondUid}
                selectedMoleculeUid={selMolUid}
                onSelectAtom={setSelAtomUid}
                onSelectBond={setSelBondUid}
                onSelectMolecule={setSelMolUid}
                clockSec={previewClock}
              />
            </div>

            {/* Compact Preview Scrubber */}
            <div className="mt-2.5 space-y-2 rounded-lg border border-cyan-500/20 bg-[#070E1F] p-2.5 text-[11px]">
              <div className="flex items-center justify-between gap-2 font-mono">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (previewProgress >= 0.995) setPreviewProgress(0);
                      setPreviewPlaying((p) => !p);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded bg-cyan-400 px-2.5 font-semibold text-[#040814]"
                  >
                    {previewPlaying ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPlaying(false);
                      setPreviewProgress(0);
                    }}
                    aria-label="Reset preview"
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-cyan-500/25 text-slate-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
                <span className="tabular-nums text-cyan-300">
                  {previewFrame.stage.stage_code} · {Math.round(previewProgress * 100)}%
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={previewProgress}
                onChange={(e) => {
                  setPreviewPlaying(false);
                  setPreviewProgress(Number(e.target.value));
                }}
                aria-label="Seek preview simulation timeline"
                className="w-full accent-cyan-400"
              />

              <div className="font-mono text-[10px] text-slate-400">
                {previewFrame.stage.title}: {previewFrame.stage.description}
              </div>
            </div>
          </aside>
        )}
      </div>

      <RoleSessionModal
        open={authModalOpen}
        currentRole={role}
        currentActor={actor}
        rolesConfigured={rolesConfigured}
        token={token}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={({ token: nextToken, role: nextRole, actor: nextActor }) => {
          setToken(nextToken);
          setRole(nextRole);
          setActor(nextActor);
          void loadAuthoringState(nextToken);
        }}
        onLogout={() => {
          const prev = token;
          setToken(null);
          setRole('VIEWER');
          setActor('viewer');
          if (prev) {
            void fetch('/api/chem/reaction-chamber/authoring/auth/logout', {
              method: 'POST',
              headers: { Authorization: `Bearer ${prev}` },
            });
          }
          void loadAuthoringState(null);
        }}
        onRefreshStatus={() => loadAuthStatus(token)}
      />
    </div>
  );
}
