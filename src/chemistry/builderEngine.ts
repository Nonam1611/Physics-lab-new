import { getElementBySymbol } from './elements';
import { computeBondDistanceAngstrom } from './presets';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export interface FunctionalFragmentTemplate {
  id: string;
  label: string;
  formula: string;
  description: string;
  atoms: Array<[string, number, number, number]>;
  bonds: Array<[number, number, 1 | 2 | 3]>;
}

export const FUNCTIONAL_FRAGMENTS: FunctionalFragmentTemplate[] = [
  {
    id: 'hydroxyl',
    label: 'Nhóm Hydroxyl (–OH)',
    formula: 'OH',
    description: 'Nhóm chức ancol / phenol / axit',
    atoms: [
      ['O', 0, 0, 0],
      ['H', 0.96, 0, 0],
    ],
    bonds: [[0, 1, 1]],
  },
  {
    id: 'methyl',
    label: 'Nhóm Metyl (–CH₃)',
    formula: 'CH3',
    description: 'Nhóm ankyl tứ diện',
    atoms: [
      ['C', 0, 0, 0],
      ['H', 0.63, 0.63, 0.63],
      ['H', -0.63, -0.63, 0.63],
      ['H', -0.63, 0.63, -0.63],
    ],
    bonds: [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ],
  },
  {
    id: 'amino',
    label: 'Nhóm Amin (–NH₂)',
    formula: 'NH2',
    description: 'Nhóm chức amin / amino acid',
    atoms: [
      ['N', 0, 0, 0],
      ['H', 0.52, -0.35, 0.79],
      ['H', 0.52, -0.35, -0.79],
    ],
    bonds: [
      [0, 1, 1],
      [0, 2, 1],
    ],
  },
  {
    id: 'carboxyl',
    label: 'Nhóm Cacboxyl (–COOH)',
    formula: 'COOH',
    description: 'Nhóm axit cacboxylic',
    atoms: [
      ['C', 0, 0, 0],
      ['O', 0.58, 1.08, 0],
      ['O', 0.72, -1.14, 0],
      ['H', 1.65, -0.92, 0],
    ],
    bonds: [
      [0, 1, 2],
      [0, 2, 1],
      [2, 3, 1],
    ],
  },
  {
    id: 'vinyl',
    label: 'Nhóm Vinyl (–CH=CH₂)',
    formula: 'C2H3',
    description: 'Mạch đôi C=C chưa bão hoà',
    atoms: [
      ['C', 0, 0, 0],
      ['C', 1.33, 0, 0],
      ['H', -0.54, 0.94, 0],
      ['H', 1.87, 0.94, 0],
      ['H', 1.87, -0.94, 0],
    ],
    bonds: [
      [0, 1, 2],
      [0, 2, 1],
      [1, 3, 1],
      [1, 4, 1],
    ],
  },
];

export function computeMolecularFormula(atoms: AtomRecord[]): string {
  if (!atoms.length) return 'Trống';
  const counts = new Map<string, number>();
  for (const a of atoms) {
    counts.set(a.element, (counts.get(a.element) || 0) + 1);
  }
  const hasC = counts.has('C');
  const ordered: string[] = [];
  if (hasC) {
    ordered.push('C');
    if (counts.has('H')) ordered.push('H');
  }
  const rest = Array.from(counts.keys())
    .filter((s) => !(hasC && (s === 'C' || s === 'H')))
    .sort();
  ordered.push(...rest);

  return ordered
    .map((sym) => {
      const n = counts.get(sym) || 0;
      return n > 1 ? `${sym}${n}` : sym;
    })
    .join('');
}

export function computeMolecularWeight(atoms: AtomRecord[]): number {
  let sum = 0;
  for (const a of atoms) {
    sum += getElementBySymbol(a.element).atomicMass;
  }
  return Number(sum.toFixed(3));
}

