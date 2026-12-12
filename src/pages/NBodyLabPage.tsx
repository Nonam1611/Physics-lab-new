import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  StepForward,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { NBodyCanvas25D } from '../nbody/components/NBodyCanvas25D';
import {
  NBODY_BY_ID,
  NBODY_MODES,
  computeForcesAndInvariants,
  createNBodyState,
  deleteNBodyPreset,
  loadSavedNBodyPresets,
  makeBody,
  saveNBodyPreset,
  stepNBody,
} from '../nbody/engine/NBodyEngine';
import type {
  NBodyIntegrator,
  NBodyLabId,
  NBodyState,
  OrbitConicPreset,
  SavedNBodyPreset,
} from '../nbody/types';

interface NBodyLabPageProps {
  initialLabId?: string;
  onNavigate: (path: string) => void;
}

const BODY_PALETTE = ['#1D4ED8', '#DC2626', '#0E7E66', '#B45309', '#6D28D9'];

function resolveLabId(raw?: string): NBodyLabId {
  if (raw && raw in NBODY_BY_ID) return raw as NBodyLabId;
  return 'twobody';
}

export function NBodyLabPage({ initialLabId, onNavigate }: NBodyLabPageProps) {
  const { lang, t } = useI18n();
  const labId = resolveLabId(initialLabId);
  const mode = NBODY_BY_ID[labId];

  const [integrator, setIntegrator] = useState<NBodyIntegrator>('verlet');
  const [conic, setConic] = useState<OrbitConicPreset>('elliptical');
  const [massRatio, setMassRatio] = useState(4.0);
  const [separation, setSeparation] = useState(2.5);
  const [figure8, setFigure8] = useState(false);

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [viewRadius, setViewRadius] = useState(4.2);
  const [showTrails, setShowTrails] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showAccel, setShowAccel] = useState(labId === 'vectors');
  const [showCom, setShowCom] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [savedPresets, setSavedPresets] = useState<SavedNBodyPreset[]>(() =>
    loadSavedNBodyPresets()
  );
  const [tickVersion, setTickVersion] = useState(0);

  const simRef = useRef<NBodyState>(null as unknown as NBodyState);
  if (simRef.current === null) {
    simRef.current = createNBodyState(labId, integrator);
  }
  const drawCanvasRef = useRef<(() => void) | null>(null);
  const mountedLabRef = useRef<NBodyLabId>(labId);

  const resetWithOptions = (
    nextIntegrator = integrator,
    opts?: { conic?: OrbitConicPreset; massRatio?: number; separation?: number; figure8?: boolean }
  ) => {
    const next = createNBodyState(labId, nextIntegrator, {
      conic: opts?.conic ?? conic,
      massRatio: opts?.massRatio ?? massRatio,
      separation: opts?.separation ?? separation,
      figure8: opts?.figure8 ?? figure8,
    });
    simRef.current = next;
    setSelectedBodyId(next.bodies[0]?.id ?? null);
    setTickVersion((v) => v + 1);
  };

  useEffect(() => {
    if (mountedLabRef.current === labId) return;
    mountedLabRef.current = labId;
    setShowAccel(labId === 'vectors');
    resetWithOptions(integrator);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId]);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastUiSync = performance.now();

    const loop = (now: number) => {
      rafId = 0;
      if (document.hidden) return;
      const stepsPerFrame = Math.max(1, Math.round(2 * speed));
      for (let i = 0; i < stepsPerFrame; i++) {
        stepNBody(simRef.current, 4);
      }
      drawCanvasRef.current?.();
      if (now - lastUiSync >= 85) {
        lastUiSync = now;
        setTickVersion((v) => v + 1);
      }
      rafId = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) {
      rafId = requestAnimationFrame(loop);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing, speed]);

  const state = simRef.current;
  const inv = state.invariants;

  const updateBodyField = (
    id: string,
    field: 'mass' | 'x' | 'y' | 'vx' | 'vy',
    val: number
  ) => {
    if (!Number.isFinite(val)) return;
    const b = state.bodies.find((item) => item.id === id);
    if (!b) return;
    if (field === 'mass') b.mass = Math.max(0.05, Math.min(100, val));
    else b[field] = val;
    if (field === 'x' || field === 'y') {
      b.trail = [{ x: b.x, y: b.y }];
    }
    state.invariants = computeForcesAndInvariants(
      state.bodies,
      state.G,
      state.softening,
      state.invariants.time
    );
    setTickVersion((v) => v + 1);
  };

  const handleAddBody = () => {
    if (state.bodies.length >= 10) return;
    const idx = state.bodies.length + 1;
    const ang = idx * 1.1;
    const rad = 1.8 + (idx % 3) * 0.7;
    const vOrb = Math.sqrt((state.G * (state.bodies[0]?.mass ?? 15)) / rad);
    const nb = makeBody(
      `body-${Date.now()}`,
      `Body ${idx}`,
      1.0,
      0.1,
      Number((rad * Math.cos(ang)).toFixed(2)),
      Number((rad * Math.sin(ang)).toFixed(2)),
      Number((-vOrb * Math.sin(ang)).toFixed(2)),
      Number((vOrb * Math.cos(ang)).toFixed(2)),
      BODY_PALETTE[idx % BODY_PALETTE.length]
    );
    state.bodies.push(nb);
    state.invariants = computeForcesAndInvariants(
      state.bodies,
      state.G,
      state.softening,
      state.invariants.time
    );
    setSelectedBodyId(nb.id);
    setTickVersion((v) => v + 1);
  };

  const handleDeleteBody = (id: string) => {
    if (state.bodies.length <= 2) return;
    state.bodies = state.bodies.filter((b) => b.id !== id);
    state.invariants = computeForcesAndInvariants(
      state.bodies,
      state.G,
      state.softening,
      state.invariants.time
    );
    setSelectedBodyId(state.bodies[0]?.id ?? null);
    setTickVersion((v) => v + 1);
  };

  const handleSavePreset = () => {
    const cleanName = presetName.trim() || `Config ${new Date().toLocaleTimeString()}`;
    const preset: SavedNBodyPreset = {
      id: `nb-${Date.now()}`,
      name: cleanName,
      createdAt: new Date().toISOString(),
      G: state.G,
      softening: state.softening,
      dt: state.dt,
      bodies: state.bodies.map((b) => ({
        id: b.id,
        name: b.name,
        mass: b.mass,
        radius: b.radius,
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        color: b.color,
      })),
    };
    setSavedPresets(saveNBodyPreset(preset));
    setPresetName('');
  };

  const handleLoadPreset = (preset: SavedNBodyPreset) => {
    setPlaying(false);
    const bodies = preset.bodies.map((b) =>
      makeBody(b.id, b.name, b.mass, b.radius, b.x, b.y, b.vx, b.vy, b.color)
    );
    const nextInv = computeForcesAndInvariants(bodies, preset.G, preset.softening, 0);
    simRef.current = {
      labId: 'custom',
      G: preset.G,
      softening: preset.softening,
      dt: preset.dt,
      integrator,
      bodies,
      invariants: nextInv,
      history: [{ t: 0, K: nextInv.kinetic, U: nextInv.potential, E: nextInv.totalEnergy, drift: 0, Lz: nextInv.angularMomentum }],
    };
    setSelectedBodyId(bodies[0]?.id ?? null);
    setTickVersion((v) => v + 1);
  };

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 pb-16 sm:px-8">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.12em] text-muted-foreground">
            {t('nbody.eyebrow')}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-tight text-foreground">
            {t('nbody.title')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {t('nbody.lead')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/validation/nbody')}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground shadow-sm hover:bg-secondary/60 whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4 text-lab-normal" />
          <span>{t('nbody.openValidation')}</span>
        </button>
      </div>

      {/* Mode Switcher (NB-01 .. NB-06) */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/50 p-1.5">
        {NBODY_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onNavigate(`/nbody/${m.id}`)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              m.id === labId
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <span className="font-mono text-[11px] opacity-70 mr-1.5">{m.code}</span>
            {lang === 'en' ? m.titleEn : m.titleVi}
          </button>
        ))}
      </div>

      {/* Transport & Layer Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-xs font-medium text-background whitespace-nowrap"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? t('sim.pause') : t('sim.play')}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              stepNBody(simRef.current, 4);
              setTickVersion((v) => v + 1);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-secondary whitespace-nowrap"
          >
            <StepForward className="h-3.5 w-3.5" />
            {t('sim.step')}
          </button>
          <button
            type="button"
            onClick={() => resetWithOptions()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-secondary whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t('sim.reset')}
          </button>

          <div className="ml-2 flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-0.5 text-[11px]">
            {[0.5, 1, 2, 4].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`rounded-md px-2 py-1 font-mono ${
                  speed === sp ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Integrator toggle */}
          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-0.5">
            {(['verlet', 'rk4'] as NBodyIntegrator[]).map((alg) => (
              <button
                key={alg}
                type="button"
                onClick={() => {
                  setIntegrator(alg);
                  simRef.current.integrator = alg;
                  setTickVersion((v) => v + 1);
                }}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] uppercase ${
                  integrator === alg ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                {alg === 'verlet' ? 'Verlet (Symplectic)' : 'RK4'}
              </button>
            ))}
          </div>

          {(
            [
              ['trail', showTrails, () => setShowTrails((v) => !v), t('sim.trail')],
              ['vec', showVectors, () => setShowVectors((v) => !v), 'v'],
              ['acc', showAccel, () => setShowAccel((v) => !v), 'F / a'],
              ['com', showCom, () => setShowCom((v) => !v), 'CoM'],
              ['grid', showGrid, () => setShowGrid((v) => !v), t('sim.grid')],
            ] as const
          ).map(([key, on, toggle, label]) => (
            <button
              key={key}
              type="button"
              onClick={toggle}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                on
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Console */}
      <div className="mt-5 grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground">
              {mode.code} · {state.bodies.length} {lang === 'en' ? 'Bodies' : 'Vật thể'}
            </div>
            <h2 className="mt-1 font-display text-lg font-medium text-foreground">
              {lang === 'en' ? mode.titleEn : mode.titleVi}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {lang === 'en' ? mode.subtitleEn : mode.subtitleVi}
            </p>
          </div>

          {/* Mode-Specific Controls */}
          {labId === 'orbital' && (
            <div className="space-y-2 border-t border-border pt-4">
              <span className="block text-xs text-muted-foreground">
                {lang === 'en' ? 'Orbit Trajectory Regime' : 'Dạng quỹ đạo ban đầu'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['circular', lang === 'en' ? 'Circular' : 'Tròn'],
                    ['elliptical', lang === 'en' ? 'Elliptical' : 'Elip'],
                    ['escape', lang === 'en' ? 'Hyperbolic' : 'Thoát ly'],
                  ] as Array<[OrbitConicPreset, string]>
                ).map(([c, label]) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setConic(c);
                      resetWithOptions(integrator, { conic: c });
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                      conic === c
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {labId === 'multibody' && (
            <div className="space-y-2 border-t border-border pt-4">
              <span className="block text-xs text-muted-foreground">
                {lang === 'en' ? 'Multi-Body Configuration' : 'Cấu hình nhiều vật thể'}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFigure8(false);
                    resetWithOptions(integrator, { figure8: false });
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    !figure8
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-background text-muted-foreground'
                  }`}
                >
                  {lang === 'en' ? '4-Body Planetary' : 'Hệ 4 hành tinh'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFigure8(true);
                    resetWithOptions(integrator, { figure8: true });
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    figure8
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-background text-muted-foreground'
                  }`}
                >
                  {lang === 'en' ? '3-Body Figure-8' : 'Số 8 (3 vật thể)'}
                </button>
              </div>
            </div>
          )}

          {(labId === 'twobody' || labId === 'vectors') && (
            <div className="space-y-3 border-t border-border pt-4">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    {lang === 'en' ? 'Secondary Mass m₂' : 'Khối lượng vật 2 (m₂)'}
                  </span>
                  <span className="font-mono tabular">{massRatio.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={massRatio}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMassRatio(v);
                    resetWithOptions(integrator, { massRatio: v });
                  }}
                  className="lab-range mt-1"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    {lang === 'en' ? 'Initial Separation r₀' : 'Khoảng cách đầu r₀'}
                  </span>
                  <span className="font-mono tabular">{separation.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={4.0}
                  step={0.1}
                  value={separation}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSeparation(v);
                    resetWithOptions(integrator, { separation: v });
                  }}
                  className="lab-range mt-1"
                />
              </div>
            </div>
          )}

          {/* Global Zoom & Softening */}
          <div className="space-y-3 border-t border-border pt-4">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Viewport Scale (±R)' : 'Tầm nhìn khung (±R)'}
                </span>
                <span className="font-mono tabular">{viewRadius.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={2.2}
                max={9.0}
                step={0.2}
                value={viewRadius}
                onChange={(e) => setViewRadius(Number(e.target.value))}
                className="lab-range mt-1"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Softening ε' : 'Làm mềm va chạm ε'}
                </span>
                <span className="font-mono tabular">{state.softening.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min={0.002}
                max={0.15}
                step={0.005}
                value={state.softening}
                onChange={(e) => {
                  simRef.current.softening = Number(e.target.value);
                  setTickVersion((v) => v + 1);
                }}
                className="lab-range mt-1"
              />
            </div>
          </div>

          {/* Interactive Body Editor (always accessible, highlighted in NB-06) */}
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                {lang === 'en' ? 'Bodies & Initial Conditions' : 'Chỉnh thông số vật thể'}
              </span>
              <button
                type="button"
                onClick={handleAddBody}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
              >
                <Plus className="h-3 w-3" />
                {lang === 'en' ? 'Add Body' : 'Thêm vật'}
              </button>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {state.bodies.map((b) => (
                <div
                  key={b.id}
                  onClick={() => setSelectedBodyId(b.id)}
                  className={`rounded-xl border p-2.5 text-[11px] transition-colors ${
                    selectedBodyId === b.id
                      ? 'border-foreground bg-secondary/45'
                      : 'border-border bg-background'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: b.color }}
                      />
                      <span>{b.name}</span>
                    </div>
                    {state.bodies.length > 2 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteBody(b.id);
                        }}
                        aria-label="Remove body"
                        className="text-muted-foreground hover:text-lab-accel"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono">
                    {(
                      [
                        ['m', 'mass', b.mass],
                        ['x', 'x', b.x],
                        ['y', 'y', b.y],
                        ['vx', 'vx', b.vx],
                        ['vy', 'vy', b.vy],
                      ] as const
                    ).map(([lbl, key, val]) => (
                      <label key={key} className="flex flex-col text-[10px] text-muted-foreground">
                        <span>{lbl}</span>
                        <input
                          type="number"
                          step="0.1"
                          value={Number(val.toFixed(2))}
                          onChange={(e) => updateBodyField(b.id, key, Number(e.target.value))}
                          className="mt-0.5 w-full rounded border border-border bg-card px-1.5 py-0.5 text-[11px] text-foreground tabular"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Save & Load Custom Presets */}
            <div className="space-y-2 rounded-xl border border-border bg-secondary/35 p-3">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder={lang === 'en' ? 'Preset name…' : 'Tên cấu hình…'}
                  className="flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="inline-flex items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-medium text-background whitespace-nowrap"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {lang === 'en' ? 'Save' : 'Lưu'}
                </button>
              </div>
              {savedPresets.length > 0 && (
                <div className="space-y-1">
                  {savedPresets.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-card px-2.5 py-1.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadPreset(p)}
                        className="truncate text-left font-medium text-foreground hover:text-lab-velocity"
                      >
                        {p.name} ({p.bodies.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavedPresets(deleteNBodyPreset(p.id))}
                        className="text-muted-foreground hover:text-lab-accel"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right Stage & Telemetry */}
        <div className="space-y-5">
          <NBodyCanvas25D
            simRef={simRef}
            tickVersion={tickVersion}
            viewRadius={viewRadius}
            showTrails={showTrails}
            showVectors={showVectors}
            showAccel={showAccel}
            showCom={showCom}
            showGrid={showGrid}
            selectedBodyId={selectedBodyId}
            lang={lang}
            drawFrameRef={drawCanvasRef}
            onSelectBody={(id) => setSelectedBodyId(id)}
            onDragBody={(id, x, y) => {
              setPlaying(false);
              updateBodyField(id, 'x', x);
              updateBodyField(id, 'y', y);
            }}
          />

          {/* Conservation & Dynamical Telemetry Strip */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              [lang === 'en' ? 'Kinetic K' : 'Động năng K', inv.kinetic.toFixed(3), 'E*'],
              [lang === 'en' ? 'Potential U' : 'Thế năng U', inv.potential.toFixed(3), 'E*'],
              [lang === 'en' ? 'Total E = K+U' : 'Cơ năng E', inv.totalEnergy.toFixed(3), 'E*'],
              [lang === 'en' ? 'Energy Drift' : 'Độ lệch ΔE/E₀', inv.energyDriftRel.toExponential(2), '-'],
              ['Angular L_z', inv.angularMomentum.toFixed(4), 'L*'],
              ['Momentum |P|', inv.momentumMag.toExponential(2), 'P*'],
            ].map(([label, val, unit]) => (
              <div key={label} className="rounded-xl border border-border bg-card p-3">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-base font-semibold tabular text-foreground">
                  {val} <span className="text-[10px] font-normal text-muted-foreground">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>

          {/* Energy & Angular Momentum Time-Series SVG + Equations */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Energy Budget K, U, E(t)' : 'Biểu đồ Năng lượng K, U, E(t)'}
                </h3>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {inv.totalEnergy < 0
                    ? lang === 'en'
                      ? 'Bound (E < 0)'
                      : 'Hệ liên kết (E < 0)'
                    : lang === 'en'
                      ? 'Unbound (E ≥ 0)'
                      : 'Hệ thoát ly (E ≥ 0)'}
                </span>
              </div>
              <svg viewBox="0 0 360 170" className="mt-3 w-full">
                <line x1={34} y1={16} x2={34} y2={145} stroke="#CBD5E1" strokeWidth="1" />
                <line x1={34} y1={80} x2={344} y2={80} stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
                {state.history.length >= 2 &&
                  (() => {
                    const maxAbs = Math.max(
                      1,
                      ...state.history.map((h) => Math.max(Math.abs(h.K), Math.abs(h.U), Math.abs(h.E)))
                    );
                    const mapPts = (pick: (h: (typeof state.history)[0]) => number) =>
                      state.history
                        .map((h, i) => {
                          const x = 34 + (i / (state.history.length - 1)) * 308;
                          const y = 80 - (pick(h) / maxAbs) * 58;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                    return (
                      <>
                        <polyline fill="none" stroke="#1D4ED8" strokeWidth="1.8" points={mapPts((h) => h.K)} />
                        <polyline fill="none" stroke="#B45309" strokeWidth="1.8" points={mapPts((h) => h.U)} />
                        <polyline fill="none" stroke="#0E7E66" strokeWidth="2.2" points={mapPts((h) => h.E)} />
                      </>
                    );
                  })()}
                <text x={40} y={24} fontSize="10" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">
                  K (Kinetic)
                </text>
                <text x={135} y={24} fontSize="10" fill="#B45309" fontFamily="JetBrains Mono, monospace">
                  U (Potential)
                </text>
                <text x={240} y={24} fontSize="10" fill="#0E7E66" fontFamily="JetBrains Mono, monospace">
                  E = K+U
                </text>
              </svg>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <h3 className="font-display text-base font-medium text-foreground">
                {lang === 'en' ? 'Newtonian Gravity & Symplectic Integrator' : 'Phương trình Hấp dẫn & Tích phân Bảo toàn'}
              </h3>
              <div className="mt-3 space-y-2 font-mono text-xs text-foreground">
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  F_ij = G m_i m_j (r_j − r_i) / (|r_ij|² + ε²)^(3/2)
                </div>
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  E = ½ Σ m_i v_i² − Σ_(i&lt;j) G m_i m_j / √(r_ij² + ε²)
                </div>
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  R_cm = (Σ m_i r_i) / Σ m_i · L_z = Σ m_i (x_i v_yi − y_i v_xi)
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {lang === 'en'
                  ? 'Normalized gravitational system (G = 1). Drag any body directly on the 2.5D stage or edit initial state vectors to explore stable and chaotic resonances.'
                  : 'Hệ đơn vị hấp dẫn chuẩn hóa (G = 1). Có thể kéo thả trực tiếp thiên thể trên khung 2.5D hoặc nhập chính xác tọa độ và vận tốc ban đầu.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
