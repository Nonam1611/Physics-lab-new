// Unified Chemical Data Model — ChemLab Molecular Reaction Chamber (Part 01)
// Strictly isolated data foundation for Reaction Database & Scientific Knowledge.

export type ConfidenceStatus =
  | 'EXPERIMENTAL'
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'ILLUSTRATIVE'
  | 'UNVERIFIED';

export type ValidationResultStatus = 'PASSED' | 'WARNING' | 'FAILED';

export type MechanismAvailability = 'NOT_PROVIDED' | 'PARTIAL' | 'AVAILABLE';

export type PhysicalPhase = 's' | 'l' | 'g' | 'aq' | 'unknown';

export type ParticipantRole =
  | 'Reactant'
  | 'Product'
  | 'Catalyst'
  | 'Reagent'
  | 'Solvent'
  | 'Intermediate'
  | 'Other';

export type ReactionSide = 'reactant' | 'product' | 'condition' | 'other';

export type ExternalSourceKey = 'pubchem' | 'ord' | 'nist' | 'rhea' | 'chebi' | 'local_preset' | 'curriculum';

// =========================================================================
// J. DATA SOURCE & PROVENANCE
// =========================================================================

export interface DataSource {
  source_id: string;
  source_name: string;
  source_type: ExternalSourceKey | 'reference_literature';
  source_url: string;
  external_record_id: string;
  license: string;
  attribution: string;
  retrieved_at: string;
  dataset_version: string;
  original_record_reference: string;
}

// =========================================================================
// A. CHEMICAL COMPOUND
// =========================================================================

export interface CompoundIdentifiers {
  pubchem_cid?: number;
  chebi_id?: string;
  cas_number?: string;
  nist_id?: string;
  inchikey?: string;
  inchi?: string;
  smiles?: string;
  isomeric_smiles?: string;
  local_preset_id?: string;
}

export interface ChemicalCompound {
  id: string;
  canonical_name: string;
  alternative_names: string[];
  chemical_formula: string;
  molecular_weight: number;
  compound_type:
    | 'inorganic_acid'
    | 'organic_acid'
    | 'inorganic_base'
    | 'salt'
    | 'oxide'
    | 'alcohol'
    | 'ester'
    | 'element'
    | 'solvent'
    | 'ion'
    | 'biochemical'
    | 'other';
  molecular_charge: number;
  preferred_phase: PhysicalPhase;
  educational_topics: string[];
  description: string;
  identifiers: CompoundIdentifiers;
  source_records: string[]; // DataSource.source_id[]
  created_at: string;
  updated_at: string;
}

// =========================================================================
// B. MOLECULAR STRUCTURE (Strict Separation: Topology vs Geometry)
// =========================================================================

export interface TopologyAtomInfo {
  atom_index: number;
  element: string;
  atomic_number: number;
  formal_charge: number;
  isotope?: number;
  hydrogen_count?: number;
  hybridization?: 'sp' | 'sp2' | 'sp3' | 'unknown';
  label?: string;
}

export interface TopologyBondInfo {
  bond_index: number;
  atom_a: number;
  atom_b: number;
  bond_order: 1 | 2 | 3;
  is_aromatic?: boolean;
  is_dative?: boolean;
  stereochemistry?: 'none' | 'up' | 'down' | 'cis' | 'trans' | 'E' | 'Z';
}

export interface MolecularTopology {
  atom_count: number;
  bond_count: number;
  connectivity_verified: boolean;
  stereocenters_count?: number;
  stereochemistry_notes?: string;
}

export interface CoordinatePoint {
  atom_index: number;
  x: number;
  y: number;
  z?: number; // Strictly omitted or undefined when only 2D coordinates exist
}

export interface CoordinateRecord {
  coordinate_id: string;
  dimension: '2D' | '3D';
  conformer_id?: string;
  coordinates: CoordinatePoint[];
  units: 'Angstrom' | 'arbitrary_2d';
  generation_method: string;
  provenance_source_id: string;
  available: boolean;
  notes?: string;
}

export interface CoordinateProvenance {
  has_2d: boolean;
  has_3d: boolean;
  conformer_source: string;
  method_note: string;
  fabricated: false; // Invariant flag: never fabricate missing 3D coordinates
}

export interface MolecularStructure {
  id: string;
  compound_id: string;
  smiles: string | null;
  isomeric_smiles: string | null;
  inchi: string | null;
  inchikey: string | null;
  molecular_topology: MolecularTopology;
  atom_information: TopologyAtomInfo[];
  bond_information: TopologyBondInfo[];
  formal_charges: Array<{ atom_index: number; charge: number }>;
  stereochemistry: string | null;
  coordinate_records: CoordinateRecord[];
  coordinate_provenance: CoordinateProvenance;
  structure_source: string; // DataSource.source_id
}

