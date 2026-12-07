import type {
  ComponentSpec,
  DataProvenance,
  LayerId,
  ReactorModelId,
  ReactorOperatingState,
  ScenarioSpec,
} from './types';

export const PROVENANCE_LABELS: Record<
  DataProvenance,
  { vi: string; en: string; descVi: string }
> = {
  reference: {
    vi: 'Dữ liệu tham chiếu (IAEA)',
    en: 'Reference Data (IAEA)',
    descVi: 'Thông số và đặc trưng kiến trúc đối chiếu từ tài liệu IAEA INSAG-7 / INSAG-10.',
  },
  computed: {
    vi: 'Tính toán chuẩn hóa',
    en: 'Computed Normalized',
    descVi: 'Kết quả giải tích từ mô hình cân bằng năng lượng và phản hồi chuẩn hóa nội bộ.',
  },
  approximation: {
    vi: 'Xấp xỉ đơn giản hóa',
    en: 'Simplified Approximation',
    descVi: 'Biến chuẩn hóa khái niệm (0–100%) nhằm minh họa xu hướng vật lý, không thay thế bộ giải thủy nhiệt 3D.',
  },
  illustrative: {
    vi: 'Hoạt ảnh minh họa',
    en: 'Illustrative Animation',
    descVi: 'Biểu diễn trực quan dòng chảy, trạng thái kết cấu và vùng bức xạ ở mức giáo dục.',
  },
};

export const OPERATING_STATE_META: Record<
  ReactorOperatingState,
  { labelVi: string; termEn: string; glyph: string; colorClass: string; borderClass: string }
> = {
  NORMAL: {
    labelVi: 'BÌNH THƯỜNG',
    termEn: 'NORMAL',
    glyph: '●',
    colorClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/40 bg-emerald-500/10',
  },
  WARNING: {
    labelVi: 'CẢNH BÁO',
    termEn: 'WARNING',
    glyph: '▲',
    colorClass: 'text-amber-300',
    borderClass: 'border-amber-400/45 bg-amber-500/15',
  },
  PROTECTION: {
    labelVi: 'BẢO VỆ TỰ ĐỘNG',
    termEn: 'PROTECTION',
    glyph: '◆',
    colorClass: 'text-rose-300',
    borderClass: 'border-rose-400/50 bg-rose-500/15',
  },
  SHUTDOWN: {
    labelVi: 'DỪNG LÒ AN TOÀN',
    termEn: 'SHUTDOWN',
    glyph: '■',
    colorClass: 'text-cyan-300',
    borderClass: 'border-cyan-400/45 bg-cyan-500/15',
  },
  RECOVERY: {
    labelVi: 'PHỤC HỒI & ỔN ĐỊNH',
    termEn: 'RECOVERY',
    glyph: '✦',
    colorClass: 'text-teal-300',
    borderClass: 'border-teal-400/45 bg-teal-500/15',
  },
};

export const LAYER_LABELS: Record<LayerId, { vi: string; termEn: string }> = {
  building: { vi: 'Kết cấu nhà lò & Tuabin', termEn: 'Reactor Building' },
  containment: { vi: 'Vỏ ngăn chặn & Che chắn', termEn: 'Containment / Shielding' },
  core: { vi: 'Vùng hoạt & Bó nhiên liệu', termEn: 'Reactor Core & Fuel' },
  control_rods: { vi: 'Thanh điều khiển & Dừng lò', termEn: 'Control Rods & SCRAM' },
  cooling: { vi: 'Truyền nhiệt & Làm mát', termEn: 'Heat Transfer & Cooling' },
  radiation_safety: { vi: 'Vùng an toàn & Bức xạ khái niệm', termEn: 'Safety & Confinement Envelope' },
};

export const FISSION_VS_FUSION_PRIMER = {
  titleVi: 'Phân biệt Phân hạch hạt nhân (Fission) & Nhiệt hạch (Fusion)',
  fissionVi:
    'Phân hạch (Nuclear Fission): Hạt nhân nặng như U-235 hoặc Pu-239 hấp thụ neutron nhiệt rồi tách thành hai hạt nhân trung bình kèm năng lượng (~200 MeV/phân hạch) và 2–3 neutron mới duy trì phản ứng dây chuyền. Cả lò RBMK-1000 (Chernobyl) lẫn lò PWR hiện đại đều là lò phân hạch.',
  fusionVi:
    'Nhiệt hạch (Nuclear Fusion): Hai hạt nhân nhẹ (như Deuterium và Tritium) hợp nhất ở nhiệt độ cực cao (>10⁸ K trong plasma từ trường/laser) tạo thành Helium. Lò điện hạt nhân thương mại hiện nay hoạt động bằng phân hạch, không phải nhiệt hạch.',
  keyDifferences: [
    'Chất phản ứng: Phân hạch dùng hạt nhân nặng (U-235); Nhiệt hạch dùng đồng vị nhẹ (D, T).',
    'Điều khiển phản ứng dây chuyền: Phân hạch phụ thuộc cân bằng neutron tức thời/trễ và thanh hấp thụ Boron; Nhiệt hạch phụ thuộc giam giữ plasma.',
    'Nhiệt dư phân rã (Decay Heat): Vùng hoạt phân hạch vẫn sinh nhiệt phân rã sau khi dừng phản ứng dây chuyền, đòi hỏi hệ thống làm mát dài hạn.',
  ],
};

