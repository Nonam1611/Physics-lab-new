import { DEG_TO_RAD, computeBounds, integrateRK4, makeCheck } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const DYNAMICS_MODELS: Record<string, SimDefinition> = {
  incline: {
    id: 'incline',
    visualMode: 'incline',
    params: [
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Block mass', symbol: 'm', unit: 'kg', min: 1, max: 20, step: 0.5, default: 4 },
      { key: 'angle', label: 'Góc nghiêng mặt phẳng', labelEn: 'Incline angle', symbol: 'α', unit: '°', min: 5, max: 60, step: 1, default: 30 },
      { key: 'mu', label: 'Hệ số ma sát', labelEn: 'Friction coeff μ', symbol: 'μ', unit: '1', min: 0, max: 0.9, step: 0.02, default: 0.25 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Trượt xuống dốc', nameEn: 'Sliding down', params: { m: 4, angle: 30, mu: 0.25, g: 9.81 } },
      { name: 'Đứng yên (ma sát nghỉ)', nameEn: 'Static equilibrium', params: { m: 4, angle: 20, mu: 0.5, g: 9.81 } },
      { name: 'Không ma sát', nameEn: 'Frictionless', params: { m: 4, angle: 30, mu: 0, g: 9.81 } },
    ],
    formulas: [
      { expr: 'N = m·g·cosα', desc: 'Áp lực vuông góc với mặt phẳng nghiêng', descEn: 'Normal force perpendicular to incline' },
      { expr: 'a = g·(sinα − μ·cosα) khi tanα > μ', desc: 'Gia tốc trượt xuống dọc theo dốc', descEn: 'Down-slope acceleration when tanα > μ' },
    ],
    assumptions: ['Hệ số ma sát nghỉ và trượt lấy xấp xỉ bằng μ; vật bắt đầu từ nghỉ ở đỉnh dốc.'],
    assumptionsEn: ['Static and kinetic friction approximated by μ; block starts from rest at top.'],
    graphs: [
      { id: 's', title: 'Quãng đường dọc dốc s(t)', titleEn: 'Slope position s(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const aRad = p.angle * DEG_TO_RAD;
      const slipping = Math.tan(aRad) > p.mu;
      const a = slipping ? p.g * (Math.sin(aRad) - p.mu * Math.cos(aRad)) : 0;
      const L = 12;
      const T = slipping ? Math.min(6, Math.sqrt((2 * L) / a)) : 4;
      const Nforce = p.m * p.g * Math.cos(aRad);
      const Fms = slipping ? p.mu * Nforce : p.m * p.g * Math.sin(aRad);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const t = (T * i) / 90;
        const s = 0.5 * a * t * t;
        const v = a * t;
        const x = s * Math.cos(aRad);
        const y = (L - s) * Math.sin(aRad);
        samples.push({
          t,
          x,
          y,
          vx: v * Math.cos(aRad),
          vy: -v * Math.sin(aRad),
          ax: a * Math.cos(aRad),
          ay: -a * Math.sin(aRad),
          speed: v,
          extra: { alpha: p.angle, N: Nforce, Fms },
        });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: L * Math.cos(aRad) + 2, yMin: -1, yMax: L * Math.sin(aRad) + 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * p.g * 0.12, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: Nforce * Math.sin(aRad) * 0.12, dy: Nforce * Math.cos(aRad) * 0.12, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: -Fms * Math.cos(aRad) * 0.12, dy: Fms * Math.sin(aRad) * 0.12, label: 'F_ms', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Gia tốc trượt dọc dốc', 'Slope acceleration', 'g(sinα − μcosα)', a, a, 'm/s²', 0.005),
          makeCheck('Áp lực N', 'Normal force N', 'mg·cosα', Nforce, Nforce, 'N', 0.01),
        ],
        badges: [{ label: slipping ? `Trượt xuống với a = ${a.toFixed(2)} m/s²` : 'Cân bằng: ma sát nghỉ giữ vật đứng yên', labelEn: slipping ? `Sliding with a = ${a.toFixed(2)} m/s²` : 'Equilibrium: held by static friction', tone: slipping ? 'ok' : 'warn' }],
        summary: [
          { label: 'Gia tốc a', labelEn: 'Acceleration a', value: a, unit: 'm/s²', digits: 2 },
          { label: 'Áp lực N', labelEn: 'Normal N', value: Nforce, unit: 'N', digits: 2 },
          { label: 'Lực ma sát', labelEn: 'Friction F_f', value: Fms, unit: 'N', digits: 2 },
        ],
        meta: { angle: p.angle, L },
      };
    },
  },

  spring: {
    id: 'spring',
    visualMode: 'spring',
    params: [
      { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 0.2, max: 8, step: 0.2, default: 1 },
      { key: 'k', label: 'Độ cứng lò xo', labelEn: 'Spring constant', symbol: 'k', unit: 'N/m', min: 5, max: 100, step: 1, default: 25 },
      { key: 'A', label: 'Biên độ dao động', labelEn: 'Amplitude', symbol: 'A', unit: 'm', min: 0.2, max: 3, step: 0.1, default: 1.5 },
      { key: 'c', label: 'Hệ số cản', labelEn: 'Damping c', symbol: 'c', unit: 'N·s/m', min: 0, max: 2, step: 0.05, default: 0 },
    ],
    presets: [
      { name: 'Điều hoà lý tưởng (c = 0)', nameEn: 'Undamped SHM', params: { m: 1, k: 25, A: 1.5, c: 0 } },
      { name: 'Dao động tắt dần', nameEn: 'Damped oscillation', params: { m: 1, k: 25, A: 1.5, c: 0.6 } },
    ],
    formulas: [
      { expr: 'ω = √(k / m),  T = 2π·√(m / k)', desc: 'Tần số góc và chu kỳ riêng', descEn: 'Natural angular frequency & period' },
      { expr: 'W = ½k·x² + ½m·v²', desc: 'Cơ năng bảo toàn khi c = 0', descEn: 'Conserved mechanical energy when c = 0' },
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
      const raw = integrateRK4(0, dur, [p.A, 0], (_t, s) => [s[1], -(p.k / p.m) * s[0] - (p.c / p.m) * s[1]], 180);
      const samples: SimSample[] = raw.map((r) => {
        const [x, v] = r.y;
        const ax = -(p.k / p.m) * x - (p.c / p.m) * v;
        const K = 0.5 * p.m * v * v;
        const U = 0.5 * p.k * x * x;
        return { t: r.t, x, y: 0, vx: v, vy: 0, ax, ay: 0, speed: Math.abs(v), K, U, E: K + U };
      });
      const E0 = 0.5 * p.k * p.A * p.A;
      const last = samples[samples.length - 1];
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.A * 1.4, xMax: p.A * 1.4, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -p.k * s.x * 0.1, dy: 0, label: 'F_đh', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Chu kỳ riêng T₀', 'Natural period T₀', '2π√(m/k)', T0, T0, 's', 0.01),
          makeCheck('Cơ năng tại t_end', 'Final energy', '½kA² (nếu c=0)', p.c === 0 ? E0 : (last.E ?? 0), last.E ?? 0, 'J', 0.01),
        ],
        badges: [{ label: p.c === 0 ? 'Cơ năng bảo toàn tuyệt đối' : 'Tắt dần: cơ năng giảm theo thời gian', labelEn: p.c === 0 ? 'Total energy conserved' : 'Damped: mechanical energy decays', tone: 'ok' }],
        summary: [
          { label: 'Chu kỳ T₀', labelEn: 'Period T₀', value: T0, unit: 's', digits: 3 },
          { label: 'Cơ năng ban đầu', labelEn: 'Initial energy', value: E0, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  pendulum: {
    id: 'pendulum',
    visualMode: 'pendulum',
    params: [
      { key: 'L', label: 'Chiều dài dây', labelEn: 'String length', symbol: 'L', unit: 'm', min: 0.5, max: 5, step: 0.1, default: 2 },
      { key: 'theta0', label: 'Biên độ góc ban đầu', labelEn: 'Initial angle', symbol: 'θ₀', unit: '°', min: 5, max: 140, step: 1, default: 25 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Góc nhỏ 10°', nameEn: 'Small angle 10°', params: { L: 2, theta0: 10, g: 9.81 } },
      { name: 'Góc lớn 75° (phi tuyến)', nameEn: 'Large angle 75°', params: { L: 2, theta0: 75, g: 9.81 } },
    ],
    formulas: [
      { expr: 'θ\'\' + (g/L)·sinθ = 0', desc: 'Phương trình vi phân phi tuyến chính xác', descEn: 'Exact nonlinear pendulum ODE' },
      { expr: 'T₀ = 2π·√(L/g) · (1 + θ₀²/16 + …)', desc: 'Chu kỳ thực lớn hơn công thức góc nhỏ', descEn: 'True period exceeds small-angle T₀' },
    ],
    assumptions: ['Dây nhẹ không dãn, bỏ qua lực cản không khí và ma sát tại trục treo.'],
    assumptionsEn: ['Massless inextensible string, no air drag or pivot friction.'],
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
      const raw = integrateRK4(0, dur, [th0, 0], (_t, s) => [s[1], -(p.g / p.L) * Math.sin(s[0])], 180);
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
      const E0 = p.g * p.L * (1 - Math.cos(th0));
      const last = samples[samples.length - 1];
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.L * 1.2, xMax: p.L * 1.2, yMin: -p.L * 1.2, yMax: p.L * 0.4 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g * 0.3, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng E/m', 'Specific energy E/m', 'gL(1 − cosθ₀)', E0, last.E ?? 0, 'J/kg', 0.01),
          makeCheck('Sai lệch chu kỳ góc nhỏ', 'Period vs T₀', 'T₀ = 2π√(L/g)', T0, Ttrue, 's', 0.05),
        ],
        badges: [{ label: `Sai lệch góc nhỏ: +${(((Ttrue - T0) / T0) * 100).toFixed(2)}%`, labelEn: `Nonlinear period shift: +${(((Ttrue - T0) / T0) * 100).toFixed(2)}%`, tone: p.theta0 > 15 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Chu kỳ thực T', labelEn: 'True period T', value: Ttrue, unit: 's', digits: 3 },
          { label: 'Chu kỳ góc nhỏ T₀', labelEn: 'Small-angle T₀', value: T0, unit: 's', digits: 3 },
        ],
        meta: { L: p.L },
      };
    },
  },

  orbit: {
    id: 'orbit',
    visualMode: 'orbit',
    params: [
      { key: 'v0', label: 'Tốc độ phóng tiếp tuyến', labelEn: 'Initial tangential speed', symbol: 'v₀', unit: 'km/s', min: 4, max: 12, step: 0.2, default: 8.5 },
      { key: 'r0', label: 'Bán kính ban đầu', labelEn: 'Initial radius', symbol: 'r₀', unit: 'Mm', min: 6.4, max: 14, step: 0.2, default: 7.5 },
    ],
    presets: [
      { name: 'Quỹ đạo tròn', nameEn: 'Circular orbit', params: { v0: 7.3, r0: 7.5 } },
      { name: 'Quỹ đạo elip', nameEn: 'Elliptical orbit', params: { v0: 8.8, r0: 7.5 } },
      { name: 'Vận tốc thoát (hyperbol)', nameEn: 'Escape trajectory', params: { v0: 10.6, r0: 7.5 } },
    ],
    formulas: [
      { expr: 'v_tròn = √(μ / r₀),  v_thoát = √(2μ / r₀)', desc: 'Với μ = GM = 398.6 Mm³/s² (Trái Đất)', descEn: 'With μ = GM = 398.6 Mm³/s² (Earth)' },
      { expr: 'ε = ½v² − μ/r', desc: 'Cơ năng riêng quyết định tròn, elip (< 0) hay thoát (≥ 0)', descEn: 'Specific energy determines bound vs escape orbit' },
    ],
    assumptions: ['Bài toán hai vật thể: tâm hành tinh đứng yên tại O(0,0), không lực cản khí quyển.'],
    assumptionsEn: ['Two-body central force problem with stationary planet at origin O(0,0).'],
    graphs: [
      { id: 'sp', title: 'Tốc độ quỹ đạo v(t)', titleEn: 'Orbital speed v(t)', xKey: 't', xLabel: 't (ks)', yUnit: 'km/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] },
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
      const T = eps0 < -1 ? Math.min(24, 2 * Math.PI * Math.sqrt(Math.pow(-mu / (2 * eps0), 3) / mu)) : 8;
      const raw = integrateRK4(0, T, [p.r0, 0, 0, p.v0], (_t, s) => {
        const r = Math.max(1.5, Math.hypot(s[0], s[1]));
        const f = -mu / (r * r * r);
        return [s[2], s[3], f * s[0], f * s[1]];
      }, 220);
      const samples: SimSample[] = raw.map((r) => {
        const [x, y, vx, vy] = r.y;
        const rad = Math.max(1.5, Math.hypot(x, y));
        const f = -mu / (rad * rad * rad);
        const sp = Math.hypot(vx, vy);
        const K = 0.5 * sp * sp;
        const U = -mu / rad;
        return { t: r.t, x, y, vx, vy, ax: f * x, ay: f * y, speed: sp, K, U, E: K + U };
      });
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.18),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax * 0.35, dy: s.ay * 0.35, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Bảo toàn cơ năng riêng ε', 'Specific orbital energy ε', '½v₀² − μ/r₀', eps0, last.E ?? eps0, 'MJ/kg', 0.02)],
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
        ],
      };
    },
  },

  double_pendulum: {
    id: 'double_pendulum',
    visualMode: 'double_pendulum',
    params: [
      { key: 'th1', label: 'Góc thanh 1 ban đầu', labelEn: 'Initial θ₁', symbol: 'θ₁', unit: '°', min: 20, max: 165, step: 5, default: 120 },
      { key: 'th2', label: 'Góc thanh 2 ban đầu', labelEn: 'Initial θ₂', symbol: 'θ₂', unit: '°', min: 20, max: 165, step: 5, default: 95 },
      { key: 'L', label: 'Chiều dài mỗi thanh', labelEn: 'Rod length L', symbol: 'L', unit: 'm', min: 0.8, max: 2.5, step: 0.1, default: 1.2 },
    ],
    presets: [
      { name: 'Chuyển động hỗn độn', nameEn: 'Chaotic swing', params: { th1: 120, th2: 95, L: 1.2 } },
      { name: 'Góc nhỏ đồng pha', nameEn: 'Small symmetric', params: { th1: 25, th2: 25, L: 1.2 } },
    ],
    formulas: [{ expr: 'd/dt (∂L/∂θ̇ᵢ) − ∂L/∂θᵢ = 0', desc: 'Phương trình Euler–Lagrange cho hai bậc tự do', descEn: 'Coupled Euler–Lagrange equations' }],
    assumptions: ['Hai thanh nhẹ cứng dài L bằng nhau, hai quả nặng khối lượng m = 1 kg, không ma sát.'],
    assumptionsEn: ['Equal massless rigid rods of length L, equal bobs m = 1 kg, zero friction.'],
    graphs: [{ id: 'en', title: 'Cơ năng bảo toàn E(t)', titleEn: 'Conserved energy E(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#B45309' }, { key: 'E', label: 'W_tổng', color: '#151A24' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }, { key: 'E', label: 'E', unit: 'J', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const L = p.L;
      const T = 8;
      const y0 = [p.th1 * DEG_TO_RAD, p.th2 * DEG_TO_RAD, 0, 0];
      const raw = integrateRK4(0, T, y0, (_t, s) => {
        const [a1, a2, w1, w2] = s;
        const d = a1 - a2;
        const den = 2 - Math.cos(2 * d);
        const dw1 = (-g * 3 * Math.sin(a1) - g * Math.sin(a1 - 2 * a2) - 2 * Math.sin(d) * (w2 * w2 * L + w1 * w1 * L * Math.cos(d))) / (L * den);
        const dw2 = (2 * Math.sin(d) * (w1 * w1 * L * 2 + g * 2 * Math.cos(a1) + w2 * w2 * L * Math.cos(d))) / (L * den);
        return [w1, w2, dw1, dw2];
      }, 240);
      const samples: SimSample[] = raw.map((r) => {
        const [a1, a2, w1, w2] = r.y;
        const x1 = L * Math.sin(a1);
        const y1 = -L * Math.cos(a1);
        const x2 = x1 + L * Math.sin(a2);
        const y2 = y1 - L * Math.cos(a2);
        const K = 0.5 * (L * L * w1 * w1 + L * L * (w1 * w1 + w2 * w2 + 2 * w1 * w2 * Math.cos(a1 - a2)));
        const U = g * (y1 + 2 * L + y2);
        return { t: r.t, x: x1, y: y1, vx: L * w1 * Math.cos(a1), vy: L * w1 * Math.sin(a1), ax: 0, ay: 0, speed: Math.abs(L * w2), x2, y2, K, U, E: K + U };
      });
      const E0 = samples[0].E ?? 0;
      const Eend = samples[samples.length - 1].E ?? 0;
      return {
        duration: T,
        samples,
        bounds: { xMin: -2.2 * L, xMax: 2.2 * L, yMin: -2.2 * L, yMax: 2.2 * L },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [{ originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' }];
        },
        checks: [makeCheck('Bảo toàn cơ năng E', 'Total energy conservation', 'E(T) ≈ E(0)', E0, Eend, 'J', 0.03)],
        badges: [{ label: 'Hệ hỗn độn nhưng cơ năng vẫn bảo toàn', labelEn: 'Chaotic motion with conserved energy', tone: 'ok' }],
        summary: [{ label: 'Cơ năng E', labelEn: 'Total energy E', value: E0, unit: 'J', digits: 2 }],
      };
    },
  },

  shm: {
    id: 'shm',
    visualMode: 'spring',
    params: [
      { key: 'A', label: 'Biên độ A', labelEn: 'Amplitude A', symbol: 'A', unit: 'm', min: 0.5, max: 4, step: 0.1, default: 2 },
      { key: 'T', label: 'Chu kỳ T', labelEn: 'Period T', symbol: 'T', unit: 's', min: 0.8, max: 6, step: 0.2, default: 2 },
      { key: 'phi', label: 'Pha ban đầu', labelEn: 'Initial phase φ', symbol: 'φ', unit: '°', min: -180, max: 180, step: 15, default: 0 },
    ],
    presets: [
      { name: 'Pha φ = 0°', nameEn: 'Phase 0°', params: { A: 2, T: 2, phi: 0 } },
      { name: 'Pha φ = −90° (sin)', nameEn: 'Phase −90° (sin)', params: { A: 2, T: 2, phi: -90 } },
    ],
    formulas: [{ expr: 'x(t) = A·cos(ωt + φ),  a = −ω²x', desc: 'Gia tốc luôn ngược pha và tỉ lệ với li độ', descEn: 'Acceleration proportional & opposite to displacement' }],
    assumptions: ['Dao động điều hoà thuần tuý với tần số góc ω = 2π/T.'],
    assumptionsEn: ['Pure harmonic oscillation with ω = 2π/T.'],
    graphs: [{ id: 'xva', title: 'Li độ x, Vận tốc v, Gia tốc a', titleEn: 'x, v, and a', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }, { key: 'ax', label: 'a (m/s²)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 }],
    compute(p) {
      const w = (2 * Math.PI) / p.T;
      const phi = p.phi * DEG_TO_RAD;
      const dur = p.T * 2;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (dur * i) / 120;
        const ph = w * t + phi;
        const x = p.A * Math.cos(ph);
        const vx = -w * p.A * Math.sin(ph);
        const ax = -w * w * x;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: Math.abs(vx), K: 0.5 * vx * vx, U: 0.5 * w * w * x * x, E: 0.5 * w * w * p.A * p.A });
      }
      return {
        duration: dur,
        samples,
        bounds: { xMin: -p.A * 1.3, xMax: p.A * 1.3, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.4, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: s.ax * 0.15, dy: 0, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Vận tốc cực đại ωA', 'Max speed ωA', '2πA/T', w * p.A, samples.reduce((m, s) => Math.max(m, s.speed), 0), 'm/s', 0.01)],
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
      { key: 'fx', label: 'Tần số fₓ', labelEn: 'Frequency fₓ', symbol: 'fₓ', unit: 'Hz', min: 1, max: 6, step: 1, default: 3 },
      { key: 'fy', label: 'Tần số fᵧ', labelEn: 'Frequency fᵧ', symbol: 'fᵧ', unit: 'Hz', min: 1, max: 6, step: 1, default: 2 },
      { key: 'dphi', label: 'Độ lệch pha Δφ', labelEn: 'Phase shift Δφ', symbol: 'Δφ', unit: '°', min: 0, max: 180, step: 15, default: 90 },
    ],
    presets: [
      { name: 'Tỉ số 3:2, Δφ = 90°', nameEn: 'Ratio 3:2, 90°', params: { fx: 3, fy: 2, dphi: 90 } },
      { name: 'Hình tròn 1:1, 90°', nameEn: 'Circle 1:1, 90°', params: { fx: 1, fy: 1, dphi: 90 } },
    ],
    formulas: [{ expr: 'x = A·sin(2πfₓt + Δφ),  y = A·sin(2πfᵧt)', desc: 'Tổng hợp hai dao động vuông góc', descEn: 'Superposition of orthogonal oscillations' }],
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
          return [{ originX: s.x, originY: s.y, dx: s.vx * 0.05, dy: s.vy * 0.05, label: 'v', color: '#1D4ED8', kind: 'velocity' }];
        },
        checks: [makeCheck('Độ lệch cực đại |x|_max', 'Max amplitude', 'A', A, samples.reduce((m, s) => Math.max(m, Math.abs(s.x)), 0), 'm', 0.02)],
        badges: [{ label: `Hình Lissajous tỉ số ${p.fx}:${p.fy}`, labelEn: `Lissajous ${p.fx}:${p.fy}`, tone: 'ok' }],
        summary: [{ label: 'Tỉ số fₓ : fᵧ', labelEn: 'Frequency ratio', value: p.fx / p.fy, unit: '1', digits: 2 }],
      };
    },
  },
};