export function expectedCovalentBondLength(
  symA: string,
  symB: string,
  order: 1 | 2 | 3 = 1
): number {
  const rA = getElementBySymbol(symA).covalentRadius;
  const rB = getElementBySymbol(symB).covalentRadius;
  const factor = order === 1 ? 1.0 : order === 2 ? 0.87 : 0.78;
  return Number(((rA + rB) * factor).toFixed(3));
}

export function computeSnapThreshold(symA: string, symB: string): number {
  const rA = getElementBySymbol(symA).covalentRadius;
  const rB = getElementBySymbol(symB).covalentRadius;
  return Math.max(1.55, (rA + rB) * 1.95);
}

export function createEmptyBuildMolecule(
  initialAtoms: AtomRecord[] = [],
  initialBonds: BondRecord[] = [],
  title = 'Cấu trúc tự dựng 3D'
): MoleculeData {
  const formula = computeMolecularFormula(initialAtoms);
  return {
    id: `custom_${Date.now().toString(36)}`,
    formula: initialAtoms.length ? formula : 'Trống',
    canonicalFormula: formula,
    name: title,
    nameEn: 'Custom 3D Molecule',
    iupacName: 'Chưa xác minh IUPAC — hãy chạy Kiểm chứng hoá học',
    category: 'Tự lắp ghép 3D',
    source: 'calculated',
    sourceDetail:
      'Cấu trúc lắp ghép thủ công trong Studio 3D (chưa đối chiếu công thức thực nghiệm chuẩn).',
    molecularWeight: computeMolecularWeight(initialAtoms),
    description: 'Mô hình được người dùng dựng hoặc chỉnh sửa trực tiếp trong không gian 3D.',
    atoms: initialAtoms,
    bonds: initialBonds,
  };
}

export function addElementsToMolecule(
  current: MoleculeData | null,
  elementSymbol: string,
  quantity: number
): { molecule: MoleculeData; addedIds: number[] } {
  const el = getElementBySymbol(elementSymbol);
  const count = Math.max(1, Math.min(20, Math.floor(quantity)));
  const baseAtoms = current ? current.atoms.map((a) => ({ ...a })) : [];
  const baseBonds = current ? current.bonds.map((b) => ({ ...b })) : [];

  let nextId = baseAtoms.reduce((m, a) => Math.max(m, a.id), -1) + 1;

  // Find clear right-side / ring offset so newly added atoms don't collide on top of existing atoms
  let maxX = 0;
  for (const a of baseAtoms) {
    if (a.x > maxX) maxX = a.x;
  }
  const startX = baseAtoms.length === 0 ? 0 : maxX + 1.9;

  const addedIds: number[] = [];
  const cols = Math.ceil(Math.sqrt(count));
  const spacing = Math.max(1.45, el.covalentRadius * 2.4);

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const id = nextId++;
    const x =
      baseAtoms.length === 0
        ? (col - (cols - 1) * 0.5) * spacing
        : startX + col * spacing;
    const y = (row - (Math.ceil(count / cols) - 1) * 0.5) * spacing;
    const z = ((i % 2) - 0.5) * 0.12;

    baseAtoms.push({
      id,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      z: Number(z.toFixed(4)),
      label: `${el.symbol}${id + 1}`,
    });
    addedIds.push(id);
  }

  const formula = computeMolecularFormula(baseAtoms);
  const mol: MoleculeData = {
    ...(current ?? createEmptyBuildMolecule()),
    id: current?.id.startsWith('custom_') ? current.id : `custom_${Date.now().toString(36)}`,
    formula,
    canonicalFormula: formula,
    name: current ? `${current.name.replace(/\s*\(.*\)$/, '')} (đã chỉnh sửa)` : `Phân tử ${formula}`,
    source: 'calculated',
    sourceDetail:
      'Cấu trúc được tạo/chỉnh sửa thủ công bằng Bảng nguyên tố 3D — dùng bảng Kiểm chứng để đối chiếu tính đúng đắn.',
    molecularWeight: computeMolecularWeight(baseAtoms),
    atoms: baseAtoms,
    bonds: baseBonds,
  };

  return { molecule: mol, addedIds };
}

