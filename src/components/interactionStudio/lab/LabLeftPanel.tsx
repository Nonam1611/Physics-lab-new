import { useMemo, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  Highlighter,
  Layers,
  Link2,
  MousePointerClick,
  Move,
  NotebookPen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Search,
  Tag,
  Trash2,
  Undo2,
} from 'lucide-react';
import { P2_DEMONSTRATORS } from '../../../chemistry/interactionStudio/p2/demonstrators';
import type { LabWorkspaceAction } from '../../../chemistry/interactionStudio/p2/stateManager';
import type {
  LabToolMode,
  LabWorkspaceState,
  MolecularVisualMode,
  P2DemonstratorId,
  VisualizationLayerKey,
} from '../../../chemistry/interactionStudio/p2/types';

export interface ExperimentPickerOption {
  id: string;
  title: string;
  domain: string;
}

interface LabLeftPanelProps {
  state: LabWorkspaceState;
  dispatch: React.Dispatch<LabWorkspaceAction>;
  p1Experiments: ExperimentPickerOption[];
  onSelectDemonstrator: (demoId: P2DemonstratorId) => void;
  onSelectP1Experiment: (experimentId: string) => void;
  onFocusObject: (objectId: string) => void;
  onQuickLabelSelected: () => void;
  onQuickObserveSelected: () => void;
}

const TOOL_ITEMS: Array<{ id: LabToolMode; label: string; hint: string; Icon: typeof MousePointerClick }> = [
  { id: 'select', label: 'Select', hint: 'Select & inspect objects, atoms, or bonds', Icon: MousePointerClick },
  { id: 'move', label: 'Move', hint: 'Drag movable particles or groups on bench plane', Icon: Move },
  { id: 'rotate', label: 'Rotate', hint: 'Drag to rotate supported molecules', Icon: RotateCw },
  { id: 'zoom_pan', label: 'Zoom / Pan', hint: 'Navigate camera (orbit, zoom, pan)', Icon: Compass },
  { id: 'measure', label: 'Measure', hint: 'Click 2 points for distance or 3 for angle', Icon: Ruler },
  { id: 'label', label: 'Label', hint: 'Attach persisted scientific label to entity', Icon: Tag },
  { id: 'highlight', label: 'Highlight', hint: 'Highlight entity & dim unselected surroundings', Icon: Highlighter },
  { id: 'inspect_connection', label: 'Connections', hint: 'Inspect covalent bonds & interaction links', Icon: Link2 },
  { id: 'layer_control', label: 'Layers', hint: 'Configure 5 visualization layers & display modes', Icon: Layers },
  { id: 'observe', label: 'Observe', hint: 'Capture structured scientific observation', Icon: NotebookPen },
];

const LAYER_LABELS: Array<{ key: VisualizationLayerKey; label: string; desc: string }> = [
  { key: 'L1_MACROSCOPIC', label: 'L1 · Macroscopic View', desc: 'Vessel, solution tint, precipitate, bubbles' },
  { key: 'L2_MOLECULAR', label: 'L2 · Molecular View', desc: 'Atoms, covalent bonds, ions, physical objects' },
  { key: 'L3_ELECTRONIC', label: 'L3 · Electronic View', desc: 'Formal/partial charge polarity & dipole vectors' },
  { key: 'L4_FIELD', label: 'L4 · Energy & Field View', desc: 'Analytical force vectors & electrostatic fields' },
  { key: 'L5_ANNOTATIONS', label: 'L5 · Annotation & Observation', desc: 'Element labels, measurements & custom tags' },
];

const DISPLAY_MODES: Array<{ id: MolecularVisualMode; label: string }> = [
  { id: 'ball-and-stick', label: 'Ball & Stick' },
  { id: 'stick', label: 'Stick' },
  { id: 'wireframe', label: 'Wireframe' },
  { id: 'space-filling', label: 'Space-Filling' },
  { id: 'element-labels', label: 'Element Labels' },
  { id: 'charge-visualization', label: 'Charge View' },
];

