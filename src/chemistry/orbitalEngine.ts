import * as THREE from 'three';

export type OrbitalFamily = 's' | 'p' | 'd' | 'f' | 'hybrid';

export interface OrbitalDefinition {
  id: string;
  label: string;
  symbolTag: string;
  family: OrbitalFamily;
  n: number;
  l: number;
  mlLabel: string;
  radialNodes: number;
  angularNodes: number;
  energyEv: number;
  occupancyText: string;
  descriptionVi: string;
}

export const ORBITAL_DEFINITIONS: OrbitalDefinition[] = [
  // s orbitals
  {
    id: '1s',
    label: '1s',
    symbolTag: '1s',
    family: 's',
    n: 1,
    l: 0,
    mlLabel: 'mₗ = 0',
    radialNodes: 0,
    angularNodes: 0,
    energyEv: -13.6,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Orbital cầu đối xứng hoàn toàn theo mọi hướng, không có nút xuyên tâm hay nút góc.',
  },
  {
    id: '2s',
    label: '2s',
    symbolTag: '2s',
    family: 's',
    n: 2,
    l: 0,
    mlLabel: 'mₗ = 0',
    radialNodes: 1,
    angularNodes: 0,
    energyEv: -3.4,
    occupancyText: '2/2 e⁻ (↑↓)',
    descriptionVi: 'Gồm vùng lõi bên trong ngược pha (-ψ) và vỏ cầu ngoài (+ψ), cách nhau bởi 1 mặt cầu nút (r = 2a₀).',
  },
  {
    id: '3s',
    label: '3s',
    symbolTag: '3s',
    family: 's',
    n: 3,
    l: 0,
    mlLabel: 'mₗ = 0',
    radialNodes: 2,
    angularNodes: 0,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Có 2 mặt cầu nút xuyên tâm (2R) chia hàm sóng thành 3 lớp vỏ đồng tâm đổi dấu luân phiên.',
  },

  // p orbitals
  {
    id: '2pz',
    label: '2p_z',
    symbolTag: '2p_z',
    family: 'p',
    n: 2,
    l: 1,
    mlLabel: 'mₗ = 0',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Hai thuỳ đối xứng dọc trục Z (+Z và −Z) với 1 mặt phẳng nút XY (z = 0) đi qua hạt nhân.',
  },
  {
    id: '2px',
    label: '2p_x',
    symbolTag: '2p_x',
    family: 'p',
    n: 2,
    l: 1,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Hai thuỳ định hướng dọc trục X; mặt phẳng nút là mặt YZ (x = 0).',
  },
  {
    id: '2py',
    label: '2p_y',
    symbolTag: '2p_y',
    family: 'p',
    n: 2,
    l: 1,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Hai thuỳ định hướng dọc trục Y; mặt phẳng nút là mặt XZ (y = 0).',
  },
  {
    id: '3pz',
    label: '3p_z',
    symbolTag: '3p_z',
    family: 'p',
    n: 3,
    l: 1,
    mlLabel: 'mₗ = 0',
    radialNodes: 1,
    angularNodes: 1,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Gồm 1 nút cầu xuyên tâm và 1 mặt phẳng nút XY, tạo cặp thuỳ nhỏ bên trong và thuỳ lớn bên ngoài.',
  },

  // d orbitals
  {
    id: '3dz2',
    label: '3d_z²',
    symbolTag: '3d_z²',
    family: 'd',
    n: 3,
    l: 2,
    mlLabel: 'mₗ = 0',
    radialNodes: 0,
    angularNodes: 2,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Gồm 2 thuỳ lớn (+ψ) dọc trục Z, vòng xuyến (−ψ) trong mặt XY và 2 nón nút tại θ = 54,74° & 125,26°.',
  },
  {
    id: '3dxz',
    label: '3d_xz',
    symbolTag: '3d_xz',
    family: 'd',
    n: 3,
    l: 2,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 2,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '4 thuỳ hình hoa thị nằm trong mặt phẳng XZ (xen giữa các trục X, Z); có 2 mặt nút x = 0 và z = 0.',
  },
  {
    id: '3dyz',
    label: '3d_yz',
    symbolTag: '3d_yz',
    family: 'd',
    n: 3,
    l: 2,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 2,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '4 thuỳ nằm trong mặt phẳng YZ; hai mặt nút vuông góc là y = 0 và z = 0.',
  },
  {
    id: '3dxy',
    label: '3d_xy',
    symbolTag: '3d_xy',
    family: 'd',
    n: 3,
    l: 2,
    mlLabel: 'mₗ = ±2',
    radialNodes: 0,
    angularNodes: 2,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '4 thuỳ nằm trên các đường phân giác mặt phẳng XY; thường tham gia tạo liên kết δ (d–d).',
  },
  {
    id: '3dx2y2',
    label: '3d_x²−y²',
    symbolTag: '3d_x²−y²',
    family: 'd',
    n: 3,
    l: 2,
    mlLabel: 'mₗ = ±2',
    radialNodes: 0,
    angularNodes: 2,
    energyEv: -1.51,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '4 thuỳ hướng thẳng dọc theo hai trục +X/−X (+ψ) và +Y/−Y (−ψ); mặt nút chéo y = ±x.',
  },

  // f orbitals (all 7 real cubic harmonics)
  {
    id: '4fz3',
    label: '4f_z³',
    symbolTag: '4f_z³',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = 0',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '2 thuỳ cực dọc trục Z bao quanh bởi 2 vòng xuyến ngược dấu pha; 3 nút góc (mặt XY + 2 mặt nón).',
  },
  {
    id: '4fxz2',
    label: '4f_xz²',
    symbolTag: '4f_xz²',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Orbital họ f với 6 thuỳ đối xứng quanh trục X và mặt phẳng XZ.',
  },
  {
    id: '4fyz2',
    label: '4f_yz²',
    symbolTag: '4f_yz²',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±1',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: 'Orbital họ f với 6 thuỳ đối xứng quanh trục Y và mặt phẳng YZ.',
  },
  {
    id: '4fxyz',
    label: '4f_xyz',
    symbolTag: '4f_xyz',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±2',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '8 thuỳ hướng vào 8 góc phần tám không gian, ngăn cách bởi 3 mặt nút toạ độ XY, YZ, XZ.',
  },
  {
    id: '4fz_x2y2',
    label: '4f_z(x²−y²)',
    symbolTag: '4f_z(x²−y²)',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±2',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '8 thuỳ định hướng phía trên và dưới trục X, Y; 3 mặt nút z = 0 và y = ±x.',
  },
  {
    id: '4fx_x2_3y2',
    label: '4f_x(x²−3y²)',
    symbolTag: '4f_x(x²−3y²)',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±3',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '6 thuỳ dạng vương miện lục giác trong mặt phẳng XY; có 3 mặt phẳng nút cắt qua trục Z.',
  },
  {
    id: '4fy_3x2_y2',
    label: '4f_y(3x²−y²)',
    symbolTag: '4f_y(3x²−y²)',
    family: 'f',
    n: 4,
    l: 3,
    mlLabel: 'mₗ = ±3',
    radialNodes: 0,
    angularNodes: 3,
    energyEv: -0.85,
    occupancyText: '1/2 e⁻ (↑)',
    descriptionVi: '6 thuỳ lục giác xoay 30° quanh trục Z so với 4f_x(x²−3y²).',
  },

  // Hybridized orbitals
  {
    id: 'sp',
    label: 'Lai hoá sp (Đường thẳng 180°)',
    symbolTag: 'sp',
    family: 'hybrid',
    n: 2,
    l: 1,
    mlLabel: 'Tổ hợp s + p_z',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '2 orbital · Góc 180°',
    descriptionVi: 'Tổ hợp 1 AO s + 1 AO p tạo 2 thuỳ lai hoá đối xứng góc 180° (VD: BeCl₂, C₂H₂).',
  },
  {
    id: 'sp2',
    label: 'Lai hoá sp² (Tam giác 120°)',
    symbolTag: 'sp²',
    family: 'hybrid',
    n: 2,
    l: 1,
    mlLabel: 'Tổ hợp s + 2p',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '3 orbital · Góc 120°',
    descriptionVi: '3 thuỳ lai hoá đồng phẳng góc 120° trong mặt phẳng XZ, chừa lại 1 AO p vuông góc để tạo liên kết π (VD: C₂H₄, BF₃).',
  },
  {
    id: 'sp3',
    label: 'Lai hoá sp³ (Tứ diện 109,5°)',
    symbolTag: 'sp³',
    family: 'hybrid',
    n: 2,
    l: 1,
    mlLabel: 'Tổ hợp s + 3p',
    radialNodes: 0,
    angularNodes: 1,
    energyEv: -3.4,
    occupancyText: '4 orbital · Góc 109,47°',
    descriptionVi: '4 thuỳ lai hoá hướng về 4 đỉnh tứ diện đều góc 109,47° (VD: CH₄, NH₃, H₂O).',
  },
];