export function graftFragmentToMolecule(
  current: MoleculeData | null,
  fragment: { atoms: Array<[string, number, number, number]>; bonds: Array<[number, number, 1 | 2 | 3]>; label: string }
): { molecule: MoleculeData; addedIds: number[] } {
  const baseAtoms = current ? current.atoms.map((a) => ({ ...a })) : [];
  const baseBonds = current ? current.bonds.map((b) => ({ ...b })) : [];

  let nextAtomId = baseAtoms.reduce((m, a) => Math.max(m, a.id), -1) + 1;
  let nextBondId = baseBonds.reduce((m, b) => Math.max(m, b.id), -1) + 1;

  let maxX = 0;
  for (const a of baseAtoms) {
    if (a.x > maxX) maxX = a.x;
  }
  const shiftX = baseAtoms.length === 0 ? 0 : maxX + 2.2;

  const addedIds: number[] = [];
  const idxMap = new Map<number, number>();
  fragment.atoms.forEach(([sym, fx, fy, fz], idx) => {
    const el = getElementBySymbol(sym);
    const id = nextAtomId++;
    idxMap.set(idx, id);
    addedIds.push(id);
    baseAtoms.push({
      id,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number((fx + shiftX).toFixed(4)),
      y: Number(fy.toFixed(4)),
      z: Number(fz.toFixed(4)),
      label: `${el.symbol}${id + 1}`,
    });
  });

  for (const [fa, fb, order] of fragment.bonds) {
    const a = idxMap.get(fa);
    const b = idxMap.get(fb);
    if (a !== undefined && b !== undefined) {
      baseBonds.push({
        id: nextBondId++,
        a,
        b,
        order,
      });
    }
  }

  const formula = computeMolecularFormula(baseAtoms);
  return {
    addedIds,
    molecule: {
      ...(current ?? createEmptyBuildMolecule()),
      id: `custom_${Date.now().toString(36)}`,
      formula,
      canonicalFormula: formula,
      name: current ? `Ghép ${fragment.label}` : fragment.label,
      source: 'calculated',
      sourceDetail:
        'Phân tử ghép từ mảnh/nhóm chức trong không gian 3D — kéo nguyên tử lại gần để nối liên kết.',
      molecularWeight: computeMolecularWeight(baseAtoms),
      atoms: baseAtoms,
      bonds: baseBonds,
    },
  };
}

export function createCovalentBond(
  current: MoleculeData,
  atomIdA: number,
  atomIdB: number,
  order: 1 | 2 | 3 = 1,
  snapDistance = true
): MoleculeData {
  if (atomIdA === atomIdB) return current;
  const atoms = current.atoms.map((a) => ({ ...a }));
  const bonds = current.bonds.map((b) => ({ ...b }));

  const existing = bonds.find(
    (b) => (b.a === atomIdA && b.b === atomIdB) || (b.a === atomIdB && b.b === atomIdA)
  );
  if (existing) return current;

  const atomA = atoms.find((a) => a.id === atomIdA);
  const atomB = atoms.find((a) => a.id === atomIdB);
  if (!atomA || !atomB) return current;

  if (snapDistance) {
    // Move the less-connected atom along the approach vector to ideal covalent distance
    const idealLen = expectedCovalentBondLength(atomA.element, atomB.element, order);
    const bondsA = bonds.filter((b) => b.a === atomIdA || b.b === atomIdA).length;
    const bondsB = bonds.filter((b) => b.a === atomIdB || b.b === atomIdB).length;
    const mover = bondsA > bondsB ? atomB : atomA;
    const anchor = mover === atomA ? atomB : atomA;

    const dx = mover.x - anchor.x;
    const dy = mover.y - anchor.y;
    const dz = mover.z - anchor.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 1e-4) {
      mover.x = Number((anchor.x + (dx / dist) * idealLen).toFixed(4));
      mover.y = Number((anchor.y + (dy / dist) * idealLen).toFixed(4));
      mover.z = Number((anchor.z + (dz / dist) * idealLen).toFixed(4));
    } else {
      mover.x = Number((anchor.x + idealLen).toFixed(4));
    }
  }

  const nextBondId = bonds.reduce((m, b) => Math.max(m, b.id), -1) + 1;
  bonds.push({
    id: nextBondId,
    a: atomIdA,
    b: atomIdB,
    order,
  });

  const formula = computeMolecularFormula(atoms);
  return {
    ...current,
    id: `custom_${Date.now().toString(36)}`,
    formula,
    canonicalFormula: formula,
    source: 'calculated',
    sourceDetail: 'Cấu trúc được chỉnh sửa liên kết trong Studio 3D.',
    molecularWeight: computeMolecularWeight(atoms),
    atoms,
    bonds,
  };
}

