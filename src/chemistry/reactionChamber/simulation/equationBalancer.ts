import {
  type ParsedChemicalEquation,
  type ParsedEquationSideTerm,
  parseChemicalEquationString,
  parseChemicalFormulaScientific,
} from '../formulaParser.ts';
import type { PhysicalPhase } from '../types.ts';

// ============================================================================
// Exact Rational (BigInt) Linear Algebra for Stoichiometric Matrix Balancing
// ============================================================================

interface Frac {
  n: bigint;
  d: bigint;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function lcmBig(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const g = gcdBig(a, b);
  return (a / g) * b;
}

function frac(n: bigint, d = 1n): Frac {
  if (n === 0n) return { n: 0n, d: 1n };
  let nn = n;
  let dd = d;
  if (dd < 0n) {
    nn = -nn;
    dd = -dd;
  }
  const g = gcdBig(nn, dd);
  return { n: nn / g, d: dd / g };
}

const F_ZERO: Frac = { n: 0n, d: 1n };
const F_ONE: Frac = { n: 1n, d: 1n };

function fSub(a: Frac, b: Frac): Frac {
  return frac(a.n * b.d - b.n * a.d, a.d * b.d);
}

function fMul(a: Frac, b: Frac): Frac {
  return frac(a.n * b.n, a.d * b.d);
}

function fDiv(a: Frac, b: Frac): Frac {
  return frac(a.n * b.d, a.d * b.n);
}

function solveNullSpace(matrix: Frac[][]): Frac[][] {
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;
  if (cols === 0) return [];

  const m = matrix.map((r) => r.map((v) => ({ ...v })));
  const pivotCols: number[] = [];
  let r = 0;

  for (let c = 0; c < cols && r < rows; c++) {
    let piv = -1;
    for (let i = r; i < rows; i++) {
      if (m[i][c].n !== 0n) {
        piv = i;
        break;
      }
    }
    if (piv === -1) continue;

    if (piv !== r) {
      const tmp = m[r];
      m[r] = m[piv];
      m[piv] = tmp;
    }

    const pv = m[r][c];
    for (let j = c; j < cols; j++) {
      m[r][j] = fDiv(m[r][j], pv);
    }

    for (let i = 0; i < rows; i++) {
      if (i !== r && m[i][c].n !== 0n) {
        const factor = m[i][c];
        for (let j = c; j < cols; j++) {
          m[i][j] = fSub(m[i][j], fMul(factor, m[r][j]));
        }
      }
    }

    pivotCols.push(c);
    r++;
  }

  const pivotSet = new Set(pivotCols);
  const freeCols: number[] = [];
  for (let c = 0; c < cols; c++) {
    if (!pivotSet.has(c)) freeCols.push(c);
  }

  const basis: Frac[][] = [];
  for (const fc of freeCols) {
    const vec: Frac[] = Array.from({ length: cols }, () => F_ZERO);
    vec[fc] = F_ONE;
    for (let rowIdx = 0; rowIdx < pivotCols.length; rowIdx++) {
      const pc = pivotCols[rowIdx];
      const v = m[rowIdx][fc];
      vec[pc] = frac(-v.n, v.d);
    }
    basis.push(vec);
  }

  return basis;
}

function normalizePositiveIntegerVector(vec: Frac[]): number[] | null {
  if (vec.length === 0) return null;
  let commonDen = 1n;
  for (const f of vec) {
    commonDen = lcmBig(commonDen, f.d);
  }
  const ints = vec.map((f) => (f.n * commonDen) / f.d);
  const firstNonZero = ints.find((v) => v !== 0n);
  if (firstNonZero === undefined) return null;
  const sign = firstNonZero < 0n ? -1n : 1n;
  const signed = ints.map((v) => v * sign);
  if (signed.some((v) => v <= 0n)) return null;

  let g = signed[0];
  for (let i = 1; i < signed.length; i++) {
    g = gcdBig(g, signed[i]);
  }
  const reduced = signed.map((v) => Number(v / g));
  if (reduced.some((v) => !Number.isFinite(v) || v <= 0 || v > 500)) {
    return null;
  }
  return reduced;
}

// ============================================================================
// Formatting Helpers (Unicode Subscripts/Superscripts)
// ============================================================================

const SUB_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
const SUP_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '₈', '₉'];

export function formatFormulaUnicode(formulaWithoutPhase: string): string {
  // Split optional ^charge at the end
  const caretIdx = formulaWithoutPhase.indexOf('^');
  let body = formulaWithoutPhase;
  let chargeStr = '';
  if (caretIdx !== -1) {
    body = formulaWithoutPhase.slice(0, caretIdx);
    chargeStr = formulaWithoutPhase.slice(caretIdx + 1);
  } else if (/[+-]$/.test(formulaWithoutPhase)) {
    body = formulaWithoutPhase.slice(0, -1);
    chargeStr = formulaWithoutPhase.slice(-1);
  }

  const prettyBody = body.replace(/(?<=[A-Za-z)\]])(\d+)/g, (digits) =>
    digits
      .split('')
      .map((d) => SUB_DIGITS[Number(d)] ?? d)
      .join('')
  );

  const prettyCharge = chargeStr
    .replace(/\d/g, (d) => SUP_DIGITS[Number(d)] ?? d)
    .replace(/\+/g, '⁺')
    .replace(/-/g, '⁻');

  return `${prettyBody}${prettyCharge}`;
}

