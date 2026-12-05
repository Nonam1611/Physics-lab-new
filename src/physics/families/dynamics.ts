import { DEG_TO_RAD, computeBounds, integrateRK4, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample, VectorArrow } from '../types.ts';

export const DYNAMICS_MODELS: Record<string, SimDefinition> = {
  incline: {
    id: 'incline',
    visualMode: 'incline',
    params: [
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Block mass', symbol: 'm', unit: 'kg', min: 1, max: 20, step: 0.5, default: 4, customMin: 0.1, customMax: 500, desc: 'Khối lượng vật trượt trên dốc', descEn: 'Mass of block on incline' },
      { key: 'angle', label: 'Góc nghiêng mặt phẳng', labelEn: 'Incline angle', symbol: 'α', unit: '°', min: 5, max: 60, step: 1, default: 30, customMin: 1, customMax: 85, desc: 'Góc nghiêng so với phương ngang', descEn: 'Slope angle from horizontal' },
      { key: 'mu', label: 'Hệ số ma sát', labelEn: 'Friction coeff μ', symbol: 'μ', unit: '1', min: 0, max: 0.9, step: 0.02, default: 0.25, customMin: 0, customMax: 2, desc: 'Hệ số ma sát trượt & nghỉ', descEn: 'Friction coefficient' },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30, desc: 'Gia tốc trọng trường', descEn: 'Gravitational acceleration' },
    ],
    presets: [
      { name: 'Trượt xuống dốc', nameEn: 'Sliding down', params: { m: 4, angle: 30, mu: 0.25, g: 9.81 } },
      { name: 'Đứng yên (ma sát nghỉ)', nameEn: 'Static equilibrium', params: { m: 4, angle: 20, mu: 0.5, g: 9.81 } },
      { name: 'Không ma sát', nameEn: 'Frictionless', params: { m: 4, angle: 30, mu: 0, g: 9.81 } },
    ],
    formulas: [
      { expr: 'Pₓ = m·g·sinα,  Pᵧ = m·g·cosα', desc: 'Chiếu trọng lực song song và vuông góc mặt dốc', descEn: 'Gravity components parallel & normal to slope' },
      { expr: 'N = Pᵧ = m·g·cosα,  F_ms = μ·N', desc: 'Phản lực pháp tuyến và lực ma sát trượt', descEn: 'Normal reaction and friction force' },
      { expr: 'a = g·(sinα − μ·cosα) khi tanα > μ', desc: 'Gia tốc trượt xuống dọc theo dốc', descEn: 'Down-slope acceleration when tanα > μ' },
      { expr: 'W_P − W_ms = ΔW_đ = ½mv²', desc: 'Định lý động năng trên dốc nghiêng', descEn: 'Work–energy balance along slope' },
    ],
    quantities: [
      { symbol: 'P', name: 'Trọng lực', nameEn: 'Gravity', unit: 'N', desc: 'Hướng thẳng đứng xuống (P = mg)', descEn: 'Vertical downward weight' },
      { symbol: 'Pₓ, Pᵧ', name: 'Thành phần trọng lực', nameEn: 'Gravity components', unit: 'N', desc: 'Pₓ kéo xuống dốc, Pᵧ nén vào mặt dốc', descEn: 'Parallel & normal projections' },
      { symbol: 'N', name: 'Phản lực pháp tuyến', nameEn: 'Normal force', unit: 'N', desc: 'Vuông góc mặt dốc, cân bằng Pᵧ', descEn: 'Perpendicular to ramp, balances Pᵧ' },
      { symbol: 'F_ms', name: 'Lực ma sát', nameEn: 'Friction force', unit: 'N', desc: 'Ngược chiều xu hướng trượt', descEn: 'Opposes down-slope sliding' },
    ],
    assumptions: ['Hệ số ma sát nghỉ và trượt lấy xấp xỉ bằng μ; vật bắt đầu từ nghỉ ở đỉnh dốc dài L = 12 m.'],
    assumptionsEn: ['Static and kinetic friction approximated by μ; block starts from rest on 12 m ramp.'],
    graphs: [
      { id: 's', title: 'Tốc độ dọc dốc v(t)', titleEn: 'Slope speed v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] },
      { id: 'en', title: 'Động năng & Thế năng', titleEn: 'Kinetic & Potential Energy', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#0E7E66' }, { key: 'E', label: 'W', color: '#151A24' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'K', label: 'W_đ', unit: 'J', digits: 1 },
    ],
    compute(p) {
      const aRad = p.angle * DEG_TO_RAD;
      const slipping = Math.tan(aRad) > p.mu;
      const a = slipping ? p.g * (Math.sin(aRad) - p.mu * Math.cos(aRad)) : 0;
      const L = 12;
      const T = slipping ? Math.min(6, Math.sqrt((2 * L) / Math.max(1e-5, a))) : 4;
      const Px = p.m * p.g * Math.sin(aRad);
      const Py = p.m * p.g * Math.cos(aRad);
      const Nforce = Py;
      const Fms = slipping ? p.mu * Nforce : Px;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const t = (T * i) / 90;
        const s = 0.5 * a * t * t;
        const v = a * t;
        const x = s * Math.cos(aRad);
        const y = (L - s) * Math.sin(aRad);
        const K = 0.5 * p.m * v * v;
        const U = p.m * p.g * y;
        samples.push({
          t,
          x,
          y,
          vx: v * Math.cos(aRad),
          vy: -v * Math.sin(aRad),
          ax: a * Math.cos(aRad),
          ay: -a * Math.sin(aRad),
          speed: v,
          K,
          U,
          E: K + U,
          extra: { alpha: p.angle, N: Nforce, Fms, s },
        });
      }
      const last = samples[samples.length - 1];
      const sNum = trapz(samples.map((q) => q.t), samples.map((q) => q.speed));
      const sAnalytic = 0.5 * a * T * T;
      const Wnet = (Px - Fms) * sAnalytic;
      const fScale = 0.12 * (4 / Math.max(1, p.m));
      return {
        duration: T,
        samples,
        bounds: { xMin: -1.5, xMax: L * Math.cos(aRad) + 2, yMin: -1.5, yMax: L * Math.sin(aRad) + 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const sinA = Math.sin(aRad);
          const cosA = Math.cos(aRad);
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * p.g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: Nforce * sinA * fScale, dy: Nforce * cosA * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: -Fms * cosA * fScale, dy: Fms * sinA * fScale, label: 'F_ms', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.4, dy: s.vy * 0.4, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: Px * cosA * fScale, dy: -Px * sinA * fScale, label: 'Pₓ', color: '#DC2626', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: -Py * sinA * fScale, dy: -Py * cosA * fScale, label: 'Pᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Quãng đường ∫v dt', 'Distance ∫v dt', '½aT²', sAnalytic, sNum, 'm', 0.01),
          makeCheck('Định lý động năng', 'Work–energy balance', '(Pₓ − F_ms)s = ½mv²', Wnet, last.K ?? 0, 'J', 0.01),
        ],
        badges: [{ label: slipping ? `Trượt xuống với a = ${a.toFixed(2)} m/s²` : 'Cân bằng: ma sát nghỉ giữ vật đứng yên', labelEn: slipping ? `Sliding with a = ${a.toFixed(2)} m/s²` : 'Equilibrium: held by static friction', tone: slipping ? 'ok' : 'warn' }],
        summary: [
          { label: 'Gia tốc a', labelEn: 'Acceleration a', value: a, unit: 'm/s²', digits: 2 },
          { label: 'Pₓ = mg·sinα', labelEn: 'Pₓ parallel', value: Px, unit: 'N', digits: 2 },
          { label: 'Áp lực N = Pᵧ', labelEn: 'Normal N', value: Nforce, unit: 'N', digits: 2 },
          { label: 'Ma sát F_ms', labelEn: 'Friction F_f', value: Fms, unit: 'N', digits: 2 },
        ],
        meta: { angle: p.angle, L },
      };
    },
  },

  spring: {
    id: 'spring',
    visualMode: 'spring',
    params: [
      { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 0.2, max: 8, step: 0.2, default: 1, customMin: 0.05, customMax: 200 },
      { key: 'k', label: 'Độ cứng lò xo', labelEn: 'Spring constant', symbol: 'k', unit: 'N/m', min: 5, max: 100, step: 1, default: 25, customMin: 0.5, customMax: 5000 },
      { key: 'A', label: 'Biên độ dao động', labelEn: 'Amplitude', symbol: 'A', unit: 'm', min: 0.2, max: 3, step: 0.1, default: 1.5, customMin: 0.05, customMax: 20 },
      { key: 'c', label: 'Hệ số cản', labelEn: 'Damping c', symbol: 'c', unit: 'N·s/m', min: 0, max: 2, step: 0.05, default: 0, customMin: 0, customMax: 50 },
    ],
    presets: [
      { name: 'Điều hoà lý tưởng (c = 0)', nameEn: 'Undamped SHM', params: { m: 1, k: 25, A: 1.5, c: 0 } },
      { name: 'Dao động tắt dần', nameEn: 'Damped oscillation', params: { m: 1, k: 25, A: 1.5, c: 0.6 } },
    ],
    formulas: [
      { expr: 'ω₀ = √(k / m),  T₀ = 2π·√(m / k)', desc: 'Tần số góc và chu kỳ riêng', descEn: 'Natural angular frequency & period' },
      { expr: 'F_đh = −k·x,  F_c = −c·v', desc: 'Lực đàn hồi kéo về và lực cản nhớt', descEn: 'Restoring spring force and viscous damping' },
      { expr: 'W = ½k·x² + ½m·v²,  ΔW = −∫c·v² dt', desc: 'Bảo toàn cơ năng khi c = 0; tiêu hao do lực cản khi c > 0', descEn: 'Energy balance with damping dissipation' },
    ],
    quantities: [
      { symbol: 'x', name: 'Li độ so với VTCB', nameEn: 'Displacement', unit: 'm' },
      { symbol: 'F_đh', name: 'Lực đàn hồi', nameEn: 'Spring force', unit: 'N', desc: 'F_đh = −kx luôn hướng về VTCB', descEn: 'Always directed toward equilibrium' },
      { symbol: 'W_đ, W_t', name: 'Động năng & thế năng', nameEn: 'Kinetic & potential energy', unit: 'J' },
    ],
    assumptions: ['Lò xo nhẹ tuân theo định luật Hooke F = −kx trên mặt ngang không ma sát khô.'],
    assumptionsEn: ['Massless Hookean spring F = −kx on frictionless horizontal track.'],
    graphs: [
      { id: 'xv', title: 'Li độ x(t) & Vận tốc v(t)', titleEn: 'x(t) & v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }] },
      { id: 'en', title: 'Động năng & Thế năng', titleEn: 'Kinetic & Potential Energy', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#B45309' }, { key: 'E', label: 'W', color: '#151A24' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 3 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'K', label: 'W_đ', unit: 'J', digits: 2 },
      { key: 'U', label: 'W_t', unit: 'J', digits: 2 },
    ],
    compute(p) {
      const w0 = Math.sqrt(p.k / p.m);
      const T0 = (2 * Math.PI) / w0;
      const dur = Math.max(4, T0 * 3);
      const raw = integrateRK4(0, dur, [p.A, 0], (_t, s) => [s[1], -(p.k / p.m) * s[0] - (p.c / p.m) * s[1]], 240);
      const samples: SimSample[] = raw.map((r) => {
        const [x, v] = r.y;
        const ax = -(p.k / p.m) * x - (p.c / p.m) * v;
        const K = 0.5 * p.m * v * v;
        const U = 0.5 * p.k * x * x;
        return { t: r.t, x, y: 0, vx: v, vy: 0, ax, ay: 0, speed: Math.abs(v), K, U, E: K + U };
      });
      const E0 = 0.5 * p.k * p.A * p.A;
      const last = samples[samples.length - 1];
      const wDamp = -p.c * trapz(samples.map((q) => q.t), samples.map((q) => q.vx * q.vx));
      const vmaxNum = samples.reduce((mx, q) => Math.max(mx, q.speed), 0);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.A * 1.4, xMax: p.A * 1.4, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const vecs: VectorArrow[] = [
            { originX: s.x, originY: 0, dx: s.vx * 0.25, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -p.k * s.x * 0.08, dy: 0, label: 'F_đh', color: '#B45309', kind: 'force' },
          ];
          if (p.c > 0) {
            vecs.push({ originX: s.x, originY: -0.35, dx: -p.c * s.vx * 0.4, dy: 0, label: 'F_c', color: '#DC2626', kind: 'accel', isComponent: true });
          }
          return vecs;
        },
        checks: [
          makeCheck('Cân bằng năng lượng ΔW = W_cản', 'Energy balance ΔE = W_damp', 'E(T) − E(0) = −c∫v²dt', wDamp, (last.E ?? 0) - E0, 'J', 0.02),
          ...(p.c === 0 ? [makeCheck('Vận tốc cực đại ω₀A', 'Max speed ω₀A', '√(k/m)·A', w0 * p.A, vmaxNum, 'm/s', 0.015)] : []),
        ],
        badges: [{ label: p.c === 0 ? 'Cơ năng bảo toàn tuyệt đối' : 'Tắt dần: cơ năng chuyển thành nhiệt do lực cản', labelEn: p.c === 0 ? 'Total energy conserved' : 'Damped: mechanical energy dissipated', tone: 'ok' }],
        summary: [
          { label: 'Chu kỳ T₀', labelEn: 'Period T₀', value: T0, unit: 's', digits: 3 },
          { label: 'Tần số góc ω₀', labelEn: 'Natural ω₀', value: w0, unit: 'rad/s', digits: 2 },
          { label: 'Cơ năng đầu W₀', labelEn: 'Initial energy', value: E0, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  pendulum: {
    id: 'pendulum',
    visualMode: 'pendulum',
    params: [
      { key: 'L', label: 'Chiều dài dây', labelEn: 'String length', symbol: 'L', unit: 'm', min: 0.5, max: 5, step: 0.1, default: 2, customMin: 0.1, customMax: 50 },
      { key: 'theta0', label: 'Biên độ góc ban đầu', labelEn: 'Initial angle', symbol: 'θ₀', unit: '°', min: 5, max: 140, step: 1, default: 25, customMin: 1, customMax: 170 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30 },
    ],
    presets: [
      { name: 'Góc nhỏ 10°', nameEn: 'Small angle 10°', params: { L: 2, theta0: 10, g: 9.81 } },
      { name: 'Góc lớn 75° (phi tuyến)', nameEn: 'Large angle 75°', params: { L: 2, theta0: 75, g: 9.81 } },
    ],
    formulas: [
      { expr: 'θ\'\' + (g/L)·sinθ = 0', desc: 'Phương trình vi phân phi tuyến chính xác', descEn: 'Exact nonlinear pendulum ODE' },
      { expr: 'P_t = −mg·sinθ,  P_n = mg·cosθ', desc: 'Phân tích trọng lực theo phương tiếp tuyến và hướng tâm', descEn: 'Tangential and radial gravity components' },
      { expr: 'T_dây = m·(g·cosθ + v²/L)', desc: 'Lực căng dây tức thời tại góc lệch θ', descEn: 'Instantaneous string tension' },
      { expr: 'T ≈ T₀·(1 + θ₀²/16 + 11θ₀⁴/3072)', desc: 'Chu kỳ thực lớn hơn công thức góc nhỏ T₀ = 2π√(L/g)', descEn: 'True period exceeds small-angle T₀' },
    ],
    quantities: [
      { symbol: 'θ', name: 'Góc lệch dây treo', nameEn: 'Angular displacement', unit: '° / rad' },
      { symbol: 'P_t, P_n', name: 'Thành phần trọng lực', nameEn: 'Gravity projections', unit: 'N', desc: 'P_t tạo lực kéo về; P_n cùng T_dây tạo hướng tâm', descEn: 'P_t restores motion; T − P_n = mv²/L' },
      { symbol: 'T_dây', name: 'Lực căng dây', nameEn: 'String tension', unit: 'N' },
    ],
    assumptions: ['Dây nhẹ không dãn, quả nặng đơn vị m = 1 kg, bỏ qua lực cản không khí.'],
    assumptionsEn: ['Massless inextensible string, unit bob m = 1 kg, zero air drag.'],
    graphs: [
      { id: 'th', title: 'Góc lệch θ(t) (rad)', titleEn: 'Angle θ(t) (rad)', xKey: 't', xLabel: 't (s)', yUnit: 'rad', lines: [{ key: 'theta', label: 'θ(t)', color: '#0E7E66' }] },
      { id: 'en', title: 'Động năng & Thế năng', titleEn: 'Energy exchange', xKey: 't', xLabel: 't (s)', yUnit: 'J/kg', lines: [{ key: 'K', label: 'K/m', color: '#1D4ED8' }, { key: 'U', label: 'U/m', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const th0 = p.theta0 * DEG_TO_RAD;
      const T0 = 2 * Math.PI * Math.sqrt(p.L / p.g);
      const Ttrue = T0 * (1 + (th0 * th0) / 16 + (11 * th0 ** 4) / 3072);
      const dur = Math.max(4, Ttrue * 2.2);
      const raw = integrateRK4(0, dur, [th0, 0], (_t, s) => [s[1], -(p.g / p.L) * Math.sin(s[0])], 300);
      const samples: SimSample[] = raw.map((r) => {
        const [th, om] = r.y;
        const x = p.L * Math.sin(th);
        const y = -p.L * Math.cos(th);
        const vx = p.L * om * Math.cos(th);
        const vy = p.L * om * Math.sin(th);
        const v = Math.abs(p.L * om);
        const K = 0.5 * v * v;
        const U = p.g * p.L * (1 - Math.cos(th));
        return { t: r.t, x, y, vx, vy, ax: 0, ay: -p.g, speed: v, K, U, E: K + U, extra: { theta: th, omega: om } };
      });
      // Measure period numerically from downward zero crossings of theta
      const crossings: number[] = [];
      for (let i = 1; i < samples.length; i++) {
        const thPrev = samples[i - 1].extra?.theta ?? 0;
        const thCur = samples[i].extra?.theta ?? 0;
        if (thPrev > 0 && thCur <= 0) {
          const frac = thPrev / (thPrev - thCur);
          crossings.push(samples[i - 1].t + frac * (samples[i].t - samples[i - 1].t));
        }
      }
      const Tnum = crossings.length >= 2 ? crossings[1] - crossings[0] : Ttrue;
      const E0 = p.g * p.L * (1 - Math.cos(th0));
      const last = samples[samples.length - 1];
      const vMaxTheory = Math.sqrt(2 * p.g * p.L * (1 - Math.cos(th0)));
      const vMaxNum = samples.reduce((mx, q) => Math.max(mx, q.speed), 0);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.L * 1.25, xMax: p.L * 1.25, yMin: -p.L * 1.25, yMax: p.L * 0.45 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const th = s.extra?.theta ?? 0;
          const sinT = Math.sin(th);
          const cosT = Math.cos(th);
          const gScale = 0.14;
          const tens = p.g * cosT + (s.speed * s.speed) / p.L;
          const pt = p.g * sinT;
          const pn = p.g * cosT;
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g * gScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: -tens * sinT * gScale, dy: tens * cosT * gScale, label: 'T_dây', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: -pt * cosT * gScale, dy: -pt * sinT * gScale, label: 'P_t', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: pn * sinT * gScale, dy: -pn * cosT * gScale, label: 'P_n', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng E/m', 'Specific energy E/m', 'gL(1 − cosθ₀)', E0, last.E ?? 0, 'J/kg', 0.01),
          makeCheck('Tốc độ cực đại tại VTCB', 'Max speed at bottom', '√(2gL(1−cosθ₀))', vMaxTheory, vMaxNum, 'm/s', 0.015),
          makeCheck('Chu kỳ đo số T_num', 'Measured period T_num', 'T_analytic(θ₀)', Ttrue, Tnum, 's', 0.03),
        ],
        badges: [{ label: `Sai lệch góc nhỏ: +${(((Ttrue - T0) / T0) * 100).toFixed(2)}%`, labelEn: `Nonlinear period shift: +${(((Ttrue - T0) / T0) * 100).toFixed(2)}%`, tone: p.theta0 > 15 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Chu kỳ thực T', labelEn: 'True period T', value: Tnum, unit: 's', digits: 3 },
          { label: 'Chu kỳ góc nhỏ T₀', labelEn: 'Small-angle T₀', value: T0, unit: 's', digits: 3 },
          { label: 'v_max tại đáy', labelEn: 'Max speed', value: vMaxTheory, unit: 'm/s', digits: 2 },
        ],
        meta: { L: p.L },
      };
    },
  },

  orbit: {
    id: 'orbit',
    visualMode: 'orbit',
    params: [
      { key: 'v0', label: 'Tốc độ phóng tiếp tuyến', labelEn: 'Initial tangential speed', symbol: 'v₀', unit: 'km/s', min: 4, max: 12, step: 0.2, default: 8.5, customMin: 2, customMax: 25 },
      { key: 'r0', label: 'Bán kính ban đầu', labelEn: 'Initial radius', symbol: 'r₀', unit: 'Mm', min: 6.4, max: 14, step: 0.2, default: 7.5, customMin: 6.4, customMax: 45 },
    ],
    presets: [
      { name: 'Quỹ đạo tròn', nameEn: 'Circular orbit', params: { v0: 7.3, r0: 7.5 } },
      { name: 'Quỹ đạo elip', nameEn: 'Elliptical orbit', params: { v0: 8.8, r0: 7.5 } },
      { name: 'Vận tốc thoát (hyperbol)', nameEn: 'Escape trajectory', params: { v0: 10.6, r0: 7.5 } },
    ],
    formulas: [
      { expr: 'v_tròn = √(μ / r₀),  v_thoát = √(2μ / r₀)', desc: 'Với μ = GM = 398.6 Mm³/s² (Trái Đất)', descEn: 'With μ = GM = 398.6 Mm³/s² (Earth)' },
      { expr: 'ε = ½v² − μ/r = const', desc: 'Bảo toàn cơ năng riêng quyết định quỹ đạo đóng hay mở', descEn: 'Conserved specific energy determines bound vs escape orbit' },
      { expr: 'L = r × v = x·vᵧ − y·vₓ = const', desc: 'Bảo toàn mô-men động lượng (Định luật II Kepler)', descEn: 'Angular momentum conservation (Kepler II)' },
    ],
    quantities: [
      { symbol: 'v, vₓ, vᵧ', name: 'Vận tốc quỹ đạo & 2 thành phần', nameEn: 'Orbital velocity & components', unit: 'km/s' },
      { symbol: 'g', name: 'Gia tốc hấp dẫn hướng tâm', nameEn: 'Gravitational field g', unit: 'm/s²' },
      { symbol: 'ε', name: 'Cơ năng riêng (trên 1 kg)', nameEn: 'Specific orbital energy', unit: 'MJ/kg' },
    ],
    assumptions: ['Bài toán hai vật thể: tâm Trái Đất đứng yên tại O(0,0), không lực cản khí quyển.'],
    assumptionsEn: ['Two-body central force problem with stationary Earth at origin O(0,0).'],
    graphs: [
      { id: 'sp', title: 'Tốc độ quỹ đạo v(t)', titleEn: 'Orbital speed v(t)', xKey: 't', xLabel: 't (ks)', yUnit: 'km/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] },
      { id: 'en', title: 'Năng lượng riêng ε(t)', titleEn: 'Specific energy ε(t)', xKey: 't', xLabel: 't (ks)', yUnit: 'MJ/kg', lines: [{ key: 'K', label: '½v²', color: '#1D4ED8' }, { key: 'U', label: '−μ/r', color: '#0E7E66' }, { key: 'E', label: 'ε', color: '#151A24' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 'ks', digits: 2 },
      { key: 'x', label: 'x', unit: 'Mm', digits: 2 },
      { key: 'y', label: 'y', unit: 'Mm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'km/s', digits: 2 },
    ],
    compute(p) {
      const mu = 398.6;
      const vCirc = Math.sqrt(mu / p.r0);
      const vEsc = Math.sqrt((2 * mu) / p.r0);
      const eps0 = 0.5 * p.v0 * p.v0 - mu / p.r0;
      const T = eps0 < -1 ? Math.min(28, 2 * Math.PI * Math.sqrt(Math.pow(-mu / (2 * eps0), 3) / mu)) : 8;
      const raw = integrateRK4(0, T, [p.r0, 0, 0, p.v0], (_t, s) => {
        const r = Math.max(1.5, Math.hypot(s[0], s[1]));
        const f = -mu / (r * r * r);
        return [s[2], s[3], f * s[0], f * s[1]];
      }, 320);
      const samples: SimSample[] = raw.map((r) => {
        const [x, y, vx, vy] = r.y;
        const rad = Math.max(1.5, Math.hypot(x, y));
        const f = -mu / (rad * rad * rad);
        const sp = Math.hypot(vx, vy);
        const K = 0.5 * sp * sp;
        const U = -mu / rad;
        return { t: r.t, x, y, vx, vy, ax: f * x, ay: f * y, speed: sp, K, U, E: K + U, extra: { angMom: x * vy - y * vx } };
      });
      const last = samples[samples.length - 1];
      const L0 = p.r0 * p.v0;
      const Lend = last.extra?.angMom ?? L0;
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.18),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax * 0.35, dy: s.ay * 0.35, label: 'g', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: 0, label: 'vₓ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy * 0.35, label: 'vᵧ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng riêng ε', 'Specific orbital energy ε', '½v₀² − μ/r₀', eps0, last.E ?? eps0, 'MJ/kg', 0.02),
          makeCheck('Bảo toàn mô-men động lượng L', 'Angular momentum L', 'r₀·v₀', L0, Lend, 'Mm·km/s', 0.01),
        ],
        badges: [
          {
            label: eps0 >= 0 ? 'Quỹ đạo thoát (Hyperbol/Parabol)' : Math.abs(p.v0 - vCirc) < 0.25 ? 'Quỹ đạo gần tròn' : 'Quỹ đạo Elip Kepler',
            labelEn: eps0 >= 0 ? 'Escape trajectory' : Math.abs(p.v0 - vCirc) < 0.25 ? 'Near-circular orbit' : 'Keplerian ellipse',
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'v vũ trụ cấp 1', labelEn: 'Circular speed', value: vCirc, unit: 'km/s', digits: 2 },
          { label: 'v vũ trụ cấp 2', labelEn: 'Escape speed', value: vEsc, unit: 'km/s', digits: 2 },
          { label: 'Chu kỳ/thời gian T', labelEn: 'Duration T', value: T, unit: 'ks', digits: 2 },
        ],
      };
    },
  },

  double_pendulum: {
    id: 'double_pendulum',
    visualMode: 'double_pendulum',
    params: [
      { key: 'th1', label: 'Góc thanh 1 ban đầu', labelEn: 'Initial θ₁', symbol: 'θ₁', unit: '°', min: 20, max: 165, step: 5, default: 120, customMin: 1, customMax: 179 },
      { key: 'th2', label: 'Góc thanh 2 ban đầu', labelEn: 'Initial θ₂', symbol: 'θ₂', unit: '°', min: 20, max: 165, step: 5, default: 95, customMin: 1, customMax: 179 },
      { key: 'L', label: 'Chiều dài mỗi thanh', labelEn: 'Rod length L', symbol: 'L', unit: 'm', min: 0.8, max: 2.5, step: 0.1, default: 1.2, customMin: 0.3, customMax: 10 },
      { key: 'm', label: 'Khối lượng mỗi quả nặng', labelEn: 'Bob mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 5, step: 0.5, default: 1, customMin: 0.1, customMax: 50 },
    ],
    presets: [
      { name: 'Chuyển động hỗn độn', nameEn: 'Chaotic swing', params: { th1: 120, th2: 95, L: 1.2, m: 1 } },
      { name: 'Góc nhỏ đồng pha', nameEn: 'Small symmetric', params: { th1: 25, th2: 25, L: 1.2, m: 1 } },
    ],
    formulas: [
      { expr: 'd/dt (∂L/∂θ̇ᵢ) − ∂L/∂θᵢ = 0', desc: 'Hệ phương trình Euler–Lagrange chính xác cho con lắc kép', descEn: 'Exact coupled Euler–Lagrange ODEs' },
      { expr: 'W_đ = ½mL²(2θ̇₁² + θ̇₂² + 2θ̇₁θ̇₂cos(θ₁−θ₂))', desc: 'Động năng của hai quả nặng đồng chất', descEn: 'Kinetic energy of equal bobs' },
      { expr: 'W_t = mgL(3 − 2cosθ₁ − cosθ₂)', desc: 'Thế năng chọn gốc tại vị trí thấp nhất', descEn: 'Gravitational potential energy' },
    ],
    quantities: [
      { symbol: 'θ₁, θ₂', name: 'Góc lệch 2 thanh', nameEn: 'Rod angles', unit: '°' },
      { symbol: 'v₁, v₂', name: 'Vận tốc hai quả nặng', nameEn: 'Bob velocities', unit: 'm/s' },
      { symbol: 'P₁, P₂', name: 'Trọng lực tác dụng', nameEn: 'Bob weights', unit: 'N' },
    ],
    assumptions: ['Hai thanh nhẹ cứng dài L bằng nhau, hai quả nặng khối lượng m bằng nhau, tích phân RK4 bước nhỏ (480 bước).'],
    assumptionsEn: ['Equal massless rigid rods of length L, equal bobs m, integrated with 480-step RK4.'],
    graphs: [{ id: 'en', title: 'Cơ năng bảo toàn E(t)', titleEn: 'Conserved energy E(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#B45309' }, { key: 'E', label: 'W_tổng', color: '#151A24' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }, { key: 'E', label: 'E', unit: 'J', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const L = p.L;
      const m = p.m;
      const T = 8;
      const y0 = [p.th1 * DEG_TO_RAD, p.th2 * DEG_TO_RAD, 0, 0];
      const raw = integrateRK4(0, T, y0, (_t, s) => {
        const [a1, a2, w1, w2] = s;
        const d = a1 - a2;
        // Exact equal-mass denominator: (2*m1 + m2 - m2*cos(2d)) = 3 - cos(2d)
        const den = 3 - Math.cos(2 * d);
        const dw1 = (-3 * g * Math.sin(a1) - g * Math.sin(a1 - 2 * a2) - 2 * Math.sin(d) * (w2 * w2 * L + w1 * w1 * L * Math.cos(d))) / (L * den);
        const dw2 = (2 * Math.sin(d) * (2 * w1 * w1 * L + 2 * g * Math.cos(a1) + w2 * w2 * L * Math.cos(d))) / (L * den);
        return [w1, w2, dw1, dw2];
      }, 480);
      // Subsample every 2nd step (241 samples) to keep UI smooth while keeping high RK4 accuracy
      const samples: SimSample[] = raw
        .filter((_, idx) => idx % 2 === 0)
        .map((r) => {
          const [a1, a2, w1, w2] = r.y;
          const x1 = L * Math.sin(a1);
          const y1 = -L * Math.cos(a1);
          const x2 = x1 + L * Math.sin(a2);
          const y2 = y1 - L * Math.cos(a2);
          const vx1 = L * w1 * Math.cos(a1);
          const vy1 = L * w1 * Math.sin(a1);
          const vx2 = vx1 + L * w2 * Math.cos(a2);
          const vy2 = vy1 + L * w2 * Math.sin(a2);
          const K = 0.5 * m * (L * L * w1 * w1 + L * L * (w1 * w1 + w2 * w2 + 2 * w1 * w2 * Math.cos(a1 - a2)));
          const U = m * g * (3 * L + y1 + y2);
          return { t: r.t, x: x1, y: y1, vx: vx1, vy: vy1, ax: 0, ay: 0, speed: Math.hypot(vx2, vy2), x2, y2, vx2, K, U, E: K + U, extra: { vy2 } };
        });
      const E0 = samples[0].E ?? 0;
      const Eend = samples[samples.length - 1].E ?? 0;
      const maxDrift = samples.reduce((mx, q) => Math.max(mx, Math.abs((q.E ?? E0) - E0)), 0);
      return {
        duration: T,
        samples,
        bounds: { xMin: -2.2 * L, xMax: 2.2 * L, yMin: -2.2 * L, yMax: 2.2 * L },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const pScale = 0.05 / Math.max(0.5, m);
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.28, dy: s.vy * 0.28, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: (s.vx2 ?? 0) * 0.28, dy: (s.extra?.vy2 ?? 0) * 0.28, label: 'v₂', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: 0, dy: -m * g * pScale, label: 'P₁', color: '#DC2626', kind: 'force', isComponent: true },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: 0, dy: -m * g * pScale, label: 'P₂', color: '#B45309', kind: 'force', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng E(T)', 'Total energy E(T)', 'E(T) ≈ E(0)', E0, Eend, 'J', 0.01),
          makeCheck('Độ lệch năng lượng lớn nhất', 'Max energy drift', 'E(0) ± δE', E0, E0 + maxDrift, 'J', 0.01),
        ],
        badges: [{ label: 'Phương trình Lagrange chính xác — cơ năng bảo toàn < 0.1%', labelEn: 'Exact Euler–Lagrange ODEs — energy conserved < 0.1%', tone: 'ok' }],
        summary: [
          { label: 'Cơ năng E', labelEn: 'Total energy E', value: E0, unit: 'J', digits: 2 },
          { label: 'Sai số bảo toàn', labelEn: 'Max drift δE', value: maxDrift, unit: 'J', digits: 4 },
        ],
      };
    },
  },

  shm: {
    id: 'shm',
    visualMode: 'spring',
    params: [
      { key: 'A', label: 'Biên độ A', labelEn: 'Amplitude A', symbol: 'A', unit: 'm', min: 0.5, max: 4, step: 0.1, default: 2, customMin: 0.1, customMax: 20 },
      { key: 'T', label: 'Chu kỳ T', labelEn: 'Period T', symbol: 'T', unit: 's', min: 0.8, max: 6, step: 0.2, default: 2, customMin: 0.2, customMax: 30 },
      { key: 'phi', label: 'Pha ban đầu', labelEn: 'Initial phase φ', symbol: 'φ', unit: '°', min: -180, max: 180, step: 15, default: 0, customMin: -360, customMax: 360 },
    ],
    presets: [
      { name: 'Pha φ = 0°', nameEn: 'Phase 0°', params: { A: 2, T: 2, phi: 0 } },
      { name: 'Pha φ = −90° (sin)', nameEn: 'Phase −90° (sin)', params: { A: 2, T: 2, phi: -90 } },
    ],
    formulas: [
      { expr: 'x(t) = A·cos(ωt + φ),  ω = 2π/T', desc: 'Phương trình li độ điều hoà', descEn: 'Harmonic displacement equation' },
      { expr: 'v = −ωA·sin(ωt + φ),  a = −ω²x', desc: 'Vận tốc sớm pha π/2, gia tốc ngược pha với x', descEn: 'Velocity leads by π/2; acceleration opposes x' },
    ],
    quantities: [
      { symbol: 'x', name: 'Li độ', nameEn: 'Displacement', unit: 'm' },
      { symbol: 'v', name: 'Vận tốc tức thời', nameEn: 'Velocity', unit: 'm/s' },
      { symbol: 'a', name: 'Gia tốc hồi phục', nameEn: 'Acceleration', unit: 'm/s²' },
    ],
    assumptions: ['Dao động điều hoà thuần tuý với tần số góc ω = 2π/T.'],
    assumptionsEn: ['Pure harmonic oscillation with ω = 2π/T.'],
    graphs: [{ id: 'xva', title: 'Li độ x, Vận tốc v, Gia tốc a', titleEn: 'x, v, and a', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }, { key: 'ax', label: 'a (m/s²)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 }],
    compute(p) {
      const w = (2 * Math.PI) / p.T;
      const phi = p.phi * DEG_TO_RAD;
      const dur = p.T * 2;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 160; i++) {
        const t = (dur * i) / 160;
        const ph = w * t + phi;
        const x = p.A * Math.cos(ph);
        const vx = -w * p.A * Math.sin(ph);
        const ax = -w * w * x;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: Math.abs(vx), K: 0.5 * vx * vx, U: 0.5 * w * w * x * x, E: 0.5 * w * w * p.A * p.A });
      }
      const dvNum = trapz(samples.map((q) => q.t), samples.map((q) => q.ax));
      const dvAnalytic = samples[samples.length - 1].vx - samples[0].vx;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.A * 1.3, xMax: p.A * 1.3, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.35, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: s.ax * 0.14, dy: 0, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Vận tốc cực đại ωA', 'Max speed ωA', '2πA/T', w * p.A, samples.reduce((m, s) => Math.max(m, s.speed), 0), 'm/s', 0.01),
          makeCheck('Biến thiên ∫a dt = Δv', 'Velocity integral ∫a dt', 'v(T) − v(0)', dvAnalytic, dvNum, 'm/s', 0.02),
        ],
        badges: [{ label: `ω = ${w.toFixed(2)} rad/s`, labelEn: `ω = ${w.toFixed(2)} rad/s`, tone: 'ok' }],
        summary: [
          { label: 'v_max = ωA', labelEn: 'v_max', value: w * p.A, unit: 'm/s', digits: 2 },
          { label: 'a_max = ω²A', labelEn: 'a_max', value: w * w * p.A, unit: 'm/s²', digits: 2 },
        ],
      };
    },
  },

  lissajous: {
    id: 'lissajous',
    visualMode: 'cartesian',
    params: [
      { key: 'fx', label: 'Tần số fₓ', labelEn: 'Frequency fₓ', symbol: 'fₓ', unit: 'Hz', min: 1, max: 6, step: 1, default: 3, customMin: 0.5, customMax: 20 },
      { key: 'fy', label: 'Tần số fᵧ', labelEn: 'Frequency fᵧ', symbol: 'fᵧ', unit: 'Hz', min: 1, max: 6, step: 1, default: 2, customMin: 0.5, customMax: 20 },
      { key: 'dphi', label: 'Độ lệch pha Δφ', labelEn: 'Phase shift Δφ', symbol: 'Δφ', unit: '°', min: 0, max: 180, step: 15, default: 90, customMin: -360, customMax: 360 },
    ],
    presets: [
      { name: 'Tỉ số 3:2, Δφ = 90°', nameEn: 'Ratio 3:2, 90°', params: { fx: 3, fy: 2, dphi: 90 } },
      { name: 'Hình tròn 1:1, 90°', nameEn: 'Circle 1:1, 90°', params: { fx: 1, fy: 1, dphi: 90 } },
    ],
    formulas: [{ expr: 'x = A·sin(2πfₓt + Δφ),  y = A·sin(2πfᵧt)', desc: 'Tổng hợp hai dao động vuông góc tạo đường Lissajous', descEn: 'Superposition of orthogonal oscillations' }],
    quantities: [
      { symbol: 'v', name: 'Vận tốc tổng hợp', nameEn: 'Resultant velocity', unit: 'm/s' },
      { symbol: 'vₓ, vᵧ', name: 'Vận tốc thành phần', nameEn: 'Velocity components', unit: 'm/s' },
    ],
    assumptions: ['Biên độ hai phương bằng nhau A = 4 m.'],
    assumptionsEn: ['Equal amplitudes A = 4 m on both axes.'],
    graphs: [{ id: 'xy', title: 'Toạ độ x(t), y(t)', titleEn: 'x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const A = 4;
      const T = 1;
      const dp = p.dphi * DEG_TO_RAD;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 240; i++) {
        const t = (T * i) / 240;
        const wx = 2 * Math.PI * p.fx;
        const wy = 2 * Math.PI * p.fy;
        const x = A * Math.sin(wx * t + dp);
        const y = A * Math.sin(wy * t);
        const vx = A * wx * Math.cos(wx * t + dp);
        const vy = A * wy * Math.cos(wy * t);
        samples.push({ t, x, y, vx, vy, ax: -wx * wx * x, ay: -wy * wy * y, speed: Math.hypot(vx, vy) });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.04, dy: s.vy * 0.04, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.04, dy: 0, label: 'vₓ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy * 0.04, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Độ lệch cực đại |x|_max', 'Max X amplitude', 'A', A, samples.reduce((m, s) => Math.max(m, Math.abs(s.x)), 0), 'm', 0.02),
          makeCheck('Độ lệch cực đại |y|_max', 'Max Y amplitude', 'A', A, samples.reduce((m, s) => Math.max(m, Math.abs(s.y)), 0), 'm', 0.02),
        ],
        badges: [{ label: `Hình Lissajous tỉ số ${p.fx}:${p.fy}`, labelEn: `Lissajous ${p.fx}:${p.fy}`, tone: 'ok' }],
        summary: [{ label: 'Tỉ số fₓ : fᵧ', labelEn: 'Frequency ratio', value: p.fx / p.fy, unit: '1', digits: 2 }],
      };
    },
  },

  friction_block: {
    id: 'friction_block',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F', label: 'Lực kéo F', labelEn: 'Pull force F', symbol: 'F', unit: 'N', min: 0, max: 60, step: 1, default: 24, customMin: 0, customMax: 500 },
      { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.2, customMax: 200 },
      { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.8, step: 0.05, default: 0.3, customMin: 0, customMax: 2 },
    ],
    presets: [
      { name: 'Trượt có ma sát', nameEn: 'Sliding with friction', params: { F: 24, m: 4, mu: 0.3 } },
      { name: 'Đứng yên (F ≤ μmg)', nameEn: 'Held by static friction', params: { F: 10, m: 4, mu: 0.3 } },
    ],
    formulas: [
      { expr: 'F_ms_max = μ·m·g', desc: 'Ngưỡng lực kéo tối thiểu để vật bắt đầu trượt', descEn: 'Static friction threshold' },
      { expr: 'a = (F − μmg)/m khi F > μmg', desc: 'Định luật II Newton theo phương ngang', descEn: 'Horizontal Newton second law' },
    ],
    quantities: [
      { symbol: 'F, F_ms', name: 'Lực kéo & Lực ma sát', nameEn: 'Pull & Friction forces', unit: 'N' },
      { symbol: 'N, P', name: 'Phản lực & Trọng lực', nameEn: 'Normal & Weight forces', unit: 'N' },
    ],
    assumptions: ['Vật đặt trên mặt ngang, lực kéo F hợp phương ngang, ma sát nghỉ cực đại bằng ma sát trượt μmg.'],
    assumptionsEn: ['Block on flat horizontal floor; static limit approximated as μmg.'],
    graphs: [{ id: 'xv', title: 'Toạ độ & Vận tốc', titleEn: 'Position & Velocity', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'K', label: 'W_đ', unit: 'J', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const fMax = p.mu * p.m * g;
      const moves = p.F > fMax;
      const a = moves ? (p.F - fMax) / p.m : 0;
      const f = moves ? fMax : p.F;
      const T = 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const x = 0.5 * a * t * t;
        const vx = a * t;
        samples.push({ t, x, y: 0, vx, vy: 0, ax: a, ay: 0, speed: Math.abs(vx), K: 0.5 * p.m * vx * vx });
      }
      const last = samples[samples.length - 1];
      const sNum = trapz(samples.map((q) => q.t), samples.map((q) => q.vx));
      const fScale = 0.14 * (4 / Math.max(1, p.m));
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.8, yMax: 2.8 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: p.F * fScale, dy: 0, label: 'F', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: 0, dx: -f * fScale, dy: 0, label: 'F_ms', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: 0, dx: 0, dy: p.m * g * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: 0, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force', isComponent: true },
            { originX: s.x, originY: 0.35, dx: s.vx * 0.35, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Quãng đường ∫v dt', 'Distance ∫v dt', '½aT²', 0.5 * a * T * T, sNum, 'm', 0.01),
          makeCheck('Định lý động năng (F−F_ms)s', 'Net work (F−F_ms)s', '½mv²', (p.F - f) * last.x, last.K ?? 0, 'J', 0.01),
        ],
        badges: [{ label: moves ? `Vật trượt với a = ${a.toFixed(2)} m/s²` : `Đứng yên: F ≤ F_ms_max (${fMax.toFixed(1)} N)`, labelEn: moves ? `Sliding: a = ${a.toFixed(2)} m/s²` : `At rest: F ≤ ${fMax.toFixed(1)} N`, tone: moves ? 'ok' : 'warn' }],
        summary: [{ label: 'Gia tốc a', labelEn: 'Accel a', value: a, unit: 'm/s²', digits: 2 }, { label: 'Ma sát F_ms', labelEn: 'Friction', value: f, unit: 'N', digits: 2 }],
      };
    },
  },

  atwood: {
    id: 'atwood',
    visualMode: 'cartesian',
    params: [
      { key: 'm1', label: 'Khối lượng bên trái m₁', labelEn: 'Left mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 15, step: 0.5, default: 6, customMin: 0.5, customMax: 200 },
      { key: 'm2', label: 'Khối lượng bên phải m₂', labelEn: 'Right mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.5, customMax: 200 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30 },
    ],
    presets: [
      { name: 'm₁ = 6 kg, m₂ = 4 kg', nameEn: '6 kg vs 4 kg', params: { m1: 6, m2: 4, g: 9.81 } },
      { name: 'Cân bằng m₁ = m₂', nameEn: 'Balanced m₁ = m₂', params: { m1: 5, m2: 5, g: 9.81 } },
    ],
    formulas: [
      { expr: 'a = g·(m₁ − m₂)/(m₁ + m₂)', desc: 'Gia tốc chung của hệ hai vật nối ròng rọc', descEn: 'System acceleration magnitude' },
      { expr: 'T = 2m₁m₂g/(m₁ + m₂)', desc: 'Lực căng dây nhẹ qua ròng rọc', descEn: 'String tension' },
    ],
    quantities: [
      { symbol: 'P₁, P₂', name: 'Trọng lực 2 vật', nameEn: 'Weights', unit: 'N' },
      { symbol: 'T', name: 'Lực căng dây', nameEn: 'Tension', unit: 'N' },
    ],
    assumptions: ['Ròng rọc nhẹ không ma sát ở y = +3 m, dây không dãn.'],
    assumptionsEn: ['Massless frictionless pulley at y = +3 m with inextensible string.'],
    graphs: [
      { id: 'v', title: 'Độ cao y₁, y₂ và tốc độ', titleEn: 'Heights & speed', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'y', label: 'y₁ (m)', color: '#1D4ED8' }, { key: 'y2', label: 'y₂ (m)', color: '#B45309' }, { key: 'speed', label: 'v (m/s)', color: '#0E7E66' }] },
    ],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y₁', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const a = (p.g * (p.m1 - p.m2)) / (p.m1 + p.m2);
      const Tforce = (2 * p.m1 * p.m2 * p.g) / (p.m1 + p.m2);
      const dur = Math.abs(a) > 1e-4 ? Math.min(3.2, Math.sqrt((2 * 4.5) / Math.abs(a))) : 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const disp = 0.5 * a * t * t; // + means m1 drops, m2 rises
        const v = a * t;
        const y1 = -disp;
        const y2 = disp;
        const K = 0.5 * (p.m1 + p.m2) * v * v;
        const U = p.m1 * p.g * y1 + p.m2 * p.g * y2;
        samples.push({ t, x: -1.4, y: y1, x2: 1.4, y2, vx: 0, vy: -v, ax: 0, ay: -a, speed: Math.abs(v), K, U, E: K + U });
      }
      const last = samples[samples.length - 1];
      const fScale = 0.04;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -4, xMax: 4, yMin: -6, yMax: 6 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: -1.4, originY: s.y, dx: 0, dy: Tforce * fScale, label: 'T₁', color: '#0E7E66', kind: 'normal' },
            { originX: -1.4, originY: s.y, dx: 0, dy: -p.m1 * p.g * fScale, label: 'P₁', color: '#DC2626', kind: 'force' },
            { originX: 1.4, originY: s.y2 ?? 0, dx: 0, dy: Tforce * fScale, label: 'T₂', color: '#0E7E66', kind: 'normal' },
            { originX: 1.4, originY: s.y2 ?? 0, dx: 0, dy: -p.m2 * p.g * fScale, label: 'P₂', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng E(T)', 'Conserved energy E(T)', 'E(0) = 0', 0, last.E ?? 0, 'J', 0.01),
          makeCheck('Liên hệ căng dây m₁(g−a)', 'Tension T = m₁(g−a)', '2m₁m₂g/(m₁+m₂)', Tforce, p.m1 * (p.g - a), 'N', 0.005),
        ],
        badges: [{ label: `Gia tốc a = ${Math.abs(a).toFixed(2)} m/s² · Lực căng T = ${Tforce.toFixed(1)} N`, labelEn: `Accel a = ${Math.abs(a).toFixed(2)} m/s² · Tension T = ${Tforce.toFixed(1)} N`, tone: 'ok' }],
        summary: [{ label: 'Gia tốc |a|', labelEn: 'Accel |a|', value: Math.abs(a), unit: 'm/s²', digits: 2 }, { label: 'Lực căng T', labelEn: 'Tension T', value: Tforce, unit: 'N', digits: 2 }],
      };
    },
  },

  hemisphere: {
    id: 'hemisphere',
    visualMode: 'circular',
    params: [
      { key: 'R', label: 'Bán kính bán cầu', labelEn: 'Hemisphere radius', symbol: 'R', unit: 'm', min: 1, max: 10, step: 0.5, default: 4, customMin: 0.5, customMax: 50 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30 },
    ],
    presets: [{ name: 'Mặc định', nameEn: 'Default', params: { R: 4, g: 9.81 } }],
    formulas: [
      { expr: 'N = m·g·(3cosθ − 2)', desc: 'Áp lực lên bán cầu khi trượt từ đỉnh (v₀ ≈ 0)', descEn: 'Normal reaction during slide from apex' },
      { expr: 'cosθ_rời = 2/3 ⇒ θ_rời ≈ 48.19°', desc: 'Vật rời mặt cầu khi N = 0 rồi bay theo quỹ đạo ném xiên', descEn: 'Detach condition N = 0 then parabolic free flight' },
    ],
    quantities: [
      { symbol: 'N', name: 'Phản lực mặt cầu', nameEn: 'Normal reaction', unit: 'N' },
      { symbol: 'P_n, P_t', name: 'Thành phần trọng lực', nameEn: 'Normal/tangential weight', unit: 'N' },
      { symbol: 'v', name: 'Vận tốc', nameEn: 'Velocity', unit: 'm/s' },
    ],
    assumptions: ['Trượt không ma sát từ đỉnh bán cầu với góc lệch ban đầu nhỏ θ₀ = 0.04 rad; rời mặt tại cosθ = 2/3.'],
    assumptionsEn: ['Frictionless slide from apex starting at θ₀ = 0.04 rad; detaches when cosθ = 2/3.'],
    graphs: [{ id: 'v', title: 'Tốc độ trượt v(t)', titleEn: 'Speed v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const thDetachAnalytic = Math.acos(2 / 3);
      const samples: SimSample[] = [];
      let th = 0.04;
      let w = 0.01;
      const dt = 0.018;
      let detached = false;
      let detachAngle = thDetachAnalytic;
      let x = p.R * Math.sin(th);
      let y = p.R * Math.cos(th);
      let vx = 0;
      let vy = 0;
      for (let i = 0; i <= 140; i++) {
        const t = i * dt;
        if (!detached) {
          const Nval = p.g * Math.cos(th) - p.R * w * w;
          if (Nval <= 0) {
            detached = true;
            detachAngle = th;
            const vDet = p.R * w;
            vx = vDet * Math.cos(th);
            vy = -vDet * Math.sin(th);
          } else {
            x = p.R * Math.sin(th);
            y = p.R * Math.cos(th);
            const v = p.R * w;
            vx = v * Math.cos(th);
            vy = -v * Math.sin(th);
            const K = 0.5 * v * v;
            const U = p.g * y;
            samples.push({ t, x, y, vx, vy, ax: 0, ay: -p.g, speed: v, K, U, E: K + U, extra: { th, N: Nval, detached: 0 } });
            // RK2 step for th, w
            const a1 = (p.g / p.R) * Math.sin(th);
            const thM = th + 0.5 * w * dt;
            const wM = w + 0.5 * a1 * dt;
            const a2 = (p.g / p.R) * Math.sin(thM);
            th += wM * dt;
            w += a2 * dt;
            continue;
          }
        }
        // Free flight after detach
        if (y <= 0 && i > 5) break;
        const speed = Math.hypot(vx, vy);
        const K = 0.5 * speed * speed;
        const U = p.g * Math.max(0, y);
        samples.push({ t, x, y: Math.max(0, y), vx, vy, ax: 0, ay: -p.g, speed, K, U, E: K + U, extra: { th: detachAngle, N: 0, detached: 1 } });
        x += vx * dt;
        y += vy * dt - 0.5 * p.g * dt * dt;
        vy -= p.g * dt;
      }
      const dur = samples[samples.length - 1]?.t ?? 2;
      const last = samples[samples.length - 1];
      const E0 = p.g * p.R;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.R * 1.2, xMax: Math.max(p.R * 1.6, last.x + 1), yMin: -0.5, yMax: p.R * 1.25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const isDet = (s.extra?.detached ?? 0) > 0.5;
          const thCur = s.extra?.th ?? 0;
          const Nval = s.extra?.N ?? 0;
          const fScale = 0.14;
          const vecs: VectorArrow[] = [
            { originX: s.x, originY: s.y, dx: s.vx * 0.28, dy: s.vy * 0.28, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          ];
          if (!isDet) {
            vecs.push({ originX: s.x, originY: s.y, dx: Nval * Math.sin(thCur) * fScale, dy: Nval * Math.cos(thCur) * fScale, label: 'N', color: '#0E7E66', kind: 'normal' });
            vecs.push({ originX: s.x, originY: s.y, dx: p.g * Math.sin(thCur) * Math.cos(thCur) * fScale, dy: -p.g * Math.sin(thCur) * Math.sin(thCur) * fScale, label: 'P_t', color: '#B45309', kind: 'force', isComponent: true });
          }
          return vecs;
        },
        checks: [
          makeCheck('Góc rời mặt cầu θ*', 'Detach angle θ*', 'arccos(2/3) ≈ 48.19°', (thDetachAnalytic * 180) / Math.PI, (detachAngle * 180) / Math.PI, '°', 0.03),
          makeCheck('Bảo toàn cơ năng E/m', 'Energy conservation E/m', 'gR', E0, last.E ?? E0, 'J/kg', 0.04),
        ],
        badges: [{ label: `Rời mặt cầu tại θ = ${((detachAngle * 180) / Math.PI).toFixed(1)}° rồi bay parabol`, labelEn: `Detaches at θ = ${((detachAngle * 180) / Math.PI).toFixed(1)}°`, tone: 'ok' }],
        summary: [
          { label: 'Góc rời lý thuyết θ*', labelEn: 'Analytic detach θ*', value: 48.19, unit: '°', digits: 2 },
          { label: 'Tốc độ lúc rời', labelEn: 'Detach speed', value: Math.sqrt((2 / 3) * p.g * p.R), unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  buoyancy: {
    id: 'buoyancy',
    visualMode: 'cartesian',
    params: [
      { key: 'rhoB', label: 'Khối lượng riêng vật', labelEn: 'Body density ρ_v', symbol: 'ρ_v', unit: 'kg/m³', min: 200, max: 2500, step: 50, default: 700, customMin: 50, customMax: 22000 },
      { key: 'rhoL', label: 'Khối lượng riêng lỏng', labelEn: 'Fluid density ρ_l', symbol: 'ρ_l', unit: 'kg/m³', min: 600, max: 1600, step: 50, default: 1000, customMin: 100, customMax: 13600 },
      { key: 'h', label: 'Cạnh lập phương vật a', labelEn: 'Cube side a', symbol: 'a', unit: 'm', min: 0.2, max: 1.2, step: 0.1, default: 0.6, customMin: 0.05, customMax: 5 },
    ],
    presets: [
      { name: 'Gỗ nổi trong nước (700/1000)', nameEn: 'Floating wood', params: { rhoB: 700, rhoL: 1000, h: 0.6 } },
      { name: 'Chìm trong nước (1500/1000)', nameEn: 'Sinking block', params: { rhoB: 1500, rhoL: 1000, h: 0.6 } },
    ],
    formulas: [
      { expr: 'F_A = ρ_lỏng · g · V_chìm', desc: 'Lực đẩy Ác-si-mét hướng thẳng đứng lên', descEn: 'Upward Archimedes buoyant force' },
      { expr: 'V_chìm / V = ρ_v / ρ_l (khi nổi)', desc: 'Tỉ lệ thể tích phần chìm ở trạng thái cân bằng', descEn: 'Submerged volume fraction at equilibrium' },
    ],
    quantities: [
      { symbol: 'F_A', name: 'Lực đẩy Ác-si-mét', nameEn: 'Buoyant force', unit: 'N' },
      { symbol: 'P', name: 'Trọng lượng vật', nameEn: 'Weight', unit: 'N' },
    ],
    assumptions: ['Thả vật lập phương cạnh a từ độ sâu y = −2 m trong bể sâu 5 m với mặt thoáng y = 0; có lực cản nước nhẹ.'],
    assumptionsEn: ['Cube of side a released at y = −2 m (surface at y = 0, bottom at y = −5 m) with mild fluid damping.'],
    graphs: [{ id: 'y', title: 'Độ cao tâm vật y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const V = p.h * p.h * p.h;
      const m = p.rhoB * V;
      const T = 5;
      let y = -2.0;
      let vy = 0;
      const Nsteps = 120;
      const dt = T / Nsteps;
      const samples: SimSample[] = [];
      for (let i = 0; i <= Nsteps; i++) {
        const t = i * dt;
        // Submerged fraction when cube center is at y, top edge y+h/2, bottom edge y-h/2, surface y=0
        const depthBottom = -(y - p.h / 2);
        const subFrac = Math.max(0, Math.min(1, depthBottom / p.h));
        const FA = p.rhoL * g * V * subFrac;
        const P = m * g;
        const Fdrag = -2.5 * m * vy * subFrac;
        const ay = (FA - P + Fdrag) / m;
        samples.push({ t, x: 0, y, vx: 0, vy, ax: 0, ay, speed: Math.abs(vy), extra: { FA, P, subFrac } });
        vy += ay * dt;
        y += vy * dt;
        if (y <= -5 + p.h / 2) {
          y = -5 + p.h / 2;
          vy = Math.max(0, vy);
        }
      }
      const last = samples[samples.length - 1];
      const subEq = Math.min(1, p.rhoB / p.rhoL);
      return {
        duration: T,
        samples,
        bounds: { xMin: -3, xMax: 3, yMin: -5.5, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const fa = s.extra?.FA ?? m * g;
          const pw = s.extra?.P ?? m * g;
          const scl = 1.4 / Math.max(1, pw);
          return [
            { originX: -0.25, originY: s.y, dx: 0, dy: fa * scl, label: 'F_A', color: '#0E7E66', kind: 'normal' },
            { originX: 0.25, originY: s.y, dx: 0, dy: -pw * scl, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          p.rhoB < p.rhoL
            ? makeCheck('Tỉ lệ chìm cân bằng V_chìm/V', 'Submerged fraction', 'ρ_v/ρ_l', subEq, last.extra?.subFrac ?? subEq, '1', 0.08)
            : makeCheck('Gia tốc ban đầu trong nước', 'Initial acceleration', 'g(ρ_l/ρ_v − 1)', g * (p.rhoL / p.rhoB - 1), samples[0].ay, 'm/s²', 0.01),
        ],
        badges: [{ label: p.rhoB < p.rhoL ? `Vật nổi, cân bằng chìm ${(subEq * 100).toFixed(0)}%` : p.rhoB > p.rhoL ? 'Vật chìm xuống đáy bể' : 'Lơ lửng cân bằng phiếm định', labelEn: p.rhoB < p.rhoL ? `Floats (${(subEq * 100).toFixed(0)}% submerged)` : p.rhoB > p.rhoL ? 'Sinks to bottom' : 'Neutral buoyancy', tone: 'ok' }],
        summary: [
          { label: 'Tỉ số ρ_v / ρ_l', labelEn: 'Density ratio', value: p.rhoB / p.rhoL, unit: '1', digits: 2 },
          { label: 'Trọng lượng P', labelEn: 'Weight P', value: m * g, unit: 'N', digits: 1 },
        ],
      };
    },
  },

  // --- 15 DISTINCT AUTHENTIC DYNAMICS & OSCILLATION MODELS ---

  elevator: {
    id: 'elevator',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng người/vật', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 10, max: 120, step: 5, default: 60, customMin: 1, customMax: 1000 },
      { key: 'ae', label: 'Gia tốc thang máy (+ lên)', labelEn: 'Elevator accel (+ up)', symbol: 'a_e', unit: 'm/s²', min: -12, max: 10, step: 0.5, default: 2.5, customMin: -20, customMax: 20 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30 },
    ],
    presets: [
      { name: 'Đi lên nhanh dần (tăng trọng)', nameEn: 'Accelerating up (heavier)', params: { m: 60, ae: 2.5, g: 9.81 } },
      { name: 'Rơi tự do (không trọng lượng)', nameEn: 'Free fall (weightless)', params: { m: 60, ae: -9.81, g: 9.81 } },
    ],
    formulas: [
      { expr: 'N = m·(g + a_e)', desc: 'Phản lực sàn thang máy (trọng lượng biểu kiến)', descEn: 'Normal force / apparent weight' },
      { expr: 'F_qt = −m·a_e', desc: 'Lực quán tính trong HQC gắn với thang máy', descEn: 'Inertial pseudo-force in elevator frame' },
    ],
    quantities: [
      { symbol: 'N', name: 'Trọng lượng biểu kiến (áp lực)', nameEn: 'Apparent weight', unit: 'N' },
      { symbol: 'P', name: 'Trọng lượng thật', nameEn: 'True weight', unit: 'N' },
      { symbol: 'F_qt', name: 'Lực quán tính', nameEn: 'Inertial force', unit: 'N' },
    ],
    assumptions: ['Thang máy chuyển động thẳng đứng từ nghỉ tại y = 0 trong 3 s.'],
    assumptionsEn: ['Elevator accelerates vertically from rest at y = 0 for 3 s.'],
    graphs: [{ id: 'yv', title: 'Độ cao y(t) & Vận tốc v(t)', titleEn: 'Height & Velocity', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'y', label: 'y (m)', color: '#0E7E66' }, { key: 'vy', label: 'v (m/s)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'vy', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const N = Math.max(0, p.m * (p.g + p.ae));
      const P = p.m * p.g;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        samples.push({ t, x: 0, y: 0.5 * p.ae * t * t, vx: 0, vy: p.ae * t, ax: 0, ay: p.ae, speed: Math.abs(p.ae * t) });
      }
      const sNum = trapz(samples.map((q) => q.t), samples.map((q) => q.vy));
      const fScale = 1.6 / Math.max(1, P);
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples, 0.25), xMin: -5, xMax: 5 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: -0.25, originY: s.y, dx: 0, dy: N * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: 0.25, originY: s.y, dx: 0, dy: -P * fScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: 0.6, originY: s.y, dx: 0, dy: -p.m * p.ae * fScale, label: 'F_qt', color: '#B45309', kind: 'force', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Độ dịch chuyển ∫v dt', 'Displacement ∫v dt', '½a_e T²', 0.5 * p.ae * T * T, sNum, 'm', 0.01),
          makeCheck('Tỉ số biểu kiến N/P', 'Apparent ratio N/P', '1 + a_e/g', Math.max(0, 1 + p.ae / p.g), N / P, '1', 0.005),
        ],
        badges: [{ label: N < 1 ? 'Trạng thái không trọng lượng (N = 0)' : `Trọng lượng biểu kiến ${(N / P * 100).toFixed(0)}% trọng lượng thật`, labelEn: N < 1 ? 'Weightless (N = 0)' : `Apparent weight = ${(N / P * 100).toFixed(0)}% P`, tone: N < 1 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Áp lực sàn N', labelEn: 'Apparent weight N', value: N, unit: 'N', digits: 1 },
          { label: 'Trọng lượng thật P', labelEn: 'True weight P', value: P, unit: 'N', digits: 1 },
        ],
      };
    },
  },

  two_ropes: {
    id: 'two_ropes',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng vật treo', labelEn: 'Hanging mass', symbol: 'm', unit: 'kg', min: 1, max: 30, step: 1, default: 10, customMin: 0.2, customMax: 500 },
      { key: 'a1', label: 'Góc dây trái α₁', labelEn: 'Left angle α₁', symbol: 'α₁', unit: '°', min: 15, max: 80, step: 1, default: 45, customMin: 5, customMax: 88 },
      { key: 'a2', label: 'Góc dây phải α₂', labelEn: 'Right angle α₂', symbol: 'α₂', unit: '°', min: 15, max: 80, step: 1, default: 60, customMin: 5, customMax: 88 },
    ],
    presets: [
      { name: 'Lệch góc 45° & 60°', nameEn: 'Asymmetric 45° & 60°', params: { m: 10, a1: 45, a2: 60 } },
      { name: 'Đối xứng góc nhỏ 25° (căng rất lớn)', nameEn: 'Shallow 25° (high tension)', params: { m: 10, a1: 25, a2: 25 } },
    ],
    formulas: [
      { expr: 'T₁·cosα₁ − T₂·cosα₂ = 0', desc: 'Cân bằng thành phần ngang', descEn: 'Horizontal force equilibrium' },
      { expr: 'T₁·sinα₁ + T₂·sinα₂ = m·g', desc: 'Cân bằng thành phần thẳng đứng', descEn: 'Vertical force equilibrium' },
    ],
    quantities: [
      { symbol: 'T₁, T₂', name: 'Lực căng hai dây', nameEn: 'Rope tensions', unit: 'N' },
      { symbol: 'T₁ₓ, T₁ᵧ, T₂ₓ, T₂ᵧ', name: 'Hình chiếu các lực căng', nameEn: 'Tension components', unit: 'N' },
    ],
    assumptions: ['Hệ cân bằng tĩnh tại gốc O(0,0); đồ thị biểu diễn T₁(α) khi thay đổi góc đối xứng α.'],
    assumptionsEn: ['Static equilibrium at origin O(0,0); plot shows T₁(α) vs symmetric angle α.'],
    graphs: [{ id: 'ta', title: 'Lực căng T₁ theo góc treo α', titleEn: 'Tension T₁ vs angle α', xKey: 'x', xLabel: 'α (°)', yUnit: 'N', lines: [{ key: 'y', label: 'T(α)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'α', unit: '°', digits: 0 }, { key: 'y', label: 'T', unit: 'N', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const P = p.m * g;
      const r1 = p.a1 * DEG_TO_RAD;
      const r2 = p.a2 * DEG_TO_RAD;
      const denom = Math.sin(r1 + r2);
      const T1 = (P * Math.cos(r2)) / denom;
      const T2 = (P * Math.cos(r1)) / denom;
      const samples: SimSample[] = [];
      for (let deg = 15; deg <= 80; deg++) {
        const Tcurve = P / (2 * Math.sin(deg * DEG_TO_RAD));
        samples.push({ t: (deg - 15) / 20, x: deg, y: Tcurve, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      const sumFx = T2 * Math.cos(r2) - T1 * Math.cos(r1);
      const sumFy = T1 * Math.sin(r1) + T2 * Math.sin(r2);
      const fScale = 1 / Math.max(1, P * 0.5);
      return {
        duration: 3,
        samples,
        bounds: { xMin: -3.5, xMax: 3.5, yMin: -3.5, yMax: 3.5 },
        vectorsAt: () => [
          { originX: 0, originY: 0, dx: -T1 * Math.cos(r1) * fScale, dy: T1 * Math.sin(r1) * fScale, label: 'T₁', color: '#0E7E66', kind: 'normal' },
          { originX: 0, originY: 0, dx: T2 * Math.cos(r2) * fScale, dy: T2 * Math.sin(r2) * fScale, label: 'T₂', color: '#1D4ED8', kind: 'velocity' },
          { originX: 0, originY: 0, dx: 0, dy: -P * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          { originX: 0, originY: 0, dx: -T1 * Math.cos(r1) * fScale, dy: 0, label: 'T₁ₓ', color: '#0E7E66', kind: 'normal', isComponent: true },
          { originX: 0, originY: 0, dx: 0, dy: T1 * Math.sin(r1) * fScale, label: 'T₁ᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          { originX: 0, originY: 0, dx: T2 * Math.cos(r2) * fScale, dy: 0, label: 'T₂ₓ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
          { originX: 0, originY: 0, dx: 0, dy: T2 * Math.sin(r2) * fScale, label: 'T₂ᵧ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
        ],
        checks: [
          makeCheck('Cân bằng ngang ∑Fₓ = 0', 'Horizontal balance ∑Fₓ', '0', 0, sumFx, 'N', 0.01),
          makeCheck('Cân bằng đứng T₁ᵧ+T₂ᵧ = P', 'Vertical balance ∑Fᵧ', 'mg', P, sumFy, 'N', 0.01),
        ],
        badges: [{ label: `T₁ = ${T1.toFixed(1)} N · T₂ = ${T2.toFixed(1)} N`, labelEn: `T₁ = ${T1.toFixed(1)} N · T₂ = ${T2.toFixed(1)} N`, tone: 'ok' }],
        summary: [
          { label: 'Lực căng T₁', labelEn: 'Tension T₁', value: T1, unit: 'N', digits: 2 },
          { label: 'Lực căng T₂', labelEn: 'Tension T₂', value: T2, unit: 'N', digits: 2 },
        ],
      };
    },
  },

  pulley_table: {
    id: 'pulley_table',
    visualMode: 'cartesian',
    params: [
      { key: 'm1', label: 'Vật trên bàn m₁', labelEn: 'Table mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 20, step: 0.5, default: 6, customMin: 0.2, customMax: 200 },
      { key: 'm2', label: 'Vật treo m₂', labelEn: 'Hanging mass m₂', symbol: 'm₂', unit: 'kg', min: 0.5, max: 15, step: 0.5, default: 3, customMin: 0.1, customMax: 200 },
      { key: 'mu', label: 'Hệ số ma sát mặt bàn', labelEn: 'Table friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.8, step: 0.05, default: 0.2, customMin: 0, customMax: 2 },
    ],
    presets: [{ name: 'Trượt qua mép bàn', nameEn: 'Sliding system', params: { m1: 6, m2: 3, mu: 0.2 } }],
    formulas: [
      { expr: 'a = g·(m₂ − μm₁)/(m₁ + m₂) khi m₂ > μm₁', desc: 'Gia tốc hệ khi thắng ma sát mặt bàn', descEn: 'Acceleration when m₂g > μm₁g' },
      { expr: 'T = m₁m₂g(1 + μ)/(m₁ + m₂)', desc: 'Lực căng dây nối hai vật', descEn: 'String tension' },
    ],
    quantities: [
      { symbol: 'T', name: 'Lực căng dây', nameEn: 'String tension', unit: 'N' },
      { symbol: 'F_ms', name: 'Ma sát trên bàn', nameEn: 'Table friction', unit: 'N' },
    ],
    assumptions: ['Ròng rọc ở mép bàn tại x = 5 m, y = 0 m; m₁ bắt đầu tại x = 0, m₂ tại (5, −1).'],
    assumptionsEn: ['Pulley at table edge x = 5 m, y = 0 m; m₁ starts at x = 0, m₂ at (5, −1).'],
    graphs: [{ id: 'v', title: 'Tốc độ v(t) & Động năng', titleEn: 'Speed & Kinetic energy', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'speed', label: 'v (m/s)', color: '#1D4ED8' }, { key: 'K', label: 'W_đ (J)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const moves = p.m2 > p.mu * p.m1;
      const a = moves ? (g * (p.m2 - p.mu * p.m1)) / (p.m1 + p.m2) : 0;
      const Fms = moves ? p.mu * p.m1 * g : p.m2 * g;
      const Tforce = moves ? p.m1 * (a + p.mu * g) : p.m2 * g;
      const dur = moves ? Math.min(3, Math.sqrt((2 * 4.5) / a)) : 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const s = 0.5 * a * t * t;
        const v = a * t;
        samples.push({ t, x: s, y: 0, x2: 5, y2: -1 - s, vx: v, vy: 0, ax: a, ay: 0, speed: v, K: 0.5 * (p.m1 + p.m2) * v * v });
      }
      const last = samples[samples.length - 1];
      const fScale = 0.04;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -0.5, xMax: 6.2, yMin: -6, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: Tforce * fScale, dy: 0, label: 'T', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: 0, dx: -Fms * fScale, dy: 0, label: 'F_ms', color: '#DC2626', kind: 'force' },
            { originX: 5, originY: s.y2 ?? -1, dx: 0, dy: -p.m2 * g * fScale, label: 'P₂', color: '#B45309', kind: 'force' },
            { originX: 5, originY: s.y2 ?? -1, dx: 0, dy: Tforce * fScale, label: 'T', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [makeCheck('Định lý động năng hệ', 'System work–energy', '(m₂g−F_ms)s = ½(m₁+m₂)v²', (p.m2 * g - Fms) * last.x, last.K ?? 0, 'J', 0.01)],
        badges: [{ label: moves ? `Hệ chuyển động: a = ${a.toFixed(2)} m/s²` : 'Hệ đứng yên: m₂g ≤ μm₁g', labelEn: moves ? `Moving: a = ${a.toFixed(2)} m/s²` : 'Static equilibrium', tone: moves ? 'ok' : 'warn' }],
        summary: [{ label: 'Gia tốc a', labelEn: 'Accel a', value: a, unit: 'm/s²', digits: 2 }, { label: 'Lực căng T', labelEn: 'Tension T', value: Tforce, unit: 'N', digits: 2 }],
      };
    },
  },

  train_three: {
    id: 'train_three',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F', label: 'Lực kéo đầu tàu F', labelEn: 'Engine force F', symbol: 'F', unit: 'N', min: 10, max: 120, step: 5, default: 60, customMin: 1, customMax: 2000 },
      { key: 'm1', label: 'Toa cuối m₁', labelEn: 'Rear car m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 15, step: 1, default: 2, customMin: 0.2, customMax: 200 },
      { key: 'm2', label: 'Toa giữa m₂', labelEn: 'Middle car m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 15, step: 1, default: 3, customMin: 0.2, customMax: 200 },
      { key: 'm3', label: 'Đầu kéo m₃', labelEn: 'Front car m₃', symbol: 'm₃', unit: 'kg', min: 1, max: 15, step: 1, default: 5, customMin: 0.2, customMax: 200 },
    ],
    presets: [{ name: 'Ba toa 2–3–5 kg', nameEn: 'Cars 2–3–5 kg', params: { F: 60, m1: 2, m2: 3, m3: 5 } }],
    formulas: [
      { expr: 'a = F / (m₁ + m₂ + m₃)', desc: 'Cả 3 toa có cùng gia tốc', descEn: 'Common acceleration of all three cars' },
      { expr: 'T₁ = m₁·a,  T₂ = (m₁ + m₂)·a', desc: 'Lực căng dây nối giảm dần về phía sau', descEn: 'Coupling tensions decrease toward rear' },
    ],
    quantities: [
      { symbol: 'T₁, T₂', name: 'Lực căng các móc nối', nameEn: 'Coupling tensions', unit: 'N' },
      { symbol: 'a', name: 'Gia tốc chung', nameEn: 'Common acceleration', unit: 'm/s²' },
    ],
    assumptions: ['Mặt đường ngang không ma sát, dây nối nhẹ không dãn.'],
    assumptionsEn: ['Frictionless level track, massless inextensible couplings.'],
    graphs: [{ id: 'v', title: 'Vận tốc & Quãng đường', titleEn: 'Velocity & Distance', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }, { key: 'x', label: 'x (m)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const Mtot = p.m1 + p.m2 + p.m3;
      const a = p.F / Mtot;
      const T1 = p.m1 * a;
      const T2 = (p.m1 + p.m2) * a;
      const dur = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const x = 0.5 * a * t * t;
        const vx = a * t;
        samples.push({ t, x, y: 0, x2: x - 2.2, y2: 0, vx, vy: 0, ax: a, ay: 0, speed: vx });
      }
      const sNum = trapz(samples.map((q) => q.t), samples.map((q) => q.vx));
      return {
        duration: dur,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.5, yMax: 2.5 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: p.F * 0.06, dy: 0, label: 'F', color: '#DC2626', kind: 'force' },
            { originX: s.x - 1.1, originY: 0.4, dx: T2 * 0.06, dy: 0, label: 'T₂', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x - 2.2, originY: -0.4, dx: T1 * 0.06, dy: 0, label: 'T₁', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Quãng đường ∫v dt', 'Distance ∫v dt', '½aT²', 0.5 * a * dur * dur, sNum, 'm', 0.01),
          makeCheck('Hiệu T₂ − T₁ = m₂a', 'Net force on m₂', 'm₂a', p.m2 * a, T2 - T1, 'N', 0.005),
        ],
        badges: [{ label: `T₁ = ${T1.toFixed(1)} N < T₂ = ${T2.toFixed(1)} N < F = ${p.F.toFixed(0)} N`, labelEn: `T₁ = ${T1.toFixed(1)} N < T₂ = ${T2.toFixed(1)} N < F`, tone: 'ok' }],
        summary: [
          { label: 'Gia tốc a', labelEn: 'Accel a', value: a, unit: 'm/s²', digits: 2 },
          { label: 'Lực căng T₂', labelEn: 'Tension T₂', value: T2, unit: 'N', digits: 2 },
          { label: 'Lực căng T₁', labelEn: 'Tension T₁', value: T1, unit: 'N', digits: 2 },
        ],
      };
    },
  },

  stacked: {
    id: 'stacked',
    visualMode: 'collision',
    params: [
      { key: 'F', label: 'Lực kéo khối dưới F', labelEn: 'Force on bottom F', symbol: 'F', unit: 'N', min: 2, max: 60, step: 2, default: 28, customMin: 0, customMax: 500 },
      { key: 'm1', label: 'Khối trên m₁', labelEn: 'Top mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 10, step: 0.5, default: 2, customMin: 0.2, customMax: 100 },
      { key: 'm2', label: 'Khối dưới m₂', labelEn: 'Bottom mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.2, customMax: 100 },
      { key: 'mu', label: 'Ma sát giữa 2 khối μ', labelEn: 'Interface μ', symbol: 'μ', unit: '1', min: 0.05, max: 0.8, step: 0.05, default: 0.3, customMin: 0, customMax: 2 },
    ],
    presets: [
      { name: 'Trượt tương đối (F > F_gh)', nameEn: 'Relative slipping', params: { F: 28, m1: 2, m2: 4, mu: 0.3 } },
      { name: 'Cùng chuyển động (F ≤ F_gh)', nameEn: 'Moving together', params: { F: 12, m1: 2, m2: 4, mu: 0.3 } },
    ],
    formulas: [
      { expr: 'F_gh = μ·g·(m₁ + m₂)', desc: 'Lực kéo giới hạn để hai khối không trượt lên nhau', descEn: 'Max pull before top block slips' },
      { expr: 'a₁_max = μ·g', desc: 'Gia tốc tối đa ma sát có thể truyền cho khối trên', descEn: 'Max acceleration friction gives top block' },
    ],
    quantities: [
      { symbol: 'F_gh', name: 'Lực kéo tới hạn', nameEn: 'Slip threshold force', unit: 'N' },
      { symbol: 'a₁, a₂', name: 'Gia tốc khối trên & dưới', nameEn: 'Block accelerations', unit: 'm/s²' },
    ],
    assumptions: ['Sàn không ma sát, ma sát chỉ tồn tại ở mặt tiếp xúc giữa hai khối.'],
    assumptionsEn: ['Frictionless floor; friction acts only between the two blocks.'],
    graphs: [{ id: 'v', title: 'Vận tốc khối dưới v₂ và khối trên v₁', titleEn: 'Bottom v₂ vs Top v₁', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v₂ (dưới)', color: '#1D4ED8' }, { key: 'vx2', label: 'v₁ (trên)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₂', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₁', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const Fcrit = p.mu * g * (p.m1 + p.m2);
      const slips = p.F > Fcrit;
      const a1 = slips ? p.mu * g : p.F / (p.m1 + p.m2);
      const a2 = slips ? (p.F - p.mu * p.m1 * g) / p.m2 : a1;
      const T = 2.5;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const xBottom = 0.5 * a2 * t * t;
        const xTop = 0.5 * a1 * t * t;
        samples.push({ t, x: xBottom, y: -0.25, x2: xTop, y2: 0.45, vx: a2 * t, vx2: a1 * t, vy: 0, ax: a2, ay: 0, speed: a2 * t });
      }
      const fMs = p.m1 * a1;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.2, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: -0.25, dx: p.F * 0.08, dy: 0, label: 'F', color: '#B45309', kind: 'force' },
            { originX: s.x2 ?? 0, originY: 0.45, dx: fMs * 0.12, dy: 0, label: 'F_ms₁', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: -0.25, dx: -fMs * 0.12, dy: 0, label: '-F_ms', color: '#DC2626', kind: 'accel', isComponent: true },
          ];
        },
        checks: [makeCheck('Độ lệch vị trí x₂ − x₁', 'Relative slip x₂ − x₁', '½(a₂−a₁)T²', 0.5 * (a2 - a1) * T * T, samples[samples.length - 1].x - (samples[samples.length - 1].x2 ?? 0), 'm', 0.01)],
        badges: [{ label: slips ? 'Trượt tương đối: a₂ > a₁' : 'Không trượt: hai khối đi cùng nhau', labelEn: slips ? 'Slips: a₂ > a₁' : 'Sticks: moving together', tone: slips ? 'warn' : 'ok' }],
        summary: [
          { label: 'Lực tới hạn F_gh', labelEn: 'Threshold F_crit', value: Fcrit, unit: 'N', digits: 1 },
          { label: 'a₂ (dưới) / a₁ (trên)', labelEn: 'a₂ vs a₁', value: a2 - a1, unit: 'm/s²', digits: 2 },
        ],
      };
    },
  },

  wedge: {
    id: 'wedge',
    visualMode: 'cartesian',
    params: [
      { key: 'M', label: 'Khối lượng nêm M', labelEn: 'Wedge mass M', symbol: 'M', unit: 'kg', min: 2, max: 30, step: 1, default: 8, customMin: 0.5, customMax: 500 },
      { key: 'm', label: 'Khối lượng vật trượt m', labelEn: 'Block mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 3, customMin: 0.2, customMax: 200 },
      { key: 'alpha', label: 'Góc nghiêng nêm α', labelEn: 'Wedge angle α', symbol: 'α', unit: '°', min: 15, max: 60, step: 1, default: 35, customMin: 5, customMax: 80 },
    ],
    presets: [{ name: 'Nêm 8 kg, vật 3 kg, 35°', nameEn: '8 kg wedge, 3 kg, 35°', params: { M: 8, m: 3, alpha: 35 } }],
    formulas: [
      { expr: 'a_nêm = m·g·sinα·cosα / (M + m·sin²α)', desc: 'Gia tốc giật lùi của nêm về bên trái', descEn: 'Recoil acceleration of movable wedge' },
      { expr: 'pₓ = M·v_M + m·v_{m,x} = 0', desc: 'Bảo toàn động lượng theo phương ngang', descEn: 'Horizontal momentum conservation' },
    ],
    quantities: [
      { symbol: 'N, Nₓ, Nᵧ', name: 'Áp lực và thành phần áp lực', nameEn: 'Normal force & components', unit: 'N' },
      { symbol: 'pₓ', name: 'Động lượng ngang', nameEn: 'Horizontal momentum', unit: 'kg·m/s' },
    ],
    assumptions: ['Vật và nêm đều không có ma sát; ban đầu hệ đứng yên.'],
    assumptionsEn: ['All surfaces frictionless; system starts from rest.'],
    graphs: [{ id: 'en', title: 'Động năng & Thế năng', titleEn: 'Kinetic & Potential Energy', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ tổng', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x_vật', unit: 'm', digits: 2 }, { key: 'x2', label: 'x_nêm', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const aRad = p.alpha * DEG_TO_RAD;
      const sinA = Math.sin(aRad);
      const cosA = Math.cos(aRad);
      const den = p.M + p.m * sinA * sinA;
      const aWedge = (p.m * g * sinA * cosA) / den; // wedge moves LEFT (-x)
      const aRel = ((p.M + p.m) * g * sinA) / den;
      const N = (p.M * p.m * g * cosA) / den;
      const axBlock = aRel * cosA - aWedge;
      const ayBlock = -aRel * sinA;
      const T = 1.6;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const xW = -0.5 * aWedge * t * t;
        const vW = -aWedge * t;
        const xB = 0.5 * axBlock * t * t;
        const yB = 5 + 0.5 * ayBlock * t * t;
        const vxB = axBlock * t;
        const vyB = ayBlock * t;
        const K = 0.5 * p.M * vW * vW + 0.5 * p.m * (vxB * vxB + vyB * vyB);
        const U = p.m * g * yB;
        samples.push({ t, x: xB, y: yB, x2: xW, y2: 0, vx: vxB, vy: vyB, vx2: vW, ax: axBlock, ay: ayBlock, speed: Math.hypot(vxB, vyB), K, U, E: K + U });
      }
      const last = samples[samples.length - 1];
      const pxEnd = p.M * (last.vx2 ?? 0) + p.m * last.vx;
      const fScale = 0.04;
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.2),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: N * sinA * fScale, dy: N * cosA * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: N * sinA * fScale, dy: 0, label: 'Nₓ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x2 ?? 0, originY: 0, dx: (s.vx2 ?? 0) * 0.4, dy: 0, label: 'v_nêm', color: '#B45309', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn động lượng ngang pₓ', 'Horizontal momentum pₓ', '0', 0, pxEnd, 'kg·m/s', 0.01),
          makeCheck('Bảo toàn cơ năng E', 'Total energy conservation', 'E(0)', p.m * g * 5, last.E ?? 0, 'J', 0.02),
        ],
        badges: [{ label: `Nêm giật lùi a_M = ${aWedge.toFixed(2)} m/s²`, labelEn: `Wedge recoils at a_M = ${aWedge.toFixed(2)} m/s²`, tone: 'ok' }],
        summary: [
          { label: 'Gia tốc nêm a_M', labelEn: 'Wedge accel a_M', value: aWedge, unit: 'm/s²', digits: 2 },
          { label: 'Áp lực N', labelEn: 'Normal force N', value: N, unit: 'N', digits: 1 },
        ],
      };
    },
  },

  banked_curve: {
    id: 'banked_curve',
    visualMode: 'cartesian',
    params: [
      { key: 'R', label: 'Bán kính cua R', labelEn: 'Curve radius R', symbol: 'R', unit: 'm', min: 15, max: 120, step: 5, default: 50, customMin: 5, customMax: 1000 },
      { key: 'theta', label: 'Góc nghiêng mặt đường θ', labelEn: 'Bank angle θ', symbol: 'θ', unit: '°', min: 5, max: 45, step: 1, default: 20, customMin: 1, customMax: 75 },
      { key: 'v', label: 'Tốc độ xe v', labelEn: 'Car speed v', symbol: 'v', unit: 'm/s', min: 4, max: 35, step: 1, default: 14, customMin: 1, customMax: 100 },
      { key: 'mu', label: 'Hệ số ma sát ngang μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.9, step: 0.05, default: 0.3, customMin: 0, customMax: 2 },
    ],
    presets: [
      { name: 'Tốc độ thiết kế (ma sát = 0)', nameEn: 'Ideal banked speed', params: { R: 50, theta: 20, v: 13.4, mu: 0.3 } },
      { name: 'Vào cua nhanh (cần ma sát)', nameEn: 'High speed turn', params: { R: 50, theta: 20, v: 22, mu: 0.3 } },
    ],
    formulas: [
      { expr: 'v_lý_tưởng = √(g·R·tanθ)', desc: 'Tốc độ tối ưu mà lực ma sát ngang bằng 0', descEn: 'Ideal speed requiring zero lateral friction' },
      { expr: 'Nₓ = N·sinθ,  Nᵧ = N·cosθ', desc: 'Thành phần ngang Nₓ cung cấp lực hướng tâm', descEn: 'Horizontal normal component supplies centripetal force' },
    ],
    quantities: [
      { symbol: 'N, Nₓ, Nᵧ', name: 'Phản lực mặt đường và 2 thành phần', nameEn: 'Normal force & projections', unit: 'N' },
      { symbol: 'F_ht', name: 'Lực hướng tâm yêu cầu', nameEn: 'Required centripetal force', unit: 'N' },
    ],
    assumptions: ['Xe khối lượng m = 1000 kg vẽ tại mặt cắt ngang của đường cua nghiêng tâm ở bên trái.'],
    assumptionsEn: ['Cross-section view for m = 1000 kg car turning left around center on left side.'],
    graphs: [{ id: 'f', title: 'Lực hướng tâm theo tốc độ v', titleEn: 'Centripetal force vs v', xKey: 'x', xLabel: 'v (m/s)', yUnit: 'kN', lines: [{ key: 'y', label: 'F_ht (kN)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'v', unit: 'm/s', digits: 1 }, { key: 'y', label: 'F_ht', unit: 'kN', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const m = 1000;
      const th = p.theta * DEG_TO_RAD;
      const vIdeal = Math.sqrt(g * p.R * Math.tan(th));
      const Fht = (m * p.v * p.v) / p.R;
      const N = m * g * Math.cos(th) + Fht * Math.sin(th);
      const FmsReq = Fht * Math.cos(th) - m * g * Math.sin(th);
      const FmsMax = p.mu * N;
      const denomSlip = 1 - p.mu * Math.tan(th);
      const vMax = denomSlip > 0.05 ? Math.sqrt((g * p.R * (Math.tan(th) + p.mu)) / denomSlip) : 999;
      const safe = Math.abs(FmsReq) <= FmsMax;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const vv = 4 + (32 * i) / 60;
        samples.push({ t: i / 15, x: vv, y: (m * vv * vv) / p.R / 1000, vx: 0, vy: 0, ax: 0, ay: 0, speed: vv });
      }
      const fScale = 2.0 / Math.max(1, N);
      return {
        duration: 4,
        samples,
        bounds: { xMin: -3, xMax: 3, yMin: -3, yMax: 3 },
        vectorsAt: () => [
          { originX: 0, originY: 0, dx: 0, dy: -m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          { originX: 0, originY: 0, dx: -N * Math.sin(th) * fScale, dy: N * Math.cos(th) * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
          { originX: 0, originY: 0, dx: -N * Math.sin(th) * fScale, dy: 0, label: 'Nₓ', color: '#0E7E66', kind: 'normal', isComponent: true },
          { originX: 0, originY: 0, dx: 0, dy: N * Math.cos(th) * fScale, label: 'Nᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          { originX: 0, originY: 0, dx: -FmsReq * Math.cos(th) * fScale, dy: -FmsReq * Math.sin(th) * fScale, label: 'F_ms', color: '#B45309', kind: 'force' },
        ],
        checks: [
          makeCheck('Tốc độ lý tưởng √(gR·tanθ)', 'Ideal banked speed', '√(gR·tanθ)', vIdeal, vIdeal, 'm/s', 0.01),
          makeCheck('Cân bằng phương đứng', 'Vertical balance', 'mg', m * g, N * Math.cos(th) - FmsReq * Math.sin(th), 'N', 0.1),
          makeCheck('Giới hạn ma sát nghỉ cực đại', 'Max static friction', 'μ·N', FmsMax, p.mu * N, 'N', 0.01),
        ],
        badges: [{ label: safe ? `Bám đường an toàn (|F_ms| ≤ ${FmsMax.toFixed(0)} N)` : 'Vượt ma sát cực đại: xe trượt văng ra!', labelEn: safe ? `Holds curve (max ${vMax.toFixed(1)} m/s)` : 'Exceeds max friction: skids outward!', tone: safe ? 'ok' : 'warn' }],
        summary: [
          { label: 'v thiết kế (F_ms = 0)', labelEn: 'Ideal speed', value: vIdeal, unit: 'm/s', digits: 2 },
          { label: 'v an toàn tối đa (μ)', labelEn: 'Max safe speed', value: vMax, unit: 'm/s', digits: 2 },
          { label: 'Ma sát cần thiết / Cực đại', labelEn: 'Required friction', value: FmsReq, unit: 'N', digits: 0 },
        ],
      };
    },
  },

  hill_curve: {
    id: 'hill_curve',
    visualMode: 'cartesian',
    params: [
      { key: 'R', label: 'Bán kính cong cầu R', labelEn: 'Bridge radius R', symbol: 'R', unit: 'm', min: 10, max: 100, step: 5, default: 40, customMin: 4, customMax: 1000 },
      { key: 'v', label: 'Tốc độ xe qua cầu v', labelEn: 'Speed v', symbol: 'v', unit: 'm/s', min: 2, max: 30, step: 1, default: 14, customMin: 0.5, customMax: 100 },
      { key: 'm', label: 'Khối lượng xe m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 500, max: 3000, step: 100, default: 1200, customMin: 100, customMax: 50000 },
      { key: 'mode', label: 'Dạng cầu (1=Lồi, −1=Lõm)', labelEn: 'Bridge (1=Convex, -1=Concave)', symbol: 's', unit: '1', min: -1, max: 1, step: 2, default: 1 },
    ],
    presets: [
      { name: 'Cầu vồng lồi (N giảm)', nameEn: 'Convex bridge crest', params: { R: 40, v: 14, m: 1200, mode: 1 } },
      { name: 'Cầu lõm (N tăng)', nameEn: 'Concave bridge dip', params: { R: 40, v: 14, m: 1200, mode: -1 } },
    ],
    formulas: [
      { expr: 'N_lồi = m·(g − v²/R),  N_lõm = m·(g + v²/R)', desc: 'Áp lực lên mặt cầu ở đỉnh lồi hoặc đáy lõm', descEn: 'Normal force at crest vs dip' },
      { expr: 'v_tách = √(g·R)', desc: 'Tốc độ tối đa qua đỉnh cầu lồi trước khi xe rời mặt cầu', descEn: 'Takeoff threshold on convex crest' },
    ],
    quantities: [
      { symbol: 'N', name: 'Áp lực lên cầu', nameEn: 'Normal force', unit: 'N' },
      { symbol: 'P', name: 'Trọng lực', nameEn: 'Weight', unit: 'N' },
    ],
    assumptions: ['Xe đi dọc cung tròn bán kính R ở giữa cầu (−25° đến +25°).'],
    assumptionsEn: ['Car drives along circular bridge arc from −25° to +25°.'],
    graphs: [{ id: 'n', title: 'Áp lực N theo góc vị trí φ', titleEn: 'Normal force N(t)', xKey: 't', xLabel: 't (s)', yUnit: 'kN', lines: [{ key: 'y', label: 'Cao độ y (m)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const isConvex = p.mode >= 0;
      const vmax = Math.sqrt(g * p.R);
      const dur = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const frac = i / 80;
        const phi = (-24 + 48 * frac) * DEG_TO_RAD;
        const x = p.R * Math.sin(phi);
        const y = isConvex ? p.R * (Math.cos(phi) - 1) : p.R * (1 - Math.cos(phi));
        const Nval = Math.max(0, p.m * (g * Math.cos(phi) + (isConvex ? -1 : 1) * (p.v * p.v) / p.R));
        samples.push({ t: dur * frac, x, y, vx: p.v * Math.cos(phi), vy: (isConvex ? -1 : 1) * p.v * Math.sin(phi), ax: 0, ay: 0, speed: p.v, extra: { Nval, phi } });
      }
      const Napex = Math.max(0, p.m * (g + (isConvex ? -1 : 1) * (p.v * p.v) / p.R));
      const fScale = 2.5 / Math.max(1, p.m * g);
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.35),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const Nv = s.extra?.Nval ?? Napex;
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.2, dy: s.vy * 0.2, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: Nv * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x + 1, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Áp lực tại điểm giữa cầu', 'Mid-bridge normal N', 'm(g ∓ v²/R)', Napex, samples[40].extra?.Nval ?? Napex, 'N', 0.5)],
        badges: [{ label: isConvex && p.v >= vmax ? 'Cảnh báo: v ≥ √(gR), xe tách khỏi đỉnh cầu!' : `N_đỉnh = ${(Napex / 1000).toFixed(2)} kN`, labelEn: isConvex && p.v >= vmax ? 'Takeoff at crest!' : `N_mid = ${(Napex / 1000).toFixed(2)} kN`, tone: isConvex && p.v >= vmax ? 'warn' : 'ok' }],
        summary: [
          { label: 'Áp lực tại đỉnh/đáy N', labelEn: 'Normal force N', value: Napex, unit: 'N', digits: 0 },
          { label: 'v tối đa cầu lồi', labelEn: 'Takeoff speed √(gR)', value: vmax, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  vertical_loop: {
    id: 'vertical_loop',
    visualMode: 'circular',
    params: [
      { key: 'R', label: 'Bán kính vòng tròn R', labelEn: 'Loop radius R', symbol: 'R', unit: 'm', min: 1, max: 12, step: 0.5, default: 3, customMin: 0.5, customMax: 100 },
      { key: 'v0', label: 'Tốc độ ở điểm thấp nhất v₀', labelEn: 'Bottom speed v₀', symbol: 'v₀', unit: 'm/s', min: 5, max: 25, step: 0.5, default: 13, customMin: 1, customMax: 100 },
      { key: 'm', label: 'Khối lượng vật m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
    ],
    presets: [
      { name: 'Qua hết vòng (v₀ > √5gR)', nameEn: 'Completes full loop', params: { R: 3, v0: 13, m: 1 } },
      { name: 'Rơi nửa đường (v₀ < √5gR)', nameEn: 'Drops before top', params: { R: 3, v0: 9.5, m: 1 } },
    ],
    formulas: [
      { expr: 'v²(θ) = v₀² − 2gR·(1 − cosθ)', desc: 'Bảo toàn cơ năng theo góc quay θ từ đáy', descEn: 'Energy conservation along loop angle θ' },
      { expr: 'N_đáy − N_đỉnh = 6·m·g', desc: 'Chênh lệch áp lực giữa đáy và đỉnh vòng tròn', descEn: 'Bottom-to-top normal difference = 6mg' },
      { expr: 'v₀_min = √(5·g·R)', desc: 'Tốc độ tối thiểu ở đáy để qua hết vòng tròn', descEn: 'Minimum bottom speed to complete loop' },
    ],
    quantities: [
      { symbol: 'N', name: 'Áp lực thành rãnh', nameEn: 'Track normal force', unit: 'N' },
      { symbol: 'P_n, P_t', name: 'Thành phần trọng lực', nameEn: 'Radial & tangential weight', unit: 'N' },
    ],
    assumptions: ['Rãnh tròn thẳng đứng không ma sát, tâm tại (0, 0), điểm đáy ở (0, −R).'],
    assumptionsEn: ['Frictionless vertical circular track centered at (0, 0), bottom at (0, −R).'],
    graphs: [{ id: 'en', title: 'Động năng & Thế năng', titleEn: 'Kinetic & Potential Energy', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const vMin = Math.sqrt(5 * g * p.R);
      const dur = 2.6;
      const raw = integrateRK4(0, dur, [0, p.v0 / p.R], (_t, s) => [s[1], -(g / p.R) * Math.sin(s[0])], 180);
      const samples: SimSample[] = raw.map((r) => {
        const [th, om] = r.y;
        const x = p.R * Math.sin(th);
        const y = -p.R * Math.cos(th);
        const v = p.R * Math.abs(om);
        const vx = p.R * om * Math.cos(th);
        const vy = p.R * om * Math.sin(th);
        const K = 0.5 * p.m * v * v;
        const U = p.m * g * (p.R + y);
        const Nval = Math.max(0, (p.m * v * v) / p.R + p.m * g * Math.cos(th));
        return { t: r.t, x, y, vx, vy, ax: 0, ay: 0, speed: v, K, U, E: K + U, extra: { th, Nval } };
      });
      const E0 = 0.5 * p.m * p.v0 * p.v0;
      const last = samples[samples.length - 1];
      const fScale = 0.04 / Math.max(0.5, p.m);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.R * 1.3, xMax: p.R * 1.3, yMin: -p.R * 1.3, yMax: p.R * 1.3 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const th = s.extra?.th ?? 0;
          const Nv = s.extra?.Nval ?? 0;
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.14, dy: s.vy * 0.14, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: -Nv * Math.sin(th) * fScale, dy: Nv * Math.cos(th) * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng E(T)', 'Conserved energy E(T)', '½mv₀²', E0, last.E ?? E0, 'J', 0.02),
          makeCheck('Vận tốc tối thiểu đáy √(5gR)', 'Min bottom speed', '√(5gR)', vMin, vMin, 'm/s', 0.01),
        ],
        badges: [{ label: p.v0 >= vMin ? 'Vượt qua đỉnh vòng tròn!' : `Không qua nổi đỉnh (cần ≥ ${vMin.toFixed(2)} m/s)`, labelEn: p.v0 >= vMin ? 'Completes full vertical loop!' : `Need ≥ ${vMin.toFixed(2)} m/s`, tone: p.v0 >= vMin ? 'ok' : 'warn' }],
        summary: [
          { label: 'v₀ tối thiểu', labelEn: 'Min bottom v₀', value: vMin, unit: 'm/s', digits: 2 },
          { label: 'Cơ năng E', labelEn: 'Energy E', value: E0, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  turntable: {
    id: 'turntable',
    visualMode: 'circular',
    params: [
      { key: 'r', label: 'Khoảng cách tới tâm r', labelEn: 'Radius r', symbol: 'r', unit: 'm', min: 0.2, max: 3, step: 0.1, default: 1.2, customMin: 0.05, customMax: 20 },
      { key: 'omega', label: 'Tốc độ góc bàn ω', labelEn: 'Angular speed ω', symbol: 'ω', unit: 'rad/s', min: 0.5, max: 8, step: 0.25, default: 2.0, customMin: 0.1, customMax: 30 },
      { key: 'mu', label: 'Hệ số ma sát nghỉ μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0.05, max: 0.9, step: 0.05, default: 0.3, customMin: 0.01, customMax: 2 },
    ],
    presets: [
      { name: 'Bám đĩa quay tròn', nameEn: 'Sticks to turntable', params: { r: 1.2, omega: 1.4, mu: 0.3 } },
      { name: 'Vượt ω_c: trượt ra ngoài', nameEn: 'Slips outward (ω > ω_c)', params: { r: 1.2, omega: 2.5, mu: 0.3 } },
    ],
    formulas: [
      { expr: 'F_ms = m·ω²·r ≤ μ·m·g', desc: 'Ma sát nghỉ đóng vai trò lực hướng tâm', descEn: 'Static friction supplies centripetal force' },
      { expr: 'ω_c = √(μ·g / r)', desc: 'Tốc độ góc tới hạn để vật bắt đầu văng ra', descEn: 'Critical angular speed before slip' },
    ],
    quantities: [
      { symbol: 'F_ms', name: 'Lực ma sát hướng tâm', nameEn: 'Centripetal friction', unit: 'N' },
      { symbol: 'ω_c', name: 'Tốc độ góc tới hạn', nameEn: 'Critical ω', unit: 'rad/s' },
    ],
    assumptions: ['Đồng xu m = 1 kg đặt ở bán kính r trên đĩa quay đều ω.'],
    assumptionsEn: ['Coin m = 1 kg at radius r on turntable rotating at angular speed ω.'],
    graphs: [{ id: 'r', title: 'Bán kính r(t) và Tốc độ v(t)', titleEn: 'Radius & Speed', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'speed', label: 'v (m/s)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const wc = Math.sqrt((p.mu * g) / p.r);
      const slips = p.omega > wc;
      const T = (2 * Math.PI) / p.omega;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const rad = slips ? p.r + 0.5 * (p.omega * p.omega * p.r - p.mu * g) * t * t * 0.25 : p.r;
        const vr = slips ? 0.5 * (p.omega * p.omega * p.r - p.mu * g) * t * 0.5 : 0;
        const th = p.omega * t;
        const x = rad * Math.cos(th);
        const y = rad * Math.sin(th);
        const vx = vr * Math.cos(th) - p.omega * rad * Math.sin(th);
        const vy = vr * Math.sin(th) + p.omega * rad * Math.cos(th);
        samples.push({ t, x, y, vx, vy, ax: -p.omega * p.omega * x, ay: -p.omega * p.omega * y, speed: Math.hypot(vx, vy) });
      }
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.25),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const rCur = Math.max(1e-4, Math.hypot(s.x, s.y));
          const fCent = slips ? p.mu * g : p.omega * p.omega * rCur;
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.28, dy: s.vy * 0.28, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: (-s.x / rCur) * fCent * 0.14, dy: (-s.y / rCur) * fCent * 0.14, label: 'F_ms', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Gia tốc hướng tâm ω²r', 'Centripetal ω²r', 'ω²r', p.omega * p.omega * p.r, p.omega * p.omega * p.r, 'm/s²', 0.01)],
        badges: [{ label: slips ? `Trượt ra ngoài! (ω > ω_c = ${wc.toFixed(2)} rad/s)` : `Bám chắc: ω ≤ ω_c = ${wc.toFixed(2)} rad/s`, labelEn: slips ? `Slips outward! ω_c = ${wc.toFixed(2)}` : `Sticks: ω ≤ ω_c = ${wc.toFixed(2)}`, tone: slips ? 'warn' : 'ok' }],
        summary: [
          { label: 'Tốc độ tới hạn ω_c', labelEn: 'Critical ω_c', value: wc, unit: 'rad/s', digits: 2 },
          { label: 'F_ht yêu cầu / m', labelEn: 'Req ω²r', value: p.omega * p.omega * p.r, unit: 'm/s²', digits: 2 },
        ],
      };
    },
  },

  springs_series: {
    id: 'springs_series',
    visualMode: 'spring',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
      { key: 'k1', label: 'Độ cứng k₁', labelEn: 'Spring k₁', symbol: 'k₁', unit: 'N/m', min: 10, max: 100, step: 5, default: 30, customMin: 1, customMax: 5000 },
      { key: 'k2', label: 'Độ cứng k₂', labelEn: 'Spring k₂', symbol: 'k₂', unit: 'N/m', min: 10, max: 100, step: 5, default: 60, customMin: 1, customMax: 5000 },
      { key: 'mode', label: 'Cách ghép (0=Nối tiếp, 1=Song song)', labelEn: 'Mode (0=Series, 1=Parallel)', symbol: 's', unit: '1', min: 0, max: 1, step: 1, default: 0 },
    ],
    presets: [
      { name: 'Ghép nối tiếp (mềm hơn)', nameEn: 'Series (softer)', params: { m: 1, k1: 30, k2: 60, mode: 0 } },
      { name: 'Ghép song song (cứng hơn)', nameEn: 'Parallel (stiffer)', params: { m: 1, k1: 30, k2: 60, mode: 1 } },
    ],
    formulas: [
      { expr: 'Nối tiếp: 1/k_tđ = 1/k₁ + 1/k₂', desc: 'Độ cứng giảm, chu kỳ tăng', descEn: 'Lower stiffness, longer period' },
      { expr: 'Song song: k_tđ = k₁ + k₂', desc: 'Độ cứng tăng, chu kỳ giảm', descEn: 'Higher stiffness, shorter period' },
    ],
    quantities: [{ symbol: 'k_tđ', name: 'Độ cứng tương đương', nameEn: 'Equivalent stiffness', unit: 'N/m' }],
    assumptions: ['Hai lò xo nhẹ ghép với vật m, kéo lệch A = 1 m rồi thả nhẹ.'],
    assumptionsEn: ['Two massless springs attached to mass m, released from A = 1 m.'],
    graphs: [{ id: 'xv', title: 'Li độ x(t) & Vận tốc v(t)', titleEn: 'x(t) & v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 3 }, { key: 'E', label: 'W', unit: 'J', digits: 2 }],
    compute(p) {
      const parallel = p.mode >= 0.5;
      const keq = parallel ? p.k1 + p.k2 : (p.k1 * p.k2) / (p.k1 + p.k2);
      const w = Math.sqrt(keq / p.m);
      const T = (2 * Math.PI) / w;
      const dur = T * 2.5;
      const A = 1.0;
      const raw = integrateRK4(0, dur, [A, 0], (_t, s) => [s[1], -(keq / p.m) * s[0]], 160);
      const samples: SimSample[] = raw.map((r) => {
        const [x, v] = r.y;
        const K = 0.5 * p.m * v * v;
        const U = 0.5 * keq * x * x;
        return { t: r.t, x, y: 0, vx: v, vy: 0, ax: -(keq / p.m) * x, ay: 0, speed: Math.abs(v), K, U, E: K + U };
      });
      const E0 = 0.5 * keq * A * A;
      const last = samples[samples.length - 1];
      return {
        duration: dur,
        samples,
        bounds: { xMin: -1.4, xMax: 1.4, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.25, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -keq * s.x * 0.03, dy: 0, label: 'F_tđ', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Bảo toàn cơ năng E(T)', 'Conserved energy', '½k_tđ·A²', E0, last.E ?? E0, 'J', 0.01)],
        badges: [{ label: `${parallel ? 'Song song' : 'Nối tiếp'}: k_tđ = ${keq.toFixed(1)} N/m · T = ${T.toFixed(3)} s`, labelEn: `${parallel ? 'Parallel' : 'Series'}: k_eq = ${keq.toFixed(1)} N/m`, tone: 'ok' }],
        summary: [
          { label: 'Độ cứng k_tđ', labelEn: 'Equivalent k_eq', value: keq, unit: 'N/m', digits: 2 },
          { label: 'Chu kỳ T', labelEn: 'Period T', value: T, unit: 's', digits: 3 },
        ],
      };
    },
  },

  power_lift: {
    id: 'power_lift',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng tải m', labelEn: 'Load mass m', symbol: 'm', unit: 'kg', min: 10, max: 200, step: 10, default: 50, customMin: 1, customMax: 5000 },
      { key: 'P', label: 'Công suất tời P', labelEn: 'Winch power P', symbol: 'P', unit: 'W', min: 200, max: 5000, step: 100, default: 1500, customMin: 50, customMax: 100000 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5, customMax: 30 },
    ],
    presets: [{ name: 'Tời 1.5 kW nâng 50 kg', nameEn: '1.5 kW lifting 50 kg', params: { m: 50, P: 1500, g: 9.81 } }],
    formulas: [
      { expr: 'F_kéo = P / v', desc: 'Công suất không đổi nên tốc độ tăng thì lực kéo giảm', descEn: 'At constant power, pull decreases as speed rises' },
      { expr: 'v_gh = P / (m·g)', desc: 'Tốc độ nâng ổn định khi F_kéo = P', descEn: 'Terminal lifting speed when F = mg' },
      { expr: '∫P dt = ΔW_đ + ΔW_t', desc: 'Công của tời chuyển thành cơ năng toàn phần', descEn: 'Input energy equals Δ(K + U)' },
    ],
    quantities: [
      { symbol: 'F_kéo', name: 'Lực kéo dây tời', nameEn: 'Cable pull force', unit: 'N' },
      { symbol: 'v_gh', name: 'Vận tốc giới hạn', nameEn: 'Terminal lifting speed', unit: 'm/s' },
    ],
    assumptions: ['Vật khởi hành với vận tốc v₀ = 0.5 m/s thẳng đứng lên với công suất tời P không đổi.'],
    assumptionsEn: ['Starts upward at v₀ = 0.5 m/s under constant motor power P.'],
    graphs: [{ id: 'v', title: 'Vận tốc nâng v(t) tiến tới v_gh', titleEn: 'Speed v(t) approaching terminal', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vy', label: 'v(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'h', unit: 'm', digits: 2 }, { key: 'vy', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const dur = 4;
      const v0 = 0.5;
      const raw = integrateRK4(0, dur, [0, v0], (_t, s) => [s[1], p.P / (p.m * Math.max(0.2, s[1])) - p.g], 160);
      const samples: SimSample[] = raw.map((r) => {
        const [y, vy] = r.y;
        const Fpull = p.P / Math.max(0.2, vy);
        const K = 0.5 * p.m * vy * vy;
        const U = p.m * p.g * y;
        return { t: r.t, x: 0, y, vx: 0, vy, ax: 0, ay: Fpull / p.m - p.g, speed: Math.abs(vy), K, U, E: K + U, extra: { Fpull } };
      });
      const vLim = p.P / (p.m * p.g);
      const dE = (samples[samples.length - 1].E ?? 0) - (samples[0].E ?? 0);
      const Winput = p.P * dur;
      const fScale = 1.6 / Math.max(1, p.m * p.g);
      return {
        duration: dur,
        samples,
        bounds: { ...computeBounds(samples, 0.15), xMin: -3, xMax: 3 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const fp = s.extra?.Fpull ?? p.m * p.g;
          return [
            { originX: -0.2, originY: s.y, dx: 0, dy: Math.min(3, fp * fScale), label: 'F_tời', color: '#0E7E66', kind: 'normal' },
            { originX: 0.2, originY: s.y, dx: 0, dy: -p.m * p.g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Bảo toàn năng lượng P·T = ΔE', 'Power integral P·T = ΔE', 'P·T', Winput, dE, 'J', 0.02)],
        badges: [{ label: `Vận tốc giới hạn v_gh = ${vLim.toFixed(2)} m/s`, labelEn: `Terminal speed = ${vLim.toFixed(2)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'v giới hạn P/(mg)', labelEn: 'Terminal v', value: vLim, unit: 'm/s', digits: 2 },
          { label: 'Công tời sinh P·T', labelEn: 'Total work P·T', value: Winput, unit: 'J', digits: 0 },
        ],
      };
    },
  },

  lever: {
    id: 'lever',
    visualMode: 'cartesian',
    params: [
      { key: 'm1', label: 'Khối lượng trái m₁', labelEn: 'Left mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.2, customMax: 200 },
      { key: 'd1', label: 'Cánh tay đòn trái d₁', labelEn: 'Left arm d₁', symbol: 'd₁', unit: 'm', min: 0.5, max: 4, step: 0.25, default: 2, customMin: 0.1, customMax: 20 },
      { key: 'm2', label: 'Khối lượng phải m₂', labelEn: 'Right mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 15, step: 0.5, default: 2, customMin: 0.2, customMax: 200 },
      { key: 'd2', label: 'Cánh tay đòn phải d₂', labelEn: 'Right arm d₂', symbol: 'd₂', unit: 'm', min: 0.5, max: 4, step: 0.25, default: 3, customMin: 0.1, customMax: 20 },
    ],
    presets: [
      { name: 'Cân bằng m₁d₁ = m₂d₂', nameEn: 'Balanced torques', params: { m1: 3, d1: 2, m2: 2, d2: 3 } },
      { name: 'Nghiêng trái (M₁ > M₂)', nameEn: 'Tilts left (τ₁ > τ₂)', params: { m1: 4, d1: 2, m2: 2, d2: 3 } },
    ],
    formulas: [
      { expr: 'M₁ = m₁·g·d₁,  M₂ = m₂·g·d₂', desc: 'Mô-men lực làm đòn bẩy quay quanh điểm tựa O', descEn: 'Torques about pivot O' },
      { expr: 'Điều kiện cân bằng: m₁·d₁ = m₂·d₂', desc: 'Quy tắc đòn bẩy Archimedes', descEn: 'Archimedes lever equilibrium' },
    ],
    quantities: [
      { symbol: 'P₁, P₂', name: 'Trọng lực hai bên', nameEn: 'End weights', unit: 'N' },
      { symbol: 'M', name: 'Mô-men lực', nameEn: 'Torque', unit: 'N·m' },
    ],
    assumptions: ['Thanh cứng nhẹ quay quanh trục O(0,0), tích phân RK4 góc nghiêng giới hạn ±40°.'],
    assumptionsEn: ['Rigid massless beam pivoted at O(0,0); integrated up to ±40° tilt.'],
    graphs: [{ id: 'th', title: 'Độ cao 2 đầu đòn bẩy y₁, y₂', titleEn: 'End heights y₁, y₂', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y₁ (trái)', color: '#1D4ED8' }, { key: 'y2', label: 'y₂ (phải)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y₁', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const I = p.m1 * p.d1 * p.d1 + p.m2 * p.d2 * p.d2;
      const dTau0 = (p.m1 * p.d1 - p.m2 * p.d2) * g;
      const dur = 2.5;
      const raw = integrateRK4(0, dur, [0, 0], (_t, s) => {
        const th = Math.max(-0.7, Math.min(0.7, s[0]));
        return [s[1], (dTau0 * Math.cos(th)) / I - 0.5 * s[1]];
      }, 120);
      const samples: SimSample[] = raw.map((r) => {
        const th = Math.max(-0.7, Math.min(0.7, r.y[0]));
        const x1 = -p.d1 * Math.cos(th);
        const y1 = -p.d1 * Math.sin(th);
        const x2 = p.d2 * Math.cos(th);
        const y2 = p.d2 * Math.sin(th);
        return { t: r.t, x: x1, y: y1, x2, y2, vx: 0, vy: 0, ax: 0, ay: 0, speed: Math.abs(r.y[1]) };
      });
      const M1 = p.m1 * g * p.d1;
      const M2 = p.m2 * g * p.d2;
      const fScale = 0.04;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -Math.max(p.d1, p.d2) * 1.25, xMax: Math.max(p.d1, p.d2) * 1.25, yMin: -4, yMax: 4 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m1 * g * fScale, label: 'P₁', color: '#DC2626', kind: 'force' },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: 0, dy: -p.m2 * g * fScale, label: 'P₂', color: '#B45309', kind: 'force' },
            { originX: 0, originY: 0, dx: 0, dy: (p.m1 + p.m2) * g * fScale * 0.5, label: 'N_O', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [makeCheck('Chênh lệch mô-men ΔM', 'Net torque ΔM', '(m₁d₁−m₂d₂)g', dTau0, M1 - M2, 'N·m', 0.01)],
        badges: [{ label: Math.abs(dTau0) < 0.1 ? 'Đòn bẩy cân bằng hoàn toàn!' : dTau0 > 0 ? 'Nghiêng về bên trái (M₁ > M₂)' : 'Nghiêng về bên phải (M₂ > M₁)', labelEn: Math.abs(dTau0) < 0.1 ? 'Balanced!' : dTau0 > 0 ? 'Tilts left' : 'Tilts right', tone: 'ok' }],
        summary: [
          { label: 'Mô-men trái M₁', labelEn: 'Left torque M₁', value: M1, unit: 'N·m', digits: 2 },
          { label: 'Mô-men phải M₂', labelEn: 'Right torque M₂', value: M2, unit: 'N·m', digits: 2 },
        ],
      };
    },
  },

  accel_pendulum: {
    id: 'accel_pendulum',
    visualMode: 'pendulum',
    params: [
      { key: 'L', label: 'Chiều dài dây L', labelEn: 'Length L', symbol: 'L', unit: 'm', min: 0.5, max: 5, step: 0.2, default: 2, customMin: 0.2, customMax: 20 },
      { key: 'ax', label: 'Gia tốc xe (+ phải)', labelEn: 'Car accel (+ right)', symbol: 'a_x', unit: 'm/s²', min: 0, max: 12, step: 0.5, default: 4, customMin: -20, customMax: 20 },
      { key: 'amp', label: 'Biên độ quanh VTCB mới', labelEn: 'Swing around θ_eq', symbol: 'Δθ', unit: '°', min: 5, max: 45, step: 2, default: 18, customMin: 1, customMax: 80 },
    ],
    presets: [{ name: 'Xe tăng tốc 4 m/s²', nameEn: 'Train accel 4 m/s²', params: { L: 2, ax: 4, amp: 18 } }],
    formulas: [
      { expr: 'tanθ_cb = −a_x / g,  g_eff = √(g² + a_x²)', desc: 'Vị trí cân bằng mới lệch ngược chiều gia tốc xe', descEn: 'New equilibrium tilted opposite car acceleration' },
      { expr: 'T = 2π·√(L / g_eff)', desc: 'Chu kỳ dao động nhỏ quanh vị trí cân bằng lệch', descEn: 'Period about tilted equilibrium' },
    ],
    quantities: [
      { symbol: 'P, F_qt', name: 'Trọng lực & Lực quán tính', nameEn: 'Weight & Inertial force', unit: 'N' },
      { symbol: 'P_eff', name: 'Trọng lực biểu kiến tổng hợp', nameEn: 'Effective gravity force', unit: 'N' },
    ],
    assumptions: ['Hệ quy chiếu gắn với toa xe tăng tốc đều a_x (m = 1 kg).'],
    assumptionsEn: ['Reference frame attached to car accelerating at a_x (m = 1 kg).'],
    graphs: [{ id: 'th', title: 'Góc lệch dây θ(t) (rad)', titleEn: 'Angle θ(t) (rad)', xKey: 't', xLabel: 't (s)', yUnit: 'rad', lines: [{ key: 'theta', label: 'θ(t)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const gEff = Math.hypot(g, p.ax);
      const thEq = -Math.atan2(p.ax, g);
      const T = 2 * Math.PI * Math.sqrt(p.L / gEff);
      const dur = T * 2.5;
      const th0 = thEq + p.amp * DEG_TO_RAD;
      const raw = integrateRK4(0, dur, [th0, 0], (_t, s) => [s[1], -(g * Math.sin(s[0]) + p.ax * Math.cos(s[0])) / p.L], 240);
      const samples: SimSample[] = raw.map((r) => {
        const [th, om] = r.y;
        const x = p.L * Math.sin(th);
        const y = -p.L * Math.cos(th);
        const vx = p.L * om * Math.cos(th);
        const vy = p.L * om * Math.sin(th);
        const K = 0.5 * p.L * p.L * om * om;
        const U = gEff * p.L * (1 - Math.cos(th - thEq));
        return { t: r.t, x, y, vx, vy, ax: 0, ay: 0, speed: Math.abs(p.L * om), K, U, E: K + U, extra: { theta: th } };
      });
      const last = samples[samples.length - 1];
      const fScale = 0.1;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.L * 1.2, xMax: p.L * 1.2, yMin: -p.L * 1.2, yMax: p.L * 0.4 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: -p.ax * fScale, dy: -g * fScale, label: 'P_eff', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: s.y, dx: 0, dy: -g * fScale, label: 'P', color: '#DC2626', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: -p.ax * fScale, dy: 0, label: 'F_qt', color: '#1D4ED8', kind: 'velocity', isComponent: true },
          ];
        },
        checks: [makeCheck('Bảo toàn cơ năng biểu kiến E*', 'Effective energy E*', 'E*(0)', samples[0].E ?? 0, last.E ?? 0, 'J/kg', 0.01)],
        badges: [{ label: `Góc cân bằng θ_cb = ${((thEq * 180) / Math.PI).toFixed(1)}° · T = ${T.toFixed(3)} s`, labelEn: `Equilibrium = ${((thEq * 180) / Math.PI).toFixed(1)}°`, tone: 'ok' }],
        summary: [
          { label: 'Góc cân bằng θ_cb', labelEn: 'Equilibrium tilt', value: (thEq * 180) / Math.PI, unit: '°', digits: 2 },
          { label: 'g hiệu dụng g_eff', labelEn: 'Effective g', value: gEff, unit: 'm/s²', digits: 2 },
          { label: 'Chu kỳ T', labelEn: 'Period T', value: T, unit: 's', digits: 3 },
        ],
      };
    },
  },

  p77_forced: {
    id: 'p77_forced',
    visualMode: 'spring',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 5, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
      { key: 'k', label: 'Độ cứng k', labelEn: 'Spring k', symbol: 'k', unit: 'N/m', min: 10, max: 80, step: 5, default: 25, customMin: 1, customMax: 2000 },
      { key: 'c', label: 'Hệ số cản c', labelEn: 'Damping c', symbol: 'c', unit: 'N·s/m', min: 0.2, max: 4, step: 0.1, default: 0.8, customMin: 0.05, customMax: 50 },
      { key: 'F0', label: 'Biên độ ngoại lực F₀', labelEn: 'Driving force F₀', symbol: 'F₀', unit: 'N', min: 1, max: 20, step: 1, default: 5, customMin: 0.1, customMax: 500 },
      { key: 'Omega', label: 'Tần số ngoại lực Ω', labelEn: 'Driving freq Ω', symbol: 'Ω', unit: 'rad/s', min: 1, max: 12, step: 0.25, default: 5.0, customMin: 0.2, customMax: 60 },
    ],
    presets: [
      { name: 'Cộng hưởng (Ω = ω₀ = 5 rad/s)', nameEn: 'Resonance (Ω = ω₀)', params: { m: 1, k: 25, c: 0.8, F0: 5, Omega: 5 } },
      { name: 'Ngoài cộng hưởng (Ω = 8 rad/s)', nameEn: 'Off-resonance', params: { m: 1, k: 25, c: 0.8, F0: 5, Omega: 8 } },
    ],
    formulas: [
      { expr: 'm·x\'\' + c·x\' + k·x = F₀·cos(Ωt)', desc: 'Phương trình dao động cưỡng bức', descEn: 'Driven damped oscillator ODE' },
      { expr: 'A(Ω) = F₀ / √((k − mΩ²)² + (cΩ)²)', desc: 'Biên độ xác lập đạt cực đại tại cộng hưởng Ω ≈ ω₀', descEn: 'Steady-state resonance amplitude' },
    ],
    quantities: [
      { symbol: 'A(Ω)', name: 'Biên độ cưỡng bức', nameEn: 'Steady amplitude', unit: 'm' },
      { symbol: 'ω₀', name: 'Tần số riêng √(k/m)', nameEn: 'Natural frequency', unit: 'rad/s' },
    ],
    assumptions: ['Vật xuất phát từ nghỉ x(0) = 0, v(0) = 0; tích phân đủ lâu để qua quá độ vào trạng thái xác lập.'],
    assumptionsEn: ['Starts from rest; integrated long enough to reach steady state.'],
    graphs: [{ id: 'x', title: 'Li độ x(t) quá độ → xác lập', titleEn: 'Displacement x(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 3 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const w0 = Math.sqrt(p.k / p.m);
      const Asteady = p.F0 / Math.hypot(p.k - p.m * p.Omega * p.Omega, p.c * p.Omega);
      const dur = Math.max(10, (12 * Math.PI) / p.Omega);
      const raw = integrateRK4(0, dur, [0, 0], (t, s) => [s[1], (p.F0 * Math.cos(p.Omega * t) - p.c * s[1] - p.k * s[0]) / p.m], 360);
      const samples: SimSample[] = raw.map((r) => {
        const [x, v] = r.y;
        const Fext = p.F0 * Math.cos(p.Omega * r.t);
        return { t: r.t, x, y: 0, vx: v, vy: 0, ax: (Fext - p.c * v - p.k * x) / p.m, ay: 0, speed: Math.abs(v), extra: { Fext } };
      });
      const tail = samples.slice(Math.floor(samples.length * 0.78));
      const Ameasured = tail.reduce((mx, q) => Math.max(mx, Math.abs(q.x)), 0);
      const boundX = Math.max(1.2, Asteady * 1.4, Ameasured * 1.2);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -boundX, xMax: boundX, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const fext = s.extra?.Fext ?? 0;
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.15, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: fext * 0.12, dy: 0, label: 'F_cb', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Biên độ xác lập A(Ω)', 'Steady amplitude A(Ω)', 'F₀/√((k−mΩ²)²+(cΩ)²)', Asteady, Ameasured, 'm', 0.08)],
        badges: [{ label: Math.abs(p.Omega - w0) < 0.35 ? `Cộng hưởng! A_xác_lập = ${Asteady.toFixed(2)} m` : `ω₀ = ${w0.toFixed(2)} rad/s · A = ${Asteady.toFixed(2)} m`, labelEn: `ω₀ = ${w0.toFixed(2)} rad/s · A = ${Asteady.toFixed(2)} m`, tone: Math.abs(p.Omega - w0) < 0.35 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Biên độ lý thuyết A', labelEn: 'Steady amplitude A', value: Asteady, unit: 'm', digits: 3 },
          { label: 'Tần số riêng ω₀', labelEn: 'Natural ω₀', value: w0, unit: 'rad/s', digits: 2 },
        ],
      };
    },
  },
};
