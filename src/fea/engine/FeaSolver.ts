import type {
  Fea1DStation,
  Fea2DElementResult,
  Fea2DNode,
  FeaLabId,
  FeaMaterialPreset,
  FeaMeshConvergencePoint,
  FeaModeInfo,
  FeaParams,
  FeaSolution,
} from '../types';

export const FEA_MATERIALS: FeaMaterialPreset[] = [
  {
    id: 'steel',
    nameVi: 'Thép kết cấu (ASTM A36)',
    nameEn: 'Structural Steel (A36)',
    youngGpa: 210,
    poisson: 0.3,
    density: 7850,
    yieldMpa: 250,
  },
  {
    id: 'aluminum',
    nameVi: 'Hợp kim Nhôm 6061-T6',
    nameEn: 'Aluminum 6061-T6',
    youngGpa: 69,
    poisson: 0.33,
    density: 2700,
    yieldMpa: 276,
  },
  {
    id: 'titanium',
    nameVi: 'Titan Ti-6Al-4V',
    nameEn: 'Titanium Ti-6Al-4V',
    youngGpa: 114,
    poisson: 0.34,
    density: 4430,
    yieldMpa: 880,
  },
  {
    id: 'pmma',
    nameVi: 'Nhựa kỹ thuật Acrylic (PMMA)',
    nameEn: 'Acrylic Polymer (PMMA)',
    youngGpa: 3.2,
    poisson: 0.37,
    density: 1190,
    yieldMpa: 65,
  },
];

export const FEA_MODES: FeaModeInfo[] = [
  {
    id: 'bar1d',
    code: 'FEA-01',
    titleVi: 'Phân tích thanh 1D (Kéo/Nén)',
    titleEn: '1D Axial Bar Analysis',
    subtitleVi: 'Phần tử thanh 2 nút: chuyển vị u(x), biến dạng ε_x, ứng suất σ_x & phản lực ngàm',
    subtitleEn: '2-node bar elements solving axial displacement u(x), strain ε, stress σ & reaction',
  },
  {
    id: 'beam',
    code: 'FEA-02',
    titleVi: 'Phân tích dầm Euler–Bernoulli',
    titleEn: 'Beam Bending Analysis',
    subtitleVi: 'Phần tử dầm 4 bậc tự do: lực cắt V(x), mômen uốn M(x) & độ võng w(x)',
    subtitleEn: 'Hermite 4-DOF beam solver computing shear V(x), moment M(x) & deflection w(x)',
  },
  {
    id: 'plate2d',
    code: 'FEA-03',
    titleVi: 'Phân tích kết cấu 2D (Ứng suất phẳng)',
    titleEn: '2D Structural Plate Analysis',
    subtitleVi: 'Tấm phẳng 2D giải ma trận độ cứng Ku = F theo tải trọng và hình học',
    subtitleEn: '2D plane-stress continuum stiffness assembly Ku = F under configurable loads',
  },
  {
    id: 'mesh',
    code: 'FEA-04',
    titleVi: 'Tạo lưới & Hội tụ phần tử',
    titleEn: 'Mesh Generation & Convergence',
    subtitleVi: 'Thay đổi số phần tử, chọn tam giác CST hoặc tứ giác Q4 & kiểm tra hội tụ nghiệm',
    subtitleEn: 'Vary mesh refinement, switch CST vs Q4 elements & plot mesh convergence curve',
  },
  {
    id: 'materials',
    code: 'FEA-05',
    titleVi: 'Tính chất vật liệu (E, ν, σ_y)',
    titleEn: 'Material Properties',
    subtitleVi: 'Mô-đun Young E, hệ số Poisson ν, khối lượng riêng ρ & cảnh báo giới hạn chảy σ_y',
    subtitleEn: 'Young modulus E, Poisson ratio ν, density ρ & linear-elastic yield limit warning',
  },
  {
    id: 'boundary',
    code: 'FEA-06',
    titleVi: 'Điều kiện biên & Tải trọng',
    titleEn: 'Boundary Conditions & Loads',
    subtitleVi: 'Ngàm cố định, gối cố định/di động, lực tập trung, lực phân bố & chuyển vị cưỡng bức',
    subtitleEn: 'Fixed clamp, pin-roller supports, point forces, distributed traction & prescribed displacement',
  },
  {
    id: 'stressmap',
    code: 'FEA-07',
    titleVi: 'Bản đồ Ứng suất & Biến dạng',
    titleEn: 'Stress & Deformation Maps',
    subtitleVi: 'Bản đồ Von Mises, ứng suất chính, biến dạng & đối chiếu hình dạng trước/sau biến dạng',
    subtitleEn: 'Von Mises, normal/shear stress, strain maps & undeformed vs deformed overlay',
  },
];

