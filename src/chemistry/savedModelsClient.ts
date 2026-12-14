import type { SavedMolecularModelEntity } from './types';

const LOCAL_SAVED_KEY = 'chem_lab_saved_models_v1';
const CLIENT_KEY_STORAGE = 'chem_lab_workspace_key_v1';

function getClientWorkspaceKey(): string {
  try {
    const existing = localStorage.getItem(CLIENT_KEY_STORAGE);
    if (existing && existing.length >= 16) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `${crypto.randomUUID()}-${crypto.randomUUID()}`
        : `ck_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(CLIENT_KEY_STORAGE, generated);
    return generated;
  } catch {
    return '';
  }
}

function readLocalModels(): SavedMolecularModelEntity[] {
  try {
    const raw = localStorage.getItem(LOCAL_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedMolecularModelEntity[]) : [];
  } catch {
    return [];
  }
}

function writeLocalModels(models: SavedMolecularModelEntity[]): void {
  try {
    localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(models.slice(0, 50)));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function listSavedChemModels(): Promise<SavedMolecularModelEntity[]> {
  const local = readLocalModels();
  const remote = await fetchJsonSafe<{ models?: SavedMolecularModelEntity[] }>('/api/chem/models');
  if (!remote || !Array.isArray(remote.models)) {
    return [...local].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );
  }
  const mergedMap = new Map<string, SavedMolecularModelEntity>();
  for (const item of local) mergedMap.set(item.id, item);
  for (const item of remote.models) mergedMap.set(item.id, item);
  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );
}

export async function getSavedChemModelById(id: string): Promise<SavedMolecularModelEntity | null> {
  const remote = await fetchJsonSafe<{ model?: SavedMolecularModelEntity }>(
    `/api/chem/models/${encodeURIComponent(id)}`
  );
  if (remote?.model) return remote.model;
  return readLocalModels().find((m) => m.id === id) ?? null;
}

export async function saveChemModel(input: {
  id?: string;
  name: string;
  model_type: string;
  configuration_json: string;
  scene_data_json: string;
  generator_version: string;
  formula?: string;
  atomCount?: number;
}): Promise<{ model: SavedMolecularModelEntity; storage: 'server' | 'browser' }> {
  const clientKey = getClientWorkspaceKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (clientKey) headers['X-Chem-Client-Key'] = clientKey;

  const remote = await fetchJsonSafe<{ model?: SavedMolecularModelEntity }>('/api/chem/models', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });

  if (remote?.model) {
    const local = readLocalModels().filter((m) => m.id !== remote.model!.id);
    writeLocalModels([remote.model, ...local]);
    return { model: remote.model, storage: 'server' };
  }

  const now = new Date().toISOString();
  const localList = readLocalModels();
  const existingIdx = input.id ? localList.findIndex((m) => m.id === input.id) : -1;
  const entity: SavedMolecularModelEntity =
    existingIdx >= 0
      ? {
          ...localList[existingIdx],
          name: input.name.trim().slice(0, 120) || 'Mô hình phân tử',
          model_type: input.model_type,
          configuration_json: input.configuration_json,
          scene_data_json: input.scene_data_json,
          generator_version: input.generator_version,
          formula: input.formula,
          atomCount: input.atomCount,
          updated_at: now,
        }
      : {
          id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          name: input.name.trim().slice(0, 120) || 'Mô hình phân tử',
          model_type: input.model_type,
          configuration_json: input.configuration_json,
          scene_data_json: input.scene_data_json,
          generator_version: input.generator_version,
          formula: input.formula,
          atomCount: input.atomCount,
          created_at: now,
          updated_at: now,
        };

  const next = localList.filter((m) => m.id !== entity.id);
  next.unshift(entity);
  writeLocalModels(next);
  return { model: entity, storage: 'browser' };
}

export async function duplicateChemModel(
  entity: SavedMolecularModelEntity
): Promise<SavedMolecularModelEntity> {
  const clientKey = getClientWorkspaceKey();
  const headers: Record<string, string> = {};
  if (clientKey) headers['X-Chem-Client-Key'] = clientKey;

  const remote = await fetchJsonSafe<{ model?: SavedMolecularModelEntity }>(
    `/api/chem/models/${encodeURIComponent(entity.id)}/duplicate`,
    { method: 'POST', headers }
  );
  if (remote?.model) {
    const local = readLocalModels().filter((m) => m.id !== remote.model!.id);
    writeLocalModels([remote.model, ...local]);
    return remote.model;
  }

  const now = new Date().toISOString();
  const copy: SavedMolecularModelEntity = {
    ...entity,
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${entity.name} (Bản sao)`,
    created_at: now,
    updated_at: now,
  };
  writeLocalModels([copy, ...readLocalModels()]);
  return copy;
}

export async function deleteChemModel(id: string): Promise<boolean> {
  const clientKey = getClientWorkspaceKey();
  const headers: Record<string, string> = {};
  if (clientKey) headers['X-Chem-Client-Key'] = clientKey;

  await fetchJsonSafe<{ ok?: boolean }>(`/api/chem/models/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const local = readLocalModels();
  const next = local.filter((m) => m.id !== id);
  writeLocalModels(next);
  return true;
}

export function clearLocalChemModels(): void {
  try {
    localStorage.removeItem(LOCAL_SAVED_KEY);
  } catch {
    // ignore
  }
}
