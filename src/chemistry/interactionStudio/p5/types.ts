import type { ValidationCheckStatus, ValidationQualityStatus } from '../types.ts';
import type { P3ModuleId, P3SimulationResult } from '../p3/types.ts';
import type { P4ModuleId, P4SimulationResult } from '../p4/types.ts';

export type P5AccuracyClass =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'CONCEPTUAL'
  | 'UNVALIDATED';

export type P5LifecycleStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type P5ValidationVerdict =
  | 'PASS'
  | 'PARTIAL'
  | 'FAIL'
  | 'BLOCKED'
  | 'NOT_TESTED';

export interface P5CheckItem {
  checkId: string;
  level:
    | 'DATA_INTEGRITY'
    | 'MATHEMATICAL'
    | 'PHYSICAL_CONSERVATION'
    | 'CHEMICAL_CONSERVATION'
    | 'CROSS_MODEL'
    | 'P3_MODULE'
    | 'P4_MODULE';
  title: string;
  verdict: P5ValidationVerdict;
  detail: string;
  metricValue?: number | string | null;
  tolerance?: number | string | null;
}

export interface P5ConservationCheck {
  checkType:
    | 'mass'
    | 'charge'
    | 'atom_count'
    | 'energy'
    | 'stoichiometry'
    | 'electron_balance'
    | 'boundary_flux';
  label: string;
  passed: boolean;
  residual: number | null;
  tolerance: number | null;
  unit: string;
  scopeNote: string;
}

export interface ScientificAnalysisRecord<TRaw = P3SimulationResult | P4SimulationResult> {
  analysisId: string;
  experimentId: string;
  sourcePhase: 'P3' | 'P4';
  moduleId: P3ModuleId | P4ModuleId;
  reactionId?: string;
  modelId: string;
  modelVersion: string;
  modelType: string;
  scientificInputs: Record<string, string | number | boolean>;
  initialConditions: string;
  boundaryConditions: string;
  calculatedOutputs: Array<{
    key: string;
    symbol: string;
    name: string;
    value: string | number;
    unit: string;
    basis: P5AccuracyClass;
    note?: string;
  }>;
  conservationChecks: P5ConservationCheck[];
  numericalDiagnostics: {
    solverName: string;
    methodUsed: string;
    converged: boolean;
    iterations: number;
    rejectedSteps?: number;
    numericalResidualError: number | null;
    nonNegativeOk: boolean;
    deterministicSeedUsed?: number | null;
  };
  referenceComparison: {
    available: boolean;
    referenceSource: string;
    metricName?: string;
    computedValue?: number | null;
    referenceValue?: number | null;
    absError?: number | null;
    relError?: number | null;
    notes: string;
  };
  accuracyClass: P5AccuracyClass;
  lifecycleStatus: P5LifecycleStatus;
  validationStatus: P5ValidationVerdict;
  limitations: string[];
  sourceReferences: string[];
  /** Preserves upstream solver result immutably without recomputation */
  rawResult: Readonly<TRaw>;
  derivedAnalysis: {
    checks: P5CheckItem[];
    passedCount: number;
    totalCount: number;
    summaryNote: string;
    analyzedAtIso: string;
  };
}

export interface Phase0FeatureInventoryItem {
  phase: 'P1' | 'P2' | 'P3' | 'P4';
  featureId: string;
  featureName: string;
  implemented: boolean;
  functional: boolean;
  connectedToScientificModel: boolean;
  generatesCalculatedOutputs: boolean;
  conceptualOnly: boolean;
  scientificallyValidated: ValidationQualityStatus | P5AccuracyClass;
  sourcesAvailable: boolean;
  hasAutomatedTests: boolean;
  knownLimitations: string[];
  implementationFiles: string[];
}

export interface Phase0DiscoveryReport {
  generatedAtIso: string;
  inventory: Phase0FeatureInventoryItem[];
  summaryByPhase: Record<
    'P1' | 'P2' | 'P3' | 'P4',
    {
      total: number;
      implemented: number;
      functional: number;
      calculated: number;
      conceptualOnly: number;
      unvalidatedBoundary: number;
    }
  >;
}

export interface MultiLevelValidationReport {
  executedAtIso: string;
  categories: {
    dataIntegrity: P5CheckItem[];
    mathematical: P5CheckItem[];
    physicalConservation: P5CheckItem[];
    chemicalConservation: P5CheckItem[];
    crossModelConsistency: P5CheckItem[];
  };
  totals: {
    pass: number;
    partial: number;
    fail: number;
    blocked: number;
    notTested: number;
  };
  overallVerdict: P5ValidationVerdict;
}

