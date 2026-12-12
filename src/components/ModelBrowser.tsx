import { memo, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORIES, MODELS_CATALOG, ModelCatalogItem } from '../data/catalog';
import { useI18n } from '../i18n/translations';

interface ModelBrowserProps {
  onNavigate: (path: string) => void;
  showValidationCard?: boolean;
}

const CATALOG_SEARCH_INDEX = MODELS_CATALOG.map((m) => ({
  model: m,
  haystack: [
    m.index,
    m.name,
    m.nameEn,
    m.category,
    m.categoryEn,
    m.tagline,
    m.taglineEn,
    ...m.tags,
    ...m.tagsEn,
  ]
    .join(' ')
    .toLowerCase(),
}));

export const ModelCard = memo(function ModelCard({
  model,
  onNavigate,
}: {
  model: ModelCatalogItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useI18n();
  const name = lang === 'en' ? model.nameEn : model.name;
  const cat = lang === 'en' ? model.categoryEn : model.category;
  const tagline = lang === 'en' ? model.taglineEn : model.tagline;
  const tag0 = lang === 'en' ? model.tagsEn[0] : model.tags[0];

  return (
    <a
      href={`#/sims/${model.id}`}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(`/sims/${model.id}`);
      }}
      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)]"
    >
      <div>
        <div className="flex items-baseline justify-between gap-3 text-[12px] text-muted-foreground">
          <span className="font-mono tabular">{model.index}</span>
          <span className="truncate">{cat}</span>
        </div>
        <h3 className="mt-3.5 font-display text-[22px] font-medium leading-tight text-foreground">
          {name}
        </h3>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
          {tagline}
        </p>
      </div>

      <div className="mt-6 flex items-center justify-between pt-2">
        <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <span
            className="h-[3px] w-7 rounded-full"
            style={{ backgroundColor: model.accent }}
          />
          <span>{tag0}</span>
        </span>
        <span className="text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-foreground">
          →
        </span>
      </div>
    </a>
  );
});

export function ModelBrowser({ onNavigate, showValidationCard = true }: ModelBrowserProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: ModelCatalogItem[] = [];
    for (const entry of CATALOG_SEARCH_INDEX) {
      if (activeCat !== 'ALL' && entry.model.category !== activeCat) continue;
      if (q && !entry.haystack.includes(q)) continue;
      out.push(entry.model);
    }
    return out;
  }, [query, activeCat]);

  return (
    <div className="mt-8">
      {/* Search + Category filter toolbar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('browser.search')}
            className="w-full rounded-xl border border-border bg-card py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
          />
        </div>
        <p className="font-mono text-xs tabular text-muted-foreground">
          {t('browser.count', { shown: filtered.length, total: MODELS_CATALOG.length })}
        </p>
      </div>

      {/* Category tabs */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-secondary/50 p-1.5">
        <button
          type="button"
          onClick={() => setActiveCat('ALL')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeCat === 'ALL'
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {t('browser.all')}
        </button>
        {CATEGORIES.map((c) => {
          const isActive = activeCat === c.vi;
          return (
            <button
              key={c.vi}
              type="button"
              onClick={() => setActiveCat(c.vi)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {lang === 'en' ? c.en : c.vi}
            </button>
          );
        })}
      </div>

      {/* Model grid */}
      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-card/50 p-12 text-center">
          <p className="font-display text-xl text-foreground">{t('browser.emptyTitle')}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('browser.emptyLead')}</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveCat('ALL');
            }}
            className="mt-4 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-secondary"
          >
            {t('browser.all')}
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => (
            <ModelCard key={m.id} model={m} onNavigate={onNavigate} />
          ))}
          {showValidationCard && activeCat === 'ALL' && !query && (
            <a
              href="#/validation"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/validation');
              }}
              className="group flex flex-col justify-between rounded-2xl border border-dashed border-border bg-secondary/40 p-5 transition-colors hover:border-foreground/30"
            >
              <div>
                <span className="font-mono text-xs tabular text-muted-foreground">↳</span>
                <h3 className="mt-3.5 font-display text-[22px] font-medium leading-tight text-foreground">
                  {t('grid.checkTitle')}
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
                  {t('grid.checkLead')}
                </p>
              </div>
              <span className="mt-6 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                {t('grid.checkCta')}
              </span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
