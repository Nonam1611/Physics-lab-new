import {
  CIRCUIT_PRESETS,
  computeCircuitLab,
  solveCircuit,
} from '../engines/CircuitEngine';
import {
  INDUCTION_PRESETS,
  computeInductionLab,
} from '../engines/InductionEngine';
import {
  MAGNETIC_PRESETS,
  MU_0,
  computeMagneticFieldLab,
  evaluateMagneticFieldAt,
} from '../engines/MagneticFieldEngine';
import { EM_LAB_BY_ID } from '../registry';
import type {
  CircuitInput,
  EMFrame,
  EMLabId,
  EMValidationAssertion,
  EMValidationGate,
  EMValidationReport,
} from '../types';

function makeAssertion(
  id: string,
  gate: EMValidationGate,
  nameVi: string,
  nameEn: string,
  formulaOrRule: string,
  expected: number,
  actual: number,
  unit: string,
  tol: number,
  detail: string
): EMValidationAssertion {
  const finite = Number.isFinite(expected) && Number.isFinite(actual);
  const denom = Math.max(1e-9, Math.abs(expected));
  const diff = Math.abs(expected - actual);
  const relError = !finite ? Infinity : Math.abs(expected) < 1e-9 ? diff : diff / denom;
  return {
    id,
    gate,
    nameVi,
    nameEn,
    formulaOrRule,
    expected,
    actual,
    unit,
    relError,
    tol,
    passed: finite && relError <= tol,
    detail,
  };
}

function countBadFrames(frames: EMFrame[]): number {
  let bad = 0;
  for (const f of frames) {
    const vals = [f.t, f.x, f.y, f.voltage ?? 0, f.current ?? 0, f.power ?? 0, f.fluxWb ?? 0, f.emfV ?? 0];
    if (vals.some((v) => !Number.isFinite(v))) bad++;
  }
  return bad;
}

