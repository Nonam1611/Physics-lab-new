import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import path from 'path';
import { applyTelemetryAggregate } from '../src/alpha/modules/a5Telemetry.ts';
import type { AlphaStoreBackend } from '../src/alpha/pipeline.ts';
import type {
  AlphaAuditEntry,
  AlphaModelRecord,
  AlphaPipelineConfig,
  AlphaTelemetryAggregate,
  AlphaTelemetryEventInput,
  AlphaVerificationRun,
} from '../src/alpha/types.ts';

interface PersistedAlphaDb {
  version: number;
  pipelineConfig: AlphaPipelineConfig;
  records: Record<string, AlphaModelRecord>;
  runsByModel: Record<string, AlphaVerificationRun[]>;
  telemetryByModel: Record<string, AlphaTelemetryAggregate>;
  auditLogs: AlphaAuditEntry[];
  lastScheduledRunAt?: string;
}

const DEFAULT_PIPELINE_CONFIG: AlphaPipelineConfig = {
  concurrency: 4,
  timeoutMs: 8000,
  defaultRepeatRuns: 5,
  maxHistoryPerModel: 15,
  scheduledIntervalMinutes: 360,
  scheduledEnabled: false,
  telemetryRetentionDays: 30,
  telemetryMaxModels: 200,
};

