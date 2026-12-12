import type { VectorArrow } from '../../physics/types';
import type {
  CircuitBranchReadout,
  CircuitInput,
  CircuitSolution,
  EMFrame,
  EMOutput,
  EMPreset,
} from '../types';

export const CIRCUIT_PRESETS: Array<EMPreset<CircuitInput>> = [
  {
    id: 'series_balanced',
    nameVi: 'Mạch nối tiếp (3 tải)',
    nameEn: 'Series Circuit (3 Loads)',
    input: {
      topology: 'series',
      emf: 12,
      internalR: 0.5,
      mainSwitchClosed: true,
      probeTarget: 'source',
      durationSec: 10,
      loads: [
        { id: 'load1', label: 'R₁', type: 'resistor', resistance: 4, closed: true, ratedVoltage: 6 },
        { id: 'load2', label: 'L₂', type: 'lamp', resistance: 6, closed: true, ratedVoltage: 6 },
        { id: 'load3', label: 'R₃', type: 'resistor', resistance: 10, closed: true, ratedVoltage: 6 },
      ],
    },
  },
  {
    id: 'parallel_lamps',
    nameVi: 'Mạch song song (chia dòng)',
    nameEn: 'Parallel Circuit (Current Divider)',
    input: {
      topology: 'parallel',
      emf: 12,
      internalR: 0.4,
      mainSwitchClosed: true,
      probeTarget: 'source',
      durationSec: 10,
      loads: [
        { id: 'load1', label: 'L₁', type: 'lamp', resistance: 6, closed: true, ratedVoltage: 12 },
        { id: 'load2', label: 'L₂', type: 'lamp', resistance: 12, closed: true, ratedVoltage: 12 },
        { id: 'load3', label: 'R₃', type: 'resistor', resistance: 24, closed: true, ratedVoltage: 12 },
      ],
    },
  },
  {
    id: 'mixed_network',
    nameVi: 'Mạch hỗn hợp R₁ + (R₂ ∥ R₃)',
    nameEn: 'Mixed R₁ + (R₂ ∥ R₃)',
    input: {
      topology: 'mixed',
      emf: 18,
      internalR: 0.5,
      mainSwitchClosed: true,
      probeTarget: 'load2',
      durationSec: 10,
      loads: [
        { id: 'load1', label: 'R₁', type: 'resistor', resistance: 4, closed: true, ratedVoltage: 12 },
        { id: 'load2', label: 'L₂', type: 'lamp', resistance: 10, closed: true, ratedVoltage: 9 },
        { id: 'load3', label: 'R₃', type: 'resistor', resistance: 15, closed: true, ratedVoltage: 9 },
      ],
    },
  },
];

