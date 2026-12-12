import type {
  NBodyBody,
  NBodyIntegrator,
  NBodyInvariants,
  NBodyLabId,
  NBodyModeInfo,
  NBodyState,
  OrbitConicPreset,
  SavedNBodyPreset,
} from '../types';

export const NBODY_MODES: NBodyModeInfo[] = [
  {
    id: 'twobody',
    code: 'NB-01',
    titleVi: 'Bài toán 2 vật thể',
    titleEn: 'Two-Body Problem',
    subtitleVi: 'Chuyển động quanh khối tâm chung (CoM) & quỹ đạo từng vật thể',
    subtitleEn: 'Mutual center-of-mass motion and coupled individual trajectories',
  },
  {
    id: 'orbital',
    code: 'NB-02',
    titleVi: 'Cơ học quỹ đạo',
    titleEn: 'Orbital Mechanics',
    subtitleVi: 'Quỹ đạo tròn, elip và thoát ly parabol/hyperbol theo vận tốc ban đầu',
    subtitleEn: 'Circular, elliptical & unbound hyperbolic orbits controlled by v₀ and r₀',
  },
  {
    id: 'multibody',
    code: 'NB-03',
    titleVi: 'Hệ nhiều vật thể',
    titleEn: 'Multi-Body System',
    subtitleVi: 'Tương tác hấp dẫn đồng thời nhiều thiên thể (Hệ 4 vật & Quỹ đạo số 8)',
    subtitleEn: 'Simultaneous N-body gravitational coupling (4-body system & Figure-8 choreography)',
  },
  {
    id: 'vectors',
    code: 'NB-04',
    titleVi: 'Tương tác hấp dẫn (F, a, v)',
    titleEn: 'Gravitational Vectors',
    subtitleVi: 'Trực quan hóa vectơ lực F, gia tốc a và vận tốc v khi đổi khối lượng & khoảng cách',
    subtitleEn: 'Live F, a, v vector overlays responding to mass ratios and separation',
  },
  {
    id: 'conservation',
    code: 'NB-05',
    titleVi: 'Năng lượng & Động lượng',
    titleEn: 'Energy & Momentum',
    subtitleVi: 'Theo dõi K, U, E = K + U, L_z, P & so sánh tích phân Verlet với RK4',
    subtitleEn: 'Monitor K, U, E, L_z, P and compare symplectic Verlet vs RK4 energy stability',
  },
  {
    id: 'custom',
    code: 'NB-06',
    titleVi: 'Phòng thí nghiệm điều kiện đầu',
    titleEn: 'Initial Conditions Lab',
    subtitleVi: 'Thêm/xóa/kéo thả thiên thể, chỉnh m, x, y, v_x, v_y & lưu cấu hình riêng',
    subtitleEn: 'Create, drag, and edit bodies freely; save and reload custom orbital configurations',
  },
];

export const NBODY_BY_ID: Record<NBodyLabId, NBodyModeInfo> = {
  twobody: NBODY_MODES[0],
  orbital: NBODY_MODES[1],
  multibody: NBODY_MODES[2],
  vectors: NBODY_MODES[3],
  conservation: NBODY_MODES[4],
  custom: NBODY_MODES[5],
};

const PRESET_STORAGE_KEY = 'physics_lab_nbody_presets_v1';

