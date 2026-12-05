import { useEffect, useState } from 'react';
import { I18nProvider } from './i18n/translations';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { HomePage } from './pages/HomePage';
import { DashboardPage } from './pages/DashboardPage';
import { SimulationLabPage } from './pages/SimulationLabPage';
import { VectorsPage } from './pages/VectorsPage';
import { GraphsPage } from './pages/GraphsPage';
import { ValidationPage } from './pages/ValidationPage';
import { NotebookPage } from './pages/NotebookPage';
import { AlphaConsolePage } from './pages/AlphaConsolePage';

function readHashPath(): string {
  if (typeof window !== 'undefined' && window.location.pathname === '/alpha') {
    return '/alpha';
  }
  const raw = window.location.hash.replace(/^#/, '');
  return raw || '/';
}

function AppShell() {
  const [route, setRoute] = useState<string>(() => readHashPath());

  useEffect(() => {
    const onHash = () => setRoute(readHashPath());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.startsWith('/alpha')) {
    return <AlphaConsolePage />;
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
      <SiteHeader currentPath={route} onNavigate={navigate} />
      <div className="flex-1">{renderPage()}</div>
      <SiteFooter onNavigate={navigate} />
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
