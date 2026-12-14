import type { BilingualText, RadiationType } from '../radiation/types';
export type { BilingualText, RadiationType };

export type QuarkScientificStatus =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'CONCEPTUAL'
  | 'UNVALIDATED';

export type QuarkVisualizationMode =
  | 'CONCEPTUAL MODEL'
  | 'MATHEMATICAL MODEL'
  | 'REFERENCE DATA';

export type QuarkFlavorId = 'u' | 'd' | 'c' | 's' | 't' | 'b';

export type ColorChargeId = 'r' | 'g' | 'b' | 'anti_r' | 'anti_g' | 'anti_b';

export interface QuarkQuantumNumbers {
  spin: '1/2';
  baryonNumberThirds: 1 | -1; // +1 => +1/3, -1 => -1/3
  isospinI3: number; // +0.5 (u), -0.5 (d), 0 (others)
  strangeness: number; // -1 for s, +1 for s_bar
  charm: number; // +1 for c, -1 for c_bar
  bottomness: number; // -1 for b, +1 for b_bar
  topness: number; // +1 for t, -1 for t_bar
}

export interface QuarkData {
  id: QuarkFlavorId;
  name: BilingualText;
  symbol: string;
  antiparticleName: BilingualText;
  antiparticleSymbol: string;
  generation: 1 | 2 | 3;
  electricChargeThirds: 2 | -1; // +2/3 e or -1/3 e
  currentMassMeV: number;
  currentMassRangeLabel: string;
  massSchemeNote: BilingualText;
  constituentMassMeV: number | null;
  constituentMassNote: BilingualText;
  quantumNumbers: QuarkQuantumNumbers;
  antiparticleQuantumNumbers: QuarkQuantumNumbers;
  pointLikeLimitNote: BilingualText;
  accentHex: string;
  referenceIds: string[];
  status: QuarkScientificStatus;
}

export type HadronFamily = 'baryon' | 'meson';

export interface HadronQuarkSlot {
  flavor: QuarkFlavorId;
  isAnti: boolean;
  color: ColorChargeId;
}

export interface HadronSpec {
  id: string;
  name: BilingualText;
  symbol: string;
  family: HadronFamily;
  valenceFormula: string;
  slots: HadronQuarkSlot[];
  superpositionNote?: BilingualText;
  referenceMassMeV: number;
  massUncertaintyMeV: string;
  spinParity: string;
  lifetimeNote: BilingualText;
  seaAndGluonNote: BilingualText;
  r04RelevanceNote: BilingualText;
  referenceIds: string[];
  status: QuarkScientificStatus;
}

export interface CustomHadronEvaluation {
  validColorSinglet: boolean;
  family: HadronFamily;
  electricChargeThirds: number;
  electricChargeDisplay: string;
  baryonNumberThirds: number;
  baryonNumberDisplay: string;
  valenceFormula: string;
  currentMassSumMeV: number;
  constituentMassSumMeV: number;
  strangeness: number;
  charm: number;
  bottomness: number;
  matchedKnownHadronId: string | null;
  colorDiagnostic: BilingualText;
  status: QuarkScientificStatus;
}

export interface GluonOctetState {
  index: number;
  label: string;
  colorCombination: string;
  note: BilingualText;
}

export interface QcdLagrangianTerm {
  id: string;
  latex: string;
  title: BilingualText;
  meaning: BilingualText;
  variables: Array<{ symbol: string; meaning: BilingualText }>;
}

export type QuarkInteractionScenarioId =
  | 'proton_qcd'
  | 'meson_pion'
  | 'gluon_exchange'
  | 'confinement_break'
  | 'hadronization_jet'
  | 'weak_beta_quark';

export interface QuarkScenarioStage {
  stageIndex: number;
  progressRange: [number, number];
  title: BilingualText;
  conceptualSummary: BilingualText;
  mathematicalSummary: BilingualText;
  referenceSummary: BilingualText;
}

export interface QuarkInteractionScenario {
  id: QuarkInteractionScenarioId;
  title: BilingualText;
  interactionType: 'strong' | 'electromagnetic' | 'weak' | 'confinement' | 'hadronization';
  defaultHadronId: string;
  stages: QuarkScenarioStage[];
  status: QuarkScientificStatus;
}

export type InteractionForceChannel = 'strong' | 'electromagnetic' | 'weak';

export interface ReactionParticipant {
  id: string;
  symbol: string;
  name: BilingualText;
  category: 'quark' | 'antiquark' | 'lepton' | 'boson' | 'hadron';
  chargeThirds: number;
  baryonThirds: number;
  leptonNumber: number;
  isColorNeutral: boolean;
  flavorTag?: string;
}

export interface CuratedReactionSpec {
  id: string;
  title: BilingualText;
  channel: InteractionForceChannel;
  level: 'fundamental_vertex' | 'composite_hadron' | 'effective_nuclear';
  reactants: ReactionParticipant[];
  products: ReactionParticipant[];
  flavorChanging: boolean;
  explanation: BilingualText;
  r04LinkNote: BilingualText;
  referenceIds: string[];
}

export interface ReactionConservationResult {
  conservesCharge: boolean;
  conservesBaryon: boolean;
  conservesLepton: boolean;
  colorConsistent: boolean;
  flavorChanged: boolean;
  flavorChangePermitted: boolean;
  overallAllowed: boolean;
  deltaChargeThirds: number;
  deltaBaryonThirds: number;
  deltaLepton: number;
  diagnostic: BilingualText;
  status: QuarkScientificStatus;
}

export interface R04ParticleHierarchyItem {
  id: string;
  symbol: string;
  name: BilingualText;
  tier: 'elementary' | 'composite_hadron' | 'compound_nucleus';
  r04RadiationId?: RadiationType;
  constituentsSummary: BilingualText;
  massEnergyMeV: number;
  massOriginNote: BilingualText;
  chargeE: string;
  spin: string;
  strongForceContext: BilingualText;
  status: QuarkScientificStatus;
}

export interface ScientificEquationItem {
  id: string;
  title: BilingualText;
  formula: string;
  category: 'composition' | 'relativity' | 'qcd' | 'conservation';
  variables: Array<{ symbol: string; name: BilingualText; unit: string }>;
  explanation: BilingualText;
  status: QuarkScientificStatus;
  referenceIds: string[];
}

export interface QuarkReferenceItem {
  id: string;
  code: string;
  title: string;
  organization: string;
  year: number;
  identifier: string;
  url: string;
  scope: BilingualText;
}

export interface QuarkValidationCaseResult {
  id: string;
  category: 'quark_data' | 'hadron_composition' | 'qcd_color' | 'conservation' | 'units_provenance';
  name: BilingualText;
  inputSummary: string;
  expectedSummary: string;
  actualSummary: string;
  errorAnalysis: BilingualText;
  scientificStatus: QuarkScientificStatus;
  status: 'PASS' | 'FAIL';
}

export interface QuarkValidationSuiteReport {
  executedAtIso: string;
  dataVersion: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  overallStatus: 'PASS' | 'FAIL';
  cases: QuarkValidationCaseResult[];
}
