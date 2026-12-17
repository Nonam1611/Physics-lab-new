import { computeGeneState } from './bioEngine';
import type {
  CrisprRepairMode,
  CrisprSimulationResult,
  CustomGeneRecord,
  DetectedOrfSpan,
  DigestedFragment,
  GelBandSpec,
  GelLaneSpec,
  NucleicAcidKind,
  PamTargetSite,
  PcrCycleRow,
  PcrSimulationResult,
  RestrictionCutSite,
  RestrictionEnzymeId,
  SequenceCompilationResult,
  GeneDefinition,
  GeneRegionSpan,
} from './types';

export const RESTRICTION_ENZYME_LIBRARY: Record<
  RestrictionEnzymeId,
  { recognitionSeq: string; cutOffset: number; overhangNote: string }
> = {
  EcoRI: { recognitionSeq: 'GAATTC', cutOffset: 1, overhangNote: "5'-AATT sticky" },
  BamHI: { recognitionSeq: 'GGATCC', cutOffset: 1, overhangNote: "5'-GATC sticky" },
  HindIII: { recognitionSeq: 'AAGCTT', cutOffset: 1, overhangNote: "5'-AGCT sticky" },
  PstI: { recognitionSeq: 'CTGCAG', cutOffset: 5, overhangNote: "3'-TGCA sticky" },
  SalI: { recognitionSeq: 'GTCGAC', cutOffset: 1, overhangNote: "5'-TCGA sticky" },
  NotI: { recognitionSeq: 'GCGGCCGC', cutOffset: 2, overhangNote: "5'-GGCC sticky" },
};

export const STANDARD_DNA_LADDER_BP = [3000, 2000, 1500, 1000, 750, 500, 300, 200, 100] as const;

export function reverseComplementDna(seq: string): string {
  const map: Record<string, string> = { A: 'T', T: 'A', U: 'A', G: 'C', C: 'G' };
  let out = '';
  for (let i = seq.length - 1; i >= 0; i--) {
    out += map[seq[i]] ?? 'N';
  }
  return out;
}

export function computeGcPercent(seq: string): number {
  if (!seq.length) return 0;
  let gc = 0;
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] === 'G' || seq[i] === 'C') gc++;
  }
  return Number(((gc / seq.length) * 100).toFixed(1));
}

export function computeMeltingTempC(seq: string): number {
  if (!seq.length) return 0;
  let at = 0;
  let gc = 0;
  for (let i = 0; i < seq.length; i++) {
    const ch = seq[i];
    if (ch === 'G' || ch === 'C') gc++;
    else at++;
  }
  if (seq.length <= 13) {
    return Number((2 * at + 4 * gc).toFixed(1));
  }
  const tm = 64.9 + (41 * (gc - 16.4)) / seq.length;
  return Number(Math.max(15, Math.min(96, tm)).toFixed(1));
}

export function findAllOrfs(seq5to3: string, acidKind: NucleicAcidKind): DetectedOrfSpan[] {
  const startCodon = acidKind === 'RNA' ? 'AUG' : 'ATG';
  const stops = acidKind === 'RNA' ? new Set(['UAA', 'UAG', 'UGA']) : new Set(['TAA', 'TAG', 'TGA']);
  const orfs: DetectedOrfSpan[] = [];

  for (let frameIdx = 0; frameIdx < 3; frameIdx++) {
    let i = frameIdx;
    while (i + 2 < seq5to3.length) {
      const codon = seq5to3.slice(i, i + 3);
      if (codon === startCodon) {
        let j = i + 3;
        let foundStop = false;
        while (j + 2 < seq5to3.length) {
          const nextCodon = seq5to3.slice(j, j + 3);
          if (stops.has(nextCodon)) {
            foundStop = true;
            orfs.push({
              frame: (frameIdx + 1) as 1 | 2 | 3,
              startIdx: i,
              stopIdx: j,
              endIdx: j + 2,
              hasValidStop: true,
              lengthNt: j + 3 - i,
              aminoAcidCount: (j - i) / 3,
            });
            i = j + 3;
            break;
          }
          j += 3;
        }
        if (!foundStop) {
          const alignedEnd = i + Math.floor((seq5to3.length - i) / 3) * 3 - 1;
          const lengthNt = Math.max(3, alignedEnd - i + 1);
          if (lengthNt >= 6) {
            orfs.push({
              frame: (frameIdx + 1) as 1 | 2 | 3,
              startIdx: i,
              stopIdx: alignedEnd - 2,
              endIdx: alignedEnd,
              hasValidStop: false,
              lengthNt,
              aminoAcidCount: Math.floor(lengthNt / 3),
            });
          }
          break;
        }
      } else {
        i += 3;
      }
    }
  }

  return orfs.sort((a, b) => {
    if (a.hasValidStop !== b.hasValidStop) return a.hasValidStop ? -1 : 1;
    return b.lengthNt - a.lengthNt;
  });
}

