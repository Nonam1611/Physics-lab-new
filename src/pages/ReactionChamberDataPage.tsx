import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSearch,
  FlaskConical,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AcceptanceTestReport } from '../chemistry/reactionChamber/testSuite';
import type {
  ChemicalCompound,
  ChemicalReaction,
  ExternalSourceKey,
  MolecularStructure,
  ReactionChamberDatabase,
  ValidationReport,
  ValidationResultStatus,
} from '../chemistry/reactionChamber/types';
import { useI18n } from '../i18n/translations';

type InspectorTab = 'reactions' | 'compounds' | 'structures' | 'sources' | 'validation';

function safeExternalHref(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '#';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '#';
}

function StatusText({ status }: { status: ValidationResultStatus }) {
  if (status === 'PASSED') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>PASSED</span>
      </span>
    );
  }
  if (status === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>WARNING</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-rose-400">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      <span>FAILED</span>
    </span>
  );
}

export function ReactionChamberDataPage({ embedded = false }: { embedded?: boolean }) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [db, setDb] = useState<ReactionChamberDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>('reactions');

  // Search & filters (Section IX)
  const [searchQuery, setSearchQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [validationFilter, setValidationFilter] = useState<'ALL' | ValidationResultStatus>('ALL');

  // Selection states
  const [selectedReactionId, setSelectedReactionId] = useState<string>('');
  const [selectedCompoundId, setSelectedCompoundId] = useState<string>('');
  const [selectedStructureId, setSelectedStructureId] = useState<string>('');

  // External Source Adapter Console state
  const [adapterSource, setAdapterSource] = useState<'pubchem' | 'chebi' | 'rhea' | 'ord' | 'nist'>('pubchem');
  const [adapterQuery, setAdapterQuery] = useState('acetic acid');
  const [adapterBusy, setAdapterBusy] = useState(false);
  const [adapterOutput, setAdapterOutput] = useState<Record<string, unknown> | null>(null);
  const [adapterNotice, setAdapterNotice] = useState<string | null>(null);
  const [ordJsonText, setOrdJsonText] = useState('');

  // Validation Diagnostic & Acceptance Test state
  const [diagEquation, setDiagEquation] = useState('H2 + O2 -> H2O');
  const [diagReport, setDiagReport] = useState<ValidationReport | null>(null);
  const [testReport, setTestReport] = useState<AcceptanceTestReport | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadDatabase = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/dataset');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as { database: ReactionChamberDatabase };
      setDb(payload.database);
      if (!selectedReactionId && payload.database.reactions.length > 0) {
        setSelectedReactionId(payload.database.reactions[0].id);
      }
      if (!selectedCompoundId && payload.database.compounds.length > 0) {
        setSelectedCompoundId(payload.database.compounds[0].id);
      }
      if (!selectedStructureId && payload.database.structures.length > 0) {
        setSelectedStructureId(payload.database.structures[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Reaction Chamber database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDatabase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sourceMap = useMemo(
    () => new Map((db?.data_sources ?? []).map((s) => [s.source_id, s])),
    [db]
  );
  const compoundMap = useMemo(
    () => new Map((db?.compounds ?? []).map((c) => [c.id, c])),
    [db]
  );
  const speciesMap = useMemo(
    () => new Map((db?.species ?? []).map((s) => [s.id, s])),
    [db]
  );

  // Derived filter options
  const topicOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of db?.reactions ?? []) set.add(r.curriculum_topic);
    return Array.from(set).sort();
  }, [db]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of db?.reactions ?? []) set.add(r.reaction_category);
    return Array.from(set).sort();
  }, [db]);

  const sourceTypeOptions = useMemo(() => {
    const set = new Set<ExternalSourceKey>();
    for (const s of db?.data_sources ?? []) {
      if (s.source_type !== 'reference_literature') set.add(s.source_type);
    }
    return Array.from(set).sort();
  }, [db]);

  // Filtered Reactions
  const filteredReactions = useMemo(() => {
    if (!db) return [];
    const q = searchQuery.trim().toLowerCase();
    return db.reactions.filter((rxn) => {
      if (topicFilter !== 'ALL' && rxn.curriculum_topic !== topicFilter) return false;
      if (categoryFilter !== 'ALL' && rxn.reaction_category !== categoryFilter) return false;
      if (validationFilter !== 'ALL' && rxn.validation_status !== validationFilter) return false;
      if (sourceFilter !== 'ALL') {
        const hasSourceType = rxn.source_records.some(
          (sid) => sourceMap.get(sid)?.source_type === sourceFilter
        );
        if (!hasSourceType) return false;
      }
      if (!q) return true;
      const eqText = db.equations
        .filter((e) => e.reaction_id === rxn.id)
        .map((e) => `${e.display_format} ${e.molecular_equation ?? ''} ${e.net_ionic_equation ?? ''}`)
        .join(' ')
        .toLowerCase();
      const partText = db.participants
        .filter((p) => p.reaction_id === rxn.id)
        .map((p) => {
          const sp = speciesMap.get(p.species_id);
          return sp ? `${sp.species_name} ${sp.chemical_formula}` : '';
        })
        .join(' ')
        .toLowerCase();
      const extIds = Object.values(rxn.provenance.external_identifiers).join(' ').toLowerCase();
      return (
        rxn.reaction_name.toLowerCase().includes(q) ||
        rxn.reaction_code.toLowerCase().includes(q) ||
        rxn.reaction_category.toLowerCase().includes(q) ||
        rxn.alternative_names.some((n) => n.toLowerCase().includes(q)) ||
        eqText.includes(q) ||
        partText.includes(q) ||
        extIds.includes(q)
      );
    });
  }, [db, searchQuery, topicFilter, categoryFilter, sourceFilter, validationFilter, sourceMap, speciesMap]);

  // Filtered Compounds
  const filteredCompounds = useMemo(() => {
    if (!db) return [];
    const q = searchQuery.trim().toLowerCase();
    return db.compounds.filter((c) => {
      if (topicFilter !== 'ALL' && !c.educational_topics.some((t) => t.includes(topicFilter))) {
        // Only filter compounds by topic if query matches or allow all when topic is reaction-specific
      }
      if (sourceFilter !== 'ALL') {
        const hasSourceType = c.source_records.some(
          (sid) => sourceMap.get(sid)?.source_type === sourceFilter
        );
        if (!hasSourceType) return false;
      }
      if (!q) return true;
      return (
        c.canonical_name.toLowerCase().includes(q) ||
        c.chemical_formula.toLowerCase().includes(q) ||
        c.alternative_names.some((n) => n.toLowerCase().includes(q)) ||
        String(c.identifiers.pubchem_cid ?? '').includes(q) ||
        (c.identifiers.chebi_id ?? '').toLowerCase().includes(q) ||
        (c.identifiers.inchikey ?? '').toLowerCase().includes(q) ||
        (c.identifiers.cas_number ?? '').toLowerCase().includes(q)
      );
    });
  }, [db, searchQuery, topicFilter, sourceFilter, sourceMap]);

  // Filtered Structures
  const filteredStructures = useMemo(() => {
    if (!db) return [];
    const q = searchQuery.trim().toLowerCase();
    return db.structures.filter((s) => {
      const cmp = compoundMap.get(s.compound_id);
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        (s.smiles ?? '').toLowerCase().includes(q) ||
        (s.inchikey ?? '').toLowerCase().includes(q) ||
        (cmp?.canonical_name ?? '').toLowerCase().includes(q) ||
        (cmp?.chemical_formula ?? '').toLowerCase().includes(q)
      );
    });
  }, [db, searchQuery, compoundMap]);

  // Filtered Validation Reports
  const filteredReports = useMemo(() => {
    if (!db) return [];
    const q = searchQuery.trim().toLowerCase();
    return db.validation_reports.filter((rep) => {
      if (validationFilter !== 'ALL' && rep.validation_result !== validationFilter) return false;
      if (!q) return true;
      return (
        rep.entity_id.toLowerCase().includes(q) ||
        rep.entity_type.toLowerCase().includes(q) ||
        rep.errors.join(' ').toLowerCase().includes(q) ||
        rep.warnings.join(' ').toLowerCase().includes(q)
      );
    });
  }, [db, searchQuery, validationFilter]);

  const activeReaction: ChemicalReaction | null =
    filteredReactions.find((r) => r.id === selectedReactionId) ??
    filteredReactions[0] ??
    null;

  const activeCompound: ChemicalCompound | null =
    filteredCompounds.find((c) => c.id === selectedCompoundId) ??
    filteredCompounds[0] ??
    null;

  const activeStructure: MolecularStructure | null =
    filteredStructures.find((s) => s.id === selectedStructureId) ??
    filteredStructures[0] ??
    null;

  // Handlers
  const handleRunAdapterSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adapterQuery.trim()) return;
    setAdapterBusy(true);
    setAdapterNotice(null);
    setAdapterOutput(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/adapters/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: adapterSource, query: adapterQuery.trim() }),
      });
      const json = (await res.json()) as { result?: Record<string, unknown>; error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setAdapterOutput(json.result ?? null);
      await loadDatabase();
    } catch (err) {
      setAdapterNotice(err instanceof Error ? err.message : 'External search error.');
    } finally {
      setAdapterBusy(false);
    }
  };

  const handleImportRecord = async (source: string, payload: Record<string, unknown>) => {
    setAdapterBusy(true);
    setAdapterNotice(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/adapters/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, payload }),
      });
      const json = (await res.json()) as {
        message?: string;
        database?: ReactionChamberDatabase;
        error?: string;
      };
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          isEn
            ? 'Importing into the shared Reaction Chamber database requires signing in as EDITOR or ADMIN in Authoring Studio.'
            : 'Nhập dữ liệu vào cơ sở dữ liệu chung yêu cầu đăng nhập vai trò EDITOR hoặc ADMIN tại Authoring Studio.'
        );
      }
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.database) setDb(json.database);
      setAdapterNotice(json.message || 'Record imported and validated.');
    } catch (err) {
      setAdapterNotice(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setAdapterBusy(false);
    }
  };

  const handleIngestOrdJson = async () => {
    if (!ordJsonText.trim()) return;
    try {
      const parsed = JSON.parse(ordJsonText) as Record<string, unknown>;
      await handleImportRecord('ord', { ord_json: parsed, dataset_id: 'ORD-CUSTOM-JSON' });
    } catch {
      setAdapterNotice('Invalid JSON format for ORD reaction schema.');
    }
  };

  const handleRevalidateAll = async () => {
    setBusyAction(true);
    try {
      const res = await fetch('/api/chem/reaction-chamber/validate/all', { method: 'POST' });
      if (res.ok) await loadDatabase();
    } finally {
      setBusyAction(false);
    }
  };

  const handleValidateEquationPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagEquation.trim()) return;
    setBusyAction(true);
    try {
      const res = await fetch('/api/chem/reaction-chamber/validate/equation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ equation: diagEquation.trim() }),
      });
      const json = (await res.json()) as { report?: ValidationReport };
      if (json.report) setDiagReport(json.report);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRunAcceptanceTests = async () => {
    setBusyAction(true);
    try {
      const res = await fetch('/api/chem/reaction-chamber/tests/run', { method: 'POST' });
      const json = (await res.json()) as { report?: AcceptanceTestReport };
      if (json.report) setTestReport(json.report);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div
      className={embedded ? 'bg-[#040814] text-slate-100' : 'min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100'}
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.035) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <main className={embedded ? 'mx-auto max-w-7xl px-5 py-5 sm:px-8' : 'mx-auto max-w-7xl px-5 py-8 sm:px-8'}>
        {/* Header Summary */}
        <div className="flex flex-col gap-6 border-b border-cyan-500/20 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium tracking-[0.12em] uppercase text-cyan-400">
              {isEn
                ? 'ChemLab · Molecular Reaction Chamber · Part 01'
                : 'ChemLab · Buồng Phản Ứng Phân Tử · Phần 01'}
            </p>
            <h1
              className="mt-1.5 font-display text-[clamp(1.75rem,3.4vw,2.6rem)] font-medium leading-tight text-cyan-50"
              style={{ textWrap: 'balance' }}
            >
              {isEn
                ? 'Reaction Database & Scientific Knowledge Inspector'
                : 'Cơ sở Dữ liệu Phản ứng & Tri thức Khoa học'}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300/90">
              {isEn
                ? 'Inspect verified compounds, topology-separated molecular structures, charge-distinct chemical species, reaction equations, observations, external provenance, and conservation validation reports.'
                : 'Tra cứu và kiểm định hợp chất, cấu trúc phân tử tách biệt tôpô/tọa độ, tiểu phân mang điện, phương trình ion, hiện tượng quan sát, nguồn dữ liệu và báo cáo bảo toàn khoa học.'}
            </p>
          </div>

          {db && (
            <dl className="grid grid-cols-4 gap-5 border-t border-cyan-500/20 pt-4 lg:border-t-0 lg:pt-0 shrink-0">
              <div>
                <dt className="font-mono text-xl font-medium tabular-nums text-cyan-300">
                  {db.reactions.length}
                </dt>
                <dd className="text-xs text-slate-400">{isEn ? 'reactions' : 'phản ứng'}</dd>
              </div>
              <div>
                <dt className="font-mono text-xl font-medium tabular-nums text-cyan-300">
                  {db.compounds.length}
                </dt>
                <dd className="text-xs text-slate-400">{isEn ? 'compounds' : 'hợp chất'}</dd>
              </div>
              <div>
                <dt className="font-mono text-xl font-medium tabular-nums text-cyan-300">
                  {db.species.length}
                </dt>
                <dd className="text-xs text-slate-400">{isEn ? 'species' : 'tiểu phân'}</dd>
              </div>
              <div>
                <dt className="font-mono text-xl font-medium tabular-nums text-cyan-300">
                  {db.validation_reports.length}
                </dt>
                <dd className="text-xs text-slate-400">{isEn ? 'reports' : 'kiểm định'}</dd>
              </div>
            </dl>
          )}
        </div>

        {/* Navigation Tabs & Global Filter Toolbar */}
        <div className="mt-6 flex flex-col gap-4 border-b border-cyan-500/20 pb-5">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-1.5 w-fit">
            {(
              [
                { id: 'reactions', label: isEn ? 'Reaction Library' : 'Thư viện Phản ứng', icon: FlaskConical },
                { id: 'compounds', label: isEn ? 'Compound Library' : 'Thư viện Hợp chất', icon: Database },
                { id: 'structures', label: isEn ? 'Molecular Structures' : 'Cấu trúc Phân tử', icon: FileSearch },
                { id: 'sources', label: isEn ? 'Source Records & Adapters' : 'Nguồn & Bộ nạp API', icon: Globe },
                { id: 'validation', label: isEn ? 'Validation Reports' : 'Kiểm định Khoa học', icon: ShieldCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'text-slate-300 hover:bg-white/5 hover:text-cyan-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400/70" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search name, formula, CID, ChEBI, InChIKey...'
                    : 'Tìm theo tên, công thức, CID, ChEBI, InChIKey...'
                }
                className="h-10 w-full rounded-lg border border-cyan-500/25 bg-[#0A1224] pl-9 pr-3 text-sm text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by curriculum topic"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="h-10 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-3 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">{isEn ? 'All Grade 11–12 Topics' : 'Mọi chuyên đề Hóa 11–12'}</option>
              {topicOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by reaction category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-3 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">{isEn ? 'All Categories' : 'Mọi loại phản ứng'}</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                aria-label="Filter by source"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-10 flex-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">{isEn ? 'All Sources' : 'Mọi nguồn'}</option>
                {sourceTypeOptions.map((st) => (
                  <option key={st} value={st}>
                    {st.toUpperCase()}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by validation status"
                value={validationFilter}
                onChange={(e) => setValidationFilter(e.target.value as 'ALL' | ValidationResultStatus)}
                className="h-10 flex-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">{isEn ? 'All Status' : 'Mọi trạng thái'}</option>
                <option value="PASSED">PASSED</option>
                <option value="WARNING">WARNING</option>
                <option value="FAILED">FAILED</option>
              </select>
            </div>
          </div>
        </div>

        {loading && (
          <div className="mt-8 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-8 text-sm text-slate-300">
            {isEn ? 'Loading scientific database...' : 'Đang nạp cơ sở dữ liệu phản ứng khoa học...'}
          </div>
        )}

        {errorMsg && (
          <div className="mt-6 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* =====================================================================
            TAB 1: REACTION LIBRARY
            ===================================================================== */}
        {!loading && db && activeTab === 'reactions' && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Reaction List */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>
                  {filteredReactions.length} {isEn ? 'reaction records' : 'hồ sơ phản ứng'}
                </span>
                <span className="font-mono">Part 01 Schema v{db.schema_version}</span>
              </div>

              {filteredReactions.length === 0 ? (
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6 text-xs text-slate-400">
                  {isEn ? 'No reactions match the active filters.' : 'Không có phản ứng nào khớp bộ lọc.'}
                </div>
              ) : (
                filteredReactions.map((rxn) => {
                  const eq = db.equations.find((e) => e.reaction_id === rxn.id);
                  const selected = activeReaction?.id === rxn.id;
                  return (
                    <button
                      key={rxn.id}
                      type="button"
                      onClick={() => setSelectedReactionId(rxn.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors ${
                        selected
                          ? 'border-cyan-400 bg-[#0E1830]'
                          : 'border-cyan-500/20 bg-[#0A1224] hover:border-cyan-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span className="font-mono text-cyan-300">
                          {rxn.reaction_code} · {rxn.reaction_category}
                        </span>
                        <StatusText status={rxn.validation_status} />
                      </div>
                      <h2 className="mt-1.5 text-sm font-medium text-cyan-50">{rxn.reaction_name}</h2>
                      {eq && (
                        <p className="mt-2 font-mono text-xs text-cyan-200/95 truncate">
                          {eq.display_format}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{rxn.education_level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rxn.confidence_status}</span>
                        <span aria-hidden="true">·</span>
                        <span>Mech: {rxn.mechanism_availability}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Detailed Scientific Inspector */}
            <div className="lg:col-span-8">
              {activeReaction ? (
                (() => {
                  const rxnEqs = db.equations.filter((e) => e.reaction_id === activeReaction.id);
                  const rxnParts = db.participants.filter((p) => p.reaction_id === activeReaction.id);
                  const rxnConds = db.conditions.filter((c) => c.reaction_id === activeReaction.id);
                  const physObs = db.physical_observations.filter((o) => o.reaction_id === activeReaction.id);
                  const chemObs = db.chemical_observations.filter((o) => o.reaction_id === activeReaction.id);
                  const rxnProps = db.scientific_properties.filter(
                    (p) => p.entity_type === 'reaction' && p.entity_id === activeReaction.id
                  );
                  const rxnReps = db.validation_reports.filter(
                    (v) => v.entity_type === 'reaction' && v.entity_id === activeReaction.id
                  );

                  return (
                    <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-6">
                      {/* Title & Provenance Header */}
                      <div className="border-b border-cyan-500/15 pb-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="font-mono text-cyan-300">{activeReaction.reaction_code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeReaction.reaction_category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeReaction.curriculum_topic}</span>
                          </div>
                          <StatusText status={activeReaction.validation_status} />
                        </div>
                        <h2 className="mt-2 font-display text-2xl font-medium text-cyan-50">
                          {activeReaction.reaction_name}
                        </h2>
                        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                          {activeReaction.summary}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 font-mono">
                          <span>Confidence: {activeReaction.confidence_status}</span>
                          <span aria-hidden="true">·</span>
                          <span>Reversibility: {activeReaction.reaction_reversibility}</span>
                          <span aria-hidden="true">·</span>
                          <span>Mechanism: {activeReaction.mechanism_availability}</span>
                        </div>
                      </div>

                      {/* Structured Equations */}
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                          {isEn ? 'Structured Reaction Equations' : 'Phương trình Phản ứng có cấu trúc'}
                        </h3>
                        {rxnEqs.map((eq) => (
                          <div key={eq.id} className="mt-3 space-y-2 border-b border-cyan-500/10 pb-4 last:border-b-0">
                            <div className="font-mono text-base font-medium text-cyan-100">
                              {eq.display_format}
                            </div>
                            <dl className="grid gap-2 text-xs sm:grid-cols-2 pt-1">
                              {eq.molecular_equation && (
                                <div>
                                  <dt className="text-slate-400">Molecular Equation</dt>
                                  <dd className="mt-0.5 font-mono text-slate-200">{eq.molecular_equation}</dd>
                                </div>
                              )}
                              {eq.complete_ionic_equation && (
                                <div>
                                  <dt className="text-slate-400">Complete Ionic Equation</dt>
                                  <dd className="mt-0.5 font-mono text-slate-200">{eq.complete_ionic_equation}</dd>
                                </div>
                              )}
                              {eq.net_ionic_equation && (
                                <div>
                                  <dt className="text-slate-400">Net Ionic Equation</dt>
                                  <dd className="mt-0.5 font-mono text-cyan-300">{eq.net_ionic_equation}</dd>
                                </div>
                              )}
                              <div>
                                <dt className="text-slate-400">Notation Metadata</dt>
                                <dd className="mt-0.5 font-mono text-slate-300">
                                  Reversible: {String(eq.reversible_notation)} · Phases: {String(eq.phase_notation)}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        ))}
                      </div>

                      {/* Reaction Participants Table */}
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                          {isEn ? 'Reaction Participants & Species' : 'Thành phần Tham gia & Tiểu phân'}
                        </h3>
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-cyan-500/20 text-slate-400">
                              <tr>
                                <th className="py-2 pr-3 font-medium">Role</th>
                                <th className="py-2 pr-3 font-medium">Species</th>
                                <th className="py-2 pr-3 font-medium">Formula</th>
                                <th className="py-2 pr-3 font-medium">Coeff</th>
                                <th className="py-2 pr-3 font-medium">Charge</th>
                                <th className="py-2 pr-3 font-medium">Phase</th>
                                <th className="py-2 font-medium">Oxidation States</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-cyan-500/10 font-mono">
                              {rxnParts.map((p) => {
                                const sp = speciesMap.get(p.species_id);
                                const oxText = sp?.oxidation_state_when_known
                                  ? Object.entries(sp.oxidation_state_when_known)
                                      .map(([el, ox]) => `${el}:${ox > 0 ? `+${ox}` : ox}`)
                                      .join(' ')
                                  : '—';
                                return (
                                  <tr key={p.id} className="text-slate-200">
                                    <td className="py-2 pr-3 text-cyan-300">{p.participant_role}</td>
                                    <td className="py-2 pr-3 font-sans">{sp?.species_name ?? p.species_id}</td>
                                    <td className="py-2 pr-3">{sp?.chemical_formula ?? '—'}</td>
                                    <td className="py-2 pr-3 tabular-nums">
                                      {p.stoichiometric_coefficient ?? 'N/A (non-stoich)'}
                                    </td>
                                    <td className="py-2 pr-3 tabular-nums">
                                      {sp ? (sp.formal_charge > 0 ? `+${sp.formal_charge}` : sp.formal_charge) : '—'}
                                    </td>
                                    <td className="py-2 pr-3">({p.phase})</td>
                                    <td className="py-2 text-slate-400">{oxText}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Conditions & Scientific Properties */}
                      <div className="grid gap-6 md:grid-cols-2 border-t border-cyan-500/15 pt-5">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                            {isEn ? 'Documented Reaction Conditions' : 'Điều kiện Phản ứng đã xác thực'}
                          </h3>
                          {rxnConds.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-400">No conditions documented.</p>
                          ) : (
                            rxnConds.map((c) => (
                              <dl key={c.id} className="mt-3 space-y-1.5 text-xs">
                                <div className="flex justify-between gap-3">
                                  <dt className="text-slate-400">Temperature</dt>
                                  <dd className="font-mono tabular-nums text-slate-200">
                                    {c.temperature ? `${c.temperature.value} ${c.temperature.unit}` : 'Not specified'}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                  <dt className="text-slate-400">Pressure</dt>
                                  <dd className="font-mono tabular-nums text-slate-200">
                                    {c.pressure ? `${c.pressure.value} ${c.pressure.unit}` : 'Not specified'}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                  <dt className="text-slate-400">Solvent</dt>
                                  <dd className="font-mono text-slate-200">{c.solvent ?? 'None / Not specified'}</dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                  <dt className="text-slate-400">Catalyst</dt>
                                  <dd className="text-slate-200 text-right">{c.catalyst ?? 'None'}</dd>
                                </div>
                                {c.ph && (
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-slate-400">pH</dt>
                                    <dd className="font-mono text-slate-200 text-right">
                                      {c.ph.value !== undefined ? c.ph.value : c.ph.range}
                                    </dd>
                                  </div>
                                )}
                                <div className="flex justify-between gap-3">
                                  <dt className="text-slate-400">Confidence</dt>
                                  <dd className="font-mono text-cyan-300">{c.confidence_status}</dd>
                                </div>
                              </dl>
                            ))
                          )}
                        </div>

                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                            {isEn ? 'Scientific Properties' : 'Thông số Khoa học'}
                          </h3>
                          {rxnProps.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-400">
                              See linked compound properties in Compound Library.
                            </p>
                          ) : (
                            <div className="mt-3 space-y-3">
                              {rxnProps.map((pr) => (
                                <div key={pr.id} className="text-xs space-y-0.5">
                                  <div className="font-medium text-slate-200">{pr.property_name}</div>
                                  <div className="font-mono text-cyan-300 tabular-nums">
                                    {pr.numerical_value} {pr.unit} · {pr.confidence_status}
                                  </div>
                                  <div className="text-slate-400">
                                    {pr.conditions} · {pr.method}
                                  </div>
                                  {pr.limitations && (
                                    <div className="text-slate-500">Limit: {pr.limitations}</div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Physical & Chemical Observations */}
                      <div className="grid gap-6 md:grid-cols-2 border-t border-cyan-500/15 pt-5">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                            {isEn ? 'Physical Observations' : 'Hiện tượng Vật lý'}
                          </h3>
                          <div className="mt-3 space-y-3">
                            {physObs.map((o) => (
                              <div key={o.id} className="text-xs space-y-1 border-b border-cyan-500/10 pb-2.5 last:border-b-0">
                                <div className="font-mono text-slate-400">
                                  {o.observation_type} · {o.support_kind} · {o.confidence_status}
                                </div>
                                <p className="text-slate-200 leading-relaxed">{o.description}</p>
                                {o.visualization_distinction_note && (
                                  <p className="text-amber-300/90">
                                    Color distinction: {o.visualization_distinction_note}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                            {isEn ? 'Chemical Observations' : 'Biến đổi Hoá học'}
                          </h3>
                          <div className="mt-3 space-y-3">
                            {chemObs.map((o) => (
                              <div key={o.id} className="text-xs space-y-1 border-b border-cyan-500/10 pb-2.5 last:border-b-0">
                                <div className="font-mono text-slate-400">
                                  {o.observation_type} · {o.support_kind} · {o.confidence_status}
                                </div>
                                <p className="text-slate-200 leading-relaxed">{o.description}</p>
                                <div className="text-slate-400">Conditions: {o.applicable_conditions}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Source Attribution & Validation Report */}
                      <div className="border-t border-cyan-500/15 pt-5 space-y-4">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                            {isEn ? 'Source Attribution & Provenance' : 'Nguồn dữ liệu & Truy xuất'}
                          </h3>
                          <div className="mt-2 space-y-1.5">
                            {activeReaction.source_records.map((sid) => {
                              const src = sourceMap.get(sid);
                              if (!src) return null;
                              return (
                                <div key={sid} className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                                  <span>
                                    <strong className="font-medium text-cyan-200">{src.source_name}</strong>
                                    {' · '}
                                    <span className="font-mono text-slate-400">{src.external_record_id}</span>
                                    {' · '}
                                    <span className="text-slate-400">{src.license}</span>
                                  </span>
                                  <a
                                    href={safeExternalHref(src.source_url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-mono text-cyan-300 hover:underline"
                                  >
                                    <span>Source</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {rxnReps.map((rep) => (
                          <div key={rep.validation_id} className="border-t border-cyan-500/15 pt-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                                Validation Report ({rep.validation_id})
                              </span>
                              <StatusText status={rep.validation_result} />
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2 text-xs">
                              {rep.checks.map((chk) => (
                                <div key={chk.check_name} className="text-slate-300">
                                  <span className={chk.passed ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                                    {chk.passed ? 'PASS' : 'FAIL'} · {chk.check_name}
                                  </span>
                                  <p className="text-slate-400 mt-0.5">{chk.summary}</p>
                                </div>
                              ))}
                            </div>
                            {rep.warnings.length > 0 && (
                              <div className="text-xs text-amber-300/90 space-y-1 pt-1">
                                {rep.warnings.map((w, i) => (
                                  <p key={i}>Warning: {w}</p>
                                ))}
                              </div>
                            )}
                            {rep.errors.length > 0 && (
                              <div className="text-xs text-rose-300 space-y-1 pt-1">
                                {rep.errors.map((e, i) => (
                                  <p key={i}>Error: {e}</p>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-8 text-sm text-slate-400">
                  Select a reaction record to inspect.
                </div>
              )}
            </div>
          </section>
        )}

        {/* =====================================================================
            TAB 2: COMPOUND LIBRARY & SPECIES
            ===================================================================== */}
        {!loading && db && activeTab === 'compounds' && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-xs text-slate-400 px-1">
                {filteredCompounds.length} {isEn ? 'compounds (ions & neutral molecules separated)' : 'hợp chất & ion tách biệt'}
              </div>
              {filteredCompounds.map((cmp) => {
                const selected = activeCompound?.id === cmp.id;
                return (
                  <button
                    key={cmp.id}
                    type="button"
                    onClick={() => setSelectedCompoundId(cmp.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-cyan-400 bg-[#0E1830]'
                        : 'border-cyan-500/20 bg-[#0A1224] hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-cyan-300">
                        {cmp.chemical_formula}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {cmp.molecular_weight.toFixed(3)} g/mol · q={cmp.molecular_charge >= 0 ? `+${cmp.molecular_charge}` : cmp.molecular_charge}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-medium text-cyan-50">{cmp.canonical_name}</h3>
                    <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                      {cmp.identifiers.pubchem_cid ? `CID:${cmp.identifiers.pubchem_cid}` : 'No CID'}
                      {' · '}
                      {cmp.identifiers.chebi_id ?? 'No ChEBI'}
                      {' · '}
                      {cmp.compound_type}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              {activeCompound && (
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-5">
                  <div className="border-b border-cyan-500/15 pb-4">
                    <div className="font-mono text-xs text-cyan-400">
                      {activeCompound.id} · {activeCompound.compound_type} · preferred phase ({activeCompound.preferred_phase})
                    </div>
                    <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                      {activeCompound.canonical_name} ({activeCompound.chemical_formula})
                    </h2>
                    <p className="mt-2 text-sm text-slate-300">{activeCompound.description}</p>
                  </div>

                  <dl className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div>
                      <dt className="text-slate-400">Molecular Weight</dt>
                      <dd className="font-mono tabular-nums text-slate-100 mt-0.5">
                        {activeCompound.molecular_weight} g/mol
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Formal Charge</dt>
                      <dd className="font-mono tabular-nums text-slate-100 mt-0.5">
                        {activeCompound.molecular_charge}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">PubChem CID / ChEBI / CAS</dt>
                      <dd className="font-mono text-cyan-300 mt-0.5">
                        {activeCompound.identifiers.pubchem_cid ?? '—'} · {activeCompound.identifiers.chebi_id ?? '—'} · {activeCompound.identifiers.cas_number ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">InChIKey</dt>
                      <dd className="font-mono text-slate-200 mt-0.5 break-all">
                        {activeCompound.identifiers.inchikey ?? '—'}
                      </dd>
                    </div>
                  </dl>

                  {/* Linked Charge-Distinct Chemical Species */}
                  <div className="border-t border-cyan-500/15 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      Linked Chemical Species Records
                    </h3>
                    <div className="mt-2 space-y-2">
                      {db.species
                        .filter((sp) => sp.compound_id === activeCompound.id)
                        .map((sp) => (
                          <div key={sp.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-cyan-500/10 pb-2">
                            <span className="text-slate-200">
                              <strong className="font-mono text-cyan-300">{sp.chemical_formula}({sp.phase})</strong>
                              {' · '}
                              {sp.species_name}
                            </span>
                            <span className="font-mono text-slate-400">
                              role={sp.species_role} · q={sp.formal_charge}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Scientific Properties for Compound */}
                  <div className="border-t border-cyan-500/15 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      Scientific Properties
                    </h3>
                    {db.scientific_properties.filter(
                      (p) => p.entity_type === 'compound' && p.entity_id === activeCompound.id
                    ).length === 0 ? (
                      <p className="mt-2 text-xs text-slate-400">
                        No compound-level quantitative properties imported yet. Query NIST WebBook in the Source Adapters tab to fetch verified thermochemistry.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2.5">
                        {db.scientific_properties
                          .filter((p) => p.entity_type === 'compound' && p.entity_id === activeCompound.id)
                          .map((pr) => (
                            <div key={pr.id} className="text-xs space-y-0.5">
                              <div className="font-medium text-slate-200">{pr.property_name}</div>
                              <div className="font-mono text-cyan-300">
                                {pr.numerical_value ?? '—'} {pr.unit} · phase ({pr.phase}) · {pr.confidence_status}
                              </div>
                              <div className="text-slate-400">{pr.conditions} · {pr.method}</div>
                              {pr.limitations && <div className="text-slate-500">{pr.limitations}</div>}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* =====================================================================
            TAB 3: MOLECULAR STRUCTURE RECORDS (Topology vs Geometry)
            ===================================================================== */}
        {!loading && db && activeTab === 'structures' && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-2.5">
              <div className="text-xs text-slate-400 px-1">
                {filteredStructures.length} {isEn ? 'structure records' : 'hồ sơ cấu trúc'}
              </div>
              {filteredStructures.map((st) => {
                const cmp = compoundMap.get(st.compound_id);
                const selected = activeStructure?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStructureId(st.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-cyan-400 bg-[#0E1830]'
                        : 'border-cyan-500/20 bg-[#0A1224] hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-cyan-300">{cmp?.chemical_formula ?? st.compound_id}</span>
                      <span className={st.coordinate_provenance.has_3d ? 'text-emerald-400' : 'text-amber-300'}>
                        {st.coordinate_provenance.has_3d
                          ? '3D Available'
                          : st.coordinate_provenance.has_2d
                            ? '2D Only'
                            : 'Topology Only'}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-cyan-50">
                      {cmp?.canonical_name ?? st.id}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400">
                      Atoms: {st.molecular_topology.atom_count} · Bonds: {st.molecular_topology.bond_count}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8">
              {activeStructure && (
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-6">
                  <div className="border-b border-cyan-500/15 pb-4">
                    <div className="font-mono text-xs text-cyan-400">
                      {activeStructure.id} · Compound: {compoundMap.get(activeStructure.compound_id)?.canonical_name}
                    </div>
                    <h2 className="mt-1.5 font-display text-xl font-medium text-cyan-50">
                      Topology vs. Geometry Separation Record
                    </h2>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2 font-mono">
                      <div>
                        <dt className="text-slate-400 font-sans">Canonical / Isomeric SMILES</dt>
                        <dd className="text-cyan-200 mt-0.5">
                          {activeStructure.smiles ?? '—'} {activeStructure.isomeric_smiles && activeStructure.isomeric_smiles !== activeStructure.smiles ? `(iso: ${activeStructure.isomeric_smiles})` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400 font-sans">InChIKey</dt>
                        <dd className="text-slate-200 mt-0.5 break-all">{activeStructure.inchikey ?? '—'}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-slate-400 font-sans">InChI</dt>
                        <dd className="text-slate-300 mt-0.5 break-all">{activeStructure.inchi ?? '—'}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Coordinate Provenance */}
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      Geometry & Coordinate Provenance (Never Fabricated)
                    </h3>
                    <dl className="mt-2 grid gap-2 sm:grid-cols-3 text-xs">
                      <div>
                        <dt className="text-slate-400">2D Coordinates</dt>
                        <dd className="font-mono text-slate-200 mt-0.5">
                          {activeStructure.coordinate_provenance.has_2d ? 'Available' : 'Not stored'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">3D Conformer</dt>
                        <dd className={`font-mono mt-0.5 ${activeStructure.coordinate_provenance.has_3d ? 'text-emerald-400' : 'text-amber-300'}`}>
                          {activeStructure.coordinate_provenance.has_3d ? 'Available (Verified)' : 'Not Available (Not Fabricated)'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Fabricated Flag</dt>
                        <dd className="font-mono text-emerald-400 mt-0.5">
                          {String(activeStructure.coordinate_provenance.fabricated)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-xs text-slate-300">
                      Source: {activeStructure.coordinate_provenance.conformer_source} — {activeStructure.coordinate_provenance.method_note}
                    </p>
                  </div>

                  {/* Atom & Bond Topology Tables */}
                  <div className="grid gap-6 md:grid-cols-2 border-t border-cyan-500/15 pt-5">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                        Atom Topology ({activeStructure.atom_information.length})
                      </h3>
                      <div className="mt-2 max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="border-b border-cyan-500/20 text-slate-400">
                            <tr>
                              <th className="py-1.5">Idx</th>
                              <th className="py-1.5">El</th>
                              <th className="py-1.5">Z</th>
                              <th className="py-1.5">Charge</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                            {activeStructure.atom_information.map((a) => (
                              <tr key={a.atom_index}>
                                <td className="py-1">{a.atom_index}</td>
                                <td className="py-1 text-cyan-300">{a.element}</td>
                                <td className="py-1">{a.atomic_number}</td>
                                <td className="py-1">{a.formal_charge}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                        Bond Connectivity ({activeStructure.bond_information.length})
                      </h3>
                      <div className="mt-2 max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="border-b border-cyan-500/20 text-slate-400">
                            <tr>
                              <th className="py-1.5">Bond</th>
                              <th className="py-1.5">Atoms</th>
                              <th className="py-1.5">Order</th>
                              <th className="py-1.5">Aromatic</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                            {activeStructure.bond_information.map((b) => (
                              <tr key={b.bond_index}>
                                <td className="py-1">#{b.bond_index}</td>
                                <td className="py-1">{b.atom_a} — {b.atom_b}</td>
                                <td className="py-1 text-cyan-300">{b.bond_order}</td>
                                <td className="py-1">{b.is_aromatic ? 'yes' : 'no'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* =====================================================================
            TAB 4: SOURCE RECORDS & EXTERNAL ADAPTERS
            ===================================================================== */}
        {!loading && db && activeTab === 'sources' && (
          <section className="mt-6 space-y-6">
            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
              <h2 className="font-display text-xl font-medium text-cyan-50">
                External Source Adapters (Server-Side Cached & Throttled)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Query official scientific APIs: PubChem PUG-REST, EMBL-EBI ChEBI, Rhea, Open Reaction Database (ORD), and NIST Chemistry WebBook. Ambiguous matches require explicit selection.
              </p>

              <form onSubmit={handleRunAdapterSearch} className="mt-4 flex flex-wrap gap-2">
                <select
                  aria-label="External data source"
                  value={adapterSource}
                  onChange={(e) =>
                    setAdapterSource(e.target.value as 'pubchem' | 'chebi' | 'rhea' | 'ord' | 'nist')
                  }
                  className="h-10 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-xs font-medium text-cyan-200 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="pubchem">PubChem (PUG-REST)</option>
                  <option value="chebi">ChEBI (EMBL-EBI)</option>
                  <option value="rhea">Rhea (Biochemical)</option>
                  <option value="ord">Open Reaction Database (ORD)</option>
                  <option value="nist">NIST Chemistry WebBook</option>
                </select>

                <input
                  type="text"
                  value={adapterQuery}
                  onChange={(e) => setAdapterQuery(e.target.value)}
                  placeholder="e.g. ethanol, C2H6O, 702, hexokinase, water..."
                  className="h-10 flex-1 min-w-[240px] rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-sm text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={adapterBusy}
                  className="h-10 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
                >
                  {adapterBusy ? 'Querying...' : 'Query Source'}
                </button>
              </form>

              {adapterNotice && (
                <p className="mt-3 text-xs font-mono text-cyan-300">{adapterNotice}</p>
              )}

              {/* Render Adapter Search Candidates / Results */}
              {adapterOutput && (
                <div className="mt-5 border-t border-cyan-500/15 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
                    <span>Source: {String(adapterOutput.source).toUpperCase()}</span>
                    <span>·</span>
                    <span>Cached: {String(Boolean(adapterOutput.cached))}</span>
                    <span>·</span>
                    <span>Latency: {String(adapterOutput.durationMs ?? 0)} ms</span>
                    {Boolean(adapterOutput.ambiguous) && (
                      <>
                        <span>·</span>
                        <span className="text-amber-300">AMBIGUOUS MATCH — Select exact candidate</span>
                      </>
                    )}
                  </div>

                  {Array.isArray(adapterOutput.warnings) &&
                    adapterOutput.warnings.map((w, idx) => (
                      <p key={idx} className="text-xs text-amber-300/90">
                        {String(w)}
                      </p>
                    ))}
                  {typeof adapterOutput.error === 'string' && (
                    <p className="text-xs text-rose-300">{adapterOutput.error}</p>
                  )}

                  {/* PubChem / ChEBI Candidates */}
                  {Array.isArray(adapterOutput.candidates) &&
                    adapterOutput.candidates.length > 0 && (
                      <div className="grid gap-3 md:grid-cols-2">
                        {(adapterOutput.candidates as Array<Record<string, unknown>>).map((cand) => (
                          <div
                            key={String(cand.candidate_id)}
                            className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3.5 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-cyan-300">
                                {String(cand.external_id)} · {String(cand.formula)}
                              </span>
                              <button
                                type="button"
                                disabled={adapterBusy}
                                onClick={() => {
                                  if (adapterOutput.source === 'pubchem') {
                                    const cidNum = Number(String(cand.external_id).replace(/^CID:/, ''));
                                    void handleImportRecord('pubchem', { cid: cidNum });
                                  } else {
                                    void handleImportRecord('chebi', cand);
                                  }
                                }}
                                className="rounded-md bg-cyan-400/20 border border-cyan-400/40 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-400/30"
                              >
                                Import
                              </button>
                            </div>
                            <div className="font-medium text-slate-100">{String(cand.name)}</div>
                            {typeof cand.inchikey === 'string' && cand.inchikey.length > 0 && (
                              <div className="font-mono text-[11px] text-slate-400 break-all">
                                InChIKey: {cand.inchikey}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Rhea Records */}
                  {Array.isArray(adapterOutput.records) &&
                    adapterOutput.source === 'rhea' &&
                    (adapterOutput.records as Array<Record<string, unknown>>).map((rec) => (
                      <div
                        key={String(rec.rhea_id)}
                        className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-cyan-300">{String(rec.rhea_id)}</span>
                          <button
                            type="button"
                            disabled={adapterBusy}
                            onClick={() => void handleImportRecord('rhea', rec)}
                            className="rounded-md bg-cyan-400/20 border border-cyan-400/40 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-400/30"
                          >
                            Import Rhea Reaction
                          </button>
                        </div>
                        <div className="font-mono text-slate-100">{String(rec.equation)}</div>
                      </div>
                    ))}

                  {/* NIST Records */}
                  {Array.isArray(adapterOutput.records) &&
                    adapterOutput.source === 'nist' &&
                    (adapterOutput.records as Array<Record<string, unknown>>).map((rec, i) => (
                      <div
                        key={`${String(rec.nist_id)}_${i}`}
                        className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-cyan-300">
                            {String(rec.nist_id)} · {String(rec.property_name)}
                          </span>
                          <button
                            type="button"
                            disabled={adapterBusy}
                            onClick={() => void handleImportRecord('nist', rec)}
                            className="rounded-md bg-cyan-400/20 border border-cyan-400/40 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-400/30"
                          >
                            Save Property
                          </button>
                        </div>
                        <div className="font-mono text-slate-200">
                          {rec.numerical_value !== null ? `${String(rec.numerical_value)} ${String(rec.unit)}` : 'Reference Metadata Only'} · phase ({String(rec.phase)})
                        </div>
                        <div className="text-slate-400">{String(rec.limitations)}</div>
                      </div>
                    ))}
                </div>
              )}

              {/* Direct ORD JSON Schema Ingest */}
              <div className="mt-6 border-t border-cyan-500/15 pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                  Direct ORD Schema Reaction Ingestion (JSON)
                </h3>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={ordJsonText}
                    onChange={(e) => setOrdJsonText(e.target.value)}
                    placeholder='{"reaction_id":"ord-demo-1","inputs":{"reactant":{"components":[{"reaction_role":"REACTANT","identifiers":[{"type":"NAME","value":"Benzaldehyde"}]}]}},"outcomes":[{"products":[{"identifiers":[{"type":"NAME","value":"Benzyl alcohol"}]}]}]}'
                    className="flex-1 rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={adapterBusy || !ordJsonText.trim()}
                    onClick={() => void handleIngestOrdJson()}
                    className="h-10 shrink-0 rounded-lg border border-cyan-400/40 bg-[#040814] px-4 text-xs font-medium text-cyan-200 hover:bg-cyan-500/15 disabled:opacity-50"
                  >
                    Ingest ORD JSON
                  </button>
                </div>
              </div>
            </div>

            {/* Registered Data Sources & Import Logs */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
                <h3 className="text-sm font-medium text-cyan-50">
                  Registered Data Sources ({db.data_sources.length})
                </h3>
                <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-cyan-500/10">
                  {db.data_sources.map((src) => (
                    <div key={src.source_id} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-cyan-200">{src.source_name}</span>
                        <span className="font-mono text-slate-400">{src.source_type}</span>
                      </div>
                      <div className="text-slate-400">
                        {src.external_record_id} · {src.license}
                      </div>
                      <a
                        href={safeExternalHref(src.source_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300 hover:underline break-all"
                      >
                        {src.source_url}
                      </a>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
                <h3 className="text-sm font-medium text-cyan-50">
                  Adapter Import & Cache Logs ({db.import_logs.length})
                </h3>
                <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-cyan-500/10">
                  {db.import_logs.map((log) => (
                    <div key={log.log_id} className="py-2.5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-cyan-300">
                          {log.source.toUpperCase()} · {log.action} · {log.status}
                        </span>
                        <span className="text-slate-500 tabular-nums">{log.duration_ms} ms</span>
                      </div>
                      <div className="text-slate-300">{log.message}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Query: {log.query} · {new Date(log.timestamp).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =====================================================================
            TAB 5: VALIDATION REPORTS & ACCEPTANCE TESTS
            ===================================================================== */}
        {!loading && db && activeTab === 'validation' && (
          <section className="mt-6 space-y-6">
            {/* Diagnostic Conservation Check & Test Suite Controls */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
                <h2 className="text-base font-medium text-cyan-50">
                  Equation Conservation Diagnostic (Read-Only Check)
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Verify atom conservation, formal charge conservation, and formula parsing without modifying invalid equations.
                </p>
                <form onSubmit={handleValidateEquationPreview} className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={diagEquation}
                    onChange={(e) => setDiagEquation(e.target.value)}
                    placeholder="e.g. Fe + Cu^2+ -> Fe^3+ + Cu"
                    className="h-10 flex-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 font-mono text-xs text-cyan-50 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="h-10 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
                  >
                    Validate
                  </button>
                </form>

                {diagReport && (
                  <div className="mt-4 border-t border-cyan-500/15 pt-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-slate-300">{diagReport.entity_id}</span>
                      <StatusText status={diagReport.validation_result} />
                    </div>
                    {diagReport.errors.map((err, i) => (
                      <p key={i} className="text-rose-300">
                        {err}
                      </p>
                    ))}
                    {diagReport.checks.map((chk) => (
                      <div key={chk.check_name} className="text-slate-400">
                        <span className={chk.passed ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                          {chk.passed ? 'PASS' : 'FAIL'} · {chk.check_name}:
                        </span>{' '}
                        {chk.summary}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6 flex flex-col justify-between">
                <div>
                  <h2 className="text-base font-medium text-cyan-50">
                    Scientific Acceptance Test Suite (Section XI)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Tests compound resolution, formula/charge parsing, ambiguity preservation, missing 3D handling, conservation imbalances, isomer/ion separation, and ChemLab preset integration.
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleRunAcceptanceTests()}
                    className="h-10 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
                  >
                    Run Full Acceptance Suite
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleRevalidateAll()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-4 text-xs font-medium text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Re-validate Database</span>
                  </button>
                </div>
              </div>
            </div>

            {testReport && (
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                  <h3 className="text-sm font-medium text-cyan-50">
                    Acceptance Test Report ({testReport.passed}/{testReport.total} Passed)
                  </h3>
                  <span className="font-mono text-xs text-slate-400">
                    Executed: {new Date(testReport.executedAt).toLocaleString()}
                  </span>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-cyan-500/20 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">ID</th>
                        <th className="py-2 pr-3">Domain</th>
                        <th className="py-2 pr-3">Result</th>
                        <th className="py-2 pr-3">Check</th>
                        <th className="py-2">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cyan-500/10">
                      {testReport.results.map((t) => (
                        <tr key={t.id}>
                          <td className="py-2 pr-3 font-mono text-cyan-300">{t.id}</td>
                          <td className="py-2 pr-3 font-mono text-slate-400">{t.category}</td>
                          <td className="py-2 pr-3 font-mono">
                            <span className={t.passed ? 'text-emerald-400' : 'text-rose-400'}>
                              {t.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-slate-200">{t.title}</td>
                          <td className="py-2 text-slate-400">{t.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Stored Validation Reports */}
            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-6">
              <h3 className="text-sm font-medium text-cyan-50">
                Stored Entity Validation Reports ({filteredReports.length})
              </h3>
              <div className="mt-4 divide-y divide-cyan-500/10">
                {filteredReports.map((rep) => (
                  <div key={rep.validation_id} className="py-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-cyan-300">
                        {rep.entity_type.toUpperCase()} · {rep.entity_id}
                      </span>
                      <StatusText status={rep.validation_result} />
                    </div>
                    <div className="text-slate-400">
                      Method: {rep.validation_method} · Checks: {rep.checks.filter((c) => c.passed).length}/{rep.checks.length} passed
                    </div>
                    {rep.warnings.map((w, i) => (
                      <div key={i} className="text-amber-300/90">
                        Warning: {w}
                      </div>
                    ))}
                    {rep.errors.map((e, i) => (
                      <div key={i} className="text-rose-300">
                        Error: {e}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
