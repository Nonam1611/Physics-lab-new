import { DEG_TO_RAD } from '../../physics/solvers';
import { computeCollisionLab } from '../engines/collisionEngine';
import { ENERGY_TRACK_CURVATURE, computeEnergyLab } from '../engines/energyEngine';
import { computeFrictionLab } from '../engines/frictionEngine';
import { computeExactPendulumPeriod, computePendulumLab } from '../engines/pendulumEngine';
import { computeProjectileLab } from '../engines/projectileEngine';
import { MECHANICS_LAB_BY_ID, getDefaultLabParams } from '../registry';
import type {
  LabValidationReport,
  MechanicsFrame,
  MechanicsLabId,
  ValidationAssertion,
  ValidationGateLevel,
} from '../types';

function makeAssertion(
  id: string,
  level: ValidationGateLevel,
  nameVi: string,
  nameEn: string,
  formulaOrRule: string,
  expected: number,
  actual: number,
  unit: string,
  tol: number,
  detail: string
): ValidationAssertion {
  const finite = Number.isFinite(expected) && Number.isFinite(actual);
  const denom = Math.max(1e-9, Math.abs(expected));
  const diff = Math.abs(expected - actual);
  const relError = !finite ? Infinity : Math.abs(expected) < 1e-9 ? diff : diff / denom;
  return {
    id,
    level,
    nameVi,
    nameEn,
    formulaOrRule,
    expected,
    actual,
    unit,
    relError,
    tol,
    passed: finite && relError <= tol,
    detail,
  };
}

function countNonFiniteFrames(frames: MechanicsFrame[]): number {
  let bad = 0;
  for (const f of frames) {
    const vals = [f.t, f.x, f.y, f.vx, f.vy, f.ax, f.ay, f.speed, f.K ?? 0, f.U ?? 0, f.Q_loss];
    if (vals.some((v) => !Number.isFinite(v))) bad++;
  }
  return bad;
}

function measurePendulumPeriod(frames: MechanicsFrame[]): number {
  const crossings: number[] = [];
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].thetaRad ?? 0;
    const curr = frames[i].thetaRad ?? 0;
    if (prev < 0 && curr >= 0) {
      const frac = Math.abs(prev) / Math.max(1e-12, Math.abs(curr - prev));
      crossings.push(frames[i - 1].t + frac * (frames[i].t - frames[i - 1].t));
    }
  }
  if (crossings.length >= 2) {
    return crossings[1] - crossings[0];
  }
  // Fallback using negative-going crossings if initial angle < 0
  const negCrossings: number[] = [];
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].thetaRad ?? 0;
    const curr = frames[i].thetaRad ?? 0;
    if (prev > 0 && curr <= 0) {
      const frac = Math.abs(prev) / Math.max(1e-12, Math.abs(curr - prev));
      negCrossings.push(frames[i - 1].t + frac * (frames[i].t - frames[i - 1].t));
    }
  }
  if (negCrossings.length >= 2) {
    return negCrossings[1] - negCrossings[0];
  }
  return 0;
}

