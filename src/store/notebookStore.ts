export interface NotebookEntry {
  id: string;
  modelId: string;
  modelName: string;
  title: string;
  note: string;
  params: Record<string, number>;
  createdAt: string;
  chemSceneId?: string;
  chemFormula?: string;
  chemSummary?: string;
}

const STORAGE_KEY = 'phys_lab_notebook_v1';
const RECENT_KEY = 'phys_lab_recent_v1';

export function loadNotebookEntries(): NotebookEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNotebookEntry(entry: Omit<NotebookEntry, 'id' | 'createdAt'>): NotebookEntry {
  const full: NotebookEntry = {
    ...entry,
    id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const current = loadNotebookEntries();
  const next = [full, ...current];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return full;
}

export function updateNotebookEntry(id: string, patch: Partial<Pick<NotebookEntry, 'title' | 'note'>>) {
  const current = loadNotebookEntries();
  const next = current.map((e) => (e.id === id ? { ...e, ...patch } : e));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteNotebookEntry(id: string) {
  const current = loadNotebookEntries();
  const next = current.filter((e) => e.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function recordRecentModel(modelId: string) {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [modelId, ...list.filter((id) => id !== modelId)].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function loadRecentModels(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
