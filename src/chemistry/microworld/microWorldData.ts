import { getElementBySymbol } from '../elements';
import type { AtomRecord, BondRecord, MoleculeData } from '../types';

export type MicroGroupId =
  | 'atoms_electrons'
  | 'orbitals_overlap'
  | 'bonds_3d'
  | 'geometry_polarity'
  | 'intermolecular_3d'
  | 'reaction_dynamics_3d';

export interface MicroGroupSpec {
  id: MicroGroupId;
  index: string;
  titleVi: string;
  subtitleVi: string;
  badgeText: string;
}

export const MICRO_WORLD_GROUPS: MicroGroupSpec[] = [
  {
    id: 'atoms_electrons',
    index: '01',
    titleVi: 'Nguyên tử & Cấu trúc electron',
    subtitleVi: 'Hạt nhân p/n, lớp vỏ K–Q, phân lớp s/p/d/f và trạng thái ion',
    badgeText: 'Bohr 3D · Hund',
  },
  {
    id: 'orbitals_overlap',
    index: '02',
    titleVi: 'Orbital & Sự xen phủ',
    subtitleVi: 'Hàm sóng s, p, d, f · Lai hoá sp/sp²/sp³ · Liên kết σ, π, δ',
    badgeText: 'ψ(r,θ,φ) · Morse',
  },
  {
    id: 'bonds_3d',
    index: '03',
    titleVi: 'Các loại liên kết hoá học',
    subtitleVi: 'Cộng hoá trị phân cực/không phân cực, cho-nhận, ion & kim loại',
    badgeText: 'Covalent · Ionic · Metallic',
  },
  {
    id: 'geometry_polarity',
    index: '04',
    titleVi: 'Hình học VSEPR & Tính chất',
    subtitleVi: 'AXₙEₘ, góc liên kết, vectơ lưỡng cực δ⁺/δ⁻ và nhiệt độ sôi',
    badgeText: 'VSEPR · Dipole',
  },
  {
    id: 'intermolecular_3d',
    index: '05',
    titleVi: 'Tương tác giữa các phân tử',
    subtitleVi: 'Liên kết Hydrogen, lưỡng cực–lưỡng cực, London & ion–lưỡng cực',
    badgeText: 'H-Bond · vdW',
  },
  {
    id: 'reaction_dynamics_3d',
    index: '06',
    titleVi: 'Biến đổi cấu trúc phản ứng',
    subtitleVi: 'Quỹ đạo 3D phá vỡ – tái tạo liên kết & nghịch đảo lai hoá theo timeline',
    badgeText: '3D Trajectory',
  },
];

export type GradeLevel = '11' | '12';

export interface CurriculumTopicSpec {
  id: string;
  grade: GradeLevel;
  order: number;
  titleVi: string;
  shortDescVi: string;
  modeKind: 'hybrid_3d_calc' | 'instrument_calc' | 'pure_3d_first';
  default3dPresetKey?: string;
  conceptsVi: string[];
}

export const GRADE_11_TOPICS: CurriculumTopicSpec[] = [
  {
    id: 'g11_equilibrium',
    grade: '11',
    order: 1,
    titleVi: 'Cân bằng hóa học',
    shortDescVi: 'Thuận nghịch, Kc, Q vs Kc & chuyển dịch Le Chatelier',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'nh3',
    conceptsVi: ['Hằng số cân bằng Kc', 'Bảng ICE 3 dòng', 'Nguyên lý Le Chatelier (T, P, C)'],
  },
  {
    id: 'g11_acid_base',
    grade: '11',
    order: 2,
    titleVi: 'Acid – Base & pH',
    shortDescVi: 'Thuyết Brønsted–Lowry, pH, đệm & đường cong chuẩn độ',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'h3o_plus',
    conceptsVi: ['Acid/Base Brønsted–Lowry', 'Cân bằng Ka/Kb & thủy phân', 'Máy đo pH & Chuẩn độ'],
  },
  {
    id: 'g11_nitrogen',
    grade: '11',
    order: 3,
    titleVi: 'Nitrogen & Hợp chất',
    shortDescVi: 'N₂ liên kết ba, NH₃ chóp tam giác, muối ammonium & HNO₃',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'hno3_planar',
    conceptsVi: ['Liên kết N≡N (945 kJ/mol)', 'Haber–Bosch NH₃', 'Bảo toàn e⁻ HNO₃ + Kim loại'],
  },
  {
    id: 'g11_sulfur',
    grade: '11',
    order: 4,
    titleVi: 'Sulfur & Sulfuric acid',
    shortDescVi: 'Vòng S₈ vương miện, SO₂ góc 119° & H₂SO₄ đặc / oleum',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 's8_crown',
    conceptsVi: ['Cấu trúc vương miện S₈', 'Quy trình tiếp xúc SO₂ → SO₃', 'Pha loãng & chuẩn độ Oleum'],
  },
  {
    id: 'g11_hydrocarbon',
    grade: '11',
    order: 5,
    titleVi: 'Hydrocarbon',
    shortDescVi: 'Alkane, alkene, alkyne, arene · Đồng phân cis/trans & lai hoá',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'benzene',
    conceptsVi: ['Lai hoá sp³ / sp² / sp', 'Quy tắc Markovnikov & Zaitsev', 'Vòng thơm cộng hưởng C₆H₆'],
  },
  {
    id: 'g11_derivatives',
    grade: '11',
    order: 6,
    titleVi: 'Dẫn xuất hydrocarbon',
    shortDescVi: 'Alcohol, phenol, aldehyde, ketone & carboxylic acid',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'phenol',
    conceptsVi: ['Liên kết Hydrogen liên phân tử', 'Liên hợp p–π trong Phenol', 'Tráng bạc Tollens & nhóm –COOH'],
  },
  {
    id: 'g11_organic_rxn',
    grade: '11',
    order: 7,
    titleVi: 'Phản ứng hữu cơ',
    shortDescVi: 'Cơ chế thế, cộng, tách, oxi hóa & đốt cháy kèm ΔH°',
    modeKind: 'pure_3d_first',
    default3dPresetKey: 'rxn_addition',
    conceptsVi: ['Thế SN2 & Gốc tự do', 'Cộng AE vào nối đôi C=C', 'Độ bền gốc tự do / cacbocation'],
  },
  {
    id: 'g11_organic_analysis',
    grade: '11',
    order: 8,
    titleVi: 'Phân tích hữu cơ',
    shortDescVi: 'Xác định CTPT từ đốt cháy, độ bất bão hòa k (IHD) & nhóm chức',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'aspirin',
    conceptsVi: ['Phân tích %C, %H, %O, %N', 'Độ bất bão hòa k = (2C+2−H−X+N)/2', 'Dự đoán CTCT từ nhóm chức'],
  },
  {
    id: 'g11_spectroscopy',
    grade: '11',
    order: 9,
    titleVi: 'Phổ phân tích (IR & MS)',
    shortDescVi: 'Phổ hồng ngoại IR (cm⁻¹), khối phổ MS (m/z) & dò đỉnh liên kết',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'ethyl_acetate',
    conceptsVi: ['Dao động O–H, C=O, N–H trên IR', 'Mảnh phân tử [M]⁺ & mảnh cơ bản MS', 'Liên kết đỉnh phổ IR/MS với 3D'],
  },
];