export function formatSpeciesDisplay(
  coeff: number,
  formulaWithoutPhase: string,
  phase: PhysicalPhase
): string {
  const c = coeff > 1 ? `${coeff}` : '';
  const ph = phase !== 'unknown' ? `(${phase})` : '';
  return `${c}${formatFormulaUnicode(formulaWithoutPhase)}${ph}`;
}

// ============================================================================
// Chemical Knowledge Tables (Electrolytes, Precipitates, Gases, Ion Colors)
// ============================================================================

export type ReactionFamily =
  | 'ACID_BASE_IONIZATION'
  | 'NEUTRALIZATION'
  | 'PRECIPITATION'
  | 'GAS_EVOLUTION'
  | 'REDOX_DISPLACEMENT'
  | 'REDOX_ELECTRON_TRANSFER'
  | 'DECOMPOSITION'
  | 'COMBINATION'
  | 'COMPLEXATION'
  | 'ORGANIC_REACTION'
  | 'GENERAL_EXCHANGE';

export interface PrecipitateMeta {
  colorLabelVi: string;
  colorLabelEn: string;
  rgba: [number, number, number, number];
}

export const PRECIPITATE_COLORS: Record<string, PrecipitateMeta> = {
  AgCl: { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [241, 245, 249, 0.92] },
  AgBr: { colorLabelVi: 'Vàng nhạt', colorLabelEn: 'Pale yellow', rgba: [254, 243, 199, 0.9] },
  AgI: { colorLabelVi: 'Vàng đậm', colorLabelEn: 'Yellow', rgba: [250, 204, 21, 0.9] },
  BaSO4: { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [248, 250, 252, 0.94] },
  PbSO4: { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [248, 250, 252, 0.92] },
  CaCO3: { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [241, 245, 249, 0.92] },
  BaCO3: { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [241, 245, 249, 0.92] },
  'Cu(OH)2': { colorLabelVi: 'Xanh lam', colorLabelEn: 'Sky blue', rgba: [56, 189, 248, 0.9] },
  'Fe(OH)3': { colorLabelVi: 'Nâu đỏ', colorLabelEn: 'Reddish-brown', rgba: [180, 83, 9, 0.92] },
  'Fe(OH)2': { colorLabelVi: 'Trắng xanh', colorLabelEn: 'Pale green-white', rgba: [167, 243, 208, 0.88] },
  'Al(OH)3': { colorLabelVi: 'Keo trắng', colorLabelEn: 'White gelatinous', rgba: [226, 232, 240, 0.86] },
  'Zn(OH)2': { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [226, 232, 240, 0.86] },
  'Mg(OH)2': { colorLabelVi: 'Trắng', colorLabelEn: 'White', rgba: [241, 245, 249, 0.9] },
  CuS: { colorLabelVi: 'Đen', colorLabelEn: 'Black', rgba: [30, 41, 59, 0.94] },
  PbS: { colorLabelVi: 'Đen', colorLabelEn: 'Black', rgba: [30, 41, 59, 0.94] },
  Ag2S: { colorLabelVi: 'Đen', colorLabelEn: 'Black', rgba: [30, 41, 59, 0.94] },
  FeS: { colorLabelVi: 'Đen', colorLabelEn: 'Black', rgba: [51, 65, 85, 0.92] },
  PbI2: { colorLabelVi: 'Vàng rực', colorLabelEn: 'Golden yellow', rgba: [250, 204, 21, 0.94] },
  Ag2CrO4: { colorLabelVi: 'Đỏ gạch', colorLabelEn: 'Brick red', rgba: [220, 38, 38, 0.9] },
};

export const GAS_SPECIES = new Set([
  'H2', 'O2', 'N2', 'CO2', 'SO2', 'H2S', 'NH3', 'Cl2', 'NO2', 'NO', 'CH4', 'C2H4', 'C2H2', 'CO',
]);

export interface SolutionColorMeta {
  nameVi: string;
  nameEn: string;
  rgba: [number, number, number, number];
}

