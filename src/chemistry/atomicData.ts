export type ElementBroadClass = 'Kim loại' | 'Á kim' | 'Phi kim' | 'Khí hiếm';

export type ElectronBlock = 's' | 'p' | 'd' | 'f';

export type NuclearRadiationKind = 'none' | 'alpha' | 'beta_minus' | 'beta_plus' | 'gamma' | 'sf';

export interface AtomSubshell {
  label: string; // e.g. '1s', '3d'
  n: number;
  l: ElectronBlock;
  count: number;
  capacity: number;
}

export interface AtomIonSpec {
  formula: string; // e.g. 'Fe³⁺', 'O²⁻'
  charge: number; // +3, -2
  kind: 'Cation' | 'Anion';
  noteVi: string;
}

export interface DecayDaughterProduct {
  z: number;
  symbol: string;
  nameVi: string;
  massNumber: number;
  emittedParticle: string;
  equation: string;
  secondaryNote?: string;
}

export interface AtomIsotope {
  massNumber: number; // A = Z + N
  symbol: string; // e.g. '¹⁴C'
  nameVi: string;
  protons: number; // Z
  neutrons: number; // A - Z
  electrons: number; // Z (neutral atom)
  stable: boolean;
  abundanceOrHalfLife: string;
  radiationKind: NuclearRadiationKind;
  radiationLabel: string;
  decayNote: string;
  decayDaughter?: DecayDaughterProduct;
}

export interface AtomicElementFull {
  z: number;
  symbol: string;
  nameVi: string;
  nameEn: string;
  atomicMass: number;
  cpkColor: string;
  period: number;
  group: number; // 1..18 (f-block elements carry group 3 + fSeries index)
  groupLabelVi: string; // e.g. '1 (IA)', '14 (IVA)', '8 (VIIIB)'
  block: ElectronBlock;
  broadClass: ElementBroadClass;
  subgroupVi: string;
  electronegativity?: number;
  commonIons: AtomIonSpec[];
  subshells: AtomSubshell[];
  shells: number[]; // [K, L, M, N, O, P, Q]
  configFull: string;
  configShorthand: string;
  valenceElectrons: number;
  isotopes: AtomIsotope[];
}

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

function toSup(num: number): string {
  return String(num)
    .split('')
    .map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch)
    .join('');
}

const AUFBAU_ORDER: Array<{ label: string; n: number; l: ElectronBlock; cap: number }> = [
  { label: '1s', n: 1, l: 's', cap: 2 },
  { label: '2s', n: 2, l: 's', cap: 2 },
  { label: '2p', n: 2, l: 'p', cap: 6 },
  { label: '3s', n: 3, l: 's', cap: 2 },
  { label: '3p', n: 3, l: 'p', cap: 6 },
  { label: '4s', n: 4, l: 's', cap: 2 },
  { label: '3d', n: 3, l: 'd', cap: 10 },
  { label: '4p', n: 4, l: 'p', cap: 6 },
  { label: '5s', n: 5, l: 's', cap: 2 },
  { label: '4d', n: 4, l: 'd', cap: 10 },
  { label: '5p', n: 5, l: 'p', cap: 6 },
  { label: '6s', n: 6, l: 's', cap: 2 },
  { label: '4f', n: 4, l: 'f', cap: 14 },
  { label: '5d', n: 5, l: 'd', cap: 10 },
  { label: '6p', n: 6, l: 'p', cap: 6 },
  { label: '7s', n: 7, l: 's', cap: 2 },
  { label: '5f', n: 5, l: 'f', cap: 14 },
  { label: '6d', n: 6, l: 'd', cap: 10 },
  { label: '7p', n: 7, l: 'p', cap: 6 },
];

// Official IUPAC ground-state exceptions to Madelung filling order
const CONFIG_EXCEPTIONS: Record<number, Record<string, number>> = {
  24: { '3d': 5, '4s': 1 }, // Cr
  29: { '3d': 10, '4s': 1 }, // Cu
  41: { '4d': 4, '5s': 1 }, // Nb
  42: { '4d': 5, '5s': 1 }, // Mo
  44: { '4d': 7, '5s': 1 }, // Ru
  45: { '4d': 8, '5s': 1 }, // Rh
  46: { '4d': 10, '5s': 0 }, // Pd
  47: { '4d': 10, '5s': 1 }, // Ag
  57: { '4f': 0, '5d': 1, '6s': 2 }, // La
  58: { '4f': 1, '5d': 1, '6s': 2 }, // Ce
  64: { '4f': 7, '5d': 1, '6s': 2 }, // Gd
  78: { '5d': 9, '6s': 1 }, // Pt
  79: { '5d': 10, '6s': 1 }, // Au
  89: { '5f': 0, '6d': 1, '7s': 2 }, // Ac
  90: { '5f': 0, '6d': 2, '7s': 2 }, // Th
  91: { '5f': 2, '6d': 1, '7s': 2 }, // Pa
  92: { '5f': 3, '6d': 1, '7s': 2 }, // U
  93: { '5f': 4, '6d': 1, '7s': 2 }, // Np
  96: { '5f': 7, '6d': 1, '7s': 2 }, // Cm
  103: { '5f': 14, '6d': 0, '7s': 2, '7p': 1 }, // Lr
};

const NOBLE_CORES: Array<{ z: number; tag: string }> = [
  { z: 86, tag: '[Rn]' },
  { z: 54, tag: '[Xe]' },
  { z: 36, tag: '[Kr]' },
  { z: 18, tag: '[Ar]' },
  { z: 10, tag: '[Ne]' },
  { z: 2, tag: '[He]' },
];

export function computeElectronConfiguration(z: number): {
  subshells: AtomSubshell[];
  shells: number[];
  configFull: string;
  configShorthand: string;
  valenceElectrons: number;
} {
  const counts = new Map<string, number>();
  let rem = z;
  for (const sub of AUFBAU_ORDER) {
    if (rem <= 0) break;
    const take = Math.min(rem, sub.cap);
    counts.set(sub.label, take);
    rem -= take;
  }

  const exc = CONFIG_EXCEPTIONS[z];
  if (exc) {
    for (const [k, v] of Object.entries(exc)) {
      counts.set(k, v);
    }
  }

  // Sort in shell order (n ascending, then s < p < d < f) for crisp textbook display
  const lRank: Record<ElectronBlock, number> = { s: 0, p: 1, d: 2, f: 3 };
  const subshells: AtomSubshell[] = [];
  for (const sub of AUFBAU_ORDER) {
    const cnt = counts.get(sub.label) ?? 0;
    if (cnt > 0) {
      subshells.push({
        label: sub.label,
        n: sub.n,
        l: sub.l,
        count: cnt,
        capacity: sub.cap,
      });
    }
  }
  subshells.sort((a, b) => (a.n !== b.n ? a.n - b.n : lRank[a.l] - lRank[b.l]));

  const maxN = subshells.reduce((m, s) => Math.max(m, s.n), 1);
  const shells = new Array<number>(maxN).fill(0);
  for (const s of subshells) {
    shells[s.n - 1] += s.count;
  }

  const configFull = subshells.map((s) => `${s.label}${toSup(s.count)}`).join(' ');

  const core = NOBLE_CORES.find((c) => z > c.z);
  let configShorthand = configFull;
  if (core) {
    const coreSub = computeElectronConfiguration(core.z).subshells;
    const coreMap = new Map(coreSub.map((s) => [s.label, s.count]));
    const outer = subshells.filter((s) => (coreMap.get(s.label) ?? 0) !== s.count);
    configShorthand = `${core.tag} ${outer.map((s) => `${s.label}${toSup(s.count)}`).join(' ')}`;
  }

  const outerCount = shells[shells.length - 1] ?? 0;
  return {
    subshells,
    shells,
    configFull,
    configShorthand,
    valenceElectrons: outerCount,
  };
}

