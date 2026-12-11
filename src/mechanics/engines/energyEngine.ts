import { rk4Step } from '../../physics/solvers';
import type { VectorArrow } from '../../physics/types';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

export const ENERGY_TRACK_CURVATURE = 0.085; // h(x) = c * x^2

export function computeEnergyLab(params: Record<string, number>): MechanicsOutput {
  const m = Math.max(0.2, Number(params.m ?? 2.0));
  const h0 = Math.max(0.2, Math.min(8.0, Number(params.h0 ?? 3.6)));
  const v0 = Math.max(-10, Math.min(10, Number(params.v0 ?? 0)));
  const g = Math.max(0.5, Number(params.g ?? 9.81));
  const mu = Math.max(0, Math.min(0.45, Number(params.mu ?? 0.04)));

  const c = ENERGY_TRACK_CURVATURE;
  const xStart = -Math.sqrt(h0 / c);
  const slopeStart = 2 * c * xStart; // negative on left wall
  // Launch down-slope along tangent if v0 >= 0
  const vxDot0 = v0 / Math.sqrt(1 + slopeStart * slopeStart);

  const E0 = m * g * h0 + 0.5 * m * v0 * v0;
  const maxReachX = Math.max(6.5, Math.sqrt((E0 / (m * g)) / c) * 1.15);
  const duration = 8.0;
  const totalSampleFrames = 180;
  const subSteps = 10;
  const dtFrame = duration / totalSampleFrames;
  const dtSub = dtFrame / subSteps;

  // Generalized state [x, xDot, Q_loss]
  // Exact Lagrangian equation on h(x) = c x^2 with Coulomb friction mu * N:
  // (1 + h'^2) x'' + h' h'' x'^2 = -g h' - mu * sign(x') * (g + h'' x'^2)
  const deriv = (_t: number, st: number[]): number[] => {
    const [x, xd] = st;
    const hp = 2 * c * x;
    const hpp = 2 * c;
    const metric = 1 + hp * hp;
    const normalTerm = Math.max(0, g + hpp * xd * xd);
    const dir = Math.abs(xd) < 1e-4 ? 0 : xd > 0 ? 1 : -1;
    const xdd = (-g * hp - hp * hpp * xd * xd - mu * dir * normalTerm) / metric;
    const qDot = mu * m * Math.abs(xd) * normalTerm;
    return [xd, xdd, qDot];
  };

  let state = [xStart, vxDot0, 0];
  let curT = 0;
  const frames: MechanicsFrame[] = [];

  const pushSample = (tVal: number, st: number[]) => {
    const [x, xd, q] = st;
    const y = c * x * x;
    const hp = 2 * c * x;
    const hpp = 2 * c;
    const vy = hp * xd;
    const speed = Math.hypot(xd, vy);
    const metric = 1 + hp * hp;
    const normalTerm = Math.max(0, g + hpp * xd * xd);
    const dir = Math.abs(xd) < 1e-4 ? 0 : xd > 0 ? 1 : -1;
    const xdd = (-g * hp - hp * hpp * xd * xd - mu * dir * normalTerm) / metric;
    const ay = hpp * xd * xd + hp * xdd;

    const K = 0.5 * m * speed * speed;
    const U = m * g * y;
    const slopeAngleDeg = (Math.atan(hp) * 180) / Math.PI;

    frames.push({
      t: tVal,
      x,
      y,
      vx: xd,
      vy,
      ax: xdd,
      ay,
      speed,
      K,
      U,
      E: K + U,
      elevation: y,
      Q_loss: Math.max(0, q),
      slopeAngleDeg,
      regime: Math.abs(xd) < 1e-3 && Math.abs(hp) <= mu ? 'static' : 'kinetic',
      extra: {
        Q_loss: Math.max(0, q),
      },
    });
  };

  pushSample(0, state);
  for (let i = 1; i <= totalSampleFrames; i++) {
    for (let s = 0; s < subSteps; s++) {
      state = rk4Step(curT, state, dtSub, deriv);
      // Stick check at near-zero speed on shallow section
      const hp = 2 * c * state[0];
      if (Math.abs(state[1]) < 1.5e-3 && Math.abs(hp) <= mu) {
        state[1] = 0;
      }
      curT += dtSub;
    }
    pushSample(curT, state);
  }

  let peakSpeed = 0;
  for (const f of frames) {
    if (f.speed > peakSpeed) peakSpeed = f.speed;
  }
  const last = frames[frames.length - 1] ?? frames[0];
  const hMaxBound = Math.max(4.5, (E0 / (m * g)) * 1.18, c * maxReachX * maxReachX * 0.9);

  const vectorsAt = (idx: number): VectorArrow[] => {
    const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
    if (!f) return [];
    const hp = 2 * c * f.x;
    const denom = Math.sqrt(1 + hp * hp);
    const nx = -hp / denom;
    const ny = 1 / denom;
    const normalMag = (m * (g + 2 * c * f.vx * f.vx)) / denom;
    return [
      {
        originX: f.x,
        originY: f.y,
        dx: f.vx,
        dy: f.vy,
        label: 'v',
        color: '#1D4ED8',
        kind: 'velocity',
      },
      {
        originX: f.x,
        originY: f.y,
        dx: nx * normalMag * 0.14,
        dy: ny * normalMag * 0.14,
        label: 'N',
        color: '#0E7E66',
        kind: 'normal',
      },
      {
        originX: f.x,
        originY: f.y,
        dx: 0,
        dy: -m * g * 0.14,
        label: 'P',
        color: '#DC2626',
        kind: 'accel',
      },
    ];
  };

  return {
    labId: 'energy',
    duration,
    frames,
    bounds: { xMin: -maxReachX, xMax: maxReachX, yMin: -0.6, yMax: hMaxBound },
    vectorsAt,
    summary: [
      { label: 'Tổng năng lượng E₀', labelEn: 'Initial Energy E₀', value: E0, unit: 'J', digits: 2 },
      { label: 'Tốc độ cực đại v_max', labelEn: 'Peak Speed v_max', value: peakSpeed, unit: 'm/s', digits: 2 },
      { label: 'Nhiệt ma sát Q_loss', labelEn: 'Friction Heat Q', value: last.Q_loss, unit: 'J', digits: 2 },
      { label: 'Cơ năng còn lại E', labelEn: 'Mechanical E(T)', value: last.E ?? 0, unit: 'J', digits: 2 },
    ],
    badges: [
      {
        label: mu <= 1e-6 ? 'Bảo toàn cơ năng K + U = E₀' : `Tiêu hao ma sát μ = ${mu.toFixed(2)}`,
        labelEn: mu <= 1e-6 ? 'Mechanical Energy Conserved' : `Dissipative Friction μ = ${mu.toFixed(2)}`,
        tone: mu > 1e-6 ? 'warn' : 'ok',
      },
    ],
    meta: {
      c,
      m,
      h0,
      v0,
      g,
      mu,
      E0,
    },
  };
}