export const AQUEOUS_COLOR_SPECIES: Record<string, SolutionColorMeta> = {
  'Cu^2+': { nameVi: 'Dung dịch xanh lam (Cu²⁺)', nameEn: 'Blue aqueous Cu²⁺ solution', rgba: [56, 189, 248, 0.24] },
  CuSO4: { nameVi: 'Dung dịch xanh lam (Cu²⁺)', nameEn: 'Blue aqueous CuSO₄ solution', rgba: [56, 189, 248, 0.24] },
  CuCl2: { nameVi: 'Dung dịch xanh lam-lục (Cu²⁺)', nameEn: 'Blue-green aqueous CuCl₂', rgba: [34, 211, 238, 0.22] },
  'Cu(NO3)2': { nameVi: 'Dung dịch xanh lam (Cu²⁺)', nameEn: 'Blue aqueous Cu(NO₃)₂', rgba: [56, 189, 248, 0.24] },
  '[Cu(NH3)4]^2+': { nameVi: 'Dung dịch xanh thẫm ([Cu(NH₃)₄]²⁺)', nameEn: 'Deep royal-blue [Cu(NH₃)₄]²⁺ complex', rgba: [37, 99, 235, 0.34] },
  'Fe^2+': { nameVi: 'Dung dịch lục nhạt (Fe²⁺)', nameEn: 'Pale green aqueous Fe²⁺', rgba: [134, 239, 172, 0.17] },
  FeSO4: { nameVi: 'Dung dịch lục nhạt (Fe²⁺)', nameEn: 'Pale green aqueous FeSO₄', rgba: [134, 239, 172, 0.17] },
  FeCl2: { nameVi: 'Dung dịch lục nhạt (Fe²⁺)', nameEn: 'Pale green aqueous FeCl₂', rgba: [134, 239, 172, 0.17] },
  'Fe^3+': { nameVi: 'Dung dịch vàng nâu (Fe³⁺)', nameEn: 'Amber-yellow aqueous Fe³⁺', rgba: [245, 158, 11, 0.24] },
  FeCl3: { nameVi: 'Dung dịch vàng nâu (Fe³⁺)', nameEn: 'Amber-yellow aqueous FeCl₃', rgba: [245, 158, 11, 0.24] },
  'Fe(NO3)3': { nameVi: 'Dung dịch vàng nâu (Fe³⁺)', nameEn: 'Amber-yellow aqueous Fe(NO₃)₃', rgba: [245, 158, 11, 0.22] },
  'MnO4-': { nameVi: 'Dung dịch tím đậm (MnO₄⁻)', nameEn: 'Deep purple MnO₄⁻ solution', rgba: [168, 85, 247, 0.34] },
  KMnO4: { nameVi: 'Dung dịch tím đậm (KMnO₄)', nameEn: 'Deep purple KMnO₄ solution', rgba: [168, 85, 247, 0.34] },
  'CrO4^2-': { nameVi: 'Dung dịch vàng (CrO₄²⁻)', nameEn: 'Yellow CrO₄²⁻ solution', rgba: [250, 204, 21, 0.26] },
  'Cr2O7^2-': { nameVi: 'Dung dịch da cam (Cr₂O₇²⁻)', nameEn: 'Orange Cr₂O₇²⁻ solution', rgba: [249, 115, 22, 0.28] },
  K2Cr2O7: { nameVi: 'Dung dịch da cam (Cr₂O₇²⁻)', nameEn: 'Orange K₂Cr₂O₇ solution', rgba: [249, 115, 22, 0.28] },
  'Ni^2+': { nameVi: 'Dung dịch xanh lục (Ni²⁺)', nameEn: 'Green aqueous Ni²⁺', rgba: [74, 222, 128, 0.2] },
  'Co^2+': { nameVi: 'Dung dịch hồng (Co²⁺)', nameEn: 'Pink aqueous Co²⁺', rgba: [244, 114, 182, 0.2] },
  Br2: { nameVi: 'Nước brom màu vàng cam', nameEn: 'Orange-brown Br₂(aq)', rgba: [217, 119, 6, 0.3] },
  I2: { nameVi: 'Dung dịch iod màu nâu vàng', nameEn: 'Amber-brown I₂(aq)', rgba: [180, 83, 9, 0.26] },
  Cl2: { nameVi: 'Dung dịch lục nhạt (Cl₂)', nameEn: 'Pale yellow-green Cl₂', rgba: [190, 242, 100, 0.14] },
};

// Strong electrolyte dissociation lookup for automatic Complete Ionic & Net Ionic equation generation
interface IonPiece {
  coeff: number;
  formula: string;
}

