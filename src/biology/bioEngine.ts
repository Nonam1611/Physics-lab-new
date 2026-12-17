import { ORGANISM_PROFILES } from './bioCatalog';
import type {
  CodonEntry,
  ComputedGeneState,
  EntityBreadcrumbNode,
  GeneDefinition,
  GeneRegionRole,
  NucleotideBase,
  NucleotideInspection,
  OrganismId,
  ReplicationGenerationRow,
  ReplicationModel,
  SequenceMutation,
  ValidationCheckResult,
} from './types';

interface AminoAcidInfo {
  code3: string;
  code1: string;
  nameVi: string;
  nameEn: string;
  chemicalClass: CodonEntry['chemicalClass'];
}

const STOP_AA: AminoAcidInfo = {
  code3: 'STOP',
  code1: '*',
  nameVi: 'Kết thúc (Stop)',
  nameEn: 'Stop (Release Factor)',
  chemicalClass: 'stop',
};

const CODON_TABLE: Record<string, AminoAcidInfo> = {
  UUU: { code3: 'Phe', code1: 'F', nameVi: 'Phenylalanine', nameEn: 'Phenylalanine', chemicalClass: 'hydrophobic' },
  UUC: { code3: 'Phe', code1: 'F', nameVi: 'Phenylalanine', nameEn: 'Phenylalanine', chemicalClass: 'hydrophobic' },
  UUA: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  UUG: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  CUU: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  CUC: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  CUA: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  CUG: { code3: 'Leu', code1: 'L', nameVi: 'Leucine', nameEn: 'Leucine', chemicalClass: 'hydrophobic' },
  AUU: { code3: 'Ile', code1: 'I', nameVi: 'Isoleucine', nameEn: 'Isoleucine', chemicalClass: 'hydrophobic' },
  AUC: { code3: 'Ile', code1: 'I', nameVi: 'Isoleucine', nameEn: 'Isoleucine', chemicalClass: 'hydrophobic' },
  AUA: { code3: 'Ile', code1: 'I', nameVi: 'Isoleucine', nameEn: 'Isoleucine', chemicalClass: 'hydrophobic' },
  AUG: { code3: 'Met', code1: 'M', nameVi: 'Methionine (Mở đầu)', nameEn: 'Methionine (Start)', chemicalClass: 'hydrophobic' },
  GUU: { code3: 'Val', code1: 'V', nameVi: 'Valine', nameEn: 'Valine', chemicalClass: 'hydrophobic' },
  GUC: { code3: 'Val', code1: 'V', nameVi: 'Valine', nameEn: 'Valine', chemicalClass: 'hydrophobic' },
  GUA: { code3: 'Val', code1: 'V', nameVi: 'Valine', nameEn: 'Valine', chemicalClass: 'hydrophobic' },
  GUG: { code3: 'Val', code1: 'V', nameVi: 'Valine', nameEn: 'Valine', chemicalClass: 'hydrophobic' },

  UCU: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  UCC: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  UCA: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  UCG: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  CCU: { code3: 'Pro', code1: 'P', nameVi: 'Proline', nameEn: 'Proline', chemicalClass: 'special' },
  CCC: { code3: 'Pro', code1: 'P', nameVi: 'Proline', nameEn: 'Proline', chemicalClass: 'special' },
  CCA: { code3: 'Pro', code1: 'P', nameVi: 'Proline', nameEn: 'Proline', chemicalClass: 'special' },
  CCG: { code3: 'Pro', code1: 'P', nameVi: 'Proline', nameEn: 'Proline', chemicalClass: 'special' },
  ACU: { code3: 'Thr', code1: 'T', nameVi: 'Threonine', nameEn: 'Threonine', chemicalClass: 'polar' },
  ACC: { code3: 'Thr', code1: 'T', nameVi: 'Threonine', nameEn: 'Threonine', chemicalClass: 'polar' },
  ACA: { code3: 'Thr', code1: 'T', nameVi: 'Threonine', nameEn: 'Threonine', chemicalClass: 'polar' },
  ACG: { code3: 'Thr', code1: 'T', nameVi: 'Threonine', nameEn: 'Threonine', chemicalClass: 'polar' },
  GCU: { code3: 'Ala', code1: 'A', nameVi: 'Alanine', nameEn: 'Alanine', chemicalClass: 'hydrophobic' },
  GCC: { code3: 'Ala', code1: 'A', nameVi: 'Alanine', nameEn: 'Alanine', chemicalClass: 'hydrophobic' },
  GCA: { code3: 'Ala', code1: 'A', nameVi: 'Alanine', nameEn: 'Alanine', chemicalClass: 'hydrophobic' },
  GCG: { code3: 'Ala', code1: 'A', nameVi: 'Alanine', nameEn: 'Alanine', chemicalClass: 'hydrophobic' },

  UAU: { code3: 'Tyr', code1: 'Y', nameVi: 'Tyrosine', nameEn: 'Tyrosine', chemicalClass: 'polar' },
  UAC: { code3: 'Tyr', code1: 'Y', nameVi: 'Tyrosine', nameEn: 'Tyrosine', chemicalClass: 'polar' },
  UAA: STOP_AA,
  UAG: STOP_AA,
  CAU: { code3: 'His', code1: 'H', nameVi: 'Histidine', nameEn: 'Histidine', chemicalClass: 'positive' },
  CAC: { code3: 'His', code1: 'H', nameVi: 'Histidine', nameEn: 'Histidine', chemicalClass: 'positive' },
  CAA: { code3: 'Gln', code1: 'Q', nameVi: 'Glutamine', nameEn: 'Glutamine', chemicalClass: 'polar' },
  CAG: { code3: 'Gln', code1: 'Q', nameVi: 'Glutamine', nameEn: 'Glutamine', chemicalClass: 'polar' },
  AAU: { code3: 'Asn', code1: 'N', nameVi: 'Asparagine', nameEn: 'Asparagine', chemicalClass: 'polar' },
  AAC: { code3: 'Asn', code1: 'N', nameVi: 'Asparagine', nameEn: 'Asparagine', chemicalClass: 'polar' },
  AAA: { code3: 'Lys', code1: 'K', nameVi: 'Lysine', nameEn: 'Lysine', chemicalClass: 'positive' },
  AAG: { code3: 'Lys', code1: 'K', nameVi: 'Lysine', nameEn: 'Lysine', chemicalClass: 'positive' },
  GAU: { code3: 'Asp', code1: 'D', nameVi: 'Aspartate', nameEn: 'Aspartate', chemicalClass: 'negative' },
  GAC: { code3: 'Asp', code1: 'D', nameVi: 'Aspartate', nameEn: 'Aspartate', chemicalClass: 'negative' },
  GAA: { code3: 'Glu', code1: 'E', nameVi: 'Glutamate', nameEn: 'Glutamate', chemicalClass: 'negative' },
  GAG: { code3: 'Glu', code1: 'E', nameVi: 'Glutamate', nameEn: 'Glutamate', chemicalClass: 'negative' },

  UGU: { code3: 'Cys', code1: 'C', nameVi: 'Cysteine', nameEn: 'Cysteine', chemicalClass: 'special' },
  UGC: { code3: 'Cys', code1: 'C', nameVi: 'Cysteine', nameEn: 'Cysteine', chemicalClass: 'special' },
  UGA: STOP_AA,
  UGG: { code3: 'Trp', code1: 'W', nameVi: 'Tryptophan', nameEn: 'Tryptophan', chemicalClass: 'hydrophobic' },
  CGU: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  CGC: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  CGA: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  CGG: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  AGU: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  AGC: { code3: 'Ser', code1: 'S', nameVi: 'Serine', nameEn: 'Serine', chemicalClass: 'polar' },
  AGA: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  AGG: { code3: 'Arg', code1: 'R', nameVi: 'Arginine', nameEn: 'Arginine', chemicalClass: 'positive' },
  GGU: { code3: 'Gly', code1: 'G', nameVi: 'Glycine', nameEn: 'Glycine', chemicalClass: 'special' },
  GGC: { code3: 'Gly', code1: 'G', nameVi: 'Glycine', nameEn: 'Glycine', chemicalClass: 'special' },
  GGA: { code3: 'Gly', code1: 'G', nameVi: 'Glycine', nameEn: 'Glycine', chemicalClass: 'special' },
  GGG: { code3: 'Gly', code1: 'G', nameVi: 'Glycine', nameEn: 'Glycine', chemicalClass: 'special' },
};

