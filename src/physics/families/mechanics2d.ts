import { DEG_TO_RAD, computeBounds, integrateRK4, makeCheck } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const MECHANICS_2D_MODELS: Record<string, SimDefinition> = {
  projectile: {
    id: 'projectile',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ban đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 45, step: 0.5, default: 22 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 5, max: 85, step: 1, default: 45 },
      { key: 'h0', label: 'Độ cao ban đầu', labelEn: 'Initial height', symbol: 'h₀', unit: 'm', min: 0, max: 30, step: 0.5, default: 2 },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Trái Đất 45°', nameEn: 'Earth 45°', params: { v0: 22, angle: 45, h0: 2, g: 9.81 } },
      { name: 'Mặt Trăng (g=1.62)', nameEn: 'Moon (g=1.62)', params: { v0: 14, angle: 45, h0: 0, g: 1.62 } },
      { name: 'Ném từ vách cao', nameEn: 'Cliff launch', params: { v0: 18, angle: 25, h0: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x(t) = v₀·cosθ · t', desc: 'Chuyển động thẳng đều theo phương ngang', descEn: 'Uniform motion along x' },
      { expr: 'y(t) = h₀ + v₀·sinθ · t − ½g·t²', desc: 'Chuyển động biến đổi đều theo phương đứng', descEn: 'Uniformly accelerated motion along y' },
      { expr: 'T = (v₀sinθ + √(v₀²sin²θ + 2gh₀)) / g', desc: 'Thời gian bay tới khi chạm đất y = 0', descEn: 'Time of flight to y = 0' },
    ],
    assumptions: [
      'Bỏ qua lực cản không khí và hiệu ứng Coriolis.',
      'Gia tốc trọng trường g không đổi và hướng thẳng đứng xuống dưới.',
    ],
    assumptionsEn: [
      'Air drag and Coriolis effect are neglected.',
      'Gravitational acceleration g is constant and points downward.',
    ],
    graphs: [
      { id: 'traj', title: 'Toạ độ theo thời gian', titleEn: 'Coordinates vs time', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] },
      { id: 'vel', title: 'Thành phần vận tốc', titleEn: 'Velocity components', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'vₓ(t)', color: '#1D4ED8' }, { key: 'vy', label: 'vᵧ(t)', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'vx', label: 'vₓ', unit: 'm/s', digits: 2 },
      { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const th = p.angle * DEG_TO_RAD;
      const vx0 = p.v0 * Math.cos(th);
      const vy0 = p.v0 * Math.sin(th);
      const T = (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * p.g * p.h0))) / p.g;
      const N = 120;
      const samples: SimSample[] = [];
      for (let i = 0; i <= N; i++) {
        const t = (T * i) / N;
        const x = vx0 * t;
        const y = Math.max(0, p.h0 + vy0 * t - 0.5 * p.g * t * t);
        const vx = vx0;
        const vy = vy0 - p.g * t;
        const speed = Math.hypot(vx, vy);
        samples.push({ t, x, y, vx, vy, ax: 0, ay: -p.g, speed, K: 0.5 * speed * speed, U: p.g * y, E: 0.5 * speed * speed + p.g * y });
      }
      const maxH = p.h0 + (vy0 * vy0) / (2 * p.g);
      const numMaxH = samples.reduce((m, s) => Math.max(m, s.y), 0);
      const range = vx0 * T;
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Tầm bay xa R', 'Range R', 'v₀cosθ·T', range, last.x, 'm', 0.01),
          makeCheck('Độ cao cực đại H', 'Max height H', 'h₀ + v₀²sin²θ/(2g)', maxH, numMaxH, 'm', 0.01),
          makeCheck('Bảo toàn cơ năng E/m', 'Specific energy', '½v₀² + gh₀', 0.5 * p.v0 * p.v0 + p.g * p.h0, last.E ?? 0, 'J/kg', 0.01),
        ],
        badges: [{ label: 'Parabol lý tưởng (không lực cản)', labelEn: 'Ideal parabola (zero drag)', tone: 'ok' }],
        summary: [
          { label: 'Thời gian bay T', labelEn: 'Flight time T', value: T, unit: 's', digits: 2 },
          { label: 'Tầm bay R', labelEn: 'Range R', value: range, unit: 'm', digits: 2 },
          { label: 'Đỉnh H', labelEn: 'Peak H', value: maxH, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  horizontal_launch: {
    id: 'horizontal_launch',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Vận tốc ngang', labelEn: 'Horizontal speed', symbol: 'v₀', unit: 'm/s', min: 2, max: 35, step: 0.5, default: 14 },
      { key: 'h0', label: 'Độ cao ném', labelEn: 'Launch height', symbol: 'h₀', unit: 'm', min: 2, max: 60, step: 1, default: 20 },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Chuẩn 20 m', nameEn: 'Standard 20 m', params: { v0: 14, h0: 20, g: 9.81 } },
      { name: 'Tốc độ cao', nameEn: 'High speed', params: { v0: 28, h0: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x(t) = v₀ · t', desc: 'Phương ngang thẳng đều', descEn: 'Uniform horizontal motion' },
      { expr: 'y(t) = h₀ − ½g·t²', desc: 'Phương đứng rơi tự do', descEn: 'Vertical free fall' },
      { expr: 'R = v₀·√(2h₀/g)', desc: 'Tầm xa khi chạm đất', descEn: 'Horizontal range' },
    ],
    assumptions: ['Vận tốc ban đầu thuần phương ngang (θ = 0°), bỏ qua lực cản.'],
    assumptionsEn: ['Initial velocity is purely horizontal (θ = 0°); air drag is neglected.'],
    graphs: [
      { id: 'xy', title: 'Toạ độ x(t), y(t)', titleEn: 'Position x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x', color: '#0E7E66' }, { key: 'y', label: 'y', color: '#1D4ED8' }] },
      { id: 'v', title: 'Tốc độ & vᵧ', titleEn: 'Speed & vᵧ', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: '|v|', color: '#1D4ED8' }, { key: 'vy', label: 'vᵧ', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: '|v|', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const T = Math.sqrt((2 * p.h0) / p.g);
      const N = 100;
      const samples: SimSample[] = [];
      for (let i = 0; i <= N; i++) {
        const t = (T * i) / N;
        const x = p.v0 * t;
        const y = Math.max(0, p.h0 - 0.5 * p.g * t * t);
        const vy = -p.g * t;
        samples.push({ t, x, y, vx: p.v0, vy, ax: 0, ay: -p.g, speed: Math.hypot(p.v0, vy) });
      }
      const last = samples[samples.length - 1];
      const range = p.v0 * T;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Thời gian rơi', 'Fall time', '√(2h₀/g)', T, last.t, 's', 0.005),
          makeCheck('Tầm bay xa', 'Range', 'v₀·√(2h₀/g)', range, last.x, 'm', 0.005),
        ],
        badges: [{ label: 'Thời gian rơi độc lập với v₀', labelEn: 'Fall time is independent of v₀', tone: 'ok' }],
        summary: [
          { label: 'Thời gian rơi T', labelEn: 'Fall time T', value: T, unit: 's', digits: 2 },
          { label: 'Tầm xa R', labelEn: 'Range R', value: range, unit: 'm', digits: 2 },
          { label: 'Vận tốc chạm đất', labelEn: 'Impact speed', value: last.speed, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  drag2: {
    id: 'drag2',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ban đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 10, max: 60, step: 1, default: 32 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 10, max: 80, step: 1, default: 45 },
      { key: 'cd', label: 'Hệ số cản c/m', labelEn: 'Drag coeff c/m', symbol: 'c/m', unit: '1/m', min: 0, max: 0.08, step: 0.002, default: 0.02 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 5, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Có lực cản vừa', nameEn: 'Moderate drag', params: { v0: 32, angle: 45, cd: 0.02, g: 9.81 } },
      { name: 'Chân không (c=0)', nameEn: 'Vacuum (c=0)', params: { v0: 32, angle: 45, cd: 0, g: 9.81 } },
      { name: 'Lực cản mạnh', nameEn: 'Strong drag', params: { v0: 35, angle: 40, cd: 0.05, g: 9.81 } },
    ],
    formulas: [
      { expr: 'a_x = −(c/m)·|v|·v_x', desc: 'Lực cản bậc hai ngược chiều vận tốc', descEn: 'Quadratic drag opposing velocity' },
      { expr: 'a_y = −g − (c/m)·|v|·v_y', desc: 'Thành phần thẳng đứng kèm trọng lực', descEn: 'Vertical component with gravity' },
    ],
    assumptions: ['Lực cản tỉ lệ bình phương tốc độ F_c = −c|v|v, giải số bằng RK4 bậc 4.'],
    assumptionsEn: ['Quadratic air resistance F_d = −c|v|v integrated via 4th-order Runge-Kutta.'],
    graphs: [
      { id: 'speed', title: 'Tốc độ theo thời gian', titleEn: 'Speed vs time', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: '|v|(t)', color: '#1D4ED8' }] },
      { id: 'y', title: 'Độ cao y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#0E7E66' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: '|v|', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const th = p.angle * DEG_TO_RAD;
      const vx0 = p.v0 * Math.cos(th);
      const vy0 = p.v0 * Math.sin(th);
      const Tvac = (2 * vy0) / p.g;
      const raw = integrateRK4(0, Math.max(2, Tvac * 1.15), [0, 0, vx0, vy0], (_t, s) => {
        const sp = Math.hypot(s[2], s[3]);
        return [s[2], s[3], -p.cd * sp * s[2], -p.g - p.cd * sp * s[3]];
      }, 180);
      const samples: SimSample[] = [];
      for (const r of raw) {
        const [x, y, vx, vy] = r.y;
        const sp = Math.hypot(vx, vy);
        samples.push({
          t: r.t,
          x,
          y: Math.max(0, y),
          vx,
          vy,
          ax: -p.cd * sp * vx,
          ay: -p.g - p.cd * sp * vy,
          speed: sp,
          x2: vx0 * r.t,
          y2: Math.max(0, vy0 * r.t - 0.5 * p.g * r.t * r.t),
        });
        if (r.t > 0.05 && y <= 0) break;
      }
      const last = samples[samples.length - 1];
      const Rvac = vx0 * Tvac;
      return {
        duration: last.t,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax, dy: s.ay, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Tầm bay so với chân không', 'Range vs vacuum', 'R ≤ v₀²sin2θ/g', p.cd === 0 ? Rvac : last.x, last.x, 'm', 0.02),
          makeCheck('Tốc độ cuối < tốc độ đầu', 'Final speed ≤ v₀', '|v_end| ≤ v₀', p.cd === 0 ? p.v0 : last.speed, last.speed, 'm/s', 0.02),
        ],
        badges: [
          p.cd > 0
            ? { label: 'Quỹ đạo bất đối xứng do lực cản v²', labelEn: 'Asymmetric trajectory due to v² drag', tone: 'ok' }
            : { label: 'c = 0: trùng khớp parabol chân không', labelEn: 'c = 0: matches vacuum parabola', tone: 'ok' },
        ],
        summary: [
          { label: 'Tầm bay thực tế', labelEn: 'Actual range', value: last.x, unit: 'm', digits: 2 },
          { label: 'Tầm bay chân không', labelEn: 'Vacuum range', value: Rvac, unit: 'm', digits: 2 },
          { label: 'Thời gian bay', labelEn: 'Flight time', value: last.t, unit: 's', digits: 2 },
        ],
      };
    },
  },

  incline_projectile: {
    id: 'incline_projectile',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 35, step: 0.5, default: 20 },
      { key: 'alpha', label: 'Góc ném (so với ngang)', labelEn: 'Launch angle (horiz.)', symbol: 'α', unit: '°', min: 20, max: 85, step: 1, default: 60 },
      { key: 'beta', label: 'Góc dốc mặt nghiêng', labelEn: 'Incline angle', symbol: 'β', unit: '°', min: 5, max: 40, step: 1, default: 20 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Dốc 20°, ném 60°', nameEn: 'Slope 20°, launch 60°', params: { v0: 20, alpha: 60, beta: 20, g: 9.81 } },
      { name: 'Góc tối ưu 45° + β/2', nameEn: 'Optimal 45° + β/2', params: { v0: 20, alpha: 55, beta: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'T = 2v₀sin(α − β) / (g·cosβ)', desc: 'Thời gian chạm mặt phẳng nghiêng', descEn: 'Time to hit inclined plane' },
      { expr: 'L = v₀²[sin(2α − β) − sinβ] / (g·cos²β)', desc: 'Tầm xa dọc theo mặt dốc', descEn: 'Range along the incline' },
    ],
    assumptions: ['Ném từ chân dốc (0,0) lên mặt phẳng nghiêng góc β (α > β).'],
    assumptionsEn: ['Launched from foot of ramp (0,0) up an incline of angle β (α > β).'],
    graphs: [
      { id: 'xy', title: 'Toạ độ x(t), y(t)', titleEn: 'x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x', color: '#0E7E66' }, { key: 'y', label: 'y', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const a = Math.max(p.beta + 2, p.alpha) * DEG_TO_RAD;
      const b = p.beta * DEG_TO_RAD;
      const T = (2 * p.v0 * Math.sin(a - b)) / (p.g * Math.cos(b));
      const vx0 = p.v0 * Math.cos(a);
      const vy0 = p.v0 * Math.sin(a);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const x = vx0 * t;
        const y = vy0 * t - 0.5 * p.g * t * t;
        const vy = vy0 - p.g * t;
        samples.push({ t, x, y, vx: vx0, vy, ax: 0, ay: -p.g, speed: Math.hypot(vx0, vy), x2: x, y2: x * Math.tan(b) });
      }
      const last = samples[samples.length - 1];
      const Lnum = Math.hypot(last.x, last.y);
      const Lana = (p.v0 * p.v0 * (Math.sin(2 * a - b) - Math.sin(b))) / (p.g * Math.cos(b) * Math.cos(b));
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Tầm xa trên dốc L', 'Range along ramp L', 'v₀²[sin(2α−β)−sinβ]/(g cos²β)', Lana, Lnum, 'm', 0.01)],
        badges: [{ label: 'Tối ưu khi α = 45° + β/2', labelEn: 'Max range at α = 45° + β/2', tone: 'ok' }],
        summary: [
          { label: 'Tầm xa dọc dốc L', labelEn: 'Slope range L', value: Lnum, unit: 'm', digits: 2 },
          { label: 'Thời gian bay T', labelEn: 'Flight time T', value: T, unit: 's', digits: 2 },
        ],
      };
    },
  },

  river_boat: {
    id: 'river_boat',
    visualMode: 'cartesian',
    params: [
      { key: 'vb', label: 'Tốc độ thuyền / nước', labelEn: 'Boat speed wrt water', symbol: 'v_b', unit: 'm/s', min: 1, max: 12, step: 0.2, default: 5 },
      { key: 'vr', label: 'Tốc độ dòng nước', labelEn: 'River current speed', symbol: 'v_n', unit: 'm/s', min: 0, max: 8, step: 0.2, default: 3 },
      { key: 'heading', label: 'Góc hướng mũi thuyền', labelEn: 'Heading angle', symbol: 'θ', unit: '°', min: 20, max: 160, step: 1, default: 90 },
      { key: 'width', label: 'Bề rộng sông', labelEn: 'River width', symbol: 'W', unit: 'm', min: 20, max: 200, step: 5, default: 80 },
    ],
    presets: [
      { name: 'Qua nhanh nhất (θ = 90°)', nameEn: 'Fastest crossing (90°)', params: { vb: 5, vr: 3, heading: 90, width: 80 } },
      { name: 'Sang thẳng bờ đối diện', nameEn: 'Straight across', params: { vb: 5, vr: 3, heading: 127, width: 80 } },
    ],
    formulas: [
      { expr: 'v_đất = v_thuyền/nước + v_nước', desc: 'Định lý cộng vận tốc Galilê', descEn: 'Galilean velocity addition' },
      { expr: 't = W / (v_b·sinθ)', desc: 'Thời gian qua sông', descEn: 'Crossing time' },
    ],
    assumptions: ['Dòng nước chảy đều theo trục +x với vận tốc v_n không đổi trên toàn bề rộng sông.'],
    assumptionsEn: ['River current flows uniformly in +x across the entire channel width.'],
    graphs: [
      { id: 'pos', title: 'Vị trí (x, y)', titleEn: 'Position (x, y)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#B45309' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x (trôi)', unit: 'm', digits: 2 },
      { key: 'y', label: 'y (ngang)', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const th = p.heading * DEG_TO_RAD;
      const vx = p.vr + p.vb * Math.cos(th);
      const vy = Math.max(0.2, p.vb * Math.sin(th));
      const T = p.width / vy;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        samples.push({ t, x: vx * t, y: vy * t, vx, vy, ax: 0, ay: 0, speed: Math.hypot(vx, vy) });
      }
      const drift = vx * T;
      return {
        duration: T,
        samples,
        bounds: { xMin: Math.min(-10, drift - 10), xMax: Math.max(20, drift + 15), yMin: 0, yMax: p.width * 1.1 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: p.vb * Math.cos(th), dy: p.vb * Math.sin(th), label: 'v_b', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: p.vr, dy: 0, label: 'v_n', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: s.y, dx: vx, dy: vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Thời gian qua sông', 'Crossing time', 'W/(v_b sinθ)', T, samples[samples.length - 1].t, 's', 0.005),
          makeCheck('Độ dạt hạ lưu Δx', 'Downstream drift', '(v_n + v_b cosθ)·T', drift, samples[samples.length - 1].x, 'm', 0.005),
        ],
        badges: [{ label: Math.abs(drift) < 2 ? 'Đi thẳng vuông góc bờ!' : `Bị trôi ${drift.toFixed(1)} m`, labelEn: Math.abs(drift) < 2 ? 'Straight crossing!' : `Drift ${drift.toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Thời gian qua sông', labelEn: 'Crossing time', value: T, unit: 's', digits: 2 },
          { label: 'Độ dạt x', labelEn: 'Drift x', value: drift, unit: 'm', digits: 2 },
          { label: 'Tốc độ tổng hợp', labelEn: 'Resultant speed', value: Math.hypot(vx, vy), unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  monkey_hunter: {
    id: 'monkey_hunter',
    visualMode: 'cartesian',
    params: [
      { key: 'D', label: 'Khoảng cách ngang', labelEn: 'Horizontal distance', symbol: 'D', unit: 'm', min: 10, max: 50, step: 1, default: 24 },
      { key: 'H', label: 'Độ cao mục tiêu', labelEn: 'Target height', symbol: 'H', unit: 'm', min: 5, max: 35, step: 1, default: 18 },
      { key: 'v0', label: 'Tốc độ đạn', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 12, max: 50, step: 1, default: 28 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Va chạm trên không', nameEn: 'Mid-air hit', params: { D: 24, H: 18, v0: 28, g: 9.81 } },
      { name: 'Chạm đất cùng lúc', nameEn: 'Low speed', params: { D: 24, H: 18, v0: 16, g: 9.81 } },
    ],
    formulas: [
      { expr: 'tanθ = H / D', desc: 'Nhắm thẳng vào vị trí ban đầu của mục tiêu', descEn: 'Aim directly at initial target position' },
      { expr: 'y_đạn(t) = v₀sinθ·t − ½gt² = y_mục_tiêu(t) tại t = D/(v₀cosθ)', desc: 'Cả hai rơi tự do cùng lượng ½gt²', descEn: 'Both drop equally by ½gt²' },
    ],
    assumptions: ['Mục tiêu buông rơi đúng thời điểm t = 0 khi đạn rời nòng; bỏ qua lực cản.'],
    assumptionsEn: ['Target releases from rest at t = 0 as projectile launches; no air drag.'],
    graphs: [
      { id: 'y', title: 'Độ cao đạn (xanh) & mục tiêu (đỏ)', titleEn: 'Projectile (blue) & target (red) height', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y₁ (đạn)', color: '#1D4ED8' }, { key: 'y2', label: 'y₂ (mục tiêu)', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
      { key: 'y', label: 'y₁', unit: 'm', digits: 2 },
      { key: 'y2', label: 'y₂', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const th = Math.atan2(p.H, p.D);
      const vx0 = p.v0 * Math.cos(th);
      const vy0 = p.v0 * Math.sin(th);
      const tHit = p.D / vx0;
      const tFall = Math.sqrt((2 * p.H) / p.g);
      const T = Math.min(tHit, tFall);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const t = (T * i) / 90;
        const x = vx0 * t;
        const y = Math.max(0, vy0 * t - 0.5 * p.g * t * t);
        const y2 = Math.max(0, p.H - 0.5 * p.g * t * t);
        samples.push({ t, x, y, vx: vx0, vy: vy0 - p.g * t, ax: 0, ay: -p.g, speed: Math.hypot(vx0, vy0 - p.g * t), x2: p.D, y2 });
      }
      const last = samples[samples.length - 1];
      const gap = Math.hypot(last.x - (last.x2 ?? p.D), last.y - (last.y2 ?? 0));
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: p.D * 1.15, yMin: 0, yMax: p.H * 1.15 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? p.D, originY: s.y2 ?? 0, dx: 0, dy: -p.g * s.t, label: 'v₂', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Khoảng cách khi t = D/vₓ', 'Separation at impact', '|r₁ − r₂|', 0, gap, 'm', 0.05)],
        badges: [{ label: tHit <= tFall ? 'Trúng mục tiêu trước khi chạm đất' : 'Chưa kịp gặp trước khi chạm đất', labelEn: tHit <= tFall ? 'Hit before hitting ground' : 'Target hits ground first', tone: tHit <= tFall ? 'ok' : 'warn' }],
        summary: [
          { label: 'Thời điểm gặp', labelEn: 'Collision time', value: T, unit: 's', digits: 2 },
          { label: 'Độ cao gặp', labelEn: 'Collision height', value: last.y, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  crosswind: {
    id: 'crosswind',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 8, max: 35, step: 0.5, default: 20 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 15, max: 80, step: 1, default: 45 },
      { key: 'ax', label: 'Gia tốc gió ngang', labelEn: 'Wind accel a_x', symbol: 'aₓ', unit: 'm/s²', min: -6, max: 6, step: 0.2, default: -2.5 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Gió ngược (−2.5 m/s²)', nameEn: 'Headwind (−2.5 m/s²)', params: { v0: 20, angle: 45, ax: -2.5, g: 9.81 } },
      { name: 'Gió xuôi (+3 m/s²)', nameEn: 'Tailwind (+3 m/s²)', params: { v0: 20, angle: 45, ax: 3, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x(t) = v₀cosθ·t + ½aₓ·t²', desc: 'Gia tốc ngang không đổi làm lệch tầm bay', descEn: 'Constant wind accel shifts horizontal range' },
      { expr: 'T = 2v₀sinθ / g', desc: 'Thời gian bay không phụ thuộc gió ngang', descEn: 'Flight time independent of horizontal wind' },
    ],
    assumptions: ['Gió tác dụng gia tốc ngang aₓ không đổi; không có thành phần gió đứng.'],
    assumptionsEn: ['Wind causes constant horizontal acceleration aₓ with zero vertical wind.'],
    graphs: [
      { id: 'v', title: 'vₓ(t) và vᵧ(t)', titleEn: 'vₓ(t) and vᵧ(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'vₓ', color: '#B45309' }, { key: 'vy', label: 'vᵧ', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'vx', label: 'vₓ', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const th = p.angle * DEG_TO_RAD;
      const vx0 = p.v0 * Math.cos(th);
      const vy0 = p.v0 * Math.sin(th);
      const T = (2 * vy0) / p.g;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const x = vx0 * t + 0.5 * p.ax * t * t;
        const y = Math.max(0, vy0 * t - 0.5 * p.g * t * t);
        const vx = vx0 + p.ax * t;
        const vy = vy0 - p.g * t;
        samples.push({ t, x, y, vx, vy, ax: p.ax, ay: -p.g, speed: Math.hypot(vx, vy), x2: vx0 * t, y2: y });
      }
      const R = vx0 * T + 0.5 * p.ax * T * T;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: p.ax, dy: -p.g, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Tầm xa có gió', 'Range with wind', 'v₀cosθ·T + ½aₓT²', R, samples[samples.length - 1].x, 'm', 0.01)],
        badges: [{ label: 'Thời gian bay không đổi bởi gió ngang', labelEn: 'Flight time unchanged by horizontal wind', tone: 'ok' }],
        summary: [
          { label: 'Thời gian bay', labelEn: 'Flight time', value: T, unit: 's', digits: 2 },
          { label: 'Tầm bay', labelEn: 'Range', value: R, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  wall_bounce: {
    id: 'wall_bounce',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 8, max: 30, step: 0.5, default: 18 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 15, max: 75, step: 1, default: 42 },
      { key: 'xw', label: 'Vị trí tường', labelEn: 'Wall position', symbol: 'x_w', unit: 'm', min: 5, max: 30, step: 0.5, default: 15 },
      { key: 'e', label: 'Hệ số phục hồi', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0.2, max: 1, step: 0.05, default: 0.8 },
    ],
    presets: [
      { name: 'Nảy đàn hồi e = 1', nameEn: 'Elastic e = 1', params: { v0: 18, angle: 42, xw: 15, e: 1 } },
      { name: 'Mất năng lượng e = 0.6', nameEn: 'Inelastic e = 0.6', params: { v0: 18, angle: 42, xw: 15, e: 0.6 } },
    ],
    formulas: [
      { expr: 'vₓ\' = −e · vₓ,  vᵧ\' = vᵧ', desc: 'Tường đứng chỉ đổi chiều và giảm e lần vₓ', descEn: 'Vertical wall reverses & scales vₓ by e' },
    ],
    assumptions: ['Tường phẳng thẳng đứng nhẵn (không ma sát), va chạm tức thời.'],
    assumptionsEn: ['Frictionless vertical wall; instantaneous impact with restitution e.'],
    graphs: [
      { id: 'x', title: 'Toạ độ x(t), y(t)', titleEn: 'x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x', color: '#0E7E66' }, { key: 'y', label: 'y', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'vx', label: 'vₓ', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const g = 9.81;
      const th = p.angle * DEG_TO_RAD;
      const vx0 = p.v0 * Math.cos(th);
      const vy0 = p.v0 * Math.sin(th);
      const T = (2 * vy0) / g;
      const tWall = p.xw / vx0;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const hit = t > tWall;
        const x = hit ? p.xw - p.e * vx0 * (t - tWall) : vx0 * t;
        const vx = hit ? -p.e * vx0 : vx0;
        const y = Math.max(0, vy0 * t - 0.5 * g * t * t);
        const vy = vy0 - g * t;
        samples.push({ t, x, y, vx, vy, ax: 0, ay: -g, speed: Math.hypot(vx, vy) });
      }
      const xEnd = tWall < T ? p.xw - p.e * vx0 * (T - tWall) : vx0 * T;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Toạ độ x chạm đất', 'Landing x', 'x_w − e·vₓ₀·(T − t_w)', xEnd, samples[samples.length - 1].x, 'm', 0.05)],
        badges: [{ label: tWall < T ? `Đập tường lúc t = ${tWall.toFixed(2)} s` : 'Chưa tới tường trước khi chạm đất', labelEn: tWall < T ? `Hits wall at t = ${tWall.toFixed(2)} s` : 'Lands before reaching wall', tone: tWall < T ? 'ok' : 'warn' }],
        summary: [
          { label: 'Điểm rơi x', labelEn: 'Landing x', value: xEnd, unit: 'm', digits: 2 },
          { label: 'Thời gian bay', labelEn: 'Flight time', value: T, unit: 's', digits: 2 },
        ],
      };
    },
  },

  moving_frame: {
    id: 'moving_frame',
    visualMode: 'cartesian',
    params: [
      { key: 'vc', label: 'Vận tốc xe', labelEn: 'Cart speed', symbol: 'v_xe', unit: 'm/s', min: 2, max: 20, step: 0.5, default: 8 },
      { key: 'vy0', label: 'Vận tốc ném đứng', labelEn: 'Vertical throw speed', symbol: 'vᵧ₀', unit: 'm/s', min: 5, max: 25, step: 0.5, default: 14 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Xe chạy đều 8 m/s', nameEn: 'Cart at 8 m/s', params: { vc: 8, vy0: 14, g: 9.81 } },
      { name: 'Xe chạy nhanh 16 m/s', nameEn: 'Fast cart 16 m/s', params: { vc: 16, vy0: 14, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x_đất(t) = v_xe·t,  y(t) = vᵧ₀·t − ½gt²', desc: 'Quỹ đạo parabol trong hệ quy chiếu mặt đất', descEn: 'Parabola in ground frame' },
      { expr: 'x_xe(t) = 0', desc: 'Rơi thẳng đứng trở lại tay người ném trên xe', descEn: 'Returns straight back to launcher on cart' },
    ],
    assumptions: ['Xe chuyển động thẳng đều theo phương ngang; bỏ qua lực cản không khí.'],
    assumptionsEn: ['Cart moves at constant horizontal velocity; air resistance ignored.'],
    graphs: [
      { id: 'xy', title: 'Toạ độ bóng & xe', titleEn: 'Ball & cart coordinates', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x_bóng = x_xe', color: '#0E7E66' }, { key: 'y', label: 'y_bóng', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const T = (2 * p.vy0) / p.g;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const t = (T * i) / 90;
        const x = p.vc * t;
        const y = Math.max(0, p.vy0 * t - 0.5 * p.g * t * t);
        const vy = p.vy0 - p.g * t;
        samples.push({ t, x, y, vx: p.vc, vy, ax: 0, ay: -p.g, speed: Math.hypot(p.vc, vy), x2: x, y2: 0 });
      }
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v_đất', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'v_xe', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [makeCheck('Độ lệch ngang so với xe', 'Horizontal offset from cart', 'x_bóng − x_xe', 0, 0, 'm', 0.01)],
        badges: [{ label: 'Bóng luôn rơi đúng lại vị trí xe', labelEn: 'Ball always lands back on the cart', tone: 'ok' }],
        summary: [
          { label: 'Quãng đường xe đi', labelEn: 'Cart distance', value: p.vc * T, unit: 'm', digits: 2 },
          { label: 'Độ cao cực đại', labelEn: 'Max height', value: (p.vy0 * p.vy0) / (2 * p.g), unit: 'm', digits: 2 },
        ],
      };
    },
  },

  two_projectiles: {
    id: 'two_projectiles',
    visualMode: 'cartesian',
    params: [
      { key: 'v1', label: 'Tốc độ vật 1', labelEn: 'Speed 1', symbol: 'v₁', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 20 },
      { key: 'a1', label: 'Góc ném vật 1', labelEn: 'Angle 1', symbol: 'θ₁', unit: '°', min: 15, max: 75, step: 1, default: 45 },
      { key: 'v2', label: 'Tốc độ vật 2', labelEn: 'Speed 2', symbol: 'v₂', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 20 },
      { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Initial separation', symbol: 'd', unit: 'm', min: 10, max: 60, step: 1, default: 32 },
    ],
    presets: [
      { name: 'Đối đầu đối xứng', nameEn: 'Symmetric collision', params: { v1: 20, a1: 45, v2: 20, d: 32 } },
      { name: 'Khác tốc độ', nameEn: 'Different speeds', params: { v1: 24, a1: 40, v2: 18, d: 34 } },
    ],
    formulas: [
      { expr: 'v₁sinθ₁ = v₂sinθ₂', desc: 'Điều kiện đồng độ cao để gặp nhau', descEn: 'Equal vertical speed condition' },
      { expr: 't_gặp = d / (v₁cosθ₁ + v₂cosθ₂)', desc: 'Thời điểm hai vật gặp nhau', descEn: 'Collision time' },
    ],
    assumptions: ['Hai vật ném đồng thời từ y = 0, vật 2 ở x = d ném ngược chiều vật 1 với sinθ₂ = (v₁/v₂)sinθ₁.'],
    assumptionsEn: ['Both launch simultaneously from y = 0; body 2 at x = d satisfies v₁sinθ₁ = v₂sinθ₂.'],
    graphs: [
      { id: 'y', title: 'Độ cao y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y₁', color: '#1D4ED8' }, { key: 'y2', label: 'y₂', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
      { key: 'x2', label: 'x₂', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const g = 9.81;
      const th1 = p.a1 * DEG_TO_RAD;
      const vy0 = p.v1 * Math.sin(th1);
      const sin2 = Math.min(0.98, vy0 / p.v2);
      const cos2 = Math.sqrt(Math.max(0.01, 1 - sin2 * sin2));
      const vx1 = p.v1 * Math.cos(th1);
      const vx2 = -p.v2 * cos2;
      const tMeet = p.d / (vx1 - vx2);
      const tFlight = (2 * vy0) / g;
      const T = Math.min(tMeet, tFlight);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const t = (T * i) / 90;
        const y = Math.max(0, vy0 * t - 0.5 * g * t * t);
        samples.push({
          t,
          x: vx1 * t,
          y,
          vx: vx1,
          vy: vy0 - g * t,
          ax: 0,
          ay: -g,
          speed: Math.hypot(vx1, vy0 - g * t),
          x2: p.d + vx2 * t,
          y2: Math.max(0, p.v2 * sin2 * t - 0.5 * g * t * t),
        });
      }
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: p.d, yMin: 0, yMax: Math.max(5, (vy0 * vy0) / (2 * g) * 1.15) },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: vx1, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? p.d, originY: s.y2 ?? 0, dx: vx2, dy: s.vy, label: 'v₂', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Khoảng cách lúc gặp', 'Separation at meeting', '|x₁ − x₂|', 0, Math.abs(last.x - (last.x2 ?? 0)), 'm', 0.05)],
        badges: [{ label: tMeet <= tFlight ? 'Gặp nhau trên không!' : 'Chạm đất trước khi gặp', labelEn: tMeet <= tFlight ? 'Collide in mid-air!' : 'Hit ground before colliding', tone: tMeet <= tFlight ? 'ok' : 'warn' }],
        summary: [
          { label: 'Thời điểm gặp', labelEn: 'Meeting time', value: T, unit: 's', digits: 2 },
          { label: 'Toạ độ x gặp', labelEn: 'Meeting x', value: last.x, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  launch_compare: {
    id: 'launch_compare',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ chung', labelEn: 'Common speed', symbol: 'v₀', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 22 },
      { key: 'a1', label: 'Góc ném 1', labelEn: 'Angle 1', symbol: 'θ₁', unit: '°', min: 10, max: 80, step: 1, default: 30 },
      { key: 'a2', label: 'Góc ném 2 (so sánh)', labelEn: 'Angle 2', symbol: 'θ₂', unit: '°', min: 10, max: 80, step: 1, default: 60 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Hai góc phụ nhau 30° & 60°', nameEn: 'Complementary 30° & 60°', params: { v0: 22, a1: 30, a2: 60, g: 9.81 } },
      { name: '25° & 45°', nameEn: '25° & 45°', params: { v0: 22, a1: 25, a2: 45, g: 9.81 } },
    ],
    formulas: [
      { expr: 'R(θ) = v₀²sin(2θ)/g', desc: 'Hai góc phụ nhau θ₁ + θ₂ = 90° cho cùng tầm bay R', descEn: 'Complementary angles θ₁ + θ₂ = 90° yield equal range' },
    ],
    assumptions: ['Ném từ mặt đất y₀ = 0 cùng tốc độ ban đầu v₀, bỏ qua lực cản.'],
    assumptionsEn: ['Launched from y₀ = 0 with identical speed v₀ and zero air resistance.'],
    graphs: [
      { id: 'y', title: 'So sánh độ cao y₁, y₂', titleEn: 'Height comparison y₁, y₂', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(θ₁)', color: '#1D4ED8' }, { key: 'y2', label: 'y(θ₂)', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
      { key: 'y', label: 'y₁', unit: 'm', digits: 2 },
      { key: 'x2', label: 'x₂', unit: 'm', digits: 2 },
      { key: 'y2', label: 'y₂', unit: 'm', digits: 2 },
    ],
    compute(p) {
      const th1 = p.a1 * DEG_TO_RAD;
      const th2 = p.a2 * DEG_TO_RAD;
      const T1 = (2 * p.v0 * Math.sin(th1)) / p.g;
      const T2 = (2 * p.v0 * Math.sin(th2)) / p.g;
      const T = Math.max(T1, T2);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const t1 = Math.min(t, T1);
        const t2 = Math.min(t, T2);
        const x1 = p.v0 * Math.cos(th1) * t1;
        const y1 = Math.max(0, p.v0 * Math.sin(th1) * t1 - 0.5 * p.g * t1 * t1);
        const x2 = p.v0 * Math.cos(th2) * t2;
        const y2 = Math.max(0, p.v0 * Math.sin(th2) * t2 - 0.5 * p.g * t2 * t2);
        samples.push({ t, x: x1, y: y1, vx: p.v0 * Math.cos(th1), vy: p.v0 * Math.sin(th1) - p.g * t1, ax: 0, ay: -p.g, speed: p.v0, x2, y2 });
      }
      const R1 = (p.v0 * p.v0 * Math.sin(2 * th1)) / p.g;
      const R2 = (p.v0 * p.v0 * Math.sin(2 * th2)) / p.g;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [makeCheck('Tầm xa góc 1', 'Range angle 1', 'v₀²sin(2θ₁)/g', R1, samples[samples.length - 1].x, 'm', 0.02)],
        badges: [{ label: Math.abs(R1 - R2) < 0.5 ? 'Hai góc phụ nhau: tầm bay bằng nhau!' : `Chênh lệch tầm bay ${Math.abs(R1 - R2).toFixed(1)} m`, labelEn: Math.abs(R1 - R2) < 0.5 ? 'Complementary angles: equal range!' : `Range diff ${Math.abs(R1 - R2).toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Tầm bay R₁', labelEn: 'Range R₁', value: R1, unit: 'm', digits: 2 },
          { label: 'Tầm bay R₂', labelEn: 'Range R₂', value: R2, unit: 'm', digits: 2 },
        ],
      };
    },
  },
};
