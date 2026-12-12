import type {
  CfdFieldView,
  CfdLabId,
  CfdLabModeInfo,
  CfdParams,
  CfdParticle,
  CfdProbeSample,
  CfdProfilePoint,
  CfdSimulationState,
  CfdViscositySnapshot,
} from '../types';

export const CFD_GRID_NX = 76;
export const CFD_GRID_NY = 38;
export const CFD_DOMAIN_LX = 2.0; // m
export const CFD_DOMAIN_HY = 1.0; // m

export const CFD_LAB_MODES: CfdLabModeInfo[] = [
  {
    id: 'flow',
    code: 'CFD-01',
    titleVi: 'Mô phỏng dòng chất lưu',
    titleEn: 'Fluid Flow Simulation',
    subtitleVi: 'Trường vận tốc 2D, hạt đánh dấu chuyển động & điều kiện biên thành ống',
    subtitleEn: '2D Eulerian velocity field, Lagrangian particle tracing & channel boundary conditions',
    defaultFieldView: 'speed',
    defaults: {
      inflowSpeed: 1.2,
      kinematicViscosity: 0.008,
      density: 1000,
      boundaryMode: 'noslip_walls',
      obstacleShape: 'none',
      obstacleX: 0.34,
      obstacleY: 0.5,
      obstacleRadius: 0.12,
      perturbation: 0,
    },
  },
  {
    id: 'pressure',
    code: 'CFD-02',
    titleVi: 'Trường áp suất',
    titleEn: 'Pressure Field',
    subtitleVi: 'Bản đồ phân bố áp suất theo vị trí & điểm đình trệ trước vật cản',
    subtitleEn: 'Spatial pressure colormap, stagnation peak ahead of obstacle & axial pressure gradient',
    defaultFieldView: 'pressure',
    defaults: {
      inflowSpeed: 1.4,
      kinematicViscosity: 0.006,
      density: 1000,
      boundaryMode: 'noslip_walls',
      obstacleShape: 'cylinder',
      obstacleX: 0.32,
      obstacleY: 0.5,
      obstacleRadius: 0.13,
      perturbation: 0,
    },
  },
  {
    id: 'laminar',
    code: 'CFD-03',
    titleVi: 'Dòng chảy tầng (Poiseuille)',
    titleEn: 'Laminar Flow',
    subtitleVi: 'Đường dòng song song ổn định, Re thấp & đối chiếu biên dạng parabol giải tích',
    subtitleEn: 'Steady parallel streamlines at low Reynolds number vs exact Poiseuille parabola',
    defaultFieldView: 'speed',
    defaults: {
      inflowSpeed: 0.45,
      kinematicViscosity: 0.025,
      density: 1000,
      boundaryMode: 'noslip_walls',
      obstacleShape: 'none',
      obstacleX: 0.34,
      obstacleY: 0.5,
      obstacleRadius: 0.1,
      perturbation: 0,
    },
  },
  {
    id: 'turbulence',
    code: 'CFD-04',
    titleVi: 'Minh họa dòng chảy rối',
    titleEn: 'Turbulence Demonstration',
    subtitleVi: 'Bất ổn định tách xoáy Karman trên lưới 2D (phân biệt với DNS/LES kỹ thuật)',
    subtitleEn: 'Coarse-grid 2D shear vortex shedding demo (explicitly distinct from 3D DNS/LES)',
    defaultFieldView: 'vorticity',
    defaults: {
      inflowSpeed: 2.2,
      kinematicViscosity: 0.0012,
      density: 1000,
      boundaryMode: 'freeslip_walls',
      obstacleShape: 'cylinder',
      obstacleX: 0.28,
      obstacleY: 0.5,
      obstacleRadius: 0.12,
      perturbation: 0.14,
    },
  },
  {
    id: 'obstacles',
    code: 'CFD-05',
    titleVi: 'Dòng chảy quanh vật cản',
    titleEn: 'Flow Around Obstacles',
    subtitleVi: 'Thay đổi hình dạng trụ, vuông, cánh khí động & vùng vận tốc cao/thấp – vùng xoáy',
    subtitleEn: 'Adjustable cylinder, square prism & foil obstacle showing wake recirculation & acceleration zones',
    defaultFieldView: 'speed',
    defaults: {
      inflowSpeed: 1.5,
      kinematicViscosity: 0.004,
      density: 1000,
      boundaryMode: 'freeslip_walls',
      obstacleShape: 'airfoil',
      obstacleX: 0.33,
      obstacleY: 0.5,
      obstacleRadius: 0.13,
      perturbation: 0.05,
    },
  },
  {
    id: 'viscosity',
    code: 'CFD-06',
    titleVi: 'Độ nhớt & Lực cản',
    titleEn: 'Viscosity & Drag',
    subtitleVi: 'Đo lực cản thủy động F_D khi thay đổi độ nhớt ν và so sánh đa độ nhớt',
    subtitleEn: 'Quantify viscous + pressure drag F_D across kinematic viscosity regimes',
    defaultFieldView: 'pressure',
    defaults: {
      inflowSpeed: 1.1,
      kinematicViscosity: 0.014,
      density: 1000,
      boundaryMode: 'noslip_walls',
      obstacleShape: 'cylinder',
      obstacleX: 0.34,
      obstacleY: 0.5,
      obstacleRadius: 0.12,
      perturbation: 0,
    },
  },
];