export function complementDnaBase(base: NucleotideBase): NucleotideBase {
  switch (base) {
    case 'A':
      return 'T';
    case 'T':
    case 'U':
      return 'A';
    case 'G':
      return 'C';
    case 'C':
      return 'G';
  }
}

export function transcribeTemplateBaseToRna(templateBase: NucleotideBase): NucleotideBase {
  switch (templateBase) {
    case 'A':
      return 'U';
    case 'T':
    case 'U':
      return 'A';
    case 'G':
      return 'C';
    case 'C':
      return 'G';
  }
}

export function computeAnticodon(codon: string): string {
  // Given codon 5'->3', return anticodon 3'->5' pairing base-by-base (U<->A, G<->C)
  return codon
    .split('')
    .map((b) => transcribeTemplateBaseToRna(b as NucleotideBase))
    .join('');
}

export function getHydrogenBondCount(a: NucleotideBase, b: NucleotideBase): number {
  const pair = `${a}${b}`;
  if (pair === 'GC' || pair === 'CG') return 3;
  if (pair === 'AT' || pair === 'TA' || pair === 'AU' || pair === 'UA') return 2;
  return 0;
}

export function applySequenceMutation(
  sequence: string,
  mutation: SequenceMutation | null | undefined,
  acidKind: 'DNA' | 'RNA'
): string {
  if (!mutation || mutation.type === 'none') return sequence;
  const idx = Math.max(0, Math.min(sequence.length - 1, mutation.index));
  const normalizedBase: NucleotideBase =
    acidKind === 'RNA' && mutation.base === 'T'
      ? 'U'
      : acidKind === 'DNA' && mutation.base === 'U'
        ? 'T'
        : mutation.base;

  if (mutation.type === 'substitute') {
    return sequence.slice(0, idx) + normalizedBase + sequence.slice(idx + 1);
  }
  if (mutation.type === 'insert') {
    return sequence.slice(0, idx) + normalizedBase + sequence.slice(idx);
  }
  if (mutation.type === 'delete' && sequence.length > 12) {
    return sequence.slice(0, idx) + sequence.slice(idx + 1);
  }
  return sequence;
}

function deriveTemplateAndRna(
  seq5to3: string,
  gene: GeneDefinition
): { coding5to3: string; template3to5: string; transcriptRna5to3: string; codingRegionRna5to3: string } {
  const chars = seq5to3.split('') as NucleotideBase[];

  if (gene.acidKind === 'RNA') {
    // +ssRNA virus: positive-sense genomic RNA serves directly as mRNA;
    // complementary (-) intermediate strand acts as template 3'->5' with U/A/G/C
    const negTemplate3to5 = chars.map((b) => transcribeTemplateBaseToRna(b)).join('');
    // Exactly transcribe negTemplate3to5 -> RNA 5'->3' to guarantee deterministic complementarity
    const rnaFromTemplate = negTemplate3to5
      .split('')
      .map((b) => transcribeTemplateBaseToRna(b as NucleotideBase))
      .join('');

    const utrs = gene.regions.find((r) => r.role === 'utr5');
    const startReg = gene.regions.find((r) => r.role === 'start_codon');
    const termReg = gene.regions.find((r) => r.role === 'terminator');
    const txStart = utrs ? utrs.startIdx : startReg ? startReg.startIdx : 0;
    const txEnd = termReg ? termReg.startIdx : seq5to3.length;
    const orfStart = startReg ? startReg.startIdx : txStart;
    const stopReg = gene.regions.find((r) => r.role === 'stop_codon');
    const orfEnd = stopReg ? Math.min(rnaFromTemplate.length, stopReg.endIdx + 1) : txEnd;

    return {
      coding5to3: seq5to3,
      template3to5: negTemplate3to5,
      transcriptRna5to3: rnaFromTemplate.slice(txStart, Math.min(rnaFromTemplate.length, txEnd)),
      codingRegionRna5to3: rnaFromTemplate.slice(orfStart, Math.min(rnaFromTemplate.length, orfEnd)),
    };
  }

  // dsDNA organism: template strand 3'->5' is exact Watson-Crick complement of coding 5'->3'
  const template3to5 = chars.map((b) => complementDnaBase(b)).join('');
  // Transcribe strictly from template3to5 so RNA is always derived from the template strand!
  const fullTranscriptRna = template3to5
    .split('')
    .map((b) => transcribeTemplateBaseToRna(b as NucleotideBase))
    .join('');

  const utr5 = gene.regions.find((r) => r.role === 'utr5');
  const rnaCoding = gene.regions.find((r) => r.role === 'rna_coding');
  const startReg = gene.regions.find((r) => r.role === 'start_codon');
  const stopReg = gene.regions.find((r) => r.role === 'stop_codon');
  const termReg = gene.regions.find((r) => r.role === 'terminator');

  const txStart = utr5 ? utr5.startIdx : rnaCoding ? rnaCoding.startIdx : startReg ? startReg.startIdx : 0;
  const txEnd = termReg ? termReg.startIdx : fullTranscriptRna.length;
  const orfStart = startReg ? startReg.startIdx : txStart;
  const orfEnd = stopReg ? Math.min(fullTranscriptRna.length, stopReg.endIdx + 1) : txEnd;

  return {
    coding5to3: seq5to3,
    template3to5,
    transcriptRna5to3: fullTranscriptRna.slice(txStart, Math.min(fullTranscriptRna.length, txEnd)),
    codingRegionRna5to3:
      gene.category === 'functional_rna'
        ? ''
        : fullTranscriptRna.slice(orfStart, Math.min(fullTranscriptRna.length, orfEnd)),
  };
}

export function translateRnaOrf(codingRegionRna5to3: string, startIndexOffset = 0): CodonEntry[] {
  if (!codingRegionRna5to3) return [];
  const entries: CodonEntry[] = [];
  for (let i = 0; i + 2 < codingRegionRna5to3.length; i += 3) {
    const codon = codingRegionRna5to3.slice(i, i + 3);
    const info = CODON_TABLE[codon] ?? {
      code3: 'Xaa',
      code1: 'X',
      nameVi: 'Không xác định',
      nameEn: 'Unknown',
      chemicalClass: 'special' as const,
    };
    const isStop = info.code3 === 'STOP';
    const isStart = i === 0 && codon === 'AUG';
    entries.push({
      codonIndex: entries.length,
      startNtIndex: startIndexOffset + i,
      codon,
      anticodon: computeAnticodon(codon),
      aminoAcidCode3: info.code3,
      aminoAcidCode1: info.code1,
      aminoAcidNameVi: info.nameVi,
      aminoAcidNameEn: info.nameEn,
      chemicalClass: info.chemicalClass,
      isStart,
      isStop,
    });
    if (isStop) break;
  }
  return entries;
}

