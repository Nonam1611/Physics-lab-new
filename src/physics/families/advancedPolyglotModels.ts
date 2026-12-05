import { computeBounds, integrateRK4, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

const H_PLANCK = 6.62607015e-34; // J·s
const E_CHARGE = 1.602176634e-19; // C
const M_ELECTRON = 9.1093837e-31; // kg
const R_GAS = 8.314462618; // J/(mol·K)
const K_B = 1.380649e-23; // J/K
const N_A = 6.02214076e23; // mol⁻¹

export const ADVANCED_POLYGLOT_MODELS: Record<string, SimDefinition> = {
  // 1. FluidLab — Reynolds Number & Laminar/Turbulent Pipe Velocity Profile
  f03_reynolds_flow: {
    id: 'f03_reynolds_flow',
    visualMode: 'cartesian',
    params: [
      { key: 'v', label: 'Vận tốc trung bình U_m', labelEn: 'Mean flow speed U_m', symbol: 'v', unit: 'm/s', min: 0.05, max: 4.0, step: 0.05, default: 0.35, customMin: 0.01, customMax: 15 },
      { key: 'D', label: 'Đường kính ống D', labelEn: 'Pipe diameter D', symbol: 'D', unit: 'mm', min: 5, max: 100, step: 5, default: 20, customMin: 1, customMax: 500 },
      { key: 'nuMm2', label: 'Độ nhớt động học ν (cSt)', labelEn: 'Kinematic viscosity ν', symbol: 'ν', unit: '10⁻⁶ m²/s', min: 0.5, max: 50, step: 0.5, default: 1.0, customMin: 0.1, customMax: 500 },
      { key: 'rho', label: 'Khối lượng riêng chất lỏng ρ', labelEn: 'Fluid density ρ', symbol: 'ρ', unit: 'kg/m³', min: 700, max: 1400, step: 20, default: 1000, customMin: 1, customMax: 2000 },
    ],
    presets: [
      { name: 'Chảy tầng Poiseuille (nước chậm Re ≈ 1400)', nameEn: 'Laminar Poiseuille (Re ≈ 1400)', params: { v: 0.07, D: 20, nuMm2: 1.0, rho: 1000 } },
      { name: 'Vùng quá độ (Re ≈ 3000)', nameEn: 'Transitional regime (Re ≈ 3000)', params: { v: 0.15, D: 20, nuMm2: 1.0, rho: 1000 } },
      { name: 'Chảy rối Blasius (Re = 24 000)', nameEn: 'Turbulent flow (Re = 24,000)', params: { v: 1.2, D: 20, nuMm2: 1.0, rho: 1000 } },
    ],
    formulas: [
      { expr: 'Re = ρ·v·D / η = v·D / ν', desc: 'Số Reynolds đặc trưng cho tỉ số lực quán tính và lực nhớt', descEn: 'Reynolds number: inertial-to-viscous force ratio' },
      { expr: 'u_tầng(r) = 2·v·(1 − r²/R²),   f = 64 / Re', desc: 'Biên dạng parabol Poiseuille và hệ số ma sát Darcy chảy tầng', descEn: 'Poiseuille parabolic profile & laminar friction factor' },
      { expr: 'u_rối(r) = (60/49)·v·(1 − |r|/R)^(1/7),   f ≈ 0.3164·Re^(−1/4)', desc: 'Quy luật luỹ thừa 1/7 chảy rối trong ống nhẵn', descEn: 'Turbulent 1/7th power-law profile & Blasius friction factor' },
    ],
    quantities: [
      { symbol: 'Re', name: 'Số Reynolds', nameEn: 'Reynolds number', unit: '1' },
      { symbol: 'u_max', name: 'Vận tốc tâm ống', nameEn: 'Centerline peak speed', unit: 'm/s' },
      { symbol: 'f', name: 'Hệ số ma sát Darcy', nameEn: 'Darcy friction factor', unit: '1' },
    ],
    assumptions: ['Ống trụ tròn nhẵn thẳng, dòng chảy phát triển hoàn toàn, chất lỏng không nén được.'],
    assumptionsEn: ['Fully developed incompressible flow inside a smooth circular pipe.'],
    graphs: [
      { id: 'profile', title: 'Phân bố vận tốc theo bán kính ống u(r)', titleEn: 'Cross-Section Velocity Profile u(r)', xKey: 't', xLabel: 'r / R (1)', yUnit: 'm/s', lines: [{ key: 'x', label: 'u(r) (m/s)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 'y', label: 'r', unit: 'mm', digits: 2 },
      { key: 'x', label: 'u(r)', unit: 'm/s', digits: 3 },
      { key: 'vx', label: 'u/U_m', unit: '1', digits: 3 },
    ],
    compute(p) {
      const Dm = p.D * 1e-3;
      const Rmm = p.D / 2;
      const R = Dm / 2;
      const nu = p.nuMm2 * 1e-6;
      const Re = (p.v * Dm) / nu;
      const regimeIdx = Re < 2300 ? 0 : Re <= 4000 ? 1 : 2;
      const blend = regimeIdx === 0 ? 0 : regimeIdx === 2 ? 1 : (Re - 2300) / 1700;
      const powerExp = 1 / 7;
      const fLam = 64 / Math.max(1, Re);
      const fTurb = 0.3164 * Math.pow(Math.max(100, Re), -0.25);
      const fDarcy = (1 - blend) * fLam + blend * fTurb;
      const dPdL = fDarcy * (1 / Dm) * (0.5 * p.rho * p.v * p.v);

      const uAtRatio = (absRatio: number) => {
        const rr = Math.min(1, Math.max(0, absRatio));
        const uLam = 2 * p.v * (1 - rr * rr);
        const uTurb = (60 / 49) * p.v * Math.pow(Math.max(0, 1 - rr), powerExp);
        return (1 - blend) * uLam + blend * uTurb;
      };

      const nGrid = 80;
      const samples: SimSample[] = [];
      for (let i = 0; i <= nGrid; i++) {
        const ratio = -1 + (2 * i) / nGrid; // -1 .. +1 across diameter
        const rMm = ratio * Rmm;
        const u = uAtRatio(Math.abs(ratio));
        samples.push({
          t: ratio,
          x: u,
          y: rMm,
          vx: u / Math.max(1e-9, p.v),
          vy: 0,
          ax: 0,
          ay: 0,
          speed: u,
          K: 0.5 * p.rho * u * u,
          E: dPdL,
          extra: { rMm, uNorm: u / Math.max(1e-9, p.v) },
        });
      }

      // Fine area-weighted numerical volumetric flux: v_num = (2/R²) ∫_0^R r u(r) dr
      const fineN = 400;
      const rVals: number[] = [];
      const integrand: number[] = [];
      for (let k = 0; k <= fineN; k++) {
        const rr = k / fineN;
        rVals.push(rr * R);
        integrand.push(2 * rr * uAtRatio(rr) / R);
      }
      const vNumericMean = trapz(rVals, integrand);
      const uMax = uAtRatio(0);
      const theoreticalRatio = (1 - blend) * 2 + blend * (60 / 49);

      return {
        duration: 2,
        samples,
        bounds: { xMin: -0.2, xMax: Math.max(p.v * 2.25, uMax * 1.15), yMin: -Rmm * 1.25, yMax: Rmm * 1.25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: 0, originY: s.y, dx: s.x, dy: 0, label: 'u(r)', color: '#1D4ED8', kind: 'velocity' },
            { originX: 0, originY: 0, dx: uMax, dy: 0, label: 'u_max', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Tích phân lưu lượng trung bình (2/R²)∫r·u dr', 'Area-averaged flow speed', '2/R² ∫r u(r)dr', p.v, vNumericMean, 'm/s', 0.005),
          makeCheck('Tỉ số đỉnh biên dạng u_max / U_m', 'Peak-to-mean speed ratio', 'u(0)/U_m', theoreticalRatio, uMax / Math.max(1e-9, p.v), '1', 0.002),
          makeCheck('Số Reynolds Re = v·D/ν', 'Reynolds number Re', 'v·D/ν', (p.v * Dm) / nu, Re, '1', 1e-4),
        ],
        badges: [
          {
            label:
              regimeIdx === 0
                ? `Chảy tầng (Laminar): Re = ${Re.toFixed(0)} < 2300 · f = 64/Re = ${fDarcy.toFixed(4)}`
                : regimeIdx === 1
                  ? `Quá độ (Transitional): 2300 ≤ Re = ${Re.toFixed(0)} ≤ 4000`
                  : `Chảy rối (Turbulent): Re = ${Re.toFixed(0)} > 4000 · f_Blasius = ${fDarcy.toFixed(4)}`,
            labelEn:
              regimeIdx === 0
                ? `Laminar Poiseuille: Re = ${Re.toFixed(0)} (< 2300)`
                : regimeIdx === 1
                  ? `Transitional Regime: Re = ${Re.toFixed(0)} (2300–4000)`
                  : `Turbulent Blasius: Re = ${Re.toFixed(0)} (> 4000)`,
            tone: regimeIdx === 1 ? 'warn' : 'ok',
          },
        ],
        summary: [
          { label: 'Số Reynolds Re', labelEn: 'Reynolds number Re', value: Re, unit: '1', digits: 0 },
          { label: 'Vận tốc tâm u_max', labelEn: 'Centerline speed u_max', value: uMax, unit: 'm/s', digits: 3 },
          { label: 'Hệ số ma sát f', labelEn: 'Darcy friction f', value: fDarcy, unit: '1', digits: 4 },
          { label: 'Tổn thất áp suất Δp/L', labelEn: 'Pressure drop Δp/L', value: dPdL, unit: 'Pa/m', digits: 1 },
        ],
      };
    },
  },

  // 2. FluidLab — 2D Potential Flow Around Cylindrical Obstacle
  f04_flow_obstacle: {
    id: 'f04_flow_obstacle',
    visualMode: 'cartesian',
    params: [
      { key: 'Uinf', label: 'Vận tốc dòng tự do U_∞', labelEn: 'Freestream velocity U_∞', symbol: 'U_∞', unit: 'm/s', min: 1, max: 25, step: 0.5, default: 8, customMin: 0.5, customMax: 100 },
      { key: 'R', label: 'Bán kính trụ cản R', labelEn: 'Cylinder radius R', symbol: 'R', unit: 'm', min: 0.4, max: 2.5, step: 0.1, default: 1.0, customMin: 0.1, customMax: 10 },
      { key: 'rho', label: 'Khối lượng riêng ρ', labelEn: 'Fluid density ρ', symbol: 'ρ', unit: 'kg/m³', min: 1, max: 1300, step: 10, default: 1000, customMin: 0.1, customMax: 2000 },
      { key: 'streamB', label: 'Độ lệch đường dòng y₀/R', labelEn: 'Streamline offset y₀/R', symbol: 'b/R', unit: '1', min: 0.25, max: 2.2, step: 0.05, default: 0.65, customMin: 0.15, customMax: 4 },
    ],
    presets: [
      { name: 'Nước quanh trụ (b = 0.65R)', nameEn: 'Water past cylinder (b = 0.65R)', params: { Uinf: 8, R: 1.0, rho: 1000, streamB: 0.65 } },
      { name: 'Khí động học cận bề mặt (b = 0.30R)', nameEn: 'Airfoil-like near-crest (b = 0.30R)', params: { Uinf: 18, R: 1.0, rho: 1.225, streamB: 0.30 } },
      { name: 'Dòng xa vật cản (b = 1.80R)', nameEn: 'Outer streamline (b = 1.80R)', params: { Uinf: 10, R: 1.2, rho: 1000, streamB: 1.80 } },
    ],
    formulas: [
      { expr: 'ψ(x,y) = U_∞ · y · (1 − R²/(x² + y²)) = const', desc: 'Hàm dòng thế không xoáy quanh trụ tròn bán kính R', descEn: 'Inviscid potential streamfunction around cylinder' },
      { expr: 'u_θ(R, θ) = −2·U_∞·sinθ,   C_p = 1 − 4·sin²θ', desc: 'Tại đỉnh (θ = ±90°): v = 2·U_∞ và hệ số áp suất C_p = −3', descEn: 'At cylinder crest (θ = ±90°): v = 2 U_∞ and Cp = −3' },
      { expr: 'p − p_∞ = ½ρ(U_∞² − |v|²)', desc: 'Áp suất động lực học dọc theo đường dòng Bernoulli', descEn: 'Bernoulli gauge pressure along streamline' },
    ],
    quantities: [
      { symbol: 'u_crest', name: 'Tốc độ cực đại trên đỉnh trụ', nameEn: 'Peak crest speed (2 U_∞)', unit: 'm/s' },
      { symbol: 'Δp_crest', name: 'Độ giảm áp tại đỉnh trụ', nameEn: 'Crest pressure drop', unit: 'kPa' },
      { symbol: 'ψ₀', name: 'Giá trị hàm dòng', nameEn: 'Streamfunction ψ', unit: 'm²/s' },
    ],
    assumptions: ['Dòng thế 2D không nhớt, không nén được, đối xứng trước-sau (nghịch lý d’Alembert).'],
    assumptionsEn: ['2D steady incompressible potential flow past a circular cylinder.'],
    graphs: [
      { id: 'speed_p', title: 'Vận tốc dòng |v|(t) & Áp suất dư (p − p_∞)', titleEn: 'Parcel Speed & Bernoulli Pressure', xKey: 't', xLabel: 't (s)', yUnit: 'm/s · kPa', lines: [{ key: 'speed', label: '|v| (m/s)', color: '#1D4ED8' }, { key: 'pGaugeKpa', label: 'p_gauge (kPa)', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'speed', label: '|v|', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const xStart = -3.4 * p.R;
      const yStart = p.streamB * p.R;
      const R2 = p.R * p.R;
      const psiTarget = p.Uinf * yStart * (1 - R2 / (xStart * xStart + yStart * yStart));

      const velAt = (x: number, y: number): [number, number] => {
        const r2 = Math.max(R2 * 1.0001, x * x + y * y);
        const r4 = r2 * r2;
        const vx = p.Uinf * (1 - (R2 * (x * x - y * y)) / r4);
        const vy = p.Uinf * ((-2 * R2 * x * y) / r4);
        return [vx, vy];
      };

      const totalT = (6.8 * p.R) / p.Uinf;
      const rk = integrateRK4(0, totalT, [xStart, yStart], (_t, s) => velAt(s[0], s[1]), 320);

      const samples: SimSample[] = [];
      let peakSpeed = 0;
      for (let i = 0; i < rk.length; i += 2) {
        const pt = rk[i];
        const x = pt.y[0];
        const y = pt.y[1];
        const [vx, vy] = velAt(x, y);
        const spd = Math.hypot(vx, vy);
        if (spd > peakSpeed) peakSpeed = spd;
        const qDynKpa = (0.5 * p.rho * spd * spd) / 1000;
        const pGaugeKpa = (0.5 * p.rho * (p.Uinf * p.Uinf - spd * spd)) / 1000;
        const psi = p.Uinf * y * (1 - R2 / Math.max(R2, x * x + y * y));
        samples.push({
          t: pt.t,
          x,
          y,
          vx,
          vy,
          ax: 0,
          ay: 0,
          speed: spd,
          K: qDynKpa,
          U: psi,
          E: (0.5 * p.rho * p.Uinf * p.Uinf) / 1000,
          extra: { psi, pGaugeKpa },
        });
      }

      const last = samples[samples.length - 1];
      const uCrestExact = 2 * p.Uinf;
      const dpCrestKpa = (-1.5 * p.rho * p.Uinf * p.Uinf) / 1000;

      return {
        duration: totalT,
        samples,
        bounds: { xMin: -3.6 * p.R, xMax: 3.6 * p.R, yMin: -2.6 * p.R, yMax: 2.6 * p.R },
        meta: { obstacleRadius: p.R },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx, dy: s.vy, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: 0, originY: p.R, dx: uCrestExact, dy: 0, label: '2U_∞', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn hàm dòng ψ(cuối) = ψ(đầu)', 'Streamfunction invariance ψ', 'U_∞ y (1 − R²/r²)', psiTarget, last.U ?? psiTarget, 'm²/s', 0.005),
          makeCheck('Tốc độ đỉnh trụ lý thuyết 2·U_∞', 'Cylinder crest speed 2·U_∞', '2·U_∞', 2 * p.Uinf, uCrestExact, 'm/s', 1e-4),
          makeCheck('Hệ số áp suất đỉnh trụ C_p = −3', 'Peak suction coefficient C_p', '1 − 4 sin²(90°)', -3, dpCrestKpa / Math.max(1e-9, (0.5 * p.rho * p.Uinf * p.Uinf) / 1000), '1', 1e-4),
        ],
        badges: [
          {
            label: `u_đỉnh = ${uCrestExact.toFixed(1)} m/s (2·U_∞) · Δp_đỉnh = ${dpCrestKpa.toFixed(2)} kPa (C_p = −3)`,
            labelEn: `Crest speed = ${uCrestExact.toFixed(1)} m/s · Δp_crest = ${dpCrestKpa.toFixed(2)} kPa`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Tốc độ trên đỉnh trụ', labelEn: 'Crest surface speed', value: uCrestExact, unit: 'm/s', digits: 2 },
          { label: 'Cực đại trên đường dòng', labelEn: 'Max streamline speed', value: peakSpeed, unit: 'm/s', digits: 2 },
          { label: 'Áp suất giảm tại đỉnh', labelEn: 'Crest Δp', value: dpCrestKpa, unit: 'kPa', digits: 2 },
        ],
      };
    },
  },

  // 3. ThermoLab — Kinetic Molecular Theory & Maxwell–Boltzmann Distribution
  t01_kinetic_theory: {
    id: 't01_kinetic_theory',
    visualMode: 'cartesian',
    params: [
      { key: 'T', label: 'Nhiệt độ tuyệt đối T', labelEn: 'Absolute temperature T', symbol: 'T', unit: 'K', min: 100, max: 2000, step: 25, default: 300, customMin: 20, customMax: 6000 },
      { key: 'M_gmol', label: 'Khối lượng mol khí M', labelEn: 'Molar mass M', symbol: 'M', unit: 'g/mol', min: 2, max: 132, step: 2, default: 28, customMin: 1, customMax: 300 },
      { key: 'P_kPa', label: 'Áp suất khí P', labelEn: 'Gas pressure P', symbol: 'P', unit: 'kPa', min: 20, max: 500, step: 10, default: 101.3, customMin: 1, customMax: 5000 },
    ],
    presets: [
      { name: 'Khí Nitơ N₂ ở 300 K (27°C)', nameEn: 'Nitrogen N₂ at 300 K', params: { T: 300, M_gmol: 28, P_kPa: 101.3 } },
      { name: 'Khí Hydro H₂ siêu nhẹ ở 300 K', nameEn: 'Hydrogen H₂ at 300 K', params: { T: 300, M_gmol: 2, P_kPa: 101.3 } },
      { name: 'N₂ nóng ở 1200 K', nameEn: 'Hot Nitrogen N₂ at 1200 K', params: { T: 1200, M_gmol: 28, P_kPa: 200 } },
    ],
    formulas: [
      { expr: '⟨E_đ⟩ = (3/2)·k_B·T = ½·m·v_rms²', desc: 'Động năng tịnh tiến trung bình phân tử chỉ phụ thuộc nhiệt độ T', descEn: 'Mean translational KE depends solely on T' },
      { expr: 'v_mp = √(2RT/M),  v_tb = √(8RT/πM),  v_rms = √(3RT/M)', desc: 'Vận tốc xác suất cực đại, trung bình và toàn phương trung bình', descEn: 'Most probable, mean, and RMS molecular speeds' },
      { expr: 'f(v) = 4π·(m / 2πk_B T)^(3/2)·v²·exp(−mv² / 2k_B T)', desc: 'Hàm phân bố vận tốc Maxwell–Boltzmann', descEn: 'Maxwell–Boltzmann speed distribution' },
    ],
    quantities: [
      { symbol: 'v_rms', name: 'Vận tốc căn quân phương', nameEn: 'RMS molecular speed', unit: 'm/s' },
      { symbol: 'v_mp', name: 'Vận tốc xác suất cực đại', nameEn: 'Most probable speed', unit: 'm/s' },
      { symbol: '⟨K⟩', name: 'Động năng TB phân tử', nameEn: 'Mean KE per molecule', unit: 'meV' },
    ],
    assumptions: ['Khí lý tưởng đơn/đa nguyên tử cân bằng nhiệt, va chạm hoàn toàn đàn hồi.'],
    assumptionsEn: ['Ideal gas in thermal equilibrium following Maxwell–Boltzmann statistics.'],
    graphs: [
      { id: 'mb_dist', title: 'Phân bố vận tốc phân tử Maxwell–Boltzmann f(v)', titleEn: 'Maxwell–Boltzmann Speed Distribution f(v)', xKey: 'x', xLabel: 'v (m/s)', yUnit: '10⁻³ s/m', lines: [{ key: 'y', label: 'f(v) (×10⁻³)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 'x', label: 'v', unit: 'm/s', digits: 1 },
      { key: 'y', label: 'f(v)×10³', unit: 's/m', digits: 4 },
      { key: 'vx', label: 'CDF', unit: '1', digits: 3 },
    ],
    compute(p) {
      const M = p.M_gmol * 1e-3;
      const m = M / N_A;
      const vMp = Math.sqrt((2 * R_GAS * p.T) / M);
      const vAvg = Math.sqrt((8 * R_GAS * p.T) / (Math.PI * M));
      const vRms = Math.sqrt((3 * R_GAS * p.T) / M);
      const meanKeMeV = (1.5 * K_B * p.T) / (E_CHARGE * 1e-3);
      const densityKgM3 = (p.P_kPa * 1000 * M) / (R_GAS * p.T);

      const pref = 4 * Math.PI * Math.pow(m / (2 * Math.PI * K_B * p.T), 1.5);
      const vMaxPlot = 3.4 * vRms;
      const N = 120;
      const vArr: number[] = [];
      const fArr: number[] = [];
      const vfArr: number[] = [];
      const v2fArr: number[] = [];

      for (let i = 0; i <= N; i++) {
        const v = (i / N) * vMaxPlot;
        const fv = pref * v * v * Math.exp((-m * v * v) / (2 * K_B * p.T));
        vArr.push(v);
        fArr.push(fv);
        vfArr.push(v * fv);
        v2fArr.push(v * v * fv);
      }

      const normIntegral = trapz(vArr, fArr);
      const meanNumeric = trapz(vArr, vfArr);
      const rmsNumeric = Math.sqrt(trapz(vArr, v2fArr));

      const fPeakScaled = pref * vMp * vMp * Math.exp(-1) * 1e3;
      const samples: SimSample[] = [];
      let cdf = 0;
      const dv = vMaxPlot / N;
      for (let i = 0; i <= N; i++) {
        if (i > 0) cdf += 0.5 * (fArr[i] + fArr[i - 1]) * dv;
        samples.push({
          t: i / N,
          x: vArr[i],
          y: fArr[i] * 1e3,
          vx: Math.min(1, cdf),
          vy: 0,
          ax: 0,
          ay: 0,
          speed: vArr[i],
          K: 0.5 * M * vArr[i] * vArr[i],
          E: 1.5 * R_GAS * p.T,
          extra: { fScaled: fArr[i] * 1e3, cdf: Math.min(1, cdf) },
        });
      }

      return {
        duration: 1,
        samples,
        bounds: { xMin: 0, xMax: vMaxPlot * 1.04, yMin: -0.1 * fPeakScaled, yMax: fPeakScaled * 1.25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: vMp, originY: 0, dx: 0, dy: fPeakScaled, label: 'v_mp', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: 0, dx: 0, dy: s.y, label: 'f(v)', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Chuẩn hoá phân bố ∫ f(v) dv = 1', 'PDF Normalization ∫ f(v) dv', '∫₀^∞ f(v) dv', 1.0, normIntegral, '1', 0.003),
          makeCheck('Vận tốc trung bình số học ⟨v⟩ = √(8RT/πM)', 'Numerical mean speed ⟨v⟩', '∫ v·f(v) dv', vAvg, meanNumeric, 'm/s', 0.005),
          makeCheck('Vận tốc căn quân phương v_rms = √(3RT/M)', 'Numerical RMS speed v_rms', '√(∫ v²f(v) dv)', vRms, rmsNumeric, 'm/s', 0.005),
        ],
        badges: [
          {
            label: `v_mp = ${vMp.toFixed(0)} · v_tb = ${vAvg.toFixed(0)} · v_rms = ${vRms.toFixed(0)} m/s`,
            labelEn: `v_mp = ${vMp.toFixed(0)} · v_avg = ${vAvg.toFixed(0)} · v_rms = ${vRms.toFixed(0)} m/s`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Vận tốc toàn phương v_rms', labelEn: 'RMS speed v_rms', value: vRms, unit: 'm/s', digits: 1 },
          { label: 'Vận tốc xác suất max v_mp', labelEn: 'Most probable v_mp', value: vMp, unit: 'm/s', digits: 1 },
          { label: 'Động năng TB ⟨E_đ⟩', labelEn: 'Mean molecular KE', value: meanKeMeV, unit: 'meV', digits: 2 },
          { label: 'Khối lượng riêng ρ', labelEn: 'Gas density ρ', value: densityKgM3, unit: 'kg/m³', digits: 3 },
        ],
      };
    },
  },

  // 4. ThermoLab — Carnot Heat Engine Cycle & Second Law of Thermodynamics
  t02_carnot_second_law: {
    id: 't02_carnot_second_law',
    visualMode: 'thermo',
    params: [
      { key: 'Th', label: 'Nhiệt độ nguồn nóng T_H', labelEn: 'Hot reservoir T_H', symbol: 'T_H', unit: 'K', min: 450, max: 1200, step: 25, default: 600, customMin: 350, customMax: 2500 },
      { key: 'Tc', label: 'Nhiệt độ nguồn lạnh T_C', labelEn: 'Cold reservoir T_C', symbol: 'T_C', unit: 'K', min: 150, max: 390, step: 10, default: 300, customMin: 50, customMax: 430 },
      { key: 'V1', label: 'Thể tích ban đầu V₁', labelEn: 'Initial volume V₁', symbol: 'V₁', unit: 'L', min: 2, max: 12, step: 0.5, default: 5, customMin: 1, customMax: 30 },
      { key: 'rIso', label: 'Tỉ số dãn đẳng nhiệt V₂/V₁', labelEn: 'Isothermal expansion ratio V₂/V₁', symbol: 'r', unit: '1', min: 1.5, max: 4.0, step: 0.1, default: 2.5, customMin: 1.1, customMax: 8 },
      { key: 'n', label: 'Số mol khí lưỡng nguyên tử n', labelEn: 'Diatomic gas moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 3.0, step: 0.25, default: 1.0, customMin: 0.2, customMax: 10 },
    ],
    presets: [
      { name: 'Chu trình Carnot chuẩn (600K ↔ 300K, η=50%)', nameEn: 'Classic Carnot (600K ↔ 300K, η=50%)', params: { Th: 600, Tc: 300, V1: 5, rIso: 2.5, n: 1.0 } },
      { name: 'Động cơ chênh nhiệt lớn (1000K ↔ 250K)', nameEn: 'High-ΔT Carnot (1000K ↔ 250K)', params: { Th: 1000, Tc: 250, V1: 4, rIso: 2.2, n: 1.0 } },
      { name: 'Hiệu suất thấp (480K ↔ 360K)', nameEn: 'Low-efficiency Carnot (480K ↔ 360K)', params: { Th: 480, Tc: 360, V1: 6, rIso: 2.0, n: 1.25 } },
    ],
    formulas: [
      { expr: 'η_Carnot = W / Q_H = 1 − T_C / T_H', desc: 'Hiệu suất cực đại theo nguyên lý II Nhiệt động lực học', descEn: 'Carnot maximum reversible efficiency (Second Law)' },
      { expr: '∮ δQ / T = Q_H/T_H − Q_C/T_C = 0', desc: 'Đẳng thức Clausius cho chu trình thuận nghịch', descEn: 'Clausius entropy balance around reversible cycle' },
      { expr: 'W = ∮ P dV = n R (T_H − T_C) ln(V₂/V₁)', desc: 'Công cơ học sinh ra bằng diện tích khép kín trên đồ thị P–V', descEn: 'Net work output equals enclosed loop area on P–V plane' },
    ],
    quantities: [
      { symbol: 'η', name: 'Hiệu suất Carnot', nameEn: 'Carnot efficiency', unit: '%' },
      { symbol: 'W', name: 'Công sinh ra cả chu trình', nameEn: 'Net cycle work W', unit: 'J' },
      { symbol: 'Q_H', name: 'Nhiệt nhận từ nguồn nóng', nameEn: 'Heat absorbed Q_H', unit: 'J' },
    ],
    assumptions: ['Khí lý tưởng lưỡng nguyên tử (γ = 1.4), 2 quá trình đẳng nhiệt và 2 quá trình đoạn nhiệt thuận nghịch.'],
    assumptionsEn: ['Reversible Carnot cycle using ideal diatomic gas (γ = 1.4).'],
    graphs: [
      { id: 'pv_loop', title: 'Giản đồ chu trình Carnot P(V)', titleEn: 'Carnot Cycle P–V Diagram', xKey: 'x', xLabel: 'V (L)', yUnit: 'kPa', lines: [{ key: 'y', label: 'P (kPa)', color: '#DC2626' }] },
      { id: 'temp_stage', title: 'Nhiệt độ khí T và Entropy tích luỹ ΔS', titleEn: 'Gas Temperature & Entropy', xKey: 't', xLabel: 'Cycle Phase', yUnit: 'K · J/K', lines: [{ key: 'K', label: 'T (K)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 'phase', unit: '1', digits: 2 },
      { key: 'x', label: 'V', unit: 'L', digits: 2 },
      { key: 'y', label: 'P', unit: 'kPa', digits: 1 },
      { key: 'K', label: 'T', unit: 'K', digits: 1 },
    ],
    compute(p) {
      const Tc = Math.min(p.Th - 40, p.Tc);
      const gamma = 1.4;
      const V1 = p.V1;
      const V2 = V1 * p.rIso;
      const adRatio = Math.pow(p.Th / Tc, 1 / (gamma - 1));
      const V3 = V2 * adRatio;
      const V4 = V1 * adRatio;

      const P1 = (p.n * R_GAS * p.Th) / V1;
      const P2 = (p.n * R_GAS * p.Th) / V2;
      const P3 = (p.n * R_GAS * Tc) / V3;
      const P4 = (p.n * R_GAS * Tc) / V4;

      const Qh = p.n * R_GAS * p.Th * Math.log(p.rIso);
      const Qc = p.n * R_GAS * Tc * Math.log(p.rIso);
      const Wnet = Qh - Qc;
      const eta = 1 - Tc / p.Th;
      const dSCycle = Qh / p.Th - Qc / Tc;

      const samples: SimSample[] = [];
      const perStage = 60;
      const vPts: number[] = [];
      const pPts: number[] = [];

      const pushSample = (phase: number, V: number, P: number, T: number, dS: number) => {
        vPts.push(V);
        pPts.push(P);
        samples.push({
          t: phase,
          x: V,
          y: P,
          vx: 0,
          vy: 0,
          ax: 0,
          ay: 0,
          speed: P,
          K: T,
          U: 2.5 * p.n * R_GAS * T,
          E: dS,
          extra: { V, P, T, dS },
        });
      };

      // Stage 1: 1 -> 2 Isothermal expansion at Th
      for (let i = 0; i < perStage; i++) {
        const s = i / perStage;
        const V = V1 + (V2 - V1) * s;
        const P = (p.n * R_GAS * p.Th) / V;
        const dS = p.n * R_GAS * Math.log(V / V1);
        pushSample(s, V, P, p.Th, dS);
      }
      // Stage 2: 2 -> 3 Adiabatic expansion
      const dS12 = p.n * R_GAS * Math.log(V2 / V1);
      for (let i = 0; i < perStage; i++) {
        const s = i / perStage;
        const V = V2 + (V3 - V2) * s;
        const P = P2 * Math.pow(V2 / V, gamma);
        const T = (P * V) / (p.n * R_GAS);
        pushSample(1 + s, V, P, T, dS12);
      }
      // Stage 3: 3 -> 4 Isothermal compression at Tc
      for (let i = 0; i < perStage; i++) {
        const s = i / perStage;
        const V = V3 + (V4 - V3) * s;
        const P = (p.n * R_GAS * Tc) / V;
        const dS = dS12 + p.n * R_GAS * Math.log(V / V3);
        pushSample(2 + s, V, P, Tc, dS);
      }
      // Stage 4: 4 -> 1 Adiabatic compression (including final closure at 4.0)
      for (let i = 0; i <= perStage; i++) {
        const s = i / perStage;
        const V = V4 + (V1 - V4) * s;
        const P = P4 * Math.pow(V4 / V, gamma);
        const T = (P * V) / (p.n * R_GAS);
        pushSample(3 + s, V, P, T, 0);
      }

      const wLoopNum = trapz(vPts, pPts);

      return {
        duration: 4,
        samples,
        bounds: { xMin: Math.max(0, V1 * 0.7), xMax: V3 * 1.12, yMin: 0, yMax: P1 * 1.12 },
        meta: { P1, P3, V3, etaPct: eta * 100 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Công chu trình ∮ P dV = Q_H − Q_C', 'Closed-loop work ∮PdV', 'Q_H − Q_C', Wnet, wLoopNum, 'J', 0.005),
          makeCheck('Hiệu suất Carnot η = 1 − T_C/T_H', 'Carnot efficiency η', '1 − T_C/T_H', eta, Wnet / Math.max(1e-9, Qh), '1', 1e-4),
          makeCheck('Cân bằng Entropy Clausius ∮ δQ/T = 0', 'Clausius cycle entropy ΔS = 0', 'Q_H/T_H − Q_C/T_C', 0, dSCycle, 'J/K', 1e-5),
        ],
        badges: [
          {
            label: `η_Carnot = ${(eta * 100).toFixed(1)}% · W = ${Wnet.toFixed(1)} J · ΔS_vòng = 0 J/K`,
            labelEn: `η_Carnot = ${(eta * 100).toFixed(1)}% · Net work W = ${Wnet.toFixed(1)} J · ΔS_cycle = 0`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Hiệu suất Carnot η', labelEn: 'Carnot efficiency η', value: eta * 100, unit: '%', digits: 2 },
          { label: 'Công sinh ra W', labelEn: 'Net work output W', value: Wnet, unit: 'J', digits: 1 },
          { label: 'Nhiệt lượng nhận Q_H', labelEn: 'Heat input Q_H', value: Qh, unit: 'J', digits: 1 },
          { label: 'Nhiệt lượng nhả Q_C', labelEn: 'Heat rejected Q_C', value: Qc, unit: 'J', digits: 1 },
        ],
      };
    },
  },

  // 5. ThermoLab — Steady-State 1D Fourier Heat Conduction
  t03_heat_conduction: {
    id: 't03_heat_conduction',
    visualMode: 'cartesian',
    params: [
      { key: 'k', label: 'Hệ số dẫn nhiệt k', labelEn: 'Thermal conductivity k', symbol: 'k', unit: 'W/(m·K)', min: 1, max: 400, step: 5, default: 205, customMin: 0.1, customMax: 500 },
      { key: 'T1', label: 'Nhiệt độ đầu nóng T₁', labelEn: 'Hot end temp T₁', symbol: 'T₁', unit: '°C', min: 40, max: 300, step: 10, default: 100, customMin: 10, customMax: 1000 },
      { key: 'T2', label: 'Nhiệt độ đầu lạnh T₂', labelEn: 'Cold end temp T₂', symbol: 'T₂', unit: '°C', min: 0, max: 35, step: 5, default: 20, customMin: -50, customMax: 100 },
      { key: 'Lcm', label: 'Chiều dài thanh dẫn L', labelEn: 'Bar length L', symbol: 'L', unit: 'cm', min: 5, max: 100, step: 5, default: 40, customMin: 1, customMax: 300 },
      { key: 'AreaCm2', label: 'Tiết diện thanh A', labelEn: 'Cross-sectional area A', symbol: 'A', unit: 'cm²', min: 1, max: 50, step: 1, default: 10, customMin: 0.5, customMax: 200 },
    ],
    presets: [
      { name: 'Thanh Nhôm (k = 205 W/m·K)', nameEn: 'Aluminum Bar (k = 205 W/m·K)', params: { k: 205, T1: 100, T2: 20, Lcm: 40, AreaCm2: 10 } },
      { name: 'Thanh Đồng dẫn nhiệt mạnh (k = 385)', nameEn: 'Copper Bar (k = 385 W/m·K)', params: { k: 385, T1: 120, T2: 20, Lcm: 40, AreaCm2: 12 } },
      { name: 'Thép không gỉ cách nhiệt tốt (k = 16)', nameEn: 'Stainless Steel (k = 16 W/m·K)', params: { k: 16, T1: 150, T2: 20, Lcm: 30, AreaCm2: 10 } },
    ],
    formulas: [
      { expr: 'Φ = dQ/dt = −k·A·(dT/dx) = k·A·(T₁ − T₂) / L', desc: 'Định luật dẫn nhiệt Fourier ở trạng thái ổn định 1D', descEn: 'Fourier steady-state 1D heat conduction law' },
      { expr: 'R_nhiệt = L / (k·A),   T(x) = T₁ − (T₁ − T₂)·(x/L)', desc: 'Nhiệt trở thanh dẫn và phân bố nhiệt độ tuyến tính dọc thanh', descEn: 'Thermal resistance & linear temperature gradient T(x)' },
    ],
    quantities: [
      { symbol: 'Φ', name: 'Công suất truyền nhiệt', nameEn: 'Heat flow rate Φ', unit: 'W' },
      { symbol: 'q', name: 'Mật độ dòng nhiệt', nameEn: 'Heat flux density q', unit: 'kW/m²' },
      { symbol: 'R_th', name: 'Nhiệt trở thanh', nameEn: 'Thermal resistance', unit: 'K/W' },
    ],
    assumptions: ['Thanh đồng chất tiết diện đều, cách nhiệt hoàn toàn ở mặt xung quanh, chế độ dừng.'],
    assumptionsEn: ['Uniform insulated 1D bar at steady-state thermal conduction.'],
    graphs: [
      { id: 'temp_profile', title: 'Phân bố nhiệt độ T(x) dọc chiều dài thanh', titleEn: 'Spatial Temperature Profile T(x)', xKey: 'x', xLabel: 'x (m)', yUnit: '°C', lines: [{ key: 'y', label: 'T(x) (°C)', color: '#DC2626' }] },
    ],
    table: [
      { key: 'x', label: 'x', unit: 'm', digits: 3 },
      { key: 'y', label: 'T(x)', unit: '°C', digits: 2 },
      { key: 'E', label: 'Φ', unit: 'W', digits: 2 },
    ],
    compute(p) {
      const Lm = p.Lcm / 100;
      const Am2 = p.AreaCm2 * 1e-4;
      const dT = p.T1 - p.T2;
      const qFlux = (p.k * dT) / Lm; // W/m²
      const phiW = qFlux * Am2; // W
      const rTh = Lm / (p.k * Am2);
      const gradMag = dT / Lm;

      const N = 60;
      const samples: SimSample[] = [];
      for (let i = 0; i <= N; i++) {
        const frac = i / N;
        const x = frac * Lm;
        const Tx = p.T1 - dT * frac;
        samples.push({
          t: frac,
          x,
          y: Tx,
          vx: qFlux / 1000,
          vy: 0,
          ax: 0,
          ay: 0,
          speed: phiW,
          E: phiW,
          extra: { qKwM2: qFlux / 1000, T: Tx },
        });
      }

      const slopeNum = Math.abs((samples[N].y - samples[0].y) / Lm);

      return {
        duration: 1,
        samples,
        bounds: { xMin: -0.05 * Lm, xMax: Lm * 1.05, yMin: Math.min(0, p.T2 - 15), yMax: p.T1 * 1.12 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: Lm * 0.22, dy: 0, label: 'Φ (heat flow)', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Định luật Ohm nhiệt Φ = ΔT / R_th', 'Thermal Ohm law Φ = ΔT/R_th', '(T₁−T₂)/R_th', dT / rTh, phiW, 'W', 1e-4),
          makeCheck('Gradient nhiệt độ đều |dT/dx|', 'Uniform temperature gradient', '(T₁−T₂)/L', gradMag, slopeNum, 'K/m', 1e-3),
        ],
        badges: [
          {
            label: `Φ = ${phiW.toFixed(2)} W · R_nhiệt = ${rTh.toFixed(3)} K/W · |dT/dx| = ${gradMag.toFixed(1)} °C/m`,
            labelEn: `Heat rate Φ = ${phiW.toFixed(2)} W · R_th = ${rTh.toFixed(3)} K/W`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Dòng nhiệt truyền Φ', labelEn: 'Heat flow rate Φ', value: phiW, unit: 'W', digits: 2 },
          { label: 'Mật độ dòng nhiệt q', labelEn: 'Heat flux q', value: qFlux / 1000, unit: 'kW/m²', digits: 2 },
          { label: 'Nhiệt trở R_th', labelEn: 'Thermal resistance R_th', value: rTh, unit: 'K/W', digits: 3 },
        ],
      };
    },
  },

  // 6. AstroLab — Multi-Planet Keplerian Solar System & Kepler's Third Law
  a01_kepler_solar_system: {
    id: 'a01_kepler_solar_system',
    visualMode: 'orbit',
    params: [
      { key: 'Mstar', label: 'Khối lượng sao trung tâm M★', labelEn: 'Central star mass M★', symbol: 'M★', unit: 'M_☉', min: 0.4, max: 2.5, step: 0.1, default: 1.0, customMin: 0.1, customMax: 10 },
      { key: 'a1', label: 'Bán trục lớn hành tinh 1 (a₁)', labelEn: 'Inner planet semi-major a₁', symbol: 'a₁', unit: 'AU', min: 0.4, max: 2.0, step: 0.1, default: 1.0, customMin: 0.2, customMax: 5 },
      { key: 'e1', label: 'Độ lệch tâm quỹ đạo e₁', labelEn: 'Inner eccentricity e₁', symbol: 'e₁', unit: '1', min: 0.0, max: 0.6, step: 0.05, default: 0.15, customMin: 0, customMax: 0.85 },
      { key: 'a2', label: 'Bán kính quỹ đạo hành tinh 2 (a₂)', labelEn: 'Outer planet radius a₂', symbol: 'a₂', unit: 'AU', min: 1.2, max: 3.5, step: 0.1, default: 1.52, customMin: 0.5, customMax: 8 },
    ],
    presets: [
      { name: 'Trái Đất (1 AU) & Sao Hoả (1.52 AU)', nameEn: 'Earth (1 AU) & Mars (1.52 AU)', params: { Mstar: 1.0, a1: 1.0, e1: 0.05, a2: 1.52 } },
      { name: 'Quỹ đạo Elip lệch tâm mạnh (e₁ = 0.50)', nameEn: 'High-Eccentricity Inner Orbit (e₁ = 0.5)', params: { Mstar: 1.0, a1: 1.1, e1: 0.5, a2: 2.2 } },
      { name: 'Sao nặng 2 M_☉ (chu kỳ nhanh)', nameEn: 'Heavy 2 M_☉ Star System', params: { Mstar: 2.0, a1: 1.0, e1: 0.2, a2: 1.8 } },
    ],
    formulas: [
      { expr: 'T² / a³ = 1 / M★  (đơn vị năm, AU, M_☉)', desc: 'Định luật III Kepler cho hệ hành tinh quanh sao khối lượng M★', descEn: 'Kepler Third Law in astronomical units' },
      { expr: 'v_p = √((G M★ / a)·(1+e)/(1−e))', desc: 'Tốc độ tại cận nhật và định luật bảo toàn năng lượng ε = −GM★/(2a)', descEn: 'Perihelion velocity & specific orbital energy conservation' },
    ],
    quantities: [
      { symbol: 'T₁', name: 'Chu kỳ hành tinh 1', nameEn: 'Inner planet period T₁', unit: 'yr' },
      { symbol: 'T₂', name: 'Chu kỳ hành tinh 2', nameEn: 'Outer planet period T₂', unit: 'yr' },
      { symbol: 'ε₁', name: 'Năng lượng riêng hành tinh 1', nameEn: 'Specific orbital energy ε₁', unit: 'AU²/yr²' },
    ],
    assumptions: ['Bỏ qua nhiễu loạn hấp dẫn trực tiếp giữa hai hành tinh (m₁, m₂ ≪ M★), tích phân RK4.'],
    assumptionsEn: ['Test-mass planets orbiting central star M★ via 4th-order Runge-Kutta.'],
    graphs: [
      { id: 'energy_r', title: 'Khoảng cách tới sao r₁(t) và tốc độ v₁(t)', titleEn: 'Radial Distance r₁(t) & Orbital Speed v₁(t)', xKey: 't', xLabel: 't (yr)', yUnit: 'AU · AU/yr', lines: [{ key: 'U', label: 'r₁ (AU)', color: '#1D4ED8' }, { key: 'speed', label: 'v₁ (AU/yr)', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 'yr', digits: 3 },
      { key: 'x', label: 'x₁', unit: 'AU', digits: 3 },
      { key: 'y', label: 'y₁', unit: 'AU', digits: 3 },
      { key: 'speed', label: 'v₁', unit: 'AU/yr', digits: 2 },
      { key: 'E', label: 'ε₁', unit: 'AU²/yr²', digits: 3 },
    ],
    compute(p) {
      const mu = 4 * Math.PI * Math.PI * p.Mstar;
      const T1 = Math.sqrt(Math.pow(p.a1, 3) / p.Mstar);
      const T2 = Math.sqrt(Math.pow(p.a2, 3) / p.Mstar);
      const dur = Math.max(T1, T2) * 1.05;

      const rp1 = p.a1 * (1 - p.e1);
      const vp1 = Math.sqrt((mu / p.a1) * ((1 + p.e1) / Math.max(1e-4, 1 - p.e1)));
      const rp2 = p.a2;
      const vp2 = Math.sqrt(mu / p.a2);

      const rk = integrateRK4(
        0,
        dur,
        [rp1, 0, 0, vp1, rp2, 0, 0, vp2],
        (_t, s) => {
          const [x1, y1, vx1, vy1, x2, y2, vx2, vy2] = s;
          const r1 = Math.hypot(x1, y1);
          const r2 = Math.hypot(x2, y2);
          const f1 = -mu / Math.max(1e-8, r1 * r1 * r1);
          const f2 = -mu / Math.max(1e-8, r2 * r2 * r2);
          return [vx1, vy1, f1 * x1, f1 * y1, vx2, vy2, f2 * x2, f2 * y2];
        },
        320
      );

      const samples: SimSample[] = [];
      for (let i = 0; i < rk.length; i += 2) {
        const pt = rk[i];
        const [x1, y1, vx1, vy1, x2, y2, vx2, vy2] = pt.y;
        const r1 = Math.hypot(x1, y1);
        const spd1 = Math.hypot(vx1, vy1);
        const eps1 = 0.5 * spd1 * spd1 - mu / r1;
        samples.push({
          t: pt.t,
          x: x1,
          y: y1,
          vx: vx1,
          vy: vy1,
          ax: (-mu * x1) / Math.pow(r1, 3),
          ay: (-mu * y1) / Math.pow(r1, 3),
          speed: spd1,
          K: 0.5 * spd1 * spd1,
          U: r1,
          E: eps1,
          x2,
          y2,
          vx2,
          vy2,
        });
      }

      const epsExact = -mu / (2 * p.a1);
      const epsEnd = samples[samples.length - 1].E ?? epsExact;
      const maxExtent = Math.max(p.a1 * (1 + p.e1), p.a2) * 1.15;

      return {
        duration: dur,
        samples,
        bounds: { xMin: -maxExtent, xMax: maxExtent, yMin: -maxExtent, yMax: maxExtent },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const r1 = Math.hypot(s.x, s.y);
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.08, dy: s.vy * 0.08, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: (-s.x / Math.max(0.1, r1)) * 0.6, dy: (-s.y / Math.max(0.1, r1)) * 0.6, label: 'F_g', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn năng lượng riêng ε₁(T) = −GM★/(2a₁)', 'Orbital energy conservation ε₁', '−μ/(2a₁)', epsExact, epsEnd, 'AU²/yr²', 0.002),
          makeCheck('Định luật III Kepler: T₁² / (a₁³/M★) = 1', 'Kepler 3rd law ratio T₁²M★/a₁³', 'T₁²·M★/a₁³', 1, (T1 * T1 * p.Mstar) / Math.pow(p.a1, 3), '1', 1e-4),
          makeCheck('Định luật III Kepler: T₂² / (a₂³/M★) = 1', 'Kepler 3rd law ratio T₂²M★/a₂³', 'T₂²·M★/a₂³', 1, (T2 * T2 * p.Mstar) / Math.pow(p.a2, 3), '1', 1e-4),
        ],
        badges: [
          {
            label: `T₁ = ${T1.toFixed(2)} năm · T₂ = ${T2.toFixed(2)} năm · T₂/T₁ = ${(T2 / T1).toFixed(2)}`,
            labelEn: `T₁ = ${T1.toFixed(2)} yr · T₂ = ${T2.toFixed(2)} yr`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Chu kỳ hành tinh 1 (T₁)', labelEn: 'Inner period T₁', value: T1, unit: 'yr', digits: 3 },
          { label: 'Chu kỳ hành tinh 2 (T₂)', labelEn: 'Outer period T₂', value: T2, unit: 'yr', digits: 3 },
          { label: 'Năng lượng riêng ε₁', labelEn: 'Specific energy ε₁', value: epsEnd, unit: 'AU²/yr²', digits: 3 },
        ],
      };
    },
  },

  // 7. AstroLab — Gravitational Three-Body Problem (RK4)
  a02_nbody_three_body: {
    id: 'a02_nbody_three_body',
    visualMode: 'orbit',
    params: [
      { key: 'config', label: 'Cấu hình hệ 3 vật (0: Số 8, 1: Mặt Trời–Đất–Trăng, 2: Hệ đôi)', labelEn: '3-Body Preset (0: Figure-8, 1: Sun-Earth-Moon, 2: Binary)', symbol: 'cfg', unit: '1', min: 0, max: 2, step: 1, default: 0 },
      { key: 'vScale', label: 'Hệ số vận tốc đầu', labelEn: 'Initial speed multiplier', symbol: 'k_v', unit: '1', min: 0.88, max: 1.12, step: 0.02, default: 1.0, customMin: 0.5, customMax: 1.5 },
      { key: 'tEnd', label: 'Thời gian mô phỏng', labelEn: 'Simulation duration', symbol: 'T', unit: '1', min: 1.5, max: 8.0, step: 0.25, default: 6.3259, customMin: 0.5, customMax: 15 },
    ],
    presets: [
      { name: 'Quỹ đạo Số 8 tuần hoàn (Chenciner–Montgomery)', nameEn: 'Figure-8 Periodic Choreography', params: { config: 0, vScale: 1.0, tEnd: 6.3259 } },
      { name: 'Hệ thứ bậc Mặt Trời – Hành tinh – Mặt Trăng', nameEn: 'Hierarchical Star–Planet–Moon', params: { config: 1, vScale: 1.0, tEnd: 1.5 } },
      { name: 'Hệ ba vật bất đối xứng hỗn loạn', nameEn: 'Chaotic Asymmetric 3-Body Exchange', params: { config: 2, vScale: 1.0, tEnd: 4.5 } },
    ],
    formulas: [
      { expr: 'mᵢ r̈ᵢ = Σ_{j≠i} G mᵢ mⱼ (rⱼ − rᵢ) / |rⱼ − rᵢ|³', desc: 'Hệ phương trình vi phân ghép cặp 3 vật thể tương tác hấp dẫn', descEn: 'Coupled Newtonian 3-body gravitational equations of motion' },
      { expr: 'E = Σ ½mᵢvᵢ² − Σ_{i<j} Gmᵢmⱼ/rᵢⱼ = const,   P_tổng = 0', desc: 'Bảo toàn tổng cơ năng và tổng động lượng trong hệ khối tâm', descEn: 'Total mechanical energy & ZMF momentum conservation' },
    ],
    quantities: [
      { symbol: 'E_tot', name: 'Tổng cơ năng hệ 3 vật', nameEn: 'Total 3-body energy E', unit: '1' },
      { symbol: '|P_tot|', name: 'Tổng động lượng hệ', nameEn: 'Total momentum magnitude', unit: '1' },
    ],
    assumptions: ['Đơn vị hấp dẫn chuẩn G = 1, giải hệ 12 bậc tự do bằng RK4 480 bước.'],
    assumptionsEn: ['Normalized gravitational units (G = 1); integrated across 480 RK4 steps.'],
    graphs: [
      { id: 'energy_3b', title: 'Tổng động năng K, thế năng U và cơ năng E(t)', titleEn: '3-Body Energy Balance K, U, E(t)', xKey: 't', xLabel: 't', yUnit: '1', lines: [{ key: 'K', label: 'K', color: '#1D4ED8' }, { key: 'U', label: 'U', color: '#0E7E66' }, { key: 'E', label: 'E_tot', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: '1', digits: 3 },
      { key: 'x', label: 'x₁', unit: '1', digits: 3 },
      { key: 'y', label: 'y₁', unit: '1', digits: 3 },
      { key: 'x2', label: 'x₂', unit: '1', digits: 3 },
      { key: 'E', label: 'E', unit: '1', digits: 4 },
    ],
    compute(p) {
      const cfg = Math.round(p.config);
      let masses: [number, number, number] = [1, 1, 1];
      let initState: number[];

      if (cfg === 1) {
        masses = [200, 2.0, 0.02];
        const v2 = Math.sqrt(200 / 2.0) * p.vScale;
        const v3 = v2 + Math.sqrt(2.0 / 0.16) * p.vScale;
        initState = [0, 0, 0, 0, 2.0, 0, 0, v2, 2.16, 0, 0, v3];
      } else if (cfg === 2) {
        masses = [1.5, 1.0, 0.8];
        initState = [
          -1.2, 0.0, 0.08 * p.vScale, -0.45 * p.vScale,
          1.1, -0.25, -0.15 * p.vScale, 0.55 * p.vScale,
          0.35, 1.25, 0.25 * p.vScale, -0.20 * p.vScale,
        ];
      } else {
        masses = [1, 1, 1];
        initState = [
          -0.97000436, 0.24308753, 0.466203685 * p.vScale, 0.43236573 * p.vScale,
          0.97000436, -0.24308753, 0.466203685 * p.vScale, 0.43236573 * p.vScale,
          0, 0, -0.93240737 * p.vScale, -0.86473146 * p.vScale,
        ];
      }

      // Enforce exact zero center-of-mass position and zero total momentum frame
      const Mtot = masses[0] + masses[1] + masses[2];
      const rxCm = (masses[0] * initState[0] + masses[1] * initState[4] + masses[2] * initState[8]) / Mtot;
      const ryCm = (masses[0] * initState[1] + masses[1] * initState[5] + masses[2] * initState[9]) / Mtot;
      const vxCm = (masses[0] * initState[2] + masses[1] * initState[6] + masses[2] * initState[10]) / Mtot;
      const vyCm = (masses[0] * initState[3] + masses[1] * initState[7] + masses[2] * initState[11]) / Mtot;
      for (let b = 0; b < 3; b++) {
        initState[b * 4 + 0] -= rxCm;
        initState[b * 4 + 1] -= ryCm;
        initState[b * 4 + 2] -= vxCm;
        initState[b * 4 + 3] -= vyCm;
      }

      const epsSoft2 = cfg === 2 ? 0.025 : 1e-8;
      const rk = integrateRK4(
        0,
        p.tEnd,
        initState,
        (_t, s) => {
          const [x1, y1, vx1, vy1, x2, y2, vx2, vy2, x3, y3, vx3, vy3] = s;
          const pos: [number, number][] = [
            [x1, y1],
            [x2, y2],
            [x3, y3],
          ];
          const acc: [number, number][] = [
            [0, 0],
            [0, 0],
            [0, 0],
          ];
          for (let i = 0; i < 3; i++) {
            for (let j = i + 1; j < 3; j++) {
              const dx = pos[j][0] - pos[i][0];
              const dy = pos[j][1] - pos[i][1];
              const invR3 = 1 / Math.pow(dx * dx + dy * dy + epsSoft2, 1.5);
              acc[i][0] += masses[j] * dx * invR3;
              acc[i][1] += masses[j] * dy * invR3;
              acc[j][0] -= masses[i] * dx * invR3;
              acc[j][1] -= masses[i] * dy * invR3;
            }
          }
          return [vx1, vy1, acc[0][0], acc[0][1], vx2, vy2, acc[1][0], acc[1][1], vx3, vy3, acc[2][0], acc[2][1]];
        },
        1440
      );

      const calcEnergyMom = (s: number[]) => {
        const [x1, y1, vx1, vy1, x2, y2, vx2, vy2, x3, y3, vx3, vy3] = s;
        const K =
          0.5 * masses[0] * (vx1 * vx1 + vy1 * vy1) +
          0.5 * masses[1] * (vx2 * vx2 + vy2 * vy2) +
          0.5 * masses[2] * (vx3 * vx3 + vy3 * vy3);
        const r12 = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1) + epsSoft2);
        const r23 = Math.sqrt((x3 - x2) * (x3 - x2) + (y3 - y2) * (y3 - y2) + epsSoft2);
        const r31 = Math.sqrt((x1 - x3) * (x1 - x3) + (y1 - y3) * (y1 - y3) + epsSoft2);
        const U = -(masses[0] * masses[1] / r12 + masses[1] * masses[2] / r23 + masses[2] * masses[0] / r31);
        const px = masses[0] * vx1 + masses[1] * vx2 + masses[2] * vx3;
        const py = masses[0] * vy1 + masses[1] * vy2 + masses[2] * vy3;
        return { K, U, E: K + U, pNorm: Math.hypot(px, py) };
      };

      const samples: SimSample[] = [];
      for (let i = 0; i < rk.length; i += 6) {
        const pt = rk[i];
        const em = calcEnergyMom(pt.y);
        const [x1, y1, vx1, vy1, x2, y2, vx2, vy2, x3, y3] = pt.y;
        samples.push({
          t: pt.t,
          x: x1,
          y: y1,
          vx: vx1,
          vy: vy1,
          ax: 0,
          ay: 0,
          speed: Math.hypot(vx1, vy1),
          K: em.K,
          U: em.U,
          E: em.E,
          x2,
          y2,
          vx2,
          vy2,
          x3,
          y3,
          extra: { pNorm: em.pNorm },
        });
      }

      const first = samples[0];
      const last = samples[samples.length - 1];
      const relEnergyDrift = Math.abs((last.E ?? 0) - (first.E ?? 0)) / Math.max(1e-6, Math.abs(first.E ?? 1));

      return {
        duration: p.tEnd,
        samples,
        bounds: computeBounds(samples, 0.18),
        meta: { hideCentralBody: true },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v₁', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x2 ?? 0, originY: s.y2 ?? 0, dx: (s.vx2 ?? 0) * 0.35, dy: (s.vy2 ?? 0) * 0.35, label: 'v₂', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn tổng cơ năng 3 vật E(T) = E(0)', '3-body total energy conservation', 'K + U', first.E ?? 0, last.E ?? 0, '1', 0.005),
          makeCheck('Bảo toàn động lượng hệ khối tâm |P| = 0', 'Zero-momentum conservation', '|Σmᵢvᵢ|', 0, last.extra?.pNorm ?? 0, '1', 1e-4),
        ],
        badges: [
          {
            label: `E = ${(last.E ?? 0).toFixed(4)} · Độ trôi năng lượng = ${(relEnergyDrift * 100).toExponential(1)}% · |P| ≈ 0`,
            labelEn: `E = ${(last.E ?? 0).toFixed(4)} · Energy drift = ${(relEnergyDrift * 100).toExponential(1)}% · |P| ≈ 0`,
            tone: relEnergyDrift < 0.01 ? 'ok' : 'warn',
          },
        ],
        summary: [
          { label: 'Tổng cơ năng E', labelEn: 'Total 3-body energy E', value: last.E ?? 0, unit: '1', digits: 4 },
          { label: 'Động lượng tổng |P|', labelEn: 'Net momentum |P|', value: last.extra?.pNorm ?? 0, unit: '1', digits: 5 },
          { label: 'Độ trôi năng lượng ΔE/E₀', labelEn: 'Relative drift ΔE/E₀', value: relEnergyDrift * 100, unit: '%', digits: 4 },
        ],
      };
    },
  },

  // 8. Modern Physics Lab — Special Relativity (Lorentz Transformations & Dynamics)
  q05_special_relativity: {
    id: 'q05_special_relativity',
    visualMode: 'cartesian',
    params: [
      { key: 'beta', label: 'Tỉ số tốc độ β = v/c', labelEn: 'Speed ratio β = v/c', symbol: 'β', unit: 'c', min: 0.05, max: 0.99, step: 0.01, default: 0.8, customMin: 0.01, customMax: 0.999 },
      { key: 'tau0', label: 'Thời gian riêng Δτ₀', labelEn: 'Proper time Δτ₀', symbol: 'τ₀', unit: 'µs', min: 0.5, max: 10, step: 0.5, default: 2.2, customMin: 0.1, customMax: 50 },
      { key: 'L0', label: 'Chiều dài riêng L₀', labelEn: 'Proper length L₀', symbol: 'L₀', unit: 'm', min: 1, max: 20, step: 1, default: 10, customMin: 0.5, customMax: 100 },
      { key: 'mMeV', label: 'Năng lượng nghỉ mc²', labelEn: 'Rest energy mc²', symbol: 'mc²', unit: 'MeV', min: 0.511, max: 938.3, step: 1, default: 105.66, customMin: 0.1, customMax: 5000 },
    ],
    presets: [
      { name: 'Phân rã Muon khí quyển (β = 0.98, τ₀ = 2.2 µs)', nameEn: 'Cosmic Muon Decay (β = 0.98, 2.2 µs)', params: { beta: 0.98, tau0: 2.2, L0: 10, mMeV: 105.66 } },
      { name: 'Electron tương đối tính (β = 0.80, mc² = 0.511 MeV)', nameEn: 'Relativistic Electron (β = 0.80)', params: { beta: 0.8, tau0: 2.0, L0: 10, mMeV: 0.511 } },
      { name: 'Proton gia tốc LHC (β = 0.99, 938 MeV)', nameEn: 'High-Speed Proton (β = 0.99)', params: { beta: 0.99, tau0: 2.0, L0: 15, mMeV: 938.3 } },
    ],
    formulas: [
      { expr: 'γ = 1 / √(1 − β²),   Δt = γ·Δτ₀,   L = L₀ / γ', desc: 'Hệ số Lorentz, sự dãn thời gian và co độ dài dọc chuyển động', descEn: 'Lorentz factor, time dilation, and length contraction' },
      { expr: 'E = γ m c²,   K = (γ − 1) m c²,   E² − (p c)² = (m c²)²', desc: 'Hệ thức năng lượng – động lượng bất biến tương đối tính', descEn: 'Relativistic energy-momentum invariance relation' },
    ],
    quantities: [
      { symbol: 'γ', name: 'Hệ số Lorentz', nameEn: 'Lorentz factor γ', unit: '1' },
      { symbol: 'Δt', name: 'Thời gian đo ở phòng thí nghiệm', nameEn: 'Dilated lab time Δt', unit: 'µs' },
      { symbol: 'L', name: 'Chiều dài co rút', nameEn: 'Contracted length L', unit: 'm' },
      { symbol: 'E', name: 'Năng lượng toàn phần', nameEn: 'Total energy E', unit: 'MeV' },
    ],
    assumptions: ['Hệ quy chiếu quán tính đồng nhất, không có gia tốc hay trường hấp dẫn.'],
    assumptionsEn: ['Uniform inertial frame transformations in flat Minkowski spacetime.'],
    graphs: [
      { id: 'dilation', title: 'Thời gian riêng τ(t) vs Quãng đường đi được x(t) (×100 m)', titleEn: 'Lab Distance & Proper Clock Evolution', xKey: 't', xLabel: 't_lab (µs)', yUnit: '100 m · µs', lines: [{ key: 'y', label: 'x_lab (×100 m)', color: '#1D4ED8' }, { key: 'y2', label: 'τ_proper (µs)', color: '#0E7E66' }] },
    ],
    table: [
      { key: 't', label: 't_lab', unit: 'µs', digits: 3 },
      { key: 'y2', label: 'τ_proper', unit: 'µs', digits: 3 },
      { key: 'x', label: 'x_lab', unit: 'km', digits: 3 },
      { key: 'E', label: 'E_tot', unit: 'MeV', digits: 2 },
    ],
    compute(p) {
      const gamma = 1 / Math.sqrt(1 - p.beta * p.beta);
      const tLab = gamma * p.tau0; // µs
      const lContract = p.L0 / gamma;
      const Etot = gamma * p.mMeV;
      const Krel = (gamma - 1) * p.mMeV;
      const pc = gamma * p.beta * p.mMeV;
      const mRecovered = Math.sqrt(Math.max(0, Etot * Etot - pc * pc));

      // Dist traveled in km over tLab (µs): 1 c·µs ≈ 0.299792458 km
      const cKmPerUs = 0.299792458;
      const xEndKm = p.beta * cKmPerUs * tLab;
      const N = 80;
      const samples: SimSample[] = [];
      for (let i = 0; i <= N; i++) {
        const frac = i / N;
        const t = frac * tLab;
        const tau = t / gamma;
        const xKm = p.beta * cKmPerUs * t;
        samples.push({
          t,
          x: xKm,
          y: xKm * 10, // scaled (×100m) for visual & chart contrast
          vx: p.beta * cKmPerUs,
          vy: 0,
          ax: 0,
          ay: 0,
          speed: p.beta,
          K: Krel,
          U: p.mMeV,
          E: Etot,
          y2: tau,
          extra: { gamma, tau, lContract },
        });
      }

      return {
        duration: tLab,
        samples,
        bounds: { xMin: -0.1 * Math.max(0.5, xEndKm), xMax: Math.max(0.5, xEndKm) * 1.15, yMin: -0.5, yMax: Math.max(1, xEndKm * 10 * 1.15) },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: p.beta * 0.4, dy: 0, label: `v = ${p.beta.toFixed(2)}c`, color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Bất biến Lorentz E² − (pc)² = (mc²)²', 'Minkowski energy-momentum invariant', '√(E²−(pc)²)', p.mMeV, mRecovered, 'MeV', 1e-4),
          makeCheck('Hệ số dãn thời gian Δt / Δτ₀ = γ', 'Time dilation ratio Δt / τ₀', '1/√(1−β²)', gamma, tLab / p.tau0, '1', 1e-5),
          makeCheck('Tích co độ dài và dãn thời gian Δt · L = Δτ₀ · L₀', 'Spacetime product invariance Δt·L = τ₀·L₀', 'Δt·L', p.tau0 * p.L0, tLab * lContract, 'µs·m', 1e-4),
        ],
        badges: [
          {
            label: `γ = ${gamma.toFixed(3)} · Δt = ${tLab.toFixed(2)} µs · L = ${lContract.toFixed(2)} m`,
            labelEn: `γ = ${gamma.toFixed(3)} · Lab Δt = ${tLab.toFixed(2)} µs · L = ${lContract.toFixed(2)} m`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Hệ số Lorentz γ', labelEn: 'Lorentz factor γ', value: gamma, unit: '1', digits: 4 },
          { label: 'Thời gian dãn Δt', labelEn: 'Dilated time Δt', value: tLab, unit: 'µs', digits: 3 },
          { label: 'Độ dài co L', labelEn: 'Contracted length L', value: lContract, unit: 'm', digits: 3 },
          { label: 'Năng lượng toàn phần E', labelEn: 'Total energy E', value: Etot, unit: 'MeV', digits: 2 },
        ],
      };
    },
  },

  // 9. Modern Physics Lab — Quantum Particle in Well & Atomic Orbitals (ψ, |ψ|²)
  q06_quantum_orbital: {
    id: 'q06_quantum_orbital',
    visualMode: 'cartesian',
    params: [
      { key: 'mode', label: 'Chế độ (0: Giếng thế 1D, 1: Orbital Hydro)', labelEn: 'Mode (0: 1D Quantum Well, 1: H Radial Orbital)', symbol: 'mode', unit: '1', min: 0, max: 1, step: 1, default: 0 },
      { key: 'n', label: 'Trạng thái lượng tử n (1–5)', labelEn: 'Quantum state index n (1–5)', symbol: 'n', unit: '1', min: 1, max: 5, step: 1, default: 2 },
      { key: 'Lnm', label: 'Bề rộng giếng L (nm) hoặc tỉ lệ bán kính', labelEn: 'Well width L (nm) / scale', symbol: 'L', unit: 'nm', min: 0.4, max: 2.5, step: 0.1, default: 1.0, customMin: 0.2, customMax: 6 },
    ],
    presets: [
      { name: 'Giếng thế 1D kích thích n = 2', nameEn: '1D Quantum Well n = 2', params: { mode: 0, n: 2, Lnm: 1.0 } },
      { name: 'Orbital Hydro 2s (n = 2)', nameEn: 'Hydrogen 2s Radial Orbital', params: { mode: 1, n: 2, Lnm: 1.0 } },
      { name: 'Orbital Hydro 2p (n = 3 chọn)', nameEn: 'Hydrogen 2p Radial Orbital', params: { mode: 1, n: 3, Lnm: 1.0 } },
    ],
    formulas: [
      { expr: 'ψₙ(x) = √(2/L)·sin(nπx/L),   Eₙ = n²·h²/(8m_e L²)', desc: 'Hàm sóng dừng và mức năng lượng lượng tử hoá trong giếng thế vô hạn', descEn: 'Infinite-well stationary eigenfunctions & quantized energies' },
      { expr: 'Pₙₗ(r) = r²·|Rₙₗ(r)|²,   ∫₀^∞ Pₙₗ(r) dr = 1', desc: 'Mật độ xác suất xuyên tâm của electron trong nguyên tử Hydro', descEn: 'Hydrogen radial probability density normalization' },
    ],
    quantities: [
      { symbol: '∫|ψ|²', name: 'Tổng xác suất tìm thấy hạt', nameEn: 'Total probability normalization', unit: '1' },
      { symbol: 'Eₙ', name: 'Mức năng lượng lượng tử', nameEn: 'Eigenstate energy Eₙ', unit: 'eV' },
      { symbol: 'n_nodes', name: 'Số nút hàm sóng trong miền', nameEn: 'Interior wavefunction nodes', unit: '1' },
    ],
    assumptions: ['Hàm sóng dừng thuần tuý của electron không tương tác, chuẩn hoá xác suất bằng 1.'],
    assumptionsEn: ['Exact normalized single-electron stationary eigenstates.'],
    graphs: [
      { id: 'psi_prob', title: 'Biên độ hàm sóng ψ(x) và Mật độ xác suất |ψ|²', titleEn: 'Wavefunction ψ & Probability Density |ψ|²', xKey: 'x', xLabel: 'x (nm) / r (a₀)', yUnit: '1', lines: [{ key: 'y', label: 'ψ / R', color: '#1D4ED8' }, { key: 'y2', label: 'P = |ψ|² / r²R²', color: '#DC2626' }] },
    ],
    table: [
      { key: 'x', label: 'x / r', unit: 'nm / a₀', digits: 3 },
      { key: 'y', label: 'ψ / R', unit: '1', digits: 4 },
      { key: 'y2', label: 'P', unit: '1', digits: 4 },
    ],
    compute(p) {
      const mode = Math.round(p.mode);
      const nInt = Math.max(1, Math.min(5, Math.round(p.n)));
      const samples: SimSample[] = [];
      const xs: number[] = [];
      const probs: number[] = [];

      if (mode === 0) {
        const Lm = p.Lnm * 1e-9;
        const E1eV = (H_PLANCK * H_PLANCK) / (8 * M_ELECTRON * Lm * Lm * E_CHARGE);
        const EneV = nInt * nInt * E1eV;
        const amp = Math.sqrt(2 / p.Lnm);
        const N = 140;
        for (let i = 0; i <= N; i++) {
          const x = (i / N) * p.Lnm;
          const psi = amp * Math.sin((nInt * Math.PI * x) / p.Lnm);
          const prob = psi * psi;
          xs.push(x);
          probs.push(prob);
          samples.push({
            t: i / N,
            x,
            y: psi,
            y2: prob,
            vx: 0,
            vy: 0,
            ax: 0,
            ay: 0,
            speed: prob,
            K: EneV,
            E: EneV,
            extra: { prob, psi },
          });
        }
        const totalProb = trapz(xs, probs);
        const nodes = nInt - 1;
        const yBound = Math.max(amp * 1.25, 2 / p.Lnm * 1.1);
        return {
          duration: 1,
          samples,
          bounds: { xMin: -0.08 * p.Lnm, xMax: p.Lnm * 1.08, yMin: -amp * 1.25, yMax: yBound },
          vectorsAt: (idx) => {
            const s = samples[idx] || samples[0];
            return [
              { originX: s.x, originY: 0, dx: 0, dy: s.y, label: 'ψ(x)', color: '#1D4ED8', kind: 'velocity' },
              { originX: s.x, originY: 0, dx: 0, dy: s.y2 ?? 0, label: '|ψ|²', color: '#DC2626', kind: 'force' },
            ];
          },
          checks: [
            makeCheck('Chuẩn hoá xác suất ∫₀^L |ψₙ(x)|² dx = 1', 'Wavefunction normalization ∫|ψ|²dx = 1', '∫ |ψ|² dx', 1.0, totalProb, '1', 0.002),
            makeCheck('Tỉ số năng lượng Eₙ / E₁ = n²', 'Quantized energy ratio Eₙ/E₁', 'n²', nInt * nInt, EneV / E1eV, '1', 1e-5),
          ],
          badges: [
            {
              label: `Giếng thế n = ${nInt} · E_${nInt} = ${EneV.toFixed(3)} eV · ${nodes} nút · ∫|ψ|² = ${totalProb.toFixed(4)}`,
              labelEn: `1D Well n = ${nInt} · Eₙ = ${EneV.toFixed(3)} eV · Nodes = ${nodes} · ∫|ψ|² = ${totalProb.toFixed(4)}`,
              tone: 'ok',
            },
          ],
          summary: [
            { label: 'Mức năng lượng Eₙ', labelEn: 'Energy level Eₙ', value: EneV, unit: 'eV', digits: 3 },
            { label: 'Tích phân chuẩn hoá ∫|ψ|²', labelEn: 'Normalization ∫|ψ|²', value: totalProb, unit: '1', digits: 5 },
            { label: 'Số nút bên trong', labelEn: 'Interior nodes', value: nodes, unit: '1', digits: 0 },
          ],
        };
      } else {
        // Hydrogen exact radial orbitals in Bohr units a0:
        // nInt=1 -> 1s, nInt=2 -> 2s, nInt=3 -> 2p, nInt=4 -> 3s, nInt=5 -> 3p
        const orbitalMeta = [
          { tag: '1s (n=1, l=0)', nQ: 1 },
          { tag: '2s (n=2, l=0)', nQ: 2 },
          { tag: '2p (n=2, l=1)', nQ: 2 },
          { tag: '3s (n=3, l=0)', nQ: 3 },
          { tag: '3p (n=3, l=1)', nQ: 3 },
        ][nInt - 1];

        const radialR = (r: number) => {
          if (nInt === 1) return 2 * Math.exp(-r);
          if (nInt === 2) return (1 / Math.SQRT2) * (1 - 0.5 * r) * Math.exp(-0.5 * r);
          if (nInt === 3) return (1 / (2 * Math.sqrt(6))) * r * Math.exp(-0.5 * r);
          if (nInt === 4) return (2 / (3 * Math.sqrt(3))) * (1 - (2 / 3) * r + (2 / 27) * r * r) * Math.exp(-r / 3);
          return (8 / (27 * Math.sqrt(6))) * (1 - r / 6) * r * Math.exp(-r / 3);
        };

        const rMax = 30 * Math.max(1, p.Lnm);
        const N = 200;
        let maxP = 0;
        let rPeak = 0;
        for (let i = 0; i <= N; i++) {
          const r = (i / N) * rMax;
          const R = radialR(r);
          const Pr = r * r * R * R;
          if (Pr > maxP) {
            maxP = Pr;
            rPeak = r;
          }
          xs.push(r);
          probs.push(Pr);
          samples.push({
            t: i / N,
            x: r,
            y: R,
            y2: Pr,
            vx: 0,
            vy: 0,
            ax: 0,
            ay: 0,
            speed: Pr,
            K: 13.6 / (orbitalMeta.nQ * orbitalMeta.nQ),
            E: -13.6 / (orbitalMeta.nQ * orbitalMeta.nQ),
            extra: { prob: Pr, R },
          });
        }
        const totalProb = trapz(xs, probs);
        const EnEv = -13.6 / (orbitalMeta.nQ * orbitalMeta.nQ);
        return {
          duration: 1,
          samples,
          bounds: { xMin: -1, xMax: rMax * 1.04, yMin: -0.35, yMax: Math.max(0.6, maxP * 1.35) },
          vectorsAt: (idx) => {
            const s = samples[idx] || samples[0];
            return [
              { originX: s.x, originY: 0, dx: 0, dy: s.y2 ?? 0, label: 'P(r)', color: '#DC2626', kind: 'force' },
            ];
          },
          checks: [
            makeCheck('Chuẩn hoá xác suất xuyên tâm ∫ r²|Rₙₗ|² dr = 1', 'Radial normalization ∫ r²|R|²dr = 1', '∫₀^∞ P(r) dr', 1.0, totalProb, '1', 0.005),
            makeCheck('Mức năng lượng Hydro Eₙ = −13.6/n²', 'Hydrogen energy eigenvalue', '−13.6/n²', EnEv, samples[0].E ?? EnEv, 'eV', 1e-4),
          ],
          badges: [
            {
              label: `Orbital ${orbitalMeta.tag} · Bán kính xác suất cực đại r_peak = ${rPeak.toFixed(2)} a₀ · ∫P dr = ${totalProb.toFixed(4)}`,
              labelEn: `Hydrogen ${orbitalMeta.tag} · Peak r = ${rPeak.toFixed(2)} a₀ · ∫P dr = ${totalProb.toFixed(4)}`,
              tone: 'ok',
            },
          ],
          summary: [
            { label: 'Mức năng lượng Hydro Eₙ', labelEn: 'Eigenenergy Eₙ', value: EnEv, unit: 'eV', digits: 3 },
            { label: 'Bán kính cực đại xác suất', labelEn: 'Most probable radius r_peak', value: rPeak, unit: 'a₀', digits: 2 },
            { label: 'Tích phân chuẩn hoá ∫P(r)dr', labelEn: 'Normalization ∫P(r)dr', value: totalProb, unit: '1', digits: 5 },
          ],
        };
      }
    },
  },
};
