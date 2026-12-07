export type GeometrySourceKind = 'verified_reference' | 'pubchem_3d' | 'molview_3d' | 'calculated';

export type DisplayMode = 'ball-and-stick' | 'space-filling' | 'wireframe';

export type CameraPresetKind = 'front' | 'top' | 'side' | 'iso';

export type InteractionToolMode = 'select' | 'drag' | 'bond' | 'distance' | 'angle' | 'annotate';

export type LightingPreset = 'studio-lab' | 'high-contrast' | 'soft-clinical';

export type MaterialPreset = 'cpk-gloss' | 'matte-ceramic' | 'metallic-crystal';

export type BackgroundPreset = 'dark-navy' | 'light-lab' | 'slate-deep';

export interface AtomRecord {
  id: number;
  element: string;
  atomicNumber: number;
  x: number;
  y: number;
  z: number;
  charge?: number;
  label?: string;
}

export interface BondRecord {
  id: number;
  a: number; // atom id
  b: number; // atom id
  order: 1 | 2 | 3;
  aromatic?: boolean;
}

export interface MoleculeData {
  id: string;
  formula: string;
  canonicalFormula: string;
  name: string;
  nameEn: string;
  iupacName: string;
  category: string;
  source: GeometrySourceKind;
  sourceDetail: string;
  pubchemCid?: number;
  molecularWeight: number;
  description: string;
  atoms: AtomRecord[];
  bonds: BondRecord[];
}

export interface MolecularSceneAnnotation {
  id: string;
  atomId: number;
  text: string;
  createdAt: string;
}

export interface MolecularSceneDocument {
  scene_id: string;
  schema_version: string; // '1.0.0'
  model_type: string; // e.g. 'molecule_3d'
  title: string;
  generator_version: string;
  configuration: Record<string, unknown>;
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    projection: 'perspective' | 'orthographic';
  };
  environment: {
    background: BackgroundPreset;
    grid: boolean;
    axes: boolean;
    boundingBox: boolean;
  };
  lighting: {
    preset: LightingPreset;
  };
  material: {
    preset: MaterialPreset;
  };
  annotations: MolecularSceneAnnotation[];
  created_at: string;
  updated_at: string;
}

export interface SavedMolecularModelEntity {
  id: string;
  name: string;
  model_type: string;
  configuration_json: string;
  scene_data_json: string;
  generator_version: string;
  formula?: string;
  atomCount?: number;
  created_at: string;
  updated_at: string;
}

export interface ConfigFieldOption {
  value: string;
  label: string;
}

export interface ConfigFieldSchema {
  id: string;
  label: string;
  type: 'select' | 'range' | 'boolean' | 'text';
  defaultValue: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: ConfigFieldOption[];
  description: string;
  live_update: boolean;
}

export interface AdapterValidationResult {
  valid: boolean;
  errors: string[];
}

export interface SceneBuildStats {
  objectCount: number;
  vertexCount: number;
  triangleCount: number;
  warning: string | null;
}

export interface MeasurementReadout {
  kind: 'distance' | 'angle';
  atomIds: number[];
  atomLabels: string[];
  value: number;
  unit: 'Å' | '°';
}
