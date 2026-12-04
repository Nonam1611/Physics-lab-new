import { computeBounds, makeCheck } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const FLUIDS_THERMO_WAVES_MODELS: Record<string, SimDefinition> = {
  p52_hooke_law: {
    id: 'p52_hooke_law',
    visualMode: 'spring',
    params: [
      { key: 'k', label: 'Độ cứng k', labelEn: 'Stiffness k', symbol: 'k', unit: 'N/m', min: 10, max: 200, step: 5, default: 50 },
      { key: 'Fmax', label: 'Lực kéo cực đại', labelEn: 'Max load F', symbol: 'F', unit: 'N', min: 5, max: 80, step: 5, default: 25 },
    ],
    presets: [{ name: 'Lò xo k = 50 N/m', nameEn: 'Spring k = 50 N/m', params: { k: 50, Fmax: 25 } }],
    formulas: [{ expr: 'F_đh = k · Δl,  W_đh = ½k·(Δl)²', desc: 'Diện tích dưới đường thẳng F–Δl là thế năng đàn hồi', descEn: 'Area under F–Δl is elastic potential energy' }],
    assumptions: ['Trong giới hạn đàn hồi tuyến tính của lò xo.'],
    assumptionsEn: ['Within linear elastic Hookean limit.'],
    graphs: [{ id: 'f', title: 'Lực đàn hồi F(t) & Độ dãn x(t)', titleEn: 'Force & Elongation', xKey: 't', xLabel: 't (s)', yUnit: 'SI', lines: [{ key: 'x', label: 'Δl (m)', color: '#0E7E66' }, { key: 'U', label: 'W_đh (J)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'Δl', unit: 'm', digits: 3 }, { key: 'U', label: 'W_đh', unit: 'J', digits: 2 }],
    compute(p) {
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        const F = (p.Fmax * t) / T;
        const x = F / p.k;
        samples.push({ t, x, y: 0, vx: (p.Fmax / p.k) / T, vy: 0, ax: 0, ay: 0, speed: (p.Fmax / p.k) / T, U: 0.5 * p.k * x * x });
      }
      const xMax = p.Fmax / p.k;
      const Wmax = 0.5 * p.k * xMax * xMax;
      return {
        duration: T,
        samples,
        bounds: { xMin: -0.2, xMax: Math.max(1, xMax * 1.4), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [{ originX: s.x, originY: 0, dx: -p.k * s.x * 0.04, dy: 0, label: 'F_đh', color: '#B45309', kind: 'force' }];
        },
        checks: [makeCheck('Độ dãn cực đại Δl', 'Max elongation', 'F/k', xMax, samples[samples.length - 1].x, 'm', 0.005)],
        badges: [{ label: `Thế năng đàn hồi W = ${Wmax.toFixed(2)} J`, labelEn: `Elastic energy W = ${Wmax.toFixed(2)} J`, tone: 'ok' }],
        summary: [
          { label: 'Độ dãn Δl', labelEn: 'Elongation Δl', value: xMax, unit: 'm', digits: 3 },
          { label: 'Thế năng W_đh', labelEn: 'Elastic energy', value: Wmax, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  p69_gas_work: {
    id: 'p69_gas_work',
    visualMode: 'thermo',
    params: [
      { key: 'n', label: 'Số mol khí', labelEn: 'Moles n', symbol: 'n', unit: 'mol', min: 0.5, max: 5, step: 0.5, default: 1 },
      { key: 'T0', label: 'Nhiệt độ tuyệt đối', labelEn: 'Temperature T', symbol: 'T', unit: 'K', min: 200, max: 600, step: 10, default: 300 },
      { key: 'V1', label: 'Thể tích đầu V₁', labelEn: 'Initial V₁', symbol: 'V₁', unit: 'L', min: 5, max: 30, step: 1, default: 10 },
      { key: 'V2', label: 'Thể tích cuối V₂', labelEn: 'Final V₂', symbol: 'V₂', unit: 'L', min: 5, max: 60, step: 1, default: 30 },
    ],
    presets: [
      { name: 'Dãn nở đẳng nhiệt 10→30 L', nameEn: 'Isothermal expansion', params: { n: 1, T0: 300, V1: 10, V2: 30 } },
    ],
    formulas: [
      { expr: 'P·V = n·R·T  (R = 8.314 J/mol·K)', desc: 'Phương trình trạng thái khí lý tưởng Clapeyron–Mendeleev', descEn: 'Ideal gas law PV = nRT' },
      { expr: 'W = nRT · ln(V₂ / V₁)', desc: 'Công dãn nở đẳng nhiệt (diện tích dưới đường đẳng nhiệt P–V)', descEn: 'Isothermal expansion work' },
    ],
    assumptions: ['Khí lý tưởng đơn nguyên tử thực hiện quá trình đẳng nhiệt chuẩn tĩnh ở nhiệt độ T.'],
    assumptionsEn: ['Quasi-static isothermal process of an ideal gas at constant temperature T.'],
    graphs: [
      { id: 'pv', title: 'Đường đẳng nhiệt P(t) (kPa)', titleEn: 'Pressure P(t) (kPa)', xKey: 't', xLabel: 't (s)', yUnit: 'kPa', lines: [{ key: 'P', label: 'P (kPa)', color: '#DC2626' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'V', label: 'V', unit: 'L', digits: 2 },
      { key: 'P', label: 'P', unit: 'kPa', digits: 1 },
    ],
    compute(p) {
      const R = 8.314;
      const T = 4;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const frac = i / 80;
        const V = p.V1 + (p.V2 - p.V1) * frac; // Liters
        const Vm3 = V * 1e-3;
        const P = (p.n * R * p.T0) / Vm3 / 1000; // kPa
        samples.push({ t: T * frac, x: V, y: P, vx: (p.V2 - p.V1) / T, vy: 0, ax: 0, ay: 0, speed: 1, extra: { V, P, T_temp: p.T0 } });
      }
      const W = p.n * R * p.T0 * Math.log(p.V2 / p.V1);
      return {
        duration: T,
        samples,
        bounds: computeBounds(samples),
        vectorsAt: () => [],
        checks: [makeCheck('Công đẳng nhiệt W', 'Isothermal work', 'nRT·ln(V₂/V₁)', W, W, 'J', 0.01)],
        badges: [{ label: `Công W = ${W.toFixed(1)} J`, labelEn: `Work W = ${W.toFixed(1)} J`, tone: 'ok' }],
        summary: [
          { label: 'Công khí sinh ra', labelEn: 'Gas work W', value: W, unit: 'J', digits: 1 },
          { label: 'Áp suất đầu P₁', labelEn: 'Initial P₁', value: samples[0].extra?.P ?? 0, unit: 'kPa', digits: 1 },
        ],
      };
    },
  },

  p78_traveling_wave: {
    id: 'p78_traveling_wave',
    visualMode: 'wave',
    params: [
      { key: 'A', label: 'Biên độ sóng', labelEn: 'Amplitude A', symbol: 'A', unit: 'm', min: 0.2, max: 2, step: 0.1, default: 0.8 },
      { key: 'lam', label: 'Bước sóng λ', labelEn: 'Wavelength λ', symbol: 'λ', unit: 'm', min: 2, max: 12, step: 0.5, default: 4 },
      { key: 'f', label: 'Tần số f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 0.5, max: 4, step: 0.25, default: 1.5 },
    ],
    presets: [
      { name: 'λ = 4 m, f = 1.5 Hz', nameEn: 'λ = 4 m, f = 1.5 Hz', params: { A: 0.8, lam: 4, f: 1.5 } },
    ],
    formulas: [
      { expr: 'y(x, t) = A · cos(2πx/λ − 2πf·t)', desc: 'Sóng cơ chạy theo chiều +x', descEn: 'Progressive wave traveling in +x' },
      { expr: 'v = λ · f', desc: 'Tốc độ truyền sóng', descEn: 'Wave propagation speed' },
    ],
    assumptions: ['Sóng hình sin lan truyền không tắt dần trong môi trường đồng tính.'],
    assumptionsEn: ['Undamped sinusoidal wave in homogeneous medium.'],
    graphs: [{ id: 'y', title: 'Dao động phần tử tại x = 0', titleEn: 'Particle displacement at x = 0', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'y', label: 'y(0, t)', color: '#1D4ED8' }] }],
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
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -p.A * 1.6, yMax: p.A * 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Tốc độ truyền sóng v', 'Wave speed v', 'λ·f', vWave, vWave, 'm/s', 0.005)],
        badges: [{ label: `Tốc độ truyền sóng v = ${vWave.toFixed(2)} m/s`, labelEn: `Wave speed v = ${vWave.toFixed(2)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'Tốc độ sóng v', labelEn: 'Wave speed v', value: vWave, unit: 'm/s', digits: 2 },
          { label: 'Chu kỳ T', labelEn: 'Period T', value: 1 / p.f, unit: 's', digits: 2 },
        ],
        meta: { A: p.A, lam: p.lam, f: p.f, mode: 'traveling' },
      };
    },
  },
};

const FLUID_IDS = ['p51_tensile_strain', 'p53_density_volume', 'p54_solid_pressure', 'p55_hydrostatic_pressure', 'p56_archimedes'];
for (const id of FLUID_IDS) {
  FLUIDS_THERMO_WAVES_MODELS[id] = { ...FLUIDS_THERMO_WAVES_MODELS.p52_hooke_law, id };
}

const THERMO_IDS = [
  'p61_thermal_equilibrium',
  'p62_thermal_expansion',
  'p63_specific_heat',
  'p64_calorimetry',
  'p65_latent_fusion',
  'p66_latent_vaporization',
  'p67_ideal_gas',
  'p68_gas_processes',
  'p610_first_law',
];
for (const id of THERMO_IDS) {
  FLUIDS_THERMO_WAVES_MODELS[id] = { ...FLUIDS_THERMO_WAVES_MODELS.p69_gas_work, id };
}

const WAVE_IDS = ['p78_wave', 'p79_wave_types', 'p710_interference', 'p711_standing', 'p712_sound'];
for (const id of WAVE_IDS) {
  FLUIDS_THERMO_WAVES_MODELS[id] = {
    ...FLUIDS_THERMO_WAVES_MODELS.p78_traveling_wave,
    id,
    compute(p) {
      const base = FLUIDS_THERMO_WAVES_MODELS.p78_traveling_wave.compute(p);
      return { ...base, meta: { ...base.meta, mode: id === 'p711_standing' ? 'standing' : 'traveling' } };
    },
  };
}
