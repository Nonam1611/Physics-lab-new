export type AlphaStatus = 'PASSED' | 'FAILED' | 'WARNING' | 'INCONCLUSIVE';
export type AlphaModuleStatus = 'PASSED' | 'FAILED' | 'WARNING' | 'UNAVAILABLE' | 'SKIPPED';
export type SolverType = 'deterministic' | 'stochastic';

export interface AlphaModuleResult {
  moduleId: 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';
  name: string;
  status: AlphaModuleStatus;
  durationMs: number;
  summary: string;
  details: Record<string, unknown>;
  issues: string[];
}

export interface AlphaAnalyticalMetric {
  caseId: string;
  observable: string;
  unit: string;
  reference: number;
  actual: number;
  absError: number;
  relError: number | null;
  normalizedError: number;
  tolerance: number;
  toleranceReason: string;
  passed: boolean;
}

export interface AlphaBetaComparison {
  observable: string;
  unit: string;
  primaryValue: number;
  betaValue: number;
  discrepancy: number;
  relDiscrepancy: number | null;
  tolerance: number;
  passed: boolean;
}

export interface AlphaStabilityStep {
  resolutionLabel: string;
  value: number;
  errorFromRef?: number;
}

export interface AlphaAssertionResult {
  ruleId: string;
  label: string;
  passed: boolean;
  severity: 'critical' | 'warning';
  message: string;
  applicable: boolean;
}

export interface AlphaToleranceSpec {
  absTol: number;
  relTol: number;
  betaRelTol: number;
  energyDriftTol: number;
  justification: string;
}

export interface AlphaTestCase {
  id: string;
  label: string;
  params: Record<string, number>;
  isBoundary?: boolean;
  isExtreme?: boolean;
}

export interface AlphaAnalyticalRefSpec {
  modelId: string;
  description: string;
  toleranceReason: string;
  absTol?: number;
  relTol?: number;
  evaluate: (params: Record<string, number>) => {
    observable: string;
    unit: string;
    reference: number;
    actualExtractor: (output: import('../physics/types.ts').SimOutput, params: Record<string, number>) => number;
    scale?: number;
  }[];
}

export interface AlphaBetaSolverSpec {
  modelId: string;
  algorithmName: string;
  description: string;
  relTol?: number;
  absTol?: number;
  compare: (
    params: Record<string, number>,
    primaryOutput: import('../physics/types.ts').SimOutput
  ) => AlphaBetaComparison[];
}

export interface AlphaModelVerificationConfig {
  modelId: string;
  category: string;
  modelVersion: string;
  solverVersion: string;
  solverType: SolverType;
  repeatRuns: number;
  tolerances: AlphaToleranceSpec;
  hasAnalyticalRef: boolean;
  hasBetaRef: boolean;
  conservationExpectedAtDefault: boolean;
  testCases: AlphaTestCase[];
  customAnalyticalEnabled?: boolean;
  customBetaEnabled?: boolean;
}

export interface AlphaVerificationRun {
  runId: string;
  modelId: string;
  modelVersion: string;
  solverVersion: string;
  testSuiteVersion: string;
  timestamp: string;
  trigger: 'manual' | 'batch' | 'scheduled' | 'auto_change' | 'acceptance';
  configSnapshot: {
    repeatRuns: number;
    absTol: number;
    relTol: number;
    betaRelTol: number;
    seed: number;
  };
  modules: {
    A1: AlphaModuleResult;
    A2: AlphaModuleResult;
    A3: AlphaModuleResult;
    A4: AlphaModuleResult;
    A6: AlphaModuleResult;
  };
  analyticalMetrics: AlphaAnalyticalMetric[];
  betaComparisons: AlphaBetaComparison[];
  assertions: AlphaAssertionResult[];
  runtimeStats: {
    totalDurationMs: number;
    a1MeanMs: number;
    a1StdMs: number;
    variance: number;
  };
  referenceCoverage: {
    analyticalAvailable: boolean;
    betaAvailable: boolean;
    modulesExecuted: number;
    modulesPassed: number;
    confidenceScore: number;
  };
  regressionFromPrevious?: {
    previousStatus: AlphaStatus;
    previousRunId: string;
    regressed: boolean;
    note: string;
  };
  infraRetries: number;
  finalVerdict: AlphaStatus;
  verdictReasons: string[];
}

export interface AlphaModelRecord {
  config: AlphaModelVerificationConfig;
  status: AlphaStatus;
  lastTestedVersion?: string;
  needsRetest: boolean;
  latestRunId?: string;
  latestRunAt?: string;
  latestSummary?: {
    confidenceScore: number;
    maxRelError: number | null;
    rmsError: number | null;
    a1MeanMs: number;
    criticalIssues: number;
    warningIssues: number;
  };
}

export interface AlphaTelemetryEventInput {
  modelId: string;
  modelVersion: string;
  solverVersion: string;
  normalizedParams: Record<string, number>;
  durationMs: number;
  errorCode: string | null;
  warningCount: number;
  validationMetric?: {
    maxRelError: number;
    checksPassed: number;
    checksTotal: number;
  } | null;
  envMeta: {
    lang: 'vi' | 'en';
    viewportBucket: 'mobile' | 'tablet' | 'desktop';
  };
}

export interface AlphaTelemetryAggregate {
  modelId: string;
  modelVersion: string;
  solverVersion: string;
  totalRuns: number;
  errorCount: number;
  warningRuns: number;
  durationSumMs: number;
  durationMaxMs: number;
  avgRelError: number | null;
  errorCodes: Record<string, number>;
  viewportCounts: Record<string, number>;
  lastSeenAt: string;
}

export interface AlphaAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  outcome: 'success' | 'denied' | 'error';
  detail: string;
}

export interface AlphaPipelineConfig {
  concurrency: number;
  timeoutMs: number;
  defaultRepeatRuns: number;
  maxHistoryPerModel: number;
  scheduledIntervalMinutes: number;
  scheduledEnabled: boolean;
  telemetryRetentionDays: number;
  telemetryMaxModels: number;
}

export interface AlphaJobStatus {
  jobId: string;
  kind: 'single' | 'batch' | 'changed' | 'scheduled';
  status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  startedAt: string;
  finishedAt?: string;
  total: number;
  completed: number;
  passed: number;
  failed: number;
  warning: number;
  inconclusive: number;
  currentModelId?: string;
  cancelled: boolean;
}
