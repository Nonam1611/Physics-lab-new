export type OrganismId = 'ecoli' | 'phage_t4' | 'enveloped_ssrna';

export type GenomeTopology =
  | 'circular_dsdna'
  | 'linear_dsdna'
  | 'linear_ssrna_pos';

export type NucleicAcidKind = 'DNA' | 'RNA';

export type NucleotideBase = 'A' | 'T' | 'G' | 'C' | 'U';

export type BiologyWorkspaceTab =
  | 'cells_viruses'
  | 'genome_explorer'
  | 'gene_builder'
  | 'replication'
  | 'transcription'
  | 'translation'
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
