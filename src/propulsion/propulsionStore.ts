import type { SavedPropulsionRun } from './types';

const STORAGE_KEY = 'physlab_propulsion_runs_v1';

export function loadSavedPropulsionRuns(): SavedPropulsionRun[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPropulsionRun =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.engineId === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

export function savePropulsionRun(run: SavedPropulsionRun): SavedPropulsionRun[] {
  const existing = loadSavedPropulsionRuns().filter((r) => r.id !== run.id);
  const next = [run, ...existing].slice(0, 24);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
  return next;
}

export function deletePropulsionRun(id: string): SavedPropulsionRun[] {
  const next = loadSavedPropulsionRuns().filter((r) => r.id !== id);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors gracefully
  }
  return next;
}
