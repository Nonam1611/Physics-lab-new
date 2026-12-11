import { AMINO_ACID_MAP } from './aminoAcidMeta';
import type { ProteinRecord } from './proteinTypes';

// Average residue molecular weight (Da) of amino acid in a peptide chain (already minus H2O)
const RESIDUE_MASS_DA: Record<string, number> = {
  A: 71.0788,
  R: 156.1875,
  N: 114.1038,
  D: 115.0886,
  C: 103.1388,
  Q: 128.1307,
  E: 129.1155,
  G: 57.0519,
  H: 137.1411,
  I: 113.1594,
  L: 113.1594,
  K: 128.1741,
  M: 131.1926,
  F: 147.1766,
  P: 97.1167,
  S: 87.0782,
  T: 101.1051,
  W: 186.2132,
  Y: 163.176,
  V: 99.1326,
};

// EMBOSS/Lehninger pKa reference table for polypeptide ionizable groups
const PKA_N_TERM = 8.6;
const PKA_C_TERM = 3.6;
const PKA_POSITIVE: Record<string, number> = {
  K: 10.8,
  R: 12.5,
  H: 6.5,
};
const PKA_NEGATIVE: Record<string, number> = {
  D: 3.9,
  E: 4.1,
  C: 8.5,
  Y: 10.1,
};

export interface HydropathyPoint {
  seqIndex: number;
  seqId: number;
  label: string;
  kdScore: number;
}

export interface BiophysicsReport {
  sequenceLength: number;
  chainCountPolypeptide: number;
  molecularWeightDa: number;
  molecularWeightKda: number;
  theoreticalPI: number;
  gravyScore: number;
  netChargeAtPh7: number;
  aaCounts: Record<string, number>;
  hydrophobicCount: number;
  polarCount: number;
  aromaticCount: number;
  positiveCount: number;
  negativeCount: number;
  specialCount: number;
  secondaryPercent: { helix: number; sheet: number; turn: number; loop: number };
  disulfideCount: number;
  exposedFractionProxy: number;
  buriedFractionProxy: number;
  highFlexibilityCount: number;
  hydropathyProfile: HydropathyPoint[];
  titrationCurve: Array<{ ph: number; charge: number }>;
}

export function computeNetChargeFromCounts(
  aaCounts: Record<string, number>,
  polypeptideChainCount: number,
  ph: number
): number {
  const nChains = Math.max(1, polypeptideChainCount);
  let charge = 0;
  // N-termini & C-termini
  charge += nChains * (1 / (1 + Math.pow(10, ph - PKA_N_TERM)));
  charge -= nChains * (1 / (1 + Math.pow(10, PKA_C_TERM - ph)));

  for (const [aa, pka] of Object.entries(PKA_POSITIVE)) {
    const cnt = aaCounts[aa] || 0;
    if (cnt > 0) {
      charge += cnt * (1 / (1 + Math.pow(10, ph - pka)));
    }
  }
  for (const [aa, pka] of Object.entries(PKA_NEGATIVE)) {
    const cnt = aaCounts[aa] || 0;
    if (cnt > 0) {
      charge -= cnt * (1 / (1 + Math.pow(10, pka - ph)));
    }
  }
  return Number(charge.toFixed(2));
}

export function computeTheoreticalPI(
  aaCounts: Record<string, number>,
  polypeptideChainCount: number
): number {
  let lo = 0;
  let hi = 14;
  for (let iter = 0; iter < 32; iter++) {
    const mid = (lo + hi) * 0.5;
    const q = computeNetChargeFromCounts(aaCounts, polypeptideChainCount, mid);
    if (q > 0) lo = mid;
    else hi = mid;
  }
  return Number(((lo + hi) * 0.5).toFixed(2));
}

export function computeSequenceBiophysics(sequence1Letter: string, chainCount = 1, windowSize = 9): {
  length: number;
  molecularWeightDa: number;
  theoreticalPI: number;
  gravyScore: number;
  netChargeAtPh7: number;
  aaCounts: Record<string, number>;
  hydropathyProfile: HydropathyPoint[];
  titrationCurve: Array<{ ph: number; charge: number }>;
} {
  const clean = sequence1Letter.toUpperCase().replace(/[^ACDEFGHIKLMNPQRSTVWY]/g, '');
  const aaCounts: Record<string, number> = {};
  let mw = chainCount * 18.01528;
  let kdSum = 0;

  const kdByCode1: Record<string, number> = {};
  for (const spec of Object.values(AMINO_ACID_MAP)) {
    if (!kdByCode1[spec.code1]) kdByCode1[spec.code1] = spec.hydrophobicity;
  }

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    aaCounts[c] = (aaCounts[c] || 0) + 1;
    mw += RESIDUE_MASS_DA[c] ?? 110;
    kdSum += kdByCode1[c] ?? 0;
  }

  const theoreticalPI = computeTheoreticalPI(aaCounts, chainCount);
  const netChargeAtPh7 = computeNetChargeFromCounts(aaCounts, chainCount, 7.0);
  const gravyScore = clean.length > 0 ? Number((kdSum / clean.length).toFixed(3)) : 0;

  const w = Math.max(3, windowSize % 2 === 0 ? windowSize + 1 : windowSize);
  const half = Math.floor(w / 2);
  const hydropathyProfile: HydropathyPoint[] = [];
  if (clean.length > 0) {
    const step = clean.length > 360 ? Math.ceil(clean.length / 180) : 1;
    for (let i = 0; i < clean.length; i += step) {
      let sum = 0;
      let cnt = 0;
      for (let j = Math.max(0, i - half); j <= Math.min(clean.length - 1, i + half); j++) {
        sum += kdByCode1[clean[j]] ?? 0;
        cnt++;
      }
      hydropathyProfile.push({
        seqIndex: i,
        seqId: i + 1,
        label: `${clean[i]}${i + 1}`,
        kdScore: Number((sum / Math.max(1, cnt)).toFixed(2)),
      });
    }
  }

  const titrationCurve: Array<{ ph: number; charge: number }> = [];
  for (let ph = 1; ph <= 13; ph += 0.5) {
    titrationCurve.push({
      ph,
      charge: computeNetChargeFromCounts(aaCounts, chainCount, ph),
    });
  }

  return {
    length: clean.length,
    molecularWeightDa: Number(mw.toFixed(1)),
    theoreticalPI,
    gravyScore,
    netChargeAtPh7,
    aaCounts,
    hydropathyProfile,
    titrationCurve,
  };
}

