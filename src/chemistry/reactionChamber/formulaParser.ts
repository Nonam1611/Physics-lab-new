import { getElementBySymbol } from '../elements.ts';
import type { PhysicalPhase } from './types.ts';

export interface ParsedFormulaResult {
  valid: boolean;
  rawInput: string;
  normalizedFormula: string;
  formulaWithoutPhase: string;
  hillFormula: string;
  elementCounts: Record<string, number>;
  formalCharge: number;
  phase: PhysicalPhase;
  molarMass: number;
  errors: string[];
}

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
};

const SUPERSCRIPT_DIGIT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
};

const SUPERSCRIPT_SIGN_MAP: Record<string, string> = {
  '⁺': '+',
  '⁻': '-',
};

function normalizeUnicodeTokens(raw: string): string {
  // Convert Unicode superscript charge clusters like ²⁻, ³⁺, ⁺, ⁻ into explicit ^2-, ^3+, +, -
  // BEFORE flattening subscript digits so SO₄²⁻ + Ba²⁺ -> BaSO₄ becomes SO4^2- + Ba^2+ -> BaSO4.
  let s = raw.trim().replace(/−/g, '-');
  const termBoundary = String.raw`(?=\s*(?:\((?:aq|s|l|g)\))?(?:\s|$|\+|->|-->|=>|→|⇌|<=>|<->))`;
  s = s.replace(
    new RegExp(`([⁰¹²³⁴⁵⁶⁷⁸⁹]+)([⁺⁻])${termBoundary}`, 'gi'),
    (_m, digs: string, sign: string) => {
      const asciiDigits = digs.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPERSCRIPT_DIGIT_MAP[c] ?? c);
      return `^${asciiDigits}${SUPERSCRIPT_SIGN_MAP[sign] ?? sign}`;
    }
  );
  s = s.replace(
    new RegExp(`([⁺⁻])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)${termBoundary}`, 'gi'),
    (_m, sign: string, digs: string) => {
      const asciiDigits = digs.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPERSCRIPT_DIGIT_MAP[c] ?? c);
      return `^${asciiDigits}${SUPERSCRIPT_SIGN_MAP[sign] ?? sign}`;
    }
  );
  return s
    .replace(/[₀-₉]/g, (c) => SUBSCRIPT_MAP[c] ?? c)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPERSCRIPT_DIGIT_MAP[c] ?? c)
    .replace(/[⁺⁻]/g, (c) => SUPERSCRIPT_SIGN_MAP[c] ?? c);
}

function extractPhaseAndBody(input: string): { body: string; phase: PhysicalPhase } {
  const phaseMatch = /\s*\((aq|s|l|g)\)\s*$/i.exec(input);
  if (!phaseMatch) {
    return { body: input.trim(), phase: 'unknown' };
  }
  const ph = phaseMatch[1].toLowerCase() as PhysicalPhase;
  const body = input.slice(0, phaseMatch.index).trim();
  return { body, phase: ph };
}

const MULTI_CHARGE_MONOATOMIC_CATIONS = new Set([
  'Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra',
  'Cu', 'Zn', 'Fe', 'Cr', 'Al', 'Mn', 'Co', 'Ni', 'Pb', 'Sn',
  'Cd', 'Hg', 'Pt', 'Au', 'Ti', 'V', 'Bi', 'Ga', 'In', 'Sc',
]);

const MULTI_CHARGE_MONOATOMIC_ANIONS = new Set(['S', 'Se', 'Te', 'N', 'P', 'C']);

const KNOWN_POLYATOMIC_2_MINUS = new Set([
  'CO3', 'SO4', 'SO3', 'S2O3', 'S2O8', 'CrO4', 'Cr2O7', 'C2O4',
  'SiO3', 'HPO4', 'ZnO2', 'AlO2', 'SeO4', 'MoO4', 'WO4', 'B4O7',
  'MnO4', 'O2',
]);

const KNOWN_POLYATOMIC_3_MINUS = new Set(['PO4', 'AsO4', 'BO3']);

