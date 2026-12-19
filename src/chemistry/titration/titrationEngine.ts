export type TitrationPresetId =
  | 'hcl_naoh'
  | 'ch3cooh_naoh'
  | 'h2c2o4_naoh'
  | 'h3po4_naoh'
  | 'nh3_hcl'
  | 'na2co3_hcl';

export type IndicatorId =
  | 'phenolphthalein'
  | 'bromothymol_blue'
  | 'methyl_orange'
  | 'litmus'
  | 'universal';

export type TitrationRegion =
  | 'strong_acid'
  | 'weak_acid'
  | 'buffer'
  | 'equivalence'
  | 'excess_base'
  | 'excess_acid'
  | 'weak_base';

export interface BilingualLabel {
  vi: string;
  en: string;
}

export interface TitrationPreset {
  id: TitrationPresetId;
  title: BilingualLabel;
  equation: string;
  analyteFormula: string;
  analyteName: BilingualLabel;
  analyteKind: 'strong_acid' | 'weak_acid' | 'strong_base' | 'weak_base';
  /** For acids: acid dissociation pKa values ascending. For weak_base/polybasic salt: conjugate acid pKa values ascending. */
  pKas: number[];
  /** Number of titratable protons (acids) or proton-accepting sites (bases). */
  equivCount: number;
  titrantFormula: 'NaOH' | 'HCl';
  titrantKind: 'strong_base' | 'strong_acid';
  defaultAnalyteMolarity: number;
  defaultAnalyteVolMl: number;
  defaultTitrantMolarity: number;
  recommendedIndicator: IndicatorId;
  speciesLabels: string[];
  notes: BilingualLabel;
}

export interface IndicatorDef {
  id: IndicatorId;
  name: BilingualLabel;
  pKIn: number;
  range: [number, number];
  acidColorHex: string;
  midColorHex: string;
  baseColorHex: string;
  acidDesc: BilingualLabel;
  midDesc: BilingualLabel;
  baseDesc: BilingualLabel;
}

export interface TitrationParams {
  presetId: TitrationPresetId;
  analyteMolarity: number;
  analyteVolMl: number;
  titrantMolarity: number;
  indicatorId: IndicatorId;
  /** Optional custom pKa1 override for monoprotic exploration */
  customPka1?: number;
}

export interface TitrationSnapshot {
  volumeMl: number;
  totalVolMl: number;
  pH: number;
  pOH: number;
  hConc: number;
  ohConc: number;
  alphas: number[];
  dpHdV: number;
  d2pHdV2: number;
  solutionHex: string;
  colorDesc: BilingualLabel;
  region: TitrationRegion;
  regionLabel: BilingualLabel;
  nearestEqVolMl: number;
  deltaFromEqMl: number;
}

export interface EquivalencePointInfo {
  index: number;
  volumeMl: number;
  pH: number;
  halfVolumeMl: number;
  halfPH: number;
  targetPka: number | null;
}

export interface TitrationCurveResult {
  params: TitrationParams;
  preset: TitrationPreset;
  indicator: IndicatorDef;
  effectivePKas: number[];
  maxVolMl: number;
  points: TitrationSnapshot[];
  equivalencePoints: EquivalencePointInfo[];
  indicatorEndpointVolMl: number | null;
  indicatorErrorMl: number | null;
  indicatorErrorPct: number | null;
  bufferWindows: Array<{ vStart: number; vEnd: number; pKa: number; pHMin: number; pHMax: number }>;
}

export const KW_25C = 1e-14;