const STRONG_ELECTROLYTES: Record<string, IonPiece[]> = {
  HCl: [{ coeff: 1, formula: 'H+' }, { coeff: 1, formula: 'Cl-' }],
  HBr: [{ coeff: 1, formula: 'H+' }, { coeff: 1, formula: 'Br-' }],
  HI: [{ coeff: 1, formula: 'H+' }, { coeff: 1, formula: 'I-' }],
  HNO3: [{ coeff: 1, formula: 'H+' }, { coeff: 1, formula: 'NO3-' }],
  H2SO4: [{ coeff: 2, formula: 'H+' }, { coeff: 1, formula: 'SO4^2-' }],
  HClO4: [{ coeff: 1, formula: 'H+' }, { coeff: 1, formula: 'ClO4-' }],
  NaOH: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'OH-' }],
  KOH: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'OH-' }],
  LiOH: [{ coeff: 1, formula: 'Li+' }, { coeff: 1, formula: 'OH-' }],
  'Ba(OH)2': [{ coeff: 1, formula: 'Ba^2+' }, { coeff: 2, formula: 'OH-' }],
  'Ca(OH)2': [{ coeff: 1, formula: 'Ca^2+' }, { coeff: 2, formula: 'OH-' }],
  NaCl: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'Cl-' }],
  KCl: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'Cl-' }],
  NaBr: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'Br-' }],
  KBr: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'Br-' }],
  KI: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'I-' }],
  NaI: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'I-' }],
  NaNO3: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'NO3-' }],
  KNO3: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'NO3-' }],
  AgNO3: [{ coeff: 1, formula: 'Ag+' }, { coeff: 1, formula: 'NO3-' }],
  Na2SO4: [{ coeff: 2, formula: 'Na+' }, { coeff: 1, formula: 'SO4^2-' }],
  K2SO4: [{ coeff: 2, formula: 'K+' }, { coeff: 1, formula: 'SO4^2-' }],
  Na2CO3: [{ coeff: 2, formula: 'Na+' }, { coeff: 1, formula: 'CO3^2-' }],
  K2CO3: [{ coeff: 2, formula: 'K+' }, { coeff: 1, formula: 'CO3^2-' }],
  NaHCO3: [{ coeff: 1, formula: 'Na+' }, { coeff: 1, formula: 'HCO3-' }],
  BaCl2: [{ coeff: 1, formula: 'Ba^2+' }, { coeff: 2, formula: 'Cl-' }],
  'Ba(NO3)2': [{ coeff: 1, formula: 'Ba^2+' }, { coeff: 2, formula: 'NO3-' }],
  CaCl2: [{ coeff: 1, formula: 'Ca^2+' }, { coeff: 2, formula: 'Cl-' }],
  'Ca(NO3)2': [{ coeff: 1, formula: 'Ca^2+' }, { coeff: 2, formula: 'NO3-' }],
  MgCl2: [{ coeff: 1, formula: 'Mg^2+' }, { coeff: 2, formula: 'Cl-' }],
  MgSO4: [{ coeff: 1, formula: 'Mg^2+' }, { coeff: 1, formula: 'SO4^2-' }],
  ZnCl2: [{ coeff: 1, formula: 'Zn^2+' }, { coeff: 2, formula: 'Cl-' }],
  ZnSO4: [{ coeff: 1, formula: 'Zn^2+' }, { coeff: 1, formula: 'SO4^2-' }],
  CuSO4: [{ coeff: 1, formula: 'Cu^2+' }, { coeff: 1, formula: 'SO4^2-' }],
  CuCl2: [{ coeff: 1, formula: 'Cu^2+' }, { coeff: 2, formula: 'Cl-' }],
  'Cu(NO3)2': [{ coeff: 1, formula: 'Cu^2+' }, { coeff: 2, formula: 'NO3-' }],
  FeSO4: [{ coeff: 1, formula: 'Fe^2+' }, { coeff: 1, formula: 'SO4^2-' }],
  FeCl2: [{ coeff: 1, formula: 'Fe^2+' }, { coeff: 2, formula: 'Cl-' }],
  FeCl3: [{ coeff: 1, formula: 'Fe^3+' }, { coeff: 3, formula: 'Cl-' }],
  'Fe(NO3)3': [{ coeff: 1, formula: 'Fe^3+' }, { coeff: 3, formula: 'NO3-' }],
  AlCl3: [{ coeff: 1, formula: 'Al^3+' }, { coeff: 3, formula: 'Cl-' }],
  'Al2(SO4)3': [{ coeff: 2, formula: 'Al^3+' }, { coeff: 3, formula: 'SO4^2-' }],
  'Pb(NO3)2': [{ coeff: 1, formula: 'Pb^2+' }, { coeff: 2, formula: 'NO3-' }],
  NH4Cl: [{ coeff: 1, formula: 'NH4+' }, { coeff: 1, formula: 'Cl-' }],
  NH4NO3: [{ coeff: 1, formula: 'NH4+' }, { coeff: 1, formula: 'NO3-' }],
  '(NH4)2SO4': [{ coeff: 2, formula: 'NH4+' }, { coeff: 1, formula: 'SO4^2-' }],
  CH3COONa: [{ coeff: 1, formula: 'CH3COO-' }, { coeff: 1, formula: 'Na+' }],
  KMnO4: [{ coeff: 1, formula: 'K+' }, { coeff: 1, formula: 'MnO4-' }],
  MnCl2: [{ coeff: 1, formula: 'Mn^2+' }, { coeff: 2, formula: 'Cl-' }],
  K2Cr2O7: [{ coeff: 2, formula: 'K+' }, { coeff: 1, formula: 'Cr2O7^2-' }],
};

// ============================================================================
// Public API: Parse + Exact Stoichiometric Balance + Ionic & Family Analysis
// ============================================================================

export interface BalancedTerm {
  coefficient: number;
  formulaWithoutPhase: string;
  unicodeFormula: string;
  phase: PhysicalPhase;
  formalCharge: number;
  elementCounts: Record<string, number>;
  molarMass: number;
}

export interface BalancedEquationAnalysis {
  valid: boolean;
  errors: string[];
  warnings: string[];
  rawInput: string;
  conditionTag: string | null;
  reversible: boolean;
  arrow: '->' | '<=>';
  inputWasAlreadyBalanced: boolean;
  autoBalancedApplied: boolean;
  medium: 'aqueous' | 'non_aqueous';
  reactants: BalancedTerm[];
  products: BalancedTerm[];
  molecularEquation: string;
  completeIonicEquation: string | null;
  netIonicEquation: string | null;
  spectatorIons: string[];
  reactionFamily: ReactionFamily;
  familyLabelVi: string;
  familyLabelEn: string;
  elementTotals: Record<string, number>;
  netCharge: number;
}

export function splitEquationAndConditionTag(rawInput: string): {
  cleanedEquation: string;
  conditionTag: string | null;
} {
  let s = rawInput.trim();
  let conditionTag: string | null = null;

  // Support bracketed arrow conditions like <=>[H2SO4], ->[t°], --[MnO2]-->
  const bracketArrow = /\s*(?:--?\[([^\]]+)\]-->|->\[([^\]]+)\]|<=>\[([^\]]+)\]|⇌\[([^\]]+)\]|→\[([^\]]+)\])\s*/;
  const m = bracketArrow.exec(s);
  if (m) {
    conditionTag = (m[1] || m[2] || m[3] || m[4] || m[5] || '').trim() || null;
    const isRev = m[0].includes('<=>') || m[0].includes('⇌');
    s = `${s.slice(0, m.index)} ${isRev ? '<=>' : '->'} ${s.slice(m.index + m[0].length)}`;
  }

  return { cleanedEquation: s.trim(), conditionTag };
}

