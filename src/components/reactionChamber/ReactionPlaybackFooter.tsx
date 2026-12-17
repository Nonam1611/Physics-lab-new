import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import type {
  CompiledReactionSimulation,
  EquationViewMode,
  EvaluatedSimulationFrame,
} from '../../chemistry/reactionChamber/simulation/types';

interface ReactionPlaybackFooterProps {
  simulation: CompiledReactionSimulation;
  frame: EvaluatedSimulationFrame;
  progress: number;
  isPlaying: boolean;
  isPaused: boolean;
  playbackSpeed: number;
  equationMode: EquationViewMode;
  onPlayOrResume: () => void;
  onPause: () => void;
  onStop: () => void;
  onReset: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onSeekProgress: (progress: number) => void;
  onSelectStage: (stageIndex: number) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeEquationMode: (mode: EquationViewMode) => void;
}

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

export function ReactionPlaybackFooter({
  simulation,
  frame,
  progress,
  isPlaying,
  isPaused,
  playbackSpeed,
  equationMode,
  onPlayOrResume,
  onPause,
  onStop,
  onReset,
  onPrevStep,
  onNextStep,
  onSeekProgress,
  onSelectStage,
  onChangeSpeed,
  onChangeEquationMode,
}: ReactionPlaybackFooterProps) {
  const eq = simulation.primary_equation;
  const activeStageIdx = simulation.stages.findIndex(
    (s) => s.stage_code === frame.stage.stage_code
  );

  const equationText = (() => {
    if (!eq) return 'No Part 01 equation attached.';
    if (equationMode === 'complete_ionic') {
      return eq.complete_ionic_equation ?? `${eq.molecular_equation ?? ''} (non-ionic medium)`;
    }
    if (equationMode === 'net_ionic') {
      return eq.net_ionic_equation ?? `${eq.molecular_equation ?? ''} (molecular form only)`;
    }
    return eq.molecular_equation ?? '—';
  })();

  const highlightedTerms = new Set(frame.stage.highlighted_equation_terms);

  return (
    <footer className="border-t border-cyan-500/20 bg-[#0A1224] px-4 py-3 text-xs">
      <div className="flex flex-col gap-3">
        {/* Top Row: Stage Description + Synchronized Read-Only P1 Equation */}
        <div className="grid gap-3 lg:grid-cols-12 lg:items-center">
          {/* Active Step Narrative */}
          <div className="lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="font-semibold text-cyan-300">
                {frame.stage.stage_code}: {frame.stage.title}
              </span>
              <span className="text-slate-500">·</span>
              <span
                className={
                  frame.stage.representation_status === 'REFERENCE'
                    ? 'text-emerald-300'
                    : frame.stage.representation_status === 'COMPUTED'
                      ? 'text-sky-300'
                      : 'text-amber-300'
                }
              >
                {frame.stage.representation_status}
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400">{frame.stage.subtitle}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">{frame.stage.description}</p>
          </div>

          {/* Synchronized Read-Only P1 Equation Bar */}
          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] px-3 py-2 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-1.5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                <Lock className="h-3 w-3 text-cyan-400" />
                <span>
                  {simulation.reaction_id.startsWith('custom_')
                    ? 'Auto-Balanced Equation (Interactive)'
                    : 'P1 Verified Equation (Read-Only)'}
                </span>
              </div>

              <div className="flex items-center gap-1 font-mono text-[10px]">
                {(['molecular', 'complete_ionic', 'net_ionic'] as EquationViewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeEquationMode(m)}
                    className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                      equationMode === m
                        ? 'bg-cyan-400/20 text-cyan-200'
                        : 'text-slate-400 hover:text-cyan-200'
                    }`}
                  >
                    {m === 'molecular'
                      ? 'Molecular'
                      : m === 'complete_ionic'
                        ? 'Complete Ionic'
                        : 'Net Ionic'}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-xs font-medium text-cyan-100">{equationText}</div>
              {eq && (
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  {eq.structured_participants.reactants.map((r, i) => (
                    <span
                      key={`eq_r_${r.species_id}_${i}`}
                      className={
                        highlightedTerms.has(r.formula)
                          ? 'text-yellow-300 underline decoration-yellow-400/60 underline-offset-2'
                          : 'text-slate-400'
                      }
                    >
                      {r.coefficient > 1 ? r.coefficient : ''}
                      {r.formula}({r.phase})
                    </span>
                  ))}
                  <span className="text-cyan-400">{eq.reversible_notation ? '⇌' : '→'}</span>
                  {eq.structured_participants.products.map((p, i) => (
                    <span
                      key={`eq_p_${p.species_id}_${i}`}
                      className={
                        highlightedTerms.has(p.formula)
                          ? 'text-emerald-300 underline decoration-emerald-400/60 underline-offset-2'
                          : 'text-slate-400'
                      }
                    >
                      {p.coefficient > 1 ? p.coefficient : ''}
                      {p.formula}({p.phase})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Row: Playback Controls + Interactive Timeline & Stage Markers */}
        <div className="flex flex-col gap-2.5 border-t border-cyan-500/15 pt-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Transport Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {isPlaying ? (
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlayOrResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{isPaused ? 'Resume' : 'Play'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 hover:border-cyan-400/60 whitespace-nowrap"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 hover:border-cyan-400/60 whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>

            <div className="mx-1 h-4 w-px bg-cyan-500/20" />

            <button
              type="button"
              onClick={onPrevStep}
              disabled={activeStageIdx <= 0}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev Step</span>
            </button>

            <button
              type="button"
              onClick={onNextStep}
              disabled={activeStageIdx >= simulation.stages.length - 1}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              <span>Next Step</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <label className="ml-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
              <span>Speed</span>
              <select
                value={playbackSpeed}
                onChange={(e) => onChangeSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="h-7 rounded border border-cyan-500/25 bg-[#040814] px-1.5 font-mono text-[11px] text-cyan-200 focus:border-cyan-400 focus:outline-none"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Interactive Timeline Scrubber & Stage Step Buttons */}
          <div className="flex flex-1 flex-col gap-1.5 lg:max-w-2xl">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={progress}
                aria-label="Reaction timeline scrubber"
                onChange={(e) => onSeekProgress(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
              <span className="w-12 text-right font-mono text-[11px] text-cyan-300 tabular-nums">
                {Math.round(progress * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {simulation.stages.map((st, idx) => {
                const active = st.stage_code === frame.stage.stage_code;
                return (
                  <button
                    key={st.stage_code}
                    type="button"
                    onClick={() => onSelectStage(idx)}
                    title={st.title}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-cyan-400/20 font-semibold text-cyan-200'
                        : 'text-slate-400 hover:bg-white/5 hover:text-cyan-200'
                    }`}
                  >
                    {st.stage_code.replace('STATE ', 'S')} · {st.title.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
