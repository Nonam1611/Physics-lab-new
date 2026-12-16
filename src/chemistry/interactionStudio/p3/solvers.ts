import { SCIENTIFIC_CONSTANTS_BY_ID } from '../constantsRegistry.ts';
import {
  PHYSICAL_MODULES_BY_ID,
  sanitizeAndValidateP3Params,
} from './modulesRegistry.ts';
import type {
  P3ChartPoint,
  P3ChartSpec,
  P3ModelClass,
  P3ModuleId,
  P3ParameterMap,
  P3ScalarOutput,
  P3SceneOverlayData,
  P3SimulationResult,
  P3ValidationFlag,
  P3ValidationStatus,
  P3VisualViewId,
  PhysicalModelContract,
} from './types.ts';
import type { ValidationCheckStatus, ValidationQualityStatus } from '../types.ts';

// CODATA 2022 authoritative constants reused directly from P1 registry
const EPS0 = SCIENTIFIC_CONSTANTS_BY_ID.get('const_eps0')?.value ?? 8.8541878188e-12;
const KE = SCIENTIFIC_CONSTANTS_BY_ID.get('const_ke')?.value ?? 8.9875517862e9;
const KB = SCIENTIFIC_CONSTANTS_BY_ID.get('const_kb')?.value ?? 1.380649e-23;
const NA = SCIENTIFIC_CONSTANTS_BY_ID.get('const_na')?.value ?? 6.02214076e23;
const R_GAS = SCIENTIFIC_CONSTANTS_BY_ID.get('const_r')?.value ?? 8.31446261815324;
const E_CHARGE = SCIENTIFIC_CONSTANTS_BY_ID.get('const_e')?.value ?? 1.602176634e-19;
const DEBYE_TO_CM = SCIENTIFIC_CONSTANTS_BY_ID.get('const_debye_to_cm')?.value ?? 3.33564095e-30;
const H2O_MU_DEBYE = SCIENTIFIC_CONSTANTS_BY_ID.get('const_h2o_dipole_gas')?.value ?? 1.8546;
const T0_STD = SCIENTIFIC_CONSTANTS_BY_ID.get('const_t0_std')?.value ?? 298.15;

export function hashP3Params(moduleId: P3ModuleId, params: P3ParameterMap): string {
  const keys = Object.keys(params).sort();
  return `${moduleId}::${keys.map((k) => `${k}=${String(params[k])}`).join('|')}`;
}

/** Seeded deterministic PRNG (Mulberry32) */
function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic Box-Muller Gaussian N(0, 1) */
function nextStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function mapAccuracyToP2Quality(acc: P3ValidationStatus): ValidationQualityStatus {
  switch (acc) {
    case 'REFERENCE':
      return 'REFERENCE';
    case 'COMPUTED':
      return 'COMPUTED';
    case 'APPROXIMATE':
      return 'APPROXIMATE';
    case 'CONCEPTUAL':
      return 'ILLUSTRATIVE';
    default:
      return 'UNVALIDATED';
  }
}

function makeResult(args: {
  moduleId: P3ModuleId;
  paramsHash: string;
  startedMs: number;
  modelType: P3ModelClass;
  modelVersion: string;
  requiredEntities: string[];
  units: string;
  initialConditions: string;
  boundaryConditions: string;
  stateVariables: string[];
  simulationMethod: string;
  outputData: P3ScalarOutput[];
  visualizationStates: P3VisualViewId[];
  analysisData: P3ChartSpec[];
  accuracyLevel: P3ValidationStatus;
  validationStatus: ValidationCheckStatus;
  knownLimitations: string[];
  sceneOverlay: P3SceneOverlayData;
  flags: P3ValidationFlag[];
  equationText: string;
  stageSummaries: P3SimulationResult['stageSummaries'];
}): P3SimulationResult {
  const mod = PHYSICAL_MODULES_BY_ID.get(args.moduleId)!;
  const qualityStatus = mapAccuracyToP2Quality(args.accuracyLevel);

  const contract: PhysicalModelContract = {
    modelId: `p3_${args.moduleId}_${args.modelType.toLowerCase()}`,
    modelType: args.modelType,
    modelVersion: args.modelVersion,
    requiredEntities: args.requiredEntities,
    inputParameters: mod.parameterSpecs,
    units: args.units,
    initialConditions: args.initialConditions,
    boundaryConditions: args.boundaryConditions,
    stateVariables: args.stateVariables,
    simulationMethod: args.simulationMethod,
    outputData: args.outputData,
    visualizationStates: args.visualizationStates,
    analysisData: args.analysisData,
    accuracyLevel: args.accuracyLevel,
    validationStatus: args.validationStatus,
    qualityStatus,
    scientificReferences: mod.referenceIds,
    knownLimitations: args.knownLimitations,
  };

  return {
    moduleId: args.moduleId,
    paramsHash: args.paramsHash,
    computedAtMs: Date.now(),
    computeDurationMs: Math.max(0.05, Number((performance.now() - args.startedMs).toFixed(2))),
    contract,
    sceneOverlay: args.sceneOverlay,
    flags: args.flags,
    equationText: args.equationText,
    stageSummaries: args.stageSummaries,
    p2Patch: {
      activeEquationText: args.equationText,
      validationStatus: args.validationStatus,
      accuracyLevel: qualityStatus,
      calculatedVariables: args.outputData.map((o) => ({
        key: o.key,
        symbol: o.symbol,
        name: o.name,
        value: o.value,
        unit: o.unit,
        isCalculated: o.isCalculated,
        assumptions: o.basisNote,
      })),
    },
  };
}

// ---------------------------------------------------------------------------
// MODULE 01 · HYDROGEN BONDING GEOMETRY & FORCE-FIELD BOUNDARY
// ---------------------------------------------------------------------------
const HBOND_PAIRS: Record<
  string,
  {
    donorFormula: string;
    acceptorFormula: string;
    donorAtom: string;
    acceptorAtom: string;
    rXH: number;
    dipoleNote: string;
  }
> = {
  H2O_H2O: {
    donorFormula: 'H₂O',
    acceptorFormula: 'H₂O',
    donorAtom: 'O',
    acceptorAtom: 'O',
    rXH: 0.96,
    dipoleNote: 'Liquid water O···O experimental peak near 2.82 Å (Soper 2000)',
  },
  C2H5OH_H2O: {
    donorFormula: 'C₂H₅OH',
    acceptorFormula: 'H₂O',
    donorAtom: 'O',
    acceptorAtom: 'O',
    rXH: 0.97,
    dipoleNote: 'Hydroxyl O–H donates to water lone pair; hydrophobic ethyl group limits network.',
  },
  NH3_H2O: {
    donorFormula: 'NH₃',
    acceptorFormula: 'H₂O',
    donorAtom: 'N',
    acceptorAtom: 'O',
    rXH: 1.01,
    dipoleNote: 'N–H···O donor geometry (N–H bond 1.01 Å); weaker donor than O–H.',
  },
  CH3OH_H2O: {
    donorFormula: 'CH₃OH',
    acceptorFormula: 'H₂O',
    donorAtom: 'O',
    acceptorAtom: 'O',
    rXH: 0.96,
    dipoleNote: 'Methanol hydroxyl O–H···OH₂ mixed hydrogen-bond dimer.',
  },
};

