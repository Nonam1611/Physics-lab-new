import {
  NBODY_MODES,
  computeForcesAndInvariants,
  createNBodyState,
  makeBody,
  stepNBody,
} from '../engine/NBodyEngine';
import type { NBodyLabId, NBodyValidationAssertion, NBodyValidationReport } from '../types';

function assertion(
  id: string,
  gate: 'alpha' | 'beta' | 'stress',
  nameVi: string,
  nameEn: string,
  formulaOrRule: string,
  expected: number,
  actual: number,
  unit: string,
  tol: number,
  detail: string
): NBodyValidationAssertion {
  const denom = Math.max(1e-9, Math.abs(expected));
  const relError = Number.isFinite(actual) ? Math.abs(actual - expected) / denom : 1;
  const passed = Number.isFinite(actual) && relError <= tol;
  return {
    id,
    gate,
    nameVi,
    nameEn,
    formulaOrRule,
    expected,
    actual,
    unit,
    relError,
    tol,
    passed,
    detail,
  };
}

export function runNBodyValidation(labId: NBodyLabId): NBodyValidationReport {
  const t0 = performance.now();
  const mode = NBODY_MODES.find((m) => m.id === labId)!;
  const state = createNBodyState(labId, 'verlet');

  for (let k = 0; k < 240; k++) {
    stepNBody(state, 4);
  }

  const assertions: NBodyValidationAssertion[] = [];

  // Alpha 1: Newton's 3rd Law action-reaction sum = 0
  let sumFx = 0;
  let sumFy = 0;
  for (const b of state.bodies) {
    sumFx += b.fx;
    sumFy += b.fy;
  }
  const netF = Math.hypot(sumFx, sumFy);
  assertions.push({
    id: `${labId}-alpha-newton3`,
    gate: 'alpha',
    nameVi: 'Định luật III Newton (ΣF_nội = 0)',
    nameEn: "Newton's 3rd Law Action-Reaction Symmetry",
    formulaOrRule: 'Σ F_ij = 0',
    expected: 0,
    actual: netF,
    unit: 'N*',
    relError: netF,
    tol: 1e-11,
    passed: Number.isFinite(netF) && netF <= 1e-11,
    detail: `Net internal gravitational force |ΣF| = ${netF.toExponential(2)}`,
  });

  // Alpha 2: Symplectic Energy Drift
  const drift = state.invariants.energyDriftRel;
  assertions.push({
    id: `${labId}-alpha-energy`,
    gate: 'alpha',
    nameVi: 'Bảo toàn cơ năng toàn phần E = K + U',
    nameEn: 'Mechanical Energy Conservation (Verlet)',
    formulaOrRule: '|E(t) − E₀| / |E₀| ≤ 1e-3',
    expected: 0,
    actual: drift,
    unit: '-',
    relError: drift,
    tol: 1e-3,
    passed: Number.isFinite(drift) && drift <= 1e-3,
    detail: `E₀=${state.invariants.initialEnergy.toFixed(4)}, drift=${drift.toExponential(2)}`,
  });

  // Alpha 3: Angular Momentum Lz conservation
  const lz0 = state.history[0]?.Lz ?? state.invariants.angularMomentum;
  const lzErr = Math.abs(state.invariants.angularMomentum - lz0) / Math.max(1e-6, Math.abs(lz0));
  assertions.push({
    id: `${labId}-alpha-lz`,
    gate: 'alpha',
    nameVi: 'Bảo toàn mômen động lượng L_z',
    nameEn: 'Angular Momentum Conservation',
    formulaOrRule: '|L_z(t) − L_z0| / |L_z0| ≤ 1e-5',
    expected: lz0,
    actual: state.invariants.angularMomentum,
    unit: 'L*',
    relError: lzErr,
    tol: 1e-5,
    passed: Number.isFinite(lzErr) && lzErr <= 1e-5,
    detail: `L_z0=${lz0.toFixed(5)}, L_z=${state.invariants.angularMomentum.toFixed(5)}`,
  });

  // Beta: Exact Kepler III circular orbit check (G=1, M=25, m=0.05, r=2.4)
  const M = 25;
  const m = 0.05;
  const r = 2.4;
  const keplerT = 2 * Math.PI * Math.sqrt((r * r * r) / (1.0 * (M + m)));
  const circState = createNBodyState('orbital', 'verlet', { conic: 'circular', separation: r });
  circState.softening = 0; // pure inverse-square for exact analytical Kepler III check
  circState.dt = keplerT / 200;
  circState.invariants = computeForcesAndInvariants(circState.bodies, 1.0, 0, 0);
  for (let i = 0; i < 200; i++) {
    stepNBody(circState, 8);
  }
  const orbiter = circState.bodies[1];
  const rEnd = Math.hypot(orbiter.x - circState.bodies[0].x, orbiter.y - circState.bodies[0].y);
  assertions.push(
    assertion(
      `${labId}-beta-kepler`,
      'beta',
      'Chu kỳ quỹ đạo tròn Kepler III (T = 2π√(r³/G(M+m)))',
      'Kepler III Circular Period Closure',
      'r(T) = r₀ after exact period T',
      r,
      rEnd,
      'AU*',
      1e-3,
      `After exact T=${keplerT.toFixed(3)}, radius r(T)=${rEnd.toFixed(5)} vs r₀=${r.toFixed(5)}`
    )
  );

  // Beta 2: Hyperbolic Escape E > 0 check
  const escState = createNBodyState('orbital', 'verlet', { conic: 'escape', separation: 2.0 });
  assertions.push({
    id: `${labId}-beta-escape`,
    gate: 'beta',
    nameVi: 'Điều kiện thoát ly quỹ đạo (v ≥ v_esc ⇒ E > 0)',
    nameEn: 'Hyperbolic Escape Criterion (E > 0)',
    formulaOrRule: 'E = K + U > 0 when v₀ > √(2GM/r)',
    expected: 1,
    actual: escState.invariants.totalEnergy > 0 ? 1 : 0,
    unit: 'bool',
    relError: escState.invariants.totalEnergy > 0 ? 0 : 1,
    tol: 0,
    passed: escState.invariants.totalEnergy > 0,
    detail: `Escape total energy E = ${escState.invariants.totalEnergy.toFixed(3)} (> 0)`,
  });

  // Stress: Close encounter softening prevents NaN/Inf
  const stressState = createNBodyState('custom', 'verlet');
  stressState.bodies = [
    makeBody('s1', 'Heavy A', 10, 0.15, -0.05, 0, 0.5, 0, '#B45309'),
    makeBody('s2', 'Heavy B', 10, 0.15, 0.05, 0.01, -0.5, 0, '#1D4ED8'),
  ];
  stressState.invariants = computeForcesAndInvariants(stressState.bodies, 1.0, 0.05, 0);
  for (let i = 0; i < 120; i++) stepNBody(stressState, 4);
  const stressFinite = stressState.bodies.every(
    (b) => Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy)
  );
  assertions.push({
    id: `${labId}-stress-close`,
    gate: 'stress',
    nameVi: 'Làm mềm va chạm cận đích ε (Không NaN/bùng nổ)',
    nameEn: 'Close-Encounter Softening Stability (No NaN/Blow-up)',
    formulaOrRule: '∀i: r_i, v_i finite across r → ε',
    expected: 1,
    actual: stressFinite ? 1 : 0,
    unit: 'bool',
    relError: stressFinite ? 0 : 1,
    tol: 0,
    passed: stressFinite,
    detail: `Completed 120 close-approach steps cleanly, drift=${stressState.invariants.energyDriftRel.toExponential(2)}`,
  });

  const alphaPassed = assertions.filter((a) => a.gate === 'alpha').every((a) => a.passed);
  const betaPassed = assertions.filter((a) => a.gate === 'beta').every((a) => a.passed);
  const stressPassed = assertions.filter((a) => a.gate === 'stress').every((a) => a.passed);

  return {
    labId,
    titleVi: `${mode.code} · ${mode.titleVi}`,
    titleEn: `${mode.code} · ${mode.titleEn}`,
    alphaPassed,
    betaPassed,
    stressPassed,
    overallStatus: alphaPassed && betaPassed && stressPassed ? 'PASSED' : 'FAILED',
    durationMs: Number((performance.now() - t0).toFixed(2)),
    maxRelError: assertions.reduce((mx, a) => Math.max(mx, a.relError), 0),
    assertions,
  };
}

export function runAllNBodyValidations(): NBodyValidationReport[] {
  return NBODY_MODES.map((m) => runNBodyValidation(m.id));
}
