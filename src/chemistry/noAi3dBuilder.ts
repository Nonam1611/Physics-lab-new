import { getElementBySymbol } from './elements';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export interface ForceFieldMetrics {
  bondEnergyKcal: number;
  angleEnergyKcal: number;
  stericEnergyKcal: number;
  totalEnergyKcal: number;
  rmsForce: number;
  iterations: number;
  methodSummary: string;
}

export interface NoAiSynthesisResult {
  molecule: MoleculeData;
  metrics: ForceFieldMetrics;
  isomerNote: string;
}

const SUBSCRIPT_TO_ASCII: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

export function normalizeChemicalFormulaInput(raw: string): string {
  return raw
    .trim()
    .replace(/[₀-₉]/g, (ch) => SUBSCRIPT_TO_ASCII[ch] ?? ch)
    .replace(/\s+/g, '');
}

/**
 * Parses simple or parenthesized chemical formulas (e.g. C5H10O5, CH3COOH, Ca(OH)2)
 * into atomic counts. Returns null if tokens are not valid element symbols.
 */
export function parseChemicalFormulaCounts(raw: string): Record<string, number> | null {
  const input = normalizeChemicalFormulaInput(raw).replace(/[-=≡–]/g, '');
  if (!input || !/^[A-Za-z0-9()]+$/.test(input)) return null;

  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === '(') {
      stack.push({});
      i += 1;
      continue;
    }
    if (ch === ')') {
      if (stack.length < 2) return null;
      i += 1;
      let numStr = '';
      while (i < input.length && /\d/.test(input[i])) {
        numStr += input[i++];
      }
      const mult = numStr ? Number.parseInt(numStr, 10) : 1;
      if (!Number.isFinite(mult) || mult <= 0 || mult > 100) return null;
      const top = stack.pop()!;
      const parent = stack[stack.length - 1];
      for (const [sym, cnt] of Object.entries(top)) {
        parent[sym] = (parent[sym] || 0) + cnt * mult;
      }
      continue;
    }

    if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i += 1;
      if (i < input.length && /[a-z]/.test(input[i])) {
        sym += input[i++];
      }
      const el = getElementBySymbol(sym);
      if (el.symbol !== sym) return null;
      let numStr = '';
      while (i < input.length && /\d/.test(input[i])) {
        numStr += input[i++];
      }
      const count = numStr ? Number.parseInt(numStr, 10) : 1;
      if (!Number.isFinite(count) || count <= 0 || count > 200) return null;
      const current = stack[stack.length - 1];
      current[sym] = (current[sym] || 0) + count;
      continue;
    }

    return null;
  }

  if (stack.length !== 1) return null;
  const result = stack[0];
  const totalAtoms = Object.values(result).reduce((s, n) => s + n, 0);
  if (totalAtoms === 0 || totalAtoms > 180) return null;
  return result;
}

export function canonicalHillFormula(counts: Record<string, number>): string {
  const keys = Object.keys(counts);
  const ordered: string[] = [];
  if (counts.C) {
    ordered.push('C');
    if (counts.H) ordered.push('H');
  }
  ordered.push(...keys.filter((k) => !(counts.C && (k === 'C' || k === 'H'))).sort());
  return ordered.map((s) => (counts[s] > 1 ? `${s}${counts[s]}` : s)).join('');
}

function expectedBondLen(symA: string, symB: string, order: 1 | 2 | 3): number {
  const rA = getElementBySymbol(symA).covalentRadius;
  const rB = getElementBySymbol(symB).covalentRadius;
  const factor = order === 1 ? 1.0 : order === 2 ? 0.87 : 0.78;
  return Number(((rA + rB) * factor).toFixed(3));
}

function getTargetVseprAngleRad(
  centerElement: string,
  degree: number,
  bondOrderSum: number,
  maxOrder: number
): number {
  // Linear geometries: sp carbon, triple bond, cumulated double bonds, BeCl2, CO2
  if (degree === 2 && (maxOrder === 3 || bondOrderSum >= 4 || centerElement === 'Be')) {
    return Math.PI; // 180°
  }
  // Trigonal planar: sp2 carbon/nitrogen/boron/sulfur-trioxide
  if (degree === 3 && (maxOrder >= 2 || centerElement === 'B' || centerElement === 'Al')) {
    return (120 * Math.PI) / 180;
  }
  if (degree === 2 && (centerElement === 'S' || centerElement === 'N') && maxOrder >= 2) {
    return (119.5 * Math.PI) / 180; // SO2 / NO2⁻ bent sp2
  }
  if (degree === 2 && (centerElement === 'O' || centerElement === 'S' || centerElement === 'Se')) {
    return (104.5 * Math.PI) / 180; // Bent sp3 (H2O, R-O-R, R-OH)
  }
  if (degree === 3 && (centerElement === 'N' || centerElement === 'P' || centerElement === 'As')) {
    return (107.0 * Math.PI) / 180; // Trigonal pyramidal
  }
  if (degree >= 6) {
    return Math.PI / 2; // Octahedral 90° (skip trans 180° pairs dynamically)
  }
  if (degree === 5) {
    return (105 * Math.PI) / 180;
  }
  // Standard tetrahedral sp3 (109.471°)
  return (109.471 * Math.PI) / 180;
}

