import { Suspense, lazy, useEffect, useState } from 'react';
import { I18nProvider } from './i18n/translations';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { QuickSearchModal } from './components/QuickSearchModal';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SimulationLabPage = lazy(() =>
  import('./pages/SimulationLabPage').then((m) => ({ default: m.SimulationLabPage }))
);
const VectorsPage = lazy(() =>
  import('./pages/VectorsPage').then((m) => ({ default: m.VectorsPage }))
);
const GraphsPage = lazy(() =>
  import('./pages/GraphsPage').then((m) => ({ default: m.GraphsPage }))
);
const ValidationPage = lazy(() =>
  import('./pages/ValidationPage').then((m) => ({ default: m.ValidationPage }))
);
const NotebookPage = lazy(() =>
  import('./pages/NotebookPage').then((m) => ({ default: m.NotebookPage }))
);
const AlphaConsolePage = lazy(() =>
  import('./pages/AlphaConsolePage').then((m) => ({ default: m.AlphaConsolePage }))
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <div className="h-6 w-48 animate-pulse rounded bg-secondary" />
      <div className="mt-4 h-64 w-full animate-pulse rounded-2xl border border-border bg-card" />
    </div>
  );
}

function readHashPath(): string {
  if (typeof window !== 'undefined' && window.location.pathname === '/alpha') {
    return '/alpha';
  }
  const raw = window.location.hash.replace(/^#/, '');
  if (raw === 'alpha' || raw === '/alpha') return '/alpha';
  return raw || '/';
}

function AppShell() {
  const [route, setRoute] = useState<string>(() => readHashPath());
  const [lastPublicRoute, setLastPublicRoute] = useState<string>('/');
  const [searchOpen, setSearchOpen] = useState(false);

  const openAlpha = () => {
    setSearchOpen(false);
    if (!route.startsWith('/alpha')) {
      setLastPublicRoute(route || '/');
    }
    window.location.hash = '#/alpha';
    setRoute('/alpha');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const exitAlpha = () => {
    const target = lastPublicRoute && !lastPublicRoute.startsWith('/alpha') ? lastPublicRoute : '/';
    if (window.location.pathname === '/alpha') {
      window.history.replaceState(null, '', '/');
    }
    window.location.hash = `#${target}`;
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    const onHash = () => {
      const next = readHashPath();
      setRoute((prev) => {
        if (!prev.startsWith('/alpha') && next.startsWith('/alpha')) {
          setLastPublicRoute(prev || '/');
        }
        return next;
      });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Hidden global keyboard shortcut (Ctrl+Shift+A / Cmd+Shift+A) for Alpha Physics
  // plus Ctrl+K / Cmd+K Quick Search on public routes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        if (!route.startsWith('/alpha')) {
          e.preventDefault();
          setSearchOpen((v) => !v);
        }
        return;
      }

      if (!(e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable && !route.startsWith('/alpha')) {
        return;
      }
      e.preventDefault();
      if (route.startsWith('/alpha')) {
        exitAlpha();
      } else {
        openAlpha();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (route.startsWith('/alpha')) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#070B12]" />}>
        <AlphaConsolePage onExit={exitAlpha} />
      </Suspense>
    );
  }

  const navigate = (path: string) => {
    if (path.startsWith('/#')) {
      const anchor = path.slice(2);
      window.location.hash = `#${path}`;
      setRoute(path);
      setTimeout(() => {
        const el = document.getElementById(anchor);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 40);
      return;
    }
    window.location.hash = `#${path}`;
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderPage = () => {
    if (route === '/' || route.startsWith('/#')) {
      return <HomePage onNavigate={navigate} />;
    }
    if (route.startsWith('/dashboard')) {
      return <DashboardPage onNavigate={navigate} />;
    }
    if (route.startsWith('/notebook')) {
      return <NotebookPage onNavigate={navigate} />;
    }
    if (route.startsWith('/sims/')) {
      const modelId = route.replace('/sims/', '').split('/')[0] || 'projectile';
      return <SimulationLabPage modelId={modelId} onNavigate={navigate} />;
    }
    if (route === '/sims') {
      return <SimulationLabPage modelId="projectile" onNavigate={navigate} />;
    }
    if (route.startsWith('/vectors/')) {
      const toolId = route.replace('/vectors/', '').split('/')[0];
      return <VectorsPage toolId={toolId} onNavigate={navigate} />;
    }
    if (route === '/vectors') {
      return <VectorsPage onNavigate={navigate} />;
    }
    if (route.startsWith('/graphs/')) {
      const toolId = route.replace('/graphs/', '').split('/')[0];
      return <GraphsPage toolId={toolId} onNavigate={navigate} />;
    }
    if (route === '/graphs') {
      return <GraphsPage onNavigate={navigate} />;
    }
    if (route.startsWith('/validation')) {
      return <ValidationPage onNavigate={navigate} />;
    }
    return <HomePage onNavigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader
        currentPath={route}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <div className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
      </div>
      <SiteFooter onNavigate={navigate} />
      <QuickSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
      />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