export const CFD_LAB_BY_ID: Record<CfdLabId, CfdLabModeInfo> = {
  flow: CFD_LAB_MODES[0],
  pressure: CFD_LAB_MODES[1],
  laminar: CFD_LAB_MODES[2],
  turbulence: CFD_LAB_MODES[3],
  obstacles: CFD_LAB_MODES[4],
  viscosity: CFD_LAB_MODES[5],
};

export function getDefaultCfdParams(labId: CfdLabId): CfdParams {
  const mode = CFD_LAB_BY_ID[labId];
  return {
    labId,
    inflowSpeed: mode.defaults.inflowSpeed ?? 1.2,
    kinematicViscosity: mode.defaults.kinematicViscosity ?? 0.008,
    density: mode.defaults.density ?? 1000,
    boundaryMode: mode.defaults.boundaryMode ?? 'noslip_walls',
    obstacleShape: mode.defaults.obstacleShape ?? 'none',
    obstacleX: mode.defaults.obstacleX ?? 0.34,
    obstacleY: mode.defaults.obstacleY ?? 0.5,
    obstacleRadius: mode.defaults.obstacleRadius ?? 0.12,
    perturbation: mode.defaults.perturbation ?? 0,
  };
}

function idx(i: number, j: number, nx: number): number {
  return j * nx + i;
}

export function buildSolidMask(state: CfdSimulationState): void {
  const { nx, ny, dx, dy, lx, hy, params, solidMask } = state;
  const cx = params.obstacleX * lx;
  const cy = params.obstacleY * hy;
  const r = params.obstacleRadius;

  for (let j = 0; j < ny; j++) {
    const y = (j + 0.5) * dy;
    for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * dx;
      const k = idx(i, j, nx);

      // Walls at j=0 and j=ny-1
      if (j === 0 || j === ny - 1) {
        solidMask[k] = 2;
        continue;
      }

      if (params.obstacleShape === 'none') {
        solidMask[k] = 0;
        continue;
      }

      let inside = false;
      if (params.obstacleShape === 'cylinder') {
        inside = (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
      } else if (params.obstacleShape === 'square') {
        inside = Math.abs(x - cx) <= r * 0.92 && Math.abs(y - cy) <= r * 0.92;
      } else if (params.obstacleShape === 'airfoil') {
        // Symmetric NACA-like streamlined body: x in [cx - 1.5r, cx + 1.8r]
        const chord = r * 3.2;
        const x0 = cx - r * 1.3;
        const xi = (x - x0) / chord;
        if (xi >= 0 && xi <= 1) {
          const halfThick =
            5 *
            (0.28 * r * 2.2) *
            (0.2969 * Math.sqrt(xi) -
              0.126 * xi -
              0.3516 * xi * xi +
              0.2843 * xi * xi * xi -
              0.1015 * xi * xi * xi * xi);
          inside = Math.abs(y - cy) <= halfThick;
        }
      }

      solidMask[k] = inside ? 1 : 0;
    }
  }
}

function createParticles(count: number, lx: number, hy: number): CfdParticle[] {
  const list: CfdParticle[] = [];
  for (let k = 0; k < count; k++) {
    const seed = (k * 0.61803398875) % 1;
    const seedY = ((k * 0.38196601125 + 0.17) % 1) * 0.86 + 0.07;
    list.push({
      x: seed * lx * 0.96,
      y: seedY * hy,
      age: (k % 90) * 0.02,
      life: 2.2 + (k % 7) * 0.35,
    });
  }
  return list;
}

interface MacFaces {
  uFace: Float64Array; // (nx + 1) * ny
  vFace: Float64Array; // nx * (ny + 1)
  uFacePrev: Float64Array;
  vFacePrev: Float64Array;
}

const macFacesMap = new WeakMap<CfdSimulationState, MacFaces>();

function getMacFaces(state: CfdSimulationState): MacFaces {
  let faces = macFacesMap.get(state);
  if (!faces) {
    faces = {
      uFace: new Float64Array((state.nx + 1) * state.ny),
      vFace: new Float64Array(state.nx * (state.ny + 1)),
      uFacePrev: new Float64Array((state.nx + 1) * state.ny),
      vFacePrev: new Float64Array(state.nx * (state.ny + 1)),
    };
    macFacesMap.set(state, faces);
  }
  return faces;
}

function fIdx(i: number, j: number, nx: number): number {
  return j * (nx + 1) + i;
}

function gIdx(i: number, j: number, nx: number): number {
  return j * nx + i;
}

function syncCellCenteredVelocities(state: CfdSimulationState, faces: MacFaces): void {
  const { nx, ny, u, v, solidMask, params } = state;
  const { uFace, vFace } = faces;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j, nx);
      if (solidMask[k] === 1 || (solidMask[k] === 2 && params.boundaryMode === 'noslip_walls')) {
        u[k] = 0;
        v[k] = 0;
      } else if (solidMask[k] === 2) {
        const jIn = j === 0 ? 1 : ny - 2;
        u[k] = 0.5 * (uFace[fIdx(i, jIn, nx)] + uFace[fIdx(i + 1, jIn, nx)]);
        v[k] = 0;
      } else {
        u[k] = 0.5 * (uFace[fIdx(i, j, nx)] + uFace[fIdx(i + 1, j, nx)]);
        v[k] = 0.5 * (vFace[gIdx(i, j, nx)] + vFace[gIdx(i, j + 1, nx)]);
      }
    }
  }
}

