import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  checkSpeciesIdentityConflict,
  generateStructuredEquations,
} from '../../../chemistry/reactionChamber/authoring/equationGenerator';
import type {
  AuthoringConditionEntry,
  AuthoringParticipantEntry,
  ConditionFieldEntry,
  ReactionAuthoringPackage,
} from '../../../chemistry/reactionChamber/authoring/types';
import { parseChemicalFormulaScientific } from '../../../chemistry/reactionChamber/formulaParser';
import type {
  ConfidenceStatus,
  ParticipantRole,
  PhysicalPhase,
  ReactionCategory,
  ReactionChamberDatabase,
} from '../../../chemistry/reactionChamber/types';

interface AuthoringTabsPartAProps {
  activeTab: 'info' | 'equation' | 'conditions';
  pkg: ReactionAuthoringPackage;
  p1Db: ReactionChamberDatabase;
  readOnly: boolean;
  onChange: (updater: (prev: ReactionAuthoringPackage) => ReactionAuthoringPackage) => void;
}

const CATEGORIES: ReactionCategory[] = [
  'ACID IONIZATION',
  'WEAK ACID EQUILIBRIUM',
  'WEAK BASE EQUILIBRIUM',
  'PRECIPITATION',
  'CARBONATE REACTION',
  'REDOX REACTION',
  'NEUTRALIZATION',
  'ESTERIFICATION',
  'ADDITION REACTION',
  'BIOCHEMICAL_RHEA',
  'ORGANIC_SYNTHESIS_ORD',
  'OTHER',
];

const EDUCATION_LEVELS: Array<ReactionAuthoringPackage['info']['education_level']> = [
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'University / Reference',
];

const ROLES: ParticipantRole[] = [
  'Reactant',
  'Product',
  'Catalyst',
  'Reagent',
  'Solvent',
  'Intermediate',
];

const PHASES: PhysicalPhase[] = ['aq', 's', 'l', 'g', 'unknown'];

const CONFIDENCES: ConfidenceStatus[] = [
  'EXPERIMENTAL',
  'REFERENCE',
  'COMPUTED',
  'APPROXIMATE',
  'ILLUSTRATIVE',
  'UNVERIFIED',
];

