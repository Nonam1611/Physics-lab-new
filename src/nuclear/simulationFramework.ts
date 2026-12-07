import { ALL_NUCLEAR_SCENARIOS } from './nuclearData';
import type {
  DefenceInDepthLayer,
  NuclearControlParams,
  NuclearSimulationSnapshot,
  ReactorModelId,
  ReactorOperatingState,
  SavedNuclearSession,
  ScenarioSpec,
  TelemetryMetric,
  TrendPoint,
} from './types';

const NUCLEAR_SESSIONS_KEY = 'nuclear_sim_saved_sessions_v1';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function activeStageForProgress(scenario: ScenarioSpec, progress: number): number {
  let idx = 0;
  for (let i = 0; i < scenario.keyStages.length; i++) {
    if (progress >= scenario.keyStages[i].progress) {
      idx = i;
    }
  }
  return idx;
}

// =========================================================================
// ENGINE A: HISTORICAL FISSION ENGINE (CHERNOBYL RBMK-1000 CONCEPTUAL MODEL)
// Distinct model: Graphite moderator + boiling channel + positive void feedback
// =========================================================================
function computeRbmkStep(
  scenario: ScenarioSpec,
  progress: number,
  params: NuclearControlParams
): Omit<NuclearSimulationSnapshot, 'trendHistory'> {
  const stageIdx = activeStageForProgress(scenario, progress);

  // Scenario-driven conceptual perturbation curve (normalized, educational only)
  const flowFactor = clamp(params.coolingFlowNorm, 0.2, 1.4);
  const rodNorm = clamp(params.controlAbsorptionNorm, 0.0, 1.0);
  const removalNorm = clamp(params.heatRemovalNorm, 0.3, 1.4);

  let reactivityNorm = 0.0; // -1..+1 conceptual reactivity balance
  let voidFraction = 0.24; // 0..1 conceptual steam void fraction in pressure channels
  let thermalNorm = 0.72; // 0..1.6 normalized thermal output
  let pressureNorm = 0.68; // 0..1.4 normalized channel steam stress
  let containmentStressNorm = 0.22; // 0..1.4 structural stress on biological shield / hall
  let structuralDisruption = 0; // 0..1
  let rodInsertion = rodNorm;
  let operatingState: ReactorOperatingState = 'NORMAL';
  let causeConsequenceStepVi =
    'Lò vận hành ở mức cân bằng kênh sôi khái niệm; graphit làm chậm neutron, nước tuần hoàn mang nhiệt.';

  if (scenario.id === 'ch_design') {
    const gentleVoidWave = Math.sin(progress * Math.PI) * 0.14;
    voidFraction = clamp(0.24 + gentleVoidWave + (1.0 - flowFactor) * 0.28, 0.12, 0.78);
    // Positive void coefficient concept: higher void shifts reactivity upward
    reactivityNorm = clamp((voidFraction - 0.24) * 0.85 - (rodNorm - 0.48) * 0.9, -0.5, 0.55);
    thermalNorm = clamp(0.74 + reactivityNorm * 0.55, 0.18, 1.25);
    pressureNorm = clamp(0.65 + (thermalNorm - 0.7) * 0.35 / removalNorm, 0.25, 1.1);
    containmentStressNorm = clamp(pressureNorm * 0.38, 0.15, 0.65);
    operatingState = reactivityNorm > 0.25 || voidFraction > 0.52 ? 'WARNING' : 'NORMAL';
    causeConsequenceStepVi =
      'Đặc trưng thiết kế: khi tỉ lệ hơi tăng làm giảm hấp thụ neutron của nước, độ phản ứng có xu hướng dịch chuyển dương (Positive Void Feedback).';
  } else if (scenario.id === 'ch_human_org') {
    const marginDrop = progress * 0.42;
    voidFraction = clamp(0.26 + marginDrop * 0.35 + (1.0 - flowFactor) * 0.3, 0.15, 0.82);
    rodInsertion = clamp(rodNorm * (1 - progress * 0.35), 0.12, 1.0);
    reactivityNorm = clamp(0.06 + marginDrop * 0.45 - (rodInsertion - 0.3) * 0.65, -0.4, 0.55);
    thermalNorm = clamp(0.32 + progress * 0.35 + Math.max(0, reactivityNorm) * 0.45, 0.18, 1.15);
    pressureNorm = clamp(0.54 + progress * 0.28, 0.3, 1.05);
    containmentStressNorm = clamp(0.28 + progress * 0.35, 0.18, 0.82);
    operatingState = progress > 0.22 ? 'WARNING' : 'NORMAL';
    causeConsequenceStepVi =
      'Suy giảm văn hóa an toàn: biên thanh hấp thụ dự phòng thu hẹp kết hợp thiếu minh bạch về khiếm khuyết thiết kế làm vùng hoạt mất khả năng tự ổn định.';
  } else if (scenario.id === 'ch_instability') {
    const surge = Math.pow(clamp((progress - 0.25) / 0.75, 0, 1), 1.6);
    voidFraction = clamp(0.28 + surge * 0.64 + (1.0 - flowFactor) * 0.25, 0.2, 0.96);
    // Localized graphite-tip positive spike concept near 0.75..0.92
    const tipBump = progress > 0.7 ? Math.sin(((progress - 0.7) / 0.3) * Math.PI) * 0.28 : 0;
    rodInsertion = progress > 0.7 ? clamp(rodNorm + (progress - 0.7) * 1.4, 0.2, 0.85) : rodNorm;
    reactivityNorm = clamp(0.08 + surge * 0.52 + tipBump - (rodNorm - 0.25) * 0.45, -0.35, 0.92);
    thermalNorm = clamp(0.42 + surge * 0.92 + tipBump * 0.4, 0.2, 1.52);
    pressureNorm = clamp(0.62 + surge * 0.68 / removalNorm, 0.35, 1.38);
    containmentStressNorm = clamp(0.35 + surge * 0.78, 0.2, 1.25);
    operatingState = progress < 0.4 ? 'WARNING' : 'PROTECTION';
    causeConsequenceStepVi =
      'Mất biên an toàn: lưu lượng làm mát giảm thúc đẩy sinh hơi nhanh -> phản hồi rỗng dương khuếch đại công suất và gây xung nhiệt cục bộ.';
  } else {
    // ch_progression: Conceptual Accident Progression + Lessons Learned
    if (progress < 0.35) {
      const k = progress / 0.35;
      voidFraction = clamp(0.38 + k * 0.56, 0.25, 0.96);
      reactivityNorm = clamp(0.18 + k * 0.68, 0, 0.94);
      thermalNorm = clamp(0.55 + k * 0.98, 0.3, 1.55);
      pressureNorm = clamp(0.7 + k * 0.68, 0.4, 1.4);
      containmentStressNorm = clamp(0.45 + k * 0.75, 0.25, 1.32);
      structuralDisruption = clamp(k * 0.28, 0, 0.3);
      operatingState = k < 0.5 ? 'WARNING' : 'PROTECTION';
      causeConsequenceStepVi =
        'Giai đoạn 1 (Khái niệm): Quá độ phản hồi dương đẩy nhanh tốc độ sinh hơi, gây tăng áp suất hơi vượt giới hạn cơ học trong khoang lò.';
    } else if (progress < 0.75) {
      const k = (progress - 0.35) / 0.4;
      voidFraction = clamp(0.95 - k * 0.15, 0.6, 0.98);
      reactivityNorm = clamp(0.75 - k * 0.95, -0.35, 0.85);
      thermalNorm = clamp(1.48 - k * 0.62, 0.65, 1.52);
      pressureNorm = clamp(1.36 - k * 0.65, 0.45, 1.38);
      containmentStressNorm = clamp(1.34 - k * 0.14, 0.9, 1.38);
      structuralDisruption = clamp(0.35 + k * 0.65, 0.3, 1.0);
      operatingState = 'PROTECTION';
      causeConsequenceStepVi =
        'Giai đoạn 2 (Phá hủy hơi–cơ học): Áp suất hơi cực đại làm xê dịch tấm chắn sinh học phía trên (UBS) và hư hỏng mái nhà lò do thiếu vòm ngăn chặn áp suất cao.';
    } else {
      const k = (progress - 0.75) / 0.25;
      voidFraction = clamp(0.65 - k * 0.35, 0.2, 0.75);
      reactivityNorm = -0.65;
      thermalNorm = clamp(0.75 - k * 0.45, 0.22, 0.85);
      pressureNorm = clamp(0.55 - k * 0.35, 0.15, 0.6);
      containmentStressNorm = clamp(1.1 - k * 0.35, 0.68, 1.15);
      structuralDisruption = clamp(1.0 - k * 0.18, 0.8, 1.0);
      operatingState = 'RECOVERY';
      causeConsequenceStepVi =
        'Giai đoạn 3 (Cô lập & Bài học INSAG-7): Công trình che chắn cô lập phóng xạ lâu dài; quốc tế chuẩn hóa thiết kế phản hồi âm và 5 tầng Defence in Depth.';
    }
  }

  const metrics: TelemetryMetric[] = [
    {
      id: 'ch_thermal',
      labelVi: 'Công suất Nhiệt chuẩn hóa',
      termEn: 'Normalized Thermal Index',
      value: thermalNorm * 100,
      formattedValue: `${(thermalNorm * 100).toFixed(1)}`,
      unitOrScale: '% chuẩn hóa',
      provenance: 'approximation',
      explanationVi: 'Tỉ lệ sinh nhiệt phân hạch trong các kênh nhiên liệu so với mức tham chiếu danh định của mô hình.',
      limitationVi: 'Chỉ là chỉ số chuẩn hóa giáo dục (0–155%), không phải công suất nhiệt MWt đo đạc thực tế.',
      status: thermalNorm > 1.15 ? 'alert' : thermalNorm > 0.95 ? 'caution' : 'nominal',
    },
    {
      id: 'ch_reactivity',
      labelVi: 'Chỉ số Độ phản ứng (Reactivity)',
      termEn: 'Normalized Reactivity Balance',
      value: reactivityNorm,
      formattedValue: `${reactivityNorm >= 0 ? '+' : ''}${reactivityNorm.toFixed(2)}`,
      unitOrScale: 'chỉ số Δk norm',
      provenance: 'approximation',
      explanationVi: 'Thể hiện xu hướng cân bằng neutron dưới ảnh hưởng kết hợp của thanh hấp thụ và hiệu ứng rỗng dương RBMK.',
      limitationVi: 'Mô hình một điểm tuyến tính hóa khái niệm, không giải phương trình khuếch tán neutron 3D theo từng cụm nhiên liệu.',
      status: reactivityNorm > 0.42 ? 'alert' : reactivityNorm > 0.18 ? 'caution' : 'nominal',
    },
    {
      id: 'ch_void',
      labelVi: 'Tỉ lệ Hơi vùng hoạt (Void Fraction)',
      termEn: 'Conceptual Channel Void',
      value: voidFraction * 100,
      formattedValue: `${(voidFraction * 100).toFixed(0)}`,
      unitOrScale: '% thể tích hơi',
      provenance: 'computed',
      explanationVi: 'Tỉ phần hơi nước trong kênh áp lực. Ở lò RBMK-1986, lượng hơi tăng làm tăng độ phản ứng do giảm hấp thụ neutron của nước.',
      limitationVi: 'Ước lượng gộp toàn vùng hoạt thay vì phân bố hai pha dọc từng ống áp lực.',
      status: voidFraction > 0.68 ? 'alert' : voidFraction > 0.45 ? 'caution' : 'nominal',
    },
    {
      id: 'ch_coolant',
      labelVi: 'Lưu lượng Làm mát chuẩn hóa',
      termEn: 'Normalized Coolant Flow',
      value: flowFactor * 100,
      formattedValue: `${(flowFactor * 100).toFixed(0)}`,
      unitOrScale: '% định mức',
      provenance: 'computed',
      explanationVi: 'Lưu lượng nước tuần hoàn do cụm bơm chính cấp vào đáy các kênh nhiên liệu.',
      limitationVi: 'Biến đầu vào điều chỉnh tuyến tính trong sandbox.',
      status: flowFactor < 0.65 ? 'alert' : flowFactor < 0.85 ? 'caution' : 'nominal',
    },
    {
      id: 'ch_stress',
      labelVi: 'Ứng suất Kết cấu & Tấm chắn UBS',
      termEn: 'Conceptual Structural Stress',
      value: containmentStressNorm * 100,
      formattedValue: `${(containmentStressNorm * 100).toFixed(0)}`,
      unitOrScale: '% ngưỡng chịu lực',
      provenance: 'illustrative',
      explanationVi: 'Mức độ tải áp suất hơi tác động lên khoang lò và tấm chắn sinh học phía trên (không có vòm containment toàn phần).',
      limitationVi: 'Giá trị minh họa trực quan phục vụ phân tích hậu quả kết cấu, không phải mô phỏng phần tử hữu hạn.',
      status: containmentStressNorm > 0.9 ? 'alert' : containmentStressNorm > 0.62 ? 'caution' : 'nominal',
    },
  ];

  const defenceLayers: DefenceInDepthLayer[] = [
    {
      level: 1,
      nameVi: 'Tầng 1: Ngăn ngừa & Thiết kế bảo thủ',
      termEn: 'Level 1: Prevention & Inherent Design',
      objectiveVi: 'Ngăn sai lệch bằng vật lý tự ổn định và biên thiết kế an toàn.',
      mechanismsVi: 'Đặc trưng RBMK-1986: Hệ số rỗng dương & đầu graphit thanh điều khiển.',
      status: scenario.id === 'ch_design' ? 'challenged' : 'failed',
      statusNoteVi: 'Theo IAEA INSAG-7, thiết kế vùng hoạt tạo phản hồi dương làm suy yếu Tầng 1.',
    },
    {
      level: 2,
      nameVi: 'Tầng 2: Kiểm soát bất thường',
      termEn: 'Level 2: Control & Surveillance',
      objectiveVi: 'Phát hiện sớm sai lệch và giữ lò trong giới hạn cho phép.',
      mechanismsVi: 'Giám sát thông số & văn hóa tuân thủ biên độ thanh hấp thụ.',
      status: scenario.id === 'ch_design' ? 'active' : 'failed',
      statusNoteVi: 'Suy giảm nhận thức rủi ro khiến rào cản kiểm soát vận hành bị mất hiệu lực.',
    },
    {
      level: 3,
      nameVi: 'Tầng 3: Bảo vệ kỹ thuật (SCRAM / ECCS)',
      termEn: 'Level 3: Engineered Safety Features',
      objectiveVi: 'Dừng phản ứng khẩn cấp và giải nhiệt khi vượt giới hạn.',
      mechanismsVi: 'Hệ dừng AZ-5 chậm và xung phản ứng cục bộ do thiết kế đầu thanh 1986.',
      status: structuralDisruption > 0.25 ? 'failed' : 'degraded',
      statusNoteVi: 'Quá độ vượt ngoài khả năng can thiệp kịp thời của thiết kế bảo vệ năm 1986.',
    },
    {
      level: 4,
      nameVi: 'Tầng 4: Cô lập & Vòm ngăn chặn',
      termEn: 'Level 4: Containment & Confinement',
      objectiveVi: 'Giữ kín phóng xạ bên trong nhà lò ngay cả khi vùng hoạt hư hại.',
      mechanismsVi: 'Thiếu vòm bê tông dự ứng lực kín toàn phần; chỉ có mái nhà lò công nghiệp.',
      status: structuralDisruption > 0.2 ? 'failed' : 'degraded',
      statusNoteVi: 'Không giữ được áp suất hơi dẫn tới hư hỏng kết cấu và phát tán phóng xạ.',
    },
    {
      level: 5,
      nameVi: 'Tầng 5: Ứng phó khẩn cấp ngoài công trường',
      termEn: 'Level 5: Off-Site Emergency Response',
      objectiveVi: 'Sơ tán, che chắn và giảm thiểu phơi nhiễm cho cộng đồng.',
      mechanismsVi: 'Khoanh vùng cấm, công trình che chắn Sarcophagus & Vòm an toàn mới.',
      status: progress > 0.72 && scenario.id === 'ch_progression' ? 'active' : 'challenged',
      statusNoteVi: 'Khi các tầng trong thất bại, toàn bộ gánh nặng dồn sang ứng phó khẩn cấp ngoài hiện trường.',
    },
  ];

  return {
    modelId: 'chernobyl',
    scenarioId: scenario.id,
    operatingState,
    simTimeSec: progress * scenario.durationSec,
    progress,
    activeStageIndex: stageIdx,
    params,
    metrics,
    visual: {
      thermalGlow: clamp(thermalNorm / 1.4, 0.1, 1),
      rodInsertion,
      voidOrSteamFraction: voidFraction,
      coolantFlowRate: flowFactor,
      structuralDisruption,
      confinementActive: scenario.id === 'ch_progression' && progress >= 0.85,
      eccsFlowActive: false,
      residualHeatMode: false,
    },
    defenceLayers,
    causeConsequenceStepVi,
  };
}

