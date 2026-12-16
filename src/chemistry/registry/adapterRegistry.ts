import * as THREE from 'three';
import { getElementBySymbol } from '../elements';
import type {
  AdapterValidationResult,
  ConfigFieldSchema,
  DisplayMode,
  MaterialPreset,
  MoleculeData,
  SceneBuildStats,
} from '../types';

export interface SceneBuildContext {
  isSoftwareGl?: boolean;
  hiddenAtomIds?: Set<number>;
  isolatedAtomIds?: Set<number> | null;
  selectedAtomIds?: number[];
  materialPreset?: MaterialPreset;
  wireframeLinesGroup?: THREE.Group;
}

export interface Model3DAdapter {
  model_id: string;
  name: string;
  version: string;
  configuration_schema: ConfigFieldSchema[];
  validateInput: (config: Record<string, unknown>) => AdapterValidationResult;
  build: (
    group3D: THREE.Group,
    config: Record<string, unknown>,
    ctx?: SceneBuildContext
  ) => SceneBuildStats;
}

function markGeoCached<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.__cached = true;
  return geo;
}

const SHARED_SPHERE_LOD = {
  high: null as THREE.SphereGeometry | null,
  med: null as THREE.SphereGeometry | null,
  low: null as THREE.SphereGeometry | null,
};

const SHARED_CYL_LOD = {
  high: null as THREE.CylinderGeometry | null,
  med: null as THREE.CylinderGeometry | null,
  low: null as THREE.CylinderGeometry | null,
};

function getSharedSphereGeo(tier: 'high' | 'med' | 'low'): THREE.SphereGeometry {
  if (!SHARED_SPHERE_LOD[tier]) {
    const segs: Record<'high' | 'med' | 'low', [number, number]> = {
      high: [24, 18],
      med: [16, 12],
      low: [10, 8],
    };
    const [w, h] = segs[tier];
    SHARED_SPHERE_LOD[tier] = markGeoCached(new THREE.SphereGeometry(1, w, h));
  }
  return SHARED_SPHERE_LOD[tier]!;
}

function getSharedCylGeo(tier: 'high' | 'med' | 'low'): THREE.CylinderGeometry {
  if (!SHARED_CYL_LOD[tier]) {
    const segs: Record<'high' | 'med' | 'low', number> = {
      high: 14,
      med: 10,
      low: 7,
    };
    SHARED_CYL_LOD[tier] = markGeoCached(new THREE.CylinderGeometry(1, 1, 1, segs[tier], 1));
  }
  return SHARED_CYL_LOD[tier]!;
}

function selectLodTier(atomCount: number, isSoftwareGl?: boolean): 'high' | 'med' | 'low' {
  if (isSoftwareGl) return atomCount > 36 ? 'low' : 'med';
  if (atomCount > 90) return 'low';
  if (atomCount > 36) return 'med';
  return 'high';
}

export function disposeObject3DResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.__cached) {
      geometries.add(mesh.geometry);
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if (m && !m.userData?.__cached) materials.add(m);
      });
    } else if (mat && !mat.userData?.__cached) {
      materials.add(mat);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());

  while (root.children.length > 0) {
    root.remove(root.children[0]);
  }
}

const _colorPool = new Map<string, THREE.Color>();
function getPooledColor(hex: string): THREE.Color {
  let c = _colorPool.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    _colorPool.set(hex, c);
  }
  return c;
}

function getMaterialPresetValues(preset: MaterialPreset, transparentMode: boolean) {
  const opacity = transparentMode ? 0.56 : 1.0;
  const depthWrite = !transparentMode;
  if (preset === 'matte-ceramic') {
    return { transparent: transparentMode, opacity, depthWrite, roughness: 0.82, metalness: 0.04 };
  }
  if (preset === 'metallic-crystal') {
    return { transparent: transparentMode, opacity, depthWrite, roughness: 0.22, metalness: 0.62 };
  }
  return { transparent: transparentMode, opacity, depthWrite, roughness: 0.34, metalness: 0.08 };
}

function getMaterialParams(preset: MaterialPreset, transparentMode: boolean, colorHex: string) {
  return {
    color: getPooledColor(colorHex),
    ...getMaterialPresetValues(preset, transparentMode),
  };
}

function countGroupStats(root: THREE.Object3D): SceneBuildStats {
  let objectCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;

  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const inst = obj as THREE.InstancedMesh;
      const count = inst.count;
      objectCount += count;
      const geo = inst.geometry;
      if (geo) {
        const pos = geo.attributes.position;
        if (pos) vertexCount += pos.count * count;
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3) * count;
        } else if (pos) {
          triangleCount += Math.floor(pos.count / 3) * count;
        }
      }
      return;
    }

    if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
      objectCount += 1;
      const geo = (obj as THREE.Mesh).geometry;
      if (geo) {
        const pos = geo.attributes.position;
        if (pos) vertexCount += pos.count;
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (pos) {
          triangleCount += Math.floor(pos.count / 3);
        }
      }
    }
  });

  const warning =
    vertexCount > 240_000
      ? `Cảnh báo hiệu năng: cảnh có ${vertexCount.toLocaleString()} đỉnh vượt ngưỡng khuyến nghị (240.000). Hãy giảm độ mịn hoặc chuyển Wireframe.`
      : objectCount > 1200
        ? `Cảnh báo hiệu năng: ${objectCount} đối tượng 3D đang hiển thị đồng thời.`
        : null;

  return { objectCount, vertexCount, triangleCount, warning };
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _perpAlt = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _instMat = new THREE.Matrix4();
const _instPos = new THREE.Vector3();
const _instQuat = new THREE.Quaternion();
const _instScale = new THREE.Vector3();
const _selColor = new THREE.Color('#06B6D4');

const INSTANCED_ATOM_THRESHOLD = 64;

