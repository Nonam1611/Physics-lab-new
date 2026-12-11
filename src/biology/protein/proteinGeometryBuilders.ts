import * as THREE from 'three';
import {
  CHEMISTRY_COLORS,
  CPK_ELEMENT_COLORS,
  DOMAIN_PALETTE,
  ELEMENT_VDW_RADIUS,
  SECONDARY_COLORS,
  getBFactorColor,
  getPlddtColor,
  getRainbowSequenceColor,
} from './aminoAcidMeta';
import type {
  ProteinAtom,
  ProteinChain,
  ProteinColorScheme,
  ProteinRecord,
  ProteinResidue,
} from './proteinTypes';

const _tmpColor = new THREE.Color();

export function computeProteinCenter(atoms: ProteinAtom[]): THREE.Vector3 {
  if (atoms.length === 0) return new THREE.Vector3();
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < atoms.length; i++) {
    sx += atoms[i].x;
    sy += atoms[i].y;
    sz += atoms[i].z;
  }
  const inv = 1 / atoms.length;
  return new THREE.Vector3(sx * inv, sy * inv, sz * inv);
}

export function resolveResidueColorHex(
  residue: ProteinResidue,
  chain: ProteinChain,
  residueIndexInChain: number,
  record: ProteinRecord,
  scheme: ProteinColorScheme
): string {
  if (chain.polymerType !== 'polypeptide') {
    return scheme === 'chain' ? chain.color : '#38BDF8';
  }
  switch (scheme) {
    case 'chain':
      return chain.color;
    case 'secondary_structure':
      return SECONDARY_COLORS[residue.secondaryStructure] ?? SECONDARY_COLORS.loop;
    case 'residue_chemistry':
      return CHEMISTRY_COLORS[residue.chemicalClass] ?? '#94A3B8';
    case 'domain': {
      const domIdx = record.domains.findIndex((d) => d.id === residue.domainId);
      return domIdx >= 0 ? record.domains[domIdx].color : DOMAIN_PALETTE[0];
    }
    case 'sequence_position':
      return getRainbowSequenceColor(
        chain.residues.length > 1 ? residueIndexInChain / (chain.residues.length - 1) : 0
      );
    case 'confidence':
      return record.provenance.kind === 'predicted'
        ? getPlddtColor(residue.pLDDT)
        : getBFactorColor(residue.bFactorMean);
  }
}

export function resolveAtomColor(
  atom: ProteinAtom,
  residueByKey: Map<string, { res: ProteinResidue; chain: ProteinChain; idx: number }>,
  record: ProteinRecord,
  scheme: ProteinColorScheme,
  useElementCpkInStick: boolean
): THREE.Color {
  if (atom.isHet) {
    return new THREE.Color(CPK_ELEMENT_COLORS[atom.element] ?? '#F59E0B');
  }
  if (useElementCpkInStick && scheme === 'residue_chemistry') {
    return new THREE.Color(CPK_ELEMENT_COLORS[atom.element] ?? '#94A3B8');
  }
  if (useElementCpkInStick && atom.element !== 'C') {
    // Keep heteroatoms (N, O, S) crisp CPK on Ball-and-Stick when helpful, or color carbon by scheme
    if (scheme === 'chain' && atom.element === 'N') return new THREE.Color('#60A5FA');
    if (scheme === 'chain' && atom.element === 'O') return new THREE.Color('#F87171');
  }
  const hit = residueByKey.get(atom.residueKey);
  if (!hit) return new THREE.Color(CPK_ELEMENT_COLORS[atom.element] ?? '#94A3B8');
  return new THREE.Color(resolveResidueColorHex(hit.res, hit.chain, hit.idx, record, scheme));
}

export interface CartoonSegmentRef {
  residueKey: string;
  chainId: string;
  secondaryRegionId: string | null;
  domainId: string | null;
  vertexStart: number;
  vertexCount: number;
}

/**
 * Builds a high-quality vertex-colored Cartoon / Ribbon geometry for a single polypeptide chain
 * using real Cα coordinates, smooth Catmull-Rom interpolation, widened α-helix & β-strand profiles,
 * and C-terminal β-strand arrowheads.
 */