export function buildPresetBodies(
  labId: NBodyLabId,
  options?: { conic?: OrbitConicPreset; massRatio?: number; separation?: number; figure8?: boolean }
): { G: number; softening: number; dt: number; bodies: NBodyBody[] } {
  const G = 1.0;

  if (labId === 'twobody') {
    const m1 = 10;
    const m2 = options?.massRatio ? Math.max(0.2, Math.min(10, options.massRatio)) : 4.0;
    const sep = options?.separation ?? 2.6;
    const M = m1 + m2;
    const r1 = -(m2 / M) * sep;
    const r2 = (m1 / M) * sep;
    const vOrb = Math.sqrt((G * M) / sep) * 0.92;
    const v1 = -(m2 / M) * vOrb;
    const v2 = (m1 / M) * vOrb;
    return {
      G,
      softening: 0.04,
      dt: 0.008,
      bodies: [
        makeBody('b1', 'Star A', m1, 0.16, r1, 0, 0, v1, '#B45309'),
        makeBody('b2', 'Star B', m2, 0.12, r2, 0, 0, v2, '#1D4ED8'),
      ],
    };
  }

  if (labId === 'orbital') {
    const M = 25;
    const m = 0.05;
    const r = options?.separation ?? 2.4;
    const vCirc = Math.sqrt((G * (M + m)) / r);
    const conic = options?.conic ?? 'elliptical';
    const mult = conic === 'circular' ? 1.0 : conic === 'elliptical' ? 1.18 : 1.48;
    const vy = vCirc * mult;
    return {
      G,
      softening: 0.03,
      dt: 0.006,
      bodies: [
        makeBody('star', 'Primary Mass M', M, 0.2, 0, 0, 0, -(m / M) * vy, '#B45309'),
        makeBody('sat', 'Orbiter m', m, 0.09, r, 0, 0, vy, '#1D4ED8'),
      ],
    };
  }

  if (labId === 'multibody') {
    if (options?.figure8) {
      // Chenciner & Montgomery Figure-8 periodic 3-body solution (G=1, m=1)
      return {
        G: 1.0,
        softening: 0.002,
        dt: 0.004,
        bodies: [
          makeBody('f1', 'Body 1', 1, 0.09, -0.97000436, 0.24308753, 0.466203685, 0.43236573, '#1D4ED8'),
          makeBody('f2', 'Body 2', 1, 0.09, 0.97000436, -0.24308753, 0.466203685, 0.43236573, '#DC2626'),
          makeBody('f3', 'Body 3', 1, 0.09, 0, 0, -0.93240737, -0.86473146, '#0E7E66'),
        ],
      };
    }
    // 4-body Solar-like planar system with zero initial CoM velocity
    const starM = 36;
    const planets = [
      { id: 'p1', name: 'Inner', m: 0.08, r: 1.15, color: '#DC2626', phase: 0.2 },
      { id: 'p2', name: 'Mid', m: 0.35, r: 2.05, color: '#1D4ED8', phase: 2.1 },
      { id: 'p3', name: 'Outer', m: 0.85, r: 3.1, color: '#0E7E66', phase: 4.0 },
    ];
    let pxSum = 0;
    let pySum = 0;
    const pBodies = planets.map((p) => {
      const vc = Math.sqrt((G * starM) / p.r);
      const x = p.r * Math.cos(p.phase);
      const y = p.r * Math.sin(p.phase);
      const vx = -vc * Math.sin(p.phase);
      const vy = vc * Math.cos(p.phase);
      pxSum += p.m * vx;
      pySum += p.m * vy;
      return makeBody(p.id, p.name, p.m, 0.07 + Math.sqrt(p.m) * 0.05, x, y, vx, vy, p.color);
    });
    return {
      G,
      softening: 0.04,
      dt: 0.005,
      bodies: [
        makeBody('sun', 'Central Star', starM, 0.21, 0, 0, -pxSum / starM, -pySum / starM, '#B45309'),
        ...pBodies,
      ],
    };
  }

  if (labId === 'vectors') {
    const m1 = 16;
    const m2 = options?.massRatio ?? 5;
    const r = options?.separation ?? 2.5;
    const vOrb = Math.sqrt((G * (m1 + m2)) / r) * 0.88;
    const M = m1 + m2;
    return {
      G,
      softening: 0.04,
      dt: 0.006,
      bodies: [
        makeBody('v1', 'Body 1', m1, 0.18, -(m2 / M) * r, 0, 0, -(m2 / M) * vOrb, '#B45309'),
        makeBody('v2', 'Body 2', m2, 0.13, (m1 / M) * r, 0, 0, (m1 / M) * vOrb, '#1D4ED8'),
      ],
    };
  }

  if (labId === 'conservation') {
    return {
      G,
      softening: 0.03,
      dt: 0.008,
      bodies: [
        makeBody('c1', 'Star', 22, 0.19, -0.35, 0, 0, -0.62, '#B45309'),
        makeBody('c2', 'Planet A', 2.4, 0.11, 2.05, 0, 0, 3.05, '#1D4ED8'),
        makeBody('c3', 'Planet B', 0.9, 0.09, -1.65, 1.5, -2.1, -1.6, '#0E7E66'),
      ],
    };
  }

  // 'custom' Initial Conditions Lab default
  return {
    G,
    softening: 0.04,
    dt: 0.006,
    bodies: [
      makeBody('u1', 'Central Mass', 20, 0.18, 0, 0, 0, -0.18, '#B45309'),
      makeBody('u2', 'Body A', 1.2, 0.1, 2.2, 0, 0, 3.0, '#1D4ED8'),
      makeBody('u3', 'Body B', 0.5, 0.08, -2.8, 0.5, -0.4, -2.4, '#DC2626'),
    ],
  };
}

