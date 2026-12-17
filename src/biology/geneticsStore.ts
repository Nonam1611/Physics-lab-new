import type { SavedGeneticsRun } from './types';

const GENETICS_RUNS_KEY = 'chemlab_bio_genetics_runs_v1';

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadSavedGeneticsRuns(): SavedGeneticsRun[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(GENETICS_RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGeneticsRun(run: SavedGeneticsRun): SavedGeneticsRun[] {
  const existing = loadSavedGeneticsRuns().filter((r) => r.id !== run.id);
  const next = [run, ...existing].slice(0, 20);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(GENETICS_RUNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota exceeded
    }
  }
  return next;
}

export function deleteGeneticsRun(id: string): SavedGeneticsRun[] {
  const next = loadSavedGeneticsRuns().filter((r) => r.id !== id);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(GENETICS_RUNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}
