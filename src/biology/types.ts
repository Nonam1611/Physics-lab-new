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
  | 'evolution'
  | 'fungi'
  | 'cells_viruses'
  | 'cellular_activities'
  | 'genome_explorer'
  | 'gene_builder'
  | 'replication'
  | 'transcription'
  | 'translation'
  | 'genetic_engineering'
  | 'genetics'
  | 'neuro_virology'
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

// ============================================================
// P1 MOLECULAR ENGINEERING & CUSTOM GENE COMPILER TYPES
// ============================================================

export type CustomGeneSourceKind = 'user_input' | 'crispr_edited';

export interface CustomGeneRecord {
  id: string;
  symbol: string;
  nameVi: string;
  nameEn: string;
  sourceKind: CustomGeneSourceKind;
  parentGeneId?: string;
  editNoteVi?: string;
  editNoteEn?: string;
  createdAt: string;
  gene: GeneDefinition;
}

export interface DetectedOrfSpan {
  frame: 1 | 2 | 3;
  startIdx: number; // 0-based inclusive
  stopIdx: number; // 0-based inclusive start of stop codon (or last triplet start)
  endIdx: number; // 0-based inclusive end of ORF
  hasValidStop: boolean;
  lengthNt: number;
  aminoAcidCount: number;
}

export type RestrictionEnzymeId = 'EcoRI' | 'BamHI' | 'HindIII' | 'PstI' | 'SalI' | 'NotI';

export interface RestrictionCutSite {
  enzymeId: RestrictionEnzymeId;
  recognitionSeq: string;
  overhangNote: string;
  matchStartIdx: number; // 0-based start of motif
  cutTopIdx: number; // cleavage index on 5'->3' strand (number of bp before cut)
}

export interface DigestedFragment {
  index: number;
  startBp: number; // 0-based
  endBp: number; // exclusive
  lengthBp: number;
  leftEndLabel: string;
  rightEndLabel: string;
  sequencePreview: string;
}

export interface PamTargetSite {
  id: string;
  strand: '+' | '-';
  pamStartIdx: number; // 0-based start of 3-nt PAM in 5'->3' coding coordinates
  pamSeq: string;
  spacerStartIdx: number; // 0-based start of 20-nt spacer window
  spacer20: string; // 5'->3' spacer matching sgRNA (T->U in sgRNA)
  cutIndex: number; // DSB position (bp from 5' start)
  gcPercent: number;
}

export interface SequenceCompilationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  fastaHeader: string | null;
  acidKind: NucleicAcidKind;
  normalizedSeq5to3: string;
  gcPercent: number;
  tmCelsius: number;
  molecularWeightDa: number;
  detectedOrf: DetectedOrfSpan | null;
  allOrfs: DetectedOrfSpan[];
  restrictionSites: RestrictionCutSite[];
  pamSites: PamTargetSite[];
  geneDefinition: GeneDefinition | null;
}

export type CrisprRepairMode = 'nhej_del' | 'nhej_ins' | 'hdr_knockin';

export interface CrisprSimulationResult {
  valid: boolean;
  error?: string;
  targetGeneSymbol: string;
  pamSite: PamTargetSite | null;
  gRNA20: string;
  mismatchCount: number;
  mismatchedPositions: number[]; // 0..19 inside spacer
  cleavageEfficiencyPct: number;
  repairMode: CrisprRepairMode;
  indelBases: string;
  sequenceBefore: string;
  sequenceAfter: string;
  proteinBefore: string;
  proteinAfter: string;
  impactKind: 'knockout_frameshift' | 'premature_stop' | 'inframe_edit' | 'hdr_knockin' | 'no_cleavage';
  impactSummaryVi: string;
  impactSummaryEn: string;
  editedRecord: CustomGeneRecord | null;
}

export interface PcrCycleRow {
  cycle: number;
  totalDuplexCopies: number;
  intermediateStrands: number;
  exactAmpliconCopies: number;
  targetFractionPct: number;
}

