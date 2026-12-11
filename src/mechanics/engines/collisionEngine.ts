import type { VectorArrow } from '../../physics/types';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

export function computeCollisionLab(params: Record<string, number>): MechanicsOutput {
  const m1 = Math.max(0.2, Number(params.m1 ?? 2.5));
  const m2 = Math.max(0.2, Number(params.m2 ?? 1.5));
  const v10 = Number(params.v1 ?? 4.0);
  const v20 = Number(params.v2 ?? -2.0);
  const e = Math.max(0, Math.min(1, Number(params.e ?? 1.0)));
  const d0 = Math.max(2, Number(params.d0 ?? 6.0));

  const x1Start = -d0 * 0.5;
  const x2Start = d0 * 0.5;
  const cartHalfWidth = 0.45;
  const gapDist = Math.max(0.1, x2Start - x1Start - 2 * cartHalfWidth);
  const relApproach = v10 - v20;
  const willCollide = relApproach > 1e-6;

  const tImpact = willCollide ? gapDist / relApproach : -1;
  const duration = willCollide ? Math.max(3.0, tImpact * 2.2) : 4.0;

  // Exact analytical 1D collision impulse & post-impact velocities
  const totalMass = m1 + m2;
  const v1f = willCollide ? (m1 * v10 + m2 * v20 + m2 * e * (v20 - v10)) / totalMass : v10;
  const v2f = willCollide ? (m1 * v10 + m2 * v20 + m1 * e * (v10 - v20)) / totalMass : v20;

  const reducedMass = (m1 * m2) / totalMass;
  const kInitial = 0.5 * m1 * v10 * v10 + 0.5 * m2 * v20 * v20;
  const kFinal = 0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f;
  const qLossExact = willCollide ? 0.5 * reducedMass * (1 - e * e) * relApproach * relApproach : 0;
  const impulseJ = willCollide ? m1 * (v1f - v10) : 0;

  const x1AtImpact = willCollide ? x1Start + v10 * tImpact : x1Start;
  const x2AtImpact = willCollide ? x2Start + v20 * tImpact : x2Start;

  const frames: MechanicsFrame[] = [];
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * duration;
    const after = willCollide && t >= tImpact;
    const vx1 = after ? v1f : v10;
    const vx2 = after ? v2f : v20;
    const x1 = after ? x1AtImpact + v1f * (t - tImpact) : x1Start + v10 * t;
    const x2 = after ? x2AtImpact + v2f * (t - tImpact) : x2Start + v20 * t;

    const p1 = m1 * vx1;
    const p2 = m2 * vx2;
    const kNow = 0.5 * m1 * vx1 * vx1 + 0.5 * m2 * vx2 * vx2;
    const qNow = after ? qLossExact : 0;

    frames.push({
      t,
      x: x1,
      y: 0,
      vx: vx1,
      vy: 0,
      ax: 0,
      ay: 0,
      speed: Math.abs(vx1),
      K: kNow,
      U: 0,
      E: kNow,
      x2,
      y2: 0,
      vx2,
      vy2: 0,
      p1,
      p2,
      pTotal: p1 + p2,
      elevation: 0,
      Q_loss: qNow,
      regime: after ? 'post_impact' : 'pre_impact',
      extra: {
        p1,
        p2,
        pTotal: p1 + p2,
        Q_loss: qNow,
      },
    });
  }

  let xMin = -6;
  let xMax = 6;
  for (const f of frames) {
    xMin = Math.min(xMin, f.x - 1.2, (f.x2 ?? f.x) - 1.2);
    xMax = Math.max(xMax, f.x + 1.2, (f.x2 ?? f.x) + 1.2);
  }

  const vectorsAt = (idx: number): VectorArrow[] => {
    const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
    if (!f) return [];
    const arrows: VectorArrow[] = [
      {
        originX: f.x,
        originY: 0.55,
        dx: f.vx,
        dy: 0,
        label: 'v₁',
        color: '#1D4ED8',
        kind: 'velocity',
      },
      {
        originX: f.x2 ?? 0,
        originY: 0.55,
        dx: f.vx2 ?? 0,
        dy: 0,
        label: 'v₂',
        color: '#DC2626',
        kind: 'accel',
      },
    ];
    if (willCollide && Math.abs(f.t - tImpact) < duration * 0.08 && Math.abs(impulseJ) > 1e-4) {
      const signJ = impulseJ >= 0 ? 1 : -1;
      arrows.push({
        originX: f.x + cartHalfWidth,
        originY: 0,
        dx: signJ * Math.min(3.5, Math.abs(impulseJ) * 0.25),
        dy: 0,
        label: 'J',
        color: '#B45309',
        kind: 'force',
      });
    }
    return arrows;
  };

  return {
    labId: 'collision',
    duration,
    frames,
    bounds: { xMin, xMax, yMin: -2.2, yMax: 2.6 },
    vectorsAt,
    summary: [
      { label: 'Tổng động lượng p', labelEn: 'Total Momentum p', value: m1 * v10 + m2 * v20, unit: 'kg·m/s', digits: 2 },
      { label: 'Vận tốc sau v₁′', labelEn: 'Post Speed v₁′', value: v1f, unit: 'm/s', digits: 2 },
      { label: 'Vận tốc sau v₂′', labelEn: 'Post Speed v₂′', value: v2f, unit: 'm/s', digits: 2 },
      { label: 'Nhiệt tổn thất ΔK', labelEn: 'Energy Loss ΔK', value: kInitial - kFinal, unit: 'J', digits: 2 },
    ],
    badges: [
      {
        label: !willCollide
          ? 'Hai xe không va chạm (v₁ ≤ v₂)'
          : e >= 0.99
            ? 'Va chạm đàn hồi hoàn toàn (e = 1)'
            : e <= 0.01
              ? 'Va chạm mềm (e = 0)'
              : `Va chạm phục hồi e = ${e.toFixed(2)}`,
        labelEn: !willCollide
          ? 'No Collision (Diverging Speeds)'
          : e >= 0.99
            ? 'Elastic Collision (e = 1)'
            : e <= 0.01
              ? 'Perfectly Inelastic (e = 0)'
              : `Inelastic Restitution e = ${e.toFixed(2)}`,
        tone: !willCollide || e < 0.99 ? 'warn' : 'ok',
      },
    ],
    meta: {
      m1,
      m2,
      v10,
      v20,
      v1f,
      v2f,
      e,
      tImpact,
      willCollide,
      impulseJ,
      qLossExact,
      kInitial,
      kFinal,
    },
  };
}

