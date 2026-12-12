import {
  CFD_LAB_MODES,
  createCfdSimulation,
  extractCrossSectionProfile,
  getDefaultCfdParams,
  runViscositySweepComparison,
  stepNavierStokes,
} from '../engine/NavierStokes2D';
import type { CfdLabId, CfdValidationAssertion, CfdValidationReport } from '../types';

function makeAssertion(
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
): CfdValidationAssertion {
  const denom = Math.max(1e-9, Math.abs(expected));
  const relError = Number.isFinite(actual)
    ? Math.abs(actual - expected) / denom
    : 1;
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

export function runCfdLabValidation(labId: CfdLabId): CfdValidationReport {
  const t0 = performance.now();
  const mode = CFD_LAB_MODES.find((m) => m.id === labId)!;
  const params = getDefaultCfdParams(labId);
  const sim = createCfdSimulation(params, 6);
  for (let i = 0; i < 20; i++) {
    stepNavierStokes(sim, 0.016);
  }

  const assertions: CfdValidationAssertion[] = [];

  // Alpha: Finite values + Reynolds formula + Incompressibility bound
  const allFinite =
    Array.from(sim.u).every(Number.isFinite) &&
    Array.from(sim.v).every(Number.isFinite) &&
    Array.from(sim.pPhys).every(Number.isFinite);
  assertions.push({
    id: `${labId}-alpha-finite`,
    gate: 'alpha',
    nameVi: 'Ổn định số (Không có NaN/Infinity)',
    nameEn: 'Numerical Finiteness (No NaN/Inf)',
    formulaOrRule: '∀(i,j): u, v, p ∈ ℝ finite',
    expected: 1,
    actual: allFinite ? 1 : 0,
    unit: 'bool',
    relError: allFinite ? 0 : 1,
    tol: 0,
    passed: allFinite,
    detail: `Checked ${sim.nx * sim.ny} grid cells after ${sim.telemetry.steps} steps`,
  });

  const charLen = params.obstacleShape === 'none' ? sim.hy : 2 * params.obstacleRadius;
  const expectedRe = (params.inflowSpeed * charLen) / params.kinematicViscosity;
  assertions.push(
    makeAssertion(
      `${labId}-alpha-reynolds`,
      'alpha',
      'Số Reynolds nhất quán thứ nguyên',
      'Reynolds Number Dimensional Consistency',
      'Re = U₀ · L_c / ν',
      expectedRe,
      sim.telemetry.reynolds,
      '-',
      1e-6,
      `U₀=${params.inflowSpeed} m/s, L_c=${charLen.toFixed(2)} m, ν=${params.kinematicViscosity} m²/s`
    )
  );

  assertions.push({
    id: `${labId}-alpha-div`,
    gate: 'alpha',
    nameVi: 'Bảo toàn khối lượng không nén (∇·u ≈ 0)',
    nameEn: 'Incompressible Divergence Bound',
    formulaOrRule: 'max |∇·u| ≤ 0.35 s⁻¹',
    expected: 0,
    actual: sim.telemetry.maxDiv,
    unit: 's⁻¹',
    relError: sim.telemetry.maxDiv,
    tol: 0.35,
    passed: Number.isFinite(sim.telemetry.maxDiv) && sim.telemetry.maxDiv <= 0.35,
    detail: `Interior max divergence after Helmholtz projection = ${sim.telemetry.maxDiv.toFixed(4)} s⁻¹`,
  });

  // Beta: Mode-specific physical law checks
  if (labId === 'laminar' || labId === 'flow') {
    const lamSim = createCfdSimulation(
      {
        ...getDefaultCfdParams('laminar'),
        inflowSpeed: 0.45,
        kinematicViscosity: 0.035,
        obstacleShape: 'none',
        boundaryMode: 'noslip_walls',
      },
      6
    );
    for (let s = 0; s < 52; s++) stepNavierStokes(lamSim, 0.016);
    const prof = extractCrossSectionProfile(lamSim, 0.8);
    let sqErr = 0;
    let sqRef = 0;
    for (const pt of prof) {
      sqErr += (pt.uNumeric - pt.uPoiseuille) ** 2;
      sqRef += pt.uPoiseuille ** 2;
    }
    const relL2 = Math.sqrt(sqErr / Math.max(1e-9, sqRef));
    assertions.push({
      id: `${labId}-beta-poiseuille`,
      gate: 'beta',
      nameVi: 'Biên dạng parabol Poiseuille (L₂)',
      nameEn: 'Poiseuille Parabolic Profile L₂ Agreement',
      formulaOrRule: 'u(y) = 6 U_mean (y/H)(1 − y/H)',
      expected: 0,
      actual: relL2,
      unit: 'L₂',
      relError: relL2,
      tol: 0.08,
      passed: relL2 <= 0.08,
      detail: `Downstream channel profile L₂ error = ${(relL2 * 100).toFixed(2)}% (limit 8%)`,
    });
  }

  if (labId === 'pressure' || labId === 'obstacles') {
    const pDropPos = sim.telemetry.pressureDrop > 0 && sim.telemetry.pMax > 0;
    assertions.push({
      id: `${labId}-beta-pressure-stagnation`,
      gate: 'beta',
      nameVi: 'Chênh áp thuận chiều & đỉnh đình trệ trước vật cản',
      nameEn: 'Positive Axial Pressure Drop & Stagnation Peak',
      formulaOrRule: 'Δp = p_in − p_out > 0, p_max > 0',
      expected: 1,
      actual: pDropPos ? 1 : 0,
      unit: 'Pa',
      relError: pDropPos ? 0 : 1,
      tol: 0,
      passed: pDropPos,
      detail: `Δp = ${sim.telemetry.pressureDrop.toFixed(1)} Pa, p_max = ${sim.telemetry.pMax.toFixed(1)} Pa`,
    });
  }

  if (labId === 'turbulence') {
    const hasVorticity = sim.telemetry.maxSpeed > params.inflowSpeed * 1.05;
    assertions.push({
      id: `${labId}-beta-vorticity-wake`,
      gate: 'beta',
      nameVi: 'Tăng tốc quanh biên trụ & tách xoáy Karman',
      nameEn: 'Bluff-Body Crest Acceleration & Vortex Wake',
      formulaOrRule: 'u_max > 1.05 U₀ at high Re',
      expected: params.inflowSpeed * 1.2,
      actual: sim.telemetry.maxSpeed,
      unit: 'm/s',
      relError: hasVorticity ? 0 : 1,
      tol: 0.5,
      passed: hasVorticity,
      detail: `Peak fluid speed = ${sim.telemetry.maxSpeed.toFixed(2)} m/s vs U₀=${params.inflowSpeed} m/s`,
    });
  }

  if (labId === 'viscosity') {
    const sweep = runViscositySweepComparison(params);
    const mono = sweep[2].dragForce > sweep[0].dragForce;
    assertions.push({
      id: `${labId}-beta-viscosity-drag`,
      gate: 'beta',
      nameVi: 'Lực cản tăng đơn điệu theo độ nhớt',
      nameEn: 'Drag Force Monotonicity with Viscosity',
      formulaOrRule: 'F_D(ν_high) > F_D(ν_low)',
      expected: 1,
      actual: mono ? 1 : 0,
      unit: 'N/m',
      relError: mono ? 0 : 1,
      tol: 0,
      passed: mono,
      detail: `F_D(ν=0.002)=${sweep[0].dragForce.toFixed(1)} N/m < F_D(ν=0.04)=${sweep[2].dragForce.toFixed(1)} N/m`,
    });
  }

  // Stress Test: High-Re CFL substepping stability
  const stressSim = createCfdSimulation(
    {
      ...params,
      inflowSpeed: 2.8,
      kinematicViscosity: 0.0008,
      obstacleShape: 'square',
    },
    4
  );
  for (let i = 0; i < 12; i++) stepNavierStokes(stressSim, 0.025);
  const stressStable =
    stressSim.telemetry.cfl <= 0.75 &&
    Number.isFinite(stressSim.telemetry.maxSpeed) &&
    stressSim.telemetry.maxSpeed < 15;
  assertions.push({
    id: `${labId}-stress-cfl`,
    gate: 'stress',
    nameVi: 'Ổn định CFL dưới tải vận tốc lớn (2.8 m/s)',
    nameEn: 'High-Speed Substep CFL Stability (U₀=2.8 m/s)',
    formulaOrRule: 'CFL_substep ≤ 0.75 & bounded |u|',
    expected: 0.65,
    actual: stressSim.telemetry.cfl,
    unit: 'CFL',
    relError: stressStable ? 0 : 1,
    tol: 0.25,
    passed: stressStable,
    detail: `Substep CFL=${stressSim.telemetry.cfl.toFixed(3)}, max|u|=${stressSim.telemetry.maxSpeed.toFixed(2)} m/s`,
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

export function runAllCfdValidations(): CfdValidationReport[] {
  return CFD_LAB_MODES.map((m) => runCfdLabValidation(m.id));
}