function validateProjectile(): ValidationAssertion[] {
  const assertions: ValidationAssertion[] = [];
  const defOut = computeProjectileLab(getDefaultLabParams(MECHANICS_LAB_BY_ID.projectile));

  // Alpha
  assertions.push(
    makeAssertion(
      'proj-alpha-finite',
      'alpha',
      'Không phát sinh NaN/Infinity trong toàn bộ quỹ đạo',
      'Finite state trajectory across all frames',
      '∀t: {x, y, vx, vy, K, U} ∈ ℝ',
      0,
      countNonFiniteFrames(defOut.frames),
      'frames',
      0,
      `Checked ${defOut.frames.length} samples`
    )
  );

  const minPhysical = defOut.frames.reduce(
    (m, f) => Math.min(m, f.y, f.K ?? 0, f.U ?? 0, f.Q_loss),
    Infinity
  );
  assertions.push(
    makeAssertion(
      'proj-alpha-bounds',
      'alpha',
      'Cao độ và năng lượng không âm (y, K, U, Q ≥ 0)',
      'Non-negative elevation and energies',
      'y ≥ 0, K ≥ 0, U ≥ 0, Q_loss ≥ 0',
      0,
      minPhysical < 0 ? Math.abs(minPhysical) : 0,
      'SI',
      1e-9,
      `min value = ${minPhysical.toExponential(2)}`
    )
  );

  const vacOut = computeProjectileLab({ v0: 25, angle: 45, h0: 2, g: 9.81, m: 2, kd: 0 });
  const e0Vac = 2 * 9.81 * 2 + 0.5 * 2 * 25 * 25;
  const maxEDriftVac = vacOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs((f.E ?? 0) - e0Vac) / e0Vac),
    0
  );
  assertions.push(
    makeAssertion(
      'proj-alpha-vac-energy',
      'alpha',
      'Bảo toàn cơ năng khi không có lực cản (kd = 0)',
      'Zero-drag mechanical energy conservation',
      '|K + U - E₀| / E₀ ≤ 10⁻⁶',
      0,
      maxEDriftVac,
      'rel',
      1e-6,
      `E₀ = ${e0Vac.toFixed(2)} J`
    )
  );

  // Beta
  const v0 = 30;
  const ang = 45;
  const g = 9.81;
  const analyticRange = (v0 * v0 * Math.sin(2 * ang * DEG_TO_RAD)) / g;
  const outRange = computeProjectileLab({ v0, angle: ang, h0: 0, g, m: 1.5, kd: 0 });
  const numRange = outRange.frames[outRange.frames.length - 1]?.x ?? 0;
  assertions.push(
    makeAssertion(
      'proj-beta-range',
      'beta',
      'Đối chiếu tầm bay giải tích (kd = 0, h₀ = 0)',
      'Analytic horizontal range (kd = 0, h₀ = 0)',
      'R = v₀² sin(2θ) / g',
      analyticRange,
      numRange,
      'm',
      5e-4,
      `v₀=30 m/s, θ=45°, g=9.81 m/s²`
    )
  );

  const vPeak = 24;
  const angPeak = 60;
  const h0Peak = 3;
  const analyticH = h0Peak + Math.pow(vPeak * Math.sin(angPeak * DEG_TO_RAD), 2) / (2 * g);
  const outPeak = computeProjectileLab({ v0: vPeak, angle: angPeak, h0: h0Peak, g, m: 1.5, kd: 0 });
  const numH = outPeak.frames.reduce((mx, f) => Math.max(mx, f.y), 0);
  assertions.push(
    makeAssertion(
      'proj-beta-peak',
      'beta',
      'Đối chiếu độ cao cực đại giải tích',
      'Analytic apex height H_max',
      'H = h₀ + (v₀ sinθ)² / (2g)',
      analyticH,
      numH,
      'm',
      5e-4,
      `h₀=3 m, v₀=24 m/s, θ=60°`
    )
  );

  const dragOut = computeProjectileLab({ v0: 30, angle: 45, h0: 0, g: 9.81, m: 1.5, kd: 0.04 });
  const dragRange = dragOut.frames[dragOut.frames.length - 1]?.x ?? 0;
  const dragValid = dragRange > 0 && dragRange < numRange && (dragOut.frames[dragOut.frames.length - 1]?.Q_loss ?? 0) > 0;
  assertions.push(
    makeAssertion(
      'proj-beta-drag-reduction',
      'beta',
      'Suy giảm tầm bay khi có lực cản khí động',
      'Aerodynamic drag reduces range vs vacuum',
      '0 < R_drag < R_vac & Q_loss > 0',
      1,
      dragValid ? 1 : 0,
      'bool',
      0,
      `R_drag=${dragRange.toFixed(2)} m < R_vac=${numRange.toFixed(2)} m`
    )
  );

  // Stress
  const sweeps = [
    { v0: 2, angle: 10, h0: 0, g: 9.81, m: 0.2, kd: 0.05 },
    { v0: 75, angle: 82, h0: 20, g: 9.81, m: 25, kd: 0.02 },
    { v0: 35, angle: 35, h0: 5, g: 1.62, m: 1.0, kd: 0 },
    { v0: 45, angle: 50, h0: 0, g: 24.8, m: 5.0, kd: 0.08 },
    { v0: 18, angle: 89, h0: 1, g: 9.81, m: 0.5, kd: 0.03 },
    { v0: 28, angle: 5, h0: 15, g: 9.81, m: 2.0, kd: 0.01 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computeProjectileLab(s);
    const last = o.frames[o.frames.length - 1];
    if (countNonFiniteFrames(o.frames) > 0 || !last || last.y > 0.05 || o.duration <= 0) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'proj-stress-sweep',
      'stress',
      'Quét 6 bộ tham số biên (Mặt Trăng/Mộc tinh, góc gần 0°–89°, h₀ cao)',
      'Boundary sweep across 6 extreme parameter sets',
      '0 NaN, grounded landing y_end ≤ 0.05 m',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} runs stable`
    )
  );

  return assertions;
}

function validateCollision(): ValidationAssertion[] {
  const assertions: ValidationAssertion[] = [];
  const defOut = computeCollisionLab(getDefaultLabParams(MECHANICS_LAB_BY_ID.collision));

  assertions.push(
    makeAssertion(
      'col-alpha-finite',
      'alpha',
      'Toàn bộ khung hình hữu hạn',
      'All collision samples finite',
      '∀t: {x₁, x₂, v₁, v₂, K, p} ∈ ℝ',
      0,
      countNonFiniteFrames(defOut.frames),
      'frames',
      0,
      `Checked ${defOut.frames.length} samples`
    )
  );

  const pInit = defOut.frames[0]?.pTotal ?? 0;
  const maxPDrift = defOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs((f.pTotal ?? 0) - pInit)),
    0
  );
  assertions.push(
    makeAssertion(
      'col-alpha-momentum',
      'alpha',
      'Bảo toàn tổng động lượng qua va chạm',
      'Total linear momentum invariance',
      '|p₁(t) + p₂(t) - P₀| = 0',
      0,
      maxPDrift,
      'kg·m/s',
      1e-9,
      `P₀ = ${pInit.toFixed(3)} kg·m/s`
    )
  );

  const qMin = defOut.frames.reduce((mn, f) => Math.min(mn, f.Q_loss, f.K ?? 0), Infinity);
  assertions.push(
    makeAssertion(
      'col-alpha-energy-sign',
      'alpha',
      'Động năng và tổn thất không âm',
      'Non-negative kinetic energy and dissipation',
      'K ≥ 0, Q_loss ≥ 0',
      0,
      qMin < 0 ? Math.abs(qMin) : 0,
      'J',
      1e-9,
      `min energy term = ${qMin.toFixed(4)} J`
    )
  );

  // Beta 1: Elastic e = 1 exact KE & v1f, v2f
  const elOut = computeCollisionLab({ m1: 3, v1: 6, m2: 2, v2: -1, e: 1, d0: 5 });
  const lastEl = elOut.frames[elOut.frames.length - 1];
  const kElInit = elOut.frames[0]?.K ?? 0;
  const kElFinal = lastEl?.K ?? 0;
  assertions.push(
    makeAssertion(
      'col-beta-elastic-ke',
      'beta',
      'Bảo toàn động năng tuyệt đối với va chạm đàn hồi (e = 1)',
      'Exact kinetic energy conservation for elastic impact (e = 1)',
      'K_final = K_initial',
      kElInit,
      kElFinal,
      'J',
      1e-9,
      `m₁=3, m₂=2, v₁=6, v₂=-1`
    )
  );

  // Beta 2: Perfectly inelastic e = 0 exact ΔK
  const m1 = 4;
  const v1 = 5;
  const m2 = 2;
  const v2 = -1;
  const inelOut = computeCollisionLab({ m1, v1, m2, v2, e: 0, d0: 5 });
  const lastInel = inelOut.frames[inelOut.frames.length - 1];
  const analyticLoss = 0.5 * ((m1 * m2) / (m1 + m2)) * (v1 - v2) * (v1 - v2);
  assertions.push(
    makeAssertion(
      'col-beta-inelastic-loss',
      'beta',
      'Đối chiếu công thức tổn thất động năng va chạm mềm (e = 0)',
      'Analytic kinetic energy loss for perfectly inelastic stick (e = 0)',
      'ΔK = ½[m₁m₂/(m₁+m₂)](v₁₀−v₂₀)²',
      analyticLoss,
      lastInel?.Q_loss ?? 0,
      'J',
      1e-9,
      `v_f = ${(lastInel?.vx ?? 0).toFixed(3)} m/s`
    )
  );

  // Stress
  const sweeps = [
    { m1: 50, v1: 20, m2: 0.2, v2: -20, e: 1, d0: 6 },
    { m1: 0.2, v1: 15, m2: 40, v2: 0, e: 0.5, d0: 4 },
    { m1: 5, v1: -3, m2: 5, v2: 4, e: 1, d0: 5 }, // non-colliding separation
    { m1: 4, v1: 8, m2: 2, v2: 3, e: 0.8, d0: 3 }, // overtaking
    { m1: 10, v1: 25, m2: 10, v2: -25, e: 0, d0: 12 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computeCollisionLab(s);
    const p0 = o.frames[0]?.pTotal ?? 0;
    const pErr = o.frames.reduce((mx, f) => Math.max(mx, Math.abs((f.pTotal ?? 0) - p0)), 0);
    const last = o.frames[o.frames.length - 1];
    if (countNonFiniteFrames(o.frames) > 0 || pErr > 1e-8 || !last || last.Q_loss < -1e-9) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'col-stress-sweep',
      'stress',
      'Quét 5 kịch bản biên (tỉ số khối lượng 250:1, đuổi kịp, không va chạm)',
      'Boundary sweep across 5 extreme collision regimes',
      '0 NaN & |ΔpTotal| ≤ 10⁻⁸',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} runs conserved`
    )
  );

  return assertions;
}

