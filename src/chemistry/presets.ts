import { getElementBySymbol } from './elements.ts';
import type { AtomRecord, BondRecord, MoleculeData } from './types.ts';

function makeMolecule(
  id: string,
  formula: string,
  canonicalFormula: string,
  name: string,
  nameEn: string,
  iupacName: string,
  category: string,
  sourceDetail: string,
  pubchemCid: number | undefined,
  description: string,
  rawAtoms: Array<[string, number, number, number]>,
  rawBonds: Array<[number, number, 1 | 2 | 3]>
): MoleculeData {
  // Center geometry cleanly around centroid so OrbitControls / fitToView start balanced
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

  let molecularWeight = 0;
  const atoms: AtomRecord[] = rawAtoms.map(([sym, x, y, z], idx) => {
    const el = getElementBySymbol(sym);
    molecularWeight += el.atomicMass;
    return {
      id: idx,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number((x - cx).toFixed(4)),
      y: Number((y - cy).toFixed(4)),
      z: Number((z - cz).toFixed(4)),
      label: `${el.symbol}${idx + 1}`,
    };
  });

  const bonds: BondRecord[] = rawBonds.map(([a, b, order], idx) => ({
    id: idx,
    a,
    b,
    order,
  }));

  return {
    id,
    formula,
    canonicalFormula,
    name,
    nameEn,
    iupacName,
    category,
    source: 'verified_reference',
    sourceDetail,
    pubchemCid,
    molecularWeight: Number(molecularWeight.toFixed(3)),
    description,
    atoms,
    bonds,
  };
}

// H2O exact experimental geometry: r(O-H) = 0.9584 Å, angle(H-O-H) = 104.5°
const H2O_R = 0.9584;
const H2O_HALF = (104.5 * Math.PI) / 360;

// CH4 exact tetrahedral geometry: r(C-H) = 1.089 Å, angle = 109.471°
const CH4_S = 1.089 / Math.sqrt(3);

// NH3 trigonal pyramidal: r(N-H) = 1.012 Å, angle(H-N-H) = 106.7°
const NH3_R = 1.012;
const NH3_SIN_ALPHA = (2 * Math.sin((106.7 * Math.PI) / 360)) / Math.sqrt(3);
const NH3_COS_ALPHA = Math.sqrt(Math.max(0, 1 - NH3_SIN_ALPHA * NH3_SIN_ALPHA));
const NH3_RXY = NH3_R * NH3_SIN_ALPHA;
const NH3_DY = -NH3_R * NH3_COS_ALPHA;

