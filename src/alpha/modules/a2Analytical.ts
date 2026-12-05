import type { SimDefinition, SimOutput } from '../../physics/types.ts';
import type {
  AlphaAnalyticalMetric,
  AlphaAnalyticalRefSpec,
  AlphaModuleResult,
  AlphaTestCase,
} from '../types.ts';

const RAD = Math.PI / 180;
const K_COULOMB = 8.9875517923e9;
const R_GAS = 8.314462618;

function maxY(out: SimOutput): number {
  return out.samples.reduce((mx, s) => Math.max(mx, s.y), -Infinity);
}
function minY(out: SimOutput): number {
  return out.samples.reduce((mn, s) => Math.min(mn, s.y), Infinity);
}
function maxAbsX(out: SimOutput): number {
  return out.samples.reduce((mx, s) => Math.max(mx, Math.abs(s.x)), 0);
}
function lastSample(out: SimOutput) {
  return out.samples[out.samples.length - 1];
}
function findSummary(out: SimOutput, keywords: string[]): number {
  const found = out.summary.find((m) =>
    keywords.some((kw) =>
      m.labelEn.toLowerCase().includes(kw) || m.label.toLowerCase().includes(kw)
    )
  );
  return found ? found.value : NaN;
}

/**
 * Independent closed-form analytical references derived directly from physics laws.
 * Never calls production solver internals.
 */
