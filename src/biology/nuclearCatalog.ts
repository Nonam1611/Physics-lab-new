import {
  P6_PDB_PROVENANCE,
  P6_REPLICATION_ACTIVITY,
  P6_REPLICATION_NODES,
  computeP6ReplicationTelemetry,
} from './nuclearAdvancedP6';
import {
  P7_PDB_PROVENANCE,
  P7_TRANSCRIPTION_ACTIVITY,
  P7_TRANSCRIPTION_NODES,
  computeP7TranscriptionTelemetry,
} from './nuclearAdvancedP7';
import {
  P8_CELL_CYCLE_ACTIVITY,
  P8_CELL_CYCLE_NODES,
  P8_PDB_PROVENANCE,
  computeP8CellCycleTelemetry,
} from './nuclearAdvancedP8';
import type {
  CellularActivityDefinition,
  CellularActivityId,
  CellularActivityParams,
  ChromatinDrillLevel,
  DataConfidenceLevel,
  EukaryoticCellKind,
  EukaryoticStructureNode,
  HistoneModificationKey,
  NuclearActivityKind,
  NuclearFocusSceneId,
  NpcMolecularCategory,
  NpcTransportDirection,
  P5PathwayFlowId,
  P5TrackableCargoId,
} from './types';

const SGK_U1_VI =
  'SGK Sinh học 10–12 (KNTT) & Molecular Biology of the Cell (Alberts et al., 7th ed.): Nhân tế bào, Phức hệ lỗ màng nhân, Lá nhân, Nucleosome & Hạch nhân.';
const SGK_U1_EN =
  'Biology 10–12 Curriculum & Alberts Molecular Biology of the Cell (7th ed.): Nuclear Envelope, NPC, Nuclear Lamina, Chromatin/Nucleosome & Tripartite Nucleolus.';

export interface PdbEmdbCitation {
  id: string;
  kind: 'PDB' | 'EMDB';
  titleVi: string;
  titleEn: string;
  resolution: string;
  organism: string;
  url: string;
}

export const PDB_EMDB_PROVENANCE: Record<string, PdbEmdbCitation> = {
  '7R5K': {
    id: '7R5K',
    kind: 'PDB',
    titleVi: 'Phức hệ lỗ màng nhân người nguyên vị (Cryo-EM & mô hình tích hợp)',
    titleEn: 'In-situ human Nuclear Pore Complex (Constricted scaffold architecture)',
    resolution: 'Cryo-EM integrative (~12 Å scaffold)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/7R5K',
  },
  'EMD-14322': {
    id: 'EMD-14322',
    kind: 'EMDB',
    titleVi: 'Bản đồ mật độ Cryo-ET lỗ màng nhân người nguyên vị (Mosalaganti et al. 2022)',
    titleEn: 'Human in-situ NPC Cryo-ET Density Map (Mosalaganti et al., Science 2022)',
    resolution: '12.0 Å',
    organism: 'Homo sapiens',
    url: 'https://www.ebi.ac.uk/emdb/EMD-14322',
  },
  '7PEQ': {
    id: '7PEQ',
    kind: 'PDB',
    titleVi: 'Vòng Y-complex bên ngoài của lỗ màng nhân người (Schuller et al. 2021)',
    titleEn: 'Human NPC Cytoplasmic/Nuclear Y-complex Outer Ring (Schuller et al., Nature 2021)',
    resolution: 'Cryo-ET / integrative',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/7PEQ',
  },
  'EMD-12814': {
    id: 'EMD-12814',
    kind: 'EMDB',
    titleVi: 'Bản đồ mật độ Cryo-ET phức hệ lỗ màng nhân người giãn nở',
    titleEn: 'Human Dilated Nuclear Pore Complex Cryo-ET Map (Schuller et al., Nature 2021)',
    resolution: '~20 Å',
    organism: 'Homo sapiens',
    url: 'https://www.ebi.ac.uk/emdb/EMD-12814',
  },
  '1KX5': {
    id: '1KX5',
    kind: 'PDB',
    titleVi: 'Hạt lõi Nucleosome độ phân giải cao (147 bp DNA + lõi tám histone)',
    titleEn: 'High-Resolution Nucleosome Core Particle (147 bp DNA + Histone Octamer)',
    resolution: '1.90 Å (X-ray)',
    organism: 'Xenopus laevis / Synthetic DNA',
    url: 'https://www.rcsb.org/structure/1KX5',
  },
  '1AOI': {
    id: '1AOI',
    kind: 'PDB',
    titleVi: 'Cấu trúc tinh thể Nucleosome 146 bp (Luger et al. 1997)',
    titleEn: 'Canonical Nucleosome Core Particle Crystal Structure 146 bp (Luger et al. 1997)',
    resolution: '2.80 Å (X-ray)',
    organism: 'Xenopus laevis',
    url: 'https://www.rcsb.org/structure/1AOI',
  },
  '4QLC': {
    id: '4QLC',
    kind: 'PDB',
    titleVi: 'Chromatosome: Nucleosome gắn Histone cầu nối H1/H5',
    titleEn: 'Chromatosome Complex: Nucleosome Core Bound to Linker Histone',
    resolution: '3.50 Å (X-ray)',
    organism: 'Gallus gallus / X. laevis',
    url: 'https://www.rcsb.org/structure/4QLC',
  },
  '5NL0': {
    id: '5NL0',
    kind: 'PDB',
    titleVi: 'Nucleosome 197 bp liên kết Histone H1 (Bednar et al. 2017)',
    titleEn: '197-bp Nucleosome Bound to Linker Histone H1 (Bednar et al. 2017)',
    resolution: '4.70 Å (Cryo-EM / X-ray)',
    organism: 'H. sapiens / X. laevis',
    url: 'https://www.rcsb.org/structure/5NL0',
  },
  '8A43': {
    id: '8A43',
    kind: 'PDB',
    titleVi: 'Phức hệ RNA Polymerase I nhân thực phiên mã rDNA (Hạch nhân)',
    titleEn: 'Human RNA Polymerase I Transcribing rDNA in Nucleolus',
    resolution: '3.10 Å (Cryo-EM)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/8A43',
  },
  ...P6_PDB_PROVENANCE,
  ...P7_PDB_PROVENANCE,
  ...P8_PDB_PROVENANCE,
};

export const NPC_ARCHITECTURAL_PART_IDS = [
  'npc_cytoplasmic_filaments',
  'npc_cytoplasmic_ring',
  'npc_outer_scaffold',
  'npc_inner_ring',
  'npc_central_channel',
  'npc_fg_nucleoporins',
  'npc_nuclear_basket',
  'npc_nuclear_ring',
  'npc_membrane_nups',
] as const;

export const NPC_MOLECULAR_CATEGORY_LABELS: Record<
  NpcMolecularCategory,
  { labelVi: string; labelEn: string; colorClass: string }
> = {
  scaffold_nup: {
    labelVi: 'A. Nucleoporin Giàn khung (Scaffold)',
    labelEn: 'A. Scaffold Nucleoporins',
    colorClass: 'border-cyan-500/40 bg-cyan-500/12 text-cyan-200',
  },
  fg_nup: {
    labelVi: 'B. FG-Nucleoporin (Rối nội tại)',
    labelEn: 'B. FG-Nucleoporins',
    colorClass: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200',
  },
  membrane_nup: {
    labelVi: 'C. Nucleoporin Xuyên màng (POMs)',
    labelEn: 'C. Membrane-Associated Nups',
    colorClass: 'border-indigo-500/40 bg-indigo-500/12 text-indigo-200',
  },
  transport_factor: {
    labelVi: 'D. Protein Vận chuyển & Điều phối',
    labelEn: 'D. Transport-Associated Proteins',
    colorClass: 'border-amber-500/40 bg-amber-500/12 text-amber-200',
  },
};

export const NPC_SPECIES_DIFFERENCES_NOTE_VI =
  'Lưu ý tiến hóa đa loài: Dù đối xứng bát giác được bảo tồn ở sinh vật nhân thực, thành phần phân tử NPC khác biệt giữa các giới (ví dụ động vật có xương sống dùng POM121 + Nup358/RanBP2 + Nup153; thực vật thiếu POM121/Nup358 và dùng gp210, NDC1, Nup136 tương đồng).';
export const NPC_SPECIES_DIFFERENCES_NOTE_EN =
  'Cross-species NPC note: While 8-fold rotational symmetry is conserved across eukaryotes, subunit composition varies across lineages (e.g., vertebrates use POM121 and Nup358/RanBP2; plants lack POM121/Nup358 and deploy gp210, NDC1, and plant Nup136).';

export interface NpcTransportModuleSpec {
  id: NpcTransportDirection;
  code: string;
  titleVi: string;
  titleEn: string;
  cargoVi: string;
  cargoEn: string;
  receptorVi: string;
  receptorEn: string;
  nupsVi: string;
  nupsEn: string;
  directionLabelVi: string;
  directionLabelEn: string;
  kineticsNoteVi: string;
  kineticsNoteEn: string;
}

export const NPC_TRANSPORT_4_MODULES: NpcTransportModuleSpec[] = [
  {
    id: 'passive_small',
    code: 'A',
    titleVi: 'Module A: Khuếch tán thụ động',
    titleEn: 'Module A: Passive Transport',
    cargoVi: 'Ion, đường, protein nhỏ (<40 kDa)',
    cargoEn: 'Ions, metabolites & small solutes (<40 kDa)',
    receptorVi: 'Không cần thụ thể',
    receptorEn: 'None (receptor-independent)',
    nupsVi: 'Sàng kỵ nước FG-Nup (Nup98/Nup62)',
    nupsEn: 'FG-Nup central hydrogel mesh',
    directionLabelVi: 'Hai chiều (Cytosol ↔ Nucleus)',
    directionLabelEn: 'Bidirectional (Cytosol ↔ Nucleus)',
    kineticsNoteVi: '*Minh họa: ~500–1,000 phân tử/NPC/giây khi <40 kDa; giảm mạnh >40 kDa.',
    kineticsNoteEn: '*Illustrative kinetics: rapid diffusion below ~40 kDa; steep steric exclusion above 40 kDa.',
  },
  {
    id: 'import',
    code: 'B',
    titleVi: 'Module B: Nhập nhân (NLS)',
    titleEn: 'Module B: Nuclear Import (NLS)',
    cargoVi: 'Protein mang tín hiệu NLS (Histone, Pol II)',
    cargoEn: 'NLS-bearing proteins (Histones, Pol II)',
    receptorVi: 'Importin-α/β + Ran-GTP giải phóng trong nhân',
    receptorEn: 'Importin-α/β + nuclear Ran-GTP release',
    nupsVi: 'Nup358/Sợi bào tương → Lưới FG-Nup → Nup153',
    nupsEn: 'Cytoplasmic filaments → FG-Nup mesh → Nuclear basket',
    directionLabelVi: 'Một chiều: Bào tương → Nhân',
    directionLabelEn: 'Unidirectional: Cytosol → Nucleus',
    kineticsNoteVi: '*Minh họa: quá cảnh ~5–20 ms/phức hệ; tiêu tốn 1 GTP/chu trình tái chế Ran.',
    kineticsNoteEn: '*Illustrative kinetics: ~5–20 ms pore transit; ~1 Ran-GTP hydrolyzed per Importin cycle.',
  },
  {
    id: 'export',
    code: 'C',
    titleVi: 'Module C: Xuất nhân (NES)',
    titleEn: 'Module C: Nuclear Export (NES)',
    cargoVi: 'Protein NES & Tiểu đơn vị Tiền-Ribosome',
    cargoEn: 'NES proteins & Pre-40S/Pre-60S subunits',
    receptorVi: 'Exportin (CRM1/XPO1) + Ran-GTP đồng liên kết',
    receptorEn: 'Exportin (CRM1/XPO1) + obligate Ran-GTP',
    nupsVi: 'Giỏ nhân Tpr/Nup153 → Lưới FG-Nup → RanGAP1',
    nupsEn: 'Nuclear basket → FG-Nup mesh → Cytoplasmic RanGAP1',
    directionLabelVi: 'Một chiều: Nhân → Bào tương',
    directionLabelEn: 'Unidirectional: Nucleus → Cytosol',
    kineticsNoteVi: '*Minh họa: tách phức hệ ngay tại sợi bào tương nhờ RanGAP thủy phân Ran-GTP.',
    kineticsNoteEn: '*Illustrative kinetics: RanGAP-triggered GTP hydrolysis disassembles export complex at cytosol exit.',
  },
  {
    id: 'rna_export',
    code: 'D',
    titleVi: 'Module D: Xuất khẩu RNA / RNP',
    titleEn: 'Module D: RNA / RNP Export',
    cargoVi: 'mRNA trưởng thành đóng gói mRNP (5′ cap + poly-A)',
    cargoEn: 'Processed mRNP complex (spliced mRNA + EJC)',
    receptorVi: 'NXF1/NXT1 (TREX) + Helicase Dbp5 tại cửa ra',
    receptorEn: 'NXF1/NXT1 dimer + cytosolic Dbp5 ATP-helicase',
    nupsVi: 'Giỏ nhân (kiểm soát chất lượng) → FG-Nup → Nup214/Dbp5',
    nupsEn: 'Nuclear basket QC → FG-Nup mesh → Nup214/Gle1/Dbp5',
    directionLabelVi: 'Một chiều: Nhân → Bào tương (Phụ thuộc ATP-Dbp5)',
    directionLabelEn: 'Unidirectional: Nucleus → Cytosol (ATP-Dbp5)',
    kineticsNoteVi: '*Minh họa: phần lớn mRNA dùng NXF1/NXT1 + Dbp5 (không dùng Ran-GTP trực tiếp như CRM1).',
    kineticsNoteEn: '*Illustrative kinetics: bulk mRNA relies on NXF1/NXT1 & cytoplasmic Dbp5 ATP remodeling rather than Ran-GTP.',
  },
];

export interface ChromatinDrillLevelSpec {
  level: ChromatinDrillLevel;
  structureId: string;
  scaleLabel: string;
  titleVi: string;
  titleEn: string;
  shortLabelVi: string;
  shortLabelEn: string;
  summaryVi: string;
  summaryEn: string;
  pdbIds?: string[];
  confidence: DataConfidenceLevel;
}

export const CHROMATIN_7_LEVELS: ChromatinDrillLevelSpec[] = [
  {
    level: 1,
    structureId: 'chrom_dna_helix',
    scaleLabel: '~2 nm · B-dsDNA',
    titleVi: '1. Chuỗi xoắn kép DNA (DNA Double Helix)',
    titleEn: '1. DNA Double Helix (~2 nm)',
    shortLabelVi: '1. DNA Xoắn kép',
    shortLabelEn: '1. DNA Helix',
    summaryVi:
      'Hai mạch polynucleotide ngược chiều (5’→3’ và 3’→5’) bắt cặp bổ sung A–T (2 liên kết H) và G–C (3 liên kết H), tạo rãnh lớn và rãnh nhỏ để protein bám nhận diện.',
    summaryEn:
      'Antiparallel B-form dsDNA (~2 nm wide) with complementary A=T and G≡C base pairing, forming major and minor grooves for sequence-specific recognition.',
    pdbIds: ['1KX5'],
    confidence: 'measured',
  },
  {
    level: 2,
    structureId: 'chrom_histone_core',
    scaleLabel: '~11–15 kDa / chuỗi',
    titleVi: '2. Các protein Histone lõi (H2A, H2B, H3, H4)',
    titleEn: '2. Core Histone Proteins (H2A, H2B, H3, H4)',
    shortLabelVi: '2. Histone Lõi',
    shortLabelEn: '2. Core Histones',
    summaryVi:
      'Bốn loại protein nhỏ giàu amino acid kiềm dương tính (Lysine, Arginine) giúp trung hòa và liên kết tĩnh điện bền vững với khung đường-phosphate tích điện âm của DNA.',
    summaryEn:
      'Four small, positively charged (Lys/Arg-rich) core histones—H2A, H2B, H3, H4—that electrostatically neutralize and fold the negatively charged DNA backbone.',
    pdbIds: ['1KX5', '1AOI'],
    confidence: 'measured',
  },
  {
    level: 3,
    structureId: 'chrom_histone_octamer',
    scaleLabel: '~108 kDa · 8 tiểu phần',
    titleVi: '3. Lõi Tám Histone (Histone Octamer)',
    titleEn: '3. Histone Octamer (2× H2A, H2B, H3, H4)',
    shortLabelVi: '3. Lõi Octamer',
    shortLabelEn: '3. Octamer',
    summaryVi:
      'Gồm 2 bản sao của mỗi loại (tetramer (H3–H4)₂ ở trung tâm kết hợp hai dimer H2A–H2B hai bên) tạo lõi hình đĩa trụ đường kính ~6.5 nm cùng các đuôi N-terminal thò ra ngoài.',
    summaryEn:
      'Symmetric 8-subunit protein spool built from a central (H3–H4)₂ tetramer flanked by two H2A–H2B dimers, exposing flexible N-terminal histone tails.',
    pdbIds: ['1KX5', '1AOI'],
    confidence: 'measured',
  },
  {
    level: 4,
    structureId: 'chrom_nucleosome',
    scaleLabel: '~11 nm · ~147 bp',
    titleVi: '4. Hạt lõi Nucleosome (~147 bp quấn ~1.65 vòng)',
    titleEn: '4. Nucleosome Core Particle (~147 bp · 1.65 turns)',
    shortLabelVi: '4. Nucleosome',
    shortLabelEn: '4. Nucleosome',
    summaryVi:
      'Đơn vị đóng gói cơ bản nhất: khoảng ~147 cặp base DNA quấn ~1.65 vòng xoắn trái quanh lõi tám histone, làm rút ngắn chiều dài DNA khoảng 6–7 lần.',
    summaryEn:
      'Fundamental chromatin repeating unit: ~147 bp of dsDNA wrapped ~1.65 left-handed superhelical turns around the histone octamer core.',
    pdbIds: ['1KX5', '1AOI'],
    confidence: 'measured',
  },
  {
    level: 5,
    structureId: 'chrom_linker_h1',
    scaleLabel: '+20–80 bp · Histone H1',
    titleVi: '5. DNA Cầu nối & Histone H1 (Chromatosome)',
    titleEn: '5. Linker DNA & Linker Histone H1',
    shortLabelVi: '5. Linker & H1',
    shortLabelEn: '5. Linker + H1',
    summaryVi:
      'Đoạn DNA cầu nối (~20–80 bp) nối các nucleosome; khi Histone H1 gắn tại điểm vào/ra (~166 bp bảo vệ tạo chromatosome), góc DNA khép lại để thúc đẩy cuộn xoắn chặt hơn.',
    summaryEn:
      'Linker DNA spans adjacent nucleosome cores; Histone H1 locks the DNA entry/exit dyad to form the chromatosome and stabilize higher-order folding.',
    pdbIds: ['4QLC', '5NL0'],
    confidence: 'measured',
  },
  {
    level: 6,
    structureId: 'chrom_euchromatin',
    scaleLabel: '~5–24 nm · Động học',
    titleVi: '6. Sợi Chất nhiễm sắc (~5–24 nm Động): Nguyên nhiễm sắc vs. Dị nhiễm sắc',
    titleEn: '6. Heterogeneous Chromatin Fibers (~5–24 nm): Euchromatin vs. Heterochromatin',
    shortLabelVi: '6. Sợi Nhiễm sắc',
    shortLabelEn: '6. Chromatin Fibers',
    summaryVi:
      'Trong nhân sống (Ou et al., Science 2017), chất nhiễm sắc tồn tại dưới dạng chuỗi nucleosome linh hoạt đường kính ~5–24 nm xếp thành cụm mật độ khác nhau—KHÔNG phải ống xoắn 30 nm cứng nhắc đồng nhất: Nguyên nhiễm sắc thoáng mở vs. Dị nhiễm sắc nén chặt.',
    summaryEn:
      'In living interphase nuclei (Ou et al., Science 2017), chromatin organizes into flexible, heterogeneous ~5–24 nm nucleosome chains and clutches—rather than a uniform rigid 30-nm solenoid: open euchromatin vs. condensed heterochromatin.',
    confidence: 'literature_derived',
  },
  {
    level: 7,
    structureId: 'nuc_chromatin_territories',
    scaleLabel: '~1–4 µm · Lãnh thổ NST',
    titleVi: '7. Miền & Lãnh thổ Nhiễm sắc thể trong Nhân',
    titleEn: '7. Nuclear Chromatin Domains & Chromosome Territories',
    shortLabelVi: '7. Miền trong Nhân',
    shortLabelEn: '7. Nuclear Domains',
    summaryVi:
      'Mỗi nhiễm sắc thể chiếm một vùng lãnh thổ riêng: dị nhiễm sắc (LADs) thường neo vào lá nhân ở rìa nhân, còn vùng gene hoạt động hướng vào khoang dịch nhân bên trong.',
    summaryEn:
      'Individual chromosomes occupy non-random territories: condensed heterochromatin anchors at the peripheral nuclear lamina while active euchromatin loops inward.',
    confidence: 'literature_derived',
  },
];

export interface HistoneModificationSpec {
  key: HistoneModificationKey;
  shortCode: string;
  labelVi: string;
  labelEn: string;
  effectVi: string;
  effectEn: string;
  contextNoteVi: string;
  contextNoteEn: string;
  color: string;
}

export const HISTONE_TAIL_MOD_SPECS: HistoneModificationSpec[] = [
  {
    key: 'acetylation',
    shortCode: 'Ac',
    labelVi: 'Acetyl hóa (Lysine-Ac)',
    labelEn: 'Acetylation (e.g., H3K9ac, H3K27ac)',
    effectVi: 'Trung hòa điện tích (+) đuôi histone → nới lỏng liên kết DNA → mở nguyên nhiễm sắc.',
    effectEn: 'Neutralizes positive Lysine charge, loosening DNA–histone contact toward open euchromatin.',
    contextNoteVi: 'Hoạt hóa bởi enzyme HAT (khử bởi HDAC); thường gắn với vùng promoter/enhancer đang bật phiên mã.',
    contextNoteEn: 'Added by HATs and removed by HDACs; strongly correlates with transcriptionally active promoters/enhancers.',
    color: '#10B981',
  },
  {
    key: 'methylation_active',
    shortCode: 'Me⁺',
    labelVi: 'Methyl hóa Hoạt hóa (H3K4me3)',
    labelEn: 'Activating Methylation (e.g., H3K4me3, H3K36me3)',
    effectVi: 'Thu hút phức hệ tái cấu trúc & RNA Pol II tới vùng khởi đầu phiên mã.',
    effectEn: 'Recruits chromatin remodelers and transcription initiation machinery to active promoters.',
    contextNoteVi: 'Lưu ý: Methyl hóa KHÔNG làm thay đổi điện tích trực tiếp và tác dụng phụ thuộc hoàn toàn vào vị trí Lysine.',
    contextNoteEn: 'Context-dependent: methylation does not neutralize charge directly; outcome depends strictly on residue position.',
    color: '#22D3EE',
  },
  {
    key: 'methylation_repressive',
    shortCode: 'Me⁻',
    labelVi: 'Methyl hóa Ức chế (H3K9me3 / H3K27me3)',
    labelEn: 'Repressive Methylation (e.g., H3K9me3, H3K27me3)',
    effectVi: 'Tuyển mộ protein HP1 / Polycomb nén chặt thành dị nhiễm sắc im lặng.',
    effectEn: 'Recruits HP1 or Polycomb readers to compact chromatin into transcriptionally silent heterochromatin.',
    contextNoteVi: 'H3K9me3 đặc trưng cho dị nhiễm sắc cấu trúc vùng rìa lá nhân; H3K27me3 đặc trưng cho dị nhiễm sắc tùy nghi.',
    contextNoteEn: 'H3K9me3 marks constitutive lamina-associated heterochromatin; H3K27me3 marks facultative Polycomb repression.',
    color: '#F43F5E',
  },
  {
    key: 'phosphorylation',
    shortCode: 'P',
    labelVi: 'Phosphoryl hóa (H3S10ph)',
    labelEn: 'Phosphorylation (e.g., H3S10ph / γ-H2AX)',
    effectVi: 'Bổ sung điện tích âm (−); đóng vai trò kép theo ngữ cảnh (sửa chữa DNA, đáp ứng phiên mã hoặc cô đặc phân bào).',
    effectEn: 'Adds negative phosphate charge with context-specific roles (damage signaling, transcription, or mitotic condensation).',
    contextNoteVi: 'γ-H2AX đánh dấu đứt gãy mạch kép DNA; H3S10ph vừa liên quan hoạt hóa tức thời vừa đánh dấu nhiễm sắc thể nguyên phân.',
    contextNoteEn: 'γ-H2AX flags double-strand DNA breaks, whereas H3S10ph participates in both stress transcription and mitotic condensation.',
    color: '#F59E0B',
  },
  {
    key: 'ubiquitination',
    shortCode: 'Ub',
    labelVi: 'Ubiquitin hóa (H2AK119ub / H2BK120ub)',
    labelEn: 'Ubiquitination (e.g., H2BK120ub vs. H2AK119ub)',
    effectVi: 'Gắn chuỗi protein ubiquitin (~76 aa) tạo rào cản không gian hoặc tín hiệu tuyển mộ phụ thuộc vị trí.',
    effectEn: 'Conjugates bulky 76-aa ubiquitin for steric regulation or reader recruitment—activating at H2BK120, repressive at H2AK119.',
    contextNoteVi: 'H2BK120ub hỗ trợ kéo dài phiên mã (cùng H3K4me3), trong khi H2AK119ub do PRC1 gắn để ức chế gene.',
    contextNoteEn: 'H2BK120ub promotes Pol II elongation, whereas Polycomb PRC1-mediated H2AK119ub reinforces gene silencing.',
    color: '#A78BFA',
  },
];

export const INDIVIDUAL_HISTONE_IDS = [
  'chrom_histone_h2a',
  'chrom_histone_h2b',
  'chrom_histone_h3',
  'chrom_histone_h4',
  'chrom_histone_h1',
] as const;

