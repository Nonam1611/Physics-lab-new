import { getElementBySymbol } from './elements';
import { toSubscriptNumber } from './formulaEngine';
import type { MoleculeData } from './types';

export type CompoundCategoryId =
  | 'acid'
  | 'base'
  | 'hydroxide'
  | 'oxide_acid'
  | 'oxide_base'
  | 'oxide_amphoteric'
  | 'oxide_neutral'
  | 'salt'
  | 'element'
  | 'water'
  | 'organic';

export interface CompoundClassification {
  formulaPlain: string;
  formulaSubscript: string;
  primaryCategory: CompoundCategoryId;
  categoryLabelVi: string;
  secondaryTags: string[];
  solubilityVi: string;
  electrolyteVi: string;
  structuralFeatureVi: string;
  typicalReactionsVi: string[];
}

export interface FunctionalGroupHit {
  id: string;
  nameVi: string;
  symbol: string;
  familyVi: string;
  countLabel: string;
  structurePropertyLink: string;
}

export interface PhAnalysisResult {
  formulaSubscript: string;
  molarity: number;
  applicable: boolean;
  ph: number | null;
  poh: number | null;
  hConcentration: number | null;
  ohConcentration: number | null;
  medium: 'acid' | 'neutral' | 'base' | 'insoluble' | 'non_aqueous';
  mediumLabelVi: string;
  litmusColorVi: string;
  phenolphthaleinColorVi: string;
  explanationVi: string;
}

export interface DiagramAtomNode {
  id: string;
  symbol: string;
  x: number;
  y: number;
  chargeLabel?: string;
  lonePairs?: number;
  color: string;
}

export interface DiagramBondEdge {
  from: string;
  to: string;
  order: 1 | 2 | 3;
  isDative?: boolean;
  aromatic?: boolean;
}

export interface IonicBlockSpec {
  role: 'cation' | 'anion';
  coefficient: number;
  chargeText: string;
  bracketLabel: string;
  nodes: DiagramAtomNode[];
  bonds: DiagramBondEdge[];
  width: number;
  height: number;
}

export interface CompoundStructuralDiagram {
  formulaSubscript: string;
  bondingType: 'ionic' | 'covalent' | 'metallic_or_atomic';
  bondingLabelVi: string;
  linearFormulaText: string;
  ionicNotationText?: string;
  structuralNotes: string[];
  ionicBlocks?: IonicBlockSpec[];
  covalentNodes?: DiagramAtomNode[];
  covalentBonds?: DiagramBondEdge[];
  viewWidth: number;
  viewHeight: number;
}

export interface FullCompoundReport {
  classification: CompoundClassification;
  functionalGroups: FunctionalGroupHit[];
  ph: PhAnalysisResult;
  structure: CompoundStructuralDiagram;
  elementCounts: Record<string, number>;
  molarMass: number;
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

export function normalizeFormulaPlain(raw: string): string {
  let s = raw.trim();
  // Convert unicode subscripts to ASCII digits
  s = s.replace(/[₀-₉]/g, (ch) => SUBSCRIPT_MAP[ch] ?? ch);
  // Remove phase suffixes like (s), (l), (g), (aq), (dd), (r), (k)
  s = s.replace(/\s*\((aq|s|l|g|dd|k|r)\)\s*$/i, '');
  // Remove reaction state arrows/heat tokens if accidentally pasted
  s = s.replace(/[↑↓]/g, '').trim();
  // Remove leading stoichiometric whitespace or dots if clean
  return s.replace(/\s+/g, '');
}

export function formatPlainToSubscript(plain: string): string {
  const s = normalizeFormulaPlain(plain);
  // Replace digits immediately following letters, ), ] with subscript digits
  return s.replace(/([A-Za-z)\]])(\d+)/g, (_m, p1: string, digits: string) => {
    return `${p1}${toSubscriptNumber(Number(digits))}`;
  });
}

/**
 * Recursive chemical formula element parser supporting nested () and [], plus crystal hydrates like CuSO4.5H2O.
 */
export function parseFormulaElements(rawFormula: string): Record<string, number> {
  const clean = normalizeFormulaPlain(rawFormula)
    .replace(/^[0-9]+/, '') // strip accidental leading coeff
    .replace(/[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+$/g, ''); // strip trailing charge superscripts if ionic formula fragment

  if (!clean) return {};

  // Split hydrate parts like CuSO4·5H2O or CuSO4.5H2O
  const parts = clean.split(/[·.]/);
  const total: Record<string, number> = {};

  for (const part of parts) {
    if (!part) continue;
    let mult = 1;
    let body = part;
    const leadNum = /^(\d+)(.+)$/.exec(body);
    if (leadNum) {
      mult = Number(leadNum[1]);
      body = leadNum[2];
    }
    const parsed = parseSegment(body);
    for (const [el, cnt] of Object.entries(parsed)) {
      total[el] = (total[el] ?? 0) + cnt * mult;
    }
  }
  return total;
}

function parseSegment(formula: string): Record<string, number> {
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i++;
    } else if (ch === ')' || ch === ']') {
      i++;
      let numStr = '';
      while (i < formula.length && /[0-9]/.test(formula[i])) {
        numStr += formula[i++];
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (top && stack.length > 0) {
        const parent = stack[stack.length - 1];
        for (const [el, cnt] of Object.entries(top)) {
          parent[el] = (parent[el] ?? 0) + cnt * mult;
        }
      }
    } else if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i++;
      if (i < formula.length && /[a-z]/.test(formula[i])) {
        sym += formula[i++];
      }
      let numStr = '';
      while (i < formula.length && /[0-9]/.test(formula[i])) {
        numStr += formula[i++];
      }
      const cnt = numStr ? Number(numStr) : 1;
      const top = stack[stack.length - 1];
      top[sym] = (top[sym] ?? 0) + cnt;
    } else {
      // Skip charge signs +/-, dashes, etc.
      i++;
    }
  }

  // Merge any unclosed bracket gracefully
  while (stack.length > 1) {
    const top = stack.pop()!;
    const parent = stack[stack.length - 1];
    for (const [el, cnt] of Object.entries(top)) {
      parent[el] = (parent[el] ?? 0) + cnt;
    }
  }
  return stack[0];
}

export function computeMolarMassFromCounts(counts: Record<string, number>): number {
  let mass = 0;
  for (const [sym, cnt] of Object.entries(counts)) {
    const el = getElementBySymbol(sym);
    mass += el.atomicMass * cnt;
  }
  return Number(mass.toFixed(2));
}

const STRONG_ACIDS = new Set([
  'HCl',
  'HBr',
  'HI',
  'HNO3',
  'H2SO4',
  'HClO4',
  'HClO3',
  'HMnO4',
]);

const WEAK_INORGANIC_ACIDS = new Set([
  'HF',
  'H2S',
  'H2SO3',
  'H2CO3',
  'H3PO4',
  'HNO2',
  'HClO',
  'HCN',
  'H2SiO3',
  'H3BO3',
]);

const STRONG_BASES = new Set(['LiOH', 'NaOH', 'KOH', 'RbOH', 'CsOH', 'Ba(OH)2', 'Sr(OH)2']);
const SLIGHTLY_SOLUBLE_BASES = new Set(['Ca(OH)2']);
const AMPHOTERIC_HYDROXIDES = new Set(['Al(OH)3', 'Zn(OH)2', 'Cr(OH)3', 'Be(OH)2', 'Pb(OH)2', 'Sn(OH)2']);
const INSOLUBLE_HYDROXIDES = new Set([
  'Mg(OH)2',
  'Fe(OH)2',
  'Fe(OH)3',
  'Cu(OH)2',
  'Ni(OH)2',
  'Co(OH)2',
  'Mn(OH)2',
  'AgOH',
]);

const ACID_OXIDES = new Set([
  'CO2',
  'SO2',
  'SO3',
  'P2O3',
  'P2O5',
  'P4O10',
  'N2O3',
  'N2O5',
  'NO2',
  'SiO2',
  'Cl2O',
  'Cl2O7',
  'CrO3',
  'Mn2O7',
]);

const BASE_OXIDES = new Set([
  'Li2O',
  'Na2O',
  'K2O',
  'Rb2O',
  'Cs2O',
  'CaO',
  'BaO',
  'SrO',
  'MgO',
  'FeO',
  'Fe2O3',
  'Fe3O4',
  'CuO',
  'Cu2O',
  'Ag2O',
  'MnO',
  'NiO',
  'CoO',
  'HgO',
]);

const AMPHOTERIC_OXIDES = new Set(['Al2O3', 'ZnO', 'Cr2O3', 'BeO', 'PbO', 'SnO', 'SnO2']);
const NEUTRAL_OXIDES = new Set(['CO', 'NO', 'N2O']);

const ORGANIC_SALTS = new Set(['CH3COONa', 'CH3COOK', 'HCOONa', 'HCOOK', '(CH3COO)2Ca', 'C6H5ONa']);

const ALKALI_METALS = new Set(['Li', 'Na', 'K', 'Rb', 'Cs']);
const ALKALINE_EARTH = new Set(['Be', 'Mg', 'Ca', 'Sr', 'Ba']);
const METALS = new Set([
  'Li', 'Na', 'K', 'Rb', 'Cs', 'Be', 'Mg', 'Ca', 'Sr', 'Ba',
  'Al', 'Ga', 'In', 'Sn', 'Pb', 'Bi',
  'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn',
  'Ag', 'Cd', 'Hg', 'Au', 'Pt', 'Pd',
]);
const HALOGENS = new Set(['F', 'Cl', 'Br', 'I']);

const INSOLUBLE_SALTS = new Set([
  'AgCl', 'AgBr', 'AgI', 'Ag2S', 'Ag2SO4', 'Ag2CO3', 'Ag3PO4',
  'BaSO4', 'BaCO3', 'BaSO3', 'Ba3(PO4)2',
  'CaCO3', 'CaSO3', 'Ca3(PO4)2', 'CaF2',
  'PbCl2', 'PbSO4', 'PbS', 'PbI2', 'PbCO3',
  'CuS', 'Cu2S', 'FeS', 'FeS2', 'ZnS', 'MnS', 'HgS',
  'MgCO3', 'FeCO3', 'ZnCO3', 'CuCO3',
  'Mg3(PO4)2', 'FePO4', 'AlPO4',
]);

