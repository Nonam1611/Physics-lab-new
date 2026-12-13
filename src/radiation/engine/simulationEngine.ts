import {
  MATERIAL_BY_ID,
  MATERIALS_LIBRARY,
  R04_DATA_VERSION,
  RADIATION_PARTICLES,
} from '../data/radiationData';
import type {
  BatchMonteCarloResult,
  BilingualText,
  DepthDoseBin,
  EnergyDepositionData,
  EnergyDistributionEntry,
  InteractionMechanismId,
  MaterialData,
  ModelFidelity,
  RadiationParticleData,
  ScientificStatus,
  SecondaryTrackSegment,
  SimulationEvent,
  SimulationParameters,
  SimulationResult,
} from '../types';
import {
  computeCsdaRangeCm,
  createSeededRng,
  getChargedStoppingPower,
  getNeutronMacroscopicCrossSections,
  getPhotonAttenuation,
  ME_C2_MEV,
  MEV_TO_JOULE,
  PAIR_THRESHOLD_MEV,
  sampleComptonKleinNishina,
} from './radiationPhysics';

export const MAX_TRACK_STEPS = 400;
export const MAX_BATCH_HISTORIES = 2000;
export const DEPTH_BIN_COUNT = 24;

export function validateSimulationParams(params: SimulationParameters): {
  valid: boolean;
  errors: BilingualText[];
  warnings: BilingualText[];
} {
  const errors: BilingualText[] = [];
  const warnings: BilingualText[] = [];
  const particle = RADIATION_PARTICLES[params.radiationType];
  const material = MATERIAL_BY_ID[params.materialId];

  if (!particle) {
    errors.push({
      vi: 'Loại bức xạ không hợp lệ.',
      en: 'Invalid radiation type.',
    });
  } else {
    if (!Number.isFinite(params.energyMeV) || params.energyMeV <= 0) {
      errors.push({
        vi: 'Năng lượng ban đầu phải là số dương.',
        en: 'Initial energy must be a positive number.',
      });
    } else if (
      params.energyMeV < particle.minEnergyMeV ||
      params.energyMeV > particle.maxEnergyMeV
    ) {
      errors.push({
        vi: `Năng lượng ${params.energyMeV} MeV nằm ngoài phạm vi dữ liệu được hỗ trợ (${particle.minEnergyMeV} – ${particle.maxEnergyMeV} MeV).`,
        en: `Energy ${params.energyMeV} MeV is outside the supported data bounds (${particle.minEnergyMeV} – ${particle.maxEnergyMeV} MeV).`,
      });
    }
  }

  if (!material) {
    errors.push({
      vi: 'Vật liệu đích không tồn tại trong cơ sở dữ liệu.',
      en: 'Target material not found in material database.',
    });
  }

  if (!Number.isFinite(params.thicknessCm) || params.thicknessCm <= 0 || params.thicknessCm > 10000) {
    errors.push({
      vi: 'Độ dày vật liệu phải nằm trong khoảng (0, 10000] cm.',
      en: 'Material thickness must be within (0, 10000] cm.',
    });
  }

  if (!Number.isFinite(params.beamAreaCm2) || params.beamAreaCm2 <= 0 || params.beamAreaCm2 > 10000) {
    errors.push({
      vi: 'Diện tích tiết diện chùm tia phải nằm trong (0, 10000] cm².',
      en: 'Beam cross-sectional area must be within (0, 10000] cm².',
    });
  }

  if (
    params.runMode === 'batch' &&
    (!Number.isInteger(params.batchHistories) ||
      params.batchHistories < 10 ||
      params.batchHistories > MAX_BATCH_HISTORIES)
  ) {
    errors.push({
      vi: `Số lịch sử Monte Carlo phải từ 10 đến ${MAX_BATCH_HISTORIES}.`,
      en: `Monte Carlo batch histories must be between 10 and ${MAX_BATCH_HISTORIES}.`,
    });
  }

  if (params.radiationType === 'beta_plus') {
    warnings.push({
      vi: 'Positron (β⁺) dùng bảng năng suất hãm ESTAR của electron như mô hình xấp xỉ bậc nhất, cộng thêm sự kiện hủy cặp 2×0.511 MeV.',
      en: 'Positrons (β⁺) use ESTAR electron stopping power as a first-order approximation, plus 2×0.511 MeV annihilation.',
    });
  }

  return { valid: errors.length === 0, errors, warnings };
}

function makeEmptyBins(thicknessCm: number): DepthDoseBin[] {
  const dx = thicknessCm / DEPTH_BIN_COUNT;
  return Array.from({ length: DEPTH_BIN_COUNT }, (_, i) => ({
    depthMinCm: i * dx,
    depthMaxCm: (i + 1) * dx,
    depthMidCm: (i + 0.5) * dx,
    depositedMeV: 0,
    ionizationCount: 0,
    localLetKeVUm: 0,
  }));
}

function addDepositionToBins(
  bins: DepthDoseBin[],
  thicknessCm: number,
  xCm: number,
  depositedMeV: number,
  ionCount: number
) {
  if (depositedMeV <= 0 && ionCount <= 0) return;
  const clampedX = Math.max(0, Math.min(thicknessCm - 1e-9, xCm));
  const idx = Math.min(
    bins.length - 1,
    Math.max(0, Math.floor((clampedX / thicknessCm) * bins.length))
  );
  bins[idx].depositedMeV += depositedMeV;
  bins[idx].ionizationCount += ionCount;
  const binWidthUm = (thicknessCm / bins.length) * 1e4;
  bins[idx].localLetKeVUm = (bins[idx].depositedMeV * 1000) / Math.max(1e-6, binWidthUm);
}

interface SingleTrackInternal {
  events: SimulationEvent[];
  secondaryTracks: SecondaryTrackSegment[];
  remainingEnergyMeV: number;
  depositedEnergyMeV: number;
  escapedEnergyMeV: number;
  transmitted: boolean;
  uncollidedTransmitted: boolean;
  backscattered: boolean;
  penetrationDepthCm: number;
  csdaOrMfpCm: number;
  attenuationRatio: number;
  attenuationCoeffCmInv: number;
  massAttenCm2G: number | null;
  meanLetKeVUm: number | null;
  maxLetKeVUm: number | null;
  bins: DepthDoseBin[];
  modelFidelity: ModelFidelity;
  status: ScientificStatus;
  mechanismEnergyMap: Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>;
}

function recordMechEnergy(
  map: Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>,
  mechanism: InteractionMechanismId,
  label: BilingualText,
  energy: number
) {
  const prev = map.get(mechanism);
  if (prev) {
    prev.energy += energy;
    prev.count += 1;
  } else {
    map.set(mechanism, { label, energy, count: 1 });
  }
}