export const TITRATION_INDICATORS: IndicatorDef[] = [
  {
    id: 'phenolphthalein',
    name: { vi: 'Phenolphthalein', en: 'Phenolphthalein' },
    pKIn: 9.1,
    range: [8.2, 10.0],
    acidColorHex: '#DCEEF8',
    midColorHex: '#F3B6D4',
    baseColorHex: '#E11D84',
    acidDesc: { vi: 'Không màu (trong suốt)', en: 'Colorless (clear)' },
    midDesc: { vi: 'Hồng phớt (chuyển màu)', en: 'Faint pink (transition)' },
    baseDesc: { vi: 'Hồng tím đậm', en: 'Deep magenta' },
  },
  {
    id: 'bromothymol_blue',
    name: { vi: 'Xanh Bromothymol', en: 'Bromothymol Blue' },
    pKIn: 7.0,
    range: [6.0, 7.6],
    acidColorHex: '#EAB308',
    midColorHex: '#22C55E',
    baseColorHex: '#2563EB',
    acidDesc: { vi: 'Vàng', en: 'Yellow' },
    midDesc: { vi: 'Xanh lục (trung tính)', en: 'Green (neutral zone)' },
    baseDesc: { vi: 'Xanh dương đậm', en: 'Deep blue' },
  },
  {
    id: 'methyl_orange',
    name: { vi: 'Da cam Methyl', en: 'Methyl Orange' },
    pKIn: 3.7,
    range: [3.1, 4.4],
    acidColorHex: '#EF4444',
    midColorHex: '#F97316',
    baseColorHex: '#FACC15',
    acidDesc: { vi: 'Đỏ cam', en: 'Red' },
    midDesc: { vi: 'Cam (chuyển màu)', en: 'Orange (transition)' },
    baseDesc: { vi: 'Vàng', en: 'Yellow' },
  },
  {
    id: 'litmus',
    name: { vi: 'Quỳ tím', en: 'Litmus' },
    pKIn: 6.8,
    range: [5.0, 8.0],
    acidColorHex: '#E11D48',
    midColorHex: '#9333EA',
    baseColorHex: '#2563EB',
    acidDesc: { vi: 'Đỏ hồng', en: 'Red' },
    midDesc: { vi: 'Tím (chuyển màu)', en: 'Purple (transition)' },
    baseDesc: { vi: 'Xanh lam', en: 'Blue' },
  },
  {
    id: 'universal',
    name: { vi: 'Chỉ thị vạn năng (pH 1–14)', en: 'Universal Indicator (pH 1–14)' },
    pKIn: 7.0,
    range: [1.0, 14.0],
    acidColorHex: '#DC2626',
    midColorHex: '#22C55E',
    baseColorHex: '#4F46E5',
    acidDesc: { vi: 'Đỏ / cam (acid)', en: 'Red / orange (acidic)' },
    midDesc: { vi: 'Xanh lục (trung tính)', en: 'Green (neutral)' },
    baseDesc: { vi: 'Xanh dương / tím (base)', en: 'Blue / violet (basic)' },
  },
];

