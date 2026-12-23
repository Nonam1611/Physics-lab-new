export type VesselType = 'erlenmeyer' | 'beaker' | 'round_flask' | 'test_tube';
export type DispenserType = 'buret' | 'pipette';
export type HeaterType = 'hotplate' | 'spirit_burner';
export type ReagentCategory = 'acid' | 'base' | 'salt' | 'oxide' | 'metal' | 'ligand' | 'solvent' | 'halogen' | 'oxidizer';
export type ReagentVariantTag = 'dilute' | 'conc' | 'solid' | 'pure';
export type LabIndicatorId = 'none' | 'phenolphthalein' | 'bromothymol_blue' | 'methyl_orange' | 'universal';

export interface BilingualText {
  vi: string;
  en: string;
}

export interface ReagentDef {
  id: string;
  formula: string;
  baseFormula?: string;
  name: BilingualText;
  category: ReagentCategory;
  phase: 'aq' | 's' | 'l';
  variantTag?: ReagentVariantTag;
  molarMass: number; // g/mol
  solutionHex?: string;
  solidHex?: string;
  defaultMolarity?: number;
  maxMolarity?: number;
  defaultVolMl?: number;
  defaultGrams?: number;
  hazardLevel?: 'none' | 'caution' | 'danger';
  solubilityNote?: BilingualText;
  note: BilingualText;
}

export interface BatchItem {
  id: string;
  reagentId: string;
  volumeMl?: number;
  molarity?: number;
  grams?: number;
}

export interface FeedRecord {
  id: string;
  reagentId: string;
  formula: string;
  phase: 'aq' | 's' | 'l';
  moles: number;
  volumeMl?: number;
  molarity?: number;
  grams?: number;
  timestamp: number;
}

export interface OxidationStep {
  element: string;
  from: string;
  to: string;
  role: 'oxidized' | 'reduced';
  electrons: number;
}

export interface SafetyAlert {
  code: string;
  severity: 'caution' | 'danger';
  title: BilingualText;
  guidance: BilingualText;
  source: 'Chem LibreTexts' | 'RSC Education';
}

export interface VesselState {
  volumeMl: number;
  temperatureC: number;
  moles: Record<string, number>;
  solids: Record<string, number>;
  gasMoles: Record<string, number>;
  indicator: LabIndicatorId;
  maxNitricMolarity?: number;
  maxSulfuricMolarity?: number;
  oxidationSteps: OxidationStep[];
  passivatedMetals: string[];
  /** Total PbI2 pool (mol) participating in Ksp(T) dissolution / cooling recrystallization */
  pbI2TotalMol: number;
  /** Accumulated reaction enthalpy (kJ) for Q = mcΔT reporting */
  cumulativeEnthalpyKj: number;
  /** Raw feed log for Stoichiometry tab */
  feedHistory: FeedRecord[];
  /** Cumulative exposure to air for slow Fe(OH)2 -> Fe(OH)3 oxidation (sec) */
  airExposureSec: number;
}

export interface ReactionEvent {
  id: string;
  equation: string;
  kind:
    | 'neutralization'
    | 'precipitation'
    | 'dissolution'
    | 'gas'
    | 'thermal'
    | 'redox'
    | 'complexation'
    | 'displacement'
    | 'passivation'
    | 'none';
  description: BilingualText;
  enthalpyKj: number;
  gasProducedMl: number;
  gasFormula?: string;
  gasHex?: string;
  precipitateDeltaG: number;
  precipitateFormula?: string;
  nucleationHex?: string;
  isGoldenRain?: boolean;
  oxidationSteps?: OxidationStep[];
  sourceRef?: 'Chem LibreTexts' | 'RSC Education';
}

export interface VesselMetrics {
  pH: number;
  pOH: number;
  solutionHex: string;
  colorLabel: BilingualText;
  turbidity: number;
  precipitateTotalG: number;
  precipitateHex: string;
  dominantPrecipitate: string | null;
  dominantPrecipitateIsGold: boolean;
  unreactedMetalG: number;
  unreactedMetalHex: string;
  platedMetalG: number;
  platedMetalHex: string;
  gasTotalMl: number;
  activeGasFormula: string | null;
  activeGasHex: string;
  no2Intensity: number;
  /** 0.2 (pale N2O4 cold) -> 1.0 (deep red-brown NO2 hot) */
  no2DimerRatio: number;
  /** Gas degassing multiplier from Henry's law vs temperature */
  henryGasFactor: number;
  thermalState: 'ambient' | 'exothermic' | 'endothermic' | 'boiling';
  safetyAlerts: SafetyAlert[];
  oxidationSteps: OxidationStep[];
  passivatedMetals: string[];
  dissolvedPbI2G: number;
  precipitatedPbI2G: number;
  pbI2SolubilityGPer100Ml: number;
  supersaturationRatio: number;
  isGoldenRainActive: boolean;
}

export interface AdditionStepResult {
  nextState: VesselState;
  events: ReactionEvent[];
  totalEnthalpyKj: number;
  deltaTempC: number;
  gasPulseIntensity: number;
  gasFormula: string | null;
  gasHex: string;
  nucleationHex: string | null;
  isGoldenRain: boolean;
  metrics: VesselMetrics;
}

export interface StoichiometryRow {
  formula: string;
  name: BilingualText;
  initialMmol: number;
  remainingMmol: number;
  consumedMmol: number;
  status: 'limiting' | 'excess' | 'partial' | 'inert';
  note: BilingualText;
}

export interface StoichiometryReport {
  rows: StoichiometryRow[];
  limitingFormula: string | null;
  totalSolidG: number;
  theoreticalPbI2G: number;
  dissolvedPbI2G: number;
  totalGasMl: number;
  solutionMassG: number;
  cumulativeEnthalpyKj: number;
  estimatedHeatQKj: number;
  deltaTFromRefC: number;
  primaryEquation: string | null;
}

export interface LabPreset {
  id: string;
  tier: 'basic' | 'intermediate' | 'advanced';
  title: BilingualText;
  summary: BilingualText;
  vessel: VesselType;
  dispenser: DispenserType;
  indicator: LabIndicatorId;
  initialTempC: number;
  useGasCollection?: boolean;
  useSpiritBurner?: boolean;
  baseAdditions: Array<{ reagentId: string; volumeMl?: number; molarity?: number; grams?: number }>;
  suggestedAddition: { reagentId: string; volumeMl?: number; molarity?: number; grams?: number };
  batchPresetItems?: Array<{ reagentId: string; volumeMl?: number; molarity?: number; grams?: number }>;
  recommendedHeatC?: number;
}

export interface LogEntry {
  step: number;
  timeSec: number;
  actionLabel: string;
  equations: string[];
  pH: number;
  temperatureC: number;
  enthalpyKj: number;
  precipitateG: number;
  gasMl: number;
  note: string;
}

export const GAS_MOLAR_VOL_ML_25C = 24790;
const WATER_HEAT_CAP_J_PER_ML_C = 4.184;

export const REFERENCE_SOURCES = [
  { name: 'Chem LibreTexts', url: 'https://chem.libretexts.org/' },
  { name: 'RSC Education', url: 'https://edu.rsc.org/' },
];

export const SOLID_SPECS: Record<
  string,
  { formula: string; molarMass: number; hex: string; isMetal?: boolean; isPlated?: boolean; isGold?: boolean; name: BilingualText }
> = {
  PbI2: { formula: 'PbI₂', molarMass: 461.01, hex: '#FACC15', isGold: true, name: { vi: 'Chì(II) iodua (mưa vàng)', en: 'Lead(II) iodide (golden rain)' } },
  AgCl: { formula: 'AgCl', molarMass: 143.32, hex: '#F1F5F9', name: { vi: 'Bạc clorua', en: 'Silver chloride' } },
  AgBr: { formula: 'AgBr', molarMass: 187.77, hex: '#FEF9C3', name: { vi: 'Bạc bromua (vàng kem)', en: 'Silver bromide' } },
  AgI: { formula: 'AgI', molarMass: 234.77, hex: '#FDE047', name: { vi: 'Bạc iodua (vàng đậm)', en: 'Silver iodide' } },
  CuOH2: { formula: 'Cu(OH)₂', molarMass: 97.56, hex: '#22B8E6', name: { vi: 'Đồng(II) hidroxit', en: 'Copper(II) hydroxide' } },
  CuO: { formula: 'CuO', molarMass: 79.55, hex: '#1E293B', name: { vi: 'Đồng(II) oxit (đen)', en: 'Copper(II) oxide (black)' } },
  FeOH2: { formula: 'Fe(OH)₂', molarMass: 89.86, hex: '#86EFAC', name: { vi: 'Sắt(II) hidroxit (trắng xanh)', en: 'Iron(II) hydroxide' } },
  FeOH3: { formula: 'Fe(OH)₃', molarMass: 106.87, hex: '#B45309', name: { vi: 'Sắt(III) hidroxit (nâu đỏ)', en: 'Iron(III) hydroxide' } },
  AlOH3: { formula: 'Al(OH)₃', molarMass: 78.0, hex: '#E2E8F0', name: { vi: 'Nhôm hidroxit', en: 'Aluminum hydroxide' } },
  CaCO3: { formula: 'CaCO₃', molarMass: 100.09, hex: '#F8FAFC', name: { vi: 'Canxi cacbonat', en: 'Calcium carbonate' } },
  BaSO4: { formula: 'BaSO₄', molarMass: 233.39, hex: '#F1F5F9', name: { vi: 'Bari sunfat (trơ acid)', en: 'Barium sulfate' } },
  MnO2: { formula: 'MnO₂', molarMass: 86.94, hex: '#451A03', name: { vi: 'Mangan đioxit (nâu đen)', en: 'Manganese dioxide' } },
  I2: { formula: 'I₂', molarMass: 253.81, hex: '#581C87', name: { vi: 'Iot tinh thể (tím nâu)', en: 'Iodine solid' } },
  FeO: { formula: 'FeO', molarMass: 71.84, hex: '#334155', name: { vi: 'Sắt(II) oxit', en: 'Iron(II) oxide' } },
  Fe2O3: { formula: 'Fe₂O₃', molarMass: 159.69, hex: '#9A3412', name: { vi: 'Sắt(III) oxit', en: 'Iron(III) oxide' } },
  Zn: { formula: 'Zn', molarMass: 65.38, hex: '#94A3B8', isMetal: true, name: { vi: 'Kẽm kim loại', en: 'Zinc granules' } },
  Mg: { formula: 'Mg', molarMass: 24.305, hex: '#CBD5E1', isMetal: true, name: { vi: 'Magie', en: 'Magnesium ribbon' } },
  Fe: { formula: 'Fe', molarMass: 55.845, hex: '#64748B', isMetal: true, name: { vi: 'Sắt kim loại', en: 'Iron filings/nail' } },
  Cu: { formula: 'Cu', molarMass: 63.546, hex: '#D97746', isMetal: true, name: { vi: 'Đồng kim loại', en: 'Copper turnings' } },
  CuPlated: { formula: 'Cu(kết tinh)', molarMass: 63.546, hex: '#C86D3B', isPlated: true, name: { vi: 'Tinh thể đồng bám', en: 'Plated copper' } },
  AgPlated: { formula: 'Ag(kết tinh)', molarMass: 107.87, hex: '#E2E8F0', isPlated: true, name: { vi: 'Tinh thể bạc bám', en: 'Silver crystals' } },
};

/**
 * Normalizes chemical formula search input (maps unicode subscripts to ASCII digits & lowercases).
 * Lets users type `Pb(NO3)2`, `h2so4`, `kmno4`, `pbi2`, etc. seamlessly.
 */
export function normalizeChemSearch(raw: string): string {
  const subMap: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '⁺': '+', '⁻': '-',
  };
  return raw
    .split('')
    .map((ch) => subMap[ch] ?? ch)
    .join('')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '');
}

/**
 * PbI2 solubility in water (g / 100 mL) vs temperature (°C) from Chem LibreTexts / RSC data.
 */
export function getPbI2SolubilityGPer100Ml(tempC: number): number {
  const table: Array<[number, number]> = [
    [0, 0.044],
    [20, 0.068],
    [25, 0.0756],
    [40, 0.124],
    [60, 0.194],
    [80, 0.295],
    [100, 0.41],
  ];
  const t = Math.max(0, Math.min(100, tempC));
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, s0] = table[i];
    const [t1, s1] = table[i + 1];
    if (t <= t1) return s0 + ((t - t0) / (t1 - t0)) * (s1 - s0);
  }
  return 0.41;
}

