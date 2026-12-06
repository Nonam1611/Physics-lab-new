export type ElementCategoryVi =
  | 'Phi kim'
  | 'Khí hiếm'
  | 'Halogen'
  | 'Á kim'
  | 'Kim loại kiềm'
  | 'Kim loại kiềm thổ'
  | 'Kim loại chuyển tiếp'
  | 'Kim loại yếu'
  | 'Họ Lantan';

export interface ElementInfo {
  symbol: string;
  atomicNumber: number;
  nameVi: string;
  nameEn: string;
  atomicMass: number;
  cpkColor: string;
  covalentRadius: number; // Angstrom (Cordero et al.)
  vdwRadius: number; // Angstrom (Bondi / Alvarez)
  standardValence: number;
  allowedValences: number[];
  electronegativity?: number;
  categoryVi: ElementCategoryVi;
}

type ElementSeedTuple = [
  symbol: string,
  atomicNumber: number,
  nameVi: string,
  nameEn: string,
  atomicMass: number,
  cpkColor: string,
  covalentRadius: number,
  vdwRadius: number,
  standardValence: number,
  allowedValences: number[],
  categoryVi: ElementCategoryVi,
  electronegativity?: number,
];

function buildElement(t: ElementSeedTuple): ElementInfo {
  return {
    symbol: t[0],
    atomicNumber: t[1],
    nameVi: t[2],
    nameEn: t[3],
    atomicMass: t[4],
    cpkColor: t[5],
    covalentRadius: t[6],
    vdwRadius: t[7],
    standardValence: t[8],
    allowedValences: t[9],
    categoryVi: t[10],
    electronegativity: t[11],
  };
}

/**
 * Toàn bộ các nguyên tố bền từ Z = 1 đến Z = 83 (loại trừ đồng vị/nguyên tố không bền như Tc-43, Pm-61, Z >= 84)
 * kèm danh mục khí hiếm ở tầng tra cứu để vẫn hiển thị đúng màu CPK nếu dữ liệu PubChem/PDB có chứa.
 */