export function createCfdSimulation(params: CfdParams, warmupSteps = 18): CfdSimulationState {
  const nx = CFD_GRID_NX;
  const ny = CFD_GRID_NY;
  const lx = CFD_DOMAIN_LX;
  const hy = CFD_DOMAIN_HY;
  const dx = lx / nx;
  const dy = hy / ny;
  const size = nx * ny;

  const state: CfdSimulationState = {
    nx,
    ny,
    lx,
    hy,
    dx,
    dy,
    params: { ...params },
    u: new Float64Array(size),
    v: new Float64Array(size),
    uPrev: new Float64Array(size),
    vPrev: new Float64Array(size),
    p: new Float64Array(size),
    pPhys: new Float64Array(size),
    div: new Float64Array(size),
    curl: new Float64Array(size),
    dye: new Float64Array(size),
    dyePrev: new Float64Array(size),
    solidMask: new Uint8Array(size),
    particles: createParticles(320, lx, hy),
    telemetry: {
      simTime: 0,
      steps: 0,
      reynolds: 0,
      cfl: 0,
      maxDiv: 0,
      maxSpeed: params.inflowSpeed,
      pMin: 0,
      pMax: 0,
      pressureDrop: 0,
      dragForce: 0,
      liftForce: 0,
      dragCoeff: 0,
      regimeVi: 'Khởi tạo',
      regimeEn: 'Initializing',
    },
    history: [],
  };

  buildSolidMask(state);
  initializeChannelVelocities(state);
  for (let s = 0; s < warmupSteps; s++) {
    stepNavierStokes(state, 0.016);
  }
  return state;
}

function initializeChannelVelocities(state: CfdSimulationState): void {
  const { nx, ny, dye, solidMask, params } = state;
  const faces = getMacFaces(state);
  const { uFace, vFace } = faces;

  uFace.fill(0);
  vFace.fill(0);

  for (let j = 0; j < ny; j++) {
    const yn = j / (ny - 1);
    const wallFactor =
      params.boundaryMode === 'noslip_walls' ? 4 * yn * (1 - yn) * 1.15 : 1.0;
    for (let i = 0; i <= nx; i++) {
      const leftSolid = i > 0 ? solidMask[idx(i - 1, j, nx)] !== 0 : solidMask[idx(0, j, nx)] !== 0;
      const rightSolid = i < nx ? solidMask[idx(i, j, nx)] !== 0 : solidMask[idx(nx - 1, j, nx)] !== 0;
      if (leftSolid || rightSolid) {
        uFace[fIdx(i, j, nx)] = 0;
      } else {
        uFace[fIdx(i, j, nx)] = params.inflowSpeed * Math.max(0.05, wallFactor);
      }
    }
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j, nx);
      if (solidMask[k] === 1 || (params.boundaryMode === 'noslip_walls' && solidMask[k] === 2)) {
        dye[k] = 0;
      } else {
        dye[k] = Math.abs(yn - 0.5) < 0.22 ? 0.9 : 0.2;
      }
    }
  }

  syncCellCenteredVelocities(state, faces);
}

export function updateCfdParams(state: CfdSimulationState, nextParams: CfdParams): void {
  const prev = state.params;
  const geometryChanged =
    prev.obstacleShape !== nextParams.obstacleShape ||
    Math.abs(prev.obstacleX - nextParams.obstacleX) > 1e-6 ||
    Math.abs(prev.obstacleY - nextParams.obstacleY) > 1e-6 ||
    Math.abs(prev.obstacleRadius - nextParams.obstacleRadius) > 1e-6 ||
    prev.boundaryMode !== nextParams.boundaryMode;

  state.params = { ...nextParams };
  if (geometryChanged) {
    buildSolidMask(state);
    const faces = getMacFaces(state);
    enforceFaceBoundaries(faces.uFace, faces.vFace, state.solidMask, state.nx, state.ny, state.params, state.telemetry.simTime);
    syncCellCenteredVelocities(state, faces);
  }
}

