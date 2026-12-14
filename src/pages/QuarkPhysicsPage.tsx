import { useState } from 'react';
import {
  ArrowLeft,
  Atom,
  BookOpen,
  Calculator,
  Database,
  Flame,
  GitBranch,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { ConfinementHadronizationView } from '../quark/components/ConfinementHadronizationView';
import { HadronStructureView } from '../quark/components/HadronStructureView';
import { InteractionsAnalysisView } from '../quark/components/InteractionsAnalysisView';
import { QcdExplorerView } from '../quark/components/QcdExplorerView';
import { QuarkDatabaseView } from '../quark/components/QuarkDatabaseView';
import { QuarkValidationView } from '../quark/components/QuarkValidationView';
import { QP_DATA_VERSION } from '../quark/data/quarkData';
import type { QuarkVisualizationMode } from '../quark/types';

type QuarkTabId =
  | 'hadrons'
  | 'quarks'
  | 'qcd'
  | 'confinement'
  | 'interactions'
  | 'bridge'
  | 'equations'
  | 'validation';

function readInitialTab(): QuarkTabId {
  if (typeof window === 'undefined') return 'hadrons';
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx === -1) return 'hadrons';
  const tab = new URLSearchParams(hash.slice(qIdx + 1)).get('tab') as QuarkTabId | null;
  const valid: QuarkTabId[] = [
    'hadrons',
    'quarks',
    'qcd',
    'confinement',
    'interactions',
    'bridge',
    'equations',
    'validation',
  ];
  return tab && valid.includes(tab) ? tab : 'hadrons';
}

export function QuarkPhysicsPage() {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [activeTab, setActiveTab] = useState<QuarkTabId>(() => readInitialTab());
  const [projectionMode, setProjectionMode] = useState<'3d' | '2d'>('3d');
  const [vizMode, setVizMode] = useState<QuarkVisualizationMode>('CONCEPTUAL MODEL');

  const tabs: Array<{
    id: QuarkTabId;
    label: string;
    icon: typeof Atom;
  }> = [
    { id: 'hadrons', label: isEn ? 'Hadron Studio' : 'Cấu trúc Hadron', icon: Atom },
    { id: 'quarks', label: isEn ? 'Quark Database' : 'CSDL Quark', icon: Database },
    { id: 'qcd', label: isEn ? 'QCD & Gluons' : 'QCD & Gluon', icon: Layers },
    { id: 'confinement', label: isEn ? 'Confinement & Jets' : 'Giam cầm & Jets', icon: Flame },
    { id: 'interactions', label: isEn ? 'Interactions' : 'Tương tác', icon: GitBranch },
    { id: 'bridge', label: isEn ? 'R04 Bridge' : 'Cầu nối R04', icon: BookOpen },
    { id: 'equations', label: isEn ? 'Equations' : 'Phương trình', icon: Calculator },
    { id: 'validation', label: isEn ? 'Validation' : 'Kiểm chứng', icon: ShieldCheck },
  ];

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.035) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {/* Top Subsystem Header & R04 Integration Link */}
        <div className="flex flex-col gap-4 border-b border-cyan-500/20 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-cyan-400">
              <a
                href="#/chemistry/radiation"
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-[#0A1224] px-2 py-0.5 text-[11px] text-cyan-200 hover:border-cyan-400 hover:text-cyan-100"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>{isEn ? 'R04 Radiation Studio' : 'Quay lại R04 Bức xạ'}</span>
              </a>
              <span aria-hidden="true">·</span>
              <span>QP · QUARK PHYSICS & QCD</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-400">{QP_DATA_VERSION}</span>
            </div>
            <h1
              className="mt-2 font-display text-2xl font-medium text-cyan-50 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              {isEn
                ? 'Quark Physics & Quantum Chromodynamics (QCD) Lab'
                : 'Phân hệ Vật lý Quark & Sắc động lực học Lượng tử (QCD)'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] text-violet-200">
              {vizMode}
            </span>
          </div>
        </div>

        {/* Multi-Tab Navigation Bar (flex-wrap for 390px mobile safety) */}
        <nav
          aria-label={isEn ? 'Quark Physics Modules' : 'Các mô-đun Vật lý Quark'}
          className="mt-4 flex flex-wrap gap-1.5 rounded-xl border border-cyan-500/25 bg-[#0A1224] p-1.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Module Workspace */}
        <div className="mt-5">
          {activeTab === 'hadrons' && (
            <HadronStructureView
              projectionMode={projectionMode}
              onChangeProjectionMode={setProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={setVizMode}
              lang={lang}
            />
          )}
          {activeTab === 'quarks' && <QuarkDatabaseView lang={lang} />}
          {activeTab === 'qcd' && <QcdExplorerView lang={lang} />}
          {activeTab === 'confinement' && (
            <ConfinementHadronizationView
              projectionMode={projectionMode}
              onChangeProjectionMode={setProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={setVizMode}
              lang={lang}
            />
          )}
          {activeTab === 'interactions' && (
            <InteractionsAnalysisView
              section="interactions"
              projectionMode={projectionMode}
              onChangeProjectionMode={setProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={setVizMode}
              lang={lang}
            />
          )}
          {activeTab === 'bridge' && (
            <InteractionsAnalysisView
              section="bridge"
              projectionMode={projectionMode}
              onChangeProjectionMode={setProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={setVizMode}
              lang={lang}
            />
          )}
          {activeTab === 'equations' && (
            <InteractionsAnalysisView
              section="equations"
              projectionMode={projectionMode}
              onChangeProjectionMode={setProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={setVizMode}
              lang={lang}
            />
          )}
          {activeTab === 'validation' && <QuarkValidationView lang={lang} />}
        </div>
      </div>
    </div>
  );
}
