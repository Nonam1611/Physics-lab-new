import {
  DEFAULT_FUNGI_ENV,
  FUNGI_LIFECYCLE_STAGES,
  type FungiEnvironmentParams,
  type FungiLifecycleStageSpec,
} from './fungiCatalog';

export interface FungiCurvePoint {
  x: number;
  y: number; // 0..1 normalized efficiency
}

export interface FungiComputedState {
  stage: FungiLifecycleStageSpec;
  stageLocalProgress: number; // 0..1 within active stage
  growthRatePct: number; // 0..100
  tempFactor: number; // 0..1
  humidityFactor: number; // 0..1
  co2MorphFactor: number; // 0..1 (1 = ideal fresh air)
  substrateFactor: number; // 0..1
  turgorMpa: number; // 0.15..1.25 MPa
  stipeHeightRatio: number; // 0.25..1.45 (relative to baseline 1.0)
  stipeThicknessRatio: number; // 0.55..1.35
  capRadiusRatio: number; // 0.35..1.25
  capOpenAngleDeg: number; // 8..92 deg
  phototropismDeg: number; // -12..14 deg slight lean toward side light
  myceliumDensity: number; // 0.2..1.0
  sporeYieldIndex: number; // 0..100
  wallIntegrityPct: number; // 0..100
  membraneIntegrityPct: number; // 0..100
  polarityIndexPct: number; // 0..100
  baselineDeltaGrowthPct: number;
  diagnosisVi: string;
  diagnosisEn: string;
  statusTone: 'nominal' | 'warning' | 'critical';
  tempCurve: FungiCurvePoint[];
  co2Curve: FungiCurvePoint[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeTempFactor(tempC: number): number {
  // Asymmetric cardinal curve: min 6°C, optimum 21.5°C, max 39°C
  if (tempC <= 6 || tempC >= 39) return 0.04;
  if (tempC <= 21.5) {
    const t = (tempC - 6) / (21.5 - 6);
    return clamp(Math.pow(t, 1.35), 0.05, 1);
  }
  const t = (39 - tempC) / (39 - 21.5);
  return clamp(Math.pow(t, 1.55), 0.04, 1);
}

function computeHumidityFactor(humidityPct: number): number {
  if (humidityPct >= 82 && humidityPct <= 95) return 1.0;
  if (humidityPct < 82) {
    return clamp(0.18 + Math.pow((humidityPct - 25) / 57, 1.45) * 0.82, 0.14, 1);
  }
  // Very saturated stagnant air (>95%) slightly increases blotch/gas exchange friction
  return clamp(1 - (humidityPct - 95) * 0.055, 0.78, 1);
}

function computeSubstrateFactor(cn: number): number {
  // Ideal C/N around 32..42 for balanced vegetative & fruiting growth
  const dist = Math.abs(cn - 37);
  return clamp(1 - (dist / 52) * 0.52, 0.45, 1);
}

function computeCo2Freshness(co2Ppm: number): number {
  // <= 800 ppm optimal cap opening; high CO2 suppresses pileus expansion
  if (co2Ppm <= 750) return 1.0;
  return clamp(1 - (co2Ppm - 750) / 3600, 0.15, 1);
}

function coreMetrics(env: FungiEnvironmentParams) {
  const tempFactor = computeTempFactor(env.temperatureC);
  const humidityFactor = computeHumidityFactor(env.humidityPct);
  const substrateFactor = computeSubstrateFactor(env.substrateCN);
  const co2MorphFactor = computeCo2Freshness(env.co2Ppm);

  let wallIntegrityPct = 100;
  let membraneIntegrityPct = 100;
  let polarityIndexPct = 100;
  let perturbRateMult = 1.0;

  if (env.perturbation === 'chitin_inhibitor') {
    wallIntegrityPct = 34;
    perturbRateMult = 0.36;
  } else if (env.perturbation === 'ergosterol_inhibitor') {
    membraneIntegrityPct = 40;
    perturbRateMult = 0.48;
  } else if (env.perturbation === 'spitzenkorper_disrupt') {
    polarityIndexPct = 24;
    perturbRateMult = 0.32;
  }

  const rawGrowth =
    tempFactor *
    (0.32 + 0.68 * humidityFactor) *
    (0.45 + 0.55 * substrateFactor) *
    (0.65 + 0.35 * co2MorphFactor) *
    perturbRateMult;

  const growthRatePct = Math.round(clamp(rawGrowth * 100, 3, 100));

  // Turgor pressure in MPa driven by water availability and membrane integrity
  const turgorMpa = Number(
    clamp(
      (0.24 + 0.84 * humidityFactor) * (membraneIntegrityPct / 100) * (wallIntegrityPct < 50 ? 0.82 : 1),
      0.16,
      1.18
    ).toFixed(2)
  );

  // CO2 strongly elongates stipe (etiolation) while suppressing cap diameter
  const co2Norm = clamp((env.co2Ppm - 400) / 3600, 0, 1);
  const lightNorm = clamp(env.lightPct / 100, 0, 1);

  const stipeHeightRatio = Number(
    clamp(
      (0.76 + co2Norm * 0.62) *
        (0.65 + 0.35 * humidityFactor) *
        (env.perturbation === 'chitin_inhibitor' ? 0.68 : 1) *
        (env.perturbation === 'ergosterol_inhibitor' ? 0.72 : 1) *
        (env.perturbation === 'spitzenkorper_disrupt' ? 0.62 : 1),
      0.32,
      1.45
    ).toFixed(2)
  );

  const stipeThicknessRatio = Number(
    clamp(
      (1.06 - co2Norm * 0.34) *
        (0.75 + 0.35 * substrateFactor) *
        (env.perturbation === 'chitin_inhibitor' ? 1.24 : 1),
      0.56,
      1.35
    ).toFixed(2)
  );

  const capRadiusRatio = Number(
    clamp(
      (1.08 - co2Norm * 0.56) *
        (0.68 + 0.32 * lightNorm) *
        (0.72 + 0.28 * humidityFactor) *
        (env.perturbation !== 'none' ? 0.7 : 1),
      0.34,
      1.2
    ).toFixed(2)
  );

  const capOpenAngleDeg = Math.round(
    clamp(
      24 + 62 * co2MorphFactor * (0.45 + 0.55 * humidityFactor) * (env.perturbation !== 'none' ? 0.6 : 1),
      10,
      90
    )
  );

  // Subtle positive phototropism toward directional light source (from top-right)
  const phototropismDeg = Number(
    clamp((lightNorm - 0.15) * 11 * (env.perturbation === 'spitzenkorper_disrupt' ? -0.8 : 1), -8, 12).toFixed(1)
  );

  const myceliumDensity = Number(
    clamp(
      (0.35 + 0.65 * substrateFactor * tempFactor) * (0.65 + 0.35 * humidityFactor),
      0.22,
      1.0
    ).toFixed(2)
  );

  const sporeYieldIndex = Math.round(
    clamp(
      growthRatePct * (0.35 + 0.65 * co2MorphFactor) * (wallIntegrityPct / 100) * (membraneIntegrityPct / 100),
      2,
      100
    )
  );

  return {
    tempFactor,
    humidityFactor,
    substrateFactor,
    co2MorphFactor,
    growthRatePct,
    turgorMpa,
    stipeHeightRatio,
    stipeThicknessRatio,
    capRadiusRatio,
    capOpenAngleDeg,
    phototropismDeg,
    myceliumDensity,
    sporeYieldIndex,
    wallIntegrityPct,
    membraneIntegrityPct,
    polarityIndexPct,
  };
}

const BASELINE_GROWTH_PCT = coreMetrics(DEFAULT_FUNGI_ENV).growthRatePct;

export function computeFungiState(
  env: FungiEnvironmentParams,
  progress: number
): FungiComputedState {
  const clampedProgress = clamp(progress, 0, 1);
  const stage =
    FUNGI_LIFECYCLE_STAGES.find(
      (s) => clampedProgress >= s.startProgress && clampedProgress < s.endProgress
    ) ?? FUNGI_LIFECYCLE_STAGES[FUNGI_LIFECYCLE_STAGES.length - 1];

  const stageSpan = Math.max(0.001, stage.endProgress - stage.startProgress);
  const stageLocalProgress = clamp((clampedProgress - stage.startProgress) / stageSpan, 0, 1);

  const m = coreMetrics(env);
  const baselineDeltaGrowthPct = m.growthRatePct - BASELINE_GROWTH_PCT;

  // Determine clear non-hue-only diagnosis
  let statusTone: 'nominal' | 'warning' | 'critical' = 'nominal';
  let diagnosisVi = 'Điều kiện thuận lợi: áp suất trương đủ mạnh giúp cuống vươn thẳng và mũ xòe đều.';
  let diagnosisEn = 'Balanced conditions: strong osmotic turgor supports sturdy stipe lift and even cap opening.';

  if (env.perturbation === 'chitin_inhibitor') {
    statusTone = 'critical';
    diagnosisVi = 'Ức chế Chitin: thành tế bào suy yếu nặng, mũi sợi nấm phình vỡ và cuống mất khả năng nâng đỡ.';
    diagnosisEn = 'Chitin inhibition: weakened cell wall causes apical ballooning and collapsed stipe elongation.';
  } else if (env.perturbation === 'ergosterol_inhibitor') {
    statusTone = 'critical';
    diagnosisVi = 'Ức chế Ergosterol: màng rò rỉ ion làm sụt áp suất trương, sợi nấm và mũ còi cọc.';
    diagnosisEn = 'Ergosterol blockade: membrane leakage drops turgor, stunting hyphae and fruiting cap size.';
  } else if (env.perturbation === 'spitzenkorper_disrupt') {
    statusTone = 'critical';
    diagnosisVi = 'Rối loạn Spitzenkörper: túi tiết mất cực tính, sợi nấm phân nhánh lệch và thể quả biến dạng.';
    diagnosisEn = 'Spitzenkörper disruption: vesicles lose polarity, yielding erratic branching and deformed growth.';
  } else if (env.co2Ppm >= 1900) {
    statusTone = 'warning';
    diagnosisVi = 'CO₂ cao kích thích cuống vươn dài mảnh nhưng ức chế mũ xòe rộng (giảm diện tích phóng bào tử).';
    diagnosisEn = 'Elevated CO₂ triggers etiolated tall stipes while suppressing cap opening and spore release.';
  } else if (env.humidityPct < 58) {
    statusTone = 'warning';
    diagnosisVi = 'Thiếu ẩm làm sụt áp suất trương (turgor), kéo chậm tốc độ giãn cuống và khiến mũ khó bung.';
    diagnosisEn = 'Low humidity depresses turgor pressure, slowing stipe extension and restricting cap expansion.';
  } else if (env.temperatureC >= 30) {
    statusTone = 'warning';
    diagnosisVi = 'Nhiệt độ cao làm giảm hoạt tính enzyme phân giải cơ chất và suy yếu hệ sợi nấm.';
    diagnosisEn = 'High temperature impairs extracellular enzyme activity and reduces mycelial vigor.';
  } else if (env.temperatureC <= 13) {
    statusTone = 'warning';
    diagnosisVi = 'Nhiệt độ thấp thích hợp kích thích tạo nụ (pinning) nhưng làm chậm tốc độ lớn của thể quả.';
    diagnosisEn = 'Cool temperature favors primordia initiation (pinning) while slowing fruiting elongation.';
  }

  // Generate response curves (Temperature 8..38°C & CO₂ 400..4000 ppm)
  const tempCurve: FungiCurvePoint[] = [];
  for (let t = 8; t <= 38; t += 2) {
    tempCurve.push({ x: t, y: computeTempFactor(t) });
  }

  const co2Curve: FungiCurvePoint[] = [];
  for (let c = 400; c <= 4000; c += 200) {
    co2Curve.push({ x: c, y: computeCo2Freshness(c) });
  }

  return {
    stage,
    stageLocalProgress,
    ...m,
    baselineDeltaGrowthPct,
    diagnosisVi,
    diagnosisEn,
    statusTone,
    tempCurve,
    co2Curve,
  };
}
