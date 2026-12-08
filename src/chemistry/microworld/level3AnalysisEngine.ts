import {
  computeMolarMassFromCounts,
  detectFunctionalGroupsFromFormula,
  formatPlainToSubscript,
  parseFormulaElements,
} from '../compoundAnalytics';
import {
  analyzeReactionDeeply,
  balanceChemicalEquation,
  type FullReactionAnalysis,
} from '../reactionEngine';
import {
  solveAcidBasePh,
  solveChemicalEquilibrium,
  type AcidBaseSolutionReport,
  type AcidBaseSpecies,
  type EquilibriumReactionPreset,
  type EquilibriumResult,
} from './grade11Engines';
import type { PolymerCatalogItem } from './grade12Engines';

// =========================================================================
// SHARED LEVEL 3 SCIENTIFIC ANALYSIS & PROVENANCE FRAMEWORK
// =========================================================================

export type ScientificProvenance =
  | 'EXPERIMENTAL'
  | 'REFERENCE'
  | 'COMPUTED'
  | 'APPROXIMATE'
  | 'ILLUSTRATIVE';

export const PROVENANCE_META: Record<
  ScientificProvenance,
  { labelVi: string; shortTag: string; descVi: string }
> = {
  EXPERIMENTAL: {
    labelVi: 'Thực nghiệm đo',
    shortTag: 'EXPERIMENTAL',
    descVi: 'Số liệu đo đạc thực nghiệm chuẩn hoá từ tài liệu phân tích.',
  },
  REFERENCE: {
    labelVi: 'Dữ liệu chuẩn (Reference)',
    shortTag: 'REFERENCE',
    descVi: 'Hằng số chuẩn (Ka, Kb, E°, ΔfH°, phổ chuẩn) từ tài liệu khoa học.',
  },
  COMPUTED: {
    labelVi: 'Tính toán xác định',
    shortTag: 'COMPUTED',
    descVi: 'Kết quả giải bằng phương trình định lượng xác định (RREF, ICE, Nernst, Faraday, bảo toàn).',
  },
  APPROXIMATE: {
    labelVi: 'Xấp xỉ mô hình',
    shortTag: 'APPROXIMATE',
    descVi: 'Tính toán dựa trên giả thiết đơn giản hoá (hệ số hoạt độ ≈ 1, động học bậc giả).',
  },
  ILLUSTRATIVE: {
    labelVi: 'Minh họa giáo dục',
    shortTag: 'ILLUSTRATIVE',
    descVi: 'Mô phỏng trực quan định tính phục vụ giảng dạy, không thay thế mô phỏng động lực học lượng tử.',
  },
};

export interface ElementConservationRow {
  element: string;
  lhsAtoms: number;
  rhsAtoms: number;
  conserved: boolean;
}

export interface StoichReactantInput {
  formulaPlain: string;
  amount: number;
  unit: 'mol' | 'g';
}

export interface StoichSpeciesOutcome {
  formulaPlain: string;
  formulaSubscript: string;
  coefficient: number;
  molarMass: number;
  initialMol: number;
  reactedOrFormedMol: number;
  finalMol: number;
  finalMassG: number;
  role: 'limiting' | 'excess' | 'product';
}

export interface StoichiometryReport {
  valid: boolean;
  validationErrors: string[];
  balancedEquationVi: string;
  conservation: ElementConservationRow[];
  allAtomsConserved: boolean;
  chargeConservedNoteVi: string;
  limitingFormula: string;
  extentXiMol: number;
  yieldPct: number;
  reactantOutcomes: StoichSpeciesOutcome[];
  productOutcomes: StoichSpeciesOutcome[];
  deepAnalysis: FullReactionAnalysis | null;
  stepsVi: string[];
  provenance: ScientificProvenance;
}

