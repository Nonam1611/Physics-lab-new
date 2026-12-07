// =========================================================================
// GRADE 12 CHEMISTRY ANALYTICAL, ELECTROCHEMICAL & INDUSTRIAL ENGINES (NO AI)
// =========================================================================

// -------------------------------------------------------------------------
// 1. ESTER - LIPID (ESTERIFICATION KC, SAPONIFICATION & FAT INDICES)
// -------------------------------------------------------------------------

export interface EsterLipidResult {
  esterMolFormed: number;
  acidRemainingMol: number;
  alcoholRemainingMol: number;
  yieldPct: number;
  esterMassG: number;
  triglycerideSaponificationKoHMgPerG: number;
  triglycerideIodineValueGPer100G: number;
  notesVi: string[];
}

export function solveEsterAndLipid(
  molAcid: number,
  molAlcohol: number,
  kcEster: number,
  esterMolarMass: number,
  fatMolarMass: number,
  fatDoubleBonds: number
): EsterLipidResult {
  const a0 = Math.max(0.01, molAcid);
  const b0 = Math.max(0.01, molAlcohol);
  const K = Math.max(0.05, kcEster);
  // x^2 / ((a0-x)(b0-x)) = K -> (K-1)x^2 - K(a0+b0)x + K*a0*b0 = 0
  let lo = 0;
  let hi = Math.min(a0, b0) - 1e-9;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    const q = (mid * mid) / ((a0 - mid) * (b0 - mid));
    if (q < K) lo = mid;
    else hi = mid;
  }
  const x = 0.5 * (lo + hi);
  const limiting = Math.min(a0, b0);
  const yieldPct = (x / limiting) * 100;
  const esterMassG = x * Math.max(40, esterMolarMass);

  // Lipid indices for triester (3 ester groups, 3*56.1 g KOH/mol fat)
  const mFat = Math.max(200, fatMolarMass);
  const sapValue = ((3 * 56.1 * 1000) / mFat); // mg KOH per 1 g fat
  const iodineValue = ((Math.max(0, fatDoubleBonds) * 253.8) / mFat) * 100; // g I2 per 100 g fat

  return {
    esterMolFormed: x,
    acidRemainingMol: a0 - x,
    alcoholRemainingMol: b0 - x,
    yieldPct,
    esterMassG,
    triglycerideSaponificationKoHMgPerG: sapValue,
    triglycerideIodineValueGPer100G: iodineValue,
    notesVi: [
      `Cân bằng este hóa (K = ${K.toFixed(2)}): tạo ${x.toFixed(4)} mol este (${esterMassG.toFixed(2)} g), hiệu suất H = ${yieldPct.toFixed(2)}%.`,
      `Để tăng hiệu suất vượt ${yieldPct.toFixed(1)}%: dùng dư một chất đầu, dùng H₂SO₄ đặc hút H₂O hoặc chưng cất tách este liên tục.`,
      `Chỉ số xà phòng hóa chất béo (M = ${mFat.toFixed(0)}): 3 × 56100 / ${mFat.toFixed(0)} = ${sapValue.toFixed(1)} mg KOH/g.`,
      `Chỉ số iot (${fatDoubleBonds} liên kết C=C): ${iodineValue.toFixed(1)} g I₂/100g (${fatDoubleBonds > 0 ? 'chất béo lỏng chưa no' : 'chất béo rắn no'}).`,
    ],
  };
}

// -------------------------------------------------------------------------
// 2. CARBOHYDRATES
// -------------------------------------------------------------------------

export interface CarbohydrateSpec {
  id: string;
  nameVi: string;
  formula: string;
  molarMass: number;
  groupVi: string;
  ringStructureVi: string;
  silverMirror: boolean;
  hydrolysisProductsVi: string;
  presetKey: string;
}

export const CARBOHYDRATES_CATALOG: CarbohydrateSpec[] = [
  {
    id: 'glucose',
    nameVi: 'Glucose (α/β-D-Glucopyranose)',
    formula: 'C6H12O6',
    molarMass: 180,
    groupVi: 'Monosaccharide (Aldohexose)',
    ringStructureVi: 'Vòng 6 cạnh pyranose (5 nhóm –OH, dạng hở có 1 nhóm –CHO)',
    silverMirror: true,
    hydrolysisProductsVi: 'Không bị thủy phân; lên men rượu tạo 2 C₂H₅OH + 2 CO₂',
    presetKey: 'glucose_alpha',
  },
  {
    id: 'fructose',
    nameVi: 'Fructose',
    formula: 'C6H12O6',
    molarMass: 180,
    groupVi: 'Monosaccharide (Ketohexose)',
    ringStructureVi: 'Vòng 5 cạnh furanose chủ yếu (có nhóm –CO– ở dạng hở)',
    silverMirror: true,
    hydrolysisProductsVi: 'Không bị thủy phân; trong môi trường kiềm (Tollens) chuyển hóa thành glucose nên vẫn tráng bạc',
    presetKey: 'glucose_alpha',
  },
  {
    id: 'sucrose',
    nameVi: 'Saccharose (Đường mía)',
    formula: 'C12H22O11',
    molarMass: 342,
    groupVi: 'Disaccharide (α-glucose–1,2–β-fructose)',
    ringStructureVi: 'Hai gốc nối qua hai C anomer nên KHÔNG còn –OH hemiacetal tự do',
    silverMirror: false,
    hydrolysisProductsVi: 'Thủy phân (H⁺/enzim) → 1 α-Glucose + 1 β-Fructose',
    presetKey: 'glucose_alpha',
  },
  {
    id: 'starch',
    nameVi: 'Tinh bột (Amylose & Amylopectin)',
    formula: '(C6H10O5)n',
    molarMass: 162,
    groupVi: 'Polysaccharide (Liên kết α-1,4 và α-1,6)',
    ringStructureVi: 'Amylose xoắn lò xo (tạo phức xanh tím với I₂), amylopectin phân nhánh',
    silverMirror: false,
    hydrolysisProductsVi: 'Thủy phân hoàn toàn tạo n Glucose',
    presetKey: 'glucose_alpha',
  },
  {
    id: 'cellulose',
    nameVi: 'Cellulose',
    formula: '(C6H10O5)n',
    molarMass: 162,
    groupVi: 'Polysaccharide (Liên kết β-1,4-glycoside)',
    ringStructureVi: 'Mạch thẳng kéo dài, liên kết H giữa các mạch tạo sợi bền chắc',
    silverMirror: false,
    hydrolysisProductsVi: 'Thủy phân cho Glucose; tác dụng HNO₃ đặc tạo cellulose trinitrate',
    presetKey: 'glucose_alpha',
  },
];

