import { useEffect, useMemo, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  DEFAULT_FUNGI_ENV,
  DEFAULT_FUNGI_TRAITS,
  FUNGI_LIFECYCLE_STAGES,
  FUNGI_PRESETS,
  FUNGI_ZOOM_LEVELS,
  type FungiEnvironmentParams,
  type FungiMorphTraits,
  type FungiZoomLevel,
} from './fungiCatalog';
import { computeFungiState } from './fungiEngine';
import { Fungi25DViewport } from './Fungi25DViewport';
import {
  FungiInspectorPanels,
  type FungiInspectorTab,
} from './FungiInspectorPanels';

interface FungiWorkspaceProps {
  onGoToEvolution: () => void;
}

export function FungiWorkspace({ onGoToEvolution }: FungiWorkspaceProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [zoomLevel, setZoomLevel] = useState<FungiZoomLevel>('macro');
  const [selectedPartId, setSelectedPartId] = useState<string>('pileus');
  const [inspectorTab, setInspectorTab] = useState<FungiInspectorTab>('anatomy');
  const [env, setEnv] = useState<FungiEnvironmentParams>(DEFAULT_FUNGI_ENV);
  const [traits, setTraits] = useState<FungiMorphTraits>(DEFAULT_FUNGI_TRAITS);
  const [activePresetId, setActivePresetId] = useState<string>('optimal');
  const [progress, setProgress] = useState<number>(0.78);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const computed = useMemo(() => computeFungiState(env, progress), [env, progress]);

  // Smooth playback loop across the 8 lifecycle stages
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let done = false;
      const speedFactor = 0.055 + (computed.growthRatePct / 100) * 0.09;
      setProgress((prev) => {
        const next = prev + dt * speedFactor;
        if (next >= 1) {
          done = true;
          return 1;
        }
        return next;
      });
      if (done) {
        setIsPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, computed.growthRatePct]);

  const handleSelectZoom = (nextZoom: FungiZoomLevel) => {
    setZoomLevel(nextZoom);
    const meta = FUNGI_ZOOM_LEVELS.find((z) => z.id === nextZoom);
    if (meta) {
      setSelectedPartId(meta.defaultPartId);
    }
    setInspectorTab('anatomy');
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = FUNGI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setEnv({ ...preset.params });
    setInspectorTab('environment');
  };

  const handleEnvChange = (next: FungiEnvironmentParams) => {
    setActivePresetId('custom');
    setEnv(next);
  };

  const handleStepStage = () => {
    const nextIdx = computed.stage.index % FUNGI_LIFECYCLE_STAGES.length;
    const nextStage = FUNGI_LIFECYCLE_STAGES[nextIdx];
    setProgress(Number((nextStage.startProgress + 0.04).toFixed(3)));
    setIsPlaying(false);
  };

  return (
    <div className="mt-4 space-y-4">
      {/* Compact Header & Environmental Preset Ribbon */}
      <div className="rounded-xl border border-slate-800 bg-[#0A1224] px-5 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400">
              <span>{isEn ? 'Mycology & Morphogenesis (2.5D)' : 'Nấm học & Sinh trưởng (2.5D)'}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <button
                type="button"
                onClick={onGoToEvolution}
                className="text-slate-400 underline underline-offset-2 transition-colors hover:text-emerald-300"
              >
                {isEn ? '5/5 Evolution unlocked' : 'Đã mở khóa 5/5 Evolution'}
              </button>
            </div>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-100">
              {isEn
                ? 'Basidiomycete Structure & Growth Lab'
                : 'Cấu tạo & Sinh trưởng Nấm đảm tiêu biểu'}
            </h2>
          </div>

          {/* Preset Quick Scenario Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {FUNGI_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  title={isEn ? preset.descriptionEn : preset.descriptionVi}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-400 bg-emerald-500 text-[#040814] font-semibold'
                      : 'border-slate-800 bg-[#050a16] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-100'
                  }`}
                >
                  {isEn ? preset.labelEn : preset.labelVi}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Asymmetric Split Console */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* Left: 4-Level Zoom Bar + 2.5D Viewport + 8-Stage Lifecycle Timeline */}
        <div className="xl:col-span-8 space-y-3">
          {/* Zoom Level Bar */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {FUNGI_ZOOM_LEVELS.map((z) => {
              const active = zoomLevel === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => handleSelectZoom(z.id)}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-emerald-400/80 bg-[#0d2224] text-slate-100'
                      : 'border-slate-800 bg-[#0A1224] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-medium truncate">
                    {isEn ? z.labelEn : z.labelVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] tabular-nums text-cyan-300/80">
                    {z.scaleLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive 2.5D Anatomy Viewport */}
          <Fungi25DViewport
            zoomLevel={zoomLevel}
            env={env}
            traits={traits}
            computed={computed}
            progress={progress}
            selectedPartId={selectedPartId}
            onSelectPart={(pid) => {
              setSelectedPartId(pid);
              setInspectorTab('anatomy');
            }}
            isEn={isEn}
          />

          {/* 8-Stage Lifecycle Playback Timeline */}
          <div className="rounded-xl border border-slate-800 bg-[#0A1224] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-200">
                  {isEn ? computed.stage.titleEn : computed.stage.titleVi}
                  <span className="ml-2 font-mono text-[11px] text-cyan-300">
                    ({computed.stage.ploidyLabel})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {isEn ? computed.stage.summaryEn : computed.stage.summaryVi}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (progress >= 0.99) setProgress(0);
                    setIsPlaying((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#040814] transition-colors hover:bg-emerald-400 whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? (isEn ? 'Pause' : 'Tạm dừng') : isEn ? 'Play' : 'Chạy'}
                </button>
                <button
                  type="button"
                  onClick={handleStepStage}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#050a16] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-emerald-500/40"
                  title={isEn ? 'Next stage' : 'Giai đoạn kế'}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setProgress(0.05);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#050a16] px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-600"
                  title={isEn ? 'Reset timeline' : 'Đặt lại vòng đời'}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Scrubber */}
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={progress}
              onChange={(e) => {
                setIsPlaying(false);
                setProgress(Number(e.target.value));
              }}
              aria-label={isEn ? 'Lifecycle timeline progress' : 'Tiến trình vòng đời nấm'}
              className="w-full accent-emerald-400"
            />

            {/* 8-Stage Quick Markers */}
            <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
              {FUNGI_LIFECYCLE_STAGES.map((st) => {
                const active = computed.stage.index === st.index;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(Number((st.startProgress + 0.05).toFixed(3)));
                    }}
                    className={`rounded-md border px-1.5 py-1 text-center font-mono text-[10px] tabular-nums transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-[#050a16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div>{st.index}</div>
                    <div className="text-[9px] text-slate-500">{st.ploidyLabel}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: 3-Tab Scientific Inspector */}
        <div className="xl:col-span-4">
          <FungiInspectorPanels
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            zoomLevel={zoomLevel}
            selectedPartId={selectedPartId}
            onSelectPart={setSelectedPartId}
            env={env}
            onChangeEnv={handleEnvChange}
            traits={traits}
            onChangeTraits={setTraits}
            computed={computed}
            isEn={isEn}
          />
        </div>
      </div>
    </div>
  );
}
