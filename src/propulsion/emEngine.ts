import type {
  EmCurvePoint,
  EmEngineResult,
  LinearSrmParams,
  ServoMicrostepParams,
  SyncExcitedParams,
} from './types';

export const DEFAULT_SYNC_EXCITED_PARAMS: SyncExcitedParams = {
  fieldCurrentA: 4.2,
  frequencyHz: 50,
  loadTorqueNm: 68,
  statorVoltageV: 230,
  poles: 4,
};

export const DEFAULT_SERVO_MICROSTEP_PARAMS: ServoMicrostepParams = {
  microstepDivisor: 16,
  kp: 7.5,
  ki: 4.5,
  kd: 0.42,
  targetAngleDeg: 180,
  loadInertiaGcm2: 14,
  loadTorqueNm: 0.8,
};

export const DEFAULT_LINEAR_SRM_PARAMS: LinearSrmParams = {
  topology: 'rotary_srm',
  phaseCurrentA: 14,
  turnOnAngleDeg: -4,
  dwellAngleDeg: 28,
  speedRpmOrDmPerSec: 1200,
};

/**
 * Computes steady-state phasor physics, V-curve, and power-angle stability
 * for an Adjustable Field-Excited Synchronous Motor (Wound-Rotor).
 */
export function computeSyncExcitedSim(params: SyncExcitedParams): EmEngineResult {
  const ifA = Math.max(0.8, Math.min(8.5, params.fieldCurrentA));
  const freq = Math.max(20, Math.min(100, params.frequencyHz));
  const vs = Math.max(150, Math.min(300, params.statorVoltageV));
  const poles = params.poles === 6 ? 6 : 4;
  const loadTorque = Math.max(5, Math.min(200, params.loadTorqueNm));

  const syncRpm = (120 * freq) / poles;
  const omegaMech = (syncRpm * 2 * Math.PI) / 60;
  const pMechW = loadTorque * omegaMech;

  // Synchronous reactance Xs scales linearly with frequency (base 4.6 ohm at 50 Hz)
  const xs = 4.6 * (freq / 50);
  const ra = 0.24;

  // Back-EMF Ef proportional to speed * field excitation current (saturated mildly at high If)
  const efMag = (vs / 50) * freq * (0.28 * ifA - 0.008 * ifA * ifA);
  const pMaxW = (3 * vs * efMag) / Math.max(0.5, xs);

  const sinDeltaRaw = pMechW / Math.max(1, pMaxW);
  const pullOutAlert = sinDeltaRaw >= 0.94;
  const sinDelta = Math.min(0.98, Math.max(0, sinDeltaRaw));
  const deltaRad = Math.asin(sinDelta);
  const deltaDeg = (deltaRad * 180) / Math.PI;

  // Complex armature phasor calculation: Ia = (Vs∠0 - Ef∠-δ) / (Ra + j*Xs)
  const calcIaPhasor = (efVal: number, dRad: number) => {
    const dvRe = vs - efVal * Math.cos(-dRad);
    const dvIm = -efVal * Math.sin(-dRad);
    const z2 = ra * ra + xs * xs;
    const iaRe = (dvRe * ra + dvIm * xs) / z2;
    const iaIm = (dvIm * ra - dvRe * xs) / z2;
    const iaMag = Math.hypot(iaRe, iaIm);
    const pfAngle = Math.atan2(iaIm, iaRe); // < 0 lagging, > 0 leading
    const pf = Math.cos(pfAngle);
    return { iaMag, pf, pfAngle, isLeading: pfAngle > 0.02, isLagging: pfAngle < -0.02 };
  };

  const op = calcIaPhasor(efMag, deltaRad);

  // Losses: stator copper 3*Ia^2*Ra + rotor field copper + core iron/windage
  const pCopperStator = 3 * op.iaMag * op.iaMag * ra;
  const pFieldLoss = ifA * ifA * 6.5;
  const pCoreMech = 180 + 220 * (freq / 50);
  const pInW = pMechW + pCopperStator + pFieldLoss + pCoreMech;
  const effPct = pInW > 0 ? Math.min(97.5, Math.max(45, (pMechW / pInW) * 100)) : 80;

  // V-Curve sweep over If in [1.0 .. 8.0] A at constant mechanical load
  const vCurve: EmCurvePoint[] = [];
  for (let iSweep = 1.0; iSweep <= 8.0; iSweep += 0.25) {
    const efS = (vs / 50) * freq * (0.28 * iSweep - 0.008 * iSweep * iSweep);
    const pMaxS = (3 * vs * efS) / Math.max(0.5, xs);
    const dS = Math.asin(Math.min(0.98, pMechW / Math.max(1, pMaxS)));
    const ph = calcIaPhasor(efS, dS);
    vCurve.push({
      x: Number(iSweep.toFixed(2)),
      primary: Number(ph.iaMag.toFixed(2)),
      secondary: Number(ph.pf.toFixed(3)),
    });
  }

  // Power-Angle Curve P(delta) for delta in [0 .. 180] deg
  const powerAngleCurve: EmCurvePoint[] = [];
  for (let deg = 0; deg <= 180; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const pKw = (pMaxW * Math.sin(rad)) / 1000;
    powerAngleCurve.push({
      x: deg,
      primary: Number(pKw.toFixed(2)),
      secondary: Number((pMechW / 1000).toFixed(2)),
    });
  }

  const pfModeVi = op.isLeading
    ? 'Sớm pha (Quá kích từ)'
    : op.isLagging
      ? 'Trễ pha (Thiếu kích từ)'
      : 'Đồng pha cosφ≈1';
  const pfModeEn = op.isLeading
    ? 'Leading PF (Over-excited)'
    : op.isLagging
      ? 'Lagging PF (Under-excited)'
      : 'Unity PF (Optimal)';

  const summaryVi = pullOutAlert
    ? `Cảnh báo mất đồng bộ (δ = ${deltaDeg.toFixed(1)}°): mô-men tải ${loadTorque} N·m tiến sát giới hạn cực đại. Hãy tăng dòng kích từ I_f!`
    : `Tốc độ đồng bộ ${syncRpm.toFixed(0)} RPM · Góc tải δ = ${deltaDeg.toFixed(1)}° · Hệ số công suất ${op.pf.toFixed(2)} (${pfModeVi}).`;
  const summaryEn = pullOutAlert
    ? `Pull-out risk (δ = ${deltaDeg.toFixed(1)}°): load torque ${loadTorque} N·m approaches peak synchronous limit. Increase field excitation I_f!`
    : `Synchronous speed ${syncRpm.toFixed(0)} RPM · Torque angle δ = ${deltaDeg.toFixed(1)}° · Power factor ${op.pf.toFixed(2)} (${pfModeEn}).`;

  return {
    engineId: 'sync_excited',
    primaryCurve: vCurve,
    secondaryCurve: powerAngleCurve,
    efficiencyPct: Number(effPct.toFixed(1)),
    mechanicalPowerKw: Number((pMechW / 1000).toFixed(2)),
    torqueOrForceValue: Number(loadTorque.toFixed(1)),
    torqueOrForceUnit: 'N·m',
    metricA: {
      labelVi: 'Tốc độ đồng bộ',
      labelEn: 'Sync Speed',
      value: `${syncRpm.toFixed(0)} RPM`,
    },
    metricB: {
      labelVi: 'Hệ số cos φ',
      labelEn: 'Power Factor',
      value: `${op.pf.toFixed(2)} ${op.isLeading ? 'Lead' : op.isLagging ? 'Lag' : 'Unity'}`,
    },
    metricC: {
      labelVi: 'Góc tải δ',
      labelEn: 'Torque Angle δ',
      value: `${deltaDeg.toFixed(1)}°`,
    },
    metricD: {
      labelVi: 'Dòng Stator I_a',
      labelEn: 'Armature I_a',
      value: `${op.iaMag.toFixed(1)} A`,
    },
    stabilityAlert: pullOutAlert,
    torqueRipplePct: 3.5,
    summaryVi,
    summaryEn,
  };
}

