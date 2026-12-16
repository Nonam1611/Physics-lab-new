import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  Layers,
  Maximize2,
  Minimize2,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  getDefaultP4Params,
  P4_MODULES_BY_ID,
  P4_MODULES_CATALOG,
} from '../../../chemistry/interactionStudio/p4/modulesRegistry';
import {
  CHEMICAL_REACTIONS_BY_ID,
  CHEMICAL_REACTIONS_LIBRARY,
  getReactionsForModule,
} from '../../../chemistry/interactionStudio/p4/reactionLibrary';
import {
  executeP4SimulationAsync,
  getCachedP4SimulationSync,
} from '../../../chemistry/interactionStudio/p4/computeBridge';
import { hashP4Params, runP4Simulation } from '../../../chemistry/interactionStudio/p4/solvers';
import { buildP4LabWorkspaceState } from '../../../chemistry/interactionStudio/p4/workspaceBuilder';
import {
  runP4ValidationSuite,
  type P4ReadinessSummary,
} from '../../../chemistry/interactionStudio/p4/p4ValidationSuite';
import type {
  P4ModuleId,
  P4ParameterMap,
  P4SimulationResult,
  P4VisualLayerId,
} from '../../../chemistry/interactionStudio/p4/types';
import {
  buildWorkspaceSessionExportJson,
  labWorkspaceReducer,
  type LabWorkspaceAction,
} from '../../../chemistry/interactionStudio/p2/stateManager';
import type {
  LabWorkspaceState,
  MolecularVisualMode,
} from '../../../chemistry/interactionStudio/p2/types';
import { LabBottomTimeline } from '../lab/LabBottomTimeline';
import { LabViewport25D, type LabViewport25DHandle } from '../lab/LabViewport25D';
import { P4AnalysisPanel } from './P4AnalysisPanel';
import { P4ChemicalEquationPanel } from './P4ChemicalEquationPanel';

const LAYER_LABELS_VI: Record<P4VisualLayerId, string> = {
  L1_MACROSCOPIC: 'L1 · Vĩ mô & Bình phản ứng',
  L2_MOLECULAR: 'L2 · Phân tử & Ion 3D',
  L3_ELECTRONIC: 'L3 · Điện tích & Chuyển e⁻/H⁺',
  L4_ENERGY: 'L4 · Năng lượng & Tọa độ',
  L5_OBSERVATION: 'L5 · Nhãn & Chú giải',
};

interface P4ChemicalLabWorkspaceProps {
  initialModuleId?: P4ModuleId;
  initialReactionId?: string;
}