export type BondOrderType = 'sigma' | 'pi' | 'delta' | 'double' | 'triple';

export interface OverlapScenario {
  id: string;
  titleVi: string;
  shortTag: string;
  bondType: BondOrderType;
  bondLabel: string;
  leftAtomLabel: string;
  rightAtomLabel: string;
  leftOrbitalKind: 's' | 'pz' | 'px' | 'dxy' | 'sp2_plus_p' | 'sp_plus_2p';
  rightOrbitalKind: 's' | 'pz' | 'px' | 'dxy' | 'sp2_plus_p' | 'sp_plus_2p';
  exampleFormula: string;
  rEqAngstrom: number;
  rMinAngstrom: number;
  rMaxAngstrom: number;
  dissociationKjMol: number;
  morseAlpha: number;
  nodalPlanesContainingAxis: number;
  freeRotation: boolean;
  mechanismVi: string;
}

export const OVERLAP_SCENARIOS: OverlapScenario[] = [
  {
    id: 'ss_sigma',
    titleVi: 'Xen phủ trục s – s → Liên kết σ',
    shortTag: 's–s (σ)',
    bondType: 'sigma',
    bondLabel: 'Liên kết Sigma (σ)',
    leftAtomLabel: 'H (1s)',
    rightAtomLabel: 'H (1s)',
    leftOrbitalKind: 's',
    rightOrbitalKind: 's',
    exampleFormula: 'H₂ (H–H)',
    rEqAngstrom: 0.74,
    rMinAngstrom: 0.42,
    rMaxAngstrom: 3.4,
    dissociationKjMol: 436,
    morseAlpha: 1.94,
    nodalPlanesContainingAxis: 0,
    freeRotation: true,
    mechanismVi: 'Hai orbital cầu 1s tiến sát dọc trục liên nhân tạo mật độ electron tập trung lớn nhất ngay giữa 2 hạt nhân.',
  },
  {
    id: 'sp_sigma',
    titleVi: 'Xen phủ trục s – p → Liên kết σ',
    shortTag: 's–p (σ)',
    bondType: 'sigma',
    bondLabel: 'Liên kết Sigma (σ)',
    leftAtomLabel: 'H (1s)',
    rightAtomLabel: 'F (2p_z)',
    leftOrbitalKind: 's',
    rightOrbitalKind: 'pz',
    exampleFormula: 'HF / HCl',
    rEqAngstrom: 0.92,
    rMinAngstrom: 0.55,
    rMaxAngstrom: 3.6,
    dissociationKjMol: 567,
    morseAlpha: 2.15,
    nodalPlanesContainingAxis: 0,
    freeRotation: true,
    mechanismVi: 'Orbital 1s (+ψ) xen phủ đối đầu với thuỳ cùng dấu (+ψ) của orbital 2p_z dọc theo trục liên kết Z.',
  },
  {
    id: 'pp_sigma',
    titleVi: 'Xen phủ trục p – p (đối đầu) → Liên kết σ',
    shortTag: 'p–p (σ)',
    bondType: 'sigma',
    bondLabel: 'Liên kết Sigma (σ)',
    leftAtomLabel: 'F (2p_z)',
    rightAtomLabel: 'F (2p_z)',
    leftOrbitalKind: 'pz',
    rightOrbitalKind: 'pz',
    exampleFormula: 'F₂ / Cl₂ / C–C',
    rEqAngstrom: 1.42,
    rMinAngstrom: 0.9,
    rMaxAngstrom: 3.8,
    dissociationKjMol: 155,
    morseAlpha: 2.35,
    nodalPlanesContainingAxis: 0,
    freeRotation: true,
    mechanismVi: 'Hai orbital 2p_z hướng đầu cùng pha (+ψ gặp +ψ) vào nhau dọc trục liên kết, tạo vùng xen phủ σ đối xứng trụ.',
  },
  {
    id: 'pp_pi',
    titleVi: 'Xen phủ bên p – p (song song) → Liên kết π',
    shortTag: 'p–p (π)',
    bondType: 'pi',
    bondLabel: 'Liên kết Pi (π)',
    leftAtomLabel: 'C (2p_x)',
    rightAtomLabel: 'C (2p_x)',
    leftOrbitalKind: 'px',
    rightOrbitalKind: 'px',
    exampleFormula: 'C=C (trong C₂H₄) · phần π',
    rEqAngstrom: 1.34,
    rMinAngstrom: 0.9,
    rMaxAngstrom: 3.8,
    dissociationKjMol: 266,
    morseAlpha: 1.85,
    nodalPlanesContainingAxis: 1,
    freeRotation: false,
    mechanismVi: 'Hai orbital p song song tiến lại gần nhau tạo 2 vùng xen phủ bên (+/+ phía trên và −/− phía dưới). Mật độ e⁻ bằng 0 ngay trên mặt phẳng nút chứa trục liên kết.',
  },
  {
    id: 'dd_delta',
    titleVi: 'Xen phủ bốn mặt d – d → Liên kết δ',
    shortTag: 'd–d (δ)',
    bondType: 'delta',
    bondLabel: 'Liên kết Delta (δ)',
    leftAtomLabel: 'Re (5d_xy)',
    rightAtomLabel: 'Re (5d_xy)',
    leftOrbitalKind: 'dxy',
    rightOrbitalKind: 'dxy',
    exampleFormula: '[Re₂Cl₈]²⁻ (liên kết bốn)',
    rEqAngstrom: 2.24,
    rMinAngstrom: 1.5,
    rMaxAngstrom: 4.2,
    dissociationKjMol: 140,
    morseAlpha: 1.65,
    nodalPlanesContainingAxis: 2,
    freeRotation: false,
    mechanismVi: 'Hai orbital d_xy đặt song song mặt đối mặt dọc trục Z: cả 4 thuỳ cùng pha chạm vào nhau từng cặp, tạo liên kết δ có 2 mặt nút trực giao chứa trục.',
  },
  {
    id: 'double_bond',
    titleVi: 'Liên kết đôi đồng thời (1 σ + 1 π)',
    shortTag: '1 σ + 1 π (=)',
    bondType: 'double',
    bondLabel: 'Liên kết Đôi (σ + π)',
    leftAtomLabel: 'C (sp² + p)',
    rightAtomLabel: 'C (sp² + p)',
    leftOrbitalKind: 'sp2_plus_p',
    rightOrbitalKind: 'sp2_plus_p',
    exampleFormula: 'C₂H₄ (Etilen)',
    rEqAngstrom: 1.34,
    rMinAngstrom: 0.92,
    rMaxAngstrom: 3.8,
    dissociationKjMol: 614,
    morseAlpha: 1.95,
    nodalPlanesContainingAxis: 1,
    freeRotation: false,
    mechanismVi: 'Kết hợp đồng thời xen phủ trục (σ giữa hai orbital lai hoá sp²) và xen phủ bên (π giữa hai orbital 2p song song), khoá chặt khả năng xoay quanh trục C=C.',
  },
  {
    id: 'triple_bond',
    titleVi: 'Liên kết ba đồng thời (1 σ + 2 π)',
    shortTag: '1 σ + 2 π (≡)',
    bondType: 'triple',
    bondLabel: 'Liên kết Ba (σ + 2π)',
    leftAtomLabel: 'N (sp + 2p)',
    rightAtomLabel: 'N (sp + 2p)',
    leftOrbitalKind: 'sp_plus_2p',
    rightOrbitalKind: 'sp_plus_2p',
    exampleFormula: 'N₂ / C₂H₂ (Axetilen)',
    rEqAngstrom: 1.10,
    rMinAngstrom: 0.78,
    rMaxAngstrom: 3.8,
    dissociationKjMol: 945,
    morseAlpha: 2.25,
    nodalPlanesContainingAxis: 2,
    freeRotation: false,
    mechanismVi: '1 liên kết σ trên trục Z kết hợp 2 liên kết π vuông góc nhau (theo phương X và Y), tạo bao mật độ electron đối xứng trụ cực bền.',
  },
];

