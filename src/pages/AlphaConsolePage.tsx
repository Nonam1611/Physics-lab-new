import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  XCircle,
} from 'lucide-react';
import type {
  AlphaAuditEntry,
  AlphaJobStatus,
  AlphaModelRecord,
  AlphaPipelineConfig,
  AlphaStatus,
  AlphaTelemetryAggregate,
  AlphaVerificationRun,
} from '../alpha/types';

type AlphaTab = 'overview' | 'models' | 'inspector' | 'telemetry' | 'audit' | 'pipeline';

interface AuthStatusResponse {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
  actor: string | null;
}

interface OverviewResponse {
  counts: {
    total: number;
    passed: number;
    failed: number;
    warning: number;
    inconclusive: number;
    needsRetest: number;
    withAnalytical: number;
    withBeta: number;
  };
  sync: { total: number; changed: string[]; added: string[] };
  telemetrySummary: { observedModels: number; totalRuns: number; totalErrors: number };
  pipelineConfig: AlphaPipelineConfig;
  jobs: AlphaJobStatus[];
}

interface ModelListItem {
  catalog: {
    id: string;
    index: string;
    name: string;
    nameEn: string;
    category: string;
    categoryEn: string;
    visualMode: string;
  };
  record: AlphaModelRecord;
}

interface ModelDetailResponse {
  catalog: ModelListItem['catalog'];
  record: AlphaModelRecord;
  runs: AlphaVerificationRun[];
  referenceMeta: {
    analytical: { description: string; toleranceReason: string } | null;
    beta: { algorithmName: string; description: string } | null;
  };
}

interface AcceptanceReport {
  total: number;
  passed: number;
  failed: number;
  results: { id: string; name: string; passed: boolean; durationMs: number; detail: string }[];
}

function statusTone(status: AlphaStatus | string) {
  if (status === 'PASSED') return 'border-emerald-700/25 bg-emerald-50 text-emerald-800';
  if (status === 'FAILED') return 'border-red-700/25 bg-red-50 text-red-800';
  if (status === 'WARNING') return 'border-amber-700/25 bg-amber-50 text-amber-800';
  if (status === 'UNAVAILABLE' || status === 'SKIPPED')
    return 'border-border bg-muted/50 text-muted-foreground';
  return 'border-slate-400/40 bg-slate-100 text-slate-700';
}

