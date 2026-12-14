import {
  ALPHA_S_MZ,
  COLOR_CHARGE_META,
  CURATED_HADRONS,
  MZ_MASS_GEV,
  QUARK_BY_ID,
} from '../data/quarkData';
import type {
  BilingualText,
  CustomHadronEvaluation,
  HadronFamily,
  HadronQuarkSlot,
  InteractionForceChannel,
  QuarkFlavorId,
  QuarkScientificStatus,
  ReactionConservationResult,
  ReactionParticipant,
} from '../types';

export const HBAR_C_MEV_FM = 197.3269804; // CODATA 2022 exact derived ħc in MeV·fm
export const MEV_TO_JOULES = 1.602176634e-13;
export const MEV_C2_TO_KG = 1.78266192e-30;

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function formatThirdsValue(thirds: number, unit = 'e'): string {
  if (thirds === 0) return '0';
  const sign = thirds > 0 ? '+' : '−';
  const absT = Math.abs(thirds);
  if (absT % 3 === 0) {
    const whole = absT / 3;
    return unit ? `${sign}${whole} ${unit}` : `${sign}${whole}`;
  }
  const divisor = gcd(absT, 3);
  const num = absT / divisor;
  const den = 3 / divisor;
  return unit ? `${sign}${num}/${den} ${unit}` : `${sign}${num}/${den}`;
}

function buildCanonicalValenceKey(slots: HadronQuarkSlot[]): string {
  return slots
    .map((s) => `${s.flavor}:${s.isAnti ? '1' : '0'}`)
    .sort()
    .join('|');
}

function formatValenceFormula(slots: HadronQuarkSlot[]): string {
  const antiMap: Record<QuarkFlavorId, string> = {
    u: 'ū',
    d: 'd̄',
    c: 'c̄',
    s: 's̄',
    t: 't̄',
    b: 'b̄',
  };
  return slots.map((s) => (s.isAnti ? antiMap[s.flavor] : s.flavor)).join('');
}

