import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StudioRendererController {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture | null;
  isSoftwareGl: boolean;
  attachEnvironment: (scene: THREE.Scene) => void;
  requestRender: () => void;
  forceRenderFrame: (scene: THREE.Scene, camera: THREE.Camera) => void;
  setRenderTick: (tick: (dt: number) => boolean) => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
}

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return false;
    const unmasked = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|mesa|microsoft basic/i.test(unmasked);
  } catch {
    return false;
  }
}

export function createStudioRenderer(mountEl: HTMLElement): StudioRendererController {
  const width = Math.max(mountEl.clientWidth, 320);
  const height = Math.max(mountEl.clientHeight, 320);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'default',
  });

  const isSoftwareGl = detectSoftwareGl(renderer);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  // Molecules float in empty studio space; disabling double-pass shadow maps avoids heavy GPU lag
  renderer.shadowMap.enabled = false;

  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  mountEl.appendChild(renderer.domElement);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  let envTarget: THREE.WebGLRenderTarget | null = null;
  let envTexture: THREE.Texture | null = null;
  if (!isSoftwareGl) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      envTexture = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      envTarget = null;
      envTexture = null;
    }
  }

  let rafId = 0;
  let lastTime = performance.now();
  let disposed = false;
  let inTick = false;
  let tickFn: ((dt: number) => boolean) | null = null;
  let currentScene: THREE.Scene | null = null;

  const afterDraw = () => {
    if (!isSoftwareGl) return;
    try {
      const gl = renderer.getContext();
      gl.flush();
    } catch {
      // ignore context loss
    }
  };

  const loop = (now: number) => {
    rafId = 0;
    if (disposed) return;
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    inTick = true;
    let needsMore = false;
    try {
      needsMore = tickFn ? tickFn(dt) : false;
    } finally {
      inTick = false;
    }
    afterDraw();

    if (needsMore && !disposed && rafId === 0) {
      rafId = requestAnimationFrame(loop);
    }
  };

  const requestRender = () => {
    if (disposed || inTick || rafId !== 0) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  };

  return {
    renderer,
    envTexture,
    isSoftwareGl,
    attachEnvironment(scene: THREE.Scene) {
      currentScene = scene;
      if (envTexture) {
        scene.environment = envTexture;
        if ('environmentIntensity' in scene) {
          (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.65;
        }
      }
    },
    requestRender,
    forceRenderFrame(scene: THREE.Scene, camera: THREE.Camera) {
      if (disposed) return;
      renderer.render(scene, camera);
      afterDraw();
    },
    setRenderTick(tick: (dt: number) => boolean) {
      tickFn = tick;
    },
    setSize(nextW: number, nextH: number) {
      if (disposed) return;
      const w = Math.max(Math.floor(nextW), 100);
      const h = Math.max(Math.floor(nextH), 100);
      renderer.setSize(w, h, false);
      requestRender();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      if (currentScene && currentScene.environment === envTexture) {
        currentScene.environment = null;
      }
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}
