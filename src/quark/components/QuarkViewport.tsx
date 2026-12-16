import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Info, Pause, Play, RotateCcw, Tag, ZoomIn, ZoomOut } from 'lucide-react';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObject3DTree,
} from '../../shared/threeUtils';
import {
  COLOR_CHARGE_META,
  QUARK_INTERACTION_SCENARIOS,
  QUARK_BY_ID,
} from '../data/quarkData';
import type {
  BilingualText,
  HadronFamily,
  HadronQuarkSlot,
  QuarkInteractionScenarioId,
  QuarkVisualizationMode,
} from '../types';

export interface QuarkViewportElementInfo {
  id: string;
  kind: 'quark' | 'gluon' | 'boson' | 'flux_tube' | 'hadron';
  symbol: string;
  title: BilingualText;
  colorLabel: string;
  summary: BilingualText;
  mathNote: string;
}

interface QuarkViewportProps {
  scenarioId: QuarkInteractionScenarioId;
  hadronFamily?: HadronFamily;
  slots?: HadronQuarkSlot[];
  separationFm?: number;
  projectionMode: '3d' | '2d';
  onChangeProjectionMode: (mode: '3d' | '2d') => void;
  vizMode: QuarkVisualizationMode;
  onChangeVizMode: (mode: QuarkVisualizationMode) => void;
  timelineProgress: number; // 0..1
  onChangeTimeline: (val: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onResetTimeline: () => void;
  showAnnotations: boolean;
  onToggleAnnotations: () => void;
  selectedElement: QuarkViewportElementInfo | null;
  onSelectElement: (el: QuarkViewportElementInfo | null) => void;
  lang: 'vi' | 'en';
}

const disposeObject3D = disposeObject3DTree;

function createGluonWaveTube(
  start: THREE.Vector3,
  end: THREE.Vector3,
  amplitude = 0.12,
  turns = 5,
  radius = 0.032
): THREE.TubeGeometry {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(0.1, dir.length());
  dir.normalize();
  const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const ortho1 = new THREE.Vector3().crossVectors(dir, up).normalize();
  const ortho2 = new THREE.Vector3().crossVectors(dir, ortho1).normalize();

  const pts: THREE.Vector3[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const env = Math.sin(t * Math.PI);
    const angle = t * Math.PI * 2 * turns;
    const p = new THREE.Vector3()
      .copy(start)
      .lerp(end, t)
      .addScaledVector(ortho1, Math.cos(angle) * amplitude * env)
      .addScaledVector(ortho2, Math.sin(angle) * amplitude * env);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, Math.max(24, Math.floor(len * 18)), radius, 8, false);
}

const DEFAULT_PROTON_SLOTS: HadronQuarkSlot[] = [
  { flavor: 'u', isAnti: false, color: 'r' },
  { flavor: 'u', isAnti: false, color: 'g' },
  { flavor: 'd', isAnti: false, color: 'b' },
];

const DEFAULT_MESON_SLOTS: HadronQuarkSlot[] = [
  { flavor: 'u', isAnti: false, color: 'r' },
  { flavor: 'd', isAnti: true, color: 'anti_r' },
];

export function QuarkViewport({
  scenarioId,
  hadronFamily,
  slots,
  separationFm,
  projectionMode,
  onChangeProjectionMode,
  vizMode,
  onChangeVizMode,
  timelineProgress,
  onChangeTimeline,
  isPlaying,
  onTogglePlay,
  onResetTimeline,
  showAnnotations,
  onToggleAnnotations,
  selectedElement,
  onSelectElement,
  lang,
}: QuarkViewportProps) {
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // 2D SVG Pan & Zoom state
  const [zoom2d, setZoom2d] = useState(1);
  const [pan2d, setPan2d] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const drag2dRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const activeScenario = useMemo(
    () => QUARK_INTERACTION_SCENARIOS.find((s) => s.id === scenarioId) ?? QUARK_INTERACTION_SCENARIOS[0],
    [scenarioId]
  );

  const activeStage = useMemo(() => {
    const p = Math.max(0, Math.min(1, timelineProgress));
    return (
      activeScenario.stages.find((st) => p >= st.progressRange[0] && p <= st.progressRange[1] + 1e-4) ??
      activeScenario.stages[activeScenario.stages.length - 1]
    );
  }, [activeScenario, timelineProgress]);

  const effectiveSlots = useMemo<HadronQuarkSlot[]>(() => {
    if (slots && slots.length > 0) return slots;
    if (scenarioId === 'meson_pion' || hadronFamily === 'meson') return DEFAULT_MESON_SLOTS;
    return DEFAULT_PROTON_SLOTS;
  }, [slots, scenarioId, hadronFamily]);

  const effectiveFamily: HadronFamily = useMemo(() => {
    if (hadronFamily) return hadronFamily;
    if (effectiveSlots.length === 2 || scenarioId === 'meson_pion') return 'meson';
    return 'baryon';
  }, [hadronFamily, effectiveSlots.length, scenarioId]);

  // Build metadata descriptors for interactive nodes
  const stageDescriptors = useMemo<Record<string, QuarkViewportElementInfo>>(() => {
    const map: Record<string, QuarkViewportElementInfo> = {};
    effectiveSlots.forEach((slot, idx) => {
      const q = QUARK_BY_ID[slot.flavor];
      const cMeta = COLOR_CHARGE_META[slot.color];
      const sym = slot.isAnti ? q.antiparticleSymbol : q.symbol;
      const qVal = slot.isAnti ? -q.electricChargeThirds : q.electricChargeThirds;
      const chargeLabel = qVal === 2 ? '+2/3 e' : qVal === -2 ? '−2/3 e' : qVal === 1 ? '+1/3 e' : '−1/3 e';
      map[`quark_${idx}`] = {
        id: `quark_${idx}`,
        kind: 'quark',
        symbol: sym,
        title: slot.isAnti ? q.antiparticleName : q.name,
        colorLabel: isEn ? cMeta.name.en : cMeta.name.vi,
        summary: {
          vi: `${sym} là thành phần hóa trị ở trạng thái màu ${cMeta.shortLabel} (khái niệm điểm lượng tử spin 1/2, không có bán kính cổ điển).`,
          en: `${sym} valence constituent carrying QCD color ${cMeta.shortLabel} (point-like spin-1/2 state with no classical radius).`,
        },
        mathNote: `Q = ${chargeLabel} · B = ${slot.isAnti ? '−1/3' : '+1/3'} · m_curr = ${q.currentMassRangeLabel}`,
      };
    });

    map.gluon_exchange = {
      id: 'gluon_exchange',
      kind: 'gluon',
      symbol: 'g (octet)',
      title: { vi: 'Gluon trao đổi màu SU(3)_c', en: 'SU(3)_c Color-Exchange Gluon' },
      colorLabel: 'rḡ / gb̄ / br̄',
      summary: {
        vi: 'Boson chuẩn phi khối lượng mang cặp màu–phản màu, vừa truyền lực mạnh vừa đổi nhãn màu của quark và tự tương tác.',
        en: 'Massless spin-1 gauge boson carrying color–anticolor, mediating the strong force and self-interacting directly.',
      },
      mathNote: 'α_s(M_Z) = 0.1180 · 8 gluon states in SU(3)_c adjoint rep',
    };

    map.flux_tube = {
      id: 'flux_tube',
      kind: 'flux_tube',
      symbol: 'Φ_QCD',
      title: { vi: 'Ống thông lượng màu (Flux Tube)', en: 'QCD Color Flux Tube' },
      colorLabel: 'σ ≈ 0.89 GeV/fm',
      summary: {
        vi: 'Tự tương tác giữa các gluon ép đường sức trường màu thành ống hẹp có năng lượng tăng tuyến tính theo khoảng cách.',
        en: 'Gluon self-attraction squeezes field lines into a narrow flux tube whose energy grows linearly with separation.',
      },
      mathNote: 'V_Cornell(r) ≈ −4α_s ħc / (3r) + σ r',
    };

    map.w_boson = {
      id: 'w_boson',
      kind: 'boson',
      symbol: 'W⁻',
      title: { vi: 'Boson W⁻ (Tương tác Yếu)', en: 'Virtual W⁻ Boson (Weak Current)' },
      colorLabel: 'Q = −1 e · Colorless',
      summary: {
        vi: 'Trung gian của dòng mang điện yếu đổi vị d → u rồi phân rã thành electron β⁻ (e⁻) và phản neutrino (ν̄_e).',
        en: 'Charged weak current mediator flipping d → u before decaying into an R04 β⁻ electron (e⁻) and ν̄_e.',
      },
      mathNote: 'M_W ≈ 80.37 GeV · d → u + W⁻* → u + e⁻ + ν̄_e',
    };

    return map;
  }, [effectiveSlots, isEn]);

  const sceneRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    dynamicGroup: THREE.Group;
    interactiveMeshes: THREE.Object3D[];
    animTargets: {
      gluonBeads: Array<{ mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3; phase: number }>;
      seaPairs: THREE.Object3D[];
      separableLeft?: THREE.Object3D;
      separableRight?: THREE.Object3D;
      fluxTube?: THREE.Object3D;
      newMesonPair?: THREE.Object3D;
      jetCones?: THREE.Object3D[];
      weakWBoson?: THREE.Object3D;
      weakLeptons?: THREE.Object3D;
      betaFlipNode?: THREE.Mesh;
      threeGluonNode?: THREE.Object3D;
    };
    requestRender: () => void;
    resetCamera: () => void;
    zoomStep: (factor: number) => void;
  } | null>(null);

