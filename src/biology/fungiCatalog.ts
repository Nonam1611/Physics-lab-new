export type FungiZoomLevel = 'macro' | 'hymenium' | 'hypha' | 'apical_tip';

export type FungiPerturbationId =
  | 'none'
  | 'chitin_inhibitor'
  | 'ergosterol_inhibitor'
  | 'spitzenkorper_disrupt';

export interface FungiEnvironmentParams {
  humidityPct: number; // 30..98 %
  temperatureC: number; // 8..38 °C
  co2Ppm: number; // 400..4000 ppm
  lightPct: number; // 0..100 %
  substrateCN: number; // 15..80 (C/N ratio)
  perturbation: FungiPerturbationId;
}

export interface FungiMorphTraits {
  hasAnnulus: boolean;
  hasVolva: boolean;
  hasCapScales: boolean;
  cutawayMode: boolean;
}

export interface FungiPartSpec {
  id: string;
  zoomLevel: FungiZoomLevel;
  nameVi: string;
  nameEn: string;
  roleLabelVi: string;
  roleLabelEn: string;
  compositionVi: string;
  compositionEn: string;
  growthLinkVi: string;
  growthLinkEn: string;
  scaleLabel: string;
  ploidyNoteVi?: string;
  ploidyNoteEn?: string;
  accentHex: string;
}

export interface FungiLifecycleStageSpec {
  index: number;
  id: string;
  startProgress: number;
  endProgress: number;
  ploidyLabel: 'n' | 'n + n' | '2n' | '4 × n';
  titleVi: string;
  titleEn: string;
  summaryVi: string;
  summaryEn: string;
  recommendedZoom: FungiZoomLevel;
}

export interface FungiPresetSpec {
  id: string;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  params: FungiEnvironmentParams;
}

export interface FungiPerturbationSpec {
  id: FungiPerturbationId;
  nameVi: string;
  nameEn: string;
  targetVi: string;
  targetEn: string;
  mechanismVi: string;
  mechanismEn: string;
  growthEffectVi: string;
  growthEffectEn: string;
  accentHex: string;
  exampleAgent: string;
}

export const DEFAULT_FUNGI_ENV: FungiEnvironmentParams = {
  humidityPct: 86,
  temperatureC: 22,
  co2Ppm: 650,
  lightPct: 60,
  substrateCN: 38,
  perturbation: 'none',
};

export const DEFAULT_FUNGI_TRAITS: FungiMorphTraits = {
  hasAnnulus: true,
  hasVolva: false,
  hasCapScales: true,
  cutawayMode: true,
};

export const FUNGI_ZOOM_LEVELS: Array<{
  id: FungiZoomLevel;
  labelVi: string;
  labelEn: string;
  scaleLabel: string;
  defaultPartId: string;
}> = [
  {
    id: 'macro',
    labelVi: '1. Thể quả & Hệ sợi',
    labelEn: '1. Basidiocarp',
    scaleLabel: '1–18 cm',
    defaultPartId: 'pileus',
  },
  {
    id: 'hymenium',
    labelVi: '2. Phiến nấm & Đảm',
    labelEn: '2. Gills & Basidia',
    scaleLabel: '10–80 µm',
    defaultPartId: 'basidium',
  },
  {
    id: 'hypha',
    labelVi: '3. Tế bào sợi nấm',
    labelEn: '3. Dikaryotic Hypha',
    scaleLabel: '3–12 µm',
    defaultPartId: 'dolipore_septum',
  },
  {
    id: 'apical_tip',
    labelVi: '4. Đỉnh sinh trưởng',
    labelEn: '4. Apical Tip',
    scaleLabel: '0.5–3 µm',
    defaultPartId: 'spitzenkorper',
  },
];

