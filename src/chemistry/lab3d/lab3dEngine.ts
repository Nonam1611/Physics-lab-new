export type VesselType = 'erlenmeyer' | 'beaker' | 'round_flask' | 'test_tube';
export type DispenserType = 'buret' | 'pipette';
export type HeaterType = 'hotplate' | 'spirit_burner';
export type ReagentCategory = 'acid' | 'base' | 'salt' | 'oxide' | 'metal' | 'ligand' | 'solvent';
export type LabIndicatorId = 'none' | 'phenolphthalein' | 'bromothymol_blue' | 'methyl_orange' | 'universal';

export interface BilingualText {
  vi: string;
  en: string;
}

export interface ReagentDef {
  id: string;
  formula: string;
  name: BilingualText;
  category: ReagentCategory;
  phase: 'aq' | 's' | 'l';
  molarMass: number; // g/mol
  solutionHex?: string;
  solidHex?: string;
  defaultMolarity?: number;
  maxMolarity?: number;
  defaultVolMl?: number;
  defaultGrams?: number;
  hazardLevel?: 'none' | 'caution' | 'danger';
  note: BilingualText;
}

export interface BatchItem {
  id: string;
  reagentId: string;
  volumeMl?: number;
  molarity?: number;
  grams?: number;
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
  /** Tracks whether strong/concentrated HNO3 was added for NO vs NO2 branching */
  maxNitricMolarity?: number;
  /** Accumulated oxidation-state changes from redox steps */
  oxidationSteps: OxidationStep[];
}

export interface ReactionEvent {
  id: string;
  equation: string;
  kind: 'neutralization' | 'precipitation' | 'dissolution' | 'gas' | 'thermal' | 'redox' | 'complexation' | 'displacement' | 'none';
  description: BilingualText;
  enthalpyKj: number;
  gasProducedMl: number;
  gasFormula?: string;
  gasHex?: string;
  precipitateDeltaG: number;
  precipitateFormula?: string;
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
  unreactedMetalG: number;
  unreactedMetalHex: string;
  platedMetalG: number;
  platedMetalHex: string;
  gasTotalMl: number;
  activeGasFormula: string | null;
  activeGasHex: string;
  no2Intensity: number; // 0..1 brown fume intensity
  thermalState: 'ambient' | 'exothermic' | 'endothermic' | 'boiling';
  safetyAlerts: SafetyAlert[];
  oxidationSteps: OxidationStep[];
}

