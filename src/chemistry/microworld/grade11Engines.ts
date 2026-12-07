// =========================================================================
// GRADE 11 CHEMISTRY ANALYTICAL, INSTRUMENT & HSG OLYMPIAD ENGINES (NO AI)
// Pure deterministic thermodynamic, ionic, redox, organic & spectral math
// =========================================================================

export interface EquilibriumReactionPreset {
  id: string;
  labelVi: string;
  equationVi: string;
  // Stoichiometry: aA + bB <-> cC + dD
  speciesNames: [string, string, string, string];
  stoich: [number, number, number, number];
  deltaHKjMol: number; // <0 exothermic, >0 endothermic
  kcAt298: number;
  defaultConc: [number, number, number, number]; // [A0, B0, C0, D0] M
  notesVi: string;
}

export const EQUILIBRIUM_PRESETS: EquilibriumReactionPreset[] = [
  {
    id: 'haber',
    labelVi: 'Tổng hợp Amoniac (Haber–Bosch)',
    equationVi: 'N₂(g) + 3H₂(g) ⇌ 2NH₃(g)',
    speciesNames: ['N₂', 'H₂', 'NH₃', ''],
    stoich: [1, 3, 2, 0],
    deltaHKjMol: -92.2,
    kcAt298: 4.5,
    defaultConc: [1.0, 3.0, 0.0, 0.0],
    notesVi: 'Δn = 2 − (1 + 3) = −2 < 0 (tăng áp suất chuyển dịch thuận); ΔH° < 0 (hạ T tăng Kc, thực tế chọn 450 °C + xúc tác Fe để đạt tốc độ).',
  },
  {
    id: 'esterification',
    labelVi: 'Este hóa Axit Axetic + Etanol',
    equationVi: 'CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O',
    speciesNames: ['CH₃COOH', 'C₂H₅OH', 'CH₃COOC₂H₅', 'H₂O'],
    stoich: [1, 1, 1, 1],
    deltaHKjMol: -4.0,
    kcAt298: 4.0,
    defaultConc: [1.0, 1.0, 0.0, 0.0],
    notesVi: 'Δn = 0 nên áp suất hầu như không ảnh hưởng. Với tỉ lệ 1:1 và Kc = 4, hiệu suất lý thuyết đạt đúng 66,67%.',
  },
  {
    id: 'contact_so3',
    labelVi: 'Oxi hóa SO₂ (Quy trình tiếp xúc)',
    equationVi: '2SO₂(g) + O₂(g) ⇌ 2SO₃(g)',
    speciesNames: ['SO₂', 'O₂', 'SO₃', ''],
    stoich: [2, 1, 2, 0],
    deltaHKjMol: -197.8,
    kcAt298: 12.0,
    defaultConc: [1.2, 0.8, 0.0, 0.0],
    notesVi: 'Tỏa nhiệt mạnh (ΔH° = −197,8 kJ/mol). Dùng xúc tác V₂O₅ ở 450 °C và dư không khí (O₂) để tăng chuyển hóa SO₂ > 98%.',
  },
  {
    id: 'hi_dissociation',
    labelVi: 'Tổng hợp Hydro Iotua',
    equationVi: 'H₂(g) + I₂(g) ⇌ 2HI(g)',
    speciesNames: ['H₂', 'I₂', 'HI', ''],
    stoich: [1, 1, 2, 0],
    deltaHKjMol: -9.5,
    kcAt298: 54.0,
    defaultConc: [0.5, 0.5, 0.0, 0.0],
    notesVi: 'Tổng số mol khí hai vế bằng nhau (Δn = 0), nên thay đổi thể tích/áp suất không làm chuyển dịch cân bằng.',
  },
];

export interface EquilibriumResult {
  kcEffective: number;
  qInitial: number;
  directionVi: string;
  extentX: number;
  initial: [number, number, number, number];
  change: [number, number, number, number];
  equilibrium: [number, number, number, number];
  conversionA: number; // %
  leChatelierNotesVi: string[];
  curvePoints: Array<{ t: number; a: number; b: number; c: number; d: number }>;
}