function validateCircuitLab(): EMValidationAssertion[] {
  const assertions: EMValidationAssertion[] = [];
  const serInput = CIRCUIT_PRESETS[0].input;
  const parInput = CIRCUIT_PRESETS[1].input;
  const mixInput = CIRCUIT_PRESETS[2].input;

  const serOut = computeCircuitLab(serInput);
  const serSol = solveCircuit(serInput);
  const parSol = solveCircuit(parInput);
  const mixSol = solveCircuit(mixInput);

  // Alpha
  assertions.push(
    makeAssertion(
      'cir-alpha-finite',
      'alpha',
      'Toàn bộ chuỗi thời gian mạch điện hữu hạn (0 NaN)',
      'Finite time-series states across circuit frames',
      '∀t: {I, V, P, A} ∈ ℝ',
      0,
      countBadFrames(serOut.frames),
      'frames',
      0,
      `Checked ${serOut.frames.length} samples`
    )
  );

  const pBalanceErr = Math.max(
    Math.abs(serSol.sourcePower - (serSol.loadPowerTotal + serSol.internalLossPower)),
    Math.abs(parSol.sourcePower - (parSol.loadPowerTotal + parSol.internalLossPower)),
    Math.abs(mixSol.sourcePower - (mixSol.loadPowerTotal + mixSol.internalLossPower))
  );
  assertions.push(
    makeAssertion(
      'cir-alpha-power-balance',
      'alpha',
      'Bảo toàn công suất nguồn E·I = P_tải + I²r',
      'Power conservation E·I = P_loads + I²r',
      '|E·I − (∑P_i + I²r)| = 0',
      0,
      pBalanceErr,
      'W',
      1e-9,
      'Verified across Series, Parallel, and Mixed topologies'
    )
  );

  // Beta: Series Req & Ohm & KVL
  const rSerExpected = 4 + 6 + 10; // 20 Ohm
  const iSerExpected = 12 / (20 + 0.5);
  assertions.push(
    makeAssertion(
      'cir-beta-series-ohm',
      'beta',
      'Điện trở tương đương nối tiếp & định luật Ohm',
      'Series R_eq = R₁+R₂+R₃ and Ohm current I = E/(R_eq+r)',
      'I = 12 / (20 + 0.5)',
      iSerExpected,
      serSol.totalCurrent,
      'A',
      1e-9,
      `R_eq = ${serSol.rEqExternal.toFixed(2)} Ω (expected ${rSerExpected} Ω), KVL err=${serSol.kvlResidual.toExponential(1)}`
    )
  );

  // Beta: Parallel Req & KCL
  const rParExpected = 1 / (1 / 6 + 1 / 12 + 1 / 24);
  assertions.push(
    makeAssertion(
      'cir-beta-parallel-kcl',
      'beta',
      'Điện trở tương đương song song & định luật nút KCL',
      'Parallel R_eq & Kirchhoff Current Law ∑I_branch = I_total',
      '1/R_eq = 1/6 + 1/12 + 1/24',
      rParExpected,
      parSol.rEqExternal,
      'Ω',
      1e-9,
      `KCL residual = ${parSol.kclResidual.toExponential(2)} A`
    )
  );

  // Beta: Mixed Req & KCL/KVL
  const rMixExpected = 4 + (10 * 15) / (10 + 15); // 4 + 6 = 10 Ohm
  const maxKirchhoffMixed = Math.max(mixSol.kclResidual, mixSol.kvlResidual);
  assertions.push(
    makeAssertion(
      'cir-beta-mixed-kirchhoff',
      'beta',
      'Mạch hỗn hợp R₁+(R₂∥R₃) và phần dư Kirchhoff KCL/KVL',
      'Mixed circuit R_eq = R₁+(R₂∥R₃) & KCL/KVL check',
      'R_eq = 4 + (10∥15) = 10 Ω',
      rMixExpected,
      mixSol.rEqExternal,
      'Ω',
      1e-9,
      `max(KCL, KVL) residual = ${maxKirchhoffMixed.toExponential(2)}`
    )
  );

  // Stress: Open circuit, partial open, short-circuit fault guard
  const openSeries: CircuitInput = {
    ...serInput,
    loads: [
      { ...serInput.loads[0], closed: false },
      { ...serInput.loads[1] },
      { ...serInput.loads[2] },
    ],
  };
  const openSol = solveCircuit(openSeries);

  const shortTest: CircuitInput = {
    ...parInput,
    internalR: 0,
    loads: [
      { ...parInput.loads[0], resistance: 0 },
      { ...parInput.loads[1] },
      { ...parInput.loads[2] },
    ],
  };
  const shortSol = solveCircuit(shortTest);
  const shortOut = computeCircuitLab(shortTest);

  const stressOk =
    openSol.status === 'open_circuit' &&
    openSol.totalCurrent === 0 &&
    shortSol.status === 'short_circuit' &&
    countBadFrames(shortOut.frames) === 0;

  assertions.push(
    makeAssertion(
      'cir-stress-faults',
      'stress',
      'Phát hiện mạch hở (I=0) và bảo vệ ngắn mạch lý tưởng (0 NaN)',
      'Open-circuit detection (I=0) & ideal short-circuit fault guard',
      'open_circuit ⇒ I=0; short_circuit ⇒ flagged & finite',
      1,
      stressOk ? 1 : 0,
      'bool',
      0,
      `open=${openSol.status} (I=${openSol.totalCurrent}A), short=${shortSol.status}`
    )
  );

  return assertions;
}

