import type { RepresentationStatus } from '../simulation/types.ts';
import type {
  ChemicalReaction,
  ConfidenceStatus,
  MechanismAvailability,
  ParticipantRole,
  PhysicalPhase,
  ReactionCategory,
  ValidationResultStatus,
} from '../types.ts';

export type AuthoringRole = 'VIEWER' | 'EDITOR' | 'REVIEWER' | 'ADMIN';

export type AuthoringWorkflowStatus =
  | 'DRAFT'
  | 'IN_VALIDATION'
  | 'VALIDATION_FAILED'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type MechanismClassification =
  | 'REFERENCE_SUPPORTED'
  | 'COMPUTATION_SUPPORTED'
  | 'EDUCATIONAL_SIMPLIFICATION'
  | 'ILLUSTRATIVE_ONLY'
  | 'UNVERIFIED';

export type BondChangeType =
  | 'FORMED'
  | 'BROKEN'
  | 'ORDER_INCREASED'
  | 'ORDER_DECREASED'
  | 'ORDER_CHANGED';

export type DeclarativeStageKind =
  | 'initial_mixture'
  | 'molecular_orientation'
  | 'interaction'
  | 'bond_transformation'
  | 'product_formation'
  | 'solvation'
  | 'precipitate_formation'
  | 'gas_evolution'
  | 'final_mixture';

export interface AuthoringParticipantEntry {
  participant_id: string;
  species_id: string;
  compound_id: string | null;
  structure_id: string | null;
  species_name: string;
  formula: string;
  formal_charge: number;
  stoichiometric_coefficient: number | null;
  role: ParticipantRole;
  phase: PhysicalPhase;
  source_reference: string;
}

export interface AuthoringReactionInfo {
  reaction_code: string;
  reaction_name: string;
  alternative_names: string[];
  education_level: ChemicalReaction['education_level'];
  curriculum_topic: string;
  reaction_category: ReactionCategory;
  reaction_subcategory: string;
  description: string;
  learning_objectives: string[];
  reaction_reversibility: ChemicalReaction['reaction_reversibility'];
  confidence_status: ConfidenceStatus;
  source_records: string[];
  external_identifiers: Record<string, string>;
}

export interface AuthoringEquationConfig {
  molecular_equation: string;
  complete_ionic_equation: string;
  net_ionic_equation: string;
  reversible_notation: boolean;
  phase_notation: boolean;
  auto_generated_molecular: string;
}

export interface ConditionFieldEntry<T = string> {
  value: T | null;
  qualitative: string;
  unit: string;
  source: string;
  confidence: ConfidenceStatus;
  applicable_conditions: string;
}

export interface AuthoringConditionEntry {
  temperature: ConditionFieldEntry<number>;
  pressure: ConditionFieldEntry<number>;
  concentration: ConditionFieldEntry<number> & { species_formula?: string };
  solvent: ConditionFieldEntry<string>;
  ph: ConditionFieldEntry<number> & { range?: string };
  catalyst: ConditionFieldEntry<string>;
  physical_phase: ConditionFieldEntry<string>;
  reaction_environment: ConditionFieldEntry<string>;
  experimental_notes: ConditionFieldEntry<string>;
}

export interface AtomMappingEntry {
  mapping_id: string;
  element: string;
  atom_identifier: string;
  source_species_id: string;
  source_atom_index: number;
  destination_species_id: string;
  destination_atom_index: number;
  source_formal_charge: number;
  destination_formal_charge: number;
  notes: string;
}

export interface BondChangeEntry {
  change_id: string;
  change_type: BondChangeType;
  species_id: string;
  atom_a_index: number;
  atom_b_index: number;
  initial_order: 0 | 1 | 2 | 3;
  final_order: 0 | 1 | 2 | 3;
  is_dative?: boolean;
  notes: string;
}

export interface MechanismStepRecord {
  step_id: string;
  step_number: number;
  title: string;
  description: string;
  input_species_ids: string[];
  output_species_ids: string[];
  intermediate_species_ids: string[];
  atom_mapping_ids: string[];
  bond_change_ids: string[];
  charge_deltas: Array<{ species_id: string; delta: number }>;
  proton_transfers: Array<{ from_species_id: string; to_species_id: string; label: string }>;
  electron_transfers: Array<{
    from_species_id: string;
    to_species_id: string;
    electron_count: number;
    label: string;
  }>;
  reactive_events: string[];
  scientific_evidence: string;
  mechanism_confidence: MechanismClassification;
}

export interface AuthoringMechanismConfig {
  classification: MechanismClassification;
  mechanism_availability: MechanismAvailability;
  rationale: string;
  steps: MechanismStepRecord[];
}