export const NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_VI =
  'Lưu ý Trình tự Lắp ráp Sinh học vs. Sư phạm: Trình tự 8 bước dưới đây được sắp xếp để dễ quan sát từ DNA → Lõi tám → H1. Thực tế trong tế bào (nhờ chaperone CAF-1/ASF1/NAP1), tetramer (H3–H4)₂ bám vào DNA trước tiên, sau đó hai dimer H2A–H2B mới gắn bổ sung tạo nucleosome hoàn chỉnh.';
export const NUCLEOSOME_EDUCATIONAL_ORDER_NOTE_EN =
  'Pedagogical vs. In-Vivo Assembly Note: These 8 stages follow a clear visual learning progression (DNA → Octamer → H1). In living cells, histone chaperones (ASF1/CAF-1/NAP1) first deposit the (H3–H4)₂ tetramer onto DNA before adding two flanking H2A–H2B dimers.';

export const CHROMATIN_FIBER_DISCLAIMER_VI =
  'Minh họa đa tỷ lệ (~5–24 nm động): Hiển thị chuỗi hạt nucleosome linh hoạt không đồng nhất trong nhân sống (tránh mô hình "sợi 30 nm cứng đồng nhất" chỉ gặp ở điều kiện ống nghiệm muối cao).';
export const CHROMATIN_FIBER_DISCLAIMER_EN =
  'Heterogeneous Interphase Chromatin (~5–24 nm): Models flexible, irregular nucleosome chains/clutches observed in situ (ChromEMT), rather than an idealized rigid 30-nm solenoid artifact.';

export interface NucleosomeBuilderStageSpec {
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  structureId: string;
  chromatinLevel: ChromatinDrillLevel;
  titleVi: string;
  titleEn: string;
  captionVi: string;
  captionEn: string;
}

export const NUCLEOSOME_BUILDER_8_STAGES: NucleosomeBuilderStageSpec[] = [
  {
    stage: 1,
    structureId: 'chrom_dna_helix',
    chromatinLevel: 1,
    titleVi: 'Bước 1 · Chuỗi xoắn kép B-DNA',
    titleEn: 'Stage 1 · B-dsDNA Double Helix',
    captionVi: 'Hai mạch đối song tích điện âm (−) với rãnh lớn (major) và rãnh nhỏ (minor) bất đối xứng, cặp base A=T / G≡C.',
    captionEn: 'Antiparallel negatively charged dsDNA showing asymmetric major/minor grooves and complementary A=T / G≡C rungs.',
  },
  {
    stage: 2,
    structureId: 'chrom_histone_core',
    chromatinLevel: 2,
    titleVi: 'Bước 2 · 4 Histone Lõi (H2A, H2B, H3, H4)',
    titleEn: 'Stage 2 · Core Histones (H2A, H2B, H3, H4)',
    captionVi: 'Bốn protein giàu Lysine/Arginine (+) với mô-đun gấp cuộn histone-fold. Có thể chọn/ẩn từng histone riêng lẻ.',
    captionEn: 'Four basic (+) Lys/Arg-rich core proteins bearing three-helix histone-fold domains. Toggle individual histones below.',
  },
  {
    stage: 3,
    structureId: 'chrom_histone_octamer',
    chromatinLevel: 3,
    titleVi: 'Bước 3 · Lõi Tám Histone Octamer',
    titleEn: 'Stage 3 · Assembled Histone Octamer',
    captionVi: '1 tetramer (H3–H4)₂ trung tâm kết hợp 2 dimer H2A–H2B tạo lõi hình đĩa trụ đường kính ~6.5 nm cùng các đuôi biểu sinh.',
    captionEn: 'Central (H3–H4)₂ tetramer flanked by two H2A–H2B dimers forming a ~6.5 nm spool with projecting N-terminal tails.',
  },
  {
    stage: 4,
    structureId: 'chrom_nucleosome',
    chromatinLevel: 4,
    titleVi: 'Bước 4 · Gắn & Uốn Tĩnh Điện DNA',
    titleEn: 'Stage 4 · Electrostatic DNA Docking',
    captionVi: 'Rãnh nhỏ giàu điện âm của DNA hút bám vào các gốc Arginine (+) dọc 14 điểm xoắn ốc trên bề mặt octamer.',
    captionEn: 'Negatively charged DNA phosphate backbone bends into 14 minor-groove arginine pockets on the octamer ramp.',
  },
  {
    stage: 5,
    structureId: 'chrom_nucleosome',
    chromatinLevel: 4,
    titleVi: 'Bước 5 · Hạt lõi Nucleosome (147 bp)',
    titleEn: 'Stage 5 · 147-bp Nucleosome Core Particle',
    captionVi: '147 cặp base DNA quấn ~1.65 vòng xoắn trái quanh lõi tám (PDB 1KX5). Bật "Tách DNA" để quan sát khoảng hở bề mặt.',
    captionEn: '147 bp of B-dsDNA wraps ~1.65 left-handed superhelical turns around the octamer (PDB 1KX5). Use "Separate DNA" to unwrap.',
  },
  {
    stage: 6,
    structureId: 'chrom_linker_h1',
    chromatinLevel: 5,
    titleVi: 'Bước 6 · DNA Cầu nối (~20–80 bp)',
    titleEn: 'Stage 6 · Linker DNA & Active Locus',
    captionVi: 'Đoạn DNA cầu nối kéo dài giữa các hạt lõi; đây là vùng thuận lợi cho nhân tố phiên mã và SWI/SNF tiếp cận.',
    captionEn: 'Variable ~20–80 bp linker DNA spans adjacent cores, exposing regulatory elements for transcription factor binding.',
  },
  {
    stage: 7,
    structureId: 'chrom_histone_h1',
    chromatinLevel: 5,
    titleVi: 'Bước 7 · Chromatosome + Histone H1',
    titleEn: 'Stage 7 · H1-Locked Chromatosome',
    captionVi: 'Histone H1 khóa tại trục đối xứng dyad, bảo vệ ~166 bp DNA và kéo khép góc hai nhánh DNA cầu nối (PDB 4QLC / 5NL0).',
    captionEn: 'Linker Histone H1 seals the DNA entry/exit dyad (~166 bp protected), stabilizing higher-order clustering (PDB 4QLC/5NL0).',
  },
  {
    stage: 8,
    structureId: 'chrom_euchromatin',
    chromatinLevel: 6,
    titleVi: 'Bước 8 · Miền Nhiễm sắc ~5–24 nm Động',
    titleEn: 'Stage 8 · Dynamic ~5–24 nm Chromatin Domains',
    captionVi: 'So sánh song song Nguyên nhiễm sắc mở (HAT Ac+) vs. Dị nhiễm sắc nén chặt (H1 + H3K9me3) & tác động SWI/SNF.',
    captionEn: 'Compare open acetylated euchromatin vs. H1/H3K9me3-compacted heterochromatin clutches and ATP-dependent remodeling.',
  },
];

export const CHROMATIN_ACTIVE_GENE_LOCI: Array<{
  symbol: string;
  labelVi: string;
  labelEn: string;
  compartmentNoteVi: string;
  compartmentNoteEn: string;
}> = [
  {
    symbol: 'RNAP2_ACTB',
    labelVi: 'ACTB · Vùng Nguyên nhiễm sắc Hoạt động',
    labelEn: 'ACTB · Active Interior Euchromatin Locus',
    compartmentNoteVi: 'Đánh dấu vùng promoter H3K4me3/H3K27ac mở hoàn toàn trong dịch nhân.',
    compartmentNoteEn: 'Marks an open H3K4me3/H3K27ac-enriched Pol II gene locus.',
  },
  {
    symbol: 'rDNA_NOR',
    labelVi: '45S rDNA (NOR · Hạch nhân FC)',
    labelEn: '45S rDNA Repeat (Nucleolar NOR)',
    compartmentNoteVi: 'Vùng tổ chức hạch nhân (NOR) được RNA Pol I phiên mã mạnh.',
    compartmentNoteEn: 'Nucleolar Organizer Region transcribed at high density by RNA Pol I.',
  },
  {
    symbol: 'lacZ_frag',
    labelVi: 'lacZ_frag (Đối chiếu Genome Explorer)',
    labelEn: 'lacZ_frag (Genome Explorer Sequence Link)',
    compartmentNoteVi: 'Liên kết tới trình tự B-DNA đối chiếu trong Genome Explorer để soi cặp base & liên kết H.',
    compartmentNoteEn: 'Links directly to the reference dsDNA nucleotide & H-bond viewer in Genome Explorer.',
  },
];

export const REMODELING_ACTION_SPECS: Array<{
  id: 'none' | 'slide' | 'reposition' | 'evict';
  labelVi: string;
  labelEn: string;
  mechanismVi: string;
  mechanismEn: string;
}> = [
  {
    id: 'none',
    labelVi: 'Tĩnh (Không đẩy)',
    labelEn: 'Baseline (Static)',
    mechanismVi: 'Giữ nguyên vị trí hạt nucleosome hiện tại.',
    mechanismEn: 'Maintains current equilibrium nucleosome spacing.',
  },
  {
    id: 'slide',
    labelVi: 'Trượt Octamer (ISWI/SWI)',
    labelEn: 'Slide Octamer (ATP)',
    mechanismVi: 'Phức hệ tái cấu trúc thủy phân ATP trượt hạt lõi sang bên ~40 bp để hở hộp TATA.',
    mechanismEn: 'ATP-driven translocase slides core octamer laterally, exposing flanking promoter sequence.',
  },
  {
    id: 'reposition',
    labelVi: 'Định vị lại Pha xoắn',
    labelEn: 'Reposition / Phase',
    mechanismVi: 'Sắp xếp đều khoảng cách các hạt nucleosome (phasing) quanh điểm khởi đầu phiên mã TSS.',
    mechanismEn: 'Re-phases nucleosome spacing symmetrically around the Transcription Start Site.',
  },
  {
    id: 'evict',
    labelVi: 'Tháo rời Octamer (NFR)',
    labelEn: 'Evict Core → NFR',
    mechanismVi: 'Phức hệ SWI/SNF + chaperone tháo rời hoàn toàn lõi histone tạo vùng trống nucleosome (NFR) tối đa.',
    mechanismEn: 'SWI/SNF evicts the histone octamer, creating an open Nucleosome-Free Region (NFR).',
  },
];

export const NUCLEOLUS_P4_COMPONENT_IDS = [
  'nucleolus_fc',
  'nucleolus_rdna_pol1',
  'nucleolus_dfc',
  'nucleolus_5s_rrna_pol3',
  'nucleolus_gc',
  'nucleolus_pre40s',
  'nucleolus_pre60s',
] as const;

export const NUCLEOLUS_SPECIES_VARIABILITY_NOTE_VI =
  'Lưu ý Tổ chức Hạch nhân & 5S rRNA: Hạch nhân KHÔNG có màng bọc; số vùng NOR thay đổi theo loài (ví dụ 5 cặp NST tâm đầu ở người vs. 2 vùng NOR ở Arabidopsis). Riêng 5S rRNA do RNA Polymerase III phiên mã NGOÀI hạch nhân rồi mới nhập vào Vùng hạt (GC) để lắp ráp tiền-60S.';
export const NUCLEOLUS_SPECIES_VARIABILITY_NOTE_EN =
  'Nucleolar Biology Note: Non-membrane-bound condensate whose NOR cluster count varies across species (e.g., 5 acrocentric pairs in humans vs. 2 NORs in Arabidopsis). Crucially, 5S rRNA is transcribed by RNA Pol III OUTSIDE the Fibrillar Center in nucleoplasm before entering the Granular Component (GC).';

export const NUCLEAR_FOCUS_SCENES: Array<{
  id: NuclearFocusSceneId;
  labelVi: string;
  labelEn: string;
  structureId: string;
}> = [
  { id: 'overview', labelVi: 'Tổng thể Nhân', labelEn: 'Nucleus Overview', structureId: 'nucleus' },
  { id: 'nuclear_envelope', labelVi: 'Vỏ & Khoang quanh nhân', labelEn: 'Nuclear Envelope', structureId: 'nuc_envelope' },
  { id: 'npc_complex', labelVi: 'Lỗ màng nhân (NPC)', labelEn: 'Nuclear Pore (NPC)', structureId: 'nuc_pores' },
  { id: 'nuclear_lamina', labelVi: 'Lá nhân sợi (Lamina)', labelEn: 'Nuclear Lamina', structureId: 'nuc_lamina' },
  { id: 'chromatin_nucleosome', labelVi: 'Chất nhiễm sắc · DNA', labelEn: 'Chromatin & DNA', structureId: 'nuc_chromatin' },
  { id: 'nucleolus_tripartite', labelVi: 'Hạch nhân (FC/DFC/GC)', labelEn: 'Nucleolus', structureId: 'nuc_nucleolus' },
  { id: 'nuclear_bodies', labelVi: 'Thể nhân & Dịch nhân', labelEn: 'Nuclear Bodies', structureId: 'nuc_nucleoplasm' },
  { id: 'replication_repair', labelVi: 'Nhân đôi & Sửa DNA (P6)', labelEn: 'Replication & Repair (P6)', structureId: 'dna_mcm_cmg_helicase' },
  { id: 'transcription_rna', labelVi: 'Phiên mã & Cắt nối (P7)', labelEn: 'Transcription & RNA (P7)', structureId: 'tx_pol_ii_holoenzyme' },
  { id: 'cell_cycle_dynamics', labelVi: 'Chu kỳ & Phân bào (P8)', labelEn: 'Cell Cycle & Mitosis (P8)', structureId: 'dyn_mitotic_chromatid_pair' },
];

export interface P5PathwayStepSpec {
  id: string;
  flowId: Exclude<P5PathwayFlowId, 'all'>;
  stepOrder: number;
  titleVi: string;
  titleEn: string;
  compartmentVi: string;
  compartmentEn: string;
  machineryVi: string;
  machineryEn: string;
  structureId: string;
  focusScene: NuclearFocusSceneId;
  suggestedActivity?: CellularActivityId;
  defaultCargo?: P5TrackableCargoId;
}

export interface P5TrackableCargoSpec {
  id: P5TrackableCargoId;
  labelVi: string;
  labelEn: string;
  routeSummaryVi: string;
  routeSummaryEn: string;
  colorHex: string;
  focusSceneHint: NuclearFocusSceneId;
}

export const P5_MRNA_VS_RRNA_DISTINCTION_NOTE_VI =
  'Tách bạch hai luồng biểu hiện: (A) Sinh tổng hợp mRNA chạy tại nguyên nhiễm sắc (RNA Pol II) → Nuclear Speckles → xuất nhân qua NXF1/Dbp5 tới Ribosome; (B) Sinh tổng hợp rRNA/Tiểu phần Ribosome tại Hạch nhân (Pol I ở FC + Pol III 5S ngoài hạch nhân) → nhập R-protein (Importin) → xuất tách rời Pre-40S/Pre-60S (CRM1/Ran-GTP).';

export const P5_MRNA_VS_RRNA_DISTINCTION_NOTE_EN =
  'Two separated nuclear pathways: (A) mRNA Biogenesis runs at active euchromatin (RNA Pol II) → Nuclear Speckles splicing → NXF1/Dbp5 NPC export to cytosolic translation; (B) rRNA & Subunit Biogenesis combines Nucleolar Pol I (18S/5.8S/28S) + Extranucleolar Pol III (5S) + imported R-proteins → separate CRM1/Ran-GTP export of Pre-40S & Pre-60S.';

export const P5_TRACKABLE_CARGO_OPTIONS: P5TrackableCargoSpec[] = [
  {
    id: 'none',
    labelVi: 'Tắt theo dõi',
    labelEn: 'Tracking Off',
    routeSummaryVi: 'Hiển thị cấu trúc nền không đánh dấu hạt theo dõi đơn lẻ.',
    routeSummaryEn: 'Baseline structural view without an isolated cargo beacon.',
    colorHex: '#64748B',
    focusSceneHint: 'overview',
  },
  {
    id: 'mrna',
    labelVi: 'mRNA / mRNP (NXF1)',
    labelEn: 'mRNA / mRNP (NXF1)',
    routeSummaryVi: 'Euchromatin (Pol II) → Nuclear Speckles → Lỗ nhân (NXF1/Dbp5) → Bào tương.',
    routeSummaryEn: 'Euchromatin (Pol II) → Nuclear Speckles splicing → NPC (NXF1/Dbp5) → Cytosol.',
    colorHex: '#10B981',
    focusSceneHint: 'overview',
  },
  {
    id: 'nls_cargo',
    labelVi: 'Protein NLS / R-Protein',
    labelEn: 'NLS Protein / R-Protein',
    routeSummaryVi: 'Bào tương → Nhập qua kênh NPC (Importin + Ran-GTP) → Dịch nhân / GC.',
    routeSummaryEn: 'Cytosol → NPC Importin + Ran-GTP release → Nucleoplasm / GC assembly.',
    colorHex: '#F472B6',
    focusSceneHint: 'npc_complex',
  },
  {
    id: 'pre40s',
    labelVi: 'Tiền tiểu phần Pre-40S',
    labelEn: 'Pre-40S Subunit',
    routeSummaryVi: 'FC (18S rRNA) → DFC → GC → Xuất nhân độc lập qua NPC (CRM1/Ran-GTP).',
    routeSummaryEn: 'FC (18S rRNA) → DFC → GC → Independent CRM1/Ran-GTP NPC export → 80S Cytosol.',
    colorHex: '#22D3EE',
    focusSceneHint: 'nucleolus_tripartite',
  },
  {
    id: 'pre60s',
    labelVi: 'Tiền tiểu phần Pre-60S',
    labelEn: 'Pre-60S Subunit',
    routeSummaryVi: 'FC (28S/5.8S) + Pol III (5S) → DFC → GC → Xuất nhân độc lập qua NPC.',
    routeSummaryEn: 'FC (28S/5.8S) + Pol III (5S) → DFC → GC → Independent CRM1/Ran-GTP NPC export.',
    colorHex: '#F59E0B',
    focusSceneHint: 'nucleolus_tripartite',
  },
];

export const P5_INTEGRATED_PATHWAY_FLOWS: Record<
  Exclude<P5PathwayFlowId, 'all'>,
  {
    id: Exclude<P5PathwayFlowId, 'all'>;
    titleVi: string;
    titleEn: string;
    subtitleVi: string;
    subtitleEn: string;
    steps: P5PathwayStepSpec[];
  }
> = {
  mrna_biogenesis: {
    id: 'mrna_biogenesis',
    titleVi: 'Luồng A · Sinh tổng hợp & Xuất khẩu mRNA',
    titleEn: 'Flow A · mRNA Biogenesis & NPC Export',
    subtitleVi: 'Phiên mã mã hóa protein → Cắt nối → Xuất khẩu NXF1/NXT1 + Dbp5 → Dịch mã bào tương',
    subtitleEn: 'Pol II euchromatin transcription → Speckle splicing → NXF1/Dbp5 NPC export → Cytosolic 80S',
    steps: [
      {
        id: 'p5_mrna_1_locus',
        flowId: 'mrna_biogenesis',
        stepOrder: 1,
        titleVi: '1. Nguyên nhiễm sắc mở (~5–24 nm)',
        titleEn: '1. Open Euchromatin Locus',
        compartmentVi: 'Dịch nhân trung tâm',
        compartmentEn: 'Interior Nucleoplasm',
        machineryVi: 'RNA Pol II · Acetylation (Ac+) · Tháo H1/SWI-SNF',
        machineryEn: 'RNA Pol II · HAT Acetylation · NFR Clearance',
        structureId: 'chrom_euchromatin',
        focusScene: 'chromatin_nucleosome',
        suggestedActivity: 'chromatin_remodeling',
        defaultCargo: 'mrna',
      },
      {
        id: 'p5_mrna_2_speckles',
        flowId: 'mrna_biogenesis',
        stepOrder: 2,
        titleVi: '2. Cắt nối tại Thể đốm nhân',
        titleEn: '2. Speckle Co-Splicing',
        compartmentVi: 'Vùng quanh thể đốm nhân',
        compartmentEn: 'Nuclear Speckles',
        machineryVi: 'Spliceosome (snRNP) · Gắn mũ 5′ · Đuôi Poly-A',
        machineryEn: 'Spliceosome · 5′ Cap · Exon Junction Complex',
        structureId: 'nuc_body_speckles',
        focusScene: 'nuclear_bodies',
        suggestedActivity: 'gene_expression',
        defaultCargo: 'mrna',
      },
      {
        id: 'p5_mrna_3_npc',
        flowId: 'mrna_biogenesis',
        stepOrder: 3,
        titleVi: '3. Xuất mRNP qua Lỗ nhân',
        titleEn: '3. NXF1/Dbp5 NPC Export',
        compartmentVi: 'Kênh trung tâm NPC',
        compartmentEn: 'NPC Channel & Basket',
        machineryVi: 'NXF1–NXT1 + Dbp5 (ATP) — Tách biệt khỏi CRM1',
        machineryEn: 'NXF1–NXT1 + Dbp5 ATP-remodeling (Ran-independent)',
        structureId: 'npc_central_channel',
        focusScene: 'npc_complex',
        suggestedActivity: 'nuclear_transport',
        defaultCargo: 'mrna',
      },
      {
        id: 'p5_mrna_4_cytosol',
        flowId: 'mrna_biogenesis',
        stepOrder: 4,
        titleVi: '4. Đến Ribosome Bào tương',
        titleEn: '4. Cytosolic Translation Target',
        compartmentVi: 'Bào tương / RER',
        compartmentEn: 'Cytosol / Rough ER',
        machineryVi: 'Ribosome 80S đọc mã mRNA (tách biệt khỏi sinh tạo tiểu phần)',
        machineryEn: 'Cytosolic 80S ribosome decoding (distinct from nucleolar assembly)',
        structureId: 'ribosomes',
        focusScene: 'overview',
        suggestedActivity: 'gene_expression',
        defaultCargo: 'mrna',
      },
    ],
  },
  rrna_biogenesis: {
    id: 'rrna_biogenesis',
    titleVi: 'Luồng B · Sinh tổng hợp rRNA & Tiểu phần Ribosome',
    titleEn: 'Flow B · rRNA & Ribosome Subunit Biogenesis',
    subtitleVi: 'Pol I (FC) + Pol III 5S (ngoài hạch nhân) → DFC → Nhập R-Protein → Xuất rời Pre-40S/60S',
    subtitleEn: 'Pol I (FC) + Extranucleolar Pol III (5S) → DFC → R-Protein import → Independent Pre-40S/60S export',
    steps: [
      {
        id: 'p5_rrna_1_pol1',
        flowId: 'rrna_biogenesis',
        stepOrder: 1,
        titleVi: '1. FC · RNA Pol I phiên mã 45S',
        titleEn: '1. FC · Pol I 45S rDNA',
        compartmentVi: 'Trung tâm Sợi (FC)',
        compartmentEn: 'Fibrillar Center (FC)',
        machineryVi: 'RNA Pol I (PDB 8A43) → 18S, 5.8S, 28S rRNA',
        machineryEn: 'RNA Pol I (PDB 8A43) → 18S, 5.8S, 28S precursor',
        structureId: 'nucleolus_rdna_pol1',
        focusScene: 'nucleolus_tripartite',
        suggestedActivity: 'ribosome_biogenesis',
        defaultCargo: 'pre40s',
      },
      {
        id: 'p5_rrna_2_pol3_dfc',
        flowId: 'rrna_biogenesis',
        stepOrder: 2,
        titleVi: '2. DFC + 5S rRNA (Pol III ngoài FC)',
        titleEn: '2. DFC + Extranucleolar Pol III 5S',
        compartmentVi: 'DFC & Dịch nhân ngoài FC',
        compartmentEn: 'DFC & Nucleoplasm (5S)',
        machineryVi: 'snoRNP cắt chế biến · Pol III phiên mã 5S rRNA ngoài hạch nhân',
        machineryEn: 'snoRNP cleavage · RNA Pol III transcribes 5S rRNA OUTSIDE FC',
        structureId: 'nucleolus_5s_rrna_pol3',
        focusScene: 'nucleolus_tripartite',
        suggestedActivity: 'ribosome_biogenesis',
        defaultCargo: 'pre60s',
      },
      {
        id: 'p5_rrna_3_import',
        flowId: 'rrna_biogenesis',
        stepOrder: 3,
        titleVi: '3. Nhập nhân Protein Ribosome',
        titleEn: '3. R-Protein NPC Import',
        compartmentVi: 'Bào tương → NPC → GC',
        compartmentEn: 'Cytosol → NPC → GC',
        machineryVi: 'Importin + Ran-GTP đưa L/S R-proteins vào hạt nhân',
        machineryEn: 'Importin + Ran-GTP nuclear import of cytosolic R-proteins',
        structureId: 'npc_ran_transport_complex',
        focusScene: 'npc_complex',
        suggestedActivity: 'nuclear_transport',
        defaultCargo: 'nls_cargo',
      },
      {
        id: 'p5_rrna_4_gc_subunits',
        flowId: 'rrna_biogenesis',
        stepOrder: 4,
        titleVi: '4. GC · Lắp ráp Pre-40S & Pre-60S',
        titleEn: '4. GC · Pre-40S & Pre-60S Assembly',
        compartmentVi: 'Vùng Hạt (GC)',
        compartmentEn: 'Granular Component (GC)',
        machineryVi: 'Pre-40S (18S) và Pre-60S (28S+5.8S+5S) chín tách biệt',
        machineryEn: 'Pre-40S (18S) & Pre-60S (28S+5.8S+5S) mature in GC',
        structureId: 'nucleolus_pre60s',
        focusScene: 'nucleolus_tripartite',
        suggestedActivity: 'ribosome_biogenesis',
        defaultCargo: 'pre60s',
      },
      {
        id: 'p5_rrna_5_export',
        flowId: 'rrna_biogenesis',
        stepOrder: 5,
        titleVi: '5. Xuất tách rời qua NPC (CRM1)',
        titleEn: '5. Independent NPC Export → 80S',
        compartmentVi: 'NPC → Bào tương 80S',
        compartmentEn: 'NPC → Cytosol 80S',
        machineryVi: 'CRM1/Ran-GTP xuất riêng Pre-40S trước, Pre-60S sau',
        machineryEn: 'CRM1/Ran-GTP exports Pre-40S & Pre-60S independently',
        structureId: 'nucleolus_pre40s',
        focusScene: 'nucleolus_tripartite',
        suggestedActivity: 'ribosome_biogenesis',
        defaultCargo: 'pre40s',
      },
    ],
  },
};