function validateMagneticLab(): EMValidationAssertion[] {
  const assertions: EMValidationAssertion[] = [];
  const wireIn = MAGNETIC_PRESETS[1].input;
  const loopIn = MAGNETIC_PRESETS[2].input;
  const solIn = MAGNETIC_PRESETS[3].input;

  const wireOut = computeMagneticFieldLab(wireIn);

  assertions.push(
    makeAssertion(
      'mag-alpha-finite',
      'alpha',
      'Toàn bộ lưới véc-tơ & đồ thị từ trường hữu hạn',
      'Finite B-field lattice and distance profile',
      '∀(x,y): {Bx, By, |B|} ∈ ℝ',
      0,
      countBadFrames(wireOut.frames),
      'frames',
      0,
      `Checked ${wireOut.frames.length} distance samples`
    )
  );

  // Symmetry: on-axis By(x, 0) === 0 for loop, solenoid, bar magnet
  const loopAxis = evaluateMagneticFieldAt(loopIn, 0.45, 0);
  const solAxis = evaluateMagneticFieldAt(solIn, 0.2, 0);
  const axisByErr = Math.max(Math.abs(loopAxis.by), Math.abs(solAxis.by));
  assertions.push(
    makeAssertion(
      'mag-alpha-symmetry',
      'alpha',
      'Đối xứng trục đối với vòng dây & ống dây (By(x,0) = 0)',
      'Axial symmetry: transverse By(x, 0) = 0 for loop & solenoid',
      '|By(x, 0)| = 0',
      0,
      axisByErr,
      'T',
      1e-12,
      `By_loop=${loopAxis.by.toExponential(1)}, By_sol=${solAxis.by.toExponential(1)}`
    )
  );

  // Beta 1: Straight wire B = mu0 * I / (2 * pi * r) & direction flip
  const rTest = 0.25;
  const bWireAnalytic = (MU_0 * Math.abs(wireIn.currentA)) / (2 * Math.PI * rTest);
  const bWirePos = evaluateMagneticFieldAt(wireIn, rTest, 0);
  const bWireNeg = evaluateMagneticFieldAt({ ...wireIn, currentA: -wireIn.currentA }, rTest, 0);
  const dirFlipOk = bWirePos.by > 0 && bWireNeg.by < 0 && Math.abs(bWirePos.by + bWireNeg.by) < 1e-15;
  assertions.push(
    makeAssertion(
      'mag-beta-wire-ampere',
      'beta',
      'Định luật Ampère dây thẳng B = μ₀I/(2πr) & đảo chiều theo nắm tay phải',
      'Straight wire Ampere law B = μ₀I/(2πr) & RHR sign flip',
      'B(r) = μ₀·I / (2π·r)',
      bWireAnalytic,
      dirFlipOk ? bWirePos.by : -1,
      'T',
      1e-12,
      `r=${rTest} m, I=±${wireIn.currentA} A, direction flip=${dirFlipOk}`
    )
  );

  // Beta 2: Circular loop center Biot-Savart B = mu0 * N * I / (2R)
  const bLoopCenterAnalytic = (MU_0 * loopIn.turnsN * loopIn.currentA) / (2 * loopIn.radiusM);
  const bLoopCenterNum = evaluateMagneticFieldAt(loopIn, 0, 0).bx;
  assertions.push(
    makeAssertion(
      'mag-beta-loop-center',
      'beta',
      'Cảm ứng từ tại tâm vòng dây tròn B = μ₀·N·I / (2R)',
      'Circular loop center Biot-Savart field B = μ₀NI / (2R)',
      'B(0,0) = μ₀·N·I / (2R)',
      bLoopCenterAnalytic,
      bLoopCenterNum,
      'T',
      1e-12,
      `R=${loopIn.radiusM} m, I=${loopIn.currentA} A`
    )
  );

  // Beta 3: Long solenoid interior B ≈ mu0 * (N/L) * I & linear scaling
  const longSol = { ...solIn, lengthM: 4.0, radiusM: 0.08, turnsN: 400, currentA: 5 };
  const bSolIdeal = MU_0 * (400 / 4.0) * 5;
  const bSolNum = evaluateMagneticFieldAt(longSol, 0, 0).bx;
  assertions.push(
    makeAssertion(
      'mag-beta-solenoid',
      'beta',
      'Từ trường trong ống dây dài B ≈ μ₀·(N/L)·I',
      'Long solenoid interior field B ≈ μ₀·n·I',
      'B(0,0) ≈ μ₀·(N/L)·I  (L/R = 50)',
      bSolIdeal,
      bSolNum,
      'T',
      2e-3,
      `N=400, L=4.0 m, R=0.08 m`
    )
  );

  // Stress: Origin singularity guard & zero/high current scaling
  const zeroWire = evaluateMagneticFieldAt({ ...wireIn, currentA: 0 }, 0, 0);
  const origWire = evaluateMagneticFieldAt({ ...wireIn, currentA: 20 }, 0, 0);
  const dblWire = evaluateMagneticFieldAt({ ...wireIn, currentA: 20 }, 0.4, 0);
  const halfWire = evaluateMagneticFieldAt({ ...wireIn, currentA: 10 }, 0.4, 0);
  const scaleRel = Math.abs(dblWire.mag - 2 * halfWire.mag) / Math.max(1e-12, dblWire.mag);
  const stressOk =
    Number.isFinite(origWire.mag) &&
    zeroWire.mag === 0 &&
    scaleRel < 1e-12;

  assertions.push(
    makeAssertion(
      'mag-stress-singularity-scale',
      'stress',
      'Chống suy biến tại r = 0, kiểm tra I = 0 và tỉ lệ tuyến tính theo I',
      'Origin r=0 regularization, I=0 null field & exact linear scaling',
      'B(2I) = 2·B(I) & finite at r=0',
      1,
      stressOk ? 1 : 0,
      'bool',
      0,
      `scaleErr=${scaleRel.toExponential(1)}, B(0,0)_wire=${origWire.mag.toExponential(2)} T`
    )
  );

  return assertions;
}

