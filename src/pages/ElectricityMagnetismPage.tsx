import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ShieldCheck, StepForward } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { EMAnalyzerPanel, EMLiveTelemetry } from '../em/components/EMAnalyzerPanel';
import { EMParameterPanel } from '../em/components/EMParameterPanel';
import { PhysicsRenderer2D } from '../em/renderer/PhysicsRenderer2D';
import {
  EM_LABS,
  EM_LAB_BY_ID,
  cloneCircuitInput,
  computeCircuitLab,
  computeInductionLab,
  computeMagneticFieldLab,
  getDefaultCircuitInput,
  getDefaultInductionInput,
  getDefaultMagneticInput,
} from '../em/registry';
import type { CircuitInput, EMLabId, InductionInput, MagneticFieldInput } from '../em/types';

interface ElectricityMagnetismPageProps {
  initialLabId?: string;
  onNavigate: (path: string) => void;
}

function resolveEMLabId(raw?: string): EMLabId {
  if (raw && raw in EM_LAB_BY_ID) return raw as EMLabId;
  return 'circuit';
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 2];

export function ElectricityMagnetismPage({
  initialLabId,
  onNavigate,
}: ElectricityMagnetismPageProps) {
  const { lang, t } = useI18n();
  const labId = resolveEMLabId(initialLabId);
  const meta = EM_LAB_BY_ID[labId];

  const [circuitInput, setCircuitInput] = useState<CircuitInput>(getDefaultCircuitInput);
  const [magneticInput, setMagneticInput] = useState<MagneticFieldInput>(getDefaultMagneticInput);
  const [inductionInput, setInductionInput] = useState<InductionInput>(getDefaultInductionInput);

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [frameIdx, setFrameIdx] = useState(0);
  const [showVectors, setShowVectors] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  const output = useMemo(() => {
    if (labId === 'circuit') return computeCircuitLab(circuitInput);
    if (labId === 'magnetic') return computeMagneticFieldLab(magneticInput);
    return computeInductionLab(inductionInput);
  }, [labId, circuitInput, magneticInput, inductionInput]);

  const maxIdx = Math.max(0, output.frames.length - 1);

  useEffect(() => {
    setFrameIdx((prev) => Math.min(prev, maxIdx));
  }, [maxIdx]);

  // Fixed-timestep playback accumulator decoupled from frame rate
  const accTimeRef = useRef(0);
  useEffect(() => {
    const f = output.frames[Math.min(frameIdx, maxIdx)];
    if (f) accTimeRef.current = f.t;
  }, [frameIdx, maxIdx, output.frames]);

  useEffect(() => {
    if (!playing || output.frames.length < 2) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) return;
      const dtReal = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      accTimeRef.current += dtReal * speed;
      if (accTimeRef.current > output.duration) {
        accTimeRef.current = 0;
      }

      const frames = output.frames;
      const frac = output.duration > 0 ? accTimeRef.current / output.duration : 0;
      let idx = Math.max(0, Math.min(frames.length - 1, Math.floor(frac * (frames.length - 1))));
      while (idx < frames.length - 1 && frames[idx + 1].t <= accTimeRef.current) idx++;
      while (idx > 0 && frames[idx].t > accTimeRef.current) idx--;
      const nextIdx = idx;
      setFrameIdx((prev) => (prev === nextIdx ? prev : nextIdx));
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing, speed, output]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        accTimeRef.current = 0;
        setFrameIdx(0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setFrameIdx((idx) => (idx >= maxIdx ? 0 : idx + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setFrameIdx((idx) => (idx <= 0 ? maxIdx : idx - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [maxIdx]);

  const handleToggleCircuitSwitch = (target: 'main' | 'load1' | 'load2' | 'load3') => {
    setCircuitInput((prev) => {
      const copy = cloneCircuitInput(prev);
      if (target === 'main') {
        copy.mainSwitchClosed = !copy.mainSwitchClosed;
      } else {
        const idx = target === 'load1' ? 0 : target === 'load2' ? 1 : 2;
        copy.loads[idx].closed = !copy.loads[idx].closed;
      }
      return copy;
    });
  };

  const handleResetDefaults = () => {
    accTimeRef.current = 0;
    setFrameIdx(0);
    if (labId === 'circuit') setCircuitInput(getDefaultCircuitInput());
    else if (labId === 'magnetic') setMagneticInput(getDefaultMagneticInput());
    else setInductionInput(getDefaultInductionInput());
  };

  const currentFrame = output.frames[Math.min(frameIdx, maxIdx)] ?? output.frames[0];

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 pb-16 sm:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {t('em.eyebrow')}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-tight text-foreground">
            {lang === 'en' ? meta.titleEn : meta.titleVi}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            {lang === 'en' ? meta.subtitleEn : meta.subtitleVi}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/validation/em')}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4 text-lab-normal" />
          {t('em.openValidation')}
        </button>
      </div>

      {/* 3-Module Switcher */}
      <div className="mt-5 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/45 p-1.5">
        {EM_LABS.map((lab) => {
          const active = lab.id === labId;
          return (
            <button
              key={lab.id}
              type="button"
              onClick={() => {
                accTimeRef.current = 0;
                setFrameIdx(0);
                setPlaying(true);
                onNavigate(`/em/${lab.id}`);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="font-mono text-[11px] opacity-70">{lab.index}</span>
              <span>{lab.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Asymmetric Split Console */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 2.5D Viewport + Transport Controls + Telemetry */}
        <div className="space-y-4 lg:col-span-7">
          <PhysicsRenderer2D
            labId={labId}
            output={output}
            frameIdx={frameIdx}
            circuitInput={circuitInput}
            magneticInput={magneticInput}
            inductionInput={inductionInput}
            showVectors={showVectors}
            showGrid={showGrid}
            lang={lang}
            onToggleCircuitSwitch={handleToggleCircuitSwitch}
            onSelectCircuitProbe={(probeTarget) =>
              setCircuitInput((prev) => ({ ...prev, probeTarget }))
            }
            onMoveMagneticProbe={(probeX, probeY) =>
              setMagneticInput((prev) => ({ ...prev, probeX, probeY }))
            }
          />

          {/* Shared Transport & Layer Bar */}
          <div className="rounded-2xl border border-border bg-card px-4 py-3.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-xs font-medium text-background hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? (lang === 'en' ? 'Pause' : 'Tạm dừng') : lang === 'en' ? 'Play' : 'Chạy'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setFrameIdx((idx) => (idx >= maxIdx ? 0 : idx + 1));
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
                >
                  <StepForward className="h-3.5 w-3.5" />
                  {lang === 'en' ? 'Step' : 'Bước'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    accTimeRef.current = 0;
                    setFrameIdx(0);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-muted-foreground">
                  {lang === 'en' ? 'Speed' : 'Tốc độ'}
                </span>
                <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] tabular whitespace-nowrap shrink-0 ${
                        Math.abs(speed - sp) < 1e-6
                          ? 'bg-card font-semibold text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <span className="w-16 font-mono text-xs tabular text-foreground">
                {(currentFrame?.t ?? 0).toFixed(2)} {labId === 'magnetic' ? 'm' : 's'}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, maxIdx)}
                step={1}
                value={frameIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setFrameIdx(Number(e.target.value));
                }}
                aria-label="Timeline scrub"
                className="lab-range flex-1"
              />
              <span className="w-14 text-right font-mono text-xs tabular text-muted-foreground">
                {output.duration.toFixed(2)} {labId === 'magnetic' ? 'm' : 's'}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
              <button
                type="button"
                onClick={() => setShowVectors((v) => !v)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  showVectors
                    ? 'border-foreground/30 bg-foreground text-background'
                    : 'border-border bg-secondary/40 text-muted-foreground'
                }`}
              >
                {t('mechanics.layer.vectors')}
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  showGrid
                    ? 'border-foreground/30 bg-foreground text-background'
                    : 'border-border bg-secondary/40 text-muted-foreground'
                }`}
              >
                {t('mechanics.layer.grid')}
              </button>
            </div>
          </div>

          <EMLiveTelemetry output={output} frameIdx={frameIdx} />
        </div>

        {/* Right: Parameter Controls + Graphs / Analysis / Data Table */}
        <div className="space-y-4 lg:col-span-5">
          <EMParameterPanel
            labId={labId}
            circuitInput={circuitInput}
            onChangeCircuit={setCircuitInput}
            magneticInput={magneticInput}
            onChangeMagnetic={setMagneticInput}
            inductionInput={inductionInput}
            onChangeInduction={setInductionInput}
            onResetDefaults={handleResetDefaults}
          />

          <EMAnalyzerPanel
            output={output}
            frameIdx={frameIdx}
            onSelectFrame={(idx) => {
              setPlaying(false);
              setFrameIdx(idx);
            }}
          />
        </div>
      </div>
    </main>
  );
}
