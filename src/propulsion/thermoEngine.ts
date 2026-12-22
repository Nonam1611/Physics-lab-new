import type {
  StirlingParams,
  ThermoCyclePoint,
  ThermoEngineResult,
  VcrParams,
  WankelParams,
} from './types';

const R_AIR = 287.05; // J/(kg*K)
const R_HELIUM = 2077.1; // J/(kg*K)

export const DEFAULT_VCR_PARAMS: VcrParams = {
  compressionRatio: 11.5,
  boostBar: 0.9,
  rpm: 3400,
  throttlePct: 80,
  fuelOctane: 95,
  cylinders: 5,
};

export const DEFAULT_WANKEL_PARAMS: WankelParams = {
  eccentricityMm: 15,
  generatingRadiusMm: 105,
  rpm: 5600,
  throttlePct: 85,
  apexSealLeakagePct: 2.0,
};

export const DEFAULT_STIRLING_PARAMS: StirlingParams = {
  hotTempK: 920,
  coldTempK: 310,
  meanPressureBar: 32,
  regeneratorEffPct: 88,
  phaseAngleDeg: 90,
  rpm: 1600,
};

/**
 * Computes closed 720-deg 4-stroke cycle for a Saab-style Multi-Link Variable Compression Ratio engine.
 */
export function computeVcrCycle(params: VcrParams): ThermoEngineResult {
  const cr = Math.max(7.5, Math.min(15.0, params.compressionRatio));
  const boostBar = Math.max(0, Math.min(2.2, params.boostBar));
  const rpm = Math.max(800, Math.min(7500, params.rpm));
  const throttle = Math.max(0.15, Math.min(1, params.throttlePct / 100));
  const cyl = params.cylinders === 4 ? 4 : 5;

  // 1.6L total displacement -> 320 cc/cyl (5-cyl) or 400 cc/cyl (4-cyl)
  const totalDisplacementCc = 1600;
  const sweptCc = totalDisplacementCc / cyl;
  const clearanceCc = sweptCc / (cr - 1);
  const vMin = clearanceCc;
  const vMax = clearanceCc + sweptCc;

  const pIntakeBar = (0.38 + 0.62 * throttle) * (1 + boostBar * 0.88);
  const tIntakeK = 305 + boostBar * 24;
  const gammaComp = 1.35;
  const gammaExp = 1.27;

  // Trapped air mass per cylinder (kg)
  const mAir = ((pIntakeBar * 1e5) * (vMax * 1e-6)) / (R_AIR * tIntakeK);
  // Lower heating value scaled by throttle & volumetric efficiency
  const qFuelTotalJ = mAir * (1 / 14.7) * 43.2e6 * (0.55 + 0.45 * throttle);

  const points: ThermoCyclePoint[] = [];
  const stepDeg = 4; // 180 points -> smooth closed loop

  let peakP = pIntakeBar;
  let peakT = tIntakeK;
  let workSingleCylJ = 0;

  let prevV = vMin;
  let prevP = pIntakeBar;

  // Wiebe combustion burn fraction over theta in [348..408] deg
  const burnFrac = (deg: number) => {
    if (deg <= 348) return 0;
    if (deg >= 408) return 1;
    const x = (deg - 348) / 60;
    return 1 - Math.exp(-5 * Math.pow(x, 2.6));
  };

  const rodRatio = 0.28; // λ = crank radius r / connecting rod length L
  const sliderCrankVolNorm = (angleDeg: number) => {
    const angleRad = (angleDeg * Math.PI) / 180;
    const sinA = Math.sin(angleRad);
    return (
      0.5 *
      (1 - Math.cos(angleRad) + (1 / rodRatio) * (1 - Math.sqrt(Math.max(0.1, 1 - rodRatio * rodRatio * sinA * sinA))))
    );
  };

  for (let deg = 0; deg <= 720; deg += stepDeg) {
    const rad = (deg * Math.PI) / 180;
    // Exact slider-crank normalized piston displacement from TDC (0 at 0/360/720, 1 at 180/540)
    const sNorm = sliderCrankVolNorm(deg);
    const volCc = vMin + sweptCc * Math.min(1, Math.max(0, sNorm));

    let pBar = pIntakeBar;
    let tempK = tIntakeK;
    let strokeLabelVi = 'Kỳ Nạp';
    let strokeLabelEn = 'Intake Stroke';

    if (deg <= 180) {
      // Intake stroke
      pBar = pIntakeBar * (1 - 0.04 * Math.sin(rad));
      tempK = tIntakeK;
      strokeLabelVi = 'Kỳ Nạp (Tăng áp)';
      strokeLabelEn = 'Boosted Intake';
    } else if (deg <= 360) {
      // Compression + early ignition near TDC
      const ratioV = vMax / volCc;
      const pMotored = pIntakeBar * Math.pow(ratioV, gammaComp);
      const tMotored = tIntakeK * Math.pow(ratioV, gammaComp - 1);
      const xb = burnFrac(deg);
      const dTComb = (qFuelTotalJ * xb) / Math.max(1e-4, mAir * 920);
      tempK = tMotored + dTComb;
      pBar = pMotored * (tempK / Math.max(200, tMotored));
      strokeLabelVi = deg > 344 ? 'Đánh lửa & Nén' : 'Kỳ Nén';
      strokeLabelEn = deg > 344 ? 'Ignition & Compression' : 'Compression';
    } else if (deg <= 540) {
      // Combustion completion + Power expansion
      const vAt360 = vMin;
      const pTdcPeak = pIntakeBar * Math.pow(vMax / vAt360, gammaComp);
      const tTdcMotored = tIntakeK * Math.pow(vMax / vAt360, gammaComp - 1);
      const xb = burnFrac(deg);
      const tCombPeak = tTdcMotored + (qFuelTotalJ * 0.92) / Math.max(1e-4, mAir * 980);
      const pCombPeak = pTdcPeak * (tCombPeak / Math.max(200, tTdcMotored));

      if (deg <= 408) {
        const expRatio = vAt360 / volCc;
        const tLocal = tTdcMotored + (qFuelTotalJ * xb) / Math.max(1e-4, mAir * 980);
        tempK = tLocal * Math.pow(Math.max(0.15, expRatio), gammaExp - 1);
        pBar = pTdcPeak * (tLocal / tTdcMotored) * Math.pow(expRatio, gammaExp);
      } else {
        const v408 = vMin + sweptCc * Math.min(1, Math.max(0, sliderCrankVolNorm(408)));
        const expRatio = v408 / volCc;
        const p408 = pCombPeak * Math.pow(vMin / v408, gammaExp);
        const t408 = tCombPeak * Math.pow(vMin / v408, gammaExp - 1);
        pBar = p408 * Math.pow(expRatio, gammaExp);
        tempK = t408 * Math.pow(expRatio, gammaExp - 1);
        // Blowdown tail near BDC 520..540
        if (deg > 515) {
          const blend = (deg - 515) / 25;
          pBar = pBar * (1 - blend) + 1.18 * blend;
        }
      }
      strokeLabelVi = 'Kỳ Sinh công (Nổ)';
      strokeLabelEn = 'Power Expansion';
    } else {
      // Exhaust stroke
      pBar = 1.15 - 0.1 * Math.sin(rad) + (deg > 700 ? (pIntakeBar - 1.05) * ((deg - 700) / 20) : 0);
      tempK = 860 - ((deg - 540) / 180) * 180;
      strokeLabelVi = 'Kỳ Xả';
      strokeLabelEn = 'Exhaust Stroke';
    }

    if (pBar > peakP) peakP = pBar;
    if (tempK > peakT) peakT = tempK;

    if (deg > 0) {
      // Trapezoidal integral P dV in Joules (1 bar * 1 cc = 0.1 J)
      workSingleCylJ += 0.5 * (pBar + prevP) * (volCc - prevV) * 0.1;
    }
    prevV = volCc;
    prevP = pBar;

    const entropyIndex = Number(
      (0.718 * Math.log(Math.max(250, tempK) / tIntakeK) + 0.287 * Math.log(volCc / vMin)).toFixed(3)
    );

    points.push({
      angleDeg: deg,
      volumeCc: Number(volCc.toFixed(2)),
      pressureBar: Number(pBar.toFixed(2)),
      temperatureK: Number(tempK.toFixed(0)),
      entropyIndex,
      strokeLabelVi,
      strokeLabelEn,
    });
  }

  const netIndicatedWorkAllCylJ = Math.max(0, workSingleCylJ * cyl);
  const cyclesPerSec = rpm / 120; // 4-stroke = 1 cycle per 2 revolutions
  const indicatedPowerKw = (netIndicatedWorkAllCylJ * cyclesPerSec) / 1000;
  // Mechanical friction loss rises with RPM^1.4 and peak pressure
  const mechEfficiency = Math.max(0.72, 0.91 - (rpm / 7500) * 0.11);
  const brakePowerKw = indicatedPowerKw * mechEfficiency;
  const torqueNm = (brakePowerKw * 1000) / Math.max(1, (rpm * 2 * Math.PI) / 60);

  const qTotalAllCylJ = qFuelTotalJ * cyl;
  const thermalEfficiencyPct =
    qTotalAllCylJ > 0 ? Math.min(48, Math.max(12, ((netIndicatedWorkAllCylJ * mechEfficiency) / qTotalAllCylJ) * 100)) : 28;
  const bsfc = 3600000 / (43200 * (thermalEfficiencyPct / 100)); // g/kWh

  // Knock onset score: high CR + high boost + low octane increases knock tendency
  const octaneBonus = (params.fuelOctane - 92) * 0.55;
  const effectiveCrStress = cr + boostBar * 3.1 - octaneBonus;
  const knockMarginPct = Number(((14.2 - effectiveCrStress) * 12).toFixed(1));

  const summaryVi =
    knockMarginPct < 0
      ? `Cảnh báo kích nổ (${knockMarginPct}%): ở áp suất tăng áp ${boostBar.toFixed(1)} bar, cơ cấu VCR cần hạ tỉ số nén xuống ~${Math.max(8, cr - 2.5).toFixed(1)}:1.`
      : `Tỉ số nén ${cr.toFixed(1)}:1 đang tối ưu hiệu suất nhiệt ${thermalEfficiencyPct.toFixed(1)}% với biên an toàn kích nổ ${knockMarginPct}%.`;
  const summaryEn =
    knockMarginPct < 0
      ? `Knock risk (${knockMarginPct}%): under ${boostBar.toFixed(1)} bar boost, VCR actuator must lower ratio toward ~${Math.max(8, cr - 2.5).toFixed(1)}:1.`
      : `Compression ${cr.toFixed(1)}:1 yields ${thermalEfficiencyPct.toFixed(1)}% thermal efficiency with ${knockMarginPct}% knock safety margin.`;

  return {
    engineId: 'vcr_engine',
    cyclePoints: points,
    thermalEfficiencyPct: Number(thermalEfficiencyPct.toFixed(1)),
    indicatedWorkJPerCycle: Number(netIndicatedWorkAllCylJ.toFixed(1)),
    brakePowerKw: Number(brakePowerKw.toFixed(1)),
    torqueNm: Number(torqueNm.toFixed(1)),
    peakPressureBar: Number(peakP.toFixed(1)),
    peakTempK: Math.round(peakT),
    specificFuelOrHeatMetric: Number(bsfc.toFixed(0)),
    knockMarginPct,
    torqueRipplePct: cyl === 5 ? 18 : 26,
    clearanceVolumeCc: Number(clearanceCc.toFixed(1)),
    sweptVolumeCc: Number(totalDisplacementCc.toFixed(0)),
    summaryVi,
    summaryEn,
  };
}