export function evaluateCustomHadron(
  family: HadronFamily,
  rawSlots: HadronQuarkSlot[]
): CustomHadronEvaluation {
  const expectedCount = family === 'baryon' ? 3 : 2;
  const slots = rawSlots.slice(0, expectedCount);

  let electricChargeThirds = 0;
  let baryonNumberThirds = 0;
  let currentMassSumMeV = 0;
  let constituentMassSumMeV = 0;
  let strangeness = 0;
  let charm = 0;
  let bottomness = 0;
  let hasTop = false;
  const colorVec: [number, number, number] = [0, 0, 0];

  for (const slot of slots) {
    const q = QUARK_BY_ID[slot.flavor];
    const sign = slot.isAnti ? -1 : 1;
    electricChargeThirds += sign * q.electricChargeThirds;
    baryonNumberThirds += sign * 1;
    currentMassSumMeV += q.currentMassMeV;
    constituentMassSumMeV += q.constituentMassMeV ?? q.currentMassMeV;
    if (slot.flavor === 't') hasTop = true;

    const qn = slot.isAnti ? q.antiparticleQuantumNumbers : q.quantumNumbers;
    strangeness += qn.strangeness;
    charm += qn.charm;
    bottomness += qn.bottomness;

    const cVec = COLOR_CHARGE_META[slot.color].rgbVector;
    colorVec[0] += cVec[0];
    colorVec[1] += cVec[1];
    colorVec[2] += cVec[2];
  }

  let validColorSinglet = false;
  let colorDiagnostic: BilingualText;

  if (family === 'baryon') {
    const allQuarks = slots.length === 3 && slots.every((s) => !s.isAnti);
    const allAntiQuarks = slots.length === 3 && slots.every((s) => s.isAnti);
    const allNormalColors =
      colorVec[0] === 1 && colorVec[1] === 1 && colorVec[2] === 1;
    const allAntiColors =
      colorVec[0] === -1 && colorVec[1] === -1 && colorVec[2] === -1;

    if (slots.length !== 3) {
      colorDiagnostic = {
        vi: 'Baryon chuẩn cần đúng 3 vị trí quark.',
        en: 'A standard baryon requires exactly 3 quark slots.',
      };
    } else if (allQuarks && allNormalColors) {
      validColorSinglet = true;
      colorDiagnostic = {
        vi: 'Đơn sắc màu hợp lệ (r + g + b = trắng QCD): cấu hình baryon ổn định về mặt màu SU(3)_c.',
        en: 'Valid color singlet (r + g + b = QCD white): SU(3)_c color-neutral baryon configuration.',
      };
    } else if (allAntiQuarks && allAntiColors) {
      validColorSinglet = true;
      colorDiagnostic = {
        vi: 'Đơn sắc màu phản baryon hợp lệ (r̄ + ḡ + b̄ = trắng QCD).',
        en: 'Valid antibaryon color singlet (r̄ + ḡ + b̄ = QCD white).',
      };
    } else {
      colorDiagnostic = {
        vi: `Chưa trung hòa màu SU(3)_c (vector r,g,b = [${colorVec.join(', ')}]). Baryon qqq bắt buộc phải có đủ 1 Đỏ, 1 Lục và 1 Lam.`,
        en: `Not SU(3)_c color neutral (color vector [${colorVec.join(', ')}]). A qqq baryon requires exactly one r, one g, and one b.`,
      };
    }
  } else {
    const hasQuarkAndAnti =
      slots.length === 2 &&
      ((!slots[0].isAnti && slots[1].isAnti) || (slots[0].isAnti && !slots[1].isAnti));
    const colorAntiMatch =
      slots.length === 2 &&
      slots.every((s) =>
        s.isAnti ? COLOR_CHARGE_META[s.color].isAnti : !COLOR_CHARGE_META[s.color].isAnti
      ) &&
      colorVec[0] === 0 &&
      colorVec[1] === 0 &&
      colorVec[2] === 0;

    if (!hasQuarkAndAnti) {
      colorDiagnostic = {
        vi: 'Meson chuẩn phải gồm 1 quark và 1 phản quark (qq̄).',
        en: 'A standard meson must pair 1 quark and 1 antiquark (qq̄).',
      };
    } else if (colorAntiMatch) {
      validColorSinglet = true;
      colorDiagnostic = {
        vi: 'Đơn sắc màu Meson hợp lệ (c + c̄ = 0): cặp màu–phản màu triệt tiêu đúng theo đối xứng SU(3)_c.',
        en: 'Valid meson color singlet (c + c̄ = 0): matched color and anticolor cancel under SU(3)_c.',
      };
    } else {
      colorDiagnostic = {
        vi: `Màu không triệt tiêu (vector [${colorVec.join(', ')}]). Quark phải mang màu (r/g/b) khớp đúng với phản màu (r̄/ḡ/b̄) của phản quark.`,
        en: `Color does not cancel (vector [${colorVec.join(', ')}]). Quark color (r/g/b) must pair with the matching anticolor (r̄/ḡ/b̄).`,
      };
    }
  }

  // Match curated hadron if quark/antiquark flavor multiset agrees
  const targetKey = buildCanonicalValenceKey(slots);
  let matchedKnownHadronId: string | null = null;
  for (const h of CURATED_HADRONS) {
    if (h.family !== family) continue;
    if (h.id === 'pion_zero' && (targetKey === 'u:0|u:1' || targetKey === 'd:0|d:1')) {
      matchedKnownHadronId = 'pion_zero';
      break;
    }
    if (buildCanonicalValenceKey(h.slots) === targetKey) {
      matchedKnownHadronId = h.id;
      break;
    }
  }

  let status: QuarkScientificStatus;
  if (!validColorSinglet) {
    status = 'UNVALIDATED';
  } else if (hasTop) {
    status = 'CONCEPTUAL';
    colorDiagnostic = {
      vi: 'Cảnh báo vật lý: Quark đỉnh (t) phân rã yếu trong ~5×10⁻²⁵ s trước khi kịp tạo hadron liên kết (không tồn tại hadron chứa quark t bền).',
      en: 'Physics notice: Top quarks decay weakly in ~5×10⁻²⁵ s faster than the QCD hadronization timescale, so bound top hadrons do not form.',
    };
  } else if (matchedKnownHadronId) {
    status = 'REFERENCE';
  } else {
    status = 'COMPUTED';
  }

  return {
    validColorSinglet,
    family,
    electricChargeThirds,
    electricChargeDisplay: formatThirdsValue(electricChargeThirds, 'e'),
    baryonNumberThirds,
    baryonNumberDisplay: formatThirdsValue(baryonNumberThirds, ''),
    valenceFormula: formatValenceFormula(slots),
    currentMassSumMeV,
    constituentMassSumMeV,
    strangeness,
    charm,
    bottomness,
    matchedKnownHadronId,
    colorDiagnostic,
    status,
  };
}

