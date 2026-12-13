import { useMemo } from 'react';
import {
  AlertTriangle,
  Atom,
  Beaker,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Layers,
  Link2,
  Sparkles,
} from 'lucide-react';
import type {
  ChamberViewSettings,
  CompiledReactionSimulation,
  EvaluatedSimulationFrame,
  IndicatorKind,
} from '../../chemistry/reactionChamber/simulation/types';

interface LeftReactionDrawerProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  simulation: CompiledReactionSimulation;
  frame: EvaluatedSimulationFrame;
  selectedMoleculeUid: string | null;
  onSelectMolecule: (moleculeUid: string | null) => void;
}

export function LeftReactionDrawer({
  collapsed,
  onToggleCollapse,
  simulation,
  frame,
  selectedMoleculeUid,
  onSelectMolecule,
}: LeftReactionDrawerProps) {
  const { hydrated, molecules, reaction, completeness } = simulation;

  const reactants = hydrated.participants.filter((p) => p.participant_role === 'Reactant');
  const products = hydrated.participants.filter((p) => p.participant_role === 'Product');
  const catalystsOrSolvents = hydrated.participants.filter(
    (p) => p.participant_role !== 'Reactant' && p.participant_role !== 'Product'
  );

  if (collapsed) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center justify-between border-r border-cyan-500/20 bg-[#070E1F] py-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand reaction participants panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 text-cyan-300 hover:bg-cyan-500/15"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-slate-400 [writing-mode:vertical-rl]">
          Species & Conditions
        </span>
        <Beaker className="h-4 w-4 text-cyan-400/70" />
      </aside>
    );
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-cyan-500/20 bg-[#070E1F] lg:w-72 lg:border-b-0 lg:border-r">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-4 py-2.5">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300">
          Reaction Data & Species
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse left panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-white/5 hover:text-cyan-200"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {/* Reaction Summary */}
        <section className="space-y-1.5 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center justify-between font-mono text-[10px] text-cyan-400">
            <span>{reaction.reaction_code}</span>
            <span>{reaction.education_level}</span>
          </div>
          <h3 className="text-sm font-medium text-cyan-50">{reaction.reaction_name}</h3>
          <p className="leading-relaxed text-slate-300/90">{reaction.summary}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 font-mono text-[10px] text-slate-400">
            <span>Confidence: {reaction.confidence_status}</span>
            <span>·</span>
            <span>Validation: {completeness.validation_status}</span>
          </div>
        </section>

        {/* Representation Notice */}
        {!simulation.has_verified_mechanism && (
          <section className="rounded-lg border border-amber-400/30 bg-amber-400/8 p-2.5 text-[11px] text-amber-200">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Conceptual Sequence Notice</span>
            </div>
            <p className="mt-1 leading-relaxed text-amber-100/85">{simulation.sequence_note}</p>
          </section>
        )}

        {/* Reactants & Products from P1 */}
        <section className="space-y-2 border-b border-cyan-500/15 pb-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Reactants ({reactants.length})
          </div>
          <div className="space-y-1.5">
            {reactants.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded border border-cyan-500/15 bg-[#040814] px-2.5 py-1.5"
              >
                <div>
                  <span className="font-mono font-semibold text-cyan-200">
                    {p.stoichiometric_coefficient && p.stoichiometric_coefficient > 1
                      ? `${p.stoichiometric_coefficient} `
                      : ''}
                    {p.species?.chemical_formula ?? p.species_id}
                  </span>
                  <span className="ml-1.5 text-[11px] text-slate-400">({p.phase})</span>
                </div>
                <span className="truncate text-[11px] text-slate-300">
                  {p.species?.species_name ?? ''}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Products ({products.length})
          </div>
          <div className="space-y-1.5">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded border border-emerald-500/20 bg-[#040814] px-2.5 py-1.5"
              >
                <div>
                  <span className="font-mono font-semibold text-emerald-300">
                    {p.stoichiometric_coefficient && p.stoichiometric_coefficient > 1
                      ? `${p.stoichiometric_coefficient} `
                      : ''}
                    {p.species?.chemical_formula ?? p.species_id}
                  </span>
                  <span className="ml-1.5 text-[11px] text-slate-400">({p.phase})</span>
                </div>
                <span className="truncate text-[11px] text-slate-300">
                  {p.species?.species_name ?? ''}
                </span>
              </div>
            ))}
          </div>

          {catalystsOrSolvents.length > 0 && (
            <>
              <div className="pt-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Catalysts & Medium ({catalystsOrSolvents.length})
              </div>
              <div className="space-y-1">
                {catalystsOrSolvents.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-amber-500/20 bg-[#040814] px-2.5 py-1.5"
                  >
                    <span className="font-mono text-amber-300">
                      {p.species?.chemical_formula ?? p.species_id} ({p.phase})
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {p.participant_role}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* P1 Reaction Conditions */}
        <section className="space-y-1.5 border-b border-cyan-500/15 pb-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            P1 Conditions & Environment
          </div>
          {hydrated.conditions.length === 0 ? (
            <p className="text-[11px] text-slate-400">No conditions recorded in P1.</p>
          ) : (
            hydrated.conditions.map((cond) => (
              <div
                key={cond.id}
                className="space-y-1 rounded border border-cyan-500/15 bg-[#040814] p-2.5 font-mono text-[11px]"
              >
                <div className="text-cyan-200">{cond.units_summary}</div>
                {cond.solvent && <div className="text-slate-300">Solvent: {cond.solvent}</div>}
                {cond.catalyst && <div className="text-amber-300">Catalyst: {cond.catalyst}</div>}
                {cond.other_conditions && (
                  <div className="font-sans text-[11px] text-slate-400">{cond.other_conditions}</div>
                )}
              </div>
            ))
          )}
        </section>

        {/* Active 2.5D Molecular Entities */}
        <section className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            2.5D Chamber Molecules (Click to Highlight)
          </div>
          <div className="space-y-1">
            {molecules.map((mol) => {
              const isActive = frame.active_molecule_group_uids.includes(mol.group_uid);
              const isSelected = selectedMoleculeUid === mol.group_uid;
              return (
                <button
                  key={mol.group_uid}
                  type="button"
                  onClick={() => onSelectMolecule(isSelected ? null : mol.group_uid)}
                  className={`flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-yellow-400 bg-yellow-400/10'
                      : isActive
                        ? 'border-cyan-500/25 bg-[#040814] hover:border-cyan-400/60'
                        : 'border-slate-800 bg-[#040814]/50 opacity-50 hover:opacity-80'
                  }`}
                >
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-cyan-100">
                      {mol.formula} ({mol.phase})
                    </div>
                    <div className="text-[10px] text-slate-400">{mol.species_name}</div>
                  </div>
                  <div className="text-right font-mono text-[10px]">
                    <div
                      className={
                        mol.role === 'Catalyst'
                          ? 'text-amber-300'
                          : mol.role === 'Product'
                            ? 'text-emerald-300'
                            : 'text-cyan-300'
                      }
                    >
                      {mol.role}
                    </div>
                    <div className="text-slate-500">{isActive ? 'In Chamber' : 'Standby'}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}

interface RightInspectionDrawerProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  simulation: CompiledReactionSimulation;
  frame: EvaluatedSimulationFrame;
  selectedAtomUid: string | null;
  selectedBondUid: string | null;
  selectedMoleculeUid: string | null;
  viewSettings: ChamberViewSettings;
  onUpdateViewSettings: (next: ChamberViewSettings) => void;
}

export function RightInspectionDrawer({
  collapsed,
  onToggleCollapse,
  simulation,
  frame,
  selectedAtomUid,
  selectedBondUid,
  selectedMoleculeUid,
  viewSettings,
  onUpdateViewSettings,
}: RightInspectionDrawerProps) {
  const selectedAtomFrame = useMemo(
    () => frame.atoms.find((af) => af.atom.atom_uid === selectedAtomUid) ?? null,
    [frame.atoms, selectedAtomUid]
  );
  const selectedBondFrame = useMemo(
    () => frame.bonds.find((bf) => bf.bond.bond_uid === selectedBondUid) ?? null,
    [frame.bonds, selectedBondUid]
  );
  const selectedMolecule = useMemo(
    () => simulation.molecules.find((m) => m.group_uid === selectedMoleculeUid) ?? null,
    [simulation.molecules, selectedMoleculeUid]
  );

  const atomByUid = useMemo(
    () => new Map(simulation.atoms.map((a) => [a.atom_uid, a])),
    [simulation.atoms]
  );

  const activeChangedBonds = useMemo(
    () => frame.bonds.filter((bf) => bf.highlight !== 'UNCHANGED'),
    [frame.bonds]
  );

  if (collapsed) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center justify-between border-l border-cyan-500/20 bg-[#070E1F] py-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand inspection and observation layers"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 text-cyan-300 hover:bg-cyan-500/15"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-slate-400 [writing-mode:vertical-rl]">
          Inspector & Layers
        </span>
        <Layers className="h-4 w-4 text-cyan-400/70" />
      </aside>
    );
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-cyan-500/20 bg-[#070E1F] lg:w-80 lg:border-l lg:border-t-0">
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-4 py-2.5">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300">
          Inspector & Observation Layers
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse right panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-white/5 hover:text-cyan-200"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {/* 1. Selected Atom / Bond / Molecule Inspector */}
        <section className="space-y-2 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-cyan-400">
            <Atom className="h-3.5 w-3.5" />
            <span>Selected Entity Inspector</span>
          </div>

          {!selectedAtomFrame && !selectedBondFrame && !selectedMolecule && (
            <p className="rounded border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px] text-slate-400">
              Click any atom sphere, bond cylinder, or molecular label in the 2.5D chamber to inspect its properties, partial charges, bond order, and P1 coordinate provenance.
            </p>
          )}

          {selectedAtomFrame && (
            <div className="space-y-1.5 rounded border border-cyan-400/35 bg-[#040814] p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-yellow-300">
                  Atom: {selectedAtomFrame.atom.element} ({selectedAtomFrame.atom.label})
                </span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  Z={selectedAtomFrame.atom.atomic_number}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                <dt className="text-slate-400">Atom UID:</dt>
                <dd className="truncate text-slate-200">{selectedAtomFrame.atom.atom_uid}</dd>
                <dt className="text-slate-400">Formal Charge:</dt>
                <dd className="text-cyan-300">
                  {selectedAtomFrame.formal_charge >= 0
                    ? `+${selectedAtomFrame.formal_charge}`
                    : selectedAtomFrame.formal_charge}
                </dd>
                <dt className="text-slate-400">Partial δ (EN):</dt>
                <dd className="text-slate-200">
                  {selectedAtomFrame.atom.partial_charge !== null
                    ? `${selectedAtomFrame.atom.partial_charge > 0 ? '+' : ''}${selectedAtomFrame.atom.partial_charge.toFixed(2)} (APPROXIMATE)`
                    : 'Not applicable'}
                </dd>
                <dt className="text-slate-400">Lone Pairs:</dt>
                <dd className="text-amber-300">{selectedAtomFrame.lone_pairs} pairs</dd>
                <dt className="text-slate-400">Oxidation State:</dt>
                <dd className="text-slate-200">
                  {selectedAtomFrame.oxidation_state !== null
                    ? selectedAtomFrame.oxidation_state >= 0
                      ? `+${selectedAtomFrame.oxidation_state}`
                      : String(selectedAtomFrame.oxidation_state)
                    : 'Not tracked'}
                </dd>
                <dt className="text-slate-400">2.5D Position:</dt>
                <dd className="text-slate-300">
                  ({Math.round(selectedAtomFrame.pos.x)}, {Math.round(selectedAtomFrame.pos.y)},{' '}
                  {Math.round(selectedAtomFrame.pos.z)})
                </dd>
              </dl>
            </div>
          )}

          {selectedBondFrame && (
            <div className="space-y-1.5 rounded border border-cyan-400/35 bg-[#040814] p-3">
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-200">
                <Link2 className="h-3.5 w-3.5 text-cyan-400" />
                <span>
                  Bond:{' '}
                  {atomByUid.get(selectedBondFrame.bond.atom_uid_a)?.element ??
                    selectedBondFrame.bond.atom_uid_a}{' '}
                  —{' '}
                  {atomByUid.get(selectedBondFrame.bond.atom_uid_b)?.element ??
                    selectedBondFrame.bond.atom_uid_b}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                <dt className="text-slate-400">Bond State:</dt>
                <dd className="text-amber-300">{selectedBondFrame.highlight}</dd>
                <dt className="text-slate-400">Current Order:</dt>
                <dd className="text-cyan-300">{selectedBondFrame.order}</dd>
                <dt className="text-slate-400">Initial → Final:</dt>
                <dd className="text-slate-200">
                  {selectedBondFrame.bond.initial_order} → {selectedBondFrame.bond.final_order}
                </dd>
                <dt className="text-slate-400">Dative/Coord:</dt>
                <dd className="text-slate-200">
                  {selectedBondFrame.bond.is_dative ? 'Yes (Coordinate)' : 'Standard covalent/ionic'}
                </dd>
              </dl>
            </div>
          )}

          {selectedMolecule && (
            <div className="space-y-1 rounded border border-cyan-500/25 bg-[#040814] p-3">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold text-cyan-200">
                  {selectedMolecule.formula} ({selectedMolecule.phase})
                </span>
                <span className="text-emerald-300">{selectedMolecule.role}</span>
              </div>
              <div className="text-[11px] text-slate-300">{selectedMolecule.species_name}</div>
              <div className="pt-1 font-mono text-[10px] text-cyan-400">
                Coords: {selectedMolecule.coordinate_method}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {selectedMolecule.coordinate_note}
              </p>
            </div>
          )}
        </section>

        {/* 2. Physical Observation Layer & 3-Layer Color System */}
        <section className="space-y-2.5 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-sky-300">
            <Droplets className="h-3.5 w-3.5" />
            <span>Physical Observations & Color System</span>
          </div>

          {/* 3-Layer Color System Legend */}
          <div className="space-y-1.5 rounded border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">1. Element Color:</span>
              <span className="font-mono text-slate-200">CPK Standard</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">2. Species Ring:</span>
              <span className="font-mono text-cyan-300">
                {viewSettings.showSpeciesHighlight ? 'Active (Role/Ion)' : 'Hidden'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">3. Bulk Solution:</span>
              <span
                className={`font-mono ${
                  frame.physical_effects.is_colorless ? 'text-slate-200' : 'text-sky-300'
                }`}
              >
                {frame.physical_effects.solution_color_name}
              </span>
            </div>
          </div>

          {/* Optional Approximate pH Indicator Overlay */}
          <div className="space-y-1">
            <label className="flex items-center justify-between font-mono text-[10px] text-slate-400">
              <span>Optional pH Indicator (APPROXIMATE)</span>
              {frame.physical_effects.implied_ph !== undefined && (
                <span className="text-cyan-300 tabular-nums">
                  est. pH ~{frame.physical_effects.implied_ph.toFixed(1)}
                </span>
              )}
            </label>
            <select
              value={viewSettings.indicator}
              onChange={(e) =>
                onUpdateViewSettings({
                  ...viewSettings,
                  indicator: e.target.value as IndicatorKind,
                })
              }
              className="h-8 w-full rounded border border-cyan-500/25 bg-[#040814] px-2.5 font-mono text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="none">None (Natural True Solution Color)</option>
              <option value="phenolphthalein">Phenolphthalein (APPROXIMATE)</option>
              <option value="methyl_orange">Methyl Orange (APPROXIMATE)</option>
              <option value="universal">Universal Indicator (APPROXIMATE)</option>
            </select>
          </div>

          {/* P1 Physical Observation Records */}
          <div className="space-y-1.5">
            {simulation.hydrated.physical_observations.map((obs) => (
              <div
                key={obs.id}
                className="rounded border border-cyan-500/15 bg-[#040814] p-2 text-[11px]"
              >
                <div className="flex items-center justify-between font-mono text-[10px] text-sky-300">
                  <span>{obs.observation_type}</span>
                  <span>{obs.confidence_status}</span>
                </div>
                <p className="mt-0.5 leading-relaxed text-slate-300">{obs.description}</p>
                {obs.visualization_distinction_note && (
                  <p className="mt-1 text-[10px] text-amber-300/90">
                    Note: {obs.visualization_distinction_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 3. Chemical Transformation Layer & Conservation Audit */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Chemical Transformations</span>
          </div>

          {/* Stage Chemical Events */}
          <div className="space-y-1 rounded border border-emerald-500/20 bg-[#040814] p-2.5">
            <div className="font-mono text-[10px] text-emerald-300">
              Active Stage Events ({frame.stage.stage_code})
            </div>
            {frame.stage.chemical_events.map((ev, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-200">
                <Flame className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400" />
                <span>{ev}</span>
              </div>
            ))}
          </div>

          {/* Active Bond Changes */}
          {activeChangedBonds.length > 0 && (
            <div className="space-y-1 rounded border border-cyan-500/15 bg-[#040814] p-2.5 font-mono text-[10px]">
              <div className="text-slate-400">Bond Breaking / Forming in Stage</div>
              {activeChangedBonds.map((bf) => {
                const aEl = atomByUid.get(bf.bond.atom_uid_a)?.element ?? '?';
                const bEl = atomByUid.get(bf.bond.atom_uid_b)?.element ?? '?';
                return (
                  <div key={bf.bond.bond_uid} className="flex items-center justify-between">
                    <span className="text-slate-200">
                      {aEl}—{bEl}
                    </span>
                    <span
                      className={
                        bf.highlight === 'BREAKING'
                          ? 'text-rose-300'
                          : bf.highlight === 'FORMING'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                      }
                    >
                      {bf.highlight} ({bf.bond.initial_order}→{bf.bond.final_order})
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* P1 Chemical Observations */}
          {simulation.hydrated.chemical_observations.map((obs) => (
            <div
              key={obs.id}
              className="rounded border border-cyan-500/15 bg-[#040814] p-2 text-[11px]"
            >
              <div className="flex items-center justify-between font-mono text-[10px] text-emerald-300">
                <span>{obs.observation_type}</span>
                <span>{obs.confidence_status}</span>
              </div>
              <p className="mt-0.5 leading-relaxed text-slate-300">{obs.description}</p>
            </div>
          ))}

          {/* Atom & Charge Conservation Telemetry */}
          <div className="rounded border border-emerald-500/25 bg-[#040814] p-2.5 font-mono text-[10px]">
            <div className="flex items-center justify-between text-emerald-300">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                <span>Conservation Audit</span>
              </span>
              <span className="tabular-nums">{simulation.conservation.mapped_atom_count} atoms</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-slate-300 tabular-nums">
              <span>Atoms Conserved:</span>
              <span className="text-emerald-400">
                {simulation.conservation.atoms_conserved ? 'TRUE' : 'FALSE'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300 tabular-nums">
              <span>Charge Conserved:</span>
              <span className="text-emerald-400">
                {simulation.conservation.charge_conserved
                  ? `TRUE (${simulation.conservation.charge_reactant} → ${simulation.conservation.charge_product})`
                  : 'FALSE'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
