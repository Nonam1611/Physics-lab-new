import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  Info,
  Layers,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  ALL_NUCLEAR_COMPONENTS,
  ALL_NUCLEAR_SCENARIOS,
  FISSION_VS_FUSION_PRIMER,
  IAEA_RESOURCE_CARDS,
  LAYER_LABELS,
  OPERATING_STATE_META,
  PROVENANCE_LABELS,
  getComponentsForModel,
  getScenariosForModel,
} from '../nuclear/nuclearData';
import { Nuclear2DView } from '../nuclear/Nuclear2DView';
import { Nuclear3DViewport } from '../nuclear/Nuclear3DViewport';
import { NuclearTrendCharts } from '../nuclear/NuclearTrendCharts';
import {
  deleteNuclearSession,
  evaluateNuclearSimulation,
  listSavedNuclearSessions,
  saveNuclearSession,
} from '../nuclear/simulationFramework';
import type {
  CameraPreset,
  EventLogEntry,
  LayerId,
  NuclearControlParams,
  ReactorModelId,
  ReactorOperatingState,
  SavedNuclearSession,
  ViewMode,
} from '../nuclear/types';

const DEFAULT_LAYERS: Record<LayerId, boolean> = {
  building: true,
  containment: true,
  core: true,
  control_rods: true,
  cooling: true,
  radiation_safety: true,
};

