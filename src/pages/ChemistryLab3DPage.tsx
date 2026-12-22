import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Droplets,
  Flame,
  FlaskConical,
  Layers,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Wind,
} from 'lucide-react';
import {
  LAB_INDICATORS,
  LAB_PRESETS,
  REAGENT_LIBRARY,
  addReagentToVessel,
  buildLabLogCsv,
  computeVesselMetrics,
  createEmptyVessel,
  getReagentById,
  mixBatchInVessel,
  type BatchItem,
  type DispenserType,
  type HeaterType,
  type LabIndicatorId,
  type LabPreset,
  type LogEntry,
  type ReagentCategory,
  type ReactionEvent,
  type VesselState,
  type VesselType,
} from '../chemistry/lab3d/lab3dEngine';
import { Lab3DViewport } from '../chemistry/lab3d/Lab3DViewport';
import {
  Lab3DCharts,
  type Lab3DChartTab,
} from '../chemistry/lab3d/Lab3DCharts';
import { useI18n } from '../i18n/translations';

interface ChemistryLab3DPageProps {
  onNavigate: (path: string) => void;
}

const VESSEL_OPTIONS: Array<{ id: VesselType; vi: string; en: string }> = [
  { id: 'erlenmeyer', vi: 'Bình nón', en: 'Erlenmeyer' },
  { id: 'beaker', vi: 'Cốc đong', en: 'Beaker' },
  { id: 'round_flask', vi: 'Bình cầu', en: 'Round Flask' },
  { id: 'test_tube', vi: 'Ống nghiệm', en: 'Test Tube' },
];

const CATEGORY_FILTERS: Array<{ id: 'all' | ReagentCategory; vi: string; en: string }> = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'acid', vi: 'Acid', en: 'Acid' },
  { id: 'base', vi: 'Base', en: 'Base' },
  { id: 'oxide', vi: 'Oxit', en: 'Oxide' },
  { id: 'salt', vi: 'Muối', en: 'Salt' },
  { id: 'metal', vi: 'Kim loại', en: 'Metal' },
  { id: 'ligand', vi: 'Phối tử', en: 'Ligand' },
  { id: 'solvent', vi: 'Dung môi', en: 'Solvent' },
];

const TIER_FILTERS: Array<{ id: 'all' | LabPreset['tier']; vi: string; en: string }> = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'advanced', vi: 'Nâng cao', en: 'Adv.' },
  { id: 'intermediate', vi: 'Trung cấp', en: 'Interm.' },
  { id: 'basic', vi: 'Cơ bản', en: 'Basic' },
];

function formatDoseLabel(
  reagentId: string,
  opts: { volumeMl?: number; molarity?: number; grams?: number },
  isSingleDrop = false
): string {
  const def = getReagentById(reagentId);
  if (def.phase === 's') {
    return `${(opts.grams ?? def.defaultGrams ?? 1).toFixed(1)} g ${def.formula}`;
  }
  const volStr = `${(opts.volumeMl ?? def.defaultVolMl ?? 25).toFixed(isSingleDrop ? 1 : 0)} mL`;
  const mStr = def.id !== 'H2O' ? ` ${(opts.molarity ?? def.defaultMolarity ?? 0.5).toFixed(def.maxMolarity && def.maxMolarity > 4 ? 1 : 2)}M` : '';
  return `${volStr} ${def.formula}${mStr}`;
}

function hydratePresetBatch(preset: LabPreset): BatchItem[] {
  if (!preset.batchPresetItems || preset.batchPresetItems.length === 0) return [];
  return preset.batchPresetItems.map((it, idx) => ({
    id: `preset-${preset.id}-${idx}`,
    reagentId: it.reagentId,
    volumeMl: it.volumeMl,
    molarity: it.molarity,
    grams: it.grams,
  }));
}

