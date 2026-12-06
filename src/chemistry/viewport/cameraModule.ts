import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraPresetKind } from '../types';

export interface CameraSnapshot {
  position: [number, number, number];
  target: [number, number, number];
  projection: 'perspective' | 'orthographic';
}

export interface CameraController {
  getActiveCamera: () => THREE.PerspectiveCamera | THREE.OrthographicCamera;
  getProjection: () => 'perspective' | 'orthographic';
  setProjection: (mode: 'perspective' | 'orthographic') => void;
  setPreset: (preset: CameraPresetKind, objectRadius?: number) => void;
  fitToObject: (targetObj: THREE.Object3D | THREE.Object3D[]) => void;
  resetCamera: (targetObj?: THREE.Object3D | THREE.Object3D[]) => void;
  getSnapshot: () => CameraSnapshot;
  restoreSnapshot: (snap: CameraSnapshot) => void;
  resize: (width: number, height: number) => void;
  step: (dt: number) => boolean;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

export function createCameraController(
  domElement: HTMLElement,
  initialWidth: number,
  initialHeight: number,
  initialSnapshot: CameraSnapshot,
  requestRender: () => void,
  onCameraCommit?: (snap: CameraSnapshot) => void
): CameraController {
  let width = Math.max(initialWidth, 100);
  let height = Math.max(initialHeight, 100);
  let aspect = width / height;

  const perspCamera = new THREE.PerspectiveCamera(45, aspect, 0.05, 400);
  const orthoCamera = new THREE.OrthographicCamera(-5 * aspect, 5 * aspect, 5, -5, 0.05, 400);

  let projection: 'perspective' | 'orthographic' = initialSnapshot.projection || 'perspective';
  const activePos = new THREE.Vector3(...initialSnapshot.position);
  const activeTarget = new THREE.Vector3(...initialSnapshot.target);

  perspCamera.position.copy(activePos);
  orthoCamera.position.copy(activePos);

  const controls = new OrbitControls(
    projection === 'orthographic' ? orthoCamera : perspCamera,
    domElement
  );
  controls.target.copy(activeTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.14;
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.95;
  controls.panSpeed = 0.85;
  controls.minDistance = 0.65;
  controls.maxDistance = 140;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };

  let transitionActive = false;
  let userDragging = false;
  const goalPos = new THREE.Vector3();
  const goalTarget = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  const prevTarget = new THREE.Vector3();
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();

  const updateOrthoFrustum = (distance: number) => {
    const halfH = Math.max(0.8, distance * Math.tan(THREE.MathUtils.degToRad(45 * 0.5)));
    const halfW = halfH * aspect;
    orthoCamera.left = -halfW;
    orthoCamera.right = halfW;
    orthoCamera.top = halfH;
    orthoCamera.bottom = -halfH;
    orthoCamera.updateProjectionMatrix();
  };

  updateOrthoFrustum(activePos.distanceTo(activeTarget));
  controls.update();

  const getActiveCamera = () => (projection === 'orthographic' ? orthoCamera : perspCamera);

  const getSnapshot = (): CameraSnapshot => {
    const cam = getActiveCamera();
    return {
      position: [
        Number(cam.position.x.toFixed(4)),
        Number(cam.position.y.toFixed(4)),
        Number(cam.position.z.toFixed(4)),
      ],
      target: [
        Number(controls.target.x.toFixed(4)),
        Number(controls.target.y.toFixed(4)),
        Number(controls.target.z.toFixed(4)),
      ],
      projection,
    };
  };

  const onControlsStart = () => {
    userDragging = true;
    transitionActive = false;
    requestRender();
  };

  const onControlsChange = () => {
    requestRender();
  };

  const onControlsEnd = () => {
    userDragging = false;
    if (onCameraCommit) {
      onCameraCommit(getSnapshot());
    }
    requestRender();
  };

  controls.addEventListener('start', onControlsStart);
  controls.addEventListener('change', onControlsChange);
  controls.addEventListener('end', onControlsEnd);

  const startTransitionTo = (nextPos: THREE.Vector3, nextTarget: THREE.Vector3) => {
    goalPos.copy(nextPos);
    goalTarget.copy(nextTarget);
    transitionActive = true;
    requestRender();
  };

  const computeIdealDistance = (
    targetObj?: THREE.Object3D | THREE.Object3D[]
  ): { center: THREE.Vector3; dist: number } => {
    const list = Array.isArray(targetObj) ? targetObj : targetObj ? [targetObj] : [];
    const nonEmpty = list.filter((o) => o && o.children.length > 0);
    if (nonEmpty.length === 0) {
      return { center: new THREE.Vector3(0, 0, 0), dist: 6.5 };
    }
    box.makeEmpty();
    const tmpBox = new THREE.Box3();
    for (const obj of nonEmpty) {
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) box.union(tmpBox);
    }
    if (box.isEmpty()) {
      return { center: new THREE.Vector3(0, 0, 0), dist: 6.5 };
    }
    box.getBoundingSphere(sphere);
    const radius = Math.max(sphere.radius, 0.8);
    const fovRad = THREE.MathUtils.degToRad(perspCamera.fov);
    const dist = Math.max(2.6, (radius / Math.sin(fovRad * 0.5)) * 1.18);
    return { center: sphere.center.clone(), dist };
  };