export interface PcrSimulationResult {
  valid: boolean;
  error?: string;
  forwardPrimer: string;
  reversePrimer: string;
  tmForwardC: number;
  tmReverseC: number;
  recommendedTaC: number;
  annealingEfficiencyPct: number;
  nonSpecificRisk: boolean;
  ampliconStartBp: number;
  ampliconEndBp: number;
  ampliconLengthBp: number;
  ampliconSeq: string;
  cycles: number;
  cycleRows: PcrCycleRow[];
}

export interface GelBandSpec {
  id: string;
  lengthBp: number;
  relativeMigration: number; // 0..1 (top well to bottom anode)
  relativeIntensity: number; // 0.25..1.0
  label: string;
  sequencePreview?: string;
}

export interface GelLaneSpec {
  id: string;
  label: string;
  sourceKind: 'ladder' | 'uncut' | 'digest' | 'pcr' | 'crispr';
  bands: GelBandSpec[];
}

export interface SavedEngineeringRun {
  id: string;
  title: string;
  kind: 'crispr' | 'pcr' | 'gel';
  geneSymbol: string;
  summaryVi: string;
  summaryEn: string;
  createdAt: string;
  lanes?: GelLaneSpec[];
}

// ============================================================
// P2 GENETICS, MEIOSIS, PEDIGREE & POPULATION TYPES
// ============================================================

export type CrossMode = 'monohybrid' | 'dihybrid' | 'sex_linked' | 'abo_blood';

export type DominanceMode = 'complete' | 'incomplete' | 'codominance';

export type LinkagePhase = 'cis' | 'trans';

export interface GameteFreq {
  gamete: string;
  probability: number; // 0..1
  isRecombinant?: boolean;
}

export interface PunnettCell {
  rowIdx: number;
  colIdx: number;
  paternalGamete: string;
  maternalGamete: string;
  genotype: string;
  phenotypeVi: string;
  phenotypeEn: string;
  phenotypeKey: string;
  probability: number;
  color: string;
  sex?: 'M' | 'F';
}

export interface CrossRatioEntry {
  key: string;
  labelVi: string;
  labelEn: string;
  probability: number; // 0..1
  percent: number; // 0..100
  ratioOutOf16: number;
  color: string;
}

export interface CrossSimulationResult {
  mode: CrossMode;
  paternalGenotype: string;
  maternalGenotype: string;
  paternalGametes: GameteFreq[];
  maternalGametes: GameteFreq[];
  cells: PunnettCell[];
  phenotypeRatios: CrossRatioEntry[];
  genotypeRatios: CrossRatioEntry[];
  recombinationFreqPct: number;
}

export interface ChiSquareTrialResult {
  sampleSize: number;
  degreesOfFreedom: number;
  chiSquareValue: number;
  criticalValueP05: number;
  fitsExpectedModel: boolean;
  rows: Array<{
    key: string;
    labelVi: string;
    labelEn: string;
    observed: number;
    expected: number;
    chiContrib: number;
  }>;
}

export type InheritanceModeId = 'AD' | 'AR' | 'XLD' | 'XLR' | 'Mitochondrial';

export type PedigreeIndividualStatus = 'normal' | 'affected' | 'carrier';

export interface PedigreeIndividual {
  id: string;
  label: string;
  generation: 1 | 2 | 3;
  sex: 'M' | 'F';
  status: PedigreeIndividualStatus;
  fatherId?: string;
  motherId?: string;
  spouseId?: string;
}

export interface PedigreePreset {
  id: string;
  titleVi: string;
  titleEn: string;
  conditionVi: string;
  conditionEn: string;
  expectedMode: InheritanceModeId;
  members: PedigreeIndividual[];
}

export interface PedigreeModeEvaluation {
  mode: InheritanceModeId;
  nameVi: string;
  nameEn: string;
  compatible: boolean;
  likelihoodScore: number; // 0..100
  reasonsVi: string[];
  reasonsEn: string[];
}

export interface PedigreeAnalysisResult {
  evaluations: PedigreeModeEvaluation[];
  bestModes: InheritanceModeId[];
  affectedMales: number;
  affectedFemales: number;
  totalMembers: number;
  recurrenceRiskSummaryVi: string;
  recurrenceRiskSummaryEn: string;
}