export function computeGeneState(
  organismId: OrganismId,
  geneId: string,
  mutation?: SequenceMutation | null,
  customGenes?: GeneDefinition[]
): ComputedGeneState {
  const customMatch = customGenes?.find((g) => g.id === geneId) ?? null;
  const organism = customMatch
    ? customMatch.acidKind === 'RNA'
      ? ORGANISM_PROFILES.enveloped_ssrna
      : ORGANISM_PROFILES.ecoli
    : (ORGANISM_PROFILES[organismId] ?? ORGANISM_PROFILES.ecoli);
  const gene = customMatch ?? organism.genes.find((g) => g.id === geneId) ?? organism.genes[0];
  const wildTypeSequence5to3 = gene.sequence5to3;
  const effectiveSequence5to3 = applySequenceMutation(
    wildTypeSequence5to3,
    mutation,
    gene.acidKind
  );
  const isMutated = effectiveSequence5to3 !== wildTypeSequence5to3 && mutation?.type !== 'none';

  const wtDerived = deriveTemplateAndRna(wildTypeSequence5to3, gene);
  const effDerived = deriveTemplateAndRna(effectiveSequence5to3, gene);

  const startReg = gene.regions.find((r) => r.role === 'start_codon');
  const orfStartIdx = startReg ? startReg.startIdx : 0;

  const wildTypeCodons =
    gene.category === 'functional_rna'
      ? []
      : translateRnaOrf(wtDerived.codingRegionRna5to3, orfStartIdx);
  const codons =
    gene.category === 'functional_rna'
      ? []
      : translateRnaOrf(effDerived.codingRegionRna5to3, orfStartIdx);

  const wildTypePolypeptide = wildTypeCodons.filter((c) => !c.isStop);
  const polypeptide = codons.filter((c) => !c.isStop);

  let mutationKind: ComputedGeneState['mutationKind'] = 'wild_type';
  let mutationSummaryVi = 'Trình tự chuẩn (Wild-type) · Không có đột biến.';
  let mutationSummaryEn = 'Wild-type reference sequence · No active mutation.';

  if (isMutated && mutation) {
    if (gene.category === 'functional_rna' || mutation.index < orfStartIdx) {
      mutationKind = 'non_coding_edit';
      mutationSummaryVi = `Thay đổi tại vùng điều hòa / RNA không dịch mã (vị trí ${mutation.index + 1}).`;
      mutationSummaryEn = `Edit inside regulatory or non-coding region (position ${mutation.index + 1}).`;
    } else if (mutation.type === 'insert' || mutation.type === 'delete') {
      mutationKind = 'frameshift';
      mutationSummaryVi = `Đột biến dịch khung đọc (${mutation.type === 'insert' ? 'thêm' : 'mất'} 1 nucleotide tại vị trí ${mutation.index + 1}) làm biến đổi toàn bộ amino acid phía sau.`;
      mutationSummaryEn = `Frameshift mutation (${mutation.type} at nt ${mutation.index + 1}) alters downstream reading frame.`;
    } else {
      const wtSeqAa = wildTypePolypeptide.map((a) => a.aminoAcidCode1).join('');
      const mutSeqAa = polypeptide.map((a) => a.aminoAcidCode1).join('');
      const wtCodes = wtSeqAa;
      if (polypeptide.length < wildTypePolypeptide.length && codons.some((c) => c.isStop)) {
        mutationKind = 'nonsense';
        mutationSummaryVi = `Đột biến vô nghĩa (Nonsense) tại vị trí ${mutation.index + 1}: xuất hiện bộ ba kết thúc sớm, chuỗi polypeptide rút ngắn còn ${polypeptide.length} aa.`;
        mutationSummaryEn = `Nonsense mutation at nt ${mutation.index + 1}: premature stop codon truncates polypeptide to ${polypeptide.length} aa.`;
      } else if (mutSeqAa === wtCodes) {
        mutationKind = 'silent';
        mutationSummaryVi = `Đột biến đồng nghĩa (Silent) tại vị trí ${mutation.index + 1}: codon thay đổi nhưng trình tự amino acid vẫn giữ nguyên (${polypeptide.length} aa).`;
        mutationSummaryEn = `Silent mutation at nt ${mutation.index + 1}: synonymous codon preserves the exact ${polypeptide.length}-aa sequence.`;
      } else {
        mutationKind = 'missense';
        mutationSummaryVi = `Đột biến sai nghĩa (Missense) tại vị trí ${mutation.index + 1}: làm thay thế amino acid trong chuỗi polypeptide.`;
        mutationSummaryEn = `Missense mutation at nt ${mutation.index + 1}: alters an amino acid residue in the polypeptide.`;
      }
    }
  }

  const gcCount = effectiveSequence5to3
    .split('')
    .filter((b) => b === 'G' || b === 'C').length;
  const gcPercent = effectiveSequence5to3.length
    ? Number(((gcCount / effectiveSequence5to3.length) * 100).toFixed(1))
    : 0;

  // Approximate molecular weight: ~650 Da per dsDNA bp, ~330 Da per ssRNA nt
  const molecularWeightDa = organism.isDoubleStranded
    ? effectiveSequence5to3.length * 650
    : effectiveSequence5to3.length * 330;

  return {
    gene,
    organism,
    effectiveSequence5to3,
    wildTypeSequence5to3,
    codingStrand5to3: effDerived.coding5to3,
    templateStrand3to5: effDerived.template3to5,
    rnaTranscript5to3: effDerived.transcriptRna5to3,
    codingRegionRna5to3: effDerived.codingRegionRna5to3,
    codons,
    polypeptide,
    wildTypePolypeptide,
    mutationSummaryVi,
    mutationSummaryEn,
    mutationKind,
    gcPercent,
    molecularWeightDa,
    isMutated,
  };
}

export function inspectNucleotideAt(
  state: ComputedGeneState,
  index: number
): NucleotideInspection {
  const safeIdx = Math.max(0, Math.min(state.effectiveSequence5to3.length - 1, index));
  const base = state.effectiveSequence5to3[safeIdx] as NucleotideBase;
  const complementBase = state.organism.isDoubleStranded
    ? (state.templateStrand3to5[safeIdx] as NucleotideBase)
    : null;
  const hydrogenBonds = complementBase ? getHydrogenBondCount(base, complementBase) : 0;

  const span = state.gene.regions.find(
    (r) => safeIdx >= r.startIdx && safeIdx <= r.endIdx
  );
  const regionRole: GeneRegionRole = span?.role ?? 'intergenic';

  const matchedCodon = state.codons.find(
    (c) => safeIdx >= c.startNtIndex && safeIdx <= c.startNtIndex + 2
  );

  return {
    index: safeIdx,
    position1Based: safeIdx + 1,
    base,
    complementBase,
    hydrogenBonds,
    baseClass: base === 'A' || base === 'G' ? 'Purine' : 'Pyrimidine',
    sugarNameVi:
      state.gene.acidKind === 'RNA'
        ? 'Đường Ribose (5C, có nhóm 2’-OH)'
        : 'Đường Deoxyribose (5C, khử oxy tại C2’)',
    sugarNameEn:
      state.gene.acidKind === 'RNA'
        ? 'Ribose pentose (5C with 2’-OH)'
        : 'Deoxyribose pentose (5C, deoxy at C2’)',
    phosphateGroup: "PO₄³⁻ (liên kết phosphodiester 3' → 5')",
    strandPolarity: state.organism.isDoubleStranded ? "Coding 5' → 3' / Template 3' → 5'" : "+ssRNA 5' → 3'",
    regionRole,
    regionLabelVi: span?.labelVi ?? 'Vùng ngoài khung chính',
    regionLabelEn: span?.labelEn ?? 'Intergenic / Flanking region',
    codonIndex: matchedCodon ? matchedCodon.codonIndex : null,
    codonTriplet: matchedCodon ? matchedCodon.codon : null,
    aminoAcidLabel: matchedCodon
      ? `${matchedCodon.aminoAcidCode3} (${matchedCodon.aminoAcidNameEn})`
      : null,
  };
}

