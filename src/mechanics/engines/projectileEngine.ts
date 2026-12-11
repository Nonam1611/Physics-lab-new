import { DEG_TO_RAD, rk4Step } from '../../physics/solvers';
import type { VectorArrow } from '../../physics/types';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

export function computeProjectileLab(params: Record<string, number>): MechanicsOutput {
  const v0 = Math.max(0.5, Number(params.v0 ?? 24));
  const angleDeg = Math.max(0, Math.min(89.5, Number(params.angle ?? 45)));
  const h0 = Math.max(0, Number(params.h0 ?? 2));
  const g = Math.max(0.5, Number(params.g ?? 9.81));
  const m = Math.max(0.05, Number(params.m ?? 1.5));
  const kd = Math.max(0, Number(params.kd ?? 0.015));

  const rad = angleDeg * DEG_TO_RAD;
  const vx0 = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);

  // Vacuum analytical solution for comparison overlay and zero-drag exact flight
  const disc = Math.max(0, vy0 * vy0 + 2 * g * h0);
  const tFlightVacuum = (vy0 + Math.sqrt(disc)) / g;
  const rangeVacuum = vx0 * tFlightVacuum;
  const maxHeightVacuum = h0 + (vy0 * vy0) / (2 * g);

  const referencePath: Array<{ x: number; y: number }> = [];
  const refSteps = 60;
  for (let i = 0; i <= refSteps; i++) {
    const t = (i / refSteps) * tFlightVacuum;
    referencePath.push({
      x: vx0 * t,
      y: Math.max(0, h0 + vy0 * t - 0.5 * g * t * t),
    });
  }

  const frames: MechanicsFrame[] = [];
  const maxT = Math.max(12, tFlightVacuum * 1.6);
  const dtStep = Math.max(0.004, tFlightVacuum / 220);
  const E0 = m * g * h0 + 0.5 * m * v0 * v0;

  let t = 0;
  let state = [0, h0, vx0, vy0]; // [x, y, vx, vy]
  const dragOverM = kd / m;

  const pushSample = (curT: number, s: number[], qLoss: number) => {
    const [x, y, vx, vy] = s;
    const speed = Math.hypot(vx, vy);
    const ax = -dragOverM * speed * vx;
    const ay = -g - dragOverM * speed * vy;
    const K = 0.5 * m * speed * speed;
    const U = m * g * Math.max(0, y);
    frames.push({
      t: curT,
      x,
      y: Math.max(0, y),
      vx,
      vy,
      ax,
      ay,
      speed,
      K,
      U,
      E: K + U,
      elevation: Math.max(0, y),
      Q_loss: Math.max(0, qLoss),
      regime: 'flight',
    });
  };

  let qLoss = 0;
  pushSample(0, state, 0);

  if (kd <= 1e-9) {
    // Exact zero-drag kinematic sampling
    const steps = 160;
    for (let i = 1; i <= steps; i++) {
      const curT = (i / steps) * tFlightVacuum;
      const x = vx0 * curT;
      const y = i === steps ? 0 : Math.max(0, h0 + vy0 * curT - 0.5 * g * curT * curT);
      const vy = vy0 - g * curT;
      pushSample(curT, [x, y, vx0, vy], 0);
    }
  } else {
    const deriv = (_t: number, yVec: number[]): number[] => {
      const sp = Math.hypot(yVec[2], yVec[3]);
      return [
        yVec[2],
        yVec[3],
        -dragOverM * sp * yVec[2],
        -g - dragOverM * sp * yVec[3],
      ];
    };

    while (t < maxT && frames.length < 600) {
      const next = rk4Step(t, state, dtStep, deriv);
      if (next[1] <= 0 && (t > 0 || next[3] < 0)) {
        // Linear interpolation to exact ground crossing y = 0
        const prevY = state[1];
        const frac = Math.max(0, Math.min(1, prevY / Math.max(1e-9, prevY - next[1])));
        const hitT = t + frac * dtStep;
        const hitState = [
          state[0] + frac * (next[0] - state[0]),
          0,
          state[2] + frac * (next[2] - state[2]),
          state[3] + frac * (next[3] - state[3]),
        ];
        const eEnd = 0.5 * m * (hitState[2] ** 2 + hitState[3] ** 2);
        qLoss = Math.max(0, E0 - eEnd);
        pushSample(hitT, hitState, qLoss);
        break;
      }
      t += dtStep;
      state = next;
      const eCur = m * g * state[1] + 0.5 * m * (state[2] ** 2 + state[3] ** 2);
      qLoss = Math.max(0, E0 - eCur);
      pushSample(t, state, qLoss);
    }
  }

  const last = frames[frames.length - 1] ?? frames[0];
  let actualPeakY = h0;
  let maxDispX = 0;
  for (const f of frames) {
    if (f.y > actualPeakY) actualPeakY = f.y;
    if (f.x > maxDispX) maxDispX = f.x;
  }
  const boundMaxX = Math.max(8, maxDispX, kd > 0 ? rangeVacuum : maxDispX) * 1.12;
  const boundMaxY = Math.max(4, actualPeakY, kd > 0 ? maxHeightVacuum : actualPeakY) * 1.18;

  const vectorsAt = (idx: number): VectorArrow[] => {
    const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
    if (!f) return [];
    const arrows: VectorArrow[] = [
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
        dx: f.vx,
        dy: 0,
        label: 'v_x',
        color: '#1D4ED8',
        kind: 'velocity',
        isComponent: true,
      },
      {
        originX: f.x,
        originY: f.y,
        dx: 0,
        dy: f.vy,
        label: 'v_y',
        color: '#1D4ED8',
        kind: 'velocity',
        isComponent: true,
      },
      {
        originX: f.x,
        originY: f.y,
        dx: f.ax,
        dy: f.ay,
        label: kd > 0 ? 'a' : 'g',
        color: '#DC2626',
        kind: 'accel',
      },
    ];
    return arrows;
  };

  return {
    labId: 'projectile',
    duration: Math.max(0.2, last.t),
    frames,
    bounds: { xMin: -boundMaxX * 0.06, xMax: boundMaxX, yMin: -boundMaxY * 0.08, yMax: boundMaxY },
    vectorsAt,
    referencePath: kd > 1e-6 ? referencePath : undefined,
    summary: [
      { label: 'Tầm bay xa R', labelEn: 'Range R', value: last.x, unit: 'm', digits: 2 },
      { label: 'Độ cao cực đại H', labelEn: 'Max Height H', value: actualPeakY, unit: 'm', digits: 2 },
      { label: 'Thời gian bay T', labelEn: 'Flight Time T', value: last.t, unit: 's', digits: 2 },
      { label: 'Tốc độ chạm đất', labelEn: 'Impact Speed', value: last.speed, unit: 'm/s', digits: 2 },
    ],
    badges: [
      {
        label: kd > 1e-6 ? 'RK4 có lực cản không khí' : 'Nghiệm chuẩn chân không',
        labelEn: kd > 1e-6 ? 'RK4 Quadratic Air Drag' : 'Ideal Vacuum Trajectory',
        tone: kd > 1e-6 ? 'warn' : 'ok',
      },
    ],
    meta: {
      angleDeg,
      h0,
      kd,
      rangeVacuum,
      maxHeightVacuum,
      tFlightVacuum,
    },
  };
}