export const VERIFIED_MOLECULE_PRESETS: MoleculeData[] = [
  makeMolecule(
    'water',
    'H2O',
    'H2O',
    'Nước',
    'Water',
    'Oxidane',
    'Vô cơ cơ bản',
    'NIST CCCBDB / Thực nghiệm pha khí (r(O-H)=0.958 Å, ∠H-O-H=104.5°)',
    962,
    'Phân tử phân cực dạng chữ V với góc liên kết ~104,5° do hai cặp electron không liên kết trên nguyên tử Oxi đẩy nhau mạnh hơn cặp liên kết.',
    [
      ['O', 0, 0, 0],
      ['H', H2O_R * Math.sin(H2O_HALF), H2O_R * Math.cos(H2O_HALF), 0],
      ['H', -H2O_R * Math.sin(H2O_HALF), H2O_R * Math.cos(H2O_HALF), 0],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
    ]
  ),
  makeMolecule(
    'co2',
    'CO2',
    'CO2',
    'Carbon dioxide',
    'Carbon Dioxide',
    'Carbon dioxide',
    'Vô cơ cơ bản',
    'NIST WebBook (r(C=O)=1.163 Å, thẳng hàng 180.0°)',
    280,
    'Phân tử thẳng hàng (lai hoá sp) với hai liên kết đôi C=O đối xứng khiến mômen lưỡng cực tổng bằng 0.',
    [
      ['C', 0, 0, 0],
      ['O', -1.163, 0, 0],
      ['O', 1.163, 0, 0],
    ],
    [
      [0, 1, 2],
      [0, 2, 2],
    ]
  ),
  makeMolecule(
    'ch4',
    'CH4',
    'CH4',
    'Methane (Metan)',
    'Methane',
    'Methane',
    'Hiđrocacbon',
    'NIST WebBook (r(C-H)=1.089 Å, tứ diện đều 109.47°)',
    297,
    'Ankan đơn giản nhất có cấu trúc tứ diện đều (lai hoá sp³), bốn liên kết C-H tương đương tạo góc 109,5°.',
    [
      ['C', 0, 0, 0],
      ['H', CH4_S, CH4_S, CH4_S],
      ['H', CH4_S, -CH4_S, -CH4_S],
      ['H', -CH4_S, CH4_S, -CH4_S],
      ['H', -CH4_S, -CH4_S, CH4_S],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
    ]
  ),
  makeMolecule(
    'nh3',
    'NH3',
    'NH3',
    'Amoniac',
    'Ammonia',
    'Azane',
    'Vô cơ cơ bản',
    'NIST CCCBDB (r(N-H)=1.012 Å, ∠H-N-H=106.7°)',
    222,
    'Cấu trúc chóp tam giác (lai hoá sp³) do nguyên tử Nitơ còn một cặp electron tự do làm khép góc liên kết H-N-H còn ~106,7°.',
    [
      ['N', 0, 0, 0],
      ['H', NH3_RXY, NH3_DY, 0],
      ['H', -0.5 * NH3_RXY, NH3_DY, (Math.sqrt(3) / 2) * NH3_RXY],
      ['H', -0.5 * NH3_RXY, NH3_DY, -(Math.sqrt(3) / 2) * NH3_RXY],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ]
  ),
  makeMolecule(
    'c2h5oh',
    'C2H5OH',
    'C2H6O',
    'Ethanol (Ancol etylic)',
    'Ethanol',
    'Ethanol',
    'Hợp chất hữu cơ',
    'PubChem 3D Conformer (CID 702 · MMFF94s)',
    702,
    'Ancol bậc I tiêu biểu gồm nhóm etyl kỵ nước liên kết với nhóm hydroxyl (-OH) phân cực tạo liên kết hiđro liên phân tử.',
    [
      ['O', -1.1712, 0.2997, 0],
      ['C', -0.0463, -0.5665, 0],
      ['C', 1.2175, 0.2668, 0],
      ['H', -0.0958, -1.212, 0.8819],
      ['H', -0.0952, -1.1938, -0.8946],
      ['H', 2.105, -0.372, -0.0177],
      ['H', 1.2426, 0.9307, -0.8704],
      ['H', 1.2616, 0.9052, 0.8886],
      ['H', -1.1291, 0.8364, 0.8099],
    ],
    [
      [0, 1, 1],
      [0, 8, 1],
      [1, 2, 1],
      [1, 3, 1],
      [1, 4, 1],
      [2, 5, 1],
      [2, 6, 1],
      [2, 7, 1],
    ]
  ),
  makeMolecule(
    'c6h6',
    'C6H6',
    'C6H6',
    'Benzene (Benzen)',
    'Benzene',
    'Benzene',
    'Hiđrocacbon thơm',
    'PubChem 3D Conformer (CID 241 · Phẳng lục giác đều)',
    241,
    'Vòng thơm 6 cạnh phẳng hoàn toàn (lai hoá sp², góc 120°), các liên kết C–C liên hợp đều nhau với hệ electron π giải toả.',
    [
      ['C', -1.2131, -0.6884, 0],
      ['C', -1.2028, 0.7064, 0.0001],
      ['C', -0.0103, -1.3948, 0],
      ['C', 0.0104, 1.3948, -0.0001],
      ['C', 1.2028, -0.7063, 0],
      ['C', 1.2131, 0.6884, 0],
      ['H', -2.1577, -1.2244, 0],
      ['H', -2.1393, 1.2564, 0.0001],
      ['H', -0.0184, -2.4809, -0.0001],
      ['H', 0.0184, 2.4808, 0],
      ['H', 2.1394, -1.2563, 0.0001],
      ['H', 2.1577, 1.2245, 0],
    ],
    [
      [0, 1, 2],
      [0, 2, 1],
      [0, 6, 1],
      [1, 3, 1],
      [1, 7, 1],
      [2, 4, 2],
      [2, 8, 1],
      [3, 5, 2],
      [3, 9, 1],
      [4, 5, 1],
      [4, 10, 1],
      [5, 11, 1],
    ]
  ),
  makeMolecule(
    'c2h2',
    'C2H2',
    'C2H2',
    'Acetylene (Axetilen)',
    'Acetylene',
    'Ethyne',
    'Hiđrocacbon',
    'PubChem 3D Conformer (CID 6326 · Liên kết ba C≡C)',
    6326,
    'Ankin đơn giản nhất chứa liên kết ba C≡C (lai hoá sp, mạch thẳng 180°) ngắn và bền chắc hơn liên kết đôi và đơn.',
    [
      ['C', -0.6, 0, 0],
      ['C', 0.6, 0, 0],
      ['H', -1.665, 0, -0.0001],
      ['H', 1.665, 0, 0.0001],
    ],
    [
      [0, 1, 3],
      [0, 2, 1],
      [1, 3, 1],
    ]
  ),
  makeMolecule(
    'glucose',
    'C6H12O6',
    'C6H12O6',
    'α-D-Glucose (Glucozơ)',
    'D-Glucose',
    '(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol',
    'Sinh hoá · Cacbohiđrat',
    'PubChem 3D Conformer (CID 5793 · Cấu dạng ghế pyranose)',
    5793,
    'Đường đơn thiết yếu cho chuyển hoá tế bào, ổn định trong cấu dạng vòng 6 cạnh hình ghế với 5 nhóm hydroxyl (-OH).',
    [
      ['O', -0.6679, 1.1587, 0.257],
      ['O', -0.887, -2.4483, -0.3388],
      ['O', 1.8623, -2.0693, 0.4696],
      ['O', 2.8609, 0.5414, -0.4619],
      ['O', 1.1222, 2.6552, 0.2574],
      ['O', -3.3742, 0.9717, -0.1865],
      ['C', -0.3727, -1.247, 0.23],
      ['C', 1.0856, -1.0709, -0.194],
      ['C', -1.2211, -0.0621, -0.2375],
      ['C', 1.6082, 0.3151, 0.1839],
      ['C', 0.6388, 1.4132, -0.2534],
      ['C', -2.655, -0.1577, 0.274],
      ['H', -0.4248, -1.3522, 1.3206],
      ['H', 1.2066, -1.2487, -1.2697],
      ['H', -1.2548, -0.0098, -1.3343],
      ['H', 1.7952, 0.3598, 1.2636],
      ['H', 0.5967, 1.5141, -1.344],
      ['H', -2.6916, -0.1535, 1.3685],
      ['H', -3.1564, -1.0581, -0.0922],
      ['H', -0.8514, -2.3615, -1.3066],
      ['H', 1.4973, -2.9356, 0.22],
      ['H', 2.7165, 0.4989, -1.4227],
      ['H', 1.4876, 2.5033, 1.1448],
      ['H', -2.9192, 1.7652, 0.144],
    ],
    [
      [0, 8, 1], [0, 10, 1], [1, 6, 1], [1, 19, 1], [2, 7, 1], [2, 20, 1],
      [3, 9, 1], [3, 21, 1], [4, 10, 1], [4, 22, 1], [5, 11, 1], [5, 23, 1],
      [6, 7, 1], [6, 8, 1], [6, 12, 1], [7, 9, 1], [7, 13, 1], [8, 11, 1],
      [8, 14, 1], [9, 10, 1], [9, 15, 1], [10, 16, 1], [11, 17, 1], [11, 18, 1],
    ]
  ),
  makeMolecule(
    'glycine',
    'NH2CH2COOH',
    'C2H5NO2',
    'Glycine (Axit amin đơn giản nhất)',
    'Glycine',
    '2-aminoacetic acid',
    'Sinh hoá · Amino acid',
    'PubChem 3D Conformer (CID 750 · MMFF94s)',
    750,
    'Axit amin nhỏ nhất không có tâm bất đối xứng, mang đồng thời nhóm amin (-NH₂) và nhóm cacboxyl (-COOH).',
    [
      ['O', -1.6487, 0.6571, -0.0104],
      ['O', -0.4837, -1.2934, -0.0005],
      ['N', 1.9006, -0.0812, -0.009],
      ['C', 0.7341, 0.7867, 0.0079],
      ['C', -0.5023, -0.0691, 0.012],
      ['H', 0.7326, 1.4215, -0.8824],
      ['H', 0.7464, 1.4088, 0.9069],
      ['H', 1.8743, -0.6844, -0.8301],
      ['H', 1.8887, -0.6969, 0.8031],
      ['H', -2.4447, 0.0839, -0.026],
    ],
    [
      [0, 4, 1],
      [0, 9, 1],
      [1, 4, 2],
      [2, 3, 1],
      [2, 7, 1],
      [2, 8, 1],
      [3, 4, 1],
      [3, 5, 1],
      [3, 6, 1],
    ]
  ),
  makeMolecule(
    'h2so4',
    'H2SO4',
    'H2O4S',
    'Axit Sunfuric',
    'Sulfuric Acid',
    'Sulfuric acid',
    'Axit vô cơ mạnh',
    'PubChem 3D Conformer (CID 1118 · Cấu trúc tứ diện quanh S)',
    1118,
    'Nguyên tử lưu huỳnh trung tâm liên kết với 2 nguyên tử oxi qua liên kết đôi S=O và 2 nhóm -OH theo hình học tứ diện lệch.',
    [
      ['S', 0.0002, -0.0002, -0.1181],
      ['O', 1.2744, 0.0355, 0.8975],
      ['O', -1.2765, -0.0326, 0.8949],
      ['O', -0.0336, 1.2577, -0.8391],
      ['O', 0.0354, -1.2604, -0.8351],
      ['H', 1.2111, 0.6912, 1.6312],
      ['H', -1.2148, -0.6859, 1.6307],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 2],
      [0, 4, 2],
      [1, 5, 1],
      [2, 6, 1],
    ]
  ),
];

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

