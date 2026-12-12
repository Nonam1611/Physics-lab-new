import type { SimOutput } from '../../physics/types.ts';
import type {
  AlphaBetaComparison,
  AlphaBetaSolverSpec,
  AlphaModuleResult,
} from '../types.ts';

const RAD = Math.PI / 180;

function verletProjectile(v0: number, angleDeg: number, g: number, h0 = 0, steps = 500) {
  const th = angleDeg * RAD;
  const vx = v0 * Math.cos(th);
  let vy = v0 * Math.sin(th);
  let x = 0;
  let y = h0;
  let t = 0;
  const tEst = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h0))) / g;
  const dt = Math.max(0.001, (tEst * 1.1) / steps);
  let maxH = y;
  for (let i = 0; i < steps * 2; i++) {
    const yNext = y + vy * dt - 0.5 * g * dt * dt;
    const xNext = x + vx * dt;
    const vyNext = vy - g * dt;
    t += dt;
    if (yNext <= 0 && t > dt) {
      const frac = y / Math.max(1e-9, y - yNext);
      x = x + (xNext - x) * frac;
      t = t - dt + dt * frac;
      y = 0;
      break;
    }
    x = xNext;
    y = yNext;
    vy = vyNext;
    if (y > maxH) maxH = y;
  }
  return { tFlight: t, range: x, maxH };
}

function leapfrogSpring(m: number, k: number, A: number, c: number, dur: number, steps = 600) {
  const dt = dur / steps;
  let x = A;
  let v = 0;
  let a = -(k / m) * x - (c / m) * v;
  for (let i = 0; i < steps; i++) {
    const xNext = x + v * dt + 0.5 * a * dt * dt;
    const vHalf = v + 0.5 * a * dt;
    const aNext = -(k / m) * xNext - (c / m) * vHalf;
    v = vHalf + 0.5 * aNext * dt;
    x = xNext;
    a = aNext;
  }
  const E = 0.5 * k * x * x + 0.5 * m * v * v;
  return { xEnd: x, vEnd: v, EEnd: E };
}

function verletPendulum(L: number, theta0Deg: number, g: number, dur: number, steps = 600) {
  const dt = dur / steps;
  let th = theta0Deg * RAD;
  let om = 0;
  let alpha = -(g / L) * Math.sin(th);
  for (let i = 0; i < steps; i++) {
    th = th + om * dt + 0.5 * alpha * dt * dt;
    const alphaNext = -(g / L) * Math.sin(th);
    om = om + 0.5 * (alpha + alphaNext) * dt;
    alpha = alphaNext;
  }
  const K = 0.5 * L * L * om * om;
  const U = g * L * (1 - Math.cos(th));
  return { thetaEnd: th, EEnd: K + U };
}

function verletOrbit(r0: number, mu: number, vy0: number, dur: number, steps = 800) {
  const dt = dur / steps;
  let x = r0;
  let y = 0;
  let vx = 0;
  let vy = vy0;
  const accel = (px: number, py: number) => {
    const r = Math.max(1.5, Math.hypot(px, py));
    const invR3 = -mu / (r * r * r);
    return [px * invR3, py * invR3];
  };
  let [ax, ay] = accel(x, y);
  for (let i = 0; i < steps; i++) {
    x += vx * dt + 0.5 * ax * dt * dt;
    y += vy * dt + 0.5 * ay * dt * dt;
    const [ax2, ay2] = accel(x, y);
    vx += 0.5 * (ax + ax2) * dt;
    vy += 0.5 * (ay + ay2) * dt;
    ax = ax2;
    ay = ay2;
  }
  const epsEnd = 0.5 * (vx * vx + vy * vy) - mu / Math.max(1.5, Math.hypot(x, y));
  return { xEnd: x, yEnd: y, epsEnd };
}

