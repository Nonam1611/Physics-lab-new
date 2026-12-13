import { PHYSICAL_CONSTANTS } from '../data/radiationData';
import type {
  ChargedStoppingRow,
  MaterialData,
  PhotonTableRow,
  RadiationType,
} from '../types';

export const ME_C2_MEV =
  PHYSICAL_CONSTANTS.find((c) => c.id === 'c_me_c2')?.value ?? 0.51099895;
export const PAIR_THRESHOLD_MEV =
  PHYSICAL_CONSTANTS.find((c) => c.id === 'c_pair_thresh')?.value ?? 1.0219979;
export const AVOGADRO =
  PHYSICAL_CONSTANTS.find((c) => c.id === 'c_na')?.value ?? 6.02214076e23;
export const MEV_TO_JOULE =
  PHYSICAL_CONSTANTS.find((c) => c.id === 'c_mev_to_j')?.value ?? 1.602176634e-13;
export const BARN_TO_CM2 = 1e-24;

/**
 * Deterministic Mulberry32 PRNG for reproducible Monte Carlo simulations.
 */
export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Log-log interpolation for positive quantities, falling back to linear when values <= 0.
 */
function interpValue(
  x: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): number {
  if (x1 <= x0) return y0;
  const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
  if (x > 0 && x0 > 0 && x1 > 0 && y0 > 0 && y1 > 0) {
    const lx0 = Math.log(x0);
    const lx1 = Math.log(x1);
    const lx = Math.log(x);
    const lt = (lx - lx0) / (lx1 - lx0);
    return Math.exp(Math.log(y0) + lt * (Math.log(y1) - Math.log(y0)));
  }
  return y0 + t * (y1 - y0);
}

export interface ChargedStoppingResult {
  electronicCm2G: number;
  secondaryCm2G: number;
  totalCm2G: number;
  linearMeVCm: number;
  letKeVUm: number;
}

export function getChargedStoppingPower(
  material: MaterialData,
  radiationType: 'alpha' | 'beta_minus' | 'beta_plus',
  energyMeV: number
): ChargedStoppingResult {
  const table: ChargedStoppingRow[] =
    radiationType === 'alpha' ? material.alphaTable : material.betaTable;

  const clampedE = Math.max(table[0].energyMeV * 0.25, Math.min(table[table.length - 1].energyMeV, energyMeV));

  let idx = 0;
  while (idx < table.length - 2 && table[idx + 1].energyMeV < clampedE) {
    idx++;
  }
  const r0 = table[idx];
  const r1 = table[Math.min(table.length - 1, idx + 1)];

  let electronicCm2G: number;
  let secondaryCm2G: number;

  if (clampedE <= table[0].energyMeV) {
    // Below lowest table entry: alpha increases toward Bragg peak around ~0.6 MeV then drops;
    // beta increases roughly as 1/beta^2 down to low keV.
    const ratio = Math.max(0.15, clampedE / table[0].energyMeV);
    if (radiationType === 'alpha') {
      // Smooth Bragg rollover peaking near ~0.65 MeV
      const factor = ratio < 0.45 ? 0.55 + ratio * 1.15 : 1.08;
      electronicCm2G = table[0].electronicCm2G * factor;
      secondaryCm2G = table[0].secondaryCm2G * (1 / Math.max(0.3, ratio));
    } else {
      electronicCm2G = table[0].electronicCm2G * Math.pow(ratio, -0.55);
      secondaryCm2G = table[0].secondaryCm2G * Math.pow(ratio, 0.2);
    }
  } else {
    electronicCm2G = interpValue(clampedE, r0.energyMeV, r1.energyMeV, r0.electronicCm2G, r1.electronicCm2G);
    secondaryCm2G = interpValue(clampedE, r0.energyMeV, r1.energyMeV, r0.secondaryCm2G, r1.secondaryCm2G);
  }

  const totalCm2G = electronicCm2G + secondaryCm2G;
  const linearMeVCm = totalCm2G * material.densityGcm3;
  // 1 MeV/cm = 1000 keV / 10000 um = 0.1 keV/um
  const letKeVUm = (electronicCm2G * material.densityGcm3) * 0.1;

  return {
    electronicCm2G,
    secondaryCm2G,
    totalCm2G,
    linearMeVCm,
    letKeVUm,
  };
}