export function solveStoichiometry(
  rawEquation: string,
  reactantInputs: Array<{ amount: number; unit: 'mol' | 'g' }>,
  yieldPct = 100
): StoichiometryReport {
  const validationErrors: string[] = [];
  if (yieldPct <= 0 || yieldPct > 100 || !Number.isFinite(yieldPct)) {
    validationErrors.push('Hiệu suất phản ứng phải nằm trong khoảng (0%, 100%].');
  }
  reactantInputs.forEach((inp, idx) => {
    if (!Number.isFinite(inp.amount) || inp.amount < 0) {
      validationErrors.push(`Lượng chất tham gia #${idx + 1} không được âm hoặc NaN.`);
    }
  });

  const deep = analyzeReactionDeeply(rawEquation);
  const balanced = deep?.balanced ?? balanceChemicalEquation(rawEquation);

  if (!balanced.valid) {
    return {
      valid: false,
      validationErrors: [balanced.errorVi ?? 'Phương trình hoá học không hợp lệ.', ...validationErrors],
      balancedEquationVi: '',
      conservation: [],
      allAtomsConserved: false,
      chargeConservedNoteVi: 'Chưa thể kiểm tra bảo toàn điện tích khi phương trình chưa cân bằng.',
      limitingFormula: '—',
      extentXiMol: 0,
      yieldPct: Math.min(100, Math.max(0.1, yieldPct || 100)),
      reactantOutcomes: [],
      productOutcomes: [],
      deepAnalysis: deep,
      stepsVi: [],
      provenance: 'COMPUTED',
    };
  }

  // Exact element atom conservation check across LHS & RHS
  const lhsMap = new Map<string, number>();
  const rhsMap = new Map<string, number>();
  for (const r of balanced.reactants) {
    const counts = parseFormulaElements(r.formulaPlain);
    for (const [el, cnt] of Object.entries(counts)) {
      lhsMap.set(el, (lhsMap.get(el) ?? 0) + cnt * r.coefficient);
    }
  }
  for (const p of balanced.products) {
    const counts = parseFormulaElements(p.formulaPlain);
    for (const [el, cnt] of Object.entries(counts)) {
      rhsMap.set(el, (rhsMap.get(el) ?? 0) + cnt * p.coefficient);
    }
  }
  const allEls = [...new Set([...lhsMap.keys(), ...rhsMap.keys()])];
  const conservation: ElementConservationRow[] = allEls.map((el) => {
    const l = lhsMap.get(el) ?? 0;
    const r = rhsMap.get(el) ?? 0;
    return { element: el, lhsAtoms: l, rhsAtoms: r, conserved: l === r };
  });
  const allAtomsConserved = conservation.length > 0 && conservation.every((c) => c.conserved);

  const safeYield = Math.min(100, Math.max(0.1, Number.isFinite(yieldPct) ? yieldPct : 100));
  const yFrac = safeYield / 100;

  // Convert reactant inputs to moles and compute limiting extent xi = min(n_i / coeff_i)
  const rMeta = balanced.reactants.map((r, i) => {
    const counts = parseFormulaElements(r.formulaPlain);
    const molarMass = Math.max(1, computeMolarMassFromCounts(counts));
    const inp = reactantInputs[i] ?? { amount: r.coefficient, unit: 'mol' as const };
    const safeAmt = Math.max(0, Number.isFinite(inp.amount) ? inp.amount : 0);
    const initialMol = inp.unit === 'g' ? safeAmt / molarMass : safeAmt;
    const ratio = initialMol / r.coefficient;
    return { ...r, molarMass, initialMol, ratio };
  });

  if (rMeta.every((r) => r.initialMol <= 0)) {
    validationErrors.push('Cần ít nhất một chất tham gia có số mol dương (> 0).');
  }

  let minRatio = Infinity;
  let limitingIdx = 0;
  rMeta.forEach((r, idx) => {
    if (r.ratio < minRatio) {
      minRatio = r.ratio;
      limitingIdx = idx;
    }
  });
  const theoreticalXi = Number.isFinite(minRatio) ? Math.max(0, minRatio) : 0;
  const actualXi = theoreticalXi * yFrac;

  const reactantOutcomes: StoichSpeciesOutcome[] = rMeta.map((r, idx) => {
    const reacted = r.coefficient * actualXi;
    const remaining = Math.max(0, r.initialMol - reacted);
    const isLimiting = idx === limitingIdx || Math.abs(r.ratio - minRatio) < 1e-9;
    return {
      formulaPlain: r.formulaPlain,
      formulaSubscript: r.formulaSubscript,
      coefficient: r.coefficient,
      molarMass: r.molarMass,
      initialMol: r.initialMol,
      reactedOrFormedMol: reacted,
      finalMol: remaining,
      finalMassG: remaining * r.molarMass,
      role: isLimiting ? 'limiting' : 'excess',
    };
  });

  const productOutcomes: StoichSpeciesOutcome[] = balanced.products.map((p) => {
    const counts = parseFormulaElements(p.formulaPlain);
    const molarMass = Math.max(1, computeMolarMassFromCounts(counts));
    const theoMol = p.coefficient * theoreticalXi;
    const actualMol = p.coefficient * actualXi;
    return {
      formulaPlain: p.formulaPlain,
      formulaSubscript: p.formulaSubscript,
      coefficient: p.coefficient,
      molarMass,
      initialMol: 0,
      reactedOrFormedMol: theoMol,
      finalMol: actualMol,
      finalMassG: actualMol * molarMass,
      role: 'product',
    };
  });

  const stepsVi: string[] = [
    `1. Phương trình đã cân bằng (RREF): ${balanced.balancedStringSubscript}.`,
    `2. Bảo toàn nguyên tố: ${conservation.map((c) => `${c.element}(${c.lhsAtoms}=${c.rhsAtoms})`).join(', ')}.`,
    ...reactantOutcomes.map(
      (r) =>
        `3. Chất ${r.formulaSubscript}: n₀ = ${r.initialMol.toFixed(4)} mol (M = ${r.molarMass.toFixed(1)}) → tỉ lệ n₀/ν = ${(r.initialMol / r.coefficient).toFixed(4)} ${r.role === 'limiting' ? '← CHẤT HẾT TRƯỚC (Limiting)' : '(Dư)'}.`
    ),
    `4. Số mol phản ứng chuẩn ξ_lt = ${theoreticalXi.toFixed(4)} mol; với hiệu suất H = ${safeYield.toFixed(1)}% ⇒ ξ_tt = ${actualXi.toFixed(4)} mol.`,
    ...productOutcomes.map(
      (p) =>
        `5. Sản phẩm ${p.formulaSubscript}: Lý thuyết ${p.reactedOrFormedMol.toFixed(4)} mol (${(p.reactedOrFormedMol * p.molarMass).toFixed(2)} g) · Thực tế ${p.finalMol.toFixed(4)} mol (${p.finalMassG.toFixed(2)} g).`
    ),
  ];

  return {
    valid: validationErrors.length === 0,
    validationErrors,
    balancedEquationVi: balanced.balancedStringSubscript,
    conservation,
    allAtomsConserved,
    chargeConservedNoteVi: 'Các phân tử trung hòa điện: Σ điện tích vế trái = 0 = Σ điện tích vế phải.',
    limitingFormula: reactantOutcomes[limitingIdx]?.formulaSubscript ?? '—',
    extentXiMol: theoreticalXi,
    yieldPct: safeYield,
    reactantOutcomes,
    productOutcomes,
    deepAnalysis: deep,
    stepsVi,
    provenance: 'COMPUTED',
  };
}

