import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ShieldCheck, StepForward } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { CfdCanvas25D } from '../cfd/components/CfdCanvas25D';
import {
  CFD_LAB_BY_ID,
  CFD_LAB_MODES,
  createCfdSimulation,
  extractCrossSectionProfile,
  getDefaultCfdParams,
  runViscositySweepComparison,
  stepNavierStokes,
  updateCfdParams,
} from '../cfd/engine/NavierStokes2D';
import type {
  CfdBoundaryMode,
  CfdFieldView,
  CfdLabId,
  CfdObstacleShape,
  CfdParams,
  CfdSimulationState,
} from '../cfd/types';

interface CfdLabPageProps {
  initialLabId?: string;
  onNavigate: (path: string) => void;
}

function resolveCfdLabId(raw?: string): CfdLabId {
  if (raw && raw in CFD_LAB_BY_ID) return raw as CfdLabId;
  return 'flow';
}

export function CfdLabPage({ initialLabId, onNavigate }: CfdLabPageProps) {
  const { lang, t } = useI18n();
  const labId = resolveCfdLabId(initialLabId);
  const mode = CFD_LAB_BY_ID[labId];

  const [params, setParams] = useState<CfdParams>(() => getDefaultCfdParams(labId));
  const [fieldView, setFieldView] = useState<CfdFieldView>(mode.defaultFieldView);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [showParticles, setShowParticles] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showStreamlines, setShowStreamlines] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [tickVersion, setTickVersion] = useState(0);

  const simRef = useRef<CfdSimulationState>(null as unknown as CfdSimulationState);
  if (simRef.current === null) {
    simRef.current = createCfdSimulation(params, 8);
  }
  const drawCanvasRef = useRef<(() => void) | null>(null);
  const mountedLabRef = useRef<CfdLabId>(labId);

  // Switch active CFD mode cleanly
  useEffect(() => {
    if (mountedLabRef.current === labId) return;
    mountedLabRef.current = labId;
    const next = getDefaultCfdParams(labId);
    setParams(next);
    setFieldView(CFD_LAB_BY_ID[labId].defaultFieldView);
    simRef.current = createCfdSimulation(next, 8);
    setTickVersion((v) => v + 1);
  }, [labId]);

  const applyParamUpdate = (patch: Partial<CfdParams>) => {
    setParams((prev) => {
      const next = { ...prev, ...patch };
      updateCfdParams(simRef.current, next);
      return next;
    });
    setTickVersion((v) => v + 1);
  };

  // Smooth rAF solver loop: draws canvas directly each frame, throttles React UI telemetry (~12 Hz), pauses when hidden
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = lastTs;

    const loop = (now: number) => {
      rafId = 0;
      if (document.hidden) return;
      const dtReal = Math.min(0.032, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      stepNavierStokes(simRef.current, dtReal * speed);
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
        lastTs = performance.now();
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
  const tel = state.telemetry;

  const poiseuilleProfile = useMemo(
    () => extractCrossSectionProfile(state, 0.8),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tickVersion]
  );

  const viscosityComparison = useMemo(() => {
    if (labId !== 'viscosity') return [];
    return runViscositySweepComparison(params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, params.inflowSpeed, params.obstacleShape, params.obstacleRadius]);

  const handleReset = () => {
    simRef.current = createCfdSimulation(params, 8);
    setTickVersion((v) => v + 1);
  };

  const handleStep = () => {
    setPlaying(false);
    stepNavierStokes(simRef.current, 0.016 * speed);
    setTickVersion((v) => v + 1);
  };

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 pb-16 sm:px-8">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.12em] text-muted-foreground">
            {t('cfd.eyebrow')}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-tight text-foreground">
            {t('cfd.title')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {t('cfd.lead')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/validation/cfd')}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground shadow-sm hover:bg-secondary/60 whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4 text-lab-normal" />
          <span>{t('cfd.openValidation')}</span>
        </button>
      </div>

      {/* Mode Switcher (CFD-01 .. CFD-06) */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/50 p-1.5">
        {CFD_LAB_MODES.map((m) => {
          const active = m.id === labId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onNavigate(`/cfd/${m.id}`)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="font-mono text-[11px] opacity-70 mr-1.5">{m.code}</span>
              {lang === 'en' ? m.titleEn : m.titleVi}
            </button>
          );
        })}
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
            onClick={handleStep}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap"
          >
            <StepForward className="h-3.5 w-3.5" />
            {t('sim.step')}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t('sim.reset')}
          </button>

          <div className="ml-2 flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-0.5 text-[11px]">
            {[0.5, 1, 1.5, 2].map((sp) => (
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
          {/* Scalar map selector */}
          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-0.5">
            {(['speed', 'pressure', 'vorticity'] as CfdFieldView[]).map((fv) => (
              <button
                key={fv}
                type="button"
                onClick={() => setFieldView(fv)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  fieldView === fv ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                {fv === 'speed'
                  ? lang === 'en'
                    ? 'Velocity'
                    : 'Vận tốc'
                  : fv === 'pressure'
                    ? lang === 'en'
                      ? 'Pressure'
                      : 'Áp suất'
                    : lang === 'en'
                      ? 'Vorticity'
                      : 'Độ xoáy'}
              </button>
            ))}
          </div>

          {(
            [
              ['particles', showParticles, () => setShowParticles((v) => !v), lang === 'en' ? 'Tracers' : 'Hạt dòng'],
              ['stream', showStreamlines, () => setShowStreamlines((v) => !v), lang === 'en' ? 'Streamlines' : 'Đường dòng'],
              ['vec', showVectors, () => setShowVectors((v) => !v), t('sim.vectors')],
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

      {/* Main Split Console: Left Controls + Right 2.5D Viewport */}
      <div className="mt-5 grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left Parameter Rail */}
        <aside className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground">
              {mode.code} · {lang === 'en' ? tel.regimeEn : tel.regimeVi}
            </div>
            <h2 className="mt-1 font-display text-lg font-medium text-foreground">
              {lang === 'en' ? mode.titleEn : mode.titleVi}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {lang === 'en' ? mode.subtitleEn : mode.subtitleVi}
            </p>
          </div>

          {labId === 'turbulence' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-amber-950">
              {lang === 'en'
                ? 'Model scope note: Demonstrates 2D coarse-grid vortex shedding & shear instability (Re ~ 10³). Distinct from full 3D engineering DNS/LES turbulence.'
                : 'Lưu ý phạm vi: Mô phỏng minh họa bất ổn định tách xoáy 2D trên lưới thời gian thực, khác với mô phỏng turbulence kỹ thuật chính xác cao (3D DNS/LES).'}
            </div>
          )}

          {/* Sliders */}
          <div className="space-y-4 border-t border-border pt-4">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Inflow Speed U₀' : 'Vận tốc vào U₀'}
                </span>
                <span className="font-mono tabular font-medium">{params.inflowSpeed.toFixed(2)} m/s</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.8}
                step={0.05}
                value={params.inflowSpeed}
                onChange={(e) => applyParamUpdate({ inflowSpeed: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Kinematic Viscosity ν' : 'Độ nhớt động học ν'}
                </span>
                <span className="font-mono tabular font-medium">{params.kinematicViscosity.toFixed(4)} m²/s</span>
              </div>
              <input
                type="range"
                min={0.0008}
                max={0.045}
                step={0.0004}
                value={params.kinematicViscosity}
                onChange={(e) => applyParamUpdate({ kinematicViscosity: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Fluid Density ρ' : 'Khối lượng riêng ρ'}
                </span>
                <span className="font-mono tabular font-medium">{params.density.toFixed(0)} kg/m³</span>
              </div>
              <input
                type="range"
                min={1.2}
                max={1400}
                step={5}
                value={params.density}
                onChange={(e) => applyParamUpdate({ density: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>

            <div>
              <span className="block text-xs text-muted-foreground">
                {lang === 'en' ? 'Wall Boundary Condition' : 'Điều kiện biên thành ống'}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(['noslip_walls', 'freeslip_walls'] as CfdBoundaryMode[]).map((bm) => (
                  <button
                    key={bm}
                    type="button"
                    onClick={() => applyParamUpdate({ boundaryMode: bm })}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      params.boundaryMode === bm
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {bm === 'noslip_walls'
                      ? lang === 'en'
                        ? 'No-Slip (u=0)'
                        : 'Không trượt'
                      : lang === 'en'
                        ? 'Free-Slip'
                        : 'Trượt tự do'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-muted-foreground">
                {lang === 'en' ? 'Obstacle Geometry' : 'Hình dạng vật cản'}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['none', lang === 'en' ? 'None' : 'Không'],
                    ['cylinder', lang === 'en' ? 'Cylinder' : 'Hình trụ'],
                    ['square', lang === 'en' ? 'Square' : 'Vuông'],
                    ['airfoil', lang === 'en' ? 'Airfoil' : 'Cánh NACA'],
                  ] as Array<[CfdObstacleShape, string]>
                ).map(([shape, label]) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => applyParamUpdate({ obstacleShape: shape })}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      params.obstacleShape === shape
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {params.obstacleShape !== 'none' && (
              <div className="space-y-3 rounded-xl border border-border bg-secondary/35 p-3">
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Obstacle Radius' : 'Kích thước vật cản'}
                    </span>
                    <span className="font-mono tabular">{params.obstacleRadius.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.06}
                    max={0.22}
                    step={0.01}
                    value={params.obstacleRadius}
                    onChange={(e) => applyParamUpdate({ obstacleRadius: Number(e.target.value) })}
                    className="lab-range mt-1"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Center X / Y' : 'Vị trí X / Y'}
                    </span>
                    <span className="font-mono tabular">
                      {(params.obstacleX * 2).toFixed(2)}m, {params.obstacleY.toFixed(2)}m
                    </span>
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="range"
                      min={0.18}
                      max={0.65}
                      step={0.01}
                      value={params.obstacleX}
                      onChange={(e) => applyParamUpdate({ obstacleX: Number(e.target.value) })}
                      className="lab-range"
                    />
                    <input
                      type="range"
                      min={0.25}
                      max={0.75}
                      step={0.01}
                      value={params.obstacleY}
                      onChange={(e) => applyParamUpdate({ obstacleY: Number(e.target.value) })}
                      className="lab-range"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right Stage & Telemetry */}
        <div className="space-y-5">
          <CfdCanvas25D
            simRef={simRef}
            tickVersion={tickVersion}
            fieldView={fieldView}
            showParticles={showParticles}
            showVectors={showVectors}
            showStreamlines={showStreamlines}
            showGrid={showGrid}
            lang={lang}
            drawFrameRef={drawCanvasRef}
            onMoveObstacle={(nx, ny) => applyParamUpdate({ obstacleX: nx, obstacleY: ny })}
          />

          {/* Calibrated SI Telemetry Strip */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Reynolds Re', tel.reynolds.toFixed(1), '-'],
              [lang === 'en' ? 'Peak Speed' : 'Vận tốc cực đại', tel.maxSpeed.toFixed(2), 'm/s'],
              [lang === 'en' ? 'Pressure Drop Δp' : 'Độ sụt áp Δp', tel.pressureDrop.toFixed(1), 'Pa'],
              [lang === 'en' ? 'Drag Force F_D' : 'Lực cản F_D', tel.dragForce.toFixed(1), 'N/m'],
              [lang === 'en' ? 'Drag Coeff C_D' : 'Hệ số cản C_D', tel.dragCoeff.toFixed(3), '-'],
              ['max |∇·u| / CFL', `${tel.maxDiv.toFixed(3)} / ${tel.cfl.toFixed(2)}`, 's⁻¹'],
            ].map(([label, val, unit]) => (
              <div key={label} className="rounded-xl border border-border bg-card p-3">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-base font-semibold tabular text-foreground">
                  {val} <span className="text-[10px] font-normal text-muted-foreground">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>

          {/* Analytical / Multi-Viscosity Verification Panels */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Downstream Velocity Profile u(y) vs Poiseuille Analytic */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en'
                    ? 'Cross-Section Velocity u(y) vs Poiseuille'
                    : 'Biên dạng vận tốc u(y) & Đường chuẩn Poiseuille'}
                </h3>
                <span className="font-mono text-[11px] text-muted-foreground">x = 1.60 m</span>
              </div>
              <svg viewBox="0 0 360 170" className="mt-3 w-full">
                <line x1={38} y1={16} x2={38} y2={145} stroke="#CBD5E1" strokeWidth="1" />
                <line x1={38} y1={145} x2={340} y2={145} stroke="#CBD5E1" strokeWidth="1" />
                {(() => {
                  const maxU = Math.max(
                    0.5,
                    ...poiseuilleProfile.map((p) => Math.max(p.uNumeric, p.uPoiseuille))
                  );
                  const ptsNum = poiseuilleProfile
                    .map((pt, i) => {
                      const x = 38 + (i / (poiseuilleProfile.length - 1)) * 296;
                      const y = 145 - (Math.max(0, pt.uNumeric) / maxU) * 118;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  const ptsAna = poiseuilleProfile
                    .map((pt, i) => {
                      const x = 38 + (i / (poiseuilleProfile.length - 1)) * 296;
                      const y = 145 - (Math.max(0, pt.uPoiseuille) / maxU) * 118;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <>
                      <polyline fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 4" points={ptsAna} />
                      <polyline fill="none" stroke="#1D4ED8" strokeWidth="2.2" points={ptsNum} />
                    </>
                  );
                })()}
                <text x={44} y={24} fontSize="10" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">
                  — Navier–Stokes 2D
                </text>
                <text x={180} y={24} fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
                  -- Poiseuille Analytic
                </text>
                <text x={188} y={162} textAnchor="middle" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
                  y / H (0 → 1.0 m)
                </text>
              </svg>
            </div>

            {/* Governing Equations & Multi-Viscosity Comparison */}
            {labId === 'viscosity' ? (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Multi-Viscosity Drag Benchmark' : 'So sánh Lực cản theo Độ nhớt'}
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-2 font-medium">{lang === 'en' ? 'Regime' : 'Chế độ'}</th>
                        <th className="py-2 pr-2 text-right font-medium">ν (m²/s)</th>
                        <th className="py-2 pr-2 text-right font-medium">Re</th>
                        <th className="py-2 text-right font-medium">F_D (N/m)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viscosityComparison.map((row) => (
                        <tr key={row.id} className="border-t border-border/60">
                          <td className="py-2 pr-2 font-medium text-foreground">
                            {lang === 'en' ? row.labelEn : row.labelVi}
                          </td>
                          <td className="py-2 pr-2 text-right font-mono tabular">{row.nu.toFixed(4)}</td>
                          <td className="py-2 pr-2 text-right font-mono tabular">{row.reynolds.toFixed(1)}</td>
                          <td className="py-2 text-right font-mono tabular text-lab-accel font-medium">
                            {row.dragForce.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Governing Equations & Assumptions' : 'Phương trình chi phối & Giả thiết'}
                </h3>
                <div className="mt-3 space-y-2 font-mono text-xs text-foreground">
                  <div className="rounded-lg bg-secondary/50 px-3 py-2">
                    ∇·u = 0 &nbsp; (Incompressible Continuity)
                  </div>
                  <div className="rounded-lg bg-secondary/50 px-3 py-2">
                    ∂u/∂t + (u·∇)u = −(1/ρ)∇p + ν∇²u
                  </div>
                  <div className="rounded-lg bg-secondary/50 px-3 py-2">
                    Re = U₀ L_c / ν · C_D = F_D / (½ ρ U₀² D)
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? '2D incompressible Newtonian fluid solved via semi-Lagrangian advection, implicit viscous diffusion, and Helmholtz–Hodge SOR pressure projection.'
                    : 'Chất lưu Newton không nén 2D giải bằng bình lưu bán Lagrange, khuếch tán nhớt ẩn và phép chiếu áp suất Helmholtz–Hodge SOR.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
