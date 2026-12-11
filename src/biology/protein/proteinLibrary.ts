import type { BiologyLabLinkTarget } from './proteinTypes';
import type { ParseStructureOptions } from './mmcifPdbParser';

export interface CuratedProteinEntry {
  id: string;
  pdbId: string;
  uniprotAccession?: string;
  categoryVi: string;
  categoryEn: string;
  nameVi: string;
  nameEn: string;
  alternativeNames: string[];
  organism: string;
  chainSummary: string;
  highlightNoteVi: string;
  highlightNoteEn: string;
  structuralClassVi: string;
  structuralClassEn: string;
  foldingSummaryVi: string;
  foldingSummaryEn: string;
  domainHints?: ParseStructureOptions['domainHints'];
  biologyLabLinks: BiologyLabLinkTarget[];
  isFlagship6: boolean;
}

export const CURATED_PROTEIN_LIBRARY: CuratedProteinEntry[] = [
  {
    id: 'myoglobin_1mbn',
    pdbId: '1MBN',
    uniprotAccession: 'P02185',
    categoryVi: 'Protein hình cầu (Globular)',
    categoryEn: 'Globular Protein',
    nameVi: 'Myoglobin (Lưu trữ Oxy cơ)',
    nameEn: 'Myoglobin',
    alternativeNames: ['MB', 'Muscle oxygen-binding globin'],
    organism: 'Physeter macrocephalus (Sperm whale)',
    chainSummary: 'Chain A (153 aa) + Heme (HEM)',
    highlightNoteVi: 'Cấu trúc 3D đầu tiên từng được giải bằng nhiễu xạ tia X (Kendrew, 1958) · Gồm 8 xoắn α (A–H) bao bọc túi Heme kỵ nước.',
    highlightNoteEn: 'Historic first protein 3D structure (Kendrew) · 8 α-helices (A–H) cradling a heme (HEM) prosthetic group.',
    structuralClassVi: 'Protein hình cầu toàn xoắn α (All-α Globin Fold)',
    structuralClassEn: 'All-α Globin-Fold Monomeric Globular Protein',
    foldingSummaryVi: 'Đơn phân 153 amino acid không có cấu trúc bậc 4; nhân Heme Fe²⁺ gắn vào Histidine gần (His93) nằm sâu trong lõi kỵ nước.',
    foldingSummaryEn: 'Single 153-residue chain with tertiary globin fold (no quaternary assembly); hydrophobic pocket shields the heme Fe²⁺ cofactor.',
    domainHints: [
      {
        id: 'mb_globin',
        nameVi: 'Miền Globin (Xoắn α A–H)',
        nameEn: 'Globin Fold Domain (8-Helix Bundle)',
        chainId: 'A',
        startSeqId: 1,
        endSeqId: 153,
        descriptionVi: 'Khung 8 xoắn α bảo tồn của họ globin.',
        descriptionEn: 'Canonical 8-helix globin fold cradling heme.',
        source: 'CATH / InterPro',
      },
    ],
    biologyLabLinks: [
      {
        system: 'mitochondria',
        labelVi: 'Xem bối cảnh Hô hấp tế bào & Oxy trong Ty thể',
        labelEn: 'Explore Cellular Respiration Context (Mitochondria)',
        tab: 'cellular_activities',
        structureId: 'mitochondria',
        noteVi: 'Myoglobin cấp O₂ cho chuỗi chuyền electron hô hấp.',
        noteEn: 'Myoglobin buffers intracellular O₂ supply for aerobic respiration.',
      },
    ],
    isFlagship6: true,
  },
  {
    id: 'hemoglobin_2hhb',
    pdbId: '2HHB',
    uniprotAccession: 'P69905',
    categoryVi: 'Phức hợp đa tiểu đơn vị (Quaternary)',
    categoryEn: 'Multisubunit Assembly',
    nameVi: 'Hemoglobin (Deoxy-Hb α₂β₂ ở Người)',
    nameEn: 'Deoxyhemoglobin (α₂β₂ Tetramer)',
    alternativeNames: ['HBA1 / HBB', 'Adult Hemoglobin A'],
    organism: 'Homo sapiens',
    chainSummary: 'Chains A, C (α · 141 aa) + B, D (β · 146 aa) + 4 Heme',
    highlightNoteVi: 'Hình mẫu kinh điển của cấu trúc bậc 4: 4 chuỗi globin hợp tác gắn O₂ cùng 4 nhóm Heme.',
    highlightNoteEn: 'Classic quaternary allosteric tetramer: two α and two β globin subunits carrying four heme cofactors.',
    structuralClassVi: 'Heterotetramer α₂β₂ (Cấu trúc bậc 4)',
    structuralClassEn: 'Heterotetrameric α₂β₂ Quaternary Globin Assembly',
    foldingSummaryVi: 'Bốn tiểu đơn vị hình cầu xoắn α ghép thành cặp dimer α₁β₁ và α₂β₂, có thể tách rời qua thanh Exploded Assembly.',
    foldingSummaryEn: 'Four all-α globin subunits arranged as symmetric α₁β₁ / α₂β₂ dimers stabilizing cooperative oxygen binding.',
    domainHints: [
      {
        id: 'hb_a',
        nameVi: 'Tiểu đơn vị α-Globin (A)',
        nameEn: 'α-Globin Subunit (Chain A)',
        chainId: 'A',
        startSeqId: 1,
        endSeqId: 141,
        descriptionVi: 'Chuỗi α 141 amino acid.',
        descriptionEn: '141-aa alpha globin fold.',
        source: 'PDB 2HHB',
      },
      {
        id: 'hb_b',
        nameVi: 'Tiểu đơn vị β-Globin (B)',
        nameEn: 'β-Globin Subunit (Chain B)',
        chainId: 'B',
        startSeqId: 1,
        endSeqId: 146,
        descriptionVi: 'Chuỗi β 146 amino acid.',
        descriptionEn: '146-aa beta globin fold.',
        source: 'PDB 2HHB',
      },
    ],
    biologyLabLinks: [],
    isFlagship6: true,
  },
  {
    id: 'lysozyme_1lyz',
    pdbId: '1LYZ',
    uniprotAccession: 'P00698',
    categoryVi: 'Enzyme (Thủy phân thành vi khuẩn)',
    categoryEn: 'Enzyme Structure',
    nameVi: 'Lysozyme (Phân giải thành Peptidoglycan)',
    nameEn: 'Hen Egg-White Lysozyme',
    alternativeNames: ['LYZ', 'Muramidase'],
    organism: 'Gallus gallus',
    chainSummary: 'Chain A (129 aa) · 4 Disulfide bonds',
    highlightNoteVi: 'Enzyme cắt liên kết β(1→4) NAM–NAG trên thành tế bào vi khuẩn Gram dương/âm · Chứa miền α + miền β và 4 cầu nối disulfide S–S.',
    highlightNoteEn: 'Antimicrobial glycoside hydrolase cleaving bacterial peptidoglycan · α/β two-domain cleft stabilized by 4 disulfide bonds.',
    structuralClassVi: 'Enzyme α+β hai miền (4 cầu nối S–S)',
    structuralClassEn: 'Two-Domain α+β Hydrolase Enzyme (4 Disulfides)',
    foldingSummaryVi: 'Rãnh xúc tác chứa Glu35 và Asp52 kẹp giữa miền α và miền β; 4 cầu nối S–S giữ vững cấu trúc ngoài tế bào.',
    foldingSummaryEn: 'Active-site cleft (Glu35/Asp52) separates an α-helical lobe and a β-sheet lobe stabilized by four disulfide bridges.',
    domainHints: [
      {
        id: 'lyz_alpha',
        nameVi: 'Miền Xoắn α (α-Domain)',
        nameEn: 'α-Helical Lobe',
        chainId: 'A',
        startSeqId: 1,
        endSeqId: 39,
        descriptionVi: 'Cụm xoắn α đầu N ổn định lõi kỵ nước.',
        descriptionEn: 'N-terminal α-helical lobe.',
        source: 'SCOP / PDB 1LYZ',
      },
      {
        id: 'lyz_beta',
        nameVi: 'Miền Phiến β (β-Lobe)',
        nameEn: 'β-Sheet & Catalytic Cleft',
        chainId: 'A',
        startSeqId: 40,
        endSeqId: 88,
        descriptionVi: 'Chứa các phiến β đối song và tâm xúc tác Asp52.',
        descriptionEn: 'Antiparallel β-sheet lobe flanking catalytic Asp52.',
        source: 'SCOP / PDB 1LYZ',
      },
    ],
    biologyLabLinks: [
      {
        system: 'endomembrane',
        labelVi: 'Liên kết tới Thành Peptidoglycan (Prokaryote E. coli)',
        labelEn: 'Inspect Peptidoglycan Target in Prokaryote Lab',
        tab: 'cells_viruses',
        structureId: 'peptidoglycan',
        noteVi: 'Lysozyme thủy phân chính chuỗi đường NAM–NAG của thành tế bào vi khuẩn.',
        noteEn: 'Lysozyme cleaves the NAM–NAG peptidoglycan wall modeled in Cells & Viruses.',
      },
    ],
    isFlagship6: true,
  },
  {
    id: 'collagen_1bkv',
    pdbId: '1BKV',
    uniprotAccession: 'P02452',
    categoryVi: 'Protein sợi (Fibrous)',
    categoryEn: 'Fibrous Protein',
    nameVi: 'Collagen (Chuỗi xoắn ba Triple Helix)',
    nameEn: 'Collagen Triple Helix (T3-785 Peptide)',
    alternativeNames: ['COL1A1 model', 'Triple-helical collagen peptide'],
    organism: 'Homo sapiens (Synthetic Type III segment)',
    chainSummary: 'Chains A, B, C (3 × 30 aa · Gly-X-Hyp repeats)',
    highlightNoteVi: 'Ba chuỗi polyproline-II xoắn trái bện thành siêu xoắn phải nhờ lặp lại Gly-X-Hyp (4-Hydroxyproline).',
    highlightNoteEn: 'Three left-handed PPII chains supercoiled into a right-handed triple helix via Gly-X-Hyp repeats.',
    structuralClassVi: 'Protein sợi xoắn ba (Collagen Triple Helix)',
    structuralClassEn: 'Fibrous Right-Handed Triple-Helical Homotrimer',
    foldingSummaryVi: 'Glycine nhỏ ở mỗi vị trí thứ 3 hướng vào trục trung tâm chật hẹp của bó 3 sợi.',
    foldingSummaryEn: 'Every third Glycine packs cleanly along the crowded central axis of the 3-chain superhelix.',
    biologyLabLinks: [
      {
        system: 'endomembrane',
        labelVi: 'Xem Chất nền ngoại bào (ECM) ở Tế bào Động vật',
        labelEn: 'Explore Animal Cell Extracellular Matrix (ECM)',
        tab: 'cells_viruses',
        structureId: 'ecm',
        noteVi: 'Sợi Collagen là thành phần chịu lực kéo chính của ECM.',
        noteEn: 'Collagen triple helices form the principal tensile fibers of animal ECM.',
      },
    ],
    isFlagship6: true,
  },
  {
    id: 'aquaporin_1j4n',
    pdbId: '1J4N',
    uniprotAccession: 'P47865',
    categoryVi: 'Protein màng (Membrane Channel)',
    categoryEn: 'Membrane Protein',
    nameVi: 'Aquaporin-1 (Kênh vận chuyển nước xuyên màng)',
    nameEn: 'Aquaporin-1 (AQP1 Water Channel)',
    alternativeNames: ['AQP1', 'CHIP28'],
    organism: 'Bos taurus',
    chainSummary: 'ASU: 1 chain · Biological Assembly: Tetramer (4 × 247 aa)',
    highlightNoteVi: 'Ví dụ chuẩn về sự khác biệt giữa Đơn vị Bất đối xứng (1 chuỗi) và Tổ hợp Sinh học chức năng (Tetramer 4 kênh nước).',
    highlightNoteEn: 'Demonstrates Asymmetric Unit (1 monomer) vs functional Biological Assembly (homotetramer pore) with 6 TM α-helices.',
    structuralClassVi: 'Protein xuyên màng 6 xoắn α · Tetramer chức năng',
    structuralClassEn: '6-TM α-Helical Membrane Channel (Biological Tetramer)',
    foldingSummaryVi: 'Mỗi tiểu đơn vị tạo một lỗ dẫn nước đồng hồ cát với motif bảo tồn Asn-Pro-Ala (NPA) ngăn ion H⁺ đi qua.',
    foldingSummaryEn: 'Each monomer forms an independent hourglass water pore containing the conserved NPA selectivity filter.',
    biologyLabLinks: [
      {
        system: 'endomembrane',
        labelVi: 'Xem Màng sinh chất & Vận chuyển nước (Thẩm thấu)',
        labelEn: 'Explore Membrane Water Transport Activity',
        tab: 'cellular_activities',
        structureId: 'plasma_membrane',
        noteVi: 'Aquaporin tăng tốc độ thẩm thấu nước qua lớp kép phospholipid.',
        noteEn: 'Aquaporin channels mediate rapid osmotic water flux across membranes.',
      },
    ],
    isFlagship6: true,
  },
  {
    id: 'insulin_3i40',
    pdbId: '3I40',
    uniprotAccession: 'P01308',
    categoryVi: 'Hormone Peptide nhỏ',
    categoryEn: 'Small Protein Hormone',
    nameVi: 'Insulin Người (Chuỗi A + B & Cầu S–S)',
    nameEn: 'Human Insulin',
    alternativeNames: ['INS', 'Proinsulin mature A/B dimer'],
    organism: 'Homo sapiens',
    chainSummary: 'Chain A (21 aa) + Chain B (30 aa) · 3 Disulfide bonds',
    highlightNoteVi: 'Hormone nhỏ gồm hai chuỗi A & B nối chặt bởi 2 cầu disulfide liên chuỗi (A7–B7, A20–B19) và 1 cầu nội chuỗi (A6–A11).',
    highlightNoteEn: 'Two-chain peptide hormone covalently linked by two inter-chain (A7–B7, A20–B19) and one intra-chain (A6–A11) disulfide bridges.',
    structuralClassVi: 'Hormone Peptide 2 chuỗi (3 cầu nối Disulfide)',
    structuralClassEn: 'Two-Chain Peptide Hormone with 3 Disulfide Bridges',
    foldingSummaryVi: 'Sau khi cắt bỏ đoạn C-peptide tại Golgi/túi tiết, chuỗi A và B giữ cấu hình hoạt tính nhờ ba cầu disulfide.',
    foldingSummaryEn: 'Mature A and B chains remain covalently locked by three disulfide bonds after secretory prohormone cleavage.',
    biologyLabLinks: [
      {
        system: 'endomembrane',
        labelVi: 'Xem Con đường tiết Protein (Lưới nội chất → Golgi)',
        labelEn: 'Explore Secretory Protein Pathway (RER → Golgi)',
        tab: 'cellular_activities',
        structureId: 'golgi',
        noteVi: 'Proinsulin gấp cuộn & tạo cầu S–S tại Lưới nội chất hạt, hoàn thiện tại Golgi.',
        noteEn: 'Insulin folds with disulfide bonds in the ER lumen and matures in Golgi vesicles.',
      },
    ],
    isFlagship6: true,
  },
  {
    id: 'nucleosome_1kx5',
    pdbId: '1KX5',
    uniprotAccession: 'P02304',
    categoryVi: 'Liên kết Kiến trúc Nhân (Nuclear)',
    categoryEn: 'Nuclear Chromatin Complex',
    nameVi: 'Hạt Lõi Nucleosome (Lõi 8 Histone + DNA 147 bp)',
    nameEn: 'Nucleosome Core Particle (Histone Octamer + DNA)',
    alternativeNames: ['H2A, H2B, H3, H4 + 147 bp DNA'],
    organism: 'Xenopus laevis',
    chainSummary: '2 DNA strands (A, B) + 8 Histone polypeptides (C–J)',
    highlightNoteVi: 'Cấu trúc tinh thể 1.9 Å liên kết trực tiếp với Kiến trúc Nhân 3D trong Biology Lab.',
    highlightNoteEn: '1.9 Å crystal structure directly shared with the Biology Lab Nuclear Chromatin Explorer.',
    structuralClassVi: 'Phức hợp Nucleoprotein (DNA + Octamer Histone)',
    structuralClassEn: 'Ribonucleoprotein / Nucleoprotein Octamer + dsDNA',
    foldingSummaryVi: 'Lõi 8 phân tử histone (2× H2A, H2B, H3, H4) sử dụng nếp gấp histone-fold giữ ~1.67 vòng xoắn DNA tích điện âm.',
    foldingSummaryEn: 'Core histone-fold dimers assemble into an octamer wrapping ~147 bp of superhelical double-stranded DNA.',
    biologyLabLinks: [
      {
        system: 'nuclear',
        labelVi: 'Mở trong Kiến trúc Nhân 3D (Nucleosome & Chromatin)',
        labelEn: 'Open in Eukaryotic Nuclear Architecture 3D',
        tab: 'cells_viruses',
        structureId: 'chromatin_nucleosome',
        noteVi: 'Quay lại mô hình đa thang đo từ Chromatin 11 nm tới Nhân tế bào.',
        noteEn: 'Jump directly to the multiscale chromatin view in Nuclear Architecture.',
      },
    ],
    isFlagship6: false,
  },
];

export function findCuratedEntryByPdbOrId(idOrPdb: string): CuratedProteinEntry | undefined {
  const up = idOrPdb.trim().toUpperCase();
  return CURATED_PROTEIN_LIBRARY.find(
    (e) => e.id.toUpperCase() === up || e.pdbId.toUpperCase() === up
  );
}
