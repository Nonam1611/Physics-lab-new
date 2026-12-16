import { runP4Simulation } from './solvers.ts';
import type { P4ModuleId, P4ParameterMap, P4SimulationResult } from './types.ts';

interface WorkerRequestMessage {
  requestId: number;
  moduleId: P4ModuleId;
  reactionId: string;
  params: P4ParameterMap;
}

interface WorkerResponseMessage {
  requestId: number;
  ok: boolean;
  result?: P4SimulationResult;
  error?: string;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequestMessage>) => void) | null;
  postMessage: (msg: WorkerResponseMessage) => void;
};

ctx.onmessage = (ev: MessageEvent<WorkerRequestMessage>) => {
  const { requestId, moduleId, reactionId, params } = ev.data;
  try {
    const result = runP4Simulation(moduleId, reactionId, params);
    ctx.postMessage({ requestId, ok: true, result });
  } catch (err) {
    ctx.postMessage({
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi thực thi Web Worker P4 không xác định',
    });
  }
};