export const CHERNOBYL_COMPONENTS: ComponentSpec[] = [
  {
    id: 'rbmk_building',
    modelId: 'chernobyl',
    layer: 'building',
    nameVi: 'Gian lò & Nhà Tuabin Tổ máy số 4',
    termEn: 'Unit 4 Reactor Hall & Turbine Building',
    roleVi: 'Kết cấu công nghiệp thông thường bao quanh hố lò và buồng tách hơi, không phải vỏ ngăn chặn kín áp suất cao.',
    physicsNoteVi: 'Gian trung tâm (Central Hall) nằm ngay phía trên nắp chắn sinh học, dùng cầu trục để nạp/thay ống nhiên liệu khi lò đang chạy.',
    safetyNoteVi: 'Theo IAEA INSAG-7, việc thiếu vòm ngăn chặn toàn phần (Full Pressure Containment) khiến cấu trúc mái nhà lò không giữ được áp suất hơi lớn khi vỡ ống.',
    provenance: 'reference',
    cameraFocus: [0, 3.2, 0],
  },
  {
    id: 'rbmk_ubs',
    modelId: 'chernobyl',
    layer: 'containment',
    nameVi: 'Tấm chắn sinh học phía trên ("Elena")',
    termEn: 'Upper Biological Shield (UBS)',
    roleVi: 'Nắp thép–bê tông nặng bảo vệ bức xạ phía trên vùng hoạt và định vị ~1.661 ống áp lực thẳng đứng.',
    physicsNoteVi: 'Chứa các ống dẫn xuyên qua nắp để kết nối với đường ống hơi–nước phía trên.',
    safetyNoteVi: 'Khi áp suất hơi tăng vượt ngưỡng chịu đựng bên trong khoang lò, lực đẩy nâng lệch tấm chắn làm đứt đồng loạt các kênh công nghệ.',
    provenance: 'reference',
    cameraFocus: [0, 2.35, 0],
  },
  {
    id: 'rbmk_graphite',
    modelId: 'chernobyl',
    layer: 'core',
    nameVi: 'Khối điều chậm Graphit (Than chì)',
    termEn: 'Graphite Moderator Stack',
    roleVi: 'Khoảng 2.488 cột khối graphit làm chậm neutron nhanh xuống neutron nhiệt giúp duy trì phân hạch với urani làm giàu thấp.',
    physicsNoteVi: 'Vì graphit đảm nhiệm phần lớn việc làm chậm neutron còn nước chỉ đóng vai trò làm mát và hấp thụ nhẹ neutron, sự thiếu hụt nước làm giảm hấp thụ neutron.',
    safetyNoteVi: 'Cơ chế này góp phần tạo nên Hệ số rỗng dương (Positive Void Coefficient): lượng hơi nước tăng lên làm độ phản ứng (reactivity) tăng thêm.',
    provenance: 'reference',
    cameraFocus: [0, 0.95, 0],
  },
  {
    id: 'rbmk_channels',
    modelId: 'chernobyl',
    layer: 'core',
    nameVi: 'Các ống áp lực chứa nhiên liệu UO₂',
    termEn: 'Zircaloy Pressure Tubes & Fuel Channels',
    roleVi: 'Chứa các bó thanh nhiên liệu UO₂ và dẫn nước sôi làm mát tuần hoàn qua từng kênh độc lập.',
    physicsNoteVi: 'Nước sôi trực tiếp trong kênh (Boiling Light Water) tạo hỗn hợp nước–hơi đưa lên bình tách hơi.',
    safetyNoteVi: 'Không có bình áp lực thép dày đơn khối bao trọn vùng hoạt như lò PWR; mỗi kênh là một ống riêng biệt.',
    provenance: 'reference',
    cameraFocus: [0.35, 0.95, 0.25],
  },
  {
    id: 'rbmk_control_rods',
    modelId: 'chernobyl',
    layer: 'control_rods',
    nameVi: 'Thanh điều khiển Boron-Carbide có đầu Graphit',
    termEn: 'Control Rods with Graphite Displacers',
    roleVi: 'Điều chỉnh công suất bằng vật liệu hấp thụ neutron (B₄C), nối với đoạn đẩy bằng graphit ở phần dưới.',
    physicsNoteVi: 'Khi thanh rút hết lên cao, cột nước phía dưới vẫn hấp thụ một phần neutron; khi hạ xuống ban đầu, đoạn đầu graphit thế chỗ cột nước.',
    safetyNoteVi: 'IAEA INSAG-7 chỉ ra khiếm khuyết hình học này đã gây xung tăng độ phản ứng dương cục bộ ở đáy vùng hoạt khi nhấn dừng khẩn cấp AZ-5.',
    provenance: 'reference',
    cameraFocus: [-0.25, 1.85, 0],
  },
  {
    id: 'rbmk_steam_drums',
    modelId: 'chernobyl',
    layer: 'cooling',
    nameVi: 'Bình tách hơi & Bơm tuần hoàn chính',
    termEn: 'Steam Separator Drums & Main Coolant Pumps',
    roleVi: 'Tách hơi nước bão hòa đưa sang tuabin và tuần hoàn nước cấp trở lại đáy các kênh nhiên liệu.',
    physicsNoteVi: 'Chu trình một vòng (Direct Cycle): hơi từ vùng hoạt đi thẳng tới tuabin mà không qua bộ sinh hơi trung gian.',
    safetyNoteVi: 'Lưu lượng nước giảm khiến tỉ lệ hơi (void fraction) tăng nhanh trong vùng hoạt, khuếch đại bất ổn định công suất.',
    provenance: 'reference',
    cameraFocus: [2.8, 2.2, 0],
  },
  {
    id: 'rbmk_confinement',
    modelId: 'chernobyl',
    layer: 'radiation_safety',
    nameVi: 'Khoang giam giữ hạn chế & Công trình che chắn',
    termEn: 'Limited Local Confinement & Post-Accident Shelter Concept',
    roleVi: 'Minh họa vùng phát tán khái niệm khi mất tính toàn vẹn kết cấu và vai trò che chắn cô lập phóng xạ sau sự cố.',
    physicsNoteVi: 'Mất hàng rào vật lý đồng thời giải phóng nhiệt, sol khí phóng xạ và đòi hỏi biện pháp ứng phó khẩn cấp ngoài nhà máy (Tầng 5 DiD).',
    safetyNoteVi: 'Bài học cốt lõi dẫn đến việc bọc chắn Sarcophagus (1986) và Vòm cô lập An toàn Mới (NSC) để bảo vệ môi trường lâu dài.',
    provenance: 'illustrative',
    cameraFocus: [0, 3.6, 0],
  },
];

