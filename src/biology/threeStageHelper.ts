import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export function tagPartHierarchy(
  root: THREE.Object3D,
  partId: string,
  meta?: Record<string, unknown>
) {
  root.traverse((child) => {
    child.userData.partId = partId;
    if (meta) {
      Object.assign(child.userData, meta);
    }
  });
}

export interface StudioStageHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  isSoftwareGl: boolean;
  envTarget: THREE.WebGLRenderTarget | null;
  dispose: () => void;
}

export function createBioStudioStage(
  container: HTMLElement,
  opts: {
    cameraPos?: [number, number, number];
    target?: [number, number, number];
    fov?: number;
    minDistance?: number;
    maxDistance?: number;
  } = {}
): StudioStageHandle | null {
  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const initW = Math.max(container.clientWidth, 320);
  const initH = Math.max(container.clientHeight, 320);
  renderer.setSize(initW, initH, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#040814');
  scene.fog = new THREE.FogExp2('#040814', 0.018);

  let envTarget: THREE.WebGLRenderTarget | null = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.65;
    }
    roomEnv.dispose();
    pmrem.dispose();
  } catch {
    // non-fatal fallback
  }

  const camera = new THREE.PerspectiveCamera(opts.fov ?? 42, initW / initH, 0.1, 140);
  const [cx, cy, cz] = opts.cameraPos ?? [7.4, 4.6, 8.4];
  camera.position.set(cx, cy, cz);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.08;
  controls.minDistance = opts.minDistance ?? 2.4;
  controls.maxDistance = opts.maxDistance ?? 26;
  const [tx, ty, tz] = opts.target ?? [0, 0.4, 0];
  controls.target.set(tx, ty, tz);

  // Calibrated 3-point bio-laboratory lighting rig
  const hemi = new THREE.HemisphereLight('#E2F8F1', '#07101F', 0.9);
  const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.85);
  keyLight.position.set(8, 12, 9);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  const rimLight = new THREE.DirectionalLight('#34D399', 0.85);
  rimLight.position.set(-8, 5, -7);
  const fillCyan = new THREE.DirectionalLight('#22D3EE', 0.55);
  fillCyan.position.set(0, -5, 6);
  scene.add(hemi, keyLight, rimLight, fillCyan);

  // Subtle calibration stage grid
  const grid = new THREE.GridHelper(22, 22, '#065F46', '#0D1C30');
  grid.position.y = -2.25;
  const gridMat = grid.material as THREE.Material;
  gridMat.transparent = true;
  gridMat.opacity = 0.42;
  scene.add(grid);

  const dispose = () => {
    controls.dispose();
    if (envTarget) envTarget.dispose();
    disposeObjectTree(scene);
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return { renderer, scene, camera, controls, isSoftwareGl, envTarget, dispose };
}

export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
) {
  try {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      registerTimer(window.setTimeout(cb, 80));
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        registerTimer(window.setTimeout(poll, 6));
      } else {
        if (sync) gl.deleteSync(sync);
        registerTimer(window.setTimeout(cb, 80));
      }
    };
    registerTimer(window.setTimeout(poll, 6));
  } catch {
    registerTimer(window.setTimeout(cb, 80));
  }
}
