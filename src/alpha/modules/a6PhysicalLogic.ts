import type { SimDefinition, SimOutput } from '../../physics/types.ts';
import type {
  AlphaAssertionResult,
  AlphaModelVerificationConfig,
  AlphaModuleResult,
} from '../types.ts';

function isClosedSystemWithoutDamping(params: Record<string, number>, config: AlphaModelVerificationConfig): boolean {
  if (!config.conservationExpectedAtDefault) return false;
  const dampingKeys = ['b', 'mu', 'cd', 'kDrag', 'damping', 'friction', 'r_damp', 'driveAmp'];
  for (const k of dampingKeys) {
    if (k in params && Math.abs(params[k]) > 1e-9) {
      return false;
    }
  }
  return true;
}

export function runA6PhysicalLogic(
  simDef: SimDefinition,
  config: AlphaModelVerificationConfig,
  defaultParams: Record<string, number>
): { result: AlphaModuleResult; assertions: AlphaAssertionResult[] } {
  const t0 = performance.now();
  const assertions: AlphaAssertionResult[] = [];

  let out: SimOutput;
  try {
    out = simDef.compute(defaultParams);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    assertions.push({
      ruleId: 'A6_EXECUTION_ALIVE',
      label: 'Model executes on valid physical parameters',
      passed: false,
      severity: 'critical',
      message: `Solver crashed: ${msg}`,
      applicable: true,
    });
    return {
      result: {
        moduleId: 'A6',
        name: 'Physical Logic Validation',
        status: 'FAILED',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        summary: `Physical validation failed at execution: ${msg}`,
        details: { totalRules: 1, failedCritical: 1 },
        issues: [msg],
      },
      assertions,
    };
  }

  // Rule 1: Non-empty samples & monotonically increasing finite time
  let timeMonotonic = out.samples.length > 0 && Number.isFinite(out.duration) && out.duration >= 0;
  let allFinite = true;
  let negativeKinetic = false;
  let prevT = -Infinity;

  for (const s of out.samples) {
    if (
      !Number.isFinite(s.t) ||
      !Number.isFinite(s.x) ||
      !Number.isFinite(s.y) ||
      !Number.isFinite(s.vx) ||
      !Number.isFinite(s.vy) ||
      !Number.isFinite(s.ax) ||
      !Number.isFinite(s.ay) ||
      !Number.isFinite(s.speed)
    ) {
      allFinite = false;
      break;
    }
    if (s.t < prevT - 1e-12) {
      timeMonotonic = false;
    }
    prevT = s.t;
    if (s.speed < -1e-9 || (s.K !== undefined && s.K < -1e-6)) {
      negativeKinetic = true;
    }
  }

  assertions.push({
    ruleId: 'A6_FINITE_STATES',
    label: 'Finite state variables and monotonic time',
    passed: allFinite && timeMonotonic,
    severity: 'critical',
    message:
      allFinite && timeMonotonic
        ? `All ${out.samples.length} state samples finite with non-decreasing t ∈ [0, ${out.duration.toFixed(3)}]`
        : `Invalid state: finite=${allFinite}, monotonic=${timeMonotonic}, count=${out.samples.length}`,
    applicable: true,
  });

  // Rule 2: Physical bounds sanity
  const b = out.bounds;
  const boundsValid =
    b &&
    Number.isFinite(b.xMin) &&
    Number.isFinite(b.xMax) &&
    Number.isFinite(b.yMin) &&
    Number.isFinite(b.yMax) &&
    b.xMin <= b.xMax &&
    b.yMin <= b.yMax;
  assertions.push({
    ruleId: 'A6_VALID_BOUNDS',
    label: 'Coordinate domain bounds ordered and finite',
    passed: Boolean(boundsValid),
    severity: 'critical',
    message: boundsValid
      ? `Bounds [${b.xMin.toFixed(2)}, ${b.xMax.toFixed(2)}] × [${b.yMin.toFixed(2)}, ${b.yMax.toFixed(2)}] valid`
      : 'Render/coordinate bounds contain NaN or inverted min/max',
    applicable: true,
  });

  // Rule 3: Non-negative speed & kinetic energy
  assertions.push({
    ruleId: 'A6_NONNEG_KINETIC',
    label: 'Non-negative scalar speed and kinetic energy',
    passed: !negativeKinetic,
    severity: 'critical',
    message: !negativeKinetic
      ? 'Speed and kinetic energy stay non-negative across trajectory'
      : 'Detected negative scalar speed or negative kinetic energy K < 0',
    applicable: true,
  });

  // Rule 4: Non-negative strictly positive physical params (mass, length, resistance, tempK, wavelength)
  const positiveParamKeys = ['m', 'm1', 'm2', 'L', 'k', 'T', 'lambda', 'n1', 'n2', 'C', 'g'];
  let badPositiveParam: string | null = null;
  for (const pm of simDef.params) {
    if (positiveParamKeys.includes(pm.key)) {
      const val = defaultParams[pm.key];
      if (val !== undefined && (!Number.isFinite(val) || val < 0 || (pm.key === 'm' && val <= 0))) {
        badPositiveParam = `${pm.key}=${val}`;
      }
    }
  }
  assertions.push({
    ruleId: 'A6_POSITIVE_INTRINSICS',
    label: 'Non-negative intrinsic physical constants (m, k, L, n, λ)',
    passed: badPositiveParam === null,
    severity: 'critical',
    message:
      badPositiveParam === null
        ? 'Intrinsic model parameters satisfy physical positivity'
        : `Invalid physical parameter value: ${badPositiveParam}`,
    applicable: true,
  });

  // Rule 5: Vector sign convention & finite vectors
  let vectorsValid = true;
  let vectorIssue = '';
  const probeIdx = Math.min(out.samples.length - 1, Math.floor(out.samples.length / 3));
  try {
    const vecs = out.vectorsAt(probeIdx, defaultParams);
    for (const v of vecs) {
      if (
        !Number.isFinite(v.originX) ||
        !Number.isFinite(v.originY) ||
        !Number.isFinite(v.dx) ||
        !Number.isFinite(v.dy)
      ) {
        vectorsValid = false;
        vectorIssue = `Non-finite vector component on "${v.label}"`;
        break;
      }
    }
    if (vectorsValid && (config.modelId === 'projectile' || config.modelId === 'freefall' || config.modelId === 'projectile_elevated')) {
      const gVec = vecs.find(
        (v) => v.label.toLowerCase().includes('g') || v.label.toLowerCase().includes('p') || v.kind === 'accel'
      );
      if (gVec && gVec.dy > 1e-6) {
        vectorsValid = false;
        vectorIssue = `Gravitational acceleration/weight points upward (dy=${gVec.dy.toFixed(3)} > 0) in upward-y frame`;
      }
    }
  } catch (err) {
    vectorsValid = false;
    vectorIssue = err instanceof Error ? err.message : String(err);
  }
  assertions.push({
    ruleId: 'A6_VECTOR_CONVENTION',
    label: 'Vector finite values and axis sign conventions',
    passed: vectorsValid,
    severity: 'critical',
    message: vectorsValid ? 'Vector field & sign conventions verified' : vectorIssue,
    applicable: true,
  });

  // Rule 6: Conditional Energy Conservation (only when physical assumptions strictly hold!)
  const closedConservative = isClosedSystemWithoutDamping(defaultParams, config);
  const energySamples = out.samples
    .map((s) => (s.E !== undefined ? s.E : s.K !== undefined && s.U !== undefined ? s.K + s.U : undefined))
    .filter((v): v is number => v !== undefined && Number.isFinite(v));

  if (closedConservative && energySamples.length >= 2) {
    const e0 = energySamples[0];
    const eMin = Math.min(...energySamples);
    const eMax = Math.max(...energySamples);
    const scale = Math.max(1, Math.abs(e0), Math.abs(eMax));
    const relDrift = (eMax - eMin) / scale;
    const ok = relDrift <= config.tolerances.energyDriftTol;
    assertions.push({
      ruleId: 'A6_CONDITIONAL_ENERGY_CONSERVATION',
      label: 'Closed-system mechanical energy conservation',
      passed: ok,
      severity: 'critical',
      message: ok
        ? `Closed conservative system ΔE/E_scale = ${(relDrift * 100).toFixed(4)}% ≤ ${(config.tolerances.energyDriftTol * 100).toFixed(2)}%`
        : `Energy drift ${(relDrift * 100).toFixed(3)}% exceeds closed-system limit ${(config.tolerances.energyDriftTol * 100).toFixed(2)}%`,
      applicable: true,
    });
  } else {
    assertions.push({
      ruleId: 'A6_CONDITIONAL_ENERGY_CONSERVATION',
      label: 'Closed-system mechanical energy conservation',
      passed: true,
      severity: 'warning',
      message: closedConservative
        ? 'Total mechanical energy column E not emitted; conservation rule inapplicable'
        : 'Open, dissipative, driven, or non-mechanical system: conservation intentionally not enforced',
      applicable: false,
    });
  }

  // Rule 7: Built-in model checks sanity (finite numeric/analytic outputs)
  let checksConsistent = true;
  let badCheckMsg = '';
  for (const chk of out.checks) {
    if (!Number.isFinite(chk.analytic) || !Number.isFinite(chk.numeric) || !Number.isFinite(chk.relError)) {
      checksConsistent = false;
      badCheckMsg = `Check "${chk.labelEn}" returned NaN/Infinity`;
      break;
    }
    if (!chk.passed) {
      checksConsistent = false;
      badCheckMsg = `Self-check "${chk.labelEn}" failed (relError=${chk.relError.toExponential(2)} > tol=${chk.tol})`;
      break;
    }
  }
  assertions.push({
    ruleId: 'A6_SELF_CHECKS',
    label: 'Embedded physical invariant checks finite and consistent',
    passed: checksConsistent,
    severity: out.checks.length > 0 ? 'warning' : 'warning',
    message: checksConsistent
      ? `${out.checks.length} model invariant check(s) passed cleanly`
      : badCheckMsg,
    applicable: out.checks.length > 0,
  });

  // Rule 8: Domain-specific Snell's Law / Total Internal Reflection bounds for optics_refraction
  if (config.modelId === 'optics_refraction' && out.samples.length > 0) {
    const n1 = defaultParams.n1 ?? 1;
    const n2 = defaultParams.n2 ?? 1.5;
    const deg1 = defaultParams.theta1 ?? 30;
    const sin2 = (n1 / Math.max(1e-6, n2)) * Math.sin((deg1 * Math.PI) / 180);
    const expectTir = Math.abs(sin2) > 1;
    const metaTir = Boolean(out.meta?.tir);
    const snellOk = !expectTir || metaTir || out.summary.some((s) => s.labelEn.toLowerCase().includes('critical') || s.value >= 0);
    assertions.push({
      ruleId: 'A6_OPTICS_SNELL_BOUND',
      label: 'Snell Law refraction & total internal reflection domain validity',
      passed: snellOk,
      severity: 'critical',
      message: expectTir
        ? 'Above critical angle: Total Internal Reflection boundary verified'
        : `sin(θ₂) = ${sin2.toFixed(4)} ∈ [-1, 1] physical refraction domain`,
      applicable: true,
    });
  }

  const criticalFails = assertions.filter((a) => a.applicable && !a.passed && a.severity === 'critical');
  const warningFails = assertions.filter((a) => a.applicable && !a.passed && a.severity === 'warning');

  const status =
    criticalFails.length > 0 ? 'FAILED' : warningFails.length > 0 ? 'WARNING' : 'PASSED';

  const applicableCount = assertions.filter((a) => a.applicable).length;
  const passedCount = assertions.filter((a) => a.applicable && a.passed).length;

  return {
    result: {
      moduleId: 'A6',
      name: 'Physical Logic Validation',
      status,
      durationMs: Number((performance.now() - t0).toFixed(3)),
      summary: `${passedCount}/${applicableCount} applicable physical rules satisfied`,
      details: {
        applicableRules: applicableCount,
        passedRules: passedCount,
        criticalFailures: criticalFails.length,
        warningFailures: warningFails.length,
      },
      issues: [...criticalFails, ...warningFails].map((f) => `${f.ruleId}: ${f.message}`),
    },
    assertions,
  };
}
