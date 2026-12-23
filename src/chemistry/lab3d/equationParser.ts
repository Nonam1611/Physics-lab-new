import { getReagentById, normalizeChemSearch } from './lab3dEngine';

export interface ParsedEquationStep {
  reagentId: string;
  formula: string;
  coeff: number;
  isExcess: boolean;
  isConc: boolean;
  opts: { volumeMl?: number; molarity?: number; grams?: number };
}

export interface AtomBalanceCheck {
  checked: boolean;
  isBalanced: boolean;
  mismatches: Array<{ element: string; lhs: number; rhs: number }>;
}

export interface ParsedEquationResult {
  ok: boolean;
  raw: string;
  lhs: string;
  rhs: string | null;
  steps: ParsedEquationStep[];
  unknownTokens: string[];
  detectedHeatC: number | null;
  detectedConc: boolean;
  detectedCold: boolean;
  detectedExcess: boolean;
  suggestedVessel: 'beaker' | 'erlenmeyer' | 'test_tube';
  balance: AtomBalanceCheck;
  errorVi?: string;
  errorEn?: string;
}

export interface EquationExample {
  label: string;
  equation: string;
  noteVi: string;
  noteEn: string;
}

export const PTHH_EXAMPLES: EquationExample[] = [
  {
    label: 'Mưa vàng PbI₂',
    equation: 'Pb(NO3)2 + 2KI → PbI2 + 2KNO3',
    noteVi: 'Tạo đám mây vàng PbI₂↓ theo đúng tỉ lệ 1:2',
    noteEn: 'Exact 1:2 golden rain PbI₂↓',
  },
  {
    label: 'Fe + HNO₃ đặc nóng',
    equation: 'Fe + 6HNO3 (đặc, nóng) → Fe(NO3)3 + 3NO2 + 3H2O',
    noteVi: 'Tự bật gia nhiệt 75 °C để phá màng thụ động, đúng tỉ lệ 1:6:3',
    noteEn: 'Auto-heats to 75 °C to break passivation (1:6:3)',
  },
  {
    label: 'Fe + HNO₃ đặc nguội',
    equation: 'Fe + HNO3 (đặc, nguội)',
    noteVi: 'Minh họa thụ động hóa không thoát khí',
    noteEn: 'Demonstrates passivation at 25 °C',
  },
  {
    label: 'KMnO₄ + FeSO₄ (H⁺)',
    equation: '2KMnO4 + 10FeSO4 + 8H2SO4 → 5Fe2(SO4)3 + 2MnSO4 + K2SO4 + 8H2O',
    noteVi: 'Acid được rót trước KMnO₄ nên khử tím MnO₄⁻ → Mn²⁺ không màu',
    noteEn: 'Acid added before KMnO₄ so purple MnO₄⁻ reduces to Mn²⁺',
  },
  {
    label: 'CuSO₄ + NH₃ dư',
    equation: 'CuSO4 + 4NH3 (dư) → [Cu(NH3)4]SO4',
    noteVi: 'Tách 2 nấc: tạo Cu(OH)₂↓ rồi tan hết thành [Cu(NH₃)₄]²⁺ xanh lam đậm',
    noteEn: '2-step: Cu(OH)₂↓ then dissolves into royal blue [Cu(NH₃)₄]SO₄',
  },
  {
    label: 'Na₂CO₃ + 2HCl',
    equation: 'Na2CO3 + 2HCl → 2NaCl + CO2 + H2O',
    noteVi: 'Tự tách 2 nấc tạo HCO₃⁻ rồi sủi bọt CO₂',
    noteEn: 'Stepwise carbonate neutralization',
  },
  {
    label: 'Cu + 4HNO₃ đặc',
    equation: 'Cu + 4HNO3 (đặc) → Cu(NO3)2 + 2NO2 + 2H2O',
    noteVi: 'Thoát khí nâu đỏ NO₂ ⇌ N₂O₄ theo đúng tỉ lệ 1:4:2',
    noteEn: 'Brown NO₂ gas evolution (1:4:2)',
  },
  {
    label: 'AgNO₃ + NaCl + 2NH₃',
    equation: 'AgNO3 + NaCl + 2NH3 (dư) → [Ag(NH3)2]Cl + NaNO3',
    noteVi: 'Kết tủa trắng AgCl rồi tan trong NH₃ dư tạo phức tan',
    noteEn: 'AgCl↓ dissolves in excess NH₃ forming [Ag(NH₃)₂]Cl',
  },
];