export const TITRATION_PRESETS: TitrationPreset[] = [
  {
    id: 'hcl_naoh',
    title: { vi: 'HCl + NaOH (Mạnh – Mạnh)', en: 'HCl + NaOH (Strong – Strong)' },
    equation: 'HCl + NaOH → NaCl + H₂O',
    analyteFormula: 'HCl',
    analyteName: { vi: 'Acid clohidric', en: 'Hydrochloric acid' },
    analyteKind: 'strong_acid',
    pKas: [],
    equivCount: 1,
    titrantFormula: 'NaOH',
    titrantKind: 'strong_base',
    defaultAnalyteMolarity: 0.1,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'bromothymol_blue',
    speciesLabels: ['H⁺ (free)', 'Cl⁻'],
    notes: {
      vi: 'Bước nhảy pH rộng (~3.3 → 10.7) quanh điểm tương đương chính xác pH = 7.00.',
      en: 'Wide pH jump (~3.3 → 10.7) centered exactly at pH = 7.00 at equivalence.',
    },
  },
  {
    id: 'ch3cooh_naoh',
    title: { vi: 'CH₃COOH + NaOH (Yếu – Mạnh)', en: 'CH₃COOH + NaOH (Weak – Strong)' },
    equation: 'CH₃COOH + NaOH ⇌ CH₃COONa + H₂O',
    analyteFormula: 'CH₃COOH',
    analyteName: { vi: 'Acid axetic', en: 'Acetic acid' },
    analyteKind: 'weak_acid',
    pKas: [4.76],
    equivCount: 1,
    titrantFormula: 'NaOH',
    titrantKind: 'strong_base',
    defaultAnalyteMolarity: 0.1,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'phenolphthalein',
    speciesLabels: ['CH₃COOH', 'CH₃COO⁻'],
    notes: {
      vi: 'Xuất hiện vùng đệm quanh pH ≈ pKa = 4.76 tại nửa điểm tương đương; điểm tương đương kiềm nhẹ (pH ≈ 8.72).',
      en: 'Forms a buffer plateau around pH ≈ pKa = 4.76 at half-equivalence; basic equivalence point (pH ≈ 8.72).',
    },
  },
  {
    id: 'h2c2o4_naoh',
    title: { vi: 'H₂C₂O₄ + NaOH (Hai nấc)', en: 'H₂C₂O₄ + NaOH (Diprotic)' },
    equation: 'H₂C₂O₄ + 2NaOH ⇌ Na₂C₂O₄ + 2H₂O',
    analyteFormula: 'H₂C₂O₄',
    analyteName: { vi: 'Acid oxalic', en: 'Oxalic acid' },
    analyteKind: 'weak_acid',
    pKas: [1.25, 4.27],
    equivCount: 2,
    titrantFormula: 'NaOH',
    titrantKind: 'strong_base',
    defaultAnalyteMolarity: 0.08,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'phenolphthalein',
    speciesLabels: ['H₂C₂O₄', 'HC₂O₄⁻', 'C₂O₄²⁻'],
    notes: {
      vi: 'Hai bước phân ly pKa1 = 1.25 và pKa2 = 4.27; nấc thứ nhất khá thoai thoải, bước nhảy rõ rệt nhất ở Veq2.',
      en: 'Two dissociations (pKa1 = 1.25, pKa2 = 4.27); the sharpest inflection occurs at the second equivalence point.',
    },
  },
  {
    id: 'h3po4_naoh',
    title: { vi: 'H₃PO₄ + NaOH (Ba nấc)', en: 'H₃PO₄ + NaOH (Triprotic)' },
    equation: 'H₃PO₄ + 3NaOH ⇌ Na₃PO₄ + 3H₂O',
    analyteFormula: 'H₃PO₄',
    analyteName: { vi: 'Acid photphoric', en: 'Phosphoric acid' },
    analyteKind: 'weak_acid',
    pKas: [2.16, 7.21, 12.32],
    equivCount: 3,
    titrantFormula: 'NaOH',
    titrantKind: 'strong_base',
    defaultAnalyteMolarity: 0.06,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'phenolphthalein',
    speciesLabels: ['H₃PO₄', 'H₂PO₄⁻', 'HPO₄²⁻', 'PO₄³⁻'],
    notes: {
      vi: 'Quan sát rõ hai bước nhảy đầu (H₂PO₄⁻ tại pH ≈ 4.7 và HPO₄²⁻ tại pH ≈ 9.7); nấc 3 bị che bởi nước.',
      en: 'Shows two distinct jumps (H₂PO₄⁻ near pH 4.7 and HPO₄²⁻ near pH 9.7); the 3rd jump flattens in water.',
    },
  },
  {
    id: 'nh3_hcl',
    title: { vi: 'NH₃ + HCl (Base yếu – Acid mạnh)', en: 'NH₃ + HCl (Weak Base – Strong Acid)' },
    equation: 'NH₃ + HCl ⇌ NH₄Cl',
    analyteFormula: 'NH₃',
    analyteName: { vi: 'Amoniac', en: 'Ammonia' },
    analyteKind: 'weak_base',
    pKas: [9.25], // conjugate acid NH4+
    equivCount: 1,
    titrantFormula: 'HCl',
    titrantKind: 'strong_acid',
    defaultAnalyteMolarity: 0.1,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'methyl_orange',
    speciesLabels: ['NH₄⁺', 'NH₃'],
    notes: {
      vi: 'Đường cong đi xuống từ vùng kiềm (~11.1) qua vùng đệm NH₃/NH₄⁺ (pH = 9.25); điểm tương đương acid nhẹ (~5.28).',
      en: 'Descends from alkaline (~11.1) across the NH₃/NH₄⁺ buffer (pH = 9.25) to an acidic equivalence point (~5.28).',
    },
  },
  {
    id: 'na2co3_hcl',
    title: { vi: 'Na₂CO₃ + HCl (Đa base – Hai nấc)', en: 'Na₂CO₃ + HCl (Dibasic Salt)' },
    equation: 'Na₂CO₃ + 2HCl ⇌ 2NaCl + H₂O + CO₂',
    analyteFormula: 'Na₂CO₃',
    analyteName: { vi: 'Natri cacbonat', en: 'Sodium carbonate' },
    analyteKind: 'weak_base',
    pKas: [6.35, 10.33], // conjugate acid H2CO3 / HCO3-
    equivCount: 2,
    titrantFormula: 'HCl',
    titrantKind: 'strong_acid',
    defaultAnalyteMolarity: 0.06,
    defaultAnalyteVolMl: 25,
    defaultTitrantMolarity: 0.1,
    recommendedIndicator: 'methyl_orange',
    speciesLabels: ['H₂CO₃', 'HCO₃⁻', 'CO₃²⁻'],
    notes: {
      vi: 'Chuẩn độ 2 nấc rõ nét: Phenolphthalein bắt điểm Veq1 (HCO₃⁻, pH ≈ 8.34), Da cam Methyl bắt Veq2 (H₂CO₃, pH ≈ 3.8).',
      en: 'Two clear steps: Phenolphthalein signals Veq1 (HCO₃⁻, pH ≈ 8.34) while Methyl Orange signals Veq2 (H₂CO₃, pH ≈ 3.8).',
    },
  },
];

