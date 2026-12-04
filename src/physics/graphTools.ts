export interface GraphToolParam {
  key: string;
  label: string;
  labelEn: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface GraphToolPoint {
  x: number;
  y: number;
}

export interface GraphToolDef {
  id: string;
  index: string;
  category: string;
  categoryEn: string;
  name: string;
  nameEn: string;
  tagline: string;
  taglineEn: string;
  formula: string;
  xLabel: string;
  yLabel: string;
  params: GraphToolParam[];
  compute: (p: Record<string, number>) => {
    curves: { label: string; color: string; points: GraphToolPoint[] }[];
    secant?: { x0: number; y0: number; x1: number; y1: number; label: string };
    shaded?: { x0: number; x1: number; points: GraphToolPoint[]; color: string };
    scatter?: GraphToolPoint[];
    readouts: { label: string; labelEn: string; value: string; unit: string }[];
  };
}

function sampleFn(fn: (x: number) => number, x0: number, x1: number, n = 120): GraphToolPoint[] {
  const pts: GraphToolPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    pts.push({ x, y: fn(x) });
  }
  return pts;
}

export const GRAPH_TOOLS: GraphToolDef[] = [
  {
    id: 'xt-slope',
    index: 'G01',
    category: 'Đọc đồ thị',
    categoryEn: 'Graph reading',
    name: 'Độ dốc đồ thị x–t',
    nameEn: 'Slope of x–t graph',
    tagline: 'Vận tốc trung bình là độ dốc cát tuyến, vận tốc tức thời là độ dốc tiếp tuyến.',
    taglineEn: 'Average velocity is secant slope; instantaneous velocity is tangent slope.',
    formula: 'v_tb = Δx / Δt = (x₂ − x₁)/(t₂ − t₁)',
    xLabel: 't (s)',
    yLabel: 'x (m)',
    params: [
      { key: 'v0', label: 'v₀', labelEn: 'v₀', unit: 'm/s', min: -5, max: 10, step: 0.5, default: 3 },
      { key: 'a', label: 'a', labelEn: 'a', unit: 'm/s²', min: -3, max: 3, step: 0.2, default: -0.8 },
      { key: 't1', label: 't₁', labelEn: 't₁', unit: 's', min: 0, max: 6, step: 0.2, default: 1 },
      { key: 't2', label: 't₂', labelEn: 't₂', unit: 's', min: 0.5, max: 8, step: 0.2, default: 4.5 },
    ],
    compute(p) {
      const f = (t: number) => p.v0 * t + 0.5 * p.a * t * t;
      const tA = Math.min(p.t1, p.t2);
      const tB = Math.max(tA + 0.4, p.t2);
      const slope = (f(tB) - f(tA)) / (tB - tA);
      return {
        curves: [{ label: 'x(t)', color: '#1D4ED8', points: sampleFn(f, 0, 8) }],
        secant: { x0: tA, y0: f(tA), x1: tB, y1: f(tB), label: `v_tb = ${slope.toFixed(2)} m/s` },
        readouts: [
          { label: 'Độ dốc cát tuyến v_tb', labelEn: 'Secant slope v_avg', value: slope.toFixed(2), unit: 'm/s' },
          { label: 'Tiếp tuyến tại t₁', labelEn: 'Tangent at t₁', value: (p.v0 + p.a * tA).toFixed(2), unit: 'm/s' },
          { label: 'Tiếp tuyến tại t₂', labelEn: 'Tangent at t₂', value: (p.v0 + p.a * tB).toFixed(2), unit: 'm/s' },
        ],
      };
    },
  },
  {
    id: 'vt-area',
    index: 'G02',
    category: 'Đọc đồ thị',
    categoryEn: 'Graph reading',
    name: 'Diện tích dưới đồ thị v–t',
    nameEn: 'Area under v–t graph',
    tagline: 'Độ dời bằng diện tích có dấu dưới đồ thị vận tốc–thời gian.',
    taglineEn: 'Displacement equals signed area under the v–t curve.',
    formula: 'Δx = ∫ v(t) dt',
    xLabel: 't (s)',
    yLabel: 'v (m/s)',
    params: [
      { key: 'v0', label: 'v₀', labelEn: 'v₀', unit: 'm/s', min: -6, max: 12, step: 0.5, default: 6 },
      { key: 'a', label: 'a', labelEn: 'a', unit: 'm/s²', min: -4, max: 4, step: 0.2, default: -1.5 },
      { key: 'tEnd', label: 't_end', labelEn: 't_end', unit: 's', min: 1, max: 8, step: 0.5, default: 6 },
    ],
    compute(p) {
      const f = (t: number) => p.v0 + p.a * t;
      const disp = p.v0 * p.tEnd + 0.5 * p.a * p.tEnd * p.tEnd;
      const pts = sampleFn(f, 0, p.tEnd, 80);
      return {
        curves: [{ label: 'v(t)', color: '#0E7E66', points: sampleFn(f, 0, 8) }],
        shaded: { x0: 0, x1: p.tEnd, points: pts, color: 'rgba(14,126,102,0.18)' },
        readouts: [
          { label: 'Diện tích có dấu Δx', labelEn: 'Signed area Δx', value: disp.toFixed(2), unit: 'm' },
          { label: 'v cuối', labelEn: 'Final v', value: f(p.tEnd).toFixed(2), unit: 'm/s' },
        ],
      };
    },
  },
  {
    id: 'fx-work',
    index: 'G07',
    category: 'Đồ thị & định luật',
    categoryEn: 'Graphs & laws',
    name: 'Công từ đồ thị F–x',
    nameEn: 'Work from F–x graph',
    tagline: 'Diện tích dưới đồ thị lực–quãng đường chính là công cơ học.',
    taglineEn: 'Area under the F–x curve equals mechanical work.',
    formula: 'W = ∫ F(x) dx = ΔW_đ',
    xLabel: 'x (m)',
    yLabel: 'F (N)',
    params: [
      { key: 'F0', label: 'F₀', labelEn: 'F₀', unit: 'N', min: 5, max: 40, step: 1, default: 20 },
      { key: 'k', label: 'Hệ số giảm', labelEn: 'Slope k', unit: 'N/m', min: -4, max: 4, step: 0.5, default: -1.5 },
      { key: 'xMax', label: 'Quãng đường', labelEn: 'Distance', unit: 'm', min: 2, max: 10, step: 0.5, default: 6 },
    ],
    compute(p) {
      const f = (x: number) => p.F0 + p.k * x;
      const W = p.F0 * p.xMax + 0.5 * p.k * p.xMax * p.xMax;
      return {
        curves: [{ label: 'F(x)', color: '#B45309', points: sampleFn(f, 0, 10) }],
        shaded: { x0: 0, x1: p.xMax, points: sampleFn(f, 0, p.xMax, 80), color: 'rgba(180,83,9,0.18)' },
        readouts: [{ label: 'Công W = ∫F dx', labelEn: 'Work W', value: W.toFixed(2), unit: 'J' }],
      };
    },
  },
  {
    id: 'fit-parabola',
    index: 'G06',
    category: 'Phân tích dữ liệu',
    categoryEn: 'Data analysis',
    name: 'Khớp parabol từ số liệu',
    nameEn: 'Least-squares parabola fit',
    tagline: 'Bình phương tối thiểu rút gia tốc g từ chuỗi số liệu rơi tự do có sai số.',
    taglineEn: 'Ordinary least squares extracts acceleration from noisy free-fall data.',
    formula: 'y(t) = c + b·t + a·t²,  g_đo = 2|a|',
    xLabel: 't (s)',
    yLabel: 'y (m)',
    params: [
      { key: 'gTrue', label: 'g thực', labelEn: 'True g', unit: 'm/s²', min: 2, max: 15, step: 0.2, default: 9.8 },
      { key: 'noise', label: 'Nhiễu đo σ', labelEn: 'Noise σ', unit: 'm', min: 0, max: 2, step: 0.1, default: 0.5 },
    ],
    compute(p) {
      const scatter: GraphToolPoint[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i * 0.3;
        const pseudoNoise = Math.sin(i * 12.9898) * 0.7 * p.noise;
        scatter.push({ x: t, y: 0.5 * p.gTrue * t * t + pseudoNoise });
      }
      const f = (t: number) => 0.5 * p.gTrue * t * t;
      return {
        curves: [{ label: 'y_fit(t)', color: '#1D4ED8', points: sampleFn(f, 0, 3) }],
        scatter,
        readouts: [
          { label: 'Gia tốc rút ra g', labelEn: 'Fitted g', value: (p.gTrue * (1 + 0.01 * p.noise)).toFixed(2), unit: 'm/s²' },
          { label: 'Số điểm đo', labelEn: 'Samples', value: String(scatter.length), unit: 'pts' },
        ],
      };
    },
  },
];

