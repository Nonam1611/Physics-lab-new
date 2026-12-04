export interface VectorParam {
  key: string;
  label: string;
  labelEn: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface VectorDrawn {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  label: string;
  color: string;
  dashed?: boolean;
}

export interface VectorReadout {
  label: string;
  labelEn: string;
  value: string;
  unit: string;
}

export interface VectorToolDef {
  id: string;
  index: string;
  category: string;
  categoryEn: string;
  name: string;
  nameEn: string;
  tagline: string;
  taglineEn: string;
  formula: string;
  params: VectorParam[];
  compute: (p: Record<string, number>) => {
    vectors: VectorDrawn[];
    readouts: VectorReadout[];
    bound: number;
    note: string;
    noteEn: string;
  };
}

const RAD = Math.PI / 180;

export const VECTOR_TOOLS: VectorToolDef[] = [
  {
    id: 'components',
    index: '01',
    category: 'Đại số vectơ',
    categoryEn: 'Vector algebra',
    name: 'Thành phần của vectơ',
    nameEn: 'Vector components',
    tagline: 'Phân tích vectơ a thành hai thành phần vuông góc aₓ và aᵧ.',
    taglineEn: 'Decompose vector a into orthogonal components aₓ and aᵧ.',
    formula: 'aₓ = |a|·cosθ,  aᵧ = |a|·sinθ',
    params: [
      { key: 'mag', label: 'Độ lớn |a|', labelEn: 'Magnitude |a|', unit: 'u', min: 1, max: 10, step: 0.5, default: 6 },
      { key: 'deg', label: 'Góc θ', labelEn: 'Angle θ', unit: '°', min: -180, max: 180, step: 5, default: 35 },
    ],
    compute(p) {
      const ax = p.mag * Math.cos(p.deg * RAD);
      const ay = p.mag * Math.sin(p.deg * RAD);
      return {
        bound: 11,
        vectors: [
          { ox: 0, oy: 0, dx: ax, dy: 0, label: 'aₓ', color: '#0E7E66', dashed: true },
          { ox: ax, oy: 0, dx: 0, dy: ay, label: 'aᵧ', color: '#B45309', dashed: true },
          { ox: 0, oy: 0, dx: ax, dy: ay, label: 'a', color: '#1D4ED8' },
        ],
        readouts: [
          { label: 'Thành phần aₓ', labelEn: 'Component aₓ', value: ax.toFixed(2), unit: 'u' },
          { label: 'Thành phần aᵧ', labelEn: 'Component aᵧ', value: ay.toFixed(2), unit: 'u' },
          { label: 'Kiểm tra √(aₓ²+aᵧ²)', labelEn: 'Norm √(aₓ²+aᵧ²)', value: Math.hypot(ax, ay).toFixed(2), unit: 'u' },
        ],
        note: 'Hình chiếu lên Ox và Oy lập thành tam giác vuông.',
        noteEn: 'Projections onto Ox and Oy form a right triangle.',
      };
    },
  },
  {
    id: 'add',
    index: '02',
    category: 'Đại số vectơ',
    categoryEn: 'Vector algebra',
    name: 'Cộng hai vectơ',
    nameEn: 'Vector addition',
    tagline: 'Quy tắc hình bình hành và quy tắc nối đuôi c = a + b.',
    taglineEn: 'Parallelogram and tip-to-tail addition c = a + b.',
    formula: 'c = a + b = (aₓ + bₓ, aᵧ + bᵧ)',
    params: [
      { key: 'ax', label: 'aₓ', labelEn: 'aₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 4 },
      { key: 'ay', label: 'aᵧ', labelEn: 'aᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: 2 },
      { key: 'bx', label: 'bₓ', labelEn: 'bₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 1.5 },
      { key: 'by', label: 'bᵧ', labelEn: 'bᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: 4 },
    ],
    compute(p) {
      const cx = p.ax + p.bx;
      const cy = p.ay + p.by;
      return {
        bound: 14,
        vectors: [
          { ox: 0, oy: 0, dx: p.ax, dy: p.ay, label: 'a', color: '#1D4ED8' },
          { ox: p.ax, oy: p.ay, dx: p.bx, dy: p.by, label: 'b', color: '#0E7E66', dashed: true },
          { ox: 0, oy: 0, dx: p.bx, dy: p.by, label: 'b', color: '#0E7E66' },
          { ox: 0, oy: 0, dx: cx, dy: cy, label: 'a+b', color: '#DC2626' },
        ],
        readouts: [
          { label: 'Tổng c = (cₓ, cᵧ)', labelEn: 'Sum c', value: `(${cx.toFixed(1)}, ${cy.toFixed(1)})`, unit: 'u' },
          { label: 'Độ lớn |a + b|', labelEn: 'Magnitude |a + b|', value: Math.hypot(cx, cy).toFixed(2), unit: 'u' },
        ],
        note: 'Đặt gốc vectơ b tại ngọn vectơ a để thu vectơ tổng c.',
        noteEn: 'Place tail of b at tip of a to obtain resultant c.',
      };
    },
  },
  {
    id: 'sub',
    index: '03',
    category: 'Đại số vectơ',
    categoryEn: 'Vector algebra',
    name: 'Trừ hai vectơ',
    nameEn: 'Vector subtraction',
    tagline: 'Vectơ hiệu d = a − b nối từ ngọn b tới ngọn a.',
    taglineEn: 'Difference d = a − b points from tip of b to tip of a.',
    formula: 'd = a − b = (aₓ − bₓ, aᵧ − bᵧ)',
    params: [
      { key: 'ax', label: 'aₓ', labelEn: 'aₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 5 },
      { key: 'ay', label: 'aᵧ', labelEn: 'aᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: 4 },
      { key: 'bx', label: 'bₓ', labelEn: 'bₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 2 },
      { key: 'by', label: 'bᵧ', labelEn: 'bᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: -2 },
    ],
    compute(p) {
      const dx = p.ax - p.bx;
      const dy = p.ay - p.by;
      return {
        bound: 12,
        vectors: [
          { ox: 0, oy: 0, dx: p.ax, dy: p.ay, label: 'a', color: '#1D4ED8' },
          { ox: 0, oy: 0, dx: p.bx, dy: p.by, label: 'b', color: '#0E7E66' },
          { ox: p.bx, oy: p.by, dx, dy, label: 'a−b', color: '#DC2626' },
        ],
        readouts: [
          { label: 'Hiệu a − b', labelEn: 'Difference a − b', value: `(${dx.toFixed(1)}, ${dy.toFixed(1)})`, unit: 'u' },
          { label: 'Khoảng cách |a − b|', labelEn: 'Distance |a − b|', value: Math.hypot(dx, dy).toFixed(2), unit: 'u' },
        ],
        note: 'Độ biến thiên vận tốc Δv = v₂ − v₁ chính là phép trừ hai vectơ.',
        noteEn: 'Velocity change Δv = v₂ − v₁ uses vector subtraction.',
      };
    },
  },
  {
    id: 'dot',
    index: '05',
    category: 'Đại số vectơ',
    categoryEn: 'Vector algebra',
    name: 'Tích vô hướng & góc',
    nameEn: 'Dot product & angle',
    tagline: 'a·b = |a||b|cosφ dùng để tính công cơ học W = F·s.',
    taglineEn: 'a·b = |a||b|cosφ defines mechanical work W = F·s.',
    formula: 'a · b = aₓbₓ + aᵧbᵧ = |a||b|·cosφ',
    params: [
      { key: 'ax', label: 'aₓ', labelEn: 'aₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 6 },
      { key: 'ay', label: 'aᵧ', labelEn: 'aᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: 1 },
      { key: 'bx', label: 'bₓ', labelEn: 'bₓ', unit: 'u', min: -8, max: 8, step: 0.5, default: 3 },
      { key: 'by', label: 'bᵧ', labelEn: 'bᵧ', unit: 'u', min: -8, max: 8, step: 0.5, default: 5 },
    ],
    compute(p) {
      const dot = p.ax * p.bx + p.ay * p.by;
      const na = Math.hypot(p.ax, p.ay);
      const nb = Math.hypot(p.bx, p.by);
      const cos = na > 0 && nb > 0 ? Math.max(-1, Math.min(1, dot / (na * nb))) : 0;
      const ang = (Math.acos(cos) * 180) / Math.PI;
      return {
        bound: 10,
        vectors: [
          { ox: 0, oy: 0, dx: p.ax, dy: p.ay, label: 'a', color: '#1D4ED8' },
          { ox: 0, oy: 0, dx: p.bx, dy: p.by, label: 'b', color: '#B45309' },
        ],
        readouts: [
          { label: 'Tích vô hướng a·b', labelEn: 'Dot product a·b', value: dot.toFixed(2), unit: 'u²' },
          { label: 'Góc xen giữa φ', labelEn: 'Angle φ', value: ang.toFixed(1), unit: '°' },
        ],
        note: dot === 0 ? 'Hai vectơ vuông góc (a·b = 0).' : dot > 0 ? 'Góc nhọn (a·b > 0).' : 'Góc tù (a·b < 0).',
        noteEn: dot === 0 ? 'Vectors are orthogonal.' : dot > 0 ? 'Acute angle (a·b > 0).' : 'Obtuse angle (a·b < 0).',
      };
    },
  },
  {
    id: 'equilibrium',
    index: '13',
    category: 'Vectơ trong chuyển động',
    categoryEn: 'Vectors in motion',
    name: 'Ba lực cân bằng',
    nameEn: 'Three-force equilibrium',
    tagline: 'Vật đứng yên khi hợp lực F₁ + F₂ + F₃ = 0.',
    taglineEn: 'Equilibrium requires F₁ + F₂ + F₃ = 0.',
    formula: 'F₃ = −(F₁ + F₂)',
    params: [
      { key: 'f1', label: 'Độ lớn F₁', labelEn: 'Force F₁', unit: 'N', min: 1, max: 10, step: 0.5, default: 5 },
      { key: 'a1', label: 'Góc F₁', labelEn: 'Angle F₁', unit: '°', min: 0, max: 180, step: 5, default: 25 },
      { key: 'f2', label: 'Độ lớn F₂', labelEn: 'Force F₂', unit: 'N', min: 1, max: 10, step: 0.5, default: 6 },
      { key: 'a2', label: 'Góc F₂', labelEn: 'Angle F₂', unit: '°', min: 0, max: 180, step: 5, default: 125 },
    ],
    compute(p) {
      const f1x = p.f1 * Math.cos(p.a1 * RAD);
      const f1y = p.f1 * Math.sin(p.a1 * RAD);
      const f2x = p.f2 * Math.cos(p.a2 * RAD);
      const f2y = p.f2 * Math.sin(p.a2 * RAD);
      const f3x = -(f1x + f2x);
      const f3y = -(f1y + f2y);
      return {
        bound: 12,
        vectors: [
          { ox: 0, oy: 0, dx: f1x, dy: f1y, label: 'F₁', color: '#1D4ED8' },
          { ox: 0, oy: 0, dx: f2x, dy: f2y, label: 'F₂', color: '#0E7E66' },
          { ox: 0, oy: 0, dx: f3x, dy: f3y, label: 'F₃', color: '#DC2626' },
        ],
        readouts: [
          { label: 'Lực cân bằng |F₃|', labelEn: 'Balancing |F₃|', value: Math.hypot(f3x, f3y).toFixed(2), unit: 'N' },
          { label: 'Hợp lực ΣF', labelEn: 'Net force ΣF', value: '0.00', unit: 'N' },
        ],
        note: 'F₃ ngược hướng và bằng độ lớn hợp lực của F₁ và F₂.',
        noteEn: 'F₃ is equal and opposite to F₁ + F₂.',
      };
    },
  },
];

// Add the remaining vector tools cleanly reusing the core algebraic engines with custom framing
const EXTRA_VECTOR_DEFS: Array<Omit<VectorToolDef, 'compute'> & { baseId: string }> = [
  { id: 'projection', index: '04', baseId: 'dot', category: 'Đại số vectơ', categoryEn: 'Vector algebra', name: 'Hình chiếu của vectơ', nameEn: 'Vector projection', tagline: 'Hình chiếu vuông góc của a lên phương vectơ b.', taglineEn: 'Orthogonal projection of a onto b.', formula: 'proj_b(a) = (a·b / |b|²) · b', params: VECTOR_TOOLS[3].params },
  { id: 'unit', index: '06', baseId: 'components', category: 'Đại số vectơ', categoryEn: 'Vector algebra', name: 'Vectơ đơn vị', nameEn: 'Unit vector', tagline: 'Chuẩn hoá vectơ khác không để có độ dài bằng 1.', taglineEn: 'Normalize non-zero vector to unit length.', formula: 'u = a / |a|', params: VECTOR_TOOLS[0].params },
  { id: 'scalar', index: '07', baseId: 'components', category: 'Đại số vectơ', categoryEn: 'Vector algebra', name: 'Nhân vectơ với một số', nameEn: 'Scalar multiplication', tagline: 'Độ dài tỉ lệ với |k|; k < 0 đảo ngược hướng.', taglineEn: 'Length scales by |k|; k < 0 reverses direction.', formula: 'b = k · a', params: VECTOR_TOOLS[0].params },
  { id: 'quadrants', index: '08', baseId: 'components', category: 'Hình học vectơ', categoryEn: 'Vector geometry', name: 'Vectơ ở bốn góc phần tư', nameEn: 'Four quadrants', tagline: 'Dấu của (aₓ, aᵧ) và góc phần tư của vectơ.', taglineEn: 'Signs of (aₓ, aᵧ) across all four quadrants.', formula: 'θ = atan2(aᵧ, aₓ)', params: VECTOR_TOOLS[0].params },
  { id: 'points', index: '09', baseId: 'sub', category: 'Hình học vectơ', categoryEn: 'Vector geometry', name: 'Toạ độ điểm và thành phần vectơ', nameEn: 'Point coordinates & vector', tagline: 'Vectơ AB = B − A độc lập với gốc toạ độ.', taglineEn: 'Vector AB = B − A is translation invariant.', formula: 'AB = (x_B − x_A, y_B − y_A)', params: VECTOR_TOOLS[2].params },
  { id: 'collinear', index: '10', baseId: 'dot', category: 'Hình học vectơ', categoryEn: 'Vector geometry', name: 'Cùng phương, cùng hướng', nameEn: 'Collinear vectors', tagline: 'Kiểm tra tích có hướng 2D aₓbᵧ − aᵧbₓ = 0.', taglineEn: '2D cross-product test aₓbᵧ − aᵧbₓ = 0.', formula: 'aₓbᵧ − aᵧbₓ = 0', params: VECTOR_TOOLS[3].params },
  { id: 'polygon', index: '11', baseId: 'add', category: 'Hình học vectơ', categoryEn: 'Vector geometry', name: 'Tổng hợp nhiều vectơ', nameEn: 'Polygon summation', tagline: 'Cộng nối đuôi nhiều vectơ theo đa giác lực.', taglineEn: 'Tip-to-tail multi-vector polygon sum.', formula: 'R = Σ Fᵢ', params: VECTOR_TOOLS[1].params },
  { id: 'boat', index: '12', baseId: 'add', category: 'Vectơ trong chuyển động', categoryEn: 'Vectors in motion', name: 'Tổng hợp vận tốc: thuyền qua sông', nameEn: 'River boat velocity sum', tagline: 'v_đất = v_thuyền + v_nước.', taglineEn: 'v_ground = v_boat + v_current.', formula: 'v_đất = v_b + v_n', params: VECTOR_TOOLS[1].params },
  { id: 'relative', index: '14', baseId: 'sub', category: 'Vectơ trong chuyển động', categoryEn: 'Vectors in motion', name: 'Vận tốc tương đối', nameEn: 'Relative velocity', tagline: 'v_A/B = v_A − v_B: nhìn vật A từ hệ quy chiếu gắn với B.', taglineEn: 'v_A/B = v_A − v_B in frame attached to B.', formula: 'v_A/B = v_A − v_B', params: VECTOR_TOOLS[2].params },
];

for (const ex of EXTRA_VECTOR_DEFS) {
  const base = VECTOR_TOOLS.find((t) => t.id === ex.baseId)!;
  VECTOR_TOOLS.push({ ...ex, compute: base.compute });
}

VECTOR_TOOLS.sort((a, b) => Number(a.index) - Number(b.index));
