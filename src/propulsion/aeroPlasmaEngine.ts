import type {
  AeroPlasmaPoint,
  AeroPlasmaResult,
  FusionMhdParams,
  IonHallParams,
  TurbofanScramjetParams,
} from './types';

export const DEFAULT_TURBOFAN_SCRAMJET_PARAMS: TurbofanScramjetParams = {
  mode: 'turbofan',
  machNumber: 0.82,
  altitudeKm: 10.5,
  bypassRatio: 8.5,
  overallPressureRatio: 34,
  combustorTempK: 1620,
  equivalenceRatio: 0.78,
  rampAngleDeg: 14,
};

export const DEFAULT_ION_HALL_PARAMS: IonHallParams = {
  thrusterType: 'hall_het',
  propellant: 'xenon',
  dischargeVoltageV: 450,
  massFlowMgPerSec: 12,
  magneticFieldMt: 24,
};

export const DEFAULT_FUSION_MHD_PARAMS: FusionMhdParams = {
  concept: 'fusion_mirror',
  magneticFieldT: 8.5,
  plasmaTempKevOrCond: 24,
  densityOrCurrent: 2.2,
  nozzleExpansionRatio: 14,
};

function isaAtmosphere(altKm: number) {
  const h = Math.max(0, Math.min(45, altKm));
  const g0 = 9.80665;
  const rAir = 287.05287;
  if (h <= 11) {
    const lapse = -0.0065; // K/m
    const tempK = 288.15 + lapse * h * 1000;
    const pKpa = 101.325 * Math.pow(tempK / 288.15, -g0 / (rAir * lapse));
    const rho = (pKpa * 1000) / (rAir * tempK);
    return { tempK, pKpa, rho };
  }
  const t11 = 216.65;
  const p11 = 101.325 * Math.pow(t11 / 288.15, -g0 / (rAir * -0.0065));
  if (h <= 20) {
    const tempK = t11;
    const pKpa = p11 * Math.exp((-g0 * (h - 11) * 1000) / (rAir * tempK));
    const rho = (pKpa * 1000) / (rAir * tempK);
    return { tempK, pKpa, rho };
  }
  const p20 = p11 * Math.exp((-g0 * 9000) / (rAir * t11));
  if (h <= 32) {
    const lapse = 0.001; // K/m
    const tempK = t11 + lapse * (h - 20) * 1000;
    const pKpa = p20 * Math.pow(tempK / t11, -g0 / (rAir * lapse));
    const rho = (pKpa * 1000) / (rAir * tempK);
    return { tempK, pKpa, rho };
  }
  const t32 = 228.65;
  const p32 = p20 * Math.pow(t32 / t11, -g0 / (rAir * 0.001));
  const lapse = 0.0028; // K/m (32–47 km stratopause layer)
  const tempK = t32 + lapse * (h - 32) * 1000;
  const pKpa = p32 * Math.pow(tempK / t32, -g0 / (rAir * lapse));
  const rho = (pKpa * 1000) / (rAir * tempK);
  return { tempK, pKpa, rho };
}

/**
 * Computes Brayton/Oblique-Shock cycle telemetry for High-Bypass Turbofan and Supersonic Ramjet/Scramjet.
 */
