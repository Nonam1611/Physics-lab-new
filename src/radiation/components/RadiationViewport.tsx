import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObject3DTree,
} from '../../shared/threeUtils';
import type {
  SimulationEvent,
  SimulationResult,
  VisualizationLayerSettings,
} from '../types';

export type ViewportProjectionMode = '3d' | '2d';

interface RadiationViewportProps {
  result: SimulationResult;
  comparisonResult: SimulationResult | null;
  projectionMode: ViewportProjectionMode;
  onChangeProjectionMode: (mode: ViewportProjectionMode) => void;
  timelineProgress: number; // 0..1
  layers: VisualizationLayerSettings;
  selectedEventId: string | null;
  onSelectEvent: (ev: SimulationEvent | null) => void;
  isPlaying: boolean;
  lang: 'vi' | 'en';
}

const SLAB_WORLD_WIDTH = 6.4; // x in [-3.2, +3.2]
const SLAB_WORLD_HEIGHT = 3.2;
const SLAB_WORLD_DEPTH = 2.6;

const disposeObject3D = disposeObject3DTree;

function mechanismColorHex(mech: string): string {
  switch (mech) {
    case 'ionization':
      return '#F59E0B';
    case 'excitation':
      return '#FBBF24';
    case 'nuclear_stopping':
      return '#EF4444';
    case 'bremsstrahlung':
      return '#F472B6';
    case 'positron_annihilation':
      return '#C084FC';
    case 'photoelectric':
      return '#FB7185';
    case 'compton':
      return '#22D3EE';
    case 'pair_production':
      return '#A855F7';
    case 'elastic_scattering':
      return '#34D399';
    case 'inelastic_scattering':
      return '#2DD4BF';
    case 'neutron_capture':
      return '#F59E0B';
    case 'neutron_reaction':
      return '#FB923C';
    default:
      return '#38BDF8';
  }
}

function mapCmToWorld(
  posCm: [number, number, number],
  thicknessCm: number
): THREE.Vector3 {
  const safeT = Math.max(1e-6, thicknessCm);
  const nx = (posCm[0] / safeT - 0.5) * SLAB_WORLD_WIDTH;
  const scaleYZ = SLAB_WORLD_WIDTH / safeT;
  const ny = THREE.MathUtils.clamp(posCm[1] * scaleYZ, -1.45, 1.45);
  const nz = THREE.MathUtils.clamp(posCm[2] * scaleYZ, -1.15, 1.15);
  return new THREE.Vector3(nx, ny, nz);
}

