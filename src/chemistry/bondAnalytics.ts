import { getElementBySymbol } from './elements';
import { computeAtomLewisStats } from './formulaEngine';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export interface BondAnalysisResult {
  bondId: number;
  label: string;
  order: 1 | 2 | 3;
  aromatic: boolean;
  chemicalBondType: string;
  compoundBondRole: string;
  overlapType: string;
  hybridizationSummary: string;
  electronegativityDiff: number;
  ionicPercent: number;
  polarityLabel: string;
  energyKjMol: number;
  energyEv: number;
  energySource: 'verified_table' | 'pauling_estimate';
  actualLengthAngstrom: number;
  covalentSumAngstrom: number;
  lengthComparisonNote: string;
  rotationFreedom: string;
  orbitalSymmetry: string;
  isDativeOrCoordinate: boolean;
}

export interface OtherChemicalBondGuideItem {
  id: string;
  name: string;
  mechanism: string;
  characteristics: string;
  examples: string;
  energyRange: string;
}

export const OTHER_CHEMICAL_BOND_TYPES: OtherChemicalBondGuideItem[] = [
  {
    id: 'dative',
    name: 'Liên kết cho – nhận (Phối trí)',
    mechanism: 'Cặp electron dùng chung chỉ do MỘT nguyên tử đóng góp (chất cho có cặp e⁻ tự do → chất nhận có orbital trống).',
    characteristics: 'Sau khi hình thành, độ dài và độ bền hoàn toàn tương đương liên kết cộng hoá trị thông thường (ký hiệu mũi tên A → B).',
    examples: 'NH₄⁺ (NH₃ → H⁺), H₃O⁺, CO (C≡O), liên kết trong phức chất [Fe(CN)₆]⁴⁻, [Cu(NH₃)₄]²⁺',
    energyRange: '150 – 450 kJ/mol',
  },
  {
    id: 'ionic',
    name: 'Liên kết ion',
    mechanism: 'Chuyển hẳn electron từ kim loại (nhường e⁻ → cation⁺) sang phi kim (nhận e⁻ → anion⁻), hút nhau bằng lực tĩnh điện (Δχ ≥ 1,7).',
    characteristics: 'Không định hướng, không bão hoà; tạo mạng tinh thể ion bền vững, nhiệt độ nóng chảy cao, dẫn điện khi nóng chảy/tan.',
    examples: 'NaCl, CaO, MgCl₂, KBr, Ca(OH)₂',
    energyRange: '400 – 4000 kJ/mol (mạng lưới)',
  },
  {
    id: 'metallic',
    name: 'Liên kết kim loại',
    mechanism: 'Các ion dương kim loại nằm tại nút mạng tương tác tĩnh điện với "biển electron tự do" giải toả chung toàn tinh thể.',
    characteristics: 'Không định hướng; quyết định tính dẻo, ánh kim, dẫn điện và dẫn nhiệt đặc trưng của kim loại.',
    examples: 'Tinh thể Fe, Cu, Na, Al (có thể xem trong mục Mạng tinh thể)',
    energyRange: '70 – 850 kJ/mol',
  },
  {
    id: 'hydrogen',
    name: 'Liên kết đa phân tử (Hydrogen)',
    mechanism: 'Hút tĩnh điện định hướng giữa nguyên tử H mang điện δ⁺ (gắn vào F, O, N) với cặp electron tự do của F, O, N trên phân tử khác.',
    characteristics: 'Yếu hơn liên kết cộng hoá trị ~10–20 lần nhưng làm tăng mạnh nhiệt độ sôi, độ tan trong nước và ổn định chuỗi xoắn DNA/protein.',
    examples: 'H₂O···H–O–H, C₂H₅OH···H₂O, NH₃···H₂O, cặp bazơ A–T / G–C',
    energyRange: '10 – 40 kJ/mol',
  },
];

export interface MoleculeBondSummary {
  compoundClass: string;
  compoundBondExplanation: string;
  totalEnergyKjMol: number;
  totalEnergyEv: number;
  sigmaCount: number;
  piCount: number;
  bonds: BondAnalysisResult[];
}