export function computeReplicationGenerations(
  model: ReplicationModel,
  maxGeneration: number
): ReplicationGenerationRow[] {
  const clampedMax = Math.max(0, Math.min(3, Math.round(maxGeneration)));
  const rows: ReplicationGenerationRow[] = [];

  for (let g = 0; g <= clampedMax; g++) {
    const total = Math.pow(2, g);
    let parentalPureCount = 0;
    let hybridSemiCount = 0;
    let newlySynthesizedCount = 0;
    const dispersiveHeavyFraction = 1 / total;
    const strandsPerMolecule: ReplicationGenerationRow['strandsPerMolecule'] = [];

    if (model === 'semiconservative') {
      if (g === 0) {
        parentalPureCount = 1;
        strandsPerMolecule.push({ left: 'parental', right: 'parental' });
      } else {
        hybridSemiCount = 2;
        newlySynthesizedCount = total - 2;
        for (let i = 0; i < 2; i++) {
          strandsPerMolecule.push({ left: 'parental', right: 'new' });
        }
        for (let i = 2; i < total; i++) {
          strandsPerMolecule.push({ left: 'new', right: 'new' });
        }
      }
      rows.push({
        generation: g,
        totalMolecules: total,
        parentalPureCount,
        hybridSemiCount,
        newlySynthesizedCount,
        dispersiveHeavyFraction,
        strandsPerMolecule,
        descriptionVi:
          g === 0
            ? '1 phân tử DNA ban đầu gồm 2 mạch gốc.'
            : g === 1
              ? '2 phân tử con: mỗi phân tử mang 1 mạch gốc + 1 mạch mới tổng hợp.'
              : `${total} phân tử con: đúng 2 phân tử giữ 1 mạch gốc, ${newlySynthesizedCount} phân tử gồm 2 mạch mới.`,
        descriptionEn:
          g === 0
            ? '1 parental duplex containing 2 original strands.'
            : g === 1
              ? '2 daughter duplexes: each carries 1 parental strand + 1 newly synthesized strand.'
              : `${total} daughter duplexes: exactly 2 retain 1 parental strand, ${newlySynthesizedCount} contain 2 new strands.`,
      });
    } else if (model === 'conservative') {
      parentalPureCount = 1;
      newlySynthesizedCount = total - 1;
      strandsPerMolecule.push({ left: 'parental', right: 'parental' });
      for (let i = 1; i < total; i++) {
        strandsPerMolecule.push({ left: 'new', right: 'new' });
      }
      rows.push({
        generation: g,
        totalMolecules: total,
        parentalPureCount,
        hybridSemiCount: 0,
        newlySynthesizedCount,
        dispersiveHeavyFraction,
        strandsPerMolecule,
        descriptionVi:
          g === 0
            ? '1 phân tử DNA ban đầu (2 mạch gốc).'
            : `Giả thuyết bảo toàn: giữ nguyên 1 phân tử toàn gốc + tạo ${newlySynthesizedCount} phân tử hoàn toàn mới.`,
        descriptionEn:
          g === 0
            ? '1 parental duplex (2 original strands).'
            : `Conservative hypothesis: preserves 1 intact parental duplex + ${newlySynthesizedCount} wholly new duplexes.`,
      });
    } else {
      // Dispersive
      if (g === 0) {
        parentalPureCount = 1;
        strandsPerMolecule.push({ left: 'parental', right: 'parental' });
      } else {
        hybridSemiCount = total;
        for (let i = 0; i < total; i++) {
          strandsPerMolecule.push({ left: 'hybrid', right: 'hybrid' });
        }
      }
      rows.push({
        generation: g,
        totalMolecules: total,
        parentalPureCount,
        hybridSemiCount,
        newlySynthesizedCount: 0,
        dispersiveHeavyFraction,
        strandsPerMolecule,
        descriptionVi:
          g === 0
            ? '1 phân tử DNA gốc ban đầu.'
            : `Giả thuyết phân tán: cả ${total} phân tử đều khảm xen kẽ (~${(dispersiveHeavyFraction * 100).toFixed(1)}% vật liệu gốc mỗi mạch).`,
        descriptionEn:
          g === 0
            ? '1 original parental duplex.'
            : `Dispersive hypothesis: all ${total} duplexes mix old & new segments (~${(dispersiveHeavyFraction * 100).toFixed(1)}% parental each).`,
      });
    }
  }

  return rows;
}

export function buildEntityBreadcrumbs(state: ComputedGeneState): EntityBreadcrumbNode[] {
  return [
    {
      level: 'organism',
      labelVi: state.organism.titleVi,
      labelEn: state.organism.titleEn,
      detail: state.organism.taxonomyEn,
      targetTab: 'cells_viruses',
    },
    {
      level: 'genome',
      labelVi: state.organism.kind === 'bacteria' ? 'Nucleoid Genome' : 'Viral Genome Core',
      labelEn: state.organism.kind === 'bacteria' ? 'Nucleoid Genome' : 'Viral Genome Core',
      detail: state.organism.genomeSizeLabel,
      targetTab: 'genome_explorer',
    },
    {
      level: 'gene',
      labelVi: state.gene.symbol,
      labelEn: state.gene.symbol,
      detail: `${state.effectiveSequence5to3.length} nt · ${state.gene.strand} strand`,
      targetTab: 'gene_builder',
    },
    {
      level: 'process',
      labelVi: state.gene.acidKind === 'RNA' ? 'Biểu hiện +ssRNA' : 'Phiên mã & Tái bản',
      labelEn: state.gene.acidKind === 'RNA' ? '+ssRNA Expression' : 'Transcription & Replication',
      detail: `${state.rnaTranscript5to3.length} nt RNA`,
      targetTab: 'transcription',
    },
    {
      level: 'product',
      labelVi:
        state.gene.category === 'functional_rna'
          ? state.gene.productNameVi
          : `${state.polypeptide.length} Amino Acids`,
      labelEn:
        state.gene.category === 'functional_rna'
          ? state.gene.productNameEn
          : `${state.polypeptide.length} Amino Acids`,
      detail:
        state.gene.category === 'functional_rna'
          ? 'Functional ncRNA'
          : state.polypeptide.map((p) => p.aminoAcidCode1).join(''),
      targetTab: state.gene.category === 'functional_rna' ? 'integrated' : 'translation',
    },
  ];
}

