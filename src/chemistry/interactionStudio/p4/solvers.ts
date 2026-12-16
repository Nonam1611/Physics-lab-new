import { CHEMICAL_REACTIONS_BY_ID, CHEMICAL_REACTIONS_LIBRARY } from './reactionLibrary.ts';
import type {
  ChemicalObservablePhenomenon,
  P4ChartSpec,
  P4ModuleId,
  P4ParameterMap,
  P4ScalarOutput,
  P4SimulationResult,
  P4SolverDiagnostics,
} from './types.ts';
import { validateChemicalReactionModel } from './chemicalValidation.ts';

const R_GAS = 8.314462618; // J mol^-1 K^-1 (CODATA 2022)
const FARADAY = 96485.33212; // C mol^-1 (CODATA 2022)
const KW_298 = 1.0e-14;

export function hashP4Params(
  moduleId: P4ModuleId,
  reactionId: string,
  params: P4ParameterMap
): string {
  const keys = Object.keys(params).sort();
  const body = keys.map((k) => `${k}=${String(params[k])}`).join('&');
  return `${moduleId}::${reactionId}::${body}`;
}

// =========================================================================
// 1. DORMAND–PRINCE RK45 ADAPTIVE ODE INTEGRATOR
// =========================================================================
export interface RK45Options {
  t0: number;
  tEnd: number;
  y0: number[];
  rtol?: number;
  atol?: number;
  maxSteps?: number;
  sampleCount?: number;
  rhs: (t: number, y: number[]) => number[];
  rhsInto?: (t: number, y: Float64Array, out: Float64Array) => void;
}

export interface RK45Result {
  times: number[];
  states: number[][];
  stepsAccepted: number;
  stepsRejected: number;
  maxEstimatedError: number;
  converged: boolean;
  nonNegative: boolean;
}

export function integrateDormandPrinceRK45(opts: RK45Options): RK45Result {
  const {
    t0,
    tEnd,
    y0,
    rtol = 1e-6,
    atol = 1e-9,
    maxSteps = 4000,
    sampleCount = 60,
    rhs,
    rhsInto,
  } = opts;

  const n = y0.length;
  let t = t0;
  const y = Float64Array.from(y0);
  const span = Math.max(1e-9, tEnd - t0);
  let h = span / 80;
  const hMin = span * 1e-9;
  const hMax = span / 8;

  // Dormand–Prince 5(4) Butcher tableau
  const c2 = 1 / 5, c3 = 3 / 10, c4 = 4 / 5, c5 = 8 / 9;
  const a21 = 1 / 5;
  const a31 = 3 / 40, a32 = 9 / 40;
  const a41 = 44 / 45, a42 = -56 / 15, a43 = 32 / 9;
  const a51 = 19372 / 6561, a52 = -25360 / 2187, a53 = 64448 / 6561, a54 = -212 / 729;
  const a61 = 9017 / 3168, a62 = -355 / 33, a63 = 46732 / 5247, a64 = 49 / 176, a65 = -5103 / 18656;
  const a71 = 35 / 384, a73 = 500 / 1113, a74 = 125 / 192, a75 = -2187 / 6784, a76 = 11 / 84;

  // Error coefficients e_i = b_i - bStar_i
  const e1 = 71 / 57600;
  const e3 = -71 / 16695;
  const e4 = 71 / 1920;
  const e5 = -17253 / 339200;
  const e6 = 22 / 525;
  const e7 = -1 / 40;

  let rawCap = 128;
  let rawLen = 1;
  let rawTimes = new Float64Array(rawCap);
  let rawStatesFlat = new Float64Array(rawCap * n);
  rawTimes[0] = t;
  rawStatesFlat.set(y, 0);

  let k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const k5 = new Float64Array(n);
  const k6 = new Float64Array(n);
  let k7 = new Float64Array(n);

  const y2 = new Float64Array(n);
  const y3 = new Float64Array(n);
  const y4 = new Float64Array(n);
  const y5 = new Float64Array(n);
  const y6 = new Float64Array(n);
  const yNext = new Float64Array(n);
  const tmpArr = new Array<number>(n);

  const evalRhs = (time: number, state: Float64Array, out: Float64Array) => {
    if (rhsInto) {
      rhsInto(time, state, out);
      return;
    }
    for (let i = 0; i < n; i++) tmpArr[i] = state[i];
    const res = rhs(time, tmpArr);
    for (let i = 0; i < n; i++) out[i] = res[i];
  };

  evalRhs(t, y, k1);
  let stepsAccepted = 0;
  let stepsRejected = 0;
  let maxEstimatedError = 0;
  let converged = true;
  let nonNegative = true;
  for (let i = 0; i < n; i++) {
    if (y[i] < -1e-12) {
      nonNegative = false;
      break;
    }
  }

  for (let step = 0; step < maxSteps && t < tEnd - 1e-12; step++) {
    if (t + h > tEnd) h = tEnd - t;

    for (let i = 0; i < n; i++) {
      const v = y[i] + h * a21 * k1[i];
      y2[i] = v > 0 ? v : 0;
    }
    evalRhs(t + c2 * h, y2, k2);

    for (let i = 0; i < n; i++) {
      const v = y[i] + h * (a31 * k1[i] + a32 * k2[i]);
      y3[i] = v > 0 ? v : 0;
    }
    evalRhs(t + c3 * h, y3, k3);

    for (let i = 0; i < n; i++) {
      const v = y[i] + h * (a41 * k1[i] + a42 * k2[i] + a43 * k3[i]);
      y4[i] = v > 0 ? v : 0;
    }
    evalRhs(t + c4 * h, y4, k4);

    for (let i = 0; i < n; i++) {
      const v = y[i] + h * (a51 * k1[i] + a52 * k2[i] + a53 * k3[i] + a54 * k4[i]);
      y5[i] = v > 0 ? v : 0;
    }
    evalRhs(t + c5 * h, y5, k5);

    for (let i = 0; i < n; i++) {
      const v = y[i] + h * (a61 * k1[i] + a62 * k2[i] + a63 * k3[i] + a64 * k4[i] + a65 * k5[i]);
      y6[i] = v > 0 ? v : 0;
    }
    evalRhs(t + h, y6, k6);

    for (let i = 0; i < n; i++) {
      yNext[i] = y[i] + h * (a71 * k1[i] + a73 * k3[i] + a74 * k4[i] + a75 * k5[i] + a76 * k6[i]);
    }
    evalRhs(t + h, yNext, k7);

    let sqErr = 0;
    let hasNeg = false;
    for (let i = 0; i < n; i++) {
      const yn = yNext[i];
      if (yn < -1e-7) hasNeg = true;
      const errI = h * (e1 * k1[i] + e3 * k3[i] + e4 * k4[i] + e5 * k5[i] + e6 * k6[i] + e7 * k7[i]);
      const absY = y[i] >= 0 ? y[i] : -y[i];
      const absYn = yn >= 0 ? yn : -yn;
      const scale = atol + rtol * (absY > absYn ? absY : absYn);
      const ratio = errI / scale;
      sqErr += ratio * ratio;
    }
    const errNorm = Math.sqrt(sqErr / Math.max(1, n));

    if ((errNorm <= 1 && !hasNeg) || h <= hMin * 1.05) {
      t += h;
      for (let i = 0; i < n; i++) {
        const v = yNext[i];
        if (v < -1e-12) nonNegative = false;
        y[i] = v > 0 ? v : 0;
      }
      if (hasNeg) {
        evalRhs(t, y, k1);
      } else {
        const swap = k1;
        k1 = k7;
        k7 = swap;
      }

      if (rawLen >= rawCap) {
        rawCap *= 2;
        const nextT = new Float64Array(rawCap);
        nextT.set(rawTimes);
        rawTimes = nextT;
        const nextS = new Float64Array(rawCap * n);
        nextS.set(rawStatesFlat);
        rawStatesFlat = nextS;
      }
      rawTimes[rawLen] = t;
      rawStatesFlat.set(y, rawLen * n);
      rawLen++;
      stepsAccepted++;
      if (errNorm > maxEstimatedError) maxEstimatedError = errNorm;

      const factor = errNorm < 1e-12 ? 2.5 : Math.min(4.0, Math.max(0.3, 0.9 * Math.pow(errNorm, -0.2)));
      h = Math.min(hMax, Math.max(hMin, h * factor));
    } else {
      stepsRejected++;
      const factor = Math.max(0.2, Math.min(0.6, 0.9 * Math.pow(Math.max(errNorm, 1.001), -0.25)));
      h = Math.max(hMin, h * (hasNeg ? 0.4 : factor));
    }
  }

  if (t < tEnd - 1e-5) {
    converged = false;
  }

  // Uniformly resample raw trajectory to `sampleCount` points via linear interpolation
  const times = new Array<number>(sampleCount);
  const states = new Array<number[]>(sampleCount);
  let ptr = 0;
  for (let s = 0; s < sampleCount; s++) {
    const targetT = t0 + (s / (sampleCount - 1)) * (tEnd - t0);
    while (ptr < rawLen - 2 && rawTimes[ptr + 1] < targetT) {
      ptr++;
    }
    const nextPtr = ptr + 1 < rawLen ? ptr + 1 : rawLen - 1;
    const tA = rawTimes[ptr];
    const tB = rawTimes[nextPtr];
    const w = tB > tA + 1e-14 ? (targetT - tA) / (tB - tA) : 0;
    const offA = ptr * n;
    const offB = nextPtr * n;
    const row = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const va = rawStatesFlat[offA + i];
      row[i] = va + (rawStatesFlat[offB + i] - va) * w;
    }
    times[s] = targetT;
    states[s] = row;
  }

  return {
    times,
    states,
    stepsAccepted,
    stepsRejected,
    maxEstimatedError,
    converged,
    nonNegative,
  };
}

