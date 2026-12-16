import * as THREE from 'three';
import { computeSnapThreshold } from '../builderEngine';
import type { AtomRecord, BondRecord, InteractionToolMode } from '../types';

export interface RaycastSelectionPayload {
  kind: 'atom' | 'bond' | 'empty';
  atomId?: number;
  bondId?: number;
  atomA?: number;
  atomB?: number;
  order?: 1 | 2 | 3;
}

export interface DragSnapPreview {
  sourceAtomId: number;
  targetAtomId: number;
  targetLabel: string;
  distance: number;
}

export interface InteractionCallbacks {
  onSelect: (payload: RaycastSelectionPayload) => void;
  setOrbitEnabled: (enabled: boolean) => void;
  requestRender: () => void;
  onAtomDragCommit?: (
    atomId: number,
    position: [number, number, number],
    snapTargetAtomId: number | null
  ) => void;
  onSnapPreviewChange?: (snap: DragSnapPreview | null) => void;
}

export interface InteractionController {
  setInteractionConfig: (cfg: {
    toolMode: InteractionToolMode;
    autoBondOnDrag: boolean;
    bonds: BondRecord[];
  }) => void;
  updateMeasurementOverlays: (
    measureAtomIds: number[],
    atomsById: Map<number, AtomRecord>,
    mode: InteractionToolMode
  ) => void;
  dispose: () => void;
}

const _up = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _perpAlt = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _planeNormal = new THREE.Vector3();
const _hitPoint = new THREE.Vector3();

function bondPairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function createInteractionController(
  domElement: HTMLElement,
  getActiveCamera: () => THREE.Camera,
  modelGroup: THREE.Group,
  measureOverlayGroup: THREE.Group,
  callbacks: InteractionCallbacks
): InteractionController {
  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);

  const ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane();

  let currentToolMode: InteractionToolMode = 'select';
  let autoBondOnDrag = true;
  let bondedPairKeys = new Set<string>();

  let downX = 0;
  let downY = 0;
  let downTime = 0;

  let draggingAtomMesh: THREE.Mesh | null = null;
  let draggingAtomId: number | null = null;
  let draggingAtomElement = 'C';
  let dragPointerId: number | null = null;
  let dragMoved = false;
  let lastSnapTargetId: number | null = null;
  let snapOverlayGroup: THREE.Group | null = null;

  const setNdcFromEvent = (e: PointerEvent): boolean => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  };

  const clearSnapOverlay = () => {
    if (snapOverlayGroup) {
      modelGroup.parent?.remove(snapOverlayGroup);
      snapOverlayGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh | THREE.Line;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      snapOverlayGroup = null;
    }
    if (lastSnapTargetId !== null) {
      lastSnapTargetId = null;
      callbacks.onSnapPreviewChange?.(null);
    }
  };

  const updateSnapPreviewVisual = (
    sourcePos: THREE.Vector3,
    targetMesh: THREE.Mesh | null,
    distance: number
  ) => {
    if (!targetMesh) {
      clearSnapOverlay();
      return;
    }
    const targetId = targetMesh.userData.atomId as number;
    const targetElem = (targetMesh.userData.element as string) || 'C';
    const targetPos = targetMesh.position;

    if (!snapOverlayGroup) {
      snapOverlayGroup = new THREE.Group();
      const ringGeo = new THREE.SphereGeometry(0.18, 14, 14);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#10B981',
        transparent: true,
        opacity: 0.65,
        wireframe: true,
        depthTest: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.name = 'snapRing';
      ring.renderOrder = 11;
      snapOverlayGroup.add(ring);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        sourcePos.clone(),
        targetPos.clone(),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: '#34D399',
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.name = 'snapLine';
      line.renderOrder = 10;
      snapOverlayGroup.add(line);

      modelGroup.parent?.add(snapOverlayGroup);
    }

    const ring = snapOverlayGroup.getObjectByName('snapRing') as THREE.Mesh | undefined;
    if (ring) {
      ring.position.copy(targetPos);
    }
    const line = snapOverlayGroup.getObjectByName('snapLine') as THREE.Line | undefined;
    if (line) {
      const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, sourcePos.x, sourcePos.y, sourcePos.z);
      posAttr.setXYZ(1, targetPos.x, targetPos.y, targetPos.z);
      posAttr.needsUpdate = true;
    }

    if (lastSnapTargetId !== targetId) {
      lastSnapTargetId = targetId;
      callbacks.onSnapPreviewChange?.({
        sourceAtomId: draggingAtomId!,
        targetAtomId: targetId,
        targetLabel: `${targetElem}${targetId + 1}`,
        distance: Number(distance.toFixed(2)),
      });
    }
  };

  /**
   * Stretch & orient attached bond half cylinders in-place inside Three.js
   * so dragging a bonded atom stays smooth at 60fps without React rebuilds.
   */
  const syncConnectedBondMeshesInPlace = (movedAtomId: number, movedPos: THREE.Vector3) => {
    const atomMeshById = new Map<number, THREE.Mesh>();
    for (const child of modelGroup.children) {
      if (child.userData?.kind === 'atom' && typeof child.userData.atomId === 'number') {
        atomMeshById.set(child.userData.atomId as number, child as THREE.Mesh);
      }
    }

    for (const child of modelGroup.children) {
      const ud = child.userData as {
        kind?: string;
        atomA?: number;
        atomB?: number;
        halfSide?: 'a' | 'b';
        offsetMultiplier?: number;
        bondOrderScale?: number;
        baseBondRadius?: number;
        halfLen?: number;
        baseCenterX?: number;
        baseCenterY?: number;
        baseCenterZ?: number;
        perpX?: number;
        perpY?: number;
        perpZ?: number;
      };
      if (ud?.kind !== 'bond') continue;
      if (ud.atomA !== movedAtomId && ud.atomB !== movedAtomId) continue;

      const meshA = typeof ud.atomA === 'number' ? atomMeshById.get(ud.atomA) : undefined;
      const meshB = typeof ud.atomB === 'number' ? atomMeshById.get(ud.atomB) : undefined;
      if (!meshA || !meshB) continue;

      if (ud.atomA === movedAtomId) _pA.copy(movedPos);
      else _pA.copy(meshA.position);

      if (ud.atomB === movedAtomId) _pB.copy(movedPos);
      else _pB.copy(meshB.position);

      _dir.subVectors(_pB, _pA);
      const len = _dir.length();
      if (len < 1e-4) continue;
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
      const side = ud.halfSide === 'b' ? 'b' : 'a';
      const cx = side === 'a' ? (_pA.x + _mid.x) * 0.5 : (_mid.x + _pB.x) * 0.5;
      const cy = side === 'a' ? (_pA.y + _mid.y) * 0.5 : (_mid.y + _pB.y) * 0.5;
      const cz = side === 'a' ? (_pA.z + _mid.z) * 0.5 : (_mid.z + _pB.z) * 0.5;

      const bondOrderScale = ud.bondOrderScale ?? 1;
      const baseRadius = (ud.baseBondRadius ?? 0.08) / Math.max(bondOrderScale, 0.2);
      const off = (ud.offsetMultiplier ?? 0) * baseRadius;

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
  };

  const findNearestSnapTarget = (
    sourceId: number,
    sourceElem: string,
    sourcePos: THREE.Vector3
  ): { mesh: THREE.Mesh; distance: number } | null => {
    if (!autoBondOnDrag) return null;
    let bestMesh: THREE.Mesh | null = null;
    let bestDist = Infinity;

    for (const child of modelGroup.children) {
      if (!child.visible || child.userData?.kind !== 'atom') continue;
      const candId = child.userData.atomId as number;
      if (candId === sourceId) continue;
      if (bondedPairKeys.has(bondPairKey(sourceId, candId))) continue;

      const candElem = (child.userData.element as string) || 'C';
      const threshold = computeSnapThreshold(sourceElem, candElem);
      const d = sourcePos.distanceTo(child.position);
      if (d <= threshold && d < bestDist) {
        bestDist = d;
        bestMesh = child as THREE.Mesh;
      }
    }
    return bestMesh ? { mesh: bestMesh, distance: bestDist } : null;
  };

  const finishDrag = (commit: boolean) => {
    const atomMesh = draggingAtomMesh;
    const atomId = draggingAtomId;
    const snapTarget = lastSnapTargetId;
    const wasMoved = dragMoved;

    if (dragPointerId !== null) {
      try {
        if (domElement.hasPointerCapture?.(dragPointerId)) {
          domElement.releasePointerCapture(dragPointerId);
        }
      } catch {
        // ignore release error
      }
    }

    draggingAtomMesh = null;
    draggingAtomId = null;
    dragPointerId = null;
    dragMoved = false;
    domElement.style.cursor = currentToolMode === 'drag' ? 'grab' : '';
    callbacks.setOrbitEnabled(true);
    clearSnapOverlay();
    callbacks.requestRender();

    if (commit && atomMesh && atomId !== null) {
      if (wasMoved || snapTarget !== null) {
        callbacks.onAtomDragCommit?.(
          atomId,
          [
            Number(atomMesh.position.x.toFixed(4)),
            Number(atomMesh.position.y.toFixed(4)),
            Number(atomMesh.position.z.toFixed(4)),
          ],
          snapTarget
        );
      } else {
        callbacks.onSelect({ kind: 'atom', atomId });
      }
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();

    if (currentToolMode !== 'drag' || e.button !== 0) return;
    if (!setNdcFromEvent(e)) return;

    const cam = getActiveCamera();
    raycaster.setFromCamera(ndc, cam);
    const hits = raycaster.intersectObjects(modelGroup.children, true);
    const visibleHit = hits.find((h) => h.object.visible && h.object.userData?.kind === 'atom');

    if (!visibleHit) {
      // Empty space -> let OrbitControls rotate/pan normally
      return;
    }

    const mesh = visibleHit.object as THREE.Mesh;
    const atomId = mesh.userData.atomId as number;
    draggingAtomMesh = mesh;
    draggingAtomId = atomId;
    draggingAtomElement = (mesh.userData.element as string) || 'C';
    dragPointerId = e.pointerId;
    dragMoved = false;

    cam.getWorldDirection(_planeNormal).negate();
    dragPlane.setFromNormalAndCoplanarPoint(_planeNormal, mesh.position);

    callbacks.setOrbitEnabled(false);
    domElement.style.cursor = 'grabbing';
    try {
      domElement.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore pointer capture issues
    }
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!draggingAtomMesh || draggingAtomId === null) return;
    if (!setNdcFromEvent(e)) return;

    const cam = getActiveCamera();
    raycaster.setFromCamera(ndc, cam);
    if (!raycaster.ray.intersectPlane(dragPlane, _hitPoint)) return;

    // Clamp drag bounds cleanly within [-35, 35] Å
    _hitPoint.x = Math.max(-35, Math.min(35, _hitPoint.x));
    _hitPoint.y = Math.max(-35, Math.min(35, _hitPoint.y));
    _hitPoint.z = Math.max(-35, Math.min(35, _hitPoint.z));

    if (draggingAtomMesh.position.distanceToSquared(_hitPoint) > 1e-4) {
      dragMoved = true;
    }

    draggingAtomMesh.position.copy(_hitPoint);
    syncConnectedBondMeshesInPlace(draggingAtomId, _hitPoint);

    const snap = findNearestSnapTarget(draggingAtomId, draggingAtomElement, _hitPoint);
    updateSnapPreviewVisual(_hitPoint, snap?.mesh ?? null, snap?.distance ?? 0);
    callbacks.requestRender();
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (draggingAtomMesh) {
      finishDrag(true);
      return;
    }

    const dx = e.clientX - downX;
    const dy = e.clientY - downY;
    const elapsed = performance.now() - downTime;
    // Distinguish genuine click/tap from camera orbit drag
    if (Math.hypot(dx, dy) > 5 || elapsed > 500) return;

    if (!setNdcFromEvent(e)) return;
    raycaster.setFromCamera(ndc, getActiveCamera());
    const hits = raycaster.intersectObjects(modelGroup.children, true);
    const visibleHit = hits.find((h) => h.object.visible);

    if (!visibleHit) {
      callbacks.onSelect({ kind: 'empty' });
      return;
    }

    const ud = visibleHit.object.userData as {
      kind?: string;
      atomId?: number;
      bondId?: number;
      atomA?: number;
      atomB?: number;
      order?: 1 | 2 | 3;
      atomRecords?: Array<{ atomId: number }>;
      bondInstances?: Array<{ bondId: number; atomA: number; atomB: number; order: 1 | 2 | 3 }>;
    };

    if (
      ud.kind === 'instanced-atoms' &&
      typeof visibleHit.instanceId === 'number' &&
      ud.atomRecords?.[visibleHit.instanceId]
    ) {
      callbacks.onSelect({ kind: 'atom', atomId: ud.atomRecords[visibleHit.instanceId].atomId });
    } else if (
      ud.kind === 'instanced-bonds' &&
      typeof visibleHit.instanceId === 'number' &&
      ud.bondInstances?.[visibleHit.instanceId]
    ) {
      const bi = ud.bondInstances[visibleHit.instanceId];
      callbacks.onSelect({
        kind: 'bond',
        bondId: bi.bondId,
        atomA: bi.atomA,
        atomB: bi.atomB,
        order: bi.order,
      });
    } else if (ud.kind === 'atom' && typeof ud.atomId === 'number') {
      callbacks.onSelect({ kind: 'atom', atomId: ud.atomId });
    } else if (ud.kind === 'bond' && typeof ud.bondId === 'number') {
      callbacks.onSelect({
        kind: 'bond',
        bondId: ud.bondId,
        atomA: ud.atomA,
        atomB: ud.atomB,
        order: ud.order,
      });
    } else {
      callbacks.onSelect({ kind: 'empty' });
    }
  };

  const handlePointerCancel = () => {
    if (draggingAtomMesh) {
      finishDrag(false);
    }
  };

  domElement.addEventListener('pointerdown', handlePointerDown);
  domElement.addEventListener('pointermove', handlePointerMove);
  domElement.addEventListener('pointerup', handlePointerUp);
  domElement.addEventListener('pointercancel', handlePointerCancel);

  const clearMeasureGroup = () => {
    while (measureOverlayGroup.children.length > 0) {
      const child = measureOverlayGroup.children[0] as THREE.Mesh | THREE.Line;
      measureOverlayGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      const mat = child.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }
  };

  return {
    setInteractionConfig(cfg) {
      currentToolMode = cfg.toolMode;
      autoBondOnDrag = cfg.autoBondOnDrag;
      bondedPairKeys = new Set(cfg.bonds.map((b) => bondPairKey(b.a, b.b)));
      domElement.style.cursor = cfg.toolMode === 'drag' ? 'grab' : '';
    },

    updateMeasurementOverlays(
      measureAtomIds: number[],
      atomsById: Map<number, AtomRecord>,
      mode: InteractionToolMode
    ) {
      clearMeasureGroup();
      if (measureAtomIds.length === 0) return;

      const pts: THREE.Vector3[] = [];
      for (const id of measureAtomIds) {
        const atom = atomsById.get(id);
        if (atom) pts.push(new THREE.Vector3(atom.x, atom.y, atom.z));
      }
      if (pts.length === 0) return;

      const ringGeo = new THREE.SphereGeometry(0.14, 16, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: mode === 'angle' ? '#F59E0B' : mode === 'bond' ? '#10B981' : '#06B6D4',
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      });

      for (const p of pts) {
        const dot = new THREE.Mesh(ringGeo, ringMat);
        dot.position.copy(p);
        dot.renderOrder = 10;
        measureOverlayGroup.add(dot);
      }

      if (pts.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: mode === 'angle' ? '#FBBF24' : mode === 'bond' ? '#34D399' : '#22D3EE',
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.renderOrder = 9;
        measureOverlayGroup.add(line);
      }
    },

    dispose() {
      finishDrag(false);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointermove', handlePointerMove);
      domElement.removeEventListener('pointerup', handlePointerUp);
      domElement.removeEventListener('pointercancel', handlePointerCancel);
      clearMeasureGroup();
      clearSnapOverlay();
    },
  };
}