// =========================================================================
// ENGINE B: MODERN NUCLEAR SAFETY ENGINE (GENERIC PWR + IAEA INSAG-10 DiD)
// Distinct model: Negative temperature/void feedback + isolated loops + passive safety
// =========================================================================
function computeModernSafetyStep(
  scenario: ScenarioSpec,
  progress: number,
  params: NuclearControlParams
): Omit<NuclearSimulationSnapshot, 'trendHistory'> {
  const stageIdx = activeStageForProgress(scenario, progress);
  const flowFactor = clamp(params.coolingFlowNorm, 0.2, 1.4);
  const rodNorm = clamp(params.controlAbsorptionNorm, 0.0, 1.0);
  const removalNorm = clamp(params.heatRemovalNorm, 0.2, 1.5);

  let rodInsertion = rodNorm;
  let thermalNorm = 1.0;
  let reactivityNorm = 0.0;
  let pressureNorm = 0.75; // nominal high-pressure liquid primary (normalized 0.75)
  let containmentStressNorm = 0.08;
  let voidFraction = 0.02; // Pressurized water suppresses core boiling
  let eccsFlowActive = false;
  let residualHeatMode = false;
  let operatingState: ReactorOperatingState = 'NORMAL';
  let causeConsequenceStepVi =
    'Lò PWR vận hành ổn định: nước sơ cấp giữ áp suất cao không sôi, phản hồi nhiệt âm tự cân bằng công suất.';

  if (scenario.id === 'mod_normal') {
    // Negative feedback damps small perturbations cleanly
    const targetPower = clamp(1.0 - (rodNorm - 0.45) * 0.95, 0.2, 1.12);
    const feedbackDamp = -0.18 * (targetPower - 1.0) - (1.0 - flowFactor) * 0.12;
    reactivityNorm = clamp(feedbackDamp, -0.35, 0.15);
    thermalNorm = clamp(targetPower + reactivityNorm * 0.25, 0.15, 1.15);
    pressureNorm = clamp(0.75 + (thermalNorm - removalNorm) * 0.16, 0.45, 0.96);
    containmentStressNorm = 0.06;
    operatingState = flowFactor < 0.7 || thermalNorm > 1.08 ? 'WARNING' : 'NORMAL';
    causeConsequenceStepVi =
      'Tầng 1 (Ngăn ngừa): Mạch sơ cấp hoàn toàn kín bên trong vòm ngăn chặn; bộ sinh hơi truyền nhiệt sạch sang tuabin.';
  } else if (scenario.id === 'mod_abnormal') {
    const flowDip = Math.sin(Math.min(1, progress * 1.15) * Math.PI) * 0.24;
    const effFlow = clamp(flowFactor - flowDip, 0.35, 1.4);
    if (progress < 0.25) {
      operatingState = 'NORMAL';
      thermalNorm = 0.96;
      reactivityNorm = -0.02;
      causeConsequenceStepVi =
        'Phát hiện sớm sai lệch: Cảm biến lưu lượng sơ cấp ghi nhận suy giảm nhẹ khỏi giá trị danh định.';
    } else if (progress < 0.72) {
      operatingState = 'WARNING';
      rodInsertion = clamp(Math.max(rodNorm, 0.64), 0.4, 1.0);
      reactivityNorm = clamp(-0.18 - (1.0 - effFlow) * 0.15, -0.45, 0.05);
      thermalNorm = clamp(0.96 - (progress - 0.25) * 0.65, 0.52, 1.05);
      pressureNorm = clamp(0.78 + (1.0 - effFlow) * 0.14, 0.6, 0.96);
      containmentStressNorm = 0.12;
      causeConsequenceStepVi =
        'Tầng 2 (Kiểm soát bất thường): Cảnh báo WARNING kích hoạt chèn thanh điều khiển tự động để hạ công suất khớp khả năng giải nhiệt.';
    } else {
      operatingState = 'NORMAL';
      rodInsertion = clamp(Math.max(rodNorm, 0.66), 0.45, 1.0);
      reactivityNorm = 0.0;
      thermalNorm = 0.65;
      pressureNorm = 0.74;
      containmentStressNorm = 0.08;
      causeConsequenceStepVi =
        'Quá độ ổn định thành công ở công suất giảm nhẹ mà chưa cần kích hoạt dừng lò khẩn cấp (SCRAM).';
    }
  } else if (scenario.id === 'mod_protection') {
    if (progress < 0.3) {
      const k = progress / 0.3;
      operatingState = 'WARNING';
      thermalNorm = clamp(1.0 + k * 0.14, 0.85, 1.18);
      pressureNorm = clamp(0.76 + k * 0.24, 0.7, 1.05);
      reactivityNorm = clamp(0.04 - k * 0.06, -0.1, 0.1);
      containmentStressNorm = clamp(0.12 + k * 0.22, 0.08, 0.38);
      causeConsequenceStepVi =
        'Tầng 2 -> Tầng 3: Mất giải nhiệt thứ cấp làm áp suất sơ cấp tăng chạm ngưỡng đặt bảo vệ độc lập.';
    } else if (progress < 0.68) {
      const k = (progress - 0.3) / 0.38;
      operatingState = 'PROTECTION';
      // Automatic Reactor Trip (SCRAM): gravity control rods drop to 1.0!
      rodInsertion = params.autoProtectionEnabled ? 1.0 : clamp(rodNorm + k * 0.45, 0.4, 1.0);
      eccsFlowActive = true;
      residualHeatMode = true;
      reactivityNorm = -0.88;
      thermalNorm = clamp(0.85 * Math.exp(-k * 2.4) + 0.07, 0.08, 0.95);
      pressureNorm = clamp(1.02 - k * 0.34, 0.6, 1.05);
      containmentStressNorm = clamp(0.36 - k * 0.14, 0.15, 0.42);
      causeConsequenceStepVi =
        'Tầng 3 (Bảo vệ tự động): Cuộn giữ ngắt điện -> toàn bộ thanh hấp thụ rơi trọng lực xuống 100% (SCRAM) đồng thời bơm ECCS cấp nước bù an toàn.';
    } else {
      const k = (progress - 0.68) / 0.32;
      operatingState = 'SHUTDOWN';
      rodInsertion = 1.0;
      eccsFlowActive = true;
      residualHeatMode = true;
      reactivityNorm = -0.92;
      thermalNorm = clamp(0.09 - k * 0.045, 0.03, 0.12);
      pressureNorm = clamp(0.68 - k * 0.22, 0.35, 0.72);
      containmentStressNorm = clamp(0.22 - k * 0.1, 0.08, 0.26);
      causeConsequenceStepVi =
        'Dừng lò an toàn (SHUTDOWN): Phản ứng dây chuyền ngừng hẳn; hệ RHR giải nhiệt phân rã và vòm ngăn chặn cô lập hoàn toàn không rò rỉ.';
    }
  } else if (scenario.id === 'mod_shutdown') {
    rodInsertion = 1.0;
    residualHeatMode = true;
    eccsFlowActive = progress < 0.5;
    reactivityNorm = -0.95;
    thermalNorm = clamp(0.08 * Math.exp(-progress * 1.45), 0.015, 0.1);
    pressureNorm = clamp(0.58 - progress * 0.36 / removalNorm, 0.14, 0.62);
    containmentStressNorm = clamp(0.14 - progress * 0.08, 0.04, 0.18);
    operatingState = progress > 0.85 ? 'RECOVERY' : 'SHUTDOWN';
    causeConsequenceStepVi =
      'Vùng hoạt ở trạng thái dưới tới hạn sâu: nhiệt phân rã (Decay Heat) giảm theo hàm mũ và được hệ thống RHR / bể nước bị động thu nhận liên tục.';
  } else if (scenario.id === 'mod_recovery') {
    rodInsertion = 1.0;
    residualHeatMode = true;
    eccsFlowActive = progress < 0.35;
    reactivityNorm = -0.95;
    thermalNorm = clamp(0.055 * Math.exp(-progress * 1.3), 0.01, 0.07);
    pressureNorm = clamp(0.42 - progress * 0.26, 0.12, 0.45);
    containmentStressNorm = clamp(0.32 * (1 - progress * 0.75), 0.06, 0.35);
    operatingState = progress < 0.4 ? 'SHUTDOWN' : 'RECOVERY';
    causeConsequenceStepVi =
      'Tầng 4 (Quản lý phục hồi): Phun dập áp suất và trao đổi nhiệt kín đưa vòm ngăn chặn về áp suất khí quyển ổn định dài hạn.';
  } else {
    // mod_did_audit: 5-Layer Defence in Depth Showcase
    if (progress < 0.3) {
      operatingState = 'NORMAL';
      thermalNorm = 0.98;
      reactivityNorm = -0.02;
      pressureNorm = 0.76;
      containmentStressNorm = 0.08;
    } else if (progress < 0.65) {
      operatingState = 'PROTECTION';
      rodInsertion = 1.0;
      eccsFlowActive = true;
      residualHeatMode = true;
      reactivityNorm = -0.9;
      thermalNorm = 0.14;
      pressureNorm = 0.64;
      containmentStressNorm = 0.24;
    } else {
      operatingState = 'RECOVERY';
      rodInsertion = 1.0;
      residualHeatMode = true;
      reactivityNorm = -0.95;
      thermalNorm = 0.03;
      pressureNorm = 0.25;
      containmentStressNorm = 0.09;
    }
    causeConsequenceStepVi =
      'Kiểm định IAEA INSAG-10: Mỗi tầng độc lập ngăn chặn leo thang — nếu Tầng 1–2 bị thách thức, Tầng 3 tự động ngắt lò và Tầng 4 giữ kín tuyệt đối.';
  }

  const metrics: TelemetryMetric[] = [
    {
      id: 'mod_thermal',
      labelVi: residualHeatMode ? 'Công suất Nhiệt phân rã' : 'Công suất Nhiệt vùng hoạt',
      termEn: residualHeatMode ? 'Decay Heat Power Norm' : 'Core Thermal Power Norm',
      value: thermalNorm * 100,
      formattedValue: `${(thermalNorm * 100).toFixed(1)}`,
      unitOrScale: '% định mức',
      provenance: 'computed',
      explanationVi: residualHeatMode
        ? 'Nhiệt lượng sinh ra từ phân rã tự nhiên của sản phẩm phân hạch sau khi lò đã dừng.'
        : 'Công suất nhiệt cân bằng dưới tác động của phản hồi âm Doppler/nước điều chậm.',
      limitationVi: 'Giá trị chuẩn hóa trên thang mô hình khái niệm 0–120%.',
      status: thermalNorm > 1.08 ? 'caution' : 'nominal',
    },
    {
      id: 'mod_reactivity',
      labelVi: 'Độ phản ứng & Phản hồi âm',
      termEn: 'Negative Reactivity Margin',
      value: reactivityNorm,
      formattedValue: `${reactivityNorm >= 0 ? '+' : ''}${reactivityNorm.toFixed(2)}`,
      unitOrScale: 'chỉ số Δk norm',
      provenance: 'computed',
      explanationVi: 'Hệ số nhiệt độ và rỗng âm tự động đưa độ phản ứng về giá trị âm khi nhiệt độ hoặc thanh chèn tăng.',
      limitationVi: 'Mô hình động học điểm chuẩn hóa giáo dục.',
      status: reactivityNorm > 0.08 ? 'caution' : 'nominal',
    },
    {
      id: 'mod_pressure',
      labelVi: 'Áp suất Mạch sơ cấp chuẩn hóa',
      termEn: 'Primary Loop Pressure Norm',
      value: pressureNorm * 100,
      formattedValue: `${(pressureNorm * 100).toFixed(0)}`,
      unitOrScale: '% dải thiết kế',
      provenance: 'approximation',
      explanationVi: 'Áp suất cao giúp nước sơ cấp duy trì trạng thái lỏng và ổn định truyền nhiệt sang bộ sinh hơi.',
      limitationVi: 'Tỉ lệ hóa theo dải thiết kế để minh họa, không hiển thị bar/MPa riêng của nhà máy cụ thể.',
      status: pressureNorm > 0.96 ? 'alert' : pressureNorm > 0.85 ? 'caution' : 'nominal',
    },
    {
      id: 'mod_rod_pos',
      labelVi: 'Mức chèn Thanh hấp thụ SCRAM',
      termEn: 'Control Rod Insertion Depth',
      value: rodInsertion * 100,
      formattedValue: `${(rodInsertion * 100).toFixed(0)}`,
      unitOrScale: '% chèn xuống',
      provenance: 'computed',
      explanationVi: '100% tương ứng toàn bộ thanh điều khiển rơi hoàn toàn xuống đáy vùng hoạt bằng trọng lực.',
      limitationVi: 'Biểu diễn nhóm thanh đồng bộ trong không gian 3D/2D.',
      status: 'nominal',
    },
    {
      id: 'mod_containment',
      labelVi: 'Biên toàn vẹn Vòm ngăn chặn',
      termEn: 'Containment Integrity Margin',
      value: Math.max(0, 100 - containmentStressNorm * 100),
      formattedValue: `${Math.max(0, 100 - containmentStressNorm * 100).toFixed(0)}`,
      unitOrScale: '% biên dự trữ',
      provenance: 'illustrative',
      explanationVi: 'Biên độ an toàn còn lại của vòm bê tông dự ứng lực lót thép so với ngưỡng thiết kế.',
      limitationVi: 'Chỉ số minh họa Tầng 4 Phòng vệ theo chiều sâu.',
      status: containmentStressNorm > 0.45 ? 'caution' : 'nominal',
    },
  ];

  const defenceLayers: DefenceInDepthLayer[] = [
    {
      level: 1,
      nameVi: 'Tầng 1: Ngăn ngừa bất thường',
      termEn: 'Level 1: Prevention',
      objectiveVi: 'Thiết kế bảo thủ, vật liệu bền, phản hồi nhiệt âm tự ổn định.',
      mechanismsVi: 'Bó nhiên liệu UO₂, RPV thép rèn, tách biệt sơ cấp/thứ cấp.',
      status: operatingState === 'NORMAL' ? 'active' : 'challenged',
      statusNoteVi: 'Phản hồi âm nội tại chủ động hạn chế dao động công suất.',
    },
    {
      level: 2,
      nameVi: 'Tầng 2: Kiểm soát & Phát hiện lỗi',
      termEn: 'Level 2: Control & Limitation',
      objectiveVi: 'Phát hiện sớm sai lệch lưu lượng/nhiệt và điều chỉnh kịp thời.',
      mechanismsVi: 'Hệ giám sát đa kênh & chèn thanh điều khiển tự động.',
      status: operatingState === 'WARNING' || operatingState === 'NORMAL' ? 'active' : 'challenged',
      statusNoteVi: 'Cảnh báo sớm khi thông số trôi khỏi dải danh định.',
    },
    {
      level: 3,
      nameVi: 'Tầng 3: Tính năng an toàn kỹ thuật',
      termEn: 'Level 3: Engineered Safety (SCRAM & ECCS)',
      objectiveVi: 'Dừng phản ứng dây chuyền và làm mát khẩn cấp hoàn toàn tự động.',
      mechanismsVi: 'Thả thanh trọng lực fail-safe + bơm ECCS + giải nhiệt dư RHR.',
      status: 'active',
      statusNoteVi:
        operatingState === 'PROTECTION' || operatingState === 'SHUTDOWN'
          ? 'Đang kích hoạt bảo vệ tự động: thanh đã rơi và tuần hoàn giải nhiệt đang chạy.'
          : 'Luôn ở trạng thái trực chiến độc lập với hệ điều khiển thường.',
    },
    {
      level: 4,
      nameVi: 'Tầng 4: Vòm ngăn chặn & Cô lập',
      termEn: 'Level 4: Containment & Confinement',
      objectiveVi: 'Ngăn hoàn toàn mọi phát tán phóng xạ ra ngoài công trình.',
      mechanismsVi: 'Vòm bê tông dự ứng lực kín khí + phun dập áp suất nội bộ.',
      status: 'active',
      statusNoteVi: 'Tất cả 4 hàng rào vật lý (viên gốm -> vỏ thanh -> RPV -> vòm) đều nguyên vẹn.',
    },
    {
      level: 5,
      nameVi: 'Tầng 5: Sẵn sàng ứng phó khẩn cấp',
      termEn: 'Level 5: Emergency Preparedness',
      objectiveVi: 'Lớp bảo vệ cộng đồng và môi trường độc lập cuối cùng.',
      mechanismsVi: 'Vùng dự phòng hành động khẩn cấp & phối hợp cơ quan an toàn hạt nhân.',
      status: 'active',
      statusNoteVi: 'Không phát tán ra ngoài nhà máy nhờ Tầng 1–4 kiểm soát thành công.',
    },
  ];

  return {
    modelId: 'modern',
    scenarioId: scenario.id,
    operatingState,
    simTimeSec: progress * scenario.durationSec,
    progress,
    activeStageIndex: stageIdx,
    params,
    metrics,
    visual: {
      thermalGlow: clamp(thermalNorm, 0.08, 1),
      rodInsertion,
      voidOrSteamFraction: voidFraction,
      coolantFlowRate: flowFactor,
      structuralDisruption: 0,
      confinementActive: true,
      eccsFlowActive,
      residualHeatMode,
    },
    defenceLayers,
    causeConsequenceStepVi,
  };
}