export const FUNGI_PARTS: FungiPartSpec[] = [
  // MACRO
  {
    id: 'pileus',
    zoomLevel: 'macro',
    nameVi: 'Mũ nấm (Pileus)',
    nameEn: 'Cap (Pileus)',
    roleLabelVi: 'Bảo vệ & mở rộng phiến bào tử',
    roleLabelEn: 'Spore canopy & protection',
    compositionVi: 'Hệ sợi đan dày (plectenchyma) giàu chitin và β-glucan; bề mặt phủ lớp biểu bì mũ và có thể mang vảy (scales).',
    compositionEn: 'Densified interwoven hyphae rich in chitin and β-glucan, often capped by a pigmented pellicle and optional scales.',
    growthLinkVi: 'Xòe rộng khi CO₂ giảm và độ ẩm đủ cao để tối ưu diện tích phát tán bào tử; nghiêng nhẹ theo ánh sáng xanh.',
    growthLinkEn: 'Expands outward as CO₂ drops and moisture sustains turgor, maximizing spore dispersal area; tracks directional light.',
    scaleLabel: '3–14 cm',
    ploidyNoteVi: 'Sợi song hạch (n + n)',
    ploidyNoteEn: 'Dikaryotic hyphae (n + n)',
    accentHex: '#10b981',
  },
  {
    id: 'lamellae',
    zoomLevel: 'macro',
    nameVi: 'Phiến nấm (Lamellae / Gills)',
    nameEn: 'Gills (Lamellae)',
    roleLabelVi: 'Bề mặt mang lớp sinh bào tử',
    roleLabelEn: 'Hymenium bearing surface',
    compositionVi: 'Các lá mô tỏa tia ở mặt dưới mũ nấm, phủ kín hàng triệu tế bào đảm (basidia).',
    compositionEn: 'Radially arranged vertical plates beneath the cap coated with dense spore-producing basidia.',
    growthLinkVi: 'Xếp thẳng đứng theo trọng lực (hướng địa dương) để bào tử phóng ngang rồi rơi tự do xuống dưới mà không dính vào phiến.',
    growthLinkEn: 'Align strictly vertically via positive gravitropism so ejected spores fall freely between neighboring plates.',
    scaleLabel: '0.2–1.2 mm thick',
    ploidyNoteVi: 'Nơi diễn ra n+n → 2n → 4×n',
    ploidyNoteEn: 'Site of n+n → 2n → 4×n',
    accentHex: '#f59e0b',
  },
  {
    id: 'stipe',
    zoomLevel: 'macro',
    nameVi: 'Cuống nấm (Stipe)',
    nameEn: 'Stalk (Stipe)',
    roleLabelVi: 'Nâng mũ & dẫn nước trương',
    roleLabelEn: 'Structural lift & water conduit',
    compositionVi: 'Các bó sợi nấm song song định hướng dọc, thành chitin dày chịu lực uốn và nén.',
    compositionEn: 'Vertically aligned hyphal bundles reinforced with thick cross-linked chitin walls for buckling resistance.',
    growthLinkVi: 'Giai đoạn vươn nhanh chủ yếu do hút nước tạo áp suất trương (turgor) kéo giãn tế bào có sẵn; CO₂ cao làm cuống vươn dài bất thường.',
    growthLinkEn: 'Rapid elongation is driven mainly by osmotic turgor stretching preformed cells; high CO₂ induces elongated thin stipes.',
    scaleLabel: '4–16 cm',
    ploidyNoteVi: 'Sợi song hạch (n + n)',
    ploidyNoteEn: 'Dikaryotic hyphae (n + n)',
    accentHex: '#cbd5e1',
  },
  {
    id: 'annulus',
    zoomLevel: 'macro',
    nameVi: 'Vòng nấm (Annulus)',
    nameEn: 'Ring (Annulus)',
    roleLabelVi: 'Dấu tích màng che phiến non',
    roleLabelEn: 'Remnant of partial veil',
    compositionVi: 'Dải mô sợi nấm mảnh còn bám quanh cuống sau khi màng bao trong (partial veil) rách ra lúc mũ xòe.',
    compositionEn: 'Membranous collar remaining around the stipe after the partial veil tears during cap expansion.',
    growthLinkVi: 'Bảo vệ phiến nấm non khỏi khô hạn và côn trùng cho đến khi bào tử gần trưởng thành; không có ở mọi loài nấm đảm.',
    growthLinkEn: 'Shields immature gills from desiccation until sporulation nears completion; present only in veiled species.',
    scaleLabel: '0.5–2 cm collar',
    accentHex: '#94a3b8',
  },
  {
    id: 'volva',
    zoomLevel: 'macro',
    nameVi: 'Bao gốc (Volva)',
    nameEn: 'Volva Cup',
    roleLabelVi: 'Dấu tích màng bao chung ở gốc',
    roleLabelEn: 'Remnant of universal veil',
    compositionVi: 'Phần bao hình chén sót lại ở đáy cuống sau khi nụ nấm non phá vỡ màng bao toàn thể.',
    compositionEn: 'Cup-like basal tissue left behind when the expanding primordium bursts through the universal veil.',
    growthLinkVi: 'Che chở cho nụ nấm (primordium) giai đoạn sớm; đặc điểm phân loại quan trọng ở một số chi nấm đảm.',
    growthLinkEn: 'Protects early primordia; a diagnostic taxonomic trait absent in many cultivated species.',
    scaleLabel: '1.5–4 cm cup',
    accentHex: '#a78bfa',
  },
  {
    id: 'mycelium',
    zoomLevel: 'macro',
    nameVi: 'Hệ sợi nấm (Mycelium)',
    nameEn: 'Mycelium Network',
    roleLabelVi: 'Hấp thu dinh dưỡng & tạo nụ',
    roleLabelEn: 'Nutrient foraging & pinning',
    compositionVi: 'Mạng lưới dày đặc sợi nấm phân nhánh trong cơ chất; tiết enzyme ngoại bào (laccase, cellulase, hemicellulase).',
    compositionEn: 'Extensive subterranean web of branching hyphae secreting extracellular laccase, cellulase, and hemicellulase.',
    growthLinkVi: 'Chuyển hóa cơ chất carbon/nitơ thành sinh khối tích lũy và bơm nước lên nụ nấm khi gặp cú sốc nhiệt hoặc giảm CO₂.',
    growthLinkEn: 'Converts substrate C/N into reserve biomass and supplies water upward to initiate primordia when CO₂ drops.',
    scaleLabel: 'mm to meters',
    ploidyNoteVi: 'Sợi thứ cấp (n + n)',
    ploidyNoteEn: 'Secondary hyphae (n + n)',
    accentHex: '#22d3ee',
  },

  // HYMENIUM
  {
    id: 'basidium',
    zoomLevel: 'hymenium',
    nameVi: 'Tế bào Đảm (Basidium)',
    nameEn: 'Basidium Cell',
    roleLabelVi: 'Dung hợp nhân & giảm phân',
    roleLabelEn: 'Karyogamy & meiosis chamber',
    compositionVi: 'Tế bào tận cùng hình chùy nằm trên bề mặt lớp sinh bào tử (hymenium), nối với mạng sợi dưới phiến.',
    compositionEn: 'Club-shaped terminal cell lining the hymenial surface, anchored to the subhymenial hyphal mesh.',
    growthLinkVi: 'Nơi duy nhất trong thể quả diễn ra dung hợp nhân (n+n → 2n) và giảm phân tạo đúng 4 nhân đơn bội mới.',
    growthLinkEn: 'The sole fruiting-body compartment where karyogamy (n+n → 2n) and meiosis produce 4 haploid nuclei.',
    scaleLabel: '20–45 µm long',
    ploidyNoteVi: 'n+n → 2n → 4×n',
    ploidyNoteEn: 'n+n → 2n → 4×n',
    accentHex: '#10b981',
  },
  {
    id: 'sterigmata',
    zoomLevel: 'hymenium',
    nameVi: 'Cuống bào tử (Sterigmata)',
    nameEn: 'Sterigmata Prongs',
    roleLabelVi: 'Giá đỡ & truyền bào tử',
    roleLabelEn: 'Spore stalk & launch mount',
    compositionVi: '4 nhú mảnh hình sừng vươn ra từ đỉnh basidium, thành chitin đàn hồi cao.',
    compositionEn: 'Four slender horn-like apical extensions projecting from the basidium crown with elastic chitin walls.',
    growthLinkVi: 'Dẫn từng nhân đơn bội và bào tương vào đỉnh phình tạo 4 đảm bào tử; điểm yếu cấu trúc hỗ trợ tách phóng tức thời.',
    growthLinkEn: 'Funnel one haploid nucleus and cytoplasm into each nascent spore and form the abscission point for launch.',
    scaleLabel: '3–8 µm long',
    accentHex: '#22d3ee',
  },
  {
    id: 'basidiospore',
    zoomLevel: 'hymenium',
    nameVi: 'Đảm bào tử & Giọt Buller',
    nameEn: 'Basidiospore & Buller Drop',
    roleLabelVi: 'Phát tán thế hệ mới (n)',
    roleLabelEn: 'Ballistospore dispersal (n)',
    compositionVi: 'Bào tử đơn bội thành dày có hila (điểm đính) và giọt nước ngưng tụ (Buller drop) bên cạnh.',
    compositionEn: 'Thick-walled haploid spore featuring a basal hilar appendix and an adjacent condensing water droplet (Buller drop).',
    growthLinkVi: 'Khi giọt Buller chạm màng nước trên mặt bào tử, sức căng bề mặt giải phóng lực phóng bào tử bay ngang khỏi phiến nấm.',
    growthLinkEn: 'Coalescence of the Buller drop with the spore surface film converts surface tension into ballistic horizontal launch.',
    scaleLabel: '5–10 µm',
    ploidyNoteVi: 'Đơn bội (n)',
    ploidyNoteEn: 'Haploid (n)',
    accentHex: '#f59e0b',
  },
  {
    id: 'subhymenium',
    zoomLevel: 'hymenium',
    nameVi: 'Lớp dưới đảm (Subhymenium)',
    nameEn: 'Subhymenial Layer',
    roleLabelVi: 'Cung cấp nước & dinh dưỡng cho đảm',
    roleLabelEn: 'Nutrient feed layer',
    compositionVi: 'Các tế bào sợi ngắn xếp đặc dưới chân basidium và cystidium.',
    compositionEn: 'Compact layer of short interwoven hyphal segments supporting basidia and sterile cystidia.',
    growthLinkVi: 'Điều phối dòng đường hòa tan và nước áp suất cao lên đảm để hoàn tất tạo bào tử hàng loạt.',
    growthLinkEn: 'Delivers dissolved sugars and turgor water directly into maturing basidia during peak sporulation.',
    scaleLabel: '15–35 µm thick',
    accentHex: '#64748b',
  },

  // HYPHA
  {
    id: 'chitin_wall',
    zoomLevel: 'hypha',
    nameVi: 'Thành Chitin–β-glucan & Màng Ergosterol',
    nameEn: 'Chitin–β-glucan Wall & Ergosterol',
    roleLabelVi: 'Khung chịu lực & đích thuốc kháng nấm',
    roleLabelEn: 'Mechanical shell & antifungal target',
    compositionVi: 'Lớp ngoài: mannoprotein; lõi cứng: β-1,3/1,6-glucan & sợi chitin (N-acetylglucosamine); màng trong chứa ergosterol.',
    compositionEn: 'Outer mannoproteins over cross-linked β-1,3/1,6-glucan and crystalline chitin fibrils; inner plasma membrane contains ergosterol.',
    growthLinkVi: 'Chịu áp suất thẩm thấu lớn mà không vỡ; khác hẳn cellulose ở thực vật và peptidoglycan ở vi khuẩn.',
    growthLinkEn: 'Withstands intense internal turgor without lysing; structurally distinct from plant cellulose and bacterial peptidoglycan.',
    scaleLabel: '150–400 nm thick',
    accentHex: '#10b981',
  },
  {
    id: 'dolipore_septum',
    zoomLevel: 'hypha',
    nameVi: 'Vách ngăn Dolipore & Mũ Parenthesome',
    nameEn: 'Dolipore Septum & Parenthesome',
    roleLabelVi: 'Cổng điều phối giữa các khoang sợi',
    roleLabelEn: 'Gated inter-cellular pore',
    compositionVi: 'Vách ngang chitin có viền lỗ phình dày hình thùng (dolipore), che hai mặt bởi mũ lưới nội chất (parenthesome).',
    compositionEn: 'Transverse chitin septum with a swollen barrel-shaped rim (dolipore) flanked by perforated ER caps (parenthesomes).',
    growthLinkVi: 'Cho phép nước, bào tương và chất dinh dưỡng di chuyển nhanh về phía đầu sinh trưởng nhưng kiểm soát di chuyển nhân/bào quan lớn.',
    growthLinkEn: 'Permits rapid nutrient and water streaming toward the growing tip while regulating passage of large organelles.',
    scaleLabel: '0.2–0.6 µm pore',
    accentHex: '#22d3ee',
  },
  {
    id: 'dikaryon_nuclei',
    zoomLevel: 'hypha',
    nameVi: 'Cặp nhân song hạch (Dikaryon)',
    nameEn: 'Dikaryotic Nuclei (n + n)',
    roleLabelVi: 'Hai kiểu giao phối sống chung',
    roleLabelEn: 'Dual mating-type genomes',
    compositionVi: 'Hai nhân đơn bội khác biệt di truyền cùng tồn tại riêng rẽ trong mỗi khoang sợi nấm thứ cấp.',
    compositionEn: 'Two genetically distinct haploid nuclei coexisting without fusing inside each secondary hyphal compartment.',
    growthLinkVi: 'Tăng tính linh hoạt biểu hiện gene và là điều kiện bắt buộc để nấm đảm phân hóa thành thể quả hoàn chỉnh.',
    growthLinkEn: 'Enables genetic complementation and is strictly required to initiate basidiocarp differentiation.',
    scaleLabel: '1.5–3 µm nuclei',
    ploidyNoteVi: 'Song hạch (n + n)',
    ploidyNoteEn: 'Dikaryotic (n + n)',
    accentHex: '#a78bfa',
  },
  {
    id: 'clamp_connection',
    zoomLevel: 'hypha',
    nameVi: 'Mối nối khóa (Clamp Connection)',
    nameEn: 'Clamp Connection',
    roleLabelVi: 'Bảo toàn đúng cặp nhân n + n',
    roleLabelEn: 'Dikaryon fidelity bridge',
    compositionVi: 'Nhánh vòng hình móc mọc ngược qua vị trí vách ngăn mới hình thành khi tế bào phân chia.',
    compositionEn: 'Hook-like lateral bridge arcing backward across the newly forming septum during synchronous mitosis.',
    growthLinkVi: 'Đảm bảo sau mỗi lần nguyên phân, cả hai tế bào con đều nhận đúng 1 nhân kiểu A và 1 nhân kiểu B.',
    growthLinkEn: 'Guarantees that both daughter compartments inherit exactly one nucleus of each mating type after mitosis.',
    scaleLabel: '2–5 µm arc',
    accentHex: '#f59e0b',
  },

  // APICAL TIP
  {
    id: 'spitzenkorper',
    zoomLevel: 'apical_tip',
    nameVi: 'Thể đỉnh (Spitzenkörper)',
    nameEn: 'Spitzenkörper Body',
    roleLabelVi: 'Trung tâm điều phối sinh trưởng đỉnh',
    roleLabelEn: 'Polarized tip-growth engine',
    compositionVi: 'Cụm đậm đặc hàng trăm túi tiết (macro/microvesicles) chứa chitin synthase, bao quanh bởi lõi sợi actin.',
    compositionEn: 'Dynamic cluster of hundreds of chitin-synthase vesicles organized around an actin-rich core just behind the apex.',
    growthLinkVi: 'Quyết định tốc độ và hướng mọc: chỉ cần lệch vị trí sang trái hoặc phải là toàn bộ sợi nấm uốn cong theo hướng đó.',
    growthLinkEn: 'Steers growth direction and rate: shifting its offset relative to the apex immediately curves the entire hypha.',
    scaleLabel: '0.4–1.2 µm',
    accentHex: '#22d3ee',
  },
  {
    id: 'vesicle_stream',
    zoomLevel: 'apical_tip',
    nameVi: 'Túi tiết Chitin Synthase',
    nameEn: 'Secretory Chitin Vesicles',
    roleLabelVi: 'Vận chuyển vật liệu xây thành mới',
    roleLabelEn: 'Wall-building cargo flux',
    compositionVi: 'Túi màng xuất phát từ ER/Golgi chứa enzyme tổng hợp chitin, glucan và enzyme phân giải cơ chất ngoại bào.',
    compositionEn: 'Golgi-derived vesicles carrying chitin synthase, β-glucan modifiers, and extracellular hydrolytic enzymes.',
    growthLinkVi: 'Hợp màng tại vùng đỉnh còn mềm dẻo để chèn vật liệu mới; nếu thiếu dòng túi này, đầu sợi ngừng dài ngay.',
    growthLinkEn: 'Fuse at the plastic apical dome to deposit new membrane and wall polymers; halting flux arrests extension instantly.',
    scaleLabel: '60–120 nm',
    accentHex: '#10b981',
  },
  {
    id: 'cytoskeleton_tracks',
    zoomLevel: 'apical_tip',
    nameVi: 'Đường ray Vi ống & Sợi Actin',
    nameEn: 'Microtubules & Actin Cables',
    roleLabelVi: 'Vận chuyển định hướng tới mũi sợi',
    roleLabelEn: 'Directed motor-protein rails',
    compositionVi: 'Vi ống chạy dọc trục sợi (vận chuyển xa nhờ kinesin) nối với mạng cáp actin ngắn tại vòm đỉnh (myosin).',
    compositionEn: 'Axial microtubules driving long-range kinesin delivery paired with apical actin cables for final myosin docking.',
    growthLinkVi: 'Nếu vi ống hoặc actin bị đứt gãy, Spitzenkörper tan rã và sợi nấm mất cực tính, phình tròn hoặc phân nhánh loạn.',
    growthLinkEn: 'Disrupting these rails dissolves the Spitzenkörper, causing loss of polarity, swelling, or aberrant branching.',
    scaleLabel: '7–25 nm fibers',
    accentHex: '#f59e0b',
  },
];