// =========================================================================
// C. CHEMICAL SPECIES
// =========================================================================

export interface ChemicalSpecies {
  id: string;
  compound_id: string | null;
  species_name: string;
  chemical_formula: string;
  formal_charge: number;
  oxidation_state_when_known: Record<string, number> | null;
  phase: PhysicalPhase;
  species_role: 'molecule' | 'cation' | 'anion' | 'atom_solid' | 'hydrate_ion' | 'radical' | 'other';
  source_reference: string; // DataSource.source_id
}

// =========================================================================
// D. CHEMICAL REACTION
// =========================================================================

export type ReactionCategory =
  | 'ACID IONIZATION'
  | 'WEAK ACID EQUILIBRIUM'
  | 'WEAK BASE EQUILIBRIUM'
  | 'PRECIPITATION'
  | 'CARBONATE REACTION'
  | 'REDOX REACTION'
  | 'NEUTRALIZATION'
  | 'ESTERIFICATION'
  | 'ADDITION REACTION'
  | 'BIOCHEMICAL_RHEA'
  | 'ORGANIC_SYNTHESIS_ORD'
  | 'OTHER';

export interface ChemicalReaction {
  id: string;
  reaction_code: string;
  reaction_name: string;
  alternative_names: string[];
  reaction_category: ReactionCategory;
  reaction_subcategory: string;
  education_level: 'Grade 10' | 'Grade 11' | 'Grade 12' | 'University / Reference';
  curriculum_topic: string;
  summary: string;
  reaction_reversibility: 'irreversible' | 'reversible' | 'equilibrium';
  source_records: string[]; // DataSource.source_id[]
  provenance: {
    primary_source_id: string;
    curated_by: string;
    external_identifiers: Record<string, string>;
    notes: string;
  };
  confidence_status: ConfidenceStatus;
  validation_status: ValidationResultStatus;
  mechanism_availability: MechanismAvailability;
  created_at: string;
  updated_at: string;
}

// =========================================================================
// E. REACTION PARTICIPANT
// =========================================================================

export interface ReactionParticipant {
  id: string;
  reaction_id: string;
  species_id: string;
  participant_role: ParticipantRole;
  stoichiometric_coefficient: number | null; // null only for non-stoichiometric catalyst/solvent
  phase: PhysicalPhase;
  reaction_side: ReactionSide;
  source_reference: string;
}

// =========================================================================
// F. REACTION EQUATION
// =========================================================================

export interface StructuredEquationTerm {
  species_id: string;
  formula: string;
  formal_charge: number;
  coefficient: number;
  phase: PhysicalPhase;
  role: ParticipantRole;
}

export interface ReactionEquation {
  id: string;
  reaction_id: string;
  molecular_equation: string | null;
  complete_ionic_equation: string | null;
  net_ionic_equation: string | null;
  reversible_notation: boolean;
  phase_notation: boolean;
  display_format: string;
  structured_participants: {
    reactants: StructuredEquationTerm[];
    products: StructuredEquationTerm[];
    catalysts_and_solvents: Array<{
      species_id: string;
      formula: string;
      role: ParticipantRole;
      phase: PhysicalPhase;
    }>;
  };
  equation_validation_status: ValidationResultStatus;
}

// =========================================================================
// G. REACTION CONDITIONS
// =========================================================================

export interface ReactionCondition {
  id: string;
  reaction_id: string;
  temperature: { value: number; unit: 'K' | '°C' } | null;
  pressure: { value: number; unit: 'atm' | 'bar' | 'kPa' | 'Pa' } | null;
  concentration: { value: number; unit: 'mol/L' | 'M' | '% w/w'; species_formula?: string } | null;
  solvent: string | null;
  ph: { value?: number; range?: string; note?: string } | null;
  catalyst: string | null;
  physical_phase: string | null;
  other_conditions: string | null;
  units_summary: string;
  source_reference: string;
  confidence_status: ConfidenceStatus;
}

// =========================================================================
// H. OBSERVATIONS (Physical & Chemical)
// =========================================================================

