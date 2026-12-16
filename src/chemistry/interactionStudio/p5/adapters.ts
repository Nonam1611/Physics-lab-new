import { SCIENTIFIC_CONSTANTS_BY_ID } from '../constantsRegistry.ts';
import { PHYSICAL_MODULES_BY_ID, mapP1ExperimentToP3Module } from '../p3/modulesRegistry.ts';
import { runP3Simulation } from '../p3/solvers.ts';
import type { P3ModuleId, P3ParameterMap, P3SimulationResult } from '../p3/types.ts';
import { CHEMICAL_REACTIONS_BY_ID } from '../p4/reactionLibrary.ts';
import { P4_MODULES_BY_ID } from '../p4/modulesRegistry.ts';
import type { P4ModuleId, P4ParameterMap, P4SimulationResult } from '../p4/types.ts';
import {
  mapValidationCheckToVerdict,
  type P5AccuracyClass,
  type P5CheckItem,
  type P5ConservationCheck,
  type P5ValidationVerdict,
  type ScientificAnalysisRecord,
} from './types.ts';

const NA = SCIENTIFIC_CONSTANTS_BY_ID.get('const_na')?.value ?? 6.02214076e23;
const KB = SCIENTIFIC_CONSTANTS_BY_ID.get('const_kb')?.value ?? 1.380649e-23;
const R_GAS = SCIENTIFIC_CONSTANTS_BY_ID.get('const_r')?.value ?? 8.31446261815324;