export function classifyCompound(rawFormula: string): CompoundClassification {
  const plain = normalizeFormulaPlain(rawFormula);
  const sub = formatPlainToSubscript(plain);
  const counts = parseFormulaElements(plain);
  const symbols = Object.keys(counts);

  // Check water
  if (plain === 'H2O' || plain === 'HOH') {
    return {
      formulaPlain: 'H2O',
      formulaSubscript: 'H₂O',
      primaryCategory: 'water',
      categoryLabelVi: 'Nước (Dung môi phân cực / Lưỡng tính)',
      secondaryTags: ['Chất lưỡng tính Brønsted–Lowry', 'Cộng hoá trị phân cực'],
      solubilityVi: 'Chất lỏng chuẩn làm dung môi (pH = 7,00 ở 25°C)',
      electrolyteVi: 'Chất điện li rất yếu (Kw = 1,0×10⁻¹⁴)',
      structuralFeatureVi: 'Cấu trúc chữ V (góc H–O–H = 104,5°), nguyên tử O còn 2 cặp e⁻ tự do tạo mạng liên kết Hydrogen.',
      typicalReactionsVi: [
        'Tác dụng kim loại kiềm/kiềm thổ mạnh tạo bazơ + H₂↑',
        'Tác dụng Oxide Base tan → Bazơ; Oxide Acid → Axit',
        'Thuỷ phân muối của axit yếu hoặc bazơ yếu, este',
      ],
    };
  }

  // Single element
  if (symbols.length === 1) {
    const sym = symbols[0];
    const el = getElementBySymbol(sym);
    const isMetal = METALS.has(sym);
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'element',
      categoryLabelVi: `Đơn chất ${el.categoryVi.toLowerCase()}`,
      secondaryTags: [isMetal ? 'Liên kết kim loại' : 'Phi kim / Khí đơn nguyên tử'],
      solubilityVi: isMetal
        ? ['Li', 'Na', 'K', 'Ca', 'Ba'].includes(sym)
          ? 'Phản ứng mãnh liệt với H₂O tạo kiềm + H₂↑'
          : 'Không tan trong nước'
        : ['Cl2', 'Br2'].includes(plain)
          ? 'Tan một phần và phản ứng thuận nghịch với nước'
          : 'Ít tan hoặc không tan trong nước',
      electrolyteVi: 'Không phải chất điện li (kim loại dẫn điện nhờ e⁻ tự do)',
      structuralFeatureVi: isMetal
        ? `Mạng tinh thể kim loại (${el.nameVi}), dễ nhường electron thể hiện tính khử.`
        : `Phân tử/tinh thể ${el.nameVi}, liên kết cộng hoá trị không phân cực hoặc khí hiếm bền vững.`,
      typicalReactionsVi: isMetal
        ? ['Tác dụng phi kim (O₂, Cl₂, S) → Oxit / Muối', 'Khử H⁺ trong axit (nếu đứng trước H) hoặc muối kim loại yếu hơn']
        : ['Tác dụng kim loại / H₂ tạo muối hoặc hợp chất cộng hoá trị', 'Tham gia phản ứng oxi hoá – khử'],
    };
  }

  // Organic salts special check before organic acids
  if (ORGANIC_SALTS.has(plain)) {
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'salt',
      categoryLabelVi: 'Muối hữu cơ (Muối của axit cacboxylic / phenolat)',
      secondaryTags: ['Muối', 'Hợp chất ion', 'Thuỷ phân tạo môi trường kiềm'],
      solubilityVi: 'Tan tốt trong nước',
      electrolyteVi: 'Chất điện li mạnh phân li hoàn toàn thành ion',
      structuralFeatureVi: 'Cation kim loại liên kết ion với gốc RCOO⁻ (hoặc C₆H₅O⁻).',
      typicalReactionsVi: ['Tác dụng axit vô cơ mạnh tái tạo axit hữu cơ yếu', 'Thuỷ phân nhẹ tạo pH > 7'],
    };
  }

  // Organic acids explicitly classified as Acid + Hợp chất hữu cơ
  if (plain === 'CH3COOH' || plain === 'HCOOH' || plain === 'C2H5COOH' || plain === 'HOOC-COOH') {
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'acid',
      categoryLabelVi: 'Acid hữu cơ (Axit cacboxylic)',
      secondaryTags: ['Acid', 'Hợp chất hữu cơ', 'Nhóm -COOH'],
      solubilityVi: 'Tan vô hạn trong nước, tạo liên kết Hydrogen với H₂O',
      electrolyteVi: 'Chất điện li yếu (CH₃COOH: Ka ≈ 1,8×10⁻⁵)',
      structuralFeatureVi: 'Chứa nhóm cacboxyl –C(=O)–OH làm phân cực mạnh liên kết O–H, dễ tách H⁺.',
      typicalReactionsVi: [
        'Làm quỳ tím hoá đỏ, trung hoà bazơ tạo muối + H₂O',
        'Tác dụng kim loại trước H, oxit bazơ, muối cacbonat (↑CO₂)',
        'Phản ứng este hoá với ancol (xúc tác H₂SO₄ đặc, t°)',
      ],
    };
  }

  // Inorganic Strong/Weak Acids
  if (STRONG_ACIDS.has(plain) || WEAK_INORGANIC_ACIDS.has(plain)) {
    const isStrong = STRONG_ACIDS.has(plain);
    const hasO = (counts.O ?? 0) > 0;
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'acid',
      categoryLabelVi: isStrong ? 'Acid mạnh (Axit vô cơ)' : 'Acid yếu (Axit vô cơ)',
      secondaryTags: [
        'Acid',
        hasO ? 'Oxoaxit (có nhóm –OH gắn phi kim)' : 'Axit không có oxi',
        isStrong ? 'Điện li mạnh' : 'Điện li yếu',
      ],
      solubilityVi: 'Tan hoàn toàn trong nước (trừ H₂SiO₃ kết tủa keo)',
      electrolyteVi: isStrong ? 'Chất điện li mạnh (phân li hoàn toàn H⁺)' : 'Chất điện li yếu (phân li từng nấc)',
      structuralFeatureVi: hasO
        ? 'Các nguyên tử H linh động đều liên kết qua nguyên tử O (–O–H) gắn vào nguyên tử trung tâm phi kim.'
        : 'Liên kết cộng hoá trị phân cực Hδ⁺–Xδ⁻ dễ phân cắt dị li giải phóng H⁺ trong nước.',
      typicalReactionsVi: [
        'Phản ứng trung hoà với Base / Hydroxide → Muối + H₂O',
        'Tác dụng Oxide Base → Muối + H₂O',
        'Tác dụng muối (tạo ↓ hoặc ↑) và kim loại',
      ],
    };
  }

  // Bases / Hydroxides
  if (
    STRONG_BASES.has(plain) ||
    SLIGHTLY_SOLUBLE_BASES.has(plain) ||
    AMPHOTERIC_HYDROXIDES.has(plain) ||
    INSOLUBLE_HYDROXIDES.has(plain) ||
    /^[A-Z][a-z]?\(OH\)\d*$/.test(plain) ||
    plain === 'NH3'
  ) {
    const isStrong = STRONG_BASES.has(plain);
    const isSlight = SLIGHTLY_SOLUBLE_BASES.has(plain);
    const isAmph = AMPHOTERIC_HYDROXIDES.has(plain);
    const isNh3 = plain === 'NH3';
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: isStrong || isSlight || isNh3 ? 'base' : 'hydroxide',
      categoryLabelVi: isNh3
        ? 'Base yếu (Dung dịch NH₃ · H₂O)'
        : isStrong
          ? 'Base mạnh / Hydroxide tan (Kiềm)'
          : isSlight
            ? 'Base mạnh / Hydroxide ít tan'
            : isAmph
              ? 'Hydroxide lưỡng tính / Base không tan'
              : 'Hydroxide không tan / Base yếu',
      secondaryTags: isNh3
        ? ['Base yếu', 'Nhận proton H⁺']
        : ['Base', 'Hydroxide', 'Chứa nhóm OH⁻'],
      solubilityVi: isStrong || isNh3
        ? 'Tan tốt trong nước (kiềm mạnh)'
        : isSlight
          ? 'Ít tan trong nước (~1,7 g/L ở 20°C, dung dịch bão hoà vẫn là kiềm mạnh)'
          : 'Không tan trong nước (chất rắn kết tủa)',
      electrolyteVi:
        isStrong || isSlight
          ? 'Chất điện li mạnh phân li hoàn toàn OH⁻'
          : isNh3
            ? 'Chất điện li yếu (Kb ≈ 1,8×10⁻⁵)'
            : 'Không tan (phân li cực yếu trong dung dịch bão hoà)',
      structuralFeatureVi: isNh3
        ? 'Hình chóp tam giác, N còn 1 cặp e⁻ tự do nhận H⁺ của nước tạo NH₄⁺ và OH⁻.'
        : 'Chứa cation kim loại liên kết ion với anion hiđroxit [:O–H]⁻ (các hiđroxit lưỡng tính mang tính cộng hoá trị phân cực cao hơn).',
      typicalReactionsVi: [
        'Phản ứng trung hoà với Acid → Muối + H₂O',
        isStrong || isSlight
          ? 'Tác dụng Oxide Acid (CO₂, SO₂) và dung dịch muối tạo ↓'
          : isAmph
            ? 'Tan được trong CẢ dung dịch Acid mạnh lẫn Kiềm mạnh'
            : 'Tan trong Acid tạo muối + H₂O; bị nhiệt phân tạo Oxide Base + H₂O',
      ],
    };
  }

  // Oxides (binary compound with O)
  if (symbols.length === 2 && counts.O && counts.O > 0) {
    if (ACID_OXIDES.has(plain)) {
      return {
        formulaPlain: plain,
        formulaSubscript: sub,
        primaryCategory: 'oxide_acid',
        categoryLabelVi: 'Oxide Acid (Oxit axit)',
        secondaryTags: ['Oxide', 'Oxide Acid', 'Phi kim hoặc kim loại hoá trị cao'],
        solubilityVi: plain === 'SiO2' ? 'Không tan trong nước' : 'Tan và tác dụng với nước tạo Acid',
        electrolyteVi: 'Oxit cộng hoá trị (tác dụng nước tạo chất điện li axit)',
        structuralFeatureVi: 'Liên kết cộng hoá trị phân cực X=O / X–O–X, nguyên tử trung tâm thiếu mật độ e⁻ dễ nhận OH⁻.',
        typicalReactionsVi: [
          'Tác dụng với H₂O → Acid (trừ SiO₂)',
          'Tác dụng với Base / Kiềm → Muối + H₂O',
          'Tác dụng với Oxide Base tan → Muối',
        ],
      };
    }
    if (BASE_OXIDES.has(plain)) {
      const alkali = ['Li2O', 'Na2O', 'K2O', 'CaO', 'BaO'].includes(plain);
      return {
        formulaPlain: plain,
        formulaSubscript: sub,
        primaryCategory: 'oxide_base',
        categoryLabelVi: alkali ? 'Oxide Base tan (Oxit bazơ kiềm)' : 'Oxide Base không tan (Oxit bazơ)',
        secondaryTags: ['Oxide', 'Oxide Base', 'Mạng tinh thể ion'],
        solubilityVi: alkali ? 'Phản ứng mãnh liệt với H₂O tạo kiềm' : 'Không tan trong nước',
        electrolyteVi: 'Chất rắn mạng lưới ion (dẫn điện khi nóng chảy)',
        structuralFeatureVi: 'Chứa cation kim loại Mⁿ⁺ và anion oxit O²⁻ giàu mật độ electron mang tính bazơ.',
        typicalReactionsVi: [
          ...(alkali ? ['Tác dụng H₂O → Dung dịch Base (kiềm)'] : []),
          'Tác dụng Acid → Muối + H₂O',
          'Oxit kim loại trung bình/yếu bị khử bởi CO, H₂ ở t° cao',
        ],
      };
    }
    if (AMPHOTERIC_OXIDES.has(plain)) {
      return {
        formulaPlain: plain,
        formulaSubscript: sub,
        primaryCategory: 'oxide_amphoteric',
        categoryLabelVi: 'Oxide lưỡng tính',
        secondaryTags: ['Oxide', 'Lưỡng tính'],
        solubilityVi: 'Không tan trong nước',
        electrolyteVi: 'Chất rắn ion – cộng hoá trị bền nhiệt',
        structuralFeatureVi: 'Liên kết M–O có độ phân cực trung gian giúp tác dụng với cả acid lẫn kiềm.',
        typicalReactionsVi: [
          'Tác dụng Acid → Muối + H₂O',
          'Tác dụng Kiềm mạnh (NaOH) → Muối phức/aluminat/zincat + H₂O',
        ],
      };
    }
    if (NEUTRAL_OXIDES.has(plain)) {
      return {
        formulaPlain: plain,
        formulaSubscript: sub,
        primaryCategory: 'oxide_neutral',
        categoryLabelVi: 'Oxide trung tính (Không tạo muối)',
        secondaryTags: ['Oxide', 'Không tạo muối'],
        solubilityVi: 'Ít tan trong nước',
        electrolyteVi: 'Chất không điện li',
        structuralFeatureVi: 'Phân tử cộng hoá trị bền (CO có liên kết ba cho–nhận), không tạo axit hay bazơ khi gặp nước.',
        typicalReactionsVi: [
          'Không phản ứng với H₂O, Acid, Kiềm ở điều kiện thường',
          'CO là chất khử mạnh ở nhiệt độ cao (luyện kim)',
        ],
      };
    }
  }

  // Organic compounds (contain C & H and NOT simple carbonate/carbide/CN inorganic salts)
  const hasC = (counts.C ?? 0) > 0;
  const hasH = (counts.H ?? 0) > 0;
  const hasMetal = symbols.some((s) => METALS.has(s));
  const isInorgCarbon =
    ['CO', 'CO2', 'CS2', 'CCl4', 'H2CO3', 'HCN'].includes(plain) ||
    plain.includes('CO3') ||
    plain.includes('HCO3') ||
    plain.includes('CN');

  if (hasC && hasH && !hasMetal && !isInorgCarbon) {
    const groups = detectFunctionalGroupsFromFormula(plain);
    const family =
      groups.length > 0
        ? `Hợp chất hữu cơ (${groups[0].familyVi})`
        : 'Hợp chất hữu cơ (Hiđrocacbon)';
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'organic',
      categoryLabelVi: family,
      secondaryTags: [
        'Hợp chất hữu cơ',
        ...groups.slice(0, 2).map((g) => g.symbol),
      ],
      solubilityVi:
        plain.includes('OH') || plain.includes('COOH') || plain.includes('NH2') || plain === 'C6H12O6'
          ? 'Tan tốt / tan một phần nhờ tạo liên kết Hydrogen với nước'
          : 'Không tan trong nước, tan tốt trong dung môi hữu cơ không phân cực',
      electrolyteVi: 'Chất không điện li (trừ axit cacboxylic và amin phân li yếu)',
      structuralFeatureVi:
        'Khung mạch cacbon cộng hoá trị, tính chất hoá học đặc trưng quyết định bởi nhóm chức và liên kết bội.',
      typicalReactionsVi: [
        'Phản ứng cháy hoàn toàn với O₂ → CO₂ + H₂O (toả nhiệt mạnh)',
        ...(groups.length > 0
          ? [`Phản ứng đặc trưng của nhóm ${groups.map((g) => g.symbol).join(', ')}`]
          : ['Phản ứng thế (ankan/benzen) hoặc phản ứng cộng (anken/ankin)']),
      ],
    };
  }

  // Salts (Metal or NH4+ paired with non-metal or oxoacid anion; also check acid salts with H)
  const hasAmmonium = plain.includes('NH4');
  const isSalt =
    hasAmmonium ||
    hasMetal ||
    symbols.some((s) => METALS.has(s)) ||
    /^(Ag|Ba|Ca|Cu|Fe|K|Li|Mg|Mn|Na|Ni|Pb|Sn|Zn|Al|Cr)/.test(plain);

  if (isSalt) {
    const isAcidSalt =
      plain.includes('HCO3') ||
      plain.includes('HSO4') ||
      plain.includes('HSO3') ||
      plain.includes('H2PO4') ||
      plain.includes('HPO4') ||
      plain.includes('HS');
    const insoluble = INSOLUBLE_SALTS.has(plain);
    return {
      formulaPlain: plain,
      formulaSubscript: sub,
      primaryCategory: 'salt',
      categoryLabelVi: isAcidSalt
        ? 'Muối axit (Còn nguyên tử H có khả năng phân li)'
        : 'Muối trung hoà',
      secondaryTags: [
        'Muối',
        'Hợp chất ion',
        insoluble ? 'Kết tủa (↓)' : 'Muối tan',
      ],
      solubilityVi: insoluble ? 'Không tan / Kết tủa trong nước (↓)' : 'Tan trong nước',
      electrolyteVi: insoluble
        ? 'Muối ít tan (phần tan phân li mạnh)'
        : 'Chất điện li mạnh phân li hoàn toàn thành ion',
      structuralFeatureVi:
        'Cấu trúc tinh thể ion gồm cation kim loại (hoặc NH₄⁺) liên kết tĩnh điện với anion gốc axit.',
      typicalReactionsVi: [
        'Phản ứng trao đổi với Acid / Base / Muối khác tạo ↓ hoặc ↑',
        'Phản ứng với kim loại mạnh hơn đẩy kim loại yếu ra khỏi dung dịch muối',
        ...(plain.includes('CO3') || plain.includes('NO3')
          ? ['Có thể bị nhiệt phân ở nhiệt độ cao']
          : []),
      ],
    };
  }

  // Fallback covalent binary/other
  const hasNonMetalOnly = symbols.every((s) => !METALS.has(s));
  return {
    formulaPlain: plain,
    formulaSubscript: sub,
    primaryCategory: hasNonMetalOnly ? 'organic' : 'salt',
    categoryLabelVi: hasNonMetalOnly ? 'Hợp chất cộng hoá trị phi kim' : 'Hợp chất vô cơ',
    secondaryTags: [hasNonMetalOnly ? 'Cộng hoá trị' : 'Hợp chất vô cơ'],
    solubilityVi: 'Phụ thuộc độ phân cực phân tử',
    electrolyteVi: 'Tùy thuộc khả năng ion hoá trong nước',
    structuralFeatureVi: 'Các nguyên tử liên kết với nhau chia sẻ cặp electron hoá trị.',
    typicalReactionsVi: ['Tham gia phản ứng hoá học theo trạng thái oxi hoá và nhóm nguyên tử'],
  };
}

