import { useState } from 'react';
import {
  AlertTriangle,
  Download,
  Lock,
  NotebookPen,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { getElementBySymbol } from '../../../chemistry/elements';
import { buildWorkspaceSessionExportJson, type LabWorkspaceAction } from '../../../chemistry/interactionStudio/p2/stateManager';
import type {
  IonicSceneObject,
  LabObservationEntry,
  LabWorkspaceState,
  MolecularSceneObject,
  PhysicalSceneObject,
} from '../../../chemistry/interactionStudio/p2/types';

interface LabRightInspectorProps {
  state: LabWorkspaceState;
  dispatch: React.Dispatch<LabWorkspaceAction>;
  quickLabelOpen: boolean;
  onCloseQuickLabel: () => void;
  quickObserveOpen: boolean;
  onCloseQuickObserve: () => void;
}

export function LabRightInspector({
  state,
  dispatch,
  quickLabelOpen,
  onCloseQuickLabel,
  quickObserveOpen,
  onCloseQuickObserve,
}: LabRightInspectorProps) {
  const [labelText, setLabelText] = useState('');
  const [obsCategory, setObsCategory] = useState<LabObservationEntry['category']>('USER_NOTE');
  const [obsChange, setObsChange] = useState('');
  const [obsNote, setObsNote] = useState('');

  const selectedObj = state.interaction.selectedObjectId
    ? state.scientific.objects[state.interaction.selectedObjectId] ?? null
    : null;

  const selectedMol = selectedObj?.kind === 'molecular' ? (selectedObj as MolecularSceneObject) : null;
  const selectedAtom =
    selectedMol && state.interaction.selectedAtomKey?.objectId === selectedMol.id
      ? selectedMol.atoms.find((a) => a.id === state.interaction.selectedAtomKey?.atomId) ?? null
      : null;
  const selectedBond =
    selectedMol && state.interaction.selectedBondId
      ? selectedMol.bonds.find((b) => b.id === state.interaction.selectedBondId) ?? null
      : null;

  const selectedIon = selectedObj?.kind === 'ionic' ? (selectedObj as IonicSceneObject) : null;
  const selectedPhys = selectedObj?.kind === 'physical' ? (selectedObj as PhysicalSceneObject) : null;

  const handleExportSessionJson = () => {
    const json = buildWorkspaceSessionExportJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.scientific.experimentId}_p2_observations.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveObservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsChange.trim() && !obsNote.trim()) return;
    dispatch({
      type: 'ADD_OBSERVATION',
      category: obsCategory,
      observedChange: obsChange || 'Visual / Model State Observation',
      userNote: obsNote,
    });
    setObsChange('');
    setObsNote('');
    onCloseQuickObserve();
  };

  const handleAddLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObj || !labelText.trim()) return;
    dispatch({
      type: 'ADD_CUSTOM_LABEL',
      targetObjectId: selectedObj.id,
      targetAtomId: selectedAtom?.id,
      text: labelText.trim(),
    });
    setLabelText('');
    onCloseQuickLabel();
  };

  const parameterList = Object.values(state.scientific.parameters);

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
      {/* Model Adapter Status & Active Equation */}
      <section className="space-y-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Scientific Model Contract
          </span>
          <span
            className={`font-mono text-[11px] ${
              state.scientific.validationStatus === 'PASSED' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {state.scientific.validationStatus}
          </span>
        </div>
        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 font-mono text-[11px] text-cyan-200">
          {state.scientific.activeEquationText}
        </div>
        <div className="text-[11px] text-slate-400">
          {state.scientific.bondChangesProvenanceNote}
        </div>

        {/* Analytical / Calculated Readouts */}
        {state.scientific.calculatedVariables.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {state.scientific.calculatedVariables.map((cv) => (
              <div
                key={cv.key}
                className="flex items-baseline justify-between gap-2 rounded border border-cyan-500/20 bg-[#050C1B] px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-200">
                    <span className="font-mono text-cyan-300">{cv.symbol}</span> · {cv.name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {cv.isCalculated ? 'Calculated SI Output' : 'Conceptual Parameter'} — {cv.assumptions}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-cyan-100">
                  {cv.value}{' '}
                  <span className="text-[10px] font-normal text-slate-400">{cv.unit}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Editable Experiment Parameters (e.g., Coulomb q1, q2, eps_r) */}
      {parameterList.length > 0 && (
        <section className="space-y-2.5 border-b border-cyan-500/15 pb-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Experiment Parameters
          </div>
          {parameterList.map((p) => (
            <div key={p.key} className="space-y-1 rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-cyan-200">
                  {p.symbol} · {p.label}
                </span>
                <span className="tabular-nums text-slate-100">
                  {p.value} {p.unit}
                </span>
              </div>
              <input
                type="range"
                aria-label={p.label}
                min={p.min}
                max={p.max}
                step={p.step}
                value={p.value}
                onChange={(e) =>
                  dispatch({ type: 'SET_PARAMETER', key: p.key, value: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          ))}
        </section>
      )}

      {/* Active Visual Measurement Readout */}
      {state.interaction.measuredReadout && (
        <section className="space-y-1 rounded-lg border border-amber-400/40 bg-[#141005] p-2.5">
          <div className="flex items-center justify-between font-mono text-[11px] text-amber-300">
            <span>Visual Measurement ({state.interaction.measuredReadout.kind})</span>
            <span className="tabular-nums font-semibold">
              {state.interaction.measuredReadout.value} {state.interaction.measuredReadout.unit}
            </span>
          </div>
          <p className="text-[11px] text-slate-300">{state.interaction.measuredReadout.scaleNote}</p>
        </section>
      )}

      {/* Selected Entity Scientific vs Visual Breakdown */}
      <section className="space-y-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Selected Entity Inspector
          </span>
          {selectedObj && selectedObj.editableTransform !== 'none' && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_OBJECT_TRANSFORM', objectId: selectedObj.id })}
              className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300 hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Transform</span>
            </button>
          )}
        </div>

        {!selectedObj ? (
          <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-slate-400">
            Click any molecule, atom, bond, ion, or physical body in the 2.5D stage to inspect its properties.
          </div>
        ) : (
          <div className="space-y-2.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-cyan-50">{selectedObj.name}</div>
                <div className="font-mono text-[10px] text-slate-400">
                  Kind: {selectedObj.kind} · {selectedObj.sourceProvenance}
                </div>
              </div>
              {selectedObj.protectedScientific && (
                <span
                  title="Protected scientific identity cannot be deleted"
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300"
                >
                  <Lock className="h-3 w-3" />
                  <span>Protected</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 border-t border-cyan-500/10 pt-2 font-mono text-[10px] tabular-nums text-slate-300">
              <div>x: {selectedObj.position[0].toFixed(2)}</div>
              <div>y: {selectedObj.position[1].toFixed(2)}</div>
              <div>z: {selectedObj.position[2].toFixed(2)}</div>
            </div>

            {selectedMol && (
              <div className="space-y-1.5 border-t border-cyan-500/10 pt-2">
                <div className="flex justify-between font-mono text-[11px] text-slate-200">
                  <span>Formula: {selectedMol.formula}</span>
                  <span>Net Charge: {selectedMol.molecularCharge >= 0 ? `+${selectedMol.molecularCharge}` : selectedMol.molecularCharge}</span>
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Atoms: {selectedMol.atoms.length} · Covalent Bonds: {selectedMol.bonds.length}
                </div>

                {/* Clickable Topology List for Atoms & Bonds */}
                <div className="flex flex-wrap gap-1 pt-1">
                  {selectedMol.atoms.slice(0, 14).map((a) => {
                    const active = selectedAtom?.id === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => dispatch({ type: 'SELECT_ATOM', objectId: selectedMol.id, atomId: a.id })}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-cyan-500/20 bg-[#0A1224] text-slate-300 hover:border-cyan-400/50'
                        }`}
                      >
                        {a.label}
                      </button>
                    );
                  })}
                </div>

                {selectedAtom && (
                  <div className="rounded border border-cyan-400/35 bg-[#071428] p-2 text-[11px]">
                    <div className="font-mono text-cyan-200">
                      Atom: {selectedAtom.label} ({getElementBySymbol(selectedAtom.element).nameEn}, Z={selectedAtom.atomicNumber})
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-300 tabular-nums">
                      Formal Charge: {selectedAtom.formalCharge} · Donor/Acceptor: {selectedAtom.donorAcceptorRole ?? 'none'}
                      {selectedAtom.partialCharge !== null && selectedAtom.partialCharge !== undefined
                        ? ` · Partial δ: ${selectedAtom.partialCharge.toFixed(3)} e (qualitative)`
                        : ''}
                    </div>
                  </div>
                )}

                {selectedBond && (
                  <div className="rounded border border-cyan-400/35 bg-[#071428] p-2 text-[11px]">
                    <div className="font-mono text-cyan-200">
                      Bond ID: {selectedBond.id} · Order: {selectedBond.order}
                      {selectedBond.aromatic ? ' (Aromatic)' : ''}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      Atoms: {selectedBond.atomA + 1} ↔ {selectedBond.atomB + 1} · Model-supplied change: {selectedBond.modelProvidedChange ? 'Yes' : 'Static'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedIon && (
              <div className="space-y-1 border-t border-cyan-500/10 pt-2 font-mono text-[11px] text-slate-300">
                <div>Ion: {selectedIon.formula} · Z = {selectedIon.atomicNumber}</div>
                <div>Formal Charge: {selectedIon.charge >= 0 ? `+${selectedIon.charge}` : selectedIon.charge} e</div>
                <div>Hydration Marker: {selectedIon.showHydrationShell ? 'Active (Conceptual Shell)' : 'Unmarked'}</div>
              </div>
            )}

            {selectedPhys && (
              <div className="space-y-1 border-t border-cyan-500/10 pt-2 text-[11px] text-slate-300">
                <div className="font-mono">Phase/Medium: {selectedPhys.phaseOrMedium}</div>
                {selectedPhys.chargeCoulombs !== undefined && (
                  <div className="font-mono text-cyan-200 tabular-nums">
                    Charge: {(selectedPhys.chargeCoulombs * 1e6).toFixed(2)} μC ({selectedPhys.chargeCoulombs.toExponential(2)} C)
                  </div>
                )}
                {selectedPhys.note && <p className="text-slate-400">{selectedPhys.note}</p>}
              </div>
            )}

            {/* Quick Custom Annotation Input */}
            <form onSubmit={handleAddLabel} className="space-y-1.5 border-t border-cyan-500/15 pt-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-400">
                <span>{quickLabelOpen ? 'Attach Scientific Label Now' : 'Custom Visual Label'}</span>
                {quickLabelOpen && (
                  <button type="button" onClick={onCloseQuickLabel} className="text-slate-400 hover:text-slate-200">
                    Close
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={labelText}
                  onChange={(e) => setLabelText(e.target.value)}
                  placeholder={selectedAtom ? `Annotate ${selectedAtom.label}…` : `Annotate ${selectedObj.name}…`}
                  className="h-8 min-w-0 flex-1 rounded border border-cyan-500/25 bg-[#0A1224] px-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {state.visual.customLabels.length > 0 && (
                <div className="space-y-1 pt-1">
                  {state.visual.customLabels.map((cl) => (
                    <div key={cl.id} className="flex items-center justify-between gap-2 rounded bg-[#0A1224] px-2 py-1 text-[11px] text-amber-200">
                      <span className="truncate">{cl.text}</span>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: 'REMOVE_CUSTOM_LABEL', labelId: cl.id })}
                        className="text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </section>

      {/* Scientific Observation Recorder & LocalStorage Log */}
      <section className="space-y-2.5 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            <NotebookPen className="h-3.5 w-3.5" />
            <span>Observation Log ({state.observations.length})</span>
          </span>
          <button
            type="button"
            onClick={handleExportSessionJson}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-[10px] text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>Export JSON</span>
          </button>
        </div>

        <form
          onSubmit={handleSaveObservation}
          className={`space-y-2 rounded-lg border p-2.5 ${
            quickObserveOpen ? 'border-cyan-400 bg-[#07182E]' : 'border-cyan-500/20 bg-[#040814]'
          }`}
        >
          <select
            aria-label="Observation classification"
            value={obsCategory}
            onChange={(e) => setObsCategory(e.target.value as LabObservationEntry['category'])}
            className="h-8 w-full rounded border border-cyan-500/25 bg-[#0A1224] px-2 text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="USER_NOTE">User Note / Qualitative Annotation</option>
            <option value="CONCEPTUAL_VISUAL_EVENT">Conceptual Visual Event</option>
            <option value="CALCULATED_OBSERVATION">Calculated Variable Observation</option>
          </select>
          <input
            type="text"
            value={obsChange}
            onChange={(e) => setObsChange(e.target.value)}
            placeholder="Observed change (e.g., AgCl precipitate formed, F increased)…"
            className="h-8 w-full rounded border border-cyan-500/25 bg-[#0A1224] px-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <textarea
            rows={2}
            value={obsNote}
            onChange={(e) => setObsNote(e.target.value)}
            placeholder="Scientific note (distinguished from validated conclusions)…"
            className="w-full rounded border border-cyan-500/25 bg-[#0A1224] p-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg border border-cyan-400/50 bg-cyan-500/20 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30"
          >
            Save Observation
          </button>
        </form>

        <div className="space-y-1.5">
          {state.observations.map((obs) => (
            <div key={obs.id} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2 text-[11px]">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-cyan-300">
                <span>
                  {obs.stageLabel} · {obs.modelTimeLabel} · {obs.category}
                </span>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'DELETE_OBSERVATION', observationId: obs.id })}
                  className="text-slate-500 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-1 font-medium text-slate-100">{obs.observedChange}</div>
              {obs.userNote && <p className="mt-0.5 text-slate-300">{obs.userNote}</p>}
              <div className="mt-1 font-mono text-[10px] text-slate-500">
                Entity: {obs.selectedEntityLabel} · Var: {obs.relatedVariable}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Model Limitations */}
      <section className="space-y-1.5">
        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Model Limitations</span>
        </div>
        <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-400">
          {state.scientific.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
