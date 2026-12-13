import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AtomMappingEntry,
  AuthoringObservationEntry,
  BondChangeEntry,
  BondChangeType,
  DeclarativeStageEntry,
  DeclarativeStageKind,
  MechanismClassification,
  MechanismStepRecord,
  ReactionAuthoringPackage,
} from '../../../chemistry/reactionChamber/authoring/types';
import type { RepresentationStatus } from '../../../chemistry/reactionChamber/simulation/types';
import type {
  ConfidenceStatus,
  MechanismAvailability,
  ReactionChamberDatabase,
} from '../../../chemistry/reactionChamber/types';

interface AuthoringTabsPartBProps {
  activeTab: 'mechanism' | 'observations' | 'timeline';
  pkg: ReactionAuthoringPackage;
  p1Db: ReactionChamberDatabase;
  readOnly: boolean;
  onChange: (updater: (prev: ReactionAuthoringPackage) => ReactionAuthoringPackage) => void;
}

const MECHANISM_CLASSES: MechanismClassification[] = [
  'REFERENCE_SUPPORTED',
  'COMPUTATION_SUPPORTED',
  'EDUCATIONAL_SIMPLIFICATION',
  'ILLUSTRATIVE_ONLY',
  'UNVERIFIED',
];

const BOND_CHANGE_TYPES: BondChangeType[] = [
  'FORMED',
  'BROKEN',
  'ORDER_INCREASED',
  'ORDER_DECREASED',
  'ORDER_CHANGED',
];

const STAGE_KINDS: DeclarativeStageKind[] = [
  'initial_mixture',
  'molecular_orientation',
  'interaction',
  'bond_transformation',
  'product_formation',
  'solvation',
  'precipitate_formation',
  'gas_evolution',
  'final_mixture',
];

const REP_STATUSES: RepresentationStatus[] = [
  'REFERENCE',
  'COMPUTED',
  'APPROXIMATE',
  'ILLUSTRATIVE',
];

const CONFIDENCES: ConfidenceStatus[] = [
  'EXPERIMENTAL',
  'REFERENCE',
  'COMPUTED',
  'APPROXIMATE',
  'ILLUSTRATIVE',
  'UNVERIFIED',
];