export function getPresetById(id: TitrationPresetId): TitrationPreset {
  return TITRATION_PRESETS.find((p) => p.id === id) ?? TITRATION_PRESETS[0];
}

export function getIndicatorById(id: IndicatorId): IndicatorDef {
  return TITRATION_INDICATORS.find((i) => i.id === id) ?? TITRATION_INDICATORS[0];
}

/**
 * Numerically stable fractional composition alpha_0..alpha_n for a polyprotic system H_nA.
 * `alpha[0]` is fully protonated H_nA, `alpha[n]` is fully deprotonated A^{n-}.
 */
export function computeAlphas(pH: number, pKas: number[]): number[] {
  const n = pKas.length;
  if (n === 0) return [1];

  // log10(term_j) relative to term_0: sum_{k=1..j} (pH - pKa_k)
  const logs = new Array<number>(n + 1);
  logs[0] = 0;
  let maxLog = 0;
  for (let j = 1; j <= n; j++) {
    const val = logs[j - 1] + (pH - pKas[j - 1]);
    logs[j] = val;
    if (val > maxLog) maxLog = val;
  }

  const weights = new Array<number>(n + 1);
  let sum = 0;
  for (let j = 0; j <= n; j++) {
    const w = Math.pow(10, Math.max(-300, logs[j] - maxLog));
    weights[j] = w;
    sum += w;
  }

  if (sum <= 0 || !Number.isFinite(sum)) {
    const out = new Array<number>(n + 1).fill(0);
    out[pH > pKas[n - 1] ? n : 0] = 1;
    return out;
  }

  return weights.map((w) => w / sum);
}

/**
 * Exact charge balance residual F(pH) = [H+] - [OH-] + [positive spectator/species] - [negative spectator/species].
 * Strictly decreasing monotonically in pH so bracketed bisection is guaranteed to converge to the unique physical root.
 */