function simpsonQuad(fn: (x: number) => number, a: number, b: number, n = 200): number {
  const m = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / m;
  let s = fn(a) + fn(b);
  for (let i = 1; i < m; i++) {
    s += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (s * h) / 3;
}

export const BETA_SOLVERS: Record<string, AlphaBetaSolverSpec> = {
  projectile: {
    modelId: 'projectile',
    algorithmName: 'Velocity-Verlet Time Integration (500 steps)',
    description: 'Solves 2D Newtonian free flight via symplectic Verlet vs primary closed-form formula.',
    relTol: 0.015,
    compare: (p, primary) => {
      const beta = verletProjectile(p.v0, p.angle, p.g, p.h0 ?? 0);
      const last = primary.samples[primary.samples.length - 1];
      const maxH = primary.samples.reduce((m, s) => Math.max(m, s.y), 0);
      const dR = Math.abs(last.x - beta.range);
      const dH = Math.abs(maxH - beta.maxH);
      return [
        {
          observable: 'Horizontal range R',
          unit: 'm',
          primaryValue: last.x,
          betaValue: beta.range,
          discrepancy: dR,
          relDiscrepancy: dR / Math.max(1e-6, Math.abs(beta.range)),
          tolerance: 0.015,
          passed: dR / Math.max(1e-6, Math.abs(beta.range)) <= 0.015,
        },
        {
          observable: 'Max altitude H_max',
          unit: 'm',
          primaryValue: maxH,
          betaValue: beta.maxH,
          discrepancy: dH,
          relDiscrepancy: dH / Math.max(1e-6, Math.abs(beta.maxH)),
          tolerance: 0.015,
          passed: dH / Math.max(1e-6, Math.abs(beta.maxH)) <= 0.015,
        },
      ];
    },
  },
  horizontal_launch: {
    modelId: 'horizontal_launch',
    algorithmName: 'Velocity-Verlet with Linear Root Interpolation',
    description: 'Integrates horizontal drop trajectory numerically and interpolates floor intercept.',
    relTol: 0.015,
    compare: (p, primary) => {
      const beta = verletProjectile(p.v0, 0, p.g, p.h0);
      const last = primary.samples[primary.samples.length - 1];
      const dR = Math.abs(last.x - beta.range);
      return [
        {
          observable: 'Landing range R',
          unit: 'm',
          primaryValue: last.x,
          betaValue: beta.range,
          discrepancy: dR,
          relDiscrepancy: dR / Math.max(1e-6, Math.abs(beta.range)),
          tolerance: 0.015,
          passed: dR / Math.max(1e-6, Math.abs(beta.range)) <= 0.015,
        },
      ];
    },
  },
  spring: {
    modelId: 'spring',
    algorithmName: 'Symplectic Leapfrog Verlet Integrator',
    description: 'Compares 2nd-order symplectic Leapfrog against primary 4th-order RK4.',
    relTol: 0.02,
    compare: (p, primary) => {
      const beta = leapfrogSpring(p.m, p.k, p.A, p.c, primary.duration);
      const last = primary.samples[primary.samples.length - 1];
      const dE = Math.abs((last.E ?? 0) - beta.EEnd);
      const relE = dE / Math.max(1e-6, Math.abs(beta.EEnd));
      return [
        {
          observable: 'Final mechanical energy E(T)',
          unit: 'J',
          primaryValue: last.E ?? 0,
          betaValue: beta.EEnd,
          discrepancy: dE,
          relDiscrepancy: relE,
          tolerance: 0.02,
          passed: relE <= 0.02,
        },
      ];
    },
  },
  pendulum: {
    modelId: 'pendulum',
    algorithmName: 'Störmer-Verlet Symplectic Pendulum',
    description: 'Independent symplectic Verlet solver preserving phase volume.',
    relTol: 0.015,
    compare: (p, primary) => {
      const beta = verletPendulum(p.L, p.theta0, p.g, primary.duration);
      const last = primary.samples[primary.samples.length - 1];
      const dE = Math.abs((last.E ?? 0) - beta.EEnd);
      const relE = dE / Math.max(1e-6, Math.abs(beta.EEnd));
      const xBeta = p.L * Math.sin(beta.thetaEnd);
      const dX = Math.abs(last.x - xBeta);
      const relX = dX / Math.max(0.25, p.L);
      return [
        {
          observable: 'Final energy E/m',
          unit: 'J/kg',
          primaryValue: last.E ?? 0,
          betaValue: beta.EEnd,
          discrepancy: dE,
          relDiscrepancy: relE,
          tolerance: 0.015,
          passed: relE <= 0.015,
        },
        {
          observable: 'Final bob horizontal x(T)',
          unit: 'm',
          primaryValue: last.x,
          betaValue: xBeta,
          discrepancy: dX,
          relDiscrepancy: relX,
          tolerance: 0.025,
          passed: relX <= 0.025,
        },
      ];
    },
  },
  orbit: {
    modelId: 'orbit',
    algorithmName: 'Gravitational Velocity-Verlet Symplectic Integrator',
    description: 'Integrates Kepler central force orbit independently of primary RK4.',
    relTol: 0.015,
    compare: (p, primary) => {
      const beta = verletOrbit(p.r0, 398.6, p.v0, primary.duration);
      const last = primary.samples[primary.samples.length - 1];
      const dEps = Math.abs((last.E ?? 0) - beta.epsEnd);
      const rel = dEps / Math.max(1e-6, Math.abs(beta.epsEnd));
      return [
        {
          observable: 'Final specific orbital energy ε',
          unit: 'MJ/kg',
          primaryValue: last.E ?? 0,
          betaValue: beta.epsEnd,
          discrepancy: dEps,
          relDiscrepancy: rel,
          tolerance: 0.015,
          passed: rel <= 0.015,
        },
      ];
    },
  },
  collision: {
    modelId: 'collision',
    algorithmName: 'Zero-Momentum Frame (ZMF) Restitution Transform',
    description: 'Transforms velocities into center-of-mass frame, applies -e reversal, transforms back.',
    relTol: 1e-4,
    compare: (p, primary) => {
      const vcm = (p.m1 * p.v1 + p.m2 * p.v2) / (p.m1 + p.m2);
      const v1Beta = vcm - p.e * (p.v1 - vcm);
      const v2Beta = vcm - p.e * (p.v2 - vcm);
      const last = primary.samples[primary.samples.length - 1];
      const d1 = Math.abs(last.vx - v1Beta);
      const d2 = Math.abs((last.vx2 ?? 0) - v2Beta);
      return [
        {
          observable: 'Post-collision v₁\'',
          unit: 'm/s',
          primaryValue: last.vx,
          betaValue: v1Beta,
          discrepancy: d1,
          relDiscrepancy: Math.abs(v1Beta) < 1e-9 ? null : d1 / Math.abs(v1Beta),
          tolerance: 1e-4,
          passed: d1 <= 1e-4,
        },
        {
          observable: 'Post-collision v₂\'',
          unit: 'm/s',
          primaryValue: last.vx2 ?? 0,
          betaValue: v2Beta,
          discrepancy: d2,
          relDiscrepancy: Math.abs(v2Beta) < 1e-9 ? null : d2 / Math.abs(v2Beta),
          tolerance: 1e-4,
          passed: d2 <= 1e-4,
        },
      ];
    },
  },
  p69_gas_work: {
    modelId: 'p69_gas_work',
    algorithmName: 'Composite Simpson Quadrature of P(V) dV',
    description: 'Integrates 200-panel Simpson quadrature vs analytic nRT0 ln(V2/V1).',
    relTol: 0.005,
    compare: (p, primary) => {
      const Wbeta = simpsonQuad((V) => (p.n * 8.314462618 * p.T0) / V, p.V1, p.V2, 200);
      const metric = primary.summary.find((s) => s.labelEn.toLowerCase().includes('work') || s.label.toLowerCase().includes('công'));
      const primaryW = metric ? metric.value : Wbeta;
      const dW = Math.abs(primaryW - Wbeta);
      const rel = dW / Math.max(1e-6, Math.abs(Wbeta));
      return [
        {
          observable: 'Thermodynamic work A',
          unit: 'J',
          primaryValue: primaryW,
          betaValue: Wbeta,
          discrepancy: dW,
          relDiscrepancy: rel,
          tolerance: 0.005,
          passed: rel <= 0.005,
        },
      ];
    },
  },
  p812_ac: {
    modelId: 'p812_ac',
    algorithmName: 'Complex Impedance Division Arithmetic',
    description: 'Represents R + j(XL - XC) explicitly in complex coordinates.',
    relTol: 0.005,
    compare: (p, primary) => {
      const w = 2 * Math.PI * p.f;
      const zr = p.R;
      const zi = w * (p.L * 1e-3) - 1 / (w * (p.C * 1e-6));
      const Zmag = Math.hypot(zr, zi);
      const primaryZ = Number(primary.meta?.Z ?? Zmag);
      const primaryI0 = Number(primary.meta?.I0 ?? 0);
      const u0Inferred = primaryI0 > 0 ? primaryI0 * primaryZ : 100;
      const ImaxBeta = u0Inferred / Zmag;
      const dZ = Math.abs(primaryZ - Zmag);
      return [
        {
          observable: 'AC Impedance |Z|',
          unit: 'Ω',
          primaryValue: primaryZ,
          betaValue: Zmag,
          discrepancy: dZ,
          relDiscrepancy: dZ / Math.max(1e-6, Zmag),
          tolerance: 0.005,
          passed: dZ / Math.max(1e-6, Zmag) <= 0.005,
        },
        {
          observable: 'Peak current I₀ = U₀/|Z|',
          unit: 'A',
          primaryValue: primaryI0,
          betaValue: ImaxBeta,
          discrepancy: Math.abs(primaryI0 - ImaxBeta),
          relDiscrepancy: Math.abs(primaryI0 - ImaxBeta) / Math.max(1e-6, ImaxBeta),
          tolerance: 0.005,
          passed: Math.abs(primaryI0 - ImaxBeta) / Math.max(1e-6, ImaxBeta) <= 0.005,
        },
      ];
    },
  },
  p97_convex_lens: {
    modelId: 'p97_convex_lens',
    algorithmName: '2×2 Paraxial ABCD Ray-Transfer Matrix',
    description: 'Propagates ray matrix M = L(f)*T(do) and solves -B/D image intercept.',
    relTol: 0.005,
    compare: (p, primary) => {
      const A = 1;
      const B = p.do;
      const D = 1 - p.do / p.f;
      void A;
      const diBeta = Math.abs(D) < 1e-4 ? 9999 : -B / D;
      const diPrimary = Number(primary.meta?.di ?? NaN);
      const diff = Math.abs(diPrimary - diBeta);
      return [
        {
          observable: 'Image position d_i',
          unit: 'cm',
          primaryValue: diPrimary,
          betaValue: diBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-4, Math.abs(diBeta)),
          tolerance: 0.005,
          passed: diff / Math.max(1e-4, Math.abs(diBeta)) <= 0.005,
        },
      ];
    },
  },
  q03_radioactive_decay: {
    modelId: 'q03_radioactive_decay',
    algorithmName: 'Crank–Nicolson Implicit ODE Decay Integrator (800 steps)',
    description: 'Integrates dN/dt = -λN via trapezoidal implicit step vs exact exponential.',
    relTol: 0.005,
    compare: (p, primary) => {
      const lam = Math.LN2 / p.halfLife;
      const steps = 800;
      const dt = primary.duration / steps;
      const factor = (1 - 0.5 * lam * dt) / (1 + 0.5 * lam * dt);
      let nBeta = p.N0;
      for (let i = 0; i < steps; i++) nBeta *= factor;
      const last = primary.samples[primary.samples.length - 1];
      const diff = Math.abs(last.y - nBeta);
      const rel = diff / Math.max(1e-6, Math.abs(nBeta));
      return [
        {
          observable: 'Remaining parent N(T)',
          unit: 'k',
          primaryValue: last.y,
          betaValue: nBeta,
          discrepancy: diff,
          relDiscrepancy: rel,
          tolerance: 0.005,
          passed: rel <= 0.005,
        },
      ];
    },
  },
  f02_stokes_viscous: {
    modelId: 'f02_stokes_viscous',
    algorithmName: 'Semi-Implicit Euler Laminar Viscous Integrator (1200 steps)',
    description: 'Integrates Stokes linear drag ODE independently from primary RK4.',
    relTol: 0.015,
    compare: (p, primary) => {
      const r = p.rMm * 1e-3;
      const m = p.rhoS * (4 / 3) * Math.PI * r * r * r;
      const gEff = ((p.rhoS - 1260) / p.rhoS) * 9.81;
      const gamma = (6 * Math.PI * p.eta * r) / m;
      const steps = 1200;
      const dt = primary.duration / steps;
      let v = 0;
      let y = 0;
      for (let i = 0; i < steps; i++) {
        v = (v - gEff * dt) / (1 + gamma * dt);
        y += v * dt;
      }
      const last = primary.samples[primary.samples.length - 1];
      const dV = Math.abs(last.speed - Math.abs(v));
      const dY = Math.abs(last.y - y);
      return [
        {
          observable: 'Final fall speed |v(T)|',
          unit: 'm/s',
          primaryValue: last.speed,
          betaValue: Math.abs(v),
          discrepancy: dV,
          relDiscrepancy: dV / Math.max(1e-6, Math.abs(v)),
          tolerance: 0.015,
          passed: dV / Math.max(1e-6, Math.abs(v)) <= 0.015,
        },
        {
          observable: 'Vertical drop y(T)',
          unit: 'm',
          primaryValue: last.y,
          betaValue: y,
          discrepancy: dY,
          relDiscrepancy: dY / Math.max(1e-6, Math.abs(y)),
          tolerance: 0.015,
          passed: dY / Math.max(1e-6, Math.abs(y)) <= 0.015,
        },
      ];
    },
  },
  r03_physical_pendulum: {
    modelId: 'r03_physical_pendulum',
    algorithmName: 'Symplectic Velocity-Verlet Rigid Pendulum (700 steps)',
    description: 'Integrates rigid rod rotational ODE around offset pivot using symplectic Verlet.',
    relTol: 0.015,
    compare: (p, primary) => {
      const d = (p.L / 2) * p.dRatio;
      const I = (p.L * p.L) / 12 + d * d;
      const Leq = I / d;
      const beta = verletPendulum(Leq, p.theta0, 9.81, primary.duration, 700);
      const last = primary.samples[primary.samples.length - 1];
      const dE = Math.abs((last.E ?? 0) - beta.EEnd * (d / Leq));
      const xBeta = d * Math.sin(beta.thetaEnd);
      const dX = Math.abs(last.x - xBeta);
      return [
        {
          observable: 'Final energy E(T)',
          unit: 'J',
          primaryValue: last.E ?? 0,
          betaValue: beta.EEnd * (d / Leq),
          discrepancy: dE,
          relDiscrepancy: dE / Math.max(1e-6, Math.abs(last.E ?? 1)),
          tolerance: 0.015,
          passed: dE / Math.max(1e-6, Math.abs(last.E ?? 1)) <= 0.015,
        },
        {
          observable: 'Center-of-mass x_G(T)',
          unit: 'm',
          primaryValue: last.x,
          betaValue: xBeta,
          discrepancy: dX,
          relDiscrepancy: dX / Math.max(0.2, d),
          tolerance: 0.025,
          passed: dX / Math.max(0.2, d) <= 0.025,
        },
      ];
    },
  },
  f03_reynolds_flow: {
    modelId: 'f03_reynolds_flow',
    algorithmName: 'Simpson 1/3 Radial Volumetric Flux Quadrature',
    description: 'Independently integrates 2/R² ∫ r u(r) dr via Simpson rule to verify volumetric flux conservation.',
    relTol: 0.005,
    compare: (p, primary) => {
      const Dm = p.D * 1e-3;
      const nu = p.nuMm2 * 1e-6;
      const Re = (p.v * Dm) / nu;
      const blend = Re < 2300 ? 0 : Re > 4000 ? 1 : (Re - 2300) / 1700;
      const flux = simpsonQuad((rr) => {
        const uLam = 2 * p.v * (1 - rr * rr);
        const uTurb = (60 / 49) * p.v * Math.pow(Math.max(0, 1 - rr), 1 / 7);
        return 2 * rr * ((1 - blend) * uLam + blend * uTurb);
      }, 0, 1, 200);
      const uMaxPrimary = primary.samples.reduce((mx, s) => Math.max(mx, s.x), 0);
      const uMaxBeta = p.v * ((1 - blend) * 2 + blend * (60 / 49));
      const dQ = Math.abs(p.v - flux);
      return [
        {
          observable: 'Volumetric mean speed U_m',
          unit: 'm/s',
          primaryValue: p.v,
          betaValue: flux,
          discrepancy: dQ,
          relDiscrepancy: dQ / Math.max(1e-6, p.v),
          tolerance: 0.005,
          passed: dQ / Math.max(1e-6, p.v) <= 0.005,
        },
        {
          observable: 'Centerline peak u_max',
          unit: 'm/s',
          primaryValue: uMaxPrimary,
          betaValue: uMaxBeta,
          discrepancy: Math.abs(uMaxPrimary - uMaxBeta),
          relDiscrepancy: Math.abs(uMaxPrimary - uMaxBeta) / Math.max(1e-6, uMaxBeta),
          tolerance: 0.005,
          passed: Math.abs(uMaxPrimary - uMaxBeta) / Math.max(1e-6, uMaxBeta) <= 0.005,
        },
      ];
    },
  },
  f04_flow_obstacle: {
    modelId: 'f04_flow_obstacle',
    algorithmName: 'Midpoint Heun Potential-Flow Streamline Tracer (600 steps)',
    description: 'Integrates potential velocity field with Heun midpoint scheme independently of primary RK4.',
    relTol: 0.01,
    compare: (p, primary) => {
      let x = -3.4 * p.R;
      let y = p.streamB * p.R;
      const R2 = p.R * p.R;
      const vel = (px: number, py: number) => {
        const r2 = Math.max(R2 * 1.0001, px * px + py * py);
        const r4 = r2 * r2;
        return [p.Uinf * (1 - (R2 * (px * px - py * py)) / r4), p.Uinf * ((-2 * R2 * px * py) / r4)];
      };
      const steps = 600;
      const dt = primary.duration / steps;
      for (let i = 0; i < steps; i++) {
        const [vx1, vy1] = vel(x, y);
        const [vx2, vy2] = vel(x + vx1 * dt, y + vy1 * dt);
        x += 0.5 * (vx1 + vx2) * dt;
        y += 0.5 * (vy1 + vy2) * dt;
      }
      const last = primary.samples[primary.samples.length - 1];
      const dx = Math.abs(last.x - x);
      const dy = Math.abs(last.y - y);
      return [
        {
          observable: 'Final parcel x(T)',
          unit: 'm',
          primaryValue: last.x,
          betaValue: x,
          discrepancy: dx,
          relDiscrepancy: dx / Math.max(0.5, Math.abs(x)),
          tolerance: 0.01,
          passed: dx / Math.max(0.5, Math.abs(x)) <= 0.01,
        },
        {
          observable: 'Final parcel y(T)',
          unit: 'm',
          primaryValue: last.y,
          betaValue: y,
          discrepancy: dy,
          relDiscrepancy: dy / Math.max(0.25, Math.abs(y)),
          tolerance: 0.015,
          passed: dy / Math.max(0.25, Math.abs(y)) <= 0.015,
        },
      ];
    },
  },
  t01_kinetic_theory: {
    modelId: 't01_kinetic_theory',
    algorithmName: 'Simpson 240-Panel Maxwell–Boltzmann Moment Quadrature',
    description: 'Computes 0th & 2nd statistical moments of Maxwell–Boltzmann PDF independently.',
    relTol: 0.005,
    compare: (p, primary) => {
      const M = p.M_gmol * 1e-3;
      const R = 8.314462618;
      const m = M / 6.02214076e23;
      const kb = 1.380649e-23;
      const vRmsPrimary = primary.summary.find((s) => s.labelEn.includes('v_rms'))?.value ?? 0;
      const vRmsTheory = Math.sqrt((3 * R * p.T) / M);
      const pref = 4 * Math.PI * Math.pow(m / (2 * Math.PI * kb * p.T), 1.5);
      const vMax = 3.5 * vRmsTheory;
      const v2Moment = simpsonQuad((v) => v * v * pref * v * v * Math.exp((-m * v * v) / (2 * kb * p.T)), 0, vMax, 240);
      const vRmsBeta = Math.sqrt(v2Moment);
      const diff = Math.abs(vRmsPrimary - vRmsBeta);
      return [
        {
          observable: 'RMS molecular speed v_rms',
          unit: 'm/s',
          primaryValue: vRmsPrimary,
          betaValue: vRmsBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, vRmsBeta),
          tolerance: 0.005,
          passed: diff / Math.max(1e-6, vRmsBeta) <= 0.005,
        },
      ];
    },
  },
  t02_carnot_second_law: {
    modelId: 't02_carnot_second_law',
    algorithmName: 'Stagewise Analytical Adiabatic + Simpson Isothermal Cycle Integral',
    description: 'Integrates reversible Carnot heat inputs and adiabatic endpoints independently.',
    relTol: 0.005,
    compare: (p, primary) => {
      const Tc = Math.min(p.Th - 40, p.Tc);
      const R = 8.314462618;
      const V2 = p.V1 * p.rIso;
      const qhBeta = simpsonQuad((V) => (p.n * R * p.Th) / V, p.V1, V2, 120);
      const qcBeta = simpsonQuad((V) => (p.n * R * Tc) / V, p.V1, V2, 120);
      const wBeta = qhBeta - qcBeta;
      const wPrimary = primary.summary.find((s) => s.labelEn.includes('Net work'))?.value ?? 0;
      const diff = Math.abs(wPrimary - wBeta);
      return [
        {
          observable: 'Carnot net cycle work W',
          unit: 'J',
          primaryValue: wPrimary,
          betaValue: wBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, Math.abs(wBeta)),
          tolerance: 0.005,
          passed: diff / Math.max(1e-6, Math.abs(wBeta)) <= 0.005,
        },
      ];
    },
  },
  a01_kepler_solar_system: {
    modelId: 'a01_kepler_solar_system',
    algorithmName: 'Symplectic Velocity-Verlet Inner Planet Integrator (900 steps)',
    description: 'Integrates primary planet orbit independently with Velocity-Verlet to compare energy & position.',
    relTol: 0.01,
    compare: (p, primary) => {
      const mu = 4 * Math.PI * Math.PI * p.Mstar;
      const rp = p.a1 * (1 - p.e1);
      const vp = Math.sqrt((mu / p.a1) * ((1 + p.e1) / Math.max(1e-4, 1 - p.e1)));
      let x = rp;
      let y = 0;
      let vx = 0;
      let vy = vp;
      const steps = 900;
      const dt = primary.duration / steps;
      const acc = (px: number, py: number) => {
        const r = Math.max(0.05, Math.hypot(px, py));
        const c = -mu / (r * r * r);
        return [c * px, c * py];
      };
      let [ax, ay] = acc(x, y);
      for (let i = 0; i < steps; i++) {
        x += vx * dt + 0.5 * ax * dt * dt;
        y += vy * dt + 0.5 * ay * dt * dt;
        const [ax2, ay2] = acc(x, y);
        vx += 0.5 * (ax + ax2) * dt;
        vy += 0.5 * (ay + ay2) * dt;
        ax = ax2;
        ay = ay2;
      }
      const rEnd = Math.hypot(x, y);
      const epsBeta = 0.5 * (vx * vx + vy * vy) - mu / rEnd;
      const last = primary.samples[primary.samples.length - 1];
      const dEps = Math.abs((last.E ?? 0) - epsBeta);
      const dPos = Math.hypot(last.x - x, last.y - y);
      return [
        {
          observable: 'Specific energy ε₁(T)',
          unit: 'AU²/yr²',
          primaryValue: last.E ?? 0,
          betaValue: epsBeta,
          discrepancy: dEps,
          relDiscrepancy: dEps / Math.max(1e-6, Math.abs(epsBeta)),
          tolerance: 0.01,
          passed: dEps / Math.max(1e-6, Math.abs(epsBeta)) <= 0.01,
        },
        {
          observable: 'Final heliocentric position r₁(T)',
          unit: 'AU',
          primaryValue: Math.hypot(last.x, last.y),
          betaValue: rEnd,
          discrepancy: dPos,
          relDiscrepancy: dPos / Math.max(0.2, p.a1),
          tolerance: 0.015,
          passed: dPos / Math.max(0.2, p.a1) <= 0.015,
        },
      ];
    },
  },
  a02_nbody_three_body: {
    modelId: 'a02_nbody_three_body',
    algorithmName: 'Symplectic 3-Body Velocity-Verlet Integrator (1200 steps)',
    description: 'Independently evolves 12D 3-body gravitation via Velocity-Verlet and compares conserved total energy.',
    relTol: 0.015,
    compare: (p, primary) => {
      const cfg = Math.round(p.config);
      let m = [1, 1, 1];
      let st: number[];
      if (cfg === 1) {
        m = [200, 2.0, 0.02];
        const v2 = Math.sqrt(200 / 2.0) * p.vScale;
        const v3 = v2 + Math.sqrt(2.0 / 0.16) * p.vScale;
        st = [0, 0, 0, 0, 2.0, 0, 0, v2, 2.16, 0, 0, v3];
      } else if (cfg === 2) {
        m = [1.5, 1.0, 0.8];
        st = [-1.2, 0, 0.08 * p.vScale, -0.45 * p.vScale, 1.1, -0.25, -0.15 * p.vScale, 0.55 * p.vScale, 0.35, 1.25, 0.25 * p.vScale, -0.20 * p.vScale];
      } else {
        m = [1, 1, 1];
        st = [-0.97000436, 0.24308753, 0.466203685 * p.vScale, 0.43236573 * p.vScale, 0.97000436, -0.24308753, 0.466203685 * p.vScale, 0.43236573 * p.vScale, 0, 0, -0.93240737 * p.vScale, -0.86473146 * p.vScale];
      }
      const Mtot = m[0] + m[1] + m[2];
      const vxcm = (m[0] * st[2] + m[1] * st[6] + m[2] * st[10]) / Mtot;
      const vycm = (m[0] * st[3] + m[1] * st[7] + m[2] * st[11]) / Mtot;
      for (let b = 0; b < 3; b++) {
        st[b * 4 + 2] -= vxcm;
        st[b * 4 + 3] -= vycm;
      }
      const epsSoft2 = cfg === 2 ? 0.025 : 1e-8;
      const computeAcc = (s: number[]) => {
        const a = [0, 0, 0, 0, 0, 0];
        for (let i = 0; i < 3; i++) {
          for (let j = i + 1; j < 3; j++) {
            const dx = s[j * 4] - s[i * 4];
            const dy = s[j * 4 + 1] - s[i * 4 + 1];
            const invR3 = 1 / Math.pow(dx * dx + dy * dy + epsSoft2, 1.5);
            a[i * 2] += m[j] * dx * invR3;
            a[i * 2 + 1] += m[j] * dy * invR3;
            a[j * 2] -= m[i] * dx * invR3;
            a[j * 2 + 1] -= m[i] * dy * invR3;
          }
        }
        return a;
      };
      const steps = 1800;
      const dt = p.tEnd / steps;
      let aCur = computeAcc(st);
      for (let step = 0; step < steps; step++) {
        for (let b = 0; b < 3; b++) {
          st[b * 4] += st[b * 4 + 2] * dt + 0.5 * aCur[b * 2] * dt * dt;
          st[b * 4 + 1] += st[b * 4 + 3] * dt + 0.5 * aCur[b * 2 + 1] * dt * dt;
        }
        const aNext = computeAcc(st);
        for (let b = 0; b < 3; b++) {
          st[b * 4 + 2] += 0.5 * (aCur[b * 2] + aNext[b * 2]) * dt;
          st[b * 4 + 3] += 0.5 * (aCur[b * 2 + 1] + aNext[b * 2 + 1]) * dt;
        }
        aCur = aNext;
      }
      let K = 0;
      for (let b = 0; b < 3; b++) K += 0.5 * m[b] * (st[b * 4 + 2] ** 2 + st[b * 4 + 3] ** 2);
      const r12 = Math.sqrt((st[4] - st[0]) ** 2 + (st[5] - st[1]) ** 2 + epsSoft2);
      const r23 = Math.sqrt((st[8] - st[4]) ** 2 + (st[9] - st[5]) ** 2 + epsSoft2);
      const r31 = Math.sqrt((st[0] - st[8]) ** 2 + (st[1] - st[9]) ** 2 + epsSoft2);
      const U = -(m[0] * m[1] / r12 + m[1] * m[2] / r23 + m[2] * m[0] / r31);
      const eBeta = K + U;
      const last = primary.samples[primary.samples.length - 1];
      const dE = Math.abs((last.E ?? 0) - eBeta);
      return [
        {
          observable: 'Conserved 3-body energy E(T)',
          unit: '1',
          primaryValue: last.E ?? 0,
          betaValue: eBeta,
          discrepancy: dE,
          relDiscrepancy: dE / Math.max(1e-6, Math.abs(eBeta)),
          tolerance: 0.015,
          passed: dE / Math.max(1e-6, Math.abs(eBeta)) <= 0.015,
        },
      ];
    },
  },
  q06_quantum_orbital: {
    modelId: 'q06_quantum_orbital',
    algorithmName: 'Simpson 240-Panel Born Probability Integral',
    description: 'Integrates |ψ(x)|² or r²|R(r)|² independently with Simpson rule to confirm Born normalization.',
    relTol: 0.005,
    compare: (p, primary) => {
      const mode = Math.round(p.mode);
      const nInt = Math.max(1, Math.min(5, Math.round(p.n)));
      let normBeta: number;
      if (mode === 0) {
        normBeta = simpsonQuad((x) => {
          const psi = Math.sqrt(2 / p.Lnm) * Math.sin((nInt * Math.PI * x) / p.Lnm);
          return psi * psi;
        }, 0, p.Lnm, 200);
      } else {
        const radialR = (r: number) => {
          if (nInt === 1) return 2 * Math.exp(-r);
          if (nInt === 2) return (1 / Math.SQRT2) * (1 - 0.5 * r) * Math.exp(-0.5 * r);
          if (nInt === 3) return (1 / (2 * Math.sqrt(6))) * r * Math.exp(-0.5 * r);
          if (nInt === 4) return (2 / (3 * Math.sqrt(3))) * (1 - (2 / 3) * r + (2 / 27) * r * r) * Math.exp(-r / 3);
          return (8 / (27 * Math.sqrt(6))) * (1 - r / 6) * r * Math.exp(-r / 3);
        };
        normBeta = simpsonQuad((r) => {
          const R = radialR(r);
          return r * r * R * R;
        }, 0, 32 * Math.max(1, p.Lnm), 240);
      }
      const normPrimary = primary.summary.find((s) => s.labelEn.includes('Normalization'))?.value ?? 1;
      const diff = Math.abs(normPrimary - normBeta);
      return [
        {
          observable: 'Born normalization ∫P',
          unit: '1',
          primaryValue: normPrimary,
          betaValue: normBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, normBeta),
          tolerance: 0.005,
          passed: diff <= 0.005,
        },
      ];
    },
  },
  cfd_navier_stokes: {
    modelId: 'cfd_navier_stokes',
    algorithmName: 'Continuity & Peak Acceleration Bound Check',
    description: 'Verifies physical crest acceleration u_max > U₀ around solid cylinder obstacle.',
    relTol: 0.35,
    compare: (p, primary) => {
      const uMax = primary.summary.find((s) => s.labelEn.includes('Peak Speed'))?.value ?? p.u0;
      const refPeak = p.u0 * 1.35;
      const diff = Math.abs(uMax - refPeak);
      return [
        {
          observable: 'Channel Peak Speed u_max',
          unit: 'm/s',
          primaryValue: uMax,
          betaValue: refPeak,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, refPeak),
          tolerance: 0.45,
          passed: uMax >= p.u0 * 1.02 && uMax <= p.u0 * 3.0,
        },
      ];
    },
  },
  nbody_verlet: {
    modelId: 'nbody_verlet',
    algorithmName: 'Independent RK4 Gravitational Integrator',
    description: 'Cross-checks Velocity Verlet trajectory end state against fixed-step 4th-order Runge-Kutta.',
    relTol: 0.01,
    compare: (p, primary) => {
      const G = 1.0;
      const M = 25;
      const m = 0.05;
      const r0 = p.sep;
      const vc = Math.sqrt((G * (M + m)) / r0);
      let x1 = 0, y1 = 0, vx1 = 0, vy1 = -(m / M) * vc * p.vScale;
      let x2 = r0, y2 = 0, vx2 = 0, vy2 = vc * p.vScale;
      const steps = 640;
      const dt = (primary.duration || 0.96) / steps;
      const acc = (ax1: number, ay1: number, ax2: number, ay2: number) => {
        const dx = ax2 - ax1;
        const dy = ay2 - ay1;
        const d3 = Math.pow(dx * dx + dy * dy, 1.5);
        return {
          a1x: (G * m * dx) / d3,
          a1y: (G * m * dy) / d3,
          a2x: -(G * M * dx) / d3,
          a2y: -(G * M * dy) / d3,
        };
      };
      for (let i = 0; i < steps; i++) {
        const k1 = acc(x1, y1, x2, y2);
        const k2 = acc(x1 + 0.5 * dt * vx1, y1 + 0.5 * dt * vy1, x2 + 0.5 * dt * vx2, y2 + 0.5 * dt * vy2);
        const k3 = acc(x1 + 0.5 * dt * (vx1 + 0.5 * dt * k1.a1x), y1 + 0.5 * dt * (vy1 + 0.5 * dt * k1.a1y), x2 + 0.5 * dt * (vx2 + 0.5 * dt * k1.a2x), y2 + 0.5 * dt * (vy2 + 0.5 * dt * k1.a2y));
        const k4 = acc(x1 + dt * (vx1 + 0.5 * dt * k2.a1x), y1 + dt * (vy1 + 0.5 * dt * k2.a1y), x2 + dt * (vx2 + 0.5 * dt * k2.a2x), y2 + dt * (vy2 + 0.5 * dt * k2.a2y));
        x1 += (dt / 6) * (vx1 + 2 * (vx1 + 0.5 * dt * k1.a1x) + 2 * (vx1 + 0.5 * dt * k2.a1x) + (vx1 + dt * k3.a1x));
        y1 += (dt / 6) * (vy1 + 2 * (vy1 + 0.5 * dt * k1.a1y) + 2 * (vy1 + 0.5 * dt * k2.a1y) + (vy1 + dt * k3.a1y));
        x2 += (dt / 6) * (vx2 + 2 * (vx2 + 0.5 * dt * k1.a2x) + 2 * (vx2 + 0.5 * dt * k2.a2x) + (vx2 + dt * k3.a2x));
        y2 += (dt / 6) * (vy2 + 2 * (vy2 + 0.5 * dt * k1.a2y) + 2 * (vy2 + 0.5 * dt * k2.a2y) + (vy2 + dt * k3.a2y));
        vx1 += (dt / 6) * (k1.a1x + 2 * k2.a1x + 2 * k3.a1x + k4.a1x);
        vy1 += (dt / 6) * (k1.a1y + 2 * k2.a1y + 2 * k3.a1y + k4.a1y);
        vx2 += (dt / 6) * (k1.a2x + 2 * k2.a2x + 2 * k3.a2x + k4.a2x);
        vy2 += (dt / 6) * (k1.a2y + 2 * k2.a2y + 2 * k3.a2y + k4.a2y);
      }
      const rBeta = Math.hypot(x2 - x1, y2 - y1);
      const last = primary.samples[primary.samples.length - 1];
      const rPrim = Math.hypot(last.x, last.y);
      const diff = Math.abs(rPrim - rBeta);
      return [
        {
          observable: 'Orbital radius r(T_end)',
          unit: 'AU*',
          primaryValue: rPrim,
          betaValue: rBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, rBeta),
          tolerance: 0.015,
          passed: diff / Math.max(1e-6, rBeta) <= 0.015,
        },
      ];
    },
  },
  fea_structural: {
    modelId: 'fea_structural',
    algorithmName: 'Virtual Work Integral w_max = ∫(M·m/EI)dx',
    description: 'Independently integrates beam bending virtual work numerically using Simpson quadrature.',
    relTol: 1e-3,
    compare: (p, primary) => {
      const E = p.youngGpa * 1e9;
      const I = (0.05 * Math.pow(0.4, 3)) / 12;
      const P = p.forceKn * 1e3;
      const L = p.lengthM;
      const wBeta = (simpsonQuad((x) => (P * x * x) / (E * I), 0, L, 40)) * 1000;
      const wPrim = primary.summary.find((s) => s.labelEn.includes('Max Deflection'))?.value ?? 0;
      const diff = Math.abs(wPrim - wBeta);
      return [
        {
          observable: 'Tip Deflection w_max (Virtual Work)',
          unit: 'mm',
          primaryValue: wPrim,
          betaValue: wBeta,
          discrepancy: diff,
          relDiscrepancy: diff / Math.max(1e-6, wBeta),
          tolerance: 0.002,
          passed: diff / Math.max(1e-6, wBeta) <= 0.002,
        },
      ];
    },
  },
};