export const FEA_BY_ID: Record<FeaLabId, FeaModeInfo> = {
  bar1d: FEA_MODES[0],
  beam: FEA_MODES[1],
  plate2d: FEA_MODES[2],
  mesh: FEA_MODES[3],
  materials: FEA_MODES[4],
  boundary: FEA_MODES[5],
  stressmap: FEA_MODES[6],
};

export function getDefaultFeaParams(labId: FeaLabId): FeaParams {
  const mat = FEA_MATERIALS[0];
  return {
    labId,
    lengthM: 2.0,
    heightM: 0.4,
    thicknessM: 0.05,
    areaCm2: 20,
    nx: labId === 'mesh' ? 8 : 10,
    ny: labId === 'mesh' ? 4 : 4,
    elementType: 'q4',
    beamSupport: 'cantilever',
    boundaryType: labId === 'boundary' ? 'pin_roller' : 'cantilever_left',
    loadType: labId === 'boundary' ? 'distributed_top' : 'tip_point',
    forceKn: 25,
    udlKnPerM: 12,
    prescribedMm: 2.5,
    materialId: mat.id,
    youngGpa: mat.youngGpa,
    poisson: mat.poisson,
    density: mat.density,
    yieldMpa: mat.yieldMpa,
  };
}

function solveDenseLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array {
  // Gaussian elimination with partial pivoting on n x n matrix
  const M = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let maxVal = Math.abs(M[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const val = Math.abs(M[i * n + k]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = i;
      }
    }
    if (pivotRow !== k) {
      for (let j = k; j < n; j++) {
        const tmp = M[k * n + j];
        M[k * n + j] = M[pivotRow * n + j];
        M[pivotRow * n + j] = tmp;
      }
      const tmpB = rhs[k];
      rhs[k] = rhs[pivotRow];
      rhs[pivotRow] = tmpB;
    }

    const diag = M[k * n + k];
    if (Math.abs(diag) < 1e-18) {
      M[k * n + k] = 1e-12;
    }
    const invDiag = 1 / M[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const factor = M[i * n + k] * invDiag;
      if (factor === 0) continue;
      M[i * n + k] = 0;
      for (let j = k + 1; j < n; j++) {
        M[i * n + j] -= factor * M[k * n + j];
      }
      rhs[i] -= factor * rhs[k];
    }
  }

  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = rhs[i];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i * n + j] * x[j];
    }
    x[i] = sum / M[i * n + i];
  }
  return x;
}

function applyDirichletAndSolve(
  K: Float64Array,
  F: Float64Array,
  dofCount: number,
  fixedValues: Map<number, number>
): { u: Float64Array; reactions: Float64Array; residualRel: number } {
  const Kmod = new Float64Array(K);
  const Fmod = new Float64Array(F);

  // Subtract prescribed column contributions before symmetric row/col zeroing
  fixedValues.forEach((val, dof) => {
    if (val !== 0) {
      for (let i = 0; i < dofCount; i++) {
        if (!fixedValues.has(i)) {
          Fmod[i] -= Kmod[i * dofCount + dof] * val;
        }
      }
    }
  });

  // Compute characteristic stiffness scale for clean conditioning
  let avgDiag = 0;
  for (let i = 0; i < dofCount; i++) avgDiag += Math.abs(Kmod[i * dofCount + i]);
  avgDiag = avgDiag / Math.max(1, dofCount) || 1;

  fixedValues.forEach((val, dof) => {
    for (let j = 0; j < dofCount; j++) {
      Kmod[dof * dofCount + j] = 0;
      Kmod[j * dofCount + dof] = 0;
    }
    Kmod[dof * dofCount + dof] = avgDiag;
    Fmod[dof] = avgDiag * val;
  });

  const u = solveDenseLinearSystem(Kmod, Fmod, dofCount);

  // Compute global reaction vector R = K*u - F using un-modified K & F
  const reactions = new Float64Array(dofCount);
  let resNum = 0;
  let fNorm = 0;
  for (let i = 0; i < dofCount; i++) {
    let ku = 0;
    for (let j = 0; j < dofCount; j++) {
      ku += K[i * dofCount + j] * u[j];
    }
    reactions[i] = ku - F[i];
    if (!fixedValues.has(i)) {
      resNum += reactions[i] * reactions[i];
    }
    fNorm += F[i] * F[i];
  }
  const residualRel = Math.sqrt(resNum) / Math.max(1e-9, Math.sqrt(fNorm));

  return { u, reactions, residualRel };
}