export interface AdditionStepResult {
  nextState: VesselState;
  events: ReactionEvent[];
  totalEnthalpyKj: number;
  deltaTempC: number;
  gasPulseIntensity: number;
  gasFormula: string | null;
  gasHex: string;
  metrics: VesselMetrics;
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
  /** Optional multi-reagent batch loaded directly into the staging basket */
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
  { formula: string; molarMass: number; hex: string; isMetal?: boolean; isPlated?: boolean; name: BilingualText }
> = {
  AgCl: { formula: 'AgCl', molarMass: 143.32, hex: '#F1F5F9', name: { vi: 'Bạc clorua', en: 'Silver chloride' } },
  CuOH2: { formula: 'Cu(OH)₂', molarMass: 97.56, hex: '#22B8E6', name: { vi: 'Đồng(II) hidroxit', en: 'Copper(II) hydroxide' } },
  FeOH3: { formula: 'Fe(OH)₃', molarMass: 106.87, hex: '#B45309', name: { vi: 'Sắt(III) hidroxit', en: 'Iron(III) hydroxide' } },
  AlOH3: { formula: 'Al(OH)₃', molarMass: 78.0, hex: '#E2E8F0', name: { vi: 'Nhôm hidroxit', en: 'Aluminum hydroxide' } },
  CaCO3: { formula: 'CaCO₃', molarMass: 100.09, hex: '#F8FAFC', name: { vi: 'Canxi cacbonat', en: 'Calcium carbonate' } },
  BaSO4: { formula: 'BaSO₄', molarMass: 233.39, hex: '#F1F5F9', name: { vi: 'Bari sunfat', en: 'Barium sulfate' } },
  FeO: { formula: 'FeO', molarMass: 71.84, hex: '#334155', name: { vi: 'Sắt(II) oxit', en: 'Iron(II) oxide' } },
  Fe2O3: { formula: 'Fe₂O₃', molarMass: 159.69, hex: '#9A3412', name: { vi: 'Sắt(III) oxit', en: 'Iron(III) oxide' } },
  Zn: { formula: 'Zn', molarMass: 65.38, hex: '#94A3B8', isMetal: true, name: { vi: 'Kẽm kim loại', en: 'Zinc granules' } },
  Mg: { formula: 'Mg', molarMass: 24.305, hex: '#CBD5E1', isMetal: true, name: { vi: 'Magie', en: 'Magnesium ribbon' } },
  Fe: { formula: 'Fe', molarMass: 55.845, hex: '#64748B', isMetal: true, name: { vi: 'Sắt kim loại', en: 'Iron filings/nail' } },
  Cu: { formula: 'Cu', molarMass: 63.546, hex: '#D97746', isMetal: true, name: { vi: 'Đồng kim loại', en: 'Copper turnings' } },
  CuPlated: { formula: 'Cu(kết tinh)', molarMass: 63.546, hex: '#C86D3B', isPlated: true, name: { vi: 'Tinh thể đồng bám', en: 'Plated copper' } },
  AgPlated: { formula: 'Ag(kết tinh)', molarMass: 107.87, hex: '#E2E8F0', isPlated: true, name: { vi: 'Tinh thể bạc bám', en: 'Silver crystals' } },
};

export const REAGENT_LIBRARY: ReagentDef[] = [
  // Solvent
  {
    id: 'H2O',
    formula: 'H₂O',
    name: { vi: 'Nước cất', en: 'Distilled water' },
    category: 'solvent',
    phase: 'l',
    molarMass: 18.015,
    solutionHex: '#CFE8F7',
    defaultVolMl: 50,
    note: { vi: 'Dung môi hòa tan trung tính (pH = 7.00).', en: 'Neutral aqueous solvent (pH = 7.00).' },
  },
  // Acids
  {
    id: 'HCl',
    formula: 'HCl',
    name: { vi: 'Acid clohidric', en: 'Hydrochloric acid' },
    category: 'acid',
    phase: 'aq',
    molarMass: 36.46,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 6.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Acid mạnh phân ly hoàn toàn H⁺ + Cl⁻.', en: 'Strong monoprotic acid dissociating fully into H⁺ + Cl⁻.' },
  },
  {
    id: 'H2SO4',
    formula: 'H₂SO₄',
    name: { vi: 'Acid sunfuric loãng', en: 'Sulfuric acid (dil.)' },
    category: 'acid',
    phase: 'aq',
    molarMass: 98.08,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Acid mạnh 2 nấc; duy trì môi trường H⁺ và kết tủa BaSO₄.', en: 'Strong diprotic acid supplying H⁺ and SO₄²⁻.' },
  },
  {
    id: 'HNO3',
    formula: 'HNO₃',
    name: { vi: 'Acid nitric (loãng / đặc)', en: 'Nitric acid (dil. / conc.)' },
    category: 'acid',
    phase: 'aq',
    molarMass: 63.01,
    solutionHex: '#FEF9C3',
    defaultMolarity: 12.0,
    maxMolarity: 16.0,
    defaultVolMl: 25,
    hazardLevel: 'danger',
    note: {
      vi: 'Chất oxi hóa mạnh: loãng (< 6M) sinh NO↑; đặc (≥ 6M) sinh khói độc NO₂↑ nâu đỏ.',
      en: 'Strong oxidizer: dilute (< 6M) evolves NO↑; conc. (≥ 6M) emits toxic brown NO₂↑ fumes.',
    },
  },
  {
    id: 'CH3COOH',
    formula: 'CH₃COOH',
    name: { vi: 'Acid axetic (giấm)', en: 'Acetic acid' },
    category: 'acid',
    phase: 'aq',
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
    name: { vi: 'Natri hidroxit', en: 'Sodium hydroxide' },
    category: 'base',
    phase: 'aq',
    molarMass: 40.0,
    solutionHex: '#E0F2FE',
    defaultMolarity: 1.0,
    maxMolarity: 4.0,
    defaultVolMl: 25,
    hazardLevel: 'caution',
    note: { vi: 'Base mạnh; tạo kết tủa hidroxit kim loại và hòa tan Al(OH)₃.', en: 'Strong base; forms metal hydroxides and dissolves Al(OH)₃.' },
  },
  {
    id: 'NH3',
    formula: 'NH₃',
    name: { vi: 'Dung dịch amoniac (phối tử)', en: 'Aqueous ammonia (ligand)' },
    category: 'ligand',
    phase: 'aq',
    molarMass: 17.03,
    solutionHex: '#E0F2FE',
    defaultMolarity: 2.0,
    maxMolarity: 6.0,
    defaultVolMl: 30,
    hazardLevel: 'caution',
    note: {
      vi: 'Tạo phức [Cu(NH₃)₄]²⁺ xanh tím đậm rất đặc trưng với ion Cu²⁺.',
      en: 'Forms the deep royal blue [Cu(NH₃)₄]²⁺ complex with Cu²⁺.',
    },
  },
  {
    id: 'KSCN',
    formula: 'KSCN',
    name: { vi: 'Kali thioxianat (thuốc thử Fe³⁺)', en: 'Potassium thiocyanate' },
    category: 'ligand',
    phase: 'aq',
    molarMass: 97.18,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.2,
    maxMolarity: 2.0,
    defaultVolMl: 20,
    note: {
      vi: 'Nhận biết ion Fe³⁺ nhạy qua phức chất [Fe(SCN)]²⁺ màu đỏ máu.',
      en: 'Sensitive Fe³⁺ test producing blood-red [Fe(SCN)]²⁺ complex.',
    },
  },
  {
    id: 'CaOH2',
    formula: 'Ca(OH)₂',
    name: { vi: 'Nước vôi trong', en: 'Calcium hydroxide' },
    category: 'base',
    phase: 'aq',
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
    name: { vi: 'Sắt(II) oxit (rắn đen)', en: 'Iron(II) oxide (solid)' },
    category: 'oxide',
    phase: 's',
    molarMass: 71.84,
    solidHex: '#334155',
    defaultGrams: 1.5,
    note: {
      vi: 'Chứa Fe²⁺; tan trong HNO₃ đồng thời bị oxi hóa lên Fe³⁺ và sinh NO/NO₂.',
      en: 'Contains Fe²⁺; dissolves in HNO₃ with oxidation to Fe³⁺ and NO/NO₂ evolution.',
    },
  },
  {
    id: 'Fe2O3',
    formula: 'Fe₂O₃',
    name: { vi: 'Sắt(III) oxit (rắn đỏ nâu)', en: 'Iron(III) oxide (solid)' },
    category: 'oxide',
    phase: 's',
    molarMass: 159.69,
    solidHex: '#9A3412',
    defaultGrams: 2.0,
    note: {
      vi: 'Chứa Fe³⁺ cực đại; tan trong HNO₃/HCl tạo dung dịch vàng nâu, KHÔNG sinh khí.',
      en: 'Contains Fe³⁺; dissolves in acid forming amber solution with NO gas evolution.',
    },
  },
  // Salts
  {
    id: 'FeSO4',
    formula: 'FeSO₄',
    name: { vi: 'Sắt(II) sunfat (lục nhạt)', en: 'Iron(II) sulfate' },
    category: 'salt',
    phase: 'aq',
    molarMass: 151.91,
    solutionHex: '#BBF7D0',
    defaultMolarity: 0.5,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: {
      vi: 'Chất khử Fe²⁺; bị HNO₃ oxi hóa lên Fe³⁺ (vàng nâu) giải phóng khí NO / NO₂.',
      en: 'Reducing Fe²⁺ salt; oxidized by HNO₃ to amber Fe³⁺ releasing NO / NO₂.',
    },
  },
  {
    id: 'Fe2SO43',
    formula: 'Fe₂(SO₄)₃',
    name: { vi: 'Sắt(III) sunfat (vàng nâu)', en: 'Iron(III) sulfate' },
    category: 'salt',
    phase: 'aq',
    molarMass: 399.88,
    solutionHex: '#D97706',
    defaultMolarity: 0.3,
    maxMolarity: 1.5,
    defaultVolMl: 30,
    note: {
      vi: 'Sắt đã ở số oxi hóa +3 nên không bị HNO₃ oxi hóa thêm; tạo phức đỏ máu với KSCN.',
      en: 'Iron is already +3 so HNO₃ cannot oxidize it further; turns blood-red with KSCN.',
    },
  },
  {
    id: 'NaCl',
    formula: 'NaCl',
    name: { vi: 'Natri clorua', en: 'Sodium chloride' },
    category: 'salt',
    phase: 'aq',
    molarMass: 58.44,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.5,
    maxMolarity: 3.0,
    defaultVolMl: 25,
    note: { vi: 'Cung cấp ion Cl⁻ tạo kết tủa trắng AgCl với AgNO₃.', en: 'Supplies Cl⁻ ions to precipitate white AgCl with AgNO₃.' },
  },
  {
    id: 'AgNO3',
    formula: 'AgNO₃',
    name: { vi: 'Bạc nitrat', en: 'Silver nitrate' },
    category: 'salt',
    phase: 'aq',
    molarMass: 169.87,
    solutionHex: '#E2E8F0',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    hazardLevel: 'caution',
    note: { vi: 'Tạo AgCl↓ trắng với Cl⁻ và kết tinh Ag sáng bóng khi gặp Cu.', en: 'Forms AgCl↓ with Cl⁻ and silver crystals on Cu metal.' },
  },
  {
    id: 'CuSO4',
    formula: 'CuSO₄',
    name: { vi: 'Đồng(II) sunfat', en: 'Copper(II) sulfate' },
    category: 'salt',
    phase: 'aq',
    molarMass: 159.61,
    solutionHex: '#2596D8',
    defaultMolarity: 0.4,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Dung dịch xanh lam Cu²⁺; tạo phức với NH₃ và bị Fe đẩy ra Cu.', en: 'Blue Cu²⁺ solution; complexes with NH₃ and displaced by Fe.' },
  },
  {
    id: 'FeCl3',
    formula: 'FeCl₃',
    name: { vi: 'Sắt(III) clorua', en: 'Iron(III) chloride' },
    category: 'salt',
    phase: 'aq',
    molarMass: 162.2,
    solutionHex: '#C98A2C',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Vàng nâu; tạo Fe(OH)₃↓ với kiềm và [Fe(SCN)]²⁺ đỏ máu với KSCN.', en: 'Amber; forms Fe(OH)₃↓ with base and blood-red [Fe(SCN)]²⁺ with KSCN.' },
  },
  {
    id: 'AlCl3',
    formula: 'AlCl₃',
    name: { vi: 'Nhôm clorua', en: 'Aluminum chloride' },
    category: 'salt',
    phase: 'aq',
    molarMass: 133.34,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.3,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Tạo kết tủa keo trắng Al(OH)₃, sau đó tan khi NaOH dư.', en: 'Forms gelatinous Al(OH)₃ which redissolves in excess NaOH.' },
  },
  {
    id: 'BaCl2',
    formula: 'BaCl₂',
    name: { vi: 'Bari clorua', en: 'Barium chloride' },
    category: 'salt',
    phase: 'aq',
    molarMass: 208.23,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.3,
    maxMolarity: 1.5,
    defaultVolMl: 25,
    note: { vi: 'Thuốc thử ion sunfat SO₄²⁻ tạo kết tủa trắng BaSO₄.', en: 'Reagent for SO₄²⁻ forming dense white BaSO₄.' },
  },
  {
    id: 'Na2CO3',
    formula: 'Na₂CO₃',
    name: { vi: 'Natri cacbonat', en: 'Sodium carbonate' },
    category: 'salt',
    phase: 'aq',
    molarMass: 105.99,
    solutionHex: '#DCEEF8',
    defaultMolarity: 0.5,
    maxMolarity: 2.0,
    defaultVolMl: 30,
    note: { vi: 'Môi trường kiềm nhẹ; sủi khí CO₂ mạnh khi gặp acid.', en: 'Mildly alkaline; fizzes briskly releasing CO₂ with acid.' },
  },
  {
    id: 'NaHCO3',
    formula: 'NaHCO₃',
    name: { vi: 'Natri hiđrocacbonat (rắn)', en: 'Baking soda (solid)' },
    category: 'salt',
    phase: 's',
    molarMass: 84.01,
    solidHex: '#F8FAFC',
    defaultGrams: 2.5,
    note: { vi: 'Thu nhiệt nhẹ và sủi bọt khí CO₂ khi gặp giấm hoặc acid.', en: 'Endothermic fizzing with vinegar or acid, releasing CO₂.' },
  },
  {
    id: 'NH4NO3',
    formula: 'NH₄NO₃',
    name: { vi: 'Amoni nitrat (rắn)', en: 'Ammonium nitrate (solid)' },
    category: 'salt',
    phase: 's',
    molarMass: 80.04,
    solidHex: '#E2E8F0',
    defaultGrams: 12,
    note: { vi: 'Hòa tan thu nhiệt rất mạnh (ΔH ≈ +25.7 kJ/mol) làm lạnh bình.', en: 'Strongly endothermic dissolution (ΔH ≈ +25.7 kJ/mol).' },
  },
  {
    id: 'CaCO3',
    formula: 'CaCO₃',
    name: { vi: 'Đá vôi (rắn)', en: 'Calcium carbonate (solid)' },
    category: 'salt',
    phase: 's',
    molarMass: 100.09,
    solidHex: '#F1F5F9',
    defaultGrams: 2.0,
    note: { vi: 'Không tan trong nước, tan và sủi bọt khí CO₂ trong acid.', en: 'Insoluble in water; dissolves in acid releasing CO₂.' },
  },
  // Metals
  {
    id: 'Zn',
    formula: 'Zn',
    name: { vi: 'Kẽm viên (rắn)', en: 'Zinc granules (solid)' },
    category: 'metal',
    phase: 's',
    molarMass: 65.38,
    solidHex: '#94A3B8',
    defaultGrams: 1.5,
    note: { vi: 'Kim loại hoạt động trung bình; sủi H₂ tỏa nhiệt với HCl/H₂SO₄.', en: 'Evolves H₂ gas exothermically in HCl or H₂SO₄.' },
  },
  {
    id: 'Mg',
    formula: 'Mg',
    name: { vi: 'Magie (rắn)', en: 'Magnesium (solid)' },
    category: 'metal',
    phase: 's',
    molarMass: 24.305,
    solidHex: '#CBD5E1',
    defaultGrams: 0.6,
    note: { vi: 'Phản ứng mãnh liệt với acid, giải phóng H₂ và nhiều nhiệt.', en: 'Reacts vigorously with acid releasing H₂ and high heat.' },
  },
  {
    id: 'Fe',
    formula: 'Fe',
    name: { vi: 'Sắt kim loại (đinh/bột)', en: 'Iron metal (solid)' },
    category: 'metal',
    phase: 's',
    molarMass: 55.845,
    solidHex: '#64748B',
    defaultGrams: 1.2,
    note: { vi: 'Đẩy Cu²⁺ ra tinh thể đồng bám; tan trong acid sinh H₂ hoặc NO/NO₂.', en: 'Displaces Cu²⁺ into plated copper; dissolves in acids.' },
  },
  {
    id: 'Cu',
    formula: 'Cu',
    name: { vi: 'Đồng kim loại (vụn đồng)', en: 'Copper metal (solid)' },
    category: 'metal',
    phase: 's',
    molarMass: 63.546,
    solidHex: '#D97746',
    defaultGrams: 1.6,
    note: { vi: 'Không tan trong HCl nhưng tan mạnh trong HNO₃ đặc sinh khói nâu NO₂; đẩy Ag⁺.', en: 'Inert in HCl; reacts with HNO₃ forming brown NO₂; displaces Ag⁺.' },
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
  // Wave 2 Advanced Presets first for quick access
  {
    id: 'feso4_h2so4_hno3',
    tier: 'advanced',
    title: { vi: 'FeSO₄ + H₂SO₄ + HNO₃ (Oxi hóa sắt II → III)', en: 'FeSO₄ + H₂SO₄ + HNO₃ Redox' },
    summary: {
      vi: '6FeSO₄ + 2HNO₃ + 3H₂SO₄ → 3Fe₂(SO₄)₃ + 2NO↑ + 4H₂O (NO hóa nâu NO₂ khi gặp không khí).',
      en: 'Oxidizes pale green Fe²⁺ to amber Fe³⁺ while releasing NO gas turning brown NO₂ in air.',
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
    batchPresetItems: [
      { reagentId: 'FeSO4', volumeMl: 30, molarity: 0.6 },
      { reagentId: 'H2SO4', volumeMl: 15, molarity: 1.5 },
      { reagentId: 'HNO3', volumeMl: 20, molarity: 10.0 },
    ],
  },
  {
    id: 'cu_hno3_conc',
    tier: 'advanced',
    title: { vi: 'Cu + HNO₃ đặc (Khói nâu đỏ NO₂)', en: 'Cu + Conc. HNO₃ (Brown NO₂)' },
    summary: {
      vi: 'Phản ứng mạnh sinh khí độc NO₂ nâu đỏ dẫn qua ống thu khí và dung dịch hóa xanh Cu²⁺.',
      en: 'Vigorous redox evolving toxic brown NO₂ fumes into the gas jar and blue Cu(NO₃)₂.',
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
    batchPresetItems: [
      { reagentId: 'Cu', grams: 1.6 },
      { reagentId: 'HNO3', volumeMl: 25, molarity: 12.0 },
    ],
  },
  {
    id: 'feo_hno3_conc',
    tier: 'advanced',
    title: { vi: 'FeO + HNO₃ đặc (Oxit sắt II tan + NO₂)', en: 'FeO + Conc. HNO₃ Redox' },
    summary: {
      vi: 'Oxit sắt(II) rắn đen tan, sắt bị oxi hóa từ +2 → +3 và sinh khói nâu đỏ NO₂.',
      en: 'Black FeO dissolves and oxidizes Fe²⁺ → Fe³⁺ with brown NO₂ evolution.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    useGasCollection: true,
    baseAdditions: [
      { reagentId: 'H2O', volumeMl: 15 },
      { reagentId: 'FeO', grams: 1.8 },
    ],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 25, molarity: 10.0 },
    batchPresetItems: [
      { reagentId: 'FeO', grams: 1.8 },
      { reagentId: 'HNO3', volumeMl: 25, molarity: 10.0 },
    ],
  },
  {
    id: 'fe2o3_hno3_compare',
    tier: 'advanced',
    title: { vi: 'Fe₂O₃ + HNO₃ (Đối chiếu: KHÔNG sinh khí)', en: 'Fe₂O₃ + HNO₃ (No Gas)' },
    summary: {
      vi: 'Fe₂O₃ đã có sắt +3 nên chỉ xảy ra trao đổi acid–oxit tạo dung dịch vàng nâu, không có NO₂.',
      en: 'Iron is already +3 so Fe₂O₃ dissolves to amber Fe³⁺ without redox or NO₂ fumes.',
    },
    vessel: 'beaker',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    useSpiritBurner: true,
    baseAdditions: [
      { reagentId: 'H2O', volumeMl: 20 },
      { reagentId: 'Fe2O3', grams: 1.6 },
    ],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 25, molarity: 6.0 },
  },
  {
    id: 'fe2so43_hno3_none',
    tier: 'advanced',
    title: { vi: 'Fe₂(SO₄)₃ + HNO₃ (Không oxi hóa–khử)', en: 'Fe₂(SO₄)₃ + HNO₃ (No Redox)' },
    summary: {
      vi: 'Lưu ý: Fe₂SO₃ thường viết nhầm từ FeSO₄/Fe₂(SO₄)₃. Với Fe³⁺ cực đại, thêm HNO₃ không sinh khí.',
      en: 'Note: Fe₂(SO₄)₃ is already oxidized (+3), so adding HNO₃ yields no redox gas.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'Fe2SO43', volumeMl: 30, molarity: 0.3 }],
    suggestedAddition: { reagentId: 'HNO3', volumeMl: 20, molarity: 10.0 },
  },
  {
    id: 'cuso4_nh3_complex',
    tier: 'advanced',
    title: { vi: 'Phức chất [Cu(NH₃)₄]²⁺ xanh tím đậm', en: 'Royal Blue [Cu(NH₃)₄]²⁺ Complex' },
    summary: {
      vi: 'CuSO₄ xanh lam gặp NH₃ dư tạo phức tetraammin đồng(II) xanh tím hoàng gia.',
      en: 'Excess NH₃ displaces H₂O on Cu²⁺ forming intense deep blue-violet [Cu(NH₃)₄]²⁺.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'CuSO4', volumeMl: 30, molarity: 0.35 }],
    suggestedAddition: { reagentId: 'NH3', volumeMl: 35, molarity: 2.5 },
  },
  {
    id: 'fecl3_kscn_complex',
    tier: 'advanced',
    title: { vi: 'Phức chất [Fe(SCN)]²⁺ đỏ máu', en: 'Blood-Red [Fe(SCN)]²⁺ Complex' },
    summary: {
      vi: 'Ion Fe³⁺ vàng nhạt gặp KSCN tạo ngay phức sắt(III) thioxianat màu đỏ máu đậm.',
      en: 'Trace Fe³⁺ reacts immediately with SCN⁻ yielding intense blood-red [Fe(SCN)]²⁺.',
    },
    vessel: 'test_tube',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'FeCl3', volumeMl: 25, molarity: 0.2 }],
    suggestedAddition: { reagentId: 'KSCN', volumeMl: 15, molarity: 0.4 },
  },
  {
    id: 'cu_agno3_plating',
    tier: 'advanced',
    title: { vi: 'Cu + AgNO₃ (Kết tinh bạc bám)', en: 'Cu + AgNO₃ (Silver Crystals)' },
    summary: {
      vi: 'Đồng đẩy bạc khỏi AgNO₃: tinh thể bạc trắng sáng kết tinh, dung dịch hóa xanh lam Cu²⁺.',
      en: 'Copper displaces silver, coating crystals of Ag while turning solution blue.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'AgNO3', volumeMl: 40, molarity: 0.4 }],
    suggestedAddition: { reagentId: 'Cu', grams: 1.2 },
  },
  {
    id: 'fe_cuso4_displacement',
    tier: 'advanced',
    title: { vi: 'Fe + CuSO₄ (Đẩy đồng kết tinh)', en: 'Fe + CuSO₄ Displacement' },
    summary: {
      vi: 'Đinh sắt đẩy đồng khỏi dung dịch xanh Cu²⁺ tạo lớp đồng đỏ bám và dung dịch lục nhạt Fe²⁺.',
      en: 'Iron displaces Cu²⁺ yielding plated reddish copper and pale green FeSO₄.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'CuSO4', volumeMl: 40, molarity: 0.35 }],
    suggestedAddition: { reagentId: 'Fe', grams: 1.5 },
  },
  // Wave 1 Basic & Intermediate Presets
  {
    id: 'neutralization_hcl_naoh',
    tier: 'basic',
    title: { vi: 'Trung hòa HCl + NaOH', en: 'HCl + NaOH Neutralization' },
    summary: {
      vi: 'Tỏa nhiệt (ΔH = −57.3 kJ/mol), đổi màu Xanh Bromothymol vàng → xanh lục → xanh lam.',
      en: 'Exothermic (−57.3 kJ/mol) shift from yellow through green to blue with Bromothymol Blue.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'bromothymol_blue',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'HCl', volumeMl: 30, molarity: 1.0 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 30, molarity: 1.0 },
  },
  {
    id: 'precip_agcl',
    tier: 'basic',
    title: { vi: 'Kết tủa trắng AgCl', en: 'White AgCl Precipitate' },
    summary: {
      vi: 'AgNO₃ + NaCl → AgCl↓ trắng lắng đáy bình, dung dịch trở nên đục.',
      en: 'AgNO₃ + NaCl → AgCl↓ white curd precipitate settling at the bottom.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'AgNO3', volumeMl: 30, molarity: 0.25 }],
    suggestedAddition: { reagentId: 'NaCl', volumeMl: 20, molarity: 0.5 },
  },
  {
    id: 'precip_cuoh2',
    tier: 'basic',
    title: { vi: 'Kết tủa xanh Cu(OH)₂', en: 'Blue Cu(OH)₂ Precipitate' },
    summary: {
      vi: 'CuSO₄ xanh lam gặp NaOH tạo kết tủa xanh ngọc Cu(OH)₂↓ rất rõ mắt.',
      en: 'Sky-blue CuSO₄ reacts with NaOH to precipitate bright cyan-blue Cu(OH)₂↓.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'CuSO4', volumeMl: 35, molarity: 0.35 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 25, molarity: 1.0 },
  },
  {
    id: 'gas_co2_carbonate',
    tier: 'basic',
    title: { vi: 'Sủi khí CO₂ (Na₂CO₃ + HCl)', en: 'CO₂ Fizz (Na₂CO₃ + HCl)' },
    summary: {
      vi: 'Cột bọt khí CO₂ thoát lên mạnh khi nhỏ acid vào dung dịch Na₂CO₃.',
      en: 'Brisk CO₂ effervescence rising as acid reacts with sodium carbonate.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'phenolphthalein',
    initialTempC: 25,
    useGasCollection: true,
    baseAdditions: [{ reagentId: 'Na2CO3', volumeMl: 35, molarity: 0.5 }],
    suggestedAddition: { reagentId: 'HCl', volumeMl: 35, molarity: 1.0 },
  },
  {
    id: 'gas_h2_zinc',
    tier: 'basic',
    title: { vi: 'Sủi khí H₂ (Zn + HCl)', en: 'H₂ Evolution (Zn + HCl)' },
    summary: {
      vi: 'Kẽm tan dần trong acid, bọt H₂ nổi dày đặc và tỏa nhiệt mạnh (ΔH = −153.9 kJ/mol).',
      en: 'Zinc dissolves vigorously in acid, evolving H₂ gas and heating the flask.',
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
      vi: 'Tinh thể amoni nitrat tan trong nước hút nhiệt làm nhiệt kế tụt dưới 15 °C.',
      en: 'Dissolving ammonium nitrate absorbs heat and drops the temperature significantly.',
    },
    vessel: 'beaker',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'H2O', volumeMl: 60 }],
    suggestedAddition: { reagentId: 'NH4NO3', grams: 16 },
  },
  {
    id: 'amphoteric_aloh3',
    tier: 'intermediate',
    title: { vi: 'Kết tủa lưỡng tính Al(OH)₃ tan kiềm dư', en: 'Amphoteric Al(OH)₃ Dissolution' },
    summary: {
      vi: 'Nhỏ lần 1 (~25 mL NaOH) tạo keo trắng Al(OH)₃↓; dư kiềm kết tủa tan tạo [Al(OH)₄]⁻.',
      en: 'First dose precipitates Al(OH)₃↓; excess NaOH redissolves it into clear aluminate.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'AlCl3', volumeMl: 30, molarity: 0.3 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 27, molarity: 1.0 },
  },
  {
    id: 'precip_feoh3',
    tier: 'intermediate',
    title: { vi: 'Kết tủa nâu đỏ Fe(OH)₃', en: 'Reddish-Brown Fe(OH)₃' },
    summary: {
      vi: 'Ion Fe³⁺ vàng hổ phách kết hợp OH⁻ tạo kết tủa nâu đỏ đậm Fe(OH)₃↓.',
      en: 'Amber Fe³⁺ precipitates into dense reddish-brown Fe(OH)₃↓ upon adding base.',
    },
    vessel: 'round_flask',
    dispenser: 'pipette',
    indicator: 'none',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'FeCl3', volumeMl: 35, molarity: 0.25 }],
    suggestedAddition: { reagentId: 'NaOH', volumeMl: 26, molarity: 1.0 },
  },
  {
    id: 'vinegar_soda_endothermic',
    tier: 'intermediate',
    title: { vi: 'Giấm + Baking Soda (Sủi khí thu nhiệt)', en: 'Vinegar + Baking Soda' },
    summary: {
      vi: 'CH₃COOH + NaHCO₃ → CH₃COONa + CO₂↑ + H₂O, sủi bọt nhanh và mát bình.',
      en: 'Rapid CO₂ fizzing accompanied by endothermic cooling from acetic acid + bicarbonate.',
    },
    vessel: 'round_flask',
    dispenser: 'pipette',
    indicator: 'universal',
    initialTempC: 25,
    baseAdditions: [{ reagentId: 'CH3COOH', volumeMl: 45, molarity: 1.0 }],
    suggestedAddition: { reagentId: 'NaHCO3', grams: 3.0 },
  },
  {
    id: 'limestone_acid',
    tier: 'intermediate',
    title: { vi: 'Đá vôi CaCO₃ tan trong HCl', en: 'Limestone CaCO₃ + HCl' },
    summary: {
      vi: 'Đá vôi không tan ban đầu bị ăn mòn và sủi bọt khí CO₂ liên tục cho đến khi tan hết.',
      en: 'Insoluble chalky CaCO₃ dissolves in acid while evolving steady CO₂ bubbles.',
    },
    vessel: 'erlenmeyer',
    dispenser: 'buret',
    indicator: 'methyl_orange',
    initialTempC: 25,
    baseAdditions: [
      { reagentId: 'H2O', volumeMl: 35 },
      { reagentId: 'CaCO3', grams: 2.0 },
    ],
    suggestedAddition: { reagentId: 'HCl', volumeMl: 40, molarity: 1.0 },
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
    oxidationSteps: [],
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

export function evaluateSafetyAlerts(state: VesselState): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const no2Mol = state.gasMoles.NO2 ?? 0;
  const noMol = state.gasMoles.NO ?? 0;
  const h2Mol = state.gasMoles.H2 ?? 0;
  const hMol = state.moles.H ?? 0;
  const ohMol = state.moles.OH ?? 0;
  const nh3Mol = state.moles.NH3 ?? 0;
  const maxHNO3 = state.maxNitricMolarity ?? 0;

  if (no2Mol > 1e-4 || noMol > 1e-4) {
    alerts.push({
      code: 'TOXIC_NO2',
      severity: 'danger',
      title: { vi: '⚠ Khí độc NO₂ nâu đỏ', en: '⚠ Toxic Brown NO₂ Gas' },
      guidance: {
        vi: 'Thực hiện trong tủ hút kín (fume cupboard), dẫn khí qua ống thu / bẫy kiềm loãng. Tránh hít phải.',
        en: 'Conduct inside a fume cupboard with gas absorption trap. Avoid inhalation.',
      },
      source: 'RSC Education',
    });
  }

  if (maxHNO3 >= 6.0 && (state.moles.NO3 ?? 0) > 1e-4) {
    alerts.push({
      code: 'CONC_HNO3',
      severity: 'danger',
      title: { vi: '⚠ HNO₃ đặc ăn mòn & oxi hóa mạnh', en: '⚠ Conc. HNO₃ Corrosive Oxidizer' },
      guidance: {
        vi: 'Bắt buộc đeo kính bảo hộ, găng tay kháng hóa chất; tránh tiếp xúc da và chất hữu cơ dễ cháy.',
        en: 'Eye protection and chemical gloves required; keep away from organic combustibles.',
      },
      source: 'RSC Education',
    });
  } else if (hMol / Math.max(0.01, state.volumeMl / 1000) > 1.0 || ohMol / Math.max(0.01, state.volumeMl / 1000) > 1.0) {
    alerts.push({
      code: 'CORROSIVE_PH',
      severity: 'caution',
      title: { vi: '▲ Dung dịch acid/kiềm ăn mòn', en: '▲ Corrosive Acid/Alkali' },
      guidance: {
        vi: 'Đeo kính bảo hộ khi rót và tránh để bắn vào mắt hoặc da.',
        en: 'Wear splash goggles and avoid skin or eye contact.',
      },
      source: 'RSC Education',
    });
  }

  if (h2Mol > 1e-4) {
    alerts.push({
      code: 'FLAMMABLE_H2',
      severity: 'caution',
      title: { vi: '▲ Khí H₂ dễ cháy', en: '▲ Flammable H₂ Gas' },
      guidance: {
        vi: 'Tránh xa ngọn lửa đèn cồn khi lượng H₂ thoát ra lớn.',
        en: 'Keep open flames away when evolving large volumes of H₂.',
      },
      source: 'Chem LibreTexts',
    });
  }

  if (nh3Mol > 0.02) {
    alerts.push({
      code: 'IRRITANT_NH3',
      severity: 'caution',
      title: { vi: '▲ Hơi NH₃ kích ứng', en: '▲ Irritant NH₃ Vapor' },
      guidance: {
        vi: 'Làm việc nơi thông thoáng hoặc tủ hút để hạn chế hơi amoniac cay mắt.',
        en: 'Work in a well-ventilated area or fume hood.',
      },
      source: 'RSC Education',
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
  } else if (al3 > 1e-5) {
    pH = 4.2;
  }
  pH = Math.max(0.2, Math.min(13.8, pH));

  let precipitateTotalG = 0;
  let precipitateHex = '#F1F5F9';
  let maxPrecipG = 0;
  let dominantPrecipitate: string | null = null;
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
      }
    }
  }

  // Authentic solution color priority (Complexes > Colored ions > Indicator)
  let baseHex = '#CBE8F8';
  let colorLabel: BilingualText = { vi: 'Trong suốt / Không màu', en: 'Clear / Colorless' };

  if (feScn > 1e-5) {
    const intensity = Math.min(1, feScn / volL / 0.08);
    baseHex = lerpHex('#DC2626', '#7F1D1D', 0.35 + intensity * 0.65);
    colorLabel = { vi: 'Đỏ máu (phức [Fe(SCN)]²⁺)', en: 'Blood red ([Fe(SCN)]²⁺ complex)' };
  } else if (cuComplex > 1e-5) {
    const intensity = Math.min(1, cuComplex / volL / 0.12);
    baseHex = lerpHex('#2563EB', '#1E1B8B', 0.4 + intensity * 0.6);
    colorLabel = { vi: 'Xanh tím đậm ([Cu(NH₃)₄]²⁺)', en: 'Royal blue ([Cu(NH₃)₄]²⁺)' };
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
  }

  const indHex = computeIndicatorHex(pH, state.indicator);
  let solutionHex = indHex && feScn <= 1e-5 && cuComplex <= 1e-5 ? indHex : baseHex;
  if (indHex && feScn <= 1e-5 && cuComplex <= 1e-5) {
    colorLabel =
      pH < 5.5
        ? { vi: 'Màu chỉ thị vùng Acid', en: 'Indicator · Acidic hue' }
        : pH > 8.2
          ? { vi: 'Màu chỉ thị vùng Base', en: 'Indicator · Alkaline hue' }
          : { vi: 'Màu chỉ thị vùng Trung tính', en: 'Indicator · Neutral hue' };
  }

  const turbidity = Math.min(0.88, precipitateTotalG / 1.4);
  if (dominantPrecipitate && precipitateTotalG > 0.05 && state.indicator === 'none' && feScn <= 1e-5 && cuComplex <= 1e-5) {
    solutionHex = lerpHex(solutionHex, precipitateHex, Math.min(0.62, turbidity * 0.68));
    colorLabel = {
      vi: `Đục · Kết tủa ${dominantPrecipitate}`,
      en: `Cloudy · ${dominantPrecipitate} precipitate`,
    };
  }

  const gasTotalMol = Object.values(state.gasMoles).reduce((s, v) => s + v, 0);
  const gasTotalMl = gasTotalMol * GAS_MOLAR_VOL_ML_25C;
  const no2Mol = state.gasMoles.NO2 ?? 0;
  const noMol = state.gasMoles.NO ?? 0;
  const no2Intensity = Math.min(1, (no2Mol + noMol * 0.55) / 0.025);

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
      } else if (k === 'NO2') {
        activeGasFormula = 'NO₂';
        activeGasHex = '#9A3412';
      } else if (k === 'NO') {
        activeGasFormula = 'NO → NO₂';
        activeGasHex = '#B45309';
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
    unreactedMetalG,
    unreactedMetalHex,
    platedMetalG,
    platedMetalHex,
    gasTotalMl,
    activeGasFormula,
    activeGasHex,
    no2Intensity,
    thermalState,
    safetyAlerts: evaluateSafetyAlerts(state),
    oxidationSteps: state.oxidationSteps,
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
    const g = Math.max(0.1, opts.grams ?? def.defaultGrams ?? 1.0);
    const n = g / def.molarMass;
    if (def.id === 'NaHCO3') {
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
      // Metals & insoluble solids: Zn, Mg, Fe, Cu, CaCO3, FeO, Fe2O3
      addMol(next.solids, def.id, n);
    }
    return;
  }

  const vol = Math.max(0, opts.volumeMl ?? def.defaultVolMl ?? 25);
  const M = Math.max(0.01, opts.molarity ?? def.defaultMolarity ?? 0.5);
  next.volumeMl += vol;
  const n = (vol / 1000) * M;
  switch (def.id) {
    case 'H2O':
      break;
    case 'HCl':
      addMol(next.moles, 'H', n);
      addMol(next.moles, 'Cl', n);
      break;
    case 'H2SO4':
      addMol(next.moles, 'H', 2 * n);
      addMol(next.moles, 'SO4', n);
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
  const oxSteps: OxidationStep[] = [];

  const pushEvent = (ev: ReactionEvent) => {
    events.push(ev);
    totalEnthalpyKj += ev.enthalpyKj;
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

  // 1. Iron oxide dissolution (Fe2O3: non-redox acid-oxide; FeO: redox with HNO3 or acid-oxide)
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
          en: 'Fe₂O₃ dissolves into amber Fe³⁺ with no redox gas since iron is already +3.',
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
              en: 'FeO is oxidized by concentrated HNO₃ to Fe³⁺, releasing toxic brown NO₂ fumes.',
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
              en: 'Colorless NO evolves and rapidly oxidizes to brown NO₂ in air.',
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
          description: {
            vi: 'Oxit sắt(II) tan tạo dung dịch Fe²⁺ xanh lục nhạt.',
            en: 'FeO dissolves into pale green Fe²⁺.',
          },
          enthalpyKj: -42 * rx,
          gasProducedMl: 0,
          precipitateDeltaG: -rx * SOLID_SPECS.FeO.molarMass,
          sourceRef: 'Chem LibreTexts',
        });
      }
    }
  }

  // 2. Redox: Fe2+ (FeSO4) + HNO3 (+ H2SO4) -> Fe3+ + NO / NO2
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
          description: {
            vi: 'Fe²⁺ bị oxi hóa mạnh thành Fe³⁺ (dung dịch chuyển vàng nâu) và thoát khói nâu đỏ NO₂.',
            en: 'Fe²⁺ is oxidized to amber Fe³⁺ while releasing brown NO₂ fumes.',
          },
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
          description: {
            vi: 'Fe²⁺ (lục nhạt) bị oxi hóa thành Fe³⁺ (vàng nâu); khí NO thoát ra gặp không khí hóa nâu NO₂.',
            en: 'Pale green Fe²⁺ oxidizes to amber Fe³⁺; evolved NO turns brown NO₂ in air.',
          },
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

  // 3. Redox: Cu + HNO3 (conc -> NO2, dil -> NO)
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
          description: {
            vi: 'Đồng tan nhanh tạo dung dịch xanh lam và cột khói độc NO₂ màu nâu đỏ dày đặc.',
            en: 'Copper dissolves rapidly into blue Cu(NO₃)₂ releasing dense toxic brown NO₂ fumes.',
          },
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
          description: {
            vi: 'Tạo Cu(NO₃)₂ xanh lam và khí NO không màu hóa nâu nhẹ ngoài không khí.',
            en: 'Forms blue Cu(NO₃)₂ and NO gas oxidizing gently to NO₂ in air.',
          },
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
  }

  // 4. Metal Displacement (Electrochemical series)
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
        description: {
          vi: 'Tinh thể bạc trắng sáng kết tinh bám, dung dịch chuyển xanh lam do tạo Cu²⁺.',
          en: 'Silver needle crystals plate out as the solution turns blue from Cu²⁺.',
        },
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
        description: {
          vi: 'Sắt đẩy đồng tạo lớp tinh thể đồng đỏ bám và dung dịch chuyển sang lục nhạt Fe²⁺.',
          en: 'Iron displaces copper crystals and shifts solution color from blue to pale green.',
        },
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
      description: {
        vi: 'Trung hòa acid mạnh – base mạnh, tỏa nhiệt rõ rệt.',
        en: 'Strong acid–base neutralization releasing heat.',
      },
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
      description: { vi: 'Acid yếu bị trung hòa tạo dung dịch đệm / muối axetat.', en: 'Weak acid neutralized into acetate buffer / salt.' },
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

  // 6. Complexation: [Fe(SCN)]2+ blood red & [Cu(NH3)4]2+ royal blue
  if ((next.moles.Fe3 ?? 0) > 1e-7 && (next.moles.SCN ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Fe3, next.moles.SCN);
    addMol(next.moles, 'Fe3', -rx);
    addMol(next.moles, 'SCN', -rx);
    addMol(next.moles, 'FeSCN', rx);
    pushEvent({
      id: 'complex_fescn',
      equation: 'Fe³⁺(aq) + SCN⁻(aq) ⇌ [Fe(SCN)]²⁺(aq)',
      kind: 'complexation',
      description: {
        vi: 'Hình thành phức chất sắt(III) thioxianat [Fe(SCN)]²⁺ màu đỏ máu đặc trưng.',
        en: 'Forms the intensely blood-red iron(III) thiocyanate complex [Fe(SCN)]²⁺.',
      },
      enthalpyKj: -6.3 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
      sourceRef: 'Chem LibreTexts',
    });
  }

  if ((next.moles.Cu2 ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.moles.Cu2, next.moles.NH3 / 4);
    if (rx > 1e-7) {
      addMol(next.moles, 'Cu2', -rx);
      addMol(next.moles, 'NH3', -4 * rx);
      addMol(next.moles, 'CuNH34', rx);
      pushEvent({
        id: 'complex_cunh34',
        equation: '[Cu(H₂O)₆]²⁺ + 4NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 6H₂O',
        kind: 'complexation',
        description: {
          vi: 'Phối tử NH₃ thế nước tạo phức [Cu(NH₃)₄]²⁺ màu xanh tím hoàng gia đậm.',
          en: 'NH₃ ligands displace H₂O forming deep royal blue [Cu(NH₃)₄]²⁺.',
        },
        enthalpyKj: -42.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: 0,
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // Excess NH3 also redissolves Cu(OH)2 precipitate into [Cu(NH3)4]2+
  if ((next.solids.CuOH2 ?? 0) > 1e-7 && (next.moles.NH3 ?? 0) > 1e-7) {
    const rx = Math.min(next.solids.CuOH2, next.moles.NH3 / 4);
    if (rx > 1e-7) {
      addMol(next.solids, 'CuOH2', -rx);
      addMol(next.moles, 'NH3', -4 * rx);
      addMol(next.moles, 'CuNH34', rx);
      addMol(next.moles, 'OH', 2 * rx);
      pushEvent({
        id: 'dissolve_cuoh2_nh3',
        equation: 'Cu(OH)₂(s) + 4NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 2OH⁻',
        kind: 'complexation',
        description: {
          vi: 'Kết tủa xanh ngọc tan trong NH₃ dư tạo phức xanh tím đậm.',
          en: 'Cu(OH)₂ precipitate dissolves in excess NH₃ forming royal blue complex.',
        },
        enthalpyKj: -18.0 * rx,
        gasProducedMl: 0,
        precipitateDeltaG: -rx * SOLID_SPECS.CuOH2.molarMass,
        sourceRef: 'Chem LibreTexts',
      });
    }
  }

  // 7. Carbonate/Bicarbonate CO2 & CaCO3 + H+
  if ((next.moles.CO3 ?? 0) > 1e-7 && (next.moles.H ?? 0) > 1e-7) {
    const full = Math.min(next.moles.CO3, next.moles.H / 2);
    if (full > 1e-7) {
      addMol(next.moles, 'CO3', -full);
      addMol(next.moles, 'H', -2 * full);
      addMol(next.gasMoles, 'CO2', full);
      pushEvent({
        id: 'co3_gas',
        equation: 'CO₃²⁻ + 2H⁺ → CO₂↑ + H₂O',
        kind: 'gas',
        description: { vi: 'Cacbonat phản ứng với acid giải phóng khí CO₂ sủi bọt.', en: 'Carbonate reacts with acid evolving CO₂ bubbles.' },
        enthalpyKj: -18.5 * full,
        gasProducedMl: full * GAS_MOLAR_VOL_ML_25C,
        gasFormula: 'CO₂',
        gasHex: '#F8FAFC',
        precipitateDeltaG: 0,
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
      description: { vi: 'Bọt khí CO₂ thoát ra khi hiđrocacbonat gặp acid.', en: 'CO₂ bubbles form as bicarbonate meets strong acid.' },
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
      description: { vi: 'Đá vôi tan dần và sủi bọt khí CO₂ liên tục.', en: 'Solid CaCO₃ dissolves steadily releasing CO₂ bubbles.' },
      enthalpyKj: -15.2 * rx,
      gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
      gasFormula: 'CO₂',
      gasHex: '#F8FAFC',
      precipitateDeltaG: -rx * SOLID_SPECS.CaCO3.molarMass,
      precipitateFormula: 'CaCO₃',
    });
  }

  // 8. Metals (Mg, Zn, Fe) + non-oxidizing acid -> H2↑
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
      description: { vi: 'Magie tan nhanh, sủi khí H₂ mạnh và tỏa nhiều nhiệt.', en: 'Magnesium reacts rapidly releasing H₂ gas and significant heat.' },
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
      description: { vi: 'Kẽm phản ứng acid sinh khí H₂ và tỏa nhiệt rõ.', en: 'Zinc dissolves in acid evolving H₂ bubbles exothermically.' },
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
    if ((next.moles.NO3 ?? 0) > 1e-7 && (next.maxNitricMolarity ?? 0) > 0) {
      const rx = Math.min(next.solids.Fe, next.moles.H / 4, next.moles.NO3);
      if (rx > 1e-7) {
        addMol(next.solids, 'Fe', -rx);
        addMol(next.moles, 'H', -4 * rx);
        addMol(next.moles, 'NO3', -rx);
        addMol(next.moles, 'Fe3', rx);
        addMol(next.gasMoles, isConcHNO3 ? 'NO2' : 'NO', rx);
        pushEvent({
          id: 'fe_hno3',
          equation: isConcHNO3
            ? 'Fe(s) + 6HNO₃(đặc) → Fe(NO₃)₃ + 3NO₂↑ + 3H₂O'
            : 'Fe(s) + 4HNO₃(loãng) → Fe(NO₃)₃ + NO↑ + 2H₂O',
          kind: 'redox',
          description: {
            vi: 'Sắt bị oxi hóa lên Fe³⁺ vàng nâu và giải phóng khí oxit nitơ.',
            en: 'Iron oxidizes to amber Fe³⁺ evolving nitrogen oxide gas.',
          },
          enthalpyKj: -290 * rx,
          gasProducedMl: rx * GAS_MOLAR_VOL_ML_25C,
          gasFormula: isConcHNO3 ? 'NO₂' : 'NO → NO₂',
          gasHex: isConcHNO3 ? '#9A3412' : '#B45309',
          precipitateDeltaG: 0,
          oxidationSteps: [
            { element: 'Fe', from: '0', to: '+3', role: 'oxidized', electrons: 3 },
            { element: 'N', from: '+5', to: isConcHNO3 ? '+4' : '+2', role: 'reduced', electrons: isConcHNO3 ? 1 : 3 },
          ],
          sourceRef: 'Chem LibreTexts',
        });
      }
    } else {
      const rx = Math.min(next.solids.Fe, next.moles.H / 2);
      if (rx > 1e-7) {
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

  // 9. Precipitation reactions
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
    });
  };

  precipCheck('Ag', 1, 'Cl', 1, 'AgCl', 'Ag⁺ + Cl⁻ → AgCl↓', 'Tạo kết tủa trắng AgCl lắng đáy.', 'White AgCl precipitate settles at the bottom.', -65.5);
  precipCheck('Ba2', 1, 'SO4', 1, 'BaSO4', 'Ba²⁺ + SO₄²⁻ → BaSO₄↓', 'Tạo kết tủa trắng mịn BaSO₄.', 'Dense white BaSO₄ precipitate forms.', -19.5);
  precipCheck('Ca2', 1, 'CO3', 1, 'CaCO3', 'Ca²⁺ + CO₃²⁻ → CaCO₃↓', 'Tạo kết tủa trắng đục CaCO₃.', 'Milky white CaCO₃ precipitate forms.', 12.6);
  precipCheck('Cu2', 1, 'OH', 2, 'CuOH2', 'Cu²⁺ + 2OH⁻ → Cu(OH)₂↓', 'Tạo kết tủa xanh ngọc Cu(OH)₂.', 'Bright blue Cu(OH)₂ precipitate forms.', -38.4);
  precipCheck('Fe3', 1, 'OH', 3, 'FeOH3', 'Fe³⁺ + 3OH⁻ → Fe(OH)₃↓', 'Tạo kết tủa nâu đỏ Fe(OH)₃.', 'Reddish-brown Fe(OH)₃ precipitate forms.', -45.2);
  precipCheck('Al3', 1, 'OH', 3, 'AlOH3', 'Al³⁺ + 3OH⁻ → Al(OH)₃↓', 'Tạo kết tủa keo trắng Al(OH)₃.', 'Gelatinous white Al(OH)₃ precipitate forms.', -29.0);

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
      description: {
        vi: 'Kết tủa lưỡng tính Al(OH)₃ tan dần trong kiềm dư tạo dung dịch trong suốt.',
        en: 'Amphoteric Al(OH)₃ redissolves in excess hydroxide forming a clear solution.',
      },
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
      description: { vi: `Acid hòa tan kết tủa ${SOLID_SPECS[solidKey].formula}.`, en: `Acid dissolves the ${SOLID_SPECS[solidKey].formula} precipitate.` },
      enthalpyKj: -34.0 * rx,
      gasProducedMl: 0,
      precipitateDeltaG: -rx * SOLID_SPECS[solidKey].molarMass,
      precipitateFormula: SOLID_SPECS[solidKey].formula,
    });
  };
  dissolveInAcid('CuOH2', 2, 'Cu2', 'Cu(OH)₂(s) + 2H⁺ → Cu²⁺ + 2H₂O');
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

  if (events.length === 0) {
    const hasFe3NoGas = (next.moles.Fe3 ?? 0) > 1e-5 && (next.moles.NO3 ?? 0) > 1e-5;
    events.push({
      id: 'no_reaction',
      equation: incomingLabel,
      kind: 'none',
      description: hasFe3NoGas
        ? {
            vi: 'Không xảy ra phản ứng oxi hóa–khử: Sắt đã ở số oxi hóa cực đại +3 (Fe³⁺) nên HNO₃ không thể oxi hóa thêm.',
            en: 'No redox reaction occurs: Iron is already at its maximum +3 oxidation state.',
          }
        : {
            vi: 'Không xảy ra phản ứng hóa học rõ rệt (chỉ trộn/pha loãng các ion).',
            en: 'No visible chemical reaction occurs (physical mixing/dilution only).',
          },
      enthalpyKj: 0,
      gasProducedMl: 0,
      precipitateDeltaG: 0,
      sourceRef: hasFe3NoGas ? 'Chem LibreTexts' : undefined,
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
    metrics: computeVesselMetrics(next),
  };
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
    oxidationSteps: [...(current.oxidationSteps ?? [])],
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

/**
 * Adds a staged batch of 2–5 reagents simultaneously into the vessel and solves the entire mixture in one shot.
 */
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
    oxidationSteps: [...(current.oxidationSteps ?? [])],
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