export function buildChainCartoonGeometry(
  chain: ProteinChain,
  atoms: ProteinAtom[],
  centerOffset: THREE.Vector3,
  record: ProteinRecord,
  colorScheme: ProteinColorScheme,
  hiddenResidueKeys?: Set<string>
): { geometry: THREE.BufferGeometry; segments: CartoonSegmentRef[] } {
  // Split into contiguous modeled runs (break at missing residues or >5.8 Å CA gaps)
  const runs: Array<Array<{ res: ProteinResidue; resIdx: number; pt: THREE.Vector3 }>> = [];
  let currentRun: Array<{ res: ProteinResidue; resIdx: number; pt: THREE.Vector3 }> = [];

  for (let i = 0; i < chain.residues.length; i++) {
    const res = chain.residues[i];
    if (res.isMissing || res.caAtomIndex === null || hiddenResidueKeys?.has(res.key)) {
      if (currentRun.length >= 2) runs.push(currentRun);
      currentRun = [];
      continue;
    }
    const ca = atoms[res.caAtomIndex];
    const pt = new THREE.Vector3(ca.x - centerOffset.x, ca.y - centerOffset.y, ca.z - centerOffset.z);
    if (currentRun.length > 0) {
      const prev = currentRun[currentRun.length - 1];
      if (pt.distanceTo(prev.pt) > 6.2 || Math.abs(res.seqId - prev.res.seqId) > 2) {
        if (currentRun.length >= 2) runs.push(currentRun);
        currentRun = [];
      }
    }
    currentRun.push({ res, resIdx: i, pt });
  }
  if (currentRun.length >= 2) runs.push(currentRun);

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const segments: CartoonSegmentRef[] = [];

  const subSteps = 4;
  const radialSegs = 8;

  for (const run of runs) {
    const curve = new THREE.CatmullRomCurve3(run.map((r) => r.pt), false, 'catmullrom', 0.45);
    const totalSamples = (run.length - 1) * subSteps + 1;
    const samplePts: THREE.Vector3[] = [];
    const sampleTangents: THREE.Vector3[] = [];
    const sampleBinormals: THREE.Vector3[] = [];

    for (let s = 0; s < totalSamples; s++) {
      const u = s / (totalSamples - 1);
      samplePts.push(curve.getPoint(u));
      sampleTangents.push(curve.getTangent(u).normalize());
    }

    // Parallel-transport frame for twist-free ribbon normals
    let prevNorm = new THREE.Vector3(0, 1, 0);
    if (Math.abs(sampleTangents[0].dot(prevNorm)) > 0.9) prevNorm.set(1, 0, 0);
    prevNorm.crossVectors(sampleTangents[0], prevNorm).normalize();

    const sampleNormals: THREE.Vector3[] = [];
    for (let s = 0; s < totalSamples; s++) {
      const t = sampleTangents[s];
      if (s > 0) {
        const rot = new THREE.Quaternion().setFromUnitVectors(sampleTangents[s - 1], t);
        prevNorm = prevNorm.clone().applyQuaternion(rot).normalize();
      }
      const b = new THREE.Vector3().crossVectors(t, prevNorm).normalize();
      sampleNormals.push(prevNorm.clone());
      sampleBinormals.push(b);
    }

    const ringStartVertex = positions.length / 3;
    for (let s = 0; s < totalSamples; s++) {
      const resFloat = (s / (totalSamples - 1)) * (run.length - 1);
      const rIdx = Math.min(run.length - 1, Math.round(resFloat));
      const { res, resIdx } = run[rIdx];
      const nextRes = rIdx + 1 < run.length ? run[rIdx + 1].res : null;
      const isSheetEnd =
        res.secondaryStructure === 'sheet' && (!nextRes || nextRes.secondaryStructure !== 'sheet');

      let width = 0.24;
      let thickness = 0.24;
      if (res.secondaryStructure === 'helix') {
        width = 0.72;
        thickness = 0.22;
      } else if (res.secondaryStructure === 'sheet') {
        const localFrac = resFloat - Math.floor(resFloat);
        width = isSheetEnd ? 1.18 * (1 - localFrac * 0.78) : 0.88;
        thickness = 0.16;
      }

      const hex = resolveResidueColorHex(res, chain, resIdx, record, colorScheme);
      _tmpColor.set(hex);

      const center = samplePts[s];
      const nVec = sampleNormals[s];
      const bVec = sampleBinormals[s];

      for (let k = 0; k < radialSegs; k++) {
        const ang = (k / radialSegs) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const nx = nVec.x * cosA + bVec.x * sinA;
        const ny = nVec.y * cosA + bVec.y * sinA;
        const nz = nVec.z * cosA + bVec.z * sinA;

        positions.push(
          center.x + nVec.x * cosA * width + bVec.x * sinA * thickness,
          center.y + nVec.y * cosA * width + bVec.y * sinA * thickness,
          center.z + nVec.z * cosA * width + bVec.z * sinA * thickness
        );
        normals.push(nx, ny, nz);
        colors.push(_tmpColor.r, _tmpColor.g, _tmpColor.b);
      }
    }

    for (let s = 0; s < totalSamples - 1; s++) {
      const baseA = ringStartVertex + s * radialSegs;
      const baseB = ringStartVertex + (s + 1) * radialSegs;
      for (let k = 0; k < radialSegs; k++) {
        const kn = (k + 1) % radialSegs;
        indices.push(baseA + k, baseB + k, baseB + kn);
        indices.push(baseA + k, baseB + kn, baseA + kn);
      }

      // Register picking span per residue
      const rIdx = Math.min(run.length - 1, Math.round((s / (totalSamples - 1)) * (run.length - 1)));
      const { res } = run[rIdx];
      segments.push({
        residueKey: res.key,
        chainId: chain.chainId,
        secondaryRegionId: res.secondaryRegionId,
        domainId: res.domainId,
        vertexStart: baseA,
        vertexCount: radialSegs,
      });
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  return { geometry, segments };
}

export function getAtomRenderRadius(atom: ProteinAtom, mode: 'ball_and_stick' | 'space_filling' | 'backbone'): number {
  if (mode === 'space_filling') {
    return (ELEMENT_VDW_RADIUS[atom.element] ?? 1.65) * 0.92;
  }
  if (mode === 'backbone') {
    return atom.atomName === 'CA' ? 0.36 : 0.22;
  }
  if (atom.element === 'FE' || atom.element === 'ZN' || atom.element === 'MG') return 0.56;
  if (atom.element === 'S') return 0.42;
  return atom.isHet ? 0.36 : 0.28;
}