export function solveCarbohydrateProcess(
  starchKg: number,
  hydrolysisYieldPct: number,
  fermentationYieldPct: number
): { glucoseKg: number; ethanolKg: number; co2VolumeM3: number; stepsVi: string[] } {
  const m = Math.max(0.1, starchKg);
  const h1 = Math.max(0.01, Math.min(1, hydrolysisYieldPct / 100));
  const h2 = Math.max(0.01, Math.min(1, fermentationYieldPct / 100));
  const molUnits = (m * 1000) / 162; // mol C6H10O5
  const molGlu = molUnits * h1;
  const glucoseKg = (molGlu * 180) / 1000;
  const molEthanol = molGlu * 2 * h2;
  const ethanolKg = (molEthanol * 46) / 1000;
  const co2VolumeM3 = (molEthanol * 24.79) / 1000;
  return {
    glucoseKg,
    ethanolKg,
    co2VolumeM3,
    stepsVi: [
      `(C₆H₁₀O₅)ₙ (162n) → n C₆H₁₂O₆ (180n) → 2n C₂H₅OH (92n) + 2n CO₂.`,
      `Lượng glucose thu được (H₁ = ${hydrolysisYieldPct}%): ${glucoseKg.toFixed(2)} kg.`,
      `Lượng etanol tuyệt đối thu được (H₂ = ${fermentationYieldPct}%): ${ethanolKg.toFixed(2)} kg (kèm ${co2VolumeM3.toFixed(3)} m³ CO₂ ở 25 °C).`,
    ],
  };
}

// -------------------------------------------------------------------------
// 3. NITROGEN ORGANICS: AMINE BASICITY, AMINO ACID ZWITTERION & PEPTIDE
// -------------------------------------------------------------------------

export interface AminoAcidSpec {
  id: string;
  symbol: string;
  nameVi: string;
  molarMass: number;
  pKa1: number; // -COOH
  pKa2: number; // -NH3+
  pKaSide?: number;
  pI: number;
  formulaVi: string;
}

export const AMINO_ACID_CATALOG: AminoAcidSpec[] = [
  { id: 'gly', symbol: 'Gly', nameVi: 'Glycine', molarMass: 75, pKa1: 2.34, pKa2: 9.60, pI: 5.97, formulaVi: 'H₂N–CH₂–COOH' },
  { id: 'ala', symbol: 'Ala', nameVi: 'Alanine', molarMass: 89, pKa1: 2.34, pKa2: 9.69, pI: 6.02, formulaVi: 'H₂N–CH(CH₃)–COOH' },
  { id: 'val', symbol: 'Val', nameVi: 'Valine', molarMass: 117, pKa1: 2.32, pKa2: 9.62, pI: 5.97, formulaVi: 'H₂N–CH(CH(CH₃)₂)–COOH' },
  { id: 'lys', symbol: 'Lys', nameVi: 'Lysine (2 nhóm NH₂)', molarMass: 146, pKa1: 2.18, pKa2: 8.95, pKaSide: 10.53, pI: 9.74, formulaVi: 'H₂N–(CH₂)₄–CH(NH₂)–COOH' },
  { id: 'glu', symbol: 'Glu', nameVi: 'Glutamic Acid (2 nhóm COOH)', molarMass: 147, pKa1: 2.19, pKa2: 9.67, pKaSide: 4.25, pI: 3.22, formulaVi: 'HOOC–(CH₂)₂–CH(NH₂)–COOH' },
];

export interface AminoAcidSpeciationPoint {
  pH: number;
  cationFrac: number;
  zwitterFrac: number;
  anionFrac: number;
  netCharge: number;
}

