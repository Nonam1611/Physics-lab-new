import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { detectSoftwareGl } from '../../biology/threeStageHelper';
import type { AtomicElementFull, AtomIsotope } from '../atomicData';

interface Atom3DViewerProps {
  element: AtomicElementFull;
  isotope: AtomIsotope;
  isLight: boolean;
  shellsOverride?: number[];
}

export function Atom3DViewer({ element, isotope, isLight, shellsOverride }: Atom3DViewerProps) {
  const activeShells = shellsOverride ?? element.shells;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || typeof window === 'undefined') return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Không khởi tạo được WebGL 3D.');
      return;
    }
    setWebglError(null);

    const isSoftwareGl = detectSoftwareGl();
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 440);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isLight ? '#F1F5F9' : '#070B14');

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200);
    const maxShellRadius = 2.6 + activeShells.length * 1.15;
    camera.position.set(maxShellRadius * 1.15, maxShellRadius * 0.85, maxShellRadius * 1.45);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;

    scene.add(new THREE.AmbientLight('#FFFFFF', 0.85));
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.4);
    keyLight.position.set(10, 14, 12);
    scene.add(keyLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Packed 3D Nucleus (protons + neutrons)
    const nucGroup = new THREE.Group();
    rootGroup.add(nucGroup);
    const nucleonGeo = new THREE.SphereGeometry(0.16, 14, 12);
    const protonMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 });
    const neutronMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.45 });

    const totalNucleons = Math.max(1, isotope.protons + isotope.neutrons);
    const capped = Math.min(totalNucleons, 84);
    const pCapped = Math.round((isotope.protons / totalNucleons) * capped);
    const nucR = Math.min(1.05, 0.25 + Math.cbrt(capped) * 0.18);
    const golden = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < capped; i++) {
      const isP = Math.floor(((i + 1) * pCapped) / capped) > Math.floor((i * pCapped) / capped);
      const mesh = new THREE.Mesh(nucleonGeo, isP ? protonMat : neutronMat);
      if (capped > 1) {
        const y = 1 - (i / (capped - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = golden * i;
        const radScale = nucR * (0.38 + 0.62 * Math.cbrt((i + 1) / capped));
        mesh.position.set(Math.cos(theta) * r * radScale, y * radScale, Math.sin(theta) * r * radScale);
      }
      nucGroup.add(mesh);
    }

    // 2. 3D Bohr Orbital Rings & Electrons
    const electronGeo = new THREE.SphereGeometry(0.13, 14, 12);
    const electronMat = new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#06B6D4',
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    const ringMat = new THREE.LineBasicMaterial({
      color: isLight ? '#64748B' : '#1E3A5F',
      transparent: true,
      opacity: 0.75,
    });

    interface OrbitEntry {
      group: THREE.Group;
      speed: number;
    }
    const orbits: OrbitEntry[] = [];

    activeShells.forEach((eCount, sIdx) => {
      const r = 2.0 + sIdx * 1.1;
      const orbitGroup = new THREE.Group();
      // Tilt each shell along different 3D planes for spatial Bohr orbital view
      orbitGroup.rotation.x = (sIdx * 0.42) % Math.PI;
      orbitGroup.rotation.z = (sIdx * 0.67) % Math.PI;
      rootGroup.add(orbitGroup);

      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const ang = (i / 72) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
      orbitGroup.add(new THREE.Line(ringGeo, ringMat));

      for (let k = 0; k < eCount; k++) {
        const ang = (k / Math.max(1, eCount)) * Math.PI * 2;
        const eMesh = new THREE.Mesh(electronGeo, electronMat);
        eMesh.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        orbitGroup.add(eMesh);
      }

      orbits.push({ group: orbitGroup, speed: (1.0 - sIdx * 0.1) * (sIdx % 2 === 0 ? 1 : -1) });
    });

    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let inView = true;

    const shouldRun = () => inView && !document.hidden;

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      nucGroup.rotation.y += dt * 0.35;
      for (const orb of orbits) {
        orb.group.rotation.y += dt * orb.speed;
      }
      controls.update();
      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      rafId = 0;
      if (!shouldRun()) return;
      stepFrame(now);
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          timerId = 0;
          if (shouldRun()) rafId = requestAnimationFrame(animate);
        }, 90);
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

    // Initial render so first frame shows immediately
    stepFrame(performance.now());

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
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
        renderer.render(scene, camera);
      });
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      cancelAnimationFrame(resizeRafId);
      io.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      ro.disconnect();
      controls.dispose();
      rootGroup.traverse((obj) => {
        const m = obj as THREE.Mesh | THREE.Line;
        if (m.geometry) m.geometry.dispose();
      });
      nucleonGeo.dispose();
      electronGeo.dispose();
      protonMat.dispose();
      neutronMat.dispose();
      electronMat.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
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
