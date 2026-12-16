import { SCIENTIFIC_CONSTANTS_BY_ID } from '../constantsRegistry.ts';
import type { ValidationCheckStatus, ValidationQualityStatus } from '../types.ts';
import type {
  CalculatedVariableReadout,
  LabFieldOverlay,
  LabInteractionLink,
  LabMacroscopicState,
  LabParameterValue,
  LabSceneObject,
  LabScientificState,
  ModelAdapterKind,
} from './types.ts';

export interface ModelAdapterInput {
  progress: number; // 0..1
  stageIndex: number;
  stageId: string;
  objects: Record<string, LabSceneObject>;
  objectOrder: string[];
  parameters: Record<string, LabParameterValue>;
}

export interface ModelAdapterEvaluation {
  ok: boolean;
  validationStatus: ValidationCheckStatus;
  errorMessage?: string;
  objectTransforms: Record<
    string,
    {
      position?: [number, number, number];
      rotationEuler?: [number, number, number];
      visible?: boolean;
      chargeCoulombs?: number;
      showHydrationShell?: boolean;
    }
  >;
  interactionLinks: LabInteractionLink[];
  fieldOverlay: LabFieldOverlay;
  macroscopicState?: Partial<LabMacroscopicState>;
  calculatedVariables: CalculatedVariableReadout[];
  activeEquationText?: string;
}

export interface LaboratoryModelAdapter {
  adapterId: string;
  adapterKind: ModelAdapterKind;
  displayName: string;
  implementedInP2: boolean;
  inputRequirements: string[];
  supportedStateVariables: string[];
  outputDataDescription: string;
  timeDependence: 'none' | 'parametric_stage' | 'analytical_parametric' | 'future_ode_integrator';
  accuracyLevel: ValidationQualityStatus;
  validationStatus: ValidationCheckStatus;
  knownLimitations: string[];
  validateInput: (input: ModelAdapterInput) => { ok: boolean; errors: string[] };
  evaluate: (input: ModelAdapterInput) => ModelAdapterEvaluation;
}

const EPSILON_0 = SCIENTIFIC_CONSTANTS_BY_ID.get('const_eps0')?.value ?? 8.8541878188e-12;
const PI = Math.PI;
const COULOMB_K = SCIENTIFIC_CONSTANTS_BY_ID.get('const_ke')?.value ?? 1 / (4 * PI * EPSILON_0);

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

function validateBasicInput(input: ModelAdapterInput): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Number.isFinite(input.progress) || input.progress < 0 || input.progress > 1) {
    errors.push('Timeline progress must be a finite number in [0, 1].');
  }
  if (!input.objects || typeof input.objects !== 'object') {
    errors.push('Missing objects map for adapter evaluation.');
  }
  return { ok: errors.length === 0, errors };
}

