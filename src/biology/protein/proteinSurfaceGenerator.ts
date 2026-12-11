import * as THREE from 'three';
import { ELEMENT_VDW_RADIUS } from './aminoAcidMeta';
import type { ProteinAtom } from './proteinTypes';

/**
 * Generates a smooth Solvent-Excluded / Gaussian Density Molecular Surface
 * from real atomic coordinates using a bounded 3D scalar field + Surface Nets
 * dual-contouring mesh extraction (fast, manifold-friendly, zero external deps).
 */
export function buildMolecularSurfaceGeometry(
  atoms: ProteinAtom[],
  centerOffset: THREE.Vector3,
  atomColors: THREE.Color[],
  visibleMask?: boolean[],
  targetGridRes = 34
): THREE.BufferGeometry {
  const activeAtoms: Array<{ x: number; y: number; z: number; r: number; color: THREE.Color }> = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < atoms.length; i++) {
    if (visibleMask && !visibleMask[i]) continue;
    const a = atoms[i];
    if (a.isHet && a.resName3 === 'HOH') continue;
    const x = a.x - centerOffset.x;
    const y = a.y - centerOffset.y;
    const z = a.z - centerOffset.z;
    const r = (ELEMENT_VDW_RADIUS[a.element] ?? 1.7) + 1.1; // + probe padding
    activeAtoms.push({ x, y, z, r, color: atomColors[i] ?? new THREE.Color('#34D399') });
    if (x - r < minX) minX = x - r;
    if (y - r < minY) minY = y - r;
    if (z - r < minZ) minZ = z - r;
    if (x + r > maxX) maxX = x + r;
    if (y + r > maxY) maxY = y + r;
    if (z + r > maxZ) maxZ = z + r;
  }

  if (activeAtoms.length === 0) {
    return new THREE.BufferGeometry();
  }

  // Adaptive grid step bounded for fast interactive generation (< 50 ms)
  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const spanZ = Math.max(4, maxZ - minZ);
  const maxSpan = Math.max(spanX, spanY, spanZ);
  const step = Math.max(1.35, maxSpan / targetGridRes);
  const pad = step * 2.2;

  const ox = minX - pad;
  const oy = minY - pad;
  const oz = minZ - pad;
  const nx = Math.min(44, Math.max(10, Math.ceil((spanX + pad * 2) / step) + 1));
  const ny = Math.min(44, Math.max(10, Math.ceil((spanY + pad * 2) / step) + 1));
  const nz = Math.min(44, Math.max(10, Math.ceil((spanZ + pad * 2) / step) + 1));

  const field = new Float32Array(nx * ny * nz);
  const colorR = new Float32Array(nx * ny * nz);
  const colorG = new Float32Array(nx * ny * nz);
  const colorB = new Float32Array(nx * ny * nz);

  const idx3 = (ix: number, iy: number, iz: number) => (iz * ny + iy) * nx + ix;

  // Splat smooth Gaussian atomic blobs onto grid
  for (let ai = 0; ai < activeAtoms.length; ai++) {
    const at = activeAtoms[ai];
    const infl = at.r * 1.45;
    const x0 = Math.max(0, Math.floor((at.x - infl - ox) / step));
    const x1 = Math.min(nx - 1, Math.ceil((at.x + infl - ox) / step));
    const y0 = Math.max(0, Math.floor((at.y - infl - oy) / step));
    const y1 = Math.min(ny - 1, Math.ceil((at.y + infl - oy) / step));
    const z0 = Math.max(0, Math.floor((at.z - infl - oz) / step));
    const z1 = Math.min(nz - 1, Math.ceil((at.z + infl - oz) / step));
    const invR2 = 1 / (at.r * at.r);

    for (let iz = z0; iz <= z1; iz++) {
      const gz = oz + iz * step;
      const dz = gz - at.z;
      const dz2 = dz * dz;
      for (let iy = y0; iy <= y1; iy++) {
        const gy = oy + iy * step;
        const dy = gy - at.y;
        const dyz2 = dz2 + dy * dy;
        for (let ix = x0; ix <= x1; ix++) {
          const gx = ox + ix * step;
          const dx = gx - at.x;
          const d2 = dyz2 + dx * dx;
          const w = Math.exp(-1.55 * d2 * invR2);
          if (w > 0.02) {
            const p = idx3(ix, iy, iz);
            field[p] += w;
            colorR[p] += at.color.r * w;
            colorG[p] += at.color.g * w;
            colorB[p] += at.color.b * w;
          }
        }
      }
    }
  }

  const isoLevel = 0.62;
  const cellVertIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cubeCorners = [
    [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
    [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
  ];
  const cubeEdges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const cIdx = (ix: number, iy: number, iz: number) => (iz * (ny - 1) + iy) * (nx - 1) + ix;

  // Surface Nets vertex placement inside sign-changing cells
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        let mask = 0;
        const vals = new Array<number>(8);
        for (let c = 0; c < 8; c++) {
          const cc = cubeCorners[c];
          const v = field[idx3(ix + cc[0], iy + cc[1], iz + cc[2])];
          vals[c] = v;
          if (v >= isoLevel) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0, sy = 0, sz = 0, hits = 0;
        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = cubeEdges[e];
          const va = vals[a];
          const vb = vals[b];
          if ((va >= isoLevel) === (vb >= isoLevel)) continue;
          const t = (isoLevel - va) / (vb - va || 1e-6);
          const ca = cubeCorners[a];
          const cb = cubeCorners[b];
          sx += ca[0] + t * (cb[0] - ca[0]);
          sy += ca[1] + t * (cb[1] - ca[1]);
          sz += ca[2] + t * (cb[2] - ca[2]);
          hits++;
        }
        for (let c = 0; c < 8; c++) {
          const cc = cubeCorners[c];
          const p = idx3(ix + cc[0], iy + cc[1], iz + cc[2]);
          const f = field[p];
          if (f > 0.05) {
            sr += colorR[p];
            sg += colorG[p];
            sb += colorB[p];
            sw += f;
          }
        }
        if (hits === 0) continue;
        const vId = positions.length / 3;
        cellVertIndex[cIdx(ix, iy, iz)] = vId;
        positions.push(
          ox + (ix + sx / hits) * step,
          oy + (iy + sy / hits) * step,
          oz + (iz + sz / hits) * step
        );
        const invW = sw > 0 ? 1 / sw : 1;
        colors.push(
          Math.min(1, sr * invW),
          Math.min(1, sg * invW),
          Math.min(1, sb * invW)
        );
      }
    }
  }

  // Emit quads for each grid edge crossing the isosurface
  for (let iz = 1; iz < nz - 1; iz++) {
    for (let iy = 1; iy < ny - 1; iy++) {
      for (let ix = 1; ix < nx - 1; ix++) {
        const v0 = field[idx3(ix, iy, iz)];
        const in0 = v0 >= isoLevel;

        // X-edge
        if (ix + 1 < nx && (field[idx3(ix + 1, iy, iz)] >= isoLevel) !== in0) {
          const a = cellVertIndex[cIdx(ix, iy - 1, iz - 1)];
          const b = cellVertIndex[cIdx(ix, iy, iz - 1)];
          const c = cellVertIndex[cIdx(ix, iy, iz)];
          const d = cellVertIndex[cIdx(ix, iy - 1, iz)];
          if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
            if (in0) indices.push(a, b, c, a, c, d);
            else indices.push(a, c, b, a, d, c);
          }
        }
        // Y-edge
        if (iy + 1 < ny && (field[idx3(ix, iy + 1, iz)] >= isoLevel) !== in0) {
          const a = cellVertIndex[cIdx(ix - 1, iy, iz - 1)];
          const b = cellVertIndex[cIdx(ix - 1, iy, iz)];
          const c = cellVertIndex[cIdx(ix, iy, iz)];
          const d = cellVertIndex[cIdx(ix, iy, iz - 1)];
          if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
            if (in0) indices.push(a, b, c, a, c, d);
            else indices.push(a, c, b, a, d, c);
          }
        }
        // Z-edge
        if (iz + 1 < nz && (field[idx3(ix, iy, iz + 1)] >= isoLevel) !== in0) {
          const a = cellVertIndex[cIdx(ix - 1, iy - 1, iz)];
          const b = cellVertIndex[cIdx(ix, iy - 1, iz)];
          const c = cellVertIndex[cIdx(ix, iy, iz)];
          const d = cellVertIndex[cIdx(ix - 1, iy, iz)];
          if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
            if (in0) indices.push(a, b, c, a, c, d);
            else indices.push(a, c, b, a, d, c);
          }
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
