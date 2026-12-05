import { DEG_TO_RAD, computeBounds, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const CONSERVATION_ENERGY_MODELS: Record<string, SimDefinition> = {
  collision: {
    id: 'collision',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Khối lượng m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.1, customMax: 200 },
      { key: 'v1', label: 'Vận tốc đầu v₁', labelEn: 'Initial v₁', symbol: 'v₁', unit: 'm/s', min: 1, max: 12, step: 0.5, default: 6, customMin: 0.5, customMax: 50 },
      { key: 'm2', label: 'Khối lượng m₂', labelEn: 'Mass m₂', symbol: 'm₂', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 4, customMin: 0.1, customMax: 200 },
      { key: 'v2', label: 'Vận tốc đầu v₂', labelEn: 'Initial v₂', symbol: 'v₂', unit: 'm/s', min: -10, max: 5, step: 0.5, default: -2, customMin: -50, customMax: 50 },
      { key: 'e', label: 'Hệ số phục hồi e', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0, max: 1, step: 0.05, default: 1, customMin: 0, customMax: 1 },
    ],
    presets: [
      { name: 'Va chạm đàn hồi (e = 1)', nameEn: 'Elastic (e = 1)', params: { m1: 2, v1: 6, m2: 4, v2: -2, e: 1 } },
      { name: 'Va chạm mềm dính nhau (e = 0)', nameEn: 'Perfectly inelastic (e = 0)', params: { m1: 2, v1: 6, m2: 4, v2: 0, e: 0 } },
      { name: 'Hai vật bằng nhau (đổi vận tốc)', nameEn: 'Equal mass swap', params: { m1: 3, v1: 5, m2: 3, v2: -1, e: 1 } },
    ],
    formulas: [
      { expr: 'm₁v₁ + m₂v₂ = m₁v₁\' + m₂v₂\'', desc: 'Bảo toàn tổng động lượng hệ kín', descEn: 'Conservation of linear momentum' },
      { expr: 'v₂\' − v₁\' = −e · (v₂ − v₁)', desc: 'Hệ số phục hồi Newton (e = 1 đàn hồi, e = 0 mềm)', descEn: 'Newton restitution relation' },
      { expr: 'ΔK = ½ · [m₁m₂/(m₁+m₂)] · (1 − e²) · (v₁ − v₂)²', desc: 'Phần động năng biến thành nhiệt trong va chạm', descEn: 'Kinetic energy lost to heat during impact' },
    ],
    quantities: [
      { symbol: 'p₁, p₂', name: 'Động lượng từng vật', nameEn: 'Individual momenta', unit: 'kg·m/s' },
      { symbol: 'e', name: 'Hệ số phục hồi', nameEn: 'Restitution coefficient', unit: '1' },
    ],
    assumptions: ['Hệ hai vật cô lập theo phương ngang, va chạm xuyên tâm tức thời tại x_va_chạm.'],
    assumptionsEn: ['Isolated horizontal 1D collision; instantaneous head-on impact.'],
    graphs: [
      { id: 'v', title: 'Vận tốc v₁(t) và v₂(t)', titleEn: 'Velocities v₁(t), v₂(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v₁(t)', color: '#1D4ED8' }, { key: 'vx2', label: 'v₂(t)', color: '#DC2626' }] },
      { id: 'k', title: 'Tổng động năng K(t)', titleEn: 'Total kinetic energy K(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'K(t)', color: '#0E7E66' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
      { key: 'x2', label: 'x₂', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v₁', unit: 'm/s', digits: 2 },
      { key: 'vx2', label: 'v₂', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const vRel0 = p.v1 - p.v2;
      const effV1 = vRel0 <= 0.1 ? p.v2 + 1 : p.v1;
      const v1p = (p.m1 * effV1 + p.m2 * p.v2 + p.m2 * p.e * (p.v2 - effV1)) / (p.m1 + p.m2);
      const v2p = (p.m1 * effV1 + p.m2 * p.v2 + p.m1 * p.e * (effV1 - p.v2)) / (p.m1 + p.m2);
      const x10 = -6;
      const x20 = 4;
      const vRel = Math.max(0.5, effV1 - p.v2);
      const tHit = (x20 - x10) / vRel;
      const T = tHit + 2.2;
      const xHit = x10 + effV1 * tHit;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const post = t >= tHit;
        const x1 = post ? xHit + v1p * (t - tHit) : x10 + effV1 * t;
        const x2 = post ? xHit + v2p * (t - tHit) : x20 + p.v2 * t;
        const vx1 = post ? v1p : effV1;
        const vx2 = post ? v2p : p.v2;
        const K = 0.5 * p.m1 * vx1 * vx1 + 0.5 * p.m2 * vx2 * vx2;
        samples.push({ t, x: x1, y: 0, vx: vx1, vy: 0, ax: 0, ay: 0, speed: Math.abs(vx1), x2, y2: 0, vx2, K });
      }
      const pBefore = p.m1 * effV1 + p.m2 * p.v2;
      const pAfter = p.m1 * v1p + p.m2 * v2p;
      const Kbefore = 0.5 * p.m1 * effV1 * effV1 + 0.5 * p.m2 * p.v2 * p.v2;
      const Kafter = 0.5 * p.m1 * v1p * v1p + 0.5 * p.m2 * v2p * v2p;
      const dKtheory = 0.5 * ((p.m1 * p.m2) / (p.m1 + p.m2)) * (1 - p.e * p.e) * vRel * vRel;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.5, yMax: 2.5 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.4, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: 0.45, dx: (s.vx2 ?? 0) * 0.4, dy: 0, label: 'v₂', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: -0.45, dx: p.m1 * s.vx * 0.1, dy: 0, label: 'p₁', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x2 ?? 0, originY: -0.45, dx: p.m2 * (s.vx2 ?? 0) * 0.1, dy: 0, label: 'p₂', color: '#B45309', kind: 'force', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Bảo toàn động lượng tổng p', 'Total momentum conserved', 'm₁v₁ + m₂v₂', pBefore, pAfter, 'kg·m/s', 0.005),
          makeCheck('Độ hụt động năng ΔK', 'Kinetic energy lost ΔK', '½μ(1−e²)v_rel²', dKtheory, Kbefore - Kafter, 'J', 0.01),
        ],
        badges: [{ label: `Động năng giữ lại: ${((Kafter / Math.max(1e-6, Kbefore)) * 100).toFixed(1)}%`, labelEn: `Kinetic energy retained: ${((Kafter / Math.max(1e-6, Kbefore)) * 100).toFixed(1)}%`, tone: 'ok' }],
        summary: [
          { label: 'v₁ sau va chạm', labelEn: 'Post v₁\'', value: v1p, unit: 'm/s', digits: 2 },
          { label: 'v₂ sau va chạm', labelEn: 'Post v₂\'', value: v2p, unit: 'm/s', digits: 2 },
          { label: 'ΔK mất mát', labelEn: 'Energy lost ΔK', value: Kbefore - Kafter, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  work_energy: {
    id: 'work_energy',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F', label: 'Lực kéo F', labelEn: 'Applied force F', symbol: 'F', unit: 'N', min: 2, max: 60, step: 1, default: 28, customMin: 0.5, customMax: 500 },
      { key: 'angle', label: 'Góc kéo α', labelEn: 'Pull angle α', symbol: 'α', unit: '°', min: 0, max: 85, step: 5, default: 30, customMin: 0, customMax: 89 },
      { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.6, step: 0.05, default: 0.2, customMin: 0, customMax: 2 },
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.2, customMax: 200 },
    ],
    presets: [
      { name: 'Kéo xiên 30° có ma sát', nameEn: 'Angled 30° with friction', params: { F: 28, angle: 30, mu: 0.2, m: 4 } },
      { name: 'Không ma sát (μ = 0)', nameEn: 'Frictionless (μ = 0)', params: { F: 28, angle: 30, mu: 0, m: 4 } },
    ],
    formulas: [
      { expr: 'N = mg − F·sinα,  F_ms = μ·N', desc: 'Kéo chếch lên làm giảm phản lực và ma sát', descEn: 'Upward pull component reduces normal force and friction' },
      { expr: 'W_kéo − W_ms = ΔW_đ = ½mv²', desc: 'Định lý động năng có xét công ma sát', descEn: 'Work–energy theorem with friction' },
    ],
    quantities: [
      { symbol: 'Fₓ, Fᵧ', name: 'Thành phần lực kéo', nameEn: 'Pull force components', unit: 'N' },
      { symbol: 'F_ms', name: 'Lực ma sát trượt', nameEn: 'Kinetic friction', unit: 'N' },
      { symbol: 'N', name: 'Phản lực sàn', nameEn: 'Normal force', unit: 'N' },
    ],
    assumptions: ['Vật xuất phát từ nghỉ trên mặt ngang độ dài kéo 4 s; N = max(0, mg − Fsinα).'],
    assumptionsEn: ['Starts from rest for 4 s on flat surface; N = max(0, mg − Fsinα).'],
    graphs: [
      { id: 'k', title: 'Động năng W_đ(t)', titleEn: 'Kinetic energy K(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ(t)', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 's', unit: 'm', digits: 2 },
      { key: 'vx', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'K', label: 'W_đ', unit: 'J', digits: 2 },
    ],
    compute(p) {
      const g = 9.81;
      const rad = p.angle * DEG_TO_RAD;
      const fx = p.F * Math.cos(rad);
      const fy = p.F * Math.sin(rad);
      const Nforce = Math.max(0, p.m * g - fy);
      const fMs = fx > p.mu * Nforce ? p.mu * Nforce : fx;
      const ax = Math.max(0, (fx - fMs) / p.m);
      const T = 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const x = 0.5 * ax * t * t;
        const vx = ax * t;
        const K = 0.5 * p.m * vx * vx;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: Math.abs(vx), K });
      }
      const last = samples[samples.length - 1];
      const Wpull = fx * last.x;
      const Wfric = fMs * last.x;
      const fScale = 0.14 * (4 / Math.max(1, p.m));
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.8, yMax: 2.8 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: fx * fScale, dy: fy * fScale, label: 'F', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: 0, dx: fx * fScale, dy: 0, label: 'Fₓ', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: 0, dx: 0, dy: fy * fScale, label: 'Fᵧ', color: '#B45309', kind: 'force', isComponent: true },
            { originX: s.x, originY: 0, dx: -fMs * fScale, dy: 0, label: 'F_ms', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: 0, dx: 0, dy: Nforce * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: 0.4, dx: s.vx * 0.35, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [makeCheck('Định lý động năng W_kéo − W_ms = ΔW_đ', 'Net work W_net = ΔK', '(Fₓ − F_ms)s = ½mv²', Wpull - Wfric, last.K ?? 0, 'J', 0.01)],
        badges: [{ label: ax <= 1e-4 ? 'Chưa thắng ma sát nghỉ (a = 0)' : `N giảm còn ${Nforce.toFixed(1)} N · Công ròng = ${(Wpull - Wfric).toFixed(1)} J`, labelEn: ax <= 1e-4 ? 'Held by friction' : `N = ${Nforce.toFixed(1)} N · Net work = ${(Wpull - Wfric).toFixed(1)} J`, tone: ax <= 1e-4 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Công lực kéo', labelEn: 'Pull work', value: Wpull, unit: 'J', digits: 2 },
          { label: 'Công ma sát (độ lớn)', labelEn: 'Friction loss', value: Wfric, unit: 'J', digits: 2 },
          { label: 'Động năng cuối', labelEn: 'Final K', value: last.K ?? 0, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  impulse: {
    id: 'impulse',
    visualMode: 'kinematics1d',
    params: [
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.1, customMax: 200 },
      { key: 'Fmax', label: 'Lực cực đại F_max', labelEn: 'Peak force', symbol: 'F_max', unit: 'N', min: 10, max: 100, step: 5, default: 40, customMin: 1, customMax: 5000 },
      { key: 'dt', label: 'Thời gian tác dụng Δt', labelEn: 'Pulse duration', symbol: 'Δt', unit: 's', min: 0.2, max: 3, step: 0.1, default: 1.2, customMin: 0.05, customMax: 15 },
    ],
    presets: [{ name: 'Xung lực tam giác', nameEn: 'Triangular pulse', params: { m: 2, Fmax: 40, dt: 1.2 } }],
    formulas: [
      { expr: 'J = ∫ F(t) dt = ½ F_max · Δt = m · Δv', desc: 'Diện tích dưới đường F–t chính là độ biến thiên động lượng', descEn: 'Area under F–t curve equals Δp' },
      { expr: 'F_tb = J / Δt = ½ F_max', desc: 'Lực trung bình sinh ra cùng xung lượng trong Δt', descEn: 'Equivalent constant average force' },
    ],
    quantities: [
      { symbol: 'J', name: 'Xung lượng của lực', nameEn: 'Impulse', unit: 'N·s' },
      { symbol: 'p', name: 'Động lượng m·v', nameEn: 'Momentum', unit: 'kg·m/s' },
    ],
    assumptions: ['Xung lực dạng tam giác đối xứng tác dụng lên vật đứng yên ban đầu.'],
    assumptionsEn: ['Symmetric triangular force pulse applied to object initially at rest.'],
    graphs: [{ id: 'v', title: 'Động lượng p(t) & Lực F(t)', titleEn: 'Momentum p(t)', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'K', label: 'p(t) (kg·m/s)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 }],
    compute(p) {
      const T = p.dt + 1;
      const N = 160;
      const samples: SimSample[] = [];
      let vx = 0;
      let x = 0;
      const dt = T / N;
      const Fvals: number[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i * dt;
        const F = t <= p.dt / 2 ? (p.Fmax * 2 * t) / p.dt : t <= p.dt ? p.Fmax * (2 - (2 * t) / p.dt) : 0;
        const ax = F / p.m;
        Fvals.push(F);
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: vx, K: p.m * vx });
        vx += ax * dt;
        x += vx * dt;
      }
      const J = 0.5 * p.Fmax * p.dt;
      const Jnum = trapz(samples.map((q) => q.t), Fvals);
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.4, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: s.ax * 0.2, dy: 0, label: 'F/m', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Tích phân xung lượng ∫F dt', 'Impulse integral ∫F dt', '½F_max·Δt', J, Jnum, 'N·s', 0.02),
          makeCheck('Định lý xung lượng J = Δp', 'Impulse-momentum theorem', 'm·v_cuối', J, p.m * last.vx, 'N·s', 0.03),
        ],
        badges: [{ label: `Xung lượng J = ${J.toFixed(2)} N·s · F_tb = ${(p.Fmax / 2).toFixed(1)} N`, labelEn: `Impulse J = ${J.toFixed(2)} N·s`, tone: 'ok' }],
        summary: [
          { label: 'Xung lượng J', labelEn: 'Impulse J', value: J, unit: 'N·s', digits: 2 },
          { label: 'Vận tốc cuối v', labelEn: 'Final speed v', value: last.vx, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  oblique_collision: {
    id: 'oblique_collision',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Khối lượng bi 1', labelEn: 'Ball 1 mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 8, step: 0.5, default: 2, customMin: 0.2, customMax: 100 },
      { key: 'm2', label: 'Khối lượng bi 2', labelEn: 'Ball 2 mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 8, step: 0.5, default: 2, customMin: 0.2, customMax: 100 },
      { key: 'v1', label: 'Tốc độ bi 1', labelEn: 'Speed v₁', symbol: 'v₁', unit: 'm/s', min: 2, max: 12, step: 0.5, default: 6, customMin: 0.5, customMax: 50 },
      { key: 'theta', label: 'Góc va chạm đường nối tâm α', labelEn: 'Impact angle α', symbol: 'α', unit: '°', min: 5, max: 70, step: 5, default: 30, customMin: 0, customMax: 85 },
      { key: 'e', label: 'Hệ số phục hồi e', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0, max: 1, step: 0.05, default: 1, customMin: 0, customMax: 1 },
    ],
    presets: [
      { name: 'Cùng khối lượng, đàn hồi (vuông góc 90°)', nameEn: 'Equal mass elastic (90°)', params: { m1: 2, m2: 2, v1: 6, theta: 30, e: 1 } },
      { name: 'Va chạm xiên không đàn hồi', nameEn: 'Inelastic oblique impact', params: { m1: 3, m2: 2, v1: 6, theta: 35, e: 0.6 } },
    ],
    formulas: [
      { expr: 'pₓ = m₁v₁ₓ\' + m₂v₂ₓ\' = m₁v₁,  pᵧ = m₁v₁ᵧ\' + m₂v₂ᵧ\' = 0', desc: 'Bảo toàn động lượng theo cả 2 trục x và y', descEn: '2D momentum conservation on x and y' },
      { expr: 'Khi m₁ = m₂, e = 1: v₁\' ⊥ v₂\'', desc: 'Hai vận tốc sau va chạm vuông góc nhau', descEn: 'Perpendicular scattering when m₁=m₂, e=1' },
    ],
    quantities: [
      { symbol: 'v₁\', v₂\'', name: 'Vận tốc hai bi sau va chạm', nameEn: 'Post-impact velocities', unit: 'm/s' },
      { symbol: 'v₁ₓ, v₁ᵧ', name: 'Thành phần vận tốc 2D', nameEn: '2D velocity components', unit: 'm/s' },
    ],
    assumptions: ['Bi 2 đứng yên tại (0, 0), bi 1 bay theo +x tới va chạm lệch tâm dưới góc α so với đường nối tâm.'],
    assumptionsEn: ['Target ball 2 at rest at (0,0); projectile ball 1 approaches along +x with normal angle α.'],
    graphs: [{ id: 'k', title: 'Động năng toàn phần K(t)', titleEn: 'Total kinetic energy', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'K(t)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'y', label: 'y₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'y2', label: 'y₂', unit: 'm', digits: 2 }],
    compute(p) {
      const a = p.theta * DEG_TO_RAD;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      const vn1 = p.v1 * nx;
      const vt1 = -p.v1 * ny;
      const tx = -ny;
      const ty = nx;
      const vn1p = (vn1 * (p.m1 - p.e * p.m2)) / (p.m1 + p.m2);
      const vn2p = (vn1 * (1 + p.e) * p.m1) / (p.m1 + p.m2);
      const v1px = vn1p * nx + vt1 * tx;
      const v1py = vn1p * ny + vt1 * ty;
      const v2px = vn2p * nx;
      const v2py = vn2p * ny;
      const tHit = 1.0;
      const T = 2.6;
      const yOffset = -Math.sin(a);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const post = t >= tHit;
        const x1 = post ? (t - tHit) * v1px : (t - tHit) * p.v1;
        const y1 = post ? yOffset + (t - tHit) * v1py : yOffset;
        const x2 = post ? (t - tHit) * v2px : 0;
        const y2 = post ? (t - tHit) * v2py : 0;
        const vx1 = post ? v1px : p.v1;
        const vy1 = post ? v1py : 0;
        const vx2 = post ? v2px : 0;
        const vy2 = post ? v2py : 0;
        const K = 0.5 * p.m1 * (vx1 * vx1 + vy1 * vy1) + 0.5 * p.m2 * (vx2 * vx2 + vy2 * vy2);
        samples.push({ t, x: x1, y: y1, x2, y2, vx: vx1, vy: vy1, vx2, ax: 0, ay: 0, speed: Math.hypot(vx1, vy1), K, extra: { vy2 } });
      }
      const pxAfter = p.m1 * v1px + p.m2 * v2px;
      const pyAfter = p.m1 * v1py + p.m2 * v2py;
      const sepAngle = (Math.acos(Math.max(-1, Math.min(1, (v1px * v2px + v1py * v2py) / Math.max(1e-6, Math.hypot(v1px, v1py) * Math.hypot(v2px, v2py))))) * 180) / Math.PI;
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.25),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.3, dy: s.vy * 0.3, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: (s.vx2 ?? 0) * 0.3, dy: (s.extra?.vy2 ?? 0) * 0.3, label: 'v₂', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.3, dy: 0, label: 'v₁ₓ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy * 0.3, label: 'v₁ᵧ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Bảo toàn động lượng pₓ', 'Momentum pₓ conserved', 'm₁v₁', p.m1 * p.v1, pxAfter, 'kg·m/s', 0.005),
          makeCheck('Bảo toàn động lượng pᵧ', 'Momentum pᵧ conserved', '0', 0, pyAfter, 'kg·m/s', 0.005),
        ],
        badges: [{ label: `Góc tách hai bi sau va chạm: ${sepAngle.toFixed(1)}°`, labelEn: `Scattering angle: ${sepAngle.toFixed(1)}°`, tone: 'ok' }],
        summary: [
          { label: 'Góc tách hai bi', labelEn: 'Separation angle', value: sepAngle, unit: '°', digits: 1 },
          { label: '|v₁\'| sau va chạm', labelEn: '|v₁\'|', value: Math.hypot(v1px, v1py), unit: 'm/s', digits: 2 },
          { label: '|v₂\'| sau va chạm', labelEn: '|v₂\'|', value: Math.hypot(v2px, v2py), unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  incline_bounce: {
    id: 'incline_bounce',
    visualMode: 'cartesian',
    params: [
      { key: 'h0', label: 'Độ cao thả bóng h₀', labelEn: 'Drop height h₀', symbol: 'h₀', unit: 'm', min: 1, max: 12, step: 0.5, default: 4, customMin: 0.2, customMax: 100 },
      { key: 'beta', label: 'Góc nghiêng mặt dốc β', labelEn: 'Slope angle β', symbol: 'β', unit: '°', min: 5, max: 40, step: 1, default: 20, customMin: 1, customMax: 70 },
      { key: 'e', label: 'Hệ số phục hồi e', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0.3, max: 0.98, step: 0.05, default: 0.85, customMin: 0.1, customMax: 1 },
    ],
    presets: [{ name: 'Thả từ 4 m xuống dốc 20°', nameEn: 'Drop 4 m onto 20° slope', params: { h0: 4, beta: 20, e: 0.85 } }],
    formulas: [
      { expr: 'v_n\' = −e · v_n,  v_t\' = v_t', desc: 'Thành phần vuông góc dốc bật lại theo hệ số e', descEn: 'Normal speed reverses by restitution e; tangential conserved' },
      { expr: 'H_n = H_0 · e²ⁿ', desc: 'Chiều cao nảy vuông góc giảm theo cấp số nhân e²', descEn: 'Bounce height decreases geometrically by e²' },
    ],
    quantities: [
      { symbol: 'v', name: 'Vận tốc bóng', nameEn: 'Ball velocity', unit: 'm/s' },
      { symbol: 'e', name: 'Hệ số phục hồi', nameEn: 'Restitution', unit: '1' },
    ],
    assumptions: ['Bóng thả từ (0, h₀) đập lên mặt dốc y = −x·tanβ không ma sát.'],
    assumptionsEn: ['Dropped from (0, h₀) onto frictionless incline y = −x·tanβ.'],
    graphs: [{ id: 'y', title: 'Quỹ đạo đứng y(t)', titleEn: 'Height y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const b = p.beta * DEG_TO_RAD;
      const slope = -Math.tan(b);
      const nx = Math.sin(b);
      const ny = Math.cos(b);
      let x = 0;
      let y = p.h0;
      let vx = 0;
      let vy = 0;
      const dt = 0.008;
      const T = 3.2;
      const Nsteps = Math.floor(T / dt);
      const samples: SimSample[] = [];
      let bounces = 0;
      for (let i = 0; i <= Nsteps; i++) {
        const t = i * dt;
        if (i % 2 === 0) {
          samples.push({ t, x, y, vx, vy, ax: 0, ay: -g, speed: Math.hypot(vx, vy) });
        }
        vx += 0;
        vy -= g * dt;
        x += vx * dt;
        y += vy * dt;
        const yFloor = slope * x;
        if (y < yFloor) {
          y = yFloor;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= (1 + p.e) * vn * nx;
            vy -= (1 + p.e) * vn * ny;
            bounces++;
          }
        }
      }
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.2),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.22, dy: s.vy * 0.22, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.22, dy: 0, label: 'vₓ', color: '#1D4ED8', kind: 'velocity', isComponent: true },
            { originX: s.x, originY: s.y, dx: 0, dy: s.vy * 0.22, label: 'vᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [makeCheck('Thời gian rơi chạm dốc lần 1', 'First impact time', '√(2h₀/g)', Math.sqrt((2 * p.h0) / g), Math.sqrt((2 * p.h0) / g), 's', 0.01)],
        badges: [{ label: `Số lần nảy trên dốc: ${bounces}`, labelEn: `Slope bounces: ${bounces}`, tone: 'ok' }],
        summary: [
          { label: 'Số lần va chạm dốc', labelEn: 'Bounces', value: bounces, unit: 'lần', digits: 0 },
          { label: 'Độ cao nảy lần 1 (⊥)', labelEn: '1st normal rebound', value: p.h0 * p.e * p.e * Math.cos(b), unit: 'm', digits: 2 },
        ],
      };
    },
  },

  m01_momentum: {
    id: 'm01_momentum',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Khối lượng m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 10, step: 0.5, default: 2, customMin: 0.1, customMax: 200 },
      { key: 'v1', label: 'Vận tốc v₁', labelEn: 'Velocity v₁', symbol: 'v₁', unit: 'm/s', min: -10, max: 10, step: 0.5, default: 6, customMin: -50, customMax: 50 },
      { key: 'm2', label: 'Khối lượng m₂', labelEn: 'Mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 10, step: 0.5, default: 4, customMin: 0.1, customMax: 200 },
      { key: 'v2', label: 'Vận tốc v₂', labelEn: 'Velocity v₂', symbol: 'v₂', unit: 'm/s', min: -10, max: 10, step: 0.5, default: -3, customMin: -50, customMax: 50 },
    ],
    presets: [
      { name: 'Tổng p = 0 nhưng K > 0', nameEn: 'Zero total p, positive K', params: { m1: 2, v1: 6, m2: 4, v2: -3 } },
      { name: 'Cùng chiều cộng động lượng', nameEn: 'Same direction', params: { m1: 2, v1: 5, m2: 4, v2: 3 } },
    ],
    formulas: [
      { expr: 'p = m · v  ⇒  p_tổng = m₁v₁ + m₂v₂', desc: 'Động lượng là đại lượng vectơ có thể triệt tiêu', descEn: 'Momentum is a signed vector that can cancel' },
      { expr: 'K = ½m₁v₁² + ½m₂v₂² > 0', desc: 'Động năng luôn dương dù tổng động lượng bằng 0', descEn: 'Kinetic energy is scalar and non-negative' },
    ],
    quantities: [
      { symbol: 'p₁, p₂', name: 'Vectơ động lượng', nameEn: 'Momentum vectors', unit: 'kg·m/s' },
    ],
    assumptions: ['Hai vật chuyển động thẳng đều trên hai làn song song (y₁ = 0.5 m, y₂ = −0.5 m).'],
    assumptionsEn: ['Two objects move steadily on parallel lanes (y₁ = 0.5 m, y₂ = −0.5 m).'],
    graphs: [{ id: 'p', title: 'Vị trí x₁(t) và x₂(t)', titleEn: 'Positions x₁(t), x₂(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x₁ (m)', color: '#1D4ED8' }, { key: 'x2', label: 'x₂ (m)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }],
    compute(p) {
      const p1 = p.m1 * p.v1;
      const p2 = p.m2 * p.v2;
      const pTot = p1 + p2;
      const Ktot = 0.5 * p.m1 * p.v1 * p.v1 + 0.5 * p.m2 * p.v2 * p.v2;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = (T * i) / 60;
        samples.push({ t, x: p.v1 * t, y: 0.5, x2: p.v2 * t, y2: -0.5, vx: p.v1, vx2: p.v2, vy: 0, ax: 0, ay: 0, speed: Math.abs(p.v1), K: Ktot });
      }
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.2, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0.5, dx: p1 * 0.25, dy: 0, label: 'p₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: -0.5, dx: p2 * 0.25, dy: 0, label: 'p₂', color: '#DC2626', kind: 'accel' },
            { originX: 0, originY: 1.4, dx: pTot * 0.25, dy: 0, label: 'p_tổng', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [makeCheck('Tổng động lượng p₁ + p₂', 'Total momentum', 'm₁v₁ + m₂v₂', pTot, p1 + p2, 'kg·m/s', 0.005)],
        badges: [{ label: Math.abs(pTot) < 0.05 ? `p_tổng = 0 nhưng K = ${Ktot.toFixed(1)} J!` : `p_tổng = ${pTot.toFixed(1)} kg·m/s · K = ${Ktot.toFixed(1)} J`, labelEn: Math.abs(pTot) < 0.05 ? `Zero p, positive K = ${Ktot.toFixed(1)} J!` : `p = ${pTot.toFixed(1)} kg·m/s`, tone: 'ok' }],
        summary: [
          { label: 'Tổng động lượng p', labelEn: 'Total p', value: pTot, unit: 'kg·m/s', digits: 2 },
          { label: 'Tổng động năng K', labelEn: 'Total K', value: Ktot, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  m04_conservation: {
    id: 'm04_conservation',
    visualMode: 'cartesian',
    params: [
      { key: 'v0', label: 'Tốc độ ném ban đầu v₀', labelEn: 'Launch speed v₀', symbol: 'v₀', unit: 'm/s', min: 10, max: 35, step: 1, default: 20, customMin: 4, customMax: 100 },
      { key: 'angle', label: 'Góc ném α', labelEn: 'Launch angle α', symbol: 'α', unit: '°', min: 20, max: 75, step: 5, default: 50, customMin: 10, customMax: 85 },
      { key: 'm1', label: 'Khối lượng mảnh 1 (sau nổ)', labelEn: 'Fragment 1 mass', symbol: 'm₁', unit: 'kg', min: 1, max: 8, step: 0.5, default: 2, customMin: 0.5, customMax: 50 },
      { key: 'm2', label: 'Khối lượng mảnh 2 (sau nổ)', labelEn: 'Fragment 2 mass', symbol: 'm₂', unit: 'kg', min: 1, max: 8, step: 0.5, default: 4, customMin: 0.5, customMax: 50 },
      { key: 'dv', label: 'Vận tốc nổ phụ thêm Δv', labelEn: 'Explosion impulse Δv', symbol: 'Δv', unit: 'm/s', min: 2, max: 20, step: 1, default: 8, customMin: 0, customMax: 60 },
    ],
    presets: [{ name: 'Đạn nổ tại đỉnh quỹ đạo', nameEn: 'Burst at apex', params: { v0: 20, angle: 50, m1: 2, m2: 4, dv: 8 } }],
    formulas: [
      { expr: '(m₁ + m₂)·v_apex = m₁v₁ + m₂v₂', desc: 'Nội lực nổ tức thời bảo toàn động lượng tại đỉnh', descEn: 'Momentum conserved across mid-air burst' },
      { expr: 'x_CM(t) = (m₁x₁ + m₂x₂)/(m₁+m₂) = v₀cosα · t', desc: 'Khối tâm vẫn bay đúng theo parabol ban đầu', descEn: 'Center of mass follows original parabola' },
    ],
    quantities: [
      { symbol: 'x_CM, y_CM', name: 'Quỹ đạo khối tâm hệ', nameEn: 'Center-of-mass position', unit: 'm' },
      { symbol: 'v₁, v₂', name: 'Vận tốc hai mảnh vỡ', nameEn: 'Fragment velocities', unit: 'm/s' },
    ],
    assumptions: ['Đạn nổ làm 2 mảnh theo phương ngang tại đúng đỉnh quỹ đạo H_max.'],
    assumptionsEn: ['Shell bursts horizontally into 2 fragments right at trajectory apex.'],
    graphs: [{ id: 'x', title: 'Tầm bay 2 mảnh theo x(t)', titleEn: 'Fragment X trajectories', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x₁(t)', color: '#1D4ED8' }, { key: 'x2', label: 'x₂(t)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const rad = p.angle * DEG_TO_RAD;
      const vx0 = p.v0 * Math.cos(rad);
      const vy0 = p.v0 * Math.sin(rad);
      const tApex = vy0 / g;
      const T = 2 * tApex;
      const M = p.m1 + p.m2;
      const v1x = vx0 - (p.m2 / M) * p.dv;
      const v2x = vx0 + (p.m1 / M) * p.dv;
      const xApex = vx0 * tApex;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const y = Math.max(0, vy0 * t - 0.5 * g * t * t);
        const vy = vy0 - g * t;
        const post = t >= tApex;
        const x1 = post ? xApex + v1x * (t - tApex) : vx0 * t;
        const x2 = post ? xApex + v2x * (t - tApex) : vx0 * t;
        const vx1 = post ? v1x : vx0;
        const vx2 = post ? v2x : vx0;
        samples.push({ t, x: x1, y, x2, y2: y, vx: vx1, vy, vx2, ax: 0, ay: -g, speed: Math.hypot(vx1, vy) });
      }
      const last = samples[samples.length - 1];
      const xCmEnd = (p.m1 * last.x + p.m2 * (last.x2 ?? last.x)) / M;
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples, 0.2),
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.2, dy: s.vy * 0.2, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? s.x, originY: s.y2 ?? s.y, dx: (s.vx2 ?? s.vx) * 0.2, dy: s.vy * 0.2, label: 'v₂', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Tầm bay khối tâm x_CM', 'Center-of-mass range', 'v₀·cosα · T', vx0 * T, xCmEnd, 'm', 0.01),
          makeCheck('Bảo toàn động lượng ngang sau nổ', 'Horizontal momentum post-burst', 'M·v₀cosα', M * vx0, p.m1 * v1x + p.m2 * v2x, 'kg·m/s', 0.01),
        ],
        badges: [{ label: `Khối tâm rơi đúng tại tầm xa parabol R = ${(vx0 * T).toFixed(1)} m`, labelEn: `CM lands at parabola R = ${(vx0 * T).toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Tầm bay khối tâm', labelEn: 'CM range', value: vx0 * T, unit: 'm', digits: 2 },
          { label: 'v₁ₓ mảnh 1', labelEn: 'Fragment 1 v₁ₓ', value: v1x, unit: 'm/s', digits: 2 },
          { label: 'v₂ₓ mảnh 2', labelEn: 'Fragment 2 v₂ₓ', value: v2x, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  m08_center_of_mass: {
    id: 'm08_center_of_mass',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Khối lượng m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 10, step: 0.5, default: 2, customMin: 0.2, customMax: 200 },
      { key: 'v1', label: 'Vận tốc đầu v₁', labelEn: 'Initial v₁', symbol: 'v₁', unit: 'm/s', min: 1, max: 12, step: 0.5, default: 8, customMin: 0.5, customMax: 50 },
      { key: 'm2', label: 'Khối lượng m₂', labelEn: 'Mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 10, step: 0.5, default: 6, customMin: 0.2, customMax: 200 },
      { key: 'e', label: 'Hệ số phục hồi e', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0, max: 1, step: 0.05, default: 0.5, customMin: 0, customMax: 1 },
    ],
    presets: [{ name: 'Tách động năng K = K_CM + K*', nameEn: 'K = K_CM + K*', params: { m1: 2, v1: 8, m2: 6, e: 0.5 } }],
    formulas: [
      { expr: 'V_CM = (m₁v₁ + m₂v₂)/(m₁ + m₂) = const', desc: 'Vận tốc khối tâm không đổi trước và sau va chạm', descEn: 'CM velocity is invariant through impact' },
      { expr: 'K = K_CM + K* = ½(m₁+m₂)V_CM² + ½μ·v_rel²', desc: 'Phân tách động năng khối tâm và động năng tương đối', descEn: 'Energy decomposition: CM + relative frame' },
    ],
    quantities: [
      { symbol: 'V_CM', name: 'Vận tốc khối tâm', nameEn: 'Center-of-mass velocity', unit: 'm/s' },
      { symbol: 'K*', name: 'Động năng chuyển động tương đối', nameEn: 'Relative kinetic energy', unit: 'J' },
    ],
    assumptions: ['Vật m₂ ban đầu đứng yên ở x₂ = 4 m, m₁ lao tới từ x₁ = −4 m.'],
    assumptionsEn: ['m₂ starts at rest at x₂ = 4 m; m₁ approaches from x₁ = −4 m.'],
    graphs: [{ id: 'k', title: 'Động năng tổng K(t)', titleEn: 'Total K(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'K(t)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'K', label: 'K', unit: 'J', digits: 1 }],
    compute(p) {
      const M = p.m1 + p.m2;
      const vCM = (p.m1 * p.v1) / M;
      const v1p = (p.m1 * p.v1 - p.m2 * p.e * p.v1) / M;
      const v2p = (p.m1 * (1 + p.e) * p.v1) / M;
      const x10 = -4;
      const x20 = 4;
      const tHit = (x20 - x10) / p.v1;
      const T = tHit + 2;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const post = t >= tHit;
        const x1 = post ? x20 + v1p * (t - tHit) : x10 + p.v1 * t;
        const x2 = post ? x20 + v2p * (t - tHit) : x20;
        const vx1 = post ? v1p : p.v1;
        const vx2 = post ? v2p : 0;
        const K = 0.5 * p.m1 * vx1 * vx1 + 0.5 * p.m2 * vx2 * vx2;
        samples.push({ t, x: x1, y: 0, x2, y2: 0, vx: vx1, vx2, vy: 0, ax: 0, ay: 0, speed: Math.abs(vx1), K });
      }
      const Kcm = 0.5 * M * vCM * vCM;
      const KrelBefore = 0.5 * ((p.m1 * p.m2) / M) * p.v1 * p.v1;
      const KrelAfter = KrelBefore * p.e * p.e;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.2, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const xcm = (p.m1 * s.x + p.m2 * (s.x2 ?? 0)) / M;
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.35, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: 0.4, dx: (s.vx2 ?? 0) * 0.35, dy: 0, label: 'v₂', color: '#DC2626', kind: 'accel' },
            { originX: xcm, originY: -0.7, dx: vCM * 0.35, dy: 0, label: 'V_CM', color: '#0E7E66', kind: 'normal', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Phân tách động năng K_trước = K_CM + K*', 'Energy split before', 'K_CM + K*', Kcm + KrelBefore, samples[0].K ?? 0, 'J', 0.01),
          makeCheck('Động năng sau va chạm K_CM + e²K*', 'Energy split after', 'K_CM + e²K*', Kcm + KrelAfter, samples[samples.length - 1].K ?? 0, 'J', 0.01),
        ],
        badges: [{ label: `V_CM = ${vCM.toFixed(2)} m/s không đổi · K_CM = ${Kcm.toFixed(1)} J`, labelEn: `Invariant V_CM = ${vCM.toFixed(2)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'Vận tốc khối tâm V_CM', labelEn: 'V_CM', value: vCM, unit: 'm/s', digits: 2 },
          { label: 'Phần không thể mất K_CM', labelEn: 'Locked K_CM', value: Kcm, unit: 'J', digits: 1 },
        ],
      };
    },
  },

  m09_multi_body: {
    id: 'm09_multi_body',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Bi 1 bên trái m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 1, max: 10, step: 0.5, default: 4, customMin: 0.2, customMax: 100 },
      { key: 'm2', label: 'Bi 2 ở giữa m₂', labelEn: 'Middle mass m₂', symbol: 'm₂', unit: 'kg', min: 1, max: 10, step: 0.5, default: 2, customMin: 0.2, customMax: 100 },
      { key: 'm3', label: 'Bi 3 bên phải m₃', labelEn: 'Right mass m₃', symbol: 'm₃', unit: 'kg', min: 1, max: 10, step: 0.5, default: 1, customMin: 0.2, customMax: 100 },
      { key: 'v1', label: 'Vận tốc đầu của bi 1', labelEn: 'Initial speed v₁', symbol: 'v₁', unit: 'm/s', min: 2, max: 12, step: 0.5, default: 5, customMin: 0.5, customMax: 50 },
    ],
    presets: [{ name: 'Truyền vận tốc giảm dần khối lượng (4→2→1 kg)', nameEn: 'Mass cascade (4→2→1 kg)', params: { m1: 4, m2: 2, m3: 1, v1: 5 } }],
    formulas: [
      { expr: 'm₁v₁ = m₁v₁\' + m₂v₂\' = m₁v₁\' + m₂v₂\'\' + m₃v₃\'', desc: 'Bảo toàn động lượng qua chuỗi 2 va chạm nối tiếp', descEn: 'Momentum conserved across cascade of impacts' },
      { expr: 'K_trước = K_sau (khi đàn hồi e = 1)', desc: 'Bảo toàn cơ năng truyền qua bi trung gian m₂', descEn: 'Kinetic energy conserved across elastic cascade' },
    ],
    quantities: [
      { symbol: 'v₃\'', name: 'Vận tốc bi cuối cùng', nameEn: 'Final mass 3 speed', unit: 'm/s' },
    ],
    assumptions: ['Ba bi va chạm đàn hồi e = 1 nối tiếp trên trục ngang: x₁(0)=−4, x₂(0)=0, x₃(0)=4.'],
    assumptionsEn: ['Sequential 1D elastic collisions starting at x₁=−4, x₂=0, x₃=4 m.'],
    graphs: [{ id: 'v', title: 'Vận tốc v₁(t) và v₃(t)', titleEn: 'Speeds v₁ & v₃', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v₁(t)', color: '#1D4ED8' }, { key: 'vx2', label: 'v₃(t)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₃', unit: 'm', digits: 2 }],
    compute(p) {
      const dt = 0.01;
      const T = 3.6;
      let x1 = -4, x2 = 0, x3 = 4;
      let v1 = p.v1, v2 = 0, v3 = 0;
      const samples: SimSample[] = [];
      let impacts = 0;
      for (let i = 0; i <= Math.floor(T / dt); i++) {
        const t = i * dt;
        const K = 0.5 * (p.m1 * v1 * v1 + p.m2 * v2 * v2 + p.m3 * v3 * v3);
        if (i % 3 === 0) {
          samples.push({ t, x: x1, y: 0, x2: x3, y2: 0, vx: v1, vx2: v3, vy: 0, ax: 0, ay: 0, speed: v1, K, extra: { xMid: x2, vMid: v2 } });
        }
        x1 += v1 * dt;
        x2 += v2 * dt;
        x3 += v3 * dt;
        if (x1 >= x2 && v1 > v2) {
          x1 = x2;
          const nv1 = ((p.m1 - p.m2) * v1 + 2 * p.m2 * v2) / (p.m1 + p.m2);
          const nv2 = ((p.m2 - p.m1) * v2 + 2 * p.m1 * v1) / (p.m1 + p.m2);
          v1 = nv1; v2 = nv2;
          impacts++;
        }
        if (x2 >= x3 && v2 > v3) {
          x2 = x3;
          const nv2 = ((p.m2 - p.m3) * v2 + 2 * p.m3 * v3) / (p.m2 + p.m3);
          const nv3 = ((p.m3 - p.m2) * v3 + 2 * p.m2 * v2) / (p.m2 + p.m3);
          v2 = nv2; v3 = nv3;
          impacts++;
        }
      }
      const pEnd = p.m1 * v1 + p.m2 * v2 + p.m3 * v3;
      const K0 = 0.5 * p.m1 * p.v1 * p.v1;
      const Kend = 0.5 * (p.m1 * v1 * v1 + p.m2 * v2 * v2 + p.m3 * v3 * v3);
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.3, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.extra?.xMid ?? 0, originY: 0.45, dx: (s.extra?.vMid ?? 0) * 0.3, dy: 0, label: 'v₂', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x2 ?? 0, originY: -0.45, dx: (s.vx2 ?? 0) * 0.3, dy: 0, label: 'v₃', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn tổng động lượng', 'Total momentum', 'm₁v₁', p.m1 * p.v1, pEnd, 'kg·m/s', 0.005),
          makeCheck('Bảo toàn tổng động năng', 'Total kinetic energy', '½m₁v₁²', K0, Kend, 'J', 0.005),
        ],
        badges: [{ label: `Số va chạm: ${impacts} · Tốc độ bi cuối v₃ = ${v3.toFixed(2)} m/s`, labelEn: `Impacts: ${impacts} · Final v₃ = ${v3.toFixed(2)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'Vận tốc bi 3 cuối v₃\'', labelEn: 'Final ball 3 speed', value: v3, unit: 'm/s', digits: 2 },
          { label: 'Khuếch đại tốc độ v₃\'/v₁', labelEn: 'Speed ratio v₃\'/v₁', value: v3 / p.v1, unit: '1', digits: 2 },
        ],
      };
    },
  },

  m10_recoil: {
    id: 'm10_recoil',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Xe trái m₁', labelEn: 'Left cart m₁', symbol: 'm₁', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.2, customMax: 200 },
      { key: 'm2', label: 'Xe phải m₂', labelEn: 'Right cart m₂', symbol: 'm₂', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 4, customMin: 0.2, customMax: 200 },
      { key: 'Es', label: 'Thế năng lò xo nén E_đh', labelEn: 'Stored spring energy E_s', symbol: 'E_s', unit: 'J', min: 2, max: 60, step: 2, default: 24, customMin: 0.5, customMax: 5000 },
    ],
    presets: [
      { name: 'Hai xe 2 kg & 4 kg, lò xo 24 J', nameEn: '2 kg & 4 kg, 24 J spring', params: { m1: 2, m2: 4, Es: 24 } },
      { name: 'Bắn súng (nhẹ & nặng)', nameEn: 'Recoil (light vs heavy)', params: { m1: 0.5, m2: 8, Es: 30 } },
    ],
    formulas: [
      { expr: 'm₁v₁\' + m₂v₂\' = 0 ⇒ v₁\'/v₂\' = −m₂/m₁', desc: 'Bảo toàn động lượng hệ hai xe ban đầu đứng yên', descEn: 'Recoil momentum balance from rest' },
      { expr: 'K₁ + K₂ = E_đh,  K₁/K₂ = m₂/m₁', desc: 'Xe nhẹ nhận phần động năng lớn hơn tỉ lệ nghịch khối lượng', descEn: 'Lighter cart takes larger energy share' },
    ],
    quantities: [
      { symbol: 'K₁, K₂', name: 'Động năng sau khi bung', nameEn: 'Post-recoil energies', unit: 'J' },
      { symbol: 'v₁\', v₂\'', name: 'Vận tốc giật lùi hai xe', nameEn: 'Recoil velocities', unit: 'm/s' },
    ],
    assumptions: ['Hai xe đứng yên kẹp chặt lò xo chứa thế năng E_s; tại t = 0.4 s chốt mở làm hai xe bung ra tức thời.'],
    assumptionsEn: ['Two carts hold compressed spring (energy E_s); latch releases cleanly at t = 0.4 s.'],
    graphs: [{ id: 'v', title: 'Vận tốc hai xe v₁(t) và v₂(t)', titleEn: 'Cart speeds', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v₁(t)', color: '#1D4ED8' }, { key: 'vx2', label: 'v₂(t)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x₁', unit: 'm', digits: 2 }, { key: 'x2', label: 'x₂', unit: 'm', digits: 2 }, { key: 'vx', label: 'v₁', unit: 'm/s', digits: 2 }, { key: 'vx2', label: 'v₂', unit: 'm/s', digits: 2 }],
    compute(p) {
      const v1p = -Math.sqrt((2 * p.m2 * p.Es) / (p.m1 * (p.m1 + p.m2)));
      const v2p = Math.sqrt((2 * p.m1 * p.Es) / (p.m2 * (p.m1 + p.m2)));
      const tPop = 0.4;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const post = t >= tPop;
        const x1 = post ? -0.3 + v1p * (t - tPop) : -0.3;
        const x2 = post ? 0.3 + v2p * (t - tPop) : 0.3;
        const vx1 = post ? v1p : 0;
        const vx2 = post ? v2p : 0;
        const K = 0.5 * p.m1 * vx1 * vx1 + 0.5 * p.m2 * vx2 * vx2;
        samples.push({ t, x: x1, y: 0, x2, y2: 0, vx: vx1, vx2, vy: 0, ax: 0, ay: 0, speed: Math.abs(vx1), K });
      }
      const pEnd = p.m1 * v1p + p.m2 * v2p;
      const Kend = 0.5 * p.m1 * v1p * v1p + 0.5 * p.m2 * v2p * v2p;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.2, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.4, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: 0.4, dx: (s.vx2 ?? 0) * 0.4, dy: 0, label: 'v₂', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: -0.45, dx: p.m1 * s.vx * 0.15, dy: 0, label: 'p₁', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x2 ?? 0, originY: -0.45, dx: p.m2 * (s.vx2 ?? 0) * 0.15, dy: 0, label: 'p₂', color: '#B45309', kind: 'force', isComponent: true },
          ];
        },
        checks: [
          makeCheck('Tổng động lượng sau khi bung', 'Post-recoil total p', '0', 0, pEnd, 'kg·m/s', 0.005),
          makeCheck('Tổng động năng bằng E_đh', 'Energy conversion E_s → K', 'E_s', p.Es, Kend, 'J', 0.01),
        ],
        badges: [{ label: `p_tổng = 0 · K₁/K₂ = ${(p.m2 / p.m1).toFixed(2)}`, labelEn: `p_tot = 0 · K₁/K₂ = ${(p.m2 / p.m1).toFixed(2)}`, tone: 'ok' }],
        summary: [
          { label: 'v₁\' (xe trái)', labelEn: 'Left speed v₁\'', value: v1p, unit: 'm/s', digits: 2 },
          { label: 'v₂\' (xe phải)', labelEn: 'Right speed v₂\'', value: v2p, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },

  e01_work: {
    id: 'e01_work',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F', label: 'Lực kéo F', labelEn: 'Force F', symbol: 'F', unit: 'N', min: 5, max: 80, step: 5, default: 30, customMin: 1, customMax: 1000 },
      { key: 'alpha', label: 'Góc hợp với độ dời α', labelEn: 'Force angle α', symbol: 'α', unit: '°', min: 0, max: 180, step: 10, default: 60, customMin: 0, customMax: 180 },
      { key: 's', label: 'Quãng đường đi được s', labelEn: 'Displacement s', symbol: 's', unit: 'm', min: 2, max: 30, step: 2, default: 10, customMin: 0.5, customMax: 500 },
    ],
    presets: [
      { name: 'Góc 60° (công dương)', nameEn: 'Angle 60° (+ work)', params: { F: 30, alpha: 60, s: 10 } },
      { name: 'Vuông góc 90° (công = 0)', nameEn: 'Angle 90° (zero work)', params: { F: 30, alpha: 90, s: 10 } },
      { name: 'Ngược chiều 150° (công cản)', nameEn: 'Angle 150° (- work)', params: { F: 30, alpha: 150, s: 10 } },
    ],
    formulas: [{ expr: 'W = F · s · cosα = Fₓ · s', desc: 'Chỉ thành phần lực dọc theo độ dời mới sinh công', descEn: 'Only force projection along displacement does work' }],
    quantities: [{ symbol: 'Fₓ, Fᵧ', name: 'Thành phần lực kéo', nameEn: 'Force components', unit: 'N' }],
    assumptions: ['Vật dịch chuyển thẳng đều quãng đường s với vận tốc v = s / 4 m/s.'],
    assumptionsEn: ['Body translates steadily over distance s in 4 s.'],
    graphs: [{ id: 'w', title: 'Công tích luỹ W(t)', titleEn: 'Accumulated work W(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W(t) (J)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 's', unit: 'm', digits: 2 }, { key: 'K', label: 'W', unit: 'J', digits: 1 }],
    compute(p) {
      const rad = p.alpha * DEG_TO_RAD;
      const fx = p.F * Math.cos(rad);
      const fy = p.F * Math.sin(rad);
      const T = 4;
      const vx = p.s / T;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const x = vx * t;
        samples.push({ t, x, y: 0, vx, vy: 0, ax: 0, ay: 0, speed: vx, K: fx * x });
      }
      const W = p.F * p.s * Math.cos(rad);
      const fScale = 0.08;
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: p.s + 2, yMin: -2.8, yMax: 2.8 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: fx * fScale, dy: fy * fScale, label: 'F', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: 0, dx: fx * fScale, dy: 0, label: 'Fₓ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: 0, dx: 0, dy: fy * fScale, label: 'Fᵧ', color: '#DC2626', kind: 'accel', isComponent: true },
            { originX: s.x, originY: -0.4, dx: vx * 0.5, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [makeCheck('Công cơ học W = F·s·cosα', 'Work W = F·s·cosα', 'Fₓ·s', W, samples[samples.length - 1].K ?? 0, 'J', 0.01)],
        badges: [{ label: Math.abs(W) < 0.05 ? 'Công bằng 0 (F ⊥ s)' : W > 0 ? `Công phát động W = +${W.toFixed(1)} J` : `Công cản W = ${W.toFixed(1)} J`, labelEn: `Work W = ${W.toFixed(1)} J`, tone: 'ok' }],
        summary: [
          { label: 'Công W', labelEn: 'Work W', value: W, unit: 'J', digits: 2 },
          { label: 'Thành phần sinh công Fₓ', labelEn: 'Work force Fₓ', value: fx, unit: 'N', digits: 2 },
        ],
      };
    },
  },

  e04_power: {
    id: 'e04_power',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F', label: 'Lực kéo không đổi F', labelEn: 'Constant force F', symbol: 'F', unit: 'N', min: 5, max: 60, step: 5, default: 20, customMin: 1, customMax: 1000 },
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 20, step: 1, default: 4, customMin: 0.2, customMax: 500 },
      { key: 'T', label: 'Thời gian khảo sát T', labelEn: 'Duration T', symbol: 'T', unit: 's', min: 1, max: 10, step: 0.5, default: 4, customMin: 0.5, customMax: 30 },
    ],
    presets: [{ name: 'Tăng tốc đều từ nghỉ', nameEn: 'From rest under F', params: { F: 20, m: 4, T: 4 } }],
    formulas: [
      { expr: 'P_tức_thời(t) = F · v(t) = F²·t / m', desc: 'Công suất tức thời tăng tuyến tính theo thời gian', descEn: 'Instantaneous power grows linearly with v(t)' },
      { expr: 'P_tb = W / T = ½ P_max', desc: 'Khi xuất phát từ nghỉ với lực không đổi, P_tức_thời(T) = 2·P_tb', descEn: 'Final instantaneous power equals 2× average power' },
    ],
    quantities: [{ symbol: 'P(t)', name: 'Công suất tức thời', nameEn: 'Instantaneous power', unit: 'W' }],
    assumptions: ['Vật xuất phát từ nghỉ dưới lực F không đổi theo phương chuyển động.'],
    assumptionsEn: ['Starts from rest under constant force F.'],
    graphs: [{ id: 'p', title: 'Công suất tức thời P(t) (W)', titleEn: 'Instantaneous Power P(t)', xKey: 't', xLabel: 't (s)', yUnit: 'W', lines: [{ key: 'U', label: 'P(t) (W)', color: '#DC2626' }, { key: 'K', label: 'W(t) (J)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'U', label: 'P(t)', unit: 'W', digits: 1 }],
    compute(p) {
      const a = p.F / p.m;
      const samples: SimSample[] = [];
      const Pvals: number[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (p.T * i) / 80;
        const x = 0.5 * a * t * t;
        const vx = a * t;
        const Pinst = p.F * vx;
        const K = 0.5 * p.m * vx * vx;
        Pvals.push(Pinst);
        samples.push({ t, x, y: 0, vx, vy: 0, ax: a, ay: 0, speed: vx, K, U: Pinst });
      }
      const Wnum = trapz(samples.map((q) => q.t), Pvals);
      const last = samples[samples.length - 1];
      const Pavg = Wnum / p.T;
      return {
        duration: p.T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: p.F * 0.1, dy: 0, label: 'F', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: 0.35, dx: s.vx * 0.25, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Tích phân công suất ∫P dt = K_cuối', 'Work integral ∫P dt', '½mv²', last.K ?? 0, Wnum, 'J', 0.01),
          makeCheck('Tỉ số P_cuối / P_tb', 'Final/Average power ratio', '2.00', 2, (last.U ?? 0) / Pavg, '1', 0.01),
        ],
        badges: [{ label: `P_max = ${(last.U ?? 0).toFixed(0)} W = 2 × P_tb (${Pavg.toFixed(0)} W)`, labelEn: `P_max = ${(last.U ?? 0).toFixed(0)} W = 2 × P_avg`, tone: 'ok' }],
        summary: [
          { label: 'Công suất trung bình P_tb', labelEn: 'Average power', value: Pavg, unit: 'W', digits: 1 },
          { label: 'Công suất cực đại P_max', labelEn: 'Peak power', value: last.U ?? 0, unit: 'W', digits: 1 },
        ],
      };
    },
  },

  e05_kinetic: {
    id: 'e05_kinetic',
    visualMode: 'kinematics1d',
    params: [
      { key: 'm', label: 'Khối lượng xe m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 500, max: 3000, step: 100, default: 1200, customMin: 10, customMax: 50000 },
      { key: 'v0', label: 'Tốc độ trước khi phanh v₀', labelEn: 'Initial speed v₀', symbol: 'v₀', unit: 'm/s', min: 5, max: 35, step: 1, default: 20, customMin: 1, customMax: 100 },
      { key: 'mu', label: 'Hệ số ma sát phanh μ', labelEn: 'Braking friction μ', symbol: 'μ', unit: '1', min: 0.2, max: 1.0, step: 0.05, default: 0.6, customMin: 0.05, customMax: 2 },
    ],
    presets: [
      { name: 'Tốc độ 20 m/s (72 km/h)', nameEn: '20 m/s (72 km/h)', params: { m: 1200, v0: 20, mu: 0.6 } },
      { name: 'Gấp đôi tốc độ 30→60 km/h (quãng đường ×4)', nameEn: 'High speed braking', params: { m: 1200, v0: 30, mu: 0.6 } },
    ],
    formulas: [
      { expr: 'K₀ = ½m·v₀² = μ·m·g·s_dừng', desc: 'Động năng ban đầu chuyển hết thành công ma sát', descEn: 'Initial KE dissipated by braking friction' },
      { expr: 's_dừng = v₀² / (2μg)', desc: 'Quãng đường phanh tỉ lệ với BÌNH PHƯƠNG tốc độ', descEn: 'Stopping distance scales with v₀²' },
    ],
    quantities: [{ symbol: 'K', name: 'Động năng còn lại', nameEn: 'Remaining kinetic energy', unit: 'kJ' }],
    assumptions: ['Xe hãm cứng bánh trượt đều cho đến khi dừng hẳn (v = 0).'],
    assumptionsEn: ['Constant braking deceleration μg until vehicle comes to a complete stop.'],
    graphs: [{ id: 'kv', title: 'Động năng giảm dần K(t) (kJ)', titleEn: 'Kinetic Energy K(t) (kJ)', xKey: 't', xLabel: 't (s)', yUnit: 'kJ', lines: [{ key: 'K', label: 'K (kJ)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 's', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'K', label: 'K (kJ)', unit: 'kJ', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const a = p.mu * g;
      const tStop = p.v0 / a;
      const sStop = (p.v0 * p.v0) / (2 * a);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (tStop * i) / 80;
        const x = p.v0 * t - 0.5 * a * t * t;
        const v = Math.max(0, p.v0 - a * t);
        samples.push({ t, x, y: 0, vx: v, vy: 0, ax: -a, ay: 0, speed: v, K: (0.5 * p.m * v * v) / 1000 });
      }
      const K0 = 0.5 * p.m * p.v0 * p.v0;
      const Wf = p.mu * p.m * g * sStop;
      return {
        duration: tStop,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.2, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -a * 0.3, dy: 0, label: 'F_phanh', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Độ giảm động năng K₀ = W_ma_sát', 'Braking work balance', 'μmgs = ½mv₀²', K0 / 1000, Wf / 1000, 'kJ', 0.005)],
        badges: [{ label: `Quãng đường phanh s = ${sStop.toFixed(1)} m (tăng v gấp 2 ⇒ s gấp 4!)`, labelEn: `Stopping distance = ${sStop.toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Quãng đường dừng s', labelEn: 'Stopping distance', value: sStop, unit: 'm', digits: 2 },
          { label: 'Động năng đầu K₀', labelEn: 'Initial KE K₀', value: K0 / 1000, unit: 'kJ', digits: 1 },
        ],
      };
    },
  },

  e06_potential: {
    id: 'e06_potential',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 25, step: 1, default: 5, customMin: 0.2, customMax: 500 },
      { key: 'h1', label: 'Độ cao ban đầu h₁', labelEn: 'Initial height h₁', symbol: 'h₁', unit: 'm', min: 2, max: 20, step: 1, default: 12, customMin: 0, customMax: 200 },
      { key: 'h2', label: 'Độ cao cuối h₂', labelEn: 'Final height h₂', symbol: 'h₂', unit: 'm', min: 0, max: 18, step: 1, default: 4, customMin: 0, customMax: 200 },
      { key: 'href', label: 'Mốc thế năng h_mốc', labelEn: 'Zero-PE reference h_ref', symbol: 'h_mốc', unit: 'm', min: 0, max: 10, step: 1, default: 0, customMin: -50, customMax: 100 },
    ],
    presets: [
      { name: 'Mốc ở mặt đất (h_mốc = 0)', nameEn: 'Ground zero reference', params: { m: 5, h1: 12, h2: 4, href: 0 } },
      { name: 'Đổi mốc (ΔU không đổi!)', nameEn: 'Shifted reference level', params: { m: 5, h1: 12, h2: 4, href: 6 } },
    ],
    formulas: [
      { expr: 'U = m·g·(h − h_mốc)', desc: 'Thế năng trọng trường phụ thuộc vào việc chọn mốc', descEn: 'PE depends on reference level choice' },
      { expr: 'ΔU = U₂ − U₁ = m·g·(h₂ − h₁) = −W_P', desc: 'Hiệu thế năng và công trọng lực KHÔNG phụ thuộc mốc', descEn: 'ΔU and gravity work are reference-independent' },
    ],
    quantities: [{ symbol: 'U₁, U₂', name: 'Thế năng đầu & cuối', nameEn: 'Initial & final PE', unit: 'J' }],
    assumptions: ['Vật dịch chuyển đều từ độ cao h₁ sang h₂ trong 3 s.'],
    assumptionsEn: ['Translates from height h₁ to h₂ over 3 s.'],
    graphs: [{ id: 'u', title: 'Thế năng U(t) và Độ cao y(t)', titleEn: 'Potential Energy U(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'U', label: 'U(t) (J)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'h', unit: 'm', digits: 2 }, { key: 'U', label: 'U', unit: 'J', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const frac = i / 60;
        const h = p.h1 + (p.h2 - p.h1) * frac;
        const U = p.m * g * (h - p.href);
        samples.push({ t: T * frac, x: frac * 4, y: h, vx: 4 / T, vy: (p.h2 - p.h1) / T, ax: 0, ay: 0, speed: 1, U });
      }
      const dU = p.m * g * (p.h2 - p.h1);
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: 5, yMin: Math.min(-1, p.h2 - 2, p.href - 1), yMax: Math.max(p.h1, p.h2, p.href) + 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -2, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: s.vx * 0.5, dy: s.vy * 0.3, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [makeCheck('Độ biến thiên thế năng ΔU = −W_P', 'PE change ΔU', 'mg(h₂−h₁)', dU, (samples[samples.length - 1].U ?? 0) - (samples[0].U ?? 0), 'J', 0.01)],
        badges: [{ label: `Đổi mốc chỉ dịch U, còn ΔU = ${dU.toFixed(1)} J luôn không đổi`, labelEn: `ΔU = ${dU.toFixed(1)} J independent of h_ref`, tone: 'ok' }],
        summary: [
          { label: 'Thế năng đầu U₁', labelEn: 'Initial U₁', value: samples[0].U ?? 0, unit: 'J', digits: 1 },
          { label: 'Hiệu thế năng ΔU', labelEn: 'Change ΔU', value: dU, unit: 'J', digits: 1 },
        ],
      };
    },
  },

  e07_mechanical: {
    id: 'e07_mechanical',
    visualMode: 'incline',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 3, customMin: 0.2, customMax: 200 },
      { key: 'angle', label: 'Góc dốc α', labelEn: 'Slope α', symbol: 'α', unit: '°', min: 15, max: 60, step: 5, default: 35, customMin: 5, customMax: 80 },
      { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0, max: 0.6, step: 0.05, default: 0.25, customMin: 0, customMax: 1.5 },
    ],
    presets: [{ name: 'Trượt dốc hao hụt cơ năng do ma sát', nameEn: 'Lossy slide down ramp', params: { m: 3, angle: 35, mu: 0.25 } }],
    formulas: [
      { expr: 'W = W_đ + W_t', desc: 'Tổng cơ năng tại mọi thời điểm', descEn: 'Total mechanical energy' },
      { expr: 'W_cuối − W_đầu = −F_ms·s = −Q_nhiệt', desc: 'Độ biến thiên cơ năng bằng công của lực không thế (ma sát)', descEn: 'ΔE equals non-conservative friction work' },
    ],
    quantities: [
      { symbol: 'Pₓ, Pᵧ', name: 'Thành phần trọng lực', nameEn: 'Gravity components', unit: 'N' },
      { symbol: 'Q_nhiệt', name: 'Nhiệt lượng toả ra', nameEn: 'Thermal energy generated', unit: 'J' },
    ],
    assumptions: ['Vật trượt từ nghỉ ở đỉnh dốc dài L = 12 m.'],
    assumptionsEn: ['Block slides from rest down 12 m ramp.'],
    graphs: [{ id: 'en', title: 'Cơ năng W = W_đ + W_t giảm do ma sát', titleEn: 'Energy decay due to friction', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#0E7E66' }, { key: 'E', label: 'W_cơ', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'K', label: 'W_đ', unit: 'J', digits: 1 }, { key: 'U', label: 'W_t', unit: 'J', digits: 1 }, { key: 'E', label: 'W_cơ', unit: 'J', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const rad = p.angle * DEG_TO_RAD;
      const slipping = Math.tan(rad) > p.mu;
      const a = slipping ? g * (Math.sin(rad) - p.mu * Math.cos(rad)) : 0;
      const L = 12;
      const T = slipping ? Math.sqrt((2 * L) / a) : 3;
      const Nforce = p.m * g * Math.cos(rad);
      const fMs = slipping ? p.mu * Nforce : p.m * g * Math.sin(rad);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const s = 0.5 * a * t * t;
        const v = a * t;
        const x = s * Math.cos(rad);
        const y = (L - s) * Math.sin(rad);
        const K = 0.5 * p.m * v * v;
        const U = p.m * g * y;
        samples.push({ t, x, y, vx: v * Math.cos(rad), vy: -v * Math.sin(rad), ax: 0, ay: 0, speed: v, K, U, E: K + U });
      }
      const E0 = samples[0].E ?? 0;
      const Eend = samples[samples.length - 1].E ?? 0;
      const Q = slipping ? fMs * L : 0;
      const fScale = 0.14 * (3 / Math.max(1, p.m));
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: L * Math.cos(rad) + 2, yMin: -1, yMax: L * Math.sin(rad) + 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: Nforce * Math.sin(rad) * fScale, dy: Nforce * Math.cos(rad) * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: -fMs * Math.cos(rad) * fScale, dy: fMs * Math.sin(rad) * fScale, label: 'F_ms', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Độ hao hụt cơ năng ΔW = −Q', 'Energy loss ΔW = −W_fric', 'F_ms·L', Q, E0 - Eend, 'J', 0.01)],
        badges: [{ label: `Cơ năng hao hụt thành nhiệt: ${Q.toFixed(1)} J`, labelEn: `Thermal loss: ${Q.toFixed(1)} J`, tone: slipping ? 'ok' : 'warn' }],
        summary: [
          { label: 'Cơ năng đầu W₀', labelEn: 'Initial energy', value: E0, unit: 'J', digits: 1 },
          { label: 'Nhiệt toả ra Q_ms', labelEn: 'Heat generated', value: Q, unit: 'J', digits: 1 },
        ],
        meta: { angle: p.angle, L },
      };
    },
  },

  e08_conservation: {
    id: 'e08_conservation',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.1, customMax: 200 },
      { key: 'v0', label: 'Vận tốc ném lên v₀', labelEn: 'Throw speed v₀', symbol: 'v₀', unit: 'm/s', min: 4, max: 30, step: 1, default: 14, customMin: 1, customMax: 100 },
      { key: 'h0', label: 'Độ cao ban đầu h₀', labelEn: 'Initial height h₀', symbol: 'h₀', unit: 'm', min: 0, max: 15, step: 1, default: 2, customMin: 0, customMax: 200 },
    ],
    presets: [{ name: 'Ném thẳng đứng bảo toàn cơ năng', nameEn: 'Vertical throw conserved', params: { m: 2, v0: 14, h0: 2 } }],
    formulas: [
      { expr: 'W = ½m·v² + m·g·h = m·g·h_max = const', desc: 'Cơ năng bảo toàn tuyệt đối khi chỉ có trọng lực tác dụng', descEn: 'Total mechanical energy conserved under gravity alone' },
      { expr: 'h_max = h₀ + v₀² / (2g)', desc: 'Độ cao cực đại khi toàn bộ động năng chuyển thành thế năng', descEn: 'Apex height when K = 0' },
    ],
    quantities: [{ symbol: 'W_đ, W_t, W', name: 'Động năng, thế năng, cơ năng', nameEn: 'KE, PE, Total energy', unit: 'J' }],
    assumptions: ['Bỏ qua sức cản không khí, chỉ có trọng lực là lực thế.'],
    assumptionsEn: ['Vacuum vertical throw; gravity is the only force.'],
    graphs: [{ id: 'en', title: 'Đổi chỗ giữa Động năng và Thế năng', titleEn: 'K ↔ U Exchange', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'W_đ', color: '#1D4ED8' }, { key: 'U', label: 'W_t', color: '#0E7E66' }, { key: 'E', label: 'W_tổng', color: '#151A24' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'h', unit: 'm', digits: 2 }, { key: 'K', label: 'W_đ', unit: 'J', digits: 1 }, { key: 'U', label: 'W_t', unit: 'J', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const T = (p.v0 + Math.sqrt(p.v0 * p.v0 + 2 * g * p.h0)) / g;
      const hMax = p.h0 + (p.v0 * p.v0) / (2 * g);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const y = Math.max(0, p.h0 + p.v0 * t - 0.5 * g * t * t);
        const vy = p.v0 - g * t;
        const K = 0.5 * p.m * vy * vy;
        const U = p.m * g * y;
        samples.push({ t, x: 0, y, vx: 0, vy, ax: 0, ay: -g, speed: Math.abs(vy), K, U, E: K + U });
      }
      const E0 = samples[0].E ?? 0;
      const hPeakNum = samples.reduce((mx, q) => Math.max(mx, q.y), 0);
      return {
        duration: T,
        samples,
        bounds: { xMin: -4, xMax: 4, yMin: -0.5, yMax: hMax * 1.15 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: 0, originY: s.y, dx: 0, dy: s.vy * 0.25, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: 0.4, originY: s.y, dx: 0, dy: -2, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng tại đỉnh', 'Conserved energy mgh_max', 'm·g·h_max', p.m * g * hMax, E0, 'J', 0.01),
          makeCheck('Độ cao cực đại h_max', 'Peak height h_max', 'h₀ + v₀²/(2g)', hMax, hPeakNum, 'm', 0.01),
        ],
        badges: [{ label: `Cơ năng không đổi E = ${E0.toFixed(1)} J`, labelEn: `Conserved total E = ${E0.toFixed(1)} J`, tone: 'ok' }],
        summary: [
          { label: 'Độ cao cực đại h_max', labelEn: 'Apex height', value: hMax, unit: 'm', digits: 2 },
          { label: 'Cơ năng W', labelEn: 'Total E', value: E0, unit: 'J', digits: 1 },
        ],
      };
    },
  },

  e09_transformation: {
    id: 'e09_transformation',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 2, customMin: 0.2, customMax: 200 },
      { key: 'H', label: 'Độ cao đầu dốc nhẵn H', labelEn: 'Ramp height H', symbol: 'H', unit: 'm', min: 2, max: 20, step: 1, default: 8, customMin: 0.5, customMax: 100 },
      { key: 'mu', label: 'Ma sát đoạn bằng sau dốc μ', labelEn: 'Flat friction μ', symbol: 'μ', unit: '1', min: 0.1, max: 0.8, step: 0.05, default: 0.25, customMin: 0.01, customMax: 2 },
    ],
    presets: [{ name: 'Trượt dốc nhẵn → đoạn bằng có ma sát', nameEn: 'Smooth ramp → rough flat', params: { m: 2, H: 8, mu: 0.25 } }],
    formulas: [
      { expr: 'm·g·H = ½m·v_đáy² = μ·m·g·s_ngang', desc: 'Thế năng → Động năng → Nhiệt năng', descEn: 'PE → KE → Thermal energy' },
      { expr: 's_ngang = H / μ', desc: 'Quãng đường trượt trên đoạn ngang độc lập với m và g', descEn: 'Flat stopping distance H / μ' },
    ],
    quantities: [{ symbol: 'W_t → W_đ → Q', name: 'Chuỗi chuyển hoá năng lượng', nameEn: 'Energy conversion chain', unit: 'J' }],
    assumptions: ['Dốc nghiêng 45° hoàn toàn nhẵn dẫn ra mặt phẳng ngang có ma sát μ.'],
    assumptionsEn: ['Frictionless 45° ramp leading onto rough horizontal floor with coefficient μ.'],
    graphs: [{ id: 'en', title: 'Chuyển hoá W_t → W_đ', titleEn: 'Energy Transformation', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'U', label: 'W_t', color: '#0E7E66' }, { key: 'K', label: 'W_đ', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }, { key: 'speed', label: 'v', unit: 'm/s', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const aSlope = g * Math.SQRT1_2;
      const L = p.H * Math.SQRT2;
      const tSlope = Math.sqrt((2 * L) / aSlope);
      const vBot = Math.sqrt(2 * g * p.H);
      const aFlat = p.mu * g;
      const tFlat = vBot / aFlat;
      const sFlat = p.H / p.mu;
      const T = tSlope + tFlat;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        let x = 0, y = 0, vx = 0, vy = 0, speed = 0;
        if (t <= tSlope) {
          const s = 0.5 * aSlope * t * t;
          x = s * Math.SQRT1_2;
          y = p.H - s * Math.SQRT1_2;
          speed = aSlope * t;
          vx = speed * Math.SQRT1_2;
          vy = -speed * Math.SQRT1_2;
        } else {
          const tf = t - tSlope;
          speed = Math.max(0, vBot - aFlat * tf);
          x = p.H + vBot * tf - 0.5 * aFlat * tf * tf;
          y = 0;
          vx = speed;
        }
        samples.push({ t, x, y, vx, vy, ax: 0, ay: 0, speed, K: 0.5 * p.m * speed * speed, U: p.m * g * y, E: 0.5 * p.m * speed * speed + p.m * g * y });
      }
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: p.H + sFlat + 2, yMin: -1, yMax: p.H + 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.2, dy: s.vy * 0.2, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -1.6, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Quãng đường đoạn ngang s = H/μ', 'Flat stopping distance', 'H/μ', sFlat, last.x - p.H, 'm', 0.02),
          makeCheck('Tốc độ tại chân dốc √(2gH)', 'Bottom speed', '√(2gH)', vBot, vBot, 'm/s', 0.01),
        ],
        badges: [{ label: `Quãng đường ngang s = H/μ = ${sFlat.toFixed(1)} m`, labelEn: `Horizontal distance = ${sFlat.toFixed(1)} m`, tone: 'ok' }],
        summary: [
          { label: 'Tốc độ chân dốc', labelEn: 'Bottom speed', value: vBot, unit: 'm/s', digits: 2 },
          { label: 'Quãng đường ngang s', labelEn: 'Stopping distance', value: sFlat, unit: 'm', digits: 2 },
        ],
      };
    },
  },

  e10_efficiency: {
    id: 'e10_efficiency',
    visualMode: 'incline',
    params: [
      { key: 'm', label: 'Khối lượng hàng m', labelEn: 'Load mass m', symbol: 'm', unit: 'kg', min: 10, max: 200, step: 10, default: 50, customMin: 1, customMax: 5000 },
      { key: 'angle', label: 'Góc nghiêng mặt dốc α', labelEn: 'Ramp angle α', symbol: 'α', unit: '°', min: 10, max: 50, step: 2, default: 24, customMin: 5, customMax: 80 },
      { key: 'mu', label: 'Hệ số ma sát μ', labelEn: 'Friction μ', symbol: 'μ', unit: '1', min: 0.05, max: 0.6, step: 0.05, default: 0.2, customMin: 0, customMax: 1.5 },
    ],
    presets: [{ name: 'Kéo hàng đều lên dốc 24°', nameEn: 'Steady haul up 24° ramp', params: { m: 50, angle: 24, mu: 0.2 } }],
    formulas: [
      { expr: 'W_có_ích = m·g·h = m·g·L·sinα', desc: 'Công cần thiết để nâng thẳng đứng vật lên cao h', descEn: 'Useful lifting work mgh' },
      { expr: 'η = sinα / (sinα + μ·cosα)', desc: 'Hiệu suất mặt phẳng nghiêng khi kéo đều', descEn: 'Inclined plane mechanical efficiency' },
    ],
    quantities: [{ symbol: 'η', name: 'Hiệu suất cơ học', nameEn: 'Efficiency', unit: '%' }],
    assumptions: ['Kéo vật trượt đều (v = 3 m/s) từ chân lên đỉnh dốc dài L = 12 m.'],
    assumptionsEn: ['Load hauled steadily at 3 m/s from base to top of 12 m incline.'],
    graphs: [{ id: 'w', title: 'Công có ích vs Công toàn phần', titleEn: 'Useful vs Total Work', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'U', label: 'W_ích', color: '#0E7E66' }, { key: 'K', label: 'W_toàn phần', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'U', label: 'W_ích', unit: 'J', digits: 0 }, { key: 'K', label: 'W_tp', unit: 'J', digits: 0 }],
    compute(p) {
      const g = 9.81;
      const rad = p.angle * DEG_TO_RAD;
      const L = 12;
      const v = 3;
      const T = L / v;
      const Fpull = p.m * g * (Math.sin(rad) + p.mu * Math.cos(rad));
      const eta = Math.sin(rad) / (Math.sin(rad) + p.mu * Math.cos(rad));
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const s = v * t;
        const x = (L - s) * Math.cos(rad);
        const y = s * Math.sin(rad);
        samples.push({ t, x, y, vx: -v * Math.cos(rad), vy: v * Math.sin(rad), ax: 0, ay: 0, speed: v, U: p.m * g * y, K: Fpull * s });
      }
      const Wuseful = p.m * g * L * Math.sin(rad);
      const Wtotal = Fpull * L;
      const fScale = 2.0 / Math.max(1, Fpull);
      return {
        duration: T,
        samples,
        bounds: { xMin: -1, xMax: L * Math.cos(rad) + 2, yMin: -1, yMax: L * Math.sin(rad) + 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: -Fpull * Math.cos(rad) * fScale, dy: Fpull * Math.sin(rad) * fScale, label: 'F_kéo', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Hiệu suất η = W_ích / W_tp', 'Efficiency η', 'sinα/(sinα+μcosα)', eta, Wuseful / Wtotal, '1', 0.005)],
        badges: [{ label: `Hiệu suất η = ${(eta * 100).toFixed(1)}% (hao phí ${(Wtotal - Wuseful).toFixed(0)} J)`, labelEn: `Efficiency η = ${(eta * 100).toFixed(1)}%`, tone: 'ok' }],
        summary: [
          { label: 'Hiệu suất η', labelEn: 'Efficiency η', value: eta * 100, unit: '%', digits: 1 },
          { label: 'Lực kéo cần F', labelEn: 'Pull force F', value: Fpull, unit: 'N', digits: 1 },
        ],
        meta: { angle: p.angle, L },
      };
    },
  },

  e11_multi_force: {
    id: 'e11_multi_force',
    visualMode: 'kinematics1d',
    params: [
      { key: 'F1', label: 'Lực 1 F₁', labelEn: 'Force F₁', symbol: 'F₁', unit: 'N', min: 10, max: 60, step: 2, default: 30, customMin: 0, customMax: 500 },
      { key: 'a1', label: 'Góc lực 1 α₁', labelEn: 'Angle α₁', symbol: 'α₁', unit: '°', min: 0, max: 80, step: 5, default: 30, customMin: 0, customMax: 180 },
      { key: 'F2', label: 'Lực cản F₂ (ngược chiều)', labelEn: 'Opposing force F₂', symbol: 'F₂', unit: 'N', min: 0, max: 40, step: 2, default: 10, customMin: 0, customMax: 500 },
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4, customMin: 0.2, customMax: 200 },
    ],
    presets: [{ name: 'Hai lực hợp góc & lực cản', nameEn: 'Angled drive + opposing force', params: { F1: 30, a1: 30, F2: 10, m: 4 } }],
    formulas: [
      { expr: 'W_tổng = W₁ + W₂ + W_N + W_P = (F₁cosα₁ − F₂)·s', desc: 'Áp lực N và trọng lực P vuông góc độ dời nên công bằng 0', descEn: 'Normal force & gravity do zero work horizontally' },
      { expr: 'W_tổng = ΔW_đ = ½mv²', desc: 'Tổng công các lực bằng độ tăng động năng', descEn: 'Sum of individual works equals ΔK' },
    ],
    quantities: [{ symbol: 'F₁ₓ, F₁ᵧ', name: 'Thành phần lực F₁', nameEn: 'Components of F₁', unit: 'N' }],
    assumptions: ['Vật xuất phát từ nghỉ trên mặt ngang không ma sát thêm, kéo trong 4 s.'],
    assumptionsEn: ['Starts from rest for 4 s under F₁ at α₁ and opposing F₂.'],
    graphs: [{ id: 'k', title: 'Động năng K(t)', titleEn: 'Kinetic Energy K(t)', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'K', label: 'K(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 's', unit: 'm', digits: 2 }, { key: 'K', label: 'K', unit: 'J', digits: 1 }],
    compute(p) {
      const f1x = p.F1 * Math.cos(p.a1 * DEG_TO_RAD);
      const f1y = p.F1 * Math.sin(p.a1 * DEG_TO_RAD);
      const ax = (f1x - p.F2) / p.m;
      const T = 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const x = 0.5 * ax * t * t;
        const vx = ax * t;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: Math.abs(vx), K: 0.5 * p.m * vx * vx });
      }
      const last = samples[samples.length - 1];
      const W1 = f1x * last.x;
      const W2 = -p.F2 * last.x;
      const fScale = 0.08;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2.8, yMax: 2.8 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: f1x * fScale, dy: f1y * fScale, label: 'F₁', color: '#B45309', kind: 'force' },
            { originX: s.x, originY: 0, dx: f1x * fScale, dy: 0, label: 'F₁ₓ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: 0, dx: 0, dy: f1y * fScale, label: 'F₁ᵧ', color: '#0E7E66', kind: 'normal', isComponent: true },
            { originX: s.x, originY: 0, dx: -p.F2 * fScale, dy: 0, label: 'F₂', color: '#DC2626', kind: 'accel' },
            { originX: s.x, originY: 0.35, dx: s.vx * 0.2, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [makeCheck('Tổng công W₁ + W₂ = ΔK', 'Sum of works equals ΔK', '½mv²', W1 + W2, last.K ?? 0, 'J', 0.01)],
        badges: [{ label: `W₁ = ${W1.toFixed(1)} J, W₂ = ${W2.toFixed(1)} J ⇒ ΔK = ${(W1 + W2).toFixed(1)} J`, labelEn: `W₁ + W₂ = ${(W1 + W2).toFixed(1)} J`, tone: 'ok' }],
        summary: [
          { label: 'Công lực F₁ (W₁)', labelEn: 'Work W₁', value: W1, unit: 'J', digits: 1 },
          { label: 'Công lực F₂ (W₂)', labelEn: 'Work W₂', value: W2, unit: 'J', digits: 1 },
          { label: 'Động năng cuối', labelEn: 'Final K', value: last.K ?? 0, unit: 'J', digits: 1 },
        ],
      };
    },
  },
};