export function scanRestrictionSites(
  seqDna: string,
  enzymes: RestrictionEnzymeId[] = ['EcoRI', 'BamHI', 'HindIII', 'PstI', 'SalI', 'NotI']
): RestrictionCutSite[] {
  const normalized = seqDna.toUpperCase().replace(/U/g, 'T');
  const cuts: RestrictionCutSite[] = [];
  for (const enz of enzymes) {
    const spec = RESTRICTION_ENZYME_LIBRARY[enz];
    if (!spec) continue;
    let from = 0;
    while (from <= normalized.length - spec.recognitionSeq.length) {
      const idx = normalized.indexOf(spec.recognitionSeq, from);
      if (idx === -1) break;
      cuts.push({
        enzymeId: enz,
        recognitionSeq: spec.recognitionSeq,
        overhangNote: spec.overhangNote,
        matchStartIdx: idx,
        cutTopIdx: idx + spec.cutOffset,
      });
      from = idx + 1;
    }
  }
  return cuts.sort((a, b) => a.cutTopIdx - b.cutTopIdx);
}

export function digestDnaLinear(
  seqDna: string,
  selectedEnzymes: RestrictionEnzymeId[]
): { sites: RestrictionCutSite[]; fragments: DigestedFragment[] } {
  const normalized = seqDna.toUpperCase().replace(/U/g, 'T');
  const sites = scanRestrictionSites(normalized, selectedEnzymes);
  if (sites.length === 0) {
    return {
      sites: [],
      fragments: [
        {
          index: 1,
          startBp: 0,
          endBp: normalized.length,
          lengthBp: normalized.length,
          leftEndLabel: "5'-uncut",
          rightEndLabel: "3'-uncut",
          sequencePreview: `${normalized.slice(0, 14)}…${normalized.slice(-8)}`,
        },
      ],
    };
  }

  const boundaries: Array<{ pos: number; label: string }> = [
    { pos: 0, label: "5'-end" },
    ...sites.map((s) => ({ pos: s.cutTopIdx, label: `${s.enzymeId} (${s.overhangNote})` })),
    { pos: normalized.length, label: "3'-end" },
  ];

  const fragments: DigestedFragment[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const startBp = boundaries[i].pos;
    const endBp = boundaries[i + 1].pos;
    if (endBp <= startBp) continue;
    const fragSeq = normalized.slice(startBp, endBp);
    fragments.push({
      index: fragments.length + 1,
      startBp,
      endBp,
      lengthBp: endBp - startBp,
      leftEndLabel: boundaries[i].label,
      rightEndLabel: boundaries[i + 1].label,
      sequencePreview:
        fragSeq.length <= 24 ? fragSeq : `${fragSeq.slice(0, 12)}…${fragSeq.slice(-8)}`,
    });
  }
  return { sites, fragments };
}

export function scanPamSites(seqInput: string): PamTargetSite[] {
  const seq = seqInput.toUpperCase().replace(/U/g, 'T');
  const sites: PamTargetSite[] = [];

  // + strand: 5'-[20nt spacer]-[NGG]-3'
  for (let pamStart = 20; pamStart <= seq.length - 3; pamStart++) {
    if (seq[pamStart + 1] === 'G' && seq[pamStart + 2] === 'G') {
      const spacerStartIdx = pamStart - 20;
      const spacer20 = seq.slice(spacerStartIdx, pamStart);
      sites.push({
        id: `pam_plus_${pamStart}`,
        strand: '+',
        pamStartIdx: pamStart,
        pamSeq: seq.slice(pamStart, pamStart + 3),
        spacerStartIdx,
        spacer20,
        cutIndex: pamStart - 3,
        gcPercent: computeGcPercent(spacer20),
      });
    }
  }

  // - strand: 5'-[CCN]-[20nt]-3' -> reverse complement spacer
  for (let pamStart = 0; pamStart <= seq.length - 23; pamStart++) {
    if (seq[pamStart] === 'C' && seq[pamStart + 1] === 'C') {
      const spacerStartIdx = pamStart + 3;
      const target20 = seq.slice(spacerStartIdx, spacerStartIdx + 20);
      const spacer20 = reverseComplementDna(target20);
      sites.push({
        id: `pam_minus_${pamStart}`,
        strand: '-',
        pamStartIdx: pamStart,
        pamSeq: reverseComplementDna(seq.slice(pamStart, pamStart + 3)),
        spacerStartIdx,
        spacer20,
        cutIndex: pamStart + 6,
        gcPercent: computeGcPercent(spacer20),
      });
    }
  }

  return sites.sort((a, b) => a.cutIndex - b.cutIndex);
}

