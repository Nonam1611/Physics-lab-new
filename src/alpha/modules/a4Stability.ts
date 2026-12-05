import { integrateRK4 } from '../../physics/solvers.ts';
import type { SimDefinition, SimOutput } from '../../physics/types.ts';
import type {
  AlphaModuleResult,
  AlphaStabilityStep,
  AlphaTestCase,
} from '../types.ts';

export interface CustomConvergentProbe {
  modelId: string;
  stepCounts: number[];
  runWithSteps: (steps: number, params: Record<string, number>) => number;
}

const STEP_CONVERGENCE_PROBES: Record<string, CustomConvergentProbe> = {
  spring: {
    modelId: 'spring',
    stepCounts: [40, 80, 160, 320],
    runWithSteps: (steps, p) => {
      const w0 = Math.sqrt(p.k / p.m);
      const T = (2 * Math.PI) / w0;
      const res = integrateRK4(0, T, [p.A, 0], (_t, s) => [s[1], -(p.k / p.m) * s[0]], steps);
      const last = res[res.length - 1].y;
      return last[0];
    },
  },
  pendulum: {
    modelId: 'pendulum',
    stepCounts: [40, 80, 160, 320],
    runWithSteps: (steps, p) => {
      const th0 = (p.theta0 * Math.PI) / 180;
      const T = 2 * Math.PI * Math.sqrt(p.L / p.g);
      const res = integrateRK4(0, T, [th0, 0], (_t, s) => [s[1], -(p.g / p.L) * Math.sin(s[0])], steps);
      const [th, om] = res[res.length - 1].y;
      return 0.5 * p.L * p.L * om * om + p.g * p.L * (1 - Math.cos(th));
    },
  },
  orbit: {
    modelId: 'orbit',
    stepCounts: [60, 120, 240, 480],
    runWithSteps: (steps, p) => {
      const mu = 398.6;
      const eps0 = 0.5 * p.v0 * p.v0 - mu / p.r0;
      const T = eps0 < -1 ? Math.min(28, 2 * Math.PI * Math.sqrt(Math.pow(-mu / (2 * eps0), 3) / mu)) : 8;
      const res = integrateRK4(0, T, [p.r0, 0, 0, p.v0], (_t, s) => {
        const r = Math.max(1.5, Math.hypot(s[0], s[1]));
        const c = -mu / (r * r * r);
        return [s[2], s[3], c * s[0], c * s[1]];
      }, steps);
      const [x, y, vx, vy] = res[res.length - 1].y;
      return 0.5 * (vx * vx + vy * vy) - mu / Math.max(1.5, Math.hypot(x, y));
    },
  },
};

function isOutputFinite(out: SimOutput): boolean {
  if (!out.samples.length || !Number.isFinite(out.duration) || out.duration <= 0) return false;
  const b = out.bounds;
  if (![b.xMin, b.xMax, b.yMin, b.yMax].every(Number.isFinite) || b.xMax <= b.xMin || b.yMax <= b.yMin) {
    return false;
  }
  for (const s of out.samples) {
    if (![s.t, s.x, s.y, s.vx, s.vy, s.ax, s.ay, s.speed].every(Number.isFinite)) return false;
  }
  for (const m of out.summary) {
    if (!Number.isFinite(m.value)) return false;
  }
  return true;
}

export function isConservationApplicableForRun(
  modelId: string,
  expectedAtDefault: boolean,
  params: Record<string, number>
): boolean {
  if (!expectedAtDefault) return false;
  if ((params.c ?? 0) > 0) return false;
  if ((params.mu ?? 0) > 0 && modelId !== 'orbit') return false;
  if (params.e !== undefined && params.e < 1) return false;
  return true;
}

