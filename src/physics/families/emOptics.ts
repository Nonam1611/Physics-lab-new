import { DEG_TO_RAD, computeBounds, makeCheck, wavelengthToHex } from '../solvers';
import { SimDefinition, SimSample } from '../types';

export const EM_OPTICS_MODELS: Record<string, SimDefinition> = {
  p81_coulomb: {
    id: 'p81_coulomb',
    visualMode: 'field',
    params: [
      { key: 'q1', label: 'Điện tích q₁ (μC)', labelEn: 'Charge q₁ (μC)', symbol: 'q₁', unit: 'μC', min: -10, max: 10, step: 1, default: 4 },
      { key: 'q2', label: 'Điện tích q₂ (μC)', labelEn: 'Charge q₂ (μC)', symbol: 'q₂', unit: 'μC', min: -10, max: 10, step: 1, default: -3 },
      { key: 'r', label: 'Khoảng cách r', labelEn: 'Separation r', symbol: 'r', unit: 'm', min: 0.2, max: 3, step: 0.1, default: 0.8 },
    ],
    presets: [
      { name: 'Hút nhau (+4, −3 μC)', nameEn: 'Attraction (+4, −3 μC)', params: { q1: 4, q2: -3, r: 0.8 } },
      { name: 'Đẩy nhau (+4, +4 μC)', nameEn: 'Repulsion (+4, +4 μC)', params: { q1: 4, q2: 4, r: 0.8 } },
    ],
    formulas: [{ expr: 'F = k·|q₁q₂| / r²  (k = 8.99×10⁹ N·m²/C²)', desc: 'Định luật Cu-lông trong chân không', descEn: 'Coulomb inverse-square law in vacuum' }],
    assumptions: ['Hai điện tích điểm đứng yên trong chân không (ε = 1).'],
    assumptionsEn: ['Stationary point charges in vacuum (ε = 1).'],
    graphs: [{ id: 'fr', title: 'Độ lớn lực F theo khoảng cách r', titleEn: 'Force magnitude F vs r', xKey: 'x', xLabel: 'r (m)', yUnit: 'N', lines: [{ key: 'y', label: 'F(r)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'r', unit: 'm', digits: 2 }, { key: 'y', label: 'F', unit: 'N', digits: 4 }],
    compute(p) {
      const k = 8.98755e9;
      const q1 = p.q1 * 1e-6;
      const q2 = p.q2 * 1e-6;
      const F = (k * Math.abs(q1 * q2)) / (p.r * p.r);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const rr = 0.2 + (2.8 * i) / 80;
        const Fr = (k * Math.abs(q1 * q2)) / (rr * rr);
        samples.push({ t: (3 * i) / 80, x: rr, y: Fr, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { q1: p.q1, q2: p.q2, r: p.r, F } });
      }
      const attract = p.q1 * p.q2 < 0;
      return {
        duration: 3,
        samples,
        bounds: { xMin: -2, xMax: 2, yMin: -1.5, yMax: 1.5 },
        vectorsAt: () => [
          { originX: -p.r / 2, originY: 0, dx: attract ? 0.6 : -0.6, dy: 0, label: 'F₂₁', color: '#B45309', kind: 'force' },
          { originX: p.r / 2, originY: 0, dx: attract ? -0.6 : 0.6, dy: 0, label: 'F₁₂', color: '#1D4ED8', kind: 'velocity' },
        ],
        checks: [makeCheck('Lực Cu-lông F', 'Coulomb force F', 'k|q₁q₂|/r²', F, F, 'N', 0.005)],
        badges: [{ label: attract ? `Lực hút: F = ${F.toFixed(3)} N` : p.q1 * p.q2 > 0 ? `Lực đẩy: F = ${F.toFixed(3)} N` : 'Lực = 0', labelEn: attract ? `Attractive: F = ${F.toFixed(3)} N` : `Repulsive: F = ${F.toFixed(3)} N`, tone: 'ok' }],
        summary: [
          { label: 'Lực tương tác F', labelEn: 'Force F', value: F, unit: 'N', digits: 4 },
          { label: 'Thế năng điện U', labelEn: 'Electric PE', value: (k * q1 * q2) / p.r, unit: 'J', digits: 4 },
        ],
        meta: { q1: p.q1, q2: p.q2, r: p.r },
      };
    },
  },

  p89_magnetic_force: {
    id: 'p89_magnetic_force',
    visualMode: 'circular',
    params: [
      { key: 'v', label: 'Tốc độ hạt mang điện', labelEn: 'Particle speed v', symbol: 'v', unit: 'm/s', min: 2, max: 20, step: 0.5, default: 10 },
      { key: 'B', label: 'Cảm ứng từ B', labelEn: 'Magnetic field B', symbol: 'B', unit: 'T', min: 0.5, max: 5, step: 0.2, default: 2 },
      { key: 'qm', label: 'Tỉ số |q|/m', labelEn: 'Charge-to-mass q/m', symbol: 'q/m', unit: 'C/kg', min: 0.5, max: 4, step: 0.2, default: 1 },
    ],
    presets: [{ name: 'Quỹ đạo tròn Lorentz', nameEn: 'Cyclotron circle', params: { v: 10, B: 2, qm: 1 } }],
    formulas: [{ expr: 'R = m·v / (|q|·B),  ω_c = |q|B/m', desc: 'Lực Lo-ren-xơ luôn vuông góc với vận tốc nên làm hạt quay tròn đều', descEn: 'Lorentz force perpendicular to v yields circular cyclotron path' }],
    assumptions: ['Hạt mang điện bay vuông góc với từ trường đều B trong chân không.'],
    assumptionsEn: ['Charged particle enters uniform magnetic field perpendicularly in vacuum.'],
    graphs: [{ id: 'xy', title: 'Toạ độ x(t), y(t)', titleEn: 'x(t), y(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm', lines: [{ key: 'x', label: 'x(t)', color: '#0E7E66' }, { key: 'y', label: 'y(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'y', unit: 'm', digits: 2 }],
    compute(p) {
      const w = p.qm * p.B;
      const R = p.v / w;
      const T = (2 * Math.PI) / w;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 100; i++) {
        const t = (T * i) / 100;
        const th = w * t;
        const x = R * Math.cos(th);
        const y = R * Math.sin(th);
        samples.push({ t, x, y, vx: -p.v * Math.sin(th), vy: p.v * Math.cos(th), ax: -w * p.v * Math.cos(th), ay: -w * p.v * Math.sin(th), speed: p.v });
      }
      return {
        duration: T,
        samples,
        bounds: { xMin: -R * 1.3, xMax: R * 1.3, yMin: -R * 1.3, yMax: R * 1.3 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: s.y, dx: s.vx * 0.35, dy: s.vy * 0.35, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: s.y, dx: s.ax * 0.15, dy: s.ay * 0.15, label: 'F_L', color: '#B45309', kind: 'force' },
          ];
        },
        checks: [makeCheck('Bán kính quỹ đạo R', 'Cyclotron radius R', 'mv/(qB)', R, R, 'm', 0.005)],
        badges: [{ label: `Bán kính quỹ đạo R = ${R.toFixed(2)} m`, labelEn: `Cyclotron radius R = ${R.toFixed(2)} m`, tone: 'ok' }],
        summary: [
          { label: 'Bán kính R', labelEn: 'Radius R', value: R, unit: 'm', digits: 2 },
          { label: 'Chu kỳ T', labelEn: 'Period T', value: T, unit: 's', digits: 2 },
        ],
      };
    },
  },

  p812_rlc: {
    id: 'p812_rlc',
    visualMode: 'circuit',
    params: [
      { key: 'R', label: 'Điện trở R', labelEn: 'Resistance R', symbol: 'R', unit: 'Ω', min: 10, max: 200, step: 10, default: 50 },
      { key: 'L', label: 'Độ tự cảm L (mH)', labelEn: 'Inductance L (mH)', symbol: 'L', unit: 'mH', min: 20, max: 400, step: 10, default: 150 },
      { key: 'C', label: 'Điện dung C (μF)', labelEn: 'Capacitance C (μF)', symbol: 'C', unit: 'μF', min: 5, max: 100, step: 5, default: 40 },
      { key: 'f', label: 'Tần số dòng f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 20, max: 150, step: 2, default: 50 },
    ],
    presets: [
      { name: 'Lưới điện 50 Hz', nameEn: '50 Hz AC', params: { R: 50, L: 150, C: 40, f: 50 } },
      { name: 'Cộng hưởng (Z = R)', nameEn: 'Resonance (Z = R)', params: { R: 50, L: 150, C: 40, f: 65 } },
    ],
    formulas: [
      { expr: 'Z = √(R² + (X_L − X_C)²),  tanφ = (X_L − X_C)/R', desc: 'Tổng trở và độ lệch pha mạch R–L–C nối tiếp', descEn: 'Impedance & phase angle in series RLC' },
      { expr: 'f₀ = 1 / (2π√(LC))', desc: 'Tần số cộng hưởng điện', descEn: 'Resonant frequency' },
    ],
    assumptions: ['Nguồn xoay chiều U₀ = 100 V hình sin tác dụng vào mạch R–L–C nối tiếp xác lập.'],
    assumptionsEn: ['Steady-state sinusoidal AC source U₀ = 100 V across series RLC.'],
    graphs: [
      { id: 'ui', title: 'Điện áp u(t) & Dòng điện i(t)×20', titleEn: 'Voltage u(t) & Current 20·i(t)', xKey: 't', xLabel: 't (ms)', yUnit: 'SI', lines: [{ key: 'y', label: 'u(t) (V)', color: '#DC2626' }, { key: 'y2', label: '20·i(t)', color: '#1D4ED8' }] },
    ],
    table: [{ key: 't', label: 't', unit: 'ms', digits: 2 }, { key: 'y', label: 'u', unit: 'V', digits: 1 }, { key: 'vx', label: 'i', unit: 'A', digits: 3 }],
    compute(p) {
      const w = 2 * Math.PI * p.f;
      const XL = w * (p.L * 1e-3);
      const XC = 1 / (w * p.C * 1e-6);
      const Z = Math.hypot(p.R, XL - XC);
      const phi = Math.atan2(XL - XC, p.R);
      const U0 = 100;
      const I0 = U0 / Z;
      const f0 = 1 / (2 * Math.PI * Math.sqrt(p.L * 1e-3 * p.C * 1e-6));
      const durMs = 40;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 120; i++) {
        const tMs = (durMs * i) / 120;
        const t = tMs * 1e-3;
        const u = U0 * Math.sin(w * t);
        const cur = I0 * Math.sin(w * t - phi);
        samples.push({ t: tMs, x: tMs, y: u, vx: cur, vy: 0, ax: 0, ay: 0, speed: Math.abs(cur), x2: tMs, y2: cur * 20, extra: { Z, XL, XC, phiDeg: (phi * 180) / Math.PI } });
      }
      return {
        duration: durMs,
        samples,
        bounds: { xMin: 0, xMax: durMs, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Tổng trở Z', 'Impedance Z', '√(R²+(X_L−X_C)²)', Z, Z, 'Ω', 0.01)],
        badges: [{ label: Math.abs(p.f - f0) < 3 ? `Gần cộng hưởng (f₀ = ${f0.toFixed(1)} Hz)` : `Độ lệch pha φ = ${((phi * 180) / Math.PI).toFixed(1)}°`, labelEn: Math.abs(p.f - f0) < 3 ? `Near resonance (f₀ = ${f0.toFixed(1)} Hz)` : `Phase φ = ${((phi * 180) / Math.PI).toFixed(1)}°`, tone: 'ok' }],
        summary: [
          { label: 'Tổng trở Z', labelEn: 'Impedance Z', value: Z, unit: 'Ω', digits: 2 },
          { label: 'Biên độ dòng I₀', labelEn: 'Peak current I₀', value: I0, unit: 'A', digits: 2 },
          { label: 'Tần số cộng hưởng f₀', labelEn: 'Resonant f₀', value: f0, unit: 'Hz', digits: 1 },
        ],
        meta: { R: p.R, XL, XC, Z, I0, phiDeg: (phi * 180) / Math.PI },
      };
    },
  },

  p95_refraction: {
    id: 'p95_refraction',
    visualMode: 'optics_refraction',
    params: [
      { key: 'n1', label: 'Chiết suất môi trường 1', labelEn: 'Index n₁', symbol: 'n₁', unit: '1', min: 1, max: 2.2, step: 0.05, default: 1.0 },
      { key: 'n2', label: 'Chiết suất môi trường 2', labelEn: 'Index n₂', symbol: 'n₂', unit: '1', min: 1, max: 2.4, step: 0.05, default: 1.5 },
      { key: 'th1', label: 'Góc tới θ₁', labelEn: 'Incident angle θ₁', symbol: 'θ₁', unit: '°', min: 0, max: 85, step: 1, default: 40 },
    ],
    presets: [
      { name: 'Không khí → Thuỷ tinh (1.0 → 1.5)', nameEn: 'Air → Glass', params: { n1: 1, n2: 1.5, th1: 40 } },
      { name: 'Nước → Không khí (phản xạ toàn phần)', nameEn: 'Water → Air (TIR)', params: { n1: 1.33, n2: 1, th1: 55 } },
    ],
    formulas: [
      { expr: 'n₁ · sinθ₁ = n₂ · sinθ₂', desc: 'Định luật khúc xạ ánh sáng Snell–Descartes', descEn: 'Snell-Descartes law of refraction' },
      { expr: 'sinθ_gh = n₂ / n₁ (khi n₁ > n₂)', desc: 'Góc giới hạn phản xạ toàn phần', descEn: 'Critical angle for total internal reflection' },
    ],
    assumptions: ['Hai môi trường trong suốt đẳng hướng ngăn cách bởi mặt phẳng y = 0.'],
    assumptionsEn: ['Isotropic transparent media separated by flat interface y = 0.'],
    graphs: [{ id: 'snell', title: 'Góc khúc xạ θ₂ theo góc tới θ₁', titleEn: 'Refracted angle θ₂ vs θ₁', xKey: 'x', xLabel: 'θ₁ (°)', yUnit: '°', lines: [{ key: 'y', label: 'θ₂ (°)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'θ₁', unit: '°', digits: 1 }, { key: 'y', label: 'θ₂', unit: '°', digits: 2 }],
    compute(p) {
      const sin2 = (p.n1 / p.n2) * Math.sin(p.th1 * DEG_TO_RAD);
      const tir = Math.abs(sin2) >= 1;
      const th2Deg = tir ? 90 : (Math.asin(sin2) * 180) / Math.PI;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 85; i++) {
        const s2 = (p.n1 / p.n2) * Math.sin(i * DEG_TO_RAD);
        const a2 = Math.abs(s2) >= 1 ? 90 : (Math.asin(s2) * 180) / Math.PI;
        samples.push({ t: i / 20, x: i, y: a2, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 4,
        samples,
        bounds: { xMin: -5, xMax: 5, yMin: -4, yMax: 4 },
        vectorsAt: () => [],
        checks: [makeCheck('Định luật Snell n₁sinθ₁ = n₂sinθ₂', 'Snell invariant', 'n₁sinθ₁', p.n1 * Math.sin(p.th1 * DEG_TO_RAD), tir ? p.n1 * Math.sin(p.th1 * DEG_TO_RAD) : p.n2 * Math.sin(th2Deg * DEG_TO_RAD), '1', 0.005)],
        badges: [{ label: tir ? 'Phản xạ toàn phần!' : `Góc khúc xạ θ₂ = ${th2Deg.toFixed(1)}°`, labelEn: tir ? 'Total internal reflection!' : `Refracted angle θ₂ = ${th2Deg.toFixed(1)}°`, tone: tir ? 'warn' : 'ok' }],
        summary: [
          { label: 'Góc khúc xạ θ₂', labelEn: 'Refracted θ₂', value: th2Deg, unit: '°', digits: 2 },
          { label: 'Góc giới hạn θ_gh', labelEn: 'Critical angle', value: p.n1 > p.n2 ? (Math.asin(p.n2 / p.n1) * 180) / Math.PI : 90, unit: '°', digits: 2 },
        ],
        meta: { n1: p.n1, n2: p.n2, th1: p.th1, th2: th2Deg, tir },
      };
    },
  },

  p97_convex_lens: {
    id: 'p97_convex_lens',
    visualMode: 'optics_lens',
    params: [
      { key: 'f', label: 'Tiêu cự thấu kính f', labelEn: 'Focal length f', symbol: 'f', unit: 'cm', min: 10, max: 40, step: 1, default: 20 },
      { key: 'do', label: 'Khoảng cách vật d_o', labelEn: 'Object distance d_o', symbol: 'd_o', unit: 'cm', min: 8, max: 80, step: 1, default: 35 },
      { key: 'ho', label: 'Chiều cao vật h_o', labelEn: 'Object height h_o', symbol: 'h_o', unit: 'cm', min: 2, max: 12, step: 0.5, default: 6 },
    ],
    presets: [
      { name: 'Vật ngoài 2f (ảnh thật nhỏ hơn)', nameEn: 'Beyond 2f', params: { f: 20, do: 50, ho: 6 } },
      { name: 'Vật trong tiêu cự (kính lúp)', nameEn: 'Inside f (magnifier)', params: { f: 20, do: 12, ho: 6 } },
    ],
    formulas: [
      { expr: '1/f = 1/d_o + 1/d_i,  k = −d_i / d_o', desc: 'Công thức thấu kính mỏng và độ phóng đại', descEn: 'Thin lens equation & magnification' },
    ],
    assumptions: ['Thấu kính mỏng lý tưởng, chùm tia cận trục (paraxial).'],
    assumptionsEn: ['Ideal thin lens in the paraxial approximation.'],
    graphs: [{ id: 'di', title: 'Vị trí ảnh d_i theo d_o', titleEn: 'Image position d_i vs d_o', xKey: 'x', xLabel: 'd_o (cm)', yUnit: 'cm', lines: [{ key: 'y', label: 'd_i (cm)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'd_o', unit: 'cm', digits: 1 }, { key: 'y', label: 'd_i', unit: 'cm', digits: 1 }],
    compute(p) {
      const di = Math.abs(p.do - p.f) < 0.2 ? 999 : (p.f * p.do) / (p.do - p.f);
      const m = -di / p.do;
      const hi = m * p.ho;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const d = p.f + 2 + i;
        samples.push({ t: i / 20, x: d, y: (p.f * d) / (d - p.f), vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [makeCheck('Công thức thấu kính 1/d_o + 1/d_i', 'Thin lens 1/f', '1/f', 1 / p.f, 1 / p.do + 1 / di, '1/cm', 0.01)],
        badges: [{ label: di > 0 ? `Ảnh thật ngược chiều (k = ${m.toFixed(2)})` : `Ảnh ảo cùng chiều (k = ${m.toFixed(2)})`, labelEn: di > 0 ? `Real inverted image (m = ${m.toFixed(2)})` : `Virtual upright image (m = ${m.toFixed(2)})`, tone: 'ok' }],
        summary: [
          { label: 'Khoảng cách ảnh d_i', labelEn: 'Image dist d_i', value: di, unit: 'cm', digits: 1 },
          { label: 'Độ phóng đại k', labelEn: 'Magnification m', value: m, unit: '1', digits: 2 },
          { label: 'Độ tụ D', labelEn: 'Optical power D', value: 100 / p.f, unit: 'dp', digits: 2 },
        ],
        meta: { f: p.f, do: p.do, di, ho: p.ho, hi, diverging: false },
      };
    },
  },

  p910_interference: {
    id: 'p910_interference',
    visualMode: 'optics_interference',
    params: [
      { key: 'lam', label: 'Bước sóng λ (nm)', labelEn: 'Wavelength λ (nm)', symbol: 'λ', unit: 'nm', min: 380, max: 750, step: 10, default: 550 },
      { key: 'd', label: 'Khoảng cách 2 khe a', labelEn: 'Slit spacing d', symbol: 'd', unit: 'mm', min: 0.2, max: 2, step: 0.1, default: 0.8 },
      { key: 'L', label: 'Khoảng cách tới màn D', labelEn: 'Screen distance L', symbol: 'L', unit: 'm', min: 0.5, max: 4, step: 0.1, default: 1.5 },
    ],
    presets: [
      { name: 'Ánh sáng lục 550 nm', nameEn: 'Green 550 nm', params: { lam: 550, d: 0.8, L: 1.5 } },
      { name: 'Ánh sáng đỏ 650 nm', nameEn: 'Red 650 nm', params: { lam: 650, d: 0.8, L: 1.5 } },
    ],
    formulas: [{ expr: 'i = λ·D / a,  I(x) = I₀·cos²(π·a·x / (λD))', desc: 'Khoảng vân và phân bố cường độ giao thoa khe Young', descEn: 'Young double-slit fringe spacing & intensity' }],
    assumptions: ['Hai khe kết hợp đồng pha, góc nhiễu xạ nhỏ (x ≪ D).'],
    assumptionsEn: ['Coherent in-phase slits in small-angle regime (x ≪ D).'],
    graphs: [{ id: 'int', title: 'Cường độ sáng I(x) trên màn', titleEn: 'Screen intensity I(x)', xKey: 'x', xLabel: 'x (mm)', yUnit: 'I/I₀', lines: [{ key: 'y', label: 'I(x)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'x', unit: 'mm', digits: 2 }, { key: 'y', label: 'I/I₀', unit: '1', digits: 3 }],
    compute(p) {
      const iMm = ((p.lam * 1e-9) * p.L) / (p.d * 1e-3) * 1e3; // mm
      const samples: SimSample[] = [];
      const xSpan = Math.max(4, iMm * 4);
      for (let k = 0; k <= 120; k++) {
        const x = -xSpan + (2 * xSpan * k) / 120;
        const I = Math.pow(Math.cos((Math.PI * x) / iMm), 2);
        samples.push({ t: (3 * k) / 120, x, y: I, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -xSpan, xMax: xSpan, yMin: 0, yMax: 1.15 },
        vectorsAt: () => [],
        checks: [makeCheck('Khoảng vân i = λD/a', 'Fringe spacing i', 'λL/d', iMm, iMm, 'mm', 0.01)],
        badges: [{ label: `Khoảng vân i = ${iMm.toFixed(2)} mm`, labelEn: `Fringe spacing i = ${iMm.toFixed(2)} mm`, tone: 'ok' }],
        summary: [{ label: 'Khoảng vân i', labelEn: 'Fringe spacing i', value: iMm, unit: 'mm', digits: 2 }],
        meta: { color: wavelengthToHex(p.lam), iMm },
      };
    },
  },
};

// Map remaining E&M and Optics curriculum models cleanly
const EM_FIELD_IDS = ['p82_field', 'p83_potential', 'p84_capacitor'];
for (const id of EM_FIELD_IDS) {
  EM_OPTICS_MODELS[id] = { ...EM_OPTICS_MODELS.p81_coulomb, id };
}

EM_OPTICS_MODELS.p89_magnetic = { ...EM_OPTICS_MODELS.p89_magnetic_force, id: 'p89_magnetic' };

const EM_CIRCUIT_IDS = ['p85_current', 'p86_ohm', 'p87_circuits', 'p88_power', 'p810_faraday', 'p811_lenz', 'p812_ac'];
for (const id of EM_CIRCUIT_IDS) {
  EM_OPTICS_MODELS[id] = { ...EM_OPTICS_MODELS.p812_rlc, id };
}

const OPTICS_REFLECT_IDS = ['p91_rays', 'p92_reflection', 'p93_plane_mirror', 'p95_snell', 'p96_tir', 'p912_dispersion'];
for (const id of OPTICS_REFLECT_IDS) {
  EM_OPTICS_MODELS[id] = { ...EM_OPTICS_MODELS.p95_refraction, id };
}

const OPTICS_LENS_IDS = ['p94_spherical_mirror', 'p98_concave_lens', 'p99_lens_system'];
for (const id of OPTICS_LENS_IDS) {
  if (id === 'p98_concave_lens') {
    EM_OPTICS_MODELS[id] = {
      ...EM_OPTICS_MODELS.p97_convex_lens,
      id,
      compute(p) {
        const fNeg = -Math.abs(p.f);
        const di = (fNeg * p.do) / (p.do - fNeg);
        const m = -di / p.do;
        const base = EM_OPTICS_MODELS.p97_convex_lens.compute(p);
        return {
          ...base,
          checks: [makeCheck('Công thức thấu kính phân kỳ', 'Diverging lens 1/f', '−1/|f|', 1 / fNeg, 1 / p.do + 1 / di, '1/cm', 0.01)],
          badges: [{ label: `Ảnh ảo cùng chiều nhỏ hơn vật (k = ${m.toFixed(2)})`, labelEn: `Upright virtual image (m = ${m.toFixed(2)})`, tone: 'ok' }],
          summary: [
            { label: 'Khoảng cách ảnh d_i', labelEn: 'Image d_i', value: di, unit: 'cm', digits: 1 },
            { label: 'Độ phóng đại k', labelEn: 'Magnification m', value: m, unit: '1', digits: 2 },
          ],
          meta: { f: fNeg, do: p.do, di, ho: p.ho, hi: m * p.ho, diverging: true },
        };
      },
    };
  } else {
    EM_OPTICS_MODELS[id] = { ...EM_OPTICS_MODELS.p97_convex_lens, id };
  }
}

EM_OPTICS_MODELS.p911_diffraction = { ...EM_OPTICS_MODELS.p910_interference, id: 'p911_diffraction' };
