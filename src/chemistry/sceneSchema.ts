import type {
  BackgroundPreset,
  LightingPreset,
  MaterialPreset,
  MolecularSceneAnnotation,
  MolecularSceneDocument,
  MoleculeData,
} from './types';

export const SCENE_SCHEMA_VERSION = '1.0.0';
export const STUDIO_GENERATOR_VERSION = '3d-mol-studio-1.2.0';

export function createInitialSceneDocument(
  modelType: string,
  title: string,
  configuration: Record<string, unknown>,
  themeMode: 'dark' | 'light' = 'dark'
): MolecularSceneDocument {
  const now = new Date().toISOString();
  return {
    scene_id: `scene_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    schema_version: SCENE_SCHEMA_VERSION,
    model_type: modelType,
    title,
    generator_version: STUDIO_GENERATOR_VERSION,
    configuration,
    camera: {
      position: [4.8, 3.6, 5.4],
      target: [0, 0, 0],
      projection: 'perspective',
    },
    environment: {
      background: themeMode === 'dark' ? 'dark-navy' : 'light-lab',
      grid: true,
      axes: true,
      boundingBox: false,
    },
    lighting: {
      preset: 'studio-lab',
    },
    material: {
      preset: 'cpk-gloss',
    },
    annotations: [],
    created_at: now,
    updated_at: now,
  };
}

export function normalizeSceneDocument(raw: unknown): MolecularSceneDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const now = new Date().toISOString();
  const cam = (obj.camera && typeof obj.camera === 'object' ? obj.camera : {}) as Record<string, unknown>;
  const env = (obj.environment && typeof obj.environment === 'object' ? obj.environment : {}) as Record<
    string,
    unknown
  >;
  const light = (obj.lighting && typeof obj.lighting === 'object' ? obj.lighting : {}) as Record<
    string,
    unknown
  >;
  const mat = (obj.material && typeof obj.material === 'object' ? obj.material : {}) as Record<
    string,
    unknown
  >;

  const pos = Array.isArray(cam.position) && cam.position.length === 3
    ? ([Number(cam.position[0]) || 4.8, Number(cam.position[1]) || 3.6, Number(cam.position[2]) || 5.4] as [
        number,
        number,
        number,
      ])
    : ([4.8, 3.6, 5.4] as [number, number, number]);

  const target = Array.isArray(cam.target) && cam.target.length === 3
    ? ([Number(cam.target[0]) || 0, Number(cam.target[1]) || 0, Number(cam.target[2]) || 0] as [
        number,
        number,
        number,
      ])
    : ([0, 0, 0] as [number, number, number]);

  const annotations: MolecularSceneAnnotation[] = Array.isArray(obj.annotations)
    ? (obj.annotations as MolecularSceneAnnotation[]).filter(
        (a) => a && typeof a.atomId === 'number' && typeof a.text === 'string'
      )
    : [];

  return {
    scene_id: typeof obj.scene_id === 'string' ? obj.scene_id : `scene_${Date.now().toString(36)}`,
    schema_version: typeof obj.schema_version === 'string' ? obj.schema_version : SCENE_SCHEMA_VERSION,
    model_type: typeof obj.model_type === 'string' ? obj.model_type : 'molecule_3d',
    title: typeof obj.title === 'string' ? obj.title : 'Mô hình phân tử',
    generator_version:
      typeof obj.generator_version === 'string' ? obj.generator_version : STUDIO_GENERATOR_VERSION,
    configuration:
      obj.configuration && typeof obj.configuration === 'object'
        ? (obj.configuration as Record<string, unknown>)
        : {},
    camera: {
      position: pos,
      target,
      projection: cam.projection === 'orthographic' ? 'orthographic' : 'perspective',
    },
    environment: {
      background:
        env.background === 'light-lab' || env.background === 'slate-deep'
          ? (env.background as BackgroundPreset)
          : 'dark-navy',
      grid: typeof env.grid === 'boolean' ? env.grid : true,
      axes: typeof env.axes === 'boolean' ? env.axes : true,
      boundingBox: typeof env.boundingBox === 'boolean' ? env.boundingBox : false,
    },
    lighting: {
      preset:
        light.preset === 'high-contrast' || light.preset === 'soft-clinical'
          ? (light.preset as LightingPreset)
          : 'studio-lab',
    },
    material: {
      preset:
        mat.preset === 'matte-ceramic' || mat.preset === 'metallic-crystal'
          ? (mat.preset as MaterialPreset)
          : 'cpk-gloss',
    },
    annotations,
    created_at: typeof obj.created_at === 'string' ? obj.created_at : now,
    updated_at: now,
  };
}

export function extractMoleculeFromConfig(config: Record<string, unknown>): MoleculeData | null {
  const m = config.molecule;
  if (!m || typeof m !== 'object') return null;
  const candidate = m as MoleculeData;
  if (!Array.isArray(candidate.atoms) || candidate.atoms.length === 0) return null;
  return candidate;
}