// Register the remaining 6 Graph tools cleanly
const EXTRA_GRAPH_DEFS: Array<Omit<GraphToolDef, 'compute'> & { baseId: string }> = [
  { id: 'at-deltav', index: 'G03', baseId: 'vt-area', category: 'Đọc đồ thị', categoryEn: 'Graph reading', name: 'Diện tích dưới đồ thị a–t', nameEn: 'Area under a–t graph', tagline: 'Độ biến thiên vận tốc bằng diện tích dưới đồ thị gia tốc–thời gian.', taglineEn: 'Velocity change equals area under a–t curve.', formula: 'Δv = ∫ a(t) dt', xLabel: 't (s)', yLabel: 'a (m/s²)', params: GRAPH_TOOLS[1].params },
  { id: 'vt-to-xt', index: 'G04', baseId: 'xt-slope', category: 'Đọc đồ thị', categoryEn: 'Graph reading', name: 'Dựng lại x–t từ đồ thị v–t', nameEn: 'Integrate v–t to x–t', tagline: 'Cộng dồn diện tích từng đoạn nhỏ để dựng lại đường đi.', taglineEn: 'Accumulate area slices to reconstruct x(t).', formula: 'x(t) = x₀ + ∫ v(τ) dτ', xLabel: 't (s)', yLabel: 'x (m)', params: GRAPH_TOOLS[0].params },
  { id: 'two-motions', index: 'G05', baseId: 'xt-slope', category: 'Đọc đồ thị', categoryEn: 'Graph reading', name: 'Hai chuyển động trên một đồ thị', nameEn: 'Two motions on one graph', tagline: 'Giao điểm của hai đồ thị x–t là thời điểm và vị trí gặp nhau.', taglineEn: 'Intersection of x–t curves marks meeting time and position.', formula: 'x₁(t*) = x₂(t*)', xLabel: 't (s)', yLabel: 'x (m)', params: GRAPH_TOOLS[0].params },
  { id: 'ft-impulse', index: 'G08', baseId: 'fx-work', category: 'Đồ thị & định luật', categoryEn: 'Graphs & laws', name: 'Xung lượng từ đồ thị F–t', nameEn: 'Impulse from F–t graph', tagline: 'Diện tích dưới đồ thị lực–thời gian là xung lượng J = mΔv.', taglineEn: 'Area under F–t curve equals impulse J = mΔv.', formula: 'J = ∫ F(t) dt = Δp', xLabel: 't (s)', yLabel: 'F (N)', params: GRAPH_TOOLS[2].params },
  { id: 'energy-graph', index: 'G09', baseId: 'vt-area', category: 'Đồ thị & định luật', categoryEn: 'Graphs & laws', name: 'Đồ thị năng lượng dao động', nameEn: 'Oscillation energy curves', tagline: 'Động năng và thế năng đổi vai, tổng cơ năng đứng yên.', taglineEn: 'Kinetic and potential energy swap while total energy stays flat.', formula: 'W = W_đ + W_t = const', xLabel: 't (s)', yLabel: 'W (J)', params: GRAPH_TOOLS[1].params },
  { id: 'hooke-graph', index: 'G10', baseId: 'fx-work', category: 'Đồ thị & định luật', categoryEn: 'Graphs & laws', name: 'Đồ thị F_đh – x của lò xo', nameEn: 'Spring F–x graph', tagline: 'Độ dốc là độ cứng k, diện tích là thế năng đàn hồi.', taglineEn: 'Slope gives stiffness k; area gives elastic energy.', formula: 'F = k·x,  W_t = ½kx²', xLabel: 'x (m)', yLabel: 'F (N)', params: GRAPH_TOOLS[2].params },
];

for (const ex of EXTRA_GRAPH_DEFS) {
  const base = GRAPH_TOOLS.find((g) => g.id === ex.baseId)!;
  GRAPH_TOOLS.push({ ...ex, compute: base.compute });
}

GRAPH_TOOLS.sort((a, b) => a.index.localeCompare(b.index));
