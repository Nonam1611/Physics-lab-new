import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  CopyPlus,
  GitCompare,
  History,
  RotateCcw,
  Send,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import type {
  AuthoringAuditEntry,
  AuthoringRole,
  AuthoringValidationReport,
  ReactionAuthoringPackage,
  ReactionVersionSnapshot,
} from '../../../chemistry/reactionChamber/authoring/types';

interface AuthoringTabValidationAndWorkflowProps {
  pkg: ReactionAuthoringPackage;
  report: AuthoringValidationReport;
  role: AuthoringRole;
  snapshots: ReactionVersionSnapshot[];
  auditLogs: AuthoringAuditEntry[];
  busy: boolean;
  onRunValidation: () => Promise<void>;
  onSubmitForReview: () => Promise<void>;
  onReviewDecision: (decision: 'approve' | 'reject', notes: string) => Promise<void>;
  onPublish: () => Promise<void>;
  onArchive: () => Promise<void>;
  onCloneToDraft: (asNewReaction: boolean) => Promise<void>;
  onRestoreSnapshot: (snapshotId: string) => Promise<void>;
}

export function AuthoringTabValidationAndWorkflow({
  pkg,
  report,
  role,
  snapshots,
  auditLogs,
  busy,
  onRunValidation,
  onSubmitForReview,
  onReviewDecision,
  onPublish,
  onArchive,
  onCloneToDraft,
  onRestoreSnapshot,
}: AuthoringTabValidationAndWorkflowProps) {
  const [reviewNotes, setReviewNotes] = useState(pkg.review_notes ?? '');
  const [diffAId, setDiffAId] = useState<string>(snapshots[0]?.snapshot_id ?? '');
  const [diffBId, setDiffBId] = useState<string>(snapshots[1]?.snapshot_id ?? snapshots[0]?.snapshot_id ?? '');

  const rxnSnapshots = useMemo(
    () => snapshots.filter((s) => s.reaction_id === pkg.reaction_id),
    [snapshots, pkg.reaction_id]
  );

  const rxnAudits = useMemo(
    () => auditLogs.filter((a) => !a.reaction_id || a.reaction_id === pkg.reaction_id).slice(0, 25),
    [auditLogs, pkg.reaction_id]
  );

  const snapA = rxnSnapshots.find((s) => s.snapshot_id === diffAId) ?? rxnSnapshots[0];
  const snapB = rxnSnapshots.find((s) => s.snapshot_id === diffBId) ?? rxnSnapshots[1] ?? rxnSnapshots[0];

  const versionDiffRows = useMemo(() => {
    if (!snapA || !snapB) return [];
    const a = snapA.package_snapshot;
    const b = snapB.package_snapshot;
    const rows = [
      { field: 'Version', left: a.version, right: b.version },
      { field: 'Workflow Status', left: a.workflow_status, right: b.workflow_status },
      { field: 'Reaction Name', left: a.info.reaction_name, right: b.info.reaction_name },
      { field: 'Equation', left: a.equation.molecular_equation, right: b.equation.molecular_equation },
      {
        field: 'Participants',
        left: `${a.participants.length} (${a.participants.map((p) => p.formula).join(', ')})`,
        right: `${b.participants.length} (${b.participants.map((p) => p.formula).join(', ')})`,
      },
      { field: 'Mechanism Class', left: a.mechanism.classification, right: b.mechanism.classification },
      { field: 'Observations', left: `${a.observations.length}`, right: `${b.observations.length}` },
      { field: 'Declarative Stages', left: `${a.declarative_stages.length}`, right: `${b.declarative_stages.length}` },
    ];
    return rows.map((r) => ({ ...r, changed: r.left !== r.right }));
  }, [snapA, snapB]);

  const isEditorOrAdmin = role === 'EDITOR' || role === 'ADMIN';
  const isReviewerOrAdmin = role === 'REVIEWER' || role === 'ADMIN';
  const isAdmin = role === 'ADMIN';
  const isImmutable = pkg.workflow_status === 'PUBLISHED' || pkg.workflow_status === 'ARCHIVED';
  const failedPillars = report.pillars.filter((p) => !p.passed).length;

  return (
    <div className="space-y-5 text-xs">
      {/* Workflow Governance Bar */}
      <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
          <div>
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Publication Governance & Lifecycle Actions
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Current Status: <strong className="text-cyan-200">{pkg.workflow_status}</strong> ·
              Version: <strong className="text-cyan-200">v{pkg.version}</strong> · Active Role:{' '}
              <strong className="text-cyan-200">{role}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isEditorOrAdmin && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRunValidation()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3 py-1.5 font-mono text-[11px] text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Run 6-Pillar Validation</span>
                </button>

                {isImmutable ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onCloneToDraft(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 font-mono text-[11px] text-amber-100 hover:bg-amber-400/25 whitespace-nowrap"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                    <span>Clone to Next Draft Version</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || failedPillars > 0}
                    onClick={() => void onSubmitForReview()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-45 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit for Review</span>
                  </button>
                )}
              </>
            )}

            {isAdmin && pkg.workflow_status === 'APPROVED' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPublish()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] hover:bg-emerald-300 whitespace-nowrap"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>Publish to Reaction Library</span>
              </button>
            )}

            {isAdmin && pkg.workflow_status !== 'ARCHIVED' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onArchive()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-mono text-[11px] text-rose-200 hover:bg-rose-500/20 whitespace-nowrap"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Archive</span>
              </button>
            )}
          </div>
        </div>

        {/* Reviewer Panel */}
        {isReviewerOrAdmin && (pkg.workflow_status === 'PENDING_REVIEW' || pkg.workflow_status === 'DRAFT') && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
            <input
              type="text"
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Scientific review notes (evidence check, observation match, simplification accuracy)"
              className="h-8 min-w-[260px] flex-1 rounded border border-cyan-500/25 bg-[#070E1F] px-2.5 text-xs text-slate-100"
            />
            <button
              type="button"
              disabled={busy || failedPillars > 0}
              onClick={() => void onReviewDecision('approve', reviewNotes)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] disabled:opacity-45 whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Approve</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReviewDecision('reject', reviewNotes)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-mono text-[11px] text-rose-200 whitespace-nowrap"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Return to Draft</span>
            </button>
          </div>
        )}
      </section>

      {/* 6-Pillar Scientific Validation Report */}
      <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            6-Pillar Scientific Consistency Report · {report.overall_status}
          </h4>
          <span className="font-mono text-[11px] tabular-nums text-slate-300">
            Atoms Conserved: {report.atom_balance.conserved ? 'YES' : 'NO'} · Charge:{' '}
            {report.charge_balance.reactant_charge} → {report.charge_balance.product_charge}
          </span>
        </div>

        <div className="grid gap-2.5 md:grid-cols-2">
          {report.pillars.map((pl) => (
            <div
              key={pl.pillar}
              className={`rounded-lg border p-3 ${
                pl.passed
                  ? 'border-emerald-500/30 bg-[#040814]'
                  : 'border-rose-500/45 bg-rose-500/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-semibold text-slate-100">{pl.title}</span>
                <span className={pl.passed ? 'text-emerald-400' : 'text-rose-400'}>
                  {pl.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">{pl.summary}</p>
              {pl.errors.map((err, i) => (
                <p key={i} className="mt-1 font-mono text-[10px] text-rose-300">
                  • {err}
                </p>
              ))}
              {pl.warnings.map((w, i) => (
                <p key={i} className="mt-1 font-mono text-[10px] text-amber-300">
                  △ {w}
                </p>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Version Snapshot Comparison & Rollback */}
      <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            <GitCompare className="h-3.5 w-3.5" />
            <span>Version History & Field-Level Diff ({rxnSnapshots.length})</span>
          </div>

          {rxnSnapshots.length >= 1 && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <select
                value={snapA?.snapshot_id ?? ''}
                onChange={(e) => setDiffAId(e.target.value)}
                aria-label="Compare version A"
                className="h-7 rounded border border-cyan-500/25 bg-[#040814] px-2 text-slate-200"
              >
                {rxnSnapshots.map((s) => (
                  <option key={s.snapshot_id} value={s.snapshot_id}>
                    v{s.version} ({s.workflow_status})
                  </option>
                ))}
              </select>
              <span className="text-slate-400">vs</span>
              <select
                value={snapB?.snapshot_id ?? ''}
                onChange={(e) => setDiffBId(e.target.value)}
                aria-label="Compare version B"
                className="h-7 rounded border border-cyan-500/25 bg-[#040814] px-2 text-slate-200"
              >
                {rxnSnapshots.map((s) => (
                  <option key={s.snapshot_id} value={s.snapshot_id}>
                    v{s.version} ({s.workflow_status})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {versionDiffRows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="border-b border-cyan-500/15 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-1.5">Field</th>
                  <th className="px-3 py-1.5">v{snapA?.version}</th>
                  <th className="px-3 py-1.5">v{snapB?.version}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-500/10">
                {versionDiffRows.map((row) => (
                  <tr key={row.field} className={row.changed ? 'bg-amber-400/6' : ''}>
                    <td className="px-3 py-1.5 text-slate-400">{row.field}</td>
                    <td className="px-3 py-1.5 text-cyan-200">{row.left}</td>
                    <td className="px-3 py-1.5 text-slate-200">{row.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="max-h-44 space-y-1.5 overflow-y-auto">
          {rxnSnapshots.map((s) => (
            <div
              key={s.snapshot_id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-500/15 bg-[#040814] px-3 py-2 font-mono text-[11px]"
            >
              <div>
                <span className="font-semibold text-cyan-200">v{s.version}</span>{' '}
                <span className="text-slate-400">· {s.workflow_status} ·</span>{' '}
                <span className="font-sans text-slate-300">{s.note}</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRestoreSnapshot(s.snapshot_id)}
                  className="inline-flex items-center gap-1 rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-400/20 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Restore as Draft</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Audit History (Hidden for VIEWER) */}
      {role !== 'VIEWER' && (
        <section className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            <History className="h-3.5 w-3.5" />
            <span>Authoring Audit Log ({rxnAudits.length})</span>
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto font-mono text-[10px]">
            {rxnAudits.map((aud) => (
              <div
                key={aud.audit_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-500/10 bg-[#040814] px-2.5 py-1.5"
              >
                <span className="text-slate-300">
                  <strong className="text-cyan-300">{aud.role}</strong> ({aud.actor}) ·{' '}
                  {aud.action}: {aud.detail}
                </span>
                <span
                  className={
                    aud.outcome === 'success'
                      ? 'text-emerald-400'
                      : aud.outcome === 'denied'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }
                >
                  {aud.outcome.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