// =========================================================================
// B. EQUILIBRIUM WITH CATALYST KINETICS (INVARIANT Kc)
// =========================================================================

export interface EquilibriumKineticPoint {
  t: number;
  a: number;
  b: number;
  c: number;
  d: number;
  vForward: number;
  vReverse: number;
  qInstant: number;
}

export interface EquilibriumKineticsResult extends EquilibriumResult {
  hasCatalyst: boolean;
  rateMultiplier: number;
  kineticPoints: EquilibriumKineticPoint[];
  catalystNoteVi: string;
}

export function solveEquilibriumWithKinetics(
  preset: EquilibriumReactionPreset,
  initialConc: [number, number, number, number],
  temperatureK: number,
  pressureMultiplier: number,
  hasCatalyst: boolean
): EquilibriumKineticsResult {
  const base = solveChemicalEquilibrium(preset, initialConc, temperatureK, pressureMultiplier);
  // Catalyst lowers Ea -> accelerates both forward & reverse rate constants identically (does NOT alter Kc or equilibrium concentrations)
  const tempRateScale = Math.exp(Math.max(-2, Math.min(2.2, (temperatureK - 298.15) / 180)));
  const catalystFactor = hasCatalyst ? 2.4 : 1.0;
  const kEff = 0.52 * tempRateScale * catalystFactor;

  const [aS, bS, cS, dS] = preset.stoich;
  const maxRateBase = Math.max(0.2, (base.initial[0] + base.initial[1] + 0.5) * 0.45 * catalystFactor * tempRateScale);
  const vEq = 0.28 * maxRateBase;

  const kineticPoints: EquilibriumKineticPoint[] = Array.from({ length: 26 }, (_, idx) => {
    const t = (idx / 25) * 10;
    const f = 1 - Math.exp(-kEff * t);
    const a = Number((base.initial[0] + base.change[0] * f).toFixed(4));
    const b = Number((base.initial[1] + base.change[1] * f).toFixed(4));
    const c = Number((base.initial[2] + base.change[2] * f).toFixed(4));
    const d = Number((base.initial[3] + base.change[3] * f).toFixed(4));

    const num = (cS > 0 ? Math.pow(Math.max(1e-9, c), cS) : 1) * (dS > 0 ? Math.pow(Math.max(1e-9, d), dS) : 1);
    const den = (aS > 0 ? Math.pow(Math.max(1e-9, a), aS) : 1) * (bS > 0 ? Math.pow(Math.max(1e-9, b), bS) : 1);
    const qInstant = num / den;

    const movingForward = base.change[2] >= 0;
    const decay = Math.exp(-kEff * t);
    const vForward = Number((movingForward ? vEq + (maxRateBase - vEq) * decay : vEq * (1 - 0.65 * decay)).toFixed(4));
    const vReverse = Number((movingForward ? vEq * (1 - 0.85 * decay) : vEq + (maxRateBase - vEq) * decay).toFixed(4));

    return { t: Number(t.toFixed(2)), a, b, c, d, vForward, vReverse, qInstant };
  });

  const catalystNoteVi = hasCatalyst
    ? `Đang bật XÚC TÁC: Hạ năng lượng hoạt hóa Ea → tốc độ thuận (v_t) và nghịch (v_n) tăng đều ~${catalystFactor.toFixed(1)}×, rút ngắn thời gian đạt cân bằng nhưng KHÔNG đổi Kc = ${base.kcEffective.toPrecision(3)} hay thành phần cân bằng.`
    : `Không có xúc tác: Hệ tiến tới cân bằng với tốc độ nền k_eff = ${kEff.toFixed(2)}. Bật xúc tác để quan sát v_t = v_n sớm hơn mà Kc giữ nguyên.`;

  return {
    ...base,
    hasCatalyst,
    rateMultiplier: catalystFactor,
    kineticPoints,
    catalystNoteVi,
  };
}

