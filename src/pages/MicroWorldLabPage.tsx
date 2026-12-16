import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  Box,
  Compass,
  FlaskConical,
  Maximize2,
  Orbit,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import {
  ALL_118_ELEMENTS,
  computeIonConfiguration,
} from '../chemistry/atomicData';
import { Atom3DViewer } from '../chemistry/components/Atom3DViewer';
import {
  MolecularViewport,
  type MolecularViewportHandle,
} from '../chemistry/components/MolecularViewport';
import { Orbital3DViewport } from '../chemistry/components/Orbital3DViewport';
import { analyzeMoleculeGeometry } from '../chemistry/geometryAnalytics';
import {
  buildIntermolecularPlan,
  type IntermolecularArrangement,
  type IntermolecularMode,
} from '../chemistry/intermolecularEngine';
import { resolveMolecule3DCascade } from '../chemistry/molResolver';
import {
  ORBITAL_DEFINITIONS,
  OVERLAP_SCENARIOS,
  evaluateOverlapState,
} from '../chemistry/orbitalEngine';
import { VERIFIED_MOLECULE_PRESETS, findVerifiedPreset } from '../chemistry/presets';
import { buildDefaultConfigFromAdapter, getModelAdapter } from '../chemistry/registry/adapterRegistry';
import { saveChemModel } from '../chemistry/savedModelsClient';
import { createInitialSceneDocument } from '../chemistry/sceneSchema';
import type {
  CameraPresetKind,
  InteractionToolMode,
  MeasurementReadout,
  MolecularSceneDocument,
  MoleculeData,
} from '../chemistry/types';
import { CurriculumWorkbenchPanel } from '../chemistry/microworld/CurriculumWorkbenchPanel';
import {
  ALL_CURRICULUM_TOPICS,
  GRADE_11_TOPICS,
  GRADE_12_TOPICS,
  MICRO_WORLD_GROUPS,
  REACTION_3D_TRAJECTORIES,
  SPECIALIZED_3D_MODELS,
  classifyMolecularBondingSummary,
  interpolateReactionTrajectory,
  type CurriculumTopicSpec,
  type MicroGroupId,
} from '../chemistry/microworld/microWorldData';

type SidebarSection = 'groups' | 'g11' | 'g12';
type CenterMode = 'molecule_3d' | 'atom_3d' | 'orbital_3d' | 'curriculum_workbench';

interface MicroSnapshot {
  groupId: MicroGroupId;
  topicId: string | null;
  centerMode: CenterMode;
  moleculeId: string;
  atomZ: number;
  atomIonCharge: number;
  orbitalId: string;
  overlapMode: 'orbital' | 'overlap';
  overlapId: string;
  reactionId: string;
  interMode: IntermolecularMode;
  timeline: number;
}

const PRESET_FORMULA_ALIAS: Record<string, string> = {
  methane: 'CH4',
  ethene: 'C2H4',
  ethyne: 'C2H2',
  benzene: 'C6H6',
  ethanol: 'C2H5OH',
  formaldehyde: 'CH2O',
  acetone: 'CH3COCH3',
  acetic_acid: 'CH3COOH',
  aspirin: 'aspirin',
  styrene: 'styrene',
  water: 'H2O',
  h2so4: 'H2SO4',
};

function readInitialMicroHash(): { topic?: string | null; group?: string | null; q?: string | null } {
  if (typeof window === 'undefined') return {};
  const h = window.location.hash;
  const idx = h.indexOf('?');
  if (idx === -1) return {};
  const params = new URLSearchParams(h.slice(idx + 1));
  return {
    topic: params.get('topic'),
    group: params.get('group'),
    q: params.get('q'),
  };
}

function makeSceneDocForMolecule(mol: MoleculeData): MolecularSceneDocument {
  const adapter = getModelAdapter('molecule_3d');
  const defaults = buildDefaultConfigFromAdapter(adapter);
  return createInitialSceneDocument(
    'molecule_3d',
    `${mol.name} (${mol.formula})`,
    { ...defaults, molecule: mol },
    'dark'
  );
}

