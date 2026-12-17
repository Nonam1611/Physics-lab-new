import type {
  ChiSquareTrialResult,
  CrossMode,
  CrossRatioEntry,
  CrossSimulationResult,
  DominanceMode,
  GameteFreq,
  HardyWeinbergGenerationRow,
  HardyWeinbergParams,
  InheritanceModeId,
  LinkagePhase,
  PedigreeAnalysisResult,
  PedigreeIndividual,
  PedigreeModeEvaluation,
  PedigreePreset,
  PunnettCell,
} from './types';

function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface CrossPresetSpec {
  id: string;
  mode: CrossMode;
  titleVi: string;
  titleEn: string;
  paternalGenotype: string;
  maternalGenotype: string;
  dominance: DominanceMode;
  linkagePhase: LinkagePhase;
  recombinationFreqPct: number;
  noteVi: string;
  noteEn: string;
}

export const CURATED_CROSS_PRESETS: CrossPresetSpec[] = [
  {
    id: 'mendel_mono',
    mode: 'monohybrid',
    titleVi: 'Mendel F1 × F1 (Đậu hạt vàng Aa × Aa)',
    titleEn: 'Mendel Monohybrid F1 × F1 (Aa × Aa)',
    paternalGenotype: 'Aa',
    maternalGenotype: 'Aa',
    dominance: 'complete',
    linkagePhase: 'cis',
    recombinationFreqPct: 50,
    noteVi: 'Trội hoàn toàn: tỉ lệ kiểu hình chuẩn 3 Trội : 1 Lặn (1 AA : 2 Aa : 1 aa).',
    noteEn: 'Complete dominance: classic 3:1 phenotypic ratio (1 AA : 2 Aa : 1 aa).',
  },
  {
    id: 'incomplete_mirabilis',
    mode: 'monohybrid',
    titleVi: 'Trội không hoàn toàn (Hoa phấn Aa × Aa)',
    titleEn: 'Incomplete Dominance (Four-o-clock Aa × Aa)',
    paternalGenotype: 'Aa',
    maternalGenotype: 'Aa',
    dominance: 'incomplete',
    linkagePhase: 'cis',
    recombinationFreqPct: 50,
    noteVi: 'Dị hợp Aa biểu hiện màu hồng trung gian: tỉ lệ 1 Đỏ : 2 Hồng : 1 Trắng.',
    noteEn: 'Heterozygote Aa produces intermediate pink phenotype: 1 Red : 2 Pink : 1 White.',
  },
  {
    id: 'mendel_dihybrid',
    mode: 'dihybrid',
    titleVi: 'Phân ly độc lập (AaBb × AaBb · f = 50%)',
    titleEn: 'Independent Assortment (AaBb × AaBb · f = 50%)',
    paternalGenotype: 'AaBb',
    maternalGenotype: 'AaBb',
    dominance: 'complete',
    linkagePhase: 'cis',
    recombinationFreqPct: 50,
    noteVi: '2 cặp gene nằm trên 2 NST khác nhau cho tỉ lệ kiểu hình 9 : 3 : 3 : 1.',
    noteEn: 'Unlinked loci assort independently giving 9 : 3 : 3 : 1 phenotypic distribution.',
  },
  {
    id: 'morgan_linkage',
    mode: 'dihybrid',
    titleVi: 'Hoán vị gene Morgan (AB/ab × ab/ab · f = 17%)',
    titleEn: 'Morgan Linkage & Crossover (AB/ab × aabb · f = 17%)',
    paternalGenotype: 'AaBb',
    maternalGenotype: 'aabb',
    dominance: 'complete',
    linkagePhase: 'cis',
    recombinationFreqPct: 17,
    noteVi: 'Liên kết trên cùng 1 NST với tần số hoán vị 17% tạo 41.5% AB : 41.5% ab : 8.5% Ab : 8.5% aB.',
    noteEn: '17% recombination yields 41.5% each parental and 8.5% each recombinant class.',
  },
  {
    id: 'xlinked_carrier',
    mode: 'sex_linked',
    titleVi: 'Liên kết giới tính X (XᴬXᵃ × XᴬY)',
    titleEn: 'X-Linked Carrier Mother × Normal Father',
    paternalGenotype: 'XAY',
    maternalGenotype: 'XAXa',
    dominance: 'complete',
    linkagePhase: 'cis',
    recombinationFreqPct: 50,
    noteVi: '50% con trai (XᵃY) mắc tính trạng lặn; 50% con gái mang alen bệnh (XᴬXᵃ).',
    noteEn: '50% of sons express recessive X-linked trait; 50% of daughters are carriers.',
  },
  {
    id: 'abo_codominance',
    mode: 'abo_blood',
    titleVi: 'Nhóm máu ABO (Iᴬi × Iᴮi)',
    titleEn: 'ABO Multiple Alleles (IAi × IBi)',
    paternalGenotype: 'IAi',
    maternalGenotype: 'IBi',
    dominance: 'codominance',
    linkagePhase: 'cis',
    recombinationFreqPct: 50,
    noteVi: 'Cặp bố mẹ nhóm A dị hợp × nhóm B dị hợp sinh đủ cả 4 nhóm máu A, B, AB, O (25% mỗi loại).',
    noteEn: 'Heterozygous A × B parents can have offspring of all 4 blood types (25% each).',
  },
];

function canonicalMonoGenotype(a1: string, a2: string): string {
  return [a1, a2].sort((x, y) => (x === y ? 0 : x === 'A' ? -1 : 1)).join('');
}