const ELEMENT_TUPLES: ElementSeedTuple[] = [
  // Chu kỳ 1
  ['H', 1, 'Hydro', 'Hydrogen', 1.008, '#F8FAFC', 0.31, 1.2, 1, [1], 'Phi kim', 2.2],
  ['He', 2, 'Heli', 'Helium', 4.0026, '#D9FFFF', 0.28, 1.4, 0, [0], 'Khí hiếm'],

  // Chu kỳ 2
  ['Li', 3, 'Liti', 'Lithium', 6.94, '#CC80FF', 1.28, 1.82, 1, [1], 'Kim loại kiềm', 0.98],
  ['Be', 4, 'Beri', 'Beryllium', 9.0122, '#C2FF00', 0.96, 1.53, 2, [2], 'Kim loại kiềm thổ', 1.57],
  ['B', 5, 'Bo', 'Boron', 10.81, '#FB7185', 0.84, 1.92, 3, [3], 'Á kim', 2.04],
  ['C', 6, 'Cacbon', 'Carbon', 12.011, '#52525B', 0.76, 1.7, 4, [4], 'Phi kim', 2.55],
  ['N', 7, 'Nitơ', 'Nitrogen', 14.007, '#2563EB', 0.71, 1.55, 3, [3, 4], 'Phi kim', 3.04],
  ['O', 8, 'Oxi', 'Oxygen', 15.999, '#EF4444', 0.66, 1.52, 2, [2], 'Phi kim', 3.44],
  ['F', 9, 'Flo', 'Fluorine', 18.998, '#4ADE80', 0.57, 1.47, 1, [1], 'Halogen', 3.98],
  ['Ne', 10, 'Neon', 'Neon', 20.18, '#B3E3F5', 0.58, 1.54, 0, [0], 'Khí hiếm'],

  // Chu kỳ 3
  ['Na', 11, 'Natri', 'Sodium', 22.99, '#8B5CF6', 1.66, 2.27, 1, [1], 'Kim loại kiềm', 0.93],
  ['Mg', 12, 'Magie', 'Magnesium', 24.305, '#10B981', 1.41, 1.73, 2, [2], 'Kim loại kiềm thổ', 1.31],
  ['Al', 13, 'Nhôm', 'Aluminium', 26.982, '#94A3B8', 1.21, 1.84, 3, [3], 'Kim loại yếu', 1.61],
  ['Si', 14, 'Silic', 'Silicon', 28.085, '#CA8A04', 1.11, 2.1, 4, [4], 'Á kim', 1.9],
  ['P', 15, 'Photpho', 'Phosphorus', 30.974, '#F97316', 1.07, 1.8, 3, [3, 5], 'Phi kim', 2.19],
  ['S', 16, 'Lưu huỳnh', 'Sulfur', 32.06, '#EAB308', 1.05, 1.8, 2, [2, 4, 6], 'Phi kim', 2.58],
  ['Cl', 17, 'Clo', 'Chlorine', 35.45, '#16A34A', 1.02, 1.75, 1, [1, 3, 5, 7], 'Halogen', 3.16],
  ['Ar', 18, 'Argon', 'Argon', 39.948, '#80D1E3', 1.06, 1.88, 0, [0], 'Khí hiếm'],

  // Chu kỳ 4
  ['K', 19, 'Kali', 'Potassium', 39.098, '#9333EA', 2.03, 2.75, 1, [1], 'Kim loại kiềm', 0.82],
  ['Ca', 20, 'Canxi', 'Calcium', 40.078, '#059669', 1.76, 2.31, 2, [2], 'Kim loại kiềm thổ', 1.0],
  ['Sc', 21, 'Scandi', 'Scandium', 44.956, '#E2E8F0', 1.7, 2.11, 3, [3], 'Kim loại chuyển tiếp', 1.36],
  ['Ti', 22, 'Titan', 'Titanium', 47.867, '#9CA3AF', 1.6, 2.0, 4, [2, 3, 4], 'Kim loại chuyển tiếp', 1.54],
  ['V', 23, 'Vanadi', 'Vanadium', 50.942, '#A6A6AB', 1.53, 1.92, 5, [2, 3, 4, 5], 'Kim loại chuyển tiếp', 1.63],
  ['Cr', 24, 'Crom', 'Chromium', 51.996, '#8A99C7', 1.39, 1.89, 3, [2, 3, 6], 'Kim loại chuyển tiếp', 1.66],
  ['Mn', 25, 'Mangan', 'Manganese', 54.938, '#9C7AC7', 1.39, 1.97, 2, [2, 4, 7], 'Kim loại chuyển tiếp', 1.55],
  ['Fe', 26, 'Sắt', 'Iron', 55.845, '#B45309', 1.32, 2.0, 3, [2, 3], 'Kim loại chuyển tiếp', 1.83],
  ['Co', 27, 'Coban', 'Cobalt', 58.933, '#F090A0', 1.26, 1.92, 2, [2, 3], 'Kim loại chuyển tiếp', 1.88],
  ['Ni', 28, 'Niken', 'Nickel', 58.693, '#50D050', 1.24, 1.63, 2, [2], 'Kim loại chuyển tiếp', 1.91],
  ['Cu', 29, 'Đồng', 'Copper', 63.546, '#D97706', 1.32, 1.4, 2, [1, 2], 'Kim loại chuyển tiếp', 1.9],
  ['Zn', 30, 'Kẽm', 'Zinc', 65.38, '#64748B', 1.22, 1.39, 2, [2], 'Kim loại chuyển tiếp', 1.65],
  ['Ga', 31, 'Gali', 'Gallium', 69.723, '#C28F8F', 1.22, 1.87, 3, [3], 'Kim loại yếu', 1.81],
  ['Ge', 32, 'Gemani', 'Germanium', 72.63, '#668F8F', 1.2, 2.11, 4, [2, 4], 'Á kim', 2.01],
  ['As', 33, 'Asen', 'Arsenic', 74.922, '#BD80E3', 1.19, 1.85, 3, [3, 5], 'Á kim', 2.18],
  ['Se', 34, 'Selen', 'Selenium', 78.971, '#FFA100', 1.2, 1.9, 2, [2, 4, 6], 'Phi kim', 2.55],
  ['Br', 35, 'Brom', 'Bromine', 79.904, '#991B1B', 1.2, 1.85, 1, [1, 3, 5], 'Halogen', 2.96],
  ['Kr', 36, 'Krypton', 'Krypton', 83.798, '#5CB8D1', 1.16, 2.02, 0, [0, 2], 'Khí hiếm', 3.0],

  // Chu kỳ 5 (bỏ Tc-43 không bền)
  ['Rb', 37, 'Rubidi', 'Rubidium', 85.468, '#702EB0', 2.2, 3.03, 1, [1], 'Kim loại kiềm', 0.82],
  ['Sr', 38, 'Stronti', 'Strontium', 87.62, '#00C957', 1.95, 2.49, 2, [2], 'Kim loại kiềm thổ', 0.95],
  ['Y', 39, 'Ytri', 'Yttrium', 88.906, '#94FFFF', 1.9, 2.19, 3, [3], 'Kim loại chuyển tiếp', 1.22],
  ['Zr', 40, 'Zirconi', 'Zirconium', 91.224, '#94E0E0', 1.75, 2.06, 4, [4], 'Kim loại chuyển tiếp', 1.33],
  ['Nb', 41, 'Niobi', 'Niobium', 92.906, '#73C2C9', 1.64, 2.07, 5, [3, 5], 'Kim loại chuyển tiếp', 1.6],
  ['Mo', 42, 'Molipden', 'Molybdenum', 95.95, '#54B5B5', 1.54, 2.09, 6, [2, 4, 6], 'Kim loại chuyển tiếp', 2.16],
  ['Ru', 44, 'Ruteni', 'Ruthenium', 101.07, '#248F8F', 1.46, 2.07, 3, [3, 4, 8], 'Kim loại chuyển tiếp', 2.2],
  ['Rh', 45, 'Rodi', 'Rhodium', 102.91, '#0A7D8C', 1.42, 1.95, 3, [3], 'Kim loại chuyển tiếp', 2.28],
  ['Pd', 46, 'Paladi', 'Palladium', 106.42, '#006985', 1.39, 1.63, 2, [2, 4], 'Kim loại chuyển tiếp', 2.2],
  ['Ag', 47, 'Bạc', 'Silver', 107.87, '#CBD5E1', 1.45, 1.72, 1, [1], 'Kim loại chuyển tiếp', 1.93],
  ['Cd', 48, 'Cadimi', 'Cadmium', 112.41, '#FFD98F', 1.44, 1.58, 2, [2], 'Kim loại chuyển tiếp', 1.69],
  ['In', 49, 'Indi', 'Indium', 114.82, '#A67573', 1.42, 1.93, 3, [3], 'Kim loại yếu', 1.78],
  ['Sn', 50, 'Thiếc', 'Tin', 118.71, '#668080', 1.39, 2.17, 4, [2, 4], 'Kim loại yếu', 1.96],
  ['Sb', 51, 'Antimon', 'Antimony', 121.76, '#9E63B5', 1.39, 2.06, 3, [3, 5], 'Á kim', 2.05],
  ['Te', 52, 'Telu', 'Tellurium', 127.6, '#D47A00', 1.38, 2.06, 2, [2, 4, 6], 'Á kim', 2.1],
  ['I', 53, 'Iot', 'Iodine', 126.9, '#7E22CE', 1.39, 1.98, 1, [1, 5, 7], 'Halogen', 2.66],
  ['Xe', 54, 'Xenon', 'Xenon', 131.29, '#429EB0', 1.4, 2.16, 0, [0, 2, 4, 6], 'Khí hiếm', 2.6],

  // Chu kỳ 6 (bỏ Pm-61 không bền)
  ['Cs', 55, 'Xesi', 'Cesium', 132.91, '#57178F', 2.44, 3.43, 1, [1], 'Kim loại kiềm', 0.79],
  ['Ba', 56, 'Bari', 'Barium', 137.33, '#00B33C', 2.15, 2.68, 2, [2], 'Kim loại kiềm thổ', 0.89],
  ['La', 57, 'Lantan', 'Lanthanum', 138.91, '#70D4FF', 2.07, 2.4, 3, [3], 'Họ Lantan', 1.1],
  ['Ce', 58, 'Xeri', 'Cerium', 140.12, '#FFFFC7', 2.04, 2.35, 3, [3, 4], 'Họ Lantan', 1.12],
  ['Pr', 59, 'Praseodim', 'Praseodymium', 140.91, '#D9FFC7', 2.03, 2.39, 3, [3], 'Họ Lantan', 1.13],
  ['Nd', 60, 'Neodim', 'Neodymium', 144.24, '#C7FFC7', 2.01, 2.29, 3, [3], 'Họ Lantan', 1.14],
  ['Sm', 62, 'Samari', 'Samarium', 150.36, '#8FFFC7', 1.98, 2.36, 3, [2, 3], 'Họ Lantan', 1.17],
  ['Eu', 63, 'Europi', 'Europium', 151.96, '#61FFC7', 1.98, 2.33, 3, [2, 3], 'Họ Lantan', 1.2],
  ['Gd', 64, 'Gadolini', 'Gadolinium', 157.25, '#45FFC7', 1.96, 2.37, 3, [3], 'Họ Lantan', 1.2],
  ['Tb', 65, 'Terbi', 'Terbium', 158.93, '#30FFC7', 1.94, 2.33, 3, [3], 'Họ Lantan', 1.2],
  ['Dy', 66, 'Dysprosi', 'Dysprosium', 162.5, '#1FFFC7', 1.92, 2.31, 3, [3], 'Họ Lantan', 1.22],
  ['Ho', 67, 'Holmi', 'Holmium', 164.93, '#00FF9C', 1.92, 2.3, 3, [3], 'Họ Lantan', 1.23],
  ['Er', 68, 'Erbi', 'Erbium', 167.26, '#00E675', 1.89, 2.32, 3, [3], 'Họ Lantan', 1.24],
  ['Tm', 69, 'Tuli', 'Thulium', 168.93, '#00D452', 1.9, 2.27, 3, [3], 'Họ Lantan', 1.25],
  ['Yb', 70, 'Yterbi', 'Ytterbium', 173.05, '#00BF38', 1.87, 2.42, 3, [2, 3], 'Họ Lantan', 1.1],
  ['Lu', 71, 'Luteti', 'Lutetium', 174.97, '#00AB24', 1.87, 2.24, 3, [3], 'Họ Lantan', 1.27],
  ['Hf', 72, 'Hafni', 'Hafnium', 178.49, '#4DC2FF', 1.75, 2.12, 4, [4], 'Kim loại chuyển tiếp', 1.3],
  ['Ta', 73, 'Tantan', 'Tantalum', 180.95, '#4DA6FF', 1.7, 2.17, 5, [5], 'Kim loại chuyển tiếp', 1.5],
  ['W', 74, 'Vonfram', 'Tungsten', 183.84, '#2194D6', 1.62, 2.1, 6, [4, 6], 'Kim loại chuyển tiếp', 2.36],
  ['Re', 75, 'Reni', 'Rhenium', 186.21, '#267DAB', 1.51, 2.17, 7, [4, 7], 'Kim loại chuyển tiếp', 1.9],
  ['Os', 76, 'Osmi', 'Osmium', 190.23, '#266696', 1.44, 2.16, 4, [4, 8], 'Kim loại chuyển tiếp', 2.2],
  ['Ir', 77, 'Iridi', 'Iridium', 192.22, '#175487', 1.41, 2.02, 3, [3, 4], 'Kim loại chuyển tiếp', 2.2],
  ['Pt', 78, 'Bạch kim', 'Platinum', 195.08, '#D0D0E0', 1.36, 1.75, 2, [2, 4], 'Kim loại chuyển tiếp', 2.28],
  ['Au', 79, 'Vàng', 'Gold', 196.97, '#FACC15', 1.36, 1.66, 1, [1, 3], 'Kim loại chuyển tiếp', 2.54],
  ['Hg', 80, 'Thủy ngân', 'Mercury', 200.59, '#B8B8D0', 1.32, 1.55, 2, [1, 2], 'Kim loại chuyển tiếp', 2.0],
  ['Tl', 81, 'Tali', 'Thallium', 204.38, '#A6544D', 1.45, 1.96, 1, [1, 3], 'Kim loại yếu', 1.62],
  ['Pb', 82, 'Chì', 'Lead', 207.2, '#575961', 1.46, 2.02, 2, [2, 4], 'Kim loại yếu', 2.33],
  ['Bi', 83, 'Bitmut', 'Bismuth', 208.98, '#9E4FB5', 1.48, 2.07, 3, [3, 5], 'Kim loại yếu', 2.02],
];