  return {
    getActiveCamera,
    getProjection: () => projection,
    setProjection(mode: 'perspective' | 'orthographic') {
      if (mode === projection) return;
      const prevCam = getActiveCamera();
      const dist = prevCam.position.distanceTo(controls.target);

      if (mode === 'orthographic') {
        orthoCamera.position.copy(perspCamera.position);
        orthoCamera.quaternion.copy(perspCamera.quaternion);
        updateOrthoFrustum(dist);
        controls.object = orthoCamera;
      } else {
        perspCamera.position.copy(orthoCamera.position);
        perspCamera.quaternion.copy(orthoCamera.quaternion);
        perspCamera.aspect = aspect;
        perspCamera.updateProjectionMatrix();
        controls.object = perspCamera;
      }
      projection = mode;
      controls.update();
      requestRender();
      if (onCameraCommit) onCameraCommit(getSnapshot());
    },

    setPreset(preset: CameraPresetKind, objectRadius = 3.2) {
      const target = controls.target.clone();
      const currentDist = getActiveCamera().position.distanceTo(target);
      const dist = Math.max(currentDist, objectRadius * 2.1, 3.2);

      const offset = new THREE.Vector3();
      if (preset === 'front') offset.set(0, 0, dist);
      else if (preset === 'top') offset.set(0, dist, 0.001);
      else if (preset === 'side') offset.set(dist, 0, 0);
      else offset.set(dist * 0.65, dist * 0.48, dist * 0.72);

      startTransitionTo(target.clone().add(offset), target);
    },

    fitToObject(targetObj: THREE.Object3D | THREE.Object3D[]) {
      const { center, dist } = computeIdealDistance(targetObj);
      const cam = getActiveCamera();
      const dir = cam.position.clone().sub(controls.target);
      if (dir.lengthSq() < 1e-4) dir.set(0.65, 0.48, 0.72);
      dir.normalize().multiplyScalar(dist);
      startTransitionTo(center.clone().add(dir), center);
    },

    resetCamera(targetObj?: THREE.Object3D | THREE.Object3D[]) {
      const { center, dist } = computeIdealDistance(targetObj);
      const isoDir = new THREE.Vector3(0.65, 0.48, 0.72).normalize().multiplyScalar(dist);
      startTransitionTo(center.clone().add(isoDir), center);
    },

    getSnapshot,

    restoreSnapshot(snap: CameraSnapshot) {
      transitionActive = false;
      if (snap.projection && snap.projection !== projection) {
        projection = snap.projection;
        controls.object = getActiveCamera();
      }
      perspCamera.position.set(...snap.position);
      orthoCamera.position.set(...snap.position);
      controls.target.set(...snap.target);
      if (projection === 'orthographic') {
        updateOrthoFrustum(orthoCamera.position.distanceTo(controls.target));
      }
      controls.update();
      requestRender();
    },

    resize(nextW: number, nextH: number) {
      width = Math.max(nextW, 100);
      height = Math.max(nextH, 100);
      aspect = width / height;
      perspCamera.aspect = aspect;
      perspCamera.updateProjectionMatrix();
      updateOrthoFrustum(orthoCamera.position.distanceTo(controls.target));
      requestRender();
    },

    step(dt: number): boolean {
      const cam = getActiveCamera();
      prevPos.copy(cam.position);
      prevTarget.copy(controls.target);
      let moved = false;

      if (transitionActive) {
        const lambda = 11;
        cam.position.x = THREE.MathUtils.damp(cam.position.x, goalPos.x, lambda, dt);
        cam.position.y = THREE.MathUtils.damp(cam.position.y, goalPos.y, lambda, dt);
        cam.position.z = THREE.MathUtils.damp(cam.position.z, goalPos.z, lambda, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, lambda, dt);

        if (projection === 'orthographic') {
          updateOrthoFrustum(cam.position.distanceTo(controls.target));
        }

        const posErr = cam.position.distanceToSquared(goalPos);
        const tgtErr = controls.target.distanceToSquared(goalTarget);
        if (posErr < 1e-4 && tgtErr < 1e-4) {
          cam.position.copy(goalPos);
          controls.target.copy(goalTarget);
          transitionActive = false;
          if (onCameraCommit) onCameraCommit(getSnapshot());
        } else {
          moved = true;
        }
      }

      controls.update();
      const deltaMoved =
        prevPos.distanceToSquared(cam.position) > 1e-6 ||
        prevTarget.distanceToSquared(controls.target) > 1e-6;
      return moved || userDragging || deltaMoved;
    },

    setEnabled(enabled: boolean) {
      controls.enabled = enabled;
      if (!enabled) {
        userDragging = false;
        transitionActive = false;
      }
    },

    dispose() {
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.removeEventListener('end', onControlsEnd);
      controls.dispose();
    },
  };
}
