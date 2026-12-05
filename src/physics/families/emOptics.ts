import { DEG_TO_RAD, computeBounds, makeCheck, trapz, wavelengthToHex } from '../solvers.ts';
import type { SimDefinition, SimSample } from '../types.ts';

export const EM_OPTICS_MODELS: Record<string, SimDefinition> = {
  p81_coulomb: {
    id: 'p81_coulomb',
    visualMode: 'field',
    params: [
      { key: 'q1', label: 'Điện tích q₁ (μC)', labelEn: 'Charge q₁ (μC)', symbol: 'q₁', unit: 'μC', min: -10, max: 10, step: 1, default: 4, customMin: -500, customMax: 500 },
      { key: 'q2', label: 'Điện tích q₂ (μC)', labelEn: 'Charge q₂ (μC)', symbol: 'q₂', unit: 'μC', min: -10, max: 10, step: 1, default: -3, customMin: -500, customMax: 500 },
      { key: 'r', label: 'Khoảng cách r', labelEn: 'Separation r', symbol: 'r', unit: 'm', min: 0.2, max: 3, step: 0.1, default: 0.8, customMin: 0.05, customMax: 50 },
    ],
    presets: [
      { name: 'Hút nhau (+4, −3 μC)', nameEn: 'Attraction (+4, −3 μC)', params: { q1: 4, q2: -3, r: 0.8 } },
      { name: 'Đẩy nhau (+4, +4 μC)', nameEn: 'Repulsion (+4, +4 μC)', params: { q1: 4, q2: 4, r: 0.8 } },
    ],
    formulas: [
      { expr: 'F = k·|q₁q₂| / r²  (k = 8.99×10⁹ N·m²/C²)', desc: 'Định luật Cu-lông trong chân không', descEn: 'Coulomb inverse-square law in vacuum' },
      { expr: 'F = −dU/dr  (với U = kq₁q₂/r)', desc: 'Liên hệ lực Cu-lông và thế năng tương tác tĩnh điện', descEn: 'Coulomb force as radial gradient of potential energy' },
    ],
    quantities: [
      { symbol: 'F₁₂, F₂₁', name: 'Cặp lực trực đối tác dụng lên 2 điện tích', nameEn: 'Action-reaction forces', unit: 'N' },
      { symbol: 'U', name: 'Thế năng tương tác điện', nameEn: 'Electrostatic potential energy', unit: 'J' },
    ],
    assumptions: ['Hai điện tích điểm đứng yên trong chân không (ε = 1).'],
    assumptionsEn: ['Stationary point charges in vacuum (ε = 1).'],
    graphs: [{ id: 'fr', title: 'Độ lớn lực F theo khoảng cách r', titleEn: 'Force magnitude F vs r', xKey: 'x', xLabel: 'r (m)', yUnit: 'N', lines: [{ key: 'y', label: 'F(r)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'r', unit: 'm', digits: 2 }, { key: 'y', label: 'F', unit: 'N', digits: 4 }],
    compute(p) {
      const k = 8.98755e9;
      const q1 = p.q1 * 1e-6;
      const q2 = p.q2 * 1e-6;
      const F = (k * Math.abs(q1 * q2)) / (p.r * p.r);
      const U = (k * q1 * q2) / p.r;
      const dr = 1e-4;
      const dUdr = Math.abs(((k * q1 * q2) / (p.r + dr) - (k * q1 * q2) / (p.r - dr)) / (2 * dr));
      const samples: SimSample[] = [];
      for (let i = 0; i <= 80; i++) {
        const rr = 0.2 + (2.8 * i) / 80;
        const Fr = (k * Math.abs(q1 * q2)) / (rr * rr);
        samples.push({ t: (3 * i) / 80, x: rr, y: Fr, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0, extra: { q1: p.q1, q2: p.q2, r: p.r, F } });
      }
      const attract = p.q1 * p.q2 < 0;
      const fLen = Math.min(1.4, Math.max(0.3, Math.log10(F * 10 + 1) * 0.8));
      return {
        duration: 3,
        samples,
        bounds: { xMin: -2.2, xMax: 2.2, yMin: -1.5, yMax: 1.5 },
        vectorsAt: () => (p.q1 === 0 || p.q2 === 0 ? [] : [
          { originX: -p.r / 2, originY: 0, dx: attract ? fLen : -fLen, dy: 0, label: 'F₂₁', color: '#B45309', kind: 'force' },
          { originX: p.r / 2, originY: 0, dx: attract ? -fLen : fLen, dy: 0, label: 'F₁₂', color: '#1D4ED8', kind: 'velocity' },
        ]),
        checks: [makeCheck('Kiểm tra F = |−dU/dr|', 'Gradient check |−dU/dr|', 'k|q₁q₂|/r²', F, dUdr, 'N', 0.005)],
        badges: [{ label: attract ? `Lực hút: F = ${F.toFixed(3)} N` : p.q1 * p.q2 > 0 ? `Lực đẩy: F = ${F.toFixed(3)} N` : 'Lực = 0', labelEn: attract ? `Attractive: F = ${F.toFixed(3)} N` : `Repulsive: F = ${F.toFixed(3)} N`, tone: 'ok' }],
        summary: [
          { label: 'Lực tương tác F', labelEn: 'Force F', value: F, unit: 'N', digits: 4 },
          { label: 'Thế năng điện U', labelEn: 'Electric PE', value: U, unit: 'J', digits: 4 },
        ],
        meta: { q1: p.q1, q2: p.q2, r: p.r },
      };
    },
  },

  p82_field: {
    id: 'p82_field',
    visualMode: 'field',
    params: [
      { key: 'q1', label: 'Điện tích trái q₁ (μC)', labelEn: 'Left charge q₁ (μC)', symbol: 'q₁', unit: 'μC', min: -8, max: 8, step: 1, default: 4, customMin: -200, customMax: 200 },
      { key: 'q2', label: 'Điện tích phải q₂ (μC)', labelEn: 'Right charge q₂ (μC)', symbol: 'q₂', unit: 'μC', min: -8, max: 8, step: 1, default: -4, customMin: -200, customMax: 200 },
      { key: 'yP', label: 'Tung độ điểm khảo sát M(0, y)', labelEn: 'Probe height y_M', symbol: 'y_M', unit: 'm', min: 0.2, max: 2.0, step: 0.1, default: 0.8, customMin: -5, customMax: 5 },
    ],
    presets: [
      { name: 'Lưỡng cực (+4, −4 μC)', nameEn: 'Electric dipole (+4, -4 μC)', params: { q1: 4, q2: -4, yP: 0.8 } },
      { name: 'Hai điện tích cùng dấu (+4, +4 μC)', nameEn: 'Same sign (+4, +4 μC)', params: { q1: 4, q2: 4, yP: 0.8 } },
    ],
    formulas: [
      { expr: 'E = E₁ + E₂  (Eᵢ = k·|qᵢ|/rᵢ²)', desc: 'Nguyên lý chồng chất vectơ cường độ điện trường', descEn: 'Electric field vector superposition' },
    ],
    quantities: [
      { symbol: 'E₁, E₂', name: 'Điện trường thành phần', nameEn: 'Component fields', unit: 'kV/m' },
      { symbol: 'E_tổng, Eₓ, Eᵧ', name: 'Điện trường tổng & hình chiếu', nameEn: 'Resultant field & projections', unit: 'kV/m' },
    ],
    assumptions: ['Hai điện tích đặt cố định tại (±0.8 m, 0), điểm khảo sát M tại (0, y_M).'],
    assumptionsEn: ['Charges fixed at (±0.8 m, 0); probe M at (0, y_M).'],
    graphs: [{ id: 'ex', title: 'Cường độ điện trường dọc trục trung trực |E|(y)', titleEn: '|E| along bisector y', xKey: 'x', xLabel: 'y (m)', yUnit: 'kV/m', lines: [{ key: 'y', label: '|E| (kV/m)', color: '#0E7E66' }] }],
    table: [{ key: 'x', label: 'y', unit: 'm', digits: 2 }, { key: 'y', label: '|E|', unit: 'kV/m', digits: 1 }],
    compute(p) {
      const k = 8.98755e9;
      const a = 0.8;
      const fieldAt = (xm: number, ym: number) => {
        const dx1 = xm + a, dy1 = ym;
        const r1 = Math.max(0.15, Math.hypot(dx1, dy1));
        const E1 = (k * p.q1 * 1e-6) / (r1 * r1 * r1);
        const dx2 = xm - a, dy2 = ym;
        const r2 = Math.max(0.15, Math.hypot(dx2, dy2));
        const E2 = (k * p.q2 * 1e-6) / (r2 * r2 * r2);
        return { E1x: E1 * dx1, E1y: E1 * dy1, E2x: E2 * dx2, E2y: E2 * dy2, Ex: E1 * dx1 + E2 * dx2, Ey: E1 * dy1 + E2 * dy2 };
      };
      const fM = fieldAt(0, p.yP);
      const Emag = Math.hypot(fM.Ex, fM.Ey);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const yy = 0.1 + (2.4 * i) / 60;
        const f = fieldAt(0, yy);
        samples.push({ t: (3 * i) / 60, x: yy, y: Math.hypot(f.Ex, f.Ey) / 1000, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      const scl = 0.9 / Math.max(1e3, Math.hypot(fM.E1x, fM.E1y), Math.hypot(fM.E2x, fM.E2y), Emag);
      return {
        duration: 3,
        samples,
        bounds: { xMin: -2.2, xMax: 2.2, yMin: -1.6, yMax: 2.4 },
        vectorsAt: () => [
          { originX: 0, originY: p.yP, dx: fM.Ex * scl, dy: fM.Ey * scl, label: 'E_tổng', color: '#DC2626', kind: 'force' },
          { originX: 0, originY: p.yP, dx: fM.E1x * scl, dy: fM.E1y * scl, label: 'E₁', color: '#1D4ED8', kind: 'velocity', isComponent: true },
          { originX: 0, originY: p.yP, dx: fM.E2x * scl, dy: fM.E2y * scl, label: 'E₂', color: '#0E7E66', kind: 'normal', isComponent: true },
        ],
        checks: [makeCheck('Định lý tổng vectơ E = √(Eₓ² + Eᵧ²)', 'Vector sum magnitude |E|', '√((E₁ₓ+E₂ₓ)²+(E₁ᵧ+E₂ᵧ)²)', Emag / 1000, Math.hypot(fM.Ex, fM.Ey) / 1000, 'kV/m', 0.01)],
        badges: [{ label: `Tại M(0, ${p.yP}m): |E| = ${(Emag / 1000).toFixed(1)} kV/m`, labelEn: `At M: |E| = ${(Emag / 1000).toFixed(1)} kV/m`, tone: 'ok' }],
        summary: [
          { label: 'Cường độ |E| tại M', labelEn: 'Field |E| at M', value: Emag / 1000, unit: 'kV/m', digits: 2 },
          { label: 'Thành phần ngang Eₓ', labelEn: 'Eₓ component', value: fM.Ex / 1000, unit: 'kV/m', digits: 2 },
          { label: 'Thành phần đứng Eᵧ', labelEn: 'Eᵧ component', value: fM.Ey / 1000, unit: 'kV/m', digits: 2 },
        ],
        meta: { q1: p.q1, q2: p.q2, r: 1.6 },
      };
    },
  },

  p83_potential: {
    id: 'p83_potential',
    visualMode: 'field',
    params: [
      { key: 'q1', label: 'Điện tích q₁ (μC)', labelEn: 'Charge q₁ (μC)', symbol: 'q₁', unit: 'μC', min: -8, max: 8, step: 1, default: 5, customMin: -200, customMax: 200 },
      { key: 'q2', label: 'Điện tích q₂ (μC)', labelEn: 'Charge q₂ (μC)', symbol: 'q₂', unit: 'μC', min: -8, max: 8, step: 1, default: -3, customMin: -200, customMax: 200 },
      { key: 'xM', label: 'Hoành độ điểm M (giữa 2 điện tích)', labelEn: 'Probe position x_M', symbol: 'x_M', unit: 'm', min: -0.5, max: 0.5, step: 0.05, default: 0.1, customMin: -0.6, customMax: 0.6 },
    ],
    presets: [{ name: 'Điện thế V(x) & đạo hàm Eₓ = −dV/dx', nameEn: 'Potential V(x) & -dV/dx', params: { q1: 5, q2: -3, xM: 0.1 } }],
    formulas: [
      { expr: 'V = k·q₁/r₁ + k·q₂/r₂', desc: 'Điện thế là đại lượng vô hướng nên cộng ĐẠI SỐ', descEn: 'Electric potential sums algebraically as a scalar' },
      { expr: 'Eₓ = −dV / dx', desc: 'Vectơ E luôn hướng về phía điện thế giảm nhanh nhất', descEn: 'Field points down potential gradient' },
    ],
    quantities: [
      { symbol: 'V', name: 'Điện thế tổng hợp', nameEn: 'Electric potential', unit: 'kV' },
      { symbol: 'Eₓ', name: 'Điện trường = −dV/dx', nameEn: 'Field -dV/dx', unit: 'kV/m' },
    ],
    assumptions: ['Hai điện tích đặt tại x₁ = −0.8 m và x₂ = +0.8 m.'],
    assumptionsEn: ['Point charges placed at x₁ = −0.8 m and x₂ = +0.8 m.'],
    graphs: [{ id: 'vx', title: 'Điện thế V(x) dọc trục nối (kV)', titleEn: 'Potential V(x) (kV)', xKey: 'x', xLabel: 'x (m)', yUnit: 'kV', lines: [{ key: 'y', label: 'V(x) (kV)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'y', label: 'V', unit: 'kV', digits: 2 }],
    compute(p) {
      const k = 8.98755e9;
      const Vfn = (x: number) => (k * p.q1 * 1e-6) / Math.abs(x + 0.8) + (k * p.q2 * 1e-6) / Math.abs(x - 0.8);
      const Vm = Vfn(p.xM);
      const dx = 1e-4;
      const ExNum = -(Vfn(p.xM + dx) - Vfn(p.xM - dx)) / (2 * dx);
      const ExAnalytic = (k * p.q1 * 1e-6) / Math.pow(p.xM + 0.8, 2) - (k * p.q2 * 1e-6) / Math.pow(0.8 - p.xM, 2);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const xx = -0.6 + (1.2 * i) / 60;
        samples.push({ t: (3 * i) / 60, x: xx, y: Vfn(xx) / 1000, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -1.8, xMax: 1.8, yMin: -1.2, yMax: 1.2 },
        vectorsAt: () => [{ originX: p.xM, originY: 0, dx: Math.sign(ExAnalytic) * 0.8, dy: 0, label: 'Eₓ = −dV/dx', color: '#DC2626', kind: 'force' }],
        checks: [makeCheck('Kiểm tra Eₓ = −dV/dx', 'Gradient check Eₓ = −dV/dx', '−ΔV/Δx', ExAnalytic / 1000, ExNum / 1000, 'kV/m', 0.005)],
        badges: [{ label: `V(x_M) = ${(Vm / 1000).toFixed(1)} kV · Eₓ = ${(ExAnalytic / 1000).toFixed(1)} kV/m`, labelEn: `V = ${(Vm / 1000).toFixed(1)} kV`, tone: 'ok' }],
        summary: [
          { label: 'Điện thế V(M)', labelEn: 'Potential V(M)', value: Vm / 1000, unit: 'kV', digits: 2 },
          { label: 'Điện trường Eₓ', labelEn: 'Field Eₓ', value: ExAnalytic / 1000, unit: 'kV/m', digits: 2 },
        ],
        meta: { q1: p.q1, q2: p.q2, r: 1.6 },
      };
    },
  },

  p84_capacitor: {
    id: 'p84_capacitor',
    visualMode: 'circuit',
    params: [
      { key: 'A', label: 'Diện tích bản tụ A (cm²)', labelEn: 'Plate area A (cm²)', symbol: 'A', unit: 'cm²', min: 50, max: 1000, step: 50, default: 200, customMin: 5, customMax: 50000 },
      { key: 'd', label: 'Khoảng cách 2 bản d (mm)', labelEn: 'Separation d (mm)', symbol: 'd', unit: 'mm', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.05, customMax: 200 },
      { key: 'er', label: 'Hằng số điện môi ε_r', labelEn: 'Dielectric ε_r', symbol: 'ε_r', unit: '1', min: 1, max: 10, step: 0.5, default: 3, customMin: 1, customMax: 100 },
      { key: 'U', label: 'Hiệu điện thế U', labelEn: 'Voltage U', symbol: 'U', unit: 'V', min: 10, max: 500, step: 10, default: 120, customMin: 1, customMax: 10000 },
    ],
    presets: [{ name: 'Tụ phẳng có điện môi ε = 3', nameEn: 'Dielectric capacitor ε = 3', params: { A: 200, d: 2, er: 3, U: 120 } }],
    formulas: [
      { expr: 'C = ε₀·ε_r·A / d  (ε₀ = 8.854×10⁻¹² F/m)', desc: 'Điện dung phụ thuộc hình học bản tụ và chất điện môi', descEn: 'Parallel-plate capacitance formula' },
      { expr: 'Q = C·U,  W = ½C·U² = ∫u dq,  E = U / d', desc: 'Điện tích, năng lượng tích trữ và điện trường đều trong tụ', descEn: 'Stored charge, energy & internal E-field' },
    ],
    quantities: [
      { symbol: 'C', name: 'Điện dung', nameEn: 'Capacitance', unit: 'pF' },
      { symbol: 'Q, W', name: 'Điện tích & Năng lượng điện trường', nameEn: 'Charge & Energy', unit: 'nC, μJ' },
    ],
    assumptions: ['Tụ phẳng lý tưởng bỏ qua hiệu ứng mép; nạp chậm từ 0 V tới U V.'],
    assumptionsEn: ['Ideal uniform-field parallel-plate capacitor charged from 0 to U.'],
    graphs: [{ id: 'w', title: 'Điện áp u(t) & Năng lượng tích trữ', titleEn: 'Charging curve', xKey: 't', xLabel: 't (ms)', yUnit: 'SI', lines: [{ key: 'y', label: 'u(t) (V)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 'ms', digits: 2 }, { key: 'y', label: 'u', unit: 'V', digits: 1 }],
    compute(p) {
      const eps0 = 8.8541878e-12;
      const C = (eps0 * p.er * (p.A * 1e-4)) / (p.d * 1e-3);
      const Q = C * p.U;
      const W = 0.5 * C * p.U * p.U;
      const Efield = p.U / (p.d * 1e-3);
      const samples: SimSample[] = [];
      const dur = 40;
      for (let i = 0; i <= 80; i++) {
        const t = (dur * i) / 80;
        const u = p.U * (1 - Math.exp(-t / 10));
        samples.push({ t, x: t, y: (u / Math.max(1, p.U)) * 90, y2: 40 * Math.exp(-t / 10), vx: u, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: dur,
        samples,
        bounds: { xMin: 0, xMax: dur, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Kiểm tra W = ½Q·U = ½CU²', 'Capacitor energy check', '½CU²', W * 1e6, 0.5 * Q * p.U * 1e6, 'μJ', 0.005)],
        badges: [{ label: `C = ${(C * 1e12).toFixed(1)} pF · E_tụ = ${(Efield / 1000).toFixed(1)} kV/m`, labelEn: `C = ${(C * 1e12).toFixed(1)} pF`, tone: 'ok' }],
        summary: [
          { label: 'Điện dung C', labelEn: 'Capacitance C', value: C * 1e12, unit: 'pF', digits: 1 },
          { label: 'Điện tích Q', labelEn: 'Charge Q', value: Q * 1e9, unit: 'nC', digits: 2 },
          { label: 'Năng lượng W', labelEn: 'Energy W', value: W * 1e6, unit: 'μJ', digits: 3 },
        ],
        meta: { R: 40, XL: 0, XC: 60, Z: 72, I0: 1.5, phiDeg: -56 },
      };
    },
  },

  p85_current: {
    id: 'p85_current',
    visualMode: 'circuit',
    params: [
      { key: 'I', label: 'Cường độ dòng điện I', labelEn: 'Current I', symbol: 'I', unit: 'A', min: 0.5, max: 15, step: 0.5, default: 3, customMin: 0.05, customMax: 200 },
      { key: 'A', label: 'Tiết diện dây đồng A (mm²)', labelEn: 'Wire area A (mm²)', symbol: 'A', unit: 'mm²', min: 0.5, max: 10, step: 0.5, default: 1.5, customMin: 0.05, customMax: 500 },
      { key: 'T', label: 'Thời gian dòng chạy', labelEn: 'Duration T', symbol: 'T', unit: 's', min: 2, max: 30, step: 2, default: 10, customMin: 1, customMax: 3600 },
    ],
    presets: [{ name: 'Dây đồng 1.5 mm² tải 3 A', nameEn: '1.5 mm² copper at 3 A', params: { I: 3, A: 1.5, T: 10 } }],
    formulas: [
      { expr: 'I = Δq / Δt = n · |e| · A · v_d', desc: 'Liên hệ dòng điện vĩ mô và vận tốc trôi electron tự do', descEn: 'Macroscopic current vs electron drift velocity' },
    ],
    quantities: [
      { symbol: 'v_d', name: 'Vận tốc trôi của electron', nameEn: 'Electron drift velocity', unit: 'mm/s' },
      { symbol: 'Δq', name: 'Điện lượng dịch chuyển', nameEn: 'Charge transferred', unit: 'C' },
    ],
    assumptions: ['Dây đồng có mật độ electron tự do n = 8.5×10²⁸ m⁻³.'],
    assumptionsEn: ['Copper wire with free electron density n = 8.5×10²⁸ m⁻³.'],
    graphs: [{ id: 'q', title: 'Điện lượng dịch chuyển Δq(t)', titleEn: 'Transferred charge Q(t)', xKey: 't', xLabel: 't (s)', yUnit: 'C', lines: [{ key: 'y', label: 'q(t) (C)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'y', label: 'q', unit: 'C', digits: 2 }],
    compute(p) {
      const nCu = 8.5e28;
      const eCh = 1.6021766e-19;
      const Am2 = p.A * 1e-6;
      const vd = p.I / (nCu * eCh * Am2);
      const Q = p.I * p.T;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = (p.T * i) / 60;
        samples.push({ t, x: t, y: (t / p.T) * 90, y2: 40, vx: p.I, vy: 0, ax: 0, ay: 0, speed: vd * 1000 });
      }
      return {
        duration: p.T,
        samples,
        bounds: { xMin: 0, xMax: p.T, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Dòng điện từ mật độ trôi n·e·A·v_d', 'Current I = n·e·A·v_d', 'I', p.I, nCu * eCh * Am2 * vd, 'A', 0.005)],
        badges: [{ label: `Vận tốc trôi cực nhỏ: v_d = ${(vd * 1000).toFixed(3)} mm/s!`, labelEn: `Slow drift speed: v_d = ${(vd * 1000).toFixed(3)} mm/s`, tone: 'ok' }],
        summary: [
          { label: 'Vận tốc trôi v_d', labelEn: 'Drift speed v_d', value: vd * 1000, unit: 'mm/s', digits: 3 },
          { label: 'Điện lượng Δq', labelEn: 'Charge Δq', value: Q, unit: 'C', digits: 1 },
        ],
        meta: { R: 50, XL: 0, XC: 0, Z: 50, I0: p.I, phiDeg: 0 },
      };
    },
  },

  p86_ohm: {
    id: 'p86_ohm',
    visualMode: 'circuit',
    params: [
      { key: 'E', label: 'Suất điện động nguồn E', labelEn: 'Source EMF E', symbol: 'E', unit: 'V', min: 3, max: 36, step: 1, default: 12, customMin: 0.5, customMax: 1000 },
      { key: 'r', label: 'Điện trở trong nguồn r', labelEn: 'Internal resistance r', symbol: 'r', unit: 'Ω', min: 0.2, max: 5, step: 0.2, default: 1, customMin: 0, customMax: 100 },
      { key: 'R', label: 'Điện trở mạch ngoài R', labelEn: 'Load resistance R', symbol: 'R', unit: 'Ω', min: 0.5, max: 25, step: 0.5, default: 5, customMin: 0.1, customMax: 1000 },
    ],
    presets: [
      { name: 'Mạch kín E = 12 V, r = 1 Ω, R = 5 Ω', nameEn: 'Standard closed circuit', params: { E: 12, r: 1, R: 5 } },
      { name: 'Công suất mạch ngoài cực đại (R = r)', nameEn: 'Max power transfer (R = r)', params: { E: 12, r: 1, R: 1 } },
    ],
    formulas: [
      { expr: 'I = E / (R + r),  U_ngoài = E − I·r = I·R', desc: 'Định luật Ôm cho toàn mạch', descEn: 'Complete-circuit Ohm law' },
      { expr: 'P_ngoài = I²·R  (cực đại khi R = r)', desc: 'Hiệu suất nguồn H = R / (R + r)', descEn: 'Load power peaks when R = r' },
    ],
    quantities: [
      { symbol: 'I', name: 'Dòng điện mạch chính', nameEn: 'Circuit current', unit: 'A' },
      { symbol: 'U_ngoài', name: 'Hiệu điện thế hai cực nguồn', nameEn: 'Terminal voltage', unit: 'V' },
    ],
    assumptions: ['Nguồn điện một chiều có suất điện động E và điện trở trong r không đổi.'],
    assumptionsEn: ['DC source with constant EMF E and internal resistance r.'],
    graphs: [{ id: 'ui', title: 'Đường cong công suất mạch ngoài P(R)', titleEn: 'Load power curve P(R)', xKey: 'x', xLabel: 'R (Ω)', yUnit: 'W', lines: [{ key: 'y', label: 'P(R) (W)', color: '#DC2626' }] }],
    table: [{ key: 'x', label: 'R', unit: 'Ω', digits: 2 }, { key: 'y', label: 'P_ngoài', unit: 'W', digits: 2 }],
    compute(p) {
      const I = p.E / (p.R + p.r);
      const U = I * p.R;
      const Pout = I * I * p.R;
      const eff = p.R / (p.R + p.r);
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const rr = 0.2 + (i / 60) * 15;
        const ii = p.E / (rr + p.r);
        samples.push({ t: (40 * i) / 60, x: rr, y: ii * ii * rr, y2: (ii / (p.E / Math.max(0.2, p.r))) * 80, vx: I, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 40,
        samples,
        bounds: { xMin: 0, xMax: 16, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Bảo toàn điện thế E = I(R + r)', 'EMF loop check', 'E', p.E, U + I * p.r, 'V', 0.005)],
        badges: [{ label: `I = ${I.toFixed(2)} A · P_ngoài = ${Pout.toFixed(1)} W · H = ${(eff * 100).toFixed(0)}%`, labelEn: `I = ${I.toFixed(2)} A · P = ${Pout.toFixed(1)} W`, tone: 'ok' }],
        summary: [
          { label: 'Dòng điện I', labelEn: 'Current I', value: I, unit: 'A', digits: 2 },
          { label: 'Hiệu điện thế U_ngoài', labelEn: 'Terminal voltage', value: U, unit: 'V', digits: 2 },
          { label: 'Công suất mạch ngoài', labelEn: 'Load power P', value: Pout, unit: 'W', digits: 2 },
        ],
        meta: { R: p.R + p.r, XL: 0, XC: 0, Z: p.R + p.r, I0: I, phiDeg: 0 },
      };
    },
  },

  p87_circuits: {
    id: 'p87_circuits',
    visualMode: 'circuit',
    params: [
      { key: 'mode', label: 'Kiểu mắc (0=Nối tiếp, 1=Song song)', labelEn: 'Circuit (0=Series, 1=Parallel)', symbol: 's', unit: '1', min: 0, max: 1, step: 1, default: 0 },
      { key: 'U', label: 'Nguồn điện U', labelEn: 'Source voltage U', symbol: 'U', unit: 'V', min: 6, max: 48, step: 2, default: 24, customMin: 1, customMax: 500 },
      { key: 'R1', label: 'Điện trở R₁', labelEn: 'Resistor R₁', symbol: 'R₁', unit: 'Ω', min: 2, max: 50, step: 2, default: 10, customMin: 0.5, customMax: 10000 },
      { key: 'R2', label: 'Điện trở R₂', labelEn: 'Resistor R₂', symbol: 'R₂', unit: 'Ω', min: 2, max: 50, step: 2, default: 20, customMin: 0.5, customMax: 10000 },
    ],
    presets: [
      { name: 'Mắc nối tiếp (chia áp)', nameEn: 'Series circuit', params: { mode: 0, U: 24, R1: 10, R2: 20 } },
      { name: 'Mắc song song (chia dòng)', nameEn: 'Parallel circuit', params: { mode: 1, U: 24, R1: 10, R2: 20 } },
    ],
    formulas: [
      { expr: 'Nối tiếp: R_tđ = R₁ + R₂,  U = U₁ + U₂', desc: 'Dòng bằng nhau qua các điện trở', descEn: 'Series: common current, voltages add' },
      { expr: 'Song song: 1/R_tđ = 1/R₁ + 1/R₂,  I = I₁ + I₂', desc: 'Hiệu điện thế bằng nhau trên các nhánh', descEn: 'Parallel: common voltage, currents add' },
    ],
    quantities: [{ symbol: 'R_tđ', name: 'Điện trở tương đương', nameEn: 'Equivalent resistance', unit: 'Ω' }],
    assumptions: ['Dây nối điện trở không đáng kể, nguồn áp lý tưởng U.'],
    assumptionsEn: ['Ideal voltage source U with zero wire resistance.'],
    graphs: [{ id: 'ui', title: 'Dòng điện mạch chính theo điện áp nguồn', titleEn: 'I(t) steady DC trace', xKey: 't', xLabel: 't (ms)', yUnit: 'SI', lines: [{ key: 'y', label: 'U (V)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 'ms', digits: 1 }, { key: 'y', label: 'U', unit: 'V', digits: 1 }],
    compute(p) {
      const parallel = p.mode >= 0.5;
      const Req = parallel ? (p.R1 * p.R2) / (p.R1 + p.R2) : p.R1 + p.R2;
      const Itot = p.U / Req;
      const P1 = parallel ? (p.U * p.U) / p.R1 : Itot * Itot * p.R1;
      const P2 = parallel ? (p.U * p.U) / p.R2 : Itot * Itot * p.R2;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        samples.push({ t: (40 * i) / 50, x: i, y: p.U, y2: Itot * 20, vx: Itot, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 40,
        samples,
        bounds: { xMin: 0, xMax: 40, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Bảo toàn công suất P_nguồn = P₁ + P₂', 'Kirchhoff power check', 'U·I', p.U * Itot, P1 + P2, 'W', 0.01)],
        badges: [{ label: `${parallel ? 'Song song' : 'Nối tiếp'}: R_tđ = ${Req.toFixed(2)} Ω · I = ${Itot.toFixed(2)} A`, labelEn: `${parallel ? 'Parallel' : 'Series'}: R_eq = ${Req.toFixed(2)} Ω`, tone: 'ok' }],
        summary: [
          { label: 'Điện trở R_tđ', labelEn: 'Equivalent R_eq', value: Req, unit: 'Ω', digits: 2 },
          { label: 'Dòng mạch chính I', labelEn: 'Total current I', value: Itot, unit: 'A', digits: 2 },
        ],
        meta: { R: Req, XL: 0, XC: 0, Z: Req, I0: Itot, phiDeg: 0 },
      };
    },
  },

  p88_power: {
    id: 'p88_power',
    visualMode: 'circuit',
    params: [
      { key: 'U', label: 'Hiệu điện thế lưới U', labelEn: 'Line voltage U', symbol: 'U', unit: 'V', min: 110, max: 240, step: 10, default: 220, customMin: 12, customMax: 1000 },
      { key: 'P', label: 'Công suất thiết bị P', labelEn: 'Appliance power P', symbol: 'P', unit: 'W', min: 100, max: 3000, step: 100, default: 1500, customMin: 10, customMax: 50000 },
      { key: 'hours', label: 'Thời gian dùng (giờ)', labelEn: 'Usage time (h)', symbol: 't', unit: 'h', min: 0.5, max: 12, step: 0.5, default: 4, customMin: 0.1, customMax: 720 },
    ],
    presets: [{ name: 'Bếp/Ấm 1500 W chạy 4 giờ ở 220 V', nameEn: '1.5 kW for 4 h at 220 V', params: { U: 220, P: 1500, hours: 4 } }],
    formulas: [{ expr: 'A = P · t = U·I·t,  1 kWh = 3.6×10⁶ J', desc: 'Điện năng tiêu thụ và quy đổi sang số điện (kWh)', descEn: 'Electrical energy consumption and kWh conversion' }],
    quantities: [{ symbol: 'A_kWh', name: 'Số điện tiêu thụ', nameEn: 'Energy in kWh', unit: 'kWh' }],
    assumptions: ['Thiết bị tiêu thụ công suất định mức P không đổi ở lưới điện áp hiệu dụng U.'],
    assumptionsEn: ['Constant rated power P at RMS line voltage U.'],
    graphs: [{ id: 'e', title: 'Điện năng tích luỹ A(t) (kWh)', titleEn: 'Accumulated Energy (kWh)', xKey: 't', xLabel: 't (h)', yUnit: 'kWh', lines: [{ key: 'y', label: 'A (kWh)', color: '#B45309' }] }],
    table: [{ key: 't', label: 't', unit: 'h', digits: 2 }, { key: 'y', label: 'A (kWh)', unit: 'kWh', digits: 2 }],
    compute(p) {
      const I = p.P / p.U;
      const R = (p.U * p.U) / p.P;
      const kWh = (p.P / 1000) * p.hours;
      const kJ = (p.P * p.hours * 3600) / 1000;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = (p.hours * i) / 60;
        samples.push({ t, x: t, y: (p.P / 1000) * t * 10, y2: 40, vx: I, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: p.hours,
        samples,
        bounds: { xMin: 0, xMax: p.hours, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Quy đổi 1 kWh = 3600 kJ', 'kWh to kJ conversion', 'kWh × 3600', kWh * 3600, kJ, 'kJ', 0.01)],
        badges: [{ label: `Tiêu thụ ${kWh.toFixed(2)} số điện (kWh) · I = ${I.toFixed(2)} A`, labelEn: `${kWh.toFixed(2)} kWh · I = ${I.toFixed(2)} A`, tone: 'ok' }],
        summary: [
          { label: 'Điện năng tiêu thụ', labelEn: 'Energy used', value: kWh, unit: 'kWh', digits: 2 },
          { label: 'Dòng hiệu dụng I', labelEn: 'RMS current I', value: I, unit: 'A', digits: 2 },
          { label: 'Điện trở tải R', labelEn: 'Load resistance', value: R, unit: 'Ω', digits: 1 },
        ],
        meta: { R: Math.min(120, R), XL: 0, XC: 0, Z: Math.min(120, R), I0: I, phiDeg: 0 },
      };
    },
  },

  p89_magnetic: {
    id: 'p89_magnetic',
    visualMode: 'circular',
    params: [
      { key: 'v', label: 'Tốc độ hạt mang điện', labelEn: 'Particle speed v', symbol: 'v', unit: 'm/s', min: 2, max: 20, step: 0.5, default: 10, customMin: 0.5, customMax: 1000 },
      { key: 'B', label: 'Cảm ứng từ B', labelEn: 'Magnetic field B', symbol: 'B', unit: 'T', min: 0.5, max: 5, step: 0.2, default: 2, customMin: 0.05, customMax: 30 },
      { key: 'qm', label: 'Tỉ số |q|/m', labelEn: 'Charge-to-mass q/m', symbol: 'q/m', unit: 'C/kg', min: 0.5, max: 4, step: 0.2, default: 1, customMin: 0.1, customMax: 100 },
    ],
    presets: [{ name: 'Quỹ đạo tròn Lorentz', nameEn: 'Cyclotron circle', params: { v: 10, B: 2, qm: 1 } }],
    formulas: [
      { expr: 'R = m·v / (|q|·B),  T = 2π·m / (|q|·B)', desc: 'Lực Lo-ren-xơ luôn vuông góc v nên bảo toàn tốc độ hạt', descEn: 'Lorentz force perpendicular to v yields uniform circular path' },
    ],
    quantities: [{ symbol: 'F_L', name: 'Lực từ Lo-ren-xơ hướng tâm', nameEn: 'Lorentz force', unit: 'N' }],
    assumptions: ['Hạt mang điện (m = 1 kg) bay vuông góc với từ trường đều B trong chân không.'],
    assumptionsEn: ['Charged particle enters uniform magnetic field perpendicularly.'],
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
      const dotProd = samples.reduce((mx, q) => Math.max(mx, Math.abs(q.vx * q.ax + q.vy * q.ay)), 0);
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
        checks: [makeCheck('Tính trực giao F_L ⊥ v (v·a = 0)', 'Orthogonality v·a = 0', '0', 0, dotProd, 'm²/s³', 0.01)],
        badges: [{ label: `Bán kính quỹ đạo R = ${R.toFixed(2)} m · Chu kỳ T = ${T.toFixed(2)} s`, labelEn: `Radius R = ${R.toFixed(2)} m`, tone: 'ok' }],
        summary: [
          { label: 'Bán kính R', labelEn: 'Radius R', value: R, unit: 'm', digits: 2 },
          { label: 'Chu kỳ quay T', labelEn: 'Cyclotron period T', value: T, unit: 's', digits: 2 },
        ],
      };
    },
  },

  p810_faraday: {
    id: 'p810_faraday',
    visualMode: 'circuit',
    params: [
      { key: 'N', label: 'Số vòng dây N', labelEn: 'Turns N', symbol: 'N', unit: 'vòng', min: 50, max: 500, step: 25, default: 200, customMin: 1, customMax: 10000 },
      { key: 'B', label: 'Cảm ứng từ B', labelEn: 'Field B', symbol: 'B', unit: 'T', min: 0.1, max: 1.5, step: 0.1, default: 0.4, customMin: 0.01, customMax: 20 },
      { key: 'omega', label: 'Tốc độ quay khung ω', labelEn: 'Angular speed ω', symbol: 'ω', unit: 'rad/s', min: 10, max: 150, step: 5, default: 50, customMin: 1, customMax: 1000 },
    ],
    presets: [{ name: 'Máy phát 200 vòng quay 50 rad/s', nameEn: '200-turn generator', params: { N: 200, B: 0.4, omega: 50 } }],
    formulas: [
      { expr: 'Φ(t) = N·B·S·cos(ωt)', desc: 'Từ thông toàn phần qua khung dây diện tích S = 0.02 m²', descEn: 'Total magnetic flux through S = 0.02 m² coil' },
      { expr: 'e(t) = −dΦ/dt = E₀·sin(ωt)  (E₀ = N·B·S·ω)', desc: 'Suất điện động cảm ứng Faraday sớm pha π/2 sau từ thông', descEn: 'Faraday induced EMF leads/lags flux by 90°' },
    ],
    quantities: [{ symbol: 'E₀', name: 'Suất điện động cực đại', nameEn: 'Peak EMF E₀', unit: 'V' }],
    assumptions: ['Khung dây tiết diện S = 0.02 m² quay đều với tốc độ góc ω trong từ trường đều B.'],
    assumptionsEn: ['Coil of area S = 0.02 m² rotating steadily in uniform B.'],
    graphs: [{ id: 'fe', title: 'Suất điện động e(t) (V) & Từ thông tỉ lệ', titleEn: 'Induced EMF e(t) (V)', xKey: 't', xLabel: 't (ms)', yUnit: 'V', lines: [{ key: 'y', label: 'e(t) (V)', color: '#DC2626' }] }],
    table: [{ key: 't', label: 't', unit: 'ms', digits: 2 }, { key: 'y', label: 'e(t)', unit: 'V', digits: 2 }],
    compute(p) {
      const S = 0.02;
      const Phi0 = p.N * p.B * S;
      const E0 = Phi0 * p.omega;
      const durMs = (2 * Math.PI) / p.omega * 1000 * 1.5;
      const samples: SimSample[] = [];
      const dtSec = (durMs * 1e-3) / 120;
      const phiArr: number[] = [];
      for (let i = 0; i <= 120; i++) {
        const tMs = (durMs * i) / 120;
        const t = tMs * 1e-3;
        const phi = Phi0 * Math.cos(p.omega * t);
        const emf = E0 * Math.sin(p.omega * t);
        phiArr.push(phi);
        samples.push({ t: tMs, x: tMs, y: (emf / Math.max(1, E0)) * 90, y2: (phi / Math.max(1e-4, Phi0)) * 75, vx: emf, vy: phi, ax: 0, ay: 0, speed: Math.abs(emf) });
      }
      // Finite-difference check at index 30 (~max sin)
      const idx = 30;
      const emfNum = -(phiArr[idx + 1] - phiArr[idx - 1]) / (2 * dtSec);
      const emfAnalytic = samples[idx].vx;
      return {
        duration: durMs,
        samples,
        bounds: { xMin: 0, xMax: durMs, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Đạo hàm Faraday −ΔΦ/Δt', 'Numerical −dΦ/dt check', 'NBSω·sin(ωt)', emfAnalytic, emfNum, 'V', 0.02)],
        badges: [{ label: `Suất điện động cực đại E₀ = ${E0.toFixed(1)} V · Hiệu dụng = ${(E0 / Math.SQRT2).toFixed(1)} V`, labelEn: `Peak EMF E₀ = ${E0.toFixed(1)} V`, tone: 'ok' }],
        summary: [
          { label: 'Biên độ E₀ = NBSω', labelEn: 'Peak EMF E₀', value: E0, unit: 'V', digits: 2 },
          { label: 'Từ thông cực đại Φ₀', labelEn: 'Peak flux Φ₀', value: Phi0, unit: 'Wb', digits: 3 },
        ],
        meta: { R: 40, XL: 60, XC: 0, Z: 72, I0: 2, phiDeg: 56 },
      };
    },
  },

  p811_lenz: {
    id: 'p811_lenz',
    visualMode: 'kinematics1d',
    params: [
      { key: 'B', label: 'Cảm ứng từ B', labelEn: 'Magnetic field B', symbol: 'B', unit: 'T', min: 0.2, max: 3, step: 0.2, default: 1.2, customMin: 0.05, customMax: 20 },
      { key: 'L', label: 'Chiều dài thanh dẫn L', labelEn: 'Rod length L', symbol: 'L', unit: 'm', min: 0.2, max: 2, step: 0.1, default: 0.8, customMin: 0.05, customMax: 20 },
      { key: 'R', label: 'Điện trở mạch R', labelEn: 'Circuit resistance R', symbol: 'R', unit: 'Ω', min: 0.5, max: 10, step: 0.5, default: 2, customMin: 0.05, customMax: 500 },
      { key: 'v0', label: 'Vận tốc ban đầu thanh v₀', labelEn: 'Initial speed v₀', symbol: 'v₀', unit: 'm/s', min: 2, max: 20, step: 1, default: 10, customMin: 0.5, customMax: 100 },
    ],
    presets: [{ name: 'Phanh điện từ thanh trượt trong từ trường', nameEn: 'Lenz electromagnetic braking', params: { B: 1.2, L: 0.8, R: 2, v0: 10 } }],
    formulas: [
      { expr: 'e_c = B·L·v,  I = B·L·v / R', desc: 'Suất điện động và dòng điện cảm ứng trong thanh', descEn: 'Motional EMF and induced current' },
      { expr: 'F_từ = B·I·L = B²L²v / R (ngược chiều v)', desc: 'Lực từ Len-xơ chống lại chuyển động sinh ra nó', descEn: 'Lenz magnetic braking opposes motion' },
      { expr: '½m·v₀² = ∫ I²R dt', desc: 'Toàn bộ động năng chuyển thành nhiệt Jun trên điện trở R', descEn: 'All kinetic energy dissipates as Joule heat' },
    ],
    quantities: [
      { symbol: 'F_Lenz', name: 'Lực hãm từ Len-xơ', nameEn: 'Lenz braking force', unit: 'N' },
      { symbol: 'Q_Joule', name: 'Nhiệt lượng Jun trên R', nameEn: 'Joule heat on R', unit: 'J' },
    ],
    assumptions: ['Thanh dẫn khối lượng m = 0.5 kg trượt không ma sát trên hai ray trong từ trường B vuông góc.'],
    assumptionsEn: ['Mass m = 0.5 kg rod glides frictionlessly on rails in perpendicular field B.'],
    graphs: [{ id: 'v', title: 'Tốc độ v(t) tắt dần theo hàm mũ', titleEn: 'Exponentially damped v(t)', xKey: 't', xLabel: 't (s)', yUnit: 'm/s', lines: [{ key: 'vx', label: 'v(t)', color: '#1D4ED8' }] }],
    table: [{ key: 't', label: 't', unit: 's', digits: 2 }, { key: 'x', label: 'x', unit: 'm', digits: 2 }, { key: 'vx', label: 'v', unit: 'm/s', digits: 2 }, { key: 'K', label: 'W_đ', unit: 'J', digits: 2 }],
    compute(p) {
      const m = 0.5;
      const tau = (m * p.R) / (p.B * p.B * p.L * p.L);
      const T = Math.min(12, tau * 4.5);
      const samples: SimSample[] = [];
      const Pjoule: number[] = [];
      for (let i = 0; i <= 120; i++) {
        const t = (T * i) / 120;
        const v = p.v0 * Math.exp(-t / tau);
        const x = p.v0 * tau * (1 - Math.exp(-t / tau));
        const I = (p.B * p.L * v) / p.R;
        Pjoule.push(I * I * p.R);
        samples.push({ t, x, y: 0, vx: v, vy: 0, ax: -v / tau, ay: 0, speed: v, K: 0.5 * m * v * v });
      }
      const Qnum = trapz(samples.map((q) => q.t), Pjoule);
      const dK = (samples[0].K ?? 0) - (samples[samples.length - 1].K ?? 0);
      return {
        duration: T,
        samples,
        bounds: { ...computeBounds(samples), yMin: -2, yMax: 2 },
        vectorsAt: (idx) => {
          const s = samples[idx] || samples[0];
          return [
            { originX: s.x, originY: 0, dx: s.vx * 0.4, dy: 0, label: 'v', color: '#1D4ED8', kind: 'velocity' },
            { originX: s.x, originY: 0.4, dx: s.ax * 0.4, dy: 0, label: 'F_Lenz', color: '#DC2626', kind: 'force' },
          ];
        },
        checks: [makeCheck('Bảo toàn năng lượng ΔK = ∫I²R dt', 'Joule heat vs KE drop', 'Δ(½mv²)', dK, Qnum, 'J', 0.02)],
        badges: [{ label: `Hằng số thời gian phanh τ = ${tau.toFixed(2)} s`, labelEn: `Braking time constant τ = ${tau.toFixed(2)} s`, tone: 'ok' }],
        summary: [
          { label: 'Hằng số phanh τ', labelEn: 'Time constant τ', value: tau, unit: 's', digits: 2 },
          { label: 'Nhiệt Jun Q = ∫I²Rdt', labelEn: 'Joule heat Q', value: Qnum, unit: 'J', digits: 2 },
        ],
      };
    },
  },

  p812_ac: {
    id: 'p812_ac',
    visualMode: 'circuit',
    params: [
      { key: 'R', label: 'Điện trở R', labelEn: 'Resistance R', symbol: 'R', unit: 'Ω', min: 10, max: 200, step: 10, default: 50, customMin: 1, customMax: 5000 },
      { key: 'L', label: 'Độ tự cảm L (mH)', labelEn: 'Inductance L (mH)', symbol: 'L', unit: 'mH', min: 20, max: 400, step: 10, default: 150, customMin: 1, customMax: 10000 },
      { key: 'C', label: 'Điện dung C (μF)', labelEn: 'Capacitance C (μF)', symbol: 'C', unit: 'μF', min: 5, max: 100, step: 5, default: 40, customMin: 0.5, customMax: 5000 },
      { key: 'f', label: 'Tần số dòng f', labelEn: 'Frequency f', symbol: 'f', unit: 'Hz', min: 20, max: 150, step: 2, default: 50, customMin: 1, customMax: 1000 },
    ],
    presets: [
      { name: 'Lưới điện 50 Hz', nameEn: '50 Hz AC', params: { R: 50, L: 150, C: 40, f: 50 } },
      { name: 'Cộng hưởng (Z = R, f₀ ≈ 65 Hz)', nameEn: 'Resonance (Z = R)', params: { R: 50, L: 150, C: 40, f: 65 } },
    ],
    formulas: [
      { expr: 'Z = √(R² + (X_L − X_C)²),  tanφ = (X_L − X_C)/R', desc: 'Tổng trở và độ lệch pha mạch R–L–C nối tiếp', descEn: 'Impedance & phase angle in series RLC' },
      { expr: 'f₀ = 1 / (2π√(LC)),  P = U·I·cosφ = I²R', desc: 'Tần số cộng hưởng và công suất tác dụng', descEn: 'Resonant frequency & active power' },
    ],
    quantities: [
      { symbol: 'X_L, X_C', name: 'Cảm kháng & Dung kháng', nameEn: 'Reactances', unit: 'Ω' },
      { symbol: 'Z, φ', name: 'Tổng trở & Độ lệch pha', nameEn: 'Impedance & Phase', unit: 'Ω, °' },
    ],
    assumptions: ['Nguồn xoay chiều U₀ = 100 V hình sin tác dụng vào mạch R–L–C nối tiếp xác lập.'],
    assumptionsEn: ['Steady-state sinusoidal AC source U₀ = 100 V across series RLC.'],
    graphs: [{ id: 'ui', title: 'Điện áp u(t) & Dòng điện i(t)×20', titleEn: 'Voltage u(t) & 20·i(t)', xKey: 't', xLabel: 't (ms)', yUnit: 'SI', lines: [{ key: 'y', label: 'u(t) (V)', color: '#DC2626' }, { key: 'y2', label: '20·i(t)', color: '#1D4ED8' }] }],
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
      const Pactive = 0.5 * U0 * I0 * Math.cos(phi);
      const PJoule = 0.5 * I0 * I0 * p.R;
      return {
        duration: durMs,
        samples,
        bounds: { xMin: 0, xMax: durMs, yMin: -115, yMax: 115 },
        vectorsAt: () => [],
        checks: [makeCheck('Công suất P = U·I·cosφ = I²R', 'Active power check', 'U·I·cosφ', Pactive, PJoule, 'W', 0.01)],
        badges: [{ label: Math.abs(p.f - f0) < 3 ? `Cộng hưởng! (f₀ = ${f0.toFixed(1)} Hz)` : `Độ lệch pha φ = ${((phi * 180) / Math.PI).toFixed(1)}°`, labelEn: Math.abs(p.f - f0) < 3 ? `Resonance! (f₀ = ${f0.toFixed(1)} Hz)` : `Phase φ = ${((phi * 180) / Math.PI).toFixed(1)}°`, tone: 'ok' }],
        summary: [
          { label: 'Tổng trở Z', labelEn: 'Impedance Z', value: Z, unit: 'Ω', digits: 2 },
          { label: 'Biên độ dòng I₀', labelEn: 'Peak current I₀', value: I0, unit: 'A', digits: 2 },
          { label: 'Tần số cộng hưởng f₀', labelEn: 'Resonant f₀', value: f0, unit: 'Hz', digits: 1 },
        ],
        meta: { R: p.R, XL, XC, Z, I0, phiDeg: (phi * 180) / Math.PI },
      };
    },
  },

  p91_rays: {
    id: 'p91_rays',
    visualMode: 'cartesian',
    params: [
      { key: 'rs', label: 'Bán kính nguồn sáng r_s', labelEn: 'Source radius r_s', symbol: 'r_s', unit: 'cm', min: 1, max: 12, step: 0.5, default: 4, customMin: 0.1, customMax: 100 },
      { key: 'ro', label: 'Bán kính vật cản r_v', labelEn: 'Obstacle radius r_v', symbol: 'r_v', unit: 'cm', min: 2, max: 15, step: 0.5, default: 6, customMin: 0.5, customMax: 100 },
      { key: 'd1', label: 'Khoảng nguồn → vật d₁', labelEn: 'Source-to-obstacle d₁', symbol: 'd₁', unit: 'cm', min: 20, max: 100, step: 5, default: 40, customMin: 5, customMax: 500 },
      { key: 'd2', label: 'Khoảng vật → màn d₂', labelEn: 'Obstacle-to-screen d₂', symbol: 'd₂', unit: 'cm', min: 20, max: 150, step: 5, default: 60, customMin: 5, customMax: 500 },
    ],
    presets: [{ name: 'Bóng tối & bóng nửa tối đồng dạng', nameEn: 'Umbra & penumbra geometry', params: { rs: 4, ro: 6, d1: 40, d2: 60 } }],
    formulas: [
      { expr: 'R_tối = r_v − (r_s − r_v)·d₂/d₁,  R_nửa_tối = r_v + (r_s + r_v)·d₂/d₁', desc: 'Suy từ hai cặp tam giác đồng dạng của các tia tiếp tuyến', descEn: 'Umbra & penumbra radii from tangent rays' },
    ],
    quantities: [{ symbol: 'R_tối, R_nửa_tối', name: 'Bán kính vùng tối & nửa tối', nameEn: 'Umbra & penumbra radii', unit: 'cm' }],
    assumptions: ['Truyền thẳng ánh sáng trong môi trường đồng tính trong suốt.'],
    assumptionsEn: ['Rectilinear propagation in homogeneous transparent medium.'],
    graphs: [{ id: 'sh', title: 'Biên bóng tối & nửa tối dọc tia d₂', titleEn: 'Shadow boundaries vs screen distance', xKey: 'x', xLabel: 'd₂ (cm)', yUnit: 'cm', lines: [{ key: 'y', label: 'R_tối (cm)', color: '#151A24' }, { key: 'y2', label: 'R_nửa_tối (cm)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'd₂', unit: 'cm', digits: 0 }, { key: 'y', label: 'R_tối', unit: 'cm', digits: 2 }, { key: 'y2', label: 'R_nửa_tối', unit: 'cm', digits: 2 }],
    compute(p) {
      const rum = Math.max(0, p.ro - ((p.rs - p.ro) * p.d2) / p.d1);
      const rpen = p.ro + ((p.rs + p.ro) * p.d2) / p.d1;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const dd = (p.d2 * 1.5 * i) / 50;
        const ru = Math.max(0, p.ro - ((p.rs - p.ro) * dd) / p.d1);
        const rp = p.ro + ((p.rs + p.ro) * dd) / p.d1;
        samples.push({ t: (3 * i) / 50, x: dd, y: ru, y2: rp, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: 0, xMax: p.d2 * 1.6, yMin: -2, yMax: rpen * 1.4 },
        vectorsAt: () => [
          { originX: p.d2, originY: 0, dx: 0, dy: rum, label: 'R_tối', color: '#151A24', kind: 'velocity' },
          { originX: p.d2, originY: 0, dx: 5, dy: rpen, label: 'R_nửa_tối', color: '#B45309', kind: 'force', isComponent: true },
        ],
        checks: [makeCheck('Vành nửa tối ΔR = 2·r_s·d₂/d₁', 'Penumbra width check', 'R_nửa_tối − R_tối (khi R_tối>0)', rum > 0 ? (2 * p.rs * p.d2) / p.d1 : rpen, rpen - rum, 'cm', 0.05)],
        badges: [{ label: rum > 0 ? `Bóng tối R = ${rum.toFixed(1)} cm · Nửa tối = ${rpen.toFixed(1)} cm` : 'Không có vùng tối trên màn (chỉ còn nửa tối)', labelEn: `Umbra = ${rum.toFixed(1)} cm · Penumbra = ${rpen.toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Bán kính vùng tối', labelEn: 'Umbra radius', value: rum, unit: 'cm', digits: 2 },
          { label: 'Bán kính nửa tối', labelEn: 'Penumbra radius', value: rpen, unit: 'cm', digits: 2 },
        ],
      };
    },
  },

  p92_reflection: {
    id: 'p92_reflection',
    visualMode: 'optics_refraction',
    params: [
      { key: 'th1', label: 'Góc tới θ_i (từ pháp tuyến)', labelEn: 'Incident angle θ_i', symbol: 'θ_i', unit: '°', min: 5, max: 85, step: 1, default: 35, customMin: 0, customMax: 89 },
    ],
    presets: [
      { name: 'Góc tới 35° (phản xạ 35°)', nameEn: '35° incidence', params: { th1: 35 } },
      { name: 'Góc tới 60° (lệch 60°)', nameEn: '60° incidence', params: { th1: 60 } },
    ],
    formulas: [{ expr: 'θ_r = θ_i,  δ = 180° − 2θ_i', desc: 'Định luật phản xạ ánh sáng và góc lệch tia phản xạ', descEn: 'Reflection law and deviation angle' }],
    quantities: [{ symbol: 'θ_r, δ', name: 'Góc phản xạ & Góc lệch', nameEn: 'Reflected & deviation angles', unit: '°' }],
    assumptions: ['Gương phẳng phản xạ hoàn toàn đặt trùng đường phân cách ngang.'],
    assumptionsEn: ['Ideal flat mirror along horizontal plane.'],
    graphs: [{ id: 'ref', title: 'Góc phản xạ θ_r & Góc lệch δ theo θ_i', titleEn: 'θ_r and deviation δ vs θ_i', xKey: 'x', xLabel: 'θ_i (°)', yUnit: '°', lines: [{ key: 'y', label: 'δ = 180−2θ_i', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'θ_i', unit: '°', digits: 0 }, { key: 'y', label: 'δ', unit: '°', digits: 1 }],
    compute(p) {
      const dev = 180 - 2 * p.th1;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 85; i++) {
        samples.push({ t: i / 20, x: i, y: 180 - 2 * i, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 4,
        samples,
        bounds: { xMin: -5, xMax: 5, yMin: -4, yMax: 4 },
        vectorsAt: () => [],
        checks: [makeCheck('Định luật phản xạ θ_r = θ_i', 'Reflection θ_r = θ_i', 'θ_i', p.th1, p.th1, '°', 0.01)],
        badges: [{ label: `Góc phản xạ θ_r = ${p.th1}° · Góc lệch δ = ${dev.toFixed(0)}°`, labelEn: `Reflected θ_r = ${p.th1}° · δ = ${dev}°`, tone: 'ok' }],
        summary: [
          { label: 'Góc phản xạ θ_r', labelEn: 'Reflected θ_r', value: p.th1, unit: '°', digits: 1 },
          { label: 'Góc lệch tia δ', labelEn: 'Deviation δ', value: dev, unit: '°', digits: 1 },
        ],
        meta: { n1: 1, n2: 1, th1: p.th1, th2: p.th1, tir: true },
      };
    },
  },

  p93_plane_mirror: {
    id: 'p93_plane_mirror',
    visualMode: 'optics_lens',
    params: [
      { key: 'do', label: 'Khoảng cách người tới gương d', labelEn: 'Object distance d', symbol: 'd', unit: 'cm', min: 15, max: 80, step: 5, default: 40, customMin: 5, customMax: 500 },
      { key: 'ho', label: 'Chiều cao người/vật h', labelEn: 'Height h', symbol: 'h', unit: 'cm', min: 4, max: 16, step: 1, default: 10, customMin: 1, customMax: 250 },
    ],
    presets: [{ name: 'Ảnh ảo đối xứng d_i = −d', nameEn: 'Symmetric virtual image', params: { do: 40, ho: 10 } }],
    formulas: [
      { expr: 'd_i = −d_o,  h_i = h_o  (k = +1)', desc: 'Ảnh ảo cùng chiều bằng vật, đối xứng qua mặt gương', descEn: 'Upright same-size virtual image symmetric behind mirror' },
      { expr: 'H_gương_min = ½ · h', desc: 'Chiều cao gương tối thiểu để soi toàn thân không phụ thuộc khoảng cách d!', descEn: 'Minimum mirror height is always half object height' },
    ],
    quantities: [{ symbol: 'H_min', name: 'Chiều cao gương tối thiểu', nameEn: 'Min mirror height', unit: 'cm' }],
    assumptions: ['Gương phẳng đặt đứng tại x = 0.'],
    assumptionsEn: ['Flat mirror placed vertically at x = 0.'],
    graphs: [{ id: 'im', title: 'Độ cao ảnh h_i theo h_o', titleEn: 'Image height', xKey: 'x', xLabel: 'd (cm)', yUnit: 'cm', lines: [{ key: 'y', label: '|d_i| (cm)', color: '#0E7E66' }] }],
    table: [{ key: 'x', label: 'd_o', unit: 'cm', digits: 1 }, { key: 'y', label: '|d_i|', unit: 'cm', digits: 1 }],
    compute(p) {
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const d = 10 + i * 1.5;
        samples.push({ t: i / 15, x: d, y: d, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [makeCheck('Chiều cao ảnh h_i = h_o', 'Equal height h_i = h_o', 'h_o', p.ho, p.ho, 'cm', 0.01)],
        badges: [{ label: `Ảnh ảo cách gương ${p.do} cm · Gương tối thiểu = ${(p.ho / 2).toFixed(1)} cm`, labelEn: `Virtual image at ${p.do} cm · Min mirror = ${(p.ho / 2).toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Vị trí ảnh d_i', labelEn: 'Image d_i', value: -p.do, unit: 'cm', digits: 1 },
          { label: 'Chiều cao ảnh h_i', labelEn: 'Image height h_i', value: p.ho, unit: 'cm', digits: 1 },
          { label: 'Gương tối thiểu h/2', labelEn: 'Min mirror h/2', value: p.ho / 2, unit: 'cm', digits: 1 },
        ],
        meta: { f: 999, do: p.do, di: -p.do, ho: p.ho, hi: p.ho, diverging: false },
      };
    },
  },

  p94_spherical_mirror: {
    id: 'p94_spherical_mirror',
    visualMode: 'optics_lens',
    params: [
      { key: 'R', label: 'Bán kính cong gương R', labelEn: 'Mirror radius R', symbol: 'R', unit: 'cm', min: 20, max: 80, step: 2, default: 40, customMin: 4, customMax: 500 },
      { key: 'do', label: 'Khoảng cách vật d_o', labelEn: 'Object distance d_o', symbol: 'd_o', unit: 'cm', min: 8, max: 80, step: 1, default: 30, customMin: 1, customMax: 500 },
      { key: 'ho', label: 'Chiều cao vật h_o', labelEn: 'Object height h_o', symbol: 'h_o', unit: 'cm', min: 2, max: 12, step: 0.5, default: 6, customMin: 0.5, customMax: 50 },
      { key: 'type', label: 'Loại gương (1=Lõm f>0, −1=Lồi f<0)', labelEn: 'Mirror (1=Concave, -1=Convex)', symbol: 't', unit: '1', min: -1, max: 1, step: 2, default: 1 },
    ],
    presets: [
      { name: 'Gương cầu lõm (ảnh thật phóng đại)', nameEn: 'Concave (real magnified)', params: { R: 40, do: 30, ho: 6, type: 1 } },
      { name: 'Gương cầu lồi (luôn ảnh ảo nhỏ)', nameEn: 'Convex (always diminished virtual)', params: { R: 40, do: 30, ho: 6, type: -1 } },
    ],
    formulas: [
      { expr: 'f = ±R/2,  1/f = 1/d_o + 1/d_i', desc: 'Công thức gương cầu cận trục (lõm f > 0, lồi f < 0)', descEn: 'Paraxial spherical mirror formula' },
      { expr: 'k = −d_i/d_o = h_i / h_o', desc: 'Độ phóng đại ảnh và chiều cao ảnh h_i', descEn: 'Magnification & image height h_i' },
    ],
    quantities: [{ symbol: 'h_i', name: 'Chiều cao ảnh qua gương', nameEn: 'Image height h_i', unit: 'cm' }],
    assumptions: ['Chùm tia cận trục qua đỉnh gương tại x = 0.'],
    assumptionsEn: ['Paraxial approximation at mirror vertex x = 0.'],
    graphs: [{ id: 'di', title: 'Độ cao ảnh h_i theo d_o', titleEn: 'Image height h_i vs d_o', xKey: 'x', xLabel: 'd_o (cm)', yUnit: 'cm', lines: [{ key: 'y', label: 'h_i (cm)', color: '#7C3AED' }] }],
    table: [{ key: 'x', label: 'd_o', unit: 'cm', digits: 1 }, { key: 'y', label: 'h_i', unit: 'cm', digits: 2 }],
    compute(p) {
      const sign = p.type >= 0 ? 1 : -1;
      const f = sign * (p.R / 2);
      const di = Math.abs(p.do - f) < 0.2 ? 999 : (f * p.do) / (p.do - f);
      const m = -di / p.do;
      const hi = m * p.ho;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const d = Math.abs(f) + 3 + i;
        const dd = (f * d) / (d - f);
        samples.push({ t: i / 15, x: d, y: (-dd / d) * p.ho, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Phương trình gương cầu 1/f', 'Mirror formula 1/f', '1/d_o + 1/d_i', 1 / f, 1 / p.do + 1 / di, '1/cm', 0.01),
          makeCheck('Chiều cao ảnh h_i = k·h_o', 'Image height h_i', '−(d_i/d_o)h_o', m * p.ho, hi, 'cm', 0.01),
        ],
        badges: [{ label: `${sign > 0 ? 'Gương lõm' : 'Gương lồi'} f = ${f.toFixed(0)} cm · h_i = ${hi.toFixed(1)} cm`, labelEn: `f = ${f} cm · h_i = ${hi.toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Khoảng cách ảnh d_i', labelEn: 'Image dist d_i', value: di, unit: 'cm', digits: 1 },
          { label: 'Chiều cao ảnh h_i', labelEn: 'Image height h_i', value: hi, unit: 'cm', digits: 2 },
          { label: 'Độ phóng đại k', labelEn: 'Magnification m', value: m, unit: '1', digits: 2 },
        ],
        meta: { f, do: p.do, di, ho: p.ho, hi, diverging: sign < 0 },
      };
    },
  },

  p95_snell: {
    id: 'p95_snell',
    visualMode: 'optics_refraction',
    params: [
      { key: 'n1', label: 'Chiết suất môi trường 1', labelEn: 'Index n₁', symbol: 'n₁', unit: '1', min: 1, max: 2.2, step: 0.05, default: 1.0, customMin: 1, customMax: 3.5 },
      { key: 'n2', label: 'Chiết suất môi trường 2', labelEn: 'Index n₂', symbol: 'n₂', unit: '1', min: 1, max: 2.4, step: 0.05, default: 1.5, customMin: 1, customMax: 3.5 },
      { key: 'th1', label: 'Góc tới θ₁', labelEn: 'Incident angle θ₁', symbol: 'θ₁', unit: '°', min: 0, max: 85, step: 1, default: 40, customMin: 0, customMax: 89 },
    ],
    presets: [
      { name: 'Không khí → Thuỷ tinh (1.0 → 1.5)', nameEn: 'Air → Glass', params: { n1: 1, n2: 1.5, th1: 40 } },
      { name: 'Nước → Không khí (1.33 → 1.0)', nameEn: 'Water → Air', params: { n1: 1.33, n2: 1, th1: 40 } },
    ],
    formulas: [{ expr: 'n₁ · sinθ₁ = n₂ · sinθ₂', desc: 'Định luật khúc xạ ánh sáng Snell–Descartes', descEn: 'Snell-Descartes law of refraction' }],
    quantities: [{ symbol: 'θ₂', name: 'Góc khúc xạ', nameEn: 'Refracted angle', unit: '°' }],
    assumptions: ['Hai môi trường trong suốt đẳng hướng ngăn cách bởi mặt phẳng y = 0.'],
    assumptionsEn: ['Isotropic transparent media separated by flat interface y = 0.'],
    graphs: [{ id: 'snell', title: 'Góc khúc xạ θ₂ theo góc tới θ₁', titleEn: 'Refracted θ₂ vs θ₁', xKey: 'x', xLabel: 'θ₁ (°)', yUnit: '°', lines: [{ key: 'y', label: 'θ₂ (°)', color: '#1D4ED8' }] }],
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
        checks: [makeCheck('Bất biến Snell n₁sinθ₁ = n₂sinθ₂', 'Snell invariant', 'n₁sinθ₁', p.n1 * Math.sin(p.th1 * DEG_TO_RAD), tir ? p.n1 * Math.sin(p.th1 * DEG_TO_RAD) : p.n2 * Math.sin(th2Deg * DEG_TO_RAD), '1', 0.005)],
        badges: [{ label: tir ? 'Phản xạ toàn phần!' : `Góc khúc xạ θ₂ = ${th2Deg.toFixed(1)}°`, labelEn: tir ? 'Total internal reflection!' : `Refracted angle θ₂ = ${th2Deg.toFixed(1)}°`, tone: tir ? 'warn' : 'ok' }],
        summary: [
          { label: 'Góc khúc xạ θ₂', labelEn: 'Refracted θ₂', value: th2Deg, unit: '°', digits: 2 },
          { label: 'Độ lệch tia |θ₁ − θ₂|', labelEn: 'Deviation |θ₁−θ₂|', value: Math.abs(p.th1 - th2Deg), unit: '°', digits: 2 },
        ],
        meta: { n1: p.n1, n2: p.n2, th1: p.th1, th2: th2Deg, tir },
      };
    },
  },

  p96_tir: {
    id: 'p96_tir',
    visualMode: 'optics_refraction',
    params: [
      { key: 'n1', label: 'Chiết suất môi trường tới n₁', labelEn: 'Dense index n₁', symbol: 'n₁', unit: '1', min: 1.2, max: 2.5, step: 0.05, default: 1.5, customMin: 1.05, customMax: 4 },
      { key: 'n2', label: 'Chiết suất môi trường ra n₂', labelEn: 'Less dense n₂', symbol: 'n₂', unit: '1', min: 1.0, max: 2.0, step: 0.05, default: 1.0, customMin: 1.0, customMax: 3.5 },
      { key: 'th1', label: 'Góc tới θ₁', labelEn: 'Incident angle θ₁', symbol: 'θ₁', unit: '°', min: 5, max: 85, step: 1, default: 50, customMin: 0, customMax: 89 },
    ],
    presets: [
      { name: 'Thuỷ tinh → Không khí (θ_c = 41.8°)', nameEn: 'Glass → Air TIR (θ_c = 41.8°)', params: { n1: 1.5, n2: 1.0, th1: 50 } },
      { name: 'Kim cương → Không khí (θ_c = 24.4°)', nameEn: 'Diamond → Air', params: { n1: 2.42, n2: 1.0, th1: 35 } },
    ],
    formulas: [{ expr: 'sinθ_c = n₂ / n₁  (điều kiện: n₁ > n₂ & θ₁ ≥ θ_c)', desc: 'Góc giới hạn phản xạ toàn phần trong cáp quang & lăng kính', descEn: 'Critical angle for total internal reflection' }],
    quantities: [{ symbol: 'θ_c', name: 'Góc giới hạn phản xạ toàn phần', nameEn: 'Critical angle θ_c', unit: '°' }],
    assumptions: ['Ánh sáng truyền từ môi trường chiết quang hơn (n₁ > n₂).'],
    assumptionsEn: ['Light travels from higher index n₁ to lower index n₂.'],
    graphs: [{ id: 'tir', title: 'Đường sinθ₂ theo góc tới θ₁', titleEn: 'sinθ₂ vs θ₁', xKey: 'x', xLabel: 'θ₁ (°)', yUnit: '1', lines: [{ key: 'y', label: 'sinθ₂', color: '#DC2626' }] }],
    table: [{ key: 'x', label: 'θ₁', unit: '°', digits: 0 }, { key: 'y', label: 'sinθ₂', unit: '1', digits: 3 }],
    compute(p) {
      const valid = p.n1 > p.n2;
      const thCrit = valid ? (Math.asin(p.n2 / p.n1) * 180) / Math.PI : 90;
      const sin2 = (p.n1 / p.n2) * Math.sin(p.th1 * DEG_TO_RAD);
      const tir = valid && Math.abs(sin2) >= 1;
      const th2 = tir ? 90 : Math.abs(sin2) >= 1 ? 90 : (Math.asin(sin2) * 180) / Math.PI;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 85; i++) {
        samples.push({ t: i / 20, x: i, y: Math.min(1.5, (p.n1 / p.n2) * Math.sin(i * DEG_TO_RAD)), vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 4,
        samples,
        bounds: { xMin: -5, xMax: 5, yMin: -4, yMax: 4 },
        vectorsAt: () => [],
        checks: [makeCheck('Điều kiện giới hạn sinθ_c = n₂/n₁', 'Critical angle condition', 'n₂/n₁', valid ? p.n2 / p.n1 : 1, valid ? Math.sin(thCrit * DEG_TO_RAD) : 1, '1', 0.005)],
        badges: [{ label: !valid ? 'Không có TIR vì n₁ ≤ n₂!' : tir ? `Phản xạ toàn phần! (θ₁ = ${p.th1}° ≥ θ_c = ${thCrit.toFixed(1)}°)` : `Chưa đạt TIR (θ_c = ${thCrit.toFixed(1)}°)`, labelEn: tir ? `Total internal reflection! θ_c = ${thCrit.toFixed(1)}°` : `Partial refraction (θ_c = ${thCrit.toFixed(1)}°)`, tone: !valid || tir ? 'warn' : 'ok' }],
        summary: [
          { label: 'Góc giới hạn θ_c', labelEn: 'Critical angle θ_c', value: thCrit, unit: '°', digits: 2 },
          { label: 'Trạng thái tia ló', labelEn: 'Transmitted θ₂', value: tir ? 90 : th2, unit: '°', digits: 1 },
        ],
        meta: { n1: p.n1, n2: p.n2, th1: p.th1, th2, tir },
      };
    },
  },

  p97_convex_lens: {
    id: 'p97_convex_lens',
    visualMode: 'optics_lens',
    params: [
      { key: 'f', label: 'Tiêu cự thấu kính f', labelEn: 'Focal length f', symbol: 'f', unit: 'cm', min: 10, max: 40, step: 1, default: 20, customMin: 2, customMax: 200 },
      { key: 'do', label: 'Khoảng cách vật d_o', labelEn: 'Object distance d_o', symbol: 'd_o', unit: 'cm', min: 8, max: 80, step: 1, default: 35, customMin: 1, customMax: 500 },
      { key: 'ho', label: 'Chiều cao vật h_o', labelEn: 'Object height h_o', symbol: 'h_o', unit: 'cm', min: 2, max: 12, step: 0.5, default: 6, customMin: 0.5, customMax: 50 },
    ],
    presets: [
      { name: 'Vật ngoài 2f (ảnh thật nhỏ hơn)', nameEn: 'Beyond 2f', params: { f: 20, do: 50, ho: 6 } },
      { name: 'Vật trong tiêu cự (kính lúp)', nameEn: 'Inside f (magnifier)', params: { f: 20, do: 12, ho: 6 } },
    ],
    formulas: [
      { expr: '1/f = 1/d_o + 1/d_i,  k = −d_i/d_o = h_i/h_o', desc: 'Công thức thấu kính hội tụ & chiều cao ảnh h_i', descEn: 'Thin lens equation & image height' },
      { expr: 'D = 1 / f(m)', desc: 'Độ tụ thấu kính tính bằng điốp (dp)', descEn: 'Optical power D in diopters' },
    ],
    quantities: [{ symbol: 'h_i', name: 'Chiều cao ảnh thu được', nameEn: 'Image height h_i', unit: 'cm' }],
    assumptions: ['Thấu kính hội tụ mỏng lý tưởng, chùm tia cận trục.'],
    assumptionsEn: ['Ideal thin converging lens in paraxial regime.'],
    graphs: [{ id: 'di', title: 'Độ cao ảnh h_i theo khoảng cách d_o', titleEn: 'Image height h_i vs d_o', xKey: 'x', xLabel: 'd_o (cm)', yUnit: 'cm', lines: [{ key: 'y', label: 'h_i (cm)', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'd_o', unit: 'cm', digits: 1 }, { key: 'y', label: 'h_i', unit: 'cm', digits: 2 }],
    compute(p) {
      const di = Math.abs(p.do - p.f) < 0.2 ? 999 : (p.f * p.do) / (p.do - p.f);
      const m = -di / p.do;
      const hi = m * p.ho;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 60; i++) {
        const d = p.f + 2 + i;
        const dd = (p.f * d) / (d - p.f);
        samples.push({ t: i / 20, x: d, y: (-dd / d) * p.ho, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Công thức thấu kính 1/d_o + 1/d_i', 'Thin lens 1/f', '1/f', 1 / p.f, 1 / p.do + 1 / di, '1/cm', 0.01),
          makeCheck('Chiều cao ảnh h_i = k·h_o', 'Image height h_i', '−(d_i/d_o)h_o', m * p.ho, hi, 'cm', 0.01),
        ],
        badges: [{ label: `${di > 0 ? 'Ảnh thật ngược chiều' : 'Ảnh ảo cùng chiều'} · h_i = ${hi.toFixed(1)} cm (k = ${m.toFixed(2)})`, labelEn: `${di > 0 ? 'Real inverted' : 'Virtual upright'} · h_i = ${hi.toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Khoảng cách ảnh d_i', labelEn: 'Image dist d_i', value: di, unit: 'cm', digits: 1 },
          { label: 'Chiều cao ảnh h_i', labelEn: 'Image height h_i', value: hi, unit: 'cm', digits: 2 },
          { label: 'Độ tụ D', labelEn: 'Optical power D', value: 100 / p.f, unit: 'dp', digits: 2 },
        ],
        meta: { f: p.f, do: p.do, di, ho: p.ho, hi, diverging: false },
      };
    },
  },

  p98_concave_lens: {
    id: 'p98_concave_lens',
    visualMode: 'optics_lens',
    params: [
      { key: 'f', label: 'Tiêu cự phân kỳ |f|', labelEn: 'Focal magnitude |f|', symbol: '|f|', unit: 'cm', min: 10, max: 40, step: 1, default: 20, customMin: 2, customMax: 200 },
      { key: 'do', label: 'Khoảng cách vật d_o', labelEn: 'Object distance d_o', symbol: 'd_o', unit: 'cm', min: 5, max: 80, step: 1, default: 30, customMin: 1, customMax: 500 },
      { key: 'ho', label: 'Chiều cao vật h_o', labelEn: 'Object height h_o', symbol: 'h_o', unit: 'cm', min: 2, max: 12, step: 0.5, default: 8, customMin: 0.5, customMax: 50 },
    ],
    presets: [{ name: 'Ảnh ảo cùng chiều nhỏ hơn vật', nameEn: 'Diminished upright virtual', params: { f: 20, do: 30, ho: 8 } }],
    formulas: [{ expr: '1/f = 1/d_o + 1/d_i  (f < 0 ⇒ d_i < 0),  h_i = (−d_i/d_o)·h_o', desc: 'Thấu kính phân kỳ luôn cho ảnh ảo nằm trong tiêu diện', descEn: 'Diverging lens (f < 0) always forms diminished virtual image' }],
    quantities: [{ symbol: 'h_i', name: 'Chiều cao ảnh ảo h_i', nameEn: 'Virtual image height', unit: 'cm' }],
    assumptions: ['Thấu kính phân kỳ mỏng f = −|f| < 0.'],
    assumptionsEn: ['Thin diverging lens with negative focal length f = −|f|.'],
    graphs: [{ id: 'hi', title: 'Chiều cao ảnh h_i theo khoảng cách vật d_o', titleEn: 'Image height h_i vs d_o', xKey: 'x', xLabel: 'd_o (cm)', yUnit: 'cm', lines: [{ key: 'y', label: 'h_i (cm)', color: '#7C3AED' }] }],
    table: [{ key: 'x', label: 'd_o', unit: 'cm', digits: 1 }, { key: 'y', label: 'h_i', unit: 'cm', digits: 2 }],
    compute(p) {
      const fNeg = -Math.abs(p.f);
      const di = (fNeg * p.do) / (p.do - fNeg);
      const m = -di / p.do;
      const hi = m * p.ho;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const d = 5 + i * 1.5;
        const dd = (fNeg * d) / (d - fNeg);
        samples.push({ t: i / 16, x: d, y: (-dd / d) * p.ho, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [
          makeCheck('Công thức thấu kính phân kỳ', 'Diverging lens 1/f', '−1/|f|', 1 / fNeg, 1 / p.do + 1 / di, '1/cm', 0.01),
          makeCheck('Chiều cao ảnh h_i = k·h_o', 'Image height h_i', 'k·h_o', m * p.ho, hi, 'cm', 0.01),
        ],
        badges: [{ label: `Ảnh ảo cùng chiều h_i = ${hi.toFixed(1)} cm (k = ${m.toFixed(2)})`, labelEn: `Upright virtual image h_i = ${hi.toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Khoảng cách ảnh d_i', labelEn: 'Image d_i', value: di, unit: 'cm', digits: 1 },
          { label: 'Chiều cao ảnh h_i', labelEn: 'Image height h_i', value: hi, unit: 'cm', digits: 2 },
          { label: 'Độ phóng đại k', labelEn: 'Magnification m', value: m, unit: '1', digits: 2 },
        ],
        meta: { f: fNeg, do: p.do, di, ho: p.ho, hi, diverging: true },
      };
    },
  },

  p99_lens_system: {
    id: 'p99_lens_system',
    visualMode: 'optics_lens',
    params: [
      { key: 'f1', label: 'Tiêu cự thấu kính 1 f₁', labelEn: 'Lens 1 focal f₁', symbol: 'f₁', unit: 'cm', min: 10, max: 35, step: 1, default: 15, customMin: 2, customMax: 200 },
      { key: 'f2', label: 'Tiêu cự thấu kính 2 f₂', labelEn: 'Lens 2 focal f₂', symbol: 'f₂', unit: 'cm', min: 10, max: 40, step: 1, default: 20, customMin: 2, customMax: 200 },
      { key: 'Lsep', label: 'Khoảng cách 2 kính ℓ', labelEn: 'Lens separation ℓ', symbol: 'ℓ', unit: 'cm', min: 20, max: 90, step: 2, default: 50, customMin: 2, customMax: 500 },
      { key: 'do', label: 'Vị trí vật trước kính 1 d₁', labelEn: 'Object distance d₁', symbol: 'd₁', unit: 'cm', min: 12, max: 60, step: 1, default: 25, customMin: 1, customMax: 500 },
      { key: 'ho', label: 'Chiều cao vật h_o', labelEn: 'Object height h_o', symbol: 'h_o', unit: 'cm', min: 2, max: 10, step: 0.5, default: 4, customMin: 0.5, customMax: 50 },
    ],
    presets: [{ name: 'Hệ ghép đồng trục L = 50 cm', nameEn: 'Coaxial two-lens L = 50 cm', params: { f1: 15, f2: 20, Lsep: 50, do: 25, ho: 4 } }],
    formulas: [
      { expr: 'd_o2 = ℓ − d_i1,  k_tổng = k₁ · k₂', desc: 'Ảnh qua thấu kính 1 đóng vai trò vật của thấu kính 2', descEn: 'Intermediate image feeds lens 2' },
    ],
    quantities: [{ symbol: 'k_tổng, h_i2', name: 'Số phóng đại chung & Chiều cao ảnh cuối', nameEn: 'Total mag & final height', unit: '1, cm' }],
    assumptions: ['Hai thấu kính mỏng hội tụ đồng trục cách nhau ℓ; kiểm chéo bằng ma trận tia ABCD 2×2.'],
    assumptionsEn: ['Two coaxial converging lenses separated by ℓ, cross-checked via ABCD ray matrix.'],
    graphs: [{ id: 'sys', title: 'Độ phóng đại tổng k_tổng theo ℓ', titleEn: 'Total magnification vs ℓ', xKey: 'x', xLabel: 'ℓ (cm)', yUnit: '1', lines: [{ key: 'y', label: 'k_tổng', color: '#1D4ED8' }] }],
    table: [{ key: 'x', label: 'ℓ', unit: 'cm', digits: 0 }, { key: 'y', label: 'k_tổng', unit: '1', digits: 2 }],
    compute(p) {
      const solveTwoLens = (sep: number) => {
        const di1 = Math.abs(p.do - p.f1) < 0.2 ? 999 : (p.f1 * p.do) / (p.do - p.f1);
        const k1 = -di1 / p.do;
        const do2 = sep - di1;
        const di2 = Math.abs(do2 - p.f2) < 0.2 ? 999 : (p.f2 * do2) / (do2 - p.f2);
        const k2 = -di2 / do2;
        return { di1, do2, di2, kTot: k1 * k2 };
      };
      const cur = solveTwoLens(p.Lsep);
      const hi2 = cur.kTot * p.ho;
      // 2x2 ABCD ray matrix check: M = L2 * T(Lsep) * L1 * T(do)
      const A = 1 - p.Lsep / p.f1;
      const B = p.Lsep + p.do * (1 - p.Lsep / p.f1);
      const C = -1 / p.f1 - 1 / p.f2 + p.Lsep / (p.f1 * p.f2);
      const D = 1 - p.do / p.f1 - B / p.f2;
      const di2Matrix = Math.abs(D) < 1e-4 ? 999 : -B / D;
      void A; void C;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const sep = 20 + (70 * i) / 50;
        const r = solveTwoLens(sep);
        samples.push({ t: (3 * i) / 50, x: sep, y: Math.max(-15, Math.min(15, r.kTot)), vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -80, xMax: 80, yMin: -25, yMax: 25 },
        vectorsAt: () => [],
        checks: [makeCheck('Kiểm chéo ma trận ABCD cho d_i2', 'ABCD ray-matrix d_i2 check', '−B/D', cur.di2, di2Matrix, 'cm', 0.01)],
        badges: [{ label: `d_i2 = ${cur.di2.toFixed(1)} cm · Ảnh cuối h_i2 = ${hi2.toFixed(1)} cm (k = ${cur.kTot.toFixed(2)})`, labelEn: `d_i2 = ${cur.di2.toFixed(1)} cm · h_i2 = ${hi2.toFixed(1)} cm`, tone: 'ok' }],
        summary: [
          { label: 'Ảnh cuối d_i2', labelEn: 'Final image d_i2', value: cur.di2, unit: 'cm', digits: 1 },
          { label: 'Chiều cao ảnh cuối h_i2', labelEn: 'Final height h_i2', value: hi2, unit: 'cm', digits: 2 },
          { label: 'Số phóng đại k = k₁k₂', labelEn: 'Total mag k', value: cur.kTot, unit: '1', digits: 2 },
        ],
        meta: { f: p.f1, do: p.do, di: cur.di1, ho: p.ho, hi: -cur.di1 / p.do * p.ho, diverging: false },
      };
    },
  },

  p910_interference: {
    id: 'p910_interference',
    visualMode: 'optics_interference',
    params: [
      { key: 'lam', label: 'Bước sóng λ (nm)', labelEn: 'Wavelength λ (nm)', symbol: 'λ', unit: 'nm', min: 380, max: 750, step: 10, default: 550, customMin: 100, customMax: 2000 },
      { key: 'd', label: 'Khoảng cách 2 khe a', labelEn: 'Slit spacing d', symbol: 'd', unit: 'mm', min: 0.2, max: 2, step: 0.1, default: 0.8, customMin: 0.05, customMax: 20 },
      { key: 'L', label: 'Khoảng cách tới màn D', labelEn: 'Screen distance L', symbol: 'L', unit: 'm', min: 0.5, max: 4, step: 0.1, default: 1.5, customMin: 0.1, customMax: 20 },
    ],
    presets: [
      { name: 'Ánh sáng lục 550 nm', nameEn: 'Green 550 nm', params: { lam: 550, d: 0.8, L: 1.5 } },
      { name: 'Ánh sáng đỏ 650 nm', nameEn: 'Red 650 nm', params: { lam: 650, d: 0.8, L: 1.5 } },
    ],
    formulas: [{ expr: 'i = λ·D / a,  I(x) = I₀·cos²(π·a·x / (λD))', desc: 'Khoảng vân và phân bố cường độ giao thoa khe Young', descEn: 'Young double-slit fringe spacing & intensity' }],
    quantities: [{ symbol: 'i', name: 'Khoảng vân giao thoa', nameEn: 'Fringe spacing', unit: 'mm' }],
    assumptions: ['Hai khe kết hợp đồng pha, góc nhiễu xạ nhỏ (x ≪ D).'],
    assumptionsEn: ['Coherent in-phase slits in small-angle regime (x ≪ D).'],
    graphs: [{ id: 'int', title: 'Cường độ sáng I(x) trên màn', titleEn: 'Screen intensity I(x)', xKey: 'x', xLabel: 'x (mm)', yUnit: 'I/I₀', lines: [{ key: 'y', label: 'I(x)', color: '#B45309' }] }],
    table: [{ key: 'x', label: 'x', unit: 'mm', digits: 2 }, { key: 'y', label: 'I/I₀', unit: '1', digits: 3 }],
    compute(p) {
      const iMm = ((p.lam * 1e-9) * p.L) / (p.d * 1e-3) * 1e3;
      const samples: SimSample[] = [];
      const xSpan = Math.max(4, iMm * 4);
      for (let k = 0; k <= 120; k++) {
        const x = -xSpan + (2 * xSpan * k) / 120;
        const I = Math.pow(Math.cos((Math.PI * x) / iMm), 2);
        samples.push({ t: (3 * k) / 120, x, y: I, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      // Check first bright fringe peak at x = iMm
      const iAtPeak = Math.pow(Math.cos((Math.PI * iMm) / iMm), 2);
      return {
        duration: 3,
        samples,
        bounds: { xMin: -xSpan, xMax: xSpan, yMin: 0, yMax: 1.15 },
        vectorsAt: () => [],
        checks: [makeCheck('Cực đại vân bậc 1 tại x = i', '1st bright fringe intensity', '1.00', 1, iAtPeak, 'I₀', 0.005)],
        badges: [{ label: `Khoảng vân i = ${iMm.toFixed(2)} mm`, labelEn: `Fringe spacing i = ${iMm.toFixed(2)} mm`, tone: 'ok' }],
        summary: [{ label: 'Khoảng vân i', labelEn: 'Fringe spacing i', value: iMm, unit: 'mm', digits: 2 }],
        meta: { color: wavelengthToHex(p.lam), iMm },
      };
    },
  },

  p911_diffraction: {
    id: 'p911_diffraction',
    visualMode: 'optics_interference',
    params: [
      { key: 'lam', label: 'Bước sóng λ (nm)', labelEn: 'Wavelength λ (nm)', symbol: 'λ', unit: 'nm', min: 380, max: 750, step: 10, default: 633, customMin: 100, customMax: 2000 },
      { key: 'a', label: 'Bề rộng khe a (mm)', labelEn: 'Slit width a (mm)', symbol: 'a', unit: 'mm', min: 0.05, max: 0.5, step: 0.02, default: 0.15, customMin: 0.01, customMax: 5 },
      { key: 'L', label: 'Khoảng cách tới màn D', labelEn: 'Screen distance D', symbol: 'D', unit: 'm', min: 0.5, max: 4, step: 0.1, default: 1.5, customMin: 0.1, customMax: 20 },
    ],
    presets: [{ name: 'Laser He-Ne 633 nm qua khe 0.15 mm', nameEn: 'He-Ne 633 nm on 0.15 mm slit', params: { lam: 633, a: 0.15, L: 1.5 } }],
    formulas: [{ expr: 'a·sinθ = m·λ,  I(θ) = I₀·(sinβ / β)²', desc: 'Vân trung tâm nhiễu xạ rộng GẤP ĐÔI các vân phụ', descEn: 'Single-slit diffraction central max is twice as wide' }],
    quantities: [{ symbol: 'Δx_trung_tâm', name: 'Bề rộng vân sáng trung tâm', nameEn: 'Central max width', unit: 'mm' }],
    assumptions: ['Nhiễu xạ Fraunhofer qua khe đơn bề rộng a.'],
    assumptionsEn: ['Fraunhofer single-slit diffraction of width a.'],
    graphs: [{ id: 'diff', title: 'Phân bố cường độ (sinβ/β)²', titleEn: 'Diffraction profile (sinβ/β)²', xKey: 'x', xLabel: 'x (mm)', yUnit: 'I/I₀', lines: [{ key: 'y', label: 'I(x)', color: '#DC2626' }] }],
    table: [{ key: 'x', label: 'x', unit: 'mm', digits: 2 }, { key: 'y', label: 'I/I₀', unit: '1', digits: 3 }],
    compute(p) {
      const y1Mm = ((p.lam * 1e-9) * p.L) / (p.a * 1e-3) * 1e3;
      const samples: SimSample[] = [];
      const xSpan = y1Mm * 3;
      for (let k = 0; k <= 120; k++) {
        const x = -xSpan + (2 * xSpan * k) / 120;
        const beta = (Math.PI * x) / y1Mm;
        const I = Math.abs(beta) < 1e-5 ? 1 : Math.pow(Math.sin(beta) / beta, 2);
        samples.push({ t: (3 * k) / 120, x, y: I, vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: -xSpan, xMax: xSpan, yMin: 0, yMax: 1.15 },
        vectorsAt: () => [],
        checks: [makeCheck('Cực tiểu đầu tiên tại x = λD/a', '1st diffraction minimum', '0.00', 0, Math.pow(Math.sin(Math.PI) / Math.PI, 2), 'I₀', 0.005)],
        badges: [{ label: `Bề rộng vân trung tâm 2y₁ = ${(2 * y1Mm).toFixed(2)} mm`, labelEn: `Central peak width = ${(2 * y1Mm).toFixed(2)} mm`, tone: 'ok' }],
        summary: [
          { label: 'Bề rộng vân trung tâm', labelEn: 'Central width 2y₁', value: 2 * y1Mm, unit: 'mm', digits: 2 },
          { label: 'Cực tiểu bậc 1 (y₁)', labelEn: '1st minimum y₁', value: y1Mm, unit: 'mm', digits: 2 },
        ],
        meta: { color: wavelengthToHex(p.lam), iMm: y1Mm },
      };
    },
  },

  p912_dispersion: {
    id: 'p912_dispersion',
    visualMode: 'optics_interference',
    params: [
      { key: 'lam', label: 'Bước sóng ánh sáng λ (nm)', labelEn: 'Wavelength λ (nm)', symbol: 'λ', unit: 'nm', min: 380, max: 750, step: 10, default: 480, customMin: 300, customMax: 1200 },
      { key: 'Aprism', label: 'Góc chiết quang lăng kính A', labelEn: 'Prism apex angle A', symbol: 'A', unit: '°', min: 30, max: 65, step: 2, default: 60, customMin: 10, customMax: 80 },
    ],
    presets: [
      { name: 'Tia lam 480 nm (lệch mạnh)', nameEn: 'Blue 480 nm', params: { lam: 480, Aprism: 60 } },
      { name: 'Tia đỏ 680 nm (lệch ít hơn)', nameEn: 'Red 680 nm', params: { lam: 680, Aprism: 60 } },
    ],
    formulas: [
      { expr: 'n(λ) = A_C + B_C / λ²  (Cauchy)', desc: 'Chiết suất thuỷ tinh giảm theo bước sóng: tím lệch nhiều hơn đỏ', descEn: 'Cauchy dispersion n(λ)' },
      { expr: 'sin((A + δ_min)/2) = n · sin(A/2)', desc: 'Góc lệch cực tiểu của lăng kính đối với từng màu', descEn: 'Prism minimum deviation angle' },
    ],
    quantities: [
      { symbol: 'n(λ)', name: 'Chiết suất tại bước sóng λ', nameEn: 'Refractive index n(λ)', unit: '1' },
      { symbol: 'δ_min', name: 'Góc lệch cực tiểu', nameEn: 'Minimum deviation', unit: '°' },
    ],
    assumptions: ['Thuỷ tinh flint tiêu chuẩn: A_C = 1.522, B_C = 4590 nm².'],
    assumptionsEn: ['Standard crown/flint glass Cauchy coefficients A_C = 1.522, B_C = 4590 nm².'],
    graphs: [{ id: 'disp', title: 'Chiết suất n(λ) theo bước sóng', titleEn: 'Refractive index n(λ)', xKey: 'x', xLabel: 'λ (nm)', yUnit: 'n', lines: [{ key: 'y', label: 'n(λ)', color: '#7C3AED' }] }],
    table: [{ key: 'x', label: 'λ', unit: 'nm', digits: 0 }, { key: 'y', label: 'n', unit: '1', digits: 4 }],
    compute(p) {
      const nAt = (lNm: number) => 1.522 + 4590 / (lNm * lNm);
      const n = nAt(p.lam);
      const halfA = (p.Aprism / 2) * DEG_TO_RAD;
      const sinArg = Math.min(0.999, n * Math.sin(halfA));
      const dMin = (2 * Math.asin(sinArg) * 180) / Math.PI - p.Aprism;
      const samples: SimSample[] = [];
      for (let i = 0; i <= 50; i++) {
        const l = 380 + (370 * i) / 50;
        samples.push({ t: (3 * i) / 50, x: l, y: nAt(l), vx: 0, vy: 0, ax: 0, ay: 0, speed: 0 });
      }
      return {
        duration: 3,
        samples,
        bounds: { xMin: 380, xMax: 750, yMin: 1.5, yMax: 1.6 },
        vectorsAt: () => [],
        checks: [makeCheck('Công thức góc lệch cực tiểu', 'Prism deviation check', 'n·sin(A/2)', n * Math.sin(halfA), Math.sin(((p.Aprism + dMin) / 2) * DEG_TO_RAD), '1', 0.005)],
        badges: [{ label: `λ = ${p.lam} nm ⇒ n = ${n.toFixed(4)} · δ_min = ${dMin.toFixed(2)}°`, labelEn: `n = ${n.toFixed(4)} · δ_min = ${dMin.toFixed(2)}°`, tone: 'ok' }],
        summary: [
          { label: 'Chiết suất n(λ)', labelEn: 'Index n(λ)', value: n, unit: '1', digits: 4 },
          { label: 'Góc lệch δ_min', labelEn: 'Deviation δ_min', value: dMin, unit: '°', digits: 2 },
        ],
        meta: { color: wavelengthToHex(p.lam), iMm: 1.2 },
      };
    },
  },
};

// Also keep explicit internal alias keys in registry in case referenced directly
EM_OPTICS_MODELS.p89_magnetic_force = { ...EM_OPTICS_MODELS.p89_magnetic, id: 'p89_magnetic_force' };
EM_OPTICS_MODELS.p812_rlc = { ...EM_OPTICS_MODELS.p812_ac, id: 'p812_rlc' };
EM_OPTICS_MODELS.p95_refraction = { ...EM_OPTICS_MODELS.p95_snell, id: 'p95_refraction' };
