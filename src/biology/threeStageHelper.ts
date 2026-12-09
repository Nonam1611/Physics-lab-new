import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createStagePlinthTexture } from './bioProceduralTextures';

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

function disposeTexIfNotCached(tex: THREE.Texture | null | undefined) {
  if (tex && !tex.userData?.__cached) {
    tex.dispose();
  }
}

function disposeMaterial(mat: THREE.Material) {
  if (mat.userData?.__cached) return;
  const std = mat as THREE.MeshStandardMaterial;
  disposeTexIfNotCached(std.map);
  disposeTexIfNotCached(std.bumpMap);
  disposeTexIfNotCached(std.normalMap);
  disposeTexIfNotCached(std.roughnessMap);
  disposeTexIfNotCached(std.metalnessMap);
  disposeTexIfNotCached(std.emissiveMap);
  disposeTexIfNotCached(std.alphaMap);
  mat.dispose();
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.__cached) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => disposeMaterial(m));
      } else {
        disposeMaterial(mesh.material);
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

export type BioPbrPreset =
  | 'lipid_bilayer'
  | 'peptidoglycan'
  | 'protein_enzyme'
  | 'nucleic_acid'
  | 'capsule_gel'
  | 'storage_granule'
  | 'structural_metal';

export function createBioPbrMaterial(
  preset: BioPbrPreset,
  params: THREE.MeshPhysicalMaterialParameters & {
    cutaway?: boolean;
    clipPlanes?: THREE.Plane[];
    isSoftwareGl?: boolean;
  }
): THREE.MeshStandardMaterial {
  const { cutaway, clipPlanes, isSoftwareGl, ...rest } = params;

  const defaults: Record<
    BioPbrPreset,
    { roughness: number; metalness: number; clearcoat: number; clearcoatRoughness: number; envMapIntensity: number }
  > = {
    lipid_bilayer: { roughness: 0.42, metalness: 0.08, clearcoat: 0.28, clearcoatRoughness: 0.3, envMapIntensity: 1.05 },
    peptidoglycan: { roughness: 0.54, metalness: 0.18, clearcoat: 0.08, clearcoatRoughness: 0.45, envMapIntensity: 0.95 },
    protein_enzyme: { roughness: 0.32, metalness: 0.22, clearcoat: 0.22, clearcoatRoughness: 0.25, envMapIntensity: 1.1 },
    nucleic_acid: { roughness: 0.26, metalness: 0.26, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 1.15 },
    capsule_gel: { roughness: 0.22, metalness: 0.04, clearcoat: 0.52, clearcoatRoughness: 0.18, envMapIntensity: 1.2 },
    storage_granule: { roughness: 0.38, metalness: 0.12, clearcoat: 0.32, clearcoatRoughness: 0.28, envMapIntensity: 1.05 },
    structural_metal: { roughness: 0.3, metalness: 0.48, clearcoat: 0.15, clearcoatRoughness: 0.25, envMapIntensity: 1.1 },
  };

  const d = defaults[preset];
  const common: THREE.MeshStandardMaterialParameters = {
    roughness: d.roughness,
    metalness: d.metalness,
    envMapIntensity: d.envMapIntensity,
    ...rest,
    clippingPlanes: cutaway && clipPlanes ? clipPlanes : rest.clippingPlanes ?? [],
    clipShadows: Boolean(cutaway),
    side: cutaway ? THREE.DoubleSide : (rest.side ?? THREE.FrontSide),
  };

  if (isSoftwareGl) {
    return new THREE.MeshStandardMaterial(common);
  }

  return new THREE.MeshPhysicalMaterial({
    ...common,
    clearcoat: rest.clearcoat ?? d.clearcoat,
    clearcoatRoughness: rest.clearcoatRoughness ?? d.clearcoatRoughness,
  });
}

export function computeObjectFocusFraming(
  obj: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  distanceScale = 2.4
): { camPos: THREE.Vector3; target: THREE.Vector3 } {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) {
    return {
      camPos: new THREE.Vector3(5.8, 3.2, 6.8),
      target: new THREE.Vector3(0, 0.1, 0),
    };
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(0.55, size.length() * 0.5);
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const dist = Math.max(2.6, (radius / Math.sin(fovRad * 0.5)) * (distanceScale * 0.45));
  const dir = new THREE.Vector3(0.55, 0.34, 0.76).normalize();
  return {
    camPos: center.clone().addScaledVector(dir, dist),
    target: center,
  };
}

export function createBioStudioStage(
  container: HTMLElement,
  opts: {
    cameraPos?: [number, number, number];
    target?: [number, number, number];
    fov?: number;
    minDistance?: number;
    maxDistance?: number;
    onContextLost?: () => void;
    onContextRestored?: () => void;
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
  renderer.toneMappingExposure = 1.12;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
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

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    opts.onContextLost?.();
  };
  const handleContextRestored = () => {
    opts.onContextRestored?.();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#040814');
  scene.fog = new THREE.FogExp2('#040814', 0.015);

  let envTarget: THREE.WebGLRenderTarget | null = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.72;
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
  controls.minDistance = opts.minDistance ?? 2.2;
  controls.maxDistance = opts.maxDistance ?? 28;
  const [tx, ty, tz] = opts.target ?? [0, 0.25, 0];
  controls.target.set(tx, ty, tz);

  // Calibrated 3-point bio-laboratory lighting rig with warm key + emerald rim + cyan fill
  const hemi = new THREE.HemisphereLight('#E6FAF4', '#061124', 0.92);
  const keyLight = new THREE.DirectionalLight('#FFF8EC', 2.05);
  keyLight.position.set(8.5, 13.5, 9.5);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8.5;
    keyLight.shadow.camera.right = 8.5;
    keyLight.shadow.camera.top = 8.5;
    keyLight.shadow.camera.bottom = -8.5;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.normalBias = 0.02;
  }
  const rimLight = new THREE.DirectionalLight('#34D399', 1.0);
  rimLight.position.set(-8.5, 5.5, -7.5);
  const fillCyan = new THREE.DirectionalLight('#22D3EE', 0.64);
  fillCyan.position.set(0, -5.5, 6.5);
  scene.add(hemi, keyLight, rimLight, fillCyan);

  // Grounded optical microscope stage plinth disc + subtle laboratory grid
  const plinthTex = createStagePlinthTexture(
    isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
  );
  const plinthMesh = new THREE.Mesh(
    new THREE.CircleGeometry(7.2, 64),
    new THREE.MeshStandardMaterial({
      map: plinthTex,
      transparent: true,
      opacity: 0.88,
      roughness: 0.72,
      metalness: 0.15,
      depthWrite: false,
    })
  );
  plinthMesh.rotation.x = -Math.PI / 2;
  plinthMesh.position.y = -2.23;
  plinthMesh.receiveShadow = !isSoftwareGl;
  scene.add(plinthMesh);

  const grid = new THREE.GridHelper(24, 24, '#065F46', '#0D1C30');
  grid.position.y = -2.26;
  const gridMat = grid.material as THREE.Material;
  gridMat.transparent = true;
  gridMat.opacity = 0.34;
  scene.add(grid);

  const dispose = () => {
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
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