/**
 * Functional group identification (VII.1) from condensed formula text
 */
export function detectFunctionalGroupsFromFormula(rawFormula: string): FunctionalGroupHit[] {
  const s = normalizeFormulaPlain(rawFormula);
  const hits: FunctionalGroupHit[] = [];
  const pushHit = (hit: FunctionalGroupHit) => {
    if (!hits.some((x) => x.id === hit.id)) hits.push(hit);
  };

  if (ORGANIC_SALTS.has(s)) {
    pushHit({
      id: 'carboxylate_salt',
      nameVi: 'Gốc cacboxylat',
      symbol: '–COO⁻ M⁺',
      familyVi: 'Muối cacboxylat',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Điện tích âm giải toả trên 2 nguyên tử O tạo lực hút tĩnh điện với cation kim loại và tính bazơ yếu.',
    });
    return hits;
  }

  // Check Hydroxides OH-
  if (/^[A-Z][a-z]?\(OH\)\d*$/.test(s) || s === 'NaOH' || s === 'KOH' || s === 'LiOH') {
    pushHit({
      id: 'hydroxide_ion',
      nameVi: 'Nhóm Hiđroxit (ion)',
      symbol: 'OH⁻',
      familyVi: 'Base / Hydroxide',
      countLabel: s.includes('(OH)3') ? '3 nhóm OH⁻' : s.includes('(OH)2') ? '2 nhóm OH⁻' : '1 nhóm OH⁻',
      structurePropertyLink: 'Cặp e⁻ tự do trên nguyên tử O của ion OH⁻ nhận dễ dàng proton H⁺ tạo tính kiềm / trung hoà axit.',
    });
    return hits;
  }

  // Ester -COO- (must check before -COOH)
  if (/(HCOO|COO)(CH3|C2H5|C3H7|C6H5|R)/.test(s) && !s.endsWith('COOH') && !s.endsWith('Na') && !s.endsWith('K')) {
    pushHit({
      id: 'ester',
      nameVi: 'Nhóm Este',
      symbol: '–COO–',
      familyVi: 'Este',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Liên kết C(=O)–O–C không còn H linh động nên không tạo liên kết Hydrogen liên phân tử (nhiệt độ sôi thấp, dễ bay hơi, có mùi thơm) và dễ bị thuỷ phân.',
    });
  }

  // Carboxylic acid -COOH
  if (s.includes('COOH')) {
    const n = (s.match(/COOH/g) ?? []).length;
    pushHit({
      id: 'carboxyl',
      nameVi: 'Nhóm Cacboxyl',
      symbol: '–COOH',
      familyVi: 'Axit cacboxylic',
      countLabel: `${n} nhóm`,
      structurePropertyLink: 'Hiệu ứng hút e⁻ của nhóm C=O làm liên kết O–H phân cực mạnh → giải phóng H⁺ (tính axit) và phản ứng este hoá.',
    });
  }

  // Aldehyde -CHO
  if (s.includes('CHO') && !s.includes('CHOH') && s !== 'C6H12O6') {
    pushHit({
      id: 'aldehyde',
      nameVi: 'Nhóm Anđehit (Fomyl)',
      symbol: '–CH=O',
      familyVi: 'Anđehit',
      countLabel: '1 nhóm',
      structurePropertyLink: 'C mang nhóm C=O nối trực tiếp với H dễ bị oxi hoá thành –COOH (tráng bạc AgNO₃/NH₃) và dễ cộng H₂.',
    });
  }

  // Glucose special polyhydroxy-aldehyde
  if (s === 'C6H12O6') {
    pushHit({
      id: 'alcohol_oh',
      nameVi: 'Nhóm Hiđroxyl (Ancol đa chức)',
      symbol: '–OH',
      familyVi: 'Monosaccarit (Glucozơ)',
      countLabel: '5 nhóm –OH',
      structurePropertyLink: 'Nhiều nhóm –OH kề nhau hoà tan Cu(OH)₂ tạo phức xanh lam thẫm ở nhiệt độ thường.',
    });
    pushHit({
      id: 'aldehyde',
      nameVi: 'Nhóm Anđehit (dạng mạch hở)',
      symbol: '–CHO',
      familyVi: 'Monosaccarit',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Tham gia phản ứng tráng gương với AgNO₃/NH₃.',
    });
  }

  // Ketone -CO-
  if (s === 'CH3COCH3' || s === 'C2H5COCH3' || /CO(CH3|C2H5)/.test(s) && !s.includes('COOH') && !s.includes('COO')) {
    pushHit({
      id: 'ketone',
      nameVi: 'Nhóm Xeton (Cacbonyl)',
      symbol: '–CO–',
      familyVi: 'Xeton',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Liên kết C=O phân cực có thể cộng H₂ tạo ancol bậc II nhưng bền với tác nhân oxi hoá nhẹ.',
    });
  }

  // Amide -CONH-
  if (s.includes('CONH')) {
    pushHit({
      id: 'amide',
      nameVi: 'Nhóm Amit / Peptit',
      symbol: '–CO–NH–',
      familyVi: 'Amit / Peptit',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Liên hợp p–π giữa N và C=O làm liên kết C–N mang một phần tính chất nối đôi và dễ thuỷ phân trong axit/kiềm.',
    });
  }

  // Phenol vs Alcohol -OH
  if ((s === 'C6H5OH') && !hits.some((h) => h.id === 'carboxyl')) {
    pushHit({
      id: 'phenol',
      nameVi: 'Nhóm Hiđroxyl Phenol',
      symbol: 'Ar–OH',
      familyVi: 'Phenol',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Vòng benzen hút electron liên hợp với O làm H linh động hơn ancol → Phenol có tính axit yếu, tác dụng với NaOH nhưng không đổi màu quỳ.',
    });
  } else if ((s.endsWith('OH') || /CH\(OH\)/.test(s)) && !s.includes('COOH') && !/^(Na|K|Li|Ca|Ba|Mg|Fe|Cu|Al|Zn)/.test(s)) {
    const n = (s.match(/OH/g) ?? []).length;
    pushHit({
      id: 'alcohol_oh',
      nameVi: 'Nhóm Hiđroxyl Ancol',
      symbol: '–OH',
      familyVi: 'Ancol',
      countLabel: `${n} nhóm`,
      structurePropertyLink: 'Phân cực Cδ⁺–Oδ⁻–Hδ⁺ cho phép tạo liên kết Hydrogen liên phân tử (nhiệt độ sôi cao, tan trong nước) và thế H với kim loại kiềm Na.',
    });
  }

  // Amine -NH2
  if (s.includes('NH2') || s === 'C6H5NH2' || s === 'CH3NH2' || s === 'C2H5NH2') {
    pushHit({
      id: 'amine',
      nameVi: 'Nhóm Amin',
      symbol: '–NH₂',
      familyVi: 'Amin / Amino axit',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Cặp electron tự do trên nguyên tử N giúp nhóm –NH₂ nhận proton H⁺ tạo tính bazơ yếu.',
    });
  }

  // Ether -O-
  if (/^(CH3|C2H5)O(CH3|C2H5)$/.test(s)) {
    pushHit({
      id: 'ether',
      nameVi: 'Nhóm Ete',
      symbol: '–O–',
      familyVi: 'Ete',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Không có H gắn O nên nhiệt độ sôi thấp hơn hẳn ancol đồng phân; làm dung môi tốt.',
    });
  }

  // Aromatic benzene ring
  if (s === 'C6H6' || s.startsWith('C6H5') || s.startsWith('C6H4')) {
    pushHit({
      id: 'aromatic',
      nameVi: 'Vòng Thơm Benzen',
      symbol: 'C₆H₅– (Hệ π liên hợp 6e⁻)',
      familyVi: 'Hiđrocacbon thơm / Dẫn xuất aren',
      countLabel: '1 vòng',
      structurePropertyLink: 'Hệ π vòng kín phẳng rất bền (năng lượng cộng hưởng lớn) nên ưu tiên phản ứng THẾ hơn phản ứng cộng.',
    });
  }

  // Double bond / Alkenes
  if (s === 'C2H4' || s === 'C3H6' || s === 'CH2=CH2' || s === 'CH2=CHCl' || s.includes('=')) {
    pushHit({
      id: 'alkene',
      nameVi: 'Liên kết đôi C=C',
      symbol: 'C=C (1σ + 1π)',
      familyVi: 'Anken / Hợp chất không no',
      countLabel: '1 nối đôi',
      structurePropertyLink: 'Liên kết π kém bền dễ đứt ra để tham gia phản ứng CỘNG (H₂, Br₂, HX) và trùng hợp.',
    });
  }

  // Triple bond / Alkynes
  if (s === 'C2H2' || s === 'CH≡CH' || s.includes('≡')) {
    pushHit({
      id: 'alkyne',
      nameVi: 'Liên kết ba C≡C',
      symbol: 'C≡C (1σ + 2π)',
      familyVi: 'Ankin',
      countLabel: '1 nối ba',
      structurePropertyLink: 'C lai hoá sp (góc 180°) và 2 liên kết π dễ tham gia phản ứng cộng 2 giai đoạn.',
    });
  }

  // Halogen & Nitro organic (require real Carbon element atom, non-metal, non-ammonium)
  const parsedCounts = parseFormulaElements(s);
  const syms = Object.keys(parsedCounts);
  const hasRealC = (parsedCounts.C ?? 0) > 0 && !s.includes('CO3') && !s.includes('HCO3') && !s.includes('CN');
  const hasAnyMetal = syms.some((sym) => METALS.has(sym));
  const hasRealHalo = ['F', 'Cl', 'Br', 'I'].some((x) => (parsedCounts[x] ?? 0) > 0);

  if (hasRealC && hasRealHalo && !hasAnyMetal && !s.includes('NH4')) {
    pushHit({
      id: 'halo',
      nameVi: 'Nhóm Halogen hữu cơ',
      symbol: '–X (F, Cl, Br, I)',
      familyVi: 'Dẫn xuất halogen',
      countLabel: '≥ 1 nguyên tử',
      structurePropertyLink: 'Độ âm điện lớn của halogen làm nguyên tử C liên kết mang điện δ⁺, dễ bị tấn công bởi tác nhân nucleophin (OH⁻) hoặc phản ứng tách HX.',
    });
  }

  // Nitro group
  if (s.includes('NO2') && hasRealC && !hasAnyMetal && !s.includes('NH4')) {
    pushHit({
      id: 'nitro',
      nameVi: 'Nhóm Nitro',
      symbol: '–NO₂',
      familyVi: 'Hợp chất nitro',
      countLabel: '1 nhóm',
      structurePropertyLink: 'Hút electron rất mạnh làm giảm mật độ electron vòng thơm.',
    });
  }

  return hits;
}

/**
 * Also inspect 3D molecular graph (MoleculeData) to detect functional groups directly from bonds & atoms!
 */
export function detectFunctionalGroupsFromMolecule(molecule: MoleculeData | null): FunctionalGroupHit[] {
  if (!molecule || molecule.atoms.length === 0) return [];
  const byFormula = detectFunctionalGroupsFromFormula(molecule.formula || molecule.canonicalFormula)
    .filter((h) => h.id !== 'alkene' && h.id !== 'alkyne');
  const hits: FunctionalGroupHit[] = [...byFormula];

  const atomById = new Map(molecule.atoms.map((a) => [a.id, a]));
  const adj = new Map<number, Array<{ neighborId: number; order: 1 | 2 | 3 }>>();
  for (const a of molecule.atoms) adj.set(a.id, []);
  for (const b of molecule.bonds) {
    adj.get(b.a)?.push({ neighborId: b.b, order: b.order });
    adj.get(b.b)?.push({ neighborId: b.a, order: b.order });
  }

  const pushHit = (hit: FunctionalGroupHit) => {
    if (!hits.some((x) => x.id === hit.id)) hits.push(hit);
  };

  let cDoubleC = 0;
  let cTripleC = 0;
  let ohCount = 0;
  let phenolOhCount = 0;
  let nh2Count = 0;
  let coohCount = 0;

  for (const a of molecule.atoms) {
    const nbs = adj.get(a.id) ?? [];
    if (a.element === 'C') {
      const doubleO = nbs.filter((n) => atomById.get(n.neighborId)?.element === 'O' && n.order === 2);
      const singleO = nbs.filter((n) => atomById.get(n.neighborId)?.element === 'O' && n.order === 1);
      if (doubleO.length > 0 && singleO.length > 0) {
        const hasOH = singleO.some((oNb) =>
          (adj.get(oNb.neighborId) ?? []).some((n2) => atomById.get(n2.neighborId)?.element === 'H')
        );
        if (hasOH) coohCount++;
      }
      for (const n of nbs) {
        if (atomById.get(n.neighborId)?.element === 'C' && a.id < n.neighborId) {
          if (n.order === 2) cDoubleC++;
          if (n.order === 3) cTripleC++;
        }
      }
    }
    if (a.element === 'O') {
      const hasH = nbs.some((n) => atomById.get(n.neighborId)?.element === 'H');
      const cNb = nbs.find((n) => atomById.get(n.neighborId)?.element === 'C');
      if (hasH && cNb) {
        const cNeighbors = adj.get(cNb.neighborId) ?? [];
        const isAromatic = cNeighbors.some(
          (n) => atomById.get(n.neighborId)?.element === 'C' && n.order >= 2
        );
        if (isAromatic) phenolOhCount++;
        else ohCount++;
      }
    }
    if (a.element === 'N') {
      const hNbs = nbs.filter((n) => atomById.get(n.neighborId)?.element === 'H').length;
      if (hNbs >= 2) nh2Count++;
    }
  }

  if (coohCount > 0) {
    pushHit({
      id: 'carboxyl',
      nameVi: 'Nhóm Cacboxyl (đồ thị 3D)',
      symbol: '–COOH',
      familyVi: 'Axit cacboxylic',
      countLabel: `${coohCount} nhóm`,
      structurePropertyLink: 'Cacbon lai hoá sp² (120°) tạo nhóm –C(=O)–OH phân cực mạnh, phân li H⁺ tạo tính axit.',
    });
  }
  if (phenolOhCount > 0 && coohCount === 0) {
    pushHit({
      id: 'phenol',
      nameVi: 'Nhóm Phenol (Ar–OH)',
      symbol: 'Ar–OH',
      familyVi: 'Phenol',
      countLabel: `${phenolOhCount} nhóm`,
      structurePropertyLink: '–OH gắn trực tiếp vào vòng thơm làm H linh động (tác dụng NaOH) và hoạt hoá vòng dễ thế Br₂.',
    });
  }
  if (ohCount > 0 && coohCount === 0) {
    pushHit({
      id: 'alcohol_oh',
      nameVi: 'Nhóm Hiđroxyl (đồ thị 3D)',
      symbol: '–OH',
      familyVi: 'Ancol / Hiđroxyl',
      countLabel: `${ohCount} nhóm`,
      structurePropertyLink: 'O mang 2 cặp e⁻ tự do và H(δ⁺) tạo liên kết Hydrogen liên phân tử.',
    });
  }
  if (nh2Count > 0) {
    pushHit({
      id: 'amine',
      nameVi: 'Nhóm Amin (đồ thị 3D)',
      symbol: '–NH₂',
      familyVi: 'Amin / Amino axit',
      countLabel: `${nh2Count} nhóm`,
      structurePropertyLink: 'Cặp electron tự do trên N nhận proton H⁺ tạo tính bazơ.',
    });
  }
  if (cDoubleC > 0 && cDoubleC < 3) {
    pushHit({
      id: 'alkene',
      nameVi: 'Liên kết đôi C=C',
      symbol: 'C=C',
      familyVi: 'Anken',
      countLabel: `${cDoubleC} liên kết`,
      structurePropertyLink: 'Chứa liên kết π dễ bị phá vỡ trong phản ứng cộng hoặc trùng hợp.',
    });
  }
  if (cTripleC > 0) {
    pushHit({
      id: 'alkyne',
      nameVi: 'Liên kết ba C≡C',
      symbol: 'C≡C',
      familyVi: 'Ankin',
      countLabel: `${cTripleC} liên kết`,
      structurePropertyLink: 'Hình học thẳng (180°), mật độ electron π cao dễ cộng hợp 2 phân tử tác nhân.',
    });
  }

  return hits;
}

