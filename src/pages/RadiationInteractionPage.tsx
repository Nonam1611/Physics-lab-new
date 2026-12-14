import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { RadiationCharts } from '../radiation/components/RadiationCharts';
import {
  RadiationViewport,
  type ViewportProjectionMode,
} from '../radiation/components/RadiationViewport';
import { ScientificFoundationView } from '../radiation/components/ScientificFoundationView';
import { ValidationBenchmarkView } from '../radiation/components/ValidationBenchmarkView';
import {
  MATERIAL_BY_ID,
  MATERIALS_LIBRARY,
  R04_DATA_VERSION,
  RADIATION_PARTICLES,
} from '../radiation/data/radiationData';
import { getParticleDefaultThicknessCm } from '../radiation/engine/radiationPhysics';
import { runRadiationSimulation } from '../radiation/engine/simulationEngine';
import type {
  RadiationType,
  SavedRadiationRun,
  ScientificStatus,
  SimulationEvent,
  SimulationParameters,
  VisualizationLayerSettings,
} from '../radiation/types';

type StudioTab = 'studio' | 'foundation' | 'validation';

const STORAGE_KEY_RUNS = 'chem_r04_saved_runs_v1';

const DEFAULT_LAYERS: VisualizationLayerSettings = {
  particleTrack: true,
  interactionPoints: true,
  ionizationEvents: true,
  energyDeposition: true,
  materialStructure: true,
  labels: true,
  scientificAnnotations: true,
};

function readInitialQueryParams(): Partial<SimulationParameters> {
  if (typeof window === 'undefined') return {};
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex === -1) return {};
  const qs = new URLSearchParams(hash.slice(qIndex + 1));
  const p = qs.get('particle') as RadiationType | null;
  const eRaw = qs.get('energy');
  const mat = qs.get('material');
  const out: Partial<SimulationParameters> = {};
  if (p && RADIATION_PARTICLES[p]) out.radiationType = p;
  if (eRaw && Number.isFinite(Number(eRaw))) out.energyMeV = Number(eRaw);
  if (mat && MATERIAL_BY_ID[mat]) out.materialId = mat;
  return out;
}

function statusTone(status: ScientificStatus): string {
  switch (status) {
    case 'REFERENCE':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'COMPUTED':
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300';
    case 'APPROXIMATE':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'ILLUSTRATIVE':
      return 'border-violet-500/40 bg-violet-500/15 text-violet-300';
    case 'UNVALIDATED':
    default:
      return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  }
}