export function AuthoringTabsPartA({
  activeTab,
  pkg,
  p1Db,
  readOnly,
  onChange,
}: AuthoringTabsPartAProps) {
  const [speciesSearch, setSpeciesSearch] = useState('');
  const [newSpeciesRole, setNewSpeciesRole] = useState<ParticipantRole>('Reactant');
  const [newSpeciesCoeff, setNewSpeciesCoeff] = useState<string>('1');
  const [newSpeciesPhase, setNewSpeciesPhase] = useState<PhysicalPhase>('aq');

  // Optional conflict check helper for newly proposed formula
  const [conflictFormula, setConflictFormula] = useState('');
  const [conflictCharge, setConflictCharge] = useState(0);
  const [conflictName, setConflictName] = useState('');

  const matchingSpecies = useMemo(() => {
    const q = speciesSearch.trim().toLowerCase();
    const list = q
      ? p1Db.species.filter(
          (s) =>
            s.species_name.toLowerCase().includes(q) ||
            s.chemical_formula.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q)
        )
      : p1Db.species;
    return list.slice(0, 14);
  }, [p1Db.species, speciesSearch]);

  const conflictReport = useMemo(() => {
    if (!conflictFormula.trim()) return null;
    return checkSpeciesIdentityConflict(p1Db, conflictFormula, conflictCharge, conflictName);
  }, [p1Db, conflictFormula, conflictCharge, conflictName]);

  const stoichiometryPreview = useMemo(() => {
    const leftEls: Record<string, number> = {};
    const rightEls: Record<string, number> = {};
    let leftCharge = 0;
    let rightCharge = 0;
    for (const p of pkg.participants) {
      if (p.role !== 'Reactant' && p.role !== 'Product') continue;
      const c = p.stoichiometric_coefficient ?? 1;
      const parsed = parseChemicalFormulaScientific(p.formula);
      if (parsed.valid) {
        for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
          if (p.role === 'Reactant') leftEls[el] = (leftEls[el] ?? 0) + cnt * c;
          else rightEls[el] = (rightEls[el] ?? 0) + cnt * c;
        }
      }
      if (p.role === 'Reactant') leftCharge += p.formal_charge * c;
      else rightCharge += p.formal_charge * c;
    }
    const keys = Array.from(new Set([...Object.keys(leftEls), ...Object.keys(rightEls)]));
    return { keys, leftEls, rightEls, leftCharge, rightCharge };
  }, [pkg.participants]);

  const handleAddSpecies = (speciesId: string) => {
    if (readOnly) return;
    const sp = p1Db.species.find((s) => s.id === speciesId);
    if (!sp) return;
    const st = sp.compound_id
      ? p1Db.structures.find((item) => item.compound_id === sp.compound_id)
      : undefined;
    const parsedCoeff = Number(newSpeciesCoeff);
    const coeff =
      newSpeciesRole === 'Reactant' || newSpeciesRole === 'Product'
        ? Number.isFinite(parsedCoeff) && parsedCoeff > 0
          ? parsedCoeff
          : 1
        : null;

    const entry: AuthoringParticipantEntry = {
      participant_id: `part_${pkg.reaction_id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      species_id: sp.id,
      compound_id: sp.compound_id,
      structure_id: st?.id ?? null,
      species_name: sp.species_name,
      formula: sp.chemical_formula,
      formal_charge: sp.formal_charge,
      stoichiometric_coefficient: coeff,
      role: newSpeciesRole,
      phase: newSpeciesPhase || sp.phase,
      source_reference: sp.source_reference,
    };

    onChange((prev) => {
      const nextParticipants = [...prev.participants, entry];
      const gen = generateStructuredEquations(
        nextParticipants,
        prev.equation.reversible_notation,
        prev.equation.phase_notation
      );
      return {
        ...prev,
        participants: nextParticipants,
        equation: {
          ...prev.equation,
          auto_generated_molecular: gen.molecular_equation,
          molecular_equation: prev.equation.molecular_equation || gen.molecular_equation,
        },
      };
    });
  };

  if (activeTab === 'info') {
    return (
      <div className="space-y-5 text-xs">
        {/* Section A: Reaction Information */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Reaction Metadata & Scientific Classification
            </h3>
            <span className="font-mono text-[10px] text-slate-400">
              ID: {pkg.reaction_id}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Reaction Code</span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.info.reaction_code}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: { ...p.info, reaction_code: e.target.value },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 font-mono text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Reaction Name</span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.info.reaction_name}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: { ...p.info, reaction_name: e.target.value },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Grade Level</span>
              <select
                disabled={readOnly}
                value={pkg.info.education_level}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      education_level: e.target.value as ReactionAuthoringPackage['info']['education_level'],
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-xs text-slate-100 disabled:opacity-60"
              >
                {EDUCATION_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Category</span>
              <select
                disabled={readOnly}
                value={pkg.info.reaction_category}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      reaction_category: e.target.value as ReactionCategory,
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-xs text-slate-100 disabled:opacity-60"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Reversibility / Type</span>
              <select
                disabled={readOnly}
                value={pkg.info.reaction_reversibility}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      reaction_reversibility: e.target.value as ReactionAuthoringPackage['info']['reaction_reversibility'],
                    },
                    equation: {
                      ...p.equation,
                      reversible_notation: e.target.value !== 'irreversible',
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 text-xs text-slate-100 disabled:opacity-60"
              >
                <option value="irreversible">Irreversible (→)</option>
                <option value="reversible">Reversible (⇌)</option>
                <option value="equilibrium">Equilibrium (⇌)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Curriculum Topic</span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.info.curriculum_topic}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: { ...p.info, curriculum_topic: e.target.value },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Reaction Subtype</span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.info.reaction_subcategory}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: { ...p.info, reaction_subcategory: e.target.value },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">Confidence Status</span>
              <select
                disabled={readOnly}
                value={pkg.info.confidence_status}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      confidence_status: e.target.value as ConfidenceStatus,
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 font-mono text-xs text-slate-100 disabled:opacity-60"
              >
                {CONFIDENCES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Alternative Names (comma-separated)
              </span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.info.alternative_names.join(', ')}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      alternative_names: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Primary Part 01 DataSource Provenance
              </span>
              <select
                disabled={readOnly}
                value={pkg.info.source_records[0] ?? ''}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    info: {
                      ...p.info,
                      source_records: e.target.value ? [e.target.value] : [],
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 font-mono text-xs text-slate-100 disabled:opacity-60"
              >
                <option value="">-- Select P1 DataSource --</option>
                {p1Db.data_sources.map((src) => (
                  <option key={src.source_id} value={src.source_id}>
                    {src.source_name} ({src.source_id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-slate-400">Scientific Description</span>
            <textarea
              rows={2}
              disabled={readOnly}
              value={pkg.info.description}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  info: { ...p.info, description: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5 text-xs text-slate-100 disabled:opacity-60"
            />
          </label>

          {/* Educational Simplification Transparency */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-400/20 bg-[#040814] p-3">
            <label className="inline-flex items-center gap-2 font-mono text-[11px] text-amber-200">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={pkg.is_educational_simplification}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    is_educational_simplification: e.target.checked,
                  }))
                }
                className="accent-amber-400"
              />
              <span>Mark as Educational Simplification</span>
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={pkg.simplification_label ?? ''}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  simplification_label: e.target.value || null,
                }))
              }
              placeholder="Learner-facing transparency label (e.g. Conceptual sequence; mechanism not provided)"
              className="h-8 min-w-[260px] flex-1 rounded-lg border border-cyan-500/25 bg-[#070E1F] px-2.5 text-xs text-slate-100 disabled:opacity-60"
            />
          </div>
        </section>

        {/* Section B: Participants & P1 Species Picker */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Structured Participants ({pkg.participants.length}) · Reuse Part 01 Species
            </h3>
            <span className="font-mono text-[10px] text-slate-400">
              Supports Reactant · Product · Catalyst · Reagent · Solvent · Intermediate
            </span>
          </div>

          {pkg.participants.length === 0 ? (
            <div className="rounded-lg border border-dashed border-cyan-500/25 bg-[#040814] p-4 text-center text-slate-400">
              No participants added yet. Select species from the Part 01 Species Registry below.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="border-b border-cyan-500/15 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Coeff</th>
                    <th className="px-3 py-2">Formula</th>
                    <th className="px-3 py-2">Species Name</th>
                    <th className="px-3 py-2">Phase</th>
                    <th className="px-3 py-2">Charge</th>
                    <th className="px-3 py-2">P1 Link</th>
                    {!readOnly && <th className="px-3 py-2 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-500/10">
                  {pkg.participants.map((part, idx) => (
                    <tr key={part.participant_id}>
                      <td className="px-3 py-2">
                        <select
                          disabled={readOnly}
                          value={part.role}
                          onChange={(e) => {
                            const role = e.target.value as ParticipantRole;
                            onChange((prev) => ({
                              ...prev,
                              participants: prev.participants.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      role,
                                      stoichiometric_coefficient:
                                        role === 'Reactant' || role === 'Product'
                                          ? item.stoichiometric_coefficient ?? 1
                                          : null,
                                    }
                                  : item
                              ),
                            }));
                          }}
                          className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5 text-[11px] text-cyan-200"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {part.role === 'Reactant' || part.role === 'Product' ? (
                          <input
                            type="number"
                            min={1}
                            max={20}
                            step={1}
                            disabled={readOnly}
                            value={part.stoichiometric_coefficient ?? 1}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              onChange((prev) => ({
                                ...prev,
                                participants: prev.participants.map((item, i) =>
                                  i === idx ? { ...item, stoichiometric_coefficient: val } : item
                                ),
                              }));
                            }}
                            className="h-7 w-14 rounded border border-cyan-500/20 bg-[#070E1F] px-2 text-center tabular-nums text-slate-100"
                          />
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-semibold text-cyan-200">{part.formula}</td>
                      <td className="px-3 py-2 font-sans text-slate-300">{part.species_name}</td>
                      <td className="px-3 py-2">
                        <select
                          disabled={readOnly}
                          value={part.phase}
                          onChange={(e) => {
                            const phase = e.target.value as PhysicalPhase;
                            onChange((prev) => ({
                              ...prev,
                              participants: prev.participants.map((item, i) =>
                                i === idx ? { ...item, phase } : item
                              ),
                            }));
                          }}
                          className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5 text-[11px] text-slate-200"
                        >
                          {PHASES.map((ph) => (
                            <option key={ph} value={ph}>
                              ({ph})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-300">
                        {part.formal_charge > 0 ? `+${part.formal_charge}` : part.formal_charge}
                      </td>
                      <td className="px-3 py-2 text-[10px] text-slate-400">
                        {part.structure_id ? part.structure_id : part.species_id}
                      </td>
                      {!readOnly && (
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onChange((prev) => ({
                                ...prev,
                                participants: prev.participants.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label={`Remove ${part.formula}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-rose-500/30 text-rose-300 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Part 01 Species Picker & Identity Conflict Checker */}
          {!readOnly && (
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                  Add Existing Part 01 Species
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[160px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={speciesSearch}
                      onChange={(e) => setSpeciesSearch(e.target.value)}
                      placeholder="Filter P1 species (HCl, Ag+, CH3COOH...)"
                      className="h-8 w-full rounded border border-cyan-500/25 bg-[#070E1F] pl-8 pr-2 text-xs text-slate-100"
                    />
                  </div>
                  <select
                    value={newSpeciesRole}
                    onChange={(e) => setNewSpeciesRole(e.target.value as ParticipantRole)}
                    aria-label="Participant role"
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-[11px] text-slate-100"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newSpeciesCoeff}
                    onChange={(e) => setNewSpeciesCoeff(e.target.value)}
                    aria-label="Stoichiometric coefficient"
                    className="h-8 w-14 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-center font-mono text-xs text-slate-100"
                  />
                  <select
                    value={newSpeciesPhase}
                    onChange={(e) => setNewSpeciesPhase(e.target.value as PhysicalPhase)}
                    aria-label="Physical phase"
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-[11px] text-slate-100"
                  >
                    {PHASES.map((ph) => (
                      <option key={ph} value={ph}>
                        ({ph})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {matchingSpecies.map((sp) => (
                    <div
                      key={sp.id}
                      className="flex items-center justify-between gap-2 rounded border border-cyan-500/10 bg-[#070E1F] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-cyan-200">
                          {sp.chemical_formula}
                        </span>{' '}
                        <span className="text-slate-300">· {sp.species_name}</span>
                        <span className="ml-2 font-mono text-[10px] text-slate-500">
                          ({sp.phase}, q={sp.formal_charge})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddSpecies(sp.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-cyan-400/40 bg-cyan-400/15 px-2 py-1 font-mono text-[10px] text-cyan-200 hover:bg-cyan-400/25 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Duplicate & Identity Conflict Guard */}
              <div className="space-y-2.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                  Species Identity Conflict Checker (Anti-Duplication Guard)
                </div>
                <p className="text-[11px] text-slate-400">
                  Verify whether a chemical formula + formal charge already exists in Part 01 before
                  introducing a new species.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={conflictFormula}
                    onChange={(e) => setConflictFormula(e.target.value)}
                    placeholder="Formula e.g. HCl"
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-xs text-slate-100"
                  />
                  <input
                    type="number"
                    value={conflictCharge}
                    onChange={(e) => setConflictCharge(Number(e.target.value) || 0)}
                    placeholder="Charge"
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={conflictName}
                    onChange={(e) => setConflictName(e.target.value)}
                    placeholder="Optional name"
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-xs text-slate-100"
                  />
                </div>
                {conflictReport && (
                  <div className="rounded border border-cyan-500/20 bg-[#070E1F] p-2.5 text-[11px]">
                    {conflictReport.exactMatch ? (
                      <div className="flex items-center justify-between gap-2 text-amber-200">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span>
                            Existing P1 species match: <strong>{conflictReport.exactMatch.species_name}</strong> ({conflictReport.exactMatch.id}). Reuse instead of duplicating.
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddSpecies(conflictReport.exactMatch!.id)}
                          className="shrink-0 rounded border border-cyan-400/50 bg-cyan-400/15 px-2 py-1 font-mono text-[10px] text-cyan-200"
                        >
                          Use Match
                        </button>
                      </div>
                    ) : conflictReport.ambiguousMatches.length > 0 ? (
                      <div className="text-amber-200">
                        Ambiguous matches in P1:{' '}
                        {conflictReport.ambiguousMatches
                          .map((m) => `${m.species_name} (${m.id})`)
                          .join(', ')}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>No duplicate conflict found in Part 01 species registry.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (activeTab === 'equation') {
    const generated = generateStructuredEquations(
      pkg.participants,
      pkg.equation.reversible_notation,
      pkg.equation.phase_notation
    );

    return (
      <div className="space-y-5 text-xs">
        <section className="space-y-4 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Structured Reaction Equation Builder
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Formatted equations derive directly from structured participant coefficients, charges,
                and phases.
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => {
                    const nextGen = generateStructuredEquations(
                      prev.participants,
                      prev.equation.reversible_notation,
                      prev.equation.phase_notation
                    );
                    return {
                      ...prev,
                      equation: {
                        ...prev.equation,
                        molecular_equation: nextGen.molecular_equation,
                        complete_ionic_equation: nextGen.complete_ionic_equation ?? '',
                        net_ionic_equation: nextGen.net_ionic_equation ?? '',
                        auto_generated_molecular: nextGen.molecular_equation,
                      },
                    };
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3 py-1.5 font-mono text-[11px] text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync From Participants</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
            <label className="inline-flex items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={pkg.equation.reversible_notation}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    equation: { ...p.equation, reversible_notation: e.target.checked },
                  }))
                }
                className="accent-cyan-400"
              />
              <span>Reversible arrow (⇌)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={pkg.equation.phase_notation}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    equation: { ...p.equation, phase_notation: e.target.checked },
                  }))
                }
                className="accent-cyan-400"
              />
              <span>Include phase symbols (aq, s, l, g)</span>
            </label>
          </div>

          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 font-mono text-[11px]">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Live Structured Preview (Auto-Generated)
            </div>
            <div className="mt-1 text-sm text-cyan-200">{generated.molecular_equation}</div>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Molecular / Overall Equation
              </span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.equation.molecular_equation}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    equation: { ...p.equation, molecular_equation: e.target.value },
                  }))
                }
                className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 font-mono text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Complete Ionic Equation (optional)
              </span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.equation.complete_ionic_equation}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    equation: { ...p.equation, complete_ionic_equation: e.target.value },
                  }))
                }
                placeholder="Leave blank if non-ionic reaction"
                className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 font-mono text-xs text-slate-100 disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Net Ionic Equation (optional)
              </span>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.equation.net_ionic_equation}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    equation: { ...p.equation, net_ionic_equation: e.target.value },
                  }))
                }
                placeholder="Leave blank if molecular reaction"
                className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 font-mono text-xs text-slate-100 disabled:opacity-60"
              />
            </label>
          </div>
        </section>

        {/* Live Atom & Charge Conservation Table */}
        <section className="rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            Live Stoichiometric Element & Charge Balance Preview
          </h4>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {stoichiometryPreview.keys.map((el) => {
              const l = stoichiometryPreview.leftEls[el] ?? 0;
              const r = stoichiometryPreview.rightEls[el] ?? 0;
              const ok = Math.abs(l - r) < 1e-6;
              return (
                <div
                  key={el}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 font-mono text-xs ${
                    ok
                      ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <span className="font-semibold">{el}</span>
                  <span className="tabular-nums">
                    {l} → {r}
                  </span>
                </div>
              );
            })}
            <div
              className={`flex items-center justify-between rounded-lg border px-3 py-2 font-mono text-xs ${
                stoichiometryPreview.leftCharge === stoichiometryPreview.rightCharge
                  ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              <span className="font-semibold">Net Charge</span>
              <span className="tabular-nums">
                {stoichiometryPreview.leftCharge} → {stoichiometryPreview.rightCharge}
              </span>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Tab: Conditions (explicit null/unmeasured preservation)
  const conditionSpecs: Array<{
    key: keyof AuthoringConditionEntry;
    label: string;
    numeric: boolean;
    placeholderUnit: string;
  }> = [
    { key: 'temperature', label: 'Temperature', numeric: true, placeholderUnit: '°C or K' },
    { key: 'pressure', label: 'Pressure', numeric: true, placeholderUnit: 'atm / kPa' },
    { key: 'concentration', label: 'Concentration', numeric: true, placeholderUnit: 'mol/L' },
    { key: 'solvent', label: 'Solvent', numeric: false, placeholderUnit: 'e.g. Water (H2O)' },
    { key: 'ph', label: 'pH / Acidity', numeric: true, placeholderUnit: 'pH' },
    { key: 'catalyst', label: 'Catalyst', numeric: false, placeholderUnit: 'e.g. H2SO4(cat)' },
    { key: 'physical_phase', label: 'Physical Phase State', numeric: false, placeholderUnit: 'e.g. Aqueous' },
    { key: 'reaction_environment', label: 'Reaction Environment', numeric: false, placeholderUnit: 'e.g. Open vessel' },
    { key: 'experimental_notes', label: 'Experimental Notes', numeric: false, placeholderUnit: 'Limitations / scope' },
  ];

  const updateCondField = (
    key: keyof AuthoringConditionEntry,
    patch: Partial<ConditionFieldEntry<string | number>>
  ) => {
    onChange((prev) => ({
      ...prev,
      conditions: {
        ...prev.conditions,
        [key]: {
          ...prev.conditions[key],
          ...patch,
        },
      },
    }));
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
          <div>
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Reaction Conditions & Provenance (Never Auto-Filled)
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Leave numeric values blank when unmeasured — missing experimental values remain explicit
              nulls rather than fabricated defaults.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {conditionSpecs.map((spec) => {
            const entry = pkg.conditions[spec.key] as ConditionFieldEntry<string | number>;
            return (
              <div
                key={spec.key}
                className="space-y-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold text-cyan-200">
                    {spec.label}
                  </span>
                  <select
                    disabled={readOnly}
                    value={entry.confidence}
                    onChange={(e) =>
                      updateCondField(spec.key, {
                        confidence: e.target.value as ConfidenceStatus,
                      })
                    }
                    className="h-6 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5 font-mono text-[10px] text-slate-300"
                  >
                    {CONFIDENCES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {spec.numeric ? (
                    <input
                      type="number"
                      step="any"
                      disabled={readOnly}
                      value={entry.value ?? ''}
                      onChange={(e) =>
                        updateCondField(spec.key, {
                          value: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="null (unmeasured)"
                      className="col-span-2 h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  ) : (
                    <input
                      type="text"
                      disabled={readOnly}
                      value={typeof entry.value === 'string' ? entry.value : ''}
                      onChange={(e) =>
                        updateCondField(spec.key, {
                          value: e.target.value || null,
                        })
                      }
                      placeholder={spec.placeholderUnit}
                      className="col-span-2 h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  )}

                  <input
                    type="text"
                    disabled={readOnly}
                    value={entry.unit}
                    onChange={(e) => updateCondField(spec.key, { unit: e.target.value })}
                    placeholder={spec.numeric ? spec.placeholderUnit : 'unit'}
                    className="h-8 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-mono text-xs text-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={entry.qualitative}
                    onChange={(e) => updateCondField(spec.key, { qualitative: e.target.value })}
                    placeholder="Qualitative note"
                    className="h-7 rounded border border-cyan-500/15 bg-[#070E1F] px-2 text-[11px] text-slate-300"
                  />
                  <select
                    disabled={readOnly}
                    value={entry.source}
                    onChange={(e) => updateCondField(spec.key, { source: e.target.value })}
                    className="h-7 rounded border border-cyan-500/15 bg-[#070E1F] px-2 font-mono text-[10px] text-slate-300"
                  >
                    {p1Db.data_sources.map((src) => (
                      <option key={src.source_id} value={src.source_id}>
                        {src.source_id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