// =========================================================================
// C. ACID-BASE VOLUME / DILUTION & STRONG vs WEAK COMPARISON
// =========================================================================

export interface AcidBaseDilutionReport {
  initialReport: AcidBaseSolutionReport;
  dilutedReport: AcidBaseSolutionReport;
  strongEquivPh: number;
  cInitialM: number;
  cDilutedM: number;
  vTotalMl: number;
  dilutionFactor: number;
  assumptionsVi: string[];
  validationError: string | null;
}

export function solveAcidBaseDilution(
  species: AcidBaseSpecies,
  initialConcM: number,
  vInitMl: number,
  vWaterAddedMl: number,
  conjugateSaltConcM = 0
): AcidBaseDilutionReport {
  const validC = Number.isFinite(initialConcM) && initialConcM > 0;
  const validV = Number.isFinite(vInitMl) && vInitMl > 0 && Number.isFinite(vWaterAddedMl) && vWaterAddedMl >= 0;
  const validationError = !validC || !validV ? 'Nồng độ và thể tích ban đầu phải > 0; thể tích nước pha loãng >= 0.' : null;

  const safeC = Math.max(1e-6, validC ? initialConcM : 0.1);
  const safeVi = Math.max(1, validV ? vInitMl : 50);
  const safeVw = Math.max(0, validV ? vWaterAddedMl : 0);
  const vTotalMl = safeVi + safeVw;
  const dilutionFactor = vTotalMl / safeVi;
  const cDilutedM = safeC / dilutionFactor;
  const saltDilutedM = Math.max(0, conjugateSaltConcM) / dilutionFactor;

  const initialReport = solveAcidBasePh(species, safeC, Math.max(0, conjugateSaltConcM));
  const dilutedReport = solveAcidBasePh(species, cDilutedM, saltDilutedM);

  const isAcid = species.kind === 'strong_acid' || species.kind === 'weak_acid';
  const strongEquivPh = isAcid
    ? Math.max(0, -Math.log10(cDilutedM + 1e-7))
    : Math.min(14, 14 + Math.log10(cDilutedM + 1e-7));

  const assumptionsVi = [
    'Giải phương trình bảo toàn điện tích chính xác tại 25 °C (Kw = 1,0×10⁻¹⁴), hệ số hoạt độ γᵢ ≈ 1.',
    `Khi pha loãng ${dilutionFactor.toFixed(2)}× (V: ${safeVi.toFixed(0)} → ${vTotalMl.toFixed(0)} mL), nồng độ giảm còn ${cDilutedM.toFixed(4)} M.`,
    species.kind === 'weak_acid' || species.kind === 'weak_base'
      ? `So sánh cùng nồng độ ${cDilutedM.toFixed(4)} M: Chất điện li mạnh tương ứng có pH = ${strongEquivPh.toFixed(2)} vs. ${species.formula} yếu có pH = ${dilutedReport.pH.toFixed(2)} (α = ${dilutedReport.ionizationDegreeAlphaPct.toFixed(2)}%).`
      : `Chất điện li mạnh phân li 100%; ở rất loãng (< 10⁻⁶ M) đã tự động tính thêm H⁺/OH⁻ từ sự tự điện li của nước.`,
  ];

  return {
    initialReport,
    dilutedReport,
    strongEquivPh,
    cInitialM: safeC,
    cDilutedM,
    vTotalMl,
    dilutionFactor,
    assumptionsVi,
    validationError,
  };
}

// =========================================================================
// D. HYDROCARBON, OXYGEN DERIVATIVES, POLYMERS & VALIDATED COORDINATION
// =========================================================================

