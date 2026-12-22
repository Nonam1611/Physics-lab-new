import { randomUUID } from 'crypto';
import express from 'express';
import { MODELS_CATALOG } from '../src/data/catalog.ts';
import { runAlphaAcceptanceSuite } from '../src/alpha/acceptanceTests.ts';
import { sanitizeTelemetryPayload } from '../src/alpha/modules/a5Telemetry.ts';
import { ANALYTICAL_REFS } from '../src/alpha/modules/a2Analytical.ts';
import { BETA_SOLVERS } from '../src/alpha/modules/a3BetaSolver.ts';
import { AlphaVerificationPipeline } from '../src/alpha/pipeline.ts';
import { ALPHA_SOLVER_VERSION } from '../src/alpha/verificationRegistry.ts';
import { getSimDefinition } from '../src/physics/models.ts';
import { AlphaAuthManager } from './alphaAuth.ts';
import { JsonAlphaStore } from './alphaStore.ts';
import { PolyglotManager } from './polyglot/polyglotManager.ts';
import {
  ChemModelStore,
  resolvePubChemMolecule,
  searchRcsbLigands,
  verifyMoleculeExternal,
} from './chemStore.ts';
import {
  fetchAlphaFoldProtein,
  fetchInterProEntries,
  fetchRcsbProtein,
  fetchUniProtEntry,
  searchProteinsExternal,
} from './proteinStore.ts';
import { AuthoringAuthManager } from './reactionChamber/authoringAuth.ts';
import { ReactionAuthoringStore } from './reactionChamber/authoringStore.ts';
import { ReactionChamberStore } from './reactionChamber/reactionChamberStore.ts';
import { InteractionStudioStore } from './interactionStudio/interactionStudioStore.ts';
import {
  getReferenceIntegrationStatuses,
  lookupExternalScientificReference,
} from './interactionStudio/referenceAdapters.ts';
import { SCIENTIFIC_CONSTANTS_REGISTRY } from '../src/chemistry/interactionStudio/constantsRegistry.ts';
import { SCIENTIFIC_EQUATIONS_REGISTRY } from '../src/chemistry/interactionStudio/equationsRegistry.ts';
import type { ReferenceSourceType } from '../src/chemistry/interactionStudio/types.ts';
import {
  MCP_SCOPES,
  McpOAuthManager,
  SCOPE_DESCRIPTIONS,
  getAppBaseUrl,
  getMcpResourceUrl,
  isAllowedMcpOrigin,
  normalizeScopes,
} from './mcp/oauthServer.ts';
import { McpServerHandler, McpUiBridgeStore } from './mcp/mcpServer.ts';
import {
  getHealthConfigurationReport,
  isAllowedApiOrigin,
} from './runtimeConfig.ts';

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export interface AppContext {
  app: express.Express;
  store: JsonAlphaStore;
  pipeline: AlphaVerificationPipeline;
  auth: AlphaAuthManager;
  authoringAuth: AuthoringAuthManager;
  mcpOAuth: McpOAuthManager;
  flushPendingTelemetry: () => void;
}

const BACKEND_VERSION = '1.0.0';

