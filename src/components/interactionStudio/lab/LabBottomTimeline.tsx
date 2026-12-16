import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Focus,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Unlock,
} from 'lucide-react';
import type { LabWorkspaceAction } from '../../../chemistry/interactionStudio/p2/stateManager';
import type { LabWorkspaceState } from '../../../chemistry/interactionStudio/p2/types';

interface LabBottomTimelineProps {
  state: LabWorkspaceState;
  dispatch: React.Dispatch<LabWorkspaceAction>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onCameraPreset: (preset: 'tilt25d' | 'top' | 'front' | 'side') => void;
  onFitView: () => void;
  onResetCamera: () => void;
  onToggleProjection: () => void;
  onExportPng: () => void;
}

export function LabBottomTimeline({
  state,
  dispatch,
  isFullscreen,
  onToggleFullscreen,
  onCameraPreset,
  onFitView,
  onResetCamera,
  onToggleProjection,
  onExportPng,
}: LabBottomTimelineProps) {
  const activeStage = state.timeline.stages[state.timeline.currentStageIndex] ?? state.timeline.stages[0];
  const isPlaying = state.timeline.playbackStatus === 'playing';

  return (
    <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Playback Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => dispatch({ type: 'PREV_STAGE' })}
            title="Previous Stage"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>

          {isPlaying ? (
            <button
              type="button"
              onClick={() => dispatch({ type: 'PAUSE_TIMELINE' })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/20 px-3 font-medium text-amber-100 hover:bg-amber-500/30 whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => dispatch({ type: 'PLAY_TIMELINE' })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-3 font-medium text-cyan-100 hover:bg-cyan-500/30 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{state.timeline.playbackStatus === 'paused' ? 'Resume' : 'Play'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => dispatch({ type: 'STOP_TIMELINE' })}
            title="Stop and rewind timeline"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <Square className="h-3 w-3" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'NEXT_STAGE' })}
            title="Next Stage"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_ALL' })}
            title="Restore initial experiment state"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <div className="ml-1 flex items-center gap-0.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-0.5 font-mono text-[11px]">
            {([0.5, 1, 2] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => dispatch({ type: 'SET_PLAYBACK_SPEED', speed: spd })}
                className={`rounded px-2 py-1 ${
                  state.timeline.playbackSpeed === spd
                    ? 'bg-cyan-500/25 text-cyan-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        {/* Camera Controls (Strictly Visual State) */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          {(['tilt25d', 'top', 'front', 'side'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onCameraPreset(p)}
              className={`h-8 rounded-lg border px-2.5 whitespace-nowrap ${
                state.visual.camera.activePreset === p
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
              }`}
            >
              {p === 'tilt25d' ? '2.5D Tilt' : p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              dispatch({
                type: 'UPDATE_CAMERA',
                camera: { orbitLocked: !state.visual.camera.orbitLocked },
              })
            }
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 whitespace-nowrap ${
              state.visual.camera.orbitLocked
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-cyan-500/20 bg-[#040814] text-slate-300'
            }`}
          >
            {state.visual.camera.orbitLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            <span>{state.visual.camera.orbitLocked ? 'Orbit Locked' : 'Free Orbit'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleProjection}
            className="h-8 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 text-slate-300 hover:border-cyan-400 whitespace-nowrap"
          >
            {state.visual.camera.projection === 'perspective' ? 'Persp' : 'Ortho'}
          </button>
          <button
            type="button"
            onClick={onFitView}
            title="Fit content to viewport"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 text-slate-300 hover:border-cyan-400 whitespace-nowrap"
          >
            <Focus className="h-3 w-3" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            onClick={onResetCamera}
            title="Reset 2.5D Camera"
            className="h-8 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 text-slate-300 hover:border-cyan-400 whitespace-nowrap"
          >
            Cam Reset
          </button>
          <button
            type="button"
            onClick={onExportPng}
            title="Capture 2.5D Viewport Snapshot (PNG)"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 text-slate-300 hover:border-cyan-400 whitespace-nowrap"
          >
            <Camera className="h-3 w-3" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Toggle Fullscreen Lab Viewport"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Timeline Scrubber & Stage Event Markers */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-12 font-mono text-[11px] tabular-nums text-cyan-300">
            {(state.timeline.progress * 100).toFixed(0)}%
          </span>
          <input
            type="range"
            aria-label="Experiment timeline progress"
            min={0}
            max={1}
            step={0.01}
            value={state.timeline.progress}
            onChange={(e) => dispatch({ type: 'SEEK_PROGRESS', progress: Number(e.target.value) })}
            className="flex-1 accent-cyan-400"
          />
        </div>

        <div className="grid gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {state.timeline.stages.map((st, idx) => {
            const active = idx === state.timeline.currentStageIndex;
            return (
              <button
                key={st.stageId}
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'SEEK_PROGRESS',
                    progress: (st.startProgress + st.endProgress) * 0.5,
                  })
                }
                className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                  active
                    ? 'border-cyan-400 bg-[#081A33] text-cyan-100'
                    : 'border-cyan-500/15 bg-[#040814] text-slate-400 hover:border-cyan-400/40 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span>
                    {st.order}. {st.label}
                  </span>
                  {st.eventMarkerLabel && (
                    <span className="text-amber-300">{st.eventMarkerLabel}</span>
                  )}
                </div>
                <div className="truncate text-[11px] font-medium">{st.title}</div>
              </button>
            );
          })}
        </div>

        {activeStage && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-cyan-500/15 pt-2 text-[11px]">
            <div className="text-slate-200">
              <span className="font-mono text-cyan-300">[{activeStage.label}]</span>{' '}
              {activeStage.scientificExplanation}
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {activeStage.isConceptualTransition ? 'Conceptual Interpolation' : 'Deterministic State'} ·{' '}
              {activeStage.evidenceSource} · {activeStage.validationStatus}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