function solve1DBar(params: FeaParams): FeaSolution {
  const nEl = Math.max(4, Math.min(24, params.nx));
  const dofCount = nEl + 1;
  const L = params.lengthM;
  const E = params.youngGpa * 1e9;
  const A = params.areaCm2 * 1e-4;
  const P = params.forceKn * 1e3;
  const q = params.udlKnPerM * 1e3; // axial distributed load N/m
  const le = L / nEl;
  const keVal = (E * A) / le;

  const K = new Float64Array(dofCount * dofCount);
  const F = new Float64Array(dofCount);

  for (let e = 0; e < nEl; e++) {
    const d0 = e;
    const d1 = e + 1;
    K[d0 * dofCount + d0] += keVal;
    K[d0 * dofCount + d1] -= keVal;
    K[d1 * dofCount + d0] -= keVal;
    K[d1 * dofCount + d1] += keVal;
    // Consistent axial body force (q * le / 2) when distributed load is active
    if (params.loadType === 'distributed_top') {
      F[d0] += 0.5 * q * le;
      F[d1] += 0.5 * q * le;
    }
  }

  F[nEl] += P;

  const fixed = new Map<number, number>([[0, 0]]);
  const { u, reactions, residualRel } = applyDirichletAndSolve(K, F, dofCount, fixed);

  const stations1D: Fea1DStation[] = [];
  let maxDispMm = 0;
  let maxStressMpa = 0;
  let maxStrain = 0;

  for (let i = 0; i <= nEl; i++) {
    const x = i * le;
    const eIdx = Math.min(nEl - 1, i);
    const eps = (u[eIdx + 1] - u[eIdx]) / le;
    const sigmaMpa = (E * eps) / 1e6;
    const uMm = u[i] * 1000;
    if (Math.abs(uMm) > maxDispMm) maxDispMm = Math.abs(uMm);
    if (Math.abs(sigmaMpa) > maxStressMpa) maxStressMpa = Math.abs(sigmaMpa);
    if (Math.abs(eps) > maxStrain) maxStrain = Math.abs(eps);

    stations1D.push({
      x,
      uMm,
      strain: eps,
      stressMpa: sigmaMpa,
      shearKn: 0,
      momentKnm: 0,
    });
  }

  const totalApplied = F.reduce((s, v) => s + v, 0);
  const eqRes = Math.abs(reactions[0] + totalApplied);
  const expDispMm =
    params.loadType === 'distributed_top'
      ? (((P * L + 0.5 * q * L * L) / (E * A)) * 1000)
      : ((P * L) / (E * A)) * 1000;
  const expStressMpa =
    params.loadType === 'distributed_top' ? (P + q * L) / A / 1e6 : P / A / 1e6;

  return {
    kind: 'bar1d',
    dofCount,
    elementCount: nEl,
    residualRel,
    equilibriumResidualN: eqRes,
    maxDisplacementMm: maxDispMm,
    maxStressMpa,
    maxShearMpa: 0,
    maxStrain,
    minSafetyFactor: maxStressMpa > 1e-6 ? params.yieldMpa / maxStressMpa : 999,
    yieldExceeded: maxStressMpa > params.yieldMpa,
    totalMassKg: L * A * params.density,
    reactionForceKn: Math.abs(reactions[0]) / 1e3,
    stations1D,
    nodes2D: [],
    elements2D: [],
    analyticRef: {
      labelVi: 'Nghiệm giải tích thanh 1D u(L) = PL/EA',
      labelEn: '1D Bar Analytic u(L) = PL/EA',
      expectedMaxDispMm: Math.abs(expDispMm),
      expectedMaxStressMpa: Math.abs(expStressMpa),
    },
  };
}

