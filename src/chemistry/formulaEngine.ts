import { getElementBySymbol } from './elements';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export type FormulaViewMode = 'ctpt' | 'ctct' | 'lewis' | 'electron';
export type CtctSubMode = 'expanded' | 'condensed' | 'skeletal';
export type DegreeRoman = '0' | 'I' | 'II' | 'III' | 'IV';

export interface Diagram2DAtom {
  id: number;
  element: string;
  label: string; // e.g., "C" or condensed "CH₃" or "" for skeletal carbon vertex
  subscriptCount?: number; // for condensed CHn display
  isSkeletalVertex?: boolean;
  x: number;
  y: number;
  cpkColor: string;
  valenceElectrons: number;
  bondOrderSum: number;
  lonePairs: number;
  formalCharge: number;
  octetElectrons: number;
  lonePairAnglesRad: number[]; // clean angles around atom where no bonds sit
  degreeAngleSkeletalRad: number; // outward bisector wrt heavy-atom bonds
  degreeAngleFullRad: number; // outward bisector wrt all bonds
}

export interface Diagram2DBond {
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  aromatic?: boolean;
  isDative?: boolean;
  /** +1 or -1 along bond normal (-uy, ux) for asymmetric inner double bond placement */
  innerSide: 1 | -1;
}

export interface AtomDegreeDetail {
  atomId: number;
  element: string;
  label: string;
  carbonNeighborCount: number;
  degreeRoman: DegreeRoman;
  roleVi: string;
}

export interface FunctionalDegreeClassification {
  kind: 'alcohol' | 'phenol' | 'amine' | 'halide';
  atomId: number;
  groupAtomId: number;
  degreeRoman: 'I' | 'II' | 'III' | 'Phenol';
  titleVi: string;
  formulaPattern: string;
  ruleExplanationVi: string;
  reactionPredictionVi: string;
}

export interface OrganicDegreeReport {
  isOrganic: boolean;
  carbonCount: number;
  carbonDegrees: Record<'I' | 'II' | 'III' | 'IV', number>;
  carbonDetailsByAtomId: Record<number, AtomDegreeDetail>;
  functionalClassifications: FunctionalDegreeClassification[];
  skeletalSupported: boolean;
  skeletalSummaryNoteVi: string;
}

export interface FormulaAnalysis {
  formulaPlain: string;
  formulaSubscript: string;
  empiricalFormula: string;
  condensedText: string;
  molecularWeight: number;
  elementComposition: Array<{
    symbol: string;
    nameVi: string;
    count: number;
    percentMass: number;
    cpkColor: string;
  }>;
  fullAtoms: Diagram2DAtom[];
  fullBonds: Diagram2DBond[];
  condensedAtoms: Diagram2DAtom[];
  condensedBonds: Diagram2DBond[];
  skeletalAtoms: Diagram2DAtom[];
  skeletalBonds: Diagram2DBond[];
  organicDegrees: OrganicDegreeReport;
  totalValenceElectrons: number;
}

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

export function toSubscriptNumber(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUBSCRIPT_DIGITS[Number(ch)] ?? ch)
    .join('');
}

