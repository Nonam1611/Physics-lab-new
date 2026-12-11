export type ProteinProvenanceKind = 'experimental' | 'predicted';

export type SecondaryStructureKind = 'helix' | 'sheet' | 'turn' | 'loop';

export type ResidueChemicalClass =
  | 'hydrophobic'
  | 'polar'
  | 'positive'
  | 'negative'
  | 'special';

export type ProteinRepresentation =
  | 'cartoon'
  | 'backbone'
  | 'ball_and_stick'
  | 'space_filling'
  | 'surface';

export type ProteinColorScheme =
  | 'chain'
  | 'secondary_structure'
  | 'residue_chemistry'
  | 'domain'
  | 'sequence_position'
  | 'confidence';

export type AssemblyViewMode = 'biological_assembly' | 'asymmetric_unit';

export interface ProteinAtom {
  atomIndex: number;
  serial: number;
  atomName: string;
  element: string;
  x: number;
  y: number;
  z: number;
  chainId: string;
  authChainId: string;
  seqId: number;
  authSeqId: number;
  resName3: string;
  resName1: string;
  residueKey: string;
  isBackbone: boolean;
  isHet: boolean;
  occupancy: number;
  /** Crystallographic B-factor (Å²) — strictly null for AlphaFold predicted structures */
  bFactor: number | null;
  /** AlphaFold per-residue pLDDT (0..100) — strictly null for experimental structures */
  pLDDT: number | null;
}

export interface ProteinBond {
  a: number;
  b: number;
  order: 1 | 2;
  isDisulfide?: boolean;
}

export interface ProteinResidue {
  key: string;
  chainId: string;
  authChainId: string;
  seqId: number;
  authSeqId: number;
  code3: string;
  code1: string;
  nameVi: string;
  nameEn: string;
  chemicalClass: ResidueChemicalClass;
  hydrophobicity: number; // Kyte-Doolittle (-4.5 .. +4.5)
  secondaryStructure: SecondaryStructureKind;
  secondaryRegionId: string | null;
  domainId: string | null;
  /** Experimental mean B-factor across residue atoms; null if predicted */
  bFactorMean: number | null;
  /** AlphaFold pLDDT confidence score (0..100); null if experimental */
  pLDDT: number | null;
  isMissing: boolean;
  caAtomIndex: number | null;
  atomIndices: number[];
}

export interface ProteinSecondaryRegion {
  id: string;
  kind: SecondaryStructureKind;
  label: string;
  chainId: string;
  startSeqId: number;
  endSeqId: number;
  assignedBy: 'experimental_annotation' | 'model_annotation' | 'ca_geometry_estimate';
  sheetId?: string;
}

export interface ProteinDomain {
  id: string;
  nameVi: string;
  nameEn: string;
  chainId: string;
  startSeqId: number;
  endSeqId: number;
  descriptionVi: string;
  descriptionEn: string;
  color: string;
  source: string;
}

export interface ProteinDisulfideBond {
  id: string;
  chainA: string;
  seqIdA: number;
  authSeqIdA: number;
  atomIndexA: number;
  chainB: string;
  seqIdB: number;
  authSeqIdB: number;
  atomIndexB: number;
  distanceAngstrom: number;
  kind: 'intra_chain' | 'inter_chain';
}

export interface ProteinLigand {
  id: string;
  compId: string;
  name: string;
  chainId: string;
  authSeqId: number;
  atomIndices: number[];
  atomCount: number;
  isCofactor: boolean;
}

export interface AssemblyTransformOp {
  id: string;
  /** 4x4 row-major matrix */
  matrix: number[];
}

export interface BiologicalAssemblySpec {
  id: string;
  details: string;
  oligomericDetails: string;
  oligomericCount: number;
  operators: Array<{
    chainIds: string[];
    transformIds: string[];
  }>;
  matrices: Record<string, number[]>;
}

export interface ProteinChain {
  chainId: string;
  authChainId: string;
  entityId: string;
  polymerType: 'polypeptide' | 'dna' | 'rna';
  moleculeName: string;
  uniprotAccession?: string;
  sequence1Letter: string;
  sequenceLength: number;
  modeledCount: number;
  missingResidues: number[];
  coveragePercent: number;
  residues: ProteinResidue[];
  color: string;
}

