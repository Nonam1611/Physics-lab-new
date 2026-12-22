import { hashP3Params, runP3Simulation } from './solvers.ts';
import type { P3ModuleId, P3ParameterMap, P3SimulationResult, P3VisualViewId } from './types.ts';

const MAX_CACHE_ENTRIES = 256;
const simulationCache = new Map<string, P3SimulationResult>();

function putCache(key: string, val: P3SimulationResult): void {
  if (simulationCache.has(key)) {
    simulationCache.delete(key);
  }
  simulationCache.set(key, val);
  if (simulationCache.size > MAX_CACHE_ENTRIES) {
    const oldest = simulationCache.keys().next().value;
    if (oldest) simulationCache.delete(oldest);
  }
}

export function clearP3SimulationCache(): void {
  simulationCache.clear();
}

export function getP3CacheStats(): { entries: number; maxEntries: number } {
  return { entries: simulationCache.size, maxEntries: MAX_CACHE_ENTRIES };
}

interface PendingJob {
  resolve: (res: P3SimulationResult) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const WORKER_TIMEOUT_MS = 25_000;
let sharedWorker: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pendingJobs = new Map<number, PendingJob>();
const inFlightByKey = new Map<string, Promise<{ result: P3SimulationResult; executionMode: 'cache' | 'worker' | 'sync_fallback' }>>();

export function terminateP3Worker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  for (const [id, job] of pendingJobs.entries()) {
    clearTimeout(job.timer);
    pendingJobs.delete(id);
    job.reject(new Error('P3 Web Worker terminated'));
  }
}

function ensureWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;

  try {
    sharedWorker = new Worker(new URL('./p3Worker.ts', import.meta.url), { type: 'module' });
    sharedWorker.onmessage = (
      ev: MessageEvent<{ requestId: number; ok: boolean; result?: P3SimulationResult; error?: string }>
    ) => {
      const job = pendingJobs.get(ev.data.requestId);
      if (!job) return;
      clearTimeout(job.timer);
      pendingJobs.delete(ev.data.requestId);
      if (ev.data.ok && ev.data.result) {
        putCache(ev.data.result.paramsHash, ev.data.result);
        job.resolve(ev.data.result);
      } else {
        job.reject(new Error(ev.data.error || 'Worker returned failure'));
      }
    };
    sharedWorker.onerror = () => {
      workerFailed = true;
      sharedWorker?.terminate();
      sharedWorker = null;
      // Reject pending so caller transparently runs synchronous fallback
      for (const [id, job] of pendingJobs.entries()) {
        clearTimeout(job.timer);
        pendingJobs.delete(id);
        job.reject(new Error('P3 Web Worker crashed; falling back synchronously'));
      }
    };
    return sharedWorker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function getCachedP3SimulationSync(
  moduleId: P3ModuleId,
  params: P3ParameterMap,
  view?: P3VisualViewId
): P3SimulationResult | null {
  const fullKey = `${hashP3Params(moduleId, params)}@view=${view ?? 'default'}`;
  const cached = simulationCache.get(fullKey);
  if (cached) {
    simulationCache.delete(fullKey);
    simulationCache.set(fullKey, cached);
    return cached;
  }
  return null;
}

/**
 * Runs a P3 physical solver via 256-entry LRU cache + in-flight deduplication + Vite module Web Worker,
 * with automatic deterministic synchronous fallback for SSR/Node or Worker failures.
 */
export async function executeP3SimulationAsync(
  moduleId: P3ModuleId,
  params: P3ParameterMap,
  view?: P3VisualViewId
): Promise<{ result: P3SimulationResult; executionMode: 'cache' | 'worker' | 'sync_fallback' }> {
  const fullKey = `${hashP3Params(moduleId, params)}@view=${view ?? 'default'}`;
  const cached = simulationCache.get(fullKey);
  if (cached) {
    // Refresh LRU order
    simulationCache.delete(fullKey);
    simulationCache.set(fullKey, cached);
    return { result: cached, executionMode: 'cache' };
  }

  const existingInFlight = inFlightByKey.get(fullKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const jobPromise = (async (): Promise<{
    result: P3SimulationResult;
    executionMode: 'cache' | 'worker' | 'sync_fallback';
  }> => {
    const worker = ensureWorker();
    if (worker) {
      try {
        const result = await new Promise<P3SimulationResult>((resolve, reject) => {
          const requestId = nextRequestId++;
          const timer = setTimeout(() => {
            if (pendingJobs.delete(requestId)) {
              reject(new Error('P3 Web Worker request timed out; falling back synchronously'));
            }
          }, WORKER_TIMEOUT_MS);
          pendingJobs.set(requestId, { resolve, reject, timer });
          worker.postMessage({ requestId, moduleId, params, view });
        });
        putCache(fullKey, result);
        putCache(result.paramsHash, result);
        return { result, executionMode: 'worker' };
      } catch {
        // Fall through cleanly to deterministic synchronous solver
      }
    }

    const syncResult = runP3Simulation(moduleId, params, view);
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
