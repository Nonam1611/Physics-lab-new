import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import {
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import type { CrossMode, LinkagePhase } from './types';

export type GeneticsCamPreset = 'overview' | 'equator' | 'gametes';

interface Genetics3DViewportProps {
  crossMode: CrossMode;
  progress: number; // 0..1 (Meiosis I -> Meiosis II -> 4 Gametes)
  recombinationFreqPct: number;
  linkagePhase: LinkagePhase;
  cameraPresetReq?: { preset: GeneticsCamPreset; nonce: number } | null;
}

interface HoverTip {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const PART_LABELS: Record<string, { vi: string; en: string }> = {
  maternal_homolog: { vi: 'NST Tương đồng từ Mẹ (Bản sao Kép)', en: 'Maternal Homologous Chromosome' },
  paternal_homolog: { vi: 'NST Tương đồng từ Bố (Bản sao Kép)', en: 'Paternal Homologous Chromosome' },
  centromere: { vi: 'Tâm động & Thể động (Kinetochore)', en: 'Centromere & Kinetochore Ring' },
  locus_a: { vi: 'Vị trí Gene A / a trên cánh NST', en: 'Locus A / a Allele Band' },
  locus_b: { vi: 'Vị trí Gene B / b (Tham gia Hoán vị)', en: 'Locus B / b (Crossing-Over Region)' },
  chiasma_bridge: { vi: 'Điểm bắt chéo Trao đổi chéo (Chiasma)', en: 'Chiasma / Crossing-Over Exchange' },
  spindle_fiber: { vi: 'Thoi phân bào Vi ống (Spindle)', en: 'Meiotic Spindle Microtubules' },
  centrosome: { vi: 'Trung thể & Sao phân bào', en: 'Centrosome Aster' },
  y_chromosome: { vi: 'NST Giới tính Y (Kích thước nhỏ)', en: 'Y Sex Chromosome' },
  gamete_membrane: { vi: 'Màng tế bào Giao tử đơn bội (n)', en: 'Haploid Gamete Cell Membrane (n)' },
};

export function Genetics3DViewport({
  crossMode,
  progress,
  recombinationFreqPct,
  linkagePhase,
  cameraPresetReq,
}: Genetics3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const liveRef = useRef({
    crossMode,
    progress,
    recombinationFreqPct,
    linkagePhase,
  });
  liveRef.current = {
    crossMode,
    progress,
    recombinationFreqPct,
    linkagePhase,
  };

  const ctrlRef = useRef<{
    rebuildAndRender: () => void;
    syncProgressOnly: () => void;
    setCameraPreset: (preset: GeneticsCamPreset) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.4, 2.2, 9.6],
      target: [0, 0.1, 0],
      minDistance: 2.8,
      maxDistance: 22,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => {
        setContextLost(false);
        ctrlRef.current?.rebuildAndRender();
      },
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;
    const camPosGoal = new THREE.Vector3(0.4, 2.2, 9.6);
    const camTargetGoal = new THREE.Vector3(0, 0.1, 0);
    let camTransitioning = false;
    let lastTime = performance.now();

    const registerTimer = (id: number) => timers.push(id);
    const onControlStart = () => {
      camTransitioning = false;
    };
    controls.addEventListener('start', onControlStart);

    const animRefs: {
      matC1?: THREE.Group;
      matC2?: THREE.Group;
      patC1?: THREE.Group;
      patC2?: THREE.Group;
      chiasma?: THREE.Mesh;
      spindleGroup?: THREE.Group;
      gameteShells: THREE.Mesh[];
      swappedTipMat?: THREE.Mesh;
      swappedTipPat?: THREE.Mesh;
    } = { gameteShells: [] };

    const addTagged = (partId: string, obj: THREE.Object3D) => {
      tagPartHierarchy(obj, partId);
      return obj;
    };

    const buildChromatid = (
      bodyHex: string,
      emissiveHex: string,
      partId: string,
      shortY: boolean,
      tipHex: string,
      showSecondLocus: boolean
    ) => {
      const g = new THREE.Group();
      const bodyMat = createBioPbrMaterial('nucleic_acid', {
        color: bodyHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.22,
        isSoftwareGl,
      });

      const armH = shortY ? 0.65 : 1.05;
      const upperArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, armH * 0.55, 6, 12),
        bodyMat
      );
      upperArm.position.y = armH * 0.38;
      addTagged(partId, upperArm);

      const lowerArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, armH * 0.48, 6, 12),
        bodyMat
      );
      lowerArm.position.y = -armH * 0.35;
      addTagged(partId, lowerArm);

      // Distal tip segment (visibly swapped when crossing over!)
      const tipMat = createBioPbrMaterial('nucleic_acid', {
        color: tipHex,
        emissive: tipHex,
        emissiveIntensity: 0.35,
        isSoftwareGl,
      });
      const tip = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.115, 0.28, 6, 12),
        tipMat
      );
      tip.position.y = -armH * 0.82;
      addTagged(showSecondLocus ? 'locus_b' : partId, tip);

      // Centromere kinetochore collar
      const centroMat = createBioPbrMaterial('structural_metal', {
        color: '#FBBF24',
        emissive: '#F59E0B',
        emissiveIntensity: 0.4,
        isSoftwareGl,
      });
      const centro = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 10, 18), centroMat);
      centro.rotation.x = Math.PI / 2;
      addTagged('centromere', centro);

      // Locus A band on upper arm
      const locusAMat = createBioPbrMaterial('nucleic_acid', {
        color: '#F472B6',
        emissive: '#EC4899',
        emissiveIntensity: 0.5,
        isSoftwareGl,
      });
      const locusA = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.11, 14), locusAMat);
      locusA.position.y = armH * 0.35;
      addTagged('locus_a', locusA);

      g.add(upperArm, lowerArm, tip, centro, locusA);
      if (showSecondLocus) {
        const locusB = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.13, 0.11, 14),
          createBioPbrMaterial('nucleic_acid', {
            color: '#A78BFA',
            emissive: '#8B5CF6',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );
        locusB.position.y = -armH * 0.65;
        addTagged('locus_b', locusB);
        g.add(locusB);
      }

      return { group: g, tipMesh: tip };
    };

    const buildScene = () => {
      const { crossMode: mode, recombinationFreqPct: recPct, linkagePhase: phase } =
        liveRef.current;

      animRefs.gameteShells = [];

      // Left & Right Centrosome Asters + Spindle Fibers
      const poleMat = createBioPbrMaterial('protein_enzyme', {
        color: '#F59E0B',
        emissive: '#D97706',
        emissiveIntensity: 0.4,
        isSoftwareGl,
      });
      [-4.2, 4.2].forEach((px) => {
        const cGroup = new THREE.Group();
        cGroup.position.set(px, 0.15, 0);
        const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 10), poleMat);
        const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 10), poleMat);
        c2.rotation.z = Math.PI / 2;
        cGroup.add(c1, c2);
        addTagged('centrosome', cGroup);
        rootGroup.add(cGroup);
      });

      const spindleGroup = new THREE.Group();
      const fiberMat = new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.24,
      });
      [-1.1, -0.45, 0.15, 0.75, 1.3].forEach((fy) => {
        const curveL = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-4.1, 0.15, 0),
          new THREE.Vector3(-2.0, fy * 0.85, 0.15),
          new THREE.Vector3(0, fy, 0)
        );
        const curveR = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(4.1, 0.15, 0),
          new THREE.Vector3(2.0, fy * 0.85, -0.15),
          new THREE.Vector3(0, fy, 0)
        );
        const tL = new THREE.Mesh(new THREE.TubeGeometry(curveL, 18, 0.022, 6, false), fiberMat);
        const tR = new THREE.Mesh(new THREE.TubeGeometry(curveR, 18, 0.022, 6, false), fiberMat);
        addTagged('spindle_fiber', tL);
        addTagged('spindle_fiber', tR);
        spindleGroup.add(tL, tR);
      });
      rootGroup.add(spindleGroup);
      animRefs.spindleGroup = spindleGroup;

      const isDihybrid = mode === 'dihybrid';
      const isSex = mode === 'sex_linked';
      const hasCrossover = isDihybrid && recPct > 0;

      // Maternal chromatids (Cyan) & Paternal chromatids (Emerald)
      const matC1 = buildChromatid('#22D3EE', '#06B6D4', 'maternal_homolog', false, '#22D3EE', isDihybrid);
      const matC2 = buildChromatid(
        '#22D3EE',
        '#06B6D4',
        'maternal_homolog',
        false,
        hasCrossover ? '#10B981' : '#22D3EE',
        isDihybrid
      );
      const patC1 = buildChromatid(
        '#10B981',
        '#059669',
        isSex ? 'y_chromosome' : 'paternal_homolog',
        isSex,
        hasCrossover ? '#22D3EE' : '#10B981',
        isDihybrid && !isSex
      );
      const patC2 = buildChromatid(
        '#10B981',
        '#059669',
        isSex ? 'y_chromosome' : 'paternal_homolog',
        isSex,
        '#10B981',
        isDihybrid && !isSex
      );

      // Slight visual linkage orientation indicator via Z rotation offset
      if (isDihybrid && phase === 'trans') {
        patC1.group.rotation.y = Math.PI;
      }

      rootGroup.add(matC1.group, matC2.group, patC1.group, patC2.group);
      animRefs.matC1 = matC1.group;
      animRefs.matC2 = matC2.group;
      animRefs.patC1 = patC1.group;
      animRefs.patC2 = patC2.group;
      animRefs.swappedTipMat = matC2.tipMesh;
      animRefs.swappedTipPat = patC1.tipMesh;

      // Chiasma exchange glowing knot (visible during Prophase I crossing-over)
      const chiasma = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 1),
        new THREE.MeshStandardMaterial({
          color: '#FBBF24',
          emissive: '#F59E0B',
          emissiveIntensity: 1.2,
          transparent: true,
          opacity: 0,
        })
      );
      chiasma.position.set(0, -0.78, 0.1);
      addTagged('chiasma_bridge', chiasma);
      rootGroup.add(chiasma);
      animRefs.chiasma = chiasma;

      // 4 Haploid Gamete Cell Envelopes (appear in Meiosis II final stage)
      const shellPositions: Array<[number, number, number]> = [
        [-2.25, 1.15, 0],
        [-2.25, -1.15, 0],
        [2.25, 1.15, 0],
        [2.25, -1.15, 0],
      ];
      shellPositions.forEach(([gx, gy, gz]) => {
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(1.12, 22, 18),
          new THREE.MeshStandardMaterial({
            color: '#10B981',
            emissive: '#065F46',
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        shell.position.set(gx, gy, gz);
        addTagged('gamete_membrane', shell);
        rootGroup.add(shell);
        animRefs.gameteShells.push(shell);
      });
    };

    const syncProgressOnly = () => {
      const { progress: p, crossMode: mode, recombinationFreqPct: recPct } = liveRef.current;
      const { matC1, matC2, patC1, patC2, chiasma, spindleGroup, gameteShells } = animRefs;
      if (!matC1 || !matC2 || !patC1 || !patC2) return;

      const isCrossover = mode === 'dihybrid' && recPct > 0;

      if (p < 0.25) {
        // Prophase I: Synapsis & Chiasma
        const t = p / 0.25;
        const spread = THREE.MathUtils.lerp(0.55, 0.28, t);
        matC1.position.set(-spread - 0.14, 0.15, 0.12);
        matC2.position.set(-spread + 0.14, 0.15, -0.12);
        patC1.position.set(spread - 0.14, 0.15, -0.12);
        patC2.position.set(spread + 0.14, 0.15, 0.12);
        matC2.rotation.z = isCrossover ? -0.22 * t : 0;
        patC1.rotation.z = isCrossover ? 0.22 * t : 0;
        matC1.rotation.z = 0;
        patC2.rotation.z = 0;
        matC1.scale.setScalar(1);
        matC2.scale.setScalar(1);
        patC1.scale.setScalar(1);
        patC2.scale.setScalar(1);
      } else if (p < 0.5) {
        // Metaphase I: Equatorial alignment
        const t = (p - 0.25) / 0.25;
        const tilt = THREE.MathUtils.lerp(0.22, 0.05, t);
        matC1.position.set(-0.34, 0.15, 0.15);
        matC2.position.set(-0.14, 0.15, -0.12);
        patC1.position.set(0.14, 0.15, -0.12);
        patC2.position.set(0.34, 0.15, 0.15);
        matC2.rotation.z = isCrossover ? -tilt : 0;
        patC1.rotation.z = isCrossover ? tilt : 0;
        matC1.scale.setScalar(1);
        matC2.scale.setScalar(1);
        patC1.scale.setScalar(1);
        patC2.scale.setScalar(1);
      } else if (p < 0.75) {
        // Anaphase I -> Telophase I (Homologs segregate to opposite poles)
        const t = (p - 0.5) / 0.25;
        const sepX = THREE.MathUtils.lerp(0.28, 2.25, t);
        matC1.position.set(-sepX - 0.14, 0.15, 0.12);
        matC2.position.set(-sepX + 0.14, 0.15, -0.12);
        patC1.position.set(sepX - 0.14, 0.15, -0.12);
        patC2.position.set(sepX + 0.14, 0.15, 0.12);
        matC1.rotation.z = 0;
        matC2.rotation.z = 0;
        patC1.rotation.z = 0;
        patC2.rotation.z = 0;
        matC1.scale.setScalar(1);
        matC2.scale.setScalar(1);
        patC1.scale.setScalar(1);
        patC2.scale.setScalar(1);
      } else {
        // Meiosis II -> 4 Haploid Gametes
        const t = (p - 0.75) / 0.25;
        const splitY = THREE.MathUtils.lerp(0, 1.0, t);
        const sc = THREE.MathUtils.lerp(1, 0.72, t);
        matC1.position.set(-2.25, 0.15 + splitY, 0);
        matC2.position.set(-2.25, 0.15 - splitY, 0);
        patC1.position.set(2.25, 0.15 + splitY, 0);
        patC2.position.set(2.25, 0.15 - splitY, 0);
        matC1.scale.setScalar(sc);
        matC2.scale.setScalar(sc);
        patC1.scale.setScalar(sc);
        patC2.scale.setScalar(sc);
      }

      if (chiasma) {
        const mat = chiasma.material as THREE.MeshStandardMaterial;
        if (isCrossover && p >= 0.06 && p <= 0.36) {
          const pulse = Math.sin(((p - 0.06) / 0.3) * Math.PI);
          mat.opacity = Math.max(0, pulse * 0.9);
          chiasma.scale.setScalar(0.6 + (recPct / 50) * 0.75);
        } else {
          mat.opacity = 0;
        }
      }

      if (spindleGroup) {
        spindleGroup.visible = p >= 0.18 && p <= 0.85;
      }

      gameteShells.forEach((shell) => {
        const mat = shell.material as THREE.MeshStandardMaterial;
        if (p >= 0.76) {
          const t = (p - 0.76) / 0.24;
          mat.opacity = Math.min(0.18, t * 0.18);
          shell.scale.setScalar(0.75 + t * 0.25);
        } else {
          mat.opacity = 0;
        }
      });
    };

    const rebuildAndRender = () => {
      if (unmounted) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      disposeObjectTree(rootGroup);
      rootGroup.clear();
      buildScene();
      syncProgressOnly();
      renderer.render(scene, camera);
      scheduleAfterDraw(
        renderer,
        () => {
          busy = false;
          if (dirty && !unmounted) {
            dirty = false;
            rebuildAndRender();
          }
        },
        registerTimer
      );
    };

    const setCameraPreset = (preset: GeneticsCamPreset) => {
      if (preset === 'equator') {
        camTargetGoal.set(0, 0.15, 0);
        camPosGoal.set(0, 1.0, 5.4);
      } else if (preset === 'gametes') {
        camTargetGoal.set(0, 0.15, 0);
        camPosGoal.set(0, 0.4, 9.8);
      } else {
        camTargetGoal.set(0, 0.1, 0);
        camPosGoal.set(0.4, 2.2, 9.6);
      }
      camTransitioning = true;
    };

    ctrlRef.current = { rebuildAndRender, syncProgressOnly, setCameraPreset };
    rebuildAndRender();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (camTransitioning) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camPosGoal.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camPosGoal.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camPosGoal.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetGoal.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetGoal.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetGoal.z, 6, dt);
        if (camera.position.distanceTo(camPosGoal) < 0.03) {
          camTransitioning = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.round(entry.contentRect.width));
        const h = Math.max(200, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObs.observe(container);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rootGroup.children, true);
      const hit = hits.find((h) => typeof h.object.userData?.partId === 'string');
      if (hit) {
        setHoverTip({
          partId: String(hit.object.userData.partId),
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          width: rect.width,
          height: rect.height,
        });
      } else {
        setHoverTip(null);
      }
    };
    const onPointerLeave = () => setHoverTip(null);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      resizeObs.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
  }, [crossMode, recombinationFreqPct, linkagePhase]);

  useEffect(() => {
    ctrlRef.current?.syncProgressOnly();
  }, [progress]);

  useEffect(() => {
    if (cameraPresetReq) {
      ctrlRef.current?.setCameraPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#040814] p-6 text-center text-xs text-slate-300">
        {isEn ? 'WebGL 3D context unavailable.' : 'Trình duyệt không hỗ trợ WebGL 3D.'}
      </div>
    );
  }

  const hoverMeta = hoverTip ? PART_LABELS[hoverTip.partId] : null;

  return (
    <div className="relative h-full w-full">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#040814]/85 font-mono text-xs text-amber-300">
          {isEn ? 'Restoring 3D context...' : 'Đang khôi phục 3D...'}
        </div>
      )}

      {hoverTip && hoverMeta && (
        <div
          className="pointer-events-none absolute z-20 rounded border border-emerald-400/40 bg-[#0A1224] px-2.5 py-1 font-mono text-[11px] text-emerald-200"
          style={{
            left: Math.min(hoverTip.width - 210, Math.max(12, hoverTip.x + 12)),
            top: Math.max(12, Math.min(hoverTip.height - 42, hoverTip.y - 26)),
          }}
        >
          {isEn ? hoverMeta.en : hoverMeta.vi}
        </div>
      )}
    </div>
  );
}