export const GRADE_12_TOPICS: CurriculumTopicSpec[] = [
  {
    id: 'g12_ester_lipid',
    grade: '12',
    order: 1,
    titleVi: 'Ester – Lipid',
    shortDescVi: 'Este hóa thuận nghịch, thủy phân, xà phòng hóa & chỉ số chất béo',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'ethyl_acetate',
    conceptsVi: ['Cân bằng este hóa Kc ≈ 4', 'Phản ứng xà phòng hóa không thuận nghịch', 'Chỉ số acid, xà phòng hóa & iot'],
  },
  {
    id: 'g12_carbohydrate',
    grade: '12',
    order: 2,
    titleVi: 'Carbohydrate',
    shortDescVi: 'Glucose α/β-pyranose, fructose, sucrose, tinh bột & cellulose',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'glucose_alpha',
    conceptsVi: ['Dạng mạch vòng 6 cạnh vs mạch hở', 'Liên kết glycoside α-1,4 và β-1,4', 'Hiệu suất lên men & thủy phân'],
  },
  {
    id: 'g12_nitrogen_org',
    grade: '12',
    order: 3,
    titleVi: 'Hợp chất chứa Nitrogen',
    shortDescVi: 'Amine, amino acid (điểm đẳng điện pI), peptide & protein',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'peptide_gly_ala',
    conceptsVi: ['Lực bazơ amine bậc 1–2–3 & anilin', 'Ion lưỡng cực & điểm đẳng điện pI', 'Liên kết peptit –CO–NH– phẳng'],
  },
  {
    id: 'g12_polymer',
    grade: '12',
    order: 4,
    titleVi: 'Polymer & Vật liệu',
    shortDescVi: 'Trùng hợp, trùng ngưng, hệ số n & đồng trùng hợp cao su',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'pe_oligomer',
    conceptsVi: ['Trùng hợp mạch nối đôi (PE, PVC)', 'Trùng ngưng tách H₂O (Nylon-6,6, PET)', 'Hệ số polymer hóa n & tỉ lệ mắt xích'],
  },
  {
    id: 'g12_electrochemistry',
    grade: '12',
    order: 5,
    titleVi: 'Điện hóa học & Điện phân',
    shortDescVi: 'Pin điện hóa Galvani, phương trình Nernst & định luật Faraday',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'metal_cu_fcc',
    conceptsVi: ['Thế điện cực chuẩn E° & ΔE°pin', 'Phương trình Nernst theo nồng độ', 'Định luật Faraday m = AIt/(nF)'],
  },
  {
    id: 'g12_corrosion',
    grade: '12',
    order: 6,
    titleVi: 'Ăn mòn kim loại',
    shortDescVi: 'Ăn mòn hóa học vs điện hóa học (pin Fe–C) & bảo vệ catot',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'metal_fe_bcc',
    conceptsVi: ['Pin vi mô Fe–C trong ẩm', 'Dòng electron từ Anode hy sinh Zn', 'So sánh tốc độ ăn mòn'],
  },
  {
    id: 'g12_metals',
    grade: '12',
    order: 7,
    titleVi: 'Kim loại & Tinh thể',
    shortDescVi: 'Mạng tinh thể BCC, FCC, HCP, dãy điện hóa & phương pháp điều chế',
    modeKind: 'hybrid_3d_calc',
    default3dPresetKey: 'metal_cu_fcc',
    conceptsVi: ['Mạng tinh thể kim loại 3D', 'Độ đặc khít 68% vs 74%', 'Thủy luyện · Nhiệt luyện · Điện phân'],
  },
  {
    id: 'g12_complexes',
    grade: '12',
    order: 8,
    titleVi: 'Phức chất',
    shortDescVi: 'Ion trung tâm, phối tử, hình học 3D & tách mức năng lượng d',
    modeKind: 'pure_3d_first',
    default3dPresetKey: 'complex_cu_nh3',
    conceptsVi: ['Số phối trí 2, 4, 6', 'Bát diện · Vuông phẳng · Tứ diện', 'Tách năng lượng Δo & màu sắc'],
  },
  {
    id: 'g12_industrial',
    grade: '12',
    order: 9,
    titleVi: 'Hóa học công nghiệp',
    shortDescVi: 'Luyện kim gang thép, phân bón, hóa dầu & quy trình Chlor-Alkali',
    modeKind: 'instrument_calc',
    default3dPresetKey: 'urea_3d',
    conceptsVi: ['Lò cao luyện gang & thép', 'Chuỗi NH₃ → Urê / Supephotphat', 'Điện phân NaCl màng ngăn (Chlor-Alkali)'],
  },
];

export const ALL_CURRICULUM_TOPICS: CurriculumTopicSpec[] = [...GRADE_11_TOPICS, ...GRADE_12_TOPICS];

function buildCenteredMolecule(
  id: string,
  formula: string,
  name: string,
  nameEn: string,
  iupacName: string,
  category: string,
  description: string,
  rawAtoms: Array<[string, number, number, number, number?]>,
  rawBonds: Array<[number, number, 1 | 2 | 3, boolean?]>
): MoleculeData {
  const n = rawAtoms.length || 1;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const [, x, y, z] of rawAtoms) {
    cx += x;
    cy += y;
    cz += z;
  }
  cx /= n;
  cy /= n;
  cz /= n;

  let mw = 0;
  const atoms: AtomRecord[] = rawAtoms.map(([sym, x, y, z, charge], idx) => {
    const el = getElementBySymbol(sym);
    mw += el.atomicMass;
    return {
      id: idx,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number((x - cx).toFixed(4)),
      y: Number((y - cy).toFixed(4)),
      z: Number((z - cz).toFixed(4)),
      charge,
      label: `${el.symbol}${idx + 1}`,
    };
  });

  const bonds: BondRecord[] = rawBonds.map(([a, b, order, aromatic], idx) => ({
    id: idx,
    a,
    b,
    order,
    aromatic,
  }));

  return {
    id,
    formula,
    canonicalFormula: formula,
    name,
    nameEn,
    iupacName,
    category,
    source: 'verified_reference',
    sourceDetail: 'Thư viện chuyên sâu Thế giới Vi mô 3D (ChemLab 11–12)',
    molecularWeight: Number(mw.toFixed(3)),
    description,
    atoms,
    bonds,
  };
}

// =========================================================================
// SPECIALIZED 3D STRUCTURES: Complexes, Crystals, Curriculum Molecules
// =========================================================================