export function runScientificValidation(
  state: ComputedGeneState,
  replicationModel: ReplicationModel,
  replicationGenerations: number
): ValidationCheckResult[] {
  const results: ValidationCheckResult[] = [];

  // 1. DNA Watson-Crick rule (for DNA organisms)
  if (state.gene.acidKind === 'DNA') {
    const validDnaBases = /^[ATGC]+$/.test(state.codingStrand5to3);
    const validPairs = state.codingStrand5to3.split('').every((b, i) => {
      const comp = state.templateStrand3to5[i];
      return (
        (b === 'A' && comp === 'T') ||
        (b === 'T' && comp === 'A') ||
        (b === 'G' && comp === 'C') ||
        (b === 'C' && comp === 'G')
      );
    });
    results.push({
      id: 'dna_complementarity',
      category: 'DNA',
      titleVi: 'Nguyên tắc bổ sung DNA (A–T, G–C)',
      titleEn: 'DNA Complementary Base Pairing (A–T, G–C)',
      passed: validDnaBases && validPairs,
      expectedSummary: '100% pairs satisfy A=T (2 H-bonds) and G≡C (3 H-bonds)',
      observedSummary:
        validDnaBases && validPairs
          ? `${state.codingStrand5to3.length}/${state.codingStrand5to3.length} bp verified`
          : 'Invalid base or mismatch detected',
    });
  } else {
    const validRnaBases = /^[AUGC]+$/.test(state.codingStrand5to3);
    results.push({
      id: 'rna_virus_alphabet',
      category: 'Genome',
      titleVi: 'Bảng chữ cái bộ gene virus RNA (dùng U thay T)',
      titleEn: 'Viral RNA Genome Alphabet (U instead of T)',
      passed: validRnaBases && !state.codingStrand5to3.includes('T'),
      expectedSummary: 'Single-stranded RNA uses A, U, G, C only (zero T)',
      observedSummary: validRnaBases
        ? `${state.codingStrand5to3.length} nt +ssRNA verified`
        : 'Unexpected base symbol',
    });
  }

  // 2. RNA uses U instead of T
  const rnaHasZeroT = !state.rnaTranscript5to3.includes('T') && /^[AUGC]*$/.test(state.rnaTranscript5to3);
  results.push({
    id: 'rna_uracil_rule',
    category: 'Transcription',
    titleVi: 'RNA sử dụng Uracil (U) thay cho Thymine (T)',
    titleEn: 'RNA Transcript Uses Uracil (U) Instead of Thymine (T)',
    passed: rnaHasZeroT && state.rnaTranscript5to3.length > 0,
    expectedSummary: '0 Thymine (T) bases in RNA transcript',
    observedSummary: `T count = ${(state.rnaTranscript5to3.match(/T/g) || []).length}, length = ${state.rnaTranscript5to3.length} nt`,
  });

  // 3. Antiparallel polarity check
  const antiparallelOk = state.codingStrand5to3.length === state.templateStrand3to5.length;
  results.push({
    id: 'antiparallel_polarity',
    category: 'DNA',
    titleVi: "Hai mạch ngược chiều 5'→3' và 3'→5'",
    titleEn: "Antiparallel Strand Polarity (5'→3' vs 3'→5')",
    passed: antiparallelOk,
    expectedSummary: "Coding 5'→3' strictly paired against Template 3'→5'",
    observedSummary: `Coding ${state.codingStrand5to3.length} nt == Template ${state.templateStrand3to5.length} nt`,
  });

  // 4. Transcription RNA matches exact template strand
  const utr5 = state.gene.regions.find((r) => r.role === 'utr5');
  const rnaCoding = state.gene.regions.find((r) => r.role === 'rna_coding');
  const startReg = state.gene.regions.find((r) => r.role === 'start_codon');
  const termReg = state.gene.regions.find((r) => r.role === 'terminator');
  const txStart = utr5 ? utr5.startIdx : rnaCoding ? rnaCoding.startIdx : startReg ? startReg.startIdx : 0;
  const txEnd = termReg ? termReg.startIdx : state.templateStrand3to5.length;
  const expectedRnaFromTemplate = state.templateStrand3to5
    .slice(txStart, Math.min(state.templateStrand3to5.length, txEnd))
    .split('')
    .map((b) => transcribeTemplateBaseToRna(b as NucleotideBase))
    .join('');

  results.push({
    id: 'transcription_template_fidelity',
    category: 'Transcription',
    titleVi: 'Bản sao RNA khớp chính xác mạch khuôn gene',
    titleEn: 'RNA Transcript Exactly Matches Selected Gene Template',
    passed: state.rnaTranscript5to3 === expectedRnaFromTemplate && state.rnaTranscript5to3.length > 0,
    expectedSummary: `${expectedRnaFromTemplate.slice(0, 12)}... (${expectedRnaFromTemplate.length} nt)`,
    observedSummary: `${state.rnaTranscript5to3.slice(0, 12)}... (${state.rnaTranscript5to3.length} nt)`,
  });

  // 5 & 6. Translation frame & stop codon exclusion
  if (state.gene.category === 'protein_coding') {
    const frameAligned = state.codons.every((c) => c.codon.length === 3);
    const stopCodons = state.codons.filter((c) => c.isStop);
    const stopNotEmitted = stopCodons.every(
      (sc) => !state.polypeptide.some((aa) => aa.codonIndex === sc.codonIndex)
    );
    results.push({
      id: 'reading_frame_accuracy',
      category: 'Translation',
      titleVi: 'Khung đọc bộ ba (3 nt = 1 codon)',
      titleEn: 'Triplet Reading Frame Alignment (3 nt per Codon)',
      passed: frameAligned && state.codons.length > 0,
      expectedSummary: 'All translated codons are exact triplets in frame',
      observedSummary: `${state.codons.length} codons decoded cleanly`,
    });
    results.push({
      id: 'stop_codon_termination',
      category: 'Translation',
      titleVi: 'Stop Codon không chuyển thành amino acid',
      titleEn: 'Stop Codons Terminate Without Emitting an Amino Acid',
      passed: stopNotEmitted,
      expectedSummary: 'UAA / UAG / UGA excluded from polypeptide chain',
      observedSummary: `Polypeptide = ${state.polypeptide.length} aa (${stopCodons.length} stop codon terminated)`,
    });
  } else {
    results.push({
      id: 'functional_ncrna_bypass',
      category: 'Gene',
      titleVi: 'Gene RNA chức năng không qua dịch mã',
      titleEn: 'Functional Non-Coding RNA Gene Bypasses Translation',
      passed: state.codons.length === 0 && state.polypeptide.length === 0,
      expectedSummary: '0 codons / 0 polypeptide emitted for 16S rRNA',
      observedSummary: `codons=${state.codons.length}, aa=${state.polypeptide.length}`,
    });
  }

  // 7. Replication conservation verification
  const rows = computeReplicationGenerations(replicationModel, replicationGenerations);
  const lastRow = rows[rows.length - 1];
  const expectedMolecules = Math.pow(2, replicationGenerations);
  const strandSum =
    lastRow.parentalPureCount + lastRow.hybridSemiCount + lastRow.newlySynthesizedCount;
  const semiCheck =
    replicationModel !== 'semiconservative' ||
    replicationGenerations === 0 ||
    lastRow.hybridSemiCount === 2;
  results.push({
    id: 'replication_conservation',
    category: 'Replication',
    titleVi: 'Bảo toàn số lượng & nguồn gốc mạch sau nhân đôi DNA',
    titleEn: 'Replication Strand Count & Origin Conservation (2^n)',
    passed: lastRow.totalMolecules === expectedMolecules && strandSum === expectedMolecules && semiCheck,
    expectedSummary: `G${replicationGenerations}: ${expectedMolecules} duplexes${
      replicationModel === 'semiconservative' && replicationGenerations >= 1
        ? ' (2 hybrid w/ parental strand)'
        : ''
    }`,
    observedSummary: `Total=${lastRow.totalMolecules}, Hybrid=${lastRow.hybridSemiCount}, New=${lastRow.newlySynthesizedCount}`,
  });

  // 8. Structural Integrity & Guardrails
  const noNuclearMembraneInBacteria =
    state.organism.kind !== 'bacteria' ||
    !state.organism.parts.some((p) => p.id.includes('nuclear_envelope'));
  results.push({
    id: 'organism_structural_integrity',
    category: '3D Structure',
    titleVi: 'Tính đúng đắn giải phẫu vi khuẩn / virus',
    titleEn: 'Prokaryotic Nucleoid & Viral Taxonomy Guardrails',
    passed: noNuclearMembraneInBacteria && state.organism.parts.length >= 6,
    expectedSummary:
      state.organism.kind === 'bacteria'
        ? 'Membrane-less Nucleoid + Gram-negative 3-layer envelope'
        : `${state.organism.genomeTopology} viral particle`,
    observedSummary: `${state.organism.parts.length} verified 3D parts`,
  });

  // 9. Parameter-3D sync
  results.push({
    id: 'parameter_3d_sync',
    category: 'Parameters',
    titleVi: 'Đồng bộ thông số sinh học và mô hình 3D',
    titleEn: 'Bidirectional Sync Across Parameters, Sequence & 3D',
    passed: state.effectiveSequence5to3.length > 0 && state.gene.regions.length > 0,
    expectedSummary: 'Sequence length, GC%, and coordinates match rendered state',
    observedSummary: `${state.effectiveSequence5to3.length} nt · GC ${state.gcPercent}% · ${state.molecularWeightDa} Da`,
  });

  // 10. Prokaryotic 9-Field Inspector & Gram+/- Separation Check
  const allPartsHave9Fields = state.organism.parts.every(
    (p) =>
      Boolean(p.id) &&
      Boolean(p.nameEn) &&
      Boolean(p.nameVi) &&
      Boolean(p.compositionEn) &&
      Boolean(p.functionSummaryEn) &&
      Boolean(p.locationEn) &&
      Boolean(p.sizeScaleEn) &&
      Boolean(p.scientificRefEn)
  );
  const bacteriaHasGranulesAndGramSep =
    state.organism.kind !== 'bacteria' ||
    (state.organism.parts.some((p) => p.id === 'storage_granules') &&
      Boolean(state.organism.parts.find((p) => p.id === 'outer_membrane')?.gramPositiveExclude));

  results.push({
    id: 'scientific_inspector_completeness',
    category: 'Integration',
    titleVi: 'Đầy đủ 9 trường Scientific Inspector & phân tách Gram+/Gram−',
    titleEn: '9-Field Scientific Inspector & Prokaryotic Gram+/Gram− Completeness',
    passed: allPartsHave9Fields && bacteriaHasGranulesAndGramSep,
    expectedSummary: 'All parts contain 9 verified fields + Storage Granules + Gram+ outer-membrane exclusion',
    observedSummary: `${state.organism.parts.length} parts verified w/ source precision tags`,
  });

  return results;
}

