export type RadiationType = 'alpha' | 'beta_minus' | 'beta_plus' | 'gamma' | 'neutron';

export type ScientificStatus =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'ILLUSTRATIVE'
  | 'UNVALIDATED';

export type ModelFidelity =
  | 'Analytical Model'
  | 'Approximate Model'
  | 'Monte Carlo Model'
  | 'Illustrative Animation';

export type InteractionMechanismId =
  | 'ionization'
  | 'excitation'
  | 'nuclear_stopping'
  | 'bremsstrahlung'
  | 'positron_annihilation'
  | 'photoelectric'
  | 'compton'
  | 'pair_production'
  | 'rayleigh'
  | 'elastic_scattering'
  | 'inelastic_scattering'
  | 'neutron_capture'
  | 'neutron_reaction';

export interface BilingualText {
  vi: string;
  en: string;
}

export interface ScientificReference {
  id: string;
  code: string;
  title: string;
  organization: string;
  year: number;
  identifier: string;
  url: string;
  scope: BilingualText;
}

export interface PhysicalConstantItem {
  id: string;
  symbol: string;
  name: BilingualText;
  value: number;
  unit: string;
  uncertainty: string;
  source: string;
  status: ScientificStatus;
}

export interface RadiationParticleData {
  id: RadiationType;
  symbol: string;
  name: BilingualText;
  category: BilingualText;
  chargeE: number;
  massU: number;
  restEnergyMeV: number;
  spin: string;
  ionizingType: BilingualText;
  minEnergyMeV: number;
  maxEnergyMeV: number;
  defaultEnergyMeV: number;
  energyPresetsMeV: number[];
  recommendedThicknessCm: number;
  summary: BilingualText;
  colorHex: string;
  referenceIds: string[];
}

export interface PhotonTableRow {
  energyMeV: number;
  photoelectricCm2G: number; // tau / rho
  comptonCm2G: number; // sigma_C / rho
  pairProductionCm2G: number; // kappa / rho
  totalCm2G: number; // mu / rho (without coherent or total attenuation)
}

export interface ChargedStoppingRow {
  energyMeV: number;
  electronicCm2G: number; // MeV cm^2 / g
  secondaryCm2G: number; // nuclear (alpha) or radiative (beta) MeV cm^2 / g
  totalCm2G: number;
}

export interface NeutronCrossSectionData {
  thermalCaptureBarn: number; // 0.0253 eV
  thermalElasticBarn: number;
  fastElasticBarn: number; // ~1-2 MeV average
  fastInelasticBarn: number; // >1 MeV
  reactionBarn: number; // e.g. (n, alpha) educational channel
  effectiveMassA: number;
  inelasticThresholdMeV: number;
  captureGammaMeV: number;
  reactionChannelLabel: BilingualText;
}

export interface MaterialConstituent {
  z: number;
  symbol: string;
  massFraction: number;
  atomFraction: number;
}

export interface MaterialData {
  id: string;
  name: BilingualText;
  formula: string;
  state: BilingualText;
  densityGcm3: number;
  effectiveZ: number;
  effectiveA: number;
  zOverA: number;
  meanExcitationEv: number; // I-value (ICRU)
  constituents: MaterialConstituent[];
  alphaTable: ChargedStoppingRow[]; // NIST ASTAR / ICRU 49
  betaTable: ChargedStoppingRow[]; // NIST ESTAR / ICRU 37
  photonTable: PhotonTableRow[]; // NIST XCOM
  neutronData: NeutronCrossSectionData; // NIST NCNR / ENDF educational summary
  colorHex: string;
  provenanceNote: BilingualText;
  referenceIds: string[];
}

export interface MechanismVariable {
  symbol: string;
  name: BilingualText;
  unit: string;
}

export interface MechanismSubSection {
  id: string;
  title: BilingualText;
  definition: BilingualText;
  mechanism: BilingualText;
  formulaLatex: string;
  variables: MechanismVariable[];
  applicability: BilingualText;
  limitations: BilingualText;
}

export interface InteractionMechanismFoundation {
  radiationId: 'alpha' | 'beta' | 'gamma' | 'neutron';
  title: BilingualText;
  overview: BilingualText;
  subSections: MechanismSubSection[];
  referenceIds: string[];
}

export type SimulationRunMode = 'single' | 'batch';

export interface SimulationParameters {
  radiationType: RadiationType;
  energyMeV: number;
  materialId: string;
  comparisonMaterialId: string | null;
  thicknessCm: number;
  beamAreaCm2: number;
  runMode: SimulationRunMode;
  batchHistories: number;
  seed: number;
}

