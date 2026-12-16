export type InteractionDomain = 'PHYSICAL' | 'CHEMICAL' | 'CROSS_DOMAIN';

export type ValidationQualityStatus =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'ILLUSTRATIVE'
  | 'UNVALIDATED';

export type PublicationStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type ValidationCheckStatus = 'PASSED' | 'WARNING' | 'FAILED';

export type EducationLevel =
  | 'Middle School'
  | 'Grade 10'
  | 'Grade 11'
  | 'Grade 12'
  | 'Undergraduate'
  | 'Research Reference';

export type ModelType =
  | 'Conceptual'
  | 'Empirical'
  | 'Thermodynamic'
  | 'Kinetic'
  | 'Electrostatic'
  | 'Molecular Mechanics'
  | 'Transport'
  | 'Quantum / Descriptive';

export type ReferenceSourceType =
  | 'pubchem'
  | 'chebi'
  | 'nist'
  | 'iupac'
  | 'rdkit'
  | 'cantera'
  | 'openmm'
  | 'lammps'
  | 'codata'
  | 'curriculum';

export type ReferenceIntegrationStatus =
  | 'ACTIVE_CURATED'
  | 'ACTIVE_API_CACHED'
  | 'PLANNED_ADAPTER'
  | 'UNAVAILABLE_IN_RUNTIME';

export interface ScientificReference {
  id: string;
  sourceType: ReferenceSourceType;
  title: string;
  externalId: string;
  url: string;
  license: string;
  attribution: string;
  retrievedAt: string;
  datasetVersion: string;
  integrationStatus: ReferenceIntegrationStatus;
  notes?: string;
}

export interface ScientificConstant {
  id: string;
  name: string;
  symbol: string;
  value: number;
  unit: string;
  uncertainty: string;
  source: string;
  applicableConditions: string;
  referenceVersionOrDate: string;
  reusedFromModule?: string;
  referenceIds: string[];
}

export interface EquationVariable {
  symbol: string;
  name: string;
  unit: string;
  description: string;
}

export interface ParameterRangeNote {
  parameterSymbol: string;
  range: string;
  note: string;
}

export interface ScientificEquation {
  id: string;
  group: 'PHYSICAL_CHEMISTRY' | 'CHEMICAL_CHEMISTRY';
  subtopic: string;
  name: string;
  latex: string;
  formattedExpression: string;
  description: string;
  variables: EquationVariable[];
  siUnitsSummary: string;
  applicableConditions: string;
  assumptions: string[];
  supportedParameterRanges: ParameterRangeNote[];
  unsupportedParameterRanges: ParameterRangeNote[];
  constantIds: string[];
  referenceIds: string[];
}

export interface PhysicalParameter {
  id: string;
  name: string;
  symbol: string;
  defaultValue: number | null;
  unit: string;
  minSupported: number | null;
  maxSupported: number | null;
  uncertainty?: string;
  sourceId: string;
  description: string;
}

export interface ExperimentCondition {
  id: string;
  parameter: string;
  value: string;
  unit: string;
  phaseContext: string;
  note?: string;
}

export interface ObservablePhenomenon {
  id: string;
  name: string;
  category:
    | 'Visual'
    | 'Thermal'
    | 'Electrical'
    | 'Phase'
    | 'Spectroscopic'
    | 'Transport'
    | 'Chemical';
  description: string;
  measurableSignature: string;
  measurableUnit?: string;
  expectedTrend: string;
}

/**
 * Supplementary entity strictly for species NOT already present in
 * `src/chemistry/reactionChamber/seedDataset.ts` or `VERIFIED_MOLECULE_PRESETS`.
 */
export interface SupplementaryChemicalEntity {
  id: string;
  canonicalName: string;
  formula: string;
  entityKind:
    | 'atom'
    | 'molecule'
    | 'ion'
    | 'radical'
    | 'functional_group'
    | 'compound'
    | 'solvent'
    | 'catalyst'
    | 'reaction_species';
  charge: number;
  smiles: string | null;
  inchiKey: string | null;
  pubchemCid: number | null;
  chebiId: string | null;
  molecularWeightGmol: number | null;
  phase: 's' | 'l' | 'g' | 'aq' | 'interface';
  structuralNote: string;
  sourceReferenceId: string;
  retrievedAt: string;
}

