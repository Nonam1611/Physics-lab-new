import type { ParamSpec } from '../../physics/types.ts';
import type { AlphaTelemetryAggregate, AlphaTelemetryEventInput } from '../types.ts';

const ALLOWED_TOP_LEVEL_KEYS = new Set([
  'modelId',
  'modelVersion',
  'solverVersion',
  'normalizedParams',
  'durationMs',
  'errorCode',
  'warningCount',
  'validationMetric',
  'envMeta',
]);

export interface TelemetrySanitizeResult {
  ok: boolean;
  reason?: string;
  strippedKeys: string[];
  event?: AlphaTelemetryEventInput;
}

export function sanitizeTelemetryPayload(
  raw: unknown,
  resolveModel: (modelId: string) => {
    modelVersion: string;
    solverVersion: string;
    params: ParamSpec[];
  } | null
): TelemetrySanitizeResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'Invalid JSON telemetry object', strippedKeys: [] };
  }

  const input = raw as Record<string, unknown>;
  const strippedKeys = Object.keys(input).filter((k) => !ALLOWED_TOP_LEVEL_KEYS.has(k));

  const modelId = typeof input.modelId === 'string' ? input.modelId.trim() : '';
  if (!modelId || modelId.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(modelId)) {
    return { ok: false, reason: 'Invalid modelId', strippedKeys };
  }

  const resolved = resolveModel(modelId);
  if (!resolved) {
    return { ok: false, reason: 'Unregistered modelId', strippedKeys };
  }

  const rawParams =
    input.normalizedParams && typeof input.normalizedParams === 'object' && !Array.isArray(input.normalizedParams)
      ? (input.normalizedParams as Record<string, unknown>)
      : {};

  // Allowlist only defined physical parameter keys normalized strictly to finite numbers
  const normalizedParams: Record<string, number> = {};
  for (const pm of resolved.params) {
    const val = Number(rawParams[pm.key]);
    if (Number.isFinite(val)) {
      const span = pm.max - pm.min || 1;
      const clampedNorm = Math.max(-1, Math.min(2, (val - pm.min) / span));
      normalizedParams[pm.key] = Number(clampedNorm.toFixed(4));
    }
  }

  const durationRaw = Number(input.durationMs);
  const durationMs = Number.isFinite(durationRaw)
    ? Math.max(0, Math.min(600_000, Number(durationRaw.toFixed(3))))
    : 0;

  let errorCode: string | null = null;
  if (typeof input.errorCode === 'string' && input.errorCode.trim().length > 0) {
    const cleaned = input.errorCode.trim().replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 32);
    errorCode = cleaned || 'RUNTIME_ERR';
  }

  const warnRaw = Number(input.warningCount);
  const warningCount = Number.isFinite(warnRaw) ? Math.max(0, Math.min(100, Math.floor(warnRaw))) : 0;

  let validationMetric: AlphaTelemetryEventInput['validationMetric'] = null;
  if (input.validationMetric && typeof input.validationMetric === 'object') {
    const vm = input.validationMetric as Record<string, unknown>;
    const maxRel = Number(vm.maxRelError);
    const passed = Number(vm.checksPassed);
    const total = Number(vm.checksTotal);
    if (Number.isFinite(maxRel) && Number.isFinite(passed) && Number.isFinite(total)) {
      validationMetric = {
        maxRelError: Math.max(0, Math.min(1e6, Number(maxRel.toFixed(6)))),
        checksPassed: Math.max(0, Math.floor(passed)),
        checksTotal: Math.max(0, Math.floor(total)),
      };
    }
  }

  const rawEnv =
    input.envMeta && typeof input.envMeta === 'object' && !Array.isArray(input.envMeta)
      ? (input.envMeta as Record<string, unknown>)
      : {};
  const lang = rawEnv.lang === 'en' ? 'en' : 'vi';
  const viewportBucket =
    rawEnv.viewportBucket === 'mobile' || rawEnv.viewportBucket === 'tablet'
      ? rawEnv.viewportBucket
      : 'desktop';

  return {
    ok: true,
    strippedKeys,
    event: {
      modelId,
      modelVersion:
        typeof input.modelVersion === 'string' && /^[a-zA-Z0-9._-]{1,32}$/.test(input.modelVersion)
          ? input.modelVersion
          : resolved.modelVersion,
      solverVersion:
        typeof input.solverVersion === 'string' && /^[a-zA-Z0-9._-]{1,32}$/.test(input.solverVersion)
          ? input.solverVersion
          : resolved.solverVersion,
      normalizedParams,
      durationMs,
      errorCode,
      warningCount,
      validationMetric,
      envMeta: { lang, viewportBucket },
    },
  };
}

