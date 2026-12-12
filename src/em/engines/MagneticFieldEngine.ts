import type { FormulaItem, VectorArrow } from '../../physics/types';
import type {
  EMFrame,
  EMOutput,
  EMPreset,
  MagneticFieldInput,
  MagneticFieldSolution,
  MagneticStreamline,
  MagneticVector2D,
} from '../types';

export const MU_0 = 4e-7 * Math.PI; // T·m/A

export const MAGNETIC_PRESETS: Array<EMPreset<MagneticFieldInput>> = [
  {
    id: 'bar_magnet',
    nameVi: 'Nam châm thẳng (Lưỡng cực từ)',
    nameEn: 'Bar Magnet (Dipole)',
    input: {
      mode: 'bar_magnet',
      currentA: 8,
      dipoleMoment: 1.8,
      radiusM: 0.16,
      turnsN: 24,
      lengthM: 0.72,
      probeX: 0.65,
      probeY: 0.25,
      showRightHandRule: true,
    },
  },
  {
    id: 'straight_wire',
    nameVi: 'Dây dẫn thẳng dài có dòng điện',
    nameEn: 'Straight Current Wire',
    input: {
      mode: 'straight_wire',
      currentA: 10,
      dipoleMoment: 1.5,
      radiusM: 0.28,
      turnsN: 20,
      lengthM: 0.8,
      probeX: 0.35,
      probeY: 0.0,
      showRightHandRule: true,
    },
  },
  {
    id: 'circular_loop',
    nameVi: 'Vòng dây tròn mang dòng điện',
    nameEn: 'Circular Current Loop',
    input: {
      mode: 'circular_loop',
      currentA: 12,
      dipoleMoment: 1.5,
      radiusM: 0.34,
      turnsN: 1,
      lengthM: 0.8,
      probeX: 0.25,
      probeY: 0.0,
      showRightHandRule: true,
    },
  },
  {
    id: 'solenoid',
    nameVi: 'Ống dây Solenoid hữu hạn',
    nameEn: 'Finite Solenoid',
    input: {
      mode: 'solenoid',
      currentA: 6,
      dipoleMoment: 1.5,
      radiusM: 0.22,
      turnsN: 60,
      lengthM: 0.90,
      probeX: 0.0,
      probeY: 0.0,
      showRightHandRule: true,
    },
  },
];

/** Complete elliptic integrals K(k) and E(k) via Arithmetic-Geometric Mean (machine precision) */
function ellipticKE(kSq: number): { K: number; E: number } {
  const m = Math.max(0, Math.min(0.999999, kSq));
  if (m < 1e-12) {
    return { K: Math.PI * 0.5, E: Math.PI * 0.5 };
  }
  let a = 1;
  let b = Math.sqrt(1 - m);
  let cSqSum = m * 0.5;
  let pow2 = 1;
  for (let i = 0; i < 12; i++) {
    const c = (a - b) * 0.5;
    const nextA = (a + b) * 0.5;
    const nextB = Math.sqrt(a * b);
    a = nextA;
    b = nextB;
    if (i > 0) {
      pow2 *= 2;
      cSqSum += pow2 * c * c;
    }
    if (Math.abs(a - b) < 1e-13) break;
  }
  const K = Math.PI / (2 * a);
  const E = K * (1 - cSqSum);
  return { K, E };
}

/** Exact Biot-Savart magnetic field of a circular current loop at x = x0, axis along +x */
function circularLoopField(
  x: number,
  y: number,
  x0: number,
  R: number,
  currentNI: number
): { bx: number; by: number } {
  const dx = x - x0;
  const rho = Math.abs(y);
  const r1Sq = (R + rho) * (R + rho) + dx * dx;
  const r2Sq = Math.max(1e-7, (R - rho) * (R - rho) + dx * dx);

  if (rho < 1e-5) {
    const denom = Math.pow(R * R + dx * dx, 1.5);
    const bx = (MU_0 * currentNI * R * R) / (2 * Math.max(1e-12, denom));
    return { bx, by: 0 };
  }

  const kSq = (4 * R * rho) / Math.max(1e-9, r1Sq);
  const { K, E } = ellipticKE(kSq);
  const pref = (MU_0 * currentNI) / (2 * Math.PI * Math.sqrt(r1Sq));
  const bx = pref * (K + ((R * R - rho * rho - dx * dx) / r2Sq) * E);
  const bRho = pref * (dx / rho) * (-K + ((R * R + rho * rho + dx * dx) / r2Sq) * E);
  const by = y >= 0 ? bRho : -bRho;
  return { bx, by };
}