  const descriptorsRef = useRef(stageDescriptors);
  descriptorsRef.current = stageDescriptors;
  const onSelectRef = useRef(onSelectElement);
  onSelectRef.current = onSelectElement;

  // Initialize WebGL Three.js scene
  useEffect(() => {
    if (projectionMode !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 400, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    scene.fog = new THREE.FogExp2('#040814', 0.036);

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 400;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 1.8, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 14;
    controls.target.set(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.58));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.85);
    rimLight.position.set(-5, 2.5, -4);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(11, 22, 0x164e63, 0x0f172a);
    grid.position.y = -2.0;
    scene.add(grid);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (!sceneRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(sceneRef.current.interactiveMeshes, false);
      if (hits.length > 0) {
        const key = hits[0].object.userData.elementKey as string | undefined;
        if (key && descriptorsRef.current[key]) {
          onSelectRef.current(descriptorsRef.current[key]);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let resizeRafId = 0;
    let lastObsW = 0;
    let lastObsH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry || !container || disposed) return;
      const w = Math.max(Math.round(entry.contentRect.width || container.clientWidth), 240);
      const h = Math.max(Math.round(entry.contentRect.height || container.clientHeight), 240);
      if (w === lastObsW && h === lastObsH) return;
      lastObsW = w;
      lastObsH = h;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
    });
    ro.observe(container);

    sceneRef.current = {
      camera,
      controls,
      dynamicGroup,
      interactiveMeshes: [],
      animTargets: { gluonBeads: [], seaPairs: [] },
      requestRender,
      resetCamera: () => {
        camera.position.set(0, 1.8, 6.2);
        controls.target.set(0, 0, 0);
        controls.update();
        requestRender();
      },
      zoomStep: (factor: number) => {
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
        const len = offset.length();
        if (len >= 2.5 && len <= 14.0) {
          camera.position.copy(controls.target).add(offset);
          controls.update();
          requestRender();
        }
      },
    };

    requestRender();

    return () => {
      disposed = true;
      window.clearTimeout(frameId);
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      if (scene.environment === envTexture) scene.environment = null;
      envTarget?.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, [projectionMode]);

  // Effect B: Build scenario & hadron geometry ONCE per structural change
  useEffect(() => {
    if (projectionMode !== '3d' || !sceneRef.current) return;
    const ref = sceneRef.current;
    const { dynamicGroup, requestRender } = ref;

    disposeObject3D(dynamicGroup);
    dynamicGroup.clear();
    ref.interactiveMeshes = [];
    ref.animTargets = { gluonBeads: [], seaPairs: [] };

    const addQuarkNode = (
      pos: THREE.Vector3,
      slot: HadronQuarkSlot,
      elementKey: string,
      parent: THREE.Object3D = dynamicGroup,
      radius = 0.28
    ): THREE.Mesh => {
      const cHex = COLOR_CHARGE_META[slot.color].hex;
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cHex),
        emissive: new THREE.Color(cHex),
        emissiveIntensity: 0.55,
        roughness: 0.24,
        metalness: 0.18,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 20), mat);
      mesh.position.copy(pos);
      mesh.userData.elementKey = elementKey;

      // Halo ring to signify conceptual quantum wavepacket (and antiparticle ring)
      const ringMat = new THREE.MeshBasicMaterial({
        color: slot.isAnti ? 0xfbbf24 : 0x94a3b8,
        transparent: true,
        opacity: slot.isAnti ? 0.75 : 0.4,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.45, 0.018, 8, 28), ringMat);
      ring.rotation.x = Math.PI / 2.4;
      mesh.add(ring);

      parent.add(mesh);
      ref.interactiveMeshes.push(mesh);
      return mesh;
    };