export const FUNGI_LIFECYCLE_STAGES: FungiLifecycleStageSpec[] = [
  {
    index: 1,
    id: 'spore',
    startProgress: 0,
    endProgress: 0.125,
    ploidyLabel: 'n',
    titleVi: '1. Bào tử đơn bội (n)',
    titleEn: '1. Haploid Spore (n)',
    summaryVi: 'Đảm bào tử ở trạng thái nghỉ, chỉ nảy mầm khi độ ẩm và nhiệt độ vượt ngưỡng an toàn.',
    summaryEn: 'Dormant basidiospore awaits sufficient moisture and favorable temperature to break dormancy.',
    recommendedZoom: 'hymenium',
  },
  {
    index: 2,
    id: 'germination',
    startProgress: 0.125,
    endProgress: 0.25,
    ploidyLabel: 'n',
    titleVi: '2. Nảy mầm & Sợi sơ cấp',
    titleEn: '2. Germination & Monokaryon',
    summaryVi: 'Spitzenkörper hình thành ở cực đầu, kéo ống mầm vươn dài nhờ dòng túi tiết chitin.',
    summaryEn: 'A Spitzenkörper assembles at the pole, driving chitin vesicle delivery into the germ tube.',
    recommendedZoom: 'apical_tip',
  },
  {
    index: 3,
    id: 'plasmogamy',
    startProgress: 0.25,
    endProgress: 0.375,
    ploidyLabel: 'n + n',
    titleVi: '3. Tiếp hợp bào tương (Dikaryon)',
    titleEn: '3. Plasmogamy (n + n)',
    summaryVi: 'Hai sợi nấm khác kiểu giao phối hòa bào tương nhưng chưa dung hợp nhân, tạo mối nối khóa.',
    summaryEn: 'Compatible hyphae fuse cytoplasm while keeping both nuclei separate via clamp connections.',
    recommendedZoom: 'hypha',
  },
  {
    index: 4,
    id: 'mycelium_colonization',
    startProgress: 0.375,
    endProgress: 0.5,
    ploidyLabel: 'n + n',
    titleVi: '4. Lan rộng hệ sợi nấm',
    titleEn: '4. Mycelium Colonization',
    summaryVi: 'Mạng mycelium phân nhánh dày trong cơ chất, tiết laccase/cellulase để tích trữ năng lượng.',
    summaryEn: 'Branching mycelium colonizes substrate, secreting laccase and cellulase to build reserves.',
    recommendedZoom: 'macro',
  },
  {
    index: 5,
    id: 'pinning',
    startProgress: 0.5,
    endProgress: 0.625,
    ploidyLabel: 'n + n',
    titleVi: '5. Tạo nụ nấm (Pinning)',
    titleEn: '5. Primordium Initiation',
    summaryVi: 'CO₂ giảm, ánh sáng và độ ẩm phù hợp kích hoạt hệ sợi cuộn xoắn thành nụ thể quả non.',
    summaryEn: 'Reduced CO₂, ambient light, and high humidity trigger hyphal knotting into primordia.',
    recommendedZoom: 'macro',
  },
  {
    index: 6,
    id: 'elongation',
    startProgress: 0.625,
    endProgress: 0.75,
    ploidyLabel: 'n + n',
    titleVi: '6. Giãn cuống & phân hóa mũ',
    titleEn: '6. Turgor Elongation',
    summaryVi: 'Nước thẩm thấu đẩy áp suất trương làm cuống vươn nhanh và định hình các phiến nấm dưới mũ.',
    summaryEn: 'Osmotic turgor rapidly elongates the stipe and differentiates vertical lamellae beneath the cap.',
    recommendedZoom: 'macro',
  },
  {
    index: 7,
    id: 'meiosis',
    startProgress: 0.75,
    endProgress: 0.875,
    ploidyLabel: '2n',
    titleVi: '7. Dung hợp nhân & Giảm phân',
    titleEn: '7. Karyogamy & Meiosis',
    summaryVi: 'Trên tế bào đảm (basidium), hai nhân hợp nhất thành 2n rồi giảm phân ngay thành 4 nhân đơn bội.',
    summaryEn: 'Inside each basidium, nuclei fuse (2n) and immediately undergo meiosis into four haploid nuclei.',
    recommendedZoom: 'hymenium',
  },
  {
    index: 8,
    id: 'sporulation',
    startProgress: 0.875,
    endProgress: 1.01,
    ploidyLabel: '4 × n',
    titleVi: '8. Bung mũ & Phóng bào tử',
    titleEn: '8. Ballistospore Release',
    summaryVi: 'Mũ xòe tối đa, giọt Buller kích hoạt phóng hàng loạt bào tử đơn bội phát tán theo luồng khí.',
    summaryEn: 'Cap opens wide while Buller drops launch haploid basidiospores into convective air currents.',
    recommendedZoom: 'hymenium',
  },
];