// Map normalized ASCII formula -> reagentId (dilute/default)
const FORMULA_TO_ID: Record<string, { id: string; concId?: string }> = {
  h2o: { id: 'H2O' },
  nuoc: { id: 'H2O' },
  'pb(no3)2': { id: 'PbNO32' },
  pbno32: { id: 'PbNO32' },
  ki: { id: 'KI' },
  nai: { id: 'NaI' },
  nabr: { id: 'NaBr' },
  br2: { id: 'Br2' },
  kio3: { id: 'KIO3' },
  kmno4: { id: 'KMnO4' },
  hcl: { id: 'HCl', concId: 'HCl_conc' },
  h2so4: { id: 'H2SO4', concId: 'H2SO4_conc' },
  hno3: { id: 'HNO3' },
  ch3cooh: { id: 'CH3COOH' },
  naoh: { id: 'NaOH' },
  nh3: { id: 'NH3' },
  nh4oh: { id: 'NH3' },
  kscn: { id: 'KSCN' },
  'ca(oh)2': { id: 'CaOH2' },
  caoh2: { id: 'CaOH2' },
  feo: { id: 'FeO' },
  fe2o3: { id: 'Fe2O3' },
  feso4: { id: 'FeSO4' },
  'fe2(so4)3': { id: 'Fe2SO43' },
  fe2so43: { id: 'Fe2SO43' },
  nacl: { id: 'NaCl' },
  agno3: { id: 'AgNO3' },
  cuso4: { id: 'CuSO4' },
  fecl3: { id: 'FeCl3' },
  alcl3: { id: 'AlCl3' },
  bacl2: { id: 'BaCl2' },
  na2co3: { id: 'Na2CO3' },
  nahco3: { id: 'NaHCO3' },
  nh4no3: { id: 'NH4NO3' },
  caco3: { id: 'CaCO3' },
  zn: { id: 'Zn' },
  mg: { id: 'Mg' },
  fe: { id: 'Fe' },
  cu: { id: 'Cu' },
};

function stripParentheticalNotes(raw: string): string {
  return raw
    .replace(
      /\((?:aq|s|l|g|r|dd|đ|d|dac|đặc|loang|loãng|nong|nóng|nguoi|nguội|du|dư|conc|dil|dilute|excess|heat|hot|cold|t°|to|↓|↑|[^)]{0,32}(?:đặc|loãng|nóng|nguội|dư|conc|heat|excess|t°|môi trường)[^)]{0,32})\)/gi,
      ''
    )
    .replace(/\b(?:đặc|loãng|nóng|nguội|dư)\b/gi, '')
    .replace(/[↓↑]/g, '')
    .trim();
}

function normalizeSubscriptsKeepCase(raw: string): string {
  const subMap: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  };
  return raw
    .split('')
    .map((ch) => subMap[ch] ?? ch)
    .join('')
    .replace(/\s+/g, '');
}

/**
 * Parses a chemical formula (supports nested () and [], unicode subscripts normalized, case preserved)
 * into an element count map for stoichiometry / balance verification.
 */
function parseFormulaAtoms(formulaRaw: string): Record<string, number> | null {
  const stripped = stripParentheticalNotes(formulaRaw);
  const cleaned = normalizeSubscriptsKeepCase(stripped).replace(/\d*[+-]$/, '');
  if (!cleaned) return null;

  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i++;
    } else if (ch === ')' || ch === ']') {
      i++;
      let numStr = '';
      while (i < cleaned.length && /\d/.test(cleaned[i])) {
        numStr += cleaned[i++];
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) return null;
      const parent = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        parent[el] = (parent[el] ?? 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i++;
      while (i < cleaned.length && /[a-z]/.test(cleaned[i])) {
        sym += cleaned[i++];
      }
      let numStr = '';
      while (i < cleaned.length && /\d/.test(cleaned[i])) {
        numStr += cleaned[i++];
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack[stack.length - 1];
      top[sym] = (top[sym] ?? 0) + mult;
    } else if (ch === '·' || ch === '.') {
      i++;
    } else {
      return null;
    }
  }

  if (stack.length !== 1) return null;
  return stack[0];
}