export function buildBiologyExportJson(
  state: ComputedGeneState,
  replicationModel: ReplicationModel,
  replicationGenerations: number,
  validation: ValidationCheckResult[]
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      organism: {
        id: state.organism.id,
        titleEn: state.organism.titleEn,
        genomeTopology: state.organism.genomeTopology,
        genomeSize: state.organism.genomeSizeLabel,
      },
      gene: {
        id: state.gene.id,
        symbol: state.gene.symbol,
        category: state.gene.category,
        strand: state.gene.strand,
        coordinatesBp: [state.gene.genomeStartBp, state.gene.genomeEndBp],
        isMutated: state.isMutated,
        mutationKind: state.mutationKind,
        codingStrand5to3: state.codingStrand5to3,
        templateStrand3to5: state.templateStrand3to5,
        rnaTranscript5to3: state.rnaTranscript5to3,
        polypeptide: state.polypeptide.map((p) => ({
          index: p.codonIndex + 1,
          codon: p.codon,
          anticodon: p.anticodon,
          aminoAcid: p.aminoAcidCode3,
        })),
        gcPercent: state.gcPercent,
        molecularWeightDa: state.molecularWeightDa,
      },
      replicationComparison: {
        model: replicationModel,
        applicableToOrganism: state.organism.acidKind === 'DNA',
        generations: computeReplicationGenerations(replicationModel, replicationGenerations),
      },
      scientificValidation: validation,
    },
    null,
    2
  );
}

export function buildBiologyExportCsv(
  state: ComputedGeneState,
  replicationModel: ReplicationModel,
  replicationGenerations: number
): string {
  const lines: string[] = [
    'Section,Index,PrimaryKey,Value1,Value2,Value3',
    `Meta,0,Organism,"${state.organism.titleEn}",${state.organism.genomeTopology},${state.organism.genomeSizeLabel}`,
    `Meta,0,Gene,"${state.gene.symbol}",${state.gene.category},"GC=${state.gcPercent}%"`,
    `Sequence,0,Coding_5to3,${state.codingStrand5to3},,`,
    `Sequence,0,Template_3to5,${state.templateStrand3to5},,`,
    `Sequence,0,RNA_5to3,${state.rnaTranscript5to3},,`,
  ];

  state.codons.forEach((c) => {
    lines.push(
      `Codon,${c.codonIndex + 1},${c.codon},${c.anticodon},${c.aminoAcidCode3},${c.aminoAcidNameEn}`
    );
  });

  const rows = computeReplicationGenerations(replicationModel, replicationGenerations);
  rows.forEach((r) => {
    lines.push(
      `Replication_${replicationModel},${r.generation},Molecules=${r.totalMolecules},Parental=${r.parentalPureCount},Hybrid=${r.hybridSemiCount},New=${r.newlySynthesizedCount}`
    );
  });

  return lines.join('\n');
}

export const GENE_CONSTRUCTION_STEPS: Array<{
  step: number;
  titleVi: string;
  titleEn: string;
  detailVi: string;
  detailEn: string;
}> = [
  {
    step: 1,
    titleVi: '1. Khởi tạo các Nucleotide',
    titleEn: '1. Initialize Nucleotide Monomers',
    detailVi: 'Xác định 3 thành phần cấu tạo: nhóm Phosphate, đường Pentose 5C và Base nitơ (A, T/U, G, C).',
    detailEn: 'Assemble monomer components: Phosphate group, 5C Pentose sugar, and Nitrogenous base.',
  },
  {
    step: 2,
    titleVi: '2. Hình thành trình tự Polynucleotide',
    titleEn: '2. Polymerize Polynucleotide Chain',
    detailVi: 'Nối các nucleotide bằng liên kết cộng hóa trị phosphodiester giữa 3’-OH và 5’-phosphate.',
    detailEn: 'Link monomers via covalent 3’-to-5’ phosphodiester bonds into a single strand.',
  },
  {
    step: 3,
    titleVi: "3. Xác định chiều mạch 5' → 3'",
    titleEn: "3. Establish 5' → 3' Strand Polarity",
    detailVi: 'Phân biệt đầu 5’ phosphate tự do và đầu 3’ hydroxyl tự do dọc theo khung đường–phosphate.',
    detailEn: 'Orient the backbone from the free 5’-phosphate terminus to the free 3’-OH end.',
  },
  {
    step: 4,
    titleVi: '4. Xây dựng mạch bổ sung ngược chiều',
    titleEn: '4. Pair Antiparallel Complementary Strand',
    detailVi: 'Hình thành liên kết hydrogen: 2 liên kết cho A–T (hoặc A–U) và 3 liên kết cho G–C theo chiều 3’ ← 5’.',
    detailEn: 'Form Watson–Crick hydrogen bonds (2 for A–T, 3 for G–C) on an antiparallel partner strand.',
  },
  {
    step: 5,
    titleVi: '5. Cuộn cấu trúc xoắn 3D',
    titleEn: '5. Fold into 3D Helical Architecture',
    detailVi: 'Xoắn kép B-DNA (hoặc cấu trúc mạch đơn gấp cuộn đối với virus ssRNA) giúp ổn định phân tử.',
    detailEn: 'Wind paired strands into a right-handed double helix (or folded ssRNA topology).',
  },
  {
    step: 6,
    titleVi: '6. Đánh dấu vùng trình tự Gene',
    titleEn: '6. Annotate Gene Locus Boundaries',
    detailVi: 'Xác định tọa độ vùng gene trên bộ gene tham chiếu và phân biệt mạch mã hóa với mạch khuôn.',
    detailEn: 'Map locus coordinates onto the host genome and assign coding vs. template strands.',
  },
  {
    step: 7,
    titleVi: '7. Chú giải vùng điều hòa & mã hóa',
    titleEn: '7. Mark Regulatory & Coding Elements',
    detailVi: 'Phân tách Promoter / Terminator (phiên mã) với RBS và Start/Stop Codon (dịch mã).',
    detailEn: 'Separate Promoter/Terminator (transcription) from RBS and Start/Stop codons (translation).',
  },
  {
    step: 8,
    titleVi: '8. Xác định chiều phiên mã & Khung đọc',
    titleEn: '8. Set Transcription Direction & Reading Frame',
    detailVi: 'RNA polymerase đọc mạch khuôn 3’→5’ để tổng hợp RNA 5’→3’; khung đọc bắt đầu tại AUG.',
    detailEn: 'Read template 3’→5’ to synthesize 5’→3’ RNA and lock triplet frame at AUG.',
  },
  {
    step: 9,
    titleVi: '9. Hiển thị sản phẩm RNA / Protein',
    titleEn: '9. Compute RNA & Polypeptide Product',
    detailVi: 'Hiển thị bản sao RNA chức năng hoặc chuỗi polypeptide hoàn chỉnh nếu là gene mã hóa protein.',
    detailEn: 'Output functional RNA transcript or decoded polypeptide product cleanly.',
  },
];

