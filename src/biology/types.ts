export type OrganismId = 'ecoli' | 'phage_t4' | 'enveloped_ssrna';

export type BiologySpecimenId = OrganismId | 'animal_cell' | 'plant_cell';

export type EukaryoticCellKind = 'animal' | 'plant';

export type AnimalCellVariant = 'standard' | 'ciliated' | 'microvilli' | 'flagellated';

export type PlantCellVariant = 'leaf_mesophyll' | 'root_parenchyma';

export type ExplorationLevel = 1 | 2 | 3 | 4;

export type GenomeTopology =
  | 'circular_dsdna'
  | 'linear_dsdna'
  | 'linear_ssrna_pos';

export type NucleicAcidKind = 'DNA' | 'RNA';

export type NucleotideBase = 'A' | 'T' | 'G' | 'C' | 'U';

export type BiologyWorkspaceTab =
  | 'cells_viruses'
  | 'cellular_activities'
  | 'genome_explorer'
  | 'gene_builder'
  | 'replication'
  | 'transcription'
  | 'translation'
  | 'protein_lab'
  | 'integrated'
  | 'validation';

export type GeneCategory = 'protein_coding' | 'functional_rna';

export type GeneRegionRole =
  | 'promoter'
  | 'utr5'
  | 'rbs'
  | 'start_codon'
  | 'cds'
  | 'stop_codon'
  | 'terminator'
  | 'rna_coding'
  | 'intergenic';

export type ReplicationModel = 'semiconservative' | 'conservative' | 'dispersive';

export type CameraMacroPreset =
  | 'isometric'
  | 'cutaway'
  | 'nucleoid_focus'
  | 'front'
  | 'top'
  | 'reset';

export type CameraMolecularPreset =
  | 'helix_overview'
  | 'polarity_5to3'
  | 'polarity_3to5'
  | 'hbond_macro'
  | 'single_nucleotide';

export type ProkaryoteMorphology = 'bacillus' | 'coccus' | 'spirillum';

export type GramStainType = 'gram_negative' | 'gram_positive';

export type GramComparisonMode = 'single' | 'side_by_side';

export type ScalePrecisionTag = 'textbook_reference' | 'estimated' | 'illustrative';

export type DataConfidenceLevel =
  | 'measured'
  | 'literature_derived'
  | 'estimated'
  | 'illustrative';

export type NuclearVisualizationMode = 'structural' | 'explanatory' | 'dynamic';

export type NuclearFocusSceneId =
  | 'overview'
  | 'nuclear_envelope'
  | 'npc_complex'
  | 'nuclear_lamina'
  | 'chromatin_nucleosome'
  | 'nucleolus_tripartite'
  | 'nuclear_bodies'
  | 'replication_repair'
  | 'transcription_rna'
  | 'cell_cycle_dynamics';

export type ChromatinDrillLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type HistoneModificationKey =
  | 'acetylation'
  | 'methylation_active'
  | 'methylation_repressive'
  | 'phosphorylation'
  | 'ubiquitination';

export type NuclearActivityKind =
  | 'nuclear_transport'
  | 'chromatin_remodeling'
  | 'ribosome_biogenesis'
  | 'dna_replication_repair'
  | 'transcription_rna_processing'
  | 'nuclear_cell_cycle';

export type NpcTransportDirection = 'import' | 'export' | 'passive_small' | 'rna_export';
export type ChromatinStateMode = 'euchromatin' | 'heterochromatin';
export type NpcMolecularCategory =
  | 'scaffold_nup'
  | 'fg_nup'
  | 'membrane_nup'
  | 'transport_factor';
export type ChromatinRemodelingAction = 'none' | 'slide' | 'reposition' | 'evict';
export type P5TrackableCargoId = 'none' | 'mrna' | 'nls_cargo' | 'pre40s' | 'pre60s';
export type P5PathwayFlowId = 'all' | 'mrna_biogenesis' | 'rrna_biogenesis';

