import { useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch?: () => void;
}

export function SiteHeader({ currentPath, onNavigate, onOpenSearch }: SiteHeaderProps) {
  const { lang, setLang, t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { path: '/dashboard', label: t('nav.dashboard') },
    { path: '/notebook', label: t('nav.notebook') },
    { path: '/#models', label: t('nav.models') },
    { path: '/vectors', label: t('nav.vectors') },
    { path: '/graphs', label: t('nav.graphs') },
    { path: '/validation', label: t('nav.validation') },
    { path: '/chemistry', label: t('nav.chemistry') },
  ];

  const handleNav = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Brand mark */}
        <a
          href="#/"
          onClick={(e) => handleNav(e, '/')}
          className="flex shrink-0 items-center gap-2.5 text-foreground whitespace-nowrap"
        >
          <svg viewBox="0 0 28 28" className="h-7 w-7 shrink-0" aria-hidden="true">
            <path d="M4 24V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M4 24h20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M8 21c3.5-9 8-9 12-3" stroke="#1D4ED8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <circle cx="8" cy="21" r="2.2" fill="currentColor" />
          </svg>
          <span className="font-display text-xl font-medium tracking-tight leading-none">
            Physics Lab
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation */}
        <nav className="hidden items-center gap-6 text-[13px] font-medium text-muted-foreground md:flex">
          {navItems.map((item) => {
            const active =
              item.path === currentPath ||
              (item.path !== '/' && !item.path.startsWith('/#') && currentPath.startsWith(item.path));
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => handleNav(e, item.path)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-foreground ${
                  active ? 'text-foreground underline underline-offset-4 decoration-1' : ''
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Search trigger + Language switch + Primary CTA */}
        <div className="flex shrink-0 items-center gap-2.5">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t('search.trigger')}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t('search.trigger')}</span>
              <kbd className="hidden xl:inline font-mono text-[10px] text-muted-foreground/80">
                Ctrl+K
              </kbd>
            </button>
          )}
          <div
            role="group"
            aria-label={t('lang.label')}
            className="inline-flex items-center rounded-full border border-border bg-card p-0.5"
          >
            <button
              type="button"
              onClick={() => setLang('vi')}
              aria-pressed={lang === 'vi'}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 ${
                lang === 'vi'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              EN
            </button>
          </div>

          <a
            href="#/sims/projectile"
            onClick={(e) => handleNav(e, '/sims/projectile')}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-[13px] font-medium text-background transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          >
            <span>{t('cta.lab')}</span>
            <span aria-hidden="true">→</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-foreground md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-card px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => handleNav(e, item.path)}
                className="py-1 text-foreground"
              >
                {item.label}
              </a>
            ))}
            <a
              href="#/sims/projectile"
              onClick={(e) => handleNav(e, '/sims/projectile')}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background"
            >
              {t('cta.lab')} →
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