export const STATIC_MODEL_ADAPTER: LaboratoryModelAdapter = {
  adapterId: 'adapter_static_molecule',
  adapterKind: 'STATIC_MODEL_ADAPTER',
  displayName: 'Static Structural Geometry Adapter',
  implementedInP2: true,
  inputRequirements: ['Verified molecular coordinates & covalent bond topology'],
  supportedStateVariables: ['atomCoordinatesAngstrom', 'bondOrders', 'molecularFormula', 'formalCharge'],
  outputDataDescription: 'Preserves validated equilibrium 3D coordinates without fabricating dynamic trajectories.',
  timeDependence: 'none',
  accuracyLevel: 'REFERENCE',
  validationStatus: 'PASSED',
  knownLimitations: [
    'Does not compute thermal vibrations, bond stretching dynamics, or solvent interactions.',
    'Atom sphere radii in Ball-and-Stick mode are scaled for visual clarity rather than exact Bohr radii.',
  ],
  validateInput: validateBasicInput,
  evaluate: (input) => {
    const check = validateBasicInput(input);
    if (!check.ok) {
      return {
        ok: false,
        validationStatus: 'FAILED',
        errorMessage: check.errors.join(' '),
        objectTransforms: {},
        interactionLinks: [],
        fieldOverlay: {
          available: false,
          source: 'NONE',
          summary: 'Invalid input state.',
          vectors: [],
          potentialEnergyJ: null,
          forceMagnitudeN: null,
        },
        calculatedVariables: [],
      };
    }

    const molCount = input.objectOrder.filter((id) => input.objects[id]?.kind === 'molecular').length;
    return {
      ok: true,
      validationStatus: 'PASSED',
      objectTransforms: {},
      interactionLinks: [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'Static structural inspection mode; no external force or potential field model is active.',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      calculatedVariables: [
        {
          key: 'active_molecules',
          symbol: 'N_mol',
          name: 'Loaded Molecular Structures',
          value: molCount,
          unit: 'count',
          isCalculated: true,
          assumptions: 'Direct count from loaded ChemLab verified records.',
        },
      ],
    };
  },
};

export const ANALYTICAL_COULOMB_ADAPTER: LaboratoryModelAdapter = {
  adapterId: 'adapter_analytical_coulomb',
  adapterKind: 'ANALYTICAL_MODEL_ADAPTER',
  displayName: 'Analytical Coulomb Electrostatic Adapter (SI)',
  implementedInP2: true,
  inputRequirements: ['Two charged physical bodies (q1, q2 in μC)', '3D coordinates (scene scale 1 unit = 0.10 m)', 'Relative permittivity ε_r'],
  supportedStateVariables: ['r_meters', 'F_coulomb_N', 'U_electrostatic_J', 'E_field_Vm'],
  outputDataDescription: 'Exact analytical point-charge Coulomb force vector, electrostatic potential energy, and electric field at particle 2.',
  timeDependence: 'analytical_parametric',
  accuracyLevel: 'COMPUTED',
  validationStatus: 'PASSED',
  knownLimitations: [
    'Treats charged spheres as ideal point charges in a uniform linear isotropic dielectric medium.',
    'Does not integrate equations of motion over time (P3 will supply time-stepping integrators).',
    'Minimum separation clamped at r >= 0.05 m to prevent unphysical 1/r² singularity when spheres touch.',
  ],
  validateInput: (input) => {
    const base = validateBasicInput(input);
    const errors = [...base.errors];
    const q1 = input.objects['phys_charge_1'];
    const q2 = input.objects['phys_charge_2'];
    if (!q1 || !q2) {
      errors.push('Missing charged particle entities phys_charge_1 / phys_charge_2.');
    }
    const eps = input.parameters['relativePermittivity']?.value ?? 1;
    if (!Number.isFinite(eps) || eps < 1) {
      errors.push('Relative permittivity ε_r must be >= 1.');
    }
    return { ok: errors.length === 0, errors };
  },
  evaluate: (input): ModelAdapterEvaluation => {
    const check = ANALYTICAL_COULOMB_ADAPTER.validateInput(input);
    if (!check.ok) {
      return {
        ok: false,
        validationStatus: 'FAILED',
        errorMessage: check.errors.join(' '),
        objectTransforms: {} as ModelAdapterEvaluation['objectTransforms'],
        interactionLinks: [],
        fieldOverlay: {
          available: false,
          source: 'NONE',
          summary: check.errors.join(' '),
          vectors: [],
          potentialEnergyJ: null,
          forceMagnitudeN: null,
        },
        calculatedVariables: [],
      };
    }

    const p1 = input.objects['phys_charge_1'].position;
    const p2 = input.objects['phys_charge_2'].position;
    const q1MicroC = input.parameters['q1MicroC']?.value ?? 2.0;
    const q2MicroC = input.parameters['q2MicroC']?.value ?? -2.0;
    const epsR = Math.max(1, input.parameters['relativePermittivity']?.value ?? 1.0);

    // Calibrated spatial mapping: 1 scene unit = 0.10 m
    const SCENE_TO_METERS = 0.1;
    const dx = (p2[0] - p1[0]) * SCENE_TO_METERS;
    const dy = (p2[1] - p1[1]) * SCENE_TO_METERS;
    const dz = (p2[2] - p1[2]) * SCENE_TO_METERS;
    const rawR = Math.hypot(dx, dy, dz);
    const minR = 0.05;
    const clamped = rawR < minR;
    const rMeters = Math.max(minR, rawR);

    const q1C = q1MicroC * 1e-6;
    const q2C = q2MicroC * 1e-6;
    const forceSigned = (COULOMB_K / epsR) * ((q1C * q2C) / (rMeters * rMeters));
    const forceMag = Math.abs(forceSigned);
    const potentialEnergyJ = (COULOMB_K / epsR) * ((q1C * q2C) / rMeters);
    const eFieldMag = (COULOMB_K / epsR) * (Math.abs(q1C) / (rMeters * rMeters));

    // Unit vector from particle 1 -> particle 2
    const invNorm = rawR > 1e-6 ? 1 / rawR : 1;
    const ux = rawR > 1e-6 ? dx * invNorm : 1;
    const uy = rawR > 1e-6 ? dy * invNorm : 0;
    const uz = rawR > 1e-6 ? dz * invNorm : 0;

    // Attractive if forceSigned < 0, repulsive if forceSigned > 0
    const signOnP2 = forceSigned >= 0 ? 1 : -1;
    const arrowLen = Math.max(0.55, Math.min(2.1, 0.55 + Math.log10(Math.max(1e-4, forceMag) + 1) * 0.9));
    const attractive = q1C * q2C < 0;
    const interactionColor = q1C * q2C === 0 ? '#94A3B8' : attractive ? '#38BDF8' : '#F59E0B';

    const vectors =
      Math.abs(q1C * q2C) > 0
        ? [
            {
              id: 'vec_f_on_1',
              origin: p1,
              direction: [-ux * signOnP2, -uy * signOnP2, -uz * signOnP2] as [number, number, number],
              magnitudeScaled: arrowLen,
              label: `F₂→₁ = ${forceMag.toExponential(2)} N`,
              colorHex: interactionColor,
            },
            {
              id: 'vec_f_on_2',
              origin: p2,
              direction: [ux * signOnP2, uy * signOnP2, uz * signOnP2] as [number, number, number],
              magnitudeScaled: arrowLen,
              label: `F₁→₂ = ${forceMag.toExponential(2)} N`,
              colorHex: interactionColor,
            },
          ]
        : [];

    return {
      ok: true,
      validationStatus: clamped ? 'WARNING' : 'PASSED',
      objectTransforms: {
        phys_charge_1: { chargeCoulombs: q1C },
        phys_charge_2: { chargeCoulombs: q2C },
      },
      interactionLinks: [
        {
          id: 'link_coulomb_pair',
          kind: 'electrostatic',
          fromObjectId: 'phys_charge_1',
          toObjectId: 'phys_charge_2',
          label:
            q1C * q2C === 0
              ? `r = ${rMeters.toFixed(3)} m (zero net force)`
              : `${attractive ? 'Attraction' : 'Repulsion'} · F = ${forceMag.toExponential(2)} N`,
          source: 'ANALYTICAL',
          colorHex: interactionColor,
          distanceLabel: `${rMeters.toFixed(3)} m`,
        },
      ],
      fieldOverlay: {
        available: true,
        source: 'ANALYTICAL',
        summary: `Analytical point-charge Coulomb field (ε_r = ${epsR.toFixed(1)}, calibrated scale 1 unit = 0.10 m).`,
        vectors,
        potentialEnergyJ,
        forceMagnitudeN: forceMag,
      },
      calculatedVariables: [
        {
          key: 'r_meters',
          symbol: 'r',
          name: 'Center-to-Center Separation',
          value: Number(rMeters.toFixed(4)),
          unit: 'm',
          isCalculated: true,
          assumptions: clamped ? 'Clamped at minimum separation r = 0.050 m.' : 'Calibrated bench scale (1 scene unit = 0.10 m).',
        },
        {
          key: 'F_coulomb_N',
          symbol: '|F|',
          name: 'Coulomb Force Magnitude',
          value: forceMag.toExponential(3),
          unit: 'N',
          isCalculated: true,
          assumptions: `k_e = (4πε₀ε_r)⁻¹ with ε₀ = 8.8541878188e-12 F·m⁻¹ and ε_r = ${epsR.toFixed(1)}.`,
        },
        {
          key: 'U_electrostatic_J',
          symbol: 'U',
          name: 'Electrostatic Potential Energy',
          value: potentialEnergyJ.toExponential(3),
          unit: 'J',
          isCalculated: true,
          assumptions: 'Reference U(∞) = 0 J for isolated point charges.',
        },
        {
          key: 'E_field_Vm',
          symbol: '|E₁(r)|',
          name: 'Electric Field at Charge 2',
          value: eFieldMag.toExponential(3),
          unit: 'V·m⁻¹',
          isCalculated: true,
          assumptions: 'Field magnitude produced by q₁ at the center of q₂.',
        },
      ],
      activeEquationText: `F = (1 / 4πε₀ε_r) · (q₁q₂ / r²) = ${forceSigned.toExponential(3)} N   |   U = ${potentialEnergyJ.toExponential(3)} J`,
    };
  },
};

export const KEYFRAME_HYDROGEN_BOND_ADAPTER: LaboratoryModelAdapter = {
  adapterId: 'adapter_keyframe_hbond',
  adapterKind: 'KEYFRAME_MODEL_ADAPTER',
  displayName: 'Conceptual Hydrogen-Bonding Keyframe Adapter',
  implementedInP2: true,
  inputRequirements: ['Two or more water molecules (H₂O) from ChemLab verified presets'],
  supportedStateVariables: ['conceptualSeparationOffset', 'alignmentProgress'],
  outputDataDescription: 'Conceptual stage-driven orientation of water donor O–H toward acceptor O lone-pair direction.',
  timeDependence: 'parametric_stage',
  accuracyLevel: 'ILLUSTRATIVE',
  validationStatus: 'WARNING',
  knownLimitations: [
    'CONCEPTUAL MODEL ONLY: Transitions use deterministic keyframe interpolation rather than molecular dynamics (MD) force fields.',
    'Partial charges shown in Layer 3 represent qualitative electronegativity polarity (δ+ on H, δ− on O), not fitted quantum charges.',
  ],
  validateInput: validateBasicInput,
  evaluate: (input) => {
    const p = clamp01(input.progress);
    // Stage progression moves acceptor water from 4.4 A -> 2.82 A O···O conceptual separation and aligns tilt
    const sep = p < 0.25 ? 4.3 : p < 0.75 ? lerp(4.3, 2.82, (p - 0.25) / 0.5) : 2.82;
    const tilt = p < 0.25 ? -0.55 : p < 0.75 ? lerp(-0.55, 0.18, (p - 0.25) / 0.5) : 0.18;
    const showHBond = p >= 0.35;

    return {
      ok: true,
      validationStatus: 'WARNING',
      objectTransforms: {
        mol_h2o_donor: {
          position: [-sep * 0.5, 0.35, 0],
          rotationEuler: [0, 0, -0.35],
        },
        mol_h2o_acceptor: {
          position: [sep * 0.5, 0.35, 0],
          rotationEuler: [0.15, tilt, 0.3],
        },
      },
      interactionLinks: showHBond
        ? [
            {
              id: 'link_hbond_concept',
              kind: 'hydrogen_bond',
              fromObjectId: 'mol_h2o_donor',
              toObjectId: 'mol_h2o_acceptor',
              fromAtomId: 1,
              toAtomId: 0,
              label: `Conceptual O–H···O H-Bond (${sep.toFixed(2)} Å O···O target)`,
              source: 'KEYFRAME',
              colorHex: '#22D3EE',
              distanceLabel: `≈ ${sep.toFixed(2)} Å (conceptual)`,
            },
          ]
        : [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'No force-field calculation active in P2 keyframe adapter (MD energy evaluation deferred to P3).',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      calculatedVariables: [
        {
          key: 'conceptual_stage_progress',
          symbol: 'τ',
          name: 'Conceptual Timeline Progress',
          value: `${(p * 100).toFixed(0)}`,
          unit: '%',
          isCalculated: false,
          assumptions: 'Interpolated keyframe parameter; not physical reaction time.',
        },
        {
          key: 'oo_separation_target',
          symbol: 'd(O···O)',
          name: 'Conceptual O···O Spacing',
          value: sep.toFixed(2),
          unit: 'Å',
          isCalculated: false,
          assumptions: 'Conceptual layout targeting ~2.82 Å equilibrium liquid-water O···O literature spacing.',
        },
      ],
    };
  },
};

export const KEYFRAME_ION_HYDRATION_ADAPTER: LaboratoryModelAdapter = {
  adapterId: 'adapter_keyframe_hydration',
  adapterKind: 'KEYFRAME_MODEL_ADAPTER',
  displayName: 'Conceptual Ion–Dipole Hydration Shell Adapter',
  implementedInP2: true,
  inputRequirements: ['Central cation/anion species', 'Surrounding polar H₂O molecules'],
  supportedStateVariables: ['shellAssemblyProgress', 'dipoleOrientationFraction'],
  outputDataDescription: 'Conceptual inward orientation of water oxygen dipoles (or hydrogen dipoles for anions) around a central ion.',
  timeDependence: 'parametric_stage',
  accuracyLevel: 'ILLUSTRATIVE',
  validationStatus: 'WARNING',
  knownLimitations: [
    'CONCEPTUAL HYDRATION SHELL: Uses predetermined geometric coordination positions rather than MD/Monte Carlo sampling.',
    'Does not calculate hydration enthalpy or dynamic water exchange lifetimes.',
  ],
  validateInput: validateBasicInput,
  evaluate: (input) => {
    const p = clamp01(input.progress);
    const pull = p < 0.2 ? 0 : p < 0.75 ? (p - 0.2) / 0.55 : 1;
    const radius = lerp(3.8, 2.38, pull);

    const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    const objectTransforms: ModelAdapterEvaluation['objectTransforms'] = {
      ion_central: {
        position: [0, 0.35, 0],
        showHydrationShell: pull > 0.45,
      },
    };
    const links: LabInteractionLink[] = [];

    angles.forEach((ang, idx) => {
      const id = `mol_shell_water_${idx + 1}`;
      if (input.objects[id]) {
        const x = Math.cos(ang) * radius;
        const z = Math.sin(ang) * radius;
        // Rotate gradually toward radial dipole orientation
        objectTransforms[id] = {
          position: [x, 0.35, z],
          rotationEuler: [0, lerp(ang + 1.2, -ang + Math.PI, pull), 0],
        };
        if (pull > 0.35) {
          links.push({
            id: `link_ion_dipole_${idx}`,
            kind: 'ion_dipole',
            fromObjectId: 'ion_central',
            toObjectId: id,
            label: 'Conceptual Ion–Dipole Attraction',
            source: 'KEYFRAME',
            colorHex: '#38BDF8',
          });
        }
      }
    });

    return {
      ok: true,
      validationStatus: 'WARNING',
      objectTransforms,
      interactionLinks: links,
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'No Poisson-Boltzmann or MD electrostatic field grid active (conceptual dipole vectors in Layer 3).',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      calculatedVariables: [
        {
          key: 'shell_coordination',
          symbol: 'n_shell',
          name: 'Displayed First-Shell Waters',
          value: 4,
          unit: 'molecules',
          isCalculated: false,
          assumptions: 'Representative planar 4-water cross-section of a conceptual hydration shell.',
        },
        {
          key: 'dipole_alignment',
          symbol: 'η_align',
          name: 'Conceptual Orientation Progress',
          value: `${(pull * 100).toFixed(0)}`,
          unit: '%',
          isCalculated: false,
          assumptions: 'Keyframe orientation interpolation toward radial ion–oxygen alignment.',
        },
      ],
    };
  },
};

export const KEYFRAME_REACTION_TIMELINE_ADAPTER: LaboratoryModelAdapter = {
  adapterId: 'adapter_keyframe_reaction',
  adapterKind: 'KEYFRAME_MODEL_ADAPTER',
  displayName: 'Conceptual Reaction Stage & Macroscopic Sync Adapter',
  implementedInP2: true,
  inputRequirements: ['Validated ReactionChamber or P1 experiment stage contract'],
  supportedStateVariables: ['reactionExtentConceptual', 'precipitateFraction'],
  outputDataDescription: 'Synchronizes macroscopic vessel/precipitate visibility and conceptual molecular states along defined timeline stages.',
  timeDependence: 'parametric_stage',
  accuracyLevel: 'ILLUSTRATIVE',
  validationStatus: 'WARNING',
  knownLimitations: [
    'CONCEPTUAL REACTION TIMELINE: Does NOT simulate quantum potential energy surfaces, transition states, or elementary kinetic ODEs (deferred to P4).',
    'Bond-change tags strictly reflect P1/ReactionChamber metadata and are never inferred from spatial proximity.',
  ],
  validateInput: validateBasicInput,
  evaluate: (input) => {
    const p = clamp01(input.progress);
    const hasPrecipitate = Boolean(input.objects['ion_ag_plus'] || input.objects['mol_agcl']);
    const hasGas = Boolean(input.objects['mol_h2o2'] || input.objects['mol_o2']);

    const objectTransforms: ModelAdapterEvaluation['objectTransforms'] = {};
    const links: LabInteractionLink[] = [];

    // Toggle conceptual reactant vs product visibility at transformation midpoint (p >= 0.55)
    for (const id of input.objectOrder) {
      const obj = input.objects[id];
      if (!obj) continue;
      if (id.startsWith('reactant_')) {
        objectTransforms[id] = {
          visible: p < 0.65,
          position: [
            lerp(obj.position[0], obj.position[0] * 0.45, Math.min(1, p * 1.4)),
            obj.position[1],
            obj.position[2],
          ],
        };
      } else if (id.startsWith('product_')) {
        objectTransforms[id] = {
          visible: p >= 0.5,
        };
      }
    }

    const precipFrac = hasPrecipitate ? clamp01((p - 0.45) / 0.4) : 0;

    return {
      ok: true,
      validationStatus: 'WARNING',
      objectTransforms,
      interactionLinks: links,
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'Reaction energy diagram / kinetic ODE integration deferred to P4 Chemical Interaction Laboratory.',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      macroscopicState: {
        precipitateVisible: hasPrecipitate && precipFrac > 0.05,
        precipitateFraction: precipFrac,
        gasBubblesVisible: hasGas && p >= 0.35 && p <= 0.9,
        solutionOpacity: hasPrecipitate ? lerp(0.28, 0.42, precipFrac) : 0.28,
      },
      calculatedVariables: [
        {
          key: 'conceptual_extent',
          symbol: 'ξ_stage',
          name: 'Stage Progression Index',
          value: p.toFixed(2),
          unit: 'dimensionless',
          isCalculated: false,
          assumptions: 'Illustrative stage coordinate (0 = initial reactants, 1 = final state); not integrated from rate laws.',
        },
      ],
    };
  },
};

export const FUTURE_ADAPTER_REGISTRY_STUBS: Array<Omit<LaboratoryModelAdapter, 'validateInput' | 'evaluate'>> = [
  {
    adapterId: 'adapter_p3_numerical_future',
    adapterKind: 'NUMERICAL_MODEL_ADAPTER',
    displayName: 'P3 Numerical Transport & Thermal Integrator (Planned)',
    implementedInP2: false,
    inputRequirements: ['ODE/PDE boundary conditions', 'Initial particle ensembles'],
    supportedStateVariables: ['diffusionFlux', 'msd', 'temperatureField'],
    outputDataDescription: 'Reserved interface for P3 physical transport & thermal numerical solvers.',
    timeDependence: 'future_ode_integrator',
    accuracyLevel: 'UNVALIDATED',
    validationStatus: 'WARNING',
    knownLimitations: ['Not implemented in P2; scheduled for P3 – Physical Interaction Laboratory.'],
  },
  {
    adapterId: 'adapter_p3_md_future',
    adapterKind: 'MOLECULAR_DYNAMICS_ADAPTER',
    displayName: 'P3/External Molecular Dynamics Trajectory Adapter (Planned)',
    implementedInP2: false,
    inputRequirements: ['Force-field topology', 'Velocity/coordinate frames'],
    supportedStateVariables: ['atomPositions', 'potentialEnergy', 'kineticEnergy'],
    outputDataDescription: 'Reserved interface for OpenMM / LAMMPS / Verlet trajectory playback.',
    timeDependence: 'future_ode_integrator',
    accuracyLevel: 'UNVALIDATED',
    validationStatus: 'WARNING',
    knownLimitations: ['Not implemented in P2; OpenMM/LAMMPS engines are external/P3 scope.'],
  },
  {
    adapterId: 'adapter_p4_reaction_future',
    adapterKind: 'REACTION_MODEL_ADAPTER',
    displayName: 'P4 Chemical Kinetics & Equilibrium Solver (Planned)',
    implementedInP2: false,
    inputRequirements: ['Stoichiometric matrix', 'Rate constants / thermodynamic ΔG°'],
    supportedStateVariables: ['speciesConcentrations', 'reactionQuotientQ', 'pH'],
    outputDataDescription: 'Reserved interface for P4 kinetic ODE and equilibrium solvers.',
    timeDependence: 'future_ode_integrator',
    accuracyLevel: 'UNVALIDATED',
    validationStatus: 'WARNING',
    knownLimitations: ['Not implemented in P2; scheduled for P4 – Chemical Interaction Laboratory.'],
  },
];

const ADAPTER_MAP = new Map<string, LaboratoryModelAdapter>([
  [STATIC_MODEL_ADAPTER.adapterId, STATIC_MODEL_ADAPTER],
  [ANALYTICAL_COULOMB_ADAPTER.adapterId, ANALYTICAL_COULOMB_ADAPTER],
  [KEYFRAME_HYDROGEN_BOND_ADAPTER.adapterId, KEYFRAME_HYDROGEN_BOND_ADAPTER],
  [KEYFRAME_ION_HYDRATION_ADAPTER.adapterId, KEYFRAME_ION_HYDRATION_ADAPTER],
  [KEYFRAME_REACTION_TIMELINE_ADAPTER.adapterId, KEYFRAME_REACTION_TIMELINE_ADAPTER],
]);

export function getModelAdapterById(adapterId: string): LaboratoryModelAdapter {
  return ADAPTER_MAP.get(adapterId) ?? STATIC_MODEL_ADAPTER;
}

export function evaluateAdapterIntoScientificState(scientific: LabScientificState, progress: number, stageIndex: number, stageId: string): LabScientificState {
  const adapter = getModelAdapterById(scientific.adapterId);
  const evalOut = adapter.evaluate({
    progress,
    stageIndex,
    stageId,
    objects: scientific.objects,
    objectOrder: scientific.objectOrder,
    parameters: scientific.parameters,
  });

  if (!evalOut.ok) {
    return scientific;
  }

  const nextObjects: Record<string, LabSceneObject> = {};
  for (const id of scientific.objectOrder) {
    const existing = scientific.objects[id];
    if (!existing) continue;
    const patch = evalOut.objectTransforms[id];
    if (!patch) {
      nextObjects[id] = existing;
      continue;
    }
    if (existing.kind === 'physical' && patch.chargeCoulombs !== undefined) {
      nextObjects[id] = {
        ...existing,
        position: patch.position ?? existing.position,
        rotationEuler: patch.rotationEuler ?? existing.rotationEuler,
        visible: patch.visible ?? existing.visible,
        chargeCoulombs: patch.chargeCoulombs,
      };
    } else if (existing.kind === 'ionic' && patch.showHydrationShell !== undefined) {
      nextObjects[id] = {
        ...existing,
        position: patch.position ?? existing.position,
        rotationEuler: patch.rotationEuler ?? existing.rotationEuler,
        visible: patch.visible ?? existing.visible,
        showHydrationShell: patch.showHydrationShell,
      };
    } else {
      nextObjects[id] = {
        ...existing,
        position: patch.position ?? existing.position,
        rotationEuler: patch.rotationEuler ?? existing.rotationEuler,
        visible: patch.visible ?? existing.visible,
      };
    }
  }

  return {
    ...scientific,
    validationStatus: evalOut.validationStatus,
    objects: nextObjects,
    interactionLinks: evalOut.interactionLinks,
    fieldOverlay: evalOut.fieldOverlay,
    macroscopicState: evalOut.macroscopicState
      ? { ...scientific.macroscopicState, ...evalOut.macroscopicState }
      : scientific.macroscopicState,
    calculatedVariables: evalOut.calculatedVariables,
    activeEquationText: evalOut.activeEquationText ?? scientific.activeEquationText,
  };
}