function simulateAlphaSingle(
  energyMeV: number,
  material: MaterialData,
  thicknessCm: number,
  rng: () => number,
  recordDetails: boolean
): SingleTrackInternal {
  const csdaRange = computeCsdaRangeCm(material, 'alpha', energyMeV);
  // Bohr-like ~2% range straggling factor on step length
  const stragglingFactor = 1 + (rng() - 0.5) * 0.04;
  const maxSteps = 140;
  const stepCm = Math.min(thicknessCm / 60, Math.max(csdaRange / 80, 1e-6));

  let x = 0;
  let y = 0;
  let z = 0;
  let dirX = 1;
  let dirY = 0;
  let dirZ = 0;
  let e = energyMeV;
  let deposited = 0;
  let maxDepth = 0;
  let letSum = 0;
  let letCount = 0;
  let maxLet = 0;

  const events: SimulationEvent[] = [];
  const secondaryTracks: SecondaryTrackSegment[] = [];
  const bins = makeEmptyBins(thicknessCm);
  const mechMap = new Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>();

  for (let i = 0; i < maxSteps && e > 0.01 && x < thicknessCm; i++) {
    const stop = getChargedStoppingPower(material, 'alpha', e);
    const ds = Math.min(stepCm, (thicknessCm - x) / Math.max(0.1, dirX));
    const jitter = 1 + (rng() - 0.5) * 0.06;
    let dE = stop.linearMeVCm * ds * jitter * (1 / stragglingFactor);
    if (dE > e) dE = e;

    const fracNuc = stop.secondaryCm2G / Math.max(1e-9, stop.totalCm2G);
    const dENuc = dE * fracNuc;
    const dEElec = dE - dENuc;
    // Partition electronic energy loss into ~72% ionization, ~28% excitation (Bethe partition approximation)
    const dEIon = dEElec * 0.72;
    const dEExc = dEElec * 0.28;

    const preE = e;
    e = Math.max(0, e - dE);
    deposited += dE;

    // Slight multiple scattering near end of range
    const scatterRad = (0.008 + 0.06 * (1 - e / energyMeV)) * (rng() - 0.5);
    const phi = rng() * Math.PI * 2;
    dirY += Math.sin(scatterRad) * Math.cos(phi);
    dirZ += Math.sin(scatterRad) * Math.sin(phi);
    const norm = Math.hypot(dirX, dirY, dirZ);
    dirX /= norm;
    dirY /= norm;
    dirZ /= norm;

    x = Math.min(thicknessCm, x + dirX * ds);
    y += dirY * ds;
    z += dirZ * ds;
    maxDepth = Math.max(maxDepth, x);

    const ionPairs = Math.max(1, Math.round((dEIon * 1e6) / 35)); // ~35 eV per ion pair in matter
    addDepositionToBins(bins, thicknessCm, x, dE, ionPairs);

    letSum += stop.letKeVUm;
    letCount += 1;
    if (stop.letKeVUm > maxLet) maxLet = stop.letKeVUm;

    const isNuclearDominated = fracNuc > 0.25;
    const mechId: InteractionMechanismId = isNuclearDominated
      ? 'nuclear_stopping'
      : dE > 0.15 || rng() < 0.78
        ? 'ionization'
        : 'excitation';
    const mechLabel: BilingualText =
      mechId === 'nuclear_stopping'
        ? { vi: 'Hãm hạt nhân (cuối quãng chạy)', en: 'Nuclear stopping (end-of-range)' }
        : mechId === 'ionization'
          ? { vi: 'Ion hóa trực tiếp Coulomb', en: 'Direct Coulomb ionization' }
          : { vi: 'Kích thích vỏ electron', en: 'Orbital electron excitation' };

    recordMechEnergy(mechMap, 'ionization', { vi: 'Ion hóa trực tiếp', en: 'Direct ionization' }, dEIon);
    recordMechEnergy(mechMap, 'excitation', { vi: 'Kích thích nguyên tử', en: 'Atomic excitation' }, dEExc);
    if (dENuc > 0) {
      recordMechEnergy(mechMap, 'nuclear_stopping', { vi: 'Hãm hạt nhân', en: 'Nuclear stopping' }, dENuc);
    }

    if (recordDetails && (i % 2 === 0 || e <= 0.02 || x >= thicknessCm - 1e-6)) {
      events.push({
        id: `alpha_ev_${i}`,
        stepIndex: events.length,
        pathFraction: 0, // normalized later
        positionCm: [x, y, z],
        mechanism: mechId,
        mechanismLabel: mechLabel,
        preEnergyMeV: preE,
        postEnergyMeV: e,
        energyTransferredMeV: dE,
        energyDepositedLocalMeV: dE,
        scatteringAngleDeg: Math.abs(scatterRad * (180 / Math.PI)),
        secondaryDescription:
          ionPairs > 0
            ? { vi: `~${ionPairs.toLocaleString()} cặp ion (δ-ray cục bộ)`, en: `~${ionPairs.toLocaleString()} ion pairs (local δ-rays)` }
            : null,
        ionizationClusterCount: Math.min(18, Math.max(1, Math.round(stop.letKeVUm / 18))),
        modelFidelity: 'Approximate Model',
        status: 'COMPUTED',
      });
    }
  }

  // Deposit tiny residual < 0.01 MeV at Bragg stop if particle stopped inside slab
  if (x < thicknessCm && e > 0) {
    deposited += e;
    addDepositionToBins(bins, thicknessCm, x, e, 1);
    recordMechEnergy(mechMap, 'nuclear_stopping', { vi: 'Hãm hạt nhân', en: 'Nuclear stopping' }, e);
    e = 0;
  }

  const transmitted = x >= thicknessCm - 1e-7 && e > 0;
  const nEv = events.length;
  events.forEach((ev, idx) => {
    ev.pathFraction = nEv > 1 ? (idx + 1) / nEv : 1;
  });

  return {
    events,
    secondaryTracks,
    remainingEnergyMeV: e,
    depositedEnergyMeV: deposited,
    escapedEnergyMeV: e,
    transmitted,
    uncollidedTransmitted: transmitted,
    backscattered: false,
    penetrationDepthCm: maxDepth,
    csdaOrMfpCm: csdaRange,
    attenuationRatio: transmitted ? e / energyMeV : 0,
    attenuationCoeffCmInv: csdaRange > 0 ? 1 / csdaRange : 0,
    massAttenCm2G: null,
    meanLetKeVUm: letCount > 0 ? letSum / letCount : null,
    maxLetKeVUm: letCount > 0 ? maxLet : null,
    bins,
    modelFidelity: 'Approximate Model',
    status: 'COMPUTED',
    mechanismEnergyMap: mechMap,
  };
}