export function computeCsdaRangeCm(
  material: MaterialData,
  radiationType: 'alpha' | 'beta_minus' | 'beta_plus',
  initialEnergyMeV: number,
  steps = 80
): number {
  const eMin = radiationType === 'alpha' ? 0.05 : 0.01;
  if (initialEnergyMeV <= eMin) return 0;
  const dE = (initialEnergyMeV - eMin) / steps;
  let rangeCm = 0;
  for (let i = 0; i < steps; i++) {
    const eMid = eMin + (i + 0.5) * dE;
    const stop = getChargedStoppingPower(material, radiationType, eMid);
    rangeCm += dE / Math.max(1e-6, stop.linearMeVCm);
  }
  return rangeCm;
}

export interface PhotonAttenuationResult {
  photoelectricCm2G: number;
  comptonCm2G: number;
  pairProductionCm2G: number;
  totalMassCm2G: number;
  linearMuCmInv: number;
  meanFreePathCm: number;
}

export function getPhotonAttenuation(
  material: MaterialData,
  energyMeV: number
): PhotonAttenuationResult {
  const table: PhotonTableRow[] = material.photonTable;
  const clampedE = Math.max(table[0].energyMeV, Math.min(table[table.length - 1].energyMeV, energyMeV));

  let idx = 0;
  while (idx < table.length - 2 && table[idx + 1].energyMeV < clampedE) {
    idx++;
  }
  const r0 = table[idx];
  const r1 = table[Math.min(table.length - 1, idx + 1)];

  const photoelectricCm2G = interpValue(
    clampedE,
    r0.energyMeV,
    r1.energyMeV,
    r0.photoelectricCm2G,
    r1.photoelectricCm2G
  );
  const comptonCm2G = interpValue(
    clampedE,
    r0.energyMeV,
    r1.energyMeV,
    r0.comptonCm2G,
    r1.comptonCm2G
  );
  // Strict physical threshold enforcement: Pair production is impossible below 2 * m_e c^2
  const pairProductionCm2G =
    energyMeV <= PAIR_THRESHOLD_MEV
      ? 0
      : interpValue(
          clampedE,
          r0.energyMeV,
          r1.energyMeV,
          r0.pairProductionCm2G,
          r1.pairProductionCm2G
        );

  const totalMassCm2G = photoelectricCm2G + comptonCm2G + pairProductionCm2G;
  const linearMuCmInv = totalMassCm2G * material.densityGcm3;
  const meanFreePathCm = linearMuCmInv > 0 ? 1 / linearMuCmInv : Infinity;

  return {
    photoelectricCm2G,
    comptonCm2G,
    pairProductionCm2G,
    totalMassCm2G,
    linearMuCmInv,
    meanFreePathCm,
  };
}

export interface ComptonSample {
  scatteredEnergyMeV: number;
  recoilElectronMeV: number;
  cosTheta: number;
  thetaRad: number;
}

/**
 * Exact Klein–Nishina differential cross-section sampling using Kahn's rejection method.
 */
export function sampleComptonKleinNishina(
  energyMeV: number,
  rng: () => number
): ComptonSample {
  const alpha = energyMeV / ME_C2_MEV;
  const ePrimeMin = energyMeV / (1 + 2 * alpha);

  if (alpha < 1e-4) {
    // Thomson limit: E' ~ E
    const u = 2 * rng() - 1;
    const cosTheta = Math.max(-1, Math.min(1, u));
    const scatteredEnergyMeV = energyMeV / (1 + alpha * (1 - cosTheta));
    return {
      scatteredEnergyMeV,
      recoilElectronMeV: Math.max(0, energyMeV - scatteredEnergyMeV),
      cosTheta,
      thetaRad: Math.acos(cosTheta),
    };
  }

  let x = 1 + 2 * alpha;
  // Kahn's algorithm for x = E / E' in [1, 1 + 2*alpha]
  for (let iter = 0; iter < 120; iter++) {
    const r1 = rng();
    const r2 = rng();
    const r3 = rng();
    if (r1 <= (1 + 2 * alpha) / (1 + 2 * alpha + 9)) {
      const candidate = 1 + 2 * alpha * r2;
      const t = (1 - candidate) / alpha; // cosTheta - 1
      const g =
        0.5 *
        ((1 + t) * (1 + t) +
          1 / candidate -
          (1 - (1 + t) * (1 + t)) / candidate);
      // Standard Kahn acceptance
      const rejectProb = 4 * (1 / candidate - 1 / (candidate * candidate));
      if (r3 <= Math.max(0, Math.min(1, rejectProb)) || g > 0.99) {
        x = candidate;
        break;
      }
    } else {
      const candidate = (1 + 2 * alpha) / (1 + 2 * alpha * r2);
      const t = 1 - (candidate - 1) / alpha; // cosTheta
      const accept = 0.5 * (t * t + 1 / candidate);
      if (r3 <= Math.max(0, Math.min(1, accept))) {
        x = candidate;
        break;
      }
    }
  }

  const scatteredEnergyMeV = Math.max(ePrimeMin, Math.min(energyMeV, energyMeV / x));
  const cosTheta = Math.max(-1, Math.min(1, 1 - (x - 1) / alpha));
  return {
    scatteredEnergyMeV,
    recoilElectronMeV: Math.max(0, energyMeV - scatteredEnergyMeV),
    cosTheta,
    thetaRad: Math.acos(cosTheta),
  };
}

