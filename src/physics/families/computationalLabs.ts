import { createCfdSimulation, getDefaultCfdParams, stepNavierStokes } from '../../cfd/engine/NavierStokes2D.ts';
import { solveFeaModel } from '../../fea/engine/FeaSolver.ts';
import { getDefaultFeaParams } from '../../fea/engine/FeaSolver.ts';
import { createNBodyState, stepNBody } from '../../nbody/engine/NBodyEngine.ts';
import { makeCheck } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const COMPUTATIONAL_LABS_MODELS: Record<string, SimDefinition> = {
  cfd_navier_stokes: {
    id: 'cfd_navier_stokes',
    visualMode: 'cartesian',
    params: [
      { key: 'u0', label: 'Vận tốc đầu vào U₀', labelEn: 'Inflow Speed U₀', symbol: 'U₀', unit: 'm/s', min: 0.3, max: 2.5, step: 0.1, default: 1.2 },
      { key: 'nu', label: 'Độ nhớt động học ν', labelEn: 'Kinematic Viscosity ν', symbol: 'ν', unit: 'm²/s', min: 0.002, max: 0.04, step: 0.002, default: 0.012 },
      { key: 'radius', label: 'Bán kính trụ cản R', labelEn: 'Cylinder Radius R', symbol: 'R', unit: 'm', min: 0.06, max: 0.2, step: 0.02, default: 0.12 },
    ],
    presets: [
      { name: 'Dòng tầng qua trụ (Re = 24)', nameEn: 'Laminar Cylinder Flow (Re = 24)', params: { u0: 1.2, nu: 0.012, radius: 0.12 } },
      { name: 'Dòng nhanh độ nhớt thấp', nameEn: 'High-Speed Low Viscosity', params: { u0: 2.2, nu: 0.004, radius: 0.12 } },
    ],
    formulas: [
      { expr: '∇·u = 0,  ∂u/∂t + (u·∇)u = −(1/ρ)∇p + ν∇²u', desc: 'Phương trình Navier–Stokes không nén 2D', descEn: '2D incompressible Navier–Stokes equations' },
      { expr: 'Re = U₀·D / ν,  C_D = F_D / (½ρU₀²D)', desc: 'Số Reynolds và hệ số lực cản', descEn: 'Reynolds number and drag coefficient' },
    ],
    quantities: [
      { symbol: 'Re', name: 'Số Reynolds', nameEn: 'Reynolds number', unit: '-' },
      { symbol: 'F_D', name: 'Lực cản thủy động', nameEn: 'Drag force per span', unit: 'N/m' },
      { symbol: 'max|∇·u|', name: 'Thặng dư không nén', nameEn: 'Divergence residual', unit: 's⁻¹' },
    ],
    assumptions: ['Chất lưu Newton không nén 2D giải trên lưới Eulerian 76×38 với phép chiếu áp suất SOR.'],
    assumptionsEn: ['2D incompressible Newtonian fluid solved on a 76×38 Eulerian grid via SOR Helmholtz projection.'],
    graphs: [
      { id: 'cfd-speed', title: 'Vận tốc cực đại & Lực cản theo thời gian', titleEn: 'Peak Speed & Drag Over Time', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: 'u_max (m/s)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'speed', label: 'u_max', unit: 'm/s', digits: 3 },
      { key: 'ax', label: 'F_D', unit: 'N/m', digits: 2 },
    ],
    compute(p) {
      const base = getDefaultCfdParams('viscosity');
      const sim = createCfdSimulation(
        {
          ...base,
          inflowSpeed: p.u0,
          kinematicViscosity: p.nu,
          obstacleRadius: p.radius,
          obstacleShape: 'cylinder',
        },
        2
      );
      for (let i = 0; i < 4; i++) stepNavierStokes(sim, 0.016);
      const samples: SimSample[] = sim.history.map((h, idx) => ({
        t: h.t,
        x: idx * 0.05,
        y: h.maxSpeed,
        vx: h.maxSpeed,
        vy: 0,
        ax: h.dragForce,
        ay: h.pressureDrop,
        speed: h.maxSpeed,
        K: 0.5 * sim.params.density * h.maxSpeed * h.maxSpeed,
        U: h.pressureDrop,
        E: h.dragForce,
      }));
      const tel = sim.telemetry;
      const expectedRe = (p.u0 * (2 * p.radius)) / p.nu;
      return {
        duration: tel.simTime,
        samples,
        bounds: { xMin: 0, xMax: Math.max(2, samples.length * 0.05), yMin: 0, yMax: Math.max(3, tel.maxSpeed * 1.2) },
        vectorsAt: () => [],
        checks: [
          makeCheck('Số Reynolds Re = U₀·D/ν', 'Reynolds number Re = U₀·D/ν', 'U₀·2R/ν', expectedRe, tel.reynolds, '-', 1e-4),
          makeCheck('Điều kiện không nén max|∇·u| ≤ 0.35', 'Incompressibility max|∇·u| ≤ 0.35', '∇·u = 0', 0, tel.maxDiv, 's⁻¹', 0.35),
        ],
        badges: [{ label: `Re = ${tel.reynolds.toFixed(1)} · F_D = ${tel.dragForce.toFixed(1)} N/m`, labelEn: `Re = ${tel.reynolds.toFixed(1)} · F_D = ${tel.dragForce.toFixed(1)} N/m`, tone: 'ok' }],
        summary: [
          { label: 'Số Reynolds Re', labelEn: 'Reynolds Re', value: tel.reynolds, unit: '-', digits: 1 },
          { label: 'Vận tốc cực đại', labelEn: 'Peak Speed', value: tel.maxSpeed, unit: 'm/s', digits: 3 },
          { label: 'Lực cản F_D', labelEn: 'Drag Force F_D', value: tel.dragForce, unit: 'N/m', digits: 2 },
        ],
      };
    },
  },

  nbody_verlet: {
    id: 'nbody_verlet',
    visualMode: 'orbit',
    params: [
      { key: 'sep', label: 'Khoảng cách quỹ đạo r₀', labelEn: 'Orbital Radius r₀', symbol: 'r₀', unit: 'AU*', min: 1.4, max: 3.8, step: 0.2, default: 2.4 },
      { key: 'vScale', label: 'Hệ số vận tốc (v / v_c)', labelEn: 'Speed Ratio (v / v_c)', symbol: 'κ', unit: '-', min: 0.75, max: 1.35, step: 0.05, default: 1.0 },
    ],
    presets: [
      { name: 'Quỹ đạo tròn Kepler (κ = 1.0)', nameEn: 'Kepler Circular Orbit (κ = 1.0)', params: { sep: 2.4, vScale: 1.0 } },
      { name: 'Quỹ đạo elip (κ = 1.18)', nameEn: 'Elliptical Orbit (κ = 1.18)', params: { sep: 2.4, vScale: 1.18 } },
    ],
    formulas: [
      { expr: 'F_ij = G m_i m_j r_ij / (r_ij² + ε²)^(3/2)', desc: 'Lực hấp dẫn vạn vật Newton', descEn: 'Newtonian gravitational interaction' },
      { expr: 'T = 2π √(r₀³ / (G(M+m))),  E = K + U', desc: 'Chu kỳ Kepler III & bảo toàn cơ năng', descEn: 'Kepler III period & total mechanical energy' },
    ],
    quantities: [
      { symbol: 'E', name: 'Cơ năng toàn phần', nameEn: 'Total mechanical energy', unit: 'E*' },
      { symbol: 'L_z', name: 'Mômen động lượng', nameEn: 'Angular momentum', unit: 'L*' },
    ],
    assumptions: ['Hệ đơn vị hấp dẫn chuẩn hóa (G = 1), tích phân bảo toàn năng lượng Velocity Verlet.'],
    assumptionsEn: ['Normalized gravitational units (G = 1) integrated with symplectic Velocity Verlet.'],
    graphs: [
      { id: 'nbody-e', title: 'Cân bằng năng lượng K, U, E', titleEn: 'Energy Conservation K, U, E', xKey: 't', xLabel: 't', yUnit: 'E*', lines: [{ key: 'E', label: 'E = K+U', color: '#0E7E66' }, { key: 'K', label: 'K', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 'T*', digits: 2 },
      { key: 'x', label: 'x', unit: 'AU*', digits: 3 },
      { key: 'y', label: 'y', unit: 'AU*', digits: 3 },
      { key: 'E', label: 'E', unit: 'E*', digits: 4 },
    ],
    compute(p) {
      const state = createNBodyState('orbital', 'verlet', { conic: 'circular', separation: p.sep });
      state.softening = 0;
      const orbiter = state.bodies[1];
      orbiter.vy *= p.vScale;
      state.bodies[0].vy *= p.vScale;
      const steps = 160;
      const samples: SimSample[] = [];
      for (let i = 0; i < steps; i++) {
        stepNBody(state, 4);
        const b = state.bodies[1];
        samples.push({
          t: state.invariants.time,
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          ax: b.ax,
          ay: b.ay,
          speed: Math.hypot(b.vx, b.vy),
          K: state.invariants.kinetic,
          U: state.invariants.potential,
          E: state.invariants.totalEnergy,
        });
      }
      const inv = state.invariants;
      return {
        duration: inv.time,
        samples,
        bounds: { xMin: -p.sep * 1.8, xMax: p.sep * 1.8, yMin: -p.sep * 1.8, yMax: p.sep * 1.8 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [{ originX: s.x, originY: s.y, dx: s.vx * 0.25, dy: s.vy * 0.25, label: 'v', color: '#1D4ED8', kind: 'velocity' }];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng Verlet |ΔE/E₀|', 'Symplectic Energy Conservation', 'E = K + U', inv.initialEnergy, inv.totalEnergy, 'E*', 1e-3),
          makeCheck('Tổng lực nội hấp dẫn ΣF = 0', 'Newton 3rd Law Balance', 'ΣF_ij = 0', 0, Math.hypot(state.bodies[0].fx + state.bodies[1].fx, state.bodies[0].fy + state.bodies[1].fy), 'N*', 1e-10),
        ],
        badges: [{ label: `Độ lệch ΔE/E₀ = ${inv.energyDriftRel.toExponential(2)}`, labelEn: `Energy drift = ${inv.energyDriftRel.toExponential(2)}`, tone: 'ok' }],
        summary: [
          { label: 'Cơ năng E = K+U', labelEn: 'Total Energy E', value: inv.totalEnergy, unit: 'E*', digits: 4 },
          { label: 'Mômen động lượng L_z', labelEn: 'Angular Momentum L_z', value: inv.angularMomentum, unit: 'L*', digits: 4 },
          { label: 'Độ lệch năng lượng', labelEn: 'Energy Drift', value: inv.energyDriftRel, unit: '-', digits: 6 },
        ],
      };
    },
  },

  fea_structural: {
    id: 'fea_structural',
    visualMode: 'cartesian',
    params: [
      { key: 'forceKn', label: 'Tải trọng tác dụng P', labelEn: 'Applied Load P', symbol: 'P', unit: 'kN', min: 5, max: 80, step: 5, default: 25 },
      { key: 'youngGpa', label: 'Mô-đun Young E', labelEn: "Young's Modulus E", symbol: 'E', unit: 'GPa', min: 10, max: 250, step: 10, default: 210 },
      { key: 'lengthM', label: 'Chiều dài dầm L', labelEn: 'Beam Length L', symbol: 'L', unit: 'm', min: 1.0, max: 4.0, step: 0.2, default: 2.0 },
    ],
    presets: [
      { name: 'Dầm thép công-xôn chuẩn', nameEn: 'Standard Steel Cantilever', params: { forceKn: 25, youngGpa: 210, lengthM: 2.0 } },
      { name: 'Dầm nhôm chịu tải cao', nameEn: 'Aluminum High Load', params: { forceKn: 35, youngGpa: 69, lengthM: 2.4 } },
    ],
    formulas: [
      { expr: '[K]{u} = {F},  w_max = P L³ / (3 E I)', desc: 'Hệ phương trình độ cứng & độ võng công-xôn', descEn: 'FEM stiffness assembly & cantilever tip deflection' },
      { expr: 'σ_max = M_max · (h/2) / I', desc: 'Ứng suất uốn cực đại tại ngàm', descEn: 'Maximum bending fiber stress' },
    ],
    quantities: [
      { symbol: 'w_max', name: 'Độ võng cực đại', nameEn: 'Max deflection', unit: 'mm' },
      { symbol: 'σ_max', name: 'Ứng suất cực đại', nameEn: 'Peak stress', unit: 'MPa' },
    ],
    assumptions: ['Phần tử dầm Euler–Bernoulli đàn hồi tuyến tính đẳng hướng (biến dạng nhỏ).'],
    assumptionsEn: ['Linear-elastic isotropic Euler–Bernoulli Hermite beam elements (small deflection).'],
    graphs: [
      { id: 'fea-w', title: 'Độ võng dọc trục dầm w(x)', titleEn: 'Beam Deflection Profile w(x)', xKey: 'x', xLabel: 'x (m)', yUnit: 'mm', lines: [{ key: 'y', label: 'w(x) mm', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'w', unit: 'mm', digits: 4 },
      { key: 'E', label: 'σ', unit: 'MPa', digits: 2 },
    ],
    compute(p) {
      const base = getDefaultFeaParams('beam');
      const sol = solveFeaModel({
        ...base,
        labId: 'beam',
        beamSupport: 'cantilever',
        loadType: 'tip_point',
        forceKn: p.forceKn,
        youngGpa: p.youngGpa,
        lengthM: p.lengthM,
        nx: 10,
      });
      const samples: SimSample[] = sol.stations1D.map((st) => ({
        t: st.x,
        x: st.x,
        y: st.uMm,
        vx: st.shearKn,
        vy: st.momentKnm,
        ax: 0,
        ay: 0,
        speed: st.stressMpa,
        K: 0,
        U: 0,
        E: st.stressMpa,
      }));
      const exp = sol.analyticRef!;
      return {
        duration: p.lengthM,
        samples,
        bounds: { xMin: 0, xMax: p.lengthM, yMin: -Math.max(1, sol.maxDisplacementMm * 1.25), yMax: 0.5 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Độ võng cực đại w_max = PL³/3EI', 'Cantilever Deflection PL³/3EI', 'PL³/3EI', exp.expectedMaxDispMm, sol.maxDisplacementMm, 'mm', 1e-4),
          makeCheck('Cân bằng phản lực tĩnh học', 'Static Reaction Balance', 'ΣR + ΣF = 0', p.forceKn, sol.reactionForceKn, 'kN', 1e-4),
        ],
        badges: [{ label: `w_max = ${sol.maxDisplacementMm.toFixed(3)} mm · σ_max = ${sol.maxStressMpa.toFixed(1)} MPa`, labelEn: `w_max = ${sol.maxDisplacementMm.toFixed(3)} mm · σ_max = ${sol.maxStressMpa.toFixed(1)} MPa`, tone: 'ok' }],
        summary: [
          { label: 'Độ võng cực đại w_max', labelEn: 'Max Deflection w_max', value: sol.maxDisplacementMm, unit: 'mm', digits: 4 },
          { label: 'Ứng suất cực đại σ_max', labelEn: 'Peak Stress σ_max', value: sol.maxStressMpa, unit: 'MPa', digits: 2 },
          { label: 'Thặng dư ||Ku−F||/||F||', labelEn: 'Solve Residual', value: sol.residualRel, unit: '-', digits: 8 },
        ],
      };
    },
  },
};