function computeAtomDisplayRadius(
  element: string,
  displayMode: DisplayMode,
  atomScale: number
): number {
  const el = getElementBySymbol(element);
  if (displayMode === 'space-filling') {
    return el.vdwRadius * atomScale;
  }
  if (displayMode === 'wireframe') {
    return Math.max(0.11, el.covalentRadius * 0.24 * atomScale);
  }
  // ball-and-stick
  return Math.max(0.18, el.covalentRadius * 0.56 * atomScale);
}

/**
 * Updates atom & bond transforms in-place when molecular topology is unchanged
 * (e.g. reaction trajectory playback) with zero Three.js object allocation or rebuild.
 */
export function syncMolecularPositionsInPlace(
  group3D: THREE.Group,
  molecule: MoleculeData,
  config: Record<string, unknown>
): boolean {
  const instAtoms = group3D.getObjectByName('InstancedAtoms') as THREE.InstancedMesh | undefined;
  const atomMap = new Map(molecule.atoms.map((a) => [a.id, a]));

  if (instAtoms && instAtoms.isInstancedMesh) {
    const atomRecords = instAtoms.userData.atomRecords as Array<{ atomId: number; element: string }> | undefined;
    if (!atomRecords || atomRecords.length !== molecule.atoms.length) return false;
    const displayMode = (config.displayMode as DisplayMode) || 'ball-and-stick';
    const atomScale = typeof config.atomScale === 'number' ? config.atomScale : 1.0;
    const bondRadius = typeof config.bondRadius === 'number' ? config.bondRadius : 0.08;
    const showHydrogens = typeof config.showHydrogens === 'boolean' ? config.showHydrogens : true;

    for (let i = 0; i < atomRecords.length; i++) {
      const rec = atomRecords[i];
      const atom = atomMap.get(rec.atomId);
      if (!atom) return false;
      const visible = showHydrogens || atom.element !== 'H';
      const r = visible ? computeAtomDisplayRadius(atom.element, displayMode, atomScale) : 0;
      _instPos.set(atom.x, atom.y, atom.z);
      _instScale.setScalar(r);
      _instMat.compose(_instPos, _instQuat.identity(), _instScale);
      instAtoms.setMatrixAt(i, _instMat);
    }
    instAtoms.instanceMatrix.needsUpdate = true;
    instAtoms.computeBoundingSphere();

    const instBonds = group3D.getObjectByName('InstancedBonds') as THREE.InstancedMesh | undefined;
    if (instBonds && instBonds.isInstancedMesh) {
      const bondMap = new Map(molecule.bonds.map((b) => [b.id, b]));
      const bondInstances = instBonds.userData.bondInstances as Array<{
        bondId: number;
        atomA: number;
        atomB: number;
        orderScale: number;
        offsetMultiplier: number;
        halfSide: 'a' | 'b';
      }> | undefined;
      if (!bondInstances) return false;
      for (let i = 0; i < bondInstances.length; i++) {
        const bi = bondInstances[i];
        const b = bondMap.get(bi.bondId);
        const aA = atomMap.get(bi.atomA);
        const aB = atomMap.get(bi.atomB);
        if (!b || !aA || !aB) return false;
        const vis =
          displayMode !== 'space-filling' &&
          (showHydrogens || (aA.element !== 'H' && aB.element !== 'H'));
        _pA.set(aA.x, aA.y, aA.z);
        _pB.set(aB.x, aB.y, aB.z);
        _dir.subVectors(_pB, _pA);
        const len = _dir.length();
        if (!vis || len < 1e-5) {
          _instScale.set(0, 0, 0);
          _instMat.compose(_instPos.set(0, 0, 0), _instQuat.identity(), _instScale);
          instBonds.setMatrixAt(i, _instMat);
          continue;
        }
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
        if (Math.abs(_dir.dot(_up)) < 0.92) {
          _perp.crossVectors(_dir, _up).normalize();
        } else {
          _perpAlt.set(1, 0, 0);
          _perp.crossVectors(_dir, _perpAlt).normalize();
        }
        const halfLen = len * 0.5;
        const off = bi.offsetMultiplier * bondRadius;
        const cx = (bi.halfSide === 'a' ? _pA.x + _mid.x : _mid.x + _pB.x) * 0.5 + _perp.x * off;
        const cy = (bi.halfSide === 'a' ? _pA.y + _mid.y : _mid.y + _pB.y) * 0.5 + _perp.y * off;
        const cz = (bi.halfSide === 'a' ? _pA.z + _mid.z : _mid.z + _pB.z) * 0.5 + _perp.z * off;
        const rodR = bondRadius * bi.orderScale * (displayMode === 'wireframe' ? 0.38 : 1.0);
        _instPos.set(cx, cy, cz);
        _instScale.set(rodR, halfLen, rodR);
        _instMat.compose(_instPos, _quat, _instScale);
        instBonds.setMatrixAt(i, _instMat);
      }
      instBonds.instanceMatrix.needsUpdate = true;
      instBonds.computeBoundingSphere();
    }
    return true;
  }

  let atomMeshCount = 0;
  for (const child of group3D.children) {
    const ud = child.userData as { kind?: string; atomId?: number };
    if (ud?.kind === 'atom' && typeof ud.atomId === 'number') {
      atomMeshCount++;
      const atom = atomMap.get(ud.atomId);
      if (!atom) return false;
      child.position.set(atom.x, atom.y, atom.z);
      (ud as { atom?: unknown }).atom = atom;
    }
  }
  if (atomMeshCount !== molecule.atoms.length) return false;

  const bondMap = new Map(molecule.bonds.map((b) => [b.id, b]));
  for (const child of group3D.children) {
    const ud = child.userData as {
      kind?: string;
      bondId?: number;
      atomA?: number;
      atomB?: number;
      halfSide?: 'a' | 'b';
      offsetMultiplier?: number;
      bondOrderScale?: number;
      halfLen?: number;
      baseCenterX?: number;
      baseCenterY?: number;
      baseCenterZ?: number;
      perpX?: number;
      perpY?: number;
      perpZ?: number;
    };
    if (ud?.kind !== 'bond' || typeof ud.atomA !== 'number' || typeof ud.atomB !== 'number') continue;
    if (typeof ud.bondId === 'number' && !bondMap.has(ud.bondId)) return false;

    const aA = atomMap.get(ud.atomA);
    const aB = atomMap.get(ud.atomB);
    if (!aA || !aB) return false;

    _pA.set(aA.x, aA.y, aA.z);
    _pB.set(aB.x, aB.y, aB.z);
    _dir.subVectors(_pB, _pA);
    const len = _dir.length();
    if (len < 1e-5) {
      child.visible = false;
      continue;
    }
    _dir.normalize();
    _quat.setFromUnitVectors(_up, _dir);
    _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
    if (Math.abs(_dir.dot(_up)) < 0.92) {
      _perp.crossVectors(_dir, _up).normalize();
    } else {
      _perpAlt.set(1, 0, 0);
      _perp.crossVectors(_dir, _perpAlt).normalize();
    }
    const bondRadius = typeof config.bondRadius === 'number' ? config.bondRadius : 0.08;
    const halfLen = len * 0.5;
    const cx = (ud.halfSide === 'b' ? _mid.x + _pB.x : _pA.x + _mid.x) * 0.5;
    const cy = (ud.halfSide === 'b' ? _mid.y + _pB.y : _pA.y + _mid.y) * 0.5;
    const cz = (ud.halfSide === 'b' ? _mid.z + _pB.z : _pA.z + _mid.z) * 0.5;
    const off = (ud.offsetMultiplier ?? 0) * bondRadius;

    child.position.set(cx + _perp.x * off, cy + _perp.y * off, cz + _perp.z * off);
    child.quaternion.copy(_quat);
    child.scale.set(child.scale.x, halfLen, child.scale.z);
    ud.halfLen = halfLen;
    ud.baseCenterX = cx;
    ud.baseCenterY = cy;
    ud.baseCenterZ = cz;
    ud.perpX = _perp.x;
    ud.perpY = _perp.y;
    ud.perpZ = _perp.z;
  }

  return true;
}

