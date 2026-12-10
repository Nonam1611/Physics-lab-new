import {
  U1_NUCLEAR_ACTIVITIES,
  computeNuclearActivityTelemetry,
} from './nuclearCatalog';
import type {
  CellularActivityDefinition,
  CellularActivityId,
  CellularActivityParams,
  NuclearActivityKind,
} from './types';

const SGK_BIO10_VI =
  'SGK Sinh học 10 – Kết nối tri thức với cuộc sống, Bài 8, 10, 11, 12, 13, 14 (Bào quan, Trao đổi chất qua màng, Chuyển hóa năng lượng & Truyền tin tế bào).';
const SGK_BIO10_EN =
  'Biology 10 (KNTT Curriculum), Lessons 8, 10–14 (Organelles, Membrane Transport, Respiration, Photosynthesis & Cell Signaling).';

export const DEFAULT_ACTIVITY_PARAMS: CellularActivityParams = {
  proteinPathway: 'secreted',
  lightIntensity: 78,
  co2Level: 70,
  oxygenAvailable: true,
  cellKind: 'animal',
  digestionMode: 'phagocytosis',
  transportMode: 'osmosis_tonicity',
  tonicity: 'hypotonic',
  motorDirection: 'kinesin_anterograde',
  signalPresent: true,
  signalingMode: 'receptor_cascade',
  npcDirection: 'import',
  ranGradientActive: true,
  cargoSizeKDa: 65,
  chromatinState: 'euchromatin',
  histoneAcetylated: true,
  histoneH1Bound: false,
  remodelingAction: 'none',
  replicationLesion: 'none',
  repairPathway: 'mmr',
  proofreadingEnabled: true,
  activePolymerase: 'pol2',
  includedOptionalExons: { exon2: true, exon3: true },
  rnaQcFaulty: false,
  cellCyclePhase: 's',
};

export const CELLULAR_ACTIVITY_CATALOG: Record<
  CellularActivityId,
  CellularActivityDefinition
