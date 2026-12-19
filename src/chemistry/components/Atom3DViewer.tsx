import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  getOptimalPixelRatio,
  prewarmRendererScene,
  scheduleAfterDraw,
} from '../../shared/threeUtils';
import type { AtomicElementFull, AtomIsotope } from '../atomicData';

interface Atom3DViewerProps {
  element: AtomicElementFull;
  isotope: AtomIsotope;
  isLight: boolean;
  shellsOverride?: number[];
}

interface ElectronOrbitSlot {
  radius: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  phaseOffset: number;
}

const _m4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scl = new THREE.Vector3(1, 1, 1);

export function Atom3DViewer({ element, isotope, isLight, shellsOverride }: Atom3DViewerProps) {
  const activeShells = shellsOverride ?? element.shells;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    rootGroup: THREE.Group;
    nucGroup: THREE.Group;
    ringsGroup: THREE.Group;
    nucleonGeo: THREE.SphereGeometry;
    electronGeo: THREE.SphereGeometry;
    protonMat: THREE.MeshStandardMaterial;
    neutronMat: THREE.MeshStandardMaterial;
    electronMat: THREE.MeshStandardMaterial;
    ringMat: THREE.LineBasicMaterial;
    electronInst: THREE.InstancedMesh | null;
    orbitSlots: ElectronOrbitSlot[];
    requestStepRender: () => void;
  } | null>(null);

  // Initialize WebGLRenderer, Scene, Camera, Controls & Pooled Geometries ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container || typeof window === 'undefined') return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Không khởi tạo được WebGL 3D.');
      return;
    }
    setWebglError(null);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 440);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(getOptimalPixelRatio(isSoftwareGl, 1.5));
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      engineRef.current?.requestStepRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isLight ? '#F1F5F9' : '#070B14');

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.65;
      }
    }

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200);
    camera.position.set(7.5, 5.5, 9.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.1;

    // Warm/cool 3-point studio lighting rig
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#0F172A', 0.95);
    const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.65);
    keyLight.position.set(10, 14, 12);
    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.72);
    rimLight.position.set(-9, -4, -8);
    scene.add(hemi, keyLight, rimLight);

    const rootGroup = new THREE.Group();
    const nucGroup = new THREE.Group();
    const ringsGroup = new THREE.Group();
    rootGroup.add(nucGroup, ringsGroup);
    scene.add(rootGroup);

    const segs = isSoftwareGl ? 10 : 14;
    const nucleonGeo = new THREE.SphereGeometry(0.16, segs, Math.max(8, segs - 2));
    const electronGeo = new THREE.SphereGeometry(0.13, segs, Math.max(8, segs - 2));
    const protonMat = new THREE.MeshStandardMaterial({
      color: '#EF4444',
      roughness: 0.3,
      metalness: 0.18,
    });
    const neutronMat = new THREE.MeshStandardMaterial({
      color: '#64748B',
      roughness: 0.56,
      metalness: 0.08,
    });
    const electronMat = new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#06B6D4',
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.35,
    });
    const ringMat = new THREE.LineBasicMaterial({
      color: isLight ? '#64748B' : '#1E3A5F',
      transparent: true,
      opacity: 0.75,
    });

    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsedSimSec = 0;
    let inView = true;
    let disposed = false;

    const shouldRun = () => inView && !document.hidden && !disposed;

    const updateElectronMatrices = (tSec: number) => {
      const eng = engineRef.current;
      if (!eng || !eng.electronInst) return;
      const slots = eng.orbitSlots;
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        const ang = sl.phaseOffset + tSec * sl.speed;
        const lx = Math.cos(ang) * sl.radius;
        const lz = Math.sin(ang) * sl.radius;
        _euler.set(sl.tiltX, 0, sl.tiltZ, 'XYZ');
        _quat.setFromEuler(_euler);
        _pos.set(lx, 0, lz).applyQuaternion(_quat);
        _m4.compose(_pos, _quat.identity(), _scl);
        eng.electronInst.setMatrixAt(i, _m4);
      }
      eng.electronInst.instanceMatrix.needsUpdate = true;
    };

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSimSec += dt;
      nucGroup.rotation.y += dt * 0.35;
      updateElectronMatrices(elapsedSimSec);
      controls.update();
      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      rafId = 0;
      if (!shouldRun()) return;
      stepFrame(now);
      if (isSoftwareGl) {
        scheduleAfterDraw(
          renderer,
          () => {
            timerId = 0;
            if (shouldRun()) rafId = requestAnimationFrame(animate);
          },
          (id) => {
            timerId = id;
          },
          90
        );
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };

    const syncLoop = () => {
      if (shouldRun()) {
        if (!rafId && !timerId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(animate);
        }
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (timerId) {
          window.clearTimeout(timerId);
          timerId = 0;
        }
      }
    };

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      rootGroup,
      nucGroup,
      ringsGroup,
      nucleonGeo,
      electronGeo,
      protonMat,
      neutronMat,
      electronMat,
      ringMat,
      electronInst: null,
      orbitSlots: [],
      requestStepRender: () => {
        if (disposed) return;
        updateElectronMatrices(elapsedSimSec);
        controls.update();
        renderer.render(scene, camera);
      },
    };

    prewarmRendererScene(renderer, scene, camera, isSoftwareGl);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        syncLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    let resizeRafId = 0;
    let lastObsW = 0;
    let lastObsH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nw = Math.max(Math.floor(entry.contentRect.width), 200);
      const nh = Math.max(Math.floor(entry.contentRect.height), 200);
      if (nw === lastObsW && nh === lastObsH) return;
      lastObsW = nw;
      lastObsH = nh;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
        renderer.render(scene, camera);
      });
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      cancelAnimationFrame(resizeRafId);
      io.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      while (ringsGroup.children.length > 0) {
        const ch = ringsGroup.children[0] as THREE.Line;
        ringsGroup.remove(ch);
        ch.geometry?.dispose();
      }
      nucGroup.children.forEach((ch) => {
        if (ch instanceof THREE.InstancedMesh) ch.dispose();
      });
      nucGroup.clear();
      if (engineRef.current?.electronInst) {
        engineRef.current.electronInst.dispose();
      }
      rootGroup.clear();
      nucleonGeo.dispose();
      electronGeo.dispose();
      protonMat.dispose();
      neutronMat.dispose();
      electronMat.dispose();
      ringMat.dispose();
      if (scene.environment === envTexture) scene.environment = null;
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, []);

  // Update atom structure (InstancedMesh nucleons + InstancedMesh electrons + rings) WITHOUT tearing down WebGL context
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    const {
      scene,
      camera,
      rootGroup,
      nucGroup,
      ringsGroup,
      nucleonGeo,
      electronGeo,
      protonMat,
      neutronMat,
      electronMat,
      ringMat,
    } = eng;

    if (scene.background instanceof THREE.Color) {
      scene.background.set(isLight ? '#F1F5F9' : '#070B14');
    } else {
      scene.background = new THREE.Color(isLight ? '#F1F5F9' : '#070B14');
    }
    ringMat.color.set(isLight ? '#64748B' : '#1E3A5F');

    const maxShellRadius = 2.6 + activeShells.length * 1.15;
    camera.position.set(maxShellRadius * 1.15, maxShellRadius * 0.85, maxShellRadius * 1.45);
    eng.controls.target.set(0, 0, 0);

    // Rebuild Instanced Nucleus (max 2 draw calls total!)
    nucGroup.children.forEach((ch) => {
      if (ch instanceof THREE.InstancedMesh) ch.dispose();
    });
    nucGroup.clear();
    const totalNucleons = Math.max(1, isotope.protons + isotope.neutrons);
    const capped = Math.min(totalNucleons, 84);
    const pCapped = Math.round((isotope.protons / totalNucleons) * capped);
    const nucR = Math.min(1.05, 0.25 + Math.cbrt(capped) * 0.18);
    const golden = Math.PI * (3 - Math.sqrt(5));

    const protonIndices: number[] = [];
    const neutronIndices: number[] = [];
    for (let i = 0; i < capped; i++) {
      const isP = Math.floor(((i + 1) * pCapped) / capped) > Math.floor((i * pCapped) / capped);
      if (isP) protonIndices.push(i);
      else neutronIndices.push(i);
    }

    const fillNucleonInst = (indices: number[], mat: THREE.MeshStandardMaterial) => {
      if (indices.length === 0) return;
      const inst = new THREE.InstancedMesh(nucleonGeo, mat, indices.length);
      indices.forEach((origIdx, k) => {
        if (capped > 1) {
          const y = 1 - (origIdx / (capped - 1)) * 2;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = golden * origIdx;
          const radScale = nucR * (0.38 + 0.62 * Math.cbrt((origIdx + 1) / capped));
          _pos.set(Math.cos(theta) * r * radScale, y * radScale, Math.sin(theta) * r * radScale);
        } else {
          _pos.set(0, 0, 0);
        }
        _m4.compose(_pos, _quat.identity(), _scl);
        inst.setMatrixAt(k, _m4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      nucGroup.add(inst);
    };

    fillNucleonInst(protonIndices, protonMat);
    fillNucleonInst(neutronIndices, neutronMat);

    // Rebuild Bohr rings + single InstancedMesh for all electrons
    while (ringsGroup.children.length > 0) {
      const ch = ringsGroup.children[0] as THREE.Line;
      ringsGroup.remove(ch);
      ch.geometry?.dispose();
    }
    if (eng.electronInst) {
      rootGroup.remove(eng.electronInst);
      eng.electronInst.dispose();
      eng.electronInst = null;
    }

    const slots: ElectronOrbitSlot[] = [];
    const ringSegs = 64;
    activeShells.forEach((eCount, sIdx) => {
      const r = 2.0 + sIdx * 1.1;
      const tiltX = (sIdx * 0.42) % Math.PI;
      const tiltZ = (sIdx * 0.67) % Math.PI;
      const speed = (1.0 - sIdx * 0.1) * (sIdx % 2 === 0 ? 1 : -1);

      const ringArr = new Float32Array((ringSegs + 1) * 3);
      for (let i = 0; i <= ringSegs; i++) {
        const ang = (i / ringSegs) * Math.PI * 2;
        ringArr[i * 3] = Math.cos(ang) * r;
        ringArr[i * 3 + 1] = 0;
        ringArr[i * 3 + 2] = Math.sin(ang) * r;
      }
      const ringGeo = new THREE.BufferGeometry();
      ringGeo.setAttribute('position', new THREE.BufferAttribute(ringArr, 3));
      const ringLine = new THREE.Line(ringGeo, ringMat);
      ringLine.rotation.x = tiltX;
      ringLine.rotation.z = tiltZ;
      ringsGroup.add(ringLine);

      for (let k = 0; k < eCount; k++) {
        slots.push({
          radius: r,
          tiltX,
          tiltZ,
          speed,
          phaseOffset: (k / Math.max(1, eCount)) * Math.PI * 2,
        });
      }
    });

    eng.orbitSlots = slots;
    if (slots.length > 0) {
      const eInst = new THREE.InstancedMesh(electronGeo, electronMat, slots.length);
      eInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      eInst.frustumCulled = false;
      rootGroup.add(eInst);
      eng.electronInst = eInst;
    }

    eng.requestStepRender();
  }, [element, isotope, isLight, activeShells]);

  return (
    <div
      className={`relative min-h-[450px] overflow-hidden rounded-xl border sm:min-h-[510px] ${
        isLight ? 'border-slate-300 bg-slate-100' : 'border-cyan-500/25 bg-[#070B14]'
      }`}
    >
      <div ref={mountRef} className="h-[480px] w-full sm:h-[520px]" />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-xs text-amber-300">
          {webglError}
        </div>
      )}
    </div>
  );
}