function validatePendulum(): ValidationAssertion[] {
  const assertions: ValidationAssertion[] = [];
  const defOut = computePendulumLab(getDefaultLabParams(MECHANICS_LAB_BY_ID.pendulum));

  assertions.push(
    makeAssertion(
      'pen-alpha-finite',
      'alpha',
      'Không phát sinh NaN/Infinity trong tích phân RK4 con lắc',
      'Finite pendulum trajectory samples',
      '∀t: {θ, ω, x, y, K, U} ∈ ℝ',
      0,
      countNonFiniteFrames(defOut.frames),
      'frames',
      0,
      `Checked ${defOut.frames.length} samples`
    )
  );

  // Rod constraint |sqrt(x^2+y^2) - L|
  const Ldef = 2.2;
  const maxRodErr = defOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs(Math.hypot(f.x, f.y) - Ldef)),
    0
  );
  assertions.push(
    makeAssertion(
      'pen-alpha-rod',
      'alpha',
      'Ràng buộc chiều dài dây không dãn',
      'Inextensible rod geometric invariant',
      '|√(x² + y²) - L| = 0',
      0,
      maxRodErr,
      'm',
      1e-9,
      `L = ${Ldef} m`
    )
  );

  const undamped = computePendulumLab({ L: 2.0, theta0: 70, m: 1.5, g: 9.81, damping: 0 });
  const e0Undamp = undamped.frames[0]?.E ?? 1;
  const maxDrift = undamped.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs((f.E ?? 0) - e0Undamp) / Math.max(1e-6, e0Undamp)),
    0
  );
  assertions.push(
    makeAssertion(
      'pen-alpha-energy',
      'alpha',
      'Độ trôi cơ năng RK4 khi tắt ma sát (b = 0)',
      'Zero-damping RK4 energy conservation drift',
      '|E(t) - E₀| / E₀ ≤ 5×10⁻⁴',
      0,
      maxDrift,
      'rel',
      5e-4,
      `8-substep RK4 over ${undamped.duration.toFixed(2)} s`
    )
  );

  // Beta 1: Small angle period
  const smallOut = computePendulumLab({ L: 2.0, theta0: 8, m: 1.0, g: 9.81, damping: 0 });
  const tSmallExact = computeExactPendulumPeriod(2.0, 9.81, 8 * DEG_TO_RAD);
  const tSmallNum = measurePendulumPeriod(smallOut.frames);
  assertions.push(
    makeAssertion(
      'pen-beta-small-period',
      'beta',
      'Chu kỳ dao động góc nhỏ (θ₀ = 8°) đối chiếu nghiệm giải tích',
      'Small-angle period (θ₀ = 8°) vs exact elliptic period',
      'T_num ≈ T₀ = 2π√(L/g)',
      tSmallExact,
      tSmallNum,
      's',
      0.005,
      `T₀ = ${(2 * Math.PI * Math.sqrt(2 / 9.81)).toFixed(4)} s`
    )
  );

  // Beta 2: Large-angle nonlinear elliptic integral period (θ0 = 120°)
  const largeOut = computePendulumLab({ L: 2.0, theta0: 120, m: 1.0, g: 9.81, damping: 0 });
  const tLargeExact = computeExactPendulumPeriod(2.0, 9.81, 120 * DEG_TO_RAD);
  const tLargeNum = measurePendulumPeriod(largeOut.frames);
  assertions.push(
    makeAssertion(
      'pen-beta-nonlinear-period',
      'beta',
      'Chu kỳ phi tuyến góc lớn (θ₀ = 120°) theo tích phân elliptic AGM',
      'Large-angle nonlinear period (θ₀ = 120°) vs AGM elliptic integral',
      'T(θ₀) = T₀·(2/π)·K(sin(θ₀/2))',
      tLargeExact,
      tLargeNum,
      's',
      0.005,
      `Nonlinear elongation ratio = ${(tLargeExact / (2 * Math.PI * Math.sqrt(2 / 9.81))).toFixed(3)}×`
    )
  );

  // Stress
  const sweeps = [
    { L: 0.35, theta0: 155, m: 0.2, g: 9.81, damping: 0 },
    { L: 10.0, theta0: 40, m: 12.0, g: 1.62, damping: 0.1 },
    { L: 1.5, theta0: -135, m: 2.0, g: 24.8, damping: 0.8 },
    { L: 3.0, theta0: 5, m: 1.0, g: 9.81, damping: 0 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computePendulumLab(s);
    const eInit = o.frames[0]?.E ?? 0;
    const eEnd = o.frames[o.frames.length - 1]?.E ?? 0;
    const rodErr = o.frames.reduce(
      (mx, f) => Math.max(mx, Math.abs(Math.hypot(f.x, f.y) - s.L)),
      0
    );
    if (countNonFiniteFrames(o.frames) > 0 || rodErr > 1e-8 || eEnd > eInit * 1.002 + 1e-6) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'pen-stress-sweep',
      'stress',
      'Quét 4 kịch bản biên (θ₀ = 155°, dây dài 10 m, tắt dần mạnh)',
      'Boundary sweep across 4 extreme pendulum setups',
      '0 NaN, inextensible rod, bounded energy',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} runs stable`
    )
  );

  return assertions;
}

function validateEnergy(): ValidationAssertion[] {
  const assertions: ValidationAssertion[] = [];
  const defOut = computeEnergyLab(getDefaultLabParams(MECHANICS_LAB_BY_ID.energy));

  assertions.push(
    makeAssertion(
      'eng-alpha-finite',
      'alpha',
      'Toàn bộ quỹ đạo bảo toàn năng lượng hữu hạn',
      'Finite skater energy track states',
      '∀t: {x, y, vx, vy, K, U, Q_loss} ∈ ℝ',
      0,
      countNonFiniteFrames(defOut.frames),
      'frames',
      0,
      `Checked ${defOut.frames.length} samples`
    )
  );

  const trackErr = defOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs(f.y - ENERGY_TRACK_CURVATURE * f.x * f.x)),
    0
  );
  assertions.push(
    makeAssertion(
      'eng-alpha-track',
      'alpha',
      'Ràng buộc hình học máng parabol h(x) = c·x²',
      'Parabolic track geometric constraint h(x) = c·x²',
      '|y - 0.085·x²| = 0',
      0,
      trackErr,
      'm',
      1e-9,
      `c = ${ENERGY_TRACK_CURVATURE} m⁻¹`
    )
  );

  const e0Def = (defOut.frames[0]?.K ?? 0) + (defOut.frames[0]?.U ?? 0);
  const maxBalanceErr = defOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs(((f.K ?? 0) + (f.U ?? 0) + f.Q_loss) - e0Def) / Math.max(1e-6, e0Def)),
    0
  );
  assertions.push(
    makeAssertion(
      'eng-alpha-conservation',
      'alpha',
      'Cân bằng tổng năng lượng K + U + Q_loss = E₀',
      'Total energy + thermal dissipation balance',
      '|K + U + Q_loss - E₀| / E₀ ≤ 10⁻³',
      0,
      maxBalanceErr,
      'rel',
      1e-3,
      `E₀ = ${e0Def.toFixed(2)} J`
    )
  );

  // Beta 1: Frictionless turning height = h0
  const flOut = computeEnergyLab({ m: 2.0, h0: 3.6, v0: 0, g: 9.81, mu: 0 });
  const peakOppositeH = flOut.frames
    .filter((f) => f.x > 0)
    .reduce((mx, f) => Math.max(mx, f.y), 0);
  assertions.push(
    makeAssertion(
      'eng-beta-turning-height',
      'beta',
      'Độ cao cực đại đối xứng khi không ma sát (μ = 0)',
      'Symmetric opposite turning height when frictionless (μ = 0)',
      'h_max(x > 0) = h₀',
      3.6,
      peakOppositeH,
      'm',
      2e-3,
      `h₀ = 3.60 m`
    )
  );

  // Beta 2: Frictionless bottom speed = sqrt(2 g h0)
  const vBottomAnalytic = Math.sqrt(2 * 9.81 * 3.6);
  const vBottomNum = flOut.frames.reduce((mx, f) => Math.max(mx, f.speed), 0);
  assertions.push(
    makeAssertion(
      'eng-beta-bottom-speed',
      'beta',
      'Tốc độ cực đại tại đáy máng (Torricelli / Bảo toàn cơ năng)',
      'Maximum speed at track bottom',
      'v_max = √(2·g·h₀)',
      vBottomAnalytic,
      vBottomNum,
      'm/s',
      3e-3,
      `v_analytic = ${vBottomAnalytic.toFixed(3)} m/s`
    )
  );

  // Stress
  const sweeps = [
    { m: 0.3, h0: 7.2, v0: 4.0, g: 9.81, mu: 0 },
    { m: 15, h0: 1.2, v0: -6.0, g: 1.62, mu: 0.2 },
    { m: 2.5, h0: 4.0, v0: 0, g: 24.8, mu: 0.35 },
    { m: 50, h0: 0.5, v0: 8.0, g: 9.81, mu: 0.1 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computeEnergyLab(s);
    const e0 = (o.frames[0]?.K ?? 0) + (o.frames[0]?.U ?? 0);
    const err = o.frames.reduce(
      (mx, f) => Math.max(mx, Math.abs(((f.K ?? 0) + (f.U ?? 0) + f.Q_loss) - e0) / Math.max(1e-6, e0)),
      0
    );
    if (countNonFiniteFrames(o.frames) > 0 || err > 3e-3) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'eng-stress-sweep',
      'stress',
      'Quét 4 bộ tham số biên (h₀=7.2m, v₀=-6..8 m/s, μ=0.35, g=24.8)',
      'Boundary sweep across 4 extreme track configurations',
      '0 NaN & |ΔE_total| / E₀ ≤ 3×10⁻³',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} runs conserved`
    )
  );

  return assertions;
}

