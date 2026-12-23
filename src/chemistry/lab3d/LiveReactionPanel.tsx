import { useMemo, useState } from 'react';
import {
  Activity,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react';
import {
  LAB_PRESETS,
  REAGENT_LIBRARY,
  getReagentById,
  type LabPreset,
  type ReactionEvent,
  type VesselMetrics,
} from './lab3dEngine';
import {
  PTHH_EXAMPLES,
  parseChemicalEquation,
  type ParsedEquationResult,
} from './equationParser';

export interface LiveSample {
  t: number;
  pH: number;
  tempC: number;
  solidG: number;
  gasMl: number;
  solutionHex: string;
}

export interface LiveFeedEvent {
  id: string;
  t: number;
  kind:
    | 'pour'
    | 'reaction'
    | 'heat'
    | 'cool'
    | 'passivation'
    | 'crystallize'
    | 'info';
  title: string;
  equation?: string;
  deltaSummary?: string;
  enthalpyKj?: number;
}

export interface CustomSystemDraft {
  reagentA: string;
  volA: number;
  molarityA: number;
  gramsA: number;
  reagentB: string;
  volB: number;
  molarityB: number;
  gramsB: number;
  useC: boolean;
  reagentC: string;
  volC: number;
  molarityC: number;
  gramsC: number;
}

export interface LiveReactionPanelProps {
  isPlaying: boolean;
  speed: 0.5 | 1 | 2 | 4;
  simTimeSec: number;
  activePhaseLabel: string;
  progressRatio: number; // 0..1 for scripted sequence
  selectedPresetId: string;
  activeSystemTitle: string;
  samples: LiveSample[];
  feedEvents: LiveFeedEvent[];
  metrics: VesselMetrics;
  temperatureC: number;
  volumeMl: number;
  heatingOn: boolean;
  heaterTargetC: number;
  stirring: boolean;
  prevSnapshot: {
    pH: number;
    tempC: number;
    solidG: number;
    gasMl: number;
    solutionHex: string;
    colorLabel: string;
  } | null;
  lastEvents: ReactionEvent[];
  isEn: boolean;
  onTogglePlay: () => void;
  onRestartSystem: () => void;
  onChangeSpeed: (speed: 0.5 | 1 | 2 | 4) => void;
  onSelectPresetRealtime: (preset: LabPreset) => void;
  onRunCustomSystem: (draft: CustomSystemDraft) => void;
  onRunEquation: (parsed: ParsedEquationResult) => void;
  onInjectReagentLive: (
    reagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number }
  ) => void;
  onToggleHeating: () => void;
  onChangeTargetTemp: (t: number) => void;
  onToggleStirring: () => void;
}

const SPEED_OPTIONS: Array<0.5 | 1 | 2 | 4> = [0.5, 1, 2, 4];

function formatDelta(val: number, decimals: number, unit = ''): string {
  const threshold = Math.pow(10, -decimals) * 0.5;
  if (Math.abs(val) < threshold) return `0${unit ? ` ${unit}` : ''}`;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
}