export function computeTurbofanScramjetSim(params: TurbofanScramjetParams): AeroPlasmaResult {
  const isScram = params.mode === 'ramjet_scramjet';
  const gamma = 1.4;
  const cp = 1005; // J/(kg*K)
  const g0 = 9.80665;

  if (!isScram) {
    const mach = Math.max(0, Math.min(0.95, params.machNumber));
    const alt = Math.max(0, Math.min(15, params.altitudeKm));
    const bpr = Math.max(1.5, Math.min(12, params.bypassRatio));
    const opr = Math.max(10, Math.min(50, params.overallPressureRatio));
    const tt4 = Math.max(1150, Math.min(2000, params.combustorTempK));

    const atm = isaAtmosphere(alt);
    const a0 = Math.sqrt(gamma * 287.05 * atm.tempK);
    const v0 = mach * a0;

    // Intake total conditions
    const tt2 = atm.tempK * (1 + 0.5 * (gamma - 1) * mach * mach);
    const pt2 = atm.pKpa * Math.pow(tt2 / atm.tempK, gamma / (gamma - 1));

    // Compressor exit (Station 3)
    const etaComp = 0.88;
    const tt3 = tt2 * (1 + (Math.pow(opr, (gamma - 1) / gamma) - 1) / etaComp);
    const pt3 = pt2 * opr;

    // Core mass flow & bypass cold air flow
    const mCore = 38 * (atm.rho / 1.225) * (0.65 + 0.35 * (opr / 35));
    const mCold = mCore * bpr;
    const fFuelRatio = Math.max(0.012, (cp * (tt4 - tt3)) / 43.2e6);
    const mFuel = mCore * fFuelRatio;

    // Fan pressure ratio ~ 1.55
    const fpr = 1.55;
    const tt13 = tt2 * (1 + (Math.pow(fpr, (gamma - 1) / gamma) - 1) / 0.9);
    const workFan = (mCold + mCore) * cp * (tt13 - tt2) * 0.45;
    const workComp = mCore * cp * (tt3 - tt2);
    const tt5 = Math.max(tt3 + 120, tt4 - (workComp + workFan) / Math.max(1, mCore * 1140));
    const pt5 = pt3 * Math.pow(tt5 / tt4, gamma / (gamma - 1));

    // Exhaust velocities
    const vJetHot = Math.sqrt(Math.max(4000, 2 * 1140 * tt5 * (1 - Math.pow(atm.pKpa / Math.max(atm.pKpa + 2, pt5), 0.25))));
    const vJetCold = Math.sqrt(Math.max(2000, 2 * cp * tt13 * (1 - Math.pow(atm.pKpa / Math.max(atm.pKpa + 2, pt2 * fpr), 0.285))));

    const thrustN = Math.max(1000, mCold * (vJetCold - v0) + mCore * (vJetHot - v0) + mFuel * vJetHot);
    const thrustKn = thrustN / 1000;
    const isp = thrustN / Math.max(0.1, mFuel * g0);
    const tsfc = (mFuel * 1000) / Math.max(0.5, thrustKn); // g/(kN*s)

    const pJetPower = 0.5 * (mCold * (vJetCold * vJetCold - v0 * v0) + mCore * (vJetHot * vJetHot - v0 * v0));
    const qIn = mFuel * 43.2e6;
    const overallEffPct = qIn > 0 ? Math.min(58, Math.max(12, ((thrustN * Math.max(40, v0)) / qIn) * 100)) : 28;
    const thermalEffPct = qIn > 0 ? Math.min(62, Math.max(22, (pJetPower / qIn) * 100)) : 40;
    const avgVj = (mCold * vJetCold + mCore * vJetHot) / Math.max(1, mCold + mCore);

    const axialProfile: AeroPlasmaPoint[] = [
      { x: 0, primary: Number(atm.tempK.toFixed(0)), secondary: Number(atm.pKpa.toFixed(1)), label: 'Intake' },
      { x: 1, primary: Number(tt2.toFixed(0)), secondary: Number(pt2.toFixed(1)), label: 'Fan' },
      { x: 2, primary: Number(tt3.toFixed(0)), secondary: Number(pt3.toFixed(1)), label: 'HPC' },
      { x: 3, primary: Number(tt4.toFixed(0)), secondary: Number((pt3 * 0.96).toFixed(1)), label: 'Burner' },
      { x: 4, primary: Number(tt5.toFixed(0)), secondary: Number(pt5.toFixed(1)), label: 'Turbine' },
      { x: 5, primary: Number((tt5 * 0.78).toFixed(0)), secondary: Number(atm.pKpa.toFixed(1)), label: 'Nozzle' },
    ];

    const machEnvelope: AeroPlasmaPoint[] = [];
    for (let m = 0.0; m <= 0.95; m += 0.1) {
      const vSim = m * a0;
      const fDecay = Math.max(0.25, 1 - 0.35 * m + 0.12 * m * m);
      const thrM = thrustKn * fDecay * (1 / Math.max(0.45, 1 - 0.35 * mach + 0.12 * mach * mach));
      const ispM = (thrM * 1000) / Math.max(0.1, mFuel * g0) * (1 - 0.08 * (m - mach));
      machEnvelope.push({
        x: Number(m.toFixed(2)),
        primary: Number(ispM.toFixed(0)),
        secondary: Number(thrM.toFixed(1)),
        label: `${Math.round(vSim)} m/s`,
      });
    }

    const alert = tt4 > 1860;
    return {
      engineId: 'turbofan_scramjet',
      primaryCurve: axialProfile,
      secondaryCurve: machEnvelope,
      thrustValue: Number(thrustKn.toFixed(1)),
      thrustUnit: 'kN',
      specificImpulseSec: Math.round(isp),
      exhaustVelocityKmS: Number((avgVj / 1000).toFixed(2)),
      efficiencyPct: Number((mach < 0.15 ? thermalEffPct : overallEffPct).toFixed(1)),
      metricA: { labelVi: 'Tỉ số Bypass', labelEn: 'Bypass Ratio', value: `${bpr.toFixed(1)} : 1` },
      metricB: { labelVi: 'Nhiệt độ Tuốc-bin T4', labelEn: 'Turbine TIT', value: `${tt4} K` },
      metricC: { labelVi: 'Suất tiêu hao TSFC', labelEn: 'TSFC', value: `${tsfc.toFixed(1)} g/kN·s` },
      metricD: { labelVi: 'Lưu lượng khí', labelEn: 'Total Mass Flow', value: `${(mCold + mCore).toFixed(0)} kg/s` },
      stabilityAlert: alert,
      summaryVi: alert
        ? `Cảnh báo quá nhiệt cánh tuốc-bin (T4 = ${tt4} K vượt giới hạn siêu hợp kim Ni)! Hãy giảm nhiệt độ buồng đốt.`
        : `Turbofan BPR ${bpr.toFixed(1)}:1 tạo lực đẩy ${thrustKn.toFixed(1)} kN ở Mach ${mach.toFixed(2)}, xung lượng riêng I_sp = ${Math.round(isp)} s.`,
      summaryEn: alert
        ? `Turbine blade thermal limit exceeded (TIT = ${tt4} K)! Lower combustor temperature.`
        : `High-bypass turbofan (BPR ${bpr.toFixed(1)}:1) produces ${thrustKn.toFixed(1)} kN thrust at Mach ${mach.toFixed(2)}, I_sp = ${Math.round(isp)} s.`,
    };
  }

  // SUPERSONIC RAMJET / SCRAMJET
  const mach = Math.max(1.8, Math.min(8.5, params.machNumber < 1.8 ? 4.8 : params.machNumber));
  const alt = Math.max(14, Math.min(40, params.altitudeKm < 14 ? 26 : params.altitudeKm));
  const phi = Math.max(0.25, Math.min(1.25, params.equivalenceRatio));
  const rampDeg = Math.max(7, Math.min(24, params.rampAngleDeg));

  const atm = isaAtmosphere(alt);
  const a0 = Math.sqrt(gamma * 287.05 * atm.tempK);
  const v0 = mach * a0;
  const captureAreaM2 = 0.72;
  const mAir = atm.rho * v0 * captureAreaM2;

  // Oblique shock wave compression across wedge ramp
  const betaRad = Math.min(1.3, ((rampDeg + Math.asin(1 / mach) * (180 / Math.PI)) * Math.PI) / 180);
  const mn1 = Math.max(1.05, mach * Math.sin(betaRad));
  const shockPRatio = 1 + ((2 * gamma) / (gamma + 1)) * (mn1 * mn1 - 1);
  const shockTRatio = (shockPRatio * ((gamma + 1) / (gamma - 1) + shockPRatio)) / (1 + ((gamma + 1) / (gamma - 1)) * shockPRatio);
  const t2 = atm.tempK * shockTRatio;
  const p2 = atm.pKpa * shockPRatio;

  // Supersonic combustor heat addition (Hydrogen LHV = 120 MJ/kg, stoich f_st = 0.029)
  const fFuel = 0.029 * phi;
  const mFuel = mAir * fFuel;
  const tComb = Math.min(3150, t2 + (fFuel * 120e6 * 0.84) / 1220);
  const pComb = p2 * 0.78; // Rayleigh supersonic heat-addition stagnation pressure loss
  const mComb = Math.max(0.95, mach * 0.42 - phi * 0.35);

  const vExit = Math.sqrt(v0 * v0 + 2 * 1180 * Math.max(150, tComb - atm.tempK * 1.35) * 0.62);
  const thrustN = Math.max(0, (mAir + mFuel) * vExit - mAir * v0);
  const thrustKn = thrustN / 1000;
  const isp = thrustN / Math.max(0.05, mFuel * g0);
  const effPct = Math.min(54, Math.max(8, ((thrustN * v0) / Math.max(1, mFuel * 120e6)) * 100));

  const unstartRisk = mach < 2.3 || (phi > 1.05 && mach < 4.0) || mComb < 1.05;

  const axialProfile: AeroPlasmaPoint[] = [
    { x: 0, primary: Number(atm.tempK.toFixed(0)), secondary: Number(atm.pKpa.toFixed(1)), label: 'Freestream' },
    { x: 1, primary: Number(t2.toFixed(0)), secondary: Number(p2.toFixed(1)), label: 'Oblique Shock' },
    { x: 2, primary: Number((t2 * 1.15).toFixed(0)), secondary: Number((p2 * 1.12).toFixed(1)), label: 'Isolator' },
    { x: 3, primary: Number(tComb.toFixed(0)), secondary: Number(pComb.toFixed(1)), label: 'Scram Combustor' },
    { x: 4, primary: Number((tComb * 0.68).toFixed(0)), secondary: Number((atm.pKpa * 1.2).toFixed(1)), label: 'Nozzle Exit' },
  ];

  const machEnvelope: AeroPlasmaPoint[] = [];
  for (let m = 2.0; m <= 8.5; m += 0.5) {
    const vM = m * a0;
    const ispM = 2850 - Math.pow(m - 3.6, 2) * 58;
    const fM = Math.max(4, thrustKn * (m / mach) * Math.exp(-0.08 * Math.abs(m - 5.2)));
    machEnvelope.push({
      x: m,
      primary: Number(Math.max(700, ispM).toFixed(0)),
      secondary: Number(fM.toFixed(1)),
      label: `${Math.round(vM)} m/s`,
    });
  }

  return {
    engineId: 'turbofan_scramjet',
    primaryCurve: axialProfile,
    secondaryCurve: machEnvelope,
    thrustValue: Number(thrustKn.toFixed(1)),
    thrustUnit: 'kN',
    specificImpulseSec: Math.round(isp),
    exhaustVelocityKmS: Number((vExit / 1000).toFixed(2)),
    efficiencyPct: Number(effPct.toFixed(1)),
    metricA: { labelVi: 'Mach hành trình', labelEn: 'Flight Mach', value: `M ${mach.toFixed(1)}` },
    metricB: { labelVi: 'Sóng xung kích P2/P1', labelEn: 'Shock Ratio', value: `${shockPRatio.toFixed(1)}×` },
    metricC: { labelVi: 'Mach buồng cháy', labelEn: 'Combustor Mach', value: `M ${mComb.toFixed(2)}` },
    metricD: { labelVi: 'Nhiệt độ cháy', labelEn: 'Flame Temp', value: `${Math.round(tComb)} K` },
    stabilityAlert: unstartRisk,
    summaryVi: unstartRisk
      ? `Cảnh báo nghẹt nhiệt (Thermal Unstart)! Ở Mach ${mach.toFixed(1)} với φ=${phi.toFixed(2)}, sóng xung kích bị đẩy ngược ra cửa hút.`
      : `Scramjet cháy siêu thanh (Mach buồng đốt ${mComb.toFixed(2)}) ở M ${mach.toFixed(1)} tạo lực đẩy ${thrustKn.toFixed(1)} kN và I_sp = ${Math.round(isp)} s.`,
    summaryEn: unstartRisk
      ? `Inlet thermal unstart risk! At Mach ${mach.toFixed(1)} and φ=${phi.toFixed(2)}, combustion shockwave risks expelling upstream.`
      : `Supersonic combustion (M_comb=${mComb.toFixed(2)}) at Mach ${mach.toFixed(1)} yields ${thrustKn.toFixed(1)} kN thrust and I_sp = ${Math.round(isp)} s.`,
  };
}

