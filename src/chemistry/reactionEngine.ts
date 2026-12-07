import {
  classifyCompound,
  computeCompoundPh,
  detectFunctionalGroupsFromFormula,
  formatPlainToSubscript,
  normalizeFormulaPlain,
  parseFormulaElements,
  type CompoundClassification,
  type FunctionalGroupHit,
  type PhAnalysisResult,
} from './compoundAnalytics';
import { getElementBySymbol } from './elements';

export interface ReactionCatalogItem {
  id: number;
  groupId: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
  groupTitleVi: string;
  nameVi: string;
  nameEn: string;
  generalForm: string;
  exampleRaw: string;
  exampleDisplay: string;
  conditions: string;
  applicationsVi: string[];
}

export const REACTION_GROUP_META: Array<{
  id: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
  titleVi: string;
  accentColor: string;
}> = [
  { id: 'I', titleVi: 'I · Phản ứng theo kiểu biến đổi chất', accentColor: '#2563EB' },
  { id: 'II', titleVi: 'II · Phản ứng theo bản chất điện tử', accentColor: '#16A34A' },
  { id: 'III', titleVi: 'III · Phản ứng theo năng lượng', accentColor: '#EA580C' },
  { id: 'IV', titleVi: 'IV · Phản ứng trong dung dịch', accentColor: '#7C3AED' },
  { id: 'V', titleVi: 'V · Phản ứng hữu cơ', accentColor: '#0891B2' },
  { id: 'VI', titleVi: 'VI · Một số phản ứng đặc biệt khác', accentColor: '#DB2777' },
];