function buildRegionsForSequence(
  seq: string,
  acidKind: NucleicAcidKind,
  detectedOrf: DetectedOrfSpan | null
): GeneRegionSpan[] {
  const regions: GeneRegionSpan[] = [];
  if (detectedOrf) {
    if (detectedOrf.startIdx > 0) {
      if (detectedOrf.startIdx >= 8 && acidKind === 'DNA') {
        const promEnd = Math.min(5, detectedOrf.startIdx - 2);
        regions.push({
          role: 'promoter',
          labelVi: 'Vùng Promoter / Điều hòa đầu 5’',
          labelEn: "5' Regulatory / Promoter Region",
          startIdx: 0,
          endIdx: promEnd,
          color: '#F59E0B',
          noteVi: 'Định vị điểm khởi đầu phiên mã cho RNA Polymerase.',
          noteEn: 'Upstream motif guiding RNA Polymerase binding.',
        });
        if (promEnd + 1 < detectedOrf.startIdx) {
          regions.push({
            role: 'utr5',
            labelVi: '5’-UTR (Trước mã mở đầu)',
            labelEn: "5'-UTR Leader",
            startIdx: promEnd + 1,
            endIdx: detectedOrf.startIdx - 1,
            color: '#38BDF8',
            noteVi: 'Vùng dẫn đầu trước codon mở đầu.',
            noteEn: 'Untranslated leader upstream of start codon.',
          });
        }
      } else {
        regions.push({
          role: 'utr5',
          labelVi: '5’-UTR (Trước mã mở đầu)',
          labelEn: "5'-UTR Leader",
          startIdx: 0,
          endIdx: detectedOrf.startIdx - 1,
          color: '#38BDF8',
          noteVi: 'Đoạn dẫn đầu 5’ trước bộ ba mở đầu.',
          noteEn: 'Leader sequence preceding start codon.',
        });
      }
    }

    regions.push({
      role: 'start_codon',
      labelVi: acidKind === 'RNA' ? 'Codon mở đầu AUG' : 'Codon mở đầu ATG (→ AUG)',
      labelEn: acidKind === 'RNA' ? 'Start Codon AUG' : 'Start Codon ATG (→ AUG)',
      startIdx: detectedOrf.startIdx,
      endIdx: detectedOrf.startIdx + 2,
      color: '#10B981',
      noteVi: 'Mã hóa Methionine mở đầu chuỗi polypeptide.',
      noteEn: 'Initiates translation with Methionine.',
    });

    const cdsEnd = detectedOrf.hasValidStop ? detectedOrf.stopIdx - 1 : detectedOrf.endIdx;
    if (cdsEnd >= detectedOrf.startIdx + 3) {
      regions.push({
        role: 'cds',
        labelVi: 'Vùng mã hóa (ORF / CDS)',
        labelEn: 'Coding Sequence (ORF)',
        startIdx: detectedOrf.startIdx + 3,
        endIdx: cdsEnd,
        color: '#22D3EE',
        noteVi: `Khung đọc ${detectedOrf.frame} gồm ${detectedOrf.aminoAcidCount} bộ ba mã hóa.`,
        noteEn: `Reading frame ${detectedOrf.frame} spanning ${detectedOrf.aminoAcidCount} codons.`,
      });
    }

    if (detectedOrf.hasValidStop) {
      regions.push({
        role: 'stop_codon',
        labelVi: 'Codon kết thúc (Stop)',
        labelEn: 'Stop Codon',
        startIdx: detectedOrf.stopIdx,
        endIdx: detectedOrf.stopIdx + 2,
        color: '#FB7185',
        noteVi: 'Tín hiệu giải phóng chuỗi polypeptide tại ribosome.',
        noteEn: 'Terminates ribosome translation.',
      });
    }

    if (detectedOrf.endIdx + 1 < seq.length) {
      regions.push({
        role: 'terminator',
        labelVi: 'Đoạn kết thúc 3’ (Terminator / 3’-UTR)',
        labelEn: "3' Flanking / Terminator",
        startIdx: detectedOrf.endIdx + 1,
        endIdx: seq.length - 1,
        color: '#A78BFA',
        noteVi: 'Kết thúc phiên mã ở đầu 3’.',
        noteEn: 'Transcript termination flanking region.',
      });
    }
  } else {
    regions.push({
      role: 'rna_coding',
      labelVi: 'Trình tự RNA / DNA không chứa ORF chuẩn',
      labelEn: 'Non-Coding / Regulatory Sequence',
      startIdx: 0,
      endIdx: seq.length - 1,
      color: '#34D399',
      noteVi: 'Không phát hiện bộ ba mở đầu ATG/AUG chuẩn; xử lý như trình tự RNA chức năng.',
      noteEn: 'No standard ATG/AUG start codon detected; treated as functional non-coding sequence.',
    });
  }
  return regions;
}

