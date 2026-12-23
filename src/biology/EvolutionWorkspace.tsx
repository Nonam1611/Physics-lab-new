import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Lock,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  type EvolutionEventId,
  type EvolutionStageId,
  type EvolutionTaskSpec,
} from './evolutionCatalog';
import { resetEvolutionProgress, type EvolutionSummary } from './evolutionStore';
import { EvolutionTree25D } from './EvolutionTree25D';

interface EvolutionWorkspaceProps {
  summary: EvolutionSummary;
  onJumpToTask: (task: EvolutionTaskSpec) => void;
  onOpenFungi: () => void;
}

const EVENT_SHORT_LABELS: Record<EvolutionEventId, { vi: string; en: string }> = {
  gene_created_or_assembled: {
    vi: 'Tạo gene mới / Bước 9 Gene Builder',
    en: 'Custom gene / Gene Builder step 9',
  },
  transcription_completed: {
    vi: 'Phiên mã (≥75%)',
    en: 'Transcription (≥75%)',
  },
  translation_completed: {
    vi: 'Dịch mã (≥75%)',
    en: 'Translation (≥75%)',
  },
  prokaryote_inspected: {
    vi: 'Khám phá E. coli',
    en: 'Inspect E. coli',
  },
  eukaryote_inspected: {
    vi: 'Khám phá tế bào nhân thực',
    en: 'Inspect eukaryotic cell',
  },
  cell_wall_compared: {
    vi: 'So sánh thành tế bào (Gram / Cellulose)',
    en: 'Compare cell wall (Gram / Cellulose)',
  },
  secretion_activity_ran: {
    vi: 'Tuyến tiết protein ER → Golgi (≥75%)',
    en: 'ER → Golgi secretion (≥75%)',
  },
  energy_or_osmosis_ran: {
    vi: 'Hô hấp ty thể / Thẩm thấu (≥75%)',
    en: 'Respiration / Osmosis (≥75%)',
  },
  dna_replication_ran: {
    vi: 'Nhân đôi DNA (≥75%)',
    en: 'DNA replication (≥75%)',
  },
  mutation_or_engineering_ran: {
    vi: 'Đột biến / Lưu CRISPR–PCR–Gel',
    en: 'Mutation / Saved CRISPR–PCR–Gel',
  },
  genetics_cross_or_hwe_ran: {
    vi: 'Lưu phép lai / Phả hệ / Quần thể',
    en: 'Saved cross / pedigree / HWE run',
  },
  virus_lifecycle_ran: {
    vi: 'Vòng đời virus (≥75% hoặc lưu lượt)',
    en: 'Virus lifecycle (≥75% or saved run)',
  },
};