/**
 * Molecular Mechanics Force Field + Damped Newton / Velocity-Verlet Relaxation (No AI).
 * Models atoms as spheres with atomic mass m_i, covalent bonds as Hooke springs (r_0, k_b),
 * bond angles via VSEPR equilibrium angles theta_0, and non-bonded atoms via soft steric repulsion.
 */
export function runMolecularMechanicsRelaxation(
  molecule: MoleculeData,
  options: { iterations?: number; sourceNote?: string } = {}
): { molecule: MoleculeData; metrics: ForceFieldMetrics } {
  const iterations = Math.max(40, Math.min(260, options.iterations ?? 160));
  const atoms = molecule.atoms.map((a) => ({ ...a }));
  const n = atoms.length;

  if (n < 2) {
    return {
      molecule,
      metrics: {
        bondEnergyKcal: 0,
        angleEnergyKcal: 0,
        stericEnergyKcal: 0,
        totalEnergyKcal: 0,
        rmsForce: 0,
        iterations: 0,
        methodSummary: 'VSEPR + Cơ học phân tử (1 nguyên tử)',
      },
    };
  }

  const idxById = new Map<number, number>();
  atoms.forEach((a, idx) => idxById.set(a.id, idx));

  const bonds = molecule.bonds
    .map((b) => ({
      ia: idxById.get(b.a),
      ib: idxById.get(b.b),
      order: b.order,
    }))
    .filter((b): b is { ia: number; ib: number; order: 1 | 2 | 3 } => b.ia !== undefined && b.ib !== undefined);

  const adj: number[][] = Array.from({ length: n }, () => []);
  const bondOrderSum = new Float64Array(n);
  const maxOrder = new Uint8Array(n);
  const bondedPairs = new Set<string>();
  const masses = new Float64Array(n);
  const vdwRadii = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const el = getElementBySymbol(atoms[i].element);
    masses[i] = Math.max(1.0, el.atomicMass);
    vdwRadii[i] = el.vdwRadius;
  }

  for (const b of bonds) {
    adj[b.ia].push(b.ib);
    adj[b.ib].push(b.ia);
    bondOrderSum[b.ia] += b.order;
    bondOrderSum[b.ib] += b.order;
    if (b.order > maxOrder[b.ia]) maxOrder[b.ia] = b.order;
    if (b.order > maxOrder[b.ib]) maxOrder[b.ib] = b.order;
    const lo = Math.min(b.ia, b.ib);
    const hi = Math.max(b.ia, b.ib);
    bondedPairs.add(`${lo}-${hi}`);
  }

  // Deterministic gentle 3D break if nearly flat (so sp3/rings never lock in 2D z=0 plane)
  let maxAbsZ = 0;
  for (let i = 0; i < n; i++) {
    maxAbsZ = Math.max(maxAbsZ, Math.abs(atoms[i].z));
  }
  if (maxAbsZ < 0.05 && n >= 4) {
    for (let i = 0; i < n; i++) {
      const deg = adj[i].length;
      if (deg >= 3 && maxOrder[i] === 1) {
        atoms[i].z += ((i % 2 === 0 ? 1 : -1) * 0.28);
      } else if (deg === 1) {
        atoms[i].z += (((i * 7) % 3) - 1) * 0.34;
      }
    }
  }

  // Build angle triplets (i - center - k) with VSEPR target angle
  const angleTriplets: Array<{ i: number; j: number; k: number; theta0: number; kTheta: number }> = [];
  for (let j = 0; j < n; j++) {
    const nbs = adj[j];
    if (nbs.length < 2) continue;
    const theta0 = getTargetVseprAngleRad(
      atoms[j].element,
      nbs.length,
      bondOrderSum[j],
      maxOrder[j]
    );
    const kTheta = nbs.length >= 5 ? 36 : 52;
    for (let p = 0; p < nbs.length; p++) {
      for (let q = p + 1; q < nbs.length; q++) {
        angleTriplets.push({ i: nbs[p], j, k: nbs[q], theta0, kTheta });
      }
    }
  }

  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const vz = new Float64Array(n);
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const fz = new Float64Array(n);

  let bondEnergyKcal = 0;
  let angleEnergyKcal = 0;
  let stericEnergyKcal = 0;
  let rmsForce = 0;

  const evalForces = () => {
    fx.fill(0);
    fy.fill(0);
    fz.fill(0);
    bondEnergyKcal = 0;
    angleEnergyKcal = 0;
    stericEnergyKcal = 0;

    // 1. Hooke Spring Bond Stretching
    for (const b of bonds) {
      const a = atoms[b.ia];
      const c = atoms[b.ib];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const dz = c.z - a.z;
      const r = Math.hypot(dx, dy, dz) || 1e-4;
      const r0 = expectedBondLen(a.element, c.element, b.order);
      const kb = b.order === 3 ? 620 : b.order === 2 ? 460 : 300;
      const diff = r - r0;
      bondEnergyKcal += 0.5 * kb * diff * diff;
      const mag = (kb * diff) / r;
      const ux = dx * mag;
      const uy = dy * mag;
      const uz = dz * mag;
      fx[b.ia] += ux;
      fy[b.ia] += uy;
      fz[b.ia] += uz;
      fx[b.ib] -= ux;
      fy[b.ib] -= uy;
      fz[b.ib] -= uz;
    }

    // 2. VSEPR Angle Bending (harmonic in cos(theta) - cos(theta0) for singularity-free gradients)
    for (const ang of angleTriplets) {
      const ai = atoms[ang.i];
      const aj = atoms[ang.j];
      const ak = atoms[ang.k];
      const ux = ai.x - aj.x;
      const uy = ai.y - aj.y;
      const uz = ai.z - aj.z;
      const wx = ak.x - aj.x;
      const wy = ak.y - aj.y;
      const wz = ak.z - aj.z;
      const ru = Math.hypot(ux, uy, uz) || 1e-4;
      const rw = Math.hypot(wx, wy, wz) || 1e-4;
      const invRu = 1 / ru;
      const invRw = 1 / rw;
      const dot = ux * wx + uy * wy + uz * wz;
      const cosT = Math.max(-0.9999, Math.min(0.9999, dot * invRu * invRw));
      const theta = Math.acos(cosT);

      // For octahedral (degree >= 6), trans pairs want 180°, cis pairs want 90°
      let target = ang.theta0;
      if (adj[ang.j].length >= 6 && theta > 2.35) {
        target = Math.PI;
      }

      const cos0 = Math.cos(target);
      const dCos = cosT - cos0;
      const dTheta = theta - target;
      angleEnergyKcal += 0.5 * ang.kTheta * dTheta * dTheta;

      // V = 0.5 * K * (cosT - cos0)^2 => -grad(V) = -K * (cosT - cos0) * grad(cosT)
      const factor = -ang.kTheta * 1.6 * dCos;
      const gix = factor * (wx * invRu * invRw - cosT * ux * invRu * invRu);
      const giy = factor * (wy * invRu * invRw - cosT * uy * invRu * invRu);
      const giz = factor * (wz * invRu * invRw - cosT * uz * invRu * invRu);

      const gkx = factor * (ux * invRu * invRw - cosT * wx * invRw * invRw);
      const gky = factor * (uy * invRu * invRw - cosT * wy * invRw * invRw);
      const gkz = factor * (uz * invRu * invRw - cosT * wz * invRw * invRw);

      fx[ang.i] += gix;
      fy[ang.i] += giy;
      fz[ang.i] += giz;
      fx[ang.k] += gkx;
      fy[ang.k] += gky;
      fz[ang.k] += gkz;
      fx[ang.j] -= gix + gkx;
      fy[ang.j] -= giy + gky;
      fz[ang.j] -= giz + gkz;
    }

    // 3. Non-bonded Steric Repulsion (soft core)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (bondedPairs.has(`${i}-${j}`)) continue;
        let dx = atoms[j].x - atoms[i].x;
        let dy = atoms[j].y - atoms[i].y;
        let dz = atoms[j].z - atoms[i].z;
        let distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 1e-4) {
          dx = 0.13 + ((i % 3) - 1) * 0.08;
          dy = -0.11 + ((j % 3) - 1) * 0.09;
          dz = 0.17;
          distSq = dx * dx + dy * dy + dz * dz;
        }
        const r = Math.sqrt(distSq);
        const rMin = Math.max(1.55, (vdwRadii[i] + vdwRadii[j]) * 0.62);
        if (r >= rMin) continue;
        const overlap = rMin - r;
        const kSteric = 28;
        stericEnergyKcal += 0.5 * kSteric * overlap * overlap;
        const mag = (kSteric * overlap) / r;
        const ux = dx * mag;
        const uy = dy * mag;
        const uz = dz * mag;
        fx[i] -= ux;
        fy[i] -= uy;
        fz[i] -= uz;
        fx[j] += ux;
        fy[j] += uy;
        fz[j] += uz;
      }
    }

    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      sumSq += fx[i] * fx[i] + fy[i] * fy[i] + fz[i] * fz[i];
    }
    rmsForce = Math.sqrt(sumSq / n);
  };

  // Numerically stable FIRE / damped Newton force-field relaxation
  let dt = 0.0019;
  let alpha = 0.14;
  const maxSteps = Math.max(iterations, 280);
  for (let step = 0; step < maxSteps; step++) {
    evalForces();
    if (step > 20 && rmsForce < 0.25) break;

    let power = 0;
    let fNormSq = 0;
    let vNormSq = 0;
    for (let i = 0; i < n; i++) {
      power += fx[i] * vx[i] + fy[i] * vy[i] + fz[i] * vz[i];
      fNormSq += fx[i] * fx[i] + fy[i] * fy[i] + fz[i] * fz[i];
      vNormSq += vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i];
    }

    if (power <= 0) {
      vx.fill(0);
      vy.fill(0);
      vz.fill(0);
      dt = Math.max(0.0008, dt * 0.72);
      alpha = 0.18;
    } else {
      const fNorm = Math.sqrt(fNormSq) || 1;
      const vNorm = Math.sqrt(vNormSq);
      for (let i = 0; i < n; i++) {
        vx[i] = (1 - alpha) * vx[i] + alpha * (fx[i] / fNorm) * vNorm;
        vy[i] = (1 - alpha) * vy[i] + alpha * (fy[i] / fNorm) * vNorm;
        vz[i] = (1 - alpha) * vz[i] + alpha * (fz[i] / fNorm) * vNorm;
      }
      dt = Math.min(0.0026, dt * 1.05);
      alpha = Math.max(0.05, alpha * 0.99);
    }

    for (let i = 0; i < n; i++) {
      const mEff = Math.max(1.0, Math.sqrt(masses[i]) * 0.45);
      vx[i] += (fx[i] / mEff) * dt;
      vy[i] += (fy[i] / mEff) * dt;
      vz[i] += (fz[i] / mEff) * dt;

      const dx = Math.max(-0.08, Math.min(0.08, vx[i] * dt * 24));
      const dy = Math.max(-0.08, Math.min(0.08, vy[i] * dt * 24));
      const dz = Math.max(-0.08, Math.min(0.08, vz[i] * dt * 24));
      atoms[i].x += dx;
      atoms[i].y += dy;
      atoms[i].z += dz;
    }
  }
  evalForces();

  // Re-center around geometric centroid cleanly
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const a of atoms) {
    cx += a.x;
    cy += a.y;
    cz += a.z;
  }
  cx /= n;
  cy /= n;
  cz /= n;
  for (const a of atoms) {
    a.x = Number((a.x - cx).toFixed(4));
    a.y = Number((a.y - cy).toFixed(4));
    a.z = Number((a.z - cz).toFixed(4));
  }

  return {
    molecule: {
      ...molecule,
      source: molecule.source === 'verified_reference' ? 'calculated' : molecule.source,
      sourceDetail:
        options.sourceNote ||
        'Hình học 3D tối ưu bằng Cơ học phân tử (lò xo liên kết + góc VSEPR + đẩy steric, No AI).',
      atoms,
    },
    metrics: {
      bondEnergyKcal: Number(bondEnergyKcal.toFixed(2)),
      angleEnergyKcal: Number(angleEnergyKcal.toFixed(2)),
      stericEnergyKcal: Number(stericEnergyKcal.toFixed(2)),
      totalEnergyKcal: Number((bondEnergyKcal + angleEnergyKcal + stericEnergyKcal).toFixed(2)),
      rmsForce: Number(rmsForce.toFixed(3)),
      iterations,
      methodSummary: 'VSEPR + Trường lực lò xo/góc MM + Động lực học Newton tắt dần (No AI)',
    },
  };
}

