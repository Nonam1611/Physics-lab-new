import type { BiologyWorkspaceTab } from './types';

export type EvolutionEventId =
  | 'gene_created_or_assembled'
  | 'transcription_completed'
  | 'translation_completed'
  | 'prokaryote_inspected'
  | 'eukaryote_inspected'
  | 'cell_wall_compared'
  | 'secretion_activity_ran'
  | 'energy_or_osmosis_ran'
  | 'dna_replication_ran'
  | 'mutation_or_engineering_ran'
  | 'genetics_cross_or_hwe_ran'
  | 'virus_lifecycle_ran';

export type EvolutionStageId =
  | 'stage_gene'
  | 'stage_cell'
  | 'stage_function'
  | 'stage_growth'
  | 'stage_repro';

export interface EvolutionTaskSpec {
  id: string;
  stageId: EvolutionStageId;
  titleVi: string;
  titleEn: string;
  instructionVi: string;
  instructionEn: string;
  requiredEvents: EvolutionEventId[];
  targetTab: BiologyWorkspaceTab;
  targetLabelVi: string;
  targetLabelEn: string;
  /** Optional hint for which cellular activity to launch on jump */
  suggestedActivity?: 'gene_expression' | 'mitochondrial_respiration' | 'membrane_transport';
  /** Optional specimen switch on jump */
  suggestedSpecimen?: 'ecoli' | 'animal_cell' | 'plant_cell';
}

export interface EvolutionStageSpec {
  id: EvolutionStageId;
  order: number;
  titleVi: string;
  titleEn: string;
  shortTitleVi: string;
  shortTitleEn: string;
  eraLabelVi: string;
  eraLabelEn: string;
  summaryVi: string;
  summaryEn: string;
  fungiLinkVi: string;
  fungiLinkEn: string;
  accentHex: string;
  /** Normalized 2.5D coordinates on the isometric board (0..1000 x 0..560) */
  boardX: number;
  boardY: number;
  elevationZ: number;
  tasks: EvolutionTaskSpec[];
}

