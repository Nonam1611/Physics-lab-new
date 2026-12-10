import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  ALL_ACTIVITY_IDS,
  CELLULAR_ACTIVITY_CATALOG,
  computeCellularActivityTelemetry,
} from './cellularActivityCatalog';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
import {
  NPC_TRANSPORT_4_MODULES,
  REMODELING_ACTION_SPECS,
  type P5PathwayStepSpec,
} from './nuclearCatalog';
import { NuclearIntegratedFlowPanel } from './NuclearExplorerControls';
import {
  P6ReplicationRepairControls,
  P7TranscriptionSplicingControls,
  P8CellCycleTimelineControls,
} from './NuclearAdvancedInteractivePanels';
import type {
  CellSignalingMode,
  CellularActivityId,
  CellularActivityParams,
  ChromatinStateMode,
  CytoskeletonMotorMode,
  DigestionMode,
  EukaryoticCellKind,
  MembraneTransportMode,
  OsmoticTonicity,
  P5PathwayFlowId,
  P5TrackableCargoId,
  ProteinPathwayMode,
} from './types';

interface CellularActivityPanelProps {
  processId: CellularActivityId;
  progress: number;
  params: CellularActivityParams;
  activeCellKind: EukaryoticCellKind;
  p5TrackCargo?: P5TrackableCargoId;
  p5ActiveFlow?: P5PathwayFlowId;
  onChangeP5TrackCargo?: (cargo: P5TrackableCargoId) => void;
  onChangeP5ActiveFlow?: (flow: P5PathwayFlowId) => void;
  onSelectFlowStep?: (step: P5PathwayStepSpec) => void;
  onSelectProcess: (id: CellularActivityId) => void;
  onChangeParams: (next: CellularActivityParams) => void;
  onChangeProgress?: (next: number) => void;
  onOpenGenomeExplorer?: (locusSymbol?: string) => void;
  onSwitchToPlantLeaf: () => void;
  onSwitchToAnimalCell: () => void;
  onInspectOrganelle: (structureId: string) => void;
}