export const ELEMENTS: Record<string, ElementInfo> = Object.fromEntries(
  ELEMENT_TUPLES.map((tuple) => {
    const el = buildElement(tuple);
    return [el.symbol, el];
  })
);

/**
 * Danh sách nguyên tố dùng trong Bảng nguyên tố tạo phân tử:
 * Gồm 76 nguyên tố bền (Z = 1..83), loại trừ khí hiếm (He, Ne, Ar, Kr, Xe) và các nguyên tố không bền/phóng xạ.
 */
export const ELEMENT_PALETTE_LIST: ElementInfo[] = Object.values(ELEMENTS)
  .filter((el) => el.categoryVi !== 'Khí hiếm')
  .sort((a, b) => a.atomicNumber - b.atomicNumber);

const BY_ATOMIC_NUMBER: Record<number, ElementInfo> = Object.fromEntries(
  Object.values(ELEMENTS).map((el) => [el.atomicNumber, el])
);

const FALLBACK_SYMBOL_BY_Z: Record<number, string> = {
  43: 'Tc',
  61: 'Pm',
  84: 'Po',
  85: 'At',
  86: 'Rn',
  87: 'Fr',
  88: 'Ra',
  89: 'Ac',
  90: 'Th',
  91: 'Pa',
  92: 'U',
};

