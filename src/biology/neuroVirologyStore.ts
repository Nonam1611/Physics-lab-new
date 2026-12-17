import type { SavedNeuroVirologyRun } from './types';

const STORAGE_KEY = 'chemlab_bio_neuro_virology_runs_v1';

export function loadSavedNeuroVirologyRuns(): SavedNeuroVirologyRun[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedNeuroVirologyRun =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        (item.kind === 'virus' || item.kind === 'neuron')
    );
  } catch {
    return [];
  }
}

export function saveNeuroVirologyRun(run: SavedNeuroVirologyRun): SavedNeuroVirologyRun[] {
  const existing = loadSavedNeuroVirologyRuns().filter((r) => r.id !== run.id);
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

export function deleteNeuroVirologyRun(id: string): SavedNeuroVirologyRun[] {
  const next = loadSavedNeuroVirologyRuns().filter((r) => r.id !== id);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors gracefully
  }
  return next;
}