function inferTermPhase(
  parsedPhase: PhysicalPhase,
  formulaNoPhase: string,
  charge: number,
  medium: 'aqueous' | 'non_aqueous'
): PhysicalPhase {
  if (parsedPhase !== 'unknown') return parsedPhase;
  if (charge !== 0) return 'aq';
  if (formulaNoPhase === 'H2O' || formulaNoPhase === 'C2H5OH' || formulaNoPhase === 'CH3COOC2H5' || formulaNoPhase === 'C2H4Br2') {
    return 'l';
  }
  if (GAS_SPECIES.has(formulaNoPhase)) return 'g';
  if (PRECIPITATE_COLORS[formulaNoPhase]) return 's';
  if (medium === 'aqueous' && STRONG_ELECTROLYTES[formulaNoPhase]) return 'aq';
  if (formulaNoPhase === 'CH3COOH' || formulaNoPhase === 'HF' || formulaNoPhase === 'H2CO3' || formulaNoPhase === 'H3PO4') {
    return medium === 'aqueous' ? 'aq' : 'l';
  }
  // Pure metals / insoluble oxides / carbonates
  if (/^(Fe|Cu|Zn|Mg|Al|Ca|Na|K|Ag|Pb|Ba|C|S|P|Si|CaO|CuO|Fe2O3|Fe3O4|MnO2|Al2O3|SiO2)$/.test(formulaNoPhase)) {
    return 's';
  }
  return medium === 'aqueous' ? 'aq' : 's';
}

function detectMedium(
  parsed: ParsedChemicalEquation,
  requestedMedium: 'auto' | 'aqueous' | 'non_aqueous'
): 'aqueous' | 'non_aqueous' {
  if (requestedMedium !== 'auto') return requestedMedium;
  const all = [...parsed.reactants, ...parsed.products];
  if (all.some((t) => t.parsed.phase === 'aq' || t.parsed.formalCharge !== 0)) return 'aqueous';
  if (all.some((t) => t.parsed.formulaWithoutPhase === 'H2O' && !all.every((x) => GAS_SPECIES.has(x.parsed.formulaWithoutPhase) || x.parsed.formulaWithoutPhase === 'H2O'))) {
    return 'aqueous';
  }
  if (all.some((t) => STRONG_ELECTROLYTES[t.parsed.formulaWithoutPhase])) return 'aqueous';
  return 'non_aqueous';
}

function buildIonicEquations(
  reactants: BalancedTerm[],
  products: BalancedTerm[],
  arrowChar: string,
  medium: 'aqueous' | 'non_aqueous'
): { completeIonic: string | null; netIonic: string | null; spectators: string[] } {
  if (medium !== 'aqueous') {
    return { completeIonic: null, netIonic: null, spectators: [] };
  }

  const expandSide = (terms: BalancedTerm[]): Array<{ coeff: number; formula: string; phase: PhysicalPhase }> => {
    const out: Array<{ coeff: number; formula: string; phase: PhysicalPhase }> = [];
    for (const t of terms) {
      const elec = t.phase === 'aq' ? STRONG_ELECTROLYTES[t.formulaWithoutPhase] : undefined;
      if (elec) {
        for (const piece of elec) {
          out.push({ coeff: t.coefficient * piece.coeff, formula: piece.formula, phase: 'aq' });
        }
      } else {
        out.push({ coeff: t.coefficient, formula: t.formulaWithoutPhase, phase: t.phase });
      }
    }
    // Combine duplicate identical species on same side
    const merged: Array<{ coeff: number; formula: string; phase: PhysicalPhase }> = [];
    for (const item of out) {
      const existing = merged.find((m) => m.formula === item.formula && m.phase === item.phase);
      if (existing) existing.coeff += item.coeff;
      else merged.push({ ...item });
    }
    return merged;
  };

  const rExp = expandSide(reactants);
  const pExp = expandSide(products);

  const hasAnyIon = [...rExp, ...pExp].some((x) => /[+-]$/.test(x.formula));
  if (!hasAnyIon) {
    return { completeIonic: null, netIonic: null, spectators: [] };
  }

  const formatSide = (items: Array<{ coeff: number; formula: string; phase: PhysicalPhase }>) =>
    items.map((x) => formatSpeciesDisplay(x.coeff, x.formula, x.phase)).join(' + ');

  const completeIonic = `${formatSide(rExp)} ${arrowChar} ${formatSide(pExp)}`;

  // Cancel identical spectator ions across both sides
  const spectators: string[] = [];
  const rNet = rExp.map((x) => ({ ...x }));
  const pNet = pExp.map((x) => ({ ...x }));

  for (const rItem of rNet) {
    const pMatch = pNet.find((p) => p.formula === rItem.formula && p.phase === rItem.phase && p.coeff > 0);
    if (pMatch && rItem.coeff > 0) {
      const cancel = Math.min(rItem.coeff, pMatch.coeff);
      rItem.coeff -= cancel;
      pMatch.coeff -= cancel;
      if (cancel > 0) {
        spectators.push(formatFormulaUnicode(rItem.formula));
      }
    }
  }

  const rNetFiltered = rNet.filter((x) => x.coeff > 0);
  const pNetFiltered = pNet.filter((x) => x.coeff > 0);

  if (rNetFiltered.length === 0 || pNetFiltered.length === 0) {
    return { completeIonic, netIonic: null, spectators };
  }

  // Reduce GCD across net ionic coefficients
  const allCoeffs = [...rNetFiltered, ...pNetFiltered].map((x) => BigInt(x.coeff));
  let g = allCoeffs[0];
  for (let i = 1; i < allCoeffs.length; i++) g = gcdBig(g, allCoeffs[i]);
  const div = Number(g);
  if (div > 1) {
    for (const x of rNetFiltered) x.coeff /= div;
    for (const x of pNetFiltered) x.coeff /= div;
  }

  const netIonic = `${formatSide(rNetFiltered)} ${arrowChar} ${formatSide(pNetFiltered)}`;
  return {
    completeIonic,
    netIonic: netIonic === completeIonic ? completeIonic : netIonic,
    spectators,
  };
}

