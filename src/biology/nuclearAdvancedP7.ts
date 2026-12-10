import type {
  CellularActivityDefinition,
  CellularActivityParams,
  EukaryoticCellKind,
  EukaryoticPreMrnaGeneSpec,
  EukaryoticStructureNode,
  RnaPolymeraseKind,
} from './types';
import { computeEukaryoticSplicingState } from './bioEngine';
import type { NuclearActivityTelemetryResult } from './nuclearCatalog';

const SGK_P7_VI =
  'Alberts Molecular Biology of the Cell (7th ed., Ch. 6: How Cells Read the Genome) & SGK Sinh học 12 (KNTT).';
const SGK_P7_EN =
  'Alberts Molecular Biology of the Cell (7th ed., Ch. 6: Transcription & RNA Processing) & RCSB PDB structural maps.';

export const P7_PDB_PROVENANCE = {
  '5IY6': {
    id: '5IY6',
    kind: 'PDB' as const,
    titleVi: 'Phức hệ Tiền khởi đầu RNA Polymerase II + GTFs (TFIID/TFIIB/TFIIF/TFIIE/TFIIH)',
    titleEn: 'Human RNA Polymerase II Pre-Initiation Complex (PIC) with GTFs',
    resolution: '7.20 Å (Cryo-EM)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/5IY6',
  },
  '6N7V': {
    id: '6N7V',
    kind: 'PDB' as const,
    titleVi: 'Phức hệ Mediator gắn RNA Polymerase II hoạt hóa Promoter',
    titleEn: 'Mediator Coactivator Bound to RNA Polymerase II PIC',
    resolution: '4.10 Å (Cryo-EM)',
    organism: 'Mus musculus / Homo sapiens',
    url: 'https://www.rcsb.org/structure/6N7V',
  },
  '6QX9': {
    id: '6QX9',
    kind: 'PDB' as const,
    titleVi: 'Thể cắt nối Spliceosome (U1/U2/U4/U5/U6 snRNP) trạng thái xúc tác',
    titleEn: 'Human Catalytic C* Spliceosome Complex (U2/U5/U6 snRNPs + Exon Ligation)',
    resolution: '3.70 Å (Cryo-EM)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/6QX9',
  },
  '7F3J': {
    id: '7F3J',
    kind: 'PDB' as const,
    titleVi: 'Phức hệ RNA Polymerase III phiên mã gene tRNA & 5S rRNA',
    titleEn: 'Human RNA Polymerase III Elongation Complex',
    resolution: '3.00 Å (Cryo-EM)',
    organism: 'Homo sapiens',
    url: 'https://www.rcsb.org/structure/7F3J',
  },
};

export const P7_TRANSCRIPTION_STRUCTURE_IDS = [
  'tx_pol_ii_holoenzyme',
  'tx_gtf_mediator',
  'tx_capping_complex',
  'tx_spliceosome_u_snrnps',
  'tx_cleavage_polya',
  'tx_nxf1_qc_export',
  'tx_pol_iii_trna_loci',
] as const;

