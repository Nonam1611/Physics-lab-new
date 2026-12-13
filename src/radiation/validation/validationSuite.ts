import { MATERIAL_BY_ID, R04_DATA_VERSION } from '../data/radiationData';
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
} from '../engine/radiationPhysics';
import { runBatchMonteCarlo, runRadiationSimulation } from '../engine/simulationEngine';
import type {
  SimulationParameters,
  ValidationSuiteReport,
  ValidationTestCaseResult,
} from '../types';

function makeBaseParams(overrides: Partial<SimulationParameters>): SimulationParameters {
  return {
    radiationType: 'gamma',
    energyMeV: 1.0,
    materialId: 'water',
    comparisonMaterialId: null,
    thicknessCm: 2.0,
    beamAreaCm2: 1.0,
    runMode: 'single',
    batchHistories: 1000,
    seed: 42026,
    ...overrides,
  };
}

export function runR04ValidationSuite(): ValidationSuiteReport {
  const cases: ValidationTestCaseResult[] = [];
  const water = MATERIAL_BY_ID.water;
  const al = MATERIAL_BY_ID.aluminum;
  const pb = MATERIAL_BY_ID.lead;
  const hdpe = MATERIAL_BY_ID.polyethylene;
  const bpe = MATERIAL_BY_ID.borated_poly;

  // ---------------------------------------------------------------------------
  // SCIENTIFIC VALIDATION CHECKS
  // ---------------------------------------------------------------------------

  // S1: Units & Dimensional Consistency
  {
    const sim = runRadiationSimulation(
      makeBaseParams({ radiationType: 'alpha', energyMeV: 5.0, materialId: 'water', thicknessCm: 0.01, beamAreaCm2: 1.0 })
    );
    const expectedMassKg = (water.densityGcm3 * 0.01 * 1.0) / 1000;
    const expectedDose = (sim.deposition.depositedEnergyMeV * MEV_TO_JOULE) / expectedMassKg;
    const actualDose = sim.deposition.absorbedDoseGyPerParticle ?? 0;
    const relErr = expectedDose > 0 ? Math.abs(actualDose - expectedDose) / expectedDose * 100 : 0;
    const pass =
      Math.abs(sim.deposition.slabMassKg - expectedMassKg) < 1e-12 &&
      relErr < 1e-6;
    cases.push({
      id: 'sci_units_dose',
      name: {
        vi: 'Kiểm tra đơn vị & thứ nguyên (MeV → J → Gy, LET keV/μm)',
        en: 'Unit & Dimensional Consistency (MeV → J → Gy, LET keV/μm)',
      },
      category: 'scientific',
      expectedBehavior: {
        vi: 'Khối lượng bia m = ρ·A·t (kg) và liều hấp thụ D = E_dep·1.602×10⁻¹³ / m (Gy) khớp chính xác theo hệ SI.',
        en: 'Slab mass m = ρ·A·t (kg) and absorbed dose D = E_dep·1.602×10⁻¹³ / m (Gy) match SI definitions exactly.',
      },
      inputConditions: '5.0 MeV α → 0.01 cm Water (ρ = 1.0 g/cm³, A = 1.0 cm²)',
      actualResult: `m = ${sim.deposition.slabMassKg.toExponential(3)} kg · D = ${actualDose.toExponential(4)} Gy/particle`,
      errorAnalysis: {
        vi: `Sai số quy đổi thứ nguyên = ${relErr.toExponential(2)}%`,
        en: `Dimensional conversion residual = ${relErr.toExponential(2)}%`,
      },
      relativeErrorPct: relErr,
      modelFidelity: 'Analytical Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // S2: Formula Consistency (Compton edge, Pair threshold, Neutron elastic max transfer)
  {
    const eGamma = 1.0;
    const alpha = eGamma / ME_C2_MEV;
    const theoreticalComptonEdge = eGamma * ((2 * alpha) / (1 + 2 * alpha));
    const rng = createSeededRng(101);
    let maxObservedRecoil = 0;
    for (let i = 0; i < 1000; i++) {
      const s = sampleComptonKleinNishina(eGamma, rng);
      if (s.recoilElectronMeV > maxObservedRecoil) maxObservedRecoil = s.recoilElectronMeV;
    }
    const subThreshAtt = getPhotonAttenuation(pb, 0.95);
    const pass =
      maxObservedRecoil <= theoreticalComptonEdge + 1e-6 &&
      maxObservedRecoil > theoreticalComptonEdge * 0.95 &&
      subThreshAtt.pairProductionCm2G === 0;
    const edgeGapPct = ((theoreticalComptonEdge - maxObservedRecoil) / theoreticalComptonEdge) * 100;
    cases.push({
      id: 'sci_formula_consistency',
      name: {
        vi: 'Tính nhất quán công thức (Cạnh Compton & Ngưỡng tạo cặp 1.022 MeV)',
        en: 'Formula Consistency (Compton Edge & 1.022 MeV Pair Threshold)',
      },
      category: 'scientific',
      expectedBehavior: {
        vi: 'Năng lượng electron giật lùi ≤ cạnh Compton E_max ≈ 0.796 MeV; tạo cặp κ = 0 khi Eγ < 1.022 MeV.',
        en: 'Recoil electron energy never exceeds Compton edge (~0.796 MeV); pair production κ = 0 below 1.022 MeV.',
      },
      inputConditions: '1,000 Klein–Nishina draws @ 1.0 MeV; Pb attenuation @ 0.95 MeV',
      actualResult: `Max recoil = ${maxObservedRecoil.toFixed(4)} MeV (edge ${theoreticalComptonEdge.toFixed(4)} MeV) · κ(0.95 MeV) = ${subThreshAtt.pairProductionCm2G}`,
      errorAnalysis: {
        vi: `Mẫu lớn nhất tiệm cận cạnh Compton (cách ${edgeGapPct.toFixed(2)}%) và không vượt ngưỡng vật lý.`,
        en: `Largest sampled recoil approaches Compton edge within ${edgeGapPct.toFixed(2)}% with zero bound violations.`,
      },
      relativeErrorPct: Math.abs(edgeGapPct),
      modelFidelity: 'Analytical Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // S3: Energy Conservation Across All 4 Radiation Types
  {
    const runs = [
      runRadiationSimulation(makeBaseParams({ radiationType: 'alpha', energyMeV: 5.0, materialId: 'water', thicknessCm: 0.01 })),
      runRadiationSimulation(makeBaseParams({ radiationType: 'beta_minus', energyMeV: 1.5, materialId: 'aluminum', thicknessCm: 0.5 })),
      runRadiationSimulation(makeBaseParams({ radiationType: 'gamma', energyMeV: 2.0, materialId: 'lead', thicknessCm: 2.0 })),
      runRadiationSimulation(makeBaseParams({ radiationType: 'neutron', energyMeV: 2.0, materialId: 'polyethylene', thicknessCm: 8.0 })),
    ];
    const maxResidual = Math.max(...runs.map((r) => r.deposition.energyBalanceResidualMeV));
    const pass = runs.every((r) => r.errors.length === 0) && maxResidual < 1e-6;
    cases.push({
      id: 'sci_energy_conservation',
      name: {
        vi: 'Bảo toàn năng lượng (E₀ = E_còn_lại + E_lắng_đọng)',
        en: 'Energy Conservation (E₀ = E_remaining + E_deposited)',
      },
      category: 'scientific',
      expectedBehavior: {
        vi: 'Tổng năng lượng còn lại/thoát ra và năng lượng lắng đọng bằng đúng năng lượng ban đầu (sai lệch < 10⁻⁶ MeV).',
        en: 'Remaining/escaped energy plus deposited energy equals initial energy within 10⁻⁶ MeV across all 4 types.',
      },
      inputConditions: 'α (5 MeV H₂O), β⁻ (1.5 MeV Al), γ (2 MeV Pb), n⁰ (2 MeV HDPE)',
      actualResult: `Max |E₀ − (E_rem + E_dep)| = ${maxResidual.toExponential(2)} MeV`,
      errorAnalysis: {
        vi: 'Kiểm tra số học dấu phẩy động trên cả 4 bộ giải.',
        en: 'Floating-point energy ledger verified across all four solvers.',
      },
      relativeErrorPct: maxResidual * 100,
      modelFidelity: 'Analytical Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // S4: Input Bounds & Validation Guard
  {
    const invalidRun = runRadiationSimulation(
      makeBaseParams({ radiationType: 'alpha', energyMeV: 50.0, materialId: 'water', thicknessCm: -1 })
    );
    const pass = invalidRun.errors.length >= 2 && invalidRun.overallStatus === 'UNVALIDATED';
    cases.push({
      id: 'sci_input_bounds',
      name: {
        vi: 'Kiểm tra giới hạn đầu vào & trạng thái UNVALIDATED',
        en: 'Input Bounds & UNVALIDATED Error Guard',
      },
      category: 'scientific',
      expectedBehavior: {
        vi: 'Năng lượng vượt phạm vi dữ liệu (50 MeV α) hoặc độ dày âm phải bị từ chối và gắn nhãn UNVALIDATED.',
        en: 'Out-of-bounds energy (50 MeV α) or negative thickness must be rejected and flagged UNVALIDATED.',
      },
      inputConditions: 'α E₀ = 50.0 MeV (max 12.0 MeV), thickness = -1 cm',
      actualResult: `${invalidRun.errors.length} validation errors · status = ${invalidRun.overallStatus}`,
      errorAnalysis: {
        vi: 'Ngăn ngừa ngoại suy không kiểm soát ngoài bảng dữ liệu NIST.',
        en: 'Prevents unverified extrapolation beyond NIST tabulated bounds.',
      },
      relativeErrorPct: null,
      modelFidelity: 'Analytical Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // ---------------------------------------------------------------------------
  // NUMERICAL VALIDATION CHECKS
  // ---------------------------------------------------------------------------

  // N1: Seed Reproducibility & Divergence
  {
    const runA = runRadiationSimulation(makeBaseParams({ radiationType: 'gamma', energyMeV: 1.0, materialId: 'lead', thicknessCm: 2.0, seed: 2026 }));
    const runB = runRadiationSimulation(makeBaseParams({ radiationType: 'gamma', energyMeV: 1.0, materialId: 'lead', thicknessCm: 2.0, seed: 2026 }));
    const runC = runRadiationSimulation(makeBaseParams({ radiationType: 'gamma', energyMeV: 1.0, materialId: 'lead', thicknessCm: 2.0, seed: 9999 }));
    const identical =
      Math.abs(runA.deposition.depositedEnergyMeV - runB.deposition.depositedEnergyMeV) === 0 &&
      runA.events.length === runB.events.length;
    const distinctOtherSeed =
      runA.deposition.depositedEnergyMeV !== runC.deposition.depositedEnergyMeV ||
      runA.events.length !== runC.events.length;
    const pass = identical && distinctOtherSeed;
    cases.push({
      id: 'num_seed_reproducibility',
      name: {
        vi: 'Tái lập chính xác bằng Seed (Deterministic PRNG)',
        en: 'Seeded Reproducibility (Deterministic PRNG)',
      },
      category: 'numerical',
      expectedBehavior: {
        vi: 'Cùng seed cho kết quả khớp tuyệt đối (sai khác = 0); seed khác tạo quỹ đạo ngẫu nhiên khác.',
        en: 'Identical seeds yield bit-exact outputs; distinct seeds yield independent trajectories.',
      },
      inputConditions: '1.0 MeV γ → 2.0 cm Pb (seed 2026 vs 2026 vs 9999)',
      actualResult: `Δ(2026,2026) = 0 MeV · E_dep(2026)=${runA.deposition.depositedEnergyMeV.toFixed(4)} vs E_dep(9999)=${runC.deposition.depositedEnergyMeV.toFixed(4)} MeV`,
      errorAnalysis: {
        vi: 'Bộ sinh giả ngẫu nhiên Mulberry32 độc lập với đồng hồ hệ thống.',
        en: 'Mulberry32 PRNG state is strictly isolated from wall-clock entropy.',
      },
      relativeErrorPct: 0,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // N2: Statistical Convergence (N=150 vs N=1500)
  {
    const baseCfg = makeBaseParams({
      radiationType: 'gamma',
      energyMeV: 1.0,
      materialId: 'lead',
      thicknessCm: 1.5,
      runMode: 'batch',
      seed: 12345,
    });
    const mcLow = runBatchMonteCarlo({ ...baseCfg, batchHistories: 150 }, pb);
    const mcHigh = runBatchMonteCarlo({ ...baseCfg, batchHistories: 1500 }, pb);
    const ratioStdErr = mcLow.transmissionStdErr / Math.max(1e-9, mcHigh.transmissionStdErr);
    const analytical = mcHigh.analyticalTransmission ?? 0;
    const absErr = Math.abs(mcHigh.uncollidedTransmissionFraction - analytical);
    const pass =
      ratioStdErr > 2.4 &&
      absErr <= 3.0 * Math.max(0.01, mcHigh.transmissionStdErr);
    cases.push({
      id: 'num_mc_convergence',
      name: {
        vi: 'Hội tụ thống kê Monte Carlo (1/√N)',
        en: 'Monte Carlo Statistical Convergence (1/√N)',
      },
      category: 'numerical',
      expectedBehavior: {
        vi: 'Khi tăng N từ 150 lên 1500 (10×), sai số chuẩn giảm ~√10 ≈ 3.16× và hội tụ về nghiệm giải tích Beer–Lambert.',
        en: 'Increasing N from 150 to 1500 (10×) reduces standard error by ~√10 ≈ 3.16× toward Beer–Lambert.',
      },
      inputConditions: '1.0 MeV γ → 1.5 cm Pb (N=150 vs N=1500)',
      actualResult: `SE(150)=${mcLow.transmissionStdErr.toFixed(4)} → SE(1500)=${mcHigh.transmissionStdErr.toFixed(4)} (${ratioStdErr.toFixed(2)}×) · T_MC=${mcHigh.uncollidedTransmissionFraction.toFixed(4)} vs T_analytic=${analytical.toFixed(4)}`,
      errorAnalysis: {
        vi: `Độ lệch giải tích = ${(absErr * 100).toFixed(2)}% (trong ±3σ = ±${(3 * mcHigh.transmissionStdErr * 100).toFixed(2)}%).`,
        en: `Analytic deviation = ${(absErr * 100).toFixed(2)}% (within ±3σ = ±${(3 * mcHigh.transmissionStdErr * 100).toFixed(2)}%).`,
      },
      relativeErrorPct: analytical > 0 ? (absErr / analytical) * 100 : 0,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // ---------------------------------------------------------------------------
  // 8 REQUIRED PHYSICS TEST CASES
  // ---------------------------------------------------------------------------

  // Case 1: Alpha ionization
  {
    const sim = runRadiationSimulation(
      makeBaseParams({ radiationType: 'alpha', energyMeV: 5.0, materialId: 'water', thicknessCm: 0.01, seed: 500 })
    );
    const stop5 = getChargedStoppingPower(water, 'alpha', 5.0);
    const csda = computeCsdaRangeCm(water, 'alpha', 5.0);
    // NIST ASTAR total stopping power of 5 MeV alpha in liquid water = 885.5 MeV cm2/g; range ~ 36-38 um (0.0036-0.0038 cm)
    const relErrStop = (Math.abs(stop5.totalCm2G - 885.5) / 885.5) * 100;
    const braggPeakCheck = (sim.deposition.maxLetKeVUm ?? 0) > (sim.deposition.meanLetKeVUm ?? 0);
    const pass = relErrStop < 1.0 && braggPeakCheck && !sim.deposition.transmitted;
    cases.push({
      id: 'case_1_alpha_ionization',
      name: { vi: 'TC-01: Ion hóa bức xạ Alpha & Đỉnh Bragg', en: 'TC-01: Alpha Ionization & Bragg Peak' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'S/ρ(5 MeV H₂O) ≈ 885.5 MeV·cm²/g (NIST ASTAR), quãng chạy ~37 μm, dừng hoàn toàn trong bia 100 μm với LET cực đại > LET trung bình.',
        en: 'S/ρ(5 MeV H₂O) ≈ 885.5 MeV·cm²/g (NIST ASTAR), range ~37 μm, stops inside 100 μm slab with max LET > mean LET.',
      },
      inputConditions: '5.0 MeV α → 0.01 cm (100 μm) Liquid Water',
      actualResult: `S/ρ=${stop5.totalCm2G.toFixed(1)} MeV·cm²/g · R_CSDA=${(csda * 1e4).toFixed(1)} μm · LET_mean=${sim.deposition.meanLetKeVUm?.toFixed(1)} / max=${sim.deposition.maxLetKeVUm?.toFixed(1)} keV/μm`,
      errorAnalysis: {
        vi: `Sai lệch so với chuẩn NIST ASTAR = ${relErrStop.toFixed(3)}%; đỉnh Bragg thể hiện rõ (LET_max/LET_mean = ${((sim.deposition.maxLetKeVUm ?? 0) / Math.max(1, sim.deposition.meanLetKeVUm ?? 1)).toFixed(2)}×).`,
        en: `Deviation vs NIST ASTAR = ${relErrStop.toFixed(3)}%; Bragg peak verified (LET_max/LET_mean = ${((sim.deposition.maxLetKeVUm ?? 0) / Math.max(1, sim.deposition.meanLetKeVUm ?? 1)).toFixed(2)}×).`,
      },
      relativeErrorPct: relErrStop,
      modelFidelity: 'Approximate Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 2: Beta energy loss (Collision vs Bremsstrahlung scaling)
  {
    const stopAl = getChargedStoppingPower(al, 'beta_minus', 1.0);
    const stopPb = getChargedStoppingPower(pb, 'beta_minus', 1.0);
    const radFracAl = stopAl.secondaryCm2G / stopAl.totalCm2G;
    const radFracPb = stopPb.secondaryCm2G / stopPb.totalCm2G;
    const simPb = runRadiationSimulation(
      makeBaseParams({ radiationType: 'beta_minus', energyMeV: 2.0, materialId: 'lead', thicknessCm: 0.25, seed: 501 })
    );
    const relErrAl = (Math.abs(stopAl.totalCm2G - 1.758) / 1.758) * 100;
    const relErrPb = (Math.abs(stopPb.totalCm2G - 1.338) / 1.338) * 100;
    const pass =
      relErrAl < 1.0 &&
      relErrPb < 1.0 &&
      radFracPb > radFracAl * 3 &&
      simPb.deposition.depositedEnergyMeV > 0;
    cases.push({
      id: 'case_2_beta_energy_loss',
      name: { vi: 'TC-02: Mất năng lượng Beta & Bức xạ hãm theo Z', en: 'TC-02: Beta Energy Loss & Z-Dependent Bremsstrahlung' },
      category: 'physics_case',
      expectedBehavior: {
        vi: '1.0 MeV e⁻ khớp NIST ESTAR (Al 1.758, Pb 1.338 MeV·cm²/g) và tỉ lệ bức xạ hãm ở Chì (Z=82) vượt trội Nhôm (Z=13).',
        en: '1.0 MeV e⁻ matches NIST ESTAR (Al 1.758, Pb 1.338 MeV·cm²/g) with markedly higher radiative fraction in Pb (Z=82) vs Al (Z=13).',
      },
      inputConditions: '1.0 MeV β⁻ in Aluminum vs Lead (ESTAR reference); 2.0 MeV β⁻ track in 0.25 cm Pb',
      actualResult: `Al=${stopAl.totalCm2G.toFixed(3)} (rad ${(radFracAl * 100).toFixed(1)}%) · Pb=${stopPb.totalCm2G.toFixed(3)} (rad ${(radFracPb * 100).toFixed(1)}%) MeV·cm²/g`,
      errorAnalysis: {
        vi: `Sai lệch ESTAR Al = ${relErrAl.toFixed(3)}%, Pb = ${relErrPb.toFixed(3)}%.`,
        en: `ESTAR deviation Al = ${relErrAl.toFixed(3)}%, Pb = ${relErrPb.toFixed(3)}%.`,
      },
      relativeErrorPct: Math.max(relErrAl, relErrPb),
      modelFidelity: 'Approximate Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 3: Gamma photoelectric interaction
  {
    const att = getPhotonAttenuation(pb, 0.05);
    const peShare = att.photoelectricCm2G / att.totalMassCm2G;
    const mc = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'gamma', energyMeV: 0.05, materialId: 'lead', thicknessCm: 0.2, runMode: 'batch', batchHistories: 400, seed: 502 }),
      pb
    );
    const peCount = mc.mechanismCounts.photoelectric ?? 0;
    const totalCount = Object.values(mc.mechanismCounts).reduce((a, b) => a + b, 0);
    const mcPeShare = totalCount > 0 ? peCount / totalCount : 0;
    const pass = peShare > 0.9 && mcPeShare > 0.85;
    cases.push({
      id: 'case_3_gamma_photoelectric',
      name: { vi: 'TC-03: Hiệu ứng Quang điện Gamma năng lượng thấp', en: 'TC-03: Gamma Photoelectric Dominance' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Ở 0.05 MeV trong Chì (Z=82), hiệu ứng quang điện chiếm > 90% tổng tiết diện tương tác.',
        en: 'At 0.05 MeV in Lead (Z=82), photoelectric absorption dominates (> 90% of interactions).',
      },
      inputConditions: '0.05 MeV γ → 0.2 cm Lead (400 MC histories)',
      actualResult: `XCOM τ/μ = ${(peShare * 100).toFixed(1)}% · MC Photoelectric = ${(mcPeShare * 100).toFixed(1)}% (${peCount}/${totalCount} events)`,
      errorAnalysis: {
        vi: `Độ lệch tỉ lệ nhánh MC vs XCOM = ${(Math.abs(mcPeShare - peShare) * 100).toFixed(2)}%.`,
        en: `MC vs XCOM branching difference = ${(Math.abs(mcPeShare - peShare) * 100).toFixed(2)}%.`,
      },
      relativeErrorPct: Math.abs(mcPeShare - peShare) * 100,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 4: Gamma Compton scattering
  {
    const att = getPhotonAttenuation(water, 1.0);
    const compShare = att.comptonCm2G / att.totalMassCm2G;
    const mc = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'gamma', energyMeV: 1.0, materialId: 'water', thicknessCm: 20.0, runMode: 'batch', batchHistories: 500, seed: 503 }),
      water
    );
    const compCount = mc.mechanismCounts.compton ?? 0;
    const totalCount = Object.values(mc.mechanismCounts).reduce((a, b) => a + b, 0);
    const mcCompShare = totalCount > 0 ? compCount / totalCount : 0;
    const pass = compShare > 0.99 && mcCompShare > 0.95;
    cases.push({
      id: 'case_4_gamma_compton',
      name: { vi: 'TC-04: Tán xạ Compton Gamma năng lượng trung bình', en: 'TC-04: Gamma Compton Scattering Dominance' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Ở 1.0 MeV trong Nước, tán xạ Compton chiếm > 99% tổng biến cố tương tác.',
        en: 'At 1.0 MeV in Water, Compton scattering dominates (> 99% of interaction events).',
      },
      inputConditions: '1.0 MeV γ → 20.0 cm Liquid Water (500 MC histories)',
      actualResult: `XCOM σ_C/μ = ${(compShare * 100).toFixed(2)}% · MC Compton = ${(mcCompShare * 100).toFixed(1)}% (${compCount}/${totalCount} events)`,
      errorAnalysis: {
        vi: `Độ lệch nhánh Compton = ${(Math.abs(mcCompShare - compShare) * 100).toFixed(2)}%.`,
        en: `Compton branching discrepancy = ${(Math.abs(mcCompShare - compShare) * 100).toFixed(2)}%.`,
      },
      relativeErrorPct: Math.abs(mcCompShare - compShare) * 100,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 5: Gamma pair production
  {
    const attLow = getPhotonAttenuation(pb, 0.8);
    const attHigh = getPhotonAttenuation(pb, 5.0);
    const pairShareHigh = attHigh.pairProductionCm2G / attHigh.totalMassCm2G;
    const mc = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'gamma', energyMeV: 5.0, materialId: 'lead', thicknessCm: 3.0, runMode: 'batch', batchHistories: 500, seed: 504 }),
      pb
    );
    const pairCount = mc.mechanismCounts.pair_production ?? 0;
    const totalCount = Object.values(mc.mechanismCounts).reduce((a, b) => a + b, 0);
    const interactedHistories = Math.max(1, mc.histories - mc.uncollidedCount);
    const primaryPairShare = pairCount / interactedHistories;
    const cascadePairShare = totalCount > 0 ? pairCount / totalCount : 0;
    const pass =
      attLow.pairProductionCm2G === 0 &&
      PAIR_THRESHOLD_MEV > 1.02 &&
      pairShareHigh > 0.42 &&
      Math.abs(primaryPairShare - pairShareHigh) < 0.08;
    cases.push({
      id: 'case_5_gamma_pair_production',
      name: { vi: 'TC-05: Tạo cặp Gamma (Ngưỡng > 1.022 MeV)', en: 'TC-05: Gamma Pair Production (> 1.022 MeV)' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Không có tạo cặp dưới 1.022 MeV (κ = 0 ở 0.8 MeV); ở 5.0 MeV trong Chì, κ/μ ≈ 46.9% và sinh cặp e⁻+e⁺.',
        en: 'Zero pair production below 1.022 MeV (κ = 0 at 0.8 MeV); at 5.0 MeV in Pb, κ/μ ≈ 46.9% generating e⁻+e⁺ pairs.',
      },
      inputConditions: '0.8 MeV vs 5.0 MeV γ → 3.0 cm Lead (500 MC histories)',
      actualResult: `κ(0.8)=0 · XCOM κ/μ(5.0)=${(pairShareHigh * 100).toFixed(1)}% · MC primary=${(primaryPairShare * 100).toFixed(1)}% (${pairCount}/${interactedHistories} interacted; ${(cascadePairShare * 100).toFixed(1)}% of all ${totalCount} cascade events)`,
      errorAnalysis: {
        vi: `Ngưỡng 2m_e c² = ${PAIR_THRESHOLD_MEV.toFixed(4)} MeV được thực thi nghiêm ngặt; tỉ lệ tạo cặp trên tương tác sơ cấp 5 MeV sai lệch ${(Math.abs(primaryPairShare - pairShareHigh) * 100).toFixed(2)}% so với XCOM.`,
        en: `Threshold 2m_e c² = ${PAIR_THRESHOLD_MEV.toFixed(4)} MeV strictly enforced; primary 5 MeV interaction pair share deviates ${(Math.abs(primaryPairShare - pairShareHigh) * 100).toFixed(2)}% from XCOM.`,
      },
      relativeErrorPct: Math.abs(primaryPairShare - pairShareHigh) * 100,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 6: Neutron elastic scattering
  {
    const mcHdpe = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'neutron', energyMeV: 2.0, materialId: 'polyethylene', thicknessCm: 6.0, runMode: 'batch', batchHistories: 400, seed: 505 }),
      hdpe
    );
    const mcPb = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'neutron', energyMeV: 2.0, materialId: 'lead', thicknessCm: 6.0, runMode: 'batch', batchHistories: 400, seed: 505 }),
      pb
    );
    const pass =
      (mcHdpe.mechanismCounts.elastic_scattering ?? 0) > 100 &&
      mcHdpe.meanDepositedMeV > mcPb.meanDepositedMeV * 2.5;
    cases.push({
      id: 'case_6_neutron_elastic',
      name: { vi: 'TC-06: Tán xạ đàn hồi Neutron & Làm chậm bởi Hydro', en: 'TC-06: Neutron Elastic Scattering & Hydrogen Moderation' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Polyethylene giàu Hydro (A≈1) làm chậm neutron 2 MeV và hấp thụ năng lượng giật lùi mạnh gấp nhiều lần so với Chì (A=207).',
        en: 'H-rich Polyethylene (A≈1) moderates 2 MeV neutrons with far greater recoil energy loss per collision than Lead (A=207).',
      },
      inputConditions: '2.0 MeV n⁰ → 6.0 cm Polyethylene vs 6.0 cm Lead (400 MC histories)',
      actualResult: `HDPE mean E_dep=${mcHdpe.meanDepositedMeV.toFixed(3)} MeV (${mcHdpe.mechanismCounts.elastic_scattering ?? 0} elastic) vs Pb mean E_dep=${mcPb.meanDepositedMeV.toFixed(3)} MeV`,
      errorAnalysis: {
        vi: `Tỉ số truyền năng lượng HDPE/Pb = ${(mcHdpe.meanDepositedMeV / Math.max(1e-4, mcPb.meanDepositedMeV)).toFixed(2)}× phù hợp động học va chạm đàn hồi.`,
        en: `HDPE/Pb moderation ratio = ${(mcHdpe.meanDepositedMeV / Math.max(1e-4, mcPb.meanDepositedMeV)).toFixed(2)}× consistent with elastic kinematics.`,
      },
      relativeErrorPct: null,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'APPROXIMATE',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 7: Neutron capture
  {
    const macBpe = getNeutronMacroscopicCrossSections(bpe, 2.53e-8);
    const macWater = getNeutronMacroscopicCrossSections(water, 2.53e-8);
    const mcBpe = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'neutron', energyMeV: 2.53e-8, materialId: 'borated_poly', thicknessCm: 3.0, runMode: 'batch', batchHistories: 500, seed: 506 }),
      bpe
    );
    const absCount = (mcBpe.mechanismCounts.neutron_capture ?? 0) + (mcBpe.mechanismCounts.neutron_reaction ?? 0);
    const pass =
      macBpe.sigmaCaptureCmInv + macBpe.sigmaReactionCmInv > macWater.sigmaCaptureCmInv * 20 &&
      absCount > 350 &&
      mcBpe.uncollidedTransmissionFraction < 0.05;
    cases.push({
      id: 'case_7_neutron_capture',
      name: { vi: 'TC-07: Bắt Neutron nhiệt & Phản ứng ¹⁰B(n,α)⁷Li', en: 'TC-07: Thermal Neutron Capture & ¹⁰B(n,α)⁷Li' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Polyethylene pha Bo 5% hấp thụ mạnh neutron nhiệt (0.0253 eV) qua kênh bắt/phản ứng (n,α), suy giảm xuyên qua < 5%.',
        en: '5% Borated Polyethylene strongly absorbs thermal neutrons (0.0253 eV) via capture/(n,α), yielding < 5% uncollided transmission.',
      },
      inputConditions: '0.0253 eV (2.53×10⁻⁸ MeV) n⁰ → 3.0 cm Borated HDPE (500 MC histories)',
      actualResult: `Capture+Reaction events = ${absCount}/500 · Uncollided T = ${(mcBpe.uncollidedTransmissionFraction * 100).toFixed(2)}%`,
      errorAnalysis: {
        vi: `Tiết diện vĩ mô hấp thụ lớn hơn Nước tinh khiết > 20× theo dữ liệu NCNR ¹⁰B (σ_th = 3835 b).`,
        en: `Macroscopic absorption exceeds pure Water by > 20× per NIST NCNR ¹⁰B (σ_th = 3835 b).`,
      },
      relativeErrorPct: null,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'APPROXIMATE',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  // Case 8: Photon attenuation through a material (Beer-Lambert vs MC)
  {
    const att = getPhotonAttenuation(pb, 1.0);
    const thickness = 2.0;
    const beerLambert = Math.exp(-att.linearMuCmInv * thickness);
    const mc = runBatchMonteCarlo(
      makeBaseParams({ radiationType: 'gamma', energyMeV: 1.0, materialId: 'lead', thicknessCm: thickness, runMode: 'batch', batchHistories: 1500, seed: 507 }),
      pb
    );
    const absErr = Math.abs(mc.uncollidedTransmissionFraction - beerLambert);
    const relErrPct = beerLambert > 0 ? (absErr / beerLambert) * 100 : 0;
    const pass = relErrPct < 10.0 && absErr <= 3.0 * Math.max(0.01, mc.transmissionStdErr);
    cases.push({
      id: 'case_8_photon_attenuation',
      name: { vi: 'TC-08: Suy giảm chùm Photon qua vật liệu (Beer–Lambert)', en: 'TC-08: Photon Attenuation Through Material (Beer–Lambert)' },
      category: 'physics_case',
      expectedBehavior: {
        vi: 'Truyền qua không va chạm Monte Carlo (1500 hạt) khớp nghiệm giải tích I/I₀ = exp(−μx) trong phạm vi 3σ.',
        en: 'Uncollided Monte Carlo transmission (1500 histories) matches analytical I/I₀ = exp(−μx) within 3σ.',
      },
      inputConditions: '1.0 MeV γ → 2.0 cm Lead (μ/ρ = 0.0708 cm²/g, μ = 0.8029 cm⁻¹)',
      actualResult: `Beer–Lambert I/I₀ = ${(beerLambert * 100).toFixed(2)}% · MC Uncollided = ${(mc.uncollidedTransmissionFraction * 100).toFixed(2)}% ± ${(mc.transmissionStdErr * 100).toFixed(2)}%`,
      errorAnalysis: {
        vi: `Sai số tương đối = ${relErrPct.toFixed(2)}% (z-score = ${(absErr / Math.max(1e-6, mc.transmissionStdErr)).toFixed(2)}σ).`,
        en: `Relative error = ${relErrPct.toFixed(2)}% (z-score = ${(absErr / Math.max(1e-6, mc.transmissionStdErr)).toFixed(2)}σ).`,
      },
      relativeErrorPct: relErrPct,
      modelFidelity: 'Monte Carlo Model',
      scientificStatus: 'COMPUTED',
      status: pass ? 'PASS' : 'FAIL',
    });
  }

  const passedCases = cases.filter((c) => c.status === 'PASS').length;
  const failedCases = cases.length - passedCases;

  return {
    executedAtIso: new Date().toISOString(),
    dataVersion: R04_DATA_VERSION,
    totalCases: cases.length,
    passedCases,
    failedCases,
    overallStatus: failedCases === 0 ? 'PASS' : 'FAIL',
    cases,
  };
}