function enforceFaceBoundaries(
  uFace: Float64Array,
  vFace: Float64Array,
  solidMask: Uint8Array,
  nx: number,
  ny: number,
  params: CfdParams,
  simTime: number
): void {
  // 1. Inlet faces (i = 0) & Outlet faces (i = nx)
  let inFlux = 0;
  let outFlux = 0;
  let openOutCount = 0;

  for (let j = 1; j < ny - 1; j++) {
    const uIn = solidMask[idx(0, j, nx)] === 1 ? 0 : params.inflowSpeed;
    uFace[fIdx(0, j, nx)] = uIn;
    inFlux += uIn;

    if (solidMask[idx(nx - 1, j, nx)] === 0) {
      const uOut = Math.max(-0.15 * params.inflowSpeed, uFace[fIdx(nx - 1, j, nx)]);
      uFace[fIdx(nx, j, nx)] = uOut;
      outFlux += uOut;
      openOutCount++;
    } else {
      uFace[fIdx(nx, j, nx)] = 0;
    }

    if (params.perturbation > 0 && solidMask[idx(0, j, nx)] === 0) {
      const yn = j / ny;
      vFace[gIdx(0, j, nx)] =
        params.perturbation *
        params.inflowSpeed *
        Math.sin(2.5 * simTime + yn * Math.PI * 2) *
        Math.exp(-Math.pow((yn - 0.5) / 0.25, 2));
    }
  }

  // Enforce global mass conservation across outlet so Neumann-Dirichlet Poisson is strictly solvable
  if (openOutCount > 0) {
    const corr = (inFlux - outFlux) / openOutCount;
    for (let j = 1; j < ny - 1; j++) {
      if (solidMask[idx(nx - 1, j, nx)] === 0) {
        uFace[fIdx(nx, j, nx)] += corr;
      }
    }
  }

  // 2. Top & bottom channel wall faces (j = 0, j = ny - 1 are wall cells)
  for (let i = 0; i <= nx; i++) {
    uFace[fIdx(i, 0, nx)] = 0;
    uFace[fIdx(i, ny - 1, nx)] = 0;
  }
  for (let i = 0; i < nx; i++) {
    vFace[gIdx(i, 0, nx)] = 0;
    vFace[gIdx(i, 1, nx)] = 0;
    vFace[gIdx(i, ny - 1, nx)] = 0;
    vFace[gIdx(i, ny, nx)] = 0;
  }

  // 3. Solid obstacle impermeability on all adjacent faces
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx; i++) {
      if (solidMask[idx(i - 1, j, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
        uFace[fIdx(i, j, nx)] = 0;
      }
    }
  }
  for (let j = 1; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (solidMask[idx(i, j - 1, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
        vFace[gIdx(i, j, nx)] = 0;
      }
    }
  }
}

function diffuseFaces(
  faces: MacFaces,
  solidMask: Uint8Array,
  nx: number,
  ny: number,
  nu: number,
  dt: number,
  dx: number,
  dy: number,
  freeSlipWalls: boolean,
  iterations = 12
): void {
  const a = (dt * nu) / (dx * dy);
  const { uFace, vFace, uFacePrev, vFacePrev } = faces;
  if (a <= 1e-10) return;

  uFacePrev.set(uFace);
  vFacePrev.set(vFace);
  const invDiag = 1 / (1 + 4 * a);

  for (let iter = 0; iter < iterations; iter++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx; i++) {
        if (solidMask[idx(i - 1, j, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
          uFace[fIdx(i, j, nx)] = 0;
          continue;
        }
        const fi = fIdx(i, j, nx);
        const uL = uFace[fIdx(i - 1, j, nx)];
        const uR = uFace[fIdx(i + 1, j, nx)];
        const uD = freeSlipWalls && j === 1 ? uFace[fi] : uFace[fIdx(i, j - 1, nx)];
        const uU = freeSlipWalls && j === ny - 2 ? uFace[fi] : uFace[fIdx(i, j + 1, nx)];
        uFace[fi] = (uFacePrev[fi] + a * (uL + uR + uD + uU)) * invDiag;
      }
    }

    for (let j = 2; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        if (solidMask[idx(i, j - 1, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
          vFace[gIdx(i, j, nx)] = 0;
          continue;
        }
        const gi = gIdx(i, j, nx);
        const vL = vFace[gIdx(i - 1, j, nx)];
        const vR = vFace[gIdx(i + 1, j, nx)];
        const vD = vFace[gIdx(i, j - 1, nx)];
        const vU = vFace[gIdx(i, j + 1, nx)];
        vFace[gi] = (vFacePrev[gi] + a * (vL + vR + vD + vU)) * invDiag;
      }
    }
  }
}

function sampleFaceU(uFace: Float64Array, nx: number, ny: number, gx: number, gy: number): number {
  const x = Math.max(0, Math.min(nx, gx));
  const y = Math.max(0.5, Math.min(ny - 1.5, gy));
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  const i1 = Math.min(nx, i0 + 1);
  const j1 = Math.min(ny - 1, j0 + 1);
  const sx = x - i0;
  const sy = y - j0;
  return (
    (1 - sy) * ((1 - sx) * uFace[fIdx(i0, j0, nx)] + sx * uFace[fIdx(i1, j0, nx)]) +
    sy * ((1 - sx) * uFace[fIdx(i0, j1, nx)] + sx * uFace[fIdx(i1, j1, nx)])
  );
}

function sampleFaceV(vFace: Float64Array, nx: number, ny: number, gx: number, gy: number): number {
  const x = Math.max(0.5, Math.min(nx - 1.5, gx));
  const y = Math.max(0, Math.min(ny, gy));
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  const i1 = Math.min(nx - 1, i0 + 1);
  const j1 = Math.min(ny, j0 + 1);
  const sx = x - i0;
  const sy = y - j0;
  return (
    (1 - sy) * ((1 - sx) * vFace[gIdx(i0, j0, nx)] + sx * vFace[gIdx(i1, j0, nx)]) +
    sy * ((1 - sx) * vFace[gIdx(i0, j1, nx)] + sx * vFace[gIdx(i1, j1, nx)])
  );
}

function sampleBilinear(field: Float64Array, nx: number, ny: number, gx: number, gy: number): number {
  const x = Math.max(0.5, Math.min(nx - 1.5, gx));
  const y = Math.max(0.5, Math.min(ny - 1.5, gy));
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  const i1 = Math.min(nx - 1, i0 + 1);
  const j1 = Math.min(ny - 1, j0 + 1);
  const sx = x - i0;
  const sy = y - j0;

  const v00 = field[idx(i0, j0, nx)];
  const v10 = field[idx(i1, j0, nx)];
  const v01 = field[idx(i0, j1, nx)];
  const v11 = field[idx(i1, j1, nx)];

  return (1 - sy) * ((1 - sx) * v00 + sx * v10) + sy * ((1 - sx) * v01 + sx * v11);
}

function advectFaces(
  faces: MacFaces,
  solidMask: Uint8Array,
  nx: number,
  ny: number,
  dt: number,
  dx: number,
  dy: number
): void {
  const { uFace, vFace, uFacePrev, vFacePrev } = faces;
  uFacePrev.set(uFace);
  vFacePrev.set(vFace);

  // Advect uFace at (i, j + 0.5) in grid coordinates
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx; i++) {
      if (solidMask[idx(i - 1, j, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
        uFace[fIdx(i, j, nx)] = 0;
        continue;
      }
      const uAtFace = uFacePrev[fIdx(i, j, nx)];
      const vAtFace = 0.25 * (
        vFacePrev[gIdx(i - 1, j, nx)] +
        vFacePrev[gIdx(i, j, nx)] +
        vFacePrev[gIdx(i - 1, j + 1, nx)] +
        vFacePrev[gIdx(i, j + 1, nx)]
      );
      const bx = i - (uAtFace * dt) / dx;
      const by = j - (vAtFace * dt) / dy;
      uFace[fIdx(i, j, nx)] = sampleFaceU(uFacePrev, nx, ny, bx, by);
    }
  }

  // Advect vFace at (i + 0.5, j) in grid coordinates
  for (let j = 2; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      if (solidMask[idx(i, j - 1, nx)] !== 0 || solidMask[idx(i, j, nx)] !== 0) {
        vFace[gIdx(i, j, nx)] = 0;
        continue;
      }
      const uAtFace = 0.25 * (
        uFacePrev[fIdx(i, j - 1, nx)] +
        uFacePrev[fIdx(i + 1, j - 1, nx)] +
        uFacePrev[fIdx(i, j, nx)] +
        uFacePrev[fIdx(i + 1, j, nx)]
      );
      const vAtFace = vFacePrev[gIdx(i, j, nx)];
      const bx = i - (uAtFace * dt) / dx;
      const by = j - (vAtFace * dt) / dy;
      vFace[gIdx(i, j, nx)] = sampleFaceV(vFacePrev, nx, ny, bx, by);
    }
  }
}

function projectIncompressibleMAC(
  faces: MacFaces,
  p: Float64Array,
  div: Float64Array,
  solidMask: Uint8Array,
  nx: number,
  ny: number,
  dx: number,
  dy: number
): number {
  const { uFace, vFace } = faces;
  const invDx = 1 / dx;
  const invDy = 1 / dy;
  const invDx2 = invDx * invDx;
  const invDy2 = invDy * invDy;

  // 1. Exact cell-face divergence for every fluid cell (including i=0 and i=nx-1)
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j, nx);
      if (solidMask[k] !== 0) {
        div[k] = 0;
        p[k] = 0;
        continue;
      }
      div[k] =
        (uFace[fIdx(i + 1, j, nx)] - uFace[fIdx(i, j, nx)]) * invDx +
        (vFace[gIdx(i, j + 1, nx)] - vFace[gIdx(i, j, nx)]) * invDy;
    }
  }

  // 2. Red-Black Gauss-Seidel SOR on exact fluid-neighbor Poisson stencil
  // Outlet boundary outside i = nx - 1 acts as Dirichlet p_out = 0 so outlet flux adapts cleanly
  const omega = 1.74;
  const iterations = 26;

  for (let iter = 0; iter < iterations; iter++) {
    for (let parity = 0; parity < 2; parity++) {
      for (let j = 1; j < ny - 1; j++) {
        const iStart = (j + parity) & 1;
        for (let i = iStart; i < nx; i += 2) {
          const k = idx(i, j, nx);
          if (solidMask[k] !== 0) continue;

          let sumNbr = 0;
          let diag = 0;

          if (i > 0 && solidMask[idx(i - 1, j, nx)] === 0) {
            sumNbr += p[idx(i - 1, j, nx)] * invDx2;
            diag += invDx2;
          }
          if (i < nx - 1) {
            if (solidMask[idx(i + 1, j, nx)] === 0) {
              sumNbr += p[idx(i + 1, j, nx)] * invDx2;
              diag += invDx2;
            }
          } else {
            // Outlet face i = nx has Dirichlet p = 0
            diag += invDx2;
          }

          if (solidMask[idx(i, j - 1, nx)] === 0) {
            sumNbr += p[idx(i, j - 1, nx)] * invDy2;
            diag += invDy2;
          }
          if (solidMask[idx(i, j + 1, nx)] === 0) {
            sumNbr += p[idx(i, j + 1, nx)] * invDy2;
            diag += invDy2;
          }

          if (diag > 0) {
            const target = (sumNbr - div[k]) / diag;
            p[k] += omega * (target - p[k]);
          }
        }
      }
    }
  }

  // Mirror pressure into wall rows for smooth boundary rendering
  for (let i = 0; i < nx; i++) {
    p[idx(i, 0, nx)] = p[idx(i, 1, nx)];
    p[idx(i, ny - 1, nx)] = p[idx(i, ny - 2, nx)];
  }

  // 3. Subtract exact normal pressure gradient on fluid-fluid and outlet faces
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx; i++) {
      if (solidMask[idx(i - 1, j, nx)] === 0 && solidMask[idx(i, j, nx)] === 0) {
        uFace[fIdx(i, j, nx)] -= (p[idx(i, j, nx)] - p[idx(i - 1, j, nx)]) * invDx;
      }
    }
    if (solidMask[idx(nx - 1, j, nx)] === 0) {
      uFace[fIdx(nx, j, nx)] -= (0 - p[idx(nx - 1, j, nx)]) * invDx;
    }
  }

  for (let j = 2; j < ny - 1; j++) {
    for (let i = 0; i < nx; i++) {
      if (solidMask[idx(i, j - 1, nx)] === 0 && solidMask[idx(i, j, nx)] === 0) {
        vFace[gIdx(i, j, nx)] -= (p[idx(i, j, nx)] - p[idx(i, j - 1, nx)]) * invDy;
      }
    }
  }

  // 4. Measure true post-projection divergence across all fluid cells
  let maxDiv = 0;
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j, nx);
      if (solidMask[k] !== 0) continue;
      const d = Math.abs(
        (uFace[fIdx(i + 1, j, nx)] - uFace[fIdx(i, j, nx)]) * invDx +
          (vFace[gIdx(i, j + 1, nx)] - vFace[gIdx(i, j, nx)]) * invDy
      );
      div[k] = d;
      if (d > maxDiv) maxDiv = d;
    }
  }
  return maxDiv;
}