// P6 DNA Replication & Repair types
export type DnaLesionKind = 'none' | 'mismatch_gt' | 'oxidized_8oxog_u' | 'uv_cpd_dimer' | 'dsb_break';
export type DnaRepairPathwayId = 'mmr' | 'ber' | 'ner' | 'hr' | 'nhej';

// P7 Transcription & Alternative Splicing types
export type RnaPolymeraseKind = 'pol1' | 'pol2' | 'pol3';

export interface EukaryoticExonSegment {
  id: string;
  labelVi: string;
  labelEn: string;
  codingDna5to3: string; // exact coding-strand triplet-aligned DNA bases
  optional: boolean;
  domainVi: string;
  domainEn: string;
}

export interface EukaryoticPreMrnaGeneSpec {
  id: string;
  symbol: string;
  titleVi: string;
  titleEn: string;
  intron5ss: string; // e.g. 'GU'
  branchPoint: string; // e.g. 'A'
  intron3ss: string; // e.g. 'AG'
  exons: EukaryoticExonSegment[];
}

export interface ComputedEukSplicingResult {
  includedExonIds: string[];
  preMrnaLengthNt: number;
  matureMrnaRna5to3: string;
  cappedAndTailedSummaryEn: string;
  cappedAndTailedSummaryVi: string;
  polypeptide: CodonEntry[];
  isoformLabelVi: string;
  isoformLabelEn: string;
  hasStopCodon: boolean;
}

export interface DnaLesionRepairTelemetry {
  lesionKind: DnaLesionKind;
  lesionLabelVi: string;
  lesionLabelEn: string;
  pathwayId: DnaRepairPathwayId;
  pathwayNameVi: string;
  pathwayNameEn: string;
  sequenceBefore5to3: string;
  sequenceAfter5to3: string;
  templatePartner3to5: string;
  fidelityNoteVi: string;
  fidelityNoteEn: string;
  cellCycleGated: boolean;
  gateWarningVi: string | null;
  gateWarningEn: string | null;
}

// P8 Nuclear Dynamics & Cell Cycle types
export type CellCyclePhaseId =
  | 'g1'
  | 's'
  | 'g2'
  | 'prophase'
  | 'prometaphase'
  | 'metaphase'
  | 'anaphase'
  | 'telophase_cytokinesis';

export interface NucleosomeBuilderState {
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  hiddenHistones: Record<string, boolean>;
  dnaSeparated: boolean;
  compareConfigMode: boolean;
  activeGeneSymbol: string;
}

export type StructureTreeGroupId = 'external' | 'envelope' | 'cytoplasm' | 'genetic';

export interface ProkaryoteStrainConfig {
  morphology: ProkaryoteMorphology;
  gramType: GramStainType;
  comparisonMode: GramComparisonMode;
  hasPili: boolean;
  hasFlagellum: boolean;
  hasPlasmid: boolean;
  hasCapsule: boolean;
}

export interface AnatomicalPart {
  id: string;
  nameVi: string;
  nameEn: string;
  layerGroup: 'envelope' | 'surface' | 'cytoplasm' | 'genome' | 'machinery';
  treeGroup?: StructureTreeGroupId;
  categoryLabelVi: string;
  categoryLabelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  compositionVi: string;
  compositionEn: string;
  functionSummaryVi: string;
  functionSummaryEn: string;
  keyFeaturesVi: string;
  keyFeaturesEn: string;
  molecularNoteVi: string;
  molecularNoteEn: string;
  // Extended 9-field Scientific Inspector metadata
  locationVi?: string;
  locationEn?: string;
  sizeScaleVi?: string;
  sizeScaleEn?: string;
  scalePrecision?: ScalePrecisionTag;
  scientificRefVi?: string;
  scientificRefEn?: string;
  relatedPartIds?: string[];
  // Gram-positive strain contrast metadata (never mixes Gram+ and Gram- traits)
  gramPositiveExclude?: boolean;
  gramPositiveCompositionVi?: string;
  gramPositiveCompositionEn?: string;
  gramPositiveFunctionVi?: string;
  gramPositiveFunctionEn?: string;
  gramPositiveSizeVi?: string;
  gramPositiveSizeEn?: string;
  gramPositiveNoteVi?: string;
  gramPositiveNoteEn?: string;
  isGenomeTrigger?: boolean;
  optionalStrain?: boolean;
}

