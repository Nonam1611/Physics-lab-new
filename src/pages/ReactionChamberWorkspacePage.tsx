import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Database,
  Droplets,
  Eye,
  FileEdit,
  FlaskConical,
  Link2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import type { ReactionAuthoringPackage } from '../chemistry/reactionChamber/authoring/types';
import {
  evaluateSimulationFrame,
  findStageAtProgress,
} from '../chemistry/reactionChamber/simulation/frameEvaluator';
import { compileReactionSimulation } from '../chemistry/reactionChamber/simulation/reactionCompiler';
import type { Part02AcceptanceTestReport } from '../chemistry/reactionChamber/simulation/testSuitePart02';
import type {
  ChamberCameraState,
  ChamberViewSettings,
  CompiledReactionSimulation,
} from '../chemistry/reactionChamber/simulation/types';
import type {
  MechanismAvailability,
  ReactionChamberDatabase,
} from '../chemistry/reactionChamber/types';
import { ReactionPlaybackFooter } from '../components/reactionChamber/ReactionPlaybackFooter';
import {
  LeftReactionDrawer,
  RightInspectionDrawer,
} from '../components/reactionChamber/ReactionSidePanels';

function formatMechanismBadgeText(availability: MechanismAvailability): string {
  if (availability === 'AVAILABLE') return 'Verified Mechanism (AVAILABLE)';
  if (availability === 'PARTIAL') return 'Partial Mechanism (CONCEPTUAL GAP)';
  return 'Conceptual Sequence (Mechanism NOT_PROVIDED)';
}
import { ReactionViewport25D } from '../components/reactionChamber/ReactionViewport25D';
import { useI18n } from '../i18n/translations';

const EquationSimulatorModal = lazy(() =>
  import('../components/reactionChamber/EquationSimulatorModal').then((m) => ({
    default: m.EquationSimulatorModal,
  }))
);
const ReactionSelectorModal = lazy(() =>
  import('../components/reactionChamber/ReactionSelectorModal').then((m) => ({
    default: m.ReactionSelectorModal,
  }))
);

const AuthoringStudioPage = lazy(() =>
  import('../components/reactionChamber/authoring/AuthoringStudioPage').then((m) => ({
    default: m.AuthoringStudioPage,
  }))
);
const ReactionChamberDataPage = lazy(() =>
  import('./ReactionChamberDataPage').then((m) => ({
    default: m.ReactionChamberDataPage,
  }))
);

type WorkspaceMode = 'chamber_25d' | 'data_inspector' | 'authoring';

const DEFAULT_CAMERA: ChamberCameraState = {
  zoom: 1.0,
  panX: 0,
  panY: 0,
  tiltDeg: 10,
  yawDeg: 0,
};

const DEFAULT_VIEW_SETTINGS: ChamberViewSettings = {
  showLabels: true,
  showBonds: true,
  showCharges: true,
  showLonePairs: true,
  showSolvent: true,
  showObservations: true,
  showSpeciesHighlight: true,
  indicator: 'none',
  equationMode: 'molecular',
  playbackSpeed: 1,
};

const FULL_RUN_SECONDS_AT_1X = 18;

