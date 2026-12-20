import { useEffect, useRef, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSearch?: () => void;
}

interface NavEntry {
  path: string;
  label: string;
  exactOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavEntry[];
}

export function SiteHeader({ currentPath, onNavigate, onOpenSearch }: SiteHeaderProps) {
  const { lang, setLang, t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  const isChemLab = currentPath.startsWith('/chemistry');
  const isBioLab = currentPath.startsWith('/biology');
  const isPropulsionLab = currentPath.startsWith('/propulsion') || currentPath.startsWith('/mcp');
  const isDarkLab = isChemLab || isBioLab || isPropulsionLab;

  useEffect(() => {
    setDrawerOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [drawerOpen]);

  const navGroups: NavGroup[] = isBioLab
    ? [
        {
          title: 'Biology Lab',
          items: [
            { path: '/biology', label: t('nav.bio.cells'), exactOnly: true },
            { path: '/biology/genome', label: t('nav.bio.genome') },
            { path: '/biology/gene', label: t('nav.bio.gene') },
            { path: '/biology/replication', label: t('nav.bio.processes') },
            { path: '/biology/validation', label: t('nav.bio.integrated') },
          ],
        },
        {
          title: t('nav.group.sciences'),
          items: [
            { path: '/', label: t('nav.chem.physics'), exactOnly: true },
            { path: '/chemistry', label: t('nav.chemistry'), exactOnly: true },
            { path: '/cfd', label: t('nav.cfd') },
            { path: '/nbody', label: t('nav.nbody') },
            { path: '/fea', label: t('nav.fea') },
            { path: '/propulsion', label: t('nav.propulsion') },
            { path: '/mcp', label: 'MCP / ChatGPT' },
          ],
        },
      ]
    : isChemLab
      ? [
          {
            title: 'Chemistry Lab',
            items: [
              { path: '/chemistry', label: t('nav.chem.dashboard'), exactOnly: true },
              { path: '/chemistry/molecules', label: t('nav.chem.molecules') },
              { path: '/chemistry/atoms', label: t('nav.chem.atoms') },
              { path: '/chemistry/orbitals', label: t('nav.chem.orbitals') },
              { path: '/chemistry/compounds', label: t('nav.chem.compounds') },
              { path: '/chemistry/microworld', label: t('nav.chem.microworld') },
              { path: '/chemistry/nuclear', label: t('nav.chem.nuclear') },
              { path: '/chemistry/radiation', label: t('nav.chem.radiation') },
              { path: '/chemistry/radiation/quarks', label: t('nav.chem.quarks') },
              { path: '/chemistry/reaction-chamber', label: t('nav.chem.reactionChamber') },
              { path: '/chemistry/interaction-studio', label: t('nav.chem.interactionStudio'), exactOnly: true },
              { path: '/chemistry/chemical-lab', label: t('nav.chem.chemicalLab') },
            ],
          },
          {
            title: t('nav.group.sciences'),
            items: [
              { path: '/', label: t('nav.chem.physics'), exactOnly: true },
              { path: '/biology', label: t('nav.biology'), exactOnly: true },
              { path: '/cfd', label: t('nav.cfd') },
              { path: '/nbody', label: t('nav.nbody') },
              { path: '/fea', label: t('nav.fea') },
              { path: '/propulsion', label: t('nav.propulsion') },
              { path: '/mcp', label: 'MCP / ChatGPT' },
            ],
          },
        ]
      : [
          {
            title: t('nav.group.physics'),
            items: [
              { path: '/dashboard', label: t('nav.dashboard') },
              { path: '/#models', label: t('nav.models') },
              { path: '/mechanics', label: t('nav.mechanics') },
              { path: '/em', label: t('nav.em') },
              { path: '/cfd', label: t('nav.cfd') },
              { path: '/nbody', label: t('nav.nbody') },
              { path: '/fea', label: t('nav.fea') },
              { path: '/propulsion', label: t('nav.propulsion') },
            ],
          },
          {
            title: t('nav.group.analysis'),
            items: [
              { path: '/graphs', label: t('nav.graphs') },
              { path: '/validation', label: t('nav.validation') },
              { path: '/validation/cfd', label: 'CFD Validation' },
              { path: '/validation/nbody', label: 'N-Body Validation' },
              { path: '/validation/fea', label: 'FEA Validation' },
              { path: '/alpha', label: t('nav.alpha') },
              { path: '/mcp', label: 'MCP / ChatGPT' },
            ],
          },
          {
            title: t('nav.group.sciences'),
            items: [
              { path: '/chemistry', label: t('nav.chemistry') },
              { path: '/biology', label: t('nav.biology') },
            ],
          },
        ];

  const isMoleculesRoute = currentPath.startsWith('/chemistry/molecules');
  const isAtomsRoute = currentPath.startsWith('/chemistry/atoms');
  const isOrbitalsRoute = currentPath.startsWith('/chemistry/orbitals');
  const isCompoundsRoute = currentPath.startsWith('/chemistry/compounds');
  const isMicroWorldRoute = currentPath.startsWith('/chemistry/microworld');
  const isNuclearRoute = currentPath.startsWith('/chemistry/nuclear');
  const isQuarksRoute = currentPath.startsWith('/chemistry/radiation/quarks');
  const isRadiationRoute =
    currentPath.startsWith('/chemistry/radiation') && !isQuarksRoute;
  const isReactionChamberRoute = currentPath.startsWith('/chemistry/reaction-chamber');
  const isChemicalLabRoute =
    currentPath.startsWith('/chemistry/chemical-lab') ||
    (currentPath.startsWith('/chemistry/interaction-studio') &&
      currentPath.includes('tab=chemical_lab'));
  const isInteractionStudioRoute =
    currentPath.startsWith('/chemistry/interaction-studio') && !isChemicalLabRoute;

  const ctaPath = isBioLab
    ? currentPath === '/biology/genome'
      ? '/biology/gene'
      : '/biology/genome'
    : isChemLab
      ? isChemicalLabRoute
        ? '/chemistry/molecules'
        : isInteractionStudioRoute
          ? '/chemistry/chemical-lab'
          : isReactionChamberRoute
            ? '/chemistry/interaction-studio'
            : isQuarksRoute
              ? '/chemistry/reaction-chamber'
              : isRadiationRoute
                ? '/chemistry/radiation/quarks'
                : isNuclearRoute
                  ? '/chemistry/radiation'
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
      : currentPath.startsWith('/cfd')
        ? '/validation/cfd'
        : currentPath.startsWith('/nbody')
          ? '/validation/nbody'
          : currentPath.startsWith('/fea')
            ? '/validation/fea'
            : '/sims/projectile';

  const ctaLabel = isBioLab
    ? currentPath === '/biology/genome'
      ? t('nav.bio.gene')
      : t('cta.biology')
    : isChemLab
      ? isChemicalLabRoute
        ? t('cta.chemMolecules')
        : isInteractionStudioRoute
          ? t('cta.chemChemicalLab')
          : isReactionChamberRoute
            ? t('cta.chemInteractionStudio')
            : isQuarksRoute
              ? t('cta.chemReactionChamber')
              : isRadiationRoute
                ? t('cta.chemQuarks')
                : isNuclearRoute
                  ? t('cta.chemRadiation')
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
      : currentPath.startsWith('/cfd')
        ? t('cfd.openValidation')
        : currentPath.startsWith('/nbody')
          ? t('nbody.openValidation')
          : currentPath.startsWith('/fea')
            ? t('fea.openValidation')
            : t('cta.lab');

  const handleNav = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setDrawerOpen(false);
    onNavigate(path);
  };

  const isActivePath = (item: NavEntry) => {
    if (item.exactOnly) return currentPath === item.path;
    if (item.path === '/chemistry/radiation') {
      return (
        currentPath === '/chemistry/radiation' ||
        currentPath.startsWith('/chemistry/radiation?')
      );
    }
    return (
      item.path === currentPath ||
      (item.path !== '/' && !item.path.startsWith('/#') && currentPath.startsWith(item.path))
    );
  };

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-40 w-full border-b transition-colors ${
        isBioLab
          ? 'border-emerald-500/25 bg-[#040814]/95 text-slate-100'
          : isChemLab || isPropulsionLab
            ? 'border-cyan-500/25 bg-[#040814]/95 text-slate-100'
            : 'border-border/80 bg-background/95 text-foreground'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        {/* Zone 1: Brand Mark + Compact 3-Line Menu Trigger */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            aria-controls="global-lab-drawer"
            aria-label={t('nav.menu')}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
              isBioLab
                ? 'border-emerald-500/30 bg-[#0A1224] text-emerald-100 hover:border-emerald-400/60'
                : isChemLab || isPropulsionLab
                  ? 'border-cyan-500/30 bg-[#0A1224] text-cyan-100 hover:border-cyan-400/60'
                  : 'border-border bg-card text-foreground hover:bg-secondary/60'
            }`}
          >
            {drawerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <a
            href={
              isBioLab
                ? '#/biology'
                : isChemLab
                  ? '#/chemistry'
                  : isPropulsionLab
                    ? '#/propulsion'
                    : '#/'
            }
            onClick={(e) =>
              handleNav(
                e,
                isBioLab ? '/biology' : isChemLab ? '/chemistry' : isPropulsionLab ? '/propulsion' : '/'
              )
            }
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <BrandLogo
              variant={isBioLab ? 'biology' : isChemLab ? 'chemistry' : 'physics'}
              className="h-8 w-8"
            />
            <span
              className={`font-display text-xl font-medium tracking-tight leading-none ${
                isBioLab
                  ? 'text-emerald-50'
                  : isChemLab || isPropulsionLab
                    ? 'text-cyan-50'
                    : 'text-foreground'
              }`}
            >
              {isBioLab
                ? 'Biology Lab'
                : isChemLab
                  ? 'Chemistry Lab'
                  : isPropulsionLab
                    ? 'Propulsion 3D'
                    : 'Physics Lab'}
            </span>
          </a>
        </div>

        {/* Zone 2: Compact Active Route Breadcrumb (desktop) */}
        <div
          className={`hidden md:flex items-center gap-2 text-xs font-medium truncate max-w-xs ${
            isDarkLab ? 'text-slate-400' : 'text-muted-foreground'
          }`}
        >
          <span>
            {navGroups
              .flatMap((g) => g.items)
              .find((item) => isActivePath(item))?.label ??
              (isBioLab ? 'Biology Lab' : isChemLab ? 'Chemistry Lab' : 'Physics Lab')}
          </span>
        </div>

        {/* Zone 3: Search + Language Switch + Primary CTA */}
        <div className="flex shrink-0 items-center gap-2.5">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t('search.trigger')}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isBioLab
                  ? 'border-emerald-500/30 bg-[#0A1224] text-slate-300 hover:border-emerald-400/60 hover:text-emerald-100'
                  : isChemLab || isPropulsionLab
                    ? 'border-cyan-500/30 bg-[#0A1224] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-100'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('search.trigger')}</span>
              <kbd className="hidden lg:inline font-mono text-[10px] opacity-75">Ctrl+K</kbd>
            </button>
          )}

          <div
            role="group"
            aria-label={t('lang.label')}
            className={`inline-flex items-center rounded-lg border p-0.5 ${
              isBioLab
                ? 'border-emerald-500/30 bg-[#0A1224]'
                : isChemLab || isPropulsionLab
                  ? 'border-cyan-500/30 bg-[#0A1224]'
                  : 'border-border bg-card'
            }`}
          >
            <button
              type="button"
              onClick={() => setLang('vi')}
              aria-pressed={lang === 'vi'}
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 ${
                lang === 'vi'
                  ? isBioLab
                    ? 'bg-emerald-400 text-[#040814] font-semibold'
                    : isChemLab || isPropulsionLab
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'bg-foreground text-background'
                  : isBioLab
                    ? 'text-slate-400 hover:text-emerald-100'
                    : isChemLab || isPropulsionLab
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
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? isBioLab
                    ? 'bg-emerald-400 text-[#040814] font-semibold'
                    : isChemLab || isPropulsionLab
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'bg-foreground text-background'
                  : isBioLab
                    ? 'text-slate-400 hover:text-emerald-100'
                    : isChemLab || isPropulsionLab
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
            className={`hidden sm:inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-medium transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${
              isBioLab
                ? 'bg-emerald-400 text-[#040814] font-semibold hover:bg-emerald-300'
                : isChemLab || isPropulsionLab
                  ? 'bg-cyan-400 text-[#040814] font-semibold hover:bg-cyan-300'
                  : 'bg-foreground text-background'
            }`}
          >
            <span>{ctaLabel}</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>

      {/* Expandable Hamburger Drawer (Everywhere) */}
      {drawerOpen && (
        <div
          id="global-lab-drawer"
          className={`border-t shadow-lg ${
            isBioLab
              ? 'border-emerald-500/20 bg-[#070E1F] text-slate-100'
              : isChemLab || isPropulsionLab
                ? 'border-cyan-500/20 bg-[#070E1F] text-slate-100'
                : 'border-border bg-card text-foreground'
          }`}
        >
          <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 sm:px-8 md:grid-cols-3">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-2.5">
                <p
                  className={`text-xs font-medium tracking-[0.06em] ${
                    isDarkLab ? 'text-slate-400' : 'text-muted-foreground'
                  }`}
                >
                  {group.title}
                </p>
                <nav className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const active = isActivePath(item);
                    return (
                      <a
                        key={item.path}
                        href={`#${item.path}`}
                        onClick={(e) => handleNav(e, item.path)}
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? isBioLab
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : isChemLab || isPropulsionLab
                                ? 'bg-cyan-500/15 text-cyan-300'
                                : 'bg-secondary text-foreground'
                            : isDarkLab
                              ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                              : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                        }`}
                      >
                        <span>{item.label}</span>
                        {active && (
                          <span className="font-mono text-[10px]" aria-hidden="true">
                            ●
                          </span>
                        )}
                      </a>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>

          <div
            className={`border-t px-5 py-3 sm:hidden ${
              isDarkLab ? 'border-white/10' : 'border-border/70'
            }`}
          >
            <a
              href={`#${ctaPath}`}
              onClick={(e) => handleNav(e, ctaPath)}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium ${
                isBioLab
                  ? 'bg-emerald-400 text-[#040814] font-semibold'
                  : isChemLab || isPropulsionLab
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'bg-foreground text-background'
              }`}
            >
              <span>{ctaLabel}</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