export interface SimulationEvent {
  id: string;
  stepIndex: number;
  pathFraction: number; // 0..1 along normalized timeline
  positionCm: [number, number, number]; // x = depth, y = lateral, z = vertical
  mechanism: InteractionMechanismId;
  mechanismLabel: BilingualText;
  preEnergyMeV: number;
  postEnergyMeV: number;
  energyTransferredMeV: number;
  energyDepositedLocalMeV: number;
  scatteringAngleDeg: number;
  secondaryDescription: BilingualText | null;
  ionizationClusterCount: number;
  modelFidelity: ModelFidelity;
  status: ScientificStatus;
}

export interface SecondaryTrackSegment {
  id: string;
  kind: 'bremsstrahlung' | 'pair_electron' | 'pair_positron' | 'annihilation_gamma' | 'capture_gamma' | 'recoil_ion';
  label: string;
  originCm: [number, number, number];
  endCm: [number, number, number];
  energyMeV: number;
  colorHex: string;
}

export interface DepthDoseBin {
  depthMinCm: number;
  depthMaxCm: number;
  depthMidCm: number;
  depositedMeV: number;
  ionizationCount: number;
  localLetKeVUm: number;
}

export interface EnergyDistributionEntry {
  mechanism: InteractionMechanismId;
  label: BilingualText;
  energyMeV: number;
  fraction: number;
  eventCount: number;
}

export interface EnergyDepositionData {
  initialEnergyMeV: number;
  remainingEnergyMeV: number;
  depositedEnergyMeV: number;
  escapedEnergyMeV: number; // radiative / scattered photons leaving slab
  energyBalanceResidualMeV: number;
  transmitted: boolean;
  penetrationDepthCm: number;
  csdaOrMfpCm: number;
  attenuationRatio: number; // analytical I / I0 for photon/neutron, or remaining range fraction
  attenuationCoefficientCmInv: number; // mu or Sigma_t (cm^-1)
  massAttenuationCm2G: number | null;
  meanLetKeVUm: number | null;
  maxLetKeVUm: number | null;
  slabMassKg: number;
  absorbedDoseGyPerParticle: number | null; // J / kg per primary particle
  absorbedDoseStatus: ScientificStatus;
  distribution: EnergyDistributionEntry[];
  depthBins: DepthDoseBin[];
}

export interface BatchMonteCarloResult {
  histories: number;
  transmittedCount: number;
  uncollidedCount: number;
  absorbedCount: number;
  backscatteredCount: number;
  transmissionFraction: number;
  uncollidedTransmissionFraction: number;
  transmissionStdErr: number;
  analyticalTransmission: number | null;
  meanDepositedMeV: number;
  stdDepositedMeV: number;
  meanRemainingMeV: number;
  meanEventsPerHistory: number;
  absorbedDoseGyTotalBatch: number | null;
  mechanismCounts: Record<string, number>;
  depthBinsMeanMeV: DepthDoseBin[];
  modelFidelity: ModelFidelity;
  status: ScientificStatus;
}

export interface SimulationResult {
  dataVersion: string;
  params: SimulationParameters;
  particle: RadiationParticleData;
  material: MaterialData;
  events: SimulationEvent[];
  secondaryTracks: SecondaryTrackSegment[];
  deposition: EnergyDepositionData;
  batch: BatchMonteCarloResult | null;
  modelFidelity: ModelFidelity;
  overallStatus: ScientificStatus;
  warnings: BilingualText[];
  errors: BilingualText[];
}

export interface ValidationTestCaseResult {
  id: string;
  name: BilingualText;
  category: 'scientific' | 'numerical' | 'physics_case';
  expectedBehavior: BilingualText;
  inputConditions: string;
  actualResult: string;
  errorAnalysis: BilingualText;
  relativeErrorPct: number | null;
  modelFidelity: ModelFidelity;
  scientificStatus: ScientificStatus;
  status: 'PASS' | 'FAIL';
}

export interface ValidationSuiteReport {
  executedAtIso: string;
  dataVersion: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  overallStatus: 'PASS' | 'FAIL';
  cases: ValidationTestCaseResult[];
}

export interface VisualizationLayerSettings {
  particleTrack: boolean;
  interactionPoints: boolean;
  ionizationEvents: boolean;
  energyDeposition: boolean;
  materialStructure: boolean;
  labels: boolean;
  scientificAnnotations: boolean;
}

export interface SavedRadiationRun {
  id: string;
  name: string;
  params: SimulationParameters;
  depositedMeV: number;
  remainingMeV: number;
  overallStatus: ScientificStatus;
  createdAt: string;
}