export function AuthoringTabsPartB({
  activeTab,
  pkg,
  p1Db,
  readOnly,
  onChange,
}: AuthoringTabsPartBProps) {
  const [inspectSpeciesId, setInspectSpeciesId] = useState<string>(
    pkg.participants[0]?.species_id ?? ''
  );

  const inspectedStructure = useMemo(() => {
    const part = pkg.participants.find((p) => p.species_id === inspectSpeciesId);
    if (!part) return null;
    return (
      (part.structure_id ? p1Db.structures.find((s) => s.id === part.structure_id) : undefined) ??
      (part.compound_id
        ? p1Db.structures.find((s) => s.compound_id === part.compound_id)
        : undefined) ??
      null
    );
  }, [inspectSpeciesId, pkg.participants, p1Db.structures]);

  const participantOptions = pkg.participants;
  const primarySource = pkg.info.source_records[0] ?? 'src_curriculum_chem11_12';

  // ============================================================================
  // TAB 04: MECHANISM, ATOM MAPPING & BOND CHANGES
  // ============================================================================
  if (activeTab === 'mechanism') {
    const addStep = () => {
      const nextNum = pkg.mechanism.steps.length + 1;
      const newStep: MechanismStepRecord = {
        step_id: `mstep_${Date.now().toString(36)}`,
        step_number: nextNum,
        title: `Elementary / Conceptual Step ${nextNum}`,
        description: '',
        input_species_ids: pkg.participants
          .filter((p) => p.role === 'Reactant')
          .map((p) => p.species_id),
        output_species_ids: pkg.participants
          .filter((p) => p.role === 'Product')
          .map((p) => p.species_id),
        intermediate_species_ids: [],
        atom_mapping_ids: [],
        bond_change_ids: [],
        charge_deltas: [],
        proton_transfers: [],
        electron_transfers: [],
        reactive_events: ['Describe molecular rearrangement or transfer'],
        scientific_evidence: '',
        mechanism_confidence: pkg.mechanism.classification,
      };
      onChange((p) => ({
        ...p,
        mechanism: { ...p.mechanism, steps: [...p.mechanism.steps, newStep] },
      }));
    };

    const addAtomMapping = () => {
      const src = participantOptions.find((p) => p.role === 'Reactant') ?? participantOptions[0];
      const dst = participantOptions.find((p) => p.role === 'Product') ?? participantOptions[0];
      const next: AtomMappingEntry = {
        mapping_id: `am_${Date.now().toString(36)}`,
        element: 'H',
        atom_identifier: `atom_${pkg.atom_mappings.length + 1}`,
        source_species_id: src?.species_id ?? '',
        source_atom_index: 0,
        destination_species_id: dst?.species_id ?? '',
        destination_atom_index: 0,
        source_formal_charge: 0,
        destination_formal_charge: 0,
        notes: 'Conserved atom correspondence',
      };
      onChange((p) => ({ ...p, atom_mappings: [...p.atom_mappings, next] }));
    };

    const addBondChange = () => {
      const sp = participantOptions[0];
      const next: BondChangeEntry = {
        change_id: `bc_${Date.now().toString(36)}`,
        change_type: 'FORMED',
        species_id: sp?.species_id ?? '',
        atom_a_index: 0,
        atom_b_index: 1,
        initial_order: 0,
        final_order: 1,
        is_dative: false,
        notes: 'Specify bond formation / cleavage event',
      };
      onChange((p) => ({ ...p, bond_changes: [...p.bond_changes, next] }));
    };

    return (
      <div className="space-y-5 text-xs">
        {/* Scientific Classification */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Mechanism Scientific Status & Anti-Fabrication Policy
            </h3>
            <span className="font-mono text-[10px] text-amber-300">
              Balanced equation alone does not prove elementary mechanism
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Mechanism Classification
              </span>
              <select
                disabled={readOnly}
                value={pkg.mechanism.classification}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    mechanism: {
                      ...p.mechanism,
                      classification: e.target.value as MechanismClassification,
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 font-mono text-xs text-slate-100"
              >
                {MECHANISM_CLASSES.map((mc) => (
                  <option key={mc} value={mc}>
                    {mc}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-slate-400">
                Part 01 Mechanism Availability
              </span>
              <select
                disabled={readOnly}
                value={pkg.mechanism.mechanism_availability}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    mechanism: {
                      ...p.mechanism,
                      mechanism_availability: e.target.value as MechanismAvailability,
                    },
                  }))
                }
                className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2 font-mono text-xs text-slate-100"
              >
                <option value="NOT_PROVIDED">NOT_PROVIDED (Conceptual Only)</option>
                <option value="PARTIAL">PARTIAL (Conceptual Gap)</option>
                <option value="AVAILABLE">AVAILABLE (Reference Elementary Mechanism)</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-slate-400">
              Scientific Rationale / Evidence Boundary
            </span>
            <textarea
              rows={2}
              disabled={readOnly}
              value={pkg.mechanism.rationale}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  mechanism: { ...p.mechanism, rationale: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5 text-xs text-slate-100"
            />
          </label>
        </section>

        {/* P1 Structure Atom/Bond Topology Inspector */}
        <section className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Part 01 Molecular Topology Reference Inspector
            </h4>
            <select
              value={inspectSpeciesId}
              onChange={(e) => setInspectSpeciesId(e.target.value)}
              aria-label="Inspect participant P1 topology"
              className="h-7 rounded border border-cyan-500/25 bg-[#040814] px-2 font-mono text-[11px] text-cyan-200"
            >
              {participantOptions.map((p) => (
                <option key={p.participant_id} value={p.species_id}>
                  {p.formula} ({p.species_id})
                </option>
              ))}
            </select>
          </div>

          {inspectedStructure ? (
            <div className="grid gap-3 md:grid-cols-2 rounded-lg border border-cyan-500/15 bg-[#040814] p-3 font-mono text-[11px]">
              <div>
                <div className="text-[10px] uppercase text-slate-400">
                  Atoms ({inspectedStructure.atom_information.length})
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {inspectedStructure.atom_information.map((a) => (
                    <span
                      key={a.atom_index}
                      className="rounded border border-cyan-500/20 bg-[#070E1F] px-2 py-0.5 text-cyan-200"
                    >
                      #{a.atom_index}: {a.element} (q={a.formal_charge})
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">
                  Bonds ({inspectedStructure.bond_information.length})
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {inspectedStructure.bond_information.map((b) => (
                    <span
                      key={b.bond_index}
                      className="rounded border border-cyan-500/20 bg-[#070E1F] px-2 py-0.5 text-slate-300"
                    >
                      {b.atom_a}–{b.atom_b} (ord {b.bond_order})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px] text-slate-400">
              Selected species uses formula/charge representation without explicit multi-atom bond
              table in Part 01.
            </div>
          )}
        </section>

        {/* Mechanism Steps */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Mechanism Steps ({pkg.mechanism.steps.length})
            </h4>
            {!readOnly && (
              <button
                type="button"
                onClick={addStep}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-mono text-[11px] text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Step</span>
              </button>
            )}
          </div>

          {pkg.mechanism.steps.length === 0 ? (
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-slate-400">
              No elementary mechanism steps authored (valid when experimental mechanism is unavailable
              and reaction uses conceptual Part 02 simulation).
            </div>
          ) : (
            <div className="space-y-2.5">
              {pkg.mechanism.steps.map((step, sIdx) => (
                <div
                  key={step.step_id}
                  className="space-y-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs text-cyan-200">
                      <span>Step {step.step_number}</span>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={step.title}
                        onChange={(e) =>
                          onChange((p) => ({
                            ...p,
                            mechanism: {
                              ...p.mechanism,
                              steps: p.mechanism.steps.map((st, i) =>
                                i === sIdx ? { ...st, title: e.target.value } : st
                              ),
                            },
                          }))
                        }
                        className="h-7 w-64 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-xs text-slate-100"
                      />
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange((p) => ({
                            ...p,
                            mechanism: {
                              ...p.mechanism,
                              steps: p.mechanism.steps.filter((_, i) => i !== sIdx),
                            },
                          }))
                        }
                        className="rounded border border-rose-500/30 px-2 py-1 font-mono text-[10px] text-rose-300"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2 md:grid-cols-2">
                    <input
                      type="text"
                      disabled={readOnly}
                      value={step.description}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          mechanism: {
                            ...p.mechanism,
                            steps: p.mechanism.steps.map((st, i) =>
                              i === sIdx ? { ...st, description: e.target.value } : st
                            ),
                          },
                        }))
                      }
                      placeholder="Step description"
                      className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      disabled={readOnly}
                      value={step.scientific_evidence}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          mechanism: {
                            ...p.mechanism,
                            steps: p.mechanism.steps.map((st, i) =>
                              i === sIdx ? { ...st, scientific_evidence: e.target.value } : st
                            ),
                          },
                        }))
                      }
                      placeholder="Scientific evidence / citation (required if REFERENCE_SUPPORTED)"
                      className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Atom Mapping Table */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Conserved Atom Mapping ({pkg.atom_mappings.length})
            </h4>
            {!readOnly && (
              <button
                type="button"
                onClick={addAtomMapping}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-mono text-[11px] text-cyan-100 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Atom Map</span>
              </button>
            )}
          </div>

          {pkg.atom_mappings.length === 0 ? (
            <div className="rounded border border-cyan-500/15 bg-[#040814] p-3 text-slate-400">
              No explicit atom mappings recorded yet.
            </div>
          ) : (
            <div className="max-h-60 overflow-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="border-b border-cyan-500/15 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5">El</th>
                    <th className="px-2.5 py-1.5">Atom ID</th>
                    <th className="px-2.5 py-1.5">Source Species & Idx</th>
                    <th className="px-2.5 py-1.5">Dest Species & Idx</th>
                    <th className="px-2.5 py-1.5">q (i→f)</th>
                    {!readOnly && <th className="px-2.5 py-1.5">Del</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-500/10">
                  {pkg.atom_mappings.map((am, idx) => (
                    <tr key={am.mapping_id}>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={am.element}
                          onChange={(e) =>
                            onChange((p) => ({
                              ...p,
                              atom_mappings: p.atom_mappings.map((item, i) =>
                                i === idx ? { ...item, element: e.target.value } : item
                              ),
                            }))
                          }
                          className="h-7 w-12 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5 text-center text-cyan-200"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={am.atom_identifier}
                          onChange={(e) =>
                            onChange((p) => ({
                              ...p,
                              atom_mappings: p.atom_mappings.map((item, i) =>
                                i === idx ? { ...item, atom_identifier: e.target.value } : item
                              ),
                            }))
                          }
                          className="h-7 w-24 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5 text-slate-200"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1">
                          <select
                            disabled={readOnly}
                            value={am.source_species_id}
                            onChange={(e) =>
                              onChange((p) => ({
                                ...p,
                                atom_mappings: p.atom_mappings.map((item, i) =>
                                  i === idx ? { ...item, source_species_id: e.target.value } : item
                                ),
                              }))
                            }
                            className="h-7 max-w-[140px] rounded border border-cyan-500/20 bg-[#070E1F] px-1 text-[10px]"
                          >
                            {participantOptions.map((pt) => (
                              <option key={pt.participant_id} value={pt.species_id}>
                                {pt.formula}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            disabled={readOnly}
                            value={am.source_atom_index}
                            onChange={(e) =>
                              onChange((p) => ({
                                ...p,
                                atom_mappings: p.atom_mappings.map((item, i) =>
                                  i === idx
                                    ? { ...item, source_atom_index: Math.max(0, Number(e.target.value) || 0) }
                                    : item
                                ),
                              }))
                            }
                            className="h-7 w-12 rounded border border-cyan-500/20 bg-[#070E1F] px-1 text-center"
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1">
                          <select
                            disabled={readOnly}
                            value={am.destination_species_id}
                            onChange={(e) =>
                              onChange((p) => ({
                                ...p,
                                atom_mappings: p.atom_mappings.map((item, i) =>
                                  i === idx
                                    ? { ...item, destination_species_id: e.target.value }
                                    : item
                                ),
                              }))
                            }
                            className="h-7 max-w-[140px] rounded border border-cyan-500/20 bg-[#070E1F] px-1 text-[10px]"
                          >
                            {participantOptions.map((pt) => (
                              <option key={pt.participant_id} value={pt.species_id}>
                                {pt.formula}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            disabled={readOnly}
                            value={am.destination_atom_index}
                            onChange={(e) =>
                              onChange((p) => ({
                                ...p,
                                atom_mappings: p.atom_mappings.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        destination_atom_index: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="h-7 w-12 rounded border border-cyan-500/20 bg-[#070E1F] px-1 text-center"
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5 tabular-nums text-slate-300">
                        {am.source_formal_charge}→{am.destination_formal_charge}
                      </td>
                      {!readOnly && (
                        <td className="px-2.5 py-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onChange((p) => ({
                                ...p,
                                atom_mappings: p.atom_mappings.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label="Delete atom mapping"
                            className="rounded border border-rose-500/30 p-1 text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Bond Change Editor */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Bond Formation & Cleavage Events ({pkg.bond_changes.length})
            </h4>
            {!readOnly && (
              <button
                type="button"
                onClick={addBondChange}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-mono text-[11px] text-cyan-100 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Bond Event</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            {pkg.bond_changes.map((bc, idx) => (
              <div
                key={bc.change_id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5 font-mono text-[11px]"
              >
                <select
                  disabled={readOnly}
                  value={bc.change_type}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx
                          ? { ...item, change_type: e.target.value as BondChangeType }
                          : item
                      ),
                    }))
                  }
                  className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-2 text-cyan-200"
                >
                  {BOND_CHANGE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  disabled={readOnly}
                  value={bc.species_id}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx ? { ...item, species_id: e.target.value } : item
                      ),
                    }))
                  }
                  className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-2"
                >
                  {participantOptions.map((pt) => (
                    <option key={pt.participant_id} value={pt.species_id}>
                      {pt.formula}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400">Atoms:</span>
                <input
                  type="number"
                  min={0}
                  disabled={readOnly}
                  value={bc.atom_a_index}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx ? { ...item, atom_a_index: Number(e.target.value) || 0 } : item
                      ),
                    }))
                  }
                  className="h-7 w-12 rounded border border-cyan-500/20 bg-[#070E1F] text-center"
                />
                <span>–</span>
                <input
                  type="number"
                  min={0}
                  disabled={readOnly}
                  value={bc.atom_b_index}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx ? { ...item, atom_b_index: Number(e.target.value) || 0 } : item
                      ),
                    }))
                  }
                  className="h-7 w-12 rounded border border-cyan-500/20 bg-[#070E1F] text-center"
                />
                <span className="text-slate-400">Order:</span>
                <select
                  disabled={readOnly}
                  value={bc.initial_order}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx
                          ? { ...item, initial_order: Number(e.target.value) as 0 | 1 | 2 | 3 }
                          : item
                      ),
                    }))
                  }
                  className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5"
                >
                  {[0, 1, 2, 3].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                <span>→</span>
                <select
                  disabled={readOnly}
                  value={bc.final_order}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx
                          ? { ...item, final_order: Number(e.target.value) as 0 | 1 | 2 | 3 }
                          : item
                      ),
                    }))
                  }
                  className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-1.5"
                >
                  {[0, 1, 2, 3].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  disabled={readOnly}
                  value={bc.notes}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      bond_changes: p.bond_changes.map((item, i) =>
                        i === idx ? { ...item, notes: e.target.value } : item
                      ),
                    }))
                  }
                  placeholder="Notes"
                  className="h-7 min-w-[160px] flex-1 rounded border border-cyan-500/20 bg-[#070E1F] px-2 font-sans text-slate-200"
                />
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((p) => ({
                        ...p,
                        bond_changes: p.bond_changes.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label="Delete bond change"
                    className="rounded border border-rose-500/30 p-1 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // TAB 05: OBSERVATIONS & 3-LAYER VISUAL COLOR SYSTEM
  // ============================================================================
  if (activeTab === 'observations') {
    const addObservation = (kind: 'physical' | 'chemical') => {
      const next: AuthoringObservationEntry = {
        observation_id: `obs_${kind}_${Date.now().toString(36)}`,
        kind,
        observation_type: kind === 'physical' ? 'color' : 'species_formation',
        observation_name: kind === 'physical' ? 'Physical appearance' : 'Species change',
        description: '',
        initial_state: '',
        final_state: '',
        applicable_conditions: 'Standard lab conditions',
        source_reference: primarySource,
        confidence_status: 'REFERENCE',
        support_kind: 'qualitative',
        is_colorless_or_invisible: false,
      };
      onChange((p) => ({ ...p, observations: [...p.observations, next] }));
    };

    return (
      <div className="space-y-5 text-xs">
        {/* Observations */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Physical & Chemical Observations ({pkg.observations.length})
            </h3>
            {!readOnly && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addObservation('physical')}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-mono text-[11px] text-cyan-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Physical</span>
                </button>
                <button
                  type="button"
                  onClick={() => addObservation('chemical')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-400/15 px-2.5 py-1 font-mono text-[11px] text-emerald-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Chemical</span>
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3">
            {pkg.observations.map((obs, idx) => (
              <div
                key={obs.observation_id}
                className="space-y-2.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span
                      className={
                        obs.kind === 'physical' ? 'font-semibold text-cyan-300' : 'font-semibold text-emerald-300'
                      }
                    >
                      {obs.kind.toUpperCase()}
                    </span>
                    <select
                      disabled={readOnly}
                      value={obs.observation_type}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          observations: p.observations.map((item, i) =>
                            i === idx ? { ...item, observation_type: e.target.value } : item
                          ),
                        }))
                      }
                      className="h-7 rounded border border-cyan-500/20 bg-[#070E1F] px-2 text-slate-100"
                    >
                      {obs.kind === 'physical' ? (
                        <>
                          <option value="color">color</option>
                          <option value="precipitate_formation">precipitate_formation</option>
                          <option value="gas_evolution">gas_evolution</option>
                          <option value="dissolution">dissolution</option>
                          <option value="phase_change">phase_change</option>
                          <option value="temperature_change">temperature_change</option>
                          <option value="odor">odor</option>
                          <option value="other">other</option>
                        </>
                      ) : (
                        <>
                          <option value="species_formation">species_formation</option>
                          <option value="proton_transfer">proton_transfer</option>
                          <option value="electron_transfer">electron_transfer</option>
                          <option value="oxidation_state_change">oxidation_state_change</option>
                          <option value="bond_change">bond_change</option>
                          <option value="functional_group_transformation">
                            functional_group_transformation
                          </option>
                          <option value="chemical_equilibrium">chemical_equilibrium</option>
                          <option value="other">other</option>
                        </>
                      )}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={obs.is_colorless_or_invisible}
                        onChange={(e) =>
                          onChange((p) => ({
                            ...p,
                            observations: p.observations.map((item, i) =>
                              i === idx
                                ? { ...item, is_colorless_or_invisible: e.target.checked }
                                : item
                            ),
                          }))
                        }
                        className="accent-cyan-400"
                      />
                      <span>Colorless / Invisible</span>
                    </label>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange((p) => ({
                          ...p,
                          observations: p.observations.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Delete observation"
                      className="rounded border border-rose-500/30 p-1 text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={obs.description}
                    onChange={(e) =>
                      onChange((p) => ({
                        ...p,
                        observations: p.observations.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Scientific observation description"
                    className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 text-xs text-slate-100"
                  />
                  <div className="flex gap-2">
                    <select
                      disabled={readOnly}
                      value={obs.source_reference}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          observations: p.observations.map((item, i) =>
                            i === idx ? { ...item, source_reference: e.target.value } : item
                          ),
                        }))
                      }
                      className="h-8 flex-1 rounded border border-cyan-500/20 bg-[#070E1F] px-2 font-mono text-[11px]"
                    >
                      {p1Db.data_sources.map((src) => (
                        <option key={src.source_id} value={src.source_id}>
                          {src.source_id}
                        </option>
                      ))}
                    </select>
                    <select
                      disabled={readOnly}
                      value={obs.confidence_status}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          observations: p.observations.map((item, i) =>
                            i === idx
                              ? { ...item, confidence_status: e.target.value as ConfidenceStatus }
                              : item
                          ),
                        }))
                      }
                      className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2 font-mono text-[11px]"
                    >
                      {CONFIDENCES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3-Layer Visual Color System */}
        <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            3-Layer Scientific Color Configuration
          </h3>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-slate-400">
                Layer 1 · Atom Element Standard
              </div>
              <div className="mt-1 font-mono text-xs text-cyan-200">CPK_STANDARD (Locked)</div>
              <p className="mt-1 text-[11px] text-slate-400">
                Uses standard CPK colors (H white, C dark grey, N blue, O red, Cl green).
              </p>
            </div>
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-slate-400">
                Layer 2 · Species Highlight Palette
              </div>
              <div className="mt-1 font-mono text-xs text-cyan-200">ROLE_AND_CHARGE</div>
              <p className="mt-1 text-[11px] text-slate-400">
                Distinguishes reactants, products, catalysts, cations (+), and anions (−).
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-slate-400">
                Layer 3 · Bulk Solution Color
              </div>
              <label className="flex items-center gap-2 font-mono text-[11px] text-slate-200">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={pkg.visual_colors.bulk_solution_color.is_colorless_initial}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      visual_colors: {
                        ...p.visual_colors,
                        bulk_solution_color: {
                          ...p.visual_colors.bulk_solution_color,
                          is_colorless_initial: e.target.checked,
                          initial_rgba: e.target.checked ? [186, 230, 253, 0.04] : [56, 189, 248, 0.24],
                        },
                      },
                    }))
                  }
                  className="accent-cyan-400"
                />
                <span>Colorless Initial Medium</span>
              </label>
              <label className="flex items-center gap-2 font-mono text-[11px] text-slate-200">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={pkg.visual_colors.bulk_solution_color.is_colorless_final}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      visual_colors: {
                        ...p.visual_colors,
                        bulk_solution_color: {
                          ...p.visual_colors.bulk_solution_color,
                          is_colorless_final: e.target.checked,
                          final_rgba: e.target.checked ? [186, 230, 253, 0.04] : [134, 239, 172, 0.2],
                        },
                      },
                    }))
                  }
                  className="accent-cyan-400"
                />
                <span>Colorless Final Medium</span>
              </label>
              <label className="flex items-center gap-2 font-mono text-[11px] text-slate-200">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={pkg.visual_colors.bulk_solution_color.indicator_supported}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      visual_colors: {
                        ...p.visual_colors,
                        bulk_solution_color: {
                          ...p.visual_colors.bulk_solution_color,
                          indicator_supported: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-cyan-400"
                />
                <span>pH Indicator Supported</span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={pkg.visual_colors.bulk_solution_color.final_name}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    visual_colors: {
                      ...p.visual_colors,
                      bulk_solution_color: {
                        ...p.visual_colors.bulk_solution_color,
                        final_name: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="Final solution appearance label"
                className="h-7 w-full rounded border border-cyan-500/20 bg-[#070E1F] px-2 text-[11px] text-slate-100"
              />
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // TAB 06: DECLARATIVE 2.5D SIMULATION TIMELINE AUTHORING
  // ============================================================================
  const addStage = () => {
    const idx = pkg.declarative_stages.length + 1;
    const speciesLayouts: DeclarativeStageEntry['species_layouts'] = {};
    participantOptions.forEach((p, pIdx) => {
      speciesLayouts[p.species_id] = {
        x: -110 + pIdx * 95,
        y: (pIdx % 2 === 0 ? -1 : 1) * 28,
        z: 0,
        yaw_deg: 0,
        visible: true,
        highlight:
          p.role === 'Catalyst' ? 'catalyst' : p.role === 'Product' ? 'product' : 'reactant',
      };
    });

    const stage: DeclarativeStageEntry = {
      stage_id: `st_${Date.now().toString(36)}`,
      stage_code: `STATE 0${idx}`,
      stage_kind: idx === 1 ? 'initial_mixture' : 'interaction',
      display_name: `Reaction Stage ${idx}`,
      description: 'Declarative 2.5D simulation state.',
      duration_sec: 4,
      active_species_ids: Array.from(new Set(participantOptions.map((p) => p.species_id))),
      species_layouts: speciesLayouts,
      highlighted_bond_change_ids: [],
      observation_effects: {
        solution_color_name: pkg.visual_colors.bulk_solution_color.initial_name,
        solution_rgba: pkg.visual_colors.bulk_solution_color.initial_rgba,
        is_colorless: pkg.visual_colors.bulk_solution_color.is_colorless_initial,
        gas_bubbles_intensity: 0,
        precipitate_intensity: 0,
        metal_deposit_intensity: 0,
        exothermic_intensity: 0,
        dissolution_intensity: 0,
        solvent_behavior: 'dispersed',
      },
      scientific_classification: 'ILLUSTRATIVE',
    };
    onChange((p) => ({ ...p, declarative_stages: [...p.declarative_stages, stage] }));
  };

  const moveStage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pkg.declarative_stages.length) return;
    onChange((p) => {
      const next = [...p.declarative_stages];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...p, declarative_stages: next };
    });
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-cyan-500/20 bg-[#070E1F] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2.5">
          <div>
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Declarative 2.5D Simulation Stages ({pkg.declarative_stages.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Pure JSON stage keyframes consumed directly by the Part 02 engine. Executable code is
              strictly prohibited.
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={addStage}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3 py-1.5 font-mono text-[11px] text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Declarative Stage</span>
            </button>
          )}
        </div>

        {pkg.declarative_stages.length === 0 ? (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/8 p-3 text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              No stages authored yet. Add stages here to control 2.5D coordinates, bond highlights,
              and physical observation intensities.
            </span>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {pkg.declarative_stages.map((st, sIdx) => (
              <div
                key={st.stage_id}
                className="space-y-3 rounded-lg border border-cyan-500/20 bg-[#040814] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <input
                      type="text"
                      disabled={readOnly}
                      value={st.stage_code}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx ? { ...item, stage_code: e.target.value } : item
                          ),
                        }))
                      }
                      className="h-7 w-24 rounded border border-cyan-500/25 bg-[#070E1F] px-2 font-semibold text-cyan-300"
                    />
                    <select
                      disabled={readOnly}
                      value={st.stage_kind}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? { ...item, stage_kind: e.target.value as DeclarativeStageKind }
                              : item
                          ),
                        }))
                      }
                      className="h-7 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-slate-200"
                    >
                      {STAGE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    <select
                      disabled={readOnly}
                      value={st.scientific_classification}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  scientific_classification: e.target.value as RepresentationStatus,
                                }
                              : item
                          ),
                        }))
                      }
                      className="h-7 rounded border border-cyan-500/25 bg-[#070E1F] px-2 text-amber-200"
                    >
                      {REP_STATUSES.map((rs) => (
                        <option key={rs} value={rs}>
                          {rs}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1 text-slate-400">
                      <span>Dur(s)</span>
                      <input
                        type="number"
                        min={0.5}
                        max={60}
                        step={0.5}
                        disabled={readOnly}
                        value={st.duration_sec}
                        onChange={(e) =>
                          onChange((p) => ({
                            ...p,
                            declarative_stages: p.declarative_stages.map((item, i) =>
                              i === sIdx
                                ? { ...item, duration_sec: Math.max(0.5, Number(e.target.value) || 3) }
                                : item
                            ),
                          }))
                        }
                        className="h-7 w-14 rounded border border-cyan-500/25 bg-[#070E1F] px-1 text-center tabular-nums text-slate-100"
                      />
                    </label>
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveStage(sIdx, -1)}
                        aria-label="Move stage up"
                        className="rounded border border-cyan-500/20 p-1 text-slate-300 hover:text-cyan-200"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStage(sIdx, 1)}
                        aria-label="Move stage down"
                        className="rounded border border-cyan-500/20 p-1 text-slate-300 hover:text-cyan-200"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChange((p) => ({
                            ...p,
                            declarative_stages: p.declarative_stages.filter((_, i) => i !== sIdx),
                          }))
                        }
                        aria-label="Remove stage"
                        className="rounded border border-rose-500/30 p-1 text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={st.display_name}
                    onChange={(e) =>
                      onChange((p) => ({
                        ...p,
                        declarative_stages: p.declarative_stages.map((item, i) =>
                          i === sIdx ? { ...item, display_name: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Stage display title"
                    className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    disabled={readOnly}
                    value={st.description}
                    onChange={(e) =>
                      onChange((p) => ({
                        ...p,
                        declarative_stages: p.declarative_stages.map((item, i) =>
                          i === sIdx ? { ...item, description: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Scientific explanation for this stage"
                    className="h-8 rounded border border-cyan-500/20 bg-[#070E1F] px-2.5 text-xs text-slate-200"
                  />
                </div>

                {/* Observation FX intensities */}
                <div className="grid gap-2 sm:grid-cols-4 font-mono text-[10px]">
                  <label className="flex flex-col gap-1 text-slate-300">
                    <span>Gas Bubbles: {Math.round(st.observation_effects.gas_bubbles_intensity * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={readOnly}
                      value={st.observation_effects.gas_bubbles_intensity}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  observation_effects: {
                                    ...item.observation_effects,
                                    gas_bubbles_intensity: Number(e.target.value),
                                  },
                                }
                              : item
                          ),
                        }))
                      }
                      className="accent-cyan-400"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-slate-300">
                    <span>Precipitate: {Math.round(st.observation_effects.precipitate_intensity * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={readOnly}
                      value={st.observation_effects.precipitate_intensity}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  observation_effects: {
                                    ...item.observation_effects,
                                    precipitate_intensity: Number(e.target.value),
                                  },
                                }
                              : item
                          ),
                        }))
                      }
                      className="accent-cyan-400"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-slate-300">
                    <span>Exothermic: {Math.round(st.observation_effects.exothermic_intensity * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={readOnly}
                      value={st.observation_effects.exothermic_intensity}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  observation_effects: {
                                    ...item.observation_effects,
                                    exothermic_intensity: Number(e.target.value),
                                  },
                                }
                              : item
                          ),
                        }))
                      }
                      className="accent-cyan-400"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-slate-300 pt-2">
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={st.observation_effects.is_colorless}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  observation_effects: {
                                    ...item.observation_effects,
                                    is_colorless: e.target.checked,
                                    solution_rgba: e.target.checked
                                      ? [186, 230, 253, 0.04]
                                      : [56, 189, 248, 0.22],
                                  },
                                }
                              : item
                          ),
                        }))
                      }
                      className="accent-cyan-400"
                    />
                    <span>Colorless Medium</span>
                  </label>
                </div>

                {/* Species 2.5D coordinate anchors */}
                {participantOptions.length > 0 && (
                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 border-t border-cyan-500/10 pt-2">
                    {participantOptions.slice(0, 6).map((pt) => {
                      const lay = st.species_layouts[pt.species_id] ?? {
                        x: 0,
                        y: 0,
                        z: 0,
                        yaw_deg: 0,
                        visible: true,
                        highlight: 'reactant' as const,
                      };
                      const updatePos = (axis: 'x' | 'y' | 'z', val: number) => {
                        onChange((p) => ({
                          ...p,
                          declarative_stages: p.declarative_stages.map((item, i) =>
                            i === sIdx
                              ? {
                                  ...item,
                                  species_layouts: {
                                    ...item.species_layouts,
                                    [pt.species_id]: { ...lay, [axis]: val },
                                  },
                                }
                              : item
                          ),
                        }));
                      };
                      return (
                        <div
                          key={pt.participant_id}
                          className="flex items-center justify-between gap-1.5 rounded border border-cyan-500/15 bg-[#070E1F] px-2 py-1 font-mono text-[10px]"
                        >
                          <span className="truncate font-semibold text-cyan-200">{pt.formula}</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              disabled={readOnly}
                              value={lay.x}
                              onChange={(e) => updatePos('x', Number(e.target.value) || 0)}
                              aria-label={`${pt.formula} x position`}
                              className="h-6 w-12 rounded border border-cyan-500/20 bg-[#040814] text-center"
                            />
                            <input
                              type="number"
                              disabled={readOnly}
                              value={lay.y}
                              onChange={(e) => updatePos('y', Number(e.target.value) || 0)}
                              aria-label={`${pt.formula} y position`}
                              className="h-6 w-12 rounded border border-cyan-500/20 bg-[#040814] text-center"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