interface GraphTemplate {
  hillFormula: string;
  name: string;
  nameEn: string;
  iupacName: string;
  isomerNote: string;
  atoms: Array<[string, number, number, number]>;
  bonds: Array<[number, number, 1 | 2 | 3]>;
}

const KNOWN_TOPOLOGY_TEMPLATES: GraphTemplate[] = [
  // C5H10O5 -> D-Ribopyranose (cyclic 6-membered carbohydrate ring, exact stoichiometry C5H10O5)
  {
    hillFormula: 'C5H10O5',
    name: 'D-Ribose (Mạch vòng Pyranose · C5H10O5)',
    nameEn: 'D-Ribopyranose (Pentose)',
    iupacName: '(2R,3R,4R,5S)-oxane-2,3,4,5-tetrol',
    isomerNote:
      'C5H10O5 có nhiều đồng phân đường pentose (Ribose, Xylose, Arabinose). Bộ dựng No-AI khởi tạo mạch vòng pyranose bền vững rồi giải hình học VSEPR + cơ học phân tử.',
    atoms: [
      ['C', 1.25, 0.0, 0.22],   // 0: C1
      ['C', 0.62, 1.28, -0.25], // 1: C2
      ['C', -0.88, 1.25, 0.18], // 2: C3
      ['C', -1.45, -0.10, -0.22],// 3: C4
      ['C', -0.78, -1.32, 0.35], // 4: C5
      ['O', 0.62, -1.25, -0.05], // 5: O-ring (C5-O-C1)
      ['O', 2.58, -0.08, -0.24], // 6: OH on C1
      ['O', 1.26, 2.46, 0.22],   // 7: OH on C2
      ['O', -1.48, 2.38, -0.45], // 8: OH on C3
      ['O', -2.82, -0.18, 0.15], // 9: OH on C4
      ['H', 1.22, -0.02, 1.32],  // 10: H on C1
      ['H', 0.68, 1.26, -1.35],  // 11: H on C2
      ['H', -0.98, 1.30, 1.28],  // 12: H on C3
      ['H', -1.38, -0.10, -1.32],// 13: H on C4
      ['H', -0.82, -1.38, 1.45], // 14: H1 on C5
      ['H', -1.24, -2.22, -0.10],// 15: H2 on C5
      ['H', 3.05, 0.72, 0.05],   // 16: H on O6
      ['H', 0.85, 3.24, -0.18],  // 17: H on O7
      ['H', -2.42, 2.36, -0.22], // 18: H on O8
      ['H', -3.26, 0.62, -0.16], // 19: H on O9
    ],
    bonds: [
      [0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1],
      [0, 6, 1], [1, 7, 1], [2, 8, 1], [3, 9, 1],
      [0, 10, 1], [1, 11, 1], [2, 12, 1], [3, 13, 1], [4, 14, 1], [4, 15, 1],
      [6, 16, 1], [7, 17, 1], [8, 18, 1], [9, 19, 1],
    ],
  },
  // C6H12O6 -> beta-D-Glucopyranose (hexose ring + CH2OH)
  {
    hillFormula: 'C6H12O6',
    name: 'Glucose (D-Glucopyranose · C6H12O6)',
    nameEn: 'D-Glucopyranose',
    iupacName: '(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol',
    isomerNote:
      'C6H12O6 khởi tạo ở dạng vòng sáu cạnh glucopyranose bền vững và thư giãn bằng trường lực cơ học phân tử.',
    atoms: [
      ['C', 1.35, 0.0, 0.20],    // 0: C1
      ['C', 0.68, 1.30, -0.25],  // 1: C2
      ['C', -0.82, 1.26, 0.16],  // 2: C3
      ['C', -1.42, -0.09, -0.22],// 3: C4
      ['C', -0.75, -1.32, 0.30], // 4: C5
      ['O', 0.65, -1.24, -0.06], // 5: O-ring
      ['C', -1.35, -2.62, -0.24],// 6: C6 (CH2OH)
      ['O', 2.68, -0.05, -0.26], // 7: OH-C1
      ['O', 1.32, 2.48, 0.24],   // 8: OH-C2
      ['O', -1.42, 2.40, -0.46], // 9: OH-C3
      ['O', -2.79, -0.15, 0.16], // 10: OH-C4
      ['O', -2.72, -2.65, 0.14], // 11: OH-C6
      ['H', 1.32, 0.0, 1.30],    // 12: H-C1
      ['H', 0.74, 1.28, -1.35],  // 13: H-C2
      ['H', -0.92, 1.30, 1.26],  // 14: H-C3
      ['H', -1.36, -0.08, -1.32],// 15: H-C4
      ['H', -0.78, -1.32, 1.40], // 16: H-C5
      ['H', -1.28, -2.66, -1.34],// 17: H1-C6
      ['H', -0.82, -3.48, 0.18], // 18: H2-C6
      ['H', 3.12, 0.76, 0.02],   // 19: H-O7
      ['H', 0.90, 3.25, -0.15],  // 20: H-O8
      ['H', -2.36, 2.38, -0.24], // 21: H-O9
      ['H', -3.22, 0.65, -0.15], // 22: H-O10
      ['H', -3.12, -3.48, -0.12],// 23: H-O11
    ],
    bonds: [
      [0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1],
      [4, 6, 1], [0, 7, 1], [1, 8, 1], [2, 9, 1], [3, 10, 1], [6, 11, 1],
      [0, 12, 1], [1, 13, 1], [2, 14, 1], [3, 15, 1], [4, 16, 1], [6, 17, 1], [6, 18, 1],
      [7, 19, 1], [8, 20, 1], [9, 21, 1], [10, 22, 1], [11, 23, 1],
    ],
  },
  // H2SO4 -> Sulfuric Acid (tetrahedral S with 2 =O and 2 -OH)
  {
    hillFormula: 'H2O4S',
    name: 'Axit sunfuric (H₂SO₄)',
    nameEn: 'Sulfuric Acid',
    iupacName: 'Sulfuric acid',
    isomerNote: 'Tâm lưu huỳnh lai hoá sp³ tứ diện nối hai nhóm =O và hai nhóm –OH.',
    atoms: [
      ['S', 0, 0, 0],
      ['O', 0.82, 0.82, 0.82],
      ['O', -0.82, 0.82, -0.82],
      ['O', 0.88, -0.88, -0.88],
      ['O', -0.88, -0.88, 0.88],
      ['H', 1.65, -0.62, -1.35],
      ['H', -1.65, -0.62, 1.35],
    ],
    bonds: [
      [0, 1, 2], [0, 2, 2], [0, 3, 1], [0, 4, 1], [3, 5, 1], [4, 6, 1],
    ],
  },
  // H3PO4 -> Phosphoric Acid
  {
    hillFormula: 'H3O4P',
    name: 'Axit photphoric (H₃PO₄)',
    nameEn: 'Phosphoric Acid',
    iupacName: 'Phosphoric acid',
    isomerNote: 'Tâm photpho tứ diện gắn 1 nguyên tử =O và 3 nhóm –OH.',
    atoms: [
      ['P', 0, 0, 0],
      ['O', 0, 1.48, 0],
      ['O', 1.42, -0.52, 0],
      ['O', -0.71, -0.52, 1.23],
      ['O', -0.71, -0.52, -1.23],
      ['H', 1.98, 0.22, 0.22],
      ['H', -1.28, 0.22, 1.52],
      ['H', -1.28, 0.22, -1.52],
    ],
    bonds: [
      [0, 1, 2], [0, 2, 1], [0, 3, 1], [0, 4, 1], [2, 5, 1], [3, 6, 1], [4, 7, 1],
    ],
  },
  // HNO3 -> Nitric Acid
  {
    hillFormula: 'HNO3',
    name: 'Axit nitric (HNO₃)',
    nameEn: 'Nitric Acid',
    iupacName: 'Nitric acid',
    isomerNote: 'Cấu trúc phẳng tam giác quanh nguyên tử Nitơ.',
    atoms: [
      ['N', 0, 0, 0],
      ['O', 1.08, 0.64, 0],
      ['O', -1.08, 0.64, 0],
      ['O', 0, -1.36, 0],
      ['H', 0.88, -1.78, 0],
    ],
    bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [3, 4, 1]],
  },
  // CH3COOH / C2H4O2
  {
    hillFormula: 'C2H4O2',
    name: 'Axit axetic (CH₃COOH)',
    nameEn: 'Acetic Acid',
    iupacName: 'Acetic acid',
    isomerNote: 'Nhóm metyl tứ diện –CH₃ nối với nhóm cacboxyl phẳng –COOH.',
    atoms: [
      ['C', -1.10, 0, 0],
      ['C', 0.40, 0, 0],
      ['O', 1.04, 1.05, 0],
      ['O', 1.02, -1.16, 0],
      ['H', 1.98, -1.02, 0],
      ['H', -1.48, 0.96, 0.35],
      ['H', -1.48, -0.78, 0.64],
      ['H', -1.48, -0.18, -0.98],
    ],
    bonds: [
      [0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 1],
    ],
  },
  // SF6 -> Octahedral
  {
    hillFormula: 'F6S',
    name: 'Lưu huỳnh hexaflorua (SF₆)',
    nameEn: 'Sulfur Hexafluoride',
    iupacName: 'Sulfur hexafluoride',
    isomerNote: 'Hình học bát diện đều VSEPR (AX₆, góc 90°).',
    atoms: [
      ['S', 0, 0, 0],
      ['F', 1.56, 0, 0],
      ['F', -1.56, 0, 0],
      ['F', 0, 1.56, 0],
      ['F', 0, -1.56, 0],
      ['F', 0, 0, 1.56],
      ['F', 0, 0, -1.56],
    ],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1]],
  },
  // PCl5 -> Trigonal bipyramidal
  {
    hillFormula: 'Cl5P',
    name: 'Photpho pentaclorua (PCl₅)',
    nameEn: 'Phosphorus Pentachloride',
    iupacName: 'Phosphorus pentachloride',
    isomerNote: 'Hình học lưỡng tháp tam giác VSEPR (AX₅, góc 90° trục và 120° xích đạo).',
    atoms: [
      ['P', 0, 0, 0],
      ['Cl', 0, 2.12, 0],
      ['Cl', 0, -2.12, 0],
      ['Cl', 2.02, 0, 0],
      ['Cl', -1.01, 0, 1.75],
      ['Cl', -1.01, 0, -1.75],
    ],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1]],
  },
];

