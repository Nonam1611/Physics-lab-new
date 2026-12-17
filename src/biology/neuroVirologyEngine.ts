import type {
  ActionPotentialParams,
  ActionPotentialPhase,
  ActionPotentialResult,
  ActionPotentialSample,
  ChannelBlockerType,
  VirusCycleMode,
  VirusKineticsParams,
  VirusKineticsRow,
  VirusSimulationResult,
  VirusStageInfo,
} from './types';

// ============================================================
// PART 1: VIRUS REPLICATION CYCLE & ONE-STEP GROWTH ENGINE
// ============================================================

export const VIRUS_CYCLE_PRESETS: Array<{
  id: string;
  mode: VirusCycleMode;
  titleVi: string;
  titleEn: string;
  params: VirusKineticsParams;
  noteVi: string;
  noteEn: string;
}> = [
  {
    id: 't4_lytic',
    mode: 'phage_lytic',
    titleVi: 'Phage T4 · Chu trình Tan (Lytic Cycle)',
    titleEn: 'Phage T4 · Lytic Cycle (One-Step Burst)',
    params: {
      cycleMode: 'phage_lytic',
      moi: 2.5,
      burstSize: 180,
      eclipseMinutes: 12,
      latentMinutes: 26,
      uvInduction: false,
      antiviralInhibitionPct: 0,
    },
    noteVi: 'Phage T4 tiêm dsDNA vào E. coli, lắp ráp capsids nội bào và làm tan tế bào chủ sau ~26 phút.',
    noteEn: 'Phage T4 injects dsDNA into E. coli, assembles capsids during eclipse, and lyses host at ~26 min.',
  },
  {
    id: 'lambda_lysogenic',
    mode: 'phage_lysogenic',
    titleVi: 'Phage Lambda · Tiềm tan & Cảm ứng Prophage',
    titleEn: 'Lambda Phage · Lysogeny & UV Prophage Induction',
    params: {
      cycleMode: 'phage_lysogenic',
      moi: 1.5,
      burstSize: 120,
      eclipseMinutes: 14,
      latentMinutes: 30,
      uvInduction: false,
      antiviralInhibitionPct: 0,
    },
    noteVi: 'DNA phage tích hợp thành Prophage cùng NST vi khuẩn mà không làm tan; bật tia UV để kích hoạt chuyển sang Tan.',
    noteEn: 'Phage DNA integrates into host chromosome as a dormant prophage until UV/stress triggers lytic switch.',
  },
  {
    id: 'enveloped_budding',
    mode: 'enveloped_ssrna',
    titleVi: 'Virus có màng bọc (+ssRNA) · Nảy chồi liên tục',
    titleEn: 'Enveloped +ssRNA Virus · Fusion & Budding',
    params: {
      cycleMode: 'enveloped_ssrna',
      moi: 2.0,
      burstSize: 220,
      eclipseMinutes: 16,
      latentMinutes: 32,
      uvInduction: false,
      antiviralInhibitionPct: 0,
    },
    noteVi: 'Gai glycoprotein gắn thụ thể bề mặt, dung hợp màng, nhân bản RNA và nảy chồi ra ngoài qua màng sinh chất.',
    noteEn: 'Surface spikes bind host receptor, fuse envelope, replicate +ssRNA, and bud continuously.',
  },
];