export const EVOLUTION_STAGES: EvolutionStageSpec[] = [
  {
    id: 'stage_gene',
    order: 1,
    titleVi: '1. Tạo lập Gene',
    titleEn: '1. Gene Formation',
    shortTitleVi: 'Tạo lập Gene',
    shortTitleEn: 'Gene Formation',
    eraLabelVi: 'Khởi nguyên phân tử',
    eraLabelEn: 'Molecular Genesis',
    summaryVi:
      'Xây dựng trình tự DNA/RNA có vùng khởi động, khung đọc mở và vận hành luồng thông tin di truyền từ phiên mã đến dịch mã.',
    summaryEn:
      'Construct valid DNA/RNA sequences with promoters and ORFs, and run genetic expression from transcription to translation.',
    fungiLinkVi:
      'Nấm cần bộ gene nhân thực để mã hóa các enzyme đặc thù như chitin synthase, laccase và cellulase phục vụ phân giải cơ chất.',
    fungiLinkEn:
      'Fungi rely on eukaryotic genes encoding chitin synthase, laccase, and cellulase to build cell walls and digest substrates.',
    accentHex: '#22d3ee',
    boardX: 118,
    boardY: 365,
    elevationZ: 18,
    tasks: [
      {
        id: 'task_gene_create',
        stageId: 'stage_gene',
        titleVi: 'Tạo lập hoặc hoàn tất cấu trúc 1 Gene',
        titleEn: 'Create or assemble a gene',
        instructionVi:
          'Mở Gene Builder và đi qua đến bước hoàn tất (9/9) hoặc tạo một gene tùy chỉnh mới.',
        instructionEn:
          'Open Gene Builder and finish step 9/9, or create a new custom gene sequence.',
        requiredEvents: ['gene_created_or_assembled'],
        targetTab: 'gene_builder',
        targetLabelVi: 'Mở Gene Builder',
        targetLabelEn: 'Open Gene Builder',
      },
      {
        id: 'task_gene_express',
        stageId: 'stage_gene',
        titleVi: 'Vận hành Phiên mã và Dịch mã',
        titleEn: 'Run transcription and translation',
        instructionVi:
          'Chạy hoặc tua tiến độ mô phỏng đạt ≥75% ở cả hai tab Phiên mã và Dịch mã.',
        instructionEn:
          'Play or scrub simulation progress to ≥75% in both Transcription and Translation.',
        requiredEvents: ['transcription_completed', 'translation_completed'],
        targetTab: 'transcription',
        targetLabelVi: 'Mở Phiên mã',
        targetLabelEn: 'Open Transcription',
      },
    ],
  },
  {
    id: 'stage_cell',
    order: 2,
    titleVi: '2. Tạo lập Tế bào',
    titleEn: '2. Cellular Assembly',
    shortTitleVi: 'Tạo lập Tế bào',
    shortTitleEn: 'Cellular Assembly',
    eraLabelVi: 'Ranh giới & Nội màng',
    eraLabelEn: 'Boundaries & Organelles',
    summaryVi:
      'Phân biệt tổ chức tế bào nhân sơ và nhân thực, đồng thời so sánh các lớp thành tế bào bảo vệ khỏi áp suất thẩm thấu.',
    summaryEn:
      'Contrast prokaryotic and eukaryotic cellular architecture and inspect structural cell walls that withstand osmotic pressure.',
    fungiLinkVi:
      'Tế bào nấm thuộc giới nhân thực có thành tế bào chitin–glucan (khác peptidoglycan vi khuẩn và cellulose thực vật) và màng giàu ergosterol.',
    fungiLinkEn:
      'Fungal cells are eukaryotic with chitin–glucan walls (unlike bacterial peptidoglycan or plant cellulose) and ergosterol membranes.',
    accentHex: '#34d399',
    boardX: 295,
    boardY: 268,
    elevationZ: 30,
    tasks: [
      {
        id: 'task_cell_inspect',
        stageId: 'stage_cell',
        titleVi: 'Khám phá tế bào nhân sơ và nhân thực',
        titleEn: 'Inspect prokaryote and eukaryote cells',
        instructionVi:
          'Chọn xem bộ phận trên mẫu E. coli và ít nhất một mẫu nhân thực (động vật hoặc thực vật).',
        instructionEn:
          'Select anatomical structures on E. coli and on at least one eukaryotic cell (animal or plant).',
        requiredEvents: ['prokaryote_inspected', 'eukaryote_inspected'],
        targetTab: 'cells_viruses',
        targetLabelVi: 'Mở Tế bào & Virus',
        targetLabelEn: 'Open Cells & Viruses',
        suggestedSpecimen: 'ecoli',
      },
      {
        id: 'task_cell_wall_compare',
        stageId: 'stage_cell',
        titleVi: 'So sánh cấu trúc thành tế bào',
        titleEn: 'Compare cell wall architectures',
        instructionVi:
          'Chuyển đổi giữa Gram âm/Gram dương trên E. coli (hoặc bật chế độ đối chiếu), hoặc kiểm tra thành cellulose ở tế bào thực vật.',
        instructionEn:
          'Switch between Gram-negative and Gram-positive E. coli (or side-by-side mode), or inspect the plant cellulose cell wall.',
        requiredEvents: ['cell_wall_compared'],
        targetTab: 'cells_viruses',
        targetLabelVi: 'So sánh thành tế bào',
        targetLabelEn: 'Compare cell walls',
        suggestedSpecimen: 'plant_cell',
      },
    ],
  },
  {
    id: 'stage_function',
    order: 3,
    titleVi: '3. Xây dựng Chức năng',
    titleEn: '3. Physiological Functions',
    shortTitleVi: 'Xây dựng Chức năng',
    shortTitleEn: 'Cell Functions',
    eraLabelVi: 'Chuyển hóa & Vận chuyển',
    eraLabelEn: 'Metabolism & Trafficking',
    summaryVi:
      'Kích hoạt hệ thống vận chuyển túi tiết protein ra ngoài màng và điều hòa năng lượng hoặc áp suất thẩm thấu tế bào.',
    summaryEn:
      'Run secretory vesicle trafficking pathways and regulate cellular energy metabolism or osmotic turgor.',
    fungiLinkVi:
      'Nấm sinh trưởng đỉnh nhờ túi tiết di chuyển tới Spitzenkörper và phồng lớn thành thể quả nhờ áp suất trương nước (turgor).',
    fungiLinkEn:
      'Fungal tip growth depends on secretory vesicles reaching the Spitzenkörper, while fruiting bodies expand via osmotic turgor.',
    accentHex: '#10b981',
    boardX: 478,
    boardY: 332,
    elevationZ: 42,
    tasks: [
      {
        id: 'task_func_secretion',
        stageId: 'stage_function',
        titleVi: 'Chạy tuyến tiết protein (ER → Golgi)',
        titleEn: 'Run protein secretion pathway',
        instructionVi:
          'Trong Hoạt động Tế bào, chạy mô phỏng Biểu hiện Gene & Vận chuyển Protein đạt ≥75%.',
        instructionEn:
          'In Cellular Activities, run Gene Expression & Protein Trafficking to ≥75%.',
        requiredEvents: ['secretion_activity_ran'],
        targetTab: 'cellular_activities',
        targetLabelVi: 'Chạy tuyến tiết protein',
        targetLabelEn: 'Run secretion pathway',
        suggestedActivity: 'gene_expression',
      },
      {
        id: 'task_func_energy_osmosis',
        stageId: 'stage_function',
        titleVi: 'Chạy Hô hấp ty thể hoặc Thẩm thấu',
        titleEn: 'Run respiration or osmosis simulation',
        instructionVi:
          'Chạy mô phỏng Hô hấp ty thể hoặc Vận chuyển màng & Thẩm thấu đạt ≥75%.',
        instructionEn:
          'Run Mitochondrial Respiration or Membrane Transport & Osmosis to ≥75%.',
        requiredEvents: ['energy_or_osmosis_ran'],
        targetTab: 'cellular_activities',
        targetLabelVi: 'Mở Hoạt động Tế bào',
        targetLabelEn: 'Open Cellular Activities',
        suggestedActivity: 'membrane_transport',
      },
    ],
  },
  {
    id: 'stage_growth',
    order: 4,
    titleVi: '4. Sinh trưởng & Phát triển',
    titleEn: '4. Growth & Regulation',
    shortTitleVi: 'Sinh trưởng',
    shortTitleEn: 'Growth & Repair',
    eraLabelVi: 'Tăng sinh & Biến đổi',
    eraLabelEn: 'Replication & Plasticity',
    summaryVi:
      'Sao chép chính xác bộ gene qua các thế hệ và khảo sát tác động của đột biến hoặc chỉnh sửa DNA lên kiểu hình.',
    summaryEn:
      'Replicate genomes accurately across generations and test how mutations or targeted edits alter downstream proteins.',
    fungiLinkVi:
      'Hệ sợi nấm phân chia liên tục để lan khắp cơ chất, còn các đột biến trên gene điều hòa ảnh hưởng trực tiếp tới hình thái cuống và mũ nấm.',
    fungiLinkEn:
      'Mycelia divide continuously through substrates, while regulatory gene perturbations directly reshape stipe and pileus morphology.',
    accentHex: '#f59e0b',
    boardX: 655,
    boardY: 230,
    elevationZ: 54,
    tasks: [
      {
        id: 'task_growth_replication',
        stageId: 'stage_growth',
        titleVi: 'Hoàn tất 1 chu kỳ Nhân đôi DNA',
        titleEn: 'Complete a DNA replication run',
        instructionVi:
          'Trong tab Nhân đôi DNA, chạy hoặc tua mô phỏng đạt ≥75% (chế độ chạc chữ Y hoặc so sánh mô hình).',
        instructionEn:
          'In the Replication tab, play or scrub simulation progress to ≥75%.',
        requiredEvents: ['dna_replication_ran'],
        targetTab: 'replication',
        targetLabelVi: 'Mở Nhân đôi DNA',
        targetLabelEn: 'Open Replication',
      },
      {
        id: 'task_growth_mutation_edit',
        stageId: 'stage_growth',
        titleVi: 'Thử nghiệm Đột biến hoặc Kỹ thuật Di truyền',
        titleEn: 'Test a mutation or gene edit',
        instructionVi:
          'Tạo 1 đột biến điểm (ở Genome Explorer / Tích hợp & Đột biến) hoặc lưu 1 lượt CRISPR/PCR/Gel ở Kỹ thuật Di truyền.',
        instructionEn:
          'Apply a point mutation (in Genome Explorer or Integrated tab) or save a CRISPR/PCR/Gel run in Genetic Engineering.',
        requiredEvents: ['mutation_or_engineering_ran'],
        targetTab: 'genetic_engineering',
        targetLabelVi: 'Mở Kỹ thuật Di truyền',
        targetLabelEn: 'Open Genetic Engineering',
      },
    ],
  },
  {
    id: 'stage_repro',
    order: 5,
    titleVi: '5. Sinh sản & Tiến hóa',
    titleEn: '5. Reproduction & Speciation',
    shortTitleVi: 'Sinh sản',
    shortTitleEn: 'Reproduction',
    eraLabelVi: 'Di truyền quần thể',
    eraLabelEn: 'Generations & Speciation',
    summaryVi:
      'Kết hợp tái tổ hợp di truyền, quần thể tiến hóa và chu kỳ vòng đời hoàn chỉnh để sẵn sàng mở nhánh sinh vật đa bào.',
    summaryEn:
      'Combine genetic recombination, population dynamics, and complete life cycles to unlock multicellular lineages.',
    fungiLinkVi:
      'Nấm đảm trải qua vòng đời độc nhất: bào tử (n) → sợi song hạch (n+n) qua tiếp hợp → dung hợp nhân (2n) → giảm phân tạo 4 đảm bào tử.',
    fungiLinkEn:
      'Basidiomycetes follow a distinctive cycle: haploid spore (n) → dikaryotic hyphae (n+n) → karyogamy (2n) → meiosis into 4 basidiospores.',
    accentHex: '#a78bfa',
    boardX: 790,
    boardY: 325,
    elevationZ: 64,
    tasks: [
      {
        id: 'task_repro_genetics',
        stageId: 'stage_repro',
        titleVi: 'Lưu 1 phép lai, phả hệ hoặc quần thể',
        titleEn: 'Save a cross, pedigree, or population run',
        instructionVi:
          'Trong tab Di truyền & Phả hệ, thực hiện và bấm Lưu kết quả cho 1 phép lai, phả hệ hoặc mô phỏng Hardy–Weinberg.',
        instructionEn:
          'In Genetics & Pedigree, run and save one genetic cross, pedigree analysis, or Hardy–Weinberg simulation.',
        requiredEvents: ['genetics_cross_or_hwe_ran'],
        targetTab: 'genetics',
        targetLabelVi: 'Mở Di truyền & Phả hệ',
        targetLabelEn: 'Open Genetics & Pedigree',
      },
      {
        id: 'task_repro_lifecycle',
        stageId: 'stage_repro',
        titleVi: 'Hoàn tất 1 mô phỏng vòng đời sinh sản',
        titleEn: 'Complete a lifecycle simulation',
        instructionVi:
          'Trong tab Virus & Điện thế Neuron, chạy mô phỏng vòng đời virus đạt ≥75% hoặc lưu 1 lượt mô phỏng.',
        instructionEn:
          'In Virus & Action Potential, run a virus lifecycle simulation to ≥75% or save a simulation run.',
        requiredEvents: ['virus_lifecycle_ran'],
        targetTab: 'neuro_virology',
        targetLabelVi: 'Mở Virus & Neuron',
        targetLabelEn: 'Open Virus & Neuron',
      },
    ],
  },
];

export const ALL_EVOLUTION_TASK_IDS: string[] = EVOLUTION_STAGES.flatMap((s) =>
  s.tasks.map((t) => t.id)
);

export const ALL_EVOLUTION_EVENTS: EvolutionEventId[] = Array.from(
  new Set(
    EVOLUTION_STAGES.flatMap((s) => s.tasks.flatMap((t) => t.requiredEvents))
  )
);

export const FUNGI_GATE_POSITION = {
  boardX: 902,
  boardY: 162,
  elevationZ: 82,
};