export function chargeBalanceResidual(
  pH: number,
  preset: TitrationPreset,
  effectivePKas: number[],
  analyteMolarity: number,
  analyteVolMl: number,
  titrantMolarity: number,
  addedVolMl: number
): number {
  const totalVol = Math.max(1e-9, analyteVolMl + addedVolMl);
  const cA = (analyteMolarity * analyteVolMl) / totalVol; // formal analyte conc after dilution
  const cT = (titrantMolarity * addedVolMl) / totalVol; // formal titrant conc after dilution

  const h = Math.pow(10, -pH);
  const oh = KW_25C / h;

  if (preset.analyteKind === 'strong_acid') {
    // [H+] - [OH-] + [Na+] - [Cl-] = 0
    return h - oh + cT - cA;
  }

  if (preset.analyteKind === 'weak_acid') {
    // Polyprotic acid H_nA titrated with strong base (NaOH):
    // [H+] - [OH-] + [Na+] - cA * sum_{j=1..n} (j * alpha_j) = 0
    const alphas = computeAlphas(pH, effectivePKas);
    let nBar = 0;
    for (let j = 1; j < alphas.length; j++) {
      nBar += j * alphas[j];
    }
    return h - oh + cT - cA * nBar;
  }

  if (preset.analyteKind === 'weak_base') {
    // Weak base or polybasic salt B / A^{n-} with conjugate acid H_nA, titrated with strong acid (HCl):
    // Let n = equivCount.
    // Charge balance: [H+] - [OH-] - [Cl-] + cA * sum_{j=0..n-1} ((n - j) * alpha_j) = 0
    // Check:
    // - NH3 (n=1): [H+] - [OH-] - [Cl-] + [NH4+] = 0
    // - Na2CO3 (n=2): [Na+] = 2*cA; [Na+] + [H+] = [OH-] + [Cl-] + [HCO3-] + 2*[CO3^2-]
    //   => [H+] - [OH-] - [Cl-] + cA*(2*a0 + a1) = 0
    const n = effectivePKas.length;
    const alphas = computeAlphas(pH, effectivePKas);
    let posAvg = 0;
    for (let j = 0; j < n; j++) {
      posAvg += (n - j) * alphas[j];
    }
    return h - oh - cT + cA * posAvg;
  }

  // Fallback strong base titrated with strong acid
  return h - oh - cT + cA;
}

/**
 * Solves exact pH at a given titrant volume V (mL) using bracketed bisection.
 * Converges within < 1e-7 pH units across all concentrations and polyprotic steps.
 */
export function solveExactPH(
  preset: TitrationPreset,
  effectivePKas: number[],
  analyteMolarity: number,
  analyteVolMl: number,
  titrantMolarity: number,
  addedVolMl: number
): number {
  let lo = -1.5;
  let hi = 15.5;
  let fLo = chargeBalanceResidual(lo, preset, effectivePKas, analyteMolarity, analyteVolMl, titrantMolarity, addedVolMl);
  let fHi = chargeBalanceResidual(hi, preset, effectivePKas, analyteMolarity, analyteVolMl, titrantMolarity, addedVolMl);

  if (fLo <= 0) return lo;
  if (fHi >= 0) return hi;

  for (let i = 0; i < 64; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = chargeBalanceResidual(mid, preset, effectivePKas, analyteMolarity, analyteVolMl, titrantMolarity, addedVolMl);
    if (Math.abs(fMid) < 1e-15 || hi - lo < 1e-7) {
      return Math.max(0, Math.min(14, mid));
    }
    if (fMid > 0) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
      fHi = fMid;
    }
  }
  return Math.max(0, Math.min(14, 0.5 * (lo + hi)));
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

const UNIVERSAL_STOPS: Array<[number, string]> = [
  [1, '#DC2626'],
  [2.5, '#EA580C'],
  [4.5, '#F59E0B'],
  [6.0, '#A3E635'],
  [7.0, '#16A34A'],
  [8.5, '#0D9488'],
  [10.0, '#2563EB'],
  [12.0, '#4F46E5'],
  [14.0, '#7E22CE'],
];

export function evaluateIndicatorColor(
  pH: number,
  indicator: IndicatorDef
): { hex: string; desc: BilingualLabel } {
  if (indicator.id === 'universal') {
    const clamped = Math.max(1, Math.min(14, pH));
    for (let i = 0; i < UNIVERSAL_STOPS.length - 1; i++) {
      const [p0, c0] = UNIVERSAL_STOPS[i];
      const [p1, c1] = UNIVERSAL_STOPS[i + 1];
      if (clamped <= p1) {
        const hex = lerpHex(c0, c1, (clamped - p0) / Math.max(1e-6, p1 - p0));
        const desc =
          clamped < 5.5
            ? indicator.acidDesc
            : clamped <= 8.2
              ? indicator.midDesc
              : indicator.baseDesc;
        return { hex, desc };
      }
    }
    return { hex: UNIVERSAL_STOPS[UNIVERSAL_STOPS.length - 1][1], desc: indicator.baseDesc };
  }

  // Exact acid-base indicator equilibrium fraction fBase = [In-] / ([HIn] + [In-])
  const ratio = Math.pow(10, Math.max(-10, Math.min(10, pH - indicator.pKIn)));
  const fBase = ratio / (1 + ratio);

  let hex: string;
  if (fBase < 0.5) {
    hex = lerpHex(indicator.acidColorHex, indicator.midColorHex, fBase * 2);
  } else {
    hex = lerpHex(indicator.midColorHex, indicator.baseColorHex, (fBase - 0.5) * 2);
  }

  const [rLo, rHi] = indicator.range;
  const desc = pH < rLo ? indicator.acidDesc : pH > rHi ? indicator.baseDesc : indicator.midDesc;
  return { hex, desc };
}