export function evaluateMagneticFieldAt(
  input: MagneticFieldInput,
  x: number,
  y: number
): MagneticVector2D {
  let bx = 0;
  let by = 0;

  if (input.mode === 'straight_wire') {
    const rSq = x * x + y * y;
    const r = Math.sqrt(rSq);
    const rCore = 0.045;
    if (r >= rCore) {
      const bMag = (MU_0 * input.currentA) / (2 * Math.PI * r);
      bx = -bMag * (y / r);
      by = bMag * (x / r);
    } else if (r > 1e-8) {
      const bEdge = (MU_0 * input.currentA) / (2 * Math.PI * rCore);
      const scale = r / rCore;
      bx = -bEdge * scale * (y / r);
      by = bEdge * scale * (x / r);
    }
  } else if (input.mode === 'circular_loop') {
    const R = Math.max(0.08, input.radiusM);
    const ni = input.currentA * Math.max(1, input.turnsN);
    const f = circularLoopField(x, y, 0, R, ni);
    bx = f.bx;
    by = f.by;
  } else if (input.mode === 'solenoid') {
    const L = Math.max(0.2, input.lengthM);
    const R = Math.max(0.08, input.radiusM);
    const slices = Math.min(240, Math.max(28, Math.ceil((L / R) * 5)));
    const niPerSlice = (input.currentA * Math.max(1, input.turnsN)) / slices;
    for (let k = 0; k < slices; k++) {
      const x0 = -L * 0.5 + ((k + 0.5) / slices) * L;
      const f = circularLoopField(x, y, x0, R, niPerSlice);
      bx += f.bx;
      by += f.by;
    }
  } else {
    // bar_magnet: modeled via Amperian surface-current equivalent finite solenoid (divergence-free!)
    const L = Math.max(0.25, input.lengthM);
    const R = Math.max(0.10, L * 0.22);
    const slices = 26;
    // Total magnetic moment m_dip = N*I_eff * (pi * R^2)
    const totalNI = input.dipoleMoment / (Math.PI * R * R);
    const niPerSlice = totalNI / slices;
    for (let k = 0; k < slices; k++) {
      const x0 = -L * 0.5 + ((k + 0.5) / slices) * L;
      const f = circularLoopField(x, y, x0, R, niPerSlice);
      bx += f.bx;
      by += f.by;
    }
  }

  return { x, y, bx, by, mag: Math.hypot(bx, by) };
}

function traceStreamline(
  input: MagneticFieldInput,
  seedX: number,
  seedY: number,
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number },
  stepSize = 0.032,
  maxSteps = 160
): MagneticStreamline {
  const traceDir = (dir: 1 | -1) => {
    const pts: Array<{ x: number; y: number }> = [];
    let cx = seedX;
    let cy = seedY;
    for (let s = 0; s < maxSteps; s++) {
      const v1 = evaluateMagneticFieldAt(input, cx, cy);
      if (v1.mag < 1e-11) break;
      const ux1 = (v1.bx / v1.mag) * dir;
      const uy1 = (v1.by / v1.mag) * dir;
      const midX = cx + 0.5 * stepSize * ux1;
      const midY = cy + 0.5 * stepSize * uy1;
      const v2 = evaluateMagneticFieldAt(input, midX, midY);
      if (v2.mag < 1e-11) break;
      const ux2 = (v2.bx / v2.mag) * dir;
      const uy2 = (v2.by / v2.mag) * dir;
      cx += stepSize * ux2;
      cy += stepSize * uy2;
      if (
        cx < bounds.xMin * 1.05 ||
        cx > bounds.xMax * 1.05 ||
        cy < bounds.yMin * 1.05 ||
        cy > bounds.yMax * 1.05
      ) {
        break;
      }
      pts.push({ x: cx, y: cy });
      if (s > 12 && Math.hypot(cx - seedX, cy - seedY) < stepSize * 1.15) {
        return { pts, closed: true };
      }
    }
    return { pts, closed: false };
  };

  if (input.mode === 'straight_wire') {
    const r = Math.hypot(seedX, seedY);
    const pts: Array<{ x: number; y: number }> = [];
    const segs = 72;
    const sign = input.currentA >= 0 ? 1 : -1;
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2 * sign;
      pts.push({ x: r * Math.cos(ang), y: r * Math.sin(ang) });
    }
    return { points: pts, closed: true };
  }

  const fwd = traceDir(1);
  if (fwd.closed) {
    return { points: [{ x: seedX, y: seedY }, ...fwd.pts], closed: true };
  }
  const bwd = traceDir(-1);
  const combined = [...bwd.pts.reverse(), { x: seedX, y: seedY }, ...fwd.pts];
  return { points: combined, closed: false };
}

