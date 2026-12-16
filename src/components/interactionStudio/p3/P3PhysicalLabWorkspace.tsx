import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  NotebookPen,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  getDefaultP3Params,
  PHYSICAL_MODULES_BY_ID,
  PHYSICAL_MODULES_CATALOG,
} from '../../../chemistry/interactionStudio/p3/modulesRegistry';
import {
  executeP3SimulationAsync,
  getCachedP3SimulationSync,
} from '../../../chemistry/interactionStudio/p3/computeBridge';
import { hashP3Params, runP3Simulation } from '../../../chemistry/interactionStudio/p3/solvers';
import {
  buildP3LabWorkspaceState,
  layersForP3View,
} from '../../../chemistry/interactionStudio/p3/workspaceBuilder';
import type {
  P3ModuleId,
  P3ParameterMap,
  P3SimulationResult,
  P3VisualViewId,
} from '../../../chemistry/interactionStudio/p3/types';
import {
  buildWorkspaceSessionExportJson,
  labWorkspaceReducer,
  type LabWorkspaceAction,
} from '../../../chemistry/interactionStudio/p2/stateManager';
import type { LabWorkspaceState, MolecularVisualMode } from '../../../chemistry/interactionStudio/p2/types';
import { LabBottomTimeline } from '../lab/LabBottomTimeline';
import { LabViewport25D, type LabViewport25DHandle } from '../lab/LabViewport25D';
import { P3AnalysisPanel } from './P3AnalysisPanel';

const VIEW_LABELS: Record<P3VisualViewId, string> = {
  molecular_structure: 'Molecular Structure',
  particle_interaction: 'Particle Interaction',
  electric_field: 'Electric Field & Equipotential',
  energy_view: 'Energy & Vectors',
  diffusion_view: 'Diffusion Box & Trails',
  temperature_field: 'Temperature Field',
  surface_interaction: 'Surface Lattice',
};

interface P3PhysicalLabWorkspaceProps {
  initialModuleId?: P3ModuleId;
}

