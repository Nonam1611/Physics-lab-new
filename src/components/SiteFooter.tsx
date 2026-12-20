import { useState } from 'react';
import { useI18n } from '../i18n/translations';
import { isTelemetryOptedOut, setTelemetryOptOut } from '../alpha/telemetryClient';
import { BrandLogo } from './BrandLogo';

interface SiteFooterProps {
  currentPath?: string;
  onNavigate: (path: string) => void;
}

export function SiteFooter({ currentPath = '/', onNavigate }: SiteFooterProps) {
  const { lang, t } = useI18n();
  const [optedOut, setOptedOut] = useState<boolean>(() => isTelemetryOptedOut());
  const isChemLab = currentPath.startsWith('/chemistry');
  const isBioLab = currentPath.startsWith('/biology');
  const isPropulsionLab = currentPath.startsWith('/propulsion') || currentPath.startsWith('/mcp');

  const links = isBioLab
    ? [
        { path: '/biology', label: t('nav.bio.cells') },
        { path: '/biology/genome', label: t('nav.bio.genome') },
        { path: '/biology/gene', label: t('nav.bio.gene') },
        { path: '/biology/validation', label: t('nav.bio.integrated') },
        { path: '/', label: t('nav.chem.physics') },
        { path: '/chemistry', label: t('nav.chemistry') },
        { path: '/mcp', label: 'MCP / ChatGPT' },
        { path: '/terms', label: t('footer.terms') },
        { path: '/privacy', label: t('footer.privacy') },
      ]
    : isChemLab
      ? [
          { path: '/chemistry', label: t('nav.chem.dashboard') },
          { path: '/chemistry/molecules', label: t('nav.chem.molecules') },
          { path: '/chemistry/atoms', label: t('nav.chem.atoms') },
          { path: '/chemistry/orbitals', label: t('nav.chem.orbitals') },
          { path: '/chemistry/compounds', label: t('nav.chem.compounds') },
          { path: '/chemistry/reaction-chamber', label: t('nav.chem.reactionChamber') },
          { path: '/biology', label: t('nav.biology') },
          { path: '/mcp', label: 'MCP / ChatGPT' },
          { path: '/terms', label: t('footer.terms') },
          { path: '/privacy', label: t('footer.privacy') },
        ]
      : [
          { path: '/dashboard', label: t('nav.dashboard') },
          { path: '/#models', label: t('footer.library') },
          { path: '/graphs', label: t('nav.graphs') },
          { path: '/validation', label: t('footer.validation') },
          { path: '/fea', label: t('nav.fea') },
          { path: '/propulsion', label: t('nav.propulsion') },
          { path: '/chemistry', label: t('nav.chemistry') },
          { path: '/biology', label: t('nav.biology') },
          { path: '/mcp', label: 'MCP / ChatGPT' },
          { path: '/terms', label: t('footer.terms') },
          { path: '/privacy', label: t('footer.privacy') },
        ];

  const toggleStats = () => {
    const next = !optedOut;
    setTelemetryOptOut(next);
    setOptedOut(next);
  };

  return (
    <footer
      className={`border-t transition-colors ${
        isBioLab
          ? 'mt-16 border-emerald-500/20 bg-[#040814] text-slate-200'
          : isChemLab || isPropulsionLab
            ? 'mt-16 border-cyan-500/20 bg-[#040814] text-slate-200'
            : 'mt-24 border-border bg-card/60 text-foreground'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <BrandLogo
            variant={isBioLab ? 'biology' : isChemLab ? 'chemistry' : 'physics'}
            className="h-8 w-8 mt-0.5"
          />
          <div>
            <p
              className={`font-display text-lg font-medium ${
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
                    ? 'Propulsion 3D Studio'
                    : 'Physics Lab'}
            </p>
            <p
              className={`mt-1 max-w-md text-[13px] leading-relaxed ${
                isBioLab || isChemLab || isPropulsionLab ? 'text-slate-400' : 'text-muted-foreground'
              }`}
            >
              {isBioLab ? t('footer.bioTagline') : isChemLab ? t('footer.chemTagline') : t('footer.tagline')}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div
            className={`flex flex-wrap gap-x-5 gap-y-2 text-[13px] ${
              isBioLab || isChemLab || isPropulsionLab ? 'text-slate-400' : 'text-muted-foreground'
            }`}
          >
            {links.map((l) => (
              <a
                key={l.path}
                href={`#${l.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(l.path);
                }}
                className={`whitespace-nowrap transition-colors ${
                  isBioLab
                    ? 'hover:text-emerald-300'
                    : isChemLab || isPropulsionLab
                      ? 'hover:text-cyan-300'
                      : 'hover:text-foreground'
                }`}
              >
                {l.label}
              </a>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleStats}
            className={`text-[11px] underline-offset-4 hover:underline ${
              isBioLab
                ? 'text-slate-400 hover:text-emerald-200'
                : isChemLab || isPropulsionLab
                  ? 'text-slate-400 hover:text-cyan-200'
                  : 'text-muted-foreground/80 hover:text-foreground'
            }`}
          >
            {lang === 'en'
              ? `Anonymous performance stats: ${optedOut ? 'Off' : 'On'}`
              : `Thống kê hiệu năng ẩn danh: ${optedOut ? 'Tắt' : 'Bật'}`}
          </button>
        </div>
      </div>
    </footer>
  );
}