export interface GeneRegionSpan {
  role: GeneRegionRole;
  labelVi: string;
  labelEn: string;
  startIdx: number; // 0-based inclusive within the gene sequence
  endIdx: number; // 0-based inclusive
  color: string;
  noteVi: string;
  noteEn: string;
}

export interface GeneDefinition {
  id: string;
  symbol: string;
  nameVi: string;
  nameEn: string;
  organismId: OrganismId;
  category: GeneCategory;
  strand: '+' | '-';
  genomeStartBp: number;
  genomeEndBp: number;
  /**
   * For dsDNA organisms: coding (sense) strand 5' -> 3' sequence containing A, T, G, C.
   * For +ssRNA viruses: positive-sense genomic RNA 5' -> 3' containing A, U, G, C.
   */
  sequence5to3: string;
  acidKind: NucleicAcidKind;
  regions: GeneRegionSpan[];
  productNameVi: string;
  productNameEn: string;
  molecularFunctionVi: string;
  molecularFunctionEn: string;
  cellularRoleVi: string;
  cellularRoleEn: string;
  interactionNotesVi: string;
  interactionNotesEn: string;
}

export interface OrganismProfile {
  id: OrganismId;
  kind: 'bacteria' | 'virus';
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  taxonomyVi: string;
  taxonomyEn: string;
  genomeTopology: GenomeTopology;
  acidKind: NucleicAcidKind;
  isDoubleStranded: boolean;
  genomeSizeLabel: string;
  scientificGuardrailVi: string;
  scientificGuardrailEn: string;
  referenceDiagramUrl?: string;
  parts: AnatomicalPart[];
  genes: GeneDefinition[];
}

export interface SequenceMutation {
  type: 'none' | 'substitute' | 'insert' | 'delete';
  index: number; // 0-based index within gene sequence5to3
  base: NucleotideBase;
}

export interface CodonEntry {
  codonIndex: number;
  startNtIndex: number;
  codon: string;
  anticodon: string;
  aminoAcidCode3: string;
  aminoAcidCode1: string;
  aminoAcidNameVi: string;
  aminoAcidNameEn: string;
  chemicalClass: 'hydrophobic' | 'polar' | 'positive' | 'negative' | 'special' | 'stop';
  isStart: boolean;
  isStop: boolean;
}

export interface ComputedGeneState {
  gene: GeneDefinition;
  organism: OrganismProfile;
  effectiveSequence5to3: string; // mutated or wild-type 5'->3'
  wildTypeSequence5to3: string;
  codingStrand5to3: string;
  templateStrand3to5: string; // exact template complementary to coding/RNA
  rnaTranscript5to3: string; // exact 5'->3' RNA from promoter/start..terminator
  codingRegionRna5to3: string; // ORF RNA from Start Codon to Stop Codon (if protein_coding)
  codons: CodonEntry[];
  polypeptide: CodonEntry[]; // stops before first Stop codon
  wildTypePolypeptide: CodonEntry[];
  mutationSummaryVi: string;
  mutationSummaryEn: string;
  mutationKind: 'wild_type' | 'silent' | 'missense' | 'nonsense' | 'frameshift' | 'non_coding_edit';
  gcPercent: number;
  molecularWeightDa: number;
  isMutated: boolean;
}

export interface NucleotideInspection {
  index: number;
  position1Based: number;
  base: NucleotideBase;
  complementBase: NucleotideBase | null;
  hydrogenBonds: number;
  baseClass: 'Purine' | 'Pyrimidine';
  sugarNameVi: string;
  sugarNameEn: string;
  phosphateGroup: string;
  strandPolarity: string;
  regionRole: GeneRegionRole;
  regionLabelVi: string;
  regionLabelEn: string;
  codonIndex: number | null;
  codonTriplet: string | null;
  aminoAcidLabel: string | null;
}