export function makeBody(
  id: string,
  name: string,
  mass: number,
  radius: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string
): NBodyBody {
  return {
    id,
    name,
    mass: Math.max(0.01, mass),
    radius,
    x,
    y,
    vx,
    vy,
    ax: 0,
    ay: 0,
    fx: 0,
    fy: 0,
    color,
    trail: [{ x, y }],
  };
}

export function computeForcesAndInvariants(
  bodies: NBodyBody[],
  G: number,
  softening: number,
  time: number,
  initialEnergy?: number
): NBodyInvariants {
  const n = bodies.length;
  for (let i = 0; i < n; i++) {
    bodies[i].fx = 0;
    bodies[i].fy = 0;
  }

  let U = 0;
  const eps2 = softening * softening;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const bi = bodies[i];
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dist2 = dx * dx + dy * dy + eps2;
      const dist = Math.sqrt(dist2);
      const invDist3 = 1 / (dist2 * dist);
      const fMagOverDist = G * bi.mass * bj.mass * invDist3;
      const fx = fMagOverDist * dx;
      const fy = fMagOverDist * dy;

      bi.fx += fx;
      bi.fy += fy;
      bj.fx -= fx;
      bj.fy -= fy;

      U -= (G * bi.mass * bj.mass) / dist;
    }
  }

  let K = 0;
  let px = 0;
  let py = 0;
  let Lz = 0;
  let totalM = 0;
  let mxSum = 0;
  let mySum = 0;

  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    b.ax = b.fx / b.mass;
    b.ay = b.fy / b.mass;
    K += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
    px += b.mass * b.vx;
    py += b.mass * b.vy;
    Lz += b.mass * (b.x * b.vy - b.y * b.vx);
    totalM += b.mass;
    mxSum += b.mass * b.x;
    mySum += b.mass * b.y;
  }

  const E = K + U;
  const E0 = initialEnergy !== undefined ? initialEnergy : E;
  const denom = Math.max(1e-6, Math.abs(E0));

  return {
    time,
    kinetic: K,
    potential: U,
    totalEnergy: E,
    initialEnergy: E0,
    energyDriftRel: Math.abs(E - E0) / denom,
    px,
    py,
    momentumMag: Math.hypot(px, py),
    angularMomentum: Lz,
    comX: totalM > 0 ? mxSum / totalM : 0,
    comY: totalM > 0 ? mySum / totalM : 0,
    comVx: totalM > 0 ? px / totalM : 0,
    comVy: totalM > 0 ? py / totalM : 0,
  };
}

export function createNBodyState(
  labId: NBodyLabId,
  integrator: NBodyIntegrator = 'verlet',
  options?: Parameters<typeof buildPresetBodies>[1]
): NBodyState {
  const cfg = buildPresetBodies(labId, options);
  const inv = computeForcesAndInvariants(cfg.bodies, cfg.G, cfg.softening, 0);
  return {
    labId,
    G: cfg.G,
    softening: cfg.softening,
    dt: cfg.dt,
    integrator,
    bodies: cfg.bodies,
    invariants: inv,
    history: [
      {
        t: 0,
        K: inv.kinetic,
        U: inv.potential,
        E: inv.totalEnergy,
        drift: 0,
        Lz: inv.angularMomentum,
      },
    ],
  };
}

function computeAccelerations(
  pos: Array<{ x: number; y: number; mass: number }>,
  G: number,
  eps2: number
): Array<{ ax: number; ay: number }> {
  const n = pos.length;
  const acc = Array.from({ length: n }, () => ({ ax: 0, ay: 0 }));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = pos[j].x - pos[i].x;
      const dy = pos[j].y - pos[i].y;
      const d2 = dx * dx + dy * dy + eps2;
      const inv3 = 1 / (d2 * Math.sqrt(d2));
      const f = G * inv3;
      acc[i].ax += f * pos[j].mass * dx;
      acc[i].ay += f * pos[j].mass * dy;
      acc[j].ax -= f * pos[i].mass * dx;
      acc[j].ay -= f * pos[i].mass * dy;
    }
  }
  return acc;
}