> = {
  // =========================================================================
  // WAVE 1 MODULE 1: GENE EXPRESSION & PROTEIN TRAFFICKING
  // =========================================================================
  gene_expression: {
    processId: 'gene_expression',
    implementedInWave: 1,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '1. Biểu hiện Gene & Vận chuyển Protein (Nhân → Ribosome → ER → Golgi)',
    titleEn: '1. Gene Expression & Protein Trafficking (Nucleus → ER → Golgi)',
    subtitleVi:
      'Phân tách không gian giữa phiên mã trong nhân và dịch mã ngoài tế bào chất; phân nhánh 3 tuyến protein (Bào tương / Xuất bào / Màng).',
    subtitleEn:
      'Compartmentalized eukaryotic transcription inside the nucleus, NPC mRNA export, and branched cytosolic vs. secretory/membrane translation.',
    initialStateVi: 'Gene trong chất nhiễm sắc giãn xoắn (euchromatin) sẵn sàng cho RNA polymerase II bám vào promoter.',
    initialStateEn: 'Target nuclear gene located in transcriptionally active euchromatin bound by RNA Polymerase II.',
    components: [
      'nucleus',
      'nuc_chromatin',
      'nuc_pores',
      'ribosomes',
      'rough_er',
      'golgi',
      'golgi_transport_vesicles',
      'golgi_secretory_vesicles',
      'plasma_membrane',
    ],
    stages: [
      {
        id: 'ge_transcription',
        order: 1,
        startProgress: 0,
        endProgress: 0.25,
        compartmentVi: 'Trong nhân tế bào (Dịch nhân & Chất nhiễm sắc)',
        compartmentEn: 'Nucleus (Chromatin & Nucleoplasm)',
        titleVi: 'Giai đoạn 1: Phiên mã & Chế biến tiền-mRNA',
        titleEn: 'Stage 1: Transcription & Pre-mRNA Processing',
        descriptionVi:
          'RNA polymerase II tổng hợp tiền-mRNA từ DNA mạch khuôn; gắn mũ 5’-cap, đuôi poly-A và cắt intron/nối exon ngay trong nhân trước khi xuất khẩu.',
        descriptionEn:
          'RNA Pol II transcribes pre-mRNA from linear nuclear DNA; 5’-capping, intron splicing, and poly-A tailing complete inside the nucleus.',
        activeStructureIds: ['nucleus', 'nuc_chromatin', 'nuc_nucleoplasm'],
      },
      {
        id: 'ge_npc_export',
        order: 2,
        startProgress: 0.25,
        endProgress: 0.44,
        compartmentVi: 'Lỗ màng nhân (Nuclear Pore Complex)',
        compartmentEn: 'Nuclear Envelope & Nuclear Pores',
        titleVi: 'Giai đoạn 2: Xuất khẩu mRNA trưởng thành qua lỗ màng nhân',
        titleEn: 'Stage 2: Mature mRNA Export via Nuclear Pores',
        descriptionVi:
          'mRNA trưởng thành được phức hệ exportin đưa qua lỗ màng nhân (~40 nm) ra tế bào chất. Không giống vi khuẩn, nhân thực không dịch mã đồng thời khi đang phiên mã.',
        descriptionEn:
          'Mature mRNA traverses the octagonal nuclear pore complexes into the cytosol—strictly separating transcription from cytoplasmic translation.',
        activeStructureIds: ['nuc_pores', 'nuc_envelope', 'ribosomes'],
      },
      {
        id: 'ge_translation',
        order: 3,
        startProgress: 0.44,
        endProgress: 0.68,
        compartmentVi: 'Ribosome 80S tự do hoặc bám trên Lưới nội chất hạt (RER)',
        compartmentEn: 'Free Cytosolic 80S Ribosomes or Rough ER Cisternae',
        titleVi: 'Giai đoạn 3: Dịch mã & Định tuyến chuỗi polypeptide',
        titleEn: 'Stage 3: Translation & Signal-Peptide Routing',
        descriptionVi:
          'Nếu protein hoạt động trong bào tương → ribosome tự do dịch mã xong giải phóng ngay. Nếu là protein tiết hoặc protein màng → chuỗi tín hiệu kéo ribosome 80S bám vào màng RER.',
        descriptionEn:
          'Cytosolic proteins finish on free 80S ribosomes; secreted or membrane proteins dock onto Rough ER translocons for co-translational insertion and folding.',
        activeStructureIds: ['ribosomes', 'rough_er', 'rer_ribosomes', 'rer_lumen'],
      },
      {
        id: 'ge_golgi_delivery',
        order: 4,
        startProgress: 0.68,
        endProgress: 1.0,
        compartmentVi: 'Túi vận chuyển → Bộ máy Golgi → Màng sinh chất',
        compartmentEn: 'COPII Vesicles → Golgi Stacks → Plasma Membrane',
        titleVi: 'Giai đoạn 4: Hoàn thiện ở Golgi & Xuất bào / Gắn màng',
        titleEn: 'Stage 4: Golgi Glycosylation & Final Delivery',
        descriptionVi:
          'Túi vận chuyển nảy chồi từ RER nhập vào mặt Cis Golgi, biến đổi đường ở túi giữa/Trans, rồi đóng gói túi tiết hòa màng xuất bào (hoặc cài protein xuyên màng vào lớp kép lipid).',
        descriptionEn:
          'Transport vesicles fuse with the cis-Golgi, mature across medial/trans cisternae, and bud as secretory or membrane-delivery vesicles to the plasma membrane.',
        activeStructureIds: ['golgi', 'golgi_cis', 'golgi_trans', 'golgi_secretory_vesicles', 'plasma_membrane'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'ge_transcription',
        toStageId: 'ge_npc_export',
        conditionVi: 'Hoàn tất gắn mũ 5’, cắt intron, gắn đuôi poly-A',
        conditionEn: 'Pre-mRNA capping, splicing, and polyadenylation complete',
      },
      {
        fromStageId: 'ge_npc_export',
        toStageId: 'ge_translation',
        conditionVi: 'mRNA gắn tiểu đơn vị 40S & 60S tạo ribosome 80S hoạt động',
        conditionEn: '40S + 60S ribosomal assembly at 5’ AUG start codon',
      },
      {
        fromStageId: 'ge_translation',
        toStageId: 'ge_golgi_delivery',
        conditionVi: 'Đường dẫn = Xuất bào hoặc Protein màng (bỏ qua nếu Protein bào tương)',
        conditionEn: 'Pathway = Secreted or Membrane (bypassed for Cytosolic pathway)',
      },
    ],
    parameters: [
      {
        id: 'proteinPathway',
        labelVi: 'Tuyến đích của Protein (Pathway)',
        labelEn: 'Target Protein Destination',
        kind: 'select',
        options: [
          { value: 'secreted', labelVi: 'Protein tiết (RER → Golgi → Xuất bào)', labelEn: 'Secreted Protein (RER → Golgi → Exocytosis)' },
          { value: 'membrane', labelVi: 'Protein xuyên màng (RER → Golgi → Màng)', labelEn: 'Membrane Protein (RER → Golgi → Membrane)' },
          { value: 'cytosolic', labelVi: 'Protein bào tương (Ribosome tự do)', labelEn: 'Cytosolic Protein (Free 80S Ribosome)' },
        ],
        defaultValue: 'secreted',
      },
    ],
    outputsVi: 'Protein chức năng đúng cấu hình không gian tại bào tương, màng sinh chất hoặc dịch ngoại bào.',
    outputsEn: 'Properly folded functional proteins localized to cytosol, plasma membrane, or extracellular space.',
    biologicalConstraintsVi: [
      'Phiên mã ở tế bào nhân thực CHỈ xảy ra bên trong nhân; dịch mã CHỈ xảy ra ngoài nhân (tế bào chất / RER).',
      'Protein bào tương được dịch mã hoàn toàn trên ribosome tự do và KHÔNG đi qua lòng lưới nội chất hạt hay bộ máy Golgi.',
      'Protein tiết và protein màng bắt buộc đi theo trục liên thông RER → Túi vận chuyển → Golgi (Cis → Medial → Trans) → Màng sinh chất.',
    ],
    biologicalConstraintsEn: [
      'Transcription is strictly nuclear; translation occurs strictly outside the nucleus in cytosol or on RER.',
      'Cytosolic proteins stay on free 80S ribosomes and bypass the RER–Golgi endomembrane route.',
      'Secreted and integral membrane proteins follow the unidirectional RER → COPII vesicle → Golgi (Cis → Trans) → Plasma Membrane corridor.',
    ],
    validationRules: [
      'Compartmental separation: nuclear pre-mRNA never contacts cytoplasmic ribosomes before NPC export.',
      'Cytosolic pathway skips ER/Golgi transport vesicles; secreted/membrane pathways traverse RER and Golgi.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 1 MODULE 2: MITOCHONDRIAL CELLULAR RESPIRATION
  // =========================================================================
  mitochondrial_respiration: {
    processId: 'mitochondrial_respiration',
    implementedInWave: 1,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '2. Hô hấp tế bào & Tổng hợp ATP tại Ty thể',
    titleEn: '2. Cellular Respiration & Mitochondrial ATP Synthesis',
    subtitleVi:
      'Phân tách chính xác 3 phân vùng không gian: Đường phân ở Bào tương → Chu trình Krebs ở Chất nền ty thể → Chuỗi chuyền electron & ATP synthase trên Màng trong.',
    subtitleEn:
      'Strict spatial coupling from Cytosolic Glycolysis to Matrix Krebs Cycle and Inner-Membrane Cristae Oxidative Phosphorylation.',
    initialStateVi: '1 phân tử Glucose (C₆H₁₂O₆) trong tế bào chất; ty thể sẵn sàng nhận Pyruvate khi có O₂.',
    initialStateEn: '1 Glucose molecule in the cytosol; mitochondrion ready for pyruvate import under aerobic conditions.',
    components: [
      'mitochondrion',
      'mito_outer_membrane',
      'mito_intermembrane_space',
      'mito_inner_membrane',
      'mito_cristae',
      'mito_matrix',
      'mito_atp_synthase',
    ],
    stages: [
      {
        id: 'mr_glycolysis',
        order: 1,
        startProgress: 0,
        endProgress: 0.28,
        compartmentVi: 'Tế bào chất (Bào tương — NGOÀI ty thể)',
        compartmentEn: 'Cytosol (Strictly OUTSIDE Mitochondrion)',
        titleVi: 'Giai đoạn 1: Đường phân (Glycolysis)',
        titleEn: 'Stage 1: Cytosolic Glycolysis',
        descriptionVi:
          'Diễn ra hoàn toàn ở bào tương không cần O₂: phân giải 1 Glucose (6C) thành 2 Pyruvate (3C), thu ròng 2 ATP và 2 NADH.',
        descriptionEn:
          'Occurs strictly in the cytosol without O₂: cleaves 1 Glucose (6C) into 2 Pyruvate (3C), yielding 2 net ATP and 2 NADH.',
        activeStructureIds: ['mito_outer_membrane'],
      },
      {
        id: 'mr_krebs',
        order: 2,
        startProgress: 0.28,
        endProgress: 0.6,
        compartmentVi: 'Chất nền ty thể (Mitochondrial Matrix)',
        compartmentEn: 'Mitochondrial Matrix',
        titleVi: 'Giai đoạn 2: Oxy hóa Pyruvate & Chu trình Citric Acid (Krebs)',
        titleEn: 'Stage 2: Pyruvate Oxidation & Citric Acid Cycle',
        descriptionVi:
          'Khi có O₂, 2 Pyruvate đi qua màng vào chất nền ty thể chuyển thành 2 Acetyl-CoA rồi quay chu trình Krebs, giải phóng CO₂, tạo thêm 2 ATP, nhiều NADH và FADH₂.',
        descriptionEn:
          'In the presence of O₂, pyruvate enters the mitochondrial matrix, forms Acetyl-CoA, and drives the Krebs cycle—releasing CO₂ and loading NADH / FADH₂.',
        activeStructureIds: ['mito_matrix', 'mito_inner_membrane'],
      },
      {
        id: 'mr_etc_atp',
        order: 3,
        startProgress: 0.6,
        endProgress: 1.0,
        compartmentVi: 'Màng trong (Mào cristae) · Khoang gian màng · ATP Synthase',
        compartmentEn: 'Inner Membrane Cristae · Intermembrane Space · ATP Synthase',
        titleVi: 'Giai đoạn 3: Chuỗi chuyền electron & Hóa thẩm tổng hợp ATP',
        titleEn: 'Stage 3: Electron Transport Chain & Chemiosmotic ATP Synthase',
        descriptionVi:
          'NADH và FADH₂ nhường e⁻ cho chuỗi chuyền trên màng trong (O₂ là chất nhận e⁻ cuối cùng tạo H₂O). Bơm H⁺ vào khoang gian màng tạo gradient proton quay tua-bin ATP synthase tổng hợp phần lớn ATP (~26–28 ATP).',
        descriptionEn:
          'NADH/FADH₂ donate electrons across cristae complexes to terminal acceptor O₂ (forming H₂O), pumping H⁺ into the intermembrane space to spin F₀F₁-ATP synthase (~26–28 ATP).',
        activeStructureIds: [
          'mito_cristae',
          'mito_intermembrane_space',
          'mito_atp_synthase',
          'mito_inner_membrane',
        ],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'mr_glycolysis',
        toStageId: 'mr_krebs',
        conditionVi: 'Bắt buộc có O₂ để Pyruvate đi vào chất nền ty thể (nếu thiếu O₂ → lên men tại bào tương, chỉ thu 2 ATP)',
        conditionEn: 'O₂ required for aerobic pyruvate import into matrix (without O₂, arrests at 2 ATP glycolysis/fermentation)',
      },
      {
        fromStageId: 'mr_krebs',
        toStageId: 'mr_etc_atp',
        conditionVi: 'NADH & FADH₂ khuếch tán tới màng trong cristae nơi có O₂ làm chất nhận cuối',
        conditionEn: 'NADH & FADH₂ deliver high-energy electrons to cristae complexes with O₂ as terminal acceptor',
      },
    ],
    parameters: [
      {
        id: 'oxygenAvailable',
        labelVi: 'Nguồn cung cấp Oxy (O₂)',
        labelEn: 'Oxygen (O₂) Availability',
        kind: 'boolean',
        defaultValue: true,
      },
    ],
    outputsVi: 'Điều kiện hiếu khí: ~30–32 ATP + 6 CO₂ + 6 H₂O / 1 Glucose. Thiếu O₂: chỉ thu 2 ATP từ đường phân.',
    outputsEn: 'Aerobic: ~30–32 ATP + 6 CO₂ + 6 H₂O per glucose. Anaerobic: capped at 2 ATP from cytosolic glycolysis.',
    biologicalConstraintsVi: [
      'Đường phân luôn xảy ra ngoài ty thể (trong tế bào chất), KHÔNG xảy ra trong chất nền ty thể.',
      'Chu trình Krebs diễn ra trong chất nền ty thể; chuỗi chuyền electron & ATP synthase gắn trên màng trong (mào cristae).',
      'Khi tắt O₂ (kỵ khí), chuỗi chuyền electron ứ tắc → chu trình Krebs dừng theo → tổng sản lượng giảm mạnh về 2 ATP.',
      'Cả tế bào động vật VÀ tế bào thực vật đều có ty thể thực hiện hô hấp tế bào.',
    ],
    biologicalConstraintsEn: [
      'Glycolysis always occurs in the cytosol outside the mitochondrion.',
      'The Citric Acid Cycle occurs in the matrix; ETC complexes & ATP synthase reside on inner-membrane cristae.',
      'Without O₂, the ETC stalls, halting Krebs cycle flux and capping net ATP output at 2 ATP.',
      'Both animal and plant cells possess mitochondria and perform aerobic respiration.',
    ],
    validationRules: [
      'Spatial separation: cytosol vs matrix vs intermembrane space vs cristae.',
      'Removing O₂ immediately forces aerobic ETC rate to 0 and limits total ATP to 2.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 1 MODULE 3: PLANT CHLOROPLAST PHOTOSYNTHESIS
  // =========================================================================
  photosynthesis: {
    processId: 'photosynthesis',
    implementedInWave: 1,
    applicableCellKinds: ['plant'],
    titleVi: '3. Quang hợp ở Lục lạp & Liên kết Ty thể (Thực vật)',
    titleEn: '3. Chloroplast Photosynthesis & Mitochondrial Coupling (Plant)',
    subtitleVi:
      'Pha sáng tại màng Thylakoid (quang phân ly nước tạo O₂, ATP, NADPH) → Pha tối Chu trình Calvin tại Chất nền Stroma (cố định CO₂ tạo đường) → Cung cấp nhiên liệu cho Ty thể.',
    subtitleEn:
      'Light-dependent thylakoid photolysis (O₂ + ATP + NADPH) driving stromal Calvin cycle carbon fixation, feeding plant mitochondria.',
    initialStateVi: 'Lục lạp tế bào mô lá thực vật tiếp nhận photon ánh sáng, H₂O và CO₂.',
    initialStateEn: 'Leaf mesophyll chloroplast illuminated with photons, H₂O, and ambient CO₂.',
    components: [
      'chloroplast',
      'chloro_thylakoid',
      'chloro_granum',
      'chloro_chlorophyll',
      'chloro_stroma',
      'mitochondrion',
    ],
    stages: [
      {
        id: 'ph_light_reactions',
        order: 1,
        startProgress: 0,
        endProgress: 0.42,
        compartmentVi: 'Màng Thylakoid & Các chồng hạt Grana',
        compartmentEn: 'Thylakoid Membranes & Grana Stacks',
        titleVi: 'Giai đoạn 1: Pha sáng — Hấp thụ ánh sáng & Quang phân ly H₂O',
        titleEn: 'Stage 1: Light Reactions — Water Photolysis, O₂, ATP & NADPH',
        descriptionVi:
          'Hệ sắc tố diệp lục trên màng thylakoid hấp thụ ánh sáng, tách e⁻ từ H₂O giải phóng O₂ tự do, bơm H⁺ vào xoang thylakoid để tổng hợp ATP và khử NADP⁺ thành NADPH.',
        descriptionEn:
          'Chlorophyll photosystems on thylakoid membranes harvest light to split H₂O into O₂, pump H⁺ across thylakoids, and generate ATP + NADPH.',
        activeStructureIds: ['chloroplast', 'chloro_thylakoid', 'chloro_granum', 'chloro_chlorophyll'],
      },
      {
        id: 'ph_calvin_cycle',
        order: 2,
        startProgress: 0.42,
        endProgress: 0.78,
        compartmentVi: 'Chất nền Lục lạp (Chloroplast Stroma)',
        compartmentEn: 'Chloroplast Stroma',
        titleVi: 'Giai đoạn 2: Pha tối — Chu trình Calvin cố định CO₂',
        titleEn: 'Stage 2: Calvin Cycle — CO₂ Fixation into Carbohydrates',
        descriptionVi:
          'Sử dụng ATP và NADPH từ pha sáng để enzyme RuBisCO trong chất nền stroma cố định CO₂ thành đường triose phosphate (G3P) rồi tổng hợp Glucose / Tinh bột.',
        descriptionEn:
          'Consumes ATP and NADPH from thylakoids inside the stroma to fix CO₂ via RuBisCO into G3P sugars and sucrose/starch.',
        activeStructureIds: ['chloro_stroma', 'chloroplast'],
      },
      {
        id: 'ph_mito_coupling',
        order: 3,
        startProgress: 0.78,
        endProgress: 1.0,
        compartmentVi: 'Liên kết Lục lạp ↔ Tế bào chất ↔ Ty thể Thực vật',
        compartmentEn: 'Chloroplast → Cytosol → Plant Mitochondrion Coupling',
        titleVi: 'Giai đoạn 3: Xuất Glucose & O₂ nuôi Ty thể Hô hấp tạo ATP sống',
        titleEn: 'Stage 3: Sugar & O₂ Export Fueling Plant Mitochondrial Respiration',
        descriptionVi:
          'Đường tổng hợp tại lục lạp (cùng một phần O₂) được chuyển ra bào tương làm nguyên liệu đường phân và đi vào Ty thể thực vật để tạo ATP cho mọi hoạt động sống (kể cả ban đêm).',
        descriptionEn:
          'Photosynthetically fixed sugars and O₂ feed glycolysis and plant mitochondria to sustain ATP supply across the entire plant cell.',
        activeStructureIds: ['chloroplast', 'mitochondrion'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'ph_light_reactions',
        toStageId: 'ph_calvin_cycle',
        conditionVi: 'Cung cấp đủ ATP + NADPH từ pha sáng và có CO₂ đầu vào',
        conditionEn: 'Sufficient light-driven ATP + NADPH plus ambient CO₂ availability',
      },
      {
        fromStageId: 'ph_calvin_cycle',
        toStageId: 'ph_mito_coupling',
        conditionVi: 'Tạo sản phẩm G3P / Glucose xuất ra bào tương cung cấp cho ty thể',
        conditionEn: 'Exported triose phosphates converted to sucrose/glucose for cellular respiration',
      },
    ],
    parameters: [
      {
        id: 'lightIntensity',
        labelVi: 'Cường độ ánh sáng (%)',
        labelEn: 'Light Intensity (%)',
        kind: 'range',
        min: 0,
        max: 100,
        step: 2,
        unit: '%',
        defaultValue: 78,
      },
      {
        id: 'co2Level',
        labelVi: 'Nồng độ CO₂ đầu vào (%)',
        labelEn: 'CO₂ Concentration (%)',
        kind: 'range',
        min: 0,
        max: 100,
        step: 2,
        unit: '%',
        defaultValue: 70,
      },
    ],
    outputsVi: 'Giải phóng O₂ từ H₂O + Tổng hợp Glucose (C₆H₁₂O₆) cung cấp cho Ty thể thực vật.',
    outputsEn: 'O₂ evolved from water photolysis + Carbohydrates exported to power plant metabolism.',
    biologicalConstraintsVi: [
      'Mô hình quang hợp CHỈ áp dụng cho Tế bào thực vật chứa Lục lạp (ví dụ tế bào mô lá; tế bào rễ không có lục lạp).',
      'Khi Cường độ ánh sáng = 0%, pha sáng dừng → O₂ = 0 → thiếu ATP/NADPH làm Chu trình Calvin dừng theo.',
      'Pha sáng bắt buộc diễn ra trên màng Thylakoid; Chu trình Calvin cố định CO₂ diễn ra trong Chất nền Stroma.',
    ],
    biologicalConstraintsEn: [
      'Strictly restricted to chloroplast-bearing plant cells (e.g. leaf mesophyll; root parenchyma lacks chloroplasts).',
      'At 0% Light Intensity, photolysis halts (O₂ = 0), starving the Calvin cycle of ATP and NADPH.',
      'Light reactions occur strictly on thylakoid membranes; CO₂ fixation occurs strictly in the stroma.',
    ],
    validationRules: [
      'Animal cells cannot enter photosynthesis without biological disclaimer/plant-mode switch.',
      'Light=0 => O2 output = 0 and Calvin rate = 0; CO2=0 => O2 may transiently prime light pool while glucose fixation drops to 0.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 2 MODULE 4: INTRACELLULAR DIGESTION, AUTOPHAGY & PEROXISOME DETOX
  // =========================================================================
  intracellular_digestion: {
    processId: 'intracellular_digestion',
    implementedInWave: 2,
    applicableCellKinds: ['animal'],
    titleVi: '4. Tiêu hóa nội bào, Tự thực bào & Giải độc (Lysosome · Peroxisome)',
    titleEn: '4. Intracellular Digestion, Autophagy & Detox (Lysosome · Peroxisome)',
    subtitleVi:
      'Lysosome hòa màng tiêu hóa đại phân tử (thực bào), tái chế ty thể già (tự thực bào) ở pH axit ~4.8; Peroxisome phân giải H₂O₂ độc hại bằng catalase.',
    subtitleEn:
      'Acid-hydrolase fusion during phagocytosis and mitochondrial autophagy (~pH 4.8), paired with peroxisomal H₂O₂ catalase detoxification.',
    initialStateVi: 'Túi thực bào / bào quan hư tổn sẵn sàng hòa màng với Lysosome sơ cấp mang enzyme thủy phân.',
    initialStateEn: 'Phagosome or damaged mitochondrion primed for fusion with hydrolytic primary lysosome.',
    components: [
      'lysosome',
      'lyso_membrane',
      'lyso_enzymes',
      'peroxisome',
      'perox_membrane',
      'perox_enzymes',
      'golgi',
      'plasma_membrane',
      'mitochondrion',
    ],
    stages: [
      {
        id: 'id_capture',
        order: 1,
        startProgress: 0,
        endProgress: 0.34,
        compartmentVi: 'Màng sinh chất / Bào tương (Hình thành túi mục tiêu)',
        compartmentEn: 'Plasma Membrane / Cytosol (Cargo Capture)',
        titleVi: 'Giai đoạn 1: Thực bào / Bao gói bào quan hỏng / Oxy hóa cơ chất',
        titleEn: 'Stage 1: Cargo Capture / Autophagosome / Substrate Oxidation',
        descriptionVi:
          'Trong thực bào, màng sinh chất lõm vào tạo túi thực bào; trong tự thực bào, màng bao kép ôm lấy ty thể già; tại peroxisome, enzyme oxy hóa tách H₂ tạo H₂O₂.',
        descriptionEn:
          'Plasma membrane engulfs food/pathogen into phagosome, double membrane wraps damaged mitochondrion, or peroxisomal oxidases produce H₂O₂.',
        activeStructureIds: ['plasma_membrane', 'mitochondrion', 'peroxisome'],
      },
      {
        id: 'id_fusion',
        order: 2,
        startProgress: 0.34,
        endProgress: 0.72,
        compartmentVi: 'Lòng Lysosome (pH ~4.8) hoặc Lõi Peroxisome',
        compartmentEn: 'Acidic Lysosomal Lumen (pH ~4.8) or Peroxisome Core',
        titleVi: 'Giai đoạn 2: Hòa màng & Hoạt hóa enzyme thủy phân / Catalase',
        titleEn: 'Stage 2: Membrane Fusion & Acid Hydrolase / Catalase Action',
        descriptionVi:
          'Lysosome mang bơm H⁺-ATPase duy trì pH axit ~4.8 hòa với túi đích, enzyme thủy phân (protease, lipase, nuclease) cắt nhỏ cơ chất; ở peroxisome, catalase phân giải 2H₂O₂ → 2H₂O + O₂.',
        descriptionEn:
          'V-ATPase acidifies the fused phagolysosome/autolysosome to pH 4.8 activating acid hydrolases; in peroxisomes, catalase decomposes toxic H₂O₂ into H₂O + O₂.',
        activeStructureIds: ['lysosome', 'lyso_membrane', 'lyso_enzymes', 'perox_enzymes'],
      },
      {
        id: 'id_recycle',
        order: 3,
        startProgress: 0.72,
        endProgress: 1.0,
        compartmentVi: 'Màng Lysosome → Tế bào chất (Tái sử dụng đơn phân)',
        compartmentEn: 'Lysosomal Transporters → Cytosol (Monomer Recycling)',
        titleVi: 'Giai đoạn 3: Thu hồi acid amin, đường đơn & bảo vệ tế bào',
        titleEn: 'Stage 3: Monomer Export to Cytosol & Cellular Renewal',
        descriptionVi:
          'Các đơn phân (acid amin, monosaccharide, nucleotide) được vận chuyển qua màng lysosome ra bào tương làm nguyên liệu tổng hợp mới; màng bền vững bảo vệ tế bào không bị tự tiêu.',
        descriptionEn:
          'Hydrolyzed amino acids, sugars, and nucleotides exit via lysosomal transporters for biosynthetic reuse while glycosylated membrane proteins protect the cytosol.',
        activeStructureIds: ['lysosome', 'lyso_membrane', 'peroxisome'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'id_capture',
        toStageId: 'id_fusion',
        conditionVi: 'Túi thực bào / túi tự thực bào tiếp cận Lysosome có bơm H⁺ hoạt động',
        conditionEn: 'Vesicle tethers and fuses with acidified lysosome (pH ~4.8)',
      },
      {
        fromStageId: 'id_fusion',
        toStageId: 'id_recycle',
        conditionVi: 'Đại phân tử bị cắt thành đơn phân hòa tan hoặc H₂O₂ được khử độc hoàn toàn',
        conditionEn: 'Macromolecules cleaved into monomers or H₂O₂ fully detoxified',
      },
    ],
    parameters: [
      {
        id: 'digestionMode',
        labelVi: 'Cơ chế xử lý nội bào',
        labelEn: 'Digestion / Detox Mode',
        kind: 'select',
        options: [
          { value: 'phagocytosis', labelVi: 'Thực bào (Lysosome + Túi ngoại bào)', labelEn: 'Phagocytosis (Lysosome + Cargo)' },
          { value: 'autophagy', labelVi: 'Tự thực bào (Tái chế Ty thể già)', labelEn: 'Autophagy (Recycle Mitochondrion)' },
          { value: 'peroxisome_detox', labelVi: 'Giải độc Peroxisome (2H₂O₂ → 2H₂O + O₂)', labelEn: 'Peroxisome Catalase Detox' },
        ],
        defaultValue: 'phagocytosis',
      },
    ],
    outputsVi: 'Đơn phân tái sử dụng (acid amin, glucose, acid béo) hoặc nước + O₂ an toàn.',
    outputsEn: 'Recycled cytosolic building blocks (amino acids, monosaccharides) or harmless H₂O + O₂.',
    biologicalConstraintsVi: [
      'Enzyme lysosome chỉ hoạt động tối ưu ở pH axit (~4.5–5.0); nếu bị rò rỉ ra bào tương (pH ~7.2), hoạt tính giảm mạnh giúp bảo vệ tế bào.',
      'Tế bào thực vật không có lysosome động vật điển hình mà sử dụng Không bào trung tâm chứa enzyme thủy phân.',
      'Peroxisome tự nhân đôi bằng cách tách đôi và khử độc H₂O₂ ngay tại chỗ bằng enzyme catalase.',
    ],
    biologicalConstraintsEn: [
      'Lysosomal acid hydrolases require pH ~4.8 inside the lumen and remain largely inactive at neutral cytosolic pH ~7.2.',
      'Typical animal lysosomes are absent in plants, where the central vacuole serves analogous lytic roles.',
      'Peroxisomes couple H₂O₂-producing oxidations directly to catalase decomposition.',
    ],
    validationRules: [
      'Autophagy targets aged mitochondrion via lysosome; Peroxisome detox decomposes H2O2 without lysosome fusion.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 2 MODULE 5: MEMBRANE TRANSPORT & OSMOTIC TURGOR
  // =========================================================================
  membrane_transport: {
    processId: 'membrane_transport',
    implementedInWave: 2,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '5. Vận chuyển qua Màng sinh chất & Thẩm thấu (Động vs Thực vật)',
    titleEn: '5. Membrane Transport & Osmotic Tonicity (Animal vs Plant)',
    subtitleVi:
      'Phân biệt vận chuyển thụ động (không tốn ATP), vận chuyển chủ động ngược gradient (tốn ATP) và phản ứng thẩm thấu nhược/đẳng/ưu trương giữa Động vật & Thực vật.',
    subtitleEn:
      'Contrasts passive channel diffusion (0 ATP), active ATP-driven pumping against gradients, and hypotonic/hypertonic responses with vs. without a cell wall.',
    initialStateVi: 'Màng sinh chất khảm động với kênh protein (aquaporin/kênh ion) và bơm vận chuyển chủ động.',
    initialStateEn: 'Fluid-mosaic plasma membrane populated with selective channels and ATPase ion pumps.',
    components: ['plasma_membrane', 'pm_bilayer', 'pm_channels', 'cell_wall', 'central_vacuole'],
    stages: [
      {
        id: 'mt_gradient',
        order: 1,
        startProgress: 0,
        endProgress: 0.35,
        compartmentVi: 'Môi trường ngoại bào ↔ Lớp kép Phospholipid',
        compartmentEn: 'Extracellular Milieu ↔ Plasma Membrane Bilayer',
        titleVi: 'Giai đoạn 1: Thiết lập chênh lệch nồng độ & Thế thẩm thấu',
        titleEn: 'Stage 1: Concentration Gradient & Osmotic Potential Setup',
        descriptionVi:
          'Xác định chiều gradient nồng độ chất tan / nước giữa dịch ngoại bào và bào tương trước khi đi qua màng bán thấm.',
        descriptionEn:
          'Establishes solute concentration gradients and extracellular osmotic tonicity across the semipermeable lipid bilayer.',
        activeStructureIds: ['plasma_membrane', 'pm_bilayer'],
      },
      {
        id: 'mt_translocation',
        order: 2,
        startProgress: 0.35,
        endProgress: 0.72,
        compartmentVi: 'Kênh Protein xuyên màng / Aquaporin / Bơm ATPase',
        compartmentEn: 'Transmembrane Channels / Aquaporins / ATPase Pumps',
        titleVi: 'Giai đoạn 2: Khuếch tán qua kênh · Bơm tốn ATP · Dòng nước Aquaporin',
        titleEn: 'Stage 2: Channel Diffusion · ATP Pumping · Aquaporin Water Flux',
        descriptionVi:
          'Vận chuyển thụ động đưa chất xuôi gradient không tốn ATP; vận chuyển chủ động thủy phân ATP đẩy ion ngược dốc nồng độ; thẩm thấu đưa nước qua aquaporin.',
        descriptionEn:
          'Passive channels pass solutes down gradient (0 ATP); active pumps hydrolyze ATP to move ions uphill; water crosses via aquaporins.',
        activeStructureIds: ['pm_channels', 'plasma_membrane'],
      },
      {
        id: 'mt_cell_response',
        order: 3,
        startProgress: 0.72,
        endProgress: 1.0,
        compartmentVi: 'Toàn tế bào (Không bào & Thành Cellulose ở Thực vật vs Màng Động vật)',
        compartmentEn: 'Whole Cell Equilibrium (Vacuole & Cell Wall vs Animal Membrane)',
        titleVi: 'Giai đoạn 3: Trạng thái cân bằng — Trương nước / Co nguyên sinh / Vỡ bào',
        titleEn: 'Stage 3: Cellular State — Turgid / Plasmolysis / Crenation or Lysis',
        descriptionVi:
          'Ở môi trường nhược trương: tế bào động vật hút nước có thể vỡ, còn tế bào thực vật trương nước nhờ thành cellulose giữ khung. Ở ưu trương: thực vật co nguyên sinh, động vật teo bào.',
        descriptionEn:
          'In hypotonic media: animal cells swell and lyse, whereas plant cells become turgid against their cellulose wall. In hypertonic media: plant cells undergo plasmolysis.',
        activeStructureIds: ['plasma_membrane', 'cell_wall', 'central_vacuole'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'mt_gradient',
        toStageId: 'mt_translocation',
        conditionVi: 'Kênh mở xuôi chiều hoặc ATP gắn vào bơm vận chuyển chủ động',
        conditionEn: 'Channel gating opens down gradient or ATP binds active pump',
      },
      {
        fromStageId: 'mt_translocation',
        toStageId: 'mt_cell_response',
        conditionVi: 'Thay đổi thể tích nước / nồng độ ion làm biến đổi hình thái tế bào',
        conditionEn: 'Net water/solute flux shifts cell volume and turgor pressure',
      },
    ],
    parameters: [
      {
        id: 'transportMode',
        labelVi: 'Cơ chế vận chuyển',
        labelEn: 'Transport Mechanism',
        kind: 'select',
        options: [
          { value: 'osmosis_tonicity', labelVi: 'Thẩm thấu nước (Nhược/Đẳng/Ưu trương)', labelEn: 'Osmosis & Tonicity' },
          { value: 'passive_channel', labelVi: 'Thụ động qua kênh (0 ATP · Xuôi gradient)', labelEn: 'Passive Channel (0 ATP)' },
          { value: 'active_pump', labelVi: 'Chủ động bơm ion (Tiêu tốn ATP · Ngược chiều)', labelEn: 'Active ATP Pump (Uphill)' },
        ],
        defaultValue: 'osmosis_tonicity',
      },
      {
        id: 'tonicity',
        labelVi: 'Môi trường dung dịch (Thẩm thấu)',
        labelEn: 'Extracellular Tonicity',
        kind: 'select',
        options: [
          { value: 'hypotonic', labelVi: 'Nhược trương (Nước đi vào)', labelEn: 'Hypotonic (Water Influx)' },
          { value: 'isotonic', labelVi: 'Đẳng trương (Cân bằng)', labelEn: 'Isotonic (Equilibrium)' },
          { value: 'hypertonic', labelVi: 'Ưu trương (Nước đi ra)', labelEn: 'Hypertonic (Water Efflux)' },
        ],
        defaultValue: 'hypotonic',
      },
    ],
    outputsVi: 'Duy trì chênh lệch ion (bơm chủ động) hoặc thay đổi sức trương/co nguyên sinh (thẩm thấu).',
    outputsEn: 'Maintained electrochemical gradients or osmotic turgor / plasmolysis equilibrium.',
    biologicalConstraintsVi: [
      'Vận chuyển thụ động luôn xuôi chiều gradient nồng độ và KHÔNG tiêu tốn ATP.',
      'Vận chuyển chủ động đi ngược chiều gradient nồng độ và BẮT BUỘC tiêu tốn ATP.',
      'Môi trường nhược trương làm tế bào động vật có nguy cơ vỡ (tan máu), nhưng tế bào thực vật chỉ trương nước cứng cáp nhờ thành cellulose và không bào trung tâm.',
    ],
    biologicalConstraintsEn: [
      'Passive transport always proceeds down electrochemical gradients with zero ATP expenditure.',
      'Active transport moves solutes against their concentration gradient and requires ATP hydrolysis.',
      'Hypotonic water influx risks lysing wall-less animal cells, while plant cells develop protective turgor pressure inside their cell wall.',
    ],
    validationRules: [
      'Active pump consumes ATP; passive channel uses 0 ATP; plant hypotonic yields Turgid while animal hypotonic warns of Lysis.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 2 MODULE 6: CYTOSKELETON VESICLE TRAFFICKING
  // =========================================================================
  cytoskeleton_transport: {
    processId: 'cytoskeleton_transport',
    implementedInWave: 2,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '6. Vận chuyển Nội bào theo Khung xương tế bào (Kinesin · Dynein · Actin)',
    titleEn: '6. Cytoskeletal Vesicle Trafficking (Microtubules & Actin Motors)',
    subtitleVi:
      'Protein động cơ Kinesin (chiều +, hướng ra màng) và Dynein (chiều −, hướng về nhân) "bước đi" tiêu tốn ATP dọc đường ray vi ống; Myosin trượt trên vi sợi actin.',
    subtitleEn:
      'ATP-driven Kinesin (anterograde to + end) and Dynein (retrograde to − end) stepping along polarized microtubules, plus actin–myosin cytoplasmic streaming.',
    initialStateVi: 'Đường ray vi ống phân cực từ đầu âm (−) gần nhân/MTOC ra đầu dương (+) ngoại vi màng sinh chất.',
    initialStateEn: 'Polarized microtubule tracks oriented from perinuclear minus (−) end toward peripheral plus (+) end.',
    components: [
      'cytoskeleton',
      'cyto_microtubules',
      'cyto_microfilaments',
      'centrosome',
      'golgi',
      'golgi_secretory_vesicles',
      'plasma_membrane',
    ],
    stages: [
      {
        id: 'ct_loading',
        order: 1,
        startProgress: 0,
        endProgress: 0.3,
        compartmentVi: 'Vùng xuất phát (Golgi / MTOC hoặc Vỏ tế bào)',
        compartmentEn: 'Origin Hub (Golgi / MTOC or Cell Cortex)',
        titleVi: 'Giai đoạn 1: Gắn túi màng vào Protein động cơ & Đường ray phân cực',
        titleEn: 'Stage 1: Motor Protein Recruitment & Track Docking',
        descriptionVi:
          'Túi vận chuyển gắn phức hệ adapter vào protein động cơ hai đầu (Kinesin, Dynein hoặc Myosin) và neo lên vi ống / vi sợi actin.',
        descriptionEn:
          'Cargo vesicles bind adaptor proteins linking to dimeric Kinesin, Dynein, or Myosin motors docked onto polarized filaments.',
        activeStructureIds: ['cytoskeleton', 'cyto_microtubules', 'golgi'],
      },
      {
        id: 'ct_stepping',
        order: 2,
        startProgress: 0.3,
        endProgress: 0.78,
        compartmentVi: 'Dọc sợi Vi ống (25 nm) hoặc Vi sợi Actin (7 nm)',
        compartmentEn: 'Along Polarized Microtubule (25 nm) or Actin (7 nm) Tracks',
        titleVi: 'Giai đoạn 2: Thủy phân ATP & Vận chuyển có hướng',
        titleEn: 'Stage 2: ATP-Powered Directed Processive Stepping',
        descriptionVi:
          'Mỗi bước đi tiêu tốn 1 ATP: Kinesin bước về đầu (+) ra ngoại vi; Dynein kéo túi về đầu (−) gần nhân; Myosin kéo bào quan dọc vi sợi actin (dòng tế bào chất).',
        descriptionEn:
          'Each catalytic ATP cycle drives alternating head steps: Kinesin toward + cortex, Dynein toward − nucleus, or Myosin along cortical actin.',
        activeStructureIds: ['cyto_microtubules', 'cyto_microfilaments', 'cytoskeleton'],
      },
      {
        id: 'ct_unloading',
        order: 3,
        startProgress: 0.78,
        endProgress: 1.0,
        compartmentVi: 'Màng sinh chất hoặc Vùng quanh nhân',
        compartmentEn: 'Target Destination (Plasma Membrane or Perinuclear Zone)',
        titleVi: 'Giai đoạn 3: Thả hàng chính xác & Định vị bào quan',
        titleEn: 'Stage 3: Cargo Delivery & Organelle Positioning',
        descriptionVi:
          'Túi tiết đến đúng đích màng sinh chất (hoặc túi nhập bào về tới lysosome/Golgi gần nhân), đảm bảo phân phối bào quan không bị hỗn loạn.',
        descriptionEn:
          'Vesicles tether and fuse at target membranes while chloroplasts, mitochondria, and Golgi stacks maintain functional spatial organization.',
        activeStructureIds: ['plasma_membrane', 'golgi', 'centrosome'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'ct_loading',
        toStageId: 'ct_stepping',
        conditionVi: 'Đầu motor gắn ATP và bám đúng cực tính (− / +) của đường ray',
        conditionEn: 'Motor heads bind ATP and engage polarized filament lattice',
      },
      {
        fromStageId: 'ct_stepping',
        toStageId: 'ct_unloading',
        conditionVi: 'Túi đến cuối hành trình gặp protein neo đích (SNARE / tethering)',
        conditionEn: 'Vesicle reaches destination cortex or perinuclear MTOC',
      },
    ],
    parameters: [
      {
        id: 'motorDirection',
        labelVi: 'Động cơ & Hướng đường ray',
        labelEn: 'Motor Protein & Track Polarity',
        kind: 'select',
        options: [
          { value: 'kinesin_anterograde', labelVi: 'Kinesin (Vi ống · Đầu − → + ra màng)', labelEn: 'Kinesin (Microtubule − → + Outward)' },
          { value: 'dynein_retrograde', labelVi: 'Dynein (Vi ống · Đầu + → − về nhân)', labelEn: 'Dynein (Microtubule + → − Inward)' },
          { value: 'actin_myosin', labelVi: 'Myosin trên Vi sợi Actin (Vỏ bào tương)', labelEn: 'Actin–Myosin (Cortical Streaming)' },
        ],
        defaultValue: 'kinesin_anterograde',
      },
    ],
    outputsVi: 'Vận chuyển đúng đích với tốc độ 0.5–5 µm/s, tiêu tốn 1 ATP mỗi bước 8 nm.',
    outputsEn: 'Directed cargo transport at ~0.5–5 µm/s fueled by 1 ATP per 8 nm step.',
    biologicalConstraintsVi: [
      'Kinesin luôn vận chuyển hướng ra đầu (+) ở ngoại vi; Dynein luôn vận chuyển ngược vào đầu (−) gần nhân.',
      'Tế bào động vật tổ chức đầu (−) vi ống từ Trung thể (Centrosome); tế bào thực vật tổ chức vi ống từ bề mặt nhân & vỏ bào tương (không cần trung thể).',
    ],
    biologicalConstraintsEn: [
      'Kinesin walks strictly toward microtubule (+) ends; Dynein walks strictly toward (−) ends.',
      'Animal cells nucleate microtubules from Centrosomes; plant cells organize microtubules without animal centrosomes.',
    ],
    validationRules: [
      'Kinesin moves away from nucleus; Dynein moves toward nucleus; ATP expenditure scales with step progress.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },

  // =========================================================================
  // WAVE 2 MODULE 7: CELL SIGNALING & TRANSCRIPTIONAL RESPONSE
  // =========================================================================
  cell_signaling: {
    processId: 'cell_signaling',
    implementedInWave: 2,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '7. Truyền thông tin Tế bào (Tiếp nhận → Truyền tin → Đáp ứng)',
    titleEn: '7. Cell Signaling Cascade (Reception → Transduction → Response)',
    subtitleVi:
      '3 giai đoạn chuẩn SGK Sinh 10 Bài 14: Ligand gắn thụ thể màng → Hoạt hóa chuỗi truyền tin & chất truyền tin thứ hai (cAMP/Ca²⁺) → Tín hiệu vào Nhân điều hòa phiên mã (hoặc truyền qua cầu sinh chất/mối nối khe).',
    subtitleEn:
      'Ligand binding at membrane receptors triggers cytosolic phosphorylation/Ca²⁺ second-messenger cascades into nuclear gene regulation (or direct junctional coupling).',
    initialStateVi: 'Phân tử tín hiệu (hormone / nhân tố sinh trưởng) tiếp cận bề mặt màng sinh chất.',
    initialStateEn: 'Extracellular signaling ligand approaches specialized plasma-membrane receptor.',
    components: [
      'plasma_membrane',
      'pm_receptors',
      'smooth_er',
      'nucleus',
      'nuc_pores',
      'nuc_chromatin',
      'plasmodesmata',
      'cell_junctions',
    ],
    stages: [
      {
        id: 'cs_reception',
        order: 1,
        startProgress: 0,
        endProgress: 0.32,
        compartmentVi: 'Mặt ngoài Màng sinh chất (Thụ thể đặc hiệu / Mối nối trực tiếp)',
        compartmentEn: 'Plasma Membrane Receptor Surface (or Intercellular Junction)',
        titleVi: 'Giai đoạn 1: Tiếp nhận tín hiệu (Reception)',
        titleEn: 'Stage 1: Signal Reception (Ligand–Receptor Lock)',
        descriptionVi:
          'Phân tử tín hiệu (ligand) gắn đặc hiệu vào thụ thể trên màng sinh chất làm biến đổi cấu hình không gian của thụ thể (nếu không có ligand, chuỗi truyền tin không kích hoạt).',
        descriptionEn:
          'Extracellular ligand binds its cognate receptor, inducing an allosteric conformational shift (without ligand, downstream transduction remains silent).',
        activeStructureIds: ['pm_receptors', 'plasma_membrane'],
      },
      {
        id: 'cs_transduction',
        order: 2,
        startProgress: 0.32,
        endProgress: 0.72,
        compartmentVi: 'Tế bào chất & Lưới nội chất trơn (Khuếch đại tín hiệu)',
        compartmentEn: 'Cytosol & Smooth ER Calcium Store (Cascade Amplification)',
        titleVi: 'Giai đoạn 2: Truyền tin nội bào (Transduction · Kinase & Ca²⁺)',
        titleEn: 'Stage 2: Intracellular Transduction (Kinase Relay & Ca²⁺ Release)',
        descriptionVi:
          'Thụ thể hoạt hóa chuỗi phosphoryl hóa protein kinase (tốn ATP) và kích thích giải phóng ion Ca²⁺ từ Lưới nội chất trơn làm chất truyền tin thứ hai khuếch đại tín hiệu gấp nhiều lần.',
        descriptionEn:
          'Activated receptor triggers protein-kinase phosphorylation relays and Ca²⁺ release from Smooth ER to exponentially amplify the intracellular signal.',
        activeStructureIds: ['smooth_er', 'pm_receptors'],
      },
      {
        id: 'cs_response',
        order: 3,
        startProgress: 0.72,
        endProgress: 1.0,
        compartmentVi: 'Lỗ màng nhân → Nhân tế bào (hoặc Tế bào lân cận)',
        compartmentEn: 'Nuclear Pores → Nucleus (or Neighboring Cell Symplast)',
        titleVi: 'Giai đoạn 3: Đáp ứng tế bào (Điều hòa biểu hiện Gene)',
        titleEn: 'Stage 3: Cellular Response (Transcriptional Activation)',
        descriptionVi:
          'Nhân tố phiên mã được hoạt hóa đi qua lỗ màng nhân bám vào vùng điều hòa DNA trong chất nhiễm sắc, bật phiên mã tạo mRNA đáp ứng với tín hiệu môi trường.',
        descriptionEn:
          'Activated transcription factor enters through nuclear pores to bind nuclear chromatin and activate target gene transcription.',
        activeStructureIds: ['nuc_pores', 'nucleus', 'nuc_chromatin'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'cs_reception',
        toStageId: 'cs_transduction',
        conditionVi: 'Bắt buộc có Ligand gắn khớp đặc hiệu với Thụ thể màng',
        conditionEn: 'Specific ligand occupancy required to trigger cytoplasmic relay',
      },
      {
        fromStageId: 'cs_transduction',
        toStageId: 'cs_response',
        conditionVi: 'Chất truyền tin thứ hai / Kinase hoạt hóa yếu tố phiên mã vào Nhân',
        conditionEn: 'Activated transcription factor translocates across nuclear pores',
      },
    ],
    parameters: [
      {
        id: 'signalPresent',
        labelVi: 'Tín hiệu Ligand ngoại bào',
        labelEn: 'Extracellular Ligand Signal',
        kind: 'boolean',
        defaultValue: true,
      },
      {
        id: 'signalingMode',
        labelVi: 'Phương thức truyền thông tin',
        labelEn: 'Communication Mode',
        kind: 'select',
        options: [
          { value: 'receptor_cascade', labelVi: 'Qua thụ thể màng → Nhân (Xa/Cận tiết)', labelEn: 'Membrane Receptor → Nuclear Cascade' },
          { value: 'direct_junction', labelVi: 'Truyền trực tiếp (Cầu sinh chất / Khe nối)', labelEn: 'Direct Junction (Plasmodesmata / Gap)' },
        ],
        defaultValue: 'receptor_cascade',
      },
    ],
    outputsVi: 'Hoạt hóa chuỗi kinase, giải phóng Ca²⁺ và điều chỉnh biểu hiện gene thích nghi.',
    outputsEn: 'Amplified second-messenger wave and targeted transcriptional adaptation.',
    biologicalConstraintsVi: [
      'Không có Ligand gắn thụ thể → chuỗi truyền tin thứ cấp và đáp ứng phiên mã ở mức 0 (không tự phát).',
      'Tế bào thực vật truyền tín hiệu trực tiếp giữa các tế bào cạnh nhau qua Cầu sinh chất (Plasmodesmata); động vật truyền qua Mối nối khe (Gap junctions).',
    ],
    biologicalConstraintsEn: [
      'Without ligand binding, downstream kinase amplification and nuclear transcriptional activation remain inactive.',
      'Plant cells exchange cytosolic signals directly via Plasmodesmata; animal cells use Gap Junctions.',
    ],
    validationRules: [
      'signalPresent=false silences transduction cascade and transcriptional response.',
    ],
    scientificRefVi: SGK_BIO10_VI,
    scientificRefEn: SGK_BIO10_EN,
  },
  ...U1_NUCLEAR_ACTIVITIES,
};

export const WAVE1_ACTIVITY_IDS: CellularActivityId[] = [
  'gene_expression',
  'mitochondrial_respiration',
  'photosynthesis',
];

export const WAVE2_ACTIVITY_IDS: CellularActivityId[] = [
  'intracellular_digestion',
  'membrane_transport',
  'cytoskeleton_transport',
  'cell_signaling',
];

export const U1_NUCLEAR_ACTIVITY_IDS: NuclearActivityKind[] = [
  'nuclear_transport',
  'chromatin_remodeling',
  'ribosome_biogenesis',
  'dna_replication_repair',
  'transcription_rna_processing',
  'nuclear_cell_cycle',
];

export const ALL_ACTIVITY_IDS: CellularActivityId[] = [
  ...WAVE1_ACTIVITY_IDS,
  ...WAVE2_ACTIVITY_IDS,
  ...U1_NUCLEAR_ACTIVITY_IDS,
];

export interface CellularActivityTelemetry {
  processId: CellularActivityId;
  activeStageOrder: number;
  stageTitleVi: string;
  stageTitleEn: string;
  compartmentVi: string;
  compartmentEn: string;
  descriptionVi: string;
  descriptionEn: string;
  activeStructureIds: string[];
  metrics: Array<{ labelVi: string; labelEn: string; value: string; tone: 'emerald' | 'cyan' | 'amber' | 'rose' }>;
  constraintWarningVi: string | null;
  constraintWarningEn: string | null;
}

export function computeCellularActivityTelemetry(
  processId: CellularActivityId,
  progress: number,
  params: CellularActivityParams
): CellularActivityTelemetry {
  if (
    processId === 'nuclear_transport' ||
    processId === 'chromatin_remodeling' ||
    processId === 'ribosome_biogenesis' ||
    processId === 'dna_replication_repair' ||
    processId === 'transcription_rna_processing' ||
    processId === 'nuclear_cell_cycle'
  ) {
    return computeNuclearActivityTelemetry(processId, progress, params, params.cellKind);
  }

  const def = CELLULAR_ACTIVITY_CATALOG[processId];
  const clampedP = Math.max(0, Math.min(1, progress));
  const stages = def.stages;
  const currentStage =
    stages.find((s) => clampedP >= s.startProgress && clampedP <= s.endProgress) ??
    stages[stages.length - 1];

  if (processId === 'gene_expression') {
    const pathway = params.proteinPathway;
    const isCytosolic = pathway === 'cytosolic';
    const stageOverrideVi =
      clampedP > 0.68 && isCytosolic
        ? 'Giai đoạn 4: Hoàn tất gấp cuộn Protein Bào tương (Bỏ qua ER & Golgi)'
        : currentStage.titleVi;
    const stageOverrideEn =
      clampedP > 0.68 && isCytosolic
        ? 'Stage 4: Cytosolic Folding Complete (Bypassed ER & Golgi)'
        : currentStage.titleEn;

    const mrnaCount = clampedP >= 0.25 ? 'mRNA trưởng thành (đã cắt intron)' : 'Tiền-mRNA đang tổng hợp';
    const erFlux = isCytosolic
      ? '0% (Bỏ qua)'
      : clampedP >= 0.44
        ? `${Math.round(Math.min(100, ((clampedP - 0.44) / 0.56) * 100))}%`
        : '0%';

    return {
      processId,
      activeStageOrder: currentStage.order,
      stageTitleVi: stageOverrideVi,
      stageTitleEn: stageOverrideEn,
      compartmentVi:
        clampedP > 0.68 && isCytosolic
          ? 'Tế bào chất (Ribosome 80S tự do)'
          : currentStage.compartmentVi,
      compartmentEn:
        clampedP > 0.68 && isCytosolic
          ? 'Cytosol (Free 80S Ribosomes)'
          : currentStage.compartmentEn,
      descriptionVi:
        clampedP > 0.68 && isCytosolic
          ? 'Vì là protein bào tương nên chuỗi polypeptide rời ribosome 80S tự do và gấp cuộn ngay tại tế bào chất mà không đi qua RER hay Golgi.'
          : currentStage.descriptionVi,
      descriptionEn:
        clampedP > 0.68 && isCytosolic
          ? 'Cytosolic target proteins fold directly after free 80S translation without entering the RER lumen or Golgi apparatus.'
          : currentStage.descriptionEn,
      activeStructureIds:
        clampedP > 0.44 && isCytosolic ? ['ribosomes'] : currentStage.activeStructureIds,
      metrics: [
        {
          labelVi: 'Trạng thái mRNA',
          labelEn: 'mRNA Status',
          value: mrnaCount,
          tone: 'cyan',
        },
        {
          labelVi: 'Tuyến định vị',
          labelEn: 'Routing Mode',
          value:
            pathway === 'cytosolic'
              ? 'Free 80S → Cytosol'
              : pathway === 'membrane'
                ? 'RER → Golgi → Membrane'
                : 'RER → Golgi → Exocytosis',
          tone: 'emerald',
        },
        {
          labelVi: 'Lưu lượng ER → Golgi',
          labelEn: 'ER → Golgi Vesicle Flux',
          value: erFlux,
          tone: isCytosolic ? 'amber' : 'emerald',
        },
      ],
      constraintWarningVi: isCytosolic
        ? null
        : clampedP < 0.25
          ? 'Phiên mã đang diễn ra trong nhân; ribosome bào tương chưa tiếp xúc được mRNA cho đến khi qua lỗ màng nhân.'
          : null,
      constraintWarningEn: isCytosolic
        ? null
        : clampedP < 0.25
          ? 'Transcription is strictly nuclear; cytoplasmic translation awaits NPC export.'
          : null,
    };
  }

  if (processId === 'mitochondrial_respiration') {
    const hasO2 = params.oxygenAvailable;
    const effectiveP = hasO2 ? clampedP : Math.min(clampedP, 0.28);
    const activeStage =
      stages.find((s) => effectiveP >= s.startProgress && effectiveP <= s.endProgress) ??
      stages[0];

    const glycAtp = clampedP >= 0.14 ? 2 : Math.round((clampedP / 0.14) * 2);
    const krebsAtp = !hasO2 ? 0 : clampedP >= 0.56 ? 2 : clampedP > 0.28 ? 1 : 0;
    const etcAtp = !hasO2
      ? 0
      : clampedP > 0.6
        ? Math.round(((clampedP - 0.6) / 0.4) * 28)
        : 0;
    const totalAtp = glycAtp + krebsAtp + etcAtp;
    const co2Out = !hasO2
      ? '0 CO₂ (Dừng trước Krebs)'
      : clampedP >= 0.6
        ? '6 CO₂'
        : clampedP > 0.28
          ? `${Math.max(1, Math.round(((clampedP - 0.28) / 0.32) * 6))} CO₂`
          : '0 CO₂';

    return {
      processId,
      activeStageOrder: activeStage.order,
      stageTitleVi: activeStage.titleVi,
      stageTitleEn: activeStage.titleEn,
      compartmentVi: activeStage.compartmentVi,
      compartmentEn: activeStage.compartmentEn,
      descriptionVi: activeStage.descriptionVi,
      descriptionEn: activeStage.descriptionEn,
      activeStructureIds: activeStage.activeStructureIds,
      metrics: [
        {
          labelVi: 'Đường phân (Bào tương)',
          labelEn: 'Glycolysis (Cytosol)',
          value: `${glycAtp} ATP · 2 NADH`,
          tone: 'cyan',
        },
        {
          labelVi: 'Krebs (Chất nền) · CO₂',
          labelEn: 'Matrix Krebs · CO₂',
          value: `${krebsAtp} ATP · ${co2Out}`,
          tone: hasO2 ? 'amber' : 'rose',
        },
        {
          labelVi: 'Tổng ATP thu hồi / Glucose',
          labelEn: 'Total Net ATP / Glucose',
          value: `${totalAtp} ATP ${hasO2 ? '(Max ~32)' : '(Kỵ khí: Cap 2 ATP)'}`,
          tone: hasO2 ? 'emerald' : 'rose',
        },
      ],
      constraintWarningVi: !hasO2
        ? 'Thiếu O₂ (Kỵ khí): Chuỗi chuyền electron tại màng trong cristae ngừng hoạt động, làm ngừng chu trình Krebs và giữ sản lượng ở mức 2 ATP từ đường phân bào tương.'
        : null,
      constraintWarningEn: !hasO2
        ? 'Anaerobic Constraint: Without O₂ as final electron acceptor, cristae ETC and matrix Krebs arrest—ATP output is capped at 2 ATP from cytosolic glycolysis.'
        : null,
    };
  }

  if (processId === 'photosynthesis') {
    const light = Math.max(0, Math.min(100, params.lightIntensity)) / 100;
    const co2 = Math.max(0, Math.min(100, params.co2Level)) / 100;
    const lightRate = Math.round(light * 100);
    const calvinRate = Math.round(Math.min(light, co2) * 100);
    const o2Evolved = light === 0 ? 0 : Number((light * 6 * Math.min(1, clampedP * 1.4)).toFixed(1));
    const sugarUnit = calvinRate === 0 ? 0 : Number(((calvinRate / 100) * Math.max(0, clampedP - 0.35) * 1.54).toFixed(2));

    return {
      processId,
      activeStageOrder: currentStage.order,
      stageTitleVi: currentStage.titleVi,
      stageTitleEn: currentStage.titleEn,
      compartmentVi: currentStage.compartmentVi,
      compartmentEn: currentStage.compartmentEn,
      descriptionVi: currentStage.descriptionVi,
      descriptionEn: currentStage.descriptionEn,
      activeStructureIds: currentStage.activeStructureIds,
      metrics: [
        {
          labelVi: 'Pha sáng (Thylakoid) · O₂',
          labelEn: 'Light Reaction · O₂',
          value: `${lightRate}% · +${o2Evolved} O₂`,
          tone: light === 0 ? 'rose' : 'cyan',
        },
        {
          labelVi: 'Chu trình Calvin (Stroma)',
          labelEn: 'Calvin Cycle (Stroma)',
          value: `${calvinRate}% (${sugarUnit} mol Glucose eq.)`,
          tone: calvinRate === 0 ? 'amber' : 'emerald',
        },
        {
          labelVi: 'Cung cấp Ty thể Thực vật',
          labelEn: 'Mitochondrial Fuel Feed',
          value: calvinRate > 0 && clampedP >= 0.78 ? 'Active (Glucose + O₂ → ATP)' : 'Standby',
          tone: calvinRate > 0 && clampedP >= 0.78 ? 'emerald' : 'amber',
        },
      ],
      constraintWarningVi:
        light === 0
          ? 'Ánh sáng = 0%: Không có quang phân ly H₂O tại thylakoid → O₂ = 0 → thiếu ATP và NADPH làm Chu trình Calvin tại stroma ngừng trệ.'
          : co2 === 0
            ? 'CO₂ = 0%: Pha sáng vẫn tạo O₂ nhưng không có nguồn carbon cho Chu trình Calvin tổng hợp Glucose.'
            : null,
      constraintWarningEn:
        light === 0
          ? 'Zero Light Constraint: Thylakoid photolysis stops (O₂ = 0), cutting off ATP/NADPH so the stromal Calvin cycle cannot fix CO₂.'
          : co2 === 0
            ? 'Zero CO₂ Constraint: Thylakoid photolysis stalls at RuBisCO carbon fixation—glucose synthesis drops to 0.'
            : null,
    };
  }

  if (processId === 'intracellular_digestion') {
    const mode = params.digestionMode;
    const isPerox = mode === 'peroxisome_detox';
    const isAuto = mode === 'autophagy';
    const progressPct = Math.round(clampedP * 100);
    const activeStructures = isPerox
      ? ['peroxisome', 'perox_enzymes', 'perox_membrane']
      : isAuto
        ? ['lysosome', 'lyso_enzymes', 'mitochondrion']
        : ['lysosome', 'lyso_membrane', 'lyso_enzymes', 'plasma_membrane'];

    return {
      processId,
      activeStageOrder: currentStage.order,
      stageTitleVi: isPerox
        ? clampedP < 0.4
          ? 'Giai đoạn 1: Oxy hóa cơ chất sinh H₂O₂ độc hại trong Peroxisome'
          : 'Giai đoạn 2: Catalase phân giải 2H₂O₂ → 2H₂O + O₂ an toàn'
        : currentStage.titleVi,
      stageTitleEn: isPerox
        ? clampedP < 0.4
          ? 'Stage 1: Peroxisomal Substrate Oxidation Generating H₂O₂'
          : 'Stage 2: Catalase Detoxification (2H₂O₂ → 2H₂O + O₂)'
        : currentStage.titleEn,
      compartmentVi: isPerox ? 'Lõi tinh thể Peroxisome (Catalase)' : currentStage.compartmentVi,
      compartmentEn: isPerox ? 'Peroxisome Lumen (Catalase Core)' : currentStage.compartmentEn,
      descriptionVi: currentStage.descriptionVi,
      descriptionEn: currentStage.descriptionEn,
      activeStructureIds: activeStructures,
      metrics: [
        {
          labelVi: isPerox ? 'Độ pH khoang phản ứng' : 'pH lòng Lysosome',
          labelEn: isPerox ? 'Peroxisome Lumen pH' : 'Lysosomal Lumen pH',
          value: isPerox ? 'pH ~7.0 (Catalase)' : 'pH 4.8 (Acid Hydrolase)',
          tone: isPerox ? 'cyan' : 'amber',
        },
        {
          labelVi: 'Trạng thái phân giải',
          labelEn: 'Degradation / Detox Rate',
          value: isPerox
            ? `${progressPct}% H₂O₂ → H₂O + O₂`
            : isAuto
              ? `${progressPct}% Autophagy (Mitochondrion)`
              : `${progressPct}% Phagolysosome Hydrolysis`,
          tone: 'emerald',
        },
        {
          labelVi: 'Đơn phân thu hồi',
          labelEn: 'Recycled Monomers',
          value: isPerox
            ? 'Safe H₂O + ½O₂'
            : clampedP >= 0.72
              ? 'Amino acids + Sugars Released'
              : 'Hydrolysis in progress',
          tone: 'cyan',
        },
      ],
      constraintWarningVi:
        params.cellKind === 'plant' && !isPerox
          ? 'Lưu ý Sinh học: Tế bào Thực vật không có lysosome động vật điển hình (vai trò tiêu hóa thủy phân đảm nhiệm bởi Không bào trung tâm).'
          : null,
      constraintWarningEn:
        params.cellKind === 'plant' && !isPerox
          ? 'Plant Note: Mature plant cells rely on the lytic central vacuole rather than typical animal lysosomes.'
          : null,
    };
  }

  if (processId === 'membrane_transport') {
    const mode = params.transportMode;
    const tonic = params.tonicity;
    const isPlant = params.cellKind === 'plant';
    const isActive = mode === 'active_pump';
    const isOsmosis = mode === 'osmosis_tonicity';

    const osmosisResultVi =
      tonic === 'hypotonic'
        ? isPlant
          ? 'Trương nước (Turgid) — Thành cellulose ngăn vỡ'
          : 'Phồng to & Nguy cơ vỡ bào (Lysis)'
        : tonic === 'hypertonic'
          ? isPlant
            ? 'Co nguyên sinh (Plasmolysis) — Màng tách khỏi thành'
            : 'Teo bào (Crenation) — Mất nước'
          : 'Đẳng trương (Cân bằng động)';

    const osmosisResultEn =
      tonic === 'hypotonic'
        ? isPlant
          ? 'Turgid State (Protected by Cellulose Wall)'
          : 'Swelling · Risk of Osmotic Lysis'
        : tonic === 'hypertonic'
          ? isPlant
            ? 'Plasmolysis (Protoplast shrinks from wall)'
            : 'Crenation (Cell shrinkage)'
          : 'Isotonic Dynamic Equilibrium';

    return {
      processId,
      activeStageOrder: currentStage.order,
      stageTitleVi: currentStage.titleVi,
      stageTitleEn: currentStage.titleEn,
      compartmentVi: currentStage.compartmentVi,
      compartmentEn: currentStage.compartmentEn,
      descriptionVi: currentStage.descriptionVi,
      descriptionEn: currentStage.descriptionEn,
      activeStructureIds: isPlant
        ? ['plasma_membrane', 'pm_channels', 'cell_wall', 'central_vacuole']
        : ['plasma_membrane', 'pm_channels'],
      metrics: [
        {
          labelVi: 'Chi phí Năng lượng',
          labelEn: 'ATP Cost',
          value: isActive ? 'Tiêu tốn ATP (Ngược gradient)' : '0 ATP (Thụ động)',
          tone: isActive ? 'amber' : 'emerald',
        },
        {
          labelVi: 'Hướng dịch chuyển ròng',
          labelEn: 'Net Flux Direction',
          value: isActive
            ? 'Low → High Concentration'
            : isOsmosis
              ? tonic === 'hypotonic'
                ? 'H₂O Influx (Outside → Inside)'
                : tonic === 'hypertonic'
                  ? 'H₂O Efflux (Inside → Outside)'
                  : 'Net ΔH₂O = 0'
              : 'High → Low (Channel)',
          tone: 'cyan',
        },
        {
          labelVi: 'Trạng thái Tế bào',
          labelEn: 'Cellular Outcome',
          value: isOsmosis
            ? osmosisResultVi
            : isActive
              ? 'Duy trì thế điện hóa màng'
              : 'Cân bằng nồng độ thụ động',
          tone: !isPlant && isOsmosis && tonic === 'hypotonic' ? 'rose' : 'emerald',
        },
      ],
      constraintWarningVi:
        isOsmosis && tonic === 'hypotonic' && !isPlant
          ? 'Cảnh báo Thẩm thấu (Động vật): Do không có thành cellulose, tế bào động vật hút nước mạnh trong môi trường nhược trương sẽ bị vỡ màng.'
          : isOsmosis && tonic === 'hypertonic' && isPlant
            ? 'Co nguyên sinh (Thực vật): Không bào co lại kéo màng sinh chất tách rời khỏi thành tế bào cellulose cứng.'
            : null,
      constraintWarningEn:
        isOsmosis && tonic === 'hypotonic' && !isPlant
          ? `Osmotic Warning (Animal): ${osmosisResultEn} due to absence of a rigid cell wall.`
          : isOsmosis && tonic === 'hypertonic' && isPlant
            ? `Plant Osmotic Effect: ${osmosisResultEn}.`
            : null,
    };
  }

  if (processId === 'cytoskeleton_transport') {
    const motor = params.motorDirection;
    const isActin = motor === 'actin_myosin';
    const isDynein = motor === 'dynein_retrograde';
    const stepsCompleted = Math.round(clampedP * 60);
    const activeIds = isActin
      ? ['cytoskeleton', 'cyto_microfilaments', 'plasma_membrane']
      : ['cytoskeleton', 'cyto_microtubules', 'golgi', 'plasma_membrane'];

    return {
      processId,
      activeStageOrder: currentStage.order,
      stageTitleVi: currentStage.titleVi,
      stageTitleEn: currentStage.titleEn,
      compartmentVi: isActin
        ? 'Vỏ bào tương — Vi sợi Actin (7 nm)'
        : 'Đường ray Vi ống phân cực (25 nm)',
      compartmentEn: isActin
        ? 'Cortical Actin Microfilaments (7 nm)'
        : 'Polarized Microtubule Highway (25 nm)',
      descriptionVi: currentStage.descriptionVi,
      descriptionEn: currentStage.descriptionEn,
      activeStructureIds: activeIds,
      metrics: [
        {
          labelVi: 'Động cơ & Cực tính',
          labelEn: 'Motor & Polarity',
          value: isActin
            ? 'Myosin → Actin (+) Cortex'
            : isDynein
              ? 'Dynein: (+) → (−) Nucleus'
              : 'Kinesin: (−) → (+) Periphery',
          tone: 'cyan',
        },
        {
          labelVi: 'Số bước & ATP tiêu thụ',
          labelEn: '8-nm Steps & ATP Used',
          value: `${stepsCompleted} ATP (${stepsCompleted * 8} nm)`,
          tone: 'amber',
        },
        {
          labelVi: 'Tâm tổ chức vi ống',
          labelEn: 'MTOC Origin',
          value:
            params.cellKind === 'plant'
              ? 'Bề mặt nhân & Vỏ (Không Trung thể)'
              : 'Trung thể (Centrosome)',
          tone: 'emerald',
        },
      ],
      constraintWarningVi: null,
      constraintWarningEn: null,
    };
  }

  // cell_signaling
  const hasLigand = params.signalPresent;
  const isDirect = params.signalingMode === 'direct_junction';
  const isPlant = params.cellKind === 'plant';

  if (isDirect) {
    return {
      processId,
      activeStageOrder: 2,
      stageTitleVi: isPlant
        ? 'Truyền tín hiệu trực tiếp qua Cầu sinh chất (Plasmodesmata)'
        : 'Truyền tín hiệu trực tiếp qua Mối nối khe (Gap Junctions)',
      stageTitleEn: isPlant
        ? 'Direct Symplastic Signaling via Plasmodesmata'
        : 'Direct Cytosolic Signaling via Gap Junctions',
      compartmentVi: isPlant ? 'Cầu sinh chất xuyên thành' : 'Mối nối khe trên màng bên',
      compartmentEn: isPlant ? 'Trans-wall Plasmodesmata' : 'Lateral Gap Junctions',
      descriptionVi: isPlant
        ? 'Ion, đường và RNA điều hòa đi thẳng từ tế bào chất tế bào này sang tế bào bên cạnh qua cầu sinh chất lót màng.'
        : 'Ion Ca²⁺, cAMP truyền trực tiếp qua kênh connexon của mối nối khe giúp các tế bào động vật đồng bộ đáp ứng tức thì.',
      descriptionEn: isPlant
        ? 'Water, solutes, hormones, and small RNAs pass directly cell-to-cell through membrane-lined plasmodesmata.'
        : 'Second messengers (Ca²⁺, cAMP) pass rapidly through connexon gap junctions for synchronized tissue response.',
      activeStructureIds: isPlant ? ['plasmodesmata', 'plasma_membrane'] : ['cell_junctions', 'plasma_membrane'],
      metrics: [
        {
          labelVi: 'Cấu trúc cầu nối',
          labelEn: 'Junction Type',
          value: isPlant ? 'Plasmodesmata' : 'Gap Junctions (Connexon)',
          tone: 'emerald',
        },
        {
          labelVi: 'Tốc độ lan truyền',
          labelEn: 'Propagation Speed',
          value: `${Math.round(clampedP * 100)}% Symplast Coupling`,
          tone: 'cyan',
        },
        {
          labelVi: 'Chất truyền tin',
          labelEn: 'Signaling Messengers',
          value: isPlant ? 'Hormone · Ca²⁺ · RNA' : 'cAMP · IP₃ · Ca²⁺',
          tone: 'amber',
        },
      ],
      constraintWarningVi: null,
      constraintWarningEn: null,
    };
  }

  const effP = hasLigand ? clampedP : 0;
  const activeStage =
    stages.find((s) => effP >= s.startProgress && effP <= s.endProgress) ?? stages[0];
  const kinaseAmp = !hasLigand ? 0 : effP > 0.32 ? Math.round(((effP - 0.32) / 0.68) * 1000) : 0;

  return {
    processId,
    activeStageOrder: activeStage.order,
    stageTitleVi: activeStage.titleVi,
    stageTitleEn: activeStage.titleEn,
    compartmentVi: activeStage.compartmentVi,
    compartmentEn: activeStage.compartmentEn,
    descriptionVi: activeStage.descriptionVi,
    descriptionEn: activeStage.descriptionEn,
    activeStructureIds: hasLigand ? activeStage.activeStructureIds : ['pm_receptors'],
    metrics: [
      {
        labelVi: 'Trạng thái Thụ thể',
        labelEn: 'Receptor State',
        value: hasLigand ? 'Bound & Active' : 'Unbound (Inactive)',
        tone: hasLigand ? 'emerald' : 'rose',
      },
      {
        labelVi: 'Khuếch đại Kinase / Ca²⁺',
        labelEn: 'Cascade Amplification',
        value: hasLigand ? `${kinaseAmp}× Second Messengers` : '0× (Silenced)',
        tone: hasLigand ? 'amber' : 'rose',
      },
      {
        labelVi: 'Đáp ứng Phiên mã Nhân',
        labelEn: 'Nuclear Gene Response',
        value: !hasLigand
          ? 'Tắt (No Ligand)'
          : effP >= 0.72
            ? 'Bật phiên mã mRNA mới'
            : 'Đang truyền tín hiệu tới nhân',
        tone: !hasLigand ? 'rose' : effP >= 0.72 ? 'emerald' : 'cyan',
      },
    ],
    constraintWarningVi: !hasLigand
      ? 'Không có Ligand ngoại bào: Thụ thể màng ở trạng thái bất hoạt, chuỗi truyền tin thứ cấp không khởi phát và không bật đáp ứng gene.'
      : null,
    constraintWarningEn: !hasLigand
      ? 'Ligand Absent: Without extracellular ligand binding, receptor conformational change, Ca²⁺ release, and nuclear activation remain off.'
      : null,
  };
}