export function compileCustomSequenceToGene(
  rawInput: string,
  options?: {
    id?: string;
    symbol?: string;
    nameVi?: string;
    nameEn?: string;
    acidKind?: 'auto' | NucleicAcidKind;
  }
): SequenceCompilationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let fastaHeader: string | null = null;
  let bodyLines = lines;
  if (lines.length > 0 && lines[0].startsWith('>')) {
    fastaHeader = lines[0].slice(1).trim();
    bodyLines = lines.slice(1);
  }

  const cleaned = bodyLines
    .join('')
    .toUpperCase()
    .replace(/5['’]/g, '')
    .replace(/3['’]/g, '')
    .replace(/[\s\-—_/0-9]/g, '');

  if (!cleaned) {
    return {
      valid: false,
      errors: ['Vui lòng nhập trình tự nucleotide hợp lệ (A, T, G, C hoặc U).'],
      warnings: [],
      fastaHeader,
      acidKind: 'DNA',
      normalizedSeq5to3: '',
      gcPercent: 0,
      tmCelsius: 0,
      molecularWeightDa: 0,
      detectedOrf: null,
      allOrfs: [],
      restrictionSites: [],
      pamSites: [],
      geneDefinition: null,
    };
  }

  const invalidChars = Array.from(new Set(cleaned.replace(/[ATGCU]/g, '').split('')));
  if (invalidChars.length > 0) {
    errors.push(
      `Ký tự không hợp lệ trong chuỗi: ${invalidChars.join(', ')}. Chỉ hỗ trợ A, T, G, C, U.`
    );
  }
  if (cleaned.length < 18) {
    errors.push(`Trình tự quá ngắn (${cleaned.length} nt). Cần ít nhất 18 nucleotide để dựng xoắn 3D.`);
  }
  if (cleaned.length > 6000) {
    errors.push(`Trình tự vượt quá giới hạn trình duyệt (${cleaned.length} > 6000 nt).`);
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      fastaHeader,
      acidKind: 'DNA',
      normalizedSeq5to3: cleaned,
      gcPercent: 0,
      tmCelsius: 0,
      molecularWeightDa: 0,
      detectedOrf: null,
      allOrfs: [],
      restrictionSites: [],
      pamSites: [],
      geneDefinition: null,
    };
  }

  const hasU = cleaned.includes('U');
  const hasT = cleaned.includes('T');
  let acidKind: NucleicAcidKind;
  if (options?.acidKind && options.acidKind !== 'auto') {
    acidKind = options.acidKind;
  } else {
    acidKind = hasU && !hasT ? 'RNA' : 'DNA';
  }

  if (hasU && hasT) {
    warnings.push(
      acidKind === 'DNA'
        ? 'Chuỗi vừa có T và U: đã chuẩn hóa U → T cho mạch DNA.'
        : 'Chuỗi vừa có T và U: đã chuẩn hóa T → U cho mạch RNA.'
    );
  }

  const normalizedSeq5to3 =
    acidKind === 'DNA' ? cleaned.replace(/U/g, 'T') : cleaned.replace(/T/g, 'U');

  const gcPercent = computeGcPercent(normalizedSeq5to3);
  const tmCelsius = computeMeltingTempC(normalizedSeq5to3);
  const molecularWeightDa =
    acidKind === 'DNA' ? normalizedSeq5to3.length * 650 : normalizedSeq5to3.length * 330;

  const allOrfs = findAllOrfs(normalizedSeq5to3, acidKind);
  const detectedOrf = allOrfs[0] ?? null;
  if (!detectedOrf) {
    warnings.push(
      'Không phát hiện bộ ba mở đầu ATG/AUG: hệ thống xử lý như gene RNA chức năng (không dịch mã).'
    );
  } else if (!detectedOrf.hasValidStop) {
    warnings.push('ORF mở đầu bằng ATG/AUG nhưng chưa có bộ ba kết thúc (TAA/TAG/TGA).');
  }

  const dnaForScan = normalizedSeq5to3.replace(/U/g, 'T');
  const restrictionSites = acidKind === 'DNA' ? scanRestrictionSites(dnaForScan) : [];
  const pamSites = acidKind === 'DNA' ? scanPamSites(dnaForScan) : [];

  const symbol =
    (options?.symbol?.trim() || fastaHeader?.split(/\s+/)[0] || 'custom_gene').slice(0, 20);
  const id = options?.id || `custom_${symbol.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_${Date.now()}`;
  const regions = buildRegionsForSequence(normalizedSeq5to3, acidKind, detectedOrf);

  const geneDefinition: GeneDefinition = {
    id,
    symbol,
    nameVi: options?.nameVi?.trim() || `Gene tùy chỉnh ${symbol}`,
    nameEn: options?.nameEn?.trim() || `Custom Gene ${symbol}`,
    organismId: acidKind === 'RNA' ? 'enveloped_ssrna' : 'ecoli',
    category: detectedOrf ? 'protein_coding' : 'functional_rna',
    strand: '+',
    genomeStartBp: 1,
    genomeEndBp: normalizedSeq5to3.length,
    sequence5to3: normalizedSeq5to3,
    acidKind,
    regions,
    productNameVi: detectedOrf
      ? `Chuỗi Polypeptide ${symbol} (${detectedOrf.aminoAcidCount} aa)`
      : `Bản sao RNA ${symbol} (${normalizedSeq5to3.length} nt)`,
    productNameEn: detectedOrf
      ? `${symbol} Polypeptide (${detectedOrf.aminoAcidCount} aa)`
      : `${symbol} Functional RNA (${normalizedSeq5to3.length} nt)`,
    molecularFunctionVi: detectedOrf
      ? `Biểu hiện protein từ trình tự người dùng nhập (${normalizedSeq5to3.length} nt, GC ${gcPercent}%).`
      : `Trình tự RNA/DNA điều hòa do người dùng biên dịch (${normalizedSeq5to3.length} nt).`,
    molecularFunctionEn: detectedOrf
      ? `Custom user-compiled protein-coding sequence (${normalizedSeq5to3.length} nt, GC ${gcPercent}%).`
      : `Custom non-coding RNA/DNA sequence (${normalizedSeq5to3.length} nt).`,
    cellularRoleVi: 'Mô phỏng sinh học phân tử tùy biến trong Biology Lab.',
    cellularRoleEn: 'User-authored molecular engineering construct.',
    interactionNotesVi: `Chứa ${pamSites.length} vị trí PAM NGG (CRISPR) và ${restrictionSites.length} điểm cắt enzyme giới hạn.`,
    interactionNotesEn: `Contains ${pamSites.length} CRISPR NGG PAMs and ${restrictionSites.length} restriction cut sites.`,
  };

  return {
    valid: true,
    errors,
    warnings,
    fastaHeader,
    acidKind,
    normalizedSeq5to3,
    gcPercent,
    tmCelsius,
    molecularWeightDa,
    detectedOrf,
    allOrfs,
    restrictionSites,
    pamSites,
    geneDefinition,
  };
}

export function simulateCrisprEdit(params: {
  sourceGene: GeneDefinition;
  pamSite: PamTargetSite;
  gRNAInput20: string;
  repairMode: CrisprRepairMode;
  indelBases?: string;
  deleteCount?: number;
  customGenes?: GeneDefinition[];
}): CrisprSimulationResult {
  const { sourceGene, pamSite, gRNAInput20, repairMode, customGenes } = params;
  if (sourceGene.acidKind !== 'DNA') {
    return {
      valid: false,
      error: 'SpCas9 chuẩn yêu cầu mục tiêu DNA mạch kép (dsDNA) chứa PAM 5’-NGG-3’.',
      targetGeneSymbol: sourceGene.symbol,
      pamSite: null,
      gRNA20: '',
      mismatchCount: 0,
      mismatchedPositions: [],
      cleavageEfficiencyPct: 0,
      repairMode,
      indelBases: '',
      sequenceBefore: sourceGene.sequence5to3,
      sequenceAfter: sourceGene.sequence5to3,
      proteinBefore: '',
      proteinAfter: '',
      impactKind: 'no_cleavage',
      impactSummaryVi: 'Không hỗ trợ cắt trực tiếp trên bộ gene ssRNA.',
      impactSummaryEn: 'SpCas9 requires dsDNA target.',
      editedRecord: null,
    };
  }

  const normalizedGuide = gRNAInput20
    .toUpperCase()
    .replace(/[^ATGCU]/g, '')
    .replace(/U/g, 'T')
    .slice(0, 20);

  if (normalizedGuide.length !== 20) {
    return {
      valid: false,
      error: `Trình tự gRNA spacer phải dài đúng 20 nt (hiện có ${normalizedGuide.length} nt).`,
      targetGeneSymbol: sourceGene.symbol,
      pamSite,
      gRNA20: normalizedGuide,
      mismatchCount: 20,
      mismatchedPositions: [],
      cleavageEfficiencyPct: 0,
      repairMode,
      indelBases: '',
      sequenceBefore: sourceGene.sequence5to3,
      sequenceAfter: sourceGene.sequence5to3,
      proteinBefore: '',
      proteinAfter: '',
      impactKind: 'no_cleavage',
      impactSummaryVi: 'Độ dài gRNA chưa đủ 20 nt.',
      impactSummaryEn: 'gRNA must be 20 nt.',
      editedRecord: null,
    };
  }

  const mismatchedPositions: number[] = [];
  for (let i = 0; i < 20; i++) {
    if (normalizedGuide[i] !== pamSite.spacer20[i]) {
      mismatchedPositions.push(i);
    }
  }
  const mismatchCount = mismatchedPositions.length;
  // Seed region (positions 12..19 adjacent to PAM) penalizes cleavage efficiency sharply
  let penalty = 0;
  for (const pos of mismatchedPositions) {
    penalty += pos >= 12 ? 32 : 12;
  }
  const cleavageEfficiencyPct = mismatchCount > 5 ? 0 : Math.max(0, 100 - penalty);

  const beforeState = computeGeneState(sourceGene.organismId, sourceGene.id, null, [
    ...(customGenes ?? []),
    sourceGene,
  ]);
  const proteinBefore = beforeState.polypeptide.map((p) => p.aminoAcidCode1).join('');

  if (cleavageEfficiencyPct === 0) {
    return {
      valid: true,
      targetGeneSymbol: sourceGene.symbol,
      pamSite,
      gRNA20: normalizedGuide.replace(/T/g, 'U'),
      mismatchCount,
      mismatchedPositions,
      cleavageEfficiencyPct: 0,
      repairMode,
      indelBases: '',
      sequenceBefore: sourceGene.sequence5to3,
      sequenceAfter: sourceGene.sequence5to3,
      proteinBefore,
      proteinAfter: proteinBefore,
      impactKind: 'no_cleavage',
      impactSummaryVi: `Có ${mismatchCount} vị trí lệch cặp (mismatch): phức hệ Cas9-gRNA không cắt được DNA mục tiêu.`,
      impactSummaryEn: `${mismatchCount} mismatches abolish Cas9 cleavage; target remains intact.`,
      editedRecord: null,
    };
  }

  const seq = sourceGene.sequence5to3;
  const cut = Math.max(3, Math.min(seq.length - 3, pamSite.cutIndex));
  let seqAfter = seq;
  let indelLabel = '';

  if (repairMode === 'nhej_del') {
    const delCount = Math.max(1, Math.min(6, params.deleteCount ?? 2));
    const delStart = Math.max(0, cut - Math.floor(delCount / 2));
    seqAfter = seq.slice(0, delStart) + seq.slice(delStart + delCount);
    indelLabel = `−${delCount} bp`;
  } else if (repairMode === 'nhej_ins') {
    const insRaw = (params.indelBases ?? 'AT').toUpperCase().replace(/U/g, 'T').replace(/[^ATGC]/g, '');
    const insSeq = insRaw.length > 0 ? insRaw.slice(0, 9) : 'A';
    seqAfter = seq.slice(0, cut) + insSeq + seq.slice(cut);
    indelLabel = `+${insSeq} (${insSeq.length} bp)`;
  } else {
    const donorRaw = (params.indelBases ?? 'GCCACCATGGGT').toUpperCase().replace(/U/g, 'T').replace(/[^ATGC]/g, '');
    const donorSeq = donorRaw.length >= 3 ? donorRaw.slice(0, 36) : 'GCTAGC';
    seqAfter = seq.slice(0, cut) + donorSeq + seq.slice(cut);
    indelLabel = `HDR +${donorSeq}`;
  }

  const compiledAfter = compileCustomSequenceToGene(seqAfter, {
    id: `crispr_${sourceGene.symbol}_${Date.now()}`,
    symbol: `${sourceGene.symbol}_ed`,
    nameVi: `${sourceGene.symbol} (Chỉnh sửa CRISPR ${indelLabel})`,
    nameEn: `${sourceGene.symbol} (CRISPR ${indelLabel})`,
    acidKind: 'DNA',
  });

  const editedGene = compiledAfter.geneDefinition;
  let proteinAfter = '';
  if (editedGene) {
    const afterState = computeGeneState('ecoli', editedGene.id, null, [editedGene]);
    proteinAfter = afterState.polypeptide.map((p) => p.aminoAcidCode1).join('');
  }

  const netDelta = seqAfter.length - seq.length;
  let impactKind: CrisprSimulationResult['impactKind'] = 'inframe_edit';
  let impactSummaryVi = '';
  let impactSummaryEn = '';

  if (repairMode === 'hdr_knockin') {
    impactKind = 'hdr_knockin';
    impactSummaryVi = `Chèn đoạn donor HDR (${indelLabel}) thành công tại vị trí cắt ${cut} bp. Protein mới dài ${proteinAfter.length} aa.`;
    impactSummaryEn = `HDR donor integration (${indelLabel}) completed at DSB ${cut} bp; resulting polypeptide is ${proteinAfter.length} aa.`;
  } else if (Math.abs(netDelta) % 3 !== 0) {
    impactKind = proteinAfter.length < proteinBefore.length ? 'premature_stop' : 'knockout_frameshift';
    impactSummaryVi =
      proteinAfter.length < proteinBefore.length
        ? `NHEJ (${indelLabel}) gây dịch khung đọc và xuất hiện Stop codon sớm (${proteinBefore.length} aa → ${proteinAfter.length} aa, bất hoạt gene).`
        : `NHEJ (${indelLabel}) gây dịch khung đọc toàn bộ đoạn sau vị trí cắt ${cut} bp (${proteinBefore.length} aa → ${proteinAfter.length} aa).`;
    impactSummaryEn =
      proteinAfter.length < proteinBefore.length
        ? `NHEJ (${indelLabel}) triggers frameshift & premature stop (${proteinBefore.length} → ${proteinAfter.length} aa knockout).`
        : `NHEJ (${indelLabel}) induces downstream frameshift (${proteinBefore.length} → ${proteinAfter.length} aa).`;
  } else {
    impactKind = 'inframe_edit';
    impactSummaryVi = `NHEJ (${indelLabel}, bội số của 3) giữ nguyên khung đọc phần còn lại (${proteinBefore.length} → ${proteinAfter.length} aa).`;
    impactSummaryEn = `In-frame NHEJ edit (${indelLabel}) preserves downstream reading frame (${proteinBefore.length} → ${proteinAfter.length} aa).`;
  }

  const editedRecord: CustomGeneRecord | null = editedGene
    ? {
        id: editedGene.id,
        symbol: editedGene.symbol,
        nameVi: editedGene.nameVi,
        nameEn: editedGene.nameEn,
        sourceKind: 'crispr_edited',
        parentGeneId: sourceGene.id,
        editNoteVi: impactSummaryVi,
        editNoteEn: impactSummaryEn,
        createdAt: new Date().toISOString(),
        gene: editedGene,
      }
    : null;

  return {
    valid: true,
    targetGeneSymbol: sourceGene.symbol,
    pamSite,
    gRNA20: normalizedGuide.replace(/T/g, 'U'),
    mismatchCount,
    mismatchedPositions,
    cleavageEfficiencyPct,
    repairMode,
    indelBases: indelLabel,
    sequenceBefore: seq,
    sequenceAfter: seqAfter,
    proteinBefore,
    proteinAfter,
    impactKind,
    impactSummaryVi,
    impactSummaryEn,
    editedRecord,
  };
}

export function pickOptimalPrimers(
  seqInput: string,
  targetStart?: number,
  targetEnd?: number
): { forwardPrimer: string; reversePrimer: string; recommendedTaC: number } {
  const seq = seqInput.toUpperCase().replace(/U/g, 'T');
  const len = seq.length;
  const s = Math.max(0, Math.min(len - 24, targetStart ?? 0));
  const e = Math.max(s + 24, Math.min(len, targetEnd ?? len));
  const primerLen = Math.min(20, Math.max(12, Math.floor((e - s) * 0.25)));
  const forwardPrimer = seq.slice(s, s + primerLen);
  const reversePrimer = reverseComplementDna(seq.slice(e - primerLen, e));
  const tmF = computeMeltingTempC(forwardPrimer);
  const tmR = computeMeltingTempC(reversePrimer);
  const recommendedTaC = Number((Math.min(tmF, tmR) - 3).toFixed(1));
  return { forwardPrimer, reversePrimer, recommendedTaC };
}

export function simulatePcrAmplification(params: {
  templateSeq: string;
  forwardPrimer: string;
  reversePrimer: string;
  annealingTempC: number;
  cycles: number;
}): PcrSimulationResult {
  const seq = params.templateSeq.toUpperCase().replace(/U/g, 'T');
  const fwd = params.forwardPrimer.toUpperCase().replace(/U/g, 'T').replace(/[^ATGC]/g, '');
  const rev = params.reversePrimer.toUpperCase().replace(/U/g, 'T').replace(/[^ATGC]/g, '');
  const cycles = Math.max(1, Math.min(35, Math.round(params.cycles)));

  if (fwd.length < 10 || rev.length < 10) {
    return {
      valid: false,
      error: 'Mỗi mồi (Forward & Reverse) cần dài ít nhất 10 nucleotide.',
      forwardPrimer: fwd,
      reversePrimer: rev,
      tmForwardC: 0,
      tmReverseC: 0,
      recommendedTaC: 55,
      annealingEfficiencyPct: 0,
      nonSpecificRisk: false,
      ampliconStartBp: 0,
      ampliconEndBp: 0,
      ampliconLengthBp: 0,
      ampliconSeq: '',
      cycles,
      cycleRows: [],
    };
  }

  const revBindingTarget = reverseComplementDna(rev);
  const fwdIdx = seq.indexOf(fwd);
  const revIdx = seq.indexOf(revBindingTarget, Math.max(0, fwdIdx + fwd.length));

  if (fwdIdx === -1 || revIdx === -1) {
    return {
      valid: false,
      error:
        fwdIdx === -1 && revIdx === -1
          ? 'Cả mồi xuôi và mồi ngược đều không khớp với trình tự DNA khuôn.'
          : fwdIdx === -1
            ? 'Mồi xuôi (Forward 5’→3’) không tìm thấy vị trí bám trên mạch khuôn.'
            : 'Mồi ngược (Reverse 5’→3’) không khớp đầu 3’ của vùng mục tiêu.',
      forwardPrimer: fwd,
      reversePrimer: rev,
      tmForwardC: computeMeltingTempC(fwd),
      tmReverseC: computeMeltingTempC(rev),
      recommendedTaC: Number((Math.min(computeMeltingTempC(fwd), computeMeltingTempC(rev)) - 3).toFixed(1)),
      annealingEfficiencyPct: 0,
      nonSpecificRisk: false,
      ampliconStartBp: 0,
      ampliconEndBp: 0,
      ampliconLengthBp: 0,
      ampliconSeq: '',
      cycles,
      cycleRows: [],
    };
  }

  const ampliconEndBp = revIdx + revBindingTarget.length;
  const ampliconSeq = seq.slice(fwdIdx, ampliconEndBp);
  const tmForwardC = computeMeltingTempC(fwd);
  const tmReverseC = computeMeltingTempC(rev);
  const minTm = Math.min(tmForwardC, tmReverseC);
  const recommendedTaC = Number((minTm - 3).toFixed(1));

  const deltaTa = params.annealingTempC - recommendedTaC;
  let annealingEfficiencyPct = 98;
  if (deltaTa > 4) {
    annealingEfficiencyPct = Math.max(5, Math.round(98 - (deltaTa - 4) * 14));
  } else if (deltaTa < -10) {
    annealingEfficiencyPct = 82;
  }
  const nonSpecificRisk = params.annealingTempC < minTm - 10;
  const effPerCycle = annealingEfficiencyPct / 100;

  const cycleRows: PcrCycleRow[] = [];
  let effectiveCopies = 1;
  for (let c = 1; c <= cycles; c++) {
    effectiveCopies = effectiveCopies * (1 + effPerCycle);
    const totalDuplexCopies = Math.round(effectiveCopies);
    const intermediateStrands = Math.min(totalDuplexCopies, 2 * c);
    const exactAmpliconCopies = Math.max(0, totalDuplexCopies - intermediateStrands);
    const targetFractionPct =
      totalDuplexCopies > 0
        ? Number(((exactAmpliconCopies / totalDuplexCopies) * 100).toFixed(1))
        : 0;
    cycleRows.push({
      cycle: c,
      totalDuplexCopies,
      intermediateStrands,
      exactAmpliconCopies,
      targetFractionPct,
    });
  }

  return {
    valid: true,
    forwardPrimer: fwd,
    reversePrimer: rev,
    tmForwardC,
    tmReverseC,
    recommendedTaC,
    annealingEfficiencyPct,
    nonSpecificRisk,
    ampliconStartBp: fwdIdx,
    ampliconEndBp,
    ampliconLengthBp: ampliconSeq.length,
    ampliconSeq,
    cycles,
    cycleRows,
  };
}

/**
 * Physical log-linear DNA gel migration calibrated for 100 bp .. 3000+ bp
 * at varying Agarose % (0.7%..2.5%) and Voltage (60V..150V).
 */
export function computeGelMigration(
  lengthBp: number,
  agarosePct = 1.2,
  voltageV = 100
): number {
  const clampedBp = Math.max(20, Math.min(12000, lengthBp));
  const clampedGel = Math.max(0.7, Math.min(2.5, agarosePct));
  const clampedVolt = Math.max(60, Math.min(150, voltageV));

  const logMin = Math.log10(50);
  const logMax = Math.log10(4500);
  const normLog = (Math.log10(clampedBp) - logMin) / (logMax - logMin); // 0 (small) -> 1 (large)

  // Higher agarose % retards mobility, especially for larger fragments
  const sievingFactor = 1 - (clampedGel - 1.0) * (0.14 + 0.14 * normLog);
  const voltageFactor = 0.86 + (clampedVolt / 100) * 0.14;
  const rawRf = (0.94 - normLog * 0.82) * sievingFactor * voltageFactor;
  return Number(Math.max(0.06, Math.min(0.95, rawRf)).toFixed(4));
}

export function buildLadderLane(agarosePct = 1.2, voltageV = 100): GelLaneSpec {
  const bands: GelBandSpec[] = STANDARD_DNA_LADDER_BP.map((bp) => ({
    id: `ladder_${bp}`,
    lengthBp: bp,
    relativeMigration: computeGelMigration(bp, agarosePct, voltageV),
    relativeIntensity: bp === 1000 || bp === 500 ? 1.0 : 0.72,
    label: `${bp} bp`,
  }));
  return {
    id: 'lane_ladder',
    label: 'Ladder',
    sourceKind: 'ladder',
    bands,
  };
}

export function buildDigestGelLane(
  laneId: string,
  label: string,
  fragments: DigestedFragment[],
  sourceKind: GelLaneSpec['sourceKind'],
  agarosePct = 1.2,
  voltageV = 100
): GelLaneSpec {
  const maxBp = Math.max(1, ...fragments.map((f) => f.lengthBp));
  return {
    id: laneId,
    label,
    sourceKind,
    bands: fragments.map((f, i) => ({
      id: `${laneId}_b${i}_${f.lengthBp}`,
      lengthBp: f.lengthBp,
      relativeMigration: computeGelMigration(f.lengthBp, agarosePct, voltageV),
      relativeIntensity: Math.max(0.42, Math.min(1, 0.4 + 0.6 * (f.lengthBp / maxBp))),
      label: `${f.lengthBp} bp`,
      sequencePreview: f.sequencePreview,
    })),
  };
}
