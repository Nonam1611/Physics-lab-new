import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { P3ChartSpec } from '../../../chemistry/interactionStudio/p3/types';
import type {
  ChemicalReactionModel,
  P4SimulationResult,
} from '../../../chemistry/interactionStudio/p4/types';
import { PrecisionSvgChart } from '../p3/PrecisionSvgChart';

interface P4AnalysisPanelProps {
  reaction: ChemicalReactionModel;
  simulation: P4SimulationResult;
  executionMode: 'worker' | 'cache' | 'sync_fallback';
}

export function P4AnalysisPanel({
  reaction,
  simulation,
  executionMode,
}: P4AnalysisPanelProps) {
  return (
    <div className="space-y-4 text-xs">
      {/* 1. Calculated SI KPIs */}
      <section className="space-y-2">
        <div className="flex items-center justify-between border-b border-cyan-500/15 pb-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Kết quả Định lượng (SI)
          </span>
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
            {executionMode === 'worker'
              ? 'Web Worker'
              : executionMode === 'cache'
                ? 'Bộ nhớ đệm'
                : 'Đồng bộ'}{' '}
            · {simulation.computeDurationMs.toFixed(1)} ms
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {simulation.outputs.map((out) => (
            <div
              key={out.key}
              className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-mono text-cyan-300">{out.symbol}</span>
                <span className="font-mono text-slate-500">{out.basis}</span>
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-cyan-50 tabular-nums">
                {out.value}{' '}
                <span className="text-[11px] font-normal text-slate-400">{out.unit}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">{out.nameVi}</div>
              <div className="mt-1 text-[10px] text-slate-400">{out.assumptionsVi}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Interactive Precision SVG Charts */}
      {simulation.charts.length > 0 && (
        <section className="space-y-3">
          {simulation.charts.map((chart) => (
            <PrecisionSvgChart key={chart.id} chart={chart as unknown as P3ChartSpec} />
          ))}
        </section>
      )}

      {/* 3. Atom Mapping & Bond Transformations */}
      {(reaction.atomMapping.length > 0 || reaction.bondTransformations.length > 0) && (
        <section className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Ánh xạ Nguyên tử &amp; Biến đổi Liên kết
          </div>

          {reaction.bondTransformations.length > 0 && (
            <div className="space-y-1.5">
              {reaction.bondTransformations.map((bt) => (
                <div
                  key={bt.id}
                  className="rounded border border-cyan-500/15 bg-[#0A1224] px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-cyan-100">{bt.bondLabel}</span>
                    <span
                      className={
                        bt.provenance === 'DOCUMENTED'
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }
                    >
                      {bt.changeType} · {bt.provenance}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{bt.explanationVi}</p>
                </div>
              ))}
            </div>
          )}

          {reaction.atomMapping.length > 0 && (
            <div className="space-y-1 pt-1">
              <div className="font-mono text-[10px] text-slate-400">Theo dõi nguyên tử:</div>
              {reaction.atomMapping.map((am) => (
                <div
                  key={am.mappingId}
                  className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono text-cyan-200">
                    {am.reactantAtomLabel} → {am.productAtomLabel}
                  </span>
                  <span className="text-slate-400"> · {am.roleNote}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Observable Phenomena */}
      <section className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
          Hiện tượng Quan sát được &amp; Dữ liệu Vật liệu
        </div>
        {simulation.observations.map((obs) => (
          <div
            key={obs.id}
            className="rounded border border-cyan-500/15 bg-[#0A1224] px-2.5 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-cyan-50">{obs.titleVi}</span>
              <span className="font-mono text-[10px] text-slate-400">{obs.basis}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-300">{obs.expectedDescriptionVi}</p>
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              Điều kiện: {obs.relevantModelState} · Nguồn: {obs.dataSource}
            </div>
          </div>
        ))}
      </section>

      {/* 5. Numerical Solver & Conservation Diagnostics */}
      <section className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Kiểm định Số học &amp; Bảo toàn
          </span>
          <span
            className={`inline-flex items-center gap-1 font-mono text-[10px] ${
              simulation.solverDiagnostics.converged ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {simulation.solverDiagnostics.converged ? (
              <CheckCircle2 className="h-3 w-3 shrink-0" />
            ) : (
              <XCircle className="h-3 w-3 shrink-0" />
            )}
            <span>{simulation.solverDiagnostics.converged ? 'HỘI TỤ' : 'CHƯA HỘI TỤ'}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
          <div className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Thuật toán</div>
            <div className="text-cyan-100 truncate" title={simulation.solverDiagnostics.methodUsed}>
              {simulation.solverDiagnostics.methodUsed}
            </div>
          </div>
          <div className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Sai số bảo toàn khối lượng</div>
            <div className="text-emerald-300">
              {simulation.solverDiagnostics.massConservationError.toExponential(2)}
            </div>
          </div>
          <div className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Sai số bảo toàn điện tích</div>
            <div className="text-emerald-300">
              {simulation.solverDiagnostics.chargeConservationError.toExponential(2)}
            </div>
          </div>
          <div className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Nồng độ không âm</div>
            <div className="text-emerald-300">
              {simulation.solverDiagnostics.nonNegativeConcentrations ? 'ĐẠT (≥ 0)' : 'LỖI'}
            </div>
          </div>
        </div>

        <div className="space-y-1 pt-1">
          {simulation.validationReport.checks.map((chk) => (
            <div
              key={chk.checkId}
              className="flex items-start gap-2 rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5"
            >
              {chk.status === 'PASSED' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              ) : chk.status === 'WARNING' ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
              )}
              <div>
                <div className="font-medium text-slate-200">{chk.labelVi}</div>
                <div className="text-[11px] text-slate-400">{chk.detailVi}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Assumptions & Model Limitations */}
      <section className="rounded-lg border border-amber-400/30 bg-[#040814] p-3 space-y-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>Giả thiết &amp; Giới hạn Mô hình Khoa học</span>
        </div>
        <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-300">
          {simulation.assumptionsVi.map((a, idx) => (
            <li key={`a_${idx}`}>{a}</li>
          ))}
        </ul>
        <div className="border-t border-amber-400/20 pt-2">
          <div className="font-mono text-[10px] text-amber-200">Giới hạn đã công bố:</div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-400">
            {simulation.limitationsVi.map((lim, idx) => (
              <li key={`l_${idx}`}>{lim}</li>
            ))}
          </ul>
        </div>
        <div className="border-t border-cyan-500/15 pt-1.5 font-mono text-[10px] text-slate-400">
          Tham chiếu: {reaction.scientificReferences.join(' · ')}
        </div>
      </section>
    </div>
  );
}