function simulateBetaSingle(
  type: 'beta_minus' | 'beta_plus',
  energyMeV: number,
  material: MaterialData,
  thicknessCm: number,
  rng: () => number,
  recordDetails: boolean
): SingleTrackInternal {
  const csdaRange = computeCsdaRangeCm(material, type, energyMeV);
  const maxSteps = 160;
  const stepCm = Math.max(Math.min(thicknessCm, csdaRange) / 70, 1e-4);

  let x = 0;
  let y = 0;
  let z = 0;
  let dirX = 1;
  let dirY = 0;
  let dirZ = 0;
  let e = energyMeV;
  let deposited = 0;
  let escapedRad = 0;
  let maxDepth = 0;
  let letSum = 0;
  let letCount = 0;
  let maxLet = 0;
  let bremAccumulator = 0;
  let backscattered = false;

  const events: SimulationEvent[] = [];
  const secondaryTracks: SecondaryTrackSegment[] = [];
  const bins = makeEmptyBins(thicknessCm);
  const mechMap = new Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>();

  for (let i = 0; i < maxSteps && e > 0.01 && x >= 0 && x < thicknessCm; i++) {
    const stop = getChargedStoppingPower(material, type, e);
    const ds = Math.min(stepCm, Math.max(1e-5, (thicknessCm - x) / Math.max(0.15, Math.abs(dirX))));
    let dE = stop.linearMeVCm * ds * (0.9 + rng() * 0.2);
    if (dE > e) dE = e;

    const fracRad = stop.secondaryCm2G / Math.max(1e-9, stop.totalCm2G);
    const dERad = dE * fracRad;
    const dECol = dE - dERad;
    const dEIon = dECol * 0.7;
    const dEExc = dECol * 0.3;

    const preE = e;
    e = Math.max(0, e - dE);
    // Radiative Bremsstrahlung mostly escapes thin slabs unless absorbed; split 75% escaped / 25% local for thin educational slabs
    const bremEscaped = dERad * 0.75;
    const bremLocal = dERad * 0.25;
    deposited += dECol + bremLocal;
    escapedRad += bremEscaped;
    bremAccumulator += dERad;

    // Highland-like multiple scattering deflection scaled by Z and 1/E
    const rmsAngle = Math.min(
      0.55,
      0.045 * Math.sqrt(material.effectiveZ / 13) * Math.sqrt(ds / Math.max(0.02, csdaRange)) * (1 / Math.max(0.15, e))
    );
    const theta = rmsAngle * (0.4 + rng() * 1.4);
    const phi = rng() * Math.PI * 2;
    dirX = dirX * Math.cos(theta) + (rng() - 0.5) * Math.sin(theta) * 0.6;
    dirY += Math.sin(theta) * Math.cos(phi);
    dirZ += Math.sin(theta) * Math.sin(phi);
    const norm = Math.hypot(dirX, dirY, dirZ) || 1;
    dirX /= norm;
    dirY /= norm;
    dirZ /= norm;

    x += dirX * ds;
    y += dirY * ds;
    z += dirZ * ds;

    if (x < 0) {
      x = 0;
      backscattered = true;
      break;
    }
    if (x > thicknessCm) x = thicknessCm;
    maxDepth = Math.max(maxDepth, x);

    const ionPairs = Math.max(1, Math.round((dEIon * 1e6) / 35));
    addDepositionToBins(bins, thicknessCm, x, dECol + bremLocal, ionPairs);

    letSum += stop.letKeVUm;
    letCount += 1;
    if (stop.letKeVUm > maxLet) maxLet = stop.letKeVUm;

    recordMechEnergy(mechMap, 'ionization', { vi: 'Va chạm ion hóa', en: 'Collisional ionization' }, dEIon);
    recordMechEnergy(mechMap, 'excitation', { vi: 'Kích thích nguyên tử', en: 'Atomic excitation' }, dEExc);
    if (dERad > 0) {
      recordMechEnergy(mechMap, 'bremsstrahlung', { vi: 'Bức xạ hãm (Bremsstrahlung)', en: 'Bremsstrahlung radiation' }, dERad);
    }

    const emitBrem = bremAccumulator > Math.max(0.015, energyMeV * 0.04);
    if (emitBrem && recordDetails) {
      const rayLen = thicknessCm * 0.45;
      const bAngle = (rng() - 0.5) * 0.6;
      secondaryTracks.push({
        id: `brem_${i}`,
        kind: 'bremsstrahlung',
        label: `γ_brem (${(bremAccumulator * 1000).toFixed(0)} keV)`,
        originCm: [x, y, z],
        endCm: [
          Math.min(thicknessCm * 1.15, x + Math.cos(bAngle) * rayLen),
          y + Math.sin(bAngle) * rayLen,
          z + (rng() - 0.5) * rayLen * 0.4,
        ],
        energyMeV: bremAccumulator,
        colorHex: '#F472B6',
      });
      bremAccumulator = 0;
    }

    const mechId: InteractionMechanismId = emitBrem
      ? 'bremsstrahlung'
      : dECol > 0.02
        ? 'ionization'
        : 'excitation';
    const mechLabel: BilingualText =
      mechId === 'bremsstrahlung'
        ? { vi: 'Bức xạ hãm Bremsstrahlung', en: 'Bremsstrahlung emission' }
        : mechId === 'ionization'
          ? { vi: 'Ion hóa va chạm (Møller/Bhabha)', en: 'Collisional ionization' }
          : { vi: 'Kích thích & tán xạ nhiều lần', en: 'Excitation & multiple scattering' };

    if (recordDetails && (i % 2 === 0 || emitBrem || e <= 0.02 || x >= thicknessCm - 1e-6)) {
      events.push({
        id: `beta_ev_${i}`,
        stepIndex: events.length,
        pathFraction: 0,
        positionCm: [x, y, z],
        mechanism: mechId,
        mechanismLabel: mechLabel,
        preEnergyMeV: preE,
        postEnergyMeV: e,
        energyTransferredMeV: dE,
        energyDepositedLocalMeV: dECol + bremLocal,
        scatteringAngleDeg: theta * (180 / Math.PI),
        secondaryDescription: emitBrem
          ? { vi: 'Phát photon hãm Bremsstrahlung', en: 'Bremsstrahlung photon emitted' }
          : { vi: `~${ionPairs.toLocaleString()} cặp ion`, en: `~${ionPairs.toLocaleString()} ion pairs` },
        ionizationClusterCount: Math.min(8, Math.max(1, Math.round(stop.letKeVUm * 2))),
        modelFidelity: 'Approximate Model',
        status: type === 'beta_plus' ? 'APPROXIMATE' : 'COMPUTED',
      });
    }
  }

  // Stop residual inside slab
  if (!backscattered && x < thicknessCm && e > 0) {
    deposited += e;
    addDepositionToBins(bins, thicknessCm, x, e, 1);
    recordMechEnergy(mechMap, 'ionization', { vi: 'Va chạm ion hóa', en: 'Collisional ionization' }, e);
    e = 0;
  }

  // Positron annihilation at rest inside slab
  if (type === 'beta_plus' && !backscattered && x < thicknessCm) {
    const annOffset = thicknessCm * 0.4;
    if (recordDetails) {
      secondaryTracks.push(
        {
          id: 'ann_gamma_1',
          kind: 'annihilation_gamma',
          label: 'γ₁ (0.511 MeV)',
          originCm: [x, y, z],
          endCm: [Math.min(thicknessCm * 1.1, x + annOffset * 0.5), y + annOffset, z],
          energyMeV: ME_C2_MEV,
          colorHex: '#C084FC',
        },
        {
          id: 'ann_gamma_2',
          kind: 'annihilation_gamma',
          label: 'γ₂ (0.511 MeV)',
          originCm: [x, y, z],
          endCm: [Math.max(-thicknessCm * 0.1, x - annOffset * 0.5), y - annOffset, z],
          energyMeV: ME_C2_MEV,
          colorHex: '#C084FC',
        }
      );
      events.push({
        id: 'beta_annihilation',
        stepIndex: events.length,
        pathFraction: 1,
        positionCm: [x, y, z],
        mechanism: 'positron_annihilation',
        mechanismLabel: { vi: 'Hủy cặp Positron (e⁺ + e⁻ → 2γ)', en: 'Positron Annihilation (e⁺ + e⁻ → 2γ)' },
        preEnergyMeV: 0,
        postEnergyMeV: 0,
        energyTransferredMeV: 2 * ME_C2_MEV,
        energyDepositedLocalMeV: 0,
        scatteringAngleDeg: 180,
        secondaryDescription: {
          vi: 'Phát 2 photon hủy cặp 0.511 MeV (từ khối lượng nghỉ e⁺e⁻)',
          en: 'Emits two 0.511 MeV annihilation gammas (from e⁺e⁻ rest mass)',
        },
        ionizationClusterCount: 0,
        modelFidelity: 'Analytical Model',
        status: 'APPROXIMATE',
      });
    }
  }

  const transmitted = !backscattered && x >= thicknessCm - 1e-7 && e > 0;
  const nEv = events.length;
  events.forEach((ev, idx) => {
    ev.pathFraction = nEv > 1 ? (idx + 1) / nEv : 1;
  });

  return {
    events,
    secondaryTracks,
    remainingEnergyMeV: e + escapedRad,
    depositedEnergyMeV: deposited,
    escapedEnergyMeV: escapedRad,
    transmitted,
    uncollidedTransmitted: false,
    backscattered,
    penetrationDepthCm: maxDepth,
    csdaOrMfpCm: csdaRange,
    attenuationRatio: transmitted ? e / energyMeV : 0,
    attenuationCoeffCmInv: csdaRange > 0 ? 1 / csdaRange : 0,
    massAttenCm2G: null,
    meanLetKeVUm: letCount > 0 ? letSum / letCount : null,
    maxLetKeVUm: letCount > 0 ? maxLet : null,
    bins,
    modelFidelity: 'Approximate Model',
    status: type === 'beta_plus' ? 'APPROXIMATE' : 'COMPUTED',
    mechanismEnergyMap: mechMap,
  };
}

