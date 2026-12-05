import { randomUUID } from 'crypto';
import { getDefaultParams, getSimDefinition } from '../physics/models.ts';
import type { SimDefinition } from '../physics/types.ts';
import { runA1RepeatedExecution } from './modules/a1Repeated.ts';
import { runA2AnalyticalVerification } from './modules/a2Analytical.ts';
import { runA3BetaComparison } from './modules/a3BetaSolver.ts';
import { runA4StabilityAndConvergence } from './modules/a4Stability.ts';
import { runA6PhysicalLogic } from './modules/a6PhysicalLogic.ts';
import {
  ALPHA_TEST_SUITE_VERSION,
  buildModelVerificationConfig,
  discoverRegisteredModels,
} from './verificationRegistry.ts';
import type {
  AlphaAuditEntry,
  AlphaJobStatus,
  AlphaModelRecord,
  AlphaModelVerificationConfig,
  AlphaPipelineConfig,
  AlphaStatus,
  AlphaVerificationRun,
} from './types.ts';

export interface AlphaStoreBackend {
  getRecords(): Record<string, AlphaModelRecord>;
  upsertRecord(record: AlphaModelRecord): void;
  appendRun(run: AlphaVerificationRun, maxHistoryPerModel: number): void;
  getLatestRunForModel(modelId: string): AlphaVerificationRun | undefined;
  getPipelineConfig(): AlphaPipelineConfig;
  appendAudit(entry: AlphaAuditEntry): void;
}

export interface VerifyModelOptions {
  trigger: AlphaVerificationRun['trigger'];
  simDefOverride?: SimDefinition;
  configOverride?: AlphaModelVerificationConfig;
  previousRun?: AlphaVerificationRun;
  timeoutMs?: number;
  seed?: number;
}

export function computeStatusPolicy(modules: AlphaVerificationRun['modules']): {
  verdict: AlphaStatus;
  reasons: string[];
  analyticalAvailable: boolean;
  betaAvailable: boolean;
  confidenceScore: number;
} {
  const list = [modules.A1, modules.A2, modules.A3, modules.A4, modules.A6];
  const reasons: string[] = [];

  const failed = list.filter((m) => m.status === 'FAILED');
  const warned = list.filter((m) => m.status === 'WARNING');
  const analyticalAvailable = modules.A2.status !== 'UNAVAILABLE' && modules.A2.status !== 'SKIPPED';
  const betaAvailable = modules.A3.status !== 'UNAVAILABLE' && modules.A3.status !== 'SKIPPED';
  const hasIndependentRef = analyticalAvailable || betaAvailable;

  // Weighted reference coverage score (0-100): A1(15) + A4(25) + A6(25) + A2(20) + A3(15)
  const weights: Record<'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6', number> = {
    A1: 15,
    A2: 20,
    A3: 15,
    A4: 25,
    A5: 0,
    A6: 25,
  };
  let confidenceScore = 0;
  for (const m of list) {
    if (m.status === 'PASSED') confidenceScore += weights[m.moduleId];
    else if (m.status === 'WARNING') confidenceScore += Math.round(weights[m.moduleId] * 0.5);
  }

  if (failed.length > 0) {
    for (const f of failed) {
      reasons.push(`${f.moduleId} (${f.name}): ${f.issues[0] ?? f.summary}`);
    }
    return { verdict: 'FAILED', reasons, analyticalAvailable, betaAvailable, confidenceScore };
  }

  if (warned.length > 0) {
    for (const w of warned) {
      reasons.push(`${w.moduleId} (${w.name}) warning: ${w.issues[0] ?? w.summary}`);
    }
    return { verdict: 'WARNING', reasons, analyticalAvailable, betaAvailable, confidenceScore };
  }

  if (!hasIndependentRef) {
    reasons.push(
      'Core consistency, stability, and physical logic passed, but neither analytical reference (A2) nor Beta solver (A3) is available yet — marked INCONCLUSIVE.'
    );
    return { verdict: 'INCONCLUSIVE', reasons, analyticalAvailable, betaAvailable, confidenceScore };
  }

  reasons.push(
    `All applicable verification gates passed (${analyticalAvailable ? 'A2 analytical' : ''}${
      analyticalAvailable && betaAvailable ? ' + ' : ''
    }${betaAvailable ? 'A3 Beta solver' : ''}).`
  );
  return { verdict: 'PASSED', reasons, analyticalAvailable, betaAvailable, confidenceScore };
}

