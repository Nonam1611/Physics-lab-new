import type {
  CellCyclePhaseId,
  CellularActivityDefinition,
  CellularActivityParams,
  EukaryoticCellKind,
  EukaryoticStructureNode,
} from './types';
import type { NuclearActivityTelemetryResult } from './nuclearCatalog';

const SGK_P8_VI =
  'Alberts Molecular Biology of the Cell (7th ed., Ch. 17: The Cell Cycle & Ch. 12 Nuclear Disassembly) & SGK Sinh học 10–12 (Nguyên phân Động vs Thực vật).';
const SGK_P8_EN =
  'Alberts Molecular Biology of the Cell (7th ed., Ch. 17: The Cell Cycle, Condensin/Cohesin, Open Mitosis NEBD & Animal vs. Plant Cytokinesis).';

export const P8_PDB_PROVENANCE = {
  '6YVD': {
    id: '6YVD',
    kind: 'PDB' as const,
    titleVi: 'Phức hệ Condensin nén Nhiễm sắc thể Nguyên phân (SMC2–SMC4)',
    titleEn: 'Eukaryotic Condensin Holo-Complex Driving Mitotic Chromosome Compaction',
    resolution: '4.10 Å (Cryo-EM)',
    organism: 'Chaetomium / Eukaryota',
    url: 'https://www.rcsb.org/structure/6YVD',
  },
  '6WG3': {
    id: '6WG3',
    kind: 'PDB' as const,
    titleVi: 'Vòng Cohesin liên kết hai Nhiễm sắc tử Chị em cùng DNA',
    titleEn: 'Human Cohesin–NIPBL–DNA Complex Holding Sister Chromatids',
    resolution: '3.90 Å (Cryo-EM)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/6WG3',
  },
};

export const P8_CELL_CYCLE_STRUCTURE_IDS = [
  'dyn_cohesin_ring',
  'dyn_condensin_mitotic',
  'dyn_mitotic_chromatid_pair',
  'dyn_animal_spindle_centrosome',
  'dyn_plant_phragmoplast_poles',
  'dyn_daughter_nuclei_reassembly',
] as const;