function extractChargeAndCore(body: string): { core: string; charge: number; chargeError?: string } {
  const cleaned = body.replace(/[↑↓]/g, '').trim();
  if (!cleaned) {
    return { core: '', charge: 0, chargeError: 'Empty formula string.' };
  }

  // Case 1: Explicit caret charge e.g. CO3^2-, Fe^2+, NH4^+, SO4^-2, [Al(OH)4]^-
  const caretMatch = /^(.+?)\^(\d*)([+-])(\d*)$/.exec(cleaned);
  if (caretMatch) {
    const core = caretMatch[1].trim();
    const magStr = caretMatch[2] || caretMatch[4];
    const sign = caretMatch[3] === '-' ? -1 : 1;
    const mag = magStr ? Number(magStr) : 1;
    if (!Number.isInteger(mag) || mag <= 0) {
      return { core, charge: 0, chargeError: `Invalid charge magnitude in "${cleaned}".` };
    }
    return { core, charge: sign * mag };
  }

  // Case 2: Common ASCII multi-charge notation without caret:
  // - Bracketed coordination complexes: [Al(OH)4]-, [Cu(NH3)4]2+, [Fe(CN)6]4-
  const bracketChargeMatch = /^(\[.+\])(\d*)([+-])$/.exec(cleaned);
  if (bracketChargeMatch) {
    const mag = bracketChargeMatch[2] ? Number(bracketChargeMatch[2]) : 1;
    if (Number.isInteger(mag) && mag > 0) {
      return {
        core: bracketChargeMatch[1],
        charge: bracketChargeMatch[3] === '-' ? -mag : mag,
      };
    }
  }

  // - Monoatomic cations: Fe2+, Cu2+, Al3+, Ca2+, Zn2+, Sn4+
  const monoCatMatch = /^([A-Z][a-z]?)([234])\+$/.exec(cleaned);
  if (monoCatMatch && MULTI_CHARGE_MONOATOMIC_CATIONS.has(monoCatMatch[1])) {
    return { core: monoCatMatch[1], charge: Number(monoCatMatch[2]) };
  }

  // - Monoatomic anions: S2-, N3-, P3-
  const monoAnMatch = /^([A-Z][a-z]?)([234])-$/.exec(cleaned);
  if (monoAnMatch && MULTI_CHARGE_MONOATOMIC_ANIONS.has(monoAnMatch[1])) {
    return { core: monoAnMatch[1], charge: -Number(monoAnMatch[2]) };
  }

  // - Known polyatomic multi-charge anions without caret: SO42-, CO32-, PO43-, Cr2O72-
  const polyMultiMatch = /^(.+?)([23])-$/.exec(cleaned);
  if (polyMultiMatch) {
    const candidateCore = polyMultiMatch[1].trim();
    const mag = Number(polyMultiMatch[2]);
    if (
      (mag === 2 && KNOWN_POLYATOMIC_2_MINUS.has(candidateCore)) ||
      (mag === 3 && KNOWN_POLYATOMIC_3_MINUS.has(candidateCore))
    ) {
      return { core: candidateCore, charge: -mag };
    }
  }

  // Case 3: Single trailing +/- without caret e.g. H3O+, Cl-, CH3COO-, Ag+, OH-, H+, NH4+
  const simpleChargeMatch = /^(.+?)([+-])$/.exec(cleaned);
  if (simpleChargeMatch) {
    const left = simpleChargeMatch[1];
    return {
      core: left.trim(),
      charge: simpleChargeMatch[2] === '-' ? -1 : 1,
    };
  }

  return { core: cleaned, charge: 0 };
}