/**
 * Computes ground-state electron configuration for a monoatomic ion (charge ≠ 0).
 * For cations, electrons are removed starting from highest principal shell n (e.g. 4s before 3d).
 */
export function computeIonConfiguration(
  z: number,
  charge: number
): {
  electronCount: number;
  subshells: AtomSubshell[];
  shells: number[];
  configFull: string;
  configShorthand: string;
} {
  if (charge === 0) {
    const base = computeElectronConfiguration(z);
    return {
      electronCount: z,
      subshells: base.subshells,
      shells: base.shells,
      configFull: base.configFull,
      configShorthand: base.configShorthand,
    };
  }

  const targetElectrons = Math.max(0, z - charge);
  if (charge < 0) {
    // Anion: fills extra electrons according to Aufbau
    const cfg = computeElectronConfiguration(targetElectrons);
    return {
      electronCount: targetElectrons,
      subshells: cfg.subshells,
      shells: cfg.shells,
      configFull: cfg.configFull,
      configShorthand: cfg.configShorthand,
    };
  }

  // Cation: start from neutral atom subshells and remove from highest n, then highest l (f > d > p > s)
  const neutral = computeElectronConfiguration(z);
  const working = neutral.subshells.map((s) => ({ ...s }));
  const lRank: Record<ElectronBlock, number> = { s: 0, p: 1, d: 2, f: 3 };
  const removalOrder = [...working].sort((a, b) =>
    a.n !== b.n ? b.n - a.n : lRank[b.l] - lRank[a.l]
  );

  let toRemove = charge;
  for (const target of removalOrder) {
    if (toRemove <= 0) break;
    const take = Math.min(toRemove, target.count);
    target.count -= take;
    toRemove -= take;
  }

  const remaining = working.filter((s) => s.count > 0);
  if (remaining.length === 0) {
    return {
      electronCount: 0,
      subshells: [],
      shells: [0],
      configFull: 'Không còn electron (trần hạt nhân)',
      configShorthand: '0 e⁻',
    };
  }

  const maxN = remaining.reduce((m, s) => Math.max(m, s.n), 1);
  const shells = new Array<number>(maxN).fill(0);
  for (const s of remaining) {
    shells[s.n - 1] += s.count;
  }

  const configFull = remaining.map((s) => `${s.label}${toSup(s.count)}`).join(' ');
  const core = NOBLE_CORES.find((c) => targetElectrons > c.z);
  let configShorthand = configFull;
  if (core) {
    const coreSub = computeElectronConfiguration(core.z).subshells;
    const coreMap = new Map(coreSub.map((s) => [s.label, s.count]));
    const outer = remaining.filter((s) => (coreMap.get(s.label) ?? 0) !== s.count);
    configShorthand =
      outer.length > 0
        ? `${core.tag} ${outer.map((s) => `${s.label}${toSup(s.count)}`).join(' ')}`
        : core.tag;
  } else if (targetElectrons === 2 || targetElectrons === 10 || targetElectrons === 18 || targetElectrons === 36 || targetElectrons === 54 || targetElectrons === 86) {
    const exactCore = NOBLE_CORES.find((c) => c.z === targetElectrons);
    if (exactCore) configShorthand = `${configFull} (bền vững như ${exactCore.tag.replace(/[[\]]/g, '')})`;
  }

  return {
    electronCount: targetElectrons,
    subshells: remaining,
    shells,
    configFull,
    configShorthand,
  };
}

// Tuple: [z, symbol, nameVi, nameEn, atomicMass, period, group, block, broadClass, subgroupVi, cpkColor, en?]
type RawAtomTuple = [
  number,
  string,
  string,
  string,
  number,
  number,
  number,
  ElectronBlock,
  ElementBroadClass,
  string,
  string,
  number?,
];