export interface HardyWeinbergParams {
  initialP: number; // 0.01..0.99
  populationSizeN: number; // 20..5000
  fitnessAA: number; // 0..1.2
  fitnessAa: number; // 0..1.2
  fitnessaa: number; // 0..1.2
  mutationAtoA: number; // 0..0.05
  migrationRate: number; // 0..0.2
  migrantP: number; // 0..1
  generations: number; // 10..60
  enableDrift: boolean;
  seed: number;
}

export interface HardyWeinbergGenerationRow {
  generation: number;
  pDet: number;
  qDet: number;
  pDrift: number;
  qDrift: number;
  freqAA: number;
  freqAa: number;
  freqaa: number;
  expectedHeterozygosity: number;
}

export interface SavedGeneticsRun {
  id: string;
  title: string;
  kind: 'cross' | 'pedigree' | 'population';
  summaryVi: string;
  summaryEn: string;
  createdAt: string;
}

// ============================================================
// P3 VIROLOGY LIFE CYCLE & NEUROPHYSIOLOGY (HODGKIN-HUXLEY) TYPES
// ============================================================

export type VirusCycleMode = 'phage_lytic' | 'phage_lysogenic' | 'enveloped_ssrna';

export interface VirusKineticsParams {
  cycleMode: VirusCycleMode;
  moi: number; // Multiplicity of infection (0.1 .. 10)
  burstSize: number; // Progeny virions per productively infected cell (40 .. 300)
  eclipseMinutes: number; // 8 .. 24 min
  latentMinutes: number; // 18 .. 45 min
  uvInduction: boolean; // Triggers prophage excision in lysogenic cycle
  antiviralInhibitionPct: number; // 0 .. 90% inhibition of replication/protease
}

export interface VirusStageInfo {
  index: number;
  id: string;
  titleVi: string;
  titleEn: string;
  detailVi: string;
  detailEn: string;
  startProgress: number;
  endProgress: number;
}

export interface VirusKineticsRow {
  timeMin: number;
  intracellularVirions: number;
  extracellularPFU: number;
  viableHostPct: number;
  lysogenicHostPct: number;
  stageId: string;
}

export interface VirusSimulationResult {
  params: VirusKineticsParams;
  stages: VirusStageInfo[];
  timeline: VirusKineticsRow[];
  effectiveBurstSize: number;
  peakExtracellularPFU: number;
  hostSurvivalAt90MinPct: number;
  reproductionFactorR0: number;
}

export type ChannelBlockerType = 'none' | 'ttx' | 'tea' | 'lidocaine';

export type ActionPotentialPhase =
  | 'resting'
  | 'depolarization'
  | 'overshoot'
  | 'repolarization'
  | 'hyperpolarization'
  | 'subthreshold'
  | 'blocked';

export interface ActionPotentialParams {
  stimulusUaCm2: number; // 0 .. 40 uA/cm^2
  myelinated: boolean;
  axonDiameterUm: number; // 2 .. 20 um
  extracellularPotassiumMm: number; // 2.5 .. 12.0 mM (normal ~4.0 mM)
  blocker: ChannelBlockerType;
}

export interface ActionPotentialSample {
  timeMs: number;
  voltageMv: number;
  gNa: number; // mS/cm^2
  gK: number; // mS/cm^2
  mGate: number;
  hGate: number;
  nGate: number;
  phase: ActionPotentialPhase;
}

export interface ActionPotentialResult {
  params: ActionPotentialParams;
  samples: ActionPotentialSample[];
  restingPotentialMv: number;
  thresholdMv: number;
  peakMv: number;
  minUndershootMv: number;
  durationMs: number;
  fired: boolean;
  conductionVelocityMs: number;
  nernstPotassiumMv: number;
  synapticVesicleReleasePct: number;
  summaryVi: string;
  summaryEn: string;
}

export interface SavedNeuroVirologyRun {
  id: string;
  title: string;
  kind: 'virus' | 'neuron';
  summaryVi: string;
  summaryEn: string;
  createdAt: string;
}