function classifyReactionFamily(
  reactants: BalancedTerm[],
  products: BalancedTerm[],
  reversible: boolean,
  medium: 'aqueous' | 'non_aqueous'
): { family: ReactionFamily; labelVi: string; labelEn: string } {
  const rForms = reactants.map((r) => r.formulaWithoutPhase);
  const pForms = products.map((p) => p.formulaWithoutPhase);
  const allForms = [...rForms, ...pForms];

  const hasPrecip = products.some((p) => Boolean(PRECIPITATE_COLORS[p.formulaWithoutPhase]) || p.phase === 's' && medium === 'aqueous' && !/^(Fe|Cu|Zn|Mg|Al|Ag|Pb)$/.test(p.formulaWithoutPhase));
  const hasGasProduct = products.some((p) => GAS_SPECIES.has(p.formulaWithoutPhase) || p.phase === 'g');
  const hasH2OProduct = pForms.includes('H2O');
  const hasH3OOrHPlus = allForms.some((f) => f === 'H3O+' || f === 'H+');
  const hasOHMinus = allForms.some((f) => f === 'OH-');
  const hasComplex = allForms.some((f) => f.startsWith('[') && f.includes(']'));

  // Detect redox via change in pure elemental form (free element -> compound/ion or vice versa) or well-known oxidizers
  const isPureElement = (t: BalancedTerm) => Object.keys(t.elementCounts).length === 1 && t.formalCharge === 0;
  const hasElementalReactantOrProduct = reactants.some(isPureElement) || products.some(isPureElement);
  const hasCommonRedoxAgent = allForms.some((f) =>
    ['MnO4-', 'KMnO4', 'Cr2O7^2-', 'K2Cr2O7', 'HNO3', 'H2O2'].includes(f)
  );
  const hasMonoatomicChargeShift = reactants.some((r) =>
    products.some(
      (p) =>
        Object.keys(r.elementCounts).length === 1 &&
        Object.keys(p.elementCounts).length === 1 &&
        Object.keys(r.elementCounts)[0] === Object.keys(p.elementCounts)[0] &&
        r.formalCharge !== p.formalCharge
    )
  );

  // Organic check (contains C and H together, excluding simple carbonate/cyanide)
  const hasOrganic = allForms.some((f) => /C\d*H/.test(f) && f !== 'HCO3-' && f !== 'H2CO3');

  if (hasComplex) {
    return {
      family: 'COMPLEXATION',
      labelVi: 'Tạo phức chất / Lưỡng tính phối trí',
      labelEn: 'Coordination Complexation / Amphoteric Reaction',
    };
  }
  if (hasOrganic && !hasElementalReactantOrProduct) {
    return {
      family: 'ORGANIC_REACTION',
      labelVi: reversible ? 'Phản ứng hữu cơ thuận nghịch' : 'Phản ứng cộng / thế hữu cơ',
      labelEn: reversible ? 'Reversible Organic Reaction' : 'Organic Addition / Substitution',
    };
  }
  if (hasMonoatomicChargeShift || (hasElementalReactantOrProduct && reactants.length > 1 && products.length > 1)) {
    return {
      family: 'REDOX_DISPLACEMENT',
      labelVi: 'Oxi hoá – Khử / Thế trao đổi electron',
      labelEn: 'Redox / Electron-Transfer Displacement',
    };
  }
  if (hasCommonRedoxAgent && (hasElementalReactantOrProduct || hasGasProduct || reactants.length >= 2)) {
    if (!(rForms.length === 1 && pForms.length >= 2)) {
      return {
        family: 'REDOX_ELECTRON_TRANSFER',
        labelVi: 'Oxi hoá – Khử nâng cao (Chuyển electron)',
        labelEn: 'Advanced Redox Electron Transfer',
      };
    }
  }
  if (reactants.length === 1 && products.length >= 2) {
    return {
      family: 'DECOMPOSITION',
      labelVi: 'Phản ứng phân huỷ',
      labelEn: 'Decomposition Reaction',
    };
  }
  if (reactants.length >= 2 && products.length === 1 && !hasPrecip) {
    return {
      family: 'COMBINATION',
      labelVi: reversible ? 'Tổng hợp thuận nghịch' : 'Phản ứng hoá hợp',
      labelEn: reversible ? 'Reversible Synthesis' : 'Combination / Synthesis',
    };
  }
  if (
    (rForms.includes('H2O') && (pForms.includes('H3O+') || pForms.includes('OH-'))) ||
    (reactants.length === 1 && products.some((p) => p.formalCharge !== 0))
  ) {
    return {
      family: 'ACID_BASE_IONIZATION',
      labelVi: reversible ? 'Điện li yếu / Cân bằng Brønsted–Lowry' : 'Điện li mạnh tạo ion (Chuyển H⁺)',
      labelEn: reversible ? 'Weak Acid/Base Equilibrium' : 'Strong Acid/Base Proton-Transfer Ionization',
    };
  }
  if (
    hasH2OProduct &&
    ((hasH3OOrHPlus && hasOHMinus) ||
      (rForms.some((f) => ['HCl', 'HBr', 'HI', 'HNO3', 'H2SO4', 'CH3COOH', 'HF', 'H+'].includes(f)) &&
        rForms.some((f) => ['NaOH', 'KOH', 'Ba(OH)2', 'Ca(OH)2', 'OH-'].includes(f))))
  ) {
    return {
      family: 'NEUTRALIZATION',
      labelVi: 'Phản ứng trung hoà Axit – Bazơ',
      labelEn: 'Acid–Base Neutralization',
    };
  }
  if (hasPrecip) {
    return {
      family: 'PRECIPITATION',
      labelVi: 'Phản ứng tạo kết tủa ion',
      labelEn: 'Ionic Precipitation Reaction',
    };
  }
  if (hasGasProduct && hasH2OProduct) {
    return {
      family: 'GAS_EVOLUTION',
      labelVi: 'Phản ứng trao đổi sinh khí & nước',
      labelEn: 'Gas-Evolution Exchange Reaction',
    };
  }
  if (hasElementalReactantOrProduct) {
    return {
      family: 'REDOX_ELECTRON_TRANSFER',
      labelVi: 'Oxi hoá – Khử (Chuyển electron)',
      labelEn: 'Redox Electron Transfer',
    };
  }
  return {
    family: 'GENERAL_EXCHANGE',
    labelVi: 'Phản ứng trao đổi hoá học',
    labelEn: 'Chemical Exchange Reaction',
  };
}