export interface RunningAlphaSResult {
  qGeV: number;
  alphaS: number;
  activeFlavors: number;
  beta0: number;
  regime: 'perturbative_asymptotic' | 'transition' | 'non_perturbative_confinement';
  nonPerturbative: boolean;
  status: QuarkScientificStatus;
  note: BilingualText;
}

function stepAlphaS1Loop(
  alphaRef: number,
  qRefGeV: number,
  qTargetGeV: number,
  nf: number
): number {
  const beta0 = 11 - (2 / 3) * nf;
  const denom = 1 + ((beta0 * alphaRef) / (2 * Math.PI)) * Math.log(qTargetGeV / qRefGeV);
  if (denom <= 0.08) return Number.POSITIVE_INFINITY;
  return alphaRef / denom;
}

export function computeRunningAlphaS(qGeVInput: number): RunningAlphaSResult {
  const qGeV = Math.max(0.25, Math.min(20000, Number.isFinite(qGeVInput) ? qGeVInput : MZ_MASS_GEV));
  const mc = 1.27;
  const mb = 4.18;
  const mt = 172.69;

  let alphaS: number;
  let activeFlavors: number;

  if (qGeV >= mt) {
    activeFlavors = 6;
    const alphaAtMt = stepAlphaS1Loop(ALPHA_S_MZ, MZ_MASS_GEV, mt, 5);
    alphaS = stepAlphaS1Loop(alphaAtMt, mt, qGeV, 6);
  } else if (qGeV >= mb) {
    activeFlavors = 5;
    alphaS = stepAlphaS1Loop(ALPHA_S_MZ, MZ_MASS_GEV, qGeV, 5);
  } else if (qGeV >= mc) {
    activeFlavors = 4;
    const alphaAtMb = stepAlphaS1Loop(ALPHA_S_MZ, MZ_MASS_GEV, mb, 5);
    alphaS = stepAlphaS1Loop(alphaAtMb, mb, qGeV, 4);
  } else {
    activeFlavors = 3;
    const alphaAtMb = stepAlphaS1Loop(ALPHA_S_MZ, MZ_MASS_GEV, mb, 5);
    const alphaAtMc = stepAlphaS1Loop(alphaAtMb, mb, mc, 4);
    alphaS = stepAlphaS1Loop(alphaAtMc, mc, qGeV, 3);
  }

  const beta0 = 11 - (2 / 3) * activeFlavors;
  const isAtZPole = Math.abs(qGeV - MZ_MASS_GEV) < 0.05;
  const nonPerturbative = qGeV < 1.2 || !Number.isFinite(alphaS) || alphaS > 0.65;

  if (nonPerturbative) {
    return {
      qGeV,
      alphaS: Number.isFinite(alphaS) ? Math.min(alphaS, 1.5) : 1.5,
      activeFlavors,
      beta0,
      regime: 'non_perturbative_confinement',
      nonPerturbative: true,
      status: 'UNVALIDATED',
      note: {
        vi: 'Ngoài phạm vi nhiễu loạn 1-vòng (Q < 1.2 GeV): α_s trở nên lớn, chuỗi nhiễu loạn sụp đổ và hiện tượng giam cầm phi nhiễu loạn chi phối.',
        en: 'Outside 1-loop perturbative validity (Q < 1.2 GeV): α_s grows large, perturbation theory breaks down, and non-perturbative confinement dominates.',
      },
    };
  }

  if (qGeV < 2.0) {
    return {
      qGeV,
      alphaS,
      activeFlavors,
      beta0,
      regime: 'transition',
      nonPerturbative: false,
      status: 'APPROXIMATE',
      note: {
        vi: 'Vùng chuyển tiếp quanh thang khối lượng hadron (~1.2–2.0 GeV); xấp xỉ 1-vòng chỉ mang tính định hướng giáo dục.',
        en: 'Transition regime (~1.2–2.0 GeV); 1-loop estimate is approximate compared to multi-loop QCD + non-perturbative corrections.',
      },
    };
  }

  return {
    qGeV,
    alphaS,
    activeFlavors,
    beta0,
    regime: 'perturbative_asymptotic',
    nonPerturbative: false,
    status: isAtZPole ? 'REFERENCE' : 'APPROXIMATE',
    note: isAtZPole
      ? {
          vi: 'Điểm neo chuẩn PDG 2024 tại thang M_Z = 91.1876 GeV: α_s(M_Z) = 0.1180 ± 0.0009.',
          en: 'PDG 2024 world-average anchor at M_Z = 91.1876 GeV: α_s(M_Z) = 0.1180 ± 0.0009.',
        }
      : {
          vi: 'Chế độ tự do tiệm cận (nhiễu loạn 1-vòng): khi Q tăng, α_s(Q) giảm dần giúp tính toán tán xạ cứng chính xác.',
          en: 'Asymptotic-freedom regime (1-loop running): α_s(Q) decreases at higher Q, enabling perturbative QCD.',
        },
  };
}