export const U1_NUCLEAR_NODES: Record<string, EukaryoticStructureNode> = {
  // Enriched top-level Nucleus & immediate Level-3 sub-structures
  nucleus: {
    structureId: 'nucleus',
    parentId: null,
    childIds: [
      'nuc_envelope',
      'nuc_pores',
      'nuc_lamina',
      'nuc_chromatin',
      'nuc_nucleolus',
      'nuc_nucleoplasm',
      'dyn_animal_spindle_centrosome',
      'dyn_plant_phragmoplast_poles',
      'dyn_daughter_nuclei_reassembly',
    ],
    level: 2,
    structureType: 'nucleus_component',
    treeGroup: 'genetic',
    nameVi: 'Nhân tế bào (Eukaryotic Nucleus)',
    nameEn: 'Nucleus (Multiscale Ultrastructure)',
    compositionVi:
      'Màng nhân kép (màng ngoài nối tiếp RER, màng trong gắn lá nhân sợi), phức hệ lỗ màng nhân (NPC), chất nhiễm sắc (DNA + Histone), nhân con 3 vùng (FC/DFC/GC) và dịch nhân chứa các thể nhân.',
    compositionEn:
      'Double nuclear envelope (ONM continuous with Rough ER, INM anchored to fibrous nuclear lamina), 8-fold NPC channels, linear DNA–histone chromatin, tripartite nucleolus, and nuclear bodies in nucleoplasm.',
    geometryVi:
      'Khoang di truyền nổi bật nhất (~5–10 µm): nằm trung tâm ở tế bào động vật; ở tế bào thực vật trưởng thành thường bị không bào trung tâm ép sát vùng ngoại vi.',
    geometryEn:
      'Prominent ~5–10 µm organelle: centrally positioned in animal cells and pushed peripherally by turgor pressure of the central vacuole in mature plant cells.',
    biologicalFunctionVi:
      'Bảo vệ DNA mạch thẳng, nhân đôi DNA, phiên mã, chế biến mRNA (cắt intron/nối exon), tổ chức biểu sinh chất nhiễm sắc và lắp ráp tiền-ribosome tại nhân con.',
    biologicalFunctionEn:
      'Safeguards linear chromosomes, executes DNA replication and transcription, splices pre-mRNA, regulates chromatin accessibility, and assembles pre-ribosomal subunits.',
    locationVi: 'Trung tâm tế bào động vật; ngoại vi sát thành ở tế bào thực vật trưởng thành.',
    locationEn: 'Central region in animal cells; peripheral cytoplasm displaced by the central vacuole in plants.',
    scaleVi: 'Đường kính ~5–10 µm (tham chiếu SGK & kính hiển vi).',
    scaleEn: 'Diameter ~5–10 µm (Textbook & microscopy reference).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    multiscaleDepthLabel: 'Level 1 Organelle',
    nuclearFocusTarget: 'overview',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: [
      'gene_expression',
      'nuclear_transport',
      'chromatin_remodeling',
      'ribosome_biogenesis',
      'dna_replication_repair',
      'transcription_rna_processing',
      'nuclear_cell_cycle',
      'cell_signaling',
    ],
    relatedStructureIds: ['rough_er', 'ribosomes', 'cytoskeleton'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi:
      'Kiến trúc nhân phân cấp rõ rệt từ Vỏ nhân → Lỗ màng nhân (PDB 7R5K) → Lá nhân (Lamin động vật vs NMCP thực vật) → Nucleosome 147 bp (PDB 1KX5) → Hạch nhân FC/DFC/GC.',
    advancedNotesEn:
      'Multiscale nuclear architecture bridges envelope/ER continuity, 8-fold NPCs (PDB 7R5K), fibrous lamina networks, 147-bp nucleosomes (PDB 1KX5), and tripartite nucleolar zones.',
    validationStatus: 'verified',
    supportsLevel2Detail: true,
    plantSpecificNoteVi:
      'Hồ sơ Thực vật: Nhân lệch rìa do không bào trung tâm và KHÔNG chứa Lamin A/C/B1/B2 động vật (thay bằng protein tương đồng chức năng NMCP/CRWN).',
    plantSpecificNoteEn:
      'Plant Profile: Peripheral nucleus displaced by the central vacuole; lacks animal Lamin A/C/B1/B2 (functional lamina-like analogs include NMCP/CRWN proteins).',
  },

  nuc_envelope: {
    structureId: 'nuc_envelope',
    parentId: 'nucleus',
    childIds: ['nuc_outer_membrane', 'nuc_inner_membrane', 'nuc_perinuclear_space', 'nuc_onm_er_continuity', 'nuc_linc_complex'],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Vỏ / Màng nhân kép (Nuclear Envelope)',
    nameEn: 'Nuclear Envelope (ONM · Perinuclear Space · INM)',
    compositionVi: 'Hai lớp màng phospholipid kép đồng tâm tách biệt bởi khoảng quanh nhân (~20–40 nm), thông trực tiếp với lưới nội chất hạt và xuyên thủng bởi lỗ màng nhân.',
    compositionEn: 'Two concentric lipid bilayers separated by a ~20–40 nm perinuclear space, continuous with Rough ER membranes and pierced by NPCs.',
    geometryVi: 'Vỏ kép bao bọc toàn bộ khoang nhân với cầu nối màng thông sang lòng RER.',
    geometryEn: 'Concentric double-bilayer shell with direct ER lumen continuity and pore junctions.',
    biologicalFunctionVi: 'Phân tách vật lý phiên mã nhân và dịch mã bào tương; neo giữ khung xương tế bào thông qua phức hệ LINC.',
    biologicalFunctionEn: 'Physically partitions nuclear transcription/splicing from cytoplasmic translation and couples nuclear mechanics to the cytoskeleton.',
    locationVi: 'Ranh giới ngoài cùng bao bọc nhân tế bào.',
    locationEn: 'Outer boundary enclosing the nuclear compartment.',
    scaleVi: 'Khoảng quanh nhân ~20–40 nm; dày mỗi màng ~7–8 nm.',
    scaleEn: 'Perinuclear space ~20–40 nm; each lipid bilayer ~7–8 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    multiscaleDepthLabel: 'Level 2 Subcellular',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['nuc_outer_membrane', 'nuc_inner_membrane', 'nuc_pores', 'rough_er'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Chế độ cắt lớp và tách lớp cho phép tách riêng ONM, khoang quanh nhân, INM và lá nhân sợi nằm kề bên dưới.',
    advancedNotesEn: 'Cross-section and exploded controls separate ONM, perinuclear lumen, INM, and the subjacent fibrous nuclear lamina.',
    validationStatus: 'verified',
  },

  nuc_outer_membrane: {
    structureId: 'nuc_outer_membrane',
    parentId: 'nuc_envelope',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Màng nhân ngoài (Outer Nuclear Membrane · ONM)',
    nameEn: 'Outer Nuclear Membrane (ONM)',
    compositionVi: 'Lớp kép phospholipid mặt ngoài đính ribosome 80S và protein KASH của phức hệ LINC.',
    compositionEn: 'Outer phospholipid bilayer studded with cytosolic 80S ribosomes and KASH-domain LINC anchors.',
    geometryVi: 'Mặt vỏ ngoài liên thông trực tiếp với hệ thống túi dẹt lưới nội chất hạt (RER).',
    geometryEn: 'Outer bilayer sheet merging directly into Rough ER cisternal membranes.',
    biologicalFunctionVi: 'Nối thông khoang quanh nhân với lòng RER và liên kết cơ học giữa nhân với bộ khung tế bào.',
    biologicalFunctionEn: 'Maintains biochemical continuity with Rough ER and connects the nucleus to cytoskeletal filaments.',
    locationVi: 'Mặt tiếp xúc tế bào chất của vỏ nhân.',
    locationEn: 'Cytoplasm-facing outer leaflet of the nuclear envelope.',
    scaleVi: 'Độ dày màng ~7–8 nm.',
    scaleEn: 'Bilayer thickness ~7–8 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['gene_expression'],
    relatedStructureIds: ['rough_er', 'nuc_onm_er_continuity', 'nuc_linc_complex'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Thành phần lipid và protein trên ONM gần tương đồng với màng RER do sự khuếch tán màng liên tục.',
    advancedNotesEn: 'ONM lipid and proteome closely resemble Rough ER due to continuous lateral membrane diffusion.',
    validationStatus: 'verified',
  },

  nuc_inner_membrane: {
    structureId: 'nuc_inner_membrane',
    parentId: 'nuc_envelope',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Màng nhân trong (Inner Nuclear Membrane · INM)',
    nameEn: 'Inner Nuclear Membrane (INM)',
    compositionVi: 'Lớp kép phospholipid chứa tập hợp protein xuyên màng chuyên biệt (SUN, Emerin, LBR, LAP2 ở động vật) neo vào lá nhân.',
    compositionEn: 'Specialized phospholipid bilayer enriched in integral INM proteins (SUN, Emerin, LBR, LAP2) anchoring the nuclear lamina.',
    geometryVi: 'Lớp vỏ kép đồng tâm phía trong, lót sát bên dưới bởi mạng lưới sợi lá nhân.',
    geometryEn: 'Internal concentric bilayer lined beneath by the fibrous nuclear lamina meshwork.',
    biologicalFunctionVi: 'Neo giữ sợi lá nhân và các miền dị nhiễm sắc ngoại vi (LADs), duy trì hình thái nhân.',
    biologicalFunctionEn: 'Anchors the nuclear lamina and lamina-associated heterochromatin domains (LADs).',
    locationVi: 'Mặt hướng vào dịch nhân của vỏ nhân.',
    locationEn: 'Nucleoplasm-facing bilayer of the nuclear envelope.',
    scaleVi: 'Độ dày màng ~7–8 nm.',
    scaleEn: 'Bilayer thickness ~7–8 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_lamina', 'nuc_lamina_inm_anchors', 'nuc_perinuclear_space'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Mặc dù nối với ONM tại cổ lỗ màng nhân, kênh bên cạnh cổ lỗ giới hạn sự khuếch tán tự do giúp INM giữ hệ protein đặc hiệu.',
    advancedNotesEn: 'Lateral diffusion barriers at NPC membrane junctions maintain an INM-specific integral proteome distinct from ONM/ER.',
    validationStatus: 'verified',
  },

  nuc_perinuclear_space: {
    structureId: 'nuc_perinuclear_space',
    parentId: 'nuc_envelope',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Khoang quanh nhân (Perinuclear Space)',
    nameEn: 'Perinuclear Space (~20–40 nm Lumen)',
    compositionVi: 'Khoang dịch giàu ion Ca²⁺ và protein chaperone nằm giữa màng nhân ngoài và màng nhân trong.',
    compositionEn: 'Aqueous Ca²⁺-rich luminal gap between the outer and inner nuclear membranes.',
    geometryVi: 'Dải không gian hẹp bao quanh vỏ nhân, mở rộng liên thông trực tiếp vào lòng RER.',
    geometryEn: 'Uniform ~20–40 nm gap bridging continuously into the Rough ER lumen.',
    biologicalFunctionVi: 'Dự trữ Ca²⁺ quanh nhân và truyền thông trực tiếp protein/tín hiệu với lòng lưới nội chất hạt.',
    biologicalFunctionEn: 'Forms a continuous reservoir with the ER lumen for Ca²⁺ buffering and luminal protein transport.',
    locationVi: 'Giữa màng nhân ngoài (ONM) và màng nhân trong (INM).',
    locationEn: 'Luminal compartment enclosed between ONM and INM.',
    scaleVi: 'Bề rộng ~20–40 nm (cấp độ siêu cấu trúc).',
    scaleEn: 'Lumen width ~20–40 nm (Ultrastructural range).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['gene_expression'],
    relatedStructureIds: ['nuc_outer_membrane', 'nuc_inner_membrane', 'nuc_onm_er_continuity'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Độ rộng ~20–40 nm của khoang quanh nhân được cố định bởi các cầu nối SUN–KASH thuộc phức hệ LINC.',
    advancedNotesEn: 'Perinuclear lumen spacing (~20–40 nm) is mechanically stabilized by SUN–KASH LINC bridges.',
    validationStatus: 'verified',
  },

  nuc_onm_er_continuity: {
    structureId: 'nuc_onm_er_continuity',
    parentId: 'nuc_envelope',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Cầu nối Màng nhân ngoài – Lưới nội chất hạt (ONM–RER)',
    nameEn: 'ONM–Rough ER Membrane & Lumen Continuity',
    compositionVi: 'Màng kép liên tục cùng lòng thông thương nối trực tiếp ONM với túi dẹt lưới nội chất hạt.',
    compositionEn: 'Direct phospholipid junction uniting the outer nuclear membrane and Rough ER cisternae.',
    geometryVi: 'Các cổ nối ống-túi mở thông trực tiếp khoang quanh nhân vào khoang RER.',
    geometryEn: 'Tubular membrane necks connecting perinuclear space directly into the Rough ER lumen.',
    biologicalFunctionVi: 'Đồng bộ tổng hợp màng lipid, dự trữ Ca²⁺ và chuyển tiếp nhanh mRNA xuất từ lỗ màng nhân tới ribosome bám RER.',
    biologicalFunctionEn: 'Coordinates ER membrane biogenesis, Ca²⁺ continuity, and immediate mRNA delivery to ER-bound 80S ribosomes.',
    locationVi: 'Mặt ngoài vùng chuyển tiếp giữa nhân và lưới nội chất hạt.',
    locationEn: 'Junction sites between the outer nuclear membrane and Rough ER sheets.',
    scaleVi: 'Cổ nối thông đường kính ~30–60 nm.',
    scaleEn: 'Junction neck diameter ~30–60 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['gene_expression'],
    relatedStructureIds: ['rough_er', 'nuc_outer_membrane', 'nuc_perinuclear_space'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Vì ONM nối liên tục với RER nên toàn bộ vỏ nhân được xem là một miền chuyên hóa của hệ thống lưới nội chất.',
    advancedNotesEn: 'Because ONM is continuous with the ER, the nuclear envelope constitutes a specialized domain of the ER network.',
    validationStatus: 'verified',
  },

  nuc_linc_complex: {
    structureId: 'nuc_linc_complex',
    parentId: 'nuc_envelope',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Phức hệ neo LINC (Cầu nối SUN–KASH)',
    nameEn: 'LINC Complex (Nuclear Positioning Bridge)',
    compositionVi: 'Protein SUN ở màng nhân trong gắn kết xuyên khoang quanh nhân với protein KASH (Nesprin) ở màng nhân ngoài.',
    compositionEn: 'Trimeric SUN proteins in the INM binding KASH-domain proteins in the ONM across the perinuclear space.',
    geometryVi: 'Các cầu phân tử xuyên đôi màng giữ ổn định khoảng cách vỏ nhân và neo vào sợi actin/vi ống.',
    geometryEn: 'Trans-envelope protein bridges connecting nuclear lamina to cytoplasmic actin and microtubules.',
    biologicalFunctionVi: 'Truyền lực cơ học từ khung xương tế bào vào nhân, giữ đúng vị trí nhân (trung tâm ở động vật, ngoại vi ở thực vật).',
    biologicalFunctionEn: 'Transduces mechanical forces across the envelope to anchor and position the nucleus.',
    locationVi: 'Xuyên qua khoang quanh nhân nối INM và ONM.',
    locationEn: 'Spanning the perinuclear space between INM and ONM.',
    scaleVi: 'Khoảng bắc cầu ~20–40 nm.',
    scaleEn: 'Spanning ~20–40 nm across the perinuclear lumen.',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_envelope',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['cytoskeleton_transport'],
    relatedStructureIds: ['nuc_perinuclear_space', 'nuc_inner_membrane', 'cytoskeleton'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Ở thực vật, phức hệ SUN–WIP/WIT (tương đồng KASH thực vật) dẫn dắt nhân di chuyển theo dòng tế bào chất và ánh sáng.',
    advancedNotesEn: 'Plants utilize conserved SUN–WIP/WIT bridges to move nuclei during tip growth and light avoidance.',
    validationStatus: 'verified',
  },

  // Nuclear Pore Complex (P2 Expansion: 9 discrete parts + 4 molecular categories + 4 transport modules)
  nuc_pores: {
    structureId: 'nuc_pores',
    parentId: 'nucleus',
    childIds: [
      'npc_cytoplasmic_filaments',
      'npc_cytoplasmic_ring',
      'npc_outer_scaffold',
      'npc_inner_ring',
      'npc_central_channel',
      'npc_fg_nucleoporins',
      'npc_nuclear_basket',
      'npc_nuclear_ring',
      'npc_membrane_nups',
      'npc_scaffold_rings',
      'npc_ran_transport_complex',
      'tx_nxf1_qc_export',
    ],
    level: 3,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Phức hệ Lỗ màng nhân (Nuclear Pore Complex · NPC)',
    nameEn: 'Nuclear Pore Complex (8-Fold Asymmetric Channel)',
    compositionVi:
      'Siêu phức hệ ~110 MDa gồm ~1,000 bản sao của ~30 loại protein Nucleoporin (Nup) thuộc 4 nhóm (Giàn khung, FG-Nup, Xuyên màng POM, Protein vận chuyển) xếp đối xứng 8 cánh.',
    compositionEn:
      '~110 MDa macromolecular assembly of ~30 nucleoporin families across 4 molecular categories arranged in 8-fold rotational symmetry.',
    geometryVi:
      'Cấu trúc hoa thị 8 cánh khổng lồ với 9 cấu phần kiến trúc tách biệt xuyên thủng điểm hợp nhất màng nhân ngoài và màng nhân trong (~120 nm ngoài, kênh trung tâm ~40–55 nm).',
    geometryEn:
      'Octagonal 9-part macromolecular gateway spanning fused ONM/INM junctions (~120 nm outer diameter, ~40–55 nm dilated central channel).',
    biologicalFunctionVi:
      'Cho phép ion/phân tử nhỏ (<~40 kDa) khuếch tán thụ động hai chiều; vận chuyển chủ động NLS (Importin), NES/tiền-ribosome (CRM1/Ran-GTP) và mRNP (NXF1/NXT1 + Dbp5).',
    biologicalFunctionEn:
      'Permits bidirectional passive diffusion (<~40 kDa) while gating NLS import, NES/pre-ribosome export (Ran-GTP), and processed mRNP export (NXF1/Dbp5).',
    locationVi: 'Các lỗ xuyên màng phân bố khắp bề mặt vỏ nhân.',
    locationEn: 'Fused outer/inner membrane junctions across the nuclear envelope.',
    scaleVi: 'Đường kính ngoài ~120 nm · Lỗ thông trung tâm ~40 nm (Cryo-EM người).',
    scaleEn: '~120 nm outer diameter · ~40 nm central channel (Human Cryo-EM).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K', '7PEQ'],
    emdbIds: ['EMD-14322', 'EMD-12814'],
    multiscaleDepthLabel: 'Level 3 Molecular Complex',
    nuclearFocusTarget: 'npc_complex',
    accuracyClassificationVi:
      'Kết hợp mô hình tích hợp Cryo-ET thực nghiệm (giàn khung 7R5K/7PEQ) và vùng tái dựng minh họa (sợi FG-Nup rối nội tại & giỏ nhân động).',
    accuracyClassificationEn:
      'Integrates experimental human Cryo-ET scaffold data (PDB 7R5K/7PEQ) with illustrative reconstructions for disordered FG-Nups and dynamic transport.',
    organismIsoformsVi: NPC_SPECIES_DIFFERENCES_NOTE_VI,
    organismIsoformsEn: NPC_SPECIES_DIFFERENCES_NOTE_EN,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['npc_central_channel', 'npc_fg_nucleoporins', 'npc_nuclear_basket', 'nuc_envelope'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi:
      'Dữ liệu Cryo-ET nguyên vị người (Mosalaganti et al., Science 2022, PDB 7R5K / EMD-14322; Schuller et al., Nature 2021, PDB 7PEQ / EMD-12814) cho thấy kênh trung tâm có thể co giãn tùy trạng thái năng lượng tế bào.',
    advancedNotesEn:
      'In-situ human Cryo-ET structures (PDB 7R5K / EMD-14322; PDB 7PEQ / EMD-12814) reveal elastic dilation of the ~40–55 nm inner ring scaffold.',
    validationStatus: 'verified',
  },

  npc_cytoplasmic_ring: {
    structureId: 'npc_cytoplasmic_ring',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Vòng Tế bào chất (Cytoplasmic Ring · Y-Complex)',
    nameEn: 'Cytoplasmic Ring (Outer Y-Complex Double Ring)',
    compositionVi: 'Hai vòng đồng tâm gồm 16 phức hệ chữ Y (Nup107–160, Nup133, Nup85) xếp đối xứng 8 cánh trên mặt bào tương.',
    compositionEn: 'Concentric octameric Y-complex ring (Nup107–160 coat subcomplex) crowning the cytosolic entrance.',
    geometryVi: 'Vành giàn khung bát giác hướng về tế bào chất neo gốc các sợi tế bào chất.',
    geometryEn: 'Octagonal cytosolic crown ring anchoring outward cytoplasmic filaments.',
    biologicalFunctionVi: 'Tạo mặt phẳng neo cho phức hệ Nup358/RanBP2 và phức hệ giải phóng mRNP Nup214–Dbp5.',
    biologicalFunctionEn: 'Provides docking architecture for cytoplasmic filaments (RanBP2) and Nup214–Dbp5 mRNA release machinery.',
    locationVi: 'Mặt hướng ra bào tương của NPC.',
    locationEn: 'Cytosolic outer face of the Nuclear Pore Complex.',
    scaleVi: 'Đường kính ngoài ~120 nm (Cryo-ET PDB 7PEQ / 7R5K).',
    scaleEn: '~120 nm outer diameter (Human Cryo-ET PDB 7PEQ / 7R5K).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7PEQ', '7R5K'],
    emdbIds: ['EMD-12814'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['npc_cytoplasmic_filaments', 'npc_outer_scaffold'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Dữ liệu Cryo-ET độ phân giải cận nguyên tử 7PEQ cho thấy cấu trúc vòng đôi Y-complex đặc trưng ở người (khác với vòng đơn ở nấm men S. cerevisiae).',
    advancedNotesEn: 'Cryo-ET 7PEQ resolves a concentric double Y-complex cytoplasmic ring in human NPCs versus a single ring in budding yeast.',
    validationStatus: 'verified',
  },

  npc_outer_scaffold: {
    structureId: 'npc_outer_scaffold',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Giàn Khung Ngoài (Outer Scaffold Bridges)',
    nameEn: 'Outer Scaffold Architecture (Y-Complex & Linker Spokes)',
    compositionVi: 'Các nhánh kết nối phức hệ chữ Y và protein cầu nối liên kết vòng tế bào chất, vòng nhân và vòng lõi.',
    compositionEn: 'Eight radial Y-complex coat columns and linker bridges coupling outer rings to the equatorial core.',
    geometryVi: '8 cột chống xuyên trục bao quanh chu vi giàn khung lỗ nhân.',
    geometryEn: 'Eight axial structural columns bracing the outer NPC perimeter.',
    biologicalFunctionVi: 'Phân bổ lực nén màng nhân và giữ thẳng hàng trục đối xứng 8 cánh xuyên suốt vỏ nhân.',
    biologicalFunctionEn: 'Distributes nuclear envelope curvature stress and maintains 8-fold axial alignment.',
    locationVi: 'Vành ngoài dọc chiều cao ~80 nm của NPC.',
    locationEn: 'Outer axial perimeter spanning ~80 nm NPC height.',
    scaleVi: 'Chiều cao trục ~80 nm (Cryo-ET PDB 7R5K).',
    scaleEn: 'Axial height ~80 nm (Cryo-ET PDB 7R5K).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K', '7PEQ'],
    emdbIds: ['EMD-14322'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport'],
    relatedStructureIds: ['npc_cytoplasmic_ring', 'npc_nuclear_ring', 'npc_inner_ring'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đóng vai trò khung áo bảo vệ màng tương tự lớp vỏ áo túi vận chuyển (coat protein complex fold).',
    advancedNotesEn: 'Shares ancestral membrane-coating β-propeller and α-solenoid folds with COPII/clathrin vesicle coats.',
    validationStatus: 'verified',
  },

  npc_inner_ring: {
    structureId: 'npc_inner_ring',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Vòng Lõi Trong (Inner Ring Scaffold)',
    nameEn: 'Inner Ring Scaffold (Nup155 / Nup93 / Nup205 Core)',
    compositionVi: '8 nan hoa vòng trong đàn hồi (Nup155, Nup93, Nup188, Nup205) bám sát đường cong hợp nhất màng nhân trong–ngoài.',
    compositionEn: 'Eight elastic spoke modules (Nup155, Nup93, Nup188, Nup205) lining the fused pore membrane equator.',
    geometryVi: 'Vành xích đạo dày bao quanh trực tiếp lòng kênh trung tâm.',
    geometryEn: 'Equatorial inner ring cradling the central transport channel perimeter.',
    biologicalFunctionVi: 'Co giãn đường kính kênh trung tâm (từ ~40 nm trạng thái thắt chặt tới ~55 nm khi tế bào hoạt động mạnh) và neo các FG-Nup.',
    biologicalFunctionEn: 'Dynamically dilates channel aperture (~40–55 nm) and anchors central channel FG-Nup complexes (Nup62 trimer).',
    locationVi: 'Mặt phẳng xích đạo bên trong lỗ hợp nhất vỏ nhân.',
    locationEn: 'Equatorial plane inside the fused ONM–INM pore junction.',
    scaleVi: 'Đường kính trong ~40–55 nm (PDB 7R5K / EMD-14322).',
    scaleEn: 'Inner diameter ~40–55 nm (PDB 7R5K / EMD-14322).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K'],
    emdbIds: ['EMD-14322', 'EMD-12814'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport'],
    relatedStructureIds: ['npc_membrane_nups', 'npc_central_channel', 'npc_fg_nucleoporins'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Khi tế bào thiếu hụt năng lượng hoặc chịu sốc thẩm thấu, các nan hoa vòng trong dịch chuyển vào tâm làm thu hẹp đường kính thông của NPC.',
    advancedNotesEn: 'Under cellular energy depletion or osmotic stress, inner-ring spokes shift inward to constrict channel conductance.',
    validationStatus: 'verified',
  },

  npc_nuclear_ring: {
    structureId: 'npc_nuclear_ring',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Vòng Nhân & Cấu trúc Phía Nhân (Nuclear Ring)',
    nameEn: 'Nuclear Ring & Nuclear-Side Anchor Complex',
    compositionVi: 'Vòng phức hệ chữ Y phía dịch nhân (Nup107–160, ELYS/MEL28) liên kết trực tiếp sợi Lá nhân và chân Giỏ nhân.',
    compositionEn: 'Nuclear-face Y-complex ring (Nup107–160, ELYS) interfacing with nuclear lamina filaments and basket anchors.',
    geometryVi: 'Vòng bát giác hướng vào trong dịch nhân đối xứng với vòng tế bào chất.',
    geometryEn: 'Octagonal nucleoplasmic ring serving as anchor for the nuclear basket.',
    biologicalFunctionVi: 'Khởi phát tái lắp ráp NPC cuối kì nguyên phân (qua ELYS bám nhiễm sắc thể) và neo giữ Giỏ nhân Tpr/Nup153.',
    biologicalFunctionEn: 'Initiates post-mitotic NPC reassembly on chromatin via ELYS and anchors the nuclear basket.',
    locationVi: 'Mặt trong dịch nhân của phức hệ lỗ màng nhân.',
    locationEn: 'Nucleoplasmic outer face of the Nuclear Pore Complex.',
    scaleVi: 'Đường kính ~114–120 nm (Cryo-ET PDB 7R5K / 7PEQ).',
    scaleEn: '~114–120 nm diameter (Cryo-ET PDB 7R5K / 7PEQ).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K', '7PEQ'],
    emdbIds: ['EMD-14322'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['npc_nuclear_basket', 'nuc_lamina', 'npc_outer_scaffold'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Ở thực vật, vòng nhân tương tác với protein tương đồng Tpr/NUA và Nup136 thay vì cấu trúc phụ đặc thù động vật.',
    advancedNotesEn: 'In plants, the nuclear ring connects with plant Tpr/NUA and Nup136 basket partners.',
    validationStatus: 'verified',
  },

  npc_scaffold_rings: {
    structureId: 'npc_scaffold_rings',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Tổng thể Ba Vòng Giàn Khung NPC (Scaffold Triad)',
    nameEn: 'NPC Coaxial Scaffold Triad (Cytoplasmic / Inner / Nuclear Rings)',
    compositionVi: 'Phức hệ chữ Y (Nup107–160) xếp hai vòng ngoài đối xứng 8 cánh kẹp lấy vòng lõi trong (Nup155/Nup93).',
    compositionEn: 'Octameric Y-complex rings bracketing the elastic inner ring scaffold.',
    geometryVi: 'Ba tầng vòng đồng trục tạo khung neo giữ ổn định đường cong màng nhân tại lỗ.',
    geometryEn: 'Coaxial tri-ring architecture stabilizing high-curvature membrane pore fusions.',
    biologicalFunctionVi: 'Chịu lực cơ học cho lỗ màng nhân và định vị chính xác các kênh FG-nucleoporin bên trong.',
    biologicalFunctionEn: 'Provides structural scaffold rigidity and anchors central FG-nucleoporins.',
    locationVi: 'Khung ngoài và lõi xuyên màng của mỗi phức hệ NPC.',
    locationEn: 'Structural outer and inner rings of each NPC.',
    scaleVi: 'Đường kính vòng ngoài ~120 nm; chiều cao ~80 nm.',
    scaleEn: 'Outer ring ~120 nm diameter; ~80 nm total height.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K', '7PEQ'],
    emdbIds: ['EMD-14322', 'EMD-12814'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport'],
    relatedStructureIds: ['npc_cytoplasmic_ring', 'npc_inner_ring', 'npc_nuclear_ring'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Bao gồm Vòng Tế bào chất, Giàn khung ngoài, Vòng lõi trong và Vòng nhân có thể chọn riêng từng phần ở bảng điều khiển P2.',
    advancedNotesEn: 'Encompasses Cytoplasmic Ring, Outer Scaffold, Inner Ring, and Nuclear Ring—all individually isolatable in P2.',
    validationStatus: 'verified',
  },

  npc_central_channel: {
    structureId: 'npc_central_channel',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'fg_nup',
    nameVi: 'Kênh Vận chuyển Trung tâm (~40 nm Aperture)',
    nameEn: 'Central Transport Channel (~40–55 nm Transport Lumen)',
    compositionVi: 'Lòng ống trung tâm được giới hạn bởi vòng trong và lót lớp phức hệ Nup62–Nup58–Nup54.',
    compositionEn: 'Central cylindrical conduit framed by the inner ring and Nup62 trimeric channel nucleoporins.',
    geometryVi: 'Ống thông trung tâm lọt lòng ~40 nm (giãn tới ~55 nm khi năng lượng tế bào đầy đủ).',
    geometryEn: 'Central ~40 nm pore conduit (expanding up to ~55 nm in dilated in-situ conformations).',
    biologicalFunctionVi: 'Cung cấp hành lang vật lý duy nhất cho mọi trao đổi RNA, protein và chất tan giữa nhân và bào tương.',
    biologicalFunctionEn: 'Serves as the sole physical transit conduit for macromolecular exchange across the intact nuclear envelope.',
    locationVi: 'Lòng ống trung tâm của phức hệ lỗ màng nhân.',
    locationEn: 'Central axis lumen of the Nuclear Pore Complex.',
    scaleVi: 'Đường kính thông hữu hiệu ~40–55 nm.',
    scaleEn: 'Effective central channel diameter ~40–55 nm.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7R5K'],
    emdbIds: ['EMD-14322'],
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['npc_fg_nucleoporins', 'npc_inner_ring', 'npc_ran_transport_complex'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đoạn kênh trung tâm là đường thông chung cho cả 4 cơ chế: khuếch tán thụ động <40 kDa, nhập NLS, xuất NES và xuất mRNP.',
    advancedNotesEn: 'Shared lumen for passive diffusion (<40 kDa), NLS import, NES export, and mRNP export.',
    validationStatus: 'verified',
  },

  npc_fg_nucleoporins: {
    structureId: 'npc_fg_nucleoporins',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'fg_nup',
    nameVi: 'Sợi FG-Nucleoporin (Hàng rào Gel Chọn lọc)',
    nameEn: 'FG-Nucleoporins (Disordered Selective Hydrogel Barrier)',
    compositionVi: 'Các vùng protein rối nội tại giàu lặp Phenylalanine–Glycine (Nup98, Nup62, Nup153, Nup214) lấp đầy kênh trung tâm.',
    compositionEn: 'Intrinsically disordered Phenylalanine–Glycine repeat domains (Nup98, Nup62, Nup153, Nup214) forming a cohesive sieve.',
    geometryVi: 'Mạng lưới sợi rối linh hoạt tách pha (biểu diễn hình học minh họa vì không có tọa độ nguyên tử cố định).',
    geometryEn: 'Dynamic disordered polymer mesh (schematic reconstruction—disordered domains lack fixed atomic coordinates in cryo-EM).',
    biologicalFunctionVi: 'Chặn đại phân tử trơ >~40 kDa nhưng cho Importin/Exportin/NXF1 trượt xuyên qua nhờ tương tác kỵ nước thoáng qua.',
    biologicalFunctionEn: 'Sterically rejects inert cargo >~40 kDa while dissolving nuclear transport receptors via transient multivalent FG contacts.',
    locationVi: 'Bên trong lòng Kênh vận chuyển trung tâm.',
    locationEn: 'Suspended throughout the central transport channel lumen.',
    scaleVi: 'Chuỗi sợi linh hoạt ~10–30 nm (Tái dựng minh họa).',
    scaleEn: '~10–30 nm flexible disordered chains (Illustrative reconstruction).',
    scalePrecision: 'illustrative',
    confidenceTag: 'illustrative',
    pdbIds: ['7R5K'],
    nuclearFocusTarget: 'npc_complex',
    accuracyClassificationVi:
      'MÔ HÌNH TÁI DỰNG CHƯA ĐẦY ĐỦ THỰC NGHIỆM — Các vùng lặp FG bị rối nội tại (IDR) không tạo mật độ cố định trong tinh thể/Cryo-ET (PDB 7R5K); không bịa đặt tọa độ nguyên tử.',
    accuracyClassificationEn:
      'INCOMPLETE EXPERIMENTAL RECONSTRUCTION — Intrinsically disordered FG-repeat regions lack fixed atomic coordinates in PDB 7R5K/7PEQ; rendered illustratively without fabricating atomic coordinates.',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'ribosome_biogenesis'],
    relatedStructureIds: ['npc_central_channel', 'npc_ran_transport_complex'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đoạn lặp FG tương tác yếu thoáng qua với hốc kỵ nước trên Importin-β, CRM1 và NXF1 mà không cần thủy phân ATP ngay bên trong kênh.',
    advancedNotesEn: 'Transient FG–karyopherin contacts allow millisecond barrier crossing without intra-pore ATP hydrolysis.',
    validationStatus: 'illustrative',
  },

  npc_membrane_nups: {
    structureId: 'npc_membrane_nups',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'membrane_nup',
    nameVi: 'Nucleoporin Xuyên Màng (POMs · gp210 / NDC1)',
    nameEn: 'Membrane-Associated Nucleoporins (POMs · gp210 / NDC1 / POM121)',
    compositionVi: 'Các protein màng tích hợp neo giàn khung vòng trong vào vùng hợp nhất màng lipid ONM–INM (NDC1, gp210 bảo tồn; POM121 đặc trưng động vật có xương sống).',
    compositionEn: 'Integral transmembrane pore proteins anchoring the NPC inner ring into curved pore lipid bilayers (NDC1, gp210; POM121 in vertebrates).',
    geometryVi: '8 cụm mỏ neo xuyên màng ôm lấy chu vi vành màng lipid uốn cong.',
    geometryEn: 'Eight transmembrane anchor hubs stapling the inner ring scaffold into the curved pore bilayer.',
    biologicalFunctionVi: 'Ổn định độ cong cực đại của màng nhân tại rìa lỗ và neo giữ toàn bộ siêu phức hệ NPC không bị trượt trong màng kép.',
    biologicalFunctionEn: 'Stabilizes extreme pore membrane curvature and locks the entire ~110 MDa NPC scaffold in the nuclear envelope.',
    locationVi: 'Rìa tiếp xúc giữa Vòng lõi trong NPC và màng kép ONM–INM.',
    locationEn: 'Pore membrane interface between the NPC inner ring and fused ONM–INM bilayers.',
    scaleVi: 'Xuyên dày màng ~5–7 nm, phân bố theo đối xứng 8 cánh.',
    scaleEn: 'Spans ~5–7 nm pore membrane in 8-fold radial arrangement.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    pdbIds: ['7R5K'],
    nuclearFocusTarget: 'npc_complex',
    organismIsoformsVi: 'Động vật có xương sống: POM121 + gp210 + NDC1 · Thực vật: không có gen POM121; dùng gp210 + NDC1 + GP210L.',
    organismIsoformsEn: 'Vertebrates: POM121 + gp210 + NDC1 · Plants: lack POM121 orthologs, relying on gp210 and NDC1.',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport'],
    relatedStructureIds: ['npc_inner_ring', 'nuc_envelope'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Không nên đồng nhất bộ POM động vật (POM121) cho thực vật hay nấm—POM121 chỉ tiến hóa ở động vật có dây sống.',
    advancedNotesEn: 'POM121 is restricted to vertebrates; plants and fungi organize pore membrane anchoring using conserved NDC1 and distinct membrane Nups.',
    validationStatus: 'verified',
  },

  npc_cytoplasmic_filaments: {
    structureId: 'npc_cytoplasmic_filaments',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'transport_factor',
    nameVi: 'Sợi Tế bào chất (Cytoplasmic Filaments · Nup358 / Dbp5)',
    nameEn: 'Cytoplasmic Filaments (Nup358 / RanBP2 & Nup214–Dbp5 Hub)',
    compositionVi: 'Tám sợi protein linh hoạt (gắn RanGAP1 và Nup358/RanBP2 ở động vật; phức hệ Nup214–Gle1–Dbp5 tháo xoắn mRNP) vươn từ vòng tế bào chất.',
    compositionEn: 'Eight flexible cytosolic fibrils (docking RanGAP1 + Nup358 in vertebrates, and conserved Nup214–Dbp5 RNA remodeling helicase).',
    geometryVi: 'Tám tua sợi vươn ra bào tương quanh miệng lỗ.',
    geometryEn: 'Eight flexible cytosolic fibrils radiating around the cytoplasmic entry rim.',
    biologicalFunctionVi: 'Đón phức hệ Importin–Cargo đi vào, kích hoạt RanGAP thủy phân Ran-GTP trên phức hệ Exportin, và kích hoạt helicase Dbp5 tháo NXF1 khỏi mRNA vừa xuất nhân.',
    biologicalFunctionEn: 'Captures incoming importins, triggers RanGAP GTP hydrolysis on exiting exportins, and activates Dbp5 to release exported mRNA.',
    locationVi: 'Mặt hướng ra bào tương của phức hệ lỗ màng nhân.',
    locationEn: 'Cytoplasmic entry face of the NPC.',
    scaleVi: 'Dài ~35–50 nm (Ước lượng từ tài liệu).',
    scaleEn: 'Filament reach ~35–50 nm (Literature-derived).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    pdbIds: ['7R5K'],
    nuclearFocusTarget: 'npc_complex',
    organismIsoformsVi: 'Động vật có RanBP2/Nup358 gắn RanGAP1-SUMO; thực vật gắn RanGAP qua miền WPP đặc thù thay cho RanBP2.',
    organismIsoformsEn: 'Animals tether RanGAP1 via Nup358/RanBP2, whereas plants dock RanGAP via plant-specific WPP domains (lacking Nup358).',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['npc_ran_transport_complex', 'npc_cytoplasmic_ring'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đảm bảo vận chuyển một chiều ngay tại cửa thoát bào tương cho cả tuyến CRM1/Ran-GTP lẫn tuyến mRNA NXF1/Dbp5.',
    advancedNotesEn: 'Enforces directional cargo release at the cytoplasmic exit for both CRM1/Ran-GTP and NXF1/Dbp5 pathways.',
    validationStatus: 'verified',
  },

  npc_nuclear_basket: {
    structureId: 'npc_nuclear_basket',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'scaffold_nup',
    nameVi: 'Giỏ nhân (Nuclear Basket · Tpr / Nup153)',
    nameEn: 'Nuclear Basket (Tpr / Nup153 / Plant NUA–Nup136)',
    compositionVi: 'Tám sợi protein (Tpr, Nup153 ở động vật; NUA, Nup136 ở thực vật) nối từ vòng nhân hội tụ về một vòng đầu tận nhỏ bên trong dịch nhân.',
    compositionEn: 'Eight nuclear filaments (Tpr/Nup153 in animals; NUA/Nup136 in plants) converging onto a distal ring inside nucleoplasm.',
    geometryVi: 'Cấu trúc hình giỏ bát giác thò sâu vào vùng dịch nhân ngoại vi.',
    geometryEn: 'Octagonal tapered basket protruding into the nucleoplasm.',
    biologicalFunctionVi: 'Kiểm tra chất lượng mRNP trước khi xuất khẩu (giữ lại tiền-mRNA chưa cắt intron) và giữ vùng quanh lỗ nhân ở trạng thái chất nhiễm sắc mở.',
    biologicalFunctionEn: 'Screens mRNPs for export competence (retaining unspliced pre-mRNA) and keeps NPC-adjacent chromatin decondensed.',
    locationVi: 'Mặt trong dịch nhân của phức hệ lỗ màng nhân.',
    locationEn: 'Nucleoplasmic exit/entry side of the NPC.',
    scaleVi: 'Sâu ~60–100 nm vào trong nhân.',
    scaleEn: 'Extends ~60–100 nm into nucleoplasm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    pdbIds: ['7R5K'],
    nuclearFocusTarget: 'npc_complex',
    accuracyClassificationVi:
      'Mô hình tái dựng hình học từ tài liệu Cryo-ET độ phân giải thấp (sợi giỏ linh động không có tọa độ nguyên tử toàn phần trong 7R5K).',
    accuracyClassificationEn:
      'Literature-derived geometric reconstruction of flexible basket filaments (distal Tpr ring shows low density in averaged Cryo-ET maps).',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['npc_nuclear_ring', 'npc_central_channel', 'nuc_chromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Trong mô hình kiểm soát biểu hiện gene ("gene gating"), các sợi giỏ nhân tương tác trực tiếp với vùng chromatin hoạt động.',
    advancedNotesEn: 'Basket filaments interface with active transcriptionally poised chromatin hubs near the nuclear periphery.',
    validationStatus: 'verified',
  },

  npc_ran_transport_complex: {
    structureId: 'npc_ran_transport_complex',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    npcMolecularCategory: 'transport_factor',
    nameVi: 'Hệ Thụ thể Vận chuyển (Importin · Exportin · NXF1 · Ran-GTP)',
    nameEn: 'Nuclear Transport Receptors (Importin · CRM1/Ran-GTP · NXF1/Dbp5)',
    compositionVi: 'Thụ thể Importin-α/β, Exportin (CRM1), phức hệ xuất mRNA NXF1/NXT1, công tắc Ran-GTP/Ran-GDP và helicase Dbp5.',
    compositionEn: 'Importin-α/β, Exportin (CRM1) + Ran-GTP/GDP, and NXF1/NXT1 + Dbp5 RNA export machinery.',
    geometryVi: 'Chu trình mang hàng đa tuyến qua kênh trung tâm FG-Nup.',
    geometryEn: 'Multi-pathway receptor–cargo shuttles traversing the FG-Nup central channel.',
    biologicalFunctionVi:
      'Nhập nhân (Importin + NLS → Ran-GTP tách hàng); Xuất nhân protein/pre-ribosome (CRM1 + NES + Ran-GTP); Xuất mRNA (NXF1/NXT1 + ATP-Dbp5).',
    biologicalFunctionEn:
      'Imports NLS-proteins, exports NES/pre-ribosomal particles (CRM1/Ran-GTP), and exports processed mRNPs (NXF1/Dbp5).',
    locationVi: 'Hoạt động dọc trục Bào tương ↔ Lỗ màng nhân ↔ Dịch nhân.',
    locationEn: 'Circulating across Cytosol ↔ NPC ↔ Nucleoplasm.',
    scaleVi: 'Phức hệ cargo-thụ thể ~8–15 nm; giới hạn thụ động ~40 kDa (*Động học minh họa).',
    scaleEn: 'Receptor–cargo ~8–15 nm; passive limit ~40 kDa (*Illustrative kinetics).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'npc_complex',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['nuclear_transport', 'ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['npc_central_channel', 'npc_fg_nucleoporins', 'npc_cytoplasmic_filaments'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Xuất mRNA trưởng thành dùng NXF1/NXT1 + Dbp5 (ATP) thay cho Ran-GTP trực tiếp, giúp tách bạch với xuất tiểu phần ribosome CRM1.',
    advancedNotesEn: 'Bulk mRNA export runs on NXF1/NXT1 + Dbp5 (ATP), mechanistically distinct from CRM1/Ran-GTP export of NES proteins and pre-40S/60S.',
    validationStatus: 'verified',
  },

  // Nuclear Lamina (U1.3) — STRICTLY NON-MEMBRANE & ORGANISM-FILTERED
  nuc_lamina: {
    structureId: 'nuc_lamina',
    parentId: 'nucleus',
    childIds: ['nuc_lamin_ac', 'nuc_lamin_b1_b2', 'nuc_lamina_plant_analogs', 'nuc_lamina_inm_anchors'],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Lá nhân (Nuclear Lamina — Mạng sợi nâng đỡ KHÔNG phải màng lipid)',
    nameEn: 'Nuclear Lamina (Fibrous Meshwork — NOT a Lipid Membrane)',
    compositionVi:
      'Mạng lưới sợi protein trung gian đan chéo dày ~14–30 nm lót ngay mặt trong màng nhân trong (KHÔNG phải màng sinh học phospholipid kép).',
    compositionEn:
      'Dense ~14–30 nm fibrous protein meshwork lining the inner nuclear membrane—distinct from phospholipid bilayers.',
    geometryVi:
      'Lưới sợi đan dạng tổ ong bám sát phía trong INM và kết nối vào chân phức hệ lỗ màng nhân.',
    geometryEn:
      'Interwoven filamentous meshwork coating the nucleoplasmic surface of the INM and interconnecting NPCs.',
    biologicalFunctionVi:
      'Chịu lực cơ học bảo vệ hình dạng nhân, phân bố khoảng cách lỗ màng nhân, neo giữ dị nhiễm sắc ngoại vi và điều phối sự phân rã/tái lập vỏ nhân khi phân bào.',
    biologicalFunctionEn:
      'Provides mechanical rigidity to the nucleus, spaces NPCs, tethers peripheral heterochromatin (LADs), and regulates mitotic envelope disassembly/reassembly.',
    locationVi: 'Sát mặt trong của màng nhân trong (INM).',
    locationEn: 'Directly subjacent to the inner nuclear membrane.',
    scaleVi: 'Bề dày lớp lưới ~14–30 nm; đường kính sợi lamin ~3.5–10 nm.',
    scaleEn: 'Meshwork thickness ~14–30 nm; filament diameter ~3.5–10 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    multiscaleDepthLabel: 'Level 2 Subcellular',
    nuclearFocusTarget: 'nuclear_lamina',
    organismIsoformsVi: 'Động vật: Lamin A, Lamin C, Lamin B1, Lamin B2 · Thực vật: Không có gen Lamin A/C/B; dùng protein tương đồng NMCP/CRWN.',
    organismIsoformsEn: 'Animal: Lamin A, C, B1, B2 · Plant: Lacks animal Lamin A/C/B1/B2 genes; relies on plant NMCP/CRWN lamina analogs.',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'cell_signaling'],
    relatedStructureIds: ['nuc_inner_membrane', 'chrom_heterochromatin', 'nuc_lamina_inm_anchors'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi:
      'Trong nguyên phân mở (open mitosis), kinase CDK1 phosphoryl hóa các sợi lamin làm lưới lá nhân tách rã để thoi phân bào tiếp cận nhiễm sắc thể, sau đó khử phosphoryl để tái lập cuối kì sau.',
    advancedNotesEn:
      'During mitotic prophase, CDK1 phosphorylation depolymerizes the nuclear lamina meshwork to permit nuclear envelope breakdown, reversing at telophase.',
    validationStatus: 'verified',
    plantSpecificNoteVi:
      'Thực vật không có Lamin A/C/B1/B2 như động vật; mạng lưới lá nhân thực vật cấu tạo từ các protein sợi NMCP/CRWN kết nối qua phức hệ SUN.',
    plantSpecificNoteEn:
      'Plant nuclei exclude animal Lamin A/C/B1/B2 and build a functionally analogous peripheral fibrous lamina using NMCP/CRWN proteins.',
  },

  nuc_lamin_ac: {
    structureId: 'nuc_lamin_ac',
    parentId: 'nuc_lamina',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Lamin A / Lamin C (Sợi trung gian loại V · Động vật)',
    nameEn: 'Lamin A & Lamin C (A-Type Lamins · Animal Only)',
    compositionVi: 'Hai đồng phân cắt nối từ gen LMNA động vật, hòa tan hoàn toàn vào bào tương khi nguyên phân.',
    compositionEn: 'Alternative splice products of the animal LMNA gene forming stiff A-type intermediate filaments.',
    geometryVi: 'Các sợi xoắn kép coiled-coil đan xen ở lớp trong lá nhân động vật.',
    geometryEn: 'Coiled-coil dimeric filaments enriching the interior face of the animal lamina.',
    biologicalFunctionVi: 'Tạo độ cứng cơ học chịu nén cho nhân tế bào động vật và tham gia điều hòa phiên mã qua Emerin/Rb.',
    biologicalFunctionEn: 'Confers nuclear stiffness against mechanical stress and scaffolds transcriptional regulators in animal cells.',
    locationVi: 'Lá nhân tế bào động vật trưởng thành.',
    locationEn: 'Nuclear lamina of animal cells.',
    scaleVi: 'Sợi đường kính ~3.5 nm (bó ~10 nm).',
    scaleEn: 'Filament diameter ~3.5 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_lamina',
    presenceConditions: {
      cellKinds: ['animal'],
      excludedNoteVi: 'Chỉ có ở tế bào động vật; tự động ẩn ở Tế bào Thực vật.',
      excludedNoteEn: 'Animal-specific A-type lamins (automatically excluded in Plant Cell mode).',
    },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_lamin_b1_b2', 'nuc_lamina_inm_anchors'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đột biến gen LMNA ở người gây các bệnh lý lá nhân (laminopathies) như loạn dưỡng cơ Emery–Dreifuss hoặc lão hóa sớm Progeria.',
    advancedNotesEn: 'Human LMNA mutations underlie nuclear envelope diseases (laminopathies) affecting nuclear mechanics and gene expression.',
    validationStatus: 'verified',
  },

  nuc_lamin_b1_b2: {
    structureId: 'nuc_lamin_b1_b2',
    parentId: 'nuc_lamina',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Lamin B1 & Lamin B2 (B-Type Lamins · Động vật)',
    nameEn: 'Lamin B1 & Lamin B2 (B-Type Lamins · Animal Only)',
    compositionVi: 'Protein Lamin nhóm B (gen LMNB1/LMNB2) gắn cố định nhóm farnesyl kỵ nước cắm trực tiếp vào màng nhân trong.',
    compositionEn: 'C-terminally farnesylated B-type lamins stably anchored into the inner nuclear membrane.',
    geometryVi: 'Mạng lưới sợi nền bám chặt vào màng INM ngay cả khi màng nhân tách thành các túi trong nguyên phân.',
    geometryEn: 'Membrane-tethered filament mesh coating the INM throughout interphase.',
    biologicalFunctionVi: 'Thiết lập khung lưới cơ sở của lá nhân động vật, neo lỗ màng nhân và duy trì tính toàn vẹn nhân.',
    biologicalFunctionEn: 'Establishes the basal membrane-tethered lamina lattice and stabilizes NPC distribution in animal cells.',
    locationVi: 'Bám sát màng nhân trong tế bào động vật.',
    locationEn: 'Directly anchored to the animal inner nuclear membrane.',
    scaleVi: 'Sợi đường kính ~3.5 nm.',
    scaleEn: 'Filament diameter ~3.5 nm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_lamina',
    presenceConditions: {
      cellKinds: ['animal'],
      excludedNoteVi: 'Đặc trưng cho động vật; tự động ẩn ở hồ sơ Thực vật.',
      excludedNoteEn: 'Animal-specific B-type lamins (automatically hidden in Plant Cell mode).',
    },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_lamin_ac', 'nuc_inner_membrane'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Khác với Lamin A/C tan vào bào tương lúc phân bào, Lamin B1/B2 vẫn giữ liên kết với các mảnh màng vỏ nhân nhờ đuôi lipid farnesyl.',
    advancedNotesEn: 'Unlike soluble mitotic Lamin A/C, farnesylated Lamin B1/B2 remains membrane-associated on mitotic envelope fragments.',
    validationStatus: 'verified',
  },

  nuc_lamina_plant_analogs: {
    structureId: 'nuc_lamina_plant_analogs',
    parentId: 'nuc_lamina',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Hệ sợi tương đồng Lá nhân Thực vật (NMCP / CRWN)',
    nameEn: 'Plant Nuclear Lamina Analogs (NMCP / CRWN Proteins)',
    compositionVi: 'Protein sợi xoắn coiled-coil thực vật (CRWN1–4 / NMCP) cùng KAKU4 gắn với protein SUN của màng nhân trong.',
    compositionEn: 'Plant-specific coiled-coil filamentous proteins (CRWN1–4 / NMCP and KAKU4) tethered to INM SUN proteins.',
    geometryVi: 'Mạng lưới sợi ngoại vi thực vật hình thành độc lập về tiến hóa với lamin động vật.',
    geometryEn: 'Convergent peripheral fibrous meshwork inside the plant inner nuclear membrane.',
    biologicalFunctionVi: 'Duy trì kích thước/hình thái nhân thực vật khi bị không bào chèn ép và tổ chức vùng dị nhiễm sắc ngoại vi.',
    biologicalFunctionEn: 'Maintains plant nuclear morphology under vacuolar turgor and organizes peripheral heterochromatin domains.',
    locationVi: 'Mặt trong vỏ nhân tế bào thực vật (thay thế vai trò Lamin A/C/B).',
    locationEn: 'Nucleoplasmic periphery of plant cells (convergent analog to animal lamins).',
    scaleVi: 'Lớp lưới ngoại vi ước lượng ~15–25 nm.',
    scaleEn: 'Peripheral mesh ~15–25 nm (Illustrative/Literature-derived).',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_lamina',
    presenceConditions: {
      cellKinds: ['plant'],
      excludedNoteVi: 'Hiển thị ở hồ sơ Thực vật thay cho Lamin A/C/B1/B2 của động vật.',
      excludedNoteEn: 'Shown exclusively in Plant Cell mode in place of animal Lamin A/C/B1/B2.',
    },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_inner_membrane', 'nuc_linc_complex'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đột biến crwn1 crwn2 ở Arabidopsis làm nhân thực vật thu nhỏ và chuyển thành hình cầu cứng mất khả năng giãn dài theo mô.',
    advancedNotesEn: 'Loss of CRWN proteins in Arabidopsis shrinks plant nuclei and alters peripheral heterochromatin compaction.',
    validationStatus: 'verified',
  },

  nuc_lamina_inm_anchors: {
    structureId: 'nuc_lamina_inm_anchors',
    parentId: 'nuc_lamina',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Protein neo Màng trong & Điểm bám Dị nhiễm sắc',
    nameEn: 'INM Lamina-Binding Anchors & Heterochromatin Tethers',
    compositionVi: 'Động vật: Emerin, LBR (Lamin B Receptor), LAP2β gắn BAF; Thực vật: NEAP & SUN neo CRWN.',
    compositionEn: 'Integral INM anchors (Emerin, LBR, LAP2β in animals; NEAP/SUN in plants) linking lamina filaments to peripheral chromatin.',
    geometryVi: 'Các cụm protein cầu nối xuyên qua màng trong buộc sợi lá nhân với đuôi DNA/histone.',
    geometryEn: 'Transmembrane anchor hubs bridging fibrous lamina filaments to condensed peripheral chromatin.',
    biologicalFunctionVi: 'Giữ chặt vùng dị nhiễm sắc bất hoạt ở vùng rìa nhân (Lamina-Associated Domains — LADs).',
    biologicalFunctionEn: 'Tethers silent heterochromatin domains (LADs) to the nuclear periphery.',
    locationVi: 'Giao diện Màng nhân trong – Lá nhân sợi.',
    locationEn: 'Interface between INM and fibrous nuclear lamina.',
    scaleVi: 'Phức hệ neo ~5–12 nm.',
    scaleEn: 'Anchor complexes ~5–12 nm (Illustrative).',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nuclear_lamina',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_inner_membrane', 'chrom_heterochromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Khi gen trong vùng LAD được kích hoạt phiên mã, đoạn chromatin thường tách khỏi neo lá nhân và di chuyển vào trong khoang dịch nhân.',
    advancedNotesEn: 'Upon transcriptional activation, genes frequently release from lamina anchors and loop toward active interior compartments.',
    validationStatus: 'verified',
  },

  // Chromatin & Nucleosome Deep Multiscale Chain (U1.4)
  nuc_chromatin: {
    structureId: 'nuc_chromatin',
    parentId: 'nucleus',
    childIds: [
      'chrom_dna_helix',
      'chrom_histone_core',
      'chrom_histone_h2a',
      'chrom_histone_h2b',
      'chrom_histone_h3',
      'chrom_histone_h4',
      'chrom_histone_octamer',
      'chrom_nucleosome',
      'chrom_linker_h1',
      'chrom_histone_h1',
      'chrom_euchromatin',
      'chrom_heterochromatin',
      'chrom_histone_tails',
      'dna_origin_orc_cdc6_cdt1',
      'dna_mcm_cmg_helicase',
      'dna_topoisomerase',
      'dna_rpa_ssb',
      'dna_pol_alpha_primase',
      'dna_pol_epsilon_leading',
      'dna_pol_delta_lagging',
      'dna_pcna_rfc_clamp',
      'dna_ligase_i_okazaki',
      'repair_mmr',
      'repair_ber',
      'repair_ner',
      'repair_hr',
      'repair_nhej',
      'tx_pol_ii_holoenzyme',
      'tx_gtf_mediator',
      'dyn_cohesin_ring',
      'dyn_condensin_mitotic',
      'dyn_mitotic_chromatid_pair',
    ],
    level: 3,
    structureType: 'molecular_complex',
    nameVi: 'Chất nhiễm sắc & Tổ chức Nucleosome (7 cấp độ tới DNA)',
    nameEn: 'Chromatin Organization (Nucleus → Chromatin → Nucleosome → Histone → DNA)',
    compositionVi: 'DNA mạch thẳng kép quấn quanh lõi tám histone (H2A, H2B, H3, H4 ×2), DNA cầu nối + Histone H1 và các biến đổi biểu sinh trên đuôi histone.',
    compositionEn: 'Linear dsDNA wrapped around (H2A, H2B, H3, H4)₂ histone octamers, linker DNA + H1 chromatosomes, dynamically partitioned into euchromatin and heterochromatin.',
    geometryVi: 'Chuỗi 7 cấp độ từ chuỗi xoắn kép 2 nm → lõi octamer → nucleosome 11 nm → sợi 10/30 nm → lãnh thổ nhiễm sắc thể trong nhân.',
    geometryEn: '7-tier structural continuum from 2 nm DNA helix through 11 nm nucleosome beads to nuclear chromosome territories.',
    biologicalFunctionVi: 'Nén gọn ~2 mét DNA người vào nhân vài µm đồng thời đóng/mở có chọn lọc promoter gene để điều hòa phiên mã.',
    biologicalFunctionEn: 'Compacts meters of genomic DNA into the µm nucleus while dynamically gating transcription factor & RNA polymerase access.',
    locationVi: 'Phân bố khắp khoang dịch nhân (euchromatin ở lõi, heterochromatin thường ở rìa lá nhân và quanh hạch nhân).',
    locationEn: 'Distributed throughout nucleoplasm (active euchromatin interiorly; condensed heterochromatin at lamina periphery).',
    scaleVi: 'Từ 2 nm (DNA) → 11 nm (Nucleosome 147 bp) → hàng µm (Lãnh thổ NST).',
    scaleEn: '2 nm (DNA) → 11 nm (147 bp Nucleosome) → µm-scale territories.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI', '4QLC', '5NL0'],
    multiscaleDepthLabel: 'Level 2→4 Continuum',
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 4,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'gene_expression'],
    relatedStructureIds: ['chrom_nucleosome', 'chrom_histone_tails', 'nuc_lamina'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Tách biệt hai trạng thái động học: Nguyên nhiễm sắc (Euchromatin giãn mở, giàu H3K4me3/Ac) và Dị nhiễm sắc (Heterochromatin nén chặt, giàu H3K9me3/H3K27me3).',
    advancedNotesEn: 'Encompasses interactive 7-level drilldown and context-dependent histone tail epigenetic switches.',
    validationStatus: 'verified',
  },

  chrom_dna_helix: {
    structureId: 'chrom_dna_helix',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Chuỗi xoắn kép DNA (B-dsDNA · ~2 nm)',
    nameEn: 'DNA Double Helix (~2 nm B-Form dsDNA)',
    compositionVi: 'Hai mạch polynucleotide xoắn phải ngược chiều (5’→3’ & 3’→5’) liên kết bằng cặp base A=T và G≡C.',
    compositionEn: 'Antiparallel double-stranded DNA helix (~10.5 bp/turn) carrying encoded genetic sequence.',
    geometryVi: 'Chuỗi xoắn kép đều đặn với rãnh lớn (major groove) và rãnh nhỏ (minor groove).',
    geometryEn: 'Right-handed double helix featuring major and minor grooves.',
    biologicalFunctionVi: 'Mang trình tự mã di truyền; rãnh lớn và nhỏ là bề mặt tương tác với protein histone và nhân tố phiên mã.',
    biologicalFunctionEn: 'Stores primary genetic sequence and exposes base-pair edges in grooves for protein readout.',
    locationVi: 'Quấn quanh nucleosome và nối liền xuyên suốt mỗi nhiễm sắc thể nhân thực.',
    locationEn: 'Continuous linear polymer running through nucleosome cores and linker segments.',
    scaleVi: 'Đường kính 2.0 nm · ~0.34 nm/bp.',
    scaleEn: '2.0 nm diameter · ~0.34 nm per base pair.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 1,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'gene_expression'],
    relatedStructureIds: ['chrom_nucleosome', 'chrom_histone_core'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Có thể chuyển trực tiếp từ DNA trong nhân sang Genome Explorer & Gene Builder để soi liên kết hydro và từng nucleotide.',
    advancedNotesEn: 'Directly linked to Genome Explorer & Gene Builder for atomic nucleotide and hydrogen-bond inspection.',
    validationStatus: 'verified',
  },

  chrom_histone_core: {
    structureId: 'chrom_histone_core',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: '4 Protein Histone lõi (H2A, H2B, H3, H4)',
    nameEn: 'Core Histone Proteins (H2A, H2B, H3, H4)',
    compositionVi: 'Bốn họ protein bảo thủ cực cao giàu Lysine và Arginine mang điện dương (+).',
    compositionEn: 'Highly conserved basic proteins (H2A, H2B, H3, H4) sharing the histone-fold three-helix motif.',
    geometryVi: 'Mỗi histone có lõi gấp cuộn 3 vòng xoắn alpha và một đuôi N-terminal linh động vươn ra ngoài.',
    geometryEn: 'Globular histone-fold domains paired with disordered N-terminal regulatory tails.',
    biologicalFunctionVi: 'Tạo khung bắt cặp bắt buộc hình thành lõi octamer và tiếp nhận các dấu hiệu biến đổi biểu sinh.',
    biologicalFunctionEn: 'Heterodimerizes into the octameric DNA spool and carries covalent post-translational marks.',
    locationVi: 'Tổng hợp ở bào tương → nhập qua NPC nhờ importin → lắp ráp vào chromatin trong nhân.',
    locationEn: 'Synthesized in cytosol, imported via NPCs, and assembled onto nuclear DNA.',
    scaleVi: 'Khối lượng ~11.3–15.4 kDa mỗi tiểu phần.',
    scaleEn: '~11.3–15.4 kDa per core monomer.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 2,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'nuclear_transport'],
    relatedStructureIds: ['chrom_histone_octamer', 'chrom_histone_tails'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Các biến thể histone chuyên hóa như H2A.Z (gần promoter hoạt động) hay CENP-A (tại tâm động) điều chỉnh độ bền nucleosome.',
    advancedNotesEn: 'Specialized histone variants (e.g., H2A.Z at promoters, CENP-A at centromeres) tune nucleosome dynamics.',
    validationStatus: 'verified',
  },

  chrom_histone_h2a: {
    structureId: 'chrom_histone_h2a',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Histone Lõi H2A (~14.0 kDa)',
    nameEn: 'Histone H2A (Core Subunit · ~14.0 kDa)',
    compositionVi: 'Protein lõi (~129 aa) giàu Lysine bắt cặp heterodimer với H2B nhờ miền gấp cuộn histone-fold; có đuôi N- và C-terminal nhận biến đổi H2AK119ub.',
    compositionEn: 'Core subunit (~129 aa) dimerizing with H2B; includes unique docking domain and C-terminal tail targeted by PRC1 ubiquitination (H2AK119ub).',
    geometryVi: 'Nằm ở hai mặt ngoài của lõi tám cùng H2B để giữ vòng DNA lối vào và lối ra.',
    geometryEn: 'Forms flanking H2A–H2B dimers stabilizing outer DNA gyres.',
    biologicalFunctionVi: 'Đóng vai trò cổng mở linh hoạt khi DNA tháo xoắn cục bộ; biến thể H2A.Z đánh dấu promoter hoạt động và γ-H2AX báo hiệu đứt gãy DNA.',
    biologicalFunctionEn: 'Gates outer DNA unwrapping; variants H2A.Z and γ-H2AX regulate transcription initiation and DNA double-strand break signaling.',
    locationVi: 'Trong hai dimer H2A–H2B của lõi nucleosome.',
    locationEn: 'Flanking dimers of the nucleosome octamer core.',
    scaleVi: '~14.0 kDa · PDB 1KX5 / 1AOI.',
    scaleEn: '~14.0 kDa · Resolved in PDB 1KX5 & 1AOI.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 2,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_histone_h2b', 'chrom_histone_octamer'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Dimer H2A–H2B là tiểu phần dễ tách trao đổi nhất khi RNA Pol II trượt qua hạt nucleosome.',
    advancedNotesEn: 'H2A–H2B dimers exchange dynamically during Pol II transcription elongation via FACT chaperone.',
    validationStatus: 'verified',
  },

  chrom_histone_h2b: {
    structureId: 'chrom_histone_h2b',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Histone Lõi H2B (~13.8 kDa)',
    nameEn: 'Histone H2B (Core Subunit · ~13.8 kDa)',
    compositionVi: 'Protein lõi (~125 aa) kết cặp bắt buộc với H2A tạo hai dimer biên trong mỗi hạt lõi octamer.',
    compositionEn: 'Basic core histone (~125 aa) forming obligatory heterodimers with H2A; carries activating H2BK120ub site.',
    geometryVi: 'Đối xứng hai bên mặt đĩa nucleosome tiếp xúc phần DNA dẫn vào/ra.',
    geometryEn: 'Positions symmetrically alongside H2A along the peripheral nucleosomal DNA track.',
    biologicalFunctionVi: 'Ổn định vòng DNA ngoài và qua biến đổi H2BK120ub thúc đẩy methyl hóa hoạt hóa H3K4me3 tại gen đang phiên mã.',
    biologicalFunctionEn: 'Supports outer DNA turns and crosstalks via H2BK120ub to stimulate active H3K4me3 deposition.',
    locationVi: 'Hai dimer H2A–H2B hai bên lõi octamer.',
    locationEn: 'Nucleosome octamer H2A–H2B dimers.',
    scaleVi: '~13.8 kDa · PDB 1KX5 / 1AOI.',
    scaleEn: '~13.8 kDa · Resolved in PDB 1KX5 & 1AOI.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 2,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_histone_h2a', 'chrom_histone_octamer'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Monoubiquitin hóa H2B ở K120 hỗ trợ RNA Polymerase II vượt qua rào cản nucleosome.',
    advancedNotesEn: 'H2B K120 monoubiquitination facilitates RNA Pol II elongation through chromatin.',
    validationStatus: 'verified',
  },

  chrom_histone_h3: {
    structureId: 'chrom_histone_h3',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Histone Lõi H3 (~15.3 kDa · Đuôi Biểu sinh Chính)',
    nameEn: 'Histone H3 (Core Subunit · ~15.3 kDa)',
    compositionVi: 'Protein lõi bảo thủ bậc nhất (~135 aa) tạo tetramer trung tâm với H4; đuôi N-terminal vươn qua khe DNA mang các điểm K4, K9, K27, K36, S10.',
    compositionEn: 'Ultra-conserved core histone (~135 aa) assembling the central (H3–H4)₂ tetramer; carries key H3K4, H3K9, H3K27, and H3S10 regulatory residues.',
    geometryVi: 'Nằm tại trung tâm trục đối xứng dyad nơi DNA thực hiện vòng quấn trung tâm.',
    geometryEn: 'Anchors the central dyad axis of the nucleosome core spool.',
    biologicalFunctionVi: 'Trụ cột lắp ráp sớm nhất lên DNA (cùng H4) và là nền tảng chính của mã biểu sinh (H3K4me3 mở vs. H3K9me3/K27me3 đóng).',
    biologicalFunctionEn: 'Forms the central (H3–H4)₂ tetramer first deposited onto DNA and carries primary epigenetic reader marks.',
    locationVi: 'Trung tâm tetramer (H3–H4)₂ của hạt nucleosome.',
    locationEn: 'Central (H3–H4)₂ tetramer of the nucleosome.',
    scaleVi: '~15.3 kDa · PDB 1KX5 / 1AOI.',
    scaleEn: '~15.3 kDa · Resolved in PDB 1KX5 & 1AOI.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 2,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_histone_h4', 'chrom_histone_tails'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Biến thể H3.3 tích hợp độc lập với sao chép tại gen hoạt động, còn CENP-A định vị tâm động nhiễm sắc thể.',
    advancedNotesEn: 'Replication-independent H3.3 marks active chromatin while CENP-A specifies functional centromeres.',
    validationStatus: 'verified',
  },

  chrom_histone_h4: {
    structureId: 'chrom_histone_h4',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Histone Lõi H4 (~11.3 kDa · Bền vững Tiến hóa Cao nhất)',
    nameEn: 'Histone H4 (Core Subunit · ~11.3 kDa)',
    compositionVi: 'Protein nhỏ nhất nhưng bảo thủ nghiêm ngặt nhất (~102 aa, chỉ sai khác 2 acid amin giữa đậu Hà Lan và bò), ghép đôi chặt với H3.',
    compositionEn: 'Smallest and most evolutionarily conserved core histone (~102 aa), partnering with H3 to nucleate the (H3–H4)₂ tetramer.',
    geometryVi: 'Nằm ở lõi trong của đĩa tám histone; đuôi H4K16 tương tác trực tiếp với mảng acid của dimer H2A–H2B kề cạnh.',
    geometryEn: 'Forms half of the central tetramer; its N-terminal basic patch (H4K16) contacts acidic patches on neighboring nucleosomes.',
    biologicalFunctionVi: 'Tạo trục (H3–H4)₂ và đóng vai trò công tắc nén sợi qua acetyl hóa tại H4K16ac (khóa tương tác giữa các nucleosome).',
    biologicalFunctionEn: 'Builds the central (H3–H4)₂ scaffold; H4K16 acetylation strongly prevents inter-nucleosome folding.',
    locationVi: 'Trung tâm tetramer (H3–H4)₂ của hạt nucleosome.',
    locationEn: 'Central (H3–H4)₂ core tetramer.',
    scaleVi: '~11.3 kDa · PDB 1KX5 / 1AOI.',
    scaleEn: '~11.3 kDa · Resolved in PDB 1KX5 & 1AOI.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 2,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_histone_h3', 'chrom_histone_octamer'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Acetyl hóa H4K16ac làm gián đoạn tương tác với rãnh acid của hạt nucleosome lân cận nên mở rộng sợi chất nhiễm sắc.',
    advancedNotesEn: 'H4K16 acetylation disrupts internucleosomal acidic-patch contacts to decompact chromatin fibers.',
    validationStatus: 'verified',
  },

  chrom_histone_h1: {
    structureId: 'chrom_histone_h1',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Histone Cầu nối H1 (~21 kDa · Khóa Chromatosome)',
    nameEn: 'Linker Histone H1 (Chromatosome Lock · ~21 kDa)',
    compositionVi: 'Protein cầu nối giàu Lysine gồm miền cầu trung tâm có cánh (winged-helix) và đuôi C-terminal dài linh động (không thuộc lõi octamer 147 bp).',
    compositionEn: 'Winged-helix linker histone (~21 kDa) outside the octamer core, sealing ~166 bp DNA at the nucleosome dyad (PDB 4QLC, 5NL0).',
    geometryVi: 'Kẹp trực tiếp lên mặt đối xứng dyad và hai nhánh DNA ra/vào của hạt nucleosome.',
    geometryEn: 'Binds on-dyad or off-dyad to clamp entering and exiting linker DNA stems together.',
    biologicalFunctionVi: 'Khép góc hai nhánh DNA cầu nối để thúc đẩy các cụm nucleosome xếp đặc thành vùng dị nhiễm sắc; tháo rời H1 mở đường cho phiên mã.',
    biologicalFunctionEn: 'Reduces linker DNA entry/exit angle to compact chromatin clutches; H1 eviction permits transcription initiation.',
    locationVi: 'Điểm giao dyad trên hạt nucleosome (nối tiếp DNA cầu nối).',
    locationEn: 'Nucleosome entry/exit dyad junction.',
    scaleVi: '~21 kDa · Bảo vệ ~166 bp · PDB 4QLC / 5NL0.',
    scaleEn: '~21 kDa · ~166 bp chromatosome · PDB 4QLC & 5NL0.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['4QLC', '5NL0'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 5,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_linker_h1', 'chrom_heterochromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Histone H1 có tốc độ trao đổi nhanh hơn nhiều so với lõi (H3–H4)₂ và bị đẩy bật khi enzyme tái cấu trúc SWI/SNF mở promoter.',
    advancedNotesEn: 'Linker H1 exchanges dynamically relative to core histones and is displaced at active promoters.',
    validationStatus: 'verified',
  },

  chrom_histone_octamer: {
    structureId: 'chrom_histone_octamer',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Lõi Tám Histone (Histone Octamer · 2× H2A, H2B, H3, H4)',
    nameEn: 'Histone Octamer Core (2 Copies Each of H2A, H2B, H3, H4)',
    compositionVi: 'Khối protein 8 tiểu phần gồm 1 tetramer (H3–H4)₂ và 2 dimer (H2A–H2B).',
    compositionEn: 'Eight-subunit spool composed of a central (H3–H4)₂ tetramer and two flanking H2A–H2B dimers.',
    geometryVi: 'Khối trụ hình đĩa đường kính ~6.5 nm có rãnh xoắn dương tính dọc mặt bên để dẫn hướng dây DNA.',
    geometryEn: 'Disc-like ~6.5 nm protein spool presenting a continuous positively charged spiral track.',
    biologicalFunctionVi: 'Cung cấp trục cuộn cơ học chuẩn xác cho ~147 bp DNA quấn quanh mà không cần phụ thuộc trình tự base nghiêm ngặt.',
    biologicalFunctionEn: 'Provides a conserved positively charged spiral surface to wrap ~147 bp of dsDNA.',
    locationVi: 'Trung tâm mỗi hạt nucleosome.',
    locationEn: 'Protein core of every nucleosome particle.',
    scaleVi: '8 tiểu phần · ~108 kDa · ~6.5 × 6.0 nm.',
    scaleEn: '8 subunits · ~108 kDa · ~6.5 × 6.0 nm.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 3,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_histone_core', 'chrom_nucleosome'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Trong lúc RNA polymerase II đi qua, một dimer H2A–H2B thường tạm thời tách ra giúp phiên mã mà không tháo rời hoàn toàn lõi (H3–H4)₂.',
    advancedNotesEn: 'During Pol II passage, FACT chaperone transiently displaces an H2A–H2B dimer while retaining the (H3–H4)₂ tetramer.',
    validationStatus: 'verified',
  },

  chrom_nucleosome: {
    structureId: 'chrom_nucleosome',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Hạt lõi Nucleosome (~147 bp DNA quấn ~1.65 vòng)',
    nameEn: 'Nucleosome Core Particle (~147 bp · ~1.65 Turns)',
    compositionVi: 'Một lõi tám histone (2× H2A, H2B, H3, H4) được quấn quanh bởi ~147 cặp base DNA.',
    compositionEn: '~147 bp of B-dsDNA wrapped ~1.65 left-handed superhelical turns around the 8-subunit histone octamer.',
    geometryVi: 'Hạt hình đĩa dẹt đường kính ~11 nm, dày ~5.5 nm; dây DNA vào và ra tạo góc giao ở mặt dyad.',
    geometryEn: 'Discoid ~11 nm × 5.5 nm core particle with 14 DNA-binding contact sites along the superhelix.',
    biologicalFunctionVi: 'Đơn vị cơ sở vừa nén DNA vừa kiểm soát mức độ lộ thiên của hộp TATA và vị trí gắn nhân tố phiên mã.',
    biologicalFunctionEn: 'Base structural repeating unit compacting eukaryotic DNA while controlling cis-regulatory element accessibility.',
    locationVi: 'Xếp nối tiếp suốt chiều dài chất nhiễm sắc.',
    locationEn: 'Repeating unit along linear eukaryotic chromosomes.',
    scaleVi: 'Đường kính ~11 nm · ~147 bp / hạt (PDB 1KX5).',
    scaleEn: '~11 nm diameter · ~147 bp DNA (PDB 1KX5).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['1KX5', '1AOI'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 4,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'gene_expression'],
    relatedStructureIds: ['chrom_histone_octamer', 'chrom_linker_h1', 'chrom_dna_helix'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Cấu trúc tinh thể 1.9 Å (PDB 1KX5) ghi nhận rõ hơn 14 điểm liên kết hydro giữa chuỗi bên Arginine và rãnh nhỏ DNA.',
    advancedNotesEn: 'The 1.9 Å crystal structure (PDB 1KX5) resolves arginine side chains inserting into the minor groove at 14 superhelical contact points.',
    validationStatus: 'verified',
  },

  chrom_linker_h1: {
    structureId: 'chrom_linker_h1',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'DNA Cầu nối & Histone H1 (Chromatosome)',
    nameEn: 'Linker DNA & Linker Histone H1 (Chromatosome)',
    compositionVi: 'Đoạn DNA cầu nối (~20–80 bp giữa các nucleosome) kết hợp với 1 phân tử Histone H1 (hoặc H5) gắn ngay vị trí đối xứng dyad.',
    compositionEn: 'Variable ~20–80 bp linker DNA sealed at the nucleosome entry/exit dyad by linker Histone H1 (protecting ~166 bp).',
    geometryVi: 'Histone H1 khóa cổ đi vào và đi ra của dây DNA, khép góc hai nhánh linker lại gần nhau.',
    geometryEn: 'Globular H1 domain bridges the nucleosome dyad and both entering/exiting linker DNA arms.',
    biologicalFunctionVi: 'Ổn định khoảng cách nucleosome và thúc đẩy gấp cuộn chuỗi nucleosome thành vùng dị nhiễm sắc nén chặt.',
    biologicalFunctionEn: 'Stabilizes nucleosome arrays and promotes higher-order chromatin compaction.',
    locationVi: 'Giữa các hạt nucleosome kề nhau trong sợi chất nhiễm sắc.',
    locationEn: 'Positioned at nucleosome entry/exit sites along chromatin.',
    scaleVi: 'Linker ~20–80 bp (~7–27 nm); phức hệ Chromatosome (PDB 4QLC / 5NL0).',
    scaleEn: '~20–80 bp linker; Chromatosome resolved in PDB 4QLC & 5NL0.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['4QLC', '5NL0'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 5,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_nucleosome', 'chrom_heterochromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Tháo rời Histone H1 (và acetyl hóa đuôi histone) làm giãn góc DNA cầu nối giúp promoter tiếp cận bộ máy phiên mã.',
    advancedNotesEn: 'Eviction of Histone H1 increases linker flexibility and facilitates promoter clearance.',
    validationStatus: 'verified',
  },

  chrom_euchromatin: {
    structureId: 'chrom_euchromatin',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Nguyên nhiễm sắc (Euchromatin — Giãn mở, Hoạt động)',
    nameEn: 'Euchromatin (Open, Transcriptionally Permissive)',
    compositionVi: 'Chuỗi hạt nucleosome thưa (giàu acetyl hóa Lysine & H3K4me3), ít Histone H1 và mở rộng khe DNA cầu nối.',
    compositionEn: 'Decondensed nucleosome arrays enriched in histone acetylation & H3K4me3 with accessible linker/promoter DNA.',
    geometryVi: 'Các hạt nucleosome tách giãn (~10 nm chuỗi hạt thoáng) tập trung ở khoang dịch nhân trung tâm.',
    geometryEn: 'Loosely spaced nucleosome clusters concentrated in the nuclear interior.',
    biologicalFunctionVi: 'Cho phép RNA polymerase II và các nhân tố phiên mã bám vào promoter để phiên mã tạo mRNA.',
    biologicalFunctionEn: 'Allows transcription factors, chromatin remodelers, and RNA Pol II to engage gene promoters.',
    locationVi: 'Khoang trung tâm dịch nhân và quanh vùng giỏ lỗ màng nhân.',
    locationEn: 'Interior nucleoplasm and NPC-adjacent active zones.',
    scaleVi: 'Sợi ~10 nm chuỗi hạt giãn thưa.',
    scaleEn: '~10 nm open beads-on-a-string domains.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 6,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling', 'gene_expression'],
    relatedStructureIds: ['chrom_heterochromatin', 'chrom_histone_tails', 'npc_nuclear_basket'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Thể hiện mức độ nén thấp hơn hẳn dị nhiễm sắc giúp nhân đôi sớm trong pha S.',
    advancedNotesEn: 'Replicates early in S phase due to low steric compaction and accessible origins.',
    validationStatus: 'verified',
  },

  chrom_heterochromatin: {
    structureId: 'chrom_heterochromatin',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Dị nhiễm sắc (Heterochromatin — Nén chặt, Bất hoạt)',
    nameEn: 'Heterochromatin (Condensed, Transcriptionally Repressed)',
    compositionVi: 'Các nucleosome xếp sát đậm đặc với Histone H1, dấu ấn H3K9me3 / H3K27me3 và protein nén HP1 hoặc phức hệ Polycomb.',
    compositionEn: 'Tightly clustered nucleosome arrays stabilized by Histone H1, H3K9me3/H3K27me3 marks, HP1, and Polycomb complexes.',
    geometryVi: 'Các bó sợi xoắn chặt bám thành đám đặc dọc mặt trong lá nhân và quanh hạch nhân.',
    geometryEn: 'Dense compacted domains tethered along the peripheral nuclear lamina and nucleolar rim.',
    biologicalFunctionVi: 'Khóa biểu hiện các gen không sử dụng ở loại tế bào hiện tại, bảo vệ tâm động, đầu mút (telomere) và bất hoạt nhân tố nhảy.',
    biologicalFunctionEn: 'Silences tissue-restricted genes and transposons while mechanically reinforcing centromeres and telomeres.',
    locationVi: 'Vùng ngoại vi sát lá nhân sợi và bao quanh hạch nhân.',
    locationEn: 'Sub-lamina periphery and perinucleolar rim.',
    scaleVi: 'Cụm nén đặc ~30–200 nm (tương đối minh họa).',
    scaleEn: '~30–200 nm dense chromatin condensates.',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 6,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_lamina', 'chrom_linker_h1', 'chrom_euchromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Gồm hai loại: Dị nhiễm sắc cấu trúc (constitutive — luôn nén như tâm động) và dị nhiễm sắc tùy nghi (facultative — có thể mở lại theo giai đoạn phát triển).',
    advancedNotesEn: 'Divided into constitutive heterochromatin (permanently silent repeats) and facultative heterochromatin (developmentally regulated).',
    validationStatus: 'verified',
  },

  chrom_histone_tails: {
    structureId: 'chrom_histone_tails',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Đuôi Histone & Biến đổi Biểu sinh (Ac · Me · P · Ub)',
    nameEn: 'Histone Tails & Epigenetic Modifications (Context-Dependent)',
    compositionVi: 'Các đuôi N-terminal linh động vươn ra ngoài hạt nucleosome mang các gốc Lysine (K), Arginine (R) và Serine (S) nhận gắn nhóm hóa học.',
    compositionEn: 'Protruding flexible histone N/C-terminal tails bearing Lysine, Arginine, and Serine sites for covalent epigenetic marks.',
    geometryVi: 'Các tua sợi nhỏ vươn ra khỏi lõi octamer kèm các thẻ hóa học Acetyl, Methyl, Phosphate, Ubiquitin.',
    geometryEn: 'Flexible terminal extensions projecting from the nucleosome core with chemical modification sites.',
    biologicalFunctionVi:
      'Mã hóa tín hiệu biểu sinh (Histone Code): Acetyl hóa mở chromatin; Methyl hóa tác dụng phụ thuộc vị trí (H3K4me3 mở vs H3K9me3/H3K27me3 khóa); Phosphoryl hóa & Ubiquitin hóa điều phối theo ngữ cảnh.',
    biologicalFunctionEn:
      'Encodes context-dependent chromatin states: Acetylation opens DNA; Methylation activates (H3K4me3) or represses (H3K9me3/H3K27me3) depending on residue; Phosphorylation & Ubiquitination signal repair/mitosis/transcription.',
    locationVi: 'Vươn ra khỏi bề mặt mọi hạt lõi nucleosome.',
    locationEn: 'Protruding radially from the nucleosome core particle.',
    scaleVi: 'Đuôi dài ~15–40 amino acid (~2–4 nm linh động).',
    scaleEn: '~15–40 residues projecting beyond the ~11 nm core.',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    pdbIds: ['1KX5'],
    nuclearFocusTarget: 'chromatin_nucleosome',
    chromatinDefaultLevel: 4,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['chrom_nucleosome', 'chrom_euchromatin', 'chrom_heterochromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Cảnh báo ngộ nhận: KHÔNG phải mọi phản ứng methyl hóa đều đóng gene, và cũng không phải mọi methyl hóa đều mở gene—tác động phụ thuộc hoàn toàn vào vị trí amino acid và phức hệ protein "đọc" (reader).',
    advancedNotesEn: 'Critical accuracy note: methylation effects are strictly site- and reader-dependent—never universally activating or repressing.',
    validationStatus: 'verified',
  },

  // Nucleolus Reference Tripartite Organization (U1.5 + P4 Molecular Subunits)
  nuc_nucleolus: {
    structureId: 'nuc_nucleolus',
    parentId: 'nucleus',
    childIds: [
      'nucleolus_fc',
      'nucleolus_rdna_pol1',
      'nucleolus_dfc',
      'nucleolus_5s_rrna_pol3',
      'nucleolus_gc',
      'nucleolus_pre40s',
      'nucleolus_pre60s',
    ],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Nhân con / Hạch nhân (Mô hình tham chiếu 3 vùng: FC · DFC · GC)',
    nameEn: 'Nucleolus (Reference Tripartite Organization: FC · DFC · GC)',
    compositionVi:
      'Thể tách pha lỏng–lỏng KHÔNG màng bọc gồm cụm rDNA (NOR), RNA Polymerase I, tiền-rRNA, snoRNP và protein ribosome chia theo mô hình tham chiếu 3 vùng: Trung tâm sợi (FC), Thành phần sợi dày (DFC) và Vùng hạt (GC).',
    compositionEn:
      'Non-membrane-bound biomolecular condensate organized in a reference tripartite model: Fibrillar Center (FC), Dense Fibrillar Component (DFC), and Granular Component (GC).',
    geometryVi:
      'Tổ chức phân lớp hướng tâm từ lõi rDNA/Pol I (FC) → vỏ chế biến tiền-rRNA (DFC) → vỏ hạt lắp ráp pre-40S/pre-60S (GC). Lưu ý: Số lượng và hình dạng có thể thay đổi theo loài và chu kỳ tế bào.',
    geometryEn:
      'Concentric reference compartments moving outward from FC through DFC to GC; shape and compartment count vary dynamically across species and metabolic states.',
    biologicalFunctionVi: 'Phiên mã tổng hợp tiền-rRNA (45S/47S), cắt/biến đổi rRNA (18S, 5.8S, 28S) và lắp ráp tiểu đơn vị tiền-ribosome 40S & 60S.',
    biologicalFunctionEn: 'Transcribes precursor rRNA, modifies/cleaves it via snoRNPs, and assembles pre-40S & pre-60S ribosomal subunits.',
    locationVi: 'Bên trong dịch nhân quanh các vùng tổ chức hạch nhân (NORs) của nhiễm sắc thể.',
    locationEn: 'Within nucleoplasm around chromosomal Nucleolar Organizer Regions (NORs).',
    scaleVi: 'Đường kính ~1–3 µm · RNA Pol I (PDB 8A43).',
    scaleEn: '~1–3 µm condensate diameter · Pol I (PDB 8A43).',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    pdbIds: ['8A43'],
    multiscaleDepthLabel: 'Level 2→3 Reference Model',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['nucleolus_fc', 'nucleolus_dfc', 'nucleolus_gc', 'ribosomes'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Hạch nhân được dựng theo mô hình tham chiếu 3 vùng kinh điển (FC/DFC/GC); một số tế bào phân chia thấp hoặc loài khác nhau có thể biểu hiện cấu hình 2 vùng hoặc nhiều hạch nhân hòa nhập.',
    advancedNotesEn: 'Presented as a canonical tripartite reference model rather than rigid universal geometry; nucleolar morphology adapts to cell type and transcription rate.',
    validationStatus: 'verified',
  },

  nucleolus_fc: {
    structureId: 'nucleolus_fc',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Trung tâm sợi (Fibrillar Center · FC)',
    nameEn: 'Fibrillar Center (FC — rDNA / NORs & RNA Pol I)',
    compositionVi: 'Các vòng DNA mã hóa rRNA (rDNA từ vùng NOR) cùng cụm enzyme RNA Polymerase I và nhân tố phiên mã UBF/RRN3.',
    compositionEn: 'Tandem rDNA gene repeats (NORs) enriched with RNA Polymerase I holoenzymes and UBF transcription factors.',
    geometryVi: 'Các lõi sợi sáng mật độ thấp nằm sâu ở trung tâm mỗi cụm hạch nhân.',
    geometryEn: 'Inner fibrillar hubs embedded inside the nucleolar core.',
    biologicalFunctionVi: 'Chứa trữ lượng rDNA và khởi phát phiên mã tiền-rRNA tại ranh giới tiếp giáp với vùng DFC.',
    biologicalFunctionEn: 'Houses rDNA templates and initiates Pol I pre-rRNA transcription at the FC/DFC boundary.',
    locationVi: 'Lõi trong cùng của cấu trúc hạch nhân tham chiếu.',
    locationEn: 'Innermost core zones of the tripartite nucleolus.',
    scaleVi: 'Vùng đường kính ~150–400 nm (Mô hình tham chiếu).',
    scaleEn: '~150–400 nm core regions (Reference model).',
    scalePrecision: 'illustrative',
    confidenceTag: 'measured',
    pdbIds: ['8A43'],
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_dfc', 'nuc_nucleolus'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'RNA Polymerase I (PDB 8A43) phiên mã liên tục tạo chuỗi tiền-rRNA khổng lồ dạng "cây thông Giáng sinh" tại rìa FC–DFC.',
    advancedNotesEn: 'RNA Pol I (PDB 8A43) executes rapid transcription at the FC–DFC interface.',
    validationStatus: 'verified',
  },

  nucleolus_dfc: {
    structureId: 'nucleolus_dfc',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Thành phần sợi dày (Dense Fibrillar Component · DFC)',
    nameEn: 'Dense Fibrillar Component (DFC — Pre-rRNA & snoRNP)',
    compositionVi: 'Các sợi tiền-rRNA mới sinh bọc dày đặc quanh FC cùng phức hệ snoRNP (Fibrillarin, Dyskerin) thực hiện methyl hóa và cắt nối.',
    compositionEn: 'Dense collar of nascent pre-rRNA transcripts complexed with snoRNP processing enzymes (Fibrillarin, Dyskerin).',
    geometryVi: 'Vành sợi đậm đặc bao bọc quanh lõi Trung tâm sợi (FC).',
    geometryEn: 'Dense concentric collar enveloping each Fibrillar Center.',
    biologicalFunctionVi: 'Biến đổi hóa học (2’-O-methyl hóa, pseudouridyl hóa) và cắt tách tiền-rRNA thành các đoạn 18S, 5.8S, 28S rRNA.',
    biologicalFunctionEn: 'Chemically modifies and cleaves primary pre-rRNA transcripts into 18S, 5.8S, and 28S rRNA intermediates.',
    locationVi: 'Lớp bao quanh trực tiếp Trung tâm sợi (FC).',
    locationEn: 'Intermediate collar surrounding the Fibrillar Center.',
    scaleVi: 'Lớp dày ~100–300 nm.',
    scaleEn: '~100–300 nm collar zone (Literature-derived).',
    scalePrecision: 'illustrative',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_fc', 'nucleolus_gc'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Các tiểu phần rRNA mới sinh chảy xuyên tâm từ ranh giới FC→DFC sang vùng GC trong quá trình trưởng thành.',
    advancedNotesEn: 'Pre-rRNAs undergo radial sorting outward from DFC into the Granular Component for subunit maturation.',
    validationStatus: 'verified',
  },

  nucleolus_gc: {
    structureId: 'nucleolus_gc',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Vùng hạt (Granular Component · GC — Lắp ráp Tiền-Ribosome)',
    nameEn: 'Granular Component (GC — Pre-40S & Pre-60S Assembly)',
    compositionVi: 'Hàng nghìn hạt tiền-ribosome 40S và 60S kết hợp từ rRNA đã cắt nối, 5S rRNA (từ Pol III) và protein ribosome nhập khẩu qua NPC.',
    compositionEn: 'Outer condensate packed with maturing pre-40S and pre-60S ribonucleoprotein particles containing imported ribosomal proteins and 5S rRNA.',
    geometryVi: 'Lớp vỏ hạt lấm tấm phía ngoài bao bọc cụm FC/DFC của hạch nhân.',
    geometryEn: 'Granular outer cortex enclosing the FC and DFC sub-zones.',
    biologicalFunctionVi: 'Hoàn thiện gấp cuộn và đóng gói các tiểu đơn vị tiền-40S và tiền-60S trước khi xuất qua lỗ màng nhân ra bào tương.',
    biologicalFunctionEn: 'Assembles and chaperones pre-40S and pre-60S ribosomal subunits prior to NPC nuclear export.',
    locationVi: 'Vùng ngoài cùng của hạch nhân tiếp xúc dịch nhân.',
    locationEn: 'Outer cortex of the nucleolus.',
    scaleVi: 'Các hạt tiền-ribosome ~15–25 nm.',
    scaleEn: '~15–25 nm pre-ribosomal particles.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_dfc', 'ribosomes', 'nuc_pores'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Tiểu đơn vị tiền-40S và tiền-60S được xuất tách rời qua NPC để ngăn dịch mã nhầm bên trong nhân.',
    advancedNotesEn: 'Pre-40S and pre-60S particles are exported separately through NPCs and only join around cytosolic mRNA.',
    validationStatus: 'verified',
  },

  nucleolus_rdna_pol1: {
    structureId: 'nucleolus_rdna_pol1',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Cụm Gen rDNA (NOR) & Enzyme RNA Polymerase I (PDB 8A43)',
    nameEn: 'rDNA NOR Repeats & RNA Polymerase I Holoenzymes (PDB 8A43)',
    compositionVi: 'Các bản sao lặp nối tiếp gen 45S/47S rDNA (tại vùng tổ chức hạch nhân NOR) cùng phức hệ RNA Polymerase I (14 tiểu phần) và UBF.',
    compositionEn: 'Tandemly repeated 45S/47S rDNA clusters (NORs) engaged by 14-subunit RNA Polymerase I complexes (PDB 8A43) and UBF.',
    geometryVi: 'Các vòng rDNA xoắn khuếch tán tại lõi FC với hàng chục phức hệ RNA Pol I trượt liên tục tạo chùm "cây thông Giáng sinh" tại rìa FC–DFC.',
    geometryEn: 'Looped rDNA templates lined by densely packed RNA Pol I complexes initiating pre-rRNA transcription at the FC–DFC boundary.',
    biologicalFunctionVi: 'Phiên mã duy nhất 3 trong 4 loại rRNA của ribosome (18S, 5.8S, 28S) dưới dạng một tiền-transcript dài (KHÔNG phiên mã 5S rRNA).',
    biologicalFunctionEn: 'Transcribes 18S, 5.8S, and 28S rRNAs as a single polycistronic pre-rRNA precursor (excludes 5S rRNA).',
    locationVi: 'Lõi Trung tâm sợi (FC) và mặt phân cách FC–DFC trong hạch nhân không màng.',
    locationEn: 'Fibrillar Center (FC) and FC–DFC interface.',
    scaleVi: 'Phức hệ Pol I ~600 kDa · rDNA ~43 kb/lặp · Số NOR tùy loài.',
    scaleEn: 'Pol I ~600 kDa (PDB 8A43) · NOR copy number varies across species.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['8A43'],
    accuracyClassificationVi: 'DỮ LIỆU TINH THỂ ĐO ĐẠC (PDB 8A43): Số vùng NOR thay đổi theo loài (người: 5 cặp; chuột/thực vật khác nhau).',
    accuracyClassificationEn: 'MEASURED CRYO-EM (PDB 8A43): Chromosomal NOR locus count and rDNA repeat size vary significantly across eukaryotes.',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['nucleolus_fc', 'nucleolus_dfc'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Ở người nằm trên nhánh ngắn 5 cặp NST tâm đầu (13, 14, 15, 21, 22); ở Arabidopsis thaliana nằm ở 2 vùng NOR (NST 2 và 4).',
    advancedNotesEn: 'Human NORs reside on acrocentric chromosomes 13, 14, 15, 21, 22; plant Arabidopsis thaliana harbors NOR2 and NOR4.',
    validationStatus: 'verified',
  },

  nucleolus_5s_rrna_pol3: {
    structureId: 'nucleolus_5s_rrna_pol3',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: '5S rRNA Ngoài Hạch nhân (Phiên mã bởi RNA Pol III)',
    nameEn: 'Extranucleolar 5S rRNA (Transcribed by RNA Polymerase III)',
    compositionVi: 'Chuỗi ~120 nucleotide 5S rRNA được RNA Polymerase III tổng hợp tại các cụm gen ngoài hạch nhân (nucleoplasm), gắn TFIIIA/RPL5 trước khi nhập vào GC.',
    compositionEn: '~120-nt 5S rRNA transcribed by nucleoplasmic RNA Polymerase III outside the Fibrillar Center, then chaperoned (5S RNP with RPL5/RPL11) into the GC.',
    geometryVi: 'Nằm tại cụm gen trong dịch nhân bên ngoài hạch nhân rồi di chuyển qua rìa vào Vùng hạt (GC) để ghép vào tiền-60S.',
    geometryEn: 'Synthesized in extranucleolar nucleoplasm before diffusing radially into the Granular Component (GC) to join pre-60S.',
    biologicalFunctionVi: 'Thành phần RNA thiết yếu của tiểu đơn vị lớn 60S; phức hệ trung gian 5S RNP (5S rRNA–RPL5–RPL11) còn cảm biến stress hạch nhân qua p53/MDM2.',
    biologicalFunctionEn: 'Essential RNA scaffold of the large 60S ribosomal subunit; also serves as a nucleolar stress sensor (5S RNP) regulating MDM2/p53.',
    locationVi: 'Phiên mã NGOÀI hạch nhân (dịch nhân bởi Pol III) → Nhập vào Vùng hạt (GC).',
    locationEn: 'Transcribed OUTSIDE FC by RNA Pol III in nucleoplasm → Imported into Granular Component (GC).',
    scaleVi: '~120 nucleotide · Thành phần của tiểu đơn vị 60S.',
    scaleEn: '~120 nt RNA module · Integrated into Pre-60S.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'literature_derived',
    accuracyClassificationVi: 'CHÚ Ý SINH HỌC CHÍNH XÁC: 5S rRNA KHÔNG do RNA Pol I trong FC phiên mã—bắt buộc do RNA Pol III ngoài hạch nhân tổng hợp.',
    accuracyClassificationEn: 'SCIENTIFIC BOUNDARY: 5S rRNA is transcribed by RNA Pol III OUTSIDE the nucleolar FC (NOT by Pol I), then imported into GC.',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_gc', 'nucleolus_pre60s'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Đây là điểm phân biệt quan trọng bậc nhất khi học sinh tổng hợp ribosome: Pol I (trong FC) chỉ làm 18S, 5.8S, 28S; Pol III (ngoài hạch nhân) làm 5S rRNA.',
    advancedNotesEn: 'Prevents a classic textbook misconception: RNA Pol I inside FC makes 18S/5.8S/28S rRNAs, whereas extranucleolar RNA Pol III produces 5S rRNA.',
    validationStatus: 'verified',
  },

  nucleolus_pre40s: {
    structureId: 'nucleolus_pre40s',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Tiểu đơn vị Tiền-40S (Pre-40S · Xuất khẩu Độc lập)',
    nameEn: 'Pre-40S Small Ribosomal Subunit (Independent CRM1 Export)',
    compositionVi: '18S rRNA trưởng thành + ~33 protein ribosome tiểu phần nhỏ (RPS) + nhân tố lắp ráp tạm thời (Dim1, Nob1, Rio2).',
    compositionEn: 'Mature 18S rRNA + ~33 small-subunit ribosomal proteins (RPS) bound to transient assembly factors and CRM1/Ran-GTP export adaptors.',
    geometryVi: 'Hạt RNP hình cầu nhỏ gọn (~20 nm) được lắp ráp ở Vùng hạt (GC) và đi riêng rẽ qua lỗ màng nhân.',
    geometryEn: 'Compact ~20 nm RNP subunit assembled in the GC and exported separately from Pre-60S.',
    biologicalFunctionVi: 'Tiền thân tiểu đơn vị nhỏ 40S giải mã bộ ba mã sao mRNA ở bào tương (hoàn thiện cắt 20S→18S bước cuối ngay ngoài bào tương).',
    biologicalFunctionEn: 'Precursor to the cytosolic mRNA-decoding 40S subunit; undergoes final 3′ cleavage in cytosol to gain translational competence.',
    locationVi: 'Lắp ráp tại Vùng hạt (GC) → Xuất riêng qua NPC nhờ CRM1/Ran-GTP → Bào tương.',
    locationEn: 'Assembled in GC → Independently exported via NPC (CRM1/Ran-GTP) → Cytosol.',
    scaleVi: '~20 nm · ~1.4 MDa · Xuất tách rời khỏi Pre-60S.',
    scaleEn: '~20 nm · ~1.4 MDa · Separate NPC export route.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_gc', 'nuc_pores', 'ribosomes'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Xuất tách rời Pre-40S và Pre-60S cùng cơ chế khóa trung tâm hoạt động giúp ngăn dịch mã sai trên tiền-mRNA chưa cắt intron trong nhân.',
    advancedNotesEn: 'Separate NPC export prevents assembly of active 80S ribosomes inside the nucleus where unspliced pre-mRNAs reside.',
    validationStatus: 'verified',
  },

  nucleolus_pre60s: {
    structureId: 'nucleolus_pre60s',
    parentId: 'nuc_nucleolus',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Tiểu đơn vị Tiền-60S (Pre-60S · Chứa 5S rRNA · Xuất Độc lập)',
    nameEn: 'Pre-60S Large Ribosomal Subunit (28S+5.8S+5S rRNA · Separate Export)',
    compositionVi: '28S rRNA + 5.8S rRNA (từ Pol I) + 5S rRNA (nhập từ Pol III) + ~47 protein ribosome (RPL) + Nmd3-CRM1/Ran-GTP.',
    compositionEn: '28S + 5.8S rRNAs (Pol I) + 5S rRNA (extranucleolar Pol III) + ~47 large-subunit ribosomal proteins + Nmd3/CRM1/Ran-GTP export machinery.',
    geometryVi: 'Hạt RNP lớn (~25 nm) chứa rãnh tổng hợp cầu nối peptide; xuất riêng qua kênh trung tâm NPC sau Pre-40S.',
    geometryEn: '~25 nm RNP precursor containing the nascent peptidyl transferase core, exported independently through NPCs.',
    biologicalFunctionVi: 'Tiền thân tiểu đơn vị lớn 60S xúc tác liên kết peptide ngoài bào tương sau khi tháo rời các nhân tố khóa eIF6/Nmd3.',
    biologicalFunctionEn: 'Precursor to the catalytic 60S peptidyl-transferase subunit; joins 40S only after cytosolic anti-association factors (eIF6) release.',
    locationVi: 'Lắp ráp tại Vùng hạt (GC) → Xuất riêng qua NPC (Nmd3 + CRM1 + Ran-GTP) → Bào tương.',
    locationEn: 'GC assembly → Separate NPC translocation (Nmd3/CRM1/Ran-GTP) → Cytosol.',
    scaleVi: '~25 nm · ~2.8 MDa · Xuất tách rời khỏi Pre-40S.',
    scaleEn: '~25 nm · ~2.8 MDa · Independent NPC transit.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'nucleolus_tripartite',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_gc', 'nucleolus_5s_rrna_pol3', 'nuc_pores', 'ribosomes'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Thụ thể CRM1 kết hợp Ran-GTP bám lên adaptor Nmd3 trên bề mặt Pre-60S để vượt qua hàng rào FG-Nup ra bào tương.',
    advancedNotesEn: 'Pre-60S engages Nmd3 adaptor, CRM1 exportin, and Ran-GTP to traverse the FG-Nup hydrogel separately from Pre-40S.',
    validationStatus: 'verified',
  },

  // Nucleoplasm & Non-Membrane-Bound Nuclear Bodies (U1.6)
  nuc_nucleoplasm: {
    structureId: 'nuc_nucleoplasm',
    parentId: 'nucleus',
    childIds: [
      'nuc_chromatin_territories',
      'nuc_body_speckles',
      'nuc_body_cajal',
      'nuc_body_pml',
      'tx_capping_complex',
      'tx_spliceosome_u_snrnps',
      'tx_cleavage_polya',
      'tx_pol_iii_trna_loci',
    ],
    level: 3,
    structureType: 'substructure',
    nameVi: 'Dịch nhân có tổ chức & Các Thể nhân (Nuclear Bodies)',
    nameEn: 'Nucleoplasm & Non-Membrane-Bound Nuclear Bodies',
    compositionVi: 'Chất nền nhân giàu NTP, ion Mg²⁺, enzyme nhân đôi/phiên mã, tổ chức thành các lãnh thổ NST và các thể tách pha không màng (Nuclear Speckles, Cajal Bodies, PML Bodies).',
    compositionEn: 'Aqueous nuclear matrix housing chromosome territories and non-membrane-bound phase-separated Nuclear Bodies (Speckles, Cajal, PML).',
    geometryVi: 'Không gian nội nhân có cấu trúc phân vùng rõ rệt thay cho vùng lỏng đồng nhất trống rỗng.',
    geometryEn: 'Compartmentalized internal nuclear milieu organizing chromatin territories and distinct dynamic condensates.',
    biologicalFunctionVi: 'Cung cấp nguyên liệu sinh hóa và tập trung cục bộ bộ máy cắt nối RNA, lắp ráp snRNP và điều hòa stress nhân.',
    biologicalFunctionEn: 'Coordinates spatial hubs for mRNA splicing, snRNP assembly, and stress/chromatin regulation.',
    locationVi: 'Toàn bộ khoang bên trong vỏ nhân và lá nhân.',
    locationEn: 'Entire nuclear lumen enclosed by the nuclear lamina.',
    scaleVi: 'Khoang nhân ~5–10 µm.',
    scaleEn: 'Nuclear lumen ~5–10 µm.',
    scalePrecision: 'estimated',
    confidenceTag: 'literature_derived',
    multiscaleDepthLabel: 'Level 2 Subcellular',
    nuclearFocusTarget: 'nuclear_bodies',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['gene_expression', 'chromatin_remodeling'],
    relatedStructureIds: ['nuc_body_speckles', 'nuc_body_cajal', 'nuc_body_pml'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Các thể nhân không có màng lipid bao bọc; chúng duy trì ranh giới thông qua cơ chế tách pha lỏng–lỏng (LLPS) của protein giàu vùng rối.',
    advancedNotesEn: 'Nuclear bodies lack lipid membranes and self-organize via liquid–liquid phase separation (LLPS).',
    validationStatus: 'verified',
  },

  nuc_chromatin_territories: {
    structureId: 'nuc_chromatin_territories',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Lãnh thổ Nhiễm sắc thể (Chromosome Territories)',
    nameEn: 'Chromosome Territories & Interchromatin Domains',
    compositionVi: 'Vùng phân bố riêng biệt của từng nhiễm sắc thể trong kì trung gian xen kẽ các khe gian nhiễm sắc.',
    compositionEn: 'Discrete spatial territories occupied by individual interphase chromosomes separated by interchromatin channels.',
    geometryVi: 'Các vùng 3D liền kề lấp đầy dịch nhân với rìa hoạt động tiếp xúc trực tiếp các thể nhân.',
    geometryEn: 'Non-random 3D nuclear zones bounding interchromatin conduits.',
    biologicalFunctionVi: 'Giảm rối xoắn giữa các nhiễm sắc thể khác nhau và tối ưu hóa xác suất tiếp xúc enhancer–promoter nội miền (TADs).',
    biologicalFunctionEn: 'Minimizes inter-chromosomal entanglement and concentrates cis-regulatory enhancer–promoter contacts.',
    locationVi: 'Phân bố khắp khoang dịch nhân.',
    locationEn: 'Distributed across the nuclear interior.',
    scaleVi: 'Mỗi lãnh thổ ~1–3 µm.',
    scaleEn: '~1–3 µm per chromosome territory (Illustrative).',
    scalePrecision: 'illustrative',
    confidenceTag: 'illustrative',
    nuclearFocusTarget: 'nuclear_bodies',
    chromatinDefaultLevel: 7,
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['chromatin_remodeling'],
    relatedStructureIds: ['nuc_chromatin', 'nuc_body_speckles'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Các nhiễm sắc thể giàu gene thường nằm hướng vào trung tâm nhân hơn so với các nhiễm sắc thể nghèo gene (nằm sát lá nhân).',
    advancedNotesEn: 'Gene-dense chromosomes preferentially localize toward the nuclear interior compared to gene-poor peripheral chromosomes.',
    validationStatus: 'illustrative',
  },

  nuc_body_speckles: {
    structureId: 'nuc_body_speckles',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Thể Đốm nhân (Nuclear Speckles · Dự trữ Spliceosome)',
    nameEn: 'Nuclear Speckles (Interchromatin Granule Clusters)',
    compositionVi: 'Thể tách pha KHÔNG màng bọc giàu nhân tố cắt nối tiền-mRNA (SR proteins, snRNP, SON, SRRM2).',
    compositionEn: 'Non-membrane-bound condensates enriched in pre-mRNA splicing factors (SR proteins, snRNPs, SON/SRRM2 scaffolds).',
    geometryVi: 'Các cụm hạt bất định hình đường kính ~0.5–1.5 µm phân bố cạnh vùng nguyên nhiễm sắc đang phiên mã mạnh.',
    geometryEn: 'Irregular ~0.5–1.5 µm clusters juxtaposed with transcriptionally active euchromatin.',
    biologicalFunctionVi: 'Dự trữ, tái chế và cung cấp nhanh bộ máy cắt intron / nối exon cho các gene phiên mã cường độ cao gần kề.',
    biologicalFunctionEn: 'Stores, modifies, and supplies splicing machinery to adjacent actively transcribing genes.',
    locationVi: 'Các khe gian nhiễm sắc trong dịch nhân.',
    locationEn: 'Interchromatin spaces inside the nucleoplasm.',
    scaleVi: 'Đường kính minh họa ~0.5–1.5 µm.',
    scaleEn: '~0.5–1.5 µm (Illustrative / Literature-derived).',
    scalePrecision: 'illustrative',
    confidenceTag: 'illustrative',
    nuclearFocusTarget: 'nuclear_bodies',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['gene_expression'],
    relatedStructureIds: ['nuc_body_cajal', 'chrom_euchromatin'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Mô hình minh họa tách pha không màng; số lượng đốm thường ~20–50 cụm mỗi nhân động/thực vật.',
    advancedNotesEn: 'Illustrative non-membrane-bound condensate model; typically ~20–50 dynamic speckles per nucleus.',
    validationStatus: 'illustrative',
  },

  nuc_body_cajal: {
    structureId: 'nuc_body_cajal',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Thể Cajal (Cajal Bodies · Lắp ráp snRNP & snoRNP)',
    nameEn: 'Cajal Bodies (snRNP & Telomerase Biogenesis Hubs)',
    compositionVi: 'Thể hình cầu KHÔNG màng bọc giàu protein khung Coilin, SMN và các RNA hạt nhân nhỏ (snRNA / scaRNA).',
    compositionEn: 'Non-membrane-bound spherical bodies anchored by Coilin and SMN scaffolds, rich in nascent snRNPs and scaRNAs.',
    geometryVi: 'Các cầu nhỏ gọn (~0.3–1.0 µm) thường nằm gần hạch nhân và cụm gene histone/snRNA.',
    geometryEn: 'Compact ~0.3–1.0 µm spheres often associated with the nucleolar periphery.',
    biologicalFunctionVi: 'Lắp ráp, biến đổi hóa học và trưởng thành phức hệ snRNP (tiền chất của spliceosome) và snoRNP cho hạch nhân.',
    biologicalFunctionEn: 'Coordinates modification and assembly of spliceosomal snRNPs and nucleolar snoRNPs.',
    locationVi: 'Dịch nhân, thường tiếp giáp rìa hạch nhân.',
    locationEn: 'Nucleoplasm, frequently adjacent to the nucleolus.',
    scaleVi: 'Đường kính minh họa ~0.3–1.0 µm.',
    scaleEn: '~0.3–1.0 µm (Illustrative).',
    scalePrecision: 'illustrative',
    confidenceTag: 'illustrative',
    nuclearFocusTarget: 'nuclear_bodies',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['ribosome_biogenesis', 'gene_expression'],
    relatedStructureIds: ['nuc_body_speckles', 'nuc_nucleolus'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Thể hiện rõ tính liên kết vùng chức năng: snRNP hoàn thiện ở thể Cajal sẽ luân chuyển tới thể đốm nhân (Nuclear Speckles).',
    advancedNotesEn: 'Functionally feeds mature snRNPs to nuclear speckles and snoRNPs to the nucleolus.',
    validationStatus: 'illustrative',
  },

  nuc_body_pml: {
    structureId: 'nuc_body_pml',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'substructure',
    nameVi: 'Thể PML / Nhạy Stress nhân (PML Nuclear Bodies)',
    nameEn: 'PML Nuclear Bodies (Stress, SUMOylation & Genome Defense)',
    compositionVi: 'Vỏ cầu protein không màng bọc (đặc trưng protein PML gắn SUMO ở động vật có xương sống; các thể tương đồng đáp ứng stress nhân ở sinh vật khác).',
    compositionEn: 'Non-membrane-bound hollow proteinaceous spheres (SUMOylated PML shells in vertebrates) regulating stress & chromatin.',
    geometryVi: 'Các vòng/vỏ cầu rỗng cỡ ~0.2–1.0 µm nằm rải rác trong dịch nhân.',
    geometryEn: '~0.2–1.0 µm spherical protein shells dispersed in nucleoplasm.',
    biologicalFunctionVi: 'Tập trung enzyme gắn SUMO, điều hòa sửa chữa đứt gãy DNA, đáp ứng stress tế bào và kiểm soát lão hóa/kháng virus.',
    biologicalFunctionEn: 'Coordinates protein SUMOylation, DNA damage response, viral defense, and transcription factor buffering.',
    locationVi: 'Phân bố rải rác trong dịch nhân.',
    locationEn: 'Dispersed across interchromatin nucleoplasm.',
    scaleVi: 'Đường kính minh họa ~0.2–1.0 µm.',
    scaleEn: '~0.2–1.0 µm (Illustrative).',
    scalePrecision: 'illustrative',
    confidenceTag: 'illustrative',
    nuclearFocusTarget: 'nuclear_bodies',
    presenceConditions: {
      cellKinds: ['animal', 'plant'],
      excludedNoteVi: 'PML điển hình đặc trưng động vật; thực vật có các thể đáp ứng ánh sáng/stress nhân tương đồng.',
      excludedNoteEn: 'Canonical PML bodies occur in vertebrates; plants form analogous nuclear stress/photobodies.',
    },
    associatedProcesses: ['chromatin_remodeling', 'cell_signaling'],
    relatedStructureIds: ['nuc_nucleoplasm', 'nuc_chromatin_territories'],
    scientificReferencesVi: SGK_U1_VI,
    scientificReferencesEn: SGK_U1_EN,
    advancedNotesVi: 'Trong hồ sơ Thực vật, mục này minh họa khái quát nhóm thể stress nhân tương đồng (plant nuclear stress/photobodies).',
    advancedNotesEn: 'In Plant Cell view, serves as an illustrative nuclear stress/photobody compartment model.',
    validationStatus: 'illustrative',
    plantSpecificNoteVi: 'Ở thực vật, các thể nhân tách pha (như photobodies phytochrome) thực hiện điều hòa ánh sáng và đáp ứng stress tương đồng.',
    plantSpecificNoteEn: 'Plants organize analogous nuclear photobodies and stress condensates instead of vertebrate PML.',
  },
  ...P6_REPLICATION_NODES,
  ...P7_TRANSCRIPTION_NODES,
  ...P8_CELL_CYCLE_NODES,
};

export const U1_NUCLEAR_ACTIVITIES: Record<NuclearActivityKind, CellularActivityDefinition> = {
  nuclear_transport: {
    processId: 'nuclear_transport',
    implementedInWave: 1,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '8. Vận chuyển qua Lỗ màng nhân (4 Cơ chế: Thụ động · NLS · NES · RNA)',
    titleEn: '8. Nucleocytoplasmic Transport (4 Modules: Passive · NLS · NES · RNA)',
    subtitleVi:
      'Mô phỏng 4 tuyến qua NPC: (A) Khuếch tán thụ động <40 kDa hai chiều, (B) Nhập nhân NLS + Importin, (C) Xuất nhân NES + CRM1/Ran-GTP, và (D) Xuất mRNA/mRNP qua NXF1/NXT1 + Dbp5.',
    subtitleEn:
      'Four distinct NPC pathways: (A) Passive <40 kDa diffusion, (B) NLS Import, (C) NES/CRM1 Export, and (D) Processed mRNA/RNP export via NXF1/NXT1 + Dbp5.',
    initialStateVi: 'Phức hệ Cargo–Thụ thể chuẩn bị tiếp xúc sợi tế bào chất hoặc giỏ nhân của lỗ màng nhân (~40–55 nm).',
    initialStateEn: 'Cargo–transport factor complexes poised at cytoplasmic filaments or nuclear basket of the ~40–55 nm NPC lumen.',
    components: [
      'nuc_pores',
      'npc_cytoplasmic_ring',
      'npc_inner_ring',
      'npc_central_channel',
      'npc_fg_nucleoporins',
      'npc_cytoplasmic_filaments',
      'npc_nuclear_basket',
      'npc_membrane_nups',
      'npc_ran_transport_complex',
      'nuc_envelope',
    ],
    stages: [
      {
        id: 'nt_recognition',
        order: 1,
        startProgress: 0,
        endProgress: 0.25,
        compartmentVi: 'Cửa vào NPC (Sợi bào tương hoặc Giỏ nhân)',
        compartmentEn: 'NPC Entry Zone (Cytoplasmic Filaments or Nuclear Basket)',
        titleVi: 'Giai đoạn 1: Nhận diện tín hiệu NLS / NES hoặc Đóng gói mRNP',
        titleEn: 'Stage 1: Signal Recognition (NLS / NES / mRNP Adaptor)',
        descriptionVi:
          'Cargo-NLS gắn Importin ở bào tương; Cargo-NES gắn CRM1 + Ran-GTP trong nhân; mRNA trưởng thành gắn NXF1/NXT1 tại giỏ nhân để kiểm tra cắt nối intron.',
        descriptionEn:
          'NLS cargo binds Importin in cytosol; NES cargo recruits CRM1 + Ran-GTP in nucleus; spliced mRNA binds NXF1/NXT1 and undergoes basket QC.',
        activeStructureIds: ['npc_cytoplasmic_filaments', 'npc_nuclear_basket', 'npc_ran_transport_complex'],
      },
      {
        id: 'nt_fg_passage',
        order: 2,
        startProgress: 0.25,
        endProgress: 0.62,
        compartmentVi: 'Kênh trung tâm (~40 nm · Lưới gel FG-Nup)',
        compartmentEn: 'NPC Central Channel (~40 nm FG-Nup Mesh)',
        titleVi: 'Giai đoạn 2: Xuyên qua sàng chọn lọc FG-Nucleoporin',
        titleEn: 'Stage 2: Selective Passage Through FG-Nup Barrier',
        descriptionVi:
          'Phức hệ thụ thể–cargo (Importin, CRM1 hoặc NXF1) trượt qua mạng lặp FG-Nup kỵ nước, trong khi phân tử trơ >40 kDa không có thụ thể bị giữ lại.',
        descriptionEn:
          'Transport receptors (Importin, CRM1, NXF1) transiently partition through hydrophobic FG repeats, whereas inert solutes >40 kDa are excluded.',
        activeStructureIds: ['npc_central_channel', 'npc_fg_nucleoporins', 'nuc_pores'],
      },
      {
        id: 'nt_ran_switch',
        order: 3,
        startProgress: 0.62,
        endProgress: 1.0,
        compartmentVi: 'Bể Ran-GTP (Nhân) / RanGAP & Dbp5 (Bào tương)',
        compartmentEn: 'Nuclear Ran-GTP Release / Cytosolic RanGAP & Dbp5 Release',
        titleVi: 'Giai đoạn 3: Giải phóng hàng định hướng (Ran-GTP hoặc Dbp5)',
        titleEn: 'Stage 3: Directional Cargo Release & Receptor Recycling',
        descriptionVi:
          'Ran-GTP trong nhân tách Cargo-NLS khỏi Importin; RanGAP tại sợi NPC giải phóng Cargo-NES; ATP-helicase Dbp5 ở Nup214 tách NXF1 khỏi mRNA ngoài bào tương.',
        descriptionEn:
          'Nuclear Ran-GTP releases NLS cargo from Importin; cytosolic RanGAP dissociates CRM1; Nup214-tethered Dbp5 strips NXF1 to release exported mRNA.',
        activeStructureIds: ['npc_ran_transport_complex', 'npc_nuclear_basket', 'npc_cytoplasmic_filaments'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'nt_recognition',
        toStageId: 'nt_fg_passage',
        conditionVi: 'Thụ thể Karyopherin / NXF1 khớp cargo hoặc phân tử <40 kDa',
        conditionEn: 'Receptor engaged with cargo or small solute <40 kDa',
      },
      {
        fromStageId: 'nt_fg_passage',
        toStageId: 'nt_ran_switch',
        conditionVi: 'Gradient Ran-GTP hoạt động (NLS/NES) hoặc ATP-Dbp5 (mRNA)',
        conditionEn: 'Active nuclear Ran-GTP gradient (NLS/NES) or cytosolic Dbp5 (mRNA)',
      },
    ],
    parameters: [
      {
        id: 'npcDirection',
        labelVi: 'Module & Cơ chế vận chuyển',
        labelEn: 'Transport Module & Mechanism',
        kind: 'select',
        options: [
          { value: 'passive_small', labelVi: 'A. Khuếch tán thụ động (<40 kDa)', labelEn: 'A. Passive Diffusion (<40 kDa)' },
          { value: 'import', labelVi: 'B. Nhập nhân (NLS + Importin)', labelEn: 'B. Nuclear Import (NLS + Importin)' },
          { value: 'export', labelVi: 'C. Xuất nhân (NES + CRM1 + Ran-GTP)', labelEn: 'C. Nuclear Export (NES + CRM1)' },
          { value: 'rna_export', labelVi: 'D. Xuất khẩu RNA/RNP (NXF1 + Dbp5)', labelEn: 'D. RNA/RNP Export (NXF1 + Dbp5)' },
        ],
        defaultValue: 'import',
      },
      {
        id: 'ranGradientActive',
        labelVi: 'Bật Gradient Ran-GTP / Ran-GDP',
        labelEn: 'Ran-GTP / Ran-GDP Gradient Active',
        kind: 'boolean',
        defaultValue: true,
      },
      {
        id: 'cargoSizeKDa',
        labelVi: 'Kích thước phân tử Cargo (kDa)',
        labelEn: 'Cargo Molecular Mass (kDa)',
        kind: 'range',
        min: 10,
        max: 120,
        step: 5,
        unit: 'kDa',
        defaultValue: 65,
      },
    ],
    outputsVi: 'Nhập protein NLS, xuất protein NES/tiền-ribosome và xuất khẩu mRNP định hướng một chiều (*Động học minh họa).',
    outputsEn: 'Directional NLS import, NES/pre-ribosome export, and mRNP export (*Illustrative simplified kinetics).',
    biologicalConstraintsVi: [
      'Giới hạn khuếch tán thụ động qua lưới FG-Nup là ~40 kDa: phân tử >40 kDa không có thụ thể sẽ bị chặn.',
      'Nhập NLS và Xuất NES phụ thuộc gradient Ran-GTP cao trong nhân / Ran-GDP cao ngoài bào tương.',
      'Xuất khẩu mRNA trưởng thành dùng phức hệ NXF1/NXT1 và ATP-helicase Dbp5 tại cửa bào tương (khác cơ chế Ran-GTP của CRM1).',
    ],
    biologicalConstraintsEn: [
      'Passive diffusion through FG-Nup hydrogel cuts off near ~40 kDa.',
      'Collapsing the Ran-GTP/Ran-GDP gradient arrests karyopherin-mediated NLS import and NES/CRM1 export.',
      'Bulk mRNA export utilizes NXF1/NXT1 and Dbp5 ATP-dependent remodeling rather than direct Ran-GTP cycling.',
    ],
    validationRules: [
      'Passive diffusion of >40 kDa cargo triggers FG-Nup barrier rejection.',
      'Disabling Ran-GTP gradient halts active Importin/Exportin cargo release.',
      'RNA export route engages NXF1/NXT1 and Dbp5 at cytoplasmic filaments.',
    ],
    scientificRefVi: SGK_U1_VI,
    scientificRefEn: SGK_U1_EN,
  },

  chromatin_remodeling: {
    processId: 'chromatin_remodeling',
    implementedInWave: 1,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '9. Tái cấu trúc Chất nhiễm sắc & Đóng/Mở Gene',
    titleEn: '9. Chromatin Remodeling & Epigenetic Accessibility',
    subtitleVi:
      'Chuyển đổi giữa Nguyên nhiễm sắc giãn mở (euchromatin — promoter lộ thiên cho RNA Pol II) và Dị nhiễm sắc cô đặc (heterochromatin — neo lá nhân, Histone H1 khóa chặt).',
    subtitleEn:
      'Dynamic switching between open euchromatin (acetylated tails, exposed DNA) and condensed heterochromatin (H1 compaction, lamina tethering).',
    initialStateVi: 'Sợi nucleosome ~147 bp với trạng thái đuôi histone và mức độ bám Histone H1 có thể điều chỉnh.',
    initialStateEn: '147-bp nucleosome array modulated by histone acetylation, H1 binding, and chromatin remodelers.',
    components: [
      'nuc_chromatin',
      'chrom_nucleosome',
      'chrom_linker_h1',
      'chrom_euchromatin',
      'chrom_heterochromatin',
      'chrom_histone_tails',
    ],
    stages: [
      {
        id: 'cr_epigenetic',
        order: 1,
        startProgress: 0,
        endProgress: 0.34,
        compartmentVi: 'Đuôi N-terminal Histone (H3 / H4)',
        compartmentEn: 'Histone N-Terminal Tails',
        titleVi: 'Giai đoạn 1: Gắn dấu ấn Biểu sinh (HAT / HDAC / HMT)',
        titleEn: 'Stage 1: Histone Tail Modification Switch',
        descriptionVi:
          'Enzyme HAT gắn nhóm Acetyl trung hòa điện dương Lysine làm lỏng lực hút DNA; ngược lại, H3K9me3/H3K27me3 tuyển mộ phức hệ nén chặt.',
        descriptionEn:
          'HAT acetylation neutralizes Lysine positive charges to loosen DNA wrapping, whereas H3K9me3/H3K27me3 recruit silencing readers.',
        activeStructureIds: ['chrom_histone_tails', 'chrom_nucleosome'],
      },
      {
        id: 'cr_spacing',
        order: 2,
        startProgress: 0.34,
        endProgress: 0.68,
        compartmentVi: 'Chuỗi Nucleosome & DNA Cầu nối + Histone H1',
        compartmentEn: 'Nucleosome Array & Linker H1',
        titleVi: 'Giai đoạn 2: Giãn khoảng cách Nucleosome hoặc Khép góc H1',
        titleEn: 'Stage 2: Nucleosome Sliding & H1 Compaction Toggle',
        descriptionVi:
          'Phức hệ tái cấu trúc phụ thuộc ATP trượt/tháo Histone H1 mở rộng DNA cầu nối ở nguyên nhiễm sắc, hoặc xếp sít đóng gói thành cụm dị nhiễm sắc.',
        descriptionEn:
          'ATP-dependent remodelers evict H1 and slide octamers to expose regulatory DNA in euchromatin, or compact fibers into heterochromatin.',
        activeStructureIds: ['chrom_linker_h1', 'chrom_euchromatin', 'chrom_heterochromatin'],
      },
      {
        id: 'cr_promoter_access',
        order: 3,
        startProgress: 0.68,
        endProgress: 1.0,
        compartmentVi: 'Miền Nhân (Khoang trong vs Rìa Lá nhân)',
        compartmentEn: 'Nuclear Interior vs. Peripheral Lamina',
        titleVi: 'Giai đoạn 3: Tiếp cận RNA Pol II hoặc Khóa Im lặng',
        titleEn: 'Stage 3: Transcriptional Competence Outcome',
        descriptionVi:
          'Ở trạng thái Nguyên nhiễm sắc mở, nhân tố phiên mã & RNA Pol II bám promoter bật biểu hiện gene; ở Dị nhiễm sắc nén, promoter bị che khuất hoàn toàn.',
        descriptionEn:
          'Open euchromatin permits RNA Pol II promoter recruitment; condensed lamina-tethered heterochromatin enforces transcriptional silencing.',
        activeStructureIds: ['chrom_euchromatin', 'chrom_heterochromatin', 'nuc_lamina'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'cr_epigenetic',
        toStageId: 'cr_spacing',
        conditionVi: 'Acetyl hóa đuôi & tháo H1 → mở khoảng cách nucleosome',
        conditionEn: 'Tail acetylation + H1 release expands linker accessibility',
      },
      {
        fromStageId: 'cr_spacing',
        toStageId: 'cr_promoter_access',
        conditionVi: 'Tạo vùng trống nucleosome (NFR) cho phép RNA Pol II bám',
        conditionEn: 'Nucleosome-free region allows transcription initiation',
      },
    ],
    parameters: [
      {
        id: 'chromatinState',
        labelVi: 'Trạng thái Chất nhiễm sắc',
        labelEn: 'Chromatin State',
        kind: 'select',
        options: [
          { value: 'euchromatin', labelVi: 'Nguyên nhiễm sắc (Giãn · Bật phiên mã)', labelEn: 'Euchromatin (Open · Active)' },
          { value: 'heterochromatin', labelVi: 'Dị nhiễm sắc (Nén · Khóa gene)', labelEn: 'Heterochromatin (Condensed · Silent)' },
        ],
        defaultValue: 'euchromatin',
      },
      {
        id: 'histoneAcetylated',
        labelVi: 'Acetyl hóa đuôi Histone (HAT)',
        labelEn: 'Histone Tail Acetylation (HAT)',
        kind: 'boolean',
        defaultValue: true,
      },
      {
        id: 'histoneH1Bound',
        labelVi: 'Gắn Histone cầu nối H1',
        labelEn: 'Linker Histone H1 Bound',
        kind: 'boolean',
        defaultValue: false,
      },
      {
        id: 'remodelingAction',
        labelVi: 'Tác động SWI/SNF phụ thuộc ATP',
        labelEn: 'ATP-Dependent Remodeling Action',
        kind: 'select',
        options: [
          { value: 'none', labelVi: 'Tĩnh (Không đẩy)', labelEn: 'Baseline' },
          { value: 'slide', labelVi: 'Trượt Octamer (ISWI)', labelEn: 'Slide Octamer' },
          { value: 'reposition', labelVi: 'Định vị Pha xoắn', labelEn: 'Reposition / Phase' },
          { value: 'evict', labelVi: 'Tháo rời Octamer (Mở NFR)', labelEn: 'Evict Core → NFR' },
        ],
        defaultValue: 'none',
      },
    ],
    outputsVi: 'Điều hòa đóng/mở tiếp cận promoter và bảo tồn mật độ nén DNA nhân thực.',
    outputsEn: 'Modulates promoter accessibility and higher-order DNA packaging.',
    biologicalConstraintsVi: [
      'Histone H1 khóa chặt làm tăng nén cơ học và giảm tiếp cận nhân tố phiên mã ngay cả khi cấu trúc lõi ~147 bp còn nguyên vẹn.',
      'Methyl hóa đuôi histone không phải lúc nào cũng ức chế hay hoạt hóa giống nhau—luôn phụ thuộc vị trí (ví dụ H3K4me3 hoạt hóa vs H3K9me3 ức chế).',
    ],
    biologicalConstraintsEn: [
      'Linker H1 binding compacts nucleosome spacing and restricts transcription factor binding.',
      'Epigenetic methylation outcome depends strictly on residue context (H3K4me3 vs. H3K9me3/H3K27me3).',
    ],
    validationRules: [
      'Heterochromatin + H1 reduces promoter accessibility and blocks RNA Pol II recruitment.',
      'Euchromatin + Acetylation increases nucleosome spacing and allows transcription.',
    ],
    scientificRefVi: SGK_U1_VI,
    scientificRefEn: SGK_U1_EN,
  },

  ribosome_biogenesis: {
    processId: 'ribosome_biogenesis',
    implementedInWave: 1,
    applicableCellKinds: ['animal', 'plant'],
    titleVi: '10. Sinh tổng hợp Ribosome 5 Giai đoạn (Hạch nhân → NPC)',
    titleEn: '10. 5-Stage Ribosome Biogenesis (Nucleolus → NPC Export)',
    subtitleVi:
      'Quá trình phối hợp xuyên nhân gồm 5 bước: (1) Phiên mã rDNA (FC/DFC) → (2) Chế biến tiền-rRNA (DFC) → (3) Nhập protein ribosome qua NPC → (4) Lắp ráp pre-40S/pre-60S (GC) → (5) Xuất khẩu ra bào tương.',
    subtitleEn:
      'Five ordered stages from Pol I rDNA transcription (FC) and snoRNP processing (DFC) through ribosomal protein NPC import and pre-40S/60S assembly (GC) to export.',
    initialStateVi: 'Vùng rDNA tại Trung tâm sợi (FC) sẵn sàng phiên mã tiền-rRNA và tế bào chất tổng hợp protein ribosome.',
    initialStateEn: 'rDNA repeats in the Fibrillar Center ready for Pol I transcription while cytosolic 80S translate ribosomal proteins.',
    components: [
      'nuc_nucleolus',
      'nucleolus_fc',
      'nucleolus_rdna_pol1',
      'nucleolus_dfc',
      'nucleolus_5s_rrna_pol3',
      'nucleolus_gc',
      'nucleolus_pre40s',
      'nucleolus_pre60s',
      'nuc_pores',
      'ribosomes',
    ],
    stages: [
      {
        id: 'rb_stage1_pol1',
        order: 1,
        startProgress: 0,
        endProgress: 0.2,
        compartmentVi: 'GĐ 1 · Trung tâm sợi (FC / Ranh giới DFC) + Pol III Ngoài Hạch nhân',
        compartmentEn: 'Stage 1 · FC (Pol I rDNA) + Extranucleolar Pol III (5S rRNA)',
        titleVi: 'Bước 1: Phiên mã 45S rDNA (Pol I tại FC) & 5S rRNA (Pol III ngoài hạch nhân)',
        titleEn: 'Stage 1: rDNA Transcription by RNA Pol I (FC) & 5S rRNA by Pol III (Extranucleolar)',
        descriptionVi:
          'Cụm RNA Pol I (PDB 8A43) phiên mã cụm rDNA vùng NOR tạo tiền-rRNA 45S tại FC; đồng thời RNA Pol III tổng hợp riêng 5S rRNA ở ngoài hạch nhân.',
        descriptionEn:
          'RNA Pol I clusters (PDB 8A43) transcribe tandem NOR rDNA repeats into 45S pre-rRNA in FC, while extranucleolar RNA Pol III synthesizes 5S rRNA separately.',
        activeStructureIds: ['nucleolus_fc', 'nucleolus_rdna_pol1', 'nucleolus_5s_rrna_pol3', 'nuc_nucleolus'],
      },
      {
        id: 'rb_stage2_dfc',
        order: 2,
        startProgress: 0.2,
        endProgress: 0.4,
        compartmentVi: 'GĐ 2 · Thành phần sợi dày (DFC)',
        compartmentEn: 'Stage 2 · Dense Fibrillar Component (DFC)',
        titleVi: 'Bước 2: Cắt tách & Biến đổi Tiền-rRNA nhờ snoRNP',
        titleEn: 'Stage 2: Pre-rRNA Cleavage & snoRNP Modification',
        descriptionVi:
          'Tại vùng DFC, phức hệ snoRNP cắt tiền-rRNA thành các phân tử 18S, 5.8S và 28S rRNA kèm hàng trăm biến đổi methyl hóa/pseudouridine.',
        descriptionEn:
          'In the DFC, snoRNPs chemically modify and cleave pre-rRNA into mature 18S, 5.8S, and 28S rRNA modules.',
        activeStructureIds: ['nucleolus_dfc'],
      },
      {
        id: 'rb_stage3_import',
        order: 3,
        startProgress: 0.4,
        endProgress: 0.6,
        compartmentVi: 'GĐ 3 · Bào tương → Lỗ màng nhân (NPC)',
        compartmentEn: 'Stage 3 · Cytosol → NPC Nuclear Import',
        titleVi: 'Bước 3: Nhập khẩu ~80 Protein Ribosome qua NPC + Nhập 5S rRNA vào GC',
        titleEn: 'Stage 3: NPC Import of Ribosomal Proteins & 5S RNP Delivery',
        descriptionVi:
          'Protein ribosome sau khi tổng hợp ngoài bào tương phải được nhập ngược qua lỗ màng nhân nhờ Importin + Ran-GTP, cùng 5S rRNA từ Pol III tiến vào hạch nhân.',
        descriptionEn:
          'Cytosol-synthesized ribosomal proteins bearing NLS motifs are imported through NPCs while extranucleolar 5S rRNA converges into GC.',
        activeStructureIds: ['nuc_pores', 'npc_ran_transport_complex', 'nucleolus_5s_rrna_pol3', 'nuc_nucleolus'],
      },
      {
        id: 'rb_stage4_gc',
        order: 4,
        startProgress: 0.6,
        endProgress: 0.82,
        compartmentVi: 'GĐ 4 · Vùng hạt hạch nhân (GC)',
        compartmentEn: 'Stage 4 · Granular Component (GC)',
        titleVi: 'Bước 4: Lắp ráp tách biệt Pre-40S & Pre-60S',
        titleEn: 'Stage 4: Separate Assembly of Pre-40S & Pre-60S Subunits',
        descriptionVi:
          'Tại Vùng hạt (GC), 18S rRNA + ~33 protein tạo hạt tiền-40S; 28S + 5.8S + 5S rRNA (từ Pol III) + ~47 protein tạo hạt tiền-60S.',
        descriptionEn:
          'In the GC, 18S rRNA + proteins assemble pre-40S, while 28S/5.8S/5S rRNA + proteins assemble pre-60S subunits.',
        activeStructureIds: ['nucleolus_gc', 'nucleolus_pre40s', 'nucleolus_pre60s'],
      },
      {
        id: 'rb_stage5_export',
        order: 5,
        startProgress: 0.82,
        endProgress: 1.0,
        compartmentVi: 'GĐ 5 · Lỗ màng nhân (NPC) → Bào tương',
        compartmentEn: 'Stage 5 · NPC Nuclear Export → Cytosol',
        titleVi: 'Bước 5: Xuất khẩu Tách rời Pre-40S & Pre-60S ra Bào tương',
        titleEn: 'Stage 5: Independent Pre-40S & Pre-60S NPC Export',
        descriptionVi:
          'Hai tiền-tiểu đơn vị được xuất tách riêng qua NPC nhờ Exportin/CRM1 + Ran-GTP và chỉ ghép lại thành ribosome 80S hoàn chỉnh khi gặp mRNA ngoài bào tương.',
        descriptionEn:
          'Pre-40S and pre-60S are exported separately via CRM1/Ran-GTP through NPCs to prevent premature intranuclear translation.',
        activeStructureIds: ['nuc_pores', 'npc_central_channel', 'nucleolus_pre40s', 'nucleolus_pre60s', 'ribosomes'],
      },
    ],
    stateTransitions: [
      {
        fromStageId: 'rb_stage1_pol1',
        toStageId: 'rb_stage2_dfc',
        conditionVi: 'Hoàn tất phiên mã tiền-rRNA chuyển sang vùng DFC',
        conditionEn: 'Nascent pre-rRNA transitions radially to DFC',
      },
      {
        fromStageId: 'rb_stage2_dfc',
        toStageId: 'rb_stage3_import',
        conditionVi: 'Protein ribosome mang NLS nhập từ bào tương vào nhân',
        conditionEn: 'Ribosomal proteins imported through NPCs',
      },
      {
        fromStageId: 'rb_stage3_import',
        toStageId: 'rb_stage4_gc',
        conditionVi: 'rRNA cắt nối + 5S rRNA + protein ribosome hội tụ tại GC',
        conditionEn: 'rRNAs, 5S rRNA, and imported proteins converge in GC',
      },
      {
        fromStageId: 'rb_stage4_gc',
        toStageId: 'rb_stage5_export',
        conditionVi: 'Tiền-40S và tiền-60S đạt chuẩn kiểm tra được xuất qua NPC',
        conditionEn: 'Quality-checked pre-40S and pre-60S exported via NPC',
      },
    ],
    parameters: [],
    outputsVi: 'Tiểu đơn vị 40S và 60S trưởng thành sẵn sàng hợp nhất thành ribosome 80S ngoài bào tương.',
    outputsEn: 'Exported pre-40S and pre-60S subunits maturing into functional cytosolic 80S ribosomes.',
    biologicalConstraintsVi: [
      '18S, 5.8S, 28S rRNA do RNA Pol I phiên mã trong hạch nhân; riêng 5S rRNA do RNA Pol III phiên mã ngoài hạch nhân rồi nhập vào vùng GC.',
      'Protein ribosome được dịch mã ở bào tương, bắt buộc phải đi qua bước nhập nhân (Giai đoạn 3) mới lắp ráp được tại vùng GC.',
      'Tiểu đơn vị 40S và 60S được xuất khẩu tách rời qua NPC để không dịch mã nhầm tiền-mRNA chưa cắt intron trong nhân.',
    ],
    biologicalConstraintsEn: [
      '18S/5.8S/28S rRNAs derive from Pol I in the nucleolus, whereas 5S rRNA is transcribed by Pol III.',
      'Ribosomal proteins must first be imported from the cytosol through NPCs before GC subunit assembly.',
      'Pre-40S and pre-60S subunits exit separately through NPCs to prevent intranuclear translation.',
    ],
    validationRules: [
      'Stage 3 ribosomal protein import precedes Stage 4 GC subunit assembly.',
      'Stage 5 exports pre-40S and pre-60S independently via NPC.',
    ],
    scientificRefVi: SGK_U1_VI,
    scientificRefEn: SGK_U1_EN,
  },
  dna_replication_repair: P6_REPLICATION_ACTIVITY,
  transcription_rna_processing: P7_TRANSCRIPTION_ACTIVITY,
  nuclear_cell_cycle: P8_CELL_CYCLE_ACTIVITY,
};

export interface NuclearTelemetryMetric {
  labelVi: string;
  labelEn: string;
  value: string;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose';
}

export interface NuclearActivityTelemetryResult {
  processId: NuclearActivityKind;
  activeStageOrder: number;
  stageTitleVi: string;
  stageTitleEn: string;
  compartmentVi: string;
  compartmentEn: string;
  descriptionVi: string;
  descriptionEn: string;
  activeStructureIds: string[];
  metrics: NuclearTelemetryMetric[];
  constraintWarningVi: string | null;
  constraintWarningEn: string | null;
}

const DEFAULT_EUK_FORK_DNA_5TO3 = 'ATGGGTCGTAGCCTGATCGATGCCAATTGGCATCGT';

export function computeNuclearActivityTelemetry(
  kind: NuclearActivityKind,
  progress: number,
  params: CellularActivityParams,
  cellKind: EukaryoticCellKind = params.cellKind,
  referenceSeq5to3: string = DEFAULT_EUK_FORK_DNA_5TO3
): NuclearActivityTelemetryResult {
  if (kind === 'dna_replication_repair') {
    return computeP6ReplicationTelemetry(progress, params, cellKind, referenceSeq5to3);
  }
  if (kind === 'transcription_rna_processing') {
    return computeP7TranscriptionTelemetry(progress, params, cellKind);
  }
  if (kind === 'nuclear_cell_cycle') {
    return computeP8CellCycleTelemetry(progress, params, cellKind);
  }

  const clampedP = Math.max(0, Math.min(1, progress));
  const def = U1_NUCLEAR_ACTIVITIES[kind];
  const stage =
    def.stages.find((s) => clampedP >= s.startProgress && clampedP <= s.endProgress) ??
    def.stages[def.stages.length - 1];

  if (kind === 'nuclear_transport') {
    const dir = params.npcDirection;
    const isPassive = dir === 'passive_small';
    const isRnaExport = dir === 'rna_export';
    const isBlockedBySize = isPassive && params.cargoSizeKDa > 40;
    const isBlockedByRan = !isPassive && !isRnaExport && !params.ranGradientActive;
    const blocked = isBlockedBySize || isBlockedByRan;

    return {
      processId: kind,
      activeStageOrder: stage.order,
      stageTitleVi: stage.titleVi,
      stageTitleEn: stage.titleEn,
      compartmentVi: stage.compartmentVi,
      compartmentEn: stage.compartmentEn,
      descriptionVi: stage.descriptionVi,
      descriptionEn: stage.descriptionEn,
      activeStructureIds: stage.activeStructureIds,
      metrics: [
        {
          labelVi: 'Tuyến vận chuyển',
          labelEn: 'Transport Route',
          value:
            dir === 'import'
              ? 'Module B · NLS + Importin → Nucleus'
              : dir === 'export'
                ? 'Module C · NES + CRM1 + Ran-GTP → Cytosol'
                : isRnaExport
                  ? 'Module D · mRNP + NXF1/NXT1 + Dbp5 → Cytosol'
                  : 'Module A · Passive (~40 nm FG-Nup)',
          tone: 'cyan',
        },
        {
          labelVi: 'Khối lượng & Sàng FG-Nup',
          labelEn: 'Cargo & FG-Nup Cutoff',
          value: `${params.cargoSizeKDa} kDa · ${
            isPassive
              ? params.cargoSizeKDa <= 40
                ? 'Pass (<40 kDa)'
                : 'Blocked (>40 kDa)'
              : isRnaExport
                ? 'NXF1/Dbp5-Gated'
                : 'Receptor-Gated'
          }`,
          tone: isBlockedBySize ? 'rose' : 'emerald',
        },
        {
          labelVi: isRnaExport ? 'Động lực giải phóng' : 'Trạng thái Ran-GTP',
          labelEn: isRnaExport ? 'Release Energetics' : 'Ran-GTP Gradient',
          value: isPassive
            ? '0 GTP (Passive*)'
            : isRnaExport
              ? 'Dbp5 ATP-Helicase (Ran-Indep.*)'
              : params.ranGradientActive
                ? 'Active (Nuc↑ / Cyto↓)'
                : 'Collapsed (Blocked)',
          tone: isBlockedByRan ? 'rose' : 'amber',
        },
      ],
      constraintWarningVi: isBlockedBySize
        ? `Cảnh báo Hàng rào FG-Nup: Phân tử ${params.cargoSizeKDa} kDa vượt ngưỡng ~40 kDa nên không thể tự khuếch tán thụ động nếu thiếu thụ thể Importin/Exportin.`
        : isBlockedByRan
          ? 'Cảnh báo Gradient Ran-GTP: Mất chênh lệch Ran-GTP trong nhân khiến phức hệ Importin/Exportin không thể giải phóng hàng đúng hướng.'
          : blocked
            ? 'Vận chuyển bị đình trệ.'
            : null,
      constraintWarningEn: isBlockedBySize
        ? `FG-Nup Barrier Warning: ${params.cargoSizeKDa} kDa exceeds the ~40 kDa passive cutoff and cannot traverse without karyopherin receptors.`
        : isBlockedByRan
          ? 'Ran-GTP Gradient Collapsed: Active nuclear import/export cargo release halts without asymmetric nuclear Ran-GTP vs. cytosolic Ran-GDP.'
          : null,
    };
  }

  if (kind === 'chromatin_remodeling') {
    const action = params.remodelingAction ?? 'none';
    const isEvicted = action === 'evict';
    const isShifted = action === 'slide' || action === 'reposition';
    const isEuchromatin =
      (params.chromatinState === 'euchromatin' && params.histoneAcetylated && !params.histoneH1Bound) ||
      isEvicted;
    const isPartiallyOpen =
      !isEuchromatin && (params.chromatinState === 'euchromatin' || isShifted);
    const baseOpen = isEuchromatin ? 92 : isPartiallyOpen ? 56 : 12;
    const opennessPct = Math.min(99, baseOpen + (action === 'evict' ? 7 : isShifted ? 16 : 0));

    return {
      processId: kind,
      activeStageOrder: stage.order,
      stageTitleVi: stage.titleVi,
      stageTitleEn: stage.titleEn,
      compartmentVi: stage.compartmentVi,
      compartmentEn: stage.compartmentEn,
      descriptionVi: stage.descriptionVi,
      descriptionEn: stage.descriptionEn,
      activeStructureIds:
        isEuchromatin || isShifted
          ? ['chrom_euchromatin', 'chrom_nucleosome', 'chrom_histone_tails']
          : ['chrom_heterochromatin', 'chrom_linker_h1', 'chrom_histone_h1', 'nuc_lamina'],
      metrics: [
        {
          labelVi: 'Trạng thái Chất nhiễm sắc',
          labelEn: 'Chromatin State',
          value: isEvicted
            ? 'Promoter NFR Cleared (Core Evicted · Open)'
            : isEuchromatin
              ? 'Accessible Open Euchromatin (~5–24 nm)'
              : isPartiallyOpen
                ? isShifted
                  ? `Remodeled (${action}) · Exposed Linker`
                  : 'Poised / H1-Tethered'
                : 'Condensed Heterochromatin',
          tone: isEuchromatin ? 'emerald' : isPartiallyOpen ? 'amber' : 'rose',
        },
        {
          labelVi: 'Độ mở Promoter DNA',
          labelEn: 'DNA Accessibility',
          value: `${opennessPct}% (${params.histoneAcetylated ? 'Ac+' : 'Deacetylated'} · ${
            params.histoneH1Bound && !isEvicted ? '+H1' : 'H1-free'
          }${action !== 'none' ? ` · ATP:${action}` : ''})`,
          tone: isEuchromatin ? 'cyan' : 'amber',
        },
        {
          labelVi: 'Neo Lá nhân (Organism)',
          labelEn: 'Lamina Tethering',
          value:
            cellKind === 'plant'
              ? 'Plant NMCP/CRWN (0 Animal Lamin)'
              : 'Animal Lamin A/C/B + LADs',
          tone: 'emerald',
        },
      ],
      constraintWarningVi:
        !isEuchromatin
          ? 'Promoter đang bị che khuất một phần hoặc hoàn toàn bởi Histone H1 / khử acetyl hóa → Dùng HAT hoặc tháo rời SWI/SNF (ATP) để mở vùng trống nucleosome (NFR).'
          : null,
      constraintWarningEn:
        !isEuchromatin
          ? 'Compact chromatin / Histone H1 binding occludes the promoter—activate HAT acetylation or ATP-dependent SWI/SNF eviction to expose the NFR.'
          : null,
    };
  }

  // ribosome_biogenesis
  const riboRanBlocked = !params.ranGradientActive && (stage.order === 3 || stage.order === 5);
  return {
    processId: kind,
    activeStageOrder: stage.order,
    stageTitleVi: stage.titleVi,
    stageTitleEn: stage.titleEn,
    compartmentVi: stage.compartmentVi,
    compartmentEn: stage.compartmentEn,
    descriptionVi: stage.descriptionVi,
    descriptionEn: stage.descriptionEn,
    activeStructureIds: stage.activeStructureIds,
    metrics: [
      {
        labelVi: 'Giai đoạn Hạch nhân',
        labelEn: 'Biogenesis Stage',
        value: `Stage ${stage.order}/5 (${
          stage.order === 1
            ? 'FC · Pol I'
            : stage.order === 2
              ? 'DFC · snoRNP'
              : stage.order === 3
                ? 'NPC Protein Import'
                : stage.order === 4
                  ? 'GC · Pre-40S/60S'
                  : 'NPC Export'
        })`,
        tone: riboRanBlocked ? 'rose' : 'amber',
      },
      {
        labelVi: 'Thành phần rRNA',
        labelEn: 'rRNA Components',
        value: stage.order >= 4 ? '18S + 5.8S + 28S + 5S' : '45S Pre-rRNA → 18S/5.8S/28S',
        tone: 'cyan',
      },
      {
        labelVi: 'Sản phẩm xuất NPC',
        labelEn: 'Export Output',
        value: riboRanBlocked
          ? 'Stalled (Ran-GTP Depleted)'
          : stage.order === 5
            ? 'Pre-40S & Pre-60S (Separate)'
            : 'Maturing in Nucleolus',
        tone: riboRanBlocked ? 'rose' : 'emerald',
      },
    ],
    constraintWarningVi: riboRanBlocked
      ? 'Mất Gradient Ran-GTP: Ngưng nhập protein ribosome ở Giai đoạn 3 và ngưng xuất Pre-40S/Pre-60S qua NPC ở Giai đoạn 5.'
      : null,
    constraintWarningEn: riboRanBlocked
      ? 'Ran-GTP Gradient Depleted: Halts NPC import of ribosomal proteins (Stage 3) and CRM1/Ran-GTP export of Pre-40S/Pre-60S (Stage 5).'
      : null,
  };
}