export const REACTION_TYPES_CATALOG: ReactionCatalogItem[] = [
  // Group I
  {
    id: 1,
    groupId: 'I',
    groupTitleVi: 'Phản ứng theo kiểu biến đổi chất',
    nameVi: 'Phản ứng hóa hợp',
    nameEn: 'Combination',
    generalForm: 'A + B → AB',
    exampleRaw: 'H2 + O2 -> H2O',
    exampleDisplay: '2H₂ + O₂ → 2H₂O',
    conditions: 't°, xúc tác (Pt, Ni, ...)',
    applicationsVi: ['Tổng hợp NH₃, H₂SO₄, H₂O ...', 'Sản xuất vật liệu, dược phẩm'],
  },
  {
    id: 2,
    groupId: 'I',
    groupTitleVi: 'Phản ứng theo kiểu biến đổi chất',
    nameVi: 'Phản ứng phân hủy',
    nameEn: 'Decomposition',
    generalForm: 'AB → A + B',
    exampleRaw: 'CaCO3 -> CaO + CO2',
    exampleDisplay: 'CaCO₃ →(t°) CaO + CO₂↑',
    conditions: 'Nhiệt độ cao (Δ)',
    applicationsVi: ['Nung đá vôi sản xuất xi măng', 'Điện phân nước, nhiệt phân KClO₃ ...'],
  },
  {
    id: 3,
    groupId: 'I',
    groupTitleVi: 'Phản ứng theo kiểu biến đổi chất',
    nameVi: 'Phản ứng thế',
    nameEn: 'Single displacement',
    generalForm: 'A + BC → AC + B',
    exampleRaw: 'Zn + HCl -> ZnCl2 + H2',
    exampleDisplay: 'Zn + 2HCl → ZnCl₂ + H₂↑',
    conditions: '–',
    applicationsVi: ['Điều chế kim loại, hiđro', 'Mạ điện, tẩy rửa, xử lý bề mặt'],
  },
  {
    id: 4,
    groupId: 'I',
    groupTitleVi: 'Phản ứng theo kiểu biến đổi chất',
    nameVi: 'Phản ứng trao đổi',
    nameEn: 'Double displacement',
    generalForm: 'AB + CD → AD + CB',
    exampleRaw: 'AgNO3 + NaCl -> AgCl + NaNO3',
    exampleDisplay: 'AgNO₃ + NaCl → AgCl↓ + NaNO₃',
    conditions: '–',
    applicationsVi: ['Tạo kết tủa, điều chế muối', 'Xử lý nước, phân tích định tính'],
  },
  // Group II
  {
    id: 5,
    groupId: 'II',
    groupTitleVi: 'Phản ứng theo bản chất điện tử',
    nameVi: 'Phản ứng oxi hóa – khử',
    nameEn: 'Redox',
    generalForm: 'Có sự truyền electron (Chất khử cho e⁻ · Chất oxi hóa nhận e⁻)',
    exampleRaw: 'Fe + CuSO4 -> FeSO4 + Cu',
    exampleDisplay: 'Fe + CuSO₄ → FeSO₄ + Cu',
    conditions: '–',
    applicationsVi: ['Pin, ắc quy, mạ điện', 'Đốt nhiên liệu, ăn mòn & sản xuất kim loại'],
  },
  // Group III
  {
    id: 6,
    groupId: 'III',
    groupTitleVi: 'Phản ứng theo năng lượng',
    nameVi: 'Phản ứng tỏa nhiệt',
    nameEn: 'Exothermic',
    generalForm: 'Giải phóng nhiệt (Q > 0, ΔH° < 0)',
    exampleRaw: 'CH4 + O2 -> CO2 + H2O',
    exampleDisplay: 'CH₄ + 2O₂ → CO₂ + 2H₂O + Q',
    conditions: 'Khơi mào / t°',
    applicationsVi: ['Đốt nhiên liệu, sưởi ấm', 'Nấu ăn, sản xuất xi măng, thép'],
  },
  {
    id: 7,
    groupId: 'III',
    groupTitleVi: 'Phản ứng theo năng lượng',
    nameVi: 'Phản ứng thu nhiệt',
    nameEn: 'Endothermic',
    generalForm: 'Hấp thụ nhiệt (Q < 0, ΔH° > 0)',
    exampleRaw: 'CaCO3 -> CaO + CO2',
    exampleDisplay: 'CaCO₃ →(t°) CaO + CO₂↑',
    conditions: 'Nhiệt độ cao (Δ)',
    applicationsVi: ['Nung vôi, sản xuất vật liệu', 'Quang hợp ở thực vật'],
  },
  // Group IV
  {
    id: 8,
    groupId: 'IV',
    groupTitleVi: 'Phản ứng trong dung dịch',
    nameVi: 'Phản ứng trung hòa',
    nameEn: 'Neutralization',
    generalForm: 'Axit + Bazơ → Muối + Nước',
    exampleRaw: 'HCl + NaOH -> NaCl + H2O',
    exampleDisplay: 'HCl + NaOH → NaCl + H₂O',
    conditions: '–',
    applicationsVi: ['Xử lý pH trong công nghiệp', 'Thuốc kháng axit dạ dày'],
  },
  {
    id: 9,
    groupId: 'IV',
    groupTitleVi: 'Phản ứng trong dung dịch',
    nameVi: 'Phản ứng tạo kết tủa',
    nameEn: 'Precipitation',
    generalForm: 'Tạo chất rắn không tan (↓)',
    exampleRaw: 'BaCl2 + Na2SO4 -> BaSO4 + NaCl',
    exampleDisplay: 'BaCl₂ + Na₂SO₄ → BaSO₄↓ + 2NaCl',
    conditions: '–',
    applicationsVi: ['Nhận biết ion trong phòng thí nghiệm', 'Lọc nước, xử lý nước thải'],
  },
  {
    id: 10,
    groupId: 'IV',
    groupTitleVi: 'Phản ứng trong dung dịch',
    nameVi: 'Phản ứng tạo khí',
    nameEn: 'Gas evolution',
    generalForm: 'Tạo khí (↑) thoát ra',
    exampleRaw: 'Na2CO3 + HCl -> NaCl + H2O + CO2',
    exampleDisplay: 'Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂↑',
    conditions: '–',
    applicationsVi: ['Sản xuất CO₂, H₂, Cl₂ ...', 'Dùng trong nấu ăn, bình chữa cháy'],
  },
  {
    id: 11,
    groupId: 'IV',
    groupTitleVi: 'Phản ứng trong dung dịch',
    nameVi: 'Phản ứng oxi hóa – khử trong dd',
    nameEn: 'Solution Redox',
    generalForm: 'Có sự truyền e⁻ qua ion trong dung dịch',
    exampleRaw: 'FeCl2 + Cl2 -> FeCl3',
    exampleDisplay: '2FeCl₂ + Cl₂ → 2FeCl₃  (2Fe²⁺ + Cl₂ → 2Fe³⁺ + 2Cl⁻)',
    conditions: '–',
    applicationsVi: ['Khử trùng nước, xử lý môi trường', 'Phân tích hóa học chuẩn độ'],
  },
  // Group V
  {
    id: 12,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng cộng',
    nameEn: 'Addition',
    generalForm: 'Cắt đứt liên kết π, thêm nhóm vào',
    exampleRaw: 'C2H4 + H2 -> C2H6',
    exampleDisplay: 'CH₂=CH₂ + H₂ → CH₃–CH₃',
    conditions: 'Ni, t°',
    applicationsVi: ['Sản xuất nhựa, rượu, axit ...', 'Hiđro hóa dầu thực vật'],
  },
  {
    id: 13,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng thế hữu cơ',
    nameEn: 'Organic Substitution',
    generalForm: 'Thay thế nguyên tử / nhóm nguyên tử',
    exampleRaw: 'CH4 + Cl2 -> CH3Cl + HCl',
    exampleDisplay: 'CH₄ + Cl₂ →(ánh sáng) CH₃Cl + HCl',
    conditions: 'Ánh sáng UV',
    applicationsVi: ['Sản xuất chất làm lạnh, nhựa PVC', 'Tổng hợp hữu cơ'],
  },
  {
    id: 14,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng tách',
    nameEn: 'Elimination',
    generalForm: 'Loại bỏ nhóm, tạo liên kết đôi hoặc vòng',
    exampleRaw: 'C2H5OH -> C2H4 + H2O',
    exampleDisplay: 'CH₃–CH₂OH →(t°) CH₂=CH₂ + H₂O',
    conditions: 'H₂SO₄ đặc, 170°C',
    applicationsVi: ['Điều chế anken, ankin', 'Sản xuất hóa chất trung gian'],
  },
  {
    id: 15,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng este hóa',
    nameEn: 'Esterification',
    generalForm: 'Axit + Ancol ⇌ Este + Nước',
    exampleRaw: 'CH3COOH + C2H5OH -> CH3COOC2H5 + H2O',
    exampleDisplay: 'CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O',
    conditions: 'H₂SO₄ đặc, t° (đun nóng)',
    applicationsVi: ['Sản xuất hương liệu, mỹ phẩm', 'Dung môi công nghiệp'],
  },
  {
    id: 16,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng trùng hợp',
    nameEn: 'Polymerization',
    generalForm: 'n Monome → (–Monome–)ₙ',
    exampleRaw: 'C2H4 + C2H4 -> C4H8',
    exampleDisplay: 'n CH₂=CH₂ →(xt, t°, p) (–CH₂–CH₂–)ₙ',
    conditions: 'Xúc tác, t°, áp suất',
    applicationsVi: ['Sản xuất nhựa PE, PVC, cao su ...', 'Vật liệu xây dựng, bao bì'],
  },
  {
    id: 17,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng trùng ngưng',
    nameEn: 'Condensation polymer.',
    generalForm: 'Nhiều phân tử nhỏ → Polime + H₂O / khí nhỏ',
    exampleRaw: 'CH3COOH + C2H5OH -> CH3COOC2H5 + H2O',
    exampleDisplay: 'n H₂N–(CH₂)₆–NH₂ + n HOOC–(CH₂)₄–COOH → Nilon-6,6 + 2n H₂O',
    conditions: 't°',
    applicationsVi: ['Sản xuất nilon-6,6, tơ polyester ...', 'Dệt may, sợi tổng hợp'],
  },
  {
    id: 18,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng thủy phân',
    nameEn: 'Hydrolysis',
    generalForm: 'Phân tử + H₂O → sản phẩm',
    exampleRaw: 'CH3COOC2H5 + H2O -> CH3COOH + C2H5OH',
    exampleDisplay: 'CH₃COOC₂H₅ + H₂O ⇌(H⁺/OH⁻, t°) CH₃COOH + C₂H₅OH',
    conditions: 'H⁺ hoặc OH⁻, t°',
    applicationsVi: ['Thủy phân este trong tự nhiên', 'Sản xuất xà phòng, đường, axit'],
  },
  {
    id: 19,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng oxy hóa hữu cơ',
    nameEn: 'Organic Oxidation',
    generalForm: 'Chất hữu cơ + [O] / O₂ → sản phẩm',
    exampleRaw: 'C2H5OH + O2 -> CH3COOH + H2O',
    exampleDisplay: 'CH₃CH₂OH + O₂ →(men giấm) CH₃COOH + H₂O',
    conditions: 'Men, t° / xt',
    applicationsVi: ['Sản xuất axit axetic, axit citric', 'Chuyển hóa năng lượng trong cơ thể'],
  },
  {
    id: 20,
    groupId: 'V',
    groupTitleVi: 'Phản ứng hữu cơ',
    nameVi: 'Phản ứng khử hữu cơ',
    nameEn: 'Organic Reduction',
    generalForm: 'Chất hữu cơ + [H] / H₂ → sản phẩm',
    exampleRaw: 'C3H6O + H2 -> C3H8O',
    exampleDisplay: 'CH₃COCH₃ + H₂ →(Ni, t°) CH₃CH(OH)CH₃',
    conditions: 'Ni, t°',
    applicationsVi: ['Sản xuất rượu, hợp chất hữu cơ', 'Tổng hợp dược phẩm'],
  },
  // Group VI
  {
    id: 21,
    groupId: 'VI',
    groupTitleVi: 'Một số phản ứng đặc biệt khác',
    nameVi: 'Phản ứng nhiệt nhôm',
    nameEn: 'Thermite',
    generalForm: 'Kim loại oxit + Al → Kim loại + Al₂O₃ + Q',
    exampleRaw: 'Fe2O3 + Al -> Fe + Al2O3',
    exampleDisplay: 'Fe₂O₃ + 2Al → 2Fe + Al₂O₃ + Q',
    conditions: 'Nhiệt độ cao',
    applicationsVi: ['Hàn đường ray, chế tạo thiết bị', 'Tạo nhiệt lớn cho phản ứng khó xảy ra'],
  },
  {
    id: 22,
    groupId: 'VI',
    groupTitleVi: 'Một số phản ứng đặc biệt khác',
    nameVi: 'Phản ứng quang hóa',
    nameEn: 'Photochemical',
    generalForm: 'Ánh sáng kích thích phản ứng',
    exampleRaw: 'H2 + Cl2 -> HCl',
    exampleDisplay: 'H₂ + Cl₂ →(ánh sáng) 2HCl  (Cl₂ → 2Cl•)',
    conditions: 'Ánh sáng UV',
    applicationsVi: ['Tổng hợp vitamin D, tầng O₃', 'Phản ứng trong khí quyển'],
  },
  {
    id: 23,
    groupId: 'VI',
    groupTitleVi: 'Một số phản ứng đặc biệt khác',
    nameVi: 'Phản ứng điện phân',
    nameEn: 'Electrolysis',
    generalForm: 'Dùng dòng điện một chiều để gây phản ứng',
    exampleRaw: 'NaCl + H2O -> NaOH + Cl2 + H2',
    exampleDisplay: '2NaCl + 2H₂O →(điện phân dd có màng ngăn) 2NaOH + Cl₂↑ + H₂↑',
    conditions: 'Dòng điện (đpdd / đpnc)',
    applicationsVi: ['Điều chế kim loại (Al, Na, Mg ...)', 'Sản xuất Cl₂, H₂, NaOH'],
  },
];