function simulateGammaSingle(
  energyMeV: number,
  material: MaterialData,
  thicknessCm: number,
  rng: () => number,
  recordDetails: boolean
): SingleTrackInternal {
  const initialAtten = getPhotonAttenuation(material, energyMeV);
  const analyticalTransmission = Math.exp(-initialAtten.linearMuCmInv * thicknessCm);

  let x = 0;
  let y = 0;
  let z = 0;
  let dirX = 1;
  let dirY = 0;
  let dirZ = 0;
  let e = energyMeV;
  let deposited = 0;
  let escapedScattered = 0;
  let maxDepth = 0;
  let transmitted = false;
  let uncollidedTransmitted = false;
  let backscattered = false;

  const events: SimulationEvent[] = [];
  const secondaryTracks: SecondaryTrackSegment[] = [];
  const bins = makeEmptyBins(thicknessCm);
  const mechMap = new Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>();

  for (let step = 0; step < 36 && e > 0.01; step++) {
    const att = getPhotonAttenuation(material, e);
    if (att.linearMuCmInv <= 0) {
      x = thicknessCm;
      transmitted = true;
      if (step === 0) uncollidedTransmitted = true;
      break;
    }

    const u = Math.max(1e-9, rng());
    const freePath = -Math.log(u) / att.linearMuCmInv;
    const nextX = x + dirX * freePath;
    const nextY = y + dirY * freePath;
    const nextZ = z + dirZ * freePath;

    if (nextX >= thicknessCm) {
      x = thicknessCm;
      maxDepth = thicknessCm;
      transmitted = true;
      if (step === 0) {
        uncollidedTransmitted = true;
      } else {
        escapedScattered = e;
      }
      break;
    }

    if (nextX < 0) {
      x = 0;
      backscattered = true;
      escapedScattered = e;
      break;
    }

    x = nextX;
    y = nextY;
    z = nextZ;
    maxDepth = Math.max(maxDepth, x);

    const pTotal = att.totalMassCm2G;
    const rBranch = rng() * pTotal;

    if (rBranch < att.photoelectricCm2G) {
      // Photoelectric absorption: full photon energy transferred to photoelectron & local X-ray cascade
      const preE = e;
      deposited += preE;
      e = 0;
      const ionPairs = Math.round((preE * 1e6) / 34);
      addDepositionToBins(bins, thicknessCm, x, preE, ionPairs);
      recordMechEnergy(mechMap, 'photoelectric', { vi: 'Hiệu ứng Quang điện', en: 'Photoelectric Effect' }, preE);

      if (recordDetails) {
        events.push({
          id: `gamma_pe_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'photoelectric',
          mechanismLabel: { vi: 'Hiệu ứng Quang điện (Hấp thụ hoàn toàn)', en: 'Photoelectric Absorption' },
          preEnergyMeV: preE,
          postEnergyMeV: 0,
          energyTransferredMeV: preE,
          energyDepositedLocalMeV: preE,
          scatteringAngleDeg: 0,
          secondaryDescription: {
            vi: `Electron quang điện T_e ≈ ${preE.toFixed(3)} MeV`,
            en: `Photoelectron T_e ≈ ${preE.toFixed(3)} MeV`,
          },
          ionizationClusterCount: Math.min(12, Math.max(2, Math.round(preE * 8))),
          modelFidelity: 'Monte Carlo Model',
          status: 'COMPUTED',
        });
      }
      break;
    } else if (rBranch < att.photoelectricCm2G + att.comptonCm2G) {
      // Compton scattering using Klein-Nishina
      const preE = e;
      const compton = sampleComptonKleinNishina(preE, rng);
      const recoilE = compton.recoilElectronMeV;
      deposited += recoilE;
      e = compton.scatteredEnergyMeV;

      const ionPairs = Math.max(1, Math.round((recoilE * 1e6) / 34));
      addDepositionToBins(bins, thicknessCm, x, recoilE, ionPairs);
      recordMechEnergy(mechMap, 'compton', { vi: 'Tán xạ Compton', en: 'Compton Scattering' }, recoilE);

      // Update direction vector using polar thetaRad and random azimuth phi
      const phi = rng() * Math.PI * 2;
      const sinT = Math.sin(compton.thetaRad);
      const cosT = compton.cosTheta;
      const oldDx = dirX;
      const oldDy = dirY;
      const oldDz = dirZ;
      const perpMag = Math.hypot(oldDy, oldDz);
      if (perpMag < 1e-6) {
        dirX = cosT * oldDx;
        dirY = sinT * Math.cos(phi);
        dirZ = sinT * Math.sin(phi);
      } else {
        dirX = cosT * oldDx + sinT * (oldDx * oldDz * Math.cos(phi) - oldDy * Math.sin(phi)) / Math.hypot(oldDy, oldDz);
        dirY = cosT * oldDy + sinT * (oldDy * oldDz * Math.cos(phi) + oldDx * Math.sin(phi)) / Math.hypot(oldDy, oldDz);
        dirZ = cosT * oldDz - sinT * perpMag * Math.cos(phi);
      }
      const norm = Math.hypot(dirX, dirY, dirZ) || 1;
      dirX /= norm;
      dirY /= norm;
      dirZ /= norm;

      if (recordDetails) {
        events.push({
          id: `gamma_comp_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'compton',
          mechanismLabel: { vi: 'Tán xạ Compton (Klein–Nishina)', en: 'Compton Scattering (Klein–Nishina)' },
          preEnergyMeV: preE,
          postEnergyMeV: e,
          energyTransferredMeV: recoilE,
          energyDepositedLocalMeV: recoilE,
          scatteringAngleDeg: (compton.thetaRad * 180) / Math.PI,
          secondaryDescription: {
            vi: `e⁻ giật lùi ${recoilE.toFixed(3)} MeV · γ′ ${e.toFixed(3)} MeV`,
            en: `Recoil e⁻ ${recoilE.toFixed(3)} MeV · γ′ ${e.toFixed(3)} MeV`,
          },
          ionizationClusterCount: Math.min(10, Math.max(1, Math.round(recoilE * 7))),
          modelFidelity: 'Monte Carlo Model',
          status: 'COMPUTED',
        });
      }
    } else {
      // Pair production (strictly E > 1.022 MeV)
      const preE = e;
      const excessKinetic = Math.max(0, preE - PAIR_THRESHOLD_MEV);
      const split = 0.25 + rng() * 0.5;
      const eElectron = excessKinetic * split;
      const ePositron = excessKinetic * (1 - split);
      // Pair kinetic energy deposits locally; annihilation photons (1.022 MeV) escape or partially re-deposit
      const localAnnReabsorb = Math.min(2 * ME_C2_MEV, (1 - Math.exp(-getPhotonAttenuation(material, ME_C2_MEV).linearMuCmInv * thicknessCm * 0.4)) * 2 * ME_C2_MEV);
      const pairDeposited = excessKinetic + localAnnReabsorb;
      const annEscaped = 2 * ME_C2_MEV - localAnnReabsorb;

      deposited += pairDeposited;
      escapedScattered += annEscaped;
      e = 0;

      const ionPairs = Math.max(2, Math.round((pairDeposited * 1e6) / 34));
      addDepositionToBins(bins, thicknessCm, x, pairDeposited, ionPairs);
      recordMechEnergy(mechMap, 'pair_production', { vi: 'Tạo cặp (e⁻ + e⁺)', en: 'Pair Production (e⁻ + e⁺)' }, pairDeposited);

      if (recordDetails) {
        const segScale = Math.min(thicknessCm * 0.25, 0.5);
        secondaryTracks.push(
          {
            id: `pair_e_${step}`,
            kind: 'pair_electron',
            label: `e⁻ (${eElectron.toFixed(2)} MeV)`,
            originCm: [x, y, z],
            endCm: [Math.min(thicknessCm, x + segScale), y + segScale * 0.4, z + segScale * 0.2],
            energyMeV: eElectron,
            colorHex: '#38BDF8',
          },
          {
            id: `pair_p_${step}`,
            kind: 'pair_positron',
            label: `e⁺ (${ePositron.toFixed(2)} MeV)`,
            originCm: [x, y, z],
            endCm: [Math.min(thicknessCm, x + segScale), y - segScale * 0.4, z - segScale * 0.2],
            energyMeV: ePositron,
            colorHex: '#A78BFA',
          },
          {
            id: `pair_ann1_${step}`,
            kind: 'annihilation_gamma',
            label: 'γ_ann (0.511 MeV)',
            originCm: [Math.min(thicknessCm, x + segScale), y - segScale * 0.4, z - segScale * 0.2],
            endCm: [Math.min(thicknessCm * 1.1, x + segScale * 2.1), y - segScale * 1.4, z],
            energyMeV: ME_C2_MEV,
            colorHex: '#C084FC',
          }
        );

        events.push({
          id: `gamma_pair_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'pair_production',
          mechanismLabel: { vi: 'Tạo cặp e⁻ + e⁺ (Ngưỡng > 1.022 MeV)', en: 'Pair Production (Threshold > 1.022 MeV)' },
          preEnergyMeV: preE,
          postEnergyMeV: 0,
          energyTransferredMeV: preE,
          energyDepositedLocalMeV: pairDeposited,
          scatteringAngleDeg: 0,
          secondaryDescription: {
            vi: `e⁻ (${eElectron.toFixed(2)} MeV) + e⁺ (${ePositron.toFixed(2)} MeV) → 2γ 0.511 MeV`,
            en: `e⁻ (${eElectron.toFixed(2)} MeV) + e⁺ (${ePositron.toFixed(2)} MeV) → 2×0.511 MeV γ`,
          },
          ionizationClusterCount: Math.min(14, Math.max(3, Math.round(excessKinetic * 5))),
          modelFidelity: 'Monte Carlo Model',
          status: 'COMPUTED',
        });
      }
      break;
    }
  }

  // If photon absorbed down below 0.01 MeV inside slab
  if (!transmitted && !backscattered && e > 0 && x < thicknessCm) {
    deposited += e;
    addDepositionToBins(bins, thicknessCm, x, e, 1);
    recordMechEnergy(mechMap, 'photoelectric', { vi: 'Hiệu ứng Quang điện', en: 'Photoelectric Effect' }, e);
    e = 0;
  }

  const remaining = transmitted ? e : escapedScattered;
  const nEv = events.length;
  events.forEach((ev, idx) => {
    ev.pathFraction = nEv > 1 ? (idx + 1) / nEv : 1;
  });

  return {
    events,
    secondaryTracks,
    remainingEnergyMeV: remaining,
    depositedEnergyMeV: deposited,
    escapedEnergyMeV: escapedScattered,
    transmitted,
    uncollidedTransmitted,
    backscattered,
    penetrationDepthCm: maxDepth,
    csdaOrMfpCm: initialAtten.meanFreePathCm,
    attenuationRatio: analyticalTransmission,
    attenuationCoeffCmInv: initialAtten.linearMuCmInv,
    massAttenCm2G: initialAtten.totalMassCm2G,
    meanLetKeVUm: null,
    maxLetKeVUm: null,
    bins,
    modelFidelity: 'Monte Carlo Model',
    status: 'COMPUTED',
    mechanismEnergyMap: mechMap,
  };
}

function simulateNeutronSingle(
  energyMeV: number,
  material: MaterialData,
  thicknessCm: number,
  rng: () => number,
  recordDetails: boolean
): SingleTrackInternal {
  const initMacro = getNeutronMacroscopicCrossSections(material, energyMeV);
  const analyticalUncollided = Math.exp(-initMacro.sigmaTotalCmInv * thicknessCm);
  const A = material.neutronData.effectiveMassA;
  const alphaParam = Math.pow((A - 1) / (A + 1), 2);

  let x = 0;
  let y = 0;
  let z = 0;
  let dirX = 1;
  let dirY = 0;
  let dirZ = 0;
  let e = energyMeV;
  let deposited = 0;
  let escaped = 0;
  let maxDepth = 0;
  let transmitted = false;
  let uncollidedTransmitted = false;
  let backscattered = false;

  const events: SimulationEvent[] = [];
  const secondaryTracks: SecondaryTrackSegment[] = [];
  const bins = makeEmptyBins(thicknessCm);
  const mechMap = new Map<InteractionMechanismId, { label: BilingualText; energy: number; count: number }>();

  for (let step = 0; step < 120 && e > 0; step++) {
    const macro = getNeutronMacroscopicCrossSections(material, e);
    if (macro.sigmaTotalCmInv <= 0) {
      x = thicknessCm;
      transmitted = true;
      if (step === 0) uncollidedTransmitted = true;
      break;
    }

    const freePath = -Math.log(Math.max(1e-9, rng())) / macro.sigmaTotalCmInv;
    const nextX = x + dirX * freePath;
    const nextY = y + dirY * freePath;
    const nextZ = z + dirZ * freePath;

    if (nextX >= thicknessCm) {
      x = thicknessCm;
      maxDepth = thicknessCm;
      transmitted = true;
      if (step === 0) uncollidedTransmitted = true;
      break;
    }
    if (nextX < 0) {
      x = 0;
      backscattered = true;
      escaped = e;
      break;
    }

    x = nextX;
    y = nextY;
    z = nextZ;
    maxDepth = Math.max(maxDepth, x);

    const draw = rng() * macro.sigmaTotalCmInv;
    if (draw < macro.sigmaElasticCmInv) {
      // Elastic scattering (isotropic in CM frame; thermalized neutrons at <= 0.0253 eV scatter iso-energetically on average)
      const preE = e;
      const cosThetaCm = 2 * rng() - 1;
      const rawPostE = 0.5 * preE * ((1 + alphaParam) + (1 - alphaParam) * cosThetaCm);
      const postE = preE <= 2.53e-8 ? preE : Math.max(2.53e-8, rawPostE);
      const dE = Math.max(0, preE - postE);
      deposited += dE;
      e = postE;

      const cosLab = (1 + A * cosThetaCm) / Math.sqrt(1 + 2 * A * cosThetaCm + A * A);
      const thetaLab = Math.acos(Math.max(-1, Math.min(1, cosLab)));
      const phi = rng() * Math.PI * 2;
      dirX = Math.cos(thetaLab) * dirX + (rng() - 0.5) * Math.sin(thetaLab);
      dirY += Math.sin(thetaLab) * Math.cos(phi);
      dirZ += Math.sin(thetaLab) * Math.sin(phi);
      const norm = Math.hypot(dirX, dirY, dirZ) || 1;
      dirX /= norm;
      dirY /= norm;
      dirZ /= norm;

      const ionPairs = Math.max(0, Math.round((dE * 1e6) / 40));
      addDepositionToBins(bins, thicknessCm, x, dE, ionPairs);
      recordMechEnergy(mechMap, 'elastic_scattering', { vi: 'Tán xạ đàn hồi', en: 'Elastic Scattering' }, dE);

      if (recordDetails) {
        events.push({
          id: `n_el_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'elastic_scattering',
          mechanismLabel: { vi: 'Tán xạ đàn hồi hạt nhân', en: 'Nuclear Elastic Scattering' },
          preEnergyMeV: preE,
          postEnergyMeV: e,
          energyTransferredMeV: dE,
          energyDepositedLocalMeV: dE,
          scatteringAngleDeg: thetaLab * (180 / Math.PI),
          secondaryDescription: {
            vi: `Hạt nhân giật lùi (A≈${A.toFixed(0)}) nhận ${dE.toFixed(4)} MeV`,
            en: `Recoil nucleus (A≈${A.toFixed(0)}) receives ${dE.toFixed(4)} MeV`,
          },
          ionizationClusterCount: Math.min(8, Math.max(1, Math.round(dE * 4))),
          modelFidelity: 'Monte Carlo Model',
          status: 'APPROXIMATE',
        });
      }
    } else if (draw < macro.sigmaElasticCmInv + macro.sigmaInelasticCmInv) {
      // Inelastic scattering above threshold
      const preE = e;
      const exLevel = material.neutronData.inelasticThresholdMeV;
      const dE = Math.min(preE * 0.65, exLevel * (0.75 + 0.25 * rng()));
      deposited += dE;
      e = Math.max(2.53e-8, preE - dE);

      const theta = Math.acos(2 * rng() - 1);
      const phi = rng() * Math.PI * 2;
      dirX = Math.cos(theta);
      dirY = Math.sin(theta) * Math.cos(phi);
      dirZ = Math.sin(theta) * Math.sin(phi);

      addDepositionToBins(bins, thicknessCm, x, dE, Math.round((dE * 1e6) / 45));
      recordMechEnergy(mechMap, 'inelastic_scattering', { vi: 'Tán xạ không đàn hồi', en: 'Inelastic Scattering' }, dE);

      if (recordDetails) {
        secondaryTracks.push({
          id: `n_inel_g_${step}`,
          kind: 'capture_gamma',
          label: `γ_inel (${exLevel.toFixed(2)} MeV)`,
          originCm: [x, y, z],
          endCm: [Math.min(thicknessCm * 1.1, x + thicknessCm * 0.35), y + thicknessCm * 0.25, z],
          energyMeV: exLevel,
          colorHex: '#22D3EE',
        });
        events.push({
          id: `n_inel_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'inelastic_scattering',
          mechanismLabel: { vi: 'Tán xạ không đàn hồi (n,n′γ)', en: 'Inelastic Scattering (n,n′γ)' },
          preEnergyMeV: preE,
          postEnergyMeV: e,
          energyTransferredMeV: dE,
          energyDepositedLocalMeV: dE,
          scatteringAngleDeg: theta * (180 / Math.PI),
          secondaryDescription: {
            vi: `Kích thích hạt nhân & phát photon γ (${exLevel.toFixed(2)} MeV)`,
            en: `Nuclear excitation & prompt γ (${exLevel.toFixed(2)} MeV)`,
          },
          ionizationClusterCount: 2,
          modelFidelity: 'Monte Carlo Model',
          status: 'APPROXIMATE',
        });
      }
    } else if (draw < macro.sigmaElasticCmInv + macro.sigmaInelasticCmInv + macro.sigmaCaptureCmInv) {
      // Radiative capture (n, gamma)
      const preE = e;
      deposited += preE;
      e = 0;
      addDepositionToBins(bins, thicknessCm, x, preE, 1);
      recordMechEnergy(mechMap, 'neutron_capture', { vi: 'Bắt bức xạ (n,γ)', en: 'Radiative Capture (n,γ)' }, preE);

      if (recordDetails) {
        secondaryTracks.push({
          id: `n_cap_g_${step}`,
          kind: 'capture_gamma',
          label: `γ_capture (${material.neutronData.captureGammaMeV.toFixed(2)} MeV)`,
          originCm: [x, y, z],
          endCm: [Math.min(thicknessCm * 1.1, x + thicknessCm * 0.4), y - thicknessCm * 0.3, z + thicknessCm * 0.15],
          energyMeV: material.neutronData.captureGammaMeV,
          colorHex: '#FBBF24',
        });
        events.push({
          id: `n_cap_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'neutron_capture',
          mechanismLabel: { vi: 'Bắt Neutron bức xạ (n,γ)', en: 'Neutron Radiative Capture (n,γ)' },
          preEnergyMeV: preE,
          postEnergyMeV: 0,
          energyTransferredMeV: preE,
          energyDepositedLocalMeV: preE,
          scatteringAngleDeg: 0,
          secondaryDescription: {
            vi: `Hấp thụ neutron · phát γ (${material.neutronData.captureGammaMeV.toFixed(2)} MeV)`,
            en: `Neutron absorbed · prompt γ (${material.neutronData.captureGammaMeV.toFixed(2)} MeV)`,
          },
          ionizationClusterCount: 3,
          modelFidelity: 'Monte Carlo Model',
          status: 'APPROXIMATE',
        });
      }
      break;
    } else {
      // Neutron-induced nuclear reaction (e.g., 10B(n,alpha)7Li educational channel)
      const preE = e;
      deposited += preE;
      e = 0;
      addDepositionToBins(bins, thicknessCm, x, preE, 15);
      recordMechEnergy(mechMap, 'neutron_reaction', { vi: 'Phản ứng hạt nhân (n,α)', en: 'Neutron-Induced Reaction (n,α)' }, preE);

      if (recordDetails) {
        secondaryTracks.push({
          id: `n_rxn_a_${step}`,
          kind: 'recoil_ion',
          label: 'α / ⁷Li recoil (Q-value)',
          originCm: [x, y, z],
          endCm: [Math.min(thicknessCm, x + thicknessCm * 0.08), y + thicknessCm * 0.08, z],
          energyMeV: 2.31,
          colorHex: '#F59E0B',
        });
        events.push({
          id: `n_rxn_${step}`,
          stepIndex: events.length,
          pathFraction: 0,
          positionCm: [x, y, z],
          mechanism: 'neutron_reaction',
          mechanismLabel: { vi: 'Phản ứng hạt nhân cảm ứng', en: 'Neutron-Induced Reaction' },
          preEnergyMeV: preE,
          postEnergyMeV: 0,
          energyTransferredMeV: preE,
          energyDepositedLocalMeV: preE,
          scatteringAngleDeg: 0,
          secondaryDescription: material.neutronData.reactionChannelLabel,
          ionizationClusterCount: 10,
          modelFidelity: 'Monte Carlo Model',
          status: 'APPROXIMATE',
        });
      }
      break;
    }
  }

  if (!transmitted && !backscattered && e > 0) {
    deposited += e;
    addDepositionToBins(bins, thicknessCm, x, e, 1);
    recordMechEnergy(mechMap, 'elastic_scattering', { vi: 'Tán xạ đàn hồi', en: 'Elastic Scattering' }, e);
    e = 0;
  }

  const remaining = transmitted ? e : escaped;
  const nEv = events.length;
  events.forEach((ev, idx) => {
    ev.pathFraction = nEv > 1 ? (idx + 1) / nEv : 1;
  });

  return {
    events,
    secondaryTracks,
    remainingEnergyMeV: remaining,
    depositedEnergyMeV: deposited,
    escapedEnergyMeV: escaped,
    transmitted,
    uncollidedTransmitted,
    backscattered,
    penetrationDepthCm: maxDepth,
    csdaOrMfpCm: initMacro.meanFreePathCm,
    attenuationRatio: analyticalUncollided,
    attenuationCoeffCmInv: initMacro.sigmaTotalCmInv,
    massAttenCm2G: initMacro.sigmaTotalCmInv / material.densityGcm3,
    meanLetKeVUm: null,
    maxLetKeVUm: null,
    bins,
    modelFidelity: 'Monte Carlo Model',
    status: 'APPROXIMATE',
    mechanismEnergyMap: mechMap,
  };
}