export const P8_CELL_CYCLE_NODES: Record<string, EukaryoticStructureNode> = {
  dyn_cohesin_ring: {
    structureId: 'dyn_cohesin_ring',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Vòng Cohesin (SMC1–SMC3–SCC1 · Gắn Kết Nhiễm sắc tử Chị em)',
    nameEn: 'Cohesin Ring Complex (SMC1–SMC3–RAD21 · Sister Chromatid Cohesion)',
    compositionVi:
      'Vòng protein SMC1–SMC3–RAD21/SCC1–SA1/2 nạp từ pha G1 và thiết lập liên kết cặp đôi ở pha S ngay phía sau chạc sao chép.',
    compositionEn:
      'Tripartite SMC1–SMC3–RAD21 ring establishing sister-chromatid cohesion during S phase and resisting mitotic spindle tension until Anaphase.',
    geometryVi:
      'Ôm giữ hai sợi DNA chị em dọc cánh tay và đặc biệt tập trung dày đặc tại tâm động (Centromere) tới hết kỳ giữa.',
    geometryEn:
      'Encircles replicated sister chromatids along chromosome arms and centromeres until cleaved by Separase at Metaphase–Anaphase transition.',
    biologicalFunctionVi:
      'Giữ hai nhiễm sắc tử chị em gắn đôi chính xác để HR sửa DNA ở S/G2 (P6) và để hai thoi phân bào kéo chia đều 1:1 về hai cực ở Anaphase.',
    biologicalFunctionEn:
      'Maintains sister chromatid pairing for S/G2 Homologous Recombination (P6) and bipolar kinetochore tension prior to Anaphase separation.',
    locationVi: 'Dọc các Nhiễm sắc tử Chị em (Pha S → G2 → Kỳ giữa).',
    locationEn: 'Bridging sister chromatids from S phase through Metaphase.',
    scaleVi: 'Đường kính vòng ~40–50 nm (PDB 6WG3).',
    scaleEn: '~40–50 nm SMC protein ring (PDB 6WG3).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['6WG3'],
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_cell_cycle', 'dna_replication_repair'],
    relatedStructureIds: ['dyn_condensin_mitotic', 'dyn_mitotic_chromatid_pair', 'repair_hr'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi:
      'Ở đầu kỳ sau (Anaphase), APC/C phá hủy Securin giải phóng enzyme Separase cắt đứt tiểu phần SCC1/RAD21 mở tung vòng Cohesin.',
    advancedNotesEn:
      'APC/C activation at Anaphase onset degrades Securin, unleashing Separase to cleave centromeric RAD21/SCC1 and split sister chromatids.',
    validationStatus: 'verified',
  },

  dyn_condensin_mitotic: {
    structureId: 'dyn_condensin_mitotic',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Phức hệ Condensin I / II (Nén Vòng Chromatin Thành NST Kỳ giữa)',
    nameEn: 'Condensin I / II Loop-Extrusion Complexes (Mitotic Compaction)',
    compositionVi:
      'Động cơ ATPase SMC2–SMC4 kết hợp tiểu phần kleisin/HEAT (Condensin II hoạt động trong nhân từ kỳ đầu; Condensin I vào sau khi phá vỡ vỏ nhân).',
    compositionEn:
      'ATP-driven SMC2–SMC4 loop-extruding motor complexes (nuclear Condensin II + post-NEBD Condensin I) compacting interphase chromatin >10,000×.',
    geometryVi:
      'Tạo trục xoắn ốc trung tâm kéo các quai DNA lặp lại thành thanh nhiễm sắc tử đặc dày có độ dài ~1–10 µm quan sát được dưới kính hiển vi quang học.',
    geometryEn:
      'Extrudes nested chromatin loops along a helical scaffold axis, shortening chromosomes into discrete rod-shaped chromatids.',
    biologicalFunctionVi:
      'Thu gọn sợi chất nhiễm sắc dài mét thành các nhiễm sắc thể độc lập không rối xoắn để chia đều an toàn trong nguyên phân.',
    biologicalFunctionEn:
      'Transforms dispersed interphase chromatin territories into rigid, untangled mitotic chromosomes.',
    locationVi: 'Trục trung tâm mỗi Nhiễm sắc tử (Kỳ đầu → Kỳ sau).',
    locationEn: 'Axial core of condensing mitotic chromatids (Prophase–Anaphase).',
    scaleVi: 'Nén DNA ~10,000 lần · Trục Condensin ~45 nm (PDB 6YVD).',
    scaleEn: '~10,000-fold linear compaction (PDB 6YVD).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['6YVD'],
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_cell_cycle', 'chromatin_remodeling'],
    relatedStructureIds: ['dyn_mitotic_chromatid_pair', 'dyn_cohesin_ring', 'dna_topoisomerase'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi: 'Condensin phối hợp cùng Topoisomerase II để tháo nút rối giữa các sợi DNA chị em khi đang nén.',
    advancedNotesEn: 'Condensin partners with Topoisomerase II to decatenate sister DNA intertwines during compaction.',
    validationStatus: 'verified',
  },

  dyn_mitotic_chromatid_pair: {
    structureId: 'dyn_mitotic_chromatid_pair',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Nhiễm sắc thể Kép & Tâm động Kinetochore (2 Nhiễm sắc tử Chị em)',
    nameEn: 'Condensed Mitotic Sister Chromatid Pair & Kinetochore Plate',
    compositionVi:
      'Hai nhiễm sắc tử chị em giống hệt nhau (sản phẩm pha S) nén bởi Condensin, gắn nhau bởi Cohesin tại tâm động CENP-A/Kinetochore để móc vi ống thoi.',
    compositionEn:
      'Two condensed sister chromatids paired by Cohesin, bearing outer kinetochore protein plates (CENP-A/NDC80) at the primary constriction.',
    geometryVi:
      'Hình chữ X kinh điển với eo thắt tâm động (kinetochore hai mặt đối lập gắn vi ống từ hai cực thoi phân bào).',
    geometryEn:
      'Compact paired rods linked at the centromere with bi-oriented outer kinetochore complexes capturing spindle microtubules.',
    biologicalFunctionVi:
      'Đảm bảo phân ly chính xác mỗi tế bào con nhận đúng 1 bản sao của từng nhiễm sắc thể sau khi Separase cắt Cohesin ở kỳ sau.',
    biologicalFunctionEn:
      'Mediates chromosome congression to the metaphase plate and amphitelic segregation to daughter poles.',
    locationVi: 'Mặt phẳng Xích đạo (Kỳ giữa) → Di chuyển về 2 cực (Kỳ sau).',
    locationEn: 'Metaphase equatorial plate → segregating toward opposite spindle poles.',
    scaleVi: 'Độ dày ~1,400 nm (cặp 2 chromatid ~700 nm/sợi).',
    scaleEn: '~1.4 µm chromosome width (~700 nm per sister chromatid).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_cell_cycle'],
    relatedStructureIds: ['dyn_cohesin_ring', 'dyn_condensin_mitotic', 'dyn_daughter_nuclei_reassembly'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi: 'Ở kỳ giữa (Metaphase), trạng thái đóng xoắn đạt cực đại, phiên mã tạm dừng hoàn toàn.',
    advancedNotesEn: 'At Metaphase, chromosome condensation peaks and bulk RNA Pol I/II transcription is silenced.',
    validationStatus: 'verified',
  },

  dyn_animal_spindle_centrosome: {
    structureId: 'dyn_animal_spindle_centrosome',
    parentId: 'nucleus',
    childIds: [],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Thoi Vô sắc Động vật (Trung thể · Cặp Trung tử & Vòng Co thắt)',
    nameEn: 'Animal Mitotic Spindle (Centrosomes/Centrioles & Contractile Ring)',
    compositionVi:
      'Hai Trung thể (mỗi trung thể gồm cặp trung tử 9×3 + chất quanh trung tử PCM γ-TuRC) ở hai cực, kéo dài vi ống thoi sao (astral/kinetochore) + vòng Actin–Myosin II thắt eo phân chia tế bào chất.',
    compositionEn:
      'Paired centriole-containing centrosomes nucleating astral & kinetochore spindle microtubules, followed by an inward Actin–Myosin II cleavage furrow.',
    geometryVi:
      'Thoi hình thoi hội tụ vào 2 điểm trung thể sắc nét hai cực; cuối kỳ cuối tạo rãnh thắt lõm vào từ màng sinh chất.',
    geometryEn:
      'Focused bipolar spindle radiating from paired centrosomal asters, terminating in an inward plasma-membrane cleavage furrow.',
    biologicalFunctionVi:
      'Phân ly hai bộ NST về hai cực và tách đôi tế bào chất động vật bằng cơ chế thắt màng (do KHÔNG có thành cellulose).',
    biologicalFunctionEn:
      'Segregates sister chromatids and pinches the animal cell into two daughters via contractile furrow ingression.',
    locationVi: 'Hai cực đối diện nhân đang phân bào (Độc quyền Động vật).',
    locationEn: 'Opposite spindle poles and equatorial cortex (Animal-specific).',
    scaleVi: 'Thoi ~10–20 µm · Cực có Trung thể.',
    scaleEn: '~10–20 µm centrosomal spindle (Animal only).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: {
      cellKinds: ['animal'],
      excludedNoteVi: 'Tế bào thực vật bậc cao KHÔNG có trung thể/trung tử và KHÔNG tạo rãnh thắt phân chia.',
      excludedNoteEn: 'Seed plant cells lack centrosomes/centrioles and do not divide via a cleavage furrow.',
    },
    associatedProcesses: ['nuclear_cell_cycle', 'cytoskeleton_transport'],
    relatedStructureIds: ['centrosome', 'dyn_mitotic_chromatid_pair', 'dyn_daughter_nuclei_reassembly'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi: 'Sau nhân đôi ở pha S, hai trung thể di chuyển ra hai cực trong kỳ đầu giúp định hướng trục phân bào.',
    advancedNotesEn: 'Duplicated in S phase, centrosomes separate during Prophase to define the mitotic spindle axis.',
    validationStatus: 'verified',
  },

  dyn_plant_phragmoplast_poles: {
    structureId: 'dyn_plant_phragmoplast_poles',
    parentId: 'nucleus',
    childIds: [],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Thoi & Vách Ngăn Thực vật (Cực Không Trung thể · Đai Tiền Kỳ Đầu · Phragmoplast)',
    nameEn: 'Plant Acentriolar Spindle, Preprophase Band & Phragmoplast Cell Plate',
    compositionVi:
      'Cực thoi không trung tử (acentriolar MTOC từ vỏ nhân/bào tương), Đai vi ống tiền kỳ đầu đánh dấu mặt phẳng cắt, và Phragmoplast dẫn túi Golgi chứa pectin/cellulose lập Vách ngăn từ trong ra.',
    compositionEn:
      'Acentriolar broad spindle poles (no centrioles), cortical Preprophase Band marking division geometry, and Phragmoplast guiding Golgi vesicles to build the new Cell Plate.',
    geometryVi:
      'Thoi phân bào đầu phẳng rộng không có tia sao (anastral); kỳ cuối hình thành đĩa vách ngăn mọc từ tâm ra nối vào thành tế bào mẹ.',
    geometryEn:
      'Barrel-shaped anastral spindle poles transitioning into a centrifugal phragmoplast scaffold depositing the nascent cell plate outward.',
    biologicalFunctionVi:
      'Phân chia tế bào thực vật nằm trong khung thành cellulose cứng không thể thắt eo, tạo hai nhân con kèm vách cellulose mới ngăn cách.',
    biologicalFunctionEn:
      'Replaces centriole-driven cleavage with an inside-out Golgi cell plate assembly compatible with the rigid plant cell wall.',
    locationVi: 'Hai cực rộng và vùng xích đạo tạo vách mới (Độc quyền Thực vật).',
    locationEn: 'Broad acentriolar poles and equatorial cell plate plane (Plant-specific).',
    scaleVi: 'Vách ngăn mọc từ tâm ra chạm thành mẹ.',
    scaleEn: 'Centrifugal phragmoplast cell plate assembly (Plant only).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: {
      cellKinds: ['plant'],
      excludedNoteVi: 'Đai tiền kỳ đầu & Phragmoplast tạo vách ngăn chỉ có ở Thực vật (Động vật dùng trung thể & rãnh thắt).',
      excludedNoteEn: 'Preprophase bands and phragmoplasts are plant-specific; animal cells use centrosomes and contractile cleavage furrows.',
    },
    associatedProcesses: ['nuclear_cell_cycle', 'cytoskeleton_transport'],
    relatedStructureIds: ['cell_wall', 'golgi', 'dyn_mitotic_chromatid_pair', 'nuc_lamina_plant_analogs'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi:
      'Không giống động vật dùng Lamin A/C/B, thực vật phosphoryl hóa tháo rời hệ lưới nhân CRWN/NMCP trong NEBD rồi tái lắp quanh hai nhân con ở kỳ cuối.',
    advancedNotesEn:
      'Plant open mitosis disassembles CRWN/NMCP nuclear lamina analogs during NEBD and reassembles them around daughter chromatin before cell-plate fusion.',
    validationStatus: 'verified',
  },

  dyn_daughter_nuclei_reassembly: {
    structureId: 'dyn_daughter_nuclei_reassembly',
    parentId: 'nucleus',
    childIds: [],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Tái lập Hai Nhân Con (Khử Phosphoryl Lá nhân · Gắn NPC · Tái tạo Hạch nhân)',
    nameEn: 'Daughter Nuclei Reformation (Envelope · NPCs · Lamina · Nucleoli)',
    compositionVi:
      'Phosphatase PP1/PP2A khử nhóm phosphate trên protein màng nhân (INM/LEM), lá nhân (Lamin hoặc CRWN/NMCP) và Nucleoporin (P2), bao bọc hai bộ NST giải xoắn và tái lập 2 hạch nhân.',
    compositionEn:
      'PP1/PP2A phosphatases dephosphorylate nuclear membrane proteins, lamina scaffolds, and P2 NPC subcomplexes to rebuild dual nuclear envelopes, reopen chromosomes, and re-seed nucleoli.',
    geometryVi:
      'Hai nhân con hình cầu đối xứng xuất hiện ở hai cực tế bào, phục hồi đầy đủ lớp màng kép, hàng nghìn lỗ NPC và cụm hạch nhân FC/DFC/GC.',
    geometryEn:
      'Symmetric dual spherical nuclei enclose decondensing chromosome territories while restoring double membranes, NPC arrays, and nucleolar condensates.',
    biologicalFunctionVi:
      'Khôi phục tính toàn vẹn khoang nhân (tách biệt phiên mã/dịch mã) và khởi động lại biểu hiện gene + chu kỳ G1 cho hai tế bào con.',
    biologicalFunctionEn:
      'Re-establishes nucleocytoplasmic compartmentalization, Ran-GTP gradient, and gene expression competence in both daughter cells.',
    locationVi: 'Hai cực của tế bào mẹ đang kết thúc Kỳ cuối & Phân chia tế bào chất.',
    locationEn: 'Opposite daughter territories at Telophase and Cytokinesis.',
    scaleVi: '2 nhân con (mỗi nhân ~5–8 µm · khôi phục 2n NST đơn).',
    scaleEn: 'Two 2n interphase-ready daughter nuclei (~5–8 µm each).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'cell_cycle_dynamics',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_cell_cycle', 'nuclear_transport', 'ribosome_biogenesis'],
    relatedStructureIds: ['nuc_envelope', 'nuc_pores', 'nuc_lamina', 'nuc_nucleolus'],
    scientificReferencesVi: SGK_P8_VI,
    scientificReferencesEn: SGK_P8_EN,
    advancedNotesVi: 'Quá trình khôi phục NPC tuân theo thứ tự: Nup107-160 (Y-complex) bám chromatin trước rồi mới lắp vòng trong và kênh FG-Nup.',
    advancedNotesEn: 'Post-mitotic NPC reassembly initiates via ELYS/Nup107-160 seeding onto chromatin followed by inner ring and FG-Nup recruitment.',
    validationStatus: 'verified',
  },
};

export interface CellCyclePhaseSpec {
  id: CellCyclePhaseId;
  order: number;
  startProgress: number;
  endProgress: number;
  shortLabel: string;
  titleVi: string;
  titleEn: string;
  dnaPloidy: string;
  envelopeIntegrityPct: number;
  condensationPct: number;
  laminaPhosphorylated: boolean;
  checkpointNoteVi: string;
  checkpointNoteEn: string;
  animalDetailVi: string;
  animalDetailEn: string;
  plantDetailVi: string;
  plantDetailEn: string;
}

export const P8_CELL_CYCLE_PHASES: CellCyclePhaseSpec[] = [
  {
    id: 'g1',
    order: 1,
    startProgress: 0,
    endProgress: 0.14,
    shortLabel: 'G1',
    titleVi: 'Pha G1 · Sinh trưởng & Cấp phép Điểm khởi đầu (ORI)',
    titleEn: 'G1 Phase · Cell Growth, High Transcription & Origin Licensing',
    dnaPloidy: '2n · 2C (Single-chromatid)',
    envelopeIntegrityPct: 100,
    condensationPct: 12,
    laminaPhosphorylated: false,
    checkpointNoteVi: 'Điểm kiểm soát G1/S (Restriction Point): Kiểm tra kích thước, dinh dưỡng và tổn thương DNA (DSB ở G1 dùng NHEJ).',
    checkpointNoteEn: 'G1/S Checkpoint: Verifies growth signals & intact DNA (G1 DSBs rely on NHEJ; HR is inactive).',
    animalDetailVi: 'Một Trung thể (1 cặp trung tử); Lá nhân Lamin A/C/B giữ chặt Dị nhiễm sắc rìa nhân.',
    animalDetailEn: 'Single centrosome; Animal Lamin A/C/B lamina tethers peripheral LADs; active NPC transport.',
    plantDetailVi: 'Không trung thể; Hệ lưới nhân CRWN/NMCP ổn định vỏ nhân thực vật.',
    plantDetailEn: 'Acentriolar cortex; Plant CRWN/NMCP lamina sustains intact nuclear envelope and Pol I/II/III activity.',
  },
  {
    id: 's',
    order: 2,
    startProgress: 0.14,
    endProgress: 0.30,
    shortLabel: 'S',
    titleVi: 'Pha S · Nhân đôi DNA (P6) & Thiết lập Cohesin Chị em',
    titleEn: 'S Phase · Semiconservative Replication (P6) & Cohesin Loading',
    dnaPloidy: '2n → 4C (Duplicating Sister Chromatids)',
    envelopeIntegrityPct: 100,
    condensationPct: 18,
    laminaPhosphorylated: false,
    checkpointNoteVi: 'Đang kích hoạt CMG/Pol ε/Pol δ (P6) & Cohesin buộc đôi nhiễm sắc tử chị em → Cho phép sửa sai HR chính xác.',
    checkpointNoteEn: 'Active P6 replication bubbles; S-phase Cohesin establishes sister chromatids enabling high-fidelity HR repair.',
    animalDetailVi: 'Trung thể nhân đôi thành 2 cặp chuẩn bị tách cực; vỏ nhân & NPC vẫn nguyên vẹn.',
    animalDetailEn: 'Centrosome duplicates in parallel with nuclear DNA replication; NPCs & Lamina intact.',
    plantDetailVi: 'Sao chép DNA đa điểm ORI; vi ống chuẩn bị tái tổ chức quanh bề mặt nhân (không trung thể).',
    plantDetailEn: 'Bidirectional multi-origin replication inside intact CRWN-lined nucleus; acentriolar MTOC priming.',
  },
  {
    id: 'g2',
    order: 3,
    startProgress: 0.30,
    endProgress: 0.42,
    shortLabel: 'G2',
    titleVi: 'Pha G2 · Chuẩn bị Phân bào & Kiểm tra Toàn vẹn DNA (4C)',
    titleEn: 'G2 Phase · Sister Chromatid Surveillance & CDK1 Priming',
    dnaPloidy: '2n · 4C (Paired Sister Chromatids)',
    envelopeIntegrityPct: 100,
    condensationPct: 26,
    laminaPhosphorylated: false,
    checkpointNoteVi: 'Điểm kiểm soát G2/M: Đảm bảo 100% DNA đã sao chép xong & không còn DSB trước khi hoạt hóa CDK1–Cyclin B.',
    checkpointNoteEn: 'G2/M Checkpoint: Confirms complete genome replication and DSB clearance via HR/NHEJ before CDK1–Cyclin B activation.',
    animalDetailVi: 'Hai Trung thể bắt đầu tách nhau di chuyển quanh rìa vỏ nhân.',
    animalDetailEn: 'Paired centrosomes sit at the nuclear periphery primed to nucleate mitotic asters.',
    plantDetailVi: 'Đai vi ống Tiền kỳ đầu (Preprophase Band) hình thành quanh vỏ tế bào đánh dấu mặt phẳng cắt tương lai.',
    plantDetailEn: 'Cortical Preprophase Band assembles at the future division plane while nuclear envelope remains intact.',
  },
  {
    id: 'prophase',
    order: 4,
    startProgress: 0.42,
    endProgress: 0.54,
    shortLabel: 'Prophase',
    titleVi: 'Kỳ đầu (Prophase) · Condensin Đóng xoắn & Tan biến Hạch nhân',
    titleEn: 'Prophase · Condensin Compaction, Nucleolar Disassembly & Lamin Phosphorylation',
    dnaPloidy: '2n · 4C (Condensing Chromosomes)',
    envelopeIntegrityPct: 82,
    condensationPct: 72,
    laminaPhosphorylated: true,
    checkpointNoteVi: 'CDK1–Cyclin B phosphoryl hóa Condensin II & bắt đầu phosphoryl hóa Lá nhân / NPC; Hạch nhân tạm giải thể.',
    checkpointNoteEn: 'CDK1–Cyclin B drives Condensin compaction, silences nucleolar Pol I, and initiates Lamina/NPC phosphorylation.',
    animalDetailVi: 'Hai Trung thể di chuyển về hai cực bắn tia sao vi ống; Lamin A/C/B bắt đầu tách sợi.',
    animalDetailEn: 'Centrosomes migrate to opposite poles forming astral spindles; Animal Lamin A/C/B fibers disassemble.',
    plantDetailVi: 'Không trung thể: Vi ống tập trung quanh hai cực bề mặt nhân & Đai Tiền kỳ đầu đạt độ nét cực đại rồi giải thể.',
    plantDetailEn: 'Acentriolar spindle cap develops on nuclear surface as Preprophase Band marks the division plane and CRWN disassembles.',
  },
  {
    id: 'prometaphase',
    order: 5,
    startProgress: 0.54,
    endProgress: 0.66,
    shortLabel: 'Prometaphase',
    titleVi: 'Kỳ trước giữa · Phá vỡ Vỏ nhân (NEBD) & Tháo rời NPC',
    titleEn: 'Prometaphase · Nuclear Envelope Breakdown (NEBD) & Kinetochore Capture',
    dnaPloidy: '2n · 4C (Bipolar Kinetochore Attachment)',
    envelopeIntegrityPct: 12,
    condensationPct: 90,
    laminaPhosphorylated: true,
    checkpointNoteVi: 'Màng nhân vỡ thành các túi nội chất ER & phức hệ NPC (P2) rã thành tiểu phần hòa tan để thoi vi ống bám vào tâm động!',
    checkpointNoteEn: 'Phosphorylated NPCs disassemble and nuclear envelope retracts into mitotic ER, granting spindle microtubules access to kinetochores.',
    animalDetailVi: 'Vi ống từ hai Trung thể xuyên vào tâm vùng nhân cũ, bắt giữ 2 phía tâm động.',
    animalDetailEn: 'Centrosomal spindle microtubules capture sister kinetochores across the disintegrated nuclear space.',
    plantDetailVi: 'Vỏ nhân thực vật tan rã mở; thoi cực rộng không trung tử kết nối trực tiếp vào các tâm động.',
    plantDetailEn: 'Plant nuclear envelope breaks down; broad anastral spindle poles attach directly to sister kinetochores.',
  },
  {
    id: 'metaphase',
    order: 6,
    startProgress: 0.66,
    endProgress: 0.78,
    shortLabel: 'Metaphase',
    titleVi: 'Kỳ giữa · Tập trung Mặt phẳng Xích đạo (Đóng xoắn Cực đại)',
    titleEn: 'Metaphase · Equatorial Plate Alignment & Spindle Checkpoint (SAC)',
    dnaPloidy: '2n · 4C (Max Condensed X-Chromosomes)',
    envelopeIntegrityPct: 0,
    condensationPct: 100,
    laminaPhosphorylated: true,
    checkpointNoteVi: 'Điểm kiểm soát Thoi phân bào (SAC): Dừng chờ đến khi 100% tâm động nhận lực kéo cân bằng từ 2 cực mới bật APC/C.',
    checkpointNoteEn: 'Spindle Assembly Checkpoint (SAC): Prevents anaphase until every chromosome achieves bi-oriented tension at the metaphase plate.',
    animalDetailVi: 'NST xếp hàng ngang trên đĩa xích đạo giữa hai Trung thể có sao phân bào.',
    animalDetailEn: 'Maximal compacted chromosomes align on the equatorial plate between focal centrosomal poles.',
    plantDetailVi: 'NST xếp đĩa xích đạo thẳng hàng với dấu nhớ Đai tiền kỳ đầu bên trong thành cellulose.',
    plantDetailEn: 'Chromosomes align cleanly along the equatorial plane aligned with the cortical division memory inside the cell wall.',
  },
  {
    id: 'anaphase',
    order: 7,
    startProgress: 0.78,
    endProgress: 0.89,
    shortLabel: 'Anaphase',
    titleVi: 'Kỳ sau · Separase Cắt Cohesin & Phân ly Nhiễm sắc tử',
    titleEn: 'Anaphase · Separase Cleaves Cohesin & Sister Chromatids Segregate',
    dnaPloidy: '4n → (2n + 2n Segregating)',
    envelopeIntegrityPct: 0,
    condensationPct: 92,
    laminaPhosphorylated: true,
    checkpointNoteVi: 'Separase cắt vòng Cohesin; hai nhiễm sắc tử chị em tách đôi thành NST đơn tiến đồng đều về 2 cực.',
    checkpointNoteEn: 'Separase cleaves Cohesin rings; detached sister chromatids move poleward (Anaphase A) as poles separate (Anaphase B).',
    animalDetailVi: 'Rãnh thắt vỏ Actin–Myosin bắt đầu tín hiệu hình thành tại xích đạo khi cực tách xa.',
    animalDetailEn: 'Cleavage-furrow signaling initiates at the spindle midzone as centrosomal poles move apart.',
    plantDetailVi: 'Hai cực thoi không trung thể đưa hai bộ NST đơn tách xa; vi ống giữa vùng xích đạo chuyển thành tiền-Phragmoplast.',
    plantDetailEn: 'Two daughter chromosome sets separate toward broad acentriolar poles while midzone microtubules assemble early phragmoplast.',
  },
  {
    id: 'telophase_cytokinesis',
    order: 8,
    startProgress: 0.89,
    endProgress: 1.0,
    shortLabel: 'Telophase/Cyto',
    titleVi: 'Kỳ cuối & Phân chia Tế bào chất · Hai Nhân con & Hạch nhân Mới',
    titleEn: 'Telophase & Cytokinesis · Dual Daughter Nuclei Reformation',
    dnaPloidy: '2× (2n · 2C Daughter Nuclei)',
    envelopeIntegrityPct: 100,
    condensationPct: 18,
    laminaPhosphorylated: false,
    checkpointNoteVi: 'PP1/PP2A khử phosphoryl hóa → Vỏ nhân, Lá nhân, NPC & Hạch nhân tái lập quanh 2 nhân con; hoàn tất cắt tế bào chất.',
    checkpointNoteEn: 'PP1/PP2A dephosphorylation restores nuclear envelopes, laminae, NPCs, chromatin territories, and nucleoli across two daughter cells.',
    animalDetailVi: 'Vòng co thắt Actin–Myosin siết chặt từ ngoài vào trong tạo 2 tế bào động vật riêng biệt.',
    animalDetailEn: 'Contractile Actin–Myosin II ring cleaves the animal cytoplasm inward into two daughter cells.',
    plantDetailVi: 'Phragmoplast dẫn túi Golgi tập kết thành Đĩa Tế bào (Cell Plate) mọc từ tâm ra tạo thành cellulose mới ngăn đôi.',
    plantDetailEn: 'Phragmoplast directs Golgi vesicles to fuse outward into a Cell Plate forming a new separating cellulose cell wall.',
  },
];

export const P8_CELL_CYCLE_ACTIVITY: CellularActivityDefinition = {
  processId: 'nuclear_cell_cycle',
  implementedInWave: 1,
  applicableCellKinds: ['animal', 'plant'],
  titleVi: '13. Động học Nhân & Chu kỳ Tế bào G1–S–G2–M (P8 · Động vs Thực vật)',
  titleEn: '13. Nuclear Dynamics & Full Cell Cycle G1–S–G2–M (P8)',
  subtitleVi:
    'Theo dõi toàn bộ vòng đời của Nhân qua G1 → S (P6) → G2 → Nguyên phân (Cohesin/Condensin · NEBD tan rã Vỏ nhân/NPC/Lá nhân) → Tái lập 2 Nhân con (Thoi Trung thể/Thắt eo Động vật vs Phragmoplast/Vách ngăn Thực vật).',
  subtitleEn:
    'Tracks nuclear remodeling across G1 → S → G2 → Open Mitosis (Condensin/Cohesin, phosphorylated NEBD of P1/P2 envelope/NPC/lamina) to dual daughter nuclei (Animal centrosome/furrow vs. Plant acentriolar/phragmoplast).',
  initialStateVi: 'Nhân gian kỳ pha G1 nguyên vẹn vỏ nhân, NPC, lá nhân, chất nhiễm sắc và hạch nhân.',
  initialStateEn: 'Intact G1 interphase nucleus with enclosed chromatin territories, active NPCs, lamina, and nucleolus.',
  components: [
    ...P8_CELL_CYCLE_STRUCTURE_IDS,
    'nucleus',
    'nuc_envelope',
    'nuc_pores',
    'nuc_lamina',
    'nuc_lamina_plant_analogs',
    'nuc_nucleolus',
    'centrosome',
    'cell_wall',
  ],
  stages: P8_CELL_CYCLE_PHASES.map((ph) => ({
    id: `p8_${ph.id}`,
    order: ph.order,
    startProgress: ph.startProgress,
    endProgress: ph.endProgress,
    compartmentVi: `Pha ${ph.shortLabel} · ${ph.dnaPloidy}`,
    compartmentEn: `Phase ${ph.shortLabel} · ${ph.dnaPloidy}`,
    titleVi: ph.titleVi,
    titleEn: ph.titleEn,
    descriptionVi: `${ph.checkpointNoteVi} [Động vật: ${ph.animalDetailVi} | Thực vật: ${ph.plantDetailVi}]`,
    descriptionEn: `${ph.checkpointNoteEn} [Animal: ${ph.animalDetailEn} | Plant: ${ph.plantDetailEn}]`,
    activeStructureIds:
      ph.id === 'g1' || ph.id === 's' || ph.id === 'g2'
        ? ['nucleus', 'nuc_envelope', 'nuc_pores', 'dyn_cohesin_ring']
        : ph.id === 'prophase' || ph.id === 'prometaphase'
          ? ['dyn_condensin_mitotic', 'nuc_envelope', 'nuc_pores', 'nuc_lamina']
          : ph.id === 'metaphase' || ph.id === 'anaphase'
            ? ['dyn_mitotic_chromatid_pair', 'dyn_cohesin_ring', 'dyn_animal_spindle_centrosome', 'dyn_plant_phragmoplast_poles']
            : ['dyn_daughter_nuclei_reassembly', 'nuc_envelope', 'nuc_pores', 'nuc_nucleolus'],
  })),
  stateTransitions: [
    {
      fromStageId: 'p8_s',
      toStageId: 'p8_prophase',
      conditionVi: 'Vượt qua kiểm soát G2/M → Bật CDK1–Cyclin B nén Condensin & giải thể vỏ nhân',
      conditionEn: 'G2/M DNA integrity cleared → CDK1–Cyclin B initiates mitosis',
    },
    {
      fromStageId: 'p8_metaphase',
      toStageId: 'p8_anaphase',
      conditionVi: 'Đạt cân bằng SAC → Separase cắt Cohesin tách 2 nhiễm sắc tử',
      conditionEn: 'SAC satisfied → Separase cleaves Cohesin for poleward segregation',
    },
    {
      fromStageId: 'p8_anaphase',
      toStageId: 'p8_telophase_cytokinesis',
      conditionVi: 'PP1/PP2A khử phosphoryl tái tạo 2 Nhân con + Phân chia bào chất (Rãnh thắt vs Vách ngăn)',
      conditionEn: 'PP1/PP2A dephosphorylation rebuilds 2 daughter nuclei + cytokinesis',
    },
  ],
  parameters: [],
  outputsVi: 'Hai tế bào con mang nhân 2n nguyên vẹn và đồng nhất di truyền.',
  outputsEn: 'Two genetically identical 2n daughter cells with restored nuclear envelopes, NPCs, laminae, and nucleoli.',
  biologicalConstraintsVi: [
    'Tế bào Động vật có Trung thể (Trung tử) hình thành sao thoi và chia bào chất bằng rãnh thắt vòng Actin–Myosin từ ngoài vào.',
    'Tế bào Thực vật có thành cellulose nên KHÔNG có trung tử, tạo Đai tiền kỳ đầu và phân chia từ tâm ra bằng Phragmoplast + Đĩa tế bào (Cell Plate).',
    'Lá nhân Động vật tháo rời bằng phosphoryl hóa Lamin A/C/B; Thực vật tháo rời mạng lưới CRWN/NMCP tương đồng.',
  ],
  biologicalConstraintsEn: [
    'Animal mitosis uses centriolar centrosomes and inward Actin–Myosin cleavage furrowing.',
    'Plant mitosis uses acentriolar broad poles, a Preprophase Band, and an inside-out Golgi Phragmoplast Cell Plate (compatible with cell walls).',
    'Open mitosis disassembles both the nuclear envelope and P2 NPCs during Prometaphase before rebuilding them around two daughter nuclei.',
  ],
  validationRules: [
    'Full G1->S->G2->M->Telophase progression; NEBD drops envelope integrity to 0% at Metaphase/Anaphase; Animal vs Plant division structures strictly segregated.',
  ],
  scientificRefVi: SGK_P8_VI,
  scientificRefEn: SGK_P8_EN,
};

export function resolvePhaseFromProgress(progress: number): CellCyclePhaseSpec {
  const p = Math.max(0, Math.min(1, progress));
  return (
    P8_CELL_CYCLE_PHASES.find((ph) => p >= ph.startProgress && p <= ph.endProgress) ??
    P8_CELL_CYCLE_PHASES[P8_CELL_CYCLE_PHASES.length - 1]
  );
}

export function computeP8CellCycleTelemetry(
  progress: number,
  _params: CellularActivityParams,
  cellKind: EukaryoticCellKind
): NuclearActivityTelemetryResult {
  const phase = resolvePhaseFromProgress(progress);
  const isPlant = cellKind === 'plant';

  const activeStructureIds: string[] = [
    phase.id === 'g1' || phase.id === 's' || phase.id === 'g2'
      ? 'dyn_cohesin_ring'
      : phase.id === 'telophase_cytokinesis'
        ? 'dyn_daughter_nuclei_reassembly'
        : 'dyn_mitotic_chromatid_pair',
    phase.condensationPct > 40 ? 'dyn_condensin_mitotic' : 'nuc_chromatin',
    isPlant ? 'dyn_plant_phragmoplast_poles' : 'dyn_animal_spindle_centrosome',
    isPlant ? 'nuc_lamina_plant_analogs' : 'nuc_lamina',
  ];
  if (phase.envelopeIntegrityPct > 0) {
    activeStructureIds.push('nuc_envelope', 'nuc_pores');
  }

  return {
    processId: 'nuclear_cell_cycle',
    activeStageOrder: phase.order,
    stageTitleVi: phase.titleVi,
    stageTitleEn: phase.titleEn,
    compartmentVi: `Pha ${phase.shortLabel} · ${phase.dnaPloidy}`,
    compartmentEn: `Phase ${phase.shortLabel} · ${phase.dnaPloidy}`,
    descriptionVi: `${phase.checkpointNoteVi} ${isPlant ? phase.plantDetailVi : phase.animalDetailVi}`,
    descriptionEn: `${phase.checkpointNoteEn} ${isPlant ? phase.plantDetailEn : phase.animalDetailEn}`,
    activeStructureIds,
    metrics: [
      {
        labelVi: 'Pha & Hàm lượng DNA',
        labelEn: 'Phase & Ploidy',
        value: `${phase.shortLabel} · ${phase.dnaPloidy}`,
        tone: 'cyan',
      },
      {
        labelVi: 'Vỏ nhân / NPC & Đóng xoắn',
        labelEn: 'Envelope/NPC · Compaction',
        value: `NE ${phase.envelopeIntegrityPct}% (${phase.laminaPhosphorylated ? 'P+ Disassembled' : 'Intact'}) · Condense ${phase.condensationPct}%`,
        tone: phase.envelopeIntegrityPct === 0 ? 'amber' : 'emerald',
      },
      {
        labelVi: 'Bộ máy Phân chia Đặc trưng',
        labelEn: 'Organism Division Machinery',
        value: isPlant
          ? 'Plant: Acentriolar + Phragmoplast/Cell Plate'
          : 'Animal: Centrosomes + Cleavage Furrow',
        tone: 'emerald',
      },
    ],
    constraintWarningVi: null,
    constraintWarningEn: null,
  };
}