/**
 * Computes closed cycle for a Wankel Rotary Epitrochoid engine (single-rotor chamber trace).
 */
export function computeWankelCycle(params: WankelParams): ThermoEngineResult {
  const e = Math.max(10, Math.min(20, params.eccentricityMm));
  const R = Math.max(85, Math.min(135, params.generatingRadiusMm));
  const rpm = Math.max(1000, Math.min(9000, params.rpm));
  const throttle = Math.max(0.2, Math.min(1, params.throttlePct / 100));
  const leakFrac = Math.max(0, Math.min(0.15, params.apexSealLeakagePct / 100));

  // Swept chamber volume scales with e * R * housingWidth (assume width 70 mm)
  const widthMm = 70;
  const sweptCc = Number(((3 * Math.sqrt(3) * e * R * widthMm) / 1000).toFixed(1));
  const geometricCr = Math.min(11.2, Math.max(8.2, 6.2 + (R / e) * 0.42));
  const clearanceCc = sweptCc / (geometricCr - 1);
  const vMin = clearanceCc;
  const vMax = clearanceCc + sweptCc;

  const pIntakeBar = 0.42 + 0.58 * throttle;
  const tIntakeK = 310;
  const gammaComp = 1.33;
  const gammaExp = 1.25;

  const mAir = ((pIntakeBar * 1e5) * (vMax * 1e-6)) / (R_AIR * tIntakeK);
  const qFuelJ = mAir * (1 / 14.7) * 43.2e6 * (0.58 + 0.42 * throttle) * (1 - leakFrac * 1.4);

  const points: ThermoCyclePoint[] = [];
  // Eccentric shaft completes 1080 deg per full rotor revolution, 3 faces fire once every 360 deg shaft -> trace 1 chamber over 1080 deg normalized as 0..720 cycle
  const stepDeg = 4;
  let peakP = pIntakeBar;
  let peakT = tIntakeK;
  let workOneFaceJ = 0;
  let prevV = vMin;
  let prevP = pIntakeBar;

  const burnFrac = (deg: number) => {
    if (deg <= 345) return 0;
    if (deg >= 425) return 1;
    const x = (deg - 345) / 80;
    return 1 - Math.exp(-4.5 * Math.pow(x, 2.3));
  };

  for (let deg = 0; deg <= 720; deg += stepDeg) {
    const rad = (deg * Math.PI) / 180;
    const sNorm = 0.5 * (1 - Math.cos(rad));
    const volCc = vMin + sweptCc * sNorm;

    let pBar = pIntakeBar;
    let tempK = tIntakeK;
    let strokeLabelVi = 'Nạp mặt 1';
    let strokeLabelEn = 'Intake Phase';

    if (deg <= 180) {
      pBar = pIntakeBar * (1 - 0.05 * Math.sin(rad));
      tempK = tIntakeK;
    } else if (deg <= 360) {
      const ratioV = vMax / volCc;
      const leakAtten = 1 - leakFrac * (0.35 + 0.65 * ((deg - 180) / 180));
      const pMot = pIntakeBar * Math.pow(ratioV, gammaComp) * leakAtten;
      const tMot = tIntakeK * Math.pow(ratioV, gammaComp - 1);
      const xb = burnFrac(deg);
      tempK = tMot + (qFuelJ * xb) / Math.max(1e-4, mAir * 960);
      pBar = pMot * (tempK / Math.max(200, tMot));
      strokeLabelVi = deg > 342 ? 'Đánh lửa kép' : 'Nén (Bám epitrochoid)';
      strokeLabelEn = deg > 342 ? 'Twin-Spark Ignition' : 'Compression';
    } else if (deg <= 540) {
      const pTdc = pIntakeBar * Math.pow(vMax / vMin, gammaComp) * (1 - leakFrac);
      const tTdc = tIntakeK * Math.pow(vMax / vMin, gammaComp - 1);
      const xb = burnFrac(deg);
      const tLocal = tTdc + (qFuelJ * xb) / Math.max(1e-4, mAir * 990);
      const ratioV = vMin / volCc;
      tempK = tLocal * Math.pow(Math.max(0.18, ratioV), gammaExp - 1);
      pBar = pTdc * (tLocal / tTdc) * Math.pow(ratioV, gammaExp) * (1 - leakFrac * 0.5);
      if (deg > 515) {
        const b = (deg - 515) / 25;
        pBar = pBar * (1 - b) + 1.15 * b;
      }
      strokeLabelVi = 'Giãn nở Sinh công';
      strokeLabelEn = 'Power Expansion';
    } else {
      pBar = 1.12 - 0.08 * Math.sin(rad);
      tempK = 930 - ((deg - 540) / 180) * 190;
      strokeLabelVi = 'Xả khí ngoại biên';
      strokeLabelEn = 'Peripheral Exhaust';
    }

    if (pBar > peakP) peakP = pBar;
    if (tempK > peakT) peakT = tempK;
    if (deg > 0) {
      workOneFaceJ += 0.5 * (pBar + prevP) * (volCc - prevV) * 0.1;
    }
    prevV = volCc;
    prevP = pBar;

    const entropyIndex = Number(
      (0.718 * Math.log(Math.max(250, tempK) / tIntakeK) + 0.287 * Math.log(volCc / vMin)).toFixed(3)
    );

    points.push({
      angleDeg: deg,
      volumeCc: Number(volCc.toFixed(2)),
      pressureBar: Number(pBar.toFixed(2)),
      temperatureK: Number(tempK.toFixed(0)),
      entropyIndex,
      strokeLabelVi,
      strokeLabelEn,
    });
  }

  // Wankel eccentric shaft fires 1 power pulse per 360 shaft deg (3 faces / 1080 deg shaft)
  const pulsesPerSec = rpm / 60;
  const totalIndicatedPowerKw = (Math.max(0, workOneFaceJ) * pulsesPerSec) / 1000;
  const mechEff = Math.max(0.74, 0.9 - leakFrac * 0.45);
  const brakePowerKw = totalIndicatedPowerKw * mechEff;
  const torqueNm = (brakePowerKw * 1000) / Math.max(1, (rpm * 2 * Math.PI) / 60);

  const thermalEfficiencyPct =
    qFuelJ > 0 ? Math.min(39, Math.max(10, ((Math.max(0, workOneFaceJ) * mechEff) / qFuelJ) * 100)) : 24;
  const bsfc = 3600000 / (43200 * (thermalEfficiencyPct / 100));

  const summaryVi =
    params.apexSealLeakagePct > 5
      ? `Mòn phớt đỉnh (${params.apexSealLeakagePct.toFixed(1)}%) làm lọt khí qua 3 khoang buồng epitrochoid, kéo tụt công suất và áp suất nổ.`
      : `Rotor tam giác quay êm (tỉ số 3:1 so với trục lệch tâm), gợn mô-men thấp và đạt ${brakePowerKw.toFixed(1)} kW tại ${rpm} RPM.`;
  const summaryEn =
    params.apexSealLeakagePct > 5
      ? `Apex seal blow-by (${params.apexSealLeakagePct.toFixed(1)}%) leaks pressure across epitrochoid chambers, reducing net torque.`
      : `3:1 epitrochoid planetary rotor runs smoothly with minimal torque ripple (${brakePowerKw.toFixed(1)} kW at ${rpm} RPM).`;

  return {
    engineId: 'wankel_rotary',
    cyclePoints: points,
    thermalEfficiencyPct: Number(thermalEfficiencyPct.toFixed(1)),
    indicatedWorkJPerCycle: Number(Math.max(0, workOneFaceJ).toFixed(1)),
    brakePowerKw: Number(brakePowerKw.toFixed(1)),
    torqueNm: Number(torqueNm.toFixed(1)),
    peakPressureBar: Number(peakP.toFixed(1)),
    peakTempK: Math.round(peakT),
    specificFuelOrHeatMetric: Number(bsfc.toFixed(0)),
    torqueRipplePct: 9.5, // Very smooth continuous firing
    clearanceVolumeCc: Number(clearanceCc.toFixed(1)),
    sweptVolumeCc: sweptCc,
    summaryVi,
    summaryEn,
  };
}