export function computeAminoAcidSpeciationCurve(aa: AminoAcidSpec, queryPh: number): {
  curve: AminoAcidSpeciationPoint[];
  atQueryPh: AminoAcidSpeciationPoint;
  migrationVi: string;
} {
  const evalAtPh = (pH: number): AminoAcidSpeciationPoint => {
    const h = Math.pow(10, -pH);
    const k1 = Math.pow(10, -aa.pKa1);
    const k2 = Math.pow(10, -aa.pKa2);
    const denom = h * h + h * k1 + k1 * k2;
    const fCat = (h * h) / denom;
    const fZwit = (h * k1) / denom;
    const fAn = (k1 * k2) / denom;
    let netCharge = fCat - fAn;
    if (aa.id === 'lys' && aa.pKaSide) {
      const fExtra = h / (h + Math.pow(10, -aa.pKaSide));
      netCharge += fExtra;
    } else if (aa.id === 'glu' && aa.pKaSide) {
      const fExtraAn = Math.pow(10, -aa.pKaSide) / (h + Math.pow(10, -aa.pKaSide));
      netCharge -= fExtraAn;
    }
    return {
      pH: Number(pH.toFixed(1)),
      cationFrac: Number((fCat * 100).toFixed(1)),
      zwitterFrac: Number((fZwit * 100).toFixed(1)),
      anionFrac: Number((fAn * 100).toFixed(1)),
      netCharge: Number(netCharge.toFixed(2)),
    };
  };

  const curve: AminoAcidSpeciationPoint[] = [];
  for (let p = 0; p <= 14; p += 0.5) {
    curve.push(evalAtPh(p));
  }
  const atQueryPh = evalAtPh(Math.max(0, Math.min(14, queryPh)));
  let migrationVi = 'Tại pH ≈ pI: Ion lưỡng cực không dịch chuyển trong điện trường (độ tan tối thiểu).';
  if (atQueryPh.netCharge > 0.1) {
    migrationVi = `Tại pH = ${queryPh.toFixed(1)} < pI (${aa.pI}): Tồn tại chủ yếu dạng CATION (${atQueryPh.netCharge > 0 ? '+' : ''}${atQueryPh.netCharge.toFixed(2)}) → di chuyển về cực ÂM (Catot).`;
  } else if (atQueryPh.netCharge < -0.1) {
    migrationVi = `Tại pH = ${queryPh.toFixed(1)} > pI (${aa.pI}): Tồn tại chủ yếu dạng ANION (${atQueryPh.netCharge.toFixed(2)}) → di chuyển về cực DƯƠNG (Anot).`;
  }

  return { curve, atQueryPh, migrationVi };
}

// -------------------------------------------------------------------------
// 4. POLYMERS & COPOLYMER CALCULATOR
// -------------------------------------------------------------------------

export interface PolymerCatalogItem {
  id: string;
  nameVi: string;
  monomerVi: string;
  unitMass: number;
  synthesisType: 'Trùng hợp (Addition)' | 'Trùng ngưng (Condensation)';
  structureFeatureVi: string;
  presetKey: string;
}

export const POLYMERS_CATALOG: PolymerCatalogItem[] = [
  {
    id: 'pe',
    nameVi: 'Polietilen (PE)',
    monomerVi: 'CH₂=CH₂',
    unitMass: 28,
    synthesisType: 'Trùng hợp (Addition)',
    structureFeatureVi: 'Mạch không phân nhánh, dẻo nhiệt, không tác dụng acid/kiềm.',
    presetKey: 'pe_oligomer',
  },
  {
    id: 'pvc',
    nameVi: 'Poli(vinyl clorua) (PVC)',
    monomerVi: 'CH₂=CHCl',
    unitMass: 62.5,
    synthesisType: 'Trùng hợp (Addition)',
    structureFeatureVi: 'Chất rắn vô định hình, cách điện tốt, làm ống dẫn nước.',
    presetKey: 'pe_oligomer',
  },
  {
    id: 'ps',
    nameVi: 'Polistiren (PS)',
    monomerVi: 'C₆H₅–CH=CH₂',
    unitMass: 104,
    synthesisType: 'Trùng hợp (Addition)',
    structureFeatureVi: 'Nhựa cứng trong suốt hoặc tạo xốp cách nhiệt.',
    presetKey: 'styrene',
  },
  {
    id: 'nylon66',
    nameVi: 'Nilon-6,6 (Tơ poliamit)',
    monomerVi: 'H₂N(CH₂)₆NH₂ + HOOC(CH₂)₄COOH',
    unitMass: 226,
    synthesisType: 'Trùng ngưng (Condensation)',
    structureFeatureVi: 'Chứa liên kết –CO–NH– kém bền trong acid mạnh và kiềm đặc.',
    presetKey: 'peptide_gly_ala',
  },
  {
    id: 'pet',
    nameVi: 'Poli(etilen terephtalat) (Tơ lapsan / PET)',
    monomerVi: 'HO–CH₂–CH₂–OH + HOOC–C₆H₄–COOH',
    unitMass: 192,
    synthesisType: 'Trùng ngưng (Condensation)',
    structureFeatureVi: 'Tơ polieste, độ bền cơ học và chịu nhiệt cao.',
    presetKey: 'ethyl_acetate',
  },
];

export function solveCopolymerBunaS(
  polymerMassG: number,
  br2ReactedMol: number
): {
  butadieneRatio: number;
  styreneRatio: number;
  butadienePctMass: number;
  notesVi: string[];
} {
  // Buna-S: m C4H6 (54) + k C8H8 (104), 1 C4H6 adds 1 mol Br2
  const m = Math.max(1, polymerMassG);
  const molButadiene = Math.max(0.001, Math.min(m / 54 - 0.0001, br2ReactedMol));
  const massButadiene = molButadiene * 54;
  const massStyrene = Math.max(0, m - massButadiene);
  const molStyrene = massStyrene / 104;
  const ratio = molStyrene > 1e-6 ? molButadiene / molStyrene : 999;
  const butadienePctMass = (massButadiene / m) * 100;
  return {
    butadieneRatio: ratio,
    styreneRatio: 1,
    butadienePctMass,
    notesVi: [
      `1 mắt xích buta-1,3-đien (–CH₂–CH=CH–CH₂–, M = 54) còn 1 nối đôi C=C phản ứng vừa đủ 1 mol Br₂.`,
      `n(C₄H₆) = n(Br₂) = ${molButadiene.toFixed(4)} mol (${massButadiene.toFixed(2)} g, chiếm ${butadienePctMass.toFixed(1)}%).`,
      `n(Stiren C₈H₈) = ${massStyrene.toFixed(2)} / 104 = ${molStyrene.toFixed(4)} mol ⇒ Tỉ lệ mắt xích Butadien : Stiren ≈ ${ratio.toFixed(2)} : 1.`,
    ],
  };
}

