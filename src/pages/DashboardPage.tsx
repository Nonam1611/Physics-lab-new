import { useMemo } from 'react';
import { CATEGORIES, MODELS_CATALOG } from '../data/catalog';
import { useI18n } from '../i18n/translations';
import { ModelBrowser, ModelCard } from '../components/ModelBrowser';
import { loadRecentModels } from '../store/notebookStore';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { lang, t } = useI18n();
  const recentModels = useMemo(() => {
    const recentIds = loadRecentModels();
    return recentIds
      .map((id) => MODELS_CATALOG.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-6 pt-12">
      <div className="flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
            {t('dash.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3rem)] font-medium leading-tight text-foreground">
            {t('dash.title')}
          </h1>
          <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-muted-foreground">
            {t('dash.lead')}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-6 border-t border-border pt-4 md:border-t-0 md:pt-0">
          <div>
            <dt className="font-mono text-2xl font-medium tabular text-foreground">
              {MODELS_CATALOG.length}
            </dt>
            <dd className="text-xs text-muted-foreground">{t('dash.stat.models')}</dd>
          </div>
          <div>
            <dt className="font-mono text-2xl font-medium tabular text-foreground">
              {CATEGORIES.length}
            </dt>
            <dd className="text-xs text-muted-foreground">{t('dash.stat.groups')}</dd>
          </div>
          <div>
            <dt className="font-mono text-2xl font-medium tabular text-foreground">SI</dt>
            <dd className="text-xs text-muted-foreground">{t('dash.stat.units')}</dd>
          </div>
        </dl>
      </div>

      {/* Quick workspace cards */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <a
          href="#/graphs"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/graphs');
          }}
          className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-foreground/30"
        >
          <p className="font-mono text-xs text-muted-foreground">10 tools · G01–G10</p>
          <h2 className="mt-2 font-display text-xl font-medium text-foreground">
            {t('nav.graphs')}
          </h2>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {t('graphs.lead')}
          </p>
        </a>

        <a
          href="#/validation"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/validation');
          }}
          className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-foreground/30"
        >
          <p className="font-mono text-xs text-muted-foreground">
            {MODELS_CATALOG.length} {t('dash.stat.models')} · SI
          </p>
          <h2 className="mt-2 font-display text-xl font-medium text-foreground">
            {t('grid.checkTitle')}
          </h2>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {t('dash.checkLead')}
          </p>
        </a>

        <a
          href="#/chemistry"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/chemistry');
          }}
          className="rounded-2xl border border-cyan-500/30 bg-[#070E1F] p-5 text-slate-100 transition-colors hover:border-cyan-400/70"
        >
          <p className="font-mono text-xs text-cyan-400">3D Studio · VSEPR · 118 elements</p>
          <h2 className="mt-2 font-display text-xl font-medium text-cyan-50">
            {t('nav.chemistry')}
          </h2>
          <p className="mt-1.5 text-[13px] text-slate-400">
            {lang === 'en'
              ? 'Open the neon dark navy Chemistry Lab Dashboard: 3D molecules, atoms, orbitals & reactions.'
              : 'Mở ChemLab Dashboard nền xanh đen neon: phân tử 3D, nguyên tử, orbital & phản ứng hoá học.'}
          </p>
        </a>
      </div>

      {recentModels.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-medium text-foreground">
            {t('dash.recent')}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentModels.slice(0, 4).map((m) => (
              <ModelCard key={m.id} model={m} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-xl font-medium text-foreground">
          {lang === 'en' ? 'All Models' : 'Toàn bộ mô hình'}
        </h2>
        <ModelBrowser onNavigate={onNavigate} showValidationCard={false} />
      </section>
    </main>
  );
}
