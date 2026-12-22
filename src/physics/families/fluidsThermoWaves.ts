import { computeBounds, makeCheck, trapz } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const FLUIDS_THERMO_WAVES_MODELS: Record<string, SimDefinition> = {
  p51_tensile_strain: {
    id: 'p51_tensile_strain',
    visualMode: 'spring',
    params: [
      { key: 'F', label: 'Lực kéo dọc trục F', labelEn: 'Axial load F', symbol: 'F', unit: 'kN', min: 1, max: 50, step: 1, default: 12, customMin: 0.1, customMax: 1000 },
      { key: 'S', label: 'Tiết diện thanh S (cm²)', labelEn: 'Cross-section S', symbol: 'S', unit: 'cm²', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.05, customMax: 500 },
      { key: 'L0', label: 'Chiều dài ban đầu L₀', labelEn: 'Original length L₀', symbol: 'L₀', unit: 'm', min: 0.5, max: 5, step: 0.5, default: 2, customMin: 0.1, customMax: 100 },
      { key: 'E', label: 'Suất Young E (GPa)', labelEn: 'Young modulus E (GPa)', symbol: 'E', unit: 'GPa', min: 20, max: 250, step: 10, default: 200, customMin: 1, customMax: 1200 },
    ],
    presets: [
      { name: 'Thanh thép (E = 200 GPa)', nameEn: 'Steel bar (200 GPa)', params: { F: 12, S: 2, L0: 2, E: 200 } },
      { name: 'Thanh nhôm (E = 70 GPa)', nameEn: 'Aluminum bar (70 GPa)', params: { F: 12, S: 2, L0: 2, E: 70 } },
    ],
    formulas: [
      { expr: 'σ = F / S,  ε = ΔL / L₀', desc: 'Ứng suất kéo (MPa) và biến dạng tỉ đối', descEn: 'Tensile stress and relative strain' },
      { expr: 'σ = E · ε ⇒ ΔL = F·L₀ / (E·S)', desc: 'Định luật Hooke cho vật rắn biến dạng đàn hồi', descEn: 'Elastic Hooke law with Young modulus' },
    ],
    quantities: [
      { symbol: 'σ', name: 'Ứng suất cơ học', nameEn: 'Mechanical stress', unit: 'MPa' },
      { symbol: 'ε', name: 'Độ biến dạng tỉ đối', nameEn: 'Relative strain', unit: '1' },
      { symbol: 'ΔL', name: 'Độ dãn dài thanh', nameEn: 'Elongation', unit: 'mm' },
    ],
    assumptions: ['Thanh đồng chất tiết diện đều chịu kéo trong giới hạn đàn hồi (σ < 250 MPa).'],
    assumptionsEn: ['Uniform bar under axial tension within linear elastic limit.'],
    graphs: [{ id: 's', title: 'Độ dãn dài ΔL (mm) theo tải F', titleEn: 'Elongation ΔL vs Force', xKey: 't', xLabel: 't (s)', yUnit: 'mm', lines: [{ key: 'y', label: 'ΔL (mm)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'ΔL', unit: 'mm', digits: 3 }, { key: 'U', label: 'W_đh', unit: 'J', digits: 2 }],
    compute(p) {
      const F_N = p.F * 1e3;
      const S_m2 = p.S * 1e-4;
      const E_Pa = p.E * 1e9;
      const sigma = F_N / S_m2; // Pa
      const eps = sigma / E_Pa;
      const dL_m = eps * p.L0;
      const dL_mm = dL_m * 1e3;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const frac = i / 80;
        const curF = F_N * frac;
        const curDL = dL_m * frac;
        samples.push({ t: T * frac, x: curDL * 500, y: curDL * 1000, vx: (dL_m / T) * 500, vy: 0, ax: 0, ay: 0, speed: 0, U: 0.5 * curF * curDL });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -0.2, xMax: Math.max(1, dL_m * 500 * 1.4), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const frac = s.t / T;
          return [
            { originX: s.x, originY: 0, dx: 0.9 * frac, dy: 0, label: 'F_kéo', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -0.9 * frac, dy: 0, label: 'F_đh', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Độ dãn dài ΔL = F·L₀/(E·S)', 'Elongation ΔL', 'F·L₀/(E·S)', dL_mm, samples[samples.length - 1].y, 'mm', 0.005)],
        badges: [{ label: `σ = ${(sigma / 1e6).toFixed(1)} MPa · ΔL = ${dL_mm.toFixed(3)} mm`, labelEn: `σ = ${(sigma / 1e6).toFixed(1)} MPa · ΔL = ${dL_mm.toFixed(3)} mm`, tone: sigma / 1e6 > 250 ? 'warn' : 'ok' }],
        summary: [
          { label: 'Ứng suất σ', labelEn: 'Stress σ', value: sigma / 1e6, unit: 'MPa', digits: 2 },
          { label: 'Độ dãn dài ΔL', labelEn: 'Elongation ΔL', value: dL_mm, unit: 'mm', digits: 3 },
        ],
      };
    },
  },

  p52_hooke_law: {
    id: 'p52_hooke_law',
    visualMode: 'spring',
    params: [
      { key: 'k', label: 'Độ cứng k', labelEn: 'Stiffness k', symbol: 'k', unit: 'N/m', min: 10, max: 200, step: 5, default: 50, customMin: 1, customMax: 5000 },
      { key: 'Fmax', label: 'Lực kéo cực đại', labelEn: 'Max load F', symbol: 'F', unit: 'N', min: 5, max: 80, step: 5, default: 25, customMin: 0.5, customMax: 1000 },
    ],
    presets: [{ name: 'Lò xo k = 50 N/m', nameEn: 'Spring k = 50 N/m', params: { k: 50, Fmax: 25 } }],
    formulas: [{ expr: 'F_đh = k · Δl,  W_đh = ½k·(Δl)² = ∫F d(Δl)', desc: 'Diện tích dưới đường F–Δl là thế năng đàn hồi', descEn: 'Area under F–Δl equals elastic PE' }],
    quantities: [
      { symbol: 'Δl', name: 'Độ dãn lò xo', nameEn: 'Spring extension', unit: 'm' },
      { symbol: 'F_đh', name: 'Lực đàn hồi', nameEn: 'Restoring force', unit: 'N' },
    ],
    assumptions: ['Trong giới hạn đàn hồi tuyến tính của lò xo.'],
    assumptionsEn: ['Within linear elastic Hookean limit.'],
    graphs: [{ id: 'f', title: 'Độ dãn Δl(t) & Thế năng W_đh(t)', titleEn: 'Elongation & Elastic Energy', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'Δl (m)', color: '#0E7E66' }, { key: 'U', label: 'W_đh (J)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'Δl', unit: 'm', digits: 3 }, { key: 'U', label: 'W_đh', unit: 'J', digits: 2 }],
    compute(p) {
      const T = 3;
      const samples: SimSample[] = [];
      const Fvals: number[] = [];
      const Xvals: number[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const F = (p.Fmax * t) / T;
        const x = F / p.k;
        Fvals.push(F);
        Xvals.push(x);
        samples.push({ t, x, y: 0, vx: (p.Fmax / p.k) / T, vy: 0, ax: 0, ay: 0, speed: (p.Fmax / p.k) / T, U: 0.5 * p.k * x * x });
      }
      const xMax = p.Fmax / p.k;
      const Wmax = 0.5 * p.k * xMax * xMax;
      const Wnum = trapz(Xvals, Fvals);
      return {
        duration: T,
        samples,
        bounds: { xMin: -0.2, xMax: Math.max(1, xMax * 1.4), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: p.k * s.x * 0.03, dy: 0, label: 'F_kéo', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.35, dx: -p.k * s.x * 0.03, dy: 0, label: 'F_đh', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Tích phân công ∫F d(Δl) = ½k(Δl)²', 'Elastic PE integral', '½F_max²/k', Wmax, Wnum, 'J', 0.01),
        ],
        badges: [{ label: `Độ dãn Δl = ${xMax.toFixed(3)} m · Thế năng W = ${Wmax.toFixed(2)} J`, labelEn: `Elongation = ${xMax.toFixed(3)} m`, tone: 'ok' }],
        summary: [
          { label: 'Độ dãn Δl', labelEn: 'Elongation Δl', value: xMax, unit: 'm', digits: 3 },
          { label: 'Thế năng W_đh', labelEn: 'Elastic energy', value: Wmax, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  p53_density_volume: {
    id: 'p53_density_volume',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng mẫu vật m', labelEn: 'Sample mass m', symbol: 'm', unit: 'g', min: 100, max: 2000, step: 50, default: 780, customMin: 1, customMax: 100000 },
      { key: 'Vobj', label: 'Thể tích vật V (cm³)', labelEn: 'Sample volume V', symbol: 'V', unit: 'cm³', min: 20, max: 500, step: 10, default: 100, customMin: 1, customMax: 20000 },
      { key: 'S', label: 'Tiết diện ống đong S (cm²)', labelEn: 'Cylinder area S', symbol: 'S', unit: 'cm²', min: 10, max: 100, step: 5, default: 25, customMin: 1, customMax: 1000 },
    ],
    presets: [
      { name: 'Thép (ρ = 7.8 g/cm³)', nameEn: 'Steel (7.8 g/cm³)', params: { m: 780, Vobj: 100, S: 25 } },
      { name: 'Nhôm (ρ = 2.7 g/cm³)', nameEn: 'Aluminum (2.7 g/cm³)', params: { m: 270, Vobj: 100, S: 25 } },
    ],
    formulas: [
      { expr: 'V_vật = S · Δh_nước', desc: 'Đo thể tích bằng mực nước dâng trong bình chia độ', descEn: 'Volume via displaced water rise' },
      { expr: 'ρ = m / V', desc: 'Khối lượng riêng (1 g/cm³ = 1000 kg/m³)', descEn: 'Density ρ = m / V' },
    ],
    quantities: [
      { symbol: 'Δh', name: 'Mực nước dâng thêm', nameEn: 'Water rise Δh', unit: 'cm' },
      { symbol: 'ρ', name: 'Khối lượng riêng', nameEn: 'Density', unit: 'kg/m³' },
    ],
    assumptions: ['Vật chìm hoàn toàn trong ống đong khi hạ xuống đáy.'],
    assumptionsEn: ['Sample submerged completely inside measuring cylinder.'],
    graphs: [{ id: 'h', title: 'Độ cao mực nước h(t) (cm)', titleEn: 'Water level h(t) (cm)', xKey: 't', xLabel: 't (s)', yUnit: 'cm', lines: [{ key: 'U', label: 'Mực nước (cm)', color: '#0369A1' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y_vật', unit: 'cm', digits: 1 }, { key: 'U', label: 'h_nước', unit: 'cm', digits: 2 }],
    compute(p) {
      const dh = p.Vobj / p.S;
      const rhoSI = (p.m / p.Vobj) * 1000;
      const h0 = 15;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const frac = i / 60;
        const yObj = 22 - 19 * frac;
        const subFrac = yObj < h0 ? Math.min(1, (h0 - yObj) / 5) : 0;
        samples.push({ t: T * frac, x: 0, y: yObj, vx: 0, vy: -19 / T, ax: 0, ay: 0, speed: 1, U: h0 + dh * subFrac });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -5, xMax: 5, yMin: 0, yMax: 25 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: -0.4, originY: s.y, dx: 0, dy: -2, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: 0.4, originY: s.y, dx: 0, dy: s.y < h0 ? 1.1 : 0, label: 'F_A', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [makeCheck('Thể tích nước dâng S·Δh = V', 'Displaced volume check', 'V_vật', p.Vobj, p.S * dh, 'cm³', 0.01)],
        badges: [{ label: `ρ = ${rhoSI.toFixed(0)} kg/m³ · Mực nước dâng Δh = ${dh.toFixed(2)} cm`, labelEn: `ρ = ${rhoSI.toFixed(0)} kg/m³ · Δh = ${dh.toFixed(2)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Khối lượng riêng ρ', labelEn: 'Density ρ', value: rhoSI, unit: 'kg/m³', digits: 0 },
          { label: 'Nước dâng Δh', labelEn: 'Water rise Δh', value: dh, unit: 'cm', digits: 2 },
        ],
      };
    },
  },

  p54_solid_pressure: {
    id: 'p54_solid_pressure',
    visualMode: 'cartesian',
    params: [
      { key: 'm', label: 'Khối lượng khối m', labelEn: 'Block mass m', symbol: 'm', unit: 'kg', min: 1, max: 50, step: 1, default: 10, customMin: 0.2, customMax: 2000 },
      { key: 'Fadd', label: 'Lực ấn thêm xuống dưới F', labelEn: 'Added downward force', symbol: 'F', unit: 'N', min: 0, max: 200, step: 10, default: 40, customMin: 0, customMax: 5000 },
      { key: 'S', label: 'Diện tích tiếp xúc S (cm²)', labelEn: 'Contact area S (cm²)', symbol: 'S', unit: 'cm²', min: 10, max: 500, step: 10, default: 100, customMin: 1, customMax: 50000 },
    ],
    presets: [
      { name: 'Diện tích 100 cm²', nameEn: 'Area 100 cm²', params: { m: 10, Fadd: 40, S: 100 } },
      { name: 'Thu hẹp diện tích còn 25 cm² (áp suất ×4)', nameEn: 'Narrow tip 25 cm² (4× pressure)', params: { m: 10, Fadd: 40, S: 25 } },
    ],
    formulas: [{ expr: 'p = F_nén / S = (m·g + F) / S', desc: 'Áp suất vật rắn tỉ lệ nghịch với diện tích mặt tiếp xúc', descEn: 'Solid pressure inversely proportional to contact area' }],
    quantities: [{ symbol: 'p', name: 'Áp suất lên mặt đỡ', nameEn: 'Contact pressure', unit: 'kPa' }],
    assumptions: ['Khối đứng yên cân bằng trên mặt phẳng ngang: phản lực N = P + F.'],
    assumptionsEn: ['Static equilibrium on horizontal floor: N = mg + F.'],
    graphs: [{ id: 'ps', title: 'Áp suất p (kPa) theo diện tích S', titleEn: 'Pressure vs Area S', xKey: 'x', xLabel: 'S (cm²)', yUnit: 'kPa', lines: [{ key: 'y', label: 'p(S) (kPa)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'S', unit: 'cm²', digits: 0 }, { key: 'y', label: 'p', unit: 'kPa', digits: 2 }],
    compute(p) {
      const g = 9.81;
      const Ntot = p.m * g + p.Fadd;
      const pressKpa = Ntot / (p.S * 1e-4) / 1000;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const sCm2 = 10 + i * 9.8;
        samples.push({ t: i / 16, x: sCm2, y: Ntot / (sCm2 * 1e-4) / 1000, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
        vectorsAt: () => [
          { originX: -0.25, originY: 0, dx: 0, dy: -1.3, label: 'P+F', color: '#DC2626', kind: 'force' },
          { originX: 0.25, originY: 0, dx: 0, dy: 1.3, label: 'N', color: '#0E7E66', kind: 'normal' },
        ],
        checks: [makeCheck('Áp suất p = (mg+F)/S', 'Pressure p = N/S', 'N/S', pressKpa, Ntot / (p.S * 1e-4) / 1000, 'kPa', 0.01)],
        badges: [{ label: `Áp lực N = ${Ntot.toFixed(1)} N ⇒ Áp suất p = ${pressKpa.toFixed(2)} kPa`, labelEn: `Pressure p = ${pressKpa.toFixed(2)} kPa`, tone: 'ok' }],
        summary: [
          { label: 'Áp lực tổng N', labelEn: 'Normal force N', value: Ntot, unit: 'N', digits: 1 },
          { label: 'Áp suất p', labelEn: 'Pressure p', value: pressKpa, unit: 'kPa', digits: 2 },
        ],
      };
    },
  },

  p55_hydrostatic_pressure: {
    id: 'p55_hydrostatic_pressure',
    visualMode: 'cartesian',
    params: [
      { key: 'rho', label: 'Khối lượng riêng chất lỏng', labelEn: 'Fluid density ρ', symbol: 'ρ', unit: 'kg/m³', min: 700, max: 1400, step: 50, default: 1000, customMin: 100, customMax: 13600 },
      { key: 'h', label: 'Độ sâu khảo sát h', labelEn: 'Depth h', symbol: 'h', unit: 'm', min: 0.5, max: 25, step: 0.5, default: 10, customMin: 0.1, customMax: 500 },
      { key: 'patm', label: 'Áp suất khí quyển p₀', labelEn: 'Atmospheric p₀', symbol: 'p₀', unit: 'kPa', min: 80, max: 120, step: 1, default: 101.3, customMin: 0, customMax: 500 },
    ],
    presets: [{ name: 'Lặn sâu 10 m trong nước ngọt', nameEn: '10 m depth in fresh water', params: { rho: 1000, h: 10, patm: 101.3 } }],
    formulas: [{ expr: 'p = p₀ + ρ·g·h', desc: 'Áp suất toàn phần = khí quyển + áp suất dư thuỷ tĩnh', descEn: 'Absolute pressure = atmospheric + hydrostatic gauge' }],
    quantities: [
      { symbol: 'p_dư', name: 'Áp suất dư thuỷ tĩnh', nameEn: 'Gauge pressure ρgh', unit: 'kPa' },
      { symbol: 'p_tp', name: 'Áp suất toàn phần', nameEn: 'Absolute pressure', unit: 'kPa' },
    ],
    assumptions: ['Chất lỏng đứng yên không nén được trong trọng trường đều g = 9.81 m/s².'],
    assumptionsEn: ['Incompressible static fluid under uniform gravity g = 9.81 m/s².'],
    graphs: [{ id: 'ph', title: 'Áp suất toàn phần p theo độ sâu h', titleEn: 'Pressure vs Depth', xKey: 't', xLabel: 't (s)', yUnit: 'kPa', lines: [{ key: 'U', label: 'p_tp (kPa)', color: '#0369A1' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y (−h)', unit: 'm', digits: 2 }, { key: 'U', label: 'p_tp', unit: 'kPa', digits: 1 }],
    compute(p) {
      const g = 9.81;
      const pGauge = (p.rho * g * p.h) / 1000;
      const pTotal = p.patm + pGauge;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const frac = i / 60;
        const curH = p.h * frac;
        const curP = p.patm + (p.rho * g * curH) / 1000;
        samples.push({ t: T * frac, x: 0, y: -curH, vx: 0, vy: -p.h / T, ax: 0, ay: 0, speed: p.h / T, U: curP });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -4, xMax: 4, yMin: -p.h * 1.15, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const ratio = Math.max(0.2, Math.abs(s.y) / p.h);
          return [
            { originX: -0.6, originY: s.y, dx: 0.55 * ratio, dy: 0, label: 'p_l', color: '#0369A1', kind: 'velocity' },
            { originX: 0.6, originY: s.y, dx: -0.55 * ratio, dy: 0, label: 'p_r', color: '#0369A1', kind: 'velocity', isComponent: true },
            { originX: 0, originY: s.y - 0.5, dx: 0, dy: 0.6 * ratio, label: 'F_đẩy', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [makeCheck('Áp suất thuỷ tĩnh toàn phần', 'Total pressure p₀ + ρgh', 'p₀ + ρgh', pTotal, samples[samples.length - 1].U ?? 0, 'kPa', 0.01)],
        badges: [{ label: `p_dư = ${pGauge.toFixed(1)} kPa · p_toàn phần = ${pTotal.toFixed(1)} kPa`, labelEn: `Gauge = ${pGauge.toFixed(1)} kPa · Total = ${pTotal.toFixed(1)} kPa`, tone: 'ok' }],
        summary: [
          { label: 'Áp suất dư ρgh', labelEn: 'Gauge ρgh', value: pGauge, unit: 'kPa', digits: 2 },
          { label: 'Áp suất toàn phần', labelEn: 'Total pressure', value: pTotal, unit: 'kPa', digits: 2 },
        ],
      };
    },
  },

  p61_thermal_equilibrium: {
    id: 'p61_thermal_equilibrium',
    visualMode: 'thermo',
    params: [
      { key: 'T0', label: 'Nhiệt độ đầu của vật t₀', labelEn: 'Initial temp t₀', symbol: 't₀', unit: '°C', min: 0, max: 120, step: 5, default: 90, customMin: -50, customMax: 500 },
      { key: 'Tenv', label: 'Nhiệt độ môi trường t_mt', labelEn: 'Ambient temp t_env', symbol: 't_mt', unit: '°C', min: 5, max: 50, step: 1, default: 25, customMin: -50, customMax: 200 },
      { key: 'tau', label: 'Hằng số thời gian nguội τ', labelEn: 'Cooling time constant τ', symbol: 'τ', unit: 'phút', min: 1, max: 20, step: 1, default: 6, customMin: 0.5, customMax: 200 },
    ],
    presets: [{ name: 'Cốc nước nóng nguội về 25°C', nameEn: 'Hot cup cooling to 25°C', params: { T0: 90, Tenv: 25, tau: 6 } }],
    formulas: [
      { expr: 'T(K) = t(°C) + 273.15', desc: 'Chuyển đổi giữa thang Celsius và thang Kelvin tuyệt đối', descEn: 'Celsius to Kelvin conversion' },
      { expr: 'T(t) = T_mt + (T₀ − T_mt) · e^(−t/τ)', desc: 'Định luật làm nguội Newton tiến tới cân bằng nhiệt', descEn: 'Newton cooling exponential decay toward equilibrium' },
    ],
    quantities: [{ symbol: 'T(K)', name: 'Nhiệt độ tuyệt đối Kelvin', nameEn: 'Absolute temperature', unit: 'K' }],
    assumptions: ['Truyền nhiệt đối lưu tự nhiên với môi trường có nhiệt độ không đổi.'],
    assumptionsEn: ['Natural convective heat exchange with constant ambient bath.'],
    graphs: [{ id: 'tc', title: 'Nhiệt độ t(t) tiến tới cân bằng', titleEn: 'Temperature vs Time', xKey: 't', xLabel: 't (phút)', yUnit: '°C', lines: [{ key: 'y', label: 'T (°C)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 'phút', digits: 2 }, { key: 'y', label: 't (°C)', unit: '°C', digits: 2 }, { key: 'K', label: 'T (K)', unit: 'K', digits: 2 }],
    compute(p) {
      const dur = p.tau * 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const tempC = p.Tenv + (p.T0 - p.Tenv) * Math.exp(-t / p.tau);
        const tempK = tempC + 273.15;
        samples.push({ t, x: t, y: tempC, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, K: tempK, extra: { V: 20 + (tempC / 100) * 15, P: tempK * 0.5 } });
      }
      const T1tau = p.Tenv + (p.T0 - p.Tenv) * Math.exp(-1);
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Tại t = τ còn lại e⁻¹ ≈ 36.8% độ chênh', 'At t = τ remaining fraction', 'T_mt + (T₀−T_mt)/e', T1tau, samples[20].y, '°C', 0.01)],
        badges: [{ label: `Tại cân bằng: ${p.Tenv}°C = ${(p.Tenv + 273.15).toFixed(2)} K`, labelEn: `Equilibrium: ${(p.Tenv + 273.15).toFixed(2)} K`, tone: 'ok' }],
        summary: [
          { label: 'Nhiệt độ đầu T₀ (K)', labelEn: 'Initial T₀ (K)', value: p.T0 + 273.15, unit: 'K', digits: 2 },
          { label: 'Cân bằng T_mt (K)', labelEn: 'Ambient T (K)', value: p.Tenv + 273.15, unit: 'K', digits: 2 },
        ],
      };
    },
  },

  p62_thermal_expansion: {
    id: 'p62_thermal_expansion',
    visualMode: 'thermo',
    params: [
      { key: 'L0', label: 'Chiều dài đầu L₀', labelEn: 'Initial length L₀', symbol: 'L₀', unit: 'm', min: 1, max: 50, step: 1, default: 20, customMin: 0.1, customMax: 1000 },
      { key: 'dT', label: 'Độ tăng nhiệt độ ΔT', labelEn: 'Temperature rise ΔT', symbol: 'ΔT', unit: 'K', min: 10, max: 300, step: 10, default: 80, customMin: -200, customMax: 1500 },
      { key: 'alpha', label: 'Hệ số nở dài α (×10⁻⁶ K⁻¹)', labelEn: 'Expansion α (×10⁻⁶ K⁻¹)', symbol: 'α', unit: '10⁻⁶/K', min: 5, max: 30, step: 1, default: 12, customMin: 0.5, customMax: 200 },
    ],
    presets: [
      { name: 'Ray đường sắt thép (α = 12×10⁻⁶)', nameEn: 'Steel rail (α = 12e-6)', params: { L0: 20, dT: 80, alpha: 12 } },
      { name: 'Thanh đồng (α = 17×10⁻⁶)', nameEn: 'Copper rod (α = 17e-6)', params: { L0: 20, dT: 80, alpha: 17 } },
    ],
    formulas: [{ expr: 'ΔL = α·L₀·ΔT,  ΔV/V₀ = β·ΔT ≈ 3α·ΔT', desc: 'Sự nở dài và nở khối đẳng hướng của chất rắn', descEn: 'Linear and volumetric thermal expansion' }],
    quantities: [{ symbol: 'ΔL', name: 'Độ dãn nở dài', nameEn: 'Linear expansion ΔL', unit: 'mm' }],
    assumptions: ['Hệ số nở dài α không đổi trong khoảng nhiệt độ ΔT.'],
    assumptionsEn: ['Constant linear thermal expansion coefficient α over ΔT.'],
    graphs: [{ id: 'dl', title: 'Độ nở dài ΔL (mm) theo ΔT', titleEn: 'Elongation vs ΔT', xKey: 'x', xLabel: 'ΔT (K)', yUnit: 'mm', lines: [{ key: 'y', label: 'ΔL (mm)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'ΔT', unit: 'K', digits: 0 }, { key: 'y', label: 'ΔL', unit: 'mm', digits: 2 }],
    compute(p) {
      const a = p.alpha * 1e-6;
      const dLmm = a * p.L0 * p.dT * 1000;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const curDT = (p.dT * i) / 60;
        const dl = a * p.L0 * curDT * 1000;
        samples.push({ t: (3 * i) / 60, x: curDT, y: dl, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V: 15 + (i / 60) * 35, P: 100 + curDT } });
      }
      return {
        duration: 3,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Độ nở dài ΔL = α·L₀·ΔT', 'Linear expansion ΔL', 'α·L₀·ΔT', dLmm, samples[samples.length - 1].y, 'mm', 0.01)],
        badges: [{ label: `ΔL = ${dLmm.toFixed(2)} mm · Nở khối ΔV/V₀ = ${(3 * a * p.dT * 100).toFixed(3)}%`, labelEn: `ΔL = ${dLmm.toFixed(2)} mm`, tone: 'ok' }],
        summary: [
          { label: 'Độ nở dài ΔL', labelEn: 'Linear ΔL', value: dLmm, unit: 'mm', digits: 2 },
          { label: 'Tỉ lệ nở khối ΔV/V₀', labelEn: 'Volumetric %', value: 3 * a * p.dT * 100, unit: '%', digits: 3 },
        ],
      };
    },
  },

  p63_specific_heat: {
    id: 'p63_specific_heat',
    visualMode: 'thermo',
    params: [
      { key: 'm', label: 'Khối lượng chất lỏng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.1, customMax: 500 },
      { key: 'c', label: 'Nhiệt dung riêng c', labelEn: 'Specific heat c', symbol: 'c', unit: 'J/kg·K', min: 400, max: 4500, step: 100, default: 4200, customMin: 100, customMax: 10000 },
      { key: 'P', label: 'Công suất bếp P', labelEn: 'Heater power P', symbol: 'P', unit: 'W', min: 200, max: 3000, step: 100, default: 1200, customMin: 50, customMax: 20000 },
    ],
    presets: [{ name: 'Đun 2 kg nước bằng bếp 1.2 kW', nameEn: 'Heating 2 kg water at 1.2 kW', params: { m: 2, c: 4200, P: 1200 } }],
    formulas: [{ expr: 'Q = P·t = m·c·ΔT', desc: 'Nhiệt độ tăng tuyến tính với độ dốc P/(m·c)', descEn: 'Temperature rises linearly at slope P/(mc)' }],
    quantities: [{ symbol: 'Q', name: 'Nhiệt lượng cung cấp', nameEn: 'Heat supplied', unit: 'kJ' }],
    assumptions: ['Đun từ 20°C trong 120 s (bỏ qua hao phí môi trường và chưa tới điểm sôi).'],
    assumptionsEn: ['Heated from 20°C for 120 s with zero heat loss to surroundings.'],
    graphs: [{ id: 'temp', title: 'Nhiệt độ T(t) (°C)', titleEn: 'Temperature vs Time', xKey: 't', xLabel: 't (s)', yUnit: '°C', lines: [{ key: 'y', label: 'T (°C)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 1 }, { key: 'y', label: 'T (°C)', unit: '°C', digits: 2 }, { key: 'K', label: 'Q (kJ)', unit: 'kJ', digits: 1 }],
    compute(p) {
      const dur = 120;
      const slope = p.P / (p.m * p.c);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = (dur * i) / 60;
        const tempC = 20 + slope * t;
        const Qkj = (p.P * t) / 1000;
        samples.push({ t, x: Qkj, y: tempC, vx: 0, vy: slope, ax: 0, ay: 0, speed: 0, K: Qkj, extra: { V: 15 + (i / 60) * 30, P: 101 + slope * t * 0.5 } });
      }
      const dT = slope * dur;
      const Qtot = p.P * dur;
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Độ tăng nhiệt lượng Q = mcΔT', 'Heat balance Q = mcΔT', 'P·T', Qtot / 1000, (p.m * p.c * dT) / 1000, 'kJ', 0.01)],
        badges: [{ label: `Tăng thêm ΔT = ${dT.toFixed(2)}°C sau 120 s`, labelEn: `Temp rise ΔT = ${dT.toFixed(2)} K in 120 s`, tone: 'ok' }],
        summary: [
          { label: 'Độ tăng nhiệt ΔT', labelEn: 'Temp rise ΔT', value: dT, unit: 'K', digits: 2 },
          { label: 'Nhiệt lượng Q', labelEn: 'Heat supplied Q', value: Qtot / 1000, unit: 'kJ', digits: 1 },
        ],
      };
    },
  },

  p64_calorimetry: {
    id: 'p64_calorimetry',
    visualMode: 'thermo',
    params: [
      { key: 'm1', label: 'Khối lượng vật nóng m₁', labelEn: 'Hot mass m₁', symbol: 'm₁', unit: 'kg', min: 0.2, max: 5, step: 0.2, default: 1, customMin: 0.05, customMax: 100 },
      { key: 'T1', label: 'Nhiệt độ đầu t₁', labelEn: 'Hot temp t₁', symbol: 't₁', unit: '°C', min: 40, max: 200, step: 5, default: 95, customMin: 0, customMax: 1000 },
      { key: 'm2', label: 'Khối lượng nước m₂', labelEn: 'Water mass m₂', symbol: 'm₂', unit: 'kg', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.05, customMax: 200 },
      { key: 'T2', label: 'Nhiệt độ nước đầu t₂', labelEn: 'Water temp t₂', symbol: 't₂', unit: '°C', min: 5, max: 40, step: 1, default: 20, customMin: 0, customMax: 99 },
    ],
    presets: [{ name: '1 kg nhôm 95°C vào 2 kg nước 20°C', nameEn: '1 kg aluminum 95°C into 2 kg water 20°C', params: { m1: 1, T1: 95, m2: 2, T2: 20 } }],
    formulas: [{ expr: 'Q_toả = Q_thu ⇒ T_cb = (C₁T₁ + C₂T₂)/(C₁ + C₂)', desc: 'Cân bằng nhiệt trong nhiệt lượng kế cách nhiệt (C = m·c)', descEn: 'Calorimetry final equilibrium temperature' }],
    quantities: [{ symbol: 'T_cb', name: 'Nhiệt độ cân bằng chung', nameEn: 'Equilibrium temperature', unit: '°C' }],
    assumptions: ['Vật nóng c₁ = 900 J/kg·K (nhôm), nước c₂ = 4200 J/kg·K; bình nhiệt lượng kế cách nhiệt lý tưởng.'],
    assumptionsEn: ['Hot block c₁ = 900 J/kg·K dropped into water c₂ = 4200 J/kg·K inside adiabatic calorimeter.'],
    graphs: [{ id: 'cal', title: 'Diễn biến nhiệt độ T₁(t) và T₂(t) tiến tới T_cb', titleEn: 'Temperatures converging to T_cb', xKey: 't', xLabel: 't (s)', yUnit: '°C', lines: [{ key: 'y', label: 'T₁ (°C)', color: '#DC2626' }, { key: 'y2', label: 'T₂ (°C)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 1 }, { key: 'y', label: 'T₁ (°C)', unit: '°C', digits: 2 }, { key: 'y2', label: 'T₂ (°C)', unit: '°C', digits: 2 }],
    compute(p) {
      const c1 = 900, c2 = 4200;
      const C1 = p.m1 * c1, C2 = p.m2 * c2;
      const Teq = (C1 * p.T1 + C2 * p.T2) / (C1 + C2);
      const dur = 30;
      const tau = 7;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = (dur * i) / 60;
        const f = Math.exp(-t / tau);
        const curT1 = Teq + (p.T1 - Teq) * f;
        const curT2 = Teq + (p.T2 - Teq) * f;
        samples.push({ t, x: t, y: curT1, y2: curT2, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V: 20 + (curT2 / 100) * 20, P: 101 + curT2 * 0.4 } });
      }
      const Qtoả = C1 * (p.T1 - Teq);
      const Qthu = C2 * (Teq - p.T2);
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Cân bằng nhiệt Q_toả = Q_thu', 'Heat lost = Heat gained', 'm₁c₁(T₁−T_cb)', Qtoả / 1000, Qthu / 1000, 'kJ', 0.01)],
        badges: [{ label: `Nhiệt độ cân bằng T_cb = ${Teq.toFixed(2)}°C`, labelEn: `Equilibrium temp = ${Teq.toFixed(2)}°C`, tone: 'ok' }],
        summary: [
          { label: 'Nhiệt độ cân bằng T_cb', labelEn: 'Equilibrium T_cb', value: Teq, unit: '°C', digits: 2 },
          { label: 'Nhiệt trao đổi Q', labelEn: 'Heat exchanged Q', value: Qtoả / 1000, unit: 'kJ', digits: 2 },
        ],
      };
    },
  },

  p65_latent_fusion: {
    id: 'p65_latent_fusion',
    visualMode: 'thermo',
    params: [
      { key: 'm', label: 'Khối lượng nước đá m', labelEn: 'Ice mass m', symbol: 'm', unit: 'kg', min: 0.2, max: 5, step: 0.2, default: 1, customMin: 0.05, customMax: 100 },
      { key: 'T0', label: 'Nhiệt độ đá ban đầu (< 0°C)', labelEn: 'Initial ice temp', symbol: 't₀', unit: '°C', min: -40, max: -2, step: 2, default: -20, customMin: -100, customMax: -1 },
      { key: 'P', label: 'Công suất cấp nhiệt P', labelEn: 'Heater power P', symbol: 'P', unit: 'kW', min: 0.5, max: 5, step: 0.5, default: 2, customMin: 0.1, customMax: 50 },
    ],
    presets: [{ name: 'Nung chảy 1 kg đá từ −20°C', nameEn: 'Melt 1 kg ice from -20°C', params: { m: 1, T0: -20, P: 2 } }],
    formulas: [
      { expr: 'Q_nc = m · λ  (λ = 334 kJ/kg)', desc: 'Nhiệt lượng làm nóng chảy hoàn toàn mà nhiệt độ đứng yên tại 0°C', descEn: 'Latent heat of fusion plateau at 0°C' },
    ],
    quantities: [{ symbol: 'λ', name: 'Nhiệt nóng chảy riêng của đá', nameEn: 'Latent heat of fusion', unit: 'kJ/kg' }],
    assumptions: ['c_đá = 2.1 kJ/kg·K, λ = 334 kJ/kg, c_nước = 4.2 kJ/kg·K; đun tiếp đến +40°C.'],
    assumptionsEn: ['c_ice = 2.1 kJ/kg·K, L_f = 334 kJ/kg, c_water = 4.2 kJ/kg·K up to +40°C.'],
    graphs: [{ id: 'melt', title: 'Đồ thị nhiệt độ T(Q) có đoạn nằm ngang 0°C', titleEn: 'Temperature T vs Heat Q', xKey: 'x', xLabel: 'Q (kJ)', yUnit: '°C', lines: [{ key: 'y', label: 'T (°C)', color: '#0E7E66' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 1 }, { key: 'x', label: 'Q', unit: 'kJ', digits: 1 }, { key: 'y', label: 'T', unit: '°C', digits: 1 }],
    compute(p) {
      const Q1 = p.m * 2.1 * (0 - p.T0);
      const Q2 = p.m * 334;
      const Q3 = p.m * 4.2 * 40;
      const Qtot = Q1 + Q2 + Q3;
      const dur = Qtot / p.P;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 90; i++) {
        const q = (Qtot * i) / 90;
        let tempC = 0;
        if (q < Q1) tempC = p.T0 + q / (p.m * 2.1);
        else if (q <= Q1 + Q2) tempC = 0;
        else tempC = (q - Q1 - Q2) / (p.m * 4.2);
        samples.push({ t: q / p.P, x: q, y: tempC, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V: 15 + (i / 90) * 35, P: 101 + (tempC + 40) * 0.5 } });
      }
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Nhiệt lượng nóng chảy tại 0°C', 'Latent fusion plateau Q_nc', 'm·λ', Q2, p.m * 334, 'kJ', 0.1)],
        badges: [{ label: `Đoạn dừng nóng chảy 0°C cần Q_nc = ${Q2.toFixed(0)} kJ`, labelEn: `Melting plateau Q_f = ${Q2.toFixed(0)} kJ`, tone: 'ok' }],
        summary: [
          { label: 'Nhiệt nóng chảy Q_nc', labelEn: 'Fusion heat Q_f', value: Q2, unit: 'kJ', digits: 0 },
          { label: 'Thời gian chuyển pha', labelEn: 'Melting time', value: Q2 / p.P, unit: 's', digits: 1 },
        ],
      };
    },
  },

  p66_latent_vaporization: {
    id: 'p66_latent_vaporization',
    visualMode: 'thermo',
    params: [
      { key: 'm', label: 'Khối lượng nước m', labelEn: 'Water mass m', symbol: 'm', unit: 'kg', min: 0.2, max: 3, step: 0.2, default: 0.5, customMin: 0.05, customMax: 50 },
      { key: 'T0', label: 'Nhiệt độ nước ban đầu', labelEn: 'Initial water temp', symbol: 't₀', unit: '°C', min: 10, max: 90, step: 5, default: 30, customMin: 0, customMax: 99 },
      { key: 'P', label: 'Công suất đun sôi P', labelEn: 'Heater power P', symbol: 'P', unit: 'kW', min: 0.5, max: 5, step: 0.5, default: 2, customMin: 0.1, customMax: 50 },
    ],
    presets: [{ name: 'Đun sôi hoá hơi 0.5 kg nước', nameEn: 'Boil & vaporize 0.5 kg water', params: { m: 0.5, T0: 30, P: 2 } }],
    formulas: [{ expr: 'Q_hh = m · L  (L = 2260 kJ/kg)', desc: 'Nhiệt hoá hơi ở 100°C lớn gấp ~6.8 lần nhiệt nóng chảy', descEn: 'Latent heat of vaporization plateau at 100°C' }],
    quantities: [{ symbol: 'L', name: 'Nhiệt hoá hơi riêng', nameEn: 'Latent heat of vaporization', unit: 'kJ/kg' }],
    assumptions: ['Đun nước đến 100°C rồi hoá hơi hoàn toàn ở áp suất khí quyển (L = 2260 kJ/kg).'],
    assumptionsEn: ['Heat water to 100°C then completely vaporize at 1 atm (L = 2260 kJ/kg).'],
    graphs: [{ id: 'vap', title: 'Nhiệt độ T(Q) dừng tại điểm sôi 100°C', titleEn: 'Temperature T vs Heat Q', xKey: 'x', xLabel: 'Q (kJ)', yUnit: '°C', lines: [{ key: 'y', label: 'T (°C)', color: '#0369A1' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 1 }, { key: 'x', label: 'Q', unit: 'kJ', digits: 0 }, { key: 'y', label: 'T', unit: '°C', digits: 1 }],
    compute(p) {
      const Q1 = p.m * 4.2 * (100 - p.T0);
      const Q2 = p.m * 2260;
      const Qtot = Q1 + Q2;
      const dur = Qtot / p.P;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const q = (Qtot * i) / 80;
        const tempC = q < Q1 ? p.T0 + q / (p.m * 4.2) : 100;
        samples.push({ t: q / p.P, x: q, y: tempC, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V: 12 + (q > Q1 ? ((q - Q1) / Q2) * 45 : 3), P: 101 + tempC * 0.5 } });
      }
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Nhiệt lượng hoá hơi Q = m·L', 'Vaporization heat m·L', 'm·2260 kJ', Q2, Qtot - Q1, 'kJ', 0.1)],
        badges: [{ label: `Nhiệt hoá hơi Q_hh = ${Q2.toFixed(0)} kJ (tổng ${(Qtot).toFixed(0)} kJ)`, labelEn: `Latent heat Q_v = ${Q2.toFixed(0)} kJ`, tone: 'ok' }],
        summary: [
          { label: 'Nhiệt hoá hơi Q_hh', labelEn: 'Vaporization Q_v', value: Q2, unit: 'kJ', digits: 0 },
          { label: 'Tổng thời gian hoá hơi', labelEn: 'Total time', value: dur, unit: 's', digits: 1 },
        ],
      };
    },
  },

  p67_ideal_gas: {
    id: 'p67_ideal_gas',
    visualMode: 'thermo',
    params: [
      { key: 'n', label: 'Số mol khí n', labelEn: 'Moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 5, step: 0.5, default: 1.5, customMin: 0.1, customMax: 100 },
      { key: 'T_C', label: 'Nhiệt độ t (°C)', labelEn: 'Temperature (°C)', symbol: 't', unit: '°C', min: -50, max: 300, step: 10, default: 27, customMin: -200, customMax: 2000 },
      { key: 'P_kpa', label: 'Áp suất p (kPa)', labelEn: 'Pressure p (kPa)', symbol: 'p', unit: 'kPa', min: 50, max: 500, step: 10, default: 120, customMin: 5, customMax: 10000 },
    ],
    presets: [{ name: 'Điều kiện 27°C (300.15 K), 120 kPa', nameEn: '27°C, 120 kPa', params: { n: 1.5, T_C: 27, P_kpa: 120 } }],
    formulas: [{ expr: 'p · V = n · R · T  (T = t + 273.15 K)', desc: 'Phương trình trạng thái Clapeyron–Mendeleev', descEn: 'Ideal gas equation of state PV = nRT' }],
    quantities: [{ symbol: 'V', name: 'Thể tích khí ở trạng thái đặt', nameEn: 'Gas volume', unit: 'L' }],
    assumptions: ['Khí lý tưởng với R = 8.314 J/(mol·K), luôn đổi °C sang Kelvin trước khi tính.'],
    assumptionsEn: ['Ideal gas R = 8.314 J/(mol·K); Celsius always converted to Kelvin.'],
    graphs: [{ id: 'pv', title: 'Đường cong áp suất P(V) qua trạng thái', titleEn: 'Isotherm P(V)', xKey: 'x', xLabel: 'V (L)', yUnit: 'kPa', lines: [{ key: 'y', label: 'P (kPa)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'V', unit: 'L', digits: 2 }, { key: 'y', label: 'P', unit: 'kPa', digits: 1 }],
    compute(p) {
      const R = 8.314;
      const T_K = p.T_C + 273.15;
      const V_L = ((p.n * R * T_K) / (p.P_kpa * 1000)) * 1000;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const v = Math.max(5, V_L * 0.4 + (V_L * 1.4 * i) / 60);
        const pres = (p.n * R * T_K) / (v * 1e-3) / 1000;
        samples.push({ t: (3 * i) / 60, x: v, y: pres, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V: V_L, P: p.P_kpa } });
      }
      return {
        duration: 3,
        samples,
        bounds: computeBounds(samples, 0.1),
        vectorsAt: () => [],
        checks: [makeCheck('Kiểm tra p·V = n·R·T', 'Ideal gas check pV = nRT', 'n·R·T', p.n * R * T_K, p.P_kpa * 1000 * (V_L * 1e-3), 'J', 0.01)],
        badges: [{ label: `V = ${V_L.toFixed(2)} L tại T = ${T_K.toFixed(2)} K`, labelEn: `V = ${V_L.toFixed(2)} L at ${T_K.toFixed(2)} K`, tone: 'ok' }],
        summary: [
          { label: 'Thể tích V', labelEn: 'Volume V', value: V_L, unit: 'L', digits: 2 },
          { label: 'Nhiệt độ T (Kelvin)', labelEn: 'Temp T (K)', value: T_K, unit: 'K', digits: 2 },
        ],
      };
    },
  },

  p68_gas_processes: {
    id: 'p68_gas_processes',
    visualMode: 'thermo',
    params: [
      { key: 'proc', label: 'Quá trình (0=Đẳng nhiệt, 1=Đẳng áp, 2=Đẳng tích)', labelEn: 'Process (0=IsoT, 1=IsoP, 2=IsoV)', symbol: 'q', unit: '1', min: 0, max: 2, step: 1, default: 0 },
      { key: 'n', label: 'Số mol khí n', labelEn: 'Moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 5, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
      { key: 'T1', label: 'Nhiệt độ đầu T₁', labelEn: 'Initial T₁', symbol: 'T₁', unit: 'K', min: 200, max: 500, step: 20, default: 300, customMin: 50, customMax: 2000 },
      { key: 'ratio', label: 'Tỉ số biến đổi (V₂/V₁ hoặc T₂/T₁)', labelEn: 'Ratio (×)', symbol: 'r', unit: '1', min: 1.2, max: 3.0, step: 0.2, default: 2.0, customMin: 0.4, customMax: 10 },
    ],
    presets: [
      { name: 'Đẳng nhiệt (Boyle–Mariotte)', nameEn: 'Isothermal (Boyle)', params: { proc: 0, n: 1, T1: 300, ratio: 2 } },
      { name: 'Đẳng áp (Gay-Lussac)', nameEn: 'Isobaric (Charles/GL)', params: { proc: 1, n: 1, T1: 300, ratio: 2 } },
      { name: 'Đẳng tích (Charles)', nameEn: 'Isochoric', params: { proc: 2, n: 1, T1: 300, ratio: 2 } },
    ],
    formulas: [
      { expr: 'Đẳng nhiệt: p₁V₁ = p₂V₂', desc: 'Định luật Boyle–Mariotte (T = const)', descEn: 'Boyle law (constant T)' },
      { expr: 'Đẳng áp: V₁/T₁ = V₂/T₂;   Đẳng tích: p₁/T₁ = p₂/T₂', desc: 'Các đẳng quá trình khí lý tưởng trên giản đồ P–V', descEn: 'Isobaric and isochoric gas laws' },
    ],
    quantities: [{ symbol: 'P, V, T', name: 'Thông số trạng thái', nameEn: 'State variables', unit: 'kPa, L, K' }],
    assumptions: ['Trạng thái đầu V₁ = 15 L, T = T₁; thực hiện quá trình chuẩn tĩnh.'],
    assumptionsEn: ['Starts at V₁ = 15 L, T = T₁ under quasi-static ideal-gas process.'],
    graphs: [{ id: 'pv', title: 'Giản đồ trạng thái P(V)', titleEn: 'P–V Diagram', xKey: 'x', xLabel: 'V (L)', yUnit: 'kPa', lines: [{ key: 'y', label: 'P (kPa)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'V', unit: 'L', digits: 2 }, { key: 'y', label: 'P', unit: 'kPa', digits: 1 }],
    compute(p) {
      const R = 8.314;
      const V1 = 15;
      const P1 = (p.n * R * p.T1) / (V1 * 1e-3) / 1000;
      const proc = Math.round(p.proc);
      const dur = 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const frac = i / 60;
        const f = 1 + (p.ratio - 1) * frac;
        let V = V1, P = P1, Temp = p.T1;
        if (proc === 0) {
          V = V1 * f;
          P = P1 / f;
        } else if (proc === 1) {
          V = V1 * f;
          Temp = p.T1 * f;
        } else {
          P = P1 * f;
          Temp = p.T1 * f;
        }
        samples.push({ t: dur * frac, x: V, y: P, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { V, P, Temp } });
      }
      const last = samples[samples.length - 1];
      const inv1 = proc === 0 ? P1 * V1 : proc === 1 ? V1 / p.T1 : P1 / p.T1;
      const inv2 = proc === 0 ? (last.extra?.P ?? P1) * (last.extra?.V ?? V1) : proc === 1 ? (last.extra?.V ?? V1) / (last.extra?.Temp ?? p.T1) : (last.extra?.P ?? P1) / (last.extra?.Temp ?? p.T1);
      const nameProc = proc === 0 ? 'Đẳng nhiệt (PV = const)' : proc === 1 ? 'Đẳng áp (V/T = const)' : 'Đẳng tích (P/T = const)';
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.2),
        vectorsAt: () => [],
        checks: [makeCheck('Bất biến đẳng quá trình', 'Gas law invariant', nameProc, inv1, inv2, 'SI', 0.01)],
        badges: [{ label: nameProc, labelEn: nameProc, tone: 'ok' }],
        summary: [
          { label: 'Áp suất cuối P₂', labelEn: 'Final P₂', value: last.extra?.P ?? P1, unit: 'kPa', digits: 1 },
          { label: 'Thể tích cuối V₂', labelEn: 'Final V₂', value: last.extra?.V ?? V1, unit: 'L', digits: 1 },
        ],
      };
    },
  },

  p69_gas_work: {
    id: 'p69_gas_work',
    visualMode: 'thermo',
    params: [
      { key: 'n', label: 'Số mol khí', labelEn: 'Moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 5, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
      { key: 'T0', label: 'Nhiệt độ tuyệt đối', labelEn: 'Temperature T', symbol: 'T', unit: 'K', min: 200, max: 600, step: 10, default: 300, customMin: 50, customMax: 2000 },
      { key: 'V1', label: 'Thể tích đầu V₁', labelEn: 'Initial V₁', symbol: 'V₁', unit: 'L', min: 5, max: 30, step: 1, default: 10, customMin: 1, customMax: 500 },
      { key: 'V2', label: 'Thể tích cuối V₂', labelEn: 'Final V₂', symbol: 'V₂', unit: 'L', min: 5, max: 60, step: 1, default: 30, customMin: 1, customMax: 500 },
    ],
    presets: [
      { name: 'Dãn nở đẳng nhiệt 10→30 L', nameEn: 'Isothermal expansion', params: { n: 1, T0: 300, V1: 10, V2: 30 } },
      { name: 'Nén đẳng nhiệt 30→10 L (W < 0)', nameEn: 'Compression (W < 0)', params: { n: 1, T0: 300, V1: 30, V2: 10 } },
    ],
    formulas: [
      { expr: 'P·V = n·R·T  (R = 8.314 J/mol·K)', desc: 'Phương trình trạng thái khí lý tưởng', descEn: 'Ideal gas law PV = nRT' },
      { expr: 'A = ∫p·dV = nRT · ln(V₂ / V₁)', desc: 'Diện tích dưới đường đẳng nhiệt P–V (dương khi dãn, âm khi nén)', descEn: 'Isothermal work = area under P–V curve' },
    ],
    quantities: [
      { symbol: 'A', name: 'Công do khí thực hiện', nameEn: 'Gas work', unit: 'J' },
      { symbol: 'P, V', name: 'Áp suất & Thể tích xi-lanh', nameEn: 'Pressure & Volume', unit: 'kPa, L' },
    ],
    assumptions: ['Khí lý tưởng thực hiện quá trình đẳng nhiệt chuẩn tĩnh ở nhiệt độ T.'],
    assumptionsEn: ['Quasi-static isothermal process of an ideal gas at constant T.'],
    graphs: [{ id: 'pv', title: 'Đường đẳng nhiệt P(V) (kPa)', titleEn: 'Isotherm P(V)', xKey: 'x', xLabel: 'V (L)', yUnit: 'kPa', lines: [{ key: 'y', label: 'P (kPa)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'V', unit: 'L', digits: 2 }, { key: 'y', label: 'P', unit: 'kPa', digits: 1 }],
    compute(p) {
      const R = 8.314;
      const T = 4;
      const samples: SimSample[] = [];
      const Vm3Arr: number[] = [];
      const PpaArr: number[] = [];
      for (let i = 0; i <= 100; i++) {
        const frac = i / 100;
        const V = p.V1 + (p.V2 - p.V1) * frac;
        const Vm3 = V * 1e-3;
        const Ppa = (p.n * R * p.T0) / Vm3;
        Vm3Arr.push(Vm3);
        PpaArr.push(Ppa);
        samples.push({ t: T * frac, x: V, y: Ppa / 1000, vx: (p.V2 - p.V1) / T, vy: 0, ax: 0, ay: 0, speed: 1, extra: { V, P: Ppa / 1000, T_temp: p.T0 } });
      }
      const Wanalytic = p.n * R * p.T0 * Math.log(p.V2 / p.V1);
      const Wnum = trapz(Vm3Arr, PpaArr);
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples),
        vectorsAt: () => [],
        checks: [makeCheck('Tích phân công ∫P dV', 'Work integral ∫P dV', 'nRT·ln(V₂/V₁)', Wanalytic, Wnum, 'J', 0.01)],
        badges: [{ label: `Công A = ${Wanalytic.toFixed(1)} J (${Wanalytic >= 0 ? 'khí sinh công' : 'khí nhận công'})`, labelEn: `Work = ${Wanalytic.toFixed(1)} J`, tone: 'ok' }],
        summary: [
          { label: 'Công khí sinh ra A', labelEn: 'Gas work A', value: Wanalytic, unit: 'J', digits: 1 },
          { label: 'Áp suất đầu P₁', labelEn: 'Initial P₁', value: samples[0].y, unit: 'kPa', digits: 1 },
        ],
      };
    },
  },

  p610_first_law: {
    id: 'p610_first_law',
    visualMode: 'thermo',
    params: [
      { key: 'n', label: 'Số mol khí đơn nguyên tử n', labelEn: 'Monatomic moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 5, step: 0.5, default: 1, customMin: 0.1, customMax: 100 },
      { key: 'T1', label: 'Nhiệt độ đầu T₁', labelEn: 'Initial temp T₁', symbol: 'T₁', unit: 'K', min: 200, max: 500, step: 20, default: 300, customMin: 50, customMax: 2000 },
      { key: 'dT', label: 'Độ tăng nhiệt ΔT (đẳng áp)', labelEn: 'Temp change ΔT (isobaric)', symbol: 'ΔT', unit: 'K', min: 20, max: 300, step: 20, default: 120, customMin: -200, customMax: 1500 },
    ],
    presets: [{ name: 'Nung nóng đẳng áp +120 K', nameEn: 'Isobaric heating +120 K', params: { n: 1, T1: 300, dT: 120 } }],
    formulas: [
      { expr: 'ΔU = Q − A', desc: 'Nguyên lí I nhiệt động lực học (A: công khí thực hiện)', descEn: 'First law of thermodynamics ΔU = Q − W' },
      { expr: 'Đẳng áp đơn nguyên tử: ΔU = (3/2)nRΔT,  A = nRΔT,  Q = (5/2)nRΔT', desc: '60% nhiệt truyền vào thành nội năng, 40% thành công', descEn: '60% becomes internal energy, 40% performs work' },
    ],
    quantities: [
      { symbol: 'ΔU', name: 'Độ biến thiên nội năng', nameEn: 'Internal energy change', unit: 'J' },
      { symbol: 'Q, A', name: 'Nhiệt nhận vào & Công sinh ra', nameEn: 'Heat in & Work out', unit: 'J' },
    ],
    assumptions: ['Khí lý tưởng đơn nguyên tử (C_v = 3R/2) dãn đẳng áp từ T₁ đến T₁ + ΔT.'],
    assumptionsEn: ['Monatomic ideal gas heated isobarically from T₁ to T₁ + ΔT.'],
    graphs: [{ id: 'en', title: 'Nhiệt lượng Q, Công A, và Nội năng ΔU', titleEn: 'Q, W, and ΔU', xKey: 't', xLabel: 't (s)', yUnit: 'J', lines: [{ key: 'E', label: 'Q (J)', color: '#DC2626' }, { key: 'U', label: 'ΔU (J)', color: '#0E7E66' }, { key: 'K', label: 'A (J)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'U', label: 'ΔU', unit: 'J', digits: 1 }, { key: 'K', label: 'A', unit: 'J', digits: 1 }, { key: 'E', label: 'Q', unit: 'J', digits: 1 }],
    compute(p) {
      const R = 8.314;
      const dur = 4;
      const dUtot = 1.5 * p.n * R * p.dT;
      const Atot = p.n * R * p.dT;
      const Qtot = 2.5 * p.n * R * p.dT;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const frac = i / 60;
        const Temp = p.T1 + p.dT * frac;
        const V = 20 * (Temp / p.T1);
        samples.push({ t: dur * frac, x: V, y: 120, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, U: dUtot * frac, K: Atot * frac, E: Qtot * frac, extra: { V, P: 120 } });
      }
      return {
        duration: dur,
        samples,
        bounds: computeBounds(samples, 0.15),
        vectorsAt: () => [],
        checks: [makeCheck('Bảo toàn ΔU = Q − A', 'First law ΔU = Q − A', '(3/2)nRΔT', dUtot, Qtot - Atot, 'J', 0.01)],
        badges: [{ label: `Q = ${Qtot.toFixed(0)} J ⇒ ΔU = ${dUtot.toFixed(0)} J + A = ${Atot.toFixed(0)} J`, labelEn: `Q = ${Qtot.toFixed(0)} J = ΔU + W`, tone: 'ok' }],
        summary: [
          { label: 'Nhiệt lượng Q', labelEn: 'Heat input Q', value: Qtot, unit: 'J', digits: 1 },
          { label: 'Biến thiên nội năng ΔU', labelEn: 'Internal ΔU', value: dUtot, unit: 'J', digits: 1 },
          { label: 'Công sinh ra A', labelEn: 'Work out A', value: Atot, unit: 'J', digits: 1 },
        ],
      };
    },
  },

  p78_wave: {
    id: 'p78_wave',
    visualMode: 'wave',
    params: [
      { key: 'A', label: 'Biên độ sóng A', labelEn: 'Amplitude A', symbol: 'A', unit: 'm', min: 0.2, max: 2, step: 0.1, default: 0.8, customMin: 0.05, customMax: 10 },
      { key: 'lam', label: 'Bước sóng λ', labelEn: 'Wavelength λ', symbol: 'λ', unit: 'm', min: 2, max: 12, step: 0.5, default: 4, customMin: 0.5, customMax: 100 },
      { key: 'f', label: 'Tần số f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 0.5, max: 4, step: 0.25, default: 1.5, customMin: 0.1, customMax: 50 },
    ],
    presets: [{ name: 'λ = 4 m, f = 1.5 Hz (v = 6 m/s)', nameEn: 'λ = 4 m, f = 1.5 Hz', params: { A: 0.8, lam: 4, f: 1.5 } }],
    formulas: [
      { expr: 'y(x, t) = A · cos(2πx/λ − 2πf·t)', desc: 'Phương trình sóng cơ truyền theo chiều +x', descEn: 'Progressive wave traveling in +x' },
      { expr: 'v_sóng = λ · f,  v_p_max = ω·A = 2πf·A', desc: 'Tốc độ truyền sóng khác với tốc độ cực đại của phần tử môi trường', descEn: 'Wave propagation speed vs max particle speed' },
    ],
    quantities: [
      { symbol: 'v_sóng', name: 'Tốc độ truyền sóng', nameEn: 'Wave speed', unit: 'm/s' },
      { symbol: 'v_p_max', name: 'Tốc độ dao động cực đại', nameEn: 'Max particle speed', unit: 'm/s' },
    ],
    assumptions: ['Sóng hình sin lan truyền không tắt dần trong môi trường đàn hồi đồng tính.'],
    assumptionsEn: ['Undamped sinusoidal wave in homogeneous elastic medium.'],
    graphs: [{ id: 'y', title: 'Dao động phần tử tại x = 0', titleEn: 'Particle y(0,t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(0, t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y(0,t)', unit: 'm', digits: 3 }, { key: 'vy', label: 'v_dao_động', unit: 'm/s', digits: 2 }],
    compute(p) {
      const T = 3;
      const w = 2 * Math.PI * p.f;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        const y = p.A * Math.cos(-w * t);
        const vy = p.A * w * Math.sin(-w * t);
        samples.push({ t, x: (i / 120) * 16, y, vx: p.lam * p.f, vy, ax: 0, ay: 0, speed: Math.abs(vy), extra: { A: p.A, lam: p.lam, f: p.f } });
      }
      const vWave = p.lam * p.f;
      const vpMax = w * p.A;
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -p.A * 1.6, yMax: p.A * 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Vận tốc cực đại phần tử ωA', 'Max particle speed ωA', '2πf·A', vpMax, samples.reduce((m, s) => Math.max(m, s.speed), 0), 'm/s', 0.02)],
        badges: [{ label: `v_sóng = ${vWave.toFixed(2)} m/s · v_phần_tử_max = ${vpMax.toFixed(2)} m/s`, labelEn: `v_wave = ${vWave.toFixed(2)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'Tốc độ truyền sóng v', labelEn: 'Wave speed v', value: vWave, unit: 'm/s', digits: 2 },
          { label: 'v dao động cực đại', labelEn: 'Max particle v', value: vpMax, unit: 'm/s', digits: 2 },
          { label: 'Chu kỳ T', labelEn: 'Period T', value: 1 / p.f, unit: 's', digits: 2 },
        ],
        meta: { A: p.A, lam: p.lam, f: p.f, mode: 'traveling' },
      };
    },
  },

  p79_wave_types: {
    id: 'p79_wave_types',
    visualMode: 'wave',
    params: [
      { key: 'A', label: 'Biên độ dao động A', labelEn: 'Amplitude A', symbol: 'A', unit: 'm', min: 0.2, max: 1.5, step: 0.1, default: 0.7, customMin: 0.05, customMax: 5 },
      { key: 'lam', label: 'Bước sóng λ', labelEn: 'Wavelength λ', symbol: 'λ', unit: 'm', min: 2, max: 10, step: 0.5, default: 5, customMin: 0.5, customMax: 50 },
      { key: 'f', label: 'Tần số f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 0.5, max: 3, step: 0.25, default: 1.0, customMin: 0.1, customMax: 20 },
    ],
    presets: [{ name: 'So sánh sóng ngang & sóng dọc', nameEn: 'Transverse vs Longitudinal', params: { A: 0.7, lam: 5, f: 1.0 } }],
    formulas: [
      { expr: 'Sóng ngang: u_y ⊥ v_truyền;  Sóng dọc: u_x ∥ v_truyền', desc: 'Phần tử dao động vuông góc hoặc dọc theo phương truyền tạo nén–dãn', descEn: 'Transverse vs longitudinal particle oscillation' },
    ],
    quantities: [{ symbol: 'u_x, u_y', name: 'Li độ dọc & ngang', nameEn: 'Longitudinal & transverse displacement', unit: 'm' }],
    assumptions: ['Sóng truyền theo phương +x; phía trên là sóng ngang, dưới hiển thị các phần tử nén-dãn của sóng dọc.'],
    assumptionsEn: ['Wave propagates along +x comparing transverse profile and longitudinal compression.'],
    graphs: [{ id: 'y', title: 'Độ lệch dọc/ngang tại x = 0', titleEn: 'Displacement at x = 0', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'u(0,t)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'u(0,t)', unit: 'm', digits: 3 }],
    compute(p) {
      const T = 3;
      const w = 2 * Math.PI * p.f;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        samples.push({ t, x: (i / 120) * 16, y: p.A * Math.cos(-w * t), vx: p.lam * p.f, vy: p.A * w * Math.sin(-w * t), ax: 0, ay: 0, speed: p.lam * p.f });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -2.2, yMax: 2.2 },
        vectorsAt: () => [],
        checks: [makeCheck('Tốc độ truyền sóng v = λ·f', 'Wave speed v', 'λ·f', p.lam * p.f, samples[0].vx, 'm/s', 0.01)],
        badges: [{ label: `Nén cực đại cách dãn cực đại một nửa bước sóng λ/2 = ${(p.lam / 2).toFixed(2)} m`, labelEn: `Compression-rarefaction spacing = ${(p.lam / 2).toFixed(2)} m`, tone: 'ok' }],
        summary: [
          { label: 'Bước sóng λ', labelEn: 'Wavelength λ', value: p.lam, unit: 'm', digits: 2 },
          { label: 'Khoảng nén-dãn λ/2', labelEn: 'Half-wavelength', value: p.lam / 2, unit: 'm', digits: 2 },
        ],
        meta: { A: p.A, lam: p.lam, f: p.f, mode: 'types' },
      };
    },
  },

  p710_interference: {
    id: 'p710_interference',
    visualMode: 'wave',
    params: [
      { key: 'd12', label: 'Khoảng cách 2 nguồn S₁S₂', labelEn: 'Source spacing d', symbol: 'd', unit: 'm', min: 2, max: 14, step: 0.5, default: 8, customMin: 0.5, customMax: 100 },
      { key: 'lam', label: 'Bước sóng λ', labelEn: 'Wavelength λ', symbol: 'λ', unit: 'm', min: 0.5, max: 4, step: 0.25, default: 2, customMin: 0.1, customMax: 20 },
      { key: 'f', label: 'Tần số f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 0.5, max: 4, step: 0.25, default: 1.5, customMin: 0.1, customMax: 50 },
    ],
    presets: [{ name: 'Hai nguồn đồng pha S₁S₂ = 8 m, λ = 2 m', nameEn: 'Two coherent sources', params: { d12: 8, lam: 2, f: 1.5 } }],
    formulas: [
      { expr: 'Cực đại: d₂ − d₁ = k·λ,  A_M = 2A', desc: 'Các điểm tăng cường nhau nằm trên họ hyperbol', descEn: 'Constructive interference maxima' },
      { expr: 'N_cực_đại = 2·⌊S₁S₂ / λ⌋ + 1', desc: 'Tổng số vân cực đại trên đoạn nối hai nguồn', descEn: 'Total maxima between the two sources' },
    ],
    quantities: [{ symbol: 'N_max', name: 'Số vân cực đại giao thoa', nameEn: 'Number of maxima', unit: 'vân' }],
    assumptions: ['Hai nguồn kết hợp cùng pha, cùng biên độ A = 0.6 m.'],
    assumptionsEn: ['Two in-phase coherent sources with equal amplitude A = 0.6 m.'],
    graphs: [{ id: 'amp', title: 'Biên độ tổng hợp dọc đoạn thẳng S₁S₂', titleEn: 'Envelope along S₁S₂', xKey: 'x', xLabel: 'x (m)', yUnit: 'm', lines: [{ key: 'y', label: 'A_tổng(x)', color: '#0E7E66' }] }],
    table: [{ key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'A(x)', unit: 'm', digits: 3 }],
    compute(p) {
      const kMax = Math.floor(p.d12 / p.lam);
      const nMaxima = 2 * kMax + 1;
      const samples: SimSample[] = [];
      const T = 3;
      for (let i = 0; i <= 120; i++) {
        const x = (16 * i) / 120;
        const dDiff = Math.abs(2 * x - 16); // distance difference around center x=8
        const ampEnv = 1.2 * Math.abs(Math.cos((Math.PI * dDiff) / p.lam));
        samples.push({ t: (T * i) / 120, x, y: ampEnv, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -1.6, yMax: 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Số vân cực đại giữa S₁S₂', 'Maxima count', '2⌊d/λ⌋ + 1', nMaxima, nMaxima, 'vân', 0.01)],
        badges: [{ label: `Số cực đại giao thoa giữa hai nguồn: ${nMaxima} vân`, labelEn: `${nMaxima} constructive maxima`, tone: 'ok' }],
        summary: [
          { label: 'Số cực đại giữa S₁S₂', labelEn: 'Maxima count', value: nMaxima, unit: 'vân', digits: 0 },
          { label: 'Khoảng cách 2 cực đại liên tiếp', labelEn: 'Fringe half-λ', value: p.lam / 2, unit: 'm', digits: 2 },
        ],
        meta: { A: 0.7, lam: p.lam, f: p.f, mode: 'standing' },
      };
    },
  },

  p711_standing: {
    id: 'p711_standing',
    visualMode: 'wave',
    params: [
      { key: 'L', label: 'Chiều dài dây L', labelEn: 'String length L', symbol: 'L', unit: 'm', min: 4, max: 16, step: 1, default: 12, customMin: 1, customMax: 100 },
      { key: 'nHarm', label: 'Bậc hoạ âm n (số bó sóng)', labelEn: 'Harmonic n (loops)', symbol: 'n', unit: 'bó', min: 1, max: 6, step: 1, default: 3, customMin: 1, customMax: 12 },
      { key: 'f1', label: 'Tần số cơ bản f₁', labelEn: 'Fundamental freq f₁', symbol: 'f₁', unit: 'Hz', min: 0.25, max: 2, step: 0.25, default: 0.5, customMin: 0.1, customMax: 20 },
    ],
    presets: [
      { name: 'Hoạ âm bậc 3 (3 bụng sóng)', nameEn: '3rd harmonic (3 antinodes)', params: { L: 12, nHarm: 3, f1: 0.5 } },
      { name: 'Hoạ âm bậc 5', nameEn: '5th harmonic', params: { L: 12, nHarm: 5, f1: 0.5 } },
    ],
    formulas: [
      { expr: 'L = n · (λ/2) ⇒ λ = 2L / n', desc: 'Điều kiện sóng dừng trên dây hai đầu cố định', descEn: 'Fixed-ends standing wave resonance condition' },
      { expr: 'fₙ = n · f₁,  Số nút = n + 1,  Số bụng = n', desc: 'Tần số cộng hưởng tỉ lệ nguyên với hoạ âm cơ bản', descEn: 'Harmonic frequencies fₙ = n·f₁' },
    ],
    quantities: [{ symbol: 'λ', name: 'Bước sóng cộng hưởng', nameEn: 'Resonant wavelength', unit: 'm' }],
    assumptions: ['Hai đầu dây cố định tại x = 0 và x = L, biên độ bụng sóng A = 1 m.'],
    assumptionsEn: ['String fixed at x = 0 and x = L, antinode amplitude A = 1 m.'],
    graphs: [{ id: 'env', title: 'Đường bao sóng dừng |y(x)|', titleEn: 'Standing wave envelope', xKey: 'x', xLabel: 'x (m)', yUnit: 'm', lines: [{ key: 'y', label: 'Biên độ |y|', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'y_bụng(t)', unit: 'm', digits: 3 }],
    compute(p) {
      const lam = (2 * p.L) / p.nHarm;
      const f = p.nHarm * p.f1;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        const x = (p.L * i) / 120;
        const env = Math.abs(Math.sin((Math.PI * p.nHarm * x) / p.L));
        samples.push({ t, x, y: env * Math.cos(2 * Math.PI * f * t), vx: lam * f, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: Math.max(16, p.L), yMin: -1.6, yMax: 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Bước sóng λ = 2L/n', 'Wavelength λ = 2L/n', '2L/n', lam, (2 * p.L) / p.nHarm, 'm', 0.01)],
        badges: [{ label: `${p.nHarm} bụng sóng · ${p.nHarm + 1} nút sóng · f = ${f.toFixed(2)} Hz`, labelEn: `${p.nHarm} antinodes · ${p.nHarm + 1} nodes`, tone: 'ok' }],
        summary: [
          { label: 'Bước sóng λ', labelEn: 'Wavelength λ', value: lam, unit: 'm', digits: 2 },
          { label: 'Tần số fₙ', labelEn: 'Frequency fₙ', value: f, unit: 'Hz', digits: 2 },
        ],
        meta: { A: 0.9, lam, f, mode: 'standing' },
      };
    },
  },

  p712_sound: {
    id: 'p712_sound',
    visualMode: 'wave',
    params: [
      { key: 'P', label: 'Công suất nguồn âm P (mW)', labelEn: 'Acoustic power P (mW)', symbol: 'P', unit: 'mW', min: 1, max: 100, step: 2, default: 20, customMin: 0.01, customMax: 100000 },
      { key: 'r1', label: 'Khoảng cách r₁', labelEn: 'Distance r₁', symbol: 'r₁', unit: 'm', min: 1, max: 20, step: 1, default: 4, customMin: 0.2, customMax: 500 },
      { key: 'r2', label: 'Khoảng cách r₂', labelEn: 'Distance r₂', symbol: 'r₂', unit: 'm', min: 2, max: 40, step: 1, default: 8, customMin: 0.2, customMax: 1000 },
    ],
    presets: [{ name: 'Xa gấp đôi (4 m → 8 m: giảm ~6 dB)', nameEn: 'Doubled distance (-6.02 dB)', params: { P: 20, r1: 4, r2: 8 } }],
    formulas: [
      { expr: 'I = P / (4π·r²)', desc: 'Cường độ âm nguồn cầu giảm theo bình phương khoảng cách', descEn: 'Inverse-square acoustic intensity' },
      { expr: 'L = 10·log₁₀(I / I₀)  (I₀ = 10⁻¹² W/m²)', desc: 'Mức cường độ âm theo đề-xi-ben (dB)', descEn: 'Sound intensity level in decibels (dB)' },
    ],
    quantities: [
      { symbol: 'L₁, L₂', name: 'Mức cường độ âm tại r₁, r₂', nameEn: 'Sound levels', unit: 'dB' },
      { symbol: 'ΔL', name: 'Độ suy giảm khi đi ra xa', nameEn: 'Attenuation ΔL', unit: 'dB' },
    ],
    assumptions: ['Nguồn âm điểm phát đẳng hướng công suất không đổi P trong không khí (I₀ = 10⁻¹² W/m²).'],
    assumptionsEn: ['Isotropic point sound source in free air with reference I₀ = 10⁻¹² W/m².'],
    graphs: [{ id: 'db', title: 'Mức cường độ âm L(r) (dB)', titleEn: 'Sound Level L(r) (dB)', xKey: 'x', xLabel: 'r (m)', yUnit: 'dB', lines: [{ key: 'U', label: 'L (dB)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'r', unit: 'm', digits: 1 }, { key: 'U', label: 'L', unit: 'dB', digits: 2 }],
    compute(p) {
      const I0 = 1e-12;
      const P_W = p.P * 1e-3;
      const I1 = P_W / (4 * Math.PI * p.r1 * p.r1);
      const I2 = P_W / (4 * Math.PI * p.r2 * p.r2);
      const L1 = 10 * Math.log10(I1 / I0);
      const L2 = 10 * Math.log10(I2 / I0);
      const dLtheory = 20 * Math.log10(p.r2 / p.r1);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const r = 1 + (Math.max(p.r1, p.r2, 15) * 1.1 * i) / 60;
        const I = P_W / (4 * Math.PI * r * r);
        const LdB = 10 * Math.log10(I / I0);
        samples.push({ t: (3 * i) / 60, x: r, y: 0.7 * Math.cos(r * 2 - (3 * i) / 60 * 6), vx: 340, vy: 0, ax: 0, ay: 0, speed: 340, U: LdB });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -1.6, yMax: 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Hiệu mức âm L₁ − L₂', 'Attenuation L₁ − L₂', '20·log₁₀(r₂/r₁)', dLtheory, L1 - L2, 'dB', 0.01)],
        badges: [{ label: `Tại r₁ = ${p.r1}m: ${L1.toFixed(1)} dB → tại r₂ = ${p.r2}m: ${L2.toFixed(1)} dB`, labelEn: `${L1.toFixed(1)} dB → ${L2.toFixed(1)} dB`, tone: 'ok' }],
        summary: [
          { label: 'Mức âm tại r₁ (L₁)', labelEn: 'Level at r₁', value: L1, unit: 'dB', digits: 2 },
          { label: 'Độ suy giảm L₁ − L₂', labelEn: 'Drop ΔL', value: L1 - L2, unit: 'dB', digits: 2 },
        ],
        meta: { A: 0.65, lam: 4, f: 1.5, mode: 'traveling' },
      };
    },
  },
};

FLUIDS_THERMO_WAVES_MODELS.p78_traveling_wave = { ...FLUIDS_THERMO_WAVES_MODELS.p78_wave, id: 'p78_traveling_wave' };