export const SPECIALIZED_3D_MODELS: Record<string, MoleculeData> = {
  n2_triple: buildCenteredMolecule(
    'n2_triple',
    'N2',
    'Khí Nitơ (N≡N · Liên kết ba)',
    'Dinitrogen',
    'dinitrogen',
    'Liên kết cộng hoá trị không phân cực',
    'Hai nguyên tử N nối bằng 1 liên kết σ và 2 liên kết π (năng lượng liên kết 945 kJ/mol, trơ ở nhiệt độ thường).',
    [
      ['N', -0.55, 0, 0],
      ['N', 0.55, 0, 0],
    ],
    [[0, 1, 3]]
  ),
  nh3: buildCenteredMolecule(
    'nh3',
    'NH3',
    'Amoniac (NH₃ · Chóp tam giác 107°)',
    'Ammonia',
    'azane',
    'Hóa 11 · Nitrogen',
    'Nguyên tử N lai hoá sp³ còn 1 cặp electron tự do nén góc H–N–H xuống 107°, dễ nhận proton tạo NH₄⁺ hoặc phối trí với Cu²⁺.',
    [
      ['N', 0, 0.36, 0],
      ['H', 0.94, -0.08, 0],
      ['H', -0.47, -0.08, 0.81],
      ['H', -0.47, -0.08, -0.81],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ]
  ),
  nh4_plus: buildCenteredMolecule(
    'nh4_plus',
    'NH4+',
    'Ion Amoni (NH₄⁺ · Liên kết cho – nhận)',
    'Ammonium Ion',
    'azanium',
    'Liên kết cho – nhận (Coordinate)',
    'Cặp electron chưa chia trên N tạo liên kết cho–nhận với H⁺; cả 4 liên kết N–H trở nên tương đương theo hình học tứ diện 109,5°.',
    [
      ['N', 0, 0, 0, 1],
      ['H', 0.59, 0.59, 0.59],
      ['H', -0.59, -0.59, 0.59],
      ['H', -0.59, 0.59, -0.59],
      ['H', 0.59, -0.59, -0.59],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
    ]
  ),
  h3o_plus: buildCenteredMolecule(
    'h3o_plus',
    'H3O+',
    'Ion Hydroni (H₃O⁺ · Acid Brønsted)',
    'Hydronium Ion',
    'oxidanium',
    'Hóa 11 · Acid–Base',
    'Phân tử H₂O nhận proton H⁺ tạo cấu trúc chóp tam giác đáy đều (góc ~113°).',
    [
      ['O', 0, 0.25, 0, 1],
      ['H', 0.92, -0.1, 0],
      ['H', -0.46, -0.1, 0.8],
      ['H', -0.46, -0.1, -0.8],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ]
  ),
  hno3_planar: buildCenteredMolecule(
    'hno3_planar',
    'HNO3',
    'Axit Nitric (HNO₃ · Phẳng sp²)',
    'Nitric Acid',
    'nitric acid',
    'Hóa 11 · Nitrogen',
    'Nguyên tử N trung tâm ở trạng thái lai hoá sp² (cộng hưởng phẳng giữa hai liên kết N–O và nhóm –OH), có số oxi hoá +5 cao nhất.',
    [
      ['N', 0, 0, 0, 1],
      ['O', 1.08, 0.62, 0],
      ['O', -1.08, 0.62, 0, -1],
      ['O', 0, -1.36, 0],
      ['H', 0.88, -1.75, 0],
    ],
    [
      [0, 1, 2],
      [0, 2, 1],
      [0, 3, 1],
      [3, 4, 1],
    ]
  ),
  s8_crown: buildCenteredMolecule(
    's8_crown',
    'S8',
    'Lưu huỳnh đơn chất (Vòng vương miện S₈)',
    'Cyclooctasulfur',
    'octathiocane',
    'Hóa 11 · Sulfur',
    'Dạng thù hình bền nhất của lưu huỳnh ở nhiệt độ phòng: vòng 8 nguyên tử gấp khúc dạng vương miện với góc S–S–S ≈ 108°.',
    Array.from({ length: 8 }, (_, i): [string, number, number, number] => {
      const ang = (i * Math.PI) / 4;
      const r = 1.92;
      const z = i % 2 === 0 ? 0.48 : -0.48;
      return ['S', Number((r * Math.cos(ang)).toFixed(3)), Number((r * Math.sin(ang)).toFixed(3)), z];
    }),
    Array.from({ length: 8 }, (_, i): [number, number, 1] => [i, (i + 1) % 8, 1])
  ),
  so2_bent: buildCenteredMolecule(
    'so2_bent',
    'SO2',
    'Lưu huỳnh đioxit (SO₂ · Góc 119°)',
    'Sulfur Dioxide',
    'sulfur dioxide',
    'Hóa 11 · Sulfur',
    'Lưu huỳnh lai hoá sp² có 1 cặp electron tự do tạo phân tử góc phân cực (119,5°), mang số oxi hoá trung gian +4 (vừa oxi hoá vừa khử).',
    [
      ['S', 0, 0.35, 0],
      ['O', 1.24, -0.38, 0],
      ['O', -1.24, -0.38, 0],
    ],
    [
      [0, 1, 2],
      [0, 2, 2],
    ]
  ),
  h2so4: buildCenteredMolecule(
    'h2so4',
    'H2SO4',
    'Axit Sunfuric (H₂SO₄ · Tứ diện)',
    'Sulfuric Acid',
    'sulfuric acid',
    'Hóa 11 · Sulfur',
    'Tâm lưu huỳnh +6 lai hoá sp³ tứ diện gắn 2 nhóm =O và 2 nhóm –OH phân cực mạnh, tạo liên kết Hydrogen rất bền.',
    [
      ['S', 0, 0, 0],
      ['O', 0.85, 0.85, 0.85],
      ['O', -0.85, 0.85, -0.85],
      ['O', 0.92, -0.92, -0.92],
      ['O', -0.92, -0.92, 0.92],
      ['H', 1.68, -0.68, -1.35],
      ['H', -1.68, -0.68, 1.35],
    ],
    [
      [0, 1, 2],
      [0, 2, 2],
      [0, 3, 1],
      [0, 4, 1],
      [3, 5, 1],
      [4, 6, 1],
    ]
  ),
  becl2_linear: buildCenteredMolecule(
    'becl2_linear',
    'BeCl2',
    'Berili clorua (BeCl₂ · Thẳng sp 180°)',
    'Beryllium Chloride',
    'dichloroberyllium',
    'Hình học VSEPR AX₂',
    'Cấu trúc thẳng AX₂ (180°): hai vectơ phân cực Be–Cl triệt tiêu hoàn toàn nhau nên phân tử không phân cực.',
    [
      ['Be', 0, 0, 0],
      ['Cl', 1.75, 0, 0],
      ['Cl', -1.75, 0, 0],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
    ]
  ),
  bf3_planar: buildCenteredMolecule(
    'bf3_planar',
    'BF3',
    'Bo triflorua (BF₃ · Tam giác phẳng 120°)',
    'Boron Trifluoride',
    'trifluoroborane',
    'Hình học VSEPR AX₃',
    'Cấu trúc tam giác phẳng đối xứng 120° (lai hoá sp²), thiếu octet trên B nên đóng vai trò axit Lewis điển hình.',
    [
      ['B', 0, 0, 0],
      ['F', 1.31, 0, 0],
      ['F', -0.655, 1.134, 0],
      ['F', -0.655, -1.134, 0],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ]
  ),
  sf6_octa: buildCenteredMolecule(
    'sf6_octa',
    'SF6',
    'Lưu huỳnh hexaflorua (SF₆ · Bát diện 90°)',
    'Sulfur Hexafluoride',
    'hexafluoro-λ6-sulfane',
    'Hình học VSEPR AX₆',
    'Cấu trúc bát diện đều (sp³d², góc 90° & 180°), bền trơ hóa học cao và đối xứng không phân cực.',
    [
      ['S', 0, 0, 0],
      ['F', 1.56, 0, 0],
      ['F', -1.56, 0, 0],
      ['F', 0, 1.56, 0],
      ['F', 0, -1.56, 0],
      ['F', 0, 0, 1.56],
      ['F', 0, 0, -1.56],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
      [0, 5, 1],
      [0, 6, 1],
    ]
  ),
  nacl_lattice: buildCenteredMolecule(
    'nacl_lattice',
    'NaCl',
    'Mạng tinh thể ion NaCl (Lập phương 2×2×2)',
    'Sodium Chloride Lattice',
    'sodium chloride',
    'Liên kết ion · Tinh thể',
    'Các ion Na⁺ và Cl⁻ luân phiên nhau tại các nút mạng lập phương bằng lực hút tĩnh điện đa hướng.',
    (() => {
      const atoms: Array<[string, number, number, number, number?]> = [];
      const a = 2.45;
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            const isNa = (ix + iy + iz) % 2 === 0;
            atoms.push([isNa ? 'Na' : 'Cl', ix * a, iy * a, iz * a, isNa ? 1 : -1]);
          }
        }
      }
      return atoms;
    })(),
    [
      [0, 1, 1], [0, 2, 1], [0, 4, 1],
      [3, 1, 1], [3, 2, 1], [3, 7, 1],
      [5, 1, 1], [5, 4, 1], [5, 7, 1],
      [6, 2, 1], [6, 4, 1], [6, 7, 1],
    ]
  ),
  phenol: buildCenteredMolecule(
    'phenol',
    'C6H5OH',
    'Phenol (Vòng thơm liên hợp –OH)',
    'Phenol',
    'phenol',
    'Hóa 11 · Dẫn xuất Hydrocarbon',
    'Cặp electron p trên O liên hợp vào vòng benzen làm phân cực mạnh liên kết O–H (có tính acid yếu) và hoạt hoá vị trí o-, p-.',
    [
      ['C', 1.39, 0, 0],
      ['C', 0.695, 1.204, 0],
      ['C', -0.695, 1.204, 0],
      ['C', -1.39, 0, 0],
      ['C', -0.695, -1.204, 0],
      ['C', 0.695, -1.204, 0],
      ['O', 2.75, 0, 0],
      ['H', 3.12, 0.89, 0],
      ['H', 1.24, 2.14, 0],
      ['H', -1.24, 2.14, 0],
      ['H', -2.47, 0, 0],
      ['H', -1.24, -2.14, 0],
      ['H', 1.24, -2.14, 0],
    ],
    [
      [0, 1, 2, true], [1, 2, 1, true], [2, 3, 2, true],
      [3, 4, 1, true], [4, 5, 2, true], [5, 0, 1, true],
      [0, 6, 1], [6, 7, 1],
      [1, 8, 1], [2, 9, 1], [3, 10, 1], [4, 11, 1], [5, 12, 1],
    ]
  ),
  ethyl_acetate: buildCenteredMolecule(
    'ethyl_acetate',
    'C4H8O2',
    'Etyl axetat (CH₃COOC₂H₅ · Este)',
    'Ethyl Acetate',
    'ethyl ethanoate',
    'Hóa 12 · Ester–Lipid',
    'Nhóm chức este –COO– phẳng sp², không tạo được liên kết H liên phân tử giữa các phân tử este nên nhiệt độ sôi thấp hơn acid và ancol tương ứng.',
    [
      ['C', -2.35, 0.25, 0],
      ['C', -0.92, -0.22, 0],
      ['O', -0.68, -1.42, 0],
      ['O', 0.05, 0.72, 0],
      ['C', 1.42, 0.28, 0],
      ['C', 2.38, 1.46, 0],
      ['H', -2.52, 0.88, 0.87],
      ['H', -2.52, 0.88, -0.87],
      ['H', -3.05, -0.58, 0],
      ['H', 1.56, -0.35, 0.87],
      ['H', 1.56, -0.35, -0.87],
      ['H', 3.41, 1.12, 0],
      ['H', 2.24, 2.08, 0.87],
      ['H', 2.24, 2.08, -0.87],
    ],
    [
      [0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [4, 5, 1],
      [0, 6, 1], [0, 7, 1], [0, 8, 1],
      [4, 9, 1], [4, 10, 1],
      [5, 11, 1], [5, 12, 1], [5, 13, 1],
    ]
  ),
  glucose_alpha: buildCenteredMolecule(
    'glucose_alpha',
    'C6H12O6',
    'α-D-Glucopyranose (Vòng 6 cạnh)',
    'alpha-D-Glucopyranose',
    '(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol',
    'Hóa 12 · Carbohydrate',
    'Vòng 6 cạnh dạng ghế bền vững (nhiều nhóm –OH tạo liên kết Hydrogen mạnh với nước nên glucose dễ tan và có vị ngọt).',
    [
      ['C', 1.35, 0.0, 0.2],
      ['C', 0.68, 1.3, -0.25],
      ['C', -0.82, 1.26, 0.16],
      ['C', -1.42, -0.09, -0.22],
      ['C', -0.75, -1.32, 0.3],
      ['O', 0.65, -1.24, -0.06],
      ['C', -1.35, -2.62, -0.24],
      ['O', 2.68, -0.05, -0.26],
      ['O', 1.32, 2.48, 0.24],
      ['O', -1.42, 2.4, -0.46],
      ['O', -2.79, -0.15, 0.16],
      ['O', -2.72, -2.65, 0.14],
      ['H', 1.32, 0.0, 1.3],
      ['H', 0.74, 1.28, -1.35],
      ['H', -0.92, 1.3, 1.26],
      ['H', -1.36, -0.08, -1.32],
      ['H', -0.78, -1.32, 1.4],
      ['H', -1.28, -2.66, -1.34],
      ['H', -0.82, -3.48, 0.18],
      ['H', 3.12, 0.76, 0.02],
      ['H', 0.9, 3.25, -0.15],
      ['H', -2.36, 2.38, -0.24],
      ['H', -3.22, 0.65, -0.15],
      ['H', -3.12, -3.48, -0.12],
    ],
    [
      [0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1],
      [4, 6, 1], [0, 7, 1], [1, 8, 1], [2, 9, 1], [3, 10, 1], [6, 11, 1],
      [0, 12, 1], [1, 13, 1], [2, 14, 1], [3, 15, 1], [4, 16, 1], [6, 17, 1], [6, 18, 1],
      [7, 19, 1], [8, 20, 1], [9, 21, 1], [10, 22, 1], [11, 23, 1],
    ]
  ),
  peptide_gly_ala: buildCenteredMolecule(
    'peptide_gly_ala',
    'C5H10N2O3',
    'Dipeptit Gly–Ala (Liên kết peptit phẳng)',
    'Glycyl-L-alanine',
    '2-[(2-aminoacetyl)amino]propanoic acid',
    'Hóa 12 · Amino acid & Peptide',
    'Nhóm peptit –CO–NH– có tính chất bán liên kết đôi nên 6 nguyên tử quanh liên kết peptit nằm đồng phẳng, định hướng cấu trúc xoắn α của protein.',
    [
      ['N', -3.35, -0.45, 0],
      ['C', -2.05, 0.22, 0],
      ['C', -0.85, -0.71, 0],
      ['O', -0.98, -1.94, 0],
      ['N', 0.36, -0.12, 0],
      ['C', 1.62, -0.84, 0],
      ['C', 2.84, 0.08, 0],
      ['O', 2.74, 1.3, 0],
      ['O', 4.02, -0.58, 0],
      ['C', 1.75, -1.78, 1.2],
      ['H', -4.08, 0.22, 0],
      ['H', -3.45, -1.08, 0.78],
      ['H', -2.02, 0.85, 0.89],
      ['H', -2.02, 0.85, -0.89],
      ['H', 0.42, 0.88, 0],
      ['H', 1.56, -1.42, -0.92],
      ['H', 4.78, 0.04, 0],
      ['H', 2.66, -2.37, 1.2],
      ['H', 0.9, -2.45, 1.24],
      ['H', 1.78, -1.21, 2.13],
    ],
    [
      [0, 1, 1], [1, 2, 1], [2, 3, 2], [2, 4, 1], [4, 5, 1],
      [5, 6, 1], [6, 7, 2], [6, 8, 1], [5, 9, 1],
      [0, 10, 1], [0, 11, 1], [1, 12, 1], [1, 13, 1], [4, 14, 1],
      [5, 15, 1], [8, 16, 1], [9, 17, 1], [9, 18, 1], [9, 19, 1],
    ]
  ),
  pe_oligomer: buildCenteredMolecule(
    'pe_oligomer',
    'C6H14',
    'Mạch Polietilen PE (–CH₂–CH₂–)₃',
    'Polyethylene Segment',
    'hexane model chain',
    'Hóa 12 · Polymer',
    'Chuỗi cacbon no lai hoá sp³ gấp khúc góc 109,5° bền vững về cơ học, cách điện tốt và dẻo nhiệt.',
    [
      ['C', -3.15, -0.38, 0],
      ['C', -1.89, 0.45, 0],
      ['C', -0.63, -0.38, 0],
      ['C', 0.63, 0.45, 0],
      ['C', 1.89, -0.38, 0],
      ['C', 3.15, 0.45, 0],
      ['H', -3.15, -1.02, 0.88],
      ['H', -3.15, -1.02, -0.88],
      ['H', -4.05, 0.24, 0],
      ['H', -1.89, 1.09, 0.88],
      ['H', -1.89, 1.09, -0.88],
      ['H', -0.63, -1.02, 0.88],
      ['H', -0.63, -1.02, -0.88],
      ['H', 0.63, 1.09, 0.88],
      ['H', 0.63, 1.09, -0.88],
      ['H', 1.89, -1.02, 0.88],
      ['H', 1.89, -1.02, -0.88],
      ['H', 3.15, 1.09, 0.88],
      ['H', 3.15, 1.09, -0.88],
      ['H', 4.05, -0.17, 0],
    ],
    [
      [0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1],
      [0, 6, 1], [0, 7, 1], [0, 8, 1],
      [1, 9, 1], [1, 10, 1],
      [2, 11, 1], [2, 12, 1],
      [3, 13, 1], [3, 14, 1],
      [4, 15, 1], [4, 16, 1],
      [5, 17, 1], [5, 18, 1], [5, 19, 1],
    ]
  ),
  metal_cu_fcc: buildCenteredMolecule(
    'metal_cu_fcc',
    'Cu14',
    'Mạng tinh thể Đồng FCC (Lập phương tâm mặt)',
    'Copper FCC Unit Cell',
    'copper FCC crystal',
    'Hóa 12 · Tinh thể kim loại',
    'Ô mạng cơ sở lập phương tâm mặt (FCC) gồm 8 nguyên tử ở đỉnh và 6 nguyên tử ở tâm các mặt, độ đặc khít cực đại 74%, số phối trí 12.',
    (() => {
      const a = 3.61;
      const pts: Array<[string, number, number, number]> = [];
      for (const x of [0, a]) for (const y of [0, a]) for (const z of [0, a]) pts.push(['Cu', x, y, z]);
      const h = a / 2;
      pts.push(['Cu', h, h, 0], ['Cu', h, h, a], ['Cu', h, 0, h], ['Cu', h, a, h], ['Cu', 0, h, h], ['Cu', a, h, h]);
      return pts;
    })(),
    [
      [0, 1, 1], [0, 2, 1], [0, 4, 1], [1, 3, 1], [1, 5, 1], [2, 3, 1],
      [2, 6, 1], [4, 5, 1], [4, 6, 1], [3, 7, 1], [5, 7, 1], [6, 7, 1],
    ]
  ),
  metal_fe_bcc: buildCenteredMolecule(
    'metal_fe_bcc',
    'Fe9',
    'Mạng tinh thể Sắt α-Fe BCC (Lập phương tâm khối)',
    'Iron BCC Unit Cell',
    'alpha-iron BCC crystal',
    'Hóa 12 · Tinh thể kim loại',
    'Ô mạng lập phương tâm khối (BCC) gồm 8 nguyên tử ở đỉnh và 1 nguyên tử ở tâm khối, độ đặc khít 68%, số phối trí 8.',
    (() => {
      const a = 2.87;
      const pts: Array<[string, number, number, number]> = [];
      for (const x of [0, a]) for (const y of [0, a]) for (const z of [0, a]) pts.push(['Fe', x, y, z]);
      pts.push(['Fe', a / 2, a / 2, a / 2]);
      return pts;
    })(),
    [
      [0, 1, 1], [0, 2, 1], [0, 4, 1], [1, 3, 1], [1, 5, 1], [2, 3, 1],
      [2, 6, 1], [4, 5, 1], [4, 6, 1], [3, 7, 1], [5, 7, 1], [6, 7, 1],
      [8, 0, 1], [8, 7, 1], [8, 1, 1], [8, 6, 1],
    ]
  ),
  complex_cu_nh3: buildCenteredMolecule(
    'complex_cu_nh3',
    '[Cu(NH3)4]2+',
    'Phức chất [Cu(NH₃)₄]²⁺ (Vuông phẳng · Xanh lam thẫm)',
    'Tetraamminecopper(II) Complex',
    'tetraamminecopper(2+)',
    'Hóa 12 · Phức chất',
    'Ion Cu²⁺ (d⁹) nhận 4 cặp electron cho–nhận từ 4 phối tử NH₃ trên mặt phẳng vuông (lai hoá dsp²), gây tách mức năng lượng d và hấp thụ ánh sáng tạo màu xanh lam đặc trưng.',
    [
      ['Cu', 0, 0, 0, 2],
      ['N', 2.02, 0, 0],
      ['N', -2.02, 0, 0],
      ['N', 0, 2.02, 0],
      ['N', 0, -2.02, 0],
      ['H', 2.48, 0.82, 0.45], ['H', 2.48, -0.82, 0.45], ['H', 2.48, 0, -0.9],
      ['H', -2.48, 0.82, -0.45], ['H', -2.48, -0.82, -0.45], ['H', -2.48, 0, 0.9],
      ['H', 0.82, 2.48, 0.45], ['H', -0.82, 2.48, 0.45], ['H', 0, 2.48, -0.9],
      ['H', 0.82, -2.48, -0.45], ['H', -0.82, -2.48, -0.45], ['H', 0, -2.48, 0.9],
    ],
    [
      [0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1],
      [1, 5, 1], [1, 6, 1], [1, 7, 1],
      [2, 8, 1], [2, 9, 1], [2, 10, 1],
      [3, 11, 1], [3, 12, 1], [3, 13, 1],
      [4, 14, 1], [4, 15, 1], [4, 16, 1],
    ]
  ),
  complex_fe_cn6: buildCenteredMolecule(
    'complex_fe_cn6',
    '[Fe(CN)6]3-',
    'Phức bát diện [Fe(CN)₆]³⁻ (Hexaxianoferat(III))',
    'Hexacyanoferrate(III)',
    'hexacyanoferrate(3-)',
    'Hóa 12 · Phức chất',
    'Sáu phối tử trường mạnh CN⁻ phối trí quanh Fe³⁺ theo 6 đỉnh bát diện đều (lai hoá d²sp³, góc 90°), tách mức t₂g – eg lớn (spin thấp).',
    [
      ['Fe', 0, 0, 0, 3],
      ['C', 1.93, 0, 0], ['N', 3.08, 0, 0],
      ['C', -1.93, 0, 0], ['N', -3.08, 0, 0],
      ['C', 0, 1.93, 0], ['N', 0, 3.08, 0],
      ['C', 0, -1.93, 0], ['N', 0, -3.08, 0],
      ['C', 0, 0, 1.93], ['N', 0, 0, 3.08],
      ['C', 0, 0, -1.93], ['N', 0, 0, -3.08],
    ],
    [
      [0, 1, 1], [1, 2, 3],
      [0, 3, 1], [3, 4, 3],
      [0, 5, 1], [5, 6, 3],
      [0, 7, 1], [7, 8, 3],
      [0, 9, 1], [9, 10, 3],
      [0, 11, 1], [11, 12, 3],
    ]
  ),
  complex_ag_nh3: buildCenteredMolecule(
    'complex_ag_nh3',
    '[Ag(NH3)2]+',
    'Phức bạc thẳng [Ag(NH₃)₂]⁺ (Thuốc thử Tollens)',
    'Diamminesilver(I) Complex',
    'diamminesilver(1+)',
    'Hóa 12 · Phức chất',
    'Ion Ag⁺ lai hoá sp liên kết tuyến tính (180°) với hai phân tử NH₃; là tác nhân oxi hoá chọn lọc nhóm –CHO trong phản ứng tráng bạc.',
    [
      ['Ag', 0, 0, 0, 1],
      ['N', 2.12, 0, 0],
      ['N', -2.12, 0, 0],
      ['H', 2.55, 0.85, 0], ['H', 2.55, -0.43, 0.74], ['H', 2.55, -0.43, -0.74],
      ['H', -2.55, 0.85, 0], ['H', -2.55, -0.43, 0.74], ['H', -2.55, -0.43, -0.74],
    ],
    [
      [0, 1, 1], [0, 2, 1],
      [1, 3, 1], [1, 4, 1], [1, 5, 1],
      [2, 6, 1], [2, 7, 1], [2, 8, 1],
    ]
  ),
  complex_zn_nh3: buildCenteredMolecule(
    'complex_zn_nh3',
    '[Zn(NH3)4]2+',
    'Phức tứ diện [Zn(NH₃)₄]²⁺',
    'Tetraamminezinc(II)',
    'tetraamminezinc(2+)',
    'Hóa 12 · Phức chất',
    'Ion Zn²⁺ có phân lớp d¹⁰ bão hòa nên lai hoá ngoài sp³ tạo phức tứ diện đều (góc 109,5°), không màu.',
    [
      ['Zn', 0, 0, 0, 2],
      ['N', 1.18, 1.18, 1.18],
      ['N', -1.18, -1.18, 1.18],
      ['N', -1.18, 1.18, -1.18],
      ['N', 1.18, -1.18, -1.18],
      ['H', 1.75, 1.75, 0.58], ['H', 0.65, 1.75, 1.75],
      ['H', -1.75, -1.75, 0.58], ['H', -0.65, -1.75, 1.75],
      ['H', -1.75, 1.75, -0.58], ['H', -0.65, 1.75, -1.75],
      ['H', 1.75, -1.75, -0.58], ['H', 0.65, -1.75, -1.75],
    ],
    [
      [0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1],
      [1, 5, 1], [1, 6, 1],
      [2, 7, 1], [2, 8, 1],
      [3, 9, 1], [3, 10, 1],
      [4, 11, 1], [4, 12, 1],
    ]
  ),
  urea_3d: buildCenteredMolecule(
    'urea_3d',
    'CO(NH2)2',
    'Phân đạm Urê ((NH₂)₂CO · 46,7% N)',
    'Urea',
    'urea',
    'Hóa 12 · Hóa học công nghiệp',
    'Phân đạm hàm lượng nitơ cao nhất (46,7%), tổng hợp từ NH₃ và CO₂ ở áp suất 180–200 atm; toàn bộ khung nặng phẳng sp².',
    [
      ['C', 0, 0, 0],
      ['O', 0, 1.24, 0],
      ['N', 1.16, -0.68, 0],
      ['N', -1.16, -0.68, 0],
      ['H', 2.02, -0.18, 0],
      ['H', 1.18, -1.68, 0],
      ['H', -2.02, -0.18, 0],
      ['H', -1.18, -1.68, 0],
    ],
    [
      [0, 1, 2], [0, 2, 1], [0, 3, 1],
      [2, 4, 1], [2, 5, 1],
      [3, 6, 1], [3, 7, 1],
    ]
  ),
};