/**
 * Computes electrostatic acceleration physics for Hall-Effect Thrusters (HET) and Gridded Ion Engines.
 */
export function computeIonHallSim(params: IonHallParams): AeroPlasmaResult {
  const isHall = params.thrusterType === 'hall_het';
  const vDis = Math.max(200, Math.min(2400, params.dischargeVoltageV));
  const mDotMg = Math.max(1.5, Math.min(30, params.massFlowMgPerSec));
  const bMt = Math.max(8, Math.min(50, params.magneticFieldMt));

  // Ion mass (kg) and first ionization energy (eV)
  const isXenon = params.propellant === 'xenon';
  const ionMassKg = isXenon ? 2.18017e-25 : 1.3915e-25;
  const eCharge = 1.602176634e-19;
  const g0 = 9.80665;

  // Magnetic electron trapping factor (Hall needs B ~ 15..35 mT to prevent electron shorting)
  const bOpt = isHall ? 24 : 18;
  const magConfFactor = 1 - 0.38 * Math.exp(-Math.pow(bMt / 12, 2)) - 0.04 * Math.max(0, (bMt - bOpt) / 25);
  const etaVolt = (isHall ? 0.84 : 0.94) * Math.min(1, Math.max(0.55, magConfFactor));
  const etaMass = isHall ? 0.88 : 0.92;

  const vExhaustMs = Math.sqrt((2 * eCharge * vDis * etaVolt) / ionMassKg);
  const mDotKgS = mDotMg * 1e-6;
  const thrustN = mDotKgS * etaMass * vExhaustMs;
  const thrustMn = thrustN * 1000;
  const ispSec = (vExhaustMs * etaMass) / g0;

  const pBeamW = 0.5 * mDotKgS * etaMass * vExhaustMs * vExhaustMs;
  const ionizationOverheadW = (mDotMg / 10) * (isXenon ? 240 : 290) + (isHall ? 85 : 140);
  const pTotalW = pBeamW / Math.max(0.55, etaVolt) + ionizationOverheadW;
  const totalEffPct = Math.min(78, Math.max(20, ((0.5 * thrustN * vExhaustMs) / pTotalW) * 100));
  const thrustToPowerMnKw = thrustMn / Math.max(0.05, pTotalW / 1000);

  const lowFieldAlert = bMt < 13.5;

  // Axial channel profile: V(x) drop & ion acceleration v_i(x) from anode (0) to exit (100%)
  const axialProfile: AeroPlasmaPoint[] = [];
  for (let xPct = 0; xPct <= 100; xPct += 10) {
    const u = xPct / 100;
    const accelProgress = 1 / (1 + Math.exp(-(u - 0.62) * 9));
    const vLocal = vDis * (1 - accelProgress);
    const velKmS = (vExhaustMs * Math.sqrt(Math.max(0.02, accelProgress))) / 1000;
    axialProfile.push({
      x: xPct,
      primary: Number(velKmS.toFixed(2)),
      secondary: Number(vLocal.toFixed(0)),
    });
  }

  // Voltage sweep 250..2200V showing Isp vs Thrust-per-kW trade-off
  const voltageSweep: AeroPlasmaPoint[] = [];
  for (let vS = 250; vS <= 2200; vS += 150) {
    const veS = Math.sqrt((2 * eCharge * vS * etaVolt) / ionMassKg);
    const ispS = (veS * etaMass) / g0;
    const fMnS = mDotKgS * etaMass * veS * 1000;
    voltageSweep.push({
      x: vS,
      primary: Math.round(ispS),
      secondary: Number(fMnS.toFixed(1)),
    });
  }

  return {
    engineId: 'ion_hall',
    primaryCurve: axialProfile,
    secondaryCurve: voltageSweep,
    thrustValue: Number(thrustMn.toFixed(1)),
    thrustUnit: 'mN',
    specificImpulseSec: Math.round(ispSec),
    exhaustVelocityKmS: Number((vExhaustMs / 1000).toFixed(1)),
    efficiencyPct: Number(totalEffPct.toFixed(1)),
    metricA: { labelVi: 'Vận tốc Ion v_e', labelEn: 'Exhaust Vel.', value: `${(vExhaustMs / 1000).toFixed(1)} km/s` },
    metricB: { labelVi: 'Xung lượng riêng I_sp', labelEn: 'Specific Impulse', value: `${Math.round(ispSec)} s` },
    metricC: { labelVi: 'Công suất nguồn', labelEn: 'Input Power', value: `${(pTotalW / 1000).toFixed(2)} kW` },
    metricD: { labelVi: 'Tỉ lệ Lực/Công suất', labelEn: 'Thrust / Power', value: `${thrustToPowerMnKw.toFixed(1)} mN/kW` },
    stabilityAlert: lowFieldAlert,
    summaryVi: lowFieldAlert
      ? `Từ trường hướng kính B = ${bMt} mT quá yếu! Electron không bị bẫy Hall dẫn đến sụt giảm ion hóa khí ${isXenon ? 'Xenon' : 'Krypton'}.`
      : `${isHall ? 'Động cơ Hall (HET)' : 'Động cơ Ion Lưới'} dùng khí ${isXenon ? 'Xenon' : 'Krypton'} ở ${vDis} V: lực đẩy ${thrustMn.toFixed(1)} mN, vận tốc xả ${(vExhaustMs / 1000).toFixed(1)} km/s (I_sp = ${Math.round(ispSec)} s).`,
    summaryEn: lowFieldAlert
      ? `Radial magnetic field (${bMt} mT) too weak to confine Hall electrons, degrading propellant ionization!`
      : `${isHall ? 'Hall-Effect Thruster' : 'Gridded Ion Engine'} (${isXenon ? 'Xe' : 'Kr'} @ ${vDis} V): ${thrustMn.toFixed(1)} mN thrust at ${(vExhaustMs / 1000).toFixed(1)} km/s exhaust (I_sp = ${Math.round(ispSec)} s).`,
  };
}