export const REACTION_LAB_GUIDES = {
  symbols: [
    { symbol: '→', meaning: 'Xảy ra phản ứng một chiều' },
    { symbol: '⇌', meaning: 'Phản ứng thuận nghịch' },
    { symbol: '↑', meaning: 'Sản phẩm là chất khí thoát ra' },
    { symbol: '↓', meaning: 'Sản phẩm kết tủa không tan' },
    { symbol: 'Δ hoặc t°', meaning: 'Cần đun nóng / gia nhiệt' },
  ],
  conditions: [
    { token: 'xt,', meaning: 'Xúc tác (MnO₂, Fe, Ni, H₂SO₄ đặc...)' },
    { token: 't°', meaning: 'Nhiệt độ phản ứng' },
    { token: 'p', meaning: 'Áp suất cao' },
    { token: 'Ánh sáng, UV', meaning: 'Chiếu sáng kích thích gốc tự do' },
    { token: 'H⁺ / OH⁻', meaning: 'Môi trường axit hoặc bazơ' },
  ],
  kinetics: [
    'Nồng độ các chất phản ứng (tăng nồng độ → tăng tần suất va chạm hiệu quả)',
    'Nhiệt độ (tăng nhiệt độ → tăng động năng & số phân tử vượt năng lượng hoạt hoá Eₐ)',
    'Áp suất (đối với chất khí)',
    'Diện tích bề mặt tiếp xúc của chất rắn',
    'Chất xúc tác (giảm năng lượng hoạt hoá Eₐ, không bị tiêu hao sau phản ứng)',
  ],
  safety: [
    'Đeo kính bảo hộ, găng tay và khẩu trang khi thao tác hoá chất',
    'Tuyệt đối không nếm hoặc ngửi trực tiếp hoá chất',
    'Thực hiện phản ứng sinh khí độc (Cl₂, SO₂, H₂S, NO₂) trong tủ hút',
    'Thu gom và xử lý chất thải hoá học đúng quy định phòng thí nghiệm',
  ],
};

// =========================================================================
// STANDARD ENTHALPY OF FORMATION ΔfH°298 (kJ/mol) — Verified reference values
// =========================================================================

const ENTHALPY_FORMATION_KJ_MOL: Record<string, number> = {
  // Single elements in standard state = 0
  H2: 0,
  O2: 0,
  N2: 0,
  Cl2: 0,
  Br2: 0,
  I2: 0,
  C: 0,
  S: 0,
  P: 0,
  Fe: 0,
  Al: 0,
  Zn: 0,
  Cu: 0,
  Na: 0,
  K: 0,
  Ca: 0,
  Mg: 0,
  Ba: 0,
  Ag: 0,
  Mn: 0,
  // Common inorganic gases & liquids
  H2O: -285.83, // liquid standard
  CO2: -393.51,
  CO: -110.53,
  SO2: -296.83,
  SO3: -395.72,
  NH3: -45.9,
  NO: 91.29,
  NO2: 33.18,
  N2O: 82.05,
  H2S: -20.6,
  H2O2: -187.78,
  // Acids
  HCl: -167.16, // aqueous
  HNO3: -207.36,
  H2SO4: -909.27,
  H3PO4: -1288.34,
  HF: -332.63,
  // Bases & Hydroxides
  NaOH: -469.15,
  KOH: -482.37,
  'Ca(OH)2': -986.09,
  'Ba(OH)2': -944.7,
  'Al(OH)3': -1276.0,
  'Cu(OH)2': -449.8,
  'Fe(OH)3': -823.0,
  // Oxides
  CaO: -635.09,
  MgO: -601.6,
  BaO: -548.0,
  Na2O: -414.2,
  K2O: -361.5,
  Al2O3: -1675.7,
  Fe2O3: -824.2,
  Fe3O4: -1118.4,
  FeO: -272.0,
  CuO: -157.3,
  ZnO: -350.5,
  P2O5: -1492.0,
  SiO2: -910.7,
  MnO2: -520.03,
  // Salts & Minerals
  NaCl: -407.27,
  KCl: -419.53,
  KClO3: -397.73,
  CaCO3: -1206.92,
  Na2CO3: -1130.7,
  NaHCO3: -950.81,
  CaCl2: -795.4,
  BaCl2: -871.95,
  BaSO4: -1473.2,
  Na2SO4: -1387.1,
  CuSO4: -844.5,
  FeSO4: -998.0,
  ZnSO4: -1063.1,
  AgNO3: -101.8,
  AgCl: -127.01,
  NaNO3: -447.48,
  NH4Cl: -314.43,
  NH4NO3: -365.56,
  Ca3: -4120.8,
  'Ca3(PO4)2': -4120.8,
  FeS2: -178.2,
  ZnCl2: -488.2,
  FeCl2: -423.4,
  FeCl3: -504.4,
  MnCl2: -555.05,
  KMnO4: -837.2,
  // Organics
  CH4: -74.87,
  C2H6: -84.0,
  C2H4: 52.47,
  C2H2: 227.4,
  C3H8: -103.8,
  C6H6: 49.04,
  CH3Cl: -81.9,
  C2H5OH: -277.69,
  CH3OH: -238.4,
  CH3COOH: -484.5,
  CH3COOC2H5: -479.0,
  C6H12O6: -1273.3,
  C3H6O: -248.1, // acetone
  C3H8O: -318.0, // propan-2-ol
};

// =========================================================================
// EXACT BIGINT RATIONAL SOLVER FOR STOICHIOMETRIC BALANCING
// =========================================================================

interface Fraction {
  num: bigint;
  den: bigint;
}

function bigGcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

function bigLcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  return (a / bigGcd(a, b)) * b;
}

function frac(num: bigint, den: bigint = 1n): Fraction {
  if (den === 0n) throw new Error('Division by zero in chemical balancer');
  if (num === 0n) return { num: 0n, den: 1n };
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bigGcd(n, d);
  return { num: n / g, den: d / g };
}

const fAdd = (a: Fraction, b: Fraction) => frac(a.num * b.den + b.num * a.den, a.den * b.den);
const fSub = (a: Fraction, b: Fraction) => frac(a.num * b.den - b.num * a.den, a.den * b.den);
const fMul = (a: Fraction, b: Fraction) => frac(a.num * b.num, a.den * b.den);
const fDiv = (a: Fraction, b: Fraction) => frac(a.num * b.den, a.den * b.num);