export function stepNBody(state: NBodyState, substeps = 4): void {
  const { bodies, G, softening, dt, integrator } = state;
  const eps2 = softening * softening;
  const h = dt / Math.max(1, substeps);

  for (let s = 0; s < substeps; s++) {
    if (integrator === 'verlet') {
      // Symplectic Velocity Verlet
      const a0 = computeAccelerations(bodies, G, eps2);
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.x += b.vx * h + 0.5 * a0[i].ax * h * h;
        b.y += b.vy * h + 0.5 * a0[i].ay * h * h;
      }
      const a1 = computeAccelerations(bodies, G, eps2);
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.vx += 0.5 * (a0[i].ax + a1[i].ax) * h;
        b.vy += 0.5 * (a0[i].ay + a1[i].ay) * h;
      }
    } else {
      // Classical RK4 for comparison
      const n = bodies.length;
      const p0 = bodies.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, mass: b.mass }));
      const k1v = computeAccelerations(p0, G, eps2);

      const p2 = p0.map((b, i) => ({
        x: b.x + 0.5 * h * b.vx,
        y: b.y + 0.5 * h * b.vy,
        vx: b.vx + 0.5 * h * k1v[i].ax,
        vy: b.vy + 0.5 * h * k1v[i].ay,
        mass: b.mass,
      }));
      const k2v = computeAccelerations(p2, G, eps2);

      const p3 = p0.map((b, i) => ({
        x: b.x + 0.5 * h * p2[i].vx,
        y: b.y + 0.5 * h * p2[i].vy,
        vx: b.vx + 0.5 * h * k2v[i].ax,
        vy: b.vy + 0.5 * h * k2v[i].ay,
        mass: b.mass,
      }));
      const k3v = computeAccelerations(p3, G, eps2);

      const p4 = p0.map((b, i) => ({
        x: b.x + h * p3[i].vx,
        y: b.y + h * p3[i].vy,
        vx: b.vx + h * k3v[i].ax,
        vy: b.vy + h * k3v[i].ay,
        mass: b.mass,
      }));
      const k4v = computeAccelerations(p4, G, eps2);

      for (let i = 0; i < n; i++) {
        bodies[i].x += (h / 6) * (p0[i].vx + 2 * p2[i].vx + 2 * p3[i].vx + p4[i].vx);
        bodies[i].y += (h / 6) * (p0[i].vy + 2 * p2[i].vy + 2 * p3[i].vy + p4[i].vy);
        bodies[i].vx += (h / 6) * (k1v[i].ax + 2 * k2v[i].ax + 2 * k3v[i].ax + k4v[i].ax);
        bodies[i].vy += (h / 6) * (k1v[i].ay + 2 * k2v[i].ay + 2 * k3v[i].ay + k4v[i].ay);
      }
    }
    state.invariants.time += h;
  }

  state.invariants = computeForcesAndInvariants(
    bodies,
    G,
    softening,
    state.invariants.time,
    state.invariants.initialEnergy
  );

  for (const b of bodies) {
    const last = b.trail[b.trail.length - 1];
    if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 0.025) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 260) b.trail.shift();
    }
  }

  state.history.push({
    t: Number(state.invariants.time.toFixed(3)),
    K: state.invariants.kinetic,
    U: state.invariants.potential,
    E: state.invariants.totalEnergy,
    drift: state.invariants.energyDriftRel,
    Lz: state.invariants.angularMomentum,
  });
  if (state.history.length > 220) {
    state.history.shift();
  }
}

export function loadSavedNBodyPresets(): SavedNBodyPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNBodyPreset(preset: SavedNBodyPreset): SavedNBodyPreset[] {
  const current = loadSavedNBodyPresets().filter((p) => p.id !== preset.id);
  const next = [preset, ...current].slice(0, 12);
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota issues
  }
  return next;
}

export function deleteNBodyPreset(id: string): SavedNBodyPreset[] {
  const next = loadSavedNBodyPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