export interface ProteinProvenance {
  kind: ProteinProvenanceKind;
  dataSource: 'RCSB PDB' | 'AlphaFold DB' | 'UniProt + PDB' | 'Bundled Snapshot';
  experimentalMethod?: string;
  resolutionAngstrom?: number | null;
  modelVersion?: string;
  meanPLDDT?: number | null;
  paeAvailable?: boolean;
  paeMatrixSample?: number[][] | null;
  disorderedRegions?: Array<{ chainId: string; startSeqId: number; endSeqId: number }>;
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
  references: Array<{ label: string; url: string }>;
}

export interface BiologyLabLinkTarget {
  system: 'nuclear' | 'ribosome' | 'mitochondria' | 'endomembrane' | 'translation';
  labelVi: string;
  labelEn: string;
  tab: 'cells_viruses' | 'cellular_activities' | 'translation';
  structureId?: string;
  noteVi: string;
  noteEn: string;
}

export interface ProteinRecord {
  proteinId: string;
  nameVi: string;
  nameEn: string;
  alternativeNames: string[];
  organism: string;
  geneId?: string;
  uniprotAccession?: string;
  pdbId?: string;
  structureModelId: string;
  structuralClassVi: string;
  structuralClassEn: string;
  foldingSummaryVi: string;
  foldingSummaryEn: string;
  chains: ProteinChain[];
  totalSequenceLength: number;
  atoms: ProteinAtom[];
  bonds: ProteinBond[];
  secondaryRegions: ProteinSecondaryRegion[];
  domains: ProteinDomain[];
  disulfideBonds: ProteinDisulfideBond[];
  ligands: ProteinLigand[];
  biologicalAssemblies: BiologicalAssemblySpec[];
  hasQuaternaryStructure: boolean;
  hasAtomicCoordinates: boolean;
  provenance: ProteinProvenance;
  biologyLabLinks: BiologyLabLinkTarget[];
  /** Preserves original asymmetric coordinates before assembly expansion */
  asymmetricAtomCount: number;
  asymmetricChainIds: string[];
}

export interface ProteinSelectionTarget {
  kind: 'protein' | 'assembly' | 'chain' | 'domain' | 'secondary' | 'residue' | 'atom' | 'ligand';
  chainId?: string;
  domainId?: string;
  secondaryRegionId?: string;
  residueKey?: string;
  atomIndex?: number;
  ligandId?: string;
  label: string;
}

export interface MeasuredAtomRef {
  atomIndex: number;
  atomName: string;
  element: string;
  chainId: string;
  resName3: string;
  authSeqId: number;
  x: number;
  y: number;
  z: number;
}

export interface ProteinValidationCheck {
  id: string;
  category:
    | 'Structural Accuracy'
    | 'Rendering'
    | 'Data'
    | 'Integration'
    | 'Classification'
    | 'Biophysics'
    | 'Enzymology'
    | 'Interactions'
    | 'PTM & Variants';
  titleVi: string;
  titleEn: string;
  status: 'PASS' | 'FAIL' | 'UNTESTED';
  expectedSummary: string;
  observedSummary: string;
}

// ---------------------------------------------------------------------------
// Part 2: Protein Biology & Function Shared Types (P2.1 – P2.9)
// ---------------------------------------------------------------------------

export type ProteinLabModuleMode =
  | 'explorer'
  | 'classification'
  | 'structure_function'
  | 'physicochemical'
  | 'folding'
  | 'enzymes'
  | 'interactions'
  | 'ptms'
  | 'variants'
  | 'validation';

export type EvidenceTier =
  | 'experimental_evidence'
  | 'curated_annotation'
  | 'computational_prediction'
  | 'educational_scenario';

export type ProteinShapeClass = 'globular' | 'fibrous' | 'membrane';

export type ProteinFunctionalCategory =
  | 'enzymatic'
  | 'structural'
  | 'transport'
  | 'motor'
  | 'receptor'
  | 'signaling'
  | 'regulatory'
  | 'immune_defense'
  | 'storage'
  | 'adhesion'
  | 'chaperone';

export type ChemicalCompositionKind = 'simple' | 'conjugated';

export type ConjugatedSubtype =
  | 'glycoprotein'
  | 'lipoprotein'
  | 'metalloprotein'
  | 'phosphoprotein'
  | 'chromoprotein'
  | 'nucleoprotein';

export interface InterProAnnotation {
  accession: string;
  name: string;
  type: 'family' | 'homologous_superfamily' | 'domain' | 'repeat' | 'conserved_motif' | 'functional_site';
  range?: string;
}