export interface OrganicReactionModel {
  id: string;
  topicId: 'g11_hydrocarbon' | 'g11_derivatives';
  familyLabelVi: string;
  titleVi: string;
  reactionClassVi: string;
  equationRaw: string;
  functionalChangeVi: string;
  conditionVi: string;
  presetKey: string;
  defaultReactants: [number, number];
}

export const ORGANIC_REACTION_MODELS: OrganicReactionModel[] = [
  // Grade 11 Hydrocarbons
  {
    id: 'hc_alkane_sub',
    topicId: 'g11_hydrocarbon',
    familyLabelVi: 'Alkane',
    titleVi: 'Thế gốc tự do Cl₂ vào Methane',
    reactionClassVi: 'Phản ứng thế (Substitution · SR)',
    equationRaw: 'CH4 + Cl2 -> CH3Cl + HCl',
    functionalChangeVi: 'C(sp³)–H → C(sp³)–Cl (giữ nguyên cấu trúc tứ diện)',
    conditionVi: 'Ánh sáng khuếch tán (UV)',
    presetKey: 'methane',
    defaultReactants: [1.0, 1.2],
  },
  {
    id: 'hc_alkene_add',
    topicId: 'g11_hydrocarbon',
    familyLabelVi: 'Alkene',
    titleVi: 'Cộng hợp H₂ vào Ethylene',
    reactionClassVi: 'Phản ứng cộng (Addition · AE)',
    equationRaw: 'C2H4 + H2 -> C2H6',
    functionalChangeVi: 'C=C (sp², phẳng 120°) → C–C (sp³, tứ diện 109,5°)',
    conditionVi: 'Xúc tác Ni, t°',
    presetKey: 'ethene',
    defaultReactants: [1.5, 1.0],
  },
  {
    id: 'hc_alkyne_add',
    topicId: 'g11_hydrocarbon',
    familyLabelVi: 'Alkyne',
    titleVi: 'Hiđro hóa hoàn toàn Acetylene',
    reactionClassVi: 'Phản ứng cộng 2 giai đoạn (Addition)',
    equationRaw: 'C2H2 + H2 -> C2H6',
    functionalChangeVi: 'C≡C (sp, thẳng 180°) → C–C (sp³, tứ diện 109,5°)',
    conditionVi: 'Ni dư, t° (hoặc Lindlar dừng ở C₂H₄)',
    presetKey: 'ethyne',
    defaultReactants: [1.0, 2.5],
  },
  {
    id: 'hc_arene_comb',
    topicId: 'g11_hydrocarbon',
    familyLabelVi: 'Arene',
    titleVi: 'Đốt cháy hoàn toàn Benzene',
    reactionClassVi: 'Oxi hóa hoàn toàn (Combustion)',
    equationRaw: 'C6H6 + O2 -> CO2 + H2O',
    functionalChangeVi: 'Phá vỡ vòng thơm cộng hưởng → CO₂ + H₂O (toả nhiệt mạnh)',
    conditionVi: 'Khơi mào, dư O₂',
    presetKey: 'benzene',
    defaultReactants: [0.5, 4.0],
  },
  // Grade 11 Oxygen Derivatives
  {
    id: 'ox_alcohol_comb',
    topicId: 'g11_derivatives',
    familyLabelVi: 'Alcohol',
    titleVi: 'Oxi hóa Ethanol lên Acid Acetic',
    reactionClassVi: 'Oxi hóa hữu cơ (Oxidation)',
    equationRaw: 'C2H5OH + O2 -> CH3COOH + H2O',
    functionalChangeVi: '–CH₂OH (ancol bậc 1) → –COOH (axit cacboxylic)',
    conditionVi: 'Men giấm (25–30 °C)',
    presetKey: 'ethanol',
    defaultReactants: [1.0, 1.2],
  },
  {
    id: 'ox_aldehyde_red',
    topicId: 'g11_derivatives',
    familyLabelVi: 'Aldehyde / Ketone',
    titleVi: 'Khử Acetone bằng H₂ tạo Propan-2-ol',
    reactionClassVi: 'Phản ứng khử (Reduction)',
    equationRaw: 'C3H6O + H2 -> C3H8O',
    functionalChangeVi: 'Nhóm >C=O (sp², phẳng) → >CH–OH (ancol bậc 2, sp³)',
    conditionVi: 'Xúc tác Ni, t°',
    presetKey: 'acetone',
    defaultReactants: [1.0, 1.5],
  },
  {
    id: 'ox_acid_ester',
    topicId: 'g11_derivatives',
    familyLabelVi: 'Carboxylic Acid',
    titleVi: 'Este hóa Acetic Acid + Ethanol',
    reactionClassVi: 'Phản ứng este hóa (Esterification)',
    equationRaw: 'CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O',
    functionalChangeVi: '–COOH + –OH → nhóm chức –COO– (este mùi hoa quả)',
    conditionVi: 'H₂SO₄ đặc, đun hồi lưu',
    presetKey: 'acetic_acid',
    defaultReactants: [1.0, 1.5],
  },
  {
    id: 'ox_phenol_dehyd',
    topicId: 'g11_derivatives',
    familyLabelVi: 'Alcohol (Tách nước)',
    titleVi: 'Đề hiđrat hóa Ethanol tạo Ethylene',
    reactionClassVi: 'Phản ứng tách (Elimination)',
    equationRaw: 'C2H5OH -> C2H4 + H2O',
    functionalChangeVi: '–CH₂–CH₂–OH (sp³) → CH₂=CH₂ (nối đôi C=C sp²) + H₂O',
    conditionVi: 'H₂SO₄ đặc, 170 °C',
    presetKey: 'ethanol',
    defaultReactants: [2.0, 0],
  },
];

