import type {
  ChemicalReaction,
  HydratedReactionRecord,
  PhysicalPhase,
  ReactionEquation,
  ValidationResultStatus,
} from '../types.ts';

export type RepresentationStatus = 'REFERENCE' | 'COMPUTED' | 'APPROXIMATE' | 'ILLUSTRATIVE';

export type CoordinateMethodLabel =
  | 'REFERENCE_3D_PROJECTION'
  | 'REFERENCE_2D_DEPICTION'
  | 'COMPUTED_2D_TOPOLOGY'
  | 'CONCEPTUAL_ION_OR_LATTICE';

export type BondChangeState =
  | 'UNCHANGED'
  | 'BREAKING'
  | 'FORMING'
  | 'ORDER_INCREASE'
  | 'ORDER_DECREASE'
  | 'IONIC_ASSOCIATION';

export type IndicatorKind = 'none' | 'phenolphthalein' | 'methyl_orange' | 'universal';

export type EquationViewMode = 'molecular' | 'complete_ionic' | 'net_ionic';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SimAtomNode {
  atom_uid: string;
  element: string;
  atomic_number: number;
  cpk_color: string;
  radius: number;
  label: string;
  originating_species_id: string;
  originating_molecule_uid: string;
  initial_formal_charge: number;
  final_formal_charge: number;
  partial_charge: number | null; // Approximate Pauling EN delta when supported
  lone_pairs_initial: number;
  lone_pairs_final: number;
  oxidation_state_initial: number | null;
  oxidation_state_final: number | null;
  role_tag: 'reactant' | 'catalyst' | 'lattice';
}

export interface SimBondEdge {
  bond_uid: string;
  atom_uid_a: string;
  atom_uid_b: string;
  initial_order: 0 | 1 | 2 | 3;
  final_order: 0 | 1 | 2 | 3;
  change_state: BondChangeState;
  is_dative?: boolean;
}

export interface SimMoleculeGroup {
  group_uid: string;
  species_id: string;
  species_name: string;
  formula: string;
  role: 'Reactant' | 'Product' | 'Catalyst' | 'Solvent' | 'Intermediate' | 'Spectator';
  phase: PhysicalPhase;
  formal_charge: number;
  atom_uids: string[];
  coordinate_method: CoordinateMethodLabel;
  coordinate_note: string;
  active_phase: 'always' | 'reactants' | 'products';
  equation_term_key: string;
}

export interface ProtonTransferEvent {
  id: string;
  proton_atom_uid: string;
  from_atom_uid: string;
  to_atom_uid: string;
  label: string;
}

export interface ElectronTransferEvent {
  id: string;
  from_atom_uid: string;
  to_atom_uid: string;
  electron_count: number;
  label: string;
}

export interface PhysicalStageEffects {
  solution_rgba: [number, number, number, number];
  solution_color_name: string;
  is_colorless: boolean;
  gas_bubbles_intensity: number; // 0..1
  gas_formula?: string;
  precipitate_intensity: number; // 0..1
  precipitate_formula?: string;
  precipitate_rgba?: [number, number, number, number];
  precipitate_color_label?: string;
  metal_deposit_intensity: number; // 0..1
  metal_deposit_formula?: string;
  exothermic_intensity: number; // 0..1
  dissolution_intensity: number; // 0..1
  solvent_behavior: 'dispersed' | 'solvation_shell' | 'hydrating_ions' | 'none';
  reversible_oscillation?: boolean;
  implied_ph?: number;
}

export interface SimStageDefinition {
  stage_index: number;
  stage_code: string;
  title: string;
  subtitle: string;
  representation_status: RepresentationStatus;
  is_conceptual: boolean;
  t_start: number;
  t_end: number;
  description: string;
  highlighted_reactant_species_ids: string[];
  highlighted_product_species_ids: string[];
  highlighted_equation_terms: string[];
  atom_positions_start: Record<string, Vec3>;
  atom_positions_end: Record<string, Vec3>;
  atom_charges_start: Record<string, number>;
  atom_charges_end: Record<string, number>;
  atom_lone_pairs_start: Record<string, number>;
  atom_lone_pairs_end: Record<string, number>;
  bond_states: Record<
    string,
    {
      visible_start: boolean;
      visible_end: boolean;
      order_start: 0 | 1 | 2 | 3;
      order_end: 0 | 1 | 2 | 3;
      highlight: BondChangeState;
    }
  >;
  proton_transfers: ProtonTransferEvent[];
  electron_transfers: ElectronTransferEvent[];
  chemical_events: string[];
  physical_effects: PhysicalStageEffects;
}

export interface ReactionCompletenessCheck {
  ready: boolean;
  validation_status: ValidationResultStatus;
  has_reactants: boolean;
  has_products: boolean;
  has_equation: boolean;
  has_structures_or_species: boolean;
  has_observations: boolean;
  has_conditions: boolean;
  mechanism_available: boolean;
  warnings: string[];
  errors: string[];
}

export interface ConservationAudit {
  atom_counts_reactant: Record<string, number>;
  atom_counts_product: Record<string, number>;
  atoms_conserved: boolean;
  charge_reactant: number;
  charge_product: number;
  charge_conserved: boolean;
  mapped_atom_count: number;
}

export interface CompiledReactionSimulation {
  reaction_id: string;
  reaction: ChemicalReaction;
  hydrated: HydratedReactionRecord;
  primary_equation: ReactionEquation | null;
  completeness: ReactionCompletenessCheck;
  atoms: SimAtomNode[];
  bonds: SimBondEdge[];
  molecules: SimMoleculeGroup[];
  stages: SimStageDefinition[];
  conservation: ConservationAudit;
  has_verified_mechanism: boolean;
  overall_representation_status: RepresentationStatus;
  sequence_note: string;
}

export interface EvaluatedAtomFrame {
  atom: SimAtomNode;
  pos: Vec3;
  formal_charge: number;
  lone_pairs: number;
  oxidation_state: number | null;
}

export interface EvaluatedBondFrame {
  bond: SimBondEdge;
  visible: boolean;
  order: number;
  opacity: number;
  highlight: BondChangeState;
}

export interface EvaluatedSimulationFrame {
  progress: number;
  effective_progress: number;
  stage: SimStageDefinition;
  stage_local_t: number;
  atoms: EvaluatedAtomFrame[];
  bonds: EvaluatedBondFrame[];
  active_molecule_group_uids: string[];
  physical_effects: PhysicalStageEffects;
}

export interface ChamberCameraState {
  zoom: number;
  panX: number;
  panY: number;
  tiltDeg: number; // 2.5D perspective pitch angle (-24..28 deg)
  yawDeg: number; // subtle horizontal 2.5D yaw (-24..24 deg)
}

export interface ChamberViewSettings {
  showLabels: boolean;
  showBonds: boolean;
  showCharges: boolean;
  showLonePairs: boolean;
  showSolvent: boolean;
  showObservations: boolean;
  showSpeciesHighlight: boolean;
  indicator: IndicatorKind;
  equationMode: EquationViewMode;
  playbackSpeed: number;
}
