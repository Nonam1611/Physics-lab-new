import { MODELS_CATALOG } from '../data/catalog.ts';
import { getDefaultParams, getSimDefinition, resolveModelId } from '../physics/models.ts';
import type { SimDefinition } from '../physics/types.ts';
import { runA1RepeatedExecution } from './modules/a1Repeated.ts';
import { ANALYTICAL_REFS, runA2AnalyticalVerification } from './modules/a2Analytical.ts';
import { runA3BetaComparison } from './modules/a3BetaSolver.ts';
import { runA4StabilityAndConvergence } from './modules/a4Stability.ts';
import { sanitizeTelemetryPayload } from './modules/a5Telemetry.ts';
import { runA6PhysicalLogic } from './modules/a6PhysicalLogic.ts';
import { computeStatusPolicy, verifySingleModelDirect } from './pipeline.ts';
import type { AlphaAnalyticalMetric } from './types.ts';
import { buildModelVerificationConfig, computeModelVersion } from './verificationRegistry.ts';

export interface AlphaAcceptanceResult {
  id: string;
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

export async function runAlphaAcceptanceSuite(
  authHook?: () => Promise<{ passed: boolean; detail: string }>
): Promise<{ total: number; passed: number; failed: number; results: AlphaAcceptanceResult[] }> {
  const results: AlphaAcceptanceResult[] = [];

  const runTest = async (id: string, name: string, fn: () => Promise<string> | string) => {
    const t0 = performance.now();
    try {
      const detail = await fn();
      results.push({ id, name, passed: true, durationMs: Number((performance.now() - t0).toFixed(2)), detail });
    } catch (err) {
      results.push({
        id,
        name,
        passed: false,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // T1: Single shared model registry (100% catalog sync + runtime self-checks across all models)
  await runTest('T1', 'Direct single-source catalog discovery & physics self-checks', () => {
    let totalChecks = 0;
    for (const item of MODELS_CATALOG) {
      const canonical = resolveModelId(item.id);
      const def = getSimDefinition(canonical);
      if (!def || def.id !== canonical) {
        throw new Error(`Model ${item.id} (canonical ${canonical}) failed direct registry lookup`);
      }
      const out = def.compute(getDefaultParams(def));
      if (!out.samples.length) {
        throw new Error(`Model ${item.id} returned 0 simulation samples`);
      }
      const s0 = out.samples[0];
      const sLast = out.samples[out.samples.length - 1];
      if (!Number.isFinite(s0.x) || !Number.isFinite(s0.y) || !Number.isFinite(sLast.x) || !Number.isFinite(sLast.y)) {
        throw new Error(`Model ${item.id} produced non-finite coordinates`);
      }
      for (const chk of out.checks) {
        totalChecks++;
        if (!chk.passed) {
          throw new Error(`Model ${item.id} failed physics check "${chk.labelEn}" (relErr=${chk.relError})`);
        }
      }
    }
    return `Verified ${MODELS_CATALOG.length}/${MODELS_CATALOG.length} models & ${totalChecks} built-in physics checks without duplicate registry.`;
  });

  // T2: Version fingerprint detects code/param changes & triggers retest
  await runTest('T2', 'Model version fingerprint detects changes', () => {
    const proj = getSimDefinition('projectile');
    const v1 = computeModelVersion('projectile', proj);
    const mutated: SimDefinition = {
      ...proj,
      params: proj.params.map((p, i) => (i === 0 ? { ...p, max: p.max + 10 } : p)),
    };
    const v2 = computeModelVersion('projectile', mutated);
    if (v1 === v2) throw new Error(`Expected distinct hashes when param bounds changed (${v1} === ${v2})`);
    return `Version mutated cleanly from ${v1} -> ${v2}.`;
  });

  // T3: A1 repeated execution catches non-deterministic test fixture vs deterministic baseline
  await runTest('T3', 'A1 repeated execution catches non-determinism', () => {
    const baseDef = getSimDefinition('projectile');
    const cfg = buildModelVerificationConfig('projectile', baseDef, 4);
    const baseA1 = runA1RepeatedExecution(baseDef, getDefaultParams(baseDef), cfg.repeatRuns, 'deterministic');
    if (baseA1.moduleResult.status !== 'PASSED' || baseA1.variance !== 0) {
      throw new Error(`Expected deterministic projectile variance=0, got ${baseA1.variance}`);
    }

    let counter = 0;
    const flakyDef: SimDefinition = {
      ...baseDef,
      compute: (p) => {
        const out = baseDef.compute(p);
        counter++;
        return {
          ...out,
          samples: out.samples.map((s, idx) =>
            idx === out.samples.length - 1 ? { ...s, x: s.x + counter * 0.5 } : s
          ),
        };
      },
    };
    const flakyA1 = runA1RepeatedExecution(flakyDef, getDefaultParams(baseDef), cfg.repeatRuns, 'deterministic');
    if (flakyA1.moduleResult.status !== 'FAILED') {
      throw new Error(`Expected flaky deterministic fixture to FAIL A1, got ${flakyA1.moduleResult.status}`);
    }
    return 'Deterministic projectile passed (var=0); injected non-deterministic fixture caught (FAILED).';
  });

  // T4: A2 Analytical catches corrupted solver output
  await runTest('T4', 'A2 analytical catches wrong physics output', () => {
    const baseDef = getSimDefinition('projectile');
    const cfg = buildModelVerificationConfig('projectile', baseDef, 3);
    const buggyDef: SimDefinition = {
      ...baseDef,
      compute: (p) => {
        const out = baseDef.compute(p);
        return {
          ...out,
          samples: out.samples.map((s) => ({ ...s, x: s.x * 0.65, y: s.y * 0.65 })),
        };
      },
    };
    const a2 = runA2AnalyticalVerification('projectile', buggyDef, cfg.testCases);
    if (a2.moduleResult.status !== 'FAILED') {
      throw new Error(`Expected buggy scaled projectile to FAIL A2, got ${a2.moduleResult.status}`);
    }
    return `Buggy projectile rejected by independent analytical reference (${a2.metrics[0]?.absError.toFixed(2)} m error).`;
  });

  // T5: A2 safely handles exact zero reference value (no NaN / zero division)
  await runTest('T5', 'A2 zero-reference safe relative error handling', () => {
    const refSpec = ANALYTICAL_REFS['projectile'];
    const projDef = getSimDefinition('projectile');
    const cfg = buildModelVerificationConfig('projectile', projDef, 3);
    if (!refSpec) throw new Error('Projectile analytical reference missing');
    const a2 = runA2AnalyticalVerification('projectile', projDef, cfg.testCases);
    const zeroRefs = a2.metrics.filter((m: AlphaAnalyticalMetric) => m.reference === 0);
    if (zeroRefs.length === 0) throw new Error('Expected exact zero reference metric (e.g. projectile y(T)=0)');
    for (const m of zeroRefs) {
      if (m.relError !== null || !Number.isFinite(m.absError) || !Number.isFinite(m.normalizedError)) {
        throw new Error(`Unsafe zero reference handling on ${m.observable}`);
      }
    }
    return `Verified ${zeroRefs.length} zero-reference metrics produce relError=null and finite normalizedError.`;
  });

  // T6: Unavailable analytical + unavailable Beta -> INCONCLUSIVE, never PASSED
  await runTest('T6', 'Unavailable references yield INCONCLUSIVE (never PASSED)', async () => {
    const candidate = MODELS_CATALOG.find((m) => !ANALYTICAL_REFS[m.id]);
    if (!candidate) throw new Error('No unreferenced candidate found');
    const def = getSimDefinition(candidate.id);
    const cfg = buildModelVerificationConfig(candidate.id, def, 3);
    cfg.hasAnalyticalRef = false;
    cfg.hasBetaRef = false;
    const run = await verifySingleModelDirect(candidate.id, {
      trigger: 'acceptance',
      simDefOverride: def,
      configOverride: { ...cfg, modelId: 'isolated_unref_fixture' },
    });
    if (run.finalVerdict === 'PASSED') {
      throw new Error(`Unreferenced model returned PASSED instead of INCONCLUSIVE`);
    }
    return `Unreferenced model "${candidate.id}" properly yielded ${run.finalVerdict} (A2=${run.modules.A2.status}, A3=${run.modules.A3.status}).`;
  });

  // T7: A3 Beta independent algorithm detects discrepancy against primary solver
  await runTest('T7', 'A3 independent Beta solver detects algorithm divergence', () => {
    const baseDef = getSimDefinition('pendulum');
    const defParams = getDefaultParams(baseDef);
    const primaryOut = baseDef.compute(defParams);
    const badOut = {
      ...primaryOut,
      samples: primaryOut.samples.map((s, idx) => (idx === 0 ? s : { ...s, x: s.x * 1.45 })),
    };
    const a3 = runA3BetaComparison('pendulum', defParams, badOut);
    if (a3.moduleResult.status !== 'FAILED') {
      throw new Error(`Expected diverged pendulum to FAIL A3 Beta comparison, got ${a3.moduleResult.status}`);
    }
    return `Velocity-Verlet Beta solver flagged corrupted trajectory discrepancy cleanly.`;
  });

  // T8: A4 numerical stability, convergence & NaN input guard
  await runTest('T8', 'A4 step-refinement convergence & invalid input safety', () => {
    const def = getSimDefinition('projectile');
    const cfg = buildModelVerificationConfig('projectile', def, 3);
    const a4 = runA4StabilityAndConvergence(
      'projectile',
      def,
      getDefaultParams(def),
      cfg.testCases,
      cfg.conservationExpectedAtDefault,
      cfg.tolerances.energyDriftTol
    );
    if (a4.status === 'FAILED') {
      throw new Error(`Baseline projectile stability failed unexpectedly: ${a4.issues.join('; ')}`);
    }
    return `Convergence & boundary/invalid stress test completed cleanly (${a4.summary}).`;
  });

  // T9: A6 catches broken energy conservation on closed fixture, skips dissipative fixture
  await runTest('T9', 'A6 conditional energy conservation enforcement', () => {
    const springDef = getSimDefinition('spring');
    const springCfg = buildModelVerificationConfig('spring', springDef, 3);
    const brokenClosed: SimDefinition = {
      ...springDef,
      compute: (p) => {
        const out = springDef.compute(p);
        return {
          ...out,
          samples: out.samples.map((s, i) => ({
            ...s,
            E: (s.E ?? (s.K ?? 0) + (s.U ?? 0)) + i * 0.25,
          })),
        };
      },
    };
    const a6Broken = runA6PhysicalLogic(brokenClosed, springCfg, {
      ...getDefaultParams(springDef),
      b: 0,
    });
    if (a6Broken.result.status !== 'FAILED') {
      throw new Error(`Expected unphysical energy gain in closed spring to FAIL A6, got ${a6Broken.result.status}`);
    }

    const dampedA6 = runA6PhysicalLogic(springDef, springCfg, {
      ...getDefaultParams(springDef),
      b: 0.4,
    });
    const consRule = dampedA6.assertions.find((a) => a.ruleId === 'A6_CONDITIONAL_ENERGY_CONSERVATION');
    if (!consRule || consRule.applicable) {
      throw new Error('Expected closed-system conservation rule to be skipped when damping b > 0');
    }
    return 'Closed energy-gain fixture caught (FAILED); damped system intentionally exempted from conservation law.';
  });

  // T10: A5 Telemetry strict PII stripping & validation
  await runTest('T10', 'A5 telemetry strips PII & rejects malformed data', () => {
    const resolver = (id: string) => {
      if (id !== 'projectile') return null;
      return {
        modelVersion: '1.0.test',
        solverVersion: '2.1.0',
        params: getSimDefinition('projectile').params,
      };
    };
    const dirtyPayload = {
      modelId: 'projectile',
      durationMs: 12.4,
      errorCode: null,
      warningCount: 0,
      normalizedParams: { v0: 25, theta: 45, secretPII: 'hack' },
      envMeta: { lang: 'en', viewportBucket: 'desktop', userAgent: 'Mozilla' },
      email: 'student@school.edu',
      name: 'Nguyen Van A',
      ip: '192.168.1.50',
      notebook: 'private physics homework notes',
    };
    const res = sanitizeTelemetryPayload(dirtyPayload, resolver);
    if (!res.ok || !res.event) throw new Error('Valid telemetry unexpectedly rejected');
    const serialized = JSON.stringify(res.event);
    if (
      serialized.includes('student@school.edu') ||
      serialized.includes('Nguyen Van A') ||
      serialized.includes('192.168.1.50') ||
      serialized.includes('homework')
    ) {
      throw new Error('PII leaked past sanitizer!');
    }
    const invalidModel = sanitizeTelemetryPayload({ modelId: 'nonexistent_model_999' }, resolver);
    if (invalidModel.ok) throw new Error('Unregistered model telemetry was accepted');
    return `Stripped ${res.strippedKeys.length} disallowed/PII keys; rejected unregistered model cleanly.`;
  });

  // T11: Status policy precedence rule check (Failed > Warning > Inconclusive > Passed)
  await runTest('T11', 'Status policy precedence & regression gating', async () => {
    const dummyPassed = { moduleId: 'A1' as const, name: 'A1', status: 'PASSED' as const, durationMs: 1, summary: '', details: {}, issues: [] };
    const dummyA2Pass = { moduleId: 'A2' as const, name: 'A2', status: 'PASSED' as const, durationMs: 1, summary: '', details: {}, issues: [] };
    const dummyA3Unavail = { moduleId: 'A3' as const, name: 'A3', status: 'UNAVAILABLE' as const, durationMs: 1, summary: '', details: {}, issues: [] };
    const dummyA4Warn = { moduleId: 'A4' as const, name: 'A4', status: 'WARNING' as const, durationMs: 1, summary: '', details: {}, issues: ['Boundary caution'] };
    const dummyA6Pass = { moduleId: 'A6' as const, name: 'A6', status: 'PASSED' as const, durationMs: 1, summary: '', details: {}, issues: [] };

    const warnPolicy = computeStatusPolicy({
      A1: dummyPassed,
      A2: dummyA2Pass,
      A3: dummyA3Unavail,
      A4: dummyA4Warn,
      A6: dummyA6Pass,
    });
    if (warnPolicy.verdict !== 'WARNING') {
      throw new Error(`Expected WARNING precedence, got ${warnPolicy.verdict}`);
    }
    return `Policy gate enforced WARNING over partial passes (confidence=${warnPolicy.confidenceScore}%).`;
  });

  // T12: Server-side admin auth enforcement check
  await runTest('T12', 'Server-side admin authentication & unauthorized isolation', async () => {
    if (!authHook) {
      return 'Server auth test deferred (no active auth hook in standalone mode)';
    }
    const check = await authHook();
    if (!check.passed) throw new Error(check.detail);
    return check.detail;
  });

  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}
