export type ReactorModelId = 'chernobyl' | 'modern';

export type ViewMode = '2d' | '3d' | 'split';

export type ReactorOperatingState =
  | 'NORMAL'
  | 'WARNING'
  | 'PROTECTION'
  | 'SHUTDOWN'
  | 'RECOVERY';

export type DataProvenance =
  | 'reference'
  | 'computed'
  | 'approximation'
  | 'illustrative';

export type LayerId =
  | 'building'
  | 'containment'
  | 'core'
  | 'control_rods'
  | 'cooling'
  | 'radiation_safety';

export type CameraPreset = 'overview' | 'core' | 'cooling' | 'cutaway' | 'top';

export interface ComponentSpec {
  id: string;
  modelId: ReactorModelId;
  layer: LayerId;
  nameVi: string;
  termEn: string;
  roleVi: string;
  physicsNoteVi: string;
  safetyNoteVi: string;
  provenance: DataProvenance;
  cameraFocus: [number, number, number];
}

export interface ScenarioStage {
  progress: number; // 0..1
  titleVi: string;
  termEn: string;
  descriptionVi: string;
  stateHint: ReactorOperatingState;
}

export interface NuclearControlParams {
  coolingFlowNorm: number; // 0.2 .. 1.4 (normalized, 1.0 = nominal)
  controlAbsorptionNorm: number; // 0.0 .. 1.0 (0 = withdrawn, 1 = fully inserted)
  heatRemovalNorm: number; // 0.3 .. 1.4 (normalized secondary/RHR removal)
  autoProtectionEnabled: boolean;
}

export interface ScenarioSpec {
  id: string;
  modelId: ReactorModelId;
  code: string;
  titleVi: string;
  termEn: string;
  categoryVi: string;
  summaryVi: string;
  learningObjectiveVi: string;
  durationSec: number;
  initialParams: NuclearControlParams;
  keyStages: ScenarioStage[];
  iaeaLessonVi: string;
}

export interface TelemetryMetric {
  id: string;
  labelVi: string;
  termEn: string;
  value: number;
  formattedValue: string;
  unitOrScale: string;
  provenance: DataProvenance;
  explanationVi: string;
  limitationVi: string;
  status: 'nominal' | 'caution' | 'alert';
}

export interface DefenceInDepthLayer {
  level: 1 | 2 | 3 | 4 | 5;
  nameVi: string;
  termEn: string;
  objectiveVi: string;
  mechanismsVi: string;
  status: 'active' | 'challenged' | 'degraded' | 'failed';
  statusNoteVi: string;
}

export interface EventLogEntry {
  id: string;
  simTimeSec: number;
  wallTime: string;
  category: 'user' | 'scenario' | 'warning' | 'protection' | 'outcome';
  state: ReactorOperatingState;
  titleVi: string;
  detailVi: string;
}

export interface TrendPoint {
  t: number; // 0..1 normalized progress or simTimeSec
  thermalNorm: number; // 0..1.6
  reactivityNorm: number; // -1..+1
  coolantFlowNorm: number; // 0..1.4
  containmentStressNorm: number; // 0..1.4
  pressureNorm: number; // 0..1.4
}

export interface VisualModelState {
  thermalGlow: number; // 0..1
  rodInsertion: number; // 0..1 (1 = fully inserted)
  voidOrSteamFraction: number; // 0..1
  coolantFlowRate: number; // 0..1.4
  structuralDisruption: number; // 0..1 (conceptual shield/containment stress/breach)
  confinementActive: boolean;
  eccsFlowActive: boolean;
  residualHeatMode: boolean;
}

export interface NuclearSimulationSnapshot {
  modelId: ReactorModelId;
  scenarioId: string;
  operatingState: ReactorOperatingState;
  simTimeSec: number;
  progress: number; // 0..1
  activeStageIndex: number;
  params: NuclearControlParams;
  metrics: TelemetryMetric[];
  visual: VisualModelState;
  defenceLayers: DefenceInDepthLayer[];
  causeConsequenceStepVi: string;
  trendHistory: TrendPoint[];
}

export interface SavedNuclearSession {
  id: string;
  name: string;
  modelId: ReactorModelId;
  scenarioId: string;
  viewMode: ViewMode;
  progress: number;
  params: NuclearControlParams;
  summaryThermal: string;
  operatingState: ReactorOperatingState;
  createdAt: string;
}