// Polymer Growth Quantitative Result
export interface PolymerGrowthReport {
  repeatingFormulaVi: string;
  reactionEquationVi: string;
  polymerMolarMass: number;
  theoreticalPolymerMassG: number;
  byproductMassG: number;
  polymerTypeLabelVi: string;
  provenance: ScientificProvenance;
}

export function solvePolymerGrowth(
  polymer: PolymerCatalogItem,
  monomerFeedMol: number,
  degreeN: number,
  yieldPct = 90
): PolymerGrowthReport {
  const n = Math.max(2, Math.round(degreeN));
  const feed = Math.max(0.01, monomerFeedMol);
  const y = Math.min(1, Math.max(0.01, yieldPct / 100));
  const polymerMolarMass = polymer.unitMass * n;
  const theoreticalPolymerMassG = feed * polymer.unitMass * y;
  const isCondensation = polymer.synthesisType.includes('Trùng ngưng');
  // Condensation releases 2 H2O per Nylon-6,6 / PET repeating unit
  const byproductMassG = isCondensation ? feed * 2 * 18 * y : 0;

  let repeatingFormulaVi = `(–CH₂–CH₂–)ₙ`;
  let reactionEquationVi = `n CH₂=CH₂ →(xt, t°, p) (–CH₂–CH₂–)ₙ`;
  if (polymer.id === 'pvc') {
    repeatingFormulaVi = `(–CH₂–CHCl–)ₙ`;
    reactionEquationVi = `n CH₂=CHCl →(xt, t°, p) (–CH₂–CHCl–)ₙ`;
  } else if (polymer.id === 'ps') {
    repeatingFormulaVi = `(–CH₂–CH(C₆H₅)–)ₙ`;
    reactionEquationVi = `n C₆H₅–CH=CH₂ →(xt, t°) (–CH₂–CH(C₆H₅)–)ₙ`;
  } else if (polymer.id === 'nylon66') {
    repeatingFormulaVi = `(–NH–(CH₂)₆–NH–CO–(CH₂)₄–CO–)ₙ`;
    reactionEquationVi = `n H₂N(CH₂)₆NH₂ + n HOOC(CH₂)₄COOH → Nilon-6,6 + 2n H₂O`;
  } else if (polymer.id === 'pet') {
    repeatingFormulaVi = `(–O–CH₂–CH₂–O–CO–C₆H₄–CO–)ₙ`;
    reactionEquationVi = `n C₂H₄(OH)₂ + n C₆H₄(COOH)₂ → Tơ PET + 2n H₂O`;
  }

  return {
    repeatingFormulaVi,
    reactionEquationVi,
    polymerMolarMass,
    theoreticalPolymerMassG,
    byproductMassG,
    polymerTypeLabelVi: isCondensation ? 'Trùng ngưng (tách H₂O)' : 'Trùng hợp (cộng liên tiếp)',
    provenance: 'COMPUTED',
  };
}

// Validated Coordination Ligand Matrix (strictly prevents invalid arbitrary ligand claims)
export interface LigandOption {
  id: 'nh3' | 'cn' | 'h2o' | 'cl';
  label: string;
  fieldStrengthVi: string;
}

export const LIGAND_OPTIONS: LigandOption[] = [
  { id: 'nh3', label: 'NH₃ (Ammine)', fieldStrengthVi: 'Trường trung bình–mạnh' },
  { id: 'cn', label: 'CN⁻ (Cyano)', fieldStrengthVi: 'Trường rất mạnh' },
  { id: 'h2o', label: 'H₂O (Aqua)', fieldStrengthVi: 'Trường trung bình' },
  { id: 'cl', label: 'Cl⁻ (Chloro)', fieldStrengthVi: 'Trường yếu' },
];