function validateFriction(): ValidationAssertion[] {
  const assertions: ValidationAssertion[] = [];
  const defOut = computeFrictionLab(getDefaultLabParams(MECHANICS_LAB_BY_ID.friction));

  assertions.push(
    makeAssertion(
      'fric-alpha-finite',
      'alpha',
      'Toàn bộ khung hình mặt nghiêng hữu hạn',
      'Finite incline ramp states',
      '∀t: {x, y, sPos, K, Q_loss} ∈ ℝ',
      0,
      countNonFiniteFrames(defOut.frames),
      'frames',
      0,
      `Checked ${defOut.frames.length} samples`
    )
  );

  // Coercion check when invalid muK > muS is supplied
  const coerced = computeFrictionLab({ m: 4, angle: 25, Fapp: 0, muS: 0.3, muK: 0.75, g: 9.81 });
  const muKUsed = Number(coerced.meta?.muK ?? 1);
  const muSUsed = Number(coerced.meta?.muS ?? 0);
  assertions.push(
    makeAssertion(
      'fric-alpha-mu-inequality',
      'alpha',
      'Ép buộc điều kiện vật lý μₖ ≤ μₛ',
      'Physical friction invariant μₖ ≤ μₛ enforced',
      'μₖ ≤ μₛ even under invalid input',
      1,
      muKUsed <= muSUsed + 1e-12 ? 1 : 0,
      'bool',
      0,
      `muK=${muKUsed.toFixed(2)} ≤ muS=${muSUsed.toFixed(2)}`
    )
  );

  const tanCheck = defOut.frames.reduce(
    (mx, f) => Math.max(mx, Math.abs(f.y - f.x * Math.tan(22 * DEG_TO_RAD))),
    0
  );
  assertions.push(
    makeAssertion(
      'fric-alpha-incline-geom',
      'alpha',
      'Ràng buộc hình học mặt phẳng nghiêng y = x·tanθ',
      'Incline plane geometric invariant y = x·tanθ',
      '|y - x·tanθ| = 0',
      0,
      tanCheck,
      'm',
      1e-9,
      `θ = 22°`
    )
  );

  // Beta 1: Sub-critical static equilibrium (18 deg, muS = 0.50, Fapp = 0)
  const staticOut = computeFrictionLab({ m: 5, angle: 18, Fapp: 0, muS: 0.5, muK: 0.3, g: 9.81 });
  const staticFrictionActual = Number(staticOut.meta?.frictionForce ?? 0);
  const staticFrictionAnalytic = 5 * 9.81 * Math.sin(18 * DEG_TO_RAD);
  assertions.push(
    makeAssertion(
      'fric-beta-static-hold',
      'beta',
      'Cân bằng tĩnh dưới góc tới hạn (tan 18° < μₛ = 0.50)',
      'Sub-critical static equilibrium (tan 18° < μₛ = 0.50)',
      'f_s = m·g·sinθ & a = 0',
      staticFrictionAnalytic,
      staticFrictionActual,
      'N',
      1e-6,
      `regime = ${staticOut.meta?.isStatic ? 'STATIC' : 'KINETIC'}`
    )
  );

  // Beta 2: Super-critical kinetic acceleration (35 deg, muS = 0.40, muK = 0.25, Fapp = 0)
  const slipOut = computeFrictionLab({ m: 4, angle: 35, Fapp: 0, muS: 0.4, muK: 0.25, g: 9.81 });
  const aAnalytic = -9.81 * (Math.sin(35 * DEG_TO_RAD) - 0.25 * Math.cos(35 * DEG_TO_RAD));
  const aActual = Number(slipOut.meta?.accelS ?? 0);
  assertions.push(
    makeAssertion(
      'fric-beta-kinetic-slip',
      'beta',
      'Gia tốc trượt động học trên dốc (tan 35° > μₛ = 0.40)',
      'Super-critical kinetic acceleration down slope',
      'a = −g(sinθ − μₖ cosθ)',
      aAnalytic,
      aActual,
      'm/s²',
      1e-6,
      `a_num = ${aActual.toFixed(4)} m/s²`
    )
  );

  // Stress
  const sweeps = [
    { m: 0.5, angle: 0, Fapp: 40, muS: 0.6, muK: 0.4, g: 9.81 },
    { m: 12, angle: 58, Fapp: 0, muS: 0.9, muK: 0.7, g: 9.81 },
    { m: 4, angle: 25, Fapp: 160, muS: 0.5, muK: 0.35, g: 9.81 },
    { m: 4, angle: 25, Fapp: -140, muS: 0.5, muK: 0.35, g: 1.62 },
    { m: 2, angle: 45, Fapp: 0, muS: 1.1, muK: 0.9, g: 24.8 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computeFrictionLab(s);
    const outOfBounds = o.frames.some((f) => (f.sPos ?? 0) < 0.49 || (f.sPos ?? 0) > 9.51);
    if (countNonFiniteFrames(o.frames) > 0 || outOfBounds) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'fric-stress-sweep',
      'stress',
      'Quét 5 kịch bản biên (dốc 0°–58°, lực đẩy ±160 N, Mặt Trăng/Mộc tinh)',
      'Boundary sweep across 5 extreme friction setups',
      '0 NaN & block clamped within [0.5, 9.5] m ramp',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} runs bounded`
    )
  );

  return assertions;
}

export function runLabValidation(labId: MechanicsLabId): LabValidationReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const def = MECHANICS_LAB_BY_ID[labId];

  const assertions =
    labId === 'projectile'
      ? validateProjectile()
      : labId === 'collision'
        ? validateCollision()
        : labId === 'pendulum'
          ? validatePendulum()
          : labId === 'energy'
            ? validateEnergy()
            : validateFriction();

  const alphaChecks = assertions.filter((a) => a.level === 'alpha');
  const betaChecks = assertions.filter((a) => a.level === 'beta');
  const stressChecks = assertions.filter((a) => a.level === 'stress');

  const alphaPassed = alphaChecks.length > 0 && alphaChecks.every((a) => a.passed);
  const betaPassed = betaChecks.length > 0 && betaChecks.every((a) => a.passed);
  const stressPassed = stressChecks.length > 0 && stressChecks.every((a) => a.passed);

  // Strict requirement: PASSED only when ALL mandatory Alpha, Beta, and Stress checks pass
  const overallStatus = alphaPassed && betaPassed && stressPassed ? 'PASSED' : 'FAILED';
  const maxRelError = assertions.reduce(
    (mx, a) => (Number.isFinite(a.relError) ? Math.max(mx, a.relError) : mx),
    0
  );
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    labId,
    titleVi: def.titleVi,
    titleEn: def.titleEn,
    alphaPassed,
    betaPassed,
    stressPassed,
    overallStatus,
    durationMs: Math.max(0.1, t1 - t0),
    maxRelError,
    assertions,
  };
}

export function runAllMechanicsValidations(): LabValidationReport[] {
  return (['projectile', 'collision', 'pendulum', 'energy', 'friction'] as MechanicsLabId[]).map(
    runLabValidation
  );
}