const ALL_118_RAW: RawAtomTuple[] = [
  [1, 'H', 'Hydro', 'Hydrogen', 1.008, 1, 1, 's', 'Phi kim', 'Phi kim', '#F8FAFC', 2.2],
  [2, 'He', 'Heli', 'Helium', 4.0026, 1, 18, 's', 'Khí hiếm', 'Khí hiếm', '#D9FFFF'],

  [3, 'Li', 'Liti', 'Lithium', 6.94, 2, 1, 's', 'Kim loại', 'Kim loại kiềm', '#CC80FF', 0.98],
  [4, 'Be', 'Beri', 'Beryllium', 9.0122, 2, 2, 's', 'Kim loại', 'Kim loại kiềm thổ', '#C2FF00', 1.57],
  [5, 'B', 'Bo', 'Boron', 10.81, 2, 13, 'p', 'Á kim', 'Á kim', '#FB7185', 2.04],
  [6, 'C', 'Cacbon', 'Carbon', 12.011, 2, 14, 'p', 'Phi kim', 'Phi kim', '#52525B', 2.55],
  [7, 'N', 'Nitơ', 'Nitrogen', 14.007, 2, 15, 'p', 'Phi kim', 'Phi kim', '#2563EB', 3.04],
  [8, 'O', 'Oxi', 'Oxygen', 15.999, 2, 16, 'p', 'Phi kim', 'Phi kim', '#EF4444', 3.44],
  [9, 'F', 'Flo', 'Fluorine', 18.998, 2, 17, 'p', 'Phi kim', 'Halogen', '#4ADE80', 3.98],
  [10, 'Ne', 'Neon', 'Neon', 20.18, 2, 18, 'p', 'Khí hiếm', 'Khí hiếm', '#B3E3F5'],

  [11, 'Na', 'Natri', 'Sodium', 22.99, 3, 1, 's', 'Kim loại', 'Kim loại kiềm', '#8B5CF6', 0.93],
  [12, 'Mg', 'Magie', 'Magnesium', 24.305, 3, 2, 's', 'Kim loại', 'Kim loại kiềm thổ', '#10B981', 1.31],
  [13, 'Al', 'Nhôm', 'Aluminium', 26.982, 3, 13, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#94A3B8', 1.61],
  [14, 'Si', 'Silic', 'Silicon', 28.085, 3, 14, 'p', 'Á kim', 'Á kim', '#CA8A04', 1.9],
  [15, 'P', 'Photpho', 'Phosphorus', 30.974, 3, 15, 'p', 'Phi kim', 'Phi kim', '#F97316', 2.19],
  [16, 'S', 'Lưu huỳnh', 'Sulfur', 32.06, 3, 16, 'p', 'Phi kim', 'Phi kim', '#EAB308', 2.58],
  [17, 'Cl', 'Clo', 'Chlorine', 35.45, 3, 17, 'p', 'Phi kim', 'Halogen', '#16A34A', 3.16],
  [18, 'Ar', 'Argon', 'Argon', 39.948, 3, 18, 'p', 'Khí hiếm', 'Khí hiếm', '#80D1E3'],

  [19, 'K', 'Kali', 'Potassium', 39.098, 4, 1, 's', 'Kim loại', 'Kim loại kiềm', '#9333EA', 0.82],
  [20, 'Ca', 'Canxi', 'Calcium', 40.078, 4, 2, 's', 'Kim loại', 'Kim loại kiềm thổ', '#059669', 1.0],
  [21, 'Sc', 'Scandi', 'Scandium', 44.956, 4, 3, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#E2E8F0', 1.36],
  [22, 'Ti', 'Titan', 'Titanium', 47.867, 4, 4, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#9CA3AF', 1.54],
  [23, 'V', 'Vanadi', 'Vanadium', 50.942, 4, 5, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#A6A6AB', 1.63],
  [24, 'Cr', 'Crom', 'Chromium', 51.996, 4, 6, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#8A99C7', 1.66],
  [25, 'Mn', 'Mangan', 'Manganese', 54.938, 4, 7, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#9C7AC7', 1.55],
  [26, 'Fe', 'Sắt', 'Iron', 55.845, 4, 8, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#B45309', 1.83],
  [27, 'Co', 'Coban', 'Cobalt', 58.933, 4, 9, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#F090A0', 1.88],
  [28, 'Ni', 'Niken', 'Nickel', 58.693, 4, 10, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#50D050', 1.91],
  [29, 'Cu', 'Đồng', 'Copper', 63.546, 4, 11, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#D97706', 1.9],
  [30, 'Zn', 'Kẽm', 'Zinc', 65.38, 4, 12, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#64748B', 1.65],
  [31, 'Ga', 'Gali', 'Gallium', 69.723, 4, 13, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#C28F8F', 1.81],
  [32, 'Ge', 'Gemani', 'Germanium', 72.63, 4, 14, 'p', 'Á kim', 'Á kim', '#668F8F', 2.01],
  [33, 'As', 'Asen', 'Arsenic', 74.922, 4, 15, 'p', 'Á kim', 'Á kim', '#BD80E3', 2.18],
  [34, 'Se', 'Selen', 'Selenium', 78.971, 4, 16, 'p', 'Phi kim', 'Phi kim', '#FFA100', 2.55],
  [35, 'Br', 'Brom', 'Bromine', 79.904, 4, 17, 'p', 'Phi kim', 'Halogen', '#991B1B', 2.96],
  [36, 'Kr', 'Krypton', 'Krypton', 83.798, 4, 18, 'p', 'Khí hiếm', 'Khí hiếm', '#5CB8D1', 3.0],

  [37, 'Rb', 'Rubidi', 'Rubidium', 85.468, 5, 1, 's', 'Kim loại', 'Kim loại kiềm', '#702EB0', 0.82],
  [38, 'Sr', 'Stronti', 'Strontium', 87.62, 5, 2, 's', 'Kim loại', 'Kim loại kiềm thổ', '#00C957', 0.95],
  [39, 'Y', 'Ytri', 'Yttrium', 88.906, 5, 3, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#94FFFF', 1.22],
  [40, 'Zr', 'Zirconi', 'Zirconium', 91.224, 5, 4, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#94E0E0', 1.33],
  [41, 'Nb', 'Niobi', 'Niobium', 92.906, 5, 5, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#73C2C9', 1.6],
  [42, 'Mo', 'Molipden', 'Molybdenum', 95.95, 5, 6, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#54B5B5', 2.16],
  [43, 'Tc', 'Tecneti', 'Technetium', 98.0, 5, 7, 'd', 'Kim loại', 'Kim loại chuyển tiếp (phóng xạ)', '#3B9E9E', 1.9],
  [44, 'Ru', 'Ruteni', 'Ruthenium', 101.07, 5, 8, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#248F8F', 2.2],
  [45, 'Rh', 'Rodi', 'Rhodium', 102.91, 5, 9, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#0A7D8C', 2.28],
  [46, 'Pd', 'Paladi', 'Palladium', 106.42, 5, 10, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#006985', 2.2],
  [47, 'Ag', 'Bạc', 'Silver', 107.87, 5, 11, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#CBD5E1', 1.93],
  [48, 'Cd', 'Cadimi', 'Cadmium', 112.41, 5, 12, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#FFD98F', 1.69],
  [49, 'In', 'Indi', 'Indium', 114.82, 5, 13, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#A67573', 1.78],
  [50, 'Sn', 'Thiếc', 'Tin', 118.71, 5, 14, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#668080', 1.96],
  [51, 'Sb', 'Antimon', 'Antimony', 121.76, 5, 15, 'p', 'Á kim', 'Á kim', '#9E63B5', 2.05],
  [52, 'Te', 'Telu', 'Tellurium', 127.6, 5, 16, 'p', 'Á kim', 'Á kim', '#D47A00', 2.1],
  [53, 'I', 'Iot', 'Iodine', 126.9, 5, 17, 'p', 'Phi kim', 'Halogen', '#7E22CE', 2.66],
  [54, 'Xe', 'Xenon', 'Xenon', 131.29, 5, 18, 'p', 'Khí hiếm', 'Khí hiếm', '#429EB0', 2.6],

  [55, 'Cs', 'Xesi', 'Cesium', 132.91, 6, 1, 's', 'Kim loại', 'Kim loại kiềm', '#57178F', 0.79],
  [56, 'Ba', 'Bari', 'Barium', 137.33, 6, 2, 's', 'Kim loại', 'Kim loại kiềm thổ', '#00B33C', 0.89],
  [57, 'La', 'Lantan', 'Lanthanum', 138.91, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#70D4FF', 1.1],
  [58, 'Ce', 'Xeri', 'Cerium', 140.12, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#FFFFC7', 1.12],
  [59, 'Pr', 'Praseodim', 'Praseodymium', 140.91, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#D9FFC7', 1.13],
  [60, 'Nd', 'Neodim', 'Neodymium', 144.24, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#C7FFC7', 1.14],
  [61, 'Pm', 'Prometi', 'Promethium', 145.0, 6, 3, 'f', 'Kim loại', 'Họ Lantan (phóng xạ)', '#A3FFC7', 1.13],
  [62, 'Sm', 'Samari', 'Samarium', 150.36, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#8FFFC7', 1.17],
  [63, 'Eu', 'Europi', 'Europium', 151.96, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#61FFC7', 1.2],
  [64, 'Gd', 'Gadolini', 'Gadolinium', 157.25, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#45FFC7', 1.2],
  [65, 'Tb', 'Terbi', 'Terbium', 158.93, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#30FFC7', 1.2],
  [66, 'Dy', 'Dysprosi', 'Dysprosium', 162.5, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#1FFFC7', 1.22],
  [67, 'Ho', 'Holmi', 'Holmium', 164.93, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#00FF9C', 1.23],
  [68, 'Er', 'Erbi', 'Erbium', 167.26, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#00E675', 1.24],
  [69, 'Tm', 'Tuli', 'Thulium', 168.93, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#00D452', 1.25],
  [70, 'Yb', 'Yterbi', 'Ytterbium', 173.05, 6, 3, 'f', 'Kim loại', 'Họ Lantan', '#00BF38', 1.1],
  [71, 'Lu', 'Luteti', 'Lutetium', 174.97, 6, 3, 'd', 'Kim loại', 'Họ Lantan', '#00AB24', 1.27],
  [72, 'Hf', 'Hafni', 'Hafnium', 178.49, 6, 4, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#4DC2FF', 1.3],
  [73, 'Ta', 'Tantan', 'Tantalum', 180.95, 6, 5, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#4DA6FF', 1.5],
  [74, 'W', 'Vonfram', 'Tungsten', 183.84, 6, 6, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#2194D6', 2.36],
  [75, 'Re', 'Reni', 'Rhenium', 186.21, 6, 7, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#267DAB', 1.9],
  [76, 'Os', 'Osmi', 'Osmium', 190.23, 6, 8, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#266696', 2.2],
  [77, 'Ir', 'Iridi', 'Iridium', 192.22, 6, 9, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#175487', 2.2],
  [78, 'Pt', 'Bạch kim', 'Platinum', 195.08, 6, 10, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#D0D0E0', 2.28],
  [79, 'Au', 'Vàng', 'Gold', 196.97, 6, 11, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#FACC15', 2.54],
  [80, 'Hg', 'Thủy ngân', 'Mercury', 200.59, 6, 12, 'd', 'Kim loại', 'Kim loại chuyển tiếp', '#B8B8D0', 2.0],
  [81, 'Tl', 'Tali', 'Thallium', 204.38, 6, 13, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#A6544D', 1.62],
  [82, 'Pb', 'Chì', 'Lead', 207.2, 6, 14, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#575961', 2.33],
  [83, 'Bi', 'Bitmut', 'Bismuth', 208.98, 6, 15, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp', '#9E4FB5', 2.02],
  [84, 'Po', 'Poloni', 'Polonium', 209.0, 6, 16, 'p', 'Á kim', 'Á kim (phóng xạ)', '#AB5C00', 2.0],
  [85, 'At', 'Astatin', 'Astatine', 210.0, 6, 17, 'p', 'Á kim', 'Halogen / Á kim (phóng xạ)', '#754F45', 2.2],
  [86, 'Rn', 'Radon', 'Radon', 222.0, 6, 18, 'p', 'Khí hiếm', 'Khí hiếm (phóng xạ)', '#428296'],

  [87, 'Fr', 'Franxi', 'Francium', 223.0, 7, 1, 's', 'Kim loại', 'Kim loại kiềm (phóng xạ)', '#420066', 0.7],
  [88, 'Ra', 'Radi', 'Radium', 226.0, 7, 2, 's', 'Kim loại', 'Kim loại kiềm thổ (phóng xạ)', '#007D00', 0.9],
  [89, 'Ac', 'Actini', 'Actinium', 227.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#70ABFA', 1.1],
  [90, 'Th', 'Thori', 'Thorium', 232.04, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#00BAFF', 1.3],
  [91, 'Pa', 'Protactini', 'Protactinium', 231.04, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#00A1FF', 1.5],
  [92, 'U', 'Urani', 'Uranium', 238.03, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#008FFF', 1.38],
  [93, 'Np', 'Neptuni', 'Neptunium', 237.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#0080FF', 1.36],
  [94, 'Pu', 'Plutoni', 'Plutonium', 244.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#006BFF', 1.28],
  [95, 'Am', 'Americi', 'Americium', 243.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#545CF2', 1.3],
  [96, 'Cm', 'Curi', 'Curium', 247.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#785CE3', 1.3],
  [97, 'Bk', 'Beckeli', 'Berkelium', 247.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#8A4FE3', 1.3],
  [98, 'Cf', 'Californi', 'Californium', 251.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#A136D4', 1.3],
  [99, 'Es', 'Einsteini', 'Einsteinium', 252.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#B31FD4', 1.3],
  [100, 'Fm', 'Fermi', 'Fermium', 257.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#B31FBA', 1.3],
  [101, 'Md', 'Mendelevi', 'Mendelevium', 258.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#B30DA6', 1.3],
  [102, 'No', 'Nobeli', 'Nobelium', 259.0, 7, 3, 'f', 'Kim loại', 'Họ Actini (phóng xạ)', '#BD0D87', 1.3],
  [103, 'Lr', 'Lawrenci', 'Lawrencium', 266.0, 7, 3, 'd', 'Kim loại', 'Họ Actini (phóng xạ)', '#C70066', 1.3],
  [104, 'Rf', 'Rutherfordi', 'Rutherfordium', 267.0, 7, 4, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#CC0059'],
  [105, 'Db', 'Dubni', 'Dubnium', 268.0, 7, 5, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#D1004F'],
  [106, 'Sg', 'Seaborgi', 'Seaborgium', 269.0, 7, 6, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#D90045'],
  [107, 'Bh', 'Bohri', 'Bohrium', 270.0, 7, 7, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#E00038'],
  [108, 'Hs', 'Hassi', 'Hassium', 277.0, 7, 8, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#E6002E'],
  [109, 'Mt', 'Meitneri', 'Meitnerium', 278.0, 7, 9, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#EB0026'],
  [110, 'Ds', 'Darmstadti', 'Darmstadtium', 281.0, 7, 10, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#EF4444'],
  [111, 'Rg', 'Roentgeni', 'Roentgenium', 282.0, 7, 11, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#F97316'],
  [112, 'Cn', 'Copernixi', 'Copernicium', 285.0, 7, 12, 'd', 'Kim loại', 'Kim loại chuyển tiếp (nhân tạo)', '#F59E0B'],
  [113, 'Nh', 'Nihoni', 'Nihonium', 286.0, 7, 13, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp (nhân tạo)', '#A855F7'],
  [114, 'Fl', 'Flerovi', 'Flerovium', 289.0, 7, 14, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp (nhân tạo)', '#8B5CF6'],
  [115, 'Mc', 'Moscovi', 'Moscovium', 290.0, 7, 15, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp (nhân tạo)', '#6366F1'],
  [116, 'Lv', 'Livermori', 'Livermorium', 293.0, 7, 16, 'p', 'Kim loại', 'Kim loại hậu chuyển tiếp (nhân tạo)', '#3B82F6'],
  [117, 'Ts', 'Tennessin', 'Tennessine', 294.0, 7, 17, 'p', 'Á kim', 'Á kim / Siêu nặng (nhân tạo)', '#06B6D4'],
  [118, 'Og', 'Oganesson', 'Oganesson', 294.0, 7, 18, 'p', 'Khí hiếm', 'Khí hiếm siêu nặng (nhân tạo)', '#14B8A6'],
];

type CuratedIsotopeSpec = [
  number, // A
  string, // nameVi
  boolean, // stable
  string, // abundanceOrHalfLife
  NuclearRadiationKind,
  string, // radiationLabel
  string, // decayNote
];

const CURATED_ISOTOPES: Record<number, CuratedIsotopeSpec[]> = {
  1: [
    [1, 'Proti (¹H)', true, '99,985% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Hạt nhân chỉ gồm 1 proton, bền vững tuyệt đối.'],
    [2, 'Đơteri (²H / D)', true, '0,015% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Dùng trong nước nặng D₂O và phản ứng nhiệt hạch.'],
    [3, 'Triti (³H / T)', false, 'T₁/₂ = 12,32 năm', 'beta_minus', 'Phát tia β⁻', '³H → ³He + e⁻ + ν̄ₑ'],
  ],
  2: [
    [4, 'Heli-4 (⁴He)', true, '99,99986% tự nhiên', 'none', 'Bền (Hạt α)', 'Hạt nhân ⁴He cực bền, chính là hạt alpha (α) trong phân rã hạt nhân.'],
    [3, 'Heli-3 (³He)', true, '0,00014% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Đồng vị nhẹ bền của Heli.'],
  ],
  3: [
    [7, 'Liti-7 (⁷Li)', true, '92,41% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Đồng vị phổ biến nhất của Liti.'],
    [6, 'Liti-6 (⁶Li)', true, '7,59% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Dùng sản xuất Triti khi hấp thụ neutron.'],
  ],
  6: [
    [12, 'Cacbon-12 (¹²C)', true, '98,93% tự nhiên', 'none', 'Bền (chuẩn 12 u)', 'Chuẩn đơn vị khối lượng nguyên tử (1 u = 1/12 khối lượng ¹²C).'],
    [13, 'Cacbon-13 (¹³C)', true, '1,07% tự nhiên', 'none', 'Bền (Cộng hưởng từ NMR)', 'Có spin hạt nhân I = 1/2, dùng trong phổ ¹³C-NMR.'],
    [14, 'Cacbon-14 (¹⁴C)', false, 'T₁/₂ = 5.730 năm', 'beta_minus', 'Phát tia β⁻', '¹⁴C → ¹⁴N + e⁻ + ν̄ₑ (dùng định tuổi khảo cổ học).'],
  ],
  7: [
    [14, 'Nitơ-14 (¹⁴N)', true, '99,636% tự nhiên', 'none', 'Bền (không phóng xạ)', 'Chiếm gần như toàn bộ khí Nitơ trong khí quyển.'],
    [15, 'Nitơ-15 (¹⁵N)', true, '0,364% tự nhiên', 'none', 'Bền (đánh dấu đồng vị)', 'Dùng làm chất đánh dấu sinh hoá và phổ NMR.'],
    [13, 'Nitơ-13 (¹³N)', false, 'T₁/₂ = 9,97 phút', 'beta_plus', 'Phát tia β⁺ (Positron)', '¹³N → ¹³C + e⁺ + νₑ (chụp PET y khoa).'],
  ],
  8: [
    [16, 'Oxi-16 (¹⁶O)', true, '99,757% tự nhiên', 'none', 'Bền (hạt nhân kép kỳ diệu)', 'Có Z=8, N=8 đều là số kỳ diệu nên rất bền.'],
    [17, 'Oxi-17 (¹⁷O)', true, '0,038% tự nhiên', 'none', 'Bền', 'Đồng vị bền hiếm của Oxi.'],
    [18, 'Oxi-18 (¹⁸O)', true, '0,205% tự nhiên', 'none', 'Bền (cổ khí hậu học)', 'Tỷ lệ ¹⁸O/¹⁶O dùng nghiên cứu biến đổi khí hậu cổ đại.'],
  ],
  11: [
    [23, 'Natri-23 (²³Na)', true, '100% tự nhiên', 'none', 'Bền', 'Đồng vị bền duy nhất của Natri.'],
    [24, 'Natri-24 (²⁴Na)', false, 'T₁/₂ = 14,96 giờ', 'beta_minus', 'Phát tia β⁻ + γ', '²⁴Na → ²⁴Mg + e⁻ + ν̄ₑ + γ'],
  ],
  15: [
    [31, 'Photpho-31 (³¹P)', true, '100% tự nhiên', 'none', 'Bền', 'Đồng vị bền duy nhất trong tự nhiên.'],
    [32, 'Photpho-32 (³²P)', false, 'T₁/₂ = 14,26 ngày', 'beta_minus', 'Phát tia β⁻', '³²P → ³²S + e⁻ + ν̄ₑ (đánh dấu sinh học phân tử).'],
  ],
  17: [
    [35, 'Clo-35 (³⁵Cl)', true, '75,76% tự nhiên', 'none', 'Bền', 'Đồng vị phổ biến tạo nên nguyên tử khối trung bình 35,45.'],
    [37, 'Clo-37 (³⁷Cl)', true, '24,24% tự nhiên', 'none', 'Bền', 'Đồng vị bền nặng hơn của Clo.'],
    [36, 'Clo-36 (³⁶Cl)', false, 'T₁/₂ = 301.000 năm', 'beta_minus', 'Phát tia β⁻ / β⁺', '³⁶Cl → ³⁶Ar + e⁻ + ν̄ₑ'],
  ],
  19: [
    [39, 'Kali-39 (³⁹K)', true, '93,26% tự nhiên', 'none', 'Bền', 'Đồng vị chính của Kali.'],
    [40, 'Kali-40 (⁴⁰K)', false, 'T₁/₂ = 1,25 tỷ năm (0,012%)', 'beta_minus', 'Phát tia β⁻ / Bắt e + γ', '⁴⁰K → ⁴⁰Ca + e⁻ (hoặc ⁴⁰Ar; nguồn phóng xạ tự nhiên trong cơ thể & chuối).'],
  ],
  26: [
    [56, 'Sắt-56 (⁵⁶Fe)', true, '91,75% tự nhiên', 'none', 'Bền (năng lượng liên kết/nuclon cao)', 'Một trong những hạt nhân bền vững nhất vũ trụ.'],
    [54, 'Sắt-54 (⁵⁴Fe)', true, '5,85% tự nhiên', 'none', 'Bền', 'Đồng vị bền nhẹ của Sắt.'],
    [59, 'Sắt-59 (⁵⁹Fe)', false, 'T₁/₂ = 44,5 ngày', 'beta_minus', 'Phát tia β⁻ + γ', '⁵⁹Fe → ⁵⁹Co + e⁻ + γ (y học hạt nhân).'],
  ],
  27: [
    [59, 'Coban-59 (⁵⁹Co)', true, '100% tự nhiên', 'none', 'Bền', 'Đồng vị bền duy nhất của Coban.'],
    [60, 'Coban-60 (⁶⁰Co)', false, 'T₁/₂ = 5,27 năm', 'gamma', 'Phát tia β⁻ + γ năng lượng cao', '⁶⁰Co → ⁶⁰Ni + e⁻ + 2γ (1,17 & 1,33 MeV — xạ trị & chiếu xạ công nghiệp).'],
  ],
  43: [
    [98, 'Tecneti-98 (⁹⁸Tc)', false, 'T₁/₂ = 4,2 triệu năm', 'beta_minus', 'Phát tia β⁻ + γ', '⁹⁸Tc → ⁹⁸Ru + e⁻ + γ (nguyên tố nhẹ nhất không có đồng vị bền).'],
    [99, 'Tecneti-99m / 99 (⁹⁹Tc)', false, 'T₁/₂ = 6 giờ (⁹⁹ᵐTc) / 211.000 năm', 'gamma', 'Phát tia γ (140 keV)', '⁹⁹ᵐTc → ⁹⁹Tc + γ (chụp xạ hình SPECT phổ biến nhất y khoa).'],
  ],
  53: [
    [127, 'Iot-127 (¹²⁷I)', true, '100% tự nhiên', 'none', 'Bền', 'Đồng vị bền cần thiết cho tuyến giáp.'],
    [131, 'Iot-131 (¹³¹I)', false, 'T₁/₂ = 8,02 ngày', 'beta_minus', 'Phát tia β⁻ + γ', '¹³¹I → ¹³¹Xe + e⁻ + γ (điều trị ung thư tuyến giáp).'],
  ],
  55: [
    [133, 'Xesi-133 (¹³³Cs)', true, '100% tự nhiên', 'none', 'Bền (chuẩn đồng hồ nguyên tử)', 'Tần số chuyển mức siêu tinh tế định nghĩa đơn vị giây (SI).'],
    [137, 'Xesi-137 (¹³⁷Cs)', false, 'T₁/₂ = 30,17 năm', 'beta_minus', 'Phát tia β⁻ + γ (662 keV)', '¹³⁷Cs → ¹³⁷ᵐBa + e⁻ → ¹³⁷Ba + γ'],
  ],
  61: [
    [145, 'Prometi-145 (¹⁴⁵Pm)', false, 'T₁/₂ = 17,7 năm', 'beta_plus', 'Bắt e / Phát tia γ yếu', '¹⁴⁵Pm + e⁻ → ¹⁴⁵Nd + νₑ (họ Lantan phóng xạ).'],
    [147, 'Prometi-147 (¹⁴⁷Pm)', false, 'T₁/₂ = 2,62 năm', 'beta_minus', 'Phát tia β⁻', '¹⁴⁷Pm → ¹⁴⁷Sm + e⁻ (dùng trong pin hạt nhân mini).'],
  ],
  79: [
    [197, 'Vàng-197 (¹⁹⁷Au)', true, '100% tự nhiên', 'none', 'Bền', 'Đồng vị bền duy nhất trong tự nhiên của Vàng.'],
    [198, 'Vàng-198 (¹⁹⁸Au)', false, 'T₁/₂ = 2,69 ngày', 'beta_minus', 'Phát tia β⁻ + γ', '¹⁹⁸Au → ¹⁹⁸Hg + e⁻ + γ'],
  ],
  82: [
    [208, 'Chì-208 (²⁰⁸Pb)', true, '52,4% tự nhiên', 'none', 'Bền (hạt nhân kép kỳ diệu Z=82, N=126)', 'Đồng vị bền nặng nhất trong nhóm hạt nhân kép kỳ diệu.'],
    [206, 'Chì-206 (²⁰⁶Pb)', true, '24,1% tự nhiên', 'none', 'Bền', 'Sản phẩm cuối cùng của chuỗi phân rã Urani-238.'],
  ],
  83: [
    [209, 'Bitmut-209 (²⁰⁹Bi)', true, '100% tự nhiên (T₁/₂ > 10¹⁹ năm)', 'none', 'Thực tế bền (α cực chậm)', 'Chu kỳ bán rã dài hơn tuổi vũ trụ gấp hàng tỷ lần, coi như bền trong hoá học.'],
  ],
  86: [
    [222, 'Radon-222 (²²²Rn)', false, 'T₁/₂ = 3,82 ngày', 'alpha', 'Phát tia α', '²²²Rn → ²¹⁸Po + ⁴He (khí hiếm phóng xạ tự nhiên).'],
  ],
  88: [
    [226, 'Radi-226 (²²⁶Ra)', false, 'T₁/₂ = 1.600 năm', 'alpha', 'Phát tia α + γ', '²²⁶Ra → ²²²Rn + ⁴He (Marie & Pierre Curie phân lập năm 1898).'],
  ],
  90: [
    [232, 'Thori-232 (²³²Th)', false, 'T₁/₂ = 14,05 tỷ năm (99,98%)', 'alpha', 'Phát tia α', '²³²Th → ²²⁸Ra + ⁴He'],
  ],
  92: [
    [238, 'Urani-238 (²³⁸U)', false, 'T₁/₂ = 4,47 tỷ năm (99,27%)', 'alpha', 'Phát tia α', '²³⁸U → ²³⁴Th + ⁴He (chuỗi Urani).'],
    [235, 'Urani-235 (²³⁵U)', false, 'T₁/₂ = 704 triệu năm (0,72%)', 'alpha', 'Phát tia α + Phân hạch', '²³⁵U → ²³¹Th + ⁴He (nhiên liệu phân hạch hạt nhân).'],
  ],
  94: [
    [239, 'Plutoni-239 (²³⁹Pu)', false, 'T₁/₂ = 24.110 năm', 'alpha', 'Phát tia α + Phân hạch', '²³⁹Pu → ²³⁵U + ⁴He'],
    [244, 'Plutoni-244 (²⁴⁴Pu)', false, 'T₁/₂ = 80,8 triệu năm', 'alpha', 'Phát tia α / Tự phân hạch SF', '²⁴⁴Pu → ²⁴⁰U + ⁴He'],
  ],
  118: [
    [294, 'Oganesson-294 (²⁹⁴Og)', false, 'T₁/₂ ≈ 0,7 mili-giây', 'alpha', 'Phát tia α (siêu nặng)', '²⁹⁴Og → ²⁹⁰Lv + ⁴He'],
  ],
};

const GROUP_LABEL_MAP: Record<number, string> = {
  1: '1 (IA)',
  2: '2 (IIA)',
  3: '3 (IIIB)',
  4: '4 (IVB)',
  5: '5 (VB)',
  6: '6 (VIB)',
  7: '7 (VIIB)',
  8: '8 (VIIIB)',
  9: '9 (VIIIB)',
  10: '10 (VIIIB)',
  11: '11 (IB)',
  12: '12 (IIB)',
  13: '13 (IIIA)',
  14: '14 (IVA)',
  15: '15 (VA)',
  16: '16 (VIA)',
  17: '17 (VIIA)',
  18: '18 (VIIIA)',
};

function formatIonSup(sym: string, charge: number): string {
  const abs = Math.abs(charge);
  const mag = abs === 1 ? '' : toSup(abs);
  const sign = charge > 0 ? '⁺' : '⁻';
  return `${sym}${mag}${sign}`;
}

const CURATED_IONS: Record<number, Array<[number, string]>> = {
  1: [
    [1, 'Cation proton tự do (trong axit, H₃O⁺)'],
    [-1, 'Anion hidrua (trong hidrua kim loại như NaH)'],
  ],
  5: [[3, 'Thường cộng hoá trị; ít tạo B³⁺ tự do']],
  6: [
    [4, 'Số oxi hoá tối đa +4 (CO₂, CCl₄)'],
    [-4, 'Anion cacbua C⁴⁻ / C₂²⁻ (Al₄C₃, CaC₂)'],
  ],
  7: [[-3, 'Anion nitrua N³⁻ (trong Li₃N, Mg₃N₂)']],
  8: [[-2, 'Anion oxit O²⁻ rất phổ biến trong oxit & bazơ']],
  9: [[-1, 'Anion florua F⁻ (Flo chỉ có số oxi hoá −1)']],
  13: [[3, 'Cation Al³⁺ bền (đạt cấu hình Ne)']],
  14: [[4, 'Chủ yếu tạo liên kết cộng hoá trị (+4)']],
  15: [[-3, 'Anion photphua P³⁻ (trong Ca₃P₂)']],
  16: [[-2, 'Anion sunfua S²⁻ (trong H₂S, FeS, CuS)']],
  17: [[-1, 'Anion clorua Cl⁻ rất bền (đạt cấu hình Ar)']],
  22: [[4, 'Cation / trạng thái Ti⁴⁺ bền (TiO₂)'], [3, 'Cation Ti³⁺ màu tím trong dung dịch']],
  23: [[5, 'Trạng thái V⁵⁺ (VO₂⁺)'], [3, 'Cation V³⁺']],
  24: [[3, 'Cation Cr³⁺ bền nhất trong dung dịch'], [2, 'Cation Cr²⁺ (tính khử mạnh)']],
  25: [[2, 'Cation Mn²⁺ bền nhất (cấu hình 3d⁵ bán bão hoà)'], [4, 'Trạng thái Mn⁴⁺ (MnO₂)']],
  26: [[2, 'Cation sắt(II) Fe²⁺'], [3, 'Cation sắt(III) Fe³⁺ (3d⁵ bền)']],
  27: [[2, 'Cation Co²⁺ bền trong nước'], [3, 'Cation Co³⁺ (bền trong phức chất)']],
  28: [[2, 'Cation Ni²⁺ đặc trưng (xanh lục)']],
  29: [[2, 'Cation đồng(II) Cu²⁺ (xanh lam)'], [1, 'Cation đồng(I) Cu⁺ (3d¹⁰)']],
  30: [[2, 'Cation Zn²⁺ duy nhất bền (3d¹⁰)']],
  34: [[-2, 'Anion selenua Se²⁻']],
  35: [[-1, 'Anion bromua Br⁻ (đạt cấu hình Kr)']],
  42: [[6, 'Trạng thái Mo⁶⁺ (MoO₄²⁻)'], [4, 'Mo⁴⁺']],
  46: [[2, 'Cation Pd²⁺']],
  47: [[1, 'Cation bạc Ag⁺ (4d¹⁰)']],
  48: [[2, 'Cation Cd²⁺ (4d¹⁰)']],
  50: [[2, 'Cation thiếc(II) Sn²⁺'], [4, 'Trạng thái thiếc(IV) Sn⁴⁺']],
  53: [[-1, 'Anion iotua I⁻ (đạt cấu hình Xe)']],
  58: [[3, 'Cation Ce³⁺'], [4, 'Cation Ce⁴⁺ (chất oxi hoá mạnh)']],
  74: [[6, 'Trạng thái W⁶⁺ (WO₃, WO₄²⁻)']],
  78: [[2, 'Cation Pt²⁺'], [4, 'Cation Pt⁴⁺']],
  79: [[1, 'Cation vàng(I) Au⁺'], [3, 'Cation vàng(III) Au³⁺']],
  80: [[2, 'Cation thuỷ ngân(II) Hg²⁺'], [1, 'Tồn tại dạng đime Hg₂²⁺']],
  82: [[2, 'Cation chì(II) Pb²⁺ bền nhất'], [4, 'Trạng thái Pb⁴⁺ (PbO₂)']],
  83: [[3, 'Cation bitmut(III) Bi³⁺']],
  92: [[4, 'Cation U⁴⁺'], [6, 'Tạo ion uranyl UO₂²⁺']],
};

function buildCommonIonsForElement(raw: RawAtomTuple): AtomIonSpec[] {
  const [z, sym, , , , , group, block, broadClass] = raw;
  const curated = CURATED_IONS[z];
  if (curated) {
    return curated.map(([charge, noteVi]) => ({
      formula: formatIonSup(sym, charge),
      charge,
      kind: charge > 0 ? 'Cation' : 'Anion',
      noteVi,
    }));
  }

  if (broadClass === 'Khí hiếm' || group === 18) {
    return [];
  }
  if (group === 1) {
    return [{ formula: formatIonSup(sym, 1), charge: 1, kind: 'Cation', noteVi: 'Kim loại kiềm dễ nhường 1e⁻ ngoài cùng tạo cation +1.' }];
  }
  if (group === 2) {
    return [{ formula: formatIonSup(sym, 2), charge: 2, kind: 'Cation', noteVi: 'Kim loại kiềm thổ nhường 2e⁻ lớp ngoài cùng tạo cation +2.' }];
  }
  if (group === 13 && broadClass === 'Kim loại') {
    return [{ formula: formatIonSup(sym, 3), charge: 3, kind: 'Cation', noteVi: 'Nhường 3e⁻ tạo cation +3 (một số nguyên tố nặng có thêm +1).' }];
  }
  if (group === 16 && (broadClass === 'Phi kim' || broadClass === 'Á kim')) {
    return [{ formula: formatIonSup(sym, -2), charge: -2, kind: 'Anion', noteVi: 'Nhận 2e⁻ đạt cấu hình khí hiếm tạo anion 2−.' }];
  }
  if (group === 17 && (broadClass === 'Phi kim' || broadClass === 'Á kim')) {
    return [{ formula: formatIonSup(sym, -1), charge: -1, kind: 'Anion', noteVi: 'Halogen nhận 1e⁻ tạo anion −1.' }];
  }
  if (block === 'f') {
    return [{ formula: formatIonSup(sym, 3), charge: 3, kind: 'Cation', noteVi: 'Trạng thái oxi hoá đặc trưng +3 của họ Lantan / Actini.' }];
  }
  if (block === 'd') {
    return [
      { formula: formatIonSup(sym, 2), charge: 2, kind: 'Cation', noteVi: 'Nhường 2e⁻ phân lớp ns ngoài cùng tạo cation +2.' },
      { formula: formatIonSup(sym, 3), charge: 3, kind: 'Cation', noteVi: 'Có thể nhường thêm electron (n−1)d tạo cation +3.' },
    ];
  }
  if (broadClass === 'Kim loại') {
    return [{ formula: formatIonSup(sym, 2), charge: 2, kind: 'Cation', noteVi: 'Tạo cation kim loại phổ biến.' }];
  }
  return [{ formula: formatIonSup(sym, -3), charge: -3, kind: 'Anion', noteVi: 'Có xu hướng nhận e⁻ hoặc góp chung e⁻.' }];
}

const RAW_BY_Z: Record<number, RawAtomTuple> = Object.fromEntries(ALL_118_RAW.map((r) => [r[0], r]));

function resolveDecayDaughter(
  z: number,
  sym: string,
  massNumber: number,
  radKind: NuclearRadiationKind
): DecayDaughterProduct | undefined {
  if (radKind === 'none') return undefined;

  if (radKind === 'alpha') {
    const dz = z - 2;
    const da = massNumber - 4;
    const dRaw = RAW_BY_Z[dz];
    if (!dRaw) return undefined;
    const dSym = `${toSup(da)}${dRaw[1]}`;
    return {
      z: dz,
      symbol: dSym,
      nameVi: `${dRaw[2]}-${da}`,
      massNumber: da,
      emittedParticle: '⁴₂He (Hạt α)',
      equation: `${toSup(massNumber)}${sym} → ${dSym} + ⁴He`,
    };
  }

  if (radKind === 'beta_minus') {
    const dz = z + 1;
    const da = massNumber;
    const dRaw = RAW_BY_Z[dz];
    if (!dRaw) return undefined;
    const dSym = `${toSup(da)}${dRaw[1]}`;
    return {
      z: dz,
      symbol: dSym,
      nameVi: `${dRaw[2]}-${da}`,
      massNumber: da,
      emittedParticle: 'e⁻ (Tia β⁻) + ν̄ₑ',
      equation: `${toSup(massNumber)}${sym} → ${dSym} + e⁻ + ν̄ₑ`,
    };
  }

  if (radKind === 'beta_plus') {
    const dz = z - 1;
    const da = massNumber;
    const dRaw = RAW_BY_Z[dz];
    if (!dRaw) return undefined;
    const dSym = `${toSup(da)}${dRaw[1]}`;
    return {
      z: dz,
      symbol: dSym,
      nameVi: `${dRaw[2]}-${da}`,
      massNumber: da,
      emittedParticle: 'e⁺ (Positron β⁺) + νₑ',
      equation: `${toSup(massNumber)}${sym} → ${dSym} + e⁺ + νₑ`,
    };
  }

  if (radKind === 'gamma') {
    // Handle beta-induced excited daughters like 60Co -> 60Ni* + e- -> 60Ni + 2γ vs isomeric transition 99mTc -> 99Tc + γ
    if (z === 27 && massNumber === 60) {
      const dRaw = RAW_BY_Z[28];
      const dSym = `${toSup(60)}${dRaw[1]}`;
      return {
        z: 28,
        symbol: dSym,
        nameVi: `${dRaw[2]}-60`,
        massNumber: 60,
        emittedParticle: 'e⁻ (β⁻) + 2 tia γ',
        equation: '⁶⁰Co → ⁶⁰Ni* + e⁻ → ⁶⁰Ni + 2γ',
      };
    }
    const selfRaw = RAW_BY_Z[z];
    const dSym = `${toSup(massNumber)}${selfRaw[1]}`;
    return {
      z,
      symbol: dSym,
      nameVi: `${selfRaw[2]}-${massNumber} (cơ bản)`,
      massNumber,
      emittedParticle: 'Tia γ (Photon năng lượng cao)',
      equation: `${toSup(massNumber)}ᵐ${sym} → ${dSym} + γ`,
      secondaryNote: 'Đồng phân hạt nhân giải phóng photon γ để về trạng thái năng lượng thấp hơn (không đổi Z, A).',
    };
  }

  // Spontaneous fission (sf): splits into two lighter daughter nuclei + prompt neutrons
  const z1 = Math.max(30, Math.round(z * 0.42));
  const z2 = z - z1;
  const a1 = Math.round(massNumber * 0.41);
  const a2 = massNumber - a1 - 3;
  const r1 = RAW_BY_Z[z1];
  const r2 = RAW_BY_Z[z2];
  if (!r1 || !r2) return undefined;
  return {
    z: z2,
    symbol: `${toSup(a2)}${r2[1]}`,
    nameVi: `${r2[2]}-${a2} (+ ${r1[2]}-${a1})`,
    massNumber: a2,
    emittedParticle: '2 mảnh phân hạch + ~3 neutron (n⁰)',
    equation: `${toSup(massNumber)}${sym} → ${toSup(a1)}${r1[1]} + ${toSup(a2)}${r2[1]} + 3 n⁰`,
    secondaryNote: `Phân hạch tự phát tách hạt nhân nặng thành ${r1[2]} (Z=${z1}) và ${r2[2]} (Z=${z2}).`,
  };
}

function buildIsotopesForElement(raw: RawAtomTuple): AtomIsotope[] {
  const [z, sym, nameVi, , atomicMass] = raw;
  const curated = CURATED_ISOTOPES[z];
  if (curated) {
    return curated.map(([massNumber, isoName, stable, abund, radKind, radLabel, decayNote]) => ({
      massNumber,
      symbol: `${toSup(massNumber)}${sym}`,
      nameVi: isoName,
      protons: z,
      neutrons: Math.max(0, massNumber - z),
      electrons: z,
      stable,
      abundanceOrHalfLife: abund,
      radiationKind: radKind,
      radiationLabel: radLabel,
      decayNote,
      decayDaughter: resolveDecayDaughter(z, sym, massNumber, radKind),
    }));
  }

  const mainA = Math.max(z, Math.round(atomicMass));
  const isAlwaysRadioactive = z === 43 || z === 61 || z >= 84;
  if (isAlwaysRadioactive) {
    const radKind: NuclearRadiationKind = z >= 104 ? 'sf' : z >= 84 ? 'alpha' : 'beta_minus';
    const radLabel =
      radKind === 'sf'
        ? 'Phát tia α / Tự phân hạch (SF)'
        : radKind === 'alpha'
          ? 'Phát tia α (hạt ⁴He)'
          : 'Phát tia β⁻';
    const daughter = resolveDecayDaughter(z, sym, mainA, radKind);
    return [
      {
        massNumber: mainA,
        symbol: `${toSup(mainA)}${sym}`,
        nameVi: `${nameVi}-${mainA} (${toSup(mainA)}${sym})`,
        protons: z,
        neutrons: Math.max(0, mainA - z),
        electrons: z,
        stable: false,
        abundanceOrHalfLife: 'Đồng vị phóng xạ tiêu biểu',
        radiationKind: radKind,
        radiationLabel: radLabel,
        decayNote: daughter ? daughter.equation : `${toSup(mainA)}${sym} phân rã hạt nhân.`,
        decayDaughter: daughter,
      },
    ];
  }

  const list: AtomIsotope[] = [
    {
      massNumber: mainA,
      symbol: `${toSup(mainA)}${sym}`,
      nameVi: `${nameVi}-${mainA} (${toSup(mainA)}${sym})`,
      protons: z,
      neutrons: Math.max(0, mainA - z),
      electrons: z,
      stable: true,
      abundanceOrHalfLife: 'Đồng vị bền chính trong tự nhiên',
      radiationKind: 'none',
      radiationLabel: 'Bền (không phóng xạ)',
      decayNote: `Hạt nhân cân bằng với ${z} proton và ${Math.max(0, mainA - z)} neutron.`,
    },
  ];

  // Add neutron-poor radioactive isotope (β⁺ / EC) & neutron-rich isotope (β⁻)
  if (mainA - 2 >= z && RAW_BY_Z[z - 1]) {
    const lightA = mainA - 2;
    const daughter = resolveDecayDaughter(z, sym, lightA, 'beta_plus');
    list.push({
      massNumber: lightA,
      symbol: `${toSup(lightA)}${sym}`,
      nameVi: `${nameVi}-${lightA} (${toSup(lightA)}${sym})`,
      protons: z,
      neutrons: Math.max(0, lightA - z),
      electrons: z,
      stable: false,
      abundanceOrHalfLife: 'Đồng vị nhân tạo nghèo neutron',
      radiationKind: 'beta_plus',
      radiationLabel: 'Phát tia β⁺ / Bắt electron',
      decayNote: daughter ? daughter.equation : `${toSup(lightA)}${sym} → hạt nhân (Z−1) + e⁺ + νₑ`,
      decayDaughter: daughter,
    });
  }

  if (RAW_BY_Z[z + 1]) {
    const heavyA = mainA + 2;
    const daughter = resolveDecayDaughter(z, sym, heavyA, 'beta_minus');
    list.push({
      massNumber: heavyA,
      symbol: `${toSup(heavyA)}${sym}`,
      nameVi: `${nameVi}-${heavyA} (${toSup(heavyA)}${sym})`,
      protons: z,
      neutrons: Math.max(0, heavyA - z),
      electrons: z,
      stable: false,
      abundanceOrHalfLife: 'Đồng vị nhân tạo giàu neutron',
      radiationKind: 'beta_minus',
      radiationLabel: 'Phát tia β⁻',
      decayNote: daughter ? daughter.equation : `${toSup(heavyA)}${sym} → hạt nhân (Z+1) + e⁻ + ν̄ₑ`,
      decayDaughter: daughter,
    });
  }

  return list;
}

export const ALL_118_ELEMENTS: AtomicElementFull[] = ALL_118_RAW.map((raw) => {
  const [z, symbol, nameVi, nameEn, atomicMass, period, group, block, broadClass, subgroupVi, cpkColor, electronegativity] =
    raw;
  const cfg = computeElectronConfiguration(z);
  const groupLabelVi =
    (z >= 57 && z <= 70) || (z >= 89 && z <= 102)
      ? `3 (IIIB · ${z <= 70 ? 'Lantan' : 'Actini'})`
      : GROUP_LABEL_MAP[group] ?? String(group);
  return {
    z,
    symbol,
    nameVi,
    nameEn,
    atomicMass,
    cpkColor,
    period,
    group,
    groupLabelVi,
    block,
    broadClass,
    subgroupVi,
    electronegativity,
    commonIons: buildCommonIonsForElement(raw),
    subshells: cfg.subshells,
    shells: cfg.shells,
    configFull: cfg.configFull,
    configShorthand: cfg.configShorthand,
    valenceElectrons: cfg.valenceElectrons,
    isotopes: buildIsotopesForElement(raw),
  };
});

export const ELEMENT_BY_Z: Record<number, AtomicElementFull> = Object.fromEntries(
  ALL_118_ELEMENTS.map((el) => [el.z, el])
);