// -------------------------------------------------------------------------
// 5. ELECTROCHEMISTRY: GALVANIC CELL (NERNST) & FARADAY ELECTROLYSIS
// -------------------------------------------------------------------------

export interface ElectrodeHalfCell {
  id: string;
  coupleLabel: string;
  metalSymbol: string;
  ionSymbol: string;
  nElectrons: number;
  e0Volt: number;
  atomicMass: number;
}

export const ELECTRODE_COUPLES: ElectrodeHalfCell[] = [
  { id: 'mg', coupleLabel: 'Mg²⁺/Mg', metalSymbol: 'Mg', ionSymbol: 'Mg²⁺', nElectrons: 2, e0Volt: -2.37, atomicMass: 24 },
  { id: 'al', coupleLabel: 'Al³⁺/Al', metalSymbol: 'Al', ionSymbol: 'Al³⁺', nElectrons: 3, e0Volt: -1.66, atomicMass: 27 },
  { id: 'zn', coupleLabel: 'Zn²⁺/Zn', metalSymbol: 'Zn', ionSymbol: 'Zn²⁺', nElectrons: 2, e0Volt: -0.76, atomicMass: 65 },
  { id: 'fe', coupleLabel: 'Fe²⁺/Fe', metalSymbol: 'Fe', ionSymbol: 'Fe²⁺', nElectrons: 2, e0Volt: -0.44, atomicMass: 56 },
  { id: 'ni', coupleLabel: 'Ni²⁺/Ni', metalSymbol: 'Ni', ionSymbol: 'Ni²⁺', nElectrons: 2, e0Volt: -0.26, atomicMass: 59 },
  { id: 'h', coupleLabel: '2H⁺/H₂ (SHE)', metalSymbol: 'H₂', ionSymbol: 'H⁺', nElectrons: 2, e0Volt: 0.00, atomicMass: 1 },
  { id: 'cu', coupleLabel: 'Cu²⁺/Cu', metalSymbol: 'Cu', ionSymbol: 'Cu²⁺', nElectrons: 2, e0Volt: 0.34, atomicMass: 64 },
  { id: 'ag', coupleLabel: 'Ag⁺/Ag', metalSymbol: 'Ag', ionSymbol: 'Ag⁺', nElectrons: 1, e0Volt: 0.80, atomicMass: 108 },
];

export interface GalvanicCellResult {
  anode: ElectrodeHalfCell;
  cathode: ElectrodeHalfCell;
  e0CellVolt: number;
  eNernstVolt: number;
  deltaGKjMol: number;
  overallReactionVi: string;
  anodeHalfVi: string;
  cathodeHalfVi: string;
  electronFlowVi: string;
}

export function solveGalvanicCell(
  left: ElectrodeHalfCell,
  right: ElectrodeHalfCell,
  concLeftM: number,
  concRightM: number,
  tempK = 298.15
): GalvanicCellResult {
  const isLeftAnode = left.e0Volt <= right.e0Volt;
  const anode = isLeftAnode ? left : right;
  const cathode = isLeftAnode ? right : left;
  const cAn = Math.max(1e-4, isLeftAnode ? concLeftM : concRightM);
  const cCat = Math.max(1e-4, isLeftAnode ? concRightM : concLeftM);

  const e0CellVolt = cathode.e0Volt - anode.e0Volt;
  // Nernst equation for each half-cell at T (K): E = E0 + (0.05916*T/298.15)/n * log10([ion])
  const kT = (8.31446 * tempK * Math.LN10) / 96485.33;
  const eAn = anode.e0Volt + (kT / anode.nElectrons) * Math.log10(cAn);
  const eCat = cathode.e0Volt + (kT / cathode.nElectrons) * Math.log10(cCat);
  const eNernstVolt = eCat - eAn;

  const lcmN = anode.nElectrons === cathode.nElectrons ? anode.nElectrons : anode.nElectrons * cathode.nElectrons;
  const kAn = lcmN / anode.nElectrons;
  const kCat = lcmN / cathode.nElectrons;
  const deltaGKjMol = -(lcmN * 96.48533 * eNernstVolt);

  return {
    anode,
    cathode,
    e0CellVolt,
    eNernstVolt,
    deltaGKjMol,
    overallReactionVi: `${kAn}${anode.metalSymbol} + ${kCat}${cathode.ionSymbol} → ${kAn}${anode.ionSymbol} + ${kCat}${cathode.metalSymbol}`,
    anodeHalfVi: `Anode (− · Oxi hóa): ${anode.metalSymbol} → ${anode.ionSymbol} + ${anode.nElectrons}e⁻`,
    cathodeHalfVi: `Cathode (+ · Khử): ${cathode.ionSymbol} + ${cathode.nElectrons}e⁻ → ${cathode.metalSymbol}`,
    electronFlowVi: `Electron chạy mạch ngoài từ ${anode.metalSymbol} (Anode −) → Vôn kế → ${cathode.metalSymbol} (Cathode +).`,
  };
}

