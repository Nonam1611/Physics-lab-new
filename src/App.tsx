import { Component, type ErrorInfo, type ReactNode, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { I18nProvider } from './i18n/translations';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';

const QuickSearchModal = lazy(() =>
  import('./components/QuickSearchModal').then((m) => ({ default: m.QuickSearchModal }))
);

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SimulationLabPage = lazy(() =>
  import('./pages/SimulationLabPage').then((m) => ({ default: m.SimulationLabPage }))
);
const MechanicsLabPage = lazy(() =>
  import('./pages/MechanicsLabPage').then((m) => ({ default: m.MechanicsLabPage }))
);
const ElectricityMagnetismPage = lazy(() =>
  import('./pages/ElectricityMagnetismPage').then((m) => ({
    default: m.ElectricityMagnetismPage,
  }))
);
const CfdLabPage = lazy(() =>
  import('./pages/CfdLabPage').then((m) => ({ default: m.CfdLabPage }))
);
const NBodyLabPage = lazy(() =>
  import('./pages/NBodyLabPage').then((m) => ({ default: m.NBodyLabPage }))
);
const FeaLabPage = lazy(() =>
  import('./pages/FeaLabPage').then((m) => ({ default: m.FeaLabPage }))
);
const GraphsPage = lazy(() =>
  import('./pages/GraphsPage').then((m) => ({ default: m.GraphsPage }))
);
const ValidationPage = lazy(() =>
  import('./pages/ValidationPage').then((m) => ({ default: m.ValidationPage }))
);
const AlphaConsolePage = lazy(() =>
  import('./pages/AlphaConsolePage').then((m) => ({ default: m.AlphaConsolePage }))
);
const ChemDashboardPage = lazy(() =>
  import('./pages/ChemDashboardPage').then((m) => ({ default: m.ChemDashboardPage }))
);
const ChemistryStudioPage = lazy(() =>
  import('./pages/ChemistryStudioPage').then((m) => ({ default: m.ChemistryStudioPage }))
);
const AtomsLabPage = lazy(() =>
  import('./pages/AtomsLabPage').then((m) => ({ default: m.AtomsLabPage }))
);
const OrbitalsLabPage = lazy(() =>
  import('./pages/OrbitalsLabPage').then((m) => ({ default: m.OrbitalsLabPage }))
);
const CompoundsLabPage = lazy(() =>
  import('./pages/CompoundsLabPage').then((m) => ({ default: m.CompoundsLabPage }))
);
const MicroWorldLabPage = lazy(() =>
  import('./pages/MicroWorldLabPage').then((m) => ({ default: m.MicroWorldLabPage }))
);
const NuclearSimulatorPage = lazy(() =>
  import('./pages/NuclearSimulatorPage').then((m) => ({ default: m.NuclearSimulatorPage }))
);
const BiologyLabPage = lazy(() =>
  import('./pages/BiologyLabPage').then((m) => ({ default: m.BiologyLabPage }))
);
const TermsPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage }))
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class PageErrorBoundary extends Component<
  { routeKey: string; onResetHome: () => void; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Lỗi hiển thị trang.' };
  }

  componentDidUpdate(prevProps: { routeKey: string }) {
    if (prevProps.routeKey !== this.props.routeKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully by fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl px-6 py-16 text-center">
          <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
            <h2 className="font-display text-2xl font-medium text-foreground">
              Không thể tải giao diện hiện tại
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onResetHome();
              }}
              className="mt-5 inline-flex items-center rounded-full bg-foreground px-5 py-2.5 text-xs font-medium text-background"
            >
              Quay về Physics Lab
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <div className="h-6 w-48 animate-pulse rounded bg-secondary" />
      <div className="mt-4 h-64 w-full animate-pulse rounded-2xl border border-border bg-card" />
    </div>
  );
}