export const FUNGI_PRESETS: FungiPresetSpec[] = [
  {
    id: 'optimal',
    labelVi: 'Tối ưu',
    labelEn: 'Optimal',
    descriptionVi: 'Độ ẩm 86%, nhiệt 22°C, CO₂ thông thoáng 650 ppm — mũ cân đối, cuống chắc.',
    descriptionEn: '86% RH, 22°C, 650 ppm CO₂ — balanced cap spread and sturdy stipe.',
    params: { ...DEFAULT_FUNGI_ENV },
  },
  {
    id: 'high_co2',
    labelVi: 'CO₂ cao',
    labelEn: 'High CO₂',
    descriptionVi: 'CO₂ tăng lên 2800 ppm — cuống kéo dài ngoằng, mũ thu hẹp không chịu bung.',
    descriptionEn: '2800 ppm CO₂ — etiolated elongated stipe with suppressed narrow cap.',
    params: {
      humidityPct: 86,
      temperatureC: 22,
      co2Ppm: 2800,
      lightPct: 55,
      substrateCN: 38,
      perturbation: 'none',
    },
  },
  {
    id: 'dry_air',
    labelVi: 'Thiếu ẩm',
    labelEn: 'Low Humidity',
    descriptionVi: 'Độ ẩm giảm còn 44% — tụt áp suất trương (turgor), cuống thấp và nứt viền mũ.',
    descriptionEn: '44% RH — low turgor pressure slows elongation and restricts cap opening.',
    params: {
      humidityPct: 44,
      temperatureC: 24,
      co2Ppm: 700,
      lightPct: 60,
      substrateCN: 38,
      perturbation: 'none',
    },
  },
  {
    id: 'cold_pinning',
    labelVi: 'Sốc lạnh tạo nụ',
    labelEn: 'Pinning Trigger',
    descriptionVi: 'Nhiệt hạ còn 14°C, ẩm cao 92%, gió thoáng 480 ppm — tối ưu kích thích phân hóa nụ.',
    descriptionEn: '14°C shock, 92% RH, fresh 480 ppm air — stimulates dense primordia formation.',
    params: {
      humidityPct: 92,
      temperatureC: 14,
      co2Ppm: 480,
      lightPct: 75,
      substrateCN: 34,
      perturbation: 'none',
    },
  },
  {
    id: 'heat_stress',
    labelVi: 'Nhiệt cao ức chế',
    labelEn: 'Heat Stress',
    descriptionVi: '34°C gây stress protein và suy giảm enzyme — sinh trưởng chậm, hệ sợi yếu.',
    descriptionEn: '34°C impairs enzyme stability and drastically lowers growth velocity.',
    params: {
      humidityPct: 78,
      temperatureC: 34,
      co2Ppm: 1100,
      lightPct: 50,
      substrateCN: 45,
      perturbation: 'none',
    },
  },
];

