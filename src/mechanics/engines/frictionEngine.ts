import { DEG_TO_RAD } from '../../physics/solvers';
import type { VectorArrow } from '../../physics/types';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

export function computeFrictionLab(params: Record<string, number>): MechanicsOutput {
  const m = Math.max(0.2, Number(params.m ?? 4.0));
  const angleDeg = Math.max(0, Math.min(60, Number(params.angle ?? 22)));
  const Fapp = Number(params.Fapp ?? 0); // positive = up-slope, negative = down-slope
  const muS = Math.max(0, Math.min(1.2, Number(params.muS ?? 0.45)));
  const muK = Math.max(0, Math.min(muS, Number(params.muK ?? 0.30))); // enforce physical mu_k <= mu_s
  const g = Math.max(0.5, Number(params.g ?? 9.81));

  const rad = angleDeg * DEG_TO_RAD;
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  const rampLen = 10.0;

  const weight = m * g;
  const normal = weight * cosT;
  const gxComponent = weight * sinT; // down-slope gravity pull
  const fStaticMax = muS * normal;

  // Net driving force along +s (up-slope is +)
  const fDrive = Fapp - gxComponent;
  const isStatic = Math.abs(fDrive) <= fStaticMax + 1e-9;

  // Static friction cancels fDrive exactly; kinetic friction opposes motion direction
  const motionDir = fDrive >= 0 ? 1 : -1;
  const frictionForce = isStatic ? -fDrive : -motionDir * muK * normal;
  const netForce = isStatic ? 0 : fDrive + frictionForce;
  const accelS = netForce / m;

  // Start near middle of ramp so block can slide either up (+s) or down (-s)
  const s0 = rampLen * 0.5;
  let tEnd = 3.2;
  let tHitEnd = Infinity;
  if (!isStatic && Math.abs(accelS) > 1e-6) {
    const distAvail = accelS > 0 ? rampLen - 0.5 - s0 : s0 - 0.5;
    tHitEnd = Math.sqrt((2 * Math.max(0.01, distAvail)) / Math.abs(accelS));
    tEnd = Math.max(0.005, Math.min(5.0, tHitEnd));
  }

  const frames: MechanicsFrame[] = [];
  const steps = 140;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * tEnd;
    const tMotion = Math.min(t, tHitEnd);
    const stoppedAtEnd = t > tHitEnd + 1e-12;
    const sPos = Math.max(0.5, Math.min(rampLen - 0.5, s0 + 0.5 * accelS * tMotion * tMotion));
    const vS = stoppedAtEnd ? 0 : accelS * tMotion;
    const aNow = stoppedAtEnd || isStatic ? 0 : accelS;
    const disp = Math.abs(sPos - s0);
    const x = sPos * cosT;
    const y = sPos * sinT;
    const vx = vS * cosT;
    const vy = vS * sinT;
    const ax = aNow * cosT;
    const ay = aNow * sinT;
    const K = 0.5 * m * vS * vS;
    const U = m * g * y;
    const Q_loss = isStatic ? 0 : Math.abs(frictionForce) * disp;

    frames.push({
      t,
      x,
      y,
      vx,
      vy,
      ax,
      ay,
      speed: Math.abs(vS),
      K,
      U,
      E: K + U,
      elevation: y,
      Q_loss,
      sPos,
      slopeAngleDeg: angleDeg,
      regime: isStatic ? 'static' : 'kinetic',
      extra: {
        sPos,
        vS,
        fFriction: frictionForce,
        normal,
        fStaticMax,
        Q_loss,
      },
    });
  }

  const xEnd = rampLen * cosT;
  const yTop = rampLen * sinT;
  const vecScaleF = 0.08;

  const vectorsAt = (idx: number): VectorArrow[] => {
    const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
    if (!f) return [];
    const arrows: VectorArrow[] = [
      // Gravity P straight down
      {
        originX: f.x,
        originY: f.y,
        dx: 0,
        dy: -weight * vecScaleF,
        label: 'P',
        color: '#DC2626',
        kind: 'accel',
      },
      // Gravity components dashed
      {
        originX: f.x,
        originY: f.y,
        dx: -gxComponent * cosT * vecScaleF,
        dy: -gxComponent * sinT * vecScaleF,
        label: 'Pₓ',
        color: '#DC2626',
        kind: 'accel',
        isComponent: true,
      },
      {
        originX: f.x,
        originY: f.y,
        dx: normal * sinT * vecScaleF,
        dy: -normal * cosT * vecScaleF,
        label: 'Pᵧ',
        color: '#DC2626',
        kind: 'accel',
        isComponent: true,
      },
      // Normal N perpendicular to slope
      {
        originX: f.x,
        originY: f.y,
        dx: -normal * sinT * vecScaleF,
        dy: normal * cosT * vecScaleF,
        label: 'N',
        color: '#0E7E66',
        kind: 'normal',
      },
    ];

    if (Math.abs(frictionForce) > 1e-4) {
      arrows.push({
        originX: f.x,
        originY: f.y,
        dx: frictionForce * cosT * vecScaleF,
        dy: frictionForce * sinT * vecScaleF,
        label: isStatic ? 'f_ms' : 'f_kt',
        color: '#B45309',
        kind: 'force',
      });
    }
    if (Math.abs(Fapp) > 1e-4) {
      arrows.push({
        originX: f.x,
        originY: f.y,
        dx: Fapp * cosT * vecScaleF,
        dy: Fapp * sinT * vecScaleF,
        label: 'F_kéo',
        color: '#1D4ED8',
        kind: 'velocity',
      });
    }
    return arrows;
  };

  const criticalAngleDeg = (Math.atan(muS) * 180) / Math.PI;

  return {
    labId: 'friction',
    duration: tEnd,
    frames,
    bounds: {
      xMin: -0.8,
      xMax: Math.max(5.5, xEnd + 1.2),
      yMin: -1.0,
      yMax: Math.max(4.0, yTop + 1.8),
    },
    vectorsAt,
    summary: [
      { label: 'Phản lực N', labelEn: 'Normal Force N', value: normal, unit: 'N', digits: 2 },
      { label: 'Ma sát nghỉ max', labelEn: 'Max Static f_s,max', value: fStaticMax, unit: 'N', digits: 2 },
      { label: 'Lực ma sát thực', labelEn: 'Actual Friction f', value: Math.abs(frictionForce), unit: 'N', digits: 2 },
      { label: 'Gia tốc dọc dốc', labelEn: 'Slope Accel a', value: accelS, unit: 'm/s²', digits: 2 },
    ],
    badges: [
      {
        label: isStatic
          ? `Ma sát nghỉ giữ cân bằng (|F_net| ≤ ${fStaticMax.toFixed(1)} N)`
          : accelS > 0
            ? 'Trượt lên dốc (Ma sát trượt μₖ)'
            : 'Trượt xuống dốc (Ma sát trượt μₖ)',
        labelEn: isStatic
          ? `Static Equilibrium (|F_drive| ≤ ${fStaticMax.toFixed(1)} N)`
          : accelS > 0
            ? 'Kinetic Slip Up-Slope (μₖ)'
            : 'Kinetic Slip Down-Slope (μₖ)',
        tone: isStatic ? 'ok' : 'warn',
      },
    ],
    meta: {
      rampLen,
      angleDeg,
      m,
      g,
      muS,
      muK,
      Fapp,
      normal,
      fStaticMax,
      frictionForce,
      accelS,
      isStatic,
      criticalAngleDeg,
    },
  };
}