export function getElementBySymbol(symbol: string): ElementInfo {
  const norm = symbol.trim();
  const key = norm.length > 0 ? norm[0].toUpperCase() + norm.slice(1).toLowerCase() : 'C';
  return (
    ELEMENTS[key] ?? {
      symbol: key,
      atomicNumber: 0,
      nameVi: key,
      nameEn: key,
      atomicMass: 12,
      cpkColor: '#EC4899',
      covalentRadius: 0.9,
      vdwRadius: 1.75,
      standardValence: 1,
      allowedValences: [1, 2, 3, 4],
      categoryVi: 'Phi kim',
    }
  );
}

export function getElementByAtomicNumber(z: number): ElementInfo {
  if (BY_ATOMIC_NUMBER[z]) return BY_ATOMIC_NUMBER[z];
  const sym = FALLBACK_SYMBOL_BY_Z[z] ?? `E${z}`;
  return {
    symbol: sym,
    atomicNumber: z,
    nameVi: sym,
    nameEn: sym,
    atomicMass: z * 2,
    cpkColor: '#EC4899',
    covalentRadius: 0.95,
    vdwRadius: 1.8,
    standardValence: 2,
    allowedValences: [1, 2, 3, 4],
    categoryVi: 'Kim loại chuyển tiếp',
  };
}