function classifyRegion(
  volumeMl: number,
  pH: number,
  preset: TitrationPreset,
  eqPoints: EquivalencePointInfo[],
  bufferWindows: Array<{ vStart: number; vEnd: number }>
): { region: TitrationRegion; label: BilingualLabel } {
  const nearestEq = eqPoints.reduce(
    (best, cur) =>
      Math.abs(cur.volumeMl - volumeMl) < Math.abs(best.volumeMl - volumeMl) ? cur : best,
    eqPoints[0]
  );

  if (nearestEq && Math.abs(volumeMl - nearestEq.volumeMl) <= Math.max(0.2, nearestEq.volumeMl * 0.015)) {
    return {
      region: 'equivalence',
      label: {
        vi: `◆ Điểm tương đương ${nearestEq.index}`,
        en: `◆ Equivalence Point ${nearestEq.index}`,
      },
    };
  }

  for (const bw of bufferWindows) {
    if (volumeMl >= bw.vStart && volumeMl <= bw.vEnd) {
      return {
        region: 'buffer',
        label: { vi: '≈ Vùng đệm (pH ≈ pKa ± 1)', en: '≈ Buffer Region (pH ≈ pKa ± 1)' },
      };
    }
  }

  const lastEqVol = eqPoints[eqPoints.length - 1]?.volumeMl ?? 0;
  if (preset.titrantKind === 'strong_base') {
    if (volumeMl > lastEqVol) {
      return {
        region: 'excess_base',
        label: { vi: '▲ Dư dung dịch chuẩn (Base)', en: '▲ Excess Titrant (Base)' },
      };
    }
    return {
      region: preset.analyteKind === 'strong_acid' ? 'strong_acid' : 'weak_acid',
      label:
        preset.analyteKind === 'strong_acid'
          ? { vi: '● Acid mạnh chiếm ưu thế', en: '● Strongly Acidic' }
          : { vi: '● Môi trường acid (acid yếu)', en: '● Acidic (Weak Acid)' },
    };
  } else {
    if (volumeMl > lastEqVol) {
      return {
        region: 'excess_acid',
        label: { vi: '▼ Dư dung dịch chuẩn (Acid)', en: '▼ Excess Titrant (Acid)' },
      };
    }
    return {
      region: 'weak_base',
      label:
        pH > 10.5
          ? { vi: '● Base mạnh / Kiềm cao', en: '● Strongly Alkaline' }
          : { vi: '● Môi trường base', en: '● Alkaline Region' },
    };
  }
}

export function getEffectivePKas(params: TitrationParams): number[] {
  const preset = getPresetById(params.presetId);
  if (
    params.customPka1 !== undefined &&
    preset.pKas.length === 1 &&
    Number.isFinite(params.customPka1)
  ) {
    return [Math.max(0.5, Math.min(13.0, params.customPka1))];
  }
  return preset.pKas;
}