export interface NeutronMacroCrossSections {
  numberDensityCm3: number;
  sigmaElasticCmInv: number;
  sigmaInelasticCmInv: number;
  sigmaCaptureCmInv: number;
  sigmaReactionCmInv: number;
  sigmaTotalCmInv: number;
  meanFreePathCm: number;
}

export function getNeutronMacroscopicCrossSections(
  material: MaterialData,
  energyMeV: number
): NeutronMacroCrossSections {
  const nd = material.neutronData;
  const thermalE = 2.53e-8; // 0.0253 eV in MeV
  const safeE = Math.max(thermalE, energyMeV);

  // Atomic/formula unit number density N = rho * N_A / effectiveA
  const effectiveFormulaMass =
    material.id === 'water'
      ? 18.015
      : material.id === 'polyethylene' || material.id === 'borated_poly'
        ? 28.054 // C2H4 monomer basis
        : material.effectiveA;
  const numberDensityCm3 = (material.densityGcm3 * AVOGADRO) / effectiveFormulaMass;

  // Smooth transition from thermal elastic to fast elastic
  const logBlend = Math.max(
    0,
    Math.min(1, (Math.log10(safeE) - Math.log10(thermalE)) / (Math.log10(2.0) - Math.log10(thermalE)))
  );
  const elasticBarn = nd.thermalElasticBarn * (1 - logBlend) + nd.fastElasticBarn * logBlend;

  // 1/v radiative capture scaling
  const invVFactor = Math.min(1, Math.sqrt(thermalE / safeE));
  const captureBarn = Math.max(nd.thermalCaptureBarn * 1e-4, nd.thermalCaptureBarn * invVFactor);

  // Inelastic scattering strictly above threshold
  const inelasticBarn =
    safeE > nd.inelasticThresholdMeV
      ? nd.fastInelasticBarn * Math.min(1, (safeE - nd.inelasticThresholdMeV) / 1.5)
      : 0;

  // Educational induced reaction channel (e.g., 10B(n,alpha) follows 1/v at thermal; others fast threshold)
  const isThermalReaction = material.id === 'borated_poly' || material.id === 'air';
  const reactionBarn = isThermalReaction
    ? nd.reactionBarn * invVFactor
    : safeE > 2.0
      ? nd.reactionBarn
      : 0;

  const sigmaElasticCmInv = numberDensityCm3 * elasticBarn * BARN_TO_CM2;
  const sigmaInelasticCmInv = numberDensityCm3 * inelasticBarn * BARN_TO_CM2;
  const sigmaCaptureCmInv = numberDensityCm3 * captureBarn * BARN_TO_CM2;
  const sigmaReactionCmInv = numberDensityCm3 * reactionBarn * BARN_TO_CM2;

  const sigmaTotalCmInv =
    sigmaElasticCmInv + sigmaInelasticCmInv + sigmaCaptureCmInv + sigmaReactionCmInv;
  const meanFreePathCm = sigmaTotalCmInv > 0 ? 1 / sigmaTotalCmInv : Infinity;

  return {
    numberDensityCm3,
    sigmaElasticCmInv,
    sigmaInelasticCmInv,
    sigmaCaptureCmInv,
    sigmaReactionCmInv,
    sigmaTotalCmInv,
    meanFreePathCm,
  };
}

export function getParticleDefaultThicknessCm(type: RadiationType, materialId: string): number {
  if (type === 'alpha') {
    return materialId === 'air' ? 5.0 : 0.01;
  }
  if (type === 'beta_minus' || type === 'beta_plus') {
    return materialId === 'air' ? 400 : materialId === 'lead' ? 0.25 : 0.8;
  }
  if (type === 'gamma') {
    return materialId === 'air' ? 5000 : materialId === 'lead' ? 2.5 : 15.0;
  }
  return materialId === 'borated_poly' ? 6.0 : 12.0;
}