export function solveCircuit(input: CircuitInput): CircuitSolution {
  const emf = Math.max(0, Math.min(240, Number(input.emf) || 0));
  const internalR = Math.max(0, Math.min(50, Number(input.internalR) || 0));
  const [c1, c2, c3] = input.loads;
  const r1 = Math.max(0, Number(c1.resistance) || 0);
  const r2 = Math.max(0, Number(c2.resistance) || 0);
  const r3 = Math.max(0, Number(c3.resistance) || 0);

  let status: CircuitSolution['status'] = 'nominal';
  let statusReasonVi = 'Mạch kín hoạt động ổn định theo định luật Ohm và Kirchhoff.';
  let statusReasonEn = 'Closed circuit operating nominally per Ohm and Kirchhoff laws.';

  let rEqExternal = Infinity;
  let totalCurrent = 0;
  let terminalVoltage = emf;
  let i1 = 0;
  let i2 = 0;
  let i3 = 0;
  let v1 = 0;
  let v2 = 0;
  let v3 = 0;

  const stepsVi: string[] = [];
  const stepsEn: string[] = [];

  if (input.topology === 'series') {
    const allClosed = input.mainSwitchClosed && c1.closed && c2.closed && c3.closed;
    if (!allClosed) {
      status = 'open_circuit';
      statusReasonVi = 'Mạch nối tiếp bị hở khoá K — dòng điện toàn mạch bằng 0 A.';
      statusReasonEn = 'Series path has an open switch — total current is 0 A.';
      stepsVi.push('Khoá mở trong mạch nối tiếp làm điện trở tương đương R_tđ → ∞, suy ra I = 0 A.');
      stepsEn.push('Open switch in series loop forces R_eq → ∞, yielding I = 0 A.');
    } else {
      rEqExternal = r1 + r2 + r3;
      const rTotal = rEqExternal + internalR;
      if (rEqExternal <= 1e-4 && internalR <= 1e-5) {
        status = 'short_circuit';
        statusReasonVi = 'Ngắn mạch lý tưởng (R_tổng ≈ 0 Ω)! Cấu hình không hợp lệ, dòng giới hạn an toàn.';
        statusReasonEn = 'Ideal short circuit (R_total ≈ 0 Ω)! Invalid configuration; current clamped.';
        totalCurrent = emf > 0 ? 99.9 : 0;
        terminalVoltage = 0;
      } else {
        if (rEqExternal <= 1e-4 && emf > 0) {
          status = 'short_circuit';
          statusReasonVi = 'Cảnh báo ngắn mạch ngoài (R_ngoài ≈ 0 Ω): dòng tăng cao I = E / r.';
          statusReasonEn = 'External short-circuit warning (R_ext ≈ 0 Ω): current limited only by internal r.';
        }
        totalCurrent = rTotal > 0 ? emf / rTotal : 0;
        terminalVoltage = emf - totalCurrent * internalR;
        i1 = totalCurrent;
        i2 = totalCurrent;
        i3 = totalCurrent;
        v1 = i1 * r1;
        v2 = i2 * r2;
        v3 = i3 * r3;
      }
      stepsVi.push(
        `1. Điện trở tương đương nối tiếp: R_tđ = R₁ + R₂ + R₃ = ${r1.toFixed(2)} + ${r2.toFixed(2)} + ${r3.toFixed(2)} = ${rEqExternal.toFixed(2)} Ω.`,
        `2. Định luật Ohm toàn mạch: I = E / (R_tđ + r) = ${emf.toFixed(2)} / (${rEqExternal.toFixed(2)} + ${internalR.toFixed(2)}) = ${totalCurrent.toFixed(3)} A.`,
        `3. Điện áp từng tải: U₁ = ${v1.toFixed(2)} V, U₂ = ${v2.toFixed(2)} V, U₃ = ${v3.toFixed(2)} V (∑U = ${(v1 + v2 + v3).toFixed(2)} V).`
      );
      stepsEn.push(
        `1. Series equivalent resistance: R_eq = R₁ + R₂ + R₃ = ${r1.toFixed(2)} + ${r2.toFixed(2)} + ${r3.toFixed(2)} = ${rEqExternal.toFixed(2)} Ω.`,
        `2. Ohm's law: I = E / (R_eq + r) = ${emf.toFixed(2)} / (${rEqExternal.toFixed(2)} + ${internalR.toFixed(2)}) = ${totalCurrent.toFixed(3)} A.`,
        `3. KVL loop drops: V₁ = ${v1.toFixed(2)} V, V₂ = ${v2.toFixed(2)} V, V₃ = ${v3.toFixed(2)} V (∑V = ${(v1 + v2 + v3).toFixed(2)} V).`
      );
    }
  } else if (input.topology === 'parallel') {
    const activeBranches = [c1, c2, c3].filter((c) => c.closed);
    if (!input.mainSwitchClosed || activeBranches.length === 0) {
      status = 'open_circuit';
      statusReasonVi = 'Khoá chính mở hoặc tất cả các nhánh song song đều hở (I = 0 A).';
      statusReasonEn = 'Main switch is open or all parallel branches are open (I = 0 A).';
      stepsVi.push('Không có nhánh kín nối với nguồn, do đó dòng mạch chính I = 0 A.');
      stepsEn.push('No closed parallel branch across the battery; total current I = 0 A.');
    } else {
      const hasZeroShort = activeBranches.some((b) => b.resistance <= 1e-4);
      if (activeBranches.length < 3) {
        status = 'partial_open';
        statusReasonVi = `Có ${3 - activeBranches.length} nhánh đang ngắt; các nhánh kín còn lại vẫn hoạt động độc lập.`;
        statusReasonEn = `${3 - activeBranches.length} branch(es) open; remaining closed branches operate independently.`;
      }

      if (hasZeroShort) {
        status = 'short_circuit';
        rEqExternal = 0;
        if (internalR <= 1e-5) {
          statusReasonVi = 'Ngắn mạch lý tưởng trên nhánh R ≈ 0 Ω (r = 0 Ω)! Cấu hình không hợp lệ.';
          statusReasonEn = 'Ideal short circuit across 0 Ω branch with r = 0 Ω! Invalid configuration.';
          totalCurrent = emf > 0 ? 99.9 : 0;
          terminalVoltage = 0;
        } else {
          statusReasonVi = 'Nhánh R ≈ 0 Ω gây ngắn mạch ngoài: toàn bộ dòng đi qua nhánh ngắn mạch.';
          statusReasonEn = 'Zero-resistance branch shorts the source: terminal voltage collapses to 0 V.';
          totalCurrent = emf / internalR;
          terminalVoltage = 0;
          const shortCount = activeBranches.filter((b) => b.resistance <= 1e-4).length;
          i1 = c1.closed && r1 <= 1e-4 ? totalCurrent / shortCount : 0;
          i2 = c2.closed && r2 <= 1e-4 ? totalCurrent / shortCount : 0;
          i3 = c3.closed && r3 <= 1e-4 ? totalCurrent / shortCount : 0;
        }
      } else {
        const gSum = activeBranches.reduce((sum, b) => sum + 1 / b.resistance, 0);
        rEqExternal = 1 / gSum;
        totalCurrent = emf / (rEqExternal + internalR);
        terminalVoltage = emf - totalCurrent * internalR;
        i1 = c1.closed ? terminalVoltage / r1 : 0;
        i2 = c2.closed ? terminalVoltage / r2 : 0;
        i3 = c3.closed ? terminalVoltage / r3 : 0;
        v1 = c1.closed ? terminalVoltage : 0;
        v2 = c2.closed ? terminalVoltage : 0;
        v3 = c3.closed ? terminalVoltage : 0;

        stepsVi.push(
          `1. Điện dẫn song song: 1/R_tđ = ∑(1/R_i) ⇒ R_tđ = ${rEqExternal.toFixed(3)} Ω.`,
          `2. Dòng mạch chính: I = E / (R_tđ + r) = ${totalCurrent.toFixed(3)} A; U_ngoài = ${terminalVoltage.toFixed(2)} V.`,
          `3. Định luật KCL tại nút chia dòng: I₁ + I₂ + I₃ = ${i1.toFixed(3)} + ${i2.toFixed(3)} + ${i3.toFixed(3)} = ${(i1 + i2 + i3).toFixed(3)} A.`
        );
        stepsEn.push(
          `1. Parallel conductance: 1/R_eq = ∑(1/R_i) ⇒ R_eq = ${rEqExternal.toFixed(3)} Ω.`,
          `2. Main current: I = E / (R_eq + r) = ${totalCurrent.toFixed(3)} A; V_term = ${terminalVoltage.toFixed(2)} V.`,
          `3. KCL at junction: I₁ + I₂ + I₃ = ${i1.toFixed(3)} + ${i2.toFixed(3)} + ${i3.toFixed(3)} = ${(i1 + i2 + i3).toFixed(3)} A.`
        );
      }
    }
  } else {
    // Mixed: load1 in series with (load2 || load3)
    const parallelClosed = [c2, c3].filter((c) => c.closed);
    if (!input.mainSwitchClosed || !c1.closed || parallelClosed.length === 0) {
      status = 'open_circuit';
      statusReasonVi = 'Mạch hỗn hợp bị hở ở nhánh chính hoặc cả hai nhánh song song đều mở (I = 0 A).';
      statusReasonEn = 'Mixed circuit is open in the series trunk or both parallel branches (I = 0 A).';
      stepsVi.push('Không có đường dẫn khép kín qua R₁ và cụm (R₂ ∥ R₃), suy ra I = 0 A.');
      stepsEn.push('No closed path through R₁ and (R₂ ∥ R₃); circuit current is 0 A.');
    } else {
      if (parallelClosed.length === 1) {
        status = 'partial_open';
        statusReasonVi = 'Một nhánh trong cụm song song đang ngắt; dòng đi nối tiếp qua R₁ và nhánh còn lại.';
        statusReasonEn = 'One parallel branch is open; current flows in series through R₁ and the closed branch.';
      }
      const parallelHasShort = parallelClosed.some((b) => b.resistance <= 1e-4);
      const rPar = parallelHasShort
        ? 0
        : 1 / parallelClosed.reduce((sum, b) => sum + 1 / b.resistance, 0);
      rEqExternal = r1 + rPar;

      if (rEqExternal <= 1e-4 && internalR <= 1e-5) {
        status = 'short_circuit';
        statusReasonVi = 'Ngắn mạch lý tưởng toàn phần (R_tổng ≈ 0 Ω)! Cấu hình không hợp lệ.';
        statusReasonEn = 'Ideal short circuit (R_total ≈ 0 Ω)! Invalid configuration.';
        totalCurrent = emf > 0 ? 99.9 : 0;
        terminalVoltage = 0;
      } else {
        if (rEqExternal <= 1e-4 && emf > 0) {
          status = 'short_circuit';
          statusReasonVi = 'Ngắn mạch ngoài trên mạch hỗn hợp: I = E / r.';
          statusReasonEn = 'External short circuit on mixed loop: I = E / r.';
        }
        totalCurrent = emf / (rEqExternal + internalR);
        terminalVoltage = emf - totalCurrent * internalR;
        i1 = totalCurrent;
        v1 = i1 * r1;
        const vPar = Math.max(0, terminalVoltage - v1);
        v2 = c2.closed ? vPar : 0;
        v3 = c3.closed ? vPar : 0;

        if (parallelHasShort) {
          const shortCount = parallelClosed.filter((b) => b.resistance <= 1e-4).length;
          i2 = c2.closed && r2 <= 1e-4 ? totalCurrent / shortCount : 0;
          i3 = c3.closed && r3 <= 1e-4 ? totalCurrent / shortCount : 0;
        } else {
          i2 = c2.closed ? vPar / r2 : 0;
          i3 = c3.closed ? vPar / r3 : 0;
        }

        stepsVi.push(
          `1. Cụm song song (R₂ ∥ R₃): R₂₃ = ${rPar.toFixed(3)} Ω ⇒ R_tđ = R₁ + R₂₃ = ${rEqExternal.toFixed(3)} Ω.`,
          `2. Dòng mạch chính I = I₁ = ${i1.toFixed(3)} A; áp trên R₁ là U₁ = ${v1.toFixed(2)} V, áp cụm song song U₂₃ = ${vPar.toFixed(2)} V.`,
          `3. KCL tại nút chia: I₂ + I₃ = ${i2.toFixed(3)} + ${i3.toFixed(3)} = ${(i2 + i3).toFixed(3)} A = I₁.`
        );
        stepsEn.push(
          `1. Parallel block (R₂ ∥ R₃): R₂₃ = ${rPar.toFixed(3)} Ω ⇒ R_eq = R₁ + R₂₃ = ${rEqExternal.toFixed(3)} Ω.`,
          `2. Trunk current I = I₁ = ${i1.toFixed(3)} A; V₁ = ${v1.toFixed(2)} V, parallel block V₂₃ = ${vPar.toFixed(2)} V.`,
          `3. KCL at node: I₂ + I₃ = ${i2.toFixed(3)} + ${i3.toFixed(3)} = ${(i2 + i3).toFixed(3)} A = I₁.`
        );
      }
    }
  }

  const p1 = i1 * v1;
  const p2 = i2 * v2;
  const p3 = i3 * v3;
  const loadPowerTotal = p1 + p2 + p3;
  const internalDrop = totalCurrent * internalR;
  const internalLossPower = totalCurrent * totalCurrent * internalR;
  const sourcePower = emf * totalCurrent;
  const efficiency = sourcePower > 1e-9 ? loadPowerTotal / sourcePower : 0;

  let kclResidual = 0;
  if (status !== 'open_circuit' && status !== 'short_circuit') {
    if (input.topology === 'parallel') {
      kclResidual = Math.abs(totalCurrent - (i1 + i2 + i3));
    } else if (input.topology === 'mixed') {
      kclResidual = Math.abs(i1 - (i2 + i3));
    } else {
      kclResidual = Math.max(Math.abs(totalCurrent - i1), Math.abs(i1 - i2), Math.abs(i2 - i3));
    }
  }

  let kvlResidual = 0;
  if (status === 'nominal' || status === 'partial_open') {
    if (input.topology === 'series') {
      kvlResidual = Math.abs(emf - internalDrop - (v1 + v2 + v3));
    } else if (input.topology === 'parallel') {
      const closedVs = [
        c1.closed ? v1 : null,
        c2.closed ? v2 : null,
        c3.closed ? v3 : null,
      ].filter((v): v is number => v !== null);
      kvlResidual = closedVs.reduce((mx, v) => Math.max(mx, Math.abs(emf - internalDrop - v)), 0);
    } else {
      const vParCheck = c2.closed ? v2 : v3;
      kvlResidual = Math.abs(emf - internalDrop - (v1 + vParCheck));
    }
  }

  const makeBranch = (
    cfg: CircuitInput['loads'][0],
    current: number,
    voltage: number,
    power: number
  ): CircuitBranchReadout => ({
    id: cfg.id,
    label: cfg.label,
    type: cfg.type,
    closed: cfg.closed,
    resistance: cfg.resistance,
    current,
    voltage,
    power,
    glowFraction:
      cfg.type === 'lamp' && cfg.ratedVoltage > 0
        ? Math.min(1.5, Math.pow(voltage / cfg.ratedVoltage, 1.5))
        : 0,
  });

  const branches: CircuitSolution['branches'] = [
    makeBranch(c1, i1, v1, p1),
    makeBranch(c2, i2, v2, p2),
    makeBranch(c3, i3, v3, p3),
  ];

  const probedBranch =
    input.probeTarget === 'load1'
      ? branches[0]
      : input.probeTarget === 'load2'
        ? branches[1]
        : input.probeTarget === 'load3'
          ? branches[2]
          : null;

  const probed = probedBranch
    ? {
        target: input.probeTarget,
        ammeterA: probedBranch.current,
        voltmeterV: probedBranch.voltage,
        powerW: probedBranch.power,
      }
    : {
        target: 'source' as const,
        ammeterA: totalCurrent,
        voltmeterV: terminalVoltage,
        powerW: loadPowerTotal,
      };

  return {
    topology: input.topology,
    status,
    statusReasonVi,
    statusReasonEn,
    mainSwitchClosed: input.mainSwitchClosed,
    rEqExternal,
    totalCurrent,
    terminalVoltage,
    internalDrop,
    sourcePower,
    loadPowerTotal,
    internalLossPower,
    efficiency,
    kclResidual,
    kvlResidual,
    branches,
    probed,
    derivationStepsVi: stepsVi,
    derivationStepsEn: stepsEn,
  };
}