export function createApp(): AppContext {
  const app = express();
  const store = new JsonAlphaStore();
  const auth = new AlphaAuthManager();
  const pipeline = new AlphaVerificationPipeline(store);
  const polyglot = new PolyglotManager();
  const chemStore = new ChemModelStore();
  const reactionChamberStore = new ReactionChamberStore();
  const authoringAuth = new AuthoringAuthManager();
  const authoringStore = new ReactionAuthoringStore(reactionChamberStore);
  const interactionStudioStore = new InteractionStudioStore(reactionChamberStore);
  const mcpOAuth = new McpOAuthManager();
  const mcpUiBridge = new McpUiBridgeStore();
  const mcpServer = new McpServerHandler({
    oauth: mcpOAuth,
    uiBridge: mcpUiBridge,
    reactionChamberStore,
    interactionStudioStore,
  });

  const publicLimiterBuckets = new Map<string, { count: number; resetAt: number }>();
  const checkPublicRateLimit = (
    key: string,
    maxRequests: number,
    windowMs: number
  ): boolean => {
    const now = Date.now();
    const bucket = publicLimiterBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      if (publicLimiterBuckets.size >= 3000) {
        for (const [k, b] of publicLimiterBuckets.entries()) {
          if (now > b.resetAt) publicLimiterBuckets.delete(k);
        }
        while (publicLimiterBuckets.size >= 3000) {
          const oldest = publicLimiterBuckets.keys().next().value;
          if (!oldest) break;
          publicLimiterBuckets.delete(oldest);
        }
      }
      publicLimiterBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= maxRequests) return false;
    bucket.count++;
    return true;
  };

  const rateLimitMiddleware =
    (scope: string, maxRequests: number, windowMs = 60_000) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const ip = req.ip || 'unknown';
      if (!checkPublicRateLimit(`${scope}:${ip}`, maxRequests, windowMs)) {
        res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
        return;
      }
      next();
    };

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const defaultJsonParser = express.json({ limit: '256kb' });
  app.use((req, res, next) => {
    if (
      req.path === '/api/chem/models' ||
      req.path === '/api/chem/verify' ||
      req.path === '/api/chem/reaction-chamber/validate/equation' ||
      req.path === '/api/chem/reaction-chamber/adapters/search' ||
      req.path === '/api/chem/reaction-chamber/adapters/import'
    ) {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Origin-aware CORS & preflight handling for /api/* (never wildcard on authenticated routes)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedApiOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, Accept, X-Chem-Client-Key, X-Requested-With'
      );
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health & Dependency Readiness Endpoint (never exposes secrets, tokens, or filesystem paths)
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const config = getHealthConfigurationReport();
    const rcOverview = reactionChamberStore.getOverview();
    const isOverview = interactionStudioStore.getOverviewSummary();
    const appAvailable = true;
    const dependenciesReady = config.storage.durable && config.configurationWarnings.length === 0;
    const status = appAvailable && dependenciesReady ? 'ok' : 'degraded';

    res.status(200).json({
      status,
      application: {
        name: 'physics-lab-2d',
        version: BACKEND_VERSION,
        available: appAvailable,
      },
      readiness: {
        dependenciesReady,
        storageDurable: config.storage.durable,
        configurationWarnings: config.configurationWarnings,
      },
      runtime: {
        nodeVersion: process.version,
        environment: config.deploymentEnvironment,
        serverless: config.serverless,
        uptimeSeconds: Math.floor(process.uptime()),
        appUrlSource: config.appUrlSource,
      },
      storage: {
        mode: config.storage.mode,
        durable: config.storage.durable,
        lastWriteErrorCode: config.storage.lastWriteErrorCode,
      },
      subsystems: {
        alpha: {
          configured: auth.isConfigured(),
          envManaged: auth.isEnvManaged(),
          sessionSecretConfigured: Boolean(config.secrets['alpha_session']?.configured),
          modelCount: MODELS_CATALOG.length,
        },
        chemStudio: {
          savedModelsCount: chemStore.list().length,
        },
        reactionChamber: {
          datasetVersion: rcOverview.dataset_version,
          reactionCount: rcOverview.counts.reactions,
          compoundCount: rcOverview.counts.compounds,
        },
        reactionAuthoring: {
          roles: authoringAuth.getConfigurationStatus(),
          sessionSecretConfigured: Boolean(config.secrets['chem_authoring_session']?.configured),
        },
        interactionStudio: {
          schemaVersion: isOverview.schemaVersion,
          experimentCount: isOverview.counts.experiments,
        },
        mcpOAuth: {
          configured: mcpOAuth.isOwnerConfigured(),
          envManaged: mcpOAuth.isEnvManaged(),
          signingSecretConfigured: Boolean(config.secrets['mcp_oauth_signing']?.configured),
        },
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Public privacy-conscious runtime telemetry ingest (module A5)
  app.post('/api/telemetry/ingest', rateLimitMiddleware('telemetry', 90, 60_000), (req, res) => {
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

  app.post('/api/alpha/auth/setup', rateLimitMiddleware('alpha_setup', 10, 15 * 60_000), (req, res) => {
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
    res.setHeader('Cache-Control', 'no-store');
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
    const modelIds = Array.isArray(body.modelIds)
      ? (body.modelIds as unknown[])
          .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64)
          .slice(0, 200)
      : undefined;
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

  const extractChemClientKey = (req: express.Request): string | undefined => {
    const raw = req.headers['x-chem-client-key'];
    return typeof raw === 'string' && raw.length >= 16 && raw.length <= 128 ? raw : undefined;
  };

  const isAnyAdminCaller = (req: express.Request): boolean => {
    const bearer = auth.extractBearer(req);
    if (auth.verifyToken(bearer)) return true;
    const authoringClaims = authoringAuth.verifyToken(authoringAuth.extractBearer(req));
    return authoringClaims?.role === 'ADMIN';
  };

  app.post('/api/chem/models', rateLimitMiddleware('chem_models_write', 40, 60_000), chemJsonParser, (req, res) => {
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
      clientKey: extractChemClientKey(req),
      isAdmin: isAnyAdminCaller(req),
    });
    if (!saved.ok) {
      res.status(saved.status).json({ error: saved.error });
      return;
    }
    res.status(201).json({ model: saved.model });
  });

  app.post('/api/chem/models/:id/duplicate', rateLimitMiddleware('chem_models_write', 40, 60_000), (req, res) => {
    const duplicated = chemStore.duplicate(req.params.id, extractChemClientKey(req));
    if (!duplicated) {
      res.status(404).json({ error: 'Không tìm thấy mô hình nguồn để nhân bản.' });
      return;
    }
    res.status(201).json({ model: duplicated });
  });

  app.delete('/api/chem/models/:id', rateLimitMiddleware('chem_models_write', 40, 60_000), (req, res) => {
    const deleted = chemStore.delete(
      req.params.id,
      extractChemClientKey(req),
      isAnyAdminCaller(req)
    );
    if (!deleted.ok) {
      res.status(deleted.status).json({ error: deleted.error });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/chem/pubchem', rateLimitMiddleware('chem_proxy', 45, 60_000), async (req, res) => {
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

  app.get('/api/chem/rcsb', rateLimitMiddleware('chem_proxy', 45, 60_000), async (req, res) => {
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

  app.post('/api/chem/verify', rateLimitMiddleware('chem_proxy', 35, 60_000), chemJsonParser, async (req, res) => {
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

  // ChemLab — Molecular Reaction Chamber (Part 01: Reaction Database & Scientific Knowledge)
  app.get('/api/chem/reaction-chamber/overview', (_req, res) => {
    res.json(reactionChamberStore.getOverview());
  });

  app.get('/api/chem/reaction-chamber/dataset', (_req, res) => {
    res.json({ database: reactionChamberStore.getDatabase() });
  });

  app.get('/api/chem/reaction-chamber/reactions/:id', (req, res) => {
    const hydrated = reactionChamberStore.getHydratedReaction(req.params.id);
    if (!hydrated) {
      res.status(404).json({ error: `Reaction ${req.params.id} not found.` });
      return;
    }
    res.json({ record: hydrated });
  });

  app.post('/api/chem/reaction-chamber/validate/all', rateLimitMiddleware('rc_validate', 20, 60_000), (_req, res) => {
    const reports = reactionChamberStore.revalidateAll();
    res.json({ reports, overview: reactionChamberStore.getOverview() });
  });

  app.post('/api/chem/reaction-chamber/validate/equation', rateLimitMiddleware('rc_validate', 60, 60_000), chemJsonParser, (req, res) => {
    const equation = typeof req.body?.equation === 'string' ? req.body.equation.trim() : '';
    if (!equation || equation.length > 300) {
      res.status(400).json({ error: 'Equation string must be 1–300 characters.' });
      return;
    }
    res.json({ report: reactionChamberStore.validateEquationPreview(equation) });
  });

  app.post('/api/chem/reaction-chamber/tests/run', rateLimitMiddleware('rc_tests', 20, 60_000), (_req, res) => {
    res.json({ report: reactionChamberStore.runAcceptanceSuite() });
  });

  app.post(
    '/api/chem/reaction-chamber/reset-seed',
    authoringAuth.requireRole(['ADMIN'], (pathStr, role) => {
      authoringStore.appendAudit({
        actor: role.toLowerCase(),
        role,
        action: 'unauthorized_access',
        reaction_id: null,
        version: null,
        outcome: 'denied',
        detail: `Blocked unauthorized access to ${pathStr} for role ${role}.`,
      });
    }),
    (_req, res) => {
      const database = reactionChamberStore.resetToSeed();
      res.json({ database, overview: reactionChamberStore.getOverview() });
    }
  );

  app.post('/api/chem/reaction-chamber/adapters/search', rateLimitMiddleware('rc_adapters', 30, 60_000), chemJsonParser, async (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source : '';
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!['pubchem', 'chebi', 'rhea', 'ord', 'nist'].includes(source)) {
      res.status(400).json({ error: 'Unsupported external source adapter.' });
      return;
    }
    if (!query || query.length > 100) {
      res.status(400).json({ error: 'Query must be between 1 and 100 characters.' });
      return;
    }
    try {
      const result = await reactionChamberStore.searchExternalSource(
        source as 'pubchem' | 'chebi' | 'rhea' | 'ord' | 'nist',
        query
      );
      res.json({ result, overview: reactionChamberStore.getOverview() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Adapter search failed.' });
    }
  });

  const logUnauthorizedAuthoring = (pathStr: string, role: 'VIEWER' | 'EDITOR' | 'REVIEWER' | 'ADMIN') => {
    authoringStore.appendAudit({
      actor: role.toLowerCase(),
      role,
      action: 'unauthorized_access',
      reaction_id: null,
      version: null,
      outcome: 'denied',
      detail: `Blocked unauthorized access to ${pathStr} for role ${role}.`,
    });
  };

  app.post(
    '/api/chem/reaction-chamber/adapters/import',
    rateLimitMiddleware('rc_import', 20, 60_000),
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    chemJsonParser,
    async (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source : '';
    const payload = req.body?.payload as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Missing import payload.' });
      return;
    }
    try {
      if (source === 'pubchem') {
        const cid = Number(payload.cid);
        if (!Number.isInteger(cid) || cid <= 0) {
          res.status(400).json({ error: 'Valid positive PubChem CID required.' });
          return;
        }
        const out = await reactionChamberStore.importFromPubChemCid(cid);
        res.json({ ...out, database: reactionChamberStore.getDatabase() });
        return;
      }
      const clampStr = (v: unknown, maxLen: number, fallback = ''): string =>
        typeof v === 'string' ? v.trim().slice(0, maxLen) : fallback;
      if (source === 'chebi') {
        const chebiId = clampStr(payload.chebi_id, 40);
        const name = clampStr(payload.name, 140);
        if (!chebiId || !name) {
          res.status(400).json({ error: 'chebi_id and name are required.' });
          return;
        }
        const out = reactionChamberStore.importChebiEntity({
          chebi_id: chebiId,
          name,
          formula: clampStr(payload.formula, 80),
          charge: Number.isFinite(Number(payload.charge)) ? Math.max(-12, Math.min(12, Math.trunc(Number(payload.charge)))) : 0,
          smiles: typeof payload.smiles === 'string' ? payload.smiles.slice(0, 500) : null,
          inchi: typeof payload.inchi === 'string' ? payload.inchi.slice(0, 1000) : null,
          inchikey: typeof payload.inchikey === 'string' ? payload.inchikey.slice(0, 64) : null,
          url: clampStr(payload.url, 300, 'https://www.ebi.ac.uk/chebi/'),
        });
        res.json({ ...out, database: reactionChamberStore.getDatabase() });
        return;
      }
      if (source === 'nist') {
        const nistId = clampStr(payload.nist_id, 64);
        const name = clampStr(payload.name, 140);
        if (!nistId || !name) {
          res.status(400).json({ error: 'nist_id and name are required.' });
          return;
        }
        const out = reactionChamberStore.importNistProperty({
          nist_id: nistId,
          name,
          formula: clampStr(payload.formula, 80),
          property_name: clampStr(payload.property_name, 160),
          numerical_value:
            typeof payload.numerical_value === 'number' && Number.isFinite(payload.numerical_value)
              ? payload.numerical_value
              : null,
          unit: clampStr(payload.unit, 48),
          phase: (['s', 'l', 'g', 'aq', 'unknown'].includes(String(payload.phase))
            ? String(payload.phase)
            : 'unknown') as 's' | 'l' | 'g' | 'aq' | 'unknown',
          temperature_k:
            typeof payload.temperature_k === 'number' && Number.isFinite(payload.temperature_k)
              ? payload.temperature_k
              : null,
          pressure_kpa:
            typeof payload.pressure_kpa === 'number' && Number.isFinite(payload.pressure_kpa)
              ? payload.pressure_kpa
              : null,
          limitations: clampStr(payload.limitations, 400),
          url: clampStr(payload.url, 300, 'https://webbook.nist.gov/chemistry/'),
        });
        res.json({ ...out, database: reactionChamberStore.getDatabase() });
        return;
      }
      if (source === 'rhea') {
        const rheaId = clampStr(payload.rhea_id, 48);
        const equation = clampStr(payload.equation, 300);
        if (!rheaId || !equation) {
          res.status(400).json({ error: 'rhea_id and equation are required.' });
          return;
        }
        const out = reactionChamberStore.importRheaReaction({
          rhea_id: rheaId,
          equation,
          chebi_ids: Array.isArray(payload.chebi_ids)
            ? payload.chebi_ids.map((x) => clampStr(x, 40)).filter(Boolean).slice(0, 24)
            : [],
          ec_numbers: Array.isArray(payload.ec_numbers)
            ? payload.ec_numbers.map((x) => clampStr(x, 32)).filter(Boolean).slice(0, 16)
            : [],
          url: clampStr(payload.url, 300, 'https://www.rhea-db.org/'),
        });
        res.json({ ...out, database: reactionChamberStore.getDatabase() });
        return;
      }
      if (source === 'ord') {
        const rawJson = (payload.ord_json ?? payload) as Record<string, unknown>;
        if (!rawJson || typeof rawJson !== 'object' || Array.isArray(rawJson)) {
          res.status(400).json({ error: 'ORD payload must be a JSON object.' });
          return;
        }
        if (JSON.stringify(rawJson).length > 100_000) {
          res.status(400).json({ error: 'ORD payload exceeds 100 KB limit.' });
          return;
        }
        const datasetId = clampStr(payload.dataset_id, 80, 'ORD-INGEST');
        const out = reactionChamberStore.importOrdReactionPayload(rawJson, datasetId);
        res.json({ ...out, database: reactionChamberStore.getDatabase() });
        return;
      }
      res.status(400).json({ error: `Unsupported import source "${source}".` });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed.' });
    }
  });

  // ChemLab — Molecular Reaction Chamber (Part 03: Reaction Authoring, Validation, RBAC & Versioning)
  app.get('/api/chem/reaction-chamber/authoring/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const resolved = authoringAuth.resolveActor(req);
    res.json({
      role: resolved.role,
      actor: resolved.actor,
      authenticated: resolved.role !== 'VIEWER',
      roles: authoringAuth.getConfigurationStatus(),
    });
  });

  app.post('/api/chem/reaction-chamber/authoring/auth/setup', rateLimitMiddleware('authoring_setup', 10, 15 * 60_000), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const actorName = typeof req.body?.actor === 'string' && req.body.actor.trim()
      ? req.body.actor.trim().slice(0, 48)
      : `chem-${role.toLowerCase()}`;
    if (!['EDITOR', 'REVIEWER', 'ADMIN'].includes(role)) {
      res.status(400).json({ error: 'Role must be EDITOR, REVIEWER, or ADMIN.' });
      return;
    }
    const result = authoringAuth.setupInitialRolePasscode(
      role as 'EDITOR' | 'REVIEWER' | 'ADMIN',
      passcode
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const issued = authoringAuth.issueToken(role as 'EDITOR' | 'REVIEWER' | 'ADMIN', actorName);
    authoringStore.appendAudit({
      actor: actorName,
      role: role as 'EDITOR' | 'REVIEWER' | 'ADMIN',
      action: 'auth_setup',
      reaction_id: null,
      version: null,
      outcome: 'success',
      detail: `Configured initial ${role} credentials and started session.`,
    });
    res.json({ token: issued.token, expiresAt: issued.expiresAt, role, actor: actorName });
  });

  app.post('/api/chem/reaction-chamber/authoring/auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    if (!['EDITOR', 'REVIEWER', 'ADMIN'].includes(role)) {
      res.status(400).json({ error: 'Role must be EDITOR, REVIEWER, or ADMIN.' });
      return;
    }
    const typedRole = role as 'EDITOR' | 'REVIEWER' | 'ADMIN';
    const clientIp = `${req.ip || 'unknown'}:${typedRole}`;
    if (!authoringAuth.checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const actorName = typeof req.body?.actor === 'string' && req.body.actor.trim()
      ? req.body.actor.trim().slice(0, 48)
      : `chem-${typedRole.toLowerCase()}`;
    if (!authoringAuth.isRoleConfigured(typedRole)) {
      res.status(409).json({ error: `${typedRole} credentials not configured yet. Complete initial setup first.` });
      return;
    }
    if (!authoringAuth.verifyRolePasscode(typedRole, passcode)) {
      authoringStore.appendAudit({
        actor: actorName,
        role: typedRole,
        action: 'auth_login',
        reaction_id: null,
        version: null,
        outcome: 'denied',
        detail: `Rejected invalid passcode for ${typedRole}.`,
      });
      res.status(401).json({ error: `Invalid ${typedRole} passcode.` });
      return;
    }
    authoringAuth.resetRateLimit(clientIp);
    const issued = authoringAuth.issueToken(typedRole, actorName);
    authoringStore.appendAudit({
      actor: actorName,
      role: typedRole,
      action: 'auth_login',
      reaction_id: null,
      version: null,
      outcome: 'success',
      detail: `Issued ${typedRole} authoring session.`,
    });
    res.json({ token: issued.token, expiresAt: issued.expiresAt, role: typedRole, actor: actorName });
  });

  app.post('/api/chem/reaction-chamber/authoring/auth/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const resolved = authoringAuth.resolveActor(req);
    authoringAuth.revokeToken(authoringAuth.extractBearer(req));
    if (resolved.role !== 'VIEWER') {
      authoringStore.appendAudit({
        actor: resolved.actor,
        role: resolved.role,
        action: 'auth_logout',
        reaction_id: null,
        version: null,
        outcome: 'success',
        detail: `Ended ${resolved.role} session.`,
      });
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/chem/reaction-chamber/authoring/auth/manage-role',
    authoringAuth.requireRole(['ADMIN']),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const role = typeof req.body?.role === 'string' ? req.body.role : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      if (!['EDITOR', 'REVIEWER', 'ADMIN'].includes(role)) {
        res.status(400).json({ error: 'Role must be EDITOR, REVIEWER, or ADMIN.' });
        return;
      }
      const out = authoringAuth.setRolePasscodeAsAdmin(
        role as 'EDITOR' | 'REVIEWER' | 'ADMIN',
        passcode
      );
      if (!out.ok) {
        res.status(400).json({ error: out.error });
        return;
      }
      res.json({ ok: true, roles: authoringAuth.getConfigurationStatus() });
    }
  );

  // Published packages endpoint for Part 02 learner viewport (never exposes unpublished drafts)
  app.get('/api/chem/reaction-chamber/authoring/published', (_req, res) => {
    res.json({
      publishedMap: authoringStore.getPublishedPackagesMap(),
      publishedIds: authoringStore.getPublishedReactionIds(),
    });
  });

  // Authoring state scoped strictly to caller's verified server role
  app.get('/api/chem/reaction-chamber/authoring/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const resolved = authoringAuth.resolveActor(req);
    res.json({
      role: resolved.role,
      actor: resolved.actor,
      ...authoringStore.getFullStateForRole(resolved.role),
    });
  });

  // (logUnauthorizedAuthoring defined above to protect both adapter import and authoring mutations)

  app.post(
    '/api/chem/reaction-chamber/authoring/packages',
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const reactionName = typeof req.body?.reaction_name === 'string' ? req.body.reaction_name.trim() : '';
      const reactionCode = typeof req.body?.reaction_code === 'string' ? req.body.reaction_code.trim() : '';
      if (!reactionName || reactionName.length > 140) {
        res.status(400).json({ error: 'reaction_name (1–140 chars) is required.' });
        return;
      }
      const pkg = authoringStore.createDraft({
        reaction_name: reactionName,
        reaction_code: reactionCode,
        actor: resolved.actor,
        role: resolved.role,
      });
      res.status(201).json({ package: pkg });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/import-p1',
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const p1ReactionId = typeof req.body?.p1_reaction_id === 'string' ? req.body.p1_reaction_id : '';
      const asNewCopy = Boolean(req.body?.as_new_copy);
      const out = authoringStore.importFromP1Reaction({
        p1ReactionId,
        asNewCopy,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok || !out.pkg) {
        res.status(404).json({ error: out.error });
        return;
      }
      res.status(201).json({ package: out.pkg });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/clone',
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.clonePackageToDraft({
        authoringId: req.params.authoringId,
        asNewReaction: Boolean(req.body?.as_new_reaction),
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok || !out.pkg) {
        res.status(404).json({ error: out.error });
        return;
      }
      res.status(201).json({ package: out.pkg });
    }
  );

  app.put(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId',
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const patch = req.body?.package;
      if (!patch || typeof patch !== 'object') {
        res.status(400).json({ error: 'Missing package object payload.' });
        return;
      }
      const out = authoringStore.updateDraft({
        authoringId: req.params.authoringId,
        patch,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok || !out.pkg) {
        res.status(400).json({ error: out.error });
        return;
      }
      res.json({ package: out.pkg });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/validate',
    authoringAuth.requireRole(['EDITOR', 'REVIEWER', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.runValidation({
        authoringId: req.params.authoringId,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok || !out.pkg) {
        res.status(404).json({ error: out.error });
        return;
      }
      res.json({ package: out.pkg, report: out.report });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/submit',
    authoringAuth.requireRole(['EDITOR', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.submitForReview({
        authoringId: req.params.authoringId,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok) {
        res.status(400).json({ error: out.error, package: out.pkg });
        return;
      }
      res.json({ package: out.pkg });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/review',
    authoringAuth.requireRole(['REVIEWER', 'ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
      if (!decision) {
        res.status(400).json({ error: 'decision must be "approve" or "reject".' });
        return;
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
      const out = authoringStore.reviewRecord({
        authoringId: req.params.authoringId,
        decision,
        notes,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok) {
        res.status(400).json({ error: out.error, package: out.pkg });
        return;
      }
      res.json({ package: out.pkg });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/publish',
    authoringAuth.requireRole(['ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.publishRecord({
        authoringId: req.params.authoringId,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok) {
        res.status(400).json({ error: out.error, package: out.pkg });
        return;
      }
      res.json({
        package: out.pkg,
        database: reactionChamberStore.getDatabase(),
        publishedMap: authoringStore.getPublishedPackagesMap(),
      });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/packages/:authoringId/archive',
    authoringAuth.requireRole(['ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.archiveRecord({
        authoringId: req.params.authoringId,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok) {
        res.status(404).json({ error: out.error });
        return;
      }
      res.json({
        package: out.pkg,
        publishedMap: authoringStore.getPublishedPackagesMap(),
      });
    }
  );

  app.post(
    '/api/chem/reaction-chamber/authoring/snapshots/:snapshotId/restore',
    authoringAuth.requireRole(['ADMIN'], logUnauthorizedAuthoring),
    (req, res) => {
      const resolved = authoringAuth.resolveActor(req);
      const out = authoringStore.restoreSnapshotAsDraft({
        snapshotId: req.params.snapshotId,
        actor: resolved.actor,
        role: resolved.role,
      });
      if (!out.ok) {
        res.status(404).json({ error: out.error });
        return;
      }
      res.status(201).json({ package: out.pkg });
    }
  );

  // ChemLab P1 – Interaction Studio Scientific Foundation & Library API
  app.get('/api/chem/interaction-studio/overview', (_req, res) => {
    res.json(interactionStudioStore.getOverviewSummary());
  });

  app.get('/api/chem/interaction-studio/categories', (req, res) => {
    const domainParam = typeof req.query.domain === 'string' ? req.query.domain.toUpperCase() : '';
    const domain = domainParam === 'PHYSICAL' || domainParam === 'CHEMICAL' ? domainParam : undefined;
    res.json({
      categories: interactionStudioStore.getCategories(domain),
    });
  });

  app.post(
    '/api/chem/interaction-studio/categories',
    authoringAuth.requireRole(['EDITOR', 'ADMIN']),
    (req, res) => {
      const body = req.body;
      if (!body || typeof body.id !== 'string' || typeof body.name !== 'string') {
        res.status(400).json({ error: 'Valid InteractionCategory payload with id and name is required.' });
        return;
      }
      const out = interactionStudioStore.registerCustomCategory(body);
      if (!out.ok) {
        res.status(409).json({ error: out.error });
        return;
      }
      res.status(201).json({ category: out.category });
    }
  );

  app.get('/api/chem/interaction-studio/experiments', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const domain = typeof req.query.domain === 'string' ? (req.query.domain as any) : 'ALL';
    const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
    const educationLevel = typeof req.query.educationLevel === 'string' ? (req.query.educationLevel as any) : 'ALL';
    const mechanism = typeof req.query.mechanism === 'string' ? req.query.mechanism : undefined;
    const modelType = typeof req.query.modelType === 'string' ? (req.query.modelType as any) : 'ALL';
    const validationStatus =
      typeof req.query.validationStatus === 'string' ? (req.query.validationStatus as any) : 'ALL';
    const accuracyLevel =
      typeof req.query.accuracyLevel === 'string' ? (req.query.accuracyLevel as any) : 'ALL';
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const pageSize = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : 24;

    res.json(
      interactionStudioStore.queryExperiments({
        q,
        domain,
        category,
        educationLevel,
        mechanism,
        modelType,
        validationStatus,
        accuracyLevel,
        page,
        pageSize,
      })
    );
  });

  app.get('/api/chem/interaction-studio/experiments/:id', (req, res) => {
    const hydrated = interactionStudioStore.getHydratedExperimentByIdOrSlug(req.params.id);
    if (!hydrated) {
      res.status(404).json({ error: `Experiment "${req.params.id}" not found.` });
      return;
    }
    res.json({ experiment: hydrated });
  });

  app.get('/api/chem/interaction-studio/equations', (req, res) => {
    const group = typeof req.query.group === 'string' ? req.query.group : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const items = SCIENTIFIC_EQUATIONS_REGISTRY.filter((eq) => {
      if (group && group !== 'ALL' && eq.group !== group) return false;
      if (!q) return true;
      return (
        eq.name.toLowerCase().includes(q) ||
        eq.subtopic.toLowerCase().includes(q) ||
        eq.description.toLowerCase().includes(q) ||
        eq.formattedExpression.toLowerCase().includes(q)
      );
    });
    res.json({ equations: items });
  });

  app.get('/api/chem/interaction-studio/constants', (_req, res) => {
    res.json({ constants: SCIENTIFIC_CONSTANTS_REGISTRY });
  });

  app.get('/api/chem/interaction-studio/entities', (_req, res) => {
    res.json(interactionStudioStore.getEntitiesSummary());
  });

  app.get('/api/chem/interaction-studio/references', (_req, res) => {
    res.json({
      references: getReferenceIntegrationStatuses(),
    });
  });

  app.get(
    '/api/chem/interaction-studio/references/lookup',
    rateLimitMiddleware('interaction_ref_lookup', 30, 60_000),
    async (req, res) => {
      const source = (typeof req.query.source === 'string' ? req.query.source : 'iupac') as ReferenceSourceType;
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const result = await lookupExternalScientificReference(source, q);
      res.status(result.integrationStatus === 'UNAVAILABLE_IN_RUNTIME' ? 501 : 200).json(result);
    }
  );

  app.post('/api/chem/interaction-studio/validate', rateLimitMiddleware('interaction_validate', 20, 60_000), (req, res) => {
    const experimentId = typeof req.body?.experimentId === 'string' ? req.body.experimentId : undefined;
    const out = interactionStudioStore.runValidation(experimentId);
    res.json(out);
  });

  // Biology Lab – Protein Lab Adapters (RCSB PDB, AlphaFold DB, UniProt)
  app.get('/api/bio/protein/search', rateLimitMiddleware('bio_proxy', 45, 60_000), async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const items = await searchProteinsExternal(q);
      res.json({ items });
    } catch (err) {
      res.status(400).json({ items: [], error: err instanceof Error ? err.message : 'Protein search failed.' });
    }
  });

  app.get('/api/bio/protein/rcsb/:pdbId', rateLimitMiddleware('bio_proxy', 45, 60_000), async (req, res) => {
    try {
      const payload = await fetchRcsbProtein(req.params.pdbId);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load RCSB PDB structure.' });
    }
  });

  app.get('/api/bio/protein/alphafold/:acc', rateLimitMiddleware('bio_proxy', 45, 60_000), async (req, res) => {
    try {
      const payload = await fetchAlphaFoldProtein(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load AlphaFold prediction.' });
    }
  });

  app.get('/api/bio/protein/uniprot/:acc', rateLimitMiddleware('bio_proxy', 45, 60_000), async (req, res) => {
    try {
      const payload = await fetchUniProtEntry(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load UniProt entry.' });
    }
  });

  app.get('/api/bio/protein/interpro/:acc', rateLimitMiddleware('bio_proxy', 45, 60_000), async (req, res) => {
    try {
      const payload = await fetchInterProEntries(req.params.acc);
      res.json(payload);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to load InterPro entries.' });
    }
  });

  // =========================================================================
  // OAuth 2.1 Authorization Server + MCP Streamable HTTP Endpoint for ChatGPT
  // =========================================================================
  const mcpCors = (req: express.Request, res: express.Response, methods: string) => {
    const origin = req.headers.origin;
    if (origin && isAllowedMcpOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', methods);
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version'
      );
      res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Session-Id');
    }
  };

  const setCsrfCookie = (req: express.Request, res: express.Response, nonce: string) => {
    const xfProto = req.headers['x-forwarded-proto'];
    const isHttps = req.secure || (typeof xfProto === 'string' && xfProto.split(',')[0].trim() === 'https');
    const cookieParts = [
      `mcp_oauth_csrf=${encodeURIComponent(nonce)}`,
      'HttpOnly',
      'Path=/oauth/authorize',
      'Max-Age=900',
      ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
    ];
    res.setHeader('Set-Cookie', cookieParts.join('; '));
  };

  const clearCsrfCookie = (req: express.Request, res: express.Response) => {
    const xfProto = req.headers['x-forwarded-proto'];
    const isHttps = req.secure || (typeof xfProto === 'string' && xfProto.split(',')[0].trim() === 'https');
    const cookieParts = [
      'mcp_oauth_csrf=',
      'HttpOnly',
      'Path=/oauth/authorize',
      'Max-Age=0',
      ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
    ];
    res.setHeader('Set-Cookie', cookieParts.join('; '));
  };

  const setNoStore = (res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
  };

  const extractClientCreds = (
    req: express.Request,
    body: Record<string, unknown>
  ): { clientId?: string; clientSecret?: string } => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Basic ')) {
      try {
        const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
        const idx = decoded.indexOf(':');
        if (idx > 0) {
          return {
            clientId: decodeURIComponent(decoded.slice(0, idx)),
            clientSecret: decodeURIComponent(decoded.slice(idx + 1)),
          };
        }
      } catch {
        // fall through to body params
      }
    }
    return {
      clientId: typeof body['client_id'] === 'string' ? body['client_id'].trim() : undefined,
      clientSecret: typeof body['client_secret'] === 'string' ? body['client_secret'] : undefined,
    };
  };

  // RFC 9728 Protected Resource Metadata
  const sendProtectedResource = (req: express.Request, res: express.Response) => {
    mcpCors(req, res, 'GET, OPTIONS');
    setNoStore(res);
    res.json(mcpOAuth.getProtectedResourceMetadata());
  };
  app.get('/.well-known/oauth-protected-resource', sendProtectedResource);
  app.get('/.well-known/oauth-protected-resource/mcp', sendProtectedResource);
  app.options('/.well-known/oauth-protected-resource', (req, res) => {
    mcpCors(req, res, 'GET, OPTIONS');
    res.status(204).end();
  });

  // RFC 8414 Authorization Server Metadata (+ OIDC discovery alias)
  const sendAuthServerMeta = (req: express.Request, res: express.Response) => {
    mcpCors(req, res, 'GET, OPTIONS');
    setNoStore(res);
    res.json(mcpOAuth.getAuthorizationServerMetadata());
  };
  app.get('/.well-known/oauth-authorization-server', sendAuthServerMeta);
  app.get('/.well-known/openid-configuration', sendAuthServerMeta);
  app.options('/.well-known/oauth-authorization-server', (req, res) => {
    mcpCors(req, res, 'GET, OPTIONS');
    res.status(204).end();
  });

  // RFC 7591 Dynamic Client Registration
  app.options('/oauth/register', (req, res) => {
    mcpCors(req, res, 'POST, OPTIONS');
    res.status(204).end();
  });
  app.post('/oauth/register', rateLimitMiddleware('mcp_dcr', 20, 60_000), (req, res) => {
    mcpCors(req, res, 'POST, OPTIONS');
    setNoStore(res);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = mcpOAuth.registerClient(body);
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        error_description: result.error_description,
      });
      return;
    }
    res.status(result.status).json(result.data);
  });

  // OAuth 2.1 Authorization Endpoint (PKCE S256 mandatory + CSRF double-submit)
  const setOAuthConsentSecurityHeaders = (res: express.Response) => {
    setNoStore(res);
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
    );
  };

  app.get('/oauth/authorize', (req, res) => {
    setOAuthConsentSecurityHeaders(res);
    const q = req.query;
    const responseType = typeof q['response_type'] === 'string' ? q['response_type'] : '';
    const clientId = typeof q['client_id'] === 'string' ? q['client_id'].trim() : '';
    const redirectUri = typeof q['redirect_uri'] === 'string' ? q['redirect_uri'].trim() : '';
    const rawState = typeof q['state'] === 'string' ? q['state'] : '';
    const state = rawState.length <= 512 && !/[\u0000-\u001F\u007F]/.test(rawState) ? rawState : '';
    const codeChallenge = typeof q['code_challenge'] === 'string' ? q['code_challenge'].trim() : '';
    const codeChallengeMethod =
      typeof q['code_challenge_method'] === 'string' ? q['code_challenge_method'].trim() : '';
    const resource = typeof q['resource'] === 'string' ? q['resource'].trim() : getMcpResourceUrl();
    const scopeParam = typeof q['scope'] === 'string' ? q['scope'] : undefined;

    const client = mcpOAuth.getClient(clientId);
    if (!client) {
      res.status(400).send('Invalid client_id. Register via /oauth/register first.');
      return;
    }
    if (!redirectUri || !client.redirect_uris.includes(redirectUri)) {
      res.status(400).send('Invalid or unregistered redirect_uri.');
      return;
    }
    if (responseType !== 'code') {
      const target = new URL(redirectUri);
      target.searchParams.set('error', 'unsupported_response_type');
      if (state) target.searchParams.set('state', state);
      res.redirect(302, target.toString());
      return;
    }
    if (!codeChallenge || codeChallenge.length < 43 || codeChallenge.length > 128 || codeChallengeMethod !== 'S256') {
      const target = new URL(redirectUri);
      target.searchParams.set('error', 'invalid_request');
      target.searchParams.set('error_description', 'PKCE S256 code_challenge is required.');
      if (state) target.searchParams.set('state', state);
      res.redirect(302, target.toString());
      return;
    }

    const { token: csrfToken, nonce } = mcpOAuth.createCsrfToken();
    setCsrfCookie(req, res, nonce);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(
      mcpOAuth.renderConsentHtml({
        clientName: client.client_name,
        clientId: client.client_id,
        redirectUri,
        state,
        codeChallenge,
        codeChallengeMethod,
        resource,
        requestedScopes: normalizeScopes(scopeParam, true),
        csrfToken,
        needsInitialSetup: !mcpOAuth.isOwnerConfigured(),
      })
    );
  });

  app.post(
    '/oauth/authorize',
    express.urlencoded({ extended: false, limit: '32kb' }),
    rateLimitMiddleware('mcp_authorize', 30, 15 * 60_000),
    (req, res) => {
      setOAuthConsentSecurityHeaders(res);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const csrfToken = typeof body['csrf_token'] === 'string' ? body['csrf_token'] : undefined;
      const cookies = parseCookies(req.headers.cookie);
      const cookieNonce = cookies['mcp_oauth_csrf'];

      const clientId = typeof body['client_id'] === 'string' ? body['client_id'].trim() : '';
      const redirectUri = typeof body['redirect_uri'] === 'string' ? body['redirect_uri'].trim() : '';
      const rawState = typeof body['state'] === 'string' ? body['state'] : '';
      const state = rawState.length <= 512 && !/[\u0000-\u001F\u007F]/.test(rawState) ? rawState : '';
      const codeChallenge = typeof body['code_challenge'] === 'string' ? body['code_challenge'].trim() : '';
      const codeChallengeMethod =
        typeof body['code_challenge_method'] === 'string' ? body['code_challenge_method'].trim() : '';
      const resource = typeof body['resource'] === 'string' ? body['resource'].trim() : getMcpResourceUrl();
      const decision = typeof body['decision'] === 'string' ? body['decision'] : 'deny';
      const passcode = typeof body['passcode'] === 'string' ? body['passcode'] : '';

      const rawScopes = body['scopes'];
      const scopeJoined = Array.isArray(rawScopes)
        ? rawScopes.filter((s): s is string => typeof s === 'string').join(' ')
        : typeof rawScopes === 'string'
          ? rawScopes
          : '';
      const selectedScopes = normalizeScopes(scopeJoined, false);

      const client = mcpOAuth.getClient(clientId);
      if (!client || !redirectUri || !client.redirect_uris.includes(redirectUri)) {
        clearCsrfCookie(req, res);
        res.status(400).send('Invalid OAuth client or redirect_uri.');
        return;
      }

      if (!mcpOAuth.consumeCsrfToken(csrfToken, cookieNonce)) {
        const fresh = mcpOAuth.createCsrfToken();
        setCsrfCookie(req, res, fresh.nonce);
        res.status(403).setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(
          mcpOAuth.renderConsentHtml({
            clientName: client.client_name,
            clientId: client.client_id,
            redirectUri,
            state,
            codeChallenge,
            codeChallengeMethod,
            resource,
            requestedScopes: selectedScopes,
            csrfToken: fresh.token,
            needsInitialSetup: !mcpOAuth.isOwnerConfigured(),
            errorMessage: 'Phiên biểu mẫu đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.',
          })
        );
        return;
      }

      if (decision !== 'approve') {
        clearCsrfCookie(req, res);
        mcpOAuth.appendAudit({
          actor: mcpOAuth.getOwnerLabel(),
          clientId: client.client_id,
          action: 'oauth_consent_denied',
          target: 'oauth/authorize',
          outcome: 'denied',
          detail: `User denied authorization request from ${client.client_name}.`,
        });
        const target = new URL(redirectUri);
        target.searchParams.set('error', 'access_denied');
        if (state) target.searchParams.set('state', state);
        target.searchParams.set('iss', getAppBaseUrl());
        res.redirect(302, target.toString());
        return;
      }

      if (!codeChallenge || codeChallengeMethod !== 'S256') {
        clearCsrfCookie(req, res);
        res.status(400).send('PKCE S256 is required.');
        return;
      }

      const failReRender = (statusCode: number, msg: string) => {
        const fresh = mcpOAuth.createCsrfToken();
        setCsrfCookie(req, res, fresh.nonce);
        res.status(statusCode).setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(
          mcpOAuth.renderConsentHtml({
            clientName: client.client_name,
            clientId: client.client_id,
            redirectUri,
            state,
            codeChallenge,
            codeChallengeMethod,
            resource,
            requestedScopes: selectedScopes,
            csrfToken: fresh.token,
            needsInitialSetup: !mcpOAuth.isOwnerConfigured(),
            errorMessage: msg,
          })
        );
      };

      const ip = req.ip || 'unknown';
      if (!mcpOAuth.checkRateLimit(`oauth_login:${ip}`, 10, 15 * 60_000)) {
        failReRender(429, 'Thử sai quá nhiều lần. Vui lòng đợi 15 phút.');
        return;
      }

      if (!mcpOAuth.isOwnerConfigured()) {
        const setup = mcpOAuth.setupInitialOwner(passcode);
        if (!setup.ok) {
          failReRender(400, setup.error || 'Không thể thiết lập mật khẩu.');
          return;
        }
      } else if (!mcpOAuth.verifyOwnerPasscode(passcode)) {
        mcpOAuth.appendAudit({
          actor: 'anonymous',
          clientId: client.client_id,
          action: 'oauth_consent_failed_auth',
          target: 'oauth/authorize',
          outcome: 'denied',
          detail: 'Incorrect MCP owner passcode during authorization.',
        });
        failReRender(401, 'Mật khẩu chủ sở hữu MCP không đúng.');
        return;
      }

      mcpOAuth.resetRateLimit(`oauth_login:${ip}`);
      clearCsrfCookie(req, res);

      const code = mcpOAuth.issueAuthorizationCode({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        scope: selectedScopes,
        resource,
      });

      const target = new URL(redirectUri);
      target.searchParams.set('code', code);
      if (state) target.searchParams.set('state', state);
      target.searchParams.set('iss', getAppBaseUrl());
      res.redirect(302, target.toString());
    }
  );

  // OAuth 2.1 Token Endpoint (authorization_code w/ mandatory PKCE S256 + refresh_token rotation)
  app.options('/oauth/token', (req, res) => {
    mcpCors(req, res, 'POST, OPTIONS');
    res.status(204).end();
  });
  app.post(
    '/oauth/token',
    express.urlencoded({ extended: false, limit: '32kb' }),
    rateLimitMiddleware('mcp_token', 60, 60_000),
    (req, res) => {
      mcpCors(req, res, 'POST, OPTIONS');
      setNoStore(res);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const grantType = typeof body['grant_type'] === 'string' ? body['grant_type'] : '';
      const { clientId, clientSecret } = extractClientCreds(req, body);

      const client = mcpOAuth.getClient(clientId);
      if (!client || !mcpOAuth.verifyClientCredentials(client, clientSecret)) {
        res.status(401).json({ error: 'invalid_client', error_description: 'Client authentication failed.' });
        return;
      }

      if (grantType === 'authorization_code') {
        const code = typeof body['code'] === 'string' ? body['code'].trim() : '';
        const redirectUri = typeof body['redirect_uri'] === 'string' ? body['redirect_uri'].trim() : '';
        const codeVerifier = typeof body['code_verifier'] === 'string' ? body['code_verifier'].trim() : '';
        const exchanged = mcpOAuth.exchangeAuthorizationCode({
          code,
          client,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        });
        if (!exchanged.ok || !exchanged.tokens) {
          res.status(400).json({ error: exchanged.error, error_description: exchanged.error_description });
          return;
        }
        res.status(200).json(exchanged.tokens);
        return;
      }

      if (grantType === 'refresh_token') {
        const refreshToken = typeof body['refresh_token'] === 'string' ? body['refresh_token'].trim() : '';
        const exchanged = mcpOAuth.exchangeRefreshToken({ refresh_token: refreshToken, client });
        if (!exchanged.ok || !exchanged.tokens) {
          res.status(400).json({ error: exchanged.error, error_description: exchanged.error_description });
          return;
        }
        res.status(200).json(exchanged.tokens);
        return;
      }

      res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Supported grant types: authorization_code, refresh_token.',
      });
    }
  );

  // RFC 7009 Token Revocation Endpoint
  app.options('/oauth/revoke', (req, res) => {
    mcpCors(req, res, 'POST, OPTIONS');
    res.status(204).end();
  });
  app.post(
    '/oauth/revoke',
    express.urlencoded({ extended: false, limit: '16kb' }),
    rateLimitMiddleware('mcp_revoke', 30, 60_000),
    (req, res) => {
      mcpCors(req, res, 'POST, OPTIONS');
      setNoStore(res);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const token = typeof body['token'] === 'string' ? body['token'].trim() : undefined;
      mcpOAuth.revokeToken(token);
      res.status(200).json({ revoked: true });
    }
  );

  // MCP Streamable HTTP Endpoint (JSON-RPC 2.0)
  const setWwwAuthChallenge = (res: express.Response) => {
    res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="mcp", resource_metadata="${getAppBaseUrl()}/.well-known/oauth-protected-resource", scope="mcp:read mcp:ui mcp:simulate mcp:experiment"`
    );
  };

  app.options('/mcp', (req, res) => {
    mcpCors(req, res, 'POST, GET, DELETE, OPTIONS');
    res.status(204).end();
  });

  app.get('/mcp', (req, res) => {
    mcpCors(req, res, 'POST, GET, DELETE, OPTIONS');
    res.setHeader('Allow', 'POST, DELETE, OPTIONS');
    res.status(405).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32000, message: 'Use HTTP POST for MCP JSON-RPC requests.' },
    });
  });

  app.delete('/mcp', (req, res) => {
    mcpCors(req, res, 'POST, GET, DELETE, OPTIONS');
    const token = mcpOAuth.extractBearer(req);
    if (!mcpOAuth.verifyAccessToken(token)) {
      setWwwAuthChallenge(res);
      res.status(401).json({ error: 'invalid_token' });
      return;
    }
    res.status(204).end();
  });

  app.post('/mcp', rateLimitMiddleware('mcp_rpc', 120, 60_000), async (req, res) => {
    mcpCors(req, res, 'POST, GET, DELETE, OPTIONS');
    setNoStore(res);
    const token = mcpOAuth.extractBearer(req);
    const claims = mcpOAuth.verifyAccessToken(token);
    if (!claims) {
      setWwwAuthChallenge(res);
      res.status(401).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32001, message: 'Unauthorized. Valid OAuth 2.1 Bearer token required.' },
      });
      return;
    }

    const body = req.body;
    if (Array.isArray(body)) {
      const results = [];
      for (const item of body.slice(0, 12)) {
        if (item && typeof item === 'object') {
          const r = await mcpServer.handleJsonRpc(
            item as Record<string, unknown>,
            claims.scopes,
            claims.sub,
            claims.client_id
          );
          if (r.body) results.push(r.body);
        }
      }
      if (results.length === 0) {
        res.status(202).end();
        return;
      }
      res.status(200).json(results);
      return;
    }

    if (!body || typeof body !== 'object') {
      res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Invalid JSON payload.' },
      });
      return;
    }

    const out = await mcpServer.handleJsonRpc(
      body as Record<string, unknown>,
      claims.scopes,
      claims.sub,
      claims.client_id
    );
    if (out.body === null) {
      res.status(out.status).end();
      return;
    }
    res.status(out.status).json(out.body);
  });

  // MCP Owner Management & Live UI Bridge API (/api/mcp/*)
  const requireMcpOwner = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    setNoStore(res);
    const claims = mcpOAuth.verifyOwnerSessionToken(mcpOAuth.extractBearer(req));
    if (!claims) {
      res.status(401).json({ error: 'MCP owner authentication required.' });
      return;
    }
    (req as express.Request & { mcpOwner?: string }).mcpOwner = claims.sub;
    next();
  };

  app.get('/api/mcp/auth/status', (req, res) => {
    setNoStore(res);
    const claims = mcpOAuth.verifyOwnerSessionToken(mcpOAuth.extractBearer(req));
    res.json({
      configured: mcpOAuth.isOwnerConfigured(),
      envManaged: mcpOAuth.isEnvManaged(),
      authenticated: Boolean(claims),
      actor: claims?.sub ?? null,
      appUrl: getAppBaseUrl(),
      mcpUrl: getMcpResourceUrl(),
    });
  });

  app.post('/api/mcp/auth/setup', rateLimitMiddleware('mcp_owner_setup', 10, 15 * 60_000), (req, res) => {
    setNoStore(res);
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const label = typeof req.body?.label === 'string' ? req.body.label : 'mcp-owner';
    const setup = mcpOAuth.setupInitialOwner(passcode, label);
    if (!setup.ok) {
      res.status(400).json({ error: setup.error });
      return;
    }
    const session = mcpOAuth.issueOwnerSessionToken(mcpOAuth.getOwnerLabel());
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      actor: mcpOAuth.getOwnerLabel(),
    });
  });

  app.post('/api/mcp/auth/login', rateLimitMiddleware('mcp_owner_login', 12, 15 * 60_000), (req, res) => {
    setNoStore(res);
    const ip = req.ip || 'unknown';
    if (!mcpOAuth.checkRateLimit(`mcp_admin_login:${ip}`, 10, 15 * 60_000)) {
      res.status(429).json({ error: 'Quá nhiều lần đăng nhập sai. Vui lòng đợi 15 phút.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!mcpOAuth.verifyOwnerPasscode(passcode)) {
      res.status(401).json({ error: 'Mật khẩu không đúng.' });
      return;
    }
    mcpOAuth.resetRateLimit(`mcp_admin_login:${ip}`);
    const session = mcpOAuth.issueOwnerSessionToken(mcpOAuth.getOwnerLabel());
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      actor: mcpOAuth.getOwnerLabel(),
    });
  });

  app.post('/api/mcp/auth/logout', (req, res) => {
    setNoStore(res);
    mcpOAuth.revokeToken(mcpOAuth.extractBearer(req));
    res.json({ ok: true });
  });

  app.get('/api/mcp/admin/overview', requireMcpOwner, (_req, res) => {
    res.json({
      appUrl: getAppBaseUrl(),
      mcpUrl: getMcpResourceUrl(),
      discovery: {
        protectedResource: `${getAppBaseUrl()}/.well-known/oauth-protected-resource`,
        authServer: `${getAppBaseUrl()}/.well-known/oauth-authorization-server`,
        authorize: `${getAppBaseUrl()}/oauth/authorize`,
        token: `${getAppBaseUrl()}/oauth/token`,
        register: `${getAppBaseUrl()}/oauth/register`,
        revoke: `${getAppBaseUrl()}/oauth/revoke`,
      },
      scopes: MCP_SCOPES.map((id) => ({ id, description: SCOPE_DESCRIPTIONS[id] })),
      clients: mcpOAuth.listClientsSummary(),
      latestSnapshot: mcpUiBridge.getLatestSnapshot(),
      auditLogs: mcpOAuth.getAuditLogs(50),
    });
  });

  app.delete('/api/mcp/admin/clients/:clientId', requireMcpOwner, (req, res) => {
    const clientId = String(req.params.clientId || '').trim();
    const ok = mcpOAuth.revokeClient(clientId);
    if (!ok) {
      res.status(404).json({ error: 'OAuth client not found.' });
      return;
    }
    res.json({ ok: true, clientId });
  });

  app.post('/api/mcp/admin/test-tool', requireMcpOwner, async (req, res) => {
    const toolName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const args = (req.body?.arguments && typeof req.body.arguments === 'object')
      ? (req.body.arguments as Record<string, unknown>)
      : {};
    const actor = (req as express.Request & { mcpOwner?: string }).mcpOwner || 'mcp-owner';
    const result = await mcpServer.executeTool(toolName, args, [...MCP_SCOPES], actor, 'owner-console');
    res.json(result);
  });

  app.post('/api/mcp/ui-bridge/snapshot', requireMcpOwner, rateLimitMiddleware('mcp_ui_snap', 90, 60_000), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const saved = mcpUiBridge.saveSnapshot(body);
    res.json({ ok: true, updatedAt: saved.updatedAt });
  });

  app.get('/api/mcp/ui-bridge/commands', requireMcpOwner, rateLimitMiddleware('mcp_ui_cmd', 120, 60_000), (_req, res) => {
    const commands = mcpUiBridge.drainCommands();
    res.json({ commands });
  });

  // Return clean 404 JSON on unknown /api/* routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Periodic scheduled regression verification loop
  // Global JSON error handler (prevents raw HTML stack traces on malformed JSON or oversized payloads)
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const e = err as { type?: string; status?: number; statusCode?: number; message?: string };
    if (e?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      res.status(413).json({ error: 'Request payload exceeds allowed size limit.' });
      return;
    }
    const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : typeof e?.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600 ? e.statusCode : 500;
    if (status >= 500) {
      console.error('[api-error]', req.method, req.path, e?.message || 'Internal error');
    }
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : (e?.message || 'Request error') });
  });

  return {
    app,
    store,
    pipeline,
    auth,
    authoringAuth,
    mcpOAuth,
    flushPendingTelemetry: () => store.flushPendingTelemetry(),
  };
}