export function cycleOrRemoveBond(current: MoleculeData, bondId: number): MoleculeData {
  const bonds = current.bonds.map((b) => ({ ...b }));
  const idx = bonds.findIndex((b) => b.id === bondId);
  if (idx === -1) return current;
  const target = bonds[idx];
  if (target.order === 1) target.order = 2;
  else if (target.order === 2) target.order = 3;
  else bonds.splice(idx, 1);

  return {
    ...current,
    id: `custom_${Date.now().toString(36)}`,
    source: 'calculated',
    sourceDetail: 'Cấu trúc được chỉnh sửa bậc liên kết trong Studio 3D.',
    bonds,
  };
}

export function removeAtomsFromMolecule(
  current: MoleculeData,
  atomIdsToRemove: number[]
): MoleculeData | null {
  const drop = new Set(atomIdsToRemove);
  const atoms = current.atoms.filter((a) => !drop.has(a.id));
  if (atoms.length === 0) return null;
  const bonds = current.bonds.filter((b) => !drop.has(b.a) && !drop.has(b.b));
  const formula = computeMolecularFormula(atoms);
  return {
    ...current,
    id: `custom_${Date.now().toString(36)}`,
    formula,
    canonicalFormula: formula,
    source: 'calculated',
    sourceDetail: 'Cấu trúc sau khi xoá nguyên tử trong Studio 3D.',
    molecularWeight: computeMolecularWeight(atoms),
    atoms,
    bonds,
  };
}

/**
 * Automatically fills open valence slots on selected or all atoms with Hydrogens (H),
 * positioned via simple VSEPR anti-overlap directions.
 */
