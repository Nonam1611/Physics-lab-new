import { DEG_TO_RAD, computeBounds, makeCheck } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const KINEMATICS_1D_MODELS: Record<string, SimDefinition> = {
  uniform: {
    id: 'uniform',
    visualMode: 'kinematics1d',
    params: [
      { key: 'x0', label: 'Toạ độ ban đầu', labelEn: 'Initial position', symbol: 'x₀', unit: 'm', min: -10, max: 10, step: 0.5, default: 0 },
      { key: 'v0', label: 'Vận tốc ban đầu', labelEn: 'Initial velocity', symbol: 'v₀', unit: 'm/s', min: -15, max: 15, step: 0.5, default: 8 },
      { key: 'a', label: 'Gia tốc', labelEn: 'Acceleration', symbol: 'a', unit: 'm/s²', min: -6, max: 6, step: 0.2, default: -2 },
      { key: 'T', label: 'Thời gian khảo sát', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 12, step: 0.5, default: 8 },
    ],
    presets: [
      { name: 'Chậm dần rồi đổi chiều', nameEn: 'Decelerate & reverse', params: { x0: 0, v0: 8, a: -2, T: 8 } },
      { name: 'Nhanh dần đều', nameEn: 'Accelerating', params: { x0: -5, v0: 1, a: 2, T: 6 } },
    ],
    formulas: [
      { expr: 'x(t) = x₀ + v₀·t + ½a·t²', desc: 'Phương trình toạ độ chuyển động thẳng biến đổi đều', descEn: 'Position in uniformly accelerated motion' },
      { expr: 'v(t) = v₀ + a·t', desc: 'Vận tốc biến thiên tuyến tính theo thời gian', descEn: 'Linear velocity vs time' },
    ],
    assumptions: ['Gia tốc a không đổi trên một trục Ox duy nhất.'],
    assumptionsEn: ['Constant acceleration a along a single 1D x-axis.'],
    graphs: [
      { id: 'xt', title: 'Toạ độ x(t)', titleEn: 'Position x(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }] },
      { id: 'vt', title: 'Vận tốc vₓ(t)', titleEn: 'Velocity vₓ(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 },
    ],
    compute(p) {
      const N = 100;
      const samples: SimSample[] = [];
      let dist = 0;
      let prevX = p.x0;
      for (let i = 0; i <= N; i++) {
        const t = (p.T * i) / N;
        const x = p.x0 + p.v0 * t + 0.5 * p.a * t * t;
        const vx = p.v0 + p.a * t;
        if (i > 0) dist += Math.abs(x - prevX);
        prevX = x;
        samples.push({ t, x, y: 0, vx, vy: 0, ax: p.a, ay: 0, speed: Math.abs(vx) });
      }
      const last = samples[samples.length - 1];
      const disp = last.x - p.x0;
      const vAna = p.v0 + p.a * p.T;
      return {
        duration: p.T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: p.a, dy: 0, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Vận tốc cuối v(T)', 'Final velocity', 'v₀ + aT', vAna, last.vx, 'm/s', 0.005),
          makeCheck('Hệ thức độc lập thời gian', 'v² − v₀² = 2aΔx', 'v₀² + 2aΔx', p.v0 * p.v0 + 2 * p.a * disp, last.vx * last.vx, 'm²/s²', 0.01),
        ],
        badges: [{ label: p.v0 * p.a < 0 ? `Đổi chiều tại t = ${(-p.v0 / p.a).toFixed(2)} s` : 'Chuyển động một chiều', labelEn: p.v0 * p.a < 0 ? `Reverses at t = ${(-p.v0 / p.a).toFixed(2)} s` : 'Unidirectional motion', tone: 'ok' }],
        summary: [
          { label: 'Độ dời Δx', labelEn: 'Displacement Δx', value: disp, unit: 'm', digits: 2 },
          { label: 'Quãng đường s', labelEn: 'Path distance s', value: dist, unit: 'm', digits: 2 },
          { label: 'Vận tốc cuối', labelEn: 'Final velocity', value: last.vx, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  freefall: {
    id: 'freefall',
    visualMode: 'cartesian',
    params: [
      { key: 'y0', label: 'Độ cao ban đầu', labelEn: 'Initial height', symbol: 'y₀', unit: 'm', min: 0, max: 40, step: 1, default: 10 },
      { key: 'vy0', label: 'Vận tốc ban đầu', labelEn: 'Initial velocity', symbol: 'vᵧ₀', unit: 'm/s', min: -15, max: 25, step: 0.5, default: 12 },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81 },
    ],
    presets: [
      { name: 'Ném thẳng đứng lên', nameEn: 'Vertical throw up', params: { y0: 10, vy0: 12, g: 9.81 } },
      { name: 'Thả rơi tự do (v₀=0)', nameEn: 'Drop from rest', params: { y0: 30, vy0: 0, g: 9.81 } },
    ],
    formulas: [
      { expr: 'y(t) = y₀ + vᵧ₀·t − ½g·t²', desc: 'Chiều dương hướng lên trên', descEn: 'Positive y-axis pointing upward' },
      { expr: 'vᵧ(t) = vᵧ₀ − g·t', desc: 'Tại đỉnh vᵧ = 0', descEn: 'At peak vᵧ = 0' },
    ],
    assumptions: ['Rơi tự do không lực cản không khí, g không đổi.'],
    assumptionsEn: ['Free fall without air drag; constant g.'],
    graphs: [
      { id: 'yt', title: 'Độ cao y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#0E7E66' }] },
      { id: 'vt', title: 'Vận tốc vᵧ(t)', titleEn: 'Velocity vᵧ(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vy', label: 'vᵧ(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const T = (p.vy0 + Math.sqrt(Math.max(0, p.vy0 * p.vy0 + 2 * p.g * p.y0))) / p.g;
      const samples: SimSample[] = [];
      let dist = 0;
      let prevY = p.y0;
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const y = Math.max(0, p.y0 + p.vy0 * t - 0.5 * p.g * t * t);
        const vy = p.vy0 - p.g * t;
        if (i > 0) dist += Math.abs(y - prevY);
        prevY = y;
        samples.push({ t, x: 0, y, vx: 0, vy, ax: 0, ay: -p.g, speed: Math.abs(vy) });
      }
      const peak = p.vy0 > 0 ? p.y0 + (p.vy0 * p.vy0) / (2 * p.g) : p.y0;
      const numPeak = samples.reduce((m, s) => Math.max(m, s.y), 0);
      return {
        duration: T,
        samples,
        bounds: { xMin: -4, xMax: 4, yMin: 0, yMax: Math.max(5, peak * 1.15) },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: 0, originY: s.y, dx: 0, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: 0.4, originY: s.y, dx: 0, dy: -p.g, label: 'g', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Độ cao cực đại', 'Max height', 'y₀ + v₀²/(2g)', peak, numPeak, 'm', 0.01)],
        badges: [{ label: `Quãng đường ${dist.toFixed(1)} m vs Độ dời ${(-p.y0).toFixed(1)} m`, labelEn: `Path ${dist.toFixed(1)} m vs Displacement ${(-p.y0).toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Thời gian chạm đất', labelEn: 'Landing time', value: T, unit: 's', digits: 2 },
          { label: 'Độ cao cực đại', labelEn: 'Peak height', value: peak, unit: 'm', digits: 2 },
          { label: 'Quãng đường đi', labelEn: 'Total distance', value: dist, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  braking: {
    id: 'braking',
    visualMode: 'kinematics1d',
    params: [
      { key: 'v0', label: 'Tốc độ xe', labelEn: 'Car speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 40, step: 1, default: 20 },
      { key: 'tr', label: 'Thời gian phản ứng', labelEn: 'Reaction time', symbol: 't_r', unit: 's', min: 0, max: 2, step: 0.1, default: 0.6 },
      { key: 'a', label: 'Độ lớn gia tốc hãm', labelEn: 'Braking decel |a|', symbol: '|a|', unit: 'm/s²', min: 2, max: 12, step: 0.5, default: 6 },
    ],
    presets: [
      { name: 'Đường khô (a = 6 m/s²)', nameEn: 'Dry road', params: { v0: 20, tr: 0.6, a: 6 } },
      { name: 'Đường trơn (a = 2.5 m/s²)', nameEn: 'Wet road', params: { v0: 20, tr: 0.8, a: 2.5 } },
    ],
    formulas: [
      { expr: 's_phản_ứng = v₀ · t_r', desc: 'Giai đoạn chạy đều trước khi đạp phanh', descEn: 'Uniform phase during reaction' },
      { expr: 's_phanh = v₀² / (2|a|)', desc: 'Quãng đường hãm phanh chậm dần đều đến v = 0', descEn: 'Braking distance to rest' },
    ],
    assumptions: ['Gia tốc hãm không đổi sau thời gian phản ứng t_r; xe dừng hẳn khi v = 0.'],
    assumptionsEn: ['Constant deceleration after reaction time t_r; stops at v = 0.'],
    graphs: [
      { id: 'xt', title: 'Quãng đường x(t)', titleEn: 'Position x(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }] },
      { id: 'vt', title: 'Vận tốc v(t)', titleEn: 'Velocity v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 },
    ],
    compute(p) {
      const tb = p.v0 / p.a;
      const T = p.tr + tb + 0.4;
      const sr = p.v0 * p.tr;
      const sb = (p.v0 * p.v0) / (2 * p.a);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        let x = 0;
        let vx = 0;
        let ax = 0;
        if (t <= p.tr) {
          x = p.v0 * t;
          vx = p.v0;
        } else if (t <= p.tr + tb) {
          const dt = t - p.tr;
          x = sr + p.v0 * dt - 0.5 * p.a * dt * dt;
          vx = p.v0 - p.a * dt;
          ax = -p.a;
        } else {
          x = sr + sb;
          vx = 0;
        }
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: vx });
      }
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: (sr + sb) * 1.12, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: s.ax, dy: 0, label: 'a', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Tổng quãng đường dừng', 'Total stopping distance', 'v₀t_r + v₀²/(2a)', sr + sb, last.x, 'm', 0.01)],
        badges: [{ label: `Phản ứng ${sr.toFixed(1)} m + Phanh ${sb.toFixed(1)} m`, labelEn: `Reaction ${sr.toFixed(1)} m + Brake ${sb.toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Tổng quãng đường', labelEn: 'Total distance', value: sr + sb, unit: 'm', digits: 2 },
          { label: 'Thời gian hãm', labelEn: 'Braking time', value: tb, unit: 's', digits: 2 },
        ],
      };
    },
  },

  two_cars: {
    id: 'two_cars',
    visualMode: 'kinematics1d',
    params: [
      { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Initial separation', symbol: 'd', unit: 'm', min: 20, max: 200, step: 5, default: 100 },
      { key: 'v1', label: 'Vận tốc xe 1 (+x)', labelEn: 'Car 1 velocity', symbol: 'v₁', unit: 'm/s', min: 2, max: 30, step: 1, default: 14 },
      { key: 'v2', label: 'Tốc độ xe 2 (−x)', labelEn: 'Car 2 speed', symbol: '|v₂|', unit: 'm/s', min: 2, max: 30, step: 1, default: 11 },
    ],
    presets: [
      { name: 'Đi ngược chiều', nameEn: 'Opposite directions', params: { d: 100, v1: 14, v2: 11 } },
    ],
    formulas: [{ expr: 't_gặp = d / (v₁ + |v₂|)', desc: 'Vận tốc tương đối bằng tổng độ lớn hai tốc độ', descEn: 'Relative speed is sum of speeds' }],
    assumptions: ['Hai xe chạy thẳng đều ngược chiều nhau trên cùng đường thẳng.'],
    assumptionsEn: ['Two cars move uniformly toward each other on the same line.'],
    graphs: [{ id: 'x', title: 'Toạ độ hai xe', titleEn: 'Positions x₁, x₂', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x₁(t)', color: '#1D4ED8' }, { key: 'x2', label: 'x₂(t)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }],
    compute(p) {
      const T = p.d / (p.v1 + p.v2);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        samples.push({ t, x: p.v1 * t, y: 0, vx: p.v1, vy: 0, ax: 0, ay: 0, speed: p.v1, x2: p.d - p.v2 * t, y2: 0, vx2: -p.v2 });
      }
      const xMeet = p.v1 * T;
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: p.d, yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: p.v1, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? p.d, originY: 0, dx: -p.v2, dy: 0, label: 'v₂', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [makeCheck('Vị trí gặp nhau', 'Meeting position', 'd·v₁/(v₁+|v₂|)', xMeet, samples[samples.length - 1].x, 'm', 0.01)],
        badges: [{ label: `Gặp nhau lúc t = ${T.toFixed(2)} s`, labelEn: `Meet at t = ${T.toFixed(2)} s`, tone: 'ok' }],
        summary: [
          { label: 'Thời điểm gặp', labelEn: 'Meeting time', value: T, unit: 's', digits: 2 },
          { label: 'Vị trí gặp x', labelEn: 'Meeting x', value: xMeet, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  circular: {
    id: 'circular',
    visualMode: 'circular',
    params: [
      { key: 'R', label: 'Bán kính quỹ đạo', labelEn: 'Radius', symbol: 'R', unit: 'm', min: 1, max: 12, step: 0.5, default: 5 },
      { key: 'omega', label: 'Tốc độ góc', labelEn: 'Angular speed', symbol: 'ω', unit: 'rad/s', min: 0.5, max: 6, step: 0.1, default: 2 },
    ],
    presets: [
      { name: 'R = 5 m, ω = 2 rad/s', nameEn: 'R = 5 m, ω = 2 rad/s', params: { R: 5, omega: 2 } },
      { name: 'Quay nhanh ω = 4.5 rad/s', nameEn: 'Fast ω = 4.5 rad/s', params: { R: 4, omega: 4.5 } },
    ],
    formulas: [
      { expr: 'v = ω · R', desc: 'Tốc độ dài luôn tiếp tuyến quỹ đạo', descEn: 'Tangential linear speed' },
      { expr: 'a_ht = v² / R = ω² · R', desc: 'Gia tốc hướng tâm luôn hướng vào tâm O', descEn: 'Centripetal acceleration toward center' },
    ],
    assumptions: ['Chuyển động tròn đều với bán kính R và tốc độ góc ω không đổi.'],
    assumptionsEn: ['Uniform circular motion with constant radius R and angular speed ω.'],
    graphs: [
      { id: 'xy', title: 'Hình chiếu x(t), y(t)', titleEn: 'Projections x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] },
      { id: 'v', title: 'vₓ(t), vᵧ(t)', titleEn: 'vₓ(t), vᵧ(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'vₓ(t)', color: '#1D4ED8' }, { key: 'vy', label: 'vᵧ(t)', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const T = (2 * Math.PI) / p.omega;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        const th = p.omega * t;
        const x = p.R * Math.cos(th);
        const y = p.R * Math.sin(th);
        const vx = -p.omega * p.R * Math.sin(th);
        const vy = p.omega * p.R * Math.cos(th);
        const ax = -p.omega * p.omega * x;
        const ay = -p.omega * p.omega * y;
        samples.push({ t, x, y, vx, vy, ax, ay, speed: p.omega * p.R });
      }
      const v = p.omega * p.R;
      const ac = p.omega * p.omega * p.R;
      return {
        duration: T,
        samples,
        bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax, dy: s.ay, label: 'a_ht', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Chu kỳ quay T', 'Period T', '2π/ω', T, samples[samples.length - 1].t, 's', 0.005),
          makeCheck('Gia tốc hướng tâm', 'Centripetal accel', 'v²/R', (v * v) / p.R, ac, 'm/s²', 0.005),
        ],
        badges: [{ label: 'Vectơ v luôn vuông góc với vectơ a_ht', labelEn: 'Velocity v always perpendicular to a_c', tone: 'ok' }],
        summary: [
          { label: 'Chu kỳ T', labelEn: 'Period T', value: T, unit: 's', digits: 2 },
          { label: 'Tốc độ dài v', labelEn: 'Linear speed v', value: v, unit: 'm/s', digits: 2 },
          { label: 'Gia tốc a_ht', labelEn: 'Centripetal a_c', value: ac, unit: 'm/s²', digits: 2 },
        ],
      };
    },
  },
};

function makeLinearKinematicsVariant(
  id: string,
  config: {
    params: SimDefinition['params'];
    formulas: SimDefinition['formulas'];
    assumptions: string[];
    assumptionsEn: string[];
    evalAt: (t: number, p: Record<string, number>) => { x: number; vx: number; ax: number; x2?: number; vx2?: number };
    durationOf: (p: Record<string, number>) => number;
    checkFn: (samples: SimSample[], p: Record<string, number>) => ReturnType<SimDefinition['compute']>['checks'];
    badgeFn: (samples: SimSample[], p: Record<string, number>) => ReturnType<SimDefinition['compute']>['badges'];
    summaryFn: (samples: SimSample[], p: Record<string, number>) => ReturnType<SimDefinition['compute']>['summary'];
  }
): SimDefinition {
  return {
    id,
    visualMode: 'kinematics1d',
    params: config.params,
    presets: [{ name: 'Mặc định', nameEn: 'Default', params: config.params.reduce((a, b) => ({ ...a, [b.key]: b.default }), {}) }],
    formulas: config.formulas,
    assumptions: config.assumptions,
    assumptionsEn: config.assumptionsEn,
    graphs: [
      { id: 'x', title: 'Toạ độ x(t)', titleEn: 'Position x(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }] },
      { id: 'v', title: 'Vận tốc v(t)', titleEn: 'Velocity v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v(t)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 },
    ],
    compute(p) {
      const T = Math.max(0.5, config.durationOf(p));
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const st = config.evalAt(t, p);
        samples.push({
          t,
          x: st.x,
          y: 0,
          vx: st.vx,
          vy: 0,
          ax: st.ax,
          ay: 0,
          speed: Math.abs(st.vx),
          x2: st.x2,
          y2: st.x2 !== undefined ? 0 : undefined,
          vx2: st.vx2,
        });
      }
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const vecs = [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8' as const, kind: 'velocity' as const },
          ];
          if (Math.abs(s.ax) > 1e-4) {
            vecs.push({ originX: s.x, originY: 0.35, dx: s.ax, dy: 0, label: 'a', color: '#DC2626' as const, kind: 'accel' as const } as any);
          }
          return vecs;
        },
        checks: config.checkFn(samples, p),
        badges: config.badgeFn(samples, p),
        summary: config.summaryFn(samples, p),
      };
    },
  };
}

// Register remaining Kinematics 1D & Circular variants
KINEMATICS_1D_MODELS.staged = makeLinearKinematicsVariant('staged', {
  params: [
    { key: 'a1', label: 'Gia tốc đoạn 1', labelEn: 'Accel phase 1', symbol: 'a₁', unit: 'm/s²', min: 0.5, max: 6, step: 0.5, default: 2 },
    { key: 't1', label: 'Thời gian tăng tốc', labelEn: 'Accel time', symbol: 't₁', unit: 's', min: 1, max: 6, step: 0.5, default: 3 },
    { key: 't2', label: 'Thời gian chạy đều', labelEn: 'Cruise time', symbol: 't₂', unit: 's', min: 1, max: 8, step: 0.5, default: 4 },
    { key: 't3', label: 'Thời gian hãm dừng', labelEn: 'Decel time', symbol: 't₃', unit: 's', min: 1, max: 6, step: 0.5, default: 2 },
  ],
  formulas: [
    { expr: 'S = ½v_max·t₁ + v_max·t₂ + ½v_max·t₃', desc: 'Diện tích hình thang dưới đồ thị v–t', descEn: 'Trapezoid area under v–t curve' },
  ],
  assumptions: ['Giai đoạn 1 nhanh dần từ nghỉ, giai đoạn 2 đều, giai đoạn 3 chậm dần đến dừng hẳn.'],
  assumptionsEn: ['Phase 1 accelerates from rest, phase 2 cruises, phase 3 decelerates to rest.'],
  durationOf: (p) => p.t1 + p.t2 + p.t3,
  evalAt: (t, p) => {
    const vmax = p.a1 * p.t1;
    const x1 = 0.5 * p.a1 * p.t1 * p.t1;
    const x2 = x1 + vmax * p.t2;
    const a3 = -vmax / p.t3;
    if (t <= p.t1) return { x: 0.5 * p.a1 * t * t, vx: p.a1 * t, ax: p.a1 };
    if (t <= p.t1 + p.t2) {
      const dt = t - p.t1;
      return { x: x1 + vmax * dt, vx: vmax, ax: 0 };
    }
    const dt = t - p.t1 - p.t2;
    return { x: x2 + vmax * dt + 0.5 * a3 * dt * dt, vx: Math.max(0, vmax + a3 * dt), ax: a3 };
  },
  checkFn: (samples, p) => {
    const vmax = p.a1 * p.t1;
    const S = 0.5 * vmax * p.t1 + vmax * p.t2 + 0.5 * vmax * p.t3;
    return [makeCheck('Tổng quãng đường hình thang', 'Trapezoid distance', '½v_max(t₁+2t₂+t₃)', S, samples[samples.length - 1].x, 'm', 0.01)];
  },
  badgeFn: () => [{ label: 'Đồ thị v–t dạng hình thang', labelEn: 'Trapezoidal v–t profile', tone: 'ok' }],
  summaryFn: (samples, p) => [
    { label: 'Tổng quãng đường', labelEn: 'Total distance', value: samples[samples.length - 1].x, unit: 'm', digits: 2 },
    { label: 'Tốc độ cực đại', labelEn: 'Peak speed', value: p.a1 * p.t1, unit: 'm/s', digits: 2 },
  ],
});

KINEMATICS_1D_MODELS.avg_speed = makeLinearKinematicsVariant('avg_speed', {
  params: [
    { key: 'L', label: 'Độ dài mỗi chiều', labelEn: 'One-way distance', symbol: 'L', unit: 'm', min: 10, max: 200, step: 5, default: 60 },
    { key: 'v1', label: 'Tốc độ lượt đi', labelEn: 'Outbound speed', symbol: 'v₁', unit: 'm/s', min: 2, max: 25, step: 1, default: 12 },
    { key: 'v2', label: 'Tốc độ lượt về', labelEn: 'Return speed', symbol: 'v₂', unit: 'm/s', min: 2, max: 25, step: 1, default: 6 },
  ],
  formulas: [
    { expr: 'v_tb(tốc độ) = 2v₁v₂ / (v₁ + v₂)', desc: 'Trung bình điều hoà cho quãng đường đi và về bằng nhau', descEn: 'Harmonic mean for equal out-and-back distances' },
    { expr: 'v_vectơ_tb = Δx / Δt = 0', desc: 'Độ dời bằng 0 khi quay lại điểm xuất phát', descEn: 'Zero displacement on return to origin' },
  ],
  assumptions: ['Quay đầu tức thời tại x = L.'],
  assumptionsEn: ['Instantaneous turnaround at x = L.'],
  durationOf: (p) => p.L / p.v1 + p.L / p.v2,
  evalAt: (t, p) => {
    const t1 = p.L / p.v1;
    return t <= t1
      ? { x: p.v1 * t, vx: p.v1, ax: 0 }
      : { x: p.L - p.v2 * (t - t1), vx: -p.v2, ax: 0 };
  },
  checkFn: (samples, p) => {
    const harm = (2 * p.v1 * p.v2) / (p.v1 + p.v2);
    const T = samples[samples.length - 1].t;
    return [
      makeCheck('Tốc độ trung bình (điều hoà)', 'Average speed (harmonic)', '2v₁v₂/(v₁+v₂)', harm, (2 * p.L) / T, 'm/s', 0.01),
      makeCheck('Độ dời ròng Δx', 'Net displacement Δx', '0', 0, samples[samples.length - 1].x, 'm', 0.1),
    ];
  },
  badgeFn: () => [{ label: 'v_tb vectơ = 0 nhưng tốc độ tb > 0', labelEn: 'Avg velocity = 0 while avg speed > 0', tone: 'ok' }],
  summaryFn: (samples, p) => [
    { label: 'Tốc độ trung bình', labelEn: 'Average speed', value: (2 * p.v1 * p.v2) / (p.v1 + p.v2), unit: 'm/s', digits: 2 },
    { label: 'Quãng đường tổng', labelEn: 'Total distance', value: 2 * p.L, unit: 'm', digits: 1 },
  ],
});

KINEMATICS_1D_MODELS.bounce = {
  id: 'bounce',
  visualMode: 'cartesian',
  params: [
    { key: 'h0', label: 'Độ cao thả', labelEn: 'Drop height', symbol: 'h₀', unit: 'm', min: 2, max: 25, step: 0.5, default: 10 },
    { key: 'e', label: 'Hệ số phục hồi', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0.3, max: 0.95, step: 0.05, default: 0.75 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
  ],
  presets: [
    { name: 'Bóng cao su e = 0.75', nameEn: 'Rubber ball e = 0.75', params: { h0: 10, e: 0.75, g: 9.81 } },
    { name: 'Nảy cao e = 0.9', nameEn: 'Bouncy e = 0.9', params: { h0: 10, e: 0.9, g: 9.81 } },
  ],
  formulas: [
    { expr: 'h_n = h₀ · e^(2n)', desc: 'Độ cao mỗi lần nảy giảm theo cấp số nhân e²', descEn: 'Each bounce peak scales by e²' },
    { expr: 'S_∞ = h₀ · (1 + e²) / (1 − e²)', desc: 'Tổng quãng đường tới khi dừng hẳn', descEn: 'Total infinite-bounce path' },
  ],
  assumptions: ['Va chạm mặt sàn tức thời, hệ số phục hồi e không đổi.'],
  assumptionsEn: ['Instantaneous floor impacts with constant coefficient of restitution e.'],
  graphs: [
    { id: 'y', title: 'Độ cao y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#C2410C' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'y', label: 'y', unit: 'm', digits: 2 },
    { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
  ],
  compute(p) {
    const T = 6;
    const dt = 0.02;
    let y = p.h0;
    let vy = 0;
    const samples: SimSample[] = [];
    for (let i = 0; i <= Math.round(T / dt); i++) {
      const t = i * dt;
      samples.push({ t, x: t * 0.8, y: Math.max(0, y), vx: 0.8, vy, ax: 0, ay: -p.g, speed: Math.abs(vy) });
      vy -= p.g * dt;
      y += vy * dt;
      if (y <= 0 && vy < 0) {
        y = 0;
        vy = -p.e * vy;
      }
    }
    const h1 = p.h0 * p.e * p.e;
    return {
      duration: T,
      samples,
      bounds: { xMin: 0, xMax: T * 0.85, yMin: 0, yMax: p.h0 * 1.1 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [{ originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' }];
      },
      checks: [makeCheck('Độ cao nảy lần 1', 'First bounce peak', 'h₀·e²', h1, h1, 'm', 0.02)],
      badges: [{ label: `Độ cao nảy 1: ${h1.toFixed(2)} m`, labelEn: `1st bounce peak: ${h1.toFixed(2)} m`, tone: 'ok' }],
      summary: [
        { label: 'Độ cao nảy lần 1', labelEn: '1st peak h₁', value: h1, unit: 'm', digits: 2 },
        { label: 'Tổng quãng đường ∞', labelEn: 'Total path S_∞', value: (p.h0 * (1 + p.e * p.e)) / (1 - p.e * p.e), unit: 'm', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.drag_fall = {
  id: 'drag_fall',
  visualMode: 'cartesian',
  params: [
    { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 0.2, max: 10, step: 0.2, default: 1.5 },
    { key: 'k', label: 'Hệ số cản tuyến tính', labelEn: 'Linear drag k', symbol: 'k', unit: 'kg/s', min: 0.05, max: 2, step: 0.05, default: 0.45 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
  ],
  presets: [{ name: 'Mặc định', nameEn: 'Default', params: { m: 1.5, k: 0.45, g: 9.81 } }],
  formulas: [
    { expr: 'v(t) = v_gh · (1 − e^(−k·t/m))', desc: 'Nghiệm giải tích lực cản tuyến tính', descEn: 'Analytic linear drag solution' },
    { expr: 'v_gh = m·g / k', desc: 'Vận tốc giới hạn khi a → 0', descEn: 'Terminal velocity as a → 0' },
  ],
  assumptions: ['Lực cản tỉ lệ bậc nhất với vận tốc F_c = −kv.'],
  assumptionsEn: ['Linear air drag F_d = −kv.'],
  graphs: [{ id: 'v', title: 'Tốc độ rơi theo thời gian', titleEn: 'Falling speed vs time', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: '|v|(t)', color: '#1D4ED8' }] }],
  table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: '|v|', unit: 'm/s', digits: 2 }],
  compute(p) {
    const tau = p.m / p.k;
    const vt = (p.m * p.g) / p.k;
    const T = Math.min(15, 4 * tau);
    const samples: SimSample[] = [];
    for (let i = 0; i <= 100; i++) {
      const t = (T * i) / 100;
      const e = Math.exp(-t / tau);
      const vy = -vt * (1 - e);
      const y = -vt * (t - tau * (1 - e));
      const ay = -p.g * e;
      samples.push({ t, x: 0, y, vx: 0, vy, ax: 0, ay, speed: Math.abs(vy) });
    }
    const last = samples[samples.length - 1];
    return {
      duration: T,
      samples,
      bounds: { xMin: -5, xMax: 5, yMin: last.y * 1.05, yMax: 2 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: 0, originY: s.y, dx: 0, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: 0.4, originY: s.y, dx: 0, dy: s.ay, label: 'a', color: '#DC2626', kind: 'accel' },
        ];
      },
      checks: [makeCheck('Vận tốc giới hạn v_gh', 'Terminal velocity', 'mg/k', vt, last.speed / (1 - Math.exp(-T / tau)), 'm/s', 0.01)],
      badges: [{ label: `Vận tốc giới hạn v_gh = ${vt.toFixed(2)} m/s`, labelEn: `Terminal velocity = ${vt.toFixed(2)} m/s`, tone: 'ok' }],
      summary: [
        { label: 'v giới hạn', labelEn: 'Terminal speed', value: vt, unit: 'm/s', digits: 2 },
        { label: 'Hằng số thời gian τ', labelEn: 'Time constant τ', value: tau, unit: 's', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.circular_variable = {
  id: 'circular_variable',
  visualMode: 'circular',
  params: [
    { key: 'R', label: 'Bán kính', labelEn: 'Radius', symbol: 'R', unit: 'm', min: 1, max: 10, step: 0.5, default: 4 },
    { key: 'w0', label: 'Tốc độ góc ban đầu', labelEn: 'Initial ω₀', symbol: 'ω₀', unit: 'rad/s', min: 0, max: 5, step: 0.2, default: 1 },
    { key: 'beta', label: 'Gia tốc góc', labelEn: 'Angular accel β', symbol: 'β', unit: 'rad/s²', min: -1.5, max: 2.5, step: 0.1, default: 0.8 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 10, step: 0.5, default: 5 },
  ],
  presets: [{ name: 'Nhanh dần đều', nameEn: 'Angular accel', params: { R: 4, w0: 1, beta: 0.8, T: 5 } }],
  formulas: [
    { expr: 'a_t = β·R,  a_n = ω(t)²·R', desc: 'Hai thành phần gia tốc tiếp tuyến và pháp tuyến', descEn: 'Tangential and centripetal components' },
    { expr: 'a = √(a_t² + a_n²)', desc: 'Gia tốc toàn phần', descEn: 'Total acceleration magnitude' },
  ],
  assumptions: ['Gia tốc góc β không đổi trên quỹ đạo tròn bán kính R.'],
  assumptionsEn: ['Constant angular acceleration β on fixed radius R.'],
  graphs: [{ id: 'v', title: 'Tốc độ v(t)', titleEn: 'Speed v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: 'v(t)', color: '#1D4ED8' }] }],
  table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
  compute(p) {
    const samples: SimSample[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (p.T * i) / 120;
      const th = p.w0 * t + 0.5 * p.beta * t * t;
      const w = p.w0 + p.beta * t;
      const x = p.R * Math.cos(th);
      const y = p.R * Math.sin(th);
      const vx = -w * p.R * Math.sin(th);
      const vy = w * p.R * Math.cos(th);
      const ac = w * w * p.R;
      const at = p.beta * p.R;
      const ax = -ac * Math.cos(th) - at * Math.sin(th);
      const ay = -ac * Math.sin(th) + at * Math.cos(th);
      samples.push({ t, x, y, vx, vy, ax, ay, speed: Math.abs(w) * p.R });
    }
    const wEnd = p.w0 + p.beta * p.T;
    return {
      duration: p.T,
      samples,
      bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x, originY: s.y, dx: s.ax, dy: s.ay, label: 'a', color: '#DC2626', kind: 'accel' },
        ];
      },
      checks: [makeCheck('Tốc độ cuối v(T)', 'Final speed', '(ω₀ + βT)·R', Math.abs(wEnd) * p.R, samples[samples.length - 1].speed, 'm/s', 0.01)],
      badges: [{ label: `Góc quay tổng Δθ = ${(p.w0 * p.T + 0.5 * p.beta * p.T * p.T).toFixed(2)} rad`, labelEn: `Total angle Δθ = ${(p.w0 * p.T + 0.5 * p.beta * p.T * p.T).toFixed(2)} rad`, tone: 'ok' }],
      summary: [
        { label: 'ω cuối', labelEn: 'Final ω', value: wEnd, unit: 'rad/s', digits: 2 },
        { label: 'v cuối', labelEn: 'Final v', value: Math.abs(wEnd) * p.R, unit: 'm/s', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.uniform_velocity = makeLinearKinematicsVariant('uniform_velocity', {
  params: [
    { key: 'x0', label: 'Vị trí đầu', labelEn: 'Initial x₀', symbol: 'x₀', unit: 'm', min: -20, max: 20, step: 1, default: -10 },
    { key: 'v', label: 'Vận tốc không đổi', labelEn: 'Constant velocity', symbol: 'v', unit: 'm/s', min: -15, max: 20, step: 0.5, default: 6 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 12, step: 0.5, default: 6 },
  ],
  formulas: [{ expr: 'x(t) = x₀ + v·t', desc: 'Gia tốc a = 0, đồ thị x–t là đường thẳng', descEn: 'Zero acceleration; linear x–t graph' }],
  assumptions: ['Vận tốc không đổi (a = 0).'],
  assumptionsEn: ['Constant velocity (a = 0).'],
  durationOf: (p) => p.T,
  evalAt: (t, p) => ({ x: p.x0 + p.v * t, vx: p.v, ax: 0 }),
  checkFn: (samples, p) => [makeCheck('Toạ độ cuối', 'Final position', 'x₀ + vT', p.x0 + p.v * p.T, samples[samples.length - 1].x, 'm', 0.005)],
  badgeFn: () => [{ label: 'a = 0: chuyển động thẳng đều', labelEn: 'a = 0: uniform linear motion', tone: 'ok' }],
  summaryFn: (samples, p) => [{ label: 'Quãng đường |Δx|', labelEn: 'Distance |Δx|', value: Math.abs(p.v * p.T), unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.pursuit = makeLinearKinematicsVariant('pursuit', {
  params: [
    { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Lead distance', symbol: 'd', unit: 'm', min: 10, max: 100, step: 5, default: 40 },
    { key: 'vA', label: 'Tốc độ xe trước (đều)', labelEn: 'Lead car speed', symbol: 'v_A', unit: 'm/s', min: 4, max: 20, step: 1, default: 10 },
    { key: 'aB', label: 'Gia tốc xe đuổi (từ nghỉ)', labelEn: 'Chaser accel', symbol: 'a_B', unit: 'm/s²', min: 1, max: 8, step: 0.5, default: 3 },
  ],
  formulas: [{ expr: '½a_B·t² = d + v_A·t', desc: 'Phương trình bậc hai tìm thời điểm đuổi kịp', descEn: 'Quadratic catch-up equation' }],
  assumptions: ['Xe đuổi xuất phát từ nghỉ tại x = 0 với gia tốc không đổi a_B.'],
  assumptionsEn: ['Chaser starts from rest at x = 0 with constant acceleration a_B.'],
  durationOf: (p) => (p.vA + Math.sqrt(p.vA * p.vA + 2 * p.aB * p.d)) / p.aB,
  evalAt: (t, p) => ({ x: 0.5 * p.aB * t * t, vx: p.aB * t, ax: p.aB, x2: p.d + p.vA * t, vx2: p.vA }),
  checkFn: (samples) => {
    const last = samples[samples.length - 1];
    return [makeCheck('Vị trí đuổi kịp x₁ = x₂', 'Catch-up position', '½a_B t²', last.x2 ?? last.x, last.x, 'm', 0.02)];
  },
  badgeFn: (samples) => [{ label: `Đuổi kịp tại t = ${samples[samples.length - 1].t.toFixed(2)} s`, labelEn: `Catch up at t = ${samples[samples.length - 1].t.toFixed(2)} s`, tone: 'ok' }],
  summaryFn: (samples) => [
    { label: 'Thời điểm đuổi kịp', labelEn: 'Catch-up time', value: samples[samples.length - 1].t, unit: 's', digits: 2 },
    { label: 'Vị trí đuổi kịp', labelEn: 'Catch-up x', value: samples[samples.length - 1].x, unit: 'm', digits: 2 },
  ],
});

KINEMATICS_1D_MODELS.second_interval = makeLinearKinematicsVariant('second_interval', {
  params: [
    { key: 'v0', label: 'Vận tốc đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 0, max: 10, step: 0.5, default: 0 },
    { key: 'a', label: 'Gia tốc', labelEn: 'Acceleration', symbol: 'a', unit: 'm/s²', min: 0.5, max: 8, step: 0.5, default: 2 },
    { key: 'n', label: 'Giây thứ n', labelEn: 'n-th second', symbol: 'n', unit: 's', min: 1, max: 8, step: 1, default: 4 },
  ],
  formulas: [{ expr: 'Δs_n = v₀ + a·(n − ½)', desc: 'Quãng đường đi được trong riêng giây thứ n', descEn: 'Distance traveled during the n-th second' }],
  assumptions: ['Gia tốc a không đổi; chiều chuyển động không đổi.'],
  assumptionsEn: ['Constant acceleration without direction reversal.'],
  durationOf: (p) => p.n,
  evalAt: (t, p) => ({ x: p.v0 * t + 0.5 * p.a * t * t, vx: p.v0 + p.a * t, ax: p.a }),
  checkFn: (samples, p) => {
    const sn = p.v0 + p.a * (p.n - 0.5);
    const xN = p.v0 * p.n + 0.5 * p.a * p.n * p.n;
    const xPrev = p.v0 * (p.n - 1) + 0.5 * p.a * (p.n - 1) * (p.n - 1);
    return [makeCheck(`Quãng đường giây thứ ${p.n}`, `${p.n}-th second distance`, 'v₀ + a(n−½)', sn, xN - xPrev, 'm', 0.005)];
  },
  badgeFn: (_s, p) => [{ label: `Δs_${p.n} = ${(p.v0 + p.a * (p.n - 0.5)).toFixed(2)} m`, labelEn: `Δs_${p.n} = ${(p.v0 + p.a * (p.n - 0.5)).toFixed(2)} m`, tone: 'ok' }],
  summaryFn: (_s, p) => [{ label: 'Δs_n', labelEn: 'Δs_n', value: p.v0 + p.a * (p.n - 0.5), unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.jerk = makeLinearKinematicsVariant('jerk', {
  params: [
    { key: 'a0', label: 'Gia tốc đầu', labelEn: 'Initial accel', symbol: 'a₀', unit: 'm/s²', min: -2, max: 4, step: 0.5, default: 0 },
    { key: 'j', label: 'Độ giật (jerk)', labelEn: 'Jerk j = da/dt', symbol: 'j', unit: 'm/s³', min: -2, max: 4, step: 0.2, default: 1.2 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 8, step: 0.5, default: 5 },
  ],
  formulas: [{ expr: 'x(t) = ½a₀t² + ⅙j·t³', desc: 'Độ giật j = da/dt không đổi cho hàm bậc ba', descEn: 'Constant jerk gives cubic x(t)' }],
  assumptions: ['Xuất phát từ x₀ = 0, v₀ = 0 với độ giật j không đổi.'],
  assumptionsEn: ['Starts from x₀ = 0, v₀ = 0 with constant jerk j.'],
  durationOf: (p) => p.T,
  evalAt: (t, p) => ({ x: 0.5 * p.a0 * t * t + (1 / 6) * p.j * t * t * t, vx: p.a0 * t + 0.5 * p.j * t * t, ax: p.a0 + p.j * t }),
  checkFn: (samples, p) => [makeCheck('Toạ độ bậc ba x(T)', 'Cubic x(T)', '½a₀T² + ⅙jT³', 0.5 * p.a0 * p.T * p.T + (1 / 6) * p.j * p.T ** 3, samples[samples.length - 1].x, 'm', 0.005)],
  badgeFn: () => [{ label: 'Gia tốc biến thiên tuyến tính theo t', labelEn: 'Linearly varying acceleration', tone: 'ok' }],
  summaryFn: (samples) => [{ label: 'Vị trí cuối x(T)', labelEn: 'Final x(T)', value: samples[samples.length - 1].x, unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.conveyor = makeLinearKinematicsVariant('conveyor', {
  params: [
    { key: 'vb', label: 'Tốc độ băng tải', labelEn: 'Belt speed', symbol: 'v_b', unit: 'm/s', min: 0.5, max: 6, step: 0.2, default: 2 },
    { key: 'vp', label: 'Vận tốc người / băng', labelEn: 'Person speed wrt belt', symbol: 'v_n/b', unit: 'm/s', min: -4, max: 5, step: 0.2, default: 1.5 },
    { key: 'L', label: 'Chiều dài băng tải', labelEn: 'Belt length', symbol: 'L', unit: 'm', min: 10, max: 60, step: 2, default: 30 },
  ],
  formulas: [{ expr: 'v_đất = v_băng + v_người/băng', desc: 'Cộng vận tốc 1D theo hệ quy chiếu quán tính', descEn: '1D Galilean velocity addition' }],
  assumptions: ['Vận tốc băng tải không đổi so với mặt đất.'],
  assumptionsEn: ['Conveyor moves at constant velocity wrt ground.'],
  durationOf: (p) => p.L / Math.max(0.3, Math.abs(p.vb + p.vp)),
  evalAt: (t, p) => {
    const vg = p.vb + p.vp;
    return { x: vg >= 0 ? vg * t : p.L + vg * t, vx: vg, ax: 0 };
  },
  checkFn: (_s, p) => [makeCheck('Vận tốc so với đất', 'Ground velocity', 'v_b + v_n/b', p.vb + p.vp, p.vb + p.vp, 'm/s', 0.005)],
  badgeFn: (_s, p) => [{ label: `v_đất = ${(p.vb + p.vp).toFixed(2)} m/s`, labelEn: `v_ground = ${(p.vb + p.vp).toFixed(2)} m/s`, tone: 'ok' }],
  summaryFn: (samples, p) => [
    { label: 'v so với đất', labelEn: 'Ground velocity', value: p.vb + p.vp, unit: 'm/s', digits: 2 },
    { label: 'Thời gian đi hết L', labelEn: 'Transit time', value: samples[samples.length - 1].t, unit: 's', digits: 2 },
  ],
});

KINEMATICS_1D_MODELS.vertical_meet = {
  id: 'vertical_meet',
  visualMode: 'cartesian',
  params: [
    { key: 'h', label: 'Khoảng cách ban đầu', labelEn: 'Initial height h', symbol: 'h', unit: 'm', min: 10, max: 60, step: 2, default: 30 },
    { key: 'vB', label: 'Vận tốc ném lên', labelEn: 'Upward speed v_B', symbol: 'v_B', unit: 'm/s', min: 8, max: 30, step: 1, default: 16 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81 },
  ],
  presets: [{ name: 'Mặc định', nameEn: 'Default', params: { h: 30, vB: 16, g: 9.81 } }],
  formulas: [{ expr: 't_gặp = h / v_B', desc: 'Thời điểm gặp nhau độc lập với g', descEn: 'Meeting time independent of g' }],
  assumptions: ['Vật A thả rơi tự do từ độ cao h, vật B ném thẳng đứng lên từ mặt đất cùng lúc.'],
  assumptionsEn: ['Body A drops from height h while B launches straight up simultaneously.'],
  graphs: [{ id: 'y', title: 'Độ cao y₁, y₂', titleEn: 'Heights y₁, y₂', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y_A (rơi)', color: '#DC2626' }, { key: 'y2', label: 'y_B (lên)', color: '#1D4ED8' }] }],
  table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y_A', unit: 'm', digits: 2 }, { key: 'y2', label: 'y_B', unit: 'm', digits: 2 }],
  compute(p) {
    const T = p.h / p.vB;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 80; i++) {
      const t = (T * i) / 80;
      const yA = p.h - 0.5 * p.g * t * t;
      const yB = p.vB * t - 0.5 * p.g * t * t;
      samples.push({ t, x: -0.6, y: yA, vx: 0, vy: -p.g * t, ax: 0, ay: -p.g, speed: Math.abs(p.g * t), x2: 0.6, y2: yB });
    }
    const yMeet = p.h - 0.5 * p.g * T * T;
    return {
      duration: T,
      samples,
      bounds: { xMin: -4, xMax: 4, yMin: Math.min(0, yMeet - 2), yMax: p.h * 1.1 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [{ originX: -0.6, originY: s.y, dx: 0, dy: s.vy, label: 'v_A', color: '#DC2626', kind: 'accel' }];
      },
      checks: [makeCheck('Thời gian gặp t = h/v_B', 'Meeting time', 'h/v_B', T, samples[samples.length - 1].t, 's', 0.01)],
      badges: [{ label: yMeet >= 0 ? 'Gặp nhau trên không!' : 'Chưa kịp gặp trước khi chạm đất', labelEn: yMeet >= 0 ? 'Meet in mid-air!' : 'Ground reached before meeting', tone: yMeet >= 0 ? 'ok' : 'warn' }],
      summary: [
        { label: 'Thời điểm gặp', labelEn: 'Meeting time', value: T, unit: 's', digits: 2 },
        { label: 'Độ cao gặp', labelEn: 'Meeting height', value: yMeet, unit: 'm', digits: 2 },
      ],
    };
  },
};

// Map p41..p48 circular curriculum models cleanly using the circular / variable circular physics engines
const CIRCULAR_SUBMODEL_IDS = [
  'p41_uniform_circular',
  'p42_angular_linear',
  'p43_centripetal_accel',
  'p44_centripetal_force',
  'p45_period_frequency',
  'p46_circular_linear',
  'p47_nonuniform_circular',
  'p48_rotating_drum',
];

for (const cid of CIRCULAR_SUBMODEL_IDS) {
  if (cid === 'p47_nonuniform_circular') {
    KINEMATICS_1D_MODELS[cid] = { ...KINEMATICS_1D_MODELS.circular_variable, id: cid };
  } else {
    KINEMATICS_1D_MODELS[cid] = { ...KINEMATICS_1D_MODELS.circular, id: cid };
  }
}
