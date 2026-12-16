import type { ReactionChamberDatabase } from '../../reactionChamber/types.ts';
import type { HydratedExperimentRecord } from '../types.ts';
import {
  buildDemonstratorInitialBundle,
  buildLabBundleFromP1Experiment,
} from './demonstrators.ts';
import { evaluateAdapterIntoScientificState } from './modelAdapters.ts';
import type {
  LabCustomAnnotation,
  LabEngineUndoSnapshot,
  LabMeasurementPoint,
  LabMeasurementReadout,
  LabObservationEntry,
  LabSceneObject,
  LabToolMode,
  LabVisualState,
  LabWorkspaceState,
  MolecularVisualMode,
  P2DemonstratorId,
  PhysicalSceneObject,
  VisualizationLayerKey,
} from './types.ts';

const OBS_STORAGE_PREFIX = 'chemlab_p2_observations_v1_';
const LABELS_STORAGE_PREFIX = 'chemlab_p2_labels_v1_';

export const DEFAULT_TILT_25D_CAMERA: LabVisualState['camera'] = {
  position: [6.8, 5.2, 8.2],
  target: [0, 0.25, 0],
  projection: 'perspective',
  orbitLocked: false,
  activePreset: 'tilt25d',
};

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadPersistedObservations(experimentId: string): LabObservationEntry[] {
  if (!canUseLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(`${OBS_STORAGE_PREFIX}${experimentId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersistedObservations(
  experimentId: string,
  entries: LabObservationEntry[]
): void {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(
      `${OBS_STORAGE_PREFIX}${experimentId}`,
      JSON.stringify(entries.slice(0, 120))
    );
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadPersistedCustomLabels(experimentId: string): LabCustomAnnotation[] {
  if (!canUseLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(`${LABELS_STORAGE_PREFIX}${experimentId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersistedCustomLabels(
  experimentId: string,
  labels: LabCustomAnnotation[]
): void {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(
      `${LABELS_STORAGE_PREFIX}${experimentId}`,
      JSON.stringify(labels.slice(0, 80))
    );
  } catch {
    // ignore quota errors
  }
}

export function buildWorkspaceSessionExportJson(state: LabWorkspaceState): string {
  return JSON.stringify(
    {
      schemaVersion: 'p2-export-1.0.0',
      exportedAt: new Date().toISOString(),
      experimentId: state.scientific.experimentId,
      experimentTitle: state.scientific.experimentTitle,
      adapterId: state.scientific.adapterId,
      adapterKind: state.scientific.adapterKind,
      accuracyLevel: state.scientific.accuracyLevel,
      timelineProgress: state.timeline.progress,
      currentStage: state.timeline.stages[state.timeline.currentStageIndex] ?? null,
      parameters: state.scientific.parameters,
      calculatedVariables: state.scientific.calculatedVariables,
      observations: state.observations,
      customAnnotations: state.visual.customLabels,
    },
    null,
    2
  );
}

function captureUndoSnapshot(state: LabWorkspaceState): LabEngineUndoSnapshot {
  const scientificTransforms: LabEngineUndoSnapshot['scientificTransforms'] = {};
  const temporaryObjects: PhysicalSceneObject[] = [];
  for (const id of state.scientific.objectOrder) {
    const obj = state.scientific.objects[id];
    if (!obj) continue;
    scientificTransforms[id] = {
      position: [...obj.position] as [number, number, number],
      rotationEuler: [...obj.rotationEuler] as [number, number, number],
    };
    if (obj.temporaryVisual && obj.kind === 'physical') {
      temporaryObjects.push(obj);
    }
  }
  return {
    scientificTransforms,
    temporaryObjects,
    visual: {
      layers: { ...state.visual.layers },
      molecularDisplayMode: state.visual.molecularDisplayMode,
      showHydrogens: state.visual.showHydrogens,
      hiddenObjectIds: [...state.visual.hiddenObjectIds],
      highlightedObjectIds: [...state.visual.highlightedObjectIds],
      customLabels: [...state.visual.customLabels],
    },
  };
}

function pushUndo(state: LabWorkspaceState): Pick<LabWorkspaceState, 'undoStack' | 'redoStack'> {
  return {
    undoStack: [...state.undoStack.slice(-29), captureUndoSnapshot(state)],
    redoStack: [],
  };
}

function applyUndoSnapshot(
  state: LabWorkspaceState,
  snap: LabEngineUndoSnapshot
): LabWorkspaceState {
  // Rebuild objects with restored transforms and temporary visual objects
  const baseOrder = state.scientific.objectOrder.filter((id) => !state.scientific.objects[id]?.temporaryVisual);
  const nextObjects: Record<string, LabSceneObject> = {};
  for (const id of baseOrder) {
    const obj = state.scientific.objects[id];
    if (!obj) continue;
    const tf = snap.scientificTransforms[id];
    nextObjects[id] = tf
      ? {
          ...obj,
          position: [...tf.position] as [number, number, number],
          rotationEuler: [...tf.rotationEuler] as [number, number, number],
        }
      : obj;
  }
  const nextOrder = [...baseOrder];
  for (const tmp of snap.temporaryObjects) {
    nextObjects[tmp.id] = tmp;
    if (!nextOrder.includes(tmp.id)) nextOrder.push(tmp.id);
  }

  const reEvaluated = evaluateAdapterIntoScientificState(
    { ...state.scientific, objects: nextObjects, objectOrder: nextOrder },
    state.timeline.progress,
    state.timeline.currentStageIndex,
    state.timeline.stages[state.timeline.currentStageIndex]?.stageId ?? 'stage_1'
  );

  savePersistedCustomLabels(state.scientific.experimentId, snap.visual.customLabels);

  return {
    ...state,
    scientific: reEvaluated,
    visual: {
      ...state.visual,
      layers: { ...snap.visual.layers },
      molecularDisplayMode: snap.visual.molecularDisplayMode,
      showHydrogens: snap.visual.showHydrogens,
      hiddenObjectIds: [...snap.visual.hiddenObjectIds],
      highlightedObjectIds: [...snap.visual.highlightedObjectIds],
      customLabels: [...snap.visual.customLabels],
    },
  };
}

function computeMeasurementReadout(
  points: LabMeasurementPoint[],
  experimentId: string
): LabMeasurementReadout | null {
  const isPhysicalMeters = experimentId === 'P-004' || experimentId === 'DEMO_E_COULOMB_PHYSICAL';
  const unitFactor = isPhysicalMeters ? 0.1 : 1;
  const unitLabel = isPhysicalMeters ? 'm' : 'Å';
  const scaleNote = isPhysicalMeters
    ? 'Calibrated 2.5D physical bench scale (1 scene unit = 0.10 m).'
    : 'Visual scene distance in Angstrom-calibrated molecular units (illustrative if non-bonded).';

  if (points.length === 2) {
    const a = points[0].worldPos;
    const b = points[1].worldPos;
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * unitFactor;
    return {
      kind: 'distance',
      value: Number(dist.toFixed(4)),
      unit: unitLabel,
      points: [a, b],
      scaleNote,
    };
  }

  if (points.length === 3) {
    const [p1, vertex, p3] = points.map((p) => p.worldPos);
    const v1 = [p1[0] - vertex[0], p1[1] - vertex[1], p1[2] - vertex[2]];
    const v2 = [p3[0] - vertex[0], p3[1] - vertex[1], p3[2] - vertex[2]];
    const m1 = Math.hypot(v1[0], v1[1], v1[2]);
    const m2 = Math.hypot(v2[0], v2[1], v2[2]);
    if (m1 < 1e-6 || m2 < 1e-6) return null;
    const cos = Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (m1 * m2)));
    const deg = (Math.acos(cos) * 180) / Math.PI;
    return {
      kind: 'angle',
      value: Number(deg.toFixed(2)),
      unit: '°',
      points: [p1, vertex, p3],
      scaleNote: 'Visual three-point spatial angle centered at second selected point.',
    };
  }
  return null;
}

export function createInitialLabWorkspaceState(params: {
  sourceKind: 'demonstrator' | 'p1_experiment';
  demonstratorId?: P2DemonstratorId;
  p1Experiment?: HydratedExperimentRecord | null;
  reactionChamberDb: ReactionChamberDatabase | null;
}): LabWorkspaceState {
  const { sourceKind, demonstratorId = 'DEMO_A_MOLECULAR', p1Experiment, reactionChamberDb } = params;
  const bundle =
    sourceKind === 'p1_experiment' && p1Experiment
      ? buildLabBundleFromP1Experiment(p1Experiment, reactionChamberDb)
      : buildDemonstratorInitialBundle(demonstratorId, reactionChamberDb);

  const expId = bundle.scientific.experimentId;
  const defaultShowField = bundle.scientific.fieldOverlay.available;
  const defaultShowMacro = bundle.scientific.macroscopicState.vesselVisible || bundle.scientific.macroscopicState.precipitateVisible;

  return {
    sourceKind,
    sourceId: sourceKind === 'p1_experiment' && p1Experiment ? p1Experiment.id : demonstratorId,
    hydratedExperiment: p1Experiment ?? null,
    initialScientificSnapshot: structuredClone(bundle.scientific),
    scientific: bundle.scientific,
    visual: {
      camera: { ...DEFAULT_TILT_25D_CAMERA },
      layers: {
        L1_MACROSCOPIC: defaultShowMacro,
        L2_MOLECULAR: true,
        L3_ELECTRONIC: true,
        L4_FIELD: defaultShowField,
        L5_ANNOTATIONS: true,
      },
      molecularDisplayMode: 'ball-and-stick',
      showHydrogens: true,
      hiddenObjectIds: [],
      highlightedObjectIds: [],
      reducedComplexity: false,
      customLabels: loadPersistedCustomLabels(expId),
    },
    interaction: {
      activeTool: 'select',
      selectedObjectId: bundle.scientific.objectOrder.find((id) => id !== 'phys_bench_surface') ?? null,
      selectedAtomKey: null,
      selectedBondId: null,
      selectedGroupIds: [],
      measureSelections: [],
      measuredReadout: null,
      feedbackBanner: null,
    },
    timeline: {
      stages: bundle.stages,
      currentStageIndex: 0,
      progress: 0,
      playbackStatus: 'stopped',
      playbackSpeed: 1,
    },
    observations: loadPersistedObservations(expId),
    undoStack: [],
    redoStack: [],
  };
}

export type LabWorkspaceAction =
  | { type: 'SET_TOOL'; tool: LabToolMode }
  | { type: 'SELECT_OBJECT'; objectId: string | null; appendGroup?: boolean }
  | { type: 'SELECT_ATOM'; objectId: string; atomId: number }
  | { type: 'SELECT_BOND'; bondId: string | null }
  | { type: 'MOVE_OBJECTS'; updates: Array<{ objectId: string; position: [number, number, number] }> }
  | { type: 'ROTATE_OBJECT'; objectId: string; rotationEuler: [number, number, number] }
  | { type: 'RESET_OBJECT_TRANSFORM'; objectId: string }
  | { type: 'TOGGLE_OBJECT_VISIBILITY'; objectId: string }
  | { type: 'TOGGLE_HIGHLIGHT'; objectId: string }
  | { type: 'CLEAR_HIGHLIGHTS' }
  | { type: 'ADD_TEMPORARY_MARKER'; name: string; position: [number, number, number] }
  | { type: 'DELETE_OBJECT'; objectId: string }
  | { type: 'TOGGLE_LAYER'; layer: VisualizationLayerKey }
  | { type: 'SET_DISPLAY_MODE'; mode: MolecularVisualMode }
  | { type: 'TOGGLE_HYDROGENS' }
  | { type: 'TOGGLE_REDUCED_COMPLEXITY' }
  | { type: 'UPDATE_CAMERA'; camera: Partial<LabVisualState['camera']> }
  | { type: 'SET_PARAMETER'; key: string; value: number }
  | { type: 'ADD_MEASURE_POINT'; point: LabMeasurementPoint }
  | { type: 'CLEAR_MEASUREMENTS' }
  | { type: 'ADD_CUSTOM_LABEL'; targetObjectId: string; targetAtomId?: number; text: string }
  | { type: 'REMOVE_CUSTOM_LABEL'; labelId: string }
  | { type: 'ADD_OBSERVATION'; category: LabObservationEntry['category']; observedChange: string; userNote: string; relatedVariable?: string }
  | { type: 'DELETE_OBSERVATION'; observationId: string }
  | { type: 'CLEAR_FEEDBACK' }
  | { type: 'PLAY_TIMELINE' }
  | { type: 'PAUSE_TIMELINE' }
  | { type: 'STOP_TIMELINE' }
  | { type: 'RESET_ALL' }
  | { type: 'NEXT_STAGE' }
  | { type: 'PREV_STAGE' }
  | { type: 'SEEK_PROGRESS'; progress: number }
  | { type: 'TICK_TIMELINE'; dtSeconds: number }
  | { type: 'SET_PLAYBACK_SPEED'; speed: 0.5 | 1 | 2 }
  | { type: 'UNDO' }
  | { type: 'REDO' };

function stageIndexForProgress(stages: LabWorkspaceState['timeline']['stages'], progress: number): number {
  if (stages.length === 0) return 0;
  for (let i = 0; i < stages.length; i++) {
    if (progress <= stages[i].endProgress + 1e-4) return i;
  }
  return stages.length - 1;
}

export function labWorkspaceReducer(
  state: LabWorkspaceState,
  action: LabWorkspaceAction
): LabWorkspaceState {
  switch (action.type) {
    case 'SET_TOOL':
      return {
        ...state,
        interaction: {
          ...state.interaction,
          activeTool: action.tool,
          feedbackBanner:
            action.tool === 'measure'
              ? { kind: 'info', message: 'Measure Tool: Click 2 points for distance or 3 points for angle.' }
              : null,
        },
      };

    case 'SELECT_OBJECT': {
      const nextGroup = action.appendGroup && action.objectId
        ? state.interaction.selectedGroupIds.includes(action.objectId)
          ? state.interaction.selectedGroupIds.filter((id) => id !== action.objectId)
          : [...state.interaction.selectedGroupIds, action.objectId]
        : action.objectId
          ? [action.objectId]
          : [];
      return {
        ...state,
        interaction: {
          ...state.interaction,
          selectedObjectId: action.objectId,
          selectedAtomKey: null,
          selectedBondId: null,
          selectedGroupIds: nextGroup,
          feedbackBanner: null,
        },
      };
    }

    case 'SELECT_ATOM':
      return {
        ...state,
        interaction: {
          ...state.interaction,
          selectedObjectId: action.objectId,
          selectedAtomKey: { objectId: action.objectId, atomId: action.atomId },
          selectedBondId: null,
          selectedGroupIds: [action.objectId],
          feedbackBanner: null,
        },
      };

    case 'SELECT_BOND':
      return {
        ...state,
        interaction: {
          ...state.interaction,
          selectedBondId: action.bondId,
          selectedAtomKey: null,
          feedbackBanner: null,
        },
      };

    case 'MOVE_OBJECTS': {
      if (action.updates.length === 0) return state;
      const blockedNames: string[] = [];
      const nextObjects = { ...state.scientific.objects };
      let changed = false;

      for (const upd of action.updates) {
        const obj = nextObjects[upd.objectId];
        if (!obj) continue;
        if (obj.editableTransform === 'none') {
          blockedNames.push(obj.name);
          continue;
        }
        changed = true;
        nextObjects[upd.objectId] = {
          ...obj,
          position: [
            Number(upd.position[0].toFixed(4)),
            Number(upd.position[1].toFixed(4)),
            Number(upd.position[2].toFixed(4)),
          ],
          layerDepthZ: Number(upd.position[2].toFixed(4)),
        };
      }

      if (!changed) {
        return {
          ...state,
          interaction: {
            ...state.interaction,
            feedbackBanner: {
              kind: 'blocked',
              message: `Protected reference object (${blockedNames.join(', ')}) cannot be dragged.`,
            },
          },
        };
      }

      const history = pushUndo(state);
      const updatedSci = evaluateAdapterIntoScientificState(
        { ...state.scientific, objects: nextObjects },
        state.timeline.progress,
        state.timeline.currentStageIndex,
        state.timeline.stages[state.timeline.currentStageIndex]?.stageId ?? 'stage_1'
      );

      return {
        ...state,
        ...history,
        scientific: updatedSci,
        interaction: {
          ...state.interaction,
          feedbackBanner: blockedNames.length
            ? { kind: 'warning', message: `Skipped locked reference object(s): ${blockedNames.join(', ')}` }
            : null,
        },
      };
    }

    case 'ROTATE_OBJECT': {
      const obj = state.scientific.objects[action.objectId];
      if (!obj) return state;
      if (obj.editableTransform !== 'position_and_rotation') {
        return {
          ...state,
          interaction: {
            ...state.interaction,
            feedbackBanner: {
              kind: 'blocked',
              message: `${obj.name} does not permit free scientific rotation in this model.`,
            },
          },
        };
      }
      const history = pushUndo(state);
      return {
        ...state,
        ...history,
        scientific: {
          ...state.scientific,
          objects: {
            ...state.scientific.objects,
            [obj.id]: {
              ...obj,
              rotationEuler: [
                Number(action.rotationEuler[0].toFixed(4)),
                Number(action.rotationEuler[1].toFixed(4)),
                Number(action.rotationEuler[2].toFixed(4)),
              ],
            },
          },
        },
      };
    }

    case 'RESET_OBJECT_TRANSFORM': {
      const orig = state.initialScientificSnapshot.objects[action.objectId];
      const current = state.scientific.objects[action.objectId];
      if (!orig || !current) return state;
      const history = pushUndo(state);
      const nextObjects = {
        ...state.scientific.objects,
        [action.objectId]: {
          ...current,
          position: [...orig.position] as [number, number, number],
          rotationEuler: [...orig.rotationEuler] as [number, number, number],
        },
      };
      return {
        ...state,
        ...history,
        scientific: evaluateAdapterIntoScientificState(
          { ...state.scientific, objects: nextObjects },
          state.timeline.progress,
          state.timeline.currentStageIndex,
          state.timeline.stages[state.timeline.currentStageIndex]?.stageId ?? 'stage_1'
        ),
      };
    }

    case 'TOGGLE_OBJECT_VISIBILITY': {
      const history = pushUndo(state);
      const hidden = state.visual.hiddenObjectIds.includes(action.objectId)
        ? state.visual.hiddenObjectIds.filter((id) => id !== action.objectId)
        : [...state.visual.hiddenObjectIds, action.objectId];
      return {
        ...state,
        ...history,
        visual: { ...state.visual, hiddenObjectIds: hidden },
      };
    }

    case 'TOGGLE_HIGHLIGHT': {
      const history = pushUndo(state);
      const next = state.visual.highlightedObjectIds.includes(action.objectId)
        ? state.visual.highlightedObjectIds.filter((id) => id !== action.objectId)
        : [...state.visual.highlightedObjectIds, action.objectId];
      return {
        ...state,
        ...history,
        visual: { ...state.visual, highlightedObjectIds: next },
      };
    }

    case 'CLEAR_HIGHLIGHTS': {
      const history = pushUndo(state);
      return {
        ...state,
        ...history,
        visual: { ...state.visual, highlightedObjectIds: [] },
      };
    }

    case 'ADD_TEMPORARY_MARKER': {
      const history = pushUndo(state);
      const id = `tmp_marker_${Date.now()}`;
      const marker: PhysicalSceneObject = {
        id,
        kind: 'physical',
        name: action.name.trim() || 'Observation Probe',
        position: action.position,
        rotationEuler: [0, 0, 0],
        scale: 1,
        layerDepthZ: action.position[2],
        visible: true,
        protectedScientific: false,
        editableTransform: 'position',
        temporaryVisual: true,
        sourceProvenance: 'User Temporary Observation Marker',
        physicalShape: 'observation_marker',
        phaseOrMedium: 'Visual Marker',
        colorHex: '#F59E0B',
        dimensions: [0.34, 0.34, 0.34],
        note: 'Temporary visual marker (not part of the underlying scientific model).',
      };
      return {
        ...state,
        ...history,
        scientific: {
          ...state.scientific,
          objects: { ...state.scientific.objects, [id]: marker },
          objectOrder: [...state.scientific.objectOrder, id],
        },
        interaction: {
          ...state.interaction,
          selectedObjectId: id,
          feedbackBanner: { kind: 'info', message: `Added temporary marker "${marker.name}".` },
        },
      };
    }

    case 'DELETE_OBJECT': {
      const target = state.scientific.objects[action.objectId];
      if (!target) return state;
      if (target.protectedScientific || !target.temporaryVisual) {
        return {
          ...state,
          interaction: {
            ...state.interaction,
            feedbackBanner: {
              kind: 'blocked',
              message: `Blocked: "${target.name}" is a protected scientific participant. Use Toggle Visibility instead.`,
            },
          },
        };
      }
      const history = pushUndo(state);
      const nextObjects = { ...state.scientific.objects };
      delete nextObjects[action.objectId];
      return {
        ...state,
        ...history,
        scientific: {
          ...state.scientific,
          objects: nextObjects,
          objectOrder: state.scientific.objectOrder.filter((id) => id !== action.objectId),
        },
        interaction: {
          ...state.interaction,
          selectedObjectId:
            state.interaction.selectedObjectId === action.objectId ? null : state.interaction.selectedObjectId,
        },
      };
    }

    case 'TOGGLE_LAYER': {
      const history = pushUndo(state);
      return {
        ...state,
        ...history,
        visual: {
          ...state.visual,
          layers: {
            ...state.visual.layers,
            [action.layer]: !state.visual.layers[action.layer],
          },
        },
      };
    }

    case 'SET_DISPLAY_MODE': {
      const history = pushUndo(state);
      return {
        ...state,
        ...history,
        visual: { ...state.visual, molecularDisplayMode: action.mode },
      };
    }

    case 'TOGGLE_HYDROGENS': {
      const history = pushUndo(state);
      return {
        ...state,
        ...history,
        visual: { ...state.visual, showHydrogens: !state.visual.showHydrogens },
      };
    }

    case 'TOGGLE_REDUCED_COMPLEXITY':
      return {
        ...state,
        visual: { ...state.visual, reducedComplexity: !state.visual.reducedComplexity },
      };

    case 'UPDATE_CAMERA':
      // Camera changes STRICTLY update VisualState without touching ScientificState!
      return {
        ...state,
        visual: {
          ...state.visual,
          camera: { ...state.visual.camera, ...action.camera },
        },
      };

    case 'SET_PARAMETER': {
      const param = state.scientific.parameters[action.key];
      if (!param || !param.editable) return state;
      const clampedVal = Math.max(param.min, Math.min(param.max, action.value));
      const nextParams = {
        ...state.scientific.parameters,
        [action.key]: { ...param, value: clampedVal },
      };
      const updatedSci = evaluateAdapterIntoScientificState(
        { ...state.scientific, parameters: nextParams },
        state.timeline.progress,
        state.timeline.currentStageIndex,
        state.timeline.stages[state.timeline.currentStageIndex]?.stageId ?? 'stage_1'
      );
      return {
        ...state,
        scientific: updatedSci,
      };
    }

    case 'ADD_MEASURE_POINT': {
      const nextPts =
        state.interaction.measureSelections.length >= 3
          ? [action.point]
          : [...state.interaction.measureSelections, action.point];
      return {
        ...state,
        interaction: {
          ...state.interaction,
          measureSelections: nextPts,
          measuredReadout: computeMeasurementReadout(nextPts, state.scientific.experimentId),
        },
      };
    }

    case 'CLEAR_MEASUREMENTS':
      return {
        ...state,
        interaction: {
          ...state.interaction,
          measureSelections: [],
          measuredReadout: null,
        },
      };

    case 'ADD_CUSTOM_LABEL': {
      const clean = action.text.trim().slice(0, 90);
      if (!clean) return state;
      const history = pushUndo(state);
      const nextLabels: LabCustomAnnotation[] = [
        ...state.visual.customLabels,
        {
          id: `lbl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          targetObjectId: action.targetObjectId,
          targetAtomId: action.targetAtomId,
          text: clean,
          createdAtIso: new Date().toISOString(),
          isUserCustom: true,
        },
      ];
      savePersistedCustomLabels(state.scientific.experimentId, nextLabels);
      return {
        ...state,
        ...history,
        visual: { ...state.visual, customLabels: nextLabels },
      };
    }

    case 'REMOVE_CUSTOM_LABEL': {
      const history = pushUndo(state);
      const nextLabels = state.visual.customLabels.filter((l) => l.id !== action.labelId);
      savePersistedCustomLabels(state.scientific.experimentId, nextLabels);
      return {
        ...state,
        ...history,
        visual: { ...state.visual, customLabels: nextLabels },
      };
    }

    case 'ADD_OBSERVATION': {
      const stage = state.timeline.stages[state.timeline.currentStageIndex];
      const selObj = state.interaction.selectedObjectId
        ? state.scientific.objects[state.interaction.selectedObjectId]
        : null;
      const entry: LabObservationEntry = {
        id: `obs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        experimentId: state.scientific.experimentId,
        createdAtIso: new Date().toISOString(),
        modelTimeLabel: `τ=${(state.timeline.progress * 100).toFixed(0)}%`,
        stageId: stage?.stageId ?? 'stage_1',
        stageLabel: stage?.label ?? 'INITIAL STATE',
        selectedEntityId: selObj?.id ?? null,
        selectedEntityLabel: selObj?.name ?? 'Full Scene',
        category: action.category,
        observedChange: action.observedChange.trim() || 'Recorded laboratory state observation',
        userNote: action.userNote.trim(),
        relatedVariable:
          action.relatedVariable ??
          (state.scientific.calculatedVariables[0]
            ? `${state.scientific.calculatedVariables[0].symbol} = ${state.scientific.calculatedVariables[0].value} ${state.scientific.calculatedVariables[0].unit}`
            : 'None'),
        referenceState: `Adapter: ${state.scientific.adapterId} · Accuracy: ${state.scientific.accuracyLevel}`,
      };
      const nextObs = [entry, ...state.observations];
      savePersistedObservations(state.scientific.experimentId, nextObs);
      return {
        ...state,
        observations: nextObs,
        interaction: {
          ...state.interaction,
          feedbackBanner: { kind: 'info', message: `Observation saved (${entry.category}).` },
        },
      };
    }

    case 'DELETE_OBSERVATION': {
      const nextObs = state.observations.filter((o) => o.id !== action.observationId);
      savePersistedObservations(state.scientific.experimentId, nextObs);
      return { ...state, observations: nextObs };
    }

    case 'CLEAR_FEEDBACK':
      return { ...state, interaction: { ...state.interaction, feedbackBanner: null } };

    case 'PLAY_TIMELINE':
      return {
        ...state,
        timeline: {
          ...state.timeline,
          progress: state.timeline.progress >= 0.999 ? 0 : state.timeline.progress,
          playbackStatus: 'playing',
        },
      };

    case 'PAUSE_TIMELINE':
      return { ...state, timeline: { ...state.timeline, playbackStatus: 'paused' } };

    case 'STOP_TIMELINE': {
      const idx = 0;
      const stageId = state.timeline.stages[idx]?.stageId ?? 'stage_1';
      return {
        ...state,
        scientific: evaluateAdapterIntoScientificState(state.scientific, 0, idx, stageId),
        timeline: { ...state.timeline, progress: 0, currentStageIndex: idx, playbackStatus: 'stopped' },
      };
    }

    case 'RESET_ALL': {
      const fresh = structuredClone(state.initialScientificSnapshot);
      return {
        ...state,
        scientific: fresh,
        visual: {
          ...state.visual,
          camera: { ...DEFAULT_TILT_25D_CAMERA },
          hiddenObjectIds: [],
          highlightedObjectIds: [],
        },
        interaction: {
          ...state.interaction,
          measureSelections: [],
          measuredReadout: null,
          feedbackBanner: { kind: 'info', message: 'Restored validated initial experiment state.' },
        },
        timeline: {
          ...state.timeline,
          progress: 0,
          currentStageIndex: 0,
          playbackStatus: 'stopped',
        },
        undoStack: [],
        redoStack: [],
      };
    }

    case 'NEXT_STAGE': {
      const nextIdx = Math.min(state.timeline.stages.length - 1, state.timeline.currentStageIndex + 1);
      const stage = state.timeline.stages[nextIdx];
      const nextProg = stage ? (stage.startProgress + stage.endProgress) * 0.5 : state.timeline.progress;
      return {
        ...state,
        scientific: evaluateAdapterIntoScientificState(
          state.scientific,
          nextProg,
          nextIdx,
          stage?.stageId ?? 'stage_1'
        ),
        timeline: { ...state.timeline, currentStageIndex: nextIdx, progress: nextProg, playbackStatus: 'paused' },
      };
    }

    case 'PREV_STAGE': {
      const prevIdx = Math.max(0, state.timeline.currentStageIndex - 1);
      const stage = state.timeline.stages[prevIdx];
      const prevProg = stage ? (stage.startProgress + stage.endProgress) * 0.5 : 0;
      return {
        ...state,
        scientific: evaluateAdapterIntoScientificState(
          state.scientific,
          prevProg,
          prevIdx,
          stage?.stageId ?? 'stage_1'
        ),
        timeline: { ...state.timeline, currentStageIndex: prevIdx, progress: prevProg, playbackStatus: 'paused' },
      };
    }

    case 'SEEK_PROGRESS': {
      const clamped = Math.max(0, Math.min(1, action.progress));
      const idx = stageIndexForProgress(state.timeline.stages, clamped);
      const stageId = state.timeline.stages[idx]?.stageId ?? 'stage_1';
      return {
        ...state,
        scientific: evaluateAdapterIntoScientificState(state.scientific, clamped, idx, stageId),
        timeline: { ...state.timeline, progress: clamped, currentStageIndex: idx },
      };
    }

    case 'TICK_TIMELINE': {
      if (state.timeline.playbackStatus !== 'playing') return state;
      const durationSec = 9;
      const nextProg = state.timeline.progress + (action.dtSeconds * state.timeline.playbackSpeed) / durationSec;
      if (nextProg >= 1) {
        const lastIdx = Math.max(0, state.timeline.stages.length - 1);
        const stageId = state.timeline.stages[lastIdx]?.stageId ?? 'stage_1';
        return {
          ...state,
          scientific: evaluateAdapterIntoScientificState(state.scientific, 1, lastIdx, stageId),
          timeline: { ...state.timeline, progress: 1, currentStageIndex: lastIdx, playbackStatus: 'paused' },
        };
      }
      const idx = stageIndexForProgress(state.timeline.stages, nextProg);
      const stageId = state.timeline.stages[idx]?.stageId ?? 'stage_1';
      return {
        ...state,
        scientific: evaluateAdapterIntoScientificState(state.scientific, nextProg, idx, stageId),
        timeline: { ...state.timeline, progress: nextProg, currentStageIndex: idx },
      };
    }

    case 'SET_PLAYBACK_SPEED':
      return { ...state, timeline: { ...state.timeline, playbackSpeed: action.speed } };

    case 'UNDO': {
      if (state.undoStack.length === 0) return state;
      const prev = state.undoStack[state.undoStack.length - 1];
      const currentSnap = captureUndoSnapshot(state);
      const restored = applyUndoSnapshot(state, prev);
      return {
        ...restored,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack.slice(-29), currentSnap],
      };
    }

    case 'REDO': {
      if (state.redoStack.length === 0) return state;
      const next = state.redoStack[state.redoStack.length - 1];
      const currentSnap = captureUndoSnapshot(state);
      const restored = applyUndoSnapshot(state, next);
      return {
        ...restored,
        undoStack: [...state.undoStack.slice(-29), currentSnap],
        redoStack: state.redoStack.slice(0, -1),
      };
    }

    default:
      return state;
  }
}
