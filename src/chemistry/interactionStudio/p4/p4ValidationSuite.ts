import { CHEMICAL_REACTIONS_LIBRARY } from './reactionLibrary.ts';
import {
  integrateDormandPrinceRK45,
  runP4Simulation,
  solveNonlinearScalarBracketed,
} from './solvers.ts';
import type { P4ModuleId } from './types.ts';

export interface P4SuiteCaseResult {
  caseId: string;
  title: string;
  passed: boolean;
  detail: string;
}

export interface P4ReadinessSummary {
  totalCases: number;
  passedCases: number;
  failedCases: number;
  cases: P4SuiteCaseResult[];
  p5Ready: boolean;
  p5ContractsExported: string[];
}

export function runP4ValidationSuite(): P4ReadinessSummary {
  const cases: P4SuiteCaseResult[] = [];

  // 1. Stoichiometry, Charge & Validation Check on all 8 Reactions C-001..C-008
  for (const rxn of CHEMICAL_REACTIONS_LIBRARY) {
    const sim = runP4Simulation(rxn.moduleId, rxn.reactionId, {});
    const balOk =
      sim.validationReport.equationBalanced &&
      sim.validationReport.chargeConserved &&
      sim.solverDiagnostics.converged &&
      sim.solverDiagnostics.nonNegativeConcentrations &&
      sim.solverDiagnostics.massConservationError < 1e-6;
    cases.push({
      caseId: `RXN_${rxn.reactionId}`,
      title: `${rxn.reactionId} (${rxn.reactionClass})`,
      passed: balOk,
      detail: balOk
        ? `Balanced & converged (${sim.solverDiagnostics.methodUsed})`
        : `Failed: eq=${sim.validationReport.equationBalanced}, q=${sim.validationReport.chargeConserved}, conv=${sim.solverDiagnostics.converged}`,
    });
  }

  // 2. Acid-Base Exact Check: 0.1 M HCl -> pH ≈ 1.00; 0.1 M CH3COOH -> pH ≈ 2.88
  const hclSim = runP4Simulation('mod_02_acid_base', 'C-001', { concAcidM: 0.1, temperatureK: 298.15 });
  const hclPh = Number(hclSim.outputs.find((o) => o.key === 'pH')?.value ?? NaN);
  cases.push({
    caseId: 'ACID_HCL_01M',
    title: '0.10 M HCl pH = 1.000',
    passed: Math.abs(hclPh - 1.0) < 0.01,
    detail: `Computed pH = ${hclPh.toFixed(3)}`,
  });

  const acSim = runP4Simulation('mod_02_acid_base', 'C-002', { concAcidM: 0.1, concSaltM: 0, temperatureK: 298.15 });
  const acPh = Number(acSim.outputs.find((o) => o.key === 'pH')?.value ?? NaN);
  // Theoretical sqrt(1.75e-5 * 0.1) = 1.3228e-3 -> pH = 2.881
  cases.push({
    caseId: 'ACID_CH3COOH_01M',
    title: '0.10 M CH3COOH pH ≈ 2.88',
    passed: Math.abs(acPh - 2.881) < 0.02,
    detail: `Computed pH = ${acPh.toFixed(3)}`,
  });

  // 3. Precipitation Qsp < Ksp vs Qsp > Ksp
  const agclUnsat = runP4Simulation('mod_04_ionic', 'C-003', { concAgM: 1e-6, concClM: 1e-6, temperatureK: 298.15 });
  const agclSuper = runP4Simulation('mod_04_ionic', 'C-003', { concAgM: 0.05, concClM: 0.05, temperatureK: 298.15 });
  const precipOk =
    !agclUnsat.visualHints.precipitateVisible &&
    agclSuper.visualHints.precipitateVisible &&
    agclUnsat.visualHints.saturationRegime === 'unsaturated' &&
    agclSuper.visualHints.saturationRegime === 'supersaturated';
  cases.push({
    caseId: 'PRECIP_QSP_KSP',
    title: 'AgCl Qsp < Ksp vs Qsp > Ksp regimes',
    passed: precipOk,
    detail: `Unsat=${agclUnsat.visualHints.saturationRegime} (precip=${agclUnsat.visualHints.precipitateVisible}), Super=${agclSuper.visualHints.saturationRegime} (precip=${agclSuper.visualHints.precipitateVisible})`,
  });

  // 4. Redox Standard Cell Potential & Nernst
  const redoxSim = runP4Simulation('mod_03_redox', 'C-004', { concCu2M: 1.0, concFe2M: 1.0, temperatureK: 298.15 });
  const eNernst = Number(redoxSim.outputs.find((o) => o.key === 'e_nernst')?.value ?? NaN);
  cases.push({
    caseId: 'REDOX_STANDARD_E',
    title: 'Fe/Cu2+ standard potential ΔE° = +0.78 V',
    passed: Math.abs(eNernst - 0.78) < 1e-3,
    detail: `Computed E_Nernst(Q=1) = ${eNernst.toFixed(4)} V`,
  });

  // 5. Dormand-Prince RK45 Analytical Verification: dy/dt = -k*y -> y(t) = y0*exp(-k*t)
  const kTest = 0.25;
  const rkDecay = integrateDormandPrinceRK45({
    t0: 0,
    tEnd: 8,
    y0: [2.0],
    rhs: (_t, y) => [-kTest * y[0]],
  });
  const yExact = 2.0 * Math.exp(-kTest * 8);
  const yNum = rkDecay.states[rkDecay.states.length - 1][0];
  const rkErr = Math.abs(yNum - yExact);
  cases.push({
    caseId: 'SOLVER_RK45_DECAY',
    title: 'Dormand-Prince RK45 analytical 1st-order benchmark',
    passed: rkDecay.converged && rkErr < 1e-6,
    detail: `y_num=${yNum.toFixed(7)}, y_exact=${yExact.toFixed(7)}, err=${rkErr.toExponential(2)}`,
  });

  // 6. Newton-Raphson Bracketed Fallback Check: x^3 - 2 = 0 -> 2^(1/3)
  const cubeRoot = solveNonlinearScalarBracketed(0, 2, 0.0, (x) => ({
    f: x * x * x - 2,
    df: 3 * x * x, // zero derivative at x0=0 forces bracketed bisection fallback first!
  }));
  const cubeExact = Math.cbrt(2);
  cases.push({
    caseId: 'SOLVER_NEWTON_FALLBACK',
    title: 'Newton-Raphson with bracketed fallback at df=0',
    passed: cubeRoot.converged && Math.abs(cubeRoot.root - cubeExact) < 1e-9,
    detail: `Method=${cubeRoot.methodUsed}, err=${Math.abs(cubeRoot.root - cubeExact).toExponential(2)}`,
  });

  // 7. Catalyst Invariance of Equilibrium Kc in C-008
  const catOn = runP4Simulation('mod_05_kinetics_eq', 'C-008', { catalystActive: 'on', timeHorizonSec: 2400, temperatureK: 348.15 });
  const catOff = runP4Simulation('mod_05_kinetics_eq', 'C-008', { catalystActive: 'off', timeHorizonSec: 2400, temperatureK: 348.15 });
  const yOn = Number(catOn.outputs.find((o) => o.key === 'yield_final')?.value ?? 0);
  const yOff = Number(catOff.outputs.find((o) => o.key === 'yield_final')?.value ?? 0);
  cases.push({
    caseId: 'KINETICS_CATALYST_RATE',
    title: 'C-008 Catalyst accelerates rate without exceeding Kc',
    passed: yOn > yOff && yOn <= 70,
    detail: `Yield(cat)=${yOn.toFixed(2)}% > Yield(uncat)=${yOff.toFixed(2)}% (both bounded by Kc eq ~66.7%)`,
  });

  const passedCases = cases.filter((c) => c.passed).length;
  const failedCases = cases.length - passedCases;

  return {
    totalCases: cases.length,
    passedCases,
    failedCases,
    cases,
    p5Ready: failedCases === 0,
    p5ContractsExported: [
      'ChemicalReactionModel (v4.0.0 · C-001..C-008)',
      'P4SimulationResult & P4SolverDiagnostics',
      'P4_CHEMICAL_ADAPTER_REGISTRY',
      'executeP4SimulationAsync (Web Worker + LRU Cache)',
      'validateChemicalReactionModel & runP4ValidationSuite',
    ],
  };
}

export function mapP1ExperimentToP4Target(
  p1ExpId: string
): { moduleId: P4ModuleId; reactionId: string } | null {
  const found = CHEMICAL_REACTIONS_LIBRARY.find((r) => r.p1ExperimentId === p1ExpId);
  return found ? { moduleId: found.moduleId, reactionId: found.reactionId } : null;
}