export interface ReplicationGenerationRow {
  generation: number;
  totalMolecules: number;
  parentalPureCount: number;
  hybridSemiCount: number;
  newlySynthesizedCount: number;
  dispersiveHeavyFraction: number; // 1 / 2^n
  strandsPerMolecule: Array<{
    left: 'parental' | 'new' | 'hybrid';
    right: 'parental' | 'new' | 'hybrid';
  }>;
  descriptionVi: string;
  descriptionEn: string;
}

export interface ValidationCheckResult {
  id: string;
  category:
    | '3D Structure'
    | 'Genome'
    | 'Gene'
    | 'DNA'
    | 'Replication'
    | 'Transcription'
    | 'Translation'
    | 'Parameters'
    | 'Integration';
  titleVi: string;
  titleEn: string;
  passed: boolean;
  expectedSummary: string;
  observedSummary: string;
}

export interface EntityBreadcrumbNode {
  level: 'organism' | 'genome' | 'gene' | 'process' | 'product';
  labelVi: string;
  labelEn: string;
  detail: string;
  targetTab: BiologyWorkspaceTab;
}

// ============================================================
// EUKARYOTIC CELL EXPLORER & CELLULAR ACTIVITY ENGINE TYPES
// ============================================================

export type EukaryoteTreeGroupId =
  | 'boundaries'
  | 'genetic'
  | 'endomembrane'
  | 'energy_plastids'
  | 'cytoskeleton_specialties';

export type CellularActivityId =
  | 'gene_expression'
  | 'mitochondrial_respiration'
  | 'photosynthesis'
  | 'intracellular_digestion'
  | 'membrane_transport'
  | 'cytoskeleton_transport'
  | 'cell_signaling'
  | 'nuclear_transport'
  | 'chromatin_remodeling'
  | 'ribosome_biogenesis'
  | 'dna_replication_repair'
  | 'transcription_rna_processing'
  | 'nuclear_cell_cycle';

export type ProteinPathwayMode = 'cytosolic' | 'secreted' | 'membrane';

export interface EukaryoticPresenceCondition {
  cellKinds: EukaryoticCellKind[];
  animalVariants?: AnimalCellVariant[];
  plantVariants?: PlantCellVariant[];
  requiresEcm?: boolean;
  excludedNoteVi?: string;
  excludedNoteEn?: string;
}

export interface EukaryoticStructureNode {
  structureId: string;
  parentId: string | null;
  childIds: string[];
  level: 1 | 2 | 3 | 4;
  structureType:
    | 'cell_boundary'
    | 'nucleus_component'
    | 'endomembrane_organelle'
    | 'bioenergetic_organelle'
    | 'cytoskeleton_network'
    | 'specialized_appendage'
    | 'substructure'
    | 'molecular_complex';
  treeGroup?: EukaryoteTreeGroupId;
  nameVi: string;
  nameEn: string;
  compositionVi: string;
  compositionEn: string;
  geometryVi: string;
  geometryEn: string;
  biologicalFunctionVi: string;
  biologicalFunctionEn: string;
  locationVi: string;
  locationEn: string;
  scaleVi: string;
  scaleEn: string;
  scalePrecision: ScalePrecisionTag;
  confidenceTag?: DataConfidenceLevel;
  pdbIds?: string[];
  emdbIds?: string[];
  multiscaleDepthLabel?: string;
  nuclearFocusTarget?: NuclearFocusSceneId;
  chromatinDefaultLevel?: ChromatinDrillLevel;
  npcMolecularCategory?: NpcMolecularCategory;
  accuracyClassificationVi?: string;
  accuracyClassificationEn?: string;
  organismIsoformsVi?: string;
  organismIsoformsEn?: string;
  presenceConditions: EukaryoticPresenceCondition;
  associatedProcesses: CellularActivityId[];
  relatedStructureIds: string[];
  scientificReferencesVi: string;
  scientificReferencesEn: string;
  advancedNotesVi: string;
  advancedNotesEn: string;
  validationStatus: 'verified' | 'illustrative';
  supportsLevel2Detail?: boolean;
  plantSpecificNoteVi?: string;
  plantSpecificNoteEn?: string;
}