export function P3PhysicalLabWorkspace({
  initialModuleId = 'mod_04_electrostatics',
}: P3PhysicalLabWorkspaceProps) {
  const [moduleId, setModuleId] = useState<P3ModuleId>(initialModuleId);
  const [paramMap, setParamMap] = useState<P3ParameterMap>(() => getDefaultP3Params(initialModuleId));
  const [activeView, setActiveView] = useState<P3VisualViewId>(
    () => PHYSICAL_MODULES_BY_ID.get(initialModuleId)?.defaultView ?? 'electric_field'
  );
  const [showOverviewDrawer, setShowOverviewDrawer] = useState(false);

  const initialSim = useMemo(
    () => runP3Simulation(initialModuleId, getDefaultP3Params(initialModuleId)),
    [initialModuleId]
  );
  const [simulation, setSimulation] = useState<P3SimulationResult>(initialSim);
  const [executionMode, setExecutionMode] = useState<'worker' | 'cache' | 'sync_fallback'>('sync_fallback');

  const [liveState, setLiveState] = useState<LabWorkspaceState>(() =>
    buildP3LabWorkspaceState({
      moduleId: initialModuleId,
      paramMap: getDefaultP3Params(initialModuleId),
      simulation: initialSim,
      activeView: PHYSICAL_MODULES_BY_ID.get(initialModuleId)?.defaultView ?? 'electric_field',
    })
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [analysisOpen, setAnalysisOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'viewport' | 'controls' | 'analysis'>('viewport');
  const [obsNote, setObsNote] = useState('');

  const viewportRef = useRef<LabViewport25DHandle | null>(null);
  const requestSeqRef = useRef(0);
  const lastAppliedSigRef = useRef<string>(initialSim.paramsHash);

  useEffect(() => {
    setModuleId(initialModuleId);
    const defs = getDefaultP3Params(initialModuleId);
    const dv = PHYSICAL_MODULES_BY_ID.get(initialModuleId)?.defaultView ?? 'molecular_structure';
    setParamMap(defs);
    setActiveView(dv);
  }, [initialModuleId]);

  // Execute P3 simulation via synchronous LRU fast-path or rAF-coalesced Web Worker
  useEffect(() => {
    const targetSig = `${hashP3Params(moduleId, paramMap)}@view=${activeView}`;
    if (lastAppliedSigRef.current === targetSig) return;

    const applyResult = (result: P3SimulationResult, mode: 'worker' | 'cache' | 'sync_fallback') => {
      lastAppliedSigRef.current = targetSig;
      setSimulation(result);
      setExecutionMode(mode);
      setLiveState((prev) =>
        buildP3LabWorkspaceState({
          moduleId,
          paramMap,
          simulation: result,
          activeView,
          previousVisual: prev.sourceId === `P3_${moduleId}` ? prev.visual : undefined,
        })
      );
    };

    const cached = getCachedP3SimulationSync(moduleId, paramMap, activeView);
    if (cached) {
      applyResult(cached, 'cache');
      return;
    }

    const seq = ++requestSeqRef.current;
    let active = true;
    const rafId = window.requestAnimationFrame(() => {
      if (!active || seq !== requestSeqRef.current) return;
      void executeP3SimulationAsync(moduleId, paramMap, activeView).then(({ result, executionMode: mode }) => {
        if (!active || seq !== requestSeqRef.current) return;
        applyResult(result, mode);
      });
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [moduleId, paramMap, activeView]);

  const moduleMeta = PHYSICAL_MODULES_BY_ID.get(moduleId)!;

  const syncedDispatch: React.Dispatch<LabWorkspaceAction> = useCallback((action) => {
    setLiveState((prev) => labWorkspaceReducer(prev, action));
  }, []);

  const handleSelectModule = (nextId: P3ModuleId) => {
    const meta = PHYSICAL_MODULES_BY_ID.get(nextId)!;
    const defaults = getDefaultP3Params(nextId);
    setModuleId(nextId);
    setParamMap(defaults);
    setActiveView(meta.defaultView);
    setShowOverviewDrawer(false);
  };

  const handleResetParams = () => {
    const defaults = getDefaultP3Params(moduleId);
    setParamMap(defaults);
    setActiveView(moduleMeta.defaultView);
  };

  const handleSwitchView = (nextView: P3VisualViewId) => {
    setActiveView(nextView);
    const targetLayers = layersForP3View(nextView);
    setLiveState((prev) => ({
      ...prev,
      visual: {
        ...prev.visual,
        layers: targetLayers,
      },
    }));
  };

  const handleSaveObservation = () => {
    const topOut = simulation.contract.outputData[0];
    syncedDispatch({
      type: 'ADD_OBSERVATION',
      category:
        simulation.contract.accuracyLevel === 'CONCEPTUAL'
          ? 'CONCEPTUAL_VISUAL_EVENT'
          : 'CALCULATED_OBSERVATION',
      observedChange: simulation.equationText,
      userNote: obsNote.trim() || `Captured ${moduleMeta.code} state`,
      relatedVariable: topOut ? `${topOut.symbol} = ${topOut.value} ${topOut.unit}` : moduleMeta.code,
    });
    setObsNote('');
  };

  const handleExportSession = () => {
    const baseJson = JSON.parse(buildWorkspaceSessionExportJson(liveState));
    const fullExport = {
      ...baseJson,
      p3Contract: simulation.contract,
      p3Parameters: paramMap,
      p3ComputeMode: executionMode,
    };
    const blob = new Blob([JSON.stringify(fullExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${moduleId}_p3_simulation.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasMolecularObjects = useMemo(
    () => liveState.scientific.objectOrder.some((id) => liveState.scientific.objects[id]?.kind === 'molecular'),
    [liveState.scientific]
  );

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col gap-2.5 bg-[#040814] p-3 text-slate-100'
          : 'space-y-3'
      }
    >
      {/* Modules 01–08 Selector Strip */}
      {!isFullscreen && (
        <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
              P3 · Physical Interaction Modules (01–08)
            </div>
            <button
              type="button"
              onClick={() => setShowOverviewDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
            >
              <BookOpen className="h-3 w-3" />
              <span>{showOverviewDrawer ? 'Hide Physical Overview' : 'Physical Overview & Catalog'}</span>
            </button>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {PHYSICAL_MODULES_CATALOG.map((m) => {
              const active = m.moduleId === moduleId;
              return (
                <button
                  key={m.moduleId}
                  type="button"
                  onClick={() => handleSelectModule(m.moduleId)}
                  className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-50'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                    <span className={active ? 'text-cyan-300' : 'text-cyan-400/80'}>{m.code}</span>
                    <span className="text-slate-500">{m.priorityTier}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs font-medium">{m.title}</div>
                </button>
              );
            })}
          </div>

          {showOverviewDrawer && (
            <div className="mt-3 grid gap-3 border-t border-cyan-500/15 pt-3 text-xs md:grid-cols-2">
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                <div className="font-mono text-[10px] uppercase text-cyan-400">
                  {moduleMeta.code} Scientific Background &amp; Mechanism
                </div>
                <p className="mt-1 leading-relaxed text-slate-300">{moduleMeta.scientificBackground}</p>
                <p className="mt-1.5 leading-relaxed text-slate-400">{moduleMeta.interactionMechanism}</p>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                <div className="font-mono text-[10px] uppercase text-cyan-400">
                  Mathematical Model &amp; Governing Equation
                </div>
                <div className="mt-1.5 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 py-1.5 font-mono text-[11px] text-cyan-200">
                  {moduleMeta.equationText}
                </div>
                <p className="mt-1.5 text-slate-300">{moduleMeta.mathematicalModelSummary}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Workspace Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#0A1224] px-4 py-2.5">
        <div className="min-w-0">
          <div className="font-mono text-[11px] text-cyan-400">
            {moduleMeta.code} · {moduleMeta.categoryName} · {simulation.contract.modelType}
          </div>
          <h2 className="truncate font-display text-lg font-medium text-cyan-50">
            {moduleMeta.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`font-mono text-[11px] ${
              simulation.contract.validationStatus === 'PASSED' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {simulation.contract.accuracyLevel} · {simulation.contract.validationStatus}
          </span>

          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="hidden lg:inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {leftOpen ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Parameters</span>
          </button>

          <button
            type="button"
            onClick={() => setAnalysisOpen((v) => !v)}
            className="hidden lg:inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 text-cyan-100 hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>{analysisOpen ? 'Collapse Analysis' : 'Expand Analysis'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetParams}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleExportSession}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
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

      {/* Mobile Pane Tabs */}
      <div className="flex gap-1 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-1 lg:hidden">
        {(['viewport', 'controls', 'analysis'] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            className={`flex-1 rounded-lg py-2 text-xs font-medium capitalize ${
              mobilePane === pane ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {pane === 'viewport' ? '2.5D Viewport' : pane === 'controls' ? 'Parameters' : 'Analysis & Charts'}
          </button>
        ))}
      </div>

      {/* Main Docked Split Console: Parameters | Shared P2 2.5D Viewport | Collapsible Analysis */}
      <div
        className={`grid gap-3 ${isFullscreen ? 'min-h-0 flex-1' : 'lg:h-[630px]'} ${
          leftOpen && analysisOpen
            ? 'lg:grid-cols-[290px_minmax(0,1fr)_390px]'
            : leftOpen
              ? 'lg:grid-cols-[290px_minmax(0,1fr)]'
              : analysisOpen
                ? 'lg:grid-cols-[minmax(0,1fr)_390px]'
                : 'lg:grid-cols-1'
        }`}
      >
        {/* Left Drawer: Parameter Controls & View Modes */}
        <aside
          className={`${mobilePane === 'controls' ? 'block' : 'hidden'} ${
            leftOpen ? 'lg:flex lg:min-h-0' : 'lg:hidden'
          } flex-col gap-3 overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs`}
        >
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
              <Sliders className="h-3.5 w-3.5" />
              <span>Experimental Parameters</span>
            </div>
            <div className="mt-2.5 space-y-3">
              {moduleMeta.parameterSpecs.map((spec) => {
                const val = paramMap[spec.key] ?? spec.defaultValue;
                if (spec.kind === 'select') {
                  return (
                    <div key={spec.key} className="space-y-1">
                      <label className="block font-medium text-slate-200">{spec.label}</label>
                      <select
                        value={String(val)}
                        onChange={(e) => setParamMap((p) => ({ ...p, [spec.key]: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 text-xs text-cyan-50 focus:border-cyan-400 focus:outline-none"
                      >
                        {(spec.options ?? []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-slate-400">{spec.description}</p>
                    </div>
                  );
                }

                const numVal = Number(val);
                return (
                  <div key={spec.key} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-slate-200">
                        <span className="font-mono text-cyan-300">{spec.symbol}</span> · {spec.label}
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-cyan-100">
                        {numVal} {spec.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={spec.min ?? 0}
                      max={spec.max ?? 100}
                      step={spec.step ?? 1}
                      value={numVal}
                      onChange={(e) => setParamMap((p) => ({ ...p, [spec.key]: Number(e.target.value) }))}
                      className="w-full accent-cyan-400"
                    />
                    <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                      <span>{spec.min}</span>
                      <span>{spec.description.slice(0, 48)}</span>
                      <span>{spec.max}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Visual Mode Switcher */}
          <div className="border-t border-cyan-500/15 pt-3">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
              <Eye className="h-3.5 w-3.5" />
              <span>Visualization View Mode</span>
            </div>
            <div className="mt-2 grid gap-1.5">
              {moduleMeta.supportedViews.map((vw) => (
                <button
                  key={vw}
                  type="button"
                  onClick={() => handleSwitchView(vw)}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                    activeView === vw
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  {VIEW_LABELS[vw]}
                </button>
              ))}
            </div>
          </div>

          {/* Molecular Render Mode & Layers */}
          <div className="border-t border-cyan-500/15 pt-3 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
              <Layers className="h-3.5 w-3.5" />
              <span>Layer Toggles</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px]">
              {(
                [
                  ['L2_MOLECULAR', 'Molecular'],
                  ['L3_ELECTRONIC', 'Electronic δ'],
                  ['L4_FIELD', 'Fields / Contour'],
                  ['L5_ANNOTATIONS', 'HUD Labels'],
                ] as const
              ).map(([layerKey, lbl]) => (
                <button
                  key={layerKey}
                  type="button"
                  onClick={() => syncedDispatch({ type: 'TOGGLE_LAYER', layer: layerKey })}
                  className={`rounded border px-2 py-1 text-left font-mono text-[10px] ${
                    liveState.visual.layers[layerKey]
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-400'
                  }`}
                >
                  {liveState.visual.layers[layerKey] ? '✓ ' : ''}
                  {lbl}
                </button>
              ))}
            </div>
            {hasMolecularObjects && (
              <select
                aria-label="Molecular render display mode"
                value={liveState.visual.molecularDisplayMode}
                onChange={(e) =>
                  syncedDispatch({
                    type: 'SET_DISPLAY_MODE',
                    mode: e.target.value as MolecularVisualMode,
                  })
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-[11px] text-slate-200"
              >
                <option value="ball-and-stick">Ball-and-Stick</option>
                <option value="stick">Stick</option>
                <option value="space-filling">Space-Filling (vdW)</option>
                <option value="element-labels">Element Labels</option>
                <option value="charge-visualization">Charge Polarity δ+/δ−</option>
              </select>
            )}
          </div>

          {/* Quick Observation Log */}
          <div className="border-t border-cyan-500/15 pt-3 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
              <NotebookPen className="h-3.5 w-3.5" />
              <span>Record Observation ({liveState.observations.length})</span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={obsNote}
                onChange={(e) => setObsNote(e.target.value)}
                placeholder="Note trial insight…"
                className="h-8 flex-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveObservation}
                className="h-8 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-2.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/30 whitespace-nowrap"
              >
                Log
              </button>
            </div>
          </div>
        </aside>

        {/* Center Shared P2 2.5D Viewport */}
        <div
          className={`${mobilePane === 'viewport' ? 'block' : 'hidden'} lg:block min-h-[380px] lg:min-h-0`}
        >
          <LabViewport25D
            ref={viewportRef}
            state={liveState}
            dispatch={syncedDispatch}
          />
        </div>

        {/* Right Docked Quantitative Analysis & SVG Charts Panel */}
        <div
          className={`${mobilePane === 'analysis' ? 'block' : 'hidden'} ${
            analysisOpen ? 'lg:block lg:min-h-0' : 'lg:hidden'
          }`}
        >
          <P3AnalysisPanel
            moduleMeta={moduleMeta}
            simulation={simulation}
            executionMode={executionMode}
          />
        </div>
      </div>

      {/* Shared P2 Timeline & Camera Dock */}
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