function solveBeamEulerBernoulli(params: FeaParams): FeaSolution {
  const nEl = Math.max(6, Math.min(24, params.nx));
  const nNodes = nEl + 1;
  const dofCount = nNodes * 2; // [w_i, theta_i]
  const L = params.lengthM;
  const le = L / nEl;
  const E = params.youngGpa * 1e9;
  const b = params.thicknessM;
  const h = params.heightM;
  const I = (b * Math.pow(h, 3)) / 12;
  const EI = E * I;

  const P = -Math.abs(params.forceKn) * 1e3; // downward point load N
  const q = params.loadType === 'distributed_top' ? -Math.abs(params.udlKnPerM) * 1e3 : 0; // N/m

  const K = new Float64Array(dofCount * dofCount);
  const F = new Float64Array(dofCount);
  const le2 = le * le;
  const le3 = le2 * le;
  const c = EI / le3;

  const keLocal = [
    [12 * c, 6 * le * c, -12 * c, 6 * le * c],
    [6 * le * c, 4 * le2 * c, -6 * le * c, 2 * le2 * c],
    [-12 * c, -6 * le * c, 12 * c, -6 * le * c],
    [6 * le * c, 2 * le2 * c, -6 * le * c, 4 * le2 * c],
  ];

  for (let e = 0; e < nEl; e++) {
    const dofs = [2 * e, 2 * e + 1, 2 * (e + 1), 2 * (e + 1) + 1];
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        K[dofs[r] * dofCount + dofs[col]] += keLocal[r][col];
      }
    }
    if (q !== 0) {
      // Consistent Hermite nodal load vector for uniform q
      F[dofs[0]] += (q * le) / 2;
      F[dofs[1]] += (q * le2) / 12;
      F[dofs[2]] += (q * le) / 2;
      F[dofs[3]] -= (q * le2) / 12;
    }
  }

  const fixed = new Map<number, number>();
  if (params.beamSupport === 'cantilever') {
    fixed.set(0, 0);
    fixed.set(1, 0);
    F[2 * nEl] += P;
  } else {
    // Simply supported: w(0)=0, w(L)=0, point load at midspan
    fixed.set(0, 0);
    fixed.set(2 * nEl, 0);
    const midNode = Math.floor(nEl / 2);
    F[2 * midNode] += P;
  }

  const { u, reactions, residualRel } = applyDirichletAndSolve(K, F, dofCount, fixed);

  const stations1D: Fea1DStation[] = [];
  let maxDispMm = 0;
  let maxStressMpa = 0;

  for (let i = 0; i <= nEl; i++) {
    const x = i * le;
    const wMm = u[2 * i] * 1000;
    const eIdx = Math.min(nEl - 1, i);
    const d0 = 2 * eIdx;
    const d1 = d0 + 1;
    const d2 = d0 + 2;
    const d3 = d0 + 3;
    const xi = i === nEl ? 1 : 0; // local dimensionless coordinate 0 or 1
    // Moment M(xi) = EI * d²w/dx² and Shear V(xi) = EI * d³w/dx³
    const d2N = [
      (6 * (-1 + 2 * xi)) / le2,
      (2 * (-2 + 3 * xi)) / le,
      (6 * (1 - 2 * xi)) / le2,
      (2 * (-1 + 3 * xi)) / le,
    ];
    const d3N = [12 / le3, 6 / le2, -12 / le3, 6 / le2];

    const M =
      EI * (d2N[0] * u[d0] + d2N[1] * u[d1] + d2N[2] * u[d2] + d2N[3] * u[d3]);
    const V =
      EI * (d3N[0] * u[d0] + d3N[1] * u[d1] + d3N[2] * u[d2] + d3N[3] * u[d3]);

    const sigmaMpa = ((Math.abs(M) * (h * 0.5)) / I) / 1e6;
    if (Math.abs(wMm) > maxDispMm) maxDispMm = Math.abs(wMm);
    if (sigmaMpa > maxStressMpa) maxStressMpa = sigmaMpa;

    stations1D.push({
      x,
      uMm: wMm,
      strain: (sigmaMpa * 1e6) / E,
      stressMpa: sigmaMpa,
      shearKn: V / 1e3,
      momentKnm: M / 1e3,
    });
  }

  let sumReactionY = reactions[0];
  if (params.beamSupport === 'simply_supported') sumReactionY += reactions[2 * nEl];
  let sumLoadY = 0;
  for (let i = 0; i <= nEl; i++) sumLoadY += F[2 * i];
  const eqRes = Math.abs(sumReactionY + sumLoadY);

  const pAbs = Math.abs(P);
  const qAbs = Math.abs(q);
  const expDispMm =
    params.beamSupport === 'cantilever'
      ? (((pAbs * L ** 3) / (3 * EI) + (qAbs * L ** 4) / (8 * EI)) * 1000)
      : (((pAbs * L ** 3) / (48 * EI) + (5 * qAbs * L ** 4) / (384 * EI)) * 1000);
  const expMom =
    params.beamSupport === 'cantilever'
      ? pAbs * L + 0.5 * qAbs * L * L
      : 0.25 * pAbs * L + (qAbs * L * L) / 8;
  const expStressMpa = ((expMom * (h * 0.5)) / I) / 1e6;

  return {
    kind: 'beam',
    dofCount,
    elementCount: nEl,
    residualRel,
    equilibriumResidualN: eqRes,
    maxDisplacementMm: maxDispMm,
    maxStressMpa,
    maxShearMpa: 0,
    maxStrain: (maxStressMpa * 1e6) / E,
    minSafetyFactor: maxStressMpa > 1e-6 ? params.yieldMpa / maxStressMpa : 999,
    yieldExceeded: maxStressMpa > params.yieldMpa,
    totalMassKg: L * b * h * params.density,
    reactionForceKn: Math.abs(sumReactionY) / 1e3,
    stations1D,
    nodes2D: [],
    elements2D: [],
    analyticRef: {
      labelVi:
        params.beamSupport === 'cantilever'
          ? 'Nghiệm dầm công-xôn w_max = PL³/3EI + qL⁴/8EI'
          : 'Nghiệm dầm gối tựa w_max = PL³/48EI + 5qL⁴/384EI',
      labelEn:
        params.beamSupport === 'cantilever'
          ? 'Cantilever Analytic w_max = PL³/3EI + qL⁴/8EI'
          : 'Simply Supported Analytic w_max = PL³/48EI + 5qL⁴/384EI',
      expectedMaxDispMm: expDispMm,
      expectedMaxStressMpa: expStressMpa,
    },
  };
}