export async function verifySingleModelDirect(
  modelId: string,
  opts: VerifyModelOptions
): Promise<AlphaVerificationRun> {
  const simDef = opts.simDefOverride ?? getSimDefinition(modelId);
  const config = opts.configOverride ?? buildModelVerificationConfig(modelId, simDef);
  const defaultParams = getDefaultParams(simDef);
  const tStart = performance.now();
  const timeoutMs = opts.timeoutMs ?? 8000;
  const seed = opts.seed ?? 42;

  const checkDeadline = () => {
    if (performance.now() - tStart > timeoutMs) {
      throw new Error(`Verification budget exceeded ${timeoutMs}ms for model ${modelId}`);
    }
  };

  // Pipeline steps 4-9
  const a1 = runA1RepeatedExecution(simDef, defaultParams, config.repeatRuns, config.solverType);
  checkDeadline();

  const a2 = runA2AnalyticalVerification(
    modelId,
    simDef,
    config.testCases,
    config.customAnalyticalEnabled
  );
  checkDeadline();

  const primaryOut = simDef.compute(defaultParams);
  const a3 = runA3BetaComparison(modelId, defaultParams, primaryOut, config.customBetaEnabled);
  checkDeadline();

  const a4Res = runA4StabilityAndConvergence(
    modelId,
    simDef,
    defaultParams,
    config.testCases,
    config.conservationExpectedAtDefault,
    config.tolerances.energyDriftTol
  );
  checkDeadline();

  const a6 = runA6PhysicalLogic(simDef, config, defaultParams);
  checkDeadline();

  const modules: AlphaVerificationRun['modules'] = {
    A1: a1.moduleResult,
    A2: a2.moduleResult,
    A3: a3.moduleResult,
    A4: a4Res,
    A6: a6.result,
  };

  const policy = computeStatusPolicy(modules);
  const runId = `run_${Date.now()}_${randomUUID().slice(0, 8)}`;

  // Step 10: Regression diff against previous run
  let regressionFromPrevious: AlphaVerificationRun['regressionFromPrevious'];
  if (opts.previousRun) {
    const rank: Record<AlphaStatus, number> = { PASSED: 3, INCONCLUSIVE: 2, WARNING: 1, FAILED: 0 };
    const prev = opts.previousRun.finalVerdict;
    const regressed = rank[policy.verdict] < rank[prev];
    regressionFromPrevious = {
      previousStatus: prev,
      previousRunId: opts.previousRun.runId,
      regressed,
      note: regressed
        ? `Status degraded from ${prev} (${opts.previousRun.modelVersion}) to ${policy.verdict} (${config.modelVersion})`
        : `No regression from prior ${prev} run`,
    };
    if (regressed && policy.verdict === 'PASSED') {
      // Safeguard
      policy.verdict = 'WARNING';
    }
    if (regressed) {
      policy.reasons.unshift(regressionFromPrevious.note);
    }
  }

  const totalDurationMs = Number((performance.now() - tStart).toFixed(3));
  const modulesList = [modules.A1, modules.A2, modules.A3, modules.A4, modules.A6].filter(
    (m) => m.status !== 'UNAVAILABLE' && m.status !== 'SKIPPED'
  );

  return {
    runId,
    modelId,
    modelVersion: config.modelVersion,
    solverVersion: config.solverVersion,
    testSuiteVersion: ALPHA_TEST_SUITE_VERSION,
    timestamp: new Date().toISOString(),
    trigger: opts.trigger,
    configSnapshot: {
      repeatRuns: config.repeatRuns,
      absTol: config.tolerances.absTol,
      relTol: config.tolerances.relTol,
      betaRelTol: config.tolerances.betaRelTol,
      seed,
    },
    modules,
    analyticalMetrics: a2.metrics,
    betaComparisons: a3.comparisons,
    assertions: a6.assertions,
    runtimeStats: {
      totalDurationMs,
      a1MeanMs: a1.meanMs,
      a1StdMs: a1.stdMs,
      variance: a1.variance,
    },
    referenceCoverage: {
      analyticalAvailable: policy.analyticalAvailable,
      betaAvailable: policy.betaAvailable,
      modulesExecuted: modulesList.length,
      modulesPassed: modulesList.filter((m) => m.status === 'PASSED').length,
      confidenceScore: policy.confidenceScore,
    },
    regressionFromPrevious,
    infraRetries: 0,
    finalVerdict: policy.verdict,
    verdictReasons: policy.reasons,
  };
}

export class AlphaVerificationPipeline {
  private store: AlphaStoreBackend;
  private activeModels = new Set<string>();
  private jobs = new Map<string, AlphaJobStatus>();
  private activeBatchJobId: string | null = null;

  constructor(store: AlphaStoreBackend) {
    this.store = store;
    this.syncRegistry();
  }