export function ReactionChamberWorkspacePage() {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('chamber_25d');
  const [db, setDb] = useState<ReactionChamberDatabase | null>(null);
  const [publishedMap, setPublishedMap] = useState<Record<string, ReactionAuthoringPackage>>({});
  const [publishedIds, setPublishedIds] = useState<string[] | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedReactionId, setSelectedReactionId] = useState<string>('rxn_01_acid_ionization');
  const [customSimulations, setCustomSimulations] = useState<
    Record<string, CompiledReactionSimulation>
  >({});
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [equationModalOpen, setEquationModalOpen] = useState(false);
  const [validationOpen, setValidationOpen] = useState(false);
  const [part02Report, setPart02Report] = useState<Part02AcceptanceTestReport | null>(null);

  // Side drawer collapse states
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  // Viewport & simulation states
  const [camera, setCamera] = useState<ChamberCameraState>(DEFAULT_CAMERA);
  const [viewSettings, setViewSettings] = useState<ChamberViewSettings>(DEFAULT_VIEW_SETTINGS);
  const [selectedAtomUid, setSelectedAtomUid] = useState<string | null>(null);
  const [selectedBondUid, setSelectedBondUid] = useState<string | null>(null);
  const [selectedMoleculeUid, setSelectedMoleculeUid] = useState<string | null>(null);

  // Playback engine states
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [clockSec, setClockSec] = useState(0);

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const loadDataset = async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [dsRes, pubRes] = await Promise.all([
        fetch('/api/chem/reaction-chamber/dataset', { signal }),
        fetch('/api/chem/reaction-chamber/authoring/published', { signal }),
      ]);
      if (!dsRes.ok) throw new Error(`HTTP ${dsRes.status}`);
      const payload = (await dsRes.json()) as { database: ReactionChamberDatabase };
      if (signal?.aborted) return;
      setDb(payload.database);

      let activePubIds: string[] | undefined;
      if (pubRes.ok) {
        const pubPayload = (await pubRes.json()) as {
          publishedMap?: Record<string, ReactionAuthoringPackage>;
          publishedIds?: string[];
        };
        if (signal?.aborted) return;
        setPublishedMap(pubPayload.publishedMap ?? {});
        setPublishedIds(pubPayload.publishedIds);
        activePubIds = pubPayload.publishedIds;
      }

      if (!selectedReactionId.startsWith('custom_')) {
        if (activePubIds && activePubIds.length > 0 && !activePubIds.includes(selectedReactionId)) {
          setSelectedReactionId(activePubIds[0]);
        } else if (
          payload.database.reactions.length > 0 &&
          !payload.database.reactions.some((r) => r.id === selectedReactionId)
        ) {
          setSelectedReactionId(payload.database.reactions[0].id);
        }
      }
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Part 01 Reaction Database.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const ctrl = new AbortController();
    void loadDataset(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const simulation = useMemo(() => {
    if (customSimulations[selectedReactionId]) {
      return customSimulations[selectedReactionId];
    }
    if (!db) return null;
    return compileReactionSimulation(db, selectedReactionId, publishedMap[selectedReactionId]);
  }, [db, selectedReactionId, publishedMap, customSimulations]);

  const frame = useMemo(() => {
    if (!simulation) return null;
    return evaluateSimulationFrame(simulation, progress, clockSec, viewSettings.indicator);
  }, [simulation, progress, clockSec, viewSettings.indicator]);

  // Reset timeline & selection when changing reaction
  const handleSelectReaction = (nextId: string) => {
    setSelectedReactionId(nextId);
    setProgress(0);
    setIsPlaying(false);
    setIsPaused(false);
    setSelectedAtomUid(null);
    setSelectedBondUid(null);
    setSelectedMoleculeUid(null);
  };

  const handleCompiledCustomSimulation = (sim: CompiledReactionSimulation) => {
    setCustomSimulations((prev) => ({
      ...prev,
      [sim.reaction_id]: sim,
    }));
    handleSelectReaction(sim.reaction_id);
  };

  const isReversibleOscillating = useMemo(() => {
    if (!simulation) return false;
    const stage = findStageAtProgress(simulation.stages, progress);
    return Boolean(stage.physical_effects.reversible_oscillation && progress >= stage.t_start + 0.01);
  }, [simulation, progress]);

  // Smooth playback loop + equilibrium oscillation loop (paused ambient FX handled inside Canvas)
  useEffect(() => {
    if (workspaceMode !== 'chamber_25d' || !simulation) return;
    if (!isPlaying && !isReversibleOscillating) return;

    let oscAccumulator = 0;
    const tick = (now: number) => {
      if (document.hidden) {
        lastTimeRef.current = null;
        rafRef.current = null;
        return;
      }
      if (lastTimeRef.current === null) lastTimeRef.current = now;
      const dt = Math.min(0.08, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      if (isPlaying) {
        setClockSec((c) => c + dt);
        setProgress((prev) => {
          const delta = (dt * viewSettings.playbackSpeed) / FULL_RUN_SECONDS_AT_1X;
          const next = prev + delta;
          if (next >= 1) {
            setIsPlaying(false);
            setIsPaused(false);
            return 1;
          }
          return next;
        });
      } else if (isReversibleOscillating) {
        oscAccumulator += dt;
        if (oscAccumulator >= 0.04) {
          const step = oscAccumulator;
          oscAccumulator = 0;
          setClockSec((c) => c + step);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const syncVisibility = () => {
      if (document.hidden) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        lastTimeRef.current = null;
      } else if (rafRef.current === null) {
        lastTimeRef.current = null;
        rafIdCheckAndStart();
      }
    };

    const rafIdCheckAndStart = () => {
      rafRef.current = requestAnimationFrame(tick);
    };

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [
    workspaceMode,
    simulation,
    isPlaying,
    isReversibleOscillating,
    viewSettings.playbackSpeed,
  ]);

  // Playback handlers
  const handlePlayOrResume = () => {
    if (progress >= 0.995) {
      setProgress(0);
    }
    setIsPlaying(true);
    setIsPaused(false);
  };

  const handlePause = () => {
    setIsPlaying(false);
    setIsPaused(true);
  };

  const handleStop = () => {
    setIsPlaying(false);
    setIsPaused(false);
    setProgress(0);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setIsPaused(false);
    setProgress(0);
    setSelectedAtomUid(null);
    setSelectedBondUid(null);
    setSelectedMoleculeUid(null);
  };

  const handleStepDelta = (dir: -1 | 1) => {
    if (!simulation) return;
    setIsPlaying(false);
    setIsPaused(true);
    const currentIdx = simulation.stages.findIndex(
      (s) => s.stage_code === frame?.stage.stage_code
    );
    const nextIdx = Math.max(0, Math.min(simulation.stages.length - 1, currentIdx + dir));
    const st = simulation.stages[nextIdx];
    const targetProgress = nextIdx === 0 ? 0 : Math.min(1, st.t_start + (st.t_end - st.t_start) * 0.5);
    setProgress(targetProgress);
  };

  const handleSelectStage = (stageIndex: number) => {
    if (!simulation) return;
    const st = simulation.stages[stageIndex];
    if (!st) return;
    setIsPlaying(false);
    setIsPaused(true);
    setProgress(stageIndex === 0 ? 0 : st.t_start + (st.t_end - st.t_start) * 0.45);
  };

  const handleRunPart02Validation = async () => {
    if (!db) return;
    const { runPart02SimulationTests } = await import(
      '../chemistry/reactionChamber/simulation/testSuitePart02'
    );
    const report = runPart02SimulationTests(db);
    setPart02Report(report);
    setValidationOpen(true);
  };

  const toggleSetting = (key: keyof ChamberViewSettings) => {
    setViewSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-[#040814] text-slate-100">
      {/* Unified Top Module Header & Mode Switch */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-[#070E1F] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-cyan-400" />
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-cyan-300">
              {isEn ? 'ChemLab · Molecular Reaction Chamber' : 'ChemLab · Buồng Phản Ứng Phân Tử'}
            </span>
          </div>

          <div className="h-4 w-px bg-cyan-500/20" />

          {/* Mode Tabs: Part 02 (default) vs Part 01 Data Inspector */}
          <div className="flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setWorkspaceMode('chamber_25d')}
              className={`rounded-md px-3 py-1 transition-colors whitespace-nowrap ${
                workspaceMode === 'chamber_25d'
                  ? 'bg-cyan-400 font-semibold text-[#040814]'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              {isEn ? '2.5D Reaction Chamber (Part 02)' : 'Buồng Phản Ứng 2.5D (Part 02)'}
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('data_inspector')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors whitespace-nowrap ${
                workspaceMode === 'data_inspector'
                  ? 'bg-cyan-400 font-semibold text-[#040814]'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              <Database className="h-3 w-3" />
              <span>{isEn ? 'P1 Data & Sources (Part 01)' : 'CSDL & Nguồn P1 (Part 01)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('authoring')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors whitespace-nowrap ${
                workspaceMode === 'authoring'
                  ? 'bg-cyan-400 font-semibold text-[#040814]'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              <FileEdit className="h-3 w-3" />
              <span>{isEn ? 'Authoring & Validation (Part 03)' : 'Biên soạn & Kiểm định (Part 03)'}</span>
            </button>
          </div>
        </div>

        {/* Part 02 Quick Actions */}
        {workspaceMode === 'chamber_25d' && db && simulation && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEquationModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isEn ? 'Equation → 2.5D' : 'Nhập PTHH → 2.5D'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectorOpen(true)}
              className="inline-flex max-w-xs sm:max-w-sm items-center gap-2 rounded-lg border border-cyan-400/50 bg-cyan-400/12 px-3 py-1.5 font-mono text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/20 whitespace-nowrap"
            >
              <span className="truncate">
                {simulation.reaction.reaction_code}: {simulation.reaction.reaction_name}
                {publishedMap[selectedReactionId] ? ` · v${publishedMap[selectedReactionId].version}` : ''}
              </span>
              <span className="shrink-0 text-cyan-400">▾</span>
            </button>

            <button
              type="button"
              onClick={handleRunPart02Validation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 font-mono text-[11px] text-emerald-200 hover:bg-emerald-400/20 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isEn ? 'Verify 2.5D Physics & P1' : 'Kiểm định 2.5D & P1'}</span>
            </button>
          </div>
        )}
      </header>

      {/* Mode 2: Intact Part 01 Data & Source Inspector | Mode 3: Part 03 Authoring Studio */}
      {workspaceMode === 'data_inspector' ? (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-cyan-300">
              Loading P1 Data Inspector...
            </div>
          }
        >
          <ReactionChamberDataPage embedded />
        </Suspense>
      ) : workspaceMode === 'authoring' && db ? (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-cyan-300">
              Loading Part 03 Authoring Studio...
            </div>
          }
        >
          <AuthoringStudioPage p1Db={db} onRefreshPublishedAndP1={loadDataset} />
        </Suspense>
      ) : loading ? (
        <div className="flex flex-1 items-center justify-center p-10 text-sm text-cyan-300">
          Loading Part 01 Reaction Database and compiling 2.5D chamber...
        </div>
      ) : errorMsg || !db || !simulation || !frame ? (
        <div className="mx-auto my-12 max-w-lg rounded-xl border border-rose-500/30 bg-[#0A1224] p-6 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-rose-400" />
          <h2 className="mt-2 font-display text-lg font-medium text-rose-200">
            Unable to Initialize 2.5D Reaction Chamber
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {errorMsg ?? 'Selected reaction failed Part 01 completeness validation.'}
          </p>
          <button
            type="button"
            onClick={() => void loadDataset()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 font-mono text-xs font-semibold text-[#040814]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Part 01 Load</span>
          </button>
        </div>
      ) : (
        <>
          {/* Secondary Control Strip: Layer Toggles & Mechanism Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 bg-[#050B1A] px-4 py-1.5 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">
                Layers:
              </span>

              <button
                type="button"
                onClick={() => toggleSetting('showLabels')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showLabels
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Tag className="h-3 w-3" />
                <span>Labels</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showBonds')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showBonds
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Link2 className="h-3 w-3" />
                <span>Bonds</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showCharges')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showCharges
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Atom className="h-3 w-3" />
                <span>Charges</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showLonePairs')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showLonePairs
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>Electron Pairs</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showSolvent')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showSolvent
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Droplets className="h-3 w-3" />
                <span>Solvent</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showObservations')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showObservations
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Observations</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('showSpeciesHighlight')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  viewSettings.showSpeciesHighlight
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <span>Species Halo</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-[10px]">
              <span
                className={
                  simulation.has_verified_mechanism ? 'text-emerald-300' : 'text-amber-300'
                }
              >
                {formatMechanismBadgeText(simulation.reaction.mechanism_availability)}
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300 tabular-nums">
                Atoms: {simulation.conservation.mapped_atom_count} · Charge:{' '}
                {simulation.conservation.charge_reactant}
              </span>
            </div>
          </div>

          {/* Center 3-Column Guided Workspace */}
          <div className="flex flex-1 flex-col lg:min-h-[520px] lg:flex-row">
            <LeftReactionDrawer
              collapsed={leftCollapsed}
              onToggleCollapse={() => setLeftCollapsed((v) => !v)}
              simulation={simulation}
              frame={frame}
              selectedMoleculeUid={selectedMoleculeUid}
              onSelectMolecule={(uid) => {
                setSelectedMoleculeUid(uid);
                setSelectedAtomUid(null);
                setSelectedBondUid(null);
              }}
            />

            <main className="flex flex-1 flex-col p-3">
              <ReactionViewport25D
                simulation={simulation}
                frame={frame}
                camera={camera}
                onCameraChange={setCamera}
                onResetCamera={() => setCamera(DEFAULT_CAMERA)}
                viewSettings={viewSettings}
                selectedAtomUid={selectedAtomUid}
                selectedBondUid={selectedBondUid}
                selectedMoleculeUid={selectedMoleculeUid}
                onSelectAtom={setSelectedAtomUid}
                onSelectBond={setSelectedBondUid}
                onSelectMolecule={setSelectedMoleculeUid}
                clockSec={clockSec}
              />
            </main>

            <RightInspectionDrawer
              collapsed={rightCollapsed}
              onToggleCollapse={() => setRightCollapsed((v) => !v)}
              simulation={simulation}
              frame={frame}
              selectedAtomUid={selectedAtomUid}
              selectedBondUid={selectedBondUid}
              selectedMoleculeUid={selectedMoleculeUid}
              viewSettings={viewSettings}
              onUpdateViewSettings={setViewSettings}
            />
          </div>

          {/* Bottom Timeline, Playback Controls & Synchronized P1 Equation */}
          <ReactionPlaybackFooter
            simulation={simulation}
            frame={frame}
            progress={progress}
            isPlaying={isPlaying}
            isPaused={isPaused}
            playbackSpeed={viewSettings.playbackSpeed}
            equationMode={viewSettings.equationMode}
            onPlayOrResume={handlePlayOrResume}
            onPause={handlePause}
            onStop={handleStop}
            onReset={handleReset}
            onPrevStep={() => handleStepDelta(-1)}
            onNextStep={() => handleStepDelta(1)}
            onSeekProgress={(val) => {
              setIsPlaying(false);
              setIsPaused(true);
              setProgress(val);
            }}
            onSelectStage={handleSelectStage}
            onChangeSpeed={(speed) =>
              setViewSettings((prev) => ({ ...prev, playbackSpeed: speed }))
            }
            onChangeEquationMode={(mode) =>
              setViewSettings((prev) => ({ ...prev, equationMode: mode }))
            }
          />

          {/* Reaction Selector Modal */}
          {selectorOpen && (
            <Suspense fallback={null}>
              <ReactionSelectorModal
                open={selectorOpen}
                db={db}
                selectedReactionId={selectedReactionId}
                publishedIds={publishedIds}
                publishedMap={publishedMap}
                customSimulations={customSimulations}
                onSelectReaction={handleSelectReaction}
                onClose={() => setSelectorOpen(false)}
              />
            </Suspense>
          )}

          {/* Custom Chemical Equation -> 2.5D Composer Modal */}
          {equationModalOpen && (
            <Suspense fallback={null}>
              <EquationSimulatorModal
                open={equationModalOpen}
                db={db}
                onClose={() => setEquationModalOpen(false)}
                onCompiledSimulation={handleCompiledCustomSimulation}
              />
            </Suspense>
          )}

          {/* Part 02 Scientific Validation Report Modal */}
          {validationOpen && part02Report && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
              onClick={() => setValidationOpen(false)}
            >
              <div
                className="flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-emerald-500/30 bg-[#0A1224] text-slate-100 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-400">
                      Part 02 Scientific Validation Suite
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-medium text-cyan-50">
                      2.5D Simulation Verification ({part02Report.passed}/{part02Report.total} Passed)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setValidationOpen(false)}
                    aria-label="Close validation report"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/20 text-slate-300 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 divide-y divide-cyan-500/10 overflow-y-auto px-5 py-2">
                  {part02Report.results.map((tc) => (
                    <div key={tc.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <div className="font-mono text-[10px] text-cyan-400">
                          {tc.id} · {tc.category}
                        </div>
                        <div className="mt-0.5 font-medium text-slate-100">{tc.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{tc.detail}</div>
                      </div>
                      {tc.passed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>PASS</span>
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-rose-400">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>FAIL</span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