/**
 * Instant in-place display update (mode switches, transparent, showHydrogens, atomScale)
 * without rebuilding geometry or resetting scene state.
 */
export function applyFastMolecularDisplayState(
  group3D: THREE.Group,
  config: Record<string, unknown>,
  ctx?: SceneBuildContext
): SceneBuildStats {
  const displayMode = (config.displayMode as DisplayMode) || 'ball-and-stick';
  const atomScale = typeof config.atomScale === 'number' ? config.atomScale : 1.0;
  const bondRadius = typeof config.bondRadius === 'number' ? config.bondRadius : 0.09;
  const showHydrogens = typeof config.showHydrogens === 'boolean' ? config.showHydrogens : true;
  const transparentMode = typeof config.transparentMode === 'boolean' ? config.transparentMode : false;
  const materialPreset: MaterialPreset = ctx?.materialPreset ?? 'cpk-gloss';
  const hidden = ctx?.hiddenAtomIds ?? new Set<number>();
  const isolated = ctx?.isolatedAtomIds ?? null;
  const selected = new Set<number>(ctx?.selectedAtomIds ?? []);
  const presetVals = getMaterialPresetValues(materialPreset, transparentMode);

  const isAtomVisible = (atomId: number, element: string): boolean => {
    if (!showHydrogens && element === 'H') return false;
    if (hidden.has(atomId)) return false;
    if (isolated && isolated.size > 0 && !isolated.has(atomId)) return false;
    return true;
  };

  // Fast path for InstancedMesh LOD representation
  const instAtoms = group3D.getObjectByName('InstancedAtoms') as THREE.InstancedMesh | undefined;
  if (instAtoms && instAtoms.isInstancedMesh) {
    const atomRecords = instAtoms.userData.atomRecords as Array<{
      atomId: number;
      element: string;
      x: number;
      y: number;
      z: number;
      cpkColor: string;
    }>;
    for (let i = 0; i < atomRecords.length; i++) {
      const rec = atomRecords[i];
      const vis = isAtomVisible(rec.atomId, rec.element);
      const targetR = vis ? computeAtomDisplayRadius(rec.element, displayMode, atomScale) : 0;
      _instPos.set(rec.x, rec.y, rec.z);
      _instScale.setScalar(targetR);
      _instMat.compose(_instPos, _instQuat.identity(), _instScale);
      instAtoms.setMatrixAt(i, _instMat);
      instAtoms.setColorAt(i, selected.has(rec.atomId) ? _selColor : getPooledColor(rec.cpkColor));
    }
    instAtoms.instanceMatrix.needsUpdate = true;
    if (instAtoms.instanceColor) instAtoms.instanceColor.needsUpdate = true;
    instAtoms.computeBoundingSphere();

    const aMat = instAtoms.material as THREE.MeshStandardMaterial;
    aMat.roughness = presetVals.roughness;
    aMat.metalness = presetVals.metalness;
    if (aMat.transparent !== presetVals.transparent) {
      aMat.transparent = presetVals.transparent;
      aMat.needsUpdate = true;
    }
    aMat.opacity = presetVals.opacity;
    aMat.depthWrite = presetVals.depthWrite;
    aMat.wireframe = displayMode === 'wireframe';

    const instBonds = group3D.getObjectByName('InstancedBonds') as THREE.InstancedMesh | undefined;
    if (instBonds && instBonds.isInstancedMesh) {
      instBonds.visible = displayMode !== 'space-filling';
      const bondInstances = instBonds.userData.bondInstances as Array<{
        atomA: number;
        atomB: number;
        elemA: string;
        elemB: string;
        halfLen: number;
        orderScale: number;
        baseCenterX: number;
        baseCenterY: number;
        baseCenterZ: number;
        perpX: number;
        perpY: number;
        perpZ: number;
        offsetMultiplier: number;
        quat: [number, number, number, number];
        cpkColor: string;
      }>;
      if (instBonds.visible) {
        for (let i = 0; i < bondInstances.length; i++) {
          const bi = bondInstances[i];
          const vis = isAtomVisible(bi.atomA, bi.elemA) && isAtomVisible(bi.atomB, bi.elemB);
          if (!vis) {
            _instScale.set(0, 0, 0);
            _instMat.compose(_instPos.set(0, 0, 0), _instQuat.identity(), _instScale);
          } else {
            const targetR = bondRadius * bi.orderScale * (displayMode === 'wireframe' ? 0.38 : 1.0);
            const off = bi.offsetMultiplier * bondRadius;
            _instPos.set(
              bi.baseCenterX + bi.perpX * off,
              bi.baseCenterY + bi.perpY * off,
              bi.baseCenterZ + bi.perpZ * off
            );
            _instQuat.set(bi.quat[0], bi.quat[1], bi.quat[2], bi.quat[3]);
            _instScale.set(targetR, bi.halfLen, targetR);
            _instMat.compose(_instPos, _instQuat, _instScale);
          }
          instBonds.setMatrixAt(i, _instMat);
        }
        instBonds.instanceMatrix.needsUpdate = true;
        instBonds.computeBoundingSphere();
      }
      const bMat = instBonds.material as THREE.MeshStandardMaterial;
      bMat.roughness = presetVals.roughness;
      bMat.metalness = presetVals.metalness;
      if (bMat.transparent !== presetVals.transparent) {
        bMat.transparent = presetVals.transparent;
        bMat.needsUpdate = true;
      }
      bMat.opacity = transparentMode ? 0.52 : 1.0;
      bMat.depthWrite = presetVals.depthWrite;
      bMat.wireframe = displayMode === 'wireframe';
    }

    return countGroupStats(group3D);
  }

  const updatedMaterials = new Set<THREE.Material>();

  group3D.traverse((obj) => {
    const ud = obj.userData as {
      kind?: string;
      atomId?: number;
      element?: string;
      atomA?: number;
      atomB?: number;
      elemA?: string;
      elemB?: string;
      baseBondRadius?: number;
      halfLen?: number;
      bondOrderScale?: number;
      baseCenterX?: number;
      baseCenterY?: number;
      baseCenterZ?: number;
      perpX?: number;
      perpY?: number;
      perpZ?: number;
      offsetMultiplier?: number;
      cpkColor?: string;
      baseMaterial?: THREE.MeshStandardMaterial;
      highlightMaterial?: THREE.MeshStandardMaterial;
    };
    if (!ud?.kind) return;

    if (ud.kind === 'atom' && typeof ud.atomId === 'number' && ud.element) {
      const visible = isAtomVisible(ud.atomId, ud.element);
      obj.visible = visible;
      const targetR = computeAtomDisplayRadius(ud.element, displayMode, atomScale);
      obj.scale.setScalar(targetR);

      const mesh = obj as THREE.Mesh;
      const isSel = selected.has(ud.atomId);
      if (isSel) {
        if (!ud.highlightMaterial) {
          ud.highlightMaterial = new THREE.MeshStandardMaterial({
            color: getPooledColor(ud.cpkColor || '#94A3B8'),
            ...presetVals,
            emissive: _selColor,
            emissiveIntensity: 0.55,
          });
        }
        mesh.material = ud.highlightMaterial;
      } else if (ud.baseMaterial) {
        mesh.material = ud.baseMaterial;
      }

      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && !updatedMaterials.has(mat)) {
        updatedMaterials.add(mat);
        mat.color.copy(getPooledColor(ud.cpkColor || '#94A3B8'));
        mat.roughness = presetVals.roughness;
        mat.metalness = presetVals.metalness;
        if (mat.transparent !== presetVals.transparent) {
          mat.transparent = presetVals.transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = presetVals.opacity;
        mat.depthWrite = presetVals.depthWrite;
        mat.wireframe = displayMode === 'wireframe';
        if (isSel) {
          mat.emissive.copy(_selColor);
          mat.emissiveIntensity = 0.55;
        }
      }
    }

    if (ud.kind === 'bond' && typeof ud.atomA === 'number' && typeof ud.atomB === 'number') {
      const visA = isAtomVisible(ud.atomA, ud.elemA ?? 'C');
      const visB = isAtomVisible(ud.atomB, ud.elemB ?? 'C');
      const showBond = visA && visB && displayMode !== 'space-filling';
      obj.visible = showBond;
      const orderScale = ud.bondOrderScale ?? 1;
      const targetR =
        bondRadius * orderScale * (displayMode === 'wireframe' ? 0.38 : 1.0);
      const halfLen = ud.halfLen ?? obj.scale.y;
      obj.scale.set(targetR, halfLen, targetR);
      if (
        typeof ud.baseCenterX === 'number' &&
        typeof ud.baseCenterY === 'number' &&
        typeof ud.baseCenterZ === 'number' &&
        typeof ud.perpX === 'number' &&
        typeof ud.perpY === 'number' &&
        typeof ud.perpZ === 'number' &&
        typeof ud.offsetMultiplier === 'number'
      ) {
        const off = ud.offsetMultiplier * bondRadius;
        obj.position.set(
          ud.baseCenterX + ud.perpX * off,
          ud.baseCenterY + ud.perpY * off,
          ud.baseCenterZ + ud.perpZ * off
        );
      }

      const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (mat && !updatedMaterials.has(mat)) {
        updatedMaterials.add(mat);
        mat.color.copy(getPooledColor(ud.cpkColor || '#94A3B8'));
        mat.roughness = presetVals.roughness;
        mat.metalness = presetVals.metalness;
        if (mat.transparent !== presetVals.transparent) {
          mat.transparent = presetVals.transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = transparentMode ? 0.52 : 1.0;
        mat.depthWrite = presetVals.depthWrite;
        mat.wireframe = displayMode === 'wireframe';
      }
    }
  });

  return countGroupStats(group3D);
}

export const Molecule3DAdapter: Model3DAdapter = {
  model_id: 'molecule_3d',
  name: 'Phân tử 3D (CPK)',
  version: '1.2.0',
  configuration_schema: [
    {
      id: 'displayMode',
      label: 'Kiểu hiển thị cấu trúc',
      type: 'select',
      defaultValue: 'ball-and-stick',
      options: [
        { value: 'ball-and-stick', label: 'Quả cầu & Que nối (Ball & Stick)' },
        { value: 'space-filling', label: 'Điền đầy không gian (van der Waals)' },
        { value: 'wireframe', label: 'Khung dây (Wireframe)' },
      ],
      description: 'Đổi tức thì giữa mô hình cộng hoá trị, bán kính van der Waals và khung dây.',
      live_update: true,
    },
    {
      id: 'atomScale',
      label: 'Hệ số bán kính nguyên tử',
      type: 'range',
      min: 0.55,
      max: 1.45,
      step: 0.05,
      defaultValue: 1.0,
      unit: '×',
      description: 'Phóng đại hoặc thu nhỏ tỷ lệ bán kính nguyên tử.',
      live_update: true,
    },
    {
      id: 'bondRadius',
      label: 'Độ dày liên kết',
      type: 'range',
      min: 0.04,
      max: 0.16,
      step: 0.01,
      defaultValue: 0.08,
      unit: 'Å',
      description: 'Điều chỉnh đường kính trụ liên kết cộng hoá trị.',
      live_update: true,
    },
    {
      id: 'showHydrogens',
      label: 'Hiển thị nguyên tử Hydro (H)',
      type: 'boolean',
      defaultValue: true,
      description: 'Ẩn hoặc hiện nguyên tử H để quan sát rõ khung cacbon.',
      live_update: true,
    },
    {
      id: 'showLabels',
      label: 'Hiển thị nhãn nguyên tố',
      type: 'boolean',
      defaultValue: false,
      description: 'Hiện ký hiệu nguyên tố và chỉ số ngay trên từng nguyên tử.',
      live_update: true,
    },
    {
      id: 'transparentMode',
      label: 'Chế độ bán trong suốt',
      type: 'boolean',
      defaultValue: false,
      description: 'Làm mờ các quả cầu để quan sát cấu trúc liên kết bên trong.',
      live_update: true,
    },
    {
      id: 'materialPreset',
      label: 'Chất liệu bề mặt',
      type: 'select',
      defaultValue: 'cpk-gloss',
      options: [
        { value: 'cpk-gloss', label: 'CPK Bóng tiêu chuẩn' },
        { value: 'matte-ceramic', label: 'Gốm nhám (Matte)' },
        { value: 'metallic-crystal', label: 'Tinh thể ánh kim' },
      ],
      description: 'Thiết lập độ nhám và độ phản xạ PBR cho nguyên tử và liên kết.',
      live_update: true,
    },
  ],

  validateInput(config: Record<string, unknown>): AdapterValidationResult {
    const errors: string[] = [];
    const mol = config.molecule as MoleculeData | null | undefined;
    if (!mol) {
      return { valid: false, errors: ['Chưa có cấu trúc 3D đã kiểm chứng cho phân tử này.'] };
    }
    if (!Array.isArray(mol.atoms) || mol.atoms.length === 0) {
      errors.push('Danh sách nguyên tử rỗng.');
    }
    for (const a of mol.atoms || []) {
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) {
        errors.push(`Nguyên tử #${a.id} có toạ độ không hợp lệ.`);
        break;
      }
    }
    const atomScale = Number(config.atomScale ?? 1.0);
    if (!Number.isFinite(atomScale) || atomScale < 0.2 || atomScale > 3.0) {
      errors.push('Hệ số bán kính nguyên tử phải nằm trong khoảng 0.2 – 3.0.');
    }
    return { valid: errors.length === 0, errors };
  },

  build(
    group3D: THREE.Group,
    config: Record<string, unknown>,
    ctx?: SceneBuildContext
  ): SceneBuildStats {
    disposeObject3DResources(group3D);

    const mol = config.molecule as MoleculeData | null | undefined;
    if (!mol || !Array.isArray(mol.atoms) || mol.atoms.length === 0) {
      return { objectCount: 0, vertexCount: 0, triangleCount: 0, warning: null };
    }

    const displayMode = (config.displayMode as DisplayMode) || 'ball-and-stick';
    const atomScale = typeof config.atomScale === 'number' ? config.atomScale : 1.0;
    const bondRadius = typeof config.bondRadius === 'number' ? config.bondRadius : 0.08;
    const transparentMode = typeof config.transparentMode === 'boolean' ? config.transparentMode : false;
    const materialPreset: MaterialPreset = ctx?.materialPreset ?? 'cpk-gloss';
    const lodTier = selectLodTier(mol.atoms.length, ctx?.isSoftwareGl);

    // Pooled unit sphere & cylinder geometries reused across molecules
    const unitSphereGeo = getSharedSphereGeo(lodTier);
    const unitCylGeo = getSharedCylGeo(lodTier);
    const atomMap = new Map(mol.atoms.map((a) => [a.id, a]));

    // Adaptive LOD: batch molecules >= INSTANCED_ATOM_THRESHOLD atoms into 2 InstancedMeshes
    if (mol.atoms.length >= INSTANCED_ATOM_THRESHOLD) {
      const presetVals = getMaterialPresetValues(materialPreset, transparentMode);
      const atomMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        ...presetVals,
      });
      const instAtoms = new THREE.InstancedMesh(unitSphereGeo, atomMat, mol.atoms.length);
      instAtoms.name = 'InstancedAtoms';
      instAtoms.layers.enable(1);
      const atomRecords: Array<{
        atomId: number;
        element: string;
        x: number;
        y: number;
        z: number;
        cpkColor: string;
        atom: (typeof mol.atoms)[number];
      }> = [];

      for (let i = 0; i < mol.atoms.length; i++) {
        const atom = mol.atoms[i];
        const el = getElementBySymbol(atom.element);
        atomRecords.push({
          atomId: atom.id,
          element: el.symbol,
          x: atom.x,
          y: atom.y,
          z: atom.z,
          cpkColor: el.cpkColor,
          atom,
        });
      }
      instAtoms.userData = {
        kind: 'instanced-atoms',
        atomRecords,
      };
      group3D.add(instAtoms);

      // Prepare bond instances
      const bondInstances: Array<{
        bondId: number;
        order: 1 | 2 | 3;
        atomA: number;
        atomB: number;
        elemA: string;
        elemB: string;
        halfLen: number;
        orderScale: number;
        baseCenterX: number;
        baseCenterY: number;
        baseCenterZ: number;
        perpX: number;
        perpY: number;
        perpZ: number;
        offsetMultiplier: number;
        halfSide: 'a' | 'b';
        quat: [number, number, number, number];
        cpkColor: string;
      }> = [];

      for (const bond of mol.bonds) {
        const atomA = atomMap.get(bond.a);
        const atomB = atomMap.get(bond.b);
        if (!atomA || !atomB) continue;
        _pA.set(atomA.x, atomA.y, atomA.z);
        _pB.set(atomB.x, atomB.y, atomB.z);
        _dir.subVectors(_pB, _pA);
        const len = _dir.length();
        if (len < 1e-5) continue;
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
        if (Math.abs(_dir.dot(_up)) < 0.92) {
          _perp.crossVectors(_dir, _up).normalize();
        } else {
          _perpAlt.set(1, 0, 0);
          _perp.crossVectors(_dir, _perpAlt).normalize();
        }

        const order = bond.order;
        const orderScale = order === 1 ? 1 : order === 2 ? 0.68 : 0.56;
        const offsetMults =
          order === 1 ? [0] : order === 2 ? [-1.45, 1.45] : [-1.65, 0, 1.65];
        const halfLen = len * 0.5;
        const elA = getElementBySymbol(atomA.element);
        const elB = getElementBySymbol(atomB.element);

        const centerAX = (_pA.x + _mid.x) * 0.5;
        const centerAY = (_pA.y + _mid.y) * 0.5;
        const centerAZ = (_pA.z + _mid.z) * 0.5;
        const centerBX = (_mid.x + _pB.x) * 0.5;
        const centerBY = (_mid.y + _pB.y) * 0.5;
        const centerBZ = (_mid.z + _pB.z) * 0.5;
        const qTuple: [number, number, number, number] = [_quat.x, _quat.y, _quat.z, _quat.w];

        for (const mult of offsetMults) {
          bondInstances.push({
            bondId: bond.id,
            order,
            atomA: bond.a,
            atomB: bond.b,
            elemA: elA.symbol,
            elemB: elB.symbol,
            halfLen,
            orderScale,
            baseCenterX: centerAX,
            baseCenterY: centerAY,
            baseCenterZ: centerAZ,
            perpX: _perp.x,
            perpY: _perp.y,
            perpZ: _perp.z,
            offsetMultiplier: mult,
            halfSide: 'a',
            quat: qTuple,
            cpkColor: elA.cpkColor,
          });
          bondInstances.push({
            bondId: bond.id,
            order,
            atomA: bond.a,
            atomB: bond.b,
            elemA: elA.symbol,
            elemB: elB.symbol,
            halfLen,
            orderScale,
            baseCenterX: centerBX,
            baseCenterY: centerBY,
            baseCenterZ: centerBZ,
            perpX: _perp.x,
            perpY: _perp.y,
            perpZ: _perp.z,
            offsetMultiplier: mult,
            halfSide: 'b',
            quat: qTuple,
            cpkColor: elB.cpkColor,
          });
        }
      }

      if (bondInstances.length > 0) {
        const bondMat = new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          ...presetVals,
          opacity: transparentMode ? 0.52 : 1.0,
        });
        const instBonds = new THREE.InstancedMesh(unitCylGeo, bondMat, bondInstances.length);
        instBonds.name = 'InstancedBonds';
        instBonds.layers.enable(1);
        for (let i = 0; i < bondInstances.length; i++) {
          instBonds.setColorAt(i, getPooledColor(bondInstances[i].cpkColor));
        }
        if (instBonds.instanceColor) instBonds.instanceColor.needsUpdate = true;
        instBonds.userData = {
          kind: 'instanced-bonds',
          bondInstances,
        };
        group3D.add(instBonds);
      }

      return applyFastMolecularDisplayState(
        group3D,
        { ...config, displayMode, atomScale, bondRadius, transparentMode },
        ctx
      );
    }

    const matCache = new Map<string, THREE.MeshStandardMaterial>();

    const getAtomMaterial = (element: string): THREE.MeshStandardMaterial => {
      // Share one material per element symbol to avoid dozens of WebGL shader compiles
      const el = getElementBySymbol(element);
      const key = `atom_${el.symbol}`;
      let mat = matCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial(
          getMaterialParams(materialPreset, transparentMode, el.cpkColor)
        );
        matCache.set(key, mat);
      }
      return mat;
    };

    const getBondHalfMaterial = (element: string): THREE.MeshStandardMaterial => {
      const el = getElementBySymbol(element);
      const key = `bond_${el.symbol}`;
      let mat = matCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial(
          getMaterialParams(materialPreset, transparentMode, el.cpkColor)
        );
        matCache.set(key, mat);
      }
      return mat;
    };

    // Build Atoms
    for (const atom of mol.atoms) {
      const el = getElementBySymbol(atom.element);
      const sharedMat = getAtomMaterial(el.symbol);
      const mesh = new THREE.Mesh(unitSphereGeo, sharedMat);
      mesh.position.set(atom.x, atom.y, atom.z);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.layers.enable(1); // clickable layer
      mesh.userData = {
        kind: 'atom',
        atomId: atom.id,
        element: el.symbol,
        cpkColor: el.cpkColor,
        baseMaterial: sharedMat,
        atom,
      };
      group3D.add(mesh);
    }

    // Build Split Covalent Bonds (Single / Double / Triple)
    for (const bond of mol.bonds) {
      const atomA = atomMap.get(bond.a);
      const atomB = atomMap.get(bond.b);
      if (!atomA || !atomB) continue;

      _pA.set(atomA.x, atomA.y, atomA.z);
      _pB.set(atomB.x, atomB.y, atomB.z);
      _dir.subVectors(_pB, _pA);
      const len = _dir.length();
      if (len < 1e-5) continue;

      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      _mid.addVectors(_pA, _pB).multiplyScalar(0.5);

      // Compute perpendicular axis for double/triple bond parallel spacing
      if (Math.abs(_dir.dot(_up)) < 0.92) {
        _perp.crossVectors(_dir, _up).normalize();
      } else {
        _perpAlt.set(1, 0, 0);
        _perp.crossVectors(_dir, _perpAlt).normalize();
      }

      const order = bond.order;
      const orderScale = order === 1 ? 1 : order === 2 ? 0.68 : 0.56;
      const rodRadius = bondRadius * orderScale;
      const offsetMults =
        order === 1 ? [0] : order === 2 ? [-1.45, 1.45] : [-1.65, 0, 1.65];

      const halfLen = len * 0.5;
      const elA = getElementBySymbol(atomA.element);
      const elB = getElementBySymbol(atomB.element);

      const centerAX = (_pA.x + _mid.x) * 0.5;
      const centerAY = (_pA.y + _mid.y) * 0.5;
      const centerAZ = (_pA.z + _mid.z) * 0.5;

      const centerBX = (_mid.x + _pB.x) * 0.5;
      const centerBY = (_mid.y + _pB.y) * 0.5;
      const centerBZ = (_mid.z + _pB.z) * 0.5;

      for (const mult of offsetMults) {
        const off = mult * bondRadius;
        // Half A -> Mid
        const meshA = new THREE.Mesh(unitCylGeo, getBondHalfMaterial(elA.symbol));
        meshA.position.set(
          centerAX + _perp.x * off,
          centerAY + _perp.y * off,
          centerAZ + _perp.z * off
        );
        meshA.quaternion.copy(_quat);
        meshA.scale.set(rodRadius, halfLen, rodRadius);
        meshA.layers.enable(1);
        meshA.userData = {
          kind: 'bond',
          bondId: bond.id,
          order,
          aromatic: Boolean(bond.aromatic),
          atomA: bond.a,
          atomB: bond.b,
          elemA: elA.symbol,
          elemB: elB.symbol,
          baseBondRadius: rodRadius,
          halfLen,
          bondOrderScale: orderScale,
          baseCenterX: centerAX,
          baseCenterY: centerAY,
          baseCenterZ: centerAZ,
          perpX: _perp.x,
          perpY: _perp.y,
          perpZ: _perp.z,
          offsetMultiplier: mult,
          halfSide: 'a',
          cpkColor: elA.cpkColor,
        };
        group3D.add(meshA);

        // Half Mid -> B
        const meshB = new THREE.Mesh(unitCylGeo, getBondHalfMaterial(elB.symbol));
        meshB.position.set(
          centerBX + _perp.x * off,
          centerBY + _perp.y * off,
          centerBZ + _perp.z * off
        );
        meshB.quaternion.copy(_quat);
        meshB.scale.set(rodRadius, halfLen, rodRadius);
        meshB.layers.enable(1);
        meshB.userData = {
          kind: 'bond',
          bondId: bond.id,
          order,
          aromatic: Boolean(bond.aromatic),
          atomA: bond.a,
          atomB: bond.b,
          elemA: elA.symbol,
          elemB: elB.symbol,
          baseBondRadius: rodRadius,
          halfLen,
          bondOrderScale: orderScale,
          baseCenterX: centerBX,
          baseCenterY: centerBY,
          baseCenterZ: centerBZ,
          perpX: _perp.x,
          perpY: _perp.y,
          perpZ: _perp.z,
          offsetMultiplier: mult,
          halfSide: 'b',
          cpkColor: elB.cpkColor,
        };
        group3D.add(meshB);
      }
    }

    return applyFastMolecularDisplayState(
      group3D,
      { ...config, displayMode, atomScale, bondRadius, transparentMode },
      ctx
    );
  },
};

