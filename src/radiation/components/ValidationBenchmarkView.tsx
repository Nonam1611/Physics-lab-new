import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, ShieldCheck, XCircle } from 'lucide-react';
import { runR04ValidationSuite } from '../validation/validationSuite';
import type { ValidationSuiteReport, ValidationTestCaseResult } from '../types';

interface ValidationBenchmarkViewProps {
  lang: 'vi' | 'en';
}

export function ValidationBenchmarkView({ lang }: ValidationBenchmarkViewProps) {
  const isEn = lang === 'en';
  const [report, setReport] = useState<ValidationSuiteReport | null>(null);
  const [running, setRunning] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'scientific' | 'numerical' | 'physics_case'>('all');

  const executeSuite = () => {
    setRunning(true);
    window.setTimeout(() => {
      const next = runR04ValidationSuite();
      setReport(next);
      setRunning(false);
    }, 30);
  };

  useEffect(() => {
    executeSuite();
  }, []);

  const filteredCases: ValidationTestCaseResult[] = report
    ? report.cases.filter((c) => (categoryFilter === 'all' ? true : c.category === categoryFilter))
    : [];

  const exportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `r04_validation_report_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="font-mono text-xs text-cyan-400">
            R04-D · {isEn ? 'VALIDATION & BENCHMARK SUITE' : 'KIỂM CHỨNG KHOA HỌC & BENCHMARK'}
          </div>
          <h2 className="mt-1 font-display text-2xl font-medium text-cyan-50">
            {isEn
              ? 'Scientific, Numerical & 8-Case Physics Verification'
              : 'Kiểm chứng Khoa học, Độ ổn định Số & 8 Kịch bản Vật lý'}
          </h2>
          <p className="mt-1 text-[13px] text-slate-300">
            {isEn
              ? 'Executes live solver runs in your browser against NIST XCOM, ASTAR, ESTAR, NCNR, and Beer–Lambert / Klein–Nishina analytical limits. Status is never hardcoded.'
              : 'Chạy kiểm thử trực tiếp trên bộ giải để đối chiếu với bảng chuẩn NIST XCOM, ASTAR, ESTAR, NCNR và nghiệm giải tích Beer–Lambert / Klein–Nishina.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={executeSuite}
            disabled={running}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? (isEn ? 'Running…' : 'Đang chạy…') : isEn ? 'Run Validation Suite' : 'Chạy kiểm chứng'}</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-[#040814] px-3.5 text-xs font-medium text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      {running && !report && (
        <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-8 text-center text-sm text-cyan-200">
          {isEn ? 'Executing R04 physics and Monte Carlo benchmark suite…' : 'Đang chạy bộ kiểm thử vật lý & Monte Carlo R04…'}
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="text-xs text-slate-400">{isEn ? 'Overall Suite Status' : 'Trạng thái tổng thể'}</div>
              <div className="mt-1.5 flex items-center gap-2 font-mono text-2xl font-semibold">
                {report.overallStatus === 'PASS' ? (
                  <>
                    <ShieldCheck className="h-6 w-6 text-emerald-400" />
                    <span className="text-emerald-300">PASS</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-6 w-6 text-rose-400" />
                    <span className="text-rose-300">FAIL</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="text-xs text-slate-400">{isEn ? 'Passed / Total' : 'Đạt / Tổng số'}</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-cyan-200 tabular-nums">
                {report.passedCases} / {report.totalCases}
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="text-xs text-slate-400">{isEn ? 'Dataset Version' : 'Phiên bản dữ liệu'}</div>
              <div className="mt-1.5 truncate font-mono text-xs font-medium text-slate-200">
                {report.dataVersion}
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="text-xs text-slate-400">{isEn ? 'Executed At' : 'Thời điểm chạy'}</div>
              <div className="mt-1.5 font-mono text-xs text-slate-300 tabular-nums">
                {new Date(report.executedAtIso).toLocaleString(isEn ? 'en-US' : 'vi-VN')}
              </div>
            </div>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', isEn ? `All (${report.totalCases})` : `Tất cả (${report.totalCases})`],
                ['scientific', isEn ? 'Scientific Validation (4)' : 'Kiểm chứng Khoa học (4)'],
                ['numerical', isEn ? 'Numerical & Seed (2)' : 'Độ ổn định Số & Seed (2)'],
                ['physics_case', isEn ? '8 Physics Test Cases (8)' : '8 Test Cases Vật lý (8)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryFilter === key
                    ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                    : 'border-cyan-500/20 bg-[#0A1224] text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Benchmark Cases List */}
          <div className="space-y-3">
            {filteredCases.map((tc) => (
              <div
                key={tc.id}
                className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
                      <span>{tc.category.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tc.modelFidelity}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300">{tc.scientificStatus}</span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-medium text-cyan-50">
                      {isEn ? tc.name.en : tc.name.vi}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                    {tc.relativeErrorPct !== null && (
                      <span className="text-slate-300 tabular-nums">
                        err = {tc.relativeErrorPct.toFixed(3)}%
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold ${
                        tc.status === 'PASS'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {tc.status === 'PASS' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      <span>{tc.status}</span>
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 border-t border-cyan-500/15 pt-3 text-xs md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-400">
                        {isEn ? 'Input Conditions: ' : 'Điều kiện đầu vào: '}
                      </span>
                      <span className="font-mono text-slate-200">{tc.inputConditions}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-400">
                        {isEn ? 'Expected Behavior: ' : 'Hành vi kỳ vọng: '}
                      </span>
                      <span className="text-slate-300">
                        {isEn ? tc.expectedBehavior.en : tc.expectedBehavior.vi}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-400">
                        {isEn ? 'Actual Result: ' : 'Kết quả thực tế: '}
                      </span>
                      <span className="font-mono text-cyan-200">{tc.actualResult}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-400">
                        {isEn ? 'Error Analysis: ' : 'Phân tích sai số: '}
                      </span>
                      <span className="text-slate-300">
                        {isEn ? tc.errorAnalysis.en : tc.errorAnalysis.vi}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
