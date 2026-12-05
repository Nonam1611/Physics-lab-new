import type { SimDefinition } from '../../physics/types.ts';
import type { AlphaModuleResult, SolverType } from '../types.ts';

function canonicalOutputSignature(
  def: SimDefinition,
  params: Record<string, number>
): string {
  const out = def.compute(params);
  const n = out.samples.length;
  const mid = Math.floor(n / 2);
  const picks = [out.samples[0], out.samples[mid], out.samples[n - 1]].filter(Boolean);
  const vecs = out.vectorsAt(mid, params);
  return JSON.stringify({
    duration: out.duration,
    n,
    bounds: out.bounds,
    picks: picks.map((s) => [s.t, s.x, s.y, s.vx, s.vy, s.speed, s.E ?? null]),
    summary: out.summary.map((s) => [s.label, s.value]),
    checks: out.checks.map((c) => [c.analytic, c.numeric]),
    vecs: vecs.map((v) => [v.label, v.dx, v.dy]),
  });
}

function numericMaxDiff(def: SimDefinition, params: Record<string, number>, runs: number) {
  const durationsMs: number[] = [];
  const sigs: string[] = [];
  const summaries: number[][] = [];
  let executionError: string | null = null;

  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    try {
      const out = def.compute({ ...params });
      const elapsed = performance.now() - t0;
      durationsMs.push(elapsed);
      summaries.push(out.summary.map((s) => s.value));
      sigs.push(canonicalOutputSignature(def, params));
    } catch (err) {
      executionError = err instanceof Error ? err.message : String(err);
      durationsMs.push(performance.now() - t0);
      break;
    }
  }

  let maxVariance = 0;
  if (summaries.length > 1) {
    const base = summaries[0];
    for (let r = 1; r < summaries.length; r++) {
      for (let k = 0; k < Math.min(base.length, summaries[r].length); k++) {
        const diff = Math.abs(base[k] - summaries[r][k]);
        if (Number.isFinite(diff)) maxVariance = Math.max(maxVariance, diff);
        else maxVariance = Number.POSITIVE_INFINITY;
      }
      if (sigs[r] !== sigs[0] && maxVariance === 0) {
        maxVariance = 1e-6;
      }
    }
  }

  const uniqueSignatures = new Set(sigs).size;
  const meanMs = durationsMs.reduce((a, b) => a + b, 0) / Math.max(1, durationsMs.length);
  const stdMs = Math.sqrt(
    durationsMs.reduce((a, b) => a + Math.pow(b - meanMs, 2), 0) / Math.max(1, durationsMs.length)
  );

  return {
    durationsMs,
    meanMs,
    stdMs,
    maxVariance,
    uniqueSignatures,
    reproducible: !executionError && uniqueSignatures === 1 && maxVariance <= 1e-12,
    executionError,
  };
}

export function runA1RepeatedExecution(
  def: SimDefinition,
  params: Record<string, number>,
  repeatRuns = 5,
  solverType: SolverType = 'deterministic'
): {
  moduleResult: AlphaModuleResult;
  meanMs: number;
  stdMs: number;
  variance: number;
} {
  const tStart = performance.now();
  const N = Math.max(2, Math.min(30, Math.round(repeatRuns)));
  const stats = numericMaxDiff(def, params, N);
  const issues: string[] = [];

  let status: AlphaModuleResult['status'] = 'PASSED';
  if (stats.executionError) {
    status = 'FAILED';
    issues.push(`Execution error during repeated run: ${stats.executionError}`);
  } else if (solverType === 'deterministic' && !stats.reproducible) {
    status = 'FAILED';
    issues.push(
      `Deterministic solver produced inconsistent results (${stats.uniqueSignatures} unique outputs across ${N} runs, max diff = ${stats.maxVariance}).`
    );
  } else if (solverType === 'stochastic' && stats.uniqueSignatures <= 1) {
    status = 'WARNING';
    issues.push('Stochastic solver returned identical outputs across unseeded runs.');
  }

  const totalDurationMs = performance.now() - tStart;

  return {
    meanMs: stats.meanMs,
    stdMs: stats.stdMs,
    variance: stats.maxVariance,
    moduleResult: {
      moduleId: 'A1',
      name: 'Repeated Execution & Reproducibility',
      status,
      durationMs: Number(totalDurationMs.toFixed(3)),
      summary:
        status === 'PASSED'
          ? `${N}/${N} runs consistent (mean ${stats.meanMs.toFixed(2)} ms, variance = ${stats.maxVariance}). Note: A1 checks consistency only, not physical correctness.`
          : issues[0] ?? 'Consistency violation',
      details: {
        runsRequested: N,
        runsCompleted: stats.durationsMs.length,
        solverType,
        reproducible: stats.reproducible,
        uniqueSignatures: stats.uniqueSignatures,
        maxVariance: stats.maxVariance,
        meanDurationMs: Number(stats.meanMs.toFixed(3)),
        stdDurationMs: Number(stats.stdMs.toFixed(3)),
        minDurationMs: Number(Math.min(...stats.durationsMs).toFixed(3)),
        maxDurationMs: Number(Math.max(...stats.durationsMs).toFixed(3)),
        checksPhysicalCorrectness: false,
      },
      issues,
    },
  };
}