export function LabLeftPanel({
  state,
  dispatch,
  p1Experiments,
  onSelectDemonstrator,
  onSelectP1Experiment,
  onFocusObject,
  onQuickLabelSelected,
  onQuickObserveSelected,
}: LabLeftPanelProps) {
  const [entityQuery, setEntityQuery] = useState('');
  const [layerDrawerExpanded, setLayerDrawerExpanded] = useState(true);

  const filteredObjects = useMemo(() => {
    const q = entityQuery.trim().toLowerCase();
    return state.scientific.objectOrder
      .map((id) => state.scientific.objects[id])
      .filter((obj): obj is NonNullable<typeof obj> => Boolean(obj))
      .filter((obj) => {
        if (!q) return true;
        return (
          obj.name.toLowerCase().includes(q) ||
          obj.kind.toLowerCase().includes(q) ||
          obj.id.toLowerCase().includes(q) ||
          ('formula' in obj && obj.formula.toLowerCase().includes(q))
        );
      });
  }, [state.scientific.objectOrder, state.scientific.objects, entityQuery]);

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
      {/* Experiment & Demonstrator Switcher */}
      <section className="space-y-2 border-b border-cyan-500/15 pb-3">
        <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
          Experiment Source
        </div>
        <select
          aria-label="Select P2 demonstrator or P1 experiment"
          value={
            state.sourceKind === 'demonstrator' ? `demo:${state.sourceId}` : `p1:${state.sourceId}`
          }
          onChange={(e) => {
            const val = e.target.value;
            if (val.startsWith('demo:')) {
              onSelectDemonstrator(val.slice(5) as P2DemonstratorId);
            } else if (val.startsWith('p1:')) {
              onSelectP1Experiment(val.slice(3));
            }
          }}
          className="h-9 w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-xs text-cyan-50 focus:border-cyan-400 focus:outline-none"
        >
          <optgroup label="P2 Demonstrator Scenarios (A–E)">
            {P2_DEMONSTRATORS.map((d) => (
              <option key={d.id} value={`demo:${d.id}`}>
                {d.code} · {d.title}
              </option>
            ))}
          </optgroup>
          <optgroup label="P1 Interaction Library Records">
            {p1Experiments.map((p) => (
              <option key={p.id} value={`p1:${p.id}`}>
                {p.id} · {p.title}
              </option>
            ))}
          </optgroup>
        </select>

        <div className="text-[11px] leading-relaxed text-slate-400">
          Adapter: <span className="font-mono text-cyan-300">{state.scientific.adapterKind}</span>
          {' · '}
          Accuracy: <span className="font-mono text-slate-200">{state.scientific.accuracyLevel}</span>
        </div>
      </section>

      {/* 10 Interactive Tools + Undo/Redo */}
      <section className="space-y-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Interaction Toolbar (10 Tools)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Undo (Ctrl+Z)"
              disabled={state.undoStack.length === 0}
              onClick={() => dispatch({ type: 'UNDO' })}
              className="inline-flex h-7 items-center gap-1 rounded border border-cyan-500/25 bg-[#040814] px-2 font-mono text-[11px] text-slate-200 hover:border-cyan-400 disabled:opacity-40 whitespace-nowrap"
            >
              <Undo2 className="h-3 w-3" />
              <span>{state.undoStack.length}</span>
            </button>
            <button
              type="button"
              title="Redo (Ctrl+Shift+Z)"
              disabled={state.redoStack.length === 0}
              onClick={() => dispatch({ type: 'REDO' })}
              className="inline-flex h-7 items-center gap-1 rounded border border-cyan-500/25 bg-[#040814] px-2 font-mono text-[11px] text-slate-200 hover:border-cyan-400 disabled:opacity-40 whitespace-nowrap"
            >
              <Redo2 className="h-3 w-3" />
              <span>{state.redoStack.length}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {TOOL_ITEMS.map(({ id, label, hint, Icon }) => {
            const active = state.interaction.activeTool === id;
            return (
              <button
                key={id}
                type="button"
                title={hint}
                onClick={() => {
                  dispatch({ type: 'SET_TOOL', tool: id });
                  if (id === 'layer_control') setLayerDrawerExpanded(true);
                  if (id === 'label' && state.interaction.selectedObjectId) onQuickLabelSelected();
                  if (id === 'observe') onQuickObserveSelected();
                }}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {state.interaction.activeTool === 'measure' && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-[#141005] px-2.5 py-1.5 font-mono text-[11px] text-amber-200">
            <span>
              Points: {state.interaction.measureSelections.length}/3
            </span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'CLEAR_MEASUREMENTS' })}
              className="text-amber-300 underline hover:text-amber-100"
            >
              Clear
            </button>
          </div>
        )}
      </section>

      {/* Visualization Layers & Molecular Display Mode */}
      <section className="space-y-2.5 border-b border-cyan-500/15 pb-3">
        <button
          type="button"
          onClick={() => setLayerDrawerExpanded((v) => !v)}
          className="flex w-full items-center justify-between font-mono text-[11px] uppercase tracking-wider text-cyan-400"
        >
          <span>Visualization Layers (5)</span>
          <span className="text-slate-400">{layerDrawerExpanded ? '▾' : '▸'}</span>
        </button>

        {layerDrawerExpanded && (
          <div className="space-y-2">
            <div className="space-y-1">
              {LAYER_LABELS.map((item) => {
                const enabled = state.visual.layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => dispatch({ type: 'TOGGLE_LAYER', layer: item.key })}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      enabled
                        ? 'border-cyan-500/40 bg-[#071529] text-cyan-50'
                        : 'border-cyan-500/10 bg-[#040814] text-slate-500'
                    }`}
                  >
                    <div>
                      <div className="text-[11px] font-medium">{item.label}</div>
                      <div className="text-[10px] text-slate-400">{item.desc}</div>
                    </div>
                    <span className="mt-0.5 font-mono text-[10px]">
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1 pt-1">
              <div className="font-mono text-[10px] uppercase text-slate-400">
                Molecular Display Mode
              </div>
              <div className="grid grid-cols-2 gap-1">
                {DISPLAY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => dispatch({ type: 'SET_DISPLAY_MODE', mode: m.id })}
                    className={`rounded border px-2 py-1 text-[11px] transition-colors whitespace-nowrap truncate ${
                      state.visual.molecularDisplayMode === m.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-400/40'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_HYDROGENS' })}
                  className={`flex-1 rounded border px-2 py-1 font-mono ${
                    state.visual.showHydrogens
                      ? 'border-cyan-500/40 bg-[#071529] text-cyan-200'
                      : 'border-slate-700 bg-[#040814] text-slate-400'
                  }`}
                >
                  H Atoms: {state.visual.showHydrogens ? 'Shown' : 'Hidden'}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_REDUCED_COMPLEXITY' })}
                  className={`flex-1 rounded border px-2 py-1 font-mono ${
                    state.visual.reducedComplexity
                      ? 'border-amber-400/50 bg-[#181205] text-amber-200'
                      : 'border-cyan-500/20 bg-[#040814] text-slate-300'
                  }`}
                >
                  Eco GPU: {state.visual.reducedComplexity ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Scene Object Library & Entity Search */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Scene Objects ({filteredObjects.length})
          </span>
          <button
            type="button"
            onClick={() =>
              dispatch({
                type: 'ADD_TEMPORARY_MARKER',
                name: `Probe #${state.scientific.objectOrder.filter((i) => i.startsWith('tmp_')).length + 1}`,
                position: [0, 0.55, 1.8],
              })
            }
            className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 text-[10px] font-medium text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <Plus className="h-3 w-3" />
            <span>Marker</span>
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            aria-label="Search scene objects"
            value={entityQuery}
            onChange={(e) => setEntityQuery(e.target.value)}
            placeholder="Filter molecules, ions, bodies…"
            className="h-8 w-full rounded-lg border border-cyan-500/25 bg-[#040814] pl-8 pr-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          {filteredObjects.map((obj) => {
            const selected = state.interaction.selectedObjectId === obj.id;
            const hidden = state.visual.hiddenObjectIds.includes(obj.id);
            const highlighted = state.visual.highlightedObjectIds.includes(obj.id);
            return (
              <div
                key={obj.id}
                className={`rounded-lg border p-2 transition-colors ${
                  selected
                    ? 'border-cyan-400 bg-[#091830]'
                    : 'border-cyan-500/15 bg-[#040814]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SELECT_OBJECT', objectId: obj.id })}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-medium text-slate-100">{obj.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {obj.kind} · {obj.protectedScientific ? 'Protected' : 'Editable'}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      title="Focus camera"
                      onClick={() => {
                        dispatch({ type: 'SELECT_OBJECT', objectId: obj.id });
                        onFocusObject(obj.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-200"
                    >
                      <Focus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={hidden ? 'Show object' : 'Hide object'}
                      onClick={() => dispatch({ type: 'TOGGLE_OBJECT_VISIBILITY', objectId: obj.id })}
                      className={`rounded p-1 hover:bg-cyan-500/15 ${hidden ? 'text-amber-300' : 'text-slate-400 hover:text-cyan-200'}`}
                    >
                      {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      title="Highlight object"
                      onClick={() => dispatch({ type: 'TOGGLE_HIGHLIGHT', objectId: obj.id })}
                      className={`rounded p-1 hover:bg-cyan-500/15 ${highlighted ? 'text-amber-300' : 'text-slate-400 hover:text-cyan-200'}`}
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                    </button>
                    {obj.editableTransform !== 'none' && (
                      <button
                        type="button"
                        title="Reset transform"
                        onClick={() => dispatch({ type: 'RESET_OBJECT_TRANSFORM', objectId: obj.id })}
                        className="rounded p-1 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title={obj.temporaryVisual ? 'Delete temporary visual marker' : 'Protected scientific entity'}
                      onClick={() => dispatch({ type: 'DELETE_OBJECT', objectId: obj.id })}
                      className={`rounded p-1 ${
                        obj.temporaryVisual
                          ? 'text-rose-300 hover:bg-rose-500/15'
                          : 'text-slate-600 hover:text-rose-300'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