export function evaluateTitrationAtVolume(
  params: TitrationParams,
  volumeMl: number,
  precomputedEqPoints?: EquivalencePointInfo[],
  precomputedBuffers?: Array<{ vStart: number; vEnd: number; pKa: number; pHMin: number; pHMax: number }>
): TitrationSnapshot {
  const preset = getPresetById(params.presetId);
  const indicator = getIndicatorById(params.indicatorId);
  const effectivePKas = getEffectivePKas(params);

  const v = Math.max(0, volumeMl);
  const pH = solveExactPH(
    preset,
    effectivePKas,
    params.analyteMolarity,
    params.analyteVolMl,
    params.titrantMolarity,
    v
  );

  const eps = 0.02;
  const vLo = Math.max(0, v - eps);
  const vHi = v + eps;
  const pHLo = solveExactPH(
    preset,
    effectivePKas,
    params.analyteMolarity,
    params.analyteVolMl,
    params.titrantMolarity,
    vLo
  );
  const pHHi = solveExactPH(
    preset,
    effectivePKas,
    params.analyteMolarity,
    params.analyteVolMl,
    params.titrantMolarity,
    vHi
  );
  const dpHdV = (pHHi - pHLo) / Math.max(1e-6, vHi - vLo);
  const d2pHdV2 = v > eps ? (pHHi - 2 * pH + pHLo) / (eps * eps) : 0;

  const alphas =
    preset.analyteKind === 'strong_acid'
      ? [1, 1]
      : computeAlphas(pH, effectivePKas);

  const eqStepMl = (params.analyteMolarity * params.analyteVolMl) / Math.max(1e-9, params.titrantMolarity);
  const eqPoints =
    precomputedEqPoints ??
    Array.from({ length: preset.equivCount }, (_, idx) => {
      const vol = eqStepMl * (idx + 1);
      const halfVol = eqStepMl * (idx + 0.5);
      return {
        index: idx + 1,
        volumeMl: vol,
        pH: solveExactPH(preset, effectivePKas, params.analyteMolarity, params.analyteVolMl, params.titrantMolarity, vol),
        halfVolumeMl: halfVol,
        halfPH: solveExactPH(preset, effectivePKas, params.analyteMolarity, params.analyteVolMl, params.titrantMolarity, halfVol),
        targetPka:
          effectivePKas.length > 0
            ? preset.analyteKind === 'weak_base'
              ? effectivePKas[effectivePKas.length - 1 - idx] ?? null
              : effectivePKas[idx] ?? null
            : null,
      };
    });

  const buffers = precomputedBuffers ?? [];
  const { region, label } = classifyRegion(v, pH, preset, eqPoints, buffers);
  const { hex, desc } = evaluateIndicatorColor(pH, indicator);

  const nearestEq = eqPoints.reduce(
    (best, cur) => (Math.abs(cur.volumeMl - v) < Math.abs(best.volumeMl - v) ? cur : best),
    eqPoints[0]
  );

  const hConc = Math.pow(10, -pH);
  const ohConc = KW_25C / Math.max(1e-30, hConc);

  return {
    volumeMl: v,
    totalVolMl: params.analyteVolMl + v,
    pH,
    pOH: 14 - pH,
    hConc,
    ohConc,
    alphas,
    dpHdV,
    d2pHdV2,
    solutionHex: hex,
    colorDesc: desc,
    region,
    regionLabel: label,
    nearestEqVolMl: nearestEq?.volumeMl ?? 0,
    deltaFromEqMl: v - (nearestEq?.volumeMl ?? 0),
  };
}