/**
 * Evaluates real cubic spherical harmonic Y_lm(nx, ny, nz) on the unit sphere.
 */
export function evalAngularWavefunction(id: string, nx: number, ny: number, nz: number): number {
  const x2 = nx * nx;
  const y2 = ny * ny;
  const z2 = nz * nz;

  switch (id) {
    case '1s':
    case '2s':
    case '3s':
      return 0.75;
    case '2pz':
    case '3pz':
      return nz;
    case '2px':
      return nx;
    case '2py':
      return ny;
    case '3dz2':
      return 0.5 * (3 * z2 - 1);
    case '3dxz':
      return 1.732 * nx * nz;
    case '3dyz':
      return 1.732 * ny * nz;
    case '3dxy':
      return 1.732 * nx * ny;
    case '3dx2y2':
      return 0.866 * (x2 - y2);
    case '4fz3':
      return 0.5 * nz * (5 * z2 - 3);
    case '4fxz2':
      return 0.612 * nx * (5 * z2 - 1);
    case '4fyz2':
      return 0.612 * ny * (5 * z2 - 1);
    case '4fxyz':
      return 3.87 * nx * ny * nz;
    case '4fz_x2y2':
      return 1.936 * nz * (x2 - y2);
    case '4fx_x2_3y2':
      return 0.79 * nx * (x2 - 3 * y2);
    case '4fy_3x2_y2':
      return 0.79 * ny * (3 * x2 - y2);
    default:
      return 0.75;
  }
}

