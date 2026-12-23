import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  SkipForward,
  Trash2,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  NeuroVirology3DViewport,
  type NeuroVirologyCamPreset,
  type NeuroVirologySceneMode,
} from './NeuroVirology3DViewport';
import {
  ACTION_POTENTIAL_PRESETS,
  simulateActionPotential,
  simulateVirusKinetics,
  VIRUS_CYCLE_PRESETS,
} from './neuroVirologyEngine';
import {
  deleteNeuroVirologyRun,
  loadSavedNeuroVirologyRuns,
  saveNeuroVirologyRun,
} from './neuroVirologyStore';
import { recordEvolutionEvent } from './evolutionStore';
import type {
  ActionPotentialParams,
  ChannelBlockerType,
  SavedNeuroVirologyRun,
  VirusKineticsParams,
} from './types';

export function NeuroVirologyWorkspace() {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [subMode, setSubMode] = useState<NeuroVirologySceneMode>('virus');

  // Virus state
  const [virusParams, setVirusParams] = useState<VirusKineticsParams>(
    () => ({ ...VIRUS_CYCLE_PRESETS[0].params })
  );

  // Neuron Action Potential state
  const [neuronParams, setNeuronParams] = useState<ActionPotentialParams>(
    () => ({ ...ACTION_POTENTIAL_PRESETS[0].params })
  );

  // Playback state shared smoothly across both 3D scenes
  const [progress, setProgress] = useState<number>(0.42);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [camReq, setCamReq] = useState<{ preset: NeuroVirologyCamPreset; nonce: number } | null>(null);

  // Saved runs (LocalStorage)
  const [savedRuns, setSavedRuns] = useState<SavedNeuroVirologyRun[]>(() =>
    loadSavedNeuroVirologyRuns()
  );

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let finished = false;
      setProgress((prev) => {
        const next = prev + dt * 0.14 * speed;
        if (next >= 1) {
          finished = true;
          return 1;
        }
        return next;
      });
      if (finished) {
        setIsPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, speed]);

  useEffect(() => {
    if (subMode === 'virus' && progress >= 0.75) {
      recordEvolutionEvent('virus_lifecycle_ran');
    }
  }, [subMode, progress]);

  const virusResult = useMemo(() => simulateVirusKinetics(virusParams), [virusParams]);
  const neuronResult = useMemo(() => simulateActionPotential(neuronParams), [neuronParams]);

  const activeVirusStage = useMemo(() => {
    return (
      virusResult.stages.find(
        (s) => progress >= s.startProgress && progress <= s.endProgress
      ) ?? virusResult.stages[virusResult.stages.length - 1]
    );
  }, [virusResult, progress]);

  const activeVirusRow = useMemo(() => {
    const idx = Math.min(
      virusResult.timeline.length - 1,
      Math.max(0, Math.round(progress * (virusResult.timeline.length - 1)))
    );
    return virusResult.timeline[idx];
  }, [virusResult, progress]);

  const activeNeuronSample = useMemo(() => {
    const idx = Math.min(
      neuronResult.samples.length - 1,
      Math.max(0, Math.round(progress * (neuronResult.samples.length - 1)))
    );
    return neuronResult.samples[idx];
  }, [neuronResult, progress]);

  const handleSaveRun = () => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const run: SavedNeuroVirologyRun =
      subMode === 'virus'
        ? {
            id: `nv_${Date.now()}`,
            title: `${virusParams.cycleMode} · MOI ${virusParams.moi}`,
            kind: 'virus',
            summaryVi: `Burst hiệu dụng ${virusResult.effectiveBurstSize} virion · Đỉnh ${virusResult.peakExtracellularPFU} PFU · Sống sót ${virusResult.hostSurvivalAt90MinPct}%`,
            summaryEn: `Eff. burst ${virusResult.effectiveBurstSize} · Peak ${virusResult.peakExtracellularPFU} PFU · Host survival ${virusResult.hostSurvivalAt90MinPct}%`,
            createdAt: now,
          }
        : {
            id: `nv_${Date.now()}`,
            title: `${neuronParams.myelinated ? 'Myelin' : 'Unmyelinated'} · ${neuronParams.blocker.toUpperCase()}`,
            kind: 'neuron',
            summaryVi: `${neuronResult.fired ? `Đỉnh ${neuronResult.peakMv} mV · ${neuronResult.conductionVelocityMs} m/s` : 'Không phát xung'} · E_K ${neuronResult.nernstPotassiumMv} mV`,
            summaryEn: `${neuronResult.fired ? `Peak ${neuronResult.peakMv} mV · ${neuronResult.conductionVelocityMs} m/s` : 'Subthreshold/Blocked'} · E_K ${neuronResult.nernstPotassiumMv} mV`,
            createdAt: now,
          };
    setSavedRuns(saveNeuroVirologyRun(run));
    if (subMode === 'virus') {
      recordEvolutionEvent('virus_lifecycle_ran');
    }
  };

  // SVG builders
  const virusChartPaths = useMemo(() => {
    const W = 600;
    const H = 190;
    const padL = 44;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxPFU = Math.max(40, virusResult.peakExtracellularPFU * 1.12);

    const xOf = (t: number) => padL + (t / 90) * plotW;
    const yOfPfu = (v: number) => padT + plotH - (v / maxPFU) * plotH;
    const yOfHost = (pct: number) => padT + plotH - (pct / 100) * plotH;

    const pfuPath = virusResult.timeline
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xOf(r.timeMin).toFixed(1)} ${yOfPfu(r.extracellularPFU).toFixed(1)}`)
      .join(' ');
    const intraPath = virusResult.timeline
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xOf(r.timeMin).toFixed(1)} ${yOfPfu(r.intracellularVirions).toFixed(1)}`)
      .join(' ');
    const hostPath = virusResult.timeline
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xOf(r.timeMin).toFixed(1)} ${yOfHost(r.viableHostPct).toFixed(1)}`)
      .join(' ');

    return { W, H, padL, padR, padT, padB, plotW, plotH, maxPFU, xOf, pfuPath, intraPath, hostPath };
  }, [virusResult]);

  const neuronChartPaths = useMemo(() => {
    const W = 600;
    const H = 190;
    const padL = 44;
    const padR = 16;
    const padT = 14;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const vMin = -90;
    const vMax = 55;

    const xOf = (t: number) => padL + (t / neuronResult.durationMs) * plotW;
    const yOfV = (v: number) => padT + plotH - ((v - vMin) / (vMax - vMin)) * plotH;
    const yOfG = (g: number) => padT + plotH - (Math.min(45, g) / 45) * plotH;

    const vPath = neuronResult.samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.timeMs).toFixed(1)} ${yOfV(s.voltageMv).toFixed(1)}`)
      .join(' ');
    const gNaPath = neuronResult.samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.timeMs).toFixed(1)} ${yOfG(s.gNa).toFixed(1)}`)
      .join(' ');
    const gKPath = neuronResult.samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.timeMs).toFixed(1)} ${yOfG(s.gK).toFixed(1)}`)
      .join(' ');

    return { W, H, padL, padR, padT, padB, plotW, plotH, xOf, yOfV, vPath, gNaPath, gKPath };
  }, [neuronResult]);

  return (
    <div className="mt-4 space-y-4">
      {/* Top Sub-Mode Segmented Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#0A1224] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setSubMode('virus');
              setProgress(0.35);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              subMode === 'virus'
                ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {isEn ? 'Viral Life Cycles 3D' : 'Chu trình Xâm nhiễm Virus 3D'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setSubMode('neuron');
              setProgress(0.28);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              subMode === 'neuron'
                ? 'border border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                : 'border border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {isEn ? 'Action Potential & Synapse 3D' : 'Điện thế Hoạt động & Synapse 3D'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveRun}
          className="inline-flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 whitespace-nowrap hover:bg-emerald-500/25"
        >
          <Save className="h-3.5 w-3.5" />
          {isEn ? 'Save Run' : 'Lưu thí nghiệm'}
        </button>
      </div>

      {/* Main 12-Col Asymmetric Split Console */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): 3D Stage + Time-Series Chart */}
        <div className="space-y-4 lg:col-span-7">
          {/* 3D Viewport */}
          <div className="relative h-[480px] overflow-hidden border border-slate-800 bg-[#040814] lg:h-[520px]">
            <NeuroVirology3DViewport
              mode={subMode}
              progress={progress}
              virusCycleMode={virusParams.cycleMode}
              uvInduction={virusParams.uvInduction}
              antiviralInhibitionPct={virusParams.antiviralInhibitionPct}
              myelinated={neuronParams.myelinated}
              fired={neuronResult.fired}
              blocker={neuronParams.blocker}
              currentVoltageMv={activeNeuronSample.voltageMv}
              currentGNa={activeNeuronSample.gNa}
              currentGK={activeNeuronSample.gK}
              cameraPresetReq={camReq}
            />

            {/* Top-left clean unboxed telemetry */}
            <div className="pointer-events-none absolute left-3 top-3 bg-[#040814]/88 px-3 py-2 text-[11px] font-mono tabular-nums text-slate-200 border border-slate-800/80">
              {subMode === 'virus' ? (
                <div className="space-y-0.5">
                  <div className="text-emerald-300">
                    {isEn ? activeVirusStage.titleEn : activeVirusStage.titleVi}
                  </div>
                  <div className="text-slate-400">
                    t = {activeVirusRow.timeMin} min · PFU {activeVirusRow.extracellularPFU} ·{' '}
                    {isEn ? 'Host' : 'Vật chủ'} {activeVirusRow.viableHostPct}%
                  </div>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div className="text-cyan-300">
                    Vₘ = {activeNeuronSample.voltageMv.toFixed(1)} mV ·{' '}
                    {activeNeuronSample.phase.toUpperCase()}
                  </div>
                  <div className="text-slate-400">
                    t = {activeNeuronSample.timeMs.toFixed(1)} ms · gNa{' '}
                    {activeNeuronSample.gNa.toFixed(1)} · gK {activeNeuronSample.gK.toFixed(1)} mS/cm²
                  </div>
                </div>
              )}
            </div>

            {/* Collapsible Bottom Control Dock */}
            <div className="absolute bottom-3 left-1/2 z-20 w-[94%] max-w-[660px] -translate-x-1/2">
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setDockCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1 border border-b-0 border-slate-700 bg-[#0A1224]/95 px-3 py-1 text-[11px] font-mono text-slate-300 hover:text-white"
                >
                  {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {dockCollapsed
                    ? isEn ? 'Show Controls' : 'Hiện điều khiển'
                    : isEn ? 'Hide Controls' : 'Thu gọn thanh'}
                </button>
              </div>

              {!dockCollapsed && (
                <div className="border border-slate-700/90 bg-[#0A1224]/95 px-3 py-2.5 text-xs text-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (progress >= 0.99) setProgress(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="inline-flex items-center gap-1 border border-emerald-500/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-200 whitespace-nowrap hover:bg-emerald-500/30"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {isPlaying ? (isEn ? 'Pause' : 'Tạm dừng') : (isEn ? 'Play' : 'Chạy')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setProgress((p) => Math.min(1, p + 0.18));
                        }}
                        className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500"
                        title={isEn ? 'Step forward' : 'Tiến một bước'}
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setProgress(0);
                        }}
                        className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500"
                        title={isEn ? 'Reset' : 'Đặt lại'}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      {[0.5, 1, 2].map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setSpeed(sp)}
                          className={`px-2 py-0.5 border ${
                            speed === sp
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {sp}×
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 text-[11px]">
                      {(
                        [
                          { id: 'overview', vi: 'Toàn cảnh', en: 'Overview' },
                          { id: 'closeup', vi: 'Cận cảnh', en: 'Closeup' },
                          {
                            id: 'synapse',
                            vi: subMode === 'virus' ? 'Bào tương' : 'Synapse',
                            en: subMode === 'virus' ? 'Cytoplasm' : 'Synapse',
                          },
                        ] as const
                      ).map((cam) => (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() =>
                            setCamReq((prev) => ({
                              preset: cam.id,
                              nonce: (prev?.nonce ?? 0) + 1,
                            }))
                          }
                          className="border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300 whitespace-nowrap hover:border-slate-500"
                        >
                          {isEn ? cam.en : cam.vi}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(progress * 100)}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setProgress(Number(e.target.value) / 100);
                      }}
                      className="h-1.5 w-full accent-emerald-400"
                    />
                    <span className="w-12 text-right font-mono tabular-nums text-[11px] text-slate-300">
                      {Math.round(progress * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Synchronized Time-Series Chart Below 3D Stage */}
          {subMode === 'virus' ? (
            <div className="border border-slate-800 bg-[#0A1224] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  {isEn
                    ? 'One-Step Viral Growth Curve (0 – 90 min)'
                    : 'Đường cong Sinh trưởng Một bước của Virus (0 – 90 phút)'}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                  <span className="text-cyan-300">― {isEn ? 'Extracellular PFU' : 'Hạt phóng thích (PFU)'}</span>
                  <span className="text-amber-300">--- {isEn ? 'Intracellular Assembly' : 'Lắp ráp nội bào'}</span>
                  <span className="text-emerald-300">― {isEn ? 'Host Viability %' : 'Tế bào chủ sống %'}</span>
                </div>
              </div>

              <svg viewBox={`0 0 ${virusChartPaths.W} ${virusChartPaths.H}`} className="w-full">
                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = virusChartPaths.padT + virusChartPaths.plotH * (1 - frac);
                  return (
                    <g key={frac}>
                      <line
                        x1={virusChartPaths.padL}
                        x2={virusChartPaths.W - virusChartPaths.padR}
                        y1={y}
                        y2={y}
                        stroke="#1E293B"
                        strokeDasharray="2 3"
                      />
                      <text
                        x={virusChartPaths.padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 font-mono text-[9px]"
                      >
                        {Math.round(frac * virusChartPaths.maxPFU)}
                      </text>
                    </g>
                  );
                })}
                {[0, 15, 30, 45, 60, 75, 90].map((t) => (
                  <text
                    key={t}
                    x={virusChartPaths.xOf(t)}
                    y={virusChartPaths.H - 6}
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[9px]"
                  >
                    {t}m
                  </text>
                ))}

                {/* Curves */}
                <path d={virusChartPaths.hostPath} fill="none" stroke="#10B981" strokeWidth={1.6} opacity={0.85} />
                <path d={virusChartPaths.intraPath} fill="none" stroke="#F59E0B" strokeWidth={1.8} strokeDasharray="4 3" />
                <path d={virusChartPaths.pfuPath} fill="none" stroke="#22D3EE" strokeWidth={2.4} />

                {/* Live cursor */}
                <line
                  x1={virusChartPaths.xOf(activeVirusRow.timeMin)}
                  x2={virusChartPaths.xOf(activeVirusRow.timeMin)}
                  y1={virusChartPaths.padT}
                  y2={virusChartPaths.padT + virusChartPaths.plotH}
                  stroke="#E2E8F0"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
              </svg>
            </div>
          ) : (
            <div className="border border-slate-800 bg-[#0A1224] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  {isEn
                    ? 'Hodgkin–Huxley Membrane Potential Vₘ(t) & Ion Conductances'
                    : 'Đồ thị Điện thế Màng Vₘ(t) & Độ dẫn Ion (Hodgkin–Huxley)'}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                  <span className="text-emerald-300">― Vₘ (mV)</span>
                  <span className="text-cyan-300">― gNa (mS/cm²)</span>
                  <span className="text-amber-300">― gK (mS/cm²)</span>
                </div>
              </div>

              <svg viewBox={`0 0 ${neuronChartPaths.W} ${neuronChartPaths.H}`} className="w-full">
                {[-80, -55, -20, 0, 40].map((mv) => {
                  const y = neuronChartPaths.yOfV(mv);
                  return (
                    <g key={mv}>
                      <line
                        x1={neuronChartPaths.padL}
                        x2={neuronChartPaths.W - neuronChartPaths.padR}
                        y1={y}
                        y2={y}
                        stroke={mv === -55 ? '#F59E0B' : '#1E293B'}
                        strokeOpacity={mv === -55 ? 0.55 : 1}
                        strokeDasharray={mv === -55 ? '4 4' : '2 3'}
                      />
                      <text
                        x={neuronChartPaths.padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 font-mono text-[9px]"
                      >
                        {mv}
                      </text>
                    </g>
                  );
                })}
                {[0, 3, 6, 9, 12, 15].map((t) => (
                  <text
                    key={t}
                    x={neuronChartPaths.xOf(t)}
                    y={neuronChartPaths.H - 6}
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[9px]"
                  >
                    {t}ms
                  </text>
                ))}

                <path d={neuronChartPaths.gNaPath} fill="none" stroke="#06B6D4" strokeWidth={1.6} opacity={0.85} />
                <path d={neuronChartPaths.gKPath} fill="none" stroke="#F59E0B" strokeWidth={1.6} opacity={0.85} />
                <path d={neuronChartPaths.vPath} fill="none" stroke="#10B981" strokeWidth={2.5} />

                <line
                  x1={neuronChartPaths.xOf(activeNeuronSample.timeMs)}
                  x2={neuronChartPaths.xOf(activeNeuronSample.timeMs)}
                  y1={neuronChartPaths.padT}
                  y2={neuronChartPaths.padT + neuronChartPaths.plotH}
                  stroke="#E2E8F0"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
              </svg>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): Parameters, Quantitative Telemetry & Saved Runs */}
        <div className="space-y-4 lg:col-span-5">
          {subMode === 'virus' ? (
            <>
              {/* Virus Controls */}
              <div className="border border-slate-800 bg-[#0A1224] p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    {isEn ? 'Viral Life Cycle Model' : 'Mô hình Chu trình Nhân lên của Virus'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {isEn
                      ? 'Switch between Lytic burst, Lysogenic prophage integration, and Enveloped budding.'
                      : 'Chọn chu trình Tan (Phage T4), Tiềm tan (Lambda + cảm ứng UV) hoặc Virus có màng bọc.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {VIRUS_CYCLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setVirusParams({ ...preset.params });
                        setProgress(0.32);
                      }}
                      className={`w-full border px-3 py-2 text-left text-xs transition-colors ${
                        virusParams.cycleMode === preset.mode
                          ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
                          : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-medium">{isEn ? preset.titleEn : preset.titleVi}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {isEn ? preset.noteEn : preset.noteVi}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="block text-xs text-slate-300">
                    <div className="flex justify-between font-mono tabular-nums">
                      <span>MOI</span>
                      <span className="text-cyan-300">{virusParams.moi.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={8}
                      step={0.2}
                      value={virusParams.moi}
                      onChange={(e) =>
                        setVirusParams((p) => ({ ...p, moi: Number(e.target.value) }))
                      }
                      className="mt-1.5 h-1.5 w-full accent-cyan-400"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    <div className="flex justify-between font-mono tabular-nums">
                      <span>{isEn ? 'Burst Size' : 'Hệ số nhân'}</span>
                      <span className="text-emerald-300">{virusParams.burstSize}</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={300}
                      step={10}
                      value={virusParams.burstSize}
                      onChange={(e) =>
                        setVirusParams((p) => ({ ...p, burstSize: Number(e.target.value) }))
                      }
                      className="mt-1.5 h-1.5 w-full accent-emerald-400"
                    />
                  </label>
                </div>

                <label className="block text-xs text-slate-300">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>{isEn ? 'Antiviral / Protease Inhibitor' : 'Thuốc ức chế Enzyme Virus'}</span>
                    <span className="text-amber-300">{virusParams.antiviralInhibitionPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={90}
                    step={5}
                    value={virusParams.antiviralInhibitionPct}
                    onChange={(e) =>
                      setVirusParams((p) => ({ ...p, antiviralInhibitionPct: Number(e.target.value) }))
                    }
                    className="mt-1.5 h-1.5 w-full accent-amber-400"
                  />
                </label>

                {virusParams.cycleMode === 'phage_lysogenic' && (
                  <label className="flex items-center justify-between border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-200 cursor-pointer">
                    <span>
                      {isEn
                        ? 'UV / Stress Prophage Induction (RecA switch)'
                        : 'Chiếu tia UV / Stress cảm ứng Prophage chuyển sang Tan'}
                    </span>
                    <input
                      type="checkbox"
                      checked={virusParams.uvInduction}
                      onChange={(e) =>
                        setVirusParams((p) => ({ ...p, uvInduction: e.target.checked }))
                      }
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>
                )}

                {/* 3 KPI Telemetry Cards */}
                <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-3">
                  <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[11px] text-slate-400">{isEn ? 'Eff. Burst' : 'Virion tạo ra'}</div>
                    <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-emerald-300">
                      {virusResult.effectiveBurstSize}
                    </div>
                  </div>
                  <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[11px] text-slate-400">{isEn ? 'Peak PFU' : 'Đỉnh PFU'}</div>
                    <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-cyan-300">
                      {virusResult.peakExtracellularPFU}
                    </div>
                  </div>
                  <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[11px] text-slate-400">{isEn ? 'Host Survival' : 'Vật chủ sống'}</div>
                    <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-amber-300">
                      {virusResult.hostSurvivalAt90MinPct}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Stage Stepper */}
              <div className="border border-slate-800 bg-[#0A1224] p-4 space-y-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  {isEn ? 'Stage-by-Stage Mechanism' : 'Diễn biến từng giai đoạn xâm nhiễm'}
                </h3>
                <div className="space-y-1.5">
                  {virusResult.stages.map((st) => {
                    const active = st.id === activeVirusStage.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setProgress((st.startProgress + st.endProgress) * 0.5);
                        }}
                        className={`w-full border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-slate-100'
                            : 'border-slate-800/90 bg-slate-900/40 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-medium text-slate-200">
                          {isEn ? st.titleEn : st.titleVi}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed">
                          {isEn ? st.detailEn : st.detailVi}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Neuron Hodgkin-Huxley Controls */}
              <div className="border border-slate-800 bg-[#0A1224] p-4 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {isEn ? 'Hodgkin–Huxley Excitability Console' : 'Bảng Tham số Điện thế & Kênh Ion'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {isEn
                        ? 'Test All-or-None threshold, Myelin saltatory conduction, and neurotoxins.'
                        : 'Khảo sát quy luật Tất cả hoặc Không, bao Myelin và chất chẹn kênh Na⁺/K⁺.'}
                    </p>
                  </div>
                  <Activity className="h-4 w-4 shrink-0 text-cyan-400" />
                </div>

                {/* Quick presets */}
                <div className="flex flex-wrap gap-1.5">
                  {ACTION_POTENTIAL_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        setNeuronParams({ ...pr.params });
                        setProgress(0.32);
                      }}
                      className="border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400/60"
                    >
                      {isEn ? pr.titleEn : pr.titleVi}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <label className="block text-xs text-slate-300">
                    <div className="flex justify-between font-mono tabular-nums">
                      <span>{isEn ? 'Stimulus Current I_stim' : 'Dòng kích thích I_stim'}</span>
                      <span className="text-cyan-300">{neuronParams.stimulusUaCm2.toFixed(1)} µA/cm²</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      step={0.5}
                      value={neuronParams.stimulusUaCm2}
                      onChange={(e) =>
                        setNeuronParams((p) => ({ ...p, stimulusUaCm2: Number(e.target.value) }))
                      }
                      className="mt-1.5 h-1.5 w-full accent-cyan-400"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs text-slate-300">
                      <div className="flex justify-between font-mono tabular-nums">
                        <span>{isEn ? 'Axon Diameter' : 'Đường kính sợi'}</span>
                        <span className="text-emerald-300">{neuronParams.axonDiameterUm} µm</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={20}
                        step={1}
                        value={neuronParams.axonDiameterUm}
                        onChange={(e) =>
                          setNeuronParams((p) => ({ ...p, axonDiameterUm: Number(e.target.value) }))
                        }
                        className="mt-1.5 h-1.5 w-full accent-emerald-400"
                      />
                    </label>

                    <label className="block text-xs text-slate-300">
                      <div className="flex justify-between font-mono tabular-nums">
                        <span>[K⁺] ngoài màng</span>
                        <span className="text-amber-300">
                          {neuronParams.extracellularPotassiumMm.toFixed(1)} mM
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2.5}
                        max={12.0}
                        step={0.5}
                        value={neuronParams.extracellularPotassiumMm}
                        onChange={(e) =>
                          setNeuronParams((p) => ({
                            ...p,
                            extracellularPotassiumMm: Number(e.target.value),
                          }))
                        }
                        className="mt-1.5 h-1.5 w-full accent-amber-400"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center justify-between border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-200 cursor-pointer">
                      <span>{isEn ? 'Myelin Sheath' : 'Bao Myelin (Nhảy cóc)'}</span>
                      <input
                        type="checkbox"
                        checked={neuronParams.myelinated}
                        onChange={(e) =>
                          setNeuronParams((p) => ({ ...p, myelinated: e.target.checked }))
                        }
                        className="h-4 w-4 accent-cyan-400"
                      />
                    </label>

                    <select
                      value={neuronParams.blocker}
                      onChange={(e) =>
                        setNeuronParams((p) => ({
                          ...p,
                          blocker: e.target.value as ChannelBlockerType,
                        }))
                      }
                      className="border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100"
                    >
                      <option value="none">{isEn ? 'No Blocker (Normal)' : 'Bình thường (Không chẹn)'}</option>
                      <option value="ttx">TTX ({isEn ? 'Blocks Na⁺' : 'Khóa kênh Na⁺'})</option>
                      <option value="tea">TEA ({isEn ? 'Blocks K⁺' : 'Khóa kênh K⁺'})</option>
                      <option value="lidocaine">Lidocaine ({isEn ? 'Partial Na⁺ block' : 'Gây tê cục bộ'})</option>
                    </select>
                  </div>
                </div>

                {/* Live Quantitative Telemetry */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-4">
                  <div className="border border-slate-800 bg-slate-900/50 p-2">
                    <div className="text-[10px] text-slate-400">V_rest</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                      {neuronResult.restingPotentialMv} mV
                    </div>
                  </div>
                  <div className="border border-slate-800 bg-slate-900/50 p-2">
                    <div className="text-[10px] text-slate-400">V_peak</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-emerald-300">
                      {neuronResult.peakMv > 0 ? `+${neuronResult.peakMv}` : neuronResult.peakMv} mV
                    </div>
                  </div>
                  <div className="border border-slate-800 bg-slate-900/50 p-2">
                    <div className="text-[10px] text-slate-400">{isEn ? 'Velocity' : 'Tốc độ'}</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-cyan-300">
                      {neuronResult.conductionVelocityMs} m/s
                    </div>
                  </div>
                  <div className="border border-slate-800 bg-slate-900/50 p-2">
                    <div className="text-[10px] text-slate-400">Synapse</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-violet-300">
                      {neuronResult.synapticVesicleReleasePct}%
                    </div>
                  </div>
                </div>

                {/* Gating readout m, h, n */}
                <div className="border border-slate-800 bg-slate-900/50 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[11px] text-slate-300">
                    <span>m (Na⁺ act): {activeNeuronSample.mGate.toFixed(3)}</span>
                    <span>h (Na⁺ inact): {activeNeuronSample.hGate.toFixed(3)}</span>
                    <span>n (K⁺ act): {activeNeuronSample.nGate.toFixed(3)}</span>
                    <span>E_K: {neuronResult.nernstPotassiumMv} mV</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {isEn ? neuronResult.summaryEn : neuronResult.summaryVi}
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Saved Runs Log (LocalStorage) */}
          <div className="border border-slate-800 bg-[#0A1224] p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {isEn ? 'Saved Experiments (Local Browser)' : 'Nhật ký Thí nghiệm đã lưu'}
              </h3>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {savedRuns.length}
              </span>
            </div>
            {savedRuns.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isEn
                  ? 'Click "Save Run" above to store virus kinetics or action potential runs.'
                  : 'Nhấn "Lưu thí nghiệm" để ghi lại cấu hình Virus hoặc Điện thế hoạt động.'}
              </p>
            ) : (
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {savedRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-start justify-between gap-2 border border-slate-800 bg-slate-900/50 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[11px] text-emerald-300">
                        {run.title} · {run.createdAt}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {isEn ? run.summaryEn : run.summaryVi}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSavedRuns(deleteNeuroVirologyRun(run.id))}
                      className="shrink-0 p-1 text-slate-500 hover:text-rose-400"
                      title={isEn ? 'Delete' : 'Xóa'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