export function analyzeProteinBiophysics(record: ProteinRecord, windowSize = 9): BiophysicsReport {
  const polyChains = record.chains.filter((c) => c.polymerType === 'polypeptide');
  const fullSeq = polyChains.map((c) => c.sequence1Letter).join('');
  const seqStats = computeSequenceBiophysics(fullSeq, Math.max(1, polyChains.length), windowSize);

  let hydrophobicCount = 0;
  let polarCount = 0;
  let aromaticCount = 0;
  let positiveCount = 0;
  let negativeCount = 0;
  let specialCount = 0;
  const secCounts = { helix: 0, sheet: 0, turn: 0, loop: 0 };
  let totalRes = 0;

  // Deterministic geometric Cα packing exposure proxy (count Cα neighbors within 10 Å)
  const caCoords: Array<{ x: number; y: number; z: number; b: number | null; plddt: number | null }> = [];
  for (const chain of polyChains) {
    for (const r of chain.residues) {
      totalRes++;
      secCounts[r.secondaryStructure]++;
      if (r.chemicalClass === 'hydrophobic') hydrophobicCount++;
      else if (r.chemicalClass === 'polar') polarCount++;
      else if (r.chemicalClass === 'positive') positiveCount++;
      else if (r.chemicalClass === 'negative') negativeCount++;
      else specialCount++;

      if (r.code1 === 'F' || r.code1 === 'W' || r.code1 === 'Y') aromaticCount++;

      if (r.caAtomIndex !== null) {
        const a = record.atoms[r.caAtomIndex];
        caCoords.push({ x: a.x, y: a.y, z: a.z, b: r.bFactorMean, plddt: r.pLDDT });
      }
    }
  }

  let exposed = 0;
  let buried = 0;
  let highFlex = 0;

  const bValues = caCoords.map((c) => c.b).filter((v): v is number => v !== null);
  const bMean = bValues.length > 0 ? bValues.reduce((a, b) => a + b, 0) / bValues.length : 0;
  const bSd =
    bValues.length > 1
      ? Math.sqrt(bValues.reduce((acc, v) => acc + (v - bMean) ** 2, 0) / bValues.length)
      : 0;

  for (let i = 0; i < caCoords.length; i++) {
    const ci = caCoords[i];
    let neighbors = 0;
    for (let j = 0; j < caCoords.length; j++) {
      if (i === j) continue;
      const cj = caCoords[j];
      const d2 = (ci.x - cj.x) ** 2 + (ci.y - cj.y) ** 2 + (ci.z - cj.z) ** 2;
      if (d2 <= 100) neighbors++; // 10 Å Cα neighborhood
    }
    if (neighbors < 14) exposed++;
    else buried++;

    if (ci.plddt !== null && ci.plddt < 70) highFlex++;
    else if (ci.b !== null && bSd > 0 && ci.b > bMean + 1.4 * bSd) highFlex++;
  }

  const pct = (v: number) => (totalRes > 0 ? Number(((v / totalRes) * 100).toFixed(1)) : 0);
  const covTotal = Math.max(1, exposed + buried);

  return {
    sequenceLength: seqStats.length,
    chainCountPolypeptide: polyChains.length,
    molecularWeightDa: seqStats.molecularWeightDa,
    molecularWeightKda: Number((seqStats.molecularWeightDa / 1000).toFixed(2)),
    theoreticalPI: seqStats.theoreticalPI,
    gravyScore: seqStats.gravyScore,
    netChargeAtPh7: seqStats.netChargeAtPh7,
    aaCounts: seqStats.aaCounts,
    hydrophobicCount,
    polarCount,
    aromaticCount,
    positiveCount,
    negativeCount,
    specialCount,
    secondaryPercent: {
      helix: pct(secCounts.helix),
      sheet: pct(secCounts.sheet),
      turn: pct(secCounts.turn),
      loop: pct(secCounts.loop),
    },
    disulfideCount: record.disulfideBonds.length,
    exposedFractionProxy: Number(((exposed / covTotal) * 100).toFixed(1)),
    buriedFractionProxy: Number(((buried / covTotal) * 100).toFixed(1)),
    highFlexibilityCount: highFlex,
    hydropathyProfile: seqStats.hydropathyProfile,
    titrationCurve: seqStats.titrationCurve,
  };
}