export const MODERN_COMPONENTS: ComponentSpec[] = [
  {
    id: 'pwr_containment',
    modelId: 'modern',
    layer: 'containment',
    nameVi: 'Vòm ngăn chặn Bê tông dự ứng lực',
    termEn: 'Prestressed Concrete Containment Dome & Steel Liner',
    roleVi: 'Hàng rào vật lý thứ tư (Tầng 4 Defence in Depth) chịu áp suất cao, cô lập hoàn toàn vùng hoạt và mạch sơ cấp khỏi môi trường.',
    physicsNoteVi: 'Lớp lót thép kín khí bên trong kết hợp thành bê tông dày giúp ngăn rò rỉ kể cả trong giả định sự cố cơ sở thiết kế.',
    safetyNoteVi: 'Phun dập áp suất và hệ thống tái tổ hợp hydro tự động giúp bảo toàn vòm ngăn chặn trong quá độ nhiệt.',
    provenance: 'reference',
    cameraFocus: [0, 2.8, 0],
  },
  {
    id: 'pwr_rpv',
    modelId: 'modern',
    layer: 'containment',
    nameVi: 'Bình áp lực Lò phản ứng (RPV)',
    termEn: 'Forged Steel Reactor Pressure Vessel',
    roleVi: 'Bình thép rèn nguyên khối dày chịu áp suất sơ cấp cao để giữ nước luôn ở trạng thái lỏng trong vùng hoạt.',
    physicsNoteVi: 'Giữ nước không sôi đại trà giúp ổn định mật độ chất làm chậm và hệ số rỗng âm.',
    safetyNoteVi: 'Không có đầu ống xuyên đáy dưới vùng hoạt; thiết kế bảo toàn mực nước làm mát trên đỉnh bó nhiên liệu.',
    provenance: 'reference',
    cameraFocus: [0, 1.15, 0],
  },
  {
    id: 'pwr_core',
    modelId: 'modern',
    layer: 'core',
    nameVi: 'Vùng hoạt PWR & Phản hồi âm tự ổn định',
    termEn: 'Pressurized Water Core (Negative Feedback)',
    roleVi: 'Chứa các bó thanh nhiên liệu UO₂ ngâm trong nước áp suất cao vừa làm mát vừa điều chậm neutron.',
    physicsNoteVi: 'Sở hữu hệ số nhiệt độ nhiên liệu (Doppler) âm và hệ số rỗng âm: nếu nhiệt độ hoặc lượng hơi tăng, khả năng điều chậm giảm và phản ứng tự suy giảm.',
    safetyNoteVi: 'Đặc tính vật lý nội tại thuộc Tầng 1 Phòng vệ theo chiều sâu (IAEA INSAG-10), triệt tiêu xu hướng tự khuếch đại công suất.',
    provenance: 'reference',
    cameraFocus: [0, 0.9, 0],
  },
  {
    id: 'pwr_control_rods',
    modelId: 'modern',
    layer: 'control_rods',
    nameVi: 'Cụm thanh điều khiển SCRAM thả trọng lực',
    termEn: 'Top-Mounted Gravity-Drop Control Rod Clusters',
    roleVi: 'Điều khiển công suất tinh chỉnh và ngắt phản ứng dây chuyền tức thời (Reactor Trip / SCRAM) trong vài giây.',
    physicsNoteVi: 'Được giữ bằng cuộn từ; khi mất điện hoặc nhận tín hiệu bảo vệ, trọng lực kéo thanh rơi thẳng từ trên xuống hoàn toàn, không dùng đầu đẩy graphit.',
    safetyNoteVi: 'Nguyên tắc an toàn bị động (Fail-safe): mọi lỗi nguồn đều đưa thanh về vị trí dập tắt phản ứng.',
    provenance: 'reference',
    cameraFocus: [0, 2.1, 0],
  },
  {
    id: 'pwr_primary_loop',
    modelId: 'modern',
    layer: 'cooling',
    nameVi: 'Mạch sơ cấp kín, Bộ điều áp & Bộ sinh hơi (SG)',
    termEn: 'Isolated Primary Loop, Pressurizer & Steam Generator',
    roleVi: 'Truyền nhiệt từ mạch nước sơ cấp kín (trong vòm ngăn chặn) sang mạch nước thứ cấp sạch thông qua ống trao đổi nhiệt chữ U.',
    physicsNoteVi: 'Hai mạch tách biệt vật lý: nước đi qua vùng hoạt không bao giờ đi ra tuabin bên ngoài vòm ngăn chặn.',
    safetyNoteVi: 'Tạo lớp cô lập phóng xạ kép giữa vùng hoạt và nhà máy tuabin.',
    provenance: 'reference',
    cameraFocus: [2.35, 1.55, 0],
  },
  {
    id: 'pwr_safety_systems',
    modelId: 'modern',
    layer: 'radiation_safety',
    nameVi: 'Hệ thống làm mát khẩn cấp (ECCS) & Thải nhiệt dư (RHR)',
    termEn: 'Emergency Core Cooling & Passive Residual Heat Removal',
    roleVi: 'Bơm bù nước khẩn cấp khi mất lưu lượng và tiếp tục giải nhiệt phân rã (Decay Heat) sau khi lò đã dừng.',
    physicsNoteVi: 'Sau SCRAM, công suất nhiệt phân rã giảm theo quy luật hàm mũ theo thời gian nhưng vẫn cần tuần hoàn nhiệt liên tục.',
    safetyNoteVi: 'Tích hợp các bình tích áp bị động (Accumulators) và bể nước trên cao hoạt động nhờ trọng lực/khí nén ngay cả khi mất điện lưới.',
    provenance: 'reference',
    cameraFocus: [-2.4, 1.3, 0.4],
  },
];