export const ANALYTICAL_REFS: Record<string, AlphaAnalyticalRefSpec> = {
  projectile: {
    modelId: 'projectile',
    description: 'Flat-ground parabolic kinematics under uniform g without drag',
    toleranceReason: 'Time discretization (~120 samples) has max sample overshoot < 0.015 relative to exact apex/range.',
    absTol: 0.05,
    relTol: 0.015,
    evaluate: (p) => {
      const h0 = p.h0 ?? 0;
      const th = p.angle * RAD;
      const vx = p.v0 * Math.cos(th);
      const vy = p.v0 * Math.sin(th);
      const tFlight = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * p.g * h0))) / p.g;
      const range = vx * tFlight;
      const hMax = h0 + (vy > 0 ? (vy * vy) / (2 * p.g) : 0);
      return [
        { observable: 'Time of flight T', unit: 's', reference: tFlight, actualExtractor: (o) => o.duration, scale: 1 },
        { observable: 'Horizontal range R', unit: 'm', reference: range, actualExtractor: (o) => lastSample(o).x, scale: 1 },
        { observable: 'Peak height H_max', unit: 'm', reference: hMax, actualExtractor: (o) => maxY(o), scale: 1 },
        { observable: 'Landing height y(T) (zero reference)', unit: 'm', reference: 0, actualExtractor: (o) => lastSample(o).y, scale: 1 },
      ];
    },
  },
  horizontal_launch: {
    modelId: 'horizontal_launch',
    description: 'Horizontal launch from height h0: T = sqrt(2h0/g), R = v0*T',
    toleranceReason: 'Exact analytical root evaluated at uniform steps (< 1%).',
    absTol: 0.05,
    relTol: 0.01,
    evaluate: (p) => {
      const T = Math.sqrt((2 * p.h0) / p.g);
      return [
        { observable: 'Fall time T', unit: 's', reference: T, actualExtractor: (o) => o.duration, scale: 1 },
        { observable: 'Horizontal range R', unit: 'm', reference: p.v0 * T, actualExtractor: (o) => lastSample(o).x, scale: 1 },
        { observable: 'Initial vy (zero ref)', unit: 'm/s', reference: 0, actualExtractor: (o) => o.samples[0].vy, scale: 1 },
      ];
    },
  },
  uniform: {
    modelId: 'uniform',
    description: '1D uniformly accelerated kinematics x(T) = x0 + v0*T + 0.5*a*T^2, v(T) = v0 + a*T',
    toleranceReason: 'Machine precision on exact polynomial kinematics.',
    absTol: 1e-4,
    relTol: 1e-4,
    evaluate: (p) => [
      { observable: 'Final position x(T)', unit: 'm', reference: p.x0 + p.v0 * p.T + 0.5 * p.a * p.T * p.T, actualExtractor: (o) => lastSample(o).x, scale: 1 },
      { observable: 'Final velocity v(T)', unit: 'm/s', reference: p.v0 + p.a * p.T, actualExtractor: (o) => lastSample(o).vx, scale: 1 },
    ],
  },
  freefall: {
    modelId: 'freefall',
    description: 'Vertical motion under gravity y0 + vy0*t - 0.5*g*t^2 = 0',
    toleranceReason: 'Sampling & apex interpolation tolerance (< 1.5%).',
    absTol: 0.06,
    relTol: 0.015,
    evaluate: (p) => {
      const hasFlight = p.y0 > 0 || p.vy0 > 0;
      const T = hasFlight ? (p.vy0 + Math.sqrt(Math.max(0, p.vy0 * p.vy0 + 2 * p.g * p.y0))) / p.g : 0;
      const hPeak = p.y0 + (p.vy0 > 0 ? (p.vy0 * p.vy0) / (2 * p.g) : 0);
      const out = [
        { observable: 'Peak height H', unit: 'm', reference: hPeak, actualExtractor: (o: SimOutput) => maxY(o), scale: 1 },
        { observable: 'Landing elevation y(T) (zero ref)', unit: 'm', reference: 0, actualExtractor: (o: SimOutput) => lastSample(o).y, scale: 1 },
      ];
      if (hasFlight) {
        out.unshift({ observable: 'Landing time T', unit: 's', reference: T, actualExtractor: (o: SimOutput) => o.duration, scale: 1 });
      }
      return out;
    },
  },
  atwood: {
    modelId: 'atwood',
    description: 'Atwood machine acceleration a = g*|m1-m2|/(m1+m2) and tension T = 2*m1*m2*g/(m1+m2)',
    toleranceReason: 'Exact rigid-pulley Newton equation (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const a = (p.g * Math.abs(p.m1 - p.m2)) / (p.m1 + p.m2);
      const T = (2 * p.m1 * p.m2 * p.g) / (p.m1 + p.m2);
      return [
        { observable: 'Acceleration |a|', unit: 'm/s²', reference: a, actualExtractor: (o) => findSummary(o, ['accel', '|a|']), scale: 1 },
        { observable: 'String tension T', unit: 'N', reference: T, actualExtractor: (o) => findSummary(o, ['tension', 'căng']), scale: 1 },
      ];
    },
  },
  p43_centripetal_accel: {
    modelId: 'p43_centripetal_accel',
    description: 'Centripetal acceleration a_c = v^2 / R, ω = v / R',
    toleranceReason: 'Exact circular kinematics formula (< 0.5%).',
    absTol: 1e-3,
    relTol: 0.005,
    evaluate: (p) => [
      { observable: 'Centripetal a_c = v²/R', unit: 'm/s²', reference: (p.v * p.v) / p.R, actualExtractor: (o) => findSummary(o, ['centripetal', 'hướng tâm']), scale: 1 },
      { observable: 'Angular speed ω = v/R', unit: 'rad/s', reference: p.v / p.R, actualExtractor: (o) => findSummary(o, ['angular', 'góc']), scale: 1 },
    ],
  },
  circular: {
    modelId: 'circular',
    description: 'Uniform circular motion v = omega*R, a_c = omega^2*R',
    toleranceReason: 'Exact trigonometric evaluation (< 0.1%).',
    absTol: 1e-3,
    relTol: 1e-3,
    evaluate: (p) => [
      { observable: 'Linear speed v = ωR', unit: 'm/s', reference: Math.abs(p.omega) * p.R, actualExtractor: (o) => lastSample(o).speed, scale: 1 },
      { observable: 'Centripetal accel ω²R', unit: 'm/s²', reference: p.omega * p.omega * p.R, actualExtractor: (o) => Math.hypot(lastSample(o).ax, lastSample(o).ay), scale: 1 },
    ],
  },
  incline: {
    modelId: 'incline',
    description: 'Inclined plane block acceleration a = max(0, g*(sinθ - μ cosθ))',
    toleranceReason: 'Exact analytical ramp mechanics (< 0.5%).',
    absTol: 0.02,
    relTol: 0.005,
    evaluate: (p) => {
      const th = p.angle * RAD;
      const slip = Math.tan(th) > p.mu;
      const a = slip ? p.g * (Math.sin(th) - p.mu * Math.cos(th)) : 0;
      return [
        { observable: 'Downslope acceleration a', unit: 'm/s²', reference: a, actualExtractor: (o) => Math.hypot(lastSample(o).ax, lastSample(o).ay), scale: 1 },
        { observable: 'Normal force N = mg·cosα', unit: 'N', reference: p.m * p.g * Math.cos(th), actualExtractor: (o) => findSummary(o, ['normal', 'áp lực']), scale: 1 },
      ];
    },
  },
  spring: {
    modelId: 'spring',
    description: 'Linear Hooke spring oscillator ω0 = sqrt(k/m), E0 = 0.5*k*A^2',
    toleranceReason: '4th-order RK4 accuracy across 3 cycles (< 1%).',
    absTol: 0.05,
    relTol: 0.01,
    evaluate: (p) => [
      { observable: 'Natural angular freq ω₀', unit: 'rad/s', reference: Math.sqrt(p.k / p.m), actualExtractor: (o) => findSummary(o, ['natural', 'ω₀']), scale: 1 },
      { observable: 'Initial mechanical energy E₀', unit: 'J', reference: 0.5 * p.k * p.A * p.A, actualExtractor: (o) => o.samples[0].E ?? 0, scale: 1 },
    ],
  },
  shm: {
    modelId: 'shm',
    description: 'Simple harmonic motion x(t) = A cos(2πt/T + φ), v_max = (2π/T)A',
    toleranceReason: 'Closed-form harmonic function (< 0.5%).',
    absTol: 0.02,
    relTol: 0.005,
    evaluate: (p) => {
      const omega = (2 * Math.PI) / p.T;
      return [
        { observable: 'Amplitude A', unit: 'm', reference: p.A, actualExtractor: (o) => maxAbsX(o), scale: 1 },
        { observable: 'Max speed ωA', unit: 'm/s', reference: omega * p.A, actualExtractor: (o) => o.samples.reduce((m, s) => Math.max(m, s.speed), 0), scale: 1 },
      ];
    },
  },
  pendulum: {
    modelId: 'pendulum',
    description: 'Simple pendulum small-angle / first-order anharmonic period and energy',
    toleranceReason: 'RK4 integration compared against exact initial PE = m g L (1 - cosθ0) (< 1%).',
    absTol: 0.05,
    relTol: 0.015,
    evaluate: (p) => {
      const th0 = p.theta0 * RAD;
      const E0 = p.g * p.L * (1 - Math.cos(th0));
      return [
        { observable: 'Total specific energy E/m', unit: 'J/kg', reference: E0, actualExtractor: (o) => lastSample(o).E ?? 0, scale: 1 },
        { observable: 'Lowest bob elevation -L', unit: 'm', reference: -p.L, actualExtractor: (o) => minY(o), scale: 1 },
      ];
    },
  },
  orbit: {
    modelId: 'orbit',
    description: 'Two-body Keplerian central force with Earth μ = 398.6 Mm³/s²',
    toleranceReason: 'RK4 orbital evolution compared with initial specific orbital energy ε₀ = ½v₀² − μ/r₀ (< 1.5%).',
    absTol: 0.1,
    relTol: 0.015,
    evaluate: (p) => {
      const mu = 398.6;
      const eps0 = 0.5 * p.v0 * p.v0 - mu / p.r0;
      return [
        { observable: 'Specific orbital energy ε', unit: 'MJ/kg', reference: eps0, actualExtractor: (o) => lastSample(o).E ?? 0, scale: 1 },
      ];
    },
  },
  collision: {
    modelId: 'collision',
    description: '1D restitution collision conserving total momentum p = m1 v1 + m2 v2',
    toleranceReason: 'Exact 1D momentum and Newton restitution equation (< 0.1%).',
    absTol: 1e-3,
    relTol: 1e-3,
    evaluate: (p) => {
      const pTot = p.m1 * p.v1 + p.m2 * p.v2;
      return [
        { observable: 'Total linear momentum P', unit: 'kg·m/s', reference: pTot, actualExtractor: (o) => {
          const s = lastSample(o);
          return p.m1 * s.vx + p.m2 * (s.vx2 ?? 0);
        }, scale: 1 },
      ];
    },
  },
  work_energy: {
    modelId: 'work_energy',
    description: 'Work-energy theorem W_net = (F*cosα - F_ms)*s = ΔK over 4 s pull from rest',
    toleranceReason: 'Exact closed-form constant-force work balance (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const th = (p.angle ?? 0) * RAD;
      const Fx = p.F * Math.cos(th);
      const Fy = p.F * Math.sin(th);
      const N = Math.max(0, p.m * 9.81 - Fy);
      const Fms = Fx > (p.mu ?? 0) * N ? (p.mu ?? 0) * N : Fx;
      const ax = Math.max(0, (Fx - Fms) / p.m);
      const sEnd = 0.5 * ax * 16;
      const Wnet = (Fx - Fms) * sEnd;
      return [
        { observable: 'Final kinetic energy K_f', unit: 'J', reference: Math.max(0, Wnet), actualExtractor: (o) => lastSample(o).K ?? 0, scale: 1 },
      ];
    },
  },
  impulse: {
    modelId: 'impulse',
    description: 'Impulse-momentum theorem J = F_max * Δt / 2 for symmetric triangular pulse',
    toleranceReason: 'Trapezoidal integration of triangular force pulse (< 1.5%).',
    absTol: 0.1,
    relTol: 0.015,
    evaluate: (p) => {
      const Jref = 0.5 * p.Fmax * p.dt;
      return [
        { observable: 'Total impulse J', unit: 'N·s', reference: Jref, actualExtractor: (o) => findSummary(o, ['impulse', 'xung']), scale: 1 },
      ];
    },
  },
  p55_hydrostatic_pressure: {
    modelId: 'p55_hydrostatic_pressure',
    description: 'Hydrostatic pressure P = P0 + rho * g * h',
    toleranceReason: 'Exact Pascal hydrostatic formula (< 0.5%).',
    absTol: 0.5,
    relTol: 0.005,
    evaluate: (p) => [
      { observable: 'Gauge pressure ρgh (kPa)', unit: 'kPa', reference: (p.rho * 9.81 * p.h) / 1000, actualExtractor: (o) => findSummary(o, ['gauge', 'ρgh']), scale: 1 },
    ],
  },
  p67_ideal_gas: {
    modelId: 'p67_ideal_gas',
    description: 'Ideal gas state equation P*V = n*R*T (liters & kPa)',
    toleranceReason: 'Exact Clapeyron equation (< 0.5%).',
    absTol: 0.2,
    relTol: 0.005,
    evaluate: (p) => {
      const TK = p.T_C + 273.15;
      const V_L = (p.n * R_GAS * TK) / p.P_kpa;
      return [
        { observable: 'Volume V', unit: 'L', reference: V_L, actualExtractor: (o) => findSummary(o, ['volume', 'thể tích']), scale: 1 },
        { observable: 'Kelvin temperature T', unit: 'K', reference: TK, actualExtractor: (o) => findSummary(o, ['temp', 'nhiệt độ']), scale: 10 },
      ];
    },
  },
  p69_gas_work: {
    modelId: 'p69_gas_work',
    description: 'Ideal gas isothermal expansion work A = n*R*T0*ln(V2/V1)',
    toleranceReason: 'Exact ideal gas thermodynamic integral (< 1%).',
    absTol: 5,
    relTol: 0.01,
    evaluate: (p) => {
      const W = p.n * R_GAS * p.T0 * Math.log(p.V2 / p.V1);
      return [
        { observable: 'Isothermal gas work A', unit: 'J', reference: W, actualExtractor: (o) => findSummary(o, ['work', 'công']), scale: 10 },
        { observable: 'Initial pressure P₁', unit: 'kPa', reference: (p.n * R_GAS * p.T0) / p.V1, actualExtractor: (o) => findSummary(o, ['initial p', 'áp suất']), scale: 10 },
      ];
    },
  },
  p81_coulomb: {
    modelId: 'p81_coulomb',
    description: 'Coulomb electrostatic force F = k*|q1*q2|/r^2',
    toleranceReason: 'Exact inverse-square law (< 0.5%).',
    absTol: 1e-3,
    relTol: 0.005,
    evaluate: (p) => {
      const q1 = p.q1 * 1e-6;
      const q2 = p.q2 * 1e-6;
      const F = (K_COULOMB * Math.abs(q1 * q2)) / (p.r * p.r);
      return [
        { observable: 'Coulomb force |F|', unit: 'N', reference: F, actualExtractor: (o) => findSummary(o, ['force', 'lực']), scale: 0.1 },
      ];
    },
  },
  p86_ohm: {
    modelId: 'p86_ohm',
    description: 'Closed-circuit Ohm law I = E/(R+r), U_ext = I*R, P_load = I^2*R',
    toleranceReason: 'Exact DC closed-circuit algebra (< 0.5%).',
    absTol: 1e-3,
    relTol: 0.005,
    evaluate: (p) => {
      const I = p.E / (p.R + p.r);
      return [
        { observable: 'Current I', unit: 'A', reference: I, actualExtractor: (o) => findSummary(o, ['current', 'cường độ']), scale: 1 },
        { observable: 'Load power P', unit: 'W', reference: I * I * p.R, actualExtractor: (o) => findSummary(o, ['power', 'công suất']), scale: 1 },
      ];
    },
  },
  p89_magnetic: {
    modelId: 'p89_magnetic',
    description: 'Cyclotron gyroradius R = v / ((q/m)*B) and period T = 2π / ((q/m)*B)',
    toleranceReason: 'Exact Lorentz circular trajectory (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => [
      { observable: 'Cyclotron radius R', unit: 'm', reference: p.v / (p.qm * p.B), actualExtractor: (o) => findSummary(o, ['radius', 'bán kính']), scale: 1 },
      { observable: 'Cyclotron period T', unit: 's', reference: (2 * Math.PI) / (p.qm * p.B), actualExtractor: (o) => findSummary(o, ['period', 'chu kỳ']), scale: 1 },
    ],
  },
  p812_ac: {
    modelId: 'p812_ac',
    description: 'Series RLC AC impedance Z = sqrt(R^2 + (wL - 1/(wC))^2) and resonance f0 = 1/(2π√(LC))',
    toleranceReason: 'Exact steady-state AC impedance (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const w = 2 * Math.PI * p.f;
      const Lh = p.L * 1e-3;
      const Cf = p.C * 1e-6;
      const XL = w * Lh;
      const XC = 1 / (w * Cf);
      const Z = Math.hypot(p.R, XL - XC);
      const f0 = 1 / (2 * Math.PI * Math.sqrt(Lh * Cf));
      return [
        { observable: 'Impedance Z', unit: 'Ω', reference: Z, actualExtractor: (o) => Number(o.meta?.Z ?? findSummary(o, ['impedance', 'tổng trở'])), scale: 1 },
        { observable: 'Resonant frequency f₀', unit: 'Hz', reference: f0, actualExtractor: (o) => findSummary(o, ['resonant', 'cộng hưởng']), scale: 1 },
      ];
    },
  },
  p97_convex_lens: {
    modelId: 'p97_convex_lens',
    description: 'Converging thin lens 1/di = 1/f - 1/do',
    toleranceReason: 'Exact Gaussian lens equation (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const di = Math.abs(p.do - p.f) < 0.05 ? 9999 : (p.f * p.do) / (p.do - p.f);
      return [
        { observable: 'Image distance d_i', unit: 'cm', reference: di, actualExtractor: (o) => Number(o.meta?.di ?? NaN), scale: 1 },
      ];
    },
  },
  p95_snell: {
    modelId: 'p95_snell',
    description: 'Snell refraction law n1 sin(θ1) = n2 sin(θ2)',
    toleranceReason: 'Exact Snell refraction angle (< 0.1 deg).',
    absTol: 0.1,
    relTol: 0.005,
    evaluate: (p) => {
      const s2 = (p.n1 / p.n2) * Math.sin(p.th1 * RAD);
      const refAngle = Math.abs(s2) > 1 ? 90 : (Math.asin(s2) * 180) / Math.PI;
      return [
        { observable: 'Refracted angle θ₂', unit: '°', reference: refAngle, actualExtractor: (o) => Number(o.meta?.th2 ?? NaN), scale: 1 },
      ];
    },
  },
  p910_interference: {
    modelId: 'p910_interference',
    description: 'Young double-slit fringe spacing i = λD / a',
    toleranceReason: 'Exact paraxial interference formula (< 0.5%).',
    absTol: 0.01,
    relTol: 0.005,
    evaluate: (p) => {
      const iMm = ((p.lam * 1e-9) * p.L) / (p.d * 1e-3) * 1e3;
      return [
        { observable: 'Fringe spacing i', unit: 'mm', reference: iMm, actualExtractor: (o) => Number(o.meta?.iMm ?? findSummary(o, ['fringe', 'khoảng vân'])), scale: 0.5 },
      ];
    },
  },
};