function parseGroupRecursive(
  expr: string,
  errors: string[]
): Record<string, number> {
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === '(' || ch === '[') {
      stack.push({});
      i += 1;
      continue;
    }

    if (ch === ')' || ch === ']') {
      if (stack.length <= 1) {
        errors.push(`Unmatched closing bracket "${ch}" in "${expr}".`);
        return {};
      }
      i += 1;
      let numStr = '';
      while (i < expr.length && /\d/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      const mult = numStr ? Number(numStr) : 1;
      if (!Number.isInteger(mult) || mult <= 0) {
        errors.push(`Invalid group multiplier "${numStr}" in "${expr}".`);
        return {};
      }
      const popped = stack.pop()!;
      const top = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(popped)) {
        top[el] = (top[el] ?? 0) + cnt * mult;
      }
      continue;
    }

    if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i += 1;
      if (i < expr.length && /[a-z]/.test(expr[i])) {
        sym += expr[i];
        i += 1;
      }
      let numStr = '';
      while (i < expr.length && /\d/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      const count = numStr ? Number(numStr) : 1;
      if (!Number.isInteger(count) || count <= 0) {
        errors.push(`Invalid atom count for "${sym}" in "${expr}".`);
        return {};
      }

      const elInfo = getElementBySymbol(sym);
      if (elInfo.symbol !== sym || elInfo.atomicNumber <= 0) {
        errors.push(`Unknown chemical element symbol "${sym}".`);
        return {};
      }

      const top = stack[stack.length - 1];
      top[sym] = (top[sym] ?? 0) + count;
      continue;
    }

    errors.push(`Unexpected token "${ch}" while parsing formula "${expr}".`);
    return {};
  }

  if (stack.length !== 1) {
    errors.push(`Unclosed bracket in formula "${expr}".`);
    return {};
  }

  return stack[0];
}

export function buildHillFormula(counts: Record<string, number>): string {
  const syms = Object.keys(counts).filter((k) => counts[k] > 0);
  if (syms.length === 0) return '';
  const ordered: string[] = [];
  if (counts.C) {
    ordered.push('C');
    if (counts.H) ordered.push('H');
  }
  ordered.push(...syms.filter((s) => !(counts.C && (s === 'C' || s === 'H'))).sort());
  return ordered.map((s) => (counts[s] > 1 ? `${s}${counts[s]}` : s)).join('');
}

export function formatChargeSuffix(charge: number): string {
  if (charge === 0) return '';
  if (charge === 1) return '+';
  if (charge === -1) return '-';
  return charge > 0 ? `^${charge}+` : `^${Math.abs(charge)}-`;
}

export function parseChemicalFormulaScientific(rawInput: string): ParsedFormulaResult {
  const errors: string[] = [];
  const normalizedRaw = normalizeUnicodeTokens(rawInput);

  if (!normalizedRaw) {
    return {
      valid: false,
      rawInput,
      normalizedFormula: '',
      formulaWithoutPhase: '',
      hillFormula: '',
      elementCounts: {},
      formalCharge: 0,
      phase: 'unknown',
      molarMass: 0,
      errors: ['Chemical formula cannot be empty.'],
    };
  }

  const { body, phase } = extractPhaseAndBody(normalizedRaw);
  const { core, charge, chargeError } = extractChargeAndCore(body);
  if (chargeError) errors.push(chargeError);

  const hydrateParts = core.replace(/\s+/g, '').split(/[·.*]/);
  const totalCounts: Record<string, number> = {};

  for (const part of hydrateParts) {
    if (!part) {
      errors.push(`Empty segment in formula "${rawInput}".`);
      continue;
    }
    let mult = 1;
    let partExpr = part;
    const leadNum = /^(\d+)(.+)$/.exec(part);
    if (leadNum) {
      mult = Number(leadNum[1]);
      partExpr = leadNum[2];
    }
    const parsedPart = parseGroupRecursive(partExpr, errors);
    for (const [el, cnt] of Object.entries(parsedPart)) {
      totalCounts[el] = (totalCounts[el] ?? 0) + cnt * mult;
    }
  }

  if (Object.keys(totalCounts).length === 0 && errors.length === 0) {
    errors.push(`No valid elements parsed from "${rawInput}".`);
  }

  let molarMass = 0;
  for (const [el, cnt] of Object.entries(totalCounts)) {
    const info = getElementBySymbol(el);
    molarMass += info.atomicMass * cnt;
  }

  const hillBase = buildHillFormula(totalCounts);
  const chargeSuffix = formatChargeSuffix(charge);
  const formulaWithoutPhase = `${core.replace(/\s+/g, '')}${chargeSuffix}`;
  const normalizedFormula =
    phase !== 'unknown' ? `${formulaWithoutPhase}(${phase})` : formulaWithoutPhase;

  return {
    valid: errors.length === 0,
    rawInput,
    normalizedFormula,
    formulaWithoutPhase,
    hillFormula: `${hillBase}${chargeSuffix}`,
    elementCounts: totalCounts,
    formalCharge: charge,
    phase,
    molarMass: Number(molarMass.toFixed(4)),
    errors,
  };
}