    const addGluonLink = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      colorHex = '#F59E0B',
      phase = 0
    ) => {
      const tubeGeo = createGluonWaveTube(start, end, 0.11, 5, 0.026);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.userData.elementKey = 'gluon_exchange';
      dynamicGroup.add(tube);
      ref.interactiveMeshes.push(tube);

      const bead = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.1,
        })
      );
      bead.userData.elementKey = 'gluon_exchange';
      dynamicGroup.add(bead);
      ref.interactiveMeshes.push(bead);
      ref.animTargets.gluonBeads.push({ mesh: bead, start: start.clone(), end: end.clone(), phase });
    };

    if (scenarioId === 'proton_qcd' || scenarioId === 'meson_pion') {
      // Translucent conceptual confinement volume
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(effectiveFamily === 'baryon' ? 1.85 : 1.72, 28, 24),
        new THREE.MeshPhysicalMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.08,
          roughness: 0.2,
          depthWrite: false,
        })
      );
      dynamicGroup.add(shell);

      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(effectiveFamily === 'baryon' ? 1.86 : 1.73, 1)),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.2 })
      );
      dynamicGroup.add(wire);

      const positions: THREE.Vector3[] =
        effectiveFamily === 'baryon'
          ? [
              new THREE.Vector3(-0.98, 0.62, 0.15),
              new THREE.Vector3(0.98, 0.62, -0.15),
              new THREE.Vector3(0, -0.92, 0.1),
            ]
          : [new THREE.Vector3(-1.05, 0.1, 0), new THREE.Vector3(1.05, -0.1, 0)];

      effectiveSlots.forEach((slot, idx) => {
        if (positions[idx]) {
          addQuarkNode(positions[idx], slot, `quark_${idx}`);
        }
      });

      if (positions.length === 3) {
        addGluonLink(positions[0], positions[1], '#F59E0B', 0);
        addGluonLink(positions[1], positions[2], '#22D3EE', 0.33);
        addGluonLink(positions[2], positions[0], '#EC4899', 0.66);
      } else if (positions.length === 2) {
        addGluonLink(positions[0], positions[1], '#F59E0B', 0);
      }

      // Transient virtual sea q-qbar pairs (visible at stage 3)
      const seaCoords: Array<[THREE.Vector3, THREE.Vector3]> = [
        [new THREE.Vector3(-0.35, 0.08, 0.55), new THREE.Vector3(-0.08, -0.14, 0.45)],
        [new THREE.Vector3(0.32, -0.15, -0.45), new THREE.Vector3(0.56, 0.12, -0.35)],
      ];
      seaCoords.forEach(([a, b]) => {
        const pairGroup = new THREE.Group();
        const s1 = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, transparent: true, opacity: 0.78 })
        );
        s1.position.copy(a);
        const s2 = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.6, transparent: true, opacity: 0.78 })
        );
        s2.position.copy(b);
        const arc = new THREE.Mesh(
          createGluonWaveTube(a, b, 0.04, 3, 0.015),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.65 })
        );
        pairGroup.add(s1, s2, arc);
        dynamicGroup.add(pairGroup);
        ref.animTargets.seaPairs.push(pairGroup);
      });
    } else if (scenarioId === 'gluon_exchange') {
      const p1 = new THREE.Vector3(-1.6, 0.45, 0);
      const p2 = new THREE.Vector3(1.6, -0.35, 0);
      addQuarkNode(p1, { flavor: 'u', isAnti: false, color: 'r' }, 'quark_0');
      addQuarkNode(p2, { flavor: 'd', isAnti: false, color: 'g' }, 'quark_1');
      addGluonLink(p1, p2, '#F59E0B', 0);

      // 3-gluon self-interaction branch
      const selfGroup = new THREE.Group();
      const mid = new THREE.Vector3(0, 0.05, 0);
      const topBranch = new THREE.Vector3(0, 1.35, 0.25);
      const branchTube = new THREE.Mesh(
        createGluonWaveTube(mid, topBranch, 0.1, 4, 0.025),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.8 })
      );
      const vertexNode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.0 })
      );
      vertexNode.position.copy(mid);
      vertexNode.userData.elementKey = 'gluon_exchange';
      ref.interactiveMeshes.push(vertexNode);
      selfGroup.add(branchTube, vertexNode);
      dynamicGroup.add(selfGroup);
      ref.animTargets.threeGluonNode = selfGroup;
    } else if (scenarioId === 'confinement_break') {
      const leftGroup = new THREE.Group();
      addQuarkNode(new THREE.Vector3(0, 0, 0), { flavor: 'u', isAnti: false, color: 'r' }, 'quark_0', leftGroup);
      dynamicGroup.add(leftGroup);

      const rightGroup = new THREE.Group();
      addQuarkNode(new THREE.Vector3(0, 0, 0), { flavor: 'd', isAnti: true, color: 'anti_r' }, 'quark_1', rightGroup);
      dynamicGroup.add(rightGroup);

      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 1, 16),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.85,
          transparent: true,
          opacity: 0.72,
        })
      );
      tube.rotation.z = Math.PI / 2;
      tube.userData.elementKey = 'flux_tube';
      dynamicGroup.add(tube);
      ref.interactiveMeshes.push(tube);

      const newPair = new THREE.Group();
      addQuarkNode(new THREE.Vector3(-0.35, 0, 0), { flavor: 'd', isAnti: true, color: 'anti_r' }, 'quark_1', newPair, 0.22);
      addQuarkNode(new THREE.Vector3(0.35, 0, 0), { flavor: 'd', isAnti: false, color: 'r' }, 'quark_0', newPair, 0.22);
      dynamicGroup.add(newPair);

      ref.animTargets.separableLeft = leftGroup;
      ref.animTargets.separableRight = rightGroup;
      ref.animTargets.fluxTube = tube;
      ref.animTargets.newMesonPair = newPair;
    } else if (scenarioId === 'hadronization_jet') {
      // Collision vertex
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22d3ee, emissiveIntensity: 1.4 })
      );
      dynamicGroup.add(core);

      const leftParton = new THREE.Group();
      addQuarkNode(new THREE.Vector3(-1.3, 0.1, 0), { flavor: 'u', isAnti: false, color: 'r' }, 'quark_0', leftParton, 0.24);
      dynamicGroup.add(leftParton);

      const rightParton = new THREE.Group();
      addQuarkNode(new THREE.Vector3(1.3, -0.1, 0), { flavor: 'u', isAnti: true, color: 'anti_r' }, 'quark_1', rightParton, 0.24);
      dynamicGroup.add(rightParton);

      const coneL = new THREE.Group();
      const coneMeshL = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 2.5, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
      );
      coneMeshL.rotation.z = -Math.PI / 2;
      coneMeshL.position.set(-1.9, 0.08, 0);
      coneL.add(coneMeshL);

      const coneR = new THREE.Group();
      const coneMeshR = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 2.5, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
      );
      coneMeshR.rotation.z = Math.PI / 2;
      coneMeshR.position.set(1.9, -0.08, 0);
      coneR.add(coneMeshR);

      // Conceptual hadronic jet meson tracks
      for (let i = 0; i < 4; i++) {
        const ang = (i - 1.5) * 0.26;
        const pL = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-0.9, 0, 0),
            new THREE.Vector3(-3.0, Math.sin(ang) * 1.15, Math.cos(ang) * 0.35),
          ]),
          new THREE.LineBasicMaterial({ color: 0x38bdf8 })
        );
        coneL.add(pL);
        const pR = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0.9, 0, 0),
            new THREE.Vector3(3.0, Math.sin(ang) * 1.15, Math.cos(ang) * 0.35),
          ]),
          new THREE.LineBasicMaterial({ color: 0xfbbf24 })
        );
        coneR.add(pR);
      }

      dynamicGroup.add(coneL, coneR);
      ref.animTargets.jetCones = [coneL, coneR];
    } else if (scenarioId === 'weak_beta_quark') {
      // Neutron -> Proton + W- -> e- + nu_bar
      const u1 = new THREE.Vector3(-1.85, 0.65, 0);
      const d1 = new THREE.Vector3(-1.85, -0.7, 0);
      const dFlip = new THREE.Vector3(-0.75, 0, 0);
      addQuarkNode(u1, { flavor: 'u', isAnti: false, color: 'r' }, 'quark_0');
      addQuarkNode(d1, { flavor: 'd', isAnti: false, color: 'g' }, 'quark_1');
      const flipMesh = addQuarkNode(dFlip, { flavor: 'd', isAnti: false, color: 'b' }, 'quark_2');

      addGluonLink(u1, d1, '#F59E0B', 0);
      addGluonLink(u1, dFlip, '#22D3EE', 0.4);

      const wPos = new THREE.Vector3(0.65, 0.05, 0);
      const wGroup = new THREE.Group();
      const wLine = new THREE.Mesh(
        createGluonWaveTube(dFlip, wPos, 0.08, 4, 0.025),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.9 })
      );
      const wOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 1),
        new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.0 })
      );
      wOrb.position.copy(wPos);
      wOrb.userData.elementKey = 'w_boson';
      ref.interactiveMeshes.push(wOrb);
      wGroup.add(wLine, wOrb);
      dynamicGroup.add(wGroup);

      const lepGroup = new THREE.Group();
      const eLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([wPos, new THREE.Vector3(2.35, 0.95, 0)]),
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      );
      const eMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.1 })
      );
      eMesh.position.set(2.35, 0.95, 0);
      const nuLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([wPos, new THREE.Vector3(2.35, -0.85, 0)]),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 })
      );
      const nuMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 14),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.7 })
      );
      nuMesh.position.set(2.35, -0.85, 0);
      lepGroup.add(eLine, eMesh, nuLine, nuMesh);
      dynamicGroup.add(lepGroup);

      ref.animTargets.weakWBoson = wGroup;
      ref.animTargets.weakLeptons = lepGroup;
      ref.animTargets.betaFlipNode = flipMesh;
    }

    requestRender();
  }, [projectionMode, scenarioId, effectiveFamily, effectiveSlots]);

  // Effect C: O(1) timeline updates
  useEffect(() => {
    if (projectionMode !== '3d' || !sceneRef.current) return;
    const { animTargets, requestRender } = sceneRef.current;
    const p = Math.max(0, Math.min(1, timelineProgress));

    animTargets.gluonBeads.forEach((b) => {
      const t = (p * 2.2 + b.phase) % 1;
      b.mesh.position.lerpVectors(b.start, b.end, t);
      b.mesh.visible = p > 0.05;
    });

    animTargets.seaPairs.forEach((obj) => {
      obj.visible = p >= 0.58;
    });

    if (animTargets.threeGluonNode) {
      animTargets.threeGluonNode.visible = p >= 0.38;
    }

    if (
      scenarioId === 'confinement_break' &&
      animTargets.separableLeft &&
      animTargets.separableRight &&
      animTargets.fluxTube
    ) {
      const rEffective =
        typeof separationFm === 'number' ? separationFm : 0.35 + p * 1.45;
      const halfDist = 0.45 + Math.min(2.1, rEffective) * 0.95;
      const broken = rEffective >= 1.15;

      animTargets.separableLeft.position.set(-halfDist, 0, 0);
      animTargets.separableRight.position.set(halfDist, 0, 0);

      if (!broken) {
        animTargets.fluxTube.visible = true;
        animTargets.fluxTube.scale.set(1, Math.max(0.2, halfDist * 2 - 0.5), 1);
      } else {
        animTargets.fluxTube.visible = false;
      }

      if (animTargets.newMesonPair) {
        animTargets.newMesonPair.visible = broken;
      }
    }

    if (animTargets.jetCones) {
      animTargets.jetCones.forEach((c) => {
        c.visible = p >= 0.5;
      });
    }

    if (animTargets.weakWBoson && animTargets.weakLeptons && animTargets.betaFlipNode) {
      animTargets.weakWBoson.visible = p >= 0.34;
      animTargets.weakLeptons.visible = p >= 0.68;
      const mat = animTargets.betaFlipNode.material as THREE.MeshStandardMaterial;
      if (p >= 0.42) {
        // Visually highlight weak flavor flip d -> u while keeping color node intact
        mat.emissiveIntensity = 1.15;
      } else {
        mat.emissiveIntensity = 0.55;
      }
    }

    requestRender();
  }, [projectionMode, timelineProgress, scenarioId, separationFm]);

  const show2D = projectionMode === '2d' || webglUnavailable;

  const resetAllCamera = () => {
    if (!show2D) {
      sceneRef.current?.resetCamera();
    } else {
      setZoom2d(1);
      setPan2d({ x: 0, y: 0 });
    }
  };

  const handleZoom = (delta: number) => {
    if (!show2D) {
      sceneRef.current?.zoomStep(delta > 0 ? 0.85 : 1.18);
    } else {
      setZoom2d((z) => Math.max(0.65, Math.min(2.6, z + (delta > 0 ? 0.2 : -0.2))));
    }
  };

  return (
    <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 overflow-hidden">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#040814]/90 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3D / 2D Toggle */}
          <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#0A1224] p-0.5">
            <button
              type="button"
              onClick={() => onChangeProjectionMode('3d')}
              disabled={webglUnavailable}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                !show2D
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200 disabled:opacity-40'
              }`}
            >
              {isEn ? '3D WebGL' : 'Mô hình 3D'}
            </button>
            <button
              type="button"
              onClick={() => onChangeProjectionMode('2d')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                show2D
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              {isEn ? '2D Schematic' : 'Sơ đồ 2D'}
            </button>
          </div>

          {/* 3-State Visualization Mode Switcher */}
          <div className="inline-flex flex-wrap rounded-lg border border-cyan-500/20 bg-[#0A1224] p-0.5">
            {(
              ['CONCEPTUAL MODEL', 'MATHEMATICAL MODEL', 'REFERENCE DATA'] as QuarkVisualizationMode[]
            ).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeVizMode(m)}
                className={`rounded-md px-2 py-1 text-[10px] font-mono whitespace-nowrap transition-colors ${
                  vizMode === m
                    ? 'bg-violet-400/25 text-violet-200 font-semibold border border-violet-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Camera & Annotation Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAnnotations}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs whitespace-nowrap ${
              showAnnotations
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : 'border-cyan-500/20 bg-[#040814] text-slate-400'
            }`}
          >
            <Tag className="h-3 w-3" />
            <span>{isEn ? 'Annotations' : 'Chú thích'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label={isEn ? 'Zoom in' : 'Phóng to'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label={isEn ? 'Zoom out' : 'Thu nhỏ'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetAllCamera}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-300 hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isEn ? 'Reset View' : 'Đặt lại góc'}</span>
          </button>
        </div>
      </div>

      {/* Conceptual Non-Literal Warning Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
        <div className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>
            {isEn
              ? 'Conceptual QCD representation: quarks are point-like excitations without classical spherical radii or fixed trajectories.'
              : 'Mô hình trực quan khái niệm: quark là kích thích lượng tử điểm, không phải quả cầu cổ điển có bán kính hay quỹ đạo cố định.'}
          </span>
        </div>
        <span className="font-mono text-[10px] text-amber-300">CONCEPTUAL · SU(3)_c</span>
      </div>

      {/* Main Render Area */}
      <div className="relative h-[370px] w-full bg-[#040814]">
        {!show2D ? (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        ) : (
          <svg
            viewBox="0 0 800 370"
            className="h-full w-full cursor-crosshair select-none bg-[#040814]"
            onMouseDown={(e) => {
              drag2dRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                origX: pan2d.x,
                origY: pan2d.y,
              };
            }}
            onMouseMove={(e) => {
              if (!drag2dRef.current.active) return;
              setPan2d({
                x: drag2dRef.current.origX + (e.clientX - drag2dRef.current.startX),
                y: drag2dRef.current.origY + (e.clientY - drag2dRef.current.startY),
              });
            }}
            onMouseUp={() => {
              drag2dRef.current.active = false;
            }}
            onMouseLeave={() => {
              drag2dRef.current.active = false;
            }}
          >
            <g transform={`translate(${400 + pan2d.x}, ${185 + pan2d.y}) scale(${zoom2d}) translate(-400, -185)`}>
              {/* Subtle reference grid */}
              <circle cx="400" cy="185" r="145" fill="none" stroke="#164E63" strokeDasharray="4 4" strokeOpacity="0.6" />
              <line x1="60" y1="185" x2="740" y2="185" stroke="#0F172A" />

              {(scenarioId === 'proton_qcd' || scenarioId === 'meson_pion') && (() => {
                const pts =
                  effectiveFamily === 'baryon'
                    ? [
                        { x: 325, y: 125 },
                        { x: 475, y: 125 },
                        { x: 400, y: 262 },
                      ]
                    : [
                        { x: 310, y: 185 },
                        { x: 490, y: 185 },
                      ];
                return (
                  <>
                    <circle
                      cx="400"
                      cy="185"
                      r={effectiveFamily === 'baryon' ? 132 : 122}
                      fill="#0EA5E9"
                      fillOpacity="0.08"
                      stroke="#22D3EE"
                      strokeOpacity="0.35"
                    />
                    {pts.map((pt, i) => {
                      const next = pts[(i + 1) % pts.length];
                      if (pts.length === 2 && i === 1) return null;
                      return (
                        <line
                          key={`g_${i}`}
                          x1={pt.x}
                          y1={pt.y}
                          x2={next.x}
                          y2={next.y}
                          stroke="#F59E0B"
                          strokeWidth="3"
                          strokeDasharray="6 4"
                          className="cursor-pointer"
                          onClick={() => onSelectElement(stageDescriptors.gluon_exchange)}
                        />
                      );
                    })}
                    {timelineProgress >= 0.58 && (
                      <g opacity="0.85">
                        <circle cx="388" cy="185" r="8" fill="#38BDF8" />
                        <circle cx="412" cy="185" r="8" fill="#F472B6" />
                        <text x="400" y="210" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
                          sea q-q̄ + gluons
                        </text>
                      </g>
                    )}
                    {effectiveSlots.map((slot, idx) => {
                      const pt = pts[idx];
                      if (!pt) return null;
                      const q = QUARK_BY_ID[slot.flavor];
                      const cMeta = COLOR_CHARGE_META[slot.color];
                      const sym = slot.isAnti ? q.antiparticleSymbol : q.symbol;
                      const isSel = selectedElement?.id === `quark_${idx}`;
                      return (
                        <g
                          key={`q2d_${idx}`}
                          onClick={() => onSelectElement(stageDescriptors[`quark_${idx}`])}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSel ? 26 : 22}
                            fill={cMeta.hex}
                            fillOpacity="0.9"
                            stroke={slot.isAnti ? '#FBBF24' : '#040814'}
                            strokeWidth={isSel ? 3 : 2}
                          />
                          <text x={pt.x} y={pt.y + 4} textAnchor="middle" fill="#040814" fontWeight="bold" fontSize="14">
                            {sym}
                          </text>
                          <text x={pt.x} y={pt.y + 38} textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="monospace">
                            {cMeta.shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}

              {scenarioId === 'gluon_exchange' && (
                <>
                  <line
                    x1="240"
                    y1="215"
                    x2="560"
                    y2="215"
                    stroke="#F59E0B"
                    strokeWidth="4"
                    strokeDasharray="8 5"
                    onClick={() => onSelectElement(stageDescriptors.gluon_exchange)}
                    className="cursor-pointer"
                  />
                  {timelineProgress >= 0.38 && (
                    <line
                      x1="400"
                      y1="215"
                      x2="400"
                      y2="85"
                      stroke="#22D3EE"
                      strokeWidth="3.5"
                      strokeDasharray="6 4"
                      onClick={() => onSelectElement(stageDescriptors.gluon_exchange)}
                      className="cursor-pointer"
                    />
                  )}
                  <circle cx="240" cy="215" r="24" fill="#EF4444" onClick={() => onSelectElement(stageDescriptors.quark_0)} className="cursor-pointer" />
                  <text x="240" y="220" textAnchor="middle" fill="#fff" fontWeight="bold">u (r)</text>
                  <circle cx="560" cy="215" r="24" fill="#10B981" onClick={() => onSelectElement(stageDescriptors.quark_1)} className="cursor-pointer" />
                  <text x="560" y="220" textAnchor="middle" fill="#040814" fontWeight="bold">d (g)</text>
                  <text x="400" y="242" textAnchor="middle" fill="#FCD34D" fontSize="11" fontFamily="monospace">
                    g (rḡ) · 3-gluon self-coupling
                  </text>
                </>
              )}

              {scenarioId === 'confinement_break' && (() => {
                const rEff = typeof separationFm === 'number' ? separationFm : 0.35 + timelineProgress * 1.45;
                const broken = rEff >= 1.15;
                const dx = Math.min(220, 45 + rEff * 95);
                return (
                  <>
                    {!broken ? (
                      <rect
                        x={400 - dx}
                        y="175"
                        width={dx * 2}
                        height="20"
                        rx="10"
                        fill="#F59E0B"
                        fillOpacity="0.6"
                        onClick={() => onSelectElement(stageDescriptors.flux_tube)}
                        className="cursor-pointer"
                      />
                    ) : (
                      <>
                        <rect x={400 - dx} y="178" width="90" height="14" rx="7" fill="#F59E0B" fillOpacity="0.55" />
                        <rect x={400 + dx - 90} y="178" width="90" height="14" rx="7" fill="#F59E0B" fillOpacity="0.55" />
                        <circle cx={400 - dx + 90} cy="185" r="16" fill="#06B6D4" />
                        <text x={400 - dx + 90} y="190" textAnchor="middle" fill="#040814" fontSize="12" fontWeight="bold">d̄</text>
                        <circle cx={400 + dx - 90} cy="185" r="16" fill="#EF4444" />
                        <text x={400 + dx - 90} y="190" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">d</text>
                      </>
                    )}
                    <circle cx={400 - dx} cy="185" r="22" fill="#EF4444" onClick={() => onSelectElement(stageDescriptors.quark_0)} className="cursor-pointer" />
                    <text x={400 - dx} y="190" textAnchor="middle" fill="#fff" fontWeight="bold">u</text>
                    <circle cx={400 + dx} cy="185" r="22" fill="#06B6D4" onClick={() => onSelectElement(stageDescriptors.quark_1)} className="cursor-pointer" />
                    <text x={400 + dx} y="190" textAnchor="middle" fill="#040814" fontWeight="bold">d̄</text>
                    <text x="400" y="245" textAnchor="middle" fill="#FDE68A" fontSize="11" fontFamily="monospace">
                      r = {rEff.toFixed(2)} fm · {broken ? (isEn ? 'String Broken → 2 Color-Neutral Hadrons' : 'Đứt dây → 2 Hadron trung hòa màu') : (isEn ? 'Flux Tube Stretching' : 'Đang kéo giãn ống thông lượng')}
                    </text>
                  </>
                );
              })()}

              {scenarioId === 'hadronization_jet' && (
                <>
                  <circle cx="400" cy="185" r="12" fill="#22D3EE" />
                  <polygon points="400,185 130,90 130,280" fill="#22D3EE" fillOpacity={timelineProgress >= 0.5 ? 0.16 : 0.05} />
                  <polygon points="400,185 670,90 670,280" fill="#F59E0B" fillOpacity={timelineProgress >= 0.5 ? 0.16 : 0.05} />
                  <circle cx="290" cy="185" r="18" fill="#EF4444" />
                  <text x="290" y="190" textAnchor="middle" fill="#fff" fontWeight="bold">q</text>
                  <circle cx="510" cy="185" r="18" fill="#06B6D4" />
                  <text x="510" y="190" textAnchor="middle" fill="#040814" fontWeight="bold">q̄</text>
                  {timelineProgress >= 0.5 && (
                    <>
                      <text x="155" y="135" fill="#7DD3FC" fontSize="11" fontFamily="monospace">π⁺, π⁰, K</text>
                      <text x="595" y="135" fill="#FCD34D" fontSize="11" fontFamily="monospace">π⁻, p, π⁰</text>
                    </>
                  )}
                </>
              )}

              {scenarioId === 'weak_beta_quark' && (
                <>
                  <circle cx="220" cy="130" r="20" fill="#EF4444" />
                  <text x="220" y="135" textAnchor="middle" fill="#fff" fontWeight="bold">u</text>
                  <circle cx="220" cy="245" r="20" fill="#10B981" />
                  <text x="220" y="250" textAnchor="middle" fill="#040814" fontWeight="bold">d</text>
                  <circle cx="330" cy="185" r="22" fill="#3B82F6" />
                  <text x="330" y="190" textAnchor="middle" fill="#fff" fontWeight="bold">
                    {timelineProgress >= 0.42 ? 'u' : 'd'}
                  </text>
                  {timelineProgress >= 0.34 && (
                    <g onClick={() => onSelectElement(stageDescriptors.w_boson)} className="cursor-pointer">
                      <line x1="352" y1="185" x2="495" y2="185" stroke="#A855F7" strokeWidth="3.5" strokeDasharray="6 4" />
                      <circle cx="495" cy="185" r="16" fill="#A855F7" />
                      <text x="495" y="190" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">W⁻</text>
                    </g>
                  )}
                  {timelineProgress >= 0.68 && (
                    <>
                      <line x1="511" y1="185" x2="645" y2="115" stroke="#38BDF8" strokeWidth="2.5" />
                      <circle cx="645" cy="115" r="14" fill="#38BDF8" />
                      <text x="645" y="120" textAnchor="middle" fill="#040814" fontSize="11" fontWeight="bold">e⁻</text>
                      <line x1="511" y1="185" x2="645" y2="255" stroke="#94A3B8" strokeWidth="2" strokeDasharray="4 4" />
                      <circle cx="645" cy="255" r="11" fill="#94A3B8" />
                      <text x="645" y="259" textAnchor="middle" fill="#040814" fontSize="10" fontWeight="bold">ν̄ₑ</text>
                    </>
                  )}
                </>
              )}
            </g>
          </svg>
        )}

        {/* Mode-Specific Scientific Overlay */}
        {showAnnotations && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-lg border border-cyan-500/30 bg-[#0A1224]/92 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-cyan-200">
                {isEn ? activeStage.title.en : activeStage.title.vi}
              </span>
              <span className="font-mono text-[10px] text-violet-300">{vizMode}</span>
            </div>
            <p className="mt-1 text-slate-300 leading-relaxed">
              {vizMode === 'CONCEPTUAL MODEL'
                ? isEn
                  ? activeStage.conceptualSummary.en
                  : activeStage.conceptualSummary.vi
                : vizMode === 'MATHEMATICAL MODEL'
                  ? isEn
                    ? activeStage.mathematicalSummary.en
                    : activeStage.mathematicalSummary.vi
                  : isEn
                    ? activeStage.referenceSummary.en
                    : activeStage.referenceSummary.vi}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Step-by-Step Timeline & Playback Strip */}
      <div className="border-t border-cyan-500/20 bg-[#040814]/90 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] hover:bg-cyan-300 whitespace-nowrap"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? (isEn ? 'Pause' : 'Tạm dừng') : isEn ? 'Play' : 'Chạy'}</span>
            </button>
            <button
              type="button"
              onClick={onResetTimeline}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-2.5 text-xs text-slate-300 hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isEn ? 'Reset' : 'Đặt lại'}</span>
            </button>
          </div>

          <div className="flex flex-1 min-w-[160px] items-center gap-2">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={timelineProgress}
              onChange={(e) => onChangeTimeline(Number(e.target.value))}
              aria-label={isEn ? 'Interaction timeline' : 'Tiến trình tương tác'}
              className="h-1.5 w-full accent-cyan-400 cursor-pointer"
            />
            <span className="font-mono text-xs text-cyan-200 tabular-nums w-10 text-right">
              {Math.round(timelineProgress * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {activeScenario.stages.map((st, idx) => {
              const isCurrent = activeStage.stageIndex === st.stageIndex;
              const targetProgress = Math.min(0.98, (st.progressRange[0] + st.progressRange[1]) / 2);
              return (
                <button
                  key={st.stageIndex}
                  type="button"
                  onClick={() => onChangeTimeline(targetProgress)}
                  className={`rounded-md px-2 py-1 text-[11px] font-mono whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/50'
                      : 'border border-cyan-500/20 bg-[#0A1224] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? `Step ${idx + 1}` : `Bước ${idx + 1}`}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
