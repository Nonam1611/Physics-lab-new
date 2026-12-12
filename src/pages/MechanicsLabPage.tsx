import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { MechanicsAnalyzer, MechanicsLiveReadout } from '../mechanics/components/MechanicsAnalyzer';
import { MechanicsCanvas25D } from '../mechanics/components/MechanicsCanvas25D';
import {
  MechanicsParamController,
  MechanicsTransportBar,
} from '../mechanics/components/MechanicsController';
import {
  MECHANICS_LABS,
  MECHANICS_LAB_BY_ID,
  getDefaultLabParams,
} from '../mechanics/registry';
import type { MechanicsLabId } from '../mechanics/types';

interface MechanicsLabPageProps {
  initialLabId?: string;
  onNavigate: (path: string) => void;
}

function resolveLabId(raw?: string): MechanicsLabId {
  if (raw && raw in MECHANICS_LAB_BY_ID) {
    return raw as MechanicsLabId;
  }
  return 'projectile';
}

export function MechanicsLabPage({ initialLabId, onNavigate }: MechanicsLabPageProps) {
  const { lang, t } = useI18n();
  const labId = resolveLabId(initialLabId);
  const def = MECHANICS_LAB_BY_ID[labId];

  const [paramsByLab, setParamsByLab] = useState<Record<MechanicsLabId, Record<string, number>>>(() => ({
    projectile: getDefaultLabParams(MECHANICS_LAB_BY_ID.projectile),
    collision: getDefaultLabParams(MECHANICS_LAB_BY_ID.collision),
    pendulum: getDefaultLabParams(MECHANICS_LAB_BY_ID.pendulum),
    energy: getDefaultLabParams(MECHANICS_LAB_BY_ID.energy),
    friction: getDefaultLabParams(MECHANICS_LAB_BY_ID.friction),
  }));

  const params = paramsByLab[labId];

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [frameIdx, setFrameIdx] = useState(0);
  const [showVectors, setShowVectors] = useState(true);
  const [showComponents, setShowComponents] = useState(false);
  const [showTrail, setShowTrail] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  const output = useMemo(() => def.compute(params), [def, params]);
  const maxIdx = Math.max(0, output.frames.length - 1);

  // Reset frame index cleanly when switching labs or recomputing shorter arrays
  useEffect(() => {
    setFrameIdx((prev) => Math.min(prev, maxIdx));
  }, [maxIdx]);

  // Smooth rAF playback accumulator driven by real simulation timestamps
  const simTimeRef = useRef(0);
  useEffect(() => {
    const f = output.frames[Math.min(frameIdx, maxIdx)];
    if (f) simTimeRef.current = f.t;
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
      simTimeRef.current += dtReal * speed;
      if (simTimeRef.current > output.duration) {
        simTimeRef.current = 0;
      }

      // Find nearest frame index for simTimeRef.current
      const frames = output.frames;
      const frac = output.duration > 0 ? simTimeRef.current / output.duration : 0;
      let approx = Math.max(0, Math.min(frames.length - 1, Math.floor(frac * (frames.length - 1))));
      while (approx < frames.length - 1 && frames[approx + 1].t <= simTimeRef.current) {
        approx++;
      }
      while (approx > 0 && frames[approx].t > simTimeRef.current) {
        approx--;
      }
      const nextIdx = approx;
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

  // Keyboard shortcuts: Space play/pause, R reset, ArrowLeft/Right step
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
        simTimeRef.current = 0;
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

  const handleSelectLab = (nextId: MechanicsLabId) => {
    simTimeRef.current = 0;
    setFrameIdx(0);
    setPlaying(true);
    onNavigate(`/mechanics/${nextId}`);
  };

  const handleChangeParam = (key: string, value: number) => {
    setParamsByLab((prev) => {
      const next = { ...prev[labId], [key]: value };
      // Physical invariant for Friction Lab: kinetic friction mu_k <= mu_s
      if (labId === 'friction') {
        if (key === 'muS' && next.muK > value) {
          next.muK = value;
        } else if (key === 'muK' && value > next.muS) {
          next.muK = next.muS;
        }
      }
      return { ...prev, [labId]: next };
    });
  };

  const handleApplyPreset = (presetParams: Record<string, number>) => {
    setParamsByLab((prev) => ({
      ...prev,
      [labId]: { ...getDefaultLabParams(def), ...presetParams },
    }));
    simTimeRef.current = 0;
    setFrameIdx(0);
    setPlaying(true);
  };

  const handleReset = () => {
    setParamsByLab((prev) => ({
      ...prev,
      [labId]: getDefaultLabParams(def),
    }));
    simTimeRef.current = 0;
    setFrameIdx(0);
    setPlaying(true);
  };

  const currentFrame = output.frames[Math.min(frameIdx, maxIdx)] ?? output.frames[0];

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 pb-16 sm:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {t('mechanics.eyebrow')}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-tight text-foreground">
            {lang === 'en' ? def.titleEn : def.titleVi}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            {t('mechanics.lead')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/validation/mechanics')}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4 text-lab-normal" />
          {t('mechanics.openValidation')}
        </button>
      </div>

      {/* 5-Lab Switcher */}
      <div className="mt-5 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/45 p-1.5">
        {MECHANICS_LABS.map((lab) => {
          const active = lab.id === labId;
          const shortTitle =
            lab.id === 'projectile'
              ? 'Projectile Motion'
              : lab.id === 'collision'
                ? 'Collision Lab'
                : lab.id === 'pendulum'
                  ? 'Pendulum Lab'
                  : lab.id === 'energy'
                    ? 'Energy Lab'
                    : 'Friction Lab';
          return (
            <button
              key={lab.id}
              type="button"
              onClick={() => handleSelectLab(lab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="font-mono text-[11px] opacity-70">{lab.index}</span>
              <span>{shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Asymmetric Scientific Lab Split */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 2.5D Stage + Transport + Instantaneous Telemetry */}
        <div className="space-y-4 lg:col-span-7">
          <MechanicsCanvas25D
            labId={labId}
            output={output}
            frameIdx={frameIdx}
            params={params}
            showVectors={showVectors}
            showComponents={showComponents}
            showTrail={showTrail}
            showGrid={showGrid}
            lang={lang}
          />

          <MechanicsTransportBar
            playing={playing}
            onTogglePlay={() => setPlaying((p) => !p)}
            onStep={() => {
              setPlaying(false);
              setFrameIdx((idx) => (idx >= maxIdx ? 0 : idx + 1));
            }}
            onResetAll={() => {
              simTimeRef.current = 0;
              setFrameIdx(0);
            }}
            speed={speed}
            onChangeSpeed={setSpeed}
            currentTime={currentFrame?.t ?? 0}
            duration={output.duration}
            frameIdx={frameIdx}
            maxFrameIdx={maxIdx}
            onScrub={(idx) => {
              setPlaying(false);
              setFrameIdx(idx);
            }}
            showVectors={showVectors}
            onToggleVectors={() => setShowVectors((v) => !v)}
            showComponents={showComponents}
            onToggleComponents={() => setShowComponents((v) => !v)}
            showTrail={showTrail}
            onToggleTrail={() => setShowTrail((v) => !v)}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((v) => !v)}
          />

          <MechanicsLiveReadout def={def} output={output} frameIdx={frameIdx} />
        </div>

        {/* Right: Parameter Controller + Synchronized Graphs / Equations / Table */}
        <div className="space-y-4 lg:col-span-5">
          <MechanicsParamController
            def={def}
            params={params}
            onChangeParam={handleChangeParam}
            onApplyPreset={handleApplyPreset}
            onResetAll={handleReset}
          />

          <MechanicsAnalyzer
            def={def}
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