export function stepNavierStokes(state: CfdSimulationState, dtFrame = 0.016): void {
  const { nx, ny, dx, dy, lx, hy, params, u, v, p, pPhys, div, curl, solidMask } = state;
  const faces = getMacFaces(state);

  let maxSpeedPre = params.inflowSpeed * 2.2;
  for (let k = 0; k < nx * ny; k++) {
    const sp = Math.hypot(u[k], v[k]);
    if (sp > maxSpeedPre) maxSpeedPre = sp;
  }

  const minDx = Math.min(dx, dy);
  const rawCfl = (maxSpeedPre * dtFrame) / minDx;
  const substeps = Math.max(1, Math.min(18, Math.ceil(rawCfl / 0.5)));
  const subDt = dtFrame / substeps;

  let lastDiv = 0;
  for (let s = 0; s < substeps; s++) {
    state.telemetry.simTime += subDt;
    state.telemetry.steps += 1;

    enforceFaceBoundaries(faces.uFace, faces.vFace, solidMask, nx, ny, params, state.telemetry.simTime);

    // 1. Implicit viscous diffusion
    diffuseFaces(
      faces,
      solidMask,
      nx,
      ny,
      params.kinematicViscosity,
      subDt,
      dx,
      dy,
      params.boundaryMode === 'freeslip_walls',
      12
    );
    enforceFaceBoundaries(faces.uFace, faces.vFace, solidMask, nx, ny, params, state.telemetry.simTime);

    // 2. Semi-Lagrangian advection on staggered faces
    advectFaces(faces, solidMask, nx, ny, subDt, dx, dy);
    enforceFaceBoundaries(faces.uFace, faces.vFace, solidMask, nx, ny, params, state.telemetry.simTime);

    // 3. Exact MAC Helmholtz-Hodge projection
    lastDiv = projectIncompressibleMAC(faces, p, div, solidMask, nx, ny, dx, dy);
  }

  syncCellCenteredVelocities(state, faces);

  // Convert potential p to physical Pascals: p_phys = rho * p / subDt
  const pScale = params.density / Math.max(1e-5, subDt);
  let pMin = Infinity;
  let pMax = -Infinity;
  let maxSpeed = 0;

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j, nx);
      const phys = p[k] * pScale;
      pPhys[k] = phys;

      if (solidMask[k] === 0) {
        if (phys < pMin) pMin = phys;
        if (phys > pMax) pMax = phys;
        const sp = Math.hypot(u[k], v[k]);
        if (sp > maxSpeed && Number.isFinite(sp)) maxSpeed = sp;
      }

      if (i > 0 && i < nx - 1 && j > 0 && j < ny - 1 && solidMask[k] === 0) {
        const dvdx = (v[idx(i + 1, j, nx)] - v[idx(i - 1, j, nx)]) / (2 * dx);
        const dudy = (u[idx(i, j + 1, nx)] - u[idx(i, j - 1, nx)]) / (2 * dy);
        curl[k] = dvdx - dudy;
      } else {
        curl[k] = 0;
      }
    }
  }

  if (!Number.isFinite(pMin)) pMin = 0;
  if (!Number.isFinite(pMax)) pMax = 0;

  // Integrate hydrodynamic drag & lift around solid obstacle + viscous shear
  let dragPressure = 0;
  let liftPressure = 0;
  let dragViscous = 0;
  const mu = params.density * params.kinematicViscosity;

  if (params.obstacleShape !== 'none') {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const k = idx(i, j, nx);
        if (solidMask[k] !== 1) continue;
        // Check 4 fluid neighbors
        const kL = idx(i - 1, j, nx);
        const kR = idx(i + 1, j, nx);
        const kD = idx(i, j - 1, nx);
        const kU = idx(i, j + 1, nx);

        if (solidMask[kL] === 0) dragPressure += pPhys[kL] * dy;
        if (solidMask[kR] === 0) dragPressure -= pPhys[kR] * dy;
        if (solidMask[kD] === 0) {
          liftPressure += pPhys[kD] * dx;
          dragViscous += mu * (u[kD] / dy) * dx;
        }
        if (solidMask[kU] === 0) {
          liftPressure -= pPhys[kU] * dx;
          dragViscous += mu * (u[kU] / dy) * dx;
        }
      }
    }
  } else {
    // Channel wall shear drag when no obstacle is placed (no-slip)
    if (params.boundaryMode === 'noslip_walls') {
      for (let i = 1; i < nx - 1; i++) {
        dragViscous +=
          mu * ((Math.abs(u[idx(i, 1, nx)]) + Math.abs(u[idx(i, ny - 2, nx)])) / dy) * dx;
      }
    }
  }

  const totalDrag = Math.max(0, dragPressure + dragViscous);
  const charLength = params.obstacleShape === 'none' ? hy : 2 * params.obstacleRadius;
  const reynolds = (params.inflowSpeed * charLength) / Math.max(1e-6, params.kinematicViscosity);
  const dynPressure = 0.5 * params.density * params.inflowSpeed * params.inflowSpeed;
  const dragCoeff =
    dynPressure > 1e-6 && charLength > 1e-6 ? totalDrag / (dynPressure * charLength) : 0;

  // Channel pressure drop inlet vs outlet centerline average
  let pInSum = 0;
  let pOutSum = 0;
  let cnt = 0;
  for (let j = 2; j < ny - 2; j++) {
    pInSum += pPhys[idx(2, j, nx)];
    pOutSum += pPhys[idx(nx - 3, j, nx)];
    cnt++;
  }
  const pressureDrop = cnt > 0 ? pInSum / cnt - pOutSum / cnt : 0;

  // Advect Lagrangian tracer particles
  for (const pt of state.particles) {
    const gx = pt.x / dx - 0.5;
    const gy = pt.y / dy - 0.5;
    const vx = sampleBilinear(u, nx, ny, gx, gy);
    const vy = sampleBilinear(v, nx, ny, gx, gy);

    pt.x += vx * dtFrame;
    pt.y += vy * dtFrame;
    pt.age += dtFrame;

    const gi = Math.max(0, Math.min(nx - 1, Math.floor(pt.x / dx)));
    const gj = Math.max(0, Math.min(ny - 1, Math.floor(pt.y / dy)));
    const hitSolid = solidMask[idx(gi, gj, nx)] === 1;

    if (pt.x >= lx - dx || pt.x < 0 || pt.y <= dy * 0.5 || pt.y >= hy - dy * 0.5 || pt.age > pt.life || hitSolid) {
      pt.x = dx * (0.2 + ((pt.age * 17.3) % 1) * 1.4);
      pt.y = hy * (0.06 + ((pt.y * 1.71 + pt.age * 0.37) % 0.88));
      pt.age = 0;
    }
  }

  let regimeVi = 'Chuyển tiếp / Dòng có xoáy';
  let regimeEn = 'Transitional / Wake Vorticity';
  if (reynolds < 120) {
    regimeVi = 'Dòng chảy tầng ổn định (Laminar)';
    regimeEn = 'Steady Laminar Flow';
  } else if (reynolds > 800 && params.obstacleShape !== 'none') {
    regimeVi = 'Bất ổn định tách xoáy (Demo 2D)';
    regimeEn = 'Vortical Shedding Demo (2D)';
  }

  state.telemetry = {
    simTime: state.telemetry.simTime,
    steps: state.telemetry.steps,
    reynolds,
    cfl: (maxSpeed * subDt) / minDx,
    maxDiv: lastDiv,
    maxSpeed,
    pMin,
    pMax,
    pressureDrop,
    dragForce: totalDrag,
    liftForce: liftPressure,
    dragCoeff,
    regimeVi,
    regimeEn,
  };

  if (state.telemetry.steps % 3 === 0) {
    state.history.push({
      t: Number(state.telemetry.simTime.toFixed(3)),
      maxSpeed: Number(maxSpeed.toFixed(4)),
      dragForce: Number(totalDrag.toFixed(4)),
      pressureDrop: Number(pressureDrop.toFixed(3)),
      maxDiv: Number(lastDiv.toFixed(5)),
    });
    if (state.history.length > 160) {
      state.history.shift();
    }
  }
}