/**
 * Computes D-T Magnetic Mirror Fusion Propulsion and MHD Lorentz Accelerator physics.
 */
export function computeFusionMhdSim(params: FusionMhdParams): AeroPlasmaResult {
  const isFusion = params.concept === 'fusion_mirror';
  const bT = Math.max(1.5, Math.min(14, params.magneticFieldT));
  const expRatio = Math.max(4, Math.min(25, params.nozzleExpansionRatio));
  const g0 = 9.80665;

  if (isFusion) {
    const tKev = Math.max(8, Math.min(45, params.plasmaTempKevOrCond));
    const ne20 = Math.max(0.4, Math.min(6.0, params.densityOrCurrent)); // 10^20 m^-3

    const mu0 = 4 * Math.PI * 1e-7;
    const ne = ne20 * 1e20;
    const tJoules = tKev * 1000 * 1.602176634e-19;
    // Plasma pressure p = 2 * n * kT (ions + electrons)
    const pPlasmaPa = 2 * ne * tJoules;
    const pMagPa = (bT * bT) / (2 * mu0);
    const beta = pPlasmaPa / Math.max(1, pMagPa);

    // D-T fusion reactivity peak near 20-30 keV (scaled parametric curve)
    const reactivityNorm = Math.exp(-Math.pow((tKev - 24) / 16, 2)) * (tKev / 22);
    const pFusionMw = Math.max(2, 18.5 * ne20 * ne20 * reactivityNorm * (1 + expRatio * 0.02));
    const qFactor = Math.min(18, Math.max(0.4, 2.8 * (bT / 8) * reactivityNorm * (1 / Math.max(0.5, beta))));

    // Exhaust velocity from thermal plasma expansion in magnetic nozzle
    const vExhaustMs = Math.sqrt((2 * tJoules) / (2.5 * 1.6726e-27)) * (0.42 + 0.14 * Math.log(expRatio));
    const mDotKgS = (pFusionMw * 1e6 * 0.65) / (0.5 * vExhaustMs * vExhaustMs);
    const thrustKn = (mDotKgS * vExhaustMs) / 1000;
    const ispSec = vExhaustMs / g0;
    const effPct = Math.min(72, Math.max(18, 42 + Math.log(expRatio) * 6 - (beta > 0.7 ? 15 : 0)));

    const disruptionRisk = beta >= 0.85;

    const nozzleProfile: AeroPlasmaPoint[] = [];
    for (let z = 0; z <= 100; z += 10) {
      const u = z / 100;
      const bLocal = bT * (1 - 0.82 * Math.pow(u, 1.35));
      const vLocalKmS = (vExhaustMs / 1000) * (0.25 + 0.75 * Math.pow(u, 0.7));
      nozzleProfile.push({
        x: z,
        primary: Number(vLocalKmS.toFixed(1)),
        secondary: Number(bLocal.toFixed(2)),
      });
    }

    const fieldSweep: AeroPlasmaPoint[] = [];
    for (let bS = 2; bS <= 14; bS += 1) {
      const betaS = pPlasmaPa / ((bS * bS) / (2 * mu0));
      const qS = Math.min(18, Math.max(0.3, 2.8 * (bS / 8) * reactivityNorm * (1 / Math.max(0.5, betaS))));
      fieldSweep.push({
        x: bS,
        primary: Number(qS.toFixed(2)),
        secondary: Number(Math.min(2.5, betaS).toFixed(2)),
      });
    }

    return {
      engineId: 'fusion_mhd',
      primaryCurve: nozzleProfile,
      secondaryCurve: fieldSweep,
      thrustValue: Number(thrustKn.toFixed(1)),
      thrustUnit: 'kN',
      specificImpulseSec: Math.round(ispSec),
      exhaustVelocityKmS: Number((vExhaustMs / 1000).toFixed(1)),
      efficiencyPct: Number(effPct.toFixed(1)),
      metricA: { labelVi: 'Hệ số Plasma β', labelEn: 'Plasma Beta β', value: beta.toFixed(2) },
      metricB: { labelVi: 'Công suất Nhiệt hạch', labelEn: 'Fusion Power', value: `${pFusionMw.toFixed(1)} MW` },
      metricC: { labelVi: 'Hệ số khuếch đại Q', labelEn: 'Fusion Gain Q', value: `${qFactor.toFixed(1)}×` },
      metricD: { labelVi: 'Xung lượng riêng I_sp', labelEn: 'Specific Impulse', value: `${Math.round(ispSec).toLocaleString()} s` },
      stabilityAlert: disruptionRisk,
      summaryVi: disruptionRisk
        ? `Cảnh báo mất giam giữ từ trường (Plasma β = ${beta.toFixed(2)} ≥ 0.85)! Áp suất plasma vượt áp suất từ trường B = ${bT} T — hãy tăng từ trường B hoặc giảm mật độ n.`
        : `Lò gương từ D-T (${tKev} keV, B = ${bT} T, β = ${beta.toFixed(2)}): tạo ${pFusionMw.toFixed(1)} MW nhiệt hạch, lực đẩy vòi từ ${thrustKn.toFixed(1)} kN (I_sp = ${Math.round(ispSec)} s).`,
      summaryEn: disruptionRisk
        ? `Magnetic confinement limit exceeded (Plasma β = ${beta.toFixed(2)} ≥ 0.85)! Increase B-field or reduce ion density n.`
        : `D-T Magnetic Mirror (${tKev} keV, B = ${bT} T, β = ${beta.toFixed(2)}): ${pFusionMw.toFixed(1)} MW fusion power, ${thrustKn.toFixed(1)} kN nozzle thrust (I_sp = ${Math.round(ispSec)} s).`,
    };
  }

  // MAGNETOHYDRODYNAMIC (MHD) LORENTZ CHANNEL ACCELERATOR
  const sigma = Math.max(20, Math.min(350, params.plasmaTempKevOrCond * 6.5));
  const currentDensityAcmsq = Math.max(2, Math.min(35, params.densityOrCurrent * 6.0));
  const jAmpsM2 = currentDensityAcmsq * 1e4;
  const channelAreaM2 = 0.14;
  const channelLenM = 1.6;
  const volumeM3 = channelAreaM2 * channelLenM;

  // Lorentz body force density F_v = J × B (N/m^3)
  const lorentzForceN = jAmpsM2 * bT * volumeM3;
  const rhoPlasma = 0.045;
  const uInlet = 1200;
  const mDot = rhoPlasma * uInlet * channelAreaM2;
  const uExit = Math.sqrt(uInlet * uInlet + (2 * lorentzForceN) / Math.max(0.1, mDot)) * (1 + 0.015 * expRatio);
  const thrustKn = (mDot * (uExit - uInlet)) / 1000 + lorentzForceN / 1000;
  const ispSec = uExit / g0;

  // Joule ohmic heating loss J^2 / sigma vs Lorentz power J*B*u
  const pLorentzW = lorentzForceN * ((uInlet + uExit) * 0.5);
  const pJouleW = ((jAmpsM2 * jAmpsM2) / sigma) * volumeM3;
  const effPct = Math.min(76, Math.max(15, (pLorentzW / Math.max(1, pLorentzW + pJouleW)) * 100));
  const hartmann = bT * 0.35 * Math.sqrt(sigma / 1e-4);
  const jouleAlert = pJouleW > pLorentzW * 1.1;

  const channelProfile: AeroPlasmaPoint[] = [];
  for (let z = 0; z <= 100; z += 10) {
    const u = z / 100;
    const uLocalKmS = (uInlet + (uExit - uInlet) * Math.pow(u, 0.85)) / 1000;
    const bLocal = bT * (1 - 0.15 * Math.pow(u - 0.5, 2));
    channelProfile.push({
      x: z,
      primary: Number(uLocalKmS.toFixed(2)),
      secondary: Number(bLocal.toFixed(2)),
    });
  }

  const bSweep: AeroPlasmaPoint[] = [];
  for (let bS = 2; bS <= 14; bS += 1) {
    const fS = (jAmpsM2 * bS * volumeM3) / 1000;
    const effS = (fS * 1000 * uInlet * 1.8) / Math.max(1, fS * 1000 * uInlet * 1.8 + pJouleW);
    bSweep.push({
      x: bS,
      primary: Number(fS.toFixed(1)),
      secondary: Number((effS * 100).toFixed(1)),
    });
  }

  return {
    engineId: 'fusion_mhd',
    primaryCurve: channelProfile,
    secondaryCurve: bSweep,
    thrustValue: Number(thrustKn.toFixed(1)),
    thrustUnit: 'kN',
    specificImpulseSec: Math.round(ispSec),
    exhaustVelocityKmS: Number((uExit / 1000).toFixed(2)),
    efficiencyPct: Number(effPct.toFixed(1)),
    metricA: { labelVi: 'Lực Lorentz J×B', labelEn: 'Lorentz Force', value: `${(lorentzForceN / 1000).toFixed(1)} kN` },
    metricB: { labelVi: 'Độ dẫn Plasma σ', labelEn: 'Conductivity σ', value: `${Math.round(sigma)} S/m` },
    metricC: { labelVi: 'Tổn hao Joule', labelEn: 'Joule Loss', value: `${(pJouleW / 1e6).toFixed(2)} MW` },
    metricD: { labelVi: 'Chỉ số Hartmann', labelEn: 'Hartmann Ha', value: `${Math.round(hartmann)}` },
    stabilityAlert: jouleAlert,
    summaryVi: jouleAlert
      ? `Tổn hao nhiệt Joule (${(pJouleW / 1e6).toFixed(1)} MW) vượt công đẩy Lorentz! Hãy tăng từ trường B hoặc độ dẫn plasma σ.`
      : `Kênh gia tốc MHD (B = ${bT} T, σ = ${Math.round(sigma)} S/m) tăng tốc dòng dẫn điện lên ${(uExit / 1000).toFixed(1)} km/s nhờ lực Lorentz J×B.`,
    summaryEn: jouleAlert
      ? `Ohmic Joule heating (${(pJouleW / 1e6).toFixed(1)} MW) exceeds Lorentz acceleration power! Increase B-field or plasma conductivity σ.`
      : `MHD Lorentz accelerator (B = ${bT} T, σ = ${Math.round(sigma)} S/m) accelerates plasma to ${(uExit / 1000).toFixed(1)} km/s via J×B body force.`,
  };
}