export function LiveReactionPanel({
  isPlaying,
  speed,
  simTimeSec,
  activePhaseLabel,
  progressRatio,
  selectedPresetId,
  activeSystemTitle,
  samples,
  feedEvents,
  metrics,
  temperatureC,
  volumeMl,
  heatingOn,
  heaterTargetC,
  stirring,
  prevSnapshot,
  isEn,
  onTogglePlay,
  onRestartSystem,
  onChangeSpeed,
  onSelectPresetRealtime,
  onRunCustomSystem,
  onRunEquation,
  onInjectReagentLive,
  onToggleHeating,
  onChangeTargetTemp,
  onToggleStirring,
}: LiveReactionPanelProps) {
  const [selectorMode, setSelectorMode] = useState<'presets' | 'pthh' | 'custom'>('presets');
  const [equationInput, setEquationInput] = useState<string>('Pb(NO3)2 + 2KI → PbI2 + 2KNO3');
  const parsedEquation = useMemo(
    () => parseChemicalEquation(equationInput),
    [equationInput]
  );
  const [draft, setDraft] = useState<CustomSystemDraft>({
    reagentA: 'PbNO32',
    volA: 25,
    molarityA: 0.1,
    gramsA: 1.5,
    reagentB: 'KI',
    volB: 25,
    molarityB: 0.2,
    gramsB: 1.5,
    useC: false,
    reagentC: 'NH3',
    volC: 20,
    molarityC: 1.5,
    gramsC: 1.0,
  });

  const defA = useMemo(() => getReagentById(draft.reagentA), [draft.reagentA]);
  const defB = useMemo(() => getReagentById(draft.reagentB), [draft.reagentB]);
  const defC = useMemo(() => getReagentById(draft.reagentC), [draft.reagentC]);

  const currentSolidG = metrics.precipitateTotalG + metrics.platedMetalG;
  const dPh = prevSnapshot ? metrics.pH - prevSnapshot.pH : 0;
  const dT = prevSnapshot ? temperatureC - prevSnapshot.tempC : 0;
  const dSolid = prevSnapshot ? currentSolidG - prevSnapshot.solidG : 0;
  const dGas = prevSnapshot ? metrics.gasTotalMl - prevSnapshot.gasMl : 0;

  // Build SVG time-series chart
  const W = 680;
  const H = 165;
  const PAD = { top: 14, right: 44, bottom: 26, left: 40 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const chart = useMemo(() => {
    const pts =
      samples.length >= 2
        ? samples
        : [
            { t: 0, pH: metrics.pH, tempC: temperatureC, solidG: currentSolidG, gasMl: metrics.gasTotalMl, solutionHex: metrics.solutionHex },
            { t: Math.max(1, simTimeSec), pH: metrics.pH, tempC: temperatureC, solidG: currentSolidG, gasMl: metrics.gasTotalMl, solutionHex: metrics.solutionHex },
          ];
    const minT = pts[0].t;
    const maxT = Math.max(minT + 4, pts[pts.length - 1].t);
    const spanT = Math.max(1, maxT - minT);

    const minTemp = Math.min(10, ...pts.map((p) => p.tempC)) - 2;
    const maxTemp = Math.max(45, ...pts.map((p) => p.tempC)) + 5;
    const maxSolid = Math.max(0.5, ...pts.map((p) => p.solidG)) * 1.15;

    const toX = (t: number) => PAD.left + ((t - minT) / spanT) * plotW;
    const phLine = pts
      .map((p) => `${toX(p.t).toFixed(1)},${(PAD.top + ((14 - Math.max(0, Math.min(14, p.pH))) / 14) * plotH).toFixed(1)}`)
      .join(' ');
    const tempLine = pts
      .map((p) => `${toX(p.t).toFixed(1)},${(PAD.top + ((maxTemp - p.tempC) / Math.max(1, maxTemp - minTemp)) * plotH).toFixed(1)}`)
      .join(' ');
    const solidLine = pts
      .map((p) => `${toX(p.t).toFixed(1)},${(PAD.top + ((maxSolid - p.solidG) / maxSolid) * plotH).toFixed(1)}`)
      .join(' ');

    const last = pts[pts.length - 1];
    return {
      minT,
      maxT,
      minTemp,
      maxTemp,
      maxSolid,
      phLine,
      tempLine,
      solidLine,
      lastX: toX(last.t),
      lastPhY: PAD.top + ((14 - Math.max(0, Math.min(14, last.pH))) / 14) * plotH,
      lastTempY: PAD.top + ((maxTemp - last.tempC) / Math.max(1, maxTemp - minTemp)) * plotH,
      lastSolidY: PAD.top + ((maxSolid - last.solidG) / maxSolid) * plotH,
    };
  }, [samples, metrics.pH, metrics.gasTotalMl, metrics.solutionHex, temperatureC, currentSolidG, simTimeSec]);

  const updateSlotReagent = (slot: 'A' | 'B' | 'C', nextId: string) => {
    const def = getReagentById(nextId);
    setDraft((prev) => {
      if (slot === 'A') {
        return {
          ...prev,
          reagentA: nextId,
          volA: def.defaultVolMl ?? 25,
          molarityA: def.defaultMolarity ?? 0.5,
          gramsA: def.defaultGrams ?? 1.5,
        };
      }
      if (slot === 'B') {
        return {
          ...prev,
          reagentB: nextId,
          volB: def.defaultVolMl ?? 25,
          molarityB: def.defaultMolarity ?? 0.5,
          gramsB: def.defaultGrams ?? 1.5,
        };
      }
      return {
        ...prev,
        reagentC: nextId,
        volC: def.defaultVolMl ?? 20,
        molarityC: def.defaultMolarity ?? 0.5,
        gramsC: def.defaultGrams ?? 1.0,
      };
    });
  };

  const renderSlotRow = (
    label: string,
    slot: 'A' | 'B' | 'C',
    def: ReturnType<typeof getReagentById>,
    vol: number,
    molarity: number,
    grams: number
  ) => {
    const maxM = def.maxMolarity ?? 2.0;
    const onInject = () => {
      const opts =
        def.phase === 's'
          ? { grams }
          : {
              volumeMl: vol,
              molarity: def.id === 'H2O' ? undefined : Math.min(molarity, maxM),
            };
      onInjectReagentLive(def.id, opts);
    };

    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 py-2">
        <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-cyan-400">
          {label}
        </span>
        <select
          value={def.id}
          onChange={(e) => updateSlotReagent(slot, e.target.value)}
          aria-label={isEn ? `Select reagent ${label}` : `Chọn chất ${label}`}
          className="h-8 min-w-[155px] flex-1 rounded-md border border-cyan-500/25 bg-[#0A1224] px-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
        >
          {REAGENT_LIBRARY.map((r) => (
            <option key={r.id} value={r.id}>
              {r.formula} — {isEn ? r.name.en : r.name.vi} ({r.phase})
            </option>
          ))}
        </select>

        {def.phase === 's' ? (
          <label className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-200">
            <input
              type="number"
              min={0.1}
              max={25}
              step={0.1}
              value={grams}
              onChange={(e) => {
                const v = Math.max(0.1, Math.min(25, Number(e.target.value) || 0.1));
                setDraft((p) =>
                  slot === 'A' ? { ...p, gramsA: v } : slot === 'B' ? { ...p, gramsB: v } : { ...p, gramsC: v }
                );
              }}
              className="h-8 w-16 rounded-md border border-cyan-500/25 bg-[#0A1224] px-1.5 text-right text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
            />
            <span className="text-slate-400">g</span>
          </label>
        ) : (
          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-200">
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              value={vol}
              onChange={(e) => {
                const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                setDraft((p) =>
                  slot === 'A' ? { ...p, volA: v } : slot === 'B' ? { ...p, volB: v } : { ...p, volC: v }
                );
              }}
              aria-label={isEn ? `Volume ${label} (mL)` : `Thể tích ${label} (mL)`}
              className="h-8 w-14 rounded-md border border-cyan-500/25 bg-[#0A1224] px-1.5 text-right text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
            />
            <span className="text-slate-400">mL</span>
            {def.id !== 'H2O' && (
              <>
                <input
                  type="number"
                  min={0.05}
                  max={maxM}
                  step={maxM > 4 ? 0.5 : 0.05}
                  value={Math.min(molarity, maxM)}
                  onChange={(e) => {
                    const v = Math.max(0.05, Math.min(maxM, Number(e.target.value) || 0.1));
                    setDraft((p) =>
                      slot === 'A'
                        ? { ...p, molarityA: v }
                        : slot === 'B'
                          ? { ...p, molarityB: v }
                          : { ...p, molarityC: v }
                    );
                  }}
                  aria-label={isEn ? `Molarity ${label} (M)` : `Nồng độ ${label} (M)`}
                  className="h-8 w-14 rounded-md border border-cyan-500/25 bg-[#0A1224] px-1.5 text-right text-xs text-amber-200 focus:border-cyan-400 focus:outline-none"
                />
                <span className="text-slate-400">M</span>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onInject}
          title={isEn ? 'Inject this reagent immediately into live vessel' : 'Bơm thêm ngay chất này vào bình đang chạy'}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-400/12 px-2 text-[11px] font-medium text-cyan-100 transition-colors hover:bg-cyan-400/25 whitespace-nowrap"
        >
          <Plus className="h-3 w-3" />
          <span>{isEn ? 'Inject' : 'Thêm ngay'}</span>
        </button>
      </div>
    );
  };

  return (
    <section className="space-y-3 rounded-xl border border-cyan-500/25 bg-[#0A1224] p-4">
      {/* Header + Live Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-cyan-500/15 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Activity className="h-4 w-4 shrink-0 text-cyan-400" />
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold uppercase tracking-[0.1em] text-cyan-300">
              {isEn ? 'Real-Time Reaction Process' : 'Theo dõi phản ứng thời gian thực'}
            </h2>
            <p className="truncate text-[11px] text-slate-300">
              {activeSystemTitle} ·{' '}
              <span className="font-mono tabular-nums text-cyan-200">
                t = {simTimeSec.toFixed(1)}s
              </span>{' '}
              · <span className="text-slate-400">{activePhaseLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? (isEn ? 'Pause' : 'Tạm dừng') : (isEn ? 'Play' : 'Phát')}</span>
          </button>

          <button
            type="button"
            onClick={onRestartSystem}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isEn ? 'Replay' : 'Chạy lại'}</span>
          </button>

          <div className="flex items-center gap-0.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-0.5">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onChangeSpeed(sp)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  speed === sp
                    ? 'bg-cyan-400/25 text-cyan-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleStirring}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              stirring
                ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-100'
                : 'border-cyan-500/20 bg-[#040814] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            <span>{isEn ? 'Stir' : 'Khuấy'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleHeating}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              heatingOn
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-100'
                : 'border-cyan-500/20 bg-[#040814] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>
              {heatingOn
                ? `${heaterTargetC}°C`
                : isEn ? 'Heat' : 'Đun'}
            </span>
          </button>
        </div>
      </div>

      {/* Slim Sequence Progress Bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#040814]">
        <div
          className="h-full bg-cyan-400 transition-[width] duration-150"
          style={{ width: `${Math.max(0, Math.min(100, progressRatio * 100))}%` }}
        />
      </div>

      {/* Live System Switcher (Preset Systems vs Custom A + B Builder) */}
      <div className="space-y-2 rounded-lg border border-cyan-500/15 bg-[#060C1B] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-md bg-[#040814] p-0.5">
            <button
              type="button"
              onClick={() => setSelectorMode('presets')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                selectorMode === 'presets'
                  ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-100'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{isEn ? 'Live Systems' : 'Chọn hệ phản ứng'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectorMode('pthh')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                selectorMode === 'pthh'
                  ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-100'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>{isEn ? 'From Equation' : 'Từ PTHH'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectorMode('custom')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                selectorMode === 'custom'
                  ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-100'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>{isEn ? 'Custom A + B' : 'Tự phối A + B'}</span>
            </button>
          </div>

          {heatingOn && (
            <label className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-amber-200">
              <span>{isEn ? 'Target:' : 'Mức nhiệt:'}</span>
              <input
                type="range"
                min={35}
                max={100}
                step={5}
                value={heaterTargetC}
                onChange={(e) => onChangeTargetTemp(Number(e.target.value))}
                className="w-24 accent-amber-400"
              />
              <span>{heaterTargetC}°C</span>
            </label>
          )}
        </div>

        {selectorMode === 'presets' ? (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {LAB_PRESETS.map((p) => {
              const active = p.id === selectedPresetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPresetRealtime(p)}
                  className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-400/18 text-cyan-50'
                      : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-100'
                  }`}
                >
                  <div className="text-[11px] font-medium">
                    {(isEn ? p.title.en : p.title.vi).split('(')[0].trim()}
                  </div>
                </button>
              );
            })}
          </div>
        ) : selectorMode === 'pthh' ? (
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (parsedEquation.ok) onRunEquation(parsedEquation);
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={equationInput}
                onChange={(e) => setEquationInput(e.target.value)}
                placeholder={
                  isEn
                    ? 'Type equation, e.g. Pb(NO3)2 + 2KI -> PbI2 + 2KNO3'
                    : 'Nhập PTHH, vd: Pb(NO3)2 + 2KI -> PbI2 + 2KNO3 hoặc Fe + 6HNO3 (đặc, nóng)'
                }
                className="h-9 min-w-[220px] flex-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 font-mono text-xs text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!parsedEquation.ok}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>{isEn ? 'Run Equation' : 'Chạy PTHH trực tiếp'}</span>
              </button>
            </form>

            {/* Quick PTHH examples */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {PTHH_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setEquationInput(ex.equation);
                    const p = parseChemicalEquation(ex.equation);
                    if (p.ok) onRunEquation(p);
                  }}
                  title={isEn ? ex.noteEn : ex.noteVi}
                  className="shrink-0 rounded-md border border-cyan-500/20 bg-[#040814] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-cyan-400/55 hover:text-cyan-100 whitespace-nowrap"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {/* Live parsed preview */}
            {parsedEquation.ok ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-cyan-500/20 bg-[#040814] px-3 py-2 font-mono text-[11px] tabular-nums text-slate-200">
                  <span className="font-sans text-cyan-300">
                    {isEn ? 'Detected:' : 'Nhận diện:'}
                  </span>
                  {parsedEquation.steps.map((s, idx) => {
                    const doseText =
                      s.opts.grams !== undefined
                        ? `${s.opts.grams} g`
                        : `${s.opts.volumeMl} mL${s.opts.molarity !== undefined ? ` ${s.opts.molarity} M` : ''}`;
                    return (
                      <span key={`${s.reagentId}-${idx}`} className="inline-flex items-center gap-1">
                        {idx > 0 && <span className="text-slate-600">+</span>}
                        <span className="font-semibold text-cyan-100">
                          {s.coeff !== 1 ? `${s.coeff}` : ''}
                          {s.formula}
                        </span>
                        <span className="text-slate-400">({doseText})</span>
                      </span>
                    );
                  })}
                  {parsedEquation.detectedConc && (
                    <span className="text-amber-300">· {isEn ? 'Conc.' : 'Đặc'}</span>
                  )}
                  {parsedEquation.detectedCold && (
                    <span className="text-sky-300">· {isEn ? 'Cold (25 °C)' : 'Nguội (25 °C)'}</span>
                  )}
                  {parsedEquation.detectedHeatC && (
                    <span className="text-orange-300">
                      · {isEn ? `Heat ${parsedEquation.detectedHeatC}°C` : `Đun ${parsedEquation.detectedHeatC}°C`}
                    </span>
                  )}
                  {parsedEquation.detectedExcess && (
                    <span className="text-emerald-300">· {isEn ? 'Excess' : 'Dư'}</span>
                  )}
                </div>

                {parsedEquation.balance.checked && (
                  <p
                    className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] tabular-nums ${
                      parsedEquation.balance.isBalanced
                        ? 'border-emerald-400/30 bg-emerald-950/20 text-emerald-200'
                        : 'border-amber-400/40 bg-amber-950/25 text-amber-100'
                    }`}
                  >
                    {parsedEquation.balance.isBalanced
                      ? isEn
                        ? '[BALANCED] Atoms match on both sides.'
                        : '[CÂN BẰNG] Số nguyên tử hai vế khớp chính xác.'
                      : `${isEn ? '[UNBALANCED]' : '[CHƯA CÂN BẰNG]'} ${parsedEquation.balance.mismatches
                          .map((m) => `${m.element}: ${m.lhs} ≠ ${m.rhs}`)
                          .join(' · ')}`}
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-amber-400/35 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-100">
                {isEn ? parsedEquation.errorEn : parsedEquation.errorVi}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {renderSlotRow('A', 'A', defA, draft.volA, draft.molarityA, draft.gramsA)}
            {renderSlotRow('B', 'B', defB, draft.volB, draft.molarityB, draft.gramsB)}
            {draft.useC &&
              renderSlotRow('C', 'C', defC, draft.volC, draft.molarityC, draft.gramsC)}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.useC}
                  onChange={(e) => setDraft((p) => ({ ...p, useC: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-cyan-400"
                />
                <span>{isEn ? 'Add 3rd reagent (C)' : 'Thêm chất thứ 3 (C)'}</span>
              </label>

              <button
                type="button"
                onClick={() => onRunCustomSystem(draft)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? `Run ${defA.formula} + ${defB.formula}${draft.useC ? ` + ${defC.formula}` : ''} Live`
                    : `Chạy hệ ${defA.formula} + ${defB.formula}${draft.useC ? ` + ${defC.formula}` : ''}`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Change (Delta) Readouts + Color Transition */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">pH</div>
          <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
            <span className="text-base font-semibold text-cyan-300">{metrics.pH.toFixed(2)}</span>
            <span
              className={`text-[11px] ${
                Math.abs(dPh) < 0.01
                  ? 'text-slate-500'
                  : dPh > 0
                    ? 'text-sky-300'
                    : 'text-orange-300'
              }`}
            >
              Δ{formatDelta(dPh, 2)}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">T (°C)</div>
          <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
            <span className="text-base font-semibold text-amber-300">{temperatureC.toFixed(1)}</span>
            <span
              className={`text-[11px] ${
                Math.abs(dT) < 0.05
                  ? 'text-slate-500'
                  : dT > 0
                    ? 'text-orange-300'
                    : 'text-sky-300'
              }`}
            >
              Δ{formatDelta(dT, 1, '°')}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Solid (g)' : 'Rắn (g)'}
          </div>
          <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
            <span className="text-base font-semibold text-slate-100">{currentSolidG.toFixed(2)}</span>
            <span
              className={`text-[11px] ${
                Math.abs(dSolid) < 0.005
                  ? 'text-slate-500'
                  : dSolid > 0
                    ? 'text-amber-300'
                    : 'text-cyan-300'
              }`}
            >
              Δ{formatDelta(dSolid, 2)}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Gas (mL)' : 'Khí (mL)'}
          </div>
          <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
            <span className="text-base font-semibold text-emerald-300">
              {metrics.gasTotalMl.toFixed(0)}
            </span>
            <span
              className={`text-[11px] ${
                Math.abs(dGas) < 0.5 ? 'text-slate-500' : 'text-emerald-300'
              }`}
            >
              Δ{formatDelta(dGas, 0)}
            </span>
          </div>
        </div>

        <div className="col-span-2 rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2 sm:col-span-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Color shift' : 'Đổi màu'} · {volumeMl.toFixed(0)} mL
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className="h-4 w-4 shrink-0 rounded border border-white/25"
              style={{ backgroundColor: prevSnapshot?.solutionHex ?? metrics.solutionHex }}
              title={prevSnapshot?.colorLabel ?? ''}
            />
            <span className="text-[10px] text-slate-500">→</span>
            <span
              className="h-4 w-4 shrink-0 rounded border border-white/35"
              style={{ backgroundColor: metrics.solutionHex }}
            />
            <span className="truncate text-[11px] text-slate-200">
              {isEn ? metrics.colorLabel.en : metrics.colorLabel.vi}
            </span>
          </div>
        </div>
      </div>

      {/* Side-by-side Live Time-Series Chart + Timestamped Reaction Feed */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 lg:col-span-7">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-slate-300">
              {isEn ? 'Live curves vs time (s)' : 'Đường cong biến đổi theo thời gian thực'}
            </span>
            <div className="flex items-center gap-3 font-mono text-[10px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-cyan-400" /> pH
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-amber-400" /> T (°C)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-emerald-400" /> {isEn ? 'Solid (g)' : 'Rắn (g)'}
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-[165px] w-full">
            {[0, 7, 14].map((p) => {
              const y = PAD.top + ((14 - p) / 14) * plotH;
              return (
                <g key={p}>
                  <line
                    x1={PAD.left}
                    x2={PAD.left + plotW}
                    y1={y}
                    y2={y}
                    stroke={p === 7 ? 'rgba(34,211,238,0.28)' : 'rgba(148,163,184,0.12)'}
                    strokeDasharray={p === 7 ? '4 4' : undefined}
                  />
                  <text
                    x={PAD.left - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#67E8F9"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {p}
                  </text>
                </g>
              );
            })}
            <text
              x={PAD.left + plotW + 6}
              y={PAD.top + 4}
              fill="#FBBF24"
              fontSize="10"
              fontFamily="monospace"
            >
              {chart.maxTemp.toFixed(0)}°
            </text>
            <text
              x={PAD.left + plotW + 6}
              y={PAD.top + plotH + 3}
              fill="#FBBF24"
              fontSize="10"
              fontFamily="monospace"
            >
              {chart.minTemp.toFixed(0)}°
            </text>

            <polyline fill="none" stroke="#22D3EE" strokeWidth="2.1" points={chart.phLine} />
            <polyline fill="none" stroke="#F59E0B" strokeWidth="1.9" strokeDasharray="4 3" points={chart.tempLine} />
            <polyline fill="none" stroke="#34D399" strokeWidth="1.9" points={chart.solidLine} />

            <circle cx={chart.lastX} cy={chart.lastPhY} r="3.2" fill="#22D3EE" />
            <circle cx={chart.lastX} cy={chart.lastTempY} r="2.8" fill="#F59E0B" />
            <circle cx={chart.lastX} cy={chart.lastSolidY} r="2.8" fill="#34D399" />

            <text x={PAD.left} y={H - 7} fill="#94A3B8" fontSize="10" fontFamily="monospace">
              {chart.minT.toFixed(1)}s
            </text>
            <text
              x={PAD.left + plotW}
              y={H - 7}
              textAnchor="end"
              fill="#94A3B8"
              fontSize="10"
              fontFamily="monospace"
            >
              {chart.maxT.toFixed(1)}s
            </text>
          </svg>
        </div>

        {/* Live Timestamped Event Feed */}
        <div className="flex flex-col rounded-lg border border-cyan-500/15 bg-[#040814] p-3 lg:col-span-5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">
              {isEn ? 'Live event stream' : 'Diễn biến theo từng giây'}
            </span>
            <span className="font-mono text-[10px] tabular-nums text-slate-500">
              {feedEvents.length} {isEn ? 'events' : 'sự kiện'}
            </span>
          </div>

          <div className="max-h-[155px] flex-1 space-y-1.5 overflow-y-auto pr-1">
            {feedEvents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isEn
                  ? 'Select a system or press Play to watch reaction events unfold.'
                  : 'Chọn hệ phản ứng hoặc bấm Phát để xem từng diễn biến xảy ra.'}
              </p>
            ) : (
              feedEvents.map((ev) => {
                const badgeColor =
                  ev.kind === 'reaction'
                    ? 'text-cyan-300'
                    : ev.kind === 'passivation'
                      ? 'text-amber-300'
                      : ev.kind === 'heat'
                        ? 'text-orange-300'
                        : ev.kind === 'crystallize'
                          ? 'text-yellow-300'
                          : ev.kind === 'cool'
                            ? 'text-sky-300'
                            : 'text-slate-300';
                return (
                  <div
                    key={ev.id}
                    className="rounded-md border border-cyan-500/12 bg-[#0A1224] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`font-medium ${badgeColor}`}>{ev.title}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                        {ev.t.toFixed(1)}s
                      </span>
                    </div>
                    {ev.equation && (
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-100">
                        {ev.equation}
                      </div>
                    )}
                    {(ev.deltaSummary || (ev.enthalpyKj !== undefined && Math.abs(ev.enthalpyKj) > 0.01)) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[10px] tabular-nums text-slate-400">
                        {ev.deltaSummary && <span>{ev.deltaSummary}</span>}
                        {ev.enthalpyKj !== undefined && Math.abs(ev.enthalpyKj) > 0.01 && (
                          <span className={ev.enthalpyKj < 0 ? 'text-orange-300' : 'text-sky-300'}>
                            ΔH={ev.enthalpyKj >= 0 ? '+' : ''}
                            {ev.enthalpyKj.toFixed(2)} kJ
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