export const FUNGI_PERTURBATIONS: FungiPerturbationSpec[] = [
  {
    id: 'none',
    nameVi: 'Không ức chế (Bình thường)',
    nameEn: 'Wild-type (Uninhibited)',
    targetVi: 'Đầy đủ thành Chitin, màng Ergosterol & Spitzenkörper',
    targetEn: 'Intact chitin wall, ergosterol membrane & Spitzenkörper',
    mechanismVi: 'Tuyến tiết Golgi đưa chitin synthase liên tục tới đỉnh sợi nấm, giữ thành vững chắc chịu turgor.',
    mechanismEn: 'Continuous vesicle delivery supplies chitin synthase to the tip while maintaining structural resistance.',
    growthEffectVi: 'Sinh trưởng định hướng cực tính ổn định, thể quả phát triển đúng tiềm năng môi trường.',
    growthEffectEn: 'Sustains polarized tip extension and normal fruiting body morphogenesis.',
    accentHex: '#10b981',
    exampleAgent: 'Control',
  },
  {
    id: 'chitin_inhibitor',
    nameVi: 'Ức chế Chitin Synthase',
    nameEn: 'Chitin Synthase Inhibitor',
    targetVi: 'Polymer thành tế bào Chitin',
    targetEn: 'Chitin cell wall polymerization',
    mechanismVi: 'Chặn enzym tổng hợp chuỗi β-1,4-N-acetylglucosamine làm thành nấm ở mũi mỏng dần và mất độ cứng.',
    mechanismEn: 'Blocks N-acetylglucosamine chain synthesis, thinning the load-bearing apical wall.',
    growthEffectVi: 'Đầu sợi phình to như bong bóng, dễ vỡ dưới áp suất trương; cuống nấm biến dạng và ngừng vươn.',
    growthEffectEn: 'Hyphal tips swell like balloons under turgor pressure; stipe extension collapses sharply.',
    accentHex: '#f43f5e',
    exampleAgent: 'Nikkomycin Z / Polyoxin',
  },
  {
    id: 'ergosterol_inhibitor',
    nameVi: 'Ức chế tổng hợp Ergosterol',
    nameEn: 'Ergosterol Biosynthesis Block',
    targetVi: 'Sterol màng sinh chất (CYP51)',
    targetEn: 'Plasma membrane sterols (CYP51)',
    mechanismVi: 'Cản trở tổng hợp ergosterol làm tăng tính thấm màng, rối loạn bơm ion và hoạt động enzyme gắn màng.',
    mechanismEn: 'Depletes membrane ergosterol, causing permeability leakage and destabilized membrane pumps.',
    growthEffectVi: 'Giảm mạnh áp suất trương hiệu dụng, sợi nấm ngắn dày bất thường và thể quả còi cọc.',
    growthEffectEn: 'Reduces effective osmotic turgor, producing stunted irregular hyphae and undersized caps.',
    accentHex: '#f59e0b',
    exampleAgent: 'Azole antifungals',
  },
  {
    id: 'spitzenkorper_disrupt',
    nameVi: 'Rối loạn Spitzenkörper / Vi ống',
    nameEn: 'Spitzenkörper / Microtubule Disruption',
    targetVi: 'Khung xương vận chuyển túi tiết',
    targetEn: 'Vesicle rail cytoskeleton',
    mechanismVi: 'Phá vỡ đường ray vi ống và cáp actin làm túi tiết chitin không còn tập trung đúng cực đầu.',
    mechanismEn: 'Depolymerizes axial microtubules and actin cables, scattering secretory vesicles off the apex.',
    growthEffectVi: 'Mất hoàn toàn cực tính sinh trưởng: đầu sợi tán loạn, phân nhánh bất thường và không tạo được thể quả đều.',
    growthEffectEn: 'Abolishes polarized tip growth, resulting in diffuse swelling and chaotic lateral branching.',
    accentHex: '#a78bfa',
    exampleAgent: 'Benomyl / Nocodazole',
  },
];