export const ENERGY_LAB_DEF: MechanicsLabDefinition = {
  id: 'energy',
  index: '04',
  titleVi: 'Energy Lab (Máng trượt bảo toàn & tiêu hao)',
  titleEn: 'Energy Lab',
  subtitleVi: 'Chuyển hóa liên tục K ↔ U và công ma sát biến thành nhiệt Q_loss',
  subtitleEn: 'Continuous K ↔ U energy conversion and thermal friction dissipation',
  accent: '#1D4ED8',
  params: [
    { key: 'h0', label: 'Độ cao thả ban đầu', labelEn: 'Release Height', symbol: 'h₀', unit: 'm', min: 0.5, max: 7.0, step: 0.2, default: 3.6, customMin: 0.2, customMax: 20 },
    { key: 'v0', label: 'Tốc độ đẩy ban đầu', labelEn: 'Initial Speed', symbol: 'v₀', unit: 'm/s', min: 0, max: 8, step: 0.2, default: 0, customMin: -15, customMax: 15 },
    { key: 'm', label: 'Khối lượng xe trượt', labelEn: 'Skater Mass', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.2, default: 2.0, customMin: 0.2, customMax: 100 },
    { key: 'mu', label: 'Hệ số ma sát máng', labelEn: 'Track Friction', symbol: 'μ', unit: '', min: 0, max: 0.35, step: 0.01, default: 0.04, customMin: 0, customMax: 0.6 },
    { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 25, step: 0.05, default: 9.81, customMin: 0.5, customMax: 50 },
  ],
  presets: [
    { name: 'Máng nhẵn lý tưởng (μ = 0)', nameEn: 'Frictionless Track (μ = 0)', params: { h0: 3.6, v0: 0, m: 2.0, mu: 0, g: 9.81 } },
    { name: 'Máng có ma sát vừa (μ = 0.06)', nameEn: 'Damped Track (μ = 0.06)', params: { h0: 4.0, v0: 1.5, m: 2.0, mu: 0.06, g: 9.81 } },
    { name: 'Dừng nhanh ma sát lớn (μ = 0.20)', nameEn: 'High Friction (μ = 0.20)', params: { h0: 4.0, v0: 0, m: 2.5, mu: 0.20, g: 9.81 } },
  ],
  formulas: [
    { expr: 'E_total = K + U + Q_loss = ½mv² + mgh + ∫f_k·ds = const', desc: 'Bảo toàn năng lượng toàn phần trên mọi điểm của máng cong y = cx².', descEn: 'Total energy invariance across curved track profile y = cx².' },
    { expr: 'N = m(g·cosα + v²/R)', desc: 'Phản lực pháp tuyến gồm thành phần trọng lực và gia tốc hướng tâm.', descEn: 'Normal force includes centripetal curvature reaction.' },
  ],
  quantities: [
    { symbol: 'K', name: 'Động năng ½mv²', nameEn: 'Kinetic energy', unit: 'J' },
    { symbol: 'U', name: 'Thế năng trọng trường mgh', nameEn: 'Potential energy', unit: 'J' },
    { symbol: 'Q_loss', name: 'Nhiệt lượng ma sát', nameEn: 'Dissipated heat', unit: 'J' },
    { symbol: 'μ', name: 'Hệ số ma sát trượt', nameEn: 'Kinetic friction coeff', unit: '—' },
  ],
  assumptionsVi: [
    'Máng trượt dạng parabol trơn y(x) = 0.085·x²; vật luôn bám máng.',
    'Lực ma sát trượt f_k = μ·N tỉ lệ với phản lực pháp tuyến tức thời.',
  ],
  assumptionsEn: [
    'Smooth parabolic track y(x) = 0.085·x² maintaining continuous surface contact.',
    'Kinetic friction f_k = μ·N opposes tangential velocity.',
  ],
  graphs: [
    {
      id: 'en_curves',
      title: 'Biến thiên K, U & Nhiệt ma sát Q',
      titleEn: 'Energy Exchange K, U & Q_loss',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'J',
      lines: [
        { key: 'K', label: 'K (J)', color: '#1D4ED8' },
        { key: 'U', label: 'U (J)', color: '#0E7E66' },
        { key: 'Q_loss', label: 'Q_loss (J)', color: '#B45309' },
      ],
    },
    {
      id: 'en_speed',
      title: 'Tốc độ |v(t)|',
      titleEn: 'Speed |v(t)|',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'm/s',
      lines: [{ key: 'speed', label: '|v| (m/s)', color: '#1D4ED8' }],
    },
  ],
  tableCols: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'x', label: 'x', unit: 'm', digits: 2 },
    { key: 'y', label: 'h', unit: 'm', digits: 2 },
    { key: 'K', label: 'K', unit: 'J', digits: 2 },
    { key: 'U', label: 'U', unit: 'J', digits: 2 },
    { key: 'Q_loss', label: 'Q', unit: 'J', digits: 2 },
  ],
  compute: computeEnergyLab,
};