export function saturateValencesWithHydrogen(current: MoleculeData): MoleculeData {
  const atoms = current.atoms.map((a) => ({ ...a }));
  const bonds = current.bonds.map((b) => ({ ...b }));
  let nextAtomId = atoms.reduce((m, a) => Math.max(m, a.id), -1) + 1;
  let nextBondId = bonds.reduce((m, b) => Math.max(m, b.id), -1) + 1;

  const valenceUsed = (id: number) =>
    bonds.reduce((sum, b) => sum + (b.a === id || b.b === id ? b.order : 0), 0);

  const originalAtoms = [...atoms];
  const candidateDirs: Array<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0.577, 0.577, 0.577],
    [-0.577, -0.577, 0.577],
    [-0.577, 0.577, -0.577],
    [0.577, -0.577, -0.577],
  ];

  for (const host of originalAtoms) {
    if (host.element === 'H') continue;
    const el = getElementBySymbol(host.element);
    const used = valenceUsed(host.id);
    const needed = el.standardValence - used;
    if (needed <= 0) continue;

    const bondLen = expectedCovalentBondLength(host.element, 'H', 1);
    for (let k = 0; k < needed; k++) {
      // Choose direction furthest from existing neighbors of host
      const neighbors = atoms.filter((other) => {
        if (other.id === host.id) return false;
        const d = Math.hypot(other.x - host.x, other.y - host.y, other.z - host.z);
        return d < 2.2;
      });

      let bestDir: [number, number, number] = candidateDirs[k % candidateDirs.length];
      if (neighbors.length > 0) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (const nb of neighbors) {
          const dx = host.x - nb.x;
          const dy = host.y - nb.y;
          const dz = host.z - nb.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          sx += dx / len;
          sy += dy / len;
          sz += dz / len;
        }
        // Add small symmetry break so collinear dipoles still fan out in 3D
        sx += ((k % 3) - 1) * 0.45;
        sy += (k === 0 ? 0.35 : -0.35);
        sz += (k % 2 === 0 ? 0.55 : -0.55);
        const sLen = Math.hypot(sx, sy, sz) || 1;
        bestDir = [sx / sLen, sy / sLen, sz / sLen];
      }

      const hId = nextAtomId++;
      const hEl = getElementBySymbol('H');
      atoms.push({
        id: hId,
        element: 'H',
        atomicNumber: hEl.atomicNumber,
        x: Number((host.x + bestDir[0] * bondLen).toFixed(4)),
        y: Number((host.y + bestDir[1] * bondLen).toFixed(4)),
        z: Number((host.z + bestDir[2] * bondLen).toFixed(4)),
        label: `H${hId + 1}`,
      });
      bonds.push({
        id: nextBondId++,
        a: host.id,
        b: hId,
        order: 1,
      });
    }
  }

  const formula = computeMolecularFormula(atoms);
  return {
    ...current,
    id: `custom_${Date.now().toString(36)}`,
    formula,
    canonicalFormula: formula,
    source: 'calculated',
    sourceDetail: 'Đã tự động bão hoà Hydro theo quy tắc hoá trị tiêu chuẩn.',
    molecularWeight: computeMolecularWeight(atoms),
    atoms,
    bonds,
  };
}

/**
 * Lightweight 3D force relaxation (Hooke springs for bond lengths + Coulomb-like steric repulsion)
 * to neaten hand-dragged or fragment-joined structures into clean 3D VSEPR geometry.
 */