export interface AuthoringObservationEntry {
  observation_id: string;
  kind: 'physical' | 'chemical';
  observation_type: string;
  observation_name: string;
  description: string;
  initial_state: string;
  final_state: string;
  applicable_conditions: string;
  source_reference: string;
  confidence_status: ConfidenceStatus;
  support_kind: 'qualitative' | 'quantitative';
  is_colorless_or_invisible: boolean;
}

export interface VisualColorConfig {
  element_color_standard: 'CPK_STANDARD';
  species_highlight_palette: 'ROLE_AND_CHARGE';
  bulk_solution_color: {
    initial_name: string;
    final_name: string;
    initial_rgba: [number, number, number, number];
    final_rgba: [number, number, number, number];
    is_colorless_initial: boolean;
    is_colorless_final: boolean;
    evidence_source: string;
    indicator_supported: boolean;
  };
}

export interface StageSpeciesLayout {
  x: number;
  y: number;
  z: number;
  yaw_deg: number;
  visible: boolean;
  highlight: 'none' | 'reactant' | 'product' | 'catalyst' | 'ion';
}

export interface DeclarativeStageEntry {
  stage_id: string;
  stage_code: string;
  stage_kind: DeclarativeStageKind;
  display_name: string;
  description: string;
  duration_sec: number;
  active_species_ids: string[];
  species_layouts: Record<string, StageSpeciesLayout>;
  highlighted_bond_change_ids: string[];
  observation_effects: {
    solution_color_name: string;
    solution_rgba: [number, number, number, number];
    is_colorless: boolean;
    gas_bubbles_intensity: number;
    gas_formula?: string;
    precipitate_intensity: number;
    precipitate_formula?: string;
    metal_deposit_intensity: number;
    metal_deposit_formula?: string;
    exothermic_intensity: number;
    dissolution_intensity: number;
    solvent_behavior: 'dispersed' | 'solvation_shell' | 'hydrating_ions' | 'none';
    reversible_oscillation?: boolean;
    implied_ph?: number;
  };
  scientific_classification: RepresentationStatus;
}

export type ScientificValidationPillar =
  | 'equation'
  | 'structure'
  | 'mechanism'
  | 'observation'
  | 'visualization'
  | 'provenance';

export interface ValidationPillarResult {
  pillar: ScientificValidationPillar;
  title: string;
  passed: boolean;
  errors: string[];
  warnings: string[];
  summary: string;
}

export interface AuthoringValidationReport {
  report_id: string;
  reaction_id: string;
  version: string;
  overall_status: ValidationResultStatus;
  pillars: ValidationPillarResult[];
  atom_balance: {
    conserved: boolean;
    reactant_counts: Record<string, number>;
    product_counts: Record<string, number>;
  };
  charge_balance: {
    conserved: boolean;
    reactant_charge: number;
    product_charge: number;
  };
  executed_at: string;
}

export interface ReactionAuthoringPackage {
  authoring_id: string;
  reaction_id: string;
  schema_version: '3.0.0';
  version: string;
  parent_version: string | null;
  workflow_status: AuthoringWorkflowStatus;
  is_educational_simplification: boolean;
  simplification_label: string | null;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  published_at: string | null;
  archived_at: string | null;
  review_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  info: AuthoringReactionInfo;
  participants: AuthoringParticipantEntry[];
  equation: AuthoringEquationConfig;
  conditions: AuthoringConditionEntry;
  mechanism: AuthoringMechanismConfig;
  atom_mappings: AtomMappingEntry[];
  bond_changes: BondChangeEntry[];
  observations: AuthoringObservationEntry[];
  visual_colors: VisualColorConfig;
  declarative_stages: DeclarativeStageEntry[];
  last_validation: AuthoringValidationReport | null;
}

export interface ReactionVersionSnapshot {
  snapshot_id: string;
  authoring_id: string;
  reaction_id: string;
  version: string;
  workflow_status: AuthoringWorkflowStatus;
  saved_at: string;
  saved_by: string;
  note: string;
  package_snapshot: ReactionAuthoringPackage;
}

export interface AuthoringAuditEntry {
  audit_id: string;
  timestamp: string;
  actor: string;
  role: AuthoringRole;
  action:
    | 'auth_setup'
    | 'auth_login'
    | 'auth_logout'
    | 'create_draft'
    | 'clone_draft'
    | 'import_record'
    | 'update_draft'
    | 'validate_record'
    | 'submit_review'
    | 'approve_record'
    | 'reject_record'
    | 'publish_record'
    | 'archive_record'
    | 'restore_version'
    | 'unauthorized_access';
  reaction_id: string | null;
  version: string | null;
  outcome: 'success' | 'denied' | 'failed';
  detail: string;
}

export interface AuthoringDatabaseState {
  schema_version: '3.0.0';
  packages: ReactionAuthoringPackage[];
  snapshots: ReactionVersionSnapshot[];
  audit_logs: AuthoringAuditEntry[];
}