export function runA2AnalyticalVerification(
  modelId: string,
  def: SimDefinition,
  testCases: AlphaTestCase[],
  overrideEnabled?: boolean
): {
  moduleResult: AlphaModuleResult;
  metrics: AlphaAnalyticalMetric[];
  maxRelError: number | null;
  rmsError: number | null;
} {
  const tStart = performance.now();
  const refSpec = ANALYTICAL_REFS[modelId];

  if (!refSpec || overrideEnabled === false) {
    return {
      metrics: [],
      maxRelError: null,
      rmsError: null,
      moduleResult: {
        moduleId: 'A2',
        name: 'Analytical Reference Verification',
        status: 'UNAVAILABLE',
        durationMs: Number((performance.now() - tStart).toFixed(3)),
        summary: overrideEnabled === false
          ? 'Analytical verification disabled by admin configuration.'
          : 'No independent closed-form analytical reference registered for this model (not counted as passed).',
        details: {
          available: false,
          casesTested: 0,
        },
        issues: [],
      },
    };
  }

  const absTol = refSpec.absTol ?? 1e-3;
  const relTol = refSpec.relTol ?? 0.015;
  const metrics: AlphaAnalyticalMetric[] = [];
  const issues: string[] = [];

  for (const tc of testCases) {
    const out = def.compute(tc.params);
    const items = refSpec.evaluate(tc.params);
    for (const item of items) {
      const actual = item.actualExtractor(out, tc.params);
      const ref = item.reference;
      const absError = Math.abs(actual - ref);
      const isZeroRef = Math.abs(ref) < 1e-9;
      const relError = isZeroRef ? null : absError / Math.abs(ref);
      const scale = Math.max(item.scale ?? 1, Math.abs(ref), 1e-6);
      const normalizedError = absError / scale;

      const passed =
        Number.isFinite(actual) &&
        Number.isFinite(ref) &&
        (isZeroRef ? absError <= absTol : absError <= absTol || (relError ?? Infinity) <= relTol);

      if (!passed) {
        issues.push(
          `[${tc.id}] ${item.observable}: ref=${ref.toFixed(4)}, actual=${actual.toFixed(4)}, absErr=${absError.toFixed(4)}`
        );
      }

      metrics.push({
        caseId: tc.id,
        observable: item.observable,
        unit: item.unit,
        reference: ref,
        actual,
        absError,
        relError,
        normalizedError,
        tolerance: isZeroRef ? absTol : relTol,
        toleranceReason: refSpec.toleranceReason,
        passed,
      });
    }
  }

  const finiteRels = metrics.map((m) => m.relError).filter((v): v is number => v !== null && Number.isFinite(v));
  const maxRelError = finiteRels.length ? Math.max(...finiteRels) : null;
  const maxAbsError = metrics.length ? Math.max(...metrics.map((m) => m.absError)) : 0;
  const rmsError = metrics.length
    ? Math.sqrt(metrics.reduce((sum, m) => sum + m.absError * m.absError, 0) / metrics.length)
    : null;

  let status: AlphaModuleResult['status'] = 'PASSED';
  if (issues.length > 0) status = 'FAILED';
  else if (maxRelError !== null && maxRelError > relTol * 0.75) status = 'WARNING';

  return {
    metrics,
    maxRelError,
    rmsError,
    moduleResult: {
      moduleId: 'A2',
      name: 'Analytical Reference Verification',
      status,
      durationMs: Number((performance.now() - tStart).toFixed(3)),
      summary:
        status === 'PASSED'
          ? `${metrics.length} analytical checks passed across ${testCases.length} cases (RMS=${(rmsError ?? 0).toFixed(4)}).`
          : issues[0] ?? 'Analytical discrepancy exceeded tolerance',
      details: {
        available: true,
        casesTested: testCases.length,
        totalAssertions: metrics.length,
        maxAbsError,
        maxRelError,
        rmsError,
        absTol,
        relTol,
        toleranceReason: refSpec.toleranceReason,
      },
      issues,
    },
  };
}
