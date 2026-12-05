import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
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
import { AlphaTerminalPanel } from '../components/alpha/AlphaTerminalPanel';
import {
  CLI_HELP_LINES,
  formatTerminalTime,
  parseCliInput,
  type AlphaTerminalView,
  type TerminalLineKind,
  type TerminalLogLine,
} from '../alpha/terminalCli';
import type {
  AlphaAuditEntry,
  AlphaJobStatus,
  AlphaModelRecord,
  AlphaPipelineConfig,
  AlphaStatus,
  AlphaTelemetryAggregate,
  AlphaVerificationRun,
} from '../alpha/types';
import type {
  CoreAuditSummary,
  EngineLanguage,
  EngineRuntimeStatus,
} from '../physics/polyglot/contract';

interface AlphaConsolePageProps {
  onExit?: () => void;
}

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

interface PolyglotOverviewResponse {
  engines: EngineRuntimeStatus[];
  audit: CoreAuditSummary;
}

interface CrossEngineParityReport {
  modelId: string;
  primaryEngine: 'typescript';
  secondaryEngine: EngineLanguage;
  contractValidated: boolean;
  passed: boolean;
  tsLatencyMs: number;
  secondaryLatencyMs: number;
  speedupVsTs: number;
  sampleCountMatch: boolean;
  maxPositionDiff: number;
  maxEnergyDiff: number;
  summaryComparisons: Array<{
    labelEn: string;
    tsValue: number;
    secondaryValue: number;
    absDiff: number;
    relDiff: number;
    unit: string;
  }>;
  extraMeta?: Record<string, number | string | boolean>;
  error?: string;
}

interface PolyglotBenchmarkReport {
  modelId: string;
  iterations: number;
  timestamp: string;
  results: Array<{
    engine: EngineLanguage;
    available: boolean;
    statusLabel: 'READY' | 'UNAVAILABLE' | 'DEGRADED';
    avgSolveMs: number | null;
    maxPosDivergenceVsTs: number | null;
    maxEnergyDivergenceVsTs: number | null;
    steps: number | null;
    verdict: string;
  }>;
  rule5Verdict: string;
}

function statusToneDark(status: AlphaStatus | string) {
  if (status === 'PASSED') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300';
  if (status === 'FAILED') return 'border-red-500/40 bg-red-500/10 text-red-300';
  if (status === 'WARNING') return 'border-amber-500/40 bg-amber-500/10 text-amber-300';
  if (status === 'SKIPPED') return 'border-slate-700 bg-slate-800/70 text-slate-300';
  if (status === 'UNAVAILABLE') return 'border-slate-800 bg-slate-900 text-slate-400';
  return 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300';
}

function verdictLogKind(verdict: string): TerminalLineKind {
  if (verdict === 'PASSED') return 'pass';
  if (verdict === 'FAILED') return 'fail';
  if (verdict === 'WARNING') return 'warn';
  return 'info';
}

let logSeq = 0;
function makeLog(kind: TerminalLineKind, text: string): TerminalLogLine {
  logSeq += 1;
  return {
    id: `log_${logSeq}`,
    ts: formatTerminalTime(),
    kind,
    text,
  };
}