function solveModule01HBond(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const pairKey = String(params.pairKey ?? 'H2O_H2O');
  const pair = HBOND_PAIRS[pairKey] ?? HBOND_PAIRS.H2O_H2O;
  const modelOption = String(params.modelOption ?? 'geometric_iupac');
  const dXY = Number(params.donorAcceptorDistA ?? 2.82);
  const angleDeg = Number(params.angleDeg ?? 172);
  const temperatureK = Number(params.temperatureK ?? 298.15);

  // Law of cosines for triangle X - H - Y with interior angle θ = ∠(X-H···Y)
  const thetaRad = (angleDeg * Math.PI) / 180;
  const cosTheta = Math.cos(thetaRad);
  const rXH = pair.rXH;
  const disc = Math.max(0, rXH * rXH * cosTheta * cosTheta + dXY * dXY - rXH * rXH);
  const dHY = Math.max(0.2, rXH * cosTheta + Math.sqrt(disc));

  const passDistXY = dXY <= 3.5;
  const passDistHY = dHY <= 2.5;
  const passAngle = angleDeg >= 120;
  const isHBond = passDistXY && passDistHY && passAngle;

  // Conceptual alignment score [0..1] based purely on distance & angle windows (explicitly non-energetic!)
  const distScore = Math.max(0, Math.min(1, (3.6 - dXY) / (3.6 - 2.6)));
  const angScore = Math.max(0, Math.min(1, (angleDeg - 110) / (180 - 110)));
  const conceptualAlignmentIndex = Number((distScore * angScore).toFixed(3));

  if (modelOption === 'mm_forcefield_boundary') {
    const boundaryFlags: P3ValidationFlag[] = [
      ...flags,
      {
        level: 'warning',
        message:
          'Option B (Molecular Mechanics Force Field) is UNVALIDATED in browser: Amber/CHARMM/TIP4P energy parameters and quantum dispersion terms are not loaded.',
      },
    ];

    const emptyCurve: P3ChartSpec[] = [
      {
        id: 'hbond_mm_boundary',
        title: 'Molecular Mechanics Binding Energy (Requires External Force Field)',
        subtitle: 'Refuses to fabricate H-bond kJ/mol energetics without loaded TIP4P/AMBER/QM data',
        xLabel: 'Heavy-Atom Distance d(X···Y)',
        xUnit: 'Å',
        yLabel: 'MM Binding Energy ΔE',
        yUnit: 'kJ·mol⁻¹',
        modelBasis: 'MOLECULAR_MECHANICS_MODEL',
        series: [],
        emptyReason:
          'UNVALIDATED BOUNDARY: No Amber/CHARMM/OpenMM force-field parameters are bundled in browser runtime. Switch to Option A for IUPAC geometric evaluation.',
      },
    ];

    return makeResult({
      moduleId: 'mod_01_hbond',
      paramsHash,
      startedMs,
      modelType: 'MOLECULAR_MECHANICS_MODEL',
      modelVersion: '1.0.0-boundary',
      requiredEntities: [pair.donorFormula, pair.acceptorFormula],
      units: 'Å, degrees (geometric); kJ·mol⁻¹ (unparameterized MM)',
      initialConditions: `Donor ${pair.donorFormula}, Acceptor ${pair.acceptorFormula}, d(X···Y) = ${dXY.toFixed(2)} Å`,
      boundaryConditions: 'Isolated dimer geometry in vacuum; external MD engine unavailable.',
      stateVariables: ['d_XY_A', 'd_HY_A', 'angle_XHY_deg'],
      simulationMethod: 'Explicit force-field dependency boundary verification (unparameterized in browser)',
      outputData: [
        {
          key: 'd_xy',
          symbol: 'd(X···Y)',
          name: 'Donor–Acceptor Heavy Atom Distance',
          value: dXY.toFixed(2),
          unit: 'Å',
          isCalculated: true,
          basisNote: 'Input configuration geometry',
        },
        {
          key: 'mm_binding_energy',
          symbol: 'ΔE_MM',
          name: 'MM H-Bond Binding Energy',
          value: 'UNAVAILABLE (Requires Force Field)',
          unit: 'kJ·mol⁻¹',
          isCalculated: false,
          basisNote: 'Intentionally uncomputed without validated TIP4P/Amber/QM force field.',
        },
      ],
      visualizationStates: ['molecular_structure', 'energy_view'],
      analysisData: emptyCurve,
      accuracyLevel: 'UNVALIDATED',
      validationStatus: 'WARNING',
      knownLimitations: [
        'OpenMM / AMBER / Quantum DFT H-bond energy calculators are not available in browser runtime.',
        'Geometric positions remain inspectable in 2.5D while energetic values are honestly flagged unavailable.',
      ],
      sceneOverlay: {
        moduleId: 'mod_01_hbond',
        activeView: view,
        distanceIndicators: [
          {
            from: [-dXY * 0.5, 0.4, 0],
            to: [dXY * 0.5, 0.4, 0],
            label: `d(${pair.donorAtom}···${pair.acceptorAtom}) = ${dXY.toFixed(2)} Å · MM UNVALIDATED`,
            colorHex: '#F59E0B',
            dashed: true,
          },
        ],
      },
      flags: boundaryFlags,
      equationText: `MM Energy ΔE requires force-field charges & LJ pairs (currently UNVALIDATED) · Geometric d(H···Y) = ${dHY.toFixed(2)} Å`,
      stageSummaries: [
        {
          stageId: 'st_hb_boundary',
          label: 'BOUNDARY CHECK',
          title: 'Force-Field Dependency Guard',
          scientificExplanation:
            'Inspects dimer coordinates while explicitly halting MM energetic output because force-field parameters are external.',
          isConceptualTransition: true,
        },
      ],
    });
  }

  // Option A: Geometric IUPAC Evaluator + Conceptual Thermal Persistence Curve
  const operatingCurve: P3ChartPoint[] = [];
  for (let d = 2.2; d <= 5.41; d += 0.1) {
    const discI = Math.max(0, rXH * rXH * cosTheta * cosTheta + d * d - rXH * rXH);
    const dHYi = Math.max(0.2, rXH * cosTheta + Math.sqrt(discI));
    operatingCurve.push({ x: Number(d.toFixed(2)), y: Number(dHYi.toFixed(3)) });
  }

  const thermalConceptCurve: P3ChartPoint[] = [];
  for (let T = 250; T <= 420; T += 10) {
    // Strictly conceptual empirical envelope illustrating qualitative persistence drop with rising T
    const frac = Math.max(0.08, Math.min(0.95, 0.92 - 0.0038 * (T - 250)));
    thermalConceptCurve.push({ x: T, y: Number(frac.toFixed(3)) });
  }

  const charts: P3ChartSpec[] = [
    {
      id: 'hbond_geometry_chart',
      title: 'Geometric Hydrogen-Bond Envelope: d(H···Y) vs. d(X···Y)',
      subtitle: `IUPAC 2011 cutoffs at fixed angle θ = ${angleDeg.toFixed(0)}° (d(H···Y) ≤ 2.50 Å, d(X···Y) ≤ 3.50 Å)`,
      xLabel: 'Heavy-Atom Distance d(X···Y)',
      xUnit: 'Å',
      yLabel: 'Bridging Distance d(H···Y)',
      yUnit: 'Å',
      modelBasis: 'CONCEPTUAL_MODEL',
      series: [
        {
          id: 'd_hy_curve',
          label: `Triangle Geometry d(H···Y) at θ=${angleDeg}°`,
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: operatingCurve,
        },
      ],
      markers: [
        {
          id: 'op_point',
          x: Number(dXY.toFixed(2)),
          y: Number(dHY.toFixed(3)),
          label: isHBond ? 'H-Bond Active' : 'Outside Cutoff',
          colorHex: isHBond ? '#34D399' : '#F59E0B',
        },
      ],
      referenceLines: [
        { axis: 'x', value: 3.5, label: 'Cutoff d(X···Y) ≤ 3.50 Å', colorHex: '#F59E0B' },
        { axis: 'y', value: 2.5, label: 'Cutoff d(H···Y) ≤ 2.50 Å', colorHex: '#38BDF8' },
      ],
    },
    {
      id: 'hbond_conceptual_temp',
      title: 'Conceptual Thermal Persistence Index vs. Temperature',
      subtitle: 'CONCEPTUAL TREND ONLY (not a quantitative MD free-energy or quantum occupancy curve)',
      xLabel: 'Temperature T',
      xUnit: 'K',
      yLabel: 'Conceptual Intact Fraction',
      yUnit: 'dimless',
      modelBasis: 'CONCEPTUAL_MODEL',
      series: [
        {
          id: 'concept_frac',
          label: 'Conceptual Qualitative Trend (Illustrative)',
          colorHex: '#F59E0B',
          style: 'dashed',
          sourceTag: 'CONCEPTUAL',
          points: thermalConceptCurve,
        },
      ],
      markers: [
        {
          id: 'curr_temp',
          x: temperatureK,
          y: Number(Math.max(0.08, Math.min(0.95, 0.92 - 0.0038 * (temperatureK - 250))).toFixed(3)),
          label: `T = ${temperatureK.toFixed(0)} K`,
          colorHex: '#F59E0B',
        },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_01_hbond',
    paramsHash,
    startedMs,
    modelType: 'CONCEPTUAL_MODEL',
    modelVersion: '1.0.0-geometric',
    requiredEntities: [pair.donorFormula, pair.acceptorFormula],
    units: 'Å, degrees (geometry)',
    initialConditions: `${pair.donorFormula} donor (${pair.donorAtom}–H) approaching ${pair.acceptorFormula} (${pair.acceptorAtom} acceptor)`,
    boundaryConditions: `IUPAC 2011 cutoffs: d(${pair.donorAtom}···${pair.acceptorAtom}) ≤ 3.50 Å, d(H···${pair.acceptorAtom}) ≤ 2.50 Å, θ ≥ 120°.`,
    stateVariables: ['d_XY_A', 'd_HY_A', 'angle_XHY_deg', 'hbond_detected'],
    simulationMethod: 'Exact triangle law of cosines + IUPAC 2011 geometric hydrogen-bond classifier',
    outputData: [
      {
        key: 'hbond_detected',
        symbol: 'H-Bond',
        name: 'IUPAC Geometric Classification',
        value: isHBond ? 'DETECTED (Satisfies all 3 criteria)' : 'NOT DETECTED (Outside cutoff)',
        unit: 'status',
        isCalculated: true,
        basisNote: 'Requires d(X···Y) ≤ 3.50 Å, d(H···Y) ≤ 2.50 Å, and ∠(X–H···Y) ≥ 120°.',
      },
      {
        key: 'd_hy_angstrom',
        symbol: 'd(H···Y)',
        name: 'Bridging Proton–Acceptor Distance',
        value: Number(dHY.toFixed(3)),
        unit: 'Å',
        isCalculated: true,
        basisNote: `Exact law of cosines with r(${pair.donorAtom}–H) = ${rXH.toFixed(2)} Å.`,
      },
      {
        key: 'd_xy_angstrom',
        symbol: 'd(X···Y)',
        name: 'Donor–Acceptor Separation',
        value: Number(dXY.toFixed(2)),
        unit: 'Å',
        isCalculated: true,
        basisNote: pair.dipoleNote,
      },
      {
        key: 'conceptual_alignment',
        symbol: 'I_geom',
        name: 'Conceptual Directional Index',
        value: conceptualAlignmentIndex,
        unit: '0..1 (conceptual)',
        isCalculated: false,
        basisNote: 'Normalized geometric proximity/linearity indicator; NOT thermodynamic bond energy.',
      },
    ],
    visualizationStates: ['molecular_structure', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'APPROXIMATE',
    validationStatus: isHBond ? 'PASSED' : 'WARNING',
    knownLimitations: [
      'Geometric IUPAC classification identifies structural H-bond eligibility, not interaction enthalpy or entropy.',
      'Thermal persistence chart is explicitly CONCEPTUAL; quantitative H-bond lifetimes require MD trajectories.',
    ],
    sceneOverlay: {
      moduleId: 'mod_01_hbond',
      activeView: view,
      distanceIndicators: [
        {
          from: [-dXY * 0.5, 0.45, 0],
          to: [dXY * 0.5, 0.45, 0],
          label: `${pair.donorAtom}–H···${pair.acceptorAtom} · d(H···Y)=${dHY.toFixed(2)} Å · ${isHBond ? 'H-BOND' : 'NO H-BOND'}`,
          colorHex: isHBond ? '#22D3EE' : '#F59E0B',
          dashed: true,
        },
      ],
    },
    flags,
    equationText: `d(H···Y) = ${dHY.toFixed(2)} Å (${passDistHY ? '≤ 2.50 Å ✓' : '> 2.50 Å ✕'}) | d(X···Y) = ${dXY.toFixed(2)} Å | θ = ${angleDeg.toFixed(0)}°`,
    stageSummaries: [
      {
        stageId: 'hb_far',
        label: 'APPROACH',
        title: 'Separated Donor & Acceptor',
        scientificExplanation: 'Molecules beyond 3.50 Å heavy-atom cutoff do not satisfy IUPAC H-bond proximity.',
        isConceptualTransition: true,
      },
      {
        stageId: 'hb_eval',
        label: 'IUPAC CHECK',
        title: 'Directional Cutoff Evaluation',
        scientificExplanation: `Evaluates d(X···Y) = ${dXY.toFixed(2)} Å, d(H···Y) = ${dHY.toFixed(2)} Å, θ = ${angleDeg.toFixed(0)}°.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 02 · INTERMOLECULAR FORCES (LENNARD-JONES 12-6 + KEESOM)
// ---------------------------------------------------------------------------
const LJ_PAIRS: Record<
  string,
  {
    name: string;
    formula: string;
    sigmaA: number;
    epsOverKbK: number;
    dipoleD: number;
    compatibilityNote: string;
  }
> = {
  CH4_CH4: {
    name: 'Methane–Methane',
    formula: 'CH₄',
    sigmaA: 3.73,
    epsOverKbK: 148.0,
    dipoleD: 0,
    compatibilityNote: 'OPLS-UA united-atom CH₄ parameters; tetrahedral anisotropy averaged out.',
  },
  CO2_CO2: {
    name: 'Carbon Dioxide–Carbon Dioxide',
    formula: 'CO₂',
    sigmaA: 3.941,
    epsOverKbK: 195.2,
    dipoleD: 0,
    compatibilityNote: 'Single-site isotropic LJ approximation; linear quadrupole Q_zz omitted.',
  },
  NH3_NH3: {
    name: 'Ammonia–Ammonia',
    formula: 'NH₃',
    sigmaA: 3.42,
    epsOverKbK: 260.0,
    dipoleD: 1.47,
    compatibilityNote: 'Isotropic LJ + Keesom orientation average; omits directional N–H···N H-bonding.',
  },
  H2O_H2O: {
    name: 'Water–Water (Effective O-Site)',
    formula: 'H₂O',
    sigmaA: 3.166,
    epsOverKbK: 78.2,
    dipoleD: H2O_MU_DEBYE,
    compatibilityNote: 'SPC/E oxygen LJ core + gas-phase Keesom term; directional liquid H-bonding omitted.',
  },
  C6H6_C6H6: {
    name: 'Benzene–Benzene',
    formula: 'C₆H₆',
    sigmaA: 5.349,
    epsOverKbK: 412.3,
    dipoleD: 0,
    compatibilityNote: 'Effective spherical LJ representation; π-stacking & T-shaped ring anisotropy omitted.',
  },
};

function solveModule02Imf(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const pairKey = String(params.pairKey ?? 'CH4_CH4');
  const pair = LJ_PAIRS[pairKey] ?? LJ_PAIRS.CH4_CH4;
  const rA = Number(params.separationA ?? 4.19);
  const T = Number(params.temperatureK ?? 298.15);

  const epsJ = pair.epsOverKbK * KB;
  const epsKJmol = (epsJ * NA) / 1000;
  const rMinA = Math.pow(2, 1 / 6) * pair.sigmaA;
  const muCm = pair.dipoleD * DEBYE_TO_CM;

  const evalAt = (distA: number) => {
    const sr = pair.sigmaA / distA;
    const sr6 = Math.pow(sr, 6);
    const sr12 = sr6 * sr6;
    const uRepKJmol = 4 * epsKJmol * sr12;
    const uAttrLJ_KJmol = -4 * epsKJmol * sr6;
    const uLJ_KJmol = uRepKJmol + uAttrLJ_KJmol;

    // F_LJ = -dU/dr = 24*eps/r * [2*(sigma/r)^12 - (sigma/r)^6] in pN (1 kJ/mol/A = 16.6054 pN? Wait: 1 J/m = 1 N. (1e3 / N_A) / 1e-10 = 1.660539e-11 N = 16.6054 pN)
    const distM = distA * 1e-10;
    const fLJ_N = ((24 * epsJ) / distM) * (2 * sr12 - sr6);

    // Keesom U = -2 mu^4 / (3 (4 pi eps0)^2 kB T r^6)
    const fourPiEps0 = 4 * Math.PI * EPS0;
    const uKeesomJ =
      muCm > 0
        ? -(2 * Math.pow(muCm, 4)) / (3 * fourPiEps0 * fourPiEps0 * KB * T * Math.pow(distM, 6))
        : 0;
    const uKeesomKJmol = (uKeesomJ * NA) / 1000;
    const fKeesomN = muCm > 0 ? (-6 * uKeesomJ) / distM : 0; // F = -dU/dr = -6*(-C/r^6)/r = -6C/r^7 (attractive < 0)

    return {
      uRepKJmol,
      uAttrLJ_KJmol,
      uLJ_KJmol,
      uKeesomKJmol,
      uTotalKJmol: uLJ_KJmol + uKeesomKJmol,
      fTotalPN: (fLJ_N + fKeesomN) * 1e12,
      fLJ_N,
    };
  };

  const curr = evalAt(rA);
  const clampPlotY = (v: number) => Math.max(-8 * epsKJmol, Math.min(12 * epsKJmol, v));

  const repPts: P3ChartPoint[] = [];
  const attrPts: P3ChartPoint[] = [];
  const totPts: P3ChartPoint[] = [];
  const rStart = Math.max(pair.sigmaA * 0.86, 2.3);
  const rEnd = Math.max(10.5, pair.sigmaA * 2.6);
  const steps = 65;
  for (let i = 0; i <= steps; i++) {
    const ri = rStart + ((rEnd - rStart) * i) / steps;
    const e = evalAt(ri);
    repPts.push({ x: Number(ri.toFixed(3)), y: Number(clampPlotY(e.uRepKJmol).toFixed(4)) });
    attrPts.push({ x: Number(ri.toFixed(3)), y: Number(clampPlotY(e.uAttrLJ_KJmol + e.uKeesomKJmol).toFixed(4)) });
    totPts.push({ x: Number(ri.toFixed(3)), y: Number(clampPlotY(e.uTotalKJmol).toFixed(4)) });
  }

  const charts: P3ChartSpec[] = [
    {
      id: 'imf_lj_potential',
      title: `Lennard–Jones 12-6 + Keesom Potential Curve (${pair.formula}···${pair.formula})`,
      subtitle: `Equilibrium r_min = 2^(1/6)σ = ${rMinA.toFixed(3)} Å · Well depth ε = ${epsKJmol.toFixed(3)} kJ/mol`,
      xLabel: 'Intermolecular Distance r',
      xUnit: 'Å',
      yLabel: 'Potential Energy U(r)',
      yUnit: 'kJ·mol⁻¹',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'u_total',
          label: 'Total U(r)',
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: totPts,
        },
        {
          id: 'u_rep',
          label: 'Pauli Repulsive +4ε(σ/r)¹²',
          colorHex: '#F59E0B',
          style: 'dashed',
          sourceTag: 'ANALYTICAL',
          points: repPts,
        },
        {
          id: 'u_attr',
          label: 'Attractive Dispersion + Keesom',
          colorHex: '#38BDF8',
          style: 'dashed',
          sourceTag: 'ANALYTICAL',
          points: attrPts,
        },
      ],
      markers: [
        {
          id: 'curr_imf_r',
          x: Number(rA.toFixed(3)),
          y: Number(clampPlotY(curr.uTotalKJmol).toFixed(4)),
          label: `r = ${rA.toFixed(2)} Å`,
          colorHex: '#34D399',
        },
      ],
      referenceLines: [
        { axis: 'x', value: Number(rMinA.toFixed(3)), label: `r_min = ${rMinA.toFixed(2)} Å`, colorHex: '#34D399' },
        { axis: 'y', value: 0, label: 'U = 0', colorHex: '#64748B' },
      ],
    },
  ];

  const regime = rA < pair.sigmaA ? 'Repulsive Wall (Pauli overlap)' : Math.abs(rA - rMinA) < 0.12 ? 'Equilibrium Well' : 'Attractive van der Waals Tail';

  return makeResult({
    moduleId: 'mod_02_imf',
    paramsHash,
    startedMs,
    modelType: 'ANALYTICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: [pair.formula, pair.formula],
    units: 'Å, K, kJ·mol⁻¹, pN',
    initialConditions: `${pair.name} pair at center separation r = ${rA.toFixed(2)} Å, T = ${T.toFixed(1)} K`,
    boundaryConditions: 'Isotropic effective spherical pair in gas/dilute vacuum continuum.',
    stateVariables: ['r_A', 'U_rep_kJmol', 'U_attr_kJmol', 'U_total_kJmol', 'F_net_pN'],
    simulationMethod: 'Exact analytical Lennard–Jones 12-6 + thermally averaged Keesom dipole–dipole superposition',
    outputData: [
      {
        key: 'u_total_kjmol',
        symbol: 'U_tot(r)',
        name: 'Total Interaction Energy',
        value: Number(curr.uTotalKJmol.toFixed(4)),
        unit: 'kJ·mol⁻¹',
        isCalculated: true,
        basisNote: `${regime} · σ = ${pair.sigmaA.toFixed(3)} Å, ε = ${epsKJmol.toFixed(3)} kJ·mol⁻¹`,
      },
      {
        key: 'f_total_pn',
        symbol: 'F_r',
        name: 'Radial Force (+ repulsive, − attractive)',
        value: Number(curr.fTotalPN.toFixed(2)),
        unit: 'pN',
        isCalculated: true,
        basisNote: 'F = −dU/dr; strictly zero for pure LJ at r_min = 2^(1/6)σ.',
      },
      {
        key: 'r_min_a',
        symbol: 'r_min',
        name: 'LJ Equilibrium Separation (2¹/⁶σ)',
        value: Number(rMinA.toFixed(3)),
        unit: 'Å',
        isCalculated: true,
        basisNote: pair.compatibilityNote,
      },
      {
        key: 'u_keesom_kjmol',
        symbol: 'U_Keesom',
        name: 'Dipole–Dipole Keesom Contribution',
        value: Number(curr.uKeesomKJmol.toFixed(4)),
        unit: 'kJ·mol⁻¹',
        isCalculated: true,
        basisNote: pair.dipoleD > 0 ? `Using μ = ${pair.dipoleD.toFixed(3)} D at T = ${T.toFixed(1)} K.` : 'Zero for μ = 0 D nonpolar pair.',
      },
    ],
    visualizationStates: ['energy_view', 'particle_interaction', 'molecular_structure'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: 'PASSED',
    knownLimitations: [
      pair.compatibilityNote,
      'Isotropic pair potentials omit three-body Axilrod–Teller effects and quantum induction/charge transfer.',
    ],
    sceneOverlay: {
      moduleId: 'mod_02_imf',
      activeView: view,
      distanceIndicators: [
        {
          from: [-rA * 0.45, 0.4, 0],
          to: [rA * 0.45, 0.4, 0],
          label: `r = ${rA.toFixed(2)} Å · U = ${curr.uTotalKJmol.toFixed(2)} kJ/mol (${regime})`,
          colorHex: curr.uTotalKJmol > 0 ? '#F59E0B' : '#22D3EE',
          dashed: true,
        },
      ],
    },
    flags,
    equationText: `U_LJ(${rA.toFixed(2)} Å) = ${curr.uLJ_KJmol.toFixed(3)} kJ/mol | F_r = ${curr.fTotalPN.toFixed(1)} pN`,
    stageSummaries: [
      {
        stageId: 'imf_eval',
        label: 'LJ + KEESOM',
        title: regime,
        scientificExplanation: `Repulsion ${curr.uRepKJmol.toFixed(3)} kJ/mol + Attraction ${(curr.uAttrLJ_KJmol + curr.uKeesomKJmol).toFixed(3)} kJ/mol.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 03 · ION–DIPOLE INTERACTION & HYDRATION SHELL
// ---------------------------------------------------------------------------
const ION_CATALOG: Record<string, { z: number; symbol: string; element: string; radiusPm: number; shellN: number }> = {
  'Na+': { z: 1, symbol: 'Na⁺', element: 'Na', radiusPm: 102, shellN: 6 },
  'K+': { z: 1, symbol: 'K⁺', element: 'K', radiusPm: 138, shellN: 6 },
  'Mg2+': { z: 2, symbol: 'Mg²⁺', element: 'Mg', radiusPm: 72, shellN: 6 },
  'Ca2+': { z: 2, symbol: 'Ca²⁺', element: 'Ca', radiusPm: 100, shellN: 7 },
  'Cl-': { z: -1, symbol: 'Cl⁻', element: 'Cl', radiusPm: 181, shellN: 6 },
  'F-': { z: -1, symbol: 'F⁻', element: 'F', radiusPm: 133, shellN: 6 },
};

function solveModule03IonDipole(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const ionKey = String(params.ionKey ?? 'Na+');
  const ion = ION_CATALOG[ionKey] ?? ION_CATALOG['Na+'];
  const modelOption = String(params.modelOption ?? 'analytical');
  const rNm = Number(params.distanceNm ?? 0.24);
  const thetaDeg = Number(params.orientationDeg ?? (ion.z > 0 ? 0 : 180));
  const epsR = Number(params.epsR ?? 4.0);
  const T = Number(params.temperatureK ?? 298.15);

  if (modelOption === 'md_boundary') {
    const bFlags: P3ValidationFlag[] = [
      ...flags,
      {
        level: 'warning',
        message:
          'Option C (MD Hydration Trajectory) is UNVALIDATED in browser: explicit SPC/E/TIP4P water-box MD (OpenMM/GROMACS) is unavailable.',
      },
    ];
    return makeResult({
      moduleId: 'mod_03_ion_dipole',
      paramsHash,
      startedMs,
      modelType: 'MOLECULAR_DYNAMICS_MODEL',
      modelVersion: '1.0.0-boundary',
      requiredEntities: [ion.symbol, 'H₂O (explicit TIP4P/SPC-E ensemble)'],
      units: 'nm, K, kJ·mol⁻¹',
      initialConditions: `Central ${ion.symbol} (z=${ion.z}) solvated shell boundary`,
      boundaryConditions: 'Periodic water box MD not executed in browser.',
      stateVariables: ['water_coordinates', 'hydration_free_energy'],
      simulationMethod: 'External Molecular Dynamics Engine Boundary Check',
      outputData: [
        {
          key: 'md_delta_g',
          symbol: 'Δ_hyd G',
          name: 'Explicit Solvent MD Hydration Free Energy',
          value: 'UNAVAILABLE (Requires OpenMM/LAMMPS)',
          unit: 'kJ·mol⁻¹',
          isCalculated: false,
          basisNote: 'Switch to Option B for analytical point-dipole calculation.',
        },
      ],
      visualizationStates: ['molecular_structure', 'particle_interaction'],
      analysisData: [
        {
          id: 'ion_md_empty',
          title: 'Radial Distribution Function g(r) (Requires MD Simulation)',
          subtitle: 'No fabricated MD trajectory histograms',
          xLabel: 'Distance r',
          xUnit: 'nm',
          yLabel: 'Radial Density g(r)',
          yUnit: 'dimless',
          modelBasis: 'MOLECULAR_DYNAMICS_MODEL',
          series: [],
          emptyReason: 'UNVALIDATED BOUNDARY: Explicit solvent MD trajectories require OpenMM or LAMMPS backend.',
        },
      ],
      accuracyLevel: 'UNVALIDATED',
      validationStatus: 'WARNING',
      knownLimitations: ['Browser runtime intentionally refuses to fabricate explicit-solvent RDF g(r) or MD hydration enthalpies.'],
      sceneOverlay: { moduleId: 'mod_03_ion_dipole', activeView: view },
      flags: bFlags,
      equationText: `Explicit MD g(r) and Δ_hyd G require external trajectory solver (UNVALIDATED)`,
      stageSummaries: [
        {
          stageId: 'ion_md_guard',
          label: 'MD BOUNDARY',
          title: 'Explicit MD Unavailable',
          scientificExplanation: 'Prevents synthetic RDF/hydration energy fabrication without an MD engine.',
          isConceptualTransition: true,
        },
      ],
    });
  }

  if (modelOption === 'conceptual') {
    const orientNote =
      ion.z > 0
        ? `Cation (${ion.symbol}): partial negative O (δ−) faces inward toward ion.`
        : `Anion (${ion.symbol}): partial positive H (δ+) faces inward toward ion.`;

    return makeResult({
      moduleId: 'mod_03_ion_dipole',
      paramsHash,
      startedMs,
      modelType: 'CONCEPTUAL_MODEL',
      modelVersion: '1.0.0-conceptual',
      requiredEntities: [ion.symbol, 'H₂O'],
      units: 'qualitative coordination geometry',
      initialConditions: `Conceptual 1st hydration shell around ${ion.symbol}`,
      boundaryConditions: 'Qualitative inward/outward orientation schematic only.',
      stateVariables: ['coordination_shell_orientation'],
      simulationMethod: 'Conceptual electrostatic dipole-alignment schematic',
      outputData: [
        {
          key: 'inward_pole',
          symbol: 'Pole_in',
          name: 'Preferred Inward Water Pole',
          value: ion.z > 0 ? 'Oxygen (δ−)' : 'Hydrogen (δ+)',
          unit: 'polarity',
          isCalculated: false,
          basisNote: orientNote,
        },
        {
          key: 'shell_coord_ref',
          symbol: 'CN_ref',
          name: 'Typical 1st-Shell Coordination (Literature)',
          value: ion.shellN,
          unit: 'H₂O',
          isCalculated: false,
          basisNote: 'Reference structural hydration coordination number (not simulated).',
        },
      ],
      visualizationStates: ['molecular_structure', 'particle_interaction'],
      analysisData: [],
      accuracyLevel: 'CONCEPTUAL',
      validationStatus: 'WARNING',
      knownLimitations: ['Conceptual model shows polarity orientation qualitatively; select Option B for point-dipole analytical calculations.'],
      sceneOverlay: {
        moduleId: 'mod_03_ion_dipole',
        activeView: view,
        distanceIndicators: [
          {
            from: [0, 0.35, 0],
            to: [rNm * 10, 0.35, 0],
            label: `${ion.symbol} · ${ion.z > 0 ? 'O(δ−) inward' : 'H(δ+) inward'} (Conceptual)`,
            colorHex: ion.z > 0 ? '#38BDF8' : '#F59E0B',
            dashed: true,
          },
        ],
      },
      flags,
      equationText: orientNote,
      stageSummaries: [
        {
          stageId: 'ion_concept_align',
          label: 'CONCEPTUAL',
          title: ion.z > 0 ? 'Cation–Oxygen Alignment' : 'Anion–Hydrogen Alignment',
          scientificExplanation: orientNote,
          isConceptualTransition: true,
        },
      ],
    });
  }

  // Option B: Analytical Point-Dipole Electrostatics + Langevin Thermal Alignment
  const muCm = H2O_MU_DEBYE * DEBYE_TO_CM;
  const rM = rNm * 1e-9;
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const cosTheta = Math.cos(thetaRad);
  const fourPiEps0EpsR = 4 * Math.PI * EPS0 * epsR;

  const evalU_kJmol = (distNm: number, angCos: number) => {
    const dm = distNm * 1e-9;
    const uJ = -(ion.z * E_CHARGE * muCm * angCos) / (fourPiEps0EpsR * dm * dm);
    return (uJ * NA) / 1000;
  };

  const uCurr = evalU_kJmol(rNm, cosTheta);
  const xi = (Math.abs(ion.z) * E_CHARGE * muCm) / (fourPiEps0EpsR * rM * rM * KB * T);
  const langevin = xi < 1e-4 ? xi / 3 : 1 / Math.tanh(xi) - 1 / xi;

  const radialPts: P3ChartPoint[] = [];
  const anglePts: P3ChartPoint[] = [];
  for (let rn = 0.18; rn <= 1.201; rn += 0.03) {
    radialPts.push({ x: Number(rn.toFixed(2)), y: Number(evalU_kJmol(rn, cosTheta).toFixed(3)) });
  }
  for (let deg = 0; deg <= 180; deg += 5) {
    anglePts.push({
      x: deg,
      y: Number(evalU_kJmol(rNm, Math.cos((deg * Math.PI) / 180)).toFixed(3)),
    });
  }

  const charts: P3ChartSpec[] = [
    {
      id: 'ion_dipole_radial',
      title: `Ion–Dipole Potential Energy vs. Distance (${ion.symbol} · H₂O)`,
      subtitle: `U(r,θ) = −zeμcosθ / (4πε₀εᵣ r²) at θ = ${thetaDeg}°, εᵣ = ${epsR.toFixed(1)}`,
      xLabel: 'Ion–Dipole Distance r',
      xUnit: 'nm',
      yLabel: 'Potential Energy U',
      yUnit: 'kJ·mol⁻¹',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'u_radial',
          label: `U(r) at θ = ${thetaDeg}°`,
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: radialPts,
        },
      ],
      markers: [
        {
          id: 'ion_curr_r',
          x: Number(rNm.toFixed(2)),
          y: Number(uCurr.toFixed(3)),
          label: `${uCurr.toFixed(2)} kJ/mol`,
          colorHex: uCurr <= 0 ? '#34D399' : '#F59E0B',
        },
      ],
      referenceLines: [{ axis: 'y', value: 0, label: 'Zero Reference', colorHex: '#64748B' }],
    },
    {
      id: 'ion_dipole_angle',
      title: 'Orientation Dependence U(θ) at Fixed Distance',
      subtitle: `0° = O inward (favorable for cations), 180° = H inward (favorable for anions) · r = ${rNm.toFixed(2)} nm`,
      xLabel: 'Dipole Orientation Angle θ',
      xUnit: 'deg',
      yLabel: 'Potential Energy U(θ)',
      yUnit: 'kJ·mol⁻¹',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'u_theta',
          label: 'U(θ) Continuum Point-Dipole',
          colorHex: '#38BDF8',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: anglePts,
        },
      ],
      markers: [
        {
          id: 'ion_curr_ang',
          x: thetaDeg,
          y: Number(uCurr.toFixed(3)),
          label: `θ = ${thetaDeg}°`,
          colorHex: uCurr <= 0 ? '#34D399' : '#F59E0B',
        },
      ],
    },
  ];

  const signNote =
    uCurr < 0
      ? 'Attractive orientation (stabilizing)'
      : uCurr > 0
        ? 'Repulsive orientation (unfavorable dipole direction)'
        : 'Orthogonal orientation (zero net ion–dipole energy)';

  return makeResult({
    moduleId: 'mod_03_ion_dipole',
    paramsHash,
    startedMs,
    modelType: 'ANALYTICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: [ion.symbol, 'H₂O (μ = 1.8546 D)'],
    units: 'nm, deg, kJ·mol⁻¹',
    initialConditions: `${ion.symbol} (z=${ion.z}) + H₂O dipole at r = ${rNm.toFixed(2)} nm, θ = ${thetaDeg}°, εᵣ = ${epsR.toFixed(1)}`,
    boundaryConditions: 'Single-dipole continuum multipole approximation; neglects induced polarization & Pauli core.',
    stateVariables: ['r_nm', 'theta_deg', 'U_ion_dipole_kJmol', 'langevin_order'],
    simulationMethod: 'Exact analytical point-dipole potential + Langevin thermal orientation average',
    outputData: [
      {
        key: 'u_ion_dipole_kjmol',
        symbol: 'U_id',
        name: 'Ion–Dipole Pair Energy',
        value: Number(uCurr.toFixed(3)),
        unit: 'kJ·mol⁻¹',
        isCalculated: true,
        basisNote: signNote,
      },
      {
        key: 'langevin_cos',
        symbol: '⟨cosθ⟩',
        name: 'Thermal Langevin Alignment',
        value: Number(langevin.toFixed(4)),
        unit: 'dimless',
        isCalculated: true,
        basisNote: `Coupling ratio ξ = |U_max|/(k_B T) = ${xi.toFixed(2)} at T = ${T.toFixed(1)} K.`,
      },
      {
        key: 'preferred_pole',
        symbol: 'Favored θ',
        name: 'Minimum-Energy Water Orientation',
        value: ion.z > 0 ? '0° (O δ− inward)' : '180° (H δ+ inward)',
        unit: 'deg',
        isCalculated: true,
        basisNote: 'Minimizes U = −zeμcosθ / (4πε₀εᵣ r²).',
      },
    ],
    visualizationStates: ['molecular_structure', 'particle_interaction', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'APPROXIMATE',
    validationStatus: 'PASSED',
    knownLimitations: [
      'Point-dipole multipole expansion is semi-quantitative inside first hydration shell contact (< 0.25 nm).',
      'Total hydration enthalpy includes multi-water H-bond reorganization beyond pairwise ion–dipole energy.',
    ],
    sceneOverlay: {
      moduleId: 'mod_03_ion_dipole',
      activeView: view,
      distanceIndicators: [
        {
          from: [0, 0.35, 0],
          to: [rNm * 10, 0.35, 0],
          label: `${ion.symbol}–H₂O: U = ${uCurr.toFixed(2)} kJ/mol (${signNote})`,
          colorHex: uCurr <= 0 ? '#34D399' : '#F59E0B',
          dashed: true,
        },
      ],
    },
    flags,
    equationText: `U(${rNm.toFixed(2)} nm, ${thetaDeg}°) = ${uCurr.toFixed(2)} kJ/mol  |  ⟨cosθ⟩ = ${langevin.toFixed(3)}`,
    stageSummaries: [
      {
        stageId: 'ion_analytical',
        label: 'POINT-DIPOLE',
        title: signNote,
        scientificExplanation: `U = ${uCurr.toFixed(2)} kJ/mol at εᵣ = ${epsR.toFixed(1)}, Langevin alignment ⟨cosθ⟩ = ${langevin.toFixed(3)}.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 04 · MULTI-CHARGE ELECTROSTATICS & EQUIPOTENTIAL FIELD
// ---------------------------------------------------------------------------
function solveModule04Electrostatics(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const nCharges = Math.max(2, Math.min(4, Math.round(Number(params.chargeCount ?? 2))));
  const sepM = Number(params.separationM ?? 0.4);
  const epsR = Math.max(1, Number(params.epsR ?? 1.0));
  const halfUnits = (sepM / 0.1) * 0.5; // 1 scene unit = 0.10 m

  const chargeVals = [
    Number(params.q1MicroC ?? 2.5),
    Number(params.q2MicroC ?? -2.0),
    Number(params.q3MicroC ?? 1.5),
    Number(params.q4MicroC ?? -1.5),
  ];

  const basePositions: Array<[number, number, number]> = [
    [-halfUnits, 0.45, 0],
    [halfUnits, 0.45, 0],
    [0, 0.45, -2.2],
    [0, 0.45, 2.2],
  ];

  const nodes = Array.from({ length: nCharges }, (_, idx) => {
    const qMicroC = chargeVals[idx];
    return {
      id: `phys_charge_${idx + 1}`,
      label: `q${idx + 1} = ${qMicroC >= 0 ? '+' : ''}${qMicroC.toFixed(2)} μC`,
      position: basePositions[idx],
      chargeMicroC: qMicroC,
      colorHex: qMicroC > 0 ? '#38BDF8' : qMicroC < 0 ? '#F59E0B' : '#94A3B8',
    };
  });

  const SCENE_TO_M = 0.1;
  const MIN_R = 0.05;
  const kEff = KE / epsR;
  let uTotalJ = 0;
  let f1MagN = 0;
  let minPairR = Infinity;
  let clampedAny = false;

  const netForceN: Array<[number, number]> = nodes.map(() => [0, 0]);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = (nodes[i].position[0] - nodes[j].position[0]) * SCENE_TO_M;
      const dz = (nodes[i].position[2] - nodes[j].position[2]) * SCENE_TO_M;
      const rawR = Math.hypot(dx, dz);
      if (rawR < MIN_R) clampedAny = true;
      const r = Math.max(MIN_R, rawR);
      if (r < minPairR) minPairR = r;

      const qi = nodes[i].chargeMicroC * 1e-6;
      const qj = nodes[j].chargeMicroC * 1e-6;
      const ux = rawR > 1e-6 ? dx / rawR : 1;
      const uz = rawR > 1e-6 ? dz / rawR : 0;

      const fSigned = (kEff * qi * qj) / (r * r);
      netForceN[i][0] += fSigned * ux;
      netForceN[i][1] += fSigned * uz;
      netForceN[j][0] -= fSigned * ux;
      netForceN[j][1] -= fSigned * uz;
      uTotalJ += (kEff * qi * qj) / r;
    }
  }
  f1MagN = Math.hypot(netForceN[0][0], netForceN[0][1]);

  // 28x28 scalar potential grid V(x, z) across x,z in [-4.5, +4.5] world units ([-0.45 m, +0.45 m])
  const cols = 28;
  const rows = 28;
  const sizeX = 9.0;
  const sizeZ = 9.0;
  const nNodes = nodes.length;
  const nodeXm = new Float64Array(nNodes);
  const nodeZm = new Float64Array(nNodes);
  const nodeKq = new Float64Array(nNodes);
  for (let i = 0; i < nNodes; i++) {
    nodeXm[i] = nodes[i].position[0] * SCENE_TO_M;
    nodeZm[i] = nodes[i].position[2] * SCENE_TO_M;
    nodeKq[i] = kEff * (nodes[i].chargeMicroC * 1e-6);
  }

  const gridValues = new Array<number>(rows * cols);
  let maxAbsV = 1;
  let gIdx = 0;
  for (let r = 0; r < rows; r++) {
    const zM = (-sizeZ * 0.5 + ((r + 0.5) / rows) * sizeZ) * SCENE_TO_M;
    for (let c = 0; c < cols; c++) {
      const xM = (-sizeX * 0.5 + ((c + 0.5) / cols) * sizeX) * SCENE_TO_M;
      let vSum = 0;
      for (let k = 0; k < nNodes; k++) {
        const dxM = xM - nodeXm[k];
        const dzM = zM - nodeZm[k];
        const rawDist = Math.sqrt(dxM * dxM + dzM * dzM);
        const distM = rawDist > MIN_R ? rawDist : MIN_R;
        vSum += nodeKq[k] / distM;
      }
      gridValues[gIdx++] = vSum;
      const absV = vSum >= 0 ? vSum : -vSum;
      if (absV > maxAbsV) maxAbsV = absV;
    }
  }

  // 1D cross-section along z = 0 for V(x) [kV] and |E(x)| [kV/m]
  const vProfilePts: P3ChartPoint[] = [];
  const eProfilePts: P3ChartPoint[] = [];
  const minR2 = MIN_R * MIN_R;
  for (let ix = -45; ix <= 45; ix += 1.5) {
    const xM = ix * 0.01;
    let v = 0;
    let ex = 0;
    let ez = 0;
    for (let k = 0; k < nNodes; k++) {
      const dx = xM - nodeXm[k];
      const dz = -nodeZm[k];
      const d2 = dx * dx + dz * dz;
      const r2 = d2 > minR2 ? d2 : minR2;
      const r = Math.sqrt(r2);
      const kq = nodeKq[k];
      v += kq / r;
      const coef = kq / (r2 * r);
      ex += coef * dx;
      ez += coef * dz;
    }
    const eMagKVm = Math.min(2500, Math.sqrt(ex * ex + ez * ez) / 1000);
    vProfilePts.push({ x: Number(xM.toFixed(3)), y: Number((v / 1000).toFixed(2)) });
    eProfilePts.push({ x: Number(xM.toFixed(3)), y: Number(eMagKVm.toFixed(2)) });
  }

  const outFlags = [...flags];
  if (clampedAny) {
    outFlags.push({
      level: 'warning',
      message: 'Pair separation below 0.050 m singularity threshold clamped to r_min = 0.050 m.',
    });
  }

  const charts: P3ChartSpec[] = [
    {
      id: 'elec_potential_profile',
      title: 'Electrostatic Potential Cross-Section V(x) along z = 0',
      subtitle: `Superposition of N=${nCharges} point charges (εᵣ = ${epsR.toFixed(1)}, singularity clamped at r ≥ 0.05 m)`,
      xLabel: 'Bench Coordinate x',
      xUnit: 'm',
      yLabel: 'Scalar Potential V(x, 0)',
      yUnit: 'kV',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'v_profile',
          label: 'Electric Potential V(x) [kV]',
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: vProfilePts,
        },
      ],
      referenceLines: [{ axis: 'y', value: 0, label: 'V = 0', colorHex: '#64748B' }],
    },
    {
      id: 'elec_field_profile',
      title: 'Electric Field Magnitude |E(x)| along z = 0',
      subtitle: 'Radial superposition |E(x, 0)| in kV·m⁻¹',
      xLabel: 'Bench Coordinate x',
      xUnit: 'm',
      yLabel: 'Field Magnitude |E|',
      yUnit: 'kV·m⁻¹',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'e_profile',
          label: '|E(x)| [kV·m⁻¹]',
          colorHex: '#F59E0B',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: eProfilePts,
        },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_04_electrostatics',
    paramsHash,
    startedMs,
    modelType: 'ANALYTICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: nodes.map((n) => n.label),
    units: 'm, μC, N, J, kV, kV·m⁻¹',
    initialConditions: `${nCharges} discrete charges in linear isotropic medium εᵣ = ${epsR.toFixed(1)}`,
    boundaryConditions: 'V(∞) = 0; minimum point-charge core clamped at r ≥ 0.050 m.',
    stateVariables: ['F_net_1_N', 'U_total_J', 'V_grid_V', 'E_field_Vm'],
    simulationMethod: 'Exact vector Coulomb superposition + 28×28 2D scalar potential field evaluation',
    outputData: [
      {
        key: 'f1_net_n',
        symbol: '|F₁|',
        name: 'Net Electrostatic Force on q₁',
        value: f1MagN === 0 ? 0 : Number(f1MagN.toPrecision(5)),
        unit: 'N',
        isCalculated: true,
        basisNote: `Exact vector sum from ${nCharges - 1} partner charge(s).`,
      },
      {
        key: 'u_total_j',
        symbol: 'U_tot',
        name: 'Total Assembly Potential Energy',
        value: uTotalJ === 0 ? 0 : Number(uTotalJ.toPrecision(5)),
        unit: 'J',
        isCalculated: true,
        basisNote: 'Sum over all unique pairs Σ_{i<j} k_e q_i q_j / (εᵣ r_ij).',
      },
      {
        key: 'v_origin_kv',
        symbol: 'V(0,0)',
        name: 'Potential at Bench Origin',
        value: Number(((vProfilePts[Math.floor(vProfilePts.length / 2)]?.y ?? 0)).toFixed(2)),
        unit: 'kV',
        isCalculated: true,
        basisNote: 'Scalar superposition at midpoint (x=0, z=0).',
      },
      {
        key: 'min_pair_r',
        symbol: 'r_min',
        name: 'Closest Charge Separation',
        value: Number(minPairR.toFixed(3)),
        unit: 'm',
        isCalculated: true,
        basisNote: clampedAny ? 'WARNING: clamped at 0.050 m.' : 'Inside physical bench window.',
      },
    ],
    visualizationStates: ['electric_field', 'energy_view', 'particle_interaction'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: clampedAny ? 'WARNING' : 'PASSED',
    knownLimitations: [
      'Assumes ideal stationary point charges without finite sphere induced polarization.',
      'Singularity core clamped at r = 0.050 m.',
    ],
    sceneOverlay: {
      moduleId: 'mod_04_electrostatics',
      activeView: view,
      charges: nodes,
      potentialPlane: {
        sizeX,
        sizeZ,
        yLevel: -0.55,
        cols,
        rows,
        values: gridValues,
        maxAbsValue: maxAbsV,
        unit: 'V',
      },
      distanceIndicators: [
        {
          from: nodes[0].position,
          to: nodes[1].position,
          label: `r₁₂ = ${sepM.toFixed(2)} m · U_tot = ${uTotalJ.toFixed(3)} J`,
          colorHex: '#38BDF8',
          dashed: true,
        },
      ],
    },
    flags: outFlags,
    equationText: `|F₁| = ${f1MagN.toFixed(3)} N  |  U_tot = ${uTotalJ.toFixed(3)} J  |  N = ${nCharges}, εᵣ = ${epsR.toFixed(1)}`,
    stageSummaries: [
      {
        stageId: 'elec_superpos',
        label: 'COULOMB SUPERPOSITION',
        title: `${nCharges}-Charge Field & Equipotential Grid`,
        scientificExplanation: `Net force on q₁ is ${f1MagN.toFixed(3)} N; system potential energy U_tot = ${uTotalJ.toFixed(3)} J.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 05 · MOLECULAR DIFFUSION & BROWNIAN MOTION (FICK PDE + 3D RW)
// ---------------------------------------------------------------------------
function solveModule05Diffusion(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const T = Number(params.temperatureK ?? 298.15);
  const etaMPaS = Number(params.viscosityMPaS ?? 0.89);
  const radiusNm = Number(params.radiusNm ?? 5.0);
  const nParticles = Math.max(20, Math.min(240, Math.round(Number(params.particleCount ?? 140))));
  const elapsedSec = Number(params.elapsedSec ?? 0.25);
  const seed = Number(params.seed ?? 42);

  const etaPas = etaMPaS * 1e-3;
  const aMeters = radiusNm * 1e-9;
  const D = (KB * T) / (6 * Math.PI * etaPas * aMeters); // m^2/s

  // Physical closed box length: L = 30 um -> halfExtent = 15 um = 1.5e-5 m
  // At D = 4.9e-11 m^2/s and t = 0.5 s, sqrt(2 D t) = 7.0 um (fits nicely inside +-15 um!)
  const boxHalfM = 1.5e-5; // 15 micrometers
  const boxWorldHalf = 2.6;
  const mToWorld = boxWorldHalf / boxHalfM;

  // 1) 1D Fick PDE finite-difference solver on M = 51 nodes in [-boxHalfM, +boxHalfM]
  const M = 51;
  const dx = (2 * boxHalfM) / (M - 1);
  // Enforce Fourier number Fo = D * dt_sub / dx^2 <= 0.35
  const maxStableDt = (0.35 * dx * dx) / Math.max(D, 1e-16);
  const subSteps = Math.max(10, Math.min(2500, Math.ceil(elapsedSec / maxStableDt)));
  const dtFick = elapsedSec / subSteps;
  const fo = (D * dtFick) / (dx * dx);

  let conc = new Float64Array(M);
  const midIdx = Math.floor(M / 2);
  // Narrow Gaussian/delta initial bolus centered at x=0, normalized so discrete integral sum(c)*dx = 1.0
  const initSigma = dx * 1.15;
  let sumC = 0;
  for (let i = 0; i < M; i++) {
    const x = -boxHalfM + i * dx;
    conc[i] = Math.exp(-(x * x) / (2 * initSigma * initSigma));
    sumC += conc[i];
  }
  for (let i = 0; i < M; i++) conc[i] /= sumC * dx; // normalized 1D PDF [m^-1]

  let nextConc = new Float64Array(M);
  for (let s = 0; s < subSteps; s++) {
    // Interior
    for (let i = 1; i < M - 1; i++) {
      nextConc[i] = conc[i] + fo * (conc[i + 1] - 2 * conc[i] + conc[i - 1]);
    }
    // Zero-flux Neumann boundaries (c[-1] = c[1] => dc/dx = 0)
    nextConc[0] = conc[0] + fo * (2 * conc[1] - 2 * conc[0]);
    nextConc[M - 1] = conc[M - 1] + fo * (2 * conc[M - 2] - 2 * conc[M - 1]);
    const swap = conc;
    conc = nextConc;
    nextConc = swap;
  }
  let massConservedIntegral = 0;
  for (let i = 0; i < M; i++) massConservedIntegral += conc[i] * dx;

  // 2) Seeded 3D Brownian Random Walk inside [-boxHalfM, +boxHalfM]^3
  const rng = createSeededRng(seed * 997 + Math.round(nParticles));
  const rwSteps = 30;
  const dtRw = elapsedSec / rwSteps;
  const sigmaStep = Math.sqrt(2 * D * dtRw);

  const px = new Float64Array(nParticles);
  const py = new Float64Array(nParticles);
  const pz = new Float64Array(nParticles);
  const ux = new Float64Array(nParticles); // unwrapped for true MSD
  const uy = new Float64Array(nParticles);
  const uz = new Float64Array(nParticles);

  for (let p = 0; p < nParticles; p++) {
    // Tight central bolus matching Fick initial variance
    const x0 = nextStandardNormal(rng) * initSigma;
    const y0 = nextStandardNormal(rng) * initSigma;
    const z0 = nextStandardNormal(rng) * initSigma;
    px[p] = x0;
    py[p] = y0;
    pz[p] = z0;
  }

  const msdSeriesRW: P3ChartPoint[] = [{ x: 0, y: 0 }];
  const msdSeriesTheory: P3ChartPoint[] = [{ x: 0, y: 0 }];
  const trails: Array<Array<[number, number, number]>> = Array.from({ length: Math.min(4, nParticles) }, (_, idx) => [
    [px[idx] * mToWorld, 0.25 + py[idx] * mToWorld, pz[idx] * mToWorld],
  ]);

  const reflect = (val: number, lim: number): number => {
    let v = val;
    while (v > lim || v < -lim) {
      if (v > lim) v = 2 * lim - v;
      if (v < -lim) v = -2 * lim - v;
    }
    return v;
  };

  for (let st = 1; st <= rwSteps; st++) {
    let msdSum = 0;
    for (let p = 0; p < nParticles; p++) {
      const dxp = nextStandardNormal(rng) * sigmaStep;
      const dyp = nextStandardNormal(rng) * sigmaStep;
      const dzp = nextStandardNormal(rng) * sigmaStep;
      ux[p] += dxp;
      uy[p] += dyp;
      uz[p] += dzp;
      px[p] = reflect(px[p] + dxp, boxHalfM);
      py[p] = reflect(py[p] + dyp, boxHalfM);
      pz[p] = reflect(pz[p] + dzp, boxHalfM);
      msdSum += ux[p] * ux[p] + uy[p] * uy[p] + uz[p] * uz[p];
    }
    const tCur = st * dtRw;
    const msdUm2 = (msdSum / nParticles) * 1e12;
    const theoryUm2 = 6 * D * tCur * 1e12;
    msdSeriesRW.push({ x: Number(tCur.toFixed(3)), y: Number(msdUm2.toFixed(2)) });
    msdSeriesTheory.push({ x: Number(tCur.toFixed(3)), y: Number(theoryUm2.toFixed(2)) });

    for (let ti = 0; ti < trails.length; ti++) {
      trails[ti].push([
        px[ti] * mToWorld,
        0.25 + py[ti] * mToWorld * 0.65,
        pz[ti] * mToWorld,
      ]);
    }
  }

  // Histogram of RW x positions vs Fick PDE curve (normalized PDF in um^-1)
  const bins = 17;
  const binWidthM = (2 * boxHalfM) / bins;
  const binCounts = new Array<number>(bins).fill(0);
  for (let p = 0; p < nParticles; p++) {
    const idx = Math.max(0, Math.min(bins - 1, Math.floor((px[p] + boxHalfM) / binWidthM)));
    binCounts[idx]++;
  }
  const rwHistPts: P3ChartPoint[] = binCounts.map((cnt, b) => {
    const xCenterUm = ((-boxHalfM + (b + 0.5) * binWidthM) * 1e6);
    const pdfUm = cnt / (nParticles * binWidthM * 1e6);
    return { x: Number(xCenterUm.toFixed(2)), y: Number(pdfUm.toFixed(4)) };
  });
  const fickPts: P3ChartPoint[] = Array.from({ length: M }, (_, i) => ({
    x: Number(((-boxHalfM + i * dx) * 1e6).toFixed(2)),
    y: Number((conc[i] * 1e-6).toFixed(4)),
  }));

  const msdFinalUm2 = msdSeriesRW[msdSeriesRW.length - 1].y;
  const msdTheoryFinalUm2 = 6 * D * elapsedSec * 1e12;

  const positions = new Array<[number, number, number]>(nParticles);
  const speedsNormalized = new Array<number>(nParticles);
  const normDenom = Math.sqrt(6 * D * elapsedSec) * 1.8 + 1e-12;
  for (let p = 0; p < nParticles; p++) {
    positions[p] = [
      px[p] * mToWorld,
      0.25 + py[p] * mToWorld * 0.65,
      pz[p] * mToWorld,
    ];
    const uxv = ux[p];
    const uyv = uy[p];
    const uzv = uz[p];
    const normSpd = Math.sqrt(uxv * uxv + uyv * uyv + uzv * uzv) / normDenom;
    speedsNormalized[p] = normSpd < 1 ? normSpd : 1;
  }

  const charts: P3ChartSpec[] = [
    {
      id: 'diff_conc_profile',
      title: `Spatial Density c(x, t=${elapsedSec.toFixed(2)} s): Fick PDE vs. Stochastic RW Histogram`,
      subtitle: `1D explicit FTCS (Fo=${fo.toFixed(3)} ≤ 0.35, mass integral=${massConservedIntegral.toFixed(4)}) vs N=${nParticles} walkers`,
      xLabel: 'Domain Position x',
      xUnit: 'μm',
      yLabel: 'Normalized Density c(x)',
      yUnit: 'μm⁻¹',
      modelBasis: 'NUMERICAL_MODEL',
      series: [
        {
          id: 'rw_hist',
          label: `Brownian RW Histogram (N=${nParticles})`,
          colorHex: '#38BDF8',
          style: 'bars',
          sourceTag: 'STOCHASTIC',
          points: rwHistPts,
        },
        {
          id: 'fick_pde',
          label: "Fick's 2nd Law PDE (∂c/∂t = D∂²c/∂x²)",
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: fickPts,
        },
      ],
    },
    {
      id: 'diff_msd_chart',
      title: 'Mean-Square Displacement ⟨Δr²(t)⟩ vs. Einstein 6Dt Law',
      subtitle: `Stokes–Einstein D = ${D.toExponential(3)} m²·s⁻¹ · Seed ${seed}`,
      xLabel: 'Elapsed Time t',
      xUnit: 's',
      yLabel: '3D MSD ⟨Δr²⟩',
      yUnit: 'μm²',
      modelBasis: 'STOCHASTIC_MODEL',
      series: [
        {
          id: 'msd_theory',
          label: 'Analytical 6Dt',
          colorHex: '#34D399',
          style: 'dashed',
          sourceTag: 'ANALYTICAL',
          points: msdSeriesTheory,
        },
        {
          id: 'msd_rw',
          label: `Simulated Ensemble (N=${nParticles})`,
          colorHex: '#F59E0B',
          style: 'solid',
          sourceTag: 'STOCHASTIC',
          points: msdSeriesRW,
        },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_05_diffusion',
    paramsHash,
    startedMs,
    modelType: 'NUMERICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: [`Spherical Brownian Solute (a=${radiusNm.toFixed(1)} nm)`, `Aqueous Medium (η=${etaMPaS.toFixed(2)} mPa·s)`],
    units: 'm²·s⁻¹, μm, μm², s',
    initialConditions: `Central bolus σ₀ = ${(initSigma * 1e6).toFixed(2)} μm at t = 0 s (${nParticles} conserved walkers)`,
    boundaryConditions: `Reflective closed walls at ±${(boxHalfM * 1e6).toFixed(0)} μm (RW) and zero-flux Neumann ∂c/∂x=0 (Fick PDE).`,
    stateVariables: ['D_m2_s', 'msd_um2', 'c_profile_x', 'particle_count_conserved'],
    simulationMethod: `Stokes–Einstein diffusivity + FTCS 1D Fick PDE (${subSteps} substeps, Fo=${fo.toFixed(3)}) + Seeded 3D Brownian Walk`,
    outputData: [
      {
        key: 'stokes_einstein_d',
        symbol: 'D',
        name: 'Stokes–Einstein Diffusivity',
        value: D.toExponential(3),
        unit: 'm²·s⁻¹',
        isCalculated: true,
        basisNote: `k_B T / (6πηa) at T=${T.toFixed(1)} K, η=${etaMPaS.toFixed(2)} mPa·s, a=${radiusNm.toFixed(1)} nm.`,
      },
      {
        key: 'msd_simulated',
        symbol: '⟨Δr²⟩_RW',
        name: 'Stochastic Ensemble 3D MSD',
        value: Number(msdFinalUm2.toFixed(2)),
        unit: 'μm²',
        isCalculated: true,
        basisNote: `Analytical 6Dt = ${msdTheoryFinalUm2.toFixed(2)} μm² (finite-N variance narrows as 1/√N).`,
      },
      {
        key: 'msd_theoretical',
        symbol: '6Dt',
        name: 'Theoretical 3D Diffusive MSD',
        value: Number(msdTheoryFinalUm2.toFixed(2)),
        unit: 'μm²',
        isCalculated: true,
        basisNote: 'Unbounded 3D diffusive scaling ⟨Δr²(t)⟩ = 6Dt.',
      },
      {
        key: 'conserved_walkers',
        symbol: 'N_box',
        name: 'Conserved Walkers / Mass Integral',
        value: `${positions.length} / ${massConservedIntegral.toFixed(4)}`,
        unit: 'count / norm',
        isCalculated: true,
        basisNote: 'Reflective box & Neumann PDE conserve particle count and normalized mass exactly.',
      },
    ],
    visualizationStates: ['diffusion_view', 'particle_interaction', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: 'PASSED',
    knownLimitations: [
      'Dilute non-interacting tracers (neglects hydrodynamic inter-particle coupling and electrostatic drift).',
      'Continuum Stokes drag assumes particle radius a >> solvent molecular size (~0.15 nm).',
    ],
    sceneOverlay: {
      moduleId: 'mod_05_diffusion',
      activeView: view,
      particleCloud: {
        boxHalfExtent: [boxWorldHalf, boxWorldHalf * 0.65, boxWorldHalf],
        positions,
        speedsNormalized,
        trails,
      },
    },
    flags,
    equationText: `D = ${D.toExponential(2)} m²/s  |  ⟨Δr²⟩_RW = ${msdFinalUm2.toFixed(1)} μm² (6Dt = ${msdTheoryFinalUm2.toFixed(1)} μm²)`,
    stageSummaries: [
      {
        stageId: 'diff_step',
        label: 'STOKES–EINSTEIN + FICK',
        title: `t = ${elapsedSec.toFixed(2)} s Spreading`,
        scientificExplanation: `RMS spread √(2Dt) = ${(Math.sqrt(2 * D * elapsedSec) * 1e6).toFixed(2)} μm with exact particle conservation N=${nParticles}.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 06 · THERMAL MOTION & MAXWELL–BOLTZMANN DISTRIBUTION
// ---------------------------------------------------------------------------
const THERMAL_SPECIES: Record<string, { label: string; molarMassGmol: number; tmK: number; tbK: number; note: string }> = {
  H2O: { label: 'H₂O', molarMassGmol: 18.015, tmK: 273.15, tbK: 373.15, note: '1 atm: Ice < 273.15 K < Liquid < 373.15 K < Vapor' },
  N2: { label: 'N₂', molarMassGmol: 28.013, tmK: 63.15, tbK: 77.36, note: '1 atm: Gas throughout 80–1200 K range' },
  CH4: { label: 'CH₄', molarMassGmol: 16.043, tmK: 90.69, tbK: 111.67, note: '1 atm: Solid < 90.7 K < Liquid < 111.7 K < Gas' },
  Ar: { label: 'Ar', molarMassGmol: 39.948, tmK: 83.8, tbK: 87.3, note: '1 atm: Noble gas monatomic benchmark (exact translational E_k)' },
  CO2: { label: 'CO₂', molarMassGmol: 44.01, tmK: 194.7, tbK: 194.7, note: '1 atm: Sublimes directly near 194.7 K (no 1 atm liquid)' },
};

function solveModule06Thermal(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const speciesKey = String(params.speciesKey ?? 'N2');
  const sp = THERMAL_SPECIES[speciesKey] ?? THERMAL_SPECIES.N2;
  const T = Number(params.temperatureK ?? 300);
  const seed = Number(params.seed ?? 7);

  const mKg = sp.molarMassGmol / (1000 * NA);
  const sigmaV = Math.sqrt((KB * T) / mKg);
  const vMp = Math.sqrt((2 * KB * T) / mKg);
  const vMean = Math.sqrt((8 * KB * T) / (Math.PI * mKg));
  const vRms = Math.sqrt((3 * KB * T) / mKg);
  const meanEkJ = 1.5 * KB * T;
  const meanEkKJmol = (meanEkJ * NA) / 1000;

  // Exact analytical Maxwell-Boltzmann PDF f(v) [s/m]
  const vMax = Math.max(1200, vRms * 2.7);
  const mbCurve: P3ChartPoint[] = [];
  const coef = 4 * Math.PI * Math.pow(mKg / (2 * Math.PI * KB * T), 1.5);
  let cdfCheck = 0;
  const dv = vMax / 80;
  for (let i = 0; i <= 80; i++) {
    const v = i * dv;
    const fv = coef * v * v * Math.exp(-(mKg * v * v) / (2 * KB * T));
    mbCurve.push({ x: Number(v.toFixed(1)), y: Number((fv * 1e3).toFixed(4)) }); // scaled in 10^-3 s/m for readability
    if (i > 0) cdfCheck += fv * dv;
  }

  // Deterministic 150-particle Gaussian velocity sample
  const nSample = 150;
  const rng = createSeededRng(seed * 131 + Math.round(T));
  const speeds: number[] = [];
  const positions: Array<[number, number, number]> = [];
  const speedsNormalized: number[] = [];
  for (let i = 0; i < nSample; i++) {
    const vx = nextStandardNormal(rng) * sigmaV;
    const vy = nextStandardNormal(rng) * sigmaV;
    const vz = nextStandardNormal(rng) * sigmaV;
    const spd = Math.hypot(vx, vy, vz);
    speeds.push(spd);
    positions.push([
      (rng() - 0.5) * 4.4,
      0.25 + (rng() - 0.5) * 2.4,
      (rng() - 0.5) * 4.4,
    ]);
    speedsNormalized.push(Math.min(1, spd / (vRms * 1.9)));
  }

  const bins = 18;
  const binW = vMax / bins;
  const histCounts = new Array<number>(bins).fill(0);
  for (const s of speeds) {
    const bi = Math.max(0, Math.min(bins - 1, Math.floor(s / binW)));
    histCounts[bi]++;
  }
  const histPts: P3ChartPoint[] = histCounts.map((c, b) => ({
    x: Number(((b + 0.5) * binW).toFixed(1)),
    y: Number(((c / (nSample * binW)) * 1e3).toFixed(4)),
  }));

  const phaseRegime =
    speciesKey === 'CO2'
      ? T < sp.tmK
        ? 'Solid CO₂ (Dry Ice)'
        : 'Gas (CO₂, 1 atm)'
      : T < sp.tmK
        ? 'Solid Regime (Ref. 1 atm)'
        : T < sp.tbK
          ? 'Liquid Regime (Ref. 1 atm)'
          : 'Gas / Vapor Regime (Ref. 1 atm)';

  const charts: P3ChartSpec[] = [
    {
      id: 'thermal_mb_pdf',
      title: `Maxwell–Boltzmann Speed Distribution f(v) — ${sp.label} at ${T.toFixed(0)} K`,
      subtitle: `Numerical PDF normalization ∫f(v)dv = ${cdfCheck.toFixed(4)} · v_mp=${vMp.toFixed(0)}, v̄=${vMean.toFixed(0)}, v_rms=${vRms.toFixed(0)} m/s`,
      xLabel: 'Molecular Speed v',
      xUnit: 'm·s⁻¹',
      yLabel: 'Probability Density f(v)',
      yUnit: '10⁻³ s·m⁻¹',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'mb_hist',
          label: `Seeded Sample Histogram (N=${nSample})`,
          colorHex: '#38BDF8',
          style: 'bars',
          sourceTag: 'STOCHASTIC',
          points: histPts,
        },
        {
          id: 'mb_exact',
          label: 'Exact Maxwell–Boltzmann f(v)',
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: mbCurve,
        },
      ],
      referenceLines: [
        { axis: 'x', value: Number(vMp.toFixed(1)), label: `v_mp=${vMp.toFixed(0)}`, colorHex: '#34D399' },
        { axis: 'x', value: Number(vRms.toFixed(1)), label: `v_rms=${vRms.toFixed(0)}`, colorHex: '#F59E0B' },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_06_thermal',
    paramsHash,
    startedMs,
    modelType: 'STOCHASTIC_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: [`${sp.label} (M = ${sp.molarMassGmol} g/mol)`],
    units: 'K, m·s⁻¹, J, kJ·mol⁻¹',
    initialConditions: `Ideal Maxwellian thermal ensemble at T = ${T.toFixed(1)} K (N = ${nSample} velocity samples)`,
    boundaryConditions: '3D ideal kinetic velocity distribution; phase boundaries from NIST 1 atm reference table.',
    stateVariables: ['v_mp_ms', 'v_mean_ms', 'v_rms_ms', 'mean_Ek_J', 'phase_regime_ref'],
    simulationMethod: 'Exact Maxwell–Boltzmann PDF + Box-Muller seeded 3D Cartesian velocity sampling',
    outputData: [
      {
        key: 'mean_ek_kjmol',
        symbol: '⟨E_k⟩',
        name: 'Mean Translational Kinetic Energy',
        value: Number(meanEkKJmol.toFixed(3)),
        unit: 'kJ·mol⁻¹',
        isCalculated: true,
        basisNote: `Exact (3/2)RT = ${meanEkKJmol.toFixed(3)} kJ·mol⁻¹ (${meanEkJ.toExponential(3)} J/molecule).`,
      },
      {
        key: 'v_mp_vmean_vrms',
        symbol: 'v_mp / v̄ / v_rms',
        name: 'Characteristic Thermal Speeds',
        value: `${vMp.toFixed(0)} / ${vMean.toFixed(0)} / ${vRms.toFixed(0)}`,
        unit: 'm·s⁻¹',
        isCalculated: true,
        basisNote: 'Follows exact ratio 1 : 1.128 : 1.225.',
      },
      {
        key: 'phase_regime_ref',
        symbol: 'Phase (1 atm)',
        name: 'Macroscopic Phase Reference (Conceptual)',
        value: phaseRegime,
        unit: '1 atm ref',
        isCalculated: false,
        basisNote: `${sp.note}. Phase regime is a reference lookup, NOT simulated atomistic melting MD.`,
      },
    ],
    visualizationStates: ['particle_interaction', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: 'PASSED',
    knownLimitations: [
      'Kinetic speed formula models classical ideal-gas translational motion.',
      'Phase regime indicator uses NIST 1 atm reference thresholds conceptually rather than simulating liquid/solid nucleation.',
    ],
    sceneOverlay: {
      moduleId: 'mod_06_thermal',
      activeView: view,
      particleCloud: {
        boxHalfExtent: [2.4, 1.4, 2.4],
        positions,
        speedsNormalized,
      },
    },
    flags,
    equationText: `⟨E_k⟩ = (3/2)k_B T = ${meanEkKJmol.toFixed(2)} kJ/mol  |  v_rms = ${vRms.toFixed(0)} m/s (${sp.label})`,
    stageSummaries: [
      {
        stageId: 'th_mb',
        label: 'MAXWELL–BOLTZMANN',
        title: `${sp.label} @ ${T.toFixed(0)} K`,
        scientificExplanation: `v_mp = ${vMp.toFixed(0)} m/s, v_rms = ${vRms.toFixed(0)} m/s; ${phaseRegime}.`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 07 · HEAT TRANSFER (1D FOURIER CONDUCTION PDE)
// ---------------------------------------------------------------------------
const THERMAL_MATERIALS: Record<string, { label: string; k: number; rho: number; cp: number }> = {
  Cu: { label: 'Copper (Cu)', k: 401, rho: 8960, cp: 385 },
  Al: { label: 'Aluminum (Al)', k: 237, rho: 2700, cp: 897 },
  Fe: { label: 'Iron (Fe)', k: 80.2, rho: 7874, cp: 449 },
  SiO2: { label: 'Fused Silica (SiO₂)', k: 1.38, rho: 2203, cp: 740 },
  H2O: { label: 'Water (stagnant liquid)', k: 0.606, rho: 997, cp: 4184 },
};

function solveModule07HeatTransfer(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const matKey = String(params.materialKey ?? 'Cu');
  const mat = THERMAL_MATERIALS[matKey] ?? THERMAL_MATERIALS.Cu;
  const bcMode = String(params.boundaryMode ?? 'dirichlet_fixed');
  const initProf = String(params.initialProfile ?? 'step');
  const tLeft = Number(params.leftTempK ?? 380);
  const tRight = Number(params.rightTempK ?? 290);
  const elapsedSec = Number(params.elapsedSec ?? 35);

  const alpha = mat.k / (mat.rho * mat.cp); // thermal diffusivity m^2/s
  const L = 0.20; // 20 cm rod
  const M = 41;
  const dx = L / (M - 1);

  const maxStableDt = (0.35 * dx * dx) / Math.max(alpha, 1e-12);
  const subSteps = Math.max(15, Math.min(8000, Math.ceil(elapsedSec / maxStableDt)));
  const dt = elapsedSec / subSteps;
  const fo = (alpha * dt) / (dx * dx);

  let temp = new Float64Array(M);
  let nextTemp = new Float64Array(M);
  const tMidInit = 0.5 * (tLeft + tRight);
  const amp = Math.abs(tLeft - tRight) + 20;

  for (let i = 0; i < M; i++) {
    const xFrac = i / (M - 1);
    if (initProf === 'gaussian_pulse') {
      const z = (xFrac - 0.5) / 0.14;
      temp[i] = tRight + amp * Math.exp(-0.5 * z * z);
    } else {
      temp[i] = xFrac < 0.5 ? tLeft : tRight;
    }
  }
  if (bcMode === 'dirichlet_fixed') {
    temp[0] = tLeft;
    temp[M - 1] = tRight;
  }

  let initialEnergyAvgK = 0;
  for (let i = 0; i < M; i++) initialEnergyAvgK += temp[i] / M;

  const midHistPts: P3ChartPoint[] = [{ x: 0, y: Number(temp[Math.floor(M / 2)].toFixed(2)) }];
  const sampleStride = Math.max(1, Math.floor(subSteps / 30));

  for (let s = 1; s <= subSteps; s++) {
    for (let i = 1; i < M - 1; i++) {
      nextTemp[i] = temp[i] + fo * (temp[i + 1] - 2 * temp[i] + temp[i - 1]);
    }
    if (bcMode === 'dirichlet_fixed') {
      nextTemp[0] = tLeft;
      nextTemp[M - 1] = tRight;
    } else {
      // Zero-flux insulated boundaries
      nextTemp[0] = temp[0] + fo * (2 * temp[1] - 2 * temp[0]);
      nextTemp[M - 1] = temp[M - 1] + fo * (2 * temp[M - 2] - 2 * temp[M - 1]);
    }
    const swapT = temp;
    temp = nextTemp;
    nextTemp = swapT;
    if (s % sampleStride === 0 || s === subSteps) {
      midHistPts.push({
        x: Number((s * dt).toFixed(2)),
        y: Number(temp[Math.floor(M / 2)].toFixed(2)),
      });
    }
  }

  let finalEnergyAvgK = 0;
  for (let i = 0; i < M; i++) finalEnergyAvgK += temp[i] / M;

  const spatialPts: P3ChartPoint[] = [];
  const steadyPts: P3ChartPoint[] = [];
  const nodeTemps: number[] = [];
  let minT = Infinity;
  let maxT = -Infinity;
  for (let i = 0; i < M; i++) {
    const xCm = ((i * dx) * 100);
    const val = temp[i];
    if (val < minT) minT = val;
    if (val > maxT) maxT = val;
    nodeTemps.push(val);
    spatialPts.push({ x: Number(xCm.toFixed(2)), y: Number(val.toFixed(2)) });
    steadyPts.push({
      x: Number(xCm.toFixed(2)),
      y: Number((bcMode === 'dirichlet_fixed' ? tLeft + (tRight - tLeft) * (i / (M - 1)) : initialEnergyAvgK).toFixed(2)),
    });
  }

  // Midpoint conductive heat flux q = -k * dT/dx
  const midI = Math.floor(M / 2);
  const dTdx = (temp[midI + 1] - temp[midI - 1]) / (2 * dx);
  const qMidWm2 = -mat.k * dTdx;

  const charts: P3ChartSpec[] = [
    {
      id: 'heat_spatial_profile',
      title: `1D Temperature Profile T(x, t=${elapsedSec.toFixed(0)} s) — ${mat.label}`,
      subtitle: `FTCS solver (${subSteps} substeps, Fo=${fo.toFixed(3)}) vs. t→∞ steady-state limit`,
      xLabel: 'Rod Position x',
      xUnit: 'cm',
      yLabel: 'Temperature T',
      yUnit: 'K',
      modelBasis: 'NUMERICAL_MODEL',
      series: [
        {
          id: 't_now',
          label: `T(x, ${elapsedSec.toFixed(0)} s)`,
          colorHex: '#F59E0B',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: spatialPts,
        },
        {
          id: 't_steady',
          label: bcMode === 'dirichlet_fixed' ? 'Steady-State Linear T_ss(x)' : 'Adiabatic Equilibrium Mean T',
          colorHex: '#34D399',
          style: 'dashed',
          sourceTag: 'ANALYTICAL',
          points: steadyPts,
        },
      ],
    },
    {
      id: 'heat_mid_history',
      title: 'Rod Midpoint Temperature Evolution T(L/2, t)',
      subtitle: `Thermal diffusivity α = ${alpha.toExponential(2)} m²·s⁻¹ · τ_diff = L²/α = ${((L * L) / alpha).toFixed(1)} s`,
      xLabel: 'Time t',
      xUnit: 's',
      yLabel: 'Midpoint T(L/2)',
      yUnit: 'K',
      modelBasis: 'NUMERICAL_MODEL',
      series: [
        {
          id: 't_mid_hist',
          label: 'T(x=10 cm, t)',
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: midHistPts,
        },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_07_heat_transfer',
    paramsHash,
    startedMs,
    modelType: 'NUMERICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: [`${mat.label} Rod (L = 20 cm)`],
    units: 'K, cm, s, W·m⁻², m²·s⁻¹',
    initialConditions: `${initProf === 'step' ? `Step ${tLeft} K / ${tRight} K` : `Central pulse above ${tRight} K`} on L = 0.20 m`,
    boundaryConditions: bcMode === 'dirichlet_fixed' ? `Fixed ends T(0)=${tLeft} K, T(L)=${tRight} K` : 'Adiabatic zero-flux insulated ends (∂T/∂x = 0)',
    stateVariables: ['T_profile_K', 'q_flux_Wm2', 'alpha_m2_s', 'T_mean_K'],
    simulationMethod: `Explicit 1D Fourier Finite-Difference PDE (Fo=${fo.toFixed(3)} ≤ 0.35 stability enforced)`,
    outputData: [
      {
        key: 'thermal_diffusivity',
        symbol: 'α',
        name: 'Thermal Diffusivity k/(ρc_p)',
        value: alpha.toExponential(3),
        unit: 'm²·s⁻¹',
        isCalculated: true,
        basisNote: `${mat.label}: k=${mat.k} W/m·K, ρ=${mat.rho} kg/m³, c_p=${mat.cp} J/kg·K.`,
      },
      {
        key: 'midpoint_temp',
        symbol: 'T(L/2)',
        name: 'Rod Center Temperature',
        value: Number(temp[midI].toFixed(2)),
        unit: 'K',
        isCalculated: true,
        basisNote: `Mean rod temperature = ${finalEnergyAvgK.toFixed(2)} K (init ${initialEnergyAvgK.toFixed(2)} K).`,
      },
      {
        key: 'midpoint_flux',
        symbol: 'q(L/2)',
        name: 'Fourier Conductive Heat Flux',
        value: Number(qMidWm2.toFixed(0)),
        unit: 'W·m⁻²',
        isCalculated: true,
        basisNote: 'q = −k(∂T/∂x); positive flows left → right.',
      },
    ],
    visualizationStates: ['temperature_field', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: 'PASSED',
    knownLimitations: [
      '1D conduction model assumes constant k, ρ, c_p and negligible radiative/convective surface heat losses.',
    ],
    sceneOverlay: {
      moduleId: 'mod_07_heat_transfer',
      activeView: view,
      thermalBar: {
        lengthWorld: 6.4,
        nodeTemperaturesK: nodeTemps,
        minTempK: Math.min(tLeft, tRight, minT),
        maxTempK: Math.max(tLeft, tRight, maxT),
        fluxDirectionSign: Math.abs(qMidWm2) < 1 ? 0 : qMidWm2 > 0 ? 1 : -1,
        fluxMagnitudeWm2: Math.abs(qMidWm2),
      },
    },
    flags,
    equationText: `T(L/2, ${elapsedSec.toFixed(0)}s) = ${temp[midI].toFixed(1)} K  |  q = ${qMidWm2.toFixed(0)} W·m⁻² (${mat.label})`,
    stageSummaries: [
      {
        stageId: 'heat_pde',
        label: '1D FOURIER PDE',
        title: `${mat.label} @ ${elapsedSec.toFixed(0)} s`,
        scientificExplanation: `α = ${alpha.toExponential(2)} m²/s; heat flux q = ${qMidWm2.toFixed(0)} W/m².`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// MODULE 08 · SURFACE ADSORPTION (LANGMUIR ISOTHERM + 10x10 LATTICE)
// ---------------------------------------------------------------------------
function solveModule08Adsorption(
  params: P3ParameterMap,
  flags: P3ValidationFlag[],
  view: P3VisualViewId,
  paramsHash: string,
  startedMs: number
): P3SimulationResult {
  const pressureBar = Number(params.pressureBar ?? 1.5);
  const kAds298 = Number(params.kAds298 ?? 1.2);
  const enthalpyKJmol = Number(params.enthalpyKJmol ?? -28);
  const T = Number(params.temperatureK ?? 298.15);
  const seed = Number(params.seed ?? 19);

  // van 't Hoff scaling of equilibrium constant K_ads(T)
  const dHJmol = enthalpyKJmol * 1000;
  const kAdsT = kAds298 * Math.exp((-dHJmol / R_GAS) * (1 / T - 1 / T0_STD));
  const thetaEq = (kAdsT * pressureBar) / (1 + kAdsT * pressureBar);

  // Isotherm curve theta(P) from 0 to 10 bar
  const isothermPts: P3ChartPoint[] = [];
  for (let p = 0; p <= 10.01; p += 0.25) {
    const th = (kAdsT * p) / (1 + kAdsT * p);
    isothermPts.push({ x: Number(p.toFixed(2)), y: Number(th.toFixed(4)) });
  }

  // Seeded 10x10 lattice kinetic Markov simulation approaching theta_eq
  const rows = 10;
  const cols = 10;
  const totalSites = rows * cols;
  const lattice = new Array<number>(totalSites).fill(0);
  const rng = createSeededRng(seed * 409 + Math.round(pressureBar * 100));

  const kOn = kAdsT * pressureBar; // dimensionless normalized to k_off = 1
  const kOff = 1.0;
  const relaxationSeries: P3ChartPoint[] = [{ x: 0, y: 0 }];
  const exactKineticSeries: P3ChartPoint[] = [{ x: 0, y: 0 }];
  const tauMax = 4.0;
  const nSweeps = 40;
  const dtSweep = tauMax / nSweeps;
  const pOccupy = Math.min(0.95, kOn * dtSweep);
  const pDesorb = Math.min(0.95, kOff * dtSweep);

  for (let sw = 1; sw <= nSweeps; sw++) {
    let occCount = 0;
    for (let s = 0; s < totalSites; s++) {
      if (lattice[s] === 0) {
        if (rng() < pOccupy) lattice[s] = 1;
      } else {
        if (rng() < pDesorb) lattice[s] = 0;
      }
      if (lattice[s] === 1) occCount++;
    }
    const tNorm = sw * dtSweep;
    relaxationSeries.push({ x: Number(tNorm.toFixed(2)), y: Number((occCount / totalSites).toFixed(3)) });
    exactKineticSeries.push({
      x: Number(tNorm.toFixed(2)),
      y: Number((thetaEq * (1 - Math.exp(-(kOn + kOff) * tNorm))).toFixed(3)),
    });
  }

  const finalOcc = lattice.reduce((a, b) => a + b, 0);
  const thetaLattice = finalOcc / totalSites;

  const charts: P3ChartSpec[] = [
    {
      id: 'langmuir_isotherm',
      title: `Langmuir Monolayer Isotherm θ(P) at T = ${T.toFixed(0)} K`,
      subtitle: `K_ads(T) = ${kAdsT.toFixed(3)} bar⁻¹ (ΔH_ads = ${enthalpyKJmol} kJ/mol) · Strictly bounded 0 ≤ θ < 1`,
      xLabel: 'Adsorbate Partial Pressure P',
      xUnit: 'bar',
      yLabel: 'Fractional Coverage θ',
      yUnit: 'dimless',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [
        {
          id: 'theta_iso',
          label: 'Langmuir θ(P) = K_ads·P / (1 + K_ads·P)',
          colorHex: '#22D3EE',
          style: 'solid',
          sourceTag: 'ANALYTICAL',
          points: isothermPts,
        },
      ],
      markers: [
        {
          id: 'curr_p',
          x: Number(pressureBar.toFixed(2)),
          y: Number(thetaEq.toFixed(4)),
          label: `θ_eq = ${thetaEq.toFixed(3)}`,
          colorHex: '#34D399',
        },
      ],
      referenceLines: [{ axis: 'y', value: 1.0, label: 'Monolayer Limit θ = 1', colorHex: '#F59E0B' }],
    },
    {
      id: 'lattice_relaxation',
      title: '10×10 Surface Lattice Kinetic Relaxation θ(τ)',
      subtitle: `Stochastic 100-site Markov occupancy (θ_lattice = ${thetaLattice.toFixed(2)}) vs. mean-field ODE`,
      xLabel: 'Dimensionless Time τ = k_off·t',
      xUnit: 'dimless',
      yLabel: 'Occupied Fraction θ(τ)',
      yUnit: 'dimless',
      modelBasis: 'STOCHASTIC_MODEL',
      series: [
        {
          id: 'exact_ode',
          label: 'Mean-Field Analytical θ(τ)',
          colorHex: '#34D399',
          style: 'dashed',
          sourceTag: 'ANALYTICAL',
          points: exactKineticSeries,
        },
        {
          id: 'lattice_sim',
          label: `10×10 Stochastic Lattice (seed ${seed})`,
          colorHex: '#38BDF8',
          style: 'solid',
          sourceTag: 'STOCHASTIC',
          points: relaxationSeries,
        },
      ],
    },
  ];

  return makeResult({
    moduleId: 'mod_08_adsorption',
    paramsHash,
    startedMs,
    modelType: 'ANALYTICAL_MODEL',
    modelVersion: '1.0.0',
    requiredEntities: ['Uniform 10×10 Solid Substrate Lattice', 'Monolayer Gas Adsorbate'],
    units: 'bar, K, bar⁻¹, kJ·mol⁻¹, dimless',
    initialConditions: 'Clean bare 10×10 lattice (θ(0) = 0) exposed to constant bulk pressure P',
    boundaryConditions: 'Strictly monolayer (θ < 1), energetically uniform non-interacting sites.',
    stateVariables: ['K_ads_T', 'theta_eq', 'theta_lattice', 'occupied_sites'],
    simulationMethod: 'Exact Langmuir isotherm + van ’t Hoff T-scaling + 100-site Markov lattice kinetics',
    outputData: [
      {
        key: 'theta_eq',
        symbol: 'θ_eq',
        name: 'Analytical Langmuir Coverage',
        value: Number(thetaEq.toFixed(4)),
        unit: 'fraction (0..1)',
        isCalculated: true,
        basisNote: 'Exact K_ads(T)·P / (1 + K_ads(T)·P); approaches 1 asymptotically without multilayer stacking.',
      },
      {
        key: 'theta_lattice',
        symbol: 'θ_lattice',
        name: '10×10 Lattice Occupied Fraction',
        value: `${thetaLattice.toFixed(2)} (${finalOcc}/100 sites)`,
        unit: 'sites',
        isCalculated: true,
        basisNote: `Deterministic stochastic realization with seed ${seed}.`,
      },
      {
        key: 'k_ads_t',
        symbol: 'K_ads(T)',
        name: 'Temperature-Adjusted Affinity',
        value: Number(kAdsT.toFixed(4)),
        unit: 'bar⁻¹',
        isCalculated: true,
        basisNote: `van ’t Hoff from K₀ = ${kAds298.toFixed(2)} bar⁻¹ at ΔH_ads = ${enthalpyKJmol} kJ·mol⁻¹.`,
      },
    ],
    visualizationStates: ['surface_interaction', 'energy_view'],
    analysisData: charts,
    accuracyLevel: 'COMPUTED',
    validationStatus: 'PASSED',
    knownLimitations: [
      'Langmuir model strictly enforces monolayer saturation (θ ≤ 1); multilayer condensation requires BET theory.',
      'Assumes uniform binding enthalpy with zero lateral adsorbate–adsorbate interactions.',
    ],
    sceneOverlay: {
      moduleId: 'mod_08_adsorption',
      activeView: view,
      surfaceLattice: {
        rows,
        cols,
        occupied: lattice,
        coverageFraction: thetaLattice,
        substrateColorHex: '#1E293B',
        adsorbateColorHex: '#22D3EE',
      },
    },
    flags,
    equationText: `θ_eq = ${thetaEq.toFixed(3)}  |  10×10 Lattice: ${finalOcc}/100 sites  |  K_ads(${T.toFixed(0)}K) = ${kAdsT.toFixed(3)} bar⁻¹`,
    stageSummaries: [
      {
        stageId: 'ads_eq',
        label: 'LANGMUIR MONOLAYER',
        title: `Coverage θ = ${(thetaEq * 100).toFixed(1)}%`,
        scientificExplanation: `At P = ${pressureBar.toFixed(2)} bar and T = ${T.toFixed(0)} K, Langmuir predicts θ = ${thetaEq.toFixed(3)} (${finalOcc}/100 lattice sites occupied).`,
        isConceptualTransition: false,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// PUBLIC SOLVER DISPATCHER
// ---------------------------------------------------------------------------
export function runP3Simulation(
  moduleId: P3ModuleId,
  rawParams: Partial<P3ParameterMap> = {},
  requestedView?: P3VisualViewId
): P3SimulationResult {
  const startedMs = performance.now();
  const mod = PHYSICAL_MODULES_BY_ID.get(moduleId);
  if (!mod) {
    throw new Error(`Unknown P3 physical interaction module: ${moduleId}`);
  }

  const { params, flags } = sanitizeAndValidateP3Params(moduleId, rawParams);
  const view: P3VisualViewId =
    requestedView && mod.supportedViews.includes(requestedView) ? requestedView : mod.defaultView;
  const paramsHash = hashP3Params(moduleId, params) + `@view=${view}`;

  switch (moduleId) {
    case 'mod_01_hbond':
      return solveModule01HBond(params, flags, view, paramsHash, startedMs);
    case 'mod_02_imf':
      return solveModule02Imf(params, flags, view, paramsHash, startedMs);
    case 'mod_03_ion_dipole':
      return solveModule03IonDipole(params, flags, view, paramsHash, startedMs);
    case 'mod_04_electrostatics':
      return solveModule04Electrostatics(params, flags, view, paramsHash, startedMs);
    case 'mod_05_diffusion':
      return solveModule05Diffusion(params, flags, view, paramsHash, startedMs);
    case 'mod_06_thermal':
      return solveModule06Thermal(params, flags, view, paramsHash, startedMs);
    case 'mod_07_heat_transfer':
      return solveModule07HeatTransfer(params, flags, view, paramsHash, startedMs);
    case 'mod_08_adsorption':
      return solveModule08Adsorption(params, flags, view, paramsHash, startedMs);
  }
}