function makeLogId(): string {
  return `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function NuclearSimulatorPage() {
  const { lang } = useI18n();

  // Model & View Mode (2D / 3D / Split)
  const [modelId, setModelId] = useState<ReactorModelId>('chernobyl');
  const [viewMode, setViewMode] = useState<ViewMode>('3d');

  // Shared Scenario & Simulation Clock State
  const initialChernobylScenario = ALL_NUCLEAR_SCENARIOS[0];
  const [scenarioId, setScenarioId] = useState<string>(initialChernobylScenario.id);
  const [progress, setProgress] = useState<number>(0.18);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [params, setParams] = useState<NuclearControlParams>(initialChernobylScenario.initialParams);

  // Shared Selection, Layers & 3D Inspection Controls
  const [selectedComponentId, setSelectedComponentId] = useState<string>('rbmk_channels');
  const [visibleLayers, setVisibleLayers] = useState<Record<LayerId, boolean>>(DEFAULT_LAYERS);
  const [cutawayDepth, setCutawayDepth] = useState<number>(0.55);
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [cameraPresetReq, setCameraPresetReq] = useState<{ preset: CameraPreset; nonce: number } | null>(null);

  // Layout Collapse Toggles
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<'components' | 'scenarios' | 'controls' | 'iaea'>('scenarios');
  const [bottomTab, setBottomTab] = useState<'graphs' | 'logs' | 'compare'>('graphs');

  // Modals & Saved Sessions
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [savedSessions, setSavedSessions] = useState<SavedNuclearSession[]>(() =>
    listSavedNuclearSessions()
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const activeScenario = useMemo(
    () =>
      ALL_NUCLEAR_SCENARIOS.find((s) => s.id === scenarioId && s.modelId === modelId) ??
      getScenariosForModel(modelId)[0],
    [modelId, scenarioId]
  );

  // Unified Simulation Evaluation (shared across 2D, 3D, and Split)
  const snapshot = useMemo(
    () => evaluateNuclearSimulation(modelId, activeScenario.id, progress, params),
    [modelId, activeScenario.id, progress, params]
  );

  // Initial baseline snapshot at t = 0 for Initial vs Current/Final Comparison
  const initialSnapshot = useMemo(
    () => evaluateNuclearSimulation(modelId, activeScenario.id, 0, params),
    [modelId, activeScenario.id, params]
  );

  const modelComponents = useMemo(() => getComponentsForModel(modelId), [modelId]);
  const modelScenarios = useMemo(() => getScenariosForModel(modelId), [modelId]);
  const selectedComponent = useMemo(
    () =>
      ALL_NUCLEAR_COMPONENTS.find((c) => c.id === selectedComponentId && c.modelId === modelId) ??
      modelComponents[0],
    [selectedComponentId, modelId, modelComponents]
  );

  // Structured Event Log
  const [eventLogs, setEventLogs] = useState<EventLogEntry[]>(() => [
    {
      id: makeLogId(),
      simTimeSec: 0,
      wallTime: new Date().toLocaleTimeString('vi-VN'),
      category: 'scenario',
      state: 'NORMAL',
      titleVi: 'Khởi tạo Hệ thống Mô phỏng Hạt nhân (Sandbox)',
      detailVi: 'Sẵn sàng trên 2 mô hình Chernobyl RBMK-1000 & PWR An toàn Hiện đại.',
    },
  ]);

  const appendLog = useCallback(
    (
      category: EventLogEntry['category'],
      state: ReactorOperatingState,
      titleVi: string,
      detailVi: string,
      simTimeSec: number
    ) => {
      setEventLogs((prev) => [
        {
          id: makeLogId(),
          simTimeSec,
          wallTime: new Date().toLocaleTimeString('vi-VN'),
          category,
          state,
          titleVi,
          detailVi,
        },
        ...prev.slice(0, 79),
      ]);
    },
    []
  );

  // Track automatic transitions in Operating State & Scenario Stage
  const prevStateRef = useRef<ReactorOperatingState>(snapshot.operatingState);
  const prevStageRef = useRef<number>(snapshot.activeStageIndex);

  useEffect(() => {
    if (prevStateRef.current !== snapshot.operatingState) {
      const next = snapshot.operatingState;
      const meta = OPERATING_STATE_META[next];
      const cat: EventLogEntry['category'] =
        next === 'PROTECTION'
          ? 'protection'
          : next === 'WARNING'
            ? 'warning'
            : next === 'RECOVERY' || next === 'SHUTDOWN'
              ? 'outcome'
              : 'scenario';
      appendLog(
        cat,
        next,
        `Chuyển trạng thái: ${meta.labelVi} (${meta.termEn})`,
        snapshot.causeConsequenceStepVi,
        snapshot.simTimeSec
      );
      prevStateRef.current = next;
    }
    if (prevStageRef.current !== snapshot.activeStageIndex) {
      const stg = activeScenario.keyStages[snapshot.activeStageIndex];
      if (stg) {
        appendLog(
          'scenario',
          snapshot.operatingState,
          `Giai đoạn kịch bản: ${stg.titleVi}`,
          stg.descriptionVi,
          snapshot.simTimeSec
        );
      }
      prevStageRef.current = snapshot.activeStageIndex;
    }
  }, [
    snapshot.operatingState,
    snapshot.activeStageIndex,
    snapshot.causeConsequenceStepVi,
    snapshot.simTimeSec,
    activeScenario,
    appendLog,
  ]);

  // Playback Simulation Clock
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setProgress((prev) => {
        const next = prev + (dt * speedMultiplier) / Math.max(12, activeScenario.durationSec);
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, speedMultiplier, activeScenario.durationSec]);

  // Handlers
  const handleSwitchModel = (nextModel: ReactorModelId) => {
    if (nextModel === modelId) return;
    const nextScenario = getScenariosForModel(nextModel)[0];
    const nextComp = getComponentsForModel(nextModel)[2] ?? getComponentsForModel(nextModel)[0];
    setIsPlaying(false);
    setModelId(nextModel);
    setScenarioId(nextScenario.id);
    setParams(nextScenario.initialParams);
    setProgress(0.15);
    setSelectedComponentId(nextComp.id);
    setExplodeAmount(0);
    setCameraPresetReq((prev) => ({ preset: 'overview', nonce: (prev?.nonce ?? 0) + 1 }));
    prevStateRef.current = 'NORMAL';
    prevStageRef.current = 0;
    appendLog(
      'user',
      'NORMAL',
      `Chuyển mô hình: ${nextModel === 'chernobyl' ? 'Chernobyl RBMK-1000' : 'An toàn Hạt nhân Hiện đại (PWR)'}`,
      `Đang tải kịch bản ${nextScenario.titleVi} trên chế độ ${viewMode.toUpperCase()}.`,
      0
    );
  };

  const handleSelectScenario = (nextId: string) => {
    const sc = ALL_NUCLEAR_SCENARIOS.find((s) => s.id === nextId);
    if (!sc) return;
    setIsPlaying(false);
    setModelId(sc.modelId);
    setScenarioId(sc.id);
    setParams(sc.initialParams);
    setProgress(0);
    prevStateRef.current = 'NORMAL';
    prevStageRef.current = -1;
    appendLog(
      'scenario',
      'NORMAL',
      `Chọn kịch bản ${sc.code}: ${sc.titleVi}`,
      sc.summaryVi,
      0
    );
  };

  const handleResetScenario = () => {
    setIsPlaying(false);
    setParams(activeScenario.initialParams);
    setProgress(0);
    appendLog(
      'user',
      'NORMAL',
      `Đặt lại kịch bản ${activeScenario.code}`,
      'Khôi phục thông số ban đầu của kịch bản hiện tại.',
      0
    );
  };

  const handleStopSimulation = () => {
    setIsPlaying(false);
    setProgress(0);
    appendLog(
      'user',
      snapshot.operatingState,
      'Dừng mô phỏng (Stop)',
      'Đưa đồng hồ mô phỏng về t = 0s và giữ nguyên kịch bản đang chọn.',
      0
    );
  };

  const handleSaveSession = () => {
    const thermalMetric = snapshot.metrics[0];
    const saved = saveNuclearSession({
      name: `${modelId === 'chernobyl' ? 'RBMK' : 'PWR'} · ${activeScenario.code} (${(progress * 100).toFixed(0)}%)`,
      modelId,
      scenarioId: activeScenario.id,
      viewMode,
      progress,
      params,
      summaryThermal: thermalMetric ? `${thermalMetric.formattedValue} ${thermalMetric.unitOrScale}` : '',
      operatingState: snapshot.operatingState,
    });
    setSavedSessions(listSavedNuclearSessions());
    setStatusNotice(`Đã lưu phiên mô phỏng "${saved.name}" trong trình duyệt.`);
    appendLog(
      'user',
      snapshot.operatingState,
      'Lưu phiên mô phỏng',
      saved.name,
      snapshot.simTimeSec
    );
  };

  const handleLoadSession = (s: SavedNuclearSession) => {
    setIsPlaying(false);
    setModelId(s.modelId);
    setScenarioId(s.scenarioId);
    setViewMode(s.viewMode);
    setParams(s.params);
    setProgress(s.progress);
    setSavedModalOpen(false);
    setStatusNotice(`Đã khôi phục phiên "${s.name}".`);
  };

  const handleSelectComponent = useCallback(
    (id: string) => {
      setSelectedComponentId(id);
      const comp = ALL_NUCLEAR_COMPONENTS.find((c) => c.id === id);
      if (comp) {
        appendLog(
          'user',
          snapshot.operatingState,
          `Kiểm tra bộ phận: ${comp.nameVi}`,
          comp.termEn,
          snapshot.simTimeSec
        );
      }
    },
    [appendLog, snapshot.operatingState, snapshot.simTimeSec]
  );

  // Comparison preview between Chernobyl & Modern at current normalized parameters
  const comparePair = useMemo(() => {
    const ch = evaluateNuclearSimulation('chernobyl', 'ch_instability', Math.max(0.45, progress), params);
    const mod = evaluateNuclearSimulation('modern', 'mod_protection', Math.max(0.45, progress), params);
    return { ch, mod };
  }, [progress, params]);

  const handleExportNuclearCsv = () => {
    const headers = ['t_norm', 'sim_time_sec', 'thermal_norm', 'reactivity_norm', 'coolant_flow_norm', 'containment_stress_norm'];
    const rows = snapshot.trendHistory.map((pt) => [
      pt.t.toFixed(3),
      (pt.t * activeScenario.durationSec).toFixed(2),
      pt.thermalNorm.toFixed(4),
      pt.reactivityNorm.toFixed(4),
      pt.coolantFlowNorm.toFixed(4),
      pt.containmentStressNorm.toFixed(4),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const filename = `nuclear_${modelId}_${activeScenario.id}.csv`;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusNotice(`Đã xuất ${rows.length} điểm dữ liệu CSV ra ${filename}`);
  };

  const handleExportNuclearJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      modelId,
      scenarioId: activeScenario.id,
      scenarioTitleVi: activeScenario.titleVi,
      progress,
      params,
      provenancePolicy: PROVENANCE_LABELS,
      initialState: {
        operatingState: initialSnapshot.operatingState,
        metrics: initialSnapshot.metrics,
      },
      currentSnapshot: {
        simTimeSec: snapshot.simTimeSec,
        operatingState: snapshot.operatingState,
        metrics: snapshot.metrics,
      },
      trendHistory: snapshot.trendHistory,
      eventLogs,
    };
    const filename = `nuclear_${modelId}_${activeScenario.id}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusNotice(`Đã xuất toàn bộ phiên mô phỏng Hạt nhân JSON ra ${filename}`);
  };

  const stateMeta = OPERATING_STATE_META[snapshot.operatingState];

  return (
    <div
      className="flex min-h-[calc(100vh-4rem)] flex-col bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.03) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      {/* ================= ZONE 1: TOP COMMAND NAVIGATION ================= */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 bg-[#070E1F] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-display text-sm font-semibold tracking-tight text-cyan-50">
                Nuclear Systems 3D Simulator
              </span>
              <span className="text-slate-500">·</span>
              <span className={`font-mono text-[11px] font-semibold ${stateMeta.colorClass}`}>
                {stateMeta.glyph} {stateMeta.labelVi} ({stateMeta.termEn})
              </span>
            </div>
            {statusNotice && (
              <p className="truncate text-[11px] text-emerald-300">{statusNotice}</p>
            )}
          </div>
        </div>

        {/* Model Selector + View Switcher + Scenario Quick Select + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Model Selection */}
          <div className="inline-flex rounded-lg border border-cyan-500/30 bg-[#040814] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleSwitchModel('chernobyl')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                modelId === 'chernobyl'
                  ? 'bg-amber-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-100'
              }`}
            >
              01. Chernobyl (RBMK-1000)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchModel('modern')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                modelId === 'modern'
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-100'
              }`}
            >
              02. An toàn Hiện đại (PWR)
            </button>
          </div>

          {/* 2D / 3D / Split Switch (Preserves Simulation State) */}
          <div className="inline-flex rounded-lg border border-cyan-500/30 bg-[#040814] p-0.5 text-xs font-mono">
            {(
              [
                { id: '2d' as const, label: '2D' },
                { id: '3d' as const, label: '3D' },
                { id: 'split' as const, label: 'Split 2D+3D' },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setViewMode(m.id);
                  appendLog(
                    'user',
                    snapshot.operatingState,
                    `Chuyển chế độ hiển thị -> ${m.label}`,
                    'Giữ nguyên trạng thái, đồng hồ và bộ phận đang chọn.',
                    snapshot.simTimeSec
                  );
                }}
                className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                  viewMode === m.id
                    ? 'bg-cyan-400 text-[#040814] font-bold'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Scenario Quick Dropdown */}
          <select
            value={activeScenario.id}
            onChange={(e) => handleSelectScenario(e.target.value)}
            aria-label="Chọn kịch bản"
            className="h-8 max-w-[230px] rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-xs text-cyan-100"
          >
            {modelScenarios.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.code}: {sc.titleVi}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSaveSession}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-2.5 text-xs text-cyan-200 hover:border-cyan-400"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lưu phiên</span>
          </button>

          <button
            type="button"
            onClick={() => setSavedModalOpen(true)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 hover:border-cyan-400"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Phiên ({savedSessions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setInfoModalOpen(true)}
            title="Phương pháp khoa học & Giới hạn Sandbox"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 hover:border-cyan-400"
          >
            <Info className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden xl:inline">Giới hạn & IAEA</span>
          </button>
        </div>
      </header>

      {/* ================= EDUCATIONAL SANDBOX DISCLOSURE STRIP ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 bg-[#0A1224]/90 px-4 py-1.5 text-[11px] text-slate-300">
        <span>
          Mô phỏng giáo dục khái niệm (Educational Conceptual Sandbox · Nuclear Fission) — Không kết nối thiết bị điều khiển thật và không cung cấp quy trình thao tác nhà máy.
        </span>
        <div className="flex items-center gap-2 font-mono">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/25 bg-[#040814] px-2 py-0.5 text-cyan-200 hover:border-cyan-400"
          >
            {leftOpen ? <PanelLeftClose className="h-3 w-3" /> : <PanelLeftOpen className="h-3 w-3" />}
            <span>Trái</span>
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/25 bg-[#040814] px-2 py-0.5 text-cyan-200 hover:border-cyan-400"
          >
            {rightOpen ? <PanelRightClose className="h-3 w-3" /> : <PanelRightOpen className="h-3 w-3" />}
            <span>Phải</span>
          </button>
          <button
            type="button"
            onClick={() => setBottomOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/25 bg-[#040814] px-2 py-0.5 text-cyan-200 hover:border-cyan-400"
          >
            {bottomOpen ? <PanelBottomClose className="h-3 w-3" /> : <PanelBottomOpen className="h-3 w-3" />}
            <span>Đồ thị/Log</span>
          </button>
        </div>
      </div>

      {/* ================= ZONES 2, 3, 4: LEFT + CENTER + RIGHT ================= */}
      <div className="flex flex-1 flex-col lg:flex-row min-h-0">
        {/* ZONE 2: LEFT SIDEBAR */}
        {leftOpen && (
          <aside className="flex w-full shrink-0 flex-col border-b border-cyan-500/20 bg-[#070E1F]/90 lg:w-[300px] lg:border-b-0 lg:border-r">
            <div className="grid grid-cols-4 border-b border-cyan-500/20 p-1.5 text-[11px] font-medium">
              {(
                [
                  { id: 'scenarios' as const, label: 'Kịch bản' },
                  { id: 'components' as const, label: 'Bộ phận' },
                  { id: 'controls' as const, label: 'Tham số' },
                  { id: 'iaea' as const, label: 'IAEA' },
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id)}
                  className={`rounded-md py-1.5 transition-colors ${
                    leftTab === tab.id
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'text-slate-300 hover:text-cyan-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 max-h-[540px] lg:max-h-[calc(100vh-14rem)]">
              {leftTab === 'scenarios' && (
                <>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                    Thư viện Kịch bản ({modelId === 'chernobyl' ? 'Chernobyl' : 'Hiện đại'})
                  </div>
                  {modelScenarios.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleSelectScenario(sc.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                        activeScenario.id === sc.id
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                          : 'border-cyan-500/15 bg-[#0A1224] text-slate-300 hover:border-cyan-400/45'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-cyan-300">
                        <span>{sc.code} · {sc.categoryVi}</span>
                        <span>{sc.durationSec}s</span>
                      </div>
                      <div className="mt-1 text-xs font-semibold">{sc.titleVi}</div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-400">{sc.summaryVi}</p>
                    </button>
                  ))}
                </>
              )}

              {leftTab === 'components' && (
                <>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                    Thư viện Thành phần ({modelComponents.length})
                  </div>
                  {modelComponents.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => handleSelectComponent(comp.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                        selectedComponent.id === comp.id
                          ? 'border-amber-400 bg-amber-500/12 text-amber-50'
                          : 'border-cyan-500/15 bg-[#0A1224] text-slate-300 hover:border-cyan-400/45'
                      }`}
                    >
                      <div className="font-mono text-[10px] text-cyan-300">{comp.termEn}</div>
                      <div className="mt-0.5 text-xs font-semibold">{comp.nameVi}</div>
                      <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">{comp.roleVi}</p>
                    </button>
                  ))}
                </>
              )}

              {leftTab === 'controls' && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3 space-y-3 text-xs">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
                      <Sliders className="h-3.5 w-3.5" />
                      <span>BIẾN GIÁO DỤC CHUẨN HÓA</span>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-300">Lưu lượng làm mát chuẩn hóa</span>
                        <span className="font-mono tabular-nums text-cyan-300">
                          {(params.coolingFlowNorm * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={1.35}
                        step={0.05}
                        value={params.coolingFlowNorm}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setParams((p) => ({ ...p, coolingFlowNorm: v }));
                        }}
                        className="w-full accent-cyan-400"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-300">Mức chèn hấp thụ neutron</span>
                        <span className="font-mono tabular-nums text-emerald-300">
                          {(params.controlAbsorptionNorm * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={params.controlAbsorptionNorm}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setParams((p) => ({ ...p, controlAbsorptionNorm: v }));
                        }}
                        className="w-full accent-emerald-400"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-300">Năng lực giải nhiệt thứ cấp/RHR</span>
                        <span className="font-mono tabular-nums text-sky-300">
                          {(params.heatRemovalNorm * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.35}
                        max={1.4}
                        step={0.05}
                        value={params.heatRemovalNorm}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setParams((p) => ({ ...p, heatRemovalNorm: v }));
                        }}
                        className="w-full accent-sky-400"
                      />
                    </label>

                    {modelId === 'modern' && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-[11px] text-emerald-200">
                        Bảo vệ tự động SCRAM & ECCS luôn ở trạng thái bật sẵn sàng trong mô hình an toàn hiện đại (không cho phép vô hiệu hóa).
                      </div>
                    )}
                  </div>

                  {/* Layer Visibility Toggles */}
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
                      <Layers className="h-3.5 w-3.5" />
                      <span>LỚP HIỂN THỊ KẾT CẤU (2D & 3D)</span>
                    </div>
                    {(Object.keys(LAYER_LABELS) as LayerId[]).map((lid) => {
                      const active = visibleLayers[lid];
                      return (
                        <button
                          key={lid}
                          type="button"
                          onClick={() =>
                            setVisibleLayers((prev) => ({ ...prev, [lid]: !prev[lid] }))
                          }
                          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] ${
                            active
                              ? 'border-cyan-500/35 bg-[#040814] text-cyan-100'
                              : 'border-slate-700/50 bg-[#040814]/50 text-slate-500'
                          }`}
                        >
                          <span className="truncate">{LAYER_LABELS[lid].vi}</span>
                          {active ? (
                            <Eye className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {leftTab === 'iaea' && (
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3 space-y-1.5">
                    <div className="font-mono text-[10px] text-cyan-300">VẬT LÝ CƠ BẢN</div>
                    <div className="font-semibold text-cyan-50">{FISSION_VS_FUSION_PRIMER.titleVi}</div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{FISSION_VS_FUSION_PRIMER.fissionVi}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{FISSION_VS_FUSION_PRIMER.fusionVi}</p>
                  </div>
                  {IAEA_RESOURCE_CARDS.map((card) => (
                    <div key={card.id} className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3 space-y-1">
                      <div className="font-mono text-[10px] text-amber-300">{card.code}</div>
                      <div className="font-semibold text-cyan-50">{card.titleVi}</div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{card.summaryVi}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* ZONE 3: CENTRAL SYNCHRONIZED 2D / 3D / SPLIT STAGE */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#040814]">
          {/* Stage Sub-Toolbar: Cutaway, Explode & Camera Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/95 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
                <span>Mặt cắt (Cutaway):</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cutawayDepth}
                  onChange={(e) => setCutawayDepth(Number(e.target.value))}
                  className="w-24 accent-cyan-400"
                />
                <span className="w-8 tabular-nums text-cyan-300">{(cutawayDepth * 100).toFixed(0)}%</span>
              </label>

              {(viewMode === '3d' || viewMode === 'split') && (
                <label className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
                  <span>Bung lớp (Explode):</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodeAmount}
                    onChange={(e) => setExplodeAmount(Number(e.target.value))}
                    className="w-24 accent-amber-400"
                  />
                  <span className="w-8 tabular-nums text-amber-300">{(explodeAmount * 100).toFixed(0)}%</span>
                </label>
              )}
            </div>

            {(viewMode === '3d' || viewMode === 'split') && (
              <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                <Compass className="mr-1 h-3.5 w-3.5 text-cyan-400" />
                {(
                  [
                    { id: 'overview' as const, label: 'Tổng quan' },
                    { id: 'core' as const, label: 'Vùng hoạt' },
                    { id: 'cooling' as const, label: 'Làm mát' },
                    { id: 'cutaway' as const, label: 'Mặt cắt' },
                    { id: 'top' as const, label: 'Trên xuống' },
                  ]
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() =>
                      setCameraPresetReq((prev) => ({ preset: cam.id, nonce: (prev?.nonce ?? 0) + 1 }))
                    }
                    className="rounded border border-cyan-500/25 bg-[#040814] px-2 py-1 text-slate-300 hover:border-cyan-400 hover:text-cyan-100"
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Synchronized Viewport Container */}
          <div
            className={`flex-1 min-h-[430px] ${
              viewMode === 'split'
                ? 'grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-cyan-500/25'
                : 'flex flex-col'
            }`}
          >
            {(viewMode === '2d' || viewMode === 'split') && (
              <div className="min-h-[380px] flex-1 overflow-hidden">
                <Nuclear2DView
                  snapshot={snapshot}
                  selectedComponentId={selectedComponent.id}
                  onSelectComponent={handleSelectComponent}
                  visibleLayers={visibleLayers}
                  cutawayDepth={cutawayDepth}
                  lang={lang}
                />
              </div>
            )}

            {(viewMode === '3d' || viewMode === 'split') && (
              <div className="min-h-[380px] flex-1 overflow-hidden">
                <Nuclear3DViewport
                  snapshot={snapshot}
                  selectedComponentId={selectedComponent.id}
                  onSelectComponent={handleSelectComponent}
                  visibleLayers={visibleLayers}
                  cutawayDepth={cutawayDepth}
                  explodeAmount={explodeAmount}
                  cameraPresetReq={cameraPresetReq}
                  isPlaying={isPlaying}
                />
              </div>
            )}
          </div>
        </main>

        {/* ZONE 4: RIGHT SIDEBAR (INSPECTOR & TELEMETRY PROVENANCE) */}
        {rightOpen && (
          <aside className="flex w-full shrink-0 flex-col border-t border-cyan-500/20 bg-[#070E1F]/90 lg:w-[340px] lg:border-t-0 lg:border-l">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 max-h-[560px] lg:max-h-[calc(100vh-14rem)]">
              {/* Selected Component Card */}
              <div className="rounded-xl border border-amber-400/35 bg-[#0A1224] p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] text-amber-300">
                  <span>BỘ PHẬN ĐANG CHỌN</span>
                  <span>{PROVENANCE_LABELS[selectedComponent.provenance].vi}</span>
                </div>
                <h2 className="font-display text-base font-semibold text-cyan-50">
                  {selectedComponent.nameVi}
                </h2>
                <div className="font-mono text-[11px] text-cyan-300">{selectedComponent.termEn}</div>
                <p className="text-slate-200 leading-relaxed">{selectedComponent.roleVi}</p>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  <strong>Vật lý:</strong> {selectedComponent.physicsNoteVi}
                </p>
                <p className="text-[11px] text-amber-200/90 leading-relaxed">
                  <strong>An toàn / IAEA:</strong> {selectedComponent.safetyNoteVi}
                </p>
              </div>

              {/* Scenario Objective & IAEA Lesson */}
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
                  {modelId === 'chernobyl' ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                  <span>{activeScenario.code}: {activeScenario.termEn}</span>
                </div>
                <p className="text-slate-200 leading-relaxed">{activeScenario.learningObjectiveVi}</p>
                <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px] text-cyan-100/90">
                  <strong>Bài học IAEA:</strong> {activeScenario.iaeaLessonVi}
                </div>
              </div>

              {/* Live Monitoring Dashboard with Full Data Provenance & Limitations */}
              <div className="space-y-2">
                <div className="font-mono text-[11px] font-semibold text-cyan-300">
                  GIÁM SÁT ĐỊNH LƯỢNG & NGUỒN GỐC DỮ LIỆU
                </div>
                {snapshot.metrics.map((m) => {
                  const tone =
                    m.status === 'alert'
                      ? 'border-rose-400/50 text-rose-300'
                      : m.status === 'caution'
                        ? 'border-amber-400/45 text-amber-300'
                        : 'border-cyan-500/20 text-cyan-300';
                  const prov = PROVENANCE_LABELS[m.provenance];
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border bg-[#0A1224] p-3 text-xs space-y-1 ${tone}`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-cyan-50">{m.labelVi}</span>
                        <span className="font-mono text-base font-bold tabular-nums">
                          {m.formattedValue}{' '}
                          <span className="text-[10px] font-normal text-slate-400">{m.unitOrScale}</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                        <span>{m.termEn}</span>
                        <span className="text-cyan-300/90">{prov.vi}</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-snug">{m.explanationVi}</p>
                      <p className="text-[10.5px] text-slate-400 leading-snug">
                        Giới hạn: {m.limitationVi}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* ================= ZONE 5: BOTTOM TRANSPORT, GRAPHS & EVENT LOG ================= */}
      <footer className="border-t border-cyan-500/25 bg-[#070E1F] px-4 py-2.5 text-xs">
        {/* Playback Transport & Timeline Scrubber */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 font-semibold text-[#040814] hover:bg-cyan-300"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Tạm dừng' : progress > 0 && progress < 1 ? 'Tiếp tục' : 'Chạy'}</span>
            </button>
            <button
              type="button"
              onClick={handleStopSimulation}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-2.5 text-slate-200 hover:border-cyan-400"
            >
              <Square className="h-3 w-3" />
              <span>Dừng</span>
            </button>
            <button
              type="button"
              onClick={handleResetScenario}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-2.5 text-slate-200 hover:border-cyan-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại</span>
            </button>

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

          <div className="flex min-w-[220px] flex-1 max-w-xl items-center gap-2.5 font-mono text-[11px]">
            <span className="shrink-0 text-slate-400">Timeline:</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={progress}
              onChange={(e) => {
                setIsPlaying(false);
                setProgress(Number(e.target.value));
              }}
              className="w-full accent-cyan-400"
            />
            <span className="w-24 text-right tabular-nums text-cyan-300">
              {snapshot.simTimeSec.toFixed(1)}s / {activeScenario.durationSec}s
            </span>
          </div>

          <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5 font-mono text-[11px]">
            {(
              [
                { id: 'graphs' as const, label: 'Đồ thị' },
                { id: 'logs' as const, label: `Nhật ký (${eventLogs.length})` },
                { id: 'compare' as const, label: 'Đối chiếu RBMK vs PWR' },
              ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setBottomTab(t.id);
                  setBottomOpen(true);
                }}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  bottomTab === t.id
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Collapsible Bottom Analytics Tray */}
        {bottomOpen && (
          <div className="mt-2.5">
            {bottomTab === 'graphs' && (
              <NuclearTrendCharts
                history={snapshot.trendHistory}
                durationSec={activeScenario.durationSec}
                modelId={modelId}
                progressMarker={progress}
              />
            )}

            {bottomTab === 'logs' && (
              <div className="max-h-36 overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#040814] p-2.5 font-mono text-[11px] space-y-1.5">
                {eventLogs.map((ev) => {
                  const meta = OPERATING_STATE_META[ev.state];
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 border-b border-cyan-500/10 pb-1 last:border-b-0"
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="text-slate-500 tabular-nums">[{ev.simTimeSec.toFixed(1)}s]</span>
                        <span className={meta.colorClass}>{meta.glyph}</span>
                        <span className="font-semibold text-cyan-100">{ev.titleVi}</span>
                        <span className="text-slate-400">— {ev.detailVi}</span>
                      </div>
                      <span className="text-[10px] text-slate-500">{ev.wallTime}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {bottomTab === 'compare' && (
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#040814] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-cyan-300">
                    ĐỐI CHIẾU ĐẦU–CUỐI (t = 0s ↔ {snapshot.simTimeSec.toFixed(1)}s) & MÔ HÌNH RBMK vs PWR
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={handleExportNuclearCsv}
                      className="inline-flex items-center gap-1 rounded border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Xuất CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportNuclearJson}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-emerald-200 hover:bg-emerald-400 hover:text-[#040814]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Xuất JSON</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-cyan-500/15 bg-[#0A1224]">
                  <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-cyan-500/20 text-slate-400">
                        <th className="px-2.5 py-1.5 text-left">Thông số</th>
                        <th className="px-2.5 py-1.5 text-right">Ban đầu (t=0s)</th>
                        <th className="px-2.5 py-1.5 text-right">Hiện tại ({snapshot.simTimeSec.toFixed(1)}s)</th>
                        <th className="px-2.5 py-1.5 text-right">Nguồn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cyan-500/10">
                      {snapshot.metrics.map((m, i) => {
                        const m0 = initialSnapshot.metrics[i];
                        return (
                          <tr key={m.id}>
                            <td className="px-2.5 py-1.5 font-sans text-cyan-100">{m.labelVi}</td>
                            <td className="px-2.5 py-1.5 text-right text-slate-300">
                              {m0 ? `${m0.formattedValue} ${m0.unitOrScale}` : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-semibold text-emerald-300">
                              {m.formattedValue} {m.unitOrScale}
                            </td>
                            <td className="px-2.5 py-1.5 text-right text-[10px] text-cyan-400 uppercase">
                              {m.provenance}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-amber-400/35 bg-[#0A1224] p-3 space-y-1">
                    <div className="font-mono text-[11px] font-semibold text-amber-300">
                      CHERNOBYL RBMK-1986 (PHẢN HỒI RỖNG DƯƠNG)
                    </div>
                    <p className="text-slate-300">
                      Nhiệt chuẩn hóa: <strong>{comparePair.ch.metrics[0]?.formattedValue}%</strong> · Độ phản ứng:{' '}
                      <strong>{comparePair.ch.metrics[1]?.formattedValue}</strong> · Trạng thái:{' '}
                      <strong>{comparePair.ch.operatingState}</strong>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Thiếu vòm ngăn chặn áp suất toàn phần; sinh hơi làm tăng độ phản ứng nếu không kiểm soát chặt.
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-400/35 bg-[#0A1224] p-3 space-y-1">
                    <div className="font-mono text-[11px] font-semibold text-emerald-300">
                      LÒ PWR HIỆN ĐẠI (IAEA INSAG-10 DEFENCE IN DEPTH)
                    </div>
                    <p className="text-slate-300">
                      Nhiệt chuẩn hóa: <strong>{comparePair.mod.metrics[0]?.formattedValue}%</strong> · Mức chèn SCRAM:{' '}
                      <strong>{comparePair.mod.metrics[3]?.formattedValue}%</strong> · Trạng thái:{' '}
                      <strong>{comparePair.mod.operatingState}</strong>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Phản hồi nhiệt âm tự ổn định, tách biệt sơ cấp–thứ cấp, SCRAM trọng lực và vòm bê tông kín khí.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </footer>

      {/* ================= INFO & SCIENTIFIC VALIDATION MODAL ================= */}
      {infoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-cyan-500/35 bg-[#0A1224] p-6 text-xs text-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-cyan-300" />
                <h2 className="font-display text-lg font-semibold text-cyan-50">
                  Cơ sở Khoa học, IAEA & Giới hạn Sandbox
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="rounded-lg border border-cyan-500/25 p-1.5 text-slate-300 hover:text-cyan-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-cyan-300">{FISSION_VS_FUSION_PRIMER.titleVi}</h3>
              <p>{FISSION_VS_FUSION_PRIMER.fissionVi}</p>
              <p className="text-slate-300">{FISSION_VS_FUSION_PRIMER.fusionVi}</p>
              <ul className="space-y-1 text-slate-300">
                {FISSION_VS_FUSION_PRIMER.keyDifferences.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {IAEA_RESOURCE_CARDS.map((card) => (
                <div key={card.id} className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3 space-y-1">
                  <div className="font-mono text-[10px] text-amber-300">{card.code}</div>
                  <div className="font-semibold text-cyan-50">{card.titleVi}</div>
                  <p className="text-[11px] text-slate-400">{card.summaryVi}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= SAVED SESSIONS MODAL ================= */}
      {savedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-cyan-500/35 bg-[#0A1224] p-5 text-xs text-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2.5">
              <h2 className="font-display text-base font-semibold text-cyan-50">
                Phiên mô phỏng đã lưu ({savedSessions.length})
              </h2>
              <button
                type="button"
                onClick={() => setSavedModalOpen(false)}
                className="rounded-lg border border-cyan-500/25 p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {savedSessions.length === 0 ? (
              <p className="py-6 text-center text-slate-400">
                Chưa có phiên nào được lưu. Nhấn "Lưu phiên" trên thanh công cụ để lưu trạng thái hiện tại.
              </p>
            ) : (
              <div className="space-y-2">
                {savedSessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-[#040814] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSession(s)}
                      className="flex-1 text-left"
                    >
                      <div className="font-semibold text-cyan-200">{s.name}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {s.viewMode.toUpperCase()} · {s.operatingState} · {s.summaryThermal}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavedSessions(deleteNuclearSession(s.id))}
                      className="rounded p-1.5 text-slate-400 hover:text-rose-300"
                      aria-label="Xóa phiên"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