export interface RelativisticKinematicsResult {
  massMeV: number;
  momentumMeV: number;
  energyMeV: number;
  kineticEnergyMeV: number;
  gamma: number;
  beta: number;
  energyJoules: number;
  massKg: number;
  status: QuarkScientificStatus;
}

export function computeRelativisticKinematics(
  massMeVInput: number,
  momentumMeVInput: number
): RelativisticKinematicsResult {
  const massMeV = Math.max(0, Number.isFinite(massMeVInput) ? massMeVInput : 0);
  const momentumMeV = Math.max(0, Number.isFinite(momentumMeVInput) ? momentumMeVInput : 0);

  const energyMeV = Math.hypot(momentumMeV, massMeV);
  const kineticEnergyMeV = Math.max(0, energyMeV - massMeV);
  const beta = energyMeV > 0 ? momentumMeV / energyMeV : 0;
  const gamma = massMeV > 0 ? energyMeV / massMeV : Number.POSITIVE_INFINITY;

  return {
    massMeV,
    momentumMeV,
    energyMeV,
    kineticEnergyMeV,
    gamma,
    beta,
    energyJoules: energyMeV * MEV_TO_JOULES,
    massKg: massMeV * MEV_C2_TO_KG,
    status: 'COMPUTED',
  };
}

export interface CornellConfinementPoint {
  separationFm: number;
  coulombTermMeV: number;
  linearStringMeV: number;
  effectivePotentialMeV: number;
  stringBroken: boolean;
  status: QuarkScientificStatus;
  note: BilingualText;
}