export function getVirusStages(mode: VirusCycleMode, uvInduction: boolean): VirusStageInfo[] {
  if (mode === 'phage_lytic') {
    return [
      {
        index: 0,
        id: 'attachment',
        titleVi: '1. Hấp phụ (Attachment)',
        titleEn: '1. Receptor Attachment',
        detailVi: 'Sợi đuôi Phage T4 nhận diện đặc hiệu thụ thể LPS và OmpC trên thành tế bào vi khuẩn.',
        detailEn: 'T4 tail fibers dock selectively onto bacterial LPS and outer membrane OmpC receptors.',
        startProgress: 0,
        endProgress: 0.18,
      },
      {
        index: 1,
        id: 'penetration',
        titleVi: '2. Xâm nhập (Tiêm DNA)',
        titleEn: '2. Sheath Contraction & Injection',
        detailVi: 'Bao đuôi co rút như ống tiêm, lysozyme đục lỗ vách peptidoglycan để bơm dsDNA vào bào tương.',
        detailEn: 'Contractile tail sheath compresses and drives viral dsDNA across the cell envelope.',
        startProgress: 0.18,
        endProgress: 0.36,
      },
      {
        index: 2,
        id: 'biosynthesis',
        titleVi: '3. Sinh tổng hợp (Giai đoạn Eclipse)',
        titleEn: '3. Biosynthesis (Eclipse Phase)',
        detailVi: 'Phage chiếm quyền ribosome & RNA polymerase vật chủ để nhân đôi DNA và tổng hợp protein vỏ capsid.',
        detailEn: 'Host machinery is hijacked to replicate phage genomes and translate structural capsid proteins.',
        startProgress: 0.36,
        endProgress: 0.62,
      },
      {
        index: 3,
        id: 'maturation',
        titleVi: '4. Lắp ráp (Maturation)',
        titleEn: '4. Capsid Assembly & Packaging',
        detailVi: 'DNA được đóng gói vào đầu icosahedron, gắn cổ, bao đuôi và 6 chân bám hoàn chỉnh thành virion.',
        detailEn: 'Genomes are packaged into proheads and assembled with contractile tails and fibers.',
        startProgress: 0.62,
        endProgress: 0.82,
      },
      {
        index: 4,
        id: 'release',
        titleVi: '5. Phóng thích (Làm tan tế bào)',
        titleEn: '5. Host Lysis & Virion Release',
        detailVi: 'Holin và endolysin phá vỡ màng sinh chất & vách tế bào, giải phóng ồ ạt hàng trăm phage thế hệ mới.',
        detailEn: 'Holin/endolysin ruptures the cell wall, releasing progeny virions in a one-step burst.',
        startProgress: 0.82,
        endProgress: 1.0,
      },
    ];
  }

  if (mode === 'phage_lysogenic') {
    return [
      {
        index: 0,
        id: 'attachment',
        titleVi: '1. Hấp phụ & Tiêm DNA vòng',
        titleEn: '1. Attachment & Genome Entry',
        detailVi: 'Phage ôn hòa gắn thụ thể LamB và bơm phân tử DNA mạch thẳng, sau đó đóng vòng tại đầu cos.',
        detailEn: 'Temperate phage binds LamB receptor and injects linear DNA which circularizes via cos ends.',
        startProgress: 0,
        endProgress: 0.22,
      },
      {
        index: 1,
        id: 'integration',
        titleVi: '2. Tích hợp thành Prophage',
        titleEn: '2. Integrase-Mediated Integration',
        detailVi: 'Enzyme Integrase chèn DNA virus vào vị trí attB trên nhiễm sắc thể vi khuẩn; protein ức chế cI khóa gen tan.',
        detailEn: 'Phage integrase inserts viral DNA into host attB site; cI repressor silences lytic genes.',
        startProgress: 0.22,
        endProgress: 0.5,
      },
      {
        index: 2,
        id: 'replication_host',
        titleVi: '3. Phân chia Tiềm tan (Lysogeny)',
        titleEn: '3. Lysogenic Host Division',
        detailVi: 'Vi khuẩn nhân đôi bình thường, truyền bản sao Prophage sang cả hai tế bào con mà không gây chết tế bào.',
        detailEn: 'Host divides normally, copying the integrated prophage vertically to daughter cells.',
        startProgress: 0.5,
        endProgress: 0.78,
      },
      {
        index: 3,
        id: uvInduction ? 'induction_lysis' : 'dormant_prophage',
        titleVi: uvInduction ? '4. Cảm ứng UV → Thoát Prophage & Tan' : '4. Trạng thái Tiềm tan ổn định',
        titleEn: uvInduction ? '4. UV Induction → Lytic Switch' : '4. Stable Lysogenic State',
        detailVi: uvInduction
          ? 'Tia UV hoạt hóa RecA cắt protein ức chế cI: Prophage tách khỏi NST, nhân bản nhanh và làm tan tế bào.'
          : 'Không có tác nhân stress: Prophage duy trì trạng thái tiềm ẩn ôn hòa trong bộ gene tế bào chủ.',
        detailEn: uvInduction
          ? 'UV stress activates RecA cleavage of cI repressor, excising the prophage to enter the lytic burst.'
          : 'Without DNA damage stress, prophage remains stably integrated without host lysis.',
        startProgress: 0.78,
        endProgress: 1.0,
      },
    ];
  }

  return [
    {
      index: 0,
      id: 'binding',
      titleVi: '1. Gắn Gai Glycoprotein – Thụ thể',
      titleEn: '1. Spike–Receptor Docking',
      detailVi: 'Protein gai bề mặt liên kết ổ khóa – chìa khóa với thụ thể màng tế bào chủ (ACE2 / CD4).',
      detailEn: 'Trimeric viral surface spikes bind specifically to host transmembrane receptors.',
      startProgress: 0,
      endProgress: 0.18,
    },
    {
      index: 1,
      id: 'fusion',
      titleVi: '2. Dung hợp màng & Cởi áo (Uncoating)',
      titleEn: '2. Membrane Fusion & Uncoating',
      detailVi: 'Màng lipid của virus hòa nhập với màng tế bào chủ, giải phóng lõi +ssRNA vào tế bào chất.',
      detailEn: 'Viral lipid bilayer fuses with plasma membrane, releasing genomic +ssRNA into cytoplasm.',
      startProgress: 0.18,
      endProgress: 0.36,
    },
    {
      index: 2,
      id: 'rna_replication',
      titleVi: '3. Nhân bản RNA & Tổng hợp Protein',
      titleEn: '3. RdRp Replication & Translation',
      detailVi: 'Ribosome dịch mã RdRp trực tiếp từ +ssRNA để tổng hợp bản sao âm (-ssRNA) và nhiều mRNA cấu trúc.',
      detailEn: 'Ribosomes translate RNA-dependent RNA polymerase to amplify genomes and spike proteins.',
      startProgress: 0.36,
      endProgress: 0.65,
    },
    {
      index: 3,
      id: 'assembly_er',
      titleVi: '4. Đóng gói tại ER–Golgi',
      titleEn: '4. ER–Golgi Spike Trafficking',
      detailVi: 'Gai glycoprotein gắn lên lưới nội chất/Golgi còn lõi RNA–capsid tập trung áp sát mặt trong màng.',
      detailEn: 'Glycoprotein spikes traffic through ER–Golgi while nucleocapsids cluster beneath plasma membrane.',
      startProgress: 0.65,
      endProgress: 0.84,
    },
    {
      index: 4,
      id: 'budding',
      titleVi: '5. Nảy chồi (Budding Exocytosis)',
      titleEn: '5. Viral Budding Release',
      detailVi: 'Hạt virus mới đẩy lồi và cắt rời một phần màng sinh chất tế bào chủ mang theo gai protein ra ngoài.',
      detailEn: 'Progeny virions bud off wrapped in host-derived lipid envelope without immediate cell rupture.',
      startProgress: 0.84,
      endProgress: 1.0,
    },
  ];
}

