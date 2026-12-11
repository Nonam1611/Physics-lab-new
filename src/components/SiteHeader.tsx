import { useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch?: () => void;
}

export function SiteHeader({ currentPath, onNavigate, onOpenSearch }: SiteHeaderProps) {
  const { lang, setLang, t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isChemLab = currentPath.startsWith('/chemistry');
  const isBioLab = currentPath.startsWith('/biology');
  const isDarkLab = isChemLab || isBioLab;

  const navItems: Array<{ path: string; label: string; exactOnly?: boolean }> = isBioLab
    ? [
        { path: '/biology', label: t('nav.bio.cells'), exactOnly: true },
        { path: '/biology/genome', label: t('nav.bio.genome') },
        { path: '/biology/gene', label: t('nav.bio.gene') },
        { path: '/biology/replication', label: t('nav.bio.processes') },
        { path: '/biology/validation', label: t('nav.bio.integrated') },
        { path: '/chemistry', label: t('nav.chemistry'), exactOnly: true },
        { path: '/', label: t('nav.chem.physics'), exactOnly: true },
      ]
    : isChemLab
      ? [
          { path: '/chemistry', label: t('nav.chem.dashboard'), exactOnly: true },
          { path: '/chemistry/molecules', label: t('nav.chem.molecules') },
          { path: '/chemistry/atoms', label: t('nav.chem.atoms') },
          { path: '/chemistry/orbitals', label: t('nav.chem.orbitals') },
          { path: '/chemistry/compounds', label: t('nav.chem.compounds') },
          { path: '/chemistry/microworld', label: t('nav.chem.microworld') },
          { path: '/chemistry/nuclear', label: t('nav.chem.nuclear') },
          { path: '/biology', label: t('nav.biology'), exactOnly: true },
          { path: '/', label: t('nav.chem.physics'), exactOnly: true },
        ]
      : [
          { path: '/dashboard', label: t('nav.dashboard') },
          { path: '/#models', label: t('nav.models') },
          { path: '/mechanics', label: t('nav.mechanics') },
          { path: '/graphs', label: t('nav.graphs') },
          { path: '/validation', label: t('nav.validation') },
          { path: '/chemistry', label: t('nav.chemistry') },
          { path: '/biology', label: t('nav.biology') },
        ];

  const isMoleculesRoute = currentPath.startsWith('/chemistry/molecules');
  const isAtomsRoute = currentPath.startsWith('/chemistry/atoms');
  const isOrbitalsRoute = currentPath.startsWith('/chemistry/orbitals');
  const isCompoundsRoute = currentPath.startsWith('/chemistry/compounds');
  const isMicroWorldRoute = currentPath.startsWith('/chemistry/microworld');
  const isNuclearRoute = currentPath.startsWith('/chemistry/nuclear');

  const ctaPath = isBioLab
    ? currentPath === '/biology/genome'
      ? '/biology/gene'
      : '/biology/genome'
    : isChemLab
      ? isNuclearRoute
        ? '/chemistry/molecules'
        : isMicroWorldRoute
          ? '/chemistry/nuclear'
          : isCompoundsRoute
            ? '/chemistry/microworld'
            : isOrbitalsRoute
              ? '/chemistry/compounds'
              : isAtomsRoute
                ? '/chemistry/orbitals'
                : isMoleculesRoute
                  ? '/chemistry/atoms'
                  : '/chemistry/molecules'
      : '/sims/projectile';

  const ctaLabel = isBioLab
    ? currentPath === '/biology/genome'
      ? t('nav.bio.gene')
      : t('cta.biology')
    : isChemLab
      ? isNuclearRoute
        ? t('cta.chemMolecules')
        : isMicroWorldRoute
          ? t('cta.chemNuclear')
          : isCompoundsRoute
            ? t('cta.chemMicroWorld')
            : isOrbitalsRoute
              ? t('cta.chemCompounds')
              : isAtomsRoute
                ? t('cta.chemOrbitals')
                : isMoleculesRoute
                  ? t('cta.chemAtoms')
                  : t('cta.chemMolecules')
      : t('cta.lab');

  const handleNav = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors ${
        isBioLab
          ? 'border-emerald-500/25 bg-[#040814]/95 text-slate-100'
          : isChemLab
            ? 'border-cyan-500/25 bg-[#040814]/95 text-slate-100'
            : 'border-border/80 bg-background/90 text-foreground'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Unified Brand Mark */}
        <a
          href={isBioLab ? '#/biology' : isChemLab ? '#/chemistry' : '#/'}
          onClick={(e) => handleNav(e, isBioLab ? '/biology' : isChemLab ? '/chemistry' : '/')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
        >
          <BrandLogo
            variant={isBioLab ? 'biology' : isChemLab ? 'chemistry' : 'physics'}
            className="h-8 w-8"
          />
          <span
            className={`font-display text-xl font-medium tracking-tight leading-none ${
              isBioLab ? 'text-emerald-50' : isChemLab ? 'text-cyan-50' : 'text-foreground'
            }`}
          >
            {isBioLab ? 'Biology Lab' : isChemLab ? 'Chemistry Lab' : 'Physics Lab'}
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation */}
        <nav
          className={`hidden items-center gap-5 text-[13px] font-medium md:flex ${
            isDarkLab ? 'text-slate-400' : 'text-muted-foreground'
          }`}
        >
          {navItems.map((item) => {
            const active = item.exactOnly
              ? currentPath === item.path
              : item.path === currentPath ||
                (item.path !== '/' && !item.path.startsWith('/#') && currentPath.startsWith(item.path));
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => handleNav(e, item.path)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  isBioLab
                    ? active
                      ? 'text-emerald-300 underline underline-offset-4 decoration-1 decoration-emerald-400'
                      : 'hover:text-emerald-100'
                    : isChemLab
                      ? active
                        ? 'text-cyan-300 underline underline-offset-4 decoration-1 decoration-cyan-400'
                        : 'hover:text-cyan-100'
                      : active
                        ? 'text-foreground underline underline-offset-4 decoration-1'
                        : 'hover:text-foreground'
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
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isBioLab
                  ? 'border-emerald-500/30 bg-[#0A1224] text-slate-300 hover:border-emerald-400/60 hover:text-emerald-100'
                  : isChemLab
                    ? 'border-cyan-500/30 bg-[#0A1224] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-100'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t('search.trigger')}</span>
              <kbd className="hidden xl:inline font-mono text-[10px] opacity-75">
                Ctrl+K
              </kbd>
            </button>
          )}
          <div
            role="group"
            aria-label={t('lang.label')}
            className={`inline-flex items-center rounded-full border p-0.5 ${
              isBioLab
                ? 'border-emerald-500/30 bg-[#0A1224]'
                : isChemLab
                  ? 'border-cyan-500/30 bg-[#0A1224]'
                  : 'border-border bg-card'
            }`}
          >
            <button
              type="button"
              onClick={() => setLang('vi')}
              aria-pressed={lang === 'vi'}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 ${
                lang === 'vi'
                  ? isBioLab
                    ? 'bg-emerald-400 text-[#040814] font-semibold'
                    : isChemLab
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'bg-foreground text-background'
                  : isBioLab
                    ? 'text-slate-400 hover:text-emerald-100'
                    : isChemLab
                      ? 'text-slate-400 hover:text-cyan-100'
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
                  ? isBioLab
                    ? 'bg-emerald-400 text-[#040814] font-semibold'
                    : isChemLab
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'bg-foreground text-background'
                  : isBioLab
                    ? 'text-slate-400 hover:text-emerald-100'
                    : isChemLab
                      ? 'text-slate-400 hover:text-cyan-100'
                      : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              EN
            </button>
          </div>

          <a
            href={`#${ctaPath}`}
            onClick={(e) => handleNav(e, ctaPath)}
            className={`hidden sm:inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${
              isBioLab
                ? 'bg-emerald-400 text-[#040814] font-semibold hover:bg-emerald-300'
                : isChemLab
                  ? 'bg-cyan-400 text-[#040814] font-semibold hover:bg-cyan-300'
                  : 'bg-foreground text-background'
            }`}
          >
            <span>{ctaLabel}</span>
            <span aria-hidden="true">→</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border md:hidden ${
              isBioLab
                ? 'border-emerald-500/30 bg-[#0A1224] text-emerald-100'
                : isChemLab
                  ? 'border-cyan-500/30 bg-[#0A1224] text-cyan-100'
                  : 'border-border bg-card text-foreground'
            }`}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={`border-t px-5 py-4 md:hidden ${
            isBioLab
              ? 'border-emerald-500/20 bg-[#070E1F] text-slate-100'
              : isChemLab
                ? 'border-cyan-500/20 bg-[#070E1F] text-slate-100'
                : 'border-border bg-card text-foreground'
          }`}
        >
          <nav className="flex flex-col gap-3 text-sm font-medium">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => handleNav(e, item.path)}
                className="py-1"
              >
                {item.label}
              </a>
            ))}
            <a
              href={`#${ctaPath}`}
              onClick={(e) => handleNav(e, ctaPath)}
              className={`mt-1 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium ${
                isBioLab
                  ? 'bg-emerald-400 text-[#040814] font-semibold'
                  : isChemLab
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'bg-foreground text-background'
              }`}
            >
              {ctaLabel} →
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