export function probeCfdField(state: CfdSimulationState, x: number, y: number): CfdProbeSample {
  const { nx, ny, dx, dy, lx, hy, u, v, pPhys, curl, solidMask } = state;
  const cx = Math.max(0, Math.min(lx, x));
  const cy = Math.max(0, Math.min(hy, y));
  const gx = cx / dx - 0.5;
  const gy = cy / dy - 0.5;
  const gi = Math.max(0, Math.min(nx - 1, Math.round(gx)));
  const gj = Math.max(0, Math.min(ny - 1, Math.round(gy)));
  const inSolid = solidMask[idx(gi, gj, nx)] !== 0;

  if (inSolid) {
    return { x: cx, y: cy, u: 0, v: 0, speed: 0, pressure: 0, vorticity: 0, inSolid: true };
  }
  const uVal = sampleBilinear(u, nx, ny, gx, gy);
  const vVal = sampleBilinear(v, nx, ny, gx, gy);
  const pVal = sampleBilinear(pPhys, nx, ny, gx, gy);
  const wVal = sampleBilinear(curl, nx, ny, gx, gy);
  return {
    x: cx,
    y: cy,
    u: uVal,
    v: vVal,
    speed: Math.hypot(uVal, vVal),
    pressure: pVal,
    vorticity: wVal,
    inSolid: false,
  };
}