export function solveMagneticField(input: MagneticFieldInput): MagneticFieldSolution {
  const bounds = { xMin: -1.35, xMax: 1.35, yMin: -0.92, yMax: 0.92 };
  const probe = evaluateMagneticFieldAt(input, input.probeX, input.probeY);

  // Lattice vectors
  const lattice: MagneticVector2D[] = [];
  const cols = 11;
  const rows = 7;
  for (let iy = 0; iy < rows; iy++) {
    const wy = bounds.yMin + 0.14 + (iy / (rows - 1)) * (bounds.yMax - bounds.yMin - 0.28);
    for (let ix = 0; ix < cols; ix++) {
      const wx = bounds.xMin + 0.16 + (ix / (cols - 1)) * (bounds.xMax - bounds.xMin - 0.32);
      lattice.push(evaluateMagneticFieldAt(input, wx, wy));
    }
  }

  // Streamline seeds tailored to geometry
  const seeds: Array<[number, number]> = [];
  if (input.mode === 'straight_wire') {
    if (Math.abs(input.currentA) > 1e-4) {
      for (const r of [0.16, 0.30, 0.46, 0.64, 0.82]) {
        seeds.push([r, 0]);
      }
    }
  } else if (input.mode === 'circular_loop') {
    const R = Math.max(0.08, input.radiusM);
    for (const frac of [-0.65, -0.35, 0, 0.35, 0.65]) {
      seeds.push([0, R * frac]);
    }
  } else {
    const R = input.mode === 'solenoid' ? Math.max(0.08, input.radiusM) : Math.max(0.10, input.lengthM * 0.22);
    for (const frac of [-0.72, -0.4, 0, 0.4, 0.72]) {
      seeds.push([0, R * frac]);
    }
  }

  const streamlines = seeds.map(([sx, sy]) => traceStreamline(input, sx, sy, bounds));

  // Distance curve from r = 0.05 to 1.25 m
  const distanceCurve: Array<{ r: number; bMagT: number; bMagMt: number }> = [];
  const samplesN = 80;
  for (let i = 0; i <= samplesN; i++) {
    const r = 0.05 + (i / samplesN) * 1.20;
    const sample =
      input.mode === 'straight_wire'
        ? evaluateMagneticFieldAt(input, r, 0)
        : evaluateMagneticFieldAt(input, r, 0);
    distanceCurve.push({ r, bMagT: sample.mag, bMagMt: sample.mag * 1e3 });
  }

  let characteristicB = probe.mag;
  let characteristicLabelVi = 'Cảm ứng từ tại đầu dò';
  let characteristicLabelEn = 'Field at probe';
  let assumptionsVi: string[] = [];
  let assumptionsEn: string[] = [];
  let formulas: FormulaItem[] = [];

  if (input.mode === 'straight_wire') {
    const rProbe = Math.max(0.05, Math.hypot(input.probeX, input.probeY));
    characteristicB = (MU_0 * Math.abs(input.currentA)) / (2 * Math.PI * rProbe);
    characteristicLabelVi = `B(r=${rProbe.toFixed(2)} m)`;
    characteristicLabelEn = `B(r=${rProbe.toFixed(2)} m)`;
    formulas = [
      {
        expr: 'B(r) = μ₀·|I| / (2π·r)',
        desc: 'Định luật Ampère cho dây dẫn thẳng dài vô hạn mang dòng điện I.',
        descEn: 'Ampere law for an infinitely long straight current-carrying wire.',
      },
      {
        expr: 'Quy tắc nắm tay phải: ngón cái theo chiều I ⇒ các ngón khum chỉ chiều B',
        desc: 'Dòng hướng ra (⊙) sinh từ trường ngược chiều kim đồng hồ; hướng vào (⊗) sinh chiều thuận.',
        descEn: 'Right-hand rule: thumb along I, fingers curl along circular field B.',
      },
    ];
    assumptionsVi = [
      'Dây dẫn thẳng dài vô hạn, mảnh, vuông góc mặt phẳng khảo sát (trục z).',
      'Khảo sát trong chân không/không khí (μᵣ ≈ 1, μ₀ = 4π×10⁻⁷ T·m/A).',
    ];
    assumptionsEn = [
      'Infinitely long thin wire perpendicular to the viewing plane (along z-axis).',
      'Free-space permeability μ₀ = 4π×10⁻⁷ T·m/A (non-magnetic medium).',
    ];
  } else if (input.mode === 'circular_loop') {
    const R = Math.max(0.08, input.radiusM);
    characteristicB = (MU_0 * Math.max(1, input.turnsN) * Math.abs(input.currentA)) / (2 * R);
    characteristicLabelVi = 'B tại tâm vòng dây';
    characteristicLabelEn = 'B at loop center';
    formulas = [
      {
        expr: 'B_tâm = μ₀·N·I / (2·R)',
        desc: 'Cảm ứng từ tại tâm vòng dây tròn bán kính R.',
        descEn: 'Magnetic field at the center of a circular current loop of radius R.',
      },
      {
        expr: 'B_trục(x) = μ₀·N·I·R² / [2·(R² + x²)^(3/2)]',
        desc: 'Cảm ứng từ trên trục đối xứng x (tổng quát ngoài trục dùng tích phân elliptic Biot–Savart).',
        descEn: 'On-axis Biot-Savart field (off-axis solved via exact elliptic integrals).',
      },
    ];
    assumptionsVi = [
      'Vòng dây tròn mỏng đồng tâm tại x = 0, mặt phẳng vòng dây vuông góc trục x.',
      'Trường ngoài trục được tính chính xác bằng tích phân elliptic Biot–Savart.',
    ];
    assumptionsEn = [
      'Thin circular loop centered at x = 0 in the yz-plane.',
      'Off-axis field evaluated via exact Biot-Savart complete elliptic integrals.',
    ];
  } else if (input.mode === 'solenoid') {
    const L = Math.max(0.2, input.lengthM);
    const n = Math.max(1, input.turnsN) / L;
    characteristicB = MU_0 * n * Math.abs(input.currentA);
    characteristicLabelVi = 'B_lý tưởng = μ₀·n·I';
    characteristicLabelEn = 'Ideal B₀ = μ₀·n·I';
    formulas = [
      {
        expr: 'B_lõi ≈ μ₀ · (N/L) · I = μ₀ · n · I',
        desc: 'Từ trường trong lòng ống dây dài lý tưởng (tại hai đầu ống giảm còn ~½ B₀).',
        descEn: 'Solenoid interior field (drops to ~0.5 B₀ at finite ends due to edge fringing).',
      },
    ];
    assumptionsVi = [
      'Ống dây quấn đều mật độ vòng n = N/L; mô phỏng hữu hạn bằng chồng chất các vòng Biot–Savart.',
      'Tại hai đầu ống x = ±L/2, từ trường giảm còn khoảng một nửa giá trị ở tâm.',
    ];
    assumptionsEn = [
      'Uniformly wound finite solenoid modeled by Biot-Savart loop superposition.',
      'End fringing naturally lowers field near x = ±L/2 to ~0.5 of center field.',
    ];
  } else {
    characteristicB = evaluateMagneticFieldAt(input, 0, 0).mag;
    characteristicLabelVi = 'B tại tâm lõi nam châm';
    characteristicLabelEn = 'Core field B(0,0)';
    formulas = [
      {
        expr: 'B_trục(x) ≈ (μ₀ / 2π) · m_từ / |x|³   (|x| ≫ L)',
        desc: 'Trường xa của nam châm tuân theo định luật lưỡng cực từ suy giảm theo 1/x³.',
        descEn: 'Far-field bar magnet decays as an inverse-cube dipole 1/x³.',
      },
    ];
    assumptionsVi = [
      'Nam châm thẳng từ hoá đều được mô hình hoá tương đương dòng mặt Amperian bảo toàn ∇·B = 0.',
      'Đường sức từ luôn khép kín đi ra từ cực Bắc (N) và đi vào cực Nam (S).',
    ];
    assumptionsEn = [
      'Uniformly magnetized bar magnet modeled via Amperian surface currents satisfying ∇·B = 0.',
      'Field lines form closed loops exiting North (N) and entering South (S).',
    ];
  }

  return {
    mode: input.mode,
    bounds,
    probe,
    characteristicB,
    characteristicLabelVi,
    characteristicLabelEn,
    lattice,
    streamlines,
    distanceCurve,
    assumptionsVi,
    assumptionsEn,
    formulas,
  };
}