function checkTermsAlreadyBalanced(
  reactants: ParsedEquationSideTerm[],
  products: ParsedEquationSideTerm[]
): boolean {
  const rEl: Record<string, number> = {};
  const pEl: Record<string, number> = {};
  let rQ = 0;
  let pQ = 0;
  for (const r of reactants) {
    if (!Number.isInteger(r.coefficient) || r.coefficient <= 0) return false;
    for (const [el, c] of Object.entries(r.parsed.elementCounts)) {
      rEl[el] = (rEl[el] ?? 0) + c * r.coefficient;
    }
    rQ += r.parsed.formalCharge * r.coefficient;
  }
  for (const p of products) {
    if (!Number.isInteger(p.coefficient) || p.coefficient <= 0) return false;
    for (const [el, c] of Object.entries(p.parsed.elementCounts)) {
      pEl[el] = (pEl[el] ?? 0) + c * p.coefficient;
    }
    pQ += p.parsed.formalCharge * p.coefficient;
  }
  if (rQ !== pQ) return false;
  const allEls = new Set([...Object.keys(rEl), ...Object.keys(pEl)]);
  for (const el of allEls) {
    if ((rEl[el] ?? 0) !== (pEl[el] ?? 0)) return false;
  }
  return true;
}

export function analyzeAndBalanceChemicalEquation(
  rawInput: string,
  requestedMedium: 'auto' | 'aqueous' | 'non_aqueous' = 'auto'
): BalancedEquationAnalysis {
  const { cleanedEquation, conditionTag } = splitEquationAndConditionTag(rawInput);
  const parsed = parseChemicalEquationString(cleanedEquation);

  const emptyResult = (errors: string[]): BalancedEquationAnalysis => ({
    valid: false,
    errors,
    warnings: [],
    rawInput,
    conditionTag,
    reversible: parsed.reversible,
    arrow: parsed.arrow,
    inputWasAlreadyBalanced: false,
    autoBalancedApplied: false,
    medium: requestedMedium === 'non_aqueous' ? 'non_aqueous' : 'aqueous',
    reactants: [],
    products: [],
    molecularEquation: '',
    completeIonicEquation: null,
    netIonicEquation: null,
    spectatorIons: [],
    reactionFamily: 'GENERAL_EXCHANGE',
    familyLabelVi: 'Chưa xác định',
    familyLabelEn: 'Unclassified',
    elementTotals: {},
    netCharge: 0,
  });

  if (!parsed.valid) {
    return emptyResult(parsed.errors);
  }

  // Validate individual species formulas
  for (const t of [...parsed.reactants, ...parsed.products]) {
    if (!t.parsed.valid) {
      return emptyResult(t.parsed.errors);
    }
  }

  // Check element set match between reactants and products
  const rElementSet = new Set<string>();
  const pElementSet = new Set<string>();
  for (const t of parsed.reactants) {
    for (const el of Object.keys(t.parsed.elementCounts)) rElementSet.add(el);
  }
  for (const t of parsed.products) {
    for (const el of Object.keys(t.parsed.elementCounts)) pElementSet.add(el);
  }
  const missingOnProd = [...rElementSet].filter((e) => !pElementSet.has(e));
  const missingOnReact = [...pElementSet].filter((e) => !rElementSet.has(e));
  if (missingOnProd.length > 0 || missingOnReact.length > 0) {
    const msgs: string[] = [];
    if (missingOnProd.length > 0) {
      msgs.push(`Nguyên tố thiếu ở vế sản phẩm / Missing on product side: ${missingOnProd.join(', ')}`);
    }
    if (missingOnReact.length > 0) {
      msgs.push(`Nguyên tố thiếu ở vế chất tham gia / Missing on reactant side: ${missingOnReact.join(', ')}`);
    }
    return emptyResult(msgs);
  }

  const allEls = Array.from(rElementSet).sort();
  const nReact = parsed.reactants.length;
  const nProd = parsed.products.length;
  const totalCols = nReact + nProd;

  // Build stoichiometric + charge matrix M * c = 0
  const matrix: Frac[][] = [];
  for (const el of allEls) {
    const row: Frac[] = [];
    for (const r of parsed.reactants) row.push(frac(BigInt(r.parsed.elementCounts[el] ?? 0)));
    for (const p of parsed.products) row.push(frac(-BigInt(p.parsed.elementCounts[el] ?? 0)));
    matrix.push(row);
  }
  // Add charge conservation row
  const chargeRow: Frac[] = [];
  for (const r of parsed.reactants) chargeRow.push(frac(BigInt(r.parsed.formalCharge)));
  for (const p of parsed.products) chargeRow.push(frac(-BigInt(p.parsed.formalCharge)));
  if (chargeRow.some((v) => v.n !== 0n)) {
    matrix.push(chargeRow);
  }

  const alreadyBalanced = checkTermsAlreadyBalanced(parsed.reactants, parsed.products);
  const warnings: string[] = [];
  let rCoeffs: number[] = [];
  let pCoeffs: number[] = [];
  let autoBalancedApplied = false;

  if (alreadyBalanced) {
    rCoeffs = parsed.reactants.map((r) => r.coefficient);
    pCoeffs = parsed.products.map((p) => p.coefficient);
  } else {
    const basis = solveNullSpace(matrix);
    if (basis.length === 0) {
      return emptyResult([
        'Không thể cân bằng phương trình với các chất và điện tích đã nhập (vô nghiệm bảo toàn nguyên tố/điện tích). / Cannot balance equation as written.',
      ]);
    }

    let solved: number[] | null = null;
    if (basis.length === 1) {
      solved = normalizePositiveIntegerVector(basis[0]);
    } else {
      // Try linear combinations of 2-vector null spaces if equation has 2 degrees of freedom
      warnings.push(
        'Phương trình có nhiều hệ số cân bằng độc lập; hệ thống chọn tỉ lệ nguyên tối giản dương đầu tiên. / Multiple independent stoichiometric degrees of freedom; minimal positive integer ratio selected.'
      );
      outer: for (let w1 = 1; w1 <= 5; w1++) {
        for (let w2 = -5; w2 <= 5; w2++) {
          if (w2 === 0 && basis.length > 1) continue;
          const combined: Frac[] = Array.from({ length: totalCols }, (_, j) => {
            let acc = fMul(basis[0][j], frac(BigInt(w1)));
            if (basis[1]) {
              acc = frac(acc.n * basis[1][j].d + BigInt(w2) * basis[1][j].n * acc.d, acc.d * basis[1][j].d);
            }
            return acc;
          });
          const cand = normalizePositiveIntegerVector(combined);
          if (cand) {
            solved = cand;
            break outer;
          }
        }
      }
    }

    if (!solved) {
      return emptyResult([
        'Không tìm thấy bộ hệ số nguyên dương hợp lệ để cân bằng phương trình này (hãy kiểm tra lại điện tích hoặc công thức sản phẩm). / No strictly positive integer stoichiometric solution exists.',
      ]);
    }

    rCoeffs = solved.slice(0, nReact);
    pCoeffs = solved.slice(nReact);
    autoBalancedApplied = true;
  }

  const medium = detectMedium(parsed, requestedMedium);
  const arrowChar = parsed.reversible ? '⇌' : '→';

  const reactants: BalancedTerm[] = parsed.reactants.map((t, i) => {
    const ph = inferTermPhase(t.parsed.phase, t.parsed.formulaWithoutPhase, t.parsed.formalCharge, medium);
    return {
      coefficient: rCoeffs[i],
      formulaWithoutPhase: t.parsed.formulaWithoutPhase,
      unicodeFormula: formatFormulaUnicode(t.parsed.formulaWithoutPhase),
      phase: ph,
      formalCharge: t.parsed.formalCharge,
      elementCounts: t.parsed.elementCounts,
      molarMass: t.parsed.molarMass,
    };
  });

  const products: BalancedTerm[] = parsed.products.map((t, i) => {
    const ph = inferTermPhase(t.parsed.phase, t.parsed.formulaWithoutPhase, t.parsed.formalCharge, medium);
    return {
      coefficient: pCoeffs[i],
      formulaWithoutPhase: t.parsed.formulaWithoutPhase,
      unicodeFormula: formatFormulaUnicode(t.parsed.formulaWithoutPhase),
      phase: ph,
      formalCharge: t.parsed.formalCharge,
      elementCounts: t.parsed.elementCounts,
      molarMass: t.parsed.molarMass,
    };
  });

  const molecularEquation = `${reactants
    .map((r) => formatSpeciesDisplay(r.coefficient, r.formulaWithoutPhase, r.phase))
    .join(' + ')} ${arrowChar} ${products
    .map((p) => formatSpeciesDisplay(p.coefficient, p.formulaWithoutPhase, p.phase))
    .join(' + ')}`;

  const { completeIonic, netIonic, spectators } = buildIonicEquations(reactants, products, arrowChar, medium);
  const familyInfo = classifyReactionFamily(reactants, products, parsed.reversible, medium);

  const elementTotals: Record<string, number> = {};
  let netCharge = 0;
  for (const r of reactants) {
    for (const [el, cnt] of Object.entries(r.elementCounts)) {
      elementTotals[el] = (elementTotals[el] ?? 0) + cnt * r.coefficient;
    }
    netCharge += r.formalCharge * r.coefficient;
  }

  return {
    valid: true,
    errors: [],
    warnings,
    rawInput,
    conditionTag,
    reversible: parsed.reversible,
    arrow: parsed.arrow,
    inputWasAlreadyBalanced: alreadyBalanced,
    autoBalancedApplied,
    medium,
    reactants,
    products,
    molecularEquation,
    completeIonicEquation: completeIonic,
    netIonicEquation: netIonic,
    spectatorIons: spectators,
    reactionFamily: familyInfo.family,
    familyLabelVi: familyInfo.labelVi,
    familyLabelEn: familyInfo.labelEn,
    elementTotals,
    netCharge,
  };
}

export function parseQuickFormulaPreview(formula: string) {
  return parseChemicalFormulaScientific(formula);
}