const WEAK_ACID_KA: Record<string, { ka: number; label: string }> = {
  CH3COOH: { ka: 1.75e-5, label: 'Ka = 1,75×10⁻⁵' },
  HCOOH: { ka: 1.8e-4, label: 'Ka = 1,80×10⁻⁴' },
  HF: { ka: 6.6e-4, label: 'Ka = 6,60×10⁻⁴' },
  H3PO4: { ka: 7.1e-3, label: 'Ka₁ = 7,1×10⁻³' },
  H2SO3: { ka: 1.4e-2, label: 'Ka₁ = 1,4×10⁻²' },
  HNO2: { ka: 4.5e-4, label: 'Ka = 4,5×10⁻⁴' },
  H2CO3: { ka: 4.3e-7, label: 'Ka₁ = 4,3×10⁻⁷' },
  H2S: { ka: 9.1e-8, label: 'Ka₁ = 9,1×10⁻⁸' },
  HClO: { ka: 2.9e-8, label: 'Ka = 2,9×10⁻⁸' },
  HCN: { ka: 6.2e-10, label: 'Ka = 6,2×10⁻¹⁰' },
  C6H5OH: { ka: 1.3e-10, label: 'Ka = 1,3×10⁻¹⁰' },
};

const HYDROLYZING_SALT_PARAMS: Record<
  string,
  { mode: 'acidic_strong_h' | 'acidic_ka' | 'basic_kb' | 'neutral'; constant?: number; note: string }
> = {
  NaHSO4: {
    mode: 'acidic_ka',
    constant: 1.2e-2,
    note: 'Ion HSO₄⁻ phân li nấc 2 khá mạnh (Ka₂ = 1,2×10⁻²) tạo môi trường axit rõ rệt (quỳ tím hoá đỏ).',
  },
  NH4Cl: {
    mode: 'acidic_ka',
    constant: 5.6e-10,
    note: 'Cation NH₄⁺ thuỷ phân nhẹ (NH₄⁺ + H₂O ⇌ NH₃ + H₃O⁺, Ka = 5,6×10⁻¹⁰) tạo pH < 7.',
  },
  NH4NO3: {
    mode: 'acidic_ka',
    constant: 5.6e-10,
    note: 'Cation NH₄⁺ của bazơ yếu thuỷ phân tạo môi trường axit nhẹ.',
  },
  '(NH4)2SO4': {
    mode: 'acidic_ka',
    constant: 5.6e-10,
    note: 'Mỗi mol (NH₄)₂SO₄ cung cấp 2 mol NH₄⁺ thuỷ phân tạo pH < 7.',
  },
  AlCl3: {
    mode: 'acidic_ka',
    constant: 1.4e-5,
    note: 'Ion Al³⁺ hiđrat hoá [Al(H₂O)₆]³⁺ thuỷ phân mạnh (Ka ≈ 1,4×10⁻⁵) làm dung dịch có pH axit rõ.',
  },
  FeCl3: {
    mode: 'acidic_ka',
    constant: 6.3e-3,
    note: 'Ion Fe³⁺ thuỷ phân mạnh giải phóng H⁺ làm dung dịch chuyển màu vàng nâu và có pH axit.',
  },
  Fe2: {
    mode: 'acidic_ka',
    constant: 6.3e-3,
    note: 'Cation Fe³⁺ thuỷ phân tạo môi trường axit.',
  },
  CuSO4: {
    mode: 'acidic_ka',
    constant: 3.0e-8,
    note: 'Ion Cu²⁺ của bazơ không tan Cu(OH)₂ thuỷ phân nhẹ tạo pH ~ 4–5.',
  },
  ZnCl2: {
    mode: 'acidic_ka',
    constant: 1.0e-9,
    note: 'Ion Zn²⁺ thuỷ phân nhẹ tạo pH axit.',
  },
  FeSO4: {
    mode: 'acidic_ka',
    constant: 3.2e-10,
    note: 'Ion Fe²⁺ thuỷ phân rất nhẹ tạo môi trường axit yếu.',
  },
  Na2CO3: {
    mode: 'basic_kb',
    constant: 2.1e-4,
    note: 'Anion CO₃²⁻ của axit yếu thuỷ phân mạnh (CO₃²⁻ + H₂O ⇌ HCO₃⁻ + OH⁻, Kb₁ = 2,1×10⁻⁴) làm pH kiềm rõ.',
  },
  K2CO3: {
    mode: 'basic_kb',
    constant: 2.1e-4,
    note: 'Anion CO₃²⁻ thuỷ phân tạo OH⁻ làm phenolphthalein hoá hồng.',
  },
  NaHCO3: {
    mode: 'basic_kb',
    constant: 2.3e-8,
    note: 'Ion lưỡng tính HCO₃⁻ có Kb > Ka₂ nên pH ≈ 8,3 (tính kiềm rất nhẹ).',
  },
  CH3COONa: {
    mode: 'basic_kb',
    constant: 5.7e-10,
    note: 'Anion CH₃COO⁻ thuỷ phân tạo môi trường kiềm nhẹ (pH ≈ 8,5–8,9 ở 0,1M).',
  },
  Na2S: {
    mode: 'basic_kb',
    constant: 1.0e-1,
    note: 'Anion S²⁻ thuỷ phân rất mạnh tạo nhiều OH⁻ (pH > 12).',
  },
  Na2SO3: {
    mode: 'basic_kb',
    constant: 1.6e-7,
    note: 'Anion SO₃²⁻ thuỷ phân tạo môi trường kiềm.',
  },
  K3PO4: {
    mode: 'basic_kb',
    constant: 2.2e-2,
    note: 'Anion PO₄³⁻ thuỷ phân mạnh giải phóng OH⁻.',
  },
  NaClO: {
    mode: 'basic_kb',
    constant: 3.4e-7,
    note: 'Anion ClO⁻ thuỷ phân tạo môi trường kiềm nhẹ (nước Javen).',
  },
};

function solveQuadraticPositive(a: number, b: number, c: number): number {
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return 0;
  return (-b + Math.sqrt(disc)) / (2 * a);
}

/**
 * Compute accurate chemical pH (0–14) at molarity `cM` (mol/L) and indicator colors (VII)
 */
export function computeCompoundPh(rawFormula: string, molarity = 0.1): PhAnalysisResult {
  const plain = normalizeFormulaPlain(rawFormula);
  const sub = formatPlainToSubscript(plain);
  const c = Math.max(1e-6, Math.min(2, molarity));
  const cls = classifyCompound(plain);

  const finalize = (hPlus: number, explanation: string): PhAnalysisResult => {
    const safeH = Math.max(1e-15, Math.min(2, hPlus));
    const ph = Math.max(0, Math.min(14, Number((-Math.log10(safeH)).toFixed(2))));
    const poh = Number((14 - ph).toFixed(2));
    const ohMinus = Number((1e-14 / safeH).toExponential(2));
    const hRounded = Number(safeH.toExponential(2));

    let medium: PhAnalysisResult['medium'] = 'neutral';
    let mediumLabelVi = 'Trung tính (pH ≈ 7)';
    let litmus = 'Không đổi màu (tím)';
    let phen = 'Không màu';

    if (ph < 6.85) {
      medium = 'acid';
      mediumLabelVi = ph < 2.5 ? 'Môi trường Acid mạnh' : 'Môi trường Acid';
      litmus = ph < 4.5 ? 'Hoá đỏ rõ' : 'Hoá đỏ / hồng nhạt';
      phen = 'Không màu';
    } else if (ph > 7.15) {
      medium = 'base';
      mediumLabelVi = ph > 11.5 ? 'Môi trường Base (Kiềm mạnh)' : 'Môi trường Base (Kiềm)';
      litmus = 'Hoá xanh';
      phen = ph >= 8.2 ? (ph >= 10 ? 'Hoá hồng cánh sen đậm' : 'Hoá hồng nhạt') : 'Không màu (pH < 8,2)';
    }

    return {
      formulaSubscript: sub,
      molarity: c,
      applicable: true,
      ph,
      poh,
      hConcentration: hRounded,
      ohConcentration: ohMinus,
      medium,
      mediumLabelVi,
      litmusColorVi: litmus,
      phenolphthaleinColorVi: phen,
      explanationVi: explanation,
    };
  };

  if (plain === 'H2O') {
    return finalize(1e-7, 'Nước tinh khiết tự điện li rất yếu: [H⁺] = [OH⁻] = 1,0×10⁻⁷ M ở 25°C → pH = 7,00.');
  }

  // Strong acids
  if (STRONG_ACIDS.has(plain)) {
    if (plain === 'H2SO4') {
      // Nấc 1 hoàn toàn ([H+] = C + x), nấc 2 Ka2 = 0.012: x(C + x)/(C - x) = 0.012
      const ka2 = 0.012;
      const x = solveQuadraticPositive(1, c + ka2, -ka2 * c);
      const h = c + x;
      return finalize(
        h,
        `H₂SO₄ điện li hoàn toàn nấc 1 (→ H⁺ + HSO₄⁻) và điện li thêm nấc 2 (Ka₂ = 0,012) → [H⁺] = ${h.toFixed(4)} M.`
      );
    }
    return finalize(c, `${sub} là axit mạnh, phân li hoàn toàn: [H⁺] = C_M = ${c} M.`);
  }

  // Weak acids
  if (WEAK_ACID_KA[plain]) {
    const { ka, label } = WEAK_ACID_KA[plain];
    // [H+]^2 + Ka*[H+] - Ka*C = 0 plus water Kw contribution for ultra-dilute
    const hFromAcid = solveQuadraticPositive(1, ka, -ka * c);
    const totalH = Math.max(hFromAcid, 1e-7) + (hFromAcid < 1e-6 ? 1e-7 : 0);
    const effH = (totalH + Math.sqrt(totalH * totalH + 4e-14)) / 2;
    return finalize(effH, `Axit yếu (${label}): giải cân bằng [H⁺]² + Ka[H⁺] − Ka·C = 0 thu được pH tương ứng.`);
  }

  // Strong bases
  if (STRONG_BASES.has(plain) || SLIGHTLY_SOLUBLE_BASES.has(plain)) {
    const isDi = plain.includes('(OH)2');
    // Ca(OH)2 max solubility ~ 0.02 M at 25°C
    const effC = plain === 'Ca(OH)2' ? Math.min(c, 0.02) : c;
    const oh = isDi ? 2 * effC : effC;
    const h = 1e-14 / Math.max(1e-9, oh);
    return finalize(
      h,
      plain === 'Ca(OH)2' && c > 0.02
        ? `Ca(OH)₂ ít tan (độ tan bão hoà tối đa ~0,02 M → [OH⁻] ≈ 0,04 M), phân li hoàn toàn tạo pH kiềm mạnh.`
        : `${sub} là bazơ mạnh (kiềm), phân li hoàn toàn ra [OH⁻] = ${oh.toFixed(3)} M.`
    );
  }

  // Weak base NH3
  if (plain === 'NH3') {
    const kb = 1.76e-5;
    const oh = solveQuadraticPositive(1, kb, -kb * c);
    const h = 1e-14 / Math.max(1e-7, oh);
    return finalize(h, `NH₃ + H₂O ⇌ NH₄⁺ + OH⁻ (Kb = 1,76×10⁻⁵): dung dịch có tính bazơ yếu.`);
  }

  // Insoluble hydroxides / amphoteric hydroxides / insoluble salts / Al2O3
  if (
    AMPHOTERIC_HYDROXIDES.has(plain) ||
    INSOLUBLE_HYDROXIDES.has(plain) ||
    INSOLUBLE_SALTS.has(plain) ||
    AMPHOTERIC_OXIDES.has(plain) ||
    plain === 'SiO2' ||
    cls.primaryCategory === 'oxide_neutral'
  ) {
    return {
      formulaSubscript: sub,
      molarity: c,
      applicable: false,
      ph: null,
      poh: null,
      hConcentration: null,
      ohConcentration: null,
      medium: 'insoluble',
      mediumLabelVi: 'Không tan / Không tạo dung dịch điện li pH',
      litmusColorVi: 'Không làm đổi màu quỳ tím',
      phenolphthaleinColorVi: 'Không đổi màu',
      explanationVi: `${sub} không tan đáng kể trong nước (hoặc oxit trung tính) nên không đo được pH dung dịch nước theo nồng độ C_M thông thường.`,
    };
  }

  // Water-reactive Acid Oxides & Base Oxides
  if (cls.primaryCategory === 'oxide_acid') {
    if (plain === 'SO3') {
      const ka2 = 0.012;
      const x = solveQuadraticPositive(1, c + ka2, -ka2 * c);
      return finalize(c + x, `SO₃ + H₂O → H₂SO₄ (tạo dung dịch axit sunfuric nồng độ ${c} M).`);
    }
    if (plain === 'CO2' || plain === 'SO2' || plain === 'P2O5' || plain === 'NO2') {
      const eqAcid =
        plain === 'CO2'
          ? { ka: 4.3e-7, label: 'H₂CO₃ (Ka₁ = 4,3×10⁻⁷)' }
          : plain === 'SO2'
            ? { ka: 1.4e-2, label: 'H₂SO₃ (Ka₁ = 1,4×10⁻²)' }
            : plain === 'P2O5'
              ? { ka: 7.1e-3, label: '2 H₃PO₄' }
              : { ka: 0.5, label: 'HNO₃ + HNO₂' };
      const cEff = plain === 'P2O5' ? 2 * c : c;
      const h = solveQuadraticPositive(1, eqAcid.ka, -eqAcid.ka * cEff);
      return finalize(Math.max(1e-7, h), `Khi hoà tan vào nước, ${sub} tạo ${eqAcid.label} làm dung dịch có tính acid (quỳ tím hoá đỏ).`);
    }
  }

  if (cls.primaryCategory === 'oxide_base') {
    const alkaliOx = ['Li2O', 'Na2O', 'K2O', 'BaO', 'CaO'];
    if (alkaliOx.includes(plain)) {
      const cEff = plain === 'CaO' ? Math.min(c, 0.02) : 2 * c;
      const oh = cEff;
      return finalize(1e-14 / Math.max(1e-8, oh), `${sub} + H₂O → bazơ kiềm tương ứng (M(OH)ₙ) làm dung dịch có pH > 12.`);
    }
    return {
      formulaSubscript: sub,
      molarity: c,
      applicable: false,
      ph: null,
      poh: null,
      hConcentration: null,
      ohConcentration: null,
      medium: 'insoluble',
      mediumLabelVi: 'Oxide Base không tan trong nước',
      litmusColorVi: 'Không đổi màu quỳ',
      phenolphthaleinColorVi: 'Không đổi màu',
      explanationVi: `${sub} không tan trong nước nên không tự tạo dung dịch kiềm.`,
    };
  }

  // Hydrolyzing / Neutral Salts
  if (HYDROLYZING_SALT_PARAMS[plain]) {
    const p = HYDROLYZING_SALT_PARAMS[plain];
    if (p.mode === 'acidic_ka' && p.constant) {
      const effC = plain.startsWith('(NH4)2') || plain.startsWith('Fe2') ? 2 * c : c;
      const h = solveQuadraticPositive(1, p.constant, -p.constant * effC);
      return finalize(Math.max(1e-7, h), p.note);
    }
    if (p.mode === 'basic_kb' && p.constant) {
      const oh = solveQuadraticPositive(1, p.constant, -p.constant * c);
      return finalize(1e-14 / Math.max(1e-7, oh), p.note);
    }
  }

  if (cls.primaryCategory === 'salt') {
    return finalize(
      1e-7,
      `Muối ${sub} cấu tạo từ cation bazơ mạnh và anion axit mạnh nên không bị thuỷ phân đáng kể → pH ≈ 7,00 (trung tính).`
    );
  }

  // Organic non-acidic or elemental
  if (plain === 'C2H5OH' || plain === 'CH4' || plain === 'C2H4' || plain === 'C2H2' || plain === 'C6H6' || plain === 'CH3COOC2H5' || plain === 'C6H12O6') {
    return {
      formulaSubscript: sub,
      molarity: c,
      applicable: false,
      ph: 7.0,
      poh: 7.0,
      hConcentration: 1e-7,
      ohConcentration: 1e-7,
      medium: 'neutral',
      mediumLabelVi: 'Trung tính (Không phân li H⁺ / OH⁻)',
      litmusColorVi: 'Không đổi màu quỳ tím',
      phenolphthaleinColorVi: 'Không đổi màu',
      explanationVi: `${sub} là hợp chất hữu cơ không điện li trong nước → giữ nguyên pH = 7,00 của dung môi.`,
    };
  }

  return {
    formulaSubscript: sub,
    molarity: c,
    applicable: false,
    ph: null,
    poh: null,
    hConcentration: null,
    ohConcentration: null,
    medium: 'non_aqueous',
    mediumLabelVi: 'Không áp dụng thang pH dung dịch nước',
    litmusColorVi: 'Không áp dụng',
    phenolphthaleinColorVi: 'Không áp dụng',
    explanationVi: `Chưa có dữ liệu pKa/pKb trong nước cho ${sub}.`,
  };
}