// =========================================================================
// 3D REACTION DYNAMICS KEYFRAME TRAJECTORIES (Timeline t ∈ [0, 1])
// =========================================================================

export interface ReactionTrajectory3D {
  id: string;
  titleVi: string;
  equationVi: string;
  mechanismTag: string;
  deltaHKjMol: number;
  summaryVi: string;
  phaseNotes: [string, string, string]; // t<0.33, 0.33<=t<=0.67, t>0.67
  startAtoms: Array<[string, number, number, number]>;
  endAtoms: Array<[string, number, number, number]>;
  bondsStart: Array<[number, number, 1 | 2 | 3]>;
  bondsTransition: Array<[number, number, 1 | 2 | 3]>;
  bondsEnd: Array<[number, number, 1 | 2 | 3]>;
}

export const REACTION_3D_TRAJECTORIES: ReactionTrajectory3D[] = [
  {
    id: 'rxn_addition',
    titleVi: 'Cộng Hydro vào Etilen (sp² → sp³)',
    equationVi: 'CH₂=CH₂ + H₂ → CH₃–CH₃',
    mechanismTag: 'Cộng ái lực bề mặt Ni/Pt · ΔH° = −136,5 kJ/mol',
    deltaHKjMol: -136.5,
    summaryVi:
      'Phân tử H₂ tiến vào vuông góc với mặt phẳng liên kết π của etilen, phá vỡ nối đôi C=C (120° sp²) và chuyển hai nguyên tử cacbon sang cấu trúc tứ diện lệch (109,5° sp³).',
    phaseNotes: [
      'Giai đoạn tiếp cận (t < 0,33): Etilen giữ nguyên mặt phẳng sp² (120°), phân tử H₂ mang liên kết σ tiến dần vào đám mây electron π.',
      'Trạng thái chuyển tiếp (0,33 ≤ t ≤ 0,67): Liên kết π C=C suy yếu và kéo dãn từ 1,33 Å → 1,44 Å đồng thời 4 nguyên tử H gắn trên C bẻ cong xuống dưới.',
      'Hoàn tất sản phẩm Etan (t > 0,67): Hai cacbon đạt lai hoá sp³ tứ diện 109,5°, độ dài liên kết C–C ổn định tại 1,54 Å.',
    ],
    startAtoms: [
      ['C', -0.665, 0, 0],
      ['C', 0.665, 0, 0],
      ['H', -1.24, 0, 0.92],
      ['H', -1.24, 0, -0.92],
      ['H', 1.24, 0, 0.92],
      ['H', 1.24, 0, -0.92],
      ['H', -0.37, 2.25, 0],
      ['H', 0.37, 2.25, 0],
    ],
    endAtoms: [
      ['C', -0.77, -0.15, 0],
      ['C', 0.77, -0.15, 0],
      ['H', -1.16, -0.66, 0.89],
      ['H', -1.16, -0.66, -0.89],
      ['H', 1.16, -0.66, 0.89],
      ['H', 1.16, -0.66, -0.89],
      ['H', -1.16, 0.88, 0],
      ['H', 1.16, 0.88, 0],
    ],
    bondsStart: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1], [6, 7, 1]],
    bondsTransition: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1], [0, 6, 1], [1, 7, 1]],
    bondsEnd: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1], [0, 6, 1], [1, 7, 1]],
  },
  {
    id: 'rxn_sn2_walden',
    titleVi: 'Thế SN2 & Nghịch đảo cấu hình Walden',
    equationVi: 'HO⁻ + CH₃Cl → CH₃OH + Cl⁻',
    mechanismTag: 'Thế thân hạch lưỡng phân tử SN2 · Trạng thái chuyển tiếp 5 phối trí',
    deltaHKjMol: -75.0,
    summaryVi:
      'Tác nhân OH⁻ tấn công từ phía đối diện liên kết C–Cl (góc 180°). Khi đi qua trạng thái chuyển tiếp tam giác lưỡng chóp (t = 0,5), ba nguyên tử H bị bật ngược như chiếc ô trước gió.',
    phaseNotes: [
      'Tấn công phía sau (t < 0,33): Nhóm O–H tiến dọc theo trục đối diện C–Cl; ba liên kết C–H hướng về phía O.',
      'Trạng thái chuyển tiếp phẳng (t ≈ 0,5): C ở trung tâm đồng phẳng với 3 nguyên tử H (góc 120°), đồng thời nối yếu với cả O và Cl.',
      'Nghịch đảo Walden (t > 0,67): Cl⁻ tách hẳn ra xa, liên kết C–OH bền vững hình thành cùng cấu hình tứ diện đảo chiều hoàn toàn.',
    ],
    startAtoms: [
      ['C', 0, 0, 0],
      ['H', -0.36, 0.99, 0],
      ['H', -0.36, -0.495, 0.857],
      ['H', -0.36, -0.495, -0.857],
      ['Cl', 1.78, 0, 0],
      ['O', -3.05, 0, 0],
      ['H', -3.65, 0.78, 0],
    ],
    endAtoms: [
      ['C', 0, 0, 0],
      ['H', 0.36, 0.99, 0],
      ['H', 0.36, -0.495, 0.857],
      ['H', 0.36, -0.495, -0.857],
      ['Cl', 3.45, 0, 0],
      ['O', -1.43, 0, 0],
      ['H', -1.85, 0.86, 0],
    ],
    bondsStart: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [5, 6, 1]],
    bondsTransition: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [5, 6, 1]],
    bondsEnd: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 5, 1], [5, 6, 1]],
  },
  {
    id: 'rxn_proton_nh3',
    titleVi: 'Nhận proton tạo liên kết cho–nhận (NH₃ + H⁺)',
    equationVi: 'NH₃ + H⁺ → NH₄⁺',
    mechanismTag: 'Acid–Base Brønsted–Lowry · Chuyển góc 107° → 109,5°',
    deltaHKjMol: -854.0,
    summaryVi:
      'Cặp electron tự do trên N của NH₃ (chóp tam giác) tấn công ion H⁺, mở rộng góc liên kết từ 107° lên 109,5° thành ion tứ diện đối xứng NH₄⁺.',
    phaseNotes: [
      'Proton tiến lại gần (t < 0,33): H⁺ tiến tới vùng mật độ electron cao của cặp electron không liên kết trên đỉnh chóp N.',
      'Hình thành liên kết cho–nhận (t ≈ 0,5): Mật độ electron dịch chuyển giữa N → H, ba liên kết N–H dưới nâng dần về đối xứng.',
      'Ion NH₄⁺ tứ diện đều (t > 0,67): Cả 4 liên kết N–H dài bằng nhau (1,02 Å) và đối xứng tứ diện 109,5°.',
    ],
    startAtoms: [
      ['N', 0, 0, 0],
      ['H', 0.94, -0.35, 0],
      ['H', -0.47, -0.35, 0.81],
      ['H', -0.47, -0.35, -0.81],
      ['H', 0, 2.35, 0],
    ],
    endAtoms: [
      ['N', 0, 0, 0],
      ['H', 0.96, -0.34, 0],
      ['H', -0.48, -0.34, 0.83],
      ['H', -0.48, -0.34, -0.83],
      ['H', 0, 1.02, 0],
    ],
    bondsStart: [[0, 1, 1], [0, 2, 1], [0, 3, 1]],
    bondsTransition: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]],
    bondsEnd: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]],
  },
];