function loadSavedRuns(): SavedRadiationRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RUNS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function RadiationInteractionPage() {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [projectionMode, setProjectionMode] = useState<ViewportProjectionMode>('3d');

  const [params, setParams] = useState<SimulationParameters>(() => {
    const q = readInitialQueryParams();
    const rType = q.radiationType ?? 'gamma';
    const pSpec = RADIATION_PARTICLES[rType];
    const mId = q.materialId ?? (rType === 'alpha' ? 'water' : rType === 'neutron' ? 'borated_poly' : 'lead');
    return {
      radiationType: rType,
      energyMeV: q.energyMeV ?? pSpec.defaultEnergyMeV,
      materialId: mId,
      comparisonMaterialId: null,
      thicknessCm: getParticleDefaultThicknessCm(rType, mId),
      beamAreaCm2: 1.0,
      runMode: 'single',
      batchHistories: 500,
      seed: 42026,
    };
  });

  const [layers, setLayers] = useState<VisualizationLayerSettings>(DEFAULT_LAYERS);
  const [timelineProgress, setTimelineProgress] = useState<number>(1.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [savedRuns, setSavedRuns] = useState<SavedRadiationRun[]>(() => loadSavedRuns());
  const [notice, setNotice] = useState<string | null>(null);

  const result = useMemo(() => runRadiationSimulation(params), [params]);

  const comparisonResult = useMemo(() => {
    if (!params.comparisonMaterialId || params.comparisonMaterialId === params.materialId) {
      return null;
    }
    return runRadiationSimulation({
      ...params,
      materialId: params.comparisonMaterialId,
      comparisonMaterialId: null,
    });
  }, [params]);

  // Playback loop for timeline animation
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
      lastTs = now;
      setTimelineProgress((prev) => {
        const next = Math.max(0, prev + dt * 0.28 * playbackSpeed);
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed]);

  const handleSelectParticle = (nextType: RadiationType) => {
    const spec = RADIATION_PARTICLES[nextType];
    const recommendedMat =
      nextType === 'alpha'
        ? 'water'
        : nextType === 'neutron'
          ? 'borated_poly'
          : nextType === 'gamma'
            ? 'lead'
            : 'aluminum';
    setParams((prev) => ({
      ...prev,
      radiationType: nextType,
      energyMeV: spec.defaultEnergyMeV,
      materialId: recommendedMat,
      thicknessCm: getParticleDefaultThicknessCm(nextType, recommendedMat),
    }));
    setSelectedEventId(null);
    setTimelineProgress(1);
    setIsPlaying(false);
  };

  const handleSelectMaterial = (matId: string) => {
    setParams((prev) => ({
      ...prev,
      materialId: matId,
      thicknessCm: getParticleDefaultThicknessCm(prev.radiationType, matId),
    }));
    setSelectedEventId(null);
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (timelineProgress >= 0.99) setTimelineProgress(0);
      setIsPlaying(true);
    }
  };

  const handleResetTimeline = () => {
    setIsPlaying(false);
    setTimelineProgress(0);
    setSelectedEventId(null);
  };

  const handleRandomizeSeed = () => {
    const nextSeed = Math.floor(10000 + Math.random() * 89999);
    setParams((prev) => ({ ...prev, seed: nextSeed }));
    setSelectedEventId(null);
  };

  const handleSaveRun = () => {
    const entry: SavedRadiationRun = {
      id: `r04_${Date.now().toString(36)}`,
      name: `${result.particle.symbol.split(' ')[0]} ${params.energyMeV} MeV → ${result.material.formula}`,
      params: { ...params },
      depositedMeV: result.deposition.depositedEnergyMeV,
      remainingMeV: result.deposition.remainingEnergyMeV,
      overallStatus: result.overallStatus,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...savedRuns].slice(0, 12);
    setSavedRuns(next);
    try {
      localStorage.setItem(STORAGE_KEY_RUNS, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setNotice(isEn ? 'Simulation snapshot saved locally.' : 'Đã lưu cấu hình mô phỏng.');
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleDeleteSavedRun = (id: string) => {
    const next = savedRuns.filter((r) => r.id !== id);
    setSavedRuns(next);
    try {
      localStorage.setItem(STORAGE_KEY_RUNS, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggleLayer = (key: keyof VisualizationLayerSettings) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectEvent = (ev: SimulationEvent | null) => {
    setSelectedEventId(ev ? ev.id : null);
    if (ev) {
      setIsPlaying(false);
      setTimelineProgress(Math.max(0.05, ev.pathFraction));
    }
  };

  const activeParticle = RADIATION_PARTICLES[params.radiationType];
  const activeMaterial = MATERIAL_BY_ID[params.materialId] ?? MATERIALS_LIBRARY[0];

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.035) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {/* Top Studio Ribbon */}
        <div className="flex flex-col gap-4 border-b border-cyan-500/20 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-400 font-mono">
              <span>R04 · RADIATION INTERACTION LAB</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-400">{R04_DATA_VERSION}</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-medium text-cyan-50 sm:text-3xl" style={{ textWrap: 'balance' }}>
              {isEn
                ? 'Radiation–Matter Interaction & Attenuation Studio'
                : 'Phòng thí nghiệm Tương tác Bức xạ & Vật chất'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Primary Navigation Tabs */}
            <div className="flex w-full flex-wrap gap-1 rounded-xl border border-cyan-500/25 bg-[#0A1224] p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'studio'
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{isEn ? 'Visualization Studio' : 'Mô phỏng 3D/2D'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('foundation')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'foundation'
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>{isEn ? 'Scientific Foundation' : 'Nền tảng Khoa học'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('validation')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'validation'
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{isEn ? 'Validation & Benchmark' : 'Kiểm chứng & Benchmark'}</span>
              </button>
            </div>

            <a
              href="#/chemistry/radiation/quarks"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 text-xs font-medium text-violet-200 hover:bg-violet-500/25 hover:text-violet-100 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              <span>{isEn ? 'Quark & QCD Lab' : 'Vật lý Quark & QCD'}</span>
            </a>

            {activeTab === 'studio' && (
              <button
                type="button"
                onClick={handleSaveRun}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-[#0A1224] px-3 text-xs font-medium text-cyan-200 hover:border-cyan-400 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isEn ? 'Save Run' : 'Lưu kịch bản'}</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{notice}</span>
          </div>
        )}

        {/* TAB 1: R04-C VISUALIZATION STUDIO */}
        {activeTab === 'studio' && (
          <div className="mt-5 grid gap-5 xl:grid-cols-[340px_1fr]">
            {/* LEFT COLUMN: Zone 1 (Particle Selector) & Zone 3 (Material Model) */}
            <aside className="space-y-4">
              {/* ZONE 1: Particle Selector */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
                    <Sparkles className="h-4 w-4 text-cyan-400" />
                    <span>{isEn ? '1. Particle Selector' : '1. Bộ chọn Bức xạ'}</span>
                  </h2>
                  <span className="font-mono text-[10px] text-emerald-300">REFERENCE</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {(Object.keys(RADIATION_PARTICLES) as RadiationType[]).map((rId) => {
                    const spec = RADIATION_PARTICLES[rId];
                    const active = params.radiationType === rId;
                    return (
                      <button
                        key={rId}
                        type="button"
                        onClick={() => handleSelectParticle(rId)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-400/15 text-cyan-50 font-semibold'
                            : 'border-cyan-500/15 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
                        }`}
                      >
                        <span className="truncate">{spec.symbol.split(' ')[0]}</span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: spec.colorHex }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Particle Properties */}
                <div className="mt-3 rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs">
                  <div className="font-medium text-cyan-200">
                    {isEn ? activeParticle.name.en : activeParticle.name.vi}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {isEn ? activeParticle.category.en : activeParticle.category.vi}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/5 pt-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="text-slate-500">q: </span>
                      <span className="text-slate-200">{activeParticle.chargeE >= 0 ? `+${activeParticle.chargeE}e` : `${activeParticle.chargeE}e`}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">m: </span>
                      <span className="text-slate-200">{activeParticle.massU === 0 ? '0' : `${activeParticle.massU.toFixed(4)} u`}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">mc²: </span>
                      <span className="text-slate-200">{activeParticle.restEnergyMeV.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="mt-2 border-t border-white/5 pt-2">
                    <a
                      href="#/chemistry/radiation/quarks?tab=bridge"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-violet-200"
                    >
                      <span>
                        {isEn
                          ? 'Inspect quark/QCD substructure bridge →'
                          : 'Xem cấu trúc quark & QCD liên quan →'}
                      </span>
                    </a>
                  </div>
                </div>

                {/* Energy Parameter Control */}
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="r04-energy-input" className="text-slate-300">
                      {isEn ? 'Initial Energy (MeV)' : 'Năng lượng ban đầu (MeV)'}
                    </label>
                    <input
                      id="r04-energy-input"
                      type="number"
                      step={params.radiationType === 'neutron' && params.energyMeV < 0.001 ? 1e-8 : 0.05}
                      value={params.energyMeV}
                      onChange={(e) =>
                        setParams((prev) => ({ ...prev, energyMeV: Number(e.target.value) }))
                      }
                      className="w-28 rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 text-right font-mono text-xs text-cyan-100 tabular-nums"
                    />
                  </div>
                  {params.radiationType !== 'neutron' ? (
                    <input
                      type="range"
                      min={activeParticle.minEnergyMeV}
                      max={activeParticle.maxEnergyMeV}
                      step={0.05}
                      value={Math.min(activeParticle.maxEnergyMeV, Math.max(activeParticle.minEnergyMeV, params.energyMeV || 0))}
                      onChange={(e) =>
                        setParams((prev) => ({ ...prev, energyMeV: Number(e.target.value) }))
                      }
                      className="lab-range"
                    />
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    {activeParticle.energyPresetsMeV.map((eVal) => (
                      <button
                        key={eVal}
                        type="button"
                        onClick={() => setParams((prev) => ({ ...prev, energyMeV: eVal }))}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                          Math.abs(params.energyMeV - eVal) < 1e-9
                            ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                            : 'border-cyan-500/20 bg-[#040814] text-slate-400 hover:text-cyan-200'
                        }`}
                      >
                        {eVal < 1e-4 ? `${(eVal * 1e6).toFixed(4)} eV` : `${eVal} MeV`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Run Mode & Seed Control */}
                <div className="mt-4 space-y-2.5 border-t border-cyan-500/15 pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{isEn ? 'Simulation Mode' : 'Chế độ chạy'}</span>
                    <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
                      <button
                        type="button"
                        onClick={() => setParams((prev) => ({ ...prev, runMode: 'single' }))}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          params.runMode === 'single' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {isEn ? 'Single Track' : 'Đơn hạt'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setParams((prev) => ({ ...prev, runMode: 'batch' }))}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          params.runMode === 'batch' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {isEn ? 'Batch MC' : 'Monte Carlo'}
                      </button>
                    </div>
                  </div>

                  {params.runMode === 'batch' && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{isEn ? 'Histories (N)' : 'Số lịch sử (N)'}</span>
                      <div className="flex gap-1">
                        {[100, 500, 1000, 2000].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setParams((prev) => ({ ...prev, batchHistories: n }))}
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                              params.batchHistories === n
                                ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                                : 'border-cyan-500/20 bg-[#040814] text-slate-400'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">Seed PRNG</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        value={params.seed}
                        onChange={(e) =>
                          setParams((prev) => ({ ...prev, seed: Math.max(1, Math.floor(Number(e.target.value) || 1)) }))
                        }
                        className="w-20 rounded-lg border border-cyan-500/25 bg-[#040814] px-2 py-1 text-right font-mono text-xs text-cyan-100 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleRandomizeSeed}
                        title={isEn ? 'New random seed' : 'Seed ngẫu nhiên mới'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#040814] text-cyan-300 hover:border-cyan-400"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* ZONE 3: Material Model & Comparison */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
                    <FlaskConical className="h-4 w-4 text-cyan-400" />
                    <span>{isEn ? '3. Material Model' : '3. Mô hình Vật liệu'}</span>
                  </h2>
                  <span className="font-mono text-[10px] text-emerald-300">NIST DATA</span>
                </div>

                <div className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <label htmlFor="r04-mat-select" className="mb-1 block text-slate-400">
                      {isEn ? 'Primary Absorber Material' : 'Vật liệu bia chính'}
                    </label>
                    <select
                      id="r04-mat-select"
                      value={params.materialId}
                      onChange={(e) => handleSelectMaterial(e.target.value)}
                      className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-2 text-xs text-slate-100"
                    >
                      {MATERIALS_LIBRARY.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isEn ? m.name.en : m.name.vi} ({m.formula})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Material properties */}
                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">{isEn ? activeMaterial.state.en : activeMaterial.state.vi}</span>
                      <span className="font-mono text-cyan-300">{activeMaterial.formula}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                      <div>
                        <span className="text-slate-500">ρ: </span>
                        <span>{activeMaterial.densityGcm3} g/cm³</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Z_eff: </span>
                        <span>{activeMaterial.effectiveZ}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Z/A: </span>
                        <span>{activeMaterial.zOverA.toFixed(4)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">I: </span>
                        <span>{activeMaterial.meanExcitationEv} eV</span>
                      </div>
                    </div>
                    <p className="text-[10.5px] text-slate-400">
                      {isEn ? activeMaterial.provenanceNote.en : activeMaterial.provenanceNote.vi}
                    </p>
                  </div>

                  {/* Thickness & Beam Area */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="block text-[11px] text-slate-400">
                        {isEn ? 'Thickness (cm)' : 'Độ dày bia (cm)'}
                      </span>
                      <input
                        type="number"
                        step={params.radiationType === 'alpha' ? 0.002 : 0.25}
                        min={0.001}
                        max={10000}
                        value={params.thicknessCm}
                        onChange={(e) =>
                          setParams((prev) => ({ ...prev, thicknessCm: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1.5 font-mono text-xs text-cyan-100 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11px] text-slate-400">
                        {isEn ? 'Beam Area (cm²)' : 'Tiết diện chùm (cm²)'}
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        min={0.01}
                        max={1000}
                        value={params.beamAreaCm2}
                        onChange={(e) =>
                          setParams((prev) => ({ ...prev, beamAreaCm2: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1.5 font-mono text-xs text-cyan-100 tabular-nums"
                      />
                    </label>
                  </div>

                  {/* Comparison Material */}
                  <div>
                    <label htmlFor="r04-comp-select" className="mb-1 block text-slate-400">
                      {isEn ? 'Compare With Material (Optional)' : 'So sánh với vật liệu khác'}
                    </label>
                    <select
                      id="r04-comp-select"
                      value={params.comparisonMaterialId ?? ''}
                      onChange={(e) =>
                        setParams((prev) => ({
                          ...prev,
                          comparisonMaterialId: e.target.value || null,
                        }))
                      }
                      className="w-full rounded-lg border border-amber-500/25 bg-[#040814] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="">{isEn ? '— None —' : '— Không so sánh —'}</option>
                      {MATERIALS_LIBRARY.filter((m) => m.id !== params.materialId).map((m) => (
                        <option key={m.id} value={m.id}>
                          {isEn ? m.name.en : m.name.vi} ({m.formula})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Saved Runs Quick List */}
              {savedRuns.length > 0 && (
                <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                  <div className="text-xs font-semibold text-cyan-200">
                    {isEn ? `Saved Runs (${savedRuns.length})` : `Kịch bản đã lưu (${savedRuns.length})`}
                  </div>
                  <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
                    {savedRuns.map((run) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/15 bg-[#040814] px-2.5 py-1.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setParams(run.params);
                            setTimelineProgress(1);
                          }}
                          className="truncate text-left font-mono text-cyan-200 hover:underline"
                        >
                          {run.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedRun(run.id)}
                          aria-label={isEn ? 'Delete saved run' : 'Xóa kịch bản'}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </aside>

            {/* RIGHT COLUMN: Zone 2 (Viewport), Zone 5 (Controls), Zone 4 (Analysis) */}
            <main className="space-y-4 min-w-0">
              {/* Error / Warning States */}
              {result.errors.length > 0 && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-rose-400" />
                    <span>{isEn ? 'Simulation Input Error [UNVALIDATED]' : 'Lỗi tham số đầu vào [UNVALIDATED]'}</span>
                  </div>
                  <ul className="mt-1.5 list-disc pl-5 space-y-0.5">
                    {result.errors.map((err, i) => (
                      <li key={i}>{isEn ? err.en : err.vi}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.warnings.length > 0 && result.errors.length === 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  {result.warnings.map((w, i) => (
                    <div key={i}>{isEn ? w.en : w.vi}</div>
                  ))}
                </div>
              )}

              {/* ZONE 2: Interaction Viewport + Playback Timeline */}
              <RadiationViewport
                result={result}
                comparisonResult={comparisonResult}
                projectionMode={projectionMode}
                onChangeProjectionMode={setProjectionMode}
                timelineProgress={timelineProgress}
                layers={layers}
                selectedEventId={selectedEventId}
                onSelectEvent={handleSelectEvent}
                isPlaying={isPlaying}
                lang={lang}
              />

              {/* Timeline Playback Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    disabled={result.errors.length > 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-40 whitespace-nowrap"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>
                      {isPlaying
                        ? isEn
                          ? 'Pause'
                          : 'Tạm dừng'
                        : timelineProgress > 0 && timelineProgress < 0.99
                          ? isEn
                            ? 'Resume'
                            : 'Tiếp tục'
                          : isEn
                            ? 'Play'
                            : 'Chạy'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTimeline}
                    title={isEn ? 'Reset timeline' : 'Đặt lại tiến trình'}
                    aria-label={isEn ? 'Reset timeline' : 'Đặt lại tiến trình'}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-300 hover:border-cyan-400 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Reset' : 'Đặt lại'}</span>
                  </button>
                </div>

                <div className="flex flex-1 items-center gap-3 min-w-[200px]">
                  <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {isEn ? 'Timeline' : 'Tiến trình'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={timelineProgress}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setTimelineProgress(Number(e.target.value));
                    }}
                    className="lab-range"
                  />
                  <span className="font-mono text-xs text-cyan-200 tabular-nums w-11 text-right">
                    {Math.round(timelineProgress * 100)}%
                  </span>
                </div>

                <div className="flex items-center gap-1 text-xs">
                  {[0.5, 1, 2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                        playbackSpeed === spd
                          ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                          : 'border-cyan-500/20 bg-[#040814] text-slate-400'
                      }`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
              </div>

              {/* ZONE 5: Visualization Controls (7 toggles) */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                    <Layers className="h-3.5 w-3.5 text-cyan-400" />
                    <span>{isEn ? '5. Visualization Controls' : '5. Lớp hiển thị trực quan'}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['particleTrack', isEn ? 'Particle Track' : 'Đường đi hạt'],
                        ['interactionPoints', isEn ? 'Interaction Points' : 'Điểm tương tác'],
                        ['ionizationEvents', isEn ? 'Ionization Events' : 'Sự kiện Ion hóa'],
                        ['energyDeposition', isEn ? 'Energy Deposition' : 'Truyền năng lượng'],
                        ['materialStructure', isEn ? 'Material Structure' : 'Cấu trúc vật chất'],
                        ['labels', isEn ? 'Labels' : 'Nhãn tọa độ'],
                        ['scientificAnnotations', isEn ? 'Scientific Annotations' : 'Chú giải khoa học'],
                      ] as Array<[keyof VisualizationLayerSettings, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleLayer(key)}
                        aria-pressed={layers[key]}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          layers[key]
                            ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-100'
                            : 'border-white/10 bg-[#040814] text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* ZONE 4: Quantitative Analysis Panel */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
                    <Sliders className="h-4 w-4 text-cyan-400" />
                    <span>{isEn ? '4. Quantitative Analysis & Telemetry' : '4. Phân tích Định lượng & Biểu đồ'}</span>
                  </h2>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-slate-400">{result.modelFidelity}</span>
                    <span className={`rounded border px-2 py-0.5 font-semibold ${statusTone(result.overallStatus)}`}>
                      {result.overallStatus}
                    </span>
                  </div>
                </div>

                {/* Primary Quantitative Metric Grid */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isEn ? 'Initial Energy (E₀)' : 'Năng lượng ban đầu (E₀)'}</span>
                      <span className="font-mono text-emerald-300">REFERENCE</span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-cyan-100 tabular-nums">
                      {result.deposition.initialEnergyMeV < 0.001
                        ? `${(result.deposition.initialEnergyMeV * 1e6).toFixed(3)} eV`
                        : `${result.deposition.initialEnergyMeV.toFixed(4)} MeV`}
                    </div>
                  </div>

                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isEn ? 'Remaining / Escaped' : 'Năng lượng còn lại / thoát'}</span>
                      <span className="font-mono text-cyan-300">{result.overallStatus}</span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-cyan-300 tabular-nums">
                      {result.deposition.remainingEnergyMeV.toFixed(4)} <span className="text-xs text-slate-400">MeV</span>
                    </div>
                    {comparisonResult && (
                      <div className="mt-0.5 font-mono text-[11px] text-amber-300 tabular-nums">
                        vs {comparisonResult.material.formula}: {comparisonResult.deposition.remainingEnergyMeV.toFixed(4)} MeV
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isEn ? 'Deposited Energy' : 'Năng lượng truyền vào bia'}</span>
                      <span className="font-mono text-cyan-300">{result.overallStatus}</span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-amber-300 tabular-nums">
                      {result.deposition.depositedEnergyMeV.toFixed(4)} <span className="text-xs text-slate-400">MeV</span>
                    </div>
                    {comparisonResult && (
                      <div className="mt-0.5 font-mono text-[11px] text-amber-300/80 tabular-nums">
                        vs {comparisonResult.material.formula}: {comparisonResult.deposition.depositedEnergyMeV.toFixed(4)} MeV
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {params.radiationType === 'gamma' || params.radiationType === 'neutron'
                          ? isEn
                            ? 'Attenuation I(t)/I₀'
                            : 'Suy giảm giải tích I(t)/I₀'
                          : isEn
                            ? 'CSDA Range'
                            : 'Quãng chạy CSDA'}
                      </span>
                      <span className="font-mono text-cyan-300">COMPUTED</span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-cyan-100 tabular-nums">
                      {params.radiationType === 'gamma' || params.radiationType === 'neutron'
                        ? `${(result.deposition.attenuationRatio * 100).toFixed(2)}%`
                        : result.deposition.csdaOrMfpCm < 0.1
                          ? `${(result.deposition.csdaOrMfpCm * 1e4).toFixed(1)} μm`
                          : `${result.deposition.csdaOrMfpCm.toFixed(3)} cm`}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {params.radiationType === 'gamma' || params.radiationType === 'neutron'
                        ? `μ = ${result.deposition.attenuationCoefficientCmInv.toFixed(4)} cm⁻¹ · λ = ${result.deposition.csdaOrMfpCm.toFixed(2)} cm`
                        : `${isEn ? 'Penetration' : 'Độ xuyên'}: ${result.deposition.penetrationDepthCm.toFixed(4)} cm`}
                    </div>
                  </div>

                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isEn ? 'Linear Energy Transfer (LET)' : 'LET (Truyền năng lượng tuyến tính)'}</span>
                      <span className="font-mono text-cyan-300">
                        {result.deposition.meanLetKeVUm !== null ? 'COMPUTED' : 'N/A'}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-cyan-100 tabular-nums">
                      {result.deposition.meanLetKeVUm !== null
                        ? `${result.deposition.meanLetKeVUm.toFixed(2)} keV/μm`
                        : isEn
                          ? 'Indirect (N/A)'
                          : 'Gián tiếp (N/A)'}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {result.deposition.maxLetKeVUm !== null
                        ? `${isEn ? 'Peak LET' : 'Đỉnh LET'}: ${result.deposition.maxLetKeVUm.toFixed(2)} keV/μm`
                        : isEn
                          ? 'LET applies to charged tracks'
                          : 'LET chỉ áp dụng cho hạt mang điện'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isEn ? 'Absorbed Dose (per history)' : 'Liều hấp thụ (trên 1 hạt)'}</span>
                      <span className="font-mono text-cyan-300">{result.deposition.absorbedDoseStatus}</span>
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-emerald-300 tabular-nums">
                      {result.deposition.absorbedDoseGyPerParticle !== null
                        ? `${result.deposition.absorbedDoseGyPerParticle.toExponential(3)} Gy`
                        : '—'}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      m_slab = {result.deposition.slabMassKg.toExponential(3)} kg
                    </div>
                  </div>
                </div>

                {/* Batch Monte Carlo Statistical Summary */}
                {result.batch && (
                  <div className="rounded-xl border border-cyan-400/30 bg-[#040814] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-cyan-300">
                        {isEn
                          ? `Batch Monte Carlo Statistics (N = ${result.batch.histories} histories)`
                          : `Thống kê Monte Carlo (N = ${result.batch.histories} lịch sử)`}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {result.batch.modelFidelity} · {result.batch.status}
                      </span>
                    </div>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs tabular-nums">
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isEn ? 'Total Transmitted' : 'Tổng xuyên qua'}
                        </div>
                        <div className="text-cyan-200 font-semibold">
                          {(result.batch.transmissionFraction * 100).toFixed(2)}% ({result.batch.transmittedCount}/{result.batch.histories})
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isEn ? 'Uncollided vs Analytic' : 'Không va chạm vs Giải tích'}
                        </div>
                        <div className="text-emerald-300 font-semibold">
                          {(result.batch.uncollidedTransmissionFraction * 100).toFixed(2)}% ± {(result.batch.transmissionStdErr * 100).toFixed(2)}%
                          {result.batch.analyticalTransmission !== null
                            ? ` (e⁻ᵘˣ ${(result.batch.analyticalTransmission * 100).toFixed(2)}%)`
                            : ''}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isEn ? 'Mean Deposited ± σ' : 'Năng lượng hấp thụ TB ± σ'}
                        </div>
                        <div className="text-amber-300 font-semibold">
                          {result.batch.meanDepositedMeV.toFixed(4)} ± {result.batch.stdDepositedMeV.toFixed(4)} MeV
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {isEn ? 'Batch Absorbed Dose' : 'Tổng liều hấp thụ Batch'}
                        </div>
                        <div className="text-slate-100 font-semibold">
                          {result.batch.absorbedDoseGyTotalBatch !== null
                            ? `${result.batch.absorbedDoseGyTotalBatch.toExponential(3)} Gy`
                            : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Charts */}
                <RadiationCharts
                  result={result}
                  comparisonResult={comparisonResult}
                  lang={lang}
                />

                {/* Energy Distribution & Interaction Events Ledger */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Energy Distribution */}
                  <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="text-xs font-semibold text-cyan-200">
                      {isEn ? 'Energy Distribution by Mechanism' : 'Phân bố năng lượng theo cơ chế'}
                    </div>
                    {result.deposition.distribution.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-400">
                        {isEn
                          ? 'Particle traversed the slab without discrete interaction.'
                          : 'Bức xạ xuyên thẳng qua bia mà không xảy ra biến cố tương tác.'}
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {result.deposition.distribution.map((item) => (
                          <div key={item.mechanism} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-200">
                                {isEn ? item.label.en : item.label.vi} ({item.eventCount}×)
                              </span>
                              <span className="font-mono text-cyan-300 tabular-nums">
                                {item.energyMeV.toFixed(4)} MeV ({(item.fraction * 100).toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full bg-cyan-400"
                                style={{ width: `${Math.min(100, item.fraction * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Interaction Events List */}
                  <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-cyan-200">
                        {isEn
                          ? `Interaction Events (${result.events.length})`
                          : `Chuỗi sự kiện tương tác (${result.events.length})`}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {isEn ? 'Click row to inspect' : 'Chọn dòng để soi trên 3D/2D'}
                      </span>
                    </div>
                    {result.events.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-400">
                        {isEn
                          ? 'No collision events occurred inside this slab thickness (uncollided transmission).'
                          : 'Không có va chạm nào xảy ra trong độ dày bia này (xuyên qua không va chạm).'}
                      </p>
                    ) : (
                      <div className="mt-2 max-h-52 overflow-y-auto divide-y divide-white/5 text-[11px]">
                        {result.events.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => handleSelectEvent(ev)}
                            className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left transition-colors ${
                              selectedEventId === ev.id
                                ? 'bg-cyan-400/15 text-cyan-100'
                                : 'text-slate-300 hover:bg-white/5'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                #{ev.stepIndex + 1} · {isEn ? ev.mechanismLabel.en : ev.mechanismLabel.vi}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                                x={ev.positionCm[0].toFixed(4)} cm · θ={ev.scatteringAngleDeg.toFixed(1)}°
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              <div className="text-amber-300">−{ev.energyTransferredMeV.toFixed(4)} MeV</div>
                              <div className="text-[10px] text-slate-400">
                                {ev.preEnergyMeV.toFixed(3)} → {ev.postEnergyMeV.toFixed(3)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </main>
          </div>
        )}

        {/* TAB 2: R04-A SCIENTIFIC FOUNDATION */}
        {activeTab === 'foundation' && (
          <div className="mt-5">
            <ScientificFoundationView lang={lang} />
          </div>
        )}

        {/* TAB 3: R04-D VALIDATION & BENCHMARK */}
        {activeTab === 'validation' && (
          <div className="mt-5">
            <ValidationBenchmarkView lang={lang} />
          </div>
        )}
      </div>
    </div>
  );
}