function runSingleInternal(
  params: SimulationParameters,
  material: MaterialData,
  rng: () => number,
  recordDetails: boolean
): SingleTrackInternal {
  if (params.radiationType === 'alpha') {
    return simulateAlphaSingle(params.energyMeV, material, params.thicknessCm, rng, recordDetails);
  }
  if (params.radiationType === 'beta_minus' || params.radiationType === 'beta_plus') {
    return simulateBetaSingle(
      params.radiationType,
      params.energyMeV,
      material,
      params.thicknessCm,
      rng,
      recordDetails
    );
  }
  if (params.radiationType === 'gamma') {
    return simulateGammaSingle(params.energyMeV, material, params.thicknessCm, rng, recordDetails);
  }
  return simulateNeutronSingle(params.energyMeV, material, params.thicknessCm, rng, recordDetails);
}

export function runBatchMonteCarlo(
  params: SimulationParameters,
  material: MaterialData
): BatchMonteCarloResult {
  const histories = Math.min(MAX_BATCH_HISTORIES, Math.max(10, Math.round(params.batchHistories)));
  const rng = createSeededRng(params.seed + 7919);

  let transmittedCount = 0;
  let uncollidedCount = 0;
  let absorbedCount = 0;
  let backscatteredCount = 0;
  let sumDep = 0;
  let sumDepSq = 0;
  let sumRem = 0;
  let sumEvents = 0;
  const mechanismCounts: Record<string, number> = {};
  const meanBins = makeEmptyBins(params.thicknessCm);

  for (let h = 0; h < histories; h++) {
    const run = runSingleInternal(params, material, rng, true);
    if (run.transmitted) transmittedCount++;
    if (run.uncollidedTransmitted) uncollidedCount++;
    if (!run.transmitted && !run.backscattered) absorbedCount++;
    else if (run.backscattered) backscatteredCount++;

    sumDep += run.depositedEnergyMeV;
    sumDepSq += run.depositedEnergyMeV * run.depositedEnergyMeV;
    sumRem += run.remainingEnergyMeV;
    sumEvents += run.events.length;

    for (const [mechId, info] of run.mechanismEnergyMap.entries()) {
      mechanismCounts[mechId] = (mechanismCounts[mechId] ?? 0) + info.count;
    }

    for (let b = 0; b < DEPTH_BIN_COUNT; b++) {
      meanBins[b].depositedMeV += run.bins[b].depositedMeV;
      meanBins[b].ionizationCount += run.bins[b].ionizationCount;
    }
  }

  const transmissionFraction = transmittedCount / histories;
  const uncollidedTransmissionFraction = uncollidedCount / histories;
  const stdErrBase =
    params.radiationType === 'gamma' || params.radiationType === 'neutron'
      ? uncollidedTransmissionFraction
      : transmissionFraction;
  const transmissionStdErr = Math.sqrt(
    Math.max(0, (stdErrBase * (1 - stdErrBase)) / histories)
  );
  const meanDepositedMeV = sumDep / histories;
  const varianceDep = Math.max(0, sumDepSq / histories - meanDepositedMeV * meanDepositedMeV);
  const stdDepositedMeV = Math.sqrt(varianceDep);
  const meanRemainingMeV = sumRem / histories;
  const meanEventsPerHistory = sumEvents / histories;

  const binWidthUm = (params.thicknessCm / DEPTH_BIN_COUNT) * 1e4;
  for (let b = 0; b < DEPTH_BIN_COUNT; b++) {
    meanBins[b].depositedMeV /= histories;
    meanBins[b].ionizationCount /= histories;
    meanBins[b].localLetKeVUm = (meanBins[b].depositedMeV * 1000) / Math.max(1e-6, binWidthUm);
  }

  let analyticalTransmission: number | null = null;
  if (params.radiationType === 'gamma') {
    const att = getPhotonAttenuation(material, params.energyMeV);
    analyticalTransmission = Math.exp(-att.linearMuCmInv * params.thicknessCm);
  } else if (params.radiationType === 'neutron') {
    const mac = getNeutronMacroscopicCrossSections(material, params.energyMeV);
    analyticalTransmission = Math.exp(-mac.sigmaTotalCmInv * params.thicknessCm);
  }

  const slabVolumeCm3 = params.thicknessCm * params.beamAreaCm2;
  const slabMassKg = (material.densityGcm3 * slabVolumeCm3) / 1000;
  const absorbedDoseGyTotalBatch =
    slabMassKg > 0 ? (sumDep * MEV_TO_JOULE) / slabMassKg : null;

  return {
    histories,
    transmittedCount,
    uncollidedCount,
    absorbedCount,
    backscatteredCount,
    transmissionFraction,
    uncollidedTransmissionFraction,
    transmissionStdErr,
    analyticalTransmission,
    meanDepositedMeV,
    stdDepositedMeV,
    meanRemainingMeV,
    meanEventsPerHistory,
    absorbedDoseGyTotalBatch,
    mechanismCounts,
    depthBinsMeanMeV: meanBins,
    modelFidelity: 'Monte Carlo Model',
    status: params.radiationType === 'neutron' || params.radiationType === 'beta_plus' ? 'APPROXIMATE' : 'COMPUTED',
  };
}

