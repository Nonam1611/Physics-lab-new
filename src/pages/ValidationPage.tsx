import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, MODELS_CATALOG } from '../data/catalog';
import { useI18n } from '../i18n/translations';
import { MechanicsValidationConsole } from '../mechanics/components/MechanicsValidationConsole';
import { getDefaultParams, getSimDefinition } from '../physics/models';

interface ValidationPageProps {
  onNavigate: (path: string) => void;
  initialView?: 'models' | 'mechanics';
}

export function ValidationPage({ onNavigate, initialView = 'models' }: ValidationPageProps) {
  const { lang, t } = useI18n();
  const [view, setView] = useState<'models' | 'mechanics'>(initialView);
  const [catFilter, setCatFilter] = useState<string>('ALL');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const rows = useMemo(() => {
    return MODELS_CATALOG.map((item) => {
      const def = getSimDefinition(item.id);
      const out = def.compute(getDefaultParams(def));
      const allPassed = out.checks.every((c) => c.passed);
      const maxErr = out.checks.reduce((m, c) => Math.max(m, c.relError), 0);
      return {
        item,
        checks: out.checks,
        allPassed,
        maxErr,
      };
    });
  }, []);

  const filtered = rows.filter(
    (r) => catFilter === 'ALL' || r.item.category === catFilter
  );
  const passedCount = rows.filter((r) => r.allPassed).length;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10 pb-16">
      <div className="flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
            {view === 'mechanics' ? t('mechanics.validation.eyebrow') : t('validation.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
            {view === 'mechanics'
              ? t('mechanics.validation.title')
              : t('validation.title', { count: MODELS_CATALOG.length })}
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
            {view === 'mechanics' ? t('mechanics.validation.lead') : t('validation.lead')}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-6 shrink-0">
          <div>
            <dt className="font-mono text-2xl font-medium tabular text-lab-normal">
              {passedCount} / {rows.length}
            </dt>
            <dd className="text-xs text-muted-foreground">
              {lang === 'en' ? 'Models verified' : 'Mô hình đạt kiểm chứng'}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-2xl font-medium tabular text-foreground">SI</dt>
            <dd className="text-xs text-muted-foreground">
              {lang === 'en' ? 'Dimensional audit' : 'Chuẩn thứ nguyên'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Console Switcher */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-secondary/50 p-1">
          <button
            type="button"
            onClick={() => {
              setView('models');
              onNavigate('/validation');
            }}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'models'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {lang === 'en'
              ? `${MODELS_CATALOG.length} Physics Models`
              : `${MODELS_CATALOG.length} Mô hình Vật lý`}
          </button>
          <button
            type="button"
            onClick={() => {
              setView('mechanics');
              onNavigate('/validation/mechanics');
            }}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'mechanics'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {lang === 'en'
              ? 'P1 Mechanics Validation Console'
              : 'Validation Console · Mechanics Lab'}
          </button>
        </div>
      </div>

      {view === 'mechanics' ? (
        <MechanicsValidationConsole onNavigate={onNavigate} />
      ) : (
        <>
          {/* Category filter */}
          <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/50 p-1.5">
            <button
              type="button"
              onClick={() => setCatFilter('ALL')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                catFilter === 'ALL'
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('browser.all')}
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.vi}
                type="button"
                onClick={() => setCatFilter(c.vi)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  catFilter === c.vi
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {lang === 'en' ? c.en : c.vi}
              </button>
            ))}
          </div>

          <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-mono font-medium">#</th>
                  <th className="px-4 py-3 font-medium">{t('nav.models')}</th>
                  <th className="px-4 py-3 font-medium">{t('sim.formulas')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('sim.analytical')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('sim.numerical')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('sim.relError')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('sim.status')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ item, checks, allPassed, maxErr }) => {
                  const primary = checks[0];
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onNavigate(`/sims/${item.id}`)}
                      className="cursor-pointer border-t border-border/60 transition-colors hover:bg-secondary/35"
                    >
                      <td className="px-4 py-3 font-mono tabular text-muted-foreground">
                        {item.index}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {lang === 'en' ? item.nameEn : item.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {lang === 'en' ? item.categoryEn : item.category}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                        {primary ? primary.formula : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular">
                        {primary ? `${primary.analytic.toFixed(2)} ${primary.unit}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular">
                        {primary ? `${primary.numeric.toFixed(2)} ${primary.unit}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular">
                        {(maxErr * 100).toFixed(2)}%
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-medium ${
                          allPassed ? 'text-lab-normal' : 'text-lab-force'
                        }`}
                      >
                        {allPassed ? `✓ ${t('sim.pass')}` : `▲ ${t('sim.warn')}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