export function formatFormulaSubscript(atoms: AtomRecord[]): string {
  if (atoms.length === 0) return '—';
  const counts = new Map<string, number>();
  for (const a of atoms) {
    counts.set(a.element, (counts.get(a.element) ?? 0) + 1);
  }
  const ordered: string[] = [];
  if (counts.has('C')) ordered.push('C');
  if (counts.has('H')) ordered.push('H');
  const rest = Array.from(counts.keys())
    .filter((k) => k !== 'C' && k !== 'H')
    .sort((a, b) => a.localeCompare(b));
  ordered.push(...rest);

  return ordered
    .map((sym) => {
      const c = counts.get(sym) ?? 0;
      return c > 1 ? `${sym}${toSubscriptNumber(c)}` : sym;
    })
    .join('');
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatEmpiricalFormula(atoms: AtomRecord[]): string {
  if (atoms.length === 0) return '—';
  const counts = new Map<string, number>();
  for (const a of atoms) {
    counts.set(a.element, (counts.get(a.element) ?? 0) + 1);
  }
  let g = 0;
  for (const c of counts.values()) {
    g = g === 0 ? c : gcd(g, c);
  }
  const reducedAtoms: AtomRecord[] = [];
  for (const [el, c] of counts.entries()) {
    const k = Math.max(1, Math.round(c / (g || 1)));
    for (let i = 0; i < k; i++) {
      reducedAtoms.push({
        id: i,
        element: el,
        atomicNumber: 1,
        x: 0,
        y: 0,
        z: 0,
      });
    }
  }
  return formatFormulaSubscript(reducedAtoms);
}

const VALENCE_ELECTRONS_BY_SYMBOL: Record<string, number> = {
  H: 1, Li: 1, Na: 1, K: 1, Rb: 1, Cs: 1, Fr: 1,
  Be: 2, Mg: 2, Ca: 2, Sr: 2, Ba: 2, Ra: 2, He: 2,
  B: 3, Al: 3, Ga: 3, In: 3, Tl: 3,
  C: 4, Si: 4, Ge: 4, Sn: 4, Pb: 4,
  N: 5, P: 5, As: 5, Sb: 5, Bi: 5,
  O: 6, S: 6, Se: 6, Te: 6, Po: 6,
  F: 7, Cl: 7, Br: 7, I: 7, At: 7,
  Ne: 8, Ar: 8, Kr: 8, Xe: 8, Rn: 8,
};

/**
 * Valence electrons for main-group elements (used in Lewis / Electron / VSEPR).
 */
export function getValenceElectronCount(symbol: string): number {
  if (VALENCE_ELECTRONS_BY_SYMBOL[symbol] !== undefined) {
    return VALENCE_ELECTRONS_BY_SYMBOL[symbol];
  }
  const el = getElementBySymbol(symbol);
  return Math.max(1, Math.min(8, el.standardValence || 2));
}

/**
 * Compute formal charge & non-bonding lone pairs for atom i in a neutral molecule
 * or explicitly charged atom.
 */
export function computeAtomLewisStats(
  atom: AtomRecord,
  bonds: BondRecord[]
): {
  valenceElectrons: number;
  bondOrderSum: number;
  lonePairs: number;
  formalCharge: number;
  octetElectrons: number;
  isDativeCenter: boolean;
} {
  const V = getValenceElectronCount(atom.element);
  let B = 0;
  for (const b of bonds) {
    if (b.a === atom.id || b.b === atom.id) {
      B += b.aromatic ? 1.5 : b.order;
    }
  }
  const roundedB = Math.round(B);
  const explicitCharge = atom.charge ?? 0;

  if (atom.element === 'H') {
    return {
      valenceElectrons: 1,
      bondOrderSum: roundedB,
      lonePairs: roundedB === 0 ? 0 : 0,
      formalCharge: explicitCharge,
      octetElectrons: roundedB * 2,
      isDativeCenter: false,
    };
  }

  // Standard main-group octet-satisfied lone pair deduction
  // e.g. C (V=4, B=4 -> LP=0), N (V=5, B=3 -> LP=1; B=4 -> LP=0, +1),
  // O (V=6, B=2 -> LP=2; B=3 -> LP=1, +1; B=1 -> LP=3, -1), Cl (V=7, B=1 -> LP=3)
  let nonBondingElectrons: number;
  let formalCharge = explicitCharge;

  if (atom.element === 'B' || atom.element === 'Be' || atom.element === 'Al') {
    nonBondingElectrons = Math.max(0, V - roundedB - explicitCharge);
  } else if (roundedB === 0) {
    nonBondingElectrons = Math.max(0, V - explicitCharge);
  } else if (atom.element === 'P' || atom.element === 'S' || atom.element === 'Cl' || atom.element === 'Br' || atom.element === 'I' || atom.element === 'Xe') {
    // Hypervalent or normal main-group
    const rem = V - roundedB - explicitCharge;
    if (rem >= 0) {
      nonBondingElectrons = rem;
    } else {
      nonBondingElectrons = Math.max(0, 8 - 2 * roundedB);
      formalCharge = V - nonBondingElectrons - roundedB;
    }
  } else {
    // C, N, O, F: obey octet (max 8 electrons)
    const maxNonBondingFromOctet = Math.max(0, 8 - 2 * roundedB);
    const neutralNonBonding = Math.max(0, V - roundedB);
    nonBondingElectrons = Math.min(maxNonBondingFromOctet, neutralNonBonding + (roundedB > V ? 0 : 0));
    // Specifically for CO (C has B=3, V=4 -> maxNonBonding=2, C gets 1 lone pair & formalCharge=-1; O gets 1 lone pair & formalCharge=+1)
    if (roundedB === 3 && atom.element === 'C') {
      nonBondingElectrons = 2;
    }
    if (roundedB === 4 && atom.element === 'N') {
      nonBondingElectrons = 0;
    }
    if (roundedB === 3 && atom.element === 'O') {
      nonBondingElectrons = 2;
    }
    if (roundedB === 1 && atom.element === 'O') {
      nonBondingElectrons = 6;
    }
    if (explicitCharge !== 0) {
      nonBondingElectrons = Math.max(0, Math.min(maxNonBondingFromOctet, V - roundedB - explicitCharge));
      formalCharge = explicitCharge;
    } else {
      formalCharge = V - nonBondingElectrons - roundedB;
    }
  }

  const lonePairs = Math.floor(nonBondingElectrons / 2);
  const octetElectrons = roundedB * 2 + lonePairs * 2;
  const isDativeCenter =
    (atom.element === 'N' && roundedB === 4) ||
    (atom.element === 'O' && roundedB === 3) ||
    (atom.element === 'C' && roundedB === 3 && formalCharge < 0);

  return {
    valenceElectrons: V,
    bondOrderSum: roundedB,
    lonePairs,
    formalCharge,
    octetElectrons,
    isDativeCenter,
  };
}

/**
 * Project 3D coordinates cleanly onto top-2 variance plane, then normalize bond scale
 * and apply fast 2D overlap relaxation so 2D Kekulé / Lewis diagrams never collide.
 */
function project3DToClean2D(
  atoms: AtomRecord[],
  bonds: BondRecord[]
): Map<number, { x: number; y: number }> {
  const result = new Map<number, { x: number; y: number }>();
  if (atoms.length === 0) return result;
  if (atoms.length === 1) {
    result.set(atoms[0].id, { x: 0, y: 0 });
    return result;
  }

  // Center coordinates
  let mx = 0;
  let my = 0;
  let mz = 0;
  for (const a of atoms) {
    mx += a.x;
    my += a.y;
    mz += a.z;
  }
  mx /= atoms.length;
  my /= atoms.length;
  mz /= atoms.length;

  const centered = atoms.map((a) => [a.x - mx, a.y - my, a.z - mz] as [number, number, number]);

  // 3x3 covariance matrix -> find top 2 orthogonal axes via Jacobi rotations
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const [x, y, z] of centered) {
    cov[0][0] += x * x;
    cov[0][1] += x * y;
    cov[0][2] += x * z;
    cov[1][0] += y * x;
    cov[1][1] += y * y;
    cov[1][2] += y * z;
    cov[2][0] += z * x;
    cov[2][1] += z * y;
    cov[2][2] += z * z;
  }

  const vecs = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const mat = cov.map((r) => [...r]);

  for (let iter = 0; iter < 18; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = Math.abs(mat[0][1]);
    if (Math.abs(mat[0][2]) > maxOff) {
      p = 0;
      q = 2;
      maxOff = Math.abs(mat[0][2]);
    }
    if (Math.abs(mat[1][2]) > maxOff) {
      p = 1;
      q = 2;
      maxOff = Math.abs(mat[1][2]);
    }
    if (maxOff < 1e-9) break;

    const app = mat[p][p];
    const aqq = mat[q][q];
    const apq = mat[p][q];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let k = 0; k < 3; k++) {
      if (k !== p && k !== q) {
        const mkp = mat[k][p];
        const mkq = mat[k][q];
        mat[k][p] = c * mkp - s * mkq;
        mat[p][k] = mat[k][p];
        mat[k][q] = s * mkp + c * mkq;
        mat[q][k] = mat[k][q];
      }
    }
    mat[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    mat[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    mat[p][q] = 0;
    mat[q][p] = 0;

    for (let k = 0; k < 3; k++) {
      const vkp = vecs[k][p];
      const vkq = vecs[k][q];
      vecs[k][p] = c * vkp - s * vkq;
      vecs[k][q] = s * vkp + c * vkq;
    }
  }

  const order = [0, 1, 2].sort((i, j) => mat[j][j] - mat[i][i]);
  const axisU = [vecs[0][order[0]], vecs[1][order[0]], vecs[2][order[0]]];
  const axisV = [vecs[0][order[1]], vecs[1][order[1]], vecs[2][order[1]]];

  // Initial 2D projection
  const pts = atoms.map((a, idx) => {
    const [cx, cy, cz] = centered[idx];
    // Add slight z contribution if molecule is strictly tetrahedral/pyramidal so H's don't overlap center
    const axisW = [vecs[0][order[2]], vecs[1][order[2]], vecs[2][order[2]]];
    const u = cx * axisU[0] + cy * axisU[1] + cz * axisU[2] + 0.18 * (cx * axisW[0] + cy * axisW[1] + cz * axisW[2]);
    const v = cx * axisV[0] + cy * axisV[1] + cz * axisV[2] + 0.14 * (cx * axisW[0] + cy * axisW[1] + cz * axisW[2]);
    return { id: a.id, x: u, y: v };
  });

  // Normalize average bond length to ~1.0 unit
  const ptById = new Map(pts.map((p) => [p.id, p]));
  let totalBondLen = 0;
  let bondCount = 0;
  for (const b of bonds) {
    const pa = ptById.get(b.a);
    const pb = ptById.get(b.b);
    if (pa && pb) {
      totalBondLen += Math.hypot(pb.x - pa.x, pb.y - pa.y);
      bondCount += 1;
    }
  }
  const scale = bondCount > 0 && totalBondLen > 1e-4 ? bondCount / totalBondLen : 1;
  for (const p of pts) {
    p.x *= scale;
    p.y *= scale;
  }

  // Light 2D repulsion + bond spring relaxation to separate overlapping hydrogens cleanly
  const isPlanarPreset = atoms.every((a) => Math.abs(a.z - atoms[0].z) < 0.08);
  const iterations = isPlanarPreset ? 6 : 28;
  for (let it = 0; it < iterations; it++) {
    const forces = pts.map(() => ({ fx: 0, fy: 0 }));

    // Non-bonded repulsion if atoms are too close in 2D projection
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j].x - pts[i].x;
        let dy = pts[j].y - pts[i].y;
        let d = Math.hypot(dx, dy);
        if (d < 1e-4) {
          dx = 0.08 * Math.cos(i + j);
          dy = 0.08 * Math.sin(i + j);
          d = Math.hypot(dx, dy);
        }
        const minSep = 0.68;
        if (d < minSep) {
          const push = ((minSep - d) / d) * 0.24;
          forces[i].fx -= dx * push;
          forces[i].fy -= dy * push;
          forces[j].fx += dx * push;
          forces[j].fy += dy * push;
        }
      }
    }

    // Bond length gentle target = 1.0 (only strong if collapsed)
    for (const b of bonds) {
      const ia = pts.findIndex((p) => p.id === b.a);
      const ib = pts.findIndex((p) => p.id === b.b);
      if (ia < 0 || ib < 0) continue;
      let dx = pts[ib].x - pts[ia].x;
      let dy = pts[ib].y - pts[ia].y;
      let d = Math.hypot(dx, dy);
      if (d < 1e-4) {
        dx = 0.2;
        dy = 0.2;
        d = Math.hypot(dx, dy);
      }
      const target = 1.0;
      const pull = ((d - target) / d) * (isPlanarPreset ? 0.05 : 0.15);
      forces[ia].fx += dx * pull;
      forces[ia].fy += dy * pull;
      forces[ib].fx -= dx * pull;
      forces[ib].fy -= dy * pull;
    }

    for (let i = 0; i < pts.length; i++) {
      pts[i].x += forces[i].fx;
      pts[i].y += forces[i].fy;
    }
  }

  for (const p of pts) {
    result.set(p.id, { x: p.x, y: p.y });
  }
  return result;
}

function normalizeAngleRad(a: number): number {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}