// =========================================================================
// STRUCTURAL & IONIC CTCT BUILDER (VIII — Ghi CTCT cho các chất Ion và các chất khác)
// =========================================================================

function cpk(el: string): string {
  return getElementBySymbol(el).cpkColor;
}

function buildPolyatomicGroupNodes(
  groupKey: string,
  prefix: string
): { nodes: DiagramAtomNode[]; bonds: DiagramBondEdge[]; w: number; h: number } | null {
  switch (groupKey) {
    case 'OH-':
      return {
        w: 96,
        h: 64,
        nodes: [
          { id: `${prefix}_O`, symbol: 'O', x: 30, y: 32, lonePairs: 3, chargeLabel: '⁻', color: cpk('O') },
          { id: `${prefix}_H`, symbol: 'H', x: 70, y: 32, color: cpk('H') },
        ],
        bonds: [{ from: `${prefix}_O`, to: `${prefix}_H`, order: 1 }],
      };
    case 'NH4+':
      return {
        w: 118,
        h: 108,
        nodes: [
          { id: `${prefix}_N`, symbol: 'N', x: 59, y: 54, chargeLabel: '⁺', color: cpk('N') },
          { id: `${prefix}_H1`, symbol: 'H', x: 59, y: 18, color: cpk('H') },
          { id: `${prefix}_H2`, symbol: 'H', x: 96, y: 54, color: cpk('H') },
          { id: `${prefix}_H3`, symbol: 'H', x: 59, y: 90, color: cpk('H') },
          { id: `${prefix}_H4`, symbol: 'H', x: 22, y: 54, color: cpk('H') },
        ],
        bonds: [
          { from: `${prefix}_N`, to: `${prefix}_H1`, order: 1 },
          { from: `${prefix}_N`, to: `${prefix}_H2`, order: 1 },
          { from: `${prefix}_N`, to: `${prefix}_H3`, order: 1 },
          { from: `${prefix}_N`, to: `${prefix}_H4`, order: 1, isDative: true },
        ],
      };
    case 'SO4^2-':
      return {
        w: 136,
        h: 116,
        nodes: [
          { id: `${prefix}_S`, symbol: 'S', x: 68, y: 58, color: cpk('S') },
          { id: `${prefix}_O1`, symbol: 'O', x: 68, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 68, y: 98, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 24, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O4`, symbol: 'O', x: 112, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_S`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_S`, to: `${prefix}_O2`, order: 2 },
          { from: `${prefix}_S`, to: `${prefix}_O3`, order: 1 },
          { from: `${prefix}_S`, to: `${prefix}_O4`, order: 1 },
        ],
      };
    case 'HSO4-':
      return {
        w: 162,
        h: 116,
        nodes: [
          { id: `${prefix}_S`, symbol: 'S', x: 70, y: 58, color: cpk('S') },
          { id: `${prefix}_O1`, symbol: 'O', x: 70, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 70, y: 98, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 24, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O4`, symbol: 'O', x: 112, y: 58, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_H`, symbol: 'H', x: 146, y: 58, color: cpk('H') },
        ],
        bonds: [
          { from: `${prefix}_S`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_S`, to: `${prefix}_O2`, order: 2 },
          { from: `${prefix}_S`, to: `${prefix}_O3`, order: 1 },
          { from: `${prefix}_S`, to: `${prefix}_O4`, order: 1 },
          { from: `${prefix}_O4`, to: `${prefix}_H`, order: 1 },
        ],
      };
    case 'CO3^2-':
      return {
        w: 132,
        h: 106,
        nodes: [
          { id: `${prefix}_C`, symbol: 'C', x: 66, y: 58, color: cpk('C') },
          { id: `${prefix}_O1`, symbol: 'O', x: 66, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 26, y: 84, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 106, y: 84, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_C`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_C`, to: `${prefix}_O2`, order: 1 },
          { from: `${prefix}_C`, to: `${prefix}_O3`, order: 1 },
        ],
      };
    case 'HCO3-':
      return {
        w: 158,
        h: 106,
        nodes: [
          { id: `${prefix}_C`, symbol: 'C', x: 66, y: 58, color: cpk('C') },
          { id: `${prefix}_O1`, symbol: 'O', x: 66, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 24, y: 84, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 106, y: 84, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_H`, symbol: 'H', x: 140, y: 84, color: cpk('H') },
        ],
        bonds: [
          { from: `${prefix}_C`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_C`, to: `${prefix}_O2`, order: 1 },
          { from: `${prefix}_C`, to: `${prefix}_O3`, order: 1 },
          { from: `${prefix}_O3`, to: `${prefix}_H`, order: 1 },
        ],
      };
    case 'NO3-':
      return {
        w: 132,
        h: 106,
        nodes: [
          { id: `${prefix}_N`, symbol: 'N', x: 66, y: 58, chargeLabel: '⁺', color: cpk('N') },
          { id: `${prefix}_O1`, symbol: 'O', x: 66, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 26, y: 84, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 106, y: 84, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_N`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_N`, to: `${prefix}_O2`, order: 1, isDative: true },
          { from: `${prefix}_N`, to: `${prefix}_O3`, order: 1 },
        ],
      };
    case 'PO4^3-':
      return {
        w: 136,
        h: 116,
        nodes: [
          { id: `${prefix}_P`, symbol: 'P', x: 68, y: 58, color: cpk('P') },
          { id: `${prefix}_O1`, symbol: 'O', x: 68, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 68, y: 98, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 24, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
          { id: `${prefix}_O4`, symbol: 'O', x: 112, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_P`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_P`, to: `${prefix}_O2`, order: 1 },
          { from: `${prefix}_P`, to: `${prefix}_O3`, order: 1 },
          { from: `${prefix}_P`, to: `${prefix}_O4`, order: 1 },
        ],
      };
    case 'CH3COO-':
      return {
        w: 170,
        h: 106,
        nodes: [
          { id: `${prefix}_C1`, symbol: 'CH₃', x: 34, y: 64, color: cpk('C') },
          { id: `${prefix}_C2`, symbol: 'C', x: 96, y: 64, color: cpk('C') },
          { id: `${prefix}_O1`, symbol: 'O', x: 96, y: 22, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 142, y: 64, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_C1`, to: `${prefix}_C2`, order: 1 },
          { from: `${prefix}_C2`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_C2`, to: `${prefix}_O2`, order: 1 },
        ],
      };
    case 'S2^2-':
      return {
        w: 104,
        h: 64,
        nodes: [
          { id: `${prefix}_S1`, symbol: 'S', x: 30, y: 32, chargeLabel: '⁻', lonePairs: 3, color: cpk('S') },
          { id: `${prefix}_S2`, symbol: 'S', x: 74, y: 32, chargeLabel: '⁻', lonePairs: 3, color: cpk('S') },
        ],
        bonds: [{ from: `${prefix}_S1`, to: `${prefix}_S2`, order: 1 }],
      };
    case 'MnO4-':
      return {
        w: 136,
        h: 116,
        nodes: [
          { id: `${prefix}_Mn`, symbol: 'Mn', x: 68, y: 58, color: cpk('Mn') },
          { id: `${prefix}_O1`, symbol: 'O', x: 68, y: 18, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O2`, symbol: 'O', x: 68, y: 98, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O3`, symbol: 'O', x: 24, y: 58, lonePairs: 2, color: cpk('O') },
          { id: `${prefix}_O4`, symbol: 'O', x: 112, y: 58, chargeLabel: '⁻', lonePairs: 3, color: cpk('O') },
        ],
        bonds: [
          { from: `${prefix}_Mn`, to: `${prefix}_O1`, order: 2 },
          { from: `${prefix}_Mn`, to: `${prefix}_O2`, order: 2 },
          { from: `${prefix}_Mn`, to: `${prefix}_O3`, order: 2 },
          { from: `${prefix}_Mn`, to: `${prefix}_O4`, order: 1 },
        ],
      };
    default:
      return null;
  }
}

interface IonicPairSpec {
  cation: { symbol: string; coeff: number; charge: string; polyKey?: string };
  anion: { symbol: string; coeff: number; charge: string; polyKey?: string };
  linear: string;
  notation: string;
  note: string;
}

const KNOWN_IONIC_MAP: Record<string, IonicPairSpec> = {
  NaCl: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'Cl', coeff: 1, charge: '⁻' },
    linear: 'Na⁺ [:Cl:]⁻',
    notation: '[Na]⁺ [:Cl:]⁻',
    note: 'Na nhường 1e⁻ thành Na⁺ (bền vững Ne), Cl nhận 1e⁻ thành [:Cl:]⁻ (octet bền vững Ar).',
  },
  KCl: {
    cation: { symbol: 'K', coeff: 1, charge: '⁺' },
    anion: { symbol: 'Cl', coeff: 1, charge: '⁻' },
    linear: 'K⁺ [:Cl:]⁻',
    notation: '[K]⁺ [:Cl:]⁻',
    note: 'Liên kết ion thuần tuý tạo mạng tinh thể lập phương tâm mặt.',
  },
  AgCl: {
    cation: { symbol: 'Ag', coeff: 1, charge: '⁺' },
    anion: { symbol: 'Cl', coeff: 1, charge: '⁻' },
    linear: 'Ag⁺ [:Cl:]⁻ (↓)',
    notation: '[Ag]⁺ [:Cl:]⁻',
    note: 'Muối kết tủa trắng rất ít tan trong nước.',
  },
  AgNO3: {
    cation: { symbol: 'Ag', coeff: 1, charge: '⁺' },
    anion: { symbol: 'NO₃', coeff: 1, charge: '⁻', polyKey: 'NO3-' },
    linear: 'Ag⁺ [O=N⁺(→O⁻)–O⁻]',
    notation: '[Ag]⁺ [NO₃]⁻',
    note: 'Cation Ag⁺ liên kết ion với anion nitrat [NO₃]⁻ (cấu trúc cộng hưởng phẳng tam giác).',
  },
  NaNO3: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'NO₃', coeff: 1, charge: '⁻', polyKey: 'NO3-' },
    linear: 'Na⁺ [O=N⁺(→O⁻)–O⁻]',
    notation: '[Na]⁺ [NO₃]⁻',
    note: 'Anion [NO₃]⁻ có 1 liên kết cho–nhận N→O⁻ và 1 nối đôi N=O nội phân tử.',
  },
  KNO3: {
    cation: { symbol: 'K', coeff: 1, charge: '⁺' },
    anion: { symbol: 'NO₃', coeff: 1, charge: '⁻', polyKey: 'NO3-' },
    linear: 'K⁺ [O=N⁺(→O⁻)–O⁻]',
    notation: '[K]⁺ [NO₃]⁻',
    note: 'Muối nitrat tan hoàn toàn, phân li K⁺ và [NO₃]⁻.',
  },
  CaCl2: {
    cation: { symbol: 'Ca', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'Cl', coeff: 2, charge: '⁻' },
    linear: '[:Cl:]⁻ Ca²⁺ [:Cl:]⁻',
    notation: '[Ca]²⁺ 2[:Cl:]⁻',
    note: 'Ca nhường 2e⁻ cho 2 nguyên tử Cl, tạo tỉ lệ ion 1 Ca²⁺ : 2 Cl⁻ trung hoà điện tích.',
  },
  BaCl2: {
    cation: { symbol: 'Ba', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'Cl', coeff: 2, charge: '⁻' },
    linear: '[:Cl:]⁻ Ba²⁺ [:Cl:]⁻',
    notation: '[Ba]²⁺ 2[:Cl:]⁻',
    note: 'Thuốc thử nhận biết ion sunfat SO₄²⁻ tạo kết tủa BaSO₄.',
  },
  MgCl2: {
    cation: { symbol: 'Mg', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'Cl', coeff: 2, charge: '⁻' },
    linear: '[:Cl:]⁻ Mg²⁺ [:Cl:]⁻',
    notation: '[Mg]²⁺ 2[:Cl:]⁻',
    note: 'Mg nhường 2e⁻ lớp ngoài cùng cho 2 nguyên tử Cl.',
  },
  ZnCl2: {
    cation: { symbol: 'Zn', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'Cl', coeff: 2, charge: '⁻' },
    linear: '[:Cl:]⁻ Zn²⁺ [:Cl:]⁻',
    notation: '[Zn]²⁺ 2[:Cl:]⁻',
    note: 'Muối kẽm clorua phân li Zn²⁺ + 2Cl⁻.',
  },
  FeCl2: {
    cation: { symbol: 'Fe', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'Cl', coeff: 2, charge: '⁻' },
    linear: '[:Cl:]⁻ Fe²⁺ [:Cl:]⁻',
    notation: '[Fe]²⁺ 2[:Cl:]⁻',
    note: 'Chứa ion sắt(II) Fe²⁺ có tính khử đặc trưng.',
  },
  FeCl3: {
    cation: { symbol: 'Fe', coeff: 1, charge: '³⁺' },
    anion: { symbol: 'Cl', coeff: 3, charge: '⁻' },
    linear: 'Fe³⁺ 3[:Cl:]⁻',
    notation: '[Fe]³⁺ 3[:Cl:]⁻',
    note: 'Chứa cation Fe³⁺ điện tích mật độ cao (thuỷ phân mạnh và có tính oxi hoá).',
  },
  AlCl3: {
    cation: { symbol: 'Al', coeff: 1, charge: '³⁺' },
    anion: { symbol: 'Cl', coeff: 3, charge: '⁻' },
    linear: 'Al³⁺ 3[:Cl:]⁻ (dd) / AlCl₃',
    notation: '[Al]³⁺ 3[:Cl:]⁻',
    note: 'Ở trạng thái khan có tính cộng hoá trị phân cực, khi hoà tan phân li thành ion Al³⁺(aq) và Cl⁻.',
  },
  NaOH: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'OH', coeff: 1, charge: '⁻', polyKey: 'OH-' },
    linear: 'Na⁺ [:O–H]⁻',
    notation: '[Na]⁺ [:O–H]⁻',
    note: 'Gồm liên kết ION giữa Na⁺ với nhóm OH⁻ và liên kết CỘNG HOÁ TRỊ phân cực O–H bên trong anion.',
  },
  KOH: {
    cation: { symbol: 'K', coeff: 1, charge: '⁺' },
    anion: { symbol: 'OH', coeff: 1, charge: '⁻', polyKey: 'OH-' },
    linear: 'K⁺ [:O–H]⁻',
    notation: '[K]⁺ [:O–H]⁻',
    note: 'Kiềm mạnh chứa đồng thời liên kết ion (K⁺···OH⁻) và liên kết cộng hoá trị (O–H).',
  },
  'Ca(OH)2': {
    cation: { symbol: 'Ca', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'OH', coeff: 2, charge: '⁻', polyKey: 'OH-' },
    linear: '[H–O:]⁻ Ca²⁺ [:O–H]⁻',
    notation: '[Ca]²⁺ 2[:O–H]⁻',
    note: 'Mỗi ion Ca²⁺ cân bằng điện tích với 2 nhóm hiđroxit [:O–H]⁻.',
  },
  'Ba(OH)2': {
    cation: { symbol: 'Ba', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'OH', coeff: 2, charge: '⁻', polyKey: 'OH-' },
    linear: '[H–O:]⁻ Ba²⁺ [:O–H]⁻',
    notation: '[Ba]²⁺ 2[:O–H]⁻',
    note: 'Base kiềm mạnh điện li hoàn toàn Ba²⁺ + 2OH⁻.',
  },
  'Cu(OH)2': {
    cation: { symbol: 'Cu', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'OH', coeff: 2, charge: '⁻', polyKey: 'OH-' },
    linear: '[Cu]²⁺ 2[:O–H]⁻ (↓ xanh lam)',
    notation: '[Cu]²⁺ 2[:O–H]⁻',
    note: 'Hiđroxit kết tủa xanh lam, dễ bị nhiệt phân tạo CuO + H₂O.',
  },
  'Fe(OH)2': {
    cation: { symbol: 'Fe', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'OH', coeff: 2, charge: '⁻', polyKey: 'OH-' },
    linear: '[Fe]²⁺ 2[:O–H]⁻ (↓ trắng xanh)',
    notation: '[Fe]²⁺ 2[:O–H]⁻',
    note: 'Dễ bị oxi hoá ngoài không khí thành Fe(OH)₃ màu nâu đỏ.',
  },
  'Fe(OH)3': {
    cation: { symbol: 'Fe', coeff: 1, charge: '³⁺' },
    anion: { symbol: 'OH', coeff: 3, charge: '⁻', polyKey: 'OH-' },
    linear: '[Fe]³⁺ 3[:O–H]⁻ (↓ nâu đỏ)',
    notation: '[Fe]³⁺ 3[:O–H]⁻',
    note: 'Hiđroxit không tan màu nâu đỏ.',
  },
  'Al(OH)3': {
    cation: { symbol: 'Al', coeff: 1, charge: '³⁺' },
    anion: { symbol: 'OH', coeff: 3, charge: '⁻', polyKey: 'OH-' },
    linear: '[Al]³⁺ 3[:O–H]⁻ (↓ keo trắng)',
    notation: '[Al]³⁺ 3[:O–H]⁻',
    note: 'Hiđroxit lưỡng tính có liên kết Al–O phân cực trung gian, tan được trong cả axit và kiềm.',
  },
  NH4Cl: {
    cation: { symbol: 'NH₄', coeff: 1, charge: '⁺', polyKey: 'NH4+' },
    anion: { symbol: 'Cl', coeff: 1, charge: '⁻' },
    linear: '[H–N⁺H₃] [:Cl:]⁻',
    notation: '[NH₄]⁺ [:Cl:]⁻',
    note: 'Có đủ 3 loại liên kết: Cộng hoá trị (3 N–H), Cho–nhận (1 N→H⁺), và Ion ([NH₄]⁺···Cl⁻)!',
  },
  NH4NO3: {
    cation: { symbol: 'NH₄', coeff: 1, charge: '⁺', polyKey: 'NH4+' },
    anion: { symbol: 'NO₃', coeff: 1, charge: '⁻', polyKey: 'NO3-' },
    linear: '[NH₄]⁺ [O=N⁺(→O⁻)–O⁻]',
    notation: '[NH₄]⁺ [NO₃]⁻',
    note: 'Muối amoni nitrat với hai ion đa nguyên tử đều chứa liên kết cho–nhận.',
  },
  '(NH4)2SO4': {
    cation: { symbol: 'NH₄', coeff: 2, charge: '⁺', polyKey: 'NH4+' },
    anion: { symbol: 'SO₄', coeff: 1, charge: '²⁻', polyKey: 'SO4^2-' },
    linear: '2[NH₄]⁺ [O₂S(–O⁻)₂]²⁻',
    notation: '2[NH₄]⁺ [SO₄]²⁻',
    note: 'Mỗi ion sunfat tứ diện [SO₄]²⁻ liên kết ion với 2 cation tứ diện [NH₄]⁺.',
  },
  Na2SO4: {
    cation: { symbol: 'Na', coeff: 2, charge: '⁺' },
    anion: { symbol: 'SO₄', coeff: 1, charge: '²⁻', polyKey: 'SO4^2-' },
    linear: '2Na⁺ [O=S(=O)(–O⁻)₂]²⁻',
    notation: '2[Na]⁺ [SO₄]²⁻',
    note: 'Anion [SO₄]²⁻ có dạng tứ diện đều với 2 nối đôi S=O và 2 nhóm –O⁻.',
  },
  CuSO4: {
    cation: { symbol: 'Cu', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'SO₄', coeff: 1, charge: '²⁻', polyKey: 'SO4^2-' },
    linear: 'Cu²⁺ [O=S(=O)(–O⁻)₂]²⁻',
    notation: '[Cu]²⁺ [SO₄]²⁻',
    note: 'Ion Cu²⁺ tương tác tĩnh điện với nhóm sunfat tứ diện [SO₄]²⁻; trong nước tạo phức [Cu(H₂O)₆]²⁺ màu xanh lam.',
  },
  FeSO4: {
    cation: { symbol: 'Fe', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'SO₄', coeff: 1, charge: '²⁻', polyKey: 'SO4^2-' },
    linear: 'Fe²⁺ [O=S(=O)(–O⁻)₂]²⁻',
    notation: '[Fe]²⁺ [SO₄]²⁻',
    note: 'Cation Fe²⁺ và anion sunfat [SO₄]²⁻.',
  },
  BaSO4: {
    cation: { symbol: 'Ba', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'SO₄', coeff: 1, charge: '²⁻', polyKey: 'SO4^2-' },
    linear: 'Ba²⁺ [O=S(=O)(–O⁻)₂]²⁻ (↓)',
    notation: '[Ba]²⁺ [SO₄]²⁻',
    note: 'Mạng tinh thể ion cực bền, năng lượng mạng lưới lớn vượt trội nên không tan trong nước và axit.',
  },
  NaHSO4: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'HSO₄', coeff: 1, charge: '⁻', polyKey: 'HSO4-' },
    linear: 'Na⁺ [O=S(=O)(–O⁻)–OH]',
    notation: '[Na]⁺ [HSO₄]⁻',
    note: 'Ion HSO₄⁻ còn 1 nhóm –OH axit dễ phân li nấc 2.',
  },
  Na2CO3: {
    cation: { symbol: 'Na', coeff: 2, charge: '⁺' },
    anion: { symbol: 'CO₃', coeff: 1, charge: '²⁻', polyKey: 'CO3^2-' },
    linear: '2Na⁺ [O=C(–O⁻)₂]²⁻',
    notation: '2[Na]⁺ [CO₃]²⁻',
    note: 'Anion phẳng tam giác [CO₃]²⁻ có C lai hoá sp² liên kết ion với 2 Na⁺.',
  },
  CaCO3: {
    cation: { symbol: 'Ca', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'CO₃', coeff: 1, charge: '²⁻', polyKey: 'CO3^2-' },
    linear: 'Ca²⁺ [O=C(–O⁻)₂]²⁻ (↓)',
    notation: '[Ca]²⁺ [CO₃]²⁻',
    note: 'Tinh thể đá vôi chứa mạng ion Ca²⁺ và [CO₃]²⁻.',
  },
  NaHCO3: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'HCO₃', coeff: 1, charge: '⁻', polyKey: 'HCO3-' },
    linear: 'Na⁺ [O=C(–O⁻)–OH]',
    notation: '[Na]⁺ [HCO₃]⁻',
    note: 'Anion hiđrocacbonat [HCO₃]⁻ mang đồng thời nhóm C=O, –O⁻ và –OH lưỡng tính.',
  },
  Na3PO4: {
    cation: { symbol: 'Na', coeff: 3, charge: '⁺' },
    anion: { symbol: 'PO₄', coeff: 1, charge: '³⁻', polyKey: 'PO4^3-' },
    linear: '3Na⁺ [O=P(–O⁻)₃]³⁻',
    notation: '3[Na]⁺ [PO₄]³⁻',
    note: 'Anion photphat [PO₄]³⁻ dạng tứ diện đều.',
  },
  'Ca3(PO4)2': {
    cation: { symbol: 'Ca', coeff: 3, charge: '²⁺' },
    anion: { symbol: 'PO₄', coeff: 2, charge: '³⁻', polyKey: 'PO4^3-' },
    linear: '3Ca²⁺ 2[O=P(–O⁻)₃]³⁻',
    notation: '3[Ca]²⁺ 2[PO₄]³⁻',
    note: 'Thành phần chính của quặng photphorit và xương; điện tích tổng 3(+2) + 2(−3) = 0.',
  },
  CaO: {
    cation: { symbol: 'Ca', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'O', coeff: 1, charge: '²⁻' },
    linear: 'Ca²⁺ [:O:]²⁻',
    notation: '[Ca]²⁺ [:O:]²⁻',
    note: 'Oxide Base mạng tinh thể ion kiểu NaCl, phản ứng mãnh liệt với H₂O.',
  },
  MgO: {
    cation: { symbol: 'Mg', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'O', coeff: 1, charge: '²⁻' },
    linear: 'Mg²⁺ [:O:]²⁻',
    notation: '[Mg]²⁺ [:O:]²⁻',
    note: 'Lực hút ion hai điện tích (±2) rất mạnh nên nhiệt độ nóng chảy lên tới 2852°C.',
  },
  Na2O: {
    cation: { symbol: 'Na', coeff: 2, charge: '⁺' },
    anion: { symbol: 'O', coeff: 1, charge: '²⁻' },
    linear: '2Na⁺ [:O:]²⁻',
    notation: '2[Na]⁺ [:O:]²⁻',
    note: 'Hai cation Na⁺ cân bằng với 1 anion oxit O²⁻.',
  },
  Al2O3: {
    cation: { symbol: 'Al', coeff: 2, charge: '³⁺' },
    anion: { symbol: 'O', coeff: 3, charge: '²⁻' },
    linear: '2Al³⁺ 3[:O:]²⁻',
    notation: '2[Al]³⁺ 3[:O:]²⁻',
    note: 'Tinh thể corundum cực bền cứng với tỉ lệ 2(+3) : 3(−2).',
  },
  Fe2O3: {
    cation: { symbol: 'Fe', coeff: 2, charge: '³⁺' },
    anion: { symbol: 'O', coeff: 3, charge: '²⁻' },
    linear: '2Fe³⁺ 3[:O:]²⁻',
    notation: '2[Fe]³⁺ 3[:O:]²⁻',
    note: 'Quặng hematit chứa ion Fe³⁺ và O²⁻.',
  },
  CuO: {
    cation: { symbol: 'Cu', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'O', coeff: 1, charge: '²⁻' },
    linear: 'Cu²⁺ [:O:]²⁻',
    notation: '[Cu]²⁺ [:O:]²⁻',
    note: 'Chất rắn màu đen, bị H₂/CO khử ở nhiệt độ cao.',
  },
  FeS2: {
    cation: { symbol: 'Fe', coeff: 1, charge: '²⁺' },
    anion: { symbol: 'S₂', coeff: 1, charge: '²⁻', polyKey: 'S2^2-' },
    linear: 'Fe²⁺ [⁻S–S⁻]',
    notation: '[Fe]²⁺ [S₂]²⁻',
    note: 'Quặng pirit sắt chứa cation Fe²⁺ (số oxi hoá +2) và nhóm đisunfua [⁻S–S⁻] (S có số oxi hoá −1), KHÔNG phải Fe⁴⁺!',
  },
  KMnO4: {
    cation: { symbol: 'K', coeff: 1, charge: '⁺' },
    anion: { symbol: 'MnO₄', coeff: 1, charge: '⁻', polyKey: 'MnO4-' },
    linear: 'K⁺ [O₃Mn–O⁻]',
    notation: '[K]⁺ [MnO₄]⁻',
    note: 'Mn(+7) ở tâm tứ diện của anion [MnO₄]⁻ màu tím đậm có tính oxi hoá cực mạnh.',
  },
  CH3COONa: {
    cation: { symbol: 'Na', coeff: 1, charge: '⁺' },
    anion: { symbol: 'CH₃COO', coeff: 1, charge: '⁻', polyKey: 'CH3COO-' },
    linear: '[CH₃–C(=O)–O:]⁻ Na⁺',
    notation: '[CH₃COO]⁻ [Na]⁺',
    note: 'Phần gốc hữu cơ liên kết cộng hoá trị, đầu nhóm –COO⁻ liên kết ion với Na⁺.',
  },
};

