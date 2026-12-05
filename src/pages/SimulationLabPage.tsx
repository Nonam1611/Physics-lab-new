import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  GitCompareArrows,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { MODELS_CATALOG } from '../data/catalog';
import { useI18n } from '../i18n/translations';
import { clampCustomParamValue, getDefaultParams, getSimDefinition, resolveModelId } from '../physics/models';
import { getSampleValue } from '../physics/solvers';
import { QuantityItem } from '../physics/types';
import { recordRecentModel, saveNotebookEntry } from '../store/notebookStore';
import { reportSimulationTelemetry } from '../alpha/telemetryClient';
import { SimulationStage } from '../components/SimulationStage';
import { SynchronizedChart } from '../components/SynchronizedChart';

interface SimulationLabPageProps {
  modelId: string;
  onNavigate: (path: string) => void;
}

type InspectorTab = 'equations' | 'checks' | 'graphs' | 'table';

export function SimulationLabPage({ modelId, onNavigate }: SimulationLabPageProps) {
  const { lang, t } = useI18n();
  const canonicalId = resolveModelId(modelId);
  const catalogItem =
    MODELS_CATALOG.find((m) => m.id === canonicalId) || MODELS_CATALOG[0];
  const simDef = useMemo(() => getSimDefinition(catalogItem.id), [catalogItem.id]);

  const [paramsState, setParamsState] = useState<{
    modelId: string;
    values: Record<string, number>;
  }>(() => ({
    modelId: catalogItem.id,
    values: getDefaultParams(simDef),
  }));
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [activeScenario, setActiveScenario] = useState<'A' | 'B'>('A');
  const [paramsBState, setParamsBState] = useState<{
    modelId: string;
    values: Record<string, number>;
  }>(() => ({
    modelId: '',
    values: {},
  }));
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [sampleIdx, setSampleIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speedMul, setSpeedMul] = useState(1);
  const [showVectors, setShowVectors] = useState(true);
  const [showComponents, setShowComponents] = useState(true);
  const [showTrail, setShowTrail] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>('equations');
  const [savedToast, setSavedToast] = useState(false);

  // Synchronously resolve parameters for the active model so switching models
  // never computes one frame with another model's parameter keys.
  const effectiveParams = useMemo(
    () =>
      paramsState.modelId === catalogItem.id
        ? paramsState.values
        : getDefaultParams(simDef),
    [paramsState, catalogItem.id, simDef]
  );

  const effectiveParamsB = useMemo(
    () =>
      paramsBState.modelId === catalogItem.id
        ? paramsBState.values
        : getDefaultParams(simDef),
    [paramsBState, catalogItem.id, simDef]
  );

  const editingScenario: 'A' | 'B' = compareEnabled ? activeScenario : 'A';
  const activeEditParams = editingScenario === 'B' ? effectiveParamsB : effectiveParams;

  const setActiveEditParam = (key: string, val: number) => {
    if (editingScenario === 'B') {
      setParamsBState((prev) => ({
        modelId: catalogItem.id,
        values: {
          ...(prev.modelId === catalogItem.id ? prev.values : getDefaultParams(simDef)),
          [key]: val,
        },
      }));
    } else {
      setParamsState((prev) => ({
        modelId: catalogItem.id,
        values: {
          ...(prev.modelId === catalogItem.id ? prev.values : getDefaultParams(simDef)),
          [key]: val,
        },
      }));
    }
  };

  // Reset state when switching model
  useEffect(() => {
    setParamsState({
      modelId: catalogItem.id,
      values: getDefaultParams(simDef),
    });
    setCompareEnabled(false);
    setActiveScenario('A');
    setParamsBState({ modelId: '', values: {} });
    setDraftInputs({});
    setSampleIdx(0);
    setPlaying(true);
    setSavedToast(false);
    recordRecentModel(catalogItem.id);
  }, [catalogItem.id, simDef]);

  const { output, computeMs } = useMemo(() => {
    const t0 = performance.now();
    const out = simDef.compute(effectiveParams);
    return { output: out, computeMs: performance.now() - t0 };
  }, [simDef, effectiveParams]);

  const outputB = useMemo(() => {
    if (!compareEnabled) return null;
    return simDef.compute(effectiveParamsB);
  }, [compareEnabled, simDef, effectiveParamsB]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      reportSimulationTelemetry({
        modelId: catalogItem.id,
        params: effectiveParams,
        durationMs: computeMs,
        output,
        lang,
      });
    }, 850);
    return () => window.clearTimeout(timer);
  }, [catalogItem.id, effectiveParams, computeMs, output, lang]);

  const totalSamples = output.samples.length;
  const effectiveSampleIdx =
    paramsState.modelId === catalogItem.id
      ? Math.max(0, Math.min(sampleIdx, totalSamples - 1))
      : 0;

  const currentSample = output.samples[effectiveSampleIdx] || output.samples[0];

  const effectiveSampleIdxB = useMemo(() => {
    if (!outputB || !outputB.samples.length) return 0;
    const tTarget = currentSample?.t ?? 0;
    let best = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < outputB.samples.length; i++) {
      const d = Math.abs(outputB.samples[i].t - tTarget);
      if (d < bestDiff) {
        bestDiff = d;
        best = i;
      }
    }
    return best;
  }, [outputB, currentSample]);

  useEffect(() => {
    if (sampleIdx >= totalSamples) {
      setSampleIdx(Math.max(0, totalSamples - 1));
    }
  }, [totalSamples, sampleIdx]);

  // Animation loop synchronized to physical simulation duration
  useEffect(() => {
    if (!playing || totalSamples <= 1) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const stepTime = (output.duration / Math.max(1, totalSamples - 1)) / speedMul;

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      acc += dt;
      if (acc >= stepTime) {
        const adv = Math.max(1, Math.floor(acc / Math.max(0.005, stepTime)));
        acc = 0;
        setSampleIdx((prev) => {
          const next = prev + adv;
          return next >= totalSamples ? 0 : next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, totalSamples, output.duration, speedMul]);

  // Keyboard shortcuts for lab controls (Space play/pause, R reset, Left/Right step)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setSampleIdx(0);
        setPlaying(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setSampleIdx((i) => (i + 1) % Math.max(1, totalSamples));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setSampleIdx((i) => (i - 1 + Math.max(1, totalSamples)) % Math.max(1, totalSamples));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalSamples]);

  const toggleCompare = () => {
    setDraftInputs({});
    if (!compareEnabled) {
      if (paramsBState.modelId !== catalogItem.id) {
        const seedB =
          simDef.presets.length > 1
            ? { ...getDefaultParams(simDef), ...simDef.presets[1].params }
            : { ...effectiveParams };
        setParamsBState({ modelId: catalogItem.id, values: seedB });
      }
      setCompareEnabled(true);
      setActiveScenario('B');
    } else {
      setCompareEnabled(false);
      setActiveScenario('A');
    }
  };

  const handleCloneAToB = () => {
    setDraftInputs({});
    setParamsBState({ modelId: catalogItem.id, values: { ...effectiveParams } });
  };

  const handleSwapAB = () => {
    setDraftInputs({});
    const copyA = { ...effectiveParams };
    const copyB = { ...effectiveParamsB };
    setParamsState({ modelId: catalogItem.id, values: copyB });
    setParamsBState({ modelId: catalogItem.id, values: copyA });
  };

  const handleSaveNote = () => {
    const summaryText = output.summary
      .map(
        (m) =>
          `${lang === 'en' ? m.labelEn : m.label}: ${m.value.toFixed(m.digits ?? 2)} ${m.unit}`
      )
      .join(' · ');
    saveNotebookEntry({
      modelId: catalogItem.id,
      modelName: lang === 'en' ? catalogItem.nameEn : catalogItem.name,
      title: `${catalogItem.index}. ${lang === 'en' ? catalogItem.nameEn : catalogItem.name}`,
      note: summaryText || (lang === 'en' ? catalogItem.taglineEn : catalogItem.tagline),
      params: { ...effectiveParams },
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleExportCsv = () => {
    const header = simDef.table.map((c) => `${c.label} (${c.unit})`).join(',');
    const rows = output.samples.map((s) =>
      simDef.table
        .map((c) => getSampleValue(s, c.key).toFixed(c.digits))
        .join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${catalogItem.id}_data.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const title = lang === 'en' ? catalogItem.nameEn : catalogItem.name;
  const cat = lang === 'en' ? catalogItem.categoryEn : catalogItem.category;
  const blurb = lang === 'en' ? catalogItem.blurbEn : catalogItem.blurb;

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 sm:px-8">
      {/* Header & Model Switcher */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/#models');
              }}
              className="hover:text-foreground"
            >
              {t('nav.models')}
            </a>
            <span aria-hidden="true">/</span>
            <span className="font-mono tabular">{catalogItem.index}</span>
            <span aria-hidden="true">·</span>
            <span>{cat}</span>
          </div>
          <h1 className="mt-2 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-medium leading-tight text-foreground">
            {title}
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
            {blurb}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Select physics model"
            value={catalogItem.id}
            onChange={(e) => onNavigate(`/sims/${e.target.value}`)}
            className="max-w-[260px] rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:border-foreground focus:outline-none"
          >
            {MODELS_CATALOG.map((m) => (
              <option key={m.id} value={m.id}>
                {m.index}. {lang === 'en' ? m.nameEn : m.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={toggleCompare}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              compareEnabled
                ? 'border-lab-normal bg-lab-normal text-white'
                : 'border-border bg-card text-foreground hover:bg-secondary'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span>{compareEnabled ? t('sim.compareActive') : t('sim.compare')}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveNote}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
          >
            {savedToast ? (
              <>
                <Check className="h-3.5 w-3.5 text-lab-normal" />
                <span>{t('sim.saved')}</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{t('sim.saveNotebook')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Two-Zone Simulation Lab */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.22fr_0.78fr]">
        {/* Left Zone: Interactive Descartes Stage + Transport + Controls */}
        <div className="flex flex-col gap-4">
          <div className="grid-paper rounded-2xl border border-border bg-lab-paper p-3">
            <div className="overflow-hidden rounded-xl bg-white">
              <SimulationStage
                visualMode={simDef.visualMode}
                output={output}
                sampleIdx={effectiveSampleIdx}
                params={effectiveParams}
                showVectors={showVectors}
                showComponents={showComponents}
                showTrail={showTrail}
                showGrid={showGrid}
                accent={catalogItem.accent}
                compareOutput={outputB}
                compareSampleIdx={effectiveSampleIdxB}
              />
            </div>

            {/* Playback & Layer Toolbar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-medium text-background transition-colors hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{playing ? t('sim.pause') : t('sim.play')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setSampleIdx((i) => (i + 1) % totalSamples);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
                >
                  <StepForward className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('sim.step')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSampleIdx(0);
                    setPlaying(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('sim.reset')}</span>
                </button>
              </div>

              {/* Speed & Layer toggles */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label={t('sim.speed')}
                  value={speedMul}
                  onChange={(e) => setSpeedMul(Number(e.target.value))}
                  className="rounded-lg border border-border bg-card px-2 py-1.5 font-mono text-[11px] text-foreground"
                >
                  <option value={0.25}>0.25×</option>
                  <option value={0.5}>0.5×</option>
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                </select>

                <button
                  type="button"
                  onClick={() => setShowVectors((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    showVectors
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  {t('sim.vectors')}
                </button>
                <button
                  type="button"
                  disabled={!showVectors}
                  onClick={() => setShowComponents((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-45 ${
                    showVectors && showComponents
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  {t('sim.components')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTrail((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    showTrail
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  {t('sim.trail')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    showGrid
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  {t('sim.grid')}
                </button>
              </div>
            </div>

            {showVectors && (
              <div className="mt-2 px-1 font-mono text-[10.5px] text-muted-foreground">
                {t('sim.vectorLegend')}
              </div>
            )}

            {/* Timeline scrub bar */}
            <div className="mt-2 flex items-center gap-3 px-1">
              <span className="font-mono text-[11px] tabular text-muted-foreground">
                t = {currentSample.t.toFixed(2)} s
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, totalSamples - 1)}
                value={effectiveSampleIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setSampleIdx(Number(e.target.value));
                }}
                aria-label="Simulation timeline"
                className="lab-range flex-1"
              />
              <span className="font-mono text-[11px] tabular text-muted-foreground">
                {output.duration.toFixed(2)} s
              </span>
            </div>
          </div>

          {/* Live Telemetry & Badges Strip */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <span className="text-xs font-medium text-muted-foreground">
                {t('sim.liveState')}
              </span>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {output.badges.map((b, i) => (
                  <span
                    key={i}
                    className={`font-medium ${
                      b.tone === 'warn' ? 'text-lab-force' : 'text-lab-normal'
                    }`}
                  >
                    {b.tone === 'warn' ? '▲ ' : '● '}
                    {lang === 'en' ? b.labelEn : b.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-muted-foreground">x</div>
                <div className="font-mono text-base font-medium tabular text-foreground">
                  {currentSample.x.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">y</div>
                <div className="font-mono text-base font-medium tabular text-foreground">
                  {currentSample.y.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">|v|</div>
                <div className="font-mono text-base font-medium tabular text-lab-velocity">
                  {currentSample.speed.toFixed(2)} m/s
                </div>
              </div>
              {output.summary.slice(0, 1).map((m) => (
                <div key={m.label}>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {lang === 'en' ? m.labelEn : m.label}
                  </div>
                  <div className="font-mono text-base font-medium tabular text-foreground">
                    {m.value.toFixed(m.digits ?? 2)} {m.unit}
                  </div>
                </div>
              ))}
            </div>

            {compareEnabled && outputB && (
              <div className="mt-4 border-t border-border pt-3">
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-foreground">
                  <span>{t('sim.deltaTable')}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    A (—) · B (- -)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] text-muted-foreground">
                        <th className="py-1.5 pr-2 font-medium">{t('sim.deltaColMetric')}</th>
                        <th className="px-2 py-1.5 text-right font-mono font-medium">A</th>
                        <th className="px-2 py-1.5 text-right font-mono font-medium text-lab-normal">B</th>
                        <th className="pl-2 py-1.5 text-right font-mono font-medium">{t('sim.deltaColDiff')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {output.summary.map((mA, idx) => {
                        const mB = outputB.summary[idx];
                        if (!mB) return null;
                        const delta = mB.value - mA.value;
                        const digits = mA.digits ?? 2;
                        const relPct =
                          Math.abs(mA.value) > 1e-6
                            ? ` (${delta >= 0 ? '+' : ''}${((delta / Math.abs(mA.value)) * 100).toFixed(1)}%)`
                            : '';
                        return (
                          <tr key={mA.label} className="border-b border-border/50 font-mono tabular">
                            <td className="py-1.5 pr-2 font-sans text-foreground">
                              {lang === 'en' ? mA.labelEn : mA.label}
                            </td>
                            <td className="px-2 py-1.5 text-right text-foreground">
                              {mA.value.toFixed(digits)} {mA.unit}
                            </td>
                            <td className="px-2 py-1.5 text-right text-lab-normal">
                              {mB.value.toFixed(digits)} {mB.unit}
                            </td>
                            <td className="pl-2 py-1.5 text-right text-muted-foreground">
                              {delta >= 0 ? '+' : ''}
                              {delta.toFixed(digits)} {mA.unit}
                              {relPct}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Zone: Parameters + Analytical Inspector */}
        <div className="flex flex-col gap-4">
          {/* Parameters Panel */}
          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-foreground">
                {t('sim.params')}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDraftInputs({});
                  if (editingScenario === 'B') {
                    setParamsBState({
                      modelId: catalogItem.id,
                      values: getDefaultParams(simDef),
                    });
                  } else {
                    setParamsState({
                      modelId: catalogItem.id,
                      values: getDefaultParams(simDef),
                    });
                  }
                }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {t('sim.reset')}
              </button>
            </div>

            {compareEnabled && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-lab-paper p-1.5">
                <div className="flex flex-1 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftInputs({});
                      setActiveScenario('A');
                    }}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeScenario === 'A'
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t('sim.scenarioA')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftInputs({});
                      setActiveScenario('B');
                    }}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeScenario === 'B'
                        ? 'bg-lab-normal text-white'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t('sim.scenarioB')}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCloneAToB}
                    title={t('sim.cloneAToB')}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap"
                  >
                    <Copy className="h-3 w-3" />
                    <span>A→B</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSwapAB}
                    title={t('sim.swapAB')}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    <span>A↔B</span>
                  </button>
                </div>
              </div>
            )}

            <p className="mt-2 text-[11px] text-muted-foreground">
              {compareEnabled
                ? `${editingScenario === 'B' ? t('sim.editingB') : t('sim.editingA')} · `
                : ''}
              {t('sim.customInputHint')}
            </p>

            {simDef.presets.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {simDef.presets.map((pr) => (
                  <button
                    key={pr.name}
                    type="button"
                    onClick={() => {
                      setDraftInputs({});
                      const nextVals = { ...activeEditParams, ...pr.params };
                      if (editingScenario === 'B') {
                        setParamsBState({ modelId: catalogItem.id, values: nextVals });
                      } else {
                        setParamsState({ modelId: catalogItem.id, values: nextVals });
                      }
                      setSampleIdx(0);
                    }}
                    className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap"
                  >
                    {lang === 'en' ? pr.nameEn : pr.name}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 space-y-4">
              {simDef.params.map((pm) => {
                const val = activeEditParams[pm.key] ?? pm.default;
                const sliderVal = Math.max(pm.min, Math.min(pm.max, val));
                const draftStr = draftInputs[pm.key];
                const customLo = pm.customMin ?? (pm.min > 0 ? Math.min(pm.min, 0.01) : -1e5);
                const customHi = pm.customMax ?? Math.max(pm.max * 5, pm.max + 100);
                return (
                  <div key={pm.key}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor={`param-num-${pm.key}`} className="font-medium text-foreground">
                        {lang === 'en' ? pm.labelEn : pm.label}{' '}
                        <span className="font-mono text-muted-foreground">({pm.symbol})</span>
                      </label>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          id={`param-num-${pm.key}`}
                          type="number"
                          min={customLo}
                          max={customHi}
                          step={pm.step}
                          value={draftStr !== undefined ? draftStr : String(val)}
                          onChange={(e) => {
                            const rawText = e.target.value;
                            setDraftInputs((d) => ({ ...d, [pm.key]: rawText }));
                            if (rawText.trim() === '' || rawText === '-' || rawText === '.') return;
                            const parsed = Number(rawText);
                            if (Number.isFinite(parsed)) {
                              const clamped = clampCustomParamValue(pm, parsed);
                              setActiveEditParam(pm.key, clamped);
                            }
                          }}
                          onBlur={() => {
                            const rawText = draftInputs[pm.key];
                            if (rawText !== undefined) {
                              const parsed = Number(rawText);
                              const clamped = Number.isFinite(parsed)
                                ? clampCustomParamValue(pm, parsed)
                                : val;
                              setActiveEditParam(pm.key, clamped);
                              setDraftInputs((d) => {
                                const next = { ...d };
                                delete next[pm.key];
                                return next;
                              });
                            }
                          }}
                          aria-label={`${lang === 'en' ? pm.labelEn : pm.label} numeric input`}
                          className="w-20 rounded-lg border border-border bg-lab-paper px-2 py-1 text-right font-mono text-xs tabular text-foreground focus:border-foreground focus:outline-none"
                        />
                        {pm.unit && (
                          <span className="min-w-[2.2rem] font-mono text-[11px] text-muted-foreground">
                            {pm.unit}
                          </span>
                        )}
                      </div>
                    </div>
                    <input
                      id={`param-${pm.key}`}
                      type="range"
                      min={pm.min}
                      max={pm.max}
                      step={pm.step}
                      value={sliderVal}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        setDraftInputs((d) => {
                          if (!(pm.key in d)) return d;
                          const next = { ...d };
                          delete next[pm.key];
                          return next;
                        });
                        setActiveEditParam(pm.key, nextVal);
                      }}
                      className="lab-range mt-1.5"
                    />
                    {(pm.desc || pm.descEn) && (
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                        {lang === 'en' ? pm.descEn || pm.desc : pm.desc}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Analytical Inspector Tabs */}
          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap gap-1 rounded-xl bg-secondary/60 p-1">
              {(
                [
                  ['equations', t('sim.tab.equations')],
                  ['checks', t('sim.tab.checks')],
                  ['graphs', t('sim.tab.graphs')],
                  ['table', t('sim.tab.table')],
                ] as [InspectorTab, string][]
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === tabId
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'equations' && (() => {
              const qtyMap = new Map<string, QuantityItem>();
              for (const q of simDef.quantities ?? []) {
                qtyMap.set(q.symbol, q);
              }
              for (const pm of simDef.params) {
                if (!qtyMap.has(pm.symbol)) {
                  qtyMap.set(pm.symbol, {
                    symbol: pm.symbol,
                    name: pm.label,
                    nameEn: pm.labelEn,
                    unit: pm.unit || '—',
                    desc: pm.desc || 'Tham số đầu vào của mô hình',
                    descEn: pm.descEn || 'Model input parameter',
                  });
                }
              }
              const quantityList = Array.from(qtyMap.values());
              return (
                <div className="mt-4 space-y-5">
                  <div>
                    <h3 className="text-xs font-medium text-muted-foreground">
                      {t('sim.formulas')}
                    </h3>
                    <div className="mt-2.5 space-y-2.5">
                      {simDef.formulas.map((f, i) => (
                        <div key={i} className="rounded-xl border border-border bg-lab-paper p-3">
                          <div className="font-mono text-xs font-medium text-foreground">
                            {f.expr}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {lang === 'en' ? f.descEn : f.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {quantityList.length > 0 && (
                    <div>
                      <h3 className="text-xs font-medium text-muted-foreground">
                        {t('sim.quantities')}
                      </h3>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {quantityList.map((q) => (
                          <div
                            key={`${q.symbol}-${q.name}`}
                            className="rounded-xl border border-border/80 bg-secondary/25 px-3 py-2 text-xs"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-mono font-medium text-foreground">
                                {q.symbol}
                              </span>
                              <span className="font-mono text-[10.5px] text-muted-foreground">
                                [{q.unit || '—'}]
                              </span>
                            </div>
                            <div className="mt-0.5 font-medium text-foreground">
                              {lang === 'en' ? q.nameEn : q.name}
                            </div>
                            {(q.desc || q.descEn) && (
                              <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                {lang === 'en' ? q.descEn || q.desc : q.desc}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-medium text-muted-foreground">
                      {t('sim.assumptions')}
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                      {(lang === 'en' ? simDef.assumptionsEn : simDef.assumptions).map((a, i) => (
                        <li key={i}>· {a}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                    {output.summary.map((s) => (
                      <div key={s.label}>
                        <div className="text-[11px] text-muted-foreground">
                          {lang === 'en' ? s.labelEn : s.label}
                        </div>
                        <div className="font-mono text-sm font-medium tabular text-foreground">
                          {s.value.toFixed(s.digits ?? 2)} {s.unit}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {activeTab === 'checks' && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-2 font-medium">{t('sim.formulas')}</th>
                      <th className="py-2 px-2 font-medium text-right">{t('sim.analytical')}</th>
                      <th className="py-2 px-2 font-medium text-right">{t('sim.numerical')}</th>
                      <th className="py-2 px-2 font-medium text-right">{t('sim.relError')}</th>
                      <th className="py-2 pl-2 font-medium text-right">{t('sim.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {output.checks.map((c, idx) => (
                      <tr key={idx} className="border-b border-border/60">
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-foreground">
                            {lang === 'en' ? c.labelEn : c.label}
                          </div>
                          <div className="font-mono text-[10.5px] text-muted-foreground">
                            {c.formula}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular">
                          {c.analytic.toFixed(3)} {c.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular">
                          {c.numeric.toFixed(3)} {c.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular text-muted-foreground">
                          {(c.relError * 100).toFixed(2)}%
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-mono font-medium ${
                            c.passed ? 'text-lab-normal' : 'text-lab-force'
                          }`}
                        >
                          {c.passed ? `✓ ${t('sim.pass')}` : `▲ ${t('sim.warn')}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'graphs' && (
              <div className="mt-4 space-y-3">
                {simDef.graphs.map((g) => (
                  <SynchronizedChart
                    key={g.id}
                    graph={g}
                    samples={output.samples}
                    sampleIdx={effectiveSampleIdx}
                    lang={lang}
                    compareSamples={outputB?.samples}
                    compareSampleIdx={effectiveSampleIdxB}
                  />
                ))}
              </div>
            )}

            {activeTab === 'table' && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {output.samples.length} samples
                  </span>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('sim.exportCsv')}</span>
                  </button>
                </div>
                <div className="max-h-72 overflow-auto rounded-xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-secondary text-muted-foreground">
                      <tr>
                        {simDef.table.map((col) => (
                          <th key={col.key} className="px-2.5 py-2 font-mono font-medium">
                            {col.label} ({col.unit})
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {output.samples
                        .filter((_, i) => i % Math.max(1, Math.floor(totalSamples / 25)) === 0)
                        .map((row, rIdx) => (
                          <tr key={rIdx} className="border-t border-border/60 font-mono tabular">
                            {simDef.table.map((col) => (
                              <td key={col.key} className="px-2.5 py-1.5">
                                {getSampleValue(row, col.key).toFixed(col.digits)}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