// Standard average bond dissociation / bond enthalpies (kJ/mol, 298 K, IUPAC / CRC)
// Key format: sorted elements joined by ':' + '|' + order ('1' | '2' | '3' | 'ar')
const BOND_ENERGY_TABLE_KJ: Record<string, number> = {
  'H:H|1': 436,
  'C:H|1': 413,
  'H:N|1': 391,
  'H:O|1': 463,
  'F:H|1': 567,
  'Cl:H|1': 431,
  'Br:H|1': 366,
  'H:I|1': 298,
  'H:S|1': 347,
  'H:P|1': 322,
  'H:Si|1': 318,

  'C:C|1': 348,
  'C:C|2': 614,
  'C:C|3': 839,
  'C:C|ar': 518,

  'C:N|1': 305,
  'C:N|2': 615,
  'C:N|3': 891,
  'C:N|ar': 490,

  'C:O|1': 358,
  'C:O|2': 745,
  'C:O|3': 1072,
  'C:F|1': 485,
  'C:Cl|1': 339,
  'Br:C|1': 276,
  'C:I|1': 240,
  'C:S|1': 272,
  'C:S|2': 573,
  'C:Si|1': 301,

  'N:N|1': 163,
  'N:N|2': 418,
  'N:N|3': 945,
  'N:O|1': 201,
  'N:O|2': 607,
  'N:O|ar': 465,
  'Cl:N|1': 200,
  'F:N|1': 272,

  'O:O|1': 146,
  'O:O|2': 498,
  'O:S|1': 265,
  'O:S|2': 523,
  'O:P|1': 335,
  'O:P|2': 544,
  'O:Si|1': 452,
  'F:O|1': 190,
  'Cl:O|1': 203,

  'S:S|1': 266,
  'Cl:S|1': 253,
  'F:S|1': 327,
  'F:P|1': 490,
  'Cl:P|1': 326,
  'Br:P|1': 272,

  'F:F|1': 155,
  'Cl:Cl|1': 243,
  'Br:Br|1': 193,
  'I:I|1': 151,

  // Representative ionic / polar oxide & halide pair energies (diatomic / lattice normalized kJ/mol)
  'Cl:Na|1': 412,
  'Cl:K|1': 427,
  'F:Li|1': 577,
  'Mg:O|2': 394,
  'Mg:O|1': 363,
  'Ca:O|2': 464,
  'Ca:O|1': 402,
  'Al:O|1': 512,
  'Fe:O|1': 409,
};

function makePairKey(symA: string, symB: string, order: 1 | 2 | 3, aromatic?: boolean): string {
  const sorted = [symA, symB].sort((x, y) => x.localeCompare(y)).join(':');
  return `${sorted}|${aromatic ? 'ar' : order}`;
}

function isMetalCategory(cat: string): boolean {
  return (
    cat === 'Kim loại kiềm' ||
    cat === 'Kim loại kiềm thổ' ||
    cat === 'Kim loại chuyển tiếp' ||
    cat === 'Kim loại yếu' ||
    cat === 'Họ Lantan'
  );
}

function estimateHybridization(atom: AtomRecord, bonds: BondRecord[]): string {
  if (atom.element === 'H') return '1s';
  const incident = bonds.filter((b) => b.a === atom.id || b.b === atom.id);
  const sigmaPartners = incident.length;
  const hasTriple = incident.some((b) => b.order === 3);
  const doubleCount = incident.filter((b) => b.order === 2).length;
  const hasAromatic = incident.some((b) => b.aromatic);

  if (hasTriple || doubleCount >= 2 || (sigmaPartners <= 2 && doubleCount === 1 && atom.element === 'C')) {
    return 'sp';
  }
  if (hasAromatic || doubleCount === 1) {
    return 'sp²';
  }
  if (sigmaPartners >= 5) {
    return 'sp³d / sp³d²';
  }
  if (atom.element === 'C' || atom.element === 'N' || atom.element === 'O' || atom.element === 'Si' || atom.element === 'P' || atom.element === 'S') {
    return sigmaPartners >= 2 ? 'sp³' : 'p / sp³';
  }
  return 'AO hoá trị';
}

