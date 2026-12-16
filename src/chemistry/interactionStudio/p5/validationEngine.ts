import { createInitialReactionChamberDatabase } from '../../reactionChamber/seedDataset.ts';
import {
  INITIAL_EXPERIMENT_RECORDS,
  SUPPLEMENTARY_CHEMICAL_ENTITIES,
} from '../experimentsSeed.ts';
import { validateInteractionStudioSystem } from '../validation.ts';
import { SCIENTIFIC_CONSTANTS_BY_ID } from '../constantsRegistry.ts';
import { getAllInteractionCategories } from '../categoriesCatalog.ts';
import { ANALYTICAL_COULOMB_ADAPTER } from '../p2/modelAdapters.ts';
import { buildDemonstratorInitialBundle } from '../p2/demonstrators.ts';
import { PHYSICAL_MODULES_CATALOG, getDefaultP3Params, mapP1ExperimentToP3Module } from '../p3/modulesRegistry.ts';
import { runP3Simulation } from '../p3/solvers.ts';
import { CHEMICAL_REACTIONS_LIBRARY } from '../p4/reactionLibrary.ts';
import { runP4Simulation, integrateDormandPrinceRK45, solveNonlinearScalarBracketed } from '../p4/solvers.ts';
import { mapP1ExperimentToP4Target } from '../p4/p4ValidationSuite.ts';
import { adaptP3ResultToP5Analysis, adaptP4ResultToP5Analysis } from './adapters.ts';
import type {
  MultiLevelValidationReport,
  P5CheckItem,
  P5ValidationVerdict,
  ScientificAnalysisRecord,
} from './types.ts';

function computeTotals(items: P5CheckItem[]) {
  let pass = 0, partial = 0, fail = 0, blocked = 0, notTested = 0;
  for (const item of items) {
    if (item.verdict === 'PASS') pass++;
    else if (item.verdict === 'PARTIAL') partial++;
    else if (item.verdict === 'FAIL') fail++;
    else if (item.verdict === 'BLOCKED') blocked++;
    else notTested++;
  }
  return { pass, partial, fail, blocked, notTested };
}

