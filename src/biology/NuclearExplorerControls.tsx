import { useState } from 'react';
import {
  Activity,
  ChevronRight,
  Columns2,
  Crosshair,
  Dna,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SkipForward,
  Sliders,
  Split,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
import {
  CHROMATIN_7_LEVELS,
  CHROMATIN_ACTIVE_GENE_LOCI,
  CHROMATIN_FIBER_DISCLAIMER_EN,
  CHROMATIN_FIBER_DISCLAIMER_VI,
  HISTONE_TAIL_MOD_SPECS,
  INDIVIDUAL_HISTONE_IDS,
  NPC_ARCHITECTURAL_PART_IDS,
  NPC_MOLECULAR_CATEGORY_LABELS,
  NPC_SPECIES_DIFFERENCES_NOTE_EN,
  NPC_SPECIES_DIFFERENCES_NOTE_VI,
  NPC_TRANSPORT_4_MODULES,
  NUCLEAR_FOCUS_SCENES,
  NUCLEOSOME_BUILDER_8_STAGES,
  NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_EN,
  NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_VI,
  NUCLEOLUS_P4_COMPONENT_IDS,
  NUCLEOLUS_SPECIES_VARIABILITY_NOTE_EN,
  NUCLEOLUS_SPECIES_VARIABILITY_NOTE_VI,
  P5_INTEGRATED_PATHWAY_FLOWS,
  P5_MRNA_VS_RRNA_DISTINCTION_NOTE_EN,
  P5_MRNA_VS_RRNA_DISTINCTION_NOTE_VI,
  P5_TRACKABLE_CARGO_OPTIONS,
  type P5PathwayStepSpec,
  REMODELING_ACTION_SPECS,
  U1_NUCLEAR_ACTIVITIES,
  computeNuclearActivityTelemetry,
} from './nuclearCatalog';
import {
  P6ReplicationRepairControls,
  P7TranscriptionSplicingControls,
  P8CellCycleTimelineControls,
} from './NuclearAdvancedInteractivePanels';
import type {
  CellularActivityId,
  CellularActivityParams,
  ChromatinDrillLevel,
  EukaryoticCellKind,
  HistoneModificationKey,
  NpcMolecularCategory,
  NuclearActivityKind,
  NuclearFocusSceneId,
  NuclearVisualizationMode,
  NucleosomeBuilderState,
  P5PathwayFlowId,
  P5TrackableCargoId,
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
  selectedStructureId: string;
  chromatinLevel: ChromatinDrillLevel;
  activeHistoneMods: HistoneModificationKey[];
  activeNuclearActivity: NuclearActivityKind;
  isPlaying: boolean;
  progress: number;
  speed: number;
  params: CellularActivityParams;
  isolatedNpcPartId: string | null;
  npcCrossSectionActive: boolean;
  nucleosomeBuilder: NucleosomeBuilderState;
  p5TrackCargo?: P5TrackableCargoId;
  p5ActiveFlow?: P5PathwayFlowId;
  onChangeP5TrackCargo?: (cargo: P5TrackableCargoId) => void;
  onChangeP5ActiveFlow?: (flow: P5PathwayFlowId) => void;
  onSelectFlowStep?: (step: P5PathwayStepSpec) => void;
  onSelectStructure: (sid: string) => void;
  onFocusStructure: (sid: string) => void;
  onToggleIsolateNpcPart: (partId: string) => void;
  onToggleNpcCrossSection: () => void;
  onSelectFocusScene: (scene: NuclearFocusSceneId) => void;
  onSelectChromatinLevel: (level: ChromatinDrillLevel) => void;
  onToggleHistoneMod: (key: HistoneModificationKey) => void;
  onChangeNucleosomeBuilder: (next: NucleosomeBuilderState) => void;
  onSelectNuclearActivity: (kind: NuclearActivityKind) => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onResetProgress: () => void;
  onChangeProgress: (p: number) => void;
  onChangeSpeed: (s: number) => void;
  onChangeParams: (next: CellularActivityParams) => void;
  onOpenInActivityTab: (pid: CellularActivityId) => void;
  onOpenGenomeExplorer: (locusSymbol?: string) => void;
}

interface NuclearIntegratedFlowPanelProps {
  activeFlow: P5PathwayFlowId;
  trackCargo: P5TrackableCargoId;
  selectedStructureId?: string;
  onChangeFlow: (flow: P5PathwayFlowId) => void;
  onChangeTrackCargo: (cargo: P5TrackableCargoId) => void;
  onSelectFlowStep: (step: P5PathwayStepSpec) => void;
  onOpenInActivityTab?: (pid: CellularActivityId) => void;
}

export function NuclearIntegratedFlowPanel({
  activeFlow,
  trackCargo,
  selectedStructureId,
  onChangeFlow,
  onChangeTrackCargo,
  onSelectFlowStep,
  onOpenInActivityTab,
}: NuclearIntegratedFlowPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const showMrna = activeFlow === 'all' || activeFlow === 'mrna_biogenesis';
  const showRrna = activeFlow === 'all' || activeFlow === 'rrna_biogenesis';
  const activeCargoMeta =
    P5_TRACKABLE_CARGO_OPTIONS.find((c) => c.id === trackCargo) ?? P5_TRACKABLE_CARGO_OPTIONS[0];

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'P5 Integrated Nuclear Pathways & Trackable Cargo Routing'
              : 'P5 Chuỗi Tích Hợp Nhân & Theo Dõi Hạt Vận Chuyển 3D'}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
            {isEn ? P5_MRNA_VS_RRNA_DISTINCTION_NOTE_EN : P5_MRNA_VS_RRNA_DISTINCTION_NOTE_VI}
          </p>
        </div>
      </div>

      {/* Separated Pathway Filter + Trackable Cargo Toggle Controls */}
      <div className="grid gap-2.5 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Biogenesis Pathway Filter' : 'Bộ lọc Tuyến Sinh tổng hợp'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', isEn ? 'Both Flows (Separated)' : 'Cả 2 Luồng (Tách bạch)'],
                ['mrna_biogenesis', isEn ? 'mRNA (Pol II → NXF1)' : 'mRNA (Pol II → NXF1)'],
                ['rrna_biogenesis', isEn ? 'rRNA (Pol I+III → CRM1)' : 'rRNA (Pol I+III → CRM1)'],
              ] as const
            ).map(([fid, lbl]) => (
              <button
                key={fid}
                type="button"
                onClick={() => onChangeFlow(fid)}
                className={`rounded-md border px-2.5 py-1 font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                  activeFlow === fid
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            {isEn ? 'Trackable Cargo Beacon in 3D' : 'Chọn Hạt Theo Dõi trong Khung 3D'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {P5_TRACKABLE_CARGO_OPTIONS.map((opt) => {
              const active = trackCargo === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTrackCargo(opt.id)}
                  className={`rounded-md border px-2 py-1 font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100 font-semibold'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-amber-400/40'
                  }`}
                >
                  {isEn ? opt.labelEn : opt.labelVi}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {trackCargo !== 'none' && (
        <div className="rounded-lg border border-amber-500/35 bg-[#040814] px-2.5 py-1.5 text-[11px] text-amber-100">
          <span className="font-mono text-[10px] uppercase text-amber-300 mr-1.5">
            {isEn ? activeCargoMeta.labelEn : activeCargoMeta.labelVi}:
          </span>
          <span>{isEn ? activeCargoMeta.routeSummaryEn : activeCargoMeta.routeSummaryVi}</span>
        </div>
      )}

      {/* Interactive Flow Cards (Explicitly Separated mRNA vs rRNA) */}
      <div className={`grid gap-2.5 ${showMrna && showRrna ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        {showMrna && (
          <div className="rounded-lg border border-emerald-500/30 bg-[#040814] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[10.5px] font-semibold text-emerald-300">
                  {isEn
                    ? P5_INTEGRATED_PATHWAY_FLOWS.mrna_biogenesis.titleEn
                    : P5_INTEGRATED_PATHWAY_FLOWS.mrna_biogenesis.titleVi}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? P5_INTEGRATED_PATHWAY_FLOWS.mrna_biogenesis.subtitleEn
                    : P5_INTEGRATED_PATHWAY_FLOWS.mrna_biogenesis.subtitleVi}
                </div>
              </div>
              {onOpenInActivityTab && (
                <button
                  type="button"
                  onClick={() => onOpenInActivityTab('gene_expression')}
                  className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 font-mono text-[9.5px] text-emerald-200 whitespace-nowrap hover:bg-emerald-500/20"
                >
                  {isEn ? 'Gene Expr 3D' : 'Mở Phiên-Dịch mã'}
                </button>
              )}
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {P5_INTEGRATED_PATHWAY_FLOWS.mrna_biogenesis.steps.map((st) => {
                const active = selectedStructureId === st.structureId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectFlowStep(st)}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/18 text-emerald-50'
                        : 'border-slate-800 bg-[#0A1224] text-slate-200 hover:border-emerald-500/45'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold text-emerald-200 truncate">
                      {isEn ? st.titleEn : st.titleVi}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400 line-clamp-2">
                      {isEn ? st.machineryEn : st.machineryVi}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showRrna && (
          <div className="rounded-lg border border-cyan-500/30 bg-[#040814] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[10.5px] font-semibold text-cyan-300">
                  {isEn
                    ? P5_INTEGRATED_PATHWAY_FLOWS.rrna_biogenesis.titleEn
                    : P5_INTEGRATED_PATHWAY_FLOWS.rrna_biogenesis.titleVi}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? P5_INTEGRATED_PATHWAY_FLOWS.rrna_biogenesis.subtitleEn
                    : P5_INTEGRATED_PATHWAY_FLOWS.rrna_biogenesis.subtitleVi}
                </div>
              </div>
              {onOpenInActivityTab && (
                <button
                  type="button"
                  onClick={() => onOpenInActivityTab('ribosome_biogenesis')}
                  className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[9.5px] text-cyan-200 whitespace-nowrap hover:bg-cyan-500/20"
                >
                  {isEn ? 'Ribosome 3D' : 'Mở Sinh Ribosome'}
                </button>
              )}
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {P5_INTEGRATED_PATHWAY_FLOWS.rrna_biogenesis.steps.map((st) => {
                const active = selectedStructureId === st.structureId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectFlowStep(st)}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/18 text-cyan-50'
                        : 'border-slate-800 bg-[#0A1224] text-slate-200 hover:border-cyan-500/45'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold text-cyan-200 truncate">
                      {isEn ? st.titleEn : st.titleVi}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400 line-clamp-2">
                      {isEn ? st.machineryEn : st.machineryVi}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function NuclearSubSceneConsole({
  cellKind,
  focusScene,
  selectedStructureId,
  chromatinLevel,
  activeHistoneMods,
  activeNuclearActivity,
  isPlaying,
  progress,
  speed,
  params,
  isolatedNpcPartId,
  npcCrossSectionActive,
  nucleosomeBuilder,
  p5TrackCargo = 'none',
  p5ActiveFlow = 'all',
  onChangeP5TrackCargo,
  onChangeP5ActiveFlow,
  onSelectFlowStep,
  onSelectStructure,
  onFocusStructure,
  onToggleIsolateNpcPart,
  onToggleNpcCrossSection,
  onSelectFocusScene,
  onSelectChromatinLevel,
  onToggleHistoneMod,
  onChangeNucleosomeBuilder,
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
  const [npcCatFilter, setNpcCatFilter] = useState<'all' | NpcMolecularCategory>('all');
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

      {/* P2 Nuclear Pore Complex 9-Part Architecture, Isolation, Cross-Section & Molecular Categories */}
      {focusScene === 'npc_complex' && (
        <div className="rounded-xl border border-cyan-500/30 bg-[#0A1224] p-3.5 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                {isEn
                  ? 'P2 Nuclear Pore Complex (9-Part Architecture · PDB 7R5K / 7PEQ / EMD-14322)'
                  : 'P2 Phức hệ Lỗ màng nhân (9 Cấu phần Kiến trúc · PDB 7R5K / 7PEQ)'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">
                {isEn ? NPC_SPECIES_DIFFERENCES_NOTE_EN : NPC_SPECIES_DIFFERENCES_NOTE_VI}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleNpcCrossSection}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] transition-colors ${
                  npcCrossSectionActive
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100 font-semibold'
                    : 'border-slate-700 bg-[#040814] text-slate-300 hover:border-amber-400/50'
                }`}
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>
                  {npcCrossSectionActive
                    ? isEn
                      ? 'Cross-Section Wedge ON'
                      : 'Đang cắt lát NPC'
                    : isEn
                      ? 'NPC Cross-Section'
                      : 'Mặt cắt Lỗ nhân'}
                </span>
              </button>
            </div>
          </div>

          {/* 4 Molecular Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNpcCatFilter('all')}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] ${
                npcCatFilter === 'all'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-800 bg-[#040814] text-slate-400'
              }`}
            >
              {isEn ? 'All 9 Parts + Transport' : 'Tất cả 9 cấu phần'}
            </button>
            {(
              ['scaffold_nup', 'fg_nup', 'membrane_nup', 'transport_factor'] as NpcMolecularCategory[]
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNpcCatFilter(cat)}
                className={`rounded-md border px-2 py-1 font-mono text-[10px] ${
                  npcCatFilter === cat
                    ? NPC_MOLECULAR_CATEGORY_LABELS[cat].colorClass
                    : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-slate-600'
                }`}
              >
                {isEn
                  ? NPC_MOLECULAR_CATEGORY_LABELS[cat].labelEn
                  : NPC_MOLECULAR_CATEGORY_LABELS[cat].labelVi}
              </button>
            ))}
          </div>

          {/* 9 Architectural Parts (+ Transport Complex) Grid with Isolate + Camera Focus */}
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {[...NPC_ARCHITECTURAL_PART_IDS, 'npc_ran_transport_complex']
              .filter((pid) => {
                if (npcCatFilter === 'all') return true;
                const node = EUKARYOTIC_STRUCTURE_REGISTRY[pid];
                return node?.npcMolecularCategory === npcCatFilter;
              })
              .map((pid) => {
                const node = EUKARYOTIC_STRUCTURE_REGISTRY[pid];
                if (!node) return null;
                const active = selectedStructureId === pid;
                const isolated = isolatedNpcPartId === pid;
                return (
                  <div
                    key={pid}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-50'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectStructure(pid)}
                      className="flex-1 truncate text-left text-[11px] font-medium hover:text-emerald-200"
                    >
                      {isEn ? node.nameEn.split('(')[0].trim() : node.nameVi.split('(')[0].trim()}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStructure(pid);
                        onFocusStructure(pid);
                      }}
                      title={isEn ? 'Focus Camera' : 'Thu gọn Camera'}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                    >
                      <Crosshair className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleIsolateNpcPart(pid)}
                      title={isEn ? 'Isolate 3D Part' : 'Cô lập 3D'}
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${
                        isolated
                          ? 'bg-amber-400 text-[#040814] font-semibold'
                          : 'bg-slate-900 text-slate-400 hover:text-amber-200'
                      }`}
                    >
                      <Layers className="inline h-2.5 w-2.5 mr-0.5" />
                      {isolated ? (isEn ? 'Iso ON' : 'Đang cô lập') : isEn ? 'Iso' : 'Cô lập'}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* P3 7-Level Chromatin & 8-Stage Integrated Nucleosome Builder Drawer */}
      {focusScene === 'chromatin_nucleosome' && (
        <div className="rounded-xl border border-cyan-500/30 bg-[#0A1224] p-3.5 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                P3 Chromatin Multiscale Drilldown & 8-Stage Nucleosome Builder
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-50">
                {isEn ? chromSpec.titleEn : chromSpec.titleVi}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeNucleosomeBuilder({
                    ...nucleosomeBuilder,
                    dnaSeparated: !nucleosomeBuilder.dnaSeparated,
                    compareConfigMode: false,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] transition-colors ${
                  nucleosomeBuilder.dnaSeparated
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100 font-semibold'
                    : 'border-slate-700 bg-[#040814] text-slate-300 hover:border-amber-400/50'
                }`}
              >
                <Split className="h-3.5 w-3.5" />
                <span>{isEn ? 'Separate DNA' : 'Tách DNA khỏi Histone'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeNucleosomeBuilder({
                    ...nucleosomeBuilder,
                    compareConfigMode: !nucleosomeBuilder.compareConfigMode,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] transition-colors ${
                  nucleosomeBuilder.compareConfigMode
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                    : 'border-slate-700 bg-[#040814] text-slate-300 hover:border-emerald-400/50'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>{isEn ? 'Open vs Compacted' : 'So sánh Mở vs Nén'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenGenomeExplorer(nucleosomeBuilder.activeGeneSymbol)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1.5 font-mono text-[10.5px] text-cyan-200 hover:bg-cyan-500/25"
              >
                <Dna className="h-3.5 w-3.5" />
                <span>{isEn ? 'Genome Explorer' : 'Mở Genome Explorer'}</span>
              </button>
            </div>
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

          {/* Integrated 8-Stage Nucleosome Builder Drawer */}
          <div className="rounded-lg border border-emerald-500/25 bg-[#040814] p-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                {isEn
                  ? 'P3.3 Interactive 8-Stage Nucleosome Builder'
                  : 'P3.3 Trình Lắp Ráp Nucleosome 8 Giai Đoạn'}
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                {isEn ? 'Stage' : 'Bước'} {nucleosomeBuilder.stage}/8
                {nucleosomeBuilder.compareConfigMode
                  ? isEn
                    ? ' · Side-by-Side Comparison Active'
                    : ' · Đang so sánh song song'
                  : ''}
              </span>
            </div>

            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {NUCLEOSOME_BUILDER_8_STAGES.map((st) => {
                const active = nucleosomeBuilder.stage === st.stage && !nucleosomeBuilder.compareConfigMode;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    onClick={() => {
                      onChangeNucleosomeBuilder({
                        ...nucleosomeBuilder,
                        stage: st.stage,
                        compareConfigMode: false,
                      });
                      onSelectChromatinLevel(st.chromatinLevel);
                      onSelectStructure(st.structureId);
                    }}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold">
                      {isEn ? st.titleEn : st.titleVi}
                    </div>
                  </button>
                );
              })}
            </div>

            {(() => {
              const curStage =
                NUCLEOSOME_BUILDER_8_STAGES.find((s) => s.stage === nucleosomeBuilder.stage) ??
                NUCLEOSOME_BUILDER_8_STAGES[4];
              return (
                <div className="space-y-1 text-[11px] text-slate-300">
                  <div className="text-slate-100 font-medium">
                    {isEn ? curStage.captionEn : curStage.captionVi}
                  </div>
                  <div className="rounded border border-cyan-500/25 bg-cyan-500/8 px-2 py-1 text-[10.5px] text-cyan-200">
                    {isEn ? NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_EN : NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_VI}
                  </div>
                  <div className="rounded border border-amber-500/25 bg-amber-500/8 px-2 py-1 text-[10.5px] text-amber-200">
                    {isEn ? CHROMATIN_FIBER_DISCLAIMER_EN : CHROMATIN_FIBER_DISCLAIMER_VI}
                  </div>
                </div>
              );
            })()}

            {/* 5 Individual Histone Select + Hide/Show Chips (H2A, H2B, H3, H4, H1) */}
            <div className="border-t border-slate-800 pt-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300 mb-1.5">
                {isEn
                  ? 'Individual Histone Subunits (Inspect PDB 1KX5/4QLC & Visibility)'
                  : 'Từng Tiểu phần Histone Riêng lẻ (Soi & Ẩn/Hiện)'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INDIVIDUAL_HISTONE_IDS.map((hid) => {
                  const node = EUKARYOTIC_STRUCTURE_REGISTRY[hid];
                  if (!node) return null;
                  const shortName = hid.replace('chrom_histone_', '').toUpperCase();
                  const isHidden = Boolean(nucleosomeBuilder.hiddenHistones[hid]);
                  const isSelected = selectedStructureId === hid;
                  return (
                    <div
                      key={hid}
                      className={`inline-flex items-center rounded-md border text-[10.5px] font-mono ${
                        isSelected
                          ? 'border-emerald-400 bg-emerald-500/18 text-emerald-100'
                          : 'border-slate-800 bg-[#0A1224] text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectStructure(hid)}
                        className="px-2 py-1 hover:text-emerald-200"
                      >
                        Histone {shortName}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeNucleosomeBuilder({
                            ...nucleosomeBuilder,
                            hiddenHistones: {
                              ...nucleosomeBuilder.hiddenHistones,
                              [hid]: !isHidden,
                            },
                          })
                        }
                        title={isHidden ? 'Show histone' : 'Hide histone'}
                        className={`border-l border-slate-800 px-1.5 py-1 ${
                          isHidden ? 'text-rose-400' : 'text-slate-400 hover:text-cyan-300'
                        }`}
                      >
                        {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Gene Locus Focus & Genome Explorer Link */}
            <div className="border-t border-slate-800 pt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase text-slate-400">
                  {isEn ? 'Active Locus:' : 'Vùng Gene:'}
                </span>
                {CHROMATIN_ACTIVE_GENE_LOCI.map((loc) => (
                  <button
                    key={loc.symbol}
                    type="button"
                    onClick={() =>
                      onChangeNucleosomeBuilder({
                        ...nucleosomeBuilder,
                        activeGeneSymbol: loc.symbol,
                      })
                    }
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                      nucleosomeBuilder.activeGeneSymbol === loc.symbol
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-[#0A1224] text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {loc.symbol}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onOpenGenomeExplorer(nucleosomeBuilder.activeGeneSymbol)}
                className="font-mono text-[10.5px] text-cyan-300 hover:underline"
              >
                {isEn
                  ? `Inspect ${nucleosomeBuilder.activeGeneSymbol} DNA Base Pairs →`
                  : `Soi trình tự ${nucleosomeBuilder.activeGeneSymbol} tại Genome Explorer →`}
              </button>
            </div>
          </div>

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

      {/* P4 Tripartite Nucleolus, Extranucleolar 5S Pol III & Independent Pre-40S/Pre-60S Export */}
      {focusScene === 'nucleolus_tripartite' && (
        <div className="rounded-xl border border-rose-500/30 bg-[#0A1224] p-3.5 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
                {isEn
                  ? 'P4 Tripartite Nucleolus (Non-Membranous LLPS · PDB 8A43 RNA Pol I)'
                  : 'P4 Hạch nhân 3 Vùng (Không màng bọc · PDB 8A43 RNA Pol I)'}
              </div>
              <div className="mt-1 rounded border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-100">
                {isEn ? NUCLEOLUS_SPECIES_VARIABILITY_NOTE_EN : NUCLEOLUS_SPECIES_VARIABILITY_NOTE_VI}
              </div>
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {NUCLEOLUS_P4_COMPONENT_IDS.map((nid) => {
              const node = EUKARYOTIC_STRUCTURE_REGISTRY[nid];
              if (!node) return null;
              const active = selectedStructureId === nid;
              const isPol3 = nid === 'nucleolus_5s_rrna_pol3';
              return (
                <div
                  key={nid}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/18 text-emerald-50'
                      : isPol3
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectStructure(nid)}
                    className="flex-1 truncate text-left text-[11px] font-medium hover:text-emerald-200"
                  >
                    {isEn ? node.nameEn.split('(')[0].trim() : node.nameVi.split('(')[0].trim()}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStructure(nid);
                      onFocusStructure(nid);
                    }}
                    title={isEn ? 'Focus Camera' : 'Thu gọn Camera'}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                  >
                    <Crosshair className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* P5 Integrated mRNA vs rRNA Biogenesis Flow & Trackable Cargo Toggle */}
      {(focusScene === 'overview' ||
        focusScene === 'nucleolus_tripartite' ||
        focusScene === 'npc_complex') &&
        onChangeP5ActiveFlow &&
        onChangeP5TrackCargo &&
        onSelectFlowStep && (
          <NuclearIntegratedFlowPanel
            activeFlow={p5ActiveFlow}
            trackCargo={p5TrackCargo}
            selectedStructureId={selectedStructureId}
            onChangeFlow={onChangeP5ActiveFlow}
            onChangeTrackCargo={onChangeP5TrackCargo}
            onSelectFlowStep={onSelectFlowStep}
            onOpenInActivityTab={onOpenInActivityTab}
          />
        )}

      {/* P6 DNA Replication & 5-Pathway Repair Controls */}
      {(focusScene === 'replication_repair' ||
        activeNuclearActivity === 'dna_replication_repair') && (
        <P6ReplicationRepairControls
          cellKind={cellKind}
          progress={progress}
          params={params}
          selectedStructureId={selectedStructureId}
          onChangeParams={onChangeParams}
          onChangeProgress={onChangeProgress}
          onSelectStructure={onSelectStructure}
          onOpenGenomeExplorer={onOpenGenomeExplorer}
        />
      )}

      {/* P7 Pol I/II/III Transcription & Alternative Splicing Controls */}
      {(focusScene === 'transcription_rna' ||
        activeNuclearActivity === 'transcription_rna_processing') && (
        <P7TranscriptionSplicingControls
          params={params}
          selectedStructureId={selectedStructureId}
          onChangeParams={onChangeParams}
          onSelectStructure={onSelectStructure}
          onOpenGenomeExplorer={onOpenGenomeExplorer}
        />
      )}

      {/* P8 Cell Cycle Dynamics Timeline (Animal vs Plant Division) */}
      {(focusScene === 'cell_cycle_dynamics' ||
        activeNuclearActivity === 'nuclear_cell_cycle') && (
        <P8CellCycleTimelineControls
          cellKind={cellKind}
          progress={progress}
          params={params}
          onChangeProgress={onChangeProgress}
          onChangeParams={onChangeParams}
          onSelectStructure={onSelectStructure}
        />
      )}

      {/* Dual-Integrated Nuclear Activity Simulation Engine (P2–P8) */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            <Activity className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'Nuclear Activity Simulations (Synced with Cellular Activities Tab)'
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

        {/* 6 Nuclear Activity Selector */}
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['nuclear_transport', isEn ? '1. NPC & Ran-GTP Transport' : '1. Vận chuyển qua NPC & Ran'],
              ['chromatin_remodeling', isEn ? '2. Chromatin Remodeling' : '2. Tái cấu trúc Nhiễm sắc'],
              ['ribosome_biogenesis', isEn ? '3. 5-Stage Ribosome Biogenesis' : '3. Sinh tổng hợp Ribosome'],
              ['dna_replication_repair', isEn ? '4. DNA Replication & Repair' : '4. Nhân đôi & Sửa chữa DNA'],
              ['transcription_rna_processing', isEn ? '5. Pol I/II/III & Splicing' : '5. Phiên mã & Cắt nối RNA'],
              ['nuclear_cell_cycle', isEn ? '6. Nuclear Cell Cycle G1–M' : '6. Chu kỳ Tế bào G1–M'],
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
          <div className="space-y-2.5">
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {NPC_TRANSPORT_4_MODULES.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onChangeParams({ ...params, npcDirection: mod.id })}
                  className={`rounded-lg border px-2 py-1.5 text-left font-mono text-[10.5px] transition-colors ${
                    params.npcDirection === mod.id
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 font-semibold'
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
                <div className="grid gap-2 rounded-lg border border-slate-800 bg-[#040814] p-2 text-[10.5px] sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="font-mono text-[9px] uppercase text-slate-400">
                      {isEn ? 'Cargo: ' : 'Hàng hóa: '}
                    </span>
                    <span className="text-slate-200">{isEn ? activeMod.cargoEn : activeMod.cargoVi}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[9px] uppercase text-slate-400">
                      {isEn ? 'Receptor: ' : 'Thụ thể: '}
                    </span>
                    <span className="text-cyan-200">{isEn ? activeMod.receptorEn : activeMod.receptorVi}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[9px] uppercase text-slate-400">
                      {isEn ? 'Nups: ' : 'Nucleoporin: '}
                    </span>
                    <span className="text-emerald-200">{isEn ? activeMod.nupsEn : activeMod.nupsVi}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[9px] uppercase text-slate-400">
                      {isEn ? 'Direction: ' : 'Hướng: '}
                    </span>
                    <span className="text-amber-200">
                      {isEn ? activeMod.directionLabelEn : activeMod.directionLabelVi}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="grid gap-2 sm:grid-cols-2">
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
          </div>
        )}

        {activeNuclearActivity === 'chromatin_remodeling' && (
          <div className="space-y-2">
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

            <div className="grid gap-1.5 sm:grid-cols-4">
              {REMODELING_ACTION_SPECS.map((act) => {
                const active = (params.remodelingAction ?? 'none') === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onChangeParams({ ...params, remodelingAction: act.id })}
                    className={`rounded-md border px-2 py-1.5 text-left font-mono text-[10px] ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 font-semibold'
                        : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
                    }`}
                  >
                    {isEn ? act.labelEn : act.labelVi}
                  </button>
                );
              })}
            </div>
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
