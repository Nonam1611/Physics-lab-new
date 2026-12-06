import { getElementBySymbol } from './elements';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export type FormulaViewMode = 'ctpt' | 'ctct' | 'lewis' | 'electron';

export interface Diagram2DAtom {
  id: number;
  element: string;
  label: string; // e.g., "C" or condensed "CH₃"
  subscriptCount?: number; // for condensed CHn display
  x: number;
  y: number;
  cpkColor: string;
  valenceElectrons: number;
  bondOrderSum: number;
  lonePairs: number;
  formalCharge: number;
  octetElectrons: number;
  lonePairAnglesRad: number[]; // clean angles around atom where no bonds sit
}

export interface Diagram2DBond {
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  aromatic?: boolean;
  isDative?: boolean;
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
        let diff = Math.abs(cand - occ) % (2 * Math.PI);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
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

function buildCondensedText(atoms: AtomRecord[], bonds: BondRecord[]): string {
  if (atoms.length === 0) return '—';
  // Detect common molecules cleanly or construct condensed group string along heavy-atom backbone
  const formula = formatFormulaSubscript(atoms);
  const adj = new Map<number, Array<{ to: number; order: 1 | 2 | 3 }>>();
  for (const a of atoms) adj.set(a.id, []);
  for (const b of bonds) {
    adj.get(b.a)?.push({ to: b.b, order: b.order });
    adj.get(b.b)?.push({ to: b.a, order: b.order });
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

  // Check if heavy chain (no cycles) -> build linear condensed formula e.g. CH₃–CH₂–OH
  const hasCycle = bonds.filter((b) => {
    const aa = atoms.find((x) => x.id === b.a);
    const bb = atoms.find((x) => x.id === b.b);
    return aa?.element !== 'H' && bb?.element !== 'H';
  }).length >= heavy.length;

  if (hasCycle) {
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
  const coords2d = project3DToClean2D(atoms, bonds);

  const fullAtoms: Diagram2DAtom[] = atoms.map((a) => {
    const el = getElementBySymbol(a.element);
    const lewis = computeAtomLewisStats(a, bonds);
    const pos = coords2d.get(a.id) ?? { x: 0, y: 0 };
    const lonePairAnglesRad = computeLonePairAngles(a.id, lewis.lonePairs, coords2d, bonds);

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
    };
  });

  // Condensed CTCT representation: fold terminal Hydrogens bonded to C into CH_n
  const hiddenHydrogenIds = new Set<number>();
  const attachedHCountByHeavy = new Map<number, number>();

  for (const atom of atoms) {
    if (atom.element !== 'H') continue;
    const inc = bonds.filter((b) => b.a === atom.id || b.b === atom.id);
    if (inc.length !== 1) continue;
    const partnerId = inc[0].a === atom.id ? inc[0].b : inc[0].a;
    const partner = atoms.find((a) => a.id === partnerId);
    // Group C-H hydrogens into CH, CH₂, CH₃ (keep heteroatom O-H, N-H explicit for clarity unless many)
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
    totalValenceElectrons,
  };
}