export class JsonAlphaStore implements AlphaStoreBackend {
  private filePath: string;
  private db: PersistedAlphaDb;
  private telemetrySaveTimer: ReturnType<typeof setTimeout> | null = null;
  private telemetryDirty = false;

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'alpha-db.json');
    this.db = this.load();
  }

  private load(): PersistedAlphaDb {
    if (!existsSync(this.filePath)) {
      return {
        version: 1,
        pipelineConfig: { ...DEFAULT_PIPELINE_CONFIG },
        records: {},
        runsByModel: {},
        telemetryByModel: {},
        auditLogs: [],
      };
    }
    try {
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<PersistedAlphaDb>;
      return {
        version: 1,
        pipelineConfig: { ...DEFAULT_PIPELINE_CONFIG, ...(raw.pipelineConfig ?? {}) },
        records: raw.records ?? {},
        runsByModel: raw.runsByModel ?? {},
        telemetryByModel: raw.telemetryByModel ?? {},
        auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(0, 500) : [],
        lastScheduledRunAt: raw.lastScheduledRunAt,
      };
    } catch {
      return {
        version: 1,
        pipelineConfig: { ...DEFAULT_PIPELINE_CONFIG },
        records: {},
        runsByModel: {},
        telemetryByModel: {},
        auditLogs: [],
      };
    }
  }

  private save() {
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.db, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, this.filePath);
  }

  getRecords(): Record<string, AlphaModelRecord> {
    return this.db.records;
  }

  upsertRecord(record: AlphaModelRecord): void {
    this.db.records[record.config.modelId] = record;
    this.save();
  }

  appendRun(run: AlphaVerificationRun, maxHistoryPerModel: number): void {
    const arr = this.db.runsByModel[run.modelId] ?? [];
    arr.unshift(run);
    if (arr.length > Math.max(1, maxHistoryPerModel)) {
      arr.length = Math.max(1, maxHistoryPerModel);
    }
    this.db.runsByModel[run.modelId] = arr;
    this.save();
  }

  getRunsForModel(modelId: string): AlphaVerificationRun[] {
    return this.db.runsByModel[modelId] ?? [];
  }

  getLatestRunForModel(modelId: string): AlphaVerificationRun | undefined {
    return this.db.runsByModel[modelId]?.[0];
  }

  getAllRecentRegressions(limit = 40): AlphaVerificationRun[] {
    const out: AlphaVerificationRun[] = [];
    for (const runs of Object.values(this.db.runsByModel)) {
      for (const r of runs) {
        if (r.regressionFromPrevious?.regressed || r.finalVerdict === 'FAILED' || r.finalVerdict === 'WARNING') {
          out.push(r);
        }
      }
    }
    out.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    return out.slice(0, limit);
  }

  getPipelineConfig(): AlphaPipelineConfig {
    return { ...this.db.pipelineConfig };
  }

  updatePipelineConfig(patch: Partial<AlphaPipelineConfig>): AlphaPipelineConfig {
    const cfg = this.db.pipelineConfig;
    const next: AlphaPipelineConfig = {
      concurrency:
        patch.concurrency !== undefined ? Math.max(1, Math.min(8, Math.floor(patch.concurrency))) : cfg.concurrency,
      timeoutMs:
        patch.timeoutMs !== undefined ? Math.max(500, Math.min(60_000, Math.floor(patch.timeoutMs))) : cfg.timeoutMs,
      defaultRepeatRuns:
        patch.defaultRepeatRuns !== undefined
          ? Math.max(2, Math.min(30, Math.floor(patch.defaultRepeatRuns)))
          : cfg.defaultRepeatRuns,
      maxHistoryPerModel:
        patch.maxHistoryPerModel !== undefined
          ? Math.max(3, Math.min(100, Math.floor(patch.maxHistoryPerModel)))
          : cfg.maxHistoryPerModel,
      scheduledIntervalMinutes:
        patch.scheduledIntervalMinutes !== undefined
          ? Math.max(5, Math.min(10_080, Math.floor(patch.scheduledIntervalMinutes)))
          : cfg.scheduledIntervalMinutes,
      scheduledEnabled:
        patch.scheduledEnabled !== undefined ? Boolean(patch.scheduledEnabled) : cfg.scheduledEnabled,
      telemetryRetentionDays:
        patch.telemetryRetentionDays !== undefined
          ? Math.max(1, Math.min(365, Math.floor(patch.telemetryRetentionDays)))
          : cfg.telemetryRetentionDays,
      telemetryMaxModels:
        patch.telemetryMaxModels !== undefined
          ? Math.max(10, Math.min(500, Math.floor(patch.telemetryMaxModels)))
          : cfg.telemetryMaxModels,
    };
    this.db.pipelineConfig = next;
    this.save();
    return next;
  }

  recordTelemetry(ev: AlphaTelemetryEventInput): void {
    const cfg = this.db.pipelineConfig;
    this.db.telemetryByModel = applyTelemetryAggregate(
      this.db.telemetryByModel,
      ev,
      cfg.telemetryRetentionDays,
      cfg.telemetryMaxModels
    );
    this.telemetryDirty = true;
    if (!this.telemetrySaveTimer) {
      this.telemetrySaveTimer = setTimeout(() => {
        this.telemetrySaveTimer = null;
        if (this.telemetryDirty) {
          this.telemetryDirty = false;
          this.save();
        }
      }, 2000);
      this.telemetrySaveTimer.unref();
    }
  }

  flushPendingTelemetry(): void {
    if (this.telemetrySaveTimer) {
      clearTimeout(this.telemetrySaveTimer);
      this.telemetrySaveTimer = null;
    }
    if (this.telemetryDirty) {
      this.telemetryDirty = false;
      this.save();
    }
  }

  getTelemetryAggregates(): AlphaTelemetryAggregate[] {
    return Object.values(this.db.telemetryByModel).sort((a, b) => b.totalRuns - a.totalRuns);
  }

  clearTelemetry(): void {
    if (this.telemetrySaveTimer) {
      clearTimeout(this.telemetrySaveTimer);
      this.telemetrySaveTimer = null;
    }
    this.telemetryDirty = false;
    this.db.telemetryByModel = {};
    this.save();
  }

  appendAudit(entry: AlphaAuditEntry): void {
    this.db.auditLogs.unshift(entry);
    if (this.db.auditLogs.length > 500) {
      this.db.auditLogs.length = 500;
    }
    this.save();
  }

  getAuditLogs(limit = 150): AlphaAuditEntry[] {
    return this.db.auditLogs.slice(0, limit);
  }

  getLastScheduledRunAt(): number {
    return this.db.lastScheduledRunAt ? Date.parse(this.db.lastScheduledRunAt) : 0;
  }

  markScheduledRun(): void {
    this.db.lastScheduledRunAt = new Date().toISOString();
    this.save();
  }
}