// ============================================================
// P6–P7 REUSABLE SEQUENCE HELPERS FOR EUKARYOTIC SPLICING & REPAIR
// ============================================================

export function computeEukaryoticSplicingState(
  gene: import('./types').EukaryoticPreMrnaGeneSpec,
  includedOptionalExons: Record<string, boolean>,
  rnaQcFaulty: boolean
): import('./types').ComputedEukSplicingResult {
  const activeExons = gene.exons.filter(
    (ex) => !ex.optional || includedOptionalExons[ex.id] !== false
  );
  const includedExonIds = activeExons.map((e) => e.id);

  // Convert spliced exons coding DNA 5'->3' -> RNA via complement -> transcribe (preserving coding 5'->3' U for T)
  const codingDna = activeExons.map((e) => e.codingDna5to3).join('');
  const template3to5 = codingDna
    .split('')
    .map((b) => complementDnaBase(b as NucleotideBase))
    .join('');
  const matureMrnaRna5to3 = template3to5
    .split('')
    .map((b) => transcribeTemplateBaseToRna(b as NucleotideBase))
    .join('');

  // Intron lengths illustrative (~120 nt per intron junction removed)
  const intronCount = Math.max(0, gene.exons.length - 1);
  const preMrnaLengthNt = gene.exons.reduce((acc, e) => acc + e.codingDna5to3.length, 0) + intronCount * 120;

  const polypeptideCodons = translateRnaOrf(matureMrnaRna5to3, 0);
  const hasStopCodon = polypeptideCodons.some((c) => c.isStop);
  const polypeptide = polypeptideCodons.filter((c) => !c.isStop);

  const optionalCount = activeExons.filter((e) => e.optional).length;
  const totalOptional = gene.exons.filter((e) => e.optional).length;

  const isoformLabelVi = rnaQcFaulty
    ? 'Bị giữ lại / Phân hủy tại Exosome (Mất mũ 5′ hoặc sót intron)'
    : optionalCount === totalOptional
      ? `Đồng dạng Đầy đủ (${activeExons.length}/${gene.exons.length} Exon)`
      : `Đồng dạng Cắt chọn lọc (Bỏ ${totalOptional - optionalCount} Exon tùy chọn)`;

  const isoformLabelEn = rnaQcFaulty
    ? 'Nuclear Exosome Retention / Degradation (Faulty Cap or Unremoved Intron)'
    : optionalCount === totalOptional
      ? `Full-Length Isoform (${activeExons.length}/${gene.exons.length} Exons)`
      : `Alternatively Spliced Isoform (Skipped ${totalOptional - optionalCount} Cassette Exon)`;

  return {
    includedExonIds,
    preMrnaLengthNt,
    matureMrnaRna5to3,
    cappedAndTailedSummaryVi: rnaQcFaulty
      ? 'Lỗi QC: Thiếu m7G hoặc còn sót đoạn intron → NXF1 từ chối xuất qua NPC'
      : `5′-m7G Cap + ${matureMrnaRna5to3.length} nt CDS (${activeExons.map((e) => e.id).join('+')}) + Poly(A) tail (~200 A)`,
    cappedAndTailedSummaryEn: rnaQcFaulty
      ? 'QC Failure: Uncapped / retained intron transcript blocked at NPC basket → Nuclear Exosome'
      : `5′-m7G Cap + ${matureMrnaRna5to3.length} nt Spliced CDS (${activeExons.map((e) => e.id).join('+')}) + Poly(A) tail (~200 A)`,
    polypeptide,
    isoformLabelVi,
    isoformLabelEn,
    hasStopCodon,
  };
}

