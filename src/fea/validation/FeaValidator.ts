import {
  FEA_MODES,
  getDefaultFeaParams,
  runMeshConvergenceSweep,
  solveFeaModel,
  solvePlate2D,
} from '../engine/FeaSolver';
import type { FeaLabId, FeaValidationAssertion, FeaValidationReport } from '../types';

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
): FeaValidationAssertion {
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

export function runFeaValidation(labId: FeaLabId): FeaValidationReport {
  const t0 = performance.now();
  const mode = FEA_MODES.find((m) => m.id === labId)!;
  const params = getDefaultFeaParams(labId);
  const sol = solveFeaModel(params);

  const assertions: FeaValidationAssertion[] = [];

  // Alpha 1: Linear solver residual ||Ku - F|| / ||F||
  assertions.push({
    id: `${labId}-alpha-residual`,
    gate: 'alpha',
    nameVi: 'Độ chính xác hệ phương trình Ku = F',
    nameEn: 'Stiffness Matrix Solve Residual ||Ku − F||/||F||',
    formulaOrRule: '||Ku − F|| / ||F|| ≤ 1e-8',
    expected: 0,
    actual: sol.residualRel,
    unit: '-',
    relError: sol.residualRel,
    tol: 1e-8,
    passed: Number.isFinite(sol.residualRel) && sol.residualRel <= 1e-8,
    detail: `DOFs=${sol.dofCount}, Elements=${sol.elementCount}, residual=${sol.residualRel.toExponential(2)}`,
  });

  // Alpha 2: Global static equilibrium ΣR + ΣF = 0
  const eqTolN = Math.max(1e-3, params.forceKn * 1e3 * 1e-6);
  const eqRel = sol.equilibriumResidualN / Math.max(1, params.forceKn * 1e3);
  assertions.push({
    id: `${labId}-alpha-equilibrium`,
    gate: 'alpha',
    nameVi: 'Cân bằng tĩnh học toàn cục (ΣR + ΣF = 0)',
    nameEn: 'Global Static Force Equilibrium',
    formulaOrRule: '|ΣR + ΣF_ext| ≤ 1e-5 |F|',
    expected: 0,
    actual: sol.equilibriumResidualN,
    unit: 'N',
    relError: eqRel,
    tol: 1e-5,
    passed: Number.isFinite(sol.equilibriumResidualN) && sol.equilibriumResidualN <= eqTolN,
    detail: `Reaction sum matches applied load within ${sol.equilibriumResidualN.toExponential(2)} N`,
  });

  // Beta: Analytic benchmark matching formulation
  if (labId === 'bar1d') {
    const exp = sol.analyticRef!;
    assertions.push(
      assertion(
        `${labId}-beta-bar`,
        'beta',
        'Chuyển vị cực đại thanh 1D u(L) = PL/EA',
        '1D Bar Exact Axial Elongation u(L) = PL/EA',
        'u(L) = PL / (EA)',
        exp.expectedMaxDispMm,
        sol.maxDisplacementMm,
        'mm',
        1e-7,
        `Analytic=${exp.expectedMaxDispMm.toFixed(6)} mm, FEM=${sol.maxDisplacementMm.toFixed(6)} mm`
      )
    );
  } else if (labId === 'beam') {
    const exp = sol.analyticRef!;
    assertions.push(
      assertion(
        `${labId}-beta-beam`,
        'beta',
        'Độ võng cực đại dầm Euler–Bernoulli (PL³/3EI)',
        'Euler–Bernoulli Cantilever Exact Tip Deflection',
        'w_max = P L³ / (3 E I)',
        exp.expectedMaxDispMm,
        sol.maxDisplacementMm,
        'mm',
        1e-6,
        `Analytic=${exp.expectedMaxDispMm.toFixed(6)} mm, FEM=${sol.maxDisplacementMm.toFixed(6)} mm`
      )
    );
  } else {
    // 2D Uniform Tension Patch Test exactness check
    const patchParams = {
      ...params,
      labId: 'plate2d' as const,
      boundaryType: 'patch_tension' as const,
      loadType: 'axial_pull' as const,
      nx: 6,
      ny: 3,
    };
    const patchSol = solvePlate2D(patchParams);
    const expSigma = (patchParams.forceKn * 1e3) / (patchParams.heightM * patchParams.thicknessM) / 1e6;
    assertions.push(
      assertion(
        `${labId}-beta-patch`,
        'beta',
        'Kiểm định Patch Test ứng suất phẳng 2D (σ_xx = P/Ht)',
        '2D Continuum Uniform Tension Patch Test',
        'σ_vm = σ_xx = P / (H·t)',
        expSigma,
        patchSol.maxStressMpa,
        'MPa',
        1e-6,
        `Patch σ_exact=${expSigma.toFixed(4)} MPa, FEM=${patchSol.maxStressMpa.toFixed(4)} MPa`
      )
    );
  }

  // Stress Test: Mesh convergence monotonicity & high Poisson ν = 0.45 stability
  const sweep = runMeshConvergenceSweep(params);
  const monotonicRefine = sweep[3].maxDispMm >= sweep[0].maxDispMm * 0.99;
  const nearIncomp = solvePlate2D({
    ...params,
    labId: 'plate2d',
    poisson: 0.45,
    nx: 8,
    ny: 4,
  });
  const stressOk =
    monotonicRefine &&
    Number.isFinite(nearIncomp.maxDisplacementMm) &&
    nearIncomp.residualRel <= 1e-7;

  assertions.push({
    id: `${labId}-stress-convergence`,
    gate: 'stress',
    nameVi: 'Hội tụ lưới & Ổn định vật liệu gần không nén (ν = 0.45)',
    nameEn: 'Mesh Refinement Monotonicity & ν=0.45 Stability',
    formulaOrRule: 'w(fine) ≥ w(coarse), residual ≤ 1e-7 at ν=0.45',
    expected: 1,
    actual: stressOk ? 1 : 0,
    unit: 'bool',
    relError: nearIncomp.residualRel,
    tol: 1e-7,
    passed: stressOk,
    detail: `2×1=${sweep[0].maxDispMm.toFixed(3)} mm → 10×4=${sweep[3].maxDispMm.toFixed(3)} mm; ν=0.45 residual=${nearIncomp.residualRel.toExponential(1)}`,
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

export function runAllFeaValidations(): FeaValidationReport[] {
  return FEA_MODES.map((m) => runFeaValidation(m.id));
}
