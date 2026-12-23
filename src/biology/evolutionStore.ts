import {
  EVOLUTION_STAGES,
  type EvolutionEventId,
  type EvolutionStageId,
  type EvolutionStageSpec,
  type EvolutionTaskSpec,
} from './evolutionCatalog';

const EVOLUTION_STORAGE_KEY = 'chemlab_bio_evolution_progress_v1';
const EVOLUTION_CUSTOM_EVENT = 'chemlab:bio-evolution-updated';

export interface EvolutionProgressState {
  completedEvents: Record<string, string>; // eventId -> ISO timestamp
  visitedTabs: string[];
  updatedAt: string | null;
}

export interface EvolutionTaskStatus {
  task: EvolutionTaskSpec;
  completed: boolean;
  doneEventCount: number;
  totalEventCount: number;
}

export interface EvolutionStageStatus {
  stage: EvolutionStageSpec;
  tasks: EvolutionTaskStatus[];
  completedTaskCount: number;
  totalTaskCount: number;
  completed: boolean;
}

export interface EvolutionSummary {
  state: EvolutionProgressState;
  stages: EvolutionStageStatus[];
  completedStageCount: number;
  totalStageCount: number;
  completedTaskCount: number;
  totalTaskCount: number;
  percentComplete: number;
  fungiUnlocked: boolean;
}

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function emptyState(): EvolutionProgressState {
  return {
    completedEvents: {},
    visitedTabs: [],
    updatedAt: null,
  };
}

export function loadEvolutionState(): EvolutionProgressState {
  if (!hasStorage()) return emptyState();
  try {
    const raw = window.localStorage.getItem(EVOLUTION_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyState();
    return {
      completedEvents:
        parsed.completedEvents && typeof parsed.completedEvents === 'object'
          ? parsed.completedEvents
          : {},
      visitedTabs: Array.isArray(parsed.visitedTabs) ? parsed.visitedTabs : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return emptyState();
  }
}

function persistEvolutionState(next: EvolutionProgressState): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(EVOLUTION_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVOLUTION_CUSTOM_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Records a genuine user practice action inside Biology Lab.
 * Returns true if the event was newly unlocked.
 */
export function recordEvolutionEvent(eventId: EvolutionEventId): boolean {
  const current = loadEvolutionState();
  if (current.completedEvents[eventId]) {
    return false;
  }
  const now = new Date().toISOString();
  const next: EvolutionProgressState = {
    ...current,
    completedEvents: {
      ...current.completedEvents,
      [eventId]: now,
    },
    updatedAt: now,
  };
  persistEvolutionState(next);
  return true;
}

export function resetEvolutionProgress(): EvolutionProgressState {
  const next = emptyState();
  persistEvolutionState(next);
  return next;
}

export function subscribeEvolutionUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(EVOLUTION_CUSTOM_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVOLUTION_CUSTOM_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function computeEvolutionSummary(state: EvolutionProgressState): EvolutionSummary {
  let completedStageCount = 0;
  let completedTaskCount = 0;
  let totalTaskCount = 0;

  const stages: EvolutionStageStatus[] = EVOLUTION_STAGES.map((stage) => {
    const tasks: EvolutionTaskStatus[] = stage.tasks.map((task) => {
      const doneEventCount = task.requiredEvents.filter(
        (ev) => Boolean(state.completedEvents[ev])
      ).length;
      const totalEventCount = task.requiredEvents.length;
      const completed = doneEventCount >= totalEventCount;
      totalTaskCount += 1;
      if (completed) completedTaskCount += 1;
      return {
        task,
        completed,
        doneEventCount,
        totalEventCount,
      };
    });

    const stageDoneCount = tasks.filter((t) => t.completed).length;
    const stageCompleted = stageDoneCount >= tasks.length;
    if (stageCompleted) completedStageCount += 1;

    return {
      stage,
      tasks,
      completedTaskCount: stageDoneCount,
      totalTaskCount: tasks.length,
      completed: stageCompleted,
    };
  });

  const totalStageCount = EVOLUTION_STAGES.length;
  const percentComplete =
    totalTaskCount > 0 ? Math.round((completedTaskCount / totalTaskCount) * 100) : 0;

  return {
    state,
    stages,
    completedStageCount,
    totalStageCount,
    completedTaskCount,
    totalTaskCount,
    percentComplete,
    fungiUnlocked: completedStageCount === totalStageCount && totalStageCount > 0,
  };
}

export function isStageNextUp(summary: EvolutionSummary, stageId: EvolutionStageId): boolean {
  const firstIncomplete = summary.stages.find((s) => !s.completed);
  return firstIncomplete?.stage.id === stageId;
}