export function analyzeBond(molecule: MoleculeData, bond: BondRecord): BondAnalysisResult {
  const atomA = molecule.atoms.find((a) => a.id === bond.a);
  const atomB = molecule.atoms.find((a) => a.id === bond.b);
  const symA = atomA?.element ?? '?';
  const symB = atomB?.element ?? '?';
  const elA = getElementBySymbol(symA);
  const elB = getElementBySymbol(symB);

  const enA = elA.electronegativity ?? 2.0;
  const enB = elB.electronegativity ?? 2.0;
  const deltaEn = Math.abs(enA - enB);
  const ionicPercent = Math.round((1 - Math.exp(-0.25 * deltaEn * deltaEn)) * 100);

  const metalA = isMetalCategory(elA.categoryVi);
  const metalB = isMetalCategory(elB.categoryVi);
  const isMetalNonMetal = (metalA && !metalB) || (!metalA && metalB);
  const isMetalMetal = metalA && metalB;

  let chemicalBondType: string;
  let compoundBondRole: string;

  if (isMetalMetal) {
    chemicalBondType = 'Liên kết kim loại / Liên kim loại';
    compoundBondRole = 'Cặp nguyên tử kim loại góp electron tự do hoặc liên kết cụm kim loại.';
  } else if (isMetalNonMetal && deltaEn >= 1.7) {
    chemicalBondType = 'Liên kết ion';
    compoundBondRole = `Hút tĩnh điện giữa cation (${metalA ? symA : symB}⁺) và anion (${metalA ? symB : symA}⁻).`;
  } else if (isMetalNonMetal && deltaEn >= 1.0) {
    chemicalBondType = 'Liên kết phân cực mạnh / Phối trí';
    compoundBondRole = 'Có phần tính ion đáng kể xen lẫn đóng góp cộng hoá trị phân cực / phối trí.';
  } else if (bond.aromatic) {
    chemicalBondType = 'Liên kết cộng hoá trị thơm (liên hợp π)';
    compoundBondRole = 'Hệ electron π giải tỏa trên vòng thơm, bền hơn liên kết đôi cô lập.';
  } else if (deltaEn === 0) {
    chemicalBondType = 'Liên kết cộng hoá trị không cực';
    compoundBondRole = 'Cặp electron dùng chung phân bố đối xứng giữa hai nguyên tử cùng nguyên tố.';
  } else if (deltaEn < 0.4) {
    chemicalBondType = 'Liên kết cộng hoá trị ít phân cực';
    compoundBondRole = 'Độ âm điện chênh lệch nhỏ (Δχ < 0,4), mật độ electron gần như cân bằng.';
  } else {
    chemicalBondType = 'Liên kết cộng hoá trị có cực';
    const moreEn = enA > enB ? symA : symB;
    const lessEn = enA > enB ? symB : symA;
    compoundBondRole = `Cặp electron lệch về ${moreEn} (δ⁻) tạo lưỡng cực ${lessEn}(δ⁺) → ${moreEn}(δ⁻).`;
  }

  const hybA = atomA ? estimateHybridization(atomA, molecule.bonds) : 'AO';
  const hybB = atomB ? estimateHybridization(atomB, molecule.bonds) : 'AO';
  const hybridizationSummary = `${symA}(${hybA}) – ${symB}(${hybB})`;

  let overlapType: string;
  if (isMetalNonMetal && deltaEn >= 1.7) {
    overlapType = 'Tương tác tĩnh điện ion (không định hướng)';
  } else if (bond.aromatic) {
    overlapType = '1 σ + π liên hợp không định chỗ (bậc 1,5)';
  } else if (bond.order === 3) {
    overlapType = '1 liên kết σ + 2 liên kết π (xen phủ trục + 2 xen phủ bên)';
  } else if (bond.order === 2) {
    overlapType = '1 liên kết σ + 1 liên kết π (xen phủ trục + xen phủ bên)';
  } else {
    overlapType = '1 liên kết σ (xen phủ trục)';
  }

  let polarityLabel = 'Không phân cực (Δχ = 0)';
  if (deltaEn > 0) {
    const negSym = enA > enB ? symA : symB;
    const posSym = enA > enB ? symB : symA;
    polarityLabel = `Δχ = ${deltaEn.toFixed(2)} · ${posSym}(δ⁺) → ${negSym}(δ⁻)`;
  }

  // Look up verified bond enthalpy or apply Pauling empirical fallback
  const pairKey = makePairKey(symA, symB, bond.order, bond.aromatic);
  let tableEnergy = BOND_ENERGY_TABLE_KJ[pairKey];
  // Special case: CO2 C=O is ~799 kJ/mol
  if (
    tableEnergy &&
    pairKey === 'C:O|2' &&
    molecule.canonicalFormula === 'CO2'
  ) {
    tableEnergy = 799;
  }

  let energyKjMol: number;
  let energySource: 'verified_table' | 'pauling_estimate';
  if (tableEnergy !== undefined) {
    energyKjMol = tableEnergy;
    energySource = 'verified_table';
  } else {
    const baseSingle =
      BOND_ENERGY_TABLE_KJ[makePairKey(symA, symB, 1, false)] ??
      Math.round(185 + 96 * deltaEn * deltaEn + (bond.order === 1 ? 0 : 120));
    const orderFactor = bond.aromatic ? 1.48 : bond.order === 3 ? 2.35 : bond.order === 2 ? 1.78 : 1;
    energyKjMol = Math.round(baseSingle * orderFactor);
    energySource = 'pauling_estimate';
  }

  const actualLengthAngstrom =
    atomA && atomB
      ? Number(
          Math.hypot(atomB.x - atomA.x, atomB.y - atomA.y, atomB.z - atomA.z).toFixed(3)
        )
      : 0;
  const covalentSumAngstrom = Number((elA.covalentRadius + elB.covalentRadius).toFixed(3));
  const deltaLen = actualLengthAngstrom - covalentSumAngstrom;
  let lengthComparisonNote = 'Khớp bán kính cộng hoá trị đơn chuẩn';
  if (actualLengthAngstrom > 0) {
    if (bond.order >= 2 || bond.aromatic) {
      lengthComparisonNote = `Ngắn hơn tổng R cộng hoá trị đơn (${Math.abs(deltaLen).toFixed(2)} Å) do lực hút bội liên kết π`;
    } else if (deltaLen < -0.08) {
      lengthComparisonNote = `Ngắn hơn tổng R chuẩn ${Math.abs(deltaLen).toFixed(2)} Å (độ phân cực / cộng hưởng)`;
    } else if (deltaLen > 0.14) {
      lengthComparisonNote = `Dài hơn tổng R chuẩn +${deltaLen.toFixed(2)} Å (lực đẩy nhóm thế hoặc yếu)`;
    }
  }

  let rotationFreedom = 'Quay tương đối tự do quanh trục liên kết σ';
  let orbitalSymmetry = 'Đối xứng trụ quanh trục nối hai hạt nhân (σ)';
  if (isMetalNonMetal && deltaEn >= 1.7) {
    rotationFreedom = 'Không định hướng (mạng tĩnh điện đa hướng)';
    orbitalSymmetry = 'Cầu đối xứng tĩnh điện (không có orbital định hướng)';
  } else if (bond.aromatic) {
    rotationFreedom = 'Bị khoá đồng phẳng do vòng liên hợp π giải toả';
    orbitalSymmetry = 'Đối xứng trục (σ) + mây electron π vòng kép trên/dưới mặt phẳng';
  } else if (bond.order >= 2) {
    rotationFreedom = 'Bị khoá hoàn toàn (cần năng lượng lớn để bẻ gãy liên kết π mới quay được)';
    orbitalSymmetry =
      bond.order === 3
        ? 'Trục σ + 2 mặt phẳng nút vuông góc chứa trục liên kết (π_y, π_z)'
        : 'Trục σ + 1 mặt phẳng nút chứa trục liên kết (π)';
  }

  const lewisA = atomA ? computeAtomLewisStats(atomA, molecule.bonds) : null;
  const lewisB = atomB ? computeAtomLewisStats(atomB, molecule.bonds) : null;
  const isDativeOrCoordinate = Boolean(
    (isMetalNonMetal && ! (deltaEn >= 1.7)) ||
      (lewisA && lewisB && ((lewisA.formalCharge > 0 && lewisB.formalCharge <= 0) || (lewisB.formalCharge > 0 && lewisA.formalCharge <= 0)))
  );

  return {
    bondId: bond.id,
    label: `${symA}${(atomA?.id ?? bond.a) + 1} – ${symB}${(atomB?.id ?? bond.b) + 1}`,
    order: bond.order,
    aromatic: Boolean(bond.aromatic),
    chemicalBondType,
    compoundBondRole,
    overlapType,
    hybridizationSummary,
    electronegativityDiff: Number(deltaEn.toFixed(2)),
    ionicPercent,
    polarityLabel,
    energyKjMol,
    energyEv: Number((energyKjMol / 96.4853).toFixed(2)),
    energySource,
    actualLengthAngstrom,
    covalentSumAngstrom,
    lengthComparisonNote,
    rotationFreedom,
    orbitalSymmetry,
    isDativeOrCoordinate,
  };
}

