import { runP3Simulation } from './solvers.ts';
import type { P3ModuleId, P3ParameterMap, P3SimulationResult, P3VisualViewId } from './types.ts';

interface WorkerRequestMessage {
  requestId: number;
  moduleId: P3ModuleId;
  params: P3ParameterMap;
  view?: P3VisualViewId;
}

interface WorkerResponseMessage {
  requestId: number;
  ok: boolean;
  result?: P3SimulationResult;
  error?: string;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequestMessage>) => void) | null;
  postMessage: (msg: WorkerResponseMessage) => void;
};

ctx.onmessage = (ev: MessageEvent<WorkerRequestMessage>) => {
  const { requestId, moduleId, params, view } = ev.data;
  try {
    const result = runP3Simulation(moduleId, params, view);
    ctx.postMessage({ requestId, ok: true, result });
  } catch (err) {
    ctx.postMessage({
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown P3 worker execution error',
    });
  }
};