export function simulateVirusKinetics(params: VirusKineticsParams): VirusSimulationResult {
  const moi = Math.max(0.1, Math.min(10, params.moi));
  const rawBurst = Math.max(20, Math.min(400, params.burstSize));
  const inhibition = Math.max(0, Math.min(0.95, params.antiviralInhibitionPct / 100));
  const effectiveBurstSize = Math.round(rawBurst * (1 - inhibition));

  const eclipse = Math.max(6, Math.min(30, params.eclipseMinutes));
  const latent = Math.max(eclipse + 6, Math.min(55, params.latentMinutes));

  // Fraction of cells infected initially by Poisson P(k>=1) = 1 - e^-MOI
  const infectedFraction = 1 - Math.exp(-moi);
  const stages = getVirusStages(params.cycleMode, params.uvInduction);
  const timeline: VirusKineticsRow[] = [];

  const isDormantLysogen = params.cycleMode === 'phage_lysogenic' && !params.uvInduction;

  for (let t = 0; t <= 90; t += 2) {
    const progress = t / 90;
    const activeStage =
      stages.find((s) => progress >= s.startProgress && progress <= s.endProgress) ??
      stages[stages.length - 1];

    let intracellularVirions = 0;
    let extracellularPFU = 0;
    let viableHostPct = 100;
    let lysogenicHostPct = 0;

    if (isDormantLysogen) {
      // Lysogenic: little to no lytic burst (~5% background spontaneous lysis), host survives & propagates prophage
      const integrateRise = 1 / (1 + Math.exp(-(t - 18) / 4));
      lysogenicHostPct = Number((infectedFraction * 94 * integrateRise).toFixed(1));
      viableHostPct = Number((100 - infectedFraction * 4 * integrateRise).toFixed(1));
      extracellularPFU = Number((moi * 0.6 + infectedFraction * effectiveBurstSize * 0.04 * integrateRise).toFixed(1));
      intracellularVirions = 0;
    } else if (params.cycleMode === 'phage_lysogenic' && params.uvInduction) {
      // UV induction happens around t = 38 min -> delayed lytic burst
      const inductionOffset = 26;
      const effEclipse = eclipse + inductionOffset;
      const effLatent = latent + inductionOffset;
      if (t < effEclipse) {
        intracellularVirions = 0;
        extracellularPFU = Number((moi * Math.exp(-t / 14)).toFixed(2));
        lysogenicHostPct = Number((infectedFraction * 85 * (1 / (1 + Math.exp(-(t - 14) / 3)))).toFixed(1));
        viableHostPct = 98;
      } else {
        const intraRamp = Math.min(1, (t - effEclipse) / Math.max(4, effLatent - effEclipse));
        const releaseSigmoid = 1 / (1 + Math.exp(-(t - effLatent - 4) / 4.2));
        const totalYield = infectedFraction * effectiveBurstSize;
        extracellularPFU = Number((totalYield * releaseSigmoid).toFixed(1));
        intracellularVirions = Number((totalYield * intraRamp * (1 - releaseSigmoid * 0.92)).toFixed(1));
        lysogenicHostPct = Number((infectedFraction * 85 * (1 - releaseSigmoid)).toFixed(1));
        viableHostPct = Number(Math.max(4, 100 - infectedFraction * 92 * releaseSigmoid).toFixed(1));
      }
    } else if (params.cycleMode === 'enveloped_ssrna') {
      // Budding: continuous release after eclipse without instantaneous total cell lysis
      if (t < eclipse) {
        extracellularPFU = Number((moi * Math.exp(-t / 10)).toFixed(2));
        intracellularVirions = 0;
        viableHostPct = 100;
      } else {
        const assemblyBuild = 1 / (1 + Math.exp(-(t - (eclipse + 7)) / 4));
        const budCurve = Math.max(0, (t - (latent - 4)) / (90 - (latent - 4)));
        const smoothBud = Math.pow(budCurve, 1.35);
        const totalYield = infectedFraction * effectiveBurstSize * 1.15;
        extracellularPFU = Number((totalYield * smoothBud + moi * 0.1).toFixed(1));
        intracellularVirions = Number((totalYield * 0.38 * assemblyBuild * (1 - 0.55 * smoothBud)).toFixed(1));
        viableHostPct = Number(Math.max(28, 100 - infectedFraction * 64 * smoothBud).toFixed(1));
      }
    } else {
      // Classic Phage Lytic One-Step Growth Curve
      if (t < eclipse) {
        // Adsorption / uncoating: free PFU drops during eclipse
        extracellularPFU = Number((moi * Math.exp(-t / 8)).toFixed(2));
        intracellularVirions = 0;
        viableHostPct = Number((100 - infectedFraction * 4).toFixed(1));
      } else {
        const intraProgress = Math.min(1, (t - eclipse) / Math.max(4, latent - eclipse));
        const burstSigmoid = 1 / (1 + Math.exp(-(t - latent - 3) / 3.4));
        const totalYield = infectedFraction * effectiveBurstSize;
        extracellularPFU = Number((totalYield * burstSigmoid).toFixed(1));
        intracellularVirions = Number((totalYield * intraProgress * (1 - burstSigmoid * 0.96)).toFixed(1));
        viableHostPct = Number(Math.max(2, 100 - infectedFraction * 96 * burstSigmoid).toFixed(1));
      }
    }

    timeline.push({
      timeMin: t,
      intracellularVirions,
      extracellularPFU,
      viableHostPct,
      lysogenicHostPct,
      stageId: activeStage.id,
    });
  }

  const last = timeline[timeline.length - 1];
  const peakExtracellularPFU = Math.max(...timeline.map((r) => r.extracellularPFU));
  const reproductionFactorR0 = Number(
    (isDormantLysogen ? 0.15 : (effectiveBurstSize * infectedFraction) / 28).toFixed(2)
  );

  return {
    params,
    stages,
    timeline,
    effectiveBurstSize,
    peakExtracellularPFU,
    hostSurvivalAt90MinPct: last.viableHostPct,
    reproductionFactorR0,
  };
}

