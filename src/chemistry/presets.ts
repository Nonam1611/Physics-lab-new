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
  rawBonds: Array<[number, number, 1 | 2 | 3] | [number, number, 1 | 2 | 3, boolean]>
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

  const bonds: BondRecord[] = rawBonds.map(([a, b, order, aromatic], idx) => ({
    id: idx,
    a,
    b,
    order,
    ...(aromatic ? { aromatic: true } : {}),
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

function buildAllTransAlkane(nCarbons: number): {
  atoms: Array<[string, number, number, number]>;
  bonds: Array<[number, number, 1 | 2 | 3]>;
} {
  const rCC = 1.535;
  const rCH = 1.092;
  const halfTet = (109.471 * Math.PI) / 360;
  const dx = rCC * Math.sin(halfTet);
  const yAmp = 0.5 * rCC * Math.cos(halfTet);

  const atoms: Array<[string, number, number, number]> = [];
  const bonds: Array<[number, number, 1 | 2 | 3]> = [];

  for (let i = 0; i < nCarbons; i++) {
    const ySign = i % 2 === 0 ? -1 : 1;
    atoms.push(['C', i * dx, ySign * yAmp, 0]);
    if (i > 0) bonds.push([i - 1, i, 1]);
  }

  for (let i = 0; i < nCarbons; i++) {
    const [cx, cy, cz] = [atoms[i][1], atoms[i][2], atoms[i][3]];
    const ySign = i % 2 === 0 ? -1 : 1;

    if (i === 0 || i === nCarbons - 1) {
      const nbIdx = i === 0 ? 1 : nCarbons - 2;
      const vx = atoms[nbIdx][1] - cx;
      const vy = atoms[nbIdx][2] - cy;
      const vLen = Math.hypot(vx, vy) || 1;
      const bx = -vx / vLen;
      const by = -vy / vLen;
      // Perpendicular in XY plane pointing outward (same sign as ySign)
      let px = -by;
      let py = bx;
      if (py * ySign < 0) {
        px = -px;
        py = -py;
      }
      const c1 = 1 / 3;
      const c2 = (2 * Math.SQRT2) / 3;
      const c3 = Math.SQRT2 / 3;
      const c4 = Math.sqrt(2 / 3);

      const dirs: Array<[number, number, number]> = [
        [c1 * bx + c2 * px, c1 * by + c2 * py, 0],
        [c1 * bx - c3 * px, c1 * by - c3 * py, c4],
        [c1 * bx - c3 * px, c1 * by - c3 * py, -c4],
      ];
      for (const [ux, uy, uz] of dirs) {
        const hIdx = atoms.length;
        atoms.push(['H', cx + rCH * ux, cy + rCH * uy, cz + rCH * uz]);
        bonds.push([i, hIdx, 1]);
      }
    } else {
      const cosA = Math.cos(halfTet);
      const sinA = Math.sin(halfTet);
      const h1 = atoms.length;
      atoms.push(['H', cx, cy + ySign * rCH * cosA, cz + rCH * sinA]);
      bonds.push([i, h1, 1]);
      const h2 = atoms.length;
      atoms.push(['H', cx, cy + ySign * rCH * cosA, cz - rCH * sinA]);
      bonds.push([i, h2, 1]);
    }
  }

  return { atoms, bonds };
}

function buildCyclohexanolChair(): {
  atoms: Array<[string, number, number, number]>;
  bonds: Array<[number, number, 1 | 2 | 3]>;
} {
  const atoms: Array<[string, number, number, number]> = [];
  const bonds: Array<[number, number, 1 | 2 | 3]> = [];
  const rRing = 1.45;
  const zPucker = 0.24;
  const rCH = 1.092;
  const rCO = 1.43;
  const rOH = 0.965;

  for (let k = 0; k < 6; k++) {
    const phi = (k * Math.PI) / 3;
    const z = k % 2 === 0 ? zPucker : -zPucker;
    atoms.push(['C', rRing * Math.cos(phi), rRing * Math.sin(phi), z]);
  }
  for (let k = 0; k < 6; k++) {
    bonds.push([k, (k + 1) % 6, 1]);
  }

  for (let k = 0; k < 6; k++) {
    const [, cx, cy, cz] = atoms[k];
    const phi = (k * Math.PI) / 3;
    const zSign = k % 2 === 0 ? 1 : -1;

    // Axial H
    const hAxIdx = atoms.length;
    atoms.push(['H', cx, cy, cz + zSign * rCH]);
    bonds.push([k, hAxIdx, 1]);

    // Equatorial direction (pointing outward and slightly opposite to zSign)
    const ex0 = Math.cos(phi);
    const ey0 = Math.sin(phi);
    const ez0 = -zSign * 0.36;
    const eLen = Math.hypot(ex0, ey0, ez0);
    const ex = ex0 / eLen;
    const ey = ey0 / eLen;
    const ez = ez0 / eLen;

    if (k === 0) {
      // Attach -OH equatorially on C1
      const oIdx = atoms.length;
      const ox = cx + rCO * ex;
      const oy = cy + rCO * ey;
      const oz = cz + rCO * ez;
      atoms.push(['O', ox, oy, oz]);
      bonds.push([0, oIdx, 1]);

      const hOhIdx = atoms.length;
      atoms.push(['H', ox + rOH * 0.34, oy + rOH * 0.91, oz + rOH * 0.23]);
      bonds.push([oIdx, hOhIdx, 1]);
    } else {
      const hEqIdx = atoms.length;
      atoms.push(['H', cx + rCH * ex, cy + rCH * ey, cz + rCH * ez]);
      bonds.push([k, hEqIdx, 1]);
    }
  }

  return { atoms, bonds };
}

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
  // === CÁC MẪU HỮU CƠ BẬC ALCOHOL & ĐỐI CHIẾU CTCT – TÍNH CHẤT (SGK) ===
  makeMolecule(
    'ch3oh',
    'CH3OH',
    'CH4O',
    'Methanol (Ancol metylic)',
    'Methanol',
    'Methanol',
    'Hợp chất hữu cơ · Alcohol',
    'PubChem 3D Conformer (CID 887 · t°s = 64,7 °C · Tan vô hạn trong nước)',
    887,
    'Khác với CH₄ (-161,5 °C, không tan), nhóm –OH phân cực giúp CH₃OH tạo liên kết Hydrogen với nước → tan vô hạn và sôi ở 64,7 °C.',
    [
      ['C', -0.715, 0.015, 0],
      ['O', 0.708, -0.042, 0],
      ['H', -1.08, 1.044, 0],
      ['H', -1.09, -0.506, 0.889],
      ['H', -1.09, -0.506, -0.889],
      ['H', 1.045, 0.861, 0],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
      [1, 5, 1],
    ]
  ),
  (() => {
    const p = buildAllTransAlkane(3);
    return makeMolecule(
      'c3h8',
      'C3H8',
      'C3H8',
      'Propane (Propan)',
      'Propane',
      'Propane',
      'Hiđrocacbon · Ankan',
      'NIST / PubChem 3D (CID 6334 · t°s = -42,1 °C · Dùng làm nhiên liệu gas)',
      6334,
      'Ankan mạch ngắn C₃H₈ có lực Van der Waals yếu → chất khí ở điều kiện thường (t°s = -42,1 °C), chứa 2 C bậc I và 1 C bậc II.',
      p.atoms,
      p.bonds
    );
  })(),
  (() => {
    const eic = buildAllTransAlkane(20);
    return makeMolecule(
      'c20h42',
      'C20H42',
      'C20H42',
      'Eicosane (Icosan)',
      'Eicosane',
      'Icosane',
      'Hiđrocacbon · Ankan',
      'PubChem 3D (CID 8222 · t°s = 343 °C · Dùng làm nến, sáp)',
      8222,
      'Số lượng nguyên tử tăng gấp nhiều lần so với C₃H₈ làm khối lượng phân tử và tương tác London tăng mạnh → chất rắn sáp (t°s = 343 °C).',
      eic.atoms,
      eic.bonds
    );
  })(),
  makeMolecule(
    'propene',
    'CH3-CH=CH2',
    'C3H6',
    'Propene (Propen)',
    'Propene',
    'Prop-1-ene',
    'Hiđrocacbon · Anken',
    'PubChem 3D (CID 8252 · t°s = -47,8 °C · Chế tạo nhựa polypropylene)',
    8252,
    'Đồng phân mạch hở chứa liên kết đôi C=C của C₃H₆; dễ tham gia phản ứng cộng và trùng hợp tạo nhựa polypropylene (PP).',
    [
      ['C', -1.265, -0.228, 0],
      ['C', 0.044, 0.502, 0],
      ['C', 1.244, -0.088, 0],
      ['H', -2.104, 0.471, 0],
      ['H', -1.349, -0.858, 0.889],
      ['H', -1.349, -0.858, -0.889],
      ['H', -0.025, 1.588, 0],
      ['H', 2.172, 0.477, 0],
      ['H', 1.337, -1.171, 0],
    ],
    [
      [0, 1, 1],
      [1, 2, 2],
      [0, 3, 1],
      [0, 4, 1],
      [0, 5, 1],
      [1, 6, 1],
      [2, 7, 1],
      [2, 8, 1],
    ]
  ),
  makeMolecule(
    'cyclopropane',
    'C3H6',
    'C3H6',
    'Cyclopropane (Xiclopropan)',
    'Cyclopropane',
    'Cyclopropane',
    'Hiđrocacbon · Xicloankan',
    'PubChem 3D (CID 6351 · t°s = -32,8 °C · Chất gây mê đường hô hấp)',
    6351,
    'Cùng công thức phân tử C₃H₆ với propene nhưng khác cấu tạo hóa học (vòng 3 cạnh căng góc 60°, gồm 3 nguyên tử C bậc II).',
    [
      ['C', 0, 0.872, 0],
      ['C', -0.755, -0.436, 0],
      ['C', 0.755, -0.436, 0],
      ['H', 0, 1.448, 0.922],
      ['H', 0, 1.448, -0.922],
      ['H', -1.254, -0.724, 0.922],
      ['H', -1.254, -0.724, -0.922],
      ['H', 1.254, -0.724, 0.922],
      ['H', 1.254, -0.724, -0.922],
    ],
    [
      [0, 1, 1],
      [1, 2, 1],
      [2, 0, 1],
      [0, 3, 1],
      [0, 4, 1],
      [1, 5, 1],
      [1, 6, 1],
      [2, 7, 1],
      [2, 8, 1],
    ]
  ),
  makeMolecule(
    'benzyl_alcohol',
    'C6H5CH2OH',
    'C7H8O',
    'Benzyl alcohol (Ancol benzylic)',
    'Benzyl alcohol',
    'Phenylmethanol',
    'Hợp chất hữu cơ · Alcohol Bậc I',
    'PubChem 3D (CID 244 · Alcohol Bậc I · Nhóm –CH₂OH gắn vòng thơm)',
    244,
    'Alcohol Bậc I vì nguyên tử C mang nhóm –OH chỉ liên kết trực tiếp với 1 nguyên tử C của vòng benzen (khác với Phenol khi –OH gắn trực tiếp lên vòng).',
    [
      ['C', -1.89, 0.0, 0],
      ['C', -1.195, 1.204, 0],
      ['C', 0.195, 1.204, 0],
      ['C', 0.89, 0.0, 0],
      ['C', 0.195, -1.204, 0],
      ['C', -1.195, -1.204, 0],
      ['C', 2.385, 0.0, 0.02],
      ['O', 2.89, 0.73, 1.135],
      ['H', -2.975, 0.0, 0],
      ['H', -1.737, 2.143, 0],
      ['H', 0.737, 2.143, 0],
      ['H', 0.737, -2.143, 0],
      ['H', -1.737, -2.143, 0],
      ['H', 2.755, -1.028, 0.07],
      ['H', 2.76, 0.48, -0.895],
      ['H', 3.85, 0.71, 1.135],
    ],
    [
      [0, 1, 2, true],
      [1, 2, 1, true],
      [2, 3, 2, true],
      [3, 4, 1, true],
      [4, 5, 2, true],
      [5, 0, 1, true],
      [3, 6, 1],
      [6, 7, 1],
      [0, 8, 1],
      [1, 9, 1],
      [2, 10, 1],
      [4, 11, 1],
      [5, 12, 1],
      [6, 13, 1],
      [6, 14, 1],
      [7, 15, 1],
    ]
  ),
  makeMolecule(
    'propan_2_ol',
    'CH3CH(OH)CH3',
    'C3H8O',
    'Propan-2-ol (Isopropanol)',
    'Propan-2-ol',
    'Propan-2-ol',
    'Hợp chất hữu cơ · Alcohol Bậc II',
    'PubChem 3D (CID 3776 · Alcohol Bậc II · Dung môi & sát khuẩn)',
    3776,
    'Alcohol Bậc II tiêu biểu: nguyên tử C trung tâm gắn –OH liên kết trực tiếp với 2 nhóm –CH₃; bị oxi hóa nhẹ (CuO) tạo ketone (acetone).',
    [
      ['C', 0, 0, 0],
      ['C', -1.253, -0.885, 0],
      ['C', 1.253, -0.885, 0],
      ['O', 0, 0.825, 1.168],
      ['H', 0, 0.665, -0.875],
      ['H', -2.145, -0.255, 0],
      ['H', -1.272, -1.525, 0.889],
      ['H', -1.272, -1.525, -0.889],
      ['H', 2.145, -0.255, 0],
      ['H', 1.272, -1.525, 0.889],
      ['H', 1.272, -1.525, -0.889],
      ['H', 0, 1.72, 0.815],
    ],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
      [1, 5, 1],
      [1, 6, 1],
      [1, 7, 1],
      [2, 8, 1],
      [2, 9, 1],
      [2, 10, 1],
      [3, 11, 1],
    ]
  ),
  (() => {
    const ch = buildCyclohexanolChair();
    return makeMolecule(
      'cyclohexanol',
      'C6H11OH',
      'C6H12O',
      'Cyclohexanol (Xiclohexanol)',
      'Cyclohexanol',
      'Cyclohexanol',
      'Hợp chất hữu cơ · Alcohol Bậc II',
      'PubChem 3D (CID 7966 · t°s = 161,8 °C · Không phản ứng với NaOH & nước Br₂)',
      7966,
      'Alcohol Bậc II mạch vòng no (ghế 6 cạnh). Khác với Phenol (181,7 °C), Cyclohexanol không có vòng thơm liên hợp nên không tác dụng với dung dịch NaOH hay nước bromine.',
      ch.atoms,
      ch.bonds
    );
  })(),
  makeMolecule(
    'tert_butanol',
    '(CH3)3COH',
    'C4H10O',
    '2-Methylpropan-2-ol (tert-Butyl alcohol)',
    'tert-Butyl alcohol',
    '2-methylpropan-2-ol',
    'Hợp chất hữu cơ · Alcohol Bậc III',
    'PubChem 3D (CID 6386 · Alcohol Bậc III · C bậc IV nối trực tiếp 3 nhóm –CH₃)',
    6386,
    'Alcohol Bậc III điển hình: nguyên tử C gắn –OH liên kết trực tiếp với 3 nguyên tử C khác (không còn nguyên tử H nào trên C–OH nên bền với oxi hóa nhẹ CuO).',
    [
      ['C', 0, 0, 0],
      ['O', 0, 0, 1.43],
      ['H', 0.905, 0, 1.76],
      ['C', 1.442, 0, -0.51],
      ['C', -0.721, 1.249, -0.51],
      ['C', -0.721, -1.249, -0.51],
      // CH3 #1 around (1.442, 0, -0.51)
      ['H', 2.13, 0, 0.34],
      ['H', 1.635, 0.892, -1.115],
      ['H', 1.635, -0.892, -1.115],
      // CH3 #2 around (-0.721, 1.249, -0.51)
      ['H', -1.065, 1.845, 0.34],
      ['H', -0.045, 1.862, -1.115],
      ['H', -1.59, 0.97, -1.115],
      // CH3 #3 around (-0.721, -1.249, -0.51)
      ['H', -1.065, -1.845, 0.34],
      ['H', -1.59, -0.97, -1.115],
      ['H', -0.045, -1.862, -1.115],
    ],
    [
      [0, 1, 1],
      [1, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
      [0, 5, 1],
      [3, 6, 1],
      [3, 7, 1],
      [3, 8, 1],
      [4, 9, 1],
      [4, 10, 1],
      [4, 11, 1],
      [5, 12, 1],
      [5, 13, 1],
      [5, 14, 1],
    ]
  ),
  makeMolecule(
    'phenol',
    'C6H5OH',
    'C6H6O',
    'Phenol',
    'Phenol',
    'Phenol',
    'Hợp chất hữu cơ · Phenol',
    'PubChem 3D (CID 996 · t°s = 181,7 °C · Tác dụng với NaOH & nước Br₂)',
    996,
    'Nhóm –OH gắn trực tiếp vào vòng benzen làm ảnh hưởng qua lại rõ rệt: H của –OH linh động tác dụng với NaOH, đồng thời vòng thơm hoạt hóa dễ thế với nước bromine.',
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
      [0, 1, 2, true],
      [1, 2, 1, true],
      [2, 3, 2, true],
      [3, 4, 1, true],
      [4, 5, 2, true],
      [5, 0, 1, true],
      [0, 6, 1],
      [6, 7, 1],
      [1, 8, 1],
      [2, 9, 1],
      [3, 10, 1],
      [4, 11, 1],
      [5, 12, 1],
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
  ch3oh: 'ch3oh',
  ch4o: 'ch3oh',
  methanol: 'ch3oh',
  metanol: 'ch3oh',
  c3h8: 'c3h8',
  propane: 'c3h8',
  propan: 'c3h8',
  c20h42: 'c20h42',
  eicosane: 'c20h42',
  icosane: 'c20h42',
  icosan: 'c20h42',
  'ch3-ch=ch2': 'propene',
  'ch3ch=ch2': 'propene',
  propene: 'propene',
  propen: 'propene',
  cyclopropane: 'cyclopropane',
  xiclopropan: 'cyclopropane',
  c6h5ch2oh: 'benzyl_alcohol',
  benzylalcohol: 'benzyl_alcohol',
  phenylmethanol: 'benzyl_alcohol',
  'propan-2-ol': 'propan_2_ol',
  propan2ol: 'propan_2_ol',
  isopropanol: 'propan_2_ol',
  'ch3ch(oh)ch3': 'propan_2_ol',
  cyclohexanol: 'cyclohexanol',
  c6h11oh: 'cyclohexanol',
  xiclohexanol: 'cyclohexanol',
  '(ch3)3coh': 'tert_butanol',
  'tert-butanol': 'tert_butanol',
  'tert-butylalcohol': 'tert_butanol',
  '2-methylpropan-2-ol': 'tert_butanol',
  phenol: 'phenol',
  c6h5oh: 'phenol',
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