export function RadiationViewport({
  result,
  comparisonResult,
  projectionMode,
  onChangeProjectionMode,
  timelineProgress,
  layers,
  selectedEventId,
  onSelectEvent,
  lang,
}: RadiationViewportProps) {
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

  const sceneRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    slabGroup: THREE.Group;
    trackGroup: THREE.Group;
    pointsGroup: THREE.Group;
    ionGroup: THREE.Group;
    doseGroup: THREE.Group;
    latticeGroup: THREE.Group;
    headMesh: THREE.Mesh;
    requestRender: () => void;
    resetCamera: () => void;
    zoomStep: (factor: number) => void;
  } | null>(null);

  const visibleEvents = useMemo(() => {
    if (result.events.length === 0) return [];
    const t = Math.max(0, Math.min(1, timelineProgress));
    return result.events.filter((ev) => ev.pathFraction <= t + 1e-6);
  }, [result.events, timelineProgress]);

  const activeEvent = useMemo(() => {
    if (selectedEventId) {
      return result.events.find((e) => e.id === selectedEventId) ?? null;
    }
    return visibleEvents.length > 0 ? visibleEvents[visibleEvents.length - 1] : null;
  }, [selectedEventId, result.events, visibleEvents]);

  // Build world polyline points for the track
  const worldTrackPoints = useMemo(() => {
    const t = result.params.thicknessCm;
    const pts: THREE.Vector3[] = [new THREE.Vector3(-4.35, 0, 0), new THREE.Vector3(-SLAB_WORLD_WIDTH / 2, 0, 0)];
    for (const ev of result.events) {
      pts.push(mapCmToWorld(ev.positionCm, t));
    }
    if (result.deposition.transmitted) {
      const lastY = pts[pts.length - 1].y;
      const lastZ = pts[pts.length - 1].z;
      pts.push(new THREE.Vector3(SLAB_WORLD_WIDTH / 2 + 1.05, lastY, lastZ));
    }
    return pts;
  }, [result]);

  // Initialize Three.js WebGL Stage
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
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    scene.fog = new THREE.FogExp2('#040814', 0.032);

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0.4, 3.1, 8.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 18;
    controls.target.set(0, 0, 0);

    // Three-point studio lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.55));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.85);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    // Subtle scientific stage floor grid
    const grid = new THREE.GridHelper(14, 28, 0x164e63, 0x0f172a);
    grid.position.y = -SLAB_WORLD_HEIGHT / 2 - 0.35;
    scene.add(grid);

    // Emitter nozzle (left side)
    const emitterGroup = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.75, 20),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.3 })
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-4.65, 0, 0);
    emitterGroup.add(barrel);

    const apertureRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.03, 12, 24),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 1.2,
        roughness: 0.25,
      })
    );
    apertureRing.rotation.y = Math.PI / 2;
    apertureRing.position.set(-4.27, 0, 0);
    emitterGroup.add(apertureRing);
    scene.add(emitterGroup);

    const slabGroup = new THREE.Group();
    const latticeGroup = new THREE.Group();
    const doseGroup = new THREE.Group();
    const trackGroup = new THREE.Group();
    const pointsGroup = new THREE.Group();
    const ionGroup = new THREE.Group();
    scene.add(slabGroup, latticeGroup, doseGroup, trackGroup, pointsGroup, ionGroup);

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    scene.add(headMesh);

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

    // Raycaster for clicking interaction points
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pointsGroup.children, true);
      if (hits.length > 0) {
        const ev = hits[0].object.userData.eventData as SimulationEvent | undefined;
        if (ev) onSelectEvent(ev);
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
      slabGroup,
      trackGroup,
      pointsGroup,
      ionGroup,
      doseGroup,
      latticeGroup,
      headMesh,
      requestRender,
      resetCamera: () => {
        camera.position.set(0.4, 3.1, 8.6);
        controls.target.set(0, 0, 0);
        controls.update();
        requestRender();
      },
      zoomStep: (factor: number) => {
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
        const len = offset.length();
        if (len >= 3.0 && len <= 18.0) {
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
  }, [projectionMode, onSelectEvent]);

  const trackCurveRef = useRef<{
    curve: THREE.CatmullRomCurve3 | null;
    tubeGeo: THREE.TubeGeometry | null;
    tubularSegments: number;
    radialSegments: number;
  }>({ curve: null, tubeGeo: null, tubularSegments: 96, radialSegments: 8 });

  // Effect A: Rebuild target slab & material lattice ONLY when simulation/material/structure toggle changes
  useEffect(() => {
    if (projectionMode !== '3d' || !sceneRef.current) return;
    const { slabGroup, latticeGroup, requestRender } = sceneRef.current;

    disposeObject3D(slabGroup);
    slabGroup.clear();
    disposeObject3D(latticeGroup);
    latticeGroup.clear();

    const slabGeo = new THREE.BoxGeometry(SLAB_WORLD_WIDTH, SLAB_WORLD_HEIGHT, SLAB_WORLD_DEPTH);
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(result.material.colorHex),
      transparent: true,
      opacity: 0.16,
      roughness: 0.28,
      metalness: 0.12,
      depthWrite: false,
    });
    slabGroup.add(new THREE.Mesh(slabGeo, slabMat));

    const edgeGeo = new THREE.EdgesGeometry(slabGeo);
    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(result.material.colorHex),
      transparent: true,
      opacity: 0.72,
    });
    slabGroup.add(new THREE.LineSegments(edgeGeo, edgeMat));

    if (comparisonResult) {
      const compEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(
          new THREE.BoxGeometry(SLAB_WORLD_WIDTH * 1.01, SLAB_WORLD_HEIGHT * 1.03, SLAB_WORLD_DEPTH * 1.03)
        ),
        new THREE.LineBasicMaterial({
          color: new THREE.Color(comparisonResult.material.colorHex),
          transparent: true,
          opacity: 0.55,
        })
      );
      slabGroup.add(compEdges);
    }

    if (layers.materialStructure) {
      const nx = 9;
      const ny = 5;
      const nz = 4;
      const count = nx * ny * nz;
      const atomGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const atomMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(result.material.colorHex),
        roughness: 0.35,
        metalness: 0.4,
        transparent: true,
        opacity: 0.45,
      });
      const inst = new THREE.InstancedMesh(atomGeo, atomMat, count);
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          for (let iz = 0; iz < nz; iz++) {
            dummy.position.set(
              -SLAB_WORLD_WIDTH / 2 + 0.36 + (ix / (nx - 1)) * (SLAB_WORLD_WIDTH - 0.72),
              -SLAB_WORLD_HEIGHT / 2 + 0.32 + (iy / (ny - 1)) * (SLAB_WORLD_HEIGHT - 0.64),
              -SLAB_WORLD_DEPTH / 2 + 0.32 + (iz / (nz - 1)) * (SLAB_WORLD_DEPTH - 0.64)
            );
            dummy.updateMatrix();
            inst.setMatrixAt(idx++, dummy.matrix);
          }
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      latticeGroup.add(inst);
    }

    requestRender();
  }, [projectionMode, result.material, result.params.thicknessCm, comparisonResult, layers.materialStructure]);

  // Effect B: Build dose bins, full particle track tube, event markers, and ionization clusters once per run/layer change
  useEffect(() => {
    if (projectionMode !== '3d' || !sceneRef.current) return;
    const { doseGroup, trackGroup, pointsGroup, ionGroup, requestRender } = sceneRef.current;

    disposeObject3D(doseGroup);
    doseGroup.clear();
    disposeObject3D(trackGroup);
    trackGroup.clear();
    disposeObject3D(pointsGroup);
    pointsGroup.clear();
    disposeObject3D(ionGroup);
    ionGroup.clear();
    trackCurveRef.current = { curve: null, tubeGeo: null, tubularSegments: 96, radialSegments: 8 };

    // Energy Deposition Depth Bins
    if (layers.energyDeposition && result.deposition.depthBins.length > 0) {
      const bins = result.deposition.depthBins;
      const maxDep = Math.max(1e-9, ...bins.map((b) => b.depositedMeV));
      const binW = SLAB_WORLD_WIDTH / bins.length;
      bins.forEach((b, idx) => {
        if (b.depositedMeV <= 0) return;
        const norm = Math.min(1, b.depositedMeV / maxDep);
        const h = Math.max(0.06, norm * 1.15);
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(binW * 0.86, h, SLAB_WORLD_DEPTH * 0.52),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color().lerpColors(new THREE.Color('#0EA5E9'), new THREE.Color('#F59E0B'), norm),
            emissive: new THREE.Color('#F59E0B'),
            emissiveIntensity: norm * 0.55,
            transparent: true,
            opacity: 0.22 + norm * 0.45,
            roughness: 0.4,
          })
        );
        box.position.set(
          -SLAB_WORLD_WIDTH / 2 + (idx + 0.5) * binW,
          -SLAB_WORLD_HEIGHT / 2 + h / 2 + 0.04,
          0
        );
        box.userData.binIdx = idx;
        doseGroup.add(box);
      });
    }

    // Primary Particle Track & Secondaries
    const pColor = new THREE.Color(result.particle.colorHex);
    if (worldTrackPoints.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(worldTrackPoints, false, 'catmullrom', 0.08);
      const tubularSegments = 96;
      const radialSegments = 8;
      let tubeGeo: THREE.TubeGeometry | null = null;

      if (layers.particleTrack) {
        tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.042, radialSegments, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: pColor,
          emissive: pColor,
          emissiveIntensity: 0.75,
          roughness: 0.25,
        });
        trackGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        result.secondaryTracks.forEach((sec) => {
          const orig = mapCmToWorld(sec.originCm, result.params.thicknessCm);
          const end = mapCmToWorld(sec.endCm, result.params.thicknessCm);
          if (orig.distanceTo(end) < 0.02) return;
          const lineGeo = new THREE.BufferGeometry().setFromPoints([orig, end]);
          const lineMat = new THREE.LineBasicMaterial({
            color: new THREE.Color(sec.colorHex),
            transparent: true,
            opacity: 0.85,
          });
          const line = new THREE.Line(lineGeo, lineMat);
          line.userData.isSecondary = true;
          trackGroup.add(line);
        });
      }

      trackCurveRef.current = { curve, tubeGeo, tubularSegments, radialSegments };
    }

    // Interaction Points & Ionization Events (sharing lightweight geometry)
    const sharedMarkerGeo = new THREE.OctahedronGeometry(0.092, 0);
    const sharedIonGeo = new THREE.SphereGeometry(0.028, 6, 6);
    const sharedIonMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.72,
    });

    result.events.forEach((ev) => {
      const pos = mapCmToWorld(ev.positionCm, result.params.thicknessCm);
      const c = new THREE.Color(mechanismColorHex(ev.mechanism));

      if (layers.interactionPoints) {
        const marker = new THREE.Mesh(
          sharedMarkerGeo,
          new THREE.MeshStandardMaterial({
            color: c,
            emissive: c,
            emissiveIntensity: 0.8,
            roughness: 0.25,
          })
        );
        marker.position.copy(pos);
        marker.userData.eventData = ev;
        marker.userData.pathFraction = ev.pathFraction;
        pointsGroup.add(marker);
      }

      if (layers.ionizationEvents && ev.ionizationClusterCount > 0) {
        const clusters = Math.min(8, ev.ionizationClusterCount);
        for (let k = 0; k < clusters; k++) {
          const angle = (k / clusters) * Math.PI * 2 + ev.stepIndex * 0.7;
          const r = 0.11 + (k % 3) * 0.06;
          const ion = new THREE.Mesh(sharedIonGeo, sharedIonMat);
          ion.position.set(
            pos.x + Math.cos(angle) * r * 0.4,
            pos.y + Math.sin(angle) * r,
            pos.z + Math.cos(angle * 1.3) * r * 0.7
          );
          ion.userData.pathFraction = ev.pathFraction;
          ionGroup.add(ion);
        }
      }
    });

    requestRender();
  }, [
    projectionMode,
    result,
    layers.energyDeposition,
    layers.particleTrack,
    layers.interactionPoints,
    layers.ionizationEvents,
    worldTrackPoints,
  ]);

  // Effect C: O(1) timeline & selection updates without allocating or disposing WebGL geometries
  useEffect(() => {
    if (projectionMode !== '3d' || !sceneRef.current) return;
    const { doseGroup, trackGroup, pointsGroup, ionGroup, headMesh, requestRender } = sceneRef.current;

    const safeProgress = Math.max(0, Math.min(1, Number.isFinite(timelineProgress) ? timelineProgress : 1));
    const binsCount = Math.max(1, result.deposition.depthBins.length);
    const activeIdxMax = Math.floor(safeProgress * binsCount);

    doseGroup.children.forEach((child) => {
      const idx = child.userData.binIdx as number | undefined;
      if (typeof idx === 'number') {
        child.visible = idx <= activeIdxMax;
      }
    });

    const { curve, tubeGeo, tubularSegments, radialSegments } = trackCurveRef.current;
    if (tubeGeo) {
      const segs = Math.max(0, Math.min(tubularSegments, Math.floor(safeProgress * tubularSegments)));
      tubeGeo.setDrawRange(0, segs * radialSegments * 6);
    }
    trackGroup.children.forEach((child) => {
      if (child.userData.isSecondary) {
        child.visible = safeProgress > 0.35;
      }
    });

    const pColor = new THREE.Color(result.particle.colorHex);
    let headPos = (worldTrackPoints[0] ?? new THREE.Vector3(-SLAB_WORLD_WIDTH / 2, 0, 0)).clone();
    if (curve) {
      headPos = curve.getPointAt(safeProgress);
    }
    headMesh.position.copy(headPos);
    (headMesh.material as THREE.MeshStandardMaterial).color.copy(pColor);
    (headMesh.material as THREE.MeshStandardMaterial).emissive.copy(pColor);
    headMesh.visible = safeProgress > 0.005;

    pointsGroup.children.forEach((child) => {
      const pf = (child.userData.pathFraction as number) ?? 0;
      const ev = child.userData.eventData as SimulationEvent | undefined;
      child.visible = pf <= safeProgress + 1e-6;
      const isSelected = Boolean(ev && selectedEventId === ev.id);
      child.scale.setScalar(isSelected ? 1.5 : 1.0);
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = isSelected ? 1.45 : 0.8;
      }
    });

    ionGroup.children.forEach((child) => {
      const pf = (child.userData.pathFraction as number) ?? 0;
      child.visible = pf <= safeProgress + 1e-6;
    });

    requestRender();
  }, [projectionMode, result, timelineProgress, selectedEventId, worldTrackPoints]);

  // 2D Cross-Section SVG Helper mapping
  const mapCmTo2DSvg = (posCm: [number, number, number]) => {
    const safeT = Math.max(1e-6, result.params.thicknessCm);
    const x = 140 + (posCm[0] / safeT) * 520;
    const scaleY = 520 / safeT;
    const y = THREE.MathUtils.clamp(210 - posCm[1] * scaleY, 45, 375);
    return { x, y };
  };

  const resetAllCamera = () => {
    if (projectionMode === '3d') {
      sceneRef.current?.resetCamera();
    } else {
      setZoom2d(1);
      setPan2d({ x: 0, y: 0 });
    }
  };

  const handleZoom = (delta: number) => {
    if (projectionMode === '3d') {
      sceneRef.current?.zoomStep(delta > 0 ? 0.85 : 1.18);
    } else {
      setZoom2d((z) => Math.max(0.6, Math.min(3.0, z + (delta > 0 ? 0.2 : -0.2))));
    }
  };

  const show2D = projectionMode === '2d' || webglUnavailable;

  return (
    <div className="relative flex h-[430px] w-full flex-col overflow-hidden rounded-xl border border-cyan-500/25 bg-[#040814]">
      {/* Top Floating Viewport Toolbar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A1224]/90 px-3 py-2 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
            <button
              type="button"
              onClick={() => onChangeProjectionMode('3d')}
              disabled={webglUnavailable}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                !show2D
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200 disabled:opacity-40'
              }`}
            >
              {isEn ? '3D WebGL' : 'Không gian 3D'}
            </button>
            <button
              type="button"
              onClick={() => onChangeProjectionMode('2d')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                show2D
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              {isEn ? '2D Projection' : 'Chiếu 2D'}
            </button>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
            {result.material.formula} · {result.params.thicknessCm} cm ·{' '}
            <span className="text-amber-300">ILLUSTRATIVE 3D/2D</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            title={isEn ? 'Zoom in' : 'Phóng to'}
            aria-label={isEn ? 'Zoom in' : 'Phóng to'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            title={isEn ? 'Zoom out' : 'Thu nhỏ'}
            aria-label={isEn ? 'Zoom out' : 'Thu nhỏ'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetAllCamera}
            title={isEn ? 'Reset camera' : 'Đặt lại góc nhìn'}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-xs text-slate-300 hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isEn ? 'Reset' : 'Đặt lại'}</span>
          </button>
        </div>
      </div>

      {/* Main Viewport Canvas / 2D SVG */}
      <div className="relative flex-1 overflow-hidden">
        {!show2D ? (
          <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        ) : (
          <svg
            viewBox="0 0 800 420"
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
            <g transform={`translate(${400 + pan2d.x}, ${210 + pan2d.y}) scale(${zoom2d}) translate(-400, -210)`}>
              {/* Background ruler grid */}
              <line x1="140" y1="35" x2="140" y2="385" stroke="#1E3A5F" strokeDasharray="3 3" />
              <line x1="660" y1="35" x2="660" y2="385" stroke="#1E3A5F" strokeDasharray="3 3" />
              <line x1="30" y1="210" x2="770" y2="210" stroke="#0F172A" />

              {/* Slab cross-section */}
              <rect
                x="140"
                y="60"
                width="520"
                height="300"
                rx="4"
                fill={result.material.colorHex}
                fillOpacity="0.12"
                stroke={result.material.colorHex}
                strokeWidth="1.5"
              />

              {/* Material Structure dots */}
              {layers.materialStructure &&
                Array.from({ length: 12 }).map((_, ix) =>
                  Array.from({ length: 6 }).map((__, iy) => (
                    <circle
                      key={`${ix}_${iy}`}
                      cx={162 + ix * 43}
                      cy={85 + iy * 50}
                      r="2.6"
                      fill={result.material.colorHex}
                      fillOpacity="0.32"
                    />
                  ))
                )}

              {/* Energy Deposition depth histogram */}
              {layers.energyDeposition &&
                (() => {
                  const bins = result.deposition.depthBins;
                  const maxDep = Math.max(1e-9, ...bins.map((b) => b.depositedMeV));
                  const activeMax = Math.floor(timelineProgress * bins.length);
                  const w = 520 / bins.length;
                  return bins.map((b, idx) => {
                    if (idx > activeMax || b.depositedMeV <= 0) return null;
                    const norm = Math.min(1, b.depositedMeV / maxDep);
                    const h = Math.max(3, norm * 90);
                    return (
                      <rect
                        key={idx}
                        x={140 + idx * w + 1}
                        y={360 - h}
                        width={Math.max(2, w - 2)}
                        height={h}
                        fill="#F59E0B"
                        fillOpacity={0.18 + norm * 0.45}
                      />
                    );
                  });
                })()}

              {/* Radiation Emitter */}
              <rect x="42" y="196" width="44" height="28" rx="4" fill="#1E293B" stroke="#22D3EE" strokeWidth="1.2" />
              <text x="64" y="214" textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="monospace">
                {result.particle.symbol.split(' ')[0]}
              </text>

              {/* Particle Track */}
              {layers.particleTrack &&
                (() => {
                  const pts2d = [{ x: 86, y: 210 }, { x: 140, y: 210 }];
                  result.events.forEach((ev) => pts2d.push(mapCmTo2DSvg(ev.positionCm)));
                  if (result.deposition.transmitted) {
                    const last = pts2d[pts2d.length - 1];
                    pts2d.push({ x: 740, y: last.y });
                  }
                  const safeProgress2d = Math.max(0, Math.min(1, Number.isFinite(timelineProgress) ? timelineProgress : 1));
                  const n = pts2d.length;
                  const f = safeProgress2d * Math.max(0, n - 1);
                  const full = Math.max(0, Math.min(n - 1, Math.floor(f)));
                  const rem = Math.max(0, Math.min(1, f - full));
                  const sliced = pts2d.slice(0, full + 1);
                  if (full < n - 1 && pts2d[full] && pts2d[full + 1]) {
                    sliced.push({
                      x: pts2d[full].x + (pts2d[full + 1].x - pts2d[full].x) * rem,
                      y: pts2d[full].y + (pts2d[full + 1].y - pts2d[full].y) * rem,
                    });
                  }
                  const pathD = sliced.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  const head = sliced[sliced.length - 1] ?? pts2d[0];
                  return (
                    <>
                      <path d={pathD} fill="none" stroke={result.particle.colorHex} strokeWidth="2.5" />
                      {timelineProgress > 0.35 &&
                        result.secondaryTracks.map((sec) => {
                          const o = mapCmTo2DSvg(sec.originCm);
                          const e = mapCmTo2DSvg(sec.endCm);
                          return (
                            <line
                              key={sec.id}
                              x1={o.x}
                              y1={o.y}
                              x2={e.x}
                              y2={e.y}
                              stroke={sec.colorHex}
                              strokeWidth="1.4"
                              strokeDasharray="4 3"
                            />
                          );
                        })}
                      {timelineProgress > 0.01 && (
                        <circle cx={head.x} cy={head.y} r="5.5" fill={result.particle.colorHex} />
                      )}
                    </>
                  );
                })()}

              {/* Ionization & Interaction Points */}
              {visibleEvents.map((ev) => {
                const p = mapCmTo2DSvg(ev.positionCm);
                const c = mechanismColorHex(ev.mechanism);
                const isSel = selectedEventId === ev.id;
                return (
                  <g key={ev.id} onClick={() => onSelectEvent(ev)} className="cursor-pointer">
                    {layers.ionizationEvents &&
                      Array.from({ length: Math.min(5, ev.ionizationClusterCount) }).map((_, k) => (
                        <circle
                          key={k}
                          cx={p.x + Math.cos(k * 1.4) * 9}
                          cy={p.y + Math.sin(k * 1.4) * 9}
                          r="2.1"
                          fill="#FEF08A"
                          fillOpacity="0.75"
                        />
                      ))}
                    {layers.interactionPoints && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isSel ? 6.5 : 4.2}
                        fill={c}
                        stroke="#040814"
                        strokeWidth="1.2"
                      />
                    )}
                  </g>
                );
              })}

              {/* 2D Labels */}
              {layers.labels && (
                <>
                  <text x="144" y="52" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                    x = 0 cm
                  </text>
                  <text x="660" y="52" textAnchor="end" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                    x = {result.params.thicknessCm} cm ({result.material.formula})
                  </text>
                </>
              )}
            </g>
          </svg>
        )}

        {/* Layer: Labels & Scientific Annotations (Semantic DOM Overlays) */}
        {layers.labels && (
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col gap-1 text-[11px] font-mono">
            <div className="rounded-lg border border-cyan-500/25 bg-[#0A1224]/85 px-2.5 py-1 text-cyan-200 backdrop-blur-sm">
              {result.particle.symbol} · E₀ = {result.params.energyMeV < 0.001 ? `${(result.params.energyMeV * 1e6).toFixed(2)} eV` : `${result.params.energyMeV.toFixed(3)} MeV`}
            </div>
            {comparisonResult && (
              <div className="rounded-lg border border-amber-400/35 bg-[#0A1224]/85 px-2.5 py-1 text-amber-200 backdrop-blur-sm">
                vs {comparisonResult.material.formula} ({isEn ? 'Compare Active' : 'Đang so sánh'})
              </div>
            )}
          </div>
        )}

        {layers.scientificAnnotations && activeEvent && (
          <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-[#0A1224]/90 px-3 py-2 text-xs backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: mechanismColorHex(activeEvent.mechanism) }}
              />
              <span className="font-semibold text-cyan-100">
                #{activeEvent.stepIndex + 1}: {isEn ? activeEvent.mechanismLabel.en : activeEvent.mechanismLabel.vi}
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                x = {activeEvent.positionCm[0].toFixed(4)} cm · E: {activeEvent.preEnergyMeV.toFixed(3)} → {activeEvent.postEnergyMeV.toFixed(3)} MeV
              </span>
              {activeEvent.secondaryDescription && (
                <span className="text-[11px] text-amber-300">
                  {isEn ? activeEvent.secondaryDescription.en : activeEvent.secondaryDescription.vi}
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] text-cyan-300">
              {activeEvent.modelFidelity} · {activeEvent.status}
            </span>
          </div>
        )}

        {webglUnavailable && (
          <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border border-amber-400/40 bg-[#0A1224]/90 px-2.5 py-1 text-[11px] text-amber-300">
            {isEn ? 'WebGL unavailable — 2D Projection active' : 'WebGL không khả dụng — Đang hiển thị Chiếu 2D'}
          </div>
        )}
      </div>
    </div>
  );
}