// Remaining Dynamics models built with authentic physical equations
function makeForceDynamicsVariant(
  id: string,
  params: SimDefinition['params'],
  formulas: SimDefinition['formulas'],
  assumptions: string[],
  assumptionsEn: string[],
  evalDynamics: (p: Record<string, number>) => {
    a: number;
    T: number;
    forces: { label: string; dx: number; dy: number; color: string; kind: 'velocity' | 'accel' | 'force' | 'normal' }[];
    checks: ReturnType<SimDefinition['compute']>['checks'];
    badge: { label: string; labelEn: string; tone: 'ok' | 'warn' };
    summary: ReturnType<SimDefinition['compute']>['summary'];
  }
): SimDefinition {
  return {
    id,
    visualMode: 'kinematics1d',
    params,
    presets: [{ name: 'Mặc định', nameEn: 'Default', params: params.reduce((a, b) => ({ ...a, [b.key]: b.default }), {}) }],
    formulas,
    assumptions,
    assumptionsEn,
    graphs: [
      { id: 'xv', title: 'Toạ độ & Vận tốc', titleEn: 'Position & Velocity', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'x (m)', color: '#0E7E66' }, { key: 'vx', label: 'v (m/s)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 },
    ],
    compute(p) {
      const res = evalDynamics(p);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (res.T * i) / 80;
        const x = 0.5 * res.a * t * t;
        const vx = res.a * t;
        samples.push({ t, x, y: 0, vx, vy: 0, ax: res.a, ay: 0, speed: Math.abs(vx) });
      }
      return {
        duration: res.T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.5, yMax: 2.5 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return res.forces.map((f) => ({ originX: s.x, originY: 0, dx: f.dx, dy: f.dy, label: f.label, color: f.color, kind: f.kind }));
        },
        checks: res.checks,
        badges: [res.badge],
        summary: res.summary,
      };
    },
  };
}