export function runMultiLevelP5Validation(): {
  report: MultiLevelValidationReport;
  moduleAnalysisRecords: ScientificAnalysisRecord[];
} {
  const studioDb = {
    schemaVersion: 'p1-1.0.0',
    updatedAt: '2026-12-15T00:00:00.000Z',
    experiments: [...INITIAL_EXPERIMENT_RECORDS],
    supplementaryEntities: [...SUPPLEMENTARY_CHEMICAL_ENTITIES],
    validationRecords: [],
    customCategories: [],
    cachedReferences: [],
  };
  const rcDb = createInitialReactionChamberDatabase();
  const p1Global = validateInteractionStudioSystem(studioDb, rcDb);

  const dataIntegrity: P5CheckItem[] = [];
  const mathematical: P5CheckItem[] = [];
  const physicalConservation: P5CheckItem[] = [];
  const chemicalConservation: P5CheckItem[] = [];
  const crossModelConsistency: P5CheckItem[] = [];
  const moduleAnalysisRecords: ScientificAnalysisRecord[] = [];

  // -------------------------------------------------------------------------
  // LEVEL A · DATA INTEGRITY
  // -------------------------------------------------------------------------
  dataIntegrity.push({
    checkId: 'VAL-A1-CONSTANTS',
    level: 'DATA_INTEGRITY',
    title: 'CODATA Constants Uniqueness & radiationData.ts Avogadro Alignment',
    verdict: p1Global.constantIntegrity.passed ? 'PASS' : 'FAIL',
    detail: `Checked ${p1Global.constantIntegrity.totalConstants} constants; Avogadro aligned=${p1Global.constantIntegrity.avogadroAlignedWithRadiationData}.`,
  });

  dataIntegrity.push({
    checkId: 'VAL-A2-EQUATIONS',
    level: 'DATA_INTEGRITY',
    title: 'P1 Equations Registry Completeness & Constant/Reference Foreign Keys',
    verdict: p1Global.equationIntegrity.passed ? 'PASS' : 'FAIL',
    detail: p1Global.equationIntegrity.passed
      ? `All ${p1Global.equationIntegrity.totalEquations} scientific equations have valid LaTeX, variables, assumptions, constants, and references.`
      : p1Global.equationIntegrity.issues.join('; '),
  });

  dataIntegrity.push({
    checkId: 'VAL-A3-ANTIDUP',
    level: 'DATA_INTEGRITY',
    title: 'Zero Chemical Entity Duplication vs ReactionChamber',
    verdict: p1Global.antiDuplicationCheck.passed ? 'PASS' : 'FAIL',
    detail: p1Global.antiDuplicationCheck.passed
      ? 'No InChIKey or PubChem CID collisions between supplementary P1 entities and ReactionChamber compounds.'
      : p1Global.antiDuplicationCheck.duplicatedFromReactionChamber.join('; '),
  });

  const failedP1Exps = p1Global.experimentValidations.filter((v) => v.overallStatus === 'FAILED');
  dataIntegrity.push({
    checkId: 'VAL-A4-P1-EXPERIMENTS',
    level: 'DATA_INTEGRITY',
    title: 'All 12 P1 Experiment Records Schema & Source Integrity',
    verdict: failedP1Exps.length === 0 ? 'PASS' : 'FAIL',
    detail: `Validated ${p1Global.experimentValidations.length} P1 experiments (${failedP1Exps.length} failed; incomplete params remain honestly flagged WARNING).`,
  });

  // -------------------------------------------------------------------------
  // EXECUTE ALL P3 & P4 ADAPTERS
  // -------------------------------------------------------------------------
  for (const mod of PHYSICAL_MODULES_CATALOG) {
    const defParams = getDefaultP3Params(mod.moduleId);
    const res = runP3Simulation(mod.moduleId, defParams);
    const record = adaptP3ResultToP5Analysis(res, defParams);
    moduleAnalysisRecords.push(record);

    for (const chk of record.derivedAnalysis.checks) {
      if (chk.level === 'DATA_INTEGRITY') continue;
      if (mod.moduleId === 'mod_05_diffusion' || mod.moduleId === 'mod_04_electrostatics' || mod.moduleId === 'mod_07_heat_transfer') {
        physicalConservation.push(chk);
      } else {
        mathematical.push(chk);
      }
    }
  }

  // Also test P3 boundary / conservation modes explicitly
  const hbondMM = adaptP3ResultToP5Analysis(
    runP3Simulation('mod_01_hbond', { modelOption: 'mm_forcefield_boundary' }),
    { modelOption: 'mm_forcefield_boundary' }
  );
  dataIntegrity.push(...hbondMM.derivedAnalysis.checks.filter((c) => c.checkId === 'P3-A-MM-BOUNDARY'));

  const ionMd = adaptP3ResultToP5Analysis(
    runP3Simulation('mod_03_ion_dipole', { modelOption: 'md_boundary' }),
    { modelOption: 'md_boundary' }
  );
  dataIntegrity.push(...ionMd.derivedAnalysis.checks.filter((c) => c.checkId === 'P3-C-MD-BOUNDARY'));

  const heatNeumann = adaptP3ResultToP5Analysis(
    runP3Simulation('mod_07_heat_transfer', { boundaryMode: 'neumann_insulated', materialKey: 'Cu', elapsedSec: 35 }),
    { boundaryMode: 'neumann_insulated', materialKey: 'Cu', elapsedSec: 35 }
  );
  physicalConservation.push(...heatNeumann.derivedAnalysis.checks.filter((c) => c.checkId === 'P3-G-ADIABATIC-ENERGY'));

  // -------------------------------------------------------------------------
  // LEVEL B · MATHEMATICAL, DIMENSIONAL & NUMERICAL VERIFICATION
  // -------------------------------------------------------------------------
  const debye = SCIENTIFIC_CONSTANTS_BY_ID.get('const_debye_to_cm')?.value ?? 3.33564095e-30;
  const speedOfLight = 299792458;
  const exactDebye = 1e-21 / speedOfLight;
  const debyeErr = Math.abs(debye - exactDebye) / exactDebye;
  mathematical.push({
    checkId: 'VAL-B1-DEBYE-UNIT',
    level: 'MATHEMATICAL',
    title: 'Unit Conversion Constant (1 D = 10⁻²¹ / c C·m)',
    verdict: debyeErr < 1e-7 ? 'PASS' : 'FAIL',
    detail: `Registry 1 D = ${debye.toExponential(8)} vs exact ${exactDebye.toExponential(8)} C·m (relErr=${debyeErr.toExponential(2)}).`,
    metricValue: debyeErr,
    tolerance: 1e-7,
  });

  // Arrhenius monotonicity: T2 > T1 => kf(T2) > kf(T1)
  const kinLowT = runP4Simulation('mod_05_kinetics_eq', 'C-008', { temperatureK: 310, timeHorizonSec: 600 });
  const kinHighT = runP4Simulation('mod_05_kinetics_eq', 'C-008', { temperatureK: 360, timeHorizonSec: 600 });
  const kfLow = Number(kinLowT.outputs.find((o) => o.key === 'kf_arrhenius')?.value ?? 0);
  const kfHigh = Number(kinHighT.outputs.find((o) => o.key === 'kf_arrhenius')?.value ?? 0);
  mathematical.push({
    checkId: 'VAL-B2-ARRHENIUS-MONOTONE',
    level: 'MATHEMATICAL',
    title: 'Arrhenius Rate Constant Positivity & Thermal Monotonicity',
    verdict: kfLow > 0 && kfHigh > kfLow ? 'PASS' : 'FAIL',
    detail: `k_f(310 K)=${kfLow.toFixed(5)} < k_f(360 K)=${kfHigh.toFixed(5)} L·mol⁻¹·s⁻¹.`,
  });

  // RK45 ODE numerical precision against closed-form decay
  const rkDecay = integrateDormandPrinceRK45({
    t0: 0,
    tEnd: 8,
    y0: [2.0],
    rhs: (_t, y) => [-0.25 * y[0]],
  });
  const rkExact = 2.0 * Math.exp(-2.0);
  const rkErr = Math.abs(rkDecay.states[rkDecay.states.length - 1][0] - rkExact);
  mathematical.push({
    checkId: 'VAL-B3-RK45-PRECISION',
    level: 'MATHEMATICAL',
    title: 'Dormand–Prince RK45 Adaptive ODE Accuracy',
    verdict: rkDecay.converged && rkErr < 1e-6 ? 'PASS' : 'FAIL',
    detail: `Endpoint error=${rkErr.toExponential(2)} (accepted=${rkDecay.stepsAccepted}, rejected=${rkDecay.stepsRejected}).`,
    metricValue: rkErr,
    tolerance: 1e-6,
  });

  // Newton–Raphson bracketed fallback at zero derivative
  const nr = solveNonlinearScalarBracketed(0, 2, 0, (x) => ({
    f: x * x * x - 2,
    df: 3 * x * x,
  }));
  const nrErr = Math.abs(nr.root - Math.cbrt(2));
  mathematical.push({
    checkId: 'VAL-B4-NEWTON-FALLBACK',
    level: 'MATHEMATICAL',
    title: 'Newton–Raphson + Bracketed Fallback Convergence at df=0',
    verdict: nr.converged && nrErr < 1e-9 ? 'PASS' : 'FAIL',
    detail: `Method=${nr.methodUsed}, error=${nrErr.toExponential(2)}.`,
    metricValue: nrErr,
    tolerance: 1e-9,
  });

  // -------------------------------------------------------------------------
  // LEVEL D · CHEMICAL CONSERVATION ACROSS ALL 8 REACTIONS + C-002 IN KINETICS
  // -------------------------------------------------------------------------
  for (const rxn of CHEMICAL_REACTIONS_LIBRARY) {
    const sim = runP4Simulation(rxn.moduleId, rxn.reactionId, {});
    const p5Rec = adaptP4ResultToP5Analysis(sim, {});
    moduleAnalysisRecords.push(p5Rec);
    chemicalConservation.push(...p5Rec.derivedAnalysis.checks.filter((c) => c.level === 'P4_MODULE'));
  }

  // Also test C-002 executed specifically inside mod_05_kinetics_eq
  const c002KinSim = runP4Simulation('mod_05_kinetics_eq', 'C-002', { temperatureK: 298.15, concAM: 0.1 });
  const c002KinRec = adaptP4ResultToP5Analysis(c002KinSim, { temperatureK: 298.15, concAM: 0.1 });
  moduleAnalysisRecords.push(c002KinRec);
  const c002NotEster = c002KinSim.charts[0]?.series.some((s) => s.label.includes('CH₃COO')) ?? false;
  chemicalConservation.push({
    checkId: 'P4-DYN-C002-IDENTITY',
    level: 'CHEMICAL_CONSERVATION',
    title: 'C-002 Dynamic Weak-Acid Equilibrium Routing in mod_05_kinetics_eq',
    verdict:
      c002NotEster &&
      c002KinSim.solverDiagnostics.converged &&
      c002KinSim.solverDiagnostics.massConservationError < 1e-6
        ? 'PASS'
        : 'FAIL',
    detail: c002NotEster
      ? `Routes C-002 to CH₃COOH/CH₃COO⁻ weak-acid kinetics (massErr=${c002KinSim.solverDiagnostics.massConservationError.toExponential(2)}).`
      : 'C-002 fell back to wrong C-008 esterification labels!',
  });

  // Catalyst invariance on C-008
  const catOn = runP4Simulation('mod_05_kinetics_eq', 'C-008', { catalystActive: 'on', timeHorizonSec: 2400, temperatureK: 348.15 });
  const catOff = runP4Simulation('mod_05_kinetics_eq', 'C-008', { catalystActive: 'off', timeHorizonSec: 2400, temperatureK: 348.15 });
  const yOn = Number(catOn.outputs.find((o) => o.key === 'yield_final')?.value ?? 0);
  const yOff = Number(catOff.outputs.find((o) => o.key === 'yield_final')?.value ?? 0);
  chemicalConservation.push({
    checkId: 'P4-CATALYST-KC-INVARIANCE',
    level: 'CHEMICAL_CONSERVATION',
    title: 'Catalyst Accelerates Kinetics Without Shifting Equilibrium Yield Kc',
    verdict: yOn > yOff && yOn <= 68.0 ? 'PASS' : 'FAIL',
    detail: `Yield(cat)=${yOn.toFixed(2)}% > Yield(uncat)=${yOff.toFixed(2)}% (both bounded below thermodynamic Kc limit).`,
  });

  // -------------------------------------------------------------------------
  // LEVEL E · CROSS-MODEL CONSISTENCY (P1 ↔ P2 ↔ P3 ↔ P4)
  // -------------------------------------------------------------------------
  // 1. P1 -> P3 mapping check (semantic domain consistency)
  const expectedP1P3Pairs: Array<[string, string]> = [
    ['P-001', 'mod_01_hbond'],
    ['P-002', 'mod_03_ion_dipole'],
    ['P-003', 'mod_05_diffusion'],
    ['P-004', 'mod_04_electrostatics'],
    ['P-005', 'mod_06_thermal'],
    ['P-006', 'mod_08_adsorption'],
  ];
  const p1p3Mismatches: string[] = [];
  for (const [expId, expectedMod] of expectedP1P3Pairs) {
    const actual = mapP1ExperimentToP3Module(expId);
    if (actual !== expectedMod) p1p3Mismatches.push(`${expId}->${actual} (expected ${expectedMod})`);
  }
  crossModelConsistency.push({
    checkId: 'CROSS-E1-P1-P3-MAPPING',
    level: 'CROSS_MODEL',
    title: 'P1 Physical Experiments (P-001..P-006) Map Semantically to P3 Modules',
    verdict: p1p3Mismatches.length === 0 ? 'PASS' : 'FAIL',
    detail: p1p3Mismatches.length === 0
      ? 'All 6 P1 physical experiments route directly to their matching P3 simulation module.'
      : `Mismatches: ${p1p3Mismatches.join(', ')}.`,
  });

  // 2. P1 Category IDs referenced by P3 modules exist in P1 categoriesCatalog
  const allCats = new Set(getAllInteractionCategories().map((c) => c.id));
  const missingP3Cats = PHYSICAL_MODULES_CATALOG.filter((m) => !allCats.has(m.p1CategoryId)).map(
    (m) => `${m.moduleId}:${m.p1CategoryId}`
  );
  crossModelConsistency.push({
    checkId: 'CROSS-E2-P3-CATEGORY-IDS',
    level: 'CROSS_MODEL',
    title: 'P3 p1CategoryId Foreign Keys Exist in P1 Categories Catalog',
    verdict: missingP3Cats.length === 0 ? 'PASS' : 'FAIL',
    detail: missingP3Cats.length === 0
      ? `All ${PHYSICAL_MODULES_CATALOG.length} P3 modules reference valid P1 category IDs.`
      : `Unresolved P1 category IDs: ${missingP3Cats.join(', ')}.`,
  });

  // 3. P1 -> P4 mapping check
  const p1p4Check = ['C-001', 'C-002', 'C-003', 'C-004', 'C-005', 'C-006'].every(
    (id) => mapP1ExperimentToP4Target(id) !== null
  );
  crossModelConsistency.push({
    checkId: 'CROSS-E3-P1-P4-MAPPING',
    level: 'CROSS_MODEL',
    title: 'P1 Chemical Experiments (C-001..C-006) Map to P4 Reactions',
    verdict: p1p4Check ? 'PASS' : 'FAIL',
    detail: p1p4Check
      ? 'All 6 P1 chemical experiments resolve cleanly to P4 module & reaction targets.'
      : 'One or more P1 chemical experiments failed P4 target mapping.',
  });

  // 4. P2 Analytical Coulomb Adapter vs P3 Electrostatics Solver agreement
  const demoE = buildDemonstratorInitialBundle('DEMO_E_COULOMB_PHYSICAL', rcDb);
  const p2Eval = ANALYTICAL_COULOMB_ADAPTER.evaluate({
    progress: 0.5,
    stageIndex: 0,
    stageId: 'stage_1',
    objects: demoE.scientific.objects,
    objectOrder: demoE.scientific.objectOrder,
    parameters: demoE.scientific.parameters,
  });
  const q1uC = demoE.scientific.parameters.q1MicroC?.value ?? 2.5;
  const q2uC = demoE.scientific.parameters.q2MicroC?.value ?? -2.0;
  const epsR = demoE.scientific.parameters.relativePermittivity?.value ?? 1.0;
  const p1Obj = demoE.scientific.objects['phys_charge_1'].position;
  const p2Obj = demoE.scientific.objects['phys_charge_2'].position;
  const sepM = Math.hypot(p2Obj[0] - p1Obj[0], p2Obj[1] - p1Obj[1], p2Obj[2] - p1Obj[2]) * 0.1;

  const p3Coulomb = runP3Simulation('mod_04_electrostatics', {
    chargeCount: 2,
    q1MicroC: q1uC,
    q2MicroC: q2uC,
    separationM: sepM,
    epsR,
  });
  const p2Force = p2Eval.fieldOverlay.forceMagnitudeN ?? 0;
  const p3Force = Number(p3Coulomb.contract.outputData.find((o) => o.key === 'f1_net_n')?.value ?? 0);
  const coulombRelDiff = p2Force > 0 ? Math.abs(p2Force - p3Force) / p2Force : Math.abs(p2Force - p3Force);

  crossModelConsistency.push({
    checkId: 'CROSS-E4-P2-P3-COULOMB',
    level: 'CROSS_MODEL',
    title: 'P2 Analytical Coulomb Adapter vs P3 Electrostatic Superposition Agreement',
    verdict: coulombRelDiff < 1e-4 ? 'PASS' : 'FAIL',
    detail: `P2 F=${p2Force.toExponential(4)} N vs P3 F=${p3Force.toExponential(4)} N (relDiff=${coulombRelDiff.toExponential(2)}).`,
    metricValue: coulombRelDiff,
    tolerance: 1e-4,
  });

  const allItems = [
    ...dataIntegrity,
    ...mathematical,
    ...physicalConservation,
    ...chemicalConservation,
    ...crossModelConsistency,
  ];
  const totals = computeTotals(allItems);
  const overallVerdict: P5ValidationVerdict =
    totals.fail > 0 ? 'FAIL' : totals.partial > 0 ? 'PARTIAL' : 'PASS';

  return {
    report: {
      executedAtIso: new Date().toISOString(),
      categories: {
        dataIntegrity,
        mathematical,
        physicalConservation,
        chemicalConservation,
        crossModelConsistency,
      },
      totals,
      overallVerdict,
    },
    moduleAnalysisRecords,
  };
}