export const ALL_NUCLEAR_COMPONENTS: ComponentSpec[] = [
  ...CHERNOBYL_COMPONENTS,
  ...MODERN_COMPONENTS,
];

export const CHERNOBYL_SCENARIOS: ScenarioSpec[] = [
  {
    id: 'ch_design',
    modelId: 'chernobyl',
    code: 'CH-01',
    titleVi: 'Nghiên cứu thiết kế lò RBMK-1000',
    termEn: 'Historical Design Study',
    categoryVi: 'Kiến trúc & Vật lý lò',
    summaryVi:
      'Khảo sát cấu trúc 1.661 kênh áp lực trong khối điều chậm graphit, chu trình hơi trực tiếp và cơ chế hình thành hệ số rỗng dương (Positive Void Coefficient).',
    learningObjectiveVi:
      'Phân biệt vai trò tách rời giữa chất điều chậm (graphit) và chất làm mát (nước sôi), từ đó hiểu vì sao lượng hơi tăng lại làm tăng độ phản ứng.',
    durationSec: 40,
    initialParams: {
      coolingFlowNorm: 1.0,
      controlAbsorptionNorm: 0.48,
      heatRemovalNorm: 1.0,
      autoProtectionEnabled: false,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Cân bằng phân hạch ổn định',
        termEn: 'Steady Channel Boiling',
        descriptionVi: 'Graphit làm chậm neutron nhiệt; nước vừa thu nhiệt vừa hấp thụ một phần neutron.',
        stateHint: 'NORMAL',
      },
      {
        progress: 0.5,
        titleVi: 'Minh họa độ nhạy theo tỉ lệ hơi',
        termEn: 'Void Feedback Concept',
        descriptionVi: 'Khi tỉ lệ hơi trong kênh tăng nhẹ, lượng nước hấp thụ neutron giảm đi làm độ phản ứng dịch chuyển dương.',
        stateHint: 'NORMAL',
      },
      {
        progress: 1.0,
        titleVi: 'Tổng kết đặc điểm kết cấu 1986',
        termEn: 'Design Boundary Summary',
        descriptionVi: 'Thiếu vòm ngăn chặn áp suất cao toàn phần là điểm yếu kết cấu lớn so với tiêu chuẩn an toàn đa tầng.',
        stateHint: 'NORMAL',
      },
    ],
    iaeaLessonVi:
      'IAEA INSAG-7 nhấn mạnh đặc tính vật lý nội tại (phản hồi rỗng dương và không có vòm chứa kín toàn phần) là yếu tố nền tảng của thảm họa.',
  },
  {
    id: 'ch_human_org',
    modelId: 'chernobyl',
    code: 'CH-02',
    titleVi: 'Yếu tố tổ chức, quy trình & Văn hóa an toàn',
    termEn: 'Organizational & Human Factors',
    categoryVi: 'Quản trị & An toàn hệ thống',
    summaryVi:
      'Tái hiện mức khái niệm sự suy giảm văn hóa an toàn: thông tin khiếm khuyết thiết kế không được truyền đạt đầy đủ và các rào cản bảo vệ bị thu hẹp.',
    learningObjectiveVi:
      'Hiểu vì sao tai nạn lớn hiếm khi do một lỗi đơn lẻ mà bắt nguồn từ chuỗi khiếm khuyết thiết kế + tổ chức + biên an toàn.',
    durationSec: 45,
    initialParams: {
      coolingFlowNorm: 0.88,
      controlAbsorptionNorm: 0.32,
      heatRemovalNorm: 0.85,
      autoProtectionEnabled: false,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Giảm công suất kéo dài & tích tụ Xenon khái niệm',
        termEn: 'Low-Power Margin Erosion',
        descriptionVi: 'Vận hành kéo dài ngoài dải ổn định làm thu hẹp biên độ phản ứng an toàn và tăng độ nhạy nhiệt.',
        stateHint: 'WARNING',
      },
      {
        progress: 0.55,
        titleVi: 'Thiếu biên độ thanh hấp thụ dự phòng',
        termEn: 'Reduced Reactivity Margin',
        descriptionVi: 'Số lượng thanh hấp thụ sẵn sàng giảm xuống dưới ngưỡng khuyến nghị an toàn.',
        stateHint: 'WARNING',
      },
      {
        progress: 1.0,
        titleVi: 'Suy giảm đồng thời nhiều tầng phòng vệ',
        termEn: 'Multi-Layer Barrier Erosion',
        descriptionVi: 'Vùng hoạt rơi vào trạng thái dễ tổn thương trước bất kỳ nhiễu loạn lưu lượng hay dịch chuyển thanh nào.',
        stateHint: 'WARNING',
      },
    ],
    iaeaLessonVi:
      'Văn hóa an toàn (Safety Culture) yêu cầu mọi bất thường thiết kế phải minh bạch và mọi tín hiệu bảo vệ tự động không bao giờ được vô hiệu hóa.',
  },
  {
    id: 'ch_instability',
    modelId: 'chernobyl',
    code: 'CH-03',
    titleVi: 'Mất điều kiện vận hành an toàn (Phản hồi dương)',
    termEn: 'Loss of Safe Operating Conditions',
    categoryVi: 'Phản hồi rỗng & Bất ổn định',
    summaryVi:
      'Quan sát mô hình khái niệm cho thấy khi lưu lượng làm mát giảm ở vùng có hệ số rỗng dương, hơi nước tăng nhanh kéo theo xung công suất nhiệt.',
    learningObjectiveVi:
      'Nhận diện vòng lặp phản hồi dương giữa sinh hơi và độ phản ứng (không trình bày tham số vận hành thực tế).',
    durationSec: 45,
    initialParams: {
      coolingFlowNorm: 0.72,
      controlAbsorptionNorm: 0.25,
      heatRemovalNorm: 0.75,
      autoProtectionEnabled: false,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Giảm lưu lượng làm mát khái niệm',
        termEn: 'Coolant Margin Drop',
        descriptionVi: 'Nước trong kênh tiếp cận điểm sôi đại trà tại phần đáy vùng hoạt.',
        stateHint: 'WARNING',
      },
      {
        progress: 0.45,
        titleVi: 'Vòng lặp phản hồi rỗng dương tăng tốc',
        termEn: 'Positive Void Escalation',
        descriptionVi: 'Tỉ lệ hơi tăng -> neutron ít bị nước hấp thụ hơn -> công suất nhiệt tăng -> sinh hơi nhiều hơn.',
        stateHint: 'PROTECTION',
      },
      {
        progress: 1.0,
        titleVi: 'Hiệu ứng hình học đầu thanh (Khái niệm)',
        termEn: 'Localized Reactivity Excursion',
        descriptionVi: 'Tác động tức thời ở đáy vùng hoạt trước khi vật liệu hấp thụ kịp dập tắt phản ứng.',
        stateHint: 'PROTECTION',
      },
    ],
    iaeaLessonVi:
      'Các lò hiện đại thiết kế hệ số rỗng và hệ số nhiệt độ âm để vòng phản hồi tự nhiên luôn tự dập tắt nhiễu loạn.',
  },
  {
    id: 'ch_progression',
    modelId: 'chernobyl',
    code: 'CH-04',
    titleVi: 'Diễn biến sự cố, Hậu quả kết cấu & Bài học IAEA',
    termEn: 'Conceptual Accident Progression & Safety Lessons',
    categoryVi: 'Tái hiện lịch sử & Khắc phục',
    summaryVi:
      'Theo dõi chuỗi biến cố tổng quát từ xung nhiệt -> quá áp hơi -> hư hỏng tấm chắn sinh học phía trên -> lộ vùng hoạt và phương pháp che chắn hậu sự cố.',
    learningObjectiveVi:
      'Kết nối nguyên nhân vật lý, hư hỏng kết cấu 3D, sự cần thiết của Tầng 5 DiD và các cải tiến an toàn hạt nhân toàn cầu.',
    durationSec: 50,
    initialParams: {
      coolingFlowNorm: 0.65,
      controlAbsorptionNorm: 0.22,
      heatRemovalNorm: 0.6,
      autoProtectionEnabled: false,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Mất ổn định nhiệt – thủy lực',
        termEn: 'Thermal-Hydraulic Instability',
        descriptionVi: 'Công suất nhiệt chuẩn hóa và áp suất hơi tăng vọt vượt xa giới hạn thiết kế.',
        stateHint: 'WARNING',
      },
      {
        progress: 0.35,
        titleVi: 'Phá hủy cơ học do áp suất hơi (Không phải nổ bom hạt nhân)',
        termEn: 'Steam Pressure Disruption',
        descriptionVi: 'Xung áp suất hơi cực đại nâng bật tấm chắn sinh học phía trên (UBS) và làm vỡ kết cấu mái gian lò.',
        stateHint: 'PROTECTION',
      },
      {
        progress: 0.72,
        titleVi: 'Mất hàng rào giam giữ & Cháy graphit',
        termEn: 'Loss of Confinement & Thermal Release',
        descriptionVi: 'Không có vòm chứa kín, sol khí phóng xạ thoát ra ngoài đòi hỏi sơ tán và khoanh vùng khẩn cấp.',
        stateHint: 'PROTECTION',
      },
      {
        progress: 1.0,
        titleVi: 'Cô lập hậu sự cố & Cải cách an toàn',
        termEn: 'Shelter Containment & Global Reforms',
        descriptionVi: 'Thiết lập công trình che chắn, nâng cấp thanh điều khiển RBMK và chuẩn hóa khung IAEA INSAG-10.',
        stateHint: 'RECOVERY',
      },
    ],
    iaeaLessonVi:
      'Chernobyl 1986 thúc đẩy sự ra đời của Công ước An toàn Hạt nhân (1994) và tiêu chuẩn Phòng vệ theo chiều sâu 5 tầng của IAEA.',
  },
];

