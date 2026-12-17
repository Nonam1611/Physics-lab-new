import { compileCustomSequenceToGene } from './molecularEngineeringEngine';
import type { CustomGeneRecord, SavedEngineeringRun } from './types';

const CUSTOM_GENES_KEY = 'chemlab_bio_custom_genes_v1';
const SAVED_RUNS_KEY = 'chemlab_bio_engineering_runs_v1';

export interface CustomGenePresetSample {
  id: string;
  symbol: string;
  nameVi: string;
  nameEn: string;
  acidKind: 'DNA' | 'RNA';
  sequence: string;
}

export const CURATED_CUSTOM_GENE_SAMPLES: CustomGenePresetSample[] = [
  {
    id: 'sample_gfp_reporter',
    symbol: 'eGFP_mini',
    nameVi: 'Đoạn Gene huỳnh quang eGFP (có EcoRI & nhiều PAM NGG)',
    nameEn: 'eGFP Reporter Fragment (with EcoRI & NGG PAMs)',
    acidKind: 'DNA',
    sequence:
      'TTGACAATTAATCATCGGCTCGTATAATGTGTGGGAATTCAAGGAGGTAAACATGAGCAAAGGTGAAGAACTGTTCACCGGCGTTGTGCCGATCCTGGTTGAACTGGACGGCGATGTGAACGGCCACAAATTCAGCGTTTCCGGTGAAGGTGAAGGCGATGCCACCTACGGTAAACTGACCCTGAAATTCATCTGCACCACCGGCTAATGATCAGGATCCAACCCCGC',
  },
  {
    id: 'sample_braf_exon',
    symbol: 'BRAF_ex15',
    nameVi: 'Đoạn Exon 15 Gene BRAF (Đích cắt CRISPR-Cas9)',
    nameEn: 'BRAF Exon 15 Target (CRISPR-Cas9 + BamHI/HindIII)',
    acidKind: 'DNA',
    sequence:
      'GAATTCGCCACCATGACTGTGAAATCTCGATGGAGTGGGTCCCATCAGTTTGAACAGTTGTCTGGATCCATTTTGTGGATGGTAAGAATTGAGGCTATTTTTCCACTGATTAAATTTTTGGCCCTGAGATGCTGCTGAGTTACTAGAAAGTCATTGAAGCTTGTCGAC',
  },
  {
    id: 'sample_mrna_insulin',
    symbol: 'INS_mRNA',
    nameVi: 'mRNA Tiền chất Insulin nhân tạo (+ssRNA)',
    nameEn: 'Synthetic Pre-proinsulin mRNA (+ssRNA)',
    acidKind: 'RNA',
    sequence:
      'GCCACCAUGGCCCUGUGGAUGCGCCUCCUGCCCCUGCUGGCGCUGCUGGCCCUCUGGGGACCUGACCCAGCCGCAGCCUUUGUGAACCAACACCUGUGCGGCUCACACCUGGUGGAAGCUCUCUACCUAGUGUGCGGGGAACGAGGCUUCUUCUACACACCCAAGACCCGCCGGGAGGCAGAGGACCUGCAGGUGGAAUAG',
  },
];

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadCustomGeneRecords(): CustomGeneRecord[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_GENES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomGeneRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.symbol === 'string' &&
        Boolean(item.gene) &&
        typeof item.gene.sequence5to3 === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomGeneRecord(record: CustomGeneRecord): CustomGeneRecord[] {
  const existing = loadCustomGeneRecords().filter((r) => r.id !== record.id);
  const next = [record, ...existing].slice(0, 30);
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(CUSTOM_GENES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota exceeded gracefully
    }
  }
  return next;
}

export function deleteCustomGeneRecord(id: string): CustomGeneRecord[] {
  const next = loadCustomGeneRecords().filter((r) => r.id !== id);
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(CUSTOM_GENES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function loadSavedEngineeringRuns(): SavedEngineeringRun[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEngineeringRun(run: SavedEngineeringRun): SavedEngineeringRun[] {
  const existing = loadSavedEngineeringRuns().filter((r) => r.id !== run.id);
  const next = [run, ...existing].slice(0, 20);
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(SAVED_RUNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function deleteEngineeringRun(id: string): SavedEngineeringRun[] {
  const next = loadSavedEngineeringRuns().filter((r) => r.id !== id);
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(SAVED_RUNS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function buildPresetCustomGeneRecord(sample: CustomGenePresetSample): CustomGeneRecord | null {
  const compiled = compileCustomSequenceToGene(sample.sequence, {
    id: sample.id,
    symbol: sample.symbol,
    nameVi: sample.nameVi,
    nameEn: sample.nameEn,
    acidKind: sample.acidKind,
  });
  if (!compiled.valid || !compiled.geneDefinition) return null;
  return {
    id: sample.id,
    symbol: sample.symbol,
    nameVi: sample.nameVi,
    nameEn: sample.nameEn,
    sourceKind: 'user_input',
    createdAt: new Date().toISOString(),
    gene: compiled.geneDefinition,
  };
}
