export interface CategoryItem {
  vi: string;
  en: string;
}

export interface ModelCatalogItem {
  id: string;
  index: string;
  category: string;
  categoryEn: string;
  name: string;
  nameEn: string;
  tagline: string;
  taglineEn: string;
  blurb: string;
  blurbEn: string;
  accent: string;
  tags: string[];
  tagsEn: string[];
}

export const CATEGORIES: CategoryItem[] = [
  {
    "vi": "Động học",
    "en": "Kinematics"
  },
  {
    "vi": "Chuyển động 2D",
    "en": "2D motion"
  },
  {
    "vi": "Động lực học",
    "en": "Dynamics"
  },
  {
    "vi": "Dao động",
    "en": "Oscillations"
  },
  {
    "vi": "Bảo toàn",
    "en": "Conservation"
  },
  {
    "vi": "Năng lượng & công",
    "en": "Energy & work"
  },
  {
    "vi": "Động lượng và xung lượng",
    "en": "Momentum & impulse"
  },
  {
    "vi": "Vật liệu & chất lưu",
    "en": "Materials & fluids"
  },
  {
    "vi": "Nhiệt học",
    "en": "Thermodynamics"
  },
  {
    "vi": "Sóng & âm",
    "en": "Waves & sound"
  },
  {
    "vi": "Điện & từ",
    "en": "Electricity & magnetism"
  },
  {
    "vi": "Quang học",
    "en": "Optics"
  }
];