export function evaluateCornellConfinement(separationFmInput: number): CornellConfinementPoint {
  const r = Math.max(0.15, Math.min(2.4, Number.isFinite(separationFmInput) ? separationFmInput : 0.6));
  const alphaEff = 0.35;
  const sigmaMeVPerFm = 890; // ~0.89 GeV/fm phenomenological string tension
  const rBreakFm = 1.15;

  const coulombTermMeV = -(4 / 3) * ((alphaEff * HBAR_C_MEV_FM) / r);
  const effectiveR = Math.min(r, rBreakFm);
  const linearStringMeV = sigmaMeVPerFm * effectiveR;
  const rawPotential = -(4 / 3) * ((alphaEff * HBAR_C_MEV_FM) / effectiveR) + sigmaMeVPerFm * effectiveR;
  const stringBroken = r >= rBreakFm;

  return {
    separationFm: r,
    coulombTermMeV,
    linearStringMeV,
    effectivePotentialMeV: rawPotential,
    stringBroken,
    status: stringBroken ? 'CONCEPTUAL' : 'APPROXIMATE',
    note: stringBroken
      ? {
          vi: 'Đạt ngưỡng đứt gãy dây thông lượng (~1.15 fm): thế năng dự trữ chuyển hóa thành cặp q′q̄′ mới, tạo 2 hadron trung hòa màu thay vì quark tự do.',
          en: 'Flux-tube string-breaking threshold reached (~1.15 fm): stored field energy converts into a new q′q̄′ pair, yielding two color-neutral hadrons instead of free quarks.',
        }
      : {
          vi: 'Trong chế độ ống thông lượng bị kéo giãn (Cornell V(r) ≈ −4α_s ħc/3r + σr): năng lượng tăng gần tuyến tính theo khoảng cách.',
          en: 'Stretched gluon flux-tube regime (phenomenological Cornell V(r) ≈ −4α_s ħc/3r + σr): energy grows linearly with separation.',
        },
  };
}