function buildGenericTopology(counts: Record<string, number>, rawQuery: string): {
  atoms: AtomRecord[];
  bonds: BondRecord[];
  isomerNote: string;
} {
  const hydrogens = counts.H || 0;
  const heavySymbols: string[] = [];
  const valencePriority = (sym: string) => {
    if (sym === 'C' || sym === 'Si') return 10;
    if (sym === 'N' || sym === 'P' || sym === 'B') return 8;
    if (sym === 'S') return 7;
    if (sym === 'O') return 6;
    return 3;
  };

  for (const [sym, cnt] of Object.entries(counts)) {
    if (sym === 'H') continue;
    for (let k = 0; k < cnt; k++) heavySymbols.push(sym);
  }
  heavySymbols.sort((a, b) => valencePriority(b) - valencePriority(a));

  // Edge case: only Hydrogen (H2 or H)
  if (heavySymbols.length === 0) {
    const hEl = getElementBySymbol('H');
    const atoms: AtomRecord[] = Array.from({ length: hydrogens }, (_, idx) => ({
      id: idx,
      element: 'H',
      atomicNumber: 1,
      x: idx === 0 ? -0.37 : 0.37 * idx,
      y: (idx % 2) * 0.2,
      z: 0,
      label: `H${idx + 1}`,
    }));
    const bonds: BondRecord[] =
      hydrogens >= 2 ? [{ id: 0, a: 0, b: 1, order: 1 }] : [];
    return {
      atoms,
      bonds,
      isomerNote: `Khởi tạo từ công thức ${rawQuery} với ${hEl.symbol}.`,
    };
  }

  const atoms: AtomRecord[] = [];
  const bonds: BondRecord[] = [];
  const valCap = new Map<number, number>();
  const valUsed = new Map<number, number>();

  const defaultValenceForAtom = (sym: string, heavyLen: number): number => {
    if (heavyLen === 1) {
      // Central hypervalent species like SF6, PCl5, XeF4, SO3, SO2
      const totalTerminal = hydrogens;
      if (sym === 'S' && totalTerminal >= 5) return 6;
      if (sym === 'P' && totalTerminal >= 4) return 5;
      if (sym === 'Xe' && totalTerminal >= 2) return totalTerminal;
    }
    return Math.max(1, getElementBySymbol(sym).standardValence);
  };

  // Place heavy atoms in a deterministic 3D staggered chain/star
  heavySymbols.forEach((sym, idx) => {
    const el = getElementBySymbol(sym);
    const id = idx;
    const angle = idx * 0.85;
    const x = idx * 1.38 * Math.cos(angle * 0.25);
    const y = (idx % 2 === 0 ? 0.45 : -0.45) + Math.sin(angle) * 0.35;
    const z = ((idx % 3) - 1) * 0.42;
    atoms.push({
      id,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      z: Number(z.toFixed(4)),
      label: `${el.symbol}${id + 1}`,
    });
    valCap.set(id, defaultValenceForAtom(el.symbol, heavySymbols.length));
    valUsed.set(id, 0);
  });

  const addBond = (a: number, b: number, order: 1 | 2 | 3) => {
    bonds.push({ id: bonds.length, a, b, order });
    valUsed.set(a, (valUsed.get(a) || 0) + order);
    valUsed.set(b, (valUsed.get(b) || 0) + order);
  };

  // Connect heavy skeleton as a spanning tree preferring atoms with open valence
  for (let i = 1; i < atoms.length; i++) {
    let bestParent = 0;
    let bestOpen = -999;
    for (let j = 0; j < i; j++) {
      const open = (valCap.get(j) || 1) - (valUsed.get(j) || 0);
      if (open > bestOpen) {
        bestOpen = open;
        bestParent = j;
      }
    }
    addBond(bestParent, i, 1);
  }

  // Degree of unsaturation calculation for ring closure / multiple bonds
  const cCount = counts.C || 0;
  const nCount = counts.N || 0;
  const xCount = (counts.F || 0) + (counts.Cl || 0) + (counts.Br || 0) + (counts.I || 0);
  const ihd = cCount > 0 ? Math.max(0, Math.round(cCount + 1 - (hydrogens + xCount - nCount) / 2)) : 0;

  let remainingH = hydrogens;

  // Optionally close a 5- or 6-membered ring if IHD >= 1 and enough C/O skeleton exists
  if (ihd >= 1 && atoms.length >= 5) {
    const ringSize = atoms.length >= 6 ? 6 : 5;
    const endIdx = ringSize - 1;
    const open0 = (valCap.get(0) || 1) - (valUsed.get(0) || 0);
    const openEnd = (valCap.get(endIdx) || 1) - (valUsed.get(endIdx) || 0);
    const existing = bonds.some(
      (b) => (b.a === 0 && b.b === endIdx) || (b.a === endIdx && b.b === 0)
    );
    if (!existing && open0 >= 1 && openEnd >= 1) {
      addBond(0, endIdx, 1);
    }
  }

  // Upgrade bond orders (double/triple) if open valences remain after accounting for H atoms
  const totalOpenValence = () =>
    atoms.reduce((sum, a) => sum + Math.max(0, (valCap.get(a.id) || 1) - (valUsed.get(a.id) || 0)), 0);

  let guard = 0;
  while (totalOpenValence() > remainingH && guard++ < 40) {
    let upgraded = false;
    for (const b of bonds) {
      if (b.order >= 3) continue;
      const openA = (valCap.get(b.a) || 1) - (valUsed.get(b.a) || 0);
      const openB = (valCap.get(b.b) || 1) - (valUsed.get(b.b) || 0);
      if (openA >= 1 && openB >= 1) {
        b.order = (b.order + 1) as 2 | 3;
        valUsed.set(b.a, (valUsed.get(b.a) || 0) + 1);
        valUsed.set(b.b, (valUsed.get(b.b) || 0) + 1);
        upgraded = true;
        break;
      }
    }
    if (!upgraded) break;
  }

  // Attach Hydrogen atoms to atoms with remaining open valence
  const hEl = getElementBySymbol('H');
  const goldenAngle = 2.399963;
  let hIdx = 0;

  while (remainingH > 0) {
    let targetAtomId = atoms.find(
      (a) => a.element !== 'H' && (valCap.get(a.id) || 1) - (valUsed.get(a.id) || 0) > 0
    )?.id;

    if (targetAtomId === undefined) {
      // Fallback: attach to least-bonded heavy atom
      targetAtomId = 0;
    }

    const host = atoms[targetAtomId];
    const id = atoms.length;
    const phi = hIdx * goldenAngle;
    const cosTheta = 1 - 2 * (((hIdx % 5) + 0.5) / 5);
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    const rLen = expectedBondLen(host.element, 'H', 1);

    atoms.push({
      id,
      element: 'H',
      atomicNumber: hEl.atomicNumber,
      x: Number((host.x + rLen * sinTheta * Math.cos(phi)).toFixed(4)),
      y: Number((host.y + rLen * sinTheta * Math.sin(phi)).toFixed(4)),
      z: Number((host.z + rLen * cosTheta).toFixed(4)),
      label: `H${id + 1}`,
    });
    addBond(host.id, id, 1);
    remainingH -= 1;
    hIdx += 1;
  }

  return {
    atoms,
    bonds,
    isomerNote: `Đã dựng cấu trúc 3D từ công thức ${rawQuery} (Δ = ${ihd}) bằng thuật toán đồ thị hoá trị, đẩy VSEPR và trường lực Cơ học phân tử (No AI).`,
  };
}