function angularDistanceRad(a: number, b: number): number {
  let diff = Math.abs(a - b) % (2 * Math.PI);
  if (diff > Math.PI) diff = 2 * Math.PI - diff;
  return diff;
}

function findWidestGapAngles(occupiedAngles: number[], count: number): number[] {
  if (count <= 0) return [];
  if (occupiedAngles.length === 0) {
    if (count === 4) return [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    if (count === 3) return [Math.PI / 2, -5 * (Math.PI / 6), -Math.PI / 6];
    if (count === 2) return [Math.PI * 0.85, Math.PI * 0.15];
    return [0];
  }
  if (occupiedAngles.length === 1) {
    const opp = normalizeAngleRad(occupiedAngles[0] + Math.PI);
    if (count === 1) return [opp];
    if (count === 2) return [normalizeAngleRad(opp - Math.PI / 3), normalizeAngleRad(opp + Math.PI / 3)];
    if (count === 3) return [normalizeAngleRad(opp - Math.PI / 2), opp, normalizeAngleRad(opp + Math.PI / 2)];
  }

  const sorted = [...occupiedAngles].map(normalizeAngleRad).sort((a, b) => a - b);
  let bestStart = sorted[0];
  let bestSpan = 0;
  for (let i = 0; i < sorted.length; i++) {
    const a1 = sorted[i];
    const a2 = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI;
    const span = a2 - a1;
    if (span > bestSpan) {
      bestSpan = span;
      bestStart = a1;
    }
  }
  const margin = Math.min(bestSpan * 0.22, Math.PI / 4);
  const usable = Math.max(0.15, bestSpan - 2 * margin);
  if (count === 1) {
    return [normalizeAngleRad(bestStart + bestSpan * 0.5)];
  }
  const res: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    res.push(normalizeAngleRad(bestStart + margin + t * usable));
  }
  return res;
}

/**
 * Clean 2D Kekule / Skeletal planar graph layout for organic & main-group molecules:
 * renders single rings as regular polygons (upright/flat-top benzene hexagons, triangles)
 * and acyclic backbones as crisp 120 deg zig-zags (or 180 deg sp / 90 deg quaternary crosses).
 * Falls back to project3DToClean2D for fused polycyclics, disconnected graphs, or large assemblies.
 */