/**
 * Computes closed-loop PID/FOC dynamic step response (2nd-order ODE) and
 * microstepping quadrature current vector precision for a Servo / Stepper actuator.
 */
export function computeServoMicrostepSim(params: ServoMicrostepParams): EmEngineResult {
  const microDiv = params.microstepDivisor;
  const kp = Math.max(0.5, Math.min(25, params.kp));
  const ki = Math.max(0, Math.min(25, params.ki));
  const kd = Math.max(0.01, Math.min(2.5, params.kd));
  const targetDeg = Math.max(15, Math.min(360, params.targetAngleDeg));
  const inertiaKgM2 = Math.max(0.0003, Math.min(0.006, params.loadInertiaGcm2 * 1e-4));
  const loadTorque = Math.max(0, Math.min(4.0, params.loadTorqueNm));

  const targetRad = (targetDeg * Math.PI) / 180;
  const kt = 0.65; // N·m / A torque constant
  const iPeakMax = 14.0; // Driver current clamp (A)
  const damping = 0.018;

  // Simulate 0.45s step response with dt = 0.002s (225 steps)
  const dt = 0.002;
  const totalSteps = 225;
  let theta = 0;
  let omega = 0;
  let integralErr = 0;
  let maxTheta = 0;
  let energyInputJ = 0;
  let energyMechJ = 0;

  const stepResponse: EmCurvePoint[] = [];
  let settledTimeMs = 450;

  for (let s = 0; s <= totalSteps; s++) {
    const tMs = s * dt * 1000;
    const err = targetRad - theta;
    integralErr = Math.max(-2.0, Math.min(2.0, integralErr + err * dt));
    const dErr = -omega;

    const iqCmd = kp * err + ki * integralErr + kd * dErr;
    const iq = Math.max(-iPeakMax, Math.min(iPeakMax, iqCmd));
    const emTorque = kt * iq;

    const alpha = (emTorque - loadTorque * Math.tanh(omega * 20 + 0.05) - damping * omega) / inertiaKgM2;
    omega += alpha * dt;
    theta += omega * dt;

    if (theta > maxTheta) maxTheta = theta;

    energyMechJ += Math.abs(emTorque * omega) * dt;
    energyInputJ += (Math.abs(emTorque * omega) + iq * iq * 0.45 + 1.5) * dt;

    const thetaDeg = (theta * 180) / Math.PI;
    if (Math.abs(thetaDeg - targetDeg) > targetDeg * 0.02) {
      settledTimeMs = tMs;
    }

    if (s % 2 === 0) {
      stepResponse.push({
        x: Number(tMs.toFixed(0)),
        primary: Number(thetaDeg.toFixed(2)),
        secondary: targetDeg,
        tertiary: Number(iq.toFixed(2)),
      });
    }
  }

  const finalDeg = (theta * 180) / Math.PI;
  const steadyErrorDeg = Math.abs(targetDeg - finalDeg);
  const overshootPct = Math.max(0, ((maxTheta - targetRad) / Math.max(0.01, targetRad)) * 100);

  // Microstepping resolution & quantized sine/cosine phase currents over 1 electrical cycle (0..360 deg)
  const stepResolutionDeg = 1.8 / microDiv;
  // Mid-band torque ripple decreases sharply with microstepping divisor
  const ripplePct = Number(Math.max(0.8, 38 / Math.pow(microDiv, 0.72)).toFixed(1));
  const microstepWave: EmCurvePoint[] = [];
  const stepQuantum = 90 / microDiv; // electrical deg per microstep

  for (let deg = 0; deg <= 360; deg += 4) {
    const quantizedDeg = Math.floor(deg / stepQuantum) * stepQuantum;
    const radQ = (quantizedDeg * Math.PI) / 180;
    const radIdeal = (deg * Math.PI) / 180;
    microstepWave.push({
      x: deg,
      primary: Number(Math.cos(radQ).toFixed(3)),
      secondary: Number(Math.sin(radQ).toFixed(3)),
      tertiary: Number(Math.cos(radIdeal).toFixed(3)),
    });
  }

  const effPct = energyInputJ > 0 ? Math.min(94, Math.max(52, (energyMechJ / energyInputJ) * 100)) : 82;
  const peakPowerKw = Number(((kt * iPeakMax * Math.max(1, Math.abs(omega))) / 1000).toFixed(2));
  const stabilityAlert = overshootPct > 28 || steadyErrorDeg > 4.0;

  const summaryVi = stabilityAlert
    ? `Dao động quá lố ${overshootPct.toFixed(1)}% hoặc sai số tĩnh ${steadyErrorDeg.toFixed(2)}°: hãy tăng hệ số vi phân K_d hoặc K_i để ổn định vòng kín FOC.`
    : `Vi bước 1/${microDiv} (${stepResolutionDeg.toFixed(3)}°/step) · Quá lố ${overshootPct.toFixed(1)}% · Thời gian xác lập ${Math.round(settledTimeMs)} ms.`;
  const summaryEn = stabilityAlert
    ? `High overshoot (${overshootPct.toFixed(1)}%) or steady error (${steadyErrorDeg.toFixed(2)}°): tune K_d damping or K_i integrator to stabilize the FOC loop.`
    : `1/${microDiv} microstepping (${stepResolutionDeg.toFixed(3)}°/step) · Overshoot ${overshootPct.toFixed(1)}% · Settling time ${Math.round(settledTimeMs)} ms.`;

  return {
    engineId: 'servo_microstep',
    primaryCurve: stepResponse,
    secondaryCurve: microstepWave,
    efficiencyPct: Number(effPct.toFixed(1)),
    mechanicalPowerKw: peakPowerKw,
    torqueOrForceValue: Number((kt * iPeakMax).toFixed(1)),
    torqueOrForceUnit: 'N·m',
    metricA: {
      labelVi: 'Độ phân giải bước',
      labelEn: 'Step Resolution',
      value: `${stepResolutionDeg.toFixed(3)}°`,
    },
    metricB: {
      labelVi: 'Độ vọt lố (Overshoot)',
      labelEn: 'Overshoot',
      value: `${overshootPct.toFixed(1)}%`,
    },
    metricC: {
      labelVi: 'Thời gian xác lập',
      labelEn: 'Settling Time',
      value: `${Math.round(settledTimeMs)} ms`,
    },
    metricD: {
      labelVi: 'Sai số tĩnh',
      labelEn: 'Steady Error',
      value: `${steadyErrorDeg.toFixed(2)}°`,
    },
    stabilityAlert,
    torqueRipplePct: ripplePct,
    summaryVi,
    summaryEn,
  };
}