export function MicroWorldLabPage() {
  const viewportRef = useRef<MolecularViewportHandle | null>(null);
  const initialQuery = useMemo(() => readInitialMicroHash(), []);

  // Navigation & mode state
  const [sidebarTab, setSidebarTab] = useState<SidebarSection>(() => {
    if (initialQuery.topic?.startsWith('g11_')) return 'g11';
    if (initialQuery.topic?.startsWith('g12_')) return 'g12';
    return 'groups';
  });
  const [activeGroupId, setActiveGroupId] = useState<MicroGroupId>('bonds_3d');
  const [activeTopic, setActiveTopic] = useState<CurriculumTopicSpec | null>(() => {
    if (!initialQuery.topic) return null;
    return ALL_CURRICULUM_TOPICS.find((t) => t.id === initialQuery.topic) ?? null;
  });
  const [centerMode, setCenterMode] = useState<CenterMode>(() => {
    if (initialQuery.topic) {
      const t = ALL_CURRICULUM_TOPICS.find((x) => x.id === initialQuery.topic);
      if (t && t.modeKind !== 'pure_3d_first') return 'curriculum_workbench';
    }
    return 'molecule_3d';
  });

  // Shared 3D Molecule state
  const [activeMolecule, setActiveMolecule] = useState<MoleculeData>(
    () => SPECIALIZED_3D_MODELS.nh4_plus
  );
  const [sceneDoc, setSceneDoc] = useState<MolecularSceneDocument>(() =>
    makeSceneDocForMolecule(SPECIALIZED_3D_MODELS.nh4_plus)
  );
  const [toolMode, setToolMode] = useState<InteractionToolMode>('select');
  const [selectedAtomIds, setSelectedAtomIds] = useState<number[]>([]);
  const [measureAtomIds, setMeasureAtomIds] = useState<number[]>([]);
  const [hiddenAtomIds, setHiddenAtomIds] = useState<Set<number>>(() => new Set());
  const [isolatedAtomIds, setIsolatedAtomIds] = useState<Set<number> | null>(null);
  const [measurement, setMeasurement] = useState<MeasurementReadout | null>(null);
  const [interMode, setInterMode] = useState<IntermolecularMode>('none');
  const [interArrangement, setInterArrangement] = useState<IntermolecularArrangement>('pair');

  // Shared 3D Atom state
  const [atomZ, setAtomZ] = useState<number>(6);
  const [atomIonCharge, setAtomIonCharge] = useState<number>(0);

  // Shared 3D Orbital state
  const [orbitalId, setOrbitalId] = useState<string>('2pz');
  const [overlapMode, setOverlapMode] = useState<'orbital' | 'overlap'>('orbital');
  const [overlapId, setOverlapId] = useState<string>(OVERLAP_SCENARIOS[0].id);
  const [showOrbitalNodes, setShowOrbitalNodes] = useState(true);
  const [showOrbitalCloud, setShowOrbitalCloud] = useState(true);
  const [showOrbitalAxes, setShowOrbitalAxes] = useState(true);
  const [antibonding, setAntibonding] = useState(false);

  // Shared Reaction 3D Trajectory state
  const [activeReactionId, setActiveReactionId] = useState<string>(REACTION_3D_TRAJECTORIES[0].id);

  // Top bar utilities: search, settings, undo/redo, save toast
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'props' | 'notes'>('props');
  const [parallel3dOpen, setParallel3dOpen] = useState(false);

  // Bottom transport bar state
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [timeline, setTimeline] = useState<number>(0.35); // 0..1

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<MicroSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<MicroSnapshot[]>([]);

  const captureSnapshot = useCallback(
    (): MicroSnapshot => ({
      groupId: activeGroupId,
      topicId: activeTopic?.id ?? null,
      centerMode,
      moleculeId: activeMolecule.id,
      atomZ,
      atomIonCharge,
      orbitalId,
      overlapMode,
      overlapId,
      reactionId: activeReactionId,
      interMode,
      timeline,
    }),
    [
      activeGroupId,
      activeTopic,
      centerMode,
      activeMolecule.id,
      atomZ,
      atomIonCharge,
      orbitalId,
      overlapMode,
      overlapId,
      activeReactionId,
      interMode,
      timeline,
    ]
  );

  const pushUndoSnapshot = useCallback(() => {
    const snap = captureSnapshot();
    setUndoStack((prev) => [...prev.slice(-19), snap]);
    setRedoStack([]);
  }, [captureSnapshot]);

  const applyMoleculeToScene = useCallback((mol: MoleculeData) => {
    setActiveMolecule(mol);
    setSelectedAtomIds([]);
    setMeasureAtomIds([]);
    setHiddenAtomIds(new Set());
    setIsolatedAtomIds(null);
    setMeasurement(null);
    setSceneDoc((prev) => ({
      ...prev,
      title: `${mol.name} (${mol.formula})`,
      configuration: { ...prev.configuration, molecule: mol },
      updated_at: new Date().toISOString(),
    }));
  }, []);

  const sync3dPresetSilently = useCallback(
    async (key: string, labelHint?: string) => {
      const spec = SPECIALIZED_3D_MODELS[key];
      if (spec) {
        applyMoleculeToScene(spec);
        if (labelHint) setStatusNote(`Đồng bộ 3D: ${labelHint} (${spec.formula})`);
        return;
      }
      const verified = findVerifiedPreset(key) ?? VERIFIED_MOLECULE_PRESETS.find((p) => p.id === key);
      if (verified) {
        applyMoleculeToScene(verified);
        if (labelHint) setStatusNote(`Đồng bộ 3D: ${labelHint} (${verified.formula})`);
        return;
      }
      const queryFormula = PRESET_FORMULA_ALIAS[key] || key;
      const outcome = await resolveMolecule3DCascade(queryFormula);
      if (outcome.molecule) {
        applyMoleculeToScene(outcome.molecule);
        if (labelHint) setStatusNote(`Đồng bộ 3D: ${labelHint} (${outcome.molecule.formula})`);
      }
    },
    [applyMoleculeToScene]
  );

  const loadPresetByKey = useCallback(
    async (key: string, labelHint?: string) => {
      pushUndoSnapshot();
      const spec = SPECIALIZED_3D_MODELS[key];
      if (spec) {
        applyMoleculeToScene(spec);
        setCenterMode('molecule_3d');
        if (labelHint) setStatusNote(`Đã mở cấu trúc 3D: ${labelHint}`);
        return;
      }
      const verified = findVerifiedPreset(key) ?? VERIFIED_MOLECULE_PRESETS.find((p) => p.id === key);
      if (verified) {
        applyMoleculeToScene(verified);
        setCenterMode('molecule_3d');
        if (labelHint) setStatusNote(`Đã mở cấu trúc 3D: ${labelHint}`);
        return;
      }
      const queryFormula = PRESET_FORMULA_ALIAS[key] || key;
      setSearching(true);
      try {
        const outcome = await resolveMolecule3DCascade(queryFormula);
        if (outcome.molecule) {
          applyMoleculeToScene(outcome.molecule);
          setCenterMode('molecule_3d');
          setStatusNote(outcome.bannerMessage);
        }
      } finally {
        setSearching(false);
      }
    },
    [applyMoleculeToScene, pushUndoSnapshot]
  );

  // Initial URL query support (?q=..., ?group=...)
  useEffect(() => {
    if (initialQuery.q) {
      void loadPresetByKey(initialQuery.q);
    }
    if (initialQuery.group) {
      const g = MICRO_WORLD_GROUPS.find((x) => x.id === initialQuery.group);
      if (g) {
        setActiveGroupId(g.id);
        if (g.id === 'atoms_electrons') setCenterMode('atom_3d');
        else if (g.id === 'orbitals_overlap') setCenterMode('orbital_3d');
      }
    }
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Playback loop driven by Bottom Transport Bar (pauses when tab hidden, throttled ~25 FPS for React tree)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let last = performance.now();
    let accum = 0;
    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      accum += dt;
      if (accum >= 0.04) {
        const step = accum * 0.22 * speedMultiplier;
        accum = 0;
        setTimeline((prev) => {
          const next = prev + step;
          return next > 1 ? 0 : next;
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const syncVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        last = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, speedMultiplier]);

  // Sync 3D Reaction Trajectory frame when in reaction_dynamics_3d
  const activeReaction = useMemo(
    () => REACTION_3D_TRAJECTORIES.find((r) => r.id === activeReactionId) ?? REACTION_3D_TRAJECTORIES[0],
    [activeReactionId]
  );
  const reactionFrame = useMemo(() => {
    if (activeGroupId !== 'reaction_dynamics_3d' || centerMode !== 'molecule_3d') return null;
    return interpolateReactionTrajectory(activeReaction, timeline);
  }, [activeGroupId, centerMode, activeReaction, timeline]);

  const displayMolecule = reactionFrame ? reactionFrame.molecule : activeMolecule;

  // Derived Orbital & Overlap state
  const activeOrbitalDef = useMemo(
    () => ORBITAL_DEFINITIONS.find((o) => o.id === orbitalId) ?? ORBITAL_DEFINITIONS[3],
    [orbitalId]
  );
  const activeOverlapScenario = useMemo(
    () => OVERLAP_SCENARIOS.find((s) => s.id === overlapId) ?? OVERLAP_SCENARIOS[0],
    [overlapId]
  );
  const overlapDistanceR = useMemo(() => Number((3.6 - timeline * 2.4).toFixed(2)), [timeline]);
  const overlapEval = useMemo(
    () => evaluateOverlapState(activeOverlapScenario, overlapDistanceR, antibonding),
    [activeOverlapScenario, overlapDistanceR, antibonding]
  );

  // Derived Atom state
  const activeElement = useMemo(
    () => ALL_118_ELEMENTS.find((e) => e.z === atomZ) ?? ALL_118_ELEMENTS[5],
    [atomZ]
  );
  const ionConfig = useMemo(
    () => computeIonConfiguration(activeElement.z, atomIonCharge),
    [activeElement.z, atomIonCharge]
  );

  // Derived Molecule geometry, bonding & intermolecular plan (only evaluated when molecule inspector/3D is active)
  const needsMolecularAnalysis =
    centerMode === 'molecule_3d' || centerMode === 'curriculum_workbench';
  const bondingInsight = useMemo(
    () =>
      needsMolecularAnalysis
        ? classifyMolecularBondingSummary(displayMolecule)
        : classifyMolecularBondingSummary(activeMolecule),
    [needsMolecularAnalysis, displayMolecule, activeMolecule]
  );
  const geometryReport = useMemo(
    () =>
      needsMolecularAnalysis
        ? analyzeMoleculeGeometry(displayMolecule)
        : analyzeMoleculeGeometry(activeMolecule),
    [needsMolecularAnalysis, displayMolecule, activeMolecule]
  );

  const intermolecularOffset = useMemo(
    () => (activeGroupId === 'intermolecular_3d' ? Number(((0.5 - timeline) * 1.6).toFixed(2)) : 0),
    [activeGroupId, timeline]
  );

  const intermolecularPlan = useMemo(() => {
    if (activeGroupId !== 'intermolecular_3d' || interMode === 'none') return null;
    return buildIntermolecularPlan(displayMolecule, interMode, {
      arrangement: interArrangement,
      distanceOffset: intermolecularOffset,
    });
  }, [activeGroupId, interMode, displayMolecule, interArrangement, intermolecularOffset]);

  // Handlers
  const handleSelectGroup = (gid: MicroGroupId) => {
    pushUndoSnapshot();
    setActiveGroupId(gid);
    setActiveTopic(null);
    setIsPlaying(false);

    if (gid === 'atoms_electrons') {
      setCenterMode('atom_3d');
      return;
    }
    if (gid === 'orbitals_overlap') {
      setCenterMode('orbital_3d');
      setOverlapMode('overlap');
      setTimeline(0.65);
      return;
    }
    setCenterMode('molecule_3d');
    if (gid === 'bonds_3d') {
      setInterMode('none');
      applyMoleculeToScene(SPECIALIZED_3D_MODELS.nh4_plus);
    } else if (gid === 'geometry_polarity') {
      setInterMode('none');
      applyMoleculeToScene(findVerifiedPreset('H2O') ?? SPECIALIZED_3D_MODELS.nh3);
    } else if (gid === 'intermolecular_3d') {
      applyMoleculeToScene(findVerifiedPreset('H2O') ?? SPECIALIZED_3D_MODELS.nh3);
      setInterMode('hydrogen_bond');
      setTimeline(0.5);
    } else if (gid === 'reaction_dynamics_3d') {
      setInterMode('none');
      setTimeline(0.25);
    }
  };

  const handleSelectTopic = (topic: CurriculumTopicSpec) => {
    pushUndoSnapshot();
    setActiveTopic(topic);
    setIsPlaying(false);
    setInterMode('none');
    if (topic.modeKind === 'pure_3d_first') {
      if (topic.default3dPresetKey?.startsWith('rxn_')) {
        setActiveGroupId('reaction_dynamics_3d');
        setActiveReactionId(topic.default3dPresetKey);
        setCenterMode('molecule_3d');
        setTimeline(0.35);
      } else if (topic.default3dPresetKey) {
        void loadPresetByKey(topic.default3dPresetKey, topic.titleVi);
      }
    } else {
      setCenterMode('curriculum_workbench');
      if (topic.default3dPresetKey && !topic.default3dPresetKey.startsWith('rxn_')) {
        void sync3dPresetSilently(topic.default3dPresetKey, topic.titleVi);
      }
    }
  };

  const handleOpenReaction3d = (trajId: string) => {
    pushUndoSnapshot();
    setActiveGroupId('reaction_dynamics_3d');
    setActiveReactionId(trajId);
    setCenterMode('molecule_3d');
    setInterMode('none');
    setTimeline(0.2);
    setIsPlaying(true);
  };

  const handleMoleculeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    pushUndoSnapshot();
    setSearching(true);
    try {
      const outcome = await resolveMolecule3DCascade(q);
      if (outcome.molecule) {
        applyMoleculeToScene(outcome.molecule);
        setCenterMode('molecule_3d');
        if (activeGroupId === 'atoms_electrons' || activeGroupId === 'orbitals_overlap') {
          setActiveGroupId('geometry_polarity');
        }
        setStatusNote(outcome.bannerMessage);
      } else {
        setStatusNote(outcome.bannerMessage);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setRedoStack((r) => [...r, captureSnapshot()]);
    setUndoStack((u) => u.slice(0, -1));
    setActiveGroupId(prev.groupId);
    setActiveTopic(prev.topicId ? ALL_CURRICULUM_TOPICS.find((t) => t.id === prev.topicId) ?? null : null);
    setCenterMode(prev.centerMode);
    setAtomZ(prev.atomZ);
    setAtomIonCharge(prev.atomIonCharge);
    setOrbitalId(prev.orbitalId);
    setOverlapMode(prev.overlapMode);
    setOverlapId(prev.overlapId);
    setActiveReactionId(prev.reactionId);
    setInterMode(prev.interMode);
    setTimeline(prev.timeline);
    const restoredMol =
      SPECIALIZED_3D_MODELS[prev.moleculeId] ??
      VERIFIED_MOLECULE_PRESETS.find((m) => m.id === prev.moleculeId);
    if (restoredMol) applyMoleculeToScene(restoredMol);
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((u) => [...u, captureSnapshot()]);
    setRedoStack((r) => r.slice(0, -1));
    setActiveGroupId(next.groupId);
    setActiveTopic(next.topicId ? ALL_CURRICULUM_TOPICS.find((t) => t.id === next.topicId) ?? null : null);
    setCenterMode(next.centerMode);
    setAtomZ(next.atomZ);
    setAtomIonCharge(next.atomIonCharge);
    setOrbitalId(next.orbitalId);
    setOverlapMode(next.overlapMode);
    setOverlapId(next.overlapId);
    setActiveReactionId(next.reactionId);
    setInterMode(next.interMode);
    setTimeline(next.timeline);
  };

  const handleSaveModel = async () => {
    const res = await saveChemModel({
      name: activeTopic ? `${activeTopic.titleVi} · ${displayMolecule.formula}` : displayMolecule.name,
      model_type: 'molecule_3d',
      configuration_json: JSON.stringify(sceneDoc.configuration),
      scene_data_json: JSON.stringify(sceneDoc),
      generator_version: sceneDoc.generator_version,
      formula: displayMolecule.formula,
      atomCount: displayMolecule.atoms.length,
    });
    setStatusNote(
      res.storage === 'server'
        ? `Đã lưu mô hình "${res.model.name}" lên máy chủ ChemLab.`
        : `Đã lưu mô hình "${res.model.name}" vào bộ nhớ trình duyệt.`
    );
  };

  const handleCameraPreset = (preset: CameraPresetKind | 'fit') => {
    if (preset === 'fit') viewportRef.current?.fitToView();
    else viewportRef.current?.setPreset(preset);
  };

  const currentStyle = (sceneDoc.configuration.style as string) || 'ball-stick';
  const currentShowH = sceneDoc.configuration.showHydrogens !== false;

  const updateConfigField = (patch: Record<string, unknown>) => {
    setSceneDoc((prev) => ({
      ...prev,
      configuration: { ...prev.configuration, ...patch },
      updated_at: new Date().toISOString(),
    }));
  };

  const updateEnvironmentField = (patch: Partial<MolecularSceneDocument['environment']>) => {
    setSceneDoc((prev) => ({
      ...prev,
      environment: { ...prev.environment, ...patch },
      updated_at: new Date().toISOString(),
    }));
  };

  const currentGroupMeta =
    MICRO_WORLD_GROUPS.find((g) => g.id === activeGroupId) ?? MICRO_WORLD_GROUPS[0];

  return (
    <div
      className="flex min-h-[calc(100vh-4rem)] flex-col bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.03) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      {/* ================= ZONE 1: TOP COMMAND BAR ================= */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 bg-[#070E1F]/95 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
            <Orbit className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-display font-semibold tracking-tight text-cyan-50">
                Thế giới Vi mô 3D
              </span>
              <span className="text-slate-500">·</span>
              <span className="truncate font-mono text-[11px] text-cyan-300">
                {activeTopic
                  ? `Hóa ${activeTopic.grade}: ${activeTopic.titleVi}`
                  : `${currentGroupMeta.index} ${currentGroupMeta.titleVi}`}
              </span>
            </div>
            {statusNote && (
              <p className="truncate text-[11px] text-emerald-300/90">{statusNote}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Switch between Workbench, Split 3D, and Full 3D when inside a curriculum topic */}
          {activeTopic && (
            <div className="inline-flex rounded-lg border border-cyan-500/30 bg-[#040814] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCenterMode('curriculum_workbench');
                  setParallel3dOpen(false);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  centerMode === 'curriculum_workbench' && !parallel3dOpen
                    ? 'bg-cyan-400 text-[#040814]'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                Thiết bị ảo
              </button>
              <button
                type="button"
                onClick={() => {
                  setCenterMode('curriculum_workbench');
                  setParallel3dOpen(true);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  centerMode === 'curriculum_workbench' && parallel3dOpen
                    ? 'bg-cyan-400 text-[#040814]'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                Song song 3D
              </button>
              <button
                type="button"
                onClick={() => setCenterMode('molecule_3d')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  centerMode !== 'curriculum_workbench'
                    ? 'bg-cyan-400 text-[#040814]'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                Không gian 3D
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Hoàn tác"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 hover:border-cyan-400/60 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Hoàn tác</span>
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Làm lại"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 hover:border-cyan-400/60 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Làm lại</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveModel()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Lưu mô hình</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${
              settingsOpen
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-cyan-500/25 bg-[#0A1224] text-slate-200 hover:border-cyan-400/60'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cài đặt</span>
          </button>
        </div>

        {/* Display Settings Popover */}
        {settingsOpen && (
          <div className="absolute right-4 top-13 z-30 w-72 rounded-xl border border-cyan-500/35 bg-[#0A1224] p-4 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
              <span className="font-mono font-semibold text-cyan-300">CÀI ĐẶT HIỂN THỊ 3D</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-slate-400 hover:text-cyan-200"
              >
                Đóng
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-300">Kiểu mô hình phân tử</span>
              <select
                value={currentStyle}
                onChange={(e) => updateConfigField({ style: e.target.value })}
                className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1.5 text-cyan-100"
              >
                <option value="ball-stick">Quả cầu & Que nối (Ball & Stick)</option>
                <option value="space-filling">Đặc khít (Van der Waals)</option>
                <option value="wireframe">Khung liên kết (Wireframe)</option>
              </select>
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-300">Hiển thị nguyên tử Hydro</span>
              <input
                type="checkbox"
                checked={currentShowH}
                onChange={(e) => updateConfigField({ showHydrogens: e.target.checked })}
                className="accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-300">Lưới toạ độ sàn</span>
              <input
                type="checkbox"
                checked={sceneDoc.environment.grid}
                onChange={(e) => updateEnvironmentField({ grid: e.target.checked })}
                className="accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-300">Trục XYZ chuẩn</span>
              <input
                type="checkbox"
                checked={sceneDoc.environment.axes}
                onChange={(e) => updateEnvironmentField({ axes: e.target.checked })}
                className="accent-cyan-400"
              />
            </label>
          </div>
        )}
      </header>

      {/* ================= MAIN 3-COLUMN WORKSPACE (SIDEBAR · STAGE · INSPECTOR) ================= */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)_315px]">
        {/* ================= ZONE 2: LEFT SIDEBAR ================= */}
        <aside className="flex flex-col border-b border-cyan-500/20 bg-[#070E1F] lg:border-b-0 lg:border-r">
          {/* Sidebar Section Switcher */}
          <div className="grid grid-cols-3 border-b border-cyan-500/20 p-1.5 gap-1 text-[11px] font-medium">
            {[
              { id: 'groups' as const, label: '6 Nhóm Vi mô' },
              { id: 'g11' as const, label: 'Hóa 11 (9)' },
              { id: 'g12' as const, label: 'Hóa 12 (9)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSidebarTab(tab.id)}
                className={`rounded-md py-1.5 transition-colors ${
                  sidebarTab === tab.id
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:bg-cyan-500/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search PubChem / MolView / No-AI VSEPR */}
          <form onSubmit={handleMoleculeSearch} className="border-b border-cyan-500/15 p-3">
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm chất (C2H5OH, aspirin...)"
                  className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] pl-8 pr-2 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="h-8 shrink-0 rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]"
              >
                {searching ? '...' : 'Nạp'}
              </button>
            </div>
          </form>

          {/* Sidebar Scroll Area */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 max-h-[540px] lg:max-h-[calc(100vh-12rem)]">
            {sidebarTab === 'groups' && (
              <>
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    6 Phân hệ thế giới vi mô
                  </div>
                  {MICRO_WORLD_GROUPS.map((g) => {
                    const active = activeGroupId === g.id && !activeTopic;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectGroup(g.id)}
                        className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                            : 'border-cyan-500/15 bg-[#0A1224] text-slate-300 hover:border-cyan-400/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-cyan-400">{g.index}</span>
                          <span className="text-slate-400">{g.badgeText}</span>
                        </div>
                        <div className="mt-0.5 text-xs font-semibold">{g.titleVi}</div>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{g.subtitleVi}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-cyan-500/15 pt-3 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Thư viện 3D nhanh (Phức · Tinh thể · VSEPR)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { key: 'nh4_plus', label: 'NH₄⁺ (Cho–Nhận)' },
                      { key: 'nacl_lattice', label: 'NaCl (Ion)' },
                      { key: 'becl2_linear', label: 'BeCl₂ (180°)' },
                      { key: 'bf3_planar', label: 'BF₃ (120°)' },
                      { key: 'sf6_octa', label: 'SF₆ (90°)' },
                      { key: 's8_crown', label: 'Vòng S₈' },
                      { key: 'complex_cu_nh3', label: '[Cu(NH₃)₄]²⁺' },
                      { key: 'complex_fe_cn6', label: '[Fe(CN)₆]³⁻' },
                      { key: 'metal_cu_fcc', label: 'Tinh thể Cu FCC' },
                      { key: 'glucose_alpha', label: 'α-Glucose' },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => void loadPresetByKey(item.key, item.label)}
                        className={`truncate rounded-lg border px-2 py-1.5 text-left font-mono text-[11px] ${
                          displayMolecule.id === item.key && centerMode === 'molecule_3d'
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-cyan-500/20 bg-[#0A1224] text-slate-300 hover:border-cyan-400/50'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {sidebarTab === 'g11' && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                  Chương trình Hóa học Lớp 11 (9 Chuyên đề)
                </div>
                {GRADE_11_TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTopic(t)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                      activeTopic?.id === t.id
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                        : 'border-cyan-500/15 bg-[#0A1224] text-slate-300 hover:border-cyan-400/45'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-cyan-400">
                      <span>CHUYÊN ĐỀ 11.{t.order}</span>
                      <span>
                        {t.modeKind === 'instrument_calc'
                          ? 'Thiết bị ảo'
                          : t.modeKind === 'pure_3d_first'
                            ? '3D Động'
                            : '3D + Mô phỏng'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-semibold">{t.titleVi}</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{t.shortDescVi}</p>
                  </button>
                ))}
              </div>
            )}

            {sidebarTab === 'g12' && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                  Chương trình Hóa học Lớp 12 (9 Chuyên đề)
                </div>
                {GRADE_12_TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTopic(t)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                      activeTopic?.id === t.id
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                        : 'border-cyan-500/15 bg-[#0A1224] text-slate-300 hover:border-cyan-400/45'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-cyan-400">
                      <span>CHUYÊN ĐỀ 12.{t.order}</span>
                      <span>
                        {t.modeKind === 'instrument_calc'
                          ? 'Thiết bị ảo'
                          : t.modeKind === 'pure_3d_first'
                            ? '3D Thuần'
                            : '3D + Mô phỏng'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-semibold">{t.titleVi}</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{t.shortDescVi}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* ================= ZONE 3: CENTRAL 3D STAGE OR INSTRUMENT WORKBENCH ================= */}
        <main className="relative flex min-h-[500px] flex-col bg-[#040814]">
          {/* Sub-toolbar inside stage for active micro-group controls */}
          {centerMode === 'atom_3d' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Atom className="h-4 w-4 text-cyan-400" />
                <select
                  value={atomZ}
                  onChange={(e) => {
                    setAtomZ(Number(e.target.value));
                    setAtomIonCharge(0);
                  }}
                  className="rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1 font-mono text-cyan-100"
                >
                  {ALL_118_ELEMENTS.map((el) => (
                    <option key={el.z} value={el.z}>
                      Z={el.z} · {el.symbol} ({el.nameVi})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAtomIonCharge(0)}
                    className={`rounded border px-2 py-1 font-mono text-[11px] ${
                      atomIonCharge === 0
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-cyan-500/20 text-slate-300'
                    }`}
                  >
                    Trung hòa ({activeElement.symbol})
                  </button>
                  {activeElement.commonIons.map((ion) => (
                    <button
                      key={ion.formula}
                      type="button"
                      onClick={() => setAtomIonCharge(ion.charge)}
                      className={`rounded border px-2 py-1 font-mono text-[11px] ${
                        atomIonCharge === ion.charge
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                          : 'border-cyan-500/20 text-slate-300'
                      }`}
                    >
                      {ion.formula}
                    </button>
                  ))}
                </div>
              </div>
              <span className="font-mono text-[11px] text-cyan-300">
                {ionConfig.configShorthand}
              </span>
            </div>
          )}

          {centerMode === 'orbital_3d' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOverlapMode('orbital')}
                  className={`rounded-lg border px-2.5 py-1 ${
                    overlapMode === 'orbital'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-cyan-500/20 text-slate-300'
                  }`}
                >
                  Orbital đơn (s, p, d, f, lai hoá)
                </button>
                <button
                  type="button"
                  onClick={() => setOverlapMode('overlap')}
                  className={`rounded-lg border px-2.5 py-1 ${
                    overlapMode === 'overlap'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-cyan-500/20 text-slate-300'
                  }`}
                >
                  Xen phủ tạo liên kết σ, π, δ
                </button>

                {overlapMode === 'orbital' ? (
                  <select
                    value={orbitalId}
                    onChange={(e) => setOrbitalId(e.target.value)}
                    className="rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100"
                  >
                    {ORBITAL_DEFINITIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label} ({o.family.toUpperCase()})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <select
                      value={overlapId}
                      onChange={(e) => setOverlapId(e.target.value)}
                      className="rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100"
                    >
                      {OVERLAP_SCENARIOS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shortTag} · {s.bondLabel}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={antibonding}
                        onChange={(e) => setAntibonding(e.target.checked)}
                        className="accent-rose-400"
                      />
                      <span>Phản liên kết (σ*/π*)</span>
                    </label>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={showOrbitalNodes} onChange={(e) => setShowOrbitalNodes(e.target.checked)} className="accent-cyan-400" />
                  <span>Mặt nút</span>
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={showOrbitalCloud} onChange={(e) => setShowOrbitalCloud(e.target.checked)} className="accent-cyan-400" />
                  <span>Mây |ψ|²</span>
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={showOrbitalAxes} onChange={(e) => setShowOrbitalAxes(e.target.checked)} className="accent-cyan-400" />
                  <span>Trục</span>
                </label>
              </div>
            </div>
          )}

          {centerMode === 'molecule_3d' && activeGroupId === 'intermolecular_3d' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'hydrogen_bond', label: 'Liên kết Hydrogen' },
                    { id: 'dipole_dipole', label: 'Lưỡng cực – Lưỡng cực' },
                    { id: 'vdw_london', label: 'Van der Waals (London)' },
                    { id: 'ion_dipole', label: 'Ion – Lưỡng cực (Na⁺/Cl⁻)' },
                  ] as Array<{ id: IntermolecularMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInterMode(m.id)}
                    className={`rounded-lg border px-2.5 py-1 ${
                      interMode === m.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-cyan-500/20 text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setInterArrangement('pair')}
                  className={`rounded border px-2 py-1 ${interArrangement === 'pair' ? 'border-cyan-400 text-cyan-200' : 'border-cyan-500/20 text-slate-400'}`}
                >
                  Cặp đôi
                </button>
                <button
                  type="button"
                  onClick={() => setInterArrangement('cluster')}
                  className={`rounded border px-2 py-1 ${interArrangement === 'cluster' ? 'border-cyan-400 text-cyan-200' : 'border-cyan-500/20 text-slate-400'}`}
                >
                  Mạng cụm
                </button>
              </div>
            </div>
          )}

          {centerMode === 'molecule_3d' && activeGroupId === 'reaction_dynamics_3d' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {REACTION_3D_TRAJECTORIES.map((rx) => (
                  <button
                    key={rx.id}
                    type="button"
                    onClick={() => {
                      setActiveReactionId(rx.id);
                      setTimeline(0);
                    }}
                    className={`rounded-lg border px-2.5 py-1 ${
                      activeReactionId === rx.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-cyan-500/20 text-slate-300'
                    }`}
                  >
                    {rx.equationVi}
                  </button>
                ))}
              </div>
              {reactionFrame && (
                <span className="font-mono text-[11px] text-amber-300">
                  Tiến độ phản ứng: {(timeline * 100).toFixed(0)}%
                </span>
              )}
            </div>
          )}

          {/* Central Viewport / Workbench Body */}
          <div className="relative flex-1 min-h-[460px] flex flex-col">
            {centerMode === 'curriculum_workbench' && activeTopic && parallel3dOpen && (
              <div className="h-[310px] shrink-0 border-b border-cyan-500/25 bg-[#040814]">
                <MolecularViewport
                  ref={viewportRef}
                  sceneDoc={sceneDoc}
                  molecule={displayMolecule}
                  toolMode={toolMode}
                  onToolModeChange={setToolMode}
                  selectedAtomIds={selectedAtomIds}
                  measureAtomIds={measureAtomIds}
                  hiddenAtomIds={hiddenAtomIds}
                  isolatedAtomIds={isolatedAtomIds}
                  measurement={measurement}
                  intermolecularPlan={intermolecularPlan}
                  onSelectPayload={(payload) => {
                    if (payload.atomId !== undefined) {
                      setSelectedAtomIds([payload.atomId]);
                    }
                  }}
                  onHideSelection={() => {
                    if (selectedAtomIds.length === 0) return;
                    setHiddenAtomIds((prev) => {
                      const next = new Set(prev);
                      selectedAtomIds.forEach((id) => next.add(id));
                      return next;
                    });
                  }}
                  onIsolateSelection={() => {
                    if (selectedAtomIds.length === 0) return;
                    setIsolatedAtomIds(new Set(selectedAtomIds));
                  }}
                  onRestoreVisibility={() => {
                    setHiddenAtomIds(new Set());
                    setIsolatedAtomIds(null);
                  }}
                  onCameraCommit={() => {}}
                  onToggleProjection={() => {
                    setSceneDoc((prev) => ({
                      ...prev,
                      camera: {
                        ...prev.camera,
                        projection:
                          prev.camera.projection === 'perspective' ? 'orthographic' : 'perspective',
                      },
                    }));
                  }}
                />
              </div>
            )}

            {centerMode === 'curriculum_workbench' && activeTopic && (
              <CurriculumWorkbenchPanel
                topic={activeTopic}
                timeline={timeline}
                isPlaying={isPlaying}
                onTimelineChange={(next) => {
                  setIsPlaying(false);
                  setTimeline(Math.max(0, Math.min(1, next)));
                }}
                onOpen3dPreset={(presetKey, label) => void loadPresetByKey(presetKey, label)}
                onOpenReaction3d={handleOpenReaction3d}
                onSync3dContext={(ctx) => {
                  if (ctx.presetKey) void sync3dPresetSilently(ctx.presetKey, ctx.label);
                }}
              />
            )}

            {centerMode === 'atom_3d' && (
              <div className="h-[520px] w-full">
                <Atom3DViewer
                  element={activeElement}
                  isotope={activeElement.isotopes[0]}
                  isLight={false}
                  shellsOverride={ionConfig.shells}
                />
              </div>
            )}

            {centerMode === 'orbital_3d' && (
              <div className="h-[520px] w-full">
                <Orbital3DViewport
                  mode={overlapMode}
                  orbitalDef={activeOrbitalDef}
                  showNodes={showOrbitalNodes}
                  showCloud={showOrbitalCloud}
                  showAxes={showOrbitalAxes}
                  overlapScenario={activeOverlapScenario}
                  distanceR={overlapDistanceR}
                  antibonding={antibonding}
                  isLight={false}
                />
              </div>
            )}

            {centerMode === 'molecule_3d' && (
              <MolecularViewport
                ref={viewportRef}
                sceneDoc={sceneDoc}
                molecule={displayMolecule}
                toolMode={toolMode}
                onToolModeChange={setToolMode}
                selectedAtomIds={selectedAtomIds}
                measureAtomIds={measureAtomIds}
                hiddenAtomIds={hiddenAtomIds}
                isolatedAtomIds={isolatedAtomIds}
                measurement={measurement}
                intermolecularPlan={intermolecularPlan}
                onSelectPayload={(payload) => {
                  if (payload.atomId !== undefined) {
                    setSelectedAtomIds([payload.atomId]);
                  }
                }}
                onHideSelection={() => {
                  if (selectedAtomIds.length === 0) return;
                  setHiddenAtomIds((prev) => {
                    const next = new Set(prev);
                    selectedAtomIds.forEach((id) => next.add(id));
                    return next;
                  });
                }}
                onIsolateSelection={() => {
                  if (selectedAtomIds.length === 0) return;
                  setIsolatedAtomIds(new Set(selectedAtomIds));
                }}
                onRestoreVisibility={() => {
                  setHiddenAtomIds(new Set());
                  setIsolatedAtomIds(null);
                }}
                onCameraCommit={() => {}}
                onToggleProjection={() => {
                  setSceneDoc((prev) => ({
                    ...prev,
                    camera: {
                      ...prev.camera,
                      projection:
                        prev.camera.projection === 'perspective' ? 'orthographic' : 'perspective',
                    },
                  }));
                }}
              />
            )}
          </div>
        </main>

        {/* ================= ZONE 4: RIGHT INSPECTOR ================= */}
        <aside className="flex flex-col border-t border-cyan-500/20 bg-[#070E1F] lg:border-l lg:border-t-0">
          <div className="grid grid-cols-2 border-b border-cyan-500/20 p-1.5 gap-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setInspectorTab('props')}
              className={`rounded-md py-1.5 transition-colors ${
                inspectorTab === 'props'
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:bg-cyan-500/10'
              }`}
            >
              Thông số vi mô
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('notes')}
              className={`rounded-md py-1.5 transition-colors ${
                inspectorTab === 'notes'
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:bg-cyan-500/10'
              }`}
            >
              Liên kết & Kiến thức
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 text-xs space-y-4 max-h-[520px] lg:max-h-[calc(100vh-12rem)]">
            {centerMode === 'atom_3d' && (
              <>
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold text-cyan-300">
                      {activeElement.symbol}
                      {atomIonCharge !== 0
                        ? `${Math.abs(atomIonCharge) > 1 ? Math.abs(atomIonCharge) : ''}${atomIonCharge > 0 ? '+' : '−'}`
                        : ''}
                    </span>
                    <span className="font-mono text-slate-400">Z = {activeElement.z} · A = {activeElement.isotopes[0].massNumber}</span>
                  </div>
                  <div className="text-sm font-medium text-cyan-50">{activeElement.nameVi}</div>
                  <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono text-[11px] tabular-nums">
                    <div className="rounded bg-[#040814] p-1.5 text-center">
                      <span className="block text-[9px] text-slate-400">Proton</span>
                      <span className="text-rose-300">{activeElement.z}</span>
                    </div>
                    <div className="rounded bg-[#040814] p-1.5 text-center">
                      <span className="block text-[9px] text-slate-400">Neutron</span>
                      <span className="text-slate-200">{activeElement.isotopes[0].neutrons}</span>
                    </div>
                    <div className="rounded bg-[#040814] p-1.5 text-center">
                      <span className="block text-[9px] text-slate-400">Electron</span>
                      <span className="text-cyan-300">{ionConfig.electronCount}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-1.5">
                  <div className="font-mono text-[11px] font-semibold text-cyan-300">CẤU HÌNH ELECTRON</div>
                  <div className="font-mono text-xs text-cyan-100 break-words">{ionConfig.configFull}</div>
                  <div className="font-mono text-[11px] text-emerald-300">Lớp K–Q: [{ionConfig.shells.join(', ')}]</div>
                  <div className="text-[11px] text-slate-400">
                    Chu kì {activeElement.period} · Nhóm {activeElement.groupLabelVi} · Độ âm điện χ ={' '}
                    {activeElement.electronegativity ?? '—'}
                  </div>
                </div>
              </>
            )}

            {centerMode === 'orbital_3d' && (
              <div className="space-y-3">
                {overlapMode === 'orbital' ? (
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                    <div className="font-mono text-lg font-bold text-cyan-300">{activeOrbitalDef.label}</div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                      <div className="rounded bg-[#040814] p-2">n = {activeOrbitalDef.n} · l = {activeOrbitalDef.l}</div>
                      <div className="rounded bg-[#040814] p-2">{activeOrbitalDef.mlLabel}</div>
                      <div className="rounded bg-[#040814] p-2">Nút cầu: {activeOrbitalDef.radialNodes}</div>
                      <div className="rounded bg-[#040814] p-2">Nút góc: {activeOrbitalDef.angularNodes}</div>
                    </div>
                    <div className="font-mono text-emerald-300">Năng lượng E = {activeOrbitalDef.energyEv} eV</div>
                    <p className="text-slate-300 leading-relaxed">{activeOrbitalDef.descriptionVi}</p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                    <div className="font-mono text-sm font-bold text-cyan-300">
                      {activeOverlapScenario.titleVi}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                      <div className="rounded bg-[#040814] p-2">Khoảng cách R: {overlapDistanceR.toFixed(2)} Å</div>
                      <div className="rounded bg-[#040814] p-2">Xen phủ S: {(overlapEval.overlapIntegral * 100).toFixed(0)}%</div>
                      <div className="rounded bg-[#040814] p-2">Năng lượng E(R): {overlapEval.energyKjMol.toFixed(0)} kJ</div>
                      <div className="rounded bg-[#040814] p-2">{activeOverlapScenario.bondLabel}</div>
                    </div>
                    <p className="text-emerald-300 text-[11px]">{overlapEval.regimeLabelVi}</p>
                    <p className="text-slate-300 leading-relaxed">{activeOverlapScenario.mechanismVi}</p>
                    <p className="text-[11px] text-amber-300">Kéo thanh Timeline bên dưới để thay đổi khoảng cách hai hạt nhân R!</p>
                  </div>
                )}
              </div>
            )}

            {(centerMode === 'molecule_3d' || centerMode === 'curriculum_workbench') && (
              <>
                {inspectorTab === 'props' ? (
                  <>
                    <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-base font-bold text-cyan-300">
                            {displayMolecule.formula}
                          </div>
                          <div className="font-medium text-cyan-50">{displayMolecule.name}</div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {displayMolecule.molecularWeight.toFixed(2)} u
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-300">{displayMolecule.description}</p>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[11px] tabular-nums">
                        <div className="rounded bg-[#040814] p-2">Nguyên tử: {displayMolecule.atoms.length}</div>
                        <div className="rounded bg-[#040814] p-2">Liên kết: {displayMolecule.bonds.length}</div>
                      </div>
                    </div>

                    {/* VSEPR & Dipole */}
                    <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>HÌNH HỌC VSEPR & PHÂN CỰC</span>
                      </div>
                      {geometryReport.centers.slice(0, 3).map((c) => (
                        <div key={c.centerAtomId} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 space-y-0.5">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="text-cyan-200 font-semibold">{c.centerLabel} · {c.vseprNotation}</span>
                            <span className="text-emerald-300">{c.hybridization}</span>
                          </div>
                          <div className="text-[11px] text-slate-300">{c.molecularGeometry} ({c.idealAngleDeg}°)</div>
                        </div>
                      ))}
                      <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5">
                        <div className="font-mono text-[11px] text-amber-300">{geometryReport.polarity.polarityLabel}</div>
                        <p className="mt-0.5 text-[11px] text-slate-300">{geometryReport.polarity.explanationVi}</p>
                      </div>
                    </div>

                    {reactionFrame && (
                      <div className="rounded-xl border border-amber-400/35 bg-[#0A1224] p-3.5 space-y-1.5">
                        <div className="font-mono text-[11px] font-semibold text-amber-300">
                          TRẠNG THÁI PHẢN ỨNG 3D (t = {(timeline * 100).toFixed(0)}%)
                        </div>
                        <p className="text-slate-200 leading-relaxed">{reactionFrame.phaseNote}</p>
                      </div>
                    )}

                    {intermolecularPlan && (
                      <div className="rounded-xl border border-emerald-400/35 bg-[#0A1224] p-3.5 space-y-1.5">
                        <div className="font-mono text-[11px] font-semibold text-emerald-300">
                          {intermolecularPlan.title}
                        </div>
                        <p className="text-slate-300">{intermolecularPlan.mechanism}</p>
                        <div className="font-mono text-[11px] text-cyan-200">
                          Năng lượng: {intermolecularPlan.energyRangeKjMol} · {intermolecularPlan.potentialNote}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                      <div className="font-mono text-[11px] font-semibold text-cyan-300">
                        PHÂN LOẠI LIÊN KẾT HÓA HỌC
                      </div>
                      <div className="font-semibold text-cyan-50">{bondingInsight.kindVi}</div>
                      <div className="font-mono text-[11px] text-emerald-300">{bondingInsight.deltaEnRange}</div>
                      <p className="text-slate-300">{bondingInsight.mechanismVi}</p>
                      <p className="text-[11px] text-slate-400">{bondingInsight.macroPropertiesVi}</p>
                    </div>

                    {activeTopic && (
                      <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
                          <FlaskConical className="h-3.5 w-3.5" />
                          <span>TRỌNG TÂM HÓA {activeTopic.grade} · {activeTopic.titleVi}</span>
                        </div>
                        <ul className="space-y-1 text-slate-300">
                          {activeTopic.conceptsVi.map((c, i) => (
                            <li key={i}>• {c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* ================= ZONE 5: BOTTOM TRANSPORT, CAMERA & TIMELINE BAR ================= */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-cyan-500/25 bg-[#070E1F] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 font-semibold text-[#040814] hover:bg-cyan-300"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Tạm dừng' : 'Chạy'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setTimeline(0);
              viewportRef.current?.resetCamera();
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-2.5 text-slate-200 hover:border-cyan-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đặt lại</span>
          </button>

          {/* Speed Selector */}
          <div className="hidden sm:flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 py-1 font-mono text-[11px]">
            <span className="text-slate-400">Tốc độ:</span>
            {[0.25, 0.5, 1, 2].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeedMultiplier(sp)}
                className={`rounded px-1.5 py-0.5 ${
                  speedMultiplier === sp ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-300'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Timeline Scrubber */}
        <div className="flex min-w-[220px] flex-1 max-w-md items-center gap-2.5 font-mono text-[11px]">
          <span className="shrink-0 text-slate-400">
            {centerMode === 'curriculum_workbench' && activeTopic
              ? activeTopic.id === 'g11_acid_base'
                ? 'Thể tích Chuẩn độ NaOH'
                : activeTopic.id === 'g12_electrochemistry'
                  ? 'Tiến trình Pin & Điện phân'
                  : activeTopic.id === 'g11_equilibrium'
                    ? 'Tiến độ cân bằng Kc'
                    : `Tiến độ ${activeTopic.titleVi}`
              : centerMode === 'orbital_3d' && overlapMode === 'overlap'
                ? `R = ${overlapDistanceR.toFixed(2)} Å`
                : activeGroupId === 'reaction_dynamics_3d'
                  ? 'Timeline Phản ứng'
                  : activeGroupId === 'intermolecular_3d'
                    ? 'Khoảng cách tương tác'
                    : 'Timeline'}
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={timeline}
            onChange={(e) => {
              setIsPlaying(false);
              setTimeline(Number(e.target.value));
            }}
            className="w-full accent-cyan-400"
          />
          <span className="w-10 text-right tabular-nums text-cyan-300">
            {(timeline * 100).toFixed(0)}%
          </span>
        </div>

        {/* Camera Angle Presets */}
        <div className="flex items-center gap-1 font-mono text-[11px]">
          <Compass className="mr-1 h-3.5 w-3.5 text-cyan-400" />
          {(['front', 'top', 'side', 'iso'] as CameraPresetKind[]).map((cam) => (
            <button
              key={cam}
              type="button"
              onClick={() => handleCameraPreset(cam)}
              className="rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 uppercase text-slate-300 hover:border-cyan-400 hover:text-cyan-100"
            >
              {cam}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleCameraPreset('fit')}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 text-cyan-200 hover:border-cyan-400"
          >
            <Maximize2 className="h-3 w-3" />
            <span>Fit</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
