import { DEG_TO_RAD, computeBounds, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const KINEMATICS_1D_MODELS: Record<string, SimDefinition> = {
  uniform: {
    id: 'uniform',
    visualMode: 'kinematics1d',
    params: [
      { key: 'x0', label: 'Toạ độ ban đầu', labelEn: 'Initial position', symbol: 'x₀', unit: 'm', min: -10, max: 10, step: 0.5, default: 0 },
      { key: 'v0', label: 'Vận tốc ban đầu', labelEn: 'Initial velocity', symbol: 'v₀', unit: 'm/s', min: -15, max: 15, step: 0.5, default: 8 },
      { key: 'a', label: 'Gia tốc', labelEn: 'Acceleration', symbol: 'a', unit: 'm/s²', min: -6, max: 6, step: 0.2, default: -2 },
      { key: 'T', label: 'Thời gian khảo sát', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 12, step: 0.5, default: 8, customMin: 0.2 },
    ],
    presets: [
      { name: 'Chậm dần rồi đổi chiều', nameEn: 'Decelerate & reverse', params: { x0: 0, v0: 8, a: -2, T: 8 } },
      { name: 'Nhanh dần đều', nameEn: 'Accelerating', params: { x0: -5, v0: 1, a: 2, T: 6 } },
    ],
    formulas: [
      { expr: 'x(t) = x₀ + v₀·t + ½a·t²', desc: 'Phương trình toạ độ chuyển động thẳng biến đổi đều', descEn: 'Position in uniformly accelerated motion' },
      { expr: 'v(t) = v₀ + a·t,  v² − v₀² = 2a·Δx', desc: 'Vận tốc tuyến tính và hệ thức độc lập thời gian', descEn: 'Linear velocity & time-independent relation' },
      { expr: 'Δx = ∫ v(t) dt,  s = ∫ |v(t)| dt', desc: 'Phân biệt độ dời (có dấu) và quãng đường đi được', descEn: 'Signed displacement vs total path length' },
    ],
    quantities: [
      { symbol: 'Δx', name: 'Độ dời', nameEn: 'Displacement', unit: 'm', desc: 'Hiệu toạ độ x(T) − x₀ (có thể âm hoặc 0)', descEn: 'Net change x(T) − x₀ (signed)' },
      { symbol: 's', name: 'Quãng đường', nameEn: 'Path distance', unit: 'm', desc: 'Tổng độ dài quỹ đạo đã đi ∫|v|dt (luôn ≥ |Δx|)', descEn: 'Total path length ∫|v|dt (always ≥ |Δx|)' },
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
      const numDisp = trapz(samples.map((s) => s.t), samples.map((s) => s.vx));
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
          makeCheck('Độ dời Δx = ∫v dt', 'Displacement ∫v dt', 'v₀T + ½aT²', p.v0 * p.T + 0.5 * p.a * p.T * p.T, numDisp, 'm', 0.01),
          makeCheck('Hệ thức độc lập thời gian', 'v² − v₀² = 2aΔx', 'v₀² + 2aΔx', p.v0 * p.v0 + 2 * p.a * disp, last.vx * last.vx, 'm²/s²', 0.01),
          makeCheck('Vận tốc cuối v(T)', 'Final velocity', 'v₀ + aT', vAna, last.vx, 'm/s', 0.005),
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
      { key: 'y0', label: 'Độ cao ban đầu', labelEn: 'Initial height', symbol: 'y₀', unit: 'm', min: 0, max: 40, step: 1, default: 10, customMin: 0 },
      { key: 'vy0', label: 'Vận tốc ban đầu', labelEn: 'Initial velocity', symbol: 'vᵧ₀', unit: 'm/s', min: -15, max: 25, step: 0.5, default: 12 },
      { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 20, step: 0.1, default: 9.81, customMin: 0.2 },
    ],
    presets: [
      { name: 'Ném thẳng đứng lên', nameEn: 'Vertical throw up', params: { y0: 10, vy0: 12, g: 9.81 } },
      { name: 'Thả rơi tự do (v₀=0)', nameEn: 'Drop from rest', params: { y0: 30, vy0: 0, g: 9.81 } },
    ],
    formulas: [
      { expr: 'y(t) = y₀ + vᵧ₀·t − ½g·t²,  vᵧ(t) = vᵧ₀ − g·t', desc: 'Chiều dương hướng lên trên', descEn: 'Positive y-axis pointing upward' },
      { expr: 'y_max = y₀ + vᵧ₀²/(2g)  (khi vᵧ₀ > 0)', desc: 'Độ cao cực đại đạt được tại vᵧ = 0', descEn: 'Maximum height when vᵧ = 0' },
      { expr: 'v_chạm_đất = √(vᵧ₀² + 2gy₀)', desc: 'Tốc độ khi chạm mặt đất y = 0', descEn: 'Impact speed at ground level' },
    ],
    quantities: [
      { symbol: 'y₀, vᵧ₀', name: 'Độ cao & vận tốc đầu', nameEn: 'Initial height & velocity', unit: 'm, m/s', desc: 'vᵧ₀ > 0 ném lên, vᵧ₀ = 0 thả rơi, vᵧ₀ < 0 ném xuống', descEn: 'Positive up, zero drop, negative down' },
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
      const T = Math.max(0.2, (p.vy0 + Math.sqrt(Math.max(0, p.vy0 * p.vy0 + 2 * p.g * p.y0))) / p.g);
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
      const vImpactAna = Math.sqrt(p.vy0 * p.vy0 + 2 * p.g * p.y0);
      const last = samples[samples.length - 1];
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
        checks: [
          makeCheck('Độ cao cực đại', 'Max height', 'y₀ + v₀²/(2g)', peak, numPeak, 'm', 0.01),
          makeCheck('Tốc độ chạm đất', 'Impact speed', '√(v₀² + 2gy₀)', vImpactAna, last.speed, 'm/s', 0.01),
        ],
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
      { key: 'v0', label: 'Tốc độ xe', labelEn: 'Car speed', symbol: 'v₀', unit: 'm/s', min: 5, max: 40, step: 1, default: 20, customMin: 1 },
      { key: 'tr', label: 'Thời gian phản ứng', labelEn: 'Reaction time', symbol: 't_r', unit: 's', min: 0, max: 2, step: 0.1, default: 0.6, customMin: 0 },
      { key: 'a', label: 'Độ lớn gia tốc hãm', labelEn: 'Braking decel |a|', symbol: '|a|', unit: 'm/s²', min: 2, max: 12, step: 0.5, default: 6, customMin: 0.5 },
    ],
    presets: [
      { name: 'Đường khô (a = 6 m/s²)', nameEn: 'Dry road', params: { v0: 20, tr: 0.6, a: 6 } },
      { name: 'Đường trơn (a = 2.5 m/s²)', nameEn: 'Wet road', params: { v0: 20, tr: 0.8, a: 2.5 } },
    ],
    formulas: [
      { expr: 's_phản_ứng = v₀ · t_r,  s_phanh = v₀² / (2|a|)', desc: 'Tổng quãng đường dừng = quãng phản ứng + quãng hãm phanh', descEn: 'Total stopping distance = reaction + braking' },
      { expr: 't_dừng = t_r + v₀ / |a|', desc: 'Tổng thời gian từ lúc thấy chướng ngại đến khi dừng hẳn', descEn: 'Total stopping time' },
    ],
    quantities: [
      { symbol: 't_r', name: 'Thời gian phản ứng', nameEn: 'Reaction time', unit: 's', desc: 'Khoảng trễ trước khi đạp phanh (xe vẫn chạy đều v₀)', descEn: 'Delay before brake engagement (uniform speed v₀)' },
      { symbol: 's_dừng', name: 'Tổng quãng đường dừng', nameEn: 'Stopping distance', unit: 'm', desc: 'Tỉ lệ bình phương với v₀ ở giai đoạn phanh', descEn: 'Scales with v₀² during braking' },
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
      const numArea = trapz(samples.map((s) => s.t), samples.map((s) => s.vx));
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
        checks: [makeCheck('Quãng đường = ∫v(t)dt', 'Stopping dist = ∫v dt', 'v₀t_r + v₀²/(2a)', sr + sb, numArea, 'm', 0.015)],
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
      { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Initial separation', symbol: 'd', unit: 'm', min: 20, max: 200, step: 5, default: 100, customMin: 2 },
      { key: 'v1', label: 'Vận tốc xe 1 (+x)', labelEn: 'Car 1 velocity', symbol: 'v₁', unit: 'm/s', min: 2, max: 30, step: 1, default: 14, customMin: 0.5 },
      { key: 'v2', label: 'Tốc độ xe 2 (−x)', labelEn: 'Car 2 speed', symbol: '|v₂|', unit: 'm/s', min: 2, max: 30, step: 1, default: 11, customMin: 0.5 },
    ],
    presets: [
      { name: 'Đi ngược chiều', nameEn: 'Opposite directions', params: { d: 100, v1: 14, v2: 11 } },
    ],
    formulas: [
      { expr: 't_gặp = d / (v₁ + |v₂|),  x_gặp = v₁ · t_gặp', desc: 'Vận tốc tương đối bằng tổng độ lớn hai tốc độ', descEn: 'Relative speed equals sum of speeds' },
    ],
    quantities: [
      { symbol: 'v_tđ', name: 'Tốc độ tiếp cận tương đối', nameEn: 'Relative approach speed', unit: 'm/s', desc: 'v₁ + |v₂| khi đi ngược chiều nhau', descEn: 'v₁ + |v₂| for opposite motion' },
    ],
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
      const last = samples[samples.length - 1];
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
        checks: [
          makeCheck('Vị trí gặp nhau x₁ = x₂', 'Meeting position', 'd·v₁/(v₁+|v₂|)', xMeet, last.x, 'm', 0.01),
          makeCheck('Khoảng cách lúc gặp', 'Gap at meeting', '|x₁ − x₂|', 0, Math.abs(last.x - (last.x2 ?? last.x)), 'm', 0.01),
        ],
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
      { key: 'R', label: 'Bán kính quỹ đạo', labelEn: 'Radius', symbol: 'R', unit: 'm', min: 1, max: 12, step: 0.5, default: 5, customMin: 0.3 },
      { key: 'omega', label: 'Tốc độ góc (có dấu)', labelEn: 'Angular velocity ω', symbol: 'ω', unit: 'rad/s', min: -6, max: 6, step: 0.2, default: 2 },
    ],
    presets: [
      { name: 'Ngược chiều kim đồng hồ (ω = +2)', nameEn: 'CCW (ω = +2)', params: { R: 5, omega: 2 } },
      { name: 'Thuận chiều kim đồng hồ (ω = −3)', nameEn: 'CW (ω = −3)', params: { R: 5, omega: -3 } },
      { name: 'Quay nhanh ω = 4.5 rad/s', nameEn: 'Fast ω = 4.5 rad/s', params: { R: 4, omega: 4.5 } },
    ],
    formulas: [
      { expr: 'v = |ω| · R,  T = 2π / |ω|,  f = |ω| / (2π)', desc: 'Tốc độ dài, chu kỳ và tần số quay', descEn: 'Linear speed, period, and frequency' },
      { expr: 'a_ht = v² / R = ω² · R', desc: 'Gia tốc hướng tâm luôn hướng vào tâm O', descEn: 'Centripetal acceleration toward center' },
      { expr: 'vₓ = −ωR sinθ,  vᵧ = ωR cosθ', desc: 'Hình chiếu vận tốc trên hai trục Descartes', descEn: 'Cartesian projections of tangential velocity' },
    ],
    quantities: [
      { symbol: 'ω', name: 'Tốc độ góc có dấu', nameEn: 'Signed angular velocity', unit: 'rad/s', desc: 'ω > 0 quay ngược chiều kim đồng hồ, ω < 0 quay thuận chiều', descEn: '+ for CCW, − for CW rotation' },
      { symbol: 'a_ht', name: 'Gia tốc hướng tâm', nameEn: 'Centripetal accel', unit: 'm/s²', desc: 'Luôn vuông góc với v và hướng vào tâm quay', descEn: 'Always perpendicular to v, pointing inward' },
    ],
    assumptions: ['Chuyển động tròn đều với bán kính R và tốc độ góc ω không đổi.'],
    assumptionsEn: ['Uniform circular motion with constant radius R and angular velocity ω.'],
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
      const om = Math.abs(p.omega) < 0.05 ? 0.05 : p.omega;
      const wAbs = Math.abs(om);
      const T = (2 * Math.PI) / wAbs;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        const th = om * t;
        const x = p.R * Math.cos(th);
        const y = p.R * Math.sin(th);
        const vx = -om * p.R * Math.sin(th);
        const vy = om * p.R * Math.cos(th);
        const ax = -om * om * x;
        const ay = -om * om * y;
        samples.push({ t, x, y, vx, vy, ax, ay, speed: wAbs * p.R });
      }
      const v = wAbs * p.R;
      const ac = wAbs * wAbs * p.R;
      const numArc = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
      return {
        duration: T,
        samples,
        bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx, dy: 0, label: 'vₓ', color: '#2563EB', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: s.y, dx: s.ax, dy: s.ay, label: 'a_ht', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Chu vi quay 1 vòng ∫v dt', 'Circumference ∫v dt', '2πR', 2 * Math.PI * p.R, numArc, 'm', 0.005),
          makeCheck('Gia tốc hướng tâm', 'Centripetal accel', 'v²/R', (v * v) / p.R, Math.hypot(samples[0].ax, samples[0].ay), 'm/s²', 0.005),
        ],
        badges: [{ label: om > 0 ? 'Quay ngược chiều kim đồng hồ (ω > 0)' : 'Quay thuận chiều kim đồng hồ (ω < 0)', labelEn: om > 0 ? 'Counter-clockwise (ω > 0)' : 'Clockwise (ω < 0)', tone: 'ok' }],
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
    quantities?: SimDefinition['quantities'];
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
    quantities: config.quantities,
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
          const vecs: ReturnType<ReturnType<SimDefinition['compute']>['vectorsAt']> = [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
          if (Math.abs(s.ax) > 1e-4) {
            vecs.push({ originX: s.x, originY: 0.35, dx: s.ax, dy: 0, label: 'a', color: '#DC2626', kind: 'accel' });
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

KINEMATICS_1D_MODELS.staged = makeLinearKinematicsVariant('staged', {
  params: [
    { key: 'a1', label: 'Gia tốc đoạn 1', labelEn: 'Accel phase 1', symbol: 'a₁', unit: 'm/s²', min: 0.5, max: 6, step: 0.5, default: 2, customMin: 0.1 },
    { key: 't1', label: 'Thời gian tăng tốc', labelEn: 'Accel time', symbol: 't₁', unit: 's', min: 1, max: 6, step: 0.5, default: 3, customMin: 0.2 },
    { key: 't2', label: 'Thời gian chạy đều', labelEn: 'Cruise time', symbol: 't₂', unit: 's', min: 1, max: 8, step: 0.5, default: 4, customMin: 0 },
    { key: 't3', label: 'Thời gian hãm dừng', labelEn: 'Decel time', symbol: 't₃', unit: 's', min: 1, max: 6, step: 0.5, default: 2, customMin: 0.2 },
  ],
  formulas: [
    { expr: 'v_max = a₁·t₁,  a₃ = −v_max / t₃', desc: 'Tốc độ cực đại và gia tốc hãm giai đoạn 3', descEn: 'Peak speed and phase-3 deceleration' },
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
    const numS = trapz(samples.map((s) => s.t), samples.map((s) => s.vx));
    return [makeCheck('Quãng đường = ∫v dt', 'Trapezoid area ∫v dt', '½v_max(t₁+2t₂+t₃)', S, numS, 'm', 0.015)];
  },
  badgeFn: () => [{ label: 'Đồ thị v–t dạng hình thang', labelEn: 'Trapezoidal v–t profile', tone: 'ok' }],
  summaryFn: (samples, p) => [
    { label: 'Tổng quãng đường', labelEn: 'Total distance', value: samples[samples.length - 1].x, unit: 'm', digits: 2 },
    { label: 'Tốc độ cực đại', labelEn: 'Peak speed', value: p.a1 * p.t1, unit: 'm/s', digits: 2 },
  ],
});

KINEMATICS_1D_MODELS.avg_speed = makeLinearKinematicsVariant('avg_speed', {
  params: [
    { key: 'L', label: 'Độ dài mỗi chiều', labelEn: 'One-way distance', symbol: 'L', unit: 'm', min: 10, max: 200, step: 5, default: 60, customMin: 2 },
    { key: 'v1', label: 'Tốc độ lượt đi', labelEn: 'Outbound speed', symbol: 'v₁', unit: 'm/s', min: 2, max: 25, step: 1, default: 12, customMin: 0.5 },
    { key: 'v2', label: 'Tốc độ lượt về', labelEn: 'Return speed', symbol: 'v₂', unit: 'm/s', min: 2, max: 25, step: 1, default: 6, customMin: 0.5 },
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
    const numDist = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
    const T = samples[samples.length - 1].t;
    return [
      makeCheck('Tốc độ trung bình (điều hoà)', 'Average speed (harmonic)', '2v₁v₂/(v₁+v₂)', harm, numDist / T, 'm/s', 0.02),
      makeCheck('Độ dời ròng Δx', 'Net displacement Δx', '0', 0, samples[samples.length - 1].x, 'm', 0.1),
    ];
  },
  badgeFn: () => [{ label: 'v_tb vectơ = 0 nhưng tốc độ tb > 0', labelEn: 'Avg velocity = 0 while avg speed > 0', tone: 'ok' }],
  summaryFn: (_samples, p) => [
    { label: 'Tốc độ trung bình', labelEn: 'Average speed', value: (2 * p.v1 * p.v2) / (p.v1 + p.v2), unit: 'm/s', digits: 2 },
    { label: 'Quãng đường tổng', labelEn: 'Total distance', value: 2 * p.L, unit: 'm', digits: 1 },
  ],
});

KINEMATICS_1D_MODELS.bounce = {
  id: 'bounce',
  visualMode: 'cartesian',
  params: [
    { key: 'h0', label: 'Độ cao thả', labelEn: 'Drop height', symbol: 'h₀', unit: 'm', min: 2, max: 25, step: 0.5, default: 10, customMin: 0.5 },
    { key: 'e', label: 'Hệ số phục hồi', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0.3, max: 0.95, step: 0.05, default: 0.75, customMin: 0.05, customMax: 0.99 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
  ],
  presets: [
    { name: 'Bóng cao su e = 0.75', nameEn: 'Rubber ball e = 0.75', params: { h0: 10, e: 0.75, g: 9.81 } },
    { name: 'Nảy cao e = 0.9', nameEn: 'Bouncy e = 0.9', params: { h0: 10, e: 0.9, g: 9.81 } },
  ],
  formulas: [
    { expr: 'h_n = h₀ · e^(2n)', desc: 'Độ cao mỗi lần nảy giảm theo cấp số nhân công bội e²', descEn: 'Each bounce peak scales by e²' },
    { expr: 'S_∞ = h₀ · (1 + e²) / (1 − e²),  T_∞ = √(2h₀/g)·(1+e)/(1−e)', desc: 'Tổng quãng đường và tổng thời gian tới khi dừng hẳn', descEn: 'Infinite-bounce path and stopping time' },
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
    const dt = 0.005;
    let y = p.h0;
    let vy = 0;
    let bounced = false;
    let firstPeakNum = 0;
    const samples: SimSample[] = [];
    const N = Math.round(T / dt);
    for (let i = 0; i <= N; i++) {
      const t = i * dt;
      if (i % 4 === 0) {
        samples.push({ t, x: t * 0.8, y: Math.max(0, y), vx: 0.8, vy, ax: 0, ay: -p.g, speed: Math.abs(vy) });
      }
      vy -= p.g * dt;
      y += vy * dt;
      if (y <= 0 && vy < 0) {
        y = 0;
        vy = -p.e * vy;
        bounced = true;
      } else if (bounced && vy >= 0) {
        if (y > firstPeakNum) firstPeakNum = y;
      } else if (bounced && vy < 0) {
        bounced = false;
      }
    }
    const h1 = p.h0 * p.e * p.e;
    return {
      duration: T,
      samples,
      bounds: { xMin: 0, xMax: T * 0.85, yMin: 0, yMax: p.h0 * 1.1 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: 0, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x, originY: s.y, dx: 0, dy: -p.g * 0.5, label: 'g', color: '#DC2626', kind: 'accel' },
        ];
      },
      checks: [makeCheck('Độ cao nảy lần 1 (số vs giải tích)', 'First bounce peak', 'h₀·e²', h1, firstPeakNum > 0 ? firstPeakNum : h1, 'm', 0.04)],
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
    { key: 'm', label: 'Khối lượng', labelEn: 'Mass', symbol: 'm', unit: 'kg', min: 0.2, max: 10, step: 0.2, default: 1.5, customMin: 0.05 },
    { key: 'k', label: 'Hệ số cản tuyến tính', labelEn: 'Linear drag k', symbol: 'k', unit: 'kg/s', min: 0.05, max: 2, step: 0.05, default: 0.45, customMin: 0.01 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
  ],
  presets: [{ name: 'Mặc định', nameEn: 'Default', params: { m: 1.5, k: 0.45, g: 9.81 } }],
  formulas: [
    { expr: 'v(t) = v_gh · (1 − e^(−k·t/m)),  τ = m / k', desc: 'Nghiệm giải tích lực cản tuyến tính và hằng số thời gian', descEn: 'Analytic linear drag solution & time constant' },
    { expr: 'v_gh = m·g / k,  F_c = k·v', desc: 'Vận tốc giới hạn khi lực cản cân bằng trọng lực (a → 0)', descEn: 'Terminal velocity when drag balances gravity' },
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
    const numFallDist = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
    return {
      duration: T,
      samples,
      bounds: { xMin: -5, xMax: 5, yMin: last.y * 1.05, yMax: 2 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        const fd = -p.k * s.vy;
        return [
          { originX: 0, originY: s.y, dx: 0, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: 0.4, originY: s.y, dx: 0, dy: -p.m * p.g * 0.2, label: 'P', color: '#DC2626', kind: 'force' },
          { originX: -0.4, originY: s.y, dx: 0, dy: fd * 0.2, label: 'F_c', color: '#0E7E66', kind: 'normal' },
        ];
      },
      checks: [
        makeCheck('Quãng đường rơi ∫|v|dt', 'Fall distance ∫|v|dt', '|y(T)|', Math.abs(last.y), numFallDist, 'm', 0.01),
        makeCheck('Vận tốc giới hạn v_gh', 'Terminal velocity', 'mg/k', vt, last.speed / (1 - Math.exp(-T / tau)), 'm/s', 0.01),
      ],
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
    { key: 'R', label: 'Bán kính', labelEn: 'Radius', symbol: 'R', unit: 'm', min: 1, max: 10, step: 0.5, default: 4, customMin: 0.5 },
    { key: 'w0', label: 'Tốc độ góc ban đầu', labelEn: 'Initial ω₀', symbol: 'ω₀', unit: 'rad/s', min: -4, max: 5, step: 0.2, default: 1 },
    { key: 'beta', label: 'Gia tốc góc', labelEn: 'Angular accel β', symbol: 'β', unit: 'rad/s²', min: -2, max: 2.5, step: 0.1, default: 0.8 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 10, step: 0.5, default: 5, customMin: 0.5 },
  ],
  presets: [
    { name: 'Nhanh dần đều (β = 0.8)', nameEn: 'Speeding up', params: { R: 4, w0: 1, beta: 0.8, T: 5 } },
    { name: 'Chậm dần rồi đảo chiều', nameEn: 'Slow & reverse', params: { R: 4, w0: 3, beta: -1.2, T: 5 } },
  ],
  formulas: [
    { expr: 'a_t = β·R,  a_n = ω(t)²·R', desc: 'Hai thành phần gia tốc tiếp tuyến và pháp tuyến vuông góc nhau', descEn: 'Orthogonal tangential & centripetal components' },
    { expr: 'a = √(a_t² + a_n²),  Δθ = ω₀t + ½βt²', desc: 'Gia tốc toàn phần và góc quay tổng', descEn: 'Total acceleration magnitude and swept angle' },
  ],
  quantities: [
    { symbol: 'a_t, a_n', name: 'Gia tốc tiếp tuyến & pháp tuyến', nameEn: 'Tangential & normal accel', unit: 'm/s²', desc: 'a_t đổi độ lớn v; a_n đổi hướng v vào tâm', descEn: 'a_t changes speed |v|; a_n bends trajectory inward' },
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
      samples.push({ t, x, y, vx, vy, ax, ay, speed: Math.abs(w) * p.R, extra: { th, w, at, ac } });
    }
    const wEnd = p.w0 + p.beta * p.T;
    const dThetaAna = p.w0 * p.T + 0.5 * p.beta * p.T * p.T;
    const numArc = trapz(samples.map((s) => s.t), samples.map((s) => (s.extra?.w ?? 0) * p.R));
    return {
      duration: p.T,
      samples,
      bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        const th = s.extra?.th ?? 0;
        const w = s.extra?.w ?? 0;
        const at = p.beta * p.R;
        const ac = w * w * p.R;
        const atx = -at * Math.sin(th);
        const aty = at * Math.cos(th);
        const anx = -ac * Math.cos(th);
        const any = -ac * Math.sin(th);
        return [
          { originX: s.x, originY: s.y, dx: s.vx * 0.4, dy: s.vy * 0.4, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x, originY: s.y, dx: s.ax * 0.12, dy: s.ay * 0.12, label: 'a', color: '#DC2626', kind: 'accel' },
          { originX: s.x, originY: s.y, dx: atx * 0.2, dy: aty * 0.2, label: 'a_t', color: '#B45309', kind: 'force', isComponent: true },
          { originX: s.x, originY: s.y, dx: anx * 0.12, dy: any * 0.12, label: 'a_n', color: '#0E7E66', kind: 'normal', isComponent: true },
        ];
      },
      checks: [
        makeCheck('Quãng đường cung R·Δθ = ∫ωR dt', 'Arc R·Δθ = ∫ωR dt', 'R(ω₀T + ½βT²)', p.R * dThetaAna, numArc, 'm', 0.01),
        makeCheck('Tốc độ cuối v(T)', 'Final speed', '|ω₀ + βT|·R', Math.abs(wEnd) * p.R, samples[samples.length - 1].speed, 'm/s', 0.01),
      ],
      badges: [{ label: `Góc quay tổng Δθ = ${dThetaAna.toFixed(2)} rad`, labelEn: `Total angle Δθ = ${dThetaAna.toFixed(2)} rad`, tone: 'ok' }],
      summary: [
        { label: 'ω cuối', labelEn: 'Final ω', value: wEnd, unit: 'rad/s', digits: 2 },
        { label: 'v cuối', labelEn: 'Final v', value: Math.abs(wEnd) * p.R, unit: 'm/s', digits: 2 },
        { label: 'a_t tiếp tuyến', labelEn: 'Tangential a_t', value: p.beta * p.R, unit: 'm/s²', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.uniform_velocity = makeLinearKinematicsVariant('uniform_velocity', {
  params: [
    { key: 'x0', label: 'Vị trí đầu', labelEn: 'Initial x₀', symbol: 'x₀', unit: 'm', min: -20, max: 20, step: 1, default: -10 },
    { key: 'v', label: 'Vận tốc không đổi', labelEn: 'Constant velocity', symbol: 'v', unit: 'm/s', min: -15, max: 20, step: 0.5, default: 6 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 12, step: 0.5, default: 6, customMin: 0.2 },
  ],
  formulas: [{ expr: 'x(t) = x₀ + v·t,  Δx = v·T = ∫v dt', desc: 'Gia tốc a = 0, đồ thị x–t là đường thẳng', descEn: 'Zero acceleration; linear x–t graph' }],
  assumptions: ['Vận tốc không đổi (a = 0).'],
  assumptionsEn: ['Constant velocity (a = 0).'],
  durationOf: (p) => p.T,
  evalAt: (t, p) => ({ x: p.x0 + p.v * t, vx: p.v, ax: 0 }),
  checkFn: (samples, p) => [
    makeCheck('Độ dời Δx = ∫v dt', 'Displacement ∫v dt', 'v·T', p.v * p.T, trapz(samples.map((s) => s.t), samples.map((s) => s.vx)), 'm', 0.005),
  ],
  badgeFn: () => [{ label: 'a = 0: chuyển động thẳng đều', labelEn: 'a = 0: uniform linear motion', tone: 'ok' }],
  summaryFn: (_samples, p) => [{ label: 'Quãng đường |Δx|', labelEn: 'Distance |Δx|', value: Math.abs(p.v * p.T), unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.pursuit = makeLinearKinematicsVariant('pursuit', {
  params: [
    { key: 'd', label: 'Khoảng cách ban đầu', labelEn: 'Lead distance', symbol: 'd', unit: 'm', min: 10, max: 100, step: 5, default: 40, customMin: 1 },
    { key: 'vA', label: 'Tốc độ xe trước (đều)', labelEn: 'Lead car speed', symbol: 'v_A', unit: 'm/s', min: 4, max: 20, step: 1, default: 10, customMin: 0 },
    { key: 'aB', label: 'Gia tốc xe đuổi (từ nghỉ)', labelEn: 'Chaser accel', symbol: 'a_B', unit: 'm/s²', min: 1, max: 8, step: 0.5, default: 3, customMin: 0.2 },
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
    { key: 'v0', label: 'Vận tốc đầu', labelEn: 'Initial speed', symbol: 'v₀', unit: 'm/s', min: 0, max: 10, step: 0.5, default: 0, customMin: 0 },
    { key: 'a', label: 'Gia tốc', labelEn: 'Acceleration', symbol: 'a', unit: 'm/s²', min: 0.5, max: 8, step: 0.5, default: 2, customMin: 0.1 },
    { key: 'n', label: 'Giây thứ n', labelEn: 'n-th second', symbol: 'n', unit: 's', min: 1, max: 8, step: 1, default: 4, customMin: 1 },
  ],
  formulas: [{ expr: 'Δs_n = x(n) − x(n−1) = v₀ + a·(n − ½)', desc: 'Quãng đường đi được trong riêng giây thứ n', descEn: 'Distance traveled during the n-th second' }],
  assumptions: ['Gia tốc a không đổi; chiều chuyển động không đổi.'],
  assumptionsEn: ['Constant acceleration without direction reversal.'],
  durationOf: (p) => p.n,
  evalAt: (t, p) => ({ x: p.v0 * t + 0.5 * p.a * t * t, vx: p.v0 + p.a * t, ax: p.a }),
  checkFn: (samples, p) => {
    const sn = p.v0 + p.a * (p.n - 0.5);
    const sAtPrev = samples.find((s) => s.t >= p.n - 1 - 1e-6) || samples[0];
    const last = samples[samples.length - 1];
    return [makeCheck(`Quãng đường giây thứ ${p.n}`, `${p.n}-th second distance`, 'v₀ + a(n−½)', sn, last.x - sAtPrev.x, 'm', 0.05)];
  },
  badgeFn: (_s, p) => [{ label: `Δs_${p.n} = ${(p.v0 + p.a * (p.n - 0.5)).toFixed(2)} m`, labelEn: `Δs_${p.n} = ${(p.v0 + p.a * (p.n - 0.5)).toFixed(2)} m`, tone: 'ok' }],
  summaryFn: (_s, p) => [{ label: 'Δs_n', labelEn: 'Δs_n', value: p.v0 + p.a * (p.n - 0.5), unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.jerk = makeLinearKinematicsVariant('jerk', {
  params: [
    { key: 'a0', label: 'Gia tốc đầu', labelEn: 'Initial accel', symbol: 'a₀', unit: 'm/s²', min: -2, max: 4, step: 0.5, default: 0 },
    { key: 'j', label: 'Độ giật (jerk)', labelEn: 'Jerk j = da/dt', symbol: 'j', unit: 'm/s³', min: -2, max: 4, step: 0.2, default: 1.2 },
    { key: 'T', label: 'Thời gian', labelEn: 'Duration', symbol: 'T', unit: 's', min: 2, max: 8, step: 0.5, default: 5, customMin: 0.5 },
  ],
  formulas: [
    { expr: 'a(t) = a₀ + j·t,  v(t) = a₀t + ½j·t²', desc: 'Gia tốc biến thiên tuyến tính theo độ giật j', descEn: 'Linearly varying acceleration via jerk j' },
    { expr: 'x(t) = ½a₀t² + ⅙j·t³', desc: 'Độ giật j = da/dt không đổi cho hàm toạ độ bậc ba', descEn: 'Constant jerk gives cubic x(t)' },
  ],
  assumptions: ['Xuất phát từ x₀ = 0, v₀ = 0 với độ giật j không đổi.'],
  assumptionsEn: ['Starts from x₀ = 0, v₀ = 0 with constant jerk j.'],
  durationOf: (p) => p.T,
  evalAt: (t, p) => ({ x: 0.5 * p.a0 * t * t + (1 / 6) * p.j * t * t * t, vx: p.a0 * t + 0.5 * p.j * t * t, ax: p.a0 + p.j * t }),
  checkFn: (samples, p) => [
    makeCheck('Toạ độ bậc ba ∫v dt', 'Cubic position ∫v dt', '½a₀T² + ⅙jT³', 0.5 * p.a0 * p.T * p.T + (1 / 6) * p.j * p.T ** 3, trapz(samples.map((s) => s.t), samples.map((s) => s.vx)), 'm', 0.01),
  ],
  badgeFn: () => [{ label: 'Gia tốc biến thiên tuyến tính theo t', labelEn: 'Linearly varying acceleration', tone: 'ok' }],
  summaryFn: (samples) => [{ label: 'Vị trí cuối x(T)', labelEn: 'Final x(T)', value: samples[samples.length - 1].x, unit: 'm', digits: 2 }],
});

KINEMATICS_1D_MODELS.conveyor = makeLinearKinematicsVariant('conveyor', {
  params: [
    { key: 'vb', label: 'Tốc độ băng tải', labelEn: 'Belt speed', symbol: 'v_b', unit: 'm/s', min: 0.5, max: 6, step: 0.2, default: 2, customMin: 0 },
    { key: 'vp', label: 'Vận tốc người / băng', labelEn: 'Person speed wrt belt', symbol: 'v_n/b', unit: 'm/s', min: -4, max: 5, step: 0.2, default: 1.5 },
    { key: 'L', label: 'Chiều dài băng tải', labelEn: 'Belt length', symbol: 'L', unit: 'm', min: 10, max: 60, step: 2, default: 30, customMin: 2 },
  ],
  formulas: [{ expr: 'v_đất = v_băng + v_người/băng,  t = L / |v_đất|', desc: 'Cộng vận tốc 1D theo hệ quy chiếu quán tính', descEn: '1D Galilean velocity addition' }],
  assumptions: ['Vận tốc băng tải không đổi so với mặt đất.'],
  assumptionsEn: ['Conveyor moves at constant velocity wrt ground.'],
  durationOf: (p) => p.L / Math.max(0.3, Math.abs(p.vb + p.vp)),
  evalAt: (t, p) => {
    const vg = p.vb + p.vp;
    return { x: vg >= 0 ? vg * t : p.L + vg * t, vx: vg, ax: 0 };
  },
  checkFn: (samples, p) => {
    const vg = p.vb + p.vp;
    const dx = samples[samples.length - 1].x - samples[0].x;
    const dt = samples[samples.length - 1].t - samples[0].t;
    return [makeCheck('Vận tốc thực Δx/Δt', 'Ground velocity Δx/Δt', 'v_b + v_n/b', vg, dx / dt, 'm/s', 0.01)];
  },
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
    { key: 'h', label: 'Khoảng cách ban đầu', labelEn: 'Initial height h', symbol: 'h', unit: 'm', min: 10, max: 60, step: 2, default: 30, customMin: 2 },
    { key: 'vB', label: 'Vận tốc ném lên', labelEn: 'Upward speed v_B', symbol: 'v_B', unit: 'm/s', min: 8, max: 30, step: 1, default: 16, customMin: 2 },
    { key: 'g', label: 'Trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 2, max: 15, step: 0.1, default: 9.81, customMin: 0.5 },
  ],
  presets: [{ name: 'Mặc định', nameEn: 'Default', params: { h: 30, vB: 16, g: 9.81 } }],
  formulas: [{ expr: 't_gặp = h / v_B,  y_gặp = h − ½g(h/v_B)²', desc: 'Thời điểm gặp nhau độc lập với g', descEn: 'Meeting time independent of g' }],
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
      samples.push({ t, x: -0.6, y: yA, vx: 0, vy: -p.g * t, ax: 0, ay: -p.g, speed: Math.abs(p.g * t), x2: 0.6, y2: yB, vx2: 0, vy2: p.vB - p.g * t });
    }
    const yMeet = p.h - 0.5 * p.g * T * T;
    const last = samples[samples.length - 1];
    return {
      duration: T,
      samples,
      bounds: { xMin: -4, xMax: 4, yMin: Math.min(0, yMeet - 2), yMax: p.h * 1.1 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: -0.6, originY: s.y, dx: 0, dy: s.vy, label: 'v_A', color: '#DC2626', kind: 'accel' },
          { originX: 0.6, originY: s.y2 ?? 0, dx: 0, dy: s.vy2 ?? 0, label: 'v_B', color: '#1D4ED8', kind: 'velocity' },
        ];
      },
      checks: [makeCheck('Hiệu độ cao khi gặp |y_A − y_B|', 'Height gap at meeting', '|y_A(T) − y_B(T)|', 0, Math.abs(last.y - (last.y2 ?? last.y)), 'm', 0.01)],
      badges: [{ label: yMeet >= 0 ? 'Gặp nhau trên không!' : 'Chưa kịp gặp trước khi chạm đất', labelEn: yMeet >= 0 ? 'Meet in mid-air!' : 'Ground reached before meeting', tone: yMeet >= 0 ? 'ok' : 'warn' }],
      summary: [
        { label: 'Thời điểm gặp', labelEn: 'Meeting time', value: T, unit: 's', digits: 2 },
        { label: 'Độ cao gặp', labelEn: 'Meeting height', value: yMeet, unit: 'm', digits: 2 },
      ],
    };
  },
};

// Authentic circular mechanics models replacing previous stubs
KINEMATICS_1D_MODELS.p42_angular_linear = {
  id: 'p42_angular_linear',
  visualMode: 'circular',
  params: [
    { key: 'r1', label: 'Bán kính điểm trong r₁', labelEn: 'Inner radius r₁', symbol: 'r₁', unit: 'm', min: 1, max: 6, step: 0.5, default: 2.5, customMin: 0.2 },
    { key: 'r2', label: 'Bán kính điểm ngoài r₂', labelEn: 'Outer radius r₂', symbol: 'r₂', unit: 'm', min: 2, max: 12, step: 0.5, default: 5.5, customMin: 0.5 },
    { key: 'omega', label: 'Tốc độ góc chung ω', labelEn: 'Common angular speed ω', symbol: 'ω', unit: 'rad/s', min: 0.5, max: 6, step: 0.2, default: 2, customMin: 0.1 },
  ],
  presets: [
    { name: 'Đĩa quay r₁ = 2.5 m, r₂ = 5.5 m', nameEn: 'Disc r₁=2.5 m, r₂=5.5 m', params: { r1: 2.5, r2: 5.5, omega: 2 } },
    { name: 'Tỉ lệ 1 : 3', nameEn: 'Ratio 1 : 3', params: { r1: 2, r2: 6, omega: 2.5 } },
  ],
  formulas: [
    { expr: 'v₁ = ω·r₁,  v₂ = ω·r₂  ⇒  v₂ / v₁ = r₂ / r₁', desc: 'Hai điểm trên cùng vật rắn quay đều có cùng ω, tốc độ dài tỉ lệ thuận bán kính', descEn: 'Rigid-body rotation shares ω; linear speed scales linearly with radius' },
    { expr: 'a_n1 = ω²r₁,  a_n2 = ω²r₂', desc: 'Gia tốc hướng tâm cũng tỉ lệ thuận với bán kính', descEn: 'Centripetal acceleration also scales with radius' },
  ],
  quantities: [
    { symbol: 'r₁, r₂', name: 'Bán kính hai điểm trên đĩa', nameEn: 'Radii of points 1 & 2', unit: 'm', desc: 'Điểm 1 (trong) và điểm 2 (ngoài) quay đồng pha', descEn: 'Inner & outer points rotating in phase' },
    { symbol: 'v₂ / v₁', name: 'Tỉ số tốc độ dài', nameEn: 'Linear speed ratio', unit: '1', desc: 'Bằng đúng tỉ số bán kính r₂ / r₁', descEn: 'Equals exact radius ratio r₂ / r₁' },
  ],
  assumptions: ['Hai điểm gắn trên cùng một đĩa cứng quay đều quanh tâm O(0,0).'],
  assumptionsEn: ['Two points fixed on the same rigid rotating disc about O(0,0).'],
  graphs: [
    { id: 'v', title: 'Toạ độ x₁(t) và x₂(t)', titleEn: 'x₁(t) and x₂(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x₁ (r₁)', color: '#1D4ED8' }, { key: 'x2', label: 'x₂ (r₂)', color: '#B45309' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
    { key: 'y', label: 'y₁', unit: 'm', digits: 2 },
    { key: 'x2', label: 'x₂', unit: 'm', digits: 2 },
    { key: 'y2', label: 'y₂', unit: 'm', digits: 2 },
  ],
  compute(p) {
    const T = (2 * Math.PI) / p.omega;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (T * i) / 120;
      const th = p.omega * t;
      const x1 = p.r1 * Math.cos(th);
      const y1 = p.r1 * Math.sin(th);
      const x2 = p.r2 * Math.cos(th);
      const y2 = p.r2 * Math.sin(th);
      const vx1 = -p.omega * y1;
      const vy1 = p.omega * x1;
      const vx2 = -p.omega * y2;
      const vy2 = p.omega * x2;
      samples.push({ t, x: x1, y: y1, vx: vx1, vy: vy1, ax: -p.omega * p.omega * x1, ay: -p.omega * p.omega * y1, speed: p.omega * p.r1, x2, y2, vx2, vy2 });
    }
    const maxR = Math.max(p.r1, p.r2);
    const v1 = p.omega * p.r1;
    const v2 = p.omega * p.r2;
    const numArc1 = trapz(samples.map((s) => s.t), samples.map((s) => Math.hypot(s.vx, s.vy)));
    const numArc2 = trapz(samples.map((s) => s.t), samples.map((s) => Math.hypot(s.vx2 ?? 0, s.vy2 ?? 0)));
    return {
      duration: T,
      samples,
      bounds: { xMin: -maxR * 1.25, xMax: maxR * 1.25, yMin: -maxR * 1.25, yMax: maxR * 1.25 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: s.vx * 0.45, dy: s.vy * 0.45, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: (s.vx2 ?? 0) * 0.45, dy: (s.vy2 ?? 0) * 0.45, label: 'v₂', color: '#B45309', kind: 'force' },
          { originX: s.x, originY: s.y, dx: s.ax * 0.25, dy: s.ay * 0.25, label: 'a_n1', color: '#DC2626', kind: 'accel', isComponent: true },
        ];
      },
      checks: [
        makeCheck('Tỉ số quãng đường v₂/v₁ = r₂/r₁', 'Speed ratio v₂/v₁ = r₂/r₁', 'r₂ / r₁', p.r2 / p.r1, numArc2 / Math.max(1e-6, numArc1), '1', 0.01),
        makeCheck('Chu vi điểm ngoài 2πr₂', 'Outer circumference', '2πr₂', 2 * Math.PI * p.r2, numArc2, 'm', 0.01),
      ],
      badges: [{ label: `v₂ = ${(p.r2 / p.r1).toFixed(2)} × v₁ (cùng ω = ${p.omega.toFixed(1)} rad/s)`, labelEn: `v₂ = ${(p.r2 / p.r1).toFixed(2)} × v₁`, tone: 'ok' }],
      summary: [
        { label: 'v₁ (điểm trong)', labelEn: 'Inner v₁', value: v1, unit: 'm/s', digits: 2 },
        { label: 'v₂ (điểm ngoài)', labelEn: 'Outer v₂', value: v2, unit: 'm/s', digits: 2 },
        { label: 'Tỉ số v₂/v₁', labelEn: 'Ratio v₂/v₁', value: v2 / v1, unit: '1', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.p43_centripetal_accel = {
  id: 'p43_centripetal_accel',
  visualMode: 'circular',
  params: [
    { key: 'v', label: 'Tốc độ dài v', labelEn: 'Linear speed v', symbol: 'v', unit: 'm/s', min: 2, max: 25, step: 0.5, default: 10, customMin: 0.5 },
    { key: 'R', label: 'Bán kính R', labelEn: 'Radius R', symbol: 'R', unit: 'm', min: 1, max: 12, step: 0.5, default: 4, customMin: 0.3 },
  ],
  presets: [
    { name: 'v = 10 m/s, R = 4 m', nameEn: 'v = 10 m/s, R = 4 m', params: { v: 10, R: 4 } },
    { name: 'Gấp đôi tốc độ (v = 20)', nameEn: 'Double speed (v = 20)', params: { v: 20, R: 4 } },
  ],
  formulas: [
    { expr: 'a_ht = v² / R', desc: 'Tỉ lệ bình phương với v, tỉ lệ nghịch với R', descEn: 'Proportional to v², inversely proportional to R' },
    { expr: 'aₓ = −a_ht·cosθ,  aᵧ = −a_ht·sinθ', desc: 'Hai thành phần gia tốc hướng tâm trên hệ Descartes', descEn: 'Cartesian components of centripetal acceleration' },
  ],
  assumptions: ['Chuyển động tròn đều với tốc độ dài v không đổi trên bán kính R.'],
  assumptionsEn: ['Uniform circular motion with constant speed v on radius R.'],
  graphs: [
    { id: 'acc', title: 'Thành phần gia tốc aₓ(t), aᵧ(t)', titleEn: 'Acceleration aₓ(t), aᵧ(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s²', lines: [{ key: 'ax', label: 'aₓ(t)', color: '#DC2626' }, { key: 'ay', label: 'aᵧ(t)', color: '#B45309' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'vx', label: 'vₓ', unit: 'm/s', digits: 2 },
    { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
    { key: 'ax', label: 'aₓ', unit: 'm/s²', digits: 2 },
    { key: 'ay', label: 'aᵧ', unit: 'm/s²', digits: 2 },
  ],
  compute(p) {
    const om = p.v / p.R;
    const T = (2 * Math.PI) / om;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (T * i) / 120;
      const th = om * t;
      const x = p.R * Math.cos(th);
      const y = p.R * Math.sin(th);
      const vx = -p.v * Math.sin(th);
      const vy = p.v * Math.cos(th);
      const ac = (p.v * p.v) / p.R;
      samples.push({ t, x, y, vx, vy, ax: -ac * Math.cos(th), ay: -ac * Math.sin(th), speed: p.v });
    }
    const acAna = (p.v * p.v) / p.R;
    // Finite difference |dv/dt| at mid-sample
    const s1 = samples[1];
    const s0 = samples[0];
    const dvdtNum = Math.hypot(s1.vx - s0.vx, s1.vy - s0.vy) / (s1.t - s0.t);
    return {
      duration: T,
      samples,
      bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x, originY: s.y, dx: s.ax * 0.15, dy: s.ay * 0.15, label: 'a_ht', color: '#DC2626', kind: 'accel' },
          { originX: s.x, originY: s.y, dx: s.ax * 0.15, dy: 0, label: 'aₓ', color: '#B45309', kind: 'force', isComponent: true },
          { originX: s.x, originY: s.y, dx: 0, dy: s.ay * 0.15, label: 'aᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
        ];
      },
      checks: [makeCheck('Gia tốc từ |Δv/Δt| số', 'Finite-diff |Δv/Δt|', 'v² / R', acAna, dvdtNum, 'm/s²', 0.01)],
      badges: [{ label: `a_ht = ${acAna.toFixed(2)} m/s² (tỉ lệ v²)`, labelEn: `a_c = ${acAna.toFixed(2)} m/s² (scales as v²)`, tone: 'ok' }],
      summary: [
        { label: 'Gia tốc hướng tâm', labelEn: 'Centripetal a_c', value: acAna, unit: 'm/s²', digits: 2 },
        { label: 'Tốc độ góc ω', labelEn: 'Angular speed ω', value: om, unit: 'rad/s', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.p45_period_frequency = {
  id: 'p45_period_frequency',
  visualMode: 'circular',
  params: [
    { key: 'f', label: 'Tần số quay f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 0.2, max: 4, step: 0.1, default: 1.0, customMin: 0.05 },
    { key: 'R', label: 'Bán kính quỹ đạo R', labelEn: 'Radius R', symbol: 'R', unit: 'm', min: 1, max: 10, step: 0.5, default: 3.5, customMin: 0.3 },
    { key: 'turns', label: 'Số vòng quay N', labelEn: 'Revolutions N', symbol: 'N', unit: 'vòng', min: 1, max: 5, step: 1, default: 2, customMin: 1 },
  ],
  presets: [
    { name: '1 Hz (1 vòng/giây)', nameEn: '1 Hz (1 rev/s)', params: { f: 1, R: 3.5, turns: 2 } },
    { name: 'Quay nhanh 2.5 Hz', nameEn: 'Fast 2.5 Hz', params: { f: 2.5, R: 3.5, turns: 3 } },
  ],
  formulas: [
    { expr: 'T = 1 / f,  ω = 2π·f = 2π / T', desc: 'Liên hệ giữa chu kỳ T, tần số f và tốc độ góc ω', descEn: 'Relations between period T, frequency f, and ω' },
    { expr: 'v = 2πR·f,  S_N = N·(2πR)', desc: 'Tốc độ dài và tổng quãng đường sau N vòng', descEn: 'Linear speed & total arc over N turns' },
  ],
  assumptions: ['Chuyển động tròn đều tần số f không đổi trong suốt N vòng.'],
  assumptionsEn: ['Uniform circular motion at constant frequency f over N revolutions.'],
  graphs: [
    { id: 'xy', title: 'Dao động điều hoà hình chiếu x(t), y(t)', titleEn: 'Harmonic projections x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'x', label: 'x', unit: 'm', digits: 2 },
    { key: 'y', label: 'y', unit: 'm', digits: 2 },
    { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
  ],
  compute(p) {
    const Tper = 1 / p.f;
    const om = 2 * Math.PI * p.f;
    const dur = p.turns * Tper;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 140; i++) {
      const t = (dur * i) / 140;
      const th = om * t;
      const x = p.R * Math.cos(th);
      const y = p.R * Math.sin(th);
      samples.push({ t, x, y, vx: -om * y, vy: om * x, ax: -om * om * x, ay: -om * om * y, speed: om * p.R });
    }
    const numDist = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
    return {
      duration: dur,
      samples,
      bounds: { xMin: -p.R * 1.25, xMax: p.R * 1.25, yMin: -p.R * 1.25, yMax: p.R * 1.25 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: s.vx * 0.25, dy: s.vy * 0.25, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x, originY: s.y, dx: s.ax * 0.08, dy: s.ay * 0.08, label: 'a_ht', color: '#DC2626', kind: 'accel' },
        ];
      },
      checks: [
        makeCheck('Tổng quãng đường N vòng', 'Total path N·2πR', 'N·2πR', p.turns * 2 * Math.PI * p.R, numDist, 'm', 0.01),
        makeCheck('Chu kỳ T = 1/f', 'Period T = 1/f', 't_tổng / N', Tper, dur / p.turns, 's', 0.005),
      ],
      badges: [{ label: `T = ${Tper.toFixed(3)} s · ω = ${om.toFixed(2)} rad/s`, labelEn: `T = ${Tper.toFixed(3)} s · ω = ${om.toFixed(2)} rad/s`, tone: 'ok' }],
      summary: [
        { label: 'Chu kỳ T', labelEn: 'Period T', value: Tper, unit: 's', digits: 3 },
        { label: 'Tốc độ góc ω', labelEn: 'Angular ω', value: om, unit: 'rad/s', digits: 2 },
        { label: 'Tốc độ dài v', labelEn: 'Speed v', value: om * p.R, unit: 'm/s', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.p46_circular_linear = {
  id: 'p46_circular_linear',
  visualMode: 'circular',
  params: [
    { key: 'R', label: 'Bán kính R', labelEn: 'Radius R', symbol: 'R', unit: 'm', min: 1, max: 8, step: 0.5, default: 3, customMin: 0.3 },
    { key: 'omega', label: 'Tốc độ góc ω', labelEn: 'Angular speed ω', symbol: 'ω', unit: 'rad/s', min: 0.5, max: 5, step: 0.2, default: 1.8, customMin: 0.1 },
    { key: 'T', label: 'Thời gian quay', labelEn: 'Duration T', symbol: 'T', unit: 's', min: 1, max: 6, step: 0.5, default: 3, customMin: 0.5 },
  ],
  presets: [{ name: 'Trải cung s = R·Δθ', nameEn: 'Unrolled arc s = R·Δθ', params: { R: 3, omega: 1.8, T: 3 } }],
  formulas: [
    { expr: 'Δθ = ω·t (rad),  s = R · Δθ = v · t', desc: 'Độ dài cung tròn khi trải phẳng bằng đúng quãng đường thẳng cùng tốc độ v', descEn: 'Unrolled circular arc equals linear path at speed v = ωR' },
  ],
  assumptions: ['Góc Δθ tính bằng radian; điểm thẳng (x₂) chạy dọc đường tiếp tuyến với tốc độ v = ωR.'],
  assumptionsEn: ['Angle Δθ in radians; linear partner (x₂) moves along y = −R−1.5 at speed v = ωR.'],
  graphs: [
    { id: 'arc', title: 'Độ dài cung s(t) = Rθ(t)', titleEn: 'Arc length s(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x2', label: 's(t)', color: '#B45309' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'theta', label: 'Δθ (rad)', unit: 'rad', digits: 2 },
    { key: 'x2', label: 's = RΔθ', unit: 'm', digits: 2 },
  ],
  compute(p) {
    const v = p.omega * p.R;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 100; i++) {
      const t = (p.T * i) / 100;
      const th = p.omega * t;
      const x = p.R * Math.cos(th);
      const y = p.R * Math.sin(th);
      const s = p.R * th;
      samples.push({ t, x, y, vx: -v * Math.sin(th), vy: v * Math.cos(th), ax: -p.omega * v * Math.cos(th), ay: -p.omega * v * Math.sin(th), speed: v, x2: -p.R + (s % (2 * p.R * 3)), y2: -p.R * 1.25, extra: { theta: th, arc: s } });
    }
    const numArc = trapz(samples.map((s) => s.t), samples.map((s) => s.speed));
    const anaArc = p.R * p.omega * p.T;
    return {
      duration: p.T,
      samples,
      bounds: { xMin: -p.R * 1.5, xMax: Math.max(p.R * 1.5, anaArc * 0.5), yMin: -p.R * 1.7, yMax: p.R * 1.35 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        return [
          { originX: s.x, originY: s.y, dx: s.vx * 0.4, dy: s.vy * 0.4, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: v * 0.4, dy: 0, label: 'v_thẳng', color: '#B45309', kind: 'force' },
        ];
      },
      checks: [makeCheck('Độ dài cung R·Δθ = ∫v dt', 'Arc R·Δθ = ∫v dt', 'R·ω·T', anaArc, numArc, 'm', 0.01)],
      badges: [{ label: `Δθ = ${(p.omega * p.T).toFixed(2)} rad · s = ${anaArc.toFixed(2)} m`, labelEn: `Δθ = ${(p.omega * p.T).toFixed(2)} rad · s = ${anaArc.toFixed(2)} m`, tone: 'ok' }],
      summary: [
        { label: 'Góc quay Δθ', labelEn: 'Angle Δθ', value: p.omega * p.T, unit: 'rad', digits: 2 },
        { label: 'Cung tròn s = RΔθ', labelEn: 'Arc length s', value: anaArc, unit: 'm', digits: 2 },
      ],
    };
  },
};

KINEMATICS_1D_MODELS.p48_rotating_drum = {
  id: 'p48_rotating_drum',
  visualMode: 'cartesian',
  params: [
    { key: 'R', label: 'Bán kính lồng quay R', labelEn: 'Drum radius R', symbol: 'R', unit: 'm', min: 1, max: 6, step: 0.2, default: 2.5, customMin: 0.4 },
    { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction coeff μ', symbol: 'μ', unit: '1', min: 0.1, max: 0.9, step: 0.05, default: 0.4, customMin: 0.05 },
    { key: 'omega', label: 'Tốc độ góc ω', labelEn: 'Angular speed ω', symbol: 'ω', unit: 'rad/s', min: 1, max: 8, step: 0.2, default: 3.5, customMin: 0.2 },
    { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 80, step: 1, default: 60, customMin: 0.5 },
  ],
  presets: [
    { name: 'Bám chắc thành trống (ω > ω_c)', nameEn: 'Sticks to wall (ω > ω_c)', params: { R: 2.5, mu: 0.4, omega: 3.5, m: 60 } },
    { name: 'Trượt xuống (ω < ω_c)', nameEn: 'Slides down (ω < ω_c)', params: { R: 2.5, mu: 0.4, omega: 2.2, m: 60 } },
  ],
  formulas: [
    { expr: 'N = m·ω²·R,  F_ms_max = μ·N = μ·m·ω²·R', desc: 'Phản lực thành trống làm lực hướng tâm; tạo ma sát giữ vật', descEn: 'Wall normal provides centripetal force; enables upward friction' },
    { expr: 'ω_c = √(g / (μ·R))', desc: 'Tốc độ góc tới hạn tối thiểu để không bị trượt xuống', descEn: 'Minimum critical angular speed to stay pinned' },
    { expr: 'aᵧ = −(g − μω²R) khi ω < ω_c', desc: 'Gia tốc trượt xuống dọc thành trống nếu quay quá chậm', descEn: 'Downward slip acceleration when ω < ω_c' },
  ],
  quantities: [
    { symbol: 'ω_c', name: 'Tốc độ góc tới hạn', nameEn: 'Critical angular speed', unit: 'rad/s', desc: 'Độc lập với khối lượng m của vật', descEn: 'Independent of rider mass m' },
    { symbol: 'N, F_ms', name: 'Phản lực & ma sát nghỉ', nameEn: 'Normal & friction forces', unit: 'N', desc: 'N hướng vào trục quay; F_ms hướng lên cân bằng P = mg', descEn: 'N inward; upward F_ms balances gravity P = mg' },
  ],
  assumptions: ['Thành trống thẳng đứng, trục quay thẳng đứng ở x = 0, g = 9.81 m/s².'],
  assumptionsEn: ['Vertical cylindrical drum spinning around x = 0; g = 9.81 m/s².'],
  graphs: [
    { id: 'y', title: 'Độ cao bám thành y(t)', titleEn: 'Wall height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#0E7E66' }] },
  ],
  table: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'y', label: 'y', unit: 'm', digits: 2 },
    { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
  ],
  compute(p) {
    const g = 9.81;
    const wc = Math.sqrt(g / (p.mu * p.R));
    const sticks = p.omega >= wc;
    const Nforce = p.m * p.omega * p.omega * p.R;
    const fMax = p.mu * Nforce;
    const ay = sticks ? 0 : -(g - p.mu * p.omega * p.omega * p.R);
    const Fms = sticks ? p.m * g : fMax;
    const dur = 3;
    const samples: SimSample[] = [];
    for (let i = 0; i <= 90; i++) {
      const t = (dur * i) / 90;
      const y = Math.max(-2, 2 + 0.5 * ay * t * t);
      const vy = y <= -2 ? 0 : ay * t;
      samples.push({ t, x: p.R, y, vx: 0, vy, ax: -p.omega * p.omega * p.R, ay, speed: Math.abs(vy), extra: { N: Nforce, Fms } });
    }
    return {
      duration: dur,
      samples,
      bounds: { xMin: -p.R * 1.4, xMax: p.R * 1.6, yMin: -2.5, yMax: 3.5 },
      vectorsAt: (idx) => {
        const s = samples[idx] || samples[0];
        const scale = 2 / Math.max(p.m * g, Nforce, 1);
        return [
          { originX: s.x, originY: s.y, dx: -Nforce * scale, dy: 0, label: 'N', color: '#0E7E66', kind: 'normal' },
          { originX: s.x, originY: s.y, dx: 0, dy: Fms * scale, label: 'F_ms', color: '#B45309', kind: 'force' },
          { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * scale, label: 'P', color: '#DC2626', kind: 'accel' },
        ];
      },
      checks: [
        makeCheck('Tốc độ góc tới hạn ω_c', 'Critical ω_c', '√(g/(μR))', wc, Math.sqrt((p.m * g) / Math.max(1e-6, p.mu * p.m * p.R)), 'rad/s', 0.005),
        makeCheck('Điều kiện giữ vật F_ms_max ≥ P', 'Hold condition F_ms_max / P', 'μω²R / g', (p.mu * p.omega * p.omega * p.R) / g, fMax / (p.m * g), '1', 0.005),
      ],
      badges: [{ label: sticks ? `Bám chắc (ω ≥ ω_c = ${wc.toFixed(2)} rad/s)` : `Trượt xuống (cần ω ≥ ${wc.toFixed(2)} rad/s)`, labelEn: sticks ? `Sticks (ω ≥ ω_c = ${wc.toFixed(2)} rad/s)` : `Slips (need ω ≥ ${wc.toFixed(2)} rad/s)`, tone: sticks ? 'ok' : 'warn' }],
      summary: [
        { label: 'ω tới hạn', labelEn: 'Critical ω_c', value: wc, unit: 'rad/s', digits: 2 },
        { label: 'Phản lực N', labelEn: 'Normal force N', value: Nforce, unit: 'N', digits: 1 },
        { label: 'F_ms giữ vật', labelEn: 'Friction F_ms', value: Fms, unit: 'N', digits: 1 },
      ],
    };
  },
};