export function evaluateNuclearSimulation(
  modelId: ReactorModelId,
  scenarioId: string,
  progress: number,
  params: NuclearControlParams
): NuclearSimulationSnapshot {
  const scenario =
    ALL_NUCLEAR_SCENARIOS.find((s) => s.id === scenarioId && s.modelId === modelId) ??
    ALL_NUCLEAR_SCENARIOS.find((s) => s.modelId === modelId)!;

  const clampedP = clamp(progress, 0, 1);
  const base =
    modelId === 'chernobyl'
      ? computeRbmkStep(scenario, clampedP, params)
      : computeModernSafetyStep(scenario, clampedP, params);

  // Compute deterministic trend history from t = 0..clampedP (28 sample points)
  // so 2D/3D switches and timeline scrubs always show a smooth, physically aligned curve!
  const steps = 28;
  const trendHistory: TrendPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const sampleP = (clampedP * i) / steps;
    const sample =
      modelId === 'chernobyl'
        ? computeRbmkStep(scenario, sampleP, params)
        : computeModernSafetyStep(scenario, sampleP, params);
    const thermal = (sample.metrics[0]?.value ?? 0) / 100;
    const react = sample.metrics[1]?.value ?? 0;
    const flow = sample.visual.coolantFlowRate;
    const stress =
      modelId === 'chernobyl'
        ? (sample.metrics[4]?.value ?? 0) / 100
        : 1 - (sample.metrics[4]?.value ?? 100) / 100;
    const press =
      modelId === 'modern'
        ? (sample.metrics[2]?.value ?? 70) / 100
        : clamp(0.4 + thermal * 0.45, 0.2, 1.35);

    trendHistory.push({
      t: sampleP,
      thermalNorm: thermal,
      reactivityNorm: react,
      coolantFlowNorm: flow,
      containmentStressNorm: stress,
      pressureNorm: press,
    });
  }

  return {
    ...base,
    trendHistory,
  };
}

export function listSavedNuclearSessions(): SavedNuclearSession[] {
  try {
    const raw = localStorage.getItem(NUCLEAR_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedNuclearSession[]) : [];
  } catch {
    return [];
  }
}

export function saveNuclearSession(
  input: Omit<SavedNuclearSession, 'id' | 'createdAt'>
): SavedNuclearSession {
  const entry: SavedNuclearSession = {
    ...input,
    id: `nuc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  try {
    const existing = listSavedNuclearSessions();
    const next = [entry, ...existing].slice(0, 20);
    localStorage.setItem(NUCLEAR_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return entry;
}

export function deleteNuclearSession(id: string): SavedNuclearSession[] {
  const next = listSavedNuclearSessions().filter((s) => s.id !== id);
  try {
    localStorage.setItem(NUCLEAR_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