// ============================================================
// PART 2: HODGKIN-HUXLEY ACTION POTENTIAL & AXON PROPAGATION ENGINE
// ============================================================

export const ACTION_POTENTIAL_PRESETS: Array<{
  id: string;
  titleVi: string;
  titleEn: string;
  params: ActionPotentialParams;
}> = [
  {
    id: 'normal_myelinated',
    titleVi: 'Xung chuẩn (Sợi có bao Myelin · 10 µm)',
    titleEn: 'Normal Myelinated Axon (Saltatory · 10 µm)',
    params: {
      stimulusUaCm2: 18,
      myelinated: true,
      axonDiameterUm: 10,
      extracellularPotassiumMm: 4.0,
      blocker: 'none',
    },
  },
  {
    id: 'unmyelinated_slow',
    titleVi: 'Sợi trần không Myelin (Dẫn truyền liên tục)',
    titleEn: 'Unmyelinated Axon (Continuous Conduction)',
    params: {
      stimulusUaCm2: 18,
      myelinated: false,
      axonDiameterUm: 4,
      extracellularPotassiumMm: 4.0,
      blocker: 'none',
    },
  },
  {
    id: 'subthreshold_graded',
    titleVi: 'Kích thích dưới ngưỡng (Không phát xung)',
    titleEn: 'Subthreshold Stimulus (No Action Potential)',
    params: {
      stimulusUaCm2: 4.5,
      myelinated: true,
      axonDiameterUm: 10,
      extracellularPotassiumMm: 4.0,
      blocker: 'none',
    },
  },
  {
    id: 'ttx_blocked',
    titleVi: 'Độc tố TTX (Khóa kênh Na⁺ mở theo điện thế)',
    titleEn: 'Tetrodotoxin / TTX (Blocks Voltage-Gated Na⁺)',
    params: {
      stimulusUaCm2: 24,
      myelinated: true,
      axonDiameterUm: 10,
      extracellularPotassiumMm: 4.0,
      blocker: 'ttx',
    },
  },
  {
    id: 'tea_plateau',
    titleVi: 'Chất ức chế TEA (Khóa kênh K⁺ · Kéo dài tái cực)',
    titleEn: 'TEA Blocker (Blocks K⁺ Repolarization)',
    params: {
      stimulusUaCm2: 18,
      myelinated: true,
      axonDiameterUm: 10,
      extracellularPotassiumMm: 4.0,
      blocker: 'tea',
    },
  },
];

