import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Atom,
  BookOpen,
  Box,
  CheckCircle2,
  Compass,
  FlaskConical,
  Layers,
  Play,
  Search,
  ShieldCheck,
  Sigma,
  XCircle,
} from 'lucide-react';
import type { EntitiesSummaryPayload } from '../components/interactionStudio/ReferencesAndEntitiesPanels';

const EquationsAndConstantsPanel = lazy(() =>
  import('../components/interactionStudio/EquationsAndConstantsPanel').then((m) => ({
    default: m.EquationsAndConstantsPanel,
  }))
);
const ExperimentDetailPanel = lazy(() =>
  import('../components/interactionStudio/ExperimentDetailPanel').then((m) => ({
    default: m.ExperimentDetailPanel,
  }))
);
const LabWorkspace = lazy(() =>
  import('../components/interactionStudio/lab/LabWorkspace').then((m) => ({
    default: m.LabWorkspace,
  }))
);
const P3PhysicalLabWorkspace = lazy(() =>
  import('../components/interactionStudio/p3/P3PhysicalLabWorkspace').then((m) => ({
    default: m.P3PhysicalLabWorkspace,
  }))
);
const P4ChemicalLabWorkspace = lazy(() =>
  import('../components/interactionStudio/p4/P4ChemicalLabWorkspace').then((m) => ({
    default: m.P4ChemicalLabWorkspace,
  }))
);
const MolecularAndMaterialDataPanel = lazy(() =>
  import('../components/interactionStudio/ReferencesAndEntitiesPanels').then((m) => ({
    default: m.MolecularAndMaterialDataPanel,
  }))
);
const ScientificReferencesPanel = lazy(() =>
  import('../components/interactionStudio/ReferencesAndEntitiesPanels').then((m) => ({
    default: m.ScientificReferencesPanel,
  }))
);

function StudioChunkFallback({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-8 text-center font-mono text-xs text-cyan-300/80">
      Loading {label}...
    </div>
  );
}
import { SCIENTIFIC_EQUATIONS_BY_ID } from '../chemistry/interactionStudio/equationsRegistry';
import type { P2DemonstratorId } from '../chemistry/interactionStudio/p2/types';
import { mapP1ExperimentToP3Module } from '../chemistry/interactionStudio/p3/modulesRegistry';
import type { P3ModuleId } from '../chemistry/interactionStudio/p3/types';
import { mapP1ExperimentToP4Target } from '../chemistry/interactionStudio/p4/p4ValidationSuite';
import type { P4ModuleId } from '../chemistry/interactionStudio/p4/types';
import type {
  EducationLevel,
  HydratedExperimentRecord,
  InteractionCategory,
  InteractionDomain,
  ModelType,
  PublicationStatus,
  ScientificConstant,
  ScientificEquation,
  ValidationCheckStatus,
  ValidationQualityStatus,
} from '../chemistry/interactionStudio/types';

export type StudioSection =
  | 'overview'
  | 'lab'
  | 'physical_lab'
  | 'chemical_lab'
  | 'physical'
  | 'chemical'
  | 'experiments'
  | 'equations'
  | 'entities'
  | 'references';

interface ExperimentListItem {
  id: string;
  slug: string;
  title: string;
  alternativeNames: string[];
  category: string;
  subcategory: string;
  domain: InteractionDomain;
  educationLevel: EducationLevel;
  description: string;
  modelType: ModelType;
  accuracyLevel: ValidationQualityStatus;
  validationStatus: ValidationCheckStatus;
  publicationStatus: PublicationStatus;
  version: string;
  renderReadiness: string;
  missingDataCount: number;
  entityCount: number;
  equationCount: number;
}

interface OverviewPayload {
  schemaVersion: string;
  updatedAt: string;
  counts: {
    physicalCategories: number;
    chemicalCategories: number;
    totalCategories: number;
    experiments: number;
    physicalExperiments: number;
    chemicalExperiments: number;
    crossDomainExperiments: number;
    equations: number;
    constants: number;
    references: number;
    reusedReactionChamberCompounds: number;
    reusedReactionChamberReactions: number;
    supplementaryP1Entities: number;
  };
  integritySummary: {
    constantsPassed: boolean;
    avogadroAligned: boolean;
    equationsPassed: boolean;
    antiDuplicationPassed: boolean;
    experimentsPassed: number;
    experimentsWithWarnings: number;
    experimentsFailed: number;
  };
}

function ValidationGlyph({ status }: { status: ValidationCheckStatus }) {
  if (status === 'PASSED') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>PASSED</span>
      </span>
    );
  }
  if (status === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        <span>WARNING</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-rose-300">
      <XCircle className="h-3 w-3 shrink-0" />
      <span>FAILED</span>
    </span>
  );
}

