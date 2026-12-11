import type { ResidueChemicalClass, SecondaryStructureKind } from './proteinTypes';

export interface AminoAcidSpec {
  code3: string;
  code1: string;
  nameVi: string;
  nameEn: string;
  chemicalClass: ResidueChemicalClass;
  hydrophobicity: number; // Kyte-Doolittle
}

export const AMINO_ACID_MAP: Record<string, AminoAcidSpec> = {
  ALA: { code3: 'ALA', code1: 'A', nameVi: 'Alanine', nameEn: 'Alanine', chemicalClass: 'hydrophobic', hydrophobicity: 1.8 },
  ARG: { code3: 'ARG', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive', hydrophobicity: -4.5 },
  ASN: { code3: 'ASN', code1: 'N', nameVi: 'Asparagine', nameEn: 'Asparagine', chemicalClass: 'polar', hydrophobicity: -3.5 },
  ASP: { code3: 'ASP', code1: 'D', nameVi: 'Aspartate', nameEn: 'Aspartate', chemicalClass: 'negative', hydrophobicity: -3.5 },
  CYS: { code3: 'CYS', code1: 'C', nameVi: 'Cysteine', nameEn: 'Cysteine', chemicalClass: 'special', hydrophobicity: 2.5 },
  GLN: { code3: 'GLN', code1: 'Q', nameVi: 'Glutamine', nameEn: 'Glutamine', chemicalClass: 'polar', hydrophobicity: -3.5 },
  GLU: { code3: 'GLU', code1: 'E', nameVi: 'Glutamate', nameEn: 'Glutamate', chemicalClass: 'negative', hydrophobicity: -3.5 },
  GLY: { code3: 'GLY', code1: 'G', nameVi: 'Glycine', nameEn: 'Glycine', chemicalClass: 'special', hydrophobicity: -0.4 },
  HIS: { code3: 'HIS', code1: 'H', nameVi: 'Histidine', nameEn: 'Histidine', chemicalClass: 'positive', hydrophobicity: -3.2 },
  ILE: { code3: 'ILE', code1: 'I', nameVi: 'Isoleucine', nameEn: 'Isoleucine', chemicalClass: 'hydrophobic', hydrophobicity: 4.5 },
  LEU: { code3: 'LEU', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic', hydrophobicity: 3.8 },
  LYS: { code3: 'LYS', code1: 'K', nameVi: 'Lysine', nameEn: 'Lysine', chemicalClass: 'positive', hydrophobicity: -3.9 },
  MET: { code3: 'MET', code1: 'M', nameVi: 'Methionine', nameEn: 'Methionine', chemicalClass: 'hydrophobic', hydrophobicity: 1.9 },
  PHE: { code3: 'PHE', code1: 'F', nameVi: 'Phenylalanine', nameEn: 'Phenylalanine', chemicalClass: 'hydrophobic', hydrophobicity: 2.8 },
  PRO: { code3: 'PRO', code1: 'P', nameVi: 'Proline', nameEn: 'Proline', chemicalClass: 'special', hydrophobicity: -1.6 },
  SER: { code3: 'SER', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar', hydrophobicity: -0.8 },
  THR: { code3: 'THR', code1: 'T', nameVi: 'Threonine', nameEn: 'Threonine', chemicalClass: 'polar', hydrophobicity: -0.7 },
  TRP: { code3: 'TRP', code1: 'W', nameVi: 'Tryptophan', nameEn: 'Tryptophan', chemicalClass: 'hydrophobic', hydrophobicity: -0.9 },
  TYR: { code3: 'TYR', code1: 'Y', nameVi: 'Tyrosine', nameEn: 'Tyrosine', chemicalClass: 'polar', hydrophobicity: -1.3 },
  VAL: { code3: 'VAL', code1: 'V', nameVi: 'Valine', nameEn: 'Valine', chemicalClass: 'hydrophobic', hydrophobicity: 4.2 },
  // Common modified residues in PDB structures (e.g. Collagen 4-hydroxyproline HYP, Selenomethionine MSE)
  HYP: { code3: 'HYP', code1: 'P', nameVi: 'Hydroxyproline', nameEn: '4-Hydroxyproline', chemicalClass: 'polar', hydrophobicity: -1.8 },
  MSE: { code3: 'MSE', code1: 'M', nameVi: 'Selenomethionine', nameEn: 'Selenomethionine', chemicalClass: 'hydrophobic', hydrophobicity: 1.9 },
  SEP: { code3: 'SEP', code1: 'S', nameVi: 'Phosphoserine', nameEn: 'Phosphoserine', chemicalClass: 'negative', hydrophobicity: -2.5 },
  TPO: { code3: 'TPO', code1: 'T', nameVi: 'Phosphothreonine', nameEn: 'Phosphothreonine', chemicalClass: 'negative', hydrophobicity: -2.4 },
};

const CODE1_TO_CODE3: Record<string, string> = Object.values(AMINO_ACID_MAP).reduce(
  (acc, spec) => {
    if (!acc[spec.code1] && spec.code3.length === 3 && spec.code3 !== 'HYP' && spec.code3 !== 'MSE' && spec.code3 !== 'SEP' && spec.code3 !== 'TPO') {
      acc[spec.code1] = spec.code3;
    }
    return acc;
  },
  {} as Record<string, string>
);

export function getAminoAcidSpec(code3Or1: string): AminoAcidSpec {
  const up = code3Or1.trim().toUpperCase();
  if (AMINO_ACID_MAP[up]) return AMINO_ACID_MAP[up];
  if (up.length === 1 && CODE1_TO_CODE3[up]) return AMINO_ACID_MAP[CODE1_TO_CODE3[up]];
  return {
    code3: up.slice(0, 3) || 'UNK',
    code1: up.length === 1 ? up : 'X',
    nameVi: 'Residue không chuẩn',
    nameEn: 'Non-standard Residue',
    chemicalClass: 'special',
    hydrophobicity: 0,
  };
}

export const STANDARD_POLYMER_CODES = new Set(Object.keys(AMINO_ACID_MAP));

export const ELEMENT_VDW_RADIUS: Record<string, number> = {
  H: 1.2,
  C: 1.7,
  N: 1.55,
  O: 1.52,
  S: 1.8,
  P: 1.8,
  SE: 1.9,
  FE: 1.4,
  ZN: 1.39,
  MG: 1.73,
  CA: 1.97,
  NA: 2.27,
  CL: 1.75,
};

export const CPK_ELEMENT_COLORS: Record<string, string> = {
  C: '#94A3B8',
  N: '#3B82F6',
  O: '#EF4444',
  S: '#FACC15',
  P: '#F97316',
  H: '#E2E8F0',
  FE: '#EA580C',
  ZN: '#818CF8',
  MG: '#22C55E',
  CA: '#14B8A6',
  SE: '#F59E0B',
};

export const CHAIN_PALETTE = [
  '#34D399', // Bio-Emerald
  '#38BDF8', // Cyan-Sky
  '#F59E0B', // Warm Amber
  '#F472B6', // Rose
  '#A78BFA', // Soft Violet
  '#2DD4BF', // Teal
  '#FB923C', // Coral Orange
  '#60A5FA', // Cobalt
];

export const SECONDARY_COLORS: Record<SecondaryStructureKind, string> = {
  helix: '#F43F5E', // Rose-Red Alpha Helix
  sheet: '#FACC15', // Gold Beta Sheet
  turn: '#38BDF8', // Cyan Beta Turn
  loop: '#94A3B8', // Slate Loop/Coil
};

export const CHEMISTRY_COLORS: Record<ResidueChemicalClass, string> = {
  hydrophobic: '#F59E0B', // Amber
  polar: '#22D3EE', // Cyan
  positive: '#3B82F6', // Cobalt Blue
  negative: '#F43F5E', // Rose Red
  special: '#A78BFA', // Violet (Gly, Pro, Cys)
};

export const DOMAIN_PALETTE = [
  '#10B981',
  '#06B6D4',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#84CC16',
];

export function getPlddtColor(plddt: number | null): string {
  if (plddt === null || Number.isNaN(plddt)) return '#64748B';
  if (plddt >= 90) return '#0053D6'; // Very high (>90)
  if (plddt >= 70) return '#65CBF3'; // Confident (70-90)
  if (plddt >= 50) return '#FFDB13'; // Low (50-70)
  return '#FF7D45'; // Very low (<50)
}

export function getBFactorColor(bFactor: number | null): string {
  if (bFactor === null || Number.isNaN(bFactor)) return '#64748B';
  // Experimental B-factor heat scale: low thermal motion (blue-cyan) -> high motion (amber-red)
  const t = Math.max(0, Math.min(1, (bFactor - 10) / 60));
  if (t < 0.33) return '#38BDF8';
  if (t < 0.66) return '#34D399';
  if (t < 0.85) return '#F59E0B';
  return '#F43F5E';
}

export function getRainbowSequenceColor(fraction: number): string {
  const f = Math.max(0, Math.min(1, fraction));
  // N-terminus (Cobalt/Blue) -> Cyan -> Emerald -> Amber -> C-terminus (Rose)
  const stops = [
    [59, 130, 246],
    [34, 211, 238],
    [16, 185, 129],
    [245, 158, 11],
    [244, 63, 94],
  ];
  const scaled = f * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - idx;
  const c1 = stops[idx];
  const c2 = stops[idx + 1];
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * local);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * local);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * local);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export const COFACTOR_COMP_IDS = new Set([
  'HEM', 'HEC', 'HEA', 'FAD', 'FMN', 'NAD', 'NAP', 'ATP', 'ADP', 'GTP', 'GDP',
  'ZN', 'FE', 'MG', 'CA', 'MN', 'CU', 'PLP', 'COA', 'SAM', 'NAG', 'BMA', 'MAN',
]);

export const SOLVENT_COMP_IDS = new Set(['HOH', 'DOD', 'WAT', 'H2O']);