export function sampleCfdVelocityInto(
  state: CfdSimulationState,
  x: number,
  y: number,
  out: [number, number]
): boolean {
  const { nx, ny, dx, dy, lx, hy, u, v, solidMask } = state;
  const cx = x < 0 ? 0 : x > lx ? lx : x;
  const cy = y < 0 ? 0 : y > hy ? hy : y;
  const gx = cx / dx - 0.5;
  const gy = cy / dy - 0.5;
  const gi = Math.max(0, Math.min(nx - 1, Math.round(gx)));
  const gj = Math.max(0, Math.min(ny - 1, Math.round(gy)));
  if (solidMask[idx(gi, gj, nx)] !== 0) {
    out[0] = 0;
    out[1] = 0;
    return false;
  }
  out[0] = sampleBilinear(u, nx, ny, gx, gy);
  out[1] = sampleBilinear(v, nx, ny, gx, gy);
  return true;
}

export function extractCrossSectionProfile(
  state: CfdSimulationState,
  xFraction = 0.82
): CfdProfilePoint[] {
  const { nx, ny, dy, u, params } = state;
  const col = Math.max(2, Math.min(nx - 3, Math.floor(nx * xFraction)));
  const pts: CfdProfilePoint[] = [];

  // Mean cross-sectional speed for Poiseuille flux matching
  let uMean = 0;
  let fluidCount = 0;
  for (let j = 1; j < ny - 1; j++) {
    uMean += u[idx(col, j, nx)];
    fluidCount++;
  }
  uMean = fluidCount > 0 ? uMean / fluidCount : params.inflowSpeed;

  for (let j = 0; j < ny; j++) {
    const y = (j + 0.5) * dy;
    const yn = y / state.hy;
    const uPoiseuille =
      params.boundaryMode === 'noslip_walls'
        ? 6 * uMean * yn * (1 - yn)
        : uMean;
    pts.push({
      y: Number(y.toFixed(3)),
      uNumeric: Number(u[idx(col, j, nx)].toFixed(4)),
      uPoiseuille: Number(Math.max(0, uPoiseuille).toFixed(4)),
    });
  }
  return pts;
}

