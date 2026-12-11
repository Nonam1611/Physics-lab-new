import { useState } from 'react';
import { ArrowUpRight, PlayCircle, RotateCw } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { MechanicsLabId } from '../types';
import { runAllMechanicsValidations, runLabValidation } from '../validation/mechanicsValidator';

interface MechanicsValidationConsoleProps {
  onNavigate: (path: string) => void;
}

export function MechanicsValidationConsole({ onNavigate }: MechanicsValidationConsoleProps) {
  const { lang, t } = useI18n();
  const [reports, setReports] = useState(() => runAllMechanicsValidations());
  const [expandedId, setExpandedId] = useState<MechanicsLabId>('projectile');

  const passedLabs = reports.filter((r) => r.overallStatus === 'PASSED').length;
  const totalAssertions = reports.reduce((sum, r) => sum + r.assertions.length, 0);
  const passedAssertions = reports.reduce(
    (sum, r) => sum + r.assertions.filter((a) => a.passed).length,
    0
  );
  const allPassed = passedLabs === reports.length && reports.length === 5;

  const rerunAll = () => {
    setReports(runAllMechanicsValidations());
  };

  const rerunOne = (labId: MechanicsLabId) => {
    const next = runLabValidation(labId);
    setReports((prev) => prev.map((r) => (r.labId === labId ? next : r)));
  };

  return (
    <section className="mt-6 space-y-6">
      {/* Summary Header Card */}
      <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.12em] uppercase text-muted-foreground">
            {t('mechanics.validation.eyebrow')}
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium text-foreground">
            {t('mechanics.validation.title')}
          </h2>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            {t('mechanics.validation.lead')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 shrink-0">
          <dl className="grid grid-cols-3 gap-5">
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Suites Passed' : 'Lab đạt chuẩn'}
              </dt>
              <dd
                className={`font-mono text-xl font-semibold tabular ${
                  allPassed ? 'text-lab-normal' : 'text-lab-force'
                }`}
              >
                {passedLabs} / {reports.length}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Assertions' : 'Tiêu chí kiểm định'}
              </dt>
              <dd className="font-mono text-xl font-semibold tabular text-foreground">
                {passedAssertions} / {totalAssertions}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Gate Verdict' : 'Kết luận'}
              </dt>
              <dd
                className={`font-mono text-sm font-semibold pt-1 ${
                  allPassed ? 'text-lab-normal' : 'text-lab-force'
                }`}
              >
                {allPassed ? '✓ PASSED' : '▲ FAILED'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={rerunAll}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-xs font-medium text-background transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <PlayCircle className="h-4 w-4" />
            {t('mechanics.validation.runAll')}
          </button>
        </div>
      </div>

      {/* Per-Lab Matrix Summary Table */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-secondary/45 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">
                {lang === 'en' ? 'Mechanics Lab' : 'Phòng thí nghiệm'}
              </th>
              <th className="px-4 py-3 font-medium text-center">Alpha</th>
              <th className="px-4 py-3 font-medium text-center">Beta</th>
              <th className="px-4 py-3 font-medium text-center">Stress Test</th>
              <th className="px-4 py-3 font-medium text-right">
                {lang === 'en' ? 'Max Rel. Error' : 'Sai số lớn nhất'}
              </th>
              <th className="px-4 py-3 font-medium text-right">
                {lang === 'en' ? 'Runtime' : 'Thời gian'}
              </th>
              <th className="px-4 py-3 font-medium text-right">
                {lang === 'en' ? 'Overall' : 'Trạng thái'}
              </th>
              <th className="px-4 py-3 font-medium text-right">
                {lang === 'en' ? 'Actions' : 'Thao tác'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {reports.map((rep) => {
              const isSelected = expandedId === rep.labId;
              return (
                <tr
                  key={rep.labId}
                  onClick={() => setExpandedId(rep.labId)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-foreground">
                    {lang === 'en' ? rep.titleEn : rep.titleVi}
                  </td>
                  <td
                    className={`px-4 py-3 text-center font-mono font-semibold ${
                      rep.alphaPassed ? 'text-lab-normal' : 'text-lab-force'
                    }`}
                  >
                    {rep.alphaPassed ? '✓ PASS' : '▲ FAIL'}
                  </td>
                  <td
                    className={`px-4 py-3 text-center font-mono font-semibold ${
                      rep.betaPassed ? 'text-lab-normal' : 'text-lab-force'
                    }`}
                  >
                    {rep.betaPassed ? '✓ PASS' : '▲ FAIL'}
                  </td>
                  <td
                    className={`px-4 py-3 text-center font-mono font-semibold ${
                      rep.stressPassed ? 'text-lab-normal' : 'text-lab-force'
                    }`}
                  >
                    {rep.stressPassed ? '✓ PASS' : '▲ FAIL'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular text-muted-foreground">
                    {(rep.maxRelError * 100).toFixed(4)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular text-muted-foreground">
                    {rep.durationMs.toFixed(1)} ms
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono font-semibold ${
                      rep.overallStatus === 'PASSED' ? 'text-lab-normal' : 'text-lab-force'
                    }`}
                  >
                    {rep.overallStatus === 'PASSED' ? '✓ PASSED' : '▲ FAILED'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          rerunOne(rep.labId);
                        }}
                        title={lang === 'en' ? 'Re-run suite' : 'Chạy lại'}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap"
                      >
                        <RotateCw className="h-3 w-3" />
                        {lang === 'en' ? 'Re-run' : 'Chạy lại'}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(`/mechanics/${rep.labId}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap"
                      >
                        Lab
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected Lab Detailed Assertions */}
      {reports
        .filter((r) => r.labId === expandedId)
        .map((rep) => (
          <div key={rep.labId} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border/70">
              <div>
                <h3 className="font-display text-lg font-medium text-foreground">
                  {lang === 'en' ? rep.titleEn : rep.titleVi} —{' '}
                  {lang === 'en' ? 'Detailed Assertion Log' : 'Chi tiết các bước kiểm định'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Marked PASSED strictly when all Alpha, Beta, and Stress checks satisfy tolerance.'
                    : 'Chỉ đánh dấu PASSED khi tất cả kiểm tra Alpha, Beta và Stress Test đạt ngưỡng sai số.'}
                </p>
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  rep.overallStatus === 'PASSED' ? 'text-lab-normal' : 'text-lab-force'
                }`}
              >
                {rep.overallStatus === 'PASSED' ? '✓ PASSED' : '▲ FAILED'}
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="pb-2.5 pr-4 font-medium">Gate</th>
                    <th className="pb-2.5 pr-4 font-medium">
                      {lang === 'en' ? 'Assertion' : 'Tiêu chí'}
                    </th>
                    <th className="pb-2.5 pr-4 font-medium">
                      {lang === 'en' ? 'Formula / Invariant' : 'Công thức / Bất biến'}
                    </th>
                    <th className="pb-2.5 pr-4 font-medium text-right">
                      {lang === 'en' ? 'Expected' : 'Kỳ vọng'}
                    </th>
                    <th className="pb-2.5 pr-4 font-medium text-right">
                      {lang === 'en' ? 'Actual' : 'Thực tế'}
                    </th>
                    <th className="pb-2.5 pr-4 font-medium text-right">
                      {lang === 'en' ? 'Rel. Error / Tol' : 'Sai số / Ngưỡng'}
                    </th>
                    <th className="pb-2.5 font-medium text-right">
                      {lang === 'en' ? 'Result' : 'Kết quả'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {rep.assertions.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-4 font-mono text-[11px] uppercase text-muted-foreground">
                        {a.level}
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-foreground">
                          {lang === 'en' ? a.nameEn : a.nameVi}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{a.detail}</div>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                        {a.formulaOrRule}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular">
                        {a.expected.toFixed(4)} {a.unit}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular">
                        {a.actual.toFixed(4)} {a.unit}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular text-muted-foreground">
                        {(a.relError * 100).toFixed(4)}% ≤ {(a.tol * 100).toFixed(4)}%
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono font-semibold ${
                          a.passed ? 'text-lab-normal' : 'text-lab-force'
                        }`}
                      >
                        {a.passed ? '✓ PASSED' : '▲ FAILED'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
    </section>
  );
}
