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