export function computeStreamlines(state: CfdSimulationState, count = 11): Array<Array<{ x: number; y: number }>> {
  const { nx, ny, dx, dy, lx, hy, u, v, solidMask } = state;
  const lines: Array<Array<{ x: number; y: number }>> = [];
  const stepDist = dx * 0.6;
  const maxSteps = 180;

  for (let s = 0; s < count; s++) {
    let px = dx * 0.6;
    let py = ((s + 0.7) / (count + 0.4)) * hy;
    const path: Array<{ x: number; y: number }> = [{ x: px, y: py }];

    for (let step = 0; step < maxSteps; step++) {
      const gx = px / dx - 0.5;
      const gy = py / dy - 0.5;
      const ux = sampleBilinear(u, nx, ny, gx, gy);
      const vy = sampleBilinear(v, nx, ny, gx, gy);
      const mag = Math.hypot(ux, vy);
      if (mag < 1e-4) break;

      px += (ux / mag) * stepDist;
      py += (vy / mag) * stepDist;
      if (px >= lx - dx * 0.5 || px < 0 || py <= dy * 0.5 || py >= hy - dy * 0.5) break;

      const gi = Math.max(0, Math.min(nx - 1, Math.floor(px / dx)));
      const gj = Math.max(0, Math.min(ny - 1, Math.floor(py / dy)));
      if (solidMask[idx(gi, gj, nx)] === 1) break;

      path.push({ x: px, y: py });
    }
    if (path.length >= 2) lines.push(path);
  }
  return lines;
}

export function runViscositySweepComparison(baseParams: CfdParams): CfdViscositySnapshot[] {
  const presets = [
    { id: 'low', labelVi: 'Độ nhớt thấp (Nước / Khí)', labelEn: 'Low Viscosity', nu: 0.002 },
    { id: 'mid', labelVi: 'Độ nhớt trung bình (Dầu nhẹ)', labelEn: 'Medium Viscosity', nu: 0.012 },
    { id: 'high', labelVi: 'Độ nhớt cao (Glycerin)', labelEn: 'High Viscosity', nu: 0.04 },
  ];

  return presets.map((p) => {
    const sim = createCfdSimulation(
      {
        ...baseParams,
        obstacleShape: baseParams.obstacleShape === 'none' ? 'cylinder' : baseParams.obstacleShape,
        kinematicViscosity: p.nu,
      },
      6
    );
    for (let k = 0; k < 16; k++) {
      stepNavierStokes(sim, 0.016);
    }
    return {
      id: p.id,
      labelVi: p.labelVi,
      labelEn: p.labelEn,
      nu: p.nu,
      mu: Number((p.nu * sim.params.density).toFixed(2)),
      reynolds: sim.telemetry.reynolds,
      dragForce: sim.telemetry.dragForce,
      dragCoeff: sim.telemetry.dragCoeff,
      pressureDrop: sim.telemetry.pressureDrop,
    };
  });
}

export function getScalarValueAt(
  state: CfdSimulationState,
  k: number,
  view: CfdFieldView
): number {
  if (view === 'pressure') return state.pPhys[k];
  if (view === 'vorticity') return state.curl[k];
  return Math.hypot(state.u[k], state.v[k]);
}