export function solveChemicalEquilibrium(
  preset: EquilibriumReactionPreset,
  initialConc: [number, number, number, number],
  temperatureK: number,
  pressureMultiplier: number
): EquilibriumResult {
  const [aS, bS, cS, dS] = preset.stoich;
  const R = 8.31446e-3; // kJ/(mol·K)
  // Van 't Hoff equation: ln(K2/K1) = (-ΔH°/R) * (1/T2 - 1/T1)
  const lnRatio = (-preset.deltaHKjMol / R) * (1 / Math.max(150, temperatureK) - 1 / 298.15);
  const kcEffective = Math.max(1e-6, Math.min(1e6, preset.kcAt298 * Math.exp(Math.max(-14, Math.min(14, lnRatio)))));

  // Pressure scaling doubles initial concentrations proportionally for gaseous reactions
  const pScale = Math.max(0.25, Math.min(4, pressureMultiplier));
  const init: [number, number, number, number] = [
    Math.max(0, initialConc[0]) * pScale,
    bS > 0 ? Math.max(0, initialConc[1]) * pScale : 0,
    Math.max(0, initialConc[2]) * pScale,
    dS > 0 ? Math.max(0, initialConc[3]) * pScale : 0,
  ];

  const evalQ = (c: [number, number, number, number]): number => {
    const numC = cS > 0 ? Math.pow(Math.max(1e-12, c[2]), cS) : 1;
    const numD = dS > 0 ? Math.pow(Math.max(1e-12, c[3]), dS) : 1;
    const denA = aS > 0 ? Math.pow(Math.max(1e-12, c[0]), aS) : 1;
    const denB = bS > 0 ? Math.pow(Math.max(1e-12, c[1]), bS) : 1;
    return (numC * numD) / (denA * denB);
  };

  const qInitial = evalQ(init);

  // Determine exact feasible interval [xMin, xMax] so all concentrations stay >= 0
  const xMinC = cS > 0 ? -init[2] / cS : -1e9;
  const xMinD = dS > 0 ? -init[3] / dS : -1e9;
  const xMin = Math.max(xMinC, xMinD);

  const xMaxA = aS > 0 ? init[0] / aS : 1e9;
  const xMaxB = bS > 0 ? init[1] / bS : 1e9;
  const xMax = Math.min(xMaxA, xMaxB);

  let lo = xMin + 1e-11;
  let hi = xMax - 1e-11;
  let extentX = 0;

  if (hi > lo) {
    // f(x) = ln(Q(x)) - ln(Kc) is monotonically increasing with x
    const targetLn = Math.log(kcEffective);
    for (let iter = 0; iter < 64; iter++) {
      const mid = 0.5 * (lo + hi);
      const state: [number, number, number, number] = [
        init[0] - aS * mid,
        bS > 0 ? init[1] - bS * mid : 0,
        init[2] + cS * mid,
        dS > 0 ? init[3] + dS * mid : 0,
      ];
      const qMid = evalQ(state);
      if (Math.log(Math.max(1e-24, qMid)) < targetLn) {
        lo = mid;
      } else {
        hi = mid;
      }
      extentX = mid;
    }
  }

  const eq: [number, number, number, number] = [
    Math.max(0, init[0] - aS * extentX),
    bS > 0 ? Math.max(0, init[1] - bS * extentX) : 0,
    Math.max(0, init[2] + cS * extentX),
    dS > 0 ? Math.max(0, init[3] + dS * extentX) : 0,
  ];
  const change: [number, number, number, number] = [
    eq[0] - init[0],
    eq[1] - init[1],
    eq[2] - init[2],
    eq[3] - init[3],
  ];

  const conversionA = init[0] > 1e-9 ? Math.max(0, Math.min(100, ((init[0] - eq[0]) / init[0]) * 100)) : 0;

  let directionVi = 'Hệ đang tại cân bằng (Q = Kc)';
  if (qInitial < kcEffective * 0.995) {
    directionVi = 'Q < Kc → Phản ứng tự chuyển dịch theo CHIỀU THUẬN (tạo thêm sản phẩm)';
  } else if (qInitial > kcEffective * 1.005) {
    directionVi = 'Q > Kc → Phản ứng tự chuyển dịch theo CHIỀU NGHỊCH (tái tạo chất đầu)';
  }

  const deltaNGas = cS + dS - (aS + bS);
  const leChatelierNotesVi: string[] = [];
  if (Math.abs(temperatureK - 298.15) > 2) {
    const hotter = temperatureK > 298.15;
    if (preset.deltaHKjMol < 0) {
      leChatelierNotesVi.push(
        hotter
          ? `Tăng nhiệt độ (${temperatureK} K) → cân bằng TỎA NHIỆT chuyển dịch NGHỊCH (Kc giảm còn ${kcEffective.toPrecision(3)}).`
          : `Hạ nhiệt độ (${temperatureK} K) → cân bằng TỎA NHIỆT chuyển dịch THUẬN (Kc tăng lên ${kcEffective.toPrecision(3)}).`
      );
    } else {
      leChatelierNotesVi.push(
        hotter
          ? `Tăng nhiệt độ (${temperatureK} K) → cân bằng THU NHIỆT chuyển dịch THUẬN (Kc tăng).`
          : `Hạ nhiệt độ (${temperatureK} K) → cân bằng THU NHIỆT chuyển dịch NGHỊCH (Kc giảm).`
      );
    }
  }
  if (Math.abs(pScale - 1) > 0.02) {
    if (deltaNGas === 0) {
      leChatelierNotesVi.push('Δn_khí = 0: Thay đổi áp suất làm tăng/giảm đều nồng độ nhưng KHÔNG làm chuyển dịch vị trí cân bằng.');
    } else {
      const forwardOnHighP = deltaNGas < 0;
      const highP = pScale > 1;
      const dir = highP === forwardOnHighP ? 'CHIỀU THUẬN (giảm số mol khí)' : 'CHIỀU NGHỊCH (tăng số mol khí)';
      leChatelierNotesVi.push(`Thay đổi áp suất (${pScale.toFixed(2)}×) với Δn = ${deltaNGas} → chuyển dịch theo ${dir}.`);
    }
  }
  if (leChatelierNotesVi.length === 0) {
    leChatelierNotesVi.push('Hệ xét ở điều kiện chuẩn 298,15 K, áp suất 1×; thêm xúc tác chỉ giúp rút ngắn thời gian đạt cân bằng, không đổi Kc.');
  }

  // Smooth exponential approach to equilibrium curve t ∈ [0..10]
  const curvePoints = Array.from({ length: 26 }, (_, idx) => {
    const t = (idx / 25) * 10;
    const f = 1 - Math.exp(-0.52 * t);
    return {
      t: Number(t.toFixed(2)),
      a: Number((init[0] + change[0] * f).toFixed(4)),
      b: Number((init[1] + change[1] * f).toFixed(4)),
      c: Number((init[2] + change[2] * f).toFixed(4)),
      d: Number((init[3] + change[3] * f).toFixed(4)),
    };
  });

  return {
    kcEffective,
    qInitial,
    directionVi,
    extentX,
    initial: init,
    change,
    equilibrium: eq,
    conversionA,
    leChatelierNotesVi,
    curvePoints,
  };
}

// -------------------------------------------------------------------------
// 2. ACID - BASE, pH METER, BUFFERS & TITRATION CURVE
// -------------------------------------------------------------------------

export interface AcidBaseSpecies {
  id: string;
  formula: string;
  nameVi: string;
  kind: 'strong_acid' | 'weak_acid' | 'strong_base' | 'weak_base';
  kaOrKb: number; // 0 for strong
  pKaOrPKb: number | null;
  conjugatePartner: string;
  noteVi: string;
}