export interface ActivityParameterSpec {
  id: string;
  labelVi: string;
  labelEn: string;
  kind: 'select' | 'range' | 'boolean';
  options?: Array<{ value: string; labelVi: string; labelEn: string }>;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  defaultValue: string | number | boolean;
}

export interface ActivityStageSpec {
  id: string;
  order: number;
  startProgress: number;
  endProgress: number;
  compartmentVi: string;
  compartmentEn: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  activeStructureIds: string[];
}

export interface ActivityTransitionSpec {
  fromStageId: string;
  toStageId: string;
  conditionVi: string;
  conditionEn: string;
}

export interface CellularActivityDefinition {
  processId: CellularActivityId;
  implementedInWave: 1 | 2;
  applicableCellKinds: EukaryoticCellKind[];
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  initialStateVi: string;
  initialStateEn: string;
  components: string[]; // structureIds linked cleanly to EukaryoticStructureNode
  stages: ActivityStageSpec[];
  stateTransitions: ActivityTransitionSpec[];
  parameters: ActivityParameterSpec[];
  outputsVi: string;
  outputsEn: string;
  biologicalConstraintsVi: string[];
  biologicalConstraintsEn: string[];
  validationRules: string[];
  scientificRefVi: string;
  scientificRefEn: string;
}

export type DigestionMode = 'phagocytosis' | 'autophagy' | 'peroxisome_detox';
export type MembraneTransportMode = 'passive_channel' | 'active_pump' | 'osmosis_tonicity';
export type OsmoticTonicity = 'hypotonic' | 'isotonic' | 'hypertonic';
export type CytoskeletonMotorMode = 'kinesin_anterograde' | 'dynein_retrograde' | 'actin_myosin';
export type CellSignalingMode = 'receptor_cascade' | 'direct_junction';

export interface CellularActivityParams {
  proteinPathway: ProteinPathwayMode;
  lightIntensity: number; // 0..100 %
  co2Level: number; // 0..100 %
  oxygenAvailable: boolean;
  cellKind: EukaryoticCellKind;
  digestionMode: DigestionMode;
  transportMode: MembraneTransportMode;
  tonicity: OsmoticTonicity;
  motorDirection: CytoskeletonMotorMode;
  signalPresent: boolean;
  signalingMode: CellSignalingMode;
  // U1/P2-P5 Nuclear Activity Simulation parameters
  npcDirection: NpcTransportDirection;
  ranGradientActive: boolean;
  cargoSizeKDa: number;
  chromatinState: ChromatinStateMode;
  histoneAcetylated: boolean;
  histoneH1Bound: boolean;
  remodelingAction?: ChromatinRemodelingAction;
  // P6–P8 Nuclear Advanced Simulation parameters
  replicationLesion: DnaLesionKind;
  repairPathway: DnaRepairPathwayId;
  proofreadingEnabled: boolean;
  activePolymerase: RnaPolymeraseKind;
  includedOptionalExons: Record<string, boolean>;
  rnaQcFaulty: boolean;
  cellCyclePhase: CellCyclePhaseId;
}

export interface EukaryoticValidationCheck {
  id: string;
  suite:
    | 'structural'
    | 'interaction'
    | 'process'
    | 'integration'
    | 'regression'
    | 'u1_nuclear'
    | 'wave2_pending';
  titleVi: string;
  titleEn: string;
  status: 'PASS' | 'FAIL' | 'INCOMPLETE';
  expectedSummary: string;
  observedSummary: string;
}

