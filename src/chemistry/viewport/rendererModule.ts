import * as THREE from 'three';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  getOptimalPixelRatio,
  scheduleAfterDraw,
} from '../../shared/threeUtils';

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

export function createStudioRenderer(mountEl: HTMLElement): StudioRendererController {
  const width = Math.max(mountEl.clientWidth, 320);
  const height = Math.max(mountEl.clientHeight, 320);

  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: false,
    powerPreference: 'high-performance',
  });

  renderer.setPixelRatio(getOptimalPixelRatio(isSoftwareGl, 1.5));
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
  const onContextRestored = () => {
    if (!disposed) requestRender();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

  const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);

  let rafId = 0;
  let timerId = 0;
  let lastTime = performance.now();
  let disposed = false;
  let inTick = false;
  let renderBusy = false;
  let renderDirty = false;
  let tickFn: ((dt: number) => boolean) | null = null;
  let currentScene: THREE.Scene | null = null;

  const flushIfSoftware = () => {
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
    renderDirty = false;
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    inTick = true;
    let needsMore = false;
    try {
      needsMore = tickFn ? tickFn(dt) : false;
    } finally {
      inTick = false;
    }

    const done = () => {
      renderBusy = false;
      if ((needsMore || renderDirty) && !disposed && rafId === 0) {
        rafId = requestAnimationFrame(loop);
      }
    };

    if (isSoftwareGl) {
      scheduleAfterDraw(renderer, done, (id) => {
        timerId = id;
      });
    } else {
      done();
    }
  };

  const requestRender = () => {
    if (disposed || inTick) return;
    if (renderBusy || rafId !== 0) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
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
      flushIfSoftware();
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
      if (timerId !== 0) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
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