export const ACID_BASE_SPECIES: AcidBaseSpecies[] = [
  {
    id: 'hcl',
    formula: 'HCl',
    nameVi: 'Axit clohiđric (Acid mạnh)',
    kind: 'strong_acid',
    kaOrKb: 1e6,
    pKaOrPKb: null,
    conjugatePartner: 'Cl⁻',
    noteVi: 'Điện li hoàn toàn: HCl + H₂O → H₃O⁺ + Cl⁻.',
  },
  {
    id: 'ch3cooh',
    formula: 'CH₃COOH',
    nameVi: 'Axit axetic (Ka = 1,75×10⁻⁵)',
    kind: 'weak_acid',
    kaOrKb: 1.75e-5,
    pKaOrPKb: 4.76,
    conjugatePartner: 'CH₃COO⁻',
    noteVi: 'Cân bằng điện li yếu: CH₃COOH + H₂O ⇌ CH₃COO⁻ + H₃O⁺ (pKa = 4,76).',
  },
  {
    id: 'hcooh',
    formula: 'HCOOH',
    nameVi: 'Axit fomic (Ka = 1,80×10⁻⁴)',
    kind: 'weak_acid',
    kaOrKb: 1.8e-4,
    pKaOrPKb: 3.75,
    conjugatePartner: 'HCOO⁻',
    noteVi: 'Mạnh hơn CH₃COOH ~10 lần do không có nhóm đẩy e⁻ −CH₃.',
  },
  {
    id: 'hf',
    formula: 'HF',
    nameVi: 'Axit flohiđric (Ka = 6,6×10⁻⁴)',
    kind: 'weak_acid',
    kaOrKb: 6.6e-4,
    pKaOrPKb: 3.18,
    conjugatePartner: 'F⁻',
    noteVi: 'Acid yếu duy nhất trong dãy HX do liên kết H–F cực bền và liên kết H liên phân tử.',
  },
  {
    id: 'naoh',
    formula: 'NaOH',
    nameVi: 'Natri hiđroxit (Base mạnh)',
    kind: 'strong_base',
    kaOrKb: 1e6,
    pKaOrPKb: null,
    conjugatePartner: 'H₂O',
    noteVi: 'Phân li hoàn toàn thành Na⁺ và OH⁻.',
  },
  {
    id: 'nh3',
    formula: 'NH₃',
    nameVi: 'Amoniac (Kb = 1,78×10⁻⁵)',
    kind: 'weak_base',
    kaOrKb: 1.78e-5,
    pKaOrPKb: 4.75,
    conjugatePartner: 'NH₄⁺',
    noteVi: 'Base Brønsted nhận proton: NH₃ + H₂O ⇌ NH₄⁺ + OH⁻ (pKb = 4,75).',
  },
];

export interface AcidBaseSolutionReport {
  pH: number;
  pOH: number;
  hPlusM: number;
  ohMinusM: number;
  ionizationDegreeAlphaPct: number;
  indicatorColors: {
    litmusVi: string;
    phenolphthaleinVi: string;
    methylOrangeVi: string;
  };
  stepsVi: string[];
}