export function checkReactionConservation(
  reactants: ReactionParticipant[],
  products: ReactionParticipant[],
  channel: InteractionForceChannel,
  flavorChanging: boolean
): ReactionConservationResult {
  if (reactants.length === 0 || products.length === 0) {
    return {
      conservesCharge: false,
      conservesBaryon: false,
      conservesLepton: false,
      colorConsistent: false,
      flavorChanged: flavorChanging,
      flavorChangePermitted: false,
      overallAllowed: false,
      deltaChargeThirds: 0,
      deltaBaryonThirds: 0,
      deltaLepton: 0,
      diagnostic: {
        vi: 'Cần ít nhất 1 hạt tham gia ở cả vế đầu và vế cuối.',
        en: 'Provide at least 1 reactant and 1 product particle.',
      },
      status: 'UNVALIDATED',
    };
  }

  const sumThirds = (arr: ReactionParticipant[], key: 'chargeThirds' | 'baryonThirds' | 'leptonNumber') =>
    arr.reduce((acc, p) => acc + p[key], 0);

  const qIn = sumThirds(reactants, 'chargeThirds');
  const qOut = sumThirds(products, 'chargeThirds');
  const bIn = sumThirds(reactants, 'baryonThirds');
  const bOut = sumThirds(products, 'baryonThirds');
  const lIn = sumThirds(reactants, 'leptonNumber');
  const lOut = sumThirds(products, 'leptonNumber');

  const deltaChargeThirds = qOut - qIn;
  const deltaBaryonThirds = bOut - bIn;
  const deltaLepton = lOut - lIn;

  const conservesCharge = deltaChargeThirds === 0;
  const conservesBaryon = deltaBaryonThirds === 0;
  const conservesLepton = deltaLepton === 0;

  // Color consistency check:
  // If both initial and final asymptotic states contain only color-neutral particles (hadrons/leptons/photons/W), color neutral -> neutral holds.
  // If colored partons appear, we require either fundamental vertex consistency (reactants & products both carry colored states or q+qbar -> gg/hadron)
  const inNeutralOnly = reactants.every((p) => p.isColorNeutral);
  const outNeutralOnly = products.every((p) => p.isColorNeutral);
  const inColoredCount = reactants.filter((p) => !p.isColorNeutral).length;
  const outColoredCount = products.filter((p) => !p.isColorNeutral).length;

  let colorConsistent = false;
  if (inNeutralOnly && outNeutralOnly) {
    colorConsistent = true;
  } else if (inColoredCount > 0 && outColoredCount > 0) {
    // At vertex level (e.g. u + u_bar -> g + g or d -> u + W-), color flow can balance if non-zero colored legs exist on both sides
    colorConsistent = true;
  }

  // Detect automatic flavor mismatch if partons are directly entered without marking flavorChanging
  const countQuarkFlavor = (arr: ReactionParticipant[]) => {
    const counts: Record<string, number> = {};
    for (const p of arr) {
      if (p.flavorTag) {
        const sign = p.category === 'antiquark' ? -1 : 1;
        counts[p.flavorTag] = (counts[p.flavorTag] ?? 0) + sign;
      }
    }
    return counts;
  };
  const fIn = countQuarkFlavor(reactants);
  const fOut = countQuarkFlavor(products);
  const allFlavorKeys = new Set([...Object.keys(fIn), ...Object.keys(fOut)]);
  let explicitPartonFlavorChanged = false;
  for (const k of allFlavorKeys) {
    if ((fIn[k] ?? 0) !== (fOut[k] ?? 0)) {
      explicitPartonFlavorChanged = true;
      break;
    }
  }

  const flavorChanged = flavorChanging || explicitPartonFlavorChanged;
  const flavorChangePermitted = !flavorChanged || channel === 'weak';
  const overallAllowed =
    conservesCharge && conservesBaryon && conservesLepton && colorConsistent && flavorChangePermitted;

  let diagnostic: BilingualText;
  if (!conservesCharge) {
    diagnostic = {
      vi: `CẤM: Không bảo toàn điện tích (ΔQ = ${formatThirdsValue(deltaChargeThirds, 'e')}).`,
      en: `FORBIDDEN: Electric charge is not conserved (ΔQ = ${formatThirdsValue(deltaChargeThirds, 'e')}).`,
    };
  } else if (!conservesBaryon) {
    diagnostic = {
      vi: `CẤM: Vi phạm bảo toàn số Baryon (ΔB = ${formatThirdsValue(deltaBaryonThirds, '')}).`,
      en: `FORBIDDEN: Baryon number is violated (ΔB = ${formatThirdsValue(deltaBaryonThirds, '')}).`,
    };
  } else if (!conservesLepton) {
    diagnostic = {
      vi: `CẤM: Vi phạm bảo toàn số Lepton (ΔL = ${deltaLepton > 0 ? `+${deltaLepton}` : deltaLepton}).`,
      en: `FORBIDDEN: Lepton number is violated (ΔL = ${deltaLepton > 0 ? `+${deltaLepton}` : deltaLepton}).`,
    };
  } else if (!colorConsistent) {
    diagnostic = {
      vi: 'CẤM ở trạng thái tự do: Mất cân bằng trạng thái đơn sắc màu SU(3)_c giữa vế đầu và vế cuối.',
      en: 'FORBIDDEN asymptotically: SU(3)_c color neutrality is unbalanced between reactants and products.',
    };
  } else if (!flavorChangePermitted) {
    diagnostic = {
      vi: 'CẤM trong kênh Mạnh / Điện từ: Chỉ tương tác Yếu (boson W±) mới có thể thay đổi vị quark riêng lẻ.',
      en: 'FORBIDDEN in Strong / EM channels: Only the Weak interaction (W±) can change individual quark flavors.',
    };
  } else {
    diagnostic = flavorChanged
      ? {
          vi: 'HỢP LỆ (Kênh Yếu): Bảo toàn Q, B, L và cân bằng màu; thay đổi vị quark được phép thông qua dòng mang điện W±.',
          en: 'ALLOWED (Weak Channel): Q, B, L, and color flow are conserved; quark flavor transition is permitted via W±.',
        }
      : {
          vi: 'HỢP LỆ: Thỏa mãn đồng thời bảo toàn Điện tích (Q), Số Baryon (B), Số Lepton (L), Màu sắc và Vị quark.',
          en: 'ALLOWED: Satisfies Electric Charge (Q), Baryon Number (B), Lepton Number (L), Color, and Flavor conservation.',
        };
  }

  return {
    conservesCharge,
    conservesBaryon,
    conservesLepton,
    colorConsistent,
    flavorChanged,
    flavorChangePermitted,
    overallAllowed,
    deltaChargeThirds,
    deltaBaryonThirds,
    deltaLepton,
    diagnostic,
    status: overallAllowed ? 'COMPUTED' : 'UNVALIDATED',
  };
}
