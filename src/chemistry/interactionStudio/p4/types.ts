import type {
  EducationLevel,
  ModelType,
  ValidationCheckStatus,
  ValidationQualityStatus,
} from '../types.ts';
import type { LabTimelineStage } from '../p2/types.ts';

export type P4ModuleId =
  | 'mod_01_molecular'
  | 'mod_02_acid_base'
  | 'mod_03_redox'
  | 'mod_04_ionic'
  | 'mod_05_kinetics_eq';

export type P4ChemicalAdapterKind =
  | 'STOICHIOMETRIC_MODEL'
  | 'STATE_TRANSITION_MODEL'
  | 'ACID_BASE_EQUILIBRIUM_MODEL'
  | 'SOLUBILITY_EQUILIBRIUM_MODEL'
  | 'REDOX_MODEL'
  | 'KINETIC_ODE_MODEL'
  | 'CATALYTIC_PATHWAY_MODEL'
  | 'CONCEPTUAL_MECHANISM_MODEL';

export type P4ValidationStatus =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'CONCEPTUAL'
  | 'UNVALIDATED';

export type P4VisualLayerId =
  | 'L1_MACROSCOPIC'
  | 'L2_MOLECULAR'
  | 'L3_ELECTRONIC'
  | 'L4_ENERGY'
  | 'L5_OBSERVATION';

export type ReactionClass =
  | 'proton_transfer'
  | 'acid_base'
  | 'neutralization'
  | 'precipitation'
  | 'dissolution_hydration'
  | 'oxidation_reduction'
  | 'dynamic_equilibrium'
  | 'chemical_kinetics'
  | 'catalytic_pathway'
  | 'organic_esterification'
  | 'gas_evolution_ionic';

export interface ChemicalSpeciesParticipation {
  speciesId: string;
  displayName: string;
  displayNameVi: string;
  formula: string;
  unicodeFormula: string;
  phase: 's' | 'l' | 'g' | 'aq' | 'interface';
  role: 'reactant' | 'product' | 'intermediate' | 'catalyst' | 'solvent';
  stoichiometricCoefficient: number | null; // null for catalyst/solvent
  formalCharge: number;
  // Canonical P1 / ReactionChamber pointers (no entity duplication)
  reactionChamberCompoundId?: string;
  reactionChamberSpeciesId?: string;
  localPresetId?: string;
  supplementaryEntityId?: string;
  atomicNumberZ?: number;
  functionalGroups?: string[];
  acidBaseRole?: 'proton_donor' | 'proton_acceptor' | 'conjugate_acid' | 'conjugate_base' | 'neutral';
  redoxRole?: 'reducing_agent' | 'oxidizing_agent' | 'oxidized_product' | 'reduced_product' | 'none';
  oxidationStates?: Record<string, number>; // e.g. { Fe: 0 } or { Cu: 2 }
}

export interface AtomMappingEntry {
  mappingId: string;
  element: string;
  reactantSpeciesId: string;
  reactantAtomIndex: number;
  reactantAtomLabel: string;
  productSpeciesId: string;
  productAtomIndex: number;
  productAtomLabel: string;
  roleNote: string;
}

export interface BondTransformationSpec {
  id: string;
  stageOrder: number;
  bondLabel: string;
  changeType: 'cleaved' | 'formed' | 'order_shift' | 'proton_hop' | 'electron_transfer' | 'coordination';
  speciesId: string;
  atomAIndex?: number;
  atomBIndex?: number;
  previousOrder?: 0 | 1 | 2 | 3;
  newOrder?: 0 | 1 | 2 | 3;
  provenance: 'CONCEPTUAL' | 'DOCUMENTED';
  explanationVi: string;
}

export interface ChargeChangeSpec {
  speciesId: string;
  formula: string;
  initialCharge: number;
  finalCharge: number;
  noteVi: string;
}

export interface OxidationStateChangeSpec {
  element: string;
  reactantSpecies: string;
  productSpecies: string;
  initialOxidationState: number;
  finalOxidationState: number;
  electronsPerAtom: number;
  process: 'oxidation' | 'reduction';
  noteVi: string;
}

export interface ElectronTransferAnnotation {
  id: string;
  fromSpeciesId: string;
  toSpeciesId: string;
  electronCount: number;
  oxidationHalfReaction: string;
  reductionHalfReaction: string;
  isSymbolicAccounting: true;
  noteVi: string;
}

export interface ChemicalMechanismStage {
  stageId: string;
  order: number;
  label: string;
  titleVi: string;
  descriptionVi: string;
  participatingSpeciesIds: string[];
  initialMolecularStateVi: string;
  finalMolecularStateVi: string;
  atomMappingIds: string[];
  bondTransformationIds: string[];
  formalChargeSummaryVi: string;
  oxidationStateSummaryVi?: string;
  scientificExplanationVi: string;
  referenceIds: string[];
  validationStatus: P4ValidationStatus;
  isConceptual: boolean;
}