export const MODELS_CATALOG: ModelCatalogItem[] = [
  {
    "id": "projectile",
    "index": "01",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném xiên",
    "nameEn": "Projectile motion",
    "tagline": "Quỹ đạo parabol dưới trọng lực không đổi.",
    "taglineEn": "Parabolic path under constant gravity.",
    "blurb": "Khảo sát quỹ đạo, tầm bay, độ cao cực đại và vectơ vận tốc tức thời của vật ném xiên từ độ cao ban đầu.",
    "blurbEn": "Khảo sát quỹ đạo, tầm bay, độ cao cực đại và vectơ vận tốc tức thời của vật ném xiên từ độ cao ban đầu.",
    "accent": "#1D4ED8",
    "tags": [
      "Quỹ đạo",
      "Vectơ vận tốc",
      "Tầm bay"
    ],
    "tagsEn": [
      "Trajectory",
      "Velocity vectors",
      "Range"
    ]
  },
  {
    "id": "uniform",
    "index": "02",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Chuyển động thẳng biến đổi đều",
    "nameEn": "Uniformly accelerated motion",
    "tagline": "Gia tốc không đổi, vận tốc biến thiên tuyến tính.",
    "taglineEn": "Constant acceleration, velocity changing linearly.",
    "blurb": "Một trục toạ độ, một gia tốc. Bao gồm chuyển động nhanh dần, chậm dần đều cùng điểm đổi chiều khi v = 0.",
    "blurbEn": "Một trục toạ độ, một gia tốc. Bao gồm chuyển động nhanh dần, chậm dần đều cùng điểm đổi chiều khi v = 0.",
    "accent": "#0E7C66",
    "tags": [
      "Đổi chiều",
      "Đồ thị v–t",
      "Gia tốc âm"
    ],
    "tagsEn": [
      "Reversal",
      "v–t graph",
      "Negative acceleration"
    ]
  },
  {
    "id": "freefall",
    "index": "03",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Rơi tự do & ném thẳng đứng",
    "nameEn": "Free fall & vertical throw",
    "tagline": "Một trục thẳng đứng, vận tốc đổi dấu tại đỉnh.",
    "taglineEn": "One vertical axis, velocity flips sign at the top.",
    "blurb": "Thả rơi, ném lên hoặc ném xuống với vận tốc ban đầu có dấu tuỳ ý; so sánh quãng đường với độ dời.",
    "blurbEn": "Thả rơi, ném lên hoặc ném xuống với vận tốc ban đầu có dấu tuỳ ý; so sánh quãng đường với độ dời.",
    "accent": "#0369A1",
    "tags": [
      "Rơi tự do",
      "Vận tốc âm",
      "Độ dời"
    ],
    "tagsEn": [
      "Free fall",
      "Negative velocity",
      "Displacement"
    ]
  },
  {
    "id": "braking",
    "index": "04",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Hãm phanh đến dừng",
    "nameEn": "Braking to a stop",
    "tagline": "Chạy đều hết thời gian phản ứng rồi chậm dần đều.",
    "taglineEn": "Cruise through the reaction time, then brake uniformly.",
    "blurb": "Tách quãng đường phản ứng và quãng đường phanh, kiểm tra công thức v₀²/(2a) và trạng thái đứng yên sau khi dừng.",
    "blurbEn": "Tách quãng đường phản ứng và quãng đường phanh, kiểm tra công thức v₀²/(2a) và trạng thái đứng yên sau khi dừng.",
    "accent": "#B91C1C",
    "tags": [
      "Gia tốc âm",
      "Quãng đường phanh",
      "Phản ứng"
    ],
    "tagsEn": [
      "Negative acceleration",
      "Braking distance",
      "Reaction time"
    ]
  },
  {
    "id": "two_cars",
    "index": "05",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Hai xe gặp nhau",
    "nameEn": "Two cars meeting",
    "tagline": "Hai vật cùng trục, một vận tốc âm.",
    "taglineEn": "Two bodies on one axis, one with negative velocity.",
    "blurb": "Khảo sát khoảng cách giảm dần và thời điểm gặp nhau từ tốc độ tương đối; kiểm tra dấu của vận tốc ngược chiều.",
    "blurbEn": "Khảo sát khoảng cách giảm dần và thời điểm gặp nhau từ tốc độ tương đối; kiểm tra dấu của vận tốc ngược chiều.",
    "accent": "#B45309",
    "tags": [
      "Vận tốc tương đối",
      "Gặp nhau",
      "Dấu vận tốc"
    ],
    "tagsEn": [
      "Relative velocity",
      "Meeting point",
      "Velocity sign"
    ]
  },
  {
    "id": "staged",
    "index": "06",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Ba giai đoạn chuyển động",
    "nameEn": "Three-stage motion",
    "tagline": "Nhanh dần – đều – chậm dần, đồ thị v–t hình thang.",
    "taglineEn": "Speed up – steady – slow down: a trapezoidal v–t graph.",
    "blurb": "Chia hành trình thành ba giai đoạn có gia tốc khác nhau, kiểm tra từng mốc chuyển tiếp và tổng quãng đường.",
    "blurbEn": "Chia hành trình thành ba giai đoạn có gia tốc khác nhau, kiểm tra từng mốc chuyển tiếp và tổng quãng đường.",
    "accent": "#7C3AED",
    "tags": [
      "Từng giai đoạn",
      "Đồ thị hình thang",
      "Mốc chuyển tiếp"
    ],
    "tagsEn": [
      "Stage by stage",
      "Trapezoidal graph",
      "Transition points"
    ]
  },
  {
    "id": "avg_speed",
    "index": "07",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Đi và về: vận tốc trung bình",
    "nameEn": "Round trip: average velocity",
    "tagline": "Độ dời bằng 0 nhưng quãng đường khác 0.",
    "taglineEn": "Zero displacement, non-zero distance.",
    "blurb": "Đi một chiều rồi quay về với tốc độ khác nhau: phân biệt vận tốc trung bình với tốc độ trung bình (trung bình điều hoà).",
    "blurbEn": "Đi một chiều rồi quay về với tốc độ khác nhau: phân biệt vận tốc trung bình với tốc độ trung bình (trung bình điều hoà).",
    "accent": "#0F766E",
    "tags": [
      "Đổi chiều",
      "Vận tốc trung bình",
      "Quãng đường"
    ],
    "tagsEn": [
      "Reversal",
      "Average velocity",
      "Distance"
    ]
  },
  {
    "id": "bounce",
    "index": "08",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Bóng nảy",
    "nameEn": "Bouncing ball",
    "tagline": "Va chạm đảo chiều vận tốc, độ cao giảm theo e².",
    "taglineEn": "The impact reverses velocity; height drops by e².",
    "blurb": "Mỗi lần chạm đất vận tốc đổi dấu và nhân với hệ số phục hồi e; theo dõi chuỗi độ cao và năng lượng mất dần.",
    "blurbEn": "Mỗi lần chạm đất vận tốc đổi dấu và nhân với hệ số phục hồi e; theo dõi chuỗi độ cao và năng lượng mất dần.",
    "accent": "#C2410C",
    "tags": [
      "Hệ số phục hồi",
      "Đảo chiều",
      "Năng lượng"
    ],
    "tagsEn": [
      "Restitution",
      "Reversal",
      "Energy"
    ]
  },
  {
    "id": "drag_fall",
    "index": "09",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Rơi có lực cản",
    "nameEn": "Fall with drag",
    "tagline": "Vận tốc tiến dần tới giá trị giới hạn mg/k.",
    "taglineEn": "Velocity approaches the terminal value mg/k.",
    "blurb": "So sánh nghiệm giải tích của phương trình Newton có lực cản tuyến tính với rơi tự do: thời gian dài hơn, gia tốc giảm về 0.",
    "blurbEn": "So sánh nghiệm giải tích của phương trình Newton có lực cản tuyến tính với rơi tự do: thời gian dài hơn, gia tốc giảm về 0.",
    "accent": "#475569",
    "tags": [
      "Vận tốc giới hạn",
      "Lực cản",
      "Nghiệm giải tích"
    ],
    "tagsEn": [
      "Terminal velocity",
      "Drag",
      "Analytic solution"
    ]
  },
  {
    "id": "circular",
    "index": "10",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Chuyển động tròn đều",
    "nameEn": "Uniform circular motion",
    "tagline": "Vận tốc tiếp tuyến, gia tốc hướng tâm.",
    "taglineEn": "Tangential velocity, centripetal acceleration.",
    "blurb": "Phân tích vectơ vận tốc thành hai thành phần trên các trục và kiểm tra hệ thức a = v²/R theo thời gian thực.",
    "blurbEn": "Phân tích vectơ vận tốc thành hai thành phần trên các trục và kiểm tra hệ thức a = v²/R theo thời gian thực.",
    "accent": "#BE123C",
    "tags": [
      "Hướng tâm",
      "Phân chi vectơ",
      "Tốc độ góc"
    ],
    "tagsEn": [
      "Centripetal",
      "Vector components",
      "Angular speed"
    ]
  },
  {
    "id": "circular_variable",
    "index": "11",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Chuyển động tròn biến đổi đều",
    "nameEn": "Accelerated circular motion",
    "tagline": "Hai thành phần gia tốc: hướng tâm và tiếp tuyến.",
    "taglineEn": "Two acceleration components: centripetal and tangential.",
    "blurb": "Thay đổi gia tốc góc β để thấy tốc độ góc biến thiên tuyến tính, góc quay theo bậc hai và độ lớn hai thành phần gia tốc.",
    "blurbEn": "Thay đổi gia tốc góc β để thấy tốc độ góc biến thiên tuyến tính, góc quay theo bậc hai và độ lớn hai thành phần gia tốc.",
    "accent": "#9D174D",
    "tags": [
      "Gia tốc góc",
      "Tiếp tuyến",
      "Nhanh dần"
    ],
    "tagsEn": [
      "Angular acceleration",
      "Tangential",
      "Speeding up"
    ]
  },
  {
    "id": "incline",
    "index": "12",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Mặt phẳng nghiêng & ma sát",
    "nameEn": "Inclined plane & friction",
    "tagline": "Phân tích lực, phép chiếu và điều kiện cân bằng.",
    "taglineEn": "Force analysis, projections and equilibrium conditions.",
    "blurb": "Tách trọng lực thành hai thành phần song song và vuông góc với mặt phẳng, so sánh với áp lực và lực ma sát.",
    "blurbEn": "Tách trọng lực thành hai thành phần song song và vuông góc với mặt phẳng, so sánh với áp lực và lực ma sát.",
    "accent": "#B45309",
    "tags": [
      "Phân tích lực",
      "Phép chiếu",
      "Cân bằng"
    ],
    "tagsEn": [
      "Force analysis",
      "Projection",
      "Equilibrium"
    ]
  },
  {
    "id": "spring",
    "index": "13",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Con lắc lò xo",
    "nameEn": "Spring oscillator",
    "tagline": "Dao động điều hoà và bảo toàn cơ năng.",
    "taglineEn": "Harmonic oscillation and conserved mechanical energy.",
    "blurb": "Theo dõi li độ, vận tốc, gia tốc và sự chuyển hoá giữa động năng với thế năng đàn hồi theo thời gian.",
    "blurbEn": "Theo dõi li độ, vận tốc, gia tốc và sự chuyển hoá giữa động năng với thế năng đàn hồi theo thời gian.",
    "accent": "#7C3AED",
    "tags": [
      "Dao động điều hoà",
      "Năng lượng",
      "Chu kỳ"
    ],
    "tagsEn": [
      "Harmonic motion",
      "Energy",
      "Period"
    ]
  },
  {
    "id": "pendulum",
    "index": "14",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Con lắc đơn",
    "nameEn": "Simple pendulum",
    "tagline": "Dao động tuần hoàn và giới hạn góc nhỏ.",
    "taglineEn": "Periodic oscillation and the small-angle limit.",
    "blurb": "So sánh nghiệm số đầy đủ với xấp xỉ góc nhỏ, thấy rõ sai lệch chu kỳ tăng theo biên độ góc.",
    "blurbEn": "So sánh nghiệm số đầy đủ với xấp xỉ góc nhỏ, thấy rõ sai lệch chu kỳ tăng theo biên độ góc.",
    "accent": "#0F766E",
    "tags": [
      "Góc nhỏ",
      "Sai lệch chu kỳ",
      "Lực căng"
    ],
    "tagsEn": [
      "Small angle",
      "Period error",
      "Tension"
    ]
  },
  {
    "id": "shm",
    "index": "15",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Dao động điều hoà",
    "nameEn": "Simple harmonic motion",
    "tagline": "x = A·cos(ωt + φ): pha, chu kỳ, năng lượng.",
    "taglineEn": "x = A·cos(ωt + φ): phase, period, energy.",
    "blurb": "Mô hình tổng quát không gắn với lực cụ thể: đổi biên độ, chu kỳ và pha ban đầu để khảo sát quan hệ giữa x, v và a.",
    "blurbEn": "Mô hình tổng quát không gắn với lực cụ thể: đổi biên độ, chu kỳ và pha ban đầu để khảo sát quan hệ giữa x, v và a.",
    "accent": "#6D28D9",
    "tags": [
      "Pha ban đầu",
      "Li độ – vận tốc",
      "Cơ năng"
    ],
    "tagsEn": [
      "Initial phase",
      "Position – velocity",
      "Mechanical energy"
    ]
  },
  {
    "id": "collision",
    "index": "16",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Va chạm một chiều",
    "nameEn": "One-dimensional collision",
    "tagline": "Động lượng và năng lượng trong va chạm.",
    "taglineEn": "Momentum and energy in a collision.",
    "blurb": "Thay đổi hệ số đàn hồi để đi từ va chạm hoàn toàn đàn hồi tới mềm, kiểm tra động lượng bảo toàn từng bước.",
    "blurbEn": "Thay đổi hệ số đàn hồi để đi từ va chạm hoàn toàn đàn hồi tới mềm, kiểm tra động lượng bảo toàn từng bước.",
    "accent": "#B91C1C",
    "tags": [
      "Động lượng",
      "Hệ số đàn hồi",
      "Năng lượng"
    ],
    "tagsEn": [
      "Momentum",
      "Restitution",
      "Energy"
    ]
  },
  {
    "id": "friction_block",
    "index": "17",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Lực ma sát trên mặt ngang",
    "nameEn": "Friction on a level surface",
    "tagline": "Kéo – ma sát – gia tốc, và giới hạn đứng yên μN.",
    "taglineEn": "Pull – friction – acceleration, and the static limit μN.",
    "blurb": "So sánh lực kéo với ma sát cực đại để biết vật đứng yên hay trượt, rồi theo dõi gia tốc, quãng đường và công của từng lực.",
    "blurbEn": "So sánh lực kéo với ma sát cực đại để biết vật đứng yên hay trượt, rồi theo dõi gia tốc, quãng đường và công của từng lực.",
    "accent": "#B45309",
    "tags": [
      "Ma sát Coulomb",
      "Điều kiện trượt",
      "Định luật II"
    ],
    "tagsEn": [
      "Coulomb friction",
      "Sliding threshold",
      "Newton's second law"
    ]
  },
  {
    "id": "work_energy",
    "index": "18",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Công và động năng",
    "nameEn": "Work and kinetic energy",
    "tagline": "Kéo xiên góc làm giảm áp lực và ma sát.",
    "taglineEn": "Pulling at an angle lowers the normal force and friction.",
    "blurb": "Lực kéo hợp góc α với phương ngang: tính công của lực kéo, công cản của ma sát và kiểm tra định lý động năng theo từng bước thời gian.",
    "blurbEn": "Lực kéo hợp góc α với phương ngang: tính công của lực kéo, công cản của ma sát và kiểm tra định lý động năng theo từng bước thời gian.",
    "accent": "#0F766E",
    "tags": [
      "Định lý động năng",
      "Công của lực",
      "Góc kéo"
    ],
    "tagsEn": [
      "Work–energy theorem",
      "Work done",
      "Pull angle"
    ]
  },
  {
    "id": "elevator",
    "index": "19",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Thang máy & trọng lượng biểu kiến",
    "nameEn": "Elevator & apparent weight",
    "tagline": "N = m(g + a): tăng trọng, giảm trọng, không trọng lượng.",
    "taglineEn": "N = m(g + a): heavier, lighter, weightless.",
    "blurb": "Đặt gia tốc thang máy tuỳ ý, kể cả rơi tự do, để thấy áp lực lên sàn thay đổi dù trọng lượng thật không đổi.",
    "blurbEn": "Đặt gia tốc thang máy tuỳ ý, kể cả rơi tự do, để thấy áp lực lên sàn thay đổi dù trọng lượng thật không đổi.",
    "accent": "#0369A1",
    "tags": [
      "Trọng lượng biểu kiến",
      "Không trọng lượng",
      "Hệ quy chiếu"
    ],
    "tagsEn": [
      "Apparent weight",
      "Weightlessness",
      "Reference frame"
    ]
  },
  {
    "id": "two_ropes",
    "index": "20",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Vật treo hai dây",
    "nameEn": "Body on two ropes",
    "tagline": "Hạ vật xuống, góc dây giảm, lực căng tăng.",
    "taglineEn": "Lowering the body widens the angle and raises tension.",
    "blurb": "Phân tích cân bằng của vật treo bởi hai dây đối xứng: thành phần ngang triệt tiêu, thành phần đứng cân bằng trọng lượng.",
    "blurbEn": "Phân tích cân bằng của vật treo bởi hai dây đối xứng: thành phần ngang triệt tiêu, thành phần đứng cân bằng trọng lượng.",
    "accent": "#475569",
    "tags": [
      "Cân bằng lực",
      "Phân tích vectơ",
      "Lực căng"
    ],
    "tagsEn": [
      "Force equilibrium",
      "Vector analysis",
      "Tension"
    ]
  },
  {
    "id": "atwood",
    "index": "21",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Ròng rọc Atwood",
    "nameEn": "Atwood machine",
    "tagline": "Hai vật qua ròng rọc: a = (m₂−m₁)g/(m₁+m₂).",
    "taglineEn": "Two masses over a pulley: a = (m₂−m₁)g/(m₁+m₂).",
    "blurb": "Kiểm tra gia tốc của hệ hai vật, lực căng dây nhỏ hơn trọng lượng và sự chuyển hoá thế năng thành động năng.",
    "blurbEn": "Kiểm tra gia tốc của hệ hai vật, lực căng dây nhỏ hơn trọng lượng và sự chuyển hoá thế năng thành động năng.",
    "accent": "#7C3AED",
    "tags": [
      "Ròng rọc",
      "Lực căng",
      "Bảo toàn năng lượng"
    ],
    "tagsEn": [
      "Pulley",
      "Tension",
      "Energy conservation"
    ]
  },
  {
    "id": "pulley_table",
    "index": "22",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Vật trên bàn và vật treo",
    "nameEn": "Block on a table, mass hanging",
    "tagline": "Sức căng kéo vật vượt ma sát trên mặt bàn.",
    "taglineEn": "Tension must overcome friction on the table.",
    "blurb": "Hai vật nối dây qua ròng rọc ở mép bàn: so sánh m₂g với μm₁g để biết hệ đứng yên hay chuyển động, rồi kiểm tra lực căng.",
    "blurbEn": "Hai vật nối dây qua ròng rọc ở mép bàn: so sánh m₂g với μm₁g để biết hệ đứng yên hay chuyển động, rồi kiểm tra lực căng.",
    "accent": "#0E7C66",
    "tags": [
      "Ròng rọc",
      "Ma sát",
      "Hệ hai vật"
    ],
    "tagsEn": [
      "Pulley",
      "Friction",
      "Two-body system"
    ]
  },
  {
    "id": "train_three",
    "index": "23",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Ba vật nối dây",
    "nameEn": "Three bodies on a string",
    "tagline": "Cùng gia tốc, khác lực căng: T₁ > T₂.",
    "taglineEn": "Same acceleration, different tensions: T₁ > T₂.",
    "blurb": "Một lực kéo đặt vào vật cuối của chuỗi ba vật trên sàn nhẵn: xét từng hệ con để thấy lực căng giảm dần về phía sau.",
    "blurbEn": "Một lực kéo đặt vào vật cuối của chuỗi ba vật trên sàn nhẵn: xét từng hệ con để thấy lực căng giảm dần về phía sau.",
    "accent": "#334155",
    "tags": [
      "Hệ nhiều vật",
      "Lực căng",
      "Cùng gia tốc"
    ],
    "tagsEn": [
      "Multi-body system",
      "Tension",
      "Common acceleration"
    ]
  },
  {
    "id": "stacked",
    "index": "24",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Hai khối xếp chồng",
    "nameEn": "Two stacked blocks",
    "tagline": "Ma sát giữa hai khối: dính nhau hay trượt tương đối?",
    "taglineEn": "Friction between the blocks: do they stick or slide?",
    "blurb": "Kéo khối dưới và so ma sát cần thiết với μmg: nếu ma sát không đủ, khối trên trượt ngược lại với gia tốc μg.",
    "blurbEn": "Kéo khối dưới và so ma sát cần thiết với μmg: nếu ma sát không đủ, khối trên trượt ngược lại với gia tốc μg.",
    "accent": "#B91C1C",
    "tags": [
      "Ma sát nghỉ",
      "Trượt tương đối",
      "Hệ hai vật"
    ],
    "tagsEn": [
      "Static friction",
      "Relative sliding",
      "Two-body system"
    ]
  },
  {
    "id": "wedge",
    "index": "25",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Nêm chuyển động",
    "nameEn": "Moving wedge",
    "tagline": "Vật trượt xuống, nêm lùi lại: bảo toàn động lượng ngang.",
    "taglineEn": "The block slides down, the wedge recoils: horizontal momentum is conserved.",
    "blurb": "Không có ma sát, nêm chạy về phía sau khi vật trượt xuống. Kiểm tra áp lực, gia tốc tương đối và động lượng theo phương ngang.",
    "blurbEn": "Không có ma sát, nêm chạy về phía sau khi vật trượt xuống. Kiểm tra áp lực, gia tốc tương đối và động lượng theo phương ngang.",
    "accent": "#0F766E",
    "tags": [
      "Hệ quy chiếu",
      "Bảo toàn động lượng",
      "Áp lực"
    ],
    "tagsEn": [
      "Reference frame",
      "Momentum conservation",
      "Normal force"
    ]
  },
  {
    "id": "banked_curve",
    "index": "26",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Đường cong nghiêng",
    "nameEn": "Banked curve",
    "tagline": "Nghiêng mặt đường để ma sát không phải làm việc một mình.",
    "taglineEn": "Tilt the road so friction need not do all the work.",
    "blurb": "Xe chạy trên đường cong nghiêng góc θ: giải hệ hai phương trình để tìm áp lực, ma sát ngang và khoảng tốc độ còn bám đường.",
    "blurbEn": "Xe chạy trên đường cong nghiêng góc θ: giải hệ hai phương trình để tìm áp lực, ma sát ngang và khoảng tốc độ còn bám đường.",
    "accent": "#BE123C",
    "tags": [
      "Lực hướng tâm",
      "Mặt nghiêng",
      "Giới hạn trượt"
    ],
    "tagsEn": [
      "Centripetal force",
      "Inclined surface",
      "Slip limit"
    ]
  },
  {
    "id": "hill_curve",
    "index": "27",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Cầu vồng và cầu lõm",
    "nameEn": "Convex and concave bridges",
    "tagline": "Cùng một tốc độ, N khác nhau ở đỉnh cầu lồi và cầu lõm.",
    "taglineEn": "Same speed, different N at the top of each bridge.",
    "blurb": "So sánh N = m(g·cosφ ∓ v²/R): cầu vồng làm xe nhẹ đi, cầu lõm làm xe nặng thêm, và cầu vồng có thể hất xe bay lên.",
    "blurbEn": "So sánh N = m(g·cosφ ∓ v²/R): cầu vồng làm xe nhẹ đi, cầu lõm làm xe nặng thêm, và cầu vồng có thể hất xe bay lên.",
    "accent": "#B45309",
    "tags": [
      "Áp lực",
      "Đổi dấu gia tốc",
      "Điều kiện rời mặt"
    ],
    "tagsEn": [
      "Normal force",
      "Acceleration sign",
      "Losing contact"
    ]
  },
  {
    "id": "vertical_loop",
    "index": "28",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Vòng tròn thẳng đứng",
    "nameEn": "Vertical loop",
    "tagline": "N thay đổi theo độ cao, chênh lệch đỉnh – đáy bằng 6mg.",
    "taglineEn": "N varies with height; top minus bottom equals 6mg.",
    "blurb": "Vật chạy trong rãnh tròn thẳng đứng: bảo toàn cơ năng cho tốc độ, phương trình hướng tâm cho áp lực, và điều kiện v² ≥ gR để không rời rãnh.",
    "blurbEn": "Vật chạy trong rãnh tròn thẳng đứng: bảo toàn cơ năng cho tốc độ, phương trình hướng tâm cho áp lực, và điều kiện v² ≥ gR để không rời rãnh.",
    "accent": "#9D174D",
    "tags": [
      "Lực hướng tâm",
      "Bảo toàn cơ năng",
      "Điều kiện bám"
    ],
    "tagsEn": [
      "Centripetal force",
      "Energy conservation",
      "Stay-on-track limit"
    ]
  },
  {
    "id": "turntable",
    "index": "29",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Bàn quay và ma sát",
    "nameEn": "Turntable and friction",
    "tagline": "Ma sát nghỉ làm lực hướng tâm, tới ω_c thì trượt.",
    "taglineEn": "Static friction supplies the centripetal force until ω_c.",
    "blurb": "Bàn quay nhanh dần đều: ma sát cần thiết tăng theo ω², và đồng xu bắt đầu trượt đúng khi vượt √(μg/r).",
    "blurbEn": "Bàn quay nhanh dần đều: ma sát cần thiết tăng theo ω², và đồng xu bắt đầu trượt đúng khi vượt √(μg/r).",
    "accent": "#1D4ED8",
    "tags": [
      "Ma sát nghỉ",
      "Tốc độ tới hạn",
      "Chuyển động tròn"
    ],
    "tagsEn": [
      "Static friction",
      "Critical speed",
      "Circular motion"
    ]
  },
  {
    "id": "springs_series",
    "index": "30",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Hai lò xo nối tiếp / song song",
    "nameEn": "Two springs in series / parallel",
    "tagline": "Cùng hai lò xo, hai cách ghép, hai chu kỳ khác nhau.",
    "taglineEn": "Same springs, two connections, two periods.",
    "blurb": "Tính độ cứng tương đương của hai lò xo ghép nối tiếp hoặc song song, rồi kiểm tra chu kỳ dao động và lực trong từng lò xo.",
    "blurbEn": "Tính độ cứng tương đương của hai lò xo ghép nối tiếp hoặc song song, rồi kiểm tra chu kỳ dao động và lực trong từng lò xo.",
    "accent": "#7C3AED",
    "tags": [
      "Độ cứng tương đương",
      "Chu kỳ",
      "Hooke"
    ],
    "tagsEn": [
      "Equivalent stiffness",
      "Period",
      "Hooke"
    ]
  },
  {
    "id": "impulse",
    "index": "31",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Xung lượng và động lượng",
    "nameEn": "Impulse and momentum",
    "tagline": "Diện tích dưới đường F(t) chính là Δp.",
    "taglineEn": "The area under F(t) is exactly Δp.",
    "blurb": "Một xung lực ngắn tác dụng lên vật: so sánh tích phân F dt với độ biến thiên động lượng và vận tốc sau xung.",
    "blurbEn": "Một xung lực ngắn tác dụng lên vật: so sánh tích phân F dt với độ biến thiên động lượng và vận tốc sau xung.",
    "accent": "#C2410C",
    "tags": [
      "Xung lượng",
      "Định lý động lượng",
      "Lực trung bình"
    ],
    "tagsEn": [
      "Impulse",
      "Momentum theorem",
      "Average force"
    ]
  },
  {
    "id": "power_lift",
    "index": "32",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Công suất nâng vật",
    "nameEn": "Power while lifting",
    "tagline": "Công suất không đổi: lực giảm dần, tốc độ tiến tới P/(mg).",
    "taglineEn": "Constant power: force falls, speed approaches P/(mg).",
    "blurb": "Tời nâng vật với công suất P: F = P/v giảm khi v tăng, gia tốc giảm về 0 và vận tốc tiến tới giá trị giới hạn.",
    "blurbEn": "Tời nâng vật với công suất P: F = P/v giảm khi v tăng, gia tốc giảm về 0 và vận tốc tiến tới giá trị giới hạn.",
    "accent": "#0F766E",
    "tags": [
      "Công suất",
      "Vận tốc giới hạn",
      "Cân bằng năng lượng"
    ],
    "tagsEn": [
      "Power",
      "Terminal speed",
      "Energy balance"
    ]
  },
  {
    "id": "lever",
    "index": "33",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Đòn bẩy và mô men lực",
    "nameEn": "Lever and torque",
    "tagline": "m₁d₁ = m₂d₂: điều kiện cân bằng của đòn bẩy.",
    "taglineEn": "m₁d₁ = m₂d₂: the lever's equilibrium condition.",
    "blurb": "Thay khối lượng và cánh tay đòn để thấy mô men quay, gia tốc góc và trạng thái cân bằng của thanh quanh trục cố định.",
    "blurbEn": "Thay khối lượng và cánh tay đòn để thấy mô men quay, gia tốc góc và trạng thái cân bằng của thanh quanh trục cố định.",
    "accent": "#475569",
    "tags": [
      "Mô men lực",
      "Cân bằng",
      "Chuyển động quay"
    ],
    "tagsEn": [
      "Torque",
      "Equilibrium",
      "Rotation"
    ]
  },
  {
    "id": "buoyancy",
    "index": "34",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Lực đẩy Ác-si-mét",
    "nameEn": "Buoyant force",
    "tagline": "So sánh ρ vật với ρ nước: nổi, chìm hay lơ lửng.",
    "taglineEn": "Compare body density with water: float, sink or hover.",
    "blurb": "Thả vật ở độ sâu cho trước: lực đẩy, trọng lượng và lực cản quyết định vật nổi lên, chìm xuống và tốc độ ổn định.",
    "blurbEn": "Thả vật ở độ sâu cho trước: lực đẩy, trọng lượng và lực cản quyết định vật nổi lên, chìm xuống và tốc độ ổn định.",
    "accent": "#0369A1",
    "tags": [
      "Ác-si-mét",
      "Lực cản",
      "Khối lượng riêng"
    ],
    "tagsEn": [
      "Archimedes",
      "Drag",
      "Density"
    ]
  },
  {
    "id": "drag2",
    "index": "35",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném xiên có lực cản bậc hai",
    "nameEn": "Projectile with quadratic drag",
    "tagline": "Lực cản tỉ lệ v² phá tính đối xứng của parabol.",
    "taglineEn": "v² drag breaks the symmetry of the parabola.",
    "blurb": "So sánh quỹ đạo ném xiên trong chân không với quỹ đạo dưới lực cản bậc hai: tầm bay ngắn hơn, nhánh xuống dốc hơn và cơ năng giảm dần.",
    "blurbEn": "So sánh quỹ đạo ném xiên trong chân không với quỹ đạo dưới lực cản bậc hai: tầm bay ngắn hơn, nhánh xuống dốc hơn và cơ năng giảm dần.",
    "accent": "#B45309",
    "tags": [
      "Lực cản v²",
      "Quỹ đạo bất đối xứng",
      "Cơ năng giảm"
    ],
    "tagsEn": [
      "v² drag",
      "Asymmetric path",
      "Energy loss"
    ]
  },
  {
    "id": "incline_projectile",
    "index": "36",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném xiên lên mặt phẳng nghiêng",
    "nameEn": "Projectile up an incline",
    "tagline": "Tầm xa đo dọc mặt dốc và góc ném tối ưu 45° − β/2.",
    "taglineEn": "Range measured along the slope; best angle 45° − β/2.",
    "blurb": "Ném vật từ chân dốc: tách chuyển động theo hai trục gắn với mặt dốc, so tầm xa với công thức L = 2v₀²sinα·cos(α+β)/(g·cos²β).",
    "blurbEn": "Ném vật từ chân dốc: tách chuyển động theo hai trục gắn với mặt dốc, so tầm xa với công thức L = 2v₀²sinα·cos(α+β)/(g·cos²β).",
    "accent": "#0F766E",
    "tags": [
      "Hệ trục nghiêng",
      "Tầm xa trên dốc",
      "Góc tối ưu"
    ],
    "tagsEn": [
      "Tilted axes",
      "Range on slope",
      "Optimal angle"
    ]
  },
  {
    "id": "river_boat",
    "index": "37",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Thuyền qua sông",
    "nameEn": "Boat crossing a river",
    "tagline": "Cộng vectơ vận tốc: qua nhanh nhất hay sang đúng bờ?",
    "taglineEn": "Adding velocity vectors: fastest crossing or straight across?",
    "blurb": "Chọn hướng mũi thuyền để thấy thời gian qua sông, độ trôi dọc bờ và điều kiện v_thuyền > v_nước để sang vuông góc.",
    "blurbEn": "Chọn hướng mũi thuyền để thấy thời gian qua sông, độ trôi dọc bờ và điều kiện v_thuyền > v_nước để sang vuông góc.",
    "accent": "#0369A1",
    "tags": [
      "Vận tốc tương đối",
      "Cộng vectơ",
      "Độ trôi"
    ],
    "tagsEn": [
      "Relative velocity",
      "Vector addition",
      "Drift"
    ]
  },
  {
    "id": "hemisphere",
    "index": "38",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Vật trượt rời mặt bán cầu",
    "nameEn": "Sliding off a hemisphere",
    "tagline": "Áp lực triệt tiêu tại cosθ = 2/3 rồi vật bay đi.",
    "taglineEn": "Normal force vanishes at cosθ = 2/3, then the body flies off.",
    "blurb": "Vật trượt không ma sát từ đỉnh bán cầu: tìm điểm rời mặt từ điều kiện N = 0, sau đó chuyển sang chuyển động ném xiên.",
    "blurbEn": "Vật trượt không ma sát từ đỉnh bán cầu: tìm điểm rời mặt từ điều kiện N = 0, sau đó chuyển sang chuyển động ném xiên.",
    "accent": "#7C3AED",
    "tags": [
      "Áp lực",
      "Điều kiện rời mặt",
      "Ném xiên"
    ],
    "tagsEn": [
      "Normal force",
      "Leaving the surface",
      "Projectile"
    ]
  },
  {
    "id": "orbit",
    "index": "39",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Vệ tinh và quỹ đạo Kepler",
    "nameEn": "Satellite and Kepler orbits",
    "tagline": "Một vận tốc quyết định quỹ đạo tròn, elip hay thoát.",
    "taglineEn": "One speed decides circular, elliptical or escape.",
    "blurb": "Tích phân trực tiếp lực hấp dẫn để vẽ quỹ đạo, đo chu kỳ và đối chiếu với định luật III Kepler cùng phương trình vis-viva.",
    "blurbEn": "Tích phân trực tiếp lực hấp dẫn để vẽ quỹ đạo, đo chu kỳ và đối chiếu với định luật III Kepler cùng phương trình vis-viva.",
    "accent": "#1D4ED8",
    "tags": [
      "Lực hấp dẫn",
      "Kepler",
      "Quỹ đạo elip"
    ],
    "tagsEn": [
      "Gravity",
      "Kepler",
      "Elliptical orbit"
    ]
  },
  {
    "id": "accel_pendulum",
    "index": "40",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Con lắc trong hệ quy chiếu tăng tốc",
    "nameEn": "Pendulum in an accelerating frame",
    "tagline": "Xe tăng tốc: dây lệch góc arctan(a/g), chu kỳ đổi theo g_eff.",
    "taglineEn": "Accelerating car: the string tilts by arctan(a/g) and the period follows g_eff.",
    "blurb": "Con lắc treo trong xe tăng tốc đều: xuất hiện lực quán tính, vị trí cân bằng lệch và chu kỳ dao động tính theo trọng trường hiệu dụng.",
    "blurbEn": "Con lắc treo trong xe tăng tốc đều: xuất hiện lực quán tính, vị trí cân bằng lệch và chu kỳ dao động tính theo trọng trường hiệu dụng.",
    "accent": "#0E7C66",
    "tags": [
      "Lực quán tính",
      "Hệ quy chiếu",
      "g hiệu dụng"
    ],
    "tagsEn": [
      "Inertial force",
      "Reference frame",
      "Effective g"
    ]
  },
  {
    "id": "lissajous",
    "index": "41",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Tổng hợp hai dao động vuông góc",
    "nameEn": "Two perpendicular oscillations",
    "tagline": "Tỉ số tần số và pha quyết định hình dạng quỹ đạo.",
    "taglineEn": "Frequency ratio and phase set the shape of the path.",
    "blurb": "Hai dao động điều hoà theo hai phương vuông góc tạo nên đường tròn, elip, đoạn thẳng hay đường Lissajous khép kín.",
    "blurbEn": "Hai dao động điều hoà theo hai phương vuông góc tạo nên đường tròn, elip, đoạn thẳng hay đường Lissajous khép kín.",
    "accent": "#9333EA",
    "tags": [
      "Lissajous",
      "Lệch pha",
      "Tổng hợp dao động"
    ],
    "tagsEn": [
      "Lissajous",
      "Phase difference",
      "Superposition"
    ]
  },
  {
    "id": "double_pendulum",
    "index": "42",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Con lắc kép",
    "nameEn": "Double pendulum",
    "tagline": "Hệ hỗn độn: cơ năng bảo toàn nhưng quỹ đạo thì không.",
    "taglineEn": "Chaotic: energy is conserved, trajectories are not.",
    "blurb": "Hai thanh nối tiếp, phương trình Lagrange đầy đủ: góc nhỏ cho hai mode riêng, góc lớn cho chuyển động hỗn độn nhạy với điều kiện đầu.",
    "blurbEn": "Hai thanh nối tiếp, phương trình Lagrange đầy đủ: góc nhỏ cho hai mode riêng, góc lớn cho chuyển động hỗn độn nhạy với điều kiện đầu.",
    "accent": "#BE123C",
    "tags": [
      "Hỗn độn",
      "Hai mode riêng",
      "Bảo toàn cơ năng"
    ],
    "tagsEn": [
      "Chaos",
      "Two normal modes",
      "Energy conservation"
    ]
  },
  {
    "id": "oblique_collision",
    "index": "43",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Va chạm xiên hai chiều",
    "nameEn": "Oblique two-dimensional collision",
    "tagline": "Va chạm lệch tâm: hai vận tốc sau va chạm vuông góc khi m₁ = m₂.",
    "taglineEn": "Off-centre impact: outgoing velocities are perpendicular when m₁ = m₂.",
    "blurb": "Hai bi va chạm với khoảng lệch tâm b: xung lượng chỉ tác dụng dọc đường nối tâm, động lượng bảo toàn cả hai phương và động năng mất theo e.",
    "blurbEn": "Hai bi va chạm với khoảng lệch tâm b: xung lượng chỉ tác dụng dọc đường nối tâm, động lượng bảo toàn cả hai phương và động năng mất theo e.",
    "accent": "#C2410C",
    "tags": [
      "Động lượng 2D",
      "Hệ số đàn hồi",
      "Góc 90°"
    ],
    "tagsEn": [
      "2D momentum",
      "Restitution",
      "90° angle"
    ]
  },
  {
    "id": "incline_bounce",
    "index": "44",
    "category": "Bảo toàn",
    "categoryEn": "Conservation",
    "name": "Bóng nảy trên mặt nghiêng",
    "nameEn": "Ball bouncing on a slope",
    "tagline": "Mỗi lần nảy còn e² độ cao, chu kỳ còn e lần.",
    "taglineEn": "Each bounce keeps e² of the height and e of the period.",
    "blurb": "Bóng thả lên mặt dốc: các cú nảy parabol trôi dần xuống dốc, độ cao giảm theo cấp số nhân e² và khoảng thời gian giảm theo e.",
    "blurbEn": "Bóng thả lên mặt dốc: các cú nảy parabol trôi dần xuống dốc, độ cao giảm theo cấp số nhân e² và khoảng thời gian giảm theo e.",
    "accent": "#475569",
    "tags": [
      "Hệ số đàn hồi",
      "Cấp số nhân",
      "Va chạm với mặt phẳng"
    ],
    "tagsEn": [
      "Restitution",
      "Geometric series",
      "Impact with a plane"
    ]
  },
  {
    "id": "horizontal_launch",
    "index": "45",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném ngang từ độ cao",
    "nameEn": "Horizontal launch from a height",
    "tagline": "Hai chuyển động độc lập: đều theo phương ngang, rơi tự do theo phương đứng.",
    "taglineEn": "Two independent motions: uniform horizontally, free fall vertically.",
    "blurb": "Vật ném ngang từ bệ cao h: thời gian rơi chỉ phụ thuộc h, tầm xa tỉ lệ với vận tốc ngang, quỹ đạo là một nhánh parabol.",
    "blurbEn": "Vật ném ngang từ bệ cao h: thời gian rơi chỉ phụ thuộc h, tầm xa tỉ lệ với vận tốc ngang, quỹ đạo là một nhánh parabol.",
    "accent": "#1D4ED8",
    "tags": [
      "Ném ngang",
      "Hai chuyển động độc lập",
      "Quỹ đạo parabol"
    ],
    "tagsEn": [
      "Horizontal launch",
      "Independent motions",
      "Parabolic path"
    ]
  },
  {
    "id": "monkey_hunter",
    "index": "46",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Bắn mục tiêu rơi",
    "nameEn": "Shooting a falling target",
    "tagline": "Nhắm thẳng vào mục tiêu đang rơi — và vẫn trúng, nếu đạn đủ nhanh.",
    "taglineEn": "Aim straight at the falling target — and still hit, if the shot is fast enough.",
    "blurb": "Bài toán khỉ và thợ săn: đạn và mục tiêu cùng rơi một lượng ½gt² nên vẫn gặp nhau trên đường ngắm; kết quả không phụ thuộc g.",
    "blurbEn": "Bài toán khỉ và thợ săn: đạn và mục tiêu cùng rơi một lượng ½gt² nên vẫn gặp nhau trên đường ngắm; kết quả không phụ thuộc g.",
    "accent": "#B45309",
    "tags": [
      "Chuyển động tương đối",
      "Đường ngắm",
      "Điều kiện trúng"
    ],
    "tagsEn": [
      "Relative motion",
      "Line of sight",
      "Hit condition"
    ]
  },
  {
    "id": "crosswind",
    "index": "47",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném xiên trong gió đều",
    "nameEn": "Projectile in a steady crosswind",
    "tagline": "Gió ngang không đổi làm lệch tầm bay nhưng không đổi thời gian bay.",
    "taglineEn": "A steady side wind shifts the range but not the flight time.",
    "blurb": "Thêm lực ngang không đổi vào bài toán ném xiên: phương đứng giữ nguyên, phương ngang thành chuyển động biến đổi đều, cơ năng thay đổi đúng bằng công của gió.",
    "blurbEn": "Thêm lực ngang không đổi vào bài toán ném xiên: phương đứng giữ nguyên, phương ngang thành chuyển động biến đổi đều, cơ năng thay đổi đúng bằng công của gió.",
    "accent": "#0369A1",
    "tags": [
      "Lực ngang",
      "Độ trôi",
      "Công của gió"
    ],
    "tagsEn": [
      "Side force",
      "Drift",
      "Work by wind"
    ]
  },
  {
    "id": "wall_bounce",
    "index": "48",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Bóng ném vào tường",
    "nameEn": "Ball thrown at a wall",
    "tagline": "Tường chỉ đổi dấu và giảm e lần thành phần vận tốc ngang.",
    "taglineEn": "The wall only flips the sign and scales the horizontal velocity by e.",
    "blurb": "Bóng bay tới tường thẳng đứng: vận tốc đứng giữ nguyên, vận tốc ngang đảo chiều và nhân với hệ số phục hồi, cơ năng giảm đúng ½m(1−e²)vₓ².",
    "blurbEn": "Bóng bay tới tường thẳng đứng: vận tốc đứng giữ nguyên, vận tốc ngang đảo chiều và nhân với hệ số phục hồi, cơ năng giảm đúng ½m(1−e²)vₓ².",
    "accent": "#7C3AED",
    "tags": [
      "Hệ số phục hồi",
      "Xung lực ngang",
      "Cơ năng giảm"
    ],
    "tagsEn": [
      "Restitution",
      "Horizontal impulse",
      "Energy loss"
    ]
  },
  {
    "id": "moving_frame",
    "index": "49",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Ném bóng từ xe đang chạy",
    "nameEn": "Throw from a moving cart",
    "tagline": "Đổi hệ quy chiếu quán tính: quỹ đạo khác, kết quả vật lý như nhau.",
    "taglineEn": "Change inertial frame: different path, same physics.",
    "blurb": "Cùng một cú ném nhìn từ mặt đất và từ xe: cộng vận tốc theo Galileo, thời gian bay không đổi và bóng luôn rơi trở lại đúng chỗ trên xe.",
    "blurbEn": "Cùng một cú ném nhìn từ mặt đất và từ xe: cộng vận tốc theo Galileo, thời gian bay không đổi và bóng luôn rơi trở lại đúng chỗ trên xe.",
    "accent": "#0F766E",
    "tags": [
      "Cộng vận tốc",
      "Hệ quy chiếu",
      "Galileo"
    ],
    "tagsEn": [
      "Velocity addition",
      "Reference frame",
      "Galileo"
    ]
  },
  {
    "id": "two_projectiles",
    "index": "50",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "Hai vật ném xiên gặp nhau",
    "nameEn": "Two projectiles meeting",
    "tagline": "Chuyển động tương đối thẳng đều: gặp nhau khi v₁sinθ₁ = v₂sinθ₂.",
    "taglineEn": "Relative motion is uniform: they meet when v₁sinθ₁ = v₂sinθ₂.",
    "blurb": "Hai vật ném về phía nhau cùng lúc: hiệu vị trí là hàm bậc nhất vì cùng gia tốc, nên điều kiện gặp nhau độc lập với g và với khoảng cách D.",
    "blurbEn": "Hai vật ném về phía nhau cùng lúc: hiệu vị trí là hàm bậc nhất vì cùng gia tốc, nên điều kiện gặp nhau độc lập với g và với khoảng cách D.",
    "accent": "#BE123C",
    "tags": [
      "Chuyển động tương đối",
      "Điều kiện gặp",
      "Bậc nhất theo t"
    ],
    "tagsEn": [
      "Relative motion",
      "Meeting condition",
      "Linear in t"
    ]
  },
  {
    "id": "uniform_velocity",
    "index": "51",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Chuyển động thẳng đều",
    "nameEn": "Uniform linear motion",
    "tagline": "Vận tốc không đổi: quãng đường tỉ lệ với thời gian.",
    "taglineEn": "Constant velocity: distance grows with time.",
    "blurb": "Chuyển động có a = 0: x = x₀ + v·t, các mốc thời gian cách đều nhau tuyệt đối và đồ thị x–t là một đường thẳng.",
    "blurbEn": "Chuyển động có a = 0: x = x₀ + v·t, các mốc thời gian cách đều nhau tuyệt đối và đồ thị x–t là một đường thẳng.",
    "accent": "#0E7C66",
    "tags": [
      "a = 0",
      "Đồ thị x–t",
      "Quãng đường"
    ],
    "tagsEn": [
      "a = 0",
      "x–t graph",
      "Distance"
    ]
  },
  {
    "id": "pursuit",
    "index": "52",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Đuổi kịp",
    "nameEn": "Catching up",
    "tagline": "Xe sau tăng tốc đuổi xe trước chạy đều: phương trình bậc hai.",
    "taglineEn": "The rear car accelerates after a steady leader: a quadratic equation.",
    "blurb": "Giải ½a₂t² − (v₁ − v₂₀)t − d₀ = 0 để tìm thời điểm đuổi kịp, rồi kiểm tra khoảng cách lớn nhất trước khi bắt kịp và vận tốc tương đối lúc gặp.",
    "blurbEn": "Giải ½a₂t² − (v₁ − v₂₀)t − d₀ = 0 để tìm thời điểm đuổi kịp, rồi kiểm tra khoảng cách lớn nhất trước khi bắt kịp và vận tốc tương đối lúc gặp.",
    "accent": "#B45309",
    "tags": [
      "Phương trình bậc hai",
      "Khoảng cách lớn nhất",
      "Gia tốc"
    ],
    "tagsEn": [
      "Quadratic equation",
      "Maximum gap",
      "Acceleration"
    ]
  },
  {
    "id": "second_interval",
    "index": "53",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Quãng đường trong giây thứ n",
    "nameEn": "Distance in the n-th second",
    "tagline": "Δsₙ = v₀ + a(n − ½): dãy 1 : 3 : 5 khi v₀ = 0.",
    "taglineEn": "Δsₙ = v₀ + a(n − ½): the 1 : 3 : 5 series when v₀ = 0.",
    "blurb": "Chia chuyển động nhanh dần đều thành từng giây: quãng đường mỗi giây lập thành cấp số cộng với công sai a·T².",
    "blurbEn": "Chia chuyển động nhanh dần đều thành từng giây: quãng đường mỗi giây lập thành cấp số cộng với công sai a·T².",
    "accent": "#7C3AED",
    "tags": [
      "Giây thứ n",
      "Cấp số cộng",
      "Tỉ số 1 : 3 : 5"
    ],
    "tagsEn": [
      "n-th second",
      "Arithmetic series",
      "1 : 3 : 5 ratio"
    ]
  },
  {
    "id": "jerk",
    "index": "54",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Gia tốc biến đổi đều",
    "nameEn": "Linearly varying acceleration",
    "tagline": "a(t) = a₀ + j·t: độ giật không đổi, x là hàm bậc ba.",
    "taglineEn": "a(t) = a₀ + j·t: constant jerk, x is a cubic.",
    "blurb": "Gia tốc thay đổi tuyến tính theo thời gian: đối chiếu nghiệm giải tích bậc ba với tích phân số RK4 và xác định thời điểm a = 0.",
    "blurbEn": "Gia tốc thay đổi tuyến tính theo thời gian: đối chiếu nghiệm giải tích bậc ba với tích phân số RK4 và xác định thời điểm a = 0.",
    "accent": "#0369A1",
    "tags": [
      "Độ giật",
      "RK4",
      "Hàm bậc ba"
    ],
    "tagsEn": [
      "Jerk",
      "RK4",
      "Cubic function"
    ]
  },
  {
    "id": "conveyor",
    "index": "55",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Người đi trên băng tải",
    "nameEn": "Walking on a conveyor belt",
    "tagline": "Cộng vận tốc 1D: v_đất = v_băng + v_người/băng.",
    "taglineEn": "1D velocity addition: v_ground = v_belt + v_person/belt.",
    "blurb": "Đổi hệ quy chiếu giữa băng tải và mặt đất: chọn chiều và độ lớn vận tốc để thấy thời gian qua băng thay đổi, kể cả trường hợp đứng yên so với đất.",
    "blurbEn": "Đổi hệ quy chiếu giữa băng tải và mặt đất: chọn chiều và độ lớn vận tốc để thấy thời gian qua băng thay đổi, kể cả trường hợp đứng yên so với đất.",
    "accent": "#475569",
    "tags": [
      "Cộng vận tốc",
      "Hệ quy chiếu",
      "Băng tải"
    ],
    "tagsEn": [
      "Velocity addition",
      "Reference frame",
      "Conveyor"
    ]
  },
  {
    "id": "vertical_meet",
    "index": "56",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Hai vật gặp nhau trên trục thẳng đứng",
    "nameEn": "Two bodies meeting on a vertical axis",
    "tagline": "Thả một vật, ném vật kia lên: gặp nhau sau t = h/v_B, độc lập với g.",
    "taglineEn": "Drop one, throw the other up: they meet at t = h/v_B, independent of g.",
    "blurb": "Vật A thả từ độ cao h, vật B ném thẳng lên cùng lúc: hiệu độ cao là hàm bậc nhất nên thời điểm gặp không phụ thuộc gia tốc trọng trường.",
    "blurbEn": "Vật A thả từ độ cao h, vật B ném thẳng lên cùng lúc: hiệu độ cao là hàm bậc nhất nên thời điểm gặp không phụ thuộc gia tốc trọng trường.",
    "accent": "#BE123C",
    "tags": [
      "Chuyển động tương đối",
      "Điều kiện gặp",
      "Độc lập với g"
    ],
    "tagsEn": [
      "Relative motion",
      "Meeting condition",
      "Independent of g"
    ]
  },
  {
    "id": "launch_compare",
    "index": "57",
    "category": "Chuyển động 2D",
    "categoryEn": "2D motion",
    "name": "So sánh ba vật ném",
    "nameEn": "Comparing three launches",
    "tagline": "Cùng tốc độ, ba góc khác nhau: thời gian bay, độ cao và tầm xa đổi thế nào?",
    "taglineEn": "Same speed, three angles: how do flight time, height and range change?",
    "blurb": "Ba vật ném cùng tốc độ và độ cao ban đầu với ba góc khác nhau, chồng quỹ đạo trên một hệ trục để so trực tiếp thời gian bay, độ cao cực đại và tầm bay.",
    "blurbEn": "Ba vật ném cùng tốc độ và độ cao ban đầu với ba góc khác nhau, chồng quỹ đạo trên một hệ trục để so trực tiếp thời gian bay, độ cao cực đại và tầm bay.",
    "accent": "#1D4ED8",
    "tags": [
      "So sánh nhiều quỹ đạo",
      "Góc ném",
      "Tầm bay cực đại"
    ],
    "tagsEn": [
      "Multiple paths",
      "Launch angle",
      "Maximum range"
    ]
  },
  {
    "id": "e01_work",
    "index": "58",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Công cơ học",
    "nameEn": "Mechanical work",
    "tagline": "W = F·s·cosα: công có dấu, còn năng lượng thì không.",
    "taglineEn": "W = F·s·cosα: work is signed, energy is not.",
    "blurb": "Vật chuyển động đều dưới lực kéo hợp góc α: so sánh công của lực kéo, công của lực cản và công của hợp lực để thấy hợp lực bằng 0 mà vật vẫn chuyển động.",
    "blurbEn": "Vật chuyển động đều dưới lực kéo hợp góc α: so sánh công của lực kéo, công của lực cản và công của hợp lực để thấy hợp lực bằng 0 mà vật vẫn chuyển động.",
    "accent": "#B45309",
    "tags": [
      "Định nghĩa công",
      "Dấu của công",
      "Công của hợp lực"
    ],
    "tagsEn": [
      "Definition of work",
      "Sign of work",
      "Net work"
    ]
  },
  {
    "id": "e02_work_force",
    "index": "59",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Công của lực không đổi",
    "nameEn": "Work by a constant force",
    "tagline": "W = F·s = ΔWđ: công biến thành động năng.",
    "taglineEn": "W = F·s = ΔK: work turns into kinetic energy.",
    "blurb": "Lực không đổi kéo vật từ trạng thái nghỉ trên mặt nhẵn: kiểm tra định lý động năng, hệ thức v² = v₀² + 2as và công suất tức thời P = F·v.",
    "blurbEn": "Lực không đổi kéo vật từ trạng thái nghỉ trên mặt nhẵn: kiểm tra định lý động năng, hệ thức v² = v₀² + 2as và công suất tức thời P = F·v.",
    "accent": "#0F766E",
    "tags": [
      "Định lý động năng",
      "Lực không đổi",
      "Công suất"
    ],
    "tagsEn": [
      "Work–energy theorem",
      "Constant force",
      "Power"
    ]
  },
  {
    "id": "e03_work_angle",
    "index": "60",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Công và góc của lực",
    "nameEn": "Work and the force angle",
    "tagline": "Cùng một lực, góc khác nhau: công dương, bằng 0 hay âm.",
    "taglineEn": "Same force, different angle: positive, zero or negative work.",
    "blurb": "Quét góc của lực từ 0° tới 180° để thấy công tỉ lệ với cosα, triệt tiêu khi lực vuông góc và đổi dấu khi lực cản chuyển động.",
    "blurbEn": "Quét góc của lực từ 0° tới 180° để thấy công tỉ lệ với cosα, triệt tiêu khi lực vuông góc và đổi dấu khi lực cản chuyển động.",
    "accent": "#C2410C",
    "tags": [
      "Góc của lực",
      "Công âm",
      "cosα"
    ],
    "tagsEn": [
      "Force angle",
      "Negative work",
      "cosα"
    ]
  },
  {
    "id": "e04_power",
    "index": "61",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Công suất cơ học",
    "nameEn": "Mechanical power",
    "tagline": "Công suất tức thời P = F·v khác công suất trung bình P̄ = W/t.",
    "taglineEn": "Instantaneous power P = F·v differs from average power P̄ = W/t.",
    "blurb": "Lực không đổi kéo vật từ trạng thái nghỉ: công suất tức thời tăng tuyến tính và luôn gấp đôi công suất trung bình tại cùng thời điểm.",
    "blurbEn": "Lực không đổi kéo vật từ trạng thái nghỉ: công suất tức thời tăng tuyến tính và luôn gấp đôi công suất trung bình tại cùng thời điểm.",
    "accent": "#7C3AED",
    "tags": [
      "Công suất tức thời",
      "Công suất trung bình",
      "P = F·v"
    ],
    "tagsEn": [
      "Instantaneous power",
      "Average power",
      "P = F·v"
    ]
  },
  {
    "id": "e05_kinetic",
    "index": "62",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Động năng",
    "nameEn": "Kinetic energy",
    "tagline": "Wđ = ½mv²: phụ thuộc bậc hai vào tốc độ.",
    "taglineEn": "K = ½mv²: it grows with the square of the speed.",
    "blurb": "Vật trượt có ma sát: động năng giảm đều tới 0, quãng đường dừng tỉ lệ với v₀² và toàn bộ động năng chuyển thành công của ma sát.",
    "blurbEn": "Vật trượt có ma sát: động năng giảm đều tới 0, quãng đường dừng tỉ lệ với v₀² và toàn bộ động năng chuyển thành công của ma sát.",
    "accent": "#1D4ED8",
    "tags": [
      "Wđ = ½mv²",
      "Quãng đường dừng",
      "Định lý động năng"
    ],
    "tagsEn": [
      "K = ½mv²",
      "Stopping distance",
      "Work–energy theorem"
    ]
  },
  {
    "id": "e06_potential",
    "index": "63",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Thế năng trọng trường",
    "nameEn": "Gravitational potential energy",
    "tagline": "U = mg(h − h_mốc): đổi mốc thì đổi U, nhưng ΔU không đổi.",
    "taglineEn": "U = mg(h − h_ref): moving the reference shifts U, never ΔU.",
    "blurb": "Tời nâng vật đều: công của lực căng bằng độ tăng thế năng, công của trọng lực ngược dấu, và mốc thế năng chỉ dịch chuyển giá trị U.",
    "blurbEn": "Tời nâng vật đều: công của lực căng bằng độ tăng thế năng, công của trọng lực ngược dấu, và mốc thế năng chỉ dịch chuyển giá trị U.",
    "accent": "#0369A1",
    "tags": [
      "Thế năng",
      "Mốc thế năng",
      "Công của trọng lực"
    ],
    "tagsEn": [
      "Potential energy",
      "Reference level",
      "Work by gravity"
    ]
  },
  {
    "id": "e07_mechanical",
    "index": "64",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Cơ năng",
    "nameEn": "Mechanical energy",
    "tagline": "W = Wđ + Wt: ma sát lấy đi một phần cơ năng.",
    "taglineEn": "W = K + U: friction takes a share of the mechanical energy.",
    "blurb": "Vật trượt xuống dốc có ma sát: theo dõi ba dòng năng lượng và kiểm tra độ giảm cơ năng đúng bằng công của lực ma sát.",
    "blurbEn": "Vật trượt xuống dốc có ma sát: theo dõi ba dòng năng lượng và kiểm tra độ giảm cơ năng đúng bằng công của lực ma sát.",
    "accent": "#0E7C66",
    "tags": [
      "Cơ năng",
      "Lực không thế",
      "Nhiệt"
    ],
    "tagsEn": [
      "Mechanical energy",
      "Non-conservative force",
      "Heat"
    ]
  },
  {
    "id": "e08_conservation",
    "index": "65",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Bảo toàn cơ năng",
    "nameEn": "Conservation of mechanical energy",
    "tagline": "Chỉ trọng lực sinh công: W = const ở mọi thời điểm.",
    "taglineEn": "Only gravity does work: W stays constant at every moment.",
    "blurb": "Vật ném thẳng đứng trong chân không: động năng và thế năng đổi cho nhau, còn cơ năng giữ nguyên và bằng mgh_max.",
    "blurbEn": "Vật ném thẳng đứng trong chân không: động năng và thế năng đổi cho nhau, còn cơ năng giữ nguyên và bằng mgh_max.",
    "accent": "#0369A1",
    "tags": [
      "Hệ cô lập",
      "Cơ năng bảo toàn",
      "Đổi độ cao lấy tốc độ"
    ],
    "tagsEn": [
      "Isolated system",
      "Conserved energy",
      "Height traded for speed"
    ]
  },
  {
    "id": "e09_transformation",
    "index": "66",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Chuyển hoá động năng – thế năng",
    "nameEn": "Kinetic–potential energy transformation",
    "tagline": "Wđ tăng bao nhiêu thì Wt giảm đúng bấy nhiêu.",
    "taglineEn": "Every joule of potential energy becomes a joule of kinetic energy.",
    "blurb": "Vật thả từ đỉnh dốc nhẵn rồi chạy trên mặt ngang: đo tốc độ biến thiên của từng phần năng lượng và công suất của trọng lực.",
    "blurbEn": "Vật thả từ đỉnh dốc nhẵn rồi chạy trên mặt ngang: đo tốc độ biến thiên của từng phần năng lượng và công suất của trọng lực.",
    "accent": "#7C3AED",
    "tags": [
      "Chuyển hoá",
      "Công suất của trọng lực",
      "Dốc nhẵn"
    ],
    "tagsEn": [
      "Transformation",
      "Power of gravity",
      "Smooth ramp"
    ]
  },
  {
    "id": "e10_efficiency",
    "index": "67",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Hiệu suất",
    "nameEn": "Efficiency",
    "tagline": "η = A_có ích/A_toàn phần < 1 vì cơ cấu có ma sát.",
    "taglineEn": "η = useful work / total work < 1 because the mechanism has friction.",
    "blurb": "Tời nâng vật đều: lực căng phải thắng cả trọng lượng lẫn ma sát, nên công toàn phần luôn lớn hơn công có ích — và tải càng nặng hiệu suất càng cao.",
    "blurbEn": "Tời nâng vật đều: lực căng phải thắng cả trọng lượng lẫn ma sát, nên công toàn phần luôn lớn hơn công có ích — và tải càng nặng hiệu suất càng cao.",
    "accent": "#B45309",
    "tags": [
      "Hiệu suất",
      "Công hao phí",
      "Máy cơ"
    ],
    "tagsEn": [
      "Efficiency",
      "Lost work",
      "Machines"
    ]
  },
  {
    "id": "e11_multi_force",
    "index": "68",
    "category": "Năng lượng & công",
    "categoryEn": "Energy & work",
    "name": "Công của nhiều lực",
    "nameEn": "Work by multiple forces",
    "tagline": "Ba lực sinh công, áp lực thì không.",
    "taglineEn": "Three forces do work; the normal force does none.",
    "blurb": "Vật bị đẩy lên mặt phẳng nghiêng: cộng đại số công của lực đẩy, trọng lực và ma sát để thấy tổng công bằng độ biến thiên động năng.",
    "blurbEn": "Vật bị đẩy lên mặt phẳng nghiêng: cộng đại số công của lực đẩy, trọng lực và ma sát để thấy tổng công bằng độ biến thiên động năng.",
    "accent": "#C2410C",
    "tags": [
      "Cộng công",
      "Định lý động năng",
      "Mặt nghiêng"
    ],
    "tagsEn": [
      "Adding work",
      "Work–energy theorem",
      "Inclined plane"
    ]
  },
  {
    "id": "m01_momentum",
    "index": "69",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Động lượng",
    "nameEn": "Linear momentum",
    "tagline": "p = m·v: vectơ có thể triệt tiêu, động năng thì không.",
    "taglineEn": "p = m·v: a vector that can cancel; kinetic energy cannot.",
    "blurb": "Hai vật trên hai làn song song: cộng vectơ động lượng để thấy tổng có thể bằng 0 trong khi tổng động năng vẫn dương.",
    "blurbEn": "Hai vật trên hai làn song song: cộng vectơ động lượng để thấy tổng có thể bằng 0 trong khi tổng động năng vẫn dương.",
    "accent": "#0E7C66",
    "tags": [
      "Động lượng",
      "Vectơ",
      "p = mv"
    ],
    "tagsEn": [
      "Momentum",
      "Vector",
      "p = mv"
    ]
  },
  {
    "id": "m02_impulse",
    "index": "70",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Xung lượng",
    "nameEn": "Impulse",
    "tagline": "J = ∫F dt: diện tích dưới đường F–t quyết định, không phải hình dạng.",
    "taglineEn": "J = ∫F dt: the area under F–t decides, not the shape.",
    "blurb": "Ba dạng xung (chữ nhật, tam giác, sin) cùng diện tích: cùng xung lượng nhưng lực trung bình khác nhau khi thời gian tác dụng khác nhau.",
    "blurbEn": "Ba dạng xung (chữ nhật, tam giác, sin) cùng diện tích: cùng xung lượng nhưng lực trung bình khác nhau khi thời gian tác dụng khác nhau.",
    "accent": "#B45309",
    "tags": [
      "Xung lượng",
      "Diện tích F–t",
      "Lực trung bình"
    ],
    "tagsEn": [
      "Impulse",
      "F–t area",
      "Average force"
    ]
  },
  {
    "id": "m03_impulse_theorem",
    "index": "71",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Định lý xung lượng – động lượng",
    "nameEn": "Impulse–momentum theorem",
    "tagline": "J = Δp: bắt bóng cần một xung, nảy lại cần gấp đôi.",
    "taglineEn": "J = Δp: catching a ball takes one impulse, bouncing it back two.",
    "blurb": "Bóng đập vào tường: tường tác dụng xung lực làm đổi động lượng của bóng, và ngoại lực đó được hạch toán đúng qua J = Δp.",
    "blurbEn": "Bóng đập vào tường: tường tác dụng xung lực làm đổi động lượng của bóng, và ngoại lực đó được hạch toán đúng qua J = Δp.",
    "accent": "#C2410C",
    "tags": [
      "J = Δp",
      "Ngoại lực",
      "Nảy lại"
    ],
    "tagsEn": [
      "J = Δp",
      "External force",
      "Rebound"
    ]
  },
  {
    "id": "m04_conservation",
    "index": "72",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Bảo toàn động lượng",
    "nameEn": "Conservation of momentum",
    "tagline": "Đạn nổ giữa không trung: p_x bảo toàn, khối tâm vẫn đi đúng parabol.",
    "taglineEn": "A mid-air explosion: p_x is conserved, the centre of mass keeps its parabola.",
    "blurb": "Vật ném xiên nổ thành hai mảnh tại đỉnh: lực nổ là nội lực nên động lượng ngang bảo toàn, còn phương đứng thì không vì có trọng lực.",
    "blurbEn": "Vật ném xiên nổ thành hai mảnh tại đỉnh: lực nổ là nội lực nên động lượng ngang bảo toàn, còn phương đứng thì không vì có trọng lực.",
    "accent": "#1D4ED8",
    "tags": [
      "Hệ kín",
      "Nội lực",
      "Khối tâm"
    ],
    "tagsEn": [
      "Isolated system",
      "Internal force",
      "Centre of mass"
    ]
  },
  {
    "id": "m05_elastic",
    "index": "73",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Va chạm đàn hồi",
    "nameEn": "Elastic collision",
    "tagline": "e = 1: động lượng và động năng cùng bảo toàn.",
    "taglineEn": "e = 1: momentum and kinetic energy are both conserved.",
    "blurb": "Va chạm xuyên tâm hoàn toàn đàn hồi: hai vật bằng nhau đổi vận tốc cho nhau, vật nhẹ bật ngược, vật nặng gần như đi thẳng.",
    "blurbEn": "Va chạm xuyên tâm hoàn toàn đàn hồi: hai vật bằng nhau đổi vận tốc cho nhau, vật nhẹ bật ngược, vật nặng gần như đi thẳng.",
    "accent": "#0F766E",
    "tags": [
      "e = 1",
      "Bảo toàn động năng",
      "Đổi vận tốc"
    ],
    "tagsEn": [
      "e = 1",
      "Energy conserved",
      "Velocity exchange"
    ]
  },
  {
    "id": "m06_inelastic",
    "index": "74",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Va chạm không đàn hồi",
    "nameEn": "Inelastic collision",
    "tagline": "e < 1: động lượng bảo toàn, động năng mất một phần.",
    "taglineEn": "e < 1: momentum conserved, kinetic energy partly lost.",
    "blurb": "Va chạm xuyên tâm với hệ số phục hồi tuỳ chọn: đo lại e từ dữ liệu và đối chiếu lượng động năng mất với công thức −(1 − e²)·½μ·v_rel².",
    "blurbEn": "Va chạm xuyên tâm với hệ số phục hồi tuỳ chọn: đo lại e từ dữ liệu và đối chiếu lượng động năng mất với công thức −(1 − e²)·½μ·v_rel².",
    "accent": "#7C3AED",
    "tags": [
      "e < 1",
      "Mất động năng",
      "Nhiệt"
    ],
    "tagsEn": [
      "e < 1",
      "Energy loss",
      "Heat"
    ]
  },
  {
    "id": "m07_perfectly_inelastic",
    "index": "75",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Va chạm mềm",
    "nameEn": "Perfectly inelastic collision",
    "tagline": "Dính vào nhau: động năng mất nhiều nhất có thể.",
    "taglineEn": "Sticking together loses the most kinetic energy possible.",
    "blurb": "Hai vật dính chặt sau va chạm rồi trượt trên mặt có ma sát: vận tốc chung, phần động năng mất và quãng đường trượt đều kiểm chứng được.",
    "blurbEn": "Hai vật dính chặt sau va chạm rồi trượt trên mặt có ma sát: vận tốc chung, phần động năng mất và quãng đường trượt đều kiểm chứng được.",
    "accent": "#BE123C",
    "tags": [
      "e = 0",
      "Dính nhau",
      "Ma sát"
    ],
    "tagsEn": [
      "e = 0",
      "Sticking",
      "Friction"
    ]
  },
  {
    "id": "m08_center_of_mass",
    "index": "76",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Va chạm trong hệ khối tâm",
    "nameEn": "Collision in the centre-of-mass frame",
    "tagline": "Trong hệ khối tâm, p₁* = −p₂* luôn đúng.",
    "taglineEn": "In the CM frame p₁* = −p₂* always holds.",
    "blurb": "Cùng một va chạm nhìn từ phòng thí nghiệm và từ khối tâm: động năng tách thành phần chuyển động khối tâm không đổi và phần tương đối bị va chạm tiêu tán.",
    "blurbEn": "Cùng một va chạm nhìn từ phòng thí nghiệm và từ khối tâm: động năng tách thành phần chuyển động khối tâm không đổi và phần tương đối bị va chạm tiêu tán.",
    "accent": "#0369A1",
    "tags": [
      "Hệ quy chiếu",
      "Khối tâm",
      "K = K_CM + K*"
    ],
    "tagsEn": [
      "Reference frame",
      "Centre of mass",
      "K = K_CM + K*"
    ]
  },
  {
    "id": "m09_multi_body",
    "index": "77",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Va chạm nhiều vật",
    "nameEn": "Multi-body collision",
    "tagline": "Ba vật va chạm nối tiếp: động lượng bảo toàn ở từng cú.",
    "taglineEn": "Three bodies collide in sequence: momentum holds at every impact.",
    "blurb": "Ba vật trên một đường thẳng, giải từng va chạm theo đúng thứ tự thời gian: động lượng của cả hệ không đổi, động năng giảm dần khi e < 1.",
    "blurbEn": "Ba vật trên một đường thẳng, giải từng va chạm theo đúng thứ tự thời gian: động lượng của cả hệ không đổi, động năng giảm dần khi e < 1.",
    "accent": "#334155",
    "tags": [
      "Nhiều vật",
      "Event-driven",
      "Chuỗi va chạm"
    ],
    "tagsEn": [
      "Many bodies",
      "Event-driven",
      "Collision chain"
    ]
  },
  {
    "id": "m10_recoil",
    "index": "78",
    "category": "Động lượng và xung lượng",
    "categoryEn": "Momentum & impulse",
    "name": "Thí nghiệm bảo toàn động lượng",
    "nameEn": "Momentum conservation experiment",
    "tagline": "Hai xe lò xo: p = 0 trước và sau, năng lượng chia theo khối lượng.",
    "taglineEn": "Two spring carts: p = 0 before and after, energy splits by mass.",
    "blurb": "Lò xo nén bung hai xe trên ray nhẵn: tổng động lượng luôn bằng 0, còn động năng chia cho hai xe theo tỉ lệ nghịch với khối lượng.",
    "blurbEn": "Lò xo nén bung hai xe trên ray nhẵn: tổng động lượng luôn bằng 0, còn động năng chia cho hai xe theo tỉ lệ nghịch với khối lượng.",
    "accent": "#0E7C66",
    "tags": [
      "Thí nghiệm",
      "Lò xo",
      "Hệ kín"
    ],
    "tagsEn": [
      "Experiment",
      "Spring",
      "Isolated system"
    ]
  },
  {
    "id": "p41_uniform_circular",
    "index": "79",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Tròn đều: quỹ đạo và vectơ",
    "nameEn": "Uniform circular motion: path and vectors",
    "tagline": "ω có dấu chọn chiều quay; a_ht = ω²R.",
    "taglineEn": "Signed ω sets the direction; a_ht = ω²R.",
    "blurb": "Khảo sát trọn hai vòng quay của một chất điểm: toạ độ, vận tốc tiếp tuyến và gia tốc hướng tâm, kèm trường hợp ω = 0 và chiều quay âm.",
    "blurbEn": "Khảo sát trọn hai vòng quay của một chất điểm: toạ độ, vận tốc tiếp tuyến và gia tốc hướng tâm, kèm trường hợp ω = 0 và chiều quay âm.",
    "accent": "#BE123C",
    "tags": [
      "P4.1",
      "Chiều quay",
      "Gia tốc hướng tâm"
    ],
    "tagsEn": [
      "P4.1",
      "Direction of rotation",
      "Centripetal acceleration"
    ]
  },
  {
    "id": "p42_angular_linear",
    "index": "80",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Tốc độ góc và tốc độ dài",
    "nameEn": "Angular and linear velocity",
    "tagline": "Cùng ω, hai bán kính: v tỉ lệ với r.",
    "taglineEn": "Same ω, two radii: v is proportional to r.",
    "blurb": "Hai điểm trên cùng một đĩa quay có cùng tốc độ góc nhưng tốc độ dài khác nhau đúng theo tỉ số bán kính, kiểm chứng bằng cung dài s = r·Δθ.",
    "blurbEn": "Hai điểm trên cùng một đĩa quay có cùng tốc độ góc nhưng tốc độ dài khác nhau đúng theo tỉ số bán kính, kiểm chứng bằng cung dài s = r·Δθ.",
    "accent": "#9D174D",
    "tags": [
      "P4.2",
      "v = ωr",
      "Hai bán kính"
    ],
    "tagsEn": [
      "P4.2",
      "v = ωr",
      "Two radii"
    ]
  },
  {
    "id": "p43_centripetal_accel",
    "index": "81",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Gia tốc hướng tâm",
    "nameEn": "Centripetal acceleration",
    "tagline": "a = v²/R = ω²R, luôn vuông góc vận tốc.",
    "taglineEn": "a = v²/R = ω²R, always perpendicular to v.",
    "blurb": "Cho trước tốc độ dài và bán kính, mô hình dựng vectơ gia tốc hướng tâm và kiểm chứng a·v = 0 trên toàn quỹ đạo.",
    "blurbEn": "Cho trước tốc độ dài và bán kính, mô hình dựng vectơ gia tốc hướng tâm và kiểm chứng a·v = 0 trên toàn quỹ đạo.",
    "accent": "#0F766E",
    "tags": [
      "P4.3",
      "a = v²/R",
      "Vuông góc"
    ],
    "tagsEn": [
      "P4.3",
      "a = v²/R",
      "Perpendicular"
    ]
  },
  {
    "id": "p44_centripetal_force",
    "index": "82",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Lực hướng tâm và ma sát",
    "nameEn": "Centripetal force and friction",
    "tagline": "F = mω²R phải được ma sát μmg cung cấp.",
    "taglineEn": "F = mω²R must be supplied by friction μmg.",
    "blurb": "So sánh lực hướng tâm cần thiết với ma sát nghỉ cực đại để tìm tốc độ góc tới hạn ω_c = √(μg/R) và trạng thái bám hay trượt.",
    "blurbEn": "So sánh lực hướng tâm cần thiết với ma sát nghỉ cực đại để tìm tốc độ góc tới hạn ω_c = √(μg/R) và trạng thái bám hay trượt.",
    "accent": "#B45309",
    "tags": [
      "P4.4",
      "Lực hướng tâm",
      "Giới hạn trượt"
    ],
    "tagsEn": [
      "P4.4",
      "Centripetal force",
      "Slip limit"
    ]
  },
  {
    "id": "p45_period_frequency",
    "index": "83",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Chu kỳ và tần số",
    "nameEn": "Period and frequency",
    "tagline": "T = 1/f; sau một chu kỳ góc quét thêm 2π.",
    "taglineEn": "T = 1/f; one period advances the angle by 2π.",
    "blurb": "Nhập tần số, mô hình suy ra chu kỳ, tốc độ góc, tốc độ dài và gia tốc; khảo sát đúng hai chu kỳ để thấy số vòng tăng đúng bằng 2.",
    "blurbEn": "Nhập tần số, mô hình suy ra chu kỳ, tốc độ góc, tốc độ dài và gia tốc; khảo sát đúng hai chu kỳ để thấy số vòng tăng đúng bằng 2.",
    "accent": "#1D4ED8",
    "tags": [
      "P4.5",
      "T = 1/f",
      "Số vòng"
    ],
    "tagsEn": [
      "P4.5",
      "T = 1/f",
      "Revolutions"
    ]
  },
  {
    "id": "p46_circular_linear",
    "index": "84",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Tròn và thẳng: s = R·Δθ",
    "nameEn": "Circular and linear motion: s = RΔθ",
    "tagline": "Trải một vòng tròn ra thước thẳng: cung dài thành quãng đường.",
    "taglineEn": "Unroll the circle: arc length becomes distance.",
    "blurb": "Điểm trên đường tròn và dấu trên thước thẳng luôn khớp nhau: cung dài s = RΔθ, tốc độ thẳng v = ωR, một vòng dài 2πR.",
    "blurbEn": "Điểm trên đường tròn và dấu trên thước thẳng luôn khớp nhau: cung dài s = RΔθ, tốc độ thẳng v = ωR, một vòng dài 2πR.",
    "accent": "#7C3AED",
    "tags": [
      "P4.6",
      "Cung dài",
      "Quy đổi"
    ],
    "tagsEn": [
      "P4.6",
      "Arc length",
      "Unwrapping"
    ]
  },
  {
    "id": "p47_nonuniform_circular",
    "index": "85",
    "category": "Động học",
    "categoryEn": "Kinematics",
    "name": "Tròn biến đổi: a_t và a_n",
    "nameEn": "Non-uniform circular motion",
    "tagline": "Ba thành phần gia tốc, ba chế độ quay.",
    "taglineEn": "Three acceleration components, three regimes.",
    "blurb": "Gia tốc góc không đổi: tách rõ gia tốc tiếp tuyến αR, gia tốc hướng tâm ω²R và gia tốc toàn phần, kèm mốc đổi chiều khi ω đi qua 0.",
    "blurbEn": "Gia tốc góc không đổi: tách rõ gia tốc tiếp tuyến αR, gia tốc hướng tâm ω²R và gia tốc toàn phần, kèm mốc đổi chiều khi ω đi qua 0.",
    "accent": "#9333EA",
    "tags": [
      "P4.7",
      "Gia tốc góc",
      "Đổi chiều"
    ],
    "tagsEn": [
      "P4.7",
      "Angular acceleration",
      "Reversal"
    ]
  },
  {
    "id": "p48_rotating_drum",
    "index": "86",
    "category": "Động lực học",
    "categoryEn": "Dynamics",
    "name": "Máy ly tâm: bám thành trống",
    "nameEn": "Centrifuge: clinging to the drum",
    "tagline": "ω ≥ √(g/(μR)) thì vật không trượt xuống.",
    "taglineEn": "ω ≥ √(g/(μR)) keeps the body from sliding down.",
    "blurb": "Vật trong trống quay: áp lực N = mω²R tạo ma sát μN thắng trọng lượng, cho ra tốc độ quay tối thiểu của máy giặt ly tâm.",
    "blurbEn": "Vật trong trống quay: áp lực N = mω²R tạo ma sát μN thắng trọng lượng, cho ra tốc độ quay tối thiểu của máy giặt ly tâm.",
    "accent": "#334155",
    "tags": [
      "P4.8",
      "Ứng dụng",
      "Ma sát nghỉ"
    ],
    "tagsEn": [
      "P4.8",
      "Application",
      "Static friction"
    ]
  },
  {
    "id": "p51_tensile_strain",
    "index": "87",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Biến dạng kéo – nén",
    "nameEn": "Tensile and compressive strain",
    "tagline": "σ = F/S, ε = Δℓ/ℓ₀, σ = E·ε.",
    "taglineEn": "σ = F/S, ε = Δℓ/ℓ₀, σ = E·ε.",
    "blurb": "Một thanh chịu lực dọc trục: ứng suất, độ biến dạng tỉ đối và độ dãn dài suy ra từ suất Young, kèm mốc giới hạn đàn hồi mà mô hình tuyến tính không còn đúng.",
    "blurbEn": "Một thanh chịu lực dọc trục: ứng suất, độ biến dạng tỉ đối và độ dãn dài suy ra từ suất Young, kèm mốc giới hạn đàn hồi mà mô hình tuyến tính không còn đúng.",
    "accent": "#9A3412",
    "tags": [
      "P5.1",
      "Ứng suất",
      "Suất Young"
    ],
    "tagsEn": [
      "P5.1",
      "Stress",
      "Young's modulus"
    ]
  },
  {
    "id": "p52_hooke_law",
    "index": "88",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Định luật Hooke và lò xo",
    "nameEn": "Hooke's law and springs",
    "tagline": "F = k|Δx|, lực đàn hồi ngược chiều biến dạng.",
    "taglineEn": "F = k|Δx|; the elastic force opposes the deformation.",
    "blurb": "Treo tải vào lò xo: độ dãn tỉ lệ với lực, lực đàn hồi ngược chiều và cân bằng với tải, kèm giới hạn đàn hồi để mô hình tuyến tính không bị áp dụng sai.",
    "blurbEn": "Treo tải vào lò xo: độ dãn tỉ lệ với lực, lực đàn hồi ngược chiều và cân bằng với tải, kèm giới hạn đàn hồi để mô hình tuyến tính không bị áp dụng sai.",
    "accent": "#0E7490",
    "tags": [
      "P5.2",
      "F = kΔx",
      "Giới hạn đàn hồi"
    ],
    "tagsEn": [
      "P5.2",
      "F = kΔx",
      "Elastic limit"
    ]
  },
  {
    "id": "p53_density_volume",
    "index": "89",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Khối lượng riêng và thể tích",
    "nameEn": "Density and volume",
    "tagline": "ρ = m/V, thể tích đo bằng lượng nước dâng.",
    "taglineEn": "ρ = m/V, with volume measured by the water rise.",
    "blurb": "Hạ một khối vào ống đong: mực nước dâng đúng bằng thể tích khối chia tiết diện ống, từ đó tính khối lượng riêng của vật liệu.",
    "blurbEn": "Hạ một khối vào ống đong: mực nước dâng đúng bằng thể tích khối chia tiết diện ống, từ đó tính khối lượng riêng của vật liệu.",
    "accent": "#4D7C0F",
    "tags": [
      "P5.3",
      "ρ = m/V",
      "Ống đong"
    ],
    "tagsEn": [
      "P5.3",
      "ρ = m/V",
      "Measuring cylinder"
    ]
  },
  {
    "id": "p54_solid_pressure",
    "index": "90",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Áp suất của vật rắn",
    "nameEn": "Pressure of a solid",
    "tagline": "p = F/S: cùng lực, diện tích nhỏ thì áp suất lớn.",
    "taglineEn": "p = F/S: the same force over a smaller area presses harder.",
    "blurb": "Vật đè lên sàn: áp lực gồm trọng lượng và lực đè thêm, áp suất nghịch đảo với diện tích tiếp xúc; kiểm tra cân bằng lực N = P + F.",
    "blurbEn": "Vật đè lên sàn: áp lực gồm trọng lượng và lực đè thêm, áp suất nghịch đảo với diện tích tiếp xúc; kiểm tra cân bằng lực N = P + F.",
    "accent": "#1E40AF",
    "tags": [
      "P5.4",
      "p = F/S",
      "Diện tích tiếp xúc"
    ],
    "tagsEn": [
      "P5.4",
      "p = F/S",
      "Contact area"
    ]
  },
  {
    "id": "p55_hydrostatic_pressure",
    "index": "91",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Áp suất chất lỏng",
    "nameEn": "Pressure in a liquid",
    "tagline": "p = ρgh, phân biệt áp suất dư và áp suất toàn phần.",
    "taglineEn": "p = ρgh, separating gauge from absolute pressure.",
    "blurb": "Áp kế hạ dần trong chất lỏng: áp suất tăng tuyến tính theo độ sâu, cộng thêm áp suất khí quyển để được áp suất toàn phần.",
    "blurbEn": "Áp kế hạ dần trong chất lỏng: áp suất tăng tuyến tính theo độ sâu, cộng thêm áp suất khí quyển để được áp suất toàn phần.",
    "accent": "#0369A1",
    "tags": [
      "P5.5",
      "p = ρgh",
      "Áp suất dư"
    ],
    "tagsEn": [
      "P5.5",
      "p = ρgh",
      "Gauge pressure"
    ]
  },
  {
    "id": "p56_archimedes",
    "index": "92",
    "category": "Vật liệu & chất lưu",
    "categoryEn": "Materials & fluids",
    "name": "Lực đẩy Ác-si-mét",
    "nameEn": "Archimedes' buoyant force",
    "tagline": "F_A = ρ_l·g·V_chìm: nổi, chìm hay lơ lửng.",
    "taglineEn": "F_A = ρ_f·g·V_displaced: float, sink or hover.",
    "blurb": "Khối hộp thả vào chất lỏng: lực đẩy tính theo thể tích chiếm chỗ, phân biệt vật chìm hoàn toàn, chìm một phần, cân bằng nổi, vật chìm xuống đáy và vật nổi lên.",
    "blurbEn": "Khối hộp thả vào chất lỏng: lực đẩy tính theo thể tích chiếm chỗ, phân biệt vật chìm hoàn toàn, chìm một phần, cân bằng nổi, vật chìm xuống đáy và vật nổi lên.",
    "accent": "#0F766E",
    "tags": [
      "P5.6",
      "Nổi – chìm",
      "Thể tích chiếm chỗ"
    ],
    "tagsEn": [
      "P5.6",
      "Floating and sinking",
      "Displaced volume"
    ]
  },
  {
    "id": "p61_thermal_equilibrium",
    "index": "93",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Cân bằng nhiệt và nhiệt độ",
    "nameEn": "Thermal equilibrium and temperature",
    "tagline": "T(K) = t(°C) + 273,15; T tiến về nhiệt độ môi trường.",
    "taglineEn": "T(K) = t(°C) + 273.15; T drifts toward the surroundings.",
    "blurb": "Vật nóng (hoặc lạnh) đặt trong môi trường: nhiệt độ tiến dần về nhiệt độ môi trường theo hàm mũ, kèm đổi đơn vị nhiệt độ và hằng số thời gian τ.",
    "blurbEn": "Vật nóng (hoặc lạnh) đặt trong môi trường: nhiệt độ tiến dần về nhiệt độ môi trường theo hàm mũ, kèm đổi đơn vị nhiệt độ và hằng số thời gian τ.",
    "accent": "#B91C1C",
    "tags": [
      "P6.1",
      "Định luật làm nguội",
      "Kelvin"
    ],
    "tagsEn": [
      "P6.1",
      "Newton's cooling",
      "Kelvin"
    ]
  },
  {
    "id": "p62_thermal_expansion",
    "index": "94",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Sự nở vì nhiệt của vật rắn",
    "nameEn": "Thermal expansion of solids",
    "tagline": "ΔL = α·L₀·ΔT; ΔV = β·V₀·ΔT với β = 3α.",
    "taglineEn": "ΔL = α·L₀·ΔT; ΔV = β·V₀·ΔT with β = 3α.",
    "blurb": "Thanh dài ra (hoặc co lại) khi nhiệt độ thay đổi. Mô hình tĩnh: kéo thanh trượt ΔT để tính ngay độ nở dài và độ nở khối, không có phát lại giả.",
    "blurbEn": "Thanh dài ra (hoặc co lại) khi nhiệt độ thay đổi. Mô hình tĩnh: kéo thanh trượt ΔT để tính ngay độ nở dài và độ nở khối, không có phát lại giả.",
    "accent": "#C2410C",
    "tags": [
      "P6.2",
      "ΔL = αL₀ΔT",
      "Nở khối"
    ],
    "tagsEn": [
      "P6.2",
      "ΔL = αL₀ΔT",
      "Volume expansion"
    ]
  },
  {
    "id": "p63_specific_heat",
    "index": "95",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Nhiệt dung riêng và truyền nhiệt",
    "nameEn": "Specific heat and heat transfer",
    "tagline": "Q = m·c·ΔT với bếp cấp nhiệt đều P.",
    "taglineEn": "Q = m·c·ΔT while a heater supplies constant power.",
    "blurb": "Bếp công suất P đun khối lượng m: nhiệt lượng cộng dồn Q = P·t, nhiệt độ tăng tuyến tính với độ dốc P/(m·c) — chính là cách đo nhiệt dung riêng.",
    "blurbEn": "Bếp công suất P đun khối lượng m: nhiệt lượng cộng dồn Q = P·t, nhiệt độ tăng tuyến tính với độ dốc P/(m·c) — chính là cách đo nhiệt dung riêng.",
    "accent": "#A16207",
    "tags": [
      "P6.3",
      "Q = mcΔT",
      "Công suất"
    ],
    "tagsEn": [
      "P6.3",
      "Q = mcΔT",
      "Power"
    ]
  },
  {
    "id": "p64_calorimetry",
    "index": "96",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Phương trình cân bằng nhiệt",
    "nameEn": "Calorimetry and thermal equilibrium",
    "tagline": "Q_toả = Q_thu ⇒ T_cb = (C₁T₁ + C₂T₂)/(C₁ + C₂).",
    "taglineEn": "Q_lost = Q_gained ⇒ a common final temperature.",
    "blurb": "Nhiệt lượng kế cách nhiệt: hai vật trao đổi nhiệt tới nhiệt độ chung, kèm nhiệt dung của vỏ và phép đo nhiệt dung riêng của vật.",
    "blurbEn": "Nhiệt lượng kế cách nhiệt: hai vật trao đổi nhiệt tới nhiệt độ chung, kèm nhiệt dung của vỏ và phép đo nhiệt dung riêng của vật.",
    "accent": "#4D7C0F",
    "tags": [
      "P6.4",
      "Nhiệt lượng kế",
      "Đo c"
    ],
    "tagsEn": [
      "P6.4",
      "Calorimeter",
      "Measuring c"
    ]
  },
  {
    "id": "p65_latent_fusion",
    "index": "97",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Nóng chảy và đông đặc",
    "nameEn": "Melting and solidification",
    "tagline": "Q = m·L_f: nhiệt độ dừng ở điểm nóng chảy.",
    "taglineEn": "Q = m·L_f: the temperature pauses at the melting point.",
    "blurb": "Cấp nhiệt đều qua điểm nóng chảy: nhiệt độ tăng ở pha rắn, dừng lại đúng tại T_nc trong suốt thời gian nóng chảy, rồi tăng tiếp ở pha lỏng.",
    "blurbEn": "Cấp nhiệt đều qua điểm nóng chảy: nhiệt độ tăng ở pha rắn, dừng lại đúng tại T_nc trong suốt thời gian nóng chảy, rồi tăng tiếp ở pha lỏng.",
    "accent": "#0F766E",
    "tags": [
      "P6.5",
      "Nhiệt nóng chảy",
      "Đoạn dừng"
    ],
    "tagsEn": [
      "P6.5",
      "Latent heat of fusion",
      "Plateau"
    ]
  },
  {
    "id": "p66_latent_vaporization",
    "index": "98",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Hoá hơi và ngưng tụ",
    "nameEn": "Vaporization and condensation",
    "tagline": "Q = m·L_v: nhiệt độ dừng ở điểm sôi.",
    "taglineEn": "Q = m·L_v: the temperature pauses at the boiling point.",
    "blurb": "Đun sôi rồi ngưng tụ: nhiệt độ dừng ở T_s trong suốt quá trình chuyển pha, nhiệt ẩn hoá hơi lớn hơn nhiệt nóng chảy nhiều lần.",
    "blurbEn": "Đun sôi rồi ngưng tụ: nhiệt độ dừng ở T_s trong suốt quá trình chuyển pha, nhiệt ẩn hoá hơi lớn hơn nhiệt nóng chảy nhiều lần.",
    "accent": "#0369A1",
    "tags": [
      "P6.6",
      "Nhiệt hoá hơi",
      "Đoạn sôi"
    ],
    "tagsEn": [
      "P6.6",
      "Latent heat of vaporization",
      "Plateau"
    ]
  },
  {
    "id": "p67_ideal_gas",
    "index": "99",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Phương trình trạng thái khí lý tưởng",
    "nameEn": "Ideal gas state equation",
    "tagline": "p·V = n·R·T — quan hệ trạng thái, không có thời gian.",
    "taglineEn": "p·V = n·R·T — a state relation, with no time axis.",
    "blurb": "Mô hình tĩnh: đặt n, T và p để tính ngay thể tích (hoặc ngược lại). Nhiệt độ bắt buộc dùng kelvin; °C chỉ để tham khảo.",
    "blurbEn": "Mô hình tĩnh: đặt n, T và p để tính ngay thể tích (hoặc ngược lại). Nhiệt độ bắt buộc dùng kelvin; °C chỉ để tham khảo.",
    "accent": "#1D4ED8",
    "tags": [
      "P6.7",
      "pV = nRT",
      "Mô hình tĩnh"
    ],
    "tagsEn": [
      "P6.7",
      "pV = nRT",
      "Static model"
    ]
  },
  {
    "id": "p68_gas_processes",
    "index": "100",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Đẳng nhiệt – đẳng áp – đẳng tích",
    "nameEn": "Isothermal, isobaric, isochoric",
    "tagline": "Ba quá trình, ba định luật, một giản đồ p–V.",
    "taglineEn": "Three processes, three laws, one p–V diagram.",
    "blurb": "Chọn quá trình để xem p, V, T biến đổi thế nào: T không đổi (Boyle–Mariotte), p không đổi (Gay-Lussac) hay V không đổi (Charles), kèm giản đồ p–V.",
    "blurbEn": "Chọn quá trình để xem p, V, T biến đổi thế nào: T không đổi (Boyle–Mariotte), p không đổi (Gay-Lussac) hay V không đổi (Charles), kèm giản đồ p–V.",
    "accent": "#6D28D9",
    "tags": [
      "P6.8",
      "Giản đồ p–V",
      "Ba quá trình"
    ],
    "tagsEn": [
      "P6.8",
      "p–V diagram",
      "Three processes"
    ]
  },
  {
    "id": "p69_gas_work",
    "index": "101",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Công do khí thực hiện",
    "nameEn": "Work done by a gas",
    "tagline": "A = ∫p·dV: dương khi dãn, âm khi bị nén.",
    "taglineEn": "A = ∫p·dV: positive on expansion, negative on compression.",
    "blurb": "Công bằng diện tích dưới đường p(V): p·ΔV khi đẳng áp, nRT·ln(V₂/V₁) khi đẳng nhiệt, bằng 0 khi đẳng tích — kèm đối chiếu tích phân số.",
    "blurbEn": "Công bằng diện tích dưới đường p(V): p·ΔV khi đẳng áp, nRT·ln(V₂/V₁) khi đẳng nhiệt, bằng 0 khi đẳng tích — kèm đối chiếu tích phân số.",
    "accent": "#BE185D",
    "tags": [
      "P6.9",
      "A = ∫pdV",
      "Dấu của công"
    ],
    "tagsEn": [
      "P6.9",
      "A = ∫pdV",
      "Sign of work"
    ]
  },
  {
    "id": "p610_first_law",
    "index": "102",
    "category": "Nhiệt học",
    "categoryEn": "Thermodynamics",
    "name": "Nguyên lí I nhiệt động lực học",
    "nameEn": "First law of thermodynamics",
    "tagline": "ΔU = Q − A: nhiệt, công và nội năng.",
    "taglineEn": "ΔU = Q − A: heat, work and internal energy.",
    "blurb": "Nhiệt hệ nhận chia thành công hệ sinh ra và độ tăng nội năng. Ba quá trình cho ba cách chia khác nhau, kèm kiểm tra ΔU = Q − A trên từng mẫu.",
    "blurbEn": "Nhiệt hệ nhận chia thành công hệ sinh ra và độ tăng nội năng. Ba quá trình cho ba cách chia khác nhau, kèm kiểm tra ΔU = Q − A trên từng mẫu.",
    "accent": "#334155",
    "tags": [
      "P6.10",
      "ΔU = Q − A",
      "Cân bằng năng lượng"
    ],
    "tagsEn": [
      "P6.10",
      "ΔU = Q − A",
      "Energy balance"
    ]
  },
  {
    "id": "p77_forced",
    "index": "103",
    "category": "Dao động",
    "categoryEn": "Oscillations",
    "name": "Dao động cưỡng bức và cộng hưởng",
    "nameEn": "Driven oscillation and resonance",
    "tagline": "Ngoại lực tuần hoàn: quá độ, nghiệm dừng và đường cong A(Ω).",
    "taglineEn": "A periodic force: transient, steady state and the A(Ω) curve.",
    "blurb": "Giữ lại cả quá độ lẫn nghiệm dừng để thấy biên độ tiến tới A(Ω) = (F₀/m)/√((ω₀² − Ω²)² + 4γ²Ω²). Biên độ cộng hưởng luôn hữu hạn khi có lực cản.",
    "blurbEn": "Giữ lại cả quá độ lẫn nghiệm dừng để thấy biên độ tiến tới A(Ω) = (F₀/m)/√((ω₀² − Ω²)² + 4γ²Ω²). Biên độ cộng hưởng luôn hữu hạn khi có lực cản.",
    "accent": "#DC2626",
    "tags": [
      "P7.7",
      "Cộng hưởng",
      "Biên độ A(Ω)"
    ],
    "tagsEn": [
      "P7.7",
      "Resonance",
      "Amplitude A(Ω)"
    ]
  },
  {
    "id": "p78_wave",
    "index": "104",
    "category": "Sóng & âm",
    "categoryEn": "Waves & sound",
    "name": "Sự truyền sóng cơ",
    "nameEn": "Mechanical wave propagation",
    "tagline": "y = A·cos(kx − ωt + φ): sóng chạy, phần tử chỉ dao động tại chỗ.",
    "taglineEn": "y = A·cos(kx − ωt + φ): the wave travels, particles only oscillate.",
    "blurb": "Tách bạch tốc độ truyền sóng v = λf với tốc độ dao động Aω của phần tử môi trường, kèm bước sóng, số sóng và chu kỳ.",
    "blurbEn": "Tách bạch tốc độ truyền sóng v = λf với tốc độ dao động Aω của phần tử môi trường, kèm bước sóng, số sóng và chu kỳ.",
    "accent": "#7C3AED",
    "tags": [
      "P7.8",
      "v = λf",
      "Sóng chạy"
    ],
    "tagsEn": [
      "P7.8",
      "v = λf",
      "Traveling wave"
    ]
  },
  {
    "id": "p79_wave_types",
    "index": "105",
    "category": "Sóng & âm",
    "categoryEn": "Waves & sound",
    "name": "Sóng ngang và sóng dọc",
    "nameEn": "Transverse and longitudinal waves",
    "tagline": "Cùng một phương trình, khác phương dao động và khác vùng nén.",
    "taglineEn": "Same equation, different oscillation direction and compression.",
    "blurb": "Hai dây sóng song song: dây trên dao động vuông góc với phương truyền, dây dưới dao động dọc theo phương truyền và tạo ra các vùng nén – dãn.",
    "blurbEn": "Hai dây sóng song song: dây trên dao động vuông góc với phương truyền, dây dưới dao động dọc theo phương truyền và tạo ra các vùng nén – dãn.",
    "accent": "#B45309",
    "tags": [
      "P7.9",
      "Phương dao động",
      "Nén – dãn"
    ],
    "tagsEn": [
      "P7.9",
      "Oscillation direction",
      "Compression"
    ]
  },
  {
    "id": "p710_interference",
    "index": "106",
    "category": "Sóng & âm",
    "categoryEn": "Waves & sound",
    "name": "Giao thoa hai sóng kết hợp",
    "nameEn": "Interference of two coherent waves",
    "tagline": "Hiệu đường đi quyết định cực đại và cực tiểu.",
    "taglineEn": "Path difference decides maxima and minima.",
    "blurb": "Hai nguồn điểm cùng tần số: trường giao thoa ổn định, vân cực đại tại Δ = mλ và cực tiểu tại Δ = (m + ½)λ, kèm biên độ tổng hợp dọc đường quan sát.",
    "blurbEn": "Hai nguồn điểm cùng tần số: trường giao thoa ổn định, vân cực đại tại Δ = mλ và cực tiểu tại Δ = (m + ½)λ, kèm biên độ tổng hợp dọc đường quan sát.",
    "accent": "#0E7E66",
    "tags": [
      "P7.10",
      "Hiệu đường đi",
      "Vân giao thoa"
    ],
    "tagsEn": [
      "P7.10",
      "Path difference",
      "Fringes"
    ]
  },
  {
    "id": "p711_standing",
    "index": "107",
    "category": "Sóng & âm",
    "categoryEn": "Waves & sound",
    "name": "Sóng dừng trên dây",
    "nameEn": "Standing waves on a string",
    "tagline": "Nút, bụng và các hoạ âm được phép theo điều kiện biên.",
    "taglineEn": "Nodes, antinodes and the harmonics the boundaries allow.",
    "blurb": "Hai sóng ngược chiều tạo sóng dừng: chỉ rõ nút, bụng và đường bao biên độ; đổi điều kiện biên để thấy hoạ âm bị chọn như thế nào.",
    "blurbEn": "Hai sóng ngược chiều tạo sóng dừng: chỉ rõ nút, bụng và đường bao biên độ; đổi điều kiện biên để thấy hoạ âm bị chọn như thế nào.",
    "accent": "#1D4ED8",
    "tags": [
      "P7.11",
      "Nút – bụng",
      "Hoạ âm"
    ],
    "tagsEn": [
      "P7.11",
      "Nodes – antinodes",
      "Harmonics"
    ]
  },
  {
    "id": "p712_sound",
    "index": "108",
    "category": "Sóng & âm",
    "categoryEn": "Waves & sound",
    "name": "Sóng âm: cường độ và mức cường độ",
    "nameEn": "Sound: intensity and sound level",
    "tagline": "I = P/(4πr²) và L = 10log₁₀(I/I₀): mỗi lần xa gấp đôi giảm 6 dB.",
    "taglineEn": "I = P/(4πr²) and L = 10log₁₀(I/I₀): 6 dB per doubling of distance.",
    "blurb": "Nguồn điểm công suất P: cường độ giảm theo bình phương khoảng cách, mức cường độ âm tính theo dB với ngưỡng nghe I₀ = 10⁻¹² W/m², kèm áp suất và dịch chuyển của phần tử khí.",
    "blurbEn": "Nguồn điểm công suất P: cường độ giảm theo bình phương khoảng cách, mức cường độ âm tính theo dB với ngưỡng nghe I₀ = 10⁻¹² W/m², kèm áp suất và dịch chuyển của phần tử khí.",
    "accent": "#334155",
    "tags": [
      "P7.12",
      "L = 10log(I/I₀)",
      "6 dB"
    ],
    "tagsEn": [
      "P7.12",
      "L = 10log(I/I₀)",
      "6 dB"
    ]
  },
  {
    "id": "p81_coulomb",
    "index": "109",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Điện tích và định luật Cu-lông",
    "nameEn": "Electric charge and Coulomb's law",
    "tagline": "F = k|q₁q₂|/r²: lực hút hay đẩy giữa hai điện tích điểm.",
    "taglineEn": "F = k|q₁q₂|/r²: attraction or repulsion between point charges.",
    "blurb": "Hai điện tích đặt cách nhau r: lực tỉ lệ với tích điện tích và nghịch đảo bình phương khoảng cách; đổi dấu một điện tích là đổi chiều lực, cả hai lực luôn trực đối nhau.",
    "blurbEn": "Hai điện tích đặt cách nhau r: lực tỉ lệ với tích điện tích và nghịch đảo bình phương khoảng cách; đổi dấu một điện tích là đổi chiều lực, cả hai lực luôn trực đối nhau.",
    "accent": "#B91C1C",
    "tags": [
      "P8.1",
      "F = kq₁q₂/r²",
      "Điện tích điểm"
    ],
    "tagsEn": [
      "P8.1",
      "F = kq₁q₂/r²",
      "Point charges"
    ]
  },
  {
    "id": "p82_field",
    "index": "110",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Điện trường của các điện tích điểm",
    "nameEn": "Electric field of point charges",
    "tagline": "E = kq/r², chồng chất vectơ trên toàn mặt phẳng.",
    "taglineEn": "E = kq/r², superposed as vectors across the plane.",
    "blurb": "Lưới vectơ điện trường của hai điện tích, vectơ tổng tại điểm khảo sát và đường cong |E|(x) dọc trục nối hai điện tích.",
    "blurbEn": "Lưới vectơ điện trường của hai điện tích, vectơ tổng tại điểm khảo sát và đường cong |E|(x) dọc trục nối hai điện tích.",
    "accent": "#0F766E",
    "tags": [
      "P8.2",
      "Chồng chất vectơ",
      "Đường sức điện"
    ],
    "tagsEn": [
      "P8.2",
      "Vector superposition",
      "Field lines"
    ]
  },
  {
    "id": "p83_potential",
    "index": "111",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Điện thế và hiệu điện thế",
    "nameEn": "Electric potential and potential difference",
    "tagline": "V = kq/r cộng đại số; E = −dV/dx.",
    "taglineEn": "V = kq/r adds as a scalar; E = −dV/dx.",
    "blurb": "Điện thế là đại lượng vô hướng nên cộng đại số, khác hẳn phép cộng vectơ của điện trường; đồ thị V(x) và Eₓ(x) cho thấy điện trường luôn hướng về nơi điện thế giảm.",
    "blurbEn": "Điện thế là đại lượng vô hướng nên cộng đại số, khác hẳn phép cộng vectơ của điện trường; đồ thị V(x) và Eₓ(x) cho thấy điện trường luôn hướng về nơi điện thế giảm.",
    "accent": "#0E7E66",
    "tags": [
      "P8.3",
      "V = kq/r",
      "E = −dV/dx"
    ],
    "tagsEn": [
      "P8.3",
      "V = kq/r",
      "E = −dV/dx"
    ]
  },
  {
    "id": "p84_capacitor",
    "index": "112",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Tụ điện phẳng và điện dung",
    "nameEn": "Parallel-plate capacitor",
    "tagline": "C = ε₀ε_rA/d, Q = CU, W = ½CU².",
    "taglineEn": "C = ε₀ε_rA/d, Q = CU, W = ½CU².",
    "blurb": "Thay đổi diện tích bản, khoảng cách và điện môi để thấy điện dung, điện tích và năng lượng thay đổi thế nào; điện trường trong lòng tụ là đều và tỉ lệ nghịch với d.",
    "blurbEn": "Thay đổi diện tích bản, khoảng cách và điện môi để thấy điện dung, điện tích và năng lượng thay đổi thế nào; điện trường trong lòng tụ là đều và tỉ lệ nghịch với d.",
    "accent": "#1D4ED8",
    "tags": [
      "P8.4",
      "C = εA/d",
      "W = ½CU²"
    ],
    "tagsEn": [
      "P8.4",
      "C = εA/d",
      "W = ½CU²"
    ]
  },
  {
    "id": "p85_current",
    "index": "113",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Cường độ dòng điện",
    "nameEn": "Electric current",
    "tagline": "I = ΔQ/Δt: dòng điện khác tốc độ trôi của êlectron.",
    "taglineEn": "I = ΔQ/Δt is not the drift speed of the electrons.",
    "blurb": "Đếm điện lượng qua tiết diện theo thời gian rồi so sánh với vận tốc trôi rất chậm của êlectron trong dây kim loại — hai khái niệm thường bị lẫn.",
    "blurbEn": "Đếm điện lượng qua tiết diện theo thời gian rồi so sánh với vận tốc trôi rất chậm của êlectron trong dây kim loại — hai khái niệm thường bị lẫn.",
    "accent": "#B45309",
    "tags": [
      "P8.5",
      "I = ΔQ/Δt",
      "v_d = I/(neA)"
    ],
    "tagsEn": [
      "P8.5",
      "I = ΔQ/Δt",
      "v_d = I/(neA)"
    ]
  },
  {
    "id": "p86_ohm",
    "index": "114",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Định luật Ôm",
    "nameEn": "Ohm's law",
    "tagline": "I = U/R và ba dạng tương đương của công suất điện.",
    "taglineEn": "I = U/R and the three equivalent forms of electric power.",
    "blurb": "Đặc tuyến U–I của điện trở thuần là đường thẳng qua gốc toạ độ; P = UI = I²R = U²/R là một công thức, không phải ba định luật khác nhau.",
    "blurbEn": "Đặc tuyến U–I của điện trở thuần là đường thẳng qua gốc toạ độ; P = UI = I²R = U²/R là một công thức, không phải ba định luật khác nhau.",
    "accent": "#7C3AED",
    "tags": [
      "P8.6",
      "I = U/R",
      "P = UI"
    ],
    "tagsEn": [
      "P8.6",
      "I = U/R",
      "P = UI"
    ]
  },
  {
    "id": "p87_circuits",
    "index": "115",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Mạch nối tiếp và song song",
    "nameEn": "Series and parallel circuits",
    "tagline": "Điện trở tương đương của hai cách mắc, kiểm chứng Kirchhoff.",
    "taglineEn": "Equivalent resistance for both arrangements, checked against Kirchhoff.",
    "blurb": "Cùng ba điện trở, đổi cách mắc để thấy điện trở tương đương, dòng và hiệu điện thế trên từng phần tử; định luật Kirchhoff về dòng và về thế được kiểm tra tự động.",
    "blurbEn": "Cùng ba điện trở, đổi cách mắc để thấy điện trở tương đương, dòng và hiệu điện thế trên từng phần tử; định luật Kirchhoff về dòng và về thế được kiểm tra tự động.",
    "accent": "#334155",
    "tags": [
      "P8.7",
      "R_tđ",
      "Kirchhoff"
    ],
    "tagsEn": [
      "P8.7",
      "R_eq",
      "Kirchhoff"
    ]
  },
  {
    "id": "p88_power",
    "index": "116",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Công suất và điện năng tiêu thụ",
    "nameEn": "Electric power and energy",
    "tagline": "P = UI, W = Pt: năng lượng tích luỹ theo thời gian.",
    "taglineEn": "P = UI, W = Pt: energy accumulates over time.",
    "blurb": "Một tải tiêu thụ công suất không đổi: theo dõi điện năng, điện lượng và quy đổi sang kWh để nối vật lý với hoá đơn điện.",
    "blurbEn": "Một tải tiêu thụ công suất không đổi: theo dõi điện năng, điện lượng và quy đổi sang kWh để nối vật lý với hoá đơn điện.",
    "accent": "#DC2626",
    "tags": [
      "P8.8",
      "W = Pt",
      "kWh"
    ],
    "tagsEn": [
      "P8.8",
      "W = Pt",
      "kWh"
    ]
  },
  {
    "id": "p89_magnetic",
    "index": "117",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Từ trường và lực từ",
    "nameEn": "Magnetic field and magnetic force",
    "tagline": "F = |q|vB·sinθ và F = BIL·sinθ.",
    "taglineEn": "F = |q|vB·sinθ and F = BIL·sinθ.",
    "blurb": "Lực Lo-ren-xơ lên điện tích chuyển động và lực từ lên đoạn dây mang dòng điện: cùng phụ thuộc sinθ, triệt tiêu khi song song với đường sức và cực đại khi vuông góc.",
    "blurbEn": "Lực Lo-ren-xơ lên điện tích chuyển động và lực từ lên đoạn dây mang dòng điện: cùng phụ thuộc sinθ, triệt tiêu khi song song với đường sức và cực đại khi vuông góc.",
    "accent": "#0F766E",
    "tags": [
      "P8.9",
      "F = qvB sinθ",
      "Quy tắc bàn tay trái"
    ],
    "tagsEn": [
      "P8.9",
      "F = qvB sinθ",
      "Left-hand rule"
    ]
  },
  {
    "id": "p810_faraday",
    "index": "118",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Cảm ứng điện từ — định luật Faraday",
    "nameEn": "Electromagnetic induction — Faraday's law",
    "tagline": "ε = −N·dΦ/dt: khung dây quay sinh dòng xoay chiều.",
    "taglineEn": "ε = −N·dΦ/dt: a rotating coil generates an alternating emf.",
    "blurb": "Khung dây quay trong từ trường đều: từ thông biến thiên tuần hoàn, suất điện động lệch pha 90° so với từ thông; đứng yên thì từ thông không đổi và không có suất điện động.",
    "blurbEn": "Khung dây quay trong từ trường đều: từ thông biến thiên tuần hoàn, suất điện động lệch pha 90° so với từ thông; đứng yên thì từ thông không đổi và không có suất điện động.",
    "accent": "#1D4ED8",
    "tags": [
      "P8.10",
      "ε = −N dΦ/dt",
      "Φ = BA cosθ"
    ],
    "tagsEn": [
      "P8.10",
      "ε = −N dΦ/dt",
      "Φ = BA cosθ"
    ]
  },
  {
    "id": "p811_lenz",
    "index": "119",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Định luật Len-xơ",
    "nameEn": "Lenz's law",
    "tagline": "Dòng cảm ứng chống lại sự biến thiên từ thông.",
    "taglineEn": "The induced current opposes the change in magnetic flux.",
    "blurb": "Nam châm lại gần hoặc ra xa ống dây: chiều dòng cảm ứng đổi theo chiều biến thiên của từ thông, đúng dấu trừ trong định luật Faraday.",
    "blurbEn": "Nam châm lại gần hoặc ra xa ống dây: chiều dòng cảm ứng đổi theo chiều biến thiên của từ thông, đúng dấu trừ trong định luật Faraday.",
    "accent": "#B45309",
    "tags": [
      "P8.11",
      "Len-xơ",
      "Chiều dòng cảm ứng"
    ],
    "tagsEn": [
      "P8.11",
      "Lenz",
      "Induced current direction"
    ]
  },
  {
    "id": "p812_ac",
    "index": "120",
    "category": "Điện & từ",
    "categoryEn": "Electricity & magnetism",
    "name": "Mạch xoay chiều R–L–C",
    "nameEn": "Series R–L–C AC circuit",
    "tagline": "Z = √(R² + (X_L − X_C)²), lệch pha và cộng hưởng.",
    "taglineEn": "Z = √(R² + (X_L − X_C)²), phase difference and resonance.",
    "blurb": "Phân biệt giá trị tức thời, cực đại và hiệu dụng; thấy u lệch pha so với i, dòng đạt cực đại tại tần số cộng hưởng và Z chỉ còn bằng R.",
    "blurbEn": "Phân biệt giá trị tức thời, cực đại và hiệu dụng; thấy u lệch pha so với i, dòng đạt cực đại tại tần số cộng hưởng và Z chỉ còn bằng R.",
    "accent": "#7C3AED",
    "tags": [
      "P8.12",
      "Z và φ",
      "Cộng hưởng"
    ],
    "tagsEn": [
      "P8.12",
      "Z and φ",
      "Resonance"
    ]
  },
  {
    "id": "p91_rays",
    "index": "121",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Truyền thẳng ánh sáng — bóng và nửa tối",
    "nameEn": "Rectilinear propagation — umbra and penumbra",
    "tagline": "Tia sáng đi thẳng: nguồn lớn cho bóng nhoè hai vùng.",
    "taglineEn": "Light travels in straight lines: a large source blurs the shadow into two regions.",
    "blurb": "Nguồn sáng có kích thước tạo ra vùng tối (không nhận ánh sáng nào) và vùng nửa tối (chỉ nhận một phần). Bán kính hai vùng suy từ hai tam giác đồng dạng của các tia tiếp tuyến.",
    "blurbEn": "Nguồn sáng có kích thước tạo ra vùng tối (không nhận ánh sáng nào) và vùng nửa tối (chỉ nhận một phần). Bán kính hai vùng suy từ hai tam giác đồng dạng của các tia tiếp tuyến.",
    "accent": "#B45309",
    "tags": [
      "P9.1",
      "Truyền thẳng",
      "Vùng tối – nửa tối"
    ],
    "tagsEn": [
      "P9.1",
      "Rectilinear propagation",
      "Umbra and penumbra"
    ]
  },
  {
    "id": "p92_reflection",
    "index": "122",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Định luật phản xạ ánh sáng",
    "nameEn": "Law of reflection",
    "tagline": "θ_r = θ_i, đo từ pháp tuyến của mặt phản xạ.",
    "taglineEn": "θ_r = θ_i, measured from the surface normal.",
    "blurb": "Tia tới, pháp tuyến và tia phản xạ đồng phẳng; góc phản xạ luôn bằng góc tới. Đồ thị θ_r(θ_i) là đường thẳng y = x, còn góc lệch giảm khi tia tới xiên dần.",
    "blurbEn": "Tia tới, pháp tuyến và tia phản xạ đồng phẳng; góc phản xạ luôn bằng góc tới. Đồ thị θ_r(θ_i) là đường thẳng y = x, còn góc lệch giảm khi tia tới xiên dần.",
    "accent": "#1D4ED8",
    "tags": [
      "P9.2",
      "θ_r = θ_i",
      "Pháp tuyến"
    ],
    "tagsEn": [
      "P9.2",
      "θ_r = θ_i",
      "Surface normal"
    ]
  },
  {
    "id": "p93_plane_mirror",
    "index": "123",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Gương phẳng",
    "nameEn": "Plane mirror",
    "tagline": "Ảnh ảo sau gương, cách gương đúng bằng vật.",
    "taglineEn": "A virtual image behind the mirror, exactly as far as the object is in front.",
    "blurb": "Hai tia phản xạ từ vật tới mắt được dựng đúng bằng định luật phản xạ; phần kéo dài của chúng gặp nhau tại ảnh ảo, cùng chiều và cùng kích thước với vật.",
    "blurbEn": "Hai tia phản xạ từ vật tới mắt được dựng đúng bằng định luật phản xạ; phần kéo dài của chúng gặp nhau tại ảnh ảo, cùng chiều và cùng kích thước với vật.",
    "accent": "#0E7E66",
    "tags": [
      "P9.3",
      "Ảnh ảo",
      "Đối xứng gương"
    ],
    "tagsEn": [
      "P9.3",
      "Virtual image",
      "Mirror symmetry"
    ]
  },
  {
    "id": "p94_spherical_mirror",
    "index": "124",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Gương cầu lõm và gương cầu lồi",
    "nameEn": "Concave and convex spherical mirrors",
    "tagline": "1/f = 1/d_o + 1/d_i, m = −d_i/d_o, f = R/2.",
    "taglineEn": "1/f = 1/d_o + 1/d_i, m = −d_i/d_o, f = R/2.",
    "blurb": "Vật đi từ xa vào tới sát gương: ảnh thật ngược chiều nhỏ dần rồi chuyển thành ảnh ảo cùng chiều lớn hơn khi vật vào trong tiêu cự. Gương lồi chỉ cho ảnh ảo nhỏ hơn vật.",
    "blurbEn": "Vật đi từ xa vào tới sát gương: ảnh thật ngược chiều nhỏ dần rồi chuyển thành ảnh ảo cùng chiều lớn hơn khi vật vào trong tiêu cự. Gương lồi chỉ cho ảnh ảo nhỏ hơn vật.",
    "accent": "#7C3AED",
    "tags": [
      "P9.4",
      "1/f = 1/d_o + 1/d_i",
      "Paraxial"
    ],
    "tagsEn": [
      "P9.4",
      "Mirror equation",
      "Paraxial"
    ]
  },
  {
    "id": "p95_snell",
    "index": "125",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Khúc xạ ánh sáng — định luật Snell",
    "nameEn": "Refraction — Snell's law",
    "tagline": "n₁·sin θ₁ = n₂·sin θ₂, dựng tia bằng hình học vectơ.",
    "taglineEn": "n₁·sin θ₁ = n₂·sin θ₂ with rays built from vector geometry.",
    "blurb": "Tia sáng đổi hướng khi qua mặt ngăn cách hai môi trường; hướng tia được tính từ pháp tuyến nên đúng cho mọi góc. So sánh chiết suất để thấy tia lệch về hay xa pháp tuyến.",
    "blurbEn": "Tia sáng đổi hướng khi qua mặt ngăn cách hai môi trường; hướng tia được tính từ pháp tuyến nên đúng cho mọi góc. So sánh chiết suất để thấy tia lệch về hay xa pháp tuyến.",
    "accent": "#1D4ED8",
    "tags": [
      "P9.5",
      "Snell",
      "Chiết suất"
    ],
    "tagsEn": [
      "P9.5",
      "Snell",
      "Refractive index"
    ]
  },
  {
    "id": "p96_tir",
    "index": "126",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Phản xạ toàn phần",
    "nameEn": "Total internal reflection",
    "tagline": "Vượt góc giới hạn sin θ_c = n₂/n₁ thì không còn tia khúc xạ.",
    "taglineEn": "Past the critical angle sin θ_c = n₂/n₁ there is no refracted ray.",
    "blurb": "Chỉ xảy ra khi ánh sáng đi từ môi trường chiết quang hơn sang kém hơn. Mô hình tính đúng góc giới hạn, báo cấu hình không hợp lệ khi n₁ ≤ n₂ và chỉ ra biên θ₁ = θ_c.",
    "blurbEn": "Chỉ xảy ra khi ánh sáng đi từ môi trường chiết quang hơn sang kém hơn. Mô hình tính đúng góc giới hạn, báo cấu hình không hợp lệ khi n₁ ≤ n₂ và chỉ ra biên θ₁ = θ_c.",
    "accent": "#0E7E66",
    "tags": [
      "P9.6",
      "θ_c",
      "Điều kiện TIR"
    ],
    "tagsEn": [
      "P9.6",
      "θ_c",
      "TIR condition"
    ]
  },
  {
    "id": "p97_convex_lens",
    "index": "127",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Thấu kính hội tụ",
    "nameEn": "Converging lens",
    "tagline": "Vật ngoài tiêu cự cho ảnh thật, trong tiêu cự cho ảnh ảo.",
    "taglineEn": "Real image outside the focal length, virtual image inside it.",
    "blurb": "Hai tia đặc biệt được tính bằng đúng phương trình tia nên điểm cắt của chúng trùng với ảnh do công thức thấu kính cho. Độ tụ D = 1/f được hiển thị kèm đơn vị điốp.",
    "blurbEn": "Hai tia đặc biệt được tính bằng đúng phương trình tia nên điểm cắt của chúng trùng với ảnh do công thức thấu kính cho. Độ tụ D = 1/f được hiển thị kèm đơn vị điốp.",
    "accent": "#B45309",
    "tags": [
      "P9.7",
      "1/f = 1/d_o + 1/d_i",
      "Độ tụ"
    ],
    "tagsEn": [
      "P9.7",
      "Thin-lens equation",
      "Optical power"
    ]
  },
  {
    "id": "p98_concave_lens",
    "index": "128",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Thấu kính phân kỳ",
    "nameEn": "Diverging lens",
    "tagline": "Luôn cho ảnh ảo, cùng chiều, nhỏ hơn vật.",
    "taglineEn": "Always a virtual, upright, diminished image.",
    "blurb": "Với f < 0, công thức thấu kính cho d_i < 0 với mọi khoảng cách vật; ảnh luôn nằm trong tiêu diện. Tia ló phân kỳ, phần kéo dài ngược chiều mới gặp nhau tại ảnh.",
    "blurbEn": "Với f < 0, công thức thấu kính cho d_i < 0 với mọi khoảng cách vật; ảnh luôn nằm trong tiêu diện. Tia ló phân kỳ, phần kéo dài ngược chiều mới gặp nhau tại ảnh.",
    "accent": "#7C3AED",
    "tags": [
      "P9.8",
      "f < 0",
      "Ảnh ảo"
    ],
    "tagsEn": [
      "P9.8",
      "f < 0",
      "Virtual image"
    ]
  },
  {
    "id": "p99_lens_system",
    "index": "129",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Hệ hai thấu kính",
    "nameEn": "Two-lens system",
    "tagline": "Ảnh của kính 1 là vật của kính 2: m = m₁·m₂.",
    "taglineEn": "The first image is the second lens's object: m = m₁·m₂.",
    "blurb": "Không thể coi hai kính là hai bài toán rời: vị trí ảnh trung gian quyết định vật của kính thứ hai. Kết quả được kiểm chéo bằng ma trận tia 2×2.",
    "blurbEn": "Không thể coi hai kính là hai bài toán rời: vị trí ảnh trung gian quyết định vật của kính thứ hai. Kết quả được kiểm chéo bằng ma trận tia 2×2.",
    "accent": "#1D4ED8",
    "tags": [
      "P9.9",
      "d_o2 = ℓ − d_i1",
      "Ma trận tia"
    ],
    "tagsEn": [
      "P9.9",
      "d_o2 = ℓ − d_i1",
      "Ray matrix"
    ]
  },
  {
    "id": "p910_interference",
    "index": "130",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Giao thoa ánh sáng — hai khe Young",
    "nameEn": "Two-slit interference",
    "tagline": "Δ = d·sin θ; sáng khi Δ = mλ, tối khi Δ = (m + ½)λ.",
    "taglineEn": "Δ = d·sin θ; bright when Δ = mλ, dark when Δ = (m + ½)λ.",
    "blurb": "Cường độ trên màn là cos²(πΔ/λ) với Δ tính chính xác theo sinθ. Khoảng vân i = λL/d chỉ là xấp xỉ góc nhỏ — mô hình báo sai số của xấp xỉ đó theo phần trăm.",
    "blurbEn": "Cường độ trên màn là cos²(πΔ/λ) với Δ tính chính xác theo sinθ. Khoảng vân i = λL/d chỉ là xấp xỉ góc nhỏ — mô hình báo sai số của xấp xỉ đó theo phần trăm.",
    "accent": "#B45309",
    "tags": [
      "P9.10",
      "Δ = d sin θ",
      "Khoảng vân"
    ],
    "tagsEn": [
      "P9.10",
      "Δ = d sin θ",
      "Fringe spacing"
    ]
  },
  {
    "id": "p911_diffraction",
    "index": "131",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Nhiễu xạ ánh sáng qua một khe",
    "nameEn": "Single-slit diffraction",
    "tagline": "a·sin θ = mλ: cực tiểu nhiễu xạ, vân trung tâm rộng gấp đôi.",
    "taglineEn": "a·sin θ = mλ: diffraction minima, a central maximum twice as wide.",
    "blurb": "Khác với giao thoa hai khe, cực tiểu ở đây do chính bề rộng khe quyết định. Đường bao cường độ là (sinβ/β)², với vân trung tâm chứa phần lớn năng lượng.",
    "blurbEn": "Khác với giao thoa hai khe, cực tiểu ở đây do chính bề rộng khe quyết định. Đường bao cường độ là (sinβ/β)², với vân trung tâm chứa phần lớn năng lượng.",
    "accent": "#0E7E66",
    "tags": [
      "P9.11",
      "a sin θ = mλ",
      "(sin β/β)²"
    ],
    "tagsEn": [
      "P9.11",
      "a sin θ = mλ",
      "(sin β/β)²"
    ]
  },
  {
    "id": "p912_dispersion",
    "index": "132",
    "category": "Quang học",
    "categoryEn": "Optics",
    "name": "Tán sắc và quang phổ",
    "nameEn": "Dispersion and spectra",
    "tagline": "n(λ) giảm theo bước sóng nên tím lệch nhiều hơn đỏ.",
    "taglineEn": "n(λ) falls with wavelength, so violet deviates more than red.",
    "blurb": "Chiết suất theo công thức Cauchy, góc lệch cực tiểu của lăng kính tính cho từng bước sóng; màu của mỗi tia lấy trực tiếp từ bước sóng chứ không phải bảng màu tuỳ ý.",
    "blurbEn": "Chiết suất theo công thức Cauchy, góc lệch cực tiểu của lăng kính tính cho từng bước sóng; màu của mỗi tia lấy trực tiếp từ bước sóng chứ không phải bảng màu tuỳ ý.",
    "accent": "#DC2626",
    "tags": [
      "P9.12",
      "Cauchy",
      "δ_min(λ)"
    ],
    "tagsEn": [
      "P9.12",
      "Cauchy",
      "δ_min(λ)"
    ]
  }
];
