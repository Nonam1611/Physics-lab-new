import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  PanelBottomClose,
  PanelBottomOpen,
  RotateCcw,
} from 'lucide-react';
import type { HydratedExperimentRecord } from '../../../chemistry/interactionStudio/types';
import type { ReactionChamberDatabase } from '../../../chemistry/reactionChamber/types';
import { P2_DEMONSTRATORS } from '../../../chemistry/interactionStudio/p2/demonstrators';
import {
  buildWorkspaceSessionExportJson,
  createInitialLabWorkspaceState,
  labWorkspaceReducer,
  type LabWorkspaceAction,
} from '../../../chemistry/interactionStudio/p2/stateManager';
import type { P2DemonstratorId } from '../../../chemistry/interactionStudio/p2/types';
import { LabBottomTimeline } from './LabBottomTimeline';
import { LabLeftPanel, type ExperimentPickerOption } from './LabLeftPanel';
import { LabRightInspector } from './LabRightInspector';
import { LabViewport25D, type LabViewport25DHandle } from './LabViewport25D';

interface LabWorkspaceProps {
  initialTarget:
    | { kind: 'demonstrator'; id: P2DemonstratorId }
    | { kind: 'p1_experiment'; experiment: HydratedExperimentRecord };
  p1Experiments: ExperimentPickerOption[];
  onLoadP1ExperimentById: (id: string) => Promise<HydratedExperimentRecord | null>;
}