export const P7_TRANSCRIPTION_NODES: Record<string, EukaryoticStructureNode> = {
  tx_pol_ii_holoenzyme: {
    structureId: 'tx_pol_ii_holoenzyme',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'RNA Polymerase II (12 Tiểu phần + Đuôi CTD · Phiên mã mRNA)',
    nameEn: 'RNA Polymerase II Holoenzyme (12 Subunits + CTD · Pre-mRNA/snRNA)',
    compositionVi:
      'Lõi 12 tiểu phần (RPB1–RPB12) với đuôi C-terminal domain (CTD chứa 52 lần lặp YSPTSPS ở người) là bệ phối hợp gắn mũ 5′, cắt nối intron và gắn đuôi poly-A.',
    compositionEn:
      '12-subunit Pol II enzyme (RPB1–12) carrying the heptapeptide-repeat CTD tail coordinating 5′-capping, co-transcriptional splicing, and 3′-polyadenylation.',
    geometryVi:
      'Bao quanh bọt phiên mã dài ~12–14 bp bên trong nguyên nhiễm sắc mở; đọc mạch khuôn 3′→5′ và nhả mạch tiền-mRNA 5′→3′ qua khe thoát RNA.',
    geometryEn:
      'Encloses a ~12–14 bp transcription bubble in open euchromatin, reading the 3′→5′ DNA template to extrude nascent 5′→3′ RNA.',
    biologicalFunctionVi:
      'Phiên mã tất cả gene mã hóa protein (tiền-mRNA) và phần lớn snRNA/miRNA—KHÔNG phiên mã 18S/5.8S/28S rRNA (của Pol I) hay tRNA/5S rRNA (của Pol III).',
    biologicalFunctionEn:
      'Transcribes all protein-coding pre-mRNAs and most snRNAs/miRNAs (strictly distinct from Pol I rDNA and Pol III 5S/tRNA loci).',
    locationVi: 'Nguyên nhiễm sắc (Euchromatin) cạnh Thể Đốm nhân (Nuclear Speckles).',
    locationEn: 'Active interior euchromatin adjacent to Nuclear Speckles.',
    scaleVi: 'Pol II ~550 kDa · Bọt phiên mã ~14 bp · ~30–50 nt/s.',
    scaleEn: 'Pol II ~550 kDa (PDB 5IY6) · ~14-bp transcription bubble.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['5IY6'],
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'gene_expression'],
    relatedStructureIds: ['tx_gtf_mediator', 'tx_capping_complex', 'nuc_body_speckles'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi:
      'Phosphoryl hóa Ser5 trên CTD gọi phức hệ gắn mũ 5′; chuyển sang Ser2-P kéo theo spliceosome và phức hệ cắt đầu 3′/poly-A.',
    advancedNotesEn:
      'Sequential CTD phosphorylation transitions from Ser5-P (capping recruitment) to Ser2-P (splicing and polyadenylation factor binding).',
    validationStatus: 'verified',
  },

  tx_gtf_mediator: {
    structureId: 'tx_gtf_mediator',
    parentId: 'nuc_chromatin',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Promoter TATA + Nhân tố Chung (GTFs) & Phức hệ Mediator',
    nameEn: 'Promoter · General Transcription Factors (TFIID–TFIIH) & Mediator',
    compositionVi:
      'TFIID (chứa TBP bẻ cong hộp TATA), TFIIA, TFIIB, TFIIF, TFIIE, TFIIH (helicase mở xoắn + kinase CTD) kết hợp cầu nối Mediator (~26 tiểu phần) truyền tín hiệu từ Enhancer.',
    compositionEn:
      'TFIID/TBP bending the TATA promoter, TFIIA/B/F/E/H helicase-kinase assembly, and the ~1.4 MDa Mediator coactivator linking distant enhancers to PIC.',
    geometryVi:
      'Lắp ráp theo thứ tự nghiêm ngặt ngay tại điểm khởi đầu phiên mã (+1 TSS) để định vị RNA Pol II trước khi mở promoter.',
    geometryEn:
      'Assembles in ordered steps over the core promoter (+1 TSS) while Mediator bridges looping enhancer-bound activators.',
    biologicalFunctionVi:
      'Nhận diện promoter chính xác, tách hai mạch DNA tại +1 nhờ TFIIH và phosphoryl hóa đuôi CTD để khởi thoát khỏi promoter.',
    biologicalFunctionEn:
      'Recruits Pol II to core promoters, melts DNA via TFIIH ATPase/helicase, and phosphorylates CTD Ser5 to trigger promoter clearance.',
    locationVi: 'Vùng trống nucleosome (NFR) tại Promoter của Euchromatin.',
    locationEn: 'Nucleosome-Free Region (NFR) at active Pol II promoters.',
    scaleVi: 'PIC + Mediator ~3 MDa (PDB 5IY6 / 6N7V).',
    scaleEn: 'PIC + Mediator mega-complex ~3 MDa (PDB 5IY6 / 6N7V).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['5IY6', '6N7V'],
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'chromatin_remodeling'],
    relatedStructureIds: ['tx_pol_ii_holoenzyme', 'chrom_euchromatin'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi:
      'Tế bào thực vật cũng có đủ hệ TBP/GTFs và phức hệ Mediator bảo tồn cho phản ứng ánh sáng, hormone và stress.',
    advancedNotesEn:
      'Plant nuclei retain conserved TFIID/TFIIH GTFs and Mediator subunits integrating environmental light and hormone transcriptional cues.',
    validationStatus: 'verified',
  },

  tx_capping_complex: {
    structureId: 'tx_capping_complex',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Phức hệ Gắn mũ 5′-m7G (Capping Enzyme · Liên kết 5′–5′)',
    nameEn: '5′ 7-Methylguanosine (m7G) Capping Machinery',
    compositionVi:
      'RNA triphosphatase, Guanylyltransferase và Guanine-N7 methyltransferase gắn ngay lên CTD Ser5-P khi tiền-mRNA dài khoảng 25–30 nucleotide.',
    compositionEn:
      'Triphosphatase, guanylyltransferase, and N7-methyltransferase recruited to Pol II Ser5-P CTD once nascent RNA reaches ~25–30 nt.',
    geometryVi:
      'Gắn mũ 7-methylguanosine đảo ngược qua cầu nối triphosphate 5′–5′ lên đầu mút 5′ tự do của tiền-mRNA (CHỈ xảy ra trên sản phẩm của Pol II).',
    geometryEn:
      'Adds an inverted 7-methylguanosine via a unique 5′–5′ triphosphate bridge strictly onto nascent RNA Pol II transcripts.',
    biologicalFunctionVi:
      'Bảo vệ đầu 5′ mRNA khỏi exonuclease 5′→3′, làm tín hiệu gắn CBC (Cap-Binding Complex) để xuất qua NPC và thu hút ribosome eIF4E ngoài bào tương.',
    biologicalFunctionEn:
      'Shields pre-mRNA from 5′ exonucleases, recruits CBC for NPC export, and enables eIF4E translation initiation in the cytosol.',
    locationVi: 'Gắn trực tiếp ngay trên cổ thoát RNA của RNA Pol II.',
    locationEn: 'Co-transcriptional at the RNA Pol II exit tunnel.',
    scaleVi: 'Gắn sớm ở mốc ~25–30 nt tiền-mRNA.',
    scaleEn: 'Added co-transcriptionally at ~25–30 nt RNA length.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'gene_expression'],
    relatedStructureIds: ['tx_pol_ii_holoenzyme', 'tx_spliceosome_u_snrnps'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi:
      'Các RNA của Pol I (rRNA) và Pol III (5S rRNA, tRNA) KHÔNG được gắn mũ 5′-m7G nhờ cơ chế phân biệt Ser5-P CTD riêng của Pol II.',
    advancedNotesEn:
      'Because only Pol II carries the CTD, Pol I rRNAs and Pol III tRNAs/5S rRNA never receive a 5′-m7G cap.',
    validationStatus: 'verified',
  },

  tx_spliceosome_u_snrnps: {
    structureId: 'tx_spliceosome_u_snrnps',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Thể cắt nối Spliceosome (U1·U2·U4·U5·U6 snRNP) & Vòng Lariat',
    nameEn: 'Spliceosome (U1, U2, U4/U6, U5 snRNPs) & Intron Lariat Loop',
    compositionVi:
      'Năm hạt ribonucleoprotein nhân nhỏ (U1, U2, U4, U5, U6 snRNP tổng hợp/hoàn thiện tại Thể Cajal và dự trữ tại Đốm nhân) cùng >100 protein phụ trợ cắt nối.',
    compositionEn:
      'Five small nuclear ribonucleoproteins (U1, U2, U4/U6, U5 snRNPs assembled in Cajal Bodies and stored in Speckles) forming a catalytic RNA–protein ribozyme.',
    geometryVi:
      'U1 bám đầu 5′-GU, U2 bám điểm nhánh Adenosine (A), sau đó U4/U6·U5 uốn intron thành vòng thòng lọng (Lariat) để cắt intron và nối liền hai exon liền kề.',
    geometryEn:
      'U1 recognizes the 5′-GU splice site and U2 locks the branch-point Adenosine, twisting the intron into a lariat loop while ligating flanking exons.',
    biologicalFunctionVi:
      'Loại bỏ chính xác các intron không mã hóa và thực hiện Cắt nối chọn lọc (Alternative Splicing) giúp 1 gene nhân thực tạo nhiều đồng dạng protein khác nhau.',
    biologicalFunctionEn:
      'Excises introns cleanly via two transesterification steps and executes alternative exon selection to diversify protein isoforms.',
    locationVi: 'Đồng phiên mã tại Dịch nhân (nhận snRNP từ Nuclear Speckles & Cajal Bodies).',
    locationEn: 'Co-transcriptional at Pol II hubs supplied by Nuclear Speckles & Cajal Bodies.',
    scaleVi: 'Spliceosome ~2–3 MDa (PDB 6QX9) · Mối nối 5′-GU … A … AG-3′.',
    scaleEn: '~2–3 MDa catalytic ribozyme (PDB 6QX9).',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['6QX9'],
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'gene_expression'],
    relatedStructureIds: ['nuc_body_speckles', 'nuc_body_cajal', 'tx_pol_ii_holoenzyme'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi:
      'Sau khi cắt nối xong, Spliceosome gắn phức hệ đánh dấu mối nối Exon (EJC) cách đầu nối ~20–24 nt—chính EJC thu hút NXF1 và kiểm tra mRNA hợp lệ ở bào tương.',
    advancedNotesEn:
      'Exon ligation deposits the Exon Junction Complex (EJC) ~20–24 nt upstream of each junction, coupling splicing directly to NXF1 export.',
    validationStatus: 'verified',
  },

  tx_cleavage_polya: {
    structureId: 'tx_cleavage_polya',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Phức hệ Cắt đầu 3′ & Gắn đuôi Poly(A) (CPSF · CStF · PAP)',
    nameEn: '3′-End Cleavage & Polyadenylation Complex (CPSF · CStF · PAP)',
    compositionVi:
      'Phức hệ nhận diện tín hiệu AAUAAA (CPSF, CStF) đi cùng CTD Ser2-P, cắt đoạn đuôi tiền-mRNA và gọi Poly(A) Polymerase (PAP) tổng hợp chuỗi ~150–250 Adenine.',
    compositionEn:
      'CPSF and CStF bind the AAUAAA poly(A) signal off Pol II Ser2-P CTD, cleave downstream pre-mRNA, and recruit Poly(A) polymerase (PAP).',
    geometryVi:
      'Cắt tách tiền-mRNA khỏi ống phiên mã, kích hoạt quá trình gắn ~200 nucleotide A (Poly-A tail) phủ bởi protein PABPN1.',
    geometryEn:
      'Cleaves nascent transcript ~15–30 nt past AAUAAA and appends an ~150–250 nt Poly(A) tail coated by PABPN1.',
    biologicalFunctionVi:
      'Kết thúc phiên mã RNA Pol II (mô hình Ngư lôi Xrn2), tăng độ bền mRNA ngoài bào tương và hỗ trợ gắn vòng lặp khởi đầu dịch mã.',
    biologicalFunctionEn:
      'Triggers Pol II termination, protects mature mRNA from 3′ exonucleases, and enables efficient nuclear export & translation circularization.',
    locationVi: 'Đầu 3′ vùng phiên mã của RNA Pol II.',
    locationEn: '3′-end processing zone trailing elongating RNA Pol II.',
    scaleVi: 'Đuôi Poly(A) ~150–250 nt (không có trên mạch khuôn DNA).',
    scaleEn: '~150–250 nt non-templated Poly(A) tail.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'gene_expression'],
    relatedStructureIds: ['tx_pol_ii_holoenzyme', 'tx_nxf1_qc_export'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi: 'Đuôi Poly(A) không do mạch khuôn DNA quy định mà được Poly(A) Polymerase tự bổ sung từ ATP.',
    advancedNotesEn: 'Unlike coding bases, the Poly(A) tail is non-templated and added post-cleavage from free ATP.',
    validationStatus: 'verified',
  },

  tx_nxf1_qc_export: {
    structureId: 'tx_nxf1_qc_export',
    parentId: 'nuc_pores',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'Kiểm soát Chất lượng RNA (Exosome) & Xuất nhân mRNP (TREX/NXF1)',
    nameEn: 'Nuclear RNA Quality Control (Exosome) & NXF1/NXT1 Export Gate',
    compositionVi:
      'Phức hệ TREX (AlyREF) + dị nhị hợp NXF1/NXT1 bám vào mRNA đạt đủ 3 chuẩn (5′ m7G cap + cắt hết intron/EJC + đuôi poly-A); RNA lỗi bị Giỏ nhân giữ lại chuyển cho Nuclear Exosome phân hủy.',
    compositionEn:
      'TREX/AlyREF recruits NXF1/NXT1 to export-competent mRNPs (capped, spliced, polyadenylated); defective RNAs are retained at the NPC basket for Nuclear Exosome degradation.',
    geometryVi:
      'Cổng kiểm định ngay trước Giỏ nhân (Tpr/Nup153) của Phức hệ Lỗ màng nhân (P2), giải phóng mRNA ra bào tương nhờ helicase Dbp5.',
    geometryEn:
      'Gating checkpoint anchored at the P2 NPC nuclear basket, handing qualified mRNPs through FG-Nups to cytosolic Dbp5.',
    biologicalFunctionVi:
      'Ngăn tuyệt đối mRNA chưa cắt intron hoặc cụt đầu lọt ra ribosome bào tương tạo protein hỏng độc hại.',
    biologicalFunctionEn:
      'Prevents export of unspliced pre-mRNAs or uncapped transcripts that would trigger toxic aberrant translation.',
    locationVi: 'Ranh giới Dịch nhân ↔ Giỏ nhân NPC (P2).',
    locationEn: 'Interphase nucleoplasm to P2 NPC Nuclear Basket interface.',
    scaleVi: 'mRNP ~30–50 nm · Kiểm duyệt 100% trước xuất khẩu.',
    scaleEn: '~30–50 nm mRNP particle · Strict export QC gate.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'literature_derived',
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'nuclear_transport', 'gene_expression'],
    relatedStructureIds: ['npc_nuclear_basket', 'nuc_pores', 'tx_spliceosome_u_snrnps'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi: 'Kết nối trực tiếp P7 với Module D (RNA Export) của P2 Lỗ màng nhân!',
    advancedNotesEn: 'Directly links P7 RNA maturation QC with P2 NPC Module D (NXF1/Dbp5) export.',
    validationStatus: 'verified',
  },

  tx_pol_iii_trna_loci: {
    structureId: 'tx_pol_iii_trna_loci',
    parentId: 'nuc_nucleoplasm',
    childIds: [],
    level: 4,
    structureType: 'molecular_complex',
    nameVi: 'RNA Polymerase III & Cụm Gen tRNA / 5S rRNA Ngoài Hạch nhân',
    nameEn: 'RNA Polymerase III Holoenzyme (tRNA & 5S rRNA Maturation)',
    compositionVi:
      'Phức hệ 17 tiểu phần RNA Polymerase III (PDB 7F3J) kết hợp TFIIIB/TFIIIC đọc promoter nội gen (Box A/B) tổng hợp tiền-tRNA và phối hợp 5S rRNA ngoài hạch nhân.',
    compositionEn:
      '17-subunit RNA Pol III (PDB 7F3J) guided by TFIIIB/TFIIIC at internal promoters to synthesize pre-tRNAs and extranucleolar 5S rRNA.',
    geometryVi:
      'Nằm ngoài Lõi sợi hạch nhân (nhiều locus tRNA cụm gần rìa hạch nhân hoặc NPC); tiền-tRNA cắt đầu 5′/3′, gắn đuôi CCA-3′ để gấp hình lá ba thùy.',
    geometryEn:
      'Operates outside the nucleolar FC; nascent pre-tRNAs undergo 5′/3′ trimming, base modification, and 3′-CCA addition into cloverleaf L-folds.',
    biologicalFunctionVi:
      'Cung cấp toàn bộ tRNA vận chuyển amino acid cho dịch mã (qua Exportin-t ra bào tương) và cung cấp 5S rRNA nhập vào Vùng hạt GC của Hạch nhân (P4).',
    biologicalFunctionEn:
      'Generates mature CCA-tailed tRNAs (exported via Exportin-t) and feeds 5S rRNA into P4 Granular Component pre-60S assembly.',
    locationVi: 'Dịch nhân ngoài hạch nhân (Extranucleolar chromatin loci).',
    locationEn: 'Extranucleolar nucleoplasm loci.',
    scaleVi: 'Pol III ~700 kDa (17 tiểu phần) · tRNA trưởng thành ~73–93 nt.',
    scaleEn: 'Pol III ~700 kDa (PDB 7F3J) · ~76 nt mature tRNA.',
    scalePrecision: 'textbook_reference',
    confidenceTag: 'measured',
    pdbIds: ['7F3J'],
    nuclearFocusTarget: 'transcription_rna',
    presenceConditions: { cellKinds: ['animal', 'plant'] },
    associatedProcesses: ['transcription_rna_processing', 'ribosome_biogenesis'],
    relatedStructureIds: ['nucleolus_5s_rrna_pol3', 'nuc_pores', 'nucleolus_pre60s'],
    scientificReferencesVi: SGK_P7_VI,
    scientificReferencesEn: SGK_P7_EN,
    advancedNotesVi:
      'Cùng dùng RNA Pol III: 5S rRNA đi vào GC hạch nhân (gắn tiền-60S dùng CRM1), trong khi tRNA trưởng thành gắn Exportin-t/Ran-GTP để đi ra bào tương.',
    advancedNotesEn:
      'Pol III products diverge downstream: 5S rRNA moves into the nucleolar GC for pre-60S assembly, whereas CCA-matured tRNAs exit via Exportin-t.',
    validationStatus: 'verified',
  },
};

export const P7_POLYMERASE_PATHWAY_COMPARISON: Array<{
  id: RnaPolymeraseKind;
  nameVi: string;
  nameEn: string;
  compartmentVi: string;
  compartmentEn: string;
  productsVi: string;
  productsEn: string;
  processingVi: string;
  processingEn: string;
  exportRouteVi: string;
  exportRouteEn: string;
  structureIds: string[];
}> = [
  {
    id: 'pol1',
    nameVi: 'RNA Polymerase I (14 tiểu phần)',
    nameEn: 'RNA Polymerase I (14 subunits)',
    compartmentVi: 'Trung tâm sợi Hạch nhân (FC / ranh giới DFC · P4)',
    compartmentEn: 'Nucleolar Fibrillar Center (FC / DFC boundary · P4)',
    productsVi: 'Tiền-rRNA 45S/47S → Cắt thành 18S, 5.8S, 28S rRNA (KHÔNG làm 5S)',
    productsEn: '45S/47S pre-rRNA → Cleaved into 18S, 5.8S, 28S rRNAs (excludes 5S)',
    processingVi: 'Cắt & biến đổi snoRNP ở DFC; KHÔNG gắn mũ 5′ hay đuôi poly-A',
    processingEn: 'DFC snoRNP cleavage & methylation; NO 5′-m7G cap or poly(A) tail',
    exportRouteVi: 'Lắp thành Pre-40S & Pre-60S tại GC → Xuất riêng qua NPC (CRM1/Ran-GTP)',
    exportRouteEn: 'GC Pre-40S & Pre-60S assembly → Separate CRM1/Ran-GTP NPC export',
    structureIds: ['nucleolus_rdna_pol1', 'nucleolus_dfc', 'nucleolus_gc', 'nucleolus_pre40s', 'nucleolus_pre60s'],
  },
  {
    id: 'pol2',
    nameVi: 'RNA Polymerase II (12 tiểu phần + CTD)',
    nameEn: 'RNA Polymerase II (12 subunits + CTD)',
    compartmentVi: 'Nguyên nhiễm sắc (Euchromatin) cạnh Thể Đốm nhân',
    compartmentEn: 'Interior Euchromatin juxtaposed with Nuclear Speckles',
    productsVi: 'Tiền-mRNA (mã hóa protein), snRNA, phần lớn miRNA / lncRNA',
    productsEn: 'Protein-coding pre-mRNA, snRNAs, most miRNAs & lncRNAs',
    processingVi: 'Gắn mũ 5′-m7G + Spliceosome cắt nối (Alternative Splicing) + Cắt 3′/Poly(A)',
    processingEn: '5′-m7G capping + Spliceosome (alternative splicing) + 3′-cleavage/Poly(A)',
    exportRouteVi: 'Kiểm soát QC Giỏ nhân (vs Exosome) → Xuất mRNP qua NPC (NXF1/NXT1 + Dbp5)',
    exportRouteEn: 'Nuclear Basket QC (vs Exosome) → Bulk mRNP NPC export (NXF1/NXT1 + Dbp5)',
    structureIds: ['tx_pol_ii_holoenzyme', 'tx_gtf_mediator', 'tx_capping_complex', 'tx_spliceosome_u_snrnps', 'tx_cleavage_polya', 'tx_nxf1_qc_export'],
  },
  {
    id: 'pol3',
    nameVi: 'RNA Polymerase III (17 tiểu phần)',
    nameEn: 'RNA Polymerase III (17 subunits)',
    compartmentVi: 'Dịch nhân NGOÀI Hạch nhân (Extranucleolar loci)',
    compartmentEn: 'Extranucleolar Nucleoplasm Chromatin Loci',
    productsVi: '5S rRNA (~120 nt), tiền-tRNA, U6 snRNA',
    productsEn: '5S rRNA (~120 nt), pre-tRNAs, U6 snRNA',
    processingVi: 'Cắt đầu 5′/3′ (RNase P/Z) & gắn đuôi CCA-3′ (tRNA); không mũ 5′-m7G',
    processingEn: '5′/3′ end trimming & 3′-CCA addition (tRNAs); no 5′-m7G cap',
    exportRouteVi: '5S rRNA nhập vào GC (P4 Pre-60S); tRNA xuất qua Exportin-t/Ran-GTP',
    exportRouteEn: '5S rRNA imports to P4 GC (Pre-60S); tRNAs export via Exportin-t/Ran-GTP',
    structureIds: ['tx_pol_iii_trna_loci', 'nucleolus_5s_rrna_pol3', 'nuc_pores'],
  },
];

// Real triplet-aligned eukaryotic pre-mRNA gene for P7 interactive Alternative Splicing
export const P7_EUKARYOTIC_SPLICING_GENE: EukaryoticPreMrnaGeneSpec = {
  id: 'euk_bclx_tp53_demo',
  symbol: 'EUK_SIG1',
  titleVi: 'Gene Đa Exon Nhân thực (Mô phỏng Cắt nối Chọn lọc 4 Exon · 3 Intron GU–AG)',
  titleEn: 'Eukaryotic Multi-Exon Gene (4-Exon / 3-Intron GU–AG Alternative Splicing)',
  intron5ss: 'GU',
  branchPoint: 'A',
  intron3ss: 'AG',
  exons: [
    {
      id: 'exon1',
      labelVi: 'Exon 1 (Bắt buộc · Mở đầu)',
      labelEn: 'Exon 1 (Constitutive · Start)',
      codingDna5to3: 'ATGGCTAGCAAG', // AUG GCU AGC AAG -> Met-Ala-Ser-Lys
      optional: false,
      domainVi: 'Đoạn tín hiệu N-terminal',
      domainEn: 'N-Terminal Leader Domain',
    },
    {
      id: 'exon2',
      labelVi: 'Exon 2 (Tùy chọn · Cassette A)',
      labelEn: 'Exon 2 (Optional Cassette A)',
      codingDna5to3: 'GGCCTGACCGAT', // GGC CUG ACC GAU -> Gly-Leu-Thr-Asp
      optional: true,
      domainVi: 'Miền liên kết Protein (BH/Kinase)',
      domainEn: 'Regulatory Binding Cassette',
    },
    {
      id: 'exon3',
      labelVi: 'Exon 3 (Tùy chọn · Cassette B)',
      labelEn: 'Exon 3 (Optional Cassette B)',
      codingDna5to3: 'GAGTACCAGATC', // GAG UAC CAG AUC -> Glu-Tyr-Gln-Ile
      optional: true,
      domainVi: 'Vùng Phosphoryl hóa',
      domainEn: 'Phosphorylation Loop Domain',
    },
    {
      id: 'exon4',
      labelVi: 'Exon 4 (Bắt buộc · Kết thúc)',
      labelEn: 'Exon 4 (Constitutive · Stop)',
      codingDna5to3: 'GTCTTCGGCTGA', // GUC UUC GGC UGA -> Val-Phe-Gly-STOP
      optional: false,
      domainVi: 'Đuôi Neo & Bộ ba Kết thúc UGA',
      domainEn: 'C-Terminal Anchor + Stop UGA',
    },
  ],
};

export const P7_TRANSCRIPTION_ACTIVITY: CellularActivityDefinition = {
  processId: 'transcription_rna_processing',
  implementedInWave: 1,
  applicableCellKinds: ['animal', 'plant'],
  titleVi: '12. Phiên mã (Pol I/II/III) & Chế biến Tiền-RNA · Cắt nối Chọn lọc (P7)',
  titleEn: '12. Eukaryotic Transcription (Pol I/II/III) & RNA Processing / Splicing (P7)',
  subtitleVi:
    'Phân tách rành mạch 3 RNA Polymerase (Pol I rDNA · Pol II mRNA · Pol III 5S/tRNA), mô phỏng gắn mũ 5′-m7G, thể cắt nối Lariat Spliceosome, cắt nối chọn lọc đổi chuỗi protein và kiểm duyệt xuất NPC.',
  subtitleEn:
    'Separates RNA Pol I, II, and III pathways with GTF/Mediator PIC assembly, 5′-m7G capping, U1–U6 lariat splicing, interactive alternative splicing, 3′ poly(A), and QC-gated NPC export.',
  initialStateVi: 'Vùng promoter mở (NFR) sẵn sàng lắp ráp phức hệ tiền khởi đầu PIC hoặc rDNA FC (Pol I) / ngoài hạch nhân (Pol III).',
  initialStateEn: 'Open promoter NFR primed for Pol II PIC assembly, Pol I FC rDNA transcription, or Pol III 5S/tRNA synthesis.',
  components: [
    ...P7_TRANSCRIPTION_STRUCTURE_IDS,
    'nucleolus_rdna_pol1',
    'nucleolus_5s_rrna_pol3',
    'nuc_body_speckles',
    'nuc_body_cajal',
    'nuc_pores',
  ],
  stages: [
    {
      id: 'p7_s1_pic',
      order: 1,
      startProgress: 0,
      endProgress: 0.2,
      compartmentVi: 'Bước 1 · Khởi đầu Phiên mã (Promoter / NFR / FC)',
      compartmentEn: 'Stage 1 · Promoter Recognition & PIC Assembly (GTFs + Mediator)',
      titleVi: 'Bước 1: Lắp ráp GTFs + Mediator & Mở Bọt Phiên mã',
      titleEn: 'Stage 1: Promoter GTFs + Mediator Docking & Transcription Bubble',
      descriptionVi: 'TFIID (TBP) nhận diện promoter; TFIIH mở xoắn 14 bp tạo bọt phiên mã và phosphoryl hóa đuôi CTD Ser5.',
      descriptionEn: 'TFIID/TBP, GTFs, and Mediator position RNA Polymerase; TFIIH melts a ~14-bp bubble and phosphorylates CTD.',
      activeStructureIds: ['tx_gtf_mediator', 'tx_pol_ii_holoenzyme', 'nucleolus_rdna_pol1'],
    },
    {
      id: 'p7_s2_capping',
      order: 2,
      startProgress: 0.2,
      endProgress: 0.4,
      compartmentVi: 'Bước 2 · Kéo dài (~30 nt) & Gắn mũ 5′-m7G',
      compartmentEn: 'Stage 2 · Elongation & Co-Transcriptional 5′-m7G Capping',
      titleVi: 'Bước 2: Tổng hợp 5′→3′ & Gắn mũ 5′-m7G (Riêng Pol II)',
      titleEn: 'Stage 2: 5′→3′ Nascent Synthesis & 5′-m7G Capping (Pol II Only)',
      descriptionVi: 'Enzyme đọc mạch khuôn 3′→5′ tổng hợp RNA 5′→3′; ngay mốc ~25–30 nt, mRNA của Pol II được gắn mũ 5′-m7G.',
      descriptionEn: 'Template 3′→5′ guides 5′→3′ RNA polymerization; Pol II Ser5-P CTD recruits 5′-m7G capping enzymes.',
      activeStructureIds: ['tx_pol_ii_holoenzyme', 'tx_capping_complex', 'tx_pol_iii_trna_loci'],
    },
    {
      id: 'p7_s3_splicing',
      order: 3,
      startProgress: 0.4,
      endProgress: 0.65,
      compartmentVi: 'Bước 3 · Đồng phiên mã cùng Thể Đốm nhân (Speckles)',
      compartmentEn: 'Stage 3 · Spliceosome Lariat Splicing & Alternative Isoforms',
      titleVi: 'Bước 3: Cắt nối Intron tạo Vòng Lariat (U1–U6 snRNP) & Đổi Đồng dạng',
      titleEn: 'Stage 3: Spliceosomal Intron Lariat Excision & Alternative Exon Selection',
      descriptionVi: 'U1/U2 nhận 5′-GU & điểm nhánh A, U4/U5/U6 thắt vòng Lariat cắt intron và nối exon theo lựa chọn cắt nối chọn lọc.',
      descriptionEn: 'U1/U2/U4/U5/U6 snRNPs form a catalytic intron lariat loop and ligate chosen coding exons.',
      activeStructureIds: ['tx_spliceosome_u_snrnps', 'nuc_body_speckles', 'nuc_body_cajal'],
    },
    {
      id: 'p7_s4_polya',
      order: 4,
      startProgress: 0.65,
      endProgress: 0.82,
      compartmentVi: 'Bước 4 · Đầu 3′ Tiền-RNA',
      compartmentEn: 'Stage 4 · 3′-End Cleavage & Poly(A) Tail Synthesis',
      titleVi: 'Bước 4: Cắt đầu 3′ (AAUAAA) & Gắn đuôi Poly(A) (~200 A)',
      titleEn: 'Stage 4: CPSF/CStF Cleavage & Poly(A) Polymerase Tailing (~200 A)',
      descriptionVi: 'CPSF/CStF cắt tại AAUAAA giải phóng RNA Pol II; Poly(A) Polymerase bổ sung đuôi Adenine dài giúp ổn định mRNA.',
      descriptionEn: 'CPSF/CStF cleaves downstream of AAUAAA; Poly(A) polymerase adds ~150–250 nontemplated adenosines.',
      activeStructureIds: ['tx_cleavage_polya', 'tx_pol_ii_holoenzyme'],
    },
    {
      id: 'p7_s5_qc_export',
      order: 5,
      startProgress: 0.82,
      endProgress: 1.0,
      compartmentVi: 'Bước 5 · Giỏ nhân NPC (Kiểm duyệt) ↔ Bào tương',
      compartmentEn: 'Stage 5 · Nuclear Basket QC (Exosome vs. NXF1/Dbp5 Export)',
      titleVi: 'Bước 5: Kiểm soát Chất lượng RNA & Xuất khẩu qua NPC (P2/P4)',
      titleEn: 'Stage 5: RNA Quality Control Gate & P2/P4 NPC Export to Cytosol',
      descriptionVi: 'mRNP đạt chuẩn gắn NXF1/NXT1 đi qua NPC (Dbp5 tháo ở bào tương); RNA lỗi bị giữ lại phân hủy tại Exosome. Riêng Pol I/III đi hướng tiền-ribosome & tRNA.',
      descriptionEn: 'Export-ready mRNPs pass basket QC via NXF1/Dbp5; defective transcripts face Exosome decay while Pol I/III export rRNPs/tRNAs.',
      activeStructureIds: ['tx_nxf1_qc_export', 'nuc_pores', 'nucleolus_pre40s', 'nucleolus_pre60s'],
    },
  ],
  stateTransitions: [
    {
      fromStageId: 'p7_s1_pic',
      toStageId: 'p7_s3_splicing',
      conditionVi: 'CTD Ser5-P → Ser2-P chuyển tiếp gắn mũ sang cắt nối đồng phiên mã',
      conditionEn: 'CTD phosphorylation shift couples 5′ capping to spliceosome recruitment',
    },
    {
      fromStageId: 'p7_s4_polya',
      toStageId: 'p7_s5_qc_export',
      conditionVi: 'Đủ mũ 5′ + cắt hết intron (EJC) + đuôi Poly-A → Mở cổng xuất NXF1',
      conditionEn: '5′ cap + complete splicing + poly(A) passes nuclear basket QC',
    },
  ],
  parameters: [],
  outputsVi: 'mRNA trưởng thành đúng đồng dạng (hoặc rRNA/tRNA Pol I/III) sẵn sàng dịch mã ngoài bào tương.',
  outputsEn: 'Mature isoform-specific mRNAs (or Pol I rRNAs / Pol III tRNAs) exported faithfully for cytosolic translation.',
  biologicalConstraintsVi: [
    'Chỉ RNA Pol II mới có đuôi CTD để phối hợp gắn mũ 5′-m7G, cắt intron spliceosome và gắn đuôi poly-A.',
    '5S rRNA là sản phẩm của RNA Pol III ngoài hạch nhân (không do Pol I làm); 18S/5.8S/28S rRNA mới do Pol I tổng hợp tại hạch nhân.',
    'mRNA mất mũ 5′ hoặc chưa cắt hết intron bị Giỏ nhân giữ lại và phân hủy bởi Exosome hạt nhân.',
  ],
  biologicalConstraintsEn: [
    'Only RNA Pol II possesses a CTD to coordinate 5′-m7G capping, spliceosomal splicing, and polyadenylation.',
    '18S/5.8S/28S rRNAs derive from Nucleolar Pol I; 5S rRNA and tRNAs derive from extranucleolar Pol III.',
    'Uncapped or unspliced RNAs fail nuclear basket QC and are degraded by the nuclear Exosome.',
  ],
  validationRules: [
    'Separate Pol I/II/III compartments; toggling optional exons updates spliced mRNA codons & polypeptide; faulty QC blocks NPC export.',
  ],
  scientificRefVi: SGK_P7_VI,
  scientificRefEn: SGK_P7_EN,
};

export function computeP7TranscriptionTelemetry(
  progress: number,
  params: CellularActivityParams,
  _cellKind: EukaryoticCellKind
): NuclearActivityTelemetryResult {
  const clampedP = Math.max(0, Math.min(1, progress));
  const stages = P7_TRANSCRIPTION_ACTIVITY.stages;
  const stage =
    stages.find((s) => clampedP >= s.startProgress && clampedP <= s.endProgress) ??
    stages[stages.length - 1];

  const polSpec =
    P7_POLYMERASE_PATHWAY_COMPARISON.find((p) => p.id === params.activePolymerase) ??
    P7_POLYMERASE_PATHWAY_COMPARISON[1];

  const spliceResult = computeEukaryoticSplicingState(
    P7_EUKARYOTIC_SPLICING_GENE,
    params.includedOptionalExons,
    params.rnaQcFaulty
  );

  const isPol2 = params.activePolymerase === 'pol2';
  const isQcBlocked = isPol2 && params.rnaQcFaulty && stage.order === 5;

  return {
    processId: 'transcription_rna_processing',
    activeStageOrder: stage.order,
    stageTitleVi: stage.titleVi,
    stageTitleEn: stage.titleEn,
    compartmentVi: stage.compartmentVi,
    compartmentEn: stage.compartmentEn,
    descriptionVi: stage.descriptionVi,
    descriptionEn: stage.descriptionEn,
    activeStructureIds: [...stage.activeStructureIds, ...polSpec.structureIds],
    metrics: [
      {
        labelVi: 'Kênh Polymerase đang chạy',
        labelEn: 'Active RNA Polymerase',
        value:
          params.activePolymerase === 'pol1'
            ? 'Pol I · 45S rRNA (FC Nucleolus)'
            : params.activePolymerase === 'pol3'
              ? 'Pol III · 5S rRNA & CCA-tRNA'
              : 'Pol II · Pre-mRNA (Euchromatin)',
        tone: 'cyan',
      },
      {
        labelVi: isPol2 ? 'Cắt nối Chọn lọc & Sản phẩm' : 'Chế biến Chuyên biệt',
        labelEn: isPol2 ? 'Spliced Isoform & Protein' : 'Pathway Processing',
        value: isPol2
          ? `${spliceResult.matureMrnaRna5to3.length} nt mRNA → ${spliceResult.polypeptide.length} aa`
          : params.activePolymerase === 'pol1'
            ? 'DFC snoRNP → Pre-40S/Pre-60S'
            : 'RNase P/Z + 3′-CCA Addition',
        tone: isQcBlocked ? 'rose' : 'emerald',
      },
      {
        labelVi: 'Kiểm soát QC & Xuất nhân NPC',
        labelEn: 'RNA QC & NPC Export Gate',
        value: !isPol2
          ? params.activePolymerase === 'pol1'
            ? 'CRM1 / Ran-GTP (Pre-40S/60S)'
            : 'GC Import (5S) & Exportin-t (tRNA)'
          : params.rnaQcFaulty
            ? 'BLOCKED at Basket → Exosome'
            : stage.order === 5
              ? 'PASS · NXF1/NXT1 + Dbp5'
              : 'Capping/Splicing Co-transcriptional',
        tone: isQcBlocked || (isPol2 && params.rnaQcFaulty) ? 'rose' : 'amber',
      },
    ],
    constraintWarningVi:
      isPol2 && params.rnaQcFaulty
        ? 'Cảnh báo Kiểm soát Chất lượng (RNA QC): Tiền-mRNA mất mũ 5′-m7G hoặc còn sót intron bị Giỏ nhân giữ lại và phân hủy tại Nuclear Exosome (không qua NPC).'
        : null,
    constraintWarningEn:
      isPol2 && params.rnaQcFaulty
        ? 'RNA QC Retention: Faulty uncapped or intron-retained transcripts fail TREX/NXF1 export at the nuclear basket and route to Nuclear Exosome decay.'
        : null,
  };
}