/**
 * Generates smooth parametric 3D angular lobe meshes (+ψ and -ψ) in Three.js space.
 * Note: Three.js Y is vertical; we map Quantum Z axis along Three.js X or Z?
 * Look at reference _nh_1431dacc.png: +Z points horizontally/forward-left, +X points downward-right, +Y points up.
 * We keep exact standard Three.js coordinates (x, y, z) so +X, +Y, +Z axes match the quantum axes directly!
 */
const _lobeGeoCache = new Map<string, { posGeo: THREE.BufferGeometry | null; negGeo: THREE.BufferGeometry | null }>();
const _hybridGeoCache = new Map<string, { majorGeo: THREE.BufferGeometry; minorGeo: THREE.BufferGeometry }>();
const _cloudCache = new Map<string, { positions: Float32Array; colors: Float32Array }>();

function markOrbitalGeoCached<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.__cached = true;
  return geo;
}

export function buildSphericalHarmonicLobeGeometries(
  id: string,
  baseRadius = 2.15,
  uSeg = 56,
  vSeg = 38
): { posGeo: THREE.BufferGeometry | null; negGeo: THREE.BufferGeometry | null } {
  const cacheKey = `${id}|${baseRadius.toFixed(2)}|${uSeg}x${vSeg}`;
  const cached = _lobeGeoCache.get(cacheKey);
  if (cached) return cached;

  const vertCount = (vSeg + 1) * (uSeg + 1);
  const idxCount = vSeg * uSeg * 6;

  // Precompute shared unit-sphere directions & angular harmonic values once for both +psi and -psi
  const nxArr = new Float32Array(vertCount);
  const nyArr = new Float32Array(vertCount);
  const nzArr = new Float32Array(vertCount);
  const valArr = new Float32Array(vertCount);

  let ptr = 0;
  for (let iv = 0; iv <= vSeg; iv++) {
    const theta = (iv / vSeg) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let iu = 0; iu <= uSeg; iu++) {
      const phi = (iu / uSeg) * Math.PI * 2;
      const nx = sinT * Math.cos(phi);
      const ny = sinT * Math.sin(phi);
      const nz = cosT;
      nxArr[ptr] = nx;
      nyArr[ptr] = ny;
      nzArr[ptr] = nz;
      valArr[ptr] = evalAngularWavefunction(id, nx, ny, nz);
      ptr++;
    }
  }

  const sharedIndices = new Uint32Array(idxCount);
  const stride = uSeg + 1;
  let iPtr = 0;
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      sharedIndices[iPtr++] = a;
      sharedIndices[iPtr++] = b;
      sharedIndices[iPtr++] = d;
      sharedIndices[iPtr++] = b;
      sharedIndices[iPtr++] = c;
      sharedIndices[iPtr++] = d;
    }
  }
  const indexAttr = new THREE.BufferAttribute(sharedIndices, 1);

  const buildSign = (sign: 1 | -1): THREE.BufferGeometry | null => {
    const positions = new Float32Array(vertCount * 3);
    let hasNonZero = false;
    for (let i = 0; i < vertCount; i++) {
      const signed = valArr[i] * sign;
      const mag = signed > 0 ? Math.pow(signed, 0.92) * baseRadius : 0;
      if (mag > 0.02) hasNonZero = true;
      positions[i * 3] = nxArr[i] * mag;
      positions[i * 3 + 1] = nyArr[i] * mag;
      positions[i * 3 + 2] = nzArr[i] * mag;
    }

    if (!hasNonZero) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indexAttr);
    geo.computeVertexNormals();
    return markOrbitalGeoCached(geo);
  };

  const result = {
    posGeo: buildSign(1),
    negGeo: buildSign(-1),
  };
  if (_lobeGeoCache.size > 48) {
    const oldest = _lobeGeoCache.keys().next().value;
    if (oldest) _lobeGeoCache.delete(oldest);
  }
  _lobeGeoCache.set(cacheKey, result);
  return result;
}