// Standard Hodgkin-Huxley (shifted to resting V_rest = -65..-70 mV convention)
function hhRates(vMv: number) {
  // Shift voltage so v=0 corresponds to -65 mV baseline used in classic HH equations
  const v = vMv + 65;

  const safeExp = (x: number) => Math.exp(Math.max(-40, Math.min(40, x)));
  const alphaM = Math.abs(25 - v) < 1e-4 ? 1.0 : (0.1 * (25 - v)) / (safeExp((25 - v) / 10) - 1);
  const betaM = 4 * safeExp(-v / 18);

  const alphaH = 0.07 * safeExp(-v / 20);
  const betaH = 1 / (safeExp((30 - v) / 10) + 1);

  const alphaN = Math.abs(10 - v) < 1e-4 ? 0.1 : (0.01 * (10 - v)) / (safeExp((10 - v) / 10) - 1);
  const betaN = 0.125 * safeExp(-v / 80);

  return { alphaM, betaM, alphaH, betaH, alphaN, betaN };
}

function classifyPhase(vMv: number, dvDt: number, blocker: ChannelBlockerType, fired: boolean): ActionPotentialPhase {
  if (blocker === 'ttx' && !fired && vMv > -62) return 'blocked';
  if (!fired && vMv > -63 && vMv < -54) return 'subthreshold';
  if (vMv > 0) return 'overshoot';
  if (vMv > -60 && dvDt > 3.5) return 'depolarization';
  if (vMv > -68 && dvDt < -2.0) return 'repolarization';
  if (vMv <= -70.8) return 'hyperpolarization';
  return 'resting';
}