export const MODERN_SCENARIOS: ScenarioSpec[] = [
  {
    id: 'mod_normal',
    modelId: 'modern',
    code: 'MS-01',
    titleVi: 'Vận hành bình thường & Tách biệt hai vòng tuần hoàn',
    termEn: 'Normal Steady-State Operation',
    categoryVi: 'Tầng 1 Phòng vệ (Prevention)',
    summaryVi:
      'Quan sát lò PWR ở trạng thái cân bằng: nước sơ cấp áp suất cao không sôi, truyền nhiệt kín qua bộ sinh hơi sang tuabin thứ cấp.',
    learningObjectiveVi:
      'Nắm vững cơ chế phản hồi nhiệt âm (Negative Feedback) giữ công suất ổn định tự nhiên.',
    durationSec: 36,
    initialParams: {
      coolingFlowNorm: 1.0,
      controlAbsorptionNorm: 0.45,
      heatRemovalNorm: 1.0,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Cân bằng nhiệt sơ cấp – thứ cấp',
        termEn: 'Primary-Secondary Thermal Balance',
        descriptionVi: 'Công suất sinh nhiệt khớp 100% với công suất giải nhiệt tại bộ sinh hơi.',
        stateHint: 'NORMAL',
      },
      {
        progress: 1.0,
        titleVi: 'Biên an toàn dự phòng dồi dào',
        termEn: 'Full Defence in Depth Nominal',
        descriptionVi: 'Tất cả 5 tầng phòng vệ đang ở trạng thái sẵn sàng và giám sát liên tục.',
        stateHint: 'NORMAL',
      },
    ],
    iaeaLessonVi:
      'Tầng 1 (Ngăn ngừa) đảm bảo thiết kế bảo thủ, vật liệu chất lượng cao và phản hồi vật lý âm tự ổn định.',
  },
  {
    id: 'mod_abnormal',
    modelId: 'modern',
    code: 'MS-02',
    titleVi: 'Nhận diện bất thường làm mát (Tầng 2 DiD)',
    termEn: 'Abnormal-Condition Recognition',
    categoryVi: 'Tầng 2 Kiểm soát quá độ',
    summaryVi:
      'Mô phỏng suy giảm vừa phải lưu lượng làm mát; hệ thống giám sát phát hiện trôi nhiệt, kích hoạt cảnh báo WARNING và điều chỉnh thanh kiểm soát.',
    learningObjectiveVi:
      'Thấy rõ cách Tầng 2 phát hiện sớm sai lệch trước khi quá độ trở thành sự cố thiết kế.',
    durationSec: 40,
    initialParams: {
      coolingFlowNorm: 0.78,
      controlAbsorptionNorm: 0.5,
      heatRemovalNorm: 0.9,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Lưu lượng sơ cấp bắt đầu giảm nhẹ',
        termEn: 'Flow Perturbation Onset',
        descriptionVi: 'Cảm biến lưu lượng và nhiệt độ vùng hoạt ghi nhận xu hướng trôi khỏi điểm định mức.',
        stateHint: 'NORMAL',
      },
      {
        progress: 0.45,
        titleVi: 'Kích hoạt cảnh báo WARNING & chèn thanh điều khiển',
        termEn: 'Warning & Automatic Control Insertion',
        descriptionVi: 'Hệ điều khiển tự động tăng mức hấp thụ neutron để hạ công suất nhiệt phù hợp với lưu lượng làm mát mới.',
        stateHint: 'WARNING',
      },
      {
        progress: 1.0,
        titleVi: 'Tránh leo thang thành sự cố',
        termEn: 'Transient Stabilized at Lower Margin',
        descriptionVi: 'Biên độ nhiệt ổn định trở lại mà chưa cần kích hoạt dừng lò khẩn cấp.',
        stateHint: 'NORMAL',
      },
    ],
    iaeaLessonVi:
      'IAEA INSAG-10 Tầng 2 tập trung phát hiện sớm bất thường và tự động giới hạn công suất trong ngưỡng an toàn.',
  },
  {
    id: 'mod_protection',
    modelId: 'modern',
    code: 'MS-03',
    titleVi: 'Đáp ứng bảo vệ tự động (SCRAM & ECCS)',
    termEn: 'Automatic Protection Response',
    categoryVi: 'Tầng 3 Tính năng an toàn kỹ thuật',
    summaryVi:
      'Khi nhiễu loạn mất giải nhiệt vượt ngưỡng bảo vệ, hệ thống bảo vệ độc lập tự động ngắt phản ứng dây chuyền (SCRAM) và kích hoạt làm mát khẩn cấp.',
    learningObjectiveVi:
      'Quan sát cơ chế an toàn bị động (thanh điều khiển rơi trọng lực) và cô lập vòm ngăn chặn.',
    durationSec: 44,
    initialParams: {
      coolingFlowNorm: 0.55,
      controlAbsorptionNorm: 0.45,
      heatRemovalNorm: 0.55,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Suy giảm giải nhiệt nghiêm trọng',
        termEn: 'Severe Heat Removal Perturbation',
        descriptionVi: 'Áp suất và nhiệt độ chuẩn hóa tăng hướng về ngưỡng giới hạn an toàn.',
        stateHint: 'WARNING',
      },
      {
        progress: 0.35,
        titleVi: 'Kích hoạt bảo vệ tự động Reactor Trip (SCRAM)',
        termEn: 'Automatic SCRAM & ECCS Trigger',
        descriptionVi: 'Toàn bộ cụm thanh hấp thụ rơi xuống hoàn toàn bằng trọng lực; bơm làm mát khẩn cấp (ECCS) cấp nước bù vào RPV.',
        stateHint: 'PROTECTION',
      },
      {
        progress: 0.78,
        titleVi: 'Chuyển sang trạng thái dừng lò an toàn',
        termEn: 'Subcritical Safe Shutdown',
        descriptionVi: 'Phản ứng dây chuyền phân hạch dừng hẳn; chỉ còn nhiệt phân rã suy giảm dần.',
        stateHint: 'SHUTDOWN',
      },
      {
        progress: 1.0,
        titleVi: 'Giữ nguyên vẹn toàn bộ vòm ngăn chặn',
        termEn: 'Containment Integrity Preserved',
        descriptionVi: 'Các van cô lập vòm ngăn chặn đóng kín; áp suất trong vòm nằm xa dưới giới hạn thiết kế.',
        stateHint: 'SHUTDOWN',
      },
    ],
    iaeaLessonVi:
      'Tầng 3 (Công trình an toàn kỹ thuật) vận hành tự động, đa kênh dự phòng và không phụ thuộc thao tác người vận hành trong các giây đầu.',
  },
  {
    id: 'mod_shutdown',
    modelId: 'modern',
    code: 'MS-04',
    titleVi: 'Trạng thái dừng lò & Thải nhiệt dư phân rã',
    termEn: 'Shutdown & Residual Heat Removal',
    categoryVi: 'Làm mát hậu dừng lò',
    summaryVi:
      'Quan sát giai đoạn sau SCRAM: thanh điều khiển giữ lò dưới tới hạn sâu, hệ thống RHR/làm mát bị động liên tục tản nhiệt phân rã (Decay Heat).',
    learningObjectiveVi:
      'Hiểu vì sao dừng phản ứng dây chuyền vẫn chưa kết thúc nhu cầu làm mát mà phải duy trì chu trình RHR.',
    durationSec: 40,
    initialParams: {
      coolingFlowNorm: 0.9,
      controlAbsorptionNorm: 1.0,
      heatRemovalNorm: 1.15,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Trạng thái dưới tới hạn tức thời',
        termEn: 'Immediate Subcritical State',
        descriptionVi: 'Công suất phân hạch bằng 0; phần nhiệt còn lại (~6% giảm nhanh xuống <1%) đến từ sản phẩm phân rã.',
        stateHint: 'SHUTDOWN',
      },
      {
        progress: 0.6,
        titleVi: 'Vận hành hệ thống thải nhiệt dư (RHR)',
        termEn: 'Residual Heat Removal Loop Active',
        descriptionVi: 'Vòng trao đổi nhiệt hạ nhiệt độ và áp suất bình áp lực theo tốc độ kiểm soát.',
        stateHint: 'SHUTDOWN',
      },
      {
        progress: 1.0,
        titleVi: 'Đạt trạng thái dừng nguội an toàn',
        termEn: 'Cold Shutdown Margin Approached',
        descriptionVi: 'Nhiên liệu ngập hoàn toàn trong nước làm mát ổn định nhiệt.',
        stateHint: 'RECOVERY',
      },
    ],
    iaeaLessonVi:
      'Quản lý nhiệt phân rã tin cậy (cả chủ động và bị động theo trọng lực/đối lưu tự nhiên) là trọng tâm của thiết kế lò thế hệ mới.',
  },
  {
    id: 'mod_recovery',
    modelId: 'modern',
    code: 'MS-05',
    titleVi: 'Quan sát phục hồi & Quản lý tai nạn nặng (Tầng 4)',
    termEn: 'Recovery-State Observation',
    categoryVi: 'Tầng 4 Cô lập & Phục hồi',
    summaryVi:
      'Theo dõi quá trình giảm áp suất vòm ngăn chặn, ổn định hóa nhiệt độ vùng hoạt và kiểm soát nguyên vẹn các hàng rào cô lập cho tới trạng thái RECOVERY.',
    learningObjectiveVi:
      'Quan sát cách hệ thống phun dập áp suất và tuần hoàn kín đưa nhà máy từ cảnh báo về trạng thái ổn định dài hạn.',
    durationSec: 42,
    initialParams: {
      coolingFlowNorm: 0.95,
      controlAbsorptionNorm: 1.0,
      heatRemovalNorm: 1.25,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Kiểm soát áp suất vòm ngăn chặn',
        termEn: 'Containment Heat Sink Stabilization',
        descriptionVi: 'Phun làm mát khí quyển bên trong vòm chứa và tuần hoàn nhiệt ra bộ trao đổi nhiệt ngoài.',
        stateHint: 'SHUTDOWN',
      },
      {
        progress: 0.55,
        titleVi: 'Chuyển pha RECOVERY ổn định',
        termEn: 'Recovery Phase Established',
        descriptionVi: 'Áp suất sơ cấp và ứng suất vòm ngăn chặn giảm đều về vùng an toàn.',
        stateHint: 'RECOVERY',
      },
      {
        progress: 1.0,
        titleVi: 'Xác nhận toàn vẹn 4 hàng rào cô lập',
        termEn: 'Long-Term Safe Confinement',
        descriptionVi: 'Ma trận gốm nhiên liệu, vỏ thanh Zircaloy, bình RPV và vòm ngăn chặn đều nguyên vẹn.',
        stateHint: 'RECOVERY',
      },
    ],
    iaeaLessonVi:
      'IAEA INSAG-10 Tầng 4 nhấn mạnh bảo toàn vòm ngăn chặn (Containment Integrity) là ranh giới quyết định ngăn phát tán ra môi trường.',
  },
  {
    id: 'mod_did_audit',
    modelId: 'modern',
    code: 'MS-06',
    titleVi: 'Phân tích 5 tầng Phòng vệ theo chiều sâu (IAEA INSAG-10)',
    termEn: 'Defence-in-Depth Architecture Analysis',
    categoryVi: 'Kiểm định đa tầng độc lập',
    summaryVi:
      'Tổng hợp trực quan sự phối hợp giữa 5 tầng phòng vệ độc lập: từ ngăn ngừa hỏng hóc đến ứng phó khẩn cấp ngoài công trường.',
    learningObjectiveVi:
      'Đối chiếu trực tiếp sự khác biệt kiến trúc giữa mô hình RBMK-1986 và lò an toàn hiện đại theo chuẩn IAEA.',
    durationSec: 36,
    initialParams: {
      coolingFlowNorm: 0.85,
      controlAbsorptionNorm: 0.55,
      heatRemovalNorm: 0.95,
      autoProtectionEnabled: true,
    },
    keyStages: [
      {
        progress: 0.0,
        titleVi: 'Tầng 1 & Tầng 2: Thiết kế bảo thủ & Giám sát',
        termEn: 'Levels 1–2: Prevention & Control',
        descriptionVi: 'Phản hồi âm nội tại giữ quá độ trong tầm kiểm soát thông thường.',
        stateHint: 'NORMAL',
      },
      {
        progress: 0.45,
        titleVi: 'Tầng 3 & Tầng 4: An toàn kỹ thuật & Vòm ngăn chặn',
        termEn: 'Levels 3–4: Engineered Safety & Containment',
        descriptionVi: 'Hệ bảo vệ tự động độc lập ngăn vượt giới hạn, vòm bê tông lót thép chặn phát tán.',
        stateHint: 'PROTECTION',
      },
      {
        progress: 1.0,
        titleVi: 'Tầng 5: Sẵn sàng ứng phó khẩn cấp ngoài nhà máy',
        termEn: 'Level 5: Off-Site Emergency Preparedness',
        descriptionVi: 'Kế hoạch bảo vệ cộng đồng đóng vai trò lớp dự phòng cuối cùng dù các tầng trước đã cô lập thành công.',
        stateHint: 'RECOVERY',
      },
    ],
    iaeaLessonVi:
      'Nguyên tắc độc lập giữa các tầng trong IAEA INSAG-10 đảm bảo không một sự cố đơn lẻ nào có thể xuyên thủng đồng thời toàn bộ 5 hàng rào.',
  },
];