export interface ReactionMolecularStructureRef {
  speciesId: string;
  formula: string;
  sourceKind: 'verified_preset' | 'reaction_chamber' | 'ionic_monatomic' | 'supplementary_lattice';
  canonicalRefId: string;
  atomCount: number;
  bondCount: number;
  has3DCoordinates: boolean;
  atomIds: number[];
  bondIds: string[];
}

export interface EquilibriumDataSpec {
  supported: boolean;
  constantSymbol: 'Ka' | 'Ksp' | 'Kc' | 'Keq' | 'none';
  constantValueAt298K: number | null;
  pKa?: number;
  standardEnthalpyKjMol?: number | null;
  temperatureK: number;
  expressionText: string;
  assumptionsVi: string[];
}

export interface KineticModelSpec {
  supported: boolean;
  rateLawText: string;
  orderSummary: string;
  rateConstantValue: number | null;
  rateConstantUnit: string;
  arrheniusA: number | null; // s^-1 or L mol^-1 s^-1
  activationEnergyKjMol: number | null;
  catalyzedActivationEnergyKjMol?: number | null;
  parameterOrigin: 'REFERENCE_ESTIMATE' | 'MODEL_INPUT' | 'COMPUTED' | 'NOT_PROVIDED';
  assumptionsVi: string[];
}

export interface EnergyDataSpec {
  reactionEnthalpyKjMol: number | null;
  activationEnergyUncatKjMol: number | null;
  activationEnergyCatKjMol?: number | null;
  gibbsFreeEnergyKjMol?: number | null;
  standardCellPotentialV?: number | null;
  isExothermic: boolean | null;
  dataBasis: 'REFERENCE' | 'APPROXIMATE' | 'NOT_PROVIDED';
  noteVi: string;
}

export interface ChemicalObservablePhenomenon {
  id: string;
  category:
    | 'solution_color'
    | 'precipitate'
    | 'gas_evolution'
    | 'dissolution'
    | 'phase_change'
    | 'temperature'
    | 'ph_change'
    | 'conductivity';
  titleVi: string;
  expectedDescriptionVi: string;
  relevantModelState: string;
  dataSource: string;
  basis: 'COMPUTED' | 'REFERENCED' | 'ILLUSTRATIVE';
}

export interface ChemicalReactionEquations {
  molecularEquation: string;
  ionicEquation: string;
  netIonicEquation: string;
  isReversible: boolean;
  stoichiometryBalanced: boolean;
  elementCountsReactants: Record<string, number>;
  elementCountsProducts: Record<string, number>;
  netChargeReactants: number;
  netChargeProducts: number;
}

export interface ChemicalReactionModel {
  reactionId: string; // e.g. 'C-001'..'C-008'
  version: string;
  p1ExperimentId: string | null;
  reactionChamberReactionId: string | null;
  moduleId: P4ModuleId;
  secondaryModuleIds?: P4ModuleId[];
  title: string;
  titleVi: string;
  description: string;
  descriptionVi: string;
  reactionClass: ReactionClass;
  educationLevel: EducationLevel;
  equations: ChemicalReactionEquations;
  reactants: ChemicalSpeciesParticipation[];
  products: ChemicalSpeciesParticipation[];
  intermediates: ChemicalSpeciesParticipation[];
  catalysts: ChemicalSpeciesParticipation[];
  solvents: ChemicalSpeciesParticipation[];
  stoichiometricCoefficients: Record<string, number>;
  molecularStructures: ReactionMolecularStructureRef[];
  initialState: {
    summaryVi: string;
    solutionColorHex: string;
    solutionOpacity: number;
    phasesPresent: string[];
  };
  finalState: {
    summaryVi: string;
    solutionColorHex: string;
    solutionOpacity: number;
    precipitateColorHex?: string;
    precipitatePresent?: boolean;
    gasBubblesPresent?: boolean;
    phasesPresent: string[];
  };
  reactionConditions: Array<{
    parameterVi: string;
    value: string;
    unit: string;
    noteVi?: string;
  }>;
  reactionMechanism: ChemicalMechanismStage[];
  atomMapping: AtomMappingEntry[];
  bondTransformations: BondTransformationSpec[];
  chargeChanges: ChargeChangeSpec[];
  oxidationStateChanges: OxidationStateChangeSpec[];
  electronTransferAnnotations: ElectronTransferAnnotation[];
  equilibriumData: EquilibriumDataSpec;
  kineticModel: KineticModelSpec;
  energyData: EnergyDataSpec;
  observablePhenomena: ChemicalObservablePhenomenon[];
  simulationStages: LabTimelineStage[];
  analysisRequirements: {
    metricsVi: string[];
    conservationChecks: Array<'mass' | 'charge' | 'atom_count' | 'oxidation_state' | 'energy'>;
  };
  scientificReferences: string[];
  modelType: ModelType;
  adapterKind: P4ChemicalAdapterKind;
  validationStatus: P4ValidationStatus;
  accuracyLevel: ValidationQualityStatus;
  knownLimitations: string[];
}

