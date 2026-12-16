import type {
  HydratedExperimentRecord,
  ModelType,
  ValidationCheckStatus,
  ValidationQualityStatus,
} from '../types.ts';
import type { P3SceneOverlayData } from '../p3/types.ts';

export type AccuracyLevel = ValidationQualityStatus;

export type P2DemonstratorId =
  | 'DEMO_A_MOLECULAR'
  | 'DEMO_B_HBOND'
  | 'DEMO_C_ION_HYDRATION'
  | 'DEMO_D_REACTION_TIMELINE'
  | 'DEMO_E_COULOMB_PHYSICAL';

export type ModelAdapterKind =
  | 'STATIC_MODEL_ADAPTER'
  | 'KEYFRAME_MODEL_ADAPTER'
  | 'ANALYTICAL_MODEL_ADAPTER'
  | 'NUMERICAL_MODEL_ADAPTER'
  | 'MOLECULAR_DYNAMICS_ADAPTER'
  | 'REACTION_MODEL_ADAPTER';

export type LabToolMode =
  | 'select'
  | 'move'
  | 'rotate'
  | 'zoom_pan'
  | 'measure'
  | 'label'
  | 'highlight'
  | 'inspect_connection'
  | 'layer_control'
  | 'observe';

export type MolecularVisualMode =
  | 'ball-and-stick'
  | 'stick'
  | 'wireframe'
  | 'space-filling'
  | 'element-labels'
  | 'charge-visualization';

export type VisualizationLayerKey =
  | 'L1_MACROSCOPIC'
  | 'L2_MOLECULAR'
  | 'L3_ELECTRONIC'
  | 'L4_FIELD'
  | 'L5_ANNOTATIONS';

export interface LabAtomNode {
  id: number;
  element: string;
  atomicNumber: number;
  localPosition: [number, number, number];
  formalCharge: number;
  partialCharge?: number | null;
  label: string;
  donorAcceptorRole?: 'donor_H' | 'donor_heavy' | 'acceptor' | 'none';
}

export interface LabBondEdge {
  id: string;
  molecularObjectId: string;
  atomA: number;
  atomB: number;
  order: 1 | 2 | 3;
  aromatic?: boolean;
  changeType?: 'cleaved' | 'formed' | 'order_shift' | 'proton_hop' | 'electron_transfer' | 'coordination';
  modelProvidedChange: boolean;
}

export type LabObjectKind = 'atomic' | 'molecular' | 'ionic' | 'physical';

export type PhysicalObjectShape =
  | 'charged_sphere'
  | 'particle'
  | 'vessel'
  | 'surface_plate'
  | 'boundary_plane'
  | 'field_zone'
  | 'observation_marker';

export interface BaseLabObject {
  id: string;
  kind: LabObjectKind;
  name: string;
  position: [number, number, number];
  rotationEuler: [number, number, number];
  scale: number;
  layerDepthZ: number;
  visible: boolean;
  protectedScientific: boolean;
  editableTransform: 'none' | 'position' | 'position_and_rotation';
  temporaryVisual?: boolean;
  sourceProvenance: string;
}

export interface AtomicSceneObject extends BaseLabObject {
  kind: 'atomic';
  element: string;
  atomicNumber: number;
  formalCharge: number;
  radiusVis: number;
}

export interface MolecularSceneObject extends BaseLabObject {
  kind: 'molecular';
  formula: string;
  canonicalRefId: string | null;
  presetId: string | null;
  molecularCharge: number;
  atoms: LabAtomNode[];
  bonds: LabBondEdge[];
  has3DCoordinates: boolean;
  partialChargesAvailable: boolean;
  dipoleAvailable: boolean;
  dipoleVector?: [number, number, number];
}

export interface IonicSceneObject extends BaseLabObject {
  kind: 'ionic';
  formula: string;
  element: string;
  atomicNumber: number;
  charge: number;
  radiusVis: number;
  hydrationShellCount: number;
  showHydrationShell: boolean;
}

export interface PhysicalSceneObject extends BaseLabObject {
  kind: 'physical';
  physicalShape: PhysicalObjectShape;
  phaseOrMedium: string;
  chargeCoulombs?: number;
  massKg?: number;
  radiusMeters?: number;
  colorHex: string;
  dimensions: [number, number, number];
  note?: string;
}

export type LabSceneObject =
  | AtomicSceneObject
  | MolecularSceneObject
  | IonicSceneObject
  | PhysicalSceneObject;

export interface LabInteractionLink {
  id: string;
  kind: 'hydrogen_bond' | 'ion_dipole' | 'electrostatic' | 'adsorption' | 'proton_transfer' | 'redox';
  fromObjectId: string;
  toObjectId: string;
  fromAtomId?: number;
  toAtomId?: number;
  label: string;
  source: 'ANALYTICAL' | 'CONCEPTUAL' | 'KEYFRAME';
  colorHex: string;
  distanceLabel?: string;
}

export interface LabFieldVector {
  id: string;
  origin: [number, number, number];
  direction: [number, number, number];
  magnitudeScaled: number;
  label: string;
  colorHex: string;
}