export const COLLISION_LAB_DEF: MechanicsLabDefinition = {
  id: 'collision',
  index: '02',
  titleVi: 'Collision Lab (Va chạm trên ray 2.5D)',
  titleEn: 'Collision Lab',
  subtitleVi: 'Bảo toàn động lượng, xung lực va chạm và hệ số phục hồi đàn hồi e',
  subtitleEn: 'Linear momentum conservation, impulse, and restitution e ∈ [0, 1]',
  accent: '#0E7E66',
  params: [
    { key: 'm1', label: 'Khối lượng xe 1', labelEn: 'Cart 1 Mass', symbol: 'm₁', unit: 'kg', min: 0.5, max: 10, step: 0.1, default: 2.5, customMin: 0.2, customMax: 100 },
    { key: 'v1', label: 'Vận tốc đầu xe 1', labelEn: 'Cart 1 Velocity', symbol: 'v₁₀', unit: 'm/s', min: -8, max: 8, step: 0.2, default: 4.0, customMin: -30, customMax: 30 },
    { key: 'm2', label: 'Khối lượng xe 2', labelEn: 'Cart 2 Mass', symbol: 'm₂', unit: 'kg', min: 0.5, max: 10, step: 0.1, default: 1.5, customMin: 0.2, customMax: 100 },
    { key: 'v2', label: 'Vận tốc đầu xe 2', labelEn: 'Cart 2 Velocity', symbol: 'v₂₀', unit: 'm/s', min: -8, max: 8, step: 0.2, default: -2.0, customMin: -30, customMax: 30 },
    { key: 'e', label: 'Hệ số phục hồi', labelEn: 'Restitution', symbol: 'e', unit: '', min: 0, max: 1, step: 0.05, default: 1.0, customMin: 0, customMax: 1 },
    { key: 'd0', label: 'Khoảng cách ban đầu', labelEn: 'Initial Gap', symbol: 'd₀', unit: 'm', min: 3, max: 12, step: 0.5, default: 6.0, customMin: 2, customMax: 25 },
  ],
  presets: [
    { name: 'Va chạm đàn hồi (e = 1)', nameEn: 'Elastic (e = 1)', params: { m1: 2.5, v1: 4, m2: 1.5, v2: -2, e: 1.0, d0: 6 } },
    { name: 'Va chạm mềm dính nhau (e = 0)', nameEn: 'Perfectly Inelastic (e = 0)', params: { m1: 3.0, v1: 4, m2: 2.0, v2: 0, e: 0.0, d0: 5 } },
    { name: 'Bắn bi đồng khối lượng', nameEn: 'Equal-Mass Newton Exchange', params: { m1: 2.0, v1: 5, m2: 2.0, v2: 0, e: 1.0, d0: 6 } },
  ],
  formulas: [
    { expr: 'p_total = m₁v₁ + m₂v₂ = const', desc: 'Tổng động lượng hệ cô lập luôn bảo toàn qua mọi va chạm.', descEn: 'Total isolated system momentum is conserved across impact.' },
    { expr: 'v₂′ − v₁′ = −e · (v₂₀ − v₁₀)', desc: 'Định nghĩa hệ số phục hồi vận tốc tương đối.', descEn: 'Newton restitution relation for relative separation speed.' },
    { expr: 'ΔK = ½·[m₁m₂/(m₁+m₂)]·(1 − e²)·(v₁₀ − v₂₀)²', desc: 'Phần cơ năng chuyển thành nhiệt/biến dạng khi e < 1.', descEn: 'Kinetic energy dissipated when restitution e < 1.' },
  ],
  quantities: [
    { symbol: 'p₁, p₂', name: 'Động lượng từng xe', nameEn: 'Individual momenta', unit: 'kg·m/s' },
    { symbol: 'e', name: 'Hệ số phục hồi Newton', nameEn: 'Restitution coeff', unit: '—' },
    { symbol: 'J', name: 'Xung lượng va chạm', nameEn: 'Collision impulse', unit: 'N·s' },
    { symbol: 'ΔK', name: 'Động năng tiêu hao', nameEn: 'Energy dissipated', unit: 'J' },
  ],
  assumptionsVi: [
    'Đường ray không ma sát; ngoại lực theo phương ngang bằng 0.',
    'Va chạm xảy ra tức thời tại bề mặt tiếp xúc hai xe trượt.',
    'Hệ số phục hồi e = 1 là đàn hồi lý tưởng; e = 0 là va chạm mềm.',
  ],
  assumptionsEn: [
    'Frictionless optical track; net horizontal external impulse is zero.',
    'Instantaneous 1D rigid contact between cart bumpers.',
    'e = 1 represents elastic impact; e = 0 represents perfectly inelastic stick.',
  ],
  graphs: [
    {
      id: 'col_mom',
      title: 'Động lượng p₁, p₂ & Tổng p',
      titleEn: 'Momentum p₁, p₂ & Total p',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'kg·m/s',
      lines: [
        { key: 'p1', label: 'p₁', color: '#1D4ED8' },
        { key: 'p2', label: 'p₂', color: '#DC2626' },
        { key: 'pTotal', label: 'p_total', color: '#0E7E66' },
      ],
    },
    {
      id: 'col_energy',
      title: 'Động năng K & Tổn thất Q',
      titleEn: 'Kinetic Energy K & Loss Q',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'J',
      lines: [
        { key: 'K', label: 'K (J)', color: '#1D4ED8' },
        { key: 'Q_loss', label: 'Q_loss (J)', color: '#B45309' },
      ],
    },
  ],
  tableCols: [
    { key: 't', label: 't', unit: 's', digits: 2 },
    { key: 'x', label: 'x₁', unit: 'm', digits: 2 },
    { key: 'x2', label: 'x₂', unit: 'm', digits: 2 },
    { key: 'vx', label: 'v₁', unit: 'm/s', digits: 2 },
    { key: 'vx2', label: 'v₂', unit: 'm/s', digits: 2 },
  ],
  compute: computeCollisionLab,
};