export function simulateActionPotential(params: ActionPotentialParams): ActionPotentialResult {
  const kOut = Math.max(2.0, Math.min(14.0, params.extracellularPotassiumMm));
  const kIn = 140.0;
  // Nernst E_K at 37 C: RT/F ≈ 26.7 mV (adjusted for membrane baseline offset so 4.0 mM -> ~ -77 mV)
  const nernstPotassiumMv = Number((26.7 * Math.log(kOut / kIn) + 18).toFixed(1));

  // Goldman-Hodgkin-Katz shifts resting V_m upward when [K+]o rises
  const restingShift = (nernstPotassiumMv - -77) * 0.72;
  const eK = -77 + (nernstPotassiumMv - -77);
  const eNa = 50;
  const eL = -54.4 + restingShift;

  const gNaMaxBase = 120; // mS/cm^2
  const gKMaxBase = 36;
  const gL = 0.3;
  const cm = 1.0; // uF/cm^2

  const blockerScaleNa: Record<ChannelBlockerType, number> = {
    none: 1.0,
    ttx: 0.04,
    tea: 1.0,
    lidocaine: 0.28,
  };
  const blockerScaleK: Record<ChannelBlockerType, number> = {
    none: 1.0,
    ttx: 1.0,
    tea: 0.14,
    lidocaine: 0.92,
  };

  const gNaMax = gNaMaxBase * blockerScaleNa[params.blocker];
  const gKMax = gKMaxBase * blockerScaleK[params.blocker];

  // Start near steady state resting voltage
  let V = -65 + restingShift;
  const initRates = hhRates(V);
  let m = initRates.alphaM / (initRates.alphaM + initRates.betaM);
  let h = initRates.alphaH / (initRates.alphaH + initRates.betaH);
  let n = initRates.alphaN / (initRates.alphaN + initRates.betaN);

  // Relax 4ms before stimulus so resting state is completely flat at equilibrium
  const dt = 0.02;
  for (let pre = 0; pre < 200; pre++) {
    const { alphaM, betaM, alphaH, betaH, alphaN, betaN } = hhRates(V);
    m += dt * (alphaM * (1 - m) - betaM * m);
    h += dt * (alphaH * (1 - h) - betaH * h);
    n += dt * (alphaN * (1 - n) - betaN * n);
    const iNa = gNaMax * m * m * m * h * (V - eNa);
    const iK = gKMax * n * n * n * n * (V - eK);
    const iL = gL * (V - eL);
    V += (dt * -(iNa + iK + iL)) / cm;
  }

  const restingPotentialMv = Number(V.toFixed(1));
  const thresholdMv = params.blocker === 'lidocaine' ? -46 : -55;

  const totalMs = 15;
  const stepsPerSample = 5; // record every 0.1 ms (151 samples)
  const totalSteps = Math.round(totalMs / dt);

  const rawTrace: Array<{
    timeMs: number;
    voltageMv: number;
    gNa: number;
    gK: number;
    mGate: number;
    hGate: number;
    nGate: number;
    dvDt: number;
  }> = [];

  let peakMv = V;
  let minUndershootMv = V;

  for (let step = 0; step <= totalSteps; step++) {
    const t = step * dt;
    // Brief square pulse stimulus from t = 1.5 ms to t = 2.6 ms
    const iStim = t >= 1.5 && t <= 2.6 ? params.stimulusUaCm2 : 0;

    const gNa = gNaMax * m * m * m * h;
    const gK = gKMax * n * n * n * n;
    const iNa = gNa * (V - eNa);
    const iK = gK * (V - eK);
    const iL = gL * (V - eL);
    const dvDt = (iStim - iNa - iK - iL) / cm;

    if (V > peakMv) peakMv = V;
    if (t > 2.5 && V < minUndershootMv) minUndershootMv = V;

    if (step % stepsPerSample === 0) {
      rawTrace.push({
        timeMs: Number(t.toFixed(1)),
        voltageMv: Number(V.toFixed(2)),
        gNa: Number(gNa.toFixed(2)),
        gK: Number(gK.toFixed(2)),
        mGate: Number(m.toFixed(3)),
        hGate: Number(h.toFixed(3)),
        nGate: Number(n.toFixed(3)),
        dvDt,
      });
    }

    const { alphaM, betaM, alphaH, betaH, alphaN, betaN } = hhRates(V);
    m = Math.max(0, Math.min(1, m + dt * (alphaM * (1 - m) - betaM * m)));
    h = Math.max(0, Math.min(1, h + dt * (alphaH * (1 - h) - betaH * h)));
    n = Math.max(0, Math.min(1, n + dt * (alphaN * (1 - n) - betaN * n)));
    V += dt * dvDt;
  }

  const fired = peakMv > 0;
  const samples: ActionPotentialSample[] = rawTrace.map((pt) => ({
    timeMs: pt.timeMs,
    voltageMv: pt.voltageMv,
    gNa: pt.gNa,
    gK: pt.gK,
    mGate: pt.mGate,
    hGate: pt.hGate,
    nGate: pt.nGate,
    phase: classifyPhase(pt.voltageMv, pt.dvDt, params.blocker, fired),
  }));

  // Conduction velocity: Saltatory ~ 6 * diameter (m/s), Unmyelinated ~ 1.1 * sqrt(diameter) (m/s)
  const d = Math.max(1, Math.min(25, params.axonDiameterUm));
  const rawVelocity = params.myelinated ? 6.2 * d : 1.25 * Math.sqrt(d);
  const conductionVelocityMs = fired
    ? Number((params.blocker === 'lidocaine' ? rawVelocity * 0.45 : rawVelocity).toFixed(1))
    : 0;

  const synapticVesicleReleasePct = fired ? Math.min(100, Math.round(62 + Math.max(0, peakMv) * 0.95)) : 0;

  let summaryVi = '';
  let summaryEn = '';
  if (params.blocker === 'ttx') {
    summaryVi = 'Độc tố TTX khóa chặt kênh Na⁺ (gNa ≈ 0): xung điện thế không thể bùng phát dù kích thích mạnh.';
    summaryEn = 'TTX blocks voltage-gated Na⁺ channels (gNa ≈ 0), abolishing action potential initiation.';
  } else if (!fired) {
    summaryVi = `Kích thích (${params.stimulusUaCm2} µA/cm²) chưa đạt ngưỡng ${thresholdMv} mV: chỉ xuất hiện khử cực cục bộ theo quy luật "Tất cả hoặc Không".`;
    summaryEn = `Stimulus (${params.stimulusUaCm2} µA/cm²) failed to reach ${thresholdMv} mV threshold (All-or-None principle).`;
  } else if (params.blocker === 'tea') {
    summaryVi = `TEA ức chế kênh K⁺ làm kéo dài pha tái cực; xung lan truyền ở ${conductionVelocityMs} m/s.`;
    summaryEn = `TEA suppresses delayed K⁺ efflux, prolonging repolarization plateau; velocity ${conductionVelocityMs} m/s.`;
  } else {
    summaryVi = params.myelinated
      ? `Dẫn truyền nhảy cóc qua các eo Ranvier đạt ${conductionVelocityMs} m/s (đỉnh +${peakMv.toFixed(1)} mV) và kích hoạt giải phóng túi synapse.`
      : `Dẫn truyền liên tục trên sợi trần đạt ${conductionVelocityMs} m/s (đỉnh +${peakMv.toFixed(1)} mV), chậm hơn đáng kể so với sợi có bao Myelin.`;
    summaryEn = params.myelinated
      ? `Saltatory conduction across Nodes of Ranvier reaches ${conductionVelocityMs} m/s (peak +${peakMv.toFixed(1)} mV) and triggers synaptic exocytosis.`
      : `Continuous unmyelinated propagation travels at ${conductionVelocityMs} m/s (peak +${peakMv.toFixed(1)} mV).`;
  }

  return {
    params,
    samples,
    restingPotentialMv,
    thresholdMv,
    peakMv: Number(peakMv.toFixed(1)),
    minUndershootMv: Number(minUndershootMv.toFixed(1)),
    durationMs: totalMs,
    fired,
    conductionVelocityMs,
    nernstPotassiumMv,
    synapticVesicleReleasePct,
    summaryVi,
    summaryEn,
  };
}