  /**
   * Step 1 & 2: Discover all registered models directly from MODELS_CATALOG without duplicating registry,
   * and flag any version changes since last tested version.
   */
  syncRegistry(): { total: number; changed: string[]; added: string[] } {
    const pipelineCfg = this.store.getPipelineConfig();
    const discovered = discoverRegisteredModels(pipelineCfg.defaultRepeatRuns);
    const existing = this.store.getRecords();
    const changed: string[] = [];
    const added: string[] = [];

    for (const cfg of discovered) {
      const prev = existing[cfg.modelId];
      if (!prev) {
        added.push(cfg.modelId);
        this.store.upsertRecord({
          config: cfg,
          status: 'INCONCLUSIVE',
          needsRetest: true,
        });
      } else {
        const versionChanged =
          prev.lastTestedVersion !== undefined && prev.lastTestedVersion !== cfg.modelVersion;
        const mergedConfig: AlphaModelVerificationConfig = {
          ...cfg,
          repeatRuns: prev.config.repeatRuns || cfg.repeatRuns,
          tolerances: prev.config.tolerances?.absTol ? { ...cfg.tolerances, ...prev.config.tolerances } : cfg.tolerances,
          customAnalyticalEnabled: prev.config.customAnalyticalEnabled ?? cfg.hasAnalyticalRef,
          customBetaEnabled: prev.config.customBetaEnabled ?? cfg.hasBetaRef,
        };
        if (versionChanged || !prev.lastTestedVersion) {
          changed.push(cfg.modelId);
        }
        this.store.upsertRecord({
          ...prev,
          config: mergedConfig,
          needsRetest: prev.needsRetest || versionChanged || !prev.lastTestedVersion,
        });
      }
    }

    return { total: discovered.length, changed, added };
  }

  getJobs(): AlphaJobStatus[] {
    return Array.from(this.jobs.values()).sort(
      (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)
    );
  }

  getJob(jobId: string): AlphaJobStatus | undefined {
    return this.jobs.get(jobId);
  }

  cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || (job.status !== 'running' && job.status !== 'queued')) return false;
    job.cancelled = true;
    job.status = 'cancelled';
    job.finishedAt = new Date().toISOString();
    if (this.activeBatchJobId === jobId) this.activeBatchJobId = null;
    return true;
  }

  async runSingleModel(
    modelId: string,
    trigger: AlphaVerificationRun['trigger'] = 'manual',
    actor = 'admin',
    runOptions?: { enableBeta?: boolean; repeatRuns?: number }
  ): Promise<{ deduplicated: boolean; run?: AlphaVerificationRun; jobId?: string }> {
    if (this.activeModels.has(modelId)) {
      return { deduplicated: true };
    }
    this.activeModels.add(modelId);
    const pipelineCfg = this.store.getPipelineConfig();

    try {
      this.syncRegistry();
      const rec = this.store.getRecords()[modelId];
      if (!rec) {
        throw new Error(`Unknown registered modelId: ${modelId}`);
      }
      const prevRun = this.store.getLatestRunForModel(modelId);
      const effectiveConfig: AlphaModelVerificationConfig = {
        ...rec.config,
        repeatRuns:
          typeof runOptions?.repeatRuns === 'number'
            ? Math.max(2, Math.min(30, Math.floor(runOptions.repeatRuns)))
            : rec.config.repeatRuns,
        customBetaEnabled:
          typeof runOptions?.enableBeta === 'boolean'
            ? runOptions.enableBeta
            : rec.config.customBetaEnabled,
      };

      // Retry transient infrastructure error once without concealing physics failures
      let run: AlphaVerificationRun | null = null;
      let retries = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          run = await verifySingleModelDirect(modelId, {
            trigger,
            configOverride: effectiveConfig,
            previousRun: prevRun,
            timeoutMs: pipelineCfg.timeoutMs,
          });
          run.infraRetries = retries;
          break;
        } catch (err) {
          retries++;
          if (attempt === 1) throw err;
        }
      }

      if (!run) throw new Error('Verification returned empty run');
      this.persistRun(rec, run, pipelineCfg.maxHistoryPerModel);
      this.store.appendAudit({
        id: `aud_${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actor,
        action: `verify_${trigger}`,
        target: modelId,
        outcome: 'success',
        detail: `Verdict=${run.finalVerdict}, confidence=${run.referenceCoverage.confidenceScore}%`,
      });
      return { deduplicated: false, run };
    } finally {
      this.activeModels.delete(modelId);
    }
  }

  startBatchJob(
    kind: 'batch' | 'changed' | 'scheduled',
    modelIds?: string[],
    actor = 'admin',
    runOptions?: { enableBeta?: boolean; repeatRuns?: number }
  ): { deduplicated: boolean; job: AlphaJobStatus } {
    if (this.activeBatchJobId) {
      const active = this.jobs.get(this.activeBatchJobId);
      if (active && active.status === 'running') {
        return { deduplicated: true, job: active };
      }
    }

    const syncInfo = this.syncRegistry();
    const records = this.store.getRecords();
    const targets =
      modelIds && modelIds.length > 0
        ? modelIds.filter((id) => Boolean(records[id]))
        : kind === 'changed'
          ? Object.values(records)
              .filter((r) => r.needsRetest || syncInfo.changed.includes(r.config.modelId))
              .map((r) => r.config.modelId)
          : Object.keys(records);

    const jobId = `job_${Date.now()}_${randomUUID().slice(0, 6)}`;
    const job: AlphaJobStatus = {
      jobId,
      kind,
      status: targets.length === 0 ? 'completed' : 'running',
      startedAt: new Date().toISOString(),
      finishedAt: targets.length === 0 ? new Date().toISOString() : undefined,
      total: targets.length,
      completed: 0,
      passed: 0,
      failed: 0,
      warning: 0,
      inconclusive: 0,
      cancelled: false,
    };

    this.jobs.set(jobId, job);
    // Keep last 25 jobs in memory
    if (this.jobs.size > 25) {
      const oldest = Array.from(this.jobs.keys())[0];
      if (oldest !== jobId) this.jobs.delete(oldest);
    }

    if (targets.length === 0) {
      return { deduplicated: false, job };
    }

    this.activeBatchJobId = jobId;
    const trigger: AlphaVerificationRun['trigger'] =
      kind === 'scheduled' ? 'scheduled' : kind === 'changed' ? 'auto_change' : 'batch';

    void this.executeBatch(job, targets, trigger, actor, runOptions);
    return { deduplicated: false, job };
  }

  private async executeBatch(
    job: AlphaJobStatus,
    targets: string[],
    trigger: AlphaVerificationRun['trigger'],
    actor: string,
    runOptions?: { enableBeta?: boolean; repeatRuns?: number }
  ) {
    const pipelineCfg = this.store.getPipelineConfig();
    const concurrency = Math.max(1, Math.min(8, pipelineCfg.concurrency));
    let cursor = 0;

    const worker = async () => {
      while (cursor < targets.length && !job.cancelled) {
        const idx = cursor++;
        const modelId = targets[idx];
        job.currentModelId = modelId;
        try {
          const res = await this.runSingleModel(modelId, trigger, actor, runOptions);
          const verdict = res.run?.finalVerdict;
          if (verdict === 'PASSED') job.passed++;
          else if (verdict === 'FAILED') job.failed++;
          else if (verdict === 'WARNING') job.warning++;
          else job.inconclusive++;
        } catch {
          job.failed++;
        }
        job.completed++;
        // Yield event loop cleanly so Express HTTP requests stay responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    if (!job.cancelled) {
      job.status = 'completed';
      job.finishedAt = new Date().toISOString();
    }
    job.currentModelId = undefined;
    if (this.activeBatchJobId === job.jobId) {
      this.activeBatchJobId = null;
    }

    this.store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor,
      action: `job_${job.kind}_${job.status}`,
      target: `${job.completed}/${job.total} models`,
      outcome: 'success',
      detail: `PASSED=${job.passed}, FAILED=${job.failed}, WARNING=${job.warning}, INCONCLUSIVE=${job.inconclusive}`,
    });
  }

  private persistRun(rec: AlphaModelRecord, run: AlphaVerificationRun, maxHistoryPerModel: number) {
    const relVals = run.analyticalMetrics
      .map((m) => m.relError)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const maxRelError = relVals.length > 0 ? Math.max(...relVals) : null;
    const rmsError =
      run.analyticalMetrics.length > 0
        ? Math.sqrt(
            run.analyticalMetrics.reduce((acc, m) => acc + m.absError * m.absError, 0) /
              run.analyticalMetrics.length
          )
        : null;

    const criticalIssues = run.assertions.filter(
      (a) => a.applicable && !a.passed && a.severity === 'critical'
    ).length;
    const warningIssues = run.assertions.filter(
      (a) => a.applicable && !a.passed && a.severity === 'warning'
    ).length;

    const updatedRecord: AlphaModelRecord = {
      ...rec,
      status: run.finalVerdict,
      lastTestedVersion: run.modelVersion,
      needsRetest: false,
      latestRunId: run.runId,
      latestRunAt: run.timestamp,
      latestSummary: {
        confidenceScore: run.referenceCoverage.confidenceScore,
        maxRelError,
        rmsError,
        a1MeanMs: run.runtimeStats.a1MeanMs,
        criticalIssues,
        warningIssues,
      },
    };

    this.store.upsertRecord(updatedRecord);
    this.store.appendRun(run, maxHistoryPerModel);
  }
}