// =========================================================================
// 2. NEWTON–RAPHSON WITH BRACKETED BISECTION FALLBACK
// =========================================================================
export interface RootSolveResult {
  root: number;
  residual: number;
  iterations: number;
  methodUsed: string;
  converged: boolean;
}

export function solveNonlinearScalarBracketed(
  loInit: number,
  hiInit: number,
  x0Init: number,
  fnAndDeriv: (x: number) => { f: number; df: number },
  tol = 1e-12,
  maxIter = 80
): RootSolveResult {
  let lo = loInit;
  let hi = hiInit;
  let fLo = fnAndDeriv(lo).f;
  const fHi = fnAndDeriv(hi).f;

  if (Math.abs(fLo) <= tol) {
    return { root: lo, residual: Math.abs(fLo), iterations: 0, methodUsed: 'Boundary exact', converged: true };
  }
  if (Math.abs(fHi) <= tol) {
    return { root: hi, residual: Math.abs(fHi), iterations: 0, methodUsed: 'Boundary exact', converged: true };
  }

  let x = Math.min(hi, Math.max(lo, x0Init));
  let usedBisection = false;
  let usedNewton = false;

  for (let iter = 1; iter <= maxIter; iter++) {
    const { f, df } = fnAndDeriv(x);
    if (Math.abs(f) <= tol) {
      return {
        root: x,
        residual: Math.abs(f),
        iterations: iter,
        methodUsed: usedBisection
          ? 'Newton–Raphson + Chia đôi chặn nghiệm (Bracketed Fallback)'
          : 'Newton–Raphson',
        converged: true,
      };
    }

    if (fLo * f < 0) {
      hi = x;
    } else {
      lo = x;
      fLo = f;
    }

    // Attempt damped Newton step; fall back to bisection if outside (lo, hi) or flat derivative
    let nextX = Number.NaN;
    if (Number.isFinite(df) && Math.abs(df) > 1e-24) {
      const newtonCand = x - f / df;
      if (newtonCand > lo && newtonCand < hi) {
        nextX = newtonCand;
        usedNewton = true;
      }
    }

    if (!Number.isFinite(nextX)) {
      nextX = 0.5 * (lo + hi);
      usedBisection = true;
    }

    if (Math.abs(nextX - x) <= tol * Math.max(1, Math.abs(nextX))) {
      const fCheck = fnAndDeriv(nextX).f;
      if (Math.abs(fCheck) <= Math.max(tol, 1e-10)) {
        return {
          root: nextX,
          residual: Math.abs(fCheck),
          iterations: iter,
          methodUsed: usedBisection
            ? usedNewton
              ? 'Newton–Raphson + Chia đôi chặn nghiệm'
              : 'Chia đôi chặn nghiệm (Bisection)'
            : 'Newton–Raphson',
          converged: true,
        };
      }
    }
    x = nextX;
  }

  const finalF = fnAndDeriv(x).f;
  return {
    root: x,
    residual: Math.abs(finalF),
    iterations: maxIter,
    methodUsed: 'Newton–Raphson + Chia đôi chặn nghiệm',
    converged: Math.abs(finalF) <= 1e-8,
  };
}

// =========================================================================
// 3. THERMODYNAMIC / EQUILIBRIUM HELPERS
// =========================================================================

/** Temperature-adjusted Kw via approximate van 't Hoff (ΔH_w = 55.8 kJ/mol) */
function kwAtTemp(T: number): number {
  const exponent = (-55800 / R_GAS) * (1 / T - 1 / 298.15);
  return KW_298 * Math.exp(exponent);
}

/** Exact monoprotic weak/strong acid pH with optional conjugate base salt (c_salt) */
function solveMonoproticAcidEq(params: {
  isStrong: boolean;
  cAcid: number;
  cSalt: number;
  ka: number;
  tempK: number;
}) {
  const { isStrong, cAcid, cSalt, ka, tempK } = params;
  const kw = kwAtTemp(tempK);

  if (isStrong) {
    // [H+] + cSalt_cation_net = [OH-] + cAcid -> [H+] - Kw/[H+] - cAcid = 0 (for HCl + NaCl neutral salt=0)
    // Solve in log10([H+]) space (-pH) for extreme numerical stability across 10^-14 .. 10 M
    const sol = solveNonlinearScalarBracketed(
      -1.5,
      14.5,
      Math.max(-1, Math.min(13, -Math.log10(Math.max(1e-7, cAcid)))),
      (pH) => {
        const h = Math.pow(10, -pH);
        const oh = kw / h;
        const f = h - oh - cAcid;
        const df = -Math.LN10 * (h + oh);
        return { f, df };
      }
    );
    const h = Math.pow(10, -sol.root);
    const oh = kw / h;
    const chargeErr = Math.abs(h - oh - cAcid);
    return {
      pH: sol.root,
      h3o: h,
      oh,
      ha: 0,
      aMinus: cAcid,
      alphaPercent: cAcid > 0 ? 100 : 0,
      chargeErr,
      sol,
    };
  }

  // Weak acid HA + NaA salt:
  // Charge balance: [H+] + [Na+] = [OH-] + [A-]
  // where [Na+] = cSalt, [A-] = (cAcid + cSalt) * Ka / (Ka + [H+])
  const cTotal = cAcid + cSalt;
  const sol = solveNonlinearScalarBracketed(
    -1.0,
    14.5,
    4.0,
    (pH) => {
      const h = Math.pow(10, -pH);
      const oh = kw / h;
      const alphaA = ka / (ka + h);
      const aMinus = cTotal * alphaA;
      const f = h + cSalt - oh - aMinus;
      // d(h)/dpH = -ln10 * h; d(-oh)/dpH = -ln10 * oh
      // d(-aMinus)/dpH = -cTotal * Ka * (-(-ln10 * h)) / (Ka+h)^2 = -ln10 * cTotal * Ka * h / (Ka+h)^2
      const df = -Math.LN10 * (h + oh + (cTotal * ka * h) / ((ka + h) * (ka + h)));
      return { f, df };
    }
  );
  const h = Math.pow(10, -sol.root);
  const oh = kw / h;
  const aMinus = (cTotal * ka) / (ka + h);
  const ha = (cTotal * h) / (ka + h);
  const alphaPercent = cAcid > 0 ? (Math.max(0, aMinus - cSalt) / cAcid) * 100 : 0;
  const chargeErr = Math.abs(h + cSalt - oh - aMinus);
  return {
    pH: sol.root,
    h3o: h,
    oh,
    ha,
    aMinus,
    alphaPercent,
    chargeErr,
    sol,
  };
}

// =========================================================================
// 4. MASTER P4 SIMULATION DISPATCHER
// =========================================================================

