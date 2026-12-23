import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  Flame,
  FlaskConical,
  Grid2x2,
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
  computeStoichiometryReport,
  computeVesselMetrics,
  createEmptyVessel,
  getReagentById,
  mixBatchInVessel,
  stepVesselKinetics,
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
import { Lab3DViewport, type PourAnimationTrigger } from '../chemistry/lab3d/Lab3DViewport';
import {
  Lab3DCharts,
  type Lab3DChartTab,
} from '../chemistry/lab3d/Lab3DCharts';
import { ReagentShelfDrawer } from '../chemistry/lab3d/ReagentShelfDrawer';
import {
  LiveReactionPanel,
  type CustomSystemDraft,
  type LiveFeedEvent,
  type LiveSample,
} from '../chemistry/lab3d/LiveReactionPanel';
import type { ParsedEquationResult } from '../chemistry/lab3d/equationParser';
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
  { id: 'salt', vi: 'Muối', en: 'Salt' },
  { id: 'oxidizer', vi: 'Oxi hóa', en: 'Oxidizer' },
  { id: 'halogen', vi: 'Halogen', en: 'Halogen' },
  { id: 'oxide', vi: 'Oxit', en: 'Oxide' },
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

interface ScheduledLabStep {
  atSec: number;
  kind: 'add' | 'heat' | 'cool';
  label: string;
  reagentId?: string;
  opts?: { volumeMl?: number; molarity?: number; grams?: number };
  targetTempC?: number;
}

function buildPresetSchedule(preset: LabPreset, isEn: boolean): ScheduledLabStep[] {
  const steps: ScheduledLabStep[] = [];
  let cursor = 0.25;

  if (preset.id === 'golden_rain_pbi2') {
    return [
      { atSec: 0.25, kind: 'add', label: isEn ? 'Pour Pb(NO₃)₂ 0.1 M' : 'Rót Pb(NO₃)₂ 0,1 M', reagentId: 'PbNO32', opts: { volumeMl: 25, molarity: 0.1 } },
      { atSec: 2.0, kind: 'add', label: isEn ? 'Pour KI 0.2 M (Golden Cloud)' : 'Rót KI 0,2 M (tạo mây vàng PbI₂)', reagentId: 'KI', opts: { volumeMl: 25, molarity: 0.2 } },
      { atSec: 5.0, kind: 'heat', label: isEn ? 'Heat to 90 °C (dissolve PbI₂)' : 'Đun nóng lên 90 °C (tan PbI₂)', targetTempC: 90 },
      { atSec: 12.0, kind: 'cool', label: isEn ? 'Cool down (Golden Rain crystallizes)' : 'Để nguội (kết tinh mưa vàng)', targetTempC: 25 },
    ];
  }
  if (preset.id === 'fe_hno3_passivation') {
    return [
      { atSec: 0.25, kind: 'add', label: isEn ? 'Pour H₂O 10 mL' : 'Rót H₂O 10 mL', reagentId: 'H2O', opts: { volumeMl: 10 } },
      { atSec: 1.3, kind: 'add', label: isEn ? 'Drop Fe 1.0 g' : 'Thả Fe 1,0 g', reagentId: 'Fe', opts: { grams: 1.0 } },
      { atSec: 2.6, kind: 'add', label: isEn ? 'Pour cold conc. HNO₃ (passivation)' : 'Rót HNO₃ đặc nguội (thụ động hóa)', reagentId: 'HNO3', opts: { volumeMl: 25, molarity: 12.0 } },
      { atSec: 6.2, kind: 'heat', label: isEn ? 'Heat ≥ 45 °C (break passive film)' : 'Đun lên 65 °C (phá màng thụ động)', targetTempC: 65 },
    ];
  }
  if (preset.id === 'cuso4_nh3_stepwise') {
    return [
      { atSec: 0.25, kind: 'add', label: isEn ? 'Pour CuSO₄ 0.35 M' : 'Rót CuSO₄ 0,35 M', reagentId: 'CuSO4', opts: { volumeMl: 30, molarity: 0.35 } },
      { atSec: 1.9, kind: 'add', label: isEn ? 'Step 1: Add NH₃ 10 mL' : 'Nấc 1: Rót NH₃ 10 mL (kết tủa)', reagentId: 'NH3', opts: { volumeMl: 10, molarity: 1.5 } },
      { atSec: 4.8, kind: 'add', label: isEn ? 'Step 2: Excess NH₃ 25 mL' : 'Nấc 2: NH₃ dư 25 mL (tạo phức)', reagentId: 'NH3', opts: { volumeMl: 25, molarity: 1.5 } },
    ];
  }
  if (preset.id === 'na2co3_hcl_stepwise') {
    return [
      { atSec: 0.25, kind: 'add', label: isEn ? 'Pour Na₂CO₃ 0.5 M' : 'Rót Na₂CO₃ 0,5 M', reagentId: 'Na2CO3', opts: { volumeMl: 30, molarity: 0.5 } },
      { atSec: 1.9, kind: 'add', label: isEn ? 'Step 1: Add HCl 12 mL (HCO₃⁻)' : 'Nấc 1: Nhỏ HCl 12 mL (chưa sủi khí)', reagentId: 'HCl', opts: { volumeMl: 12, molarity: 1.0 } },
      { atSec: 4.8, kind: 'add', label: isEn ? 'Step 2: Add HCl 20 mL (CO₂↑)' : 'Nấc 2: Nhỏ HCl 20 mL (sủi CO₂↑)', reagentId: 'HCl', opts: { volumeMl: 20, molarity: 1.0 } },
    ];
  }
  if (preset.id === 'feso4_naoh_air') {
    return [
      { atSec: 0.25, kind: 'add', label: isEn ? 'Pour FeSO₄ 0.4 M' : 'Rót FeSO₄ 0,4 M', reagentId: 'FeSO4', opts: { volumeMl: 30, molarity: 0.4 } },
      { atSec: 1.9, kind: 'add', label: isEn ? 'Pour NaOH 1.0 M (Fe(OH)₂↓)' : 'Rót NaOH 1,0 M (Fe(OH)₂↓ → hóa nâu)', reagentId: 'NaOH', opts: { volumeMl: 25, molarity: 1.0 } },
    ];
  }

  for (const add of preset.baseAdditions) {
    steps.push({
      atSec: cursor,
      kind: 'add',
      label: `${isEn ? 'Add' : 'Rót'} ${formatDoseLabel(add.reagentId, add)}`,
      reagentId: add.reagentId,
      opts: add,
    });
    cursor += 1.5;
  }

  steps.push({
    atSec: cursor + 0.3,
    kind: 'add',
    label: `${isEn ? 'Add' : 'Rót'} ${formatDoseLabel(preset.suggestedAddition.reagentId, preset.suggestedAddition)}`,
    reagentId: preset.suggestedAddition.reagentId,
    opts: preset.suggestedAddition,
  });

  if (preset.recommendedHeatC || preset.id === 'precip_cuoh2_heat') {
    steps.push({
      atSec: cursor + 2.8,
      kind: 'heat',
      label: isEn
        ? `Heat to ${preset.recommendedHeatC ?? 92} °C`
        : `Bật đun nóng ${preset.recommendedHeatC ?? 92} °C`,
      targetTempC: preset.recommendedHeatC ?? 92,
    });
  }

  return steps;
}