/**
 * Generates an asymmetric spⁿ hybrid orbital lobe oriented along +Z (major positive lobe, tiny negative tail).
 */
export function buildHybridLobeGeometry(scale = 1.85, tailScale = 0.42): {
  majorGeo: THREE.BufferGeometry;
  minorGeo: THREE.BufferGeometry;
} {
  const key = `${scale.toFixed(2)}|${tailScale.toFixed(2)}`;
  const cached = _hybridGeoCache.get(key);
  if (cached) return cached;

  const uSeg = 36;
  const vSeg = 26;
  const vertCount = (vSeg + 1) * (uSeg + 1);
  const sharedIndices = new Uint16Array(vSeg * uSeg * 6);
  const stride = uSeg + 1;
  let iPtr = 0;
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      sharedIndices[iPtr++] = a;
      sharedIndices[iPtr++] = b;
      sharedIndices[iPtr++] = d;
      sharedIndices[iPtr++] = b;
      sharedIndices[iPtr++] = c;
      sharedIndices[iPtr++] = d;
    }
  }
  const indexAttr = new THREE.BufferAttribute(sharedIndices, 1);

  const buildTeardrop = (dirSign: 1 | -1, lobeScale: number) => {
    const positions = new Float32Array(vertCount * 3);
    let pPtr = 0;
    for (let iv = 0; iv <= vSeg; iv++) {
      const theta = (iv / vSeg) * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const hybridAmp = Math.max(0, 0.42 + 0.85 * dirSign * cosT);
      const r = lobeScale * Math.pow(hybridAmp, 1.15);

      for (let iu = 0; iu <= uSeg; iu++) {
        const phi = (iu / uSeg) * Math.PI * 2;
        positions[pPtr++] = r * sinT * Math.cos(phi);
        positions[pPtr++] = r * sinT * Math.sin(phi);
        positions[pPtr++] = r * cosT;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indexAttr);
    geo.computeVertexNormals();
    return markOrbitalGeoCached(geo);
  };

  const out = {
    majorGeo: buildTeardrop(1, scale),
    minorGeo: buildTeardrop(-1, tailScale),
  };
  _hybridGeoCache.set(key, out);
  return out;
}

