import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let cachedSoftwareGl: boolean | null = null;

function isSoftwareGpuRendererString(gpu: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Mesa|Microsoft Basic/i.test(gpu);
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

/**
 * Recursively disposes geometries, materials, and uncached textures under a Three.js Object3D.
 */
export function disposeObject3DTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;
    if ('geometry' in mesh && mesh.geometry && !mesh.geometry.userData?.__cached) {
      mesh.geometry.dispose();
    }
    if ('material' in mesh && mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => disposeMaterial(m));
      } else {
        disposeMaterial(mesh.material);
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
