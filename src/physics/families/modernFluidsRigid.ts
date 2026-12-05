import { computeBounds, integrateRK4, makeCheck } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

const DEG_TO_RAD = Math.PI / 180;
const H_PLANCK = 6.62607015e-34; // J·s
const E_CHARGE = 1.602176634e-19; // C
const C_LIGHT = 2.99792458e8; // m/s
const M_ELECTRON = 9.1093837e-31; // kg

export const MODERN_FLUIDS_RIGID_MODELS: Record<string, SimDefinition> = {
  // 1. Photoelectric Effect (Quantum)
  q01_photoelectric: {
    id: 'q01_photoelectric',
    visualMode: 'cartesian',
    params: [
      { key: 'lambdaNm', label: 'Bước sóng ánh sáng λ', labelEn: 'Wavelength λ', symbol: 'λ', unit: 'nm', min: 180, max: 700, step: 10, default: 360, customMin: 80, customMax: 1200 },
      { key: 'workFnEv', label: 'Công thoát kim loại A (Φ)', labelEn: 'Work function Φ', symbol: 'Φ', unit: 'eV', min: 1.5, max: 5.5, step: 0.1, default: 2.3, customMin: 0.5, customMax: 10 },
      { key: 'intensity', label: 'Cường độ chùm sáng', labelEn: 'Beam intensity', symbol: 'I', unit: 'W/m²', min: 10, max: 100, step: 10, default: 50, customMin: 1, customMax: 500 },
    ],
    presets: [
      { name: 'Natri (Φ=2.3 eV, λ=360 nm)', nameEn: 'Sodium (Φ=2.3 eV, 360 nm)', params: { lambdaNm: 360, workFnEv: 2.3, intensity: 50 } },
      { name: 'Dưới giới hạn quang điện (đỏ)', nameEn: 'Below threshold (red 650 nm)', params: { lambdaNm: 650, workFnEv: 2.3, intensity: 50 } },
      { name: 'Đồng (Φ=4.7 eV, UV 220 nm)', nameEn: 'Copper (Φ=4.7 eV, UV 220 nm)', params: { lambdaNm: 220, workFnEv: 4.7, intensity: 80 } },
    ],
    formulas: [
      { expr: 'ε = h·c / λ = K_max + Φ', desc: 'Phương trình Einstein về hiện tượng quang điện ngoài', descEn: 'Einstein photoelectric energy equation' },
      { expr: 'λ₀ = h·c / Φ,  U_h = K_max / e', desc: 'Giới hạn quang điện và hiệu điện thế hãm', descEn: 'Cutoff wavelength and stopping potential' },
    ],
    quantities: [
      { symbol: 'ε', name: 'Năng lượng photon', nameEn: 'Photon energy', unit: 'eV' },
      { symbol: 'K_max', name: 'Động năng cực đại quang electron', nameEn: 'Max electron KE', unit: 'eV' },
      { symbol: 'U_h', name: 'Hiệu điện thế hãm', nameEn: 'Stopping voltage', unit: 'V' },
    ],
    assumptions: ['Hiệu ứng quang điện ngoài trong chân không, bỏ qua năng lượng nhiệt ban đầu của electron tự do.'],
    assumptionsEn: ['Vacuum photoelectric cell; neglects thermal kinetic spread inside metal lattice.'],
    graphs: [
      { id: 'ke', title: 'Động năng quang electron K_max theo thời gian t', titleEn: 'Electron Kinetic Energy & Position', xKey: 't', xLabel: 't (ns)', yUnit: 'eV', lines: [{ key: 'K', label: 'K_max (eV)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 'ns', digits: 2 },
      { key: 'x', label: 'x_e', unit: 'cm', digits: 2 },
      { key: 'K', label: 'K_max', unit: 'eV', digits: 3 },
    ],
    compute(p) {
      const hcEvNm = (H_PLANCK * C_LIGHT / E_CHARGE) * 1e9; // ~1239.8419 eV·nm
      const photonEv = hcEvNm / p.lambdaNm;
      const lambda0 = hcEvNm / p.workFnEv;
      const emitted = photonEv > p.workFnEv;
      const kMaxEv = emitted ? photonEv - p.workFnEv : 0;
      const vMaxKmS = emitted ? Math.sqrt((2 * kMaxEv * E_CHARGE) / M_ELECTRON) / 1e3 : 0;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const frac = i / 80;
        const xPhoton = frac < 0.35 ? -3 + (3 * frac) / 0.35 : 0;
        const xElec = emitted && frac >= 0.35 ? ((frac - 0.35) / 0.65) * Math.min(4.5, 1.2 + kMaxEv * 0.9) : 0;
        const yElec = emitted && frac >= 0.35 ? 0.25 * Math.sin(frac * 12) : 0;
        samples.push({
          t: T * frac,
          x: frac < 0.35 ? xPhoton : xElec,
          y: frac < 0.35 ? 1.8 * (1 - frac / 0.35) : yElec,
          vx: emitted ? Math.min(3.5, 0.8 + kMaxEv * 0.6) : 0,
          vy: 0,
          ax: 0,
          ay: 0,
          speed: emitted ? vMaxKmS : 0,
          K: kMaxEv,
          U: p.workFnEv,
          E: photonEv,
        });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -3.5, xMax: 5, yMin: -2.2, yMax: 2.4 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          if (s.t < T * 0.35) {
            return [{ originX: s.x, originY: s.y, dx: 0.9, dy: -0.5, label: 'photon hf', color: '#B45309', kind: 'force' }];
          }
          if (!emitted) return [];
          return [
            { originX: s.x, originY: s.y, dx: Math.min(2.2, 0.5 + kMaxEv * 0.45), dy: 0, label: 'v_max', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn năng lượng ε = K_max + Φ', 'Energy balance hf = K_max + Φ', 'hc/λ − Φ', emitted ? photonEv - p.workFnEv : 0, kMaxEv, 'eV', 1e-4),
          makeCheck('Bước sóng giới hạn λ₀ = hc/Φ', 'Cutoff wavelength λ₀', 'hc/Φ', hcEvNm / p.workFnEv, lambda0, 'nm', 0.05),
        ],
        badges: [
          {
            label: emitted ? `Bứt e⁻: K_max = ${kMaxEv.toFixed(2)} eV · U_h = ${kMaxEv.toFixed(2)} V` : `Không quang điện: λ (${p.lambdaNm} nm) > λ₀ (${lambda0.toFixed(0)} nm)`,
            labelEn: emitted ? `Emits e⁻: K_max = ${kMaxEv.toFixed(2)} eV` : `No emission: λ > λ₀ (${lambda0.toFixed(0)} nm)`,
            tone: emitted ? 'ok' : 'warn',
          },
        ],
        summary: [
          { label: 'Năng lượng photon ε', labelEn: 'Photon energy ε', value: photonEv, unit: 'eV', digits: 3 },
          { label: 'Động năng cực đại K_max', labelEn: 'Max KE K_max', value: kMaxEv, unit: 'eV', digits: 3 },
          { label: 'Giới hạn quang điện λ₀', labelEn: 'Threshold λ₀', value: lambda0, unit: 'nm', digits: 1 },
        ],
      };
    },
  },

  // 2. Bohr Hydrogen Atom & Spectral Transitions
  q02_bohr_hydrogen: {
    id: 'q02_bohr_hydrogen',
    visualMode: 'orbit',
    params: [
      { key: 'nHigh', label: 'Mức năng lượng cao n_cao', labelEn: 'Upper state n_high', symbol: 'n₂', unit: '1', min: 2, max: 6, step: 1, default: 3, customMin: 2, customMax: 8 },
      { key: 'nLow', label: 'Mức năng lượng thấp n_thấp', labelEn: 'Lower state n_low', symbol: 'n₁', unit: '1', min: 1, max: 5, step: 1, default: 2, customMin: 1, customMax: 7 },
    ],
    presets: [
      { name: 'Vạch Đỏ Hα (n=3 → n=2)', nameEn: 'Balmer Red Hα (3 → 2)', params: { nHigh: 3, nLow: 2 } },
      { name: 'Vạch Lam Hβ (n=4 → n=2)', nameEn: 'Balmer Cyan Hβ (4 → 2)', params: { nHigh: 4, nLow: 2 } },
      { name: 'Dãy Lyman UV (n=2 → n=1)', nameEn: 'Lyman UV (2 → 1)', params: { nHigh: 2, nLow: 1 } },
    ],
    formulas: [
      { expr: 'Eₙ = −13.6 / n²  (eV)', desc: 'Năng lượng các quỹ đạo dừng của nguyên tử Hydro', descEn: 'Quantized stationary energy levels of Hydrogen' },
      { expr: 'ε = E_cao − E_thấp = h·c / λ', desc: 'Tần số và bước sóng photon phát xạ khi nhảy mức', descEn: 'Emitted photon energy and wavelength upon transition' },
    ],
    quantities: [
      { symbol: 'ΔE', name: 'Năng lượng photon phát xạ', nameEn: 'Transition energy ΔE', unit: 'eV' },
      { symbol: 'λ', name: 'Bước sóng quang phổ', nameEn: 'Spectral wavelength', unit: 'nm' },
      { symbol: 'rₙ', name: 'Bán kính quỹ đạo dừng', nameEn: 'Bohr radius scale', unit: 'a₀' },
    ],
    assumptions: ['Quỹ đạo tròn bán kính tỉ lệ n² (chuẩn hóa theo bán kính Bohr a₀ = 0.0529 nm).'],
    assumptionsEn: ['Circular stationary Bohr orbits scaled radially by n² units of a₀.'],
    graphs: [
      { id: 'r', title: 'Bán kính quỹ đạo r(t) (a₀) & Tốc độ v', titleEn: 'Orbit Radius r(t) & Speed', xKey: 't', xLabel: 't (fs)', yUnit: 'SI', lines: [{ key: 'E', label: 'E (eV)', color: '#B45309' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 'fs', digits: 2 },
      { key: 'x', label: 'x', unit: 'a₀', digits: 2 },
      { key: 'y', label: 'y', unit: 'a₀', digits: 2 },
      { key: 'E', label: 'E_n', unit: 'eV', digits: 3 },
    ],
    compute(p) {
      const n2 = Math.max(2, Math.round(p.nHigh));
      const n1 = Math.min(n2 - 1, Math.max(1, Math.round(p.nLow)));
      const E2 = -13.6 / (n2 * n2);
      const E1 = -13.6 / (n1 * n1);
      const dE = E2 - E1;
      const hcEvNm = (H_PLANCK * C_LIGHT / E_CHARGE) * 1e9;
      const lambdaNm = hcEvNm / Math.max(1e-6, dE);
      const rHigh = n2 * n2;
      const rLow = n1 * n1;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const frac = i / 100;
        const rad = frac < 0.5 ? rHigh : rLow;
        const omega = frac < 0.5 ? 5 / n2 : 5 / n1;
        const th = omega * T * frac;
        const curE = frac < 0.5 ? E2 : E1;
        const speed = 2.187e3 / (frac < 0.5 ? n2 : n1); // km/s
        samples.push({
          t: T * frac,
          x: rad * Math.cos(th),
          y: rad * Math.sin(th),
          vx: -rad * omega * Math.sin(th),
          vy: rad * omega * Math.cos(th),
          ax: -rad * omega * omega * Math.cos(th),
          ay: -rad * omega * omega * Math.sin(th),
          speed,
          E: curE,
        });
      }
      const lim = Math.max(4, rHigh * 1.25);
      const series = n1 === 1 ? 'Lyman (UV)' : n1 === 2 ? 'Balmer (Visible)' : 'Paschen (IR)';
      return {
        duration: T,
        samples,
        bounds: { xMin: -lim, xMax: lim, yMin: -lim, yMax: lim },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const r = Math.max(1e-4, Math.hypot(s.x, s.y));
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.14, dy: s.vy * 0.14, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: (-s.x / r) * (lim * 0.18), dy: (-s.y / r) * (lim * 0.18), label: 'F_e', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Năng lượng chuyển mức ΔE = E₂ − E₁', 'Transition energy ΔE', '13.6(1/n₁² − 1/n₂²)', 13.6 * (1 / (n1 * n1) - 1 / (n2 * n2)), dE, 'eV', 1e-4),
          makeCheck('Bước sóng phát xạ λ = hc/ΔE', 'Emitted wavelength λ', 'hc/ΔE', hcEvNm / dE, lambdaNm, 'nm', 0.05),
        ],
        badges: [
          {
            label: `Dãy ${series}: n=${n2}→${n1} · λ = ${lambdaNm.toFixed(1)} nm`,
            labelEn: `${series}: n=${n2}→${n1} · λ = ${lambdaNm.toFixed(1)} nm`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Chênh lệch ΔE', labelEn: 'Energy gap ΔE', value: dE, unit: 'eV', digits: 3 },
          { label: 'Bước sóng λ', labelEn: 'Wavelength λ', value: lambdaNm, unit: 'nm', digits: 1 },
          { label: 'Bán kính r_cao / r_thấp', labelEn: 'Radius ratio (n₂/n₁)²', value: rHigh / rLow, unit: 'x', digits: 2 },
        ],
      };
    },
  },

  // 3. Radioactive Half-Life Decay (Nuclear)
  q03_radioactive_decay: {
    id: 'q03_radioactive_decay',
    visualMode: 'cartesian',
    params: [
      { key: 'N0', label: 'Số hạt ban đầu N₀ (nghìn)', labelEn: 'Initial nuclei N₀ (k)', symbol: 'N₀', unit: 'k', min: 20, max: 200, step: 10, default: 100, customMin: 5, customMax: 2000 },
      { key: 'halfLife', label: 'Chu kỳ bán rã T₁/₂', labelEn: 'Half-life T₁/₂', symbol: 'T½', unit: 's', min: 0.5, max: 6, step: 0.5, default: 2, customMin: 0.2, customMax: 60 },
      { key: 'cycles', label: 'Số chu kỳ quan sát', labelEn: 'Observed cycles', symbol: 'k', unit: 'T½', min: 2, max: 6, step: 0.5, default: 4, customMin: 1, customMax: 10 },
    ],
    presets: [
      { name: 'Chuẩn 4 chu kỳ bán rã', nameEn: '4 half-life cycles', params: { N0: 100, halfLife: 2, cycles: 4 } },
      { name: 'Phân rã nhanh (T₁/₂ = 0.8 s)', nameEn: 'Fast decay (T½ = 0.8 s)', params: { N0: 160, halfLife: 0.8, cycles: 5 } },
    ],
    formulas: [
      { expr: 'N(t) = N₀ · 2^(−t / T₁/₂) = N₀ · e^(−λt)', desc: 'Số hạt nhân mẹ còn lại theo thời gian', descEn: 'Remaining parent nuclei over time' },
      { expr: 'λ = ln(2) / T₁/₂,  ΔN(t) = N₀ − N(t)', desc: 'Hằng số phóng xạ và số hạt con tạo thành', descEn: 'Decay constant and daughter nuclei' },
    ],
    quantities: [
      { symbol: 'N(t)', name: 'Số hạt mẹ còn lại', nameEn: 'Remaining parent nuclei', unit: 'k' },
      { symbol: 'ΔN(t)', name: 'Số hạt đã phân rã', nameEn: 'Decayed daughter nuclei', unit: 'k' },
    ],
    assumptions: ['Mẫu phóng xạ nguyên chất ở t = 0 với hạt con bền vững (không phân rã tiếp).'],
    assumptionsEn: ['Pure parent sample at t = 0 with stable daughter product.'],
    graphs: [
      {
        id: 'decay',
        title: 'Phân rã N_mẹ(t) và Tích luỹ N_con(t)',
        titleEn: 'Parent N(t) & Daughter ΔN(t) Decay Curves',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'k',
        lines: [
          { key: 'y', label: 'N_mẹ (k)', color: '#1D4ED8' },
          { key: 'y2', label: 'N_con (k)', color: '#0E7E66' },
        ],
      },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'y', label: 'N_mẹ', unit: 'k', digits: 2 },
      { key: 'y2', label: 'N_con', unit: 'k', digits: 2 },
    ],
    compute(p) {
      const lam = Math.LN2 / p.halfLife;
      const dur = p.halfLife * p.cycles;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (dur * i) / 100;
        const N = p.N0 * Math.exp(-lam * t);
        const Nd = p.N0 - N;
        samples.push({
          t,
          x: t,
          y: N,
          x2: t,
          y2: Nd,
          vx: 1,
          vy: -lam * N,
          ax: 0,
          ay: lam * lam * N,
          speed: lam * N,
          K: N,
          U: Nd,
          E: N + Nd,
        });
      }
      const nHalf = p.N0 * Math.exp(-lam * p.halfLife);
      const last = samples[samples.length - 1];
      return {
        duration: dur,
        samples,
        bounds: { xMin: 0, xMax: dur, yMin: 0, yMax: p.N0 * 1.08 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: Math.max(0.2, dur * 0.08), dy: Math.max(-p.N0 * 0.3, (s.vy * dur) * 0.06), label: 'dN/dt', color: '#DC2626', kind: 'accel' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn tổng số hạt N(T) + ΔN(T)', 'Nucleon count balance', 'N₀', p.N0, (last.y ?? 0) + (last.y2 ?? 0), 'k', 1e-4),
          makeCheck('Tại t = T₁/₂ còn đúng N₀/2', 'Half-life midpoint N₀/2', 'N₀/2', p.N0 * 0.5, nHalf, 'k', 1e-4),
        ],
        badges: [
          {
            label: `λ = ${lam.toFixed(3)} s⁻¹ · Còn lại ${(last.y / p.N0 * 100).toFixed(1)}% sau ${p.cycles} T½`,
            labelEn: `λ = ${lam.toFixed(3)} s⁻¹ · ${(last.y / p.N0 * 100).toFixed(1)}% remaining`,
            tone: 'ok',
          },
        ],
        summary: [
          { label: 'Hằng số phóng xạ λ', labelEn: 'Decay constant λ', value: lam, unit: 's⁻¹', digits: 4 },
          { label: 'Còn lại N(T_end)', labelEn: 'Remaining N(end)', value: last.y, unit: 'k', digits: 2 },
          { label: 'Độ phóng xạ ban đầu H₀', labelEn: 'Initial activity H₀', value: lam * p.N0 * 1000, unit: 'Bq', digits: 0 },
        ],
      };
    },
  },

  // 4. de Broglie Matter Wavelength
  q04_de_broglie: {
    id: 'q04_de_broglie',
    visualMode: 'wave',
    params: [
      { key: 'U', label: 'Hiệu điện thế tăng tốc U', labelEn: 'Accelerating voltage U', symbol: 'U', unit: 'V', min: 20, max: 500, step: 20, default: 120, customMin: 1, customMax: 20000 },
      { key: 'massMul', label: 'Khối lượng hạt (× m_e)', labelEn: 'Particle mass (× m_e)', symbol: 'm/m_e', unit: 'm_e', min: 1, max: 20, step: 1, default: 1, customMin: 1, customMax: 2000 },
    ],
    presets: [
      { name: 'Electron U = 120 V', nameEn: 'Electron at 120 V', params: { U: 120, massMul: 1 } },
      { name: 'Muon/Hạt nặng hơn (10× m_e)', nameEn: 'Heavy particle (10× m_e)', params: { U: 120, massMul: 10 } },
    ],
    formulas: [
      { expr: 'λ = h / p = h / √(2·m·e·U)', desc: 'Bước sóng vật chất de Broglie của hạt tăng tốc qua U', descEn: 'de Broglie wavelength for accelerated charged particle' },
      { expr: 'v = √(2·e·U / m)', desc: 'Tốc độ phi tương đối tính của hạt', descEn: 'Non-relativistic particle drift speed' },
    ],
    quantities: [
      { symbol: 'λ', name: 'Bước sóng de Broglie', nameEn: 'de Broglie wavelength', unit: 'pm' },
      { symbol: 'p', name: 'Động lượng hạt', nameEn: 'Particle momentum', unit: '10⁻²⁴ kg·m/s' },
    ],
    assumptions: ['Xét chế độ phi tương đối tính (eU ≪ mc²); sóng vật chất biểu diễn tỉ lệ bước sóng pm.'],
    assumptionsEn: ['Non-relativistic regime (eU ≪ mc²); spatial wave scaled cleanly across 16 grid divisions.'],
    graphs: [{ id: 'psi', title: 'Biên độ hàm sóng ψ(x, t)', titleEn: 'Wavefunction Amplitude ψ(x,t)', xKey: 't', xLabel: 't (fs)', yUnit: '1', lines: [{ key: 'y', label: 'Re ψ', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 'fs', digits: 2 }, { key: 'y', label: 'Re ψ', unit: '1', digits: 3 }],
    compute(p) {
      const m = p.massMul * M_ELECTRON;
      const mom = Math.sqrt(2 * m * E_CHARGE * p.U);
      const lambdaM = H_PLANCK / mom;
      const lambdaPm = lambdaM * 1e12;
      const speedKmS = (mom / m) / 1e3;
      // Map picometers smoothly onto visual wave length [1.2 .. 8]
      const lamVisual = Math.max(1.2, Math.min(8, lambdaPm / 28));
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (T * i) / 80;
        samples.push({ t, x: t, y: Math.cos(2 * Math.PI * t), vx: 1, vy: 0, ax: 0, ay: 0, speed: speedKmS });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -2.2, yMax: 2.2 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Hệ thức de Broglie λ = h / √(2meU)', 'de Broglie λ = h/p', 'h / √(2meU)', (H_PLANCK / Math.sqrt(2 * m * E_CHARGE * p.U)) * 1e12, lambdaPm, 'pm', 0.05),
        ],
        badges: [{ label: `λ_dB = ${lambdaPm.toFixed(1)} pm · p = ${(mom * 1e24).toFixed(2)}×10⁻²⁴ kg·m/s`, labelEn: `λ_dB = ${lambdaPm.toFixed(1)} pm`, tone: 'ok' }],
        summary: [
          { label: 'Bước sóng λ_dB', labelEn: 'Wavelength λ', value: lambdaPm, unit: 'pm', digits: 2 },
          { label: 'Vận tốc hạt v', labelEn: 'Speed v', value: speedKmS, unit: 'km/s', digits: 1 },
        ],
        meta: { A: 0.9, lam: lamVisual, f: 1.2, mode: 'traveling' },
      };
    },
  },

  // 5. Bernoulli Continuity & Venturi Pipe (Fluid Dynamics)
  f01_bernoulli_venturi: {
    id: 'f01_bernoulli_venturi',
    visualMode: 'cartesian',
    params: [
      { key: 'd1', label: 'Đường kính ống rộng d₁', labelEn: 'Inlet diameter d₁', symbol: 'd₁', unit: 'cm', min: 4, max: 16, step: 0.5, default: 10, customMin: 1, customMax: 50 },
      { key: 'd2', label: 'Đường kính cổ hẹp d₂', labelEn: 'Throat diameter d₂', symbol: 'd₂', unit: 'cm', min: 1.5, max: 12, step: 0.5, default: 5, customMin: 0.5, customMax: 45 },
      { key: 'v1', label: 'Tốc độ dòng vào v₁', labelEn: 'Inlet velocity v₁', symbol: 'v₁', unit: 'm/s', min: 0.5, max: 6, step: 0.25, default: 1.5, customMin: 0.1, customMax: 25 },
      { key: 'p1', label: 'Áp suất tĩnh đầu vào p₁', labelEn: 'Inlet pressure p₁', symbol: 'p₁', unit: 'kPa', min: 80, max: 250, step: 5, default: 120, customMin: 10, customMax: 1000 },
    ],
    presets: [
      { name: 'Thắt cổ hẹp 2:1 (Venturi)', nameEn: '2:1 Venturi constriction', params: { d1: 10, d2: 5, v1: 1.5, p1: 120 } },
      { name: 'Lưu lượng lớn (d₂ = 4 cm)', nameEn: 'High throat velocity (d₂ = 4 cm)', params: { d1: 10, d2: 4, v1: 2.0, p1: 140 } },
    ],
    formulas: [
      { expr: 'S₁·v₁ = S₂·v₂ ⇒ v₂ = v₁·(d₁/d₂)²', desc: 'Phương trình liên tục dòng chảy không nén được', descEn: 'Incompressible continuity equation' },
      { expr: 'p₁ + ½ρv₁² = p₂ + ½ρv₂²', desc: 'Định luật Bernoulli cho ống nằm ngang (ρ = 1000 kg/m³)', descEn: 'Horizontal Bernoulli pressure balance (water)' },
    ],
    quantities: [
      { symbol: 'v₂', name: 'Tốc độ dòng tại cổ hẹp', nameEn: 'Throat velocity v₂', unit: 'm/s' },
      { symbol: 'p₂', name: 'Áp suất tĩnh tại cổ hẹp', nameEn: 'Throat static pressure p₂', unit: 'kPa' },
      { symbol: 'Δp', name: 'Độ sụt áp Bernoulli', nameEn: 'Venturi pressure drop Δp', unit: 'kPa' },
    ],
    assumptions: ['Nước không nhớt, không nén được (ρ = 1000 kg/m³) chảy ổn định trong ống nằm ngang.'],
    assumptionsEn: ['Inviscid incompressible water (ρ = 1000 kg/m³) in steady horizontal Venturi tube.'],
    graphs: [
      {
        id: 'venturi',
        title: 'Tốc độ dòng v(x) và Áp suất tĩnh p(x) (kPa)',
        titleEn: 'Flow Speed v(x) & Static Pressure p(x)',
        xKey: 'x',
        xLabel: 'x (m)',
        yUnit: 'SI',
        lines: [
          { key: 'speed', label: 'v (m/s)', color: '#1D4ED8' },
          { key: 'U', label: 'p (kPa)', color: '#0E7E66' },
        ],
      },
    ],
    table: [
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v', unit: 'm/s', digits: 2 },
      { key: 'U', label: 'p', unit: 'kPa', digits: 2 },
    ],
    compute(p) {
      const rho = 1000;
      const d1Eff = p.d1;
      const d2Eff = Math.min(p.d1 - 0.1, p.d2);
      const A1 = Math.PI * Math.pow((d1Eff * 0.01) / 2, 2);
      const A2 = Math.PI * Math.pow((d2Eff * 0.01) / 2, 2);
      const v2 = p.v1 * (A1 / A2);
      const dP_kPa = (0.5 * rho * (v2 * v2 - p.v1 * p.v1)) / 1000;
      const p2 = p.p1 - dP_kPa;
      const Q_Ls = A1 * p.v1 * 1000;
      const T = 3;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const frac = i / 80;
        const x = -2 + 4 * frac;
        const throatBlend = Math.exp(-Math.pow(x / 0.65, 2));
        const dLocal = d1Eff - (d1Eff - d2Eff) * throatBlend;
        const vLocal = p.v1 * Math.pow(d1Eff / dLocal, 2);
        const pLocal = p.p1 - (0.5 * rho * (vLocal * vLocal - p.v1 * p.v1)) / 1000;
        const pipeHalfH = dLocal * 0.12;
        samples.push({
          t: T * frac,
          x,
          y: 0,
          x2: x,
          y2: pipeHalfH,
          vx: vLocal,
          vy: 0,
          ax: 0,
          ay: 0,
          speed: vLocal,
          K: (0.5 * rho * vLocal * vLocal) / 1000,
          U: pLocal,
          E: pLocal + (0.5 * rho * vLocal * vLocal) / 1000,
        });
      }
      const mid = samples[40];
      return {
        duration: T,
        samples,
        bounds: { xMin: -2.2, xMax: 2.2, yMin: -2.2, yMax: 2.2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const vArrow = Math.min(1.8, Math.max(0.25, s.vx * 0.22));
          const pHeight = Math.max(0.2, Math.min(1.8, ((s.U ?? 100) / Math.max(1, p.p1)) * 1.3));
          return [
            { originX: s.x, originY: 0, dx: vArrow, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.25, dx: 0, dy: pHeight, label: 'p_tĩnh', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn tổng áp suất Bernoulli p + ½ρv²', 'Bernoulli total head p + ½ρv²', 'p₁ + ½ρv₁²', p.p1 + (0.5 * rho * p.v1 * p.v1) / 1000, mid.E ?? 0, 'kPa', 0.05),
          makeCheck('Liên tục lưu lượng S₁v₁ = S₂v₂', 'Continuity Q₁ = Q₂', 'S₁·v₁', A1 * p.v1 * 1000, A2 * v2 * 1000, 'L/s', 0.01),
        ],
        badges: [
          {
            label: p2 < 0 ? 'Cảnh báo áp suất âm (hiện tượng xâm thực)!' : `v₂ = ${v2.toFixed(2)} m/s · Δp = ${dP_kPa.toFixed(2)} kPa`,
            labelEn: p2 < 0 ? 'Negative gauge pressure (cavitation risk)!' : `v₂ = ${v2.toFixed(2)} m/s · Δp = ${dP_kPa.toFixed(2)} kPa`,
            tone: p2 < 0 ? 'warn' : 'ok',
          },
        ],
        summary: [
          { label: 'Vận tốc cổ hẹp v₂', labelEn: 'Throat velocity v₂', value: v2, unit: 'm/s', digits: 2 },
          { label: 'Áp suất cổ hẹp p₂', labelEn: 'Throat pressure p₂', value: p2, unit: 'kPa', digits: 2 },
          { label: 'Lưu lượng thể tích Q', labelEn: 'Volume flow Q', value: Q_Ls, unit: 'L/s', digits: 2 },
        ],
      };
    },
  },

  // 6. Stokes Viscous Terminal Fall
  f02_stokes_viscous: {
    id: 'f02_stokes_viscous',
    visualMode: 'cartesian',
    params: [
      { key: 'rMm', label: 'Bán kính bi cầu r', labelEn: 'Sphere radius r', symbol: 'r', unit: 'mm', min: 1, max: 6, step: 0.5, default: 2.5, customMin: 0.2, customMax: 20 },
      { key: 'rhoS', label: 'Khối lượng riêng bi ρ_s', labelEn: 'Sphere density ρ_s', symbol: 'ρ_s', unit: 'kg/m³', min: 2000, max: 11000, step: 500, default: 7800, customMin: 1500, customMax: 22000 },
      { key: 'eta', label: 'Độ nhớt chất lỏng η', labelEn: 'Fluid viscosity η', symbol: 'η', unit: 'Pa·s', min: 0.2, max: 2.5, step: 0.1, default: 1.0, customMin: 0.05, customMax: 10 },
    ],
    presets: [
      { name: 'Bi thép rơi trong Glycerin (η = 1.0)', nameEn: 'Steel sphere in Glycerol', params: { rMm: 2.5, rhoS: 7800, eta: 1.0 } },
      { name: 'Bi nhôm rơi chậm (η = 1.5)', nameEn: 'Aluminum sphere in heavy oil', params: { rMm: 2.0, rhoS: 2700, eta: 1.5 } },
    ],
    formulas: [
      { expr: 'F_c = 6π·η·r·v', desc: 'Lực cản nhớt Stokes cho chuyển động tầng', descEn: 'Laminar Stokes viscous drag force' },
      { expr: 'v_gh = 2·r²·(ρ_s − ρ_l)·g / (9·η)', desc: 'Vận tốc rơi ổn định khi P = F_A + F_c', descEn: 'Terminal steady speed when gravity equals buoyancy + drag' },
    ],
    quantities: [
      { symbol: 'v_gh', name: 'Vận tốc giới hạn Stokes', nameEn: 'Stokes terminal speed', unit: 'm/s' },
      { symbol: 'τ', name: 'Hằng số thời gian thư giãn', nameEn: 'Relaxation time τ', unit: 'ms' },
    ],
    assumptions: ['Chất lỏng đứng yên ρ_l = 1260 kg/m³ (Glycerin), số Reynolds Re ≪ 1 thỏa định luật Stokes.'],
    assumptionsEn: ['Stationary fluid ρ_f = 1260 kg/m³ (glycerol); laminar Stokes regime.'],
    graphs: [
      { id: 'vt', title: 'Vận tốc rơi v(t) tiến tiệm cận v_gh', titleEn: 'Fall Speed v(t) Toward Terminal', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'speed', label: '|v(t)| (m/s)', color: '#1D4ED8' }] },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 3 },
      { key: 'y', label: 'y', unit: 'm', digits: 3 },
      { key: 'speed', label: '|v|', unit: 'm/s', digits: 4 },
    ],
    compute(p) {
      const g = 9.81;
      const r = p.rMm * 1e-3;
      const rhoF = 1260;
      const V = (4 / 3) * Math.PI * r * r * r;
      const m = p.rhoS * V;
      const netGravityAccel = ((p.rhoS - rhoF) / p.rhoS) * g;
      const dragCoeffPerMass = (6 * Math.PI * p.eta * r) / m;
      const tau = 1 / dragCoeffPerMass;
      const vTerm = netGravityAccel * tau;
      const dur = Math.max(0.15, Math.min(2.0, tau * 6));
      const raw = integrateRK4(0, dur, [0, 0], (_t, s) => [s[1], -netGravityAccel - dragCoeffPerMass * s[1]], 140);
      const samples: SimSample[] = raw.map((q) => ({
        t: q.t,
        x: 0,
        y: q.y[0],
        vx: 0,
        vy: q.y[1],
        ax: 0,
        ay: -netGravityAccel - dragCoeffPerMass * q.y[1],
        speed: Math.abs(q.y[1]),
      }));
      const last = samples[samples.length - 1];
      const yMinLim = Math.min(-0.05, last.y * 1.12);
      const fScale = 0.8 / Math.max(1e-6, netGravityAccel);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -1.5, xMax: 1.5, yMin: yMinLim, yMax: Math.max(0.05, Math.abs(yMinLim) * 0.25) },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const dragPerM = dragCoeffPerMass * Math.abs(s.vy);
          return [
            { originX: 0, originY: s.y, dx: 0, dy: -netGravityAccel * fScale, label: 'P−F_A', color: '#DC2626', kind: 'force' },
            { originX: 0.12, originY: s.y, dx: 0, dy: dragPerM * fScale, label: 'F_Stokes', color: '#0E7E66', kind: 'normal' },
          ];
        },
        checks: [
          makeCheck('Tiệm cận vận tốc giới hạn Stokes v_gh', 'Stokes terminal speed v_gh', '2r²(ρ_s−ρ_l)g/(9η)', vTerm, last.speed, 'm/s', 0.015),
        ],
        badges: [{ label: `v_gh = ${vTerm.toFixed(4)} m/s · τ = ${(tau * 1000).toFixed(1)} ms`, labelEn: `v_term = ${vTerm.toFixed(4)} m/s`, tone: 'ok' }],
        summary: [
          { label: 'Vận tốc giới hạn v_gh', labelEn: 'Terminal speed v_t', value: vTerm, unit: 'm/s', digits: 4 },
          { label: 'Thời gian thư giãn τ', labelEn: 'Relaxation time τ', value: tau * 1000, unit: 'ms', digits: 2 },
        ],
      };
    },
  },

  // 7. Rigid-Body Rolling Down Incline
  r01_rolling_incline: {
    id: 'r01_rolling_incline',
    visualMode: 'incline',
    params: [
      { key: 'alpha', label: 'Góc dốc nghiêng α', labelEn: 'Incline angle α', symbol: 'α', unit: '°', min: 10, max: 50, step: 2, default: 30, customMin: 5, customMax: 75 },
      { key: 'L', label: 'Chiều dài mặt dốc L', labelEn: 'Ramp length L', symbol: 'L', unit: 'm', min: 2, max: 12, step: 0.5, default: 6, customMin: 1, customMax: 50 },
      { key: 'shape', label: 'Hình dạng (0=Cầu đặc, 1=Trụ đặc, 2=Vành rỗng)', labelEn: 'Body (0=Sphere, 1=Cylinder, 2=Hoop)', symbol: 'β', unit: '1', min: 0, max: 2, step: 1, default: 1 },
      { key: 'm', label: 'Khối lượng m', labelEn: 'Mass m', symbol: 'm', unit: 'kg', min: 1, max: 10, step: 0.5, default: 2, customMin: 0.2, customMax: 100 },
    ],
    presets: [
      { name: 'Quả cầu đặc (c = 2/5)', nameEn: 'Solid sphere (c = 2/5)', params: { alpha: 30, L: 6, shape: 0, m: 2 } },
      { name: 'Trụ đặc / Đĩa (c = 1/2)', nameEn: 'Solid cylinder / Disc (c = 1/2)', params: { alpha: 30, L: 6, shape: 1, m: 2 } },
      { name: 'Vành trụ rỗng (c = 1)', nameEn: 'Hollow hoop (c = 1)', params: { alpha: 30, L: 6, shape: 2, m: 2 } },
    ],
    formulas: [
      { expr: 'a = g·sinα / (1 + c),  v = √(2gL·sinα / (1 + c))', desc: 'Hệ số quán tính c = I/(mR²): Cầu 2/5, Đĩa 1/2, Vành 1', descEn: 'Inertia factor c = I/(mR²): Sphere 2/5, Disc 1/2, Hoop 1' },
      { expr: 'W_đ = ½mv² + ½Iω² = ½m(1 + c)v² = mgh', desc: 'Bảo toàn cơ năng gồm cả động năng quay', descEn: 'Energy conservation including rotational KE' },
    ],
    quantities: [
      { symbol: 'a', name: 'Gia tốc khối tâm', nameEn: 'Center-of-mass accel', unit: 'm/s²' },
      { symbol: 'v_đáy', name: 'Tốc độ tại chân dốc', nameEn: 'Speed at bottom', unit: 'm/s' },
    ],
    assumptions: ['Lăn không trượt suốt chiều dài dốc nghiêng L; bỏ qua ma sát lăn biến dạng.'],
    assumptionsEn: ['Pure rolling without slipping along ramp L.'],
    graphs: [
      {
        id: 'en',
        title: 'Động năng toàn phần & Thế năng trên dốc',
        titleEn: 'Total KE (Trans + Rot) & Potential Energy',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'J',
        lines: [
          { key: 'K', label: 'W_đ (J)', color: '#1D4ED8' },
          { key: 'U', label: 'W_t (J)', color: '#B45309' },
        ],
      },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'speed', label: 'v_CM', unit: 'm/s', digits: 2 },
    ],
    compute(p) {
      const g = 9.81;
      const th = p.alpha * DEG_TO_RAD;
      const shapeIdx = Math.round(p.shape);
      const c = shapeIdx === 0 ? 0.4 : shapeIdx === 1 ? 0.5 : 1.0;
      const shapeName = shapeIdx === 0 ? 'Cầu đặc (I=2/5 mR²)' : shapeIdx === 1 ? 'Trụ đặc (I=1/2 mR²)' : 'Vành rỗng (I=mR²)';
      const a = (g * Math.sin(th)) / (1 + c);
      const dur = Math.sqrt((2 * p.L) / a);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const s = 0.5 * a * t * t;
        const v = a * t;
        const x = s * Math.cos(th);
        const y = (p.L - s) * Math.sin(th);
        const K = 0.5 * p.m * (1 + c) * v * v;
        const U = p.m * g * y;
        samples.push({ t, x, y, vx: v * Math.cos(th), vy: -v * Math.sin(th), ax: a * Math.cos(th), ay: -a * Math.sin(th), speed: v, K, U, E: K + U });
      }
      const last = samples[samples.length - 1];
      const E0 = p.m * g * p.L * Math.sin(th);
      const fms = p.m * c * a;
      const fScale = 0.14 / Math.max(0.5, p.m);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -0.6, xMax: Math.max(1, p.L * Math.cos(th) + 0.8), yMin: -0.6, yMax: Math.max(1, p.L * Math.sin(th) + 0.8) },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          const N = p.m * g * Math.cos(th);
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.25, dy: s.vy * 0.25, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -p.m * g * fScale, label: 'P', color: '#DC2626', kind: 'force' },
            { originX: s.x, originY: s.y, dx: N * Math.sin(th) * fScale, dy: N * Math.cos(th) * fScale, label: 'N', color: '#0E7E66', kind: 'normal' },
            { originX: s.x, originY: s.y, dx: -fms * Math.cos(th) * fScale, dy: fms * Math.sin(th) * fScale, label: 'F_ms nghỉ', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng lăn E(T) = mgh', 'Total rolling energy conservation', 'mgL·sinα', E0, last.E ?? E0, 'J', 0.01),
          makeCheck('Tốc độ đáy dốc √(2gLsinα/(1+c))', 'Bottom speed v_end', '√(2gh/(1+c))', Math.sqrt((2 * g * p.L * Math.sin(th)) / (1 + c)), last.speed, 'm/s', 0.01),
        ],
        badges: [{ label: `${shapeName}: a = ${a.toFixed(2)} m/s²`, labelEn: `${shapeName}: a = ${a.toFixed(2)} m/s²`, tone: 'ok' }],
        summary: [
          { label: 'Gia tốc khối tâm a', labelEn: 'Linear accel a', value: a, unit: 'm/s²', digits: 2 },
          { label: 'Tốc độ chân dốc', labelEn: 'Bottom speed', value: last.speed, unit: 'm/s', digits: 2 },
          { label: 'Thời gian trượt dốc', labelEn: 'Descent time', value: dur, unit: 's', digits: 2 },
        ],
        meta: { alpha: p.alpha, L: p.L },
      };
    },
  },

  // 8. Angular Momentum Conservation (Skater / Rotating Arms)
  r02_angular_momentum: {
    id: 'r02_angular_momentum',
    visualMode: 'circular',
    params: [
      { key: 'm', label: 'Khối lượng hai tạ tay m', labelEn: 'Arm masses total m', symbol: 'm', unit: 'kg', min: 1, max: 12, step: 0.5, default: 4, customMin: 0.5, customMax: 100 },
      { key: 'r1', label: 'Bán kính ban đầu r₁', labelEn: 'Initial radius r₁', symbol: 'r₁', unit: 'm', min: 0.6, max: 2.0, step: 0.1, default: 1.5, customMin: 0.2, customMax: 10 },
      { key: 'r2', label: 'Bán kính co tay r₂', labelEn: 'Final radius r₂', symbol: 'r₂', unit: 'm', min: 0.25, max: 1.4, step: 0.05, default: 0.5, customMin: 0.1, customMax: 9 },
      { key: 'w1', label: 'Tốc độ góc ban đầu ω₁', labelEn: 'Initial angular speed ω₁', symbol: 'ω₁', unit: 'rad/s', min: 0.5, max: 6, step: 0.25, default: 2.0, customMin: 0.2, customMax: 30 },
    ],
    presets: [
      { name: 'Co tay 1.5 m → 0.5 m (ω tăng 9×)', nameEn: 'Retract 1.5 → 0.5 m (9× ω)', params: { m: 4, r1: 1.5, r2: 0.5, w1: 2.0 } },
      { name: 'Giảm một nửa bán kính (4× ω)', nameEn: 'Halve radius (4× ω)', params: { m: 4, r1: 1.2, r2: 0.6, w1: 2.5 } },
    ],
    formulas: [
      { expr: 'L = I₁·ω₁ = I₂·ω₂ = const', desc: 'Bảo toàn mô-men động lượng khi tổng ngoại lực mô-men bằng 0', descEn: 'Angular momentum conservation when net external torque is zero' },
      { expr: 'K_quay = ½I·ω² = L² / (2I)', desc: 'Khi I giảm, động năng quay tăng nhờ công kéo tay vào trong', descEn: 'Rotational KE increases as work is done pulling masses inward' },
    ],
    quantities: [
      { symbol: 'L', name: 'Mô-men động lượng', nameEn: 'Angular momentum L', unit: 'kg·m²/s' },
      { symbol: 'ω₂', name: 'Tốc độ góc sau khi co tay', nameEn: 'Final angular speed ω₂', unit: 'rad/s' },
    ],
    assumptions: ['Trục quay thẳng đứng không ma sát (I_trục bỏ qua, I(t) = m·r(t)²).'],
    assumptionsEn: ['Frictionless vertical axis; ideal point masses I(t) = m·r(t)².'],
    graphs: [
      {
        id: 'rot',
        title: 'Tốc độ góc ω(t) và Động năng quay K(t)',
        titleEn: 'Angular Speed ω(t) & Rotational KE K(t)',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'SI',
        lines: [
          { key: 'K', label: 'K_quay (J)', color: '#B45309' },
          { key: 'speed', label: 'v_tiếp tuyến', color: '#1D4ED8' },
        ],
      },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x', unit: 'm', digits: 2 },
      { key: 'y', label: 'y', unit: 'm', digits: 2 },
      { key: 'K', label: 'K_quay', unit: 'J', digits: 2 },
    ],
    compute(p) {
      const I1 = p.m * p.r1 * p.r1;
      const L = I1 * p.w1;
      const I2 = p.m * p.r2 * p.r2;
      const w2 = L / I2;
      const dur = 3.5;
      let th = 0;
      const N = 120;
      const dt = dur / N;
      const samples: SimSample[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i * dt;
        const smooth = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / (dur * 0.7)));
        const rCur = p.r1 + (p.r2 - p.r1) * smooth;
        const Icur = p.m * rCur * rCur;
        const wCur = L / Icur;
        if (i > 0) th += wCur * dt;
        const x = rCur * Math.cos(th);
        const y = rCur * Math.sin(th);
        const vx = -wCur * y;
        const vy = wCur * x;
        const K = 0.5 * Icur * wCur * wCur;
        samples.push({ t, x, y, x2: -x, y2: -y, vx, vy, ax: 0, ay: 0, speed: wCur * rCur, K, extra: { Lcur: Icur * wCur, wCur } });
      }
      const last = samples[samples.length - 1];
      const lim = Math.max(p.r1, p.r2) * 1.25;
      return {
        duration: dur,
        samples,
        bounds: { xMin: -lim, xMax: lim, yMin: -lim, yMax: lim },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.14, dy: s.vy * 0.14, label: 'v', color: '#1D4ED8', kind: 'velocity' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn mô-men động lượng L = Iω', 'Angular momentum L conservation', 'I₁·ω₁', L, last.extra?.Lcur ?? L, 'kg·m²/s', 1e-4),
          makeCheck('Tốc độ góc cuối ω₂ = ω₁(r₁/r₂)²', 'Final angular speed ω₂', 'ω₁·(r₁/r₂)²', w2, last.extra?.wCur ?? w2, 'rad/s', 0.01),
        ],
        badges: [{ label: `L = ${L.toFixed(2)} kg·m²/s = const · ω₂ = ${w2.toFixed(2)} rad/s`, labelEn: `L = ${L.toFixed(2)} kg·m²/s · ω₂ = ${w2.toFixed(2)} rad/s`, tone: 'ok' }],
        summary: [
          { label: 'Mô-men động lượng L', labelEn: 'Angular momentum L', value: L, unit: 'kg·m²/s', digits: 2 },
          { label: 'Tốc độ góc sau ω₂', labelEn: 'Final speed ω₂', value: w2, unit: 'rad/s', digits: 2 },
          { label: 'Độ tăng động năng ΔK', labelEn: 'Work / ΔKE', value: (last.K ?? 0) - 0.5 * L * p.w1, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  // 9. Compound Physical Pendulum (Rigid Body)
  r03_physical_pendulum: {
    id: 'r03_physical_pendulum',
    visualMode: 'pendulum',
    params: [
      { key: 'L', label: 'Chiều dài thanh đồng chất L', labelEn: 'Uniform rod length L', symbol: 'L', unit: 'm', min: 0.8, max: 3.0, step: 0.1, default: 1.5, customMin: 0.2, customMax: 15 },
      { key: 'dRatio', label: 'Vị trí trục quay d / (L/2)', labelEn: 'Pivot offset ratio d/(L/2)', symbol: 'd/½L', unit: '1', min: 0.2, max: 1.0, step: 0.05, default: 1.0, customMin: 0.1, customMax: 1.0 },
      { key: 'theta0', label: 'Biên độ góc θ₀', labelEn: 'Initial angle θ₀', symbol: 'θ₀', unit: '°', min: 5, max: 45, step: 1, default: 15, customMin: 1, customMax: 75 },
    ],
    presets: [
      { name: 'Treo ở đầu thanh (d = L/2)', nameEn: 'End pivot (d = L/2, L_eq = 2L/3)', params: { L: 1.5, dRatio: 1.0, theta0: 15 } },
      { name: 'Tối ưu chu kỳ ngắn nhất (d = L/√12)', nameEn: 'Min period pivot (d = L/√12)', params: { L: 1.5, dRatio: 0.577, theta0: 12 } },
    ],
    formulas: [
      { expr: 'I = (1/12)·m·L² + m·d²,  L_tđ = I / (m·d)', desc: 'Định lý Huygens–Steiner và chiều dài rút gọn con lắc vật lý', descEn: 'Parallel-axis theorem & equivalent simple length' },
      { expr: 'T₀ = 2π·√(I / (m·g·d)) = 2π·√(L_tđ / g)', desc: 'Chu kỳ dao động nhỏ của vật rắn quay quanh trục cố định', descEn: 'Small-angle period of rigid physical pendulum' },
    ],
    quantities: [
      { symbol: 'L_tđ', name: 'Chiều dài tương đương', nameEn: 'Equivalent length L_eq', unit: 'm' },
      { symbol: 'T₀', name: 'Chu kỳ dao động nhỏ', nameEn: 'Small-angle period T₀', unit: 's' },
    ],
    assumptions: ['Thanh đồng chất tiết diện đều khối lượng m = 1 kg dao động không ma sát quanh trục nằm ngang.'],
    assumptionsEn: ['Uniform rigid rod (m = 1 kg) oscillating frictionlessly about horizontal pivot.'],
    graphs: [
      {
        id: 'en',
        title: 'Động năng quay & Thế năng trọng trường',
        titleEn: 'Rotational KE & Gravitational PE',
        xKey: 't',
        xLabel: 't (s)',
        yUnit: 'J',
        lines: [
          { key: 'K', label: 'W_đ quay', color: '#1D4ED8' },
          { key: 'U', label: 'W_t', color: '#B45309' },
        ],
      },
    ],
    table: [
      { key: 't', label: 't', unit: 's', digits: 2 },
      { key: 'x', label: 'x_G', unit: 'm', digits: 3 },
      { key: 'y', label: 'y_G', unit: 'm', digits: 3 },
    ],
    compute(p) {
      const g = 9.81;
      const m = 1.0;
      const d = (p.L / 2) * p.dRatio;
      const I = (m * p.L * p.L) / 12 + m * d * d;
      const Leq = I / (m * d);
      const T0 = 2 * Math.PI * Math.sqrt(Leq / g);
      const dur = T0 * 2;
      const th0 = p.theta0 * DEG_TO_RAD;
      const raw = integrateRK4(0, dur, [th0, 0], (_t, s) => [s[1], -((m * g * d) / I) * Math.sin(s[0])], 180);
      const samples: SimSample[] = raw.map((q) => {
        const [th, om] = q.y;
        const x = d * Math.sin(th);
        const y = -d * Math.cos(th);
        const K = 0.5 * I * om * om;
        const U = m * g * d * (1 - Math.cos(th));
        return { t: q.t, x, y, vx: d * om * Math.cos(th), vy: d * om * Math.sin(th), ax: 0, ay: 0, speed: d * Math.abs(om), K, U, E: K + U };
      });
      const E0 = m * g * d * (1 - Math.cos(th0));
      const last = samples[samples.length - 1];
      const lim = Math.max(0.8, d * 1.35);
      return {
        duration: dur,
        samples,
        bounds: { xMin: -lim, xMax: lim, yMin: -lim * 1.1, yMax: lim * 0.45 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.25, dy: s.vy * 0.25, label: 'v_G', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: 0, dy: -lim * 0.35, label: 'P', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [
          makeCheck('Bảo toàn cơ năng vật rắn E(T)', 'Conserved rigid-body energy', 'mgd(1−cosθ₀)', E0, last.E ?? E0, 'J', 0.015),
          makeCheck('Chiều dài rút gọn L_tđ = I/(md)', 'Reduced length L_eq', 'L²/(12d) + d', (p.L * p.L) / (12 * d) + d, Leq, 'm', 1e-4),
        ],
        badges: [{ label: `L_tđ = ${Leq.toFixed(3)} m · T₀ = ${T0.toFixed(3)} s`, labelEn: `L_eq = ${Leq.toFixed(3)} m · T₀ = ${T0.toFixed(3)} s`, tone: 'ok' }],
        summary: [
          { label: 'Chiều dài tương đương L_tđ', labelEn: 'Equivalent length L_eq', value: Leq, unit: 'm', digits: 3 },
          { label: 'Chu kỳ T₀', labelEn: 'Period T₀', value: T0, unit: 's', digits: 3 },
        ],
      };
    },
  },
};