/**
 * Computes closed-cycle Schmidt Isothermal Thermodynamics for a Multi-Stage Regenerated Stirling Engine.
 */
export function computeStirlingCycle(params: StirlingParams): ThermoEngineResult {
  const th = Math.max(550, Math.min(1250, params.hotTempK));
  const tc = Math.max(260, Math.min(th - 120, params.coldTempK));
  const pMeanBar = Math.max(4, Math.min(70, params.meanPressureBar));
  const regenEff = Math.max(0.4, Math.min(0.99, params.regeneratorEffPct / 100));
  const alphaRad = (Math.max(45, Math.min(135, params.phaseAngleDeg)) * Math.PI) / 180;
  const rpm = Math.max(200, Math.min(4000, params.rpm));

  const sweptHotCc = 240;
  const sweptColdCc = 240;
  const deadHotCc = 35;
  const deadColdCc = 35;
  const deadRegenCc = 65;
  const tRegenK = (th - tc) / Math.log(th / tc);

  // Average inverse temperature integral for total Helium mass conservation
  const vMeanHot = sweptHotCc * 0.5 + deadHotCc;
  const vMeanCold = sweptColdCc * 0.5 + deadColdCc;
  const totalMassKg =
    ((pMeanBar * 1e5) / R_HELIUM) *
    ((vMeanHot * 1e-6) / th + (deadRegenCc * 1e-6) / tRegenK + (vMeanCold * 1e-6) / tc);

  const points: ThermoCyclePoint[] = [];
  const stepDeg = 3;
  let peakP = 0;
  let workJ = 0;
  let prevV = 0;
  let prevP = 0;

  for (let deg = 0; deg <= 360; deg += stepDeg) {
    const theta = (deg * Math.PI) / 180;
    const vHot = 0.5 * sweptHotCc * (1 - Math.cos(theta)) + deadHotCc;
    const vCold = 0.5 * sweptColdCc * (1 - Math.cos(theta - alphaRad)) + deadColdCc;
    const totalVolCc = vHot + deadRegenCc + vCold;

    const invTempVolSum = (vHot * 1e-6) / th + (deadRegenCc * 1e-6) / tRegenK + (vCold * 1e-6) / tc;
    const pBar = (totalMassKg * R_HELIUM) / invTempVolSum / 1e5;

    // Effective mass-weighted gas temperature along cycle
    const effectiveTempK = (totalVolCc * 1e-6) / invTempVolSum;
    if (pBar > peakP) peakP = pBar;

    if (deg > 0) {
      workJ += 0.5 * (pBar + prevP) * (totalVolCc - prevV) * 0.1;
    }
    prevV = totalVolCc;
    prevP = pBar;

    const strokeLabelVi =
      deg < 90
        ? 'Giãn nở đẳng nhiệt (Nóng)'
        : deg < 180
          ? 'Hồi nhiệt qua lưới xốp'
          : deg < 270
            ? 'Nén đẳng nhiệt (Lạnh)'
            : 'Nhận nhiệt tái sinh';
    const strokeLabelEn =
      deg < 90
        ? 'Isothermal Expansion (Hot)'
        : deg < 180
          ? 'Regenerative Cooling'
          : deg < 270
            ? 'Isothermal Compression (Cold)'
            : 'Regenerative Heating';

    const entropyIndex = Number(
      (3.11 * Math.log(effectiveTempK / tc) + 2.077 * Math.log(totalVolCc / (deadHotCc + deadRegenCc + deadColdCc))).toFixed(3)
    );

    points.push({
      angleDeg: deg,
      volumeCc: Number(totalVolCc.toFixed(2)),
      pressureBar: Number(pBar.toFixed(2)),
      temperatureK: Math.round(effectiveTempK),
      entropyIndex,
      strokeLabelVi,
      strokeLabelEn,
    });
  }

  const carnotPct = (1 - tc / th) * 100;
  // Stirling efficiency drops sharply when regenerator effectiveness < 95% due to unrecovered heat swing (cv * dT * (1 - regenEff))
  const regenLossFactor = 1 + ((1 - regenEff) * (th - tc) * 1.35) / Math.max(200, th);
  const mechFriction = Math.max(0.75, 0.93 - (rpm / 4000) * 0.12);
  const actualEffPct = Math.min(carnotPct * 0.85, (carnotPct / regenLossFactor) * mechFriction);

  const indicatedPowerKw = (Math.max(0, workJ) * (rpm / 60)) / 1000;
  const brakePowerKw = indicatedPowerKw * mechFriction;
  const torqueNm = (brakePowerKw * 1000) / Math.max(1, (rpm * 2 * Math.PI) / 60);
  const heatInputKw = actualEffPct > 1 ? brakePowerKw / (actualEffPct / 100) : 0;

  const summaryVi = `Giới hạn Carnot ${carnotPct.toFixed(1)}% · Hiệu suất thực ${actualEffPct.toFixed(1)}% (Bộ hồi nhiệt ${params.regeneratorEffPct}% giữ nhiệt chu trình kín Helium).`;
  const summaryEn = `Carnot limit ${carnotPct.toFixed(1)}% · Actual efficiency ${actualEffPct.toFixed(1)}% (${params.regeneratorEffPct}% regenerator recovery in closed Helium loop).`;

  return {
    engineId: 'stirling_multistage',
    cyclePoints: points,
    thermalEfficiencyPct: Number(actualEffPct.toFixed(1)),
    carnotLimitPct: Number(carnotPct.toFixed(1)),
    indicatedWorkJPerCycle: Number(Math.max(0, workJ).toFixed(1)),
    brakePowerKw: Number(brakePowerKw.toFixed(2)),
    torqueNm: Number(torqueNm.toFixed(1)),
    peakPressureBar: Number(peakP.toFixed(1)),
    peakTempK: Math.round(th),
    specificFuelOrHeatMetric: Number(heatInputKw.toFixed(1)),
    torqueRipplePct: 14,
    clearanceVolumeCc: deadHotCc + deadColdCc + deadRegenCc,
    sweptVolumeCc: sweptHotCc + sweptColdCc,
    summaryVi,
    summaryEn,
  };
}
