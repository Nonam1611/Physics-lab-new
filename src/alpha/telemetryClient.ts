import type { SimOutput } from '../physics/types';

const OPT_OUT_KEY = 'physics_lab_anonymous_stats_opt_out';

export function isTelemetryOptedOut(): boolean {
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTelemetryOptOut(optOut: boolean): void {
  try {
    if (optOut) {
      window.localStorage.setItem(OPT_OUT_KEY, '1');
    } else {
      window.localStorage.removeItem(OPT_OUT_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function getViewportBucket(): 'mobile' | 'tablet' | 'desktop' {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function reportSimulationTelemetry(input: {
  modelId: string;
  params: Record<string, number>;
  durationMs: number;
  output: SimOutput;
  lang: 'vi' | 'en';
}): void {
  if (typeof window === 'undefined' || isTelemetryOptedOut()) return;

  const hasNonFinite = input.output.samples.some(
    (s) => !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.speed)
  );
  const failedChecks = input.output.checks.filter((c) => !c.passed).length;
  const maxRelError = input.output.checks.reduce(
    (acc, c) => (Number.isFinite(c.relError) ? Math.max(acc, c.relError) : acc),
    0
  );

  const payload = {
    modelId: input.modelId,
    normalizedParams: input.params,
    durationMs: Number(input.durationMs.toFixed(3)),
    errorCode: hasNonFinite ? 'NON_FINITE_SAMPLE' : null,
    warningCount: failedChecks,
    validationMetric:
      input.output.checks.length > 0
        ? {
            maxRelError: Number(maxRelError.toFixed(6)),
            checksPassed: input.output.checks.length - failedChecks,
            checksTotal: input.output.checks.length,
          }
        : null,
    envMeta: {
      lang: input.lang,
      viewportBucket: getViewportBucket(),
    },
  };

  fetch('/api/telemetry/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    // Silently ignore network errors on static/offline deployments
  });
}