export interface PhysicalObservation {
  id: string;
  reaction_id: string;
  observation_type:
    | 'color'
    | 'precipitate_formation'
    | 'gas_evolution'
    | 'dissolution'
    | 'phase_change'
    | 'temperature_change'
    | 'odor'
    | 'other';
  description: string;
  applicable_conditions: string;
  data_source: string;
  confidence_status: ConfidenceStatus;
  support_kind: 'qualitative' | 'quantitative';
  is_colorless_or_invisible?: boolean;
  visualization_distinction_note?: string;
}

export interface ChemicalObservation {
  id: string;
  reaction_id: string;
  observation_type:
    | 'species_formation'
    | 'proton_transfer'
    | 'electron_transfer'
    | 'oxidation_state_change'
    | 'bond_change'
    | 'functional_group_transformation'
    | 'chemical_equilibrium'
    | 'other';
  description: string;
  applicable_conditions: string;
  data_source: string;
  confidence_status: ConfidenceStatus;
  support_kind: 'qualitative' | 'quantitative';
}

// =========================================================================
// I. SCIENTIFIC PROPERTY
// =========================================================================

export interface ScientificProperty {
  id: string;
  entity_type: 'compound' | 'species' | 'reaction';
  entity_id: string;
  property_name: string;
  numerical_value: number | null;
  text_value?: string;
  unit: string;
  phase: PhysicalPhase;
  temperature_k?: number | null;
  pressure_kpa?: number | null;
  conditions: string;
  method: string;
  source: string; // DataSource.source_id
  uncertainty?: string | null;
  limitations?: string | null;
  confidence_status: ConfidenceStatus;
}

// =========================================================================
// K/L. VALIDATION REPORT
// =========================================================================

export interface ValidationCheckDetail {
  check_name:
    | 'formula_validation'
    | 'atom_conservation'
    | 'charge_conservation'
    | 'stoichiometric_validation'
    | 'structure_validation'
    | 'source_validation';
  passed: boolean;
  summary: string;
  details?: Record<string, unknown>;
}

export interface ValidationReport {
  validation_id: string;
  entity_type: 'compound' | 'structure' | 'species' | 'reaction' | 'equation';
  entity_id: string;
  validation_method: string;
  validation_result: ValidationResultStatus;
  errors: string[];
  warnings: string[];
  checks: ValidationCheckDetail[];
  validation_timestamp: string;
}

// =========================================================================
// DISAMBIGUATION CANDIDATES & IMPORT LOGS (Sections V & X)
// =========================================================================

export interface DisambiguationCandidate {
  candidate_id: string;
  source: ExternalSourceKey;
  external_id: string;
  name: string;
  formula: string;
  charge: number;
  smiles?: string | null;
  inchi?: string | null;
  inchikey?: string | null;
  has_3d?: boolean;
  url: string;
  reason: string;
}

export interface AmbiguousMatchRecord {
  ambiguity_id: string;
  query: string;
  source: ExternalSourceKey;
  created_at: string;
  resolved: boolean;
  selected_candidate_id?: string;
  candidates: DisambiguationCandidate[];
  note: string;
}

export interface ExternalImportLog {
  log_id: string;
  source: ExternalSourceKey;
  action: 'search' | 'fetch' | 'import' | 'seed' | 'validate';
  query: string;
  status: 'success' | 'ambiguous' | 'partial' | 'cached' | 'error' | 'rate_limited';
  message: string;
  records_affected: number;
  duration_ms: number;
  timestamp: string;
}

// =========================================================================
// UNIFIED DATABASE CONTAINER
// =========================================================================

export interface ReactionChamberDatabase {
  schema_version: string; // '1.0.0'
  dataset_version: string;
  updated_at: string;
  compounds: ChemicalCompound[];
  structures: MolecularStructure[];
  species: ChemicalSpecies[];
  reactions: ChemicalReaction[];
  participants: ReactionParticipant[];
  equations: ReactionEquation[];
  conditions: ReactionCondition[];
  physical_observations: PhysicalObservation[];
  chemical_observations: ChemicalObservation[];
  scientific_properties: ScientificProperty[];
  data_sources: DataSource[];
  validation_reports: ValidationReport[];
  ambiguous_matches: AmbiguousMatchRecord[];
  import_logs: ExternalImportLog[];
}

export interface HydratedReactionRecord {
  reaction: ChemicalReaction;
  equations: ReactionEquation[];
  participants: Array<ReactionParticipant & { species: ChemicalSpecies | null; compound: ChemicalCompound | null }>;
  conditions: ReactionCondition[];
  physical_observations: PhysicalObservation[];
  chemical_observations: ChemicalObservation[];
  properties: ScientificProperty[];
  sources: DataSource[];
  validation_reports: ValidationReport[];
}