export function CellularActivityPanel({
  processId,
  progress,
  params,
  activeCellKind,
  p5TrackCargo = 'none',
  p5ActiveFlow = 'all',
  onChangeP5TrackCargo,
  onChangeP5ActiveFlow,
  onSelectFlowStep,
  onSelectProcess,
  onChangeParams,
  onChangeProgress,
  onOpenGenomeExplorer,
  onSwitchToPlantLeaf,
  onSwitchToAnimalCell,
  onInspectOrganelle,
}: CellularActivityPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const def = CELLULAR_ACTIVITY_CATALOG[processId];
  const telemetry = computeCellularActivityTelemetry(processId, progress, params);
  const needsPlantSwitch =
    processId === 'photosynthesis' && activeCellKind !== 'plant';
  const needsAnimalHint =
    processId === 'intracellular_digestion' &&
    activeCellKind === 'plant' &&
    params.digestionMode !== 'peroxisome_detox';

  return (
    <div className="space-y-4">
      {/* All 7 Core & Expanded Cellular Activities Switcher */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            Level 4 · Interactive Cellular Activities ({ALL_ACTIVITY_IDS.length} Modules)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSwitchToAnimalCell}
              className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                activeCellKind === 'animal'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-800 bg-[#040814] text-slate-400'
              }`}
            >
              {isEn ? 'Animal' : 'Động vật'}
            </button>
            <button
              type="button"
              onClick={onSwitchToPlantLeaf}
              className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                activeCellKind === 'plant'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-800 bg-[#040814] text-slate-400'
              }`}
            >
              {isEn ? 'Plant' : 'Thực vật'}
            </button>
          </div>
        </div>

        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_ACTIVITY_IDS.map((id) => {
            const item = CELLULAR_ACTIVITY_CATALOG[id];
            const active = id === processId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectProcess(id)}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50 font-semibold'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {isEn
                  ? item.titleEn.split('(')[0].trim()
                  : item.titleVi.split('(')[0].trim()}
              </button>
            );
          })}
        </div>

        <p className="text-[11.5px] leading-relaxed text-slate-300">
          {isEn ? def.subtitleEn : def.subtitleVi}
        </p>

        {needsPlantSwitch && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {isEn
                  ? 'Photosynthesis requires chloroplasts (exclusive to photosynthetic plant cells).'
                  : 'Quang hợp chỉ diễn ra ở Tế bào Thực vật có Lục lạp (động vật không có).'}
              </span>
            </div>
            <button
              type="button"
              onClick={onSwitchToPlantLeaf}
              className="rounded bg-amber-400 px-2.5 py-1 font-semibold text-[#040814] hover:bg-amber-300"
            >
              {isEn ? 'Switch to Leaf Plant Cell' : 'Chuyển sang Tế bào Thực vật (Lá)'}
            </button>
          </div>
        )}

        {needsAnimalHint && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {isEn
                  ? 'Canonical lysosomes are animal-specific (plant cells use lytic central vacuoles).'
                  : 'Lysosome điển hình đặc trưng cho Tế bào Động vật (thực vật dùng không bào).'}
              </span>
            </div>
            <button
              type="button"
              onClick={onSwitchToAnimalCell}
              className="rounded bg-amber-400 px-2.5 py-1 font-semibold text-[#040814] hover:bg-amber-300"
            >
              {isEn ? 'Switch to Animal Cell' : 'Chuyển sang Tế bào Động vật'}
            </button>
          </div>
        )}
      </div>

      {/* Live Compartment, Stage & Quantitative Telemetry */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              {isEn ? telemetry.compartmentEn : telemetry.compartmentVi}
            </div>
            <h3 className="mt-0.5 text-sm font-semibold text-slate-50">
              {isEn ? telemetry.stageTitleEn : telemetry.stageTitleVi}
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-emerald-300">
            {Math.round(progress * 100)}%
          </span>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          {isEn ? telemetry.descriptionEn : telemetry.descriptionVi}
        </p>

        {telemetry.constraintWarningEn && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs leading-relaxed text-rose-200">
            {isEn ? telemetry.constraintWarningEn : telemetry.constraintWarningVi}
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-3">
          {telemetry.metrics.map((m) => (
            <div
              key={m.labelEn}
              className="rounded-lg border border-slate-800 bg-[#040814] p-2.5"
            >
              <div className="font-mono text-[10px] uppercase text-slate-400">
                {isEn ? m.labelEn : m.labelVi}
              </div>
              <div
                className={`mt-1 font-mono text-xs font-semibold tabular-nums ${
                  m.tone === 'rose'
                    ? 'text-rose-300'
                    : m.tone === 'amber'
                      ? 'text-amber-300'
                      : m.tone === 'cyan'
                        ? 'text-cyan-300'
                        : 'text-emerald-300'
                }`}
              >
                {m.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Physiological Parameters (Modules 1-7) */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
          {isEn ? 'Simulation Parameters & Variables' : 'Thông số điều khiển Sinh lý'}
        </div>

        {processId === 'gene_expression' && (
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['secreted', isEn ? 'Secreted (RER → Golgi)' : 'Tiết ngoại bào (RER→Golgi)'],
                ['membrane', isEn ? 'Membrane Protein' : 'Protein màng (RER→Golgi)'],
                ['cytosolic', isEn ? 'Cytosolic (Free 80S)' : 'Bào tương (Ribosome tự do)'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, proteinPathway: mode as ProteinPathwayMode })
                }
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  params.proteinPathway === mode
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {processId === 'mitochondrial_respiration' && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#040814] px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-100">
                {isEn ? 'Oxygen (O₂) Electron Acceptor' : 'Nguồn Oxy (O₂) làm chất nhận e⁻ cuối'}
              </div>
              <div className="text-[11px] text-slate-400">
                {isEn
                  ? 'Toggle off to observe ETC/Krebs arrest and 2 ATP glycolysis cap.'
                  : 'Tắt O₂ để quan sát sự ức chế Krebs/ETC và giới hạn 2 ATP kỵ khí.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeParams({ ...params, oxygenAvailable: !params.oxygenAvailable })
              }
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                params.oxygenAvailable
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400 bg-rose-500/20 text-rose-200'
              }`}
            >
              {params.oxygenAvailable
                ? isEn
                  ? 'O₂ Present (Aerobic)'
                  : 'Có O₂ (Hiếu khí)'
                : isEn
                  ? 'O₂ Absent (Anaerobic)'
                  : 'Thiếu O₂ (Kỵ khí)'}
            </button>
          </div>
        )}

        {processId === 'photosynthesis' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <div className="flex justify-between font-mono text-[11px] text-slate-300">
                <span>{isEn ? 'Light Intensity' : 'Cường độ ánh sáng'}</span>
                <span className="text-amber-300 tabular-nums">{params.lightIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={params.lightIntensity}
                onChange={(e) =>
                  onChangeParams({ ...params, lightIntensity: Number(e.target.value) })
                }
                className="mt-2 w-full accent-amber-400"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <div className="flex justify-between font-mono text-[11px] text-slate-300">
                <span>{isEn ? 'CO₂ Concentration' : 'Nồng độ CO₂'}</span>
                <span className="text-cyan-300 tabular-nums">{params.co2Level}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={params.co2Level}
                onChange={(e) =>
                  onChangeParams({ ...params, co2Level: Number(e.target.value) })
                }
                className="mt-2 w-full accent-cyan-400"
              />
            </div>
          </div>
        )}

        {processId === 'intracellular_digestion' && (
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['phagocytosis', isEn ? 'Phagocytosis' : 'Thực bào (Lysosome)'],
                ['autophagy', isEn ? 'Autophagy (Mito)' : 'Tự thực bào (Ty thể)'],
                ['peroxisome_detox', isEn ? 'Peroxisome H₂O₂' : 'Giải độc Peroxisome'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, digestionMode: mode as DigestionMode })
                }
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  params.digestionMode === mode
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {processId === 'membrane_transport' && (
          <div className="space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  ['osmosis_tonicity', isEn ? 'Osmosis & Tonicity' : 'Thẩm thấu nước'],
                  ['passive_channel', isEn ? 'Passive (0 ATP)' : 'Thụ động (0 ATP)'],
                  ['active_pump', isEn ? 'Active ATP Pump' : 'Chủ động (Tốn ATP)'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onChangeParams({ ...params, transportMode: mode as MembraneTransportMode })
                  }
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    params.transportMode === mode
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {params.transportMode === 'osmosis_tonicity' && (
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ['hypotonic', isEn ? 'Hypotonic (Influx)' : 'Nhược trương (Nước vào)'],
                    ['isotonic', isEn ? 'Isotonic (Balanced)' : 'Đẳng trương (Cân bằng)'],
                    ['hypertonic', isEn ? 'Hypertonic (Efflux)' : 'Ưu trương (Mất nước)'],
                  ] as const
                ).map(([tMode, label]) => (
                  <button
                    key={tMode}
                    type="button"
                    onClick={() =>
                      onChangeParams({ ...params, tonicity: tMode as OsmoticTonicity })
                    }
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                      params.tonicity === tMode
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-cyan-500/40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {processId === 'cytoskeleton_transport' && (
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['kinesin_anterograde', isEn ? 'Kinesin (− → +)' : 'Kinesin (Ra màng +)'],
                ['dynein_retrograde', isEn ? 'Dynein (+ → −)' : 'Dynein (Về nhân −)'],
                ['actin_myosin', isEn ? 'Actin–Myosin' : 'Sợi Actin – Myosin'],
              ] as const
            ).map(([mDir, label]) => (
              <button
                key={mDir}
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, motorDirection: mDir as CytoskeletonMotorMode })
                }
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  params.motorDirection === mDir
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {processId === 'cell_signaling' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangeParams({ ...params, signalPresent: !params.signalPresent })}
              className={`rounded-lg border px-3 py-2 font-mono text-xs font-semibold ${
                params.signalPresent
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400 bg-rose-500/20 text-rose-200'
              }`}
            >
              {params.signalPresent
                ? isEn
                  ? '● Ligand Signal Bound'
                  : '● Có Tín hiệu Ligand'
                : isEn
                  ? '○ No Ligand (Silenced)'
                  : '○ Không có Ligand (Tắt)'}
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['receptor_cascade', isEn ? 'Receptor Cascade' : 'Thụ thể màng'],
                  ['direct_junction', isEn ? 'Direct Junction' : 'Cầu nối trực tiếp'],
                ] as const
              ).map(([sMode, lbl]) => (
                <button
                  key={sMode}
                  type="button"
                  onClick={() =>
                    onChangeParams({ ...params, signalingMode: sMode as CellSignalingMode })
                  }
                  className={`rounded-lg border px-2 py-2 text-[11px] font-medium ${
                    params.signalingMode === sMode
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-800 bg-[#040814] text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        )}

        {processId === 'nuclear_transport' && (
          <div className="space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {NPC_TRANSPORT_4_MODULES.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() =>
                    onChangeParams({ ...params, npcDirection: mod.id })
                  }
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    params.npcDirection === mod.id
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  {isEn ? mod.titleEn : mod.titleVi}
                </button>
              ))}
            </div>

            {(() => {
              const activeMod =
                NPC_TRANSPORT_4_MODULES.find((m) => m.id === params.npcDirection) ??
                NPC_TRANSPORT_4_MODULES[1];
              return (
                <div className="grid gap-2 rounded-lg border border-slate-800 bg-[#040814] p-2.5 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <div className="font-mono text-[9.5px] uppercase text-slate-400">
                      {isEn ? 'Cargo' : 'Hàng hóa'}
                    </div>
                    <div className="mt-0.5 text-slate-200">
                      {isEn ? activeMod.cargoEn : activeMod.cargoVi}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9.5px] uppercase text-slate-400">
                      {isEn ? 'Transport Receptor' : 'Thụ thể Vận chuyển'}
                    </div>
                    <div className="mt-0.5 text-cyan-200">
                      {isEn ? activeMod.receptorEn : activeMod.receptorVi}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9.5px] uppercase text-slate-400">
                      {isEn ? 'Nucleoporins Engaged' : 'Nucleoporin tham gia'}
                    </div>
                    <div className="mt-0.5 text-emerald-200">
                      {isEn ? activeMod.nupsEn : activeMod.nupsVi}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9.5px] uppercase text-slate-400">
                      {isEn ? 'Direction & Kinetics*' : 'Hướng & Động học*'}
                    </div>
                    <div className="mt-0.5 text-amber-200">
                      {isEn ? activeMod.directionLabelEn : activeMod.directionLabelVi}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {isEn ? activeMod.kineticsNoteEn : activeMod.kineticsNoteVi}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
                <div className="flex justify-between font-mono text-[11px] text-slate-300">
                  <span>{isEn ? 'Cargo Molecular Mass' : 'Khối lượng phân tử hàng'}</span>
                  <span
                    className={`tabular-nums font-semibold ${
                      params.npcDirection === 'passive_small' && params.cargoSizeKDa > 40
                        ? 'text-rose-300'
                        : 'text-cyan-300'
                    }`}
                  >
                    {params.cargoSizeKDa} kDa
                  </span>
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
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                  <span>10 kDa (Free)</span>
                  <span>~40 kDa FG Cutoff</span>
                  <span>120 kDa (Needs NLS/NES)</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, ranGradientActive: !params.ranGradientActive })
                }
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  params.ranGradientActive
                    ? 'border-emerald-400 bg-emerald-500/18 text-emerald-100'
                    : 'border-rose-400 bg-rose-500/18 text-rose-100'
                }`}
              >
                <div className="font-mono text-xs font-semibold">
                  {params.ranGradientActive
                    ? isEn
                      ? '● Ran-GTP / Ran-GDP Gradient Active'
                      : '● Gradien Ran-GTP / Ran-GDP Hoạt động'
                    : isEn
                      ? '○ Ran-GTP Depleted (Active Blocked)'
                      : '○ Cạn kiệt Ran-GTP (Khóa vận chuyển chủ động)'}
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  {isEn
                    ? 'Nuclear RCC1 maintains high [Ran-GTP] to dissociate Importin and power Exportin cycles.'
                    : 'RCC1 trong nhân duy trì [Ran-GTP] cao để giải phóng Importin và vận hành chu trình Exportin.'}
                </div>
              </button>
            </div>
          </div>
        )}

        {processId === 'chromatin_remodeling' && (
          <div className="space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['euchromatin', isEn ? 'Euchromatin (Open ~5–24 nm)' : 'Nguyên nhiễm sắc (Mở ~5–24 nm)'],
                  ['heterochromatin', isEn ? 'Heterochromatin (Dense)' : 'Dị nhiễm sắc (Nén chặt)'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() =>
                    onChangeParams({
                      ...params,
                      chromatinState: st as ChromatinStateMode,
                      histoneAcetylated: st === 'euchromatin',
                      histoneH1Bound: st === 'heterochromatin',
                    })
                  }
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    params.chromatinState === st
                      ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-violet-500/40'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, histoneAcetylated: !params.histoneAcetylated })
                }
                className={`rounded-lg border px-3 py-2 font-mono text-xs font-semibold ${
                  params.histoneAcetylated
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-[#040814] text-slate-300'
                }`}
              >
                {params.histoneAcetylated
                  ? isEn
                    ? '● HAT Acetylated Lys Tails (+Open)'
                    : '● Đã Acetyl hóa Đuôi Histone (Mở)'
                  : isEn
                    ? '○ HDAC Deacetylated (+Charge Tight)'
                    : '○ Khử Acetyl (Tăng lực hút DNA–Histone)'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeParams({ ...params, histoneH1Bound: !params.histoneH1Bound })
                }
                className={`rounded-lg border px-3 py-2 font-mono text-xs font-semibold ${
                  params.histoneH1Bound
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-[#040814] text-slate-300'
                }`}
              >
                {params.histoneH1Bound
                  ? isEn
                    ? '● Linker Histone H1 Bound (Compacted)'
                    : '● Có Histone H1 Liên kết (Nén dày)'
                  : isEn
                    ? '○ H1 Released (Unfolded ~5–24 nm Chain)'
                    : '○ Giải phóng H1 (Chuỗi ~5–24 nm mở)'}
              </button>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                {isEn
                  ? 'ATP-Dependent SWI/SNF Chromatin Remodeling Actions'
                  : 'Tác động Tái cấu trúc SWI/SNF phụ thuộc ATP'}
              </div>
              <div className="grid gap-1.5 sm:grid-cols-4">
                {REMODELING_ACTION_SPECS.map((act) => {
                  const active = (params.remodelingAction ?? 'none') === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onChangeParams({ ...params, remodelingAction: act.id })}
                      className={`rounded-md border px-2 py-1.5 text-left font-mono text-[10.5px] transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 font-semibold'
                          : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      {isEn ? act.labelEn : act.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {processId === 'ribosome_biogenesis' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#040814] px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-100">
                {isEn
                  ? '5-Stage Cross-Compartment Nucleolar Assembly (FC → DFC → GC → NPC → Cytosol 80S)'
                  : 'Chu trình 5 bước Nhân con → Lỗ nhân → Bào tương (FC → DFC → GC → NPC → 80S)'}
              </div>
              <div className="text-[11px] text-slate-400">
                {isEn
                  ? 'Stage 3 requires active Ran-GTP NPC import of cytosolic ribosomal proteins before Stage 4 GC assembly.'
                  : 'Giai đoạn 3 cần nhập nhân protein ribosome từ bào tương qua lỗ nhân trước khi lắp ráp ở GC.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeParams({ ...params, ranGradientActive: !params.ranGradientActive })
              }
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                params.ranGradientActive
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400 bg-rose-500/20 text-rose-200'
              }`}
            >
              {params.ranGradientActive
                ? isEn
                  ? 'Ran-GTP Export/Import ON'
                  : 'Ran-GTP Hoạt động'
                : isEn
                  ? 'Ran-GTP Blocked (Pre-Subunits Trapped)'
                  : 'Khóa Ran-GTP (Kẹt tiền tiểu phần)'}
            </button>
          </div>
        )}

        {processId === 'dna_replication_repair' && (
          <P6ReplicationRepairControls
            cellKind={activeCellKind}
            progress={progress}
            params={params}
            onChangeParams={onChangeParams}
            onChangeProgress={onChangeProgress}
            onSelectStructure={onInspectOrganelle}
            onOpenGenomeExplorer={onOpenGenomeExplorer}
          />
        )}

        {processId === 'transcription_rna_processing' && (
          <P7TranscriptionSplicingControls
            params={params}
            onChangeParams={onChangeParams}
            onSelectStructure={onInspectOrganelle}
            onOpenGenomeExplorer={onOpenGenomeExplorer}
          />
        )}

        {processId === 'nuclear_cell_cycle' && (
          <P8CellCycleTimelineControls
            cellKind={activeCellKind}
            progress={progress}
            params={params}
            onChangeProgress={(nextP) => onChangeProgress?.(nextP)}
            onChangeParams={onChangeParams}
            onSelectStructure={onInspectOrganelle}
          />
        )}

        {/* Clickable Organelle & Sub-Structure Links */}
        <div className="border-t border-slate-800 pt-2.5">
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {isEn
              ? 'Participating Structures (Click to Inspect 3D Anatomy)'
              : 'Cấu trúc tham gia (Nhấn để mở giải phẫu 3D)'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {def.components
              .filter((id) => {
                const n = EUKARYOTIC_STRUCTURE_REGISTRY[id];
                return Boolean(n && n.level >= 2);
              })
              .slice(0, 7)
              .map((id) => {
                const n = EUKARYOTIC_STRUCTURE_REGISTRY[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onInspectOrganelle(id)}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-cyan-300 hover:border-emerald-400 hover:text-emerald-200"
                  >
                    <span>{isEn ? n.nameEn.split('(')[0].trim() : n.nameVi.split('(')[0].trim()}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {/* Biological Constraints & Outputs Summary */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{isEn ? 'Biological Constraints & Outputs' : 'Ràng buộc Sinh học & Kết quả'}</span>
          </div>
          <span className="font-mono text-[10px] text-cyan-300">
            {isEn ? def.outputsEn.split('.')[0] : def.outputsVi.split('.')[0]}
          </span>
        </div>
        <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-300">
          {(isEn ? def.biologicalConstraintsEn : def.biologicalConstraintsVi).map((c) => (
            <li key={c}>· {c}</li>
          ))}
        </ul>
      </div>

      {/* Package P5: Interactive mRNA vs rRNA Pathway Flow & Trackable Cargo inside Activities */}
      {(processId === 'ribosome_biogenesis' ||
        processId === 'nuclear_transport' ||
        processId === 'chromatin_remodeling' ||
        processId === 'gene_expression' ||
        processId === 'transcription_rna_processing') &&
        onChangeP5ActiveFlow &&
        onChangeP5TrackCargo && (
          <NuclearIntegratedFlowPanel
            activeFlow={p5ActiveFlow}
            trackCargo={p5TrackCargo}
            onChangeFlow={onChangeP5ActiveFlow}
            onChangeTrackCargo={onChangeP5TrackCargo}
            onSelectFlowStep={(step) => {
              if (onSelectFlowStep) {
                onSelectFlowStep(step);
              } else {
                onInspectOrganelle(step.structureId);
              }
            }}
          />
        )}
    </div>
  );
}