interface InteractionStudioPageProps {
  initialSection?: StudioSection;
}

export function InteractionStudioPage({ initialSection = 'overview' }: InteractionStudioPageProps) {
  const [section, setSection] = useState<StudioSection>(initialSection);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [categories, setCategories] = useState<InteractionCategory[]>([]);
  const [experiments, setExperiments] = useState<ExperimentListItem[]>([]);
  const [totalExperiments, setTotalExperiments] = useState(0);
  const [selectedExperiment, setSelectedExperiment] = useState<HydratedExperimentRecord | null>(null);
  const [equations, setEquations] = useState<ScientificEquation[]>([]);
  const [constants, setConstants] = useState<ScientificConstant[]>([]);
  const [entitiesData, setEntitiesData] = useState<EntitiesSummaryPayload | null>(null);
  const [references, setReferences] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [revalidating, setRevalidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [labTarget, setLabTarget] = useState<
    | { kind: 'demonstrator'; id: P2DemonstratorId }
    | { kind: 'p1_experiment'; experiment: HydratedExperimentRecord }
  >({ kind: 'demonstrator', id: 'DEMO_A_MOLECULAR' });
  const [p3ModuleTarget, setP3ModuleTarget] = useState<P3ModuleId>('mod_04_electrostatics');
  const [p4Target, setP4Target] = useState<{ moduleId: P4ModuleId; reactionId: string }>({
    moduleId: 'mod_02_acid_base',
    reactionId: 'C-002',
  });

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  // Filters for Experiment Library
  const [searchQ, setSearchQ] = useState('');
  const [domainFilter, setDomainFilter] = useState<InteractionDomain | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [educationFilter, setEducationFilter] = useState<EducationLevel | 'ALL'>('ALL');
  const [mechanismFilter, setMechanismFilter] = useState('');
  const [modelTypeFilter, setModelTypeFilter] = useState<ModelType | 'ALL'>('ALL');
  const [validationFilter, setValidationFilter] = useState<ValidationCheckStatus | 'ALL'>('ALL');

  const filterAbortRef = useRef<AbortController | null>(null);
  const [debouncedSearchQ, setDebouncedSearchQ] = useState('');
  const [debouncedMechanismFilter, setDebouncedMechanismFilter] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearchQ(searchQ);
      setDebouncedMechanismFilter(mechanismFilter);
    }, 180);
    return () => window.clearTimeout(t);
  }, [searchQ, mechanismFilter]);

  const loadBaseData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, catRes, eqRes, constRes, refRes] = await Promise.all([
        fetch('/api/chem/interaction-studio/overview', { signal }),
        fetch('/api/chem/interaction-studio/categories', { signal }),
        fetch('/api/chem/interaction-studio/equations', { signal }),
        fetch('/api/chem/interaction-studio/constants', { signal }),
        fetch('/api/chem/interaction-studio/references', { signal }),
      ]);
      if (!ovRes.ok || !catRes.ok) {
        throw new Error('Failed to load Interaction Studio foundation data.');
      }
      const [ovJson, catJson, eqJson, constJson, refJson] = await Promise.all([
        ovRes.json(),
        catRes.json(),
        eqRes.json(),
        constRes.json(),
        refRes.json(),
      ]);
      if (signal?.aborted) return;
      setOverview(ovJson);
      setCategories(catJson.categories ?? []);
      setEquations(eqJson.equations ?? []);
      setConstants(constJson.constants ?? []);
      setReferences(refJson.references ?? []);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Interaction Studio API.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const fetchFilteredExperiments = useCallback(async (externalSignal?: AbortSignal) => {
    filterAbortRef.current?.abort();
    const ctrl = new AbortController();
    filterAbortRef.current = ctrl;
    const onExternalAbort = () => ctrl.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const params = new URLSearchParams();
    if (debouncedSearchQ.trim()) params.set('q', debouncedSearchQ.trim());
    if (domainFilter !== 'ALL') params.set('domain', domainFilter);
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
    if (educationFilter !== 'ALL') params.set('educationLevel', educationFilter);
    if (debouncedMechanismFilter.trim()) params.set('mechanism', debouncedMechanismFilter.trim());
    if (modelTypeFilter !== 'ALL') params.set('modelType', modelTypeFilter);
    if (validationFilter !== 'ALL') params.set('validationStatus', validationFilter);

    try {
      const res = await fetch(`/api/chem/interaction-studio/experiments?${params.toString()}`, {
        signal: ctrl.signal,
      });
      if (!res.ok || ctrl.signal.aborted) return;
      const data = await res.json();
      if (ctrl.signal.aborted) return;
      setExperiments(data.items ?? []);
      setTotalExperiments(data.total ?? 0);
    } catch (err) {
      if (ctrl.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      // handled gracefully by keeping current list
    } finally {
      externalSignal?.removeEventListener('abort', onExternalAbort);
      if (filterAbortRef.current === ctrl) filterAbortRef.current = null;
    }
  }, [
    debouncedSearchQ,
    domainFilter,
    categoryFilter,
    educationFilter,
    debouncedMechanismFilter,
    modelTypeFilter,
    validationFilter,
  ]);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadBaseData(ctrl.signal);
    return () => ctrl.abort();
  }, [loadBaseData]);

  useEffect(() => {
    const ctrl = new AbortController();
    void fetchFilteredExperiments(ctrl.signal);
    return () => ctrl.abort();
  }, [fetchFilteredExperiments]);

  useEffect(() => {
    if (section !== 'entities' || entitiesData) return;
    const ctrl = new AbortController();
    void fetch('/api/chem/interaction-studio/entities', { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => {
        if (!ctrl.signal.aborted) setEntitiesData(d);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [section, entitiesData]);

  const fetchHydratedExperimentById = useCallback(async (id: string): Promise<HydratedExperimentRecord | null> => {
    try {
      const res = await fetch(`/api/chem/interaction-studio/experiments/${encodeURIComponent(id)}`);
      if (!res.ok) return null;
      const data = await res.json();
      return (data.experiment as HydratedExperimentRecord) ?? null;
    } catch {
      return null;
    }
  }, []);

  const openExperimentDetail = async (id: string) => {
    setSection('experiments');
    const exp = await fetchHydratedExperimentById(id);
    if (exp) {
      setSelectedExperiment(exp);
    }
  };

  const launchExperimentInLab = async (expOrId: HydratedExperimentRecord | string) => {
    const hydrated =
      typeof expOrId === 'string' ? await fetchHydratedExperimentById(expOrId) : expOrId;
    if (!hydrated) return;
    setLabTarget({ kind: 'p1_experiment', experiment: hydrated });
    setSection('lab');
  };

  const handleRevalidate = async (experimentId?: string) => {
    setRevalidating(true);
    try {
      await fetch('/api/chem/interaction-studio/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(experimentId ? { experimentId } : {}),
      });
      await Promise.all([loadBaseData(), fetchFilteredExperiments()]);
      if (experimentId) {
        await openExperimentDetail(experimentId);
      }
    } finally {
      setRevalidating(false);
    }
  };

  const physicalCategories = useMemo(
    () => categories.filter((c) => c.domain === 'PHYSICAL'),
    [categories]
  );
  const chemicalCategories = useMemo(
    () => categories.filter((c) => c.domain === 'CHEMICAL'),
    [categories]
  );
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const launchP3Module = (modId: P3ModuleId) => {
    setP3ModuleTarget(modId);
    setSection('physical_lab');
  };

  const launchP4Reaction = (moduleId: P4ModuleId, reactionId: string) => {
    setP4Target({ moduleId, reactionId });
    setSection('chemical_lab');
  };

  const navTabs: Array<{ id: StudioSection; label: string; icon: typeof Compass }> = [
    { id: 'overview', label: 'Overview', icon: Compass },
    { id: 'lab', label: 'Lab Workspace (2.5D)', icon: Box },
    { id: 'physical_lab', label: 'Physical Lab (P3)', icon: Activity },
    { id: 'chemical_lab', label: 'Chemical Lab (P4)', icon: FlaskConical },
    { id: 'physical', label: 'Physical Interaction', icon: Layers },
    { id: 'chemical', label: 'Chemical Interaction', icon: FlaskConical },
    { id: 'experiments', label: 'Experiment Library', icon: ShieldCheck },
    { id: 'equations', label: 'Scientific Equations', icon: Sigma },
    { id: 'entities', label: 'Molecular & Material Data', icon: Atom },
    { id: 'references', label: 'Scientific References', icon: BookOpen },
  ];

  const jumpToCategoryExperiments = (catId: string) => {
    setSelectedExperiment(null);
    setDomainFilter('ALL');
    setCategoryFilter(catId);
    setSection('experiments');
  };

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.04) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <main className="mx-auto max-w-7xl px-5 pt-10 pb-14 sm:px-8">
        {/* Studio Header */}
        <header className="border-b border-cyan-500/20 pb-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-cyan-400">
                ChemLab · Interaction Studio · P1 Library &amp; P2 2.5D Engine
              </p>
              <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-cyan-50 sm:text-4xl">
                Physical &amp; Chemical Interaction Studio
              </h1>
              <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-slate-300/90">
                Structured scientific knowledge foundation (P1) integrated with the reusable Interactive 2.5D Laboratory Engine (P2) for multi-layered visualization, manipulation, analytical evaluation, and observation logging.
              </p>
            </div>

            {overview && (
              <dl className="grid grid-cols-3 gap-5 border-t border-cyan-500/20 pt-4 lg:border-t-0 lg:pt-0 shrink-0">
                <div>
                  <dt className="font-mono text-2xl font-medium tabular-nums text-cyan-300">
                    {overview.counts.totalCategories}
                  </dt>
                  <dd className="text-xs text-slate-400">categories (12P + 12C)</dd>
                </div>
                <div>
                  <dt className="font-mono text-2xl font-medium tabular-nums text-cyan-300">
                    {overview.counts.experiments}
                  </dt>
                  <dd className="text-xs text-slate-400">initial experiments</dd>
                </div>
                <div>
                  <dt className="font-mono text-2xl font-medium tabular-nums text-cyan-300">
                    {overview.counts.equations} / {overview.counts.constants}
                  </dt>
                  <dd className="text-xs text-slate-400">equations / constants</dd>
                </div>
              </dl>
            )}
          </div>

          {/* 7 Required Section Tabs */}
          <nav
            aria-label="Interaction Studio sections"
            className="mt-6 flex flex-wrap gap-1.5"
          >
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSection(tab.id);
                    if (tab.id !== 'experiments') setSelectedExperiment(null);
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-cyan-400 bg-cyan-400 text-[#040814] font-semibold'
                      : 'border-cyan-500/25 bg-[#0A1224] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {errorMsg && (
          <div className="mt-6 rounded-xl border border-rose-400/40 bg-[#0A1224] p-4 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="mt-8 rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-8 text-sm text-slate-400">
            Loading Interaction Studio knowledge library…
          </div>
        ) : (
          <div className="mt-8">
            {/* SECTION 1: OVERVIEW */}
            {section === 'overview' && overview && (
              <div className="space-y-8">
                {/* P2 2.5D Laboratory Quick Launch */}
                <section className="rounded-2xl border border-cyan-400/40 bg-[#0A1224] p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-300">
                        P2 · Interactive 2.5D Laboratory Engine
                      </div>
                      <h2 className="mt-1 font-display text-xl font-medium text-cyan-50">
                        Launch the Interactive 2.5D Workspace &amp; Demonstrators
                      </h2>
                      <p className="mt-1 max-w-2xl text-xs text-slate-300">
                        Inspect atoms, bonds, hydration shells, reaction stages, and analytical SI Coulomb forces in a multi-layered Three.js 2.5D environment with timeline playback and observation logging.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setLabTarget({ kind: 'demonstrator', id: 'DEMO_A_MOLECULAR' });
                          setSection('lab');
                        }}
                        className="inline-flex items-center gap-2 rounded-xl border border-cyan-400 bg-cyan-400 px-4 py-2.5 text-xs font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Open 2.5D Lab Workspace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => launchP3Module('mod_04_electrostatics')}
                        className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 whitespace-nowrap"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Open Physical Lab (P3)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => launchP4Reaction('mod_02_acid_base', 'C-002')}
                        className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 whitespace-nowrap"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        <span>Mở Chemical Lab (P4)</span>
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-cyan-500/15 pt-3.5">
                    {(
                      [
                        ['DEMO_A_MOLECULAR', 'Demo A · Molecular & Bond Inspection'],
                        ['DEMO_B_HBOND', 'Demo B · H₂O Hydrogen Bond'],
                        ['DEMO_C_ION_HYDRATION', 'Demo C · Na⁺ / Cl⁻ Hydration'],
                        ['DEMO_D_REACTION_TIMELINE', 'Demo D · AgNO₃ + NaCl Timeline'],
                        ['DEMO_E_COULOMB_PHYSICAL', 'Demo E · Analytical Coulomb (SI)'],
                      ] as Array<[P2DemonstratorId, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setLabTarget({ kind: 'demonstrator', id });
                          setSection('lab');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-1.5 font-mono text-[11px] text-cyan-200 hover:border-cyan-400 hover:text-cyan-50 whitespace-nowrap"
                      >
                        <Box className="h-3 w-3 text-cyan-400" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5">
                    <div className="font-mono text-xs uppercase tracking-wider text-cyan-400">
                      Branch A · Physical Interaction
                    </div>
                    <div className="mt-2 font-mono text-3xl font-medium tabular-nums text-cyan-50">
                      {overview.counts.physicalCategories} categories
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      Hydrogen bonding, intermolecular forces, ion–dipole, electrostatics, diffusion, Brownian motion, thermal motion, heat transfer, phase transitions, surface & adsorption, light–matter.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('physical')}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                    >
                      <span>Inspect Physical Catalog</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5">
                    <div className="font-mono text-xs uppercase tracking-wider text-cyan-400">
                      Branch B · Chemical Interaction
                    </div>
                    <div className="mt-2 font-mono text-3xl font-medium tabular-nums text-cyan-50">
                      {overview.counts.chemicalCategories} categories
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      Proton transfer, acid–base, precipitation, oxidation–reduction, dissolution & hydration, dynamic equilibrium, kinetics, catalysis, bonding, organic reactions, electrochemistry, enzymes.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('chemical')}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                    >
                      <span>Inspect Chemical Catalog</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5">
                    <div className="font-mono text-xs uppercase tracking-wider text-cyan-400">
                      Zero-Duplication Integration
                    </div>
                    <div className="mt-2 font-mono text-3xl font-medium tabular-nums text-cyan-50">
                      {overview.counts.reusedReactionChamberCompounds} / {overview.counts.reusedReactionChamberReactions}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      Reuses existing ReactionChamber compounds & reactions plus VERIFIED_MOLECULE_PRESETS and radiationData.ts constants directly by ID. Only {overview.counts.supplementaryP1Entities} absent entities stored separately.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('entities')}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                    >
                      <span>Inspect Linked Entities</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </section>

                {/* Integrity & P2-P5 Readiness Summary */}
                <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/15 pb-4">
                    <div>
                      <h2 className="font-display text-xl font-medium text-cyan-50">
                        P1 Integrity Audit & P2–P5 Architecture Readiness
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Honest validation status: experiments with unprovided elementary mechanisms or missing force-field parameters are flagged WARNING/DRAFT rather than falsely marked PASSED.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={revalidating}
                      onClick={() => void handleRevalidate()}
                      className="rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3.5 py-2 text-xs font-medium text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {revalidating ? 'Running Integrity Suite…' : 'Run Global P1 Audit'}
                    </button>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                    <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
                      <div className="font-mono text-slate-400">Constants & Avogadro Sync</div>
                      <div className="mt-1.5 font-mono text-sm text-emerald-300">
                        {overview.integritySummary.constantsPassed && overview.integritySummary.avogadroAligned
                          ? '✓ PASSED (CODATA 2022 synced)'
                          : '✕ FAILED'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
                      <div className="font-mono text-slate-400">Anti-Duplication Check</div>
                      <div className="mt-1.5 font-mono text-sm text-emerald-300">
                        {overview.integritySummary.antiDuplicationPassed
                          ? '✓ PASSED (0 duplicated molecules)'
                          : '✕ FAILED'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
                      <div className="font-mono text-slate-400">Experiment Audits</div>
                      <div className="mt-1.5 font-mono text-sm text-slate-200 tabular-nums">
                        {overview.integritySummary.experimentsPassed} PASSED · {overview.integritySummary.experimentsWithWarnings} WARNING · {overview.integritySummary.experimentsFailed} FAILED
                      </div>
                    </div>
                    <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
                      <div className="font-mono text-slate-400">P2–P5 Readiness</div>
                      <div className="mt-1.5 font-mono text-sm text-cyan-300">
                        P2 2.5D &amp; P3 Physical Lab Active · P4–P5 Ready
                      </div>
                    </div>
                  </div>
                </section>

                {/* Quick Access to Initial 12 Experiments */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-medium text-cyan-50">
                      Initial 12 Representative Experiments (P-001..P-006 & C-001..C-006)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('experiments')}
                      className="text-xs font-medium text-cyan-300 hover:underline whitespace-nowrap"
                    >
                      Open full filterable library →
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {experiments.slice(0, 12).map((exp) => (
                      <article
                        key={exp.id}
                        className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-left transition-colors hover:border-cyan-400/60 hover:bg-[#0E1830]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="text-cyan-400">{exp.domain} · {exp.id}</span>
                            <ValidationGlyph status={exp.validationStatus} />
                          </div>
                          <h3 className="mt-1.5 font-medium text-cyan-50">{exp.title}</h3>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-400">{exp.description}</p>
                        </div>
                        <div className="mt-3 space-y-2 border-t border-cyan-500/10 pt-2">
                          <div className="font-mono text-[11px] text-slate-400">
                            {exp.accuracyLevel} · {exp.publicationStatus} · {exp.renderReadiness}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void openExperimentDetail(exp.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                            >
                              <span>Inspect</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(() => {
                                const p3Mod = mapP1ExperimentToP3Module(exp.id);
                                return p3Mod ? (
                                  <button
                                    type="button"
                                    onClick={() => launchP3Module(p3Mod)}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap"
                                  >
                                    <Activity className="h-3 w-3" />
                                    <span>Physical Lab</span>
                                  </button>
                                ) : null;
                              })()}
                              {(() => {
                                const p4Mapped = mapP1ExperimentToP4Target(exp.id);
                                return p4Mapped ? (
                                  <button
                                    type="button"
                                    onClick={() => launchP4Reaction(p4Mapped.moduleId, p4Mapped.reactionId)}
                                    className="inline-flex items-center gap-1 rounded-md border border-cyan-400/45 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap"
                                  >
                                    <FlaskConical className="h-3 w-3" />
                                    <span>Chemical Lab</span>
                                  </button>
                                ) : null;
                              })()}
                              <button
                                type="button"
                                onClick={() => void launchExperimentInLab(exp.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
                              >
                                <Play className="h-3 w-3" />
                                <span>Launch in 2.5D</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* SECTION 2: PHYSICAL INTERACTION CATEGORIES */}
            {section === 'physical' && (
              <div className="space-y-5">
                <div className="border-b border-cyan-500/20 pb-3">
                  <h2 className="font-display text-2xl font-medium text-cyan-50">
                    Physical Interaction Catalog ({physicalCategories.length} Categories)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Extensible domain taxonomy defining physical mechanisms, governing equations, SI parameters, observable phenomena, P2 visualization hints, and model limits.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {physicalCategories.map((cat) => (
                    <article
                      key={cat.id}
                      className="flex flex-col justify-between rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5 text-xs"
                    >
                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[11px] text-cyan-400 tabular-nums">
                            P-{String(cat.order).padStart(2, '0')} · PHYSICAL
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">{cat.slug}</span>
                        </div>
                        <h3 className="font-display text-xl font-medium text-cyan-50">{cat.name}</h3>
                        <p className="leading-relaxed text-slate-300">{cat.scientificDefinition}</p>
                        <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-3">
                          <div className="font-mono text-[11px] uppercase text-cyan-300">Physical Mechanism</div>
                          <p className="mt-1 text-slate-300">{cat.mechanismDescription}</p>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <div className="font-mono text-[11px] uppercase text-slate-400">Parameters & Units</div>
                            <ul className="mt-1 space-y-0.5 text-slate-300">
                              {cat.parametersAndUnits.map((p) => (
                                <li key={p.symbol}>
                                  <span className="font-mono text-cyan-200">{p.symbol}</span> [{p.unit}] — {p.name}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <div className="font-mono text-[11px] uppercase text-slate-400">Relevant Equations</div>
                            <ul className="mt-1 space-y-0.5 text-slate-300">
                              {cat.equationIds.map((eqId) => (
                                <li key={eqId}>{SCIENTIFIC_EQUATIONS_BY_ID.get(eqId)?.name ?? eqId}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[11px] uppercase text-slate-400">Suggested Visualization (P2+)</div>
                          <p className="mt-0.5 text-slate-300">{cat.suggestedVisualizationType}</p>
                        </div>
                        <div>
                          <div className="font-mono text-[11px] uppercase text-amber-300/90">Model Limitations</div>
                          <ul className="mt-0.5 list-disc pl-4 text-slate-400">
                            {cat.modelLimitations.map((lim, i) => (
                              <li key={i}>{lim}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      <div className="mt-4 border-t border-cyan-500/15 pt-3">
                        <button
                          type="button"
                          onClick={() => jumpToCategoryExperiments(cat.id)}
                          className="inline-flex items-center gap-1.5 font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                        >
                          <span>Filter experiments in {cat.name}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* SECTION 3: CHEMICAL INTERACTION CATEGORIES */}
            {section === 'chemical' && (
              <div className="space-y-5">
                <div className="border-b border-cyan-500/20 pb-3">
                  <h2 className="font-display text-2xl font-medium text-cyan-50">
                    Chemical Interaction Catalog ({chemicalCategories.length} Categories)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Structured chemical reactivity categories specifying representative reactants/products, structures, balanced equations, mechanisms, conditions, observable changes, and model limits.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {chemicalCategories.map((cat) => (
                    <article
                      key={cat.id}
                      className="flex flex-col justify-between rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5 text-xs"
                    >
                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[11px] text-cyan-400 tabular-nums">
                            C-{String(cat.order).padStart(2, '0')} · CHEMICAL
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">{cat.slug}</span>
                        </div>
                        <h3 className="font-display text-xl font-medium text-cyan-50">{cat.name}</h3>
                        <p className="leading-relaxed text-slate-300">{cat.scientificDefinition}</p>

                        {cat.balancedEquationExample && (
                          <div className="rounded-xl border border-cyan-500/20 bg-[#040814] px-3.5 py-2.5 font-mono text-cyan-200">
                            {cat.balancedEquationExample}
                          </div>
                        )}

                        <div>
                          <div className="font-mono text-[11px] uppercase text-cyan-300">Mechanism / Conceptual Pathway</div>
                          <p className="mt-1 text-slate-300">{cat.mechanismDescription}</p>
                        </div>

                        {cat.molecularOrIonicStructuresSummary && (
                          <div>
                            <div className="font-mono text-[11px] uppercase text-slate-400">Molecular / Ionic Structures</div>
                            <p className="mt-0.5 text-slate-300">{cat.molecularOrIonicStructuresSummary}</p>
                          </div>
                        )}

                        {cat.conditionsSummary && (
                          <div>
                            <div className="font-mono text-[11px] uppercase text-slate-400">Conditions</div>
                            <p className="mt-0.5 text-slate-300">{cat.conditionsSummary}</p>
                          </div>
                        )}

                        {cat.observableChanges && (
                          <div>
                            <div className="font-mono text-[11px] uppercase text-slate-400">Observable Changes</div>
                            <ul className="mt-0.5 list-disc pl-4 text-slate-300">
                              {cat.observableChanges.map((oc, i) => (
                                <li key={i}>{oc}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div>
                          <div className="font-mono text-[11px] uppercase text-amber-300/90">Model Limitations</div>
                          <ul className="mt-0.5 list-disc pl-4 text-slate-400">
                            {cat.modelLimitations.map((lim, i) => (
                              <li key={i}>{lim}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      <div className="mt-4 border-t border-cyan-500/15 pt-3">
                        <button
                          type="button"
                          onClick={() => jumpToCategoryExperiments(cat.id)}
                          className="inline-flex items-center gap-1.5 font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                        >
                          <span>Filter experiments in {cat.name}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* SECTION 4: EXPERIMENT LIBRARY (SEARCH, FILTER, CARDS, DETAIL) */}
            {section === 'experiments' && (
              selectedExperiment ? (
                <Suspense fallback={<StudioChunkFallback label="Experiment Detail" />}>
                  <ExperimentDetailPanel
                    experiment={selectedExperiment}
                    onBack={() => setSelectedExperiment(null)}
                    onRevalidate={(id) => void handleRevalidate(id)}
                    onLaunchInLab={(exp) => void launchExperimentInLab(exp)}
                    onLaunchInPhysicalLab={(modId) => launchP3Module(modId)}
                    onLaunchInChemicalLab={(modId, rxnId) => launchP4Reaction(modId, rxnId)}
                    revalidating={revalidating}
                  />
                </Suspense>
              ) : (
                <div className="space-y-6">
                  {/* Search & Filter Controls */}
                  <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5 space-y-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400/70" />
                        <input
                          type="text"
                          value={searchQ}
                          onChange={(e) => setSearchQ(e.target.value)}
                          placeholder="Search scientific terms, chemical names, formulas (e.g. H2O, AgCl, Coulomb, proton)…"
                          className="h-10 w-full rounded-xl border border-cyan-500/30 bg-[#040814] pl-9 pr-3 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <div className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                        Showing {experiments.length} of {totalExperiments} records
                      </div>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                      <select
                        aria-label="Filter by domain"
                        value={domainFilter}
                        onChange={(e) => setDomainFilter(e.target.value as InteractionDomain | 'ALL')}
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="ALL">Domain: All</option>
                        <option value="PHYSICAL">Physical</option>
                        <option value="CHEMICAL">Chemical</option>
                        <option value="CROSS_DOMAIN">Cross-Domain</option>
                      </select>

                      <select
                        aria-label="Filter by topic category"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="ALL">Topic: All Categories</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.domain === 'PHYSICAL' ? 'P · ' : 'C · '}
                            {cat.name}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Filter by education level"
                        value={educationFilter}
                        onChange={(e) => setEducationFilter(e.target.value as EducationLevel | 'ALL')}
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="ALL">Level: All</option>
                        <option value="Grade 10">Grade 10</option>
                        <option value="Grade 11">Grade 11</option>
                        <option value="Grade 12">Grade 12</option>
                        <option value="Undergraduate">Undergraduate</option>
                      </select>

                      <input
                        type="text"
                        aria-label="Filter by mechanism"
                        value={mechanismFilter}
                        onChange={(e) => setMechanismFilter(e.target.value)}
                        placeholder="Mechanism keyword…"
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />

                      <select
                        aria-label="Filter by model type"
                        value={modelTypeFilter}
                        onChange={(e) => setModelTypeFilter(e.target.value as ModelType | 'ALL')}
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="ALL">Model: All</option>
                        <option value="Conceptual">Conceptual</option>
                        <option value="Thermodynamic">Thermodynamic</option>
                        <option value="Kinetic">Kinetic</option>
                        <option value="Electrostatic">Electrostatic</option>
                        <option value="Molecular Mechanics">Molecular Mechanics</option>
                        <option value="Transport">Transport</option>
                        <option value="Empirical">Empirical</option>
                      </select>

                      <select
                        aria-label="Filter by validation status"
                        value={validationFilter}
                        onChange={(e) => setValidationFilter(e.target.value as ValidationCheckStatus | 'ALL')}
                        className="h-9 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="ALL">Validation: All</option>
                        <option value="PASSED">PASSED</option>
                        <option value="WARNING">WARNING</option>
                        <option value="FAILED">FAILED</option>
                      </select>
                    </div>
                  </section>

                  {/* Experiment Cards */}
                  {experiments.length === 0 ? (
                    <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-8 text-center text-sm text-slate-400">
                      No experiments match the active search or filter criteria.
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {experiments.map((exp) => (
                        <article
                          key={exp.id}
                          className="flex flex-col justify-between rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5 transition-colors hover:border-cyan-400/60"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] uppercase text-cyan-400">
                                {exp.domain} · {categoryNameById.get(exp.category) ?? exp.category}
                              </span>
                              <ValidationGlyph status={exp.validationStatus} />
                            </div>
                            <h3 className="mt-2 font-display text-xl font-medium text-cyan-50">
                              {exp.title}
                            </h3>
                            <p className="mt-2 text-xs leading-relaxed text-slate-300">
                              {exp.description}
                            </p>
                          </div>

                          <div className="mt-4 space-y-2 border-t border-cyan-500/15 pt-3 text-[11px] font-mono text-slate-400 tabular-nums">
                            <div>
                              Data: {exp.accuracyLevel} · Pub: {exp.publicationStatus} · v{exp.version}
                            </div>
                            <div>
                              P2 Readiness: {exp.renderReadiness} · {exp.entityCount} entities · {exp.equationCount} eqs
                            </div>
                            {exp.missingDataCount > 0 && (
                              <div className="text-amber-300">
                                △ {exp.missingDataCount} missing/pending data item(s)
                              </div>
                            )}
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void openExperimentDetail(exp.id)}
                                className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                              >
                                <span>Inspect Structured Record</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void launchExperimentInLab(exp.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1.5 font-sans text-xs font-medium text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>Launch in 2.5D Lab</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {/* SECTION 2: P2 INTERACTIVE 2.5D LAB WORKSPACE */}
            {section === 'lab' && (
              <Suspense fallback={<StudioChunkFallback label="2.5D Interaction Lab" />}>
                <LabWorkspace
                  initialTarget={labTarget}
                  p1Experiments={experiments.map((e) => ({
                    id: e.id,
                    title: e.title,
                    domain: e.domain,
                  }))}
                  onLoadP1ExperimentById={fetchHydratedExperimentById}
                />
              </Suspense>
            )}

            {/* SECTION 2B: P3 PHYSICAL INTERACTION LABORATORY */}
            {section === 'physical_lab' && (
              <Suspense fallback={<StudioChunkFallback label="P3 Physical Lab" />}>
                <P3PhysicalLabWorkspace initialModuleId={p3ModuleTarget} />
              </Suspense>
            )}

            {/* SECTION 2C: P4 CHEMICAL INTERACTION LABORATORY */}
            {section === 'chemical_lab' && (
              <Suspense fallback={<StudioChunkFallback label="P4 Chemical Lab" />}>
                <P4ChemicalLabWorkspace
                  initialModuleId={p4Target.moduleId}
                  initialReactionId={p4Target.reactionId}
                />
              </Suspense>
            )}

            {/* SECTION 5: SCIENTIFIC EQUATIONS & CONSTANTS */}
            {section === 'equations' && (
              <Suspense fallback={<StudioChunkFallback label="Equations & Constants" />}>
                <EquationsAndConstantsPanel equations={equations} constants={constants} />
              </Suspense>
            )}

            {/* SECTION 6: MOLECULAR & MATERIAL DATA */}
            {section === 'entities' && (
              <Suspense fallback={<StudioChunkFallback label="Molecular & Material Data" />}>
                <MolecularAndMaterialDataPanel data={entitiesData} />
              </Suspense>
            )}

            {/* SECTION 7: SCIENTIFIC REFERENCES */}
            {section === 'references' && (
              <Suspense fallback={<StudioChunkFallback label="Scientific References" />}>
                <ScientificReferencesPanel references={references} />
              </Suspense>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