function buildCleanKekule2D(
  atoms: AtomRecord[],
  bonds: BondRecord[]
): Map<number, { x: number; y: number }> {
  const heavyAtoms = atoms.filter((a) => a.element !== 'H');
  if (heavyAtoms.length < 2 || heavyAtoms.length > 42) {
    return project3DToClean2D(atoms, bonds);
  }

  const atomById = new Map(atoms.map((a) => [a.id, a]));
  const heavyIdSet = new Set(heavyAtoms.map((a) => a.id));
  const heavyAdj = new Map<
    number,
    Array<{ to: number; order: 1 | 2 | 3; aromatic?: boolean }>
  >();
  for (const a of heavyAtoms) heavyAdj.set(a.id, []);

  let heavyBondCount = 0;
  for (const b of bonds) {
    if (heavyIdSet.has(b.a) && heavyIdSet.has(b.b)) {
      heavyAdj.get(b.a)?.push({ to: b.b, order: b.order, aromatic: b.aromatic });
      heavyAdj.get(b.b)?.push({ to: b.a, order: b.order, aromatic: b.aromatic });
      heavyBondCount += 1;
    }
  }

  // Verify single connected heavy component
  const visitedComp = new Set<number>();
  const bfsQueue: number[] = [heavyAtoms[0].id];
  visitedComp.add(heavyAtoms[0].id);
  while (bfsQueue.length > 0) {
    const u = bfsQueue.shift()!;
    for (const nb of heavyAdj.get(u) ?? []) {
      if (!visitedComp.has(nb.to)) {
        visitedComp.add(nb.to);
        bfsQueue.push(nb.to);
      }
    }
  }
  if (visitedComp.size !== heavyAtoms.length) {
    return project3DToClean2D(atoms, bonds);
  }

  const cyclomatic = heavyBondCount - heavyAtoms.length + 1;
  if (cyclomatic > 1) {
    // Fused polycyclic / bridged systems: use 3D PCA projection
    return project3DToClean2D(atoms, bonds);
  }

  const coords = new Map<number, { x: number; y: number }>();

  const isLinearSp = (nodeId: number): boolean => {
    const nbs = heavyAdj.get(nodeId) ?? [];
    if (nbs.some((e) => e.order === 3)) return true;
    const doubleCount = nbs.filter((e) => e.order === 2).length;
    return doubleCount >= 2 && nbs.length === 2;
  };

  const subtreeSize = (startId: number, blocked: Set<number>): number => {
    const seen = new Set<number>(blocked);
    const q = [startId];
    seen.add(startId);
    let count = 0;
    while (q.length > 0) {
      const curr = q.shift()!;
      count += 1;
      for (const nb of heavyAdj.get(curr) ?? []) {
        if (!seen.has(nb.to)) {
          seen.add(nb.to);
          q.push(nb.to);
        }
      }
    }
    return count;
  };

  const minDistanceToCoords = (
    x: number,
    y: number,
    ignoreId?: number
  ): number => {
    let minD = Infinity;
    for (const [id, pt] of coords.entries()) {
      if (id === ignoreId) continue;
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const placeSubstituentTree = (
    parentId: number,
    nodeId: number,
    inAngleToParent: number,
    turnSign: 1 | -1
  ) => {
    const pos = coords.get(nodeId);
    if (!pos) return;
    const children = (heavyAdj.get(nodeId) ?? [])
      .filter((e) => !coords.has(e.to))
      .sort((a, b) => {
        const blocked = new Set(coords.keys());
        return subtreeSize(b.to, blocked) - subtreeSize(a.to, blocked);
      });
    if (children.length === 0) return;

    const fwd = normalizeAngleRad(inAngleToParent + Math.PI);

    if (children.length === 1) {
      let chosenAngle = fwd;
      let nextTurn: 1 | -1 = turnSign;

      if (!isLinearSp(nodeId)) {
        const candA = normalizeAngleRad(fwd + turnSign * (Math.PI / 3));
        const candB = normalizeAngleRad(fwd - turnSign * (Math.PI / 3));
        const dA = minDistanceToCoords(
          pos.x + Math.cos(candA),
          pos.y + Math.sin(candA),
          nodeId
        );
        const dB = minDistanceToCoords(
          pos.x + Math.cos(candB),
          pos.y + Math.sin(candB),
          nodeId
        );
        if (dA + 0.08 >= dB) {
          chosenAngle = candA;
          nextTurn = turnSign === 1 ? -1 : 1;
        } else {
          chosenAngle = candB;
          nextTurn = turnSign;
        }
      }

      const child = children[0];
      coords.set(child.to, {
        x: pos.x + Math.cos(chosenAngle),
        y: pos.y + Math.sin(chosenAngle),
      });
      placeSubstituentTree(
        nodeId,
        child.to,
        normalizeAngleRad(chosenAngle + Math.PI),
        nextTurn
      );
      return;
    }

    if (children.length === 2) {
      const a1 = normalizeAngleRad(fwd + Math.PI / 3);
      const a2 = normalizeAngleRad(fwd - Math.PI / 3);
      // Pick assignment that maximizes clearance for the larger subtree
      const s1 =
        minDistanceToCoords(pos.x + Math.cos(a1), pos.y + Math.sin(a1), nodeId) +
        minDistanceToCoords(pos.x + Math.cos(a2), pos.y + Math.sin(a2), nodeId);
      const c0 = children[0];
      const c1 = children[1];
      const d1a = minDistanceToCoords(pos.x + Math.cos(a1), pos.y + Math.sin(a1), nodeId);
      const d1b = minDistanceToCoords(pos.x + Math.cos(a2), pos.y + Math.sin(a2), nodeId);
      const firstAngle = s1 >= 0 && d1a >= d1b ? a1 : a2;
      const secondAngle = firstAngle === a1 ? a2 : a1;

      coords.set(c0.to, {
        x: pos.x + Math.cos(firstAngle),
        y: pos.y + Math.sin(firstAngle),
      });
      coords.set(c1.to, {
        x: pos.x + Math.cos(secondAngle),
        y: pos.y + Math.sin(secondAngle),
      });
      placeSubstituentTree(
        nodeId,
        c0.to,
        normalizeAngleRad(firstAngle + Math.PI),
        firstAngle === a1 ? -1 : 1
      );
      placeSubstituentTree(
        nodeId,
        c1.to,
        normalizeAngleRad(secondAngle + Math.PI),
        secondAngle === a1 ? -1 : 1
      );
      return;
    }

    // 3 heavy children -> 90 deg cross
    const crossAngles = [
      normalizeAngleRad(fwd + Math.PI / 2),
      fwd,
      normalizeAngleRad(fwd - Math.PI / 2),
    ];
    children.slice(0, 3).forEach((ch, idx) => {
      const ang = crossAngles[idx];
      coords.set(ch.to, {
        x: pos.x + Math.cos(ang),
        y: pos.y + Math.sin(ang),
      });
      placeSubstituentTree(nodeId, ch.to, normalizeAngleRad(ang + Math.PI), 1);
    });
  };

  if (cyclomatic === 1) {
    // Peel leaf heavy atoms to isolate the exact single cycle
    const degMap = new Map<number, number>();
    const peeled = new Set<number>();
    const peelQueue: number[] = [];
    for (const a of heavyAtoms) {
      const deg = (heavyAdj.get(a.id) ?? []).length;
      degMap.set(a.id, deg);
      if (deg <= 1) peelQueue.push(a.id);
    }
    while (peelQueue.length > 0) {
      const u = peelQueue.shift()!;
      if (peeled.has(u)) continue;
      peeled.add(u);
      for (const nb of heavyAdj.get(u) ?? []) {
        if (!peeled.has(nb.to)) {
          const nd = (degMap.get(nb.to) ?? 0) - 1;
          degMap.set(nb.to, nd);
          if (nd <= 1) peelQueue.push(nb.to);
        }
      }
    }

    const ringNodes = heavyAtoms.filter((a) => !peeled.has(a.id)).map((a) => a.id);
    if (ringNodes.length < 3 || ringNodes.length > 10) {
      return project3DToClean2D(atoms, bonds);
    }

    const ringSet = new Set(ringNodes);
    // Order ring nodes sequentially around the cycle
    const orderedRing: number[] = [ringNodes[0]];
    const ringVisited = new Set<number>([ringNodes[0]]);
    while (orderedRing.length < ringNodes.length) {
      const curr = orderedRing[orderedRing.length - 1];
      const nextNb = (heavyAdj.get(curr) ?? []).find(
        (nb) => ringSet.has(nb.to) && !ringVisited.has(nb.to)
      );
      if (!nextNb) break;
      orderedRing.push(nextNb.to);
      ringVisited.add(nextNb.to);
    }

    // Choose anchor ring atom with largest substituent subtree
    let anchorIdx = 0;
    let maxExtSize = -1;
    orderedRing.forEach((rid, idx) => {
      const extNbs = (heavyAdj.get(rid) ?? []).filter((e) => !ringSet.has(e.to));
      const extSize = extNbs.reduce((s, e) => s + subtreeSize(e.to, ringSet), 0);
      if (extSize > maxExtSize) {
        maxExtSize = extSize;
        anchorIdx = idx;
      }
    });

    const n = orderedRing.length;
    const radius = 1 / (2 * Math.sin(Math.PI / n));
    const baseRotation =
      maxExtSize <= 0
        ? Math.PI / 2
        : 0; // put largest substituent pointing straight right (0 deg), or upright apex when unsubstituted

    for (let i = 0; i < n; i++) {
      const rid = orderedRing[i];
      const theta = normalizeAngleRad(
        baseRotation + ((i - anchorIdx) * 2 * Math.PI) / n
      );
      coords.set(rid, {
        x: radius * Math.cos(theta),
        y: radius * Math.sin(theta),
      });
    }

    // Grow all external substituents radially outward
    for (const rid of orderedRing) {
      const rPos = coords.get(rid)!;
      const outAngle = Math.atan2(rPos.y, rPos.x);
      const extChildren = (heavyAdj.get(rid) ?? [])
        .filter((e) => !ringSet.has(e.to))
        .sort((a, b) => subtreeSize(b.to, ringSet) - subtreeSize(a.to, ringSet));

      if (extChildren.length === 1) {
        const ch = extChildren[0];
        coords.set(ch.to, {
          x: rPos.x + Math.cos(outAngle),
          y: rPos.y + Math.sin(outAngle),
        });
        const turnSign: 1 | -1 = Math.sin(outAngle) >= 0 ? -1 : 1;
        placeSubstituentTree(
          rid,
          ch.to,
          normalizeAngleRad(outAngle + Math.PI),
          turnSign
        );
      } else if (extChildren.length >= 2) {
        extChildren.forEach((ch, idx) => {
          const offset = (idx - (extChildren.length - 1) / 2) * (Math.PI / 2.8);
          const ang = normalizeAngleRad(outAngle + offset);
          coords.set(ch.to, {
            x: rPos.x + Math.cos(ang),
            y: rPos.y + Math.sin(ang),
          });
          placeSubstituentTree(rid, ch.to, normalizeAngleRad(ang + Math.PI), 1);
        });
      }
    }
  } else {
    // Acyclic heavy tree: check for compact 4-way cross first (e.g. tert-butanol)
    const centerDeg4 =
      heavyAtoms.length <= 8
        ? heavyAtoms.find((a) => (heavyAdj.get(a.id) ?? []).length === 4)
        : undefined;

    if (centerDeg4) {
      coords.set(centerDeg4.id, { x: 0, y: 0 });
      const nbs = [...(heavyAdj.get(centerDeg4.id) ?? [])].sort((a, b) => {
        const ae = atomById.get(a.to)?.element !== 'C' ? 1 : 0;
        const be = atomById.get(b.to)?.element !== 'C' ? 1 : 0;
        return be - ae;
      });
      const crossAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      nbs.slice(0, 4).forEach((nb, idx) => {
        const ang = crossAngles[idx];
        coords.set(nb.to, { x: Math.cos(ang), y: Math.sin(ang) });
        placeSubstituentTree(centerDeg4.id, nb.to, normalizeAngleRad(ang + Math.PI), 1);
      });
    } else {
      // Find longest path (tree diameter) via 2 BFS passes
      const bfsFarthest = (startId: number): { id: number; parent: Map<number, number | null> } => {
        const parent = new Map<number, number | null>([[startId, null]]);
        const q = [startId];
        let last = startId;
        while (q.length > 0) {
          const u = q.shift()!;
          last = u;
          for (const nb of heavyAdj.get(u) ?? []) {
            if (!parent.has(nb.to)) {
              parent.set(nb.to, u);
              q.push(nb.to);
            }
          }
        }
        return { id: last, parent };
      };
      const pass1 = bfsFarthest(heavyAtoms[0].id);
      const pass2 = bfsFarthest(pass1.id);
      const mainChain: number[] = [];
      let cur: number | null = pass2.id;
      while (cur !== null) {
        mainChain.push(cur);
        cur = pass2.parent.get(cur) ?? null;
      }
      mainChain.reverse();

      // Lay out main chain left-to-right zig-zag (+30 deg / -30 deg)
      coords.set(mainChain[0], { x: 0, y: 0 });
      let lastAngle = Math.PI / 6;
      for (let i = 0; i < mainChain.length - 1; i++) {
        const u = mainChain[i];
        const v = mainChain[i + 1];
        const uPos = coords.get(u)!;
        let stepAngle: number;
        if (i > 0 && isLinearSp(u)) {
          stepAngle = lastAngle;
        } else if (i === 0 && isLinearSp(v)) {
          stepAngle = 0;
        } else {
          stepAngle = i % 2 === 0 ? Math.PI / 6 : -Math.PI / 6;
        }
        lastAngle = stepAngle;
        coords.set(v, {
          x: uPos.x + Math.cos(stepAngle),
          y: uPos.y + Math.sin(stepAngle),
        });
      }

      // Attach side branches cleanly along widest open bisectors
      for (const u of mainChain) {
        const uPos = coords.get(u)!;
        const sideChildren = (heavyAdj.get(u) ?? []).filter((e) => !coords.has(e.to));
        if (sideChildren.length === 0) continue;
        const occupied = (heavyAdj.get(u) ?? [])
          .filter((e) => coords.has(e.to))
          .map((e) => {
            const p = coords.get(e.to)!;
            return Math.atan2(p.y - uPos.y, p.x - uPos.x);
          });
        const openAngles = findWidestGapAngles(occupied, sideChildren.length);
        sideChildren.forEach((ch, idx) => {
          const ang = openAngles[idx] ?? 0;
          coords.set(ch.to, {
            x: uPos.x + Math.cos(ang),
            y: uPos.y + Math.sin(ang),
          });
          placeSubstituentTree(u, ch.to, normalizeAngleRad(ang + Math.PI), 1);
        });
      }
    }
  }

  // Fallback check: make sure all heavy atoms were placed without severe collision
  if (coords.size !== heavyAtoms.length) {
    return project3DToClean2D(atoms, bonds);
  }
  for (let i = 0; i < heavyAtoms.length; i++) {
    const pi = coords.get(heavyAtoms[i].id)!;
    for (let j = i + 1; j < heavyAtoms.length; j++) {
      const pj = coords.get(heavyAtoms[j].id)!;
      if (Math.hypot(pj.x - pi.x, pj.y - pi.y) < 0.42) {
        return project3DToClean2D(atoms, bonds);
      }
    }
  }

  // Place Hydrogen atoms cleanly around their heavy atom parents
  const hByHeavy = new Map<number, AtomRecord[]>();
  const orphanHs: AtomRecord[] = [];
  for (const a of atoms) {
    if (a.element !== 'H') continue;
    const inc = bonds.filter((b) => b.a === a.id || b.b === a.id);
    if (inc.length !== 1) {
      orphanHs.push(a);
      continue;
    }
    const parentId = inc[0].a === a.id ? inc[0].b : inc[0].a;
    if (!coords.has(parentId)) {
      orphanHs.push(a);
      continue;
    }
    if (!hByHeavy.has(parentId)) hByHeavy.set(parentId, []);
    hByHeavy.get(parentId)!.push(a);
  }
  if (orphanHs.length > 0) {
    return project3DToClean2D(atoms, bonds);
  }

  const hBondLen = 0.78;
  for (const [parentId, hs] of hByHeavy.entries()) {
    const pPos = coords.get(parentId)!;
    const occupied = (heavyAdj.get(parentId) ?? [])
      .map((e) => {
        const np = coords.get(e.to);
        return np ? Math.atan2(np.y - pPos.y, np.x - pPos.x) : null;
      })
      .filter((v): v is number => v !== null);
    const hAngles = findWidestGapAngles(occupied, hs.length);
    hs.forEach((hAtom, idx) => {
      const ang = hAngles[idx] ?? 0;
      coords.set(hAtom.id, {
        x: pPos.x + hBondLen * Math.cos(ang),
        y: pPos.y + hBondLen * Math.sin(ang),
      });
    });
  }

  // Center coordinates around (0, 0)
  let sumX = 0;
  let sumY = 0;
  for (const pt of coords.values()) {
    sumX += pt.x;
    sumY += pt.y;
  }
  const mx = sumX / coords.size;
  const my = sumY / coords.size;
  for (const pt of coords.values()) {
    pt.x -= mx;
    pt.y -= my;
  }

  return coords;
}

/**
 * Choose angular directions around atom `i` farthest away from outgoing bond angles
 * so lone-pair electron dots never overlap covalent bond lines.
 */
function computeLonePairAngles(
  atomId: number,
  lonePairs: number,
  coords: Map<number, { x: number; y: number }>,
  bonds: BondRecord[]
): number[] {
  if (lonePairs <= 0) return [];
  const center = coords.get(atomId);
  if (!center) return [];

  const bondAngles: number[] = [];
  for (const b of bonds) {
    const otherId = b.a === atomId ? b.b : b.b === atomId ? b.a : null;
    if (otherId === null) continue;
    const other = coords.get(otherId);
    if (!other) continue;
    bondAngles.push(Math.atan2(other.y - center.y, other.x - center.x));
  }

  if (bondAngles.length === 0) {
    return Array.from({ length: lonePairs }, (_, idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / lonePairs);
  }

  const chosen: number[] = [];
  const candidates = 36;
  for (let lp = 0; lp < lonePairs; lp++) {
    let bestAngle = 0;
    let bestMinDist = -1;
    const allOccupied = [...bondAngles, ...chosen];

    for (let k = 0; k < candidates; k++) {
      const cand = -Math.PI / 2 + (k * 2 * Math.PI) / candidates;
      let minDist = Infinity;
      for (const occ of allOccupied) {
        const diff = angularDistanceRad(cand, occ);
        if (diff < minDist) minDist = diff;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestAngle = cand;
      }
    }
    chosen.push(bestAngle);
  }
  return chosen;
}

/**
 * Choose cleanest outward bisector direction for Roman degree labels (I, II, III, IV, C0)
 * maximizing angular separation from bonds and breaking ties outward from nearby non-bonded atoms.
 */
function computeBestOutwardAngle(
  atomId: number,
  coords: Map<number, { x: number; y: number }>,
  bonds: BondRecord[],
  atoms: AtomRecord[],
  heavyOnly: boolean
): number {
  const center = coords.get(atomId);
  if (!center) return Math.PI / 3;
  const atomById = new Map(atoms.map((a) => [a.id, a]));

  const bondAngles: number[] = [];
  const bondedSet = new Set<number>([atomId]);
  for (const b of bonds) {
    const otherId = b.a === atomId ? b.b : b.b === atomId ? b.a : null;
    if (otherId === null) continue;
    const otherAtom = atomById.get(otherId);
    if (heavyOnly && otherAtom?.element === 'H') continue;
    bondedSet.add(otherId);
    const otherPos = coords.get(otherId);
    if (!otherPos) continue;
    bondAngles.push(Math.atan2(otherPos.y - center.y, otherPos.x - center.x));
  }

  if (bondAngles.length === 0) return Math.PI / 4;

  let bestAngle = Math.PI / 3;
  let bestScore = -Infinity;
  const candidates = 72;

  for (let k = 0; k < candidates; k++) {
    const cand = -Math.PI + (k * 2 * Math.PI) / candidates;
    let minAngDist = Infinity;
    for (const occ of bondAngles) {
      const d = angularDistanceRad(cand, occ);
      if (d < minAngDist) minAngDist = d;
    }

    // Tie-breaker: probe a point 0.42 units outward and prefer staying away from other heavy atoms
    const px = center.x + 0.42 * Math.cos(cand);
    const py = center.y + 0.42 * Math.sin(cand);
    let minSpatialClearance = 2.0;
    for (const other of atoms) {
      if (other.id === atomId || bondedSet.has(other.id)) continue;
      if (heavyOnly && other.element === 'H') continue;
      const op = coords.get(other.id);
      if (!op) continue;
      const d = Math.hypot(op.x - px, op.y - py);
      if (d < minSpatialClearance) minSpatialClearance = d;
    }

    const score = minAngDist * 10 + Math.min(minSpatialClearance, 1.5) * 0.45;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = cand;
    }
  }

  return bestAngle;
}

/**
 * Determine innerSide (+1 or -1 along SVG bond normal (-uy_svg, ux_svg)) for each bond
 * so double bonds draw their shorter inset parallel line toward the ring interior or concave bend.
 */
function computeBondInnerSides(
  atoms: AtomRecord[],
  bonds: BondRecord[],
  coords: Map<number, { x: number; y: number }>
): Map<number, 1 | -1> {
  const result = new Map<number, 1 | -1>();
  const atomById = new Map(atoms.map((a) => [a.id, a]));
  const heavyAdj = new Map<number, number[]>();
  for (const a of atoms) {
    if (a.element !== 'H') heavyAdj.set(a.id, []);
  }
  for (const b of bonds) {
    const aa = atomById.get(b.a);
    const bb = atomById.get(b.b);
    if (aa?.element !== 'H' && bb?.element !== 'H') {
      heavyAdj.get(b.a)?.push(b.b);
      heavyAdj.get(b.b)?.push(b.a);
    }
  }

  // BFS shortest cycle containing edge (a, b) with length <= 8
  const findShortestCycle = (a: number, b: number): number[] | null => {
    const parent = new Map<number, number | null>([[a, null]]);
    const dist = new Map<number, number>([[a, 0]]);
    const q = [a];
    while (q.length > 0) {
      const u = q.shift()!;
      const du = dist.get(u)!;
      if (du >= 7) continue;
      for (const v of heavyAdj.get(u) ?? []) {
        if ((u === a && v === b) || (u === b && v === a)) continue;
        if (!parent.has(v)) {
          parent.set(v, u);
          dist.set(v, du + 1);
          if (v === b) {
            const path: number[] = [];
            let cur: number | null = b;
            while (cur !== null) {
              path.push(cur);
              cur = parent.get(cur) ?? null;
            }
            return path;
          }
          q.push(v);
        }
      }
    }
    return null;
  };

  for (const b of bonds) {
    const pa = coords.get(b.a);
    const pb = coords.get(b.b);
    if (!pa || !pb) {
      result.set(b.id, 1);
      continue;
    }
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    // Math vector matching SVG (+1) normal (-uy_svg, ux_svg)
    const nxMath = dy / len;
    const nyMath = -dx / len;
    const midX = (pa.x + pb.x) * 0.5;
    const midY = (pa.y + pb.y) * 0.5;

    const cycle =
      heavyAdj.has(b.a) && heavyAdj.has(b.b) ? findShortestCycle(b.a, b.b) : null;

    if (cycle && cycle.length >= 3) {
      let cx = 0;
      let cy = 0;
      let cnt = 0;
      for (const cid of cycle) {
        const cp = coords.get(cid);
        if (cp) {
          cx += cp.x;
          cy += cp.y;
          cnt += 1;
        }
      }
      if (cnt > 0) {
        cx /= cnt;
        cy /= cnt;
        const dot = (cx - midX) * nxMath + (cy - midY) * nyMath;
        result.set(b.id, dot >= 0 ? 1 : -1);
        continue;
      }
    }

    // Acyclic: sum projection of neighboring heavy atoms onto bond normal
    let neighborDot = 0;
    for (const nbId of [...(heavyAdj.get(b.a) ?? []), ...(heavyAdj.get(b.b) ?? [])]) {
      if (nbId === b.a || nbId === b.b) continue;
      const np = coords.get(nbId);
      if (!np) continue;
      neighborDot += (np.x - midX) * nxMath + (np.y - midY) * nyMath;
    }
    result.set(b.id, neighborDot >= 0 ? 1 : -1);
  }

  return result;
}

function toDegreeRoman(count: number): DegreeRoman {
  if (count <= 0) return '0';
  if (count === 1) return 'I';
  if (count === 2) return 'II';
  if (count === 3) return 'III';
  return 'IV';
}

export function analyzeOrganicDegrees(
  atoms: AtomRecord[],
  bonds: BondRecord[]
): OrganicDegreeReport {
  const atomById = new Map(atoms.map((a) => [a.id, a]));
  const adj = new Map<number, Array<{ to: number; order: 1 | 2 | 3; aromatic?: boolean }>>();
  for (const a of atoms) adj.set(a.id, []);
  for (const b of bonds) {
    adj.get(b.a)?.push({ to: b.b, order: b.order, aromatic: b.aromatic });
    adj.get(b.b)?.push({ to: b.a, order: b.order, aromatic: b.aromatic });
  }

  const carbons = atoms.filter((a) => a.element === 'C');
  const carbonDegrees: Record<'I' | 'II' | 'III' | 'IV', number> = {
    I: 0,
    II: 0,
    III: 0,
    IV: 0,
  };
  const carbonDetailsByAtomId: Record<number, AtomDegreeDetail> = {};

  for (const c of carbons) {
    const nbs = adj.get(c.id) ?? [];
    const cNeighbors = nbs.filter((n) => atomById.get(n.to)?.element === 'C').length;
    const deg = toDegreeRoman(cNeighbors);
    if (deg !== '0') {
      carbonDegrees[deg] += 1;
    }
    const hCount = nbs.filter((n) => atomById.get(n.to)?.element === 'H').length;
    const grp =
      hCount === 0 ? 'C' : hCount === 1 ? 'CH' : `CH${toSubscriptNumber(hCount)}`;
    carbonDetailsByAtomId[c.id] = {
      atomId: c.id,
      element: 'C',
      label: `C${c.id + 1} (${grp})`,
      carbonNeighborCount: cNeighbors,
      degreeRoman: deg,
      roleVi:
        cNeighbors === 0
          ? 'C đơn lẻ (chưa liên kết với nguyên tử C khác)'
          : `Liên kết trực tiếp với ${cNeighbors} nguyên tử C khác → Carbon bậc ${deg}`,
    };
  }

  const functionalClassifications: FunctionalDegreeClassification[] = [];

  // Detect Alcohol -OH vs Phenol Ar-OH (exclude -COOH and ester/carbonyl C=O)
  for (const oAtom of atoms) {
    if (oAtom.element !== 'O') continue;
    const oNbs = adj.get(oAtom.id) ?? [];
    const hNb = oNbs.find((n) => atomById.get(n.to)?.element === 'H');
    const cNb = oNbs.find((n) => atomById.get(n.to)?.element === 'C' && n.order === 1);
    if (!hNb || !cNb || oNbs.length !== 2) continue;

    const cAtom = atomById.get(cNb.to);
    if (!cAtom) continue;
    const cNbs = adj.get(cAtom.id) ?? [];
    // Skip carboxylic acids (-C(=O)-OH)
    const hasCarbonylO = cNbs.some(
      (n) => atomById.get(n.to)?.element === 'O' && n.order === 2
    );
    if (hasCarbonylO) continue;

    // Check if cAtom is part of an aromatic ring or unsaturated sp2 carbon
    const isAromaticC = cNbs.some(
      (n) =>
        atomById.get(n.to)?.element === 'C' &&
        (n.aromatic || n.order === 2)
    );

    if (isAromaticC) {
      functionalClassifications.push({
        kind: 'phenol',
        atomId: cAtom.id,
        groupAtomId: oAtom.id,
        degreeRoman: 'Phenol',
        titleVi: 'Phenol (–OH gắn trực tiếp vòng thơm)',
        formulaPattern: 'Ar–OH',
        ruleExplanationVi:
          'Nhóm –OH gắn trực tiếp vào nguyên tử C(sp²) của vòng thơm nên không tính là alcohol; cặp e⁻ của O liên hợp vào vòng benzen.',
        reactionPredictionVi:
          'Tác dụng với dung dịch NaOH (tạo muối phenolate) và nước Br₂ (kết tủa trắng), khác hẳn alcohol no như cyclohexanol.',
      });
      continue;
    }

    const cNeighbors = cNbs.filter((n) => atomById.get(n.to)?.element === 'C').length;
    const alcDeg: 'I' | 'II' | 'III' =
      cNeighbors <= 1 ? 'I' : cNeighbors === 2 ? 'II' : 'III';

    functionalClassifications.push({
      kind: 'alcohol',
      atomId: cAtom.id,
      groupAtomId: oAtom.id,
      degreeRoman: alcDeg,
      titleVi: `Alcohol Bậc ${alcDeg}`,
      formulaPattern:
        alcDeg === 'I'
          ? 'R–CH₂–OH'
          : alcDeg === 'II'
            ? "R–CH(R')–OH"
            : "R–C(R')(R'')–OH",
      ruleExplanationVi:
        cNeighbors === 0
          ? `Nguyên tử C${cAtom.id + 1} gắn nhóm –OH chưa nối C nào khác (Methanol — xếp cùng phản ứng oxi hóa alcohol bậc I).`
          : `Nguyên tử C${cAtom.id + 1} mang nhóm –OH liên kết trực tiếp với ${cNeighbors} nguyên tử C lân cận → Alcohol Bậc ${alcDeg}.`,
      reactionPredictionVi:
        alcDeg === 'I'
          ? 'Oxi hóa không hoàn toàn bởi CuO/t° tạo Aldehyde (R–CHO); dễ tham gia phản ứng thế Sₙ2.'
          : alcDeg === 'II'
            ? 'Oxi hóa không hoàn toàn bởi CuO/t° tạo Ketone (R–CO–R′); tách nước tạo alkene.'
            : 'Bền với CuO/t° (do C mang –OH không còn H); phản ứng thế/tách ưu tiên cơ chế Sₙ1 và quy tắc Zaitsev.',
    });
  }

  // Detect Amine degree (I, II, III) by counting C neighbors on sp3 N (excluding amide -CO-NH-)
  for (const nAtom of atoms) {
    if (nAtom.element !== 'N') continue;
    const nNbs = adj.get(nAtom.id) ?? [];
    const cNbs = nNbs.filter((n) => atomById.get(n.to)?.element === 'C' && n.order === 1);
    if (cNbs.length === 0) continue;
    const isAmide = cNbs.some((cn) =>
      (adj.get(cn.to) ?? []).some(
        (nb) => atomById.get(nb.to)?.element === 'O' && nb.order === 2
      )
    );
    if (isAmide) continue;
    const amineDeg: 'I' | 'II' | 'III' =
      cNbs.length === 1 ? 'I' : cNbs.length === 2 ? 'II' : 'III';
    functionalClassifications.push({
      kind: 'amine',
      atomId: nAtom.id,
      groupAtomId: nAtom.id,
      degreeRoman: amineDeg,
      titleVi: `Amin Bậc ${amineDeg}`,
      formulaPattern:
        amineDeg === 'I'
          ? 'R–NH₂'
          : amineDeg === 'II'
            ? "R–NH–R'"
            : "R–N(R')–R''",
      ruleExplanationVi: `Nguyên tử N${nAtom.id + 1} liên kết trực tiếp với ${cNbs.length} gốc hiđrocacbon (nguyên tử C) → Amin Bậc ${amineDeg}.`,
      reactionPredictionVi:
        amineDeg === 'I'
          ? 'Có 2 H trên N; tác dụng với HNO₂ ở nhiệt độ thường giải phóng khí N₂ (tạo alcohol/phenol).'
          : amineDeg === 'II'
            ? 'Còn 1 H trên N; có tính bazơ mạnh hơn amin bậc I tương ứng trong pha khí.'
            : 'Không còn H gắn trên N; không tác dụng với anhydrit axit để tạo amit.',
    });
  }

  // Detect Alkyl Halide degree (R-X: F, Cl, Br, I)
  for (const xAtom of atoms) {
    if (!['F', 'Cl', 'Br', 'I'].includes(xAtom.element)) continue;
    const xNbs = adj.get(xAtom.id) ?? [];
    const cNb = xNbs.find((n) => atomById.get(n.to)?.element === 'C' && n.order === 1);
    if (!cNb) continue;
    const cNbs = adj.get(cNb.to) ?? [];
    const cCount = cNbs.filter((n) => atomById.get(n.to)?.element === 'C').length;
    const halDeg: 'I' | 'II' | 'III' =
      cCount <= 1 ? 'I' : cCount === 2 ? 'II' : 'III';
    functionalClassifications.push({
      kind: 'halide',
      atomId: cNb.to,
      groupAtomId: xAtom.id,
      degreeRoman: halDeg,
      titleVi: `Dẫn xuất Halogen (–${xAtom.element}) Bậc ${halDeg}`,
      formulaPattern: `R–C(${halDeg})–${xAtom.element}`,
      ruleExplanationVi: `Nguyên tử C${cNb.to + 1} gắn nguyên tử ${xAtom.element} liên kết trực tiếp với ${cCount} nguyên tử C lân cận.`,
      reactionPredictionVi:
        halDeg === 'I'
          ? 'Ưu tiên thế ái nhân Sₙ2 trong NaOH/H₂O.'
          : halDeg === 'II'
            ? 'Tham gia cả thế Sₙ1/Sₙ2 và tách HX trong KOH/C₂H₅OH, t°.'
            : 'Ưu tiên cơ chế Sₙ1 (carbocation bậc III bền) và tách Zaitsev.',
    });
  }

  const skeletalSupported = carbons.length >= 2;
  return {
    isOrganic: carbons.length > 0 && atoms.some((a) => a.element === 'H' || a.element === 'C'),
    carbonCount: carbons.length,
    carbonDegrees,
    carbonDetailsByAtomId,
    functionalClassifications,
    skeletalSupported,
    skeletalSummaryNoteVi: skeletalSupported
      ? 'Mỗi đỉnh gấp khúc và đầu mút biểu diễn 1 nguyên tử C (ẩn C và H gắn C, chỉ hiện dị nguyên tử như –OH, –NH₂).'
      : 'Phân tử có < 2 nguyên tử C nên dạng khung carbon hiển thị đầy đủ ký hiệu nguyên tử trung tâm.',
  };
}

function buildCondensedText(atoms: AtomRecord[], bonds: BondRecord[]): string {
  if (atoms.length === 0) return '—';
  const formula = formatFormulaSubscript(atoms);
  const adj = new Map<number, Array<{ to: number; order: 1 | 2 | 3; aromatic?: boolean }>>();
  for (const a of atoms) adj.set(a.id, []);
  for (const b of bonds) {
    adj.get(b.a)?.push({ to: b.b, order: b.order, aromatic: b.aromatic });
    adj.get(b.b)?.push({ to: b.a, order: b.order, aromatic: b.aromatic });
  }

  const heavy = atoms.filter((a) => a.element !== 'H');
  if (heavy.length === 0) return formula;
  if (heavy.length === 1) {
    const center = heavy[0];
    const hCount = (adj.get(center.id) || []).filter((e) => {
      const nb = atoms.find((x) => x.id === e.to);
      return nb?.element === 'H';
    }).length;
    if (hCount === 0) return center.element;
    return `${center.element}${hCount === 1 ? 'H' : `H${toSubscriptNumber(hCount)}`}`;
  }

  // Known clean cyclic / branched textbooks
  if (formula === 'C₆H₆' && bonds.some((b) => b.aromatic || b.order === 2)) {
    return 'C₆H₆ (Vòng thơm benzen)';
  }
  if (formula === 'C₆H₆O') {
    return 'C₆H₅–OH (Phenol · Vòng thơm)';
  }
  if (formula === 'C₇H₈O') {
    return 'C₆H₅–CH₂–OH (Ancol benzylic)';
  }
  if (formula === 'C₆H₁₂O') {
    return 'C₆H₁₁–OH (Cyclohexanol · Vòng 6 cạnh)';
  }
  if (formula === 'C₂₀H₄₂') {
    return 'CH₃–(CH₂)₁₈–CH₃';
  }
  if (formula === 'C₄H₁₀O') {
    const centerC = atoms.find(
      (a) =>
        a.element === 'C' &&
        (adj.get(a.id) ?? []).filter((e) => atoms.find((x) => x.id === e.to)?.element === 'C').length === 3
    );
    if (centerC) return '(CH₃)₃C–OH';
  }
  if (formula === 'C₃H₈O') {
    const midC = atoms.find(
      (a) =>
        a.element === 'C' &&
        (adj.get(a.id) ?? []).filter((e) => atoms.find((x) => x.id === e.to)?.element === 'C').length === 2 &&
        (adj.get(a.id) ?? []).some((e) => atoms.find((x) => x.id === e.to)?.element === 'O')
    );
    if (midC) return 'CH₃–CH(OH)–CH₃';
  }

  const heavyEdges = bonds.filter((b) => {
    const aa = atoms.find((x) => x.id === b.a);
    const bb = atoms.find((x) => x.id === b.b);
    return aa?.element !== 'H' && bb?.element !== 'H';
  }).length;
  const hasCycle = heavyEdges >= heavy.length;

  if (hasCycle) {
    if (formula === 'C₃H₆') return '(CH₂)₃ (Vòng tam giác Cyclopropane)';
    return `${formula} (Mạch vòng)`;
  }

  // Linear chain traversal from lowest-degree heavy atom (prefer C terminal)
  const heavyDegrees = new Map<number, number>();
  for (const h of heavy) {
    const deg = (adj.get(h.id) || []).filter(
      (e) => atoms.find((x) => x.id === e.to)?.element !== 'H'
    ).length;
    heavyDegrees.set(h.id, deg);
  }

  const start =
    heavy.find((h) => h.element === 'C' && (heavyDegrees.get(h.id) ?? 0) <= 1) ||
    heavy.find((h) => (heavyDegrees.get(h.id) ?? 0) <= 1) ||
    heavy[0];

  const visited = new Set<number>();
  const parts: string[] = [];

  const dfs = (uId: number, incomingOrder?: 1 | 2 | 3) => {
    visited.add(uId);
    const uAtom = atoms.find((a) => a.id === uId);
    if (!uAtom) return;
    const neighbors = adj.get(uId) || [];
    const hCount = neighbors.filter(
      (e) => atoms.find((x) => x.id === e.to)?.element === 'H'
    ).length;
    const token =
      uAtom.element + (hCount === 0 ? '' : hCount === 1 ? 'H' : `H${toSubscriptNumber(hCount)}`);
    const bondSym =
      incomingOrder === 3 ? '≡' : incomingOrder === 2 ? '=' : incomingOrder === 1 ? '–' : '';
    parts.push(bondSym ? `${bondSym}${token}` : token);

    const nextHeavy = neighbors.filter((e) => {
      if (visited.has(e.to)) return false;
      const nb = atoms.find((x) => x.id === e.to);
      return nb && nb.element !== 'H';
    });
    for (let i = 0; i < nextHeavy.length; i++) {
      if (i > 0) parts.push('(');
      dfs(nextHeavy[i].to, nextHeavy[i].order);
      if (i > 0) parts.push(')');
    }
  };

  dfs(start.id);
  return parts.join('');
}

export function analyzeMolecularFormulas(molecule: MoleculeData | null): FormulaAnalysis | null {
  if (!molecule || molecule.atoms.length === 0) return null;

  const { atoms, bonds } = molecule;
  const coords2d = buildCleanKekule2D(atoms, bonds);
  const bondInnerSides = computeBondInnerSides(atoms, bonds, coords2d);

  const fullAtoms: Diagram2DAtom[] = atoms.map((a) => {
    const el = getElementBySymbol(a.element);
    const lewis = computeAtomLewisStats(a, bonds);
    const pos = coords2d.get(a.id) ?? { x: 0, y: 0 };
    const lonePairAnglesRad = computeLonePairAngles(a.id, lewis.lonePairs, coords2d, bonds);
    const degreeAngleSkeletalRad = computeBestOutwardAngle(a.id, coords2d, bonds, atoms, true);
    const degreeAngleFullRad = computeBestOutwardAngle(a.id, coords2d, bonds, atoms, false);

    return {
      id: a.id,
      element: a.element,
      label: a.element,
      x: pos.x,
      y: pos.y,
      cpkColor: el.cpkColor,
      valenceElectrons: lewis.valenceElectrons,
      bondOrderSum: lewis.bondOrderSum,
      lonePairs: lewis.lonePairs,
      formalCharge: lewis.formalCharge,
      octetElectrons: lewis.octetElectrons,
      lonePairAnglesRad,
      degreeAngleSkeletalRad,
      degreeAngleFullRad,
    };
  });

  const atomById = new Map(fullAtoms.map((a) => [a.id, a]));
  const fullBonds: Diagram2DBond[] = bonds.map((b) => {
    const aStats = atomById.get(b.a);
    const bStats = atomById.get(b.b);
    const isDative = Boolean(
      (aStats && aStats.formalCharge > 0 && b.order === 1 && aStats.bondOrderSum >= 3) ||
        (bStats && bStats.formalCharge > 0 && b.order === 1 && bStats.bondOrderSum >= 3) ||
        (aStats && bStats && aStats.formalCharge !== 0 && bStats.formalCharge !== 0)
    );
    return {
      id: b.id,
      a: b.a,
      b: b.b,
      order: b.order,
      aromatic: b.aromatic,
      isDative,
      innerSide: bondInnerSides.get(b.id) ?? 1,
    };
  });

  // Condensed CTCT representation: fold terminal Hydrogens bonded to C into CH_n
  const hiddenHydrogenIds = new Set<number>();
  const attachedHCountByHeavy = new Map<number, number>();
  // Also track ALL Hydrogens bonded to heavy atoms (C, O, N, S) for Skeletal line-angle formula
  const skeletalHiddenHydrogenIds = new Set<number>();
  const skeletalHCountByHeavy = new Map<number, number>();

  for (const atom of atoms) {
    if (atom.element !== 'H') continue;
    const inc = bonds.filter((b) => b.a === atom.id || b.b === atom.id);
    if (inc.length !== 1) continue;
    const partnerId = inc[0].a === atom.id ? inc[0].b : inc[0].a;
    const partner = atoms.find((a) => a.id === partnerId);
    if (partner && partner.element !== 'H') {
      skeletalHiddenHydrogenIds.add(atom.id);
      skeletalHCountByHeavy.set(partner.id, (skeletalHCountByHeavy.get(partner.id) ?? 0) + 1);
    }
    // Group C-H hydrogens into CH, CH₂, CH₃ (keep heteroatom O-H, N-H explicit in condensed mode)
    if (partner && partner.element === 'C') {
      hiddenHydrogenIds.add(atom.id);
      attachedHCountByHeavy.set(partner.id, (attachedHCountByHeavy.get(partner.id) ?? 0) + 1);
    }
  }

  const condensedAtoms: Diagram2DAtom[] = fullAtoms
    .filter((a) => !hiddenHydrogenIds.has(a.id))
    .map((a) => {
      const hCount = attachedHCountByHeavy.get(a.id) ?? 0;
      const label =
        hCount === 0 ? a.element : hCount === 1 ? `${a.element}H` : `${a.element}H${toSubscriptNumber(hCount)}`;
      return {
        ...a,
        label,
        subscriptCount: hCount,
      };
    });

  const condensedBonds = fullBonds.filter(
    (b) => !hiddenHydrogenIds.has(b.a) && !hiddenHydrogenIds.has(b.b)
  );

  const organicDegrees = analyzeOrganicDegrees(atoms, bonds);

  // Skeletal (Khung carbon / Line-angle) representation:
  // Hide C–H bonds & hide C label (vertices represent C atoms) when carbonCount >= 2;
  // fold O-H / N-H / S-H into "OH" / "NH₂" / "SH".
  const skeletalAtoms: Diagram2DAtom[] = fullAtoms
    .filter((a) => !skeletalHiddenHydrogenIds.has(a.id))
    .map((a) => {
      const hCount = skeletalHCountByHeavy.get(a.id) ?? 0;
      if (a.element === 'C' && organicDegrees.skeletalSupported) {
        return {
          ...a,
          label: '',
          isSkeletalVertex: true,
          subscriptCount: hCount,
        };
      }
      const label =
        hCount === 0 ? a.element : hCount === 1 ? `${a.element}H` : `${a.element}H${toSubscriptNumber(hCount)}`;
      return {
        ...a,
        label,
        isSkeletalVertex: false,
        subscriptCount: hCount,
      };
    });

  const skeletalBonds = fullBonds.filter(
    (b) => !skeletalHiddenHydrogenIds.has(b.a) && !skeletalHiddenHydrogenIds.has(b.b)
  );

  // Composition breakdown
  const counts = new Map<string, number>();
  let totalMass = 0;
  let totalValenceElectrons = 0;
  for (const a of atoms) {
    counts.set(a.element, (counts.get(a.element) ?? 0) + 1);
    const el = getElementBySymbol(a.element);
    totalMass += el.atomicMass;
    totalValenceElectrons += getValenceElectronCount(a.element);
  }
  const elementComposition = Array.from(counts.entries()).map(([symbol, count]) => {
    const el = getElementBySymbol(symbol);
    return {
      symbol,
      nameVi: el.nameVi,
      count,
      percentMass: totalMass > 0 ? Number((((el.atomicMass * count) / totalMass) * 100).toFixed(1)) : 0,
      cpkColor: el.cpkColor,
    };
  });

  const formulaSubscript = formatFormulaSubscript(atoms);
  const empiricalFormula = formatEmpiricalFormula(atoms);
  const condensedText = buildCondensedText(atoms, bonds);

  return {
    formulaPlain: molecule.formula || formulaSubscript,
    formulaSubscript,
    empiricalFormula,
    condensedText,
    molecularWeight: Number(totalMass.toFixed(3)),
    elementComposition,
    fullAtoms,
    fullBonds,
    condensedAtoms,
    condensedBonds,
    skeletalAtoms,
    skeletalBonds,
    organicDegrees,
    totalValenceElectrons,
  };
}