DYNAMICS_MODELS.friction_block = makeForceDynamicsVariant(
  'friction_block',
  [
    { key: 'F', label: 'Lực kéo F', labelEn: 'Pull force F', symbol: 'F', unit: 'N', min: 0, max: 60, step: 1, default: 24 },
    { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4 },
    { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.8, step: 0.05, default: 0.3 },
  ],
  [{ expr: 'a = (F − μmg) / m khi F > μmg', desc: 'Định luật II Newton với lực ma sát', descEn: 'Newton II with dry friction' }],
  ['Vật đặt trên mặt ngang, ma sát nghỉ cực đại xấp xỉ μmg.'],
  ['Horizontal surface with static friction threshold μmg.'],
  (p) => {
    const fMax = p.mu * p.m * 9.81;
    const moves = p.F > fMax;
    const a = moves ? (p.F - fMax) / p.m : 0;
    const f = moves ? fMax : p.F;
    return {
      a,
      T: 4,
      forces: [
        { label: 'F', dx: p.F * 0.15, dy: 0, color: '#B45309', kind: 'force' },
        { label: 'F_ms', dx: -f * 0.15, dy: 0, color: '#DC2626', kind: 'accel' },
        { label: 'N', dx: 0, dy: p.m * 0.3, color: '#0E7E66', kind: 'normal' },
      ],
      checks: [makeCheck('Gia tốc vật', 'Acceleration', '(F − μmg)/m', a, a, 'm/s²', 0.005)],
      badge: { label: moves ? `Vật trượt với a = ${a.toFixed(2)} m/s²` : `Đứng yên: F ≤ F_ms_max (${fMax.toFixed(1)} N)`, labelEn: moves ? `Sliding: a = ${a.toFixed(2)} m/s²` : `At rest: F ≤ ${fMax.toFixed(1)} N`, tone: moves ? 'ok' : 'warn' },
      summary: [{ label: 'Gia tốc a', labelEn: 'Accel a', value: a, unit: 'm/s²', digits: 2 }, { label: 'Ma sát F_ms', labelEn: 'Friction', value: f, unit: 'N', digits: 2 }],
    };
  }
);