export function analyzeMoleculeBonds(molecule: MoleculeData): MoleculeBondSummary {
  const analyses = molecule.bonds.map((bond) => analyzeBond(molecule, bond));
  const totalEnergyKjMol = analyses.reduce((sum, item) => sum + item.energyKjMol, 0);
  const totalEnergyEv = Number((totalEnergyKjMol / 96.4853).toFixed(2));

  let sigmaCount = 0;
  let piCount = 0;
  for (const b of molecule.bonds) {
    sigmaCount += 1;
    if (b.aromatic) {
      piCount += 0.5;
    } else if (b.order === 2) {
      piCount += 1;
    } else if (b.order === 3) {
      piCount += 2;
    }
  }

  const uniqueElements = new Set(molecule.atoms.map((a) => a.element));
  const hasCarbon = uniqueElements.has('C');
  const hasAromatic = molecule.bonds.some((b) => b.aromatic);
  const hasIonic = analyses.some((a) => a.chemicalBondType === 'Liên kết ion');
  const hasMetal = molecule.atoms.some((a) => isMetalCategory(getElementBySymbol(a.element).categoryVi));

  let compoundClass = 'Hợp chất cộng hoá trị phân tử';
  let compoundBondExplanation =
    'Các nguyên tử liên kết với nhau bằng cặp electron dùng chung tạo thành phân tử độc lập.';

  if (molecule.bonds.length === 0) {
    compoundClass = 'Nguyên tử / Hệ chưa tạo liên kết';
    compoundBondExplanation = 'Chưa có liên kết nào được tạo giữa các nguyên tử hiện có.';
  } else if (uniqueElements.size === 1) {
    compoundClass = 'Đơn chất cộng hoá trị';
    compoundBondExplanation = 'Liên kết đồng nhân giữa các nguyên tử cùng một nguyên tố (Δχ = 0).';
  } else if (hasIonic) {
    compoundClass = 'Hợp chất ion / Muối – Oxit ion';
    compoundBondExplanation =
      'Hình thành do sự chuyển electron giữa kim loại và phi kim (Δχ ≥ 1,7), liên kết bằng lực hút tĩnh điện.';
  } else if (hasMetal) {
    compoundClass = 'Hợp chất cơ kim / Phức chất phối trí';
    compoundBondExplanation = 'Nguyên tử kim loại tạo liên kết phân cực mạnh hoặc phối trí với phối tử.';
  } else if (hasAromatic) {
    compoundClass = 'Hợp chất hữu cơ vòng thơm';
    compoundBondExplanation = 'Chứa hệ vòng liên hợp π giải tỏa giúp phân tử có độ bền cộng hưởng cao.';
  } else if (hasCarbon) {
    compoundClass = 'Hợp chất hữu cơ cộng hoá trị';
    compoundBondExplanation =
      'Bộ khung nguyên tử Cacbon lai hoá sp/sp²/sp³ tạo mạch cộng hoá trị bền vững.';
  } else {
    compoundClass = 'Hợp chất vô cơ cộng hoá trị có cực';
    compoundBondExplanation = 'Các phi kim liên kết cộng hoá trị có cực với hiệu độ âm điện rõ rệt.';
  }

  return {
    compoundClass,
    compoundBondExplanation,
    totalEnergyKjMol,
    totalEnergyEv,
    sigmaCount,
    piCount,
    bonds: analyses,
  };
}
