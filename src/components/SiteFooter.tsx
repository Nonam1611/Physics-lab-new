import { useState } from 'react';
import { useI18n } from '../i18n/translations';
import { isTelemetryOptedOut, setTelemetryOptOut } from '../alpha/telemetryClient';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { lang, t } = useI18n();
  const [optedOut, setOptedOut] = useState<boolean>(() => isTelemetryOptedOut());

  const links = [
    { path: '/dashboard', label: t('nav.dashboard') },
    { path: '/#models', label: t('footer.library') },
    { path: '/vectors', label: t('footer.vectors') },
    { path: '/graphs', label: t('nav.graphs') },
    { path: '/validation', label: t('footer.validation') },
    { path: '/#principles', label: t('footer.principles') },
  ];

  const toggleStats = () => {
    const next = !optedOut;
    setTelemetryOptOut(next);
    setOptedOut(next);
  };

  return (
    <footer className="mt-24 border-t border-border bg-card/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-medium text-foreground">Physics Lab</p>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">
            {t('footer.tagline')}
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted-foreground">
            {links.map((l) => (
              <a
                key={l.path}
                href={`#${l.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(l.path);
                }}
                className="whitespace-nowrap transition-colors hover:text-foreground"
              >
                {l.label}
              </a>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleStats}
            className="text-[11px] text-muted-foreground/80 underline-offset-4 hover:text-foreground hover:underline"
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