function sumSideAtoms(sideText: string): Record<string, number> | null {
  const terms = sideText
    .split(/\s*\+\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (terms.length === 0) return null;

  const total: Record<string, number> = {};
  for (const term of terms) {
    const cleaned = stripParentheticalNotes(term).trim();
    if (!cleaned) continue;
    const coeffMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
    const coeff = coeffMatch ? Number(coeffMatch[1]) : 1;
    const formula = coeffMatch ? coeffMatch[2] : cleaned;
    const atoms = parseFormulaAtoms(formula);
    if (!atoms) return null;
    for (const [el, cnt] of Object.entries(atoms)) {
      total[el] = (total[el] ?? 0) + cnt * coeff;
    }
  }
  return total;
}

function checkAtomBalance(lhs: string, rhs: string | null): AtomBalanceCheck {
  if (!rhs) return { checked: false, isBalanced: true, mismatches: [] };
  const lhsAtoms = sumSideAtoms(lhs);
  const rhsAtoms = sumSideAtoms(rhs);
  if (!lhsAtoms || !rhsAtoms) return { checked: false, isBalanced: true, mismatches: [] };

  const allEls = Array.from(new Set([...Object.keys(lhsAtoms), ...Object.keys(rhsAtoms)])).sort();
  const mismatches: Array<{ element: string; lhs: number; rhs: number }> = [];
  for (const el of allEls) {
    const l = Math.round((lhsAtoms[el] ?? 0) * 1000) / 1000;
    const r = Math.round((rhsAtoms[el] ?? 0) * 1000) / 1000;
    if (Math.abs(l - r) > 1e-3) {
      mismatches.push({ element: el, lhs: l, rhs: r });
    }
  }
  return { checked: true, isBalanced: mismatches.length === 0, mismatches };
}

/**
 * Computes exact stoichiometric laboratory doses preserving EVERY reactant's coefficient ratio.
 * Scales down baseMol globally if any aqueous reactant would exceed its lab maxMolarity.
 */
function buildStoichiometricDoses(
  items: Array<{ reagentId: string; coeff: number; isExcess: boolean; isConc: boolean }>
): Array<{ volumeMl?: number; molarity?: number; grams?: number }> {
  const hasConcHNO3 = items.some((i) => i.reagentId === 'HNO3' && i.isConc);
  const hasConcH2SO4 = items.some((i) => i.reagentId === 'H2SO4_conc');
  const maxC = Math.max(1, ...items.filter((i) => i.reagentId !== 'H2O').map((i) => i.coeff));

  // Initial base reaction scale in mol (1 unit of coeff = baseMol)
  let baseMol = 0.0025; // 2.5 mmol
  if (hasConcHNO3 || hasConcH2SO4) {
    // Use realistic solid metal scale (~0.015–0.02 mol) with conc. 12 M / 18 M acid
    baseMol = maxC >= 6 ? 0.014 : 0.018;
  } else if (maxC >= 6) {
    baseMol = 0.0005; // keeps KMnO4 near vivid ~0.04 M while preserving EXACT 2:10:8 ratio!
  }

  // Respect maxMolarity across ALL aqueous reactants simultaneously (shrink baseMol proportionally!)
  for (const it of items) {
    const def = getReagentById(it.reagentId);
    if (def.id === 'H2O' || def.phase === 's') continue;
    const volL = (it.isExcess ? 0.035 : 0.025);
    const maxM = it.reagentId === 'HNO3' && it.isConc ? 14.0 : (def.maxMolarity ?? 2.0);
    const reqM = (baseMol * it.coeff * (it.isExcess ? 1.5 : 1.0)) / volL;
    if (reqM > maxM) {
      baseMol = Math.min(baseMol, (maxM * volL) / (it.coeff * (it.isExcess ? 1.5 : 1.0)));
    }
  }

  return items.map((it) => {
    const def = getReagentById(it.reagentId);
    if (def.id === 'H2O') {
      return { volumeMl: Math.min(50, Math.max(10, Math.round(15 * Math.min(3, it.coeff)))) };
    }
    if (def.phase === 's') {
      const exactG = baseMol * it.coeff * def.molarMass * (it.isExcess ? 1.3 : 1.0);
      return { grams: Number(Math.max(0.2, Math.min(15, exactG)).toFixed(2)) };
    }
    if (def.id === 'HNO3' && it.isConc) {
      const targetMol = baseMol * it.coeff * (it.isExcess ? 1.2 : 1.05);
      const volMl = Math.min(50, Math.max(10, Math.round((targetMol / 12.0) * 1000)));
      return { volumeMl: volMl, molarity: 12.0 };
    }
    if (def.id === 'HCl_conc' || def.id === 'H2SO4_conc') {
      const concM = def.defaultMolarity ?? 12.0;
      const targetMol = baseMol * it.coeff * (it.isExcess ? 1.2 : 1.05);
      const volMl = Math.min(45, Math.max(10, Math.round((targetMol / concM) * 1000)));
      return { volumeMl: volMl, molarity: concM };
    }

    const volMl = it.isExcess ? 35 : 25;
    const exactM = (baseMol * it.coeff * (it.isExcess ? 1.5 : 1.0)) / (volMl / 1000);
    // Keep 3 decimal precision for dilute solutions like KMnO4 (0.040 M) so mole ratio stays exact!
    const roundedM = exactM < 0.15 ? Number(exactM.toFixed(3)) : Number(exactM.toFixed(2));
    return {
      volumeMl: volMl,
      molarity: Math.max(0.01, Math.min(def.maxMolarity ?? 2.0, roundedM)),
    };
  });
}

/**
 * Parses a chemical equation (LHS or LHS -> RHS) into real executable 3D lab steps.
 * Supports Vietnamese & English condition hints (đặc, nóng, t°, nguội, dư, conc, heat, excess)
 * and verifies atom balance when both sides are provided.
 */
export function parseChemicalEquation(rawInput: string): ParsedEquationResult {
  const raw = rawInput.trim();
  const emptyBalance: AtomBalanceCheck = { checked: false, isBalanced: true, mismatches: [] };
  if (!raw) {
    return {
      ok: false,
      raw,
      lhs: '',
      rhs: null,
      steps: [],
      unknownTokens: [],
      detectedHeatC: null,
      detectedConc: false,
      detectedCold: false,
      detectedExcess: false,
      suggestedVessel: 'beaker',
      balance: emptyBalance,
      errorVi: 'Hãy nhập phương trình hóa học (vd: Pb(NO3)2 + 2KI → PbI2 + 2KNO3).',
      errorEn: 'Enter a chemical equation (e.g. Pb(NO3)2 + 2KI → PbI2 + 2KNO3).',
    };
  }

  // Split on reaction arrows: ->, -->, ⟶, —>, →, =>, ⇌, <=>, = (with optional (t°) annotation)
  const arrowParts = raw.split(/\s*(?:<=>|⇌|-->|⟶|—>|->|→|=>|=)(?:\s*\(?t°?\)?)?\s*/);
  const lhs = (arrowParts[0] ?? '').trim();
  const rhs = arrowParts.length > 1 ? arrowParts.slice(1).join(' → ').trim() : null;

  const fullNorm = raw.toLowerCase();
  const detectedConc = /(?:đặc|\bdac\b|\bconc\b|\(\s*đ\s*[,)])/i.test(fullNorm);
  const detectedCold = /(?:nguội|\bnguoi\b|\bcold\b)/i.test(fullNorm);
  const detectedHeat = /(?:nóng|\bnong\b|t°|\bt\s*o\b|đun|\bheat\b|\bhot\b)/i.test(fullNorm);
  const detectedExcessGlobal = /(?:dư|\bdu\b|\bexcess\b)/i.test(fullNorm);

  let detectedHeatC: number | null = null;
  if (detectedHeat && !detectedCold) {
    const tempMatch = raw.match(/(\d{2,3})\s*°\s*c/i);
    detectedHeatC = tempMatch ? Math.min(100, Math.max(40, Number(tempMatch[1]))) : 75;
  }

  const rawTerms = lhs
    .split(/\s*\+\s*/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTerms.length === 0) {
    return {
      ok: false,
      raw,
      lhs,
      rhs,
      steps: [],
      unknownTokens: [],
      detectedHeatC,
      detectedConc,
      detectedCold,
      detectedExcess: detectedExcessGlobal,
      suggestedVessel: 'beaker',
      balance: emptyBalance,
      errorVi: 'Không tìm thấy chất tham gia ở vế trái.',
      errorEn: 'No reactants found on the left-hand side.',
    };
  }

  const intermediate: Array<{
    reagentId: string;
    formula: string;
    coeff: number;
    isExcess: boolean;
    isConc: boolean;
  }> = [];
  const unknownTokens: string[] = [];

  for (const term of rawTerms) {
    const termConc = detectedConc || /(?:đặc|\bdac\b|\bconc\b|\(\s*đ\s*[,)])/i.test(term);
    const termExcess = /(?:dư|\bdu\b|\bexcess\b)/i.test(term);
    const cleaned = stripParentheticalNotes(term);
    const normTerm = normalizeChemSearch(cleaned).replace(/\s+/g, '');

    const coeffMatch = normTerm.match(/^(\d+(?:\.\d+)?)(.+)$/);
    const coeff = coeffMatch ? Math.max(0.1, Number(coeffMatch[1])) : 1;
    const formulaKey = (coeffMatch ? coeffMatch[2] : normTerm).replace(/\s+/g, '');

    const mapped = FORMULA_TO_ID[formulaKey];
    if (!mapped) {
      unknownTokens.push(cleaned || term);
      continue;
    }

    const chosenId = termConc && mapped.concId ? mapped.concId : mapped.id;
    const def = getReagentById(chosenId);
    intermediate.push({
      reagentId: def.id,
      formula: def.formula,
      coeff,
      isExcess: termExcess,
      isConc: termConc && (def.id === 'HNO3' || def.id === 'HCl_conc' || def.id === 'H2SO4_conc'),
    });
  }

  const balance = checkAtomBalance(lhs, rhs);

  if (intermediate.length === 0) {
    return {
      ok: false,
      raw,
      lhs,
      rhs,
      steps: [],
      unknownTokens,
      detectedHeatC,
      detectedConc,
      detectedCold,
      detectedExcess: detectedExcessGlobal,
      suggestedVessel: 'beaker',
      balance,
      errorVi: `Chưa nhận diện được chất: ${unknownTokens.join(', ')}.`,
      errorEn: `Unrecognized reagent(s): ${unknownTokens.join(', ')}.`,
    };
  }

  const flaggedItems = intermediate.map((it, idx) => ({
    ...it,
    isExcess:
      it.isExcess || (detectedExcessGlobal && idx === intermediate.length - 1 && intermediate.length > 1),
  }));
  const doses = buildStoichiometricDoses(flaggedItems);
  const steps: ParsedEquationStep[] = flaggedItems.map((it, idx) => ({
    ...it,
    opts: doses[idx],
  }));

  const hasGasRisk = steps.some((s) =>
    ['HNO3', 'H2SO4_conc', 'HCl', 'HCl_conc'].includes(s.reagentId) &&
    steps.some((m) => ['Fe', 'Cu', 'Zn', 'Mg', 'Na2CO3', 'NaHCO3', 'CaCO3'].includes(m.reagentId))
  );
  const suggestedVessel: 'beaker' | 'erlenmeyer' | 'test_tube' = hasGasRisk
    ? 'erlenmeyer'
    : 'beaker';

  if (unknownTokens.length > 0) {
    return {
      ok: false,
      raw,
      lhs,
      rhs,
      steps,
      unknownTokens,
      detectedHeatC,
      detectedConc,
      detectedCold,
      detectedExcess: detectedExcessGlobal,
      suggestedVessel,
      balance,
      errorVi: `Chất chưa có trong tủ hóa chất: ${unknownTokens.join(', ')}.`,
      errorEn: `Reagent(s) not yet in shelf: ${unknownTokens.join(', ')}.`,
    };
  }

  return {
    ok: true,
    raw,
    lhs,
    rhs,
    steps,
    unknownTokens: [],
    detectedHeatC,
    detectedConc,
    detectedCold,
    detectedExcess: detectedExcessGlobal,
    suggestedVessel,
    balance,
  };
}