export type ElectrolysisSystemId = 'cuso4_inert' | 'nacl_inert' | 'cucl2_inert' | 'agno3_inert';

export interface FaradayElectrolysisResult {
  neMol: number;
  cathodeProductVi: string;
  cathodeMassG: number;
  h2GasLiter: number;
  anodeGasVi: string;
  anodeGasLiter: number;
  solutionPhEstimate: number;
  stepsVi: string[];
}

export function solveFaradayElectrolysis(
  systemId: ElectrolysisSystemId,
  initialSaltMol: number,
  volumeLiter: number,
  currentAmpere: number,
  timeSeconds: number
): FaradayElectrolysisResult {
  const F = 96485;
  const I = Math.max(0.1, currentAmpere);
  const t = Math.max(0, timeSeconds);
  const n0 = Math.max(0.01, initialSaltMol);
  const V = Math.max(0.05, volumeLiter);
  const ne = (I * t) / F;

  let cathodeProductVi = '';
  let cathodeMassG = 0;
  let h2GasLiter = 0;
  let anodeGasVi = '';
  let anodeGasLiter = 0;
  let deltaHOrOhMol = 0; // + for H+, - for OH-

  if (systemId === 'cuso4_inert') {
    const neMaxCu = 2 * n0;
    const cuMol = Math.min(ne, neMaxCu) / 2;
    const h2Mol = ne > neMaxCu ? (ne - neMaxCu) / 2 : 0;
    const o2Mol = ne / 4;
    cathodeMassG = cuMol * 64;
    h2GasLiter = h2Mol * 24.79;
    anodeGasLiter = o2Mol * 24.79;
    cathodeProductVi = h2Mol > 0 ? `Cu (${cathodeMassG.toFixed(2)} g) + H₂ (${h2Mol.toFixed(4)} mol)` : `Cu bám cực âm: ${cathodeMassG.toFixed(2)} g`;
    anodeGasVi = `O₂ thoát ở cực dương: ${o2Mol.toFixed(4)} mol`;
    deltaHOrOhMol = cuMol * 2; // 2 H+ formed per Cu2+ reduced until water electrolysis both sides neutralizes
  } else if (systemId === 'cucl2_inert') {
    const neMax = 2 * n0;
    const cuMol = Math.min(ne, neMax) / 2;
    const cl2Mol = Math.min(ne, neMax) / 2;
    const h2Mol = ne > neMax ? (ne - neMax) / 2 : 0;
    const o2Mol = ne > neMax ? (ne - neMax) / 4 : 0;
    cathodeMassG = cuMol * 64;
    h2GasLiter = h2Mol * 24.79;
    anodeGasLiter = (cl2Mol + o2Mol) * 24.79;
    cathodeProductVi = h2Mol > 0 ? `Cu (${cathodeMassG.toFixed(2)} g) + H₂` : `Cu: ${cathodeMassG.toFixed(2)} g`;
    anodeGasVi = o2Mol > 0 ? `Cl₂ (${cl2Mol.toFixed(3)} mol) + O₂ (${o2Mol.toFixed(3)} mol)` : `Cl₂: ${cl2Mol.toFixed(4)} mol`;
    deltaHOrOhMol = 0;
  } else if (systemId === 'nacl_inert') {
    // NaCl membrane electrolysis: 2Cl- -> Cl2 + 2e, 2H2O + 2e -> H2 + 2OH-
    const h2Mol = ne / 2;
    const cl2Mol = Math.min(ne, n0) / 2;
    const o2Mol = ne > n0 ? (ne - n0) / 4 : 0;
    h2GasLiter = h2Mol * 24.79;
    anodeGasLiter = (cl2Mol + o2Mol) * 24.79;
    cathodeProductVi = `Khí H₂ (Catot): ${h2Mol.toFixed(4)} mol`;
    anodeGasVi = o2Mol > 0 ? `Cl₂ (${cl2Mol.toFixed(3)} mol) + O₂ (${o2Mol.toFixed(3)} mol)` : `Khí Cl₂ (Anot): ${cl2Mol.toFixed(4)} mol`;
    deltaHOrOhMol = -Math.min(ne, n0); // OH- net generated while Cl- is oxidized
  } else {
    // AgNO3
    const neMaxAg = n0;
    const agMol = Math.min(ne, neMaxAg);
    const h2Mol = ne > neMaxAg ? (ne - neMaxAg) / 2 : 0;
    const o2Mol = ne / 4;
    cathodeMassG = agMol * 108;
    h2GasLiter = h2Mol * 24.79;
    anodeGasLiter = o2Mol * 24.79;
    cathodeProductVi = `Ag bám cực âm: ${cathodeMassG.toFixed(2)} g${h2Mol > 0 ? ' + H₂' : ''}`;
    anodeGasVi = `O₂ thoát ở cực dương: ${o2Mol.toFixed(4)} mol`;
    deltaHOrOhMol = agMol; // H+ generated
  }

  let pH = 7.0;
  if (deltaHOrOhMol > 1e-6) {
    pH = Math.max(0, -Math.log10(deltaHOrOhMol / V));
  } else if (deltaHOrOhMol < -1e-6) {
    pH = Math.min(14, 14 + Math.log10(-deltaHOrOhMol / V));
  }

  return {
    neMol: ne,
    cathodeProductVi,
    cathodeMassG,
    h2GasLiter,
    anodeGasVi,
    anodeGasLiter,
    solutionPhEstimate: Number(pH.toFixed(2)),
    stepsVi: [
      `Định luật Faraday: n(e⁻ trao đổi) = (I × t) / F = (${I.toFixed(1)} × ${t.toFixed(0)}) / 96485 = ${ne.toFixed(4)} mol.`,
      `Catot (−): ${cathodeProductVi}${h2GasLiter > 0 ? ` (${h2GasLiter.toFixed(2)} L H₂)` : ''}.`,
      `Anot (+): ${anodeGasVi} (tổng V khí = ${anodeGasLiter.toFixed(2)} L ở 25 °C).`,
      `pH dung dịch ước tính sau điện phân (V = ${V.toFixed(2)} L): pH ≈ ${pH.toFixed(2)}.`,
    ],
  };
}

