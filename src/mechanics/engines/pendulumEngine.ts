import { DEG_TO_RAD, rk4Step } from '../../physics/solvers';
import type { VectorArrow } from '../../physics/types';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

/** Exact nonlinear period T = T0 * (2/pi) * K(sin(theta0/2)) via Arithmetic-Geometric Mean */
export function computeExactPendulumPeriod(L: number, g: number, theta0Rad: number): number {
  const t0 = 2 * Math.PI * Math.sqrt(L / g);
  const absTheta = Math.min(Math.PI - 1e-4, Math.abs(theta0Rad));
  if (absTheta < 1e-6) return t0;
  let a = 1.0;
  let b = Math.cos(absTheta * 0.5);
  for (let i = 0; i < 12; i++) {
    const nextA = 0.5 * (a + b);
    const nextB = Math.sqrt(a * b);
    a = nextA;
    b = nextB;
    if (Math.abs(a - b) < 1e-12) break;
  }
  return t0 / a;
}

export function computePendulumLab(params: Record<string, number>): MechanicsOutput {
  const L = Math.max(0.3, Number(params.L ?? 2.2));
  const m = Math.max(0.1, Number(params.m ?? 1.5));
  const theta0Deg = Math.max(-165, Math.min(165, Number(params.theta0 ?? 45)));
  const g = Math.max(0.5, Number(params.g ?? 9.81));
  const damping = Math.max(0, Number(params.damping ?? 0.04));

  const theta0Rad = theta0Deg * DEG_TO_RAD;
  const T0 = 2 * Math.PI * Math.sqrt(L / g);
  const TExact = computeExactPendulumPeriod(L, g, theta0Rad);
  const duration = Math.max(4, Math.min(20, TExact * 2.5));

  const subStepsPerFrame = 8;
  const totalSampleFrames = 180;
  const dtFrame = duration / totalSampleFrames;
  const dtSub = dtFrame / subStepsPerFrame;
  const E0 = m * g * L * (1 - Math.cos(theta0Rad));

  const deriv = (_t: number, yVec: number[]): number[] => {
    const [theta, omega] = yVec;
    return [omega, -(g / L) * Math.sin(theta) - (damping / m) * omega];
  };

  const frames: MechanicsFrame[] = [];
  let state = [theta0Rad, 0];
  let curT = 0;

  const pushState = (tVal: number, st: number[]) => {
    const [th, om] = st;
    const x = L * Math.sin(th);
    const y = -L * Math.cos(th);
    const elevation = L * (1 - Math.cos(th));
    const vTan = L * om;
    const vx = L * om * Math.cos(th);
    const vy = L * om * Math.sin(th);
    const alphaTan = -(g / L) * Math.sin(th) - (damping / m) * om;
    const aCent = L * om * om;
    const ax = L * alphaTan * Math.cos(th) - aCent * Math.sin(th);
    const ay = L * alphaTan * Math.sin(th) + aCent * Math.cos(th);
    const K = 0.5 * m * vTan * vTan;
    const U = m * g * elevation;
    const Q_loss = Math.max(0, E0 - (K + U));

    frames.push({
      t: tVal,
      x,
      y,
      vx,
      vy,
      ax,
      ay,
      speed: Math.abs(vTan),
      K,
      U,
      E: K + U,
      elevation,
      Q_loss,
      thetaRad: th,
      omega: om,
      regime: 'swing',
      extra: { thetaDeg: th / DEG_TO_RAD, omega: om, Q_loss },
    });
  };

  pushState(0, state);
  for (let i = 1; i <= totalSampleFrames; i++) {
    for (let s = 0; s < subStepsPerFrame; s++) {
      state = rk4Step(curT, state, dtSub, deriv);
      curT += dtSub;
    }
    pushState(curT, state);
  }

  const maxSpan = L * 1.24;

  const vectorsAt = (idx: number): VectorArrow[] => {
    const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
    if (!f) return [];
    const th = f.thetaRad ?? 0;
    const om = f.omega ?? 0;
    const tensionMag = m * g * Math.cos(th) + m * L * om * om;
    const tx = -tensionMag * Math.sin(th) * 0.12;
    const ty = tensionMag * Math.cos(th) * 0.12;
    const gx = 0;
    const gy = -m * g * 0.12;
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
        dx: tx,
        dy: ty,
        label: 'T',
        color: '#0E7E66',
        kind: 'normal',
      },
      {
        originX: f.x,
        originY: f.y,
        dx: gx,
        dy: gy,
        label: 'P',
        color: '#DC2626',
        kind: 'accel',
      },
    ];
  };

  return {
    labId: 'pendulum',
    duration,
    frames,
    bounds: { xMin: -maxSpan, xMax: maxSpan, yMin: -L * 1.28, yMax: L * 0.35 },
    vectorsAt,
    summary: [
      { label: 'Chu kỳ chính xác T', labelEn: 'Exact Period T', value: TExact, unit: 's', digits: 3 },
      { label: 'Chu kỳ góc nhỏ T₀', labelEn: 'Small-Angle T₀', value: T0, unit: 's', digits: 3 },
      { label: 'Độ cao cực đại h', labelEn: 'Max Height h', value: L * (1 - Math.cos(theta0Rad)), unit: 'm', digits: 3 },
      { label: 'Cơ năng ban đầu E₀', labelEn: 'Initial Energy E₀', value: E0, unit: 'J', digits: 2 },
    ],
    badges: [
      {
        label: Math.abs(theta0Deg) > 15 ? 'Chế độ phi tuyến góc lớn' : 'Xấp xỉ điều hoà góc nhỏ',
        labelEn: Math.abs(theta0Deg) > 15 ? 'Nonlinear Large-Angle ODE' : 'Small-Angle Harmonic Regime',
        tone: Math.abs(theta0Deg) > 15 ? 'warn' : 'ok',
      },
    ],
    meta: {
      L,
      m,
      g,
      theta0Deg,
      damping,
      T0,
      TExact,
      E0,
    },
  };
}