export function computeMagneticFieldLab(input: MagneticFieldInput): EMOutput {
  const sol = solveMagneticField(input);
  const frames: EMFrame[] = sol.distanceCurve.map((pt) => ({
    t: pt.r,
    x: pt.r,
    y: pt.bMagMt,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    speed: 0,
    bFieldT: pt.bMagT,
    extra: {
      r: pt.r,
      bMt: pt.bMagMt,
    },
  }));

  const vectorsAt = (): VectorArrow[] => {
    const p = sol.probe;
    if (p.mag < 1e-10) return [];
    const scale = 0.28 / Math.max(p.mag, 1e-6);
    const lenCap = Math.min(0.45, Math.max(0.14, p.mag * scale));
    const ux = p.bx / p.mag;
    const uy = p.by / p.mag;
    return [
      {
        originX: p.x,
        originY: p.y,
        dx: ux * lenCap,
        dy: uy * lenCap,
        label: 'B_probe',
        color: '#DC2626',
        kind: 'force',
      },
    ];
  };

  return {
    labId: 'magnetic',
    duration: 1.25,
    dtFixed: 1.2 / 80,
    frames,
    bounds: sol.bounds,
    vectorsAt,
    summary: [
      {
        label: sol.characteristicLabelVi,
        labelEn: sol.characteristicLabelEn,
        value: sol.characteristicB * 1e3,
        unit: 'mT',
        digits: 3,
      },
      {
        label: 'Tại đầu dò |B|',
        labelEn: 'Probe |B|',
        value: sol.probe.mag * 1e3,
        unit: 'mT',
        digits: 3,
      },
      {
        label: 'Thành phần Bx',
        labelEn: 'Probe Bx',
        value: sol.probe.bx * 1e3,
        unit: 'mT',
        digits: 3,
      },
      {
        label: 'Thành phần By',
        labelEn: 'Probe By',
        value: sol.probe.by * 1e3,
        unit: 'mT',
        digits: 3,
      },
    ],
    graphs: [
      {
        id: 'mag_distance',
        title: 'Độ lớn cảm ứng từ |B| theo khoảng cách r',
        titleEn: 'Magnetic Field Magnitude |B| vs Distance r',
        xKey: 'r',
        xLabel: 'r (m)',
        yUnit: 'mT',
        lines: [{ key: 'bMt', label: '|B| (mT)', color: '#DC2626' }],
      },
    ],
    tableCols: [
      { key: 'r', label: 'r', unit: 'm', digits: 2 },
      { key: 'bMt', label: '|B|', unit: 'mT', digits: 4 },
    ],
    formulas: sol.formulas,
    quantities: [
      { symbol: 'B', name: 'Véc-tơ cảm ứng từ', nameEn: 'Magnetic flux density', unit: 'T (or mT)' },
      { symbol: 'I', name: 'Cường độ dòng điện', nameEn: 'Electric current', unit: 'A' },
      { symbol: 'μ₀', name: 'Hằng số từ thẩm chân không', nameEn: 'Vacuum permeability', unit: '4π×10⁻⁷ T·m/A' },
    ],
    assumptionsVi: sol.assumptionsVi,
    assumptionsEn: sol.assumptionsEn,
    analysisStepsVi: [
      `Đang khảo sát cấu hình: ${sol.characteristicLabelVi} = ${(sol.characteristicB * 1e3).toFixed(3)} mT.`,
      `Đầu dò tại (x = ${sol.probe.x.toFixed(2)} m, y = ${sol.probe.y.toFixed(2)} m) đo được Bx = ${(sol.probe.bx * 1e3).toFixed(3)} mT, By = ${(sol.probe.by * 1e3).toFixed(3)} mT.`,
    ],
    analysisStepsEn: [
      `Active source characteristic: ${sol.characteristicLabelEn} = ${(sol.characteristicB * 1e3).toFixed(3)} mT.`,
      `Probe at (x = ${sol.probe.x.toFixed(2)} m, y = ${sol.probe.y.toFixed(2)} m) reads Bx = ${(sol.probe.bx * 1e3).toFixed(3)} mT, By = ${(sol.probe.by * 1e3).toFixed(3)} mT.`,
    ],
    magneticSolution: sol,
  };
}