export const FRICTION_LAB_DEF: MechanicsLabDefinition = {
  id: 'friction',
  index: '05',
  titleVi: 'Friction Lab (Ma sát nghỉ & Ma sát trượt)',
  titleEn: 'Friction Lab',
  subtitleVi: 'Ngưỡng trượt θ_c = arctan(μₛ), chuyển pha ma sát nghỉ ↔ trượt trên dốc nghiêng',
  subtitleEn: 'Static-to-kinetic slip threshold θ_c = arctan(μₛ) & inclined free-body vectors',
  accent: '#DC2626',
  params: [
    { key: 'angle', label: 'Góc nghiêng mặt dốc', labelEn: 'Incline Angle', symbol: 'θ', unit: '°', min: 0, max: 55, step: 0.5, default: 22, customMin: 0, customMax: 60 },
    { key: 'm', label: 'Khối lượng vật', labelEn: 'Block Mass', symbol: 'm', unit: 'kg', min: 0.5, max: 15, step: 0.2, default: 4.0, customMin: 0.2, customMax: 100 },
    { key: 'Fapp', label: 'Lực kéo dọc dốc (+ lên)', labelEn: 'Applied Force (+ up)', symbol: 'F_app', unit: 'N', min: -60, max: 60, step: 1, default: 0, customMin: -300, customMax: 300 },
    { key: 'muS', label: 'Hệ số ma sát nghỉ', labelEn: 'Static Friction μₛ', symbol: 'μₛ', unit: '', min: 0.05, max: 1.0, step: 0.02, default: 0.45, customMin: 0, customMax: 1.2 },
    { key: 'muK', label: 'Hệ số ma sát trượt', labelEn: 'Kinetic Friction μₖ', symbol: 'μₖ', unit: '', min: 0, max: 0.95, step: 0.02, default: 0.30, customMin: 0, customMax: 1.2 },
    { key: 'g', label: 'Gia tốc trọng trường', labelEn: 'Gravity', symbol: 'g', unit: 'm/s²', min: 1.6, max: 25, step: 0.05, default: 9.81, customMin: 0.5, customMax: 50 },
  ],
  presets: [
    { name: 'Cân bằng nghỉ (θ = 20°, μₛ = 0.45)', nameEn: 'Static Hold (20°)', params: { angle: 20, m: 4.0, Fapp: 0, muS: 0.45, muK: 0.30, g: 9.81 } },
    { name: 'Vượt ngưỡng trượt xuống (θ = 32°)', nameEn: 'Slipping Down (32°)', params: { angle: 32, m: 4.0, Fapp: 0, muS: 0.45, muK: 0.30, g: 9.81 } },
    { name: 'Kéo ngược lên dốc (F = 38 N)', nameEn: 'Pulled Up-Slope (38 N)', params: { angle: 22, m: 4.0, Fapp: 38, muS: 0.45, muK: 0.30, g: 9.81 } },
  ],
  formulas: [
    { expr: 'N = m·g·cosθ  ;  f_s,max = μₛ·N', desc: 'Ngưỡng lực ma sát nghỉ cực đại tỉ lệ phản lực N.', descEn: 'Maximum static friction threshold before slip initiates.' },
    { expr: 'tan(θ_c) = μₛ', desc: 'Góc nghiêng giới hạn khi không có ngoại lực kéo.', descEn: 'Critical repose angle when F_app = 0.' },
    { expr: 'a = (F_app − m·g·sinθ ∓ μₖ·N) / m', desc: 'Gia tốc trượt khi |F_app − mg sinθ| > μₛN.', descEn: 'Sliding acceleration once driving force overcomes static grip.' },
  ],
  quantities: [
    { symbol: 'μₛ, μₖ', name: 'Hệ số ma sát nghỉ / trượt (μₖ ≤ μₛ)', nameEn: 'Static / kinetic friction', unit: '—' },
    { symbol: 'N', name: 'Phản lực vuông góc mặt dốc', nameEn: 'Normal force', unit: 'N' },
    { symbol: 'f_ms', name: 'Lực ma sát cản trượt', nameEn: 'Friction force', unit: 'N' },
  ],
  assumptionsVi: [
    'Mặt phẳng nghiêng cứng, tiếp xúc phẳng ổn định với μₖ ≤ μₛ.',
    'Lực kéo F_app hướng song song mặt dốc (dương hướng lên dốc).',
  ],
  assumptionsEn: [
    'Rigid planar incline with enforced physical constraint μₖ ≤ μₛ.',
    'Applied force F_app acts parallel to the slope (+ is up-slope).',
  ],
  graphs: [
    {
      id: 'fric_kin',
      title: 'Vị trí s(t) & Vận tốc v_s(t)',
      titleEn: 'Slope Position s(t) & Speed v_s(t)',
      xKey: 't',
      xLabel: 't (s)',
      yUnit: 'm / m/s',
      lines: [
        { key: 'sPos', label: 's (m)', color: '#0E7E66' },
        { key: 'vS', label: 'v_s (m/s)', color: '#1D4ED8' },
      ],
    },
    {
      id: 'fric_energy',
      title: 'Động năng K & Nhiệt ma sát Q',
      titleEn: 'Kinetic K & Friction Heat Q',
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
    { key: 'sPos', label: 's', unit: 'm', digits: 2 },
    { key: 'vS', label: 'v_s', unit: 'm/s', digits: 2 },
    { key: 'K', label: 'K', unit: 'J', digits: 2 },
    { key: 'Q_loss', label: 'Q', unit: 'J', digits: 2 },
  ],
  compute: computeFrictionLab,
};