export function LabWorkspace({
  initialTarget,
  p1Experiments,
  onLoadP1ExperimentById,
}: LabWorkspaceProps) {
  const [rcDb, setRcDb] = useState<ReactionChamberDatabase | null>(null);
  const viewportRef = useRef<LabViewport25DHandle | null>(null);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'viewport' | 'controls' | 'inspector'>('viewport');
  const [quickLabelOpen, setQuickLabelOpen] = useState(false);
  const [quickObserveOpen, setQuickObserveOpen] = useState(false);
  const [activeSelection, setActiveSelection] = useState(initialTarget);
  const [resetNonce, setResetNonce] = useState(0);

  useEffect(() => {
    setActiveSelection(initialTarget);
  }, [initialTarget]);

  // Load ReactionChamberDatabase once so molecular objects reuse canonical ReactionChamber structures
  useEffect(() => {
    let active = true;
    fetch('/api/chem/reaction-chamber/dataset')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.database) {
          setRcDb(d.database as ReactionChamberDatabase);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const [liveState, setLiveState] = useState(() =>
    createInitialLabWorkspaceState({
      sourceKind: activeSelection.kind,
      demonstratorId: activeSelection.kind === 'demonstrator' ? activeSelection.id : 'DEMO_A_MOLECULAR',
      p1Experiment: activeSelection.kind === 'p1_experiment' ? activeSelection.experiment : null,
      reactionChamberDb: rcDb,
    })
  );

  useEffect(() => {
    setLiveState(
      createInitialLabWorkspaceState({
        sourceKind: activeSelection.kind,
        demonstratorId: activeSelection.kind === 'demonstrator' ? activeSelection.id : 'DEMO_A_MOLECULAR',
        p1Experiment: activeSelection.kind === 'p1_experiment' ? activeSelection.experiment : null,
        reactionChamberDb: rcDb,
      })
    );
  }, [activeSelection, rcDb, resetNonce]);

  const syncedDispatch: React.Dispatch<LabWorkspaceAction> = useCallback((action) => {
    setLiveState((prev) => labWorkspaceReducer(prev, action));
  }, []);

  // Keyboard shortcuts on desktop (Undo, Redo, Play/Pause, Fit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        syncedDispatch({ type: e.shiftKey ? 'REDO' : 'UNDO' });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        syncedDispatch({ type: 'REDO' });
      } else if (e.code === 'Space') {
        e.preventDefault();
        syncedDispatch({
          type: liveState.timeline.playbackStatus === 'playing' ? 'PAUSE_TIMELINE' : 'PLAY_TIMELINE',
        });
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        viewportRef.current?.fitToScene();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [syncedDispatch, liveState.timeline.playbackStatus]);

  const handleSelectDemonstrator = (demoId: P2DemonstratorId) => {
    setActiveSelection({ kind: 'demonstrator', id: demoId });
  };

  const handleSelectP1Experiment = async (experimentId: string) => {
    const exp = await onLoadP1ExperimentById(experimentId);
    if (exp) {
      setActiveSelection({ kind: 'p1_experiment', experiment: exp });
    }
  };

  const handleExportSession = () => {
    const json = buildWorkspaceSessionExportJson(liveState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${liveState.scientific.experimentId}_p2_session.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col gap-2.5 bg-[#040814] p-3 text-slate-100'
          : 'space-y-3'
      }
    >
      {/* Quick Demonstrator Strip (Single-click switch between Demos A–E) */}
      {!isFullscreen && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-2">
          <span className="px-2 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            P2 Demonstrators
          </span>
          {P2_DEMONSTRATORS.map((d) => {
            const active =
              liveState.sourceKind === 'demonstrator' && liveState.sourceId === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => handleSelectDemonstrator(d.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                {d.code}: {d.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Workspace Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#0A1224] px-4 py-2.5">
        <div className="min-w-0">
          <div className="font-mono text-[11px] text-cyan-400">
            ChemLab · Interaction Studio · P2 2.5D Lab Engine · {liveState.scientific.adapterKind}
          </div>
          <h2 className="truncate font-display text-lg font-medium text-cyan-50">
            {liveState.scientific.experimentTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`font-mono text-[11px] ${
              liveState.scientific.validationStatus === 'PASSED'
                ? 'text-emerald-300'
                : 'text-amber-300'
            }`}
          >
            {liveState.scientific.accuracyLevel} · {liveState.scientific.validationStatus}
          </span>

          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="hidden lg:inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {leftOpen ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Tools</span>
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="hidden lg:inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <span>Inspector</span>
            {rightOpen ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setBottomOpen((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {bottomOpen ? <PanelBottomClose className="h-3.5 w-3.5" /> : <PanelBottomOpen className="h-3.5 w-3.5" />}
            <span>Timeline</span>
          </button>

          <button
            type="button"
            onClick={() => setResetNonce((n) => n + 1)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleExportSession}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Pane Switcher */}
      <div className="flex gap-1 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-1 lg:hidden">
        {(['viewport', 'controls', 'inspector'] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            className={`flex-1 rounded-lg py-2 text-xs font-medium capitalize ${
              mobilePane === pane
                ? 'bg-cyan-500/20 text-cyan-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {pane === 'viewport' ? '2.5D Viewport' : pane === 'controls' ? 'Tools & Objects' : 'Inspector & Log'}
          </button>
        ))}
      </div>

      {/* Asymmetric Split Console: Left Drawer + Center 2.5D Viewport + Right Inspector */}
      <div
        className={`grid gap-3 ${
          isFullscreen ? 'min-h-0 flex-1' : 'lg:h-[600px]'
        } ${
          leftOpen && rightOpen
            ? 'lg:grid-cols-[290px_minmax(0,1fr)_320px]'
            : leftOpen
              ? 'lg:grid-cols-[290px_minmax(0,1fr)]'
              : rightOpen
                ? 'lg:grid-cols-[minmax(0,1fr)_320px]'
                : 'lg:grid-cols-1'
        }`}
      >
        {/* Left Drawer */}
        <div className={`${mobilePane === 'controls' ? 'block' : 'hidden'} ${leftOpen ? 'lg:block lg:min-h-0' : 'lg:hidden'}`}>
          <LabLeftPanel
            state={liveState}
            dispatch={syncedDispatch}
            p1Experiments={p1Experiments}
            onSelectDemonstrator={handleSelectDemonstrator}
            onSelectP1Experiment={(id) => void handleSelectP1Experiment(id)}
            onFocusObject={(oid) => {
              syncedDispatch({ type: 'SELECT_OBJECT', objectId: oid });
              setTimeout(() => viewportRef.current?.focusSelected(), 30);
            }}
            onQuickLabelSelected={() => {
              setQuickLabelOpen(true);
              setRightOpen(true);
              setMobilePane('inspector');
            }}
            onQuickObserveSelected={() => {
              setQuickObserveOpen(true);
              setRightOpen(true);
              setMobilePane('inspector');
            }}
          />
        </div>

        {/* Center 2.5D Viewport */}
        <div
          className={`${mobilePane === 'viewport' ? 'block' : 'hidden'} lg:block min-h-[380px] lg:min-h-0`}
        >
          <LabViewport25D
            ref={viewportRef}
            state={liveState}
            dispatch={syncedDispatch}
            onOpenQuickLabel={() => {
              setQuickLabelOpen(true);
              setRightOpen(true);
              setMobilePane('inspector');
            }}
            onOpenQuickObserve={() => {
              setQuickObserveOpen(true);
              setRightOpen(true);
              setMobilePane('inspector');
            }}
          />
        </div>

        {/* Right Inspector */}
        <div className={`${mobilePane === 'inspector' ? 'block' : 'hidden'} ${rightOpen ? 'lg:block lg:min-h-0' : 'lg:hidden'}`}>
          <LabRightInspector
            state={liveState}
            dispatch={syncedDispatch}
            quickLabelOpen={quickLabelOpen}
            onCloseQuickLabel={() => setQuickLabelOpen(false)}
            quickObserveOpen={quickObserveOpen}
            onCloseQuickObserve={() => setQuickObserveOpen(false)}
          />
        </div>
      </div>

      {/* Bottom Timeline Dock */}
      {bottomOpen && (
        <LabBottomTimeline
          state={liveState}
          dispatch={syncedDispatch}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
          onCameraPreset={(p) => viewportRef.current?.setPreset(p)}
          onFitView={() => viewportRef.current?.fitToScene()}
          onResetCamera={() => viewportRef.current?.resetCamera25D()}
          onToggleProjection={() => viewportRef.current?.toggleProjection()}
          onExportPng={() => viewportRef.current?.exportPng()}
        />
      )}
    </div>
  );
}
