import { DEG_TO_RAD, computeBounds, integrateRK4, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const MECHANICS_2D_MODELS: Record<string, SimDefinition> = {
  projectile: {
    id: 'projectile',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ban đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 45, step: 0.5, default: 22, customMin: 0.5, desc: 'Độ lớn vận tốc phóng ban đầu', descEn: 'Initial launch speed magnitude' },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 5, max: 85, step: 1, default: 45, customMin: 1, customMax: 89, desc: 'Góc hợp bởi vectơ v₀ và phương ngang Ox', descEn: 'Angle above horizontal Ox axis' },
      { key: 'h0', label: 'Độ cao ban đầu', labelEn: 'Initial height', symbol: 'h₀', unit: 'm', min: 0, max: 30, step: 0.5, default: 2, customMin: 0, desc: 'Độ cao điểm ném so với mặt đất y = 0', descEn: 'Initial launch elevation above ground' },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81, customMin: 0.2, desc: 'Độ lớn gia tốc rơi tự do', descEn: 'Gravitational acceleration magnitude' },
    ],
    presets: [
      { name: 'Trái Đất 45°', nameEn: 'Earth 45°', params: { v0: 22, angle: 45, h0: 2, g: 9.81 } },
      { name: 'Mặt Trăng (g=1.62)', nameEn: 'Moon (g=1.62)', params: { v0: 14, angle: 45, h0: 0, g: 1.62 } },
      { name: 'Ném từ vách cao', nameEn: 'Cliff launch', params: { v0: 18, angle: 25, h0: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'vₓ(t) = v₀·cosθ,  vᵧ(t) = v₀·sinθ − g·t', desc: 'Hai thành phần vận tốc theo phương ngang và thẳng đứng', descEn: 'Horizontal and vertical velocity components' },
      { expr: 'x(t) = v₀·cosθ · t,  y(t) = h₀ + v₀·sinθ · t − ½g·t²', desc: 'Phương trình toạ độ và quỹ đạo parabol y(x)', descEn: 'Coordinates and parabolic trajectory' },
      { expr: 'T = (v₀sinθ + √(v₀²sin²θ + 2gh₀)) / g,  R = v₀cosθ · T', desc: 'Thời gian bay tới y = 0 và tầm bay xa R', descEn: 'Time of flight to y = 0 and horizontal range' },
      { expr: 'H_max = h₀ + (v₀·sinθ)² / (2g)', desc: 'Độ cao cực đại tại đỉnh quỹ đạo (vᵧ = 0)', descEn: 'Maximum height at apex (vᵧ = 0)' },
    ],
    quantities: [
      { symbol: 'v, vₓ, vᵧ', name: 'Vận tốc & thành phần', nameEn: 'Velocity & components', unit: 'm/s', desc: 'v = √(vₓ² + vᵧ²); vₓ không đổi, vᵧ giảm đều theo g', descEn: 'v = √(vₓ² + vᵧ²); constant vₓ, linear vᵧ' },
      { symbol: 'R, H_max', name: 'Tầm bay xa & độ cao max', nameEn: 'Range & peak height', unit: 'm', desc: 'Khoảng cách ngang cực đại và tung độ đỉnh parabol', descEn: 'Max horizontal distance and apex elevation' },
      { symbol: 'K, U, E', name: 'Động năng, thế năng, cơ năng riêng', nameEn: 'Specific KE, PE, Total E', unit: 'J/kg', desc: 'E/m = ½v² + gy bảo toàn suốt quá trình bay', descEn: 'Specific energy E/m = ½v² + gy conserved' },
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
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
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
      { key: 'v0', label: 'Vận tốc ngang', labelEn: 'Horizontal speed', symbol: 'v₀', unit: 'm/s', min: 2, max: 35, step: 0.5, default: 14, customMin: 0.5 },
      { key: 'h0', label: 'Độ cao ném', labelEn: 'Launch height', symbol: 'h₀', unit: 'm', min: 2, max: 60, step: 1, default: 20, customMin: 0.5 },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81, customMin: 0.2 },
    ],
    presets: [
      { name: 'Chuẩn 20 m', nameEn: 'Standard 20 m', params: { v0: 14, h0: 20, g: 9.81 } },
      { name: 'Tốc độ cao', nameEn: 'High speed', params: { v0: 28, h0: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x(t) = v₀ · t,  y(t) = h₀ − ½g·t²', desc: 'Phương ngang thẳng đều, phương đứng rơi tự do', descEn: 'Uniform x motion, free fall along y' },
      { expr: 'v(t) = √(v₀² + (gt)²),  tanα = gt / v₀', desc: 'Độ lớn và góc nghiêng vectơ vận tốc tức thời', descEn: 'Instantaneous speed and velocity slope' },
      { expr: 'T = √(2h₀/g),  R = v₀·√(2h₀/g)', desc: 'Thời gian chạm đất và tầm bay xa', descEn: 'Fall time and horizontal range' },
    ],
    quantities: [
      { symbol: 'vₓ = v₀', name: 'Vận tốc ngang', nameEn: 'Horizontal velocity', unit: 'm/s', desc: 'Không đổi suốt quá trình rơi', descEn: 'Constant horizontal velocity' },
      { symbol: 'vᵧ = −gt', name: 'Vận tốc thẳng đứng', nameEn: 'Vertical velocity', unit: 'm/s', desc: 'Tăng độ lớn tuyến tính theo thời gian', descEn: 'Grows linearly in magnitude with t' },
      { symbol: 'R', name: 'Tầm bay xa', nameEn: 'Horizontal range', unit: 'm', desc: 'Khoảng cách ngang tại y = 0', descEn: 'Horizontal distance at landing' },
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
      const numRange = trapz(samples.map((s) => s.t), samples.map((s) => s.vx));
      const vImpactAna = Math.sqrt(p.v0 * p.v0 + 2 * p.g * p.h0);
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Tầm bay xa R = ∫vₓ dt', 'Range R = ∫vₓ dt', 'v₀·√(2h₀/g)', range, numRange, 'm', 0.01),
          makeCheck('Tốc độ chạm đất', 'Impact speed', '√(v₀² + 2gh₀)', vImpactAna, last.speed, 'm/s', 0.01),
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
      { key: 'v0', label: 'Tốc độ ban đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 10, max: 60, step: 1, default: 32, customMin: 1 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 10, max: 80, step: 1, default: 45, customMin: 1, customMax: 89 },
      { key: 'cd', label: 'Hệ số cản c/m', labelEn: 'Drag coeff c/m', symbol: 'c/m', unit: '1/m', min: 0, max: 0.08, step: 0.002, default: 0.02, customMin: 0, customMax: 1 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 5, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Có lực cản vừa', nameEn: 'Moderate drag', params: { v0: 32, angle: 45, cd: 0.02, g: 9.81 } },
      { name: 'Chân không (c=0)', nameEn: 'Vacuum (c=0)', params: { v0: 32, angle: 45, cd: 0, g: 9.81 } },
      { name: 'Lực cản mạnh', nameEn: 'Strong drag', params: { v0: 35, angle: 40, cd: 0.05, g: 9.81 } },
    ],
    formulas: [
      { expr: 'aₓ = −(c/m)·|v|·vₓ,  aᵧ = −g − (c/m)·|v|·vᵧ', desc: 'Lực cản bậc hai ngược chiều vận tốc', descEn: 'Quadratic drag opposing velocity' },
      { expr: 'v_gh = √(g / (c/m))', desc: 'Vận tốc giới hạn khi rơi thẳng đứng', descEn: 'Terminal speed in vertical fall' },
      { expr: 'ΔE/m = −∫ (c/m)|v|³ dt', desc: 'Độ tiêu hao cơ năng do công lực cản', descEn: 'Specific energy dissipated by drag' },
    ],
    quantities: [
      { symbol: 'c/m', name: 'Hệ số cản riêng', nameEn: 'Specific drag coeff', unit: '1/m', desc: 'Tỉ số hệ số lực cản không khí trên khối lượng', descEn: 'Air drag coefficient per unit mass' },
      { symbol: 'aₓ, aᵧ', name: 'Thành phần gia tốc', nameEn: 'Accel components', unit: 'm/s²', desc: 'aₓ cản ngang, aᵧ gồm trọng trường và cản đứng', descEn: 'Horizontal drag & vertical gravity+drag' },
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
      }, 400);
      const samples: SimSample[] = [];
      for (const r of raw) {
        const [x, y, vx, vy] = r.y;
        const sp = Math.hypot(vx, vy);
        const K = 0.5 * sp * sp;
        const U = p.g * Math.max(0, y);
        samples.push({
          t: r.t,
          x,
          y: Math.max(0, y),
          vx,
          vy,
          ax: -p.cd * sp * vx,
          ay: -p.g - p.cd * sp * vy,
          speed: sp,
          K,
          U,
          E: K + U,
          x2: vx0 * r.t,
          y2: Math.max(0, vy0 * r.t - 0.5 * p.g * r.t * r.t),
        });
        if (r.t > 0.05 && y <= 0) break;
      }
      const last = samples[samples.length - 1];
      const Rvac = vx0 * Tvac;
      const E0 = 0.5 * p.v0 * p.v0;
      const Eend = last.E ?? E0;
      const dragDiss = trapz(
        samples.map((s) => s.t),
        samples.map((s) => p.cd * s.speed * s.speed * s.speed)
      );
      return {
        duration: last.t,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const fdx = -p.cd * s.speed * s.vx;
          const fdy = -p.cd * s.speed * s.vy;
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax, dy: s.ay, label: 'a', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: s.y, dx: fdx, dy: fdy, label: 'F_c/m', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Định lý công năng lực cản ΔE/m', 'Drag work-energy theorem', 'E₀ − ∫(c/m)v³dt', Math.max(0, E0 - dragDiss), Eend, 'J/kg', 0.06),
          makeCheck('Tầm bay chân không (khi c=0)', 'Range check (c=0 limit)', 'R_vac = v₀²sin2θ/g', p.cd === 0 ? Rvac : last.x, p.cd === 0 ? last.x : trapz(samples.map((s) => s.t), samples.map((s) => s.vx)), 'm', 0.02),
        ],
        badges: [
          p.cd > 0
            ? { label: `Tiêu hao cơ năng: ${((1 - Eend / E0) * 100).toFixed(1)}%`, labelEn: `Energy dissipated: ${((1 - Eend / E0) * 100).toFixed(1)}%`, tone: 'ok' }
            : { label: 'c = 0: trùng khớp parabol chân không', labelEn: 'c = 0: matches vacuum parabola', tone: 'ok' },
        ],
        summary: [
          { label: 'Tầm bay thực tế', labelEn: 'Actual range', value: last.x, unit: 'm', digits: 2 },
          { label: 'Tầm bay chân không', labelEn: 'Vacuum range', value: Rvac, unit: 'm', digits: 2 },
          { label: 'Vận tốc giới hạn', labelEn: 'Terminal speed', value: p.cd > 0 ? Math.sqrt(p.g / p.cd) : 999, unit: 'm/s', digits: 1 },
        ],
      };
    },
  },

  incline_projectile: {
    id: 'incline_projectile',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 35, step: 0.5, default: 20, customMin: 1 },
      { key: 'alpha', label: 'Góc ném (so với ngang)', labelEn: 'Launch angle (horiz.)', symbol: 'α', unit: '°', min: 20, max: 85, step: 1, default: 60, customMin: 5, customMax: 89 },
      { key: 'beta', label: 'Góc dốc mặt nghiêng', labelEn: 'Incline angle', symbol: 'β', unit: '°', min: 5, max: 40, step: 1, default: 20, customMin: 1, customMax: 60 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Dốc 20°, ném 60°', nameEn: 'Slope 20°, launch 60°', params: { v0: 20, alpha: 60, beta: 20, g: 9.81 } },
      { name: 'Góc tối ưu 45° + β/2', nameEn: 'Optimal 45° + β/2', params: { v0: 20, alpha: 55, beta: 20, g: 9.81 } },
    ],
    formulas: [
      { expr: 'g_∥ = g·sinβ,  g_⊥ = g·cosβ', desc: 'Phân tích trọng trường theo hệ trục gắn với mặt nghiêng', descEn: 'Gravity components along & perpendicular to incline' },
      { expr: 'T = 2v₀sin(α − β) / (g·cosβ)', desc: 'Thời gian chạm mặt phẳng nghiêng', descEn: 'Time to hit inclined plane' },
      { expr: 'L = v₀²[sin(2α − β) − sinβ] / (g·cos²β)', desc: 'Tầm xa dọc theo mặt dốc', descEn: 'Range along the incline' },
    ],
    quantities: [
      { symbol: 'α, β', name: 'Góc ném & góc dốc', nameEn: 'Launch & incline angles', unit: '°', desc: 'α đo từ phương ngang; α − β là góc hợp với mặt dốc', descEn: 'α from horizontal; α − β from slope surface' },
      { symbol: 'L', name: 'Tầm xa dọc dốc', nameEn: 'Slope range', unit: 'm', desc: 'Khoảng cách từ chân dốc tới điểm rơi trên dốc', descEn: 'Distance along inclined plane' },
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
          const gPar = -p.g * Math.sin(b);
          const gPerp = -p.g * Math.cos(b);
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: s.y, dx: gPar * Math.cos(b), dy: gPar * Math.sin(b), label: 'g_∥', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: -gPerp * Math.sin(b), dy: gPerp * Math.cos(b), label: 'g_⊥', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [makeCheck('Tầm xa trên dốc L', 'Range along ramp L', 'v₀²[sin(2α−β)−sinβ]/(g cos²β)', Lana, Lnum, 'm', 0.01)],
        badges: [{ label: `Tối ưu khi α = ${(45 + p.beta / 2).toFixed(1)}°`, labelEn: `Max range at α = ${(45 + p.beta / 2).toFixed(1)}°`, tone: 'ok' }],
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
      { key: 'vb', label: 'Tốc độ thuyền / nước', labelEn: 'Boat speed wrt water', symbol: 'v_b', unit: 'm/s', min: 1, max: 12, step: 0.2, default: 5, customMin: 0.5 },
      { key: 'vr', label: 'Tốc độ dòng nước', labelEn: 'River current speed', symbol: 'v_n', unit: 'm/s', min: 0, max: 8, step: 0.2, default: 3, customMin: 0 },
      { key: 'heading', label: 'Góc hướng mũi thuyền', labelEn: 'Heading angle', symbol: 'θ', unit: '°', min: 20, max: 160, step: 1, default: 90, customMin: 5, customMax: 175 },
      { key: 'width', label: 'Bề rộng sông', labelEn: 'River width', symbol: 'W', unit: 'm', min: 20, max: 200, step: 5, default: 80, customMin: 5 },
    ],
    presets: [
      { name: 'Qua nhanh nhất (θ = 90°)', nameEn: 'Fastest crossing (90°)', params: { vb: 5, vr: 3, heading: 90, width: 80 } },
      { name: 'Sang thẳng bờ đối diện', nameEn: 'Straight across', params: { vb: 5, vr: 3, heading: 127, width: 80 } },
    ],
    formulas: [
      { expr: 'v_đất = v_b + v_n  ⇒  vₓ = v_n + v_b cosθ,  vᵧ = v_b sinθ', desc: 'Định lý cộng vận tốc Galilê & hai thành phần vuông góc', descEn: 'Galilean velocity addition & orthogonal components' },
      { expr: 't = W / (v_b·sinθ),  Δx = vₓ · t', desc: 'Thời gian qua sông và độ dạt xuôi dòng', descEn: 'Crossing time and downstream drift' },
    ],
    quantities: [
      { symbol: 'v_b, v_n', name: 'Vận tốc thuyền & dòng nước', nameEn: 'Boat & current speed', unit: 'm/s', desc: 'v_b so với nước, v_n hướng theo +x', descEn: 'Boat wrt water, river current along +x' },
      { symbol: 'Δx', name: 'Độ dạt hạ lưu', nameEn: 'Downstream drift', unit: 'm', desc: 'Quãng đường bị trôi dọc theo bờ sông', descEn: 'Lateral displacement along riverbank' },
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
      const numPath = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
      const anaPath = Math.hypot(drift, p.width);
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
            { originX: s.x, originY: s.y, dx: vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Quãng đường tổng ∫v dt', 'Total path length', '√(Δx² + W²)', anaPath, numPath, 'm', 0.01),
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
      { key: 'D', label: 'Khoảng cách ngang', labelEn: 'Horizontal distance', symbol: 'D', unit: 'm', min: 10, max: 50, step: 1, default: 24, customMin: 2 },
      { key: 'H', label: 'Độ cao mục tiêu', labelEn: 'Target height', symbol: 'H', unit: 'm', min: 5, max: 35, step: 1, default: 18, customMin: 1 },
      { key: 'v0', label: 'Tốc độ đạn', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 12, max: 50, step: 1, default: 28, customMin: 2 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Va chạm trên không', nameEn: 'Mid-air hit', params: { D: 24, H: 18, v0: 28, g: 9.81 } },
      { name: 'Chạm đất cùng lúc', nameEn: 'Low speed', params: { D: 24, H: 18, v0: 16, g: 9.81 } },
    ],
    formulas: [
      { expr: 'tanθ = H / D,  v₀_min = √(g(D²+H²) / (2H))', desc: 'Góc nhắm thẳng và tốc độ tối thiểu gặp trên không', descEn: 'Direct aim angle & min speed for mid-air hit' },
      { expr: 'y₁(t) = v₀sinθ·t − ½gt²,  y₂(t) = H − ½gt²', desc: 'Cả hai rơi tự do cùng lượng ½gt² nên gặp nhau tại t = D/(v₀cosθ)', descEn: 'Equal vertical free-fall drop ½gt² guarantees collision' },
    ],
    quantities: [
      { symbol: 'D, H', name: 'Toạ độ ban đầu mục tiêu', nameEn: 'Target initial position', unit: 'm', desc: 'Vị trí (D, H) của mục tiêu lúc buông rơi', descEn: 'Target release point (D, H)' },
      { symbol: 'v₁ₓ, v₁ᵧ', name: 'Thành phần vận tốc đạn', nameEn: 'Projectile components', unit: 'm/s', desc: 'v₁ₓ hướng tới mục tiêu, v₁ᵧ giảm bởi trọng lực', descEn: 'Horizontal & vertical bullet velocity' },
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
      const vMin = Math.sqrt((p.g * (p.D * p.D + p.H * p.H)) / (2 * p.H));
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: p.D * 1.15, yMin: 0, yMax: p.H * 1.15 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'v₁ₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'v₁ᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x2 ?? p.D, originY: s.y2 ?? 0, dx: 0, dy: -p.g * s.t, label: 'v₂', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Khoảng cách khi t = T', 'Separation at t = T', '|r₁ − r₂|', tHit <= tFall ? 0 : Math.max(0, p.D - vx0 * tFall), gap, 'm', 0.05)],
        badges: [{ label: tHit <= tFall ? 'Trúng mục tiêu trên không!' : `Chạm đất trước (cần v₀ ≥ ${vMin.toFixed(1)} m/s)`, labelEn: tHit <= tFall ? 'Hit in mid-air!' : `Lands first (need v₀ ≥ ${vMin.toFixed(1)} m/s)`, tone: tHit <= tFall ? 'ok' : 'warn' }],
        summary: [
          { label: 'Thời điểm gặp', labelEn: 'Collision time', value: T, unit: 's', digits: 2 },
          { label: 'Độ cao gặp', labelEn: 'Collision height', value: last.y, unit: 'm', digits: 2 },
          { label: 'v₀ tối thiểu', labelEn: 'Min v₀ for hit', value: vMin, unit: 'm/s', digits: 1 },
        ],
      };
    },
  },

  crosswind: {
    id: 'crosswind',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 8, max: 35, step: 0.5, default: 20, customMin: 1 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 15, max: 80, step: 1, default: 45, customMin: 5, customMax: 89 },
      { key: 'ax', label: 'Gia tốc gió ngang', labelEn: 'Wind accel a_x', symbol: 'aₓ', unit: 'm/s²', min: -6, max: 6, step: 0.2, default: -2.5 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Gió ngược (−2.5 m/s²)', nameEn: 'Headwind (−2.5 m/s²)', params: { v0: 20, angle: 45, ax: -2.5, g: 9.81 } },
      { name: 'Gió xuôi (+3 m/s²)', nameEn: 'Tailwind (+3 m/s²)', params: { v0: 20, angle: 45, ax: 3, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x(t) = v₀cosθ·t + ½aₓ·t²,  vₓ(t) = v₀cosθ + aₓt', desc: 'Gia tốc ngang không đổi làm lệch tầm bay', descEn: 'Constant wind accel shifts horizontal range' },
      { expr: 'T = 2v₀sinθ / g,  a = √(aₓ² + g²)', desc: 'Thời gian bay không đổi; gia tốc toàn phần nghiêng góc tan⁻¹(aₓ/g)', descEn: 'Flight time unchanged; total tilted accel' },
    ],
    quantities: [
      { symbol: 'aₓ', name: 'Gia tốc gió ngang', nameEn: 'Horizontal wind accel', unit: 'm/s²', desc: 'Dương khi gió xuôi, âm khi gió ngược chiều ném', descEn: 'Positive for tailwind, negative for headwind' },
      { symbol: 'R − R₀', name: 'Độ lệch tầm bay do gió', nameEn: 'Wind drift ΔR', unit: 'm', desc: 'ΔR = ½aₓT² so với quỹ đạo không gió', descEn: 'ΔR = ½aₓT² relative to no-wind range' },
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
      const numR = trapz(samples.map((s) => s.t), samples.map((s) => s.vx));
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: s.y, dx: p.ax, dy: -p.g, label: 'a', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: s.y, dx: p.ax, dy: 0, label: 'a_gió', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel', isComponent: true },
          ];
        },
        checks: [makeCheck('Tầm xa R = ∫vₓ dt', 'Range R = ∫vₓ dt', 'v₀cosθ·T + ½aₓT²', R, numR, 'm', 0.01)],
        badges: [{ label: `Độ lệch gió ΔR = ${(0.5 * p.ax * T * T).toFixed(2)} m`, labelEn: `Wind drift ΔR = ${(0.5 * p.ax * T * T).toFixed(2)} m`, tone: 'ok' }],
        summary: [
          { label: 'Thời gian bay', labelEn: 'Flight time', value: T, unit: 's', digits: 2 },
          { label: 'Tầm bay', labelEn: 'Range', value: R, unit: 'm', digits: 2 },
          { label: 'Độ lệch gió', labelEn: 'Wind shift', value: 0.5 * p.ax * T * T, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  wall_bounce: {
    id: 'wall_bounce',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném', labelEn: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 8, max: 30, step: 0.5, default: 18, customMin: 1 },
      { key: 'angle', label: 'Góc ném', labelEn: 'Launch angle', symbol: 'θ', unit: '°', min: 15, max: 75, step: 1, default: 42, customMin: 5, customMax: 85 },
      { key: 'xw', label: 'Vị trí tường', labelEn: 'Wall position', symbol: 'x_w', unit: 'm', min: 5, max: 30, step: 0.5, default: 15, customMin: 1 },
      { key: 'e', label: 'Hệ số phục hồi', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0.2, max: 1, step: 0.05, default: 0.8, customMin: 0, customMax: 1 },
    ],
    presets: [
      { name: 'Nảy đàn hồi e = 1', nameEn: 'Elastic e = 1', params: { v0: 18, angle: 42, xw: 15, e: 1 } },
      { name: 'Mất năng lượng e = 0.6', nameEn: 'Inelastic e = 0.6', params: { v0: 18, angle: 42, xw: 15, e: 0.6 } },
    ],
    formulas: [
      { expr: 'vₓ\' = −e · vₓ,  vᵧ\' = vᵧ', desc: 'Tường đứng nhẵn chỉ đổi chiều và nhân e lần vₓ', descEn: 'Smooth vertical wall reverses & scales vₓ by e' },
      { expr: 'ΔK / m = ½(1 − e²)·vₓ²', desc: 'Phần động năng tiêu hao sau va chạm tường', descEn: 'Specific kinetic energy lost on wall impact' },
    ],
    quantities: [
      { symbol: 'x_w', name: 'Vị trí tường thẳng đứng', nameEn: 'Wall coordinate', unit: 'm', desc: 'Mặt phẳng x = x_w mà vật nảy ngược lại', descEn: 'Vertical wall plane x = x_w' },
      { symbol: 'e', name: 'Hệ số phục hồi', nameEn: 'Restitution coeff', unit: '1', desc: 'Tỉ số tốc độ pháp tuyến bật ra / tới tường', descEn: 'Ratio of post- to pre-impact normal speed' },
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
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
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
      { key: 'vc', label: 'Vận tốc xe', labelEn: 'Cart speed', symbol: 'v_xe', unit: 'm/s', min: 2, max: 20, step: 0.5, default: 8, customMin: 0.5 },
      { key: 'vy0', label: 'Vận tốc ném đứng', labelEn: 'Vertical throw speed', symbol: 'vᵧ₀', unit: 'm/s', min: 5, max: 25, step: 0.5, default: 14, customMin: 1 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Xe chạy đều 8 m/s', nameEn: 'Cart at 8 m/s', params: { vc: 8, vy0: 14, g: 9.81 } },
      { name: 'Xe chạy nhanh 16 m/s', nameEn: 'Fast cart 16 m/s', params: { vc: 16, vy0: 14, g: 9.81 } },
    ],
    formulas: [
      { expr: 'x_đất(t) = v_xe·t,  y(t) = vᵧ₀·t − ½gt²', desc: 'Quỹ đạo parabol trong hệ quy chiếu mặt đất', descEn: 'Parabola in ground frame' },
      { expr: 'v_đất = v_xe + v_bóng/xe', desc: 'Hai thành phần vận tốc độc lập: ngang theo xe, đứng do trọng lực', descEn: 'Independent horizontal cart speed & vertical gravity motion' },
    ],
    quantities: [
      { symbol: 'v_xe', name: 'Vận tốc hệ quy chiếu xe', nameEn: 'Cart frame velocity', unit: 'm/s', desc: 'Thành phần vận tốc ngang chung của xe và bóng', descEn: 'Shared horizontal velocity of cart and ball' },
      { symbol: 'v_bóng/xe', name: 'Vận tốc bóng so với xe', nameEn: 'Ball velocity wrt cart', unit: 'm/s', desc: 'Luôn hướng thẳng đứng lên/xuống', descEn: 'Always purely vertical' },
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
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v_đất', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'v_xe', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'v_b/xe', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Độ lệch ngang so với xe', 'Horizontal offset from cart', 'x_bóng − x_xe', 0, Math.abs(last.x - (last.x2 ?? last.x)), 'm', 0.01),
          makeCheck('Độ cao cực đại', 'Peak height', 'vᵧ₀²/(2g)', (p.vy0 * p.vy0) / (2 * p.g), samples.reduce((m, s) => Math.max(m, s.y), 0), 'm', 0.01),
        ],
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
      { key: 'v1', label: 'Tốc độ vật 1', labelEn: 'Speed 1', symbol: 'v₁', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 20, customMin: 2 },
      { key: 'a1', label: 'Góc ném vật 1', labelEn: 'Angle 1', symbol: 'θ₁', unit: '°', min: 15, max: 75, step: 1, default: 45, customMin: 5, customMax: 85 },
      { key: 'v2', label: 'Tốc độ vật 2', labelEn: 'Speed 2', symbol: 'v₂', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 20, customMin: 2 },
      { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Initial separation', symbol: 'd', unit: 'm', min: 10, max: 60, step: 1, default: 32, customMin: 2 },
    ],
    presets: [
      { name: 'Đối đầu đối xứng', nameEn: 'Symmetric collision', params: { v1: 20, a1: 45, v2: 20, d: 32 } },
      { name: 'Khác tốc độ', nameEn: 'Different speeds', params: { v1: 24, a1: 40, v2: 18, d: 34 } },
    ],
    formulas: [
      { expr: 'v₁sinθ₁ = v₂sinθ₂', desc: 'Điều kiện đồng độ cao y₁(t) = y₂(t) để gặp nhau', descEn: 'Equal vertical speed condition for collision' },
      { expr: 't_gặp = d / (v₁cosθ₁ + v₂cosθ₂)', desc: 'Thời điểm hai vật gặp nhau', descEn: 'Collision time' },
    ],
    quantities: [
      { symbol: 'v₁ₓ, v₂ₓ', name: 'Vận tốc tiếp cận ngang', nameEn: 'Horizontal approach speeds', unit: 'm/s', desc: 'Tổng độ lớn quyết định thời gian gặp t = d/(|v₁ₓ|+|v₂ₓ|)', descEn: 'Sum sets collision time' },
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
            { originX: s.x, originY: s.y, dx: vx1, dy: 0, label: 'v₁ₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x2 ?? p.d, originY: s.y2 ?? 0, dx: vx2, dy: s.vy, label: 'v₂', color: '#DC2626', kind: 'accel' },
            { originX: s.x2 ?? p.d, originY: s.y2 ?? 0, dx: vx2, dy: 0, label: 'v₂ₓ', color: '#B45309', kind: 'force', isComponent: true },
          ];
        },
        checks: [makeCheck('Khoảng cách lúc gặp', 'Separation at meeting', '|x₁ − x₂|', tMeet <= tFlight ? 0 : Math.max(0, p.d - (vx1 - vx2) * tFlight), Math.abs(last.x - (last.x2 ?? 0)), 'm', 0.05)],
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
      { key: 'v0', label: 'Tốc độ chung', labelEn: 'Common speed', symbol: 'v₀', unit: 'm/s', min: 10, max: 35, step: 0.5, default: 22, customMin: 2 },
      { key: 'a1', label: 'Góc ném 1', labelEn: 'Angle 1', symbol: 'θ₁', unit: '°', min: 10, max: 80, step: 1, default: 30, customMin: 5, customMax: 85 },
      { key: 'a2', label: 'Góc ném 2 (so sánh)', labelEn: 'Angle 2', symbol: 'θ₂', unit: '°', min: 10, max: 80, step: 1, default: 60, customMin: 5, customMax: 85 },
      { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
    ],
    presets: [
      { name: 'Hai góc phụ nhau 30° & 60°', nameEn: 'Complementary 30° & 60°', params: { v0: 22, a1: 30, a2: 60, g: 9.81 } },
      { name: '25° & 45°', nameEn: '25° & 45°', params: { v0: 22, a1: 25, a2: 45, g: 9.81 } },
    ],
    formulas: [
      { expr: 'R(θ) = v₀²sin(2θ)/g,  H(θ) = v₀²sin²θ/(2g)', desc: 'Hai góc phụ nhau θ₁ + θ₂ = 90° cho cùng tầm bay R', descEn: 'Complementary angles θ₁ + θ₂ = 90° yield equal range' },
      { expr: 'T(θ) = 2v₀sinθ / g', desc: 'Góc lớn hơn bay lâu và đạt đỉnh cao hơn', descEn: 'Steeper angle stays airborne longer and higher' },
    ],
    quantities: [
      { symbol: 'R₁, R₂', name: 'Tầm bay xa hai góc', nameEn: 'Ranges for θ₁, θ₂', unit: 'm', desc: 'Bằng nhau khi θ₁ + θ₂ = 90°', descEn: 'Equal when θ₁ + θ₂ = 90°' },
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
        samples.push({ t, x: x1, y: y1, vx: p.v0 * Math.cos(th1), vy: p.v0 * Math.sin(th1) - p.g * t1, ax: 0, ay: -p.g, speed: p.v0, x2, y2, vx2: p.v0 * Math.cos(th2), vy2: p.v0 * Math.sin(th2) - p.g * t2 });
      }
      const R1 = (p.v0 * p.v0 * Math.sin(2 * th1)) / p.g;
      const R2 = (p.v0 * p.v0 * Math.sin(2 * th2)) / p.g;
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: 0 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'v₁ₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: s.vx2 ?? 0, dy: s.vy2 ?? 0, label: 'v₂', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Tầm xa góc 1', 'Range angle 1', 'v₀²sin(2θ₁)/g', R1, last.x, 'm', 0.02),
          makeCheck('Tầm xa góc 2', 'Range angle 2', 'v₀²sin(2θ₂)/g', R2, last.x2 ?? R2, 'm', 0.02),
        ],
        badges: [{ label: Math.abs(R1 - R2) < 0.5 ? 'Hai góc phụ nhau: tầm bay bằng nhau!' : `Chênh lệch tầm bay ${Math.abs(R1 - R2).toFixed(1)} m`, labelEn: Math.abs(R1 - R2) < 0.5 ? 'Complementary angles: equal range!' : `Range diff ${Math.abs(R1 - R2).toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Tầm bay R₁', labelEn: 'Range R₁', value: R1, unit: 'm', digits: 2 },
          { label: 'Tầm bay R₂', labelEn: 'Range R₂', value: R2, unit: 'm', digits: 2 },
        ],
      };
    },
  },
};
