import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let cachedSoftwareGl: boolean | null = null;

function isSoftwareGpuRendererString(gpu: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic|Basic Render/i.test(gpu);
}

/**
 * Probes WebGL renderer string once, caches result, and releases the temporary probe context.
 */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = isSoftwareGpuRendererString(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

/**
 * Inspects an already-created Three.js WebGLRenderer without allocating a probe canvas.
 */
export function detectRendererSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const param = debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const unmasked = String(gl.getParameter(param) || '');
    cachedSoftwareGl = isSoftwareGpuRendererString(unmasked);
    return cachedSoftwareGl;
  } catch {
    return false;
  }
}

/**
 * Returns a balanced DPR cap: 1 on software WebGL, up to `maxDpr` (default 1.5) on hardware GPUs.
 */
export function getOptimalPixelRatio(isSoftwareGl: boolean, maxDpr = 1.5): number {
  if (isSoftwareGl || typeof window === 'undefined') return 1;
  return Math.min(window.devicePixelRatio || 1, maxDpr);
}

const PBR_TEXTURE_SLOTS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'lightMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'anisotropyMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'specularIntensityMap',
  'specularColorMap',
  'gradientMap',
] as const;

function disposeMaterial(mat: THREE.Material, disposedTex: Set<THREE.Texture>) {
  if (mat.userData?.__cached) return;
  const record = mat as unknown as Record<string, unknown>;
  for (let i = 0; i < PBR_TEXTURE_SLOTS.length; i++) {
    const tex = record[PBR_TEXTURE_SLOTS[i]];
    if (tex && tex instanceof THREE.Texture && !tex.userData?.__cached && !disposedTex.has(tex)) {
      disposedTex.add(tex);
      tex.dispose();
    }
  }
  mat.dispose();
}

/**
 * Recursively disposes geometries, materials, and uncached PBR textures under a Three.js Object3D.
 * Deduplicates shared resources so each object is disposed at most once.
 */
export function disposeObject3DTree(root: THREE.Object3D) {
  const disposedGeo = new Set<THREE.BufferGeometry>();
  const disposedMat = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;
    if ('geometry' in mesh && mesh.geometry && !mesh.geometry.userData?.__cached) {
      if (!disposedGeo.has(mesh.geometry)) {
        disposedGeo.add(mesh.geometry);
        mesh.geometry.dispose();
      }
    }
    if ('material' in mesh && mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (let i = 0; i < mesh.material.length; i++) {
          const m = mesh.material[i];
          if (m && !disposedMat.has(m)) {
            disposedMat.add(m);
            disposeMaterial(m, disposedTex);
          }
        }
      } else if (!disposedMat.has(mesh.material)) {
        disposedMat.add(mesh.material);
        disposeMaterial(mesh.material, disposedTex);
      }
    }
  });
}

/**
 * Builds PMREM RoomEnvironment lighting on hardware WebGL and disposes temporary helper objects
 * immediately. Skips heavy cubemap prefiltering on software WebGL renderers.
 * Callers MUST call `envTarget?.dispose()` on cleanup.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  sigma = 0.04
): { envTarget: THREE.WebGLRenderTarget | null; envTexture: THREE.Texture | null } {
  if (isSoftwareGl) {
    return { envTarget: null, envTexture: null };
  }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, sigma);
    roomEnv.dispose();
    pmrem.dispose();
    return { envTarget, envTexture: envTarget.texture };
  } catch {
    return { envTarget: null, envTexture: null };
  }
}

/**
 * Pre-compiles scene shaders once on hardware GPUs to eliminate first-frame stutter.
 * Skipped on software WebGL where synchronous compile slows initial paint.
 */
export function prewarmRendererScene(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  isSoftwareGl: boolean
) {
  if (isSoftwareGl) return;
  try {
    renderer.compile(scene, camera);
  } catch {
    // Ignore transient shader compile warnings in restricted contexts
  }
}

/**
 * Paces software WebGL rendering by waiting for WebGL2 fenceSync completion before pausing.
 * Always register timer handles via `registerTimer` so callers cancel pending polls on unmount.
 */
export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void,
  cooldownMs = 80,
  pollMs = 6
) {
  try {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function' || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
      registerTimer(window.setTimeout(cb, cooldownMs));
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      registerTimer(window.setTimeout(cb, cooldownMs));
      return;
    }
    gl.flush();
    const poll = () => {
      try {
        if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
          registerTimer(window.setTimeout(cb, cooldownMs));
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          registerTimer(window.setTimeout(poll, pollMs));
        } else {
          gl.deleteSync(sync);
          registerTimer(window.setTimeout(cb, cooldownMs));
        }
      } catch {
        try {
          gl.deleteSync(sync);
        } catch {
          // ignore cleanup failure after context loss
        }
        registerTimer(window.setTimeout(cb, cooldownMs));
      }
    };
    registerTimer(window.setTimeout(poll, pollMs));
  } catch {
    registerTimer(window.setTimeout(cb, cooldownMs));
  }
}