function buildMonoatomicIonBlock(
  role: 'cation' | 'anion',
  symbol: string,
  coeff: number,
  charge: string,
  prefix: string
): IonicBlockSpec {
  const lonePairs = role === 'anion' ? (['O', 'S'].includes(symbol) || HALOGENS.has(symbol) ? 4 : 0) : 0;
  return {
    role,
    coefficient: coeff,
    chargeText: charge,
    bracketLabel: `${symbol}`,
    width: 68,
    height: 64,
    nodes: [
      {
        id: `${prefix}_${symbol}`,
        symbol,
        x: 34,
        y: 32,
        lonePairs,
        color: cpk(symbol),
      },
    ],
    bonds: [],
  };
}

function buildGenericIonicPair(plain: string): IonicPairSpec | null {
  const counts = parseFormulaElements(plain);
  const syms = Object.keys(counts);
  const metal = syms.find((s) => METALS.has(s));
  if (!metal) return null;

  const restSyms = syms.filter((s) => s !== metal);
  if (restSyms.length === 1 && HALOGENS.has(restSyms[0])) {
    const x = restSyms[0];
    const mCount = counts[metal];
    const xCount = counts[x];
    const mCharge = xCount === 1 ? '⁺' : `${xCount}⁺`;
    return {
      cation: { symbol: metal, coeff: mCount, charge: mCharge },
      anion: { symbol: x, coeff: xCount, charge: '⁻' },
      linear: `${mCount > 1 ? mCount : ''}${metal}${mCharge} ${xCount > 1 ? xCount : ''}[:${x}:]⁻`,
      notation: `${mCount > 1 ? mCount : ''}[${metal}]${mCharge} ${xCount > 1 ? xCount : ''}[:${x}:]⁻`,
      note: `Hợp chất ion giữa cation kim loại ${metal}${mCharge} và anion halogenua ${x}⁻.`,
    };
  }
  return null;
}