export function normalizeFormulaQuery(raw: string): string {
  return raw
    .trim()
    .replace(/[₀-₉]/g, (ch) => SUBSCRIPT_MAP[ch] ?? ch)
    .replace(/\s+/g, '');
}

const LOCAL_ALIAS: Record<string, string> = {
  h2o: 'water',
  nuoc: 'water',
  water: 'water',
  co2: 'co2',
  ch4: 'ch4',
  metan: 'ch4',
  methane: 'ch4',
  nh3: 'nh3',
  amoniac: 'nh3',
  ammonia: 'nh3',
  c2h5oh: 'c2h5oh',
  ch3ch2oh: 'c2h5oh',
  c2h6o: 'c2h5oh',
  ethanol: 'c2h5oh',
  c6h6: 'c6h6',
  benzene: 'c6h6',
  benzen: 'c6h6',
  c2h2: 'c2h2',
  acetylene: 'c2h2',
  axetilen: 'c2h2',
  ethyne: 'c2h2',
  c6h12o6: 'glucose',
  glucose: 'glucose',
  glucoz: 'glucose',
  nh2ch2cooh: 'glycine',
  c2h5no2: 'glycine',
  glycine: 'glycine',
  glyxin: 'glycine',
  h2so4: 'h2so4',
};

export function findVerifiedPreset(query: string): MoleculeData | null {
  const norm = normalizeFormulaQuery(query).toLowerCase();
  if (!norm) return null;
  const direct = VERIFIED_MOLECULE_PRESETS.find(
    (m) =>
      m.id === norm ||
      m.formula.toLowerCase() === norm ||
      m.canonicalFormula.toLowerCase() === norm ||
      m.nameEn.toLowerCase() === norm ||
      m.name.toLowerCase() === norm
  );
  if (direct) return direct;
  const mappedId = LOCAL_ALIAS[norm];
  if (!mappedId) return null;
  return VERIFIED_MOLECULE_PRESETS.find((m) => m.id === mappedId) ?? null;
}

export function computeBondDistanceAngstrom(a: AtomRecord, b: AtomRecord): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Computes bond angle A-B-C in degrees with B as vertex atom */
export function computeBondAngleDegrees(a: AtomRecord, vertexB: AtomRecord, c: AtomRecord): number {
  const ux = a.x - vertexB.x;
  const uy = a.y - vertexB.y;
  const uz = a.z - vertexB.z;
  const vx = c.x - vertexB.x;
  const vy = c.y - vertexB.y;
  const vz = c.z - vertexB.z;
  const lu = Math.hypot(ux, uy, uz);
  const lv = Math.hypot(vx, vy, vz);
  if (lu < 1e-8 || lv < 1e-8) return 0;
  const cosTheta = Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}