/**
 * Computes nonlinear magnetic saturation, phase inductance L(θ), and pulsed
 * co-energy torque / linear thrust for a 6/4 Switched Reluctance or Linear SRM actuator.
 */
export function computeLinearSrmSim(params: LinearSrmParams): EmEngineResult {
  const isLinear = params.topology === 'linear_srm';
  const iPhase = Math.max(2, Math.min(26, params.phaseCurrentA));
  const thetaOn = Math.max(-18, Math.min(18, params.turnOnAngleDeg));
  const dwell = Math.max(12, Math.min(45, params.dwellAngleDeg));
  const speedVal = Math.max(200, Math.min(4000, params.speedRpmOrDmPerSec));

  // Unaligned & aligned inductances (mH)
  const luMh = 11.0;
  const laMh = 68.0;
  const iSat = 12.0; // Core magnetic saturation knee (A)

  // Cycle over 90 deg mechanical (one 4-pole pitch for 6/4 SRM or one pole pitch in linear rail)
  // Aligned position at 45 deg; 0..45 has rising dL/dθ (+torque), 45..90 has falling dL/dθ (-braking torque)
  const torqueCurve: EmCurvePoint[] = [];
  const inductanceCurve: EmCurvePoint[] = [];

  const phaseOffsets = [0, 30, 60]; // 3 phases separated by 30 deg
  let sumTorque = 0;
  let minTorque = Infinity;
  let maxTorque = -Infinity;
  let negativeBrakingSamples = 0;
  const samples = 90;

  for (let deg = 0; deg <= 90; deg++) {
    let totalTorque = 0;
    let phaseALmH = luMh;
    let phaseAI = 0;

    for (let ph = 0; ph < 3; ph++) {
      // Relative angle within 0..90 cycle for phase ph
      const rel = ((deg - phaseOffsets[ph]) % 90 + 90) % 90;
      // Inductance profile: rises smoothly from 15..45 deg, falls from 45..75 deg
      let lNorm = 0;
      let dLdThetaNorm = 0;
      if (rel >= 12 && rel < 45) {
        const u = (rel - 12) / 33;
        lNorm = 0.5 * (1 - Math.cos(Math.PI * u));
        dLdThetaNorm = (0.5 * Math.PI * Math.sin(Math.PI * u)) / ((33 * Math.PI) / 180);
      } else if (rel >= 45 && rel <= 78) {
        const u = (rel - 45) / 33;
        lNorm = 0.5 * (1 + Math.cos(Math.PI * u));
        dLdThetaNorm = (-0.5 * Math.PI * Math.sin(Math.PI * u)) / ((33 * Math.PI) / 180);
      }

      const lH = (luMh + (laMh - luMh) * lNorm) * 1e-3;
      // Active firing window [12 + thetaOn .. 12 + thetaOn + dwell]
      const onStart = 12 + thetaOn;
      const onEnd = onStart + dwell;
      const active = rel >= onStart && rel <= onEnd;
      // Smooth current rise/fall envelope
      let iInst = 0;
      if (active) {
        const edgeIn = Math.min(1, (rel - onStart) / 4);
        const edgeOut = Math.min(1, (onEnd - rel) / 4);
        iInst = iPhase * Math.min(edgeIn, edgeOut);
      }

      // Nonlinear magnetic saturation factor via co-energy derivative
      const satCoeff = (iSat / Math.max(0.1, iInst)) * Math.tanh(iInst / iSat);
      const tPh = 0.5 * (laMh - luMh) * 1e-3 * dLdThetaNorm * iInst * iInst * satCoeff;
      totalTorque += tPh;

      if (ph === 0) {
        phaseALmH = lH * 1000;
        phaseAI = iInst;
      }
    }

    // Scale to thrust (N) if linear topology (pole pitch = 0.045 m -> F = T / r_eff)
    const outVal = isLinear ? totalTorque * 22.0 : totalTorque;
    sumTorque += outVal;
    if (outVal < minTorque) minTorque = outVal;
    if (outVal > maxTorque) maxTorque = outVal;
    if (outVal < -0.2) negativeBrakingSamples++;

    torqueCurve.push({
      x: deg,
      primary: Number(outVal.toFixed(2)),
      secondary: Number(phaseAI.toFixed(2)),
    });
    inductanceCurve.push({
      x: deg,
      primary: Number(phaseALmH.toFixed(1)),
      secondary: Number(phaseAI.toFixed(2)),
    });
  }

  const avgOut = sumTorque / (samples + 1);
  const ripplePct =
    avgOut > 0.2 ? Number((((maxTorque - minTorque) / avgOut) * 100).toFixed(1)) : 120;

  const linearVelocityMs = (speedVal / 1200) * 4.5;
  const omegaMech = (speedVal * 2 * Math.PI) / 60;
  const pMechW = isLinear ? Math.max(0, avgOut * linearVelocityMs) : Math.max(0, avgOut * omegaMech);
  const pCopper = 3 * Math.pow(iPhase * (dwell / 90), 2) * 0.42 + 95;
  const effPct = pMechW + pCopper > 0 ? Math.min(93, Math.max(40, (pMechW / (pMechW + pCopper)) * 100)) : 70;
  const stabilityAlert = negativeBrakingSamples > 5 || thetaOn + dwell > 38;

  const summaryVi = stabilityAlert
    ? `Phát sinh mô-men hãm ngược! Góc tắt vượt vùng đồng trục (45°): hãy giảm góc dẫn dwell hoặc chỉnh góc mở sớm hơn.`
    : isLinear
      ? `Lực đẩy tuyến tính trung bình ${avgOut.toFixed(1)} N tại tốc độ ${linearVelocityMs.toFixed(1)} m/s · Độ gợn xung ${ripplePct}%.`
      : `SRM 6/4 không nam châm đạt ${avgOut.toFixed(1)} N·m · Độ gợn từ trở phi tuyến ${ripplePct}% (có thể tối ưu bằng góc mở sớm ${thetaOn}°).`;

  const summaryEn = stabilityAlert
    ? `Negative braking torque detected! Dwell extends past aligned inductance peak (45°): reduce dwell or advance turn-on angle.`
    : isLinear
      ? `Linear SRM delivers ${avgOut.toFixed(1)} N average thrust at ${linearVelocityMs.toFixed(1)} m/s · Thrust ripple ${ripplePct}%.`
      : `Magnet-free 6/4 SRM yields ${avgOut.toFixed(1)} N·m average torque · Nonlinear reluctance ripple ${ripplePct}%.`;

  return {
    engineId: 'linear_srm',
    primaryCurve: torqueCurve,
    secondaryCurve: inductanceCurve,
    efficiencyPct: Number(effPct.toFixed(1)),
    mechanicalPowerKw: Number((pMechW / 1000).toFixed(2)),
    torqueOrForceValue: Number(avgOut.toFixed(1)),
    torqueOrForceUnit: isLinear ? 'N' : 'N·m',
    metricA: {
      labelVi: isLinear ? 'Vận tốc trượt' : 'Tốc độ Rotor',
      labelEn: isLinear ? 'Linear Speed' : 'Rotor Speed',
      value: isLinear ? `${linearVelocityMs.toFixed(1)} m/s` : `${speedVal} RPM`,
    },
    metricB: {
      labelVi: 'Độ gợn xung',
      labelEn: 'Torque Ripple',
      value: `${ripplePct}%`,
    },
    metricC: {
      labelVi: 'Cực đại xung',
      labelEn: isLinear ? 'Peak Thrust' : 'Peak Torque',
      value: `${maxTorque.toFixed(1)} ${isLinear ? 'N' : 'N·m'}`,
    },
    metricD: {
      labelVi: 'Tỉ số L_a / L_u',
      labelEn: 'Salience L_a/L_u',
      value: `${(laMh / luMh).toFixed(1)}×`,
    },
    stabilityAlert,
    torqueRipplePct: ripplePct,
    summaryVi,
    summaryEn,
  };
}