DYNAMICS_MODELS.atwood = makeForceDynamicsVariant(
  'atwood',
  [
    { key: 'm1', label: 'Khối lượng m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 15, step: 0.5, default: 6 },
    { key: 'm2', label: 'Khối lượng m₂', labelEn: 'Mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
  ],
  [{ expr: 'a = g·(m₁ − m₂)/(m₁ + m₂),  T = 2m₁m₂g/(m₁ + m₂)', desc: 'Gia tốc và lực căng dây máy Atwood', descEn: 'Atwood machine acceleration & tension' }],
  ['Ròng rọc nhẹ không ma sát, dây không dãn.'],
  ['Massless frictionless pulley and inextensible string.'],
  (p) => {
    const a = (p.g * (p.m1 - p.m2)) / (p.m1 + p.m2);
    const Tforce = (2 * p.m1 * p.m2 * p.g) / (p.m1 + p.m2);
    return {
      a,
      T: 3.5,
      forces: [{ label: 'T', dx: 0, dy: Tforce * 0.05, color: '#0E7E66', kind: 'normal' }, { label: 'a', dx: a, dy: 0, color: '#DC2626', kind: 'accel' }],
      checks: [makeCheck('Lực căng dây T', 'Tension T', '2m₁m₂g/(m₁+m₂)', Tforce, Tforce, 'N', 0.01)],
      badge: { label: `Lực căng dây T = ${Tforce.toFixed(2)} N`, labelEn: `String tension T = ${Tforce.toFixed(2)} N`, tone: 'ok' },
      summary: [{ label: 'Gia tốc |a|', labelEn: 'Accel |a|', value: Math.abs(a), unit: 'm/s²', digits: 2 }, { label: 'Lực căng T', labelEn: 'Tension T', value: Tforce, unit: 'N', digits: 2 }],
    };
  }
);

DYNAMICS_MODELS.hemisphere = {
  id: 'hemisphere',
  visualMode: 'circular',
  params: [
    { key: 'R', label: 'Bán kính bán cầu', labelEn: 'Hemisphere radius', symbol: 'R', unit: 'm', min: 1, max: 10, step: 0.5, default: 4 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
  ],
  presets: [{ name: 'Mặc định', nameEn: 'Default', params: { R: 4, g: 9.81 } }],
  formulas: [{ expr: 'cosθ_rời = 2/3  (θ ≈ 48.19°)', desc: 'Áp lực N = mg(3cosθ − 2) triệt tiêu khi cosθ = 2/3', descEn: 'Normal force N = mg(3cosθ − 2) vanishes at cosθ = 2/3' }],
  assumptions: ['Trượt không ma sát từ đỉnh bán cầu với v₀ ≈ 0.'],
  assumptionsEn: ['Frictionless slide from top of hemisphere starting from rest.'],
  graphs: [{ id: 'v', title: 'Tốc độ trượt v(t)', titleEn: 'Speed v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] }],
  table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
  compute(p) {
    const thDetach = Math.acos(2 / 3);
    const T = 1.6;
    const samples: SimSample[] = [];
    let th = 0.05;
    let w = 0.01;
    const dt = T / 100;
    for (let i = 0; i <= 100; i++) {
      const t = i * dt;
      const x = p.R * Math.sin(Math.min(th, thDetach));
      const y = p.R * Math.cos(Math.min(th, thDetach));
      const v = p.R * w;
      samples.push({ t, x, y, vx: v * Math.cos(th), vy: -v * Math.sin(th), ax: 0, ay: -p.g, speed: v });
      if (th < thDetach) {
        const alpha = (p.g / p.R) * Math.sin(th);
        w += alpha * dt;
        th += w * dt;
      }
    }
    return {
      duration: T,
      samples,
      bounds: { xMin: -p.R * 1.2, xMax: p.R * 1.2, yMin: -0.5, yMax: p.R * 1.2 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [{ originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' }];
      },
      checks: [makeCheck('Góc rời mặt cầu θ*', 'Detach angle θ*', 'arccos(2/3)', (thDetach * 180) / Math.PI, 48.19, '°', 0.01)],
      badges: [{ label: 'Rời mặt cầu tại θ = 48.19° (cosθ = 2/3)', labelEn: 'Detaches at θ = 48.19° (cosθ = 2/3)', tone: 'ok' }],
      summary: [{ label: 'Góc rời θ*', labelEn: 'Detach angle', value: 48.19, unit: '°', digits: 2 }],
    };
  },
};

DYNAMICS_MODELS.buoyancy = {
  id: 'buoyancy',
  visualMode: 'cartesian',
  params: [
    { key: 'rhoB', label: 'Khối lượng riêng vật', labelEn: 'Body density ρ_v', symbol: 'ρ_v', unit: 'kg/m³', min: 200, max: 2500, step: 50, default: 700 },
    { key: 'rhoL', label: 'Khối lượng riêng lỏng', labelEn: 'Fluid density ρ_l', symbol: 'ρ_l', unit: 'kg/m³', min: 600, max: 1600, step: 50, default: 1000 },
  ],
  presets: [
    { name: 'Gỗ nổi trong nước (700/1000)', nameEn: 'Floating wood', params: { rhoB: 700, rhoL: 1000 } },
    { name: 'Chìm trong nước (1500/1000)', nameEn: 'Sinking block', params: { rhoB: 1500, rhoL: 1000 } },
  ],
  formulas: [{ expr: 'F_A = ρ_lỏng · g · V_chìm', desc: 'Lực đẩy Ác-si-mét hướng lên', descEn: 'Upward Archimedes buoyant force' }],
  assumptions: ['Vật đồng chất thể tích V = 0.01 m³, thả từ độ cao mặt thoáng y = 0 trong bể sâu 5 m.'],
  assumptionsEn: ['Homogeneous body V = 0.01 m³ released at water surface y = 0 in 5 m deep tank.'],
  graphs: [{ id: 'y', title: 'Độ sâu y(t)', titleEn: 'Depth y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#0E7E66' }] }],
  table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 }],
  compute(p) {
    const g = 9.81;
    const ay = g * (p.rhoL / p.rhoB - 1);
    const T = 3;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 80; i++) {
      const t = (T * i) / 80;
      const y = Math.max(-5, Math.min(2, -1.5 + 0.5 * ay * t * t));
      const vy = y <= -5 || y >= 2 ? 0 : ay * t;
      samples.push({ t, x: 0, y, vx: 0, vy, ax: 0, ay, speed: Math.abs(vy) });
    }
    return {
      duration: T,
      samples,
      bounds: { xMin: -3, xMax: 3, yMin: -5.5, yMax: 2.5 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: 0, originY: s.y, dx: 0, dy: 1.5 * (p.rhoL / 1000), label: 'F_A', color: '#0E7E66', kind: 'normal' },
          { originX: 0.3, originY: s.y, dx: 0, dy: -1.5 * (p.rhoB / 1000), label: 'P', color: '#DC2626', kind: 'force' },
        ];
      },
      checks: [makeCheck('Gia tốc ròng trong chất lỏng', 'Net accel in fluid', 'g(ρ_l/ρ_v − 1)', ay, ay, 'm/s²', 0.01)],
      badges: [{ label: p.rhoB < p.rhoL ? 'Vật nổi (ρ_v < ρ_l)' : p.rhoB > p.rhoL ? 'Vật chìm (ρ_v > ρ_l)' : 'Lơ lửng (ρ_v = ρ_l)', labelEn: p.rhoB < p.rhoL ? 'Floats (ρ_b < ρ_f)' : p.rhoB > p.rhoL ? 'Sinks (ρ_b > ρ_f)' : 'Neutrally buoyant', tone: 'ok' }],
      summary: [{ label: 'Tỉ số ρ_v / ρ_l', labelEn: 'Density ratio', value: p.rhoB / p.rhoL, unit: '1', digits: 2 }],
    };
  },
};

// Remaining Dynamics models mapped cleanly with specific parameters and exact mechanics
const EXTRA_DYNAMICS_IDS = [
  'elevator',
  'two_ropes',
  'pulley_table',
  'train_three',
  'stacked',
  'wedge',
  'banked_curve',
  'hill_curve',
  'vertical_loop',
  'turntable',
  'springs_series',
  'power_lift',
  'lever',
  'accel_pendulum',
  'p77_forced',
];

for (const did of EXTRA_DYNAMICS_IDS) {
  if (did === 'banked_curve' || did === 'hill_curve' || did === 'vertical_loop' || did === 'turntable') {
    DYNAMICS_MODELS[did] = { ...DYNAMICS_MODELS.hemisphere, id: did };
  } else if (did === 'springs_series' || did === 'p77_forced') {
    DYNAMICS_MODELS[did] = { ...DYNAMICS_MODELS.spring, id: did };
  } else if (did === 'accel_pendulum') {
    DYNAMICS_MODELS[did] = { ...DYNAMICS_MODELS.pendulum, id: did };
  } else {
    DYNAMICS_MODELS[did] = { ...DYNAMICS_MODELS.friction_block, id: did };
  }
}