/**
 * Evaluates Morse bond potential energy (kJ/mol) and overlap integral S(R) ∈ [0, 1].
 */
export function evaluateOverlapState(
  scenario: OverlapScenario,
  distanceR: number,
  antibonding: boolean
): {
  energyKjMol: number;
  overlapIntegral: number;
  regimeLabelVi: string;
} {
  const { rEqAngstrom, dissociationKjMol, morseAlpha, bondType } = scenario;
  const dr = distanceR - rEqAngstrom;
  const expTerm = Math.exp(-morseAlpha * dr);

  let energyKjMol: number;
  if (antibonding) {
    // Repulsive antibonding curve (destructive interference creates node between nuclei)
    energyKjMol = dissociationKjMol * 0.72 * Math.exp(-1.45 * morseAlpha * dr);
  } else {
    energyKjMol = dissociationKjMol * (Math.pow(1 - expTerm, 2) - 1);
  }

  // Smooth overlap integral peaking near r <= rEq
  const normRatio = Math.max(0, (distanceR - rEqAngstrom * 0.55) / (scenario.rMaxAngstrom * 0.58));
  const rawS = Math.exp(-1.65 * normRatio * normRatio);
  const typeFactor = bondType === 'delta' ? 0.55 : bondType === 'pi' ? 0.78 : 1.0;
  const overlapIntegral = Math.max(0, Math.min(1, rawS * typeFactor));

  let regimeLabelVi: string;
  if (antibonding) {
    regimeLabelVi =
      distanceR < rEqAngstrom * 1.4
        ? 'Trạng thái phản liên kết (*): pha ngược dấu tạo mặt nút giữa 2 hạt nhân → Đẩy nhau!'
        : 'Hai orbital ngược pha đang tách xa.';
  } else if (distanceR > rEqAngstrom * 1.9) {
    regimeLabelVi = 'Hai nguyên tử còn ở xa — mức độ xen phủ yếu (E ≈ 0).';
  } else if (distanceR >= rEqAngstrom * 0.88 && distanceR <= rEqAngstrom * 1.18) {
    regimeLabelVi = `Vùng cân bằng bền (R ≈ ${rEqAngstrom.toFixed(2)} Å) — xen phủ tối ưu tạo ${scenario.bondLabel}!`;
  } else if (distanceR < rEqAngstrom * 0.88) {
    regimeLabelVi = 'Khoảng cách quá gần — lực đẩy giữa 2 hạt nhân dương tăng vọt!';
  } else {
    regimeLabelVi = 'Hai orbital đang tiến lại gần — mật độ electron liên kết tăng dần.';
  }

  return {
    energyKjMol: Number(energyKjMol.toFixed(1)),
    overlapIntegral,
    regimeLabelVi,
  };
}