// -------------------------------------------------------------------------
// 6. METAL CORROSION, CRYSTALS, COMPLEXES & INDUSTRIAL CHEMISTRY
// -------------------------------------------------------------------------

export type CorrosionModeId = 'chemical_fe_hcl' | 'electrochem_fe_c' | 'sacrificial_fe_zn';

export interface CorrosionScenarioResult {
  titleVi: string;
  corrosionKindVi: string;
  ironLossRelative: string;
  anodeReactionVi: string;
  cathodeReactionVi: string;
  mechanismVi: string;
}

export function solveMetalCorrosionCell(mode: CorrosionModeId): CorrosionScenarioResult {
  if (mode === 'chemical_fe_hcl') {
    return {
      titleVi: 'Thép nguyên chất / Sắt trong khí quyển khô hoặc dung dịch HCl sạch',
      corrosionKindVi: 'Ăn mòn HÓA HỌC (Trao đổi electron trực tiếp, không phát sinh dòng điện)',
      ironLossRelative: 'Chậm · Tỉ lệ theo diện tích bề mặt',
      anodeReactionVi: 'Fe + 2H⁺ → Fe²⁺ + H₂↑ (trực tiếp tại chỗ)',
      cathodeReactionVi: 'Không tách biệt hai điện cực',
      mechanismVi: 'Electron chuyển trực tiếp từ nguyên tử Fe sang chất oxi hóa (H⁺ hoặc O₂ ở nhiệt độ cao).',
    };
  }
  if (mode === 'electrochem_fe_c') {
    return {
      titleVi: 'Gang / Thép (hợp kim Fe–C) ngoài không khí ẩm',
      corrosionKindVi: 'Ăn mòn ĐIỆN HÓA HỌC (Vô số pin vi mô Fe–C)',
      ironLossRelative: 'Rất nhanh · Fe bị ăn mòn liên tục',
      anodeReactionVi: 'Cực âm Fe (E° = −0,44 V): Fe → Fe²⁺ + 2e⁻',
      cathodeReactionVi: 'Cực dương C (Than chì): O₂ + 2H₂O + 4e⁻ → 4OH⁻ (hoặc 2H⁺ + 2e⁻ → H₂ nếu có acid)',
      mechanismVi: 'Fe đóng vai trò Anode bị oxi hóa nhanh, e⁻ chảy qua mạch nội kim loại sang hạt C, tạo gỉ sắt Fe₂O₃·nH₂O.',
    };
  }
  return {
    titleVi: 'Bảo vệ vỏ tàu thép bằng khối Kẽm (Zn) gắn vào thân (Bảo vệ Catot)',
    corrosionKindVi: 'Ăn mòn ĐIỆN HÓA CÓ KIỂM SOÁT (Anode hy sinh)',
    ironLossRelative: 'Fe được bảo vệ ~100% · Chỉ Zn hao mòn theo thời gian',
    anodeReactionVi: 'Cực âm Zn (E° = −0,76 V < −0,44 V): Zn → Zn²⁺ + 2e⁻ (Zn bị ăn mòn thay Fe)',
    cathodeReactionVi: 'Cực dương Fe: O₂ + 2H₂O + 4e⁻ → 4OH⁻ (Fe không bị oxi hóa)',
    mechanismVi: 'Kim loại hoạt động mạnh hơn (Zn, Mg) làm cực âm hi sinh nhường electron bơm liên tục vào vỏ thép.',
  };
}

export interface MetalCrystalInfo {
  id: string;
  latticeType: 'BCC' | 'FCC' | 'HCP';
  nameVi: string;
  examplesVi: string;
  packingPct: number;
  coordinationNum: number;
  atomsPerUnitCell: number;
  presetKey: string;
}

export const METAL_CRYSTALS_INFO: MetalCrystalInfo[] = [
  {
    id: 'bcc',
    latticeType: 'BCC',
    nameVi: 'Lập phương tâm khối (BCC)',
    examplesVi: 'α-Fe, Li, Na, K, Cr, W',
    packingPct: 68,
    coordinationNum: 8,
    atomsPerUnitCell: 2,
    presetKey: 'metal_fe_bcc',
  },
  {
    id: 'fcc',
    latticeType: 'FCC',
    nameVi: 'Lập phương tâm mặt (FCC)',
    examplesVi: 'Cu, Ag, Au, Al, Ni, Pb',
    packingPct: 74,
    coordinationNum: 12,
    atomsPerUnitCell: 4,
    presetKey: 'metal_cu_fcc',
  },
  {
    id: 'hcp',
    latticeType: 'HCP',
    nameVi: 'Lục phương chặt khít (HCP)',
    examplesVi: 'Mg, Zn, Ti, Be, Co',
    packingPct: 74,
    coordinationNum: 12,
    atomsPerUnitCell: 6,
    presetKey: 'metal_cu_fcc',
  },
];