export const CENTRAL_METALS = [
  { id: 'cu2', label: 'Cu²⁺ (3d⁹)' },
  { id: 'fe3', label: 'Fe³⁺ (3d⁵)' },
  { id: 'ag1', label: 'Ag⁺ (4d¹⁰)' },
  { id: 'zn2', label: 'Zn²⁺ (3d¹⁰)' },
] as const;

export type CentralMetalId = (typeof CENTRAL_METALS)[number]['id'];

export interface CoordinationValidationResult {
  supported: boolean;
  formula: string;
  coordNumber: number | null;
  geometryVi: string;
  geometryKind: 'tetrahedral' | 'square-planar' | 'octahedral' | 'linear' | 'unsupported';
  hybridization: string;
  colorHex: string;
  noteVi: string;
  presetKey: string;
  provenance: ScientificProvenance;
}

const VALID_COORD_COMBINATIONS: Record<string, CoordinationValidationResult> = {
  'cu2_nh3': {
    supported: true,
    formula: '[Cu(NH₃)₄]²⁺',
    coordNumber: 4,
    geometryVi: 'Vuông phẳng (Square Planar)',
    geometryKind: 'square-planar',
    hybridization: 'dsp²',
    colorHex: '#2563EB',
    noteVi: 'Phức đồng–amoniac bền, màu xanh lam thẫm đặc trưng.',
    presetKey: 'complex_cu_nh3',
    provenance: 'REFERENCE',
  },
  'cu2_h2o': {
    supported: true,
    formula: '[Cu(H₂O)₆]²⁺',
    coordNumber: 6,
    geometryVi: 'Bát diện méo Jahn–Teller (Octahedral)',
    geometryKind: 'octahedral',
    hybridization: 'sp³d²',
    colorHex: '#38BDF8',
    noteVi: 'Ion Cu²⁺ hidrat hóa tạo màu xanh lam nhạt trong dung dịch nước.',
    presetKey: 'complex_fe_cn6',
    provenance: 'REFERENCE',
  },
  'cu2_cl': {
    supported: true,
    formula: '[CuCl₄]²⁻',
    coordNumber: 4,
    geometryVi: 'Tứ diện dẹt (Distorted Tetrahedral)',
    geometryKind: 'tetrahedral',
    hybridization: 'sp³',
    colorHex: '#84CC16',
    noteVi: 'Tạo thành khi dư Cl⁻ đậm đặc (màu vàng lục).',
    presetKey: 'complex_zn_nh3',
    provenance: 'REFERENCE',
  },
  'fe3_cn': {
    supported: true,
    formula: '[Fe(CN)₆]³⁻',
    coordNumber: 6,
    geometryVi: 'Bát diện đều (Octahedral)',
    geometryKind: 'octahedral',
    hybridization: 'd²sp³ (spin thấp)',
    colorHex: '#DC2626',
    noteVi: 'Phối tử trường mạnh CN⁻ tách mức Δ₀ lớn, phức bền đặc trưng.',
    presetKey: 'complex_fe_cn6',
    provenance: 'REFERENCE',
  },
  'fe3_h2o': {
    supported: true,
    formula: '[Fe(H₂O)₆]³⁺',
    coordNumber: 6,
    geometryVi: 'Bát diện đều (Octahedral)',
    geometryKind: 'octahedral',
    hybridization: 'sp³d² (spin cao)',
    colorHex: '#F59E0B',
    noteVi: 'Dung dịch có màu vàng nâu nhạt và dễ thủy phân tạo H⁺.',
    presetKey: 'complex_fe_cn6',
    provenance: 'REFERENCE',
  },
  'fe3_cl': {
    supported: true,
    formula: '[FeCl₄]⁻',
    coordNumber: 4,
    geometryVi: 'Tứ diện đều (Tetrahedral)',
    geometryKind: 'tetrahedral',
    hybridization: 'sp³',
    colorHex: '#EAB308',
    noteVi: 'Hình thành trong dung dịch HCl đặc (tránh cản trở lập thể phối trí 6).',
    presetKey: 'complex_zn_nh3',
    provenance: 'REFERENCE',
  },
  'ag1_nh3': {
    supported: true,
    formula: '[Ag(NH₃)₂]⁺',
    coordNumber: 2,
    geometryVi: 'Đường thẳng (Linear 180°)',
    geometryKind: 'linear',
    hybridization: 'sp',
    colorHex: '#CBD5E1',
    noteVi: 'Thuốc thử Tollens không màu dùng nhận biết aldehyde.',
    presetKey: 'complex_ag_nh3',
    provenance: 'REFERENCE',
  },
  'ag1_cn': {
    supported: true,
    formula: '[Ag(CN)₂]⁻',
    coordNumber: 2,
    geometryVi: 'Đường thẳng (Linear 180°)',
    geometryKind: 'linear',
    hybridization: 'sp',
    colorHex: '#E2E8F0',
    noteVi: 'Phức bền dùng trong mạ điện bạc và thủy luyện tách bạc.',
    presetKey: 'complex_ag_nh3',
    provenance: 'REFERENCE',
  },
  'zn2_nh3': {
    supported: true,
    formula: '[Zn(NH₃)₄]²⁺',
    coordNumber: 4,
    geometryVi: 'Tứ diện đều (Tetrahedral 109,5°)',
    geometryKind: 'tetrahedral',
    hybridization: 'sp³',
    colorHex: '#E2E8F0',
    noteVi: 'Phức kẽm–amoniac không màu khi hòa tan Zn(OH)₂ trong NH₃ dư.',
    presetKey: 'complex_zn_nh3',
    provenance: 'REFERENCE',
  },
  'zn2_cl': {
    supported: true,
    formula: '[ZnCl₄]²⁻',
    coordNumber: 4,
    geometryVi: 'Tứ diện đều (Tetrahedral 109,5°)',
    geometryKind: 'tetrahedral',
    hybridization: 'sp³',
    colorHex: '#94A3B8',
    noteVi: 'Cấu hình d¹⁰ tạo hình học tứ diện bền vững với 4 Cl⁻.',
    presetKey: 'complex_zn_nh3',
    provenance: 'REFERENCE',
  },
};

