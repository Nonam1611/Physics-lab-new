import { useState } from 'react';
import { ArrowUpRight, PlayCircle, RotateCw } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { NBodyLabId } from '../types';
import { runAllNBodyValidations, runNBodyValidation } from '../validation/NBodyValidator';

interface NBodyValidationConsoleProps {
  onNavigate: (path: string) => void;
}

export function NBodyValidationConsole({ onNavigate }: NBodyValidationConsoleProps) {
  const { lang, t } = useI18n();
  const [reports, setReports] = useState(() => runAllNBodyValidations());
  const [expandedId, setExpandedId] = useState<NBodyLabId>('orbital');

  const passedLabs = reports.filter((r) => r.overallStatus === 'PASSED').length;
  const totalAssertions = reports.reduce((s, r) => s + r.assertions.length, 0);
  const passedAssertions = reports.reduce(
    (s, r) => s + r.assertions.filter((a) => a.passed).length,
    0
  );
  const allPassed = passedLabs === reports.length && reports.length === 6;

  return (
    <section className="mt-6 space-y-6">
      <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.12em] uppercase text-muted-foreground">
            {t('nbody.validation.eyebrow')}
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium text-foreground">
            {t('nbody.validation.title')}
          </h2>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            {t('nbody.validation.lead')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 shrink-0">
          <dl className="grid grid-cols-3 gap-5">
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Labs Passed' : 'Lab đạt chuẩn'}
              </dt>
              <dd className={`font-mono text-xl font-semibold tabular ${allPassed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                {passedLabs} / {reports.length}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Assertions' : 'Tiêu chí'}
              </dt>
              <dd className="font-mono text-xl font-semibold tabular text-foreground">
                {passedAssertions} / {totalAssertions}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Gate Verdict' : 'Kết luận'}
              </dt>
              <dd className={`font-mono text-sm font-semibold pt-1 ${allPassed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                {allPassed ? '✓ PASSED' : '▲ FAILED'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => setReports(runAllNBodyValidations())}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-xs font-medium text-background hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <PlayCircle className="h-4 w-4" />
            {t('nbody.validation.runAll')}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-secondary/45 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">N-Body Module</th>
              <th className="px-4 py-3 font-medium text-center">Alpha</th>
              <th className="px-4 py-3 font-medium text-center">Beta</th>
              <th className="px-4 py-3 font-medium text-center">Stress Test</th>
              <th className="px-4 py-3 font-medium text-right">
                {lang === 'en' ? 'Max Rel. Error' : 'Sai số lớn nhất'}
              </th>
              <th className="px-4 py-3 font-medium text-right">Runtime</th>
              <th className="px-4 py-3 font-medium text-right">Verdict</th>
              <th className="px-4 py-3 text-right font-medium" />
            </tr>
          </thead>
          <tbody>
            {reports.map((rep) => (
              <tr
                key={rep.labId}
                onClick={() => setExpandedId(rep.labId)}
                className={`cursor-pointer border-t border-border/60 transition-colors hover:bg-secondary/35 ${
                  expandedId === rep.labId ? 'bg-secondary/45' : ''
                }`}
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  {lang === 'en' ? rep.titleEn : rep.titleVi}
                </td>
                <td className={`px-4 py-3 text-center font-mono ${rep.alphaPassed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                  {rep.alphaPassed ? '✓ PASS' : '✕ FAIL'}
                </td>
                <td className={`px-4 py-3 text-center font-mono ${rep.betaPassed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                  {rep.betaPassed ? '✓ PASS' : '✕ FAIL'}
                </td>
                <td className={`px-4 py-3 text-center font-mono ${rep.stressPassed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                  {rep.stressPassed ? '✓ PASS' : '✕ FAIL'}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular">
                  {rep.maxRelError.toExponential(2)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular text-muted-foreground">
                  {rep.durationMs.toFixed(1)} ms
                </td>
                <td className={`px-4 py-3 text-right font-mono font-semibold ${rep.overallStatus === 'PASSED' ? 'text-lab-normal' : 'text-lab-accel'}`}>
                  {rep.overallStatus}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = runNBodyValidation(rep.labId);
                        setReports((prev) => prev.map((r) => (r.labId === rep.labId ? next : r)));
                        setExpandedId(rep.labId);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] hover:bg-secondary"
                    >
                      <RotateCw className="h-3 w-3" />
                      {lang === 'en' ? 'Re-run' : 'Chạy lại'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate(`/nbody/${rep.labId}`);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] hover:bg-secondary"
                    >
                      Lab
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(() => {
        const active = reports.find((r) => r.labId === expandedId) ?? reports[0];
        return (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h3 className="font-display text-lg font-medium text-foreground">
              {lang === 'en' ? active.titleEn : active.titleVi}
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Gate</th>
                    <th className="py-2 pr-3 font-medium">Check</th>
                    <th className="py-2 pr-3 font-medium">Law / Rule</th>
                    <th className="py-2 pr-3 font-medium text-right">Expected</th>
                    <th className="py-2 pr-3 font-medium text-right">Actual</th>
                    <th className="py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {active.assertions.map((a) => (
                    <tr key={a.id} className="border-t border-border/60">
                      <td className="py-2.5 pr-3 font-mono uppercase text-muted-foreground">{a.gate}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-foreground">{lang === 'en' ? a.nameEn : a.nameVi}</div>
                        <div className="text-[11px] text-muted-foreground">{a.detail}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">{a.formulaOrRule}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular">{a.expected.toFixed(4)} {a.unit}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular">{a.actual.toFixed(4)} {a.unit}</td>
                      <td className={`py-2.5 text-right font-mono font-medium ${a.passed ? 'text-lab-normal' : 'text-lab-accel'}`}>
                        {a.passed ? '✓ PASS' : '✕ FAIL'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
