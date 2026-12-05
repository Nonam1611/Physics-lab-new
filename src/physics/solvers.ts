import type { CheckItem, SimSample } from './types.ts';

export const DEG_TO_RAD = Math.PI / 180;

export function rk4Step(
  t: number,
  state: number[],
  dt: number,
  deriv: (t: number, y: number[]) => number[]
): number[] {
  const k1 = deriv(t, state);
  const s2 = state.map((v, i) => v + 0.5 * dt * k1[i]);
  const k2 = deriv(t + 0.5 * dt, s2);
  const s3 = state.map((v, i) => v + 0.5 * dt * k2[i]);
  const k3 = deriv(t + 0.5 * dt, s3);
  const s4 = state.map((v, i) => v + dt * k3[i]);
  const k4 = deriv(t + dt, s4);
  return state.map(
    (v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
  );
}

export function integrateRK4(
  t0: number,
  t1: number,
  y0: number[],
  deriv: (t: number, y: number[]) => number[],
  steps = 160
): { t: number; y: number[] }[] {
  const n = Math.max(20, steps);
  const dt = (t1 - t0) / n;
  let t = t0;
  let y = y0.slice();
  const out: { t: number; y: number[] }[] = [{ t, y: y.slice() }];
  for (let i = 0; i < n; i++) {
    y = rk4Step(t, y, dt, deriv);
    t += dt;
    out.push({ t, y: y.slice() });
  }
  return out;
}

export function makeCheck(
  label: string,
  labelEn: string,
  formula: string,
  analytic: number,
  numeric: number,
  unit: string,
  tol = 0.02
): CheckItem {
  const denom = Math.max(1e-9, Math.abs(analytic));
  const diff = Math.abs(analytic - numeric);
  const relError = Math.abs(analytic) < 1e-9 ? diff : diff / denom;
  return {
    label,
    labelEn,
    formula,
    analytic,
    numeric,
    unit,
    tol,
    relError,
    passed: Number.isFinite(analytic) && Number.isFinite(numeric) && relError <= tol,
  };
}

export function computeBounds(samples: SimSample[], padFrac = 0.14) {
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  for (const s of samples) {
    if (Number.isFinite(s.x)) {
      if (s.x < xMin) xMin = s.x;
      if (s.x > xMax) xMax = s.x;
    }
    if (Number.isFinite(s.y)) {
      if (s.y < yMin) yMin = s.y;
      if (s.y > yMax) yMax = s.y;
    }
    if (s.x2 !== undefined && Number.isFinite(s.x2)) {
      if (s.x2 < xMin) xMin = s.x2;
      if (s.x2 > xMax) xMax = s.x2;
    }
    if (s.y2 !== undefined && Number.isFinite(s.y2)) {
      if (s.y2 < yMin) yMin = s.y2;
      if (s.y2 > yMax) yMax = s.y2;
    }
    if (s.x3 !== undefined && Number.isFinite(s.x3)) {
      if (s.x3 < xMin) xMin = s.x3;
      if (s.x3 > xMax) xMax = s.x3;
    }
    if (s.y3 !== undefined && Number.isFinite(s.y3)) {
      if (s.y3 < yMin) yMin = s.y3;
      if (s.y3 > yMax) yMax = s.y3;
    }
  }

  if (!Number.isFinite(xMin)) {
    xMin = -5;
    xMax = 5;
  }
  if (!Number.isFinite(yMin)) {
    yMin = -5;
    yMax = 5;
  }

  const dx = Math.max(1, xMax - xMin);
  const dy = Math.max(1, yMax - yMin);
  return {
    xMin: xMin - dx * padFrac,
    xMax: xMax + dx * padFrac,
    yMin: yMin - dy * padFrac,
    yMax: yMax + dy * padFrac,
  };
}

export function getSampleValue(s: SimSample, key: string): number {
  switch (key) {
    case 't':
      return s.t;
    case 'x':
      return s.x;
    case 'y':
      return s.y;
    case 'vx':
      return s.vx;
    case 'vy':
      return s.vy;
    case 'ax':
      return s.ax;
    case 'ay':
      return s.ay;
    case 'speed':
      return s.speed;
    case 'K':
      return s.K ?? 0;
    case 'U':
      return s.U ?? 0;
    case 'E':
      return s.E ?? 0;
    case 'x2':
      return s.x2 ?? 0;
    case 'y2':
      return s.y2 ?? 0;
    case 'vx2':
      return s.vx2 ?? 0;
    case 'vy2':
      return s.vy2 ?? 0;
    case 'x3':
      return s.x3 ?? 0;
    case 'y3':
      return s.y3 ?? 0;
    default:
      return s.extra?.[key] ?? 0;
  }
}

export function trapz(xs: number[], ys: number[]): number {
  let sum = 0;
  for (let i = 1; i < Math.min(xs.length, ys.length); i++) {
    sum += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  }
  return sum;
}

export function wavelengthToHex(nm: number): string {
  if (nm < 440) return '#6D28D9';
  if (nm < 490) return '#2563EB';
  if (nm < 520) return '#0D9488';
  if (nm < 565) return '#16A34A';
  if (nm < 590) return '#CA8A04';
  if (nm < 625) return '#EA580C';
  return '#DC2626';
}