function buildCustomSchedule(draft: CustomSystemDraft, isEn: boolean): ScheduledLabStep[] {
  const mkOpts = (id: string, vol: number, molarity: number, grams: number) => {
    const def = getReagentById(id);
    if (def.phase === 's') return { grams };
    return {
      volumeMl: vol,
      molarity: def.id === 'H2O' ? undefined : Math.min(molarity, def.maxMolarity ?? 2.0),
    };
  };

  const optsA = mkOpts(draft.reagentA, draft.volA, draft.molarityA, draft.gramsA);
  const optsB = mkOpts(draft.reagentB, draft.volB, draft.molarityB, draft.gramsB);
  const steps: ScheduledLabStep[] = [
    {
      atSec: 0.25,
      kind: 'add',
      label: `${isEn ? 'Add A:' : 'Rót A:'} ${formatDoseLabel(draft.reagentA, optsA)}`,
      reagentId: draft.reagentA,
      opts: optsA,
    },
    {
      atSec: 2.0,
      kind: 'add',
      label: `${isEn ? 'Add B:' : 'Rót B:'} ${formatDoseLabel(draft.reagentB, optsB)}`,
      reagentId: draft.reagentB,
      opts: optsB,
    },
  ];
  if (draft.useC) {
    const optsC = mkOpts(draft.reagentC, draft.volC, draft.molarityC, draft.gramsC);
    steps.push({
      atSec: 3.9,
      kind: 'add',
      label: `${isEn ? 'Add C:' : 'Rót C:'} ${formatDoseLabel(draft.reagentC, optsC)}`,
      reagentId: draft.reagentC,
      opts: optsC,
    });
  }
  return steps;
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
  const [pourTrigger, setPourTrigger] = useState<PourAnimationTrigger>({
    nonce: 0,
    hex: '#E0F2FE',
    phase: 'aq',
    nucleationHex: null,
    isGoldenRain: false,
  });
  const [shelfOpen, setShelfOpen] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [lastAddedReagentId, setLastAddedReagentId] = useState<string | null>(
    firstPreset.baseAdditions[firstPreset.baseAdditions.length - 1]?.reagentId ?? null
  );
  const [lastAddedLabel, setLastAddedLabel] = useState<string | null>(() => {
    const last = firstPreset.baseAdditions[firstPreset.baseAdditions.length - 1];
    return last ? formatDoseLabel(last.reagentId, last) : null;
  });
  const [activeChartTab, setActiveChartTab] = useState<Lab3DChartTab>('equations');

  // Real-time reaction playback state
  const initialMetrics = useMemo(() => computeVesselMetrics(initialHydrated.state), [initialHydrated.state]);
  const [isLivePlaying, setIsLivePlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [simTimeSec, setSimTimeSec] = useState<number>(0);
  const [activeSystemTitle, setActiveSystemTitle] = useState<string>(
    isEn ? firstPreset.title.en : firstPreset.title.vi
  );
  const [activePhaseLabel, setActivePhaseLabel] = useState<string>(
    isEn ? 'Ready — press Play or pick a system' : 'Sẵn sàng — bấm Phát hoặc chọn hệ phản ứng'
  );
  const [progressRatio, setProgressRatio] = useState<number>(0);
  const [liveSamples, setLiveSamples] = useState<LiveSample[]>(() => [
    {
      t: 0,
      pH: initialMetrics.pH,
      tempC: initialHydrated.state.temperatureC,
      solidG: initialMetrics.precipitateTotalG + initialMetrics.platedMetalG,
      gasMl: initialMetrics.gasTotalMl,
      solutionHex: initialMetrics.solutionHex,
    },
  ]);
  const [feedEvents, setFeedEvents] = useState<LiveFeedEvent[]>(() =>
    initialHydrated.events
      .filter((e) => e.kind !== 'none')
      .map((e, idx) => ({
        id: `init-${idx}`,
        t: 0,
        kind: e.kind === 'passivation' ? 'passivation' : 'reaction',
        title: isEn ? 'Initial state' : 'Trạng thái ban đầu',
        equation: e.equation,
        enthalpyKj: e.enthalpyKj,
      }))
  );
  const [prevSnapshot, setPrevSnapshot] = useState<{
    pH: number;
    tempC: number;
    solidG: number;
    gasMl: number;
    solutionHex: string;
    colorLabel: string;
  } | null>(() => ({
    pH: initialMetrics.pH,
    tempC: initialHydrated.state.temperatureC,
    solidG: initialMetrics.precipitateTotalG + initialMetrics.platedMetalG,
    gasMl: initialMetrics.gasTotalMl,
    solutionHex: initialMetrics.solutionHex,
    colorLabel: isEn ? initialMetrics.colorLabel.en : initialMetrics.colorLabel.vi,
  }));

  const selectedReagent = useMemo(() => getReagentById(reagentId), [reagentId]);
  const maxMolarity = selectedReagent.maxMolarity ?? 2.0;
  const metrics = useMemo(() => computeVesselMetrics(vesselState), [vesselState]);
  const stoichiometryReport = useMemo(
    () => computeStoichiometryReport(vesselState, lastEvents),
    [vesselState, lastEvents]
  );
  const chartSectionRef = useRef<HTMLDivElement | null>(null);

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

  // Refs for real-time scheduler & kinetics loop (keeps React updaters pure)
  const heatRef = useRef({ heatingOn, heaterTargetC, stirring });
  heatRef.current = { heatingOn, heaterTargetC, stirring };

  const vesselStateRef = useRef(vesselState);
  vesselStateRef.current = vesselState;

  const isPlayingRef = useRef(isLivePlaying);
  isPlayingRef.current = isLivePlaying;

  const speedRef = useRef(playbackSpeed);
  speedRef.current = playbackSpeed;

  const simTimeRef = useRef(simTimeSec);
  simTimeRef.current = simTimeSec;

  const scheduleRef = useRef<ScheduledLabStep[]>([]);
  const scheduleIdxRef = useRef(0);
  const lastSampleTimeRef = useRef(0);
  const feedSeqRef = useRef(1);
  const lastGoldenNotifyRef = useRef(-10);
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;

  const dripTimerRef = useRef<number | null>(null);

  const pushLiveFeed = (entry: Omit<LiveFeedEvent, 'id'>) => {
    const id = `lf-${feedSeqRef.current++}`;
    setFeedEvents((prev) => [{ ...entry, id }, ...prev].slice(0, 40));
  };

  const recordSample = (state: VesselState, t: number, force = false) => {
    if (!force && t - lastSampleTimeRef.current < 0.25) return;
    lastSampleTimeRef.current = t;
    const m = computeVesselMetrics(state);
    const sample: LiveSample = {
      t,
      pH: m.pH,
      tempC: state.temperatureC,
      solidG: m.precipitateTotalG + m.platedMetalG,
      gasMl: m.gasTotalMl,
      solutionHex: m.solutionHex,
    };
    setLiveSamples((prev) => {
      const next = [...prev, sample];
      return next.length > 160 ? next.slice(next.length - 160) : next;
    });
  };

  const executeAdditionInternal = (
    targetReagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number },
    isSingleDrop = false,
    tOverride?: number
  ) => {
    const prevS = vesselStateRef.current;
    const prevM = computeVesselMetrics(prevS);
    setPrevSnapshot({
      pH: prevM.pH,
      tempC: prevS.temperatureC,
      solidG: prevM.precipitateTotalG + prevM.platedMetalG,
      gasMl: prevM.gasTotalMl,
      solutionHex: prevM.solutionHex,
      colorLabel: isEnRef.current ? prevM.colorLabel.en : prevM.colorLabel.vi,
    });

    const def = getReagentById(targetReagentId);
    const res = addReagentToVessel(prevS, targetReagentId, opts);
    vesselStateRef.current = res.nextState;
    setVesselState(res.nextState);
    setLastEvents(res.events);
    setLastAddedReagentId(targetReagentId);
    setLastAddedLabel(formatDoseLabel(targetReagentId, opts, isSingleDrop));

    setPourTrigger((prev) => ({
      nonce: prev.nonce + 1,
      hex: def.phase === 's' ? def.solidHex ?? '#CBD5E1' : def.solutionHex ?? '#E0F2FE',
      phase: def.phase,
      nucleationHex: res.nucleationHex,
      isGoldenRain: res.isGoldenRain,
    }));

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

    const tNow = tOverride ?? simTimeRef.current;
    const dPh = res.metrics.pH - prevM.pH;
    const dSolid =
      res.metrics.precipitateTotalG + res.metrics.platedMetalG -
      (prevM.precipitateTotalG + prevM.platedMetalG);
    const dGas = res.metrics.gasTotalMl - prevM.gasTotalMl;
    const parts: string[] = [];
    if (Math.abs(dPh) >= 0.05) parts.push(`ΔpH ${dPh >= 0 ? '+' : ''}${dPh.toFixed(2)}`);
    if (Math.abs(dSolid) >= 0.01) parts.push(`ΔRắn ${dSolid >= 0 ? '+' : ''}${dSolid.toFixed(2)} g`);
    if (Math.abs(dGas) >= 1) parts.push(`ΔKhí ${dGas >= 0 ? '+' : ''}${dGas.toFixed(0)} mL`);

    const primaryEv = res.events.find((e) => e.kind !== 'none') ?? res.events[0];
    pushLiveFeed({
      t: tNow,
      kind: primaryEv?.kind === 'passivation'
        ? 'passivation'
        : res.isGoldenRain
          ? 'crystallize'
          : primaryEv && primaryEv.kind !== 'none'
            ? 'reaction'
            : 'pour',
      title: `${isEnRef.current ? 'Added' : 'Rót'} ${formatDoseLabel(targetReagentId, opts, isSingleDrop)}`,
      equation: primaryEv?.kind !== 'none' ? primaryEv?.equation : undefined,
      deltaSummary: parts.join(' · ') || undefined,
      enthalpyKj: res.totalEnthalpyKj,
    });
    recordSample(res.nextState, tNow, true);

    setLogs((prev) => [
      ...prev,
      {
        step: prev.length + 1,
        timeSec: tNow,
        actionLabel: `+${formatDoseLabel(targetReagentId, opts, isSingleDrop)}`,
        equations: res.events.map((e) => e.equation),
        pH: res.metrics.pH,
        temperatureC: res.nextState.temperatureC,
        enthalpyKj: res.totalEnthalpyKj,
        precipitateG: res.metrics.precipitateTotalG,
        gasMl: res.metrics.gasTotalMl,
        note: isEnRef.current ? res.events[0]?.description.en ?? '' : res.events[0]?.description.vi ?? '',
      },
    ]);
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const dtWall = 0.12;
      const playing = isPlayingRef.current;
      const dtSim = playing ? dtWall * speedRef.current : 0;

      if (playing) {
        const nextT = simTimeRef.current + dtSim;
        simTimeRef.current = nextT;
        setSimTimeSec(nextT);

        // Execute scheduled steps due at nextT
        const sched = scheduleRef.current;
        while (
          scheduleIdxRef.current < sched.length &&
          sched[scheduleIdxRef.current].atSec <= nextT
        ) {
          const step = sched[scheduleIdxRef.current++];
          setActivePhaseLabel(step.label);
          if (step.kind === 'add' && step.reagentId) {
            executeAdditionInternal(step.reagentId, step.opts ?? {}, false, nextT);
          } else if (step.kind === 'heat' && step.targetTempC) {
            setHeatingOn(true);
            setHeaterTargetC(step.targetTempC);
            heatRef.current = { ...heatRef.current, heatingOn: true, heaterTargetC: step.targetTempC };
            pushLiveFeed({
              t: nextT,
              kind: 'heat',
              title: step.label,
            });
          } else if (step.kind === 'cool') {
            setHeatingOn(false);
            setHeaterTargetC(step.targetTempC ?? 25);
            heatRef.current = { ...heatRef.current, heatingOn: false, heaterTargetC: step.targetTempC ?? 25 };
            pushLiveFeed({
              t: nextT,
              kind: 'cool',
              title: step.label,
            });
          }
        }

        if (sched.length > 0) {
          const endAt = sched[sched.length - 1].atSec + 6;
          setProgressRatio(Math.min(1, nextT / Math.max(1, endAt)));
          if (scheduleIdxRef.current >= sched.length) {
            const mCur = computeVesselMetrics(vesselStateRef.current);
            if (mCur.isGoldenRainActive) {
              setActivePhaseLabel(
                isEnRef.current ? 'Golden rain recrystallizing…' : 'Đang kết tinh mưa vàng PbI₂…'
              );
            } else if (heatRef.current.heatingOn) {
              setActivePhaseLabel(
                isEnRef.current ? 'Heating & evolving kinetics…' : 'Đang gia nhiệt & biến đổi động học…'
              );
            } else {
              setActivePhaseLabel(
                isEnRef.current ? 'Live kinetics running' : 'Đang theo dõi động học trực tiếp'
              );
            }
          }
        } else {
          setProgressRatio(Math.min(1, (nextT % 20) / 20));
        }
      }

      const prev = vesselStateRef.current;
      if (prev.volumeMl < 2) return;

      const stepDt = playing ? Math.max(0.12, dtSim) : 0.12;
      const stepped = stepVesselKinetics(prev, stepDt, heatRef.current);
      if (stepped.nextState !== prev) {
        vesselStateRef.current = stepped.nextState;
        setVesselState(stepped.nextState);
        if (playing) {
          recordSample(stepped.nextState, simTimeRef.current);
        }
      }
      if (stepped.triggeredEvents.length > 0) {
        setLastEvents(stepped.triggeredEvents);
        const firstEv = stepped.triggeredEvents[0];
        pushLiveFeed({
          t: simTimeRef.current,
          kind: 'reaction',
          title: isEnRef.current ? 'Kinetic transition!' : 'Chuyển pha / phản ứng động học!',
          equation: firstEv.equation,
        });
      }
      if (stepped.goldenRainPulse && simTimeRef.current - lastGoldenNotifyRef.current > 4.5) {
        lastGoldenNotifyRef.current = simTimeRef.current;
        pushLiveFeed({
          t: simTimeRef.current,
          kind: 'crystallize',
          title: isEnRef.current
            ? 'PbI₂ golden crystals precipitating on cooling'
            : 'Tinh thể mưa vàng PbI₂ đang kết tinh khi nguội',
        });
      }
      if (stepped.gasPulse) {
        setGasBurstNonce((n) => n + 1);
      }
    }, 120);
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
    executeAdditionInternal(targetReagentId, opts, isSingleDrop);
  };

  const startLiveSchedule = (
    title: string,
    schedule: ScheduledLabStep[],
    indicator: LabIndicatorId = 'none',
    initialTempC = 25
  ) => {
    const empty = createEmptyVessel(indicator, initialTempC);
    vesselStateRef.current = empty;
    setVesselState(empty);
    setLogs([]);
    setLastEvents([]);
    setHeatingOn(false);
    setHeaterTargetC(80);
    heatRef.current = { ...heatRef.current, heatingOn: false, heaterTargetC: 80 };
    setLastAddedReagentId(null);
    setLastAddedLabel(null);

    const m0 = computeVesselMetrics(empty);
    setPrevSnapshot({
      pH: m0.pH,
      tempC: empty.temperatureC,
      solidG: 0,
      gasMl: 0,
      solutionHex: m0.solutionHex,
      colorLabel: isEn ? m0.colorLabel.en : m0.colorLabel.vi,
    });
    setLiveSamples([
      {
        t: 0,
        pH: m0.pH,
        tempC: empty.temperatureC,
        solidG: 0,
        gasMl: 0,
        solutionHex: m0.solutionHex,
      },
    ]);
    setFeedEvents([
      {
        id: `lf-${feedSeqRef.current++}`,
        t: 0,
        kind: 'info',
        title: `${isEn ? 'Starting:' : 'Bắt đầu hệ:'} ${title}`,
      },
    ]);
    simTimeRef.current = 0;
    lastSampleTimeRef.current = 0;
    lastGoldenNotifyRef.current = -10;
    setSimTimeSec(0);
    setProgressRatio(0);
    setActiveSystemTitle(title);
    setActivePhaseLabel(schedule[0]?.label ?? (isEn ? 'Running…' : 'Đang chạy…'));
    scheduleRef.current = schedule;
    scheduleIdxRef.current = 0;
    setIsLivePlaying(true);
  };

  const handleStartPresetRealtime = (preset: LabPreset) => {
    setSelectedPresetId(preset.id);
    setVessel(preset.vessel);
    setDispenser(preset.dispenser);
    setHeaterType(preset.useSpiritBurner ? 'spirit_burner' : 'hotplate');
    setShowGasCollection(Boolean(preset.useGasCollection));
    setBatchItems(hydratePresetBatch(preset));

    const sug = preset.suggestedAddition;
    const def = getReagentById(sug.reagentId);
    setReagentId(sug.reagentId);
    setAddVolMl(sug.volumeMl ?? def.defaultVolMl ?? 25);
    setAddMolarity(sug.molarity ?? def.defaultMolarity ?? 1.0);
    setAddGrams(sug.grams ?? def.defaultGrams ?? 2.0);

    const schedule = buildPresetSchedule(preset, isEn);
    startLiveSchedule(
      isEn ? preset.title.en : preset.title.vi,
      schedule,
      preset.indicator,
      preset.initialTempC
    );
  };

  const handleRunCustomSystem = (draft: CustomSystemDraft) => {
    const defA = getReagentById(draft.reagentA);
    const defB = getReagentById(draft.reagentB);
    const defC = draft.useC ? getReagentById(draft.reagentC) : null;
    const title = `${defA.formula} + ${defB.formula}${defC ? ` + ${defC.formula}` : ''}`;
    const schedule = buildCustomSchedule(draft, isEn);
    startLiveSchedule(title, schedule, vesselStateRef.current.indicator, 25);
  };

  const handleRunEquation = (parsed: ParsedEquationResult) => {
    if (!parsed.ok || parsed.steps.length === 0) return;

    // Auto-select appropriate vessel (e.g. Erlenmeyer for vigorous gas reactions)
    setVessel(parsed.suggestedVessel);
    const needsGasJar = parsed.steps.some((s) =>
      ['HNO3', 'H2SO4_conc'].includes(s.reagentId)
    ) && parsed.steps.some((s) => ['Fe', 'Cu', 'Zn', 'Mg'].includes(s.reagentId));
    setShowGasCollection(needsGasJar);

    // Chemically accurate pouring order:
    // 0: solvent (H2O), 1: solids/metals/reducing salts, 2: acids (establish exact pH before oxidizer!),
    // 3: strong oxidizers (KMnO4/KIO3/Br2/conc acids), 4: complexing ligand NH3 last (dissolves AgCl/Cu(OH)2)
    const hasSolidMetal = parsed.steps.some((s) =>
      ['Fe', 'Cu', 'Zn', 'Mg', 'CaCO3'].includes(s.reagentId)
    );
    const hasOxidizer = parsed.steps.some((s) =>
      ['KMnO4', 'KIO3', 'Br2'].includes(s.reagentId)
    );
    const hasAgOrCu = parsed.steps.some((s) =>
      ['AgNO3', 'CuSO4'].includes(s.reagentId)
    );

    const ordered = [...parsed.steps].sort((a, b) => {
      const rank = (id: string) => {
        if (id === 'H2O') return 0;
        const def = getReagentById(id);
        if (def.phase === 's') return 1;
        if (id === 'NH3' && hasAgOrCu) return 4;
        if (hasOxidizer && ['H2SO4', 'H2SO4_conc', 'HCl', 'HCl_conc', 'HNO3'].includes(id)) return 2;
        if (hasOxidizer && ['KMnO4', 'KIO3', 'Br2'].includes(id)) return 3;
        if (hasSolidMetal && ['HNO3', 'H2SO4_conc', 'HCl_conc', 'HCl', 'H2SO4'].includes(id)) return 3;
        return 1.5;
      };
      return rank(a.reagentId) - rank(b.reagentId);
    });

    const schedule: ScheduledLabStep[] = [];
    let cursor = 0.25;

    // Exact 50/50 split of the user's parsed dose for stepwise reactions!
    const hasCo3 = ordered.some((s) => s.reagentId === 'Na2CO3');
    const hclStep = ordered.find((s) => s.reagentId === 'HCl');
    const hasCu = ordered.some((s) => s.reagentId === 'CuSO4');
    const nh3Step = ordered.find((s) => s.reagentId === 'NH3');

    if (hasCo3 && hclStep && ordered.length === 2) {
      const co3 = ordered.find((s) => s.reagentId === 'Na2CO3')!;
      const totalVol = hclStep.opts.volumeMl ?? 25;
      const halfVol = Math.max(1, Number((totalVol / 2).toFixed(1)));
      const molHcl = hclStep.opts.molarity ?? 0.2;
      schedule.push({
        atSec: 0.25,
        kind: 'add',
        label: `${isEn ? 'Pour' : 'Rót'} ${formatDoseLabel(co3.reagentId, co3.opts)}`,
        reagentId: co3.reagentId,
        opts: co3.opts,
      });
      schedule.push({
        atSec: 1.9,
        kind: 'add',
        label: isEn ? `Step 1: ${halfVol} mL HCl (HCO₃⁻, no fizz)` : `Nấc 1: ${halfVol} mL HCl (tạo HCO₃⁻, chưa sủi khí)`,
        reagentId: 'HCl',
        opts: { volumeMl: halfVol, molarity: molHcl },
      });
      schedule.push({
        atSec: 4.5,
        kind: 'add',
        label: isEn ? `Step 2: ${halfVol} mL HCl (CO₂↑)` : `Nấc 2: ${halfVol} mL HCl còn lại (sủi CO₂↑)`,
        reagentId: 'HCl',
        opts: { volumeMl: halfVol, molarity: molHcl },
      });
      cursor = 6.5;
    } else if (hasCu && nh3Step && ordered.length === 2) {
      const cu = ordered.find((s) => s.reagentId === 'CuSO4')!;
      const totalVol = nh3Step.opts.volumeMl ?? 25;
      const halfVol = Math.max(1, Number((totalVol / 2).toFixed(1)));
      const molNh3 = nh3Step.opts.molarity ?? 0.4;
      schedule.push({
        atSec: 0.25,
        kind: 'add',
        label: `${isEn ? 'Pour' : 'Rót'} ${formatDoseLabel(cu.reagentId, cu.opts)}`,
        reagentId: cu.reagentId,
        opts: cu.opts,
      });
      schedule.push({
        atSec: 1.9,
        kind: 'add',
        label: isEn ? `Step 1: ${halfVol} mL NH₃ (Cu(OH)₂↓)` : `Nấc 1: ${halfVol} mL NH₃ (kết tủa Cu(OH)₂↓)`,
        reagentId: 'NH3',
        opts: { volumeMl: halfVol, molarity: molNh3 },
      });
      schedule.push({
        atSec: 4.5,
        kind: 'add',
        label: isEn ? `Step 2: ${halfVol} mL NH₃ ([Cu(NH₃)₄]²⁺)` : `Nấc 2: ${halfVol} mL NH₃ còn lại (tan phức xanh đậm)`,
        reagentId: 'NH3',
        opts: { volumeMl: halfVol, molarity: molNh3 },
      });
      cursor = 6.5;
    } else {
      for (const s of ordered) {
        schedule.push({
          atSec: cursor,
          kind: 'add',
          label: `${isEn ? 'Pour' : 'Rót'} ${formatDoseLabel(s.reagentId, s.opts)}`,
          reagentId: s.reagentId,
          opts: s.opts,
        });
        cursor += 1.75;
      }
    }

    if (parsed.detectedHeatC) {
      schedule.push({
        atSec: cursor + 0.8,
        kind: 'heat',
        label: isEn
          ? `Heat to ${parsed.detectedHeatC} °C`
          : `Đun nóng lên ${parsed.detectedHeatC} °C`,
        targetTempC: parsed.detectedHeatC,
      });
    }

    startLiveSchedule(
      `PTHH: ${parsed.raw}`,
      schedule,
      vesselStateRef.current.indicator,
      25
    );
  };

  const handleRestartSystem = () => {
    if (scheduleRef.current.length > 0) {
      startLiveSchedule(
        activeSystemTitle,
        scheduleRef.current,
        vesselStateRef.current.indicator,
        25
      );
      return;
    }
    const preset = LAB_PRESETS.find((p) => p.id === selectedPresetId) ?? firstPreset;
    handleStartPresetRealtime(preset);
  };

  const handleTogglePlay = () => {
    if (!isLivePlaying && scheduleRef.current.length === 0 && simTimeRef.current === 0) {
      const preset = LAB_PRESETS.find((p) => p.id === selectedPresetId) ?? firstPreset;
      handleStartPresetRealtime(preset);
      return;
    }
    setIsLivePlaying((v) => !v);
  };

  const handleQueueReagent = (
    targetReagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number }
  ) => {
    if (batchItems.length >= 5) return;
    const def = getReagentById(targetReagentId);
    const item: BatchItem = {
      id: `b-${batchSeqRef.current++}`,
      reagentId: def.id,
      ...(def.phase === 's'
        ? { grams: opts.grams ?? def.defaultGrams ?? 1.0 }
        : {
            volumeMl: opts.volumeMl ?? def.defaultVolMl ?? 25,
            molarity: def.id === 'H2O' ? undefined : opts.molarity ?? def.defaultMolarity ?? 0.5,
          }),
    };
    setBatchItems((prev) => [...prev, item]);
    setModeTab('batch');
  };

  const handleQueueCurrent = () => {
    handleQueueReagent(
      selectedReagent.id,
      selectedReagent.phase === 's'
        ? { grams: addGrams }
        : { volumeMl: addVolMl, molarity: selectedReagent.id === 'H2O' ? undefined : addMolarity }
    );
  };

  const handleRemoveBatchItem = (id: string) => {
    setBatchItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleMixBatch = (resetFirst: boolean) => {
    if (batchItems.length === 0) return;
    const baseState = resetFirst
      ? createEmptyVessel(vesselState.indicator, 25)
      : vesselStateRef.current;
    const res = mixBatchInVessel(baseState, batchItems);
    vesselStateRef.current = res.nextState;
    setVesselState(res.nextState);
    setLastEvents(res.events);
    setDropBurstNonce((n) => n + 1);
    const lastBatch = batchItems[batchItems.length - 1];
    const lastDef = getReagentById(lastBatch.reagentId);
    setLastAddedReagentId(lastBatch.reagentId);
    setLastAddedLabel(formatDoseLabel(lastBatch.reagentId, lastBatch));
    setPourTrigger((prev) => ({
      nonce: prev.nonce + 1,
      hex: lastDef.phase === 's' ? lastDef.solidHex ?? '#CBD5E1' : lastDef.solutionHex ?? '#E0F2FE',
      phase: lastDef.phase,
      nucleationHex: res.nucleationHex,
      isGoldenRain: res.isGoldenRain,
    }));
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
    setIsLivePlaying(false);
    scheduleRef.current = [];
    scheduleIdxRef.current = 0;
    setActiveSystemTitle(isEn ? preset.title.en : preset.title.vi);
    setActivePhaseLabel(
      isEn ? 'Loaded — press Play to run step by step' : 'Đã nạp — bấm Phát để xem diễn biến'
    );
    setProgressRatio(0);
    simTimeRef.current = 0;
    lastSampleTimeRef.current = 0;
    setSimTimeSec(0);

    const hydrated = hydratePreset(preset, isEn);
    vesselStateRef.current = hydrated.state;
    setVesselState(hydrated.state);
    setLogs(hydrated.logs);
    setLastEvents(hydrated.events);
    setBatchItems(hydratePresetBatch(preset));

    const mNow = computeVesselMetrics(hydrated.state);
    setPrevSnapshot({
      pH: mNow.pH,
      tempC: hydrated.state.temperatureC,
      solidG: mNow.precipitateTotalG + mNow.platedMetalG,
      gasMl: mNow.gasTotalMl,
      solutionHex: mNow.solutionHex,
      colorLabel: isEn ? mNow.colorLabel.en : mNow.colorLabel.vi,
    });
    setLiveSamples([
      {
        t: 0,
        pH: mNow.pH,
        tempC: hydrated.state.temperatureC,
        solidG: mNow.precipitateTotalG + mNow.platedMetalG,
        gasMl: mNow.gasTotalMl,
        solutionHex: mNow.solutionHex,
      },
    ]);
    setFeedEvents(
      hydrated.events
        .filter((e) => e.kind !== 'none')
        .map((e, idx) => ({
          id: `lp-${preset.id}-${idx}-${Date.now()}`,
          t: 0,
          kind: e.kind === 'passivation' ? 'passivation' : 'reaction',
          title: isEn ? 'Loaded system' : 'Hệ đã nạp',
          equation: e.equation,
          enthalpyKj: e.enthalpyKj,
        }))
    );

    const lastBase = preset.baseAdditions[preset.baseAdditions.length - 1];
    if (lastBase) {
      setLastAddedReagentId(lastBase.reagentId);
      setLastAddedLabel(formatDoseLabel(lastBase.reagentId, lastBase));
      const lastDef = getReagentById(lastBase.reagentId);
      const hasGold = hydrated.events.some((e) => e.isGoldenRain);
      const nucHex = hydrated.events.find((e) => e.nucleationHex)?.nucleationHex ?? null;
      if (hasGold || nucHex) {
        setPourTrigger((prev) => ({
          nonce: prev.nonce + 1,
          hex: lastDef.solutionHex ?? '#E0F2FE',
          phase: lastDef.phase,
          nucleationHex: nucHex,
          isGoldenRain: hasGold,
        }));
      }
    } else {
      setLastAddedReagentId(null);
      setLastAddedLabel(null);
    }

    const sug = preset.suggestedAddition;
    const def = getReagentById(sug.reagentId);
    setReagentId(sug.reagentId);
    setAddVolMl(sug.volumeMl ?? def.defaultVolMl ?? 25);
    setAddMolarity(sug.molarity ?? def.defaultMolarity ?? 1.0);
    setAddGrams(sug.grams ?? def.defaultGrams ?? 2.0);
  };

  const handleClearVessel = () => {
    setIsLivePlaying(false);
    scheduleRef.current = [];
    scheduleIdxRef.current = 0;
    simTimeRef.current = 0;
    lastSampleTimeRef.current = 0;
    setSimTimeSec(0);
    setProgressRatio(0);
    setActivePhaseLabel(isEn ? 'Empty vessel' : 'Bình rỗng');
    setHeatingOn(false);
    const empty = createEmptyVessel('none', 25);
    vesselStateRef.current = empty;
    setVesselState(empty);
    setLogs([]);
    setLastEvents([]);
    setLastAddedReagentId(null);
    setLastAddedLabel(null);
    setLiveSamples([]);
    setFeedEvents([]);
    setPrevSnapshot(null);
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
            {/* Primary Reactions / Stoichiometry Toggle */}
            <div className="flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveChartTab('equations');
                  chartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeChartTab !== 'stoichiometry'
                    ? 'border border-cyan-400/50 bg-cyan-400/20 text-cyan-100'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{isEn ? 'Reactions' : 'Phản ứng'}</span>
                <span className="font-mono text-[11px] tabular-nums text-cyan-300">
                  {lastEvents.filter((e) => e.kind !== 'none').length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveChartTab('stoichiometry');
                  chartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeChartTab === 'stoichiometry'
                    ? 'border border-cyan-400/50 bg-cyan-400/20 text-cyan-100'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEn ? 'Stoichiometry' : 'Tính toán'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShelfOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400 px-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              <span>{isEn ? 'Reagent Shelf' : 'Tủ hóa chất'}</span>
            </button>

            {/* Vessel selector */}
            <div className="flex items-center gap-1 rounded-lg border border-cyan-500/20 bg-[#0A1224] p-1">
              {VESSEL_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVessel(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isEn ? 'Empty' : 'Rửa bình'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/25 whitespace-nowrap shrink-0"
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
                  <button
                    type="button"
                    onClick={() => setShelfOpen(true)}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-400/12 px-3 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/22 whitespace-nowrap"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? `Open Visual Reagent Shelf (${REAGENT_LIBRARY.length})`
                        : `Mở Tủ hóa chất dạng thẻ (${REAGENT_LIBRARY.length})`}
                    </span>
                  </button>
                  <div className="flex flex-wrap gap-1">
                    {CATEGORY_FILTERS.map((cf) => (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() => setCatFilter(cf.id)}
                        className={`rounded-md px-2 py-1 text-[11px] whitespace-nowrap transition-colors ${
                          catFilter === cf.id
                            ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                            : 'border border-transparent bg-[#040814] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isEn ? cf.en : cf.vi}
                      </button>
                    ))}
                  </div>
                  <div className="grid max-h-[210px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                    {filteredReagents.map((r) => {
                      const active = r.id === reagentId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handlePickReagent(r.id)}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                              : 'border-cyan-500/15 bg-[#040814] text-slate-200 hover:border-cyan-400/40'
                          }`}
                        >
                          <div className="font-mono text-xs font-semibold text-cyan-200">
                            {r.formula}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {isEn ? r.name.en : r.name.vi}
                          </div>
                        </button>
                      );
                    })}
                  </div>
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
          <div className="min-w-0 flex-1 space-y-3">
            {/* Collapsible Reaction Summary Strip (video-inspired on dark cyan theme) */}
            {(() => {
              const primaryEv = lastEvents.find((e) => e.kind !== 'none') ?? lastEvents[0] ?? null;
              const phColor =
                metrics.pH < 5 ? '#F97316' : metrics.pH > 9 ? '#38BDF8' : '#22D3EE';
              return (
                <section className="rounded-xl border border-cyan-500/25 bg-[#0A1224] px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {primaryEv ? (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span className="text-[11px] font-medium text-cyan-300">
                            {primaryEv.kind === 'precipitation'
                              ? isEn ? 'Precipitation' : 'Tạo kết tủa'
                              : primaryEv.kind === 'redox'
                                ? isEn ? 'Redox' : 'Oxi hóa–khử'
                                : primaryEv.kind === 'gas'
                                  ? isEn ? 'Gas evolution' : 'Giải phóng khí'
                                  : primaryEv.kind === 'complexation'
                                    ? isEn ? 'Complexation' : 'Tạo phức chất'
                                    : primaryEv.kind === 'neutralization'
                                      ? isEn ? 'Neutralization' : 'Trung hòa'
                                      : primaryEv.kind === 'passivation'
                                        ? isEn ? 'Passivation' : 'Thụ động hóa'
                                        : isEn ? 'Reaction' : 'Phản ứng'}
                          </span>
                          <span className="font-mono text-sm font-semibold text-slate-50">
                            {primaryEv.equation}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-300">
                          {isEn
                            ? 'Open Reagent Shelf to pour chemicals and observe live reactions.'
                            : 'Mở Tủ hóa chất để rót chất và quan sát phương trình phản ứng trực tiếp.'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-200">
                      <span className="whitespace-nowrap">
                        {vesselState.volumeMl.toFixed(0)} mL
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="whitespace-nowrap text-amber-300">
                        {vesselState.temperatureC.toFixed(1)} °C
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: phColor }}
                          aria-hidden="true"
                        />
                        <span>pH {metrics.pH.toFixed(2)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSummaryExpanded((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-[#040814] px-2 py-1 font-sans text-[11px] font-medium text-cyan-200 transition-colors hover:border-cyan-400/50 whitespace-nowrap shrink-0"
                      >
                        <span>
                          {summaryExpanded
                            ? isEn ? 'Less' : 'Thu gọn'
                            : isEn ? 'More' : 'Xem thêm'}
                        </span>
                        {summaryExpanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>

                  {summaryExpanded && (
                    <div className="mt-2.5 space-y-1.5 border-t border-cyan-500/15 pt-2.5 text-xs text-slate-300">
                      {primaryEv && (
                        <p>
                          {isEn ? primaryEv.description.en : primaryEv.description.vi}
                          {primaryEv.sourceRef && (
                            <span className="ml-2 font-mono text-[10px] text-slate-500">
                              ({primaryEv.sourceRef})
                            </span>
                          )}
                        </p>
                      )}
                      {metrics.isGoldenRainActive && (
                        <p className="font-mono text-[11px] tabular-nums text-amber-200">
                          PbI₂ Ksp(T): S({vesselState.temperatureC.toFixed(0)} °C) ={' '}
                          {metrics.pbI2SolubilityGPer100Ml.toFixed(3)} g/100 mL ·{' '}
                          {isEn ? 'solid' : 'kết tủa'} {metrics.precipitatedPbI2G.toFixed(3)} g ·{' '}
                          {isEn ? 'dissolved' : 'hòa tan'} {metrics.dissolvedPbI2G.toFixed(3)} g
                        </p>
                      )}
                      {metrics.passivatedMetals.length > 0 && (
                        <p className="text-[11px] text-amber-200">
                          [{isEn ? 'PASSIVATED' : 'THỤ ĐỘNG HÓA'}] {metrics.passivatedMetals.join(', ')}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              );
            })()}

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
              pourTrigger={pourTrigger}
              activeLabel={isEn ? activePreset.title.en : activePreset.title.vi}
              isEn={isEn}
              onToggleHeating={() => setHeatingOn((v) => !v)}
              onToggleStirring={() => setStirring((v) => !v)}
            />

            {/* Real-Time Reaction Process Viewer & Live System Selector */}
            <LiveReactionPanel
              isPlaying={isLivePlaying}
              speed={playbackSpeed}
              simTimeSec={simTimeSec}
              activePhaseLabel={activePhaseLabel}
              progressRatio={progressRatio}
              selectedPresetId={selectedPresetId}
              activeSystemTitle={activeSystemTitle}
              samples={liveSamples}
              feedEvents={feedEvents}
              metrics={metrics}
              temperatureC={vesselState.temperatureC}
              volumeMl={vesselState.volumeMl}
              heatingOn={heatingOn}
              heaterTargetC={heaterTargetC}
              stirring={stirring}
              prevSnapshot={prevSnapshot}
              lastEvents={lastEvents}
              isEn={isEn}
              onTogglePlay={handleTogglePlay}
              onRestartSystem={handleRestartSystem}
              onChangeSpeed={setPlaybackSpeed}
              onSelectPresetRealtime={handleStartPresetRealtime}
              onRunCustomSystem={handleRunCustomSystem}
              onRunEquation={handleRunEquation}
              onInjectReagentLive={(id, opts) => {
                if (!isLivePlaying) setIsLivePlaying(true);
                executeAdditionInternal(id, opts, false);
              }}
              onToggleHeating={() => setHeatingOn((v) => !v)}
              onChangeTargetTemp={setHeaterTargetC}
              onToggleStirring={() => setStirring((v) => !v)}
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

            {/* Analytics, Stoichiometry, Redox & Log Tray */}
            <div ref={chartSectionRef}>
              <Lab3DCharts
                vesselState={vesselState}
                metrics={metrics}
                lastEvents={lastEvents}
                logs={logs}
                stoichiometryReport={stoichiometryReport}
                activeTab={activeChartTab}
                onChangeTab={setActiveChartTab}
                isEn={isEn}
              />
            </div>
          </div>
        </div>
      </main>

      <ReagentShelfDrawer
        open={shelfOpen}
        onClose={() => setShelfOpen(false)}
        onPourReagent={(id, opts) => performAddition(id, opts, false)}
        onQueueReagent={handleQueueReagent}
        feedHistory={vesselState.feedHistory}
        lastAddedReagentId={lastAddedReagentId}
        lastAddedLabel={lastAddedLabel}
        onEditLastReagent={(id) => handlePickReagent(id)}
        onClearLastHint={() => {
          setLastAddedReagentId(null);
          setLastAddedLabel(null);
        }}
        batchCount={batchItems.length}
        isEn={isEn}
      />
    </div>
  );
}