const KNOWN_COVALENT_DIAGRAMS: Record<
  string,
  {
    linear: string;
    notes: string[];
    nodes: DiagramAtomNode[];
    bonds: DiagramBondEdge[];
    w: number;
    h: number;
  }
> = {
  H2SO4: {
    linear: 'H–O–S(=O)₂–O–H',
    notes: [
      'Cả 2 nguyên tử H đều gắn vào O tạo 2 nhóm –O–H axit linh động.',
      'S trung tâm đạt cấu hình tứ diện với 2 nối đôi S=O và 2 nối đơn S–OH.',
    ],
    w: 250,
    h: 132,
    nodes: [
      { id: 'S', symbol: 'S', x: 125, y: 66, color: cpk('S') },
      { id: 'O_top', symbol: 'O', x: 125, y: 22, lonePairs: 2, color: cpk('O') },
      { id: 'O_bot', symbol: 'O', x: 125, y: 110, lonePairs: 2, color: cpk('O') },
      { id: 'O_L', symbol: 'O', x: 75, y: 66, lonePairs: 2, color: cpk('O') },
      { id: 'O_R', symbol: 'O', x: 175, y: 66, lonePairs: 2, color: cpk('O') },
      { id: 'H_L', symbol: 'H', x: 30, y: 66, color: cpk('H') },
      { id: 'H_R', symbol: 'H', x: 220, y: 66, color: cpk('H') },
    ],
    bonds: [
      { from: 'S', to: 'O_top', order: 2 },
      { from: 'S', to: 'O_bot', order: 2 },
      { from: 'S', to: 'O_L', order: 1 },
      { from: 'S', to: 'O_R', order: 1 },
      { from: 'O_L', to: 'H_L', order: 1 },
      { from: 'O_R', to: 'H_R', order: 1 },
    ],
  },
  HNO3: {
    linear: 'H–O–N⁺(=O)–O⁻',
    notes: [
      'Nguyên tử N hoá trị V (cộng hoá trị tối đa = 4): gồm 1 nối đơn N–OH, 1 nối đôi N=O và 1 liên kết cho–nhận N→O.',
    ],
    w: 210,
    h: 124,
    nodes: [
      { id: 'H', symbol: 'H', x: 30, y: 62, color: cpk('H') },
      { id: 'O1', symbol: 'O', x: 75, y: 62, lonePairs: 2, color: cpk('O') },
      { id: 'N', symbol: 'N', x: 125, y: 62, chargeLabel: '⁺', color: cpk('N') },
      { id: 'O2', symbol: 'O', x: 175, y: 28, lonePairs: 2, color: cpk('O') },
      { id: 'O3', symbol: 'O', x: 175, y: 96, lonePairs: 3, chargeLabel: '⁻', color: cpk('O') },
    ],
    bonds: [
      { from: 'H', to: 'O1', order: 1 },
      { from: 'O1', to: 'N', order: 1 },
      { from: 'N', to: 'O2', order: 2 },
      { from: 'N', to: 'O3', order: 1, isDative: true },
    ],
  },
  H3PO4: {
    linear: 'O=P(–OH)₃',
    notes: [
      'P trung tâm liên kết với 1 O(=O) và 3 nhóm –OH (axit 3 nấc).',
    ],
    w: 240,
    h: 146,
    nodes: [
      { id: 'P', symbol: 'P', x: 120, y: 74, color: cpk('P') },
      { id: 'O1', symbol: 'O', x: 120, y: 26, lonePairs: 2, color: cpk('O') },
      { id: 'O2', symbol: 'O', x: 72, y: 74, lonePairs: 2, color: cpk('O') },
      { id: 'H2', symbol: 'H', x: 28, y: 74, color: cpk('H') },
      { id: 'O3', symbol: 'O', x: 168, y: 74, lonePairs: 2, color: cpk('O') },
      { id: 'H3', symbol: 'H', x: 212, y: 74, color: cpk('H') },
      { id: 'O4', symbol: 'O', x: 120, y: 112, lonePairs: 2, color: cpk('O') },
      { id: 'H4', symbol: 'H', x: 162, y: 128, color: cpk('H') },
    ],
    bonds: [
      { from: 'P', to: 'O1', order: 2 },
      { from: 'P', to: 'O2', order: 1 },
      { from: 'O2', to: 'H2', order: 1 },
      { from: 'P', to: 'O3', order: 1 },
      { from: 'O3', to: 'H3', order: 1 },
      { from: 'P', to: 'O4', order: 1 },
      { from: 'O4', to: 'H4', order: 1 },
    ],
  },
  HCl: {
    linear: 'H–Cl',
    notes: ['Liên kết cộng hoá trị phân cực mạnh về phía Cl (Δχ = 0,96), phân li hoàn toàn trong nước.'],
    w: 150,
    h: 72,
    nodes: [
      { id: 'H', symbol: 'H', x: 45, y: 36, color: cpk('H') },
      { id: 'Cl', symbol: 'Cl', x: 105, y: 36, lonePairs: 3, color: cpk('Cl') },
    ],
    bonds: [{ from: 'H', to: 'Cl', order: 1 }],
  },
  CO2: {
    linear: 'O=C=O',
    notes: ['Phân tử thẳng (180°, C lai hoá sp), hai mômen lưỡng cực C=O ngược chiều triệt tiêu nhau.'],
    w: 196,
    h: 72,
    nodes: [
      { id: 'O1', symbol: 'O', x: 42, y: 36, lonePairs: 2, color: cpk('O') },
      { id: 'C', symbol: 'C', x: 98, y: 36, color: cpk('C') },
      { id: 'O2', symbol: 'O', x: 154, y: 36, lonePairs: 2, color: cpk('O') },
    ],
    bonds: [
      { from: 'O1', to: 'C', order: 2 },
      { from: 'C', to: 'O2', order: 2 },
    ],
  },
  SO2: {
    linear: 'O=S=O',
    notes: ['Cấu trúc gấp khúc ~119° (S lai hoá sp² còn 1 cặp e⁻ tự do), phân tử phân cực nên tan nhiều trong nước.'],
    w: 190,
    h: 98,
    nodes: [
      { id: 'S', symbol: 'S', x: 95, y: 34, lonePairs: 1, color: cpk('S') },
      { id: 'O1', symbol: 'O', x: 42, y: 74, lonePairs: 2, color: cpk('O') },
      { id: 'O2', symbol: 'O', x: 148, y: 74, lonePairs: 2, color: cpk('O') },
    ],
    bonds: [
      { from: 'S', to: 'O1', order: 2 },
      { from: 'S', to: 'O2', order: 2 },
    ],
  },
  SO3: {
    linear: 'O=S(=O)=O',
    notes: ['Tam giác phẳng đối xứng (120°, S lai hoá sp²), phản ứng mãnh liệt với H₂O tạo H₂SO₄.'],
    w: 190,
    h: 112,
    nodes: [
      { id: 'S', symbol: 'S', x: 95, y: 62, color: cpk('S') },
      { id: 'O1', symbol: 'O', x: 95, y: 20, lonePairs: 2, color: cpk('O') },
      { id: 'O2', symbol: 'O', x: 44, y: 88, lonePairs: 2, color: cpk('O') },
      { id: 'O3', symbol: 'O', x: 146, y: 88, lonePairs: 2, color: cpk('O') },
    ],
    bonds: [
      { from: 'S', to: 'O1', order: 2 },
      { from: 'S', to: 'O2', order: 2 },
      { from: 'S', to: 'O3', order: 2 },
    ],
  },
  H2O: {
    linear: 'H–O–H',
    notes: ['Hình chữ V (104,5°), 2 cặp e⁻ tự do trên nguyên tử O nén góc liên kết nhỏ hơn góc tứ diện chuẩn.'],
    w: 176,
    h: 96,
    nodes: [
      { id: 'O', symbol: 'O', x: 88, y: 32, lonePairs: 2, color: cpk('O') },
      { id: 'H1', symbol: 'H', x: 40, y: 70, color: cpk('H') },
      { id: 'H2', symbol: 'H', x: 136, y: 70, color: cpk('H') },
    ],
    bonds: [
      { from: 'O', to: 'H1', order: 1 },
      { from: 'O', to: 'H2', order: 1 },
    ],
  },
  NH3: {
    linear: 'NH₃ (H–NH–H)',
    notes: ['Chóp tam giác (107,3°), N còn 1 cặp e⁻ tự do đóng vai trò chất nhận H⁺ (tính bazơ).'],
    w: 186,
    h: 106,
    nodes: [
      { id: 'N', symbol: 'N', x: 93, y: 32, lonePairs: 1, color: cpk('N') },
      { id: 'H1', symbol: 'H', x: 38, y: 78, color: cpk('H') },
      { id: 'H2', symbol: 'H', x: 93, y: 84, color: cpk('H') },
      { id: 'H3', symbol: 'H', x: 148, y: 78, color: cpk('H') },
    ],
    bonds: [
      { from: 'N', to: 'H1', order: 1 },
      { from: 'N', to: 'H2', order: 1 },
      { from: 'N', to: 'H3', order: 1 },
    ],
  },
  CH3COOH: {
    linear: 'CH₃–C(=O)–O–H',
    notes: ['Nhóm cacboxyl –COOH gồm nhóm C=O liên hợp với –OH làm tăng rõ rệt tính axit của H(–OH).'],
    w: 230,
    h: 112,
    nodes: [
      { id: 'C1', symbol: 'CH₃', x: 42, y: 74, color: cpk('C') },
      { id: 'C2', symbol: 'C', x: 106, y: 74, color: cpk('C') },
      { id: 'O1', symbol: 'O', x: 106, y: 26, lonePairs: 2, color: cpk('O') },
      { id: 'O2', symbol: 'O', x: 158, y: 74, lonePairs: 2, color: cpk('O') },
      { id: 'H', symbol: 'H', x: 202, y: 74, color: cpk('H') },
    ],
    bonds: [
      { from: 'C1', to: 'C2', order: 1 },
      { from: 'C2', to: 'O1', order: 2 },
      { from: 'C2', to: 'O2', order: 1 },
      { from: 'O2', to: 'H', order: 1 },
    ],
  },
  C2H5OH: {
    linear: 'CH₃–CH₂–O–H',
    notes: ['Nhóm –OH gắn vào nguyên tử C no (lai hoá sp³) tạo liên kết Hydrogen giữa các phân tử ancol.'],
    w: 230,
    h: 82,
    nodes: [
      { id: 'C1', symbol: 'CH₃', x: 38, y: 42, color: cpk('C') },
      { id: 'C2', symbol: 'CH₂', x: 96, y: 42, color: cpk('C') },
      { id: 'O', symbol: 'O', x: 150, y: 42, lonePairs: 2, color: cpk('O') },
      { id: 'H', symbol: 'H', x: 196, y: 42, color: cpk('H') },
    ],
    bonds: [
      { from: 'C1', to: 'C2', order: 1 },
      { from: 'C2', to: 'O', order: 1 },
      { from: 'O', to: 'H', order: 1 },
    ],
  },
  CH3COOC2H5: {
    linear: 'CH₃–C(=O)–O–CH₂–CH₃',
    notes: ['Liên kết este –COO– hình thành từ phản ứng giữa axit axetic và etanol.'],
    w: 280,
    h: 110,
    nodes: [
      { id: 'C1', symbol: 'CH₃', x: 36, y: 72, color: cpk('C') },
      { id: 'C2', symbol: 'C', x: 96, y: 72, color: cpk('C') },
      { id: 'O1', symbol: 'O', x: 96, y: 24, lonePairs: 2, color: cpk('O') },
      { id: 'O2', symbol: 'O', x: 148, y: 72, lonePairs: 2, color: cpk('O') },
      { id: 'C3', symbol: 'CH₂', x: 200, y: 72, color: cpk('C') },
      { id: 'C4', symbol: 'CH₃', x: 252, y: 72, color: cpk('C') },
    ],
    bonds: [
      { from: 'C1', to: 'C2', order: 1 },
      { from: 'C2', to: 'O1', order: 2 },
      { from: 'C2', to: 'O2', order: 1 },
      { from: 'O2', to: 'C3', order: 1 },
      { from: 'C3', to: 'C4', order: 1 },
    ],
  },
  C2H4: {
    linear: 'CH₂=CH₂',
    notes: ['Mỗi C lai hoá sp² (120°), 1 liên kết σ và 1 liên kết π phẳng.'],
    w: 170,
    h: 72,
    nodes: [
      { id: 'C1', symbol: 'CH₂', x: 50, y: 36, color: cpk('C') },
      { id: 'C2', symbol: 'CH₂', x: 120, y: 36, color: cpk('C') },
    ],
    bonds: [{ from: 'C1', to: 'C2', order: 2 }],
  },
  C2H2: {
    linear: 'H–C≡C–H',
    notes: ['Phân tử thẳng (180°), 1 liên kết σ và 2 liên kết π trực giao.'],
    w: 204,
    h: 72,
    nodes: [
      { id: 'H1', symbol: 'H', x: 28, y: 36, color: cpk('H') },
      { id: 'C1', symbol: 'C', x: 76, y: 36, color: cpk('C') },
      { id: 'C2', symbol: 'C', x: 128, y: 36, color: cpk('C') },
      { id: 'H2', symbol: 'H', x: 176, y: 36, color: cpk('H') },
    ],
    bonds: [
      { from: 'H1', to: 'C1', order: 1 },
      { from: 'C1', to: 'C2', order: 3 },
      { from: 'C2', to: 'H2', order: 1 },
    ],
  },
  C6H6: {
    linear: 'C₆H₆ (Vòng benzen 6 cạnh đều)',
    notes: ['6 nguyên tử C lai hoá sp² nằm trên cùng mặt phẳng với hệ liên hợp π vòng kín (bậc liên kết 1,5).'],
    w: 180,
    h: 150,
    nodes: [
      { id: 'C1', symbol: 'CH', x: 90, y: 24, color: cpk('C') },
      { id: 'C2', symbol: 'CH', x: 136, y: 50, color: cpk('C') },
      { id: 'C3', symbol: 'CH', x: 136, y: 100, color: cpk('C') },
      { id: 'C4', symbol: 'CH', x: 90, y: 126, color: cpk('C') },
      { id: 'C5', symbol: 'CH', x: 44, y: 100, color: cpk('C') },
      { id: 'C6', symbol: 'CH', x: 44, y: 50, color: cpk('C') },
    ],
    bonds: [
      { from: 'C1', to: 'C2', order: 2, aromatic: true },
      { from: 'C2', to: 'C3', order: 1, aromatic: true },
      { from: 'C3', to: 'C4', order: 2, aromatic: true },
      { from: 'C4', to: 'C5', order: 1, aromatic: true },
      { from: 'C5', to: 'C6', order: 2, aromatic: true },
      { from: 'C6', to: 'C1', order: 1, aromatic: true },
    ],
  },
};