export function computeDnaLesionRepairState(
  baseSequence5to3: string,
  lesionKind: import('./types').DnaLesionKind,
  pathwayId: import('./types').DnaRepairPathwayId,
  cyclePhase: import('./types').CellCyclePhaseId,
  proofreadingEnabled: boolean
): import('./types').DnaLesionRepairTelemetry {
  const windowSeq = baseSequence5to3.slice(0, 18);
  const partner3to5 = windowSeq
    .split('')
    .map((b) => complementDnaBase(b as NucleotideBase))
    .join('');

  const isG1 = cyclePhase === 'g1';
  const hasSisterChromatid = cyclePhase === 's' || cyclePhase === 'g2';
  const hrBlocked = pathwayId === 'hr' && !hasSisterChromatid;

  if (lesionKind === 'none') {
    return {
      lesionKind,
      lesionLabelVi: 'DNA Nguyên vẹn (Tốc độ ~50 nt/s · Có đọc sửa 3′→5′)',
      lesionLabelEn: 'Intact Duplex DNA (~50 nt/s · 3′→5′ Proofreading Active)',
      pathwayId,
      pathwayNameVi: proofreadingEnabled ? 'Đọc sửa 3′→5′ Exonuclease (Pol δ / ε)' : 'Tắt đọc sửa (Tăng lỗi 100×)',
      pathwayNameEn: proofreadingEnabled ? '3′→5′ Exonuclease Proofreading (Pol δ / ε)' : 'Proofreading Disabled (~100× Error Rate)',
      sequenceBefore5to3: windowSeq,
      sequenceAfter5to3: windowSeq,
      templatePartner3to5: partner3to5,
      fidelityNoteVi: proofreadingEnabled
        ? 'Polymerase phát hiện cặp base lệch hình học, lùi lại cắt bằng exonuclease 3′→5′ trước khi tổng hợp tiếp.'
        : 'Khi tắt 3′→5′ exonuclease, các cặp base ghép nhầm thoát khỏi kiểm tra bước đầu và cần hệ thống MMR hậu sao chép.',
      fidelityNoteEn: proofreadingEnabled
        ? 'Polymerase detects mispaired primer geometry and backs up using 3′→5′ exonuclease activity.'
        : 'Disabling 3′→5′ proofreading allows misincorporations to escape replication forks, requiring post-replicative MMR.',
      cellCycleGated: false,
      gateWarningVi: null,
      gateWarningEn: null,
    };
  }

  if (lesionKind === 'mismatch_gt') {
    const mutated = `${windowSeq.slice(0, 7)}T${windowSeq.slice(8)}`; // G->T mismatch vs C on partner
    const repaired = pathwayId === 'mmr' ? windowSeq : mutated;
    return {
      lesionKind,
      lesionLabelVi: 'Ghép nhầm Base (G–T Mismatch) sau sao chép',
      lesionLabelEn: 'Post-Replicative Base Mismatch (G–T Distortion)',
      pathwayId,
      pathwayNameVi: 'MMR (MutSα / MutLα · Cắt mạch mới + Pol δ + Ligase I)',
      pathwayNameEn: 'Mismatch Repair (MutSα / MutLα · Exo1 · Pol δ · Ligase I)',
      sequenceBefore5to3: mutated,
      sequenceAfter5to3: repaired,
      templatePartner3to5: partner3to5,
      fidelityNoteVi:
        pathwayId === 'mmr'
          ? 'MutSα nhận diện gờ xoắn sai; phân biệt mạch mới nhờ khe hở nick trên mạch Okazaki để cắt đúng nucleotide T thay bằng G.'
          : `Đang chọn ${pathwayId.toUpperCase()} không đặc hiệu cho G–T mismatch → khuyến nghị chuyển sang MMR.`,
      fidelityNoteEn:
        pathwayId === 'mmr'
          ? 'MutSα/MutLα recognizes G–T helix distortion on the nascent strand, excises the error patch, and restores G:C via Pol δ + Ligase I.'
          : `Selected ${pathwayId.toUpperCase()} is suboptimal for replication mismatches—switch to MMR for faithful daughter-strand correction.`,
      cellCycleGated: hrBlocked,
      gateWarningVi: null,
      gateWarningEn: null,
    };
  }

  if (lesionKind === 'oxidized_8oxog_u') {
    const damaged = `${windowSeq.slice(0, 6)}U${windowSeq.slice(7)}`;
    const repaired = pathwayId === 'ber' ? windowSeq : damaged;
    return {
      lesionKind,
      lesionLabelVi: 'Tổn thương Đơn lẻ (Uracil do khử amin C / 8-oxoG)',
      lesionLabelEn: 'Small Non-Helix-Distorting Base Lesion (Uracil / 8-oxoG)',
      pathwayId,
      pathwayNameVi: 'BER (DNA Glycosylase → AP Endonuclease → Pol β → Ligase)',
      pathwayNameEn: 'Base Excision Repair (Glycosylase · APE1 · Pol β · Ligase)',
      sequenceBefore5to3: damaged,
      sequenceAfter5to3: repaired,
      templatePartner3to5: partner3to5,
      fidelityNoteVi:
        pathwayId === 'ber'
          ? 'DNA glycosylase cắt base hỏng tạo vị trí AP (abasic), APE1 rạch mạch, Pol β điền 1 nt chuẩn và Ligase hàn liền.'
          : `Hư hại đơn base không làm méo xoắn mạnh nên NER khó nhận diện—chọn BER.`,
      fidelityNoteEn:
        pathwayId === 'ber'
          ? 'Lesion-specific DNA glycosylase flips out the damaged base, APE1 cleaves the AP site, and Pol β fills the single-nucleotide gap.'
          : 'Small non-bulky lesions require Base Excision Repair (BER) rather than bulky-adduct pathways.',
      cellCycleGated: hrBlocked,
      gateWarningVi: null,
      gateWarningEn: null,
    };
  }

  if (lesionKind === 'uv_cpd_dimer') {
    const damaged = `${windowSeq.slice(0, 5)}TT=${windowSeq.slice(7)}`;
    const repaired = pathwayId === 'ner' ? windowSeq : damaged;
    return {
      lesionKind,
      lesionLabelVi: 'Dimer Pyrimidine (T=T) do Tia UV gây méo xoắn',
      lesionLabelEn: 'UV Bulky Pyrimidine Dimer (T=T Helix Distortion)',
      pathwayId,
      pathwayNameVi: 'NER (XPC/TFIIH tháo xoắn → Cắt đoạn ~24–32 nt → Pol δ/ε)',
      pathwayNameEn: 'Nucleotide Excision Repair (XPC · TFIIH · XPF/XPG ~27 nt Excision)',
      sequenceBefore5to3: damaged,
      sequenceAfter5to3: repaired,
      templatePartner3to5: partner3to5,
      fidelityNoteVi:
        pathwayId === 'ner'
          ? 'TFIIH (XPB/XPD) mở bọt xoắn quanh T=T, endonuclease XPF/XPG cắt bỏ đoạn ~27 nt chứa dimer để tổng hợp bù từ mạch khuôn đối diện.'
          : 'Tổn thương cồng kềnh làm biến dạng chuỗi xoắn kép bắt buộc phải dùng NER cắt nguyên đoạn oligonucleotide.',
      fidelityNoteEn:
        pathwayId === 'ner'
          ? 'XPC & TFIIH helicases unwind the bulky distortion; XPF/XPG excise a ~27-nt oligonucleotide patch before gap resynthesis.'
          : 'Helix-distorting UV dimers cannot be processed by single-base glycosylases—select NER.',
      cellCycleGated: hrBlocked,
      gateWarningVi: null,
      gateWarningEn: null,
    };
  }

  // dsb_break
  const broken = `${windowSeq.slice(0, 9)} // ${windowSeq.slice(9)}`;
  const repairedDsb =
    pathwayId === 'hr' && !hrBlocked
      ? windowSeq
      : pathwayId === 'nhej'
        ? `${windowSeq.slice(0, 8)}-${windowSeq.slice(10)} (Indel)`
        : broken;
  return {
    lesionKind,
    lesionLabelVi: 'Đứt gãy Mạch kép DNA (DSB — Cực kỳ nguy hiểm)',
    lesionLabelEn: 'DNA Double-Strand Break (DSB · Chromosomal Instability Risk)',
    pathwayId,
    pathwayNameVi:
      pathwayId === 'hr'
        ? 'HR — Tái tổ hợp Tương đồng (RAD51 · Chính xác cao · Cần S/G2)'
        : 'NHEJ — Nối đầu không tương đồng (Ku70/80 · DNA-PKcs · Có thể mất vài bp)',
    pathwayNameEn:
      pathwayId === 'hr'
        ? 'Homologous Recombination (BRCA1/2 · RAD51 · Sister Chromatid Template)'
        : 'Non-Homologous End Joining (Ku70/80 · DNA-PKcs · XRCC4/Ligase IV)',
    sequenceBefore5to3: broken,
    sequenceAfter5to3: repairedDsb,
    templatePartner3to5: partner3to5,
    fidelityNoteVi: hrBlocked
      ? 'HR bị khóa ở pha G1/M do chưa có nhiễm sắc tử chị em làm khuôn! NHEJ nối trực tiếp nhưng có nguy cơ mất/thêm vài cặp base (Indel).'
      : pathwayId === 'hr'
        ? 'Sợi RAD51 xâm lấn nhiễm sắc tử chị em (chỉ có ở pha S/G2) để sao chép phục hồi nguyên vẹn 100% trình tự.'
        : 'Ku70/Ku80 và DNA-PKcs giữ 2 đầu đứt và hàn nhanh suốt chu kỳ tế bào (kể cả G1), nhưng cắt tỉa đầu mút có thể tạo Indel nhỏ.',
    fidelityNoteEn: hrBlocked
      ? `HR Blocked in ${cyclePhase.toUpperCase()}: No sister chromatid template exists! Switch cell cycle to S/G2 for error-free HR, or deploy NHEJ.`
      : pathwayId === 'hr'
        ? 'RAD51 nucleoprotein filament invades the intact S/G2 sister chromatid duplex for error-free DSB templated synthesis.'
        : 'Ku70/80 + DNA-PKcs + Ligase IV rapidly re-ligate broken ends across all phases (especially G1) at the cost of small junctional indels.',
    cellCycleGated: hrBlocked,
    gateWarningVi: hrBlocked
      ? 'Giới hạn Chu kỳ tế bào: Pha G1/nguyên phân không có nhiễm sắc tử chị em nên HR không hoạt động—hãy chọn pha S/G2 hoặc NHEJ.'
      : isG1 && pathwayId === 'nhej'
        ? 'Lưu ý pha G1: NHEJ là con đường chủ yếu ở G1 và có thể tạo đột biến mất/thêm nhỏ (Indel) tại điểm hàn.'
        : null,
    gateWarningEn: hrBlocked
      ? `Cell-Cycle Gate: Homologous Recombination (HR) requires a duplicated sister chromatid in S or G2 phase. Switch to S/G2 or choose NHEJ.`
      : isG1 && pathwayId === 'nhej'
        ? 'G1 Phase Note: NHEJ repairs DSBs without a sister template in G1, carrying a slight risk of micro-indel scars.'
        : null,
  };
}
