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

export function disposeObject3DResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());

  while (root.children.length > 0) {
    root.remove(root.children[0]);
  }
}

function getMaterialParams(preset: MaterialPreset, transparentMode: boolean, colorHex: string) {
  const base = {
    color: new THREE.Color(colorHex),
    transparent: transparentMode,
    opacity: transparentMode ? 0.56 : 1.0,
    depthWrite: !transparentMode,
  };
  if (preset === 'matte-ceramic') {
    return { ...base, roughness: 0.82, metalness: 0.04 };
  }
  if (preset === 'metallic-crystal') {
    return { ...base, roughness: 0.22, metalness: 0.62 };
  }
  // cpk-gloss default
  return { ...base, roughness: 0.34, metalness: 0.08 };
}

function countGroupStats(root: THREE.Object3D): SceneBuildStats {
  let objectCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;

  root.traverse((obj) => {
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
    vertexCount > 160_000
      ? `Cảnh báo hiệu năng: cảnh có ${vertexCount.toLocaleString()} đỉnh vượt ngưỡng khuyến nghị (160.000). Hãy giảm độ mịn hoặc chuyển Wireframe.`
      : objectCount > 900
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

  const isAtomVisible = (atomId: number, element: string): boolean => {
    if (!showHydrogens && element === 'H') return false;
    if (hidden.has(atomId)) return false;
    if (isolated && isolated.size > 0 && !isolated.has(atomId)) return false;
    return true;
  };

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
          const presetCfg = getMaterialParams(materialPreset, transparentMode, ud.cpkColor || '#94A3B8');
          ud.highlightMaterial = new THREE.MeshStandardMaterial({
            ...presetCfg,
            emissive: new THREE.Color('#06B6D4'),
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
        const presetCfg = getMaterialParams(materialPreset, transparentMode, ud.cpkColor || '#94A3B8');
        mat.color.copy(presetCfg.color);
        mat.roughness = presetCfg.roughness;
        mat.metalness = presetCfg.metalness;
        const nextTrans = Boolean(transparentMode);
        if (mat.transparent !== nextTrans) {
          mat.transparent = nextTrans;
          mat.needsUpdate = true;
        }
        mat.opacity = nextTrans ? 0.56 : 1.0;
        mat.depthWrite = !nextTrans;
        mat.wireframe = displayMode === 'wireframe';
        if (isSel) {
          mat.emissive.set('#06B6D4');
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
        const presetCfg = getMaterialParams(materialPreset, transparentMode, ud.cpkColor || '#94A3B8');
        mat.color.copy(presetCfg.color);
        mat.roughness = presetCfg.roughness;
        mat.metalness = presetCfg.metalness;
        const nextTrans = Boolean(transparentMode);
        if (mat.transparent !== nextTrans) {
          mat.transparent = nextTrans;
          mat.needsUpdate = true;
        }
        mat.opacity = nextTrans ? 0.52 : 1.0;
        mat.depthWrite = !nextTrans;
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
    const wSegs = mol.atoms.length > 40 ? 16 : 24;
    const hSegs = mol.atoms.length > 40 ? 12 : 18;
    const cylSegs = mol.atoms.length > 40 ? 10 : 14;

    // Unit sphere & cylinder shared across atoms and bonds for low triangle overhead
    const unitSphereGeo = new THREE.SphereGeometry(1, wSegs, hSegs);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, cylSegs, 1);

    const atomMap = new Map(mol.atoms.map((a) => [a.id, a]));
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

    const unitSphere = new THREE.SphereGeometry(1, 18, 14);
    const latticeMatCache = new Map<string, THREE.MeshStandardMaterial>();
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

    nodes.forEach((n, idx) => {
      const el = getElementBySymbol(n.elem);
      let mat = latticeMatCache.get(el.symbol);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial(
          getMaterialParams(materialPreset, transparentMode, el.cpkColor)
        );
        latticeMatCache.set(el.symbol, mat);
      }
      const mesh = new THREE.Mesh(unitSphere, mat);
      mesh.position.set(n.x, n.y, n.z);
      mesh.scale.setScalar(n.r);
      mesh.layers.enable(1);
      mesh.userData = {
        kind: 'atom',
        atomId: idx,
        element: el.symbol,
        cpkColor: el.cpkColor,
        atom: {
          id: idx,
          element: el.symbol,
          atomicNumber: el.atomicNumber,
          x: n.x,
          y: n.y,
          z: n.z,
          label: `${el.symbol}${idx + 1}`,
        },
      };
      group3D.add(mesh);
    });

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