/**
 * Second schema-driven adapter demonstrating zero UI modifications needed
 * when adding crystal unit-cell visualization alongside molecules.
 */
export const CrystalLatticeAdapter: Model3DAdapter = {
  model_id: 'crystal_unit_cell',
  name: 'Ô mạng Tinh thể Lập phương',
  version: '1.0.0',
  configuration_schema: [
    {
      id: 'latticeType',
      label: 'Kiểu mạng tinh thể',
      type: 'select',
      defaultValue: 'nacl',
      options: [
        { value: 'nacl', label: 'NaCl (Lập phương tâm mặt ion)' },
        { value: 'bcc', label: 'Fe-α (Lập phương tâm khối BCC)' },
        { value: 'fcc', label: 'Cu / Au (Lập phương tâm mặt FCC)' },
      ],
      description: 'Chọn cấu trúc ô mạng tinh thể cơ sở.',
      live_update: true,
    },
    {
      id: 'latticeConstant',
      label: 'Hằng số mạng a',
      type: 'range',
      min: 2.5,
      max: 6.5,
      step: 0.1,
      defaultValue: 4.0,
      unit: 'Å',
      description: 'Độ dài cạnh ô cơ sở theo Ångström.',
      live_update: true,
    },
    {
      id: 'atomScale',
      label: 'Tỷ lệ bán kính nút mạng',
      type: 'range',
      min: 0.5,
      max: 1.5,
      step: 0.05,
      defaultValue: 0.9,
      unit: '×',
      description: 'Phóng đại kích thước ion / nguyên tử nút mạng.',
      live_update: true,
    },
    {
      id: 'transparentMode',
      label: 'Bán trong suốt',
      type: 'boolean',
      defaultValue: false,
      description: 'Quan sát nút tâm khối hoặc các lớp sâu.',
      live_update: true,
    },
  ],
  validateInput(config: Record<string, unknown>): AdapterValidationResult {
    const a = Number(config.latticeConstant ?? 4.0);
    if (!Number.isFinite(a) || a < 1 || a > 15) {
      return { valid: false, errors: ['Hằng số mạng a phải nằm trong khoảng 1 – 15 Å.'] };
    }
    return { valid: true, errors: [] };
  },
  build(
    group3D: THREE.Group,
    config: Record<string, unknown>,
    ctx?: SceneBuildContext
  ): SceneBuildStats {
    disposeObject3DResources(group3D);
    const kind = String(config.latticeType || 'nacl');
    const a = Number(config.latticeConstant ?? 4.0);
    const scale = Number(config.atomScale ?? 0.9);
    const transparentMode = Boolean(config.transparentMode);
    const materialPreset: MaterialPreset = ctx?.materialPreset ?? 'cpk-gloss';
    const half = a / 2;

    const unitSphere = getSharedSphereGeo(ctx?.isSoftwareGl ? 'low' : 'med');
    const nodes: Array<{ x: number; y: number; z: number; elem: string; r: number }> = [];

    if (kind === 'nacl') {
      for (let ix = 0; ix <= 2; ix++) {
        for (let iy = 0; iy <= 2; iy++) {
          for (let iz = 0; iz <= 2; iz++) {
            const parity = (ix + iy + iz) % 2;
            const elem = parity === 0 ? 'Cl' : 'Na';
            nodes.push({
              x: (ix / 2) * a - half,
              y: (iy / 2) * a - half,
              z: (iz / 2) * a - half,
              elem,
              r: (elem === 'Cl' ? 0.55 : 0.38) * scale,
            });
          }
        }
      }
    } else if (kind === 'bcc') {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            nodes.push({ x: sx * half, y: sy * half, z: sz * half, elem: 'Fe', r: 0.45 * scale });
          }
        }
      }
      nodes.push({ x: 0, y: 0, z: 0, elem: 'Fe', r: 0.48 * scale });
    } else {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            nodes.push({ x: sx * half, y: sy * half, z: sz * half, elem: 'Cu', r: 0.45 * scale });
          }
        }
      }
      const faces: Array<[number, number, number]> = [
        [half, 0, 0], [-half, 0, 0],
        [0, half, 0], [0, -half, 0],
        [0, 0, half], [0, 0, -half],
      ];
      for (const [fx, fy, fz] of faces) {
        nodes.push({ x: fx, y: fy, z: fz, elem: 'Cu', r: 0.45 * scale });
      }
    }

    const presetVals = getMaterialPresetValues(materialPreset, transparentMode);
    const latticeMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      ...presetVals,
    });
    const instLattice = new THREE.InstancedMesh(unitSphere, latticeMat, nodes.length);
    instLattice.name = 'InstancedLatticeNodes';
    instLattice.layers.enable(1);
    const atomRecords: Array<{
      atomId: number;
      element: string;
      atom: {
        id: number;
        element: string;
        atomicNumber: number;
        x: number;
        y: number;
        z: number;
        label: string;
      };
    }> = [];

    nodes.forEach((n, idx) => {
      const el = getElementBySymbol(n.elem);
      _instPos.set(n.x, n.y, n.z);
      _instScale.setScalar(n.r);
      _instMat.compose(_instPos, _instQuat.identity(), _instScale);
      instLattice.setMatrixAt(idx, _instMat);
      instLattice.setColorAt(idx, getPooledColor(el.cpkColor));
      atomRecords.push({
        atomId: idx,
        element: el.symbol,
        atom: {
          id: idx,
          element: el.symbol,
          atomicNumber: el.atomicNumber,
          x: n.x,
          y: n.y,
          z: n.z,
          label: `${el.symbol}${idx + 1}`,
        },
      });
    });
    instLattice.instanceMatrix.needsUpdate = true;
    if (instLattice.instanceColor) instLattice.instanceColor.needsUpdate = true;
    instLattice.computeBoundingSphere();
    instLattice.userData = {
      kind: 'instanced-atoms',
      atomRecords,
    };
    group3D.add(instLattice);

    const boxGeo = new THREE.BoxGeometry(a, a, a);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const lineMat = new THREE.LineBasicMaterial({ color: '#22D3EE', transparent: true, opacity: 0.5 });
    group3D.add(new THREE.LineSegments(edges, lineMat));

    return countGroupStats(group3D);
  },
};

export const ADAPTER_REGISTRY: Record<string, Model3DAdapter> = {
  [Molecule3DAdapter.model_id]: Molecule3DAdapter,
  [CrystalLatticeAdapter.model_id]: CrystalLatticeAdapter,
};

export function getModelAdapter(modelType: string): Model3DAdapter {
  return ADAPTER_REGISTRY[modelType] ?? Molecule3DAdapter;
}

export function getRegisteredAdapters(): Model3DAdapter[] {
  return Object.values(ADAPTER_REGISTRY);
}

export function buildDefaultConfigFromAdapter(adapter: Model3DAdapter): Record<string, unknown> {
  const cfg: Record<string, unknown> = {};
  for (const field of adapter.configuration_schema) {
    cfg[field.id] = field.defaultValue;
  }
  return cfg;
}