export function P4ChemicalLabWorkspace({
  initialModuleId = 'mod_02_acid_base',
  initialReactionId,
}: P4ChemicalLabWorkspaceProps) {
  const [moduleId, setModuleId] = useState<P4ModuleId>(initialModuleId);
  const defaultRxn = useMemo(() => {
    if (initialReactionId && CHEMICAL_REACTIONS_BY_ID.has(initialReactionId)) {
      return initialReactionId;
    }
    return P4_MODULES_BY_ID.get(initialModuleId)?.defaultReactionId ?? 'C-002';
  }, [initialModuleId, initialReactionId]);

  const [reactionId, setReactionId] = useState<string>(defaultRxn);
  const [paramMap, setParamMap] = useState<P4ParameterMap>(() =>
    getDefaultP4Params(initialModuleId)
  );
  const [activeLayers, setActiveLayers] = useState<Record<P4VisualLayerId, boolean>>(
    () => P4_MODULES_BY_ID.get(initialModuleId)!.defaultLayers
  );

  const [showLibraryDrawer, setShowLibraryDrawer] = useState(false);
  const [suiteReport, setSuiteReport] = useState<P4ReadinessSummary | null>(null);
  const [rightTab, setRightTab] = useState<'equation' | 'analysis' | 'notes'>('analysis');
  const [obsNote, setObsNote] = useState('');

  const initialSim = useMemo(
    () => runP4Simulation(initialModuleId, defaultRxn, getDefaultP4Params(initialModuleId)),
    [initialModuleId, defaultRxn]
  );
  const [simulation, setSimulation] = useState<P4SimulationResult>(initialSim);
  const [executionMode, setExecutionMode] = useState<'worker' | 'cache' | 'sync_fallback'>(
    'sync_fallback'
  );

  const [liveState, setLiveState] = useState<LabWorkspaceState>(() =>
    buildP4LabWorkspaceState({
      moduleId: initialModuleId,
      reactionId: defaultRxn,
      paramMap: getDefaultP4Params(initialModuleId),
      simulation: initialSim,
      activeLayers: P4_MODULES_BY_ID.get(initialModuleId)!.defaultLayers,
    })
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'viewport' | 'controls' | 'analysis'>('viewport');

  const viewportRef = useRef<LabViewport25DHandle | null>(null);
  const requestSeqRef = useRef(0);
  const lastAppliedSigRef = useRef<string>(
    `${initialSim.paramsHash}::layers=${JSON.stringify(P4_MODULES_BY_ID.get(initialModuleId)!.defaultLayers)}`
  );

  useEffect(() => {
    setModuleId(initialModuleId);
    const meta = P4_MODULES_BY_ID.get(initialModuleId)!;
    const nextRxn =
      initialReactionId && CHEMICAL_REACTIONS_BY_ID.has(initialReactionId)
        ? initialReactionId
        : meta.defaultReactionId;
    setReactionId(nextRxn);
    setParamMap(getDefaultP4Params(initialModuleId));
    setActiveLayers(meta.defaultLayers);
  }, [initialModuleId, initialReactionId]);

  useEffect(() => {
    const paramSig = hashP4Params(moduleId, reactionId, paramMap);
    const fullSig = `${paramSig}::layers=${JSON.stringify(activeLayers)}`;
    if (lastAppliedSigRef.current === fullSig) return;

    const applyResult = (result: P4SimulationResult, mode: 'worker' | 'cache' | 'sync_fallback') => {
      lastAppliedSigRef.current = fullSig;
      setSimulation(result);
      setExecutionMode(mode);
      setLiveState((prev) =>
        buildP4LabWorkspaceState({
          moduleId,
          reactionId,
          paramMap,
          simulation: result,
          activeLayers,
          previousVisual:
            prev.sourceId === `P4_${moduleId}_${reactionId}` ? prev.visual : undefined,
          previousStageIndex:
            prev.sourceId === `P4_${moduleId}_${reactionId}`
              ? prev.timeline.currentStageIndex
              : 0,
        })
      );
    };

    const cached = getCachedP4SimulationSync(moduleId, reactionId, paramMap);
    if (cached) {
      applyResult(cached, 'cache');
      return;
    }

    const seq = ++requestSeqRef.current;
    let active = true;
    const rafId = window.requestAnimationFrame(() => {
      if (!active || seq !== requestSeqRef.current) return;
      void executeP4SimulationAsync(moduleId, reactionId, paramMap).then(
        ({ result, executionMode: mode }) => {
          if (!active || seq !== requestSeqRef.current) return;
          applyResult(result, mode);
        }
      );
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [moduleId, reactionId, paramMap, activeLayers]);

  const moduleMeta = P4_MODULES_BY_ID.get(moduleId)!;
  const reaction =
    CHEMICAL_REACTIONS_BY_ID.get(reactionId) ?? CHEMICAL_REACTIONS_LIBRARY[0];
  const moduleReactions = useMemo(() => getReactionsForModule(moduleId), [moduleId]);

  const syncedDispatch: React.Dispatch<LabWorkspaceAction> = useCallback((action) => {
    setLiveState((prev) => labWorkspaceReducer(prev, action));
  }, []);

  const handleSelectModule = (nextModId: P4ModuleId) => {
    const meta = P4_MODULES_BY_ID.get(nextModId)!;
    setModuleId(nextModId);
    setReactionId(meta.defaultReactionId);
    setParamMap(getDefaultP4Params(nextModId));
    setActiveLayers(meta.defaultLayers);
  };

  const handleSelectReaction = (nextRxnId: string, preferredModule?: P4ModuleId) => {
    const rxn = CHEMICAL_REACTIONS_BY_ID.get(nextRxnId);
    if (!rxn) return;
    const targetMod = preferredModule ?? moduleId;
    const compatible =
      rxn.moduleId === targetMod || (rxn.secondaryModuleIds?.includes(targetMod) ?? false);
    if (!compatible) {
      const meta = P4_MODULES_BY_ID.get(rxn.moduleId)!;
      setModuleId(rxn.moduleId);
      setParamMap(getDefaultP4Params(rxn.moduleId));
      setActiveLayers(meta.defaultLayers);
    }
    setReactionId(rxn.reactionId);
    setShowLibraryDrawer(false);
  };

  const handleResetParams = () => {
    setParamMap(getDefaultP4Params(moduleId));
    setActiveLayers(moduleMeta.defaultLayers);
  };

  const handleToggleLayer = (layerId: P4VisualLayerId) => {
    setActiveLayers((prev) => ({ ...prev, [layerId]: !prev[layerId] }));
  };

  const handleSaveObservation = () => {
    const topOut = simulation.outputs[0];
    syncedDispatch({
      type: 'ADD_OBSERVATION',
      category: 'CALCULATED_OBSERVATION',
      observedChange: topOut
        ? `${reaction.reactionId}: ${topOut.symbol} = ${topOut.value} ${topOut.unit}`
        : reaction.finalState.summaryVi,
      userNote:
        obsNote.trim() ||
        `Ghi nhận ${reaction.reactionId} (${moduleMeta.titleVi}) tại thông số hiện hành.`,
      relatedVariable: topOut ? topOut.symbol : reaction.reactionId,
    });
    setObsNote('');
  };

  const handleExportJson = () => {
    const baseJson = JSON.parse(buildWorkspaceSessionExportJson(liveState));
    const p5Readiness = suiteReport ?? runP4ValidationSuite();
    const payload = {
      ...baseJson,
      p4ChemicalLab: {
        moduleId,
        reactionId,
        parameters: paramMap,
        validationStatus: reaction.validationStatus,
        solverDiagnostics: simulation.solverDiagnostics,
        validationReport: simulation.validationReport,
        outputs: simulation.outputs,
        p5ReadinessSummary: {
          p5Ready: p5Readiness.p5Ready,
          passedCases: p5Readiness.passedCases,
          totalCases: p5Readiness.totalCases,
          contracts: p5Readiness.p5ContractsExported,
        },
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chemlab_p4_${moduleId}_${reactionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunValidationSuite = () => {
    setSuiteReport(runP4ValidationSuite());
  };

  const visualMode = liveState.visual.molecularDisplayMode;

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#040814] p-2 sm:p-3 overflow-hidden'
          : 'flex flex-col rounded-2xl border border-cyan-500/25 bg-[#040814] overflow-hidden'
      }
    >
      {/* TOP BAR · MODULE SWITCHER & LIBRARY TOOLS */}
      <div className="border-b border-cyan-500/20 bg-[#0A1224] px-3 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FlaskConical className="h-4 w-4 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-400">
                P4 · Phòng thí nghiệm Tương tác Hóa học · Bộ giải RK45 &amp; Newton–Raphson
              </div>
              <h2 className="truncate font-display text-sm sm:text-base font-medium text-cyan-50">
                {moduleMeta.titleVi} — {reaction.titleVi}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowLibraryDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                showLibraryDrawer
                  ? 'border-cyan-400 bg-cyan-400 text-[#040814] font-semibold'
                  : 'border-cyan-500/30 bg-[#040814] text-cyan-100 hover:border-cyan-400/60'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Thư viện C-001..C-008</span>
            </button>

            <button
              type="button"
              onClick={handleRunValidationSuite}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Kiểm chứng P4</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Xuất JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 py-1.5 text-[11px] text-slate-300 hover:text-cyan-100 whitespace-nowrap shrink-0"
              title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* 5 Core Chemical Modules */}
        <div className="flex flex-wrap gap-1.5">
          {P4_MODULES_CATALOG.map((mod) => {
            const active = mod.moduleId === moduleId;
            return (
              <button
                key={mod.moduleId}
                type="button"
                onClick={() => handleSelectModule(mod.moduleId)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-400 bg-cyan-400 text-[#040814] font-semibold'
                    : 'border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-100'
                }`}
              >
                <span className="font-mono text-[10px] opacity-80">0{mod.order}</span>
                <span>{mod.titleVi}</span>
              </button>
            );
          })}
        </div>

        {/* Reaction Tabs within active module + Quick Validation Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyan-500/15 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-slate-400">Phản ứng:</span>
            {moduleReactions.map((rxn) => {
              const active = rxn.reactionId === reaction.reactionId;
              return (
                <button
                  key={rxn.reactionId}
                  type="button"
                  onClick={() => handleSelectReaction(rxn.reactionId, moduleId)}
                  className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100 font-semibold'
                      : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  {rxn.reactionId} · {rxn.equations.netIonicEquation.split(' ')[0]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
            <span className="text-slate-400">
              Cấp: <span className="text-cyan-200">{reaction.educationLevel}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">
              Trạng thái: <span className="text-emerald-300">{reaction.validationStatus}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">
              Mô hình: <span className="text-cyan-200">{reaction.adapterKind}</span>
            </span>
          </div>
        </div>

        {/* Expandable Validation Suite Report Banner */}
        {suiteReport && (
          <div className="rounded-lg border border-emerald-400/35 bg-[#040814] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  Kết quả Tự kiểm định P4: {suiteReport.passedCases}/{suiteReport.totalCases} ca đạt chuẩn · P5 Ready:{' '}
                  {suiteReport.p5Ready ? 'SẴN SÀNG' : 'CẦN RÀ SOÁT'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSuiteReport(null)}
                className="font-mono text-[10px] text-slate-400 hover:text-slate-200"
              >
                Đóng báo cáo
              </button>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-3 text-[11px]">
              {suiteReport.cases.map((c) => (
                <div
                  key={c.caseId}
                  className="rounded border border-cyan-500/15 bg-[#0A1224] px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                    <span className="text-cyan-200">{c.caseId}</span>
                    <span className={c.passed ? 'text-emerald-300' : 'text-rose-300'}>
                      {c.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-slate-300 truncate" title={c.detail}>
                    {c.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expandable C-001..C-008 Library Drawer */}
        {showLibraryDrawer && (
          <div className="rounded-lg border border-cyan-500/30 bg-[#040814] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase text-cyan-300">
                Toàn bộ Thư viện Phản ứng Kiểm chứng P4 (C-001 → C-008)
              </span>
              <button
                type="button"
                onClick={() => setShowLibraryDrawer(false)}
                className="font-mono text-[10px] text-slate-400 hover:text-cyan-100"
              >
                Đóng ×
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {CHEMICAL_REACTIONS_LIBRARY.map((rxn) => (
                <button
                  key={rxn.reactionId}
                  type="button"
                  onClick={() => handleSelectReaction(rxn.reactionId)}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    rxn.reactionId === reaction.reactionId
                      ? 'border-cyan-400 bg-cyan-500/15'
                      : 'border-cyan-500/20 bg-[#0A1224] hover:border-cyan-400/60'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-cyan-300">{rxn.reactionId}</span>
                    <span className="text-slate-400">{rxn.educationLevel}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-medium text-cyan-50 truncate">
                    {rxn.equations.netIonicEquation}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                    {rxn.descriptionVi}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MOBILE PANE SWITCHER */}
      <div className="flex border-b border-cyan-500/20 bg-[#0A1224] lg:hidden">
        {(
          [
            ['viewport', 'Khung 2.5D'],
            ['controls', 'Thông số'],
            ['analysis', 'Phương trình & Phân tích'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMobilePane(k)}
            className={`flex-1 py-2 text-xs font-medium ${
              mobilePane === k
                ? 'border-b-2 border-cyan-400 text-cyan-200'
                : 'text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div className="flex flex-1 min-h-[600px] overflow-hidden">
        {/* LEFT SIDEBAR: PARAMETERS & 5 LAYERS */}
        <aside
          className={`${
            mobilePane === 'controls' ? 'flex' : 'hidden lg:flex'
          } ${leftOpen ? 'w-full lg:w-72 xl:w-80' : 'lg:w-10'} shrink-0 flex-col border-r border-cyan-500/20 bg-[#0A1224] transition-all`}
        >
          <div className="flex items-center justify-between border-b border-cyan-500/15 px-3 py-2">
            {leftOpen && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                <Sliders className="h-3.5 w-3.5" />
                <span>Thông số &amp; Lớp hiển thị</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              className="hidden lg:inline-flex rounded p-1 text-slate-400 hover:text-cyan-100"
              title={leftOpen ? 'Thu gọn bảng thông số' : 'Mở bảng thông số'}
            >
              {leftOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>

          {leftOpen && (
            <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px] text-slate-300 leading-relaxed">
                {moduleMeta.scientificFocusVi}
              </div>

              {/* SI Parameter Controls */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Biến số Điều khiển (SI)
                  </span>
                  <button
                    type="button"
                    onClick={handleResetParams}
                    className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Mặc định</span>
                  </button>
                </div>

                {moduleMeta.parameterSpecs.map((spec) => {
                  const val = paramMap[spec.key] ?? spec.defaultValue;
                  if (spec.kind === 'select' && spec.options) {
                    return (
                      <div key={spec.key} className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-200">
                          {spec.labelVi}
                        </label>
                        <select
                          value={String(val)}
                          onChange={(e) =>
                            setParamMap((prev) => ({ ...prev, [spec.key]: e.target.value }))
                          }
                          className="h-8 w-full rounded border border-cyan-500/25 bg-[#040814] px-2 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
                        >
                          {spec.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.labelVi}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-slate-400">{spec.descriptionVi}</p>
                      </div>
                    );
                  }

                  const numVal = Number(val);
                  return (
                    <div key={spec.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-medium text-slate-200">
                          {spec.labelVi}
                        </label>
                        <span className="font-mono text-[11px] text-cyan-300 tabular-nums shrink-0">
                          {numVal < 0.001 ? numVal.toExponential(1) : numVal} {spec.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        value={numVal}
                        onChange={(e) =>
                          setParamMap((prev) => ({
                            ...prev,
                            [spec.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-cyan-400"
                      />
                      <p className="text-[10px] text-slate-400">{spec.descriptionVi}</p>
                    </div>
                  );
                })}
              </div>

              {/* 5 Layer Visualization Controls */}
              <div className="border-t border-cyan-500/15 pt-3 space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  <Layers className="h-3.5 w-3.5 text-cyan-400" />
                  <span>5 Lớp Trực quan Hóa học</span>
                </div>
                <div className="space-y-1">
                  {moduleMeta.supportedLayers.map((lid) => (
                    <label
                      key={lid}
                      className="flex cursor-pointer items-center justify-between rounded border border-cyan-500/15 bg-[#040814] px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="text-slate-200">{LAYER_LABELS_VI[lid]}</span>
                      <input
                        type="checkbox"
                        checked={activeLayers[lid]}
                        onChange={() => handleToggleLayer(lid)}
                        className="accent-cyan-400"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Molecular Display Mode (Reused P2 Viewport Control) */}
              <div className="border-t border-cyan-500/15 pt-3 space-y-1.5">
                <label className="block font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Kiểu hiển thị Phân tử 2.5D
                </label>
                <select
                  value={visualMode}
                  onChange={(e) =>
                    syncedDispatch({
                      type: 'SET_DISPLAY_MODE',
                      mode: e.target.value as MolecularVisualMode,
                    })
                  }
                  className="h-8 w-full rounded border border-cyan-500/25 bg-[#040814] px-2 text-xs text-cyan-100"
                >
                  <option value="ball-and-stick">Que &amp; Cầu (Ball &amp; Stick)</option>
                  <option value="space-filling">Đám mây đặc (Space-Filling)</option>
                  <option value="charge-visualization">Bản đồ Điện tích (δ⁺ / δ⁻)</option>
                  <option value="element-labels">Nhãn Nguyên tố (Element Labels)</option>
                </select>
              </div>
            </div>
          )}
        </aside>

        {/* CENTER: EXISTING P2 2.5D VIEWPORT + TIMELINE */}
        <div
          className={`${
            mobilePane === 'viewport' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 bg-[#040814]`}
        >
          {/* Compact Status Strip above 2.5D Viewport */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 bg-[#060D1E] px-3 py-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="text-cyan-300">{reaction.reactionId}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-200">{reaction.equations.netIonicEquation}</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 tabular-nums">
              {simulation.visualHints.phValue !== null && (
                <span className="text-cyan-200">
                  pH = {simulation.visualHints.phValue.toFixed(2)}
                </span>
              )}
              {simulation.visualHints.saturationRegime && (
                <span className="text-amber-200">
                  {simulation.visualHints.saturationRegime === 'supersaturated'
                    ? 'Qsp > Ksp (Kết tủa)'
                    : simulation.visualHints.saturationRegime === 'equilibrium'
                      ? 'Qsp = Ksp (Cân bằng)'
                      : 'Qsp < Ksp (Chưa bão hòa)'}
                </span>
              )}
            </div>
          </div>

          {/* Reused P2 2.5D Viewport */}
          <div className="relative flex-1 min-h-[340px]">
            <LabViewport25D ref={viewportRef} state={liveState} dispatch={syncedDispatch} />
          </div>

          {/* Reused P2 Bottom Timeline */}
          {bottomOpen && (
            <div className="border-t border-cyan-500/20">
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
            </div>
          )}
          <div className="flex items-center justify-between border-t border-cyan-500/15 bg-[#0A1224] px-3 py-1 text-[10px] font-mono text-slate-400">
            <span>
              Đồng bộ giai đoạn P2/P4 · Bấm vào nguyên tử hoặc phân tử trong khung 3D để kiểm tra
            </span>
            <button
              type="button"
              onClick={() => setBottomOpen((v) => !v)}
              className="text-cyan-300 hover:underline"
            >
              {bottomOpen ? 'Ẩn dòng thời gian' : 'Hiện dòng thời gian'}
            </button>
          </div>
        </div>

        {/* RIGHT SIDEBAR: EQUATION / ANALYSIS / NOTES */}
        <aside
          className={`${
            mobilePane === 'analysis' ? 'flex' : 'hidden lg:flex'
          } ${rightOpen ? 'w-full lg:w-[400px] xl:w-[440px]' : 'lg:w-10'} shrink-0 flex-col border-l border-cyan-500/20 bg-[#0A1224] transition-all`}
        >
          <div className="flex items-center justify-between border-b border-cyan-500/15 px-3 py-2">
            {rightOpen && (
              <div className="flex items-center gap-1">
                {(
                  [
                    ['analysis', 'Phân tích & Đồ thị', BarChart3],
                    ['equation', 'Phương trình & Cơ chế', Activity],
                    ['notes', 'Nhật ký Quan sát', NotebookPen],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRightTab(id)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      rightTab === id
                        ? 'bg-cyan-400 text-[#040814] font-semibold'
                        : 'text-slate-300 hover:text-cyan-100'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              className="hidden lg:inline-flex rounded p-1 text-slate-400 hover:text-cyan-100"
              title={rightOpen ? 'Thu gọn bảng phân tích' : 'Mở bảng phân tích'}
            >
              {rightOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          {rightOpen && (
            <div className="flex-1 overflow-y-auto p-3">
              {rightTab === 'equation' && (
                <div className="space-y-4">
                  <P4ChemicalEquationPanel
                    reaction={reaction}
                    activeEquationOverride={simulation.activeEquationText}
                  />
                  {/* Step-by-step Mechanism Stages */}
                  <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                      Các Giai đoạn Cơ chế (Phân tách Khái niệm vs Định lượng)
                    </div>
                    {reaction.reactionMechanism.map((st) => (
                      <div
                        key={st.stageId}
                        className="rounded border border-cyan-500/15 bg-[#0A1224] p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-cyan-100">{st.titleVi}</span>
                          <span
                            className={`font-mono text-[10px] ${
                              st.isConceptual ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {st.validationStatus}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300">{st.descriptionVi}</p>
                        <div className="font-mono text-[10px] text-slate-400">
                          {st.initialMolecularStateVi} → {st.finalMolecularStateVi}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rightTab === 'analysis' && (
                <P4AnalysisPanel
                  reaction={reaction}
                  simulation={simulation}
                  executionMode={executionMode}
                />
              )}

              {rightTab === 'notes' && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                      Ghi nhận Kết quả Quan sát Thí nghiệm
                    </div>
                    <textarea
                      value={obsNote}
                      onChange={(e) => setObsNote(e.target.value)}
                      rows={3}
                      placeholder="Nhập nhận xét về biến đổi màu, kết tủa, pH hoặc tốc độ phản ứng..."
                      className="w-full rounded border border-cyan-500/25 bg-[#0A1224] p-2 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveObservation}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-[#040814] hover:bg-cyan-300"
                    >
                      <NotebookPen className="h-3.5 w-3.5" />
                      <span>Lưu vào Nhật ký Phiên</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {liveState.observations.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Chưa có bản ghi quan sát nào trong phiên này.
                      </p>
                    ) : (
                      liveState.observations.map((obs) => (
                        <div
                          key={obs.id}
                          className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] text-cyan-300">
                            <span>{obs.observedChange}</span>
                            <span className="text-slate-500">{obs.modelTimeLabel}</span>
                          </div>
                          <p className="text-[11px] text-slate-200">{obs.userNote}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