export function buildCompoundStructuralDiagram(rawFormula: string): CompoundStructuralDiagram {
  const plain = normalizeFormulaPlain(rawFormula);
  const sub = formatPlainToSubscript(plain);

  // 1. Check Ionic compounds first
  const ionicSpec = KNOWN_IONIC_MAP[plain] ?? buildGenericIonicPair(plain);
  if (ionicSpec) {
    const catBlock: IonicBlockSpec = ionicSpec.cation.polyKey
      ? (() => {
          const poly = buildPolyatomicGroupNodes(ionicSpec.cation.polyKey!, 'cat')!;
          return {
            role: 'cation',
            coefficient: ionicSpec.cation.coeff,
            chargeText: ionicSpec.cation.charge,
            bracketLabel: ionicSpec.cation.symbol,
            nodes: poly.nodes,
            bonds: poly.bonds,
            width: poly.w,
            height: poly.h,
          };
        })()
      : buildMonoatomicIonBlock(
          'cation',
          ionicSpec.cation.symbol,
          ionicSpec.cation.coeff,
          ionicSpec.cation.charge,
          'cat'
        );

    const anBlock: IonicBlockSpec = ionicSpec.anion.polyKey
      ? (() => {
          const poly = buildPolyatomicGroupNodes(ionicSpec.anion.polyKey!, 'an')!;
          return {
            role: 'anion',
            coefficient: ionicSpec.anion.coeff,
            chargeText: ionicSpec.anion.charge,
            bracketLabel: ionicSpec.anion.symbol,
            nodes: poly.nodes,
            bonds: poly.bonds,
            width: poly.w,
            height: poly.h,
          };
        })()
      : buildMonoatomicIonBlock(
          'anion',
          ionicSpec.anion.symbol,
          ionicSpec.anion.coeff,
          ionicSpec.anion.charge,
          'an'
        );

    const totalW = catBlock.width + anBlock.width + 78;
    const totalH = Math.max(catBlock.height, anBlock.height) + 28;
    return {
      formulaSubscript: sub,
      bondingType: 'ionic',
      bondingLabelVi: 'Hợp chất Ion (CTCT biểu diễn cặp Cation – Anion trong ngoặc vuông)',
      linearFormulaText: ionicSpec.linear,
      ionicNotationText: ionicSpec.notation,
      structuralNotes: [ionicSpec.note],
      ionicBlocks: [catBlock, anBlock],
      viewWidth: totalW,
      viewHeight: totalH,
    };
  }

  // 2. Known covalent diagrams
  const cov = KNOWN_COVALENT_DIAGRAMS[plain];
  if (cov) {
    return {
      formulaSubscript: sub,
      bondingType: 'covalent',
      bondingLabelVi: 'Hợp chất Cộng hoá trị (Liên kết cặp electron dùng chung)',
      linearFormulaText: cov.linear,
      structuralNotes: cov.notes,
      covalentNodes: cov.nodes,
      covalentBonds: cov.bonds,
      viewWidth: cov.w,
      viewHeight: cov.h,
    };
  }

  // 3. Generic fallback diatomic / simple elemental / fallback node representation
  const counts = parseFormulaElements(plain);
  const syms = Object.keys(counts);
  if (syms.length === 1 && counts[syms[0]] === 2) {
    const el = syms[0];
    const order: 1 | 2 | 3 = el === 'N' ? 3 : el === 'O' ? 2 : 1;
    const symBond = order === 3 ? '≡' : order === 2 ? '=' : '–';
    return {
      formulaSubscript: sub,
      bondingType: 'covalent',
      bondingLabelVi: 'Phân tử đơn chất cộng hoá trị không phân cực',
      linearFormulaText: `${el}${symBond}${el}`,
      structuralNotes: [
        `Hai nguyên tử ${el} góp chung ${order} cặp electron (liên kết ${
          order === 3 ? 'ba 1σ + 2π' : order === 2 ? 'đôi 1σ + 1π' : 'đơn 1σ'
        }).`,
      ],
      covalentNodes: [
        { id: 'A1', symbol: el, x: 46, y: 36, color: cpk(el) },
        { id: 'A2', symbol: el, x: 118, y: 36, color: cpk(el) },
      ],
      covalentBonds: [{ from: 'A1', to: 'A2', order }],
      viewWidth: 164,
      viewHeight: 72,
    };
  }

  if (syms.length === 1) {
    const el = syms[0];
    const isMetal = METALS.has(el);
    return {
      formulaSubscript: sub,
      bondingType: 'metallic_or_atomic',
      bondingLabelVi: isMetal ? 'Đơn chất Kim loại (Mạng tinh thể kim loại)' : 'Đơn chất nguyên tử',
      linearFormulaText: isMetal ? `[Mⁿ⁺ · n e⁻] (${el})` : el,
      structuralNotes: [
        isMetal
          ? `Các cation ${el}ⁿ⁺ dao động tại nút mạng tinh thể trong "biển electron tự do".`
          : `Nguyên tử tự do / mạng tinh thể cộng hoá trị ${el}.`,
      ],
      covalentNodes: [{ id: 'A1', symbol: el, x: 82, y: 36, color: cpk(el) }],
      covalentBonds: [],
      viewWidth: 164,
      viewHeight: 72,
    };
  }

  // Generic formula display for arbitrary polyatomic formulas
  return {
    formulaSubscript: sub,
    bondingType: syms.some((s) => METALS.has(s)) ? 'ionic' : 'covalent',
    bondingLabelVi: syms.some((s) => METALS.has(s))
      ? 'Hợp chất vô cơ / Ion tổng quát'
      : 'Hợp chất cộng hoá trị tổng quát',
    linearFormulaText: sub,
    structuralNotes: [
      `Thành phần gồm ${Object.entries(counts)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ')}. Nhập hoặc mở phân tử trong "Phân tử 3D" để dựng liên kết chi tiết.`,
    ],
    covalentNodes: syms.map((s, idx) => ({
      id: `N${idx}`,
      symbol: (counts[s] ?? 1) > 1 ? `${s}${toSubscriptNumber(counts[s])}` : s,
      x: 42 + idx * 58,
      y: 36,
      color: cpk(s),
    })),
    covalentBonds: syms.slice(0, -1).map((_, idx) => ({
      from: `N${idx}`,
      to: `N${idx + 1}`,
      order: 1 as const,
    })),
    viewWidth: Math.max(160, syms.length * 64 + 28),
    viewHeight: 72,
  };
}

export function analyzeCompoundFull(rawFormula: string, molarity = 0.1): FullCompoundReport {
  const plain = normalizeFormulaPlain(rawFormula);
  const elementCounts = parseFormulaElements(plain);
  const molarMass = computeMolarMassFromCounts(elementCounts);
  const classification = classifyCompound(plain);
  const functionalGroups = detectFunctionalGroupsFromFormula(plain);
  const ph = computeCompoundPh(plain, molarity);
  const structure = buildCompoundStructuralDiagram(plain);

  return {
    classification,
    functionalGroups,
    ph,
    structure,
    elementCounts,
    molarMass,
  };
}

export const CURATED_COMPOUND_CHIPS: Array<{
  formula: string;
  label: string;
  groupTag: string;
}> = [
  { formula: 'H2SO4', label: 'H₂SO₄', groupTag: 'Acid mạnh' },
  { formula: 'CH3COOH', label: 'CH₃COOH', groupTag: 'Acid hữu cơ · -COOH' },
  { formula: 'NaOH', label: 'NaOH', groupTag: 'Base / Hydroxide ion' },
  { formula: 'Ca(OH)2', label: 'Ca(OH)₂', groupTag: 'Base / Hydroxide' },
  { formula: 'Al(OH)3', label: 'Al(OH)₃', groupTag: 'Hydroxide lưỡng tính' },
  { formula: 'CO2', label: 'CO₂', groupTag: 'Oxide Acid' },
  { formula: 'CaO', label: 'CaO', groupTag: 'Oxide Base' },
  { formula: 'Al2O3', label: 'Al₂O₃', groupTag: 'Oxide lưỡng tính' },
  { formula: 'NaCl', label: 'NaCl', groupTag: 'Muối · Ion' },
  { formula: 'NH4Cl', label: 'NH₄Cl', groupTag: 'Muối · Cho–nhận & Ion' },
  { formula: 'CuSO4', label: 'CuSO₄', groupTag: 'Muối · Ion đa nguyên tử' },
  { formula: 'Na2CO3', label: 'Na₂CO₃', groupTag: 'Muối kiềm · pH > 7' },
  { formula: 'C2H5OH', label: 'C₂H₅OH', groupTag: 'Ancol · -OH' },
  { formula: 'CH3COOC2H5', label: 'CH₃COOC₂H₅', groupTag: 'Este · -COO-' },
];