function getMonoGametes(genotype: string): GameteFreq[] {
  if (genotype === 'AA') return [{ gamete: 'A', probability: 1 }];
  if (genotype === 'aa') return [{ gamete: 'a', probability: 1 }];
  return [
    { gamete: 'A', probability: 0.5 },
    { gamete: 'a', probability: 0.5 },
  ];
}

function getDihybridGametes(
  genotype: string,
  phase: LinkagePhase,
  recombPct: number
): GameteFreq[] {
  const a1 = genotype[0] || 'A';
  const a2 = genotype[1] || 'a';
  const b1 = genotype[2] || 'B';
  const b2 = genotype[3] || 'b';

  const hetA = a1 !== a2;
  const hetB = b1 !== b2;

  if (!hetA && !hetB) {
    return [{ gamete: `${a1}${b1}`, probability: 1, isRecombinant: false }];
  }
  if (hetA && !hetB) {
    return [
      { gamete: `A${b1}`, probability: 0.5, isRecombinant: false },
      { gamete: `a${b1}`, probability: 0.5, isRecombinant: false },
    ];
  }
  if (!hetA && hetB) {
    return [
      { gamete: `${a1}B`, probability: 0.5, isRecombinant: false },
      { gamete: `${a1}b`, probability: 0.5, isRecombinant: false },
    ];
  }

  // Double heterozygote AaBb
  const r = Math.max(0, Math.min(0.5, recombPct / 100));
  const pParent = (1 - r) / 2;
  const pRecomb = r / 2;

  if (phase === 'cis') {
    return [
      { gamete: 'AB', probability: pParent, isRecombinant: false },
      { gamete: 'ab', probability: pParent, isRecombinant: false },
      { gamete: 'Ab', probability: pRecomb, isRecombinant: r < 0.499 },
      { gamete: 'aB', probability: pRecomb, isRecombinant: r < 0.499 },
    ];
  }
  return [
    { gamete: 'Ab', probability: pParent, isRecombinant: false },
    { gamete: 'aB', probability: pParent, isRecombinant: false },
    { gamete: 'AB', probability: pRecomb, isRecombinant: r < 0.499 },
    { gamete: 'ab', probability: pRecomb, isRecombinant: r < 0.499 },
  ];
}

function getSexLinkedGametes(genotype: string, isMale: boolean): GameteFreq[] {
  if (isMale) {
    const xAllele = genotype.startsWith('Xa') ? 'Xa' : 'XA';
    return [
      { gamete: xAllele, probability: 0.5 },
      { gamete: 'Y', probability: 0.5 },
    ];
  }
  if (genotype === 'XAXA') return [{ gamete: 'XA', probability: 1 }];
  if (genotype === 'XaXa') return [{ gamete: 'Xa', probability: 1 }];
  return [
    { gamete: 'XA', probability: 0.5 },
    { gamete: 'Xa', probability: 0.5 },
  ];
}

function parseAboAlleles(genotype: string): [string, string] {
  const validMap: Record<string, [string, string]> = {
    IAIA: ['IA', 'IA'],
    IAi: ['IA', 'i'],
    IBIB: ['IB', 'IB'],
    IBi: ['IB', 'i'],
    IAIB: ['IA', 'IB'],
    ii: ['i', 'i'],
  };
  return validMap[genotype] ?? ['IA', 'i'];
}

function getAboGametes(genotype: string): GameteFreq[] {
  const [al1, al2] = parseAboAlleles(genotype);
  if (al1 === al2) return [{ gamete: al1, probability: 1 }];
  return [
    { gamete: al1, probability: 0.5 },
    { gamete: al2, probability: 0.5 },
  ];
}

function canonicalAboGenotype(g1: string, g2: string): string {
  const order: Record<string, number> = { IA: 0, IB: 1, i: 2 };
  return [g1, g2].sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9)).join('');
}

