import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { QUARK_SCIENTIFIC_REFERENCES } from '../data/quarkData';
import { runQuarkValidationSuite } from '../validation/quarkValidationSuite';
import type { QuarkValidationCaseResult } from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';

interface QuarkValidationViewProps {
  lang: 'vi' | 'en';
}

export function QuarkValidationView({ lang }: QuarkValidationViewProps) {
  const isEn = lang === 'en';
  const [runCounter, setRunCounter] = useState(0);
  const [catFilter, setCatFilter] = useState<
    'all' | QuarkValidationCaseResult['category']
  >('all');

  const report = useMemo(() => {
    void runCounter;
    return runQuarkValidationSuite();
  }, [runCounter]);

  const filteredCases = useMemo(() => {
    if (catFilter === 'all') return report.cases;
    return report.cases.filter((c) => c.category === catFilter);
  }, [report.cases, catFilter]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quark-qcd-validation-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold text-cyan-100">
                {isEn
                  ? 'QP-09 · Quark & QCD Scientific Validation Suite'
                  : 'QP-09 · Hệ thống Kiểm chứng Khoa học Quark & QCD'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400 font-mono">
              {report.dataVersion} · {report.passedCases}/{report.totalCases} PASS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg border px-3 py-1 font-mono text-xs font-bold ${
                report.overallStatus === 'PASS'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              {report.overallStatus} ({report.passedCases}/{report.totalCases})
            </span>

            <button
              type="button"
              onClick={() => setRunCounter((c) => c + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-1.5 text-xs text-cyan-200 hover:border-cyan-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isEn ? 'Re-run Suite' : 'Chạy lại'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-[#040814] hover:bg-cyan-300"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isEn ? 'Export JSON' : 'Xuất JSON'}</span>
            </button>
          </div>
        </div>

        {/* Scientific Status Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cyan-500/15 pt-3 text-[11px] text-slate-300">
          <span className="text-slate-400">
            {isEn ? 'Scientific Classifications:' : 'Phân loại Khoa học:'}
          </span>
          <QuarkStatusBadge status="REFERENCE" />
          <QuarkStatusBadge status="COMPUTED" />
          <QuarkStatusBadge status="APPROXIMATE" />
          <QuarkStatusBadge status="CONCEPTUAL" />
          <QuarkStatusBadge status="UNVALIDATED" />
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: isEn ? 'All Checks' : 'Tất cả' },
            { id: 'quark_data', label: isEn ? 'Quark Data' : 'Dữ liệu Quark' },
            { id: 'hadron_composition', label: isEn ? 'Hadrons' : 'Cấu trúc Hadron' },
            { id: 'qcd_color', label: isEn ? 'QCD & Color' : 'Màu & QCD' },
            { id: 'conservation', label: isEn ? 'Conservation' : 'Bảo toàn' },
            { id: 'units_provenance', label: isEn ? 'Units & Provenance' : 'Đơn vị & Nguồn' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCatFilter(tab.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
              catFilter === tab.id
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100 font-semibold'
                : 'border-cyan-500/20 bg-[#0A1224] text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Validation Case Rows */}
      <div className="space-y-2.5">
        {filteredCases.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-cyan-500/20 bg-[#0A1224]/90 p-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {c.status === 'PASS' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                )}
                <h3 className="text-sm font-semibold text-slate-100">
                  {isEn ? c.name.en : c.name.vi}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <QuarkStatusBadge status={c.scientificStatus} />
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    c.status === 'PASS'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {c.status}
                </span>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3 font-mono text-[11px]">
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Input</div>
                <div className="text-slate-200">{c.inputSummary}</div>
              </div>
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Expected</div>
                <div className="text-emerald-300">{c.expectedSummary}</div>
              </div>
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Actual</div>
                <div className="text-cyan-200">{c.actualSummary}</div>
              </div>
            </div>

            <p className="mt-2 text-xs text-slate-300">
              {isEn ? c.errorAnalysis.en : c.errorAnalysis.vi}
            </p>
          </div>
        ))}
      </div>

      {/* Scientific References Bibliography */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-cyan-300" />
          <h3 className="text-sm font-semibold text-cyan-100">
            {isEn ? 'Authoritative Scientific References' : 'Tài liệu Tham khảo Khoa học Chính thức'}
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {QUARK_SCIENTIFIC_REFERENCES.map((ref) => (
            <div
              key={ref.id}
              className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-cyan-200">
                  {ref.code} ({ref.year})
                </span>
                <span className="font-mono text-[10px] text-slate-400">{ref.identifier}</span>
              </div>
              <div className="mt-1 font-medium text-slate-100">{ref.title}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {ref.organization} · {isEn ? ref.scope.en : ref.scope.vi}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