export interface LabFieldOverlay {
  available: boolean;
  source: 'ANALYTICAL' | 'NONE';
  summary: string;
  vectors: LabFieldVector[];
  potentialEnergyJ: number | null;
  forceMagnitudeN: number | null;
}

export interface LabMacroscopicState {
  vesselVisible: boolean;
  solutionColorHex: string;
  solutionOpacity: number;
  precipitateVisible: boolean;
  precipitateColorHex: string;
  precipitateFraction: number;
  gasBubblesVisible: boolean;
  gasBubbleRate: number;
  temperatureK: number | null;
  phaseSummary: string;
  caption: string;
}

export interface CalculatedVariableReadout {
  key: string;
  symbol: string;
  name: string;
  value: number | string;
  unit: string;
  isCalculated: boolean;
  assumptions: string;
}

export interface LabParameterValue {
  key: string;
  label: string;
  symbol: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  editable: boolean;
}

export interface LabScientificState {
  stateVersion: string;
  experimentId: string;
  experimentTitle: string;
  modelType: ModelType;
  adapterId: string;
  adapterKind: ModelAdapterKind;
  accuracyLevel: ValidationQualityStatus;
  validationStatus: ValidationCheckStatus;
  timeDependent: boolean;
  limitations: string[];
  objects: Record<string, LabSceneObject>;
  objectOrder: string[];
  interactionLinks: LabInteractionLink[];
  fieldOverlay: LabFieldOverlay;
  macroscopicState: LabMacroscopicState;
  parameters: Record<string, LabParameterValue>;
  calculatedVariables: CalculatedVariableReadout[];
  activeEquationText: string;
  bondChangesProvenanceNote: string;
  p3SceneOverlay?: P3SceneOverlayData;
}

export interface LabCustomAnnotation {
  id: string;
  targetObjectId: string;
  targetAtomId?: number;
  text: string;
  createdAtIso: string;
  isUserCustom: boolean;
}

export interface LabVisualState {
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    projection: 'perspective' | 'orthographic';
    orbitLocked: boolean;
    activePreset: 'tilt25d' | 'top' | 'front' | 'side';
  };
  layers: Record<VisualizationLayerKey, boolean>;
  molecularDisplayMode: MolecularVisualMode;
  showHydrogens: boolean;
  hiddenObjectIds: string[];
  highlightedObjectIds: string[];
  reducedComplexity: boolean;
  customLabels: LabCustomAnnotation[];
}

export interface LabMeasurementPoint {
  objectId: string;
  atomId?: number;
  worldPos: [number, number, number];
  label: string;
}

export interface LabMeasurementReadout {
  kind: 'distance' | 'angle';
  value: number;
  unit: string;
  points: [number, number, number][];
  scaleNote: string;
}

export interface LabInteractionState {
  activeTool: LabToolMode;
  selectedObjectId: string | null;
  selectedAtomKey: { objectId: string; atomId: number } | null;
  selectedBondId: string | null;
  selectedGroupIds: string[];
  measureSelections: LabMeasurementPoint[];
  measuredReadout: LabMeasurementReadout | null;
  feedbackBanner: {
    kind: 'info' | 'warning' | 'blocked';
    message: string;
  } | null;
}

export interface LabTimelineStage {
  stageId: string;
  order: number;
  label: string;
  title: string;
  startProgress: number;
  endProgress: number;
  scientificExplanation: string;
  evidenceSource: string;
  validationStatus: ValidationCheckStatus;
  isConceptualTransition: boolean;
  participatingIds: string[];
  eventMarkerLabel?: string;
}

export interface LabTimelineState {
  stages: LabTimelineStage[];
  currentStageIndex: number;
  progress: number; // 0..1 deterministic parameter
  playbackStatus: 'stopped' | 'playing' | 'paused';
  playbackSpeed: 0.5 | 1 | 2;
}

export interface LabObservationEntry {
  id: string;
  experimentId: string;
  createdAtIso: string;
  modelTimeLabel: string;
  stageId: string;
  stageLabel: string;
  selectedEntityId: string | null;
  selectedEntityLabel: string;
  category: 'CALCULATED_OBSERVATION' | 'CONCEPTUAL_VISUAL_EVENT' | 'USER_NOTE';
  observedChange: string;
  userNote: string;
  relatedVariable: string;
  referenceState: string;
}

export interface LabEngineUndoSnapshot {
  scientificTransforms: Record<
    string,
    { position: [number, number, number]; rotationEuler: [number, number, number] }
  >;
  temporaryObjects: PhysicalSceneObject[];
  visual: Pick<
    LabVisualState,
    'layers' | 'molecularDisplayMode' | 'showHydrogens' | 'hiddenObjectIds' | 'highlightedObjectIds' | 'customLabels'
  >;
}

export interface LabWorkspaceState {
  sourceKind: 'demonstrator' | 'p1_experiment';
  sourceId: string;
  hydratedExperiment: HydratedExperimentRecord | null;
  initialScientificSnapshot: LabScientificState;
  scientific: LabScientificState;
  visual: LabVisualState;
  interaction: LabInteractionState;
  timeline: LabTimelineState;
  observations: LabObservationEntry[];
  undoStack: LabEngineUndoSnapshot[];
  redoStack: LabEngineUndoSnapshot[];
}