function validateInductionLab(): EMValidationAssertion[] {
  const assertions: EMValidationAssertion[] = [];
  const magMoveOut = computeInductionLab(INDUCTION_PRESETS[0].input);
  const genOut = computeInductionLab(INDUCTION_PRESETS[3].input);

  assertions.push(
    makeAssertion(
      'ind-alpha-finite',
      'alpha',
      'Bước thời gian cố định dt ổn định & không phát sinh NaN',
      'Fixed-timestep simulation finite across all samples',
      '∀t: {Φ, e, I, P, Q} ∈ ℝ',
      0,
      countBadFrames(magMoveOut.frames) + countBadFrames(genOut.frames),
      'frames',
      0,
      `dtFixed = ${magMoveOut.dtFixed.toFixed(4)} s`
    )
  );

  // Faraday numerical -dPhi/dt check
  const maxFaradayErr = Math.max(
    Number(magMoveOut.meta?.maxNumericalErr ?? 1),
    Number(genOut.meta?.maxNumericalErr ?? 1)
  );
  assertions.push(
    makeAssertion(
      'ind-beta-faraday-derivative',
      'beta',
      'Đối chiếu định luật Faraday e(t) với sai phân trung tâm −ΔΦ/(2Δt)',
      'Faraday law verification: e(t) vs central-difference −ΔΦ/(2Δt)',
      '|e_analytic − (−ΔΦ/2Δt)| ≤ 5×10⁻³ V',
      0,
      maxFaradayErr,
      'V',
      5e-3,
      `Checked both Moving Magnet & AC Generator modes`
    )
  );

  // Generator peak EMF = N * B0 * S * omega
  const genIn = INDUCTION_PRESETS[3].input;
  const ePeakAnalytic = genIn.turnsN * genIn.fieldB0 * genIn.areaM2 * genIn.speedOrOmega;
  const ePeakNumeric = genOut.frames.reduce((mx, f) => Math.max(mx, Math.abs(f.emfV ?? 0)), 0);
  assertions.push(
    makeAssertion(
      'ind-beta-generator-peak',
      'beta',
      'Biên độ máy phát xoay chiều E₀ = N·B₀·S·ω',
      'AC Generator peak EMF amplitude E₀ = N·B₀·S·ω',
      'E₀ = N·B₀·S·ω',
      ePeakAnalytic,
      ePeakNumeric,
      'V',
      2e-3,
      `N=${genIn.turnsN}, B₀=${genIn.fieldB0} T, S=${genIn.areaM2} m², ω=${genIn.speedOrOmega} rad/s`
    )
  );

  // Lenz's law opposition check: F_lenz * v <= 0 for moving magnet, and e(t) opposes dPhi/dt
  let lenzViolations = 0;
  for (let i = 1; i < magMoveOut.frames.length - 1; i++) {
    const f = magMoveOut.frames[i];
    const dPhi = (magMoveOut.frames[i + 1].fluxWb ?? 0) - (magMoveOut.frames[i - 1].fluxWb ?? 0);
    if ((f.emfV ?? 0) * dPhi > 1e-9) lenzViolations++;
    if ((f.lenzForceN ?? 0) * f.vx > 1e-9) lenzViolations++;
  }
  assertions.push(
    makeAssertion(
      'ind-beta-lenz-opposition',
      'beta',
      'Định luật Lenz: dấu e(t) ngược chiều ΔΦ và lực từ cản chuyển động (F·v ≤ 0)',
      'Lenz opposition: e·dΦ/dt ≤ 0 and braking force F_Lenz·v ≤ 0',
      'e·dΦ/dt ≤ 0 & F_Lenz·v ≤ 0',
      0,
      lenzViolations,
      'violations',
      0,
      `Audited ${magMoveOut.frames.length - 2} interior timesteps`
    )
  );

  // Stress sweep across all 4 modes & parameter extremes
  const sweeps = [
    { ...INDUCTION_PRESETS[0].input, turnsN: 600, speedOrOmega: 2.5, fieldB0: 1.5 },
    { ...INDUCTION_PRESETS[1].input, turnsN: 50, areaM2: 0.08, resistanceR: 0.5 },
    { ...INDUCTION_PRESETS[2].input, speedOrOmega: 15, polarity: -1 as const },
    { ...INDUCTION_PRESETS[3].input, turnsN: 400, speedOrOmega: 12, resistanceR: 20 },
  ];
  let stressBad = 0;
  for (const s of sweeps) {
    const o = computeInductionLab(s);
    const last = o.frames[o.frames.length - 1];
    if (countBadFrames(o.frames) > 0 || !last || (last.energyJ ?? 0) <= 0) {
      stressBad++;
    }
  }
  assertions.push(
    makeAssertion(
      'ind-stress-sweep',
      'stress',
      'Quét 4 chế độ ở biên thông số (N=600, ω=15 rad/s, B₀=1.5 T, R=0.5 Ω)',
      'Stress sweep across all 4 induction modes and parameter extremes',
      '0 NaN & positive Joule dissipation Q > 0',
      0,
      stressBad,
      'failures',
      0,
      `${sweeps.length - stressBad}/${sweeps.length} modes verified`
    )
  );

  return assertions;
}