export type P4ParamValue = number | string | boolean;
export type P4ParameterMap = Record<string, P4ParamValue>;

export interface P4ParameterSpec {
  key: string;
  labelVi: string;
  symbol: string;
  kind: 'number' | 'select';
  defaultValue: P4ParamValue;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  options?: Array<{ value: string; labelVi: string }>;
  descriptionVi: string;
}

export interface P4ModuleMetadata {
  moduleId: P4ModuleId;
  order: number;
  code: string;
  titleVi: string;
  subtitleVi: string;
  reactionIds: string[];
  defaultReactionId: string;
  scientificFocusVi: string;
  defaultLayers: Record<P4VisualLayerId, boolean>;
  supportedLayers: P4VisualLayerId[];
  parameterSpecs: P4ParameterSpec[];
}

export interface P4ChartPoint {
  x: number;
  y: number;
  label?: string;
}

export interface P4ChartSeries {
  id: string;
  label: string;
  colorHex: string;
  style: 'solid' | 'dashed' | 'bars' | 'scatter';
  sourceTag: 'ANALYTICAL' | 'NUMERICAL' | 'STOCHASTIC' | 'CONCEPTUAL';
  points: P4ChartPoint[];
}

export interface P4ChartSpec {
  id: string;
  title: string;
  subtitle: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  modelBasis:
    | 'ANALYTICAL_MODEL'
    | 'NUMERICAL_MODEL'
    | 'CONCEPTUAL_MODEL';
  series: P4ChartSeries[];
  markers?: Array<{
    id: string;
    x: number;
    y: number;
    label: string;
    colorHex: string;
  }>;
  referenceLines?: Array<{
    axis: 'x' | 'y';
    value: number;
    label: string;
    colorHex: string;
  }>;
  emptyReason?: string;
}

export interface P4ScalarOutput {
  key: string;
  symbol: string;
  nameVi: string;
  value: string | number;
  unit: string;
  basis: 'COMPUTED' | 'REFERENCE' | 'APPROXIMATE' | 'CONCEPTUAL';
  assumptionsVi: string;
}

export interface P4SolverDiagnostics {
  solverName: string;
  methodUsed: string;
  converged: boolean;
  iterations: number;
  rejectedSteps?: number;
  residualError: number;
  massConservationError: number;
  chargeConservationError: number;
  nonNegativeConcentrations: boolean;
  notesVi: string[];
}

export interface P4ChemicalValidationCheck {
  checkId: string;
  category:
    | 'COMPOSITION'
    | 'CHARGE'
    | 'STRUCTURE'
    | 'REACTION_MECHANISM'
    | 'NUMERICAL'
    | 'PROVENANCE';
  labelVi: string;
  status: ValidationCheckStatus;
  detailVi: string;
}

export interface P4ChemicalValidationReport {
  reactionId: string;
  overallStatus: ValidationCheckStatus;
  validationBadge: P4ValidationStatus;
  equationBalanced: boolean;
  atomMappingConserved: boolean;
  chargeConserved: boolean;
  mechanismIsConceptualOnly: boolean;
  checks: P4ChemicalValidationCheck[];
}

export interface P4SimulationResult {
  moduleId: P4ModuleId;
  reactionId: string;
  paramsHash: string;
  computedAtMs: number;
  computeDurationMs: number;
  adapterKind: P4ChemicalAdapterKind;
  validationStatus: P4ValidationStatus;
  activeEquationText: string;
  outputs: P4ScalarOutput[];
  charts: P4ChartSpec[];
  solverDiagnostics: P4SolverDiagnostics;
  validationReport: P4ChemicalValidationReport;
  observations: ChemicalObservablePhenomenon[];
  assumptionsVi: string[];
  limitationsVi: string[];
  visualHints: {
    solutionColorHex: string;
    solutionOpacity: number;
    precipitateVisible: boolean;
    precipitateFraction: number;
    precipitateColorHex: string;
    gasBubblesVisible: boolean;
    gasBubbleRate: number;
    highlightProgressFraction: number; // 0..1 computed equilibrium/extent ratio
    phValue: number | null;
    saturationRegime?: 'unsaturated' | 'equilibrium' | 'supersaturated';
    catalystActive?: boolean;
  };
}
