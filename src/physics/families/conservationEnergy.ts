import { computeBounds, makeCheck } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const CONSERVATION_ENERGY_MODELS: Record<string, SimDefinition> = {
  collision: {
    id: 'collision',
    visualMode: 'collision',
    params: [
      { key: 'm1', label: 'Khối lượng m₁', labelEn: 'Mass m₁', symbol: 'm₁', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2 },
      { key: 'v1', label: 'Vận tốc đầu v₁', labelEn: 'Initial v₁', symbol: 'v₁', unit: 'm/s', min: 1, max: 12, step: 0.5, default: 6 },
      { key: 'm2', label: 'Khối lượng m₂', labelEn: 'Mass m₂', symbol: 'm₂', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 4 },
      { key: 'v2', label: 'Vận tốc đầu v₂', labelEn: 'Initial v₂', symbol: 'v₂', unit: 'm/s', min: -10, max: 5, step: 0.5, default: -2 },
      { key: 'e', label: 'Hệ số phục hồi e', labelEn: 'Restitution e', symbol: 'e', unit: '1', min: 0, max: 1, step: 0.05, default: 1 },
    ],
    presets: [
      { name: 'Va chạm đàn hồi (e = 1)', nameEn: 'Elastic (e = 1)', params: { m1: 2, v1: 6, m2: 4, v2: -2, e: 1 } },
      { name: 'Va chạm mềm dính nhau (e = 0)', nameEn: 'Perfectly inelastic (e = 0)', params: { m1: 2, v1: 6, m2: 4, v2: 0, e: 0 } },
      { name: 'Hai vật bằng nhau (đổi vận tốc)', nameEn: 'Equal mass swap', params: { m1: 3, v1: 5, m2: 3, v2: -1, e: 1 } },
    ],
    formulas: [
      { expr: 'm₁v₁ + m₂v₂ = m₁v₁\' + m₂v₂\'', desc: 'Bảo toàn tổng động lượng hệ kín', descEn: 'Conservation of linear momentum' },
      { expr: 'v₂\' − v₁\' = −e · (v₂ − v₁)', desc: 'Hệ số phục hồi Newton', descEn: 'Newton restitution relation' },
    ],
    assumptions: ['Hệ hai vật cô lập theo phương ngang, va chạm xuyên tâm tức thời tại t_va_chạm.'],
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
      const v1p = (p.m1 * p.v1 + p.m2 * p.v2 + p.m2 * p.e * (p.v2 - p.v1)) / (p.m1 + p.m2);
      const v2p = (p.m1 * p.v1 + p.m2 * p.v2 + p.m1 * p.e * (p.v1 - p.v2)) / (p.m1 + p.m2);
      const x10 = -6;
      const x20 = 4;
      const vRel = Math.max(0.5, p.v1 - p.v2);
      const tHit = (x20 - x10) / vRel;
      const T = tHit + 2.2;
      const xHit = x10 + p.v1 * tHit;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const post = t >= tHit;
        const x1 = post ? xHit + v1p * (t - tHit) : x10 + p.v1 * t;
        const x2 = post ? xHit + v2p * (t - tHit) : x20 + p.v2 * t;
        const vx1 = post ? v1p : p.v1;
        const vx2 = post ? v2p : p.v2;
        const K = 0.5 * p.m1 * vx1 * vx1 + 0.5 * p.m2 * vx2 * vx2;
        samples.push({ t, x: x1, y: 0, vx: vx1, vy: 0, ax: 0, ay: 0, speed: Math.abs(vx1), x2, y2: 0, vx2, K });
      }
      const pBefore = p.m1 * p.v1 + p.m2 * p.v2;
      const pAfter = p.m1 * v1p + p.m2 * v2p;
      const Kbefore = 0.5 * p.m1 * p.v1 * p.v1 + 0.5 * p.m2 * p.v2 * p.v2;
      const Kafter = 0.5 * p.m1 * v1p * v1p + 0.5 * p.m2 * v2p * v2p;
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: 0.4, dx: s.vx2 ?? 0, dy: 0, label: 'v₂', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn động lượng tổng p', 'Total momentum conserved', 'm₁v₁ + m₂v₂', pBefore, pAfter, 'kg·m/s', 0.005),
          makeCheck('Độ hụt động năng ΔK', 'Kinetic energy after impact', 'K_sau / K_trước', p.e === 1 ? Kbefore : Kafter, Kafter, 'J', 0.01),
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
      { key: 'F', label: 'Lực tác dụng F', labelEn: 'Applied force F', symbol: 'F', unit: 'N', min: 2, max: 50, step: 1, default: 20 },
      { key: 'angle', label: 'Góc hợp với độ dời', labelEn: 'Force angle α', symbol: 'α', unit: '°', min: 0, max: 180, step: 5, default: 30 },
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 15, step: 0.5, default: 4 },
      { key: 'T', label: 'Thời gian kéo', labelEn: 'Duration T', symbol: 'T', unit: 's', min: 1, max: 8, step: 0.5, default: 4 },
    ],
    presets: [
      { name: 'Kéo xiên 30° (công dương)', nameEn: 'Pull at 30°', params: { F: 20, angle: 30, m: 4, T: 4 } },
      { name: 'Vuông góc 90° (công = 0)', nameEn: 'Perpendicular 90°', params: { F: 20, angle: 90, m: 4, T: 4 } },
    ],
    formulas: [
      { expr: 'W = F · s · cosα', desc: 'Công cơ học phụ thuộc góc α giữa lực và độ dời', descEn: 'Mechanical work W = F·s·cosα' },
      { expr: 'W = ΔW_đ = ½mv² − ½mv₀²', desc: 'Định lý động năng', descEn: 'Work–energy theorem' },
    ],
    assumptions: ['Vật xuất phát từ nghỉ trên mặt ngang không ma sát, Fcosα là thành phần sinh công.'],
    assumptionsEn: ['Starts from rest on frictionless track; Fcosα drives horizontal acceleration.'],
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
      const fx = p.F * Math.cos((p.angle * Math.PI) / 180);
      const ax = fx / p.m;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (p.T * i) / 80;
        const x = 0.5 * ax * t * t;
        const vx = ax * t;
        const K = 0.5 * p.m * vx * vx;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: Math.abs(vx), K });
      }
      const last = samples[samples.length - 1];
      const W = fx * last.x;
      return {
        duration: p.T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0, dx: (p.F * Math.cos((p.angle * Math.PI) / 180)) * 0.15, dy: (p.F * Math.sin((p.angle * Math.PI) / 180)) * 0.15, label: 'F', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Định lý động năng W = ΔW_đ', 'Work-energy theorem', 'F·s·cosα = ½mv²', W, last.K ?? 0, 'J', 0.01)],
        badges: [{ label: Math.abs(W) < 1e-3 ? 'Công bằng 0 (lực vuông góc)' : W > 0 ? 'Công phát động (W > 0)' : 'Công cản (W < 0)', labelEn: Math.abs(W) < 1e-3 ? 'Zero work (orthogonal)' : W > 0 ? 'Positive work' : 'Negative work', tone: 'ok' }],
        summary: [
          { label: 'Công W', labelEn: 'Work W', value: W, unit: 'J', digits: 2 },
          { label: 'Động năng cuối', labelEn: 'Final K', value: last.K ?? 0, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  impulse: {
    id: 'impulse',
    visualMode: 'kinematics1d',
    params: [
      { key: 'm', label: 'Khối lượng vật', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2 },
      { key: 'Fmax', label: 'Lực cực đại F_max', labelEn: 'Peak force', symbol: 'F_max', unit: 'N', min: 10, max: 100, step: 5, default: 40 },
      { key: 'dt', label: 'Thời gian tác dụng Δt', labelEn: 'Pulse duration', symbol: 'Δt', unit: 's', min: 0.2, max: 3, step: 0.1, default: 1.2 },
    ],
    presets: [{ name: 'Xung lực tam giác', nameEn: 'Triangular pulse', params: { m: 2, Fmax: 40, dt: 1.2 } }],
    formulas: [{ expr: 'J = ∫ F(t) dt = ½ F_max · Δt = m · Δv', desc: 'Diện tích dưới đường F–t chính là độ biến thiên động lượng', descEn: 'Area under F–t curve equals Δp' }],
    assumptions: ['Xung lực dạng tam giác đối xứng tác dụng lên vật đứng yên ban đầu.'],
    assumptionsEn: ['Symmetric triangular force pulse applied to object initially at rest.'],
    graphs: [{ id: 'v', title: 'Động lượng p(t) = mv(t)', titleEn: 'Momentum p(t)', xKey: 't', xLabel: 't (s)', yUnit: 'kg·m/s', lines: [{ key: 'K', label: 'p(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'ax', label: 'a', unit: 'm/s²', digits: 2 }],
    compute(p) {
      const T = p.dt + 1;
      const N = 100;
      const samples: SimSample[] = [];
      let vx = 0;
      let x = 0;
      const dt = T / N;
      for (let i = 0; i <= N; i++) {
        const t = i * dt;
        const F = t <= p.dt / 2 ? (p.Fmax * 2 * t) / p.dt : t <= p.dt ? p.Fmax * (2 - (2 * t) / p.dt) : 0;
        const ax = F / p.m;
        samples.push({ t, x, y: 0, vx, vy: 0, ax, ay: 0, speed: vx, K: p.m * vx });
        vx += ax * dt;
        x += vx * dt;
      }
      const J = 0.5 * p.Fmax * p.dt;
      const last = samples[samples.length - 1];
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: s.ax, dy: 0, label: 'F/m', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Định lý xung lượng J = Δp', 'Impulse-momentum theorem', '½F_max Δt = m·v_cuối', J, p.m * last.vx, 'N·s', 0.03)],
        badges: [{ label: `Xung lượng J = ${J.toFixed(2)} N·s`, labelEn: `Impulse J = ${J.toFixed(2)} N·s`, tone: 'ok' }],
        summary: [
          { label: 'Xung lượng J', labelEn: 'Impulse J', value: J, unit: 'N·s', digits: 2 },
          { label: 'Vận tốc cuối v', labelEn: 'Final speed v', value: last.vx, unit: 'm/s', digits: 2 },
        ],
      };
    },
  },
};

const COLLISION_VARIANTS = [
  'oblique_collision',
  'incline_bounce',
  'm01_momentum',
  'm04_conservation',
  'm05_elastic',
  'm06_inelastic',
  'm07_perfectly_inelastic',
  'm08_center_of_mass',
  'm09_multi_body',
  'm10_recoil',
];

for (const id of COLLISION_VARIANTS) {
  const def = { ...CONSERVATION_ENERGY_MODELS.collision, id };
  if (id === 'm07_perfectly_inelastic') {
    def.params = def.params.map((pm) => (pm.key === 'e' ? { ...pm, default: 0 } : pm));
  } else if (id === 'm06_inelastic') {
    def.params = def.params.map((pm) => (pm.key === 'e' ? { ...pm, default: 0.5 } : pm));
  } else if (id === 'm10_recoil') {
    def.params = def.params.map((pm) => (pm.key === 'v1' ? { ...pm, default: 0 } : pm.key === 'v2' ? { ...pm, default: 0 } : pm));
  }
  CONSERVATION_ENERGY_MODELS[id] = def;
}

const WORK_VARIANTS = [
  'e01_work',
  'e02_work_force',
  'e03_work_angle',
  'e04_power',
  'e05_kinetic',
  'e06_potential',
  'e07_mechanical',
  'e08_conservation',
  'e09_transformation',
  'e10_efficiency',
  'e11_multi_force',
];

for (const id of WORK_VARIANTS) {
  CONSERVATION_ENERGY_MODELS[id] = { ...CONSERVATION_ENERGY_MODELS.work_energy, id };
}

CONSERVATION_ENERGY_MODELS.m02_impulse = { ...CONSERVATION_ENERGY_MODELS.impulse, id: 'm02_impulse' };
CONSERVATION_ENERGY_MODELS.m03_impulse_theorem = { ...CONSERVATION_ENERGY_MODELS.impulse, id: 'm03_impulse_theorem' };