export function solveAcidBasePh(
  species: AcidBaseSpecies,
  concentrationM: number,
  conjugateSaltConcM = 0
): AcidBaseSolutionReport {
  const C = Math.max(1e-8, concentrationM);
  const Cs = Math.max(0, conjugateSaltConcM);
  const Kw = 1e-14;

  // Exact charge-balance solver in log10([H+]) ∈ [0, 14] (i.e. pH ∈ [0, 14])
  // f(pH) = [H+] + [cation_from_salt/base] - [OH-] - [anion_from_acid] = 0
  const evalChargeBalance = (pH: number): number => {
    const h = Math.pow(10, -pH);
    const oh = Kw / h;
    if (species.kind === 'strong_acid') {
      // HCl (C) + NaCl or negligible salt
      return h - oh - C;
    }
    if (species.kind === 'strong_base') {
      return h + C - oh;
    }
    if (species.kind === 'weak_acid') {
      // HA (total C + Cs) with NaA (Cs): [Na+] = Cs
      const totalAcid = C + Cs;
      const alphaA = species.kaOrKb / (h + species.kaOrKb);
      return h + Cs - oh - totalAcid * alphaA;
    }
    // weak_base: B (C) + BHCl (Cs) -> [Cl-] = Cs, [BH+] = (C+Cs) * h/(h + Ka_conj)
    const kaConj = Kw / species.kaOrKb;
    const totalBase = C + Cs;
    const alphaBH = h / (h + kaConj);
    return h + totalBase * alphaBH - oh - Cs;
  };

  let lo = -1.0;
  let hi = 15.0;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (evalChargeBalance(mid) > 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const pH = 0.5 * (lo + hi);
  const clampedPh = Math.max(0, Math.min(14, pH));
  const hPlusM = Math.pow(10, -clampedPh);
  const ohMinusM = Kw / hPlusM;
  const pOH = 14 - clampedPh;

  let alphaPct = 100;
  if (species.kind === 'weak_acid') {
    const aMinus = (C + Cs) * (species.kaOrKb / (hPlusM + species.kaOrKb));
    alphaPct = C > 0 ? Math.min(100, Math.max(0, ((aMinus - Cs) / C) * 100)) : 0;
  } else if (species.kind === 'weak_base') {
    const kaConj = Kw / species.kaOrKb;
    const bhPlus = (C + Cs) * (hPlusM / (hPlusM + kaConj));
    alphaPct = C > 0 ? Math.min(100, Math.max(0, ((bhPlus - Cs) / C) * 100)) : 0;
  }

  const litmusVi = clampedPh < 6.0 ? 'Hóa ĐỎ' : clampedPh > 8.0 ? 'Hóa XANH' : 'Tím trung tính';
  const phenolphthaleinVi = clampedPh >= 8.2 ? 'Hóa HỒNG / Đỏ cánh sen' : 'Không màu';
  const methylOrangeVi = clampedPh < 3.1 ? 'Đỏ' : clampedPh < 4.4 ? 'Da cam' : 'Vàng';

  const stepsVi: string[] = [];
  if (Cs > 0 && (species.kind === 'weak_acid' || species.kind === 'weak_base')) {
    stepsVi.push(`Hệ dung dịch ĐỆM (Buffer): [dạng acid/base] = ${C.toFixed(3)} M, [muối liên hợp ${species.conjugatePartner}] = ${Cs.toFixed(3)} M.`);
    stepsVi.push(`Phương trình Henderson–Hasselbalch xấp xỉ pH ≈ ${clampedPh.toFixed(2)} (độ chính xác tuyệt đối bằng bảo toàn điện tích).`);
  } else if (species.kind === 'strong_acid' || species.kind === 'strong_base') {
    stepsVi.push(`Chất điện li mạnh phân li hoàn toàn 100% ở C = ${C.toExponential(2)} M (tính cả nước phân li khi C < 10⁻⁶ M).`);
  } else {
    stepsVi.push(`Giải chính xác phương trình bảo toàn điện tích [H⁺] + [cation] = [OH⁻] + [anion] cho ${species.formula}.`);
    stepsVi.push(`Độ điện li α = ${alphaPct.toFixed(2)}% (tuân theo định luật pha loãng Ostwald).`);
  }

  return {
    pH: clampedPh,
    pOH,
    hPlusM,
    ohMinusM,
    ionizationDegreeAlphaPct: alphaPct,
    indicatorColors: { litmusVi, phenolphthaleinVi, methylOrangeVi },
    stepsVi,
  };
}

export interface TitrationPoint {
  vBaseMl: number;
  pH: number;
}

export function generateTitrationCurve(
  acidType: 'strong' | 'weak_acetic',
  cAcidM: number,
  vAcidMl: number,
  cBaseM: number
): { points: TitrationPoint[]; eqVolMl: number; eqPh: number } {
  const Ka = acidType === 'weak_acetic' ? 1.75e-5 : 1e6;
  const Kw = 1e-14;
  const ca = Math.max(0.01, cAcidM);
  const va = Math.max(5, vAcidMl);
  const cb = Math.max(0.01, cBaseM);
  const eqVolMl = (ca * va) / cb;
  const maxV = Math.max(eqVolMl * 2, 10);

  const evalPhAtV = (vb: number): number => {
    const vTot = va + vb;
    const caEff = (ca * va) / vTot;
    const cbEff = (cb * vb) / vTot;
    let lo = 0.0;
    let hi = 14.0;
    for (let i = 0; i < 48; i++) {
      const pH = 0.5 * (lo + hi);
      const h = Math.pow(10, -pH);
      const oh = Kw / h;
      const aMinus = acidType === 'strong' ? caEff : caEff * (Ka / (h + Ka));
      const f = h + cbEff - oh - aMinus;
      if (f > 0) lo = pH;
      else hi = pH;
    }
    return Number((0.5 * (lo + hi)).toFixed(3));
  };

  const points: TitrationPoint[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const v = (i / steps) * maxV;
    points.push({ vBaseMl: Number(v.toFixed(2)), pH: evalPhAtV(v) });
  }
  const eqPh = evalPhAtV(eqVolMl);
  return { points, eqVolMl: Number(eqVolMl.toFixed(2)), eqPh };
}

// -------------------------------------------------------------------------
// 3. NITROGEN & HNO3 HSG ELECTRON CONSERVATION SOLVER + SULFUR / OLEUM
// -------------------------------------------------------------------------

export interface MetalRedoxOption {
  symbol: string;
  nameVi: string;
  atomicMass: number;
  maxOxidation: number;
}

export const HNO3_METALS: MetalRedoxOption[] = [
  { symbol: 'Mg', nameVi: 'Magiê (Mg → Mg²⁺)', atomicMass: 24, maxOxidation: 2 },
  { symbol: 'Al', nameVi: 'Nhôm (Al → Al³⁺)', atomicMass: 27, maxOxidation: 3 },
  { symbol: 'Zn', nameVi: 'Kẽm (Zn → Zn²⁺)', atomicMass: 65, maxOxidation: 2 },
  { symbol: 'Fe', nameVi: 'Sắt (Fe → Fe³⁺ khi HNO₃ dư)', atomicMass: 56, maxOxidation: 3 },
  { symbol: 'Cu', nameVi: 'Đồng (Cu → Cu²⁺)', atomicMass: 64, maxOxidation: 2 },
  { symbol: 'Ag', nameVi: 'Bạc (Ag → Ag⁺)', atomicMass: 108, maxOxidation: 1 },
];

export type Hno3ProductKey = 'NO2' | 'NO' | 'N2O' | 'N2' | 'NH4NO3';

export interface Hno3RedoxProductSpec {
  key: Hno3ProductKey;
  labelVi: string;
  nOxidationInProduct: number;
  electronsPerMolProduct: number;
  nAtomsPerProduct: number;
  isGas: boolean;
}

export const HNO3_PRODUCTS: Record<Hno3ProductKey, Hno3RedoxProductSpec> = {
  NO2: { key: 'NO2', labelVi: 'NO₂ (khí nâu đỏ, +4)', nOxidationInProduct: 4, electronsPerMolProduct: 1, nAtomsPerProduct: 1, isGas: true },
  NO: { key: 'NO', labelVi: 'NO (không màu hóa nâu, +2)', nOxidationInProduct: 2, electronsPerMolProduct: 3, nAtomsPerMolProduct: 1, isGas: true } as Hno3RedoxProductSpec & { nAtomsPerMolProduct?: number },
  N2O: { key: 'N2O', labelVi: 'N₂O (khí cười, +1)', nOxidationInProduct: 1, electronsPerMolProduct: 8, nAtomsPerProduct: 2, isGas: true },
  N2: { key: 'N2', labelVi: 'N₂ (không màu không mùi, 0)', nOxidationInProduct: 0, electronsPerMolProduct: 10, nAtomsPerProduct: 2, isGas: true },
  NH4NO3: { key: 'NH4NO3', labelVi: 'NH₄NO₃ (muối amoni trong dd, −3)', nOxidationInProduct: -3, electronsPerMolProduct: 8, nAtomsPerProduct: 2, isGas: false },
};
// Fix NO key accurately
HNO3_PRODUCTS.NO = {
  key: 'NO',
  labelVi: 'NO (không màu hóa nâu, +2)',
  nOxidationInProduct: 2,
  electronsPerMolProduct: 3,
  nAtomsPerProduct: 1,
  isGas: true,
};

export interface Hno3SolverResult {
  metalMol: number;
  electronsMol: number;
  productMol: number;
  gasVolume25CLiter: number; // 24.79 L/mol (VN GDPT 2018 standard 25°C, 1 bar)
  hno3ReactedMol: number;
  saltMassGram: number;
  balancedEquationVi: string;
  hsgStepsVi: string[];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function solveHno3MetalRedox(
  metal: MetalRedoxOption,
  metalMassG: number,
  productKey: Hno3ProductKey
): Hno3SolverResult {
  const prod = HNO3_PRODUCTS[productKey];
  const m = Math.max(0.01, metalMassG);
  const metalMol = m / metal.atomicMass;
  const electronsMol = metalMol * metal.maxOxidation;
  const productMol = electronsMol / prod.electronsPerMolProduct;
  const gasVolume25CLiter = prod.isGas ? productMol * 24.79 : 0;

  // Total HNO3 consumed = nitrate in metal salt (n * electronsMol/n = electronsMol) + N atoms in reduction product
  const hno3ReactedMol = electronsMol + productMol * prod.nAtomsPerProduct;
  const saltMolarMass = metal.atomicMass + metal.maxOxidation * 62;
  const saltMassGram =
    metalMol * saltMolarMass + (productKey === 'NH4NO3' ? productMol * 80 : 0);

  // Integer balanced coefficients
  const eMetal = metal.maxOxidation;
  const eProd = prod.electronsPerMolProduct;
  const g = gcd(eMetal, eProd);
  const cMetal = eProd / g;
  const cProd = eMetal / g;
  const cAcid = cMetal * metal.maxOxidation + cProd * prod.nAtomsPerProduct;
  const cWater = (cAcid - (productKey === 'NH4NO3' ? 4 * cProd : 0)) / 2;
  const saltFormula =
    metal.maxOxidation === 1 ? `${metal.symbol}NO₃` : `${metal.symbol}(NO₃)${metal.maxOxidation}`;

  const balancedEquationVi = `${cMetal}${metal.symbol} + ${cAcid}HNO₃ → ${cMetal}${saltFormula} + ${cProd}${prod.key} + ${cWater}H₂O`;

  return {
    metalMol,
    electronsMol,
    productMol,
    gasVolume25CLiter,
    hno3ReactedMol,
    saltMassGram,
    balancedEquationVi,
    hsgStepsVi: [
      `1. Số mol kim loại n(${metal.symbol}) = ${m.toFixed(2)} / ${metal.atomicMass} = ${metalMol.toFixed(4)} mol.`,
      `2. Quá trình nhường e⁻: ${metal.symbol} → ${metal.symbol}^(+${metal.maxOxidation}) + ${metal.maxOxidation}e⁻ ⇒ n(e⁻ nhường) = ${electronsMol.toFixed(4)} mol.`,
      `3. Quá trình nhận e⁻ tạo ${prod.key} (${prod.electronsPerMolProduct}e⁻/mol) ⇒ n(${prod.key}) = ${electronsMol.toFixed(4)} / ${prod.electronsPerMolProduct} = ${productMol.toFixed(4)} mol.`,
      `4. Công thức tính nhanh HSG: n(HNO₃ phản ứng) = n(e⁻) + số N trong sp khử × n(sp) = ${hno3ReactedMol.toFixed(4)} mol.`,
    ],
  };
}

export interface OleumSolveResult {
  oleumFormulaVi: string;
  molarMassOleum: number;
  so3PercentMass: number;
  h2so4EquivalentMassG: number;
  naoh2MolRequired: number;
  stepsVi: string[];
}

export function solveOleumDilution(nSo3: number, sampleMassG: number): OleumSolveResult {
  const n = Math.max(0, Math.min(10, nSo3));
  const m = Math.max(0.1, sampleMassG);
  const molarMassOleum = 98 + 80 * n;
  const so3PercentMass = ((80 * n) / molarMassOleum) * 100;
  const molesOleum = m / molarMassOleum;
  const molesH2so4AfterDilution = molesOleum * (1 + n);
  const h2so4EquivalentMassG = molesH2so4AfterDilution * 98;
  const naoh2MolRequired = molesH2so4AfterDilution * 2;
  const oleumFormulaVi = n === 0 ? 'H₂SO₄ nguyên chất' : `H₂SO₄·${n}SO₃`;
  return {
    oleumFormulaVi,
    molarMassOleum,
    so3PercentMass,
    h2so4EquivalentMassG,
    naoh2MolRequired,
    stepsVi: [
      `M(${oleumFormulaVi}) = 98 + 80 × ${n} = ${molarMassOleum.toFixed(1)} g/mol (%SO₃ tự do = ${so3PercentMass.toFixed(1)}%).`,
      `Khi hòa tan vào nước dư: H₂SO₄·${n}SO₃ + ${n}H₂O → ${(1 + n).toFixed(2)} H₂SO₄.`,
      `Số mol H₂SO₄ thu được = ${molesH2so4AfterDilution.toFixed(4)} mol ⇒ m(H₂SO₄) = ${h2so4EquivalentMassG.toFixed(2)} g.`,
      `Trung hòa hết cần n(NaOH) = 2 × n(H₂SO₄) = ${naoh2MolRequired.toFixed(4)} mol.`,
    ],
  };
}

// -------------------------------------------------------------------------
// 4. HYDROCARBON, DERIVATIVES, ORGANIC ANALYSIS & IHD
// -------------------------------------------------------------------------

export interface HomologousEntry {
  familyVi: string;
  generalFormula: string;
  hybridization: string;
  characteristicRxnVi: string;
  exampleFormula: string;
  presetKey: string;
}

export const HYDROCARBON_FAMILIES: HomologousEntry[] = [
  {
    familyVi: 'Alkane (Parafin)',
    generalFormula: 'CₙH₂ₙ₊₂ (n ≥ 1, k = 0)',
    hybridization: 'sp³ (tứ diện 109,5°)',
    characteristicRxnVi: 'Thế halogen (askt), cracking, reforming',
    exampleFormula: 'CH4',
    presetKey: 'methane',
  },
  {
    familyVi: 'Alkene (Olefin)',
    generalFormula: 'CₙH₂ₙ (n ≥ 2, k = 1)',
    hybridization: 'sp² ở nối đôi C=C (120°)',
    characteristicRxnVi: 'Cộng H₂, Br₂, HX (Markovnikov), trùng hợp, làm mất màu KMnO₄',
    exampleFormula: 'C2H4',
    presetKey: 'ethene',
  },
  {
    familyVi: 'Alkyne',
    generalFormula: 'CₙH₂ₙ₋₂ (n ≥ 2, k = 2)',
    hybridization: 'sp ở nối ba C≡C (180°)',
    characteristicRxnVi: 'Cộng 2 giai đoạn; ank-1-in thế AgNO₃/NH₃ tạo kết tủa vàng',
    exampleFormula: 'C2H2',
    presetKey: 'ethyne',
  },
  {
    familyVi: 'Arene (Thơm)',
    generalFormula: 'CₙH₂ₙ₋₆ (n ≥ 6, k = 4)',
    hybridization: 'sp² liên hợp vòng 6 cạnh phẳng',
    characteristicRxnVi: 'Dễ thế (Br₂/FeBr₃, HNO₃), khó cộng vòng, giữ nguyên vòng thơm',
    exampleFormula: 'C6H6',
    presetKey: 'benzene',
  },
];

export interface DerivativeComparisonRow {
  classVi: string;
  group: string;
  example: string;
  boilingPointC: number;
  hBondDonor: boolean;
  diagnosticTestVi: string;
  presetKey: string;
}

export const DERIVATIVES_COMPARISON: DerivativeComparisonRow[] = [
  {
    classVi: 'Alcohol (Ancol)',
    group: '–OH no',
    example: 'C₂H₅OH (M = 46)',
    boilingPointC: 78.4,
    hBondDonor: true,
    diagnosticTestVi: 'Tác dụng Na giải phóng H₂; CuO t° → aldehyde; ancol đa chức hòa tan Cu(OH)₂ xanh lam',
    presetKey: 'ethanol',
  },
  {
    classVi: 'Phenol',
    group: '–OH gắn vòng thơm',
    example: 'C₆H₅OH (M = 94)',
    boilingPointC: 181.7,
    hBondDonor: true,
    diagnosticTestVi: 'Tan trong NaOH, tạo kết tủa trắng 2,4,6-tribromophenol với nước Br₂; không đổi màu quỳ',
    presetKey: 'phenol',
  },
  {
    classVi: 'Aldehyde',
    group: '–CHO',
    example: 'CH₃CHO (M = 44)',
    boilingPointC: 20.2,
    hBondDonor: false,
    diagnosticTestVi: 'Tráng bạc [Ag(NH₃)₂]⁺ ↓ Ag; Cu(OH)₂/OH⁻ t° → ↓ đỏ gạch Cu₂O',
    presetKey: 'formaldehyde',
  },
  {
    classVi: 'Ketone (Xeton)',
    group: '–CO–',
    example: 'CH₃COCH₃ (M = 58)',
    boilingPointC: 56.1,
    hBondDonor: false,
    diagnosticTestVi: 'Không tráng bạc; nhóm CH₃–CO– cho phản ứng iodoform CHI₃ ↓ vàng',
    presetKey: 'acetone',
  },
  {
    classVi: 'Carboxylic Acid',
    group: '–COOH',
    example: 'CH₃COOH (M = 60)',
    boilingPointC: 118.1,
    hBondDonor: true,
    diagnosticTestVi: 'Quỳ hóa đỏ; sủi bọt khí CO₂ với Na₂CO₃/CaCO₃; liên kết H dạng dimer rất bền',
    presetKey: 'acetic_acid',
  },
];

export interface OrganicAnalysisResult {
  empiricalFormula: string;
  molecularFormula: string;
  molarMassCalc: number;
  counts: { C: number; H: number; O: number; N: number };
  ihdK: number;
  candidateClassesVi: string[];
  stepsVi: string[];
}

export function solveOrganicElementalAnalysis(
  pctC: number,
  pctH: number,
  pctN: number,
  molarMassM: number
): OrganicAnalysisResult {
  const safeC = Math.max(0, Math.min(100, pctC));
  const safeH = Math.max(0, Math.min(100 - safeC, pctH));
  const safeN = Math.max(0, Math.min(100 - safeC - safeH, pctN));
  const safeO = Math.max(0, 100 - safeC - safeH - safeN);
  const M = Math.max(16, molarMassM);

  const rawC = (safeC * M) / 1200;
  const rawH = (safeH * M) / 100;
  const rawN = (safeN * M) / 1400;
  const rawO = (safeO * M) / 1600;

  const C = Math.max(1, Math.round(rawC));
  const H = Math.max(0, Math.round(rawH));
  const N = Math.max(0, Math.round(rawN));
  const O = Math.max(0, Math.round(rawO));

  const g = [C, H, O, N].filter((x) => x > 0).reduce((acc, v) => gcd(acc, v), C);
  const formatF = (c: number, h: number, o: number, n: number) =>
    `C${c === 1 ? '' : c}${h > 0 ? `H${h === 1 ? '' : h}` : ''}${n > 0 ? `N${n === 1 ? '' : n}` : ''}${o > 0 ? `O${o === 1 ? '' : o}` : ''}`;

  const molecularFormula = formatF(C, H, O, N);
  const empiricalFormula = formatF(C / g, H / g, O / g, N / g);
  const molarMassCalc = 12 * C + H + 16 * O + 14 * N;
  const ihdK = (2 * C + 2 + N - H) / 2;

  const candidateClassesVi: string[] = [];
  if (O === 0 && N === 0) {
    if (ihdK === 0) candidateClassesVi.push('Alkane no mạch hở');
    else if (ihdK === 1) candidateClassesVi.push('Alkene hoặc Cycloalkane');
    else if (ihdK === 2) candidateClassesVi.push('Alkyne hoặc Alkadiene');
    else if (ihdK >= 4) candidateClassesVi.push('Arene (chứa vòng benzen k = 4)');
  } else if (N === 0) {
    if (ihdK === 0 && O === 1) candidateClassesVi.push('Alcohol no đơn chức / Ether no');
    else if (ihdK === 1 && O === 1) candidateClassesVi.push('Aldehyde no đơn chức (–CHO) / Ketone');
    else if (ihdK === 1 && O === 2) candidateClassesVi.push('Carboxylic acid no đơn chức hoặc Ester no đơn chức');
    else if (ihdK >= 4) candidateClassesVi.push('Hợp chất chứa vòng thơm (Phenol / Ester thơm / Aspirin…)');
  } else {
    if (O === 0) candidateClassesVi.push('Amine');
    else if (O >= 2) candidateClassesVi.push('Amino acid / Muối amoni / Nitro / Peptit');
  }
  if (candidateClassesVi.length === 0) {
    candidateClassesVi.push(`Hợp chất đa chức (k = ${ihdK.toFixed(1)})`);
  }

  return {
    empiricalFormula,
    molecularFormula,
    molarMassCalc,
    counts: { C, H, O, N },
    ihdK,
    candidateClassesVi,
    stepsVi: [
      `1. %O = 100% − (${safeC.toFixed(2)}% + ${safeH.toFixed(2)}% + ${safeN.toFixed(2)}%) = ${safeO.toFixed(2)}%.`,
      `2. Chia theo M = ${M} g/mol: C ≈ ${rawC.toFixed(2)} → ${C}; H ≈ ${rawH.toFixed(2)} → ${H}; O ≈ ${rawO.toFixed(2)} → ${O}; N ≈ ${rawN.toFixed(2)} → ${N}.`,
      `3. CTPT: ${molecularFormula} (CTĐGN: ${empiricalFormula}, M_tính = ${molarMassCalc}).`,
      `4. Độ bất bão hòa k = (2·${C} + 2 + ${N} − ${H}) / 2 = ${ihdK.toFixed(1)} (số liên kết π + số vòng).`,
    ],
  };
}

// -------------------------------------------------------------------------
// 5. IR & MASS SPECTROSCOPY (GRADE 11 ANALYTICAL + HSG PUZZLES)
// -------------------------------------------------------------------------

export interface IrBandSpec {
  wavenumber: number; // cm^-1
  width: number; // FWHM cm^-1
  intensity: number; // 0..0.92 depth (1 - %T/100)
  labelVi: string;
}

export interface MsPeakSpec {
  mz: number;
  relIntensity: number; // 0..100
  fragmentLabel: string;
}

export interface SpectroscopyRecord {
  id: string;
  nameVi: string;
  formula: string;
  iupac: string;
  molarMass: number;
  presetKey: string;
  keyFeatureVi: string;
  irBands: IrBandSpec[];
  msPeaks: MsPeakSpec[];
  hsgClueVi: string;
}

export const SPECTRA_LIBRARY: SpectroscopyRecord[] = [
  {
    id: 'spec_ethanol',
    nameVi: 'Etanol (CH₃CH₂OH)',
    formula: 'C2H5OH',
    iupac: 'ethanol',
    molarMass: 46,
    presetKey: 'ethanol',
    keyFeatureVi: 'Đỉnh tù rộng đặc trưng của O–H liên kết H tại ~3350 cm⁻¹ và mảnh [M]⁺ = 46, cơ bản m/z = 31 (CH₂=OH⁺).',
    irBands: [
      { wavenumber: 3350, width: 220, intensity: 0.78, labelVi: 'O–H (rộng, liên kết H)' },
      { wavenumber: 2970, width: 55, intensity: 0.56, labelVi: 'C–H (sp³)' },
      { wavenumber: 1380, width: 40, intensity: 0.36, labelVi: 'Biến dạng C–H' },
      { wavenumber: 1050, width: 45, intensity: 0.68, labelVi: 'C–O (ancol bậc 1)' },
    ],
    msPeaks: [
      { mz: 15, relIntensity: 18, fragmentLabel: 'CH₃⁺' },
      { mz: 27, relIntensity: 24, fragmentLabel: 'C₂H₃⁺' },
      { mz: 29, relIntensity: 28, fragmentLabel: 'CHO⁺ / C₂H₅⁺' },
      { mz: 31, relIntensity: 100, fragmentLabel: 'CH₂=OH⁺ (Base)' },
      { mz: 45, relIntensity: 38, fragmentLabel: '[M−H]⁺' },
      { mz: 46, relIntensity: 17, fragmentLabel: '[M]⁺' },
    ],
    hsgClueVi: 'M = 46; phổ IR có dải bầu rộng 3350 cm⁻¹, không có pic sắc nhọn quanh 1715 cm⁻¹ (loại aldehyde/acid).',
  },
  {
    id: 'spec_acetic_acid',
    nameVi: 'Axit axetic (CH₃COOH)',
    formula: 'CH3COOH',
    iupac: 'acetic acid',
    molarMass: 60,
    presetKey: 'acetic_acid',
    keyFeatureVi: 'Dải O–H cực rộng 2500–3300 cm⁻¹ chồng lên C–H + pic sắc nhọn C=O mạnh ở 1715 cm⁻¹; MS mảnh m/z = 43 (CH₃CO⁺), 45 (COOH⁺), [M]⁺ = 60.',
    irBands: [
      { wavenumber: 3020, width: 420, intensity: 0.72, labelVi: 'O–H axit (rất rộng 2500–3300)' },
      { wavenumber: 1715, width: 32, intensity: 0.88, labelVi: 'C=O (axit cacboxylic)' },
      { wavenumber: 1415, width: 45, intensity: 0.48, labelVi: 'C–O–H uốn' },
      { wavenumber: 1290, width: 48, intensity: 0.65, labelVi: 'C–O (axit)' },
    ],
    msPeaks: [
      { mz: 15, relIntensity: 25, fragmentLabel: 'CH₃⁺' },
      { mz: 43, relIntensity: 100, fragmentLabel: 'CH₃C≡O⁺ (Base)' },
      { mz: 45, relIntensity: 86, fragmentLabel: '⁺COOH' },
      { mz: 60, relIntensity: 62, fragmentLabel: '[M]⁺' },
    ],
    hsgClueVi: 'M = 60, kết hợp cả dải tù rộng 3000 cm⁻¹ và pic sắc nhọn C=O tại 1715 cm⁻¹.',
  },
  {
    id: 'spec_acetone',
    nameVi: 'Axeton (CH₃COCH₃)',
    formula: 'C3H6O',
    iupac: 'propan-2-one',
    molarMass: 58,
    presetKey: 'acetone',
    keyFeatureVi: 'Không có dải O–H (vùng 3200–3600 trống sạch), nổi bật pic C=O rất mạnh tại 1715 cm⁻¹; MS có [M]⁺ = 58 và base peak m/z = 43 (CH₃CO⁺).',
    irBands: [
      { wavenumber: 2980, width: 55, intensity: 0.34, labelVi: 'C–H (CH₃)' },
      { wavenumber: 1715, width: 28, intensity: 0.90, labelVi: 'C=O (xeton)' },
      { wavenumber: 1365, width: 35, intensity: 0.56, labelVi: 'CH₃ biến dạng' },
      { wavenumber: 1220, width: 36, intensity: 0.58, labelVi: 'C–C(=O)–C' },
    ],
    msPeaks: [
      { mz: 15, relIntensity: 32, fragmentLabel: 'CH₃⁺' },
      { mz: 43, relIntensity: 100, fragmentLabel: 'CH₃CO⁺ (Base)' },
      { mz: 58, relIntensity: 34, fragmentLabel: '[M]⁺' },
    ],
    hsgClueVi: 'M = 58, có đỉnh C=O 1715 cm⁻¹ nhưng hoàn toàn vắng bóng O–H lẫn dải 2720/2820 cm⁻¹ của –CHO.',
  },
  {
    id: 'spec_ethyl_acetate',
    nameVi: 'Etyl axetat (CH₃COOC₂H₅)',
    formula: 'C4H8O2',
    iupac: 'ethyl ethanoate',
    molarMass: 88,
    presetKey: 'ethyl_acetate',
    keyFeatureVi: 'Pic C=O đặc trưng của este ở số sóng cao hơn ~1740 cm⁻¹ và pic C–O mạnh ở 1240 cm⁻¹; không có O–H; MS [M]⁺ = 88.',
    irBands: [
      { wavenumber: 2985, width: 65, intensity: 0.46, labelVi: 'C–H no' },
      { wavenumber: 1742, width: 28, intensity: 0.91, labelVi: 'C=O (este ~1740)' },
      { wavenumber: 1375, width: 35, intensity: 0.48, labelVi: 'CH₃' },
      { wavenumber: 1240, width: 45, intensity: 0.82, labelVi: 'C–O (este axetat)' },
      { wavenumber: 1050, width: 42, intensity: 0.62, labelVi: 'O–C₂H₅' },
    ],
    msPeaks: [
      { mz: 29, relIntensity: 30, fragmentLabel: 'C₂H₅⁺' },
      { mz: 43, relIntensity: 100, fragmentLabel: 'CH₃CO⁺ (Base)' },
      { mz: 61, relIntensity: 22, fragmentLabel: 'CH₃C(OH)₂⁺' },
      { mz: 70, relIntensity: 14, fragmentLabel: '[M−H₂O]⁺' },
      { mz: 88, relIntensity: 12, fragmentLabel: '[M]⁺' },
    ],
    hsgClueVi: 'M = 88, pic C=O nhích lên 1742 cm⁻¹ kèm pic C–O đôi rất đậm tại 1240 & 1050 cm⁻¹, không có O–H.',
  },
  {
    id: 'spec_phenol',
    nameVi: 'Phenol (C₆H₅OH)',
    formula: 'C6H5OH',
    iupac: 'phenol',
    molarMass: 94,
    presetKey: 'phenol',
    keyFeatureVi: 'O–H rộng ~3320 cm⁻¹, pic C=C vòng thơm sắc tại 1595 & 1495 cm⁻¹, C–O phenol ở 1230 cm⁻¹; MS [M]⁺ = 94 rất bền.',
    irBands: [
      { wavenumber: 3320, width: 190, intensity: 0.74, labelVi: 'O–H phenol' },
      { wavenumber: 3050, width: 45, intensity: 0.30, labelVi: '=C–H thơm' },
      { wavenumber: 1595, width: 32, intensity: 0.62, labelVi: 'C=C vòng thơm' },
      { wavenumber: 1495, width: 32, intensity: 0.66, labelVi: 'C=C vòng thơm' },
      { wavenumber: 1230, width: 45, intensity: 0.78, labelVi: 'C–O phenol' },
      { wavenumber: 750, width: 35, intensity: 0.76, labelVi: 'Thế 1 lần nhân thơm' },
    ],
    msPeaks: [
      { mz: 39, relIntensity: 22, fragmentLabel: 'C₃H₃⁺' },
      { mz: 65, relIntensity: 26, fragmentLabel: 'C₅H₅⁺ (mất CO+H)' },
      { mz: 66, relIntensity: 35, fragmentLabel: '[M−CO]⁺' },
      { mz: 94, relIntensity: 100, fragmentLabel: '[M]⁺ (Vòng thơm bền)' },
    ],
    hsgClueVi: 'Vòng thơm giữ đỉnh phân tử [M]⁺ = 94 làm base peak (100%), kèm O–H 3320 cm⁻¹ và bộ đôi vòng thơm 1595/1495 cm⁻¹.',
  },
];

export function generateIrSpectrumCurve(record: SpectroscopyRecord): Array<{ wn: number; transmittance: number }> {
  const points: Array<{ wn: number; transmittance: number }> = [];
  for (let wn = 4000; wn >= 400; wn -= 20) {
    let absorb = 0.025; // baseline transmittance ~97.5%
    for (const band of record.irBands) {
      const d = (wn - band.wavenumber) / (band.width * 0.5);
      // Lorentzian line shape characteristic of IR vibrational spectroscopy
      absorb += band.intensity / (1 + d * d);
    }
    const clampedAbs = Math.min(0.95, absorb);
    const transmittance = Number(((1 - clampedAbs) * 100).toFixed(2));
    points.push({ wn, transmittance });
  }
  return points;
}