export function AlphaConsolePage({ onExit }: AlphaConsolePageProps) {
  // Token kept strictly in React JS memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [view, setView] = useState<AlphaTerminalView>('terminal');
  const [deepBetaDefault, setDeepBetaDefault] = useState<boolean>(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [models, setModels] = useState<ModelListItem[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('projectile');
  const [modelDetail, setModelDetail] = useState<ModelDetailResponse | null>(null);
  const [telemetry, setTelemetry] = useState<AlphaTelemetryAggregate[]>([]);
  const [regressions, setRegressions] = useState<AlphaVerificationRun[]>([]);
  const [auditLogs, setAuditLogs] = useState<AlphaAuditEntry[]>([]);
  const [pipelineCfg, setPipelineCfg] = useState<AlphaPipelineConfig | null>(null);
  const [acceptanceReport, setAcceptanceReport] = useState<AcceptanceReport | null>(null);
  const [polyglotOverview, setPolyglotOverview] = useState<PolyglotOverviewResponse | null>(null);
  const [polyglotParity, setPolyglotParity] = useState<CrossEngineParityReport | null>(null);
  const [polyglotBench, setPolyglotBench] = useState<PolyglotBenchmarkReport | null>(null);
  const [polyglotScope, setPolyglotScope] = useState<'priority' | 'all'>('priority');
  const [polyglotSearch, setPolyglotSearch] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AlphaStatus | 'RETEST'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [terminalLines, setTerminalLines] = useState<TerminalLogLine[]>(() => [
    makeLog('info', 'Alpha Physics Automated Verification Terminal initialized.'),
    makeLog('dim', 'Single shared physics registry active. Type "help" for CLI commands.'),
  ]);
  const lastJobSnapshotRef = useRef<string>('');

  // Per-model config draft in inspector
  const [cfgRepeatRuns, setCfgRepeatRuns] = useState<number>(5);
  const [cfgAbsTol, setCfgAbsTol] = useState<number>(0.01);
  const [cfgRelTol, setCfgRelTol] = useState<number>(0.01);
  const [cfgBetaTol, setCfgBetaTol] = useState<number>(0.025);
  const [cfgBetaEnabled, setCfgBetaEnabled] = useState<boolean>(false);

  const appendLog = useCallback((kind: TerminalLineKind, text: string) => {
    setTerminalLines((prev) => [...prev.slice(-450), makeLog(kind, text)]);
  }, []);

  const appendBatchLog = useCallback((items: Array<{ kind: TerminalLineKind; text: string }>) => {
    setTerminalLines((prev) => [
      ...prev.slice(-450),
      ...items.map((it) => makeLog(it.kind, it.text)),
    ]);
  }, []);

  const handleReturnToLab = useCallback(() => {
    if (onExit) {
      onExit();
    } else {
      window.location.hash = '#/';
    }
  }, [onExit]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      const inField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (!token || !inField) {
        handleReturnToLab();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [handleReturnToLab, token]);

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
      const [ovRes, modRes, telRes, regRes, audRes, cfgRes, polyRes] = await Promise.all([
        authFetch('/api/alpha/overview'),
        authFetch('/api/alpha/models'),
        authFetch('/api/alpha/telemetry'),
        authFetch('/api/alpha/regressions'),
        authFetch('/api/alpha/audit'),
        authFetch('/api/alpha/config'),
        authFetch('/api/alpha/polyglot/overview'),
      ]);
      const [ov, mod, tel, reg, aud, cfg, poly] = await Promise.all([
        ovRes.json() as Promise<OverviewResponse>,
        modRes.json() as Promise<{ items: ModelListItem[] }>,
        telRes.json() as Promise<{ aggregates: AlphaTelemetryAggregate[] }>,
        regRes.json() as Promise<{ items: AlphaVerificationRun[] }>,
        audRes.json() as Promise<{ entries: AlphaAuditEntry[] }>,
        cfgRes.json() as Promise<{ config: AlphaPipelineConfig }>,
        polyRes.ok
          ? (polyRes.json() as Promise<PolyglotOverviewResponse>)
          : Promise.resolve(null),
      ]);
      setOverview(ov);
      setModels(mod.items);
      setTelemetry(tel.aggregates);
      setRegressions(reg.items);
      setAuditLogs(aud.entries);
      setPipelineCfg(cfg.config);
      if (poly) setPolyglotOverview(poly);
      return { ov, mod: mod.items, tel: tel.aggregates, reg: reg.items, aud: aud.entries, poly };
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Failed to load Alpha telemetry');
      return undefined;
    }
  }, [authFetch, token]);

  const loadModelDetail = useCallback(
    async (id: string): Promise<ModelDetailResponse | null> => {
      if (!token || !id) return null;
      try {
        const res = await authFetch(`/api/alpha/models/${encodeURIComponent(id)}`);
        if (!res.ok) return null;
        const data = (await res.json()) as ModelDetailResponse;
        setModelDetail(data);
        setCfgRepeatRuns(data.record.config.repeatRuns);
        setCfgAbsTol(data.record.config.tolerances.absTol);
        setCfgRelTol(data.record.config.tolerances.relTol);
        setCfgBetaTol(data.record.config.tolerances.betaRelTol);
        setCfgBetaEnabled(Boolean(data.record.config.customBetaEnabled));
        return data;
      } catch {
        return null;
      }
    },
    [authFetch, token]
  );

  useEffect(() => {
    if (token) {
      void loadConsoleData().then((snap) => {
        if (snap) {
          appendBatchLog([
            {
              kind: 'pass',
              text: `Authenticated admin session active. Catalog synchronized (${snap.ov.counts.total} models).`,
            },
            {
              kind: 'dim',
              text: `Refs: ${snap.ov.counts.withAnalytical} A2 closed-form · ${snap.ov.counts.withBeta} A3 Beta solvers · ${snap.ov.telemetrySummary.totalRuns} observed web runs`,
            },
          ]);
        }
      });
    }
  }, [token, loadConsoleData, appendBatchLog]);

  useEffect(() => {
    if (token && selectedModelId) {
      void loadModelDetail(selectedModelId);
    }
  }, [token, selectedModelId, loadModelDetail]);

  // Poll active batch job cleanly and mirror milestones into terminal scrollback
  const activeJob = overview?.jobs.find((j) => j.status === 'running');
  useEffect(() => {
    if (!token || !activeJob) return;
    const snap = `${activeJob.jobId}:${activeJob.completed}/${activeJob.total}:${activeJob.status}`;
    if (snap !== lastJobSnapshotRef.current) {
      lastJobSnapshotRef.current = snap;
      if (activeJob.completed > 0 && activeJob.completed % 20 === 0) {
        appendLog(
          'info',
          `[${activeJob.jobId.slice(0, 14)}] progress ${activeJob.completed}/${activeJob.total} · P:${activeJob.passed} F:${activeJob.failed} W:${activeJob.warning} I:${activeJob.inconclusive}`
        );
      }
    }
    const id = setInterval(() => {
      void loadConsoleData().then((res) => {
        const updated = res?.ov.jobs.find((j) => j.jobId === activeJob.jobId);
        if (updated && updated.status !== 'running') {
          appendLog(
            updated.failed > 0 ? 'warn' : 'pass',
            `Job ${updated.jobId.slice(0, 14)} ${updated.status}: ${updated.completed}/${updated.total} models · PASSED=${updated.passed} FAILED=${updated.failed} WARNING=${updated.warning} INCONCLUSIVE=${updated.inconclusive}`
          );
        }
      });
    }, 850);
    return () => clearInterval(id);
  }, [token, activeJob, loadConsoleData, appendLog]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 8) {
      setAuthError('ALPHA_ADMIN_CODE must be at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Codes do not match.');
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
      setAuthError('Network error while configuring credentials');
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
      setAuthError('Network error during authentication');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = useCallback(async () => {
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
  }, [token]);

  const handleStartBatch = useCallback(
    async (
      kind: 'batch' | 'changed',
      opts?: { enableBeta?: boolean; repeatRuns?: number }
    ) => {
      setBusyAction(kind);
      setBannerMsg(null);
      const useBeta = opts?.enableBeta ?? deepBetaDefault;
      try {
        const res = await authFetch('/api/alpha/verify-batch', {
          method: 'POST',
          body: JSON.stringify({
            kind,
            enableBeta: useBeta,
            repeatRuns: opts?.repeatRuns,
          }),
        });
        const data = await res.json();
        const msg = data.deduplicated
          ? `Job ${data.job.jobId} is already in progress.`
          : `Queued ${kind} job (${data.job.total} models, Beta=${useBeta ? 'ON' : 'OFF'}${opts?.repeatRuns ? `, N=${opts.repeatRuns}` : ''}).`;
        setBannerMsg(msg);
        appendLog('info', msg);
        await loadConsoleData();
      } finally {
        setBusyAction(null);
      }
    },
    [authFetch, deepBetaDefault, loadConsoleData, appendLog]
  );

  const handleVerifySingle = useCallback(
    async (
      id: string,
      opts?: { enableBeta?: boolean; repeatRuns?: number }
    ): Promise<AlphaVerificationRun | null> => {
      setBusyAction(`verify_${id}`);
      setBannerMsg(null);
      const useBeta = opts?.enableBeta ?? deepBetaDefault;
      try {
        const res = await authFetch(`/api/alpha/verify/${encodeURIComponent(id)}`, {
          method: 'POST',
          body: JSON.stringify({
            enableBeta: useBeta,
            repeatRuns: opts?.repeatRuns,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || 'Verification failed';
          setBannerMsg(errMsg);
          appendLog('fail', `ERR verify ${id}: ${errMsg}`);
          return null;
        }
        const run = data.run as AlphaVerificationRun;
        setSelectedModelId(id);
        setBannerMsg(
          `Verified ${id}: ${run.finalVerdict} (confidence ${run.referenceCoverage.confidenceScore}%)`
        );
        const modLines: Array<{ kind: TerminalLineKind; text: string }> = [
          {
            kind: verdictLogKind(run.finalVerdict),
            text: `${id} -> ${run.finalVerdict} · confidence=${run.referenceCoverage.confidenceScore}% · total=${run.runtimeStats.totalDurationMs.toFixed(2)}ms · A1 mean=${run.runtimeStats.a1MeanMs.toFixed(2)}ms (N=${run.configSnapshot.repeatRuns})`,
          },
          {
            kind: 'dim',
            text: `  [A1] ${run.modules.A1.status} | [A2] ${run.modules.A2.status} | [A3 Beta] ${run.modules.A3.status} | [A4] ${run.modules.A4.status} | [A6] ${run.modules.A6.status}`,
          },
        ];
        if (run.analyticalMetrics.length > 0) {
          const worst = run.analyticalMetrics.reduce((a, b) =>
            b.absError > a.absError ? b : a
          );
          modLines.push({
            kind: worst.passed ? 'dim' : 'fail',
            text: `  [A2 max diff] ${worst.observable}: ref=${worst.reference.toFixed(4)} vs actual=${worst.actual.toFixed(4)} (${worst.relError === null ? `abs=${worst.absError.toExponential(2)}` : `rel=${(worst.relError * 100).toFixed(4)}%`})`,
          });
        }
        if (run.betaComparisons.length > 0) {
          const b0 = run.betaComparisons[0];
          modLines.push({
            kind: b0.passed ? 'dim' : 'fail',
            text: `  [A3 Beta] ${b0.observable}: primary=${b0.primaryValue.toFixed(4)} vs beta=${b0.betaValue.toFixed(4)} (diff=${b0.discrepancy.toExponential(2)})`,
          });
        }
        if (run.verdictReasons[0]) {
          modLines.push({
            kind: run.finalVerdict === 'FAILED' ? 'fail' : 'dim',
            text: `  Note: ${run.verdictReasons[0]}`,
          });
        }
        appendBatchLog(modLines);
        await Promise.all([loadConsoleData(), loadModelDetail(id)]);
        return run;
      } finally {
        setBusyAction(null);
      }
    },
    [authFetch, deepBetaDefault, loadConsoleData, loadModelDetail, appendBatchLog, appendLog]
  );

  const handleCancelJob = async (jobId: string) => {
    await authFetch(`/api/alpha/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
    appendLog('warn', `Cancelled active batch job ${jobId}`);
    await loadConsoleData();
  };

  const handleRunAcceptance = useCallback(async () => {
    setBusyAction('acceptance');
    appendLog('info', 'Running 12 isolated Alpha verification acceptance checks...');
    try {
      const res = await authFetch('/api/alpha/acceptance-run', { method: 'POST' });
      const report = (await res.json()) as AcceptanceReport;
      setAcceptanceReport(report);
      setBannerMsg(`Acceptance suite finished: ${report.passed}/${report.total} passed.`);
      appendBatchLog([
        ...report.results.map((r) => ({
          kind: (r.passed ? 'pass' : 'fail') as TerminalLineKind,
          text: `  [${r.id}] ${r.passed ? 'PASS' : 'FAIL'} ${r.name} (${r.durationMs}ms) — ${r.detail}`,
        })),
        {
          kind: (report.failed === 0 ? 'pass' : 'fail') as TerminalLineKind,
          text: `Acceptance summary: ${report.passed}/${report.total} PASSED`,
        },
      ]);
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  }, [authFetch, loadConsoleData, appendBatchLog, appendLog]);

  const handleSaveModelConfig = async () => {
    if (!modelDetail) return;
    setBusyAction('save_model_cfg');
    try {
      await authFetch(`/api/alpha/models/${encodeURIComponent(modelDetail.catalog.id)}/config`, {
        method: 'PATCH',
        body: JSON.stringify({
          repeatRuns: cfgRepeatRuns,
          customBetaEnabled: cfgBetaEnabled,
          tolerances: {
            absTol: cfgAbsTol,
            relTol: cfgRelTol,
            betaRelTol: cfgBetaTol,
          },
        }),
      });
      const msg = `Saved config for ${modelDetail.catalog.id}: N=${cfgRepeatRuns}, Beta=${cfgBetaEnabled ? 'ON' : 'OFF'}`;
      setBannerMsg(msg);
      appendLog('info', msg);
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
      appendLog('info', 'Saved pipeline concurrency/timeout/scheduler settings.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePythonCrossCheck = useCallback(
    async (id: string): Promise<CrossEngineParityReport | null> => {
      setBusyAction(`py_${id}`);
      setBannerMsg(null);
      try {
        const res = await authFetch(`/api/alpha/polyglot/pycheck/${encodeURIComponent(id)}`, {
          method: 'POST',
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || `Python verification failed for ${id}`;
          setBannerMsg(errMsg);
          appendLog('fail', `ERR pycheck ${id}: ${errMsg}`);
          return null;
        }
        const report = data.report as CrossEngineParityReport;
        setPolyglotParity(report);
        setSelectedModelId(id);
        setBannerMsg(
          `Python 3.11 parity (${id}): ${report.passed ? 'PASSED' : 'DIVERGED'} · maxPosDiff=${report.maxPositionDiff.toExponential(2)} · py=${report.secondaryLatencyMs.toFixed(2)}ms`
        );
        appendBatchLog([
          {
            kind: report.passed ? 'pass' : 'fail',
            text: `pycheck ${id} -> ${report.passed ? 'PASSED' : 'DIVERGED'} · TS=${report.tsLatencyMs.toFixed(2)}ms · Python=${report.secondaryLatencyMs.toFixed(2)}ms · maxPosDiff=${report.maxPositionDiff.toExponential(2)} · maxEnergyDiff=${report.maxEnergyDiff.toExponential(2)}`,
          },
          ...(report.extraMeta?.lyapunovDivCount !== undefined
            ? [
                {
                  kind: 'dim' as TerminalLineKind,
                  text: `  [Monte Carlo] trials=${report.extraMeta.mcTrials} · spreadMax=${Number(report.extraMeta.mcSpreadMaxRad ?? 0).toFixed(4)} rad · diverge>=0.1rad=${report.extraMeta.lyapunovDivCount}`,
                },
              ]
            : []),
        ]);
        await loadConsoleData();
        return report;
      } finally {
        setBusyAction(null);
      }
    },
    [authFetch, appendBatchLog, appendLog, loadConsoleData]
  );

  const handlePolyglotBenchmark = useCallback(
    async (id: string, iterations = 20): Promise<PolyglotBenchmarkReport | null> => {
      setBusyAction(`bench_${id}`);
      setBannerMsg(null);
      try {
        const res = await authFetch(`/api/alpha/polyglot/benchmark/${encodeURIComponent(id)}`, {
          method: 'POST',
          body: JSON.stringify({ iterations }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || `Benchmark failed for ${id}`;
          setBannerMsg(errMsg);
          appendLog('fail', `ERR bench ${id}: ${errMsg}`);
          return null;
        }
        const report = data.report as PolyglotBenchmarkReport;
        setPolyglotBench(report);
        setSelectedModelId(id);
        const readySummary = report.results
          .filter((r) => r.available && r.avgSolveMs !== null)
          .map((r) => `${r.engine}=${r.avgSolveMs?.toFixed(3)}ms`)
          .join(' · ');
        setBannerMsg(`Benchmark (${id}, N=${report.iterations}): ${readySummary}`);
        appendBatchLog([
          {
            kind: 'info',
            text: `Benchmark ${id} (N=${report.iterations}) -> ${readySummary}`,
          },
          ...report.results.map((r) => ({
            kind: (r.statusLabel === 'READY' ? 'pass' : 'dim') as TerminalLineKind,
            text: `  [${r.engine.padEnd(9, ' ')}] ${r.statusLabel.padEnd(11, ' ')} avg=${r.avgSolveMs === null ? '—' : `${r.avgSolveMs.toFixed(3)}ms`} verdict=${r.verdict}`,
          })),
        ]);
        await loadConsoleData();
        return report;
      } finally {
        setBusyAction(null);
      }
    },
    [authFetch, appendBatchLog, appendLog, loadConsoleData]
  );

  // CLI Command Execution Dispatcher
  const executeCliCommand = useCallback(
    async (rawInput: string) => {
      const parsed = parseCliInput(rawInput);
      if (parsed.type === 'empty') return;

      if (parsed.type !== 'clear') {
        appendLog('cmd', `$ ${rawInput.trim()}`);
      }

      switch (parsed.type) {
        case 'help':
          appendBatchLog(CLI_HELP_LINES.map((line) => ({ kind: 'info', text: line })));
          return;

        case 'clear':
          setTerminalLines([makeLog('dim', 'Terminal buffer cleared.')]);
          return;

        case 'exit':
          handleReturnToLab();
          return;

        case 'logout':
          await handleLogout();
          return;

        case 'view':
          setView(parsed.target);
          appendLog('info', `Switched view -> ${parsed.target}`);
          return;

        case 'status': {
          const snap = await loadConsoleData();
          const ov = snap?.ov ?? overview;
          if (!ov) {
            appendLog('warn', 'Overview telemetry unavailable.');
            return;
          }
          appendBatchLog([
            {
              kind: 'info',
              text: `Catalog: ${ov.counts.total} models · PASSED=${ov.counts.passed} · FAILED=${ov.counts.failed} · WARNING=${ov.counts.warning} · INCONCLUSIVE=${ov.counts.inconclusive} · RETEST=${ov.counts.needsRetest}`,
            },
            {
              kind: 'dim',
              text: `Coverage: ${ov.counts.withAnalytical} A2 closed-form · ${ov.counts.withBeta} A3 Beta solvers | Default deep Beta: ${deepBetaDefault ? 'ON' : 'OFF'}`,
            },
            {
              kind: 'dim',
              text: `Web Telemetry (A5): ${ov.telemetrySummary.observedModels} models · ${ov.telemetrySummary.totalRuns} user runs · ${ov.telemetrySummary.totalErrors} client errors`,
            },
          ]);
          return;
        }

        case 'list': {
          const f = (parsed.filter || '').toLowerCase();
          const matched = models.filter(({ catalog, record }) => {
            if (!f) return true;
            if (f === 'passed' || f === 'pass') return record?.status === 'PASSED';
            if (f === 'failed' || f === 'fail') return record?.status === 'FAILED';
            if (f === 'warning' || f === 'warn') return record?.status === 'WARNING';
            if (f === 'inconclusive' || f === 'inc') return record?.status === 'INCONCLUSIVE';
            if (f === 'retest') return Boolean(record?.needsRetest);
            if (f === 'beta') return Boolean(record?.config.hasBetaRef);
            return `${catalog.id} ${catalog.index} ${catalog.nameEn} ${catalog.categoryEn}`
              .toLowerCase()
              .includes(f);
          });
          appendLog('info', `Matched ${matched.length} model(s)${f ? ` for "${f}"` : ''}:`);
          const preview = matched.slice(0, 20);
          appendBatchLog(
            preview.map(({ catalog, record }) => ({
              kind: verdictLogKind(record?.status ?? 'INCONCLUSIVE'),
              text: `  [${catalog.index}] ${catalog.id.padEnd(22, ' ')} ${(record?.status ?? 'INCONCLUSIVE').padEnd(13, ' ')} A2=${record?.config.hasAnalyticalRef ? 'yes' : 'no '} β=${record?.config.hasBetaRef ? 'yes' : 'no '}`,
            }))
          );
          if (matched.length > 20) {
            appendLog('dim', `  ... and ${matched.length - 20} more (open "matrix" view to inspect all).`);
          }
          return;
        }

        case 'inspect': {
          const detail = await loadModelDetail(parsed.modelId);
          if (!detail) {
            appendLog('fail', `Model "${parsed.modelId}" not found in registered catalog.`);
            return;
          }
          setSelectedModelId(detail.catalog.id);
          const latest = detail.runs[0];
          const lines: Array<{ kind: TerminalLineKind; text: string }> = [
            {
              kind: verdictLogKind(detail.record.status),
              text: `#${detail.catalog.index} ${detail.catalog.id} (${detail.catalog.nameEn}) · verdict=${detail.record.status} · version=${detail.record.config.modelVersion}`,
            },
            {
              kind: 'dim',
              text: `  repeatRuns=${detail.record.config.repeatRuns} · absTol=${detail.record.config.tolerances.absTol} · relTol=${detail.record.config.tolerances.relTol} · betaEnabled=${Boolean(detail.record.config.customBetaEnabled)}`,
            },
          ];
          if (latest) {
            lines.push({
              kind: 'info',
              text: `  Modules: A1=${latest.modules.A1.status} · A2=${latest.modules.A2.status} · A3=${latest.modules.A3.status} · A4=${latest.modules.A4.status} · A6=${latest.modules.A6.status}`,
            });
            for (const m of latest.analyticalMetrics.slice(0, 4)) {
              lines.push({
                kind: m.passed ? 'pass' : 'fail',
                text: `  [A2 ${m.caseId}] ${m.observable}: ref=${m.reference.toFixed(4)} actual=${m.actual.toFixed(4)} err=${m.absError.toExponential(2)}`,
              });
            }
          } else {
            lines.push({
              kind: 'warn',
              text: `  No recorded run yet. Execute "verify ${detail.catalog.id}" to run.`,
            });
          }
          appendBatchLog(lines);
          return;
        }

        case 'beta': {
          await authFetch(`/api/alpha/models/${encodeURIComponent(parsed.modelId)}/config`, {
            method: 'PATCH',
            body: JSON.stringify({ customBetaEnabled: parsed.enabled }),
          })
            .then(async (res) => {
              if (!res.ok) {
                const err = await res.json();
                appendLog('fail', err.error || `Failed updating Beta toggle for ${parsed.modelId}`);
                return;
              }
              appendLog(
                'pass',
                `Updated ${parsed.modelId}: deep Beta verification=${parsed.enabled ? 'ENABLED' : 'DISABLED'}`
              );
              await Promise.all([loadConsoleData(), loadModelDetail(parsed.modelId)]);
            })
            .catch((e) => appendLog('fail', e instanceof Error ? e.message : String(e)));
          return;
        }

        case 'telemetry': {
          if (parsed.clear) {
            await authFetch('/api/alpha/telemetry/clear', { method: 'POST' });
            await loadConsoleData();
            appendLog('warn', 'Cleared aggregated web user runtime telemetry store.');
            return;
          }
          const snap = await loadConsoleData();
          const list = snap?.tel ?? telemetry;
          if (list.length === 0) {
            appendLog('dim', 'No anonymized web user telemetry events collected yet.');
            return;
          }
          appendLog('info', `Observed web user runtime telemetry (${list.length} model(s)):`);
          appendBatchLog(
            list.slice(0, 15).map((t) => ({
              kind: t.errorCount > 0 ? 'warn' : 'info',
              text: `  ${t.modelId.padEnd(22, ' ')} runs=${String(t.totalRuns).padStart(4, ' ')} errs=${t.errorCount} warns=${t.warningRuns} avgDur=${(t.durationSumMs / Math.max(1, t.totalRuns)).toFixed(2)}ms avgErr=${t.avgRelError === null ? '—' : `${(t.avgRelError * 100).toFixed(3)}%`}`,
            }))
          );
          return;
        }

        case 'acceptance':
          await handleRunAcceptance();
          return;

        case 'audit': {
          const snap = await loadConsoleData();
          const entries = (snap?.aud ?? auditLogs).slice(0, 12);
          appendLog('info', `Latest ${entries.length} admin/security audit events:`);
          appendBatchLog(
            entries.map((a) => ({
              kind: a.outcome === 'denied' ? 'fail' : a.outcome === 'error' ? 'warn' : 'dim',
              text: `  [${a.outcome.toUpperCase()}] ${a.actor} -> ${a.action} (${a.target}): ${a.detail}`,
            }))
          );
          return;
        }

        case 'engines': {
          const snap = await loadConsoleData();
          const poly = snap?.poly ?? polyglotOverview;
          if (!poly) {
            appendLog('warn', 'Polyglot runtime summary unavailable.');
            return;
          }
          appendBatchLog([
            {
              kind: 'info',
              text: `Polyglot Audit: ${poly.audit.totalModels} models · closed_form=${poly.audit.closedFormCount} · rk4=${poly.audit.rk4OdeCount} · nonlinear=${poly.audit.nonlinearCount} · multi_body=${poly.audit.multiBodyCount} · avgTS=${poly.audit.avgTsLatencyMs}ms`,
            },
            ...poly.engines.map((eng) => ({
              kind: (eng.available ? 'pass' : 'dim') as TerminalLineKind,
              text: `  [${eng.language.padEnd(9, ' ')}] ${eng.statusLabel.padEnd(11, ' ')} ${eng.toolchainVersion ?? 'no toolchain'} · models=${eng.supportedModels.length}`,
            })),
          ]);
          return;
        }

        case 'pycheck':
          await handlePythonCrossCheck(parsed.modelId);
          return;

        case 'bench':
          await handlePolyglotBenchmark(parsed.modelId, parsed.iterations ?? 20);
          return;

        case 'verify':
          if (parsed.mode === 'all') {
            await handleStartBatch('batch', {
              enableBeta: parsed.enableBeta,
              repeatRuns: parsed.repeatRuns,
            });
          } else if (parsed.mode === 'changed') {
            await handleStartBatch('changed', {
              enableBeta: parsed.enableBeta,
              repeatRuns: parsed.repeatRuns,
            });
          } else if (parsed.modelId) {
            await handleVerifySingle(parsed.modelId, {
              enableBeta: parsed.enableBeta,
              repeatRuns: parsed.repeatRuns,
            });
          }
          return;

        case 'unknown':
          appendLog('fail', parsed.error);
      }
    },
    [
      appendLog,
      appendBatchLog,
      handleReturnToLab,
      handleLogout,
      loadConsoleData,
      overview,
      polyglotOverview,
      deepBetaDefault,
      models,
      loadModelDetail,
      authFetch,
      telemetry,
      handleRunAcceptance,
      handlePythonCrossCheck,
      handlePolyglotBenchmark,
      auditLogs,
      handleStartBatch,
      handleVerifySingle,
    ]
  );

  const modelIds = useMemo(() => models.map((m) => m.catalog.id), [models]);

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
    const map = new Map<
      string,
      { total: number; passed: number; failed: number; warning: number; inconclusive: number }
    >();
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
      <main className="min-h-screen bg-[#07090E] px-6 py-20 text-slate-100">
        <div className="mx-auto max-w-lg rounded-lg border border-slate-800 bg-[#0D121B] p-8">
          <div className="flex items-center gap-3 text-amber-400">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="font-mono text-lg font-semibold">Alpha Physics Server Required</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            The automated physics verification engine runs on the isolated Express administration backend (
            <code className="font-mono text-slate-200">/api/alpha/*</code>). Ensure the Node server runtime is active.
          </p>
          <button
            type="button"
            onClick={handleReturnToLab}
            className="mt-6 inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-900 px-4 py-2 font-mono text-xs text-slate-200 hover:border-slate-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Physics Lab
          </button>
        </div>
      </main>
    );
  }

  if (!token) {
    const needsSetup = authStatus && !authStatus.configured && !authStatus.envManaged;
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#07090E] px-6 py-16 text-slate-100">
        <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-800 bg-[#0D121B]">
          <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A0E17] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-amber-400" />
              <span className="font-mono text-sm font-semibold text-slate-100">
                Alpha Physics Terminal
              </span>
            </div>
            <button
              type="button"
              onClick={handleReturnToLab}
              className="font-mono text-xs text-slate-400 hover:text-slate-100"
            >
              Exit [Esc]
            </button>
          </div>

          <div className="p-6">
            {needsSetup ? (
              <form onSubmit={handleSetup} className="space-y-4">
                <p className="font-mono text-xs leading-relaxed text-slate-400">
                  First-run initialization: set an administrator secret (min 8 chars) or configure{' '}
                  <code className="text-amber-300">ALPHA_ADMIN_CODE</code> in server environment variables.
                </p>
                <div>
                  <label className="block font-mono text-[11px] text-slate-300">
                    New Admin Code
                  </label>
                  <input
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                    minLength={8}
                    autoFocus
                    className="mt-1.5 w-full rounded border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-slate-300">
                    Confirm Admin Code
                  </label>
                  <input
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    required
                    minLength={8}
                    className="mt-1.5 w-full rounded border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
                {authError && (
                  <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded bg-amber-500 px-4 py-2.5 font-mono text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {authBusy ? 'Configuring...' : 'Initialize & Open Terminal'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="rounded border border-slate-800 bg-[#07090E] px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-slate-400">
                  <div>Plane: Isolated Admin Verification</div>
                  <div>Secret: ALPHA_ADMIN_CODE (server-enforced)</div>
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-slate-300">
                    ALPHA_ADMIN_CODE
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded border border-slate-700 bg-[#07090E] px-3 py-2 focus-within:border-amber-400">
                    <span className="font-mono text-xs text-amber-400">$</span>
                    <input
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      required
                      autoFocus
                      placeholder="Enter administrator code..."
                      className="min-w-0 flex-1 bg-transparent font-mono text-sm text-slate-100 placeholder:text-slate-600 outline-none"
                    />
                  </div>
                </div>
                {authError && (
                  <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded bg-amber-500 px-4 py-2.5 font-mono text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {authBusy ? 'Authenticating...' : 'Authenticate Session'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  const latestRun = modelDetail?.runs[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#07090E] text-slate-100">
      {/* Top Bar Contract: 3 clean zones separated cleanly */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0A0E17]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-6 px-5 py-3 sm:px-8">
          {/* Zone 1: Single-line Wordmark */}
          <span className="font-mono text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            Alpha Physics
          </span>

          {/* Zone 2: Concise single-line section links */}
          <nav className="flex items-center gap-1 overflow-x-auto rounded border border-slate-800 bg-[#07090E] p-1">
            {(
              [
                ['terminal', 'Terminal'],
                ['matrix', `Matrix (${models.length})`],
                ['inspector', 'Inspector'],
                ['polyglot', 'Polyglot'],
                ['telemetry', `Telemetry (${telemetry.length})`],
                ['audit', 'Audit'],
                ['suite', 'Suite'],
              ] as [AlphaTerminalView, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`rounded px-3 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                  view === id
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Deep Beta option + primary verify + session exit */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDeepBetaDefault((v) => !v)}
              aria-pressed={deepBetaDefault}
              title="Toggle optional Beta cross-check for verification runs"
              className={`rounded border px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                deepBetaDefault
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-[#0D121B] text-slate-400 hover:text-slate-200'
              }`}
            >
              Beta: {deepBetaDefault ? 'ON' : 'OFF'}
            </button>

            {activeJob ? (
              <button
                type="button"
                onClick={() => handleCancelJob(activeJob.jobId)}
                className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/15 px-3 py-1.5 font-mono text-xs text-red-300 hover:bg-red-500/25 whitespace-nowrap shrink-0"
              >
                <Square className="h-3 w-3" />
                Cancel ({activeJob.completed}/{activeJob.total})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartBatch('batch')}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 font-mono text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Play className="h-3 w-3" />
                Verify All
              </button>
            )}

            <button
              type="button"
              onClick={handleReturnToLab}
              className="inline-flex items-center gap-1 rounded border border-slate-800 px-2.5 py-1.5 font-mono text-xs text-slate-400 hover:border-slate-600 hover:text-slate-100 whitespace-nowrap shrink-0"
              title="Return to Physics Lab"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Lab
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center rounded border border-slate-800 p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-300 shrink-0"
              title="Lock & Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-5 sm:px-8">
        {bannerMsg && (
          <div className="mb-4 flex items-center justify-between rounded border border-slate-800 bg-[#0E131D] px-4 py-2 font-mono text-xs text-slate-200">
            <span>{bannerMsg}</span>
            <button
              type="button"
              onClick={() => setBannerMsg(null)}
              className="text-slate-400 hover:text-slate-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* VIEW 1: HYBRID TERMINAL SPLIT WORKSPACE */}
        {view === 'terminal' && (
          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <AlphaTerminalPanel
              lines={terminalLines}
              modelIds={modelIds}
              busy={busyAction !== null}
              betaDefaultOn={deepBetaDefault}
              onExecute={executeCliCommand}
              mode="full"
            />

            <div className="space-y-4">
              {/* Compact Registry KPI Matrix */}
              {overview && (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 lg:grid-cols-3">
                  {[
                    { label: 'Models', val: overview.counts.total, cls: 'text-slate-100' },
                    { label: 'Passed', val: overview.counts.passed, cls: 'text-emerald-400' },
                    { label: 'Failed', val: overview.counts.failed, cls: 'text-red-400' },
                    { label: 'Warning', val: overview.counts.warning, cls: 'text-amber-400' },
                    {
                      label: 'Inconclusive',
                      val: overview.counts.inconclusive,
                      cls: 'text-cyan-400',
                    },
                    {
                      label: 'Web Runs',
                      val: overview.telemetrySummary.totalRuns,
                      cls: 'text-slate-200',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-lg border border-slate-800 bg-[#0D121B] px-3.5 py-3"
                    >
                      <div className="font-mono text-[11px] text-slate-400">{kpi.label}</div>
                      <div className={`mt-1 font-mono text-xl font-semibold tabular ${kpi.cls}`}>
                        {kpi.val}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Focused Model Quick-Inspector */}
              <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-slate-400">
                      Active Target · Single Registry
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="truncate font-mono text-sm font-semibold text-slate-100">
                        {modelDetail ? `${modelDetail.catalog.index} ${modelDetail.catalog.id}` : selectedModelId}
                      </span>
                      {modelDetail && (
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusToneDark(
                            modelDetail.record.status
                          )}`}
                        >
                          {modelDetail.record.status}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleVerifySingle(selectedModelId, { enableBeta: false })}
                      disabled={busyAction !== null}
                      className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-slate-500 disabled:opacity-40 whitespace-nowrap"
                    >
                      Run Check
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleVerifySingle(selectedModelId, { enableBeta: true })}
                      disabled={busyAction !== null}
                      className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 whitespace-nowrap"
                    >
                      Deep +β
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('inspector')}
                      className="rounded border border-slate-800 px-2.5 py-1 font-mono text-[11px] text-cyan-400 hover:border-cyan-500/40 whitespace-nowrap"
                    >
                      Open
                    </button>
                  </div>
                </div>

                {latestRun ? (
                  <div className="mt-3 space-y-2.5">
                    <div className="grid grid-cols-5 gap-1.5">
                      {(
                        [
                          latestRun.modules.A1,
                          latestRun.modules.A2,
                          latestRun.modules.A3,
                          latestRun.modules.A4,
                          latestRun.modules.A6,
                        ] as const
                      ).map((m) => (
                        <div
                          key={m.moduleId}
                          className="rounded border border-slate-800 bg-[#07090E] p-2 text-center"
                        >
                          <div className="font-mono text-[11px] font-semibold text-slate-300">
                            {m.moduleId}
                          </div>
                          <div
                            className={`mt-1 font-mono text-[10px] ${
                              m.status === 'PASSED'
                                ? 'text-emerald-400'
                                : m.status === 'FAILED'
                                  ? 'text-red-400'
                                  : m.status === 'WARNING'
                                    ? 'text-amber-400'
                                    : 'text-slate-500'
                            }`}
                          >
                            {m.status}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="font-mono text-[11px] text-slate-400">
                      {latestRun.verdictReasons[0]}
                    </div>

                    {latestRun.analyticalMetrics.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left font-mono text-[11px] tabular">
                          <thead>
                            <tr className="border-b border-slate-800 text-slate-500">
                              <th className="pb-1.5 font-medium">Observable</th>
                              <th className="pb-1.5 text-right font-medium">Ref</th>
                              <th className="pb-1.5 text-right font-medium">Actual</th>
                              <th className="pb-1.5 text-right font-medium">Err</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70">
                            {latestRun.analyticalMetrics.slice(0, 4).map((m, i) => (
                              <tr key={i}>
                                <td className="py-1.5 text-slate-300">{m.observable}</td>
                                <td className="py-1.5 text-right text-slate-400">
                                  {m.reference.toFixed(3)}
                                </td>
                                <td className="py-1.5 text-right text-slate-200">
                                  {m.actual.toFixed(3)}
                                </td>
                                <td
                                  className={`py-1.5 text-right ${
                                    m.passed ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {m.absError.toExponential(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="py-4 font-mono text-xs text-slate-500">
                    No verification run yet. Execute "verify {selectedModelId}" in CLI or click Run Check.
                  </p>
                )}
              </div>

              {/* Compact Category Gate Breakdown */}
              <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-mono text-xs font-semibold text-slate-200">
                    Category Breakdown (8 Domains)
                  </h2>
                  <button
                    type="button"
                    onClick={() => void handleStartBatch('changed')}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300 hover:underline disabled:opacity-40"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Verify Changed ({overview?.counts.needsRetest ?? 0})
                  </button>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left font-mono text-[11px] tabular">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-500">
                        <th className="pb-1.5 font-medium">Domain</th>
                        <th className="pb-1.5 text-right font-medium">Tot</th>
                        <th className="pb-1.5 text-right font-medium">Pass</th>
                        <th className="pb-1.5 text-right font-medium">Fail</th>
                        <th className="pb-1.5 text-right font-medium">Warn</th>
                        <th className="pb-1.5 text-right font-medium">Inc</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {categoryBreakdown.map(([cat, st]) => (
                        <tr key={cat}>
                          <td className="py-1.5 font-sans text-slate-300">{cat}</td>
                          <td className="py-1.5 text-right text-slate-200">{st.total}</td>
                          <td className="py-1.5 text-right text-emerald-400">{st.passed}</td>
                          <td className="py-1.5 text-right text-red-400">{st.failed}</td>
                          <td className="py-1.5 text-right text-amber-400">{st.warning}</td>
                          <td className="py-1.5 text-right text-slate-500">{st.inconclusive}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: MODELS MATRIX */}
        {view === 'matrix' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-[#0D121B] p-4">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by model ID, index, or physics name..."
                  className="w-full rounded border border-slate-700 bg-[#07090E] py-1.5 pl-8 pr-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-amber-400"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-200"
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
                className="rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-200"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0D121B]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0A0E17] font-mono text-[11px] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Model</th>
                    <th className="px-3 py-2.5 font-medium">Category</th>
                    <th className="px-3 py-2.5 font-medium">Version</th>
                    <th className="px-3 py-2.5 font-medium">Refs</th>
                    <th className="px-3 py-2.5 font-medium">Verdict</th>
                    <th className="px-3 py-2.5 text-right font-medium">Confidence</th>
                    <th className="px-3 py-2.5 text-right font-medium">A1 Mean</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredModels.map(({ catalog, record }) => (
                    <tr
                      key={catalog.id}
                      onClick={() => {
                        setSelectedModelId(catalog.id);
                        setView('inspector');
                      }}
                      className="cursor-pointer transition-colors hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-100">
                          <span className="mr-1.5 font-mono text-slate-500">{catalog.index}</span>
                          {catalog.nameEn}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{catalog.id}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-400">{catalog.categoryEn}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-300">
                        {record?.config.modelVersion}
                        {record?.needsRetest && (
                          <span className="ml-2 text-amber-400">· retest</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-400">
                        {record?.config.hasAnalyticalRef ? 'A2' : ''}
                        {record?.config.hasAnalyticalRef && record?.config.hasBetaRef ? ' / ' : ''}
                        {record?.config.hasBetaRef ? 'β' : ''}
                        {!record?.config.hasAnalyticalRef && !record?.config.hasBetaRef ? '—' : ''}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${statusToneDark(
                            record?.status ?? 'INCONCLUSIVE'
                          )}`}
                        >
                          {record?.status ?? 'INCONCLUSIVE'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular text-slate-200">
                        {record?.latestSummary ? `${record.latestSummary.confidenceScore}%` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular text-slate-300">
                        {record?.latestSummary ? `${record.latestSummary.a1MeanMs.toFixed(2)} ms` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleVerifySingle(catalog.id);
                            }}
                            disabled={busyAction === `verify_${catalog.id}`}
                            className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-slate-500"
                          >
                            {busyAction === `verify_${catalog.id}` ? '...' : 'Verify'}
                          </button>
                          {record?.config.hasBetaRef && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleVerifySingle(catalog.id, { enableBeta: true });
                              }}
                              disabled={busyAction === `verify_${catalog.id}`}
                              className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-300 hover:bg-amber-500/20"
                              title="Verify with deep Beta cross-check"
                            >
                              +β
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 3: INSPECTOR */}
        {view === 'inspector' && modelDetail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs text-slate-500">#{modelDetail.catalog.index}</span>
                  <h2 className="font-mono text-lg font-semibold text-slate-100">
                    {modelDetail.catalog.nameEn}
                  </h2>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${statusToneDark(
                      modelDetail.record.status
                    )}`}
                  >
                    {modelDetail.record.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-400">
                  id={modelDetail.catalog.id} · version={modelDetail.record.config.modelVersion} · solver=
                  {modelDetail.record.config.solverVersion}
                </p>
                {latestRun && (
                  <ul className="mt-2.5 space-y-1 font-mono text-xs text-slate-400">
                    {latestRun.verdictReasons.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedModelId}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  className="rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                >
                  {models.map((m) => (
                    <option key={m.catalog.id} value={m.catalog.id}>
                      {m.catalog.index}. {m.catalog.id}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleVerifySingle(modelDetail.catalog.id, { enableBeta: false })}
                  disabled={busyAction === `verify_${modelDetail.catalog.id}`}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-slate-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Standard
                </button>
                <button
                  type="button"
                  onClick={() => void handleVerifySingle(modelDetail.catalog.id, { enableBeta: true })}
                  disabled={busyAction === `verify_${modelDetail.catalog.id}`}
                  className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 font-mono text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  Deep Verify (+β)
                </button>
              </div>
            </div>

            {/* Config / Tolerance Policy */}
            <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-slate-400" />
                <h3 className="font-mono text-sm font-medium text-slate-100">
                  Verification Thresholds & Beta Policy
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Justification: {modelDetail.record.config.tolerances.justification}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-6">
                <div>
                  <label className="block font-mono text-[11px] text-slate-400">Repeat Runs (N)</label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={cfgRepeatRuns}
                    onChange={(e) => setCfgRepeatRuns(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-slate-400">Abs Tolerance</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={cfgAbsTol}
                    onChange={(e) => setCfgAbsTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-slate-400">Rel Tolerance</label>
                  <input
                    type="number"
                    step="0.0005"
                    value={cfgRelTol}
                    onChange={(e) => setCfgRelTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] text-slate-400">Beta Rel Tol</label>
                  <input
                    type="number"
                    step="0.001"
                    value={cfgBetaTol}
                    onChange={(e) => setCfgBetaTol(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1 font-mono text-xs text-slate-100"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 font-mono text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={cfgBetaEnabled}
                      onChange={(e) => setCfgBetaEnabled(e.target.checked)}
                    />
                    Enable Beta (A3)
                  </label>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveModelConfig()}
                    disabled={busyAction === 'save_model_cfg'}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 hover:border-amber-400"
                  >
                    Save Config
                  </button>
                </div>
              </div>
            </div>

            {!latestRun ? (
              <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-8 text-center font-mono text-xs text-slate-500">
                No recorded verification run for {modelDetail.catalog.id} yet.
              </div>
            ) : (
              <>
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
                    <div key={mod.moduleId} className="rounded-lg border border-slate-800 bg-[#0D121B] p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-slate-100">
                          {mod.moduleId}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusToneDark(
                            mod.status
                          )}`}
                        >
                          {mod.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-slate-200">{mod.name}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{mod.summary}</p>
                      <p className="mt-2 font-mono text-[10px] text-slate-500 tabular">
                        {mod.durationMs.toFixed(2)} ms
                      </p>
                    </div>
                  ))}
                </div>

                {latestRun.analyticalMetrics.length > 0 && (
                  <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                    <h3 className="font-mono text-sm font-medium text-slate-100">
                      A2 — Closed-Form Analytical Verification
                    </h3>
                    {modelDetail.referenceMeta.analytical && (
                      <p className="mt-1 text-xs text-slate-400">
                        {modelDetail.referenceMeta.analytical.description}
                      </p>
                    )}
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                            <th className="pb-2 font-medium">Case</th>
                            <th className="pb-2 font-medium">Observable</th>
                            <th className="pb-2 text-right font-medium">Reference</th>
                            <th className="pb-2 text-right font-medium">Actual</th>
                            <th className="pb-2 text-right font-medium">Abs Err</th>
                            <th className="pb-2 text-right font-medium">Rel Err</th>
                            <th className="pb-2 text-right font-medium">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 font-mono tabular">
                          {latestRun.analyticalMetrics.map((m, idx) => (
                            <tr key={idx}>
                              <td className="py-2 font-sans text-slate-400">{m.caseId}</td>
                              <td className="py-2 font-sans text-slate-200">
                                {m.observable} ({m.unit})
                              </td>
                              <td className="py-2 text-right text-slate-300">{m.reference.toFixed(4)}</td>
                              <td className="py-2 text-right text-slate-100">{m.actual.toFixed(4)}</td>
                              <td className="py-2 text-right text-slate-300">
                                {m.absError.toExponential(2)}
                              </td>
                              <td className="py-2 text-right text-slate-300">
                                {m.relError === null
                                  ? 'N/A (ref=0)'
                                  : `${(m.relError * 100).toFixed(4)}%`}
                              </td>
                              <td className="py-2 text-right">
                                {m.passed ? (
                                  <span className="text-emerald-400">PASS</span>
                                ) : (
                                  <span className="text-red-400">FAIL</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {latestRun.betaComparisons.length > 0 && (
                  <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                    <h3 className="font-mono text-sm font-medium text-amber-300">
                      A3 — Independent Beta Solver ({modelDetail.referenceMeta.beta?.algorithmName ?? 'Beta'})
                    </h3>
                    {modelDetail.referenceMeta.beta && (
                      <p className="mt-1 text-xs text-slate-400">
                        {modelDetail.referenceMeta.beta.description}
                      </p>
                    )}
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                            <th className="pb-2 font-medium">Observable</th>
                            <th className="pb-2 text-right font-medium">Primary</th>
                            <th className="pb-2 text-right font-medium">Beta Solver</th>
                            <th className="pb-2 text-right font-medium">Discrepancy</th>
                            <th className="pb-2 text-right font-medium">Rel Diff</th>
                            <th className="pb-2 text-right font-medium">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 font-mono tabular">
                          {latestRun.betaComparisons.map((b, idx) => (
                            <tr key={idx}>
                              <td className="py-2 font-sans text-slate-200">
                                {b.observable} ({b.unit})
                              </td>
                              <td className="py-2 text-right text-slate-200">{b.primaryValue.toFixed(4)}</td>
                              <td className="py-2 text-right text-amber-300">{b.betaValue.toFixed(4)}</td>
                              <td className="py-2 text-right text-slate-300">
                                {b.discrepancy.toExponential(2)}
                              </td>
                              <td className="py-2 text-right text-slate-300">
                                {b.relDiscrepancy === null
                                  ? 'N/A'
                                  : `${(b.relDiscrepancy * 100).toFixed(3)}%`}
                              </td>
                              <td className="py-2 text-right">
                                {b.passed ? (
                                  <span className="text-emerald-400">PASS</span>
                                ) : (
                                  <span className="text-red-400">FAIL</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                    <h3 className="font-mono text-sm font-medium text-slate-100">
                      A6 — Physical Logic & Stability Laws
                    </h3>
                    <div className="mt-3 space-y-2">
                      {latestRun.assertions.map((a) => (
                        <div
                          key={a.ruleId}
                          className="rounded border border-slate-800 bg-[#07090E] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between font-mono">
                            <span className="text-[11px] font-semibold text-slate-200">{a.ruleId}</span>
                            <span
                              className={`text-[10px] ${
                                !a.applicable
                                  ? 'text-slate-500'
                                  : a.passed
                                    ? 'text-emerald-400'
                                    : 'text-red-400'
                              }`}
                            >
                              {!a.applicable ? 'EXEMPT' : a.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-400">{a.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-slate-400" />
                      <h3 className="font-mono text-sm font-medium text-slate-100">
                        Run History ({modelDetail.runs.length})
                      </h3>
                    </div>
                    <div className="mt-3 space-y-2">
                      {modelDetail.runs.map((r) => (
                        <div
                          key={r.runId}
                          className="flex items-center justify-between rounded border border-slate-800 bg-[#07090E] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-mono text-[11px] text-slate-200">
                              {r.trigger} · {r.modelVersion}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {new Date(r.timestamp).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusToneDark(
                                r.finalVerdict
                              )}`}
                            >
                              {r.finalVerdict}
                            </span>
                            <div className="mt-1 font-mono text-[10px] text-slate-400 tabular">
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

        {/* VIEW 3B: POLYGLOT ENGINE WORKBENCH */}
        {view === 'polyglot' && polyglotOverview && (
          <div className="space-y-5">
            {/* 4-Engine Runtime Matrix */}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              {polyglotOverview.engines.map((eng) => (
                <div key={eng.language} className="rounded-lg border border-slate-800 bg-[#0D121B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-100">
                      {eng.displayName}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        eng.statusLabel === 'READY'
                          ? 'text-emerald-400'
                          : eng.statusLabel === 'DEGRADED'
                            ? 'text-amber-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {eng.statusLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                    {eng.toolchainVersion ?? 'Toolchain not installed'}
                    {' · '}
                    <span className="tabular text-slate-300">{eng.supportedModels.length}</span> models
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{eng.role}</p>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-slate-500">
                    {eng.diagnostics}
                  </p>
                </div>
              ))}
            </div>

            {/* Interactive Python Parity & C++ Benchmark Workbench */}
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="font-mono text-sm font-semibold text-slate-100">
                      Cross-Language Parity & Benchmark Runner
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Run independent Python 3.11 JSON stdio checks or native C++17 benchmarks against TypeScript Core.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedModelId}
                      onChange={(e) => setSelectedModelId(e.target.value)}
                      className="rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                    >
                      {models.map((m) => (
                        <option key={m.catalog.id} value={m.catalog.id}>
                          {m.catalog.index}. {m.catalog.id}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handlePythonCrossCheck(selectedModelId)}
                      disabled={busyAction !== null}
                      className="rounded border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40"
                    >
                      {busyAction === `py_${selectedModelId}` ? 'Running...' : 'Py 3.11 Check'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePolyglotBenchmark(selectedModelId, 20)}
                      disabled={busyAction !== null}
                      className="rounded bg-amber-500 px-3 py-1.5 font-mono text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                    >
                      {busyAction === `bench_${selectedModelId}` ? 'Timing...' : 'Bench N=20'}
                    </button>
                  </div>
                </div>

                {polyglotParity ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                      <span className="text-slate-200">
                        Python Cross-Check · {polyglotParity.modelId}
                      </span>
                      <span className={polyglotParity.passed ? 'text-emerald-400' : 'text-red-400'}>
                        {polyglotParity.passed ? 'PARITY PASSED' : 'PARITY DIVERGED'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono text-xs tabular">
                      <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                        <div className="text-[11px] text-slate-500">TS Core</div>
                        <div className="mt-0.5 text-slate-100">
                          {polyglotParity.tsLatencyMs.toFixed(3)} ms
                        </div>
                      </div>
                      <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                        <div className="text-[11px] text-slate-500">Python 3.11</div>
                        <div className="mt-0.5 text-cyan-300">
                          {polyglotParity.secondaryLatencyMs.toFixed(3)} ms
                        </div>
                      </div>
                      <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                        <div className="text-[11px] text-slate-500">Max Pos Diff</div>
                        <div className="mt-0.5 text-slate-100">
                          {polyglotParity.maxPositionDiff.toExponential(2)}
                        </div>
                      </div>
                      <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                        <div className="text-[11px] text-slate-500">Max Energy Diff</div>
                        <div className="mt-0.5 text-slate-100">
                          {polyglotParity.maxEnergyDiff.toExponential(2)}
                        </div>
                      </div>
                    </div>

                    {polyglotParity.extraMeta?.mcTrials !== undefined && (
                      <div className="rounded border border-slate-800 bg-[#07090E] px-3 py-2 font-mono text-[11px] text-slate-300 tabular">
                        Monte Carlo Perturbation ({String(polyglotParity.extraMeta.mcTrials)} trials): final separation max ={' '}
                        {Number(polyglotParity.extraMeta.mcSpreadMaxRad ?? 0).toFixed(4)} rad · mean ={' '}
                        {Number(polyglotParity.extraMeta.mcSpreadMeanRad ?? 0).toFixed(4)} rad · diverging (≥0.1 rad) ={' '}
                        {String(polyglotParity.extraMeta.lyapunovDivCount)}
                      </div>
                    )}

                    {polyglotParity.summaryComparisons.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left font-mono text-[11px] tabular">
                          <thead>
                            <tr className="border-b border-slate-800 text-slate-500">
                              <th className="pb-1.5 font-medium">Observable</th>
                              <th className="pb-1.5 text-right font-medium">TS Primary</th>
                              <th className="pb-1.5 text-right font-medium">Python Ref</th>
                              <th className="pb-1.5 text-right font-medium">Rel Diff</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70">
                            {polyglotParity.summaryComparisons.map((c) => (
                              <tr key={c.labelEn}>
                                <td className="py-1.5 font-sans text-slate-300">
                                  {c.labelEn} ({c.unit})
                                </td>
                                <td className="py-1.5 text-right text-slate-200">
                                  {c.tsValue.toFixed(4)}
                                </td>
                                <td className="py-1.5 text-right text-cyan-300">
                                  {c.secondaryValue.toFixed(4)}
                                </td>
                                <td className="py-1.5 text-right text-emerald-400">
                                  {(c.relDiff * 100).toFixed(5)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-4 font-mono text-xs text-slate-500">
                    Select any supported model (e.g. double_pendulum, t02_carnot_second_law, a02_nbody_three_body) and click Py 3.11 Check.
                  </p>
                )}

                {polyglotBench && (
                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                      <span className="text-slate-200">
                        Multi-Language Benchmark · {polyglotBench.modelId} (N={polyglotBench.iterations})
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{polyglotBench.rule5Verdict}</p>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left font-mono text-[11px] tabular">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-500">
                            <th className="pb-1.5 font-medium">Engine</th>
                            <th className="pb-1.5 font-medium">Status</th>
                            <th className="pb-1.5 text-right font-medium">Avg Solve</th>
                            <th className="pb-1.5 text-right font-medium">Pos Diff</th>
                            <th className="pb-1.5 text-right font-medium">Verdict</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {polyglotBench.results.map((r) => (
                            <tr key={r.engine}>
                              <td className="py-1.5 text-slate-200">{r.engine}</td>
                              <td
                                className={`py-1.5 ${
                                  r.statusLabel === 'READY' ? 'text-emerald-400' : 'text-slate-500'
                                }`}
                              >
                                {r.statusLabel}
                              </td>
                              <td className="py-1.5 text-right text-slate-100">
                                {r.avgSolveMs === null ? '—' : `${r.avgSolveMs.toFixed(3)} ms`}
                              </td>
                              <td className="py-1.5 text-right text-slate-300">
                                {r.maxPosDivergenceVsTs === null
                                  ? '—'
                                  : r.maxPosDivergenceVsTs.toExponential(1)}
                              </td>
                              <td className="py-1.5 text-right text-amber-300">{r.verdict}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* T1 Workload Audit Summary & 5 Governance Rules */}
              <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
                <h2 className="font-mono text-sm font-semibold text-slate-100">
                  T1 TypeScript Core Workload Audit ({polyglotOverview.audit.totalModels} Models)
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono tabular">
                  <div className="rounded border border-slate-800 bg-[#07090E] p-3">
                    <div className="text-[11px] text-slate-400">Closed Form</div>
                    <div className="mt-1 text-lg font-semibold text-slate-100">
                      {polyglotOverview.audit.closedFormCount}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#07090E] p-3">
                    <div className="text-[11px] text-slate-400">RK4 / Nonlinear</div>
                    <div className="mt-1 text-lg font-semibold text-amber-300">
                      {polyglotOverview.audit.rk4OdeCount + polyglotOverview.audit.nonlinearCount}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#07090E] p-3">
                    <div className="text-[11px] text-slate-400">Multi-Body</div>
                    <div className="mt-1 text-lg font-semibold text-cyan-300">
                      {polyglotOverview.audit.multiBodyCount}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#07090E] p-3">
                    <div className="text-[11px] text-slate-400">Avg / Max TS</div>
                    <div className="mt-1 text-sm font-semibold text-emerald-400">
                      {polyglotOverview.audit.avgTsLatencyMs} / {polyglotOverview.audit.maxTsLatencyMs} ms
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3">
                  <div className="font-mono text-xs font-medium text-slate-300">
                    Enforced Polyglot Architecture Rules (T1–T7)
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
                    {polyglotOverview.audit.rulesEnforced.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                  <span className="font-mono text-[11px] text-slate-500">Quick benchmarks:</span>
                  {['double_pendulum', 'orbit', 'a02_nbody_three_body', 't02_carnot_second_law'].map(
                    (id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => void handlePolyglotBenchmark(id, 20)}
                        disabled={busyAction !== null}
                        className="rounded border border-slate-700 bg-[#07090E] px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                      >
                        {id}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* T7 Model-Level Engine Assignment Table */}
            <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPolyglotScope('priority')}
                    className={`rounded px-3 py-1.5 font-mono text-xs ${
                      polyglotScope === 'priority'
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    Priority & Polyglot Models
                  </button>
                  <button
                    type="button"
                    onClick={() => setPolyglotScope('all')}
                    className={`rounded px-3 py-1.5 font-mono text-xs ${
                      polyglotScope === 'all'
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    All {polyglotOverview.audit.totalModels} Models
                  </button>
                </div>
                <input
                  type="text"
                  value={polyglotSearch}
                  onChange={(e) => setPolyglotSearch(e.target.value)}
                  placeholder="Filter model ID or workload..."
                  className="w-64 rounded border border-slate-700 bg-[#07090E] px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-amber-400"
                />
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                    <tr>
                      <th className="pb-2 font-medium">Model</th>
                      <th className="pb-2 font-medium">Workload</th>
                      <th className="pb-2 text-right font-medium">TS Time</th>
                      <th className="pb-2 font-medium pl-4">Verdict</th>
                      <th className="pb-2 font-medium">T7 Rationale</th>
                      <th className="pb-2 text-right font-medium">Cross-Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {polyglotOverview.audit.entries
                      .filter((entry) => {
                        if (polyglotScope === 'priority' && entry.recommendation === 'TS_SUFFICIENT') {
                          return false;
                        }
                        const q = polyglotSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${entry.modelId} ${entry.nameEn} ${entry.workloadClass} ${entry.recommendation}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .map((entry) => (
                        <tr key={entry.modelId}>
                          <td className="py-2">
                            <span className="font-mono text-slate-200">{entry.modelId}</span>
                            <div className="text-[11px] text-slate-500">{entry.nameEn}</div>
                          </td>
                          <td className="py-2 font-mono text-[11px] text-slate-300">
                            {entry.workloadClass}
                          </td>
                          <td className="py-2 text-right font-mono tabular text-slate-200">
                            {entry.tsLatencyMs.toFixed(3)} ms
                          </td>
                          <td className="py-2 pl-4 font-mono text-[11px]">
                            <span
                              className={
                                entry.recommendation === 'CANDIDATE_NATIVE'
                                  ? 'text-amber-300'
                                  : entry.recommendation === 'VERIFY_PYTHON'
                                    ? 'text-cyan-300'
                                    : 'text-emerald-400'
                              }
                            >
                              {entry.recommendation}
                            </span>
                          </td>
                          <td className="py-2 max-w-md text-[11px] text-slate-400">
                            {entry.rule5Rationale}
                          </td>
                          <td className="py-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {entry.recommendedVerification === 'python' && (
                                <button
                                  type="button"
                                  onClick={() => void handlePythonCrossCheck(entry.modelId)}
                                  disabled={busyAction !== null}
                                  className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] text-cyan-300 hover:bg-cyan-500/20"
                                >
                                  Py Check
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handlePolyglotBenchmark(entry.modelId, 20)}
                                disabled={busyAction !== null}
                                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-200 hover:border-amber-400"
                              >
                                Bench
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: WEB RUNTIME TELEMETRY (A5) */}
        {view === 'telemetry' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0D121B] p-4 text-xs">
              <div className="flex items-center gap-2.5 text-slate-300">
                <Activity className="h-4 w-4 text-cyan-400" />
                <span>
                  A5 Web Telemetry records aggregate N runs & runtime client errors across live browser sessions (zero PII, strictly separated from math verdicts).
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await authFetch('/api/alpha/telemetry/clear', { method: 'POST' });
                  appendLog('warn', 'Cleared telemetry store.');
                  await loadConsoleData();
                }}
                className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-red-500/50"
              >
                Clear Telemetry
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0D121B]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0A0E17] font-mono text-[11px] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Model</th>
                    <th className="px-3 py-2.5 text-right font-medium">Web Runs (N)</th>
                    <th className="px-3 py-2.5 text-right font-medium">Client Errors</th>
                    <th className="px-3 py-2.5 text-right font-medium">Warnings</th>
                    <th className="px-3 py-2.5 text-right font-medium">Avg / Max Duration</th>
                    <th className="px-3 py-2.5 text-right font-medium">Avg Rel Error</th>
                    <th className="px-4 py-2.5 text-right font-medium">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 font-mono tabular">
                  {telemetry.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center font-sans text-slate-500">
                        No web user simulation runs captured yet.
                      </td>
                    </tr>
                  ) : (
                    telemetry.map((t) => (
                      <tr key={t.modelId}>
                        <td className="px-4 py-2.5 font-medium text-cyan-300">{t.modelId}</td>
                        <td className="px-3 py-2.5 text-right text-slate-200">{t.totalRuns}</td>
                        <td className="px-3 py-2.5 text-right text-red-400">{t.errorCount}</td>
                        <td className="px-3 py-2.5 text-right text-amber-400">{t.warningRuns}</td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {(t.durationSumMs / Math.max(1, t.totalRuns)).toFixed(2)} /{' '}
                          {t.durationMaxMs.toFixed(2)} ms
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-200">
                          {t.avgRelError === null ? '—' : `${(t.avgRelError * 100).toFixed(3)}%`}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-500">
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

        {/* VIEW 5: REGRESSIONS & SECURITY AUDIT */}
        {view === 'audit' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <h2 className="font-mono text-sm font-semibold text-slate-100">
                  Failures, Warnings & Regressions
                </h2>
              </div>
              <div className="mt-4 space-y-2.5">
                {regressions.length === 0 ? (
                  <p className="py-6 text-center font-mono text-xs text-slate-500">
                    Zero regressions or failures recorded.
                  </p>
                ) : (
                  regressions.map((r) => (
                    <div
                      key={r.runId}
                      onClick={() => {
                        setSelectedModelId(r.modelId);
                        setView('inspector');
                      }}
                      className="cursor-pointer rounded border border-slate-800 bg-[#07090E] p-3 text-xs hover:border-slate-600"
                    >
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-semibold text-slate-100">{r.modelId}</span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${statusToneDark(
                            r.finalVerdict
                          )}`}
                        >
                          {r.finalVerdict}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-400">{r.verdictReasons[0]}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <h2 className="font-mono text-sm font-semibold text-slate-100">
                Security & Admin Audit Log
              </h2>
              <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto">
                {auditLogs.map((a) => (
                  <div
                    key={a.id}
                    className="rounded border border-slate-800 bg-[#07090E] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-slate-200">
                        {a.actor} · {a.action} ({a.target})
                      </span>
                      <span
                        className={
                          a.outcome === 'denied'
                            ? 'text-red-400'
                            : a.outcome === 'error'
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                        }
                      >
                        {a.outcome.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">{a.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 6: PIPELINE CONFIG & 12 ACCEPTANCE TESTS */}
        {view === 'suite' && (
          <div className="grid gap-5 lg:grid-cols-2">
            {pipelineCfg && (
              <form
                onSubmit={handleSavePipelineConfig}
                className="rounded-lg border border-slate-800 bg-[#0D121B] p-5"
              >
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-slate-400" />
                  <h2 className="font-mono text-sm font-semibold text-slate-100">
                    Pipeline Budgets & Scheduler
                  </h2>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[11px] text-slate-400">
                      Concurrency (1–8)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={pipelineCfg.concurrency}
                      onChange={(e) =>
                        setPipelineCfg({ ...pipelineCfg, concurrency: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] text-slate-400">
                      Per-Model Timeout (ms)
                    </label>
                    <input
                      type="number"
                      min={500}
                      max={60000}
                      value={pipelineCfg.timeoutMs}
                      onChange={(e) =>
                        setPipelineCfg({ ...pipelineCfg, timeoutMs: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] text-slate-400">
                      Default A1 Repeat Runs (N)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={pipelineCfg.defaultRepeatRuns}
                      onChange={(e) =>
                        setPipelineCfg({
                          ...pipelineCfg,
                          defaultRepeatRuns: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] text-slate-400">
                      Telemetry Retention (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={pipelineCfg.telemetryRetentionDays}
                      onChange={(e) =>
                        setPipelineCfg({
                          ...pipelineCfg,
                          telemetryRetentionDays: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] text-slate-400">
                      Scheduled Interval (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      value={pipelineCfg.scheduledIntervalMinutes}
                      onChange={(e) =>
                        setPipelineCfg({
                          ...pipelineCfg,
                          scheduledIntervalMinutes: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 font-mono text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={pipelineCfg.scheduledEnabled}
                        onChange={(e) =>
                          setPipelineCfg({ ...pipelineCfg, scheduledEnabled: e.target.checked })
                        }
                      />
                      Enable Scheduled Sweep
                    </label>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'save_pipeline'}
                  className="mt-4 rounded bg-amber-500 px-4 py-2 font-mono text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  Save Pipeline Configuration
                </button>
              </form>
            )}

            <div className="rounded-lg border border-slate-800 bg-[#0D121B] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-sm font-semibold text-slate-100">
                  12 Isolated Acceptance Tests
                </h2>
                <button
                  type="button"
                  onClick={() => void handleRunAcceptance()}
                  disabled={busyAction === 'acceptance'}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-xs text-slate-200 hover:border-amber-400"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {busyAction === 'acceptance' ? 'Running...' : 'Run Suite'}
                </button>
              </div>
              {!acceptanceReport ? (
                <p className="mt-6 text-center font-mono text-xs text-slate-500">
                  Run the 12 isolated self-tests (T1–T12) to verify determinism, analytical error checks, Beta solvers, PII telemetry filtering, and auth boundaries.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  <div className="mb-3 flex items-center justify-between rounded border border-slate-800 bg-[#07090E] px-3 py-2 font-mono text-xs">
                    <span className="text-slate-200">
                      Result: {acceptanceReport.passed}/{acceptanceReport.total} PASSED
                    </span>
                    <span
                      className={
                        acceptanceReport.failed === 0 ? 'text-emerald-400' : 'text-red-400'
                      }
                    >
                      {acceptanceReport.failed === 0 ? 'ALL GATES PASS' : `${acceptanceReport.failed} FAILED`}
                    </span>
                  </div>
                  {acceptanceReport.results.map((r) => (
                    <div
                      key={r.id}
                      className="rounded border border-slate-800 bg-[#07090E] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-mono font-medium text-slate-200">
                          {r.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-red-400" />
                          )}
                          <span>{r.id}</span> · {r.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular">
                          {r.durationMs} ms
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{r.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Persistent Docked CLI Prompt on non-terminal views */}
      {view !== 'terminal' && (
        <AlphaTerminalPanel
          lines={terminalLines}
          modelIds={modelIds}
          busy={busyAction !== null}
          betaDefaultOn={deepBetaDefault}
          onExecute={executeCliCommand}
          mode="docked"
        />
      )}
    </div>
  );
}
