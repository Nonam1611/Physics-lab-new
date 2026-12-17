import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Filter, Search, X, XCircle } from 'lucide-react';
import {
  hydrateReactionFromDatabase,
  validateReactionForSimulation,
} from '../../chemistry/reactionChamber/simulation/structureAdapter';
import type {
  ChemicalReaction,
  MechanismAvailability,
  ReactionCategory,
  ReactionChamberDatabase,
} from '../../chemistry/reactionChamber/types';

import type { ReactionAuthoringPackage } from '../../chemistry/reactionChamber/authoring/types';
import type { CompiledReactionSimulation } from '../../chemistry/reactionChamber/simulation/types';

interface ReactionSelectorModalProps {
  open: boolean;
  db: ReactionChamberDatabase;
  selectedReactionId: string;
  publishedIds?: string[];
  publishedMap?: Record<string, ReactionAuthoringPackage>;
  customSimulations?: Record<string, CompiledReactionSimulation>;
  onSelectReaction: (reactionId: string) => void;
  onClose: () => void;
}

export function ReactionSelectorModal({
  open,
  db,
  selectedReactionId,
  publishedIds,
  publishedMap,
  customSimulations,
  onSelectReaction,
  onClose,
}: ReactionSelectorModalProps) {
  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [mechanismFilter, setMechanismFilter] = useState<string>('ALL');

  const visibleReactions = useMemo(() => {
    if (!publishedIds) return db.reactions;
    const allowed = new Set(publishedIds);
    return db.reactions.filter((r) => allowed.has(r.id));
  }, [db.reactions, publishedIds]);

  const categories = useMemo(() => {
    const set = new Set<ReactionCategory>(visibleReactions.map((r) => r.reaction_category));
    return Array.from(set);
  }, [visibleReactions]);

  const gradeTopics = useMemo(() => {
    const set = new Set<string>(visibleReactions.map((r) => r.education_level));
    return Array.from(set);
  }, [visibleReactions]);

  const enrichedReactions = useMemo(() => {
    const speciesMap = new Map(db.species.map((s) => [s.id, s]));
    const compoundMap = new Map(db.compounds.map((c) => [c.id, c]));

    return visibleReactions.map((rxn) => {
      const hydrated = hydrateReactionFromDatabase(db, rxn.id);
      const completeness = hydrated ? validateReactionForSimulation(hydrated, db) : null;
      const eq = db.equations.find((e) => e.reaction_id === rxn.id);
      const participants = db.participants.filter((p) => p.reaction_id === rxn.id);
      const participantText = participants
        .map((p) => {
          const sp = speciesMap.get(p.species_id);
          const cmp = sp?.compound_id ? compoundMap.get(sp.compound_id) : undefined;
          return `${sp?.chemical_formula ?? ''} ${sp?.species_name ?? ''} ${cmp?.canonical_name ?? ''} ${cmp?.alternative_names.join(' ') ?? ''}`;
        })
        .join(' ')
        .toLowerCase();

      return {
        rxn,
        eq,
        completeness,
        publishedPkg: publishedMap?.[rxn.id] ?? null,
        searchableText: `${rxn.reaction_name} ${rxn.reaction_code} ${rxn.curriculum_topic} ${rxn.reaction_subcategory} ${rxn.alternative_names.join(' ')} ${eq?.molecular_equation ?? ''} ${eq?.net_ionic_equation ?? ''} ${participantText}`.toLowerCase(),
      };
    });
  }, [db, visibleReactions, publishedMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedReactions.filter(({ rxn, searchableText }) => {
      if (gradeFilter !== 'ALL' && rxn.education_level !== gradeFilter) return false;
      if (categoryFilter !== 'ALL' && rxn.reaction_category !== categoryFilter) return false;
      if (typeFilter !== 'ALL' && rxn.reaction_reversibility !== typeFilter) return false;
      if (mechanismFilter !== 'ALL' && rxn.mechanism_availability !== mechanismFilter) return false;
      if (q && !searchableText.includes(q)) return false;
      return true;
    });
  }, [enrichedReactions, query, gradeFilter, categoryFilter, typeFilter, mechanismFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-cyan-500/30 bg-[#0A1224] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/20 px-5 py-3.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-400">
              Part 01 Reaction Database Loader
            </p>
            <h2 className="mt-0.5 font-display text-lg font-medium text-cyan-50">
              Select Reaction for 2.5D Simulation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reaction selector"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/20 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid gap-2.5 border-b border-cyan-500/20 bg-[#070E1F] px-5 py-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reaction name, formula (AgCl, CO3), compound..."
              className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            aria-label="Filter by grade topic"
            className="h-8 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="ALL">All Grade Topics</option>
            {gradeTopics.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by reaction category"
            className="h-8 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by reaction reversibility"
              className="h-8 w-1/2 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">All Types</option>
              <option value="irreversible">Irreversible</option>
              <option value="reversible">Reversible</option>
              <option value="equilibrium">Equilibrium</option>
            </select>
            <select
              value={mechanismFilter}
              onChange={(e) => setMechanismFilter(e.target.value)}
              aria-label="Filter by mechanism availability"
              className="h-8 w-1/2 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">Mechanism: All</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="PARTIAL">PARTIAL</option>
              <option value="NOT_PROVIDED">NOT_PROVIDED</option>
            </select>
          </div>
        </div>

        {/* Reaction List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {customSimulations && Object.keys(customSimulations).length > 0 && (
            <div className="mb-3 space-y-2 border-b border-cyan-500/20 pb-3">
              <div className="px-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Custom Equation Studio (Session · {Object.keys(customSimulations).length})
              </div>
              {Object.values(customSimulations)
                .filter((sim) => {
                  const q = query.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    sim.reaction.reaction_name.toLowerCase().includes(q) ||
                    sim.reaction.curriculum_topic.toLowerCase().includes(q)
                  );
                })
                .map((sim) => {
                  const isSelected = sim.reaction_id === selectedReactionId;
                  return (
                    <button
                      key={sim.reaction_id}
                      type="button"
                      onClick={() => {
                        onSelectReaction(sim.reaction_id);
                        onClose();
                      }}
                      className={`flex w-full flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-cyan-400 bg-cyan-500/12'
                          : 'border-cyan-500/25 bg-[#040814] hover:border-cyan-400/50 hover:bg-[#0D1730]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-cyan-300">
                            CUSTOM
                          </span>
                          <span className="font-mono text-sm font-medium text-cyan-50">
                            {sim.reaction.reaction_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-amber-300">{sim.overall_representation_status}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-emerald-400">
                            {sim.conservation.mapped_atom_count} atoms conserved
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {sim.reaction.curriculum_topic} · {sim.reaction.reaction_reversibility}
                      </div>
                    </button>
                  );
                })}
            </div>
          )}

          <div className="flex items-center justify-between px-1 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Filter className="h-3 w-3 text-cyan-400" />
              <span>
                Showing {filtered.length} of {visibleReactions.length} published reactions
              </span>
            </span>
            <span>Only PUBLISHED records appear in learner 2.5D simulation</span>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-8 text-center text-xs text-slate-400">
              No published reactions matched the current filters.
            </div>
          ) : (
            filtered.map(({ rxn, eq, completeness, publishedPkg }) => {
              const isSelected = rxn.id === selectedReactionId;
              const isReady = completeness?.ready ?? false;

              return (
                <button
                  key={rxn.id}
                  type="button"
                  disabled={!isReady}
                  onClick={() => {
                    onSelectReaction(rxn.id);
                    onClose();
                  }}
                  className={`flex w-full flex-col gap-1.5 rounded-lg border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-cyan-400 bg-cyan-500/12'
                      : isReady
                        ? 'border-cyan-500/20 bg-[#040814] hover:border-cyan-400/50 hover:bg-[#0D1730]'
                        : 'cursor-not-allowed border-rose-500/30 bg-[#040814]/60 opacity-70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-cyan-300">
                        {rxn.reaction_code}
                      </span>
                      <span className="text-sm font-medium text-cyan-50">{rxn.reaction_name}</span>
                      {publishedPkg && (
                        <span className="font-mono text-[10px] text-emerald-300">
                          v{publishedPkg.version}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      <span className="text-slate-400">{rxn.education_level}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-cyan-300/90">{rxn.reaction_category}</span>
                      <span className="text-slate-500">·</span>
                      <span
                        className={
                          rxn.mechanism_availability === 'AVAILABLE'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }
                      >
                        Mech: {rxn.mechanism_availability}
                      </span>
                      <span className="text-slate-500">·</span>
                      {isReady ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>P1 Ready</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400">
                          <XCircle className="h-3 w-3" />
                          <span>Incomplete</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {eq?.molecular_equation && (
                    <div className="font-mono text-xs text-slate-200">{eq.molecular_equation}</div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      Topic: {rxn.curriculum_topic} · Type: {rxn.reaction_reversibility} · Confidence:{' '}
                      {rxn.confidence_status}
                    </span>
                    {completeness && !completeness.mechanism_available && (
                      <span className="inline-flex items-center gap-1 text-amber-300/90">
                        <AlertTriangle className="h-3 w-3" />
                        <span>
                          {publishedPkg?.simplification_label || 'Conceptual visualization'}
                        </span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function formatMechanismBadgeText(availability: MechanismAvailability): string {
  if (availability === 'AVAILABLE') return 'Verified Mechanism (AVAILABLE)';
  if (availability === 'PARTIAL') return 'Partial Mechanism (CONCEPTUAL GAP)';
  return 'Conceptual Sequence (Mechanism NOT_PROVIDED)';
}

export function formatReactionTypeLabel(rxn: ChemicalReaction): string {
  return `${rxn.reaction_reversibility.toUpperCase()} · ${rxn.reaction_category}`;
}