export function relaxMoleculeGeometry(current: MoleculeData, iterations = 85): MoleculeData {
  if (current.atoms.length < 2) return current;
  const atoms = current.atoms.map((a) => ({ ...a }));
  const idxById = new Map(atoms.map((a, idx) => [a.id, idx]));
  const bondedPairs = new Set<string>();
  for (const b of current.bonds) {
    const lo = Math.min(b.a, b.b);
    const hi = Math.max(b.a, b.b);
    bondedPairs.add(`${lo}-${hi}`);
  }

  for (let step = 0; step < iterations; step++) {
    const fx = new Float64Array(atoms.length);
    const fy = new Float64Array(atoms.length);
    const fz = new Float64Array(atoms.length);

    // Hooke springs on covalent bonds
    for (const bond of current.bonds) {
      const ia = idxById.get(bond.a);
      const ib = idxById.get(bond.b);
      if (ia === undefined || ib === undefined) continue;
      const a = atoms[ia];
      const b = atoms[ib];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-4;
      const ideal = expectedCovalentBondLength(a.element, b.element, bond.order);
      const force = (dist - ideal) * 0.55;
      const ux = (dx / dist) * force;
      const uy = (dy / dist) * force;
      const uz = (dz / dist) * force;
      fx[ia] += ux;
      fy[ia] += uy;
      fz[ia] += uz;
      fx[ib] -= ux;
      fy[ib] -= uy;
      fz[ib] -= uz;
    }

    // Non-bonded steric & VSEPR angular separation (skip directly bonded pairs!)
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        const a = atoms[i];
        const b = atoms[j];
        const lo = Math.min(a.id, b.id);
        const hi = Math.max(a.id, b.id);
        if (bondedPairs.has(`${lo}-${hi}`)) continue;

        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dz = b.z - a.z;
        let distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 1e-3) {
          // Deterministic 3D symmetry break if two non-bonded atoms overlap
          dx = ((i + 1) % 3 - 1) * 0.17 + 0.09;
          dy = ((j + 2) % 3 - 1) * 0.19 - 0.07;
          dz = (((i + j) % 3) - 1) * 0.21 + 0.11;
          distSq = dx * dx + dy * dy + dz * dz;
        }
        const dist = Math.sqrt(distSq);
        if (dist > 3.2) continue;
        const rep = Math.min(0.24, 0.36 / distSq);
        const ux = (dx / dist) * rep;
        const uy = (dy / dist) * rep;
        const uz = (dz / dist) * rep;
        fx[i] -= ux;
        fy[i] -= uy;
        fz[i] -= uz;
        fx[j] += ux;
        fy[j] += uy;
        fz[j] += uz;
      }
    }

    for (let i = 0; i < atoms.length; i++) {
      atoms[i].x += Math.max(-0.22, Math.min(0.22, fx[i]));
      atoms[i].y += Math.max(-0.22, Math.min(0.22, fy[i]));
      atoms[i].z += Math.max(-0.22, Math.min(0.22, fz[i]));
    }
  }

  // Re-center centroid cleanly
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const a of atoms) {
    cx += a.x;
    cy += a.y;
    cz += a.z;
  }
  cx /= atoms.length;
  cy /= atoms.length;
  cz /= atoms.length;
  for (const a of atoms) {
    a.x = Number((a.x - cx).toFixed(4));
    a.y = Number((a.y - cy).toFixed(4));
    a.z = Number((a.z - cz).toFixed(4));
  }

  return {
    ...current,
    id: `custom_${Date.now().toString(36)}`,
    source: 'calculated',
    sourceDetail: 'Hình học 3D được tối ưu lực đàn hồi liên kết + đẩy VSEPR (tính toán xấp xỉ).',
    atoms,
  };
}

export interface AtomValenceReport {
  atomId: number;
  label: string;
  element: string;
  bondOrderSum: number;
  allowedValences: number[];
  status: 'ok' | 'under-valence' | 'over-valence';
  message: string;
}

export interface BondPlausibilityReport {
  bondId: number;
  pairLabel: string;
  order: 1 | 2 | 3;
  measuredAngstrom: number;
  expectedAngstrom: number;
  status: 'ok' | 'too-short' | 'too-long';
}

export interface ChemicalStructureCheck {
  overall: 'valid' | 'incomplete' | 'invalid';
  formula: string;
  molecularWeight: number;
  fragmentCount: number;
  atomReports: AtomValenceReport[];
  bondReports: BondPlausibilityReport[];
  summaryMessages: string[];
}