export interface MolecularEntityReference {
  id: string;
  displayName: string;
  formula: string;
  entityType:
    | 'atom'
    | 'molecule'
    | 'ion'
    | 'radical'
    | 'functional_group'
    | 'compound'
    | 'solvent'
    | 'catalyst'
    | 'reaction_species';
  role:
    | 'reactant'
    | 'product'
    | 'solvent'
    | 'catalyst'
    | 'solute'
    | 'electrolyte_ion'
    | 'adsorbate'
    | 'substrate'
    | 'dipole_participant'
    | 'probe';
  phase: 's' | 'l' | 'g' | 'aq' | 'interface';
  formalCharge: number;
  stoichiometricCoefficient?: number | null;
  // Direct pointers to existing ChemLab records (no duplicated canonical molecules)
  reactionChamberCompoundId?: string;
  reactionChamberSpeciesId?: string;
  localPresetId?: string;
  atomicNumberZ?: number;
  supplementaryEntityId?: string;
  provenanceNote: string;
  sourceReferenceIds: string[];
}

export interface PhysicalEntity {
  id: string;
  name: string;
  entityKind:
    | 'particle'
    | 'charged_particle'
    | 'molecule'
    | 'material'
    | 'phase'
    | 'field'
    | 'interacting_system';
  phaseOrMedium: string;
  properties: Array<{
    name: string;
    symbol: string;
    value: number | string;
    unit: string;
    uncertainty?: string;
    sourceId: string;
  }>;
  description: string;
}

export interface ReactionReference {
  id: string;
  reactionChamberReactionId?: string;
  reactionCode?: string;
  balancedEquation: string;
  netIonicEquation?: string;
  reversibility: 'irreversible' | 'reversible' | 'equilibrium';
  stoichiometryVerified: boolean;
  mechanismStatus: 'CONCEPTUAL_ONLY' | 'DOCUMENTED_ELEMENTARY' | 'NOT_PROVIDED';
  bondChangesSummary: string;
  standardEnthalpyKjMol?: number | null;
  catalystNote?: string;
  sourceReferenceIds: string[];
}

export interface InteractionCategory {
  id: string;
  slug: string;
  order: number;
  domain: 'PHYSICAL' | 'CHEMICAL';
  name: string;
  scientificDefinition: string;
  mechanismDescription: string;
  // Physical branch fields
  equationIds: string[];
  parametersAndUnits: Array<{
    name: string;
    symbol: string;
    unit: string;
  }>;
  observablePhenomena: string[];
  suggestedVisualizationType: string;
  // Chemical branch fields (applicable when domain === 'CHEMICAL')
  representativeReactantsAndProducts?: string;
  molecularOrIonicStructuresSummary?: string;
  balancedEquationExample?: string;
  conditionsSummary?: string;
  observableChanges?: string[];
  // Shared provenance & limits
  referenceIds: string[];
  modelLimitations: string[];
  extensibleTags: string[];
}

export interface InteractionStageSpec {
  stageOrder: number;
  stageKey: string;
  title: string;
  summary: string;
  expectedVisualCue: string;
}

export interface P2VisualizationCompatibility {
  renderReadiness: 'SPECIFIED_FOR_P2' | 'PARTIAL_SPEC' | 'BLOCKED_MISSING_COORDS';
  suggestedSceneType: string;
  timelineConfigRef: string;
  layerVisibilityDefaults: Array<{
    layerKey: string;
    label: string;
    visibleByDefault: boolean;
  }>;
  interactionStages: InteractionStageSpec[];
  requires3DCoordinates: boolean;
  placeholderNotice: string;
}

export interface P3PhysicalModelCompatibility {
  fieldDefinitions: string[];
  forceOrTransportLaws: string[];
  boundaryConditionNeeds: string[];
  readinessStatus: 'SCHEMA_READY' | 'NEEDS_POTENTIAL_PARAMS';
}

export interface P4ChemicalModelCompatibility {
  stoichiometryBalanceReady: boolean;
  bondChangeMetadata: Array<{
    bond: string;
    changeType: 'cleaved' | 'formed' | 'order_shift' | 'proton_hop' | 'electron_transfer' | 'coordination';
    note: string;
  }>;
  catalystInteractionFlag: boolean;
  readinessStatus: 'SCHEMA_READY' | 'MECHANISM_CONCEPTUAL_ONLY';
}

