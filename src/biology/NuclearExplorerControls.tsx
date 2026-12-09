import {
  Activity,
  ChevronRight,
  Dna,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
import {
  CHROMATIN_7_LEVELS,
  HISTONE_TAIL_MOD_SPECS,
  NUCLEAR_FOCUS_SCENES,
  U1_NUCLEAR_ACTIVITIES,
  computeNuclearActivityTelemetry,
} from './nuclearCatalog';
import type {
  CellularActivityId,
  CellularActivityParams,
  ChromatinDrillLevel,
  EukaryoticCellKind,
  HistoneModificationKey,
  NuclearActivityKind,
  NuclearFocusSceneId,
  NuclearVisualizationMode,
} from './types';

interface MultiscaleBreadcrumbBarProps {
  cellKind: EukaryoticCellKind;
  focusScene: NuclearFocusSceneId;
  selectedStructureId: string;
  chromatinLevel: ChromatinDrillLevel;
  visualMode: NuclearVisualizationMode;
  onExitToWholeCell: () => void;
  onSelectFocusScene: (scene: NuclearFocusSceneId) => void;
  onSelectChromatinLevel: (level: ChromatinDrillLevel) => void;
  onChangeVisualMode: (mode: NuclearVisualizationMode) => void;
}

export function NuclearBreadcrumbAndModeBar({
  cellKind,
  focusScene,
  selectedStructureId,
  chromatinLevel,
  visualMode,
  onExitToWholeCell,
  onSelectFocusScene,
  onSelectChromatinLevel,
  onChangeVisualMode,
}: MultiscaleBreadcrumbBarProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const focusItem = NUCLEAR_FOCUS_SCENES.find((s) => s.id === focusScene) ?? NUCLEAR_FOCUS_SCENES[0];
  const activeNode = EUKARYOTIC_STRUCTURE_REGISTRY[selectedStructureId];
  const chromSpec = CHROMATIN_7_LEVELS.find((c) => c.level === chromatinLevel);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-500/25 bg-[#0A1224] px-3.5 py-2 text-xs">
      {/* Unified Multiscale Breadcrumb Trail */}
      <nav aria-label="Multiscale Nuclear Navigation" className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onExitToWholeCell}
          className="rounded px-2 py-1 font-mono text-[11px] text-slate-300 hover:bg-emerald-500/15 hover:text-emerald-200"
        >
          {cellKind === 'animal'
            ? isEn
              ? 'Whole Cell (Animal)'
              : 'Tế bào Động vật'
            : isEn
              ? 'Whole Cell (Plant)'
              : 'Tế bào Thực vật'}
        </button>

        <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />

        <button
          type="button"
          onClick={() => onSelectFocusScene('overview')}
          className={`rounded px-2 py-1 font-mono text-[11px] ${
            focusScene === 'overview'
              ? 'bg-emerald-500/20 text-emerald-200 font-semibold'
              : 'text-slate-300 hover:bg-emerald-500/15'
          }`}
        >
          {isEn ? 'Nucleus' : 'Nhân tế bào'}
        </button>

        {focusScene !== 'overview' && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <button
              type="button"
              onClick={() => onSelectFocusScene(focusScene)}
              className="rounded bg-cyan-500/15 px-2 py-1 font-mono text-[11px] font-semibold text-cyan-200"
            >
              {isEn ? focusItem.labelEn : focusItem.labelVi}
            </button>
          </>
        )}

        {focusScene === 'chromatin_nucleosome' && chromSpec && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <button
              type="button"
              onClick={() => onSelectChromatinLevel(chromSpec.level)}
              className="rounded bg-amber-500/15 px-2 py-1 font-mono text-[11px] text-amber-200"
            >
              {isEn ? chromSpec.shortLabelEn : chromSpec.shortLabelVi}
            </button>
          </>
        )}

        {activeNode && activeNode.level >= 4 && focusScene !== 'chromatin_nucleosome' && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span className="rounded border border-slate-700 bg-[#040814] px-2 py-0.5 font-mono text-[10.5px] text-slate-200">
              {isEn ? activeNode.nameEn.split('(')[0].trim() : activeNode.nameVi.split('(')[0].trim()}
            </span>
          </>
        )}
      </nav>

      {/* 3 Scientific Visualization Modes Switcher */}
      <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#040814] p-0.5">
        {(
          [
            ['structural', isEn ? 'Structural Model' : 'Cấu trúc 3D'],
            ['explanatory', isEn ? 'Explanatory Model' : 'Giải thích'],
            ['dynamic', isEn ? 'Dynamic Model' : 'Mô phỏng Động'],
          ] as const
        ).map(([mId, lbl]) => {
          const active = visualMode === mId;
          return (
            <button
              key={mId}
              type="button"
              onClick={() => onChangeVisualMode(mId)}
              className={`rounded-md px-2.5 py-1 font-mono text-[10.5px] transition-colors ${
                active
                  ? mId === 'dynamic'
                    ? 'bg-amber-400 text-[#040814] font-semibold'
                    : mId === 'explanatory'
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'bg-emerald-500 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-emerald-200'
              }`}
            >
              {lbl}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface NuclearSubSceneConsoleProps {
  cellKind: EukaryoticCellKind;
  focusScene: NuclearFocusSceneId;
  chromatinLevel: ChromatinDrillLevel;
  activeHistoneMods: HistoneModificationKey[];
  activeNuclearActivity: NuclearActivityKind;
  isPlaying: boolean;
  progress: number;
  speed: number;
  params: CellularActivityParams;
  onSelectFocusScene: (scene: NuclearFocusSceneId) => void;
  onSelectChromatinLevel: (level: ChromatinDrillLevel) => void;
  onToggleHistoneMod: (key: HistoneModificationKey) => void;
  onSelectNuclearActivity: (kind: NuclearActivityKind) => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onResetProgress: () => void;
  onChangeProgress: (p: number) => void;
  onChangeSpeed: (s: number) => void;
  onChangeParams: (next: CellularActivityParams) => void;
  onOpenInActivityTab: (pid: CellularActivityId) => void;
  onOpenGenomeExplorer: () => void;
}

export function NuclearSubSceneConsole({
  cellKind,
  focusScene,
  chromatinLevel,
  activeHistoneMods,
  activeNuclearActivity,
  isPlaying,
  progress,
  speed,
  params,
  onSelectFocusScene,
  onSelectChromatinLevel,
  onToggleHistoneMod,
  onSelectNuclearActivity,
  onTogglePlay,
  onStepForward,
  onResetProgress,
  onChangeProgress,
  onChangeSpeed,
  onChangeParams,
  onOpenInActivityTab,
  onOpenGenomeExplorer,
}: NuclearSubSceneConsoleProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const chromSpec = CHROMATIN_7_LEVELS.find((c) => c.level === chromatinLevel) ?? CHROMATIN_7_LEVELS[3];
  const simTelemetry = computeNuclearActivityTelemetry(
    activeNuclearActivity,
    progress,
    params,
    cellKind
  );
  const simDef = U1_NUCLEAR_ACTIVITIES[activeNuclearActivity];

  return (
    <div className="space-y-3">
      {/* Subcellular Focus Scene Selector Strip */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            {isEn ? 'U1 Nuclear Sub-Scenes & Molecular Complexes' : 'Phân khu Siêu cấu trúc Nhân (U1)'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {cellKind === 'animal'
              ? isEn
                ? 'Animal Profile · Lamin A/C/B1/B2'
                : 'Động vật · Lamin A/C/B1/B2'
              : isEn
                ? 'Plant Profile · NMCP/CRWN (No Animal Lamin)'
                : 'Thực vật · NMCP/CRWN (Lọc bỏ Lamin động vật)'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {NUCLEAR_FOCUS_SCENES.map((sc) => {
            const active = focusScene === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectFocusScene(sc.id)}
                className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {isEn ? sc.labelEn : sc.labelVi}
              </button>
            );
          })}
        </div>
      </div>

      {/* 7-Level Chromatin / Nucleosome / Histone / DNA Drilldown Console */}
      {focusScene === 'chromatin_nucleosome' && (
        <div className="rounded-xl border border-cyan-500/30 bg-[#0A1224] p-3.5 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                7-Level Chromatin & Nucleosome Drilldown
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-50">
                {isEn ? chromSpec.titleEn : chromSpec.titleVi}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGenomeExplorer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1.5 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/25"
            >
              <Dna className="h-3.5 w-3.5" />
              <span>{isEn ? 'Open DNA in Genome Explorer' : 'Mở DNA tại Genome Explorer'}</span>
            </button>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
            {CHROMATIN_7_LEVELS.map((step) => {
              const active = chromatinLevel === step.level;
              return (
                <button
                  key={step.level}
                  type="button"
                  onClick={() => onSelectChromatinLevel(step.level)}
                  className={`rounded-lg border px-2 py-2 text-left transition-colors ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-50'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  <div className="truncate font-mono text-[10px] font-semibold">
                    {isEn ? step.shortLabelEn : step.shortLabelVi}
                  </div>
                  <div className="truncate font-mono text-[9px] text-slate-400">{step.scaleLabel}</div>
                </button>
              );
            })}
          </div>

          <p className="text-[11.5px] leading-relaxed text-slate-300">
            {isEn ? chromSpec.summaryEn : chromSpec.summaryVi}
          </p>

          {/* Histone Tail Epigenetic Modifications (Level 3-7 context) */}
          <div className="border-t border-slate-800 pt-2.5 space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
              {isEn
                ? 'Histone Tail Modifications (Toggle to Inspect Context-Dependent Epigenetic Effects)'
                : 'Biến đổi Đuôi Histone (Chọn để xem tác động Biểu sinh phụ thuộc vị trí)'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HISTONE_TAIL_MOD_SPECS.map((mod) => {
                const selected = activeHistoneMods.includes(mod.key);
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => onToggleHistoneMod(mod.key)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[10.5px] transition-colors ${
                      selected
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    [{mod.shortCode}] {isEn ? mod.labelEn.split('(')[0].trim() : mod.labelVi.split('(')[0].trim()}
                  </button>
                );
              })}
            </div>
            {activeHistoneMods.length > 0 && (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {HISTONE_TAIL_MOD_SPECS.filter((m) => activeHistoneMods.includes(m.key)).map((m) => (
                  <div
                    key={m.key}
                    className="rounded-lg border border-slate-800 bg-[#040814] p-2 text-[11px]"
                  >
                    <div className="font-mono text-[10px] font-semibold" style={{ color: m.color }}>
                      {isEn ? m.labelEn : m.labelVi}
                    </div>
                    <div className="mt-0.5 text-slate-200">{isEn ? m.effectEn : m.effectVi}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {isEn ? m.contextNoteEn : m.contextNoteVi}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dual-Integrated U1 Nuclear Activity Simulation Engine */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            <Activity className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'U1 Nuclear Activity Simulations (Synced with Cellular Activities Tab)'
                : 'Mô phỏng Hoạt động Nhân (Đồng bộ với Tab Hoạt động Tế bào)'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenInActivityTab(activeNuclearActivity)}
            className="font-mono text-[10.5px] text-cyan-300 hover:underline"
          >
            {isEn ? 'Open Fullscreen in Cellular Activities →' : 'Mở trong Tab Hoạt động Tế bào →'}
          </button>
        </div>

        {/* 3 U1 Nuclear Activity Selector */}
        <div className="grid gap-1.5 sm:grid-cols-3">
          {(
            [
              ['nuclear_transport', isEn ? '1. NPC & Ran-GTP Transport' : '1. Vận chuyển qua NPC & Ran'],
              ['chromatin_remodeling', isEn ? '2. Chromatin Remodeling' : '2. Tái cấu trúc Nhiễm sắc'],
              ['ribosome_biogenesis', isEn ? '3. 5-Stage Ribosome Biogenesis' : '3. Sinh tổng hợp Ribosome'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectNuclearActivity(id)}
              className={`rounded-lg border px-2.5 py-2 text-left font-medium transition-colors ${
                activeNuclearActivity === id
                  ? 'border-amber-400 bg-amber-500/18 text-amber-100'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-amber-500/40'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Transport / Playback Bar + Parameters */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 font-semibold text-[#040814] hover:bg-emerald-400"
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{isPlaying ? (isEn ? 'Pause' : 'Dừng') : isEn ? 'Run' : 'Chạy'}</span>
            </button>
            <button
              type="button"
              onClick={onStepForward}
              aria-label="Step forward"
              className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 text-slate-200 hover:border-emerald-400"
            >
              <SkipForward className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onResetProgress}
              aria-label="Reset simulation"
              className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 text-slate-200 hover:border-emerald-400"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          <div className="flex flex-1 min-w-[130px] items-center gap-2">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={progress}
              onChange={(e) => onChangeProgress(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
            <span className="font-mono text-[10.5px] tabular-nums text-amber-300 w-9 text-right">
              {Math.round(progress * 100)}%
            </span>
          </div>

          <select
            aria-label="Nuclear simulation speed"
            value={speed}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[10.5px] text-slate-200"
          >
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1.0x</option>
            <option value={2}>2.0x</option>
          </select>
        </div>

        {/* Specific Parameters per Nuclear Activity */}
        {activeNuclearActivity === 'nuclear_transport' && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <div className="font-mono text-[9.5px] uppercase text-slate-400 mb-1">
                {isEn ? 'Mechanism' : 'Cơ chế'}
              </div>
              <select
                value={params.npcDirection}
                onChange={(e) =>
                  onChangeParams({
                    ...params,
                    npcDirection: e.target.value as CellularActivityParams['npcDirection'],
                  })
                }
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[10.5px] text-cyan-200"
              >
                <option value="import">{isEn ? 'Import (NLS + Importin)' : 'Nhập nhân (Importin)'}</option>
                <option value="export">{isEn ? 'Export (NES + Exportin)' : 'Xuất nhân (Exportin)'}</option>
                <option value="passive_small">{isEn ? 'Passive Check (<40 kDa)' : 'Thụ động (<40 kDa)'}</option>
              </select>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <div className="flex justify-between font-mono text-[9.5px] text-slate-300">
                <span>{isEn ? 'Cargo Mass' : 'Kích thước'}</span>
                <span className="text-amber-300 tabular-nums">{params.cargoSizeKDa} kDa</span>
              </div>
              <input
                type="range"
                min={10}
                max={120}
                step={5}
                value={params.cargoSizeKDa}
                onChange={(e) =>
                  onChangeParams({ ...params, cargoSizeKDa: Number(e.target.value) })
                }
                className="mt-2 w-full accent-cyan-400"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onChangeParams({ ...params, ranGradientActive: !params.ranGradientActive })
              }
              className={`rounded-lg border px-2.5 py-2 font-mono text-[10.5px] font-semibold ${
                params.ranGradientActive
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400 bg-rose-500/20 text-rose-200'
              }`}
            >
              {params.ranGradientActive
                ? isEn
                  ? '● Ran-GTP Gradient ON'
                  : '● Có Gradient Ran-GTP'
                : isEn
                  ? '○ Ran-GTP Collapsed'
                  : '○ Mất Gradient Ran-GTP'}
            </button>
          </div>
        )}

        {activeNuclearActivity === 'chromatin_remodeling' && (
          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                onChangeParams({
                  ...params,
                  chromatinState:
                    params.chromatinState === 'euchromatin' ? 'heterochromatin' : 'euchromatin',
                })
              }
              className={`rounded-lg border px-2.5 py-2 font-mono text-[10.5px] font-semibold ${
                params.chromatinState === 'euchromatin'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-amber-400 bg-amber-500/20 text-amber-100'
              }`}
            >
              {params.chromatinState === 'euchromatin'
                ? isEn
                  ? 'State: Open Euchromatin'
                  : 'Trạng thái: Nguyên nhiễm sắc (Mở)'
                : isEn
                  ? 'State: Condensed Heterochromatin'
                  : 'Trạng thái: Dị nhiễm sắc (Nén)'}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeParams({ ...params, histoneAcetylated: !params.histoneAcetylated })
              }
              className={`rounded-lg border px-2.5 py-2 font-mono text-[10.5px] ${
                params.histoneAcetylated
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-[#040814] text-slate-300'
              }`}
            >
              {params.histoneAcetylated ? '● HAT Acetylated' : '○ Deacetylated (HDAC)'}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeParams({ ...params, histoneH1Bound: !params.histoneH1Bound })
              }
              className={`rounded-lg border px-2.5 py-2 font-mono text-[10.5px] ${
                params.histoneH1Bound
                  ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                  : 'border-slate-700 bg-[#040814] text-slate-300'
              }`}
            >
              {params.histoneH1Bound ? '● Histone H1 Bound' : '○ Histone H1 Evicted'}
            </button>
          </div>
        )}

        {/* Stage & Telemetry Summary */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-cyan-300">
              {isEn ? simTelemetry.compartmentEn : simTelemetry.compartmentVi}
            </span>
            <span className="font-semibold text-slate-100">
              {isEn ? simTelemetry.stageTitleEn : simTelemetry.stageTitleVi}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">
            {isEn ? simTelemetry.descriptionEn : simTelemetry.descriptionVi}
          </p>
          {simTelemetry.constraintWarningEn && (
            <div className="rounded border border-rose-500/40 bg-rose-500/12 px-2.5 py-1.5 text-[11px] text-rose-200">
              {isEn ? simTelemetry.constraintWarningEn : simTelemetry.constraintWarningVi}
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            {simTelemetry.metrics.map((m) => (
              <div key={m.labelEn} className="rounded border border-slate-800/80 bg-[#0A1224] px-2 py-1.5">
                <div className="font-mono text-[9.5px] uppercase text-slate-400">
                  {isEn ? m.labelEn : m.labelVi}
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-200">
                  {m.value}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 pt-0.5">
            <Sliders className="h-3 w-3 shrink-0" />
            <span>{isEn ? simDef.scientificRefEn : simDef.scientificRefVi}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