function readHashPath(): string {
  if (typeof window === 'undefined') return '/';
  if (window.location.pathname === '/alpha') {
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

  const keyHandlersRef = useRef({ route, openAlpha, exitAlpha });
  keyHandlersRef.current = { route, openAlpha, exitAlpha };

  // Global shortcuts (Ctrl+K Quick Search, Ctrl+Shift+A Alpha Console)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { route: curRoute, openAlpha: onOpenAlpha, exitAlpha: onExitAlpha } =
        keyHandlersRef.current;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        if (!curRoute.startsWith('/alpha')) {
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
      if (inEditable && !curRoute.startsWith('/alpha')) {
        return;
      }
      e.preventDefault();
      if (curRoute.startsWith('/alpha')) {
        onExitAlpha();
      } else {
        onOpenAlpha();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (route.startsWith('/alpha')) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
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
    if (route.startsWith('/terms')) {
      return <TermsPage onNavigate={navigate} />;
    }
    if (route.startsWith('/privacy')) {
      return <PrivacyPage onNavigate={navigate} />;
    }
    if (route.startsWith('/chemistry/molecules')) {
      return <ChemistryStudioPage />;
    }
    if (route.startsWith('/chemistry/atoms')) {
      return <AtomsLabPage />;
    }
    if (route.startsWith('/chemistry/orbitals')) {
      return <OrbitalsLabPage />;
    }
    if (route.startsWith('/chemistry/compounds')) {
      return <CompoundsLabPage />;
    }
    if (route.startsWith('/chemistry/microworld')) {
      return <MicroWorldLabPage />;
    }
    if (route.startsWith('/chemistry/nuclear')) {
      return <NuclearSimulatorPage />;
    }
    if (route.startsWith('/chemistry?')) {
      return <ChemistryStudioPage />;
    }
    if (route.startsWith('/chemistry')) {
      return <ChemDashboardPage onNavigate={navigate} />;
    }
    if (route.startsWith('/biology')) {
      const sub = route.replace('/biology', '').replace(/^\/+/, '');
      const initialTab =
        sub === 'activities'
          ? 'cellular_activities'
          : sub === 'genome'
            ? 'genome_explorer'
            : sub === 'gene'
              ? 'gene_builder'
              : sub === 'replication'
                ? 'replication'
                : sub === 'transcription'
                  ? 'transcription'
                  : sub === 'translation'
                    ? 'translation'
                    : sub === 'protein'
                      ? 'protein_lab'
                      : sub === 'integrated'
                        ? 'integrated'
                        : sub === 'validation'
                          ? 'validation'
                          : 'cells_viruses';
      return (
        <BiologyLabPage
          initialTab={initialTab}
          onSyncRouteTab={(tab) => {
            const tabPath =
              tab === 'cells_viruses'
                ? '/biology'
                : tab === 'cellular_activities'
                  ? '/biology/activities'
                  : tab === 'genome_explorer'
                    ? '/biology/genome'
                    : tab === 'gene_builder'
                      ? '/biology/gene'
                      : tab === 'protein_lab'
                        ? '/biology/protein'
                        : `/biology/${tab}`;
            if (route !== tabPath) {
              window.location.hash = `#${tabPath}`;
              setRoute(tabPath);
            }
          }}
        />
      );
    }
    if (route.startsWith('/cfd/')) {
      const labId = route.replace('/cfd/', '').split('/')[0] || 'flow';
      return <CfdLabPage initialLabId={labId} onNavigate={navigate} />;
    }
    if (route === '/cfd') {
      return <CfdLabPage onNavigate={navigate} />;
    }
    if (route.startsWith('/nbody/')) {
      const labId = route.replace('/nbody/', '').split('/')[0] || 'twobody';
      return <NBodyLabPage initialLabId={labId} onNavigate={navigate} />;
    }
    if (route === '/nbody') {
      return <NBodyLabPage onNavigate={navigate} />;
    }
    if (route.startsWith('/fea/')) {
      const labId = route.replace('/fea/', '').split('/')[0] || 'beam';
      return <FeaLabPage initialLabId={labId} onNavigate={navigate} />;
    }
    if (route === '/fea') {
      return <FeaLabPage onNavigate={navigate} />;
    }
    if (route.startsWith('/em/')) {
      const labId = route.replace('/em/', '').split('/')[0] || 'circuit';
      return <ElectricityMagnetismPage initialLabId={labId} onNavigate={navigate} />;
    }
    if (route === '/em') {
      return <ElectricityMagnetismPage onNavigate={navigate} />;
    }
    if (route.startsWith('/mechanics/')) {
      const labId = route.replace('/mechanics/', '').split('/')[0] || 'projectile';
      return <MechanicsLabPage initialLabId={labId} onNavigate={navigate} />;
    }
    if (route === '/mechanics') {
      return <MechanicsLabPage onNavigate={navigate} />;
    }
    if (route.startsWith('/sims/')) {
      const modelId = route.replace('/sims/', '').split('/')[0] || 'projectile';
      return <SimulationLabPage modelId={modelId} onNavigate={navigate} />;
    }
    if (route === '/sims') {
      return <SimulationLabPage modelId="projectile" onNavigate={navigate} />;
    }
    if (route.startsWith('/graphs/')) {
      const toolId = route.replace('/graphs/', '').split('/')[0];
      return <GraphsPage toolId={toolId} onNavigate={navigate} />;
    }
    if (route === '/graphs') {
      return <GraphsPage onNavigate={navigate} />;
    }
    if (route.startsWith('/validation/cfd')) {
      return <ValidationPage onNavigate={navigate} initialView="cfd" />;
    }
    if (route.startsWith('/validation/nbody')) {
      return <ValidationPage onNavigate={navigate} initialView="nbody" />;
    }
    if (route.startsWith('/validation/fea')) {
      return <ValidationPage onNavigate={navigate} initialView="fea" />;
    }
    if (route.startsWith('/validation/em')) {
      return <ValidationPage onNavigate={navigate} initialView="em" />;
    }
    if (route.startsWith('/validation/mechanics')) {
      return <ValidationPage onNavigate={navigate} initialView="mechanics" />;
    }
    if (route.startsWith('/validation')) {
      return <ValidationPage onNavigate={navigate} initialView="models" />;
    }
    return <HomePage onNavigate={navigate} />;
  };

  const isDarkLabRoute = route.startsWith('/chemistry') || route.startsWith('/biology');

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isDarkLabRoute ? 'bg-[#040814] text-slate-100' : 'bg-background text-foreground'
      }`}
    >
      <SiteHeader
        currentPath={route}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
      />
      <div className="flex-1">
        <PageErrorBoundary routeKey={route} onResetHome={() => navigate('/')}>
          <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
        </PageErrorBoundary>
      </div>
      <SiteFooter currentPath={route} onNavigate={navigate} />
      {searchOpen && (
        <Suspense fallback={null}>
          <QuickSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            onNavigate={navigate}
          />
        </Suspense>
      )}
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