export function runRadiationSimulation(params: SimulationParameters): SimulationResult {
  const validation = validateSimulationParams(params);
  const particle: RadiationParticleData =
    RADIATION_PARTICLES[params.radiationType] ?? RADIATION_PARTICLES.gamma;
  const material: MaterialData =
    MATERIAL_BY_ID[params.materialId] ?? MATERIALS_LIBRARY[0];

  if (!validation.valid) {
    const emptyDep: EnergyDepositionData = {
      initialEnergyMeV: params.energyMeV,
      remainingEnergyMeV: 0,
      depositedEnergyMeV: 0,
      escapedEnergyMeV: 0,
      energyBalanceResidualMeV: 0,
      transmitted: false,
      penetrationDepthCm: 0,
      csdaOrMfpCm: 0,
      attenuationRatio: 0,
      attenuationCoefficientCmInv: 0,
      massAttenuationCm2G: null,
      meanLetKeVUm: null,
      maxLetKeVUm: null,
      slabMassKg: 0,
      absorbedDoseGyPerParticle: null,
      absorbedDoseStatus: 'UNVALIDATED',
      distribution: [],
      depthBins: makeEmptyBins(Math.max(0.01, params.thicknessCm || 1)),
    };

    return {
      dataVersion: R04_DATA_VERSION,
      params,
      particle,
      material,
      events: [],
      secondaryTracks: [],
      deposition: emptyDep,
      batch: null,
      modelFidelity: 'Analytical Model',
      overallStatus: 'UNVALIDATED',
      warnings: validation.warnings,
      errors: validation.errors,
    };
  }

  const rng = createSeededRng(params.seed);
  const single = runSingleInternal(params, material, rng, true);

  const distribution: EnergyDistributionEntry[] = Array.from(
    single.mechanismEnergyMap.entries()
  ).map(([mechanism, item]) => ({
    mechanism,
    label: item.label,
    energyMeV: item.energy,
    fraction:
      single.depositedEnergyMeV + single.escapedEnergyMeV > 0
        ? item.energy / (single.depositedEnergyMeV + single.escapedEnergyMeV)
        : 0,
    eventCount: item.count,
  }));

  const slabVolumeCm3 = params.thicknessCm * params.beamAreaCm2;
  const slabMassKg = (material.densityGcm3 * slabVolumeCm3) / 1000;
  const absorbedDoseGyPerParticle =
    slabMassKg > 0 ? (single.depositedEnergyMeV * MEV_TO_JOULE) / slabMassKg : null;

  const balanceResidual = Math.abs(
    params.energyMeV - (single.remainingEnergyMeV + single.depositedEnergyMeV)
  );

  const deposition: EnergyDepositionData = {
    initialEnergyMeV: params.energyMeV,
    remainingEnergyMeV: single.remainingEnergyMeV,
    depositedEnergyMeV: single.depositedEnergyMeV,
    escapedEnergyMeV: single.escapedEnergyMeV,
    energyBalanceResidualMeV: balanceResidual,
    transmitted: single.transmitted,
    penetrationDepthCm: single.penetrationDepthCm,
    csdaOrMfpCm: single.csdaOrMfpCm,
    attenuationRatio: single.attenuationRatio,
    attenuationCoefficientCmInv: single.attenuationCoeffCmInv,
    massAttenuationCm2G: single.massAttenCm2G,
    meanLetKeVUm: single.meanLetKeVUm,
    maxLetKeVUm: single.maxLetKeVUm,
    slabMassKg,
    absorbedDoseGyPerParticle,
    absorbedDoseStatus: absorbedDoseGyPerParticle !== null ? single.status : 'UNVALIDATED',
    distribution,
    depthBins: single.bins,
  };

  const batch = params.runMode === 'batch' ? runBatchMonteCarlo(params, material) : null;

  return {
    dataVersion: R04_DATA_VERSION,
    params,
    particle,
    material,
    events: single.events,
    secondaryTracks: single.secondaryTracks,
    deposition,
    batch,
    modelFidelity: params.runMode === 'batch' ? 'Monte Carlo Model' : single.modelFidelity,
    overallStatus: single.status,
    warnings: validation.warnings,
    errors: [],
  };
}
