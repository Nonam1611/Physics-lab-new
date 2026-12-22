import { hashP4Params, runP4Simulation } from './solvers.ts';
import type { P4ModuleId, P4ParameterMap, P4SimulationResult } from './types.ts';

const MAX_CACHE_ENTRIES = 256;
const simulationCache = new Map<string, P4SimulationResult>();

function putCache(key: string, val: P4SimulationResult): void {
  if (simulationCache.has(key)) {
    simulationCache.delete(key);
  }
  simulationCache.set(key, val);
  if (simulationCache.size > MAX_CACHE_ENTRIES) {
    const oldest = simulationCache.keys().next().value;
    if (oldest) simulationCache.delete(oldest);
  }
}

export function clearP4SimulationCache(): void {
  simulationCache.clear();
}

export function getP4CacheStats(): { entries: number; maxEntries: number } {
  return { entries: simulationCache.size, maxEntries: MAX_CACHE_ENTRIES };
}

interface PendingJob {
  resolve: (res: P4SimulationResult) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const WORKER_TIMEOUT_MS = 25_000;
let sharedWorker: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pendingJobs = new Map<number, PendingJob>();
const inFlightByKey = new Map<string, Promise<{ result: P4SimulationResult; executionMode: 'cache' | 'worker' | 'sync_fallback' }>>();

export function terminateP4Worker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  for (const [id, job] of pendingJobs.entries()) {
    clearTimeout(job.timer);
    pendingJobs.delete(id);
    job.reject(new Error('P4 Web Worker terminated'));
  }
}

function ensureWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;

  try {
    sharedWorker = new Worker(new URL('./p4Worker.ts', import.meta.url), { type: 'module' });
    sharedWorker.onmessage = (
      ev: MessageEvent<{ requestId: number; ok: boolean; result?: P4SimulationResult; error?: string }>
    ) => {
      const job = pendingJobs.get(ev.data.requestId);
      if (!job) return;
      clearTimeout(job.timer);
      pendingJobs.delete(ev.data.requestId);
      if (ev.data.ok && ev.data.result) {
        putCache(ev.data.result.paramsHash, ev.data.result);
        job.resolve(ev.data.result);
      } else {
        job.reject(new Error(ev.data.error || 'Worker trả về lỗi'));
      }
    };
    sharedWorker.onerror = () => {
      workerFailed = true;
      sharedWorker?.terminate();
      sharedWorker = null;
      for (const [id, job] of pendingJobs.entries()) {
        clearTimeout(job.timer);
        pendingJobs.delete(id);
        job.reject(new Error('P4 Web Worker gặp sự cố; chuyển sang tính toán đồng bộ'));
      }
    };
    return sharedWorker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function getCachedP4SimulationSync(
  moduleId: P4ModuleId,
  reactionId: string,
  params: P4ParameterMap
): P4SimulationResult | null {
  const fullKey = hashP4Params(moduleId, reactionId, params);
  const cached = simulationCache.get(fullKey);
  if (cached) {
    simulationCache.delete(fullKey);
    simulationCache.set(fullKey, cached);
    return cached;
  }
  return null;
}

/**
 * Thực thi bộ giải hóa học P4 qua LRU cache 256 mục + khử trùng lặp in-flight + Web Worker,
 * tự động dự phòng đồng bộ xác định khi môi trường Node/SSR hoặc Worker không khả dụng.
 */
export async function executeP4SimulationAsync(
  moduleId: P4ModuleId,
  reactionId: string,
  params: P4ParameterMap
): Promise<{ result: P4SimulationResult; executionMode: 'cache' | 'worker' | 'sync_fallback' }> {
  const fullKey = hashP4Params(moduleId, reactionId, params);
  const cached = simulationCache.get(fullKey);
  if (cached) {
    simulationCache.delete(fullKey);
    simulationCache.set(fullKey, cached);
    return { result: cached, executionMode: 'cache' };
  }

  const existingInFlight = inFlightByKey.get(fullKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const jobPromise = (async (): Promise<{
    result: P4SimulationResult;
    executionMode: 'cache' | 'worker' | 'sync_fallback';
  }> => {
    const worker = ensureWorker();
    if (worker) {
      try {
        const result = await new Promise<P4SimulationResult>((resolve, reject) => {
          const requestId = nextRequestId++;
          const timer = setTimeout(() => {
            if (pendingJobs.delete(requestId)) {
              reject(new Error('P4 Web Worker timed out; falling back synchronously'));
            }
          }, WORKER_TIMEOUT_MS);
          pendingJobs.set(requestId, { resolve, reject, timer });
          worker.postMessage({ requestId, moduleId, reactionId, params });
        });
        putCache(fullKey, result);
        putCache(result.paramsHash, result);
        return { result, executionMode: 'worker' };
      } catch {
        // Fall through cleanly to deterministic synchronous solver
      }
    }

    const syncResult = runP4Simulation(moduleId, reactionId, params);
    putCache(fullKey, syncResult);
    putCache(syncResult.paramsHash, syncResult);
    return { result: syncResult, executionMode: 'sync_fallback' };
  })();

  inFlightByKey.set(fullKey, jobPromise);
  try {
    return await jobPromise;
  } finally {
    inFlightByKey.delete(fullKey);
  }
}
