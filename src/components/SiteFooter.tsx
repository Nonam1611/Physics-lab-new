import { useI18n } from '../i18n/translations';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { t } = useI18n();

  const links = [
    { path: '/dashboard', label: t('nav.dashboard') },
    { path: '/#models', label: t('footer.library') },
    { path: '/vectors', label: t('footer.vectors') },
    { path: '/graphs', label: t('nav.graphs') },
    { path: '/validation', label: t('footer.validation') },
    { path: '/#principles', label: t('footer.principles') },
  ];

  return (
    <footer className="mt-24 border-t border-border bg-card/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-medium text-foreground">Physics Lab</p>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">
            {t('footer.tagline')}
          </p>
        </div>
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
      </div>
    </footer>
  );
}
