import type { VectorArrow } from '../../physics/types';
import type { EMFrame, EMOutput, EMPreset, InductionInput } from '../types';

export const INDUCTION_PRESETS: Array<EMPreset<InductionInput>> = [
  {
    id: 'moving_magnet',
    nameVi: 'Nam châm chuyển động qua ống dây',
    nameEn: 'Moving Magnet & Stationary Coil',
    input: {
      mode: 'moving_magnet',
      turnsN: 150,
      areaM2: 0.02,
      fieldB0: 0.45,
      speedOrOmega: 0.8,
      resistanceR: 4.0,
      polarity: 1,
    },
  },
  {
    id: 'moving_coil',
    nameVi: 'Cuộn dây chuyển động qua nam châm',
    nameEn: 'Moving Coil & Stationary Magnet',
    input: {
      mode: 'moving_coil',
      turnsN: 150,
      areaM2: 0.02,
      fieldB0: 0.45,
      speedOrOmega: 0.8,
      resistanceR: 4.0,
      polarity: 1,
    },
  },
  {
    id: 'varying_field',
    nameVi: 'Từ trường B(t) biến thiên theo thời gian',
    nameEn: 'Time-Varying Magnetic Field B(t)',
    input: {
      mode: 'varying_field',
      turnsN: 200,
      areaM2: 0.025,
      fieldB0: 0.35,
      speedOrOmega: 4.0,
      resistanceR: 5.0,
      polarity: 1,
    },
  },
  {
    id: 'ac_generator',
    nameVi: 'Máy phát điện xoay chiều cơ bản',
    nameEn: 'AC Generator Rotating Coil',
    input: {
      mode: 'ac_generator',
      turnsN: 180,
      areaM2: 0.02,
      fieldB0: 0.40,
      speedOrOmega: 6.28,
      resistanceR: 6.0,
      polarity: 1,
    },
  },
];