export function computeCircuitLab(input: CircuitInput): EMOutput {
  const sol = solveCircuit(input);
  const duration = Math.max(2, Math.min(30, Number(input.durationSec) || 10));
  const numSteps = 100;
  const dtFixed = duration / numSteps;

  const frames: EMFrame[] = [];
  for (let i = 0; i <= numSteps; i++) {
    const t = i * dtFixed;
    const energyJ = sol.probed.powerW * t;
    frames.push({
      t,
      x: t,
      y: sol.probed.voltmeterV,
      vx: sol.probed.ammeterA,
      vy: 0,
      ax: 0,
      ay: 0,
      speed: sol.probed.ammeterA,
      K: sol.probed.powerW,
      U: energyJ,
      E: sol.sourcePower,
      voltage: sol.probed.voltmeterV,
      current: sol.probed.ammeterA,
      power: sol.probed.powerW,
      energyJ,
      regimeLabel: sol.status,
      extra: {
        current: sol.probed.ammeterA,
        voltage: sol.probed.voltmeterV,
        power: sol.probed.powerW,
        energyJ,
        totalCurrent: sol.totalCurrent,
        terminalVoltage: sol.terminalVoltage,
      },
    });
  }

  const vectorsAt = (): VectorArrow[] => [];

  return {
    labId: 'circuit',
    duration,
    dtFixed,
    frames,
    bounds: { xMin: 0, xMax: 10, yMin: 0, yMax: 6.2 },
    vectorsAt,
    summary: [
      {
        label: 'R_tđ mạch ngoài',
        labelEn: 'R_eq (External)',
        value: Number.isFinite(sol.rEqExternal) ? sol.rEqExternal : 0,
        unit: Number.isFinite(sol.rEqExternal) ? 'Ω' : '∞ (Open)',
        digits: 2,
      },
      {
        label: 'Dòng đo (Ampe kế)',
        labelEn: 'Ammeter I',
        value: sol.probed.ammeterA,
        unit: 'A',
        digits: 3,
      },
      {
        label: 'Áp đo (Vôn kế)',
        labelEn: 'Voltmeter V',
        value: sol.probed.voltmeterV,
        unit: 'V',
        digits: 2,
      },
      {
        label: 'Công suất tải P',
        labelEn: 'Load Power P',
        value: sol.loadPowerTotal,
        unit: 'W',
        digits: 2,
      },
    ],
    graphs: [
      {
        id: 'circuit_iv',
        title: 'Dòng điện I(t) & Hiệu điện thế V(t) tại đầu dò',
        titleEn: 'Probed Current I(t) & Voltage V(t)',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'SI',
        lines: [
          { key: 'current', label: 'I (A)', color: '#1D4ED8' },
          { key: 'voltage', label: 'V (V)', color: '#0E7E66' },
        ],
      },
      {
        id: 'circuit_pe',
        title: 'Công suất P(t) & Điện năng tích luỹ A(t)',
        titleEn: 'Probed Power P(t) & Energy A(t)',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'W / J',
        lines: [
          { key: 'power', label: 'P (W)', color: '#DC2626' },
          { key: 'energyJ', label: 'A (J)', color: '#B45309' },
        ],
      },
    ],
    tableCols: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'current', label: 'I_probe', unit: 'A', digits: 3 },
      { key: 'voltage', label: 'V_probe', unit: 'V', digits: 2 },
      { key: 'power', label: 'P_probe', unit: 'W', digits: 2 },
      { key: 'energyJ', label: 'A', unit: 'J', digits: 2 },
    ],
    formulas: [
      {
        expr: 'I = E / (R_tđ + r),   U_ngoài = E − I·r',
        desc: 'Định luật Ohm cho toàn mạch và hiệu điện thế hai cực nguồn.',
        descEn: 'Complete-circuit Ohm law and battery terminal voltage.',
      },
      {
        expr: 'Nối tiếp: R_tđ = ∑Rᵢ  |  Song song: 1/R_tđ = ∑(1/Rᵢ)',
        desc: 'Quy tắc tính điện trở tương đương (tổ hợp nối tiếp/song song cho mạch hỗn hợp).',
        descEn: 'Equivalent resistance rules for series, parallel, and mixed branches.',
      },
      {
        expr: 'KCL: ∑I_vào = ∑I_ra  |  KVL: ∑E = ∑I·R',
        desc: 'Định luật Kirchhoff I (nút dòng) và II (vòng thế).',
        descEn: 'Kirchhoff Current Law (KCL) and Voltage Law (KVL).',
      },
      {
        expr: 'P = U·I = I²·R,   A = P·t',
        desc: 'Công suất toả nhiệt / tiêu thụ tức thời và điện năng theo thời gian.',
        descEn: 'Instantaneous electrical power and accumulated energy.',
      },
    ],
    quantities: [
      { symbol: 'E, r', name: 'Suất điện động & điện trở trong', nameEn: 'Source EMF & internal resistance', unit: 'V, Ω' },
      { symbol: 'R_tđ', name: 'Điện trở tương đương mạch ngoài', nameEn: 'External equivalent resistance', unit: 'Ω' },
      { symbol: 'I, V', name: 'Cường độ dòng & hiệu điện thế', nameEn: 'Current & voltage at probe', unit: 'A, V' },
      { symbol: 'P, A', name: 'Công suất & điện năng tiêu thụ', nameEn: 'Electrical power & energy', unit: 'W, J' },
    ],
    assumptionsVi: [
      'Dây nối lý tưởng có điện trở bằng 0 Ω; nguồn một chiều không đổi (E, r).',
      'Bóng đèn được mô hình hoá như tải thuần trở ở chế độ ổn định; độ sáng tỉ lệ với công suất.',
      'Ampe kế lý tưởng (R_A ≈ 0) mắc nối tiếp; Vôn kế lý tưởng (R_V → ∞) mắc song song.',
    ],
    assumptionsEn: [
      'Connecting leads have negligible resistance (0 Ω); DC battery has constant EMF E and internal resistance r.',
      'Lamps are modeled as ohmic resistive loads at steady temperature; glow scales with dissipated power.',
      'Ideal ammeter (R_A = 0) in series and ideal voltmeter (R_V = ∞) in parallel.',
    ],
    analysisStepsVi: sol.derivationStepsVi,
    analysisStepsEn: sol.derivationStepsEn,
    circuitSolution: sol,
    meta: {
      status: sol.status,
      kclResidual: sol.kclResidual,
      kvlResidual: sol.kvlResidual,
    },
  };
}