export const PENDULUM_LAB_DEF: MechanicsLabDefinition = {
  id: 'pendulum',
  index: '03',
  titleVi: 'Pendulum Lab (Con lắc đơn phi tuyến)',
  titleEn: 'Pendulum Lab',
  subtitleVi: 'Tích phân phương trình vi phân góc lớn θ″ = −(g/L)sinθ − (b/m)θ′',
  subtitleEn: 'Full nonlinear pendulum ODE integration with damping & phase portrait',
  accent: '#B45309',
  params: [
    { key: 'L', label: 'Chiều dài dây', labelEn: 'Rod Length', symbol: 'L', unit: 'm', min: 0.5, max: 5.0, step: 0.1, default: 2.2, customMin: 0.3, customMax: 20 },
    { key: 'theta0', label: 'Góc lệch ban đầu', labelEn: 'Initial Angle', symbol: 'θ₀', unit: '°', min: 5, max: 150, step: 1, default: 45, customMin: -165, customMax: 165 },
    { key: 'm', label: 'Khối lượng quả nặng', labelEn: 'Bob Mass', symbol: 'm', unit: 'kg', min: 0.2, max: 8.0, step: 0.1, default: 1.5, customMin: 0.1, customMax: 50 },
    { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 25, step: 0.05, default: 9.81, customMin: 0.5, customMax: 50 },
    { key: 'damping', label: 'Hệ số tắt dần', labelEn: 'Viscous Damping', symbol: 'b', unit: 'N·s/m', min: 0, max: 0.5, step: 0.01, default: 0.04, customMin: 0, customMax: 5 },
  ],
  presets: [
    { name: 'Dao động góc nhỏ (10°)', nameEn: 'Small Angle (10°)', params: { L: 2.2, theta0: 10, m: 1.5, g: 9.81, damping: 0 } },
    { name: 'Phi tuyến biên độ lớn (115°)', nameEn: 'Large Amplitude (115°)', params: { L: 2.0, theta0: 115, m: 1.5, g: 9.81, damping: 0 } },
    { name: 'Dao động tắt dần nhớt', nameEn: 'Damped Oscillation', params: { L: 2.2, theta0: 60, m: 1.2, g: 9.81, damping: 0.16 } },
  ],
  formulas: [
    { expr: 'd²θ/dt² + (b/m)·dθ/dt + (g/L)·sinθ = 0', desc: 'Phương trình chuyển động chính xác không xấp xỉ sinθ ≈ θ.', descEn: 'Exact nonlinear equation of motion without small-angle truncation.' },
    { expr: 'T_exact = T₀ · [1 + (1/4)sin²(θ₀/2) + ...]', desc: 'Chu kỳ phụ thuộc biên độ θ₀ theo tích phân elliptic loại I.', descEn: 'Elliptic integral correction showing period growth at large θ₀.' },
    { expr: 'E = ½m(Lω)² + mgL(1 − cosθ)', desc: 'Bảo toàn cơ năng khi b = 0.', descEn: 'Total mechanical energy conservation when damping b = 0.' },
  ],
  quantities: [
    { symbol: 'L', name: 'Chiều dài con lắc', nameEn: 'Pendulum length', unit: 'm' },
    { symbol: 'θ', name: 'Góc lệch dây treo', nameEn: 'Angular displacement', unit: '°' },
    { symbol: 'ω', name: 'Vận tốc góc dθ/dt', nameEn: 'Angular velocity', unit: 'rad/s' },
    { symbol: 'T', name: 'Lực căng dây treo', nameEn: 'String tension', unit: 'N' },
  ],
  assumptionsVi: [
    'Thanh/dây treo mảnh, nhẹ, không giãn và bỏ qua mô-men quán tính riêng của quả cầu.',
    'Điểm treo (0, 0) cố định trong hệ quy chiếu quán tính.',
  ],
  assumptionsEn: [
    'Massless, inextensible rod and point-like bob.',
    'Fixed frictionless pivot at origin (0, 0).',
  ],
  graphs: [
    {
      id: 'pend_theta',
      title: 'Góc lệch θ(t)',
      titleEn: 'Angle θ(t)',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: '°',
      lines: [{ key: 'thetaDeg', label: 'θ (°)', color: '#B45309' }],
    },
    {
      id: 'pend_energy',
      title: 'Năng lượng K, U & Tổn thất Q',
      titleEn: 'Energy K, U & Dissipated Q',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'J',
      lines: [
        { key: 'K', label: 'K (J)', color: '#1D4ED8' },
        { key: 'U', label: 'U (J)', color: '#0E7E66' },
        { key: 'Q_loss', label: 'Q (J)', color: '#DC2626' },
      ],
    },
  ],
  tableCols: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'thetaDeg', label: 'θ', unit: '°', digits: 2 },
    { key: 'omega', label: 'ω', unit: 'rad/s', digits: 2 },
    { key: 'K', label: 'K', unit: 'J', digits: 2 },
    { key: 'U', label: 'U', unit: 'J', digits: 2 },
  ],
  compute: computePendulumLab,
};