/**
 * Synthesizes a valid 3D molecule purely with classical VSEPR + Molecular Mechanics + damped Newton MD (No AI).
 */
export function synthesizeMolecule3DNoAi(rawQuery: string): NoAiSynthesisResult | null {
  const counts = parseChemicalFormulaCounts(rawQuery);
  if (!counts) return null;

  const hill = canonicalHillFormula(counts);
  const template = KNOWN_TOPOLOGY_TEMPLATES.find((t) => t.hillFormula === hill);

  let rawMolecule: MoleculeData;
  let isomerNote: string;
  let weight = 0;

  if (template) {
    const atoms: AtomRecord[] = template.atoms.map(([sym, x, y, z], idx) => {
      const el = getElementBySymbol(sym);
      weight += el.atomicMass;
      return {
        id: idx,
        element: el.symbol,
        atomicNumber: el.atomicNumber,
        x,
        y,
        z,
        label: `${el.symbol}${idx + 1}`,
      };
    });
    const bonds: BondRecord[] = template.bonds.map(([a, b, order], idx) => ({
      id: idx,
      a,
      b,
      order,
    }));
    isomerNote = template.isomerNote;
    rawMolecule = {
      id: `noai_${hill.toLowerCase()}_${Date.now().toString(36)}`,
      formula: hill,
      canonicalFormula: hill,
      name: template.name,
      nameEn: template.nameEn,
      iupacName: template.iupacName,
      category: 'Dựng 3D No-AI (VSEPR · MMFF)',
      source: 'calculated',
      sourceDetail: 'Tổng hợp 3D bằng hình học VSEPR & Trường lực Cơ học phân tử (No AI).',
      molecularWeight: Number(weight.toFixed(3)),
      description: template.isomerNote,
      atoms,
      bonds,
    };
  } else {
    const built = buildGenericTopology(counts, rawQuery.trim());
    for (const a of built.atoms) {
      weight += getElementBySymbol(a.element).atomicMass;
    }
    isomerNote = built.isomerNote;
    rawMolecule = {
      id: `noai_${hill.toLowerCase()}_${Date.now().toString(36)}`,
      formula: hill,
      canonicalFormula: hill,
      name: `${hill} (Tổng hợp VSEPR 3D)`,
      nameEn: `${hill} (VSEPR 3D Synthesis)`,
      iupacName: `${hill} — Tổng hợp thuật toán VSEPR & Cơ học phân tử`,
      category: 'Dựng 3D No-AI (VSEPR · MMFF)',
      source: 'calculated',
      sourceDetail: 'Tổng hợp 3D bằng hình học VSEPR & Trường lực Cơ học phân tử (No AI).',
      molecularWeight: Number(weight.toFixed(3)),
      description: built.isomerNote,
      atoms: built.atoms,
      bonds: built.bonds,
    };
  }

  const relaxed = runMolecularMechanicsRelaxation(rawMolecule, {
    iterations: 170,
    sourceNote: `Dựng 3D No-AI (VSEPR + Trường lực lò xo/góc MM + Tối ưu Newton) · E = ${0} kcal/mol`,
  });
  relaxed.molecule.sourceDetail = `Dựng 3D No-AI: VSEPR + Trường lực lò xo/góc MM (E = ${relaxed.metrics.totalEnergyKcal} kcal/mol)`;

  return {
    molecule: relaxed.molecule,
    metrics: relaxed.metrics,
    isomerNote,
  };
}