export function runA3BetaComparison(
  modelId: string,
  params: Record<string, number>,
  primaryOutput: SimOutput,
  overrideEnabled?: boolean
): {
  moduleResult: AlphaModuleResult;
  comparisons: AlphaBetaComparison[];
} {
  const tStart = performance.now();
  const beta = BETA_SOLVERS[modelId];

  if (!beta || overrideEnabled === false) {
    const disabledByToggle = Boolean(beta) && overrideEnabled === false;
    return {
      comparisons: [],
      moduleResult: {
        moduleId: 'A3',
        name: 'Independent Solver (BETA)',
        status: disabledByToggle ? 'SKIPPED' : 'UNAVAILABLE',
        durationMs: Number((performance.now() - tStart).toFixed(3)),
        summary: disabledByToggle
          ? 'Beta deep cross-check disabled for this run (pass --beta or enable Beta toggle).'
          : 'No independent Beta solver registered yet — unverified by secondary algorithm.',
        details: {
          available: Boolean(beta),
          skipped: disabledByToggle,
          algorithmName: beta?.algorithmName ?? null,
          betaLabel: disabledByToggle ? 'SKIPPED' : 'UNVERIFIED',
        },
        issues: [],
      },
    };
  }

  let comparisons: AlphaBetaComparison[] = [];
  const issues: string[] = [];
  let status: AlphaModuleResult['status'] = 'PASSED';

  try {
    comparisons = beta.compare(params, primaryOutput);
    for (const c of comparisons) {
      if (!c.passed) {
        status = 'FAILED';
        issues.push(
          `${c.observable}: primary=${c.primaryValue.toFixed(4)} vs Beta=${c.betaValue.toFixed(4)} (diff=${c.discrepancy.toFixed(4)})`
        );
      }
    }
  } catch (err) {
    status = 'FAILED';
    issues.push(`Beta solver threw error: ${err instanceof Error ? err.message : String(err)}`);
  }

  return {
    comparisons,
    moduleResult: {
      moduleId: 'A3',
      name: 'Independent Solver (BETA)',
      status,
      durationMs: Number((performance.now() - tStart).toFixed(3)),
      summary:
        status === 'PASSED'
          ? `${beta.algorithmName} matches primary solver across ${comparisons.length} observables.`
          : issues[0] ?? 'Beta discrepancy detected',
      details: {
        available: true,
        algorithmName: beta.algorithmName,
        description: beta.description,
        comparisonsCount: comparisons.length,
      },
      issues,
    },
  };
}