export function interpolateReactionTrajectory(
  traj: ReactionTrajectory3D,
  progress: number
): { molecule: MoleculeData; phaseNote: string } {
  const t = Math.max(0, Math.min(1, progress));
  // Smooth ease-in-out cubic so motion mirrors barrier crossing
  const s = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const atoms: AtomRecord[] = traj.startAtoms.map(([sym, sx, sy, sz], i) => {
    const [, ex, ey, ez] = traj.endAtoms[i] ?? [sym, sx, sy, sz];
    const el = getElementBySymbol(sym);
    return {
      id: i,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number((sx + (ex - sx) * s).toFixed(4)),
      y: Number((sy + (ey - sy) * s).toFixed(4)),
      z: Number((sz + (ez - sz) * s).toFixed(4)),
      label: `${el.symbol}${i + 1}`,
    };
  });

  const activeBondPairs =
    t < 0.33 ? traj.bondsStart : t < 0.68 ? traj.bondsTransition : traj.bondsEnd;
  const bonds: BondRecord[] = activeBondPairs.map(([a, b, order], id) => ({
    id,
    a,
    b,
    order,
  }));

  const phaseNote =
    t < 0.33 ? traj.phaseNotes[0] : t <= 0.67 ? traj.phaseNotes[1] : traj.phaseNotes[2];

  const mw = atoms.reduce((sum, a) => sum + getElementBySymbol(a.element).atomicMass, 0);

  return {
    molecule: {
      id: `${traj.id}_t_${Math.round(t * 100)}`,
      formula: traj.equationVi,
      canonicalFormula: traj.id,
      name: traj.titleVi,
      nameEn: traj.titleVi,
      iupacName: traj.mechanismTag,
      category: 'Động lực học phản ứng 3D',
      source: 'calculated',
      sourceDetail: traj.mechanismTag,
      molecularWeight: Number(mw.toFixed(2)),
      description: traj.summaryVi,
      atoms,
      bonds,
    },
    phaseNote,
  };
}