export function runA4StabilityAndConvergence(
  modelId: string,
  def: SimDefinition,
  defaultParams: Record<string, number>,
  testCases: AlphaTestCase[],
  conservationExpected: boolean,
  energyDriftTol = 0.02,
  customProbe?: CustomConvergentProbe
): AlphaModuleResult {
  const tStart = performance.now();
  const issues: string[] = [];
  const warnings: string[] = [];

  // 1. Boundary & extreme test cases finiteness
  let casesFinite = 0;
  for (const tc of testCases) {
    try {
      const out = def.compute(tc.params);
      if (isOutputFinite(out)) {
        casesFinite++;
      } else {
        issues.push(`Non-finite output or invalid bounds on test case "${tc.id}".`);
      }
    } catch (err) {
      issues.push(`Exception thrown on test case "${tc.id}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. Initial condition perturbation sensitivity check
  let sensitivityPassed = true;
  let maxSensitivityRatio = 0;
  try {
    const baseOut = def.compute(defaultParams);
    const firstParam = def.params[0];
    if (firstParam && baseOut.summary.length > 0) {
      const eps = Math.max(1e-4, Math.abs(defaultParams[firstParam.key]) * 1e-4);
      const perturbed = { ...defaultParams, [firstParam.key]: defaultParams[firstParam.key] + eps };
      const pOut = def.compute(perturbed);
      if (!isOutputFinite(pOut)) {
        sensitivityPassed = false;
        issues.push(`Non-finite state under small initial perturbation Δ${firstParam.key}=${eps}.`);
      } else {
        const y0 = baseOut.summary[0]?.value ?? 0;
        const y1 = pOut.summary[0]?.value ?? 0;
        const relOut = Math.abs(y1 - y0) / Math.max(1, Math.abs(y0));
        const relIn = eps / Math.max(1e-6, Math.abs(defaultParams[firstParam.key]));
        maxSensitivityRatio = relOut / Math.max(1e-9, relIn);
        if (modelId !== 'double_pendulum' && maxSensitivityRatio > 1e5) {
          warnings.push(`High parameter sensitivity factor (${maxSensitivityRatio.toFixed(1)}×) on ${firstParam.key}.`);
        }
      }
    }
  } catch (err) {
    sensitivityPassed = false;
    issues.push(`Sensitivity probe threw error: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 3. Invalid / zero-boundary robustness check
  let invalidInputHandledSafely = true;
  try {
    const outDef = def.compute(defaultParams);
    // Test clamping or safe behavior with degenerate extreme near-zero first param if min >= 0
    const p0 = def.params[0];
    if (p0) {
      const edgeParams = { ...defaultParams, [p0.key]: p0.min };
      const edgeOut = def.compute(edgeParams);
      if (!isOutputFinite(edgeOut)) {
        invalidInputHandledSafely = false;
        issues.push(`Lower boundary ${p0.key}=${p0.min} yielded non-finite state.`);
      }
    }
    void outDef;
  } catch {
    invalidInputHandledSafely = false;
    issues.push('Boundary input test threw unhandled exception.');
  }

  // 4. Progressive step-refinement convergence check
  const probe = customProbe ?? STEP_CONVERGENCE_PROBES[modelId];
  const convergenceSteps: AlphaStabilityStep[] = [];
  let convergencePassed = true;
  if (probe) {
    const vals = probe.stepCounts.map((steps) => probe.runWithSteps(steps, defaultParams));
    const finest = vals[vals.length - 1];
    if (!vals.every(Number.isFinite)) {
      convergencePassed = false;
      issues.push('Step refinement produced NaN or Infinity values (numerical instability / blow-up).');
    } else {
      for (let i = 0; i < probe.stepCounts.length; i++) {
        convergenceSteps.push({
          resolutionLabel: `${probe.stepCounts[i]} steps`,
          value: vals[i],
          errorFromRef: Math.abs(vals[i] - finest),
        });
      }
      const errCoarse = Math.abs(vals[0] - finest);
      const errMid = Math.abs(vals[vals.length - 2] - finest);
      // Verify refinement converges cleanly rather than diverging
      if (errCoarse > 1e-9 && errMid > errCoarse * 1.15 + 1e-6) {
        convergencePassed = false;
        issues.push(`Solver failed to converge as resolution refined (${errCoarse.toExponential(2)} -> ${errMid.toExponential(2)}).`);
      }
    }
  }

  // 5. Conditional energy conservation check
  let conservationStatus: 'passed' | 'failed' | 'not_applicable' = 'not_applicable';
  let conservationDrift = 0;
  if (isConservationApplicableForRun(modelId, conservationExpected, defaultParams)) {
    const out = def.compute(defaultParams);
    const eVals = out.samples.map((s) => s.E).filter((v): v is number => v !== undefined && Number.isFinite(v));
    if (eVals.length >= 2) {
      const e0 = eVals[0];
      const maxDrift = eVals.reduce((mx, e) => Math.max(mx, Math.abs(e - e0)), 0);
      conservationDrift = maxDrift / Math.max(1e-6, Math.abs(e0));
      if (conservationDrift <= energyDriftTol) {
        conservationStatus = 'passed';
      } else {
        conservationStatus = 'failed';
        issues.push(`Conservative model energy drift ${(conservationDrift * 100).toFixed(2)}% exceeded tolerance ${(energyDriftTol * 100).toFixed(2)}%.`);
      }
    }
  }

  let status: AlphaModuleResult['status'] = 'PASSED';
  if (issues.length > 0 || !sensitivityPassed || !invalidInputHandledSafely || !convergencePassed) {
    status = 'FAILED';
  } else if (warnings.length > 0) {
    status = 'WARNING';
  }

  return {
    moduleId: 'A4',
    name: 'Numerical Stability & Convergence',
    status,
    durationMs: Number((performance.now() - tStart).toFixed(3)),
    summary:
      status === 'PASSED'
        ? `All ${casesFinite}/${testCases.length} parameter regimes finite; sensitivity bounded${probe ? '; step refinement converged' : ''}.`
        : issues[0] ?? warnings[0] ?? 'Stability check warning',
    details: {
      casesFinite,
      totalCases: testCases.length,
      sensitivityPassed,
      maxSensitivityRatio: Number(maxSensitivityRatio.toFixed(4)),
      invalidInputHandledSafely,
      convergenceEvaluated: Boolean(probe),
      convergencePassed,
      convergenceSteps,
      conservationStatus,
      conservationDrift,
    },
    issues: [...issues, ...warnings],
  };
}
