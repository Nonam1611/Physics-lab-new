import { randomUUID } from 'crypto';
import express from 'express';
import { existsSync } from 'fs';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { MODELS_CATALOG } from './src/data/catalog.ts';
import { runAlphaAcceptanceSuite } from './src/alpha/acceptanceTests.ts';
import { sanitizeTelemetryPayload } from './src/alpha/modules/a5Telemetry.ts';
import { ANALYTICAL_REFS } from './src/alpha/modules/a2Analytical.ts';
import { BETA_SOLVERS } from './src/alpha/modules/a3BetaSolver.ts';
import { AlphaVerificationPipeline } from './src/alpha/pipeline.ts';
import { ALPHA_SOLVER_VERSION } from './src/alpha/verificationRegistry.ts';
import { getSimDefinition } from './src/physics/models.ts';
import { AlphaAuthManager } from './server/alphaAuth.ts';
import { JsonAlphaStore } from './server/alphaStore.ts';
import { PolyglotManager } from './server/polyglot/polyglotManager.ts';
import {
  ChemModelStore,
  resolvePubChemMolecule,
  searchRcsbLigands,
  verifyMoleculeExternal,
} from './server/chemStore.ts';
import {
  fetchAlphaFoldProtein,
  fetchInterProEntries,
  fetchRcsbProtein,
  fetchUniProtEntry,
  searchProteinsExternal,
} from './server/proteinStore.ts';

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const port = Number(process.env.PORT || 3000);
  const store = new JsonAlphaStore();
  const auth = new AlphaAuthManager();
  const pipeline = new AlphaVerificationPipeline(store);
  const polyglot = new PolyglotManager();
  const chemStore = new ChemModelStore();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Public privacy-conscious runtime telemetry ingest (module A5)
  app.post('/api/telemetry/ingest', (req, res) => {
    const records = store.getRecords();
    const sanitized = sanitizeTelemetryPayload(req.body, (modelId) => {
      const rec = records[modelId];
      if (!rec) return null;
      const def = getSimDefinition(modelId);
      return {
        modelVersion: rec.config.modelVersion,
        solverVersion: ALPHA_SOLVER_VERSION,
        params: def.params,
      };
    });

    if (!sanitized.ok || !sanitized.event) {
      res.status(400).json({ accepted: false, reason: sanitized.reason ?? 'Invalid telemetry payload' });
      return;
    }

    store.recordTelemetry(sanitized.event);
    res.status(202).json({
      accepted: true,
      strippedCount: sanitized.strippedKeys.length,
    });
  });

  // Alpha Admin Authentication endpoints
  app.get('/api/alpha/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const claims = auth.verifyToken(auth.extractBearer(req));
    res.json({
      configured: auth.isConfigured(),
      envManaged: auth.isEnvManaged(),
      authenticated: Boolean(claims),
      actor: claims?.sub ?? null,
    });
  });

  app.post('/api/alpha/auth/setup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const result = auth.setupInitialPasscode(passcode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const issued = auth.issueToken('alpha-admin');
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'admin_setup',
      target: 'alpha-auth',
      outcome: 'success',
      detail: 'Initial administrator credentials configured.',
    });
    res.json({ token: issued.token, expiresAt: issued.expiresAt, actor: 'alpha-admin' });
  });

  app.post('/api/alpha/auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || 'unknown';
    if (!auth.checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }
    if (!auth.isConfigured()) {
      res.status(409).json({ error: 'Admin passcode not yet configured. Complete setup first.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!auth.verifyPasscode(passcode)) {
      store.appendAudit({
        id: `aud_${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actor: 'unknown',
        action: 'admin_login',
        target: 'alpha-auth',
        outcome: 'denied',
        detail: 'Invalid administrator passcode rejected.',
      });
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }
    auth.resetRateLimit(clientIp);
    const issued = auth.issueToken('alpha-admin');
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'admin_login',
      target: 'alpha-auth',
      outcome: 'success',
      detail: 'Administrator session issued.',
    });
    res.json({ token: issued.token, expiresAt: issued.expiresAt, actor: 'alpha-admin' });
  });

  app.post('/api/alpha/auth/logout', (req, res) => {
    auth.revokeToken(auth.extractBearer(req));
    res.json({ ok: true });
  });

  // Protect ALL remaining /api/alpha/* endpoints server-side
  const adminRouter = express.Router();
  adminRouter.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  adminRouter.use(
    auth.middleware((deniedPath) => {
      store.appendAudit({
        id: `aud_${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actor: 'anonymous',
        action: 'unauthorized_api_access',
        target: deniedPath,
        outcome: 'denied',
        detail: 'Rejected unauthenticated request to protected Alpha admin endpoint.',
      });
    })
  );

  adminRouter.get('/overview', (_req, res) => {
    const sync = pipeline.syncRegistry();
    const records = Object.values(store.getRecords());
    const counts = {
      total: records.length,
      passed: records.filter((r) => r.status === 'PASSED').length,
      failed: records.filter((r) => r.status === 'FAILED').length,
      warning: records.filter((r) => r.status === 'WARNING').length,
      inconclusive: records.filter((r) => r.status === 'INCONCLUSIVE').length,
      needsRetest: records.filter((r) => r.needsRetest).length,
      withAnalytical: records.filter((r) => r.config.hasAnalyticalRef).length,
      withBeta: records.filter((r) => r.config.hasBetaRef).length,
    };

    const telemetry = store.getTelemetryAggregates();
    const totalTelemetryRuns = telemetry.reduce((a, b) => a + b.totalRuns, 0);
    const totalTelemetryErrors = telemetry.reduce((a, b) => a + b.errorCount, 0);

    res.json({
      counts,
      sync,
      telemetrySummary: {
        observedModels: telemetry.length,
        totalRuns: totalTelemetryRuns,
        totalErrors: totalTelemetryErrors,
      },
      pipelineConfig: store.getPipelineConfig(),
      jobs: pipeline.getJobs().slice(0, 10),
    });
  });

  adminRouter.get('/models', (_req, res) => {
    pipeline.syncRegistry();
    const records = store.getRecords();
    const items = MODELS_CATALOG.map((cat) => ({
      catalog: {
        id: cat.id,
        index: cat.index,
        name: cat.name,
        nameEn: cat.nameEn,
        category: cat.category,
        categoryEn: cat.categoryEn,
        visualMode: getSimDefinition(cat.id).visualMode,
      },
      record: records[cat.id],
    }));
    res.json({ items });
  });

  adminRouter.get('/models/:id', (req, res) => {
    const modelId = req.params.id;
    const cat = MODELS_CATALOG.find((m) => m.id === modelId);
    const record = store.getRecords()[modelId];
    if (!cat || !record) {
      res.status(404).json({ error: `Model ${modelId} not found in registry.` });
      return;
    }
    const runs = store.getRunsForModel(modelId);
    const aRef = ANALYTICAL_REFS[modelId];
    const bRef = BETA_SOLVERS[modelId];
    res.json({
      catalog: cat,
      record,
      runs,
      referenceMeta: {
        analytical: aRef
          ? { description: aRef.description, toleranceReason: aRef.toleranceReason }
          : null,
        beta: bRef
          ? { algorithmName: bRef.algorithmName, description: bRef.description }
          : null,
      },
    });
  });

  adminRouter.patch('/models/:id/config', (req, res) => {
    const modelId = req.params.id;
    const record = store.getRecords()[modelId];
    if (!record) {
      res.status(404).json({ error: `Model ${modelId} not found` });
      return;
    }
    const body = req.body ?? {};
    const repeatRuns =
      typeof body.repeatRuns === 'number'
        ? Math.max(2, Math.min(30, Math.floor(body.repeatRuns)))
        : record.config.repeatRuns;
    const tolBody = body.tolerances ?? {};
    const tolerances = {
      ...record.config.tolerances,
      absTol:
        typeof tolBody.absTol === 'number' && tolBody.absTol > 0
          ? tolBody.absTol
          : record.config.tolerances.absTol,
      relTol:
        typeof tolBody.relTol === 'number' && tolBody.relTol > 0
          ? tolBody.relTol
          : record.config.tolerances.relTol,
      betaRelTol:
        typeof tolBody.betaRelTol === 'number' && tolBody.betaRelTol > 0
          ? tolBody.betaRelTol
          : record.config.tolerances.betaRelTol,
    };
    const updated = {
      ...record,
      needsRetest: true,
      config: {
        ...record.config,
        repeatRuns,
        tolerances,
        customAnalyticalEnabled:
          typeof body.customAnalyticalEnabled === 'boolean'
            ? body.customAnalyticalEnabled
            : record.config.customAnalyticalEnabled,
        customBetaEnabled:
          typeof body.customBetaEnabled === 'boolean'
            ? body.customBetaEnabled
            : record.config.customBetaEnabled,
      },
    };
    store.upsertRecord(updated);
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'update_model_config',
      target: modelId,
      outcome: 'success',
      detail: `repeatRuns=${repeatRuns}, relTol=${tolerances.relTol}`,
    });
    res.json({ record: updated });
  });

  adminRouter.post('/verify/:id', async (req, res) => {
    try {
      const body = req.body ?? {};
      const runOptions = {
        enableBeta: typeof body.enableBeta === 'boolean' ? body.enableBeta : undefined,
        repeatRuns:
          typeof body.repeatRuns === 'number' && Number.isFinite(body.repeatRuns)
            ? Math.max(2, Math.min(30, Math.floor(body.repeatRuns)))
            : undefined,
      };
      const result = await pipeline.runSingleModel(req.params.id, 'manual', 'alpha-admin', runOptions);
      if (result.deduplicated) {
        res.status(409).json({ error: 'Verification already running for this model.' });
        return;
      }
      res.json({ run: result.run, record: store.getRecords()[req.params.id] });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  adminRouter.post('/verify-batch', (req, res) => {
    const body = req.body ?? {};
    const kind = body.kind === 'changed' ? 'changed' : 'batch';
    const modelIds = Array.isArray(body.modelIds) ? (body.modelIds as string[]) : undefined;
    const runOptions = {
      enableBeta: typeof body.enableBeta === 'boolean' ? body.enableBeta : undefined,
      repeatRuns:
        typeof body.repeatRuns === 'number' && Number.isFinite(body.repeatRuns)
          ? Math.max(2, Math.min(30, Math.floor(body.repeatRuns)))
          : undefined,
    };
    const jobRes = pipeline.startBatchJob(kind, modelIds, 'alpha-admin', runOptions);
    res.json(jobRes);
  });

  adminRouter.get('/jobs', (_req, res) => {
    res.json({ jobs: pipeline.getJobs() });
  });

  adminRouter.post('/jobs/:jobId/cancel', (req, res) => {
    const cancelled = pipeline.cancelJob(req.params.jobId);
    res.json({ cancelled, job: pipeline.getJob(req.params.jobId) });
  });

  adminRouter.get('/telemetry', (_req, res) => {
    res.json({
      aggregates: store.getTelemetryAggregates(),
      note: 'Privacy-enforced runtime telemetry: contains zero PII and is kept strictly separate from mathematical verification verdicts.',
    });
  });

  adminRouter.post('/telemetry/clear', (_req, res) => {
    store.clearTelemetry();
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'clear_telemetry',
      target: 'telemetry-store',
      outcome: 'success',
      detail: 'Cleared aggregated runtime telemetry store.',
    });
    res.json({ ok: true });
  });

  adminRouter.get('/regressions', (_req, res) => {
    res.json({ items: store.getAllRecentRegressions(60) });
  });

  adminRouter.get('/config', (_req, res) => {
    res.json({ config: store.getPipelineConfig() });
  });

  adminRouter.patch('/config', (req, res) => {
    const updated = store.updatePipelineConfig(req.body ?? {});
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'update_pipeline_config',
      target: 'alpha-pipeline',
      outcome: 'success',
      detail: `concurrency=${updated.concurrency}, repeat=${updated.defaultRepeatRuns}, scheduled=${updated.scheduledEnabled}`,
    });
    res.json({ config: updated });
  });

  adminRouter.get('/audit', (_req, res) => {
    res.json({ entries: store.getAuditLogs(200) });
  });

  adminRouter.post('/acceptance-run', async (_req, res) => {
    const report = await runAlphaAcceptanceSuite(async () => {
      // Live in-process check of AlphaAuthManager token validation & rejection
      const issued = auth.issueToken('acceptance-probe');
      const valid = auth.verifyToken(issued.token);
      const invalid = auth.verifyToken(`${issued.token}tampered`);
      const missing = auth.verifyToken(undefined);
      if (!valid || invalid || missing) {
        return { passed: false, detail: 'Auth token signature or rejection check failed' };
      }
      auth.revokeToken(issued.token);
      if (auth.verifyToken(issued.token)) {
        return { passed: false, detail: 'Revoked token remained valid' };
      }
      return {
        passed: true,
        detail: 'Admin token verification rejected missing/tampered/revoked tokens and accepted signed Bearer token.',
      };
    });
    store.appendAudit({
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor: 'alpha-admin',
      action: 'run_acceptance_suite',
      target: 'alpha-self-test',
      outcome: report.failed === 0 ? 'success' : 'error',
      detail: `${report.passed}/${report.total} acceptance tests passed`,
    });
    res.json(report);
  });

  adminRouter.get('/polyglot/overview', async (_req, res) => {
    try {
      const [engines, audit] = await Promise.all([
        polyglot.getEngineStatuses(),
        Promise.resolve(polyglot.getWorkloadAudit()),
      ]);
      res.json({ engines, audit });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  adminRouter.post('/polyglot/pycheck/:id', async (req, res) => {
    try {
      const report = await polyglot.runPythonCrossCheck(req.params.id, 1);
      store.appendAudit({
        id: `aud_${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actor: 'alpha-admin',
        action: 'polyglot_python_crosscheck',
        target: req.params.id,
        outcome: report.passed ? 'success' : 'error',
        detail: `Python parity ${report.passed ? 'PASSED' : 'DIVERGED'} · maxPosDiff=${report.maxPositionDiff.toExponential(2)} · py=${report.secondaryLatencyMs.toFixed(2)}ms`,
      });
      res.json({ report });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  adminRouter.post('/polyglot/benchmark/:id', async (req, res) => {
    try {
      const rawIters = req.body?.iterations;
      const iterations =
        typeof rawIters === 'number' && Number.isFinite(rawIters)
          ? Math.max(3, Math.min(60, Math.floor(rawIters)))
          : 20;
      const report = await polyglot.runBenchmark(req.params.id, iterations);
      store.appendAudit({
        id: `aud_${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actor: 'alpha-admin',
        action: 'polyglot_benchmark',
        target: req.params.id,
        outcome: 'success',
        detail: `Benchmarked ${req.params.id} (N=${iterations}): ${report.results
          .filter((r) => r.available && r.avgSolveMs !== null)
          .map((r) => `${r.engine}=${r.avgSolveMs?.toFixed(3)}ms`)
          .join(', ')}`,
      });
      res.json({ report });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.use('/api/alpha', adminRouter);

  // 3D Molecular Studio public entity persistence & PubChem 3D conformer proxy
  const chemJsonParser = express.json({ limit: '512kb' });

  app.get('/api/chem/models', (_req, res) => {
    res.json({ models: chemStore.list() });
  });

  app.get('/api/chem/models/:id', (req, res) => {
    const model = chemStore.getById(req.params.id);
    if (!model) {
      res.status(404).json({ error: 'Không tìm thấy mô hình đã lưu.' });
      return;
    }
    res.json({ model });
  });

  app.post('/api/chem/models', chemJsonParser, (req, res) => {
    const body = req.body ?? {};
    if (
      typeof body.name !== 'string' ||
      typeof body.model_type !== 'string' ||
      typeof body.configuration_json !== 'string' ||
      typeof body.scene_data_json !== 'string' ||
      typeof body.generator_version !== 'string'
    ) {
      res.status(400).json({ error: 'Thiếu trường bắt buộc để lưu mô hình 3D.' });
      return;
    }
    try {
      JSON.parse(body.configuration_json);
      JSON.parse(body.scene_data_json);
    } catch {
      res.status(400).json({ error: 'configuration_json hoặc scene_data_json không phải JSON hợp lệ.' });
      return;
    }
    const saved = chemStore.save({
      id: typeof body.id === 'string' ? body.id : undefined,
      name: body.name,
      model_type: body.model_type,
      configuration_json: body.configuration_json,
      scene_data_json: body.scene_data_json,
      generator_version: body.generator_version,
      formula: typeof body.formula === 'string' ? body.formula : undefined,
      atomCount: typeof body.atomCount === 'number' ? body.atomCount : undefined,
    });
    res.status(201).json({ model: saved });
  });

  app.post('/api/chem/models/:id/duplicate', (req, res) => {
    const duplicated = chemStore.duplicate(req.params.id);
    if (!duplicated) {
      res.status(404).json({ error: 'Không tìm thấy mô hình nguồn để nhân bản.' });
      return;
    }
    res.status(201).json({ model: duplicated });
  });

  app.delete('/api/chem/models/:id', (req, res) => {
    const deleted = chemStore.delete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy mô hình cần xoá.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/chem/pubchem', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const result = await resolvePubChemMolecule(q);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        found: false,
        message: err instanceof Error ? err.message : 'Lỗi truy vấn PubChem.',
      });
    }
  });

  app.get('/api/chem/rcsb', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const result = await searchRcsbLigands(q);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        found: false,
        items: [],
        message: err instanceof Error ? err.message : 'Lỗi truy vấn RCSB PDB.',
      });
    }
  });

  app.post('/api/chem/verify', chemJsonParser, async (req, res) => {
    const body = req.body ?? {};
    const formula = typeof body.formula === 'string' ? body.formula.trim() : '';
    if (!formula) {
      res.status(400).json({ error: 'Thiếu công thức phân tử (formula) để kiểm chứng.' });
      return;
    }
    const name = typeof body.name === 'string' ? body.name.slice(0, 80) : undefined;
    const atomCount =
      typeof body.atomCount === 'number' && Number.isFinite(body.atomCount) && body.atomCount >= 0
        ? Math.floor(body.atomCount)
        : undefined;
    const bondCount =
      typeof body.bondCount === 'number' && Number.isFinite(body.bondCount) && body.bondCount >= 0
        ? Math.floor(body.bondCount)
        : undefined;

    try {
      const report = await verifyMoleculeExternal({ formula, name, atomCount, bondCount });
      res.json({ report });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Lỗi khi kiểm chứng cấu trúc phân tử.',
      });
    }
  });

  // Biology Lab – Protein Lab Adapters (RCSB PDB, AlphaFold DB, UniProt)
  app.get('/api/bio/protein/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const items = await searchProteinsExternal(q);
      res.json({ items });
    } catch (err) {
      res.status(400).json({ items: [], error: err instanceof Error ? err.message : 'Protein search failed.' });
    }
  });

  app.get('/api/bio/protein/rcsb/:pdbId', async (req, res) => {
    try {
      const payload = await fetchRcsbProtein(req.params.pdbId);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load RCSB PDB structure.' });
    }
  });

  app.get('/api/bio/protein/alphafold/:acc', async (req, res) => {
    try {
      const payload = await fetchAlphaFoldProtein(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load AlphaFold prediction.' });
    }
  });

  app.get('/api/bio/protein/uniprot/:acc', async (req, res) => {
    try {
      const payload = await fetchUniProtEntry(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load UniProt entry.' });
    }
  });

  app.get('/api/bio/protein/interpro/:acc', async (req, res) => {
    try {
      const payload = await fetchInterProEntries(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load InterPro entries.' });
    }
  });

  // Return clean 404 JSON on unknown /api/* routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Periodic scheduled regression verification loop
  const timer = setInterval(() => {
    const cfg = store.getPipelineConfig();
    if (!cfg.scheduledEnabled) return;
    const elapsedMin = (Date.now() - store.getLastScheduledRunAt()) / 60_000;
    if (elapsedMin >= cfg.scheduledIntervalMinutes) {
      store.markScheduledRun();
      pipeline.startBatchJob('scheduled', undefined, 'scheduler');
    }
  }, 60_000);
  timer.unref();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Physics Lab server listening on http://localhost:${port}`);
  });
}

void startServer();