function parseSideTerms(sideRaw: string): string[] {
  return sideRaw
    .split(/\s*\+\s*/)
    .map((t) =>
      normalizeFormulaPlain(
        t
          .replace(/^[0-9]+(?=[A-Za-z([])/, '') // strip any existing user coefficient like 2H2 or 3Ca(OH)2
          .trim()
      )
    )
    .filter(Boolean);
}

export interface BalancedSpecies {
  formulaPlain: string;
  formulaSubscript: string;
  coefficient: number;
  classification: CompoundClassification;
  functionalGroups: FunctionalGroupHit[];
  phInfo: PhAnalysisResult;
  enthalpyFormationKjMol: number | null;
}

export interface BalancedReactionResult {
  valid: boolean;
  errorVi?: string;
  arrowSymbol: '→' | '⇌';
  reactants: Array<{ formulaPlain: string; formulaSubscript: string; coefficient: number }>;
  products: Array<{ formulaPlain: string; formulaSubscript: string; coefficient: number }>;
  balancedStringSubscript: string;
  balancedStringPlain: string;
  isDependentFreeParams?: boolean;
}

export function balanceChemicalEquation(rawInput: string): BalancedReactionResult {
  const hasExplicitArrow = /\u21CC|\u21CB|⇌|<->|<=>|-->|->|=>|→/.test(rawInput);
  let normalizedEq = rawInput
    .replace(/\u21CC|\u21CB|⇌|<->|<=>/g, ' ⇌ ')
    .replace(/-->|->|=>|→/g, ' -> ');

  if (!hasExplicitArrow) {
    normalizedEq = /\s=\s/.test(normalizedEq)
      ? normalizedEq.replace(/\s+=\s+/g, ' -> ')
      : normalizedEq.replace(/=/g, ' -> ');
  }

  const cleaned = normalizedEq
    .replace(/\([^)]*\b(aq|s|l|g|dd)\b[^)]*\)/gi, '') // remove phase tags
    .replace(/[↑↓]/g, '')
    .trim();

  const isReversible = cleaned.includes('⇌');
  const arrowSymbol: '→' | '⇌' = isReversible ? '⇌' : '→';
  const splitParts = cleaned.split(isReversible ? '⇌' : '->');

  if (splitParts.length !== 2) {
    return {
      valid: false,
      errorVi: 'Vui lòng nhập đúng định dạng hai vế ngăn cách bởi "->", "=" hoặc "⇌" (VD: FeS2 + O2 -> Fe2O3 + SO2).',
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  const lhsTerms = parseSideTerms(splitParts[0]);
  const rhsTerms = parseSideTerms(splitParts[1]);

  if (lhsTerms.length === 0 || rhsTerms.length === 0) {
    return {
      valid: false,
      errorVi: 'Thiếu chất tham gia hoặc chất sản phẩm ở một trong hai vế.',
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  const lhsCounts = lhsTerms.map((t) => parseFormulaElements(t));
  const rhsCounts = rhsTerms.map((t) => parseFormulaElements(t));

  const lhsElements = new Set<string>();
  const rhsElements = new Set<string>();
  for (const c of lhsCounts) Object.keys(c).forEach((el) => lhsElements.add(el));
  for (const c of rhsCounts) Object.keys(c).forEach((el) => rhsElements.add(el));

  if (lhsElements.size === 0 || rhsElements.size === 0) {
    return {
      valid: false,
      errorVi: 'Không nhận diện được công thức hoá học hợp lệ.',
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  const missingInRhs = [...lhsElements].filter((el) => !rhsElements.has(el));
  const missingInLhs = [...rhsElements].filter((el) => !lhsElements.has(el));
  if (missingInRhs.length > 0 || missingInLhs.length > 0) {
    const msgs: string[] = [];
    if (missingInRhs.length > 0) msgs.push(`Vế phải thiếu nguyên tố: ${missingInRhs.join(', ')}`);
    if (missingInLhs.length > 0) msgs.push(`Vế trái thiếu nguyên tố: ${missingInLhs.join(', ')}`);
    return {
      valid: false,
      errorVi: `Bảo toàn nguyên tố không thoả mãn — ${msgs.join('; ')}.`,
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  const allElements = [...lhsElements];
  const nCols = lhsTerms.length + rhsTerms.length;
  const nRows = allElements.length;

  // Build matrix M where LHS > 0, RHS < 0
  const mat: Fraction[][] = Array.from({ length: nRows }, (_, r) => {
    const el = allElements[r];
    return Array.from({ length: nCols }, (_, c) => {
      if (c < lhsTerms.length) {
        return frac(BigInt(lhsCounts[c][el] ?? 0));
      }
      return frac(-BigInt(rhsCounts[c - lhsTerms.length][el] ?? 0));
    });
  });

  // Gaussian elimination to Reduced Row Echelon Form (RREF)
  const pivotCols: number[] = [];
  let row = 0;
  for (let col = 0; col < nCols && row < nRows; col++) {
    let sel = -1;
    for (let r = row; r < nRows; r++) {
      if (mat[r][col].num !== 0n) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [mat[row], mat[sel]] = [mat[sel], mat[row]];

    const piv = mat[row][col];
    for (let c = col; c < nCols; c++) {
      mat[row][c] = fDiv(mat[row][c], piv);
    }

    for (let r = 0; r < nRows; r++) {
      if (r !== row && mat[r][col].num !== 0n) {
        const factor = mat[r][col];
        for (let c = col; c < nCols; c++) {
          mat[r][c] = fSub(mat[r][c], fMul(factor, mat[row][c]));
        }
      }
    }
    pivotCols.push(col);
    row++;
  }

  const freeCols: number[] = [];
  for (let c = 0; c < nCols; c++) {
    if (!pivotCols.includes(c)) freeCols.push(c);
  }

  if (freeCols.length === 0) {
    return {
      valid: false,
      errorVi: 'Phương trình chỉ có nghiệm tầm thường (= 0), kiểm tra lại công thức các chất.',
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  // Construct nullspace basis vectors
  const basis: Fraction[][] = freeCols.map((fc) => {
    const vec: Fraction[] = Array.from({ length: nCols }, () => frac(0n));
    vec[fc] = frac(1n);
    for (let r = 0; r < pivotCols.length; r++) {
      const pc = pivotCols[r];
      vec[pc] = frac(-mat[r][fc].num, mat[r][fc].den);
    }
    return vec;
  });

  // Combine basis if freeCols > 1 to try positive combination, otherwise take basis[0]
  let solFrac: Fraction[] = basis[0];
  if (basis.length > 1) {
    const combined: Fraction[] = Array.from({ length: nCols }, (_, i) => {
      let acc = frac(0n);
      for (const b of basis) acc = fAdd(acc, b[i]);
      return acc;
    });
    if (combined.every((x) => x.num > 0n)) {
      solFrac = combined;
    }
  }

  // Convert fractions to minimal positive integers
  let lcmDen = 1n;
  for (const x of solFrac) lcmDen = bigLcm(lcmDen, x.den);
  let ints = solFrac.map((x) => x.num * (lcmDen / x.den));

  // Flip sign if all negative
  if (ints.every((v) => v < 0n)) {
    ints = ints.map((v) => -v);
  }

  // Check positivity
  if (ints.some((v) => v <= 0n)) {
    return {
      valid: false,
      errorVi:
        'Không tìm được bộ hệ số dương tối giản cho phản ứng này (kiểm tra lại chiều phản ứng hoặc thiếu chất).',
      arrowSymbol,
      reactants: [],
      products: [],
      balancedStringSubscript: '',
      balancedStringPlain: '',
    };
  }

  // Divide by overall GCD
  let gAll = 0n;
  for (const v of ints) {
    gAll = gAll === 0n ? v : bigGcd(gAll, v);
  }
  if (gAll > 1n) {
    ints = ints.map((v) => v / gAll);
  }

  const coeffs = ints.map((v) => Number(v));
  const reactants = lhsTerms.map((f, i) => ({
    formulaPlain: f,
    formulaSubscript: formatPlainToSubscript(f),
    coefficient: coeffs[i],
  }));
  const products = rhsTerms.map((f, i) => ({
    formulaPlain: f,
    formulaSubscript: formatPlainToSubscript(f),
    coefficient: coeffs[lhsTerms.length + i],
  }));

  const fmtTerm = (coeff: number, sym: string) => (coeff > 1 ? `${coeff}${sym}` : sym);
  const balancedStringSubscript = `${reactants
    .map((r) => fmtTerm(r.coefficient, r.formulaSubscript))
    .join(' + ')} ${arrowSymbol} ${products
    .map((p) => fmtTerm(p.coefficient, p.formulaSubscript))
    .join(' + ')}`;
  const balancedStringPlain = `${reactants
    .map((r) => fmtTerm(r.coefficient, r.formulaPlain))
    .join(' + ')} ${arrowSymbol === '⇌' ? '⇌' : '->'} ${products
    .map((p) => fmtTerm(p.coefficient, p.formulaPlain))
    .join(' + ')}`;

  return {
    valid: true,
    arrowSymbol,
    reactants,
    products,
    balancedStringSubscript,
    balancedStringPlain,
    isDependentFreeParams: freeCols.length > 1,
  };
}

// =========================================================================
// ENTHALPY, OXIDATION STATES, CLASSIFICATION & STRUCTURAL CHANGE ENGINE
// =========================================================================

export interface OxidationDetail {
  formulaSubscript: string;
  side: 'reactant' | 'product';
  states: Array<{ element: string; oxState: number; formatted: string }>;
}

export interface RedoxShiftSummary {
  isRedox: boolean;
  oxidizedElements: Array<{ element: string; from: number; to: number; role: 'Chất khử' }>;
  reducedElements: Array<{ element: string; from: number; to: number; role: 'Chất oxi hoá' }>;
  reducingAgents: string[];
  oxidizingAgents: string[];
  electronNoteVi: string;
}

export interface EnthalpyAnalysis {
  available: boolean;
  deltaHKjMol: number | null;
  qHeatKjMol: number | null;
  regime: 'exothermic' | 'endothermic' | 'thermoneutral' | 'unknown';
  regimeLabelVi: string;
  missingSpecies: string[];
  formulaLineVi: string;
}

export interface FullReactionAnalysis {
  balanced: BalancedReactionResult;
  reactantProfiles: BalancedSpecies[];
  productProfiles: BalancedSpecies[];
  matchedTypes: ReactionCatalogItem[];
  enthalpy: EnthalpyAnalysis;
  redox: RedoxShiftSummary;
  phTransition: {
    reactantsPhSummary: string;
    productsPhSummary: string;
    directionVi: string;
  };
  structuralChangeNotes: string[];
  recommendedConditionsVi: string;
}

function fmtOx(ox: number): string {
  if (ox === 0) return '0';
  return ox > 0 ? `+${ox}` : `${ox}`;
}

function toHillFormulaFromPlain(formulaPlain: string): string {
  const counts = parseFormulaElements(formulaPlain);
  const syms = Object.keys(counts);
  if (syms.length === 0) return formulaPlain;
  const ordered: string[] = [];
  if (counts.C) {
    ordered.push('C');
    if (counts.H) ordered.push('H');
  }
  ordered.push(...syms.filter((s) => !(counts.C && (s === 'C' || s === 'H'))).sort());
  return ordered.map((s) => (counts[s] > 1 ? `${s}${counts[s]}` : s)).join('');
}

function inferOxidationStates(formulaPlain: string): Record<string, number> {
  const counts = parseFormulaElements(formulaPlain);
  const syms = Object.keys(counts);
  const out: Record<string, number> = {};
  if (syms.length === 1) {
    out[syms[0]] = 0;
    return out;
  }

  const key = /[-=≡–]/.test(formulaPlain) ? toHillFormulaFromPlain(formulaPlain) : formulaPlain;

  // Known tricky exceptions first
  if (key === 'FeS2') return { Fe: 2, S: -1 };
  if (key === 'H2O2') return { H: 1, O: -1 };
  if (key === 'Na2O2') return { Na: 1, O: -1 };
  if (key === 'Fe3O4') return { Fe: 8 / 3, O: -2 };
  if (key === 'CH4') return { C: -4, H: 1 };
  if (key === 'C2H6') return { C: -3, H: 1 };
  if (key === 'C2H4') return { C: -2, H: 1 };
  if (key === 'C2H2') return { C: -1, H: 1 };
  if (key === 'C6H6') return { C: -1, H: 1 };
  if (key === 'C2H5OH' || key === 'C2H6O') return { C: -2, H: 1, O: -2 };
  if (key === 'CH3COOH' || key === 'C2H4O2') return { C: 0, H: 1, O: -2 };
  if (key === 'CH3COOC2H5' || key === 'C4H8O2') return { C: -1, H: 1, O: -2 };
  if (key === 'CH3Cl') return { C: -2, H: 1, Cl: -1 };

  const fixedRules: Record<string, number> = {
    Li: 1,
    Na: 1,
    K: 1,
    Rb: 1,
    Cs: 1,
    Ag: 1,
    Be: 2,
    Mg: 2,
    Ca: 2,
    Sr: 2,
    Ba: 2,
    Zn: 2,
    Al: 3,
    F: -1,
    O: -2,
    H: 1,
  };

  let assignedSum = 0;
  const unknowns: string[] = [];

  const METAL_HYDRIDE_PARTNERS = new Set(['Li', 'Na', 'K', 'Rb', 'Cs', 'Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Al']);
  for (const s of syms) {
    if (fixedRules[s] !== undefined) {
      // Only treat H as -1 in true metal hydrides (NaH, CaH2, LiAlH4), never in H2O or HF
      const partner = syms.find((x) => x !== 'H') ?? '';
      if (s === 'H' && syms.length === 2 && METAL_HYDRIDE_PARTNERS.has(partner)) {
        out[s] = -1;
      } else {
        out[s] = fixedRules[s];
      }
      assignedSum += out[s] * counts[s];
    } else if (['Cl', 'Br', 'I'].includes(s) && !syms.includes('O')) {
      out[s] = -1;
      assignedSum += -1 * counts[s];
    } else {
      unknowns.push(s);
    }
  }

  // If 1 unknown remains, solve charge balance = 0
  if (unknowns.length === 1) {
    const u = unknowns[0];
    out[u] = Number((-assignedSum / counts[u]).toFixed(2));
  } else if (unknowns.length === 2) {
    // Common metal + anion like CuSO4, FeSO4, KMnO4, AgNO3, FeCl2
    // If O present and sulfate/nitrate/carbonate/phosphate:
    if (formulaPlain.includes('SO4')) {
      out.S = 6;
      assignedSum += 6 * counts.S;
      const other = unknowns.find((u) => u !== 'S')!;
      out[other] = Number((-assignedSum / counts[other]).toFixed(2));
    } else if (formulaPlain.includes('NO3')) {
      out.N = 5;
      assignedSum += 5 * counts.N;
      const other = unknowns.find((u) => u !== 'N')!;
      out[other] = Number((-assignedSum / counts[other]).toFixed(2));
    } else if (formulaPlain.includes('CO3')) {
      out.C = 4;
      assignedSum += 4 * counts.C;
      const other = unknowns.find((u) => u !== 'C')!;
      out[other] = Number((-assignedSum / counts[other]).toFixed(2));
    }
  }

  return out;
}

function analyzeRedox(
  reactants: BalancedReactionResult['reactants'],
  products: BalancedReactionResult['products']
): RedoxShiftSummary {
  const lhsOxByEl = new Map<string, Array<{ formula: string; ox: number; atoms: number }>>();
  const rhsOxByEl = new Map<string, Array<{ formula: string; ox: number; atoms: number }>>();

  for (const r of reactants) {
    const counts = parseFormulaElements(r.formulaPlain);
    const st = inferOxidationStates(r.formulaPlain);
    for (const [el, ox] of Object.entries(st)) {
      const list = lhsOxByEl.get(el) ?? [];
      list.push({ formula: r.formulaSubscript, ox, atoms: r.coefficient * (counts[el] ?? 1) });
      lhsOxByEl.set(el, list);
    }
  }
  for (const p of products) {
    const counts = parseFormulaElements(p.formulaPlain);
    const st = inferOxidationStates(p.formulaPlain);
    for (const [el, ox] of Object.entries(st)) {
      const list = rhsOxByEl.get(el) ?? [];
      list.push({ formula: p.formulaSubscript, ox, atoms: p.coefficient * (counts[el] ?? 1) });
      rhsOxByEl.set(el, list);
    }
  }

  const oxidizedElements: RedoxShiftSummary['oxidizedElements'] = [];
  const reducedElements: RedoxShiftSummary['reducedElements'] = [];
  const reducingAgents = new Set<string>();
  const oxidizingAgents = new Set<string>();

  for (const [el, lhsList] of lhsOxByEl.entries()) {
    const rhsList = rhsOxByEl.get(el);
    if (!rhsList) continue;
    const totalLAtoms = lhsList.reduce((acc, x) => acc + x.atoms, 0) || 1;
    const totalRAtoms = rhsList.reduce((acc, x) => acc + x.atoms, 0) || 1;
    const avgL = lhsList.reduce((acc, x) => acc + x.ox * x.atoms, 0) / totalLAtoms;
    const avgR = rhsList.reduce((acc, x) => acc + x.ox * x.atoms, 0) / totalRAtoms;

    const uniqueL = new Set(lhsList.map((x) => x.ox));
    const isDisprop = uniqueL.size === 1 && rhsList.some((r) => r.ox > avgL + 1e-3) && rhsList.some((r) => r.ox < avgL - 1e-3);

    if (avgR > avgL + 1e-3 || isDisprop) {
      const minL = Math.min(...lhsList.map((x) => x.ox));
      const fromEntry = lhsList.find((x) => Math.abs(x.ox - minL) < 1e-3) ?? lhsList[0];
      const toVal = rhsList.find((x) => x.ox > minL + 1e-3)?.ox ?? avgR;
      oxidizedElements.push({ element: el, from: minL, to: Number(toVal.toFixed(2)), role: 'Chất khử' });
      reducingAgents.add(fromEntry.formula);
    }
    if (avgR < avgL - 1e-3 || isDisprop) {
      const maxL = Math.max(...lhsList.map((x) => x.ox));
      const fromEntry = lhsList.find((x) => Math.abs(x.ox - maxL) < 1e-3) ?? lhsList[0];
      const toVal = rhsList.find((x) => x.ox < maxL - 1e-3)?.ox ?? avgR;
      reducedElements.push({ element: el, from: maxL, to: Number(toVal.toFixed(2)), role: 'Chất oxi hoá' });
      oxidizingAgents.add(fromEntry.formula);
    }
  }

  const rSet = new Set(reactants.map((r) => toHillFormulaFromPlain(r.formulaPlain)));
  const pSet = new Set(products.map((p) => toHillFormulaFromPlain(p.formulaPlain)));
  const isAcylProtonExchange =
    (rSet.has('C4H8O2') && rSet.has('H2O') && pSet.has('C2H4O2') && pSet.has('C2H6O')) ||
    (rSet.has('C2H4O2') && rSet.has('C2H6O') && pSet.has('C4H8O2') && pSet.has('H2O'));

  const isRedox = !isAcylProtonExchange && oxidizedElements.length > 0 && reducedElements.length > 0;
  const electronNoteVi = isRedox
    ? `Có sự dịch chuyển electron: ${oxidizedElements
        .map((o) => `${o.element}(${fmtOx(o.from)} → ${fmtOx(o.to)}) nhường e⁻`)
        .join(', ')} và ${reducedElements
        .map((r) => `${r.element}(${fmtOx(r.from)} → ${fmtOx(r.to)}) nhận e⁻`)
        .join(', ')}.`
    : 'Không có sự thay đổi số oxi hoá ở tất cả các nguyên tố (Không phải phản ứng oxi hoá – khử).';

  return {
    isRedox,
    oxidizedElements: isRedox ? oxidizedElements : [],
    reducedElements: isRedox ? reducedElements : [],
    reducingAgents: isRedox ? [...reducingAgents] : [],
    oxidizingAgents: isRedox ? [...oxidizingAgents] : [],
    electronNoteVi,
  };
}

function computeEnthalpy(
  reactants: BalancedReactionResult['reactants'],
  products: BalancedReactionResult['products']
): EnthalpyAnalysis {
  const missing: string[] = [];
  let sumProd = 0;
  let sumReact = 0;

  const lookupH = (plain: string): number | null => {
    if (ENTHALPY_FORMATION_KJ_MOL[plain] !== undefined) return ENTHALPY_FORMATION_KJ_MOL[plain];
    const stripped = plain.replace(/[-=≡–]/g, '');
    if (ENTHALPY_FORMATION_KJ_MOL[stripped] !== undefined) return ENTHALPY_FORMATION_KJ_MOL[stripped];
    const hill = toHillFormulaFromPlain(plain);
    if (ENTHALPY_FORMATION_KJ_MOL[hill] !== undefined) return ENTHALPY_FORMATION_KJ_MOL[hill];
    // Single element in standard state
    const counts = parseFormulaElements(plain);
    const syms = Object.keys(counts);
    if (syms.length === 1) {
      const el = getElementBySymbol(syms[0]);
      if (el.atomicNumber > 0) return 0;
    }
    return null;
  };

  for (const r of reactants) {
    const h = lookupH(r.formulaPlain);
    if (h === null) missing.push(r.formulaSubscript);
    else sumReact += r.coefficient * h;
  }
  for (const p of products) {
    const h = lookupH(p.formulaPlain);
    if (h === null) missing.push(p.formulaSubscript);
    else sumProd += p.coefficient * h;
  }

  if (missing.length > 0) {
    return {
      available: false,
      deltaHKjMol: null,
      qHeatKjMol: null,
      regime: 'unknown',
      regimeLabelVi: `Thiếu ΔfH° chuẩn cho: ${missing.join(', ')}`,
      missingSpecies: missing,
      formulaLineVi: 'ΔrH°₂₉₈ = Σ ν_sản phẩm · ΔfH°(SP) − Σ ν_tham gia · ΔfH°(TG)',
    };
  }

  const deltaH = Number((sumProd - sumReact).toFixed(2));
  const qHeat = Number((-deltaH).toFixed(2));
  const regime: EnthalpyAnalysis['regime'] =
    deltaH < -5 ? 'exothermic' : deltaH > 5 ? 'endothermic' : 'thermoneutral';

  const regimeLabelVi =
    regime === 'exothermic'
      ? `Phản ứng TOẢ NHIỆT (ΔH° = ${deltaH} kJ/mol < 0 · Giải phóng nhiệt Q = +${qHeat} kJ)`
      : regime === 'endothermic'
        ? `Phản ứng THU NHIỆT (ΔH° = +${deltaH} kJ/mol > 0 · Hấp thụ nhiệt Q = ${qHeat} kJ)`
        : `Biến thiên năng lượng xấp xỉ cân bằng (ΔH° = ${deltaH} kJ/mol)`;

  return {
    available: true,
    deltaHKjMol: deltaH,
    qHeatKjMol: qHeat,
    regime,
    regimeLabelVi,
    missingSpecies: [],
    formulaLineVi: `ΔrH°₂₉₈ = (${sumProd.toFixed(1)}) − (${sumReact.toFixed(1)}) = ${deltaH >= 0 ? '+' : ''}${deltaH} kJ/mol`,
  };
}

function classifyReactionFromCatalog(
  rawInput: string,
  reactantProfiles: BalancedSpecies[],
  productProfiles: BalancedSpecies[],
  enthalpy: EnthalpyAnalysis,
  redox: RedoxShiftSummary
): ReactionCatalogItem[] {
  const byId = (id: number) => REACTION_TYPES_CATALOG.find((x) => x.id === id)!;
  const matched: ReactionCatalogItem[] = [];
  const pushId = (id: number) => {
    const item = byId(id);
    if (item && !matched.some((x) => x.id === id)) matched.push(item);
  };

  const rCount = reactantProfiles.length;
  const pCount = productProfiles.length;
  const rPlains = reactantProfiles.map((x) => x.classification.formulaPlain);
  const pPlains = productProfiles.map((x) => x.classification.formulaPlain);
  const rCats = reactantProfiles.map((x) => x.classification.primaryCategory);
  const pCats = productProfiles.map((x) => x.classification.primaryCategory);
  const lowerRaw = rawInput.toLowerCase();

  // Group I: Transformation type
  const hasOrganicReactant = rCats.includes('organic');
  const hasOrganicProduct = pCats.includes('organic');

  if (rCount >= 2 && pCount === 1) {
    pushId(1); // Hóa hợp
    if (rPlains.includes('H2') && rCats.includes('organic')) pushId(12); // Cộng H2
  } else if (rCount === 1 && pCount >= 2) {
    pushId(2); // Phân hủy
    if (hasOrganicReactant && pPlains.includes('H2O')) pushId(14); // Tách H2O
  } else if (rCount === 2 && pCount === 2) {
    const rHasEl = rCats.includes('element');
    const pHasEl = pCats.includes('element');
    if (rHasEl && pHasEl) {
      if (hasOrganicReactant && hasOrganicProduct) {
        pushId(13); // Thế hữu cơ (CH4 + Cl2 -> CH3Cl + HCl)
      } else {
        pushId(3); // Thế vô cơ (A + BC -> AC + B)
      }
    } else if (!rHasEl && !pHasEl && !hasOrganicReactant) {
      pushId(4); // Trao đổi AB + CD -> AD + CB
    }
  }

  // Group II: Redox (skip pure esterification / hydrolysis proton-acyl exchange)
  const isEsterOrHydro =
    (rPlains.includes('CH3COOC2H5') && rPlains.includes('H2O')) ||
    (rPlains.includes('CH3COOH') && rPlains.includes('C2H5OH'));
  if (redox.isRedox && !isEsterOrHydro) {
    pushId(5);
    // Redox in solution?
    const inSolution =
      rCats.some((c) => c === 'acid' || c === 'base' || c === 'salt') &&
      !rPlains.includes('CaCO3') &&
      !rPlains.includes('Al2O3');
    if (inSolution && !rPlains.includes('O2')) {
      pushId(11);
    }
  }

  // Group III: Energy
  if (enthalpy.regime === 'exothermic') pushId(6);
  if (enthalpy.regime === 'endothermic') pushId(7);

  // Group IV: Solution reactions
  const hasAcid = rCats.includes('acid');
  const hasBaseOrHy = rCats.includes('base') || rCats.includes('hydroxide');
  if (hasAcid && hasBaseOrHy && pCats.includes('salt') && pPlains.includes('H2O')) {
    pushId(8); // Trung hòa
  }

  // Precipitation ↓: strictly aqueous solution reactions producing an insoluble salt or hydroxide (not gases, organic liquids, or thermite/roasting oxides)
  const isSolutionMix =
    rCount >= 2 &&
    !rPlains.includes('O2') &&
    !hasOrganicReactant &&
    rCats.every((c) => c === 'acid' || c === 'base' || c === 'hydroxide' || c === 'salt');
  const hasPrecipitate = productProfiles.some(
    (p) =>
      (p.classification.primaryCategory === 'salt' || p.classification.primaryCategory === 'hydroxide') &&
      (p.classification.solubilityVi.includes('Không tan') ||
        p.classification.solubilityVi.includes('Kết tủa'))
  );
  if (isSolutionMix && hasPrecipitate) {
    pushId(9); // Tạo kết tủa
  }

  // Gas evolution ↑
  const COMMON_GASES = new Set(['H2', 'O2', 'CO2', 'SO2', 'Cl2', 'H2S', 'NH3', 'NO', 'NO2', 'N2']);
  const createsGas = productProfiles.some(
    (p) => COMMON_GASES.has(p.classification.formulaPlain) && !rPlains.includes(p.classification.formulaPlain)
  );
  if (createsGas && rCats.some((c) => c === 'acid' || c === 'salt' || c === 'water')) {
    pushId(10); // Tạo khí
  }

  // Group V: Organic reactions
  if (hasOrganicReactant || hasOrganicProduct) {
    // Esterification: acid + alcohol -> ester + H2O
    const hasCooh = reactantProfiles.some((r) => r.functionalGroups.some((g) => g.id === 'carboxyl'));
    const hasAlcohol = reactantProfiles.some((r) => r.functionalGroups.some((g) => g.id === 'alcohol_oh'));
    const hasEsterProd = productProfiles.some((p) => p.functionalGroups.some((g) => g.id === 'ester'));
    if (hasCooh && hasAlcohol && hasEsterProd && pPlains.includes('H2O')) {
      pushId(15); // Este hóa
    }
    // Hydrolysis: ester + H2O -> acid + alcohol
    const hasEsterReact = reactantProfiles.some((r) => r.functionalGroups.some((g) => g.id === 'ester'));
    if (hasEsterReact && rPlains.includes('H2O')) {
      pushId(18); // Thủy phân
    }
    // Addition: alkene/alkyne/ketone + H2/Cl2/Br2/HCl -> 1 saturated product
    const hasUnsat = reactantProfiles.some((r) =>
      r.functionalGroups.some((g) => g.id === 'alkene' || g.id === 'alkyne')
    );
    if (hasUnsat && pCount === 1 && rCount === 2) {
      pushId(12); // Cộng
    }
    // Organic reduction with H2
    if (hasOrganicReactant && rPlains.includes('H2')) {
      pushId(20); // Khử hữu cơ
    }
    // Organic oxidation with O2
    if (hasOrganicReactant && rPlains.includes('O2')) {
      pushId(19); // Oxy hóa hữu cơ
    }
    // Organic substitution (CH4 + Cl2)
    if (rPlains.includes('CH4') && rPlains.includes('Cl2')) {
      pushId(13);
      pushId(22); // Quang hóa (ánh sáng UV)
    }
  }

  // Group VI: Special reactions
  if (rPlains.includes('Al') && rCats.includes('oxide_base') && pPlains.includes('Al2O3')) {
    pushId(21); // Nhiệt nhôm
  }
  if (
    (rPlains.includes('H2') && rPlains.includes('Cl2')) ||
    lowerRaw.includes('uv') ||
    lowerRaw.includes('ánh sáng')
  ) {
    pushId(22); // Quang hóa
  }
  if (
    (rPlains.includes('NaCl') && rPlains.includes('H2O') && pPlains.includes('NaOH')) ||
    lowerRaw.includes('điện phân') ||
    lowerRaw.includes('dpdd') ||
    lowerRaw.includes('đpnc')
  ) {
    pushId(23); // Điện phân
  }

  return matched;
}

function describeReactionPhShift(
  reactants: BalancedSpecies[],
  products: BalancedSpecies[]
): FullReactionAnalysis['phTransition'] {
  const summarizeSide = (items: BalancedSpecies[]): { text: string; avgPh: number | null } => {
    const validPhs: Array<{ name: string; ph: number }> = [];
    const parts = items.map((s) => {
      if (s.phInfo.ph !== null) {
        validPhs.push({ name: s.classification.formulaSubscript, ph: s.phInfo.ph });
        return `${s.classification.formulaSubscript}: pH ≈ ${s.phInfo.ph.toFixed(1)}`;
      }
      return `${s.classification.formulaSubscript}: (${s.phInfo.mediumLabelVi})`;
    });
    const avgPh =
      validPhs.length > 0
        ? Number((validPhs.reduce((a, b) => a + b.ph, 0) / validPhs.length).toFixed(2))
        : null;
    return { text: parts.join(' · '), avgPh };
  };

  const rSum = summarizeSide(reactants);
  const pSum = summarizeSide(products);

  let directionVi = 'Theo dõi bản chất axit – bazơ giữa chất đầu và sản phẩm.';
  const hasAcidR = reactants.some((x) => x.classification.primaryCategory === 'acid');
  const hasBaseR = reactants.some((x) => x.classification.primaryCategory === 'base');
  if (hasAcidR && hasBaseR) {
    directionVi = 'pH dung dịch tiến về vùng trung tính (pH ≈ 7,0 nếu vừa đủ H⁺ = OH⁻) nhờ phản ứng trung hoà.';
  } else if (rSum.avgPh !== null && pSum.avgPh !== null) {
    if (pSum.avgPh > rSum.avgPh + 0.5) {
      directionVi = `Độ pH có xu hướng TĂNG (${rSum.avgPh.toFixed(1)} → ${pSum.avgPh.toFixed(1)}) do tiêu thụ H⁺ hoặc sinh ra chất có tính bazơ.`;
    } else if (pSum.avgPh < rSum.avgPh - 0.5) {
      directionVi = `Độ pH có xu hướng GIẢM (${rSum.avgPh.toFixed(1)} → ${pSum.avgPh.toFixed(1)}) do sinh ra môi trường axit.`;
    } else {
      directionVi = 'pH thay đổi ít hoặc diễn ra ngoài pha dung dịch nước.';
    }
  }

  return {
    reactantsPhSummary: rSum.text,
    productsPhSummary: pSum.text,
    directionVi,
  };
}

function buildStructuralChangeNotes(
  reactantProfiles: BalancedSpecies[],
  productProfiles: BalancedSpecies[],
  matchedTypes: ReactionCatalogItem[],
  redox: RedoxShiftSummary
): string[] {
  const notes: string[] = [];
  const typeIds = new Set(matchedTypes.map((m) => m.id));

  if (typeIds.has(8)) {
    notes.push(
      'Cắt đứt liên kết phân cực H–X / phân li ion [:O–H]⁻ để hình thành phân tử H₂O cộng hoá trị bền vững (góc H–O–H = 104,5°).'
    );
  }
  if (typeIds.has(12)) {
    notes.push(
      'Đứt liên kết π kém bền trong C=C / C≡C / C=O (chuyển lai hoá từ sp²/sp về sp³ tứ diện) để tạo hai liên kết σ mới bền hơn.'
    );
  }
  if (typeIds.has(14)) {
    notes.push(
      'Tách nhóm –OH và H trên 2 nguyên tử C kề nhau, chuyển lai hoá C từ sp³ (tứ diện 109,5°) sang sp² (tam giác phẳng 120°) tạo liên kết π.'
    );
  }
  if (typeIds.has(15)) {
    notes.push(
      'Nhóm –OH của axit cacboxylic kết hợp với H của ancol tách ra H₂O; hình thành nhóm chức este –C(=O)–O– (mất khả năng tạo liên kết Hydrogen giữa các phân tử este).'
    );
  }
  if (typeIds.has(18)) {
    notes.push(
      'Phân tử nước tấn công vào cacbon mang nhóm C=O của este, cắt đứt liên kết C–O để tái tạo nhóm chức axit –COOH và ancol –OH.'
    );
  }
  if (typeIds.has(9)) {
    notes.push(
      'Các ion tự do trong dung dịch kết hợp vượt tích số tan tạo mạng tinh thể ion bền vững tách khỏi pha lỏng (↓).'
    );
  }
  if (typeIds.has(2)) {
    notes.push(
      'Năng lượng nhiệt phá vỡ mạng tinh thể / liên kết hoá học trong phân tử mẹ để sắp xếp lại thành các phân tử hoặc oxit nhỏ bền hơn ở nhiệt độ cao.'
    );
  }
  if (redox.isRedox) {
    notes.push(
      `Electron chuyển dời trực tiếp từ ${redox.reducingAgents.join(', ')} (tăng số oxi hoá) sang ${redox.oxidizingAgents.join(', ')} (giảm số oxi hoá), làm thay đổi bán kính ion và cấu trúc phối trí.`
    );
  }

  // Mention functional group transformation if any
  const rGroups = reactantProfiles.flatMap((r) => r.functionalGroups.map((g) => g.symbol));
  const pGroups = productProfiles.flatMap((p) => p.functionalGroups.map((g) => g.symbol));
  if (rGroups.length > 0 || pGroups.length > 0) {
    notes.push(
      `Chuyển hoá nhóm chức: [${rGroups.length > 0 ? rGroups.join(', ') : 'Không nhóm chức hữu cơ'}] → [${pGroups.length > 0 ? pGroups.join(', ') : 'Sản phẩm vô cơ / no'}].`
    );
  }

  if (notes.length === 0) {
    notes.push(
      'Các liên kết trong chất tham gia được phá vỡ có chọn lọc và tái tổ hợp nguyên tử theo đúng định luật bảo toàn khối lượng & điện tích để tạo sản phẩm mới bền hơn.'
    );
  }

  return notes;
}

export function analyzeReactionDeeply(rawInput: string, molarity = 0.1): FullReactionAnalysis | null {
  const balanced = balanceChemicalEquation(rawInput);
  if (!balanced.valid) {
    return {
      balanced,
      reactantProfiles: [],
      productProfiles: [],
      matchedTypes: [],
      enthalpy: {
        available: false,
        deltaHKjMol: null,
        qHeatKjMol: null,
        regime: 'unknown',
        regimeLabelVi: 'Chưa thể tính khi phương trình chưa hợp lệ',
        missingSpecies: [],
        formulaLineVi: '',
      },
      redox: {
        isRedox: false,
        oxidizedElements: [],
        reducedElements: [],
        reducingAgents: [],
        oxidizingAgents: [],
        electronNoteVi: '',
      },
      phTransition: {
        reactantsPhSummary: '—',
        productsPhSummary: '—',
        directionVi: '—',
      },
      structuralChangeNotes: [],
      recommendedConditionsVi: '—',
    };
  }

  const buildProfile = (item: {
    formulaPlain: string;
    formulaSubscript: string;
    coefficient: number;
  }): BalancedSpecies => {
    const classification = classifyCompound(item.formulaPlain);
    const functionalGroups = detectFunctionalGroupsFromFormula(item.formulaPlain);
    const phInfo = computeCompoundPh(item.formulaPlain, molarity);
    const enthalpyVal =
      ENTHALPY_FORMATION_KJ_MOL[item.formulaPlain] ??
      ENTHALPY_FORMATION_KJ_MOL[toHillFormulaFromPlain(item.formulaPlain)] ??
      (Object.keys(parseFormulaElements(item.formulaPlain)).length === 1 ? 0 : null);
    return {
      ...item,
      classification,
      functionalGroups,
      phInfo,
      enthalpyFormationKjMol: enthalpyVal,
    };
  };

  const reactantProfiles = balanced.reactants.map(buildProfile);
  const productProfiles = balanced.products.map(buildProfile);
  const enthalpy = computeEnthalpy(balanced.reactants, balanced.products);
  const redox = analyzeRedox(balanced.reactants, balanced.products);
  const matchedTypes = classifyReactionFromCatalog(
    rawInput,
    reactantProfiles,
    productProfiles,
    enthalpy,
    redox
  );
  const phTransition = describeReactionPhShift(reactantProfiles, productProfiles);
  const structuralChangeNotes = buildStructuralChangeNotes(
    reactantProfiles,
    productProfiles,
    matchedTypes,
    redox
  );

  const condList = matchedTypes
    .map((t) => t.conditions)
    .filter((c) => c && c !== '–');
  const recommendedConditionsVi =
    condList.length > 0 ? [...new Set(condList)].join(' · ') : 'Điều kiện thường (25°C, 1 atm)';

  return {
    balanced,
    reactantProfiles,
    productProfiles,
    matchedTypes,
    enthalpy,
    redox,
    phTransition,
    structuralChangeNotes,
    recommendedConditionsVi,
  };
}

export const CURATED_REACTION_PRESETS: Array<{
  title: string;
  equation: string;
  tag: string;
}> = [
  {
    title: 'Phản ứng Trung hoà Acid + Base',
    equation: 'HCl + NaOH -> NaCl + H2O',
    tag: 'Trung hoà · Toả nhiệt',
  },
  {
    title: 'Đốt cháy Quặng Pirit sắt (Redox khó)',
    equation: 'FeS2 + O2 -> Fe2O3 + SO2',
    tag: 'Oxi hoá – khử · Toả nhiệt',
  },
  {
    title: 'Điều chế khí Clo (Cân bằng oxi hoá – khử)',
    equation: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O',
    tag: 'Oxi hoá – khử · Tạo khí',
  },
  {
    title: 'Acid + Base tạo Muối photphat',
    equation: 'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O',
    tag: 'Trung hoà · Tạo kết tủa',
  },
  {
    title: 'Phản ứng Nhiệt nhôm (Thermite)',
    equation: 'Fe2O3 + Al -> Fe + Al2O3',
    tag: 'Nhiệt nhôm · Toả nhiệt cực lớn',
  },
  {
    title: 'Nhiệt phân Đá vôi (Thu nhiệt)',
    equation: 'CaCO3 -> CaO + CO2',
    tag: 'Phân huỷ · Thu nhiệt · Tạo khí',
  },
  {
    title: 'Phản ứng Este hoá thuận nghịch',
    equation: 'CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O',
    tag: 'Este hoá · Hữu cơ',
  },
  {
    title: 'Phản ứng Cộng hiđro hoá Anken',
    equation: 'C2H4 + H2 -> C2H6',
    tag: 'Cộng · Hữu cơ · Toả nhiệt',
  },
];