export const PROJECTILE_LAB_DEF: MechanicsLabDefinition = {
  id: 'projectile',
  index: '01',
  titleVi: 'Projectile Motion (Ném xiên 2.5D)',
  titleEn: 'Projectile Motion',
  subtitleVi: 'Quỹ đạo parabol, phân tích vận tốc vx/vy và so sánh lực cản không khí',
  subtitleEn: 'Parabolic trajectory, velocity components, and quadratic air resistance',
  accent: '#1D4ED8',
  params: [
    {
      key: 'v0',
      label: 'Tốc độ ban đầu',
      labelEn: 'Launch Speed',
      symbol: 'v₀',
      unit: 'm/s',
      min: 5,
      max: 50,
      step: 0.5,
      default: 24,
      customMin: 1,
      customMax: 150,
    },
    {
      key: 'angle',
      label: 'Góc ném',
      labelEn: 'Launch Angle',
      symbol: 'θ',
      unit: '°',
      min: 5,
      max: 85,
      step: 1,
      default: 45,
      customMin: 0,
      customMax: 89,
    },
    {
      key: 'h0',
      label: 'Độ cao ban đầu',
      labelEn: 'Initial Height',
      symbol: 'h₀',
      unit: 'm',
      min: 0,
      max: 25,
      step: 0.5,
      default: 2,
      customMin: 0,
      customMax: 100,
    },
    {
      key: 'g',
      label: 'Gia tốc trọng trường',
      labelEn: 'Gravity',
      symbol: 'g',
      unit: 'm/s²',
      min: 1.6,
      max: 25,
      step: 0.05,
      default: 9.81,
      customMin: 0.5,
      customMax: 50,
    },
    {
      key: 'm',
      label: 'Khối lượng vật',
      labelEn: 'Mass',
      symbol: 'm',
      unit: 'kg',
      min: 0.2,
      max: 10,
      step: 0.1,
      default: 1.5,
      customMin: 0.05,
      customMax: 100,
    },
    {
      key: 'kd',
      label: 'Hệ số cản không khí',
      labelEn: 'Air Drag Coeff',
      symbol: 'k_d',
      unit: 'kg/m',
      min: 0,
      max: 0.08,
      step: 0.002,
      default: 0.012,
      customMin: 0,
      customMax: 0.5,
    },
  ],
  presets: [
    { name: 'Góc tối ưu 45° (Chân không)', nameEn: 'Optimal 45° Vacuum', params: { v0: 24, angle: 45, h0: 0, g: 9.81, m: 1.5, kd: 0 } },
    { name: 'Có lực cản không khí', nameEn: 'Aerodynamic Drag', params: { v0: 28, angle: 42, h0: 2, g: 9.81, m: 1.2, kd: 0.025 } },
    { name: 'Trọng lực Mặt Trăng', nameEn: 'Lunar Gravity', params: { v0: 18, angle: 45, h0: 1, g: 1.62, m: 1.5, kd: 0 } },
  ],
  formulas: [
    { expr: 'x(t) = v₀·cosθ·t  (k_d = 0)', desc: 'Tầm ngang chuyển động thẳng đều khi bỏ qua lực cản.', descEn: 'Horizontal uniform motion in vacuum.' },
    { expr: 'y(t) = h₀ + v₀·sinθ·t − ½g·t²', desc: 'Tọa độ đứng biến đổi đều dưới gia tốc g.', descEn: 'Vertical free-fall acceleration under gravity g.' },
    { expr: 'F_drag = −k_d · |v| · v', desc: 'Lực cản khí động tỉ lệ bình phương tốc độ (tích phân RK4).', descEn: 'Quadratic air resistance integrated via 4th-order Runge-Kutta.' },
  ],
  quantities: [
    { symbol: 'v₀', name: 'Vận tốc đầu', nameEn: 'Launch speed', unit: 'm/s' },
    { symbol: 'θ', name: 'Góc ném hợp phương ngang', nameEn: 'Launch angle', unit: '°' },
    { symbol: 'k_d', name: 'Hệ số lực cản bình phương', nameEn: 'Quadratic drag coeff', unit: 'kg/m' },
    { symbol: 'R', name: 'Tầm bay xa cực đại', nameEn: 'Horizontal range', unit: 'm' },
  ],
  assumptionsVi: [
    'Gia tốc trọng trường g không đổi và hướng thẳng đứng xuống dưới.',
    'Khi k_d > 0, lực cản tỉ lệ với bình phương độ lớn vận tốc |v|².',
    'Quỹ đạo nét đứt mờ biểu diễn đường chuẩn chân không (k_d = 0) để đối chiếu.',
  ],
  assumptionsEn: [
    'Uniform downward gravitational acceleration g.',
    'When k_d > 0, aerodynamic drag opposes velocity as F_d = -k_d |v| v.',
    'Faint dashed reference curve shows the ideal vacuum trajectory (k_d = 0).',
  ],
  graphs: [
    {
      id: 'proj_xy',
      title: 'Tọa độ x(t) & y(t)',
      titleEn: 'Position x(t) & y(t)',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'm',
      lines: [
        { key: 'x', label: 'x (m)', color: '#1D4ED8' },
        { key: 'y', label: 'y (m)', color: '#0E7E66' },
      ],
    },
    {
      id: 'proj_vel',
      title: 'Thành phần vận tốc vₓ, vᵧ',
      titleEn: 'Velocity Components vₓ, vᵧ',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'm/s',
      lines: [
        { key: 'vx', label: 'vₓ (m/s)', color: '#1D4ED8' },
        { key: 'vy', label: 'vᵧ (m/s)', color: '#DC2626' },
      ],
    },
  ],
  tableCols: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'x', label: 'x', unit: 'm', digits: 2 },
    { key: 'y', label: 'y', unit: 'm', digits: 2 },
    { key: 'vx', label: 'vₓ', unit: 'm/s', digits: 2 },
    { key: 'vy', label: 'vᵧ', unit: 'm/s', digits: 2 },
  ],
  compute: computeProjectileLab,
};