function hydratePreset(preset: LabPreset, isEn: boolean): {
  state: VesselState;
  logs: LogEntry[];
  events: ReactionEvent[];
} {
  let state = createEmptyVessel(preset.indicator, preset.initialTempC);
  const logs: LogEntry[] = [];
  let lastEvents: ReactionEvent[] = [];

  for (let i = 0; i < preset.baseAdditions.length; i++) {
    const add = preset.baseAdditions[i];
    const res = addReagentToVessel(state, add.reagentId, add);
    state = res.nextState;
    lastEvents = res.events;
    logs.push({
      step: logs.length + 1,
      timeSec: logs.length * 4,
      actionLabel: `+${formatDoseLabel(add.reagentId, add)}`,
      equations: res.events.map((e) => e.equation),
      pH: res.metrics.pH,
      temperatureC: state.temperatureC,
      enthalpyKj: res.totalEnthalpyKj,
      precipitateG: res.metrics.precipitateTotalG,
      gasMl: res.metrics.gasTotalMl,
      note: isEn ? res.events[0]?.description.en ?? '' : res.events[0]?.description.vi ?? '',
    });
  }

  return { state, logs, events: lastEvents };
}

export function ChemistryLab3DPage({ onNavigate }: ChemistryLab3DPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const firstPreset = LAB_PRESETS[0]; // FeSO4 + H2SO4 + HNO3 (Wave 2 flagship!)
  const [selectedPresetId, setSelectedPresetId] = useState<string>(firstPreset.id);
  const [vessel, setVessel] = useState<VesselType>(firstPreset.vessel);
  const [dispenser, setDispenser] = useState<DispenserType>(firstPreset.dispenser);
  const [heaterType, setHeaterType] = useState<HeaterType>(
    firstPreset.useSpiritBurner ? 'spirit_burner' : 'hotplate'
  );
  const [showGasCollection, setShowGasCollection] = useState<boolean>(
    Boolean(firstPreset.useGasCollection)
  );
  const [stirring, setStirring] = useState<boolean>(true);
  const [heatingOn, setHeatingOn] = useState<boolean>(Boolean(firstPreset.recommendedHeatC));
  const [heaterTargetC, setHeaterTargetC] = useState<number>(firstPreset.recommendedHeatC ?? 80);
  const [showPhMeter, setShowPhMeter] = useState<boolean>(true);
  const [showThermometer, setShowThermometer] = useState<boolean>(true);

  const initialHydrated = useMemo(() => hydratePreset(firstPreset, isEn), []);
  const [vesselState, setVesselState] = useState<VesselState>(initialHydrated.state);
  const [logs, setLogs] = useState<LogEntry[]>(initialHydrated.logs);
  const [lastEvents, setLastEvents] = useState<ReactionEvent[]>(initialHydrated.events);

  // Batch staging basket (up to 5 simultaneous reagents)
  const [batchItems, setBatchItems] = useState<BatchItem[]>(() => hydratePresetBatch(firstPreset));
  const batchSeqRef = useRef(1);

  // Reagent composer state
  const [modeTab, setModeTab] = useState<'presets' | 'batch' | 'mixer'>('presets');
  const [tierFilter, setTierFilter] = useState<'all' | LabPreset['tier']>('all');
  const [catFilter, setCatFilter] = useState<'all' | ReagentCategory>('all');
  const [reagentId, setReagentId] = useState<string>(firstPreset.suggestedAddition.reagentId);
  const [addVolMl, setAddVolMl] = useState<number>(firstPreset.suggestedAddition.volumeMl ?? 25);
  const [addMolarity, setAddMolarity] = useState<number>(firstPreset.suggestedAddition.molarity ?? 1.0);
  const [addGrams, setAddGrams] = useState<number>(firstPreset.suggestedAddition.grams ?? 2.0);
  const [isDripping, setIsDripping] = useState<boolean>(false);

  // Animation burst nonces
  const [gasBurstNonce, setGasBurstNonce] = useState(0);
  const [dropBurstNonce, setDropBurstNonce] = useState(0);
  const [solidBurstNonce, setSolidBurstNonce] = useState(0);
  const [solidBurstHex, setSolidBurstHex] = useState('#CBD5E1');
  const [activeChartTab, setActiveChartTab] = useState<Lab3DChartTab>('equations');

  const selectedReagent = useMemo(() => getReagentById(reagentId), [reagentId]);
  const maxMolarity = selectedReagent.maxMolarity ?? 2.0;
  const metrics = useMemo(() => computeVesselMetrics(vesselState), [vesselState]);

  const filteredPresets = useMemo(
    () =>
      tierFilter === 'all'
        ? LAB_PRESETS
        : LAB_PRESETS.filter((p) => p.tier === tierFilter),
    [tierFilter]
  );

  const filteredReagents = useMemo(
    () =>
      catFilter === 'all'
        ? REAGENT_LIBRARY
        : REAGENT_LIBRARY.filter((r) => r.category === catFilter),
    [catFilter]
  );

  // Gentle thermal relaxation / hotplate or spirit burner heating loop
  const heatRef = useRef({ heatingOn, heaterTargetC, volumeMl: vesselState.volumeMl });
  heatRef.current = { heatingOn, heaterTargetC, volumeMl: vesselState.volumeMl };

  const dripTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setVesselState((prev) => {
        if (prev.volumeMl < 2) return prev;
        const target = heatRef.current.heatingOn ? heatRef.current.heaterTargetC : 25;
        const diff = target - prev.temperatureC;
        if (Math.abs(diff) < 0.08) return prev;
        const rate = heatRef.current.heatingOn ? 0.06 : 0.008;
        const nextT = Math.max(2, Math.min(100, prev.temperatureC + diff * rate));
        return { ...prev, temperatureC: nextT };
      });
    }, 250);
    return () => {
      window.clearInterval(id);
      if (dripTimerRef.current !== null) {
        window.clearTimeout(dripTimerRef.current);
        dripTimerRef.current = null;
      }
    };
  }, []);

  const performAddition = (
    targetReagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number },
    isSingleDrop = false
  ) => {
    const def = getReagentById(targetReagentId);
    const res = addReagentToVessel(vesselState, targetReagentId, opts);
    setVesselState(res.nextState);
    setLastEvents(res.events);

    if (def.phase === 's') {
      setSolidBurstHex(def.solidHex ?? '#CBD5E1');
      setSolidBurstNonce((n) => n + 1);
    } else {
      setDropBurstNonce((n) => n + 1);
    }

    if (res.gasPulseIntensity > 0.04) {
      setGasBurstNonce((n) => n + 1);
    }

    if (isSingleDrop) {
      setIsDripping(true);
      if (dripTimerRef.current !== null) window.clearTimeout(dripTimerRef.current);
      dripTimerRef.current = window.setTimeout(() => {
        dripTimerRef.current = null;
        setIsDripping(false);
      }, 320);
    }

    setLogs((prev) => [
      ...prev,
      {
        step: prev.length + 1,
        timeSec: prev.length * 4,
        actionLabel: `+${formatDoseLabel(targetReagentId, opts, isSingleDrop)}`,
        equations: res.events.map((e) => e.equation),
        pH: res.metrics.pH,
        temperatureC: res.nextState.temperatureC,
        enthalpyKj: res.totalEnthalpyKj,
        precipitateG: res.metrics.precipitateTotalG,
        gasMl: res.metrics.gasTotalMl,
        note: isEn ? res.events[0]?.description.en ?? '' : res.events[0]?.description.vi ?? '',
      },
    ]);
  };

  const handleQueueCurrent = () => {
    if (batchItems.length >= 5) return;
    const item: BatchItem = {
      id: `b-${batchSeqRef.current++}`,
      reagentId: selectedReagent.id,
      ...(selectedReagent.phase === 's'
        ? { grams: addGrams }
        : { volumeMl: addVolMl, molarity: selectedReagent.id === 'H2O' ? undefined : addMolarity }),
    };
    setBatchItems((prev) => [...prev, item]);
    setModeTab('batch');
  };

  const handleRemoveBatchItem = (id: string) => {
    setBatchItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleMixBatch = (resetFirst: boolean) => {
    if (batchItems.length === 0) return;
    const baseState = resetFirst
      ? createEmptyVessel(vesselState.indicator, 25)
      : vesselState;
    const res = mixBatchInVessel(baseState, batchItems);
    setVesselState(res.nextState);
    setLastEvents(res.events);
    setDropBurstNonce((n) => n + 1);
    if (res.gasPulseIntensity > 0.04) {
      setGasBurstNonce((n) => n + 1);
    }

    const summary = batchItems.map((it) => formatDoseLabel(it.reagentId, it)).join(' + ');
    const entry: LogEntry = {
      step: resetFirst ? 1 : logs.length + 1,
      timeSec: resetFirst ? 0 : logs.length * 4,
      actionLabel: `[Batch] ${summary}`,
      equations: res.events.map((e) => e.equation),
      pH: res.metrics.pH,
      temperatureC: res.nextState.temperatureC,
      enthalpyKj: res.totalEnthalpyKj,
      precipitateG: res.metrics.precipitateTotalG,
      gasMl: res.metrics.gasTotalMl,
      note: isEn ? res.events[0]?.description.en ?? '' : res.events[0]?.description.vi ?? '',
    };
    setLogs((prev) => (resetFirst ? [entry] : [...prev, entry]));
    if (res.metrics.oxidationSteps.length > 0 || res.metrics.safetyAlerts.length > 0) {
      setActiveChartTab('redox');
    } else {
      setActiveChartTab('equations');
    }
  };

  const handleLoadPreset = (preset: LabPreset) => {
    setSelectedPresetId(preset.id);
    setVessel(preset.vessel);
    setDispenser(preset.dispenser);
    setHeaterType(preset.useSpiritBurner ? 'spirit_burner' : 'hotplate');
    setShowGasCollection(Boolean(preset.useGasCollection));
    setHeatingOn(Boolean(preset.recommendedHeatC));
    if (preset.recommendedHeatC) setHeaterTargetC(preset.recommendedHeatC);
    const hydrated = hydratePreset(preset, isEn);
    setVesselState(hydrated.state);
    setLogs(hydrated.logs);
    setLastEvents(hydrated.events);
    setBatchItems(hydratePresetBatch(preset));

    const sug = preset.suggestedAddition;
    const def = getReagentById(sug.reagentId);
    setReagentId(sug.reagentId);
    setAddVolMl(sug.volumeMl ?? def.defaultVolMl ?? 25);
    setAddMolarity(sug.molarity ?? def.defaultMolarity ?? 1.0);
    setAddGrams(sug.grams ?? def.defaultGrams ?? 2.0);
  };

  const handleClearVessel = () => {
    setHeatingOn(false);
    setVesselState(createEmptyVessel('none', 25));
    setLogs([]);
    setLastEvents([]);
  };

  const handlePickReagent = (id: string) => {
    const def = getReagentById(id);
    setReagentId(id);
    if (def.defaultVolMl) setAddVolMl(def.defaultVolMl);
    if (def.defaultMolarity) setAddMolarity(def.defaultMolarity);
    if (def.defaultGrams) setAddGrams(def.defaultGrams);
  };

  const handleIndicatorChange = (nextInd: LabIndicatorId) => {
    setVesselState((prev) => ({ ...prev, indicator: nextInd }));
  };

  const handleExportCsv = () => {
    const csv = buildLabLogCsv(logs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chemistry-lab-3d-${selectedPresetId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activePreset = LAB_PRESETS.find((p) => p.id === selectedPresetId) ?? firstPreset;
  const topAlert = metrics.safetyAlerts[0] ?? null;

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.035) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
    >
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {/* Top Ribbon */}
        <header className="mb-5 flex flex-col gap-4 border-b border-cyan-500/20 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <button
              type="button"
              onClick={() => onNavigate('/chemistry')}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 transition-colors hover:text-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isEn ? 'Back to Chemistry Lab' : 'Quay lại Chemistry Lab'}</span>
            </button>
            <h1 className="font-display text-2xl font-medium tracking-tight text-cyan-50 sm:text-3xl">
              {isEn ? '3D Virtual Chemistry Workbench' : 'Phòng Thí Nghiệm Hóa Học 3D Đa Năng'}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>
                {isEn
                  ? 'Redox HNO₃ · Complexes · Iron Oxides · Multi-Reagent Batch Mix'
                  : 'Oxi hóa HNO₃ · Phức chất · Oxit sắt · Trộn hỗn hợp nhiều chất'}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/chemistry/titration')}
                className="text-cyan-300 hover:underline"
              >
                {isEn ? 'Switch to pH Titration Lab →' : 'Mở Chuẩn độ pH chuyên sâu →'}
              </button>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Vessel selector */}
            <div className="flex items-center gap-1 rounded-lg border border-cyan-500/20 bg-[#0A1224] p-1">
              {VESSEL_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVessel(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    vessel === opt.id
                      ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? opt.en : opt.vi}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleClearVessel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isEn ? 'Empty' : 'Rửa bình'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/25 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </header>

        {/* Main Split Console */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Left Control Column */}
          <aside className="w-full shrink-0 space-y-4 lg:w-[368px]">
            {/* Mode Switch: Presets | Batch Basket | Free Mixer */}
            <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-[#040814] p-1">
                <button
                  type="button"
                  onClick={() => setModeTab('presets')}
                  className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    modeTab === 'presets'
                      ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? `Presets (${LAB_PRESETS.length})` : `Kịch bản (${LAB_PRESETS.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setModeTab('batch')}
                  className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    modeTab === 'batch'
                      ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? `Batch (${batchItems.length}/5)` : `Giỏ trộn (${batchItems.length}/5)`}
                </button>
                <button
                  type="button"
                  onClick={() => setModeTab('mixer')}
                  className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    modeTab === 'mixer'
                      ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? `Reagents (${REAGENT_LIBRARY.length})` : `Chất (${REAGENT_LIBRARY.length})`}
                </button>
              </div>

              {modeTab === 'presets' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {TIER_FILTERS.map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setTierFilter(tf.id)}
                        className={`rounded-md px-2 py-0.5 text-[11px] transition-colors ${
                          tierFilter === tf.id
                            ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                            : 'border border-transparent bg-[#040814] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isEn ? tf.en : tf.vi}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-[250px] space-y-1.5 overflow-y-auto pr-1">
                    {filteredPresets.map((p) => {
                      const active = p.id === selectedPresetId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleLoadPreset(p)}
                          className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-cyan-400/60 bg-cyan-400/12 text-cyan-50'
                              : 'border-cyan-500/15 bg-[#040814] text-slate-200 hover:border-cyan-400/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-medium">
                            <span>{isEn ? p.title.en : p.title.vi}</span>
                            <span
                              className={`shrink-0 font-mono text-[10px] ${
                                p.tier === 'advanced' ? 'text-amber-300' : 'text-slate-400'
                              }`}
                            >
                              {p.tier === 'advanced'
                                ? isEn ? 'Adv.' : 'Nâng cao'
                                : p.tier === 'intermediate'
                                  ? isEn ? 'Interm.' : 'Trung cấp'
                                  : isEn ? 'Basic' : 'Cơ bản'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                            {isEn ? p.summary.en : p.summary.vi}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {modeTab === 'batch' && (
                <div className="space-y-2.5">
                  <p className="text-[11px] leading-snug text-slate-400">
                    {isEn
                      ? 'Queue up to 5 reagents below, then stir and react the entire mixture at once.'
                      : 'Xếp tối đa 5 hóa chất vào giỏ, rồi khuấy trộn để phản ứng toàn bộ hỗn hợp cùng lúc.'}
                  </p>
                  <div className="max-h-[170px] space-y-1.5 overflow-y-auto pr-1">
                    {batchItems.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-cyan-500/25 bg-[#040814] p-3 text-center text-[11px] text-slate-400">
                        {isEn
                          ? 'Basket is empty. Click "+ Queue" below to add chemicals.'
                          : 'Giỏ đang trống. Chọn chất ở dưới và bấm "+ Giỏ trộn".'}
                      </div>
                    ) : (
                      batchItems.map((it, idx) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-mono text-slate-100">
                            <span className="mr-1.5 text-slate-500">{idx + 1}.</span>
                            {formatDoseLabel(it.reagentId, it)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveBatchItem(it.id)}
                            className="text-slate-400 transition-colors hover:text-red-300"
                            aria-label={isEn ? 'Remove item' : 'Xóa khỏi giỏ'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={batchItems.length === 0}
                      onClick={() => handleMixBatch(true)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-2.5 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Mix Fresh' : 'Trộn bình mới'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={batchItems.length === 0}
                      onClick={() => handleMixBatch(false)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-cyan-500/35 bg-[#040814] px-2.5 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400/60 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Pour Into' : 'Đổ gộp vào'}</span>
                    </button>
                  </div>
                </div>
              )}

              {modeTab === 'mixer' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1">
                    {CATEGORY_FILTERS.map((cf) => (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() => setCatFilter(cf.id)}
                        className={`rounded-md px-2 py-1 text-[11px] transition-colors ${
                          catFilter === cf.id
                            ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                            : 'border border-transparent bg-[#040814] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isEn ? cf.en : cf.vi}
                      </button>
                    ))}
                  </div>
                  <select
                    value={reagentId}
                    onChange={(e) => handlePickReagent(e.target.value)}
                    aria-label={isEn ? 'Select chemical reagent' : 'Chọn hóa chất'}
                    className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  >
                    {filteredReagents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.formula} — {isEn ? r.name.en : r.name.vi} ({r.phase})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>

            {/* Active Addition Controls */}
            <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                  {isEn ? 'Add Reagent' : 'Chọn liều & Thêm chất'}
                </h2>
                <span className="font-mono text-xs text-cyan-200">
                  {selectedReagent.formula} ({selectedReagent.phase})
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {isEn ? selectedReagent.note.en : selectedReagent.note.vi}
              </p>

              {selectedReagent.phase === 's' ? (
                <label className="block">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-300">{isEn ? 'Mass (g)' : 'Khối lượng (g)'}</span>
                    <span className="font-mono tabular-nums text-cyan-300">{addGrams.toFixed(1)} g</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={20}
                    step={0.2}
                    value={addGrams}
                    onChange={(e) => setAddGrams(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
              ) : (
                <>
                  <label className="block">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-300">{isEn ? 'Volume (mL)' : 'Thể tích (mL)'}</span>
                      <span className="font-mono tabular-nums text-cyan-300">{addVolMl.toFixed(0)} mL</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={60}
                      step={1}
                      value={addVolMl}
                      onChange={(e) => setAddVolMl(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                  {selectedReagent.id !== 'H2O' && (
                    <label className="block">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-300">{isEn ? 'Molarity (M)' : 'Nồng độ (M)'}</span>
                        <span className="font-mono tabular-nums text-cyan-300">
                          {addMolarity.toFixed(maxMolarity > 4 ? 1 : 2)} M
                          {selectedReagent.id === 'HNO3' && addMolarity >= 6 && (
                            <span className="ml-1.5 text-amber-300">
                              ({isEn ? 'conc.' : 'đặc'})
                            </span>
                          )}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={maxMolarity}
                        step={maxMolarity > 4 ? 0.5 : 0.05}
                        value={Math.min(addMolarity, maxMolarity)}
                        onChange={(e) => setAddMolarity(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </label>
                  )}
                </>
              )}

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    performAddition(
                      selectedReagent.id,
                      selectedReagent.phase === 's'
                        ? { grams: addGrams }
                        : { volumeMl: addVolMl, molarity: Math.min(addMolarity, maxMolarity) },
                      false
                    )
                  }
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-cyan-400 px-2 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Add' : 'Đổ vào'}</span>
                </button>

                <button
                  type="button"
                  disabled={batchItems.length >= 5}
                  onClick={handleQueueCurrent}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/12 px-2 text-xs font-medium text-cyan-100 transition-colors hover:bg-cyan-400/22 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  title={isEn ? 'Queue into multi-reagent batch basket' : 'Thêm vào giỏ phối trộn hỗn hợp'}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Queue' : '+ Giỏ'}</span>
                </button>

                {selectedReagent.phase !== 's' ? (
                  <button
                    type="button"
                    onClick={() =>
                      performAddition(
                        selectedReagent.id,
                        { volumeMl: 2, molarity: Math.min(addMolarity, maxMolarity) },
                        true
                      )
                    }
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/10 whitespace-nowrap"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    <span>+2 mL</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      performAddition(selectedReagent.id, { grams: 0.5 }, false)
                    }
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-2 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/10 whitespace-nowrap"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>+0.5 g</span>
                  </button>
                )}
              </div>
            </section>

            {/* Apparatus & Instruments */}
            <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                {isEn ? 'Lab Instruments' : 'Dụng cụ phòng thí nghiệm'}
              </h2>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDispenser('buret');
                    setShowGasCollection(false);
                  }}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    !showGasCollection && dispenser === 'buret'
                      ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-400'
                  }`}
                >
                  Buret
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDispenser('pipette');
                    setShowGasCollection(false);
                  }}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    !showGasCollection && dispenser === 'pipette'
                      ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-400'
                  }`}
                >
                  Pipet
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setHeaterType('hotplate')}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    heaterType === 'hotplate'
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-400'
                  }`}
                >
                  {isEn ? 'Hotplate' : 'Bếp khuấy từ'}
                </button>
                <button
                  type="button"
                  onClick={() => setHeaterType('spirit_burner')}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    heaterType === 'spirit_burner'
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                      : 'border-cyan-500/15 bg-[#040814] text-slate-400'
                  }`}
                >
                  {isEn ? 'Spirit Burner' : 'Đèn cồn 3D'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={stirring} onChange={(e) => setStirring(e.target.checked)} className="h-3.5 w-3.5 accent-cyan-400" />
                  <span>{isEn ? 'Stir bar' : 'Khuấy từ'}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showGasCollection}
                    onChange={(e) => setShowGasCollection(e.target.checked)}
                    className="h-3.5 w-3.5 accent-orange-400"
                  />
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3 w-3 text-orange-300" />
                    {isEn ? 'Gas jar' : 'Thu khí'}
                  </span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={showPhMeter} onChange={(e) => setShowPhMeter(e.target.checked)} className="h-3.5 w-3.5 accent-cyan-400" />
                  <span>{isEn ? 'pH meter' : 'pH kế số'}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={showThermometer} onChange={(e) => setShowThermometer(e.target.checked)} className="h-3.5 w-3.5 accent-cyan-400" />
                  <span>{isEn ? 'Thermometer' : 'Nhiệt kế'}</span>
                </label>
                <label className="col-span-2 inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={heatingOn} onChange={(e) => setHeatingOn(e.target.checked)} className="h-3.5 w-3.5 accent-amber-400" />
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3 w-3 text-amber-400" />
                    {heaterType === 'spirit_burner'
                      ? isEn ? 'Ignite Spirit Burner' : 'Đốt đèn cồn'
                      : isEn ? 'Turn On Hotplate' : 'Bật gia nhiệt'}
                  </span>
                </label>
              </div>

              {heatingOn && (
                <label className="block border-t border-cyan-500/15 pt-2.5">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-300">{isEn ? 'Target Temp' : 'Nhiệt độ mục tiêu'}</span>
                    <span className="font-mono tabular-nums text-amber-300">{heaterTargetC}°C</span>
                  </div>
                  <input
                    type="range"
                    min={35}
                    max={100}
                    step={5}
                    value={heaterTargetC}
                    onChange={(e) => setHeaterTargetC(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>
              )}

              <label className="block border-t border-cyan-500/15 pt-2.5">
                <span className="mb-1 block text-xs text-slate-300">
                  {isEn ? 'Color Indicator' : 'Chất chỉ thị màu'}
                </span>
                <select
                  value={vesselState.indicator}
                  onChange={(e) => handleIndicatorChange(e.target.value as LabIndicatorId)}
                  aria-label={isEn ? 'Color indicator' : 'Chọn chất chỉ thị màu'}
                  className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  {LAB_INDICATORS.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {isEn ? ind.name.en : ind.name.vi}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          </aside>

          {/* Right Main Stage */}
          <div className="min-w-0 flex-1 space-y-4">
            <Lab3DViewport
              vessel={vessel}
              dispenser={dispenser}
              heaterType={heaterType}
              showGasCollection={showGasCollection}
              metrics={metrics}
              volumeMl={vesselState.volumeMl}
              temperatureC={vesselState.temperatureC}
              stirring={stirring}
              heatingOn={heatingOn}
              heaterTargetC={heaterTargetC}
              showPhMeter={showPhMeter}
              showThermometer={showThermometer}
              isDripping={isDripping}
              gasBurstNonce={gasBurstNonce}
              dropBurstNonce={dropBurstNonce}
              solidBurstNonce={solidBurstNonce}
              solidBurstHex={solidBurstHex}
              activeLabel={isEn ? activePreset.title.en : activePreset.title.vi}
              isEn={isEn}
            />

            {/* Compact RSC Safety Banner (explicit icon + label, no border-l-4) */}
            {topAlert && (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
                  topAlert.severity === 'danger'
                    ? 'border-red-400/40 bg-red-950/35 text-red-100'
                    : 'border-amber-400/35 bg-amber-950/25 text-amber-100'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {topAlert.severity === 'danger' ? (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-red-300" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <p className="min-w-0">
                    <span className="font-semibold">
                      [{topAlert.severity === 'danger' ? (isEn ? 'DANGER' : 'NGUY HIỂM') : (isEn ? 'CAUTION' : 'LƯU Ý')}]{' '}
                      {isEn ? topAlert.title.en : topAlert.title.vi}:
                    </span>{' '}
                    <span className="opacity-90">
                      {isEn ? topAlert.guidance.en : topAlert.guidance.vi}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveChartTab('redox')}
                  className="shrink-0 font-mono text-[11px] underline underline-offset-2 opacity-90 hover:opacity-100"
                >
                  {isEn
                    ? `All alerts (${metrics.safetyAlerts.length}) & e⁻ table`
                    : `Xem (${metrics.safetyAlerts.length}) cảnh báo & e⁻`}
                </button>
              </div>
            )}

            {/* Crisp Numeric Readouts */}
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt className="text-[11px] text-slate-400">pH</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-cyan-300">
                  {metrics.pH.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">T (°C)</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-amber-300">
                  {vesselState.temperatureC.toFixed(1)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">V (mL)</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-slate-100">
                  {vesselState.volumeMl.toFixed(0)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">
                  {metrics.platedMetalG > 0.01
                    ? isEn ? 'Plated / Solid' : 'Bám KL / Rắn'
                    : isEn ? 'Precip. (g)' : 'Kết tủa (g)'}
                </dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-slate-100">
                  {(metrics.precipitateTotalG + metrics.platedMetalG).toFixed(2)} g
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">
                  {metrics.activeGasFormula
                    ? `${isEn ? 'Gas' : 'Khí'} ${metrics.activeGasFormula}`
                    : isEn ? 'Gas (mL)' : 'Khí thoát (mL)'}
                </dt>
                <dd
                  className={`font-mono text-lg font-medium tabular-nums ${
                    metrics.no2Intensity > 0.05 ? 'text-orange-300' : 'text-emerald-300'
                  }`}
                >
                  {metrics.gasTotalMl.toFixed(0)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">
                  {isEn ? 'Thermal' : 'Nhiệt trạng'}
                </dt>
                <dd className="pt-1 text-xs font-medium text-slate-200">
                  {metrics.thermalState === 'boiling'
                    ? isEn ? 'Boiling' : 'Đang sôi'
                    : metrics.thermalState === 'exothermic'
                      ? isEn ? 'Warm (Exo)' : 'Tỏa nhiệt'
                      : metrics.thermalState === 'endothermic'
                        ? isEn ? 'Cool (Endo)' : 'Thu nhiệt'
                        : isEn ? 'Ambient' : 'Bình thường'}
                </dd>
              </div>
            </dl>

            {/* Analytics, Redox & Log Tray */}
            <Lab3DCharts
              vesselState={vesselState}
              metrics={metrics}
              lastEvents={lastEvents}
              logs={logs}
              activeTab={activeChartTab}
              onChangeTab={setActiveChartTab}
              isEn={isEn}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