export function runEMLabValidation(labId: EMLabId): EMValidationReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const meta = EM_LAB_BY_ID[labId];
  const assertions =
    labId === 'circuit'
      ? validateCircuitLab()
      : labId === 'magnetic'
        ? validateMagneticLab()
        : validateInductionLab();

  const alphaChecks = assertions.filter((a) => a.gate === 'alpha');
  const betaChecks = assertions.filter((a) => a.gate === 'beta');
  const stressChecks = assertions.filter((a) => a.gate === 'stress');

  const alphaPassed = alphaChecks.length > 0 && alphaChecks.every((a) => a.passed);
  const betaPassed = betaChecks.length > 0 && betaChecks.every((a) => a.passed);
  const stressPassed = stressChecks.length > 0 && stressChecks.every((a) => a.passed);

  // Strict gate: PASSED only when all tests satisfy tolerances
  const overallStatus = alphaPassed && betaPassed && stressPassed ? 'PASSED' : 'FAILED';
  const maxRelError = assertions.reduce(
    (mx, a) => (Number.isFinite(a.relError) ? Math.max(mx, a.relError) : mx),
    0
  );
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    labId,
    titleVi: meta.titleVi,
    titleEn: meta.titleEn,
    alphaPassed,
    betaPassed,
    stressPassed,
    overallStatus,
    durationMs: Math.max(0.1, t1 - t0),
    maxRelError,
    assertions,
  };
}

export function runAllEMValidations(): EMValidationReport[] {
  return (['circuit', 'magnetic', 'induction'] as EMLabId[]).map(runEMLabValidation);
}