function planeStressD(E: number, nu: number): [number, number, number] {
  const c = E / (1 - nu * nu);
  return [c, c * nu, c * 0.5 * (1 - nu)];
}

export function solvePlate2D(params: FeaParams): FeaSolution {
  const nx = Math.max(2, Math.min(14, params.nx));
  const ny = Math.max(1, Math.min(8, params.ny));
  const L = params.lengthM;
  const H = params.heightM;
  const t = params.thicknessM;
  const E = params.youngGpa * 1e9;
  const nu = Math.max(0.05, Math.min(0.47, params.poisson));

  const nNodesX = nx + 1;
  const nNodesY = ny + 1;
  const nNodes = nNodesX * nNodesY;
  const dofCount = nNodes * 2;

  const nodes2D: Fea2DNode[] = [];
  for (let j = 0; j < nNodesY; j++) {
    for (let i = 0; i < nNodesX; i++) {
      nodes2D.push({
        id: j * nNodesX + i,
        x: (i / nx) * L,
        y: (j / ny) * H,
        ux: 0,
        uy: 0,
        fixedX: false,
        fixedY: false,
      });
    }
  }

  const [d11, d12, d33] = planeStressD(E, nu);
  const K = new Float64Array(dofCount * dofCount);
  const F = new Float64Array(dofCount);

  const elementsConnectivity: number[][] = [];

  if (params.elementType === 'cst') {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n00 = j * nNodesX + i;
        const n10 = j * nNodesX + (i + 1);
        const n01 = (j + 1) * nNodesX + i;
        const n11 = (j + 1) * nNodesX + (i + 1);
        elementsConnectivity.push([n00, n10, n11], [n00, n11, n01]);
      }
    }

    for (const tri of elementsConnectivity) {
      const n0 = nodes2D[tri[0]];
      const n1 = nodes2D[tri[1]];
      const n2 = nodes2D[tri[2]];
      const det2A = (n1.x - n0.x) * (n2.y - n0.y) - (n2.x - n0.x) * (n1.y - n0.y);
      const area = Math.abs(det2A) * 0.5;
      const b0 = n1.y - n2.y;
      const b1 = n2.y - n0.y;
      const b2 = n0.y - n1.y;
      const c0 = n2.x - n1.x;
      const c1 = n0.x - n2.x;
      const c2 = n1.x - n0.x;
      const inv2A = 1 / det2A;

      const B = [
        [b0 * inv2A, 0, b1 * inv2A, 0, b2 * inv2A, 0],
        [0, c0 * inv2A, 0, c1 * inv2A, 0, c2 * inv2A],
        [c0 * inv2A, b0 * inv2A, c1 * inv2A, b1 * inv2A, c2 * inv2A, b2 * inv2A],
      ];

      const dofs = [
        tri[0] * 2,
        tri[0] * 2 + 1,
        tri[1] * 2,
        tri[1] * 2 + 1,
        tri[2] * 2,
        tri[2] * 2 + 1,
      ];

      for (let r = 0; r < 6; r++) {
        const db0 = d11 * B[0][r] + d12 * B[1][r];
        const db1 = d12 * B[0][r] + d11 * B[1][r];
        const db2 = d33 * B[2][r];
        for (let col = 0; col < 6; col++) {
          const ke = t * area * (B[0][col] * db0 + B[1][col] * db1 + B[2][col] * db2);
          K[dofs[r] * dofCount + dofs[col]] += ke;
        }
      }
    }
  } else {
    // 4-node Bilinear Quad (Q4) with 2x2 Gauss-Legendre integration
    const gp = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n00 = j * nNodesX + i;
        const n10 = j * nNodesX + (i + 1);
        const n11 = (j + 1) * nNodesX + (i + 1);
        const n01 = (j + 1) * nNodesX + i;
        elementsConnectivity.push([n00, n10, n11, n01]);
      }
    }

    for (const qNodes of elementsConnectivity) {
      const coords = qNodes.map((id) => nodes2D[id]);
      const dofs = qNodes.flatMap((id) => [id * 2, id * 2 + 1]);

      for (const xi of gp) {
        for (const eta of gp) {
          const dNdXi = [
            -0.25 * (1 - eta),
            0.25 * (1 - eta),
            0.25 * (1 + eta),
            -0.25 * (1 + eta),
          ];
          const dNdEta = [
            -0.25 * (1 - xi),
            -0.25 * (1 + xi),
            0.25 * (1 + xi),
            0.25 * (1 - xi),
          ];

          let j00 = 0,
            j01 = 0,
            j10 = 0,
            j11 = 0;
          for (let k = 0; k < 4; k++) {
            j00 += dNdXi[k] * coords[k].x;
            j01 += dNdXi[k] * coords[k].y;
            j10 += dNdEta[k] * coords[k].x;
            j11 += dNdEta[k] * coords[k].y;
          }
          const detJ = j00 * j11 - j01 * j10;
          const invJ00 = j11 / detJ;
          const invJ01 = -j01 / detJ;
          const invJ10 = -j10 / detJ;
          const invJ11 = j00 / detJ;

          const B = [
            new Array(8).fill(0),
            new Array(8).fill(0),
            new Array(8).fill(0),
          ];
          for (let k = 0; k < 4; k++) {
            const dNdx = invJ00 * dNdXi[k] + invJ01 * dNdEta[k];
            const dNdy = invJ10 * dNdXi[k] + invJ11 * dNdEta[k];
            B[0][2 * k] = dNdx;
            B[1][2 * k + 1] = dNdy;
            B[2][2 * k] = dNdy;
            B[2][2 * k + 1] = dNdx;
          }

          for (let r = 0; r < 8; r++) {
            const db0 = d11 * B[0][r] + d12 * B[1][r];
            const db1 = d12 * B[0][r] + d11 * B[1][r];
            const db2 = d33 * B[2][r];
            for (let col = 0; col < 8; col++) {
              K[dofs[r] * dofCount + dofs[col]] +=
                t * detJ * (B[0][col] * db0 + B[1][col] * db1 + B[2][col] * db2);
            }
          }
        }
      }
    }
  }

  // Apply Boundary Conditions
  const fixed = new Map<number, number>();
  if (params.boundaryType === 'cantilever_left') {
    for (let j = 0; j < nNodesY; j++) {
      const nid = j * nNodesX;
      fixed.set(nid * 2, 0);
      fixed.set(nid * 2 + 1, 0);
      nodes2D[nid].fixedX = true;
      nodes2D[nid].fixedY = true;
    }
  } else if (params.boundaryType === 'pin_roller') {
    const leftBot = 0;
    const rightBot = nx;
    fixed.set(leftBot * 2, 0);
    fixed.set(leftBot * 2 + 1, 0);
    fixed.set(rightBot * 2 + 1, 0);
    nodes2D[leftBot].fixedX = true;
    nodes2D[leftBot].fixedY = true;
    nodes2D[rightBot].fixedY = true;
  } else {
    // Patch test: u_x = 0 on left edge, u_y = 0 at (0,0) so Poisson lateral contraction is free
    for (let j = 0; j < nNodesY; j++) {
      const nid = j * nNodesX;
      fixed.set(nid * 2, 0);
      nodes2D[nid].fixedX = true;
    }
    fixed.set(1, 0);
    nodes2D[0].fixedY = true;
  }

  // Apply Loads
  const pNewton = params.forceKn * 1e3;
  if (params.loadType === 'prescribed_disp') {
    const rightMid = Math.floor(ny / 2) * nNodesX + nx;
    fixed.set(rightMid * 2 + 1, -Math.abs(params.prescribedMm) * 1e-3);
  } else if (params.loadType === 'axial_pull' || params.boundaryType === 'patch_tension') {
    // Consistent uniform edge traction across right edge nodes
    const dyEdge = H / ny;
    const traction = pNewton / H; // N per unit edge length
    for (let j = 0; j < ny; j++) {
      const nA = j * nNodesX + nx;
      const nB = (j + 1) * nNodesX + nx;
      F[nA * 2] += 0.5 * traction * dyEdge;
      F[nB * 2] += 0.5 * traction * dyEdge;
    }
  } else if (params.loadType === 'distributed_top') {
    const dxEdge = L / nx;
    const qVert = -Math.abs(params.udlKnPerM) * 1e3;
    for (let i = 0; i < nx; i++) {
      const nA = ny * nNodesX + i;
      const nB = ny * nNodesX + (i + 1);
      F[nA * 2 + 1] += 0.5 * qVert * dxEdge;
      F[nB * 2 + 1] += 0.5 * qVert * dxEdge;
    }
  } else {
    // Tip point downward shear load at right edge mid/top or midspan for pin_roller
    if (params.boundaryType === 'pin_roller') {
      const topMid = ny * nNodesX + Math.floor(nx / 2);
      F[topMid * 2 + 1] -= Math.abs(pNewton);
    } else {
      const rightMid = Math.floor(ny / 2) * nNodesX + nx;
      F[rightMid * 2 + 1] -= Math.abs(pNewton);
    }
  }

  const { u, reactions, residualRel } = applyDirichletAndSolve(K, F, dofCount, fixed);

  let maxDispM = 0;
  for (let i = 0; i < nNodes; i++) {
    nodes2D[i].ux = u[2 * i];
    nodes2D[i].uy = u[2 * i + 1];
    const mag = Math.hypot(nodes2D[i].ux, nodes2D[i].uy);
    if (mag > maxDispM) maxDispM = mag;
  }

  // Element strain/stress recovery at centroids
  const elements2D: Fea2DElementResult[] = [];
  let maxVonMises = 0;
  let maxShear = 0;
  let maxStrain = 0;

  elementsConnectivity.forEach((conn, eIdx) => {
    let sx = 0,
      sy = 0,
      txy = 0,
      cx = 0,
      cy = 0,
      dispAvg = 0;

    if (conn.length === 3) {
      const n0 = nodes2D[conn[0]];
      const n1 = nodes2D[conn[1]];
      const n2 = nodes2D[conn[2]];
      cx = (n0.x + n1.x + n2.x) / 3;
      cy = (n0.y + n1.y + n2.y) / 3;
      dispAvg =
        (Math.hypot(n0.ux, n0.uy) + Math.hypot(n1.ux, n1.uy) + Math.hypot(n2.ux, n2.uy)) / 3;
      const det2A = (n1.x - n0.x) * (n2.y - n0.y) - (n2.x - n0.x) * (n1.y - n0.y);
      const inv2A = 1 / det2A;
      const ex =
        ((n1.y - n2.y) * n0.ux + (n2.y - n0.y) * n1.ux + (n0.y - n1.y) * n2.ux) * inv2A;
      const ey =
        ((n2.x - n1.x) * n0.uy + (n0.x - n2.x) * n1.uy + (n1.x - n0.x) * n2.uy) * inv2A;
      const gxy =
        ((n2.x - n1.x) * n0.ux +
          (n1.y - n2.y) * n0.uy +
          (n0.x - n2.x) * n1.ux +
          (n2.y - n0.y) * n1.uy +
          (n1.x - n0.x) * n2.ux +
          (n0.y - n1.y) * n2.uy) *
        inv2A;
      sx = d11 * ex + d12 * ey;
      sy = d12 * ex + d11 * ey;
      txy = d33 * gxy;
    } else {
      // Q4 centroid (xi=0, eta=0)
      const coords = conn.map((id) => nodes2D[id]);
      cx = 0.25 * (coords[0].x + coords[1].x + coords[2].x + coords[3].x);
      cy = 0.25 * (coords[0].y + coords[1].y + coords[2].y + coords[3].y);
      dispAvg = 0.25 * coords.reduce((acc, c) => acc + Math.hypot(c.ux, c.uy), 0);

      const dNdXi = [-0.25, 0.25, 0.25, -0.25];
      const dNdEta = [-0.25, -0.25, 0.25, 0.25];
      let j00 = 0,
        j01 = 0,
        j10 = 0,
        j11 = 0;
      for (let k = 0; k < 4; k++) {
        j00 += dNdXi[k] * coords[k].x;
        j01 += dNdXi[k] * coords[k].y;
        j10 += dNdEta[k] * coords[k].x;
        j11 += dNdEta[k] * coords[k].y;
      }
      const detJ = j00 * j11 - j01 * j10;
      let ex = 0,
        ey = 0,
        gxy = 0;
      for (let k = 0; k < 4; k++) {
        const dNdx = (j11 * dNdXi[k] - j01 * dNdEta[k]) / detJ;
        const dNdy = (-j10 * dNdXi[k] + j00 * dNdEta[k]) / detJ;
        ex += dNdx * coords[k].ux;
        ey += dNdy * coords[k].uy;
        gxy += dNdy * coords[k].ux + dNdx * coords[k].uy;
      }
      sx = d11 * ex + d12 * ey;
      sy = d12 * ex + d11 * ey;
      txy = d33 * gxy;
    }

    const vm = Math.sqrt(Math.max(0, sx * sx - sx * sy + sy * sy + 3 * txy * txy));
    const strainEq = vm / E;
    if (vm > maxVonMises) maxVonMises = vm;
    if (Math.abs(txy) > maxShear) maxShear = Math.abs(txy);
    if (strainEq > maxStrain) maxStrain = strainEq;

    elements2D.push({
      id: eIdx,
      nodeIds: conn,
      cx,
      cy,
      sigmaX: sx,
      sigmaY: sy,
      tauXY: txy,
      vonMises: vm,
      strainEq,
      dispMag: dispAvg,
    });
  });

  // Global force equilibrium check: Σ(R_x + F_x), Σ(R_y + F_y)
  let sumRx = 0,
    sumRy = 0,
    sumFx = 0,
    sumFy = 0;
  for (let i = 0; i < nNodes; i++) {
    if (fixed.has(2 * i)) sumRx += reactions[2 * i];
    if (fixed.has(2 * i + 1)) sumRy += reactions[2 * i + 1];
    sumFx += F[2 * i];
    sumFy += F[2 * i + 1];
  }
  const eqRes = Math.hypot(sumRx + sumFx, sumRy + sumFy);
  const maxStressMpa = maxVonMises / 1e6;

  return {
    kind: 'plate2d',
    dofCount,
    elementCount: elements2D.length,
    residualRel,
    equilibriumResidualN: eqRes,
    maxDisplacementMm: maxDispM * 1000,
    maxStressMpa,
    maxShearMpa: maxShear / 1e6,
    maxStrain,
    minSafetyFactor: maxStressMpa > 1e-6 ? params.yieldMpa / maxStressMpa : 999,
    yieldExceeded: maxStressMpa > params.yieldMpa,
    totalMassKg: L * H * t * params.density,
    reactionForceKn: Math.hypot(sumRx, sumRy) / 1e3,
    stations1D: [],
    nodes2D,
    elements2D,
    analyticRef:
      params.boundaryType === 'patch_tension'
        ? {
            labelVi: 'Patch Test kéo đều σ_xx = P/(H·t)',
            labelEn: 'Uniform Tension Patch Test σ_xx = P/(H·t)',
            expectedMaxDispMm: ((pNewton * L) / (E * H * t)) * 1000,
            expectedMaxStressMpa: pNewton / (H * t) / 1e6,
          }
        : undefined,
  };
}

export function solveFeaModel(params: FeaParams): FeaSolution {
  if (params.labId === 'bar1d') return solve1DBar(params);
  if (params.labId === 'beam') return solveBeamEulerBernoulli(params);
  return solvePlate2D(params);
}

export function runMeshConvergenceSweep(params: FeaParams): FeaMeshConvergencePoint[] {
  const levels = [
    [2, 1],
    [4, 2],
    [6, 3],
    [10, 4],
  ];
  return levels.map(([nx, ny]) => {
    const sol = solvePlate2D({ ...params, labId: 'plate2d', nx, ny });
    return {
      label: `${nx}×${ny} (${params.elementType.toUpperCase()})`,
      elementCount: sol.elementCount,
      dofCount: sol.dofCount,
      maxDispMm: sol.maxDisplacementMm,
      maxVonMisesMpa: sol.maxStressMpa,
    };
  });
}