export const ALL_NUCLEAR_SCENARIOS: ScenarioSpec[] = [
  ...CHERNOBYL_SCENARIOS,
  ...MODERN_SCENARIOS,
];

export const IAEA_RESOURCE_CARDS = [
  {
    id: 'insag_7',
    code: 'IAEA INSAG-7 (1992)',
    titleVi: 'Báo cáo cập nhật nguyên nhân sự cố Chernobyl',
    summaryVi:
      'Đánh giá lại nguyên nhân thảm họa Chernobyl 1986, xác định khiếm khuyết thiết kế cốt lõi của lò RBMK-1000 (hệ số rỗng dương lớn và đầu graphit thanh điều khiển) cùng sự suy yếu văn hóa an toàn hệ thống.',
  },
  {
    id: 'insag_10',
    code: 'IAEA INSAG-10 (1996)',
    titleVi: 'Khung 5 tầng Phòng vệ theo chiều sâu (Defence in Depth)',
    summaryVi:
      'Chuẩn mực thiết kế an toàn hạt nhân hiện đại gồm 5 tầng độc lập kế tiếp nhau để bù đắp sai sót con người và hư hỏng thiết bị, bảo vệ vùng hoạt và cộng đồng.',
  },
  {
    id: 'sandbox_limits',
    code: 'Giới hạn Mô hình Giáo dục',
    titleVi: 'Mô phỏng Khái niệm Chuẩn hóa (Không phải Hệ điều khiển Thực)',
    summaryVi:
      'Mọi biến số (lưu lượng làm mát chuẩn hóa, chỉ số độ phản ứng, ứng suất kết cấu) là đại lượng giáo dục khái niệm. Phần mềm không mô phỏng thông số vận hành mật hay quy trình thao tác nhà máy thực tế.',
  },
];

export function getComponentsForModel(modelId: ReactorModelId): ComponentSpec[] {
  return modelId === 'chernobyl' ? CHERNOBYL_COMPONENTS : MODERN_COMPONENTS;
}

export function getScenariosForModel(modelId: ReactorModelId): ScenarioSpec[] {
  return modelId === 'chernobyl' ? CHERNOBYL_SCENARIOS : MODERN_SCENARIOS;
}