export function applyTelemetryAggregate(
  storeMap: Record<string, AlphaTelemetryAggregate>,
  ev: AlphaTelemetryEventInput,
  retentionDays: number,
  maxModels: number,
  nowIso = new Date().toISOString()
): Record<string, AlphaTelemetryAggregate> {
  const next: Record<string, AlphaTelemetryAggregate> = { ...storeMap };
  const existing = next[ev.modelId];

  if (!existing) {
    next[ev.modelId] = {
      modelId: ev.modelId,
      modelVersion: ev.modelVersion,
      solverVersion: ev.solverVersion,
      totalRuns: 1,
      errorCount: ev.errorCode ? 1 : 0,
      warningRuns: ev.warningCount > 0 ? 1 : 0,
      durationSumMs: ev.durationMs,
      durationMaxMs: ev.durationMs,
      avgRelError: ev.validationMetric ? ev.validationMetric.maxRelError : null,
      errorCodes: ev.errorCode ? { [ev.errorCode]: 1 } : {},
      viewportCounts: { [ev.envMeta.viewportBucket]: 1 },
      lastSeenAt: nowIso,
    };
  } else {
    const newTotal = existing.totalRuns + 1;
    const prevErr = existing.avgRelError;
    const nextAvgRel = ev.validationMetric
      ? prevErr === null
        ? ev.validationMetric.maxRelError
        : Number(((prevErr * existing.totalRuns + ev.validationMetric.maxRelError) / newTotal).toFixed(6))
      : prevErr;

    const errorCodes = { ...existing.errorCodes };
    if (ev.errorCode) {
      errorCodes[ev.errorCode] = (errorCodes[ev.errorCode] ?? 0) + 1;
    }

    const viewportCounts = { ...existing.viewportCounts };
    viewportCounts[ev.envMeta.viewportBucket] = (viewportCounts[ev.envMeta.viewportBucket] ?? 0) + 1;

    next[ev.modelId] = {
      modelId: ev.modelId,
      modelVersion: ev.modelVersion,
      solverVersion: ev.solverVersion,
      totalRuns: newTotal,
      errorCount: existing.errorCount + (ev.errorCode ? 1 : 0),
      warningRuns: existing.warningRuns + (ev.warningCount > 0 ? 1 : 0),
      durationSumMs: Number((existing.durationSumMs + ev.durationMs).toFixed(3)),
      durationMaxMs: Math.max(existing.durationMaxMs, ev.durationMs),
      avgRelError: nextAvgRel,
      errorCodes,
      viewportCounts,
      lastSeenAt: nowIso,
    };
  }

  // Enforce retention window & max aggregate cardinality
  const cutoffMs = Date.now() - Math.max(1, retentionDays) * 86_400_000;
  const entries = Object.entries(next).filter(([, agg]) => {
    const ts = Date.parse(agg.lastSeenAt);
    return Number.isNaN(ts) || ts >= cutoffMs;
  });

  if (entries.length > maxModels) {
    entries.sort((a, b) => Date.parse(b[1].lastSeenAt) - Date.parse(a[1].lastSeenAt));
    entries.length = maxModels;
  }

  return Object.fromEntries(entries);
}
