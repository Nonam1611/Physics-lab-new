import type { ValidationCheckStatus, ValidationQualityStatus } from '../types.ts';

export type P3ModuleId =
  | 'mod_01_hbond'
  | 'mod_02_imf'
  | 'mod_03_ion_dipole'
  | 'mod_04_electrostatics'
  | 'mod_05_diffusion'
  | 'mod_06_thermal'
  | 'mod_07_heat_transfer'
  | 'mod_08_adsorption';

export type P3ModelClass =
  | 'ANALYTICAL_MODEL'
  | 'NUMERICAL_MODEL'
  | 'STOCHASTIC_MODEL'
  | 'MOLECULAR_MECHANICS_MODEL'
  | 'MOLECULAR_DYNAMICS_MODEL'
  | 'CONCEPTUAL_MODEL';

export type P3ValidationStatus =
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'CONCEPTUAL'
  | 'UNVALIDATED';

export type P3VisualViewId =
  | 'molecular_structure'
  | 'particle_interaction'
  | 'electric_field'
  | 'energy_view'
  | 'diffusion_view'
  | 'temperature_field'
  | 'surface_interaction';

export type P3ParamValue = number | string | boolean;
export type P3ParameterMap = Record<string, P3ParamValue>;

export interface P3ParameterSpec {
  key: string;
  label: string;
  symbol: string;
  kind: 'number' | 'select';
  defaultValue: P3ParamValue;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  options?: Array<{ value: string; label: string }>;
  description: string;
}

export interface P3ChartPoint {
  x: number;
  y: number;
  label?: string;
}

export interface P3ChartSeries {
  id: string;
  label: string;
  colorHex: string;
  style: 'solid' | 'dashed' | 'bars' | 'scatter';
  sourceTag: 'ANALYTICAL' | 'NUMERICAL' | 'STOCHASTIC' | 'CONCEPTUAL';
  points: P3ChartPoint[];
}

export interface P3ChartMarker {
  id: string;
  x: number;
  y: number;
  label: string;
  colorHex: string;
}

export interface P3ChartReferenceLine {
  axis: 'x' | 'y';
  value: number;
  label: string;
  colorHex: string;
}

export interface P3ChartSpec {
  id: string;
  title: string;
  subtitle: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  modelBasis: P3ModelClass;
  series: P3ChartSeries[];
  markers?: P3ChartMarker[];
  referenceLines?: P3ChartReferenceLine[];
  emptyReason?: string;
}

export interface P3ScalarOutput {
  key: string;
  symbol: string;
  name: string;
  value: string | number;
  unit: string;
  isCalculated: boolean;
  basisNote: string;
}

export interface P3ValidationFlag {
  level: 'ok' | 'warning' | 'blocked';
  message: string;
}

export interface P3ChargeNodeOverlay {
  id: string;
  label: string;
  position: [number, number, number];
  chargeMicroC: number;
  colorHex: string;
}

export interface P3ParticleCloudOverlay {
  boxHalfExtent: [number, number, number]; // world units (centered around y = 0.2)
  positions: Array<[number, number, number]>;
  speedsNormalized: number[]; // 0..1 for color ramp
  trails?: Array<Array<[number, number, number]>>; // up to 4 tracer paths
  partitionPlaneX?: number;
}

export interface P3FieldPlaneOverlay {
  sizeX: number;
  sizeZ: number;
  yLevel: number;
  cols: number;
  rows: number;
  /** Row-major scalar values (e.g., electric potential V in Volts) normalized & raw */
  values: number[];
  maxAbsValue: number;
  unit: string;
}

export interface P3ThermalBarOverlay {
  lengthWorld: number;
  nodeTemperaturesK: number[];
  minTempK: number;
  maxTempK: number;
  fluxDirectionSign: number; // -1, 0, or +1
  fluxMagnitudeWm2: number;
}

export interface P3SurfaceLatticeOverlay {
  rows: number;
  cols: number;
  occupied: number[]; // 0 or 1 per cell
  coverageFraction: number;
  substrateColorHex: string;
  adsorbateColorHex: string;
}

export interface P3DistanceIndicatorOverlay {
  from: [number, number, number];
  to: [number, number, number];
  label: string;
  colorHex: string;
  dashed?: boolean;
}

export interface P3SceneOverlayData {
  moduleId: P3ModuleId;
  activeView: P3VisualViewId;
  charges?: P3ChargeNodeOverlay[];
  potentialPlane?: P3FieldPlaneOverlay;
  particleCloud?: P3ParticleCloudOverlay;
  thermalBar?: P3ThermalBarOverlay;
  surfaceLattice?: P3SurfaceLatticeOverlay;
  distanceIndicators?: P3DistanceIndicatorOverlay[];
}

export interface PhysicalModelContract {
  modelId: string;
  modelType: P3ModelClass;
  modelVersion: string;
  requiredEntities: string[];
  inputParameters: P3ParameterSpec[];
  units: string;
  initialConditions: string;
  boundaryConditions: string;
  stateVariables: string[];
  simulationMethod: string;
  outputData: P3ScalarOutput[];
  visualizationStates: P3VisualViewId[];
  analysisData: P3ChartSpec[];
  accuracyLevel: P3ValidationStatus;
  validationStatus: ValidationCheckStatus;
  qualityStatus: ValidationQualityStatus;
  scientificReferences: string[];
  knownLimitations: string[];
}

export interface P3ModuleMetadata {
  moduleId: P3ModuleId;
  order: number;
  code: string;
  title: string;
  categoryName: string;
  p1CategoryId: string;
  linkedP1ExperimentIds: string[];
  priorityTier: 'Priority 1' | 'Priority 2' | 'Priority 3';
  scientificBackground: string;
  interactionMechanism: string;
  mathematicalModelSummary: string;
  equationText: string;
  defaultView: P3VisualViewId;
  supportedViews: P3VisualViewId[];
  parameterSpecs: P3ParameterSpec[];
  referenceIds: string[];
}

export interface P3SimulationResult {
  moduleId: P3ModuleId;
  paramsHash: string;
  computedAtMs: number;
  computeDurationMs: number;
  contract: PhysicalModelContract;
  sceneOverlay: P3SceneOverlayData;
  flags: P3ValidationFlag[];
  equationText: string;
  stageSummaries: Array<{
    stageId: string;
    label: string;
    title: string;
    scientificExplanation: string;
    isConceptualTransition: boolean;
  }>;
  p2Patch: {
    activeEquationText: string;
    validationStatus: ValidationCheckStatus;
    accuracyLevel: ValidationQualityStatus;
    calculatedVariables: Array<{
      key: string;
      symbol: string;
      name: string;
      value: number | string;
      unit: string;
      isCalculated: boolean;
      assumptions: string;
    }>;
  };
}