function aggregateRatios(
  entries: Array<{ key: string; labelVi: string; labelEn: string; prob: number; color: string }>
): CrossRatioEntry[] {
  const map = new Map<string, CrossRatioEntry>();
  for (const item of entries) {
    const existing = map.get(item.key);
    if (existing) {
      existing.probability += item.prob;
      existing.percent = Number((existing.probability * 100).toFixed(1));
      existing.ratioOutOf16 = Number((existing.probability * 16).toFixed(2));
    } else {
      map.set(item.key, {
        key: item.key,
        labelVi: item.labelVi,
        labelEn: item.labelEn,
        probability: item.prob,
        percent: Number((item.prob * 100).toFixed(1)),
        ratioOutOf16: Number((item.prob * 16).toFixed(2)),
        color: item.color,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.probability - a.probability);
}

export function simulateGeneticCross(params: {
  mode: CrossMode;
  paternalGenotype: string;
  maternalGenotype: string;
  dominance?: DominanceMode;
  linkagePhase?: LinkagePhase;
  recombinationFreqPct?: number;
}): CrossSimulationResult {
  const {
    mode,
    paternalGenotype,
    maternalGenotype,
    dominance = 'complete',
    linkagePhase = 'cis',
    recombinationFreqPct = 50,
  } = params;

  let paternalGametes: GameteFreq[] = [];
  let maternalGametes: GameteFreq[] = [];

  if (mode === 'monohybrid') {
    paternalGametes = getMonoGametes(paternalGenotype);
    maternalGametes = getMonoGametes(maternalGenotype);
  } else if (mode === 'dihybrid') {
    paternalGametes = getDihybridGametes(paternalGenotype, linkagePhase, recombinationFreqPct);
    maternalGametes = getDihybridGametes(maternalGenotype, linkagePhase, recombinationFreqPct);
  } else if (mode === 'sex_linked') {
    paternalGametes = getSexLinkedGametes(paternalGenotype, true);
    maternalGametes = getSexLinkedGametes(maternalGenotype, false);
  } else {
    paternalGametes = getAboGametes(paternalGenotype);
    maternalGametes = getAboGametes(maternalGenotype);
  }

  const cells: PunnettCell[] = [];
  const phenEntries: Array<{
    key: string;
    labelVi: string;
    labelEn: string;
    prob: number;
    color: string;
  }> = [];
  const genoEntries: Array<{
    key: string;
    labelVi: string;
    labelEn: string;
    prob: number;
    color: string;
  }> = [];

  maternalGametes.forEach((mg, rIdx) => {
    paternalGametes.forEach((pg, cIdx) => {
      const prob = mg.probability * pg.probability;
      let genotype = '';
      let phenotypeVi = '';
      let phenotypeEn = '';
      let phenotypeKey = '';
      let color = '#10B981';
      let sex: 'M' | 'F' | undefined;

      if (mode === 'monohybrid') {
        genotype = canonicalMonoGenotype(pg.gamete, mg.gamete);
        if (dominance === 'incomplete' && genotype === 'Aa') {
          phenotypeKey = 'intermediate';
          phenotypeVi = 'Trung gian (Aa)';
          phenotypeEn = 'Intermediate (Aa)';
          color = '#F59E0B';
        } else if (dominance === 'codominance' && genotype === 'Aa') {
          phenotypeKey = 'codominant';
          phenotypeVi = 'Đồng trội (Aa)';
          phenotypeEn = 'Codominant (Aa)';
          color = '#22D3EE';
        } else if (genotype.includes('A')) {
          phenotypeKey = 'dominant';
          phenotypeVi = 'Trội (A_)';
          phenotypeEn = 'Dominant (A_)';
          color = '#10B981';
        } else {
          phenotypeKey = 'recessive';
          phenotypeVi = 'Lặn (aa)';
          phenotypeEn = 'Recessive (aa)';
          color = '#FB7185';
        }
      } else if (mode === 'dihybrid') {
        const aPair = canonicalMonoGenotype(pg.gamete[0], mg.gamete[0]);
        const bPair = [pg.gamete[1], mg.gamete[1]]
          .sort((x, y) => (x === y ? 0 : x === 'B' ? -1 : 1))
          .join('');
        genotype = `${aPair}${bPair}`;
        const hasA = aPair.includes('A');
        const hasB = bPair.includes('B');
        if (hasA && hasB) {
          phenotypeKey = 'A_B_';
          phenotypeVi = 'A_B_ (Trội kép)';
          phenotypeEn = 'A_B_ (Double Dominant)';
          color = '#10B981';
        } else if (hasA && !hasB) {
          phenotypeKey = 'A_bb';
          phenotypeVi = 'A_bb (Trội A, Lặn b)';
          phenotypeEn = 'A_bb (Dom A, Rec b)';
          color = '#22D3EE';
        } else if (!hasA && hasB) {
          phenotypeKey = 'aaB_';
          phenotypeVi = 'aaB_ (Lặn a, Trội B)';
          phenotypeEn = 'aaB_ (Rec a, Dom B)';
          color = '#F59E0B';
        } else {
          phenotypeKey = 'aabb';
          phenotypeVi = 'aabb (Lặn kép)';
          phenotypeEn = 'aabb (Double Recessive)';
          color = '#FB7185';
        }
      } else if (mode === 'sex_linked') {
        const hasY = pg.gamete === 'Y' || mg.gamete === 'Y';
        if (hasY) {
          sex = 'M';
          const x = pg.gamete === 'Y' ? mg.gamete : pg.gamete;
          genotype = `${x}Y`;
          if (x === 'XA') {
            phenotypeKey = 'male_normal';
            phenotypeVi = 'Con trai bình thường (XᴬY)';
            phenotypeEn = 'Normal Male (XAY)';
            color = '#10B981';
          } else {
            phenotypeKey = 'male_affected';
            phenotypeVi = 'Con trai mắc tính trạng (XᵃY)';
            phenotypeEn = 'Affected Male (XaY)';
            color = '#FB7185';
          }
        } else {
          sex = 'F';
          const xs = [pg.gamete, mg.gamete].sort((u, v) => (u === v ? 0 : u === 'XA' ? -1 : 1));
          genotype = xs.join('');
          if (genotype === 'XAXA') {
            phenotypeKey = 'female_normal';
            phenotypeVi = 'Con gái bình thường (XᴬXᴬ)';
            phenotypeEn = 'Normal Female (XAXA)';
            color = '#10B981';
          } else if (genotype === 'XAXa') {
            phenotypeKey = 'female_carrier';
            phenotypeVi = 'Con gái mang alen (XᴬXᵃ)';
            phenotypeEn = 'Carrier Female (XAXa)';
            color = '#22D3EE';
          } else {
            phenotypeKey = 'female_affected';
            phenotypeVi = 'Con gái mắc tính trạng (XᵃXᵃ)';
            phenotypeEn = 'Affected Female (XaXa)';
            color = '#FB7185';
          }
        }
      } else {
        genotype = canonicalAboGenotype(pg.gamete, mg.gamete);
        if (genotype === 'IAIA' || genotype === 'IAi') {
          phenotypeKey = 'type_A';
          phenotypeVi = 'Nhóm máu A';
          phenotypeEn = 'Blood Type A';
          color = '#10B981';
        } else if (genotype === 'IBIB' || genotype === 'IBi') {
          phenotypeKey = 'type_B';
          phenotypeVi = 'Nhóm máu B';
          phenotypeEn = 'Blood Type B';
          color = '#22D3EE';
        } else if (genotype === 'IAIB') {
          phenotypeKey = 'type_AB';
          phenotypeVi = 'Nhóm máu AB (Đồng trội)';
          phenotypeEn = 'Blood Type AB (Codominant)';
          color = '#A78BFA';
        } else {
          phenotypeKey = 'type_O';
          phenotypeVi = 'Nhóm máu O';
          phenotypeEn = 'Blood Type O';
          color = '#F59E0B';
        }
      }

      cells.push({
        rowIdx: rIdx,
        colIdx: cIdx,
        paternalGamete: pg.gamete,
        maternalGamete: mg.gamete,
        genotype,
        phenotypeVi,
        phenotypeEn,
        phenotypeKey,
        probability: prob,
        color,
        sex,
      });

      phenEntries.push({
        key: phenotypeKey,
        labelVi: phenotypeVi,
        labelEn: phenotypeEn,
        prob,
        color,
      });

      genoEntries.push({
        key: genotype,
        labelVi: genotype,
        labelEn: genotype,
        prob,
        color,
      });
    });
  });

  return {
    mode,
    paternalGenotype,
    maternalGenotype,
    paternalGametes,
    maternalGametes,
    cells,
    phenotypeRatios: aggregateRatios(phenEntries),
    genotypeRatios: aggregateRatios(genoEntries),
    recombinationFreqPct: mode === 'dihybrid' ? recombinationFreqPct : 50,
  };
}

const CHI_CRITICAL_05: Record<number, number> = {
  1: 3.841,
  2: 5.991,
  3: 7.815,
  4: 9.488,
  5: 11.07,
};

export function runChiSquareOffspringTrial(
  cross: CrossSimulationResult,
  sampleSize: number,
  seed: number
): ChiSquareTrialResult {
  const n = Math.max(10, Math.min(5000, Math.round(sampleSize)));
  const cats = cross.phenotypeRatios.filter((r) => r.probability > 0);
  const counts = new Array(cats.length).fill(0);
  const rng = createSeededRng(seed);

  for (let i = 0; i < n; i++) {
    const u = rng();
    let acc = 0;
    let chosen = cats.length - 1;
    for (let j = 0; j < cats.length; j++) {
      acc += cats[j].probability;
      if (u <= acc) {
        chosen = j;
        break;
      }
    }
    counts[chosen]++;
  }

  let chiSquareValue = 0;
  const rows = cats.map((c, idx) => {
    const expected = Number((c.probability * n).toFixed(2));
    const observed = counts[idx];
    const contrib = expected > 0 ? ((observed - expected) ** 2) / expected : 0;
    chiSquareValue += contrib;
    return {
      key: c.key,
      labelVi: c.labelVi,
      labelEn: c.labelEn,
      observed,
      expected,
      chiContrib: Number(contrib.toFixed(3)),
    };
  });

  const df = Math.max(1, cats.length - 1);
  const criticalValueP05 = CHI_CRITICAL_05[df] ?? 9.488;
  const roundedChi = Number(chiSquareValue.toFixed(3));

  return {
    sampleSize: n,
    degreesOfFreedom: df,
    chiSquareValue: roundedChi,
    criticalValueP05,
    fitsExpectedModel: roundedChi <= criticalValueP05,
    rows,
  };
}

// ============================================================
// PEDIGREE PRESETS & INHERITANCE SOLVER
// ============================================================

export const CURATED_PEDIGREE_PRESETS: PedigreePreset[] = [
  {
    id: 'ped_ar_albinism',
    titleVi: 'Bệnh Bạch tạng / Xơ nang (Lặn NST thường)',
    titleEn: 'Cystic Fibrosis / Albinism (Autosomal Recessive)',
    conditionVi: 'Bố mẹ I-1 & I-2 bình thường nhưng sinh con gái II-2 mắc bệnh.',
    conditionEn: 'Unaffected parents I-1 & I-2 have an affected daughter II-2.',
    expectedMode: 'AR',
    members: [
      { id: 'I-1', label: 'I-1', generation: 1, sex: 'M', status: 'carrier', spouseId: 'I-2' },
      { id: 'I-2', label: 'I-2', generation: 1, sex: 'F', status: 'carrier', spouseId: 'I-1' },
      { id: 'II-1', label: 'II-1', generation: 2, sex: 'M', status: 'normal', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-2', label: 'II-2', generation: 2, sex: 'F', status: 'affected', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-3', label: 'II-3', generation: 2, sex: 'M', status: 'carrier', fatherId: 'I-1', motherId: 'I-2', spouseId: 'II-4' },
      { id: 'II-4', label: 'II-4', generation: 2, sex: 'F', status: 'carrier', spouseId: 'II-3' },
      { id: 'III-1', label: 'III-1', generation: 3, sex: 'M', status: 'affected', fatherId: 'II-3', motherId: 'II-4' },
      { id: 'III-2', label: 'III-2', generation: 3, sex: 'F', status: 'normal', fatherId: 'II-3', motherId: 'II-4' },
    ],
  },
  {
    id: 'ped_ad_huntington',
    titleVi: 'Bệnh Huntington / Tật 6 ngón (Trội NST thường)',
    titleEn: 'Huntington Disease (Autosomal Dominant)',
    conditionVi: 'Bệnh xuất hiện liên tiếp cả 3 thế hệ và truyền từ cha sang con trai (loại trừ XLD).',
    conditionEn: 'Appears in every generation with male-to-male transmission (excludes X-linked).',
    expectedMode: 'AD',
    members: [
      { id: 'I-1', label: 'I-1', generation: 1, sex: 'M', status: 'affected', spouseId: 'I-2' },
      { id: 'I-2', label: 'I-2', generation: 1, sex: 'F', status: 'normal', spouseId: 'I-1' },
      { id: 'II-1', label: 'II-1', generation: 2, sex: 'F', status: 'normal', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-2', label: 'II-2', generation: 2, sex: 'F', status: 'affected', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-3', label: 'II-3', generation: 2, sex: 'M', status: 'affected', fatherId: 'I-1', motherId: 'I-2', spouseId: 'II-4' },
      { id: 'II-4', label: 'II-4', generation: 2, sex: 'F', status: 'normal', spouseId: 'II-3' },
      { id: 'III-1', label: 'III-1', generation: 3, sex: 'M', status: 'affected', fatherId: 'II-3', motherId: 'II-4' },
      { id: 'III-2', label: 'III-2', generation: 3, sex: 'F', status: 'normal', fatherId: 'II-3', motherId: 'II-4' },
    ],
  },
  {
    id: 'ped_xlr_hemophilia',
    titleVi: 'Máu khó đông / Mù màu (Lặn liên kết X)',
    titleEn: 'Hemophilia A (X-Linked Recessive)',
    conditionVi: 'Mẹ lành mang gene (XᴬXᵃ) truyền bệnh chủ yếu cho con trai qua các thế hệ.',
    conditionEn: 'Carrier females transmit the trait predominantly to sons.',
    expectedMode: 'XLR',
    members: [
      { id: 'I-1', label: 'I-1', generation: 1, sex: 'M', status: 'normal', spouseId: 'I-2' },
      { id: 'I-2', label: 'I-2', generation: 1, sex: 'F', status: 'carrier', spouseId: 'I-1' },
      { id: 'II-1', label: 'II-1', generation: 2, sex: 'M', status: 'affected', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-2', label: 'II-2', generation: 2, sex: 'M', status: 'normal', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-3', label: 'II-3', generation: 2, sex: 'F', status: 'carrier', fatherId: 'I-1', motherId: 'I-2', spouseId: 'II-4' },
      { id: 'II-4', label: 'II-4', generation: 2, sex: 'M', status: 'normal', spouseId: 'II-3' },
      { id: 'III-1', label: 'III-1', generation: 3, sex: 'M', status: 'affected', fatherId: 'II-4', motherId: 'II-3' },
      { id: 'III-2', label: 'III-2', generation: 3, sex: 'F', status: 'normal', fatherId: 'II-4', motherId: 'II-3' },
    ],
  },
  {
    id: 'ped_mito_leber',
    titleVi: 'Bệnh thần kinh thị giác Leber (Di truyền Ti thể)',
    titleEn: 'Leber Hereditary Optic Neuropathy (Mitochondrial)',
    conditionVi: 'Mẹ mắc bệnh truyền cho 100% con; cha mắc bệnh không truyền cho bất kỳ con nào.',
    conditionEn: 'Affected mother transmits to all offspring; affected father transmits to none.',
    expectedMode: 'Mitochondrial',
    members: [
      { id: 'I-1', label: 'I-1', generation: 1, sex: 'M', status: 'normal', spouseId: 'I-2' },
      { id: 'I-2', label: 'I-2', generation: 1, sex: 'F', status: 'affected', spouseId: 'I-1' },
      { id: 'II-1', label: 'II-1', generation: 2, sex: 'F', status: 'affected', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-2', label: 'II-2', generation: 2, sex: 'M', status: 'affected', fatherId: 'I-1', motherId: 'I-2' },
      { id: 'II-3', label: 'II-3', generation: 2, sex: 'M', status: 'affected', fatherId: 'I-1', motherId: 'I-2', spouseId: 'II-4' },
      { id: 'II-4', label: 'II-4', generation: 2, sex: 'F', status: 'normal', spouseId: 'II-3' },
      { id: 'III-1', label: 'III-1', generation: 3, sex: 'M', status: 'normal', fatherId: 'II-3', motherId: 'II-4' },
      { id: 'III-2', label: 'III-2', generation: 3, sex: 'F', status: 'normal', fatherId: 'II-3', motherId: 'II-4' },
    ],
  },
];

export function evaluatePedigreeInheritance(members: PedigreeIndividual[]): PedigreeAnalysisResult {
  const byId = new Map(members.map((m) => [m.id, m]));
  const isAffected = (m?: PedigreeIndividual) => m?.status === 'affected';
  const isUnaffected = (m?: PedigreeIndividual) => Boolean(m && m.status !== 'affected');

  const families: Array<{ father: PedigreeIndividual; mother: PedigreeIndividual; children: PedigreeIndividual[] }> = [];
  const childGroups = new Map<string, PedigreeIndividual[]>();

  for (const m of members) {
    if (m.fatherId && m.motherId) {
      const key = `${m.fatherId}__${m.motherId}`;
      const list = childGroups.get(key) ?? [];
      list.push(m);
      childGroups.set(key, list);
    }
  }
  childGroups.forEach((children, key) => {
    const [fid, mid] = key.split('__');
    const father = byId.get(fid);
    const mother = byId.get(mid);
    if (father && mother) {
      families.push({ father, mother, children });
    }
  });

  const evalAD = (): PedigreeModeEvaluation => {
    const rVi: string[] = [];
    const rEn: string[] = [];
    let compat = true;
    let maleToMale = false;
    for (const fam of families) {
      if (isUnaffected(fam.father) && isUnaffected(fam.mother)) {
        const affChild = fam.children.find((c) => isAffected(c));
        if (affChild) {
          compat = false;
          rVi.push(`Bố mẹ (${fam.father.label}, ${fam.mother.label}) bình thường sinh con (${affChild.label}) mắc bệnh → loại trừ Trội NST thường.`);
          rEn.push(`Unaffected parents (${fam.father.label}, ${fam.mother.label}) have affected child ${affChild.label} → excludes Autosomal Dominant.`);
        }
      }
      if (isAffected(fam.father) && fam.children.some((c) => c.sex === 'M' && isAffected(c))) {
        maleToMale = true;
      }
    }
    const gensWithAffected = new Set(members.filter((m) => isAffected(m)).map((m) => m.generation)).size;
    if (compat) {
      if (maleToMale && gensWithAffected >= 3) {
        rVi.push('Bệnh xuất hiện liên tục qua các thế hệ và có truyền trực tiếp từ cha sang con trai → bằng chứng mạnh cho Trội NST thường.');
        rEn.push('Vertical transmission across generations with father-to-son transmission → strong Autosomal Dominant evidence.');
      } else {
        rVi.push('Mọi cá thể mắc bệnh đều có ít nhất một phụ huynh mắc bệnh; phù hợp truyền thẳng trội.');
        rEn.push('Every affected child has at least one affected parent; consistent with vertical dominant transmission.');
      }
    }
    return {
      mode: 'AD',
      nameVi: 'Trội trên NST thường (AD)',
      nameEn: 'Autosomal Dominant (AD)',
      compatible: compat,
      likelihoodScore: compat ? (maleToMale && gensWithAffected >= 3 ? 95 : 84) : 0,
      reasonsVi: rVi,
      reasonsEn: rEn,
    };
  };

  const evalAR = (): PedigreeModeEvaluation => {
    const rVi: string[] = [];
    const rEn: string[] = [];
    let compat = true;
    let skipGenEvidence = false;
    let verticalParentToChild = false;

    for (const fam of families) {
      if (isAffected(fam.father) && isAffected(fam.mother)) {
        const normChild = fam.children.find((c) => isUnaffected(c));
        if (normChild) {
          compat = false;
          rVi.push(`Cả bố mẹ (${fam.father.label}, ${fam.mother.label}) đều mắc bệnh nhưng sinh con bình thường (${normChild.label}) → loại trừ Lặn NST thường.`);
          rEn.push(`Both parents affected (${fam.father.label}, ${fam.mother.label}) yet child ${normChild.label} is unaffected → excludes Autosomal Recessive.`);
        }
      }
      if (isUnaffected(fam.father) && isUnaffected(fam.mother) && fam.children.some((c) => isAffected(c))) {
        skipGenEvidence = true;
      }
      if ((isAffected(fam.father) !== isAffected(fam.mother)) && fam.children.some((c) => isAffected(c))) {
        verticalParentToChild = true;
      }
    }
    if (compat) {
      rVi.push(
        skipGenEvidence
          ? 'Bố mẹ bình thường sinh con mắc bệnh (nhảy thế hệ) → bằng chứng đặc trưng cho Lặn NST thường.'
          : verticalParentToChild
            ? 'Khả dĩ về lý thuyết nhưng kém hợp lý hơn trội vì đòi hỏi người kết hôn từ ngoài vào cũng mang alen lặn.'
            : 'Không có mâu thuẫn với quy luật Lặn trên NST thường.'
      );
      rEn.push(
        skipGenEvidence
          ? 'Unaffected carrier parents produce affected offspring → classic Autosomal Recessive signature.'
          : verticalParentToChild
            ? 'Possible only if unaffected married-in spouses happen to be asymptomatic carriers (less parsimonious than dominant).'
            : 'Consistent with Autosomal Recessive inheritance.'
      );
    }
    return {
      mode: 'AR',
      nameVi: 'Lặn trên NST thường (AR)',
      nameEn: 'Autosomal Recessive (AR)',
      compatible: compat,
      likelihoodScore: compat
        ? skipGenEvidence
          ? members.filter((m) => m.sex === 'M' && isAffected(m)).length >= 2 &&
            members.filter((m) => m.sex === 'F' && isAffected(m)).length === 0
            ? 84
            : 95
          : verticalParentToChild
            ? 52
            : 70
        : 0,
      reasonsVi: rVi,
      reasonsEn: rEn,
    };
  };

  const evalXLD = (): PedigreeModeEvaluation => {
    const rVi: string[] = [];
    const rEn: string[] = [];
    let compat = true;

    for (const fam of families) {
      if (isUnaffected(fam.father) && isUnaffected(fam.mother)) {
        const aff = fam.children.find((c) => isAffected(c));
        if (aff) {
          compat = false;
          rVi.push(`Bố mẹ bình thường sinh con (${aff.label}) mắc bệnh → loại trừ Trội liên kết X.`);
          rEn.push(`Unaffected parents have affected child ${aff.label} → excludes X-Linked Dominant.`);
        }
      }
      if (isAffected(fam.father)) {
        const normDaughter = fam.children.find((c) => c.sex === 'F' && isUnaffected(c));
        if (normDaughter) {
          compat = false;
          rVi.push(`Cha mắc bệnh (${fam.father.label}) nhưng con gái ${normDaughter.label} bình thường → loại trừ Trội liên kết X.`);
          rEn.push(`Affected father (${fam.father.label}) has unaffected daughter ${normDaughter.label} → excludes X-Linked Dominant.`);
        }
        const affSon = fam.children.find((c) => c.sex === 'M' && isAffected(c));
        if (affSon && isUnaffected(fam.mother)) {
          compat = false;
          rVi.push(`Có truyền từ cha (${fam.father.label}) sang con trai (${affSon.label}) khi mẹ bình thường → loại trừ liên kết X.`);
          rEn.push(`Male-to-male transmission (${fam.father.label} → ${affSon.label}) rules out X-linkage.`);
        }
      }
    }

    if (compat) {
      rVi.push('Phù hợp quy luật cha mắc bệnh truyền cho 100% con gái và không truyền sang con trai.');
      rEn.push('Compatible with X-linked dominant pattern.');
    }
    return {
      mode: 'XLD',
      nameVi: 'Trội liên kết NST X (XLD)',
      nameEn: 'X-Linked Dominant (XLD)',
      compatible: compat,
      likelihoodScore: compat ? 76 : 0,
      reasonsVi: rVi,
      reasonsEn: rEn,
    };
  };

  const evalXLR = (): PedigreeModeEvaluation => {
    const rVi: string[] = [];
    const rEn: string[] = [];
    let compat = true;
    let maleToMaleObserved = false;
    const affMales = members.filter((m) => m.sex === 'M' && isAffected(m)).length;
    const affFemales = members.filter((m) => m.sex === 'F' && isAffected(m)).length;

    for (const fam of families) {
      const affDaughter = fam.children.find((c) => c.sex === 'F' && isAffected(c));
      if (affDaughter && isUnaffected(fam.father)) {
        compat = false;
        rVi.push(`Con gái (${affDaughter.label}) mắc bệnh nhưng cha (${fam.father.label}) bình thường → loại trừ Lặn liên kết X.`);
        rEn.push(`Affected daughter (${affDaughter.label}) has unaffected father (${fam.father.label}) → excludes X-Linked Recessive.`);
      }
      if (isAffected(fam.father) && isAffected(fam.mother)) {
        const normChild = fam.children.find((c) => isUnaffected(c));
        if (normChild) {
          compat = false;
          rVi.push(`Bố mẹ đều biểu hiện bệnh lặn nhưng sinh con bình thường (${normChild.label}) → loại trừ.`);
          rEn.push(`Both parents affected yet child ${normChild.label} is normal → excludes.`);
        }
      }
      if (isAffected(fam.father) && isUnaffected(fam.mother) && fam.children.some((c) => c.sex === 'M' && isAffected(c))) {
        maleToMaleObserved = true;
      }
    }

    if (compat) {
      if (maleToMaleObserved) {
        rVi.push('Có truyền trực tiếp từ cha mắc bệnh sang con trai trong khi mẹ bình thường (chỉ xảy ra ở XLR nếu mẹ mang alen hiếm).');
        rEn.push('Father-to-son transmission with unaffected mother disfavors X-linked recessive (would require unrelated carrier mothers).');
      } else {
        rVi.push(
          affMales > affFemales
            ? `Tỉ lệ nam giới mắc bệnh nhiều hơn nữ (${affMales} nam vs ${affFemales} nữ) và mẹ mang alen truyền cho con trai → rất phù hợp Lặn liên kết X.`
            : 'Không có mâu thuẫn với Lặn liên kết X.'
        );
        rEn.push(
          affMales > affFemales
            ? `Male predominance (${affMales} M vs ${affFemales} F) with carrier mothers fits X-Linked Recessive.`
            : 'Compatible with X-Linked Recessive.'
        );
      }
    }

    return {
      mode: 'XLR',
      nameVi: 'Lặn liên kết NST X (XLR)',
      nameEn: 'X-Linked Recessive (XLR)',
      compatible: compat,
      likelihoodScore: compat
        ? maleToMaleObserved
          ? 38
          : affMales >= 2 && affFemales === 0
            ? 97
            : affMales > affFemales
              ? 93
              : 72
        : 0,
      reasonsVi: rVi,
      reasonsEn: rEn,
    };
  };

  const evalMito = (): PedigreeModeEvaluation => {
    const rVi: string[] = [];
    const rEn: string[] = [];
    let compat = true;
    let positiveMaternal = false;

    for (const fam of families) {
      if (isAffected(fam.mother)) {
        const normChild = fam.children.find((c) => isUnaffected(c));
        if (normChild) {
          compat = false;
          rVi.push(`Mẹ mắc bệnh (${fam.mother.label}) nhưng con ${normChild.label} bình thường → loại trừ Di truyền Ti thể.`);
          rEn.push(`Affected mother (${fam.mother.label}) has unaffected child ${normChild.label} → excludes Mitochondrial.`);
        } else if (fam.children.length > 0) {
          positiveMaternal = true;
        }
      } else {
        const affChild = fam.children.find((c) => isAffected(c));
        if (affChild) {
          compat = false;
          rVi.push(`Mẹ (${fam.mother.label}) bình thường nhưng con ${affChild.label} mắc bệnh → loại trừ Di truyền Ti thể.`);
          rEn.push(`Unaffected mother (${fam.mother.label}) has affected child ${affChild.label} → excludes Mitochondrial.`);
        }
      }
    }

    if (compat) {
      rVi.push('100% con nhận bệnh từ mẹ mắc bệnh; cha mắc bệnh không truyền cho đời sau (Di truyền dòng mẹ).');
      rEn.push('100% maternal transmission; affected fathers never transmit mitochondrial traits.');
    }

    return {
      mode: 'Mitochondrial',
      nameVi: 'Di truyền Ti thể (Dòng mẹ)',
      nameEn: 'Mitochondrial (Maternal)',
      compatible: compat,
      likelihoodScore: compat ? (positiveMaternal ? 98 : 75) : 0,
      reasonsVi: rVi,
      reasonsEn: rEn,
    };
  };

  const evaluations = [evalAD(), evalAR(), evalXLD(), evalXLR(), evalMito()].sort(
    (a, b) => b.likelihoodScore - a.likelihoodScore
  );
  const bestModes = evaluations.filter((e) => e.compatible).map((e) => e.mode);
  const topMode = evaluations.find((e) => e.compatible)?.mode;

  let recurrenceRiskSummaryVi = 'Chưa xác định quy luật đơn gene thuần túy (hãy kiểm tra lại các nút gia hệ).';
  let recurrenceRiskSummaryEn = 'No single Mendelian/mitochondrial pattern fits without exceptions.';

  if (topMode === 'AR') {
    recurrenceRiskSummaryVi = 'Nếu cặp bố mẹ II-3 × II-4 đều mang alen dị hợp (Aa × Aa): xác suất con tiếp theo mắc bệnh là 25% (1/4), mang alen lành 50%.';
    recurrenceRiskSummaryEn = 'For carrier parents (Aa × Aa): next child has 25% affected risk and 50% carrier probability.';
  } else if (topMode === 'AD') {
    recurrenceRiskSummaryVi = 'Nếu một phụ huynh mắc bệnh dị hợp (Aa × aa): xác suất con tiếp theo mắc bệnh là 50% không phân biệt giới tính.';
    recurrenceRiskSummaryEn = 'For heterozygous affected × normal (Aa × aa): 50% recurrence risk regardless of child sex.';
  } else if (topMode === 'XLR') {
    recurrenceRiskSummaryVi = 'Mẹ mang alen (XᴬXᵃ) × Cha bình thường (XᴬY): 50% con trai mắc bệnh (25% tổng số con), 50% con gái mang gene.';
    recurrenceRiskSummaryEn = 'Carrier mother × normal father: 50% of sons affected (25% overall), 50% of daughters carriers.';
  } else if (topMode === 'XLD') {
    recurrenceRiskSummaryVi = 'Cha mắc bệnh (XᴬY) × Mẹ bình thường: 100% con gái mắc bệnh, 0% con trai mắc bệnh.';
    recurrenceRiskSummaryEn = 'Affected father × normal mother: 100% of daughters affected, 0% of sons affected.';
  } else if (topMode === 'Mitochondrial') {
    recurrenceRiskSummaryVi = 'Mẹ mắc bệnh truyền cho ~100% con; cha mắc bệnh có 0% nguy cơ truyền cho thế hệ sau.';
    recurrenceRiskSummaryEn = 'Affected mother transmits to ~100% of children; affected father has 0% transmission risk.';
  }

  return {
    evaluations,
    bestModes,
    affectedMales: members.filter((m) => m.sex === 'M' && isAffected(m)).length,
    affectedFemales: members.filter((m) => m.sex === 'F' && isAffected(m)).length,
    totalMembers: members.length,
    recurrenceRiskSummaryVi,
    recurrenceRiskSummaryEn,
  };
}

// ============================================================
// HARDY-WEINBERG & POPULATION EVOLUTION SIMULATOR
// ============================================================

export function simulateHardyWeinbergPopulation(
  params: HardyWeinbergParams
): HardyWeinbergGenerationRow[] {
  const gens = Math.max(5, Math.min(60, Math.round(params.generations)));
  const N = Math.max(20, Math.min(5000, Math.round(params.populationSizeN)));
  const rng = createSeededRng(params.seed);

  let pDet = Math.max(0.01, Math.min(0.99, params.initialP));
  let pDrift = pDet;

  const advanceAllele = (pCur: number): number => {
    const qCur = 1 - pCur;
    const fAA = pCur * pCur * params.fitnessAA;
    const fAa = 2 * pCur * qCur * params.fitnessAa;
    const faa = qCur * qCur * params.fitnessaa;
    const wBar = Math.max(1e-6, fAA + fAa + faa);
    let pSel = (fAA + 0.5 * fAa) / wBar;

    // Unidirectional mutation A -> a at rate mu
    pSel = pSel * (1 - params.mutationAtoA);

    // Migration from mainland with allele frequency migrantP
    const pMig = pSel * (1 - params.migrationRate) + params.migrantP * params.migrationRate;
    return Math.max(0, Math.min(1, pMig));
  };

  const rows: HardyWeinbergGenerationRow[] = [];

  for (let g = 0; g <= gens; g++) {
    const qDet = 1 - pDet;
    const qDrift = 1 - pDrift;
    rows.push({
      generation: g,
      pDet: Number(pDet.toFixed(4)),
      qDet: Number(qDet.toFixed(4)),
      pDrift: Number(pDrift.toFixed(4)),
      qDrift: Number(qDrift.toFixed(4)),
      freqAA: Number((pDet * pDet).toFixed(4)),
      freqAa: Number((2 * pDet * qDet).toFixed(4)),
      freqaa: Number((qDet * qDet).toFixed(4)),
      expectedHeterozygosity: Number((2 * pDet * qDet).toFixed(4)),
    });

    pDet = advanceAllele(pDet);

    if (params.enableDrift) {
      const pMean = advanceAllele(pDrift);
      // Sample 2N alleles via Binomial(2N, pMean) using normal approx for large 2N or exact Bernoulli sum
      const twoN = 2 * N;
      if (twoN <= 400) {
        let countA = 0;
        for (let i = 0; i < twoN; i++) {
          if (rng() < pMean) countA++;
        }
        pDrift = countA / twoN;
      } else {
        // Box-Muller normal approximation to Binomial(2N, pMean)
        const u1 = Math.max(1e-7, rng());
        const u2 = rng();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        const std = Math.sqrt((pMean * (1 - pMean)) / twoN);
        pDrift = Math.max(0, Math.min(1, pMean + z * std));
      }
    } else {
      pDrift = pDet;
    }
  }

  return rows;
}