export interface BondClassificationInsight {
  kindVi: string;
  deltaEnRange: string;
  mechanismVi: string;
  macroPropertiesVi: string;
}

export function classifyMolecularBondingSummary(molecule: MoleculeData): BondClassificationInsight {
  if (molecule.id === 'nacl_lattice') {
    return {
      kindVi: 'Liên kết Ion (Tinh thể Na⁺Cl⁻)',
      deltaEnRange: 'Δχ = 3,16 − 0,93 = 2,23 (≥ 1,7)',
      mechanismVi: 'Nhường – nhận electron hoàn toàn từ Na (3s¹) sang Cl (3p⁵) tạo lực hút tĩnh điện đẳng hướng.',
      macroPropertiesVi: 'Nhiệt độ nóng chảy rất cao (801 °C), cứng nhưng giòn, dẫn điện khi nóng chảy hoặc tan trong nước.',
    };
  }
  if (molecule.id === 'metal_cu_fcc' || molecule.id === 'metal_fe_bcc') {
    return {
      kindVi: 'Liên kết Kim loại (Cation + Biển electron tự do)',
      deltaEnRange: 'Δχ = 0 · Electron hoá trị giải toả',
      mechanismVi: 'Các ion dương kim loại dao động tại nút mạng tinh thể trong khí electron tự do chuyển động liên kết.',
      macroPropertiesVi: 'Dẫn điện, dẫn nhiệt tốt, có ánh kim và tính dẻo (các lớp ion trượt lên nhau không phá vỡ liên kết).',
    };
  }
  if (molecule.id.startsWith('complex_') || molecule.id === 'nh4_plus' || molecule.id === 'h3o_plus') {
    return {
      kindVi: 'Liên kết Cho – Nhận (Phối trí / Coordinate)',
      deltaEnRange: 'Cặp e⁻ dùng chung từ 1 nguyên tử cho',
      mechanismVi: 'Nguyên tử cho (N, O, C≡N⁻) đóng góp cả hai electron vào orbital trống của H⁺ hoặc cation kim loại chuyển tiếp.',
      macroPropertiesVi: 'Tạo cấu trúc hình học xác định (tứ diện, vuông phẳng, bát diện) và màu sắc đặc trưng ở phức chất chuyển tiếp.',
    };
  }

  let maxDeltaEn = 0;
  for (const b of molecule.bonds) {
    const a = molecule.atoms.find((x) => x.id === b.a);
    const c = molecule.atoms.find((x) => x.id === b.b);
    if (!a || !c) continue;
    const enA = getElementBySymbol(a.element).electronegativity ?? 2.2;
    const enC = getElementBySymbol(c.element).electronegativity ?? 2.2;
    maxDeltaEn = Math.max(maxDeltaEn, Math.abs(enA - enC));
  }

  if (maxDeltaEn < 0.4) {
    return {
      kindVi: 'Liên kết Cộng hoá trị KHÔNG phân cực',
      deltaEnRange: `Δχ_max = ${maxDeltaEn.toFixed(2)} (< 0,4)`,
      mechanismVi: 'Cặp electron dùng chung phân bố đối xứng giữa hai hạt nhân.',
      macroPropertiesVi: 'Phân tử ít tan trong nước, dễ bay hơi (tương tác chủ yếu là lực London yếu).',
    };
  }
  if (maxDeltaEn < 1.7) {
    return {
      kindVi: 'Liên kết Cộng hoá trị PHÂN CỰC',
      deltaEnRange: `Δχ_max = ${maxDeltaEn.toFixed(2)} (0,4 ≤ Δχ < 1,7)`,
      mechanismVi: 'Cặp electron dùng chung lệch về phía nguyên tử có độ âm điện lớn hơn (O, N, F, Cl), tạo điện tích riêng phần δ⁺ / δ⁻.',
      macroPropertiesVi: 'Có thể phân cực toàn phần tuỳ hình học VSEPR, tạo tương tác lưỡng cực hoặc liên kết Hydrogen.',
    };
  }
  return {
    kindVi: 'Liên kết Phân cực mạnh / Đặc tính Ion cao',
    deltaEnRange: `Δχ_max = ${maxDeltaEn.toFixed(2)} (≥ 1,7)`,
    mechanismVi: 'Sự chênh lệch độ âm điện lớn kéo mật độ electron mạnh về nguyên tử phi kim.',
    macroPropertiesVi: 'Dễ phân ly ion trong dung môi phân cực hoặc tạo liên kết ion.',
  };
}