export interface P5AnalysisCompatibility {
  conservationChecks: Array<'mass' | 'charge' | 'atom_count' | 'energy' | 'oxidation_state'>;
  uncertaintyNotes: string[];
  benchmarkMetrics: string[];
  validationRulesetVersion: string;
}

export interface ValidationCheckItem {
  checkId: string;
  label: string;
  category:
    | 'SCHEMA'
    | 'ENTITY_REFERENCE'
    | 'CONSTANT_INTEGRITY'
    | 'EQUATION_INTEGRITY'
    | 'DUPLICATE_CHECK'
    | 'MISSING_DATA'
    | 'P2_P5_COMPATIBILITY';
  status: ValidationCheckStatus;
  message: string;
}

export interface ValidationRecord {
  id: string;
  experimentId: string;
  version: string;
  validatedAt: string;
  validatorVersion: string;
  overallStatus: ValidationCheckStatus;
  checks: ValidationCheckItem[];
  missingDataCount: number;
  duplicateIssueCount: number;
}

export interface ExperimentVersion {
  version: string;
  timestamp: string;
  author: string;
  changeSummary: string;
  publicationStatus: PublicationStatus;
  accuracyLevel: ValidationQualityStatus;
  changedFields: string[];
}

export interface SystemStateSnapshot {
  summary: string;
  phasesPresent: string[];
  dominantSpecies: string[];
  energeticOrTransportState: string;
}

export interface ExperimentRecord {
  id: string;
  slug: string;
  title: string;
  alternativeNames: string[];
  category: string; // InteractionCategory.id
  subcategory: string;
  domain: InteractionDomain;
  educationLevel: EducationLevel;
  description: string;
  learningObjectives: string[];
  scientificPrinciple: string;
  interactionMechanism: string;
  participatingEntities: {
    molecularRefs: MolecularEntityReference[];
    physicalEntities: PhysicalEntity[];
    reactionRefs: ReactionReference[];
  };
  initialState: SystemStateSnapshot;
  finalState: SystemStateSnapshot;
  experimentConditions: ExperimentCondition[];
  equations: string[]; // ScientificEquation.id[]
  constantIds: string[]; // ScientificConstant.id[]
  parameters: PhysicalParameter[];
  observablePhenomena: ObservablePhenomenon[];
  visualizationRequirements: P2VisualizationCompatibility;
  analysisRequirements: P5AnalysisCompatibility;
  p3PhysicalCompatibility?: P3PhysicalModelCompatibility;
  p4ChemicalCompatibility?: P4ChemicalModelCompatibility;
  scientificReferences: string[]; // ScientificReference.id[]
  modelType: ModelType;
  accuracyLevel: ValidationQualityStatus;
  validationStatus: ValidationCheckStatus;
  publicationStatus: PublicationStatus;
  version: string;
  createdAt: string;
  updatedAt: string;
  missingDataItems: string[];
  modelLimitations: string[];
  changeHistory: ExperimentVersion[];
}

export interface ResolvedEntitySummary {
  refId: string;
  displayName: string;
  formula: string;
  role: MolecularEntityReference['role'];
  phase: MolecularEntityReference['phase'];
  formalCharge: number;
  resolvedSource: 'reaction_chamber' | 'verified_preset' | 'periodic_table' | 'supplementary_p1' | 'unresolved';
  canonicalId: string | null;
  pubchemCid: number | null;
  chebiId: string | null;
  smiles: string | null;
  inchiKey: string | null;
  molecularWeightGmol: number | null;
  has3DCoordinates: boolean;
}

export interface HydratedExperimentRecord extends ExperimentRecord {
  categoryMeta: InteractionCategory | null;
  resolvedEntities: ResolvedEntitySummary[];
  resolvedEquations: ScientificEquation[];
  resolvedConstants: ScientificConstant[];
  resolvedReferences: ScientificReference[];
  latestValidation: ValidationRecord | null;
}

export interface InteractionStudioDatabase {
  schemaVersion: string;
  updatedAt: string;
  experiments: ExperimentRecord[];
  supplementaryEntities: SupplementaryChemicalEntity[];
  validationRecords: ValidationRecord[];
  customCategories: InteractionCategory[];
  cachedReferences: Array<{
    cacheKey: string;
    sourceType: ReferenceSourceType;
    externalId: string;
    retrievedAt: string;
    payloadSummary: Record<string, unknown>;
  }>;
}