export function runP4Simulation(
  moduleId: P4ModuleId,
  reactionId: string,
  rawParams: P4ParameterMap
): P4SimulationResult {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const reaction = CHEMICAL_REACTIONS_BY_ID.get(reactionId) ?? CHEMICAL_REACTIONS_LIBRARY[0];
  const paramsHash = hashP4Params(moduleId, reaction.reactionId, rawParams);

  const tempK = Math.max(273.15, Math.min(400, Number(rawParams.temperatureK ?? 298.15)));
  const cAcid = Math.max(1e-5, Math.min(5.0, Number(rawParams.concAcidM ?? 0.1)));
  const cSalt = Math.max(0, Math.min(2.0, Number(rawParams.concSaltM ?? 0)));
  const cBase = Math.max(1e-5, Math.min(5.0, Number(rawParams.concBaseM ?? 0.1)));

  const outputs: P4ScalarOutput[] = [];
  const charts: P4ChartSpec[] = [];
  const observations: ChemicalObservablePhenomenon[] = [...reaction.observablePhenomena];
  const assumptionsVi: string[] = [...reaction.equilibriumData.assumptionsVi];
  const limitationsVi: string[] = [...reaction.knownLimitations];

  let diagnostics: P4SolverDiagnostics = {
    solverName: 'Bộ giải chuẩn P4',
    methodUsed: 'Analytical / Equilibrium',
    converged: true,
    iterations: 1,
    residualError: 0,
    massConservationError: 0,
    chargeConservationError: 0,
    nonNegativeConcentrations: true,
    notesVi: [],
  };

  let visualHints: P4SimulationResult['visualHints'] = {
    solutionColorHex: reaction.initialState.solutionColorHex,
    solutionOpacity: reaction.initialState.solutionOpacity,
    precipitateVisible: Boolean(reaction.finalState.precipitatePresent),
    precipitateFraction: reaction.finalState.precipitatePresent ? 0.5 : 0,
    precipitateColorHex: reaction.finalState.precipitateColorHex ?? '#F8FAFC',
    gasBubblesVisible: Boolean(reaction.finalState.gasBubblesPresent),
    gasBubbleRate: reaction.finalState.gasBubblesPresent ? 0.6 : 0,
    highlightProgressFraction: 0.75,
    phValue: null,
  };

  // =======================================================================
  // BRANCH A · ACID–BASE MODULE OR ACID–BASE REACTIONS IN MOLECULAR MODULE
  // =======================================================================
  if (
    moduleId === 'mod_02_acid_base' ||
    (moduleId === 'mod_01_molecular' && (reaction.reactionId === 'C-001' || reaction.reactionId === 'C-002' || reaction.reactionId === 'C-006'))
  ) {
    if (reaction.reactionId === 'C-001' || reaction.reactionId === 'C-002') {
      const isStrong = reaction.reactionId === 'C-001';
      const ka298 = isStrong ? 2e6 : 1.75e-5;
      const dH = (reaction.equilibriumData.standardEnthalpyKjMol ?? -0.4) * 1000;
      const kaT = ka298 * Math.exp((-dH / R_GAS) * (1 / tempK - 1 / 298.15));

      const eq = solveMonoproticAcidEq({
        isStrong,
        cAcid,
        cSalt: isStrong ? 0 : cSalt,
        ka: kaT,
        tempK,
      });

      // Also solve strong vs weak comparison at the same concentration
      const strongRef = solveMonoproticAcidEq({ isStrong: true, cAcid, cSalt: 0, ka: 2e6, tempK });
      const weakRef = solveMonoproticAcidEq({ isStrong: false, cAcid, cSalt: cSalt, ka: 1.75e-5, tempK });

      outputs.push(
        {
          key: 'pH',
          symbol: 'pH',
          nameVi: 'Giá trị pH dung dịch',
          value: eq.pH.toFixed(3),
          unit: 'pH',
          basis: 'COMPUTED',
          assumptionsVi: 'Tính từ cân bằng bảo toàn điện tích chính xác gồm Kw(T).',
        },
        {
          key: 'h3o',
          symbol: '[H₃O⁺]',
          nameVi: 'Nồng độ ion hiđroni',
          value: eq.h3o >= 0.01 ? eq.h3o.toFixed(4) : eq.h3o.toExponential(3),
          unit: 'mol·L⁻¹',
          basis: 'COMPUTED',
          assumptionsVi: 'Hệ số hoạt độ γ ≈ 1 (dung dịch loãng).',
        },
        {
          key: 'a_minus',
          symbol: isStrong ? '[Cl⁻]' : '[CH₃COO⁻]',
          nameVi: isStrong ? 'Nồng độ bazơ liên hợp Cl⁻' : 'Nồng độ bazơ liên hợp CH₃COO⁻',
          value: eq.aMinus >= 0.01 ? eq.aMinus.toFixed(4) : eq.aMinus.toExponential(3),
          unit: 'mol·L⁻¹',
          basis: 'COMPUTED',
          assumptionsVi: 'Bảo toàn khối lượng c_tổng = [HA] + [A⁻].',
        },
        {
          key: 'alpha',
          symbol: 'α',
          nameVi: 'Độ điện li',
          value: eq.alphaPercent.toFixed(2),
          unit: '%',
          basis: 'COMPUTED',
          assumptionsVi: 'Tỷ lệ phân tử axit đã chuyển proton sang H₂O.',
        },
        {
          key: 'ha_remaining',
          symbol: isStrong ? '[HCl] dư' : '[CH₃COOH]',
          nameVi: 'Nồng độ phân tử axit chưa phân li',
          value: eq.ha >= 0.01 ? eq.ha.toFixed(4) : eq.ha.toExponential(3),
          unit: 'mol·L⁻¹',
          basis: 'COMPUTED',
          assumptionsVi: isStrong ? 'HCl phân li hoàn toàn.' : 'Phần lớn CH₃COOH vẫn ở dạng phân tử.',
        }
      );

      // Chart: Dilution Curve pH vs log10(c) comparing Strong HCl vs Weak CH3COOH
      const strongPts = [];
      const weakPts = [];
      for (let i = 0; i <= 32; i++) {
        const logC = -4.0 + (i / 32) * 4.0; // 1e-4 to 1.0 M
        const cTest = Math.pow(10, logC);
        const sEq = solveMonoproticAcidEq({ isStrong: true, cAcid: cTest, cSalt: 0, ka: 2e6, tempK });
        const wEq = solveMonoproticAcidEq({ isStrong: false, cAcid: cTest, cSalt, ka: 1.75e-5, tempK });
        strongPts.push({ x: logC, y: sEq.pH });
        weakPts.push({ x: logC, y: wEq.pH });
      }

      charts.push({
        id: 'chart_acid_dilution',
        title: 'So sánh Axit mạnh (HCl) và Axit yếu (CH₃COOH) theo nồng độ',
        subtitle: `T = ${tempK.toFixed(1)} K · Muối chung CH₃COONa = ${cSalt.toFixed(2)} M`,
        xLabel: 'log₁₀(c_axit / M)',
        xUnit: 'log₁₀(M)',
        yLabel: 'pH cân bằng',
        yUnit: 'pH',
        modelBasis: 'NUMERICAL_MODEL',
        series: [
          {
            id: 's_strong',
            label: 'HCl (Axit mạnh)',
            colorHex: '#22D3EE',
            style: isStrong ? 'solid' : 'dashed',
            sourceTag: 'NUMERICAL',
            points: strongPts,
          },
          {
            id: 's_weak',
            label: 'CH₃COOH (Axit yếu)',
            colorHex: '#F59E0B',
            style: isStrong ? 'dashed' : 'solid',
            sourceTag: 'NUMERICAL',
            points: weakPts,
          },
        ],
        markers: [
          {
            id: 'op_pt',
            x: Math.log10(cAcid),
            y: eq.pH,
            label: `${isStrong ? 'HCl' : 'CH₃COOH'} (pH ${eq.pH.toFixed(2)})`,
            colorHex: isStrong ? '#22D3EE' : '#F59E0B',
          },
        ],
        referenceLines: [{ axis: 'y', value: 7.0, label: 'pH = 7 (Trung tính)', colorHex: '#94A3B8' }],
      });

      const massErr = Math.abs((eq.ha + eq.aMinus) - (cAcid + (isStrong ? 0 : cSalt)));
      diagnostics = {
        solverName: 'Newton–Raphson + Chia đôi chặn nghiệm (Bảo toàn điện tích)',
        methodUsed: eq.sol.methodUsed,
        converged: eq.sol.converged,
        iterations: eq.sol.iterations,
        residualError: eq.sol.residual,
        massConservationError: massErr,
        chargeConservationError: eq.chargeErr,
        nonNegativeConcentrations: eq.h3o >= 0 && eq.oh >= 0 && eq.ha >= 0 && eq.aMinus >= 0,
        notesVi: [
          `Ở cùng nồng độ ${cAcid.toFixed(3)} M: HCl có pH = ${strongRef.pH.toFixed(2)}, CH₃COOH có pH = ${weakRef.pH.toFixed(2)}.`,
        ],
      };

      visualHints = {
        ...visualHints,
        phValue: eq.pH,
        highlightProgressFraction: Math.min(1, Math.max(0.15, eq.alphaPercent / 100)),
      };
    } else if (reaction.reactionId === 'C-006') {
      // Neutralization: mix equal volumes (or ratio cAcid vs cBase)
      const kw = kwAtTemp(tempK);
      const vAcidL = Number(rawParams.volAcidL ?? 0.5);
      const vBaseL = Number(rawParams.volBaseL ?? 0.5);
      const vTotal = Math.max(0.01, vAcidL + vBaseL);
      const nAcid = cAcid * vAcidL;
      const nBase = cBase * vBaseL;
      const nReacted = Math.min(nAcid, nBase);
      const cNetExcess = (nAcid - nBase) / vTotal; // >0 acid excess, <0 base excess

      const sol = solveNonlinearScalarBracketed(-1, 15, 7, (pH) => {
        const h = Math.pow(10, -pH);
        const oh = kw / h;
        const f = h - oh - cNetExcess;
        const df = -Math.LN10 * (h + oh);
        return { f, df };
      });
      const ph = sol.root;
      const h3o = Math.pow(10, -ph);
      const oh = kw / h3o;
      const deltaT = (nReacted * 55800) / (vTotal * 1000 * 4.184);

      outputs.push(
        { key: 'pH_mix', symbol: 'pH', nameVi: 'pH sau trung hòa', value: ph.toFixed(3), unit: 'pH', basis: 'COMPUTED', assumptionsVi: 'Giải chính xác [H⁺] − Kw/[H⁺] = c_dư.' },
        { key: 'n_water', symbol: 'n(H₂O) tạo', nameVi: 'Lượng H₂O sinh ra', value: nReacted.toFixed(4), unit: 'mol', basis: 'COMPUTED', assumptionsVi: 'Tính theo chất hết trước.' },
        { key: 'delta_T', symbol: 'ΔT', nameVi: 'Độ tăng nhiệt độ ước tính', value: `+${deltaT.toFixed(2)}`, unit: 'K', basis: 'COMPUTED', assumptionsVi: 'ΔH° = -55.8 kJ/mol, nhiệt dung riêng 4.184 J/(g·K), bình đoạn nhiệt.' },
        { key: 'h3o_mix', symbol: '[H₃O⁺]', nameVi: 'Nồng độ H₃O⁺ sau trộn', value: h3o.toExponential(3), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Tính tại nhiệt độ T.' }
      );

      // Titration curve pH vs V_base
      const titPts = [];
      const maxV = Math.max(vAcidL * 2.2, vBaseL * 1.4, 0.2);
      for (let i = 0; i <= 44; i++) {
        const vb = (i / 44) * maxV;
        const cNet = (nAcid - cBase * vb) / Math.max(0.01, vAcidL + vb);
        const r = solveNonlinearScalarBracketed(-1, 15, 7, (p) => {
          const h = Math.pow(10, -p);
          const o = kw / h;
          return { f: h - o - cNet, df: -Math.LN10 * (h + o) };
        });
        titPts.push({ x: vb * 1000, y: r.root });
      }

      charts.push({
        id: 'chart_neutralization',
        title: 'Đường chuẩn độ Axit mạnh – Bazơ mạnh (pH theo V_bazơ)',
        subtitle: `V_axit = ${(vAcidL * 1000).toFixed(0)} mL (${cAcid.toFixed(2)} M) + Bazơ ${cBase.toFixed(2)} M`,
        xLabel: 'Thể tích bazơ thêm vào',
        xUnit: 'mL',
        yLabel: 'pH dung dịch',
        yUnit: 'pH',
        modelBasis: 'NUMERICAL_MODEL',
        series: [{ id: 's_tit', label: 'pH chuẩn độ', colorHex: '#34D399', style: 'solid', sourceTag: 'NUMERICAL', points: titPts }],
        markers: [{ id: 'm_cur', x: vBaseL * 1000, y: ph, label: `Điểm hiện tại (pH ${ph.toFixed(2)})`, colorHex: '#22D3EE' }],
        referenceLines: [{ axis: 'y', value: 7.0, label: 'Tương đương pH = 7.0', colorHex: '#94A3B8' }],
      });

      diagnostics = {
        solverName: 'Newton–Raphson (Trung hòa H₃O⁺ + OH⁻)',
        methodUsed: sol.methodUsed,
        converged: sol.converged,
        iterations: sol.iterations,
        residualError: sol.residual,
        massConservationError: 0,
        chargeConservationError: Math.abs(h3o - oh - cNetExcess),
        nonNegativeConcentrations: h3o >= 0 && oh >= 0,
        notesVi: [`Điểm tương đương đạt khi V(OH⁻) = ${((nAcid / cBase) * 1000).toFixed(1)} mL.`],
      };

      visualHints = {
        ...visualHints,
        phValue: ph,
        highlightProgressFraction: Math.min(1, nReacted / Math.max(1e-9, Math.max(nAcid, nBase))),
      };
    } else if (reaction.reactionId === 'C-007') {
      // Carbonate acidification CO3^2- + 2H+ -> CO2(g) + H2O(l)
      const cCarb = Math.max(0.01, Number(rawParams.concSaltM ?? 0.2));
      const vSolL = 1.0;
      const nH = cAcid * vSolL;
      const nCarb = cCarb * vSolL;
      // Step 1: CO3^2- + H+ -> HCO3- (up to nCarb); Step 2: HCO3- + H+ -> CO2 + H2O
      const nHco3Formed = Math.min(nCarb, nH);
      const nHForStep2 = Math.max(0, nH - nHco3Formed);
      const nCo2Total = Math.min(nHco3Formed, nHForStep2);
      const nHco3Final = Math.max(0, nHco3Formed - nCo2Total);
      const nCo3Final = Math.max(0, nCarb - nHco3Formed);
      // Saturated dissolved CO2 at 1 atm ~ 0.034 M at 298 K
      const dissolvedLimit = 0.034 * Math.exp((20000 / R_GAS) * (1 / tempK - 1 / 298.15));
      const nCo2Gas = Math.max(0, nCo2Total - dissolvedLimit * vSolL);
      const volCo2L = (nCo2Gas * R_GAS * tempK) / 101.325; // kPa -> L

      outputs.push(
        { key: 'n_co2_gas', symbol: 'n(CO₂) khí', nameVi: 'Số mol khí CO₂ thoát ra', value: nCo2Gas.toFixed(4), unit: 'mol', basis: 'COMPUTED', assumptionsVi: 'Trừ lượng CO₂ bão hòa tan nhẹ (~0.034 M ở 298 K, 1 atm).' },
        { key: 'v_co2', symbol: 'V(CO₂)', nameVi: 'Thể tích khí CO₂ (1 atm)', value: volCo2L.toFixed(3), unit: 'L', basis: 'COMPUTED', assumptionsVi: 'Khí lý tưởng V = nRT/P tại áp suất 101.325 kPa.' },
        { key: 'hco3_rem', symbol: '[HCO₃⁻] còn', nameVi: 'Ion hiđrocacbonat trung gian', value: (nHco3Final / vSolL).toFixed(4), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Xuất hiện khi tỷ lệ [H⁺]/[CO₃²⁻] < 2.' },
        { key: 'co3_rem', symbol: '[CO₃²⁻] dư', nameVi: 'Ion cacbonat chưa phản ứng', value: (nCo3Final / vSolL).toFixed(4), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Bảo toàn cacbon tổng = [CO₃²⁻] + [HCO₃⁻] + n(CO₂).' }
      );

      const gasPts = [];
      for (let i = 0; i <= 30; i++) {
        const ratio = (i / 30) * 3.0; // H+ / CO3^2- ratio
        const hTest = ratio * nCarb;
        const step1 = Math.min(nCarb, hTest);
        const co2Tot = Math.min(step1, Math.max(0, hTest - step1));
        const co2Gas = Math.max(0, co2Tot - dissolvedLimit * vSolL);
        gasPts.push({ x: ratio, y: (co2Gas * R_GAS * tempK) / 101.325 });
      }
      charts.push({
        id: 'chart_carbonate_gas',
        title: 'Thể tích khí CO₂ thoát ra theo tỷ lệ mol H⁺ / CO₃²⁻',
        subtitle: `[CO₃²⁻]₀ = ${cCarb.toFixed(2)} M · T = ${tempK.toFixed(1)} K (Ngưỡng thoát khí sau nấc HCO₃⁻)`,
        xLabel: 'Tỷ lệ mol [H⁺] / [CO₃²⁻]',
        xUnit: 'ratio',
        yLabel: 'Thể tích CO₂(g)',
        yUnit: 'L',
        modelBasis: 'ANALYTICAL_MODEL',
        series: [{ id: 's_co2', label: 'V(CO₂) thoát ra', colorHex: '#22D3EE', style: 'solid', sourceTag: 'ANALYTICAL', points: gasPts }],
        markers: [{ id: 'm_cur', x: nH / nCarb, y: volCo2L, label: `V = ${volCo2L.toFixed(2)} L`, colorHex: '#34D399' }],
        referenceLines: [
          { axis: 'x', value: 1, label: 'Tạo hết HCO₃⁻', colorHex: '#F59E0B' },
          { axis: 'x', value: 2, label: 'Phản ứng vừa đủ', colorHex: '#34D399' },
        ],
      });

      const carbonErr = Math.abs(nCo3Final + nHco3Final + nCo2Total - nCarb);
      diagnostics = {
        solverName: 'Tỷ lượng hai nấc CO₃²⁻ → HCO₃⁻ → CO₂(g)',
        methodUsed: 'Exact Two-Step Stoichiometry + Henry Saturation Offset',
        converged: true,
        iterations: 1,
        residualError: carbonErr,
        massConservationError: carbonErr,
        chargeConservationError: 0,
        nonNegativeConcentrations: true,
        notesVi: [
          nH / nCarb <= 1
            ? 'Tỷ lệ H⁺/CO₃²⁻ ≤ 1: chủ yếu tạo HCO₃⁻, chưa sủi bọt khí mạnh.'
            : 'Tỷ lệ H⁺/CO₃²⁻ > 1: bắt đầu giải phóng khí CO₂(g).',
        ],
      };

      visualHints = {
        ...visualHints,
        gasBubblesVisible: nCo2Gas > 0.001,
        gasBubbleRate: Math.min(1, nCo2Gas / Math.max(0.05, nCarb)),
        highlightProgressFraction: Math.min(1, nCo2Total / Math.max(1e-6, nCarb)),
      };
    }
  }

  // =======================================================================
  // BRANCH B · IONIC INTERACTION (C-003 PRECIPITATION & C-005 DISSOLUTION)
  // =======================================================================
  else if (moduleId === 'mod_04_ionic') {
    if (reaction.reactionId === 'C-003') {
      const cAg0 = Math.max(1e-7, Number(rawParams.concAgM ?? 0.05));
      const cCl0 = Math.max(1e-7, Number(rawParams.concClM ?? 0.05));
      // Van 't Hoff for AgCl(s) -> Ag+ + Cl- (ΔH_diss = +65.5 kJ/mol)
      const kspT = 1.77e-10 * Math.exp((-65500 / R_GAS) * (1 / tempK - 1 / 298.15));
      const qspInit = cAg0 * cCl0;
      const ratio = qspInit / kspT;

      let regime: 'unsaturated' | 'equilibrium' | 'supersaturated' = 'unsaturated';
      if (Math.abs(qspInit - kspT) <= 0.02 * kspT) {
        regime = 'equilibrium';
      } else if (qspInit > kspT) {
        regime = 'supersaturated';
      }

      // Solve equilibrium amount precipitated x (mol/L): (cAg0 - x)(cCl0 - x) = Ksp(T)
      let xPrecip = 0;
      let sol: RootSolveResult = { root: 0, residual: 0, iterations: 1, methodUsed: 'No precipitation (Qsp ≤ Ksp)', converged: true };
      if (qspInit > kspT) {
        const xMax = Math.min(cAg0, cCl0);
        sol = solveNonlinearScalarBracketed(0, xMax, xMax * 0.99, (x) => {
          const a = cAg0 - x;
          const b = cCl0 - x;
          return { f: a * b - kspT, df: -(a + b) };
        });
        xPrecip = Math.max(0, Math.min(xMax, sol.root));
      }

      const agEq = Math.max(0, cAg0 - xPrecip);
      const clEq = Math.max(0, cCl0 - xPrecip);
      const precipMassG = xPrecip * 143.32;

      outputs.push(
        { key: 'qsp', symbol: 'Q_sp', nameVi: 'Tích số ion ban đầu [Ag⁺]₀[Cl⁻]₀', value: qspInit.toExponential(3), unit: 'dimensionless', basis: 'COMPUTED', assumptionsVi: 'Đánh giá tại thời điểm vừa phối trộn.' },
        { key: 'ksp', symbol: 'K_sp(T)', nameVi: 'Tích số tan chuẩn của AgCl', value: kspT.toExponential(3), unit: 'dimensionless', basis: 'COMPUTED', assumptionsVi: 'Hiệu chỉnh theo van ’t Hoff từ Ksp(298.15 K) = 1.77×10⁻¹⁰.' },
        {
          key: 'regime',
          symbol: 'Trạng thái',
          nameVi: 'So sánh nhiệt động Q_sp vs K_sp',
          value: regime === 'supersaturated' ? 'Q_sp > K_sp (Thuận lợi kết tủa)' : regime === 'equilibrium' ? 'Q_sp ≈ K_sp (Cân bằng bão hòa)' : 'Q_sp < K_sp (Chưa bão hòa, không kết tủa)',
          unit: '—',
          basis: 'COMPUTED',
          assumptionsVi: 'Điều kiện Qsp > Ksp chỉ cho biết chiều thuận lợi nhiệt động, không cho tốc độ tạo mầm.',
        },
        { key: 'agcl_precip', symbol: 'n(AgCl)↓', nameVi: 'Lượng kết tủa AgCl(s) hình thành', value: xPrecip >= 0.001 ? xPrecip.toFixed(4) : xPrecip.toExponential(2), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: `Khối lượng ≈ ${precipMassG.toFixed(3)} g/L.` },
        { key: 'ag_eq', symbol: '[Ag⁺]_eq', nameVi: 'Nồng độ Ag⁺ cân bằng còn lại', value: agEq >= 0.001 ? agEq.toFixed(4) : agEq.toExponential(2), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Thỏa mãn [Ag⁺]_eq·[Cl⁻]_eq = Ksp (khi có kết tủa).' }
      );

      // Chart: Precipitate AgCl (mol/L) vs initial [Cl-] at fixed [Ag+]0
      const pts = [];
      const maxCl = Math.max(cAg0 * 2.0, cCl0 * 1.4, 0.02);
      for (let i = 0; i <= 35; i++) {
        const clTest = (i / 35) * maxCl;
        let xp = 0;
        if (cAg0 * clTest > kspT) {
          const xm = Math.min(cAg0, clTest);
          xp = solveNonlinearScalarBracketed(0, xm, xm * 0.98, (x) => ({
            f: (cAg0 - x) * (clTest - x) - kspT,
            df: -(cAg0 + clTest - 2 * x),
          })).root;
        }
        pts.push({ x: clTest, y: xp });
      }
      charts.push({
        id: 'chart_agcl_precip',
        title: 'Lượng kết tủa AgCl(s) theo nồng độ [Cl⁻]₀ ban đầu',
        subtitle: `[Ag⁺]₀ cố định = ${cAg0.toFixed(3)} M · T = ${tempK.toFixed(1)} K (Ksp = ${kspT.toExponential(2)})`,
        xLabel: '[Cl⁻]₀ ban đầu',
        xUnit: 'mol·L⁻¹',
        yLabel: 'Kết tủa AgCl(s)',
        yUnit: 'mol·L⁻¹',
        modelBasis: 'NUMERICAL_MODEL',
        series: [{ id: 's_agcl', label: 'n(AgCl) kết tủa', colorHex: '#F8FAFC', style: 'solid', sourceTag: 'NUMERICAL', points: pts }],
        markers: [{ id: 'm_cur', x: cCl0, y: xPrecip, label: `${xPrecip.toFixed(4)} M↓`, colorHex: '#22D3EE' }],
        referenceLines: [{ axis: 'x', value: cAg0, label: 'Tỷ lệ 1:1 ([Cl⁻]=[Ag⁺]₀)', colorHex: '#F59E0B' }],
      });

      const chargeErr = Math.abs(agEq - clEq - (cAg0 - cCl0));
      const massErr = Math.abs((agEq + xPrecip) - cAg0) + Math.abs((clEq + xPrecip) - cCl0);
      diagnostics = {
        solverName: 'Newton–Raphson + Chia đôi chặn nghiệm (Cân bằng Ksp)',
        methodUsed: sol.methodUsed,
        converged: sol.converged,
        iterations: sol.iterations,
        residualError: sol.residual,
        massConservationError: massErr,
        chargeConservationError: chargeErr,
        nonNegativeConcentrations: agEq >= 0 && clEq >= 0 && xPrecip >= 0,
        notesVi: [`Tỷ số Q_sp / K_sp = ${ratio.toExponential(2)}.`],
      };

      const maxPossible = Math.min(cAg0, cCl0);
      visualHints = {
        ...visualHints,
        precipitateVisible: regime === 'supersaturated' && xPrecip > 1e-8,
        precipitateFraction: regime === 'supersaturated' ? Math.min(1, 0.25 + 0.75 * (xPrecip / Math.max(1e-6, maxPossible))) : 0,
        precipitateColorHex: '#F8FAFC',
        solutionColorHex: regime === 'supersaturated' ? '#CBD5E1' : '#38BDF8',
        solutionOpacity: regime === 'supersaturated' ? 0.34 : 0.22,
        saturationRegime: regime,
        highlightProgressFraction: regime === 'supersaturated' ? 0.85 : 0.2,
      };
    } else {
      // C-005: NaCl(s) <=> Na+(aq) + Cl-(aq) dissolution & hydration
      const cAdded = Math.max(0.05, Number(rawParams.concAddedNaClM ?? 2.0));
      // Saturation solubility s(298.15K) ≈ 6.14 M; gentle T dependence (ΔH_sol = +3.88 kJ/mol)
      const sSat = 6.14 * Math.exp((-3880 / (2 * R_GAS)) * (1 / tempK - 1 / 298.15));
      const dissolvedM = Math.min(cAdded, sSat);
      const undissolvedSolidM = Math.max(0, cAdded - sSat);
      const qDiss = dissolvedM * dissolvedM;
      const kspApparent = sSat * sSat;
      const regime: 'unsaturated' | 'equilibrium' | 'supersaturated' =
        undissolvedSolidM > 1e-4 ? 'supersaturated' : Math.abs(cAdded - sSat) < 0.05 ? 'equilibrium' : 'unsaturated';

      outputs.push(
        { key: 'na_aq', symbol: '[Na⁺]_aq', nameVi: 'Nồng độ Na⁺(aq) hòa tan', value: dissolvedM.toFixed(3), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Bị chặn bởi độ tan bão hòa s(T).' },
        { key: 'cl_aq', symbol: '[Cl⁻]_aq', nameVi: 'Nồng độ Cl⁻(aq) hòa tan', value: dissolvedM.toFixed(3), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Trung hòa điện [Na⁺] = [Cl⁻].' },
        { key: 'sat_s', symbol: 's_bão hòa(T)', nameVi: 'Độ tan bão hòa của NaCl', value: sSat.toFixed(3), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: '≈ 359 g/L ở 298.15 K; tăng nhẹ khi tăng nhiệt độ.' },
        { key: 'undissolved', symbol: 'NaCl(s) dư', nameVi: 'Lượng tinh thể rắn chưa tan', value: undissolvedSolidM.toFixed(3), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Chỉ tồn tại khi lượng thêm vào vượt độ bão hòa.' },
        { key: 'process_nature', symbol: 'Bản chất', nameVi: 'Phân loại tương tác', value: 'Hòa tan vật lý & Hiđrat hóa ion', unit: '—', basis: 'REFERENCE', assumptionsVi: 'Không tạo chất hóa học mới; bảo toàn cấu trúc ion Na⁺ và Cl⁻.' }
      );

      const solPts = [];
      for (let i = 0; i <= 25; i++) {
        const tC = 273.15 + (i / 25) * 100;
        const sT = 6.14 * Math.exp((-3880 / (2 * R_GAS)) * (1 / tC - 1 / 298.15));
        solPts.push({ x: tC, y: sT });
      }
      charts.push({
        id: 'chart_nacl_solubility',
        title: 'Đường bão hòa hòa tan NaCl(s) theo nhiệt độ',
        subtitle: `Q_tạm thời / K_bão hòa = ${(qDiss / kspApparent).toFixed(2)} · ΔH_sol = +3.88 kJ/mol`,
        xLabel: 'Nhiệt độ',
        xUnit: 'K',
        yLabel: 'Độ tan bão hòa s(T)',
        yUnit: 'mol·L⁻¹',
        modelBasis: 'ANALYTICAL_MODEL',
        series: [{ id: 's_sat', label: 'Độ tan NaCl(T)', colorHex: '#38BDF8', style: 'solid', sourceTag: 'ANALYTICAL', points: solPts }],
        markers: [{ id: 'm_cur', x: tempK, y: dissolvedM, label: `Tan ${dissolvedM.toFixed(2)} M`, colorHex: '#34D399' }],
      });

      diagnostics = {
        solverName: 'Mô hình Hòa tan – Bão hòa ion (P3/P4)',
        methodUsed: 'Temperature-Dependent Saturation Solver',
        converged: true,
        iterations: 1,
        residualError: 0,
        massConservationError: Math.abs(dissolvedM + undissolvedSolidM - cAdded),
        chargeConservationError: 0,
        nonNegativeConcentrations: true,
        notesVi: [
          undissolvedSolidM > 0
            ? 'Dung dịch đạt bão hòa; tinh thể NaCl(s) dư cân bằng động với Na⁺(aq) và Cl⁻(aq).'
            : 'Dung dịch chưa bão hòa; toàn bộ tinh thể đã phân tán thành ion có vỏ hiđrat hóa.',
        ],
      };

      visualHints = {
        ...visualHints,
        precipitateVisible: undissolvedSolidM > 0.01,
        precipitateFraction: undissolvedSolidM > 0.01 ? Math.min(0.85, undissolvedSolidM / 4) : 0,
        precipitateColorHex: '#E2E8F0',
        saturationRegime: regime,
        highlightProgressFraction: dissolvedM / Math.max(0.1, cAdded),
      };
    }
  }

  // =======================================================================
  // BRANCH C · OXIDATION–REDUCTION MODULE (C-004 Fe + Cu2+ -> Fe2+ + Cu)
  // =======================================================================
  else if (moduleId === 'mod_03_redox') {
    const cCu0 = Math.max(1e-4, Number(rawParams.concCu2M ?? 0.2));
    const cFe2Init = Math.max(1e-6, Number(rawParams.concFe2M ?? 1e-4));
    const nFeSolidMol = Math.max(0.01, Number(rawParams.molFeSolid ?? 0.5));
    const e0Cell = 0.78; // +0.34 - (-0.44) V
    const nElectrons = 2;

    const qInit = cFe2Init / cCu0;
    const eNernstInit = e0Cell - ((R_GAS * tempK) / (nElectrons * FARADAY)) * Math.log(qInit);
    const kEq = Math.exp((nElectrons * FARADAY * e0Cell) / (R_GAS * tempK));
    // Limiting reagent for 1 L solution
    const xReact = Math.min(cCu0, nFeSolidMol);
    // Equilibrium [Cu2+] ~ ([Fe2+]_init + xReact) / kEq (nearly 0)
    const cuEq = (cFe2Init + xReact) / (1 + kEq);
    const fe2Eq = cFe2Init + (cCu0 - cuEq);
    const deltaGkj = (-nElectrons * FARADAY * eNernstInit) / 1000;
    const copperDepositedG = Math.min(xReact, cCu0 - cuEq) * 63.546;

    outputs.push(
      { key: 'e0_cell', symbol: 'ΔE°', nameVi: 'Suất điện động chuẩn (298 K)', value: `+${e0Cell.toFixed(2)}`, unit: 'V', basis: 'REFERENCE', assumptionsVi: 'E°(Cu²⁺/Cu) = +0.34 V; E°(Fe²⁺/Fe) = -0.44 V.' },
      { key: 'e_nernst', symbol: 'E_Nernst', nameVi: 'Thế điện hóa ban đầu (Nernst)', value: `+${eNernstInit.toFixed(4)}`, unit: 'V', basis: 'COMPUTED', assumptionsVi: `Tính theo hoạt độ lý tưởng Q = ${qInit.toExponential(2)}.` },
      { key: 'delta_g', symbol: 'ΔG', nameVi: 'Năng lượng tự do Gibbs phản ứng', value: deltaGkj.toFixed(2), unit: 'kJ·mol⁻¹', basis: 'COMPUTED', assumptionsVi: 'ΔG = -nFE < 0 khẳng định phản ứng tự diễn biến.' },
      { key: 'cu_mass', symbol: 'm(Cu) tạo', nameVi: 'Khối lượng Cu(s) bám bề mặt (trên 1 L)', value: copperDepositedG.toFixed(3), unit: 'g', basis: 'COMPUTED', assumptionsVi: `Tính theo chất giới hạn (n_e⁻ trao đổi = ${(2 * Math.min(xReact, cCu0 - cuEq)).toFixed(3)} mol e⁻).` },
      { key: 'fe2_final', symbol: '[Fe²⁺]_cuối', nameVi: 'Nồng độ ion Fe²⁺ sau phản ứng', value: fe2Eq.toFixed(4), unit: 'mol·L⁻¹', basis: 'COMPUTED', assumptionsVi: 'Tổng điện tích dương dung dịch 2[Cu²⁺]+2[Fe²⁺] bảo toàn.' }
    );

    // Chart: Nernst Potential E vs log10([Fe2+]/[Cu2+])
    const nernstPts = [];
    for (let i = 0; i <= 32; i++) {
      const logQ = -5 + (i / 32) * 32; // -5 to +27
      const qVal = Math.pow(10, logQ);
      const eVal = e0Cell - ((R_GAS * tempK) / (nElectrons * FARADAY)) * Math.log(qVal);
      nernstPts.push({ x: logQ, y: eVal });
    }
    charts.push({
      id: 'chart_nernst',
      title: 'Thế điện hóa Nernst E theo tỷ số nồng độ log₁₀([Fe²⁺]/[Cu²⁺])',
      subtitle: `T = ${tempK.toFixed(1)} K · ΔE° = +0.78 V · n = 2e⁻`,
      xLabel: 'log₁₀([Fe²⁺] / [Cu²⁺])',
      xUnit: 'decade',
      yLabel: 'Thế tế bào E',
      yUnit: 'V',
      modelBasis: 'ANALYTICAL_MODEL',
      series: [{ id: 's_nernst', label: 'E(Q) Nernst', colorHex: '#38BDF8', style: 'solid', sourceTag: 'ANALYTICAL', points: nernstPts }],
      markers: [{ id: 'm_cur', x: Math.log10(qInit), y: eNernstInit, label: `Ban đầu (${eNernstInit.toFixed(2)} V)`, colorHex: '#34D399' }],
      referenceLines: [{ axis: 'y', value: 0, label: 'Cân bằng E = 0 V', colorHex: '#F59E0B' }],
    });

    const chargeErr = Math.abs(2 * (cuEq + fe2Eq) - 2 * (cCu0 + cFe2Init));
    diagnostics = {
      solverName: 'Phương trình Nernst & Kế toán Electron (P4)',
      methodUsed: 'Analytical Nernst + Half-Reaction Electron Balance',
      converged: true,
      iterations: 1,
      residualError: 0,
      massConservationError: Math.abs((cuEq + Math.min(xReact, cCu0 - cuEq)) - cCu0),
      chargeConservationError: chargeErr,
      nonNegativeConcentrations: cuEq >= 0 && fe2Eq >= 0,
      notesVi: ['Số electron Fe nhường = số electron Cu²⁺ nhận = 2e⁻ trên mỗi mol phản ứng.'],
    };

    const fracDone = Math.min(1, xReact / cCu0);
    visualHints = {
      ...visualHints,
      solutionColorHex: fracDone > 0.7 ? '#6EE7B7' : '#38BDF8',
      solutionOpacity: 0.42 - 0.12 * fracDone,
      precipitateVisible: copperDepositedG > 0.01,
      precipitateFraction: Math.min(1, 0.2 + 0.8 * fracDone),
      precipitateColorHex: '#D97706',
      highlightProgressFraction: fracDone,
    };
  }

  // =======================================================================
  // BRANCH D · KINETICS & CHEMICAL EQUILIBRIUM (RK45 + ARRHENIUS + ENERGY)
  // Also handles C-008 in Molecular Interaction mode, and C-002 dynamic ionization!
  // =======================================================================
  else if (reaction.reactionId === 'C-002') {
    // Dynamic reversible weak-acid ionization: CH3COOH + H2O <=> CH3COO- + H3O+
    const cHA0 = Math.max(0.01, Number(rawParams.concAM ?? 0.1));
    const cA0Init = Math.max(0, Number(rawParams.concPM ?? 0.0));
    const cH0Init = Math.max(0, Number(rawParams.concWM ?? 0.0));
    const tMaxSec = Math.max(10, Math.min(3600, Number(rawParams.timeHorizonSec ?? 600)));

    const dH_J = -400; // C-002 enthalpy -0.4 kJ/mol
    const kaT = 1.75e-5 * Math.exp((-dH_J / R_GAS) * (1 / tempK - 1 / 298.15));
    // Scaled educational relaxation rate keeping kf / kr = Ka(T) exact without µs-scale stiffness
    const kfDyn = 0.0005 * Math.exp((-18000 / R_GAS) * (1 / tempK - 1 / 298.15));
    const krDyn = kfDyn / Math.max(1e-12, kaT);

    const rkAcid = integrateDormandPrinceRK45({
      t0: 0,
      tEnd: tMaxSec,
      y0: [cHA0, cA0Init, cH0Init],
      maxSteps: 8000,
      sampleCount: 64,
      rhs: (_t, y) => {
        const [ha, aMinus, h3o] = y;
        const net = kfDyn * ha - krDyn * aMinus * h3o;
        return [-net, net, net];
      },
      rhsInto: (_t, y, out) => {
        const net = kfDyn * y[0] - krDyn * y[1] * y[2];
        out[0] = -net;
        out[1] = net;
        out[2] = net;
      },
    });

    const lastState = rkAcid.states[rkAcid.states.length - 1];
    const [haEnd, aEnd, hEnd] = lastState;

    const xiMin = -Math.min(cA0Init, cH0Init);
    const xiMax = cHA0;
    const solEq = solveNonlinearScalarBracketed(xiMin, xiMax, 0.01 * xiMax, (xi) => {
      const ha = cHA0 - xi;
      const aM = cA0Init + xi;
      const h3o = cH0Init + xi;
      return {
        f: aM * h3o - kaT * ha,
        df: aM + h3o + kaT,
      };
    });
    const aEq = cA0Init + solEq.root;
    const hEq = Math.max(1e-12, cH0Init + solEq.root);
    const alphaEndPct = (Math.max(0, aEnd - cA0Init) / cHA0) * 100;
    const alphaEqPct = (Math.max(0, aEq - cA0Init) / cHA0) * 100;
    const massErr = Math.abs((haEnd + aEnd) - (cHA0 + cA0Init));
    const chargeErr = Math.abs((hEnd - aEnd) - (cH0Init - cA0Init));
    const phEnd = -Math.log10(Math.max(1e-12, hEnd));

    outputs.push(
      {
        key: 'kf_arrhenius',
        symbol: 'k_f(T)',
        nameVi: 'Hằng số tốc độ thuận mô hình (tỷ lệ Ka)',
        value: kfDyn.toExponential(3),
        unit: 's⁻¹',
        basis: 'APPROXIMATE',
        assumptionsVi:
          'Tốc độ thư giãn quy chuẩn về thang giây (k_f/k_r = Ka(T) chính xác; thực tế trao đổi proton trong nước diễn ra cỡ µs–ns).',
      },
      {
        key: 'yield_final',
        symbol: `α(t=${tMaxSec}s)`,
        nameVi: 'Độ điện li động học tại cuối mô phỏng',
        value: alphaEndPct.toFixed(3),
        unit: '%',
        basis: 'COMPUTED',
        assumptionsVi: `Tích phân bằng Dormand–Prince RK45 (${rkAcid.stepsAccepted} bước chấp nhận), tiến tới α_eq = ${alphaEqPct.toFixed(3)}%.`,
      },
      {
        key: 'kc_vs_q',
        symbol: 'pH / Ka(T)',
        nameVi: 'pH cuối quỹ đạo & hằng số axit Ka(T)',
        value: `${phEnd.toFixed(3)} / ${kaT.toExponential(2)}`,
        unit: 'pH / M',
        basis: 'COMPUTED',
        assumptionsVi: `Cân bằng CH₃COOH + H₂O ⇌ CH₃COO⁻ + H₃O⁺ tại T = ${tempK.toFixed(1)} K.`,
      },
      {
        key: 'ea_compare',
        symbol: '[CH₃COO⁻]_eq / ΔH°',
        nameVi: 'Nồng độ cân bằng CH₃COO⁻ & Enthalpy',
        value: `${aEq.toExponential(3)} M / -0.4`,
        unit: 'M / kJ·mol⁻¹',
        basis: 'COMPUTED',
        assumptionsVi: 'Giải chính xác Ka bằng Newton–Raphson + chia đôi chặn nghiệm.',
      }
    );

    charts.push({
      id: 'chart_kinetics_rk45',
      title: 'Động học điện li thuận nghịch CH₃COOH + H₂O ⇌ CH₃COO⁻ + H₃O⁺ (RK45)',
      subtitle: `T = ${tempK.toFixed(1)} K · [CH₃COOH]₀ = ${cHA0.toFixed(2)} M · Ka(T) = ${kaT.toExponential(2)}`,
      xLabel: 'Thời gian thư giãn mô hình',
      xUnit: 's',
      yLabel: 'Nồng độ phân tử / ion',
      yUnit: 'mol·L⁻¹',
      modelBasis: 'NUMERICAL_MODEL',
      series: [
        {
          id: 's_ch3cooh',
          label: '[CH₃COOH] (Axit chưa phân li)',
          colorHex: '#38BDF8',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: rkAcid.times.map((t, idx) => ({ x: t, y: rkAcid.states[idx][0] })),
        },
        {
          id: 's_ch3coo',
          label: '[CH₃COO⁻] (Bazơ liên hợp)',
          colorHex: '#34D399',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: rkAcid.times.map((t, idx) => ({ x: t, y: rkAcid.states[idx][1] })),
        },
        {
          id: 's_h3o',
          label: '[H₃O⁺] (Ion hiđroni)',
          colorHex: '#F59E0B',
          style: 'dashed',
          sourceTag: 'NUMERICAL',
          points: rkAcid.times.map((t, idx) => ({ x: t, y: rkAcid.states[idx][2] })),
        },
      ],
      referenceLines: [
        { axis: 'y', value: aEq, label: `[CH₃COO⁻]_eq = ${aEq.toExponential(2)} M`, colorHex: '#A78BFA' },
      ],
    });

    diagnostics = {
      solverName: 'Dormand–Prince RK45 (Động học điện li C-002) + Newton–Raphson (Ka)',
      methodUsed: `RK45 (${rkAcid.stepsAccepted} chấp nhận, ${rkAcid.stepsRejected} bước lặp loại)`,
      converged: rkAcid.converged && solEq.converged,
      iterations: rkAcid.stepsAccepted + solEq.iterations,
      rejectedSteps: rkAcid.stepsRejected,
      residualError: Math.max(rkAcid.maxEstimatedError, solEq.residual),
      massConservationError: massErr,
      chargeConservationError: chargeErr,
      nonNegativeConcentrations: rkAcid.nonNegative,
      notesVi: [
        `Bảo toàn axetat |[CH₃COOH]+[CH₃COO⁻]-c₀| = ${massErr.toExponential(2)} M; bảo toàn điện tích = ${chargeErr.toExponential(2)} M.`,
        `Nghiệm cân bằng pH_eq = ${(-Math.log10(hEq)).toFixed(3)}, [CH₃COO⁻]_eq = ${aEq.toExponential(3)} M.`,
      ],
    };

    visualHints = {
      ...visualHints,
      phValue: phEnd,
      highlightProgressFraction: Math.min(1, Math.max(0.1, alphaEndPct / Math.max(1e-6, alphaEqPct || 1))),
    };
  } else {
    const kineticOrder = String(rawParams.kineticOrder ?? 'reversible_ester');
    const cA0 = Math.max(0.05, Number(rawParams.concAM ?? 1.0));
    const cB0 = Math.max(0.05, Number(rawParams.concBM ?? 1.0));
    const cP0 = Math.max(0, Number(rawParams.concPM ?? 0.0));
    const cW0 = Math.max(0, Number(rawParams.concWM ?? 0.0));
    const catalystOn = String(rawParams.catalystActive ?? 'on') === 'on';
    const tMaxSec = Math.max(10, Math.min(3600, Number(rawParams.timeHorizonSec ?? 600)));

    const eaUncatJ = 78000;
    const eaCatJ = 52000;
    const activeEaJ = catalystOn ? eaCatJ : eaUncatJ;
    const arrA = 1.5e8; // L mol^-1 s^-1 scaled so catalyzed vs uncatalyzed curves separate clearly over 60-1200s
    const kfUncat = arrA * Math.exp(-eaUncatJ / (R_GAS * tempK));
    const kfCat = arrA * Math.exp(-eaCatJ / (R_GAS * tempK));
    const kfActive = catalystOn ? kfCat : kfUncat;

    // Thermodynamic Kc for C-008: ΔH° = -3.5 kJ/mol, Kc(333 K) = 4.0
    const dH_J = -3500;
    const kcT = 4.0 * Math.exp((-dH_J / R_GAS) * (1 / tempK - 1 / 333.15));

    const runTrajectory = (kForward: number) => {
      const kReverse = kForward / Math.max(1e-6, kcT);
      return integrateDormandPrinceRK45({
        t0: 0,
        tEnd: tMaxSec,
        y0: [cA0, cB0, cP0, cW0],
        sampleCount: 64,
        rhs: (_t, y) => {
          const [a, b, p, w] = y;
          if (kineticOrder === 'order_0') {
            const rate = a > 1e-9 ? kForward * 0.1 : 0;
            return [-rate, 0, rate, 0];
          }
          if (kineticOrder === 'order_1') {
            const rate = kForward * a;
            return [-rate, 0, rate, 0];
          }
          if (kineticOrder === 'order_2') {
            const rate = kForward * a * b;
            return [-rate, -rate, rate, rate];
          }
          const rF = kForward * a * b;
          const rR = kReverse * p * w;
          const net = rF - rR;
          return [-net, -net, net, net];
        },
        rhsInto: (_t, y, out) => {
          const a = y[0];
          const b = y[1];
          const p = y[2];
          const w = y[3];
          if (kineticOrder === 'order_0') {
            const rate = a > 1e-9 ? kForward * 0.1 : 0;
            out[0] = -rate;
            out[1] = 0;
            out[2] = rate;
            out[3] = 0;
            return;
          }
          if (kineticOrder === 'order_1') {
            const rate = kForward * a;
            out[0] = -rate;
            out[1] = 0;
            out[2] = rate;
            out[3] = 0;
            return;
          }
          if (kineticOrder === 'order_2') {
            const rate = kForward * a * b;
            out[0] = -rate;
            out[1] = -rate;
            out[2] = rate;
            out[3] = rate;
            return;
          }
          const net = kForward * a * b - kReverse * p * w;
          out[0] = -net;
          out[1] = -net;
          out[2] = net;
          out[3] = net;
        },
      });
    };

    const rkActive = runTrajectory(kfActive);
    const rkUncat = catalystOn ? runTrajectory(kfUncat) : rkActive;
    const lastState = rkActive.states[rkActive.states.length - 1];
    const [aEnd, bEnd, pEnd, wEnd] = lastState;

    // Exact algebraic equilibrium for reversible A + B <=> P + W using Newton–Raphson
    let aEq = 0, bEq = 0, pEq = pEnd, eqSolIter = 1, eqRes = 0;
    if (kineticOrder === 'reversible_ester') {
      const xiMin = -Math.min(cP0, cW0);
      const xiMax = Math.min(cA0, cB0);
      const solEq = solveNonlinearScalarBracketed(xiMin, xiMax, 0.5 * xiMax, (xi) => {
        const a = cA0 - xi;
        const b = cB0 - xi;
        const p = cP0 + xi;
        const w = cW0 + xi;
        // (p*w) - Kc * (a*b) = 0
        const f = p * w - kcT * a * b;
        const df = p + w + kcT * (a + b);
        return { f, df };
      });
      aEq = cA0 - solEq.root;
      bEq = cB0 - solEq.root;
      pEq = cP0 + solEq.root;
      eqSolIter = solEq.iterations;
      eqRes = solEq.residual;
    }

    const qEnd = aEnd * bEnd > 1e-12 ? (pEnd * wEnd) / (aEnd * bEnd) : Infinity;
    const yieldPct = (Math.max(0, pEnd - cP0) / Math.min(cA0, cB0)) * 100;
    const eqYieldPct = kineticOrder === 'reversible_ester' ? (Math.max(0, pEq - cP0) / Math.min(cA0, cB0)) * 100 : 100;
    const massTotal0 = cA0 + cP0;
    const massTotalEnd = aEnd + pEnd;
    const secondOrderLike = kineticOrder === 'order_2' || kineticOrder === 'reversible_ester';
    const massErr = Math.max(
      Math.abs(massTotalEnd - massTotal0),
      secondOrderLike ? Math.abs((bEnd + pEnd) - (cB0 + cP0)) : 0,
      secondOrderLike ? Math.abs((wEnd - pEnd) - (cW0 - cP0)) : 0
    );

    outputs.push(
      {
        key: 'kf_arrhenius',
        symbol: 'k_f(T)',
        nameVi: catalystOn ? 'Hằng số tốc độ (Có xúc tác)' : 'Hằng số tốc độ (Không xúc tác)',
        value: kfActive >= 0.01 ? kfActive.toFixed(4) : kfActive.toExponential(3),
        unit: kineticOrder === 'order_1' || kineticOrder === 'order_0' ? 's⁻¹' : 'L·mol⁻¹·s⁻¹',
        basis: 'COMPUTED',
        assumptionsVi: `Arrhenius: k = A·exp(-Ea/RT) với Ea = ${(activeEaJ / 1000).toFixed(1)} kJ/mol.`,
      },
      {
        key: 'yield_final',
        symbol: `H(t=${tMaxSec}s)`,
        nameVi: 'Hiệu suất chuyển hóa tại cuối mô phỏng',
        value: yieldPct.toFixed(2),
        unit: '%',
        basis: 'COMPUTED',
        assumptionsVi: `Tích phân bằng Dormand–Prince RK45 (${rkActive.stepsAccepted} bước chấp nhận).`,
      },
      {
        key: 'kc_vs_q',
        symbol: kineticOrder === 'reversible_ester' ? 'Q / K_c' : '[A]_cuối',
        nameVi: kineticOrder === 'reversible_ester' ? 'Thương số phản ứng cuối vs Kc' : 'Nồng độ chất phản ứng còn lại',
        value:
          kineticOrder === 'reversible_ester'
            ? `${Number.isFinite(qEnd) ? qEnd.toFixed(3) : '∞'} / ${kcT.toFixed(3)}`
            : aEnd.toFixed(4),
        unit: kineticOrder === 'reversible_ester' ? '—' : 'mol·L⁻¹',
        basis: 'COMPUTED',
        assumptionsVi:
          kineticOrder === 'reversible_ester'
            ? `Cân bằng nhiệt động đạt hiệu suất ${eqYieldPct.toFixed(2)}% (xúc tác không đổi Kc).`
            : 'Phản ứng một chiều tiến dần về 0.',
      },
      {
        key: 'ea_compare',
        symbol: 'Ea / ΔH°',
        nameVi: 'Năng lượng hoạt hóa vs Enthalpy',
        value: `${(activeEaJ / 1000).toFixed(1)} / ${(dH_J / 1000).toFixed(1)}`,
        unit: 'kJ·mol⁻¹',
        basis: 'APPROXIMATE',
        assumptionsVi: 'Xúc tác H₂SO₄ hạ Ea từ 78.0 xuống 52.0 kJ/mol, giữ nguyên ΔH° = -3.5 kJ/mol.',
      }
    );

    // Chart 1: Concentration vs Time (RK45) comparing catalyzed vs uncatalyzed product
    charts.push({
      id: 'chart_kinetics_rk45',
      title: 'Diễn biến nồng độ theo thời gian (Bộ giải ODE Dormand–Prince RK45)',
      subtitle: `T = ${tempK.toFixed(1)} K · Xúc tác: ${catalystOn ? 'BẬT (Ea=52 kJ/mol)' : 'TẮT (Ea=78 kJ/mol)'}`,
      xLabel: 'Thời gian phản ứng',
      xUnit: 's',
      yLabel: 'Nồng độ',
      yUnit: 'mol·L⁻¹',
      modelBasis: 'NUMERICAL_MODEL',
      series: [
        {
          id: 's_reactant_a',
          label: '[Axit] (Chất đầu)',
          colorHex: '#38BDF8',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: rkActive.times.map((t, idx) => ({ x: t, y: rkActive.states[idx][0] })),
        },
        {
          id: 's_prod_active',
          label: catalystOn ? '[Este] (Có xúc tác)' : '[Este] (Không xúc tác)',
          colorHex: '#34D399',
          style: 'solid',
          sourceTag: 'NUMERICAL',
          points: rkActive.times.map((t, idx) => ({ x: t, y: rkActive.states[idx][2] })),
        },
        ...(catalystOn
          ? [
              {
                id: 's_prod_uncat',
                label: '[Este] đối chứng (Không xúc tác)',
                colorHex: '#F59E0B',
                style: 'dashed' as const,
                sourceTag: 'NUMERICAL' as const,
                points: rkUncat.times.map((t, idx) => ({ x: t, y: rkUncat.states[idx][2] })),
              },
            ]
          : []),
      ],
      referenceLines:
        kineticOrder === 'reversible_ester'
          ? [{ axis: 'y', value: pEq, label: `[Este]_eq = ${pEq.toFixed(3)} M`, colorHex: '#A78BFA' }]
          : undefined,
    });

    // Chart 2: Reaction Coordinate Energy Profile (Ea_uncat vs Ea_cat vs ΔH°)
    const buildBarrier = (eaKj: number, dHKj: number) => {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const xi = i / 40;
        // Smooth asymmetric Eckart-like conceptual reaction coordinate barrier matching exact endpoints (0 and dH) and peak Ea
        const base = dHKj * (3 * xi * xi - 2 * xi * xi * xi);
        const barrier = (eaKj - Math.max(0, dHKj) * 0.5) * Math.pow(Math.sin(Math.PI * xi), 2);
        pts.push({ x: xi, y: base + barrier });
      }
      return pts;
    };

    charts.push({
      id: 'chart_energy_profile',
      title: 'Giản đồ Năng lượng Tọa độ Phản ứng (Ea vs ΔrH°)',
      subtitle: 'Biểu diễn khái niệm đường cong tọa độ phản ứng; đỉnh Ea và mức ΔH° gắn với bộ tham số mô hình.',
      xLabel: 'Tọa độ phản ứng (ξ)',
      xUnit: 'tiến trình',
      yLabel: 'Thế năng tương đối',
      yUnit: 'kJ·mol⁻¹',
      modelBasis: 'CONCEPTUAL_MODEL',
      series: [
        {
          id: 's_ea_uncat',
          label: 'Không xúc tác (Ea = 78 kJ/mol)',
          colorHex: '#F59E0B',
          style: catalystOn ? 'dashed' : 'solid',
          sourceTag: 'CONCEPTUAL',
          points: buildBarrier(78.0, -3.5),
        },
        {
          id: 's_ea_cat',
          label: 'Có xúc tác H₂SO₄ (Ea = 52 kJ/mol)',
          colorHex: '#22D3EE',
          style: catalystOn ? 'solid' : 'dashed',
          sourceTag: 'CONCEPTUAL',
          points: buildBarrier(52.0, -3.5),
        },
      ],
      referenceLines: [
        { axis: 'y', value: 0, label: 'Chất đầu (0 kJ/mol)', colorHex: '#94A3B8' },
        { axis: 'y', value: -3.5, label: 'Sản phẩm (ΔH° = -3.5 kJ/mol)', colorHex: '#34D399' },
      ],
    });

    diagnostics = {
      solverName: 'Dormand–Prince RK45 (ODE) + Newton–Raphson (Cân bằng Kc)',
      methodUsed: `RK45 (${rkActive.stepsAccepted} chấp nhận, ${rkActive.stepsRejected} bước lặp loại)`,
      converged: rkActive.converged,
      iterations: rkActive.stepsAccepted + eqSolIter,
      rejectedSteps: rkActive.stepsRejected,
      residualError: Math.max(rkActive.maxEstimatedError, eqRes),
      massConservationError: massErr,
      chargeConservationError: 0,
      nonNegativeConcentrations: rkActive.nonNegative,
      notesVi: [
        `Sai số cục bộ RK45 tối đa chuẩn hóa = ${rkActive.maxEstimatedError.toExponential(2)}.`,
        kineticOrder === 'reversible_ester'
          ? `Khi cân bằng: [Axit]=${aEq.toFixed(3)} M, [Ancol]=${bEq.toFixed(3)} M, [Este]=${pEq.toFixed(3)} M (Kc = ${kcT.toFixed(2)}).`
          : 'Mô hình động học một chiều đang chạy theo bậc đã chọn.',
      ],
    };

    visualHints = {
      ...visualHints,
      catalystActive: catalystOn,
      highlightProgressFraction: Math.min(1, Math.max(0.08, yieldPct / 100)),
    };
  }

  const validationReport = validateChemicalReactionModel(reaction, diagnostics);
  const computeDurationMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart;

  return {
    moduleId,
    reactionId: reaction.reactionId,
    paramsHash,
    computedAtMs: Date.now(),
    computeDurationMs,
    adapterKind: reaction.adapterKind,
    validationStatus: reaction.validationStatus,
    activeEquationText: reaction.equations.netIonicEquation || reaction.equations.molecularEquation,
    outputs,
    charts,
    solverDiagnostics: diagnostics,
    validationReport,
    observations,
    assumptionsVi,
    limitationsVi,
    visualHints,
  };
}