export interface CoordinationComplexSpec {
  id: string;
  formula: string;
  nameVi: string;
  centralIon: string;
  ligandVi: string;
  coordNumber: number;
  geometryVi: string;
  hybridization: string;
  colorHex: string;
  colorVi: string;
  deltaOKjMol: string;
  presetKey: string;
  noteVi: string;
}

export const COORDINATION_COMPLEXES: CoordinationComplexSpec[] = [
  {
    id: 'cu_nh3',
    formula: '[Cu(NH₃)₄]²⁺',
    nameVi: 'Tetraamminecopper(II)',
    centralIon: 'Cu²⁺ (3d⁹)',
    ligandVi: '4 × NH₃ (từ cặp e⁻ tự do trên N)',
    coordNumber: 4,
    geometryVi: 'Vuông phẳng (Square Planar)',
    hybridization: 'dsp²',
    colorHex: '#2563EB',
    colorVi: 'Xanh lam thẫm',
    deltaOKjMol: '≈ 180 kJ/mol',
    presetKey: 'complex_cu_nh3',
    noteVi: 'Tạo thành khi cho NH₃ dư vào Cu(OH)₂ xanh nhạt (hòa tan kết tủa tạo dung dịch xanh lam thẫm).',
  },
  {
    id: 'fe_cn6',
    formula: '[Fe(CN)₆]³⁻',
    nameVi: 'Hexacyanoferrate(III)',
    centralIon: 'Fe³⁺ (3d⁵)',
    ligandVi: '6 × CN⁻ (phối tử trường mạnh)',
    coordNumber: 6,
    geometryVi: 'Bát diện đều (Octahedral)',
    hybridization: 'd²sp³ (vòng trong)',
    colorHex: '#DC2626',
    colorVi: 'Đỏ nâu / Vàng hổ phách',
    deltaOKjMol: '≈ 418 kJ/mol (Δ₀ lớn, spin thấp)',
    presetKey: 'complex_fe_cn6',
    noteVi: 'Sáu phối tử CN⁻ gây tách mức năng lượng d (t₂g – eg) lớn, chỉ còn 1 e⁻ độc thân.',
  },
  {
    id: 'ag_nh3',
    formula: '[Ag(NH₃)₂]⁺',
    nameVi: 'Diamminesilver(I) (Tollens)',
    centralIon: 'Ag⁺ (4d¹⁰)',
    ligandVi: '2 × NH₃',
    coordNumber: 2,
    geometryVi: 'Đường thẳng (Linear 180°)',
    hybridization: 'sp',
    colorHex: '#CBD5E1',
    colorVi: 'Trong suốt không màu',
    deltaOKjMol: 'd¹⁰ bão hòa (không chuyển d–d)',
    presetKey: 'complex_ag_nh3',
    noteVi: 'Là thành phần hoạt động của thuốc thử Tollens dùng nhận biết nhóm –CHO.',
  },
  {
    id: 'zn_nh3',
    formula: '[Zn(NH₃)₄]²⁺',
    nameVi: 'Tetraamminezinc(II)',
    centralIon: 'Zn²⁺ (3d¹⁰)',
    ligandVi: '4 × NH₃',
    coordNumber: 4,
    geometryVi: 'Tứ diện đều (109,5°)',
    hybridization: 'sp³',
    colorHex: '#E2E8F0',
    colorVi: 'Không màu',
    deltaOKjMol: 'd¹⁰ đầy (không hấp thụ ánh sáng nhìn thấy)',
    presetKey: 'complex_zn_nh3',
    noteVi: 'Hòa tan Zn(OH)₂ lưỡng tính trong dung dịch NH₃ dư.',
  },
];

export type IndustrialSectorId = 'metallurgy' | 'fertilizer' | 'petrochemical' | 'chlor_alkali';

export interface IndustrialCalculation {
  titleVi: string;
  headlineMetricLabel: string;
  headlineMetricValue: string;
  byproductLabel: string;
  byproductValue: string;
  keyEquationsVi: string[];
  engineeringNotesVi: string[];
}

