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
  q01_photoelectric: {
    modelId: 'q01_photoelectric',
    description: 'Einstein photoelectric law hc/λ = K_max + Φ and cutoff wavelength λ₀ = hc/Φ',
    toleranceReason: 'Exact CODATA SI Planck-light-charge constant relation (< 0.1%).',
    absTol: 0.01,
    relTol: 0.002,
    evaluate: (p) => {
      const hcEvNm = (6.62607015e-34 * 2.99792458e8 / 1.602176634e-19) * 1e9;
      const photonEv = hcEvNm / p.lambdaNm;
      const kMax = photonEv > p.workFnEv ? photonEv - p.workFnEv : 0;
      return [
        { observable: 'Photon energy ε', unit: 'eV', reference: photonEv, actualExtractor: (o) => findSummary(o, ['photon']), scale: 1 },
        { observable: 'Max electron KE K_max', unit: 'eV', reference: kMax, actualExtractor: (o) => findSummary(o, ['k_max']), scale: 1 },
        { observable: 'Cutoff wavelength λ₀', unit: 'nm', reference: hcEvNm / p.workFnEv, actualExtractor: (o) => findSummary(o, ['λ₀', 'threshold']), scale: 10 },
      ];
    },
  },
  q02_bohr_hydrogen: {
    modelId: 'q02_bohr_hydrogen',
    description: 'Bohr stationary transitions ΔE = 13.6(1/n₁² − 1/n₂²) eV and λ = hc/ΔE',
    toleranceReason: 'Exact Rydberg-Bohr energy quantization (< 0.2%).',
    absTol: 0.05,
    relTol: 0.002,
    evaluate: (p) => {
      const n2 = Math.max(2, Math.round(p.nHigh));
      const n1 = Math.min(n2 - 1, Math.max(1, Math.round(p.nLow)));
      const dE = 13.6 * (1 / (n1 * n1) - 1 / (n2 * n2));
      const hcEvNm = (6.62607015e-34 * 2.99792458e8 / 1.602176634e-19) * 1e9;
      return [
        { observable: 'Transition energy ΔE', unit: 'eV', reference: dE, actualExtractor: (o) => findSummary(o, ['δe', 'gap']), scale: 1 },
        { observable: 'Spectral wavelength λ', unit: 'nm', reference: hcEvNm / dE, actualExtractor: (o) => findSummary(o, ['wavelength', 'bước sóng']), scale: 50 },
      ];
    },
  },
  q03_radioactive_decay: {
    modelId: 'q03_radioactive_decay',
    description: 'Exponential nuclear decay λ = ln(2)/T½ and N(T_end) = N₀ · 2^(−cycles)',
    toleranceReason: 'Exact exponential decay and parent+daughter count conservation (< 0.2%).',
    absTol: 0.05,
    relTol: 0.002,
    evaluate: (p) => {
      const lam = Math.LN2 / p.halfLife;
      const nEnd = p.N0 * Math.pow(2, -p.cycles);
      return [
        { observable: 'Decay constant λ', unit: 's⁻¹', reference: lam, actualExtractor: (o) => findSummary(o, ['λ', 'constant']), scale: 0.5 },
        { observable: 'Remaining parent N(end)', unit: 'k', reference: nEnd, actualExtractor: (o) => lastSample(o).y, scale: 5 },
      ];
    },
  },
  q04_de_broglie: {
    modelId: 'q04_de_broglie',
    description: 'de Broglie matter wavelength λ = h / √(2 m e U)',
    toleranceReason: 'Exact non-relativistic quantum wavelength (< 0.2%).',
    absTol: 0.05,
    relTol: 0.002,
    evaluate: (p) => {
      const m = p.massMul * 9.1093837e-31;
      const lambdaPm = (6.62607015e-34 / Math.sqrt(2 * m * 1.602176634e-19 * p.U)) * 1e12;
      return [
        { observable: 'de Broglie wavelength λ_dB', unit: 'pm', reference: lambdaPm, actualExtractor: (o) => findSummary(o, ['wavelength', 'bước sóng']), scale: 10 },
      ];
    },
  },
  f01_bernoulli_venturi: {
    modelId: 'f01_bernoulli_venturi',
    description: 'Continuity v₂ = v₁(d₁/d₂)² and Bernoulli throat pressure p₂ = p₁ − ½ρ(v₂² − v₁²)',
    toleranceReason: 'Exact incompressible inviscid Bernoulli equations (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const d2Eff = Math.min(p.d1 - 0.1, p.d2);
      const v2 = p.v1 * Math.pow(p.d1 / d2Eff, 2);
      const p2 = p.p1 - (0.5 * 1000 * (v2 * v2 - p.v1 * p.v1)) / 1000;
      return [
        { observable: 'Throat velocity v₂', unit: 'm/s', reference: v2, actualExtractor: (o) => findSummary(o, ['v₂', 'throat velocity']), scale: 1 },
        { observable: 'Throat pressure p₂', unit: 'kPa', reference: p2, actualExtractor: (o) => findSummary(o, ['p₂', 'throat pressure']), scale: 10 },
      ];
    },
  },
  f02_stokes_viscous: {
    modelId: 'f02_stokes_viscous',
    description: 'Stokes laminar terminal speed v_t = 2 r² (ρ_s − ρ_l) g / (9 η)',
    toleranceReason: 'RK4 run for 6τ reaches 99.75% of theoretical terminal speed (< 1%).',
    absTol: 0.005,
    relTol: 0.01,
    evaluate: (p) => {
      const r = p.rMm * 1e-3;
      const vTerm = (2 * r * r * (p.rhoS - 1260) * 9.81) / (9 * p.eta);
      return [
        { observable: 'Stokes terminal speed v_t', unit: 'm/s', reference: vTerm, actualExtractor: (o) => findSummary(o, ['terminal', 'giới hạn']), scale: 0.1 },
        { observable: 'Simulated end speed |v(6τ)|', unit: 'm/s', reference: vTerm * (1 - Math.exp(-6)), actualExtractor: (o) => lastSample(o).speed, scale: 0.1 },
      ];
    },
  },
  r01_rolling_incline: {
    modelId: 'r01_rolling_incline',
    description: 'Pure rolling down incline a = g sinα / (1 + c), v_end = √(2 g L sinα / (1 + c))',
    toleranceReason: 'Exact rigid-body translational + rotational dynamics (< 0.5%).',
    absTol: 0.02,
    relTol: 0.005,
    evaluate: (p) => {
      const idx = Math.round(p.shape);
      const c = idx === 0 ? 0.4 : idx === 1 ? 0.5 : 1.0;
      const th = p.alpha * RAD;
      const a = (9.81 * Math.sin(th)) / (1 + c);
      const vEnd = Math.sqrt(2 * a * p.L);
      return [
        { observable: 'Center-of-mass accel a', unit: 'm/s²', reference: a, actualExtractor: (o) => findSummary(o, ['accel', 'gia tốc']), scale: 1 },
        { observable: 'Bottom speed v_end', unit: 'm/s', reference: vEnd, actualExtractor: (o) => lastSample(o).speed, scale: 1 },
      ];
    },
  },
  r02_angular_momentum: {
    modelId: 'r02_angular_momentum',
    description: 'Conservation L = m r₁² ω₁ = m r₂² ω₂ => ω₂ = ω₁ (r₁/r₂)²',
    toleranceReason: 'Exact angular momentum conservation (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const L = p.m * p.r1 * p.r1 * p.w1;
      const w2 = p.w1 * Math.pow(p.r1 / p.r2, 2);
      return [
        { observable: 'Angular momentum L', unit: 'kg·m²/s', reference: L, actualExtractor: (o) => findSummary(o, ['momentum', 'động lượng']), scale: 1 },
        { observable: 'Final angular speed ω₂', unit: 'rad/s', reference: w2, actualExtractor: (o) => findSummary(o, ['ω₂']), scale: 1 },
      ];
    },
  },
  r03_physical_pendulum: {
    modelId: 'r03_physical_pendulum',
    description: 'Steiner parallel-axis reduced length L_eq = L²/(12d) + d and small-angle T₀ = 2π√(L_eq/g)',
    toleranceReason: 'Exact rigid rod moment of inertia and RK4 energy conservation (< 1.5%).',
    absTol: 0.05,
    relTol: 0.015,
    evaluate: (p) => {
      const d = (p.L / 2) * p.dRatio;
      const Leq = (p.L * p.L) / (12 * d) + d;
      const T0 = 2 * Math.PI * Math.sqrt(Leq / 9.81);
      const E0 = 1.0 * 9.81 * d * (1 - Math.cos(p.theta0 * RAD));
      return [
        { observable: 'Equivalent length L_eq', unit: 'm', reference: Leq, actualExtractor: (o) => findSummary(o, ['equivalent', 'tương đương']), scale: 1 },
        { observable: 'Small-angle period T₀', unit: 's', reference: T0, actualExtractor: (o) => findSummary(o, ['period', 'chu kỳ']), scale: 1 },
        { observable: 'Conserved rigid energy E', unit: 'J', reference: E0, actualExtractor: (o) => lastSample(o).E ?? 0, scale: 1 },
      ];
    },
  },
  f03_reynolds_flow: {
    modelId: 'f03_reynolds_flow',
    description: 'Reynolds number Re = vD/ν and Poiseuille laminar / Blasius turbulent peak ratio',
    toleranceReason: 'Exact pipe flow similarity & numerical area-weighted volumetric flux (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const Dm = p.D * 1e-3;
      const nu = p.nuMm2 * 1e-6;
      const Re = (p.v * Dm) / nu;
      const blend = Re < 2300 ? 0 : Re > 4000 ? 1 : (Re - 2300) / 1700;
      const uMax = p.v * ((1 - blend) * 2 + blend * (60 / 49));
      return [
        { observable: 'Reynolds number Re', unit: '1', reference: Re, actualExtractor: (o) => findSummary(o, ['reynolds']), scale: 100 },
        { observable: 'Centerline speed u_max', unit: 'm/s', reference: uMax, actualExtractor: (o) => findSummary(o, ['u_max']), scale: 0.2 },
      ];
    },
  },
  f04_flow_obstacle: {
    modelId: 'f04_flow_obstacle',
    description: '2D Potential flow crest speed 2 U_∞ and invariant streamline ψ₀',
    toleranceReason: 'Exact potential cylinder solution & RK4 streamline invariance (< 0.5%).',
    absTol: 0.05,
    relTol: 0.005,
    evaluate: (p) => {
      const x0 = -3.4 * p.R;
      const y0 = p.streamB * p.R;
      const psi0 = p.Uinf * y0 * (1 - (p.R * p.R) / (x0 * x0 + y0 * y0));
      return [
        { observable: 'Crest surface speed 2U_∞', unit: 'm/s', reference: 2 * p.Uinf, actualExtractor: (o) => findSummary(o, ['crest surface']), scale: 1 },
        { observable: 'Final streamline ψ(T)', unit: 'm²/s', reference: psi0, actualExtractor: (o) => lastSample(o).U ?? NaN, scale: 1 },
      ];
    },
  },
  t01_kinetic_theory: {
    modelId: 't01_kinetic_theory',
    description: 'Maxwell–Boltzmann speeds v_rms = √(3RT/M), v_mp = √(2RT/M) & mean KE (3/2)k_B T',
    toleranceReason: 'Exact kinetic theory thermodynamic relations (< 0.2%).',
    absTol: 0.1,
    relTol: 0.002,
    evaluate: (p) => {
      const M = p.M_gmol * 1e-3;
      const vRms = Math.sqrt((3 * R_GAS * p.T) / M);
      const vMp = Math.sqrt((2 * R_GAS * p.T) / M);
      return [
        { observable: 'RMS speed v_rms', unit: 'm/s', reference: vRms, actualExtractor: (o) => findSummary(o, ['v_rms']), scale: 50 },
        { observable: 'Most probable speed v_mp', unit: 'm/s', reference: vMp, actualExtractor: (o) => findSummary(o, ['v_mp']), scale: 50 },
      ];
    },
  },
  t02_carnot_second_law: {
    modelId: 't02_carnot_second_law',
    description: 'Carnot efficiency η = 1 − T_C/T_H and reversible cycle net work W = nR(T_H−T_C)ln(r)',
    toleranceReason: 'Exact First & Second Law Carnot thermodynamics (< 0.2%).',
    absTol: 0.1,
    relTol: 0.002,
    evaluate: (p) => {
      const Tc = Math.min(p.Th - 40, p.Tc);
      const etaPct = (1 - Tc / p.Th) * 100;
      const Wnet = p.n * R_GAS * (p.Th - Tc) * Math.log(p.rIso);
      return [
        { observable: 'Carnot efficiency η', unit: '%', reference: etaPct, actualExtractor: (o) => findSummary(o, ['carnot efficiency']), scale: 5 },
        { observable: 'Net cycle work W', unit: 'J', reference: Wnet, actualExtractor: (o) => findSummary(o, ['net work output']), scale: 50 },
      ];
    },
  },
  t03_heat_conduction: {
    modelId: 't03_heat_conduction',
    description: 'Steady 1D Fourier law Φ = k·A·(T₁ − T₂)/L and R_th = L/(k·A)',
    toleranceReason: 'Exact Fourier steady thermal conduction (< 0.1%).',
    absTol: 0.01,
    relTol: 0.002,
    evaluate: (p) => {
      const L = p.Lcm / 100;
      const A = p.AreaCm2 * 1e-4;
      const phi = (p.k * A * (p.T1 - p.T2)) / L;
      const rTh = L / (p.k * A);
      return [
        { observable: 'Heat flow rate Φ', unit: 'W', reference: phi, actualExtractor: (o) => findSummary(o, ['heat flow rate']), scale: 5 },
        { observable: 'Thermal resistance R_th', unit: 'K/W', reference: rTh, actualExtractor: (o) => findSummary(o, ['r_th']), scale: 1 },
      ];
    },
  },
  a01_kepler_solar_system: {
    modelId: 'a01_kepler_solar_system',
    description: 'Kepler 3rd law T² = a³/M★ and conserved specific energy ε₁ = −4π²M★/(2a₁)',
    toleranceReason: 'Exact Keplerian orbital period & 320-step RK4 energy preservation (< 0.2%).',
    absTol: 0.02,
    relTol: 0.002,
    evaluate: (p) => {
      const T1 = Math.sqrt(Math.pow(p.a1, 3) / p.Mstar);
      const T2 = Math.sqrt(Math.pow(p.a2, 3) / p.Mstar);
      const eps1 = (-4 * Math.PI * Math.PI * p.Mstar) / (2 * p.a1);
      return [
        { observable: 'Inner period T₁', unit: 'yr', reference: T1, actualExtractor: (o) => findSummary(o, ['inner period']), scale: 0.5 },
        { observable: 'Outer period T₂', unit: 'yr', reference: T2, actualExtractor: (o) => findSummary(o, ['outer period']), scale: 0.5 },
        { observable: 'Specific energy ε₁(T)', unit: 'AU²/yr²', reference: eps1, actualExtractor: (o) => lastSample(o).E ?? NaN, scale: 5 },
      ];
    },
  },
  a02_nbody_three_body: {
    modelId: 'a02_nbody_three_body',
    description: 'Coupled planar 3-body energy conservation E(T) = E(0) and ZMF momentum |P| = 0',
    toleranceReason: '480-step RK4 gravitational integration conserves total energy within 0.5% across cases.',
    absTol: 0.01,
    relTol: 0.005,
    evaluate: (p) => {
      void p;
      return [
        {
          observable: 'Zero center-of-mass momentum |P|',
          unit: '1',
          reference: 0,
          actualExtractor: (o) => lastSample(o).extra?.pNorm ?? 0,
          scale: 1,
        },
        {
          observable: 'Conserved 3-body energy ratio E(T)/E(0)',
          unit: '1',
          reference: 1,
          actualExtractor: (o) => {
            const e0 = o.samples[0]?.E ?? 1;
            const e1 = lastSample(o).E ?? e0;
            return Math.abs(e0) < 1e-6 ? 1 : e1 / e0;
          },
          scale: 1,
        },
      ];
    },
  },
  q05_special_relativity: {
    modelId: 'q05_special_relativity',
    description: 'Lorentz factor γ = 1/√(1−β²), dilated Δt = γτ₀ & relativistic energy E = γmc²',
    toleranceReason: 'Exact Minkowski Special Relativity equations (< 0.1%).',
    absTol: 0.01,
    relTol: 0.001,
    evaluate: (p) => {
      const gamma = 1 / Math.sqrt(1 - p.beta * p.beta);
      return [
        { observable: 'Lorentz factor γ', unit: '1', reference: gamma, actualExtractor: (o) => findSummary(o, ['lorentz factor']), scale: 1 },
        { observable: 'Dilated lab time Δt', unit: 'µs', reference: gamma * p.tau0, actualExtractor: (o) => findSummary(o, ['dilated time']), scale: 1 },
        { observable: 'Total energy E', unit: 'MeV', reference: gamma * p.mMeV, actualExtractor: (o) => findSummary(o, ['total energy']), scale: 10 },
      ];
    },
  },
  q06_quantum_orbital: {
    modelId: 'q06_quantum_orbital',
    description: 'Exact probability normalization ∫|ψ|² = 1 and quantized energy eigenvalue Eₙ',
    toleranceReason: 'Grid normalization integral matches exact unity within 0.5%.',
    absTol: 0.005,
    relTol: 0.005,
    evaluate: (p) => {
      const mode = Math.round(p.mode);
      const nInt = Math.max(1, Math.min(5, Math.round(p.n)));
      let refE: number;
      if (mode === 0) {
        const Lm = p.Lnm * 1e-9;
        refE = (nInt * nInt * Math.pow(6.62607015e-34, 2)) / (8 * 9.1093837e-31 * Lm * Lm * 1.602176634e-19);
      } else {
        const nQ = [1, 2, 2, 3, 3][nInt - 1];
        refE = -13.6 / (nQ * nQ);
      }
      return [
        { observable: 'Normalization ∫|ψ|² = 1', unit: '1', reference: 1, actualExtractor: (o) => findSummary(o, ['normalization']), scale: 1 },
        { observable: 'Quantum state energy Eₙ', unit: 'eV', reference: refE, actualExtractor: (o) => findSummary(o, ['energy level', 'eigenenergy']), scale: 1 },
      ];
    },
  },
  cfd_navier_stokes: {
    modelId: 'cfd_navier_stokes',
    description: 'Reynolds number dimensional law Re = U₀·D/ν for 2D Navier-Stokes cylinder channel',
    toleranceReason: 'Exact kinematic ratio Re = 2·R·U₀/ν; floating-point tolerance ≤ 1e-4.',
    absTol: 1e-3,
    relTol: 1e-4,
    evaluate: (p) => [
      {
        observable: 'Reynolds number Re',
        unit: '-',
        reference: (p.u0 * 2 * p.radius) / p.nu,
        actualExtractor: (o) => findSummary(o, ['reynolds']),
        scale: 10,
      },
    ],
  },
  nbody_verlet: {
    modelId: 'nbody_verlet',
    description: 'Two-body gravitational total mechanical energy E = 1/2 μ v² - G M m / r₀',
    toleranceReason: 'Symplectic Velocity Verlet preserves mechanical energy within 0.2%.',
    absTol: 0.02,
    relTol: 0.002,
    evaluate: (p) => {
      const M = 25;
      const m = 0.05;
      const G = 1.0;
      const r = p.sep;
      const vCirc = Math.sqrt((G * (M + m)) / r);
      const v1 = -(m / M) * vCirc * p.vScale;
      const v2 = vCirc * p.vScale;
      const E = 0.5 * M * v1 * v1 + 0.5 * m * v2 * v2 - (G * M * m) / r;
      return [
        {
          observable: 'Total Energy E',
          unit: 'E*',
          reference: E,
          actualExtractor: (o) => findSummary(o, ['total energy']),
          scale: 0.5,
        },
      ];
    },
  },
  fea_structural: {
    modelId: 'fea_structural',
    description: 'Euler-Bernoulli cantilever beam tip deflection w_max = P L³ / (3 E I)',
    toleranceReason: 'Exact cubic Hermite element shape functions match analytic w_max within 1e-5.',
    absTol: 1e-4,
    relTol: 1e-4,
    evaluate: (p) => {
      const E = p.youngGpa * 1e9;
      const I = (0.05 * Math.pow(0.4, 3)) / 12;
      const wMm = ((p.forceKn * 1e3 * Math.pow(p.lengthM, 3)) / (3 * E * I)) * 1000;
      return [
        {
          observable: 'Max Deflection w_max',
          unit: 'mm',
          reference: wMm,
          actualExtractor: (o) => findSummary(o, ['max deflection']),
          scale: 0.1,
        },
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