export const REAGENT_LIBRARY: ReagentDef[] = [
  // Solvent
  {
    id: 'H2O',
    formula: 'H₂O',
    baseFormula: 'H2O',
    name: { vi: 'Nước cất', en: 'Distilled water' },
    category: 'solvent',
    phase: 'l',
    variantTag: 'pure',
    molarMass: 18.015,
    solutionHex: '#CFE8F7',
    defaultVolMl: 25,
    solubilityNote: { vi: 'Dung môi phân cực mạnh, trung tính ở 25 °C.', en: 'Polar neutral solvent at 25 °C.' },
    note: { vi: 'Dung môi hòa tan trung tính (pH = 7.00). Lưu ý: không đổ nước vào acid đặc!', en: 'Neutral aqueous solvent (pH = 7.00). Never pour water into conc. acid.' },
  },
  // Golden Rain & Halogen / Classic video reagents
  {
    id: 'PbNO32',
    formula: 'Pb(NO₃)₂',
    baseFormula: 'PbNO32',
    name: { vi: 'Chì(II) nitrat', en: 'Lead(II) nitrate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 331.21,
    solutionHex: '#E6F2FA',
    defaultMolarity: 0.1,
    maxMolarity: 1.0,
    defaultVolMl: 20,
    hazardLevel: 'danger',
    solubilityNote: { vi: 'Tan tốt trong nước; tạo kết tủa vàng PbI₂ với I⁻.', en: 'Soluble; precipitates golden PbI₂ with I⁻.' },
    note: { vi: 'Dung dịch không màu chứa Pb²⁺; gặp KI tạo đám mây vàng óng PbI₂ (mưa vàng).', en: 'Colorless Pb²⁺ solution; reacts with KI to form golden PbI₂ clouds.' },
  },
  {
    id: 'PbNO32_s',
    formula: 'Pb(NO₃)₂',
    baseFormula: 'PbNO32',
    name: { vi: 'Chì(II) nitrat (rắn)', en: 'Lead(II) nitrate (solid)' },
    category: 'salt',
    phase: 's',
    variantTag: 'solid',
    molarMass: 331.21,
    solidHex: '#F8FAFC',
    defaultGrams: 0.66,
    hazardLevel: 'danger',
    solubilityNote: { vi: 'Tan nhanh trong nước tạo ion Pb²⁺.', en: 'Dissolves readily in water releasing Pb²⁺.' },
    note: { vi: 'Muối chì rắn độc tính cao; xử lý chất thải kim loại nặng đúng quy chuẩn.', en: 'Toxic heavy-metal solid; dispose of as hazardous waste.' },
  },
  {
    id: 'KI',
    formula: 'KI',
    baseFormula: 'KI',
    name: { vi: 'Kali iodua', en: 'Potassium iodide' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 166.0,
    solutionHex: '#E2F1FA',
    defaultMolarity: 0.2,
    maxMolarity: 2.0,
    defaultVolMl: 20,
    solubilityNote: { vi: 'Dư I⁻ hòa tan PbI₂ tạo phức tan [PbI₄]²⁻.', en: 'Excess I⁻ redissolves PbI₂ into soluble [PbI₄]²⁻.' },
    note: { vi: 'Cung cấp ion I⁻: tạo mưa vàng với Pb²⁺, kết tủa vàng AgI, và mất màu/tạo I₂ với Br₂, KMnO₄.', en: 'Supplies I⁻ for golden rain with Pb²⁺, yellow AgI, and halogen redox.' },
  },
  {
    id: 'NaI',
    formula: 'NaI',
    baseFormula: 'NaI',
    name: { vi: 'Natri iodua', en: 'Sodium iodide' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 149.89,
    solutionHex: '#E2F1FA',
    defaultMolarity: 0.2,
    maxMolarity: 2.0,
    defaultVolMl: 20,
    note: { vi: 'Nguồn ion I⁻ tương tự KI; tạo kết tủa PbI₂↓, AgI↓ và bị Br₂ oxi hóa ra I₂.', en: 'Alternative I⁻ source for PbI₂, AgI, and Br₂ displacement.' },
  },
  {
    id: 'NaBr',
    formula: 'NaBr',
    baseFormula: 'NaBr',
    name: { vi: 'Natri bromua', en: 'Sodium bromide' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 102.89,
    solutionHex: '#E2F1FA',
    defaultMolarity: 0.2,
    maxMolarity: 2.0,
    defaultVolMl: 20,
    note: { vi: 'Cung cấp ion Br⁻; tạo kết tủa vàng kem AgBr↓ khi gặp AgNO₃.', en: 'Supplies Br⁻ ions; precipitates pale-cream AgBr↓ with Ag⁺.' },
  },
  {
    id: 'Br2',
    formula: 'Br₂',
    baseFormula: 'Br2',
    name: { vi: 'Nước brom', en: 'Bromine water' },
    category: 'halogen',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 159.81,
    solutionHex: '#C2410C',
    defaultMolarity: 0.05,
    maxMolarity: 0.2,
    defaultVolMl: 20,
    hazardLevel: 'danger',
    note: { vi: 'Màu da cam/nâu đỏ; oxi hóa I⁻ thành I₂ (nâu tím) và Fe²⁺ thành Fe³⁺.', en: 'Orange-brown oxidizer; oxidizes I⁻ to I₂ and Fe²⁺ to Fe³⁺.' },
  },
  {
    id: 'KIO3',
    formula: 'KIO₃',
    baseFormula: 'KIO3',
    name: { vi: 'Kali iodat', en: 'Potassium iodate' },
    category: 'oxidizer',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 214.0,
    solutionHex: '#E6F2FA',
    defaultMolarity: 0.1,
    maxMolarity: 0.5,
    defaultVolMl: 20,
    note: { vi: 'Chất oxi hóa mạnh trong acid: IO₃⁻ + 5I⁻ + 6H⁺ → 3I₂↓ + 3H₂O.', en: 'Oxidizes I⁻ in acid to release dark brown/violet I₂.' },
  },
  {
    id: 'KMnO4',
    formula: 'KMnO₄',
    baseFormula: 'KMnO4',
    name: { vi: 'Kali pemanganat (thuốc tím)', en: 'Potassium permanganate' },
    category: 'oxidizer',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 158.03,
    solutionHex: '#7E22CE',
    defaultMolarity: 0.04,
    maxMolarity: 0.2,
    defaultVolMl: 20,
    hazardLevel: 'caution',
    note: { vi: 'Rẽ nhánh theo pH: Acid → Mn²⁺ (mất màu); Trung tính → MnO₂↓ (nâu đen); Kiềm → MnO₄²⁻ (xanh lục).', en: 'pH-dependent oxidizer: Acid → colorless Mn²⁺; Neutral → brown MnO₂↓; Base → green MnO₄²⁻.' },
  },
  // Acids (Dilute + Conc variants)
  {
    id: 'HCl',
    formula: 'HCl',
    baseFormula: 'HCl',
    name: { vi: 'Acid clohidric loãng', en: 'Hydrochloric acid (dil.)' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 36.46,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Acid mạnh phân ly hoàn toàn H⁺ + Cl⁻. Phản ứng với CO₃²⁻ theo 2 nấc.', en: 'Strong monoprotic acid. Reacts stepwise with carbonates.' },
  },
  {
    id: 'HCl_conc',
    formula: 'HCl',
    baseFormula: 'HCl',
    name: { vi: 'Acid clohidric đặc', en: 'Hydrochloric acid (conc.)' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'conc',
    molarMass: 36.46,
    solutionHex: '#FEF3C7',
    defaultMolarity: 12.0,
    maxMolarity: 12.0,
    defaultVolMl: 15,
    hazardLevel: 'danger',
    note: { vi: 'HCl 12 M bốc khói nhẹ trong không khí ẩm; ăn mòn mạnh, dùng trong tủ hút.', en: 'Concentrated 12 M HCl fuming in moist air; corrosive.' },
  },
  {
    id: 'H2SO4',
    formula: 'H₂SO₄',
    baseFormula: 'H2SO4',
    name: { vi: 'Acid sunfuric loãng', en: 'Sulfuric acid (dil.)' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 98.08,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Acid mạnh 2 nấc; tạo kết tủa BaSO₄ bền không tan trong HCl.', en: 'Strong diprotic acid; forms acid-insoluble BaSO₄.' },
  },
  {
    id: 'H2SO4_conc',
    formula: 'H₂SO₄',
    baseFormula: 'H2SO4',
    name: { vi: 'Acid sunfuric đặc', en: 'Sulfuric acid (conc.)' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'conc',
    molarMass: 98.08,
    solutionHex: '#FDE68A',
    defaultMolarity: 18.0,
    maxMolarity: 18.0,
    defaultVolMl: 15,
    hazardLevel: 'danger',
    note: { vi: 'Đặc nguội làm thụ động hóa Fe; đặc nóng oxi hóa Cu, Fe sinh khí SO₂↑; pha loãng tỏa nhiệt cực mạnh.', en: 'Passivates cold Fe; hot conc. oxidizes Cu/Fe releasing SO₂↑.' },
  },
  {
    id: 'HNO3',
    formula: 'HNO₃',
    baseFormula: 'HNO3',
    name: { vi: 'Acid nitric (loãng / đặc)', en: 'Nitric acid (dil. / conc.)' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'conc',
    molarMass: 63.01,
    solutionHex: '#FEF9C3',
    defaultMolarity: 12.0,
    maxMolarity: 16.0,
    defaultVolMl: 25,
    hazardLevel: 'danger',
    note: {
      vi: 'Loãng (<6 M) sinh NO↑; đặc (≥6 M) sinh NO₂↑ nâu đỏ (nhưng thụ động hóa Fe nguội!).',
      en: 'Dilute (<6 M) gives NO↑; conc. (≥6 M) gives NO₂↑ (passivates cold Fe!).',
    },
  },
  {
    id: 'CH3COOH',
    formula: 'CH₃COOH',
    baseFormula: 'CH3COOH',
    name: { vi: 'Acid axetic (giấm)', en: 'Acetic acid' },
    category: 'acid',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 60.05,
    solutionHex: '#E6F4FA',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    note: { vi: 'Acid yếu (pKa = 4.76), phản ứng sủi CO₂ với muối cacbonat.', en: 'Weak acid (pKa = 4.76); evolves CO₂ with carbonates.' },
  },
  // Bases & Ligands
  {
    id: 'NaOH',
    formula: 'NaOH',
    baseFormula: 'NaOH',
    name: { vi: 'Natri hidroxit loãng', en: 'Sodium hydroxide (aq)' },
    category: 'base',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 40.0,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Base mạnh; tạo kết tủa hidroxit kim loại (Cu(OH)₂, Fe(OH)₂, Fe(OH)₃) và hòa tan Al(OH)₃.', en: 'Strong base; precipitates hydroxides and dissolves Al(OH)₃.' },
  },
  {
    id: 'NaOH_s',
    formula: 'NaOH',
    baseFormula: 'NaOH',
    name: { vi: 'Natri hidroxit (rắn)', en: 'Sodium hydroxide (pellets)' },
    category: 'base',
    phase: 's',
    variantTag: 'solid',
    molarMass: 40.0,
    solidHex: '#F8FAFC',
    defaultGrams: 0.4,
    hazardLevel: 'danger',
    note: { vi: 'Hút ẩm và tỏa nhiệt mạnh khi tan trong nước (ΔH ≈ −44.5 kJ/mol).', en: 'Exothermic dissolution in water (ΔH ≈ −44.5 kJ/mol).' },
  },
  {
    id: 'NH3',
    formula: 'NH₃',
    baseFormula: 'NH3',
    name: { vi: 'Dung dịch amoniac', en: 'Aqueous ammonia' },
    category: 'ligand',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 17.03,
    solutionHex: '#E0F2FE',
    defaultMolarity: 2.0,
    maxMolarity: 6.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: {
      vi: 'Phản ứng 2 nấc với Cu²⁺ (Cu(OH)₂↓ rồi mới tan thành [Cu(NH₃)₄]²⁺); hòa tan AgCl tạo [Ag(NH₃)₂]⁺.',
      en: 'Stepwise with Cu²⁺ (Cu(OH)₂↓ → [Cu(NH₃)₄]²⁺); dissolves AgCl into [Ag(NH₃)₂]⁺.',
    },
  },
  {
    id: 'KSCN',
    formula: 'KSCN',
    baseFormula: 'KSCN',
    name: { vi: 'Kali thioxianat', en: 'Potassium thiocyanate' },
    category: 'ligand',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 97.18,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.2,
    maxMolarity: 2.0,
    defaultVolMl: 20,
    note: { vi: 'Nhận biết ion Fe³⁺ nhạy qua phức chất [Fe(SCN)]²⁺ màu đỏ máu.', en: 'Sensitive Fe³⁺ test yielding blood-red [Fe(SCN)]²⁺.' },
  },
  {
    id: 'CaOH2',
    formula: 'Ca(OH)₂',
    baseFormula: 'CaOH2',
    name: { vi: 'Nước vôi trong', en: 'Calcium hydroxide' },
    category: 'base',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 74.09,
    solutionHex: '#E0F2FE',
    defaultMolarity: 0.1,
    maxMolarity: 0.5,
    defaultVolMl: 40,
    note: { vi: 'Tạo kết tủa trắng CaCO₃ với muối cacbonat.', en: 'Precipitates white CaCO₃ with carbonate salts.' },
  },
  // Oxides
  {
    id: 'FeO',
    formula: 'FeO',
    baseFormula: 'FeO',
    name: { vi: 'Sắt(II) oxit (rắn)', en: 'Iron(II) oxide (solid)' },
    category: 'oxide',
    phase: 's',
    variantTag: 'solid',
    molarMass: 71.84,
    solidHex: '#334155',
    defaultGrams: 1.5,
    note: { vi: 'Chứa Fe²⁺; tan trong HNO₃ đồng thời bị oxi hóa lên Fe³⁺ và sinh NO/NO₂.', en: 'Contains Fe²⁺; oxidized by HNO₃ to Fe³⁺ + NO/NO₂.' },
  },
  {
    id: 'Fe2O3',
    formula: 'Fe₂O₃',
    baseFormula: 'Fe2O3',
    name: { vi: 'Sắt(III) oxit (rắn)', en: 'Iron(III) oxide (solid)' },
    category: 'oxide',
    phase: 's',
    variantTag: 'solid',
    molarMass: 159.69,
    solidHex: '#9A3412',
    defaultGrams: 2.0,
    note: { vi: 'Chứa Fe³⁺ cực đại; tan trong acid tạo dung dịch vàng nâu, KHÔNG sinh khí.', en: 'Already +3 iron; dissolves cleanly without redox gas.' },
  },
  // Salts
  {
    id: 'FeSO4',
    formula: 'FeSO₄',
    baseFormula: 'FeSO4',
    name: { vi: 'Sắt(II) sunfat', en: 'Iron(II) sulfate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 151.91,
    solutionHex: '#BBF7D0',
    defaultMolarity: 0.5,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Chất khử Fe²⁺ lục nhạt; gặp OH⁻ tạo Fe(OH)₂↓ (bị O₂ oxi hóa dần thành nâu Fe(OH)₃).', en: 'Pale green Fe²⁺; precipitates Fe(OH)₂↓ and reduces HNO₃/KMnO₄.' },
  },
  {
    id: 'Fe2SO43',
    formula: 'Fe₂(SO₄)₃',
    baseFormula: 'Fe2SO43',
    name: { vi: 'Sắt(III) sunfat', en: 'Iron(III) sulfate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 399.88,
    solutionHex: '#D97706',
    defaultMolarity: 0.3,
    maxMolarity: 1.5,
    defaultVolMl: 30,
    note: { vi: 'Sắt đã ở +3 nên không bị HNO₃ oxi hóa thêm; tạo phức đỏ máu với KSCN.', en: 'Iron is already +3; turns blood-red with KSCN.' },
  },
  {
    id: 'NaCl',
    formula: 'NaCl',
    baseFormula: 'NaCl',
    name: { vi: 'Natri clorua loãng', en: 'Sodium chloride (aq)' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 58.44,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.5,
    maxMolarity: 3.0,
    defaultVolMl: 25,
    note: { vi: 'Cung cấp ion Cl⁻ tạo kết tủa trắng AgCl với AgNO₃.', en: 'Supplies Cl⁻ ions to precipitate white AgCl.' },
  },
  {
    id: 'NaCl_s',
    formula: 'NaCl',
    baseFormula: 'NaCl',
    name: { vi: 'Natri clorua (rắn)', en: 'Sodium chloride (solid)' },
    category: 'salt',
    phase: 's',
    variantTag: 'solid',
    molarMass: 58.44,
    solidHex: '#F8FAFC',
    defaultGrams: 0.585,
    note: { vi: 'Muối ăn tinh thể rắn; tan thu nhiệt nhẹ (+3.9 kJ/mol).', en: 'Crystalline salt; slightly endothermic dissolution.' },
  },
  {
    id: 'AgNO3',
    formula: 'AgNO₃',
    baseFormula: 'AgNO3',
    name: { vi: 'Bạc nitrat', en: 'Silver nitrate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 169.87,
    solutionHex: '#E2E8F0',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    hazardLevel: 'caution',
    note: { vi: 'Phân biệt halogenua: Cl⁻ (AgCl trắng tan NH₃), Br⁻ (AgBr vàng kem), I⁻ (AgI vàng đậm).', en: 'Distinguishes Cl⁻ (AgCl), Br⁻ (AgBr), and I⁻ (AgI).' },
  },
  {
    id: 'CuSO4',
    formula: 'CuSO₄',
    baseFormula: 'CuSO4',
    name: { vi: 'Đồng(II) sunfat', en: 'Copper(II) sulfate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 159.61,
    solutionHex: '#2596D8',
    defaultMolarity: 0.4,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Dung dịch xanh lam Cu²⁺; tạo phức [Cu(NH₃)₄]²⁺ qua bước kết tủa Cu(OH)₂.', en: 'Blue Cu²⁺; stepwise complexation with NH₃.' },
  },
  {
    id: 'FeCl3',
    formula: 'FeCl₃',
    baseFormula: 'FeCl3',
    name: { vi: 'Sắt(III) clorua', en: 'Iron(III) chloride' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 162.2,
    solutionHex: '#C98A2C',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Vàng nâu; tạo Fe(OH)₃↓ nâu đỏ với kiềm và [Fe(SCN)]²⁺ đỏ máu với KSCN.', en: 'Amber Fe³⁺; precipitates Fe(OH)₃↓ with base.' },
  },
  {
    id: 'AlCl3',
    formula: 'AlCl₃',
    baseFormula: 'AlCl3',
    name: { vi: 'Nhôm clorua', en: 'Aluminum chloride' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 133.34,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Tạo kết tủa keo trắng Al(OH)₃, sau đó tan khi NaOH dư.', en: 'Amphoteric Al(OH)₃ dissolves in excess NaOH.' },
  },
  {
    id: 'BaCl2',
    formula: 'BaCl₂',
    baseFormula: 'BaCl2',
    name: { vi: 'Bari clorua', en: 'Barium chloride' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 208.23,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.3,
    maxMolarity: 1.5,
    defaultVolMl: 25,
    note: { vi: 'Thuốc thử ion SO₄²⁻ tạo kết tủa trắng BaSO₄ không tan trong HCl.', en: 'Precipitates acid-insoluble BaSO₄ with SO₄²⁻.' },
  },
  {
    id: 'Na2CO3',
    formula: 'Na₂CO₃',
    baseFormula: 'Na2CO3',
    name: { vi: 'Natri cacbonat', en: 'Sodium carbonate' },
    category: 'salt',
    phase: 'aq',
    variantTag: 'dilute',
    molarMass: 105.99,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.5,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Phản ứng 2 nấc với H⁺: tạo HCO₃⁻ trước, dư acid mới sủi CO₂↑.', en: 'Stepwise protonation: CO₃²⁻ → HCO₃⁻ → CO₂↑.' },
  },
  {
    id: 'NaHCO3',
    formula: 'NaHCO₃',
    baseFormula: 'NaHCO3',
    name: { vi: 'Baking soda (rắn)', en: 'Baking soda (solid)' },
    category: 'salt',
    phase: 's',
    variantTag: 'solid',
    molarMass: 84.01,
    solidHex: '#F8FAFC',
    defaultGrams: 2.5,
    note: { vi: 'Thu nhiệt nhẹ và sủi bọt khí CO₂ khi gặp giấm hoặc acid.', en: 'Endothermic fizzing releasing CO₂.' },
  },
  {
    id: 'NH4NO3',
    formula: 'NH₄NO₃',
    baseFormula: 'NH4NO3',
    name: { vi: 'Amoni nitrat (rắn)', en: 'Ammonium nitrate (solid)' },
    category: 'salt',
    phase: 's',
    variantTag: 'solid',
    molarMass: 80.04,
    solidHex: '#E2E8F0',
    defaultGrams: 12,
    note: { vi: 'Hòa tan thu nhiệt rất mạnh (ΔH ≈ +25.7 kJ/mol) làm lạnh bình.', en: 'Strongly endothermic dissolution.' },
  },
  {
    id: 'CaCO3',
    formula: 'CaCO₃',
    baseFormula: 'CaCO3',
    name: { vi: 'Đá vôi (rắn)', en: 'Calcium carbonate (solid)' },
    category: 'salt',
    phase: 's',
    variantTag: 'solid',
    molarMass: 100.09,
    solidHex: '#F1F5F9',
    defaultGrams: 2.0,
    note: { vi: 'Không tan trong nước, tan và sủi bọt khí CO₂ trong acid.', en: 'Dissolves in acid releasing CO₂.' },
  },
  // Metals
  {
    id: 'Zn',
    formula: 'Zn',
    baseFormula: 'Zn',
    name: { vi: 'Kẽm viên (rắn)', en: 'Zinc granules (solid)' },
    category: 'metal',
    phase: 's',
    variantTag: 'solid',
    molarMass: 65.38,
    solidHex: '#94A3B8',
    defaultGrams: 1.5,
    note: { vi: 'Kim loại hoạt động trung bình; sủi H₂ tỏa nhiệt với HCl/H₂SO₄ loãng.', en: 'Evolves H₂ exothermically in dilute acids.' },
  },
  {
    id: 'Mg',
    formula: 'Mg',
    baseFormula: 'Mg',
    name: { vi: 'Magie (rắn)', en: 'Magnesium (solid)' },
    category: 'metal',
    phase: 's',
    variantTag: 'solid',
    molarMass: 24.305,
    solidHex: '#CBD5E1',
    defaultGrams: 0.6,
    note: { vi: 'Phản ứng mãnh liệt với acid, giải phóng H₂ và nhiều nhiệt.', en: 'Reacts vigorously with acid releasing H₂.' },
  },
  {
    id: 'Fe',
    formula: 'Fe',
    baseFormula: 'Fe',
    name: { vi: 'Sắt kim loại (rắn)', en: 'Iron metal (solid)' },
    category: 'metal',
    phase: 's',
    variantTag: 'solid',
    molarMass: 55.845,
    solidHex: '#64748B',
    defaultGrams: 1.2,
    note: { vi: 'Bị THỤ ĐỘNG HÓA trong HNO₃ & H₂SO₄ đặc nguội! Đun nóng phá màng mới phản ứng.', en: 'PASSIVATES in cold conc. HNO₃/H₂SO₄! Heat breaks the oxide barrier.' },
  },
  {
    id: 'Cu',
    formula: 'Cu',
    baseFormula: 'Cu',
    name: { vi: 'Đồng kim loại (rắn)', en: 'Copper metal (solid)' },
    category: 'metal',
    phase: 's',
    variantTag: 'solid',
    molarMass: 63.546,
    solidHex: '#D97746',
    defaultGrams: 1.6,
    note: { vi: 'Không tan trong HCl; tan trong HNO₃ đặc (NO₂↑) và H₂SO₄ đặc nóng (SO₂↑).', en: 'Inert in HCl; reacts with conc. HNO₃ and hot conc. H₂SO₄.' },
  },
];

export const LAB_INDICATORS: Array<{
  id: LabIndicatorId;
  name: BilingualText;
  range: [number, number];
  acidHex: string;
  midHex: string;
  baseHex: string;
}> = [
  { id: 'none', name: { vi: 'Không dùng chỉ thị', en: 'No indicator' }, range: [0, 14], acidHex: '#DCEEF8', midHex: '#DCEEF8', baseHex: '#DCEEF8' },
  { id: 'phenolphthalein', name: { vi: 'Phenolphthalein (8.2–10.0)', en: 'Phenolphthalein (8.2–10.0)' }, range: [8.2, 10.0], acidHex: '#DCEEF8', midHex: '#F3B6D4', baseHex: '#E11D84' },
  { id: 'bromothymol_blue', name: { vi: 'Xanh Bromothymol (6.0–7.6)', en: 'Bromothymol Blue (6.0–7.6)' }, range: [6.0, 7.6], acidHex: '#EAB308', midHex: '#22C55E', baseHex: '#2563EB' },
  { id: 'methyl_orange', name: { vi: 'Da cam Methyl (3.1–4.4)', en: 'Methyl Orange (3.1–4.4)' }, range: [3.1, 4.4], acidHex: '#EF4444', midHex: '#F97316', baseHex: '#FACC15' },
  { id: 'universal', name: { vi: 'Vạn năng (pH 1–14)', en: 'Universal (pH 1–14)' }, range: [1, 14], acidHex: '#DC2626', midHex: '#22C55E', baseHex: '#4F46E5' },
];

export const LAB_PRESETS: LabPreset[] = [
  // Flagship Golden Rain matching video!
  {
    id: 'golden_rain_pbi2',
    tier: 'basic',
    title: { vi: 'Mưa vàng Pb(NO₃)₂ + KI (Ksp theo T)', en: 'Golden Rain Pb(NO₃)₂ + KI' },
    summary: {
      vi: 'Bùng mây vàng PbI₂↓ tại điểm rót. Đun 85–95 °C để tan hết, để nguội để thấy tinh thể mưa vàng rơi lấp lánh!',
      en: 'Luminous golden PbI₂ cloud. Heat to 85–95 °C to dissolve, then cool to crystallize glittering golden rain!',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'PbNO32', volumeMl: 25, molarity: 0.1 }],
    suggestedAddition: { reagentId: 'KI', volumeMl: 25, molarity: 0.2 },
    batchPresetItems: [
      { reagentId: 'PbNO32', volumeMl: 25, molarity: 0.1 },
      { reagentId: 'KI', volumeMl: 25, molarity: 0.2 },
    ],
  },
  {
    id: 'fe_hno3_passivation',
    tier: 'advanced',
    title: { vi: 'Fe + HNO₃ đặc (Thụ động hóa nguội / Phá màng nóng)', en: 'Fe + Conc. HNO₃ Passivation' },
    summary: {
      vi: 'Ở 25 °C sắt bị THỤ ĐỘNG HÓA không sủi khí; bật đun nóng ≥ 45 °C để phá màng oxit và xem đúng tỉ lệ 1:6:3.',
      en: 'Iron passivates at 25 °C with zero gas; heat ≥ 45 °C to break the passive layer (1:6:3).',
    },
    vessel: 'erlenmeyer',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    useGasCollection: true,
    baseAdditions: [
      { reagentId: 'H2O', volumeMl: 10 },
      { reagentId: 'Fe', grams: 1.0 },
    ],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 25, molarity: 12.0 },
  },
  {
    id: 'kmno4_acid_feso4',
    tier: 'advanced',
    title: { vi: 'KMnO₄ + FeSO₄ + H₂SO₄ (Chuẩn độ mất màu tím)', en: 'KMnO₄ + Acidic FeSO₄ Redox' },
    summary: {
      vi: 'Trong môi trường acid (pH < 5), MnO₄⁻ tím nhận 5e⁻ chuyển thành Mn²⁺ không màu và Fe³⁺ vàng nhạt.',
      en: 'In acid, purple MnO₄⁻ reduces by 5e⁻ to colorless Mn²⁺ while oxidizing Fe²⁺ → Fe³⁺.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [
      { reagentId: 'FeSO4', volumeMl: 30, molarity: 0.2 },
      { reagentId: 'H2SO4', volumeMl: 15, molarity: 1.0 },
    ],
    suggestedAddition: { reagentId: 'KMnO4', volumeMl: 20, molarity: 0.04 },
  },
  {
    id: 'kmno4_neutral_ki',
    tier: 'intermediate',
    title: { vi: 'KMnO₄ + KI trung tính (Kết tủa nâu MnO₂)', en: 'Neutral KMnO₄ + KI (MnO₂↓)' },
    summary: {
      vi: 'Khác môi trường acid: ở pH ≈ 7, thuốc tím bị khử 3e⁻ tạo kết tủa nâu đen MnO₂↓.',
      en: 'At neutral pH, permanganate reduces by 3e⁻ forming dark brown MnO₂↓.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'KI', volumeMl: 30, molarity: 0.2 }],
    suggestedAddition: { reagentId: 'KMnO4', volumeMl: 20, molarity: 0.06 },
  },
  {
    id: 'cuso4_nh3_stepwise',
    tier: 'advanced',
    title: { vi: 'CuSO₄ + NH₃ (2 nấc: kết tủa rồi tan phức)', en: 'Stepwise Cu²⁺ + NH₃ Complex' },
    summary: {
      vi: 'Đổ lượt 1 (10 mL NH₃) thấy kết tủa Cu(OH)₂↓; đổ thêm dư để tan thành phức [Cu(NH₃)₄]²⁺ xanh tím đậm.',
      en: 'Small NH₃ precipitates Cu(OH)₂↓ first; excess NH₃ forms deep royal blue [Cu(NH₃)₄]²⁺.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'CuSO4', volumeMl: 30, molarity: 0.35 }],
    suggestedAddition: { reagentId: 'NH3', volumeMl: 10, molarity: 1.5 },
  },
  {
    id: 'agcl_nh3_dissolve',
    tier: 'intermediate',
    title: { vi: 'AgCl tan trong NH₃ (tạo [Ag(NH₃)₂]⁺)', en: 'AgCl Dissolution in NH₃' },
    summary: {
      vi: 'AgNO₃ + NaCl → AgCl↓ trắng; thêm NH₃ dư kết tủa tan trong suốt nhờ phức diammin bạc(I).',
      en: 'White AgCl↓ dissolves in excess NH₃ to form soluble [Ag(NH₃)₂]⁺.',
    },
    vessel: 'test_tube',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [
      { reagentId: 'AgNO3', volumeMl: 25, molarity: 0.25 },
      { reagentId: 'NaCl', volumeMl: 15, molarity: 0.5 },
    ],
    suggestedAddition: { reagentId: 'NH3', volumeMl: 20, molarity: 2.0 },
  },
  {
    id: 'cu_hno3_conc',
    tier: 'advanced',
    title: { vi: 'Cu + HNO₃ đặc (NO₂ ⇌ N₂O₄ theo T)', en: 'Cu + Conc. HNO₃ (NO₂/N₂O₄)' },
    summary: {
      vi: 'Khói nâu đỏ NO₂ đậm lên khi nóng và nhạt màu dần khi nguội theo cân bằng dimer.',
      en: 'Brown NO₂ fumes darken when hot and lighten when cool (2NO₂ ⇌ N₂O₄).',
    },
    vessel: 'erlenmeyer',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    useGasCollection: true,
    baseAdditions: [
      { reagentId: 'H2O', volumeMl: 10 },
      { reagentId: 'Cu', grams: 1.6 },
    ],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 25, molarity: 12.0 },
  },
  {
    id: 'feso4_naoh_air',
    tier: 'intermediate',
    title: { vi: 'FeSO₄ + NaOH (Fe(OH)₂ hóa nâu trong khí trời)', en: 'Fe(OH)₂ Air Oxidation' },
    summary: {
      vi: 'Tạo kết tủa trắng xanh Fe(OH)₂↓ sau đó bị O₂ không khí oxi hóa dần sang xanh rêu rồi nâu đỏ Fe(OH)₃.',
      en: 'Pale green Fe(OH)₂↓ gradually oxidizes in air to reddish-brown Fe(OH)₃.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'FeSO4', volumeMl: 30, molarity: 0.4 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 25, molarity: 1.0 },
  },
  {
    id: 'na2co3_hcl_stepwise',
    tier: 'intermediate',
    title: { vi: 'Na₂CO₃ + HCl (2 nấc: HCO₃⁻ rồi mới sủi CO₂)', en: 'Stepwise CO₃²⁻ + HCl' },
    summary: {
      vi: 'Nhỏ lần 1 (~12 mL) tạo HCO₃⁻ CHƯA sủi khí; nhỏ thêm mới bùng bọt CO₂↑.',
      en: 'First dose forms HCO₃⁻ without fizzing; further acid triggers CO₂↑.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'phenolphthalein',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'Na2CO3', volumeMl: 30, molarity: 0.5 }],
    suggestedAddition: { reagentId: 'HCl', volumeMl: 12, molarity: 1.0 },
  },
  {
    id: 'feso4_h2so4_hno3',
    tier: 'advanced',
    title: { vi: 'FeSO₄ + H₂SO₄ + HNO₃ (Oxi hóa sắt II → III)', en: 'FeSO₄ + H₂SO₄ + HNO₃ Redox' },
    summary: {
      vi: '6FeSO₄ + 2HNO₃ + 3H₂SO₄ → 3Fe₂(SO₄)₃ + 2NO↑ + 4H₂O (NO hóa nâu NO₂ ngoài miệng bình).',
      en: 'Oxidizes pale green Fe²⁺ to amber Fe³⁺ while releasing NO turning brown NO₂ in air.',
    },
    vessel: 'round_flask',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    useGasCollection: true,
    baseAdditions: [
      { reagentId: 'FeSO4', volumeMl: 30, molarity: 0.6 },
      { reagentId: 'H2SO4', volumeMl: 15, molarity: 1.5 },
    ],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 20, molarity: 10.0 },
  },
  {
    id: 'amphoteric_aloh3',
    tier: 'intermediate',
    title: { vi: 'Kết tủa lưỡng tính Al(OH)₃ tan kiềm dư', en: 'Amphoteric Al(OH)₃ Dissolution' },
    summary: {
      vi: 'Nhỏ lần 1 (~25 mL NaOH) tạo keo trắng Al(OH)₃↓; dư kiềm kết tủa tan tạo [Al(OH)₄]⁻.',
      en: 'Precipitates gelatinous Al(OH)₃↓; excess NaOH redissolves it.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'AlCl3', volumeMl: 30, molarity: 0.3 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 27, molarity: 1.0 },
  },
  {
    id: 'neutralization_hcl_naoh',
    tier: 'basic',
    title: { vi: 'Trung hòa HCl + NaOH', en: 'HCl + NaOH Neutralization' },
    summary: {
      vi: 'Tỏa nhiệt (ΔH = −57.3 kJ/mol), đổi màu Xanh Bromothymol vàng → xanh lục → xanh lam.',
      en: 'Exothermic (−57.3 kJ/mol) indicator shift across pH 7.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'bromothymol_blue',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'HCl', volumeMl: 30, molarity: 1.0 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 30, molarity: 1.0 },
  },
  {
    id: 'precip_cuoh2_heat',
    tier: 'basic',
    title: { vi: 'Cu(OH)₂ xanh (đun ≥ 82 °C hóa đen CuO)', en: 'Cu(OH)₂ → Black CuO (Heat)' },
    summary: {
      vi: 'Tạo kết tủa xanh ngọc Cu(OH)₂↓; bật đèn cồn đun nóng sẽ phân hủy dần sang CuO↓ đen.',
      en: 'Blue Cu(OH)₂↓ decomposes into black CuO↓ when heated above 82 °C.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    useSpiritBurner: true,
    baseAdditions: [{ reagentId: 'CuSO4', volumeMl: 35, molarity: 0.35 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 25, molarity: 1.0 },
  },
  {
    id: 'gas_h2_zinc',
    tier: 'basic',
    title: { vi: 'Sủi khí H₂ (Zn + HCl)', en: 'H₂ Evolution (Zn + HCl)' },
    summary: {
      vi: 'Kẽm tan dần trong acid, bọt H₂ nổi dày đặc và tỏa nhiệt mạnh (ΔH = −153.9 kJ/mol).',
      en: 'Zinc dissolves vigorously in acid evolving H₂ gas exothermically.',
    },
    vessel: 'test_tube',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'HCl', volumeMl: 35, molarity: 1.5 }],
    suggestedAddition: { reagentId: 'Zn', grams: 1.6 },
  },
  {
    id: 'endothermic_nh4no3',
    tier: 'basic',
    title: { vi: 'Hòa tan thu nhiệt lạnh (NH₄NO₃)', en: 'Endothermic Cooling (NH₄NO₃)' },
    summary: {
      vi: 'Tinh thể amoni nitrat tan hút nhiệt mạnh làm nhiệt kế tụt rõ rệt.',
      en: 'Dissolving ammonium nitrate absorbs heat and chills the vessel.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'H2O', volumeMl: 60 }],
    suggestedAddition: { reagentId: 'NH4NO3', grams: 16 },
  },
];

export function getReagentById(id: string): ReagentDef {
  return REAGENT_LIBRARY.find((r) => r.id === id) ?? REAGENT_LIBRARY[0];
}

export function createEmptyVessel(indicator: LabIndicatorId = 'none', initialTempC = 25): VesselState {
  return {
    volumeMl: 0,
    temperatureC: initialTempC,
    moles: {},
    solids: {},
    gasMoles: {},
    indicator,
    maxNitricMolarity: 0,
    maxSulfuricMolarity: 0,
    oxidationSteps: [],
    passivatedMetals: [],
    pbI2TotalMol: 0,
    cumulativeEnthalpyKj: 0,
    feedHistory: [],
    airExposureSec: 0,
  };
}

function addMol(map: Record<string, number>, key: string, delta: number) {
  if (Math.abs(delta) < 1e-9) return;
  const next = (map[key] ?? 0) + delta;
  if (next <= 1e-7) delete map[key];
  else map[key] = next;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [c(r), c(g), c(b)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function lerpHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return toHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

const UNIVERSAL_STOPS: Array<[number, string]> = [
  [1, '#DC2626'],
  [3, '#EA580C'],
  [5, '#F59E0B'],
  [6.3, '#A3E635'],
  [7, '#16A34A'],
  [8.5, '#0D9488'],
  [10.5, '#2563EB'],
  [13.5, '#6D28D9'],
];

function computeIndicatorHex(pH: number, indicator: LabIndicatorId): string | null {
  if (indicator === 'none') return null;
  if (indicator === 'universal') {
    const c = Math.max(1, Math.min(14, pH));
    for (let i = 0; i < UNIVERSAL_STOPS.length - 1; i++) {
      const [p0, h0] = UNIVERSAL_STOPS[i];
      const [p1, h1] = UNIVERSAL_STOPS[i + 1];
      if (c <= p1) return lerpHex(h0, h1, (c - p0) / Math.max(1e-6, p1 - p0));
    }
    return UNIVERSAL_STOPS[UNIVERSAL_STOPS.length - 1][1];
  }
  const def = LAB_INDICATORS.find((i) => i.id === indicator);
  if (!def) return null;
  const pKIn = 0.5 * (def.range[0] + def.range[1]);
  const ratio = Math.pow(10, Math.max(-8, Math.min(8, pH - pKIn)));
  const f = ratio / (1 + ratio);
  return f < 0.5 ? lerpHex(def.acidHex, def.midHex, f * 2) : lerpHex(def.midHex, def.baseHex, (f - 0.5) * 2);
}

/**
 * Rebalances the PbI2 solid vs dissolved equilibrium according to temperature T.
 */
function applyPbI2SolubilityEquilibrium(next: VesselState): {
  dissolvedG: number;
  solidG: number;
  solubilityGPer100Ml: number;
  supersaturationRatio: number;
  isRecrystallizing: boolean;
} {
  const prevSolidMol = next.solids.PbI2 ?? 0;
  const totalMol = Math.max(0, next.pbI2TotalMol);
  if (totalMol <= 1e-8) {
    delete next.solids.PbI2;
    return {
      dissolvedG: 0,
      solidG: 0,
      solubilityGPer100Ml: getPbI2SolubilityGPer100Ml(next.temperatureC),
      supersaturationRatio: 0,
      isRecrystallizing: false,
    };
  }
  const sGPer100 = getPbI2SolubilityGPer100Ml(next.temperatureC);
  const maxDissolvedG = sGPer100 * (Math.max(1, next.volumeMl) / 100);
  const totalG = totalMol * SOLID_SPECS.PbI2.molarMass;
  const targetSolidG = Math.max(0, totalG - maxDissolvedG);
  const targetSolidMol = targetSolidG / SOLID_SPECS.PbI2.molarMass;
  if (targetSolidMol <= 1e-7) delete next.solids.PbI2;
  else next.solids.PbI2 = targetSolidMol;

  const ratio = maxDissolvedG > 1e-6 ? totalG / maxDissolvedG : 1;
  const isRecrystallizing = targetSolidMol > prevSolidMol + 1e-6;
  return {
    dissolvedG: Math.min(totalG, maxDissolvedG),
    solidG: targetSolidG,
    solubilityGPer100Ml: sGPer100,
    supersaturationRatio: ratio,
    isRecrystallizing,
  };
}

export function evaluateSafetyAlerts(state: VesselState): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const no2Mol = state.gasMoles.NO2 ?? 0;
  const noMol = state.gasMoles.NO ?? 0;
  const so2Mol = state.gasMoles.SO2 ?? 0;
  const h2Mol = state.gasMoles.H2 ?? 0;
  const pbMol = (state.moles.Pb2 ?? 0) + state.pbI2TotalMol;
  const br2Mol = state.moles.Br2 ?? 0;
  const maxHNO3 = state.maxNitricMolarity ?? 0;
  const maxH2SO4 = state.maxSulfuricMolarity ?? 0;

  if (no2Mol > 1e-4 || noMol > 1e-4 || so2Mol > 1e-4) {
    alerts.push({
      code: 'TOXIC_FUMES',
      severity: 'danger',
      title: {
        vi: so2Mol > 1e-4 ? 'Khí độc SO₂ kích ứng mạnh' : 'Khí độc NO₂ nâu đỏ',
        en: so2Mol > 1e-4 ? 'Toxic SO₂ Gas' : 'Toxic Brown NO₂ Gas',
      },
      guidance: {
        vi: 'Thực hiện trong tủ hút kín (fume cupboard), dẫn khí qua bẫy kiềm loãng. Tránh hít phải.',
        en: 'Conduct inside a fume cupboard with alkaline gas trap. Avoid inhalation.',
      },
      source: 'RSC Education',
    });
  }

  if (pbMol > 1e-5) {
    alerts.push({
      code: 'HEAVY_METAL_PB',
      severity: 'caution',
      title: { vi: 'Muối chì Pb²⁺ độc tích lũy', en: 'Toxic Heavy Metal (Pb²⁺)' },
      guidance: {
        vi: 'Đeo găng tay bảo hộ, làm quy mô nhỏ và thu gom chất thải chì riêng theo quy định.',
        en: 'Wear gloves, keep microscale quantities, and dispose of lead waste separately.',
      },
      source: 'RSC Education',
    });
  }

  if (br2Mol > 1e-5) {
    alerts.push({
      code: 'TOXIC_BR2',
      severity: 'danger',
      title: { vi: 'Hơi Brom ăn mòn & độc hại', en: 'Corrosive Toxic Bromine' },
      guidance: {
        vi: 'Làm việc trong tủ hút để tránh hơi Br₂ gây kích ứng mắt và đường hô hấp.',
        en: 'Handle inside a fume cupboard to avoid Br₂ vapor irritation.',
      },
      source: 'RSC Education',
    });
  }

  if ((maxHNO3 >= 6.0 && (state.moles.NO3 ?? 0) > 1e-4) || maxH2SO4 >= 10.0) {
    alerts.push({
      code: 'CONC_OX_ACID',
      severity: 'danger',
      title: { vi: 'Acid đặc ăn mòn & oxi hóa mạnh', en: 'Conc. Corrosive Oxidizing Acid' },
      guidance: {
        vi: 'Luôn rót acid đặc TỪ TỪ VÀO NƯỚC (tuyệt đối không đổ ngược lại). Đeo kính và găng kháng hóa chất.',
        en: 'Always add conc. acid slowly to water. Wear splash goggles and chemical gloves.',
      },
      source: 'RSC Education',
    });
  }

  if (h2Mol > 1e-4) {
    alerts.push({
      code: 'FLAMMABLE_H2',
      severity: 'caution',
      title: { vi: 'Khí H₂ dễ cháy nổ', en: 'Flammable H₂ Gas' },
      guidance: {
        vi: 'Tránh xa ngọn lửa đèn cồn khi lượng H₂ thoát ra lớn.',
        en: 'Keep open flames away when evolving large volumes of H₂.',
      },
      source: 'Chem LibreTexts',
    });
  }

  return alerts;
}

export function computeVesselMetrics(state: VesselState): VesselMetrics {
  const volL = Math.max(0.005, state.volumeMl / 1000);
  const hStrong = state.moles.H ?? 0;
  const ohStrong = state.moles.OH ?? 0;
  const ch3cooh = state.moles.CH3COOH ?? 0;
  const ch3coo = state.moles.CH3COO ?? 0;
  const co3 = state.moles.CO3 ?? 0;
  const hco3 = state.moles.HCO3 ?? 0;
  const nh3 = state.moles.NH3 ?? 0;
  const fe3 = state.moles.Fe3 ?? 0;
  const fe2 = state.moles.Fe2 ?? 0;
  const cu2 = state.moles.Cu2 ?? 0;
  const cuComplex = state.moles.CuNH34 ?? 0;
  const feScn = state.moles.FeSCN ?? 0;
  const al3 = state.moles.Al3 ?? 0;
  const pb2 = state.moles.Pb2 ?? 0;
  const mnO4 = state.moles.MnO4 ?? 0;
  const mnO42 = state.moles.MnO42 ?? 0;
  const br2 = state.moles.Br2 ?? 0;
  const i2Aq = state.moles.I2aq ?? 0;

  let pH = 7.0;
  if (hStrong > 1e-6) {
    pH = -Math.log10(Math.max(1e-7, hStrong / volL));
  } else if (ohStrong > 1e-6) {
    pH = 14 + Math.log10(Math.max(1e-7, ohStrong / volL));
  } else if (nh3 > 1e-5) {
    const pOH = 0.5 * (4.75 - Math.log10(Math.max(1e-6, nh3 / volL)));
    pH = 14 - Math.max(0.5, pOH);
  } else if (ch3cooh > 1e-6 && ch3coo > 1e-6) {
    pH = 4.76 + Math.log10(ch3coo / ch3cooh);
  } else if (ch3cooh > 1e-6) {
    pH = Math.max(1, 0.5 * (4.76 - Math.log10(Math.max(1e-6, ch3cooh / volL))));
  } else if (co3 > 1e-6) {
    pH = hco3 > 1e-6 ? 10.33 + Math.log10(co3 / hco3) : 11.1 + 0.35 * Math.log10(Math.max(1e-3, co3 / volL));
  } else if (hco3 > 1e-6) {
    pH = 8.3;
  } else if (ch3coo > 1e-6) {
    pH = 8.7 + 0.25 * Math.log10(Math.max(1e-3, ch3coo / volL));
  } else if (fe3 > 1e-5) {
    pH = 2.5;
  } else if (al3 > 1e-5 || pb2 > 1e-5) {
    pH = 4.2;
  }
  pH = Math.max(0.2, Math.min(13.8, pH));

  let precipitateTotalG = 0;
  let precipitateHex = '#F1F5F9';
  let maxPrecipG = 0;
  let dominantPrecipitate: string | null = null;
  let dominantPrecipitateIsGold = false;
  let unreactedMetalG = 0;
  let unreactedMetalHex = '#94A3B8';
  let platedMetalG = 0;
  let platedMetalHex = '#C86D3B';

  for (const [k, mol] of Object.entries(state.solids)) {
    const spec = SOLID_SPECS[k];
    if (!spec || mol <= 1e-6) continue;
    const g = mol * spec.molarMass;
    if (spec.isPlated) {
      platedMetalG += g;
      platedMetalHex = spec.hex;
    } else if (spec.isMetal) {
      unreactedMetalG += g;
      unreactedMetalHex = spec.hex;
    } else {
      precipitateTotalG += g;
      if (g > maxPrecipG) {
        maxPrecipG = g;
        precipitateHex = spec.hex;
        dominantPrecipitate = spec.formula;
        dominantPrecipitateIsGold = Boolean(spec.isGold);
      }
    }
  }

  // PbI2 solubility readouts
  const pbI2Sol = getPbI2SolubilityGPer100Ml(state.temperatureC);
  const pbI2TotalG = Math.max(0, state.pbI2TotalMol) * SOLID_SPECS.PbI2.molarMass;
  const maxDissolvedPbI2G = pbI2Sol * (Math.max(1, state.volumeMl) / 100);
  const dissolvedPbI2G = Math.min(pbI2TotalG, maxDissolvedPbI2G);
  const precipitatedPbI2G = (state.solids.PbI2 ?? 0) * SOLID_SPECS.PbI2.molarMass;
  const supersaturationRatio = pbI2TotalG > 1e-5 && maxDissolvedPbI2G > 1e-6 ? pbI2TotalG / maxDissolvedPbI2G : 0;
  const isGoldenRainActive = precipitatedPbI2G > 0.008 && state.temperatureC <= 65;

  // Authentic solution color priority
  let baseHex = '#CBE8F8';
  let colorLabel: BilingualText = { vi: 'Trong suốt / Không màu', en: 'Clear / Colorless' };

  if (mnO4 > 1e-5) {
    const intensity = Math.min(1, mnO4 / volL / 0.015);
    baseHex = lerpHex('#E879F9', '#6B21A8', 0.35 + intensity * 0.65);
    colorLabel = { vi: 'Tím đậm (ion MnO₄⁻)', en: 'Deep purple (MnO₄⁻)' };
  } else if (mnO42 > 1e-5) {
    const intensity = Math.min(1, mnO42 / volL / 0.015);
    baseHex = lerpHex('#4ADE80', '#15803D', 0.35 + intensity * 0.65);
    colorLabel = { vi: 'Xanh lục (ion MnO₄²⁻)', en: 'Emerald green (MnO₄²⁻)' };
  } else if (feScn > 1e-5) {
    const intensity = Math.min(1, feScn / volL / 0.08);
    baseHex = lerpHex('#DC2626', '#7F1D1D', 0.35 + intensity * 0.65);
    colorLabel = { vi: 'Đỏ máu (phức [Fe(SCN)]²⁺)', en: 'Blood red ([Fe(SCN)]²⁺ complex)' };
  } else if (cuComplex > 1e-5) {
    const intensity = Math.min(1, cuComplex / volL / 0.12);
    baseHex = lerpHex('#2563EB', '#1E1B8B', 0.4 + intensity * 0.6);
    colorLabel = { vi: 'Xanh tím đậm ([Cu(NH₃)₄]²⁺)', en: 'Royal blue ([Cu(NH₃)₄]²⁺)' };
  } else if (i2Aq > 1e-5) {
    baseHex = lerpHex('#F59E0B', '#78350F', Math.min(1, i2Aq / volL / 0.03));
    colorLabel = { vi: 'Vàng nâu iot (I₂ / I₃⁻)', en: 'Amber-brown iodine (I₂)' };
  } else if (br2 > 1e-5) {
    baseHex = lerpHex('#FB923C', '#9A3412', Math.min(1, br2 / volL / 0.04));
    colorLabel = { vi: 'Vàng cam nước Brom (Br₂)', en: 'Orange bromine water (Br₂)' };
  } else if (cu2 > 1e-4) {
    const intensity = Math.min(1, cu2 / volL / 0.25);
    baseHex = lerpHex('#CBE8F8', '#0EA5E9', 0.4 + intensity * 0.6);
    colorLabel = { vi: 'Xanh lam (ion Cu²⁺)', en: 'Sky blue (Cu²⁺)' };
  } else if (fe3 > 1e-4) {
    const intensity = Math.min(1, fe3 / volL / 0.18);
    baseHex = lerpHex('#FCD34D', '#B45309', 0.38 + intensity * 0.62);
    colorLabel = { vi: 'Vàng nâu / hổ phách (Fe³⁺)', en: 'Amber / yellow-brown (Fe³⁺)' };
  } else if (fe2 > 1e-4) {
    const intensity = Math.min(1, fe2 / volL / 0.22);
    baseHex = lerpHex('#DCFCE7', '#34D399', 0.35 + intensity * 0.55);
    colorLabel = { vi: 'Xanh lục nhạt (ion Fe²⁺)', en: 'Pale green (Fe²⁺)' };
  } else if (dissolvedPbI2G > 0.02 && precipitatedPbI2G < 0.01) {
    baseHex = '#FEF9C3';
    colorLabel = { vi: 'Trong suốt ánh vàng nhạt (PbI₂ nóng tan)', en: 'Clear faint gold (dissolved hot PbI₂)' };
  }

  const indHex = computeIndicatorHex(pH, state.indicator);
  const overrideByInd = indHex && feScn <= 1e-5 && cuComplex <= 1e-5 && mnO4 <= 1e-5 && mnO42 <= 1e-5;
  let solutionHex = overrideByInd ? indHex : baseHex;
  if (overrideByInd) {
    colorLabel =
      pH < 5.5
        ? { vi: 'Màu chỉ thị vùng Acid', en: 'Indicator · Acidic hue' }
        : pH > 8.2
          ? { vi: 'Màu chỉ thị vùng Base', en: 'Indicator · Alkaline hue' }
          : { vi: 'Màu chỉ thị vùng Trung tính', en: 'Indicator · Neutral hue' };
  }

  const turbidity = Math.min(0.82, precipitateTotalG / 1.3);
  if (dominantPrecipitate && precipitateTotalG > 0.02 && !overrideByInd && feScn <= 1e-5 && cuComplex <= 1e-5 && mnO4 <= 1e-5) {
    solutionHex = lerpHex(solutionHex, precipitateHex, Math.min(0.45, turbidity * 0.48));
    colorLabel = {
      vi: dominantPrecipitateIsGold
        ? `Mưa vàng · Kết tủa ${dominantPrecipitate} (tan khi nóng)`
        : `Đục · Kết tủa ${dominantPrecipitate}`,
      en: dominantPrecipitateIsGold
        ? `Golden Rain · ${dominantPrecipitate} (heat-soluble)`
        : `Cloudy · ${dominantPrecipitate} precipitate`,
    };
  }

  // Henry's law degassing factor & 2NO2 ⇌ N2O4 dimer ratio
  const henryGasFactor = Math.max(0.65, Math.min(2.4, 1 + (state.temperatureC - 25) / 45));
  const no2DimerRatio = Math.max(0.22, Math.min(1.0, (state.temperatureC + 5) / 75));

  const gasTotalMol = Object.values(state.gasMoles).reduce((s, v) => s + v, 0);
  const gasTotalMl = gasTotalMol * GAS_MOLAR_VOL_ML_25C * (1 + (state.temperatureC - 25) / 298.15);
  const no2Mol = state.gasMoles.NO2 ?? 0;
  const noMol = state.gasMoles.NO ?? 0;
  const no2Intensity = Math.min(1, ((no2Mol + noMol * 0.55) / 0.025) * no2DimerRatio);

  let activeGasFormula: string | null = null;
  let activeGasHex = '#F8FAFC';
  let maxGas = 0;
  for (const [k, mol] of Object.entries(state.gasMoles)) {
    if (mol > maxGas) {
      maxGas = mol;
      if (k === 'CO2') {
        activeGasFormula = 'CO₂';
        activeGasHex = '#F8FAFC';
      } else if (k === 'H2') {
        activeGasFormula = 'H₂';
        activeGasHex = '#E0F2FE';
      } else if (k === 'SO2') {
        activeGasFormula = 'SO₂';
        activeGasHex = '#CBD5E1';
      } else if (k === 'NO2') {
        activeGasFormula = 'NO₂';
        activeGasHex = lerpHex('#D6B293', '#7C2D12', no2DimerRatio);
      } else if (k === 'NO') {
        activeGasFormula = 'NO → NO₂';
        activeGasHex = lerpHex('#D6B293', '#B45309', no2DimerRatio);
      }
    }
  }

  let thermalState: VesselMetrics['thermalState'] = 'ambient';
  if (state.temperatureC >= 95) thermalState = 'boiling';
  else if (state.temperatureC >= 28.5) thermalState = 'exothermic';
  else if (state.temperatureC <= 21.5) thermalState = 'endothermic';

  return {
    pH,
    pOH: 14 - pH,
    solutionHex,
    colorLabel,
    turbidity,
    precipitateTotalG,
    precipitateHex,
    dominantPrecipitate,
    dominantPrecipitateIsGold,
    unreactedMetalG,
    unreactedMetalHex,
    platedMetalG,
    platedMetalHex,
    gasTotalMl,
    activeGasFormula,
    activeGasHex,
    no2Intensity,
    no2DimerRatio,
    henryGasFactor,
    thermalState,
    safetyAlerts: evaluateSafetyAlerts(state),
    oxidationSteps: state.oxidationSteps,
    passivatedMetals: state.passivatedMetals,
    dissolvedPbI2G,
    precipitatedPbI2G,
    pbI2SolubilityGPer100Ml: pbI2Sol,
    supersaturationRatio,
    isGoldenRainActive,
  };
}

function dissolveOneReagent(
  next: VesselState,
  reagentId: string,
  opts: { volumeMl?: number; molarity?: number; grams?: number },
  events: ReactionEvent[],
  trackEnthalpy: (dH: number) => void
) {
  const def = getReagentById(reagentId);
  if (def.phase === 's') {
    const g = Math.max(0.05, opts.grams ?? def.defaultGrams ?? 1.0);
    const n = g / def.molarMass;
    next.feedHistory.push({
      id: `${Date.now()}-${next.feedHistory.length}`,
      reagentId: def.id,
      formula: def.formula,
      phase: 's',
      moles: n,
      grams: g,
      timestamp: Date.now(),
    });

    if (def.id === 'NaOH_s') {
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'OH', n);
      if (next.volumeMl > 0) {
        const dH = -44.51 * n;
        events.push({
          id: 'dissolve_naoh',
          equation: 'NaOH(s) →(H₂O) Na⁺(aq) + OH⁻(aq)',
          kind: 'thermal',
          description: { vi: 'NaOH rắn tan tỏa nhiệt mạnh.', en: 'Solid NaOH dissolves strongly exothermically.' },
          enthalpyKj: dH,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
        });
        trackEnthalpy(dH);
      }
    } else if (def.id === 'NaCl_s') {
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'Cl', n);
      if (next.volumeMl > 0) trackEnthalpy(3.88 * n);
    } else if (def.id === 'PbNO32_s') {
      addMol(next.moles, 'Pb2', n);
      addMol(next.moles, 'NO3', 2 * n);
      if (next.volumeMl > 0) trackEnthalpy(37.6 * n);
    } else if (def.id === 'NaHCO3') {
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'HCO3', n);
      if (next.volumeMl > 0) trackEnthalpy(16.7 * n);
    } else if (def.id === 'NH4NO3') {
      addMol(next.moles, 'NH4', n);
      addMol(next.moles, 'NO3', n);
      if (next.volumeMl >= 5) {
        const dH = 25.69 * n;
        events.push({
          id: 'dissolve_nh4no3',
          equation: 'NH₄NO₃(s) →(H₂O) NH₄⁺(aq) + NO₃⁻(aq)',
          kind: 'thermal',
          description: {
            vi: 'Hòa tan thu nhiệt mạnh, làm nhiệt độ dung dịch giảm nhanh.',
            en: 'Strongly endothermic dissolution rapidly cools the solution.',
          },
          enthalpyKj: dH,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          sourceRef: 'Chem LibreTexts',
        });
        trackEnthalpy(dH);
      }
    } else {
      addMol(next.solids, def.id, n);
    }
    return;
  }

  const vol = Math.max(0, opts.volumeMl ?? def.defaultVolMl ?? 25);
  const M = Math.max(0.01, opts.molarity ?? def.defaultMolarity ?? 0.5);
  const prevVol = next.volumeMl;
  next.volumeMl += vol;
  const n = def.id === 'H2O' ? vol / def.molarMass : (vol / 1000) * M;
  next.feedHistory.push({
    id: `${Date.now()}-${next.feedHistory.length}`,
    reagentId: def.id,
    formula: def.formula,
    phase: def.phase,
    moles: n,
    volumeMl: vol,
    molarity: def.id === 'H2O' ? undefined : M,
    timestamp: Date.now(),
  });

  switch (def.id) {
    case 'H2O':
      if ((next.maxSulfuricMolarity ?? 0) >= 10 && prevVol > 0) {
        const dH = -18.0 * Math.min(0.4, vol / 100);
        trackEnthalpy(dH);
        events.push({
          id: 'dilute_h2so4_warning',
          equation: 'H₂SO₄(đặc) + H₂O → H₃O⁺ + HSO₄⁻ (tỏa nhiệt rất mạnh)',
          kind: 'thermal',
          description: {
            vi: 'Cảnh báo: pha loãng H₂SO₄ đặc tỏa nhiệt rất lớn! Trong thực tế luôn đổ từ từ acid vào nước.',
            en: 'Hazard: diluting conc. H₂SO₄ is strongly exothermic! Always add acid to water.',
          },
          enthalpyKj: dH,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          sourceRef: 'RSC Education',
        });
      }
      break;
    case 'HCl':
    case 'HCl_conc':
      addMol(next.moles, 'H', n);
      addMol(next.moles, 'Cl', n);
      break;
    case 'H2SO4':
    case 'H2SO4_conc':
      addMol(next.moles, 'H', 2 * n);
      addMol(next.moles, 'SO4', n);
      next.maxSulfuricMolarity = Math.max(next.maxSulfuricMolarity ?? 0, M);
      if (M >= 10 && prevVol > 0) {
        const dH = -74.0 * n;
        trackEnthalpy(dH);
      }
      break;
    case 'HNO3':
      addMol(next.moles, 'H', n);
      addMol(next.moles, 'NO3', n);
      next.maxNitricMolarity = Math.max(next.maxNitricMolarity ?? 0, M);
      break;
    case 'CH3COOH':
      addMol(next.moles, 'CH3COOH', n);
      break;
    case 'NaOH':
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'OH', n);
      break;
    case 'NH3':
      addMol(next.moles, 'NH3', n);
      break;
    case 'KSCN':
      addMol(next.moles, 'K', n);
      addMol(next.moles, 'SCN', n);
      break;
    case 'CaOH2':
      addMol(next.moles, 'Ca2', n);
      addMol(next.moles, 'OH', 2 * n);
      break;
    case 'FeSO4':
      addMol(next.moles, 'Fe2', n);
      addMol(next.moles, 'SO4', n);
      break;
    case 'Fe2SO43':
      addMol(next.moles, 'Fe3', 2 * n);
      addMol(next.moles, 'SO4', 3 * n);
      break;
    case 'NaCl':
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'Cl', n);
      break;
    case 'AgNO3':
      addMol(next.moles, 'Ag', n);
      addMol(next.moles, 'NO3', n);
      break;
    case 'CuSO4':
      addMol(next.moles, 'Cu2', n);
      addMol(next.moles, 'SO4', n);
      break;
    case 'FeCl3':
      addMol(next.moles, 'Fe3', n);
      addMol(next.moles, 'Cl', 3 * n);
      break;
    case 'AlCl3':
      addMol(next.moles, 'Al3', n);
      addMol(next.moles, 'Cl', 3 * n);
      break;
    case 'BaCl2':
      addMol(next.moles, 'Ba2', n);
      addMol(next.moles, 'Cl', 2 * n);
      break;
    case 'Na2CO3':
      addMol(next.moles, 'Na', 2 * n);
      addMol(next.moles, 'CO3', n);
      break;
    case 'PbNO32':
      addMol(next.moles, 'Pb2', n);
      addMol(next.moles, 'NO3', 2 * n);
      break;
    case 'KI':
      addMol(next.moles, 'K', n);
      addMol(next.moles, 'I', n);
      break;
    case 'NaI':
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'I', n);
      break;
    case 'NaBr':
      addMol(next.moles, 'Na', n);
      addMol(next.moles, 'Br', n);
      break;
    case 'Br2':
      addMol(next.moles, 'Br2', n);
      break;
    case 'KIO3':
      addMol(next.moles, 'K', n);
      addMol(next.moles, 'IO3', n);
      break;
    case 'KMnO4':
      addMol(next.moles, 'K', n);
      addMol(next.moles, 'MnO4', n);
      break;
    default:
      break;
  }
}

function solveReactions(
  next: VesselState,
  incomingLabel: string,
  initialEnthalpyKj = 0
): AdditionStepResult {
  const events: ReactionEvent[] = [];
  let totalEnthalpyKj = initialEnthalpyKj;
  let gasPulseIntensity = 0;
  let gasFormula: string | null = null;
  let gasHex = '#F8FAFC';
  let nucleationHex: string | null = null;
  let isGoldenRain = false;
  const oxSteps: OxidationStep[] = [];

  const pushEvent = (ev: ReactionEvent) => {
    events.push(ev);
    totalEnthalpyKj += ev.enthalpyKj;
    if (ev.nucleationHex && !nucleationHex) nucleationHex = ev.nucleationHex;
    if (ev.isGoldenRain) isGoldenRain = true;
    if (ev.gasProducedMl > 0) {
      gasPulseIntensity = Math.min(1, gasPulseIntensity + ev.gasProducedMl / 220);
      gasFormula = ev.gasFormula ?? gasFormula;
      gasHex = ev.gasHex ?? gasHex;
    }
    if (ev.oxidationSteps) {
      for (const st of ev.oxidationSteps) {
        if (!oxSteps.some((x) => x.element === st.element && x.from === st.from && x.to === st.to)) {
          oxSteps.push(st);
        }
      }
    }
  };

  const isConcHNO3 = (next.maxNitricMolarity ?? 0) >= 6.0;
  const isConcH2SO4 = (next.maxSulfuricMolarity ?? 0) >= 10.0;
  const volL = Math.max(0.005, next.volumeMl / 1000);

  // 0. Golden Rain: Pb2+ + 2I- -> PbI2 (subject to Ksp(T) & excess I- complexation!)
  if ((next.moles.Pb2 ?? 0) > 1e-7 && (next.moles.I ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Pb2, next.moles.I / 2);
    if (rx > 1e-7) {
      addMol(next.moles, 'Pb2', -rx);
      addMol(next.moles, 'I', -2 * rx);
      next.pbI2TotalMol += rx;
      const eq = applyPbI2SolubilityEquilibrium(next);
      const isHotClear = eq.solidG < 0.005;
      pushEvent({
        id: 'precip_pbi2',
        equation: 'Pb(NO₃)₂ + 2KI → PbI₂↓ + 2KNO₃',
        kind: isHotClear ? 'dissolution' : 'precipitation',
        description: isHotClear
          ? {
              vi: 'Ở nhiệt độ cao hiện tại, PbI₂ hòa tan hoàn toàn (độ tan tăng mạnh theo T). Hãy hạ nhiệt độ để xem mưa vàng kết tinh!',
              en: 'At this high temperature PbI₂ stays dissolved. Cool down to trigger golden rain crystallization!',
            }
          : {
              vi: 'Tạo đám mây vi tinh thể vàng óng PbI₂↓. Đun lên 85–95 °C để tan trong suốt, để nguội để kết tinh lại!',
              en: 'Forms luminous golden PbI₂↓ crystals. Heat to 85–95 °C to dissolve, then cool for golden rain!',
            },
        enthalpyKj: -17.5 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: eq.solidG,
        precipitateFormula: 'PbI₂',
        nucleationHex: '#FACC15',
        isGoldenRain: true,
        sourceRef: 'RSC Education',
      });
    }
  }

  // Excess concentrated I- redissolves PbI2 precipitate into [PbI4]2-
  const freeIConc = (next.moles.I ?? 0) / volL;
  if (next.pbI2TotalMol > 1e-7 && freeIConc > 0.14) {
    const excessI = Math.max(0, (next.moles.I ?? 0) - 0.14 * volL);
    const rx = Math.min(next.pbI2TotalMol, excessI / 2);
    if (rx > 1e-6) {
      next.pbI2TotalMol = Math.max(0, next.pbI2TotalMol - rx);
      addMol(next.moles, 'I', -2 * rx);
      addMol(next.moles, 'PbI4', rx);
      applyPbI2SolubilityEquilibrium(next);
      pushEvent({
        id: 'pbi2_excess_ki',
        equation: 'PbI₂(s) + 2I⁻(dư) ⇌ [PbI₄]²⁻(aq)',
        kind: 'complexation',
        description: {
          vi: 'KI dư hòa tan ngược kết tủa vàng PbI₂ tạo phức chất tan tetraiodoplumbat(II) [PbI₄]²⁻.',
          en: 'Excess I⁻ redissolves golden PbI₂ into soluble [PbI₄]²⁻ complex.',
        },
        enthalpyKj: -8.2 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.PbI2.molarMass,
        precipitateFormula: 'PbI₂',
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // 0b. KMnO4 pH-dependent redox (Acidic -> Mn2+, Neutral -> MnO2↓, Alkaline -> MnO4^2-)
  if ((next.moles.MnO4 ?? 0) > 1e-7 && (next.moles.Fe2 ?? 0) > 1e-7) {
    if ((next.moles.H ?? 0) > 1e-6) {
      const rx = Math.min(next.moles.MnO4, next.moles.Fe2 / 5, next.moles.H / 8);
      if (rx > 1e-7) {
        addMol(next.moles, 'MnO4', -rx);
        addMol(next.moles, 'Fe2', -5 * rx);
        addMol(next.moles, 'H', -8 * rx);
        addMol(next.moles, 'Mn2', rx);
        addMol(next.moles, 'Fe3', 5 * rx);
        pushEvent({
          id: 'kmno4_fe2_acid',
          equation: '5Fe²⁺ + MnO₄⁻ + 8H⁺ → 5Fe³⁺ + Mn²⁺ + 4H₂O',
          kind: 'redox',
          description: {
            vi: 'Môi trường acid: thuốc tím MnO₄⁻ bị khử 5e⁻ mất màu tím → Mn²⁺ (không màu) và Fe³⁺ vàng nhạt.',
            en: 'Acidic medium: purple MnO₄⁻ reduces by 5e⁻ to colorless Mn²⁺ while forming amber Fe³⁺.',
          },
          enthalpyKj: -285 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Mn', from: '+7', to: '+2', role: 'reduced', electrons: 5 },
            { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else if ((next.moles.OH ?? 0) > 1e-5) {
      const rx = Math.min(next.moles.MnO4, next.moles.Fe2);
      if (rx > 1e-7) {
        addMol(next.moles, 'MnO4', -rx);
        addMol(next.moles, 'Fe2', -rx);
        addMol(next.moles, 'MnO42', rx);
        addMol(next.moles, 'Fe3', rx);
        pushEvent({
          id: 'kmno4_fe2_base',
          equation: 'MnO₄⁻ + Fe²⁺ → MnO₄²⁻ + Fe³⁺ (kiềm mạnh)',
          kind: 'redox',
          description: {
            vi: 'Môi trường kiềm: thuốc tím bị khử 1e⁻ sang ion manganat MnO₄²⁻ xanh lục, đồng thời Fe²⁺ bị oxi hóa lên Fe³⁺ (kết tủa Fe(OH)₃↓).',
            en: 'Alkaline medium: purple MnO₄⁻ reduces by 1e⁻ to green manganate MnO₄²⁻ while Fe²⁺ oxidizes to Fe³⁺.',
          },
          enthalpyKj: -65 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Mn', from: '+7', to: '+6', role: 'reduced', electrons: 1 },
            { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else {
      const rx = Math.min(next.moles.MnO4, next.moles.Fe2 / 3);
      if (rx > 1e-7) {
        addMol(next.moles, 'MnO4', -rx);
        addMol(next.moles, 'Fe2', -3 * rx);
        addMol(next.solids, 'MnO2', rx);
        addMol(next.moles, 'Fe3', 3 * rx);
        addMol(next.moles, 'OH', 4 * rx);
        pushEvent({
          id: 'kmno4_fe2_neutral',
          equation: 'MnO₄⁻ + 3Fe²⁺ + 2H₂O → MnO₂↓ + 3Fe³⁺ + 4OH⁻',
          kind: 'redox',
          description: {
            vi: 'Môi trường trung tính: MnO₄⁻ bị khử 3e⁻ tạo kết tủa nâu đen MnO₂↓.',
            en: 'Neutral medium: permanganate reduces by 3e⁻ forming brown MnO₂↓.',
          },
          enthalpyKj: -175 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: rx * SOLID_SPECS.MnO2.molarMass,
          precipitateFormula: 'MnO₂',
          nucleationHex: '#451A03',
          oxidationSteps: [
            { element: 'Mn', from: '+7', to: '+4', role: 'reduced', electrons: 3 },
            { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    }
  }

  if ((next.moles.MnO4 ?? 0) > 1e-7 && (next.moles.I ?? 0) > 1e-7) {
    if ((next.moles.H ?? 0) > 1e-6) {
      const rx = Math.min(next.moles.MnO4 / 2, next.moles.I / 10, next.moles.H / 16);
      if (rx > 1e-7) {
        addMol(next.moles, 'MnO4', -2 * rx);
        addMol(next.moles, 'I', -10 * rx);
        addMol(next.moles, 'H', -16 * rx);
        addMol(next.moles, 'Mn2', 2 * rx);
        addMol(next.moles, 'I2aq', 5 * rx);
        pushEvent({
          id: 'kmno4_i_acid',
          equation: '2MnO₄⁻ + 10I⁻ + 16H⁺ → 2Mn²⁺ + 5I₂ + 8H₂O',
          kind: 'redox',
          description: {
            vi: 'Môi trường acid: KMnO₄ oxi hóa I⁻ thành iot I₂ màu nâu vàng đậm.',
            en: 'In acid, KMnO₄ oxidizes iodide to amber-brown I₂.',
          },
          enthalpyKj: -320 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Mn', from: '+7', to: '+2', role: 'reduced', electrons: 5 },
            { element: 'I', from: '-1', to: '0', role: 'oxidized', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else {
      const rx = Math.min(next.moles.MnO4 / 2, next.moles.I / 6);
      if (rx > 1e-7) {
        addMol(next.moles, 'MnO4', -2 * rx);
        addMol(next.moles, 'I', -6 * rx);
        addMol(next.solids, 'MnO2', 2 * rx);
        addMol(next.moles, 'I2aq', 3 * rx);
        addMol(next.moles, 'OH', 8 * rx);
        pushEvent({
          id: 'kmno4_i_neutral',
          equation: '2MnO₄⁻ + 6I⁻ + 4H₂O → 2MnO₂↓ + 3I₂ + 8OH⁻',
          kind: 'redox',
          description: {
            vi: 'Ở pH ≈ 7, thuốc tím khử 3e⁻ tạo kết tủa nâu đen MnO₂↓ và I₂.',
            en: 'At neutral pH, MnO₄⁻ forms dark brown MnO₂↓ and I₂.',
          },
          enthalpyKj: -190 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: 2 * rx * SOLID_SPECS.MnO2.molarMass,
          precipitateFormula: 'MnO₂',
          nucleationHex: '#451A03',
          oxidationSteps: [
            { element: 'Mn', from: '+7', to: '+4', role: 'reduced', electrons: 3 },
            { element: 'I', from: '-1', to: '0', role: 'oxidized', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    }
  }

  // 0c. Halogen displacement: Br2 + 2I- -> 2Br- + I2 & IO3- + 5I- + 6H+ -> 3I2 + 3H2O
  if ((next.moles.Br2 ?? 0) > 1e-7 && (next.moles.I ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Br2, next.moles.I / 2);
    addMol(next.moles, 'Br2', -rx);
    addMol(next.moles, 'I', -2 * rx);
    addMol(next.moles, 'Br', 2 * rx);
    addMol(next.moles, 'I2aq', rx);
    pushEvent({
      id: 'br2_i_disp',
      equation: 'Br₂ + 2I⁻ → 2Br⁻ + I₂',
      kind: 'displacement',
      description: {
        vi: 'Brom mạnh hơn iot nên đẩy I⁻ ra I₂ làm dung dịch sẫm màu nâu vàng.',
        en: 'Bromine displaces iodide to form amber-brown iodine.',
      },
      enthalpyKj: -102 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
      oxidationSteps: [
        { element: 'Br', from: '0', to: '-1', role: 'reduced', electrons: 1 },
        { element: 'I', from: '-1', to: '0', role: 'oxidized', electrons: 1 },
      ],
    });
  }

  if ((next.moles.IO3 ?? 0) > 1e-7 && (next.moles.I ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.IO3, next.moles.I / 5, next.moles.H / 6);
    if (rx > 1e-7) {
      addMol(next.moles, 'IO3', -rx);
      addMol(next.moles, 'I', -5 * rx);
      addMol(next.moles, 'H', -6 * rx);
      addMol(next.moles, 'I2aq', 3 * rx);
      pushEvent({
        id: 'io3_i_acid',
        equation: 'IO₃⁻ + 5I⁻ + 6H⁺ → 3I₂ + 3H₂O',
        kind: 'redox',
        description: {
          vi: 'Phản ứng đồng hóa–dị hóa iot (Dushman): sinh dung dịch nâu vàng I₂ ngay trong acid.',
          en: 'Dushman clock redox releases dark amber iodine in acidic solution.',
        },
        enthalpyKj: -165 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
        oxidationSteps: [
          { element: 'I', from: '+5', to: '0', role: 'reduced', electrons: 5 },
          { element: 'I', from: '-1', to: '0', role: 'oxidized', electrons: 1 },
        ],
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // 1. Iron oxide dissolution
  if ((next.solids.Fe2O3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.Fe2O3, next.moles.H / 6);
    if (rx > 1e-7) {
      addMol(next.solids, 'Fe2O3', -rx);
      addMol(next.moles, 'H', -6 * rx);
      addMol(next.moles, 'Fe3', 2 * rx);
      pushEvent({
        id: 'fe2o3_acid',
        equation: 'Fe₂O₃(s) + 6H⁺ → 2Fe³⁺ + 3H₂O',
        kind: 'dissolution',
        description: {
          vi: 'Oxit sắt(III) tan tạo dung dịch Fe³⁺ vàng nâu. Sắt đã ở +3 nên không sinh khí NO/NO₂.',
          en: 'Fe₂O₃ dissolves into amber Fe³⁺ with no redox gas.',
        },
        enthalpyKj: -48.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.Fe2O3.molarMass,
        precipitateFormula: 'Fe₂O₃',
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  if ((next.solids.FeO ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    if ((next.moles.NO3 ?? 0) > 1e-7 && (next.maxNitricMolarity ?? 0) > 0) {
      if (isConcHNO3) {
        const rx = Math.min(next.solids.FeO, next.moles.H / 4, next.moles.NO3);
        if (rx > 1e-7) {
          addMol(next.solids, 'FeO', -rx);
          addMol(next.moles, 'H', -4 * rx);
          addMol(next.moles, 'NO3', -rx);
          addMol(next.moles, 'Fe3', rx);
          addMol(next.gasMoles, 'NO2', rx);
          pushEvent({
            id: 'feo_hno3_conc',
            equation: 'FeO(s) + 4HNO₃(đặc) → Fe(NO₃)₃ + NO₂↑ + 2H₂O',
            kind: 'redox',
            description: {
              vi: 'FeO bị HNO₃ đặc oxi hóa từ Fe²⁺ → Fe³⁺, giải phóng khói độc NO₂ màu nâu đỏ.',
              en: 'FeO oxidized by conc. HNO₃ to Fe³⁺ + brown NO₂ fumes.',
            },
            enthalpyKj: -135 * rx,
            gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
            gasFormula: 'NO₂',
            gasHex: '#9A3412',
            precipitateDeltaG: -rx * SOLID_SPECS.FeO.molarMass,
            oxidationSteps: [
              { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
              { element: 'N', from: '+5', to: '+4', role: 'reduced', electrons: 1 },
            ],
            sourceRef: 'Chem LibreTexts',
          });
        }
      } else {
        const rx = Math.min(next.solids.FeO / 3, next.moles.H / 10, next.moles.NO3);
        if (rx > 1e-7) {
          addMol(next.solids, 'FeO', -3 * rx);
          addMol(next.moles, 'H', -10 * rx);
          addMol(next.moles, 'NO3', -rx);
          addMol(next.moles, 'Fe3', 3 * rx);
          addMol(next.gasMoles, 'NO', rx);
          pushEvent({
            id: 'feo_hno3_dil',
            equation: '3FeO(s) + 10HNO₃ → 3Fe(NO₃)₃ + NO↑ + 5H₂O',
            kind: 'redox',
            description: {
              vi: 'Khí NO không màu thoát ra và hóa nâu NO₂ khi tiếp xúc oxy không khí.',
              en: 'Colorless NO evolves and oxidizes to brown NO₂ in air.',
            },
            enthalpyKj: -280 * rx,
            gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
            gasFormula: 'NO → NO₂',
            gasHex: '#B45309',
            precipitateDeltaG: -3 * rx * SOLID_SPECS.FeO.molarMass,
            oxidationSteps: [
              { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
              { element: 'N', from: '+5', to: '+2', role: 'reduced', electrons: 3 },
            ],
            sourceRef: 'Chem LibreTexts',
          });
        }
      }
    } else {
      const rx = Math.min(next.solids.FeO, next.moles.H / 2);
      if (rx > 1e-7) {
        addMol(next.solids, 'FeO', -rx);
        addMol(next.moles, 'H', -2 * rx);
        addMol(next.moles, 'Fe2', rx);
        pushEvent({
          id: 'feo_acid',
          equation: 'FeO(s) + 2H⁺ → Fe²⁺ + H₂O',
          kind: 'dissolution',
          description: { vi: 'Oxit sắt(II) tan tạo dung dịch Fe²⁺ xanh lục nhạt.', en: 'FeO dissolves into pale green Fe²⁺.' },
          enthalpyKj: -42 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: -rx * SOLID_SPECS.FeO.molarMass,
          sourceRef: 'Chem LibreTexts',
        });
      }
    }
  }

  // 2. Redox: Fe2+ + HNO3 -> Fe3+ + NO / NO2
  if ((next.moles.Fe2 ?? 0) > 1e-7 && (next.moles.NO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7 && (next.maxNitricMolarity ?? 0) > 0) {
    if (isConcHNO3) {
      const rx = Math.min(next.moles.Fe2, next.moles.NO3, next.moles.H / 2);
      if (rx > 1e-7) {
        addMol(next.moles, 'Fe2', -rx);
        addMol(next.moles, 'NO3', -rx);
        addMol(next.moles, 'H', -2 * rx);
        addMol(next.moles, 'Fe3', rx);
        addMol(next.gasMoles, 'NO2', rx);
        pushEvent({
          id: 'fe2_hno3_conc',
          equation: 'Fe²⁺ + NO₃⁻ + 2H⁺ → Fe³⁺ + NO₂↑ + H₂O',
          kind: 'redox',
          description: { vi: 'Fe²⁺ bị oxi hóa lên Fe³⁺ (vàng nâu) và thoát khói nâu đỏ NO₂.', en: 'Fe²⁺ oxidizes to amber Fe³⁺ releasing brown NO₂.' },
          enthalpyKj: -92 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'NO₂',
          gasHex: '#9A3412',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
            { element: 'N', from: '+5', to: '+4', role: 'reduced', electrons: 1 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else {
      const rx = Math.min(next.moles.Fe2 / 3, next.moles.NO3, next.moles.H / 4);
      if (rx > 1e-7) {
        addMol(next.moles, 'Fe2', -3 * rx);
        addMol(next.moles, 'NO3', -rx);
        addMol(next.moles, 'H', -4 * rx);
        addMol(next.moles, 'Fe3', 3 * rx);
        addMol(next.gasMoles, 'NO', rx);
        pushEvent({
          id: 'fe2_hno3_dil',
          equation: '6FeSO₄ + 2HNO₃ + 3H₂SO₄ → 3Fe₂(SO₄)₃ + 2NO↑ + 4H₂O',
          kind: 'redox',
          description: { vi: 'Fe²⁺ (lục nhạt) oxi hóa lên Fe³⁺ (vàng nâu); khí NO thoát ra gặp oxy hóa nâu NO₂.', en: 'Pale green Fe²⁺ → amber Fe³⁺ with NO turning brown NO₂.' },
          enthalpyKj: -185 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'NO → NO₂',
          gasHex: '#B45309',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Fe', from: '+2', to: '+3', role: 'oxidized', electrons: 1 },
            { element: 'N', from: '+5', to: '+2', role: 'reduced', electrons: 3 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    }
  }

  // 3. Redox: Cu + HNO3 (conc -> NO2, dil -> NO) AND Cu + hot conc. H2SO4 -> SO2
  if ((next.solids.Cu ?? 0) > 1e-7 && (next.moles.NO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7 && (next.maxNitricMolarity ?? 0) > 0) {
    if (isConcHNO3) {
      const rx = Math.min(next.solids.Cu, next.moles.NO3 / 2, next.moles.H / 4);
      if (rx > 1e-7) {
        addMol(next.solids, 'Cu', -rx);
        addMol(next.moles, 'NO3', -2 * rx);
        addMol(next.moles, 'H', -4 * rx);
        addMol(next.moles, 'Cu2', rx);
        addMol(next.gasMoles, 'NO2', 2 * rx);
        pushEvent({
          id: 'cu_hno3_conc',
          equation: 'Cu(s) + 4HNO₃(đặc) → Cu(NO₃)₂ + 2NO₂↑ + 2H₂O',
          kind: 'redox',
          description: { vi: 'Đồng tan nhanh tạo dung dịch xanh lam và khói nâu đỏ NO₂ (nhạt màu khi lạnh, đậm khi nóng).', en: 'Copper dissolves into blue Cu²⁺ with brown NO₂ fumes (2NO₂ ⇌ N₂O₄).' },
          enthalpyKj: -210 * rx,
          gasProducedMl: 2 * rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'NO₂',
          gasHex: '#9A3412',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Cu', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
            { element: 'N', from: '+5', to: '+4', role: 'reduced', electrons: 1 },
          ],
          sourceRef: 'RSC Education',
        });
      }
    } else {
      const rx = Math.min(next.solids.Cu / 3, next.moles.NO3 / 2, next.moles.H / 8);
      if (rx > 1e-7) {
        addMol(next.solids, 'Cu', -3 * rx);
        addMol(next.moles, 'NO3', -2 * rx);
        addMol(next.moles, 'H', -8 * rx);
        addMol(next.moles, 'Cu2', 3 * rx);
        addMol(next.gasMoles, 'NO', 2 * rx);
        pushEvent({
          id: 'cu_hno3_dil',
          equation: '3Cu(s) + 8HNO₃(loãng) → 3Cu(NO₃)₂ + 2NO↑ + 4H₂O',
          kind: 'redox',
          description: { vi: 'Tạo Cu(NO₃)₂ xanh lam và khí NO không màu hóa nâu nhẹ ngoài không khí.', en: 'Blue Cu(NO₃)₂ and NO gas oxidizing gently in air.' },
          enthalpyKj: -410 * rx,
          gasProducedMl: 2 * rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'NO → NO₂',
          gasHex: '#B45309',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Cu', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
            { element: 'N', from: '+5', to: '+2', role: 'reduced', electrons: 3 },
          ],
          sourceRef: 'RSC Education',
        });
      }
    }
  } else if ((next.solids.Cu ?? 0) > 1e-7 && isConcH2SO4 && (next.moles.SO4 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    if (next.temperatureC >= 55) {
      const rx = Math.min(next.solids.Cu, next.moles.SO4 / 2, next.moles.H / 4);
      if (rx > 1e-7) {
        addMol(next.solids, 'Cu', -rx);
        addMol(next.moles, 'SO4', -rx);
        addMol(next.moles, 'H', -4 * rx);
        addMol(next.moles, 'Cu2', rx);
        addMol(next.gasMoles, 'SO2', rx);
        pushEvent({
          id: 'cu_h2so4_hot',
          equation: 'Cu(s) + 2H₂SO₄(đặc, nóng) → CuSO₄ + SO₂↑ + 2H₂O',
          kind: 'redox',
          description: { vi: 'Ở nhiệt độ cao, H₂SO₄ đặc oxi hóa Cu thành Cu²⁺ xanh lam và giải phóng khí SO₂↑.', en: 'Hot conc. H₂SO₄ oxidizes Cu to blue Cu²⁺ releasing SO₂↑.' },
          enthalpyKj: -115 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'SO₂',
          gasHex: '#CBD5E1',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Cu', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
            { element: 'S', from: '+6', to: '+4', role: 'reduced', electrons: 2 },
          ],
          sourceRef: 'RSC Education',
        });
      }
    } else {
      pushEvent({
        id: 'cu_h2so4_cold',
        equation: 'Cu + H₂SO₄(đặc, nguội) → Không phản ứng',
        kind: 'none',
        description: { vi: 'Đồng hầu như không phản ứng với H₂SO₄ đặc nguội. Hãy bật gia nhiệt ≥ 55 °C để quan sát khí SO₂↑!', en: 'Cu is inert in cold conc. H₂SO₄. Heat ≥ 55 °C to evolve SO₂↑.' },
        enthalpyKj: 0,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
      });
    }
  }

  // 4. Metal Displacement
  if ((next.solids.Cu ?? 0) > 1e-7 && (next.moles.Ag ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.Cu, next.moles.Ag / 2);
    if (rx > 1e-7) {
      addMol(next.solids, 'Cu', -rx);
      addMol(next.moles, 'Ag', -2 * rx);
      addMol(next.moles, 'Cu2', rx);
      addMol(next.solids, 'AgPlated', 2 * rx);
      pushEvent({
        id: 'cu_agno3_disp',
        equation: 'Cu(s) + 2AgNO₃(aq) → Cu(NO₃)₂(aq) + 2Ag↓',
        kind: 'displacement',
        description: { vi: 'Tinh thể bạc trắng sáng kết tinh bám, dung dịch chuyển xanh lam do tạo Cu²⁺.', en: 'Silver needle crystals plate out as solution turns blue.' },
        enthalpyKj: -147.6 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: 2 * rx * SOLID_SPECS.AgPlated.molarMass,
        precipitateFormula: 'Ag',
        oxidationSteps: [
          { element: 'Cu', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
          { element: 'Ag', from: '+1', to: '0', role: 'reduced', electrons: 1 },
        ],
        sourceRef: 'RSC Education',
      });
    }
  }

  if ((next.solids.Fe ?? 0) > 1e-7 && (next.moles.Cu2 ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.Fe, next.moles.Cu2);
    if (rx > 1e-7) {
      addMol(next.solids, 'Fe', -rx);
      addMol(next.moles, 'Cu2', -rx);
      addMol(next.moles, 'Fe2', rx);
      addMol(next.solids, 'CuPlated', rx);
      pushEvent({
        id: 'fe_cuso4_disp',
        equation: 'Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu↓',
        kind: 'displacement',
        description: { vi: 'Sắt đẩy đồng tạo lớp đồng đỏ bám và dung dịch chuyển sang lục nhạt Fe²⁺.', en: 'Iron displaces copper shifting blue solution to pale green.' },
        enthalpyKj: -152.5 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: rx * SOLID_SPECS.CuPlated.molarMass,
        precipitateFormula: 'Cu',
        oxidationSteps: [
          { element: 'Fe', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
          { element: 'Cu', from: '+2', to: '0', role: 'reduced', electrons: 2 },
        ],
        sourceRef: 'RSC Education',
      });
    }
  }

  // 5. Acid-base neutralization (strong + weak)
  if ((next.moles.H ?? 0) > 1e-7 && (next.moles.OH ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.H, next.moles.OH);
    addMol(next.moles, 'H', -rx);
    addMol(next.moles, 'OH', -rx);
    pushEvent({
      id: 'neutralize_strong',
      equation: 'H⁺ + OH⁻ → H₂O',
      kind: 'neutralization',
      description: { vi: 'Trung hòa acid mạnh – base mạnh, tỏa nhiệt rõ rệt.', en: 'Strong acid–base neutralization releasing heat.' },
      enthalpyKj: -57.32 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
    });
  }
  if ((next.moles.H ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.H, next.moles.NH3);
    addMol(next.moles, 'H', -rx);
    addMol(next.moles, 'NH3', -rx);
    addMol(next.moles, 'NH4', rx);
    pushEvent({
      id: 'nh3_neutralize',
      equation: 'NH₃ + H⁺ → NH₄⁺',
      kind: 'neutralization',
      description: { vi: 'Amoniac bị trung hòa bởi acid tạo ion amoni NH₄⁺.', en: 'Ammonia is protonated into NH₄⁺.' },
      enthalpyKj: -52.2 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
    });
  }
  if ((next.moles.CH3COOH ?? 0) > 1e-7 && (next.moles.OH ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.CH3COOH, next.moles.OH);
    addMol(next.moles, 'CH3COOH', -rx);
    addMol(next.moles, 'OH', -rx);
    addMol(next.moles, 'CH3COO', rx);
    pushEvent({
      id: 'neutralize_weak',
      equation: 'CH₃COOH + OH⁻ ⇌ CH₃COO⁻ + H₂O',
      kind: 'neutralization',
      description: { vi: 'Acid yếu bị trung hòa tạo dung dịch đệm / muối axetat.', en: 'Weak acid neutralized into acetate buffer.' },
      enthalpyKj: -55.8 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
    });
  }
  if ((next.moles.CH3COO ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.CH3COO, next.moles.H);
    addMol(next.moles, 'CH3COO', -rx);
    addMol(next.moles, 'H', -rx);
    addMol(next.moles, 'CH3COOH', rx);
  }

  // 6. Complexation: [Fe(SCN)]2+, STEPWISE Cu2+ + NH3 -> Cu(OH)2 -> [Cu(NH3)4]2+, AgCl + 2NH3 -> [Ag(NH3)2]+
  if ((next.moles.Fe3 ?? 0) > 1e-7 && (next.moles.SCN ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Fe3, next.moles.SCN);
    addMol(next.moles, 'Fe3', -rx);
    addMol(next.moles, 'SCN', -rx);
    addMol(next.moles, 'FeSCN', rx);
    pushEvent({
      id: 'complex_fescn',
      equation: 'Fe³⁺(aq) + SCN⁻(aq) ⇌ [Fe(SCN)]²⁺(aq)',
      kind: 'complexation',
      description: { vi: 'Hình thành phức sắt(III) thioxianat [Fe(SCN)]²⁺ màu đỏ máu đặc trưng.', en: 'Forms blood-red [Fe(SCN)]²⁺ complex.' },
      enthalpyKj: -6.3 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
      sourceRef: 'Chem LibreTexts',
    });
  }

  // Step 1 of Cu2+ + NH3: precipitate pale blue Cu(OH)2 FIRST!
  if ((next.moles.Cu2 ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Cu2, next.moles.NH3 / 2);
    if (rx > 1e-7) {
      addMol(next.moles, 'Cu2', -rx);
      addMol(next.moles, 'NH3', -2 * rx);
      addMol(next.moles, 'NH4', 2 * rx);
      addMol(next.solids, 'CuOH2', rx);
      pushEvent({
        id: 'cu_nh3_step1',
        equation: 'Cu²⁺ + 2NH₃ + 2H₂O → Cu(OH)₂↓ + 2NH₄⁺',
        kind: 'precipitation',
        description: {
          vi: 'Nấc 1 (NH₃ vừa đủ): tạo kết tủa xanh ngọc Cu(OH)₂↓ trước khi tạo phức khi NH₃ dư.',
          en: 'Step 1: forms pale-blue Cu(OH)₂↓ precipitate before excess NH₃ forms the complex.',
        },
        enthalpyKj: -24.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: rx * SOLID_SPECS.CuOH2.molarMass,
        precipitateFormula: 'Cu(OH)₂',
        nucleationHex: '#22B8E6',
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // Step 2: Excess NH3 redissolves Cu(OH)2 into deep royal blue [Cu(NH3)4]2+.
  // First consume co-generated NH4+ (exact overall Hess-law stoichiometry: Cu2+ + 4NH3 -> [Cu(NH3)4]2+),
  // then handle direct Cu(OH)2 + 4NH3 -> [Cu(NH3)4]2+ + 2OH-.
  if ((next.solids.CuOH2 ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7 && (next.moles.NH4 ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.CuOH2, next.moles.NH3 / 2, next.moles.NH4 / 2);
    if (rx > 1e-7) {
      addMol(next.solids, 'CuOH2', -rx);
      addMol(next.moles, 'NH3', -2 * rx);
      addMol(next.moles, 'NH4', -2 * rx);
      addMol(next.moles, 'CuNH34', rx);
      pushEvent({
        id: 'dissolve_cuoh2_nh3_nh4',
        equation: 'Cu(OH)₂(s) + 2NH₄⁺ + 2NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 2H₂O',
        kind: 'complexation',
        description: {
          vi: 'Nấc 2 (NH₃ dư): kết tủa xanh ngọc tan hoàn toàn tạo phức [Cu(NH₃)₄]²⁺ xanh tím đậm (tổng đúng tỉ lệ Cu²⁺ : 4NH₃).',
          en: 'Step 2 (excess NH₃): dissolves Cu(OH)₂ into royal blue [Cu(NH₃)₄]²⁺ (exact 1:4 total ratio).',
        },
        enthalpyKj: -18.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.CuOH2.molarMass,
        sourceRef: 'Chem LibreTexts',
      });
    }
  }
  if ((next.solids.CuOH2 ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.CuOH2, next.moles.NH3 / 4);
    if (rx > 1e-7) {
      addMol(next.solids, 'CuOH2', -rx);
      addMol(next.moles, 'NH3', -4 * rx);
      addMol(next.moles, 'CuNH34', rx);
      addMol(next.moles, 'OH', 2 * rx);
      pushEvent({
        id: 'dissolve_cuoh2_nh3',
        equation: 'Cu(OH)₂(s) + 4NH₃(dư) ⇌ [Cu(NH₃)₄]²⁺ + 2OH⁻',
        kind: 'complexation',
        description: {
          vi: 'Nấc 2 (NH₃ dư): kết tủa xanh ngọc tan tạo phức [Cu(NH₃)₄]²⁺ xanh tím hoàng gia đậm.',
          en: 'Step 2 (excess NH₃): dissolves Cu(OH)₂ into royal blue [Cu(NH₃)₄]²⁺.',
        },
        enthalpyKj: -18.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.CuOH2.molarMass,
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // Excess NH3 dissolves AgCl into [Ag(NH3)2]+
  if ((next.solids.AgCl ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.AgCl, next.moles.NH3 / 2);
    if (rx > 1e-7) {
      addMol(next.solids, 'AgCl', -rx);
      addMol(next.moles, 'NH3', -2 * rx);
      addMol(next.moles, 'AgNH32', rx);
      addMol(next.moles, 'Cl', rx);
      pushEvent({
        id: 'dissolve_agcl_nh3',
        equation: 'AgCl(s) + 2NH₃ ⇌ [Ag(NH₃)₂]⁺ + Cl⁻',
        kind: 'complexation',
        description: {
          vi: 'Kết tủa trắng AgCl tan hoàn toàn trong NH₃ nhờ tạo phức diammin bạc(I) [Ag(NH₃)₂]⁺.',
          en: 'White AgCl dissolves in NH₃ forming soluble [Ag(NH₃)₂]⁺.',
        },
        enthalpyKj: -21.5 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.AgCl.molarMass,
        precipitateFormula: 'AgCl',
        sourceRef: 'RSC Education',
      });
    }
  }

  // 7. STEPWISE Carbonate protonation: Step 1 CO3^2- + H+ -> HCO3- (no gas!), Step 2 HCO3- + H+ -> CO2↑ + H2O
  if ((next.moles.CO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const step1 = Math.min(next.moles.CO3, next.moles.H);
    if (step1 > 1e-7) {
      addMol(next.moles, 'CO3', -step1);
      addMol(next.moles, 'H', -step1);
      addMol(next.moles, 'HCO3', step1);
      pushEvent({
        id: 'co3_step1',
        equation: 'CO₃²⁻ + H⁺ → HCO₃⁻',
        kind: 'neutralization',
        description: {
          vi: 'Nấc 1: nhỏ ít acid chỉ chuyển CO₃²⁻ → HCO₃⁻ (chưa thấy bọt khí CO₂ thoát ra!).',
          en: 'Step 1: forms HCO₃⁻ intermediate with NO CO₂ gas evolution yet.',
        },
        enthalpyKj: -14.7 * step1,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
        sourceRef: 'Chem LibreTexts',
      });
    }
  }
  if ((next.moles.HCO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.HCO3, next.moles.H);
    addMol(next.moles, 'HCO3', -rx);
    addMol(next.moles, 'H', -rx);
    addMol(next.gasMoles, 'CO2', rx);
    pushEvent({
      id: 'hco3_h',
      equation: 'HCO₃⁻ + H⁺ → CO₂↑ + H₂O',
      kind: 'gas',
      description: { vi: 'Nấc 2 (acid dư): bọt khí CO₂ thoát ra mạnh từ HCO₃⁻.', en: 'Step 2: brisk CO₂ effervescence from bicarbonate.' },
      enthalpyKj: 11.9 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'CO₂',
      gasHex: '#F8FAFC',
      precipitateDeltaG: 0,
    });
  }
  if ((next.moles.HCO3 ?? 0) > 1e-7 && (next.moles.CH3COOH ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.HCO3, next.moles.CH3COOH);
    addMol(next.moles, 'HCO3', -rx);
    addMol(next.moles, 'CH3COOH', -rx);
    addMol(next.moles, 'CH3COO', rx);
    addMol(next.gasMoles, 'CO2', rx);
    pushEvent({
      id: 'vinegar_soda',
      equation: 'CH₃COOH + NaHCO₃ → CH₃COONa + CO₂↑ + H₂O',
      kind: 'gas',
      description: { vi: 'Sủi bọt khí CO₂ nhanh đồng thời thu nhiệt làm mát dung dịch.', en: 'Brisk CO₂ fizzing with endothermic cooling.' },
      enthalpyKj: 14.2 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'CO₂',
      gasHex: '#F8FAFC',
      precipitateDeltaG: 0,
    });
  }
  if ((next.solids.CaCO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.CaCO3, next.moles.H / 2);
    addMol(next.solids, 'CaCO3', -rx);
    addMol(next.moles, 'H', -2 * rx);
    addMol(next.moles, 'Ca2', rx);
    addMol(next.gasMoles, 'CO2', rx);
    pushEvent({
      id: 'caco3_acid',
      equation: 'CaCO₃(s) + 2H⁺ → Ca²⁺ + CO₂↑ + H₂O',
      kind: 'gas',
      description: { vi: 'Đá vôi tan dần và sủi bọt khí CO₂ liên tục.', en: 'Solid CaCO₃ dissolves steadily releasing CO₂.' },
      enthalpyKj: -15.2 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'CO₂',
      gasHex: '#F8FAFC',
      precipitateDeltaG: -rx * SOLID_SPECS.CaCO3.molarMass,
      precipitateFormula: 'CaCO₃',
    });
  }

  // 8. Metals + acid (WITH PASSIVATION & EXACT 1:6:3 Fe + conc. HNO3 stoichiometry!)
  if ((next.solids.Mg ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.Mg, next.moles.H / 2);
    addMol(next.solids, 'Mg', -rx);
    addMol(next.moles, 'H', -2 * rx);
    addMol(next.moles, 'Mg2', rx);
    addMol(next.gasMoles, 'H2', rx);
    pushEvent({
      id: 'mg_acid',
      equation: 'Mg(s) + 2H⁺ → Mg²⁺ + H₂↑',
      kind: 'gas',
      description: { vi: 'Magie tan nhanh, sủi khí H₂ mạnh và tỏa nhiều nhiệt.', en: 'Magnesium reacts rapidly releasing H₂.' },
      enthalpyKj: -466.9 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'H₂',
      gasHex: '#E0F2FE',
      precipitateDeltaG: 0,
      oxidationSteps: [
        { element: 'Mg', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
        { element: 'H', from: '+1', to: '0', role: 'reduced', electrons: 1 },
      ],
    });
  }
  if ((next.solids.Zn ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.Zn, next.moles.H / 2);
    addMol(next.solids, 'Zn', -rx);
    addMol(next.moles, 'H', -2 * rx);
    addMol(next.moles, 'Zn2', rx);
    addMol(next.gasMoles, 'H2', rx);
    pushEvent({
      id: 'zn_acid',
      equation: 'Zn(s) + 2H⁺ → Zn²⁺ + H₂↑',
      kind: 'gas',
      description: { vi: 'Kẽm phản ứng acid sinh khí H₂ và tỏa nhiệt rõ.', en: 'Zinc dissolves evolving H₂ exothermically.' },
      enthalpyKj: -153.9 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'H₂',
      gasHex: '#E0F2FE',
      precipitateDeltaG: 0,
      oxidationSteps: [
        { element: 'Zn', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
        { element: 'H', from: '+1', to: '0', role: 'reduced', electrons: 1 },
      ],
    });
  }

  if ((next.solids.Fe ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const hasNO3 = (next.moles.NO3 ?? 0) > 1e-7 && (next.maxNitricMolarity ?? 0) > 0;
    if (hasNO3 && isConcHNO3) {
      if (next.temperatureC < 45) {
        if (!next.passivatedMetals.includes('Fe')) next.passivatedMetals.push('Fe');
        pushEvent({
          id: 'fe_passivated_hno3',
          equation: 'Fe + HNO₃(đặc, nguội) → Thụ động hóa (màng oxit Fe₂O₃)',
          kind: 'passivation',
          description: {
            vi: 'Sắt bị THỤ ĐỘNG HÓA hoàn toàn trong HNO₃ đặc nguội (< 45 °C) nhờ màng oxit bảo vệ siêu mỏng. Bật gia nhiệt ≥ 45 °C để phá màng và quan sát đúng tỉ lệ 1 : 6 : 3!',
            en: 'Iron is passivated in cold conc. HNO₃ (< 45 °C) by a protective oxide film. Heat ≥ 45 °C to initiate 1:6:3 reaction.',
          },
          enthalpyKj: 0,
          gasProducedMl: 0,
          precipitateDeltaG: 0,
          sourceRef: 'RSC Education',
        });
      } else {
        next.passivatedMetals = next.passivatedMetals.filter((m) => m !== 'Fe');
        // EXACT 1 : 6 : 3 STOICHIOMETRY: Fe + 6HNO3(conc, hot) -> Fe(NO3)3 + 3NO2↑ + 3H2O
        const rx = Math.min(next.solids.Fe, next.moles.H / 6, next.moles.NO3 / 3);
        if (rx > 1e-7) {
          addMol(next.solids, 'Fe', -rx);
          addMol(next.moles, 'H', -6 * rx);
          addMol(next.moles, 'NO3', -3 * rx);
          addMol(next.moles, 'Fe3', rx);
          addMol(next.gasMoles, 'NO2', 3 * rx);
          pushEvent({
            id: 'fe_hno3_conc_hot',
            equation: 'Fe(s) + 6HNO₃(đặc, nóng) → Fe(NO₃)₃ + 3NO₂↑ + 3H₂O',
            kind: 'redox',
            description: {
              vi: 'Nhiệt độ phá vỡ màng thụ động: sắt tan mạnh theo đúng tỉ lệ 1:6:3, tạo dung dịch Fe³⁺ vàng nâu và 3 mol NO₂↑ nâu đỏ.',
              en: 'Heat breaks passivation: Fe reacts in exact 1:6:3 stoichiometry yielding amber Fe³⁺ and 3NO₂↑.',
            },
            enthalpyKj: -310 * rx,
            gasProducedMl: 3 * rx * GAS_MOLAR_VOL_ML_25C,
            gasFormula: 'NO₂',
            gasHex: '#9A3412',
            precipitateDeltaG: 0,
            oxidationSteps: [
              { element: 'Fe', from: '0', to: '+3', role: 'oxidized', electrons: 3 },
              { element: 'N', from: '+5', to: '+4', role: 'reduced', electrons: 1 },
            ],
            sourceRef: 'Chem LibreTexts',
          });
        }
      }
    } else if (hasNO3) {
      // Exact 1 : 4 : 1 stoichiometry for dilute HNO3: Fe + 4HNO3(dil) -> Fe(NO3)3 + NO↑ + 2H2O
      const rx = Math.min(next.solids.Fe, next.moles.H / 4, next.moles.NO3);
      if (rx > 1e-7) {
        addMol(next.solids, 'Fe', -rx);
        addMol(next.moles, 'H', -4 * rx);
        addMol(next.moles, 'NO3', -rx);
        addMol(next.moles, 'Fe3', rx);
        addMol(next.gasMoles, 'NO', rx);
        pushEvent({
          id: 'fe_hno3_dil',
          equation: 'Fe(s) + 4HNO₃(loãng) → Fe(NO₃)₃ + NO↑ + 2H₂O',
          kind: 'redox',
          description: { vi: 'Sắt bị oxi hóa lên Fe³⁺ vàng nâu và giải phóng khí NO không màu hóa nâu ngoài khí trời.', en: 'Iron oxidizes to Fe³⁺ evolving NO gas turning brown in air.' },
          enthalpyKj: -290 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'NO → NO₂',
          gasHex: '#B45309',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Fe', from: '0', to: '+3', role: 'oxidized', electrons: 3 },
            { element: 'N', from: '+5', to: '+2', role: 'reduced', electrons: 3 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else if (isConcH2SO4 && next.temperatureC < 50) {
      if (!next.passivatedMetals.includes('Fe')) next.passivatedMetals.push('Fe');
      pushEvent({
        id: 'fe_passivated_h2so4',
        equation: 'Fe + H₂SO₄(đặc, nguội) → Thụ động hóa',
        kind: 'passivation',
        description: {
          vi: 'Sắt bị thụ động hóa trong H₂SO₄ đặc nguội (< 50 °C). Đun nóng ≥ 50 °C để phản ứng sinh SO₂↑.',
          en: 'Iron passivates in cold conc. H₂SO₄ (< 50 °C). Heat ≥ 50 °C to react.',
        },
        enthalpyKj: 0,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
        sourceRef: 'RSC Education',
      });
    } else {
      const rx = Math.min(next.solids.Fe, next.moles.H / 2);
      if (rx > 1e-7) {
        next.passivatedMetals = next.passivatedMetals.filter((m) => m !== 'Fe');
        addMol(next.solids, 'Fe', -rx);
        addMol(next.moles, 'H', -2 * rx);
        addMol(next.moles, 'Fe2', rx);
        addMol(next.gasMoles, 'H2', rx);
        pushEvent({
          id: 'fe_hcl',
          equation: 'Fe(s) + 2H⁺ → Fe²⁺ + H₂↑',
          kind: 'gas',
          description: { vi: 'Sắt tan tạo dung dịch Fe²⁺ lục nhạt và bọt khí H₂.', en: 'Iron dissolves into pale green Fe²⁺ evolving H₂.' },
          enthalpyKj: -89.1 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: 'H₂',
          gasHex: '#E0F2FE',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Fe', from: '0', to: '+2', role: 'oxidized', electrons: 2 },
            { element: 'H', from: '+1', to: '0', role: 'reduced', electrons: 1 },
          ],
        });
      }
    }
  }

  // 9. Precipitation reactions (including Fe(OH)2, AgBr, AgI!)
  const precipCheck = (
    ionA: string,
    stoA: number,
    ionB: string,
    stoB: number,
    solidKey: string,
    eq: string,
    descVi: string,
    descEn: string,
    dHPerMol: number
  ) => {
    const a = next.moles[ionA] ?? 0;
    const b = next.moles[ionB] ?? 0;
    const rx = Math.min(a / stoA, b / stoB);
    if (rx <= 1e-7) return;
    addMol(next.moles, ionA, -stoA * rx);
    addMol(next.moles, ionB, -stoB * rx);
    addMol(next.solids, solidKey, rx);
    const spec = SOLID_SPECS[solidKey];
    pushEvent({
      id: `precip_${solidKey}`,
      equation: eq,
      kind: 'precipitation',
      description: { vi: descVi, en: descEn },
      enthalpyKj: dHPerMol * rx,
      gasProducedMl: 0,
      precipitateDeltaG: rx * spec.molarMass,
      precipitateFormula: spec.formula,
      nucleationHex: spec.hex,
    });
  };

  precipCheck('Ag', 1, 'I', 1, 'AgI', 'Ag⁺ + I⁻ → AgI↓', 'Tạo kết tủa vàng đậm AgI (không tan trong NH₃).', 'Deep yellow AgI precipitate forms.', -112.0);
  precipCheck('Ag', 1, 'Br', 1, 'AgBr', 'Ag⁺ + Br⁻ → AgBr↓', 'Tạo kết tủa vàng kem AgBr.', 'Pale cream AgBr precipitate forms.', -84.4);
  precipCheck('Ag', 1, 'Cl', 1, 'AgCl', 'Ag⁺ + Cl⁻ → AgCl↓', 'Tạo kết tủa trắng AgCl (tan trong NH₃ dư).', 'White AgCl precipitate (soluble in excess NH₃).', -65.5);
  precipCheck('Ba2', 1, 'SO4', 1, 'BaSO4', 'Ba²⁺ + SO₄²⁻ → BaSO₄↓', 'Tạo kết tủa trắng mịn BaSO₄ (trơ trong HCl và NH₃).', 'Dense white BaSO₄ precipitate (inert in HCl/NH₃).', -19.5);
  precipCheck('Ca2', 1, 'CO3', 1, 'CaCO3', 'Ca²⁺ + CO₃²⁻ → CaCO₃↓', 'Tạo kết tủa trắng đục CaCO₃.', 'Milky white CaCO₃ precipitate forms.', 12.6);
  precipCheck('Cu2', 1, 'OH', 2, 'CuOH2', 'Cu²⁺ + 2OH⁻ → Cu(OH)₂↓', 'Tạo kết tủa xanh ngọc Cu(OH)₂ (đun ≥ 82 °C hóa đen CuO).', 'Bright blue Cu(OH)₂ (decomposes to black CuO above 82 °C).', -38.4);
  precipCheck('Fe2', 1, 'OH', 2, 'FeOH2', 'Fe²⁺ + 2OH⁻ → Fe(OH)₂↓', 'Tạo kết tủa trắng xanh Fe(OH)₂ (tiếp xúc O₂ sẽ hóa nâu dần thành Fe(OH)₃!).', 'Pale green Fe(OH)₂↓ (slowly oxidizes in air to brown Fe(OH)₃!).', -22.5);
  precipCheck('Fe3', 1, 'OH', 3, 'FeOH3', 'Fe³⁺ + 3OH⁻ → Fe(OH)₃↓', 'Tạo kết tủa nâu đỏ Fe(OH)₃.', 'Reddish-brown Fe(OH)₃ precipitate forms.', -45.2);
  precipCheck('Al3', 1, 'OH', 3, 'AlOH3', 'Al³⁺ + 3OH⁻ → Al(OH)₃↓', 'Tạo kết tủa keo trắng Al(OH)₃ (lưỡng tính, tan kiềm dư).', 'Gelatinous white Al(OH)₃ precipitate.', -29.0);

  // 10. Amphoteric & basic precipitate dissolution
  if ((next.solids.AlOH3 ?? 0) > 1e-7 && (next.moles.OH ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.AlOH3, next.moles.OH);
    addMol(next.solids, 'AlOH3', -rx);
    addMol(next.moles, 'OH', -rx);
    addMol(next.moles, 'AlOH4', rx);
    pushEvent({
      id: 'dissolve_aloh3',
      equation: 'Al(OH)₃(s) + OH⁻ → [Al(OH)₄]⁻(aq)',
      kind: 'dissolution',
      description: { vi: 'Kết tủa lưỡng tính Al(OH)₃ tan dần trong kiềm dư tạo dung dịch trong suốt.', en: 'Amphoteric Al(OH)₃ dissolves in excess hydroxide.' },
      enthalpyKj: -18.0 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: -rx * SOLID_SPECS.AlOH3.molarMass,
      precipitateFormula: 'Al(OH)₃',
    });
  }

  const dissolveInAcid = (solidKey: string, hSto: number, ionKey: string, eq: string) => {
    const s = next.solids[solidKey] ?? 0;
    const h = next.moles.H ?? 0;
    if (s <= 1e-7 || h <= 1e-7) return;
    const rx = Math.min(s, h / hSto);
    addMol(next.solids, solidKey, -rx);
    addMol(next.moles, 'H', -hSto * rx);
    addMol(next.moles, ionKey, rx);
    pushEvent({
      id: `dissolve_acid_${solidKey}`,
      equation: eq,
      kind: 'dissolution',
      description: { vi: `Acid hòa tan kết tủa ${SOLID_SPECS[solidKey].formula}.`, en: `Acid dissolves ${SOLID_SPECS[solidKey].formula}.` },
      enthalpyKj: -34.0 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: -rx * SOLID_SPECS[solidKey].molarMass,
      precipitateFormula: SOLID_SPECS[solidKey].formula,
    });
  };
  dissolveInAcid('CuOH2', 2, 'Cu2', 'Cu(OH)₂(s) + 2H⁺ → Cu²⁺ + 2H₂O');
  dissolveInAcid('CuO', 2, 'Cu2', 'CuO(s) + 2H⁺ → Cu²⁺ + H₂O');
  dissolveInAcid('FeOH2', 2, 'Fe2', 'Fe(OH)₂(s) + 2H⁺ → Fe²⁺ + 2H₂O');
  dissolveInAcid('FeOH3', 3, 'Fe3', 'Fe(OH)₃(s) + 3H⁺ → Fe³⁺ + 3H₂O');
  dissolveInAcid('AlOH3', 3, 'Al3', 'Al(OH)₃(s) + 3H⁺ → Al³⁺ + 3H₂O');

  // Record unique oxidation steps on state
  if (oxSteps.length > 0) {
    const merged = [...next.oxidationSteps];
    for (const s of oxSteps) {
      if (!merged.some((x) => x.element === s.element && x.from === s.from && x.to === s.to)) {
        merged.push(s);
      }
    }
    next.oxidationSteps = merged;
  }

  const heatCapacityJ = Math.max(40, next.volumeMl) * WATER_HEAT_CAP_J_PER_ML_C;
  const deltaTempC = (-totalEnthalpyKj * 1000) / heatCapacityJ;
  next.temperatureC = Math.max(2, Math.min(100, next.temperatureC + deltaTempC));
  next.cumulativeEnthalpyKj += totalEnthalpyKj;

  // Keep PbI2 equilibrium consistent with updated temperature
  applyPbI2SolubilityEquilibrium(next);

  if (events.length === 0) {
    const hasFe3NoGas = (next.moles.Fe3 ?? 0) > 1e-5 && (next.moles.NO3 ?? 0) > 1e-5;
    const hasBaSO4InAcid = (next.solids.BaSO4 ?? 0) > 1e-5 && (next.moles.H ?? 0) > 1e-5;
    events.push({
      id: 'no_reaction',
      equation: incomingLabel,
      kind: 'none',
      description: hasBaSO4InAcid
        ? { vi: 'Kết tủa BaSO₄ không tan trong acid (HCl/H₂SO₄) và NH₃.', en: 'BaSO₄ remains completely insoluble in strong acids and NH₃.' }
        : hasFe3NoGas
          ? {
              vi: 'Không xảy ra phản ứng oxi hóa–khử: Sắt đã ở số oxi hóa cực đại +3 (Fe³⁺) nên HNO₃ không oxi hóa thêm.',
              en: 'No redox: Iron is already at +3 oxidation state.',
            }
          : {
              vi: 'Không xảy ra phản ứng hóa học rõ rệt (chỉ pha trộn/pha loãng ion).',
              en: 'No visible chemical reaction (physical mixing/dilution).',
            },
      enthalpyKj: 0,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
      sourceRef: hasFe3NoGas || hasBaSO4InAcid ? 'Chem LibreTexts' : undefined,
    });
  }

  return {
    nextState: next,
    events,
    totalEnthalpyKj,
    deltaTempC,
    gasPulseIntensity,
    gasFormula,
    gasHex,
    nucleationHex,
    isGoldenRain,
    metrics: computeVesselMetrics(next),
  };
}

/**
 * Advances real-time thermal, solubility (Ksp(T)), air oxidation, and passivated-metal breakage kinetics.
 */
export function stepVesselKinetics(
  prev: VesselState,
  dtSec: number,
  options: { heatingOn: boolean; heaterTargetC: number; stirring: boolean }
): { nextState: VesselState; triggeredEvents: ReactionEvent[]; goldenRainPulse: boolean; gasPulse: boolean } {
  const triggeredEvents: ReactionEvent[] = [];
  if (prev.volumeMl < 2) {
    return { nextState: prev, triggeredEvents, goldenRainPulse: false, gasPulse: false };
  }

  const targetT = options.heatingOn ? options.heaterTargetC : 25;
  const diff = targetT - prev.temperatureC;
  const stirBoost = options.stirring ? 1.35 : 1.0;
  const thermalRate = (options.heatingOn ? 0.24 : 0.045) * stirBoost;
  const nextT = Math.abs(diff) < 0.06
    ? prev.temperatureC
    : Math.max(2, Math.min(100, prev.temperatureC + diff * Math.min(0.45, thermalRate * dtSec)));

  let changed = Math.abs(nextT - prev.temperatureC) >= 0.02;
  let goldenRainPulse = false;
  let gasPulse = false;

  const next: VesselState = {
    ...prev,
    temperatureC: nextT,
    moles: { ...prev.moles },
    solids: { ...prev.solids },
    gasMoles: { ...prev.gasMoles },
    oxidationSteps: [...prev.oxidationSteps],
    passivatedMetals: [...prev.passivatedMetals],
    feedHistory: prev.feedHistory,
  };

  // 1. PbI2 Ksp(T) dissolution on heating / Golden Rain recrystallization on cooling
  if (next.pbI2TotalMol > 1e-7) {
    const eq = applyPbI2SolubilityEquilibrium(next);
    if (eq.isRecrystallizing) {
      goldenRainPulse = true;
      changed = true;
    }
    const prevSolid = prev.solids.PbI2 ?? 0;
    const curSolid = next.solids.PbI2 ?? 0;
    if (Math.abs(curSolid - prevSolid) > 1e-6) changed = true;
  }

  // 2. Break Fe passivation once heated above threshold!
  if (next.passivatedMetals.includes('Fe') && (next.solids.Fe ?? 0) > 1e-7) {
    const isConcHNO3 = (next.maxNitricMolarity ?? 0) >= 6.0;
    const isConcH2SO4 = (next.maxSulfuricMolarity ?? 0) >= 10.0;
    if ((isConcHNO3 && nextT >= 45) || (isConcH2SO4 && nextT >= 50)) {
      const solved = solveReactions(next, 'Fe (phá màng thụ động)');
      triggeredEvents.push(...solved.events);
      if (solved.gasPulseIntensity > 0.02) gasPulse = true;
      return { nextState: solved.nextState, triggeredEvents, goldenRainPulse, gasPulse };
    }
  }

  // 3. Hot conc. H2SO4 + Cu triggers once T >= 55°C
  if ((next.solids.Cu ?? 0) > 1e-7 && (next.maxSulfuricMolarity ?? 0) >= 10 && nextT >= 55 && (next.moles.H ?? 0) > 1e-7) {
    const solved = solveReactions(next, 'Cu + H₂SO₄(đặc, nóng)');
    triggeredEvents.push(...solved.events);
    if (solved.gasPulseIntensity > 0.02) gasPulse = true;
    return { nextState: solved.nextState, triggeredEvents, goldenRainPulse, gasPulse };
  }

  // 4. Slow Fe(OH)2 air oxidation -> Fe(OH)3 brown
  if ((next.solids.FeOH2 ?? 0) > 1e-6) {
    const rate = options.stirring ? 0.045 : 0.015;
    const ox = Math.min(next.solids.FeOH2, next.solids.FeOH2 * rate * dtSec);
    if (ox > 1e-7) {
      addMol(next.solids, 'FeOH2', -ox);
      addMol(next.solids, 'FeOH3', ox);
      next.airExposureSec += dtSec;
      changed = true;
    }
  }

  // 5. Thermal decomposition of blue Cu(OH)2 -> black CuO when T >= 82°C
  if ((next.solids.CuOH2 ?? 0) > 1e-6 && nextT >= 82) {
    const dec = Math.min(next.solids.CuOH2, next.solids.CuOH2 * 0.14 * dtSec);
    if (dec > 1e-7) {
      addMol(next.solids, 'CuOH2', -dec);
      addMol(next.solids, 'CuO', dec);
      changed = true;
      triggeredEvents.push({
        id: 'cuoh2_decomp',
        equation: 'Cu(OH)₂(s) →(t°) CuO(s, đen) + H₂O',
        kind: 'thermal',
        description: {
          vi: 'Kết tủa xanh ngọc Cu(OH)₂ bị nhiệt phân thành oxit đồng(II) CuO màu đen.',
          en: 'Blue Cu(OH)₂ thermally decomposes into black CuO.',
        },
        enthalpyKj: 0,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
        precipitateFormula: 'CuO',
        sourceRef: 'RSC Education',
      });
    }
  }

  return { nextState: changed ? next : prev, triggeredEvents, goldenRainPulse, gasPulse };
}

export function addReagentToVessel(
  current: VesselState,
  reagentId: string,
  opts: { volumeMl?: number; molarity?: number; grams?: number }
): AdditionStepResult {
  const def = getReagentById(reagentId);
  const next: VesselState = {
    volumeMl: current.volumeMl,
    temperatureC: current.temperatureC,
    moles: { ...current.moles },
    solids: { ...current.solids },
    gasMoles: { ...current.gasMoles },
    indicator: current.indicator,
    maxNitricMolarity: current.maxNitricMolarity ?? 0,
    maxSulfuricMolarity: current.maxSulfuricMolarity ?? 0,
    oxidationSteps: [...(current.oxidationSteps ?? [])],
    passivatedMetals: [...(current.passivatedMetals ?? [])],
    pbI2TotalMol: current.pbI2TotalMol ?? 0,
    cumulativeEnthalpyKj: current.cumulativeEnthalpyKj ?? 0,
    feedHistory: [...(current.feedHistory ?? [])],
    airExposureSec: current.airExposureSec ?? 0,
  };
  const preEvents: ReactionEvent[] = [];
  let dissolveEnthalpy = 0;
  dissolveOneReagent(next, reagentId, opts, preEvents, (dh) => {
    dissolveEnthalpy += dh;
  });
  const solved = solveReactions(
    next,
    def.phase === 's' ? `${def.formula}(s)` : `${def.formula}(aq)`,
    dissolveEnthalpy
  );
  if (preEvents.length > 0 && solved.events[0]?.kind === 'none') {
    solved.events = preEvents;
  } else if (preEvents.length > 0) {
    solved.events = [...preEvents, ...solved.events];
  }
  return solved;
}

export function mixBatchInVessel(
  current: VesselState,
  items: Array<{ reagentId: string; volumeMl?: number; molarity?: number; grams?: number }>
): AdditionStepResult {
  const next: VesselState = {
    volumeMl: current.volumeMl,
    temperatureC: current.temperatureC,
    moles: { ...current.moles },
    solids: { ...current.solids },
    gasMoles: { ...current.gasMoles },
    indicator: current.indicator,
    maxNitricMolarity: current.maxNitricMolarity ?? 0,
    maxSulfuricMolarity: current.maxSulfuricMolarity ?? 0,
    oxidationSteps: [...(current.oxidationSteps ?? [])],
    passivatedMetals: [...(current.passivatedMetals ?? [])],
    pbI2TotalMol: current.pbI2TotalMol ?? 0,
    cumulativeEnthalpyKj: current.cumulativeEnthalpyKj ?? 0,
    feedHistory: [...(current.feedHistory ?? [])],
    airExposureSec: current.airExposureSec ?? 0,
  };
  const preEvents: ReactionEvent[] = [];
  let dissolveEnthalpy = 0;
  const labelParts: string[] = [];

  for (const item of items) {
    const def = getReagentById(item.reagentId);
    labelParts.push(def.formula);
    dissolveOneReagent(next, item.reagentId, item, preEvents, (dh) => {
      dissolveEnthalpy += dh;
    });
  }

  const solved = solveReactions(next, labelParts.join(' + '), dissolveEnthalpy);
  if (preEvents.length > 0 && solved.events[0]?.kind === 'none') {
    solved.events = preEvents;
  } else if (preEvents.length > 0) {
    solved.events = [...preEvents, ...solved.events];
  }
  return solved;
}

/**
 * Pure selector computing the Stoichiometry ("Tính toán") report from feedHistory and live VesselState.
 */
export function computeStoichiometryReport(
  state: VesselState,
  lastEvents: ReactionEvent[]
): StoichiometryReport {
  const grouped = new Map<string, { reagentId: string; formula: string; name: BilingualText; initialMol: number }>();
  for (const rec of state.feedHistory) {
    if (rec.reagentId === 'H2O') continue;
    const def = getReagentById(rec.reagentId);
    const key = def.formula;
    const existing = grouped.get(key);
    if (existing) existing.initialMol += rec.moles;
    else grouped.set(key, { reagentId: def.id, formula: def.formula, name: def.name, initialMol: rec.moles });
  }

  const ionLookupByFormula: Record<string, () => number> = {
    'Pb(NO₃)₂': () => state.moles.Pb2 ?? 0,
    KI: () => state.moles.I ?? 0,
    NaI: () => state.moles.I ?? 0,
    NaBr: () => state.moles.Br ?? 0,
    'Br₂': () => state.moles.Br2 ?? 0,
    'KIO₃': () => state.moles.IO3 ?? 0,
    'KMnO₄': () => state.moles.MnO4 ?? 0,
    HCl: () => state.moles.H ?? 0,
    'H₂SO₄': () => (state.moles.H ?? 0) / 2,
    'HNO₃': () => state.moles.NO3 ?? 0,
    'CH₃COOH': () => state.moles.CH3COOH ?? 0,
    NaOH: () => state.moles.OH ?? 0,
    'NH₃': () => state.moles.NH3 ?? 0,
    KSCN: () => state.moles.SCN ?? 0,
    'Ca(OH)₂': () => (state.moles.OH ?? 0) / 2,
    FeO: () => state.solids.FeO ?? 0,
    'Fe₂O₃': () => state.solids.Fe2O3 ?? 0,
    'FeSO₄': () => state.moles.Fe2 ?? 0,
    'Fe₂(SO₄)₃': () => (state.moles.Fe3 ?? 0) / 2,
    NaCl: () => state.moles.Cl ?? 0,
    'AgNO₃': () => state.moles.Ag ?? 0,
    'CuSO₄': () => state.moles.Cu2 ?? 0,
    'FeCl₃': () => state.moles.Fe3 ?? 0,
    'AlCl₃': () => state.moles.Al3 ?? 0,
    'BaCl₂': () => state.moles.Ba2 ?? 0,
    'Na₂CO₃': () => state.moles.CO3 ?? 0,
    'NaHCO₃': () => state.moles.HCO3 ?? 0,
    'NH₄NO₃': () => state.moles.NH4 ?? 0,
    'CaCO₃': () => state.solids.CaCO3 ?? 0,
    Zn: () => state.solids.Zn ?? 0,
    Mg: () => state.solids.Mg ?? 0,
    Fe: () => state.solids.Fe ?? 0,
    Cu: () => state.solids.Cu ?? 0,
  };

  const rows: StoichiometryRow[] = [];
  let limitingFormula: string | null = null;
  let minRemainingRatio = Infinity;

  for (const g of grouped.values()) {
    const reader = ionLookupByFormula[g.formula];
    const remainingMol = reader ? Math.max(0, Math.min(g.initialMol, reader())) : g.initialMol;
    const consumedMol = Math.max(0, g.initialMol - remainingMol);
    const ratio = g.initialMol > 1e-8 ? remainingMol / g.initialMol : 1;

    let status: StoichiometryRow['status'] = 'inert';
    let note: BilingualText = { vi: 'Không tham gia hoặc còn nguyên', en: 'Unreacted / spectator' };
    if (consumedMol > 1e-6 && remainingMol <= 1e-5 * Math.max(1, g.initialMol * 10)) {
      status = 'limiting';
      note = { vi: 'Phản ứng hết (quyết định lượng sản phẩm)', en: 'Limiting reagent' };
      if (ratio < minRemainingRatio) {
        minRemainingRatio = ratio;
        limitingFormula = g.formula;
      }
    } else if (consumedMol > 1e-6) {
      status = 'excess';
      note = { vi: `Còn dư ${(remainingMol * 1000).toFixed(2)} mmol`, en: `${(remainingMol * 1000).toFixed(2)} mmol excess` };
    }

    rows.push({
      formula: g.formula,
      name: g.name,
      initialMmol: g.initialMol * 1000,
      remainingMmol: remainingMol * 1000,
      consumedMmol: consumedMol * 1000,
      status,
      note,
    });
  }

  const metrics = computeVesselMetrics(state);
  const solutionMassG = Math.max(0, state.volumeMl) * 1.0; // dilute approx 1 g/mL
  const deltaTFromRefC = state.temperatureC - 25;
  const estimatedHeatQKj = (solutionMassG * WATER_HEAT_CAP_J_PER_ML_C * deltaTFromRefC) / 1000;
  const primaryEquation = lastEvents.find((e) => e.kind !== 'none')?.equation ?? null;

  return {
    rows,
    limitingFormula,
    totalSolidG: metrics.precipitateTotalG + metrics.platedMetalG,
    theoreticalPbI2G: state.pbI2TotalMol * SOLID_SPECS.PbI2.molarMass,
    dissolvedPbI2G: metrics.dissolvedPbI2G,
    totalGasMl: metrics.gasTotalMl,
    solutionMassG,
    cumulativeEnthalpyKj: state.cumulativeEnthalpyKj,
    estimatedHeatQKj,
    deltaTFromRefC,
    primaryEquation,
  };
}

export function buildLabLogCsv(logs: LogEntry[]): string {
  const header = ['Step', 'Time_s', 'Action', 'Equations', 'pH', 'Temp_C', 'DeltaH_kJ', 'Precipitate_g', 'Gas_mL'];
  const rows = logs.map((l) =>
    [
      l.step,
      l.timeSec.toFixed(1),
      `"${l.actionLabel.replace(/"/g, '""')}"`,
      `"${l.equations.join(' | ').replace(/"/g, '""')}"`,
      l.pH.toFixed(2),
      l.temperatureC.toFixed(1),
      l.enthalpyKj.toFixed(2),
      l.precipitateG.toFixed(2),
      l.gasMl.toFixed(1),
    ].join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