export interface FunctionalRegionSpec {
  id: string;
  kind: 'active_site' | 'binding_site' | 'conserved_motif' | 'selectivity_filter' | 'allosteric_site';
  labelVi: string;
  labelEn: string;
  chainId: string;
  authSeqIds: number[];
  summaryVi: string;
  summaryEn: string;
  evidenceTier: EvidenceTier;
  sourceRef: string;
}

export type PtmCategory =
  | 'phosphorylation'
  | 'glycosylation'
  | 'acetylation'
  | 'methylation'
  | 'ubiquitination'
  | 'sumoylation'
  | 'lipidation'
  | 'disulfide_bond'
  | 'proteolytic_processing';

export interface CuratedPtmAnnotation {
  id: string;
  category: PtmCategory;
  chainId: string;
  position: number;
  targetResidue: string;
  chemicalGroup: string;
  catalyzingEnzyme: string;
  functionalImpactVi: string;
  functionalImpactEn: string;
  localizationContextVi: string;
  localizationContextEn: string;
  evidenceTier: EvidenceTier;
  sourceRef: string;
}

export type MutationKind =
  | 'substitution'
  | 'deletion'
  | 'insertion'
  | 'truncation'
  | 'isoform';

export interface CuratedVariantAnnotation {
  id: string;
  kind: MutationKind;
  label: string;
  chainId: string;
  position: number;
  wildType: string;
  mutant: string;
  clinicalOrFunctionalNoteVi: string;
  clinicalOrFunctionalNoteEn: string;
  evidenceTier: EvidenceTier;
  sourceRef: string;
}

export interface EnzymeKineticsReference {
  substrateName: string;
  kmMm: number | null;
  kcatPerSec: number | null;
  kcatKmPerMs: number | null;
  optimumPh: string;
  optimumTempC: string;
  assayContext: string;
  sourceRef: string;
}

export interface EnzymeReactionStep {
  id: 'free_enzyme' | 'recognition' | 'binding' | 'es_complex' | 'catalysis' | 'product_release';
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  highlightChainId?: string;
  highlightAuthSeqIds?: number[];
}

export interface EnzymeSystemSpec {
  ecNumber: string;
  ecClass: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  ecHierarchy: [string, string, string, string];
  catalyticMechanismVi: string;
  catalyticMechanismEn: string;
  catalyticResidues: Array<{ chainId: string; authSeqId: number; resName: string; roleVi: string; roleEn: string }>;
  cofactorsRequired: string[];
  catalyticWaterNoteVi?: string;
  catalyticWaterNoteEn?: string;
  substrateNoteVi: string;
  substrateNoteEn: string;
  lockAndKeyVsInducedFitVi: string;
  lockAndKeyVsInducedFitEn: string;
  kineticsRef: EnzymeKineticsReference;
  reactionSteps: EnzymeReactionStep[];
  relatedHumanEntry?: {
    uniprotAccession: string;
    name: string;
    noteVi: string;
    noteEn: string;
  };
}

export interface ProteinHighlightOverlay {
  id: string;
  residueKeys: string[];
  color: string;
  radius?: number;
}

export interface ProteinBiologyAnnotation {
  pdbId: string;
  shapeClass: ProteinShapeClass;
  shapeRationaleVi: string;
  shapeRationaleEn: string;
  functionalCategories: ProteinFunctionalCategory[];
  compositionKind: ChemicalCompositionKind;
  conjugatedSubtypes: ConjugatedSubtype[];
  prostheticGroupsVi: string;
  prostheticGroupsEn: string;
  interproAnnotations: InterProAnnotation[];
  cellularLocalizationVi: string;
  cellularLocalizationEn: string;
  biologicalActivitySummaryVi: string;
  biologicalActivitySummaryEn: string;
  functionalRegions: FunctionalRegionSpec[];
  tmRegions?: Array<{ chainId: string; startSeqId: number; endSeqId: number; label: string }>;
  idrRegions?: Array<{ chainId: string; startSeqId: number; endSeqId: number; noteVi: string; noteEn: string }>;
  ptms: CuratedPtmAnnotation[];
  variants: CuratedVariantAnnotation[];
  enzymeSpec?: EnzymeSystemSpec;
  isChaperone?: boolean;
  chaperoneClass?: 'HSP70' | 'HSP90' | 'GroEL/GroES';
}