export interface ParsedEquationSideTerm {
  coefficient: number;
  formulaRaw: string;
  parsed: ParsedFormulaResult;
}

export interface ParsedChemicalEquation {
  valid: boolean;
  reversible: boolean;
  arrow: '->' | '<=>';
  reactants: ParsedEquationSideTerm[];
  products: ParsedEquationSideTerm[];
  errors: string[];
}

function parseEquationSide(sideText: string, errors: string[]): ParsedEquationSideTerm[] {
  // Split on " + " or "+" not immediately preceded by "^" or inside charge notation
  // Safe tokenizer: split on whitespace-padded '+' OR '+' followed by digit/uppercase letter
  const tokens: string[] = [];
  let buf = '';
  for (let i = 0; i < sideText.length; i++) {
    const ch = sideText[i];
    if (ch === '+') {
      const prev = sideText[i - 1] ?? '';
      const next = sideText[i + 1] ?? '';
      const isChargePlus =
        i === sideText.length - 1 ||
        next === ' ' ||
        next === '(' ||
        next === '+' ||
        prev === '^' ||
        (/\d/.test(prev) && (next === '' || next === ' ' || next === '(' || next === '+'));
      if (isChargePlus && buf.trim().length > 0 && !/\s$/.test(buf)) {
        buf += ch;
        continue;
      }
      if (buf.trim()) tokens.push(buf.trim());
      buf = '';
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) tokens.push(buf.trim());

  const terms: ParsedEquationSideTerm[] = [];
  for (const tok of tokens) {
    const coeffMatch = /^(\d+(?:\.\d+)?)\s*([A-Za-z([].*)$/.exec(tok);
    const coefficient = coeffMatch ? Number(coeffMatch[1]) : 1;
    const formulaRaw = coeffMatch ? coeffMatch[2].trim() : tok.trim();

    if (!Number.isFinite(coefficient) || coefficient <= 0) {
      errors.push(`Invalid stoichiometric coefficient in term "${tok}".`);
      continue;
    }

    const parsed = parseChemicalFormulaScientific(formulaRaw);
    if (!parsed.valid) {
      errors.push(...parsed.errors.map((e) => `Term "${tok}": ${e}`));
    }
    terms.push({ coefficient, formulaRaw, parsed });
  }
  return terms;
}

export function parseChemicalEquationString(rawEquation: string): ParsedChemicalEquation {
  const errors: string[] = [];
  const normalized = normalizeUnicodeTokens(rawEquation).replace(
    /⇌|<->|<=>|-->|->|=>|→/g,
    (tok) => (tok === '⇌' || tok === '<->' || tok === '<=>' ? ' <=> ' : ' -> ')
  );

  const hasRev = normalized.includes('<=>');
  const hasIrrev = normalized.includes('->');

  if (!hasRev && !hasIrrev) {
    return {
      valid: false,
      reversible: false,
      arrow: '->',
      reactants: [],
      products: [],
      errors: ['Equation must contain a valid reaction arrow ("->" or "<=>").'],
    };
  }

  const arrow: '->' | '<=>' = hasRev ? '<=>' : '->';
  const parts = normalized.split(arrow);
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
    return {
      valid: false,
      reversible: hasRev,
      arrow,
      reactants: [],
      products: [],
      errors: ['Equation must have non-empty reactant and product sides separated by a single reaction arrow.'],
    };
  }

  const reactants = parseEquationSide(parts[0].trim(), errors);
  const products = parseEquationSide(parts[1].trim(), errors);

  if (reactants.length === 0 || products.length === 0) {
    errors.push('Reaction must include at least one reactant and one product.');
  }

  return {
    valid: errors.length === 0,
    reversible: hasRev,
    arrow,
    reactants,
    products,
    errors,
  };
}