export function solveIndustrialProcess(
  sector: IndustrialSectorId,
  feedstockTons: number,
  efficiencyPct: number
): IndustrialCalculation {
  const m = Math.max(0.1, feedstockTons);
  const eff = Math.max(0.1, Math.min(1, efficiencyPct / 100));

  if (sector === 'metallurgy') {
    // Fe2O3 (160) -> 2 Fe (112) in 96% pig iron (4% C)
    const fePureTons = m * (112 / 160) * eff;
    const pigIronTons = fePureTons / 0.96;
    const co2Tons = m * ((3 * 44) / 160) * eff;
    return {
      titleVi: 'Lò cao Luyện Gang – Thép từ quặng Hematit (Fe₂O₃)',
      headlineMetricLabel: 'Sản lượng Gang thô (96% Fe)',
      headlineMetricValue: `${pigIronTons.toFixed(2)} tấn`,
      byproductLabel: 'Khí thải CO₂ sinh ra',
      byproductValue: `${co2Tons.toFixed(2)} tấn`,
      keyEquationsVi: [
        'Tạo chất khử CO: C + O₂ → CO₂; CO₂ + C → 2CO',
        'Khử hoàn nguyên từng bước: 3Fe₂O₃ → 2Fe₃O₄ → 6FeO → 6Fe',
        'Tạo xỉ CaSiO₃: CaCO₃ → CaO + CO₂; CaO + SiO₂ → CaSiO₃ (nổi lên bảo vệ gang lỏng)',
      ],
      engineeringNotesVi: [
        `Từ ${m.toFixed(1)} tấn Fe₂O₃ tinh khiết với hiệu suất ${efficiencyPct}% thu ${fePureTons.toFixed(2)} tấn Fe nguyên chất (~${pigIronTons.toFixed(2)} tấn gang).`,
        'Luyện thép bằng lò thổi Oxy (LD): thổi O₂ oxi hóa bớt C (xuống < 2%), Si, Mn, P, S.',
      ],
    };
  }

  if (sector === 'fertilizer') {
    // 2 NH3 (34) + CO2 -> CO(NH2)2 (60) + H2O
    const ureaTons = m * (60 / 34) * eff;
    const nh3NContentPct = (28 / 60) * 100;
    return {
      titleVi: 'Tổng hợp Phân đạm Urê & Supephotphat công nghiệp',
      headlineMetricLabel: 'Sản lượng Phân Urê CO(NH₂)₂',
      headlineMetricValue: `${ureaTons.toFixed(2)} tấn`,
      byproductLabel: 'Độ dinh dưỡng (%N)',
      byproductValue: `${nh3NContentPct.toFixed(2)}% N`,
      keyEquationsVi: [
        'Tổng hợp NH₃ (Haber): N₂ + 3H₂ ⇌ 2NH₃ (450 °C, 200 atm, xúc tác Fe)',
        'Tổng hợp Urê: 2NH₃ + CO₂ ⇌ CO(NH₂)₂ + H₂O (180–200 °C, 200 atm)',
        'Supephotphat đơn: Ca₃(PO₄)₂ + 2H₂SO₄ → Ca(H₂PO₄)₂ + 2CaSO₄',
      ],
      engineeringNotesVi: [
        `Từ ${m.toFixed(1)} tấn NH₃ thu được ${ureaTons.toFixed(2)} tấn Urê (chứa 46,67% N — cao nhất trong các loại đạm rắn).`,
        'Không bón chung Urê/đạm amoni với vôi Ca(OH)₂ để tránh mất đạm dưới dạng khí NH₃.',
      ],
    };
  }

  if (sector === 'petrochemical') {
    // Steam cracking & catalytic reforming indices
    const ethyleneTons = m * 0.34 * eff;
    const propyleneTons = m * 0.16 * eff;
    return {
      titleVi: 'Hóa dầu: Cracking xúc tác, Steam Cracking & Chỉ số Octane',
      headlineMetricLabel: 'Etilen (C₂H₄) thu được (~34%)',
      headlineMetricValue: `${ethyleneTons.toFixed(2)} tấn`,
      byproductLabel: 'Propilen (C₃H₆ ~16%)',
      byproductValue: `${propyleneTons.toFixed(2)} tấn`,
      keyEquationsVi: [
        'Cracking alkane dài: C₁₆H₃₄ → C₈H₁₈ + C₈H₁₆ (tăng phân đoạn xăng)',
        'Reforming (xúc tác Pt): n-Hexane → Cyclohexane / Benzen + 4H₂ (tăng chỉ số octane RON)',
        'Steam cracking: C₂H₆ → C₂H₄ + H₂ (800–850 °C)',
      ],
      engineeringNotesVi: [
        'Chỉ số Octane: Isooctan (2,2,4-trimetylpentan) quy ước = 100; n-Heptan = 0.',
        `Từ ${m.toFixed(1)} tấn nguyên liệu Naphtha với hiệu suất chuyển hóa ${efficiencyPct}% tạo ${ethyleneTons.toFixed(2)} tấn etilen cho nhựa PE/PVC.`,
      ],
    };
  }

  // Chlor-alkali: 2 NaCl (117) + 2 H2O -> 2 NaOH (80) + Cl2 (71) + H2 (2)
  const naohTons = m * (80 / 117) * eff;
  const cl2Tons = m * (71 / 117) * eff;
  return {
    titleVi: 'Công nghiệp Chlor–Alkali (Điện phân NaCl bão hòa có màng trao đổi ion)',
    headlineMetricLabel: 'Xút NaOH 100% sản xuất',
    headlineMetricValue: `${naohTons.toFixed(2)} tấn`,
    byproductLabel: 'Khí Clo (Cl₂)',
    byproductValue: `${cl2Tons.toFixed(2)} tấn`,
    keyEquationsVi: [
      'Anot (+ · Titan): 2Cl⁻ → Cl₂↑ + 2e⁻',
      'Catot (− · Thép): 2H₂O + 2e⁻ → H₂↑ + 2OH⁻',
      'Màng trao đổi cation (Nafion): Chỉ cho Na⁺ đi từ khoang Anot → Catot, ngăn Cl₂ phản ứng lại với OH⁻ thành nước Javel.',
    ],
    engineeringNotesVi: [
      `Tiêu thụ ${m.toFixed(1)} tấn muối tinh NaCl (H = ${efficiencyPct}%) thu đồng thời ${naohTons.toFixed(2)} tấn NaOH, ${cl2Tons.toFixed(2)} tấn Cl₂ và ${(m * (2 / 117) * eff).toFixed(3)} tấn H₂.`,
      'Nếu bỏ màng ngăn: Cl₂ + 2NaOH → NaCl + NaClO + H₂O (nước Javel tẩy rửa).',
    ],
  };
}
