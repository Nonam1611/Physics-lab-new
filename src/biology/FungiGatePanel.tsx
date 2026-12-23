import { ArrowRight, CheckCircle2, Circle, Lock } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { EvolutionStageId } from './evolutionCatalog';
import type { EvolutionSummary } from './evolutionStore';
import { FungiWorkspace } from './FungiWorkspace';

interface FungiGatePanelProps {
  summary: EvolutionSummary;
  onGoToEvolution: (focusStageId?: EvolutionStageId) => void;
}

export function FungiGatePanel({ summary, onGoToEvolution }: FungiGatePanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  if (summary.fungiUnlocked) {
    return <FungiWorkspace onGoToEvolution={() => onGoToEvolution()} />;
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-800 bg-[#0A1224] p-6 sm:p-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400 font-mono tabular-nums">
              {summary.completedStageCount}/5 {isEn ? 'stages complete' : 'chặng hoàn tất'} · {summary.percentComplete}%
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-100">
              {isEn
                ? 'Fungi Kingdom Tab Is Locked'
                : 'Tab Nấm Hiện Đang Khóa'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              {isEn
                ? 'Complete all practical tasks in the Evolution tab to unlock the 2.5D Fungi structure and growth lab.'
                : 'Hãy hoàn thành toàn bộ các nhiệm vụ thực hành trong Tab Evolution để mở khóa hệ thống cấu tạo & sinh trưởng nấm 2.5D.'}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-2 border-t border-slate-800 pt-5">
          {summary.stages.map((st) => (
            <div
              key={st.stage.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#060c1a] px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2.5 text-slate-200">
                {st.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-600 shrink-0" />
                )}
                <span>{isEn ? st.stage.titleEn : st.stage.titleVi}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {st.completedTaskCount}/{st.totalTaskCount}
                </span>
                {!st.completed && (
                  <button
                    type="button"
                    onClick={() => onGoToEvolution(st.stage.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-500/40"
                  >
                    {isEn ? 'View' : 'Xem'}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => onGoToEvolution()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-[#040814] transition-colors hover:bg-emerald-400"
          >
            {isEn ? 'Open Evolution Tab' : 'Đi tới Tab Evolution'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