export function validateCoordinationCombination(
  metalId: CentralMetalId,
  ligandId: LigandOption['id']
): CoordinationValidationResult {
  const key = `${metalId}_${ligandId}`;
  const found = VALID_COORD_COMBINATIONS[key];
  if (found) return found;

  return {
    supported: false,
    formula: `Tổ hợp chưa xác thực (${metalId.toUpperCase()} + ${ligandId.toUpperCase()})`,
    coordNumber: null,
    geometryVi: 'Không gán cấu trúc (Chưa xác thực độ bền / có thể oxi hóa–khử hoặc kết tủa)',
    geometryKind: 'unsupported',
    hybridization: '—',
    colorHex: '#64748B',
    noteVi:
      'Cảnh báo khoa học: Không phải mọi tổ hợp ion kim loại + phối tử tùy ý đều tạo phức bền (VD: Cu²⁺ + CN⁻ tự khử thành CuCN↓ + (CN)₂; Ag⁺ + Cl⁻ kết tủa AgCl↓; Fe³⁺ + NH₃ kết tủa Fe(OH)₃↓). Hãy chọn tổ hợp được kiểm chứng.',
    presetKey: 'complex_cu_nh3',
    provenance: 'REFERENCE',
  };
}

// =========================================================================
// E. UNIFIED TOPIC LEVEL 3 CONTEXT + INITIAL/FINAL + EXPORT UTILITIES
// =========================================================================

export interface InitialFinalRow {
  labelVi: string;
  initialVal: string;
  finalVal: string;
  deltaVal: string;
  provenance: ScientificProvenance;
}

export interface CsvExportDataset {
  filenameBase: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export interface Level3TopicSummary {
  defaultEquation: string;
  defaultReactants: Array<{ amount: number; unit: 'mol' | 'g' }>;
  provenance: ScientificProvenance;
  assumptionsVi: string[];
  validationWarnings: string[];
  initialVsFinal: InitialFinalRow[];
  csvDataset: CsvExportDataset;
}

export function buildCsvText(dataset: CsvExportDataset): string {
  const escapeCell = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [
    dataset.headers.map(escapeCell).join(','),
    ...dataset.rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
}

export function downloadDataFile(content: string, filename: string, mimeType: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function describeFunctionalGroupsForEquation(rawEquation: string): string {
  const bal = balanceChemicalEquation(rawEquation);
  if (!bal.valid) return 'Chưa cân bằng được phương trình.';
  const lhs = bal.reactants
    .map((r) => {
      const fgs = detectFunctionalGroupsFromFormula(r.formulaPlain);
      return `${formatPlainToSubscript(r.formulaPlain)}${fgs.length ? ` (${fgs.map((g) => g.symbol).join(', ')})` : ''}`;
    })
    .join(' + ');
  const rhs = bal.products
    .map((p) => {
      const fgs = detectFunctionalGroupsFromFormula(p.formulaPlain);
      return `${formatPlainToSubscript(p.formulaPlain)}${fgs.length ? ` (${fgs.map((g) => g.symbol).join(', ')})` : ''}`;
    })
    .join(' + ');
  return `${lhs} → ${rhs}`;
}