export function EvolutionWorkspace({
  summary,
  onJumpToTask,
  onOpenFungi,
}: EvolutionWorkspaceProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const defaultSelected =
    summary.stages.find((s) => !s.completed)?.stage.id ?? 'fungi_gate';
  const [selectedId, setSelectedId] = useState<EvolutionStageId | 'fungi_gate'>(
    defaultSelected
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const selectedStageStatus =
    selectedId === 'fungi_gate'
      ? null
      : summary.stages.find((s) => s.stage.id === selectedId) ?? summary.stages[0];

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetEvolutionProgress();
    setConfirmReset(false);
    setSelectedId('stage_gene');
  };

  return (
    <div className="mt-4 space-y-4">
      {/* Compact Header & Progress Strip */}
      <div className="rounded-xl border border-slate-800 bg-[#0A1224] px-5 py-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-emerald-400">
              {isEn ? 'Evolutionary Gate · Practice Progression' : 'Cổng Tiến hóa · Mở khóa bằng thực hành'}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-100 sm:text-2xl">
              {isEn
                ? 'Evolution Roadmap to the Fungi Kingdom'
                : 'Lộ trình Tiến hóa mở khóa Hệ thống Nấm'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              {isEn
                ? 'Complete all five foundational stages through real practice across Biology Lab. No quizzes or shortcuts—every task records automatically as you experiment.'
                : 'Hoàn thành 5 chặng nền tảng bằng thao tác thực hành trực tiếp trong các phòng Lab. Mỗi nhiệm vụ tự động ghi nhận khi bạn thao tác xong.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 shrink-0">
            <div>
              <div className="text-xs text-slate-400">
                {isEn ? 'Overall Progress' : 'Tiến độ tổng thể'}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
                <span>{summary.percentComplete}</span>
                <span className="text-xs text-slate-400">%</span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-800" aria-hidden="true" />
            <div>
              <div className="text-xs text-slate-400">
                {isEn ? 'Stages Cleared' : 'Chặng đã xong'}
              </div>
              <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-slate-100">
                {summary.completedStageCount}
                <span className="text-sm text-slate-500">/{summary.totalStageCount}</span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-800" aria-hidden="true" />
            <div className="flex items-center gap-2">
              {confirmReset ? (
                <>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 whitespace-nowrap"
                  >
                    {isEn ? 'Confirm reset' : 'Xác nhận đặt lại'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap"
                  >
                    {isEn ? 'Cancel' : 'Hủy'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#060c1a] px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isEn ? 'Reset progress' : 'Đặt lại'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Continuous linear progress bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-300 transition-all duration-300"
            style={{ width: `${summary.percentComplete}%` }}
          />
        </div>
      </div>

      {/* Main Two-Zone Split Console: 2.5D Interactive Tree + Mission Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* Left: 2.5D Evolution Stage Map */}
        <div className="xl:col-span-8 space-y-3">
          <EvolutionTree25D
            summary={summary}
            selectedId={selectedId}
            onSelect={setSelectedId}
            isEn={isEn}
          />

          {/* Horizontal Quick Stage Selector Row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {summary.stages.map((st) => {
              const active = selectedId === st.stage.id;
              return (
                <button
                  key={st.stage.id}
                  type="button"
                  onClick={() => setSelectedId(st.stage.id)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-400/70 bg-[#101c33] text-slate-100'
                      : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                    <span className={st.completed ? 'text-emerald-400' : 'text-slate-500'}>
                      0{st.stage.order}
                    </span>
                    <span className={st.completed ? 'text-emerald-300' : 'text-slate-400'}>
                      {st.completedTaskCount}/{st.totalTaskCount}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-medium">
                    {isEn ? st.stage.shortTitleEn : st.stage.shortTitleVi}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedId('fungi_gate')}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                selectedId === 'fungi_gate'
                  ? 'border-emerald-400 bg-[#0c2220] text-emerald-100'
                  : summary.fungiUnlocked
                    ? 'border-emerald-500/40 bg-[#081d1a] text-emerald-200 hover:border-emerald-400/70'
                    : 'border-slate-800 bg-[#0A1224] text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                {summary.fungiUnlocked ? (
                  <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                )}
                <span>{summary.completedStageCount}/5</span>
              </div>
              <div className="mt-1 truncate text-xs font-medium">
                {isEn ? 'Fungi Gate' : 'Cổng Nấm'}
              </div>
            </button>
          </div>
        </div>

        {/* Right: Mission Inspector Panel */}
        <aside className="xl:col-span-4 rounded-xl border border-slate-800 bg-[#0A1224] p-5">
          {selectedStageStatus ? (
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  {isEn
                    ? selectedStageStatus.stage.eraLabelEn
                    : selectedStageStatus.stage.eraLabelVi}
                </span>
                <span className="font-mono tabular-nums text-emerald-300">
                  {selectedStageStatus.completed
                    ? isEn
                      ? 'Completed'
                      : 'Hoàn thành'
                    : `${selectedStageStatus.completedTaskCount}/${selectedStageStatus.totalTaskCount}`}
                </span>
              </div>

              <h3 className="mt-1.5 text-lg font-semibold text-slate-100">
                {isEn
                  ? selectedStageStatus.stage.titleEn
                  : selectedStageStatus.stage.titleVi}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {isEn
                  ? selectedStageStatus.stage.summaryEn
                  : selectedStageStatus.stage.summaryVi}
              </p>

              {/* Link to Fungi explanation */}
              <div className="mt-4 border-t border-slate-800 pt-3.5">
                <div className="text-xs font-medium text-emerald-400">
                  {isEn
                    ? 'Connection to fungal growth'
                    : 'Liên hệ tới cấu tạo & sinh trưởng nấm'}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {isEn
                    ? selectedStageStatus.stage.fungiLinkEn
                    : selectedStageStatus.stage.fungiLinkVi}
                </p>
              </div>

              {/* Tasks list */}
              <div className="mt-4 border-t border-slate-800 pt-4 space-y-4">
                <div className="text-xs font-medium text-slate-200">
                  {isEn ? 'Required practice tasks' : 'Nhiệm vụ thực hành bắt buộc'}
                </div>

                {selectedStageStatus.tasks.map((ts) => (
                  <div
                    key={ts.task.id}
                    className="space-y-2 border-b border-slate-800/80 pb-4 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-start gap-2.5">
                      {ts.completed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium ${
                            ts.completed ? 'text-emerald-200' : 'text-slate-100'
                          }`}
                        >
                          {isEn ? ts.task.titleEn : ts.task.titleVi}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {isEn ? ts.task.instructionEn : ts.task.instructionVi}
                        </p>

                        {/* Sub-event check status */}
                        {ts.task.requiredEvents.length > 1 && (
                          <div className="mt-2 space-y-1">
                            {ts.task.requiredEvents.map((ev) => {
                              const evDone = Boolean(summary.state.completedEvents[ev]);
                              const label = EVENT_SHORT_LABELS[ev];
                              return (
                                <div
                                  key={ev}
                                  className={`flex items-center gap-1.5 text-[11px] font-mono ${
                                    evDone ? 'text-emerald-300' : 'text-slate-500'
                                  }`}
                                >
                                  <span>{evDone ? '[x]' : '[ ]'}</span>
                                  <span>{isEn ? label.en : label.vi}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="mt-2.5">
                          <button
                            type="button"
                            onClick={() => onJumpToTask(ts.task)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-[#061224] px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/15 whitespace-nowrap"
                          >
                            {isEn ? ts.task.targetLabelEn : ts.task.targetLabelVi}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Fungi Gate Inspector */
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                {summary.fungiUnlocked ? (
                  <>
                    <Unlock className="h-4 w-4 text-emerald-400" />
                    <span className="text-emerald-300">
                      {isEn ? 'Gate Unlocked' : 'Đã mở khóa'}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-slate-400" />
                    <span>
                      {isEn
                        ? `Locked · ${summary.completedStageCount}/5 stages complete`
                        : `Đang khóa · ${summary.completedStageCount}/5 chặng hoàn tất`}
                    </span>
                  </>
                )}
              </div>

              <h3 className="mt-2 text-lg font-semibold text-slate-100">
                {isEn
                  ? 'Fungi Structure & Growth Lab (2.5D)'
                  : 'Phòng Lab Nấm & Sinh trưởng (2.5D)'}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {summary.fungiUnlocked
                  ? isEn
                    ? 'All five evolutionary prerequisites are complete. The Fungi Kingdom tab is now unlocked.'
                    : 'Bạn đã hoàn tất toàn bộ 5 chặng tiến hóa nền tảng. Tab Nấm hiện đã được mở khóa.'
                  : isEn
                    ? 'Finish every practice task in Stages 1–5 to unlock the 2.5D Fungi module covering hyphal tip growth, chitin walls, fruiting bodies, and environmental morphogenesis.'
                    : 'Hoàn tất toàn bộ nhiệm vụ thực hành ở 5 chặng để mở khóa Tab Nấm 2.5D (cấu tạo sợi nấm chitin, Spitzenkörper, thể quả và tác động của ẩm/nhiệt/CO₂).'}
              </p>

              <div className="mt-4 border-t border-slate-800 pt-3.5 space-y-2">
                {summary.stages.map((st) => (
                  <button
                    key={st.stage.id}
                    type="button"
                    onClick={() => setSelectedId(st.stage.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#060c1a] px-3 py-2 text-left text-xs transition-colors hover:border-slate-700"
                  >
                    <span className="flex items-center gap-2 text-slate-200">
                      {st.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                      )}
                      {isEn ? st.stage.titleEn : st.stage.titleVi}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {st.completedTaskCount}/{st.totalTaskCount}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-5">
                {summary.fungiUnlocked ? (
                  <button
                    type="button"
                    onClick={onOpenFungi}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-[#040814] transition-colors hover:bg-emerald-400"
                  >
                    {isEn ? 'Open Fungi 2.5D Tab' : 'Mở Tab Nấm 2.5D'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = summary.stages.find((s) => !s.completed);
                      if (next) setSelectedId(next.stage.id);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-emerald-500/40"
                  >
                    {isEn ? 'Continue next stage' : 'Tiếp tục chặng chưa xong'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