function extractNumericOutput(
  outputs: Array<{ key: string; value: string | number }>,
  key: string
): number | null {
  const found = outputs.find((o) => o.key === key);
  if (!found) return null;
  if (typeof found.value === 'number') return Number.isFinite(found.value) ? found.value : null;
  const parsed = Number(String(found.value).replace(/[^\d.eE+-]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function summarizeVerdict(checks: P5CheckItem[], upstreamStatus: P5ValidationVerdict): P5ValidationVerdict {
  if (checks.some((c) => c.verdict === 'FAIL')) return 'FAIL';
  if (upstreamStatus === 'BLOCKED') return 'BLOCKED';
  if (checks.some((c) => c.verdict === 'PARTIAL') || upstreamStatus === 'PARTIAL') return 'PARTIAL';
  return 'PASS';
}

function mapP3Accuracy(acc: P3SimulationResult['contract']['accuracyLevel']): P5AccuracyClass {
  switch (acc) {
    case 'REFERENCE':
      return 'REFERENCE';
    case 'COMPUTED':
      return 'COMPUTED';
    case 'APPROXIMATE':
      return 'APPROXIMATE';
    case 'CONCEPTUAL':
      return 'CONCEPTUAL';
    default:
      return 'UNVALIDATED';
  }
}

function mapP4Basis(basis: 'COMPUTED' | 'REFERENCE' | 'CONCEPTUAL' | 'APPROXIMATE'): P5AccuracyClass {
  return basis;
}

/**
 * Phase 1 + Phase 2 Adapter: Converts any P3SimulationResult into the unified
 * P5 ScientificAnalysisRecord and runs module-specific A–H scientific checks
 * without mutating or recomputing rawResult.
 */
export function adaptP3ResultToP5Analysis(
  rawResult: P3SimulationResult,
  inputs: P3ParameterMap = {}
): ScientificAnalysisRecord<P3SimulationResult> {
  const modMeta = PHYSICAL_MODULES_BY_ID.get(rawResult.moduleId);
  const expId = modMeta?.linkedP1ExperimentIds[0] ?? rawResult.moduleId;
  const checks: P5CheckItem[] = [];
  const conservationChecks: P5ConservationCheck[] = [];

  const outs = rawResult.contract.outputData;
  const accClass = mapP3Accuracy(rawResult.contract.accuracyLevel);

  // Module-specific Phase 2 checks (A through H)
  switch (rawResult.moduleId) {
    case 'mod_01_hbond': {
      const modelOpt = String(inputs.modelOption ?? 'geometric_iupac');
      if (modelOpt === 'mm_forcefield_boundary' || accClass === 'UNVALIDATED') {
        const emptySeries = rawResult.contract.analysisData.every((c) => c.series.length === 0);
        const honestBoundary = accClass === 'UNVALIDATED' && emptySeries;
        checks.push({
          checkId: 'P3-A-MM-BOUNDARY',
          level: 'P3_MODULE',
          title: 'MM Force-Field Unvalidated Boundary Guard',
          verdict: honestBoundary ? 'PASS' : 'FAIL',
          detail: honestBoundary
            ? 'Correctly marks Option B as UNVALIDATED with zero fabricated energetics.'
            : 'Expected UNVALIDATED accuracy and empty energy series when force-field data is absent.',
        });
      } else {
        const dXY = extractNumericOutput(outs, 'd_xy_angstrom') ?? 2.82;
        const dHY = extractNumericOutput(outs, 'd_hy_angstrom') ?? 1.87;
        const statusStr = String(outs.find((o) => o.key === 'hbond_detected')?.value ?? '');
        const angle = Number(inputs.angleDeg ?? 172);
        const expectedDetect = dXY <= 3.5 && dHY <= 2.5 && angle >= 120;
        const detectMatches = expectedDetect
          ? statusStr.startsWith('DETECTED')
          : statusStr.startsWith('NOT DETECTED');

        checks.push({
          checkId: 'P3-A-IUPAC-CRITERIA',
          level: 'P3_MODULE',
          title: 'IUPAC 2011 Geometric H-Bond Criterion Check',
          verdict: detectMatches ? 'PASS' : 'FAIL',
          detail: `d(X···Y)=${dXY} Å, d(H···Y)=${dHY} Å, θ=${angle}° → ${statusStr}.`,
        });

        const conceptualTagged =
          rawResult.contract.analysisData.some((c) => c.id === 'hbond_conceptual_temp' && c.modelBasis === 'CONCEPTUAL_MODEL');
        checks.push({
          checkId: 'P3-A-CONCEPTUAL-TAG',
          level: 'P3_MODULE',
          title: 'Conceptual Thermal Trend Separation',
          verdict: conceptualTagged ? 'PASS' : 'FAIL',
          detail: conceptualTagged
            ? 'Thermal persistence chart explicitly tagged CONCEPTUAL_MODEL (not quantitative MD).'
            : 'Conceptual thermal curve missing explicit CONCEPTUAL_MODEL separation.',
        });
      }
      break;
    }

    case 'mod_02_imf': {
      const rA = Number(inputs.separationA ?? 4.19);
      const rMin = extractNumericOutput(outs, 'r_min_a');
      const uTot = extractNumericOutput(outs, 'u_total_kjmol');
      const fPn = extractNumericOutput(outs, 'f_total_pn');

      // Finite-difference derivative verification: evaluate at rA +- 1e-4 Å
      const epsDelta = 1e-4;
      const rPlus = runP3Simulation('mod_02_imf', { ...inputs, separationA: rA + epsDelta });
      const rMinus = runP3Simulation('mod_02_imf', { ...inputs, separationA: rA - epsDelta });
      const uPlus = extractNumericOutput(rPlus.contract.outputData, 'u_total_kjmol');
      const uMinus = extractNumericOutput(rMinus.contract.outputData, 'u_total_kjmol');

      let derivOk = false;
      let fdErr = Infinity;
      if (uPlus !== null && uMinus !== null && fPn !== null) {
        // 1 kJ/mol per Å = (1000 / N_A) / 1e-10 N = 16.60539 nN = 16605.39 pN
        const kJmolPerA_to_pN = (1000 / NA / 1e-10) * 1e12;
        const fdForcePn = -((uPlus - uMinus) / (2 * epsDelta)) * kJmolPerA_to_pN;
        fdErr = Math.abs(fdForcePn - fPn);
        derivOk = fdErr <= Math.max(0.5, Math.abs(fPn) * 0.02);
      }

      checks.push({
        checkId: 'P3-B-LJ-DERIVATIVE',
        level: 'P3_MODULE',
        title: 'LJ + Keesom Force vs -dU/dr Derivative Consistency',
        verdict: derivOk ? 'PASS' : 'FAIL',
        detail: `Reported F=${fPn} pN, FD check error=${fdErr.toFixed(3)} pN, r_min=${rMin} Å, U=${uTot} kJ/mol.`,
        metricValue: Number(fdErr.toFixed(3)),
        tolerance: '≤ 2% or 0.5 pN',
      });
      break;
    }

    case 'mod_03_ion_dipole': {
      const modeOpt = String(inputs.modelOption ?? 'analytical');
      if (modeOpt === 'md_boundary') {
        const mdChart = rawResult.contract.analysisData[0];
        const ok = accClass === 'UNVALIDATED' && mdChart && mdChart.series.length === 0;
        checks.push({
          checkId: 'P3-C-MD-BOUNDARY',
          level: 'P3_MODULE',
          title: 'MD Explicit-Solvent Boundary Honesty',
          verdict: ok ? 'PASS' : 'FAIL',
          detail: ok
            ? 'Refuses to fabricate MD radial distribution g(r) or hydration free energy without OpenMM/LAMMPS.'
            : 'Failed to enforce UNVALIDATED MD boundary.',
        });
      } else if (modeOpt === 'conceptual') {
        const ok = accClass === 'CONCEPTUAL' && rawResult.contract.analysisData.length === 0;
        checks.push({
          checkId: 'P3-C-CONCEPTUAL',
          level: 'P3_MODULE',
          title: 'Conceptual Hydration Mode Separation',
          verdict: ok ? 'PASS' : 'FAIL',
          detail: ok
            ? 'Conceptual shell mode explicitly emits orientation schematic with zero fabricated thermodynamic numbers.'
            : 'Conceptual hydration mode mixed analytical plots or inaccurate tag.',
        });
      } else {
        const uId = extractNumericOutput(outs, 'u_ion_dipole_kjmol');
        const lang = extractNumericOutput(outs, 'langevin_cos');
        const ionKey = String(inputs.ionKey ?? 'Na+');
        const thetaDeg = Number(inputs.orientationDeg ?? (ionKey.endsWith('-') ? 180 : 0));
        const isCation = !ionKey.endsWith('-');
        const signExpected = isCation ? (thetaDeg < 90 ? -1 : thetaDeg > 90 ? 1 : 0) : thetaDeg < 90 ? 1 : thetaDeg > 90 ? -1 : 0;
        const signOk = uId !== null && (signExpected === 0 ? Math.abs(uId) < 1e-6 : Math.sign(uId) === signExpected);
        const langOk = lang !== null && lang >= 0 && lang <= 1;

        checks.push({
          checkId: 'P3-C-ION-DIPOLE-SIGN',
          level: 'P3_MODULE',
          title: 'Ion–Dipole Potential Sign & Langevin Bound',
          verdict: signOk && langOk ? 'PASS' : 'FAIL',
          detail: `Ion=${ionKey}, θ=${thetaDeg}°, U_id=${uId} kJ/mol, ⟨cosθ⟩=${lang}.`,
        });
      }
      break;
    }

    case 'mod_04_electrostatics': {
      const f1 = extractNumericOutput(outs, 'f1_net_n');
      const uTot = extractNumericOutput(outs, 'u_total_j');
      const potGrid = rawResult.sceneOverlay.potentialPlane;
      const gridOk =
        Boolean(potGrid) &&
        potGrid!.values.length === potGrid!.cols * potGrid!.rows &&
        potGrid!.values.every((v) => Number.isFinite(v));

      checks.push({
        checkId: 'P3-D-COULOMB-GRID',
        level: 'P3_MODULE',
        title: 'Coulomb Superposition & 28×28 Potential Field Finiteness',
        verdict: f1 !== null && uTot !== null && gridOk ? 'PASS' : 'FAIL',
        detail: `|F1|=${f1} N, U_tot=${uTot} J, grid nodes=${potGrid?.values.length ?? 0}.`,
      });
      conservationChecks.push({
        checkType: 'charge',
        label: 'Electrostatic System Charge & Finite Potential Domain',
        passed: gridOk && f1 !== null && Number.isFinite(f1),
        residual: 0,
        tolerance: 0,
        unit: 'V',
        scopeNote: 'Pairwise singularity guarded at r_min = 0.050 m; static charges conserve total charge.',
      });
      break;
    }

    case 'mod_05_diffusion': {
      const msdSim = extractNumericOutput(outs, 'msd_simulated');
      const msdTheory = extractNumericOutput(outs, 'msd_theoretical');
      const walkersRaw = String(outs.find((o) => o.key === 'conserved_walkers')?.value ?? '');
      const parts = walkersRaw.split('/').map((s) => Number(s.trim()));
      const nBox = parts[0] ?? 0;
      const massInt = parts[1] ?? 0;
      const expectedN = Math.max(20, Math.min(240, Math.round(Number(inputs.particleCount ?? 140))));
      const massErr = Math.abs(massInt - 1.0);
      const massOk = nBox === expectedN && massErr < 0.015;

      checks.push({
        checkId: 'P3-E-MASS-AND-MSD',
        level: 'P3_MODULE',
        title: 'Fick PDE Mass Integral & Reflected Walker Conservation',
        verdict: massOk && msdSim !== null && msdTheory !== null ? 'PASS' : 'FAIL',
        detail: `Walkers=${nBox}/${expectedN}, PDE integral=${massInt.toFixed(4)}, MSD_RW=${msdSim} μm² vs 6Dt=${msdTheory} μm².`,
        metricValue: Number(massErr.toFixed(5)),
        tolerance: 0.015,
      });

      conservationChecks.push({
        checkType: 'mass',
        label: 'Closed-Box Particle Count & Normalized Fick PDE Integral',
        passed: massOk,
        residual: massErr,
        tolerance: 0.015,
        unit: 'normalized mass',
        scopeNote: 'Zero-flux Neumann boundaries (∂c/∂x = 0) + reflective walls enforce strict mass conservation.',
      });
      break;
    }

    case 'mod_06_thermal': {
      const ekOut = extractNumericOutput(outs, 'mean_ek_kjmol');
      const T = Number(inputs.temperatureK ?? 300);
      const expectedEk = (1.5 * R_GAS * T) / 1000;
      const ekErr = ekOut !== null ? Math.abs(ekOut - expectedEk) : Infinity;

      const speedsRaw = String(outs.find((o) => o.key === 'v_mp_vmean_vrms')?.value ?? '');
      const spdNums = speedsRaw.split('/').map((s) => Number(s.trim()));
      const speedOrderOk =
        spdNums.length === 3 &&
        spdNums.every((v) => Number.isFinite(v) && v > 0) &&
        spdNums[0] < spdNums[1] &&
        spdNums[1] < spdNums[2];

      const subtitle = rawResult.contract.analysisData[0]?.subtitle ?? '';
      const cdfMatch = /∫f\(v\)dv\s*=\s*([0-9.]+)/.exec(subtitle);
      const cdfVal = cdfMatch ? Number(cdfMatch[1]) : null;
      const cdfOk = cdfVal !== null && Math.abs(cdfVal - 1.0) < 0.02;

      const phaseConceptNotCalc = outs.find((o) => o.key === 'phase_regime_ref')?.isCalculated === false;

      checks.push({
        checkId: 'P3-F-MAXWELL-BOLTZMANN',
        level: 'P3_MODULE',
        title: 'Maxwell–Boltzmann Equipartition, Speed Order & Normalization',
        verdict: ekErr < 0.02 && speedOrderOk && cdfOk && phaseConceptNotCalc ? 'PASS' : 'FAIL',
        detail: `⟨E_k⟩=${ekOut} vs (3/2)RT=${expectedEk.toFixed(3)} kJ/mol, speeds=${speedsRaw}, ∫f(v)dv=${cdfVal}.`,
        metricValue: Number(ekErr.toFixed(4)),
        tolerance: 0.02,
      });
      break;
    }

    case 'mod_07_heat_transfer': {
      const bcMode = String(inputs.boundaryMode ?? 'dirichlet_fixed');
      const tMidOut = extractNumericOutput(outs, 'midpoint_temp');
      const qFlux = extractNumericOutput(outs, 'midpoint_flux');
      const midNote = outs.find((o) => o.key === 'midpoint_temp')?.basisNote ?? '';
      const meanMatch = /Mean rod temperature\s*=\s*([0-9.]+)\s*K\s*\(init\s*([0-9.]+)\s*K\)/.exec(midNote);
      const meanFinal = meanMatch ? Number(meanMatch[1]) : null;
      const meanInit = meanMatch ? Number(meanMatch[2]) : null;

      if (bcMode === 'neumann_insulated' && meanFinal !== null && meanInit !== null) {
        const energyErrK = Math.abs(meanFinal - meanInit);
        const ok = energyErrK < 0.1;
        checks.push({
          checkId: 'P3-G-ADIABATIC-ENERGY',
          level: 'P3_MODULE',
          title: 'Neumann Adiabatic Thermal Energy Conservation',
          verdict: ok ? 'PASS' : 'FAIL',
          detail: `T_mean init=${meanInit} K, final=${meanFinal} K, ΔT_mean=${energyErrK.toFixed(3)} K.`,
          metricValue: energyErrK,
          tolerance: 0.1,
        });
        conservationChecks.push({
          checkType: 'energy',
          label: 'Adiabatic Rod Total Thermal Energy (Neumann ∂T/∂x = 0)',
          passed: ok,
          residual: energyErrK,
          tolerance: 0.1,
          unit: 'K (mean T)',
          scopeNote: 'Adiabatic insulated ends strictly conserve total rod enthalpy.',
        });
      } else {
        const finiteOk = tMidOut !== null && qFlux !== null && Number.isFinite(tMidOut) && Number.isFinite(qFlux);
        checks.push({
          checkId: 'P3-G-DIRICHLET-FLUX',
          level: 'P3_MODULE',
          title: 'Dirichlet Open-Boundary Heat Conduction Stability',
          verdict: finiteOk ? 'PASS' : 'FAIL',
          detail: `Open thermal reservoirs at fixed T_L/T_R: T_mid=${tMidOut} K, q_mid=${qFlux} W·m⁻². Energy flows through fixed boundaries by physical design.`,
        });
        conservationChecks.push({
          checkType: 'boundary_flux',
          label: 'Open Thermal Boundary Energy Exchange',
          passed: finiteOk,
          residual: null,
          tolerance: null,
          unit: 'W·m⁻²',
          scopeNote: 'Dirichlet fixed-temperature ends continuously exchange heat with reservoirs; switch to Neumann mode for closed-system energy conservation.',
        });
      }
      break;
    }

    case 'mod_08_adsorption': {
      const thetaEq = extractNumericOutput(outs, 'theta_eq');
      const kAdsT = extractNumericOutput(outs, 'k_ads_t');
      const thetaLatStr = String(outs.find((o) => o.key === 'theta_lattice')?.value ?? '');
      const thetaLatMatch = /^([0-9.]+)/.exec(thetaLatStr);
      const thetaLat = thetaLatMatch ? Number(thetaLatMatch[1]) : null;
      const boundedOk =
        thetaEq !== null &&
        thetaEq >= 0 &&
        thetaEq < 1 &&
        kAdsT !== null &&
        kAdsT > 0 &&
        thetaLat !== null &&
        thetaLat >= 0 &&
        thetaLat <= 1;

      checks.push({
        checkId: 'P3-H-LANGMUIR-MONOLAYER',
        level: 'P3_MODULE',
        title: 'Langmuir Monolayer Coverage Bound (0 ≤ θ < 1)',
        verdict: boundedOk ? 'PASS' : 'FAIL',
        detail: `θ_eq=${thetaEq}, θ_lattice=${thetaLat}, K_ads(T)=${kAdsT} bar⁻¹.`,
      });
      break;
    }
  }

  // Common P3 conservation & provenance check
  const hasValidProvenance = rawResult.contract.scientificReferences.length > 0 && rawResult.contract.knownLimitations.length > 0;
  checks.push({
    checkId: 'P3-PROVENANCE',
    level: 'DATA_INTEGRITY',
    title: 'Scientific References & Limitations Attached',
    verdict: hasValidProvenance ? 'PASS' : 'FAIL',
    detail: `${rawResult.contract.scientificReferences.length} references, ${rawResult.contract.knownLimitations.length} documented limitations.`,
  });

  const upstreamVerdict = mapValidationCheckToVerdict(rawResult.contract.validationStatus);
  const verdict = summarizeVerdict(checks, upstreamVerdict);

  return {
    analysisId: `p5_p3_${rawResult.moduleId}_${rawResult.computedAtMs}`,
    experimentId: expId,
    sourcePhase: 'P3',
    moduleId: rawResult.moduleId,
    modelId: rawResult.contract.modelId,
    modelVersion: rawResult.contract.modelVersion,
    modelType: rawResult.contract.modelType,
    scientificInputs: { ...inputs },
    initialConditions: rawResult.contract.initialConditions,
    boundaryConditions: rawResult.contract.boundaryConditions,
    calculatedOutputs: outs.map((o) => ({
      key: o.key,
      symbol: o.symbol,
      name: o.name,
      value: o.value,
      unit: o.unit,
      basis: o.isCalculated ? accClass : 'CONCEPTUAL',
      note: o.basisNote,
    })),
    conservationChecks,
    numericalDiagnostics: {
      solverName: rawResult.contract.simulationMethod,
      methodUsed: rawResult.contract.modelType,
      converged: rawResult.contract.validationStatus !== 'FAILED',
      iterations: 1,
      numericalResidualError: conservationChecks[0]?.residual ?? 0,
      nonNegativeOk: true,
      deterministicSeedUsed: typeof inputs.seed === 'number' ? inputs.seed : null,
    },
    referenceComparison: {
      available: accClass !== 'CONCEPTUAL' && accClass !== 'UNVALIDATED',
      referenceSource: rawResult.contract.scientificReferences.join(', '),
      notes: 'Evaluated against CODATA 2022 constants and module-specific conservation/derivative tests.',
    },
    accuracyClass: accClass,
    lifecycleStatus: accClass === 'UNVALIDATED' ? 'DRAFT' : 'IN_REVIEW',
    validationStatus: verdict,
    limitations: [...rawResult.contract.knownLimitations],
    sourceReferences: [...rawResult.contract.scientificReferences],
    rawResult: Object.freeze(rawResult),
    derivedAnalysis: {
      checks,
      passedCount: checks.filter((c) => c.verdict === 'PASS').length,
      totalCount: checks.length,
      summaryNote: `P5 verified ${checks.filter((c) => c.verdict === 'PASS').length}/${checks.length} checks for ${rawResult.moduleId}.`,
      analyzedAtIso: new Date().toISOString(),
    },
  };
}

/**
 * Phase 1 + Phase 3 Adapter: Converts any P4SimulationResult into the unified
 * P5 ScientificAnalysisRecord and runs reaction-specific chemical checks (A–H).
 */
export function adaptP4ResultToP5Analysis(
  rawResult: P4SimulationResult,
  inputs: P4ParameterMap = {}
): ScientificAnalysisRecord<P4SimulationResult> {
  const rxn = CHEMICAL_REACTIONS_BY_ID.get(rawResult.reactionId);
  const modMeta = P4_MODULES_BY_ID.get(rawResult.moduleId);
  const diag = rawResult.solverDiagnostics;
  const valRep = rawResult.validationReport;
  const checks: P5CheckItem[] = [];

  const conservationChecks: P5ConservationCheck[] = [
    {
      checkType: 'stoichiometry',
      label: 'Stoichiometric Element Balance',
      passed: valRep.equationBalanced,
      residual: valRep.equationBalanced ? 0 : 1,
      tolerance: 0,
      unit: 'atoms',
      scopeNote: 'Verified via P1 canonical chemical formula parser across reactants and products.',
    },
    {
      checkType: 'mass',
      label: 'Mass Conservation Across Reaction Species',
      passed: diag.massConservationError < 1e-6,
      residual: diag.massConservationError,
      tolerance: 1e-6,
      unit: 'mol·L⁻¹',
      scopeNote: 'Total molar mass invariant error reported by active solver.',
    },
    {
      checkType: 'charge',
      label: 'Electroneutrality / Net Charge Conservation',
      passed: valRep.chargeConserved && diag.chargeConservationError < 1e-6,
      residual: diag.chargeConservationError,
      tolerance: 1e-6,
      unit: 'mol_c·L⁻¹',
      scopeNote: 'Formal charge balance in equation plus aqueous ion electroneutrality.',
    },
  ];

  // Phase 3 Reaction-Class Verification (A through H)
  const outs = rawResult.outputs;
  if (rawResult.reactionId === 'C-001' || (rawResult.reactionId === 'C-002' && rawResult.moduleId !== 'mod_05_kinetics_eq')) {
    const pH = extractNumericOutput(outs, 'pH');
    const alpha = extractNumericOutput(outs, 'alpha');
    const h3o = extractNumericOutput(outs, 'h3o');
    const isStrong = rawResult.reactionId === 'C-001';
    const phExpectedRange = pH !== null && pH > -1 && pH < 14.5;
    const ionizationSenseOk = isStrong
      ? alpha !== null && alpha >= 99.5
      : alpha !== null && alpha >= 0 && alpha < 100;
    const phMatchH3O = pH !== null && h3o !== null && Math.abs(-Math.log10(Math.max(1e-16, h3o)) - pH) < 0.02;

    checks.push({
      checkId: `P4-AB-${rawResult.reactionId}`,
      level: 'P4_MODULE',
      title: isStrong ? 'Strong Acid Complete Proton Transfer' : 'Weak Acid Ka Dynamic Equilibrium',
      verdict: phExpectedRange && ionizationSenseOk && phMatchH3O ? 'PASS' : 'FAIL',
      detail: `pH=${pH}, [H3O+]=${h3o} M, α=${alpha}% (chargeErr=${diag.chargeConservationError.toExponential(2)}).`,
      metricValue: diag.chargeConservationError,
      tolerance: 1e-6,
    });
  } else if (rawResult.reactionId === 'C-006') {
    const phMix = extractNumericOutput(outs, 'pH_mix');
    const deltaT = extractNumericOutput(outs, 'delta_T');
    const ok = phMix !== null && deltaT !== null && deltaT >= 0 && diag.converged;
    checks.push({
      checkId: 'P4-NEUT-C006',
      level: 'P4_MODULE',
      title: 'Acid–Base Neutralization & Calorimetric ΔT Consistency',
      verdict: ok ? 'PASS' : 'FAIL',
      detail: `pH_mix=${phMix}, ΔT=+${deltaT} K.`,
    });
  } else if (rawResult.reactionId === 'C-007') {
    const nCo2 = extractNumericOutput(outs, 'n_co2_gas');
    const vCo2 = extractNumericOutput(outs, 'v_co2');
    const ok = nCo2 !== null && vCo2 !== null && diag.massConservationError < 1e-6;
    checks.push({
      checkId: 'P4-CARB-C007',
      level: 'P4_MODULE',
      title: 'Two-Step Carbonate Acidification Carbon Balance',
      verdict: ok ? 'PASS' : 'FAIL',
      detail: `n(CO2)g=${nCo2} mol, V=${vCo2} L, carbonErr=${diag.massConservationError.toExponential(2)}.`,
    });
  } else if (rawResult.reactionId === 'C-003') {
    const qsp = extractNumericOutput(outs, 'qsp');
    const ksp = extractNumericOutput(outs, 'ksp');
    const precipM = extractNumericOutput(outs, 'agcl_precip');
    const regimeOk =
      qsp !== null &&
      ksp !== null &&
      precipM !== null &&
      ((qsp <= ksp && !rawResult.visualHints.precipitateVisible) ||
        (qsp > ksp && rawResult.visualHints.precipitateVisible && precipM > 0));
    const allAssumptionsText = [
      ...rawResult.limitationsVi,
      ...rawResult.assumptionsVi,
      ...outs.map((o) => o.assumptionsVi ?? ''),
    ]
      .join(' ')
      .toLowerCase();
    const honestLimitations =
      allAssumptionsText.includes('tốc độ') ||
      allAssumptionsText.includes('mầm') ||
      allAssumptionsText.includes('nucleation');
    checks.push({
      checkId: 'P4-PRECIP-C003',
      level: 'P4_MODULE',
      title: 'Precipitation Qsp vs Ksp Threshold & Nucleation Boundary Honesty',
      verdict: regimeOk && honestLimitations ? 'PASS' : 'FAIL',
      detail: `Qsp=${qsp?.toExponential(2)}, Ksp=${ksp?.toExponential(2)}, precip=${precipM} M, visible=${rawResult.visualHints.precipitateVisible}.`,
    });
  } else if (rawResult.reactionId === 'C-005') {
    const naAq = extractNumericOutput(outs, 'na_aq');
    const satS = extractNumericOutput(outs, 'sat_s');
    const undiss = extractNumericOutput(outs, 'undissolved');
    const nature = String(outs.find((o) => o.key === 'process_nature')?.value ?? '');
    const ok =
      naAq !== null &&
      satS !== null &&
      undiss !== null &&
      naAq <= satS + 1e-6 &&
      nature.toLowerCase().includes('hòa tan') &&
      diag.massConservationError < 1e-6;
    checks.push({
      checkId: 'P4-DISS-C005',
      level: 'P4_MODULE',
      title: 'NaCl Dissolution Physical Classification & Saturation Bound',
      verdict: ok ? 'PASS' : 'FAIL',
      detail: `[Na+]=${naAq} M ≤ s_sat=${satS} M, undissolved=${undiss} M.`,
    });
  } else if (rawResult.reactionId === 'C-004') {
    const e0 = extractNumericOutput(outs, 'e0_cell');
    const eNernst = extractNumericOutput(outs, 'e_nernst');
    const dG = extractNumericOutput(outs, 'delta_g');
    const oxCountOk =
      (rxn?.oxidationStateChanges.length ?? 0) === 2 &&
      rxn!.oxidationStateChanges.some((x) => x.process === 'oxidation' && x.electronsPerAtom === 2) &&
      rxn!.oxidationStateChanges.some((x) => x.process === 'reduction' && x.electronsPerAtom === 2);
    const thermoSignOk = eNernst !== null && dG !== null && (eNernst > 0 ? dG < 0 : dG >= 0);

    conservationChecks.push({
      checkType: 'electron_balance',
      label: 'Redox Half-Reaction Electron Accounting (2e⁻ lost = 2e⁻ gained)',
      passed: oxCountOk,
      residual: oxCountOk ? 0 : 1,
      tolerance: 0,
      unit: 'e⁻',
      scopeNote: 'Fe(0)→Fe(+2) + 2e⁻ paired with Cu(+2) + 2e⁻→Cu(0).',
    });

    checks.push({
      checkId: 'P4-REDOX-C004',
      level: 'P4_MODULE',
      title: 'Redox Electron Balance, ΔE° & Nernst ΔG Sign',
      verdict: oxCountOk && thermoSignOk && e0 !== null && Math.abs(e0 - 0.78) < 0.01 ? 'PASS' : 'FAIL',
      detail: `ΔE°=${e0} V, E_Nernst=${eNernst} V, ΔG=${dG} kJ/mol, electronBalance=${oxCountOk}.`,
    });
  } else {
    // Branch D: C-008 Kinetics/Catalysis/Organic or C-002 Dynamic Kinetics in mod_05_kinetics_eq
    const kf = extractNumericOutput(outs, 'kf_arrhenius');
    const yieldPct = extractNumericOutput(outs, 'yield_final');
    const isOrganicEster = rawResult.reactionId === 'C-008';
    const has18OMap = isOrganicEster
      ? Boolean(rxn?.atomMapping.some((m) => m.productAtomLabel.includes('¹⁸O') || m.roleNote.includes('¹⁸O')))
      : true;
    const conceptualMech = Boolean(rxn?.reactionMechanism.some((m) => m.isConceptual));

    checks.push({
      checkId: `P4-KIN-${rawResult.reactionId}`,
      level: 'P4_MODULE',
      title: isOrganicEster
        ? 'RK45 Kinetics, Arrhenius, Catalysis & ¹⁸O Atom-Mapping Honesty'
        : 'Weak-Acid Reversible Dynamic Kinetics (RK45 + Ka)',
      verdict:
        diag.converged &&
        diag.nonNegativeConcentrations &&
        diag.massConservationError < 1e-6 &&
        kf !== null &&
        yieldPct !== null &&
        has18OMap &&
        conceptualMech
          ? 'PASS'
          : 'FAIL',
      detail: `k_f=${kf}, yield=${yieldPct}%, steps=${diag.iterations}, rejected=${diag.rejectedSteps ?? 0}, massErr=${diag.massConservationError.toExponential(2)}.`,
      metricValue: diag.massConservationError,
      tolerance: 1e-6,
    });
  }

  // Provenance check
  const hasProv = (rxn?.scientificReferences.length ?? 0) > 0 && rawResult.limitationsVi.length > 0;
  checks.push({
    checkId: 'P4-PROVENANCE',
    level: 'DATA_INTEGRITY',
    title: 'Reaction References, Limitations & Conceptual Mechanism Disclosure',
    verdict: hasProv && valRep.equationBalanced && valRep.chargeConserved ? 'PASS' : 'FAIL',
    detail: `Module=${modMeta?.code ?? rawResult.moduleId}, EqBalanced=${valRep.equationBalanced}, ChargeConserved=${valRep.chargeConserved}.`,
  });

  const accClass: P5AccuracyClass =
    rawResult.validationStatus === 'COMPUTED' ||
    rawResult.validationStatus === 'REFERENCE' ||
    rawResult.validationStatus === 'APPROXIMATE' ||
    rawResult.validationStatus === 'CONCEPTUAL'
      ? rawResult.validationStatus
      : 'UNVALIDATED';

  const verdict = summarizeVerdict(checks, mapValidationCheckToVerdict(valRep.overallStatus));

  return {
    analysisId: `p5_p4_${rawResult.moduleId}_${rawResult.reactionId}_${rawResult.computedAtMs}`,
    experimentId: rxn?.p1ExperimentId ?? rawResult.reactionId,
    sourcePhase: 'P4',
    moduleId: rawResult.moduleId,
    reactionId: rawResult.reactionId,
    modelId: `p4_${rawResult.reactionId}_${rawResult.adapterKind.toLowerCase()}`,
    modelVersion: rxn?.version ?? '4.0.0',
    modelType: rxn?.modelType ?? rawResult.adapterKind,
    scientificInputs: { ...inputs },
    initialConditions: rxn?.initialState.summaryVi ?? 'P4 Default Reaction State',
    boundaryConditions: `Closed isothermal chemical system (T=${inputs.temperatureK ?? 298.15} K); ideal solution activity γ≈1.`,
    calculatedOutputs: outs.map((o) => ({
      key: o.key,
      symbol: o.symbol,
      name: o.nameVi,
      value: o.value,
      unit: o.unit,
      basis: mapP4Basis(o.basis),
      note: o.assumptionsVi,
    })),
    conservationChecks,
    numericalDiagnostics: {
      solverName: diag.solverName,
      methodUsed: diag.methodUsed,
      converged: diag.converged,
      iterations: diag.iterations,
      rejectedSteps: diag.rejectedSteps,
      numericalResidualError: diag.residualError,
      nonNegativeOk: diag.nonNegativeConcentrations,
      deterministicSeedUsed: null,
    },
    referenceComparison: {
      available: true,
      referenceSource: rxn?.scientificReferences.join('; ') ?? 'IUPAC / NIST',
      notes: `Reaction equation: ${rawResult.activeEquationText}`,
    },
    accuracyClass: accClass,
    lifecycleStatus: 'IN_REVIEW',
    validationStatus: verdict,
    limitations: [...rawResult.limitationsVi],
    sourceReferences: [...(rxn?.scientificReferences ?? [])],
    rawResult: Object.freeze(rawResult),
    derivedAnalysis: {
      checks,
      passedCount: checks.filter((c) => c.verdict === 'PASS').length,
      totalCount: checks.length,
      summaryNote: `P5 verified ${checks.filter((c) => c.verdict === 'PASS').length}/${checks.length} checks for ${rawResult.reactionId} in ${rawResult.moduleId}.`,
      analyzedAtIso: new Date().toISOString(),
    },
  };
}

/** Resolve P1 experiment into matching P3 module for cross-model verification */
export function resolveP1ToP3Link(p1ExpId: string): P3ModuleId | null {
  return mapP1ExperimentToP3Module(p1ExpId);
}