export function generateTitrationCurve(params: TitrationParams): TitrationCurveResult {
  const preset = getPresetById(params.presetId);
  const indicator = getIndicatorById(params.indicatorId);
  const effectivePKas = getEffectivePKas(params);

  const eqStepMl = (params.analyteMolarity * params.analyteVolMl) / Math.max(1e-9, params.titrantMolarity);
  const lastEqVol = eqStepMl * preset.equivCount;
  const maxVolMl = Math.max(10, Math.ceil(lastEqVol * 1.45));

  const equivalencePoints: EquivalencePointInfo[] = Array.from({ length: preset.equivCount }, (_, idx) => {
    const vol = eqStepMl * (idx + 1);
    const halfVol = eqStepMl * (idx + 0.5);
    return {
      index: idx + 1,
      volumeMl: vol,
      pH: solveExactPH(preset, effectivePKas, params.analyteMolarity, params.analyteVolMl, params.titrantMolarity, vol),
      halfVolumeMl: halfVol,
      halfPH: solveExactPH(preset, effectivePKas, params.analyteMolarity, params.analyteVolMl, params.titrantMolarity, halfVol),
      targetPka:
        effectivePKas.length > 0
          ? preset.analyteKind === 'weak_base'
            ? effectivePKas[effectivePKas.length - 1 - idx] ?? null
            : effectivePKas[idx] ?? null
          : null,
    };
  });

  // Buffer zones: region around each half-equivalence point where fraction stays within ~10%..90% (pKa ± 1)
  const bufferWindows: Array<{ vStart: number; vEnd: number; pKa: number; pHMin: number; pHMax: number }> = [];
  if (preset.analyteKind !== 'strong_acid' && effectivePKas.length > 0) {
    for (let i = 0; i < equivalencePoints.length; i++) {
      const eq = equivalencePoints[i];
      if (eq.targetPka === null) continue;
      const vStart = eqStepMl * (i + 0.15);
      const vEnd = eqStepMl * (i + 0.85);
      bufferWindows.push({
        vStart,
        vEnd,
        pKa: eq.targetPka,
        pHMin: eq.targetPka - 0.8,
        pHMax: eq.targetPka + 0.8,
      });
    }
  }

  // Adaptive sampling grid: fine steps around every equivalence point for crisp vertical inflections
  const volSet = new Set<number>();
  const baseSteps = 140;
  for (let i = 0; i <= baseSteps; i++) {
    volSet.add(Number(((i / baseSteps) * maxVolMl).toFixed(4)));
  }
  for (const eq of equivalencePoints) {
    for (let k = -24; k <= 24; k++) {
      const vv = eq.volumeMl + k * Math.max(0.025, eqStepMl * 0.008);
      if (vv >= 0 && vv <= maxVolMl) {
        volSet.add(Number(vv.toFixed(4)));
      }
    }
    volSet.add(Number(eq.volumeMl.toFixed(4)));
    volSet.add(Number(eq.halfVolumeMl.toFixed(4)));
  }

  const sortedVols = Array.from(volSet).sort((a, b) => a - b);
  const points = sortedVols.map((v) =>
    evaluateTitrationAtVolume(params, v, equivalencePoints, bufferWindows)
  );

  // Locate indicator endpoint volume (where curve crosses indicator pKIn)
  let indicatorEndpointVolMl: number | null = null;
  if (indicator.id !== 'universal') {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const da = a.pH - indicator.pKIn;
      const db = b.pH - indicator.pKIn;
      if (da === 0) {
        indicatorEndpointVolMl = a.volumeMl;
        break;
      }
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const frac = Math.abs(da) / Math.max(1e-9, Math.abs(da - db));
        indicatorEndpointVolMl = a.volumeMl + frac * (b.volumeMl - a.volumeMl);
        break;
      }
    }
  }

  let indicatorErrorMl: number | null = null;
  let indicatorErrorPct: number | null = null;
  if (indicatorEndpointVolMl !== null && equivalencePoints.length > 0) {
    const closest = equivalencePoints.reduce((best, cur) =>
      Math.abs(cur.volumeMl - indicatorEndpointVolMl!) <
      Math.abs(best.volumeMl - indicatorEndpointVolMl!)
        ? cur
        : best
    );
    indicatorErrorMl = indicatorEndpointVolMl - closest.volumeMl;
    indicatorErrorPct = closest.volumeMl > 0 ? (indicatorErrorMl / closest.volumeMl) * 100 : 0;
  }

  return {
    params,
    preset,
    indicator,
    effectivePKas,
    maxVolMl,
    points,
    equivalencePoints,
    indicatorEndpointVolMl,
    indicatorErrorMl,
    indicatorErrorPct,
    bufferWindows,
  };
}

export function buildTitrationCsv(curve: TitrationCurveResult): string {
  const header = [
    'Volume_mL',
    'TotalVolume_mL',
    'pH',
    'pOH',
    'dpH_dV',
    ...curve.preset.speciesLabels.map((lbl, idx) => `alpha_${idx}_${lbl.replace(/[^a-zA-Z0-9]/g, '')}`),
    'Region',
  ];
  const rows = curve.points.map((pt) => {
    const alphaCols = curve.preset.speciesLabels.map((_, idx) =>
      (pt.alphas[idx] ?? 0).toFixed(4)
    );
    return [
      pt.volumeMl.toFixed(3),
      pt.totalVolMl.toFixed(3),
      pt.pH.toFixed(4),
      pt.pOH.toFixed(4),
      pt.dpHdV.toFixed(4),
      ...alphaCols,
      pt.region,
    ].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}