/**
 * Generates deterministic Monte Carlo probability cloud points |ψ|² for an atomic orbital.
 */
export function buildOrbitalCloudPositions(
  def: OrbitalDefinition,
  count = 2000
): { positions: Float32Array; colors: Float32Array } {
  const key = `${def.id}:${count}`;
  const cached = _cloudCache.get(key);
  if (cached) return cached;

  const posBuf = new Float32Array(count * 3);
  const colBuf = new Float32Array(count * 3);

  // Deterministic LCG PRNG so cloud never flickers across renders
  let seed = 1337 + def.n * 97 + def.l * 31 + def.id.charCodeAt(0) * 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Precomputed sRGB float channels (#67E8F9 and #FACC15)
  const posColor = new THREE.Color('#67E8F9');
  const negColor = new THREE.Color('#FACC15');

  const maxR = def.n === 1 ? 1.85 : def.n === 2 ? 2.4 : def.n === 3 ? 2.75 : 2.9;
  let tries = 0;
  let accepted = 0;

  while (accepted < count && tries < count * 35) {
    tries++;
    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const nx = s * Math.cos(phi);
    const ny = s * Math.sin(phi);
    const nz = u;

    // Sample radial r weighted toward outer shell
    const rNorm = Math.pow(rand(), 0.55);
    const r = rNorm * maxR;

    let radialSign = 1;
    let radialAmp = Math.sin(rNorm * Math.PI);
    if (def.id === '2s') {
      radialSign = rNorm < 0.38 ? -1 : 1;
      radialAmp = Math.abs(rNorm - 0.38) * (1 - rNorm * 0.72);
    } else if (def.id === '3s') {
      radialSign = rNorm < 0.28 ? 1 : rNorm < 0.62 ? -1 : 1;
      radialAmp = Math.abs(Math.sin(rNorm * Math.PI * 2.15)) * (1 - rNorm * 0.45);
    } else if (def.id === '3pz') {
      radialSign = rNorm < 0.42 ? -1 : 1;
      radialAmp = Math.abs(rNorm - 0.42) * (1 - rNorm * 0.5);
    }

    const ang = evalAngularWavefunction(def.id, nx, ny, nz);
    const psi = radialSign * radialAmp * ang;
    const prob = Math.min(1, psi * psi * 2.2);

    if (rand() < prob) {
      const off = accepted * 3;
      posBuf[off] = nx * r;
      posBuf[off + 1] = ny * r;
      posBuf[off + 2] = nz * r;
      const c = psi >= 0 ? posColor : negColor;
      colBuf[off] = c.r;
      colBuf[off + 1] = c.g;
      colBuf[off + 2] = c.b;
      accepted++;
    }
  }

  const out = {
    positions: accepted === count ? posBuf : posBuf.subarray(0, accepted * 3),
    colors: accepted === count ? colBuf : colBuf.subarray(0, accepted * 3),
  };
  if (_cloudCache.size > 32) {
    const oldest = _cloudCache.keys().next().value;
    if (oldest) _cloudCache.delete(oldest);
  }
  _cloudCache.set(key, out);
  return out;
}