export function validateMoleculeStructure(molecule: MoleculeData | null): ChemicalStructureCheck {
  if (!molecule || molecule.atoms.length === 0) {
    return {
      overall: 'incomplete',
      formula: 'Trống',
      molecularWeight: 0,
      fragmentCount: 0,
      atomReports: [],
      bondReports: [],
      summaryMessages: ['Chưa có nguyên tử nào trong không gian 3D.'],
    };
  }

  const byId = new Map(molecule.atoms.map((a) => [a.id, a]));
  const adj = new Map<number, number[]>();
  const bondSum = new Map<number, number>();
  for (const a of molecule.atoms) {
    adj.set(a.id, []);
    bondSum.set(a.id, 0);
  }

  const bondReports: BondPlausibilityReport[] = [];
  for (const b of molecule.bonds) {
    const a = byId.get(b.a);
    const bAtom = byId.get(b.b);
    if (!a || !bAtom) continue;
    adj.get(a.id)?.push(bAtom.id);
    adj.get(bAtom.id)?.push(a.id);
    bondSum.set(a.id, (bondSum.get(a.id) || 0) + b.order);
    bondSum.set(bAtom.id, (bondSum.get(bAtom.id) || 0) + b.order);

    const measured = computeBondDistanceAngstrom(a, bAtom);
    const expected = expectedCovalentBondLength(a.element, bAtom.element, b.order);
    let status: BondPlausibilityReport['status'] = 'ok';
    if (measured < expected * 0.55) status = 'too-short';
    else if (measured > expected * 1.48) status = 'too-long';

    bondReports.push({
      bondId: b.id,
      pairLabel: `${a.element}${a.id + 1}–${bAtom.element}${bAtom.id + 1}`,
      order: b.order,
      measuredAngstrom: Number(measured.toFixed(3)),
      expectedAngstrom: expected,
      status,
    });
  }

  // Count connected molecular fragments
  const visited = new Set<number>();
  let fragmentCount = 0;
  for (const a of molecule.atoms) {
    if (visited.has(a.id)) continue;
    fragmentCount += 1;
    const queue = [a.id];
    visited.add(a.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur) || []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
  }

  const atomReports: AtomValenceReport[] = molecule.atoms.map((a) => {
    const el = getElementBySymbol(a.element);
    const sum = bondSum.get(a.id) || 0;
    const allowed = el.allowedValences;
    const maxAllowed = Math.max(...allowed, 0);
    const minAllowed = Math.min(...allowed, 0);

    let status: AtomValenceReport['status'] = 'ok';
    let message = `Đạt hoá trị (${sum})`;
    if (sum > maxAllowed) {
      status = 'over-valence';
      message = `Vượt hoá trị (${sum} > ${maxAllowed})`;
    } else if (!allowed.includes(sum) && sum < minAllowed) {
      status = 'under-valence';
      message = `Thiếu liên kết (${sum}/${el.standardValence})`;
    }

    return {
      atomId: a.id,
      label: `${a.element}${a.id + 1}`,
      element: a.element,
      bondOrderSum: sum,
      allowedValences: allowed,
      status,
      message,
    };
  });

  const overCount = atomReports.filter((r) => r.status === 'over-valence').length;
  const underCount = atomReports.filter((r) => r.status === 'under-valence').length;
  const badBondCount = bondReports.filter((b) => b.status !== 'ok').length;

  const summaryMessages: string[] = [];
  if (overCount > 0) {
    summaryMessages.push(`${overCount} nguyên tử vượt quá hoá trị cho phép.`);
  }
  if (underCount > 0) {
    summaryMessages.push(`${underCount} nguyên tử còn thiếu liên kết để bão hoà hoá trị (có thể bấm "Bổ sung H" hoặc kéo thêm nguyên tử).`);
  }
  if (fragmentCount > 1) {
    summaryMessages.push(`Cấu trúc hiện có ${fragmentCount} mảnh tách rời nhau — hãy kéo các nguyên tử lại gần để nối thành 1 phân tử.`);
  }
  if (badBondCount > 0) {
    summaryMessages.push(`${badBondCount} liên kết có độ dài bất thường so với bán kính cộng hoá trị (nên bấm "Cân bằng góc 3D").`);
  }
  if (summaryMessages.length === 0) {
    summaryMessages.push('Tất cả nguyên tử đạt đúng hoá trị, độ dài liên kết hợp lý và liên thông thành 1 phân tử.');
  }

  const overall: ChemicalStructureCheck['overall'] =
    overCount > 0 || badBondCount > 0
      ? 'invalid'
      : underCount > 0 || fragmentCount > 1
        ? 'incomplete'
        : 'valid';

  return {
    overall,
    formula: computeMolecularFormula(molecule.atoms),
    molecularWeight: computeMolecularWeight(molecule.atoms),
    fragmentCount,
    atomReports,
    bondReports,
    summaryMessages,
  };
}