export function AlphaConsolePage() {
  // Token kept strictly in React JS memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AlphaTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [models, setModels] = useState<ModelListItem[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('projectile');
  const [modelDetail, setModelDetail] = useState<ModelDetailResponse | null>(null);
  const [telemetry, setTelemetry] = useState<AlphaTelemetryAggregate[]>([]);
  const [regressions, setRegressions] = useState<AlphaVerificationRun[]>([]);
  const [auditLogs, setAuditLogs] = useState<AlphaAuditEntry[]>([]);
  const [pipelineCfg, setPipelineCfg] = useState<AlphaPipelineConfig | null>(null);
  const [acceptanceReport, setAcceptanceReport] = useState<AcceptanceReport | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AlphaStatus | 'RETEST'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Per-model config draft in inspector
  const [cfgRepeatRuns, setCfgRepeatRuns] = useState<number>(5);
  const [cfgAbsTol, setCfgAbsTol] = useState<number>(0.01);
  const [cfgRelTol, setCfgRelTol] = useState<number>(0.01);
  const [cfgBetaTol, setCfgBetaTol] = useState<number>(0.025);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      if (res.status === 401) {
        setToken(null);
        throw new Error('Session expired or unauthorized');
      }
      return res;
    },
    [token]
  );

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/alpha/auth/status');
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        setBackendUnavailable(true);
        return;
      }
      const data = (await res.json()) as AuthStatusResponse;
      setAuthStatus(data);
      setBackendUnavailable(false);
    } catch {
      setBackendUnavailable(true);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  const loadConsoleData = useCallback(async () => {
    if (!token) return;
    try {
      const [ovRes, modRes, telRes, regRes, audRes, cfgRes] = await Promise.all([
        authFetch('/api/alpha/overview'),
        authFetch('/api/alpha/models'),
        authFetch('/api/alpha/telemetry'),
        authFetch('/api/alpha/regressions'),
        authFetch('/api/alpha/audit'),
        authFetch('/api/alpha/config'),
      ]);
      const [ov, mod, tel, reg, aud, cfg] = await Promise.all([
        ovRes.json() as Promise<OverviewResponse>,
        modRes.json() as Promise<{ items: ModelListItem[] }>,
        telRes.json() as Promise<{ aggregates: AlphaTelemetryAggregate[] }>,
        regRes.json() as Promise<{ items: AlphaVerificationRun[] }>,
        audRes.json() as Promise<{ entries: AlphaAuditEntry[] }>,
        cfgRes.json() as Promise<{ config: AlphaPipelineConfig }>,
      ]);
      setOverview(ov);
      setModels(mod.items);
      setTelemetry(tel.aggregates);
      setRegressions(reg.items);
      setAuditLogs(aud.entries);
      setPipelineCfg(cfg.config);
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Failed to load Alpha telemetry');
    }
  }, [authFetch, token]);

  const loadModelDetail = useCallback(
    async (id: string) => {
      if (!token || !id) return;
      try {
        const res = await authFetch(`/api/alpha/models/${encodeURIComponent(id)}`);
        if (!res.ok) return;
        const data = (await res.json()) as ModelDetailResponse;
        setModelDetail(data);
        setCfgRepeatRuns(data.record.config.repeatRuns);
        setCfgAbsTol(data.record.config.tolerances.absTol);
        setCfgRelTol(data.record.config.tolerances.relTol);
        setCfgBetaTol(data.record.config.tolerances.betaRelTol);
      } catch {
        // Ignore transient detail fetch error
      }
    },
    [authFetch, token]
  );

  useEffect(() => {
    if (token) {
      void loadConsoleData();
    }
  }, [token, loadConsoleData]);

  useEffect(() => {
    if (token && selectedModelId) {
      void loadModelDetail(selectedModelId);
    }
  }, [token, selectedModelId, loadModelDetail]);

  // Poll active jobs automatically while a batch job is running
  const activeJob = overview?.jobs.find((j) => j.status === 'running');
  useEffect(() => {
    if (!token || !activeJob) return;
    const id = setInterval(() => {
      void loadConsoleData();
    }, 900);
    return () => clearInterval(id);
  }, [token, activeJob, loadConsoleData]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 8) {
      setAuthError('Passcode must be at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/alpha/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Setup failed');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      setToken(data.token);
      await checkAuthStatus();
    } catch {
      setAuthError('Network error while setting up credentials');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/alpha/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      setPasscode('');
      setToken(data.token);
    } catch {
      setAuthError('Network error during sign-in');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch('/api/alpha/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setOverview(null);
    setModels([]);
    setModelDetail(null);
  };

  const handleStartBatch = async (kind: 'batch' | 'changed') => {
    setBusyAction(kind);
    setBannerMsg(null);
    try {
      const res = await authFetch('/api/alpha/verify-batch', {
        method: 'POST',
        body: JSON.stringify({ kind }),
      });
      const data = await res.json();
      setBannerMsg(
        data.deduplicated
          ? `Job ${data.job.jobId} is already in progress.`
          : `Started ${kind} verification job for ${data.job.total} model(s).`
      );
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifySingle = async (id: string) => {
    setBusyAction(`verify_${id}`);
    setBannerMsg(null);
    try {
      const res = await authFetch(`/api/alpha/verify/${encodeURIComponent(id)}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg(data.error || 'Verification failed');
      } else {
        setBannerMsg(`Verified ${id}: ${data.run.finalVerdict} (confidence ${data.run.referenceCoverage.confidenceScore}%)`);
      }
      await Promise.all([loadConsoleData(), loadModelDetail(id)]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    await authFetch(`/api/alpha/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
    await loadConsoleData();
  };

  const handleRunAcceptance = async () => {
    setBusyAction('acceptance');
    try {
      const res = await authFetch('/api/alpha/acceptance-run', { method: 'POST' });
      const report = (await res.json()) as AcceptanceReport;
      setAcceptanceReport(report);
      setBannerMsg(`Acceptance suite finished: ${report.passed}/${report.total} passed.`);
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveModelConfig = async () => {
    if (!modelDetail) return;
    setBusyAction('save_model_cfg');
    try {
      await authFetch(`/api/alpha/models/${encodeURIComponent(modelDetail.catalog.id)}/config`, {
        method: 'PATCH',
        body: JSON.stringify({
          repeatRuns: cfgRepeatRuns,
          tolerances: {
            absTol: cfgAbsTol,
            relTol: cfgRelTol,
            betaRelTol: cfgBetaTol,
          },
        }),
      });
      setBannerMsg(`Updated verification thresholds for ${modelDetail.catalog.id}.`);
      await Promise.all([loadConsoleData(), loadModelDetail(modelDetail.catalog.id)]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePipelineConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipelineCfg) return;
    setBusyAction('save_pipeline');
    try {
      const res = await authFetch('/api/alpha/config', {
        method: 'PATCH',
        body: JSON.stringify(pipelineCfg),
      });
      const data = await res.json();
      setPipelineCfg(data.config);
      setBannerMsg('Pipeline budget & scheduler settings saved.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(models.map((m) => m.catalog.categoryEn)))],
    [models]
  );

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((item) => {
      if (statusFilter === 'RETEST' && !item.record?.needsRetest) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'RETEST' && item.record?.status !== statusFilter)
        return false;
      if (categoryFilter !== 'ALL' && item.catalog.categoryEn !== categoryFilter) return false;
      if (q) {
        const hay = `${item.catalog.id} ${item.catalog.index} ${item.catalog.nameEn} ${item.catalog.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [models, searchQuery, statusFilter, categoryFilter]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; passed: number; failed: number; warning: number; inconclusive: number }>();
    for (const m of models) {
      const key = m.catalog.categoryEn;
      const cur = map.get(key) ?? { total: 0, passed: 0, failed: 0, warning: 0, inconclusive: 0 };
      cur.total++;
      if (m.record?.status === 'PASSED') cur.passed++;
      else if (m.record?.status === 'FAILED') cur.failed++;
      else if (m.record?.status === 'WARNING') cur.warning++;
      else cur.inconclusive++;
      map.set(key, cur);
    }
    return Array.from(map.entries());
  }, [models]);

  if (backendUnavailable) {
    return (
      <main className="min-h-screen bg-background px-6 py-20 text-foreground">
        <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-8">
          <div className="flex items-center gap-3 text-amber-800">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="font-display text-2xl font-medium">Alpha Administration Server Required</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The automated physics verification engine runs on the isolated Express administration server
            (<code className="font-mono text-foreground">server.ts</code>). Start the full server runtime or verify access to{' '}
            <code className="font-mono text-foreground">/api/alpha/*</code>.
          </p>
          <a
            href="#/"
            className="mt-6 inline-flex items-center rounded-md border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            Return to Physics Lab
          </a>
        </div>
      </main>
    );
  }

  if (!token) {
    const needsSetup = authStatus && !authStatus.configured && !authStatus.envManaged;
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16 text-foreground">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-8">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-foreground text-background">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Isolated Verification Plane
                </p>
                <h1 className="font-display text-xl font-medium">Alpha Admin Console</h1>
              </div>
            </div>
            <a href="#/" className="text-xs text-muted-foreground hover:text-foreground">
              Exit
            </a>
          </div>

          {needsSetup ? (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                First-time setup: create a local administrator passcode (minimum 8 characters), or set{' '}
                <code className="font-mono text-foreground">ALPHA_ADMIN_PASSCODE</code> on the server.
              </p>
              <div>
                <label className="block text-xs font-medium text-foreground">New Admin Passcode</label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  minLength={8}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Confirm Passcode</label>
                <input
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  required
                  minLength={8}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-foreground"
                />
              </div>
              {authError && (
                <p className="rounded-md border border-red-700/30 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-50"
              >
                {authBusy ? 'Configuring...' : 'Configure & Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Server-protected administration session. Unauthorized access attempts are rejected by the backend.
              </p>
              <div>
                <label className="block text-xs font-medium text-foreground">Administrator Passcode</label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  autoFocus
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-foreground"
                />
              </div>
              {authError && (
                <p className="rounded-md border border-red-700/30 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-50"
              >
                {authBusy ? 'Verifying...' : 'Sign In to Alpha Console'}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  const latestRun = modelDetail?.runs[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Alpha Admin Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-foreground text-background font-mono text-xs font-bold">
              α
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-medium tracking-tight">
                  ALPHA Verification Console
                </h1>
                <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ADMIN ONLY
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Direct verification across shared catalog ({overview?.counts.total ?? 0} models)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeJob ? (
              <button
                onClick={() => handleCancelJob(activeJob.jobId)}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-700/30 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100"
              >
                <Square className="h-3.5 w-3.5" />
                Cancel ({activeJob.completed}/{activeJob.total})
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleStartBatch('changed')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Verify Changed ({overview?.counts.needsRetest ?? 0})
                </button>
                <button
                  onClick={() => handleStartBatch('batch')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  Verify All Models
                </button>
              </>
            )}
            <button
              onClick={handleRunAcceptance}
              disabled={busyAction === 'acceptance'}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              {busyAction === 'acceptance' ? 'Testing...' : 'Run 12 Acceptance Tests'}
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto border-t border-border px-5 sm:px-8">
          {(
            [
              ['overview', 'Overview'],
              ['models', `Models (${models.length})`],
              ['inspector', `Inspector: ${selectedModelId}`],
              ['telemetry', `Runtime Telemetry (${telemetry.length})`],
              ['audit', `Regressions & Audit`],
              ['pipeline', 'Pipeline & Tests'],
            ] as [AlphaTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
                tab === id
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
        {bannerMsg && (
          <div className="mb-5 flex items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
            <span>{bannerMsg}</span>
            <button onClick={() => setBannerMsg(null)} className="text-muted-foreground hover:text-foreground">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Registered Models', val: overview.counts.total, sub: 'Single shared catalog' },
                { label: 'Passed', val: overview.counts.passed, sub: 'Verified with ref', cls: 'text-emerald-800' },
                { label: 'Failed', val: overview.counts.failed, sub: 'Critical gate fail', cls: 'text-red-800' },
                { label: 'Warning', val: overview.counts.warning, sub: 'Stability/boundary warn', cls: 'text-amber-800' },
                { label: 'Inconclusive', val: overview.counts.inconclusive, sub: 'No A2/A3 ref yet' },
                {
                  label: 'Ref Coverage',
                  val: `${overview.counts.withAnalytical} A2 / ${overview.counts.withBeta} β`,
                  sub: `${overview.counts.needsRetest} pending retest`,
                },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-[11px] font-medium text-muted-foreground">{kpi.label}</p>
                  <p className={`mt-1.5 font-mono text-2xl font-semibold tabular ${kpi.cls ?? 'text-foreground'}`}>
                    {kpi.val}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{kpi.sub}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Category Coverage Matrix */}
              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-display text-base font-medium">Coverage by Physics Category</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="pb-2 font-medium">Category</th>
                        <th className="pb-2 text-right font-medium">Total</th>
                        <th className="pb-2 text-right font-medium">Pass</th>
                        <th className="pb-2 text-right font-medium">Fail</th>
                        <th className="pb-2 text-right font-medium">Warn</th>
                        <th className="pb-2 text-right font-medium">Inc</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono tabular">
                      {categoryBreakdown.map(([cat, stats]) => (
                        <tr key={cat}>
                          <td className="py-2 font-sans font-medium">{cat}</td>
                          <td className="py-2 text-right">{stats.total}</td>
                          <td className="py-2 text-right text-emerald-800">{stats.passed}</td>
                          <td className="py-2 text-right text-red-800">{stats.failed}</td>
                          <td className="py-2 text-right text-amber-800">{stats.warning}</td>
                          <td className="py-2 text-right text-muted-foreground">{stats.inconclusive}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Pipeline Jobs */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-medium">Pipeline Job Queue</h2>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Concurrency={overview.pipelineConfig.concurrency} · Timeout={overview.pipelineConfig.timeoutMs}ms
                  </span>
                </div>
                <div className="mt-4 space-y-2.5">
                  {overview.jobs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No batch jobs run in this server session yet. Click &ldquo;Verify All Models&rdquo; above to run full pipeline verification.
                    </p>
                  ) : (
                    overview.jobs.map((job) => (
                      <div key={job.jobId} className="rounded-lg border border-border p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-medium">
                            {job.kind.toUpperCase()} · {job.jobId.slice(0, 18)}
                          </span>
                          <span className="font-mono text-[11px] uppercase">{job.status}</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular">
                          <span>
                            {job.completed}/{job.total} {job.currentModelId ? `(${job.currentModelId})` : ''}
                          </span>
                          <span>
                            P:{job.passed} F:{job.failed} W:{job.warning} I:{job.inconclusive}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MODELS INVENTORY */}
        {tab === 'models' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search model ID, index, or name..."
                  className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-xs outline-none focus:border-foreground"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Verdicts</option>
                <option value="PASSED">PASSED</option>
                <option value="FAILED">FAILED</option>
                <option value="WARNING">WARNING</option>
                <option value="INCONCLUSIVE">INCONCLUSIVE</option>
                <option value="RETEST">Needs Retest</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Model</th>
                    <th className="px-3 py-2.5 font-medium">Category</th>
                    <th className="px-3 py-2.5 font-medium">Version</th>
                    <th className="px-3 py-2.5 font-medium">Refs</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 text-right font-medium">Confidence</th>
                    <th className="px-3 py-2.5 text-right font-medium">Mean Runtime</th>
                    <th className="px-4 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredModels.map(({ catalog, record }) => (
                    <tr
                      key={catalog.id}
                      onClick={() => {
                        setSelectedModelId(catalog.id);
                        setTab('inspector');
                      }}
                      className="cursor-pointer transition hover:bg-muted/30"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-foreground">
                          <span className="mr-1.5 font-mono text-muted-foreground">{catalog.index}</span>
                          {catalog.nameEn}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">{catalog.id}</div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{catalog.categoryEn}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {record?.config.modelVersion}
                        {record?.needsRetest && (
                          <span className="ml-1.5 rounded border border-amber-700/30 bg-amber-50 px-1 py-0.5 text-[10px] text-amber-800">
                            retest
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {record?.config.hasAnalyticalRef ? 'A2 ' : ''}
                        {record?.config.hasBetaRef ? 'β' : ''}
                        {!record?.config.hasAnalyticalRef && !record?.config.hasBetaRef ? '—' : ''}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${statusTone(
                            record?.status ?? 'INCONCLUSIVE'
                          )}`}
                        >
                          {record?.status ?? 'INCONCLUSIVE'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">
                        {record?.latestSummary ? `${record.latestSummary.confidenceScore}%` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">
                        {record?.latestSummary ? `${record.latestSummary.a1MeanMs.toFixed(2)} ms` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleVerifySingle(catalog.id);
                          }}
                          disabled={busyAction === `verify_${catalog.id}`}
                          className="rounded border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                        >
                          {busyAction === `verify_${catalog.id}` ? '...' : 'Verify'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: MODEL INSPECTOR */}
        {tab === 'inspector' && modelDetail && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-muted-foreground">#{modelDetail.catalog.index}</span>
                  <h2 className="font-display text-xl font-medium">{modelDetail.catalog.nameEn}</h2>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${statusTone(
                      modelDetail.record.status
                    )}`}
                  >
                    {modelDetail.record.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  id={modelDetail.catalog.id} · version={modelDetail.record.config.modelVersion} · solver=
                  {modelDetail.record.config.solverVersion}
                </p>
                {latestRun && (
                  <ul className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                    {latestRun.verdictReasons.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedModelId}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
                >
                  {models.map((m) => (
                    <option key={m.catalog.id} value={m.catalog.id}>
                      {m.catalog.index}. {m.catalog.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => handleVerifySingle(modelDetail.catalog.id)}
                  disabled={busyAction === `verify_${modelDetail.catalog.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-1.5 text-xs font-medium text-background hover:opacity-90"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Verification Now
                </button>
              </div>
            </div>

            {/* Config / Tolerance Tuning */}
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Verification Configuration & Tolerance Policy</h3>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Justification: {modelDetail.record.config.tolerances.justification}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-[11px] text-muted-foreground">Repeat Runs (N)</label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={cfgRepeatRuns}
                    onChange={(e) => setCfgRepeatRuns(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-border px-2.5 py-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground">Abs Tolerance</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cfgAbsTol}
                    onChange={(e) => setCfgAbsTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-border px-2.5 py-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground">Rel Tolerance</label>
                  <input
                    type="number"
                    step="0.0005"
                    value={cfgRelTol}
                    onChange={(e) => setCfgRelTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-border px-2.5 py-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground">Beta Rel Tolerance</label>
                  <input
                    type="number"
                    step="0.001"
                    value={cfgBetaTol}
                    onChange={(e) => setCfgBetaTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-border px-2.5 py-1 font-mono text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    onClick={handleSaveModelConfig}
                    disabled={busyAction === 'save_model_cfg'}
                    className="w-full rounded border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    Save Config
                  </button>
                </div>
              </div>
            </div>

            {!latestRun ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
                This model has no recorded verification run yet. Click &ldquo;Run Verification Now&rdquo; above.
              </div>
            ) : (
              <>
                {/* Modules A1-A6 summary cards */}
                <div className="grid gap-3 md:grid-cols-5">
                  {(
                    [
                      latestRun.modules.A1,
                      latestRun.modules.A2,
                      latestRun.modules.A3,
                      latestRun.modules.A4,
                      latestRun.modules.A6,
                    ] as const
                  ).map((mod) => (
                    <div key={mod.moduleId} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold">{mod.moduleId}</span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusTone(mod.status)}`}>
                          {mod.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium">{mod.name}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{mod.summary}</p>
                      <p className="mt-2 font-mono text-[10px] text-muted-foreground tabular">
                        {mod.durationMs.toFixed(2)} ms
                      </p>
                    </div>
                  ))}
                </div>

                {/* A2 Analytical Metrics */}
                {latestRun.analyticalMetrics.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <h3 className="text-sm font-medium">A2 — Analytical Reference Verification</h3>
                    {modelDetail.referenceMeta.analytical && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {modelDetail.referenceMeta.analytical.description}
                      </p>
                    )}
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-muted-foreground">
                            <th className="pb-2 font-medium">Case</th>
                            <th className="pb-2 font-medium">Observable</th>
                            <th className="pb-2 text-right font-medium">Reference</th>
                            <th className="pb-2 text-right font-medium">Actual</th>
                            <th className="pb-2 text-right font-medium">Abs Err</th>
                            <th className="pb-2 text-right font-medium">Rel Err</th>
                            <th className="pb-2 text-right font-medium">Norm Err</th>
                            <th className="pb-2 text-right font-medium">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border font-mono tabular">
                          {latestRun.analyticalMetrics.map((m, idx) => (
                            <tr key={idx}>
                              <td className="py-2 font-sans text-muted-foreground">{m.caseId}</td>
                              <td className="py-2 font-sans">{m.observable} ({m.unit})</td>
                              <td className="py-2 text-right">{m.reference.toFixed(4)}</td>
                              <td className="py-2 text-right">{m.actual.toFixed(4)}</td>
                              <td className="py-2 text-right">{m.absError.toExponential(2)}</td>
                              <td className="py-2 text-right">
                                {m.relError === null ? 'N/A (ref=0)' : `${(m.relError * 100).toFixed(4)}%`}
                              </td>
                              <td className="py-2 text-right">{m.normalizedError.toExponential(2)}</td>
                              <td className="py-2 text-right">
                                {m.passed ? (
                                  <span className="text-emerald-800">PASS</span>
                                ) : (
                                  <span className="text-red-800">FAIL</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* A3 Beta Solver Comparisons */}
                {latestRun.betaComparisons.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <h3 className="text-sm font-medium">
                      A3 — Independent Beta Solver ({modelDetail.referenceMeta.beta?.algorithmName ?? 'Alternative Solver'})
                    </h3>
                    {modelDetail.referenceMeta.beta && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {modelDetail.referenceMeta.beta.description}
                      </p>
                    )}
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-muted-foreground">
                            <th className="pb-2 font-medium">Observable</th>
                            <th className="pb-2 text-right font-medium">Primary Solver</th>
                            <th className="pb-2 text-right font-medium">Beta Solver</th>
                            <th className="pb-2 text-right font-medium">Discrepancy</th>
                            <th className="pb-2 text-right font-medium">Rel Diff</th>
                            <th className="pb-2 text-right font-medium">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border font-mono tabular">
                          {latestRun.betaComparisons.map((b, idx) => (
                            <tr key={idx}>
                              <td className="py-2 font-sans">{b.observable} ({b.unit})</td>
                              <td className="py-2 text-right">{b.primaryValue.toFixed(4)}</td>
                              <td className="py-2 text-right">{b.betaValue.toFixed(4)}</td>
                              <td className="py-2 text-right">{b.discrepancy.toExponential(2)}</td>
                              <td className="py-2 text-right">
                                {b.relDiscrepancy === null ? 'N/A' : `${(b.relDiscrepancy * 100).toFixed(3)}%`}
                              </td>
                              <td className="py-2 text-right">
                                {b.passed ? (
                                  <span className="text-emerald-800">PASS</span>
                                ) : (
                                  <span className="text-red-800">FAIL</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* A6 Assertions + Run History */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-border bg-card p-5">
                    <h3 className="text-sm font-medium">A6 — Physical Logic Assertions</h3>
                    <div className="mt-3 space-y-2">
                      {latestRun.assertions.map((a) => (
                        <div key={a.ruleId} className="rounded-lg border border-border p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px] font-semibold">{a.ruleId}</span>
                            <span className="font-mono text-[10px]">
                              {!a.applicable ? 'NOT APPLICABLE' : a.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">{a.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-muted-foreground" />
                      <h3 className="text-sm font-medium">Verification History ({modelDetail.runs.length})</h3>
                    </div>
                    <div className="mt-3 space-y-2">
                      {modelDetail.runs.map((r) => (
                        <div key={r.runId} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                          <div>
                            <div className="font-mono text-[11px]">
                              {r.trigger} · {r.modelVersion}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {new Date(r.timestamp).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusTone(r.finalVerdict)}`}>
                              {r.finalVerdict}
                            </span>
                            <div className="mt-1 font-mono text-[10px] text-muted-foreground tabular">
                              {r.runtimeStats.totalDurationMs.toFixed(1)} ms
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: TELEMETRY A5 */}
        {tab === 'telemetry' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-xs">
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Activity className="h-4 w-4 text-foreground" />
                <span>
                  A5 Runtime Monitoring collects zero PII (no names, emails, IPs, or notebooks). Observed runtime metrics are
                  strictly separated from mathematical correctness verdicts.
                </span>
              </div>
              <button
                onClick={async () => {
                  await authFetch('/api/alpha/telemetry/clear', { method: 'POST' });
                  await loadConsoleData();
                }}
                className="rounded border border-border px-3 py-1.5 font-medium hover:bg-muted"
              >
                Clear Telemetry
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Model</th>
                    <th className="px-3 py-2.5 text-right font-medium">Observed Runs</th>
                    <th className="px-3 py-2.5 text-right font-medium">Runtime Errors</th>
                    <th className="px-3 py-2.5 text-right font-medium">Check Warnings</th>
                    <th className="px-3 py-2.5 text-right font-medium">Avg / Max Duration</th>
                    <th className="px-3 py-2.5 text-right font-medium">Avg Check Error</th>
                    <th className="px-4 py-2.5 text-right font-medium">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular">
                  {telemetry.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center font-sans text-muted-foreground">
                        No aggregated runtime telemetry events collected yet.
                      </td>
                    </tr>
                  ) : (
                    telemetry.map((t) => (
                      <tr key={t.modelId}>
                        <td className="px-4 py-2.5 font-sans font-medium">{t.modelId}</td>
                        <td className="px-3 py-2.5 text-right">{t.totalRuns}</td>
                        <td className="px-3 py-2.5 text-right text-red-800">{t.errorCount}</td>
                        <td className="px-3 py-2.5 text-right text-amber-800">{t.warningRuns}</td>
                        <td className="px-3 py-2.5 text-right">
                          {(t.durationSumMs / Math.max(1, t.totalRuns)).toFixed(2)} / {t.durationMaxMs.toFixed(2)} ms
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {t.avgRelError === null ? '—' : `${(t.avgRelError * 100).toFixed(3)}%`}
                        </td>
                        <td className="px-4 py-2.5 text-right font-sans text-muted-foreground">
                          {new Date(t.lastSeenAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: REGRESSIONS & AUDIT */}
        {tab === 'audit' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                <h2 className="font-display text-base font-medium">Failures, Warnings & Regressions</h2>
              </div>
              <div className="mt-4 space-y-2.5">
                {regressions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">No regressions or failures recorded.</p>
                ) : (
                  regressions.map((r) => (
                    <div
                      key={r.runId}
                      onClick={() => {
                        setSelectedModelId(r.modelId);
                        setTab('inspector');
                      }}
                      className="cursor-pointer rounded-lg border border-border p-3 text-xs hover:bg-muted/30"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium">{r.modelId}</span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusTone(r.finalVerdict)}`}>
                          {r.finalVerdict}
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">{r.verdictReasons[0]}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-display text-base font-medium">Security & Admin Audit Log</h2>
              <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto">
                {auditLogs.map((a) => (
                  <div key={a.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span>
                        {a.actor} · {a.action} ({a.target})
                      </span>
                      <span
                        className={
                          a.outcome === 'denied'
                            ? 'text-red-800'
                            : a.outcome === 'error'
                              ? 'text-amber-800'
                              : 'text-emerald-800'
                        }
                      >
                        {a.outcome.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{a.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: PIPELINE & ACCEPTANCE TESTS */}
        {tab === 'pipeline' && (
          <div className="grid gap-6 lg:grid-cols-2">
            {pipelineCfg && (
              <form onSubmit={handleSavePipelineConfig} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-muted-foreground" />
                  <h2 className="font-display text-base font-medium">Pipeline Budgets & Scheduler</h2>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] text-muted-foreground">Concurrency (1–8)</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={pipelineCfg.concurrency}
                      onChange={(e) => setPipelineCfg({ ...pipelineCfg, concurrency: Number(e.target.value) })}
                      className="mt-1 w-full rounded border border-border px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground">Per-Model Timeout (ms)</label>
                    <input
                      type="number"
                      min={500}
                      max={60000}
                      value={pipelineCfg.timeoutMs}
                      onChange={(e) => setPipelineCfg({ ...pipelineCfg, timeoutMs: Number(e.target.value) })}
                      className="mt-1 w-full rounded border border-border px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground">Default A1 Repeat Runs (N)</label>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={pipelineCfg.defaultRepeatRuns}
                      onChange={(e) =>
                        setPipelineCfg({ ...pipelineCfg, defaultRepeatRuns: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-border px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground">Telemetry Retention (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={pipelineCfg.telemetryRetentionDays}
                      onChange={(e) =>
                        setPipelineCfg({ ...pipelineCfg, telemetryRetentionDays: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-border px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground">Scheduled Interval (min)</label>
                    <input
                      type="number"
                      min={5}
                      value={pipelineCfg.scheduledIntervalMinutes}
                      onChange={(e) =>
                        setPipelineCfg({ ...pipelineCfg, scheduledIntervalMinutes: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-border px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={pipelineCfg.scheduledEnabled}
                        onChange={(e) =>
                          setPipelineCfg({ ...pipelineCfg, scheduledEnabled: e.target.checked })
                        }
                      />
                      Enable Scheduled Regression Sweep
                    </label>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'save_pipeline'}
                  className="mt-4 rounded-md bg-foreground px-4 py-2 text-xs font-medium text-background hover:opacity-90"
                >
                  Save Pipeline Configuration
                </button>
              </form>
            )}

            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-medium">12 Isolated Acceptance Tests</h2>
                <button
                  onClick={handleRunAcceptance}
                  disabled={busyAction === 'acceptance'}
                  className="rounded border border-border px-3 py-1 text-xs font-medium hover:bg-muted"
                >
                  Run Suite
                </button>
              </div>
              {!acceptanceReport ? (
                <p className="mt-6 text-center text-xs text-muted-foreground">
                  Run the 12 self-contained acceptance tests using isolated test fixtures (without modifying production physics models).
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  <div className="mb-3 flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 font-mono text-xs">
                    <span>
                      Result: {acceptanceReport.passed}/{acceptanceReport.total} PASSED
                    </span>
                    <span>{acceptanceReport.failed === 0 ? 'ALL GATES GREEN' : `${acceptanceReport.failed} FAILED`}</span>
                  </div>
                  {acceptanceReport.results.map((r) => (
                    <div key={r.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-medium">
                          {r.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-red-700" />
                          )}
                          <span className="font-mono">{r.id}</span> · {r.name}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">{r.durationMs} ms</span>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">{r.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