export function computeInductionLab(input: InductionInput): EMOutput {
  const N = Math.max(1, Math.min(2000, Math.round(Number(input.turnsN) || 100)));
  const S = Math.max(0.002, Math.min(0.25, Number(input.areaM2) || 0.02));
  const B0 = Math.max(0.02, Math.min(5.0, Number(input.fieldB0) || 0.4));
  const vOrW = Math.max(0.1, Math.min(40, Number(input.speedOrOmega) || 1.0));
  const R = Math.max(0.2, Math.min(500, Number(input.resistanceR) || 4.0));
  const pol: 1 | -1 = input.polarity === -1 ? -1 : 1;

  // Fixed simulation timestep for stability and exact -dΦ/dt Faraday check
  const dtFixed = 0.005;
  let duration = 4.0;
  const ampStroke = 0.55; // m stroke amplitude for linear translation modes
  const wSpatial = 0.24; // characteristic magnetic pole spatial width (m)

  if (input.mode === 'moving_magnet' || input.mode === 'moving_coil') {
    const omegaLin = vOrW / ampStroke; // peak speed vOrW at x = 0
    duration = Math.max(2.4, Math.min(8.0, (2 * Math.PI) / omegaLin));
  } else {
    duration = Math.max(1.5, Math.min(6.0, ((2 * Math.PI) / vOrW) * 1.5));
  }

  const steps = Math.max(160, Math.min(800, Math.round(duration / dtFixed)));
  const actualDt = duration / steps;

  // Helper returning relative displacement & instantaneous total flux Φ(t) (Wb)
  const evalStateAtTime = (t: number) => {
    if (input.mode === 'moving_magnet' || input.mode === 'moving_coil') {
      const omegaLin = vOrW / ampStroke;
      // Start at -ampStroke, move right through coil/magnet at t = T/4, reach +ampStroke at T/2, return
      const relPos = -ampStroke * Math.cos(omegaLin * t);
      const relVel = ampStroke * omegaLin * Math.sin(omegaLin * t); // = vOrW * sin(...)
      const u = relPos / wSpatial;
      const denom = Math.pow(1 + u * u, 1.5);
      const bCoil = (pol * B0) / denom;
      const phi = N * bCoil * S; // Wb
      // dPhi/dt = N * S * pol * B0 * (-3 * u / wSpatial) * (1 + u^2)^(-5/2) * relVel
      const dBdx = (-3 * pol * B0 * u) / (wSpatial * Math.pow(1 + u * u, 2.5));
      const dPhiDt = N * S * dBdx * relVel;
      const emf = -dPhiDt;
      const actorX = input.mode === 'moving_magnet' ? relPos : -relPos;
      return { phi, emf, bCoil, actorX, angle: 0, relVel };
    } else if (input.mode === 'varying_field') {
      const bCoil = pol * B0 * Math.sin(vOrW * t);
      const phi = N * bCoil * S;
      const dPhiDt = N * S * pol * B0 * vOrW * Math.cos(vOrW * t);
      const emf = -dPhiDt;
      return { phi, emf, bCoil, actorX: 0, angle: 0, relVel: 0 };
    } else {
      // ac_generator: Φ(t) = N * B0 * S * cos(ωt), e(t) = N * B0 * S * ω * sin(ωt)
      const theta = vOrW * t;
      const bCoil = pol * B0 * Math.cos(theta);
      const phi = N * S * bCoil;
      const emf = pol * N * B0 * S * vOrW * Math.sin(theta);
      return { phi, emf, bCoil, actorX: 0, angle: theta, relVel: 0 };
    }
  };

  const frames: EMFrame[] = [];
  let maxAbsEmf = 0;
  let maxAbsPhi = 0;
  let maxNumericalErr = 0;
  let totalEnergyJ = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i * actualDt;
    const st = evalStateAtTime(t);
    const prev = evalStateAtTime(t - actualDt);
    const next = evalStateAtTime(t + actualDt);
    const emfNumeric = -(next.phi - prev.phi) / (2 * actualDt);
    maxNumericalErr = Math.max(maxNumericalErr, Math.abs(emfNumeric - st.emf));

    const current = st.emf / R;
    const power = st.emf * current; // I^2 R >= 0
    if (i > 0) totalEnergyJ += power * actualDt;

    // Induced magnetic field proportional to induced current (opposes ΔΦ per Lenz's Law)
    const bInducedT = (current * 0.015);
    // Lenz opposing mechanical force for linear translation modes
    const lenzForceN =
      input.mode === 'moving_magnet' || input.mode === 'moving_coil'
        ? Math.abs(st.relVel) > 1e-5
          ? -power / st.relVel
          : 0
        : 0;

    maxAbsEmf = Math.max(maxAbsEmf, Math.abs(st.emf));
    maxAbsPhi = Math.max(maxAbsPhi, Math.abs(st.phi));

    frames.push({
      t,
      x: st.actorX,
      y: st.emf,
      vx: st.relVel,
      vy: 0,
      ax: 0,
      ay: 0,
      speed: Math.abs(st.relVel),
      K: power,
      U: totalEnergyJ,
      E: totalEnergyJ,
      fluxWb: st.phi,
      emfV: st.emf,
      current,
      power,
      energyJ: totalEnergyJ,
      bFieldT: st.bCoil,
      bInducedT,
      lenzForceN,
      actorX: st.actorX,
      actorAngleRad: st.angle,
      regimeLabel: st.emf > 1e-4 ? 'positive_emf' : st.emf < -1e-4 ? 'negative_emf' : 'zero_crossing',
      extra: {
        fluxMwb: st.phi * 1e3,
        emfV: st.emf,
        emfNumericV: emfNumeric,
        currentMa: current * 1e3,
        powerMw: power * 1e3,
      },
    });
  }

  return {
    labId: 'induction',
    duration,
    dtFixed: actualDt,
    frames,
    bounds: { xMin: -0.95, xMax: 0.95, yMin: -0.65, yMax: 0.65 },
    vectorsAt: (idx) => {
      const f = frames[Math.max(0, Math.min(idx, frames.length - 1))];
      if (!f) return [];
      const arrows: VectorArrow[] = [];
      if ((input.mode === 'moving_magnet' || input.mode === 'moving_coil') && Math.abs(f.vx) > 0.02) {
        arrows.push({
          originX: f.actorX ?? 0,
          originY: 0.22,
          dx: Math.max(-0.35, Math.min(0.35, f.vx * 0.25)),
          dy: 0,
          label: 'v',
          color: '#1D4ED8',
          kind: 'velocity',
        });
        if (Math.abs(f.lenzForceN ?? 0) > 1e-4) {
          const fScaled = Math.sign(f.lenzForceN ?? 0) * Math.min(0.28, Math.abs(f.lenzForceN ?? 0) * 0.4 + 0.08);
          arrows.push({
            originX: f.actorX ?? 0,
            originY: -0.22,
            dx: fScaled,
            dy: 0,
            label: 'F_Lenz',
            color: '#B45309',
            kind: 'force',
          });
        }
      }
      return arrows;
    },
    summary: [
      {
        label: 'Từ thông cực đại Φ₀',
        labelEn: 'Peak Flux Φ₀',
        value: maxAbsPhi * 1e3,
        unit: 'mWb',
        digits: 2,
      },
      {
        label: 'Suất điện động cực đại |e|',
        labelEn: 'Peak EMF |e|',
        value: maxAbsEmf,
        unit: 'V',
        digits: 3,
      },
      {
        label: 'Dòng cảm ứng cực đại',
        labelEn: 'Peak Current |I|',
        value: (maxAbsEmf / R) * 1e3,
        unit: 'mA',
        digits: 2,
      },
      {
        label: 'Nhiệt Jun tiêu thụ ∫I²R dt',
        labelEn: 'Joule Energy',
        value: totalEnergyJ * 1e3,
        unit: 'mJ',
        digits: 2,
      },
    ],
    graphs: [
      {
        id: 'ind_flux',
        title: 'Từ thông Φ(t) qua cuộn dây (mWb)',
        titleEn: 'Magnetic Flux Φ(t) (mWb)',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'mWb',
        lines: [{ key: 'fluxMwb', label: 'Φ (mWb)', color: '#0E7E66' }],
      },
      {
        id: 'ind_emf',
        title: 'Suất điện động cảm ứng e(t) = −dΦ/dt (V)',
        titleEn: 'Induced EMF e(t) = −dΦ/dt (V)',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'V',
        lines: [{ key: 'emfV', label: 'e(t) (V)', color: '#DC2626' }],
      },
    ],
    tableCols: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'fluxMwb', label: 'Φ', unit: 'mWb', digits: 3 },
      { key: 'emfV', label: 'e', unit: 'V', digits: 3 },
      { key: 'currentMa', label: 'I', unit: 'mA', digits: 2 },
    ],
    formulas: [
      {
        expr: 'Φ(t) = N · B(t) · S · cos(θ)',
        desc: 'Từ thông toàn phần gửi qua N vòng dây diện tích S.',
        descEn: 'Total magnetic flux linking N turns of coil area S.',
      },
      {
        expr: 'e(t) = −dΦ/dt,   I(t) = e(t) / R',
        desc: 'Định luật cảm ứng điện từ Faraday (độ lớn tỉ lệ tốc độ biến thiên từ thông).',
        descEn: 'Faraday law of induction: EMF equals negative time rate of flux change.',
      },
      {
        expr: 'Định luật Lenz: B_cảm_ứng luôn chống lại nguyên nhân ΔΦ sinh ra nó',
        desc: 'Dấu trừ trong e = −dΦ/dt đảm bảo bảo toàn năng lượng (lực từ cản chuyển động sinh ra dòng).',
        descEn: 'The minus sign enforces energy conservation: induced B opposes the change ΔΦ.',
      },
    ],
    quantities: [
      { symbol: 'Φ', name: 'Từ thông toàn phần', nameEn: 'Total magnetic flux', unit: 'Wb (or mWb)' },
      { symbol: 'e', name: 'Suất điện động cảm ứng', nameEn: 'Induced EMF', unit: 'V' },
      { symbol: 'N, S', name: 'Số vòng & diện tích khung dây', nameEn: 'Turns & coil area', unit: 'turns, m²' },
      { symbol: 'R', name: 'Điện trở mạch kín', nameEn: 'Coil circuit resistance', unit: 'Ω' },
    ],
    assumptionsVi: [
      'Tích phân mô phỏng sử dụng bước thời gian cố định dt = ' + actualDt.toFixed(4) + ' s độc lập tốc độ khung hình.',
      'Độ tự cảm cuộn dây nhỏ không đáng kể (L/R ≪ T) nên I(t) ≈ e(t)/R tức thời.',
    ],
    assumptionsEn: [
      'Fixed-timestep simulation dt = ' + actualDt.toFixed(4) + ' s independent of display frame rate.',
      'Coil self-inductance L is neglected (L/R ≪ T), giving instantaneous Ohm response I(t) = e(t)/R.',
    ],
    analysisStepsVi: [
      `Định luật Faraday: khi từ thông Φ(t) biến thiên với độ lớn cực đại Φ₀ = ${(maxAbsPhi * 1e3).toFixed(2)} mWb, suất điện động cảm ứng đạt |e|_max = ${maxAbsEmf.toFixed(3)} V.`,
      `Định luật Lenz: nếu Φ đang tăng (dΦ/dt > 0), dòng điện cảm ứng sinh ra B_cảm_ứng ngược chiều B ngoài để kìm hãm sự tăng đó; nếu Φ đang giảm, B_cảm_ứng cùng chiều B ngoài để bù lại.`,
      `Bảo toàn năng lượng: công cơ học đẩy thanh/nam châm thắng lực cản Lenz chuyển thành nhiệt lượng Jun Q = ${(totalEnergyJ * 1e3).toFixed(2)} mJ trên điện trở R.`,
    ],
    analysisStepsEn: [
      `Faraday's Law: Varying flux peaking at Φ₀ = ${(maxAbsPhi * 1e3).toFixed(2)} mWb induces a peak EMF of |e|_max = ${maxAbsEmf.toFixed(3)} V.`,
      `Lenz's Law: Whenever Φ increases (dΦ/dt > 0), induced current creates an opposing B_induced field; whenever Φ decreases, B_induced reinforces the external field to resist the drop.`,
      `Energy Conservation: Mechanical work done against the opposing Lenz force equals Joule dissipation Q = ${(totalEnergyJ * 1e3).toFixed(2)} mJ across R = ${R.toFixed(1)} Ω.`,
    ],
    meta: {
      maxNumericalErr,
      dtFixed: actualDt,
      mode: input.mode,
    },
  };
}