export interface StochasticEnsembleStats {
  seedsUsed: number[];
  sampleMean: number;
  sampleVariance: number;
  sampleStdDev: number;
  ci95HalfWidth: number;
  ci95Low: number;
  ci95High: number;
  theoreticalReference: number;
  theoryInsideCi95: boolean;
  repeatabilityMaxDiff: number;
  unit: string;
}

export interface BenchmarkCaseResult {
  benchmarkId: string;
  domain: 'PHYSICAL' | 'CHEMICAL';
  sourceModule: string;
  title: string;
  metricName: string;
  unit: string;
  referenceSource: string;
  computedValue: number;
  referenceValue: number;
  absError: number;
  /** Explicitly null when |referenceValue| < 1e-12 to avoid division-by-zero blowup */
  relError: number | null;
  rmse: number | null;
  toleranceDescription: string;
  accuracyClass: P5AccuracyClass;
  status: P5ValidationVerdict;
  stochasticStats?: StochasticEnsembleStats;
  notes: string;
}

export interface NumericalBenchmarkReport {
  executedAtIso: string;
  totalCases: number;
  passedCases: number;
  partialCases: number;
  failedCases: number;
  cases: BenchmarkCaseResult[];
}

export interface PerformanceBenchmarkMeasurement {
  operationId: string;
  label: string;
  coldMs: number;
  warmMs: number;
  iterations: number;
  note: string;
}

export interface ThreeJsDisposalAudit {
  checkedSourceFiles: string[];
  hasDisposeObject3DTree: boolean;
  usesCachedGeometryMaterialGuard: boolean;
  disposesPmremAndEnvTarget: boolean;
  disposesOnUnmount: boolean;
  sceneCountP2Baseline: {
    maxObjects: number;
    maxAtoms: number;
    maxBonds: number;
  };
  browserWebGlFpsTestStatus: P5ValidationVerdict;
  notes: string;
}

export interface PerformanceAuditReport {
  executedAtIso: string;
  nodeHeapUsedMb: number;
  nodeRssMb: number;
  measurements: PerformanceBenchmarkMeasurement[];
  beforeAfterOptimization: Array<{
    target: string;
    baselineMs: number | null;
    optimizedMs: number | null;
    improvementNote: string;
  }>;
  threeJsAudit: ThreeJsDisposalAudit;
}

export interface DefectIssueRecord {
  issueId: string;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  phase: 'P1' | 'P2' | 'P3' | 'P4' | 'P5';
  title: string;
  location: string;
  status: 'FIXED' | 'OPEN_DEFERRED' | 'DOCUMENTED';
  impact: string;
  resolutionOrMitigation: string;
}

export interface RegressionCheckResult {
  regressionId: string;
  moduleScope: string;
  title: string;
  verdict: P5ValidationVerdict;
  passedCount: number;
  totalCount: number;
  detail: string;
}

export interface RegressionSuiteReport {
  executedAtIso: string;
  checks: RegressionCheckResult[];
  allExecutablePassed: boolean;
  notTestedCount: number;
}

export interface P1ToP5FinalDeliveryReport {
  reportVersion: string;
  generatedAtIso: string;
  executionMode: 'EXTERNAL_CLI_VERIFICATION';
  webValidationUiAdded: false;
  sectionA_executiveSummary: {
    overallVerdict: P5ValidationVerdict;
    summarySentence: string;
    phaseVerdicts: Record<'P1' | 'P2' | 'P3' | 'P4' | 'P5', P5ValidationVerdict>;
    counts: {
      p5ModuleAdaptersVerified: number;
      multiLevelChecksPass: number;
      multiLevelChecksTotal: number;
      benchmarksPassed: number;
      benchmarksTotal: number;
      regressionExecutablePassed: number;
      regressionExecutableTotal: number;
      browserRuntimeNotTested: number;
      openP0Count: number;
      openP1Count: number;
      fixedP0P1Count: number;
    };
  };
  sectionB_implementationInventory: Phase0DiscoveryReport;
  sectionC_scientificValidation: {
    multiLevelValidation: MultiLevelValidationReport;
    moduleAnalysisRecords: ScientificAnalysisRecord[];
    benchmarks: NumericalBenchmarkReport;
  };
  sectionD_regressionAndIntegration: RegressionSuiteReport;
  sectionE_performanceAndStability: PerformanceAuditReport;
  sectionF_knownIssuesAndLimitations: {
    defects: DefectIssueRecord[];
    scientificLimitations: string[];
    unimplementedOrDeferredScope: string[];
  };
  sectionG_finalReadinessStatement: {
    readyForEducationalProduction: boolean;
    recommendation: string;
    honestNotTestedConditions: string[];
  };
}

export function mapValidationCheckToVerdict(status: ValidationCheckStatus): P5ValidationVerdict {
  switch (status) {
    case 'PASSED':
      return 'PASS';
    case 'WARNING':
      return 'PARTIAL';
    case 'FAILED':
      return 'FAIL';
  }
}
