import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  PropulsionStage3D,
  type PropulsionCamPreset,
} from '../propulsion/PropulsionStage3D';
import {
  deletePropulsionRun,
  loadSavedPropulsionRuns,
  savePropulsionRun,
} from '../propulsion/propulsionStore';
import {
  computeStirlingCycle,
  computeVcrCycle,
  computeWankelCycle,
  DEFAULT_STIRLING_PARAMS,
  DEFAULT_VCR_PARAMS,
  DEFAULT_WANKEL_PARAMS,
} from '../propulsion/thermoEngine';
import {
  computeLinearSrmSim,
  computeServoMicrostepSim,
  computeSyncExcitedSim,
  DEFAULT_LINEAR_SRM_PARAMS,
  DEFAULT_SERVO_MICROSTEP_PARAMS,
  DEFAULT_SYNC_EXCITED_PARAMS,
} from '../propulsion/emEngine';
import {
  computeFusionMhdSim,
  computeIonHallSim,
  computeTurbofanScramjetSim,
  DEFAULT_FUSION_MHD_PARAMS,
  DEFAULT_ION_HALL_PARAMS,
  DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
} from '../propulsion/aeroPlasmaEngine';
import type {
  FusionMhdParams,
  IonHallParams,
  LinearSrmParams,
  PropulsionGroupId,
  SavedPropulsionRun,
  ServoMicrostepParams,
  StirlingParams,
  SyncExcitedParams,
  TurbofanScramjetParams,
  VcrParams,
  WankelParams,
} from '../propulsion/types';

interface PropulsionLabPageProps {
  initialEngineId?: string;
  onNavigate: (path: string) => void;
}

type ActiveP1EngineId = 'vcr_engine' | 'wankel_rotary' | 'stirling_multistage';
type ActiveP2EngineId = 'sync_excited' | 'servo_microstep' | 'linear_srm';
type ActiveP3EngineId = 'turbofan_scramjet' | 'ion_hall' | 'fusion_mhd';

const P1_ENGINES: Array<{
  id: ActiveP1EngineId;
  titleVi: string;
  titleEn: string;
  badgeVi: string;
  badgeEn: string;
}> = [
  {
    id: 'vcr_engine',
    titleVi: '1. Động cơ Tỉ số nén Biến thiên (VCR)',
    titleEn: '1. Variable Compression Ratio (VCR)',
    badgeVi: '8:1 – 14:1 · Tăng áp 5 xi-lanh',
    badgeEn: '8:1 – 14:1 · 5-Cyl Turbo',
  },
  {
    id: 'wankel_rotary',
    titleVi: '2. Động cơ Xoay Wankel',
    titleEn: '2. Wankel Rotary Epitrochoid',
    badgeVi: 'Rotor 3:1 · Đỉnh làm kín Apex',
    badgeEn: '3:1 Rotor · Epitrochoid',
  },
  {
    id: 'stirling_multistage',
    titleVi: '3. Động cơ Stirling Chu trình Kín',
    titleEn: '3. Multi-Stage Closed Stirling',
    badgeVi: 'Khí Helium · Bộ hồi nhiệt',
    badgeEn: 'Helium Loop · Regenerator',
  },
];

const P2_ENGINES: Array<{
  id: ActiveP2EngineId;
  titleVi: string;
  titleEn: string;
  badgeVi: string;
  badgeEn: string;
}> = [
  {
    id: 'sync_excited',
    titleVi: '4. Đồng bộ Kích từ Điều chỉnh',
    titleEn: '4. Adjustable Field Synchronous',
    badgeVi: 'Đồ thị chữ V · Góc tải δ & cosφ',
    badgeEn: 'V-Curve · Torque Angle δ & PF',
  },
  {
    id: 'servo_microstep',
    titleVi: '5. Servo & Động cơ Bước Vi bước',
    titleEn: '5. Servo PID/FOC & Microstepping',
    badgeVi: 'Encoder vòng kín · Chia 1/32 bước',
    badgeEn: 'Closed-Loop Encoder · 1/32 Microstep',
  },
  {
    id: 'linear_srm',
    titleVi: '6. Tuyến tính & Từ trở Chuyển mạch (SRM)',
    titleEn: '6. Linear & Switched Reluctance (SRM)',
    badgeVi: 'Từ trở phi tuyến 6/4 & Ray trượt',
    badgeEn: '6/4 Reluctance & Linear Rail',
  },
];

const P3_ENGINES: Array<{
  id: ActiveP3EngineId;
  titleVi: string;
  titleEn: string;
  badgeVi: string;
  badgeEn: string;
}> = [
  {
    id: 'turbofan_scramjet',
    titleVi: '7. Tuốc-bin Cánh quạt & Scramjet Siêu thanh',
    titleEn: '7. High-Bypass Turbofan & Scramjet',
    badgeVi: 'Chu trình Brayton · Sóng xung kích xiên',
    badgeEn: 'Brayton Bypass · Oblique Shock Mach',
  },
  {
    id: 'ion_hall',
    titleVi: '8. Động cơ Đẩy Ion & Hall (Tàu vũ trụ)',
    titleEn: '8. Hall-Effect & Gridded Ion Thruster',
    badgeVi: 'Xenon / Krypton · Gia tốc tĩnh điện',
    badgeEn: 'Xenon / Krypton · Electrostatic Isp',
  },
  {
    id: 'fusion_mhd',
    titleVi: '9. Nhiệt hạch Gương từ & Từ thủy động lực (MHD)',
    titleEn: '9. Magnetic Mirror Fusion & MHD Channel',
    badgeVi: 'Plasma β · Lực đẩy Lorentz J×B',
    badgeEn: 'Plasma β Confinement · J×B Lorentz',
  },
];

function resolveInitialSelection(raw?: string): {
  group: PropulsionGroupId;
  p1: ActiveP1EngineId;
  p2: ActiveP2EngineId;
  p3: ActiveP3EngineId;
} {
  if (raw === 'turbofan_scramjet' || raw === 'turbofan' || raw === 'scramjet') {
    return { group: 'jet_plasma', p1: 'vcr_engine', p2: 'sync_excited', p3: 'turbofan_scramjet' };
  }
  if (raw === 'ion_hall' || raw === 'ion' || raw === 'hall') {
    return { group: 'jet_plasma', p1: 'vcr_engine', p2: 'sync_excited', p3: 'ion_hall' };
  }
  if (raw === 'fusion_mhd' || raw === 'fusion' || raw === 'mhd') {
    return { group: 'jet_plasma', p1: 'vcr_engine', p2: 'sync_excited', p3: 'fusion_mhd' };
  }
  if (raw === 'sync_excited' || raw === 'sync') {
    return { group: 'em_control', p1: 'vcr_engine', p2: 'sync_excited', p3: 'turbofan_scramjet' };
  }
  if (raw === 'servo_microstep' || raw === 'servo') {
    return { group: 'em_control', p1: 'vcr_engine', p2: 'servo_microstep', p3: 'turbofan_scramjet' };
  }
  if (raw === 'linear_srm' || raw === 'srm') {
    return { group: 'em_control', p1: 'vcr_engine', p2: 'linear_srm', p3: 'turbofan_scramjet' };
  }
  if (raw === 'wankel_rotary' || raw === 'wankel') {
    return { group: 'thermo', p1: 'wankel_rotary', p2: 'sync_excited', p3: 'turbofan_scramjet' };
  }
  if (raw === 'stirling_multistage' || raw === 'stirling') {
    return { group: 'thermo', p1: 'stirling_multistage', p2: 'sync_excited', p3: 'turbofan_scramjet' };
  }
  return { group: 'thermo', p1: 'vcr_engine', p2: 'sync_excited', p3: 'turbofan_scramjet' };
}

export function PropulsionLabPage({ initialEngineId, onNavigate }: PropulsionLabPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const initSel = resolveInitialSelection(initialEngineId);
  const [activeGroup, setActiveGroup] = useState<PropulsionGroupId>(initSel.group);
  const [engineId, setEngineId] = useState<ActiveP1EngineId>(initSel.p1);
  const [p2EngineId, setP2EngineId] = useState<ActiveP2EngineId>(initSel.p2);
  const [p3EngineId, setP3EngineId] = useState<ActiveP3EngineId>(initSel.p3);

  // Phase 1 Engine parameters
  const [vcrParams, setVcrParams] = useState<VcrParams>(() => ({ ...DEFAULT_VCR_PARAMS }));
  const [wankelParams, setWankelParams] = useState<WankelParams>(() => ({ ...DEFAULT_WANKEL_PARAMS }));
  const [stirlingParams, setStirlingParams] = useState<StirlingParams>(() => ({ ...DEFAULT_STIRLING_PARAMS }));

  // Phase 2 EM parameters
  const [syncParams, setSyncParams] = useState<SyncExcitedParams>(() => ({ ...DEFAULT_SYNC_EXCITED_PARAMS }));
  const [servoParams, setServoParams] = useState<ServoMicrostepParams>(() => ({ ...DEFAULT_SERVO_MICROSTEP_PARAMS }));
  const [srmParams, setSrmParams] = useState<LinearSrmParams>(() => ({ ...DEFAULT_LINEAR_SRM_PARAMS }));

  // Phase 3 Jet, Space & Plasma parameters
  const [turboParams, setTurboParams] = useState<TurbofanScramjetParams>(() => ({
    ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
  }));
  const [ionParams, setIonParams] = useState<IonHallParams>(() => ({ ...DEFAULT_ION_HALL_PARAMS }));
  const [fusionParams, setFusionParams] = useState<FusionMhdParams>(() => ({
    ...DEFAULT_FUSION_MHD_PARAMS,
  }));

  // 3D Playback & Cutaway state
  const [cycleProgress, setCycleProgress] = useState<number>(0.48);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(0.5);
  const [cutawayPct, setCutawayPct] = useState<number>(62);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [camReq, setCamReq] = useState<{ preset: PropulsionCamPreset; nonce: number } | null>(null);
  const [chartTab, setChartTab] = useState<'pv' | 'ts'>('pv');
  const [emChartTab, setEmChartTab] = useState<'primary' | 'secondary'>('primary');
  const [aeroChartTab, setAeroChartTab] = useState<'primary' | 'secondary'>('primary');

  // Saved runs
  const [savedRuns, setSavedRuns] = useState<SavedPropulsionRun[]>(() =>
    loadSavedPropulsionRuns()
  );

  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const [isStageInView, setIsStageInView] = useState<boolean>(true);

  // Sync URL prop change
  useEffect(() => {
    if (initialEngineId) {
      const resolved = resolveInitialSelection(initialEngineId);
      setActiveGroup(resolved.group);
      if (resolved.group === 'thermo') setEngineId(resolved.p1);
      if (resolved.group === 'em_control') setP2EngineId(resolved.p2);
      if (resolved.group === 'jet_plasma') setP3EngineId(resolved.p3);
    }
  }, [initialEngineId]);

  // Pause React playback ticks when 3D stage is scrolled offscreen
  useEffect(() => {
    const el = stageViewportRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsStageInView(entries[0].isIntersecting);
      },
      { threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Playback loop scaled cleanly without visual aliasing (pauses cleanly when hidden or offscreen)
  useEffect(() => {
    if (!isPlaying || !isStageInView) return;
    let raf = 0;
    let last = performance.now();
    const activeRpm =
      activeGroup === 'thermo'
        ? engineId === 'vcr_engine'
          ? vcrParams.rpm
          : engineId === 'wankel_rotary'
            ? wankelParams.rpm
            : stirlingParams.rpm
        : activeGroup === 'em_control'
          ? p2EngineId === 'sync_excited'
            ? syncParams.frequencyHz * 45
            : p2EngineId === 'servo_microstep'
              ? 2400
              : srmParams.speedRpmOrDmPerSec
          : p3EngineId === 'turbofan_scramjet'
            ? turboParams.mode === 'turbofan'
              ? 3200
              : 4600
            : 3800;
    const baseRate = 0.22 + (activeRpm / 8000) * 0.35;

    const tick = (now: number) => {
      raf = 0;
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setCycleProgress((prev) => (prev + dt * baseRate * speed) % 1);
      raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (!document.hidden && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    isPlaying,
    isStageInView,
    speed,
    activeGroup,
    engineId,
    p2EngineId,
    p3EngineId,
    vcrParams.rpm,
    wankelParams.rpm,
    stirlingParams.rpm,
    syncParams.frequencyHz,
    srmParams.speedRpmOrDmPerSec,
    turboParams.mode,
  ]);

  const result = useMemo(() => {
    if (engineId === 'vcr_engine') return computeVcrCycle(vcrParams);
    if (engineId === 'wankel_rotary') return computeWankelCycle(wankelParams);
    return computeStirlingCycle(stirlingParams);
  }, [engineId, vcrParams, wankelParams, stirlingParams]);

  const emResult = useMemo(() => {
    if (p2EngineId === 'sync_excited') return computeSyncExcitedSim(syncParams);
    if (p2EngineId === 'servo_microstep') return computeServoMicrostepSim(servoParams);
    return computeLinearSrmSim(srmParams);
  }, [p2EngineId, syncParams, servoParams, srmParams]);

  const aeroResult = useMemo(() => {
    if (p3EngineId === 'turbofan_scramjet') return computeTurbofanScramjetSim(turboParams);
    if (p3EngineId === 'ion_hall') return computeIonHallSim(ionParams);
    return computeFusionMhdSim(fusionParams);
  }, [p3EngineId, turboParams, ionParams, fusionParams]);

  const activePoint = useMemo(() => {
    const idx = Math.min(
      result.cyclePoints.length - 1,
      Math.max(0, Math.round(cycleProgress * (result.cyclePoints.length - 1)))
    );
    return result.cyclePoints[idx];
  }, [result, cycleProgress]);

  const activeEmPoint = useMemo(() => {
    const arr = emChartTab === 'primary' ? emResult.primaryCurve : emResult.secondaryCurve;
    const idx = Math.min(arr.length - 1, Math.max(0, Math.round(cycleProgress * (arr.length - 1))));
    return { point: arr[idx], idx };
  }, [emResult, emChartTab, cycleProgress]);

  const activeAeroPoint = useMemo(() => {
    const arr = aeroChartTab === 'primary' ? aeroResult.primaryCurve : aeroResult.secondaryCurve;
    const idx = Math.min(arr.length - 1, Math.max(0, Math.round(cycleProgress * (arr.length - 1))));
    return { point: arr[idx], idx };
  }, [aeroResult, aeroChartTab, cycleProgress]);

  const servoLiveAngleDeg = useMemo(() => {
    if (p2EngineId !== 'servo_microstep') return 180;
    const pts = emResult.primaryCurve;
    const idx = Math.min(pts.length - 1, Math.max(0, Math.round(cycleProgress * (pts.length - 1))));
    return pts[idx]?.primary ?? servoParams.targetAngleDeg;
  }, [p2EngineId, emResult, cycleProgress, servoParams.targetAngleDeg]);

  const syncTorqueAngleDeg = useMemo(() => {
    if (p2EngineId !== 'sync_excited') return 22;
    const parsed = parseFloat(emResult.metricC.value);
    return Number.isFinite(parsed) ? parsed : 22;
  }, [p2EngineId, emResult]);

  const fusionBeta = useMemo(() => {
    if (p3EngineId !== 'fusion_mhd' || fusionParams.concept !== 'fusion_mirror') return 0.32;
    const parsed = parseFloat(aeroResult.metricA.value);
    return Number.isFinite(parsed) ? parsed : 0.32;
  }, [p3EngineId, fusionParams.concept, aeroResult]);

  // P-V and T-S SVG Chart Geometry
  const chartSvg = useMemo(() => {
    const W = 600;
    const H = 200;
    const padL = 48;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = result.cyclePoints;
    const vols = pts.map((p) => p.volumeCc);
    const press = pts.map((p) => p.pressureBar);
    const temps = pts.map((p) => p.temperatureK);
    const ents = pts.map((p) => p.entropyIndex);

    const minV = Math.min(...vols) * 0.94;
    const maxV = Math.max(...vols) * 1.04;
    const minP = 0;
    const maxP = Math.max(10, Math.max(...press) * 1.12);

    const minS = Math.min(...ents) - 0.1;
    const maxS = Math.max(...ents) + 0.1;
    const minT = Math.min(...temps) * 0.85;
    const maxT = Math.max(...temps) * 1.08;

    const xV = (v: number) => padL + ((v - minV) / Math.max(1, maxV - minV)) * plotW;
    const yP = (p: number) => padT + plotH - ((p - minP) / Math.max(1, maxP - minP)) * plotH;
    const xS = (s: number) => padL + ((s - minS) / Math.max(0.05, maxS - minS)) * plotW;
    const yT = (t: number) => padT + plotH - ((t - minT) / Math.max(10, maxT - minT)) * plotH;

    const pvPath = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xV(pt.volumeCc).toFixed(1)} ${yP(pt.pressureBar).toFixed(1)}`)
      .join(' ') + ' Z';

    const tsPath = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xS(pt.entropyIndex).toFixed(1)} ${yT(pt.temperatureK).toFixed(1)}`)
      .join(' ') + ' Z';

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minV,
      maxV,
      maxP,
      minS,
      maxS,
      minT,
      maxT,
      xV,
      yP,
      xS,
      yT,
      pvPath,
      tsPath,
    };
  }, [result]);

  const emChartSvg = useMemo(() => {
    const W = 600;
    const H = 200;
    const padL = 48;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = emChartTab === 'primary' ? emResult.primaryCurve : emResult.secondaryCurve;
    const xs = pts.map((p) => p.x);
    const ys = pts.flatMap((p) =>
      p2EngineId === 'servo_microstep' && emChartTab === 'primary'
        ? [p.primary, p.secondary]
        : [p.primary]
    );
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const rawMinY = Math.min(...ys);
    const rawMaxY = Math.max(...ys);
    const spanY = Math.max(0.5, rawMaxY - rawMinY);
    const minY = rawMinY < 0 ? rawMinY - spanY * 0.12 : Math.max(0, rawMinY - spanY * 0.1);
    const maxY = rawMaxY + spanY * 0.15;

    const xFn = (x: number) => padL + ((x - minX) / Math.max(0.01, maxX - minX)) * plotW;
    const yFn = (y: number) => padT + plotH - ((y - minY) / Math.max(0.01, maxY - minY)) * plotH;

    const mainPath = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFn(pt.x).toFixed(1)} ${yFn(pt.primary).toFixed(1)}`)
      .join(' ');
    const secPath = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFn(pt.x).toFixed(1)} ${yFn(pt.secondary).toFixed(1)}`)
      .join(' ');

    return { W, H, padL, padR, padT, padB, plotW, plotH, minX, maxX, minY, maxY, xFn, yFn, mainPath, secPath };
  }, [emResult, emChartTab, p2EngineId]);

  const aeroChartSvg = useMemo(() => {
    const W = 600;
    const H = 200;
    const padL = 48;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = aeroChartTab === 'primary' ? aeroResult.primaryCurve : aeroResult.secondaryCurve;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.primary);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const rawMinY = Math.min(...ys);
    const rawMaxY = Math.max(...ys);
    const spanY = Math.max(0.5, rawMaxY - rawMinY);
    const minY = Math.max(0, rawMinY - spanY * 0.12);
    const maxY = rawMaxY + spanY * 0.16;

    const xFn = (x: number) => padL + ((x - minX) / Math.max(0.01, maxX - minX)) * plotW;
    const yFn = (y: number) => padT + plotH - ((y - minY) / Math.max(0.01, maxY - minY)) * plotH;

    const mainPath = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFn(pt.x).toFixed(1)} ${yFn(pt.primary).toFixed(1)}`)
      .join(' ');

    return { W, H, padL, padR, padT, padB, plotW, plotH, minX, maxX, minY, maxY, xFn, yFn, mainPath, pts };
  }, [aeroResult, aeroChartTab]);

  const selectEngine = (id: ActiveP1EngineId) => {
    setActiveGroup('thermo');
    setEngineId(id);
    onNavigate(`/propulsion/${id}`);
  };

  const selectP2Engine = (id: ActiveP2EngineId) => {
    setActiveGroup('em_control');
    setP2EngineId(id);
    onNavigate(`/propulsion/${id}`);
  };

  const selectP3Engine = (id: ActiveP3EngineId) => {
    setActiveGroup('jet_plasma');
    setP3EngineId(id);
    onNavigate(`/propulsion/${id}`);
  };

  const handleSaveRun = () => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (activeGroup === 'jet_plasma') {
      const title =
        p3EngineId === 'turbofan_scramjet'
          ? turboParams.mode === 'turbofan'
            ? `Turbofan M${turboParams.machNumber.toFixed(2)} · BPR ${turboParams.bypassRatio.toFixed(1)}`
            : `Scramjet M${Math.max(1.8, turboParams.machNumber).toFixed(1)} · φ=${turboParams.equivalenceRatio.toFixed(2)}`
          : p3EngineId === 'ion_hall'
            ? `${ionParams.thrusterType === 'hall_het' ? 'Hall HET' : 'Ion'} ${ionParams.propellant.toUpperCase()} ${ionParams.dischargeVoltageV}V`
            : `${fusionParams.concept === 'fusion_mirror' ? 'D-T Fusion' : 'MHD'} ${fusionParams.magneticFieldT}T`;
      const run: SavedPropulsionRun = {
        id: `prop_${Date.now()}`,
        engineId: p3EngineId,
        title,
        summaryVi: `${aeroResult.thrustValue} ${aeroResult.thrustUnit} · I_sp=${aeroResult.specificImpulseSec}s · ${aeroResult.metricA.value}`,
        summaryEn: `${aeroResult.thrustValue} ${aeroResult.thrustUnit} · I_sp=${aeroResult.specificImpulseSec}s · ${aeroResult.metricA.value}`,
        createdAt: now,
      };
      setSavedRuns(savePropulsionRun(run));
      return;
    }

    if (activeGroup === 'em_control') {
      const title =
        p2EngineId === 'sync_excited'
          ? `Sync ${syncParams.fieldCurrentA.toFixed(1)}A · ${syncParams.loadTorqueNm} N·m`
          : p2EngineId === 'servo_microstep'
            ? `Servo 1/${servoParams.microstepDivisor} · Kp=${servoParams.kp}`
            : `${srmParams.topology === 'linear_srm' ? 'Linear SRM' : 'SRM 6/4'} ${srmParams.phaseCurrentA}A`;
      const run: SavedPropulsionRun = {
        id: `prop_${Date.now()}`,
        engineId: p2EngineId,
        title,
        summaryVi: `${emResult.torqueOrForceValue} ${emResult.torqueOrForceUnit} · η = ${emResult.efficiencyPct}% · ${emResult.metricB.value}`,
        summaryEn: `${emResult.torqueOrForceValue} ${emResult.torqueOrForceUnit} · η = ${emResult.efficiencyPct}% · ${emResult.metricB.value}`,
        createdAt: now,
      };
      setSavedRuns(savePropulsionRun(run));
      return;
    }

    const title =
      engineId === 'vcr_engine'
        ? `VCR ${vcrParams.compressionRatio.toFixed(1)}:1 · ${vcrParams.boostBar.toFixed(1)} bar`
        : engineId === 'wankel_rotary'
          ? `Wankel ${wankelParams.rpm} RPM · Seal ${wankelParams.apexSealLeakagePct}%`
          : `Stirling ${stirlingParams.hotTempK}K/${stirlingParams.coldTempK}K`;
    const run: SavedPropulsionRun = {
      id: `prop_${Date.now()}`,
      engineId,
      title,
      summaryVi: `${result.brakePowerKw} kW · ${result.torqueNm} N·m · η = ${result.thermalEfficiencyPct}%`,
      summaryEn: `${result.brakePowerKw} kW · ${result.torqueNm} N·m · η = ${result.thermalEfficiencyPct}%`,
      createdAt: now,
    };
    setSavedRuns(savePropulsionRun(run));
  };

  return (
    <main className="min-h-screen bg-[#060913] text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="font-mono text-xs tracking-wider text-cyan-400">
              {isEn ? 'PHYSICS LAB · PROPULSION 3D STUDIO' : 'PHYSICS LAB · PHÒNG THÍ NGHIỆM ĐỘNG CƠ 3D'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-slate-50 sm:text-3xl">
              {isEn
                ? 'Thermodynamic, Electromagnetic & Aerospace Propulsion Lab'
                : 'Mô Phỏng Động Cơ Phức Tạp & Hệ Đẩy 3D'}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {isEn
                ? 'Interactive 3D cutaway assemblies synchronized with closed-loop thermodynamic, electromagnetic, and thrust solvers.'
                : 'Khung nhìn mặt cắt 3D tương tác đồng bộ thời gian thực với bộ giải chu trình nhiệt động lực học và đồ thị pha.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveRun}
            className="inline-flex items-center gap-1.5 border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-medium text-cyan-200 whitespace-nowrap hover:bg-cyan-500/25"
          >
            <Save className="h-3.5 w-3.5" />
            {isEn ? 'Save Operating Point' : 'Lưu điểm làm việc'}
          </button>
        </div>

        {/* 3-Group Phase Selector Bar */}
        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-3">
          {(
            [
              {
                id: 'thermo',
                titleVi: 'Giai đoạn 1 · Nhiệt động & Cơ khí phức tạp',
                titleEn: 'Phase 1 · Thermodynamics & Complex Mechanics',
                subVi: 'VCR Biến thiên · Wankel Xoay · Stirling Chu trình kín',
                subEn: 'VCR Variable Compression · Wankel Rotary · Stirling',
                ready: true,
              },
              {
                id: 'em_control',
                titleVi: 'Giai đoạn 2 · Điện - Từ trường & Điều khiển vòng kín',
                titleEn: 'Phase 2 · Electromagnetics & Closed-Loop Control',
                subVi: 'Đồng bộ kích từ · Servo PID/FOC · Tuyến tính & SRM',
                subEn: 'Sync Excitation · Servo/Microstep PID · Linear & SRM',
                ready: true,
              },
              {
                id: 'jet_plasma',
                titleVi: 'Giai đoạn 3 · Phản lực & Năng lượng tiên tiến',
                titleEn: 'Phase 3 · Jet, Rocket & Applied Plasma Propulsion',
                subVi: 'Turbofan / Scramjet · Ion / Hall · Nhiệt hạch MHD',
                subEn: 'Turbofan / Scramjet · Ion / Hall · Fusion MHD',
                ready: true,
              },
            ] as const
          ).map((grp) => {
            const active = activeGroup === grp.id;
            return (
              <button
                key={grp.id}
                type="button"
                onClick={() => {
                  setActiveGroup(grp.id);
                  if (grp.id === 'thermo') onNavigate(`/propulsion/${engineId}`);
                  if (grp.id === 'em_control') onNavigate(`/propulsion/${p2EngineId}`);
                  if (grp.id === 'jet_plasma') onNavigate(`/propulsion/${p3EngineId}`);
                }}
                className={`border px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-cyan-400/70 bg-[#0C1322] text-slate-100'
                    : 'border-slate-800 bg-[#090F1D] text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className={active ? 'text-cyan-300' : 'text-slate-300'}>
                    {isEn ? grp.titleEn : grp.titleVi}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {isEn ? 'ACTIVE' : 'HOẠT ĐỘNG'}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {isEn ? grp.subEn : grp.subVi}
                </div>
              </button>
            );
          })}
        </div>

        {/* Engine Selector for Active Phase */}
        {activeGroup === 'thermo' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {P1_ENGINES.map((eng) => {
              const active = engineId === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => selectEngine(eng.id)}
                  className={`border px-3.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                      : 'border-slate-800 bg-[#0C1322] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-medium whitespace-nowrap">
                    {isEn ? eng.titleEn : eng.titleVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {isEn ? eng.badgeEn : eng.badgeVi}
                  </div>
                </button>
              );
            })}
          </div>
        ) : activeGroup === 'em_control' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {P2_ENGINES.map((eng) => {
              const active = p2EngineId === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => selectP2Engine(eng.id)}
                  className={`border px-3.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-100'
                      : 'border-slate-800 bg-[#0C1322] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-medium whitespace-nowrap">
                    {isEn ? eng.titleEn : eng.titleVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {isEn ? eng.badgeEn : eng.badgeVi}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {P3_ENGINES.map((eng) => {
              const active = p3EngineId === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => selectP3Engine(eng.id)}
                  className={`border px-3.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-violet-400/70 bg-violet-500/15 text-violet-100'
                      : 'border-slate-800 bg-[#0C1322] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-medium whitespace-nowrap">
                    {isEn ? eng.titleEn : eng.titleVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {isEn ? eng.badgeEn : eng.badgeVi}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Main 12-Col Asymmetric Engineering Console */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT (7 cols): 3D Cutaway Viewport + Synchronized Plots */}
          <div className="space-y-4 lg:col-span-7">
            <div
              ref={stageViewportRef}
              className="relative h-[480px] overflow-hidden border border-slate-800 bg-[#060913] lg:h-[520px]"
            >
              <PropulsionStage3D
                engineId={
                  activeGroup === 'thermo'
                    ? engineId
                    : activeGroup === 'em_control'
                      ? p2EngineId
                      : p3EngineId
                }
                cycleProgress={cycleProgress}
                cutawayPct={cutawayPct}
                compressionRatio={vcrParams.compressionRatio}
                boostBar={vcrParams.boostBar}
                cylinders={vcrParams.cylinders}
                eccentricityMm={wankelParams.eccentricityMm}
                apexSealLeakagePct={wankelParams.apexSealLeakagePct}
                hotTempK={stirlingParams.hotTempK}
                coldTempK={stirlingParams.coldTempK}
                phaseAngleDeg={stirlingParams.phaseAngleDeg}
                syncFieldCurrentA={syncParams.fieldCurrentA}
                syncPoles={syncParams.poles}
                syncTorqueAngleDeg={syncTorqueAngleDeg}
                servoLiveAngleDeg={servoLiveAngleDeg}
                servoTargetDeg={servoParams.targetAngleDeg}
                servoMicrostepDiv={servoParams.microstepDivisor}
                srmTopology={srmParams.topology}
                srmPhaseCurrentA={srmParams.phaseCurrentA}
                jetMode={turboParams.mode}
                jetMach={turboParams.machNumber}
                jetCombustorTempK={turboParams.combustorTempK}
                scramRampDeg={turboParams.rampAngleDeg}
                ionThrusterType={ionParams.thrusterType}
                ionVoltageV={ionParams.dischargeVoltageV}
                ionMagneticMt={ionParams.magneticFieldMt}
                fusionConcept={fusionParams.concept}
                fusionFieldT={fusionParams.magneticFieldT}
                fusionBeta={fusionBeta}
                cameraPresetReq={camReq}
              />

              {/* Top-left live phase telemetry (no backdrop-blur over WebGL) */}
              <div className="pointer-events-none absolute left-3 top-3 border border-slate-800 bg-[#060913]/92 px-3 py-2 font-mono text-[11px] tabular-nums text-slate-200">
                {activeGroup === 'thermo' ? (
                  <>
                    <div className="text-amber-300">
                      {isEn ? activePoint.strokeLabelEn : activePoint.strokeLabelVi} · θ ={' '}
                      {activePoint.angleDeg}°
                    </div>
                    <div className="mt-0.5 text-slate-400">
                      P = {activePoint.pressureBar.toFixed(1)} bar · V ={' '}
                      {activePoint.volumeCc.toFixed(1)} cc · T = {activePoint.temperatureK} K
                    </div>
                  </>
                ) : activeGroup === 'em_control' ? (
                  <>
                    <div className="text-cyan-300">
                      {p2EngineId === 'sync_excited'
                        ? `${emResult.metricA.value} · ${emResult.metricB.value}`
                        : p2EngineId === 'servo_microstep'
                          ? `θ_live = ${servoLiveAngleDeg.toFixed(1)}° / Target ${servoParams.targetAngleDeg}°`
                          : `${srmParams.topology === 'linear_srm' ? 'Linear SRM' : 'SRM 6/4'} · ${emResult.metricB.value}`}
                    </div>
                    <div className="mt-0.5 text-slate-400">
                      {isEn ? emResult.metricC.labelEn : emResult.metricC.labelVi}:{' '}
                      {emResult.metricC.value} · η = {emResult.efficiencyPct}%
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-violet-300">
                      F = {aeroResult.thrustValue} {aeroResult.thrustUnit} · I_sp ={' '}
                      {aeroResult.specificImpulseSec.toLocaleString()} s
                    </div>
                    <div className="mt-0.5 text-slate-400">
                      v_e = {aeroResult.exhaustVelocityKmS} km/s ·{' '}
                      {isEn ? aeroResult.metricA.labelEn : aeroResult.metricA.labelVi}:{' '}
                      {aeroResult.metricA.value}
                    </div>
                  </>
                )}
              </div>

                  {/* Collapsible Bottom Dock */}
                  <div className="absolute bottom-3 left-1/2 z-20 w-[94%] max-w-[660px] -translate-x-1/2">
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setDockCollapsed((v) => !v)}
                        className="inline-flex items-center gap-1 border border-b-0 border-slate-700 bg-[#0C1322]/96 px-3 py-1 font-mono text-[11px] text-slate-300 hover:text-white"
                      >
                        {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {dockCollapsed
                          ? isEn ? 'Show Controls' : 'Hiện điều khiển'
                          : isEn ? 'Hide Controls' : 'Thu gọn thanh'}
                      </button>
                    </div>

                    {!dockCollapsed && (
                      <div className="border border-slate-700/90 bg-[#0C1322]/96 px-3 py-2.5 text-xs text-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setIsPlaying((p) => !p)}
                              className="inline-flex items-center gap-1 border border-cyan-500/50 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-medium text-cyan-200 whitespace-nowrap hover:bg-cyan-500/30"
                            >
                              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                              {isPlaying ? (isEn ? 'Pause' : 'Tạm dừng') : (isEn ? 'Run' : 'Chạy')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsPlaying(false);
                                setCycleProgress((p) => (p + 0.08) % 1);
                              }}
                              className="border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-slate-500"
                              title={isEn ? 'Step phase' : 'Tiến 1 pha'}
                            >
                              <SkipForward className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsPlaying(false);
                                setCycleProgress(0);
                              }}
                              className="border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-slate-500"
                              title={isEn ? 'Reset TDC' : 'Về ĐCT'}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1 font-mono text-[11px]">
                            {[0.25, 0.5, 1, 2].map((sp) => (
                              <button
                                key={sp}
                                type="button"
                                onClick={() => setSpeed(sp)}
                                className={`border px-2 py-0.5 ${
                                  speed === sp
                                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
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
                                { id: 'core', vi: 'Buồng đốt', en: 'Chamber' },
                                { id: 'exhaust', vi: 'Mặt bên', en: 'Side' },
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

                        {/* Cutaway & Phase scrubbers */}
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <label className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-300">
                            <span className="shrink-0 text-amber-300">
                              {isEn ? 'Cutaway' : 'Mặt cắt'} {cutawayPct}%
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={cutawayPct}
                              onChange={(e) => setCutawayPct(Number(e.target.value))}
                              className="h-1.5 w-full accent-amber-400"
                            />
                          </label>
                          <label className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-300">
                            <span className="shrink-0 text-cyan-300">
                              {activeGroup === 'thermo'
                                ? `θ ${activePoint.angleDeg}°`
                                : `${isEn ? 'Phase' : 'Pha'} ${Math.round(cycleProgress * 100)}%`}
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={Math.round(cycleProgress * 100)}
                              onChange={(e) => {
                                setIsPlaying(false);
                                setCycleProgress(Number(e.target.value) / 100);
                              }}
                              className="h-1.5 w-full accent-cyan-400"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Synchronized Diagrams: P-V / T-S (Phase 1) OR EM/Control Oscilloscope (Phase 2) */}
                {activeGroup === 'thermo' ? (
                  <div className="border border-slate-800 bg-[#0C1322] p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setChartTab('pv')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            chartTab === 'pv'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'P–V Indicator Diagram' : 'Giản đồ Công P–V'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartTab('ts')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            chartTab === 'ts'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'T–S Entropy Diagram' : 'Giản đồ Nhiệt động T–S'}
                        </button>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-400">
                        W_net = {result.indicatedWorkJPerCycle} J/{isEn ? 'cycle' : 'chu trình'}
                      </div>
                    </div>

                    <svg viewBox={`0 0 ${chartSvg.W} ${chartSvg.H}`} className="w-full">
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = chartSvg.padT + chartSvg.plotH * (1 - frac);
                        const val =
                          chartTab === 'pv'
                            ? Math.round(frac * chartSvg.maxP)
                            : Math.round(chartSvg.minT + frac * (chartSvg.maxT - chartSvg.minT));
                        return (
                          <g key={frac}>
                            <line
                              x1={chartSvg.padL}
                              x2={chartSvg.W - chartSvg.padR}
                              y1={y}
                              y2={y}
                              stroke="#1E293B"
                              strokeDasharray="2 3"
                            />
                            <text
                              x={chartSvg.padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-500 font-mono text-[9px]"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      <path
                        d={chartTab === 'pv' ? chartSvg.pvPath : chartSvg.tsPath}
                        fill={chartTab === 'pv' ? '#06B6D4' : '#F59E0B'}
                        fillOpacity={0.14}
                        stroke={chartTab === 'pv' ? '#22D3EE' : '#FBBF24'}
                        strokeWidth={2.2}
                      />

                      <circle
                        cx={
                          chartTab === 'pv'
                            ? chartSvg.xV(activePoint.volumeCc)
                            : chartSvg.xS(activePoint.entropyIndex)
                        }
                        cy={
                          chartTab === 'pv'
                            ? chartSvg.yP(activePoint.pressureBar)
                            : chartSvg.yT(activePoint.temperatureK)
                        }
                        r={5}
                        fill="#F8FAFC"
                        stroke={chartTab === 'pv' ? '#06B6D4' : '#F59E0B'}
                        strokeWidth={2.2}
                      />

                      <text
                        x={chartSvg.padL + chartSvg.plotW * 0.5}
                        y={chartSvg.H - 6}
                        textAnchor="middle"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {chartTab === 'pv'
                          ? `Volume V (cc): ${chartSvg.minV.toFixed(0)} → ${chartSvg.maxV.toFixed(0)} cc`
                          : `Normalized Specific Entropy Δs (kJ/kg·K)`}
                      </text>
                    </svg>
                  </div>
                ) : activeGroup === 'em_control' ? (
                  <div className="border border-slate-800 bg-[#0C1322] p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEmChartTab('primary')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            emChartTab === 'primary'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {p2EngineId === 'sync_excited'
                            ? isEn ? 'V-Curve (I_a vs I_f)' : 'Đường cong chữ V (I_a theo I_f)'
                            : p2EngineId === 'servo_microstep'
                              ? isEn ? 'PID/FOC Step Response θ(t)' : 'Đáp ứng Bước PID/FOC θ(t)'
                              : isEn ? 'Nonlinear Torque / Thrust T(θ)' : 'Mô-men / Lực Xung Phi tuyến T(θ)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmChartTab('secondary')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            emChartTab === 'secondary'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {p2EngineId === 'sync_excited'
                            ? isEn ? 'Power–Angle P(δ)' : 'Đặc tuyến Công suất–Góc tải P(δ)'
                            : p2EngineId === 'servo_microstep'
                              ? isEn ? 'Microstep I_α / I_β Waveforms' : 'Sóng dòng Vi bước I_α / I_β'
                              : isEn ? 'Phase Inductance L(θ)' : 'Độ tự cảm Pha L(θ)'}
                        </button>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-400">
                        {isEn ? 'Ripple' : 'Độ gợn'}: {emResult.torqueRipplePct}%
                      </div>
                    </div>

                    <svg viewBox={`0 0 ${emChartSvg.W} ${emChartSvg.H}`} className="w-full">
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = emChartSvg.padT + emChartSvg.plotH * (1 - frac);
                        const val = emChartSvg.minY + frac * (emChartSvg.maxY - emChartSvg.minY);
                        return (
                          <g key={frac}>
                            <line
                              x1={emChartSvg.padL}
                              x2={emChartSvg.W - emChartSvg.padR}
                              y1={y}
                              y2={y}
                              stroke="#1E293B"
                              strokeDasharray="2 3"
                            />
                            <text
                              x={emChartSvg.padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-500 font-mono text-[9px]"
                            >
                              {val.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {(p2EngineId === 'servo_microstep' ||
                        (p2EngineId === 'sync_excited' && emChartTab === 'secondary')) && (
                        <path
                          d={emChartSvg.secPath}
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth={1.6}
                          strokeDasharray="4 3"
                        />
                      )}

                      <path
                        d={emChartSvg.mainPath}
                        fill="none"
                        stroke={emChartTab === 'primary' ? '#22D3EE' : '#FBBF24'}
                        strokeWidth={2.2}
                      />

                      {activeEmPoint.point && (
                        <circle
                          cx={emChartSvg.xFn(activeEmPoint.point.x)}
                          cy={emChartSvg.yFn(activeEmPoint.point.primary)}
                          r={4.8}
                          fill="#F8FAFC"
                          stroke="#06B6D4"
                          strokeWidth={2}
                        />
                      )}

                      <text
                        x={emChartSvg.padL + emChartSvg.plotW * 0.5}
                        y={emChartSvg.H - 6}
                        textAnchor="middle"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {p2EngineId === 'sync_excited'
                          ? emChartTab === 'primary'
                            ? 'Excitation Current I_f (1.0 → 8.0 A)'
                            : 'Torque Angle δ (0° → 180°)'
                          : p2EngineId === 'servo_microstep'
                            ? emChartTab === 'primary'
                              ? 'Closed-Loop Time t (0 → 450 ms)'
                              : 'Electrical Angle (0° → 360°)'
                            : 'Electrical Cycle Angle θ (0° → 90°)'}
                      </text>
                    </svg>
                  </div>
                ) : (
                  <div className="border border-slate-800 bg-[#0C1322] p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAeroChartTab('primary')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            aeroChartTab === 'primary'
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {p3EngineId === 'turbofan_scramjet'
                            ? isEn ? 'Axial Gas Temperature Profile T(x)' : 'Phân bố Nhiệt độ Dòng khí Dọc trục T(x)'
                            : p3EngineId === 'ion_hall'
                              ? isEn ? 'Channel Ion Velocity v_i(x)' : 'Gia tốc Dòng Ion trong Buồng v_i(x)'
                              : isEn ? 'Magnetic Nozzle Exhaust Velocity v(z)' : 'Vận tốc Phụ Plasma theo Vòi từ v(z)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAeroChartTab('secondary')}
                          className={`border px-2.5 py-1 text-xs font-medium ${
                            aeroChartTab === 'secondary'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {p3EngineId === 'turbofan_scramjet'
                            ? isEn ? 'Flight Mach I_sp Envelope' : 'Đặc tuyến Xung lượng riêng theo Mach'
                            : p3EngineId === 'ion_hall'
                              ? isEn ? 'I_sp vs Discharge Voltage V_d' : 'Xung lượng riêng I_sp theo Điện áp V_d'
                              : fusionParams.concept === 'fusion_mirror'
                                ? isEn ? 'Fusion Gain Q vs Magnetic Field B' : 'Hệ số Nhiệt hạch Q theo Từ trường B'
                                : isEn ? 'Lorentz Thrust vs Magnetic Field B' : 'Lực đẩy Lorentz J×B theo Từ trường B'}
                        </button>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-400">
                        I_sp = {aeroResult.specificImpulseSec.toLocaleString()} s
                      </div>
                    </div>

                    <svg viewBox={`0 0 ${aeroChartSvg.W} ${aeroChartSvg.H}`} className="w-full">
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = aeroChartSvg.padT + aeroChartSvg.plotH * (1 - frac);
                        const val = aeroChartSvg.minY + frac * (aeroChartSvg.maxY - aeroChartSvg.minY);
                        return (
                          <g key={frac}>
                            <line
                              x1={aeroChartSvg.padL}
                              x2={aeroChartSvg.W - aeroChartSvg.padR}
                              y1={y}
                              y2={y}
                              stroke="#1E293B"
                              strokeDasharray="2 3"
                            />
                            <text
                              x={aeroChartSvg.padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-500 font-mono text-[9px]"
                            >
                              {val >= 100 ? Math.round(val) : val.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      <path
                        d={aeroChartSvg.mainPath}
                        fill="none"
                        stroke={aeroChartTab === 'primary' ? '#A78BFA' : '#FBBF24'}
                        strokeWidth={2.2}
                      />

                      {activeAeroPoint.point && (
                        <circle
                          cx={aeroChartSvg.xFn(activeAeroPoint.point.x)}
                          cy={aeroChartSvg.yFn(activeAeroPoint.point.primary)}
                          r={4.8}
                          fill="#F8FAFC"
                          stroke="#8B5CF6"
                          strokeWidth={2}
                        />
                      )}

                      <text
                        x={aeroChartSvg.padL + aeroChartSvg.plotW * 0.5}
                        y={aeroChartSvg.H - 6}
                        textAnchor="middle"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {p3EngineId === 'turbofan_scramjet'
                          ? aeroChartTab === 'primary'
                            ? 'Engine Stations (Intake → Burner → Nozzle)'
                            : 'Flight Mach Envelope'
                          : p3EngineId === 'ion_hall'
                            ? aeroChartTab === 'primary'
                              ? 'Thruster Channel Position (0% → 100%)'
                              : 'Discharge Voltage V_d (250 → 2200 V)'
                            : aeroChartTab === 'primary'
                              ? 'Magnetic Nozzle Axial Coordinate z (0% → 100%)'
                              : 'Superconducting Magnetic Field B (2 → 14 T)'}
                      </text>
                    </svg>
                  </div>
                )}
              </div>

              {/* RIGHT (5 cols): Parameters, Quantitative Metrics & Saved Runs */}
              <div className="space-y-4 lg:col-span-5">
                <div className="border border-slate-800 bg-[#0C1322] p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-100">
                      {activeGroup === 'thermo'
                        ? isEn ? 'Operating Parameters' : 'Thông số Vận hành Động cơ'
                        : activeGroup === 'em_control'
                          ? isEn ? 'EM & Closed-Loop Controls' : 'Thông số Điện – Từ & Điều khiển'
                          : isEn ? 'Jet, Ion & Plasma Controls' : 'Thông số Phản lực & Plasma Tiên tiến'}
                    </h2>
                    <Gauge className="h-4 w-4 text-cyan-400" />
                  </div>

                  {activeGroup === 'thermo' && engineId === 'vcr_engine' && (
                    <div className="space-y-3">
                      <label className="block text-xs text-slate-300">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{isEn ? 'Variable Compression Ratio (ε)' : 'Tỉ số nén biến thiên (ε)'}</span>
                          <span className="text-cyan-300">{vcrParams.compressionRatio.toFixed(1)} : 1</span>
                        </div>
                        <input
                          type="range"
                          min={8.0}
                          max={14.0}
                          step={0.2}
                          value={vcrParams.compressionRatio}
                          onChange={(e) =>
                            setVcrParams((p) => ({ ...p, compressionRatio: Number(e.target.value) }))
                          }
                          className="mt-1.5 h-1.5 w-full accent-cyan-400"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Turbo Boost' : 'Áp suất tăng áp'}</span>
                            <span className="text-amber-300">{vcrParams.boostBar.toFixed(1)} bar</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1.8}
                            step={0.1}
                            value={vcrParams.boostBar}
                            onChange={(e) =>
                              setVcrParams((p) => ({ ...p, boostBar: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>RPM</span>
                            <span className="text-emerald-300">{vcrParams.rpm}</span>
                          </div>
                          <input
                            type="range"
                            min={1200}
                            max={6800}
                            step={200}
                            value={vcrParams.rpm}
                            onChange={(e) =>
                              setVcrParams((p) => ({ ...p, rpm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="block text-xs text-slate-300">
                          <span className="text-[11px] text-slate-400">{isEn ? 'Throttle' : 'Bướm ga'}</span>
                          <input
                            type="range"
                            min={20}
                            max={100}
                            step={5}
                            value={vcrParams.throttlePct}
                            onChange={(e) =>
                              setVcrParams((p) => ({ ...p, throttlePct: Number(e.target.value) }))
                            }
                            className="mt-2 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <select
                          value={vcrParams.fuelOctane}
                          onChange={(e) =>
                            setVcrParams((p) => ({
                              ...p,
                              fuelOctane: Number(e.target.value) as 92 | 95 | 98 | 100,
                            }))
                          }
                          className="border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
                        >
                          <option value={92}>RON 92</option>
                          <option value={95}>RON 95</option>
                          <option value={98}>RON 98</option>
                          <option value={100}>RON 100</option>
                        </select>
                        <select
                          value={vcrParams.cylinders}
                          onChange={(e) =>
                            setVcrParams((p) => ({
                              ...p,
                              cylinders: Number(e.target.value) as 4 | 5,
                            }))
                          }
                          className="border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
                        >
                          <option value={5}>5 Cyl (Saab SVC)</option>
                          <option value={4}>4 Cyl (VC-Turbo)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'thermo' && engineId === 'wankel_rotary' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Eccentricity (e)' : 'Độ lệch tâm (e)'}</span>
                            <span className="text-cyan-300">{wankelParams.eccentricityMm} mm</span>
                          </div>
                          <input
                            type="range"
                            min={12}
                            max={18}
                            step={1}
                            value={wankelParams.eccentricityMm}
                            onChange={(e) =>
                              setWankelParams((p) => ({ ...p, eccentricityMm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Shaft RPM' : 'Tốc độ trục'}</span>
                            <span className="text-emerald-300">{wankelParams.rpm}</span>
                          </div>
                          <input
                            type="range"
                            min={1500}
                            max={8500}
                            step={250}
                            value={wankelParams.rpm}
                            onChange={(e) =>
                              setWankelParams((p) => ({ ...p, rpm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>

                      <label className="block text-xs text-slate-300">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{isEn ? 'Apex Seal Blow-by Leakage' : 'Độ lọt khí Phớt đỉnh (Apex Seal)'}</span>
                          <span className={wankelParams.apexSealLeakagePct > 5 ? 'text-rose-400' : 'text-amber-300'}>
                            {wankelParams.apexSealLeakagePct.toFixed(1)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          step={0.5}
                          value={wankelParams.apexSealLeakagePct}
                          onChange={(e) =>
                            setWankelParams((p) => ({ ...p, apexSealLeakagePct: Number(e.target.value) }))
                          }
                          className="mt-1.5 h-1.5 w-full accent-amber-400"
                        />
                      </label>

                      <label className="block text-xs text-slate-300">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{isEn ? 'Throttle Load' : 'Tải bướm ga'}</span>
                          <span className="text-cyan-300">{wankelParams.throttlePct}%</span>
                        </div>
                        <input
                          type="range"
                          min={25}
                          max={100}
                          step={5}
                          value={wankelParams.throttlePct}
                          onChange={(e) =>
                            setWankelParams((p) => ({ ...p, throttlePct: Number(e.target.value) }))
                          }
                          className="mt-1.5 h-1.5 w-full accent-cyan-400"
                        />
                      </label>
                    </div>
                  )}

                  {activeGroup === 'thermo' && engineId === 'stirling_multistage' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Hot Source T_H' : 'Nguồn Nóng T_H'}</span>
                            <span className="text-amber-300">{stirlingParams.hotTempK} K</span>
                          </div>
                          <input
                            type="range"
                            min={650}
                            max={1150}
                            step={25}
                            value={stirlingParams.hotTempK}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, hotTempK: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Cold Sink T_C' : 'Nguồn Lạnh T_C'}</span>
                            <span className="text-cyan-300">{stirlingParams.coldTempK} K</span>
                          </div>
                          <input
                            type="range"
                            min={280}
                            max={420}
                            step={10}
                            value={stirlingParams.coldTempK}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, coldTempK: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Helium P_mean' : 'Áp suất khí nạp'}</span>
                            <span className="text-emerald-300">{stirlingParams.meanPressureBar} bar</span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={60}
                            step={1}
                            value={stirlingParams.meanPressureBar}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, meanPressureBar: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Regenerator η_R' : 'Hồi nhiệt η_R'}</span>
                            <span className="text-amber-300">{stirlingParams.regeneratorEffPct}%</span>
                          </div>
                          <input
                            type="range"
                            min={50}
                            max={98}
                            step={2}
                            value={stirlingParams.regeneratorEffPct}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, regeneratorEffPct: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Phase Angle α' : 'Góc lệch pha α'}</span>
                            <span className="text-cyan-300">{stirlingParams.phaseAngleDeg}°</span>
                          </div>
                          <input
                            type="range"
                            min={60}
                            max={120}
                            step={5}
                            value={stirlingParams.phaseAngleDeg}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, phaseAngleDeg: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>RPM</span>
                            <span className="text-emerald-300">{stirlingParams.rpm}</span>
                          </div>
                          <input
                            type="range"
                            min={400}
                            max={3200}
                            step={100}
                            value={stirlingParams.rpm}
                            onChange={(e) =>
                              setStirlingParams((p) => ({ ...p, rpm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'em_control' && p2EngineId === 'sync_excited' && (
                    <div className="space-y-3">
                      <label className="block text-xs text-slate-300">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{isEn ? 'Rotor Field Excitation I_f' : 'Dòng kích từ Rotor I_f'}</span>
                          <span className="text-amber-300">{syncParams.fieldCurrentA.toFixed(1)} A</span>
                        </div>
                        <input
                          type="range"
                          min={1.0}
                          max={8.0}
                          step={0.2}
                          value={syncParams.fieldCurrentA}
                          onChange={(e) =>
                            setSyncParams((p) => ({ ...p, fieldCurrentA: Number(e.target.value) }))
                          }
                          className="mt-1.5 h-1.5 w-full accent-amber-400"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Frequency f' : 'Tần số lưới f'}</span>
                            <span className="text-cyan-300">{syncParams.frequencyHz} Hz</span>
                          </div>
                          <input
                            type="range"
                            min={25}
                            max={90}
                            step={5}
                            value={syncParams.frequencyHz}
                            onChange={(e) =>
                              setSyncParams((p) => ({ ...p, frequencyHz: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Shaft Load' : 'Mô-men tải'}</span>
                            <span className="text-emerald-300">{syncParams.loadTorqueNm} N·m</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={160}
                            step={5}
                            value={syncParams.loadTorqueNm}
                            onChange={(e) =>
                              setSyncParams((p) => ({ ...p, loadTorqueNm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Stator V_s' : 'Điện áp pha'}</span>
                            <span className="text-cyan-300">{syncParams.statorVoltageV} V</span>
                          </div>
                          <input
                            type="range"
                            min={180}
                            max={260}
                            step={5}
                            value={syncParams.statorVoltageV}
                            onChange={(e) =>
                              setSyncParams((p) => ({ ...p, statorVoltageV: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <select
                          value={syncParams.poles}
                          onChange={(e) =>
                            setSyncParams((p) => ({ ...p, poles: Number(e.target.value) as 4 | 6 }))
                          }
                          className="border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
                        >
                          <option value={4}>4 Poles (1500 RPM @ 50Hz)</option>
                          <option value={6}>6 Poles (1000 RPM @ 50Hz)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'em_control' && p2EngineId === 'servo_microstep' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Target Angle' : 'Góc đặt Target'}</span>
                            <span className="text-amber-300">{servoParams.targetAngleDeg}°</span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={360}
                            step={15}
                            value={servoParams.targetAngleDeg}
                            onChange={(e) =>
                              setServoParams((p) => ({ ...p, targetAngleDeg: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>

                        <label className="block text-xs text-slate-300">
                          <span className="text-[11px] text-slate-400">
                            {isEn ? 'Microstep Resolution' : 'Chia vi bước'}
                          </span>
                          <select
                            value={servoParams.microstepDivisor}
                            onChange={(e) =>
                              setServoParams((p) => ({
                                ...p,
                                microstepDivisor: Number(e.target.value) as 1 | 2 | 4 | 8 | 16 | 32,
                              }))
                            }
                            className="mt-1 w-full border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
                          >
                            {[1, 2, 4, 8, 16, 32].map((d) => (
                              <option key={d} value={d}>
                                1/{d} Step ({(1.8 / d).toFixed(3)}°)
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span>K_p</span>
                            <span className="text-cyan-300">{servoParams.kp.toFixed(1)}</span>
                          </div>
                          <input
                            type="range"
                            min={1.0}
                            max={18.0}
                            step={0.5}
                            value={servoParams.kp}
                            onChange={(e) => setServoParams((p) => ({ ...p, kp: Number(e.target.value) }))}
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span>K_i</span>
                            <span className="text-emerald-300">{servoParams.ki.toFixed(1)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={20}
                            step={0.5}
                            value={servoParams.ki}
                            onChange={(e) => setServoParams((p) => ({ ...p, ki: Number(e.target.value) }))}
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span>K_d</span>
                            <span className="text-amber-300">{servoParams.kd.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0.05}
                            max={1.5}
                            step={0.05}
                            value={servoParams.kd}
                            onChange={(e) => setServoParams((p) => ({ ...p, kd: Number(e.target.value) }))}
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Load Inertia J' : 'Quán tính tải J'}</span>
                            <span className="text-cyan-300">{servoParams.loadInertiaGcm2}e-4</span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={45}
                            step={1}
                            value={servoParams.loadInertiaGcm2}
                            onChange={(e) =>
                              setServoParams((p) => ({ ...p, loadInertiaGcm2: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Load Torque' : 'Tải cản'}</span>
                            <span className="text-rose-300">{servoParams.loadTorqueNm.toFixed(1)} N·m</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3.5}
                            step={0.2}
                            value={servoParams.loadTorqueNm}
                            onChange={(e) =>
                              setServoParams((p) => ({ ...p, loadTorqueNm: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-rose-400"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'em_control' && p2EngineId === 'linear_srm' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSrmParams((p) => ({ ...p, topology: 'rotary_srm' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            srmParams.topology === 'rotary_srm'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? '6/4 Rotary SRM' : 'SRM Xoay 6/4 Cực'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSrmParams((p) => ({ ...p, topology: 'linear_srm' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            srmParams.topology === 'linear_srm'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'Linear Track L-SRM' : 'Động cơ Tuyến tính (Ray trượt)'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Phase Current' : 'Dòng xung pha'}</span>
                            <span className="text-cyan-300">{srmParams.phaseCurrentA} A</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={24}
                            step={1}
                            value={srmParams.phaseCurrentA}
                            onChange={(e) =>
                              setSrmParams((p) => ({ ...p, phaseCurrentA: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Speed' : 'Tốc độ'}</span>
                            <span className="text-emerald-300">{srmParams.speedRpmOrDmPerSec}</span>
                          </div>
                          <input
                            type="range"
                            min={300}
                            max={3600}
                            step={100}
                            value={srmParams.speedRpmOrDmPerSec}
                            onChange={(e) =>
                              setSrmParams((p) => ({ ...p, speedRpmOrDmPerSec: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Turn-on θ_on' : 'Góc mở sớm θ_on'}</span>
                            <span className="text-amber-300">{srmParams.turnOnAngleDeg}°</span>
                          </div>
                          <input
                            type="range"
                            min={-15}
                            max={15}
                            step={1}
                            value={srmParams.turnOnAngleDeg}
                            onChange={(e) =>
                              setSrmParams((p) => ({ ...p, turnOnAngleDeg: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Dwell Width' : 'Độ rộng xung dẫn'}</span>
                            <span className="text-cyan-300">{srmParams.dwellAngleDeg}°</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={42}
                            step={1}
                            value={srmParams.dwellAngleDeg}
                            onChange={(e) =>
                              setSrmParams((p) => ({ ...p, dwellAngleDeg: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'jet_plasma' && p3EngineId === 'turbofan_scramjet' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setTurboParams((p) => ({
                              ...p,
                              mode: 'turbofan',
                              machNumber: p.machNumber > 0.95 ? 0.82 : p.machNumber,
                              altitudeKm: p.altitudeKm > 14 ? 10.5 : p.altitudeKm,
                            }))
                          }
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            turboParams.mode === 'turbofan'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'High-Bypass Turbofan' : 'Tuốc-bin Cánh quạt (Turbofan)'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTurboParams((p) => ({
                              ...p,
                              mode: 'ramjet_scramjet',
                              machNumber: p.machNumber < 2.0 ? 4.8 : p.machNumber,
                              altitudeKm: p.altitudeKm < 14 ? 26 : p.altitudeKm,
                            }))
                          }
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            turboParams.mode === 'ramjet_scramjet'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'Supersonic Ramjet / Scramjet' : 'Ramjet / Scramjet Siêu thanh'}
                        </button>
                      </div>

                      {turboParams.mode === 'turbofan' ? (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Cruise Mach' : 'Số Mach bay'}</span>
                                <span className="text-cyan-300">M {turboParams.machNumber.toFixed(2)}</span>
                              </div>
                              <input
                                type="range"
                                min={0.0}
                                max={0.95}
                                step={0.02}
                                value={Math.min(0.95, turboParams.machNumber)}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, machNumber: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-cyan-400"
                              />
                            </label>
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Bypass Ratio' : 'Tỉ số Bypass'}</span>
                                <span className="text-emerald-300">{turboParams.bypassRatio.toFixed(1)} : 1</span>
                              </div>
                              <input
                                type="range"
                                min={2.0}
                                max={12.0}
                                step={0.5}
                                value={turboParams.bypassRatio}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, bypassRatio: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-emerald-400"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Pressure Ratio OPR' : 'Tỉ số nén tổng OPR'}</span>
                                <span className="text-cyan-300">{turboParams.overallPressureRatio} : 1</span>
                              </div>
                              <input
                                type="range"
                                min={14}
                                max={48}
                                step={2}
                                value={turboParams.overallPressureRatio}
                                onChange={(e) =>
                                  setTurboParams((p) => ({
                                    ...p,
                                    overallPressureRatio: Number(e.target.value),
                                  }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-cyan-400"
                              />
                            </label>
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Burner Temp T4' : 'Nhiệt buồng đốt T4'}</span>
                                <span className="text-amber-300">{turboParams.combustorTempK} K</span>
                              </div>
                              <input
                                type="range"
                                min={1250}
                                max={1980}
                                step={20}
                                value={turboParams.combustorTempK}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, combustorTempK: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-amber-400"
                              />
                            </label>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Flight Mach' : 'Số Mach siêu thanh'}</span>
                                <span className="text-amber-300">M {Math.max(1.8, turboParams.machNumber).toFixed(1)}</span>
                              </div>
                              <input
                                type="range"
                                min={1.8}
                                max={8.0}
                                step={0.1}
                                value={Math.max(1.8, turboParams.machNumber)}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, machNumber: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-amber-400"
                              />
                            </label>
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Altitude' : 'Độ cao bay'}</span>
                                <span className="text-cyan-300">{Math.max(14, turboParams.altitudeKm).toFixed(0)} km</span>
                              </div>
                              <input
                                type="range"
                                min={14}
                                max={38}
                                step={1}
                                value={Math.max(14, turboParams.altitudeKm)}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, altitudeKm: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-cyan-400"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Shock Ramp θ' : 'Góc nêm nén θ'}</span>
                                <span className="text-cyan-300">{turboParams.rampAngleDeg}°</span>
                              </div>
                              <input
                                type="range"
                                min={7}
                                max={24}
                                step={1}
                                value={turboParams.rampAngleDeg}
                                onChange={(e) =>
                                  setTurboParams((p) => ({ ...p, rampAngleDeg: Number(e.target.value) }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-cyan-400"
                              />
                            </label>
                            <label className="block text-xs text-slate-300">
                              <div className="flex justify-between font-mono tabular-nums">
                                <span>{isEn ? 'Fuel Ratio φ' : 'Tỉ lệ nhiên liệu φ'}</span>
                                <span className="text-emerald-300">{turboParams.equivalenceRatio.toFixed(2)}</span>
                              </div>
                              <input
                                type="range"
                                min={0.3}
                                max={1.25}
                                step={0.05}
                                value={turboParams.equivalenceRatio}
                                onChange={(e) =>
                                  setTurboParams((p) => ({
                                    ...p,
                                    equivalenceRatio: Number(e.target.value),
                                  }))
                                }
                                className="mt-1.5 h-1.5 w-full accent-emerald-400"
                              />
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {activeGroup === 'jet_plasma' && p3EngineId === 'ion_hall' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setIonParams((p) => ({ ...p, thrusterType: 'hall_het' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            ionParams.thrusterType === 'hall_het'
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'Hall-Effect (HET)' : 'Động cơ Hall (HET)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIonParams((p) => ({ ...p, thrusterType: 'gridded_ion' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            ionParams.thrusterType === 'gridded_ion'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'Gridded Ion Engine' : 'Động cơ Ion Lưới Tĩnh điện'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setIonParams((p) => ({ ...p, propellant: 'xenon' }))}
                          className={`border px-2.5 py-1 text-xs font-mono ${
                            ionParams.propellant === 'xenon'
                              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          Xenon (Xe · 131.3 u)
                        </button>
                        <button
                          type="button"
                          onClick={() => setIonParams((p) => ({ ...p, propellant: 'krypton' }))}
                          className={`border px-2.5 py-1 text-xs font-mono ${
                            ionParams.propellant === 'krypton'
                              ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          Krypton (Kr · 83.8 u)
                        </button>
                      </div>

                      <label className="block text-xs text-slate-300">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>{isEn ? 'Discharge / Grid Voltage V_d' : 'Điện áp gia tốc V_d'}</span>
                          <span className="text-violet-300">{ionParams.dischargeVoltageV} V</span>
                        </div>
                        <input
                          type="range"
                          min={220}
                          max={2200}
                          step={40}
                          value={ionParams.dischargeVoltageV}
                          onChange={(e) =>
                            setIonParams((p) => ({ ...p, dischargeVoltageV: Number(e.target.value) }))
                          }
                          className="mt-1.5 h-1.5 w-full accent-violet-400"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Propellant Flow' : 'Lưu lượng khí trơ'}</span>
                            <span className="text-cyan-300">{ionParams.massFlowMgPerSec} mg/s</span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={28}
                            step={1}
                            value={ionParams.massFlowMgPerSec}
                            onChange={(e) =>
                              setIonParams((p) => ({ ...p, massFlowMgPerSec: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Radial Magnetic B' : 'Từ trường hướng kính B'}</span>
                            <span className="text-amber-300">{ionParams.magneticFieldMt} mT</span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={45}
                            step={1}
                            value={ionParams.magneticFieldMt}
                            onChange={(e) =>
                              setIonParams((p) => ({ ...p, magneticFieldMt: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {activeGroup === 'jet_plasma' && p3EngineId === 'fusion_mhd' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setFusionParams((p) => ({ ...p, concept: 'fusion_mirror' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            fusionParams.concept === 'fusion_mirror'
                              ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'Magnetic Mirror D-T Fusion' : 'Nhiệt hạch Gương từ D-T'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFusionParams((p) => ({ ...p, concept: 'mhd_channel' }))}
                          className={`border px-2.5 py-1.5 text-xs font-medium ${
                            fusionParams.concept === 'mhd_channel'
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isEn ? 'MHD Lorentz Channel' : 'Từ thủy động lực (MHD)'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'B-Field Coil' : 'Từ trường siêu dẫn B'}</span>
                            <span className="text-cyan-300">{fusionParams.magneticFieldT.toFixed(1)} T</span>
                          </div>
                          <input
                            type="range"
                            min={2.0}
                            max={14.0}
                            step={0.5}
                            value={fusionParams.magneticFieldT}
                            onChange={(e) =>
                              setFusionParams((p) => ({ ...p, magneticFieldT: Number(e.target.value) }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>
                              {fusionParams.concept === 'fusion_mirror'
                                ? isEn ? 'Ion Temp T_i' : 'Nhiệt độ Ion T_i'
                                : isEn ? 'Conductivity Index' : 'Chỉ số dẫn điện σ'}
                            </span>
                            <span className="text-amber-300">
                              {fusionParams.concept === 'fusion_mirror'
                                ? `${fusionParams.plasmaTempKevOrCond} keV`
                                : `${Math.round(fusionParams.plasmaTempKevOrCond * 6.5)} S/m`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={45}
                            step={1}
                            value={fusionParams.plasmaTempKevOrCond}
                            onChange={(e) =>
                              setFusionParams((p) => ({
                                ...p,
                                plasmaTempKevOrCond: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-amber-400"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>
                              {fusionParams.concept === 'fusion_mirror'
                                ? isEn ? 'Density n_e' : 'Mật độ Plasma n_e'
                                : isEn ? 'Current J' : 'Mật độ dòng điện J'}
                            </span>
                            <span className="text-rose-300">
                              {fusionParams.concept === 'fusion_mirror'
                                ? `${fusionParams.densityOrCurrent.toFixed(1)}e20`
                                : `${(fusionParams.densityOrCurrent * 6).toFixed(0)} A/cm²`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={6.0}
                            step={0.1}
                            value={fusionParams.densityOrCurrent}
                            onChange={(e) =>
                              setFusionParams((p) => ({
                                ...p,
                                densityOrCurrent: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-rose-400"
                          />
                        </label>
                        <label className="block text-xs text-slate-300">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span>{isEn ? 'Nozzle Expansion' : 'Tỉ số giãn nở vòi từ'}</span>
                            <span className="text-emerald-300">{fusionParams.nozzleExpansionRatio} : 1</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={24}
                            step={1}
                            value={fusionParams.nozzleExpansionRatio}
                            onChange={(e) =>
                              setFusionParams((p) => ({
                                ...p,
                                nozzleExpansionRatio: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full accent-emerald-400"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Quantitative Telemetry Grid */}
                  {activeGroup === 'thermo' ? (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-3">
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Thermal Eff.' : 'Hiệu suất nhiệt'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-cyan-300">
                          {result.thermalEfficiencyPct}%
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Brake Power' : 'Công suất trục'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-emerald-300">
                          {result.brakePowerKw} kW
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Torque' : 'Mô-men xoắn'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-amber-300">
                          {result.torqueNm} N·m
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">P_max</div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {result.peakPressureBar} bar
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">T_max</div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {result.peakTempK} K
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {engineId === 'stirling_multistage'
                            ? isEn ? 'Carnot Limit' : 'Giới hạn Carnot'
                            : 'BSFC'}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {engineId === 'stirling_multistage'
                            ? `${result.carnotLimitPct}%`
                            : `${result.specificFuelOrHeatMetric} g/kWh`}
                        </div>
                      </div>
                    </div>
                  ) : activeGroup === 'em_control' ? (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-3">
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Efficiency η' : 'Hiệu suất điện–cơ'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-cyan-300">
                          {emResult.efficiencyPct}%
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Output' : 'Lực / Mô-men'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-amber-300">
                          {emResult.torqueOrForceValue} {emResult.torqueOrForceUnit}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? emResult.metricA.labelEn : emResult.metricA.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-emerald-300">
                          {emResult.metricA.value}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? emResult.metricB.labelEn : emResult.metricB.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {emResult.metricB.value}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? emResult.metricC.labelEn : emResult.metricC.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {emResult.metricC.value}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? emResult.metricD.labelEn : emResult.metricD.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {emResult.metricD.value}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-3">
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Thrust F' : 'Lực đẩy F'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-amber-300">
                          {aeroResult.thrustValue} {aeroResult.thrustUnit}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Specific Impulse' : 'Xung lượng riêng I_sp'}
                        </div>
                        <div className="font-mono tabular-nums text-base font-semibold text-violet-300">
                          {aeroResult.specificImpulseSec.toLocaleString()} s
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? 'Exhaust Vel. v_e' : 'Vận tốc phụt v_e'}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-cyan-300">
                          {aeroResult.exhaustVelocityKmS} km/s
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? aeroResult.metricA.labelEn : aeroResult.metricA.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {aeroResult.metricA.value}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? aeroResult.metricB.labelEn : aeroResult.metricB.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                          {aeroResult.metricB.value}
                        </div>
                      </div>
                      <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-400">
                          {isEn ? aeroResult.metricC.labelEn : aeroResult.metricC.labelVi}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-semibold text-emerald-300">
                          {aeroResult.metricC.value}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Physics & Stability Analysis Note */}
                  <div
                    className={`flex items-start gap-2.5 border p-3 text-xs leading-relaxed ${
                      (activeGroup === 'thermo'
                        ? result.knockMarginPct !== undefined && result.knockMarginPct < 0
                        : activeGroup === 'em_control'
                          ? emResult.stabilityAlert
                          : aeroResult.stabilityAlert)
                        ? 'border-rose-500/50 bg-rose-500/10 text-rose-200'
                        : 'border-slate-800 bg-slate-900/50 text-slate-300'
                    }`}
                  >
                    <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <p>
                      {activeGroup === 'thermo'
                        ? isEn ? result.summaryEn : result.summaryVi
                        : activeGroup === 'em_control'
                          ? isEn ? emResult.summaryEn : emResult.summaryVi
                          : isEn ? aeroResult.summaryEn : aeroResult.summaryVi}
                    </p>
                  </div>
                </div>

                {/* Saved Runs (LocalStorage) */}
                <div className="border border-slate-800 bg-[#0C1322] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {isEn ? 'Saved Propulsion Runs' : 'Nhật ký Điểm làm việc đã lưu'}
                    </h3>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {savedRuns.length}
                    </span>
                  </div>
                  {savedRuns.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {isEn
                        ? 'Click "Save Operating Point" to log thermodynamic benchmarks.'
                        : 'Nhấn "Lưu điểm làm việc" để ghi lại các thông số thử nghiệm.'}
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {savedRuns.map((run) => (
                        <div
                          key={run.id}
                          className="flex items-start justify-between gap-2 border border-slate-800 bg-slate-900/50 px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono text-[11px] text-cyan-300">
                              {run.title} · {run.createdAt}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {isEn ? run.summaryEn : run.summaryVi}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSavedRuns(deletePropulsionRun(run.id))}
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
    </main>
  );
}
