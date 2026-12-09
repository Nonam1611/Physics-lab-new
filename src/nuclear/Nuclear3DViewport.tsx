import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  LayerId,
  NuclearSimulationSnapshot,
  ReactorModelId,
} from './types';

interface Nuclear3DViewportProps {
  snapshot: NuclearSimulationSnapshot;
  selectedComponentId: string;
  onSelectComponent: (id: string) => void;
  visibleLayers: Record<LayerId, boolean>;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  cameraPresetReq: { preset: CameraPreset; nonce: number } | null;
  isPlaying: boolean;
}

interface TaggedPart {
  group: THREE.Group;
  componentId: string;
  layer: LayerId;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  cutawayFadeable?: boolean;
}

const _tmpVec = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareGl(canvas: HTMLCanvasElement): boolean {
  try {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function tagComponentTree(root: THREE.Object3D, componentId: string, layer: LayerId) {
  root.traverse((obj) => {
    obj.userData.componentId = componentId;
    obj.userData.layer = layer;
  });
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export function Nuclear3DViewport({
  snapshot,
  selectedComponentId,
  onSelectComponent,
  visibleLayers,
  cutawayDepth,
  explodeAmount,
  cameraPresetReq,
  isPlaying,
}: Nuclear3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const liveRef = useRef({
    snapshot,
    selectedComponentId,
    visibleLayers,
    cutawayDepth,
    explodeAmount,
    isPlaying,
    onSelectComponent,
  });
  liveRef.current = {
    snapshot,
    selectedComponentId,
    visibleLayers,
    cutawayDepth,
    explodeAmount,
    isPlaying,
    onSelectComponent,
  };

  const sceneRefs = useRef<{
    requestRender: () => void;
    triggerCameraPreset: (preset: CameraPreset, modelId: ReactorModelId) => void;
    rebuildActiveModel: (modelId: ReactorModelId) => void;
  } | null>(null);

  // Initialize Three.js WebGL stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const probeCanvas = document.createElement('canvas');
    const isSoftwareGl = detectSoftwareGl(probeCanvas);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    scene.fog = new THREE.FogExp2('#040814', 0.022);

    // Procedural Studio Environment (RoomEnvironment)
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.6;
      }
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // non-fatal fallback
    }

    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 120);
    camera.position.set(8.2, 5.6, 9.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0.3, 1.4, 0);

    // Three-point studio lighting + hemisphere fill + core light
    const hemi = new THREE.HemisphereLight('#DBEAFE', '#091122', 0.85);
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.75);
    keyLight.position.set(7, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.72);
    rimLight.position.set(-7, 4, -8);
    const corePointLight = new THREE.PointLight('#22D3EE', 1.6, 8, 2);
    corePointLight.position.set(0, 1.1, 0);
    scene.add(hemi, keyLight, rimLight, corePointLight);

    // Subtle ground grid + contact shadow disc
    const grid = new THREE.GridHelper(24, 24, '#0E7490', '#122238');
    grid.position.y = 0;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.45;
    scene.add(grid);

    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.8, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: '#0B1325', roughness: 0.72, metalness: 0.2 })
    );
    basePlinth.position.y = -0.07;
    basePlinth.receiveShadow = !isSoftwareGl;
    scene.add(basePlinth);

    const rootModelGroup = new THREE.Group();
    scene.add(rootModelGroup);

    // Mutable animation & procedural assembly handles
    let currentBuiltModel: ReactorModelId | null = null;
    let parts: TaggedPart[] = [];
    let currentExplode = 0;
    let currentCutaway = liveRef.current.cutawayDepth;
    let currentDisruption = 0;
    let currentRodInsert = 0.5;
    let flowPhase = 0;

    // Animated references
    let ubsGroupRef: THREE.Group | null = null;
    let controlRodsRef: THREE.Group | null = null;
    let coreGlowMats: THREE.MeshStandardMaterial[] = [];
    let flowPulseMeshes: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];
    let plumeMeshRef: THREE.Mesh | null = null;
    let shelterArchRef: THREE.Group | null = null;
    let eccsRingMatRef: THREE.MeshStandardMaterial | null = null;
    let cutawayShellMats: THREE.MeshStandardMaterial[] = [];

    // Camera transition state
    let camTransition: { pos: THREE.Vector3; target: THREE.Vector3; active: boolean } = {
      pos: new THREE.Vector3(8.2, 5.6, 9.2),
      target: new THREE.Vector3(0.3, 1.4, 0),
      active: false,
    };

    const triggerCameraPreset = (preset: CameraPreset, modelId: ReactorModelId) => {
      camTransition.active = true;
      if (preset === 'core') {
        camTransition.pos.set(3.8, 2.2, 4.2);
        camTransition.target.set(0, 1.05, 0);
      } else if (preset === 'cooling') {
        camTransition.pos.set(modelId === 'chernobyl' ? 5.8 : 5.2, 3.2, 5.8);
        camTransition.target.set(modelId === 'chernobyl' ? 2.4 : 1.9, 1.4, 0);
      } else if (preset === 'cutaway') {
        camTransition.pos.set(0.4, 2.8, 7.6);
        camTransition.target.set(0.2, 1.45, 0);
      } else if (preset === 'top') {
        camTransition.pos.set(0.1, 10.2, 1.6);
        camTransition.target.set(0.2, 1.0, 0);
      } else {
        camTransition.pos.set(8.2, 5.6, 9.2);
        camTransition.target.set(0.3, 1.4, 0);
      }
      requestRender();
    };

    controls.addEventListener('start', () => {
      camTransition.active = false;
    });

    const buildChernobylModel = () => {
      const matConcrete = new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.85,
        metalness: 0.08,
        transparent: true,
        opacity: 0.92,
      });
      const matBuildingShell = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.78,
        metalness: 0.15,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });
      cutawayShellMats = [matBuildingShell];

      // 1. Reactor Hall & Turbine Building
      const buildingGrp = new THREE.Group();
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.22), matConcrete);
      backWall.position.set(0, 2.1, -2.0);
      const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.2, 4.0), matConcrete);
      sideWallL.position.set(-2.1, 2.1, 0);
      const cutawayFrontWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.0, 0.18), matBuildingShell);
      cutawayFrontWall.position.set(0, 2.0, 2.0);
      const turbineHall = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 2.3, 3.4),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.72, metalness: 0.25 })
      );
      turbineHall.position.set(4.1, 1.15, 0);
      const turbineRotor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.72, 1.8, 18),
        new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.28, metalness: 0.82 })
      );
      turbineRotor.rotation.z = Math.PI / 2;
      turbineRotor.position.set(4.1, 1.5, 0);
      buildingGrp.add(backWall, sideWallL, cutawayFrontWall, turbineHall, turbineRotor);
      tagComponentTree(buildingGrp, 'rbmk_building', 'building');
      rootModelGroup.add(buildingGrp);
      parts.push({
        group: buildingGrp,
        componentId: 'rbmk_building',
        layer: 'building',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 0, -1.3),
        cutawayFadeable: true,
      });

      // 2. Graphite Moderator Stack
      const graphiteGrp = new THREE.Group();
      const graphiteMat = new THREE.MeshStandardMaterial({
        color: '#1F2937',
        roughness: 0.74,
        metalness: 0.14,
      });
      const graphiteDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 1.45, 24), graphiteMat);
      graphiteDrum.position.set(0, 0.9, 0);
      const lowerShield = new THREE.Mesh(
        new THREE.CylinderGeometry(1.55, 1.55, 0.24, 24),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.5 })
      );
      lowerShield.position.set(0, 0.12, 0);
      graphiteGrp.add(lowerShield, graphiteDrum);
      tagComponentTree(graphiteGrp, 'rbmk_graphite', 'core');
      rootModelGroup.add(graphiteGrp);
      parts.push({
        group: graphiteGrp,
        componentId: 'rbmk_graphite',
        layer: 'core',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(-1.1, 0, 0),
      });

      // 3. Instanced Pressure Fuel Channels
      const channelsGrp = new THREE.Group();
      const chanGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.62, 10);
      const chanMat = new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#0891B2',
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.6,
      });
      coreGlowMats = [chanMat];
      const count = 36;
      const inst = new THREE.InstancedMesh(chanGeo, chanMat, count);
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let r = -2; r <= 2; r++) {
        for (let c = -3; c <= 3; c++) {
          if (idx >= count) break;
          const x = c * 0.34;
          const z = r * 0.36;
          if (x * x + z * z > 1.25 * 1.25) continue;
          dummy.position.set(x, 0.95, z);
          dummy.updateMatrix();
          inst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      inst.count = idx;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      channelsGrp.add(inst);
      tagComponentTree(channelsGrp, 'rbmk_channels', 'core');
      rootModelGroup.add(channelsGrp);
      parts.push({
        group: channelsGrp,
        componentId: 'rbmk_channels',
        layer: 'core',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 0.55, 0),
      });

      // 4. Upper Biological Shield ("Elena")
      const ubsGrp = new THREE.Group();
      ubsGrp.position.set(0, 1.82, 0);
      const ubsMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.58, 1.58, 0.28, 32),
        new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.42, metalness: 0.68 })
      );
      const ubsRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.06, 10, 32),
        new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.35, metalness: 0.78 })
      );
      ubsRing.rotation.x = Math.PI / 2;
      ubsRing.position.y = 0.14;
      ubsGrp.add(ubsMesh, ubsRing);
      ubsGroupRef = ubsGrp;
      tagComponentTree(ubsGrp, 'rbmk_ubs', 'containment');
      rootModelGroup.add(ubsGrp);
      parts.push({
        group: ubsGrp,
        componentId: 'rbmk_ubs',
        layer: 'containment',
        basePos: new THREE.Vector3(0, 1.82, 0),
        explodeOffset: new THREE.Vector3(0, 1.65, 0),
      });

      // 5. Control Rods (B4C green + Graphite displacer amber tips)
      const rodsGrp = new THREE.Group();
      const rodMatB4C = new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.32, metalness: 0.75 });
      const rodMatTip = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.55, metalness: 0.25 });
      const offsets: Array<[number, number]> = [
        [0, 0], [-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4], [0, -0.7], [0, 0.7],
      ];
      offsets.forEach(([ox, oz]) => {
        const b4c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 10), rodMatB4C);
        b4c.position.set(ox, 2.2, oz);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.34, 10), rodMatTip);
        tip.position.set(ox, 1.4, oz);
        rodsGrp.add(b4c, tip);
      });
      controlRodsRef = rodsGrp;
      tagComponentTree(rodsGrp, 'rbmk_control_rods', 'control_rods');
      rootModelGroup.add(rodsGrp);
      parts.push({
        group: rodsGrp,
        componentId: 'rbmk_control_rods',
        layer: 'control_rods',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 2.3, 0),
      });

      // 6. Steam Separator Drums & Direct Steam Piping
      const coolingGrp = new THREE.Group();
      const drumMat = new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.32, metalness: 0.75 });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.2, 20), drumMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(2.25, 2.55, 0);
      const pump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.42, 0.65, 16),
        new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.35, metalness: 0.72 })
      );
      pump.position.set(2.25, 0.42, 0.6);

      const pipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.1, 1.65, 0),
        new THREE.Vector3(2.25, 2.55, 0),
        new THREE.Vector3(4.1, 2.35, 0),
        new THREE.Vector3(4.1, 0.42, 0.6),
        new THREE.Vector3(2.25, 0.42, 0.6),
        new THREE.Vector3(1.1, 0.32, 0),
      ]);
      const pipeMesh = new THREE.Mesh(
        new THREE.TubeGeometry(pipeCurve, 44, 0.08, 10, false),
        new THREE.MeshStandardMaterial({ color: '#7DD3FC', roughness: 0.25, metalness: 0.8 })
      );
      coolingGrp.add(drum, pump, pipeMesh);

      // Animated steam/water tracer spheres
      flowPulseMeshes = [0, 0.33, 0.66].map((off) => {
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 12, 12),
          new THREE.MeshBasicMaterial({ color: '#38BDF8' })
        );
        coolingGrp.add(pulse);
        return { mesh: pulse, curve: pipeCurve, offset: off };
      });

      tagComponentTree(coolingGrp, 'rbmk_steam_drums', 'cooling');
      rootModelGroup.add(coolingGrp);
      parts.push({
        group: coolingGrp,
        componentId: 'rbmk_steam_drums',
        layer: 'cooling',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(1.5, 0.4, 0),
      });

      // 7. Conceptual Confinement Gap / Disruption Plume & Post-Accident Shelter Arch
      const confGrp = new THREE.Group();
      const plumeMat = new THREE.MeshStandardMaterial({
        color: '#EF4444',
        emissive: '#DC2626',
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.0,
        roughness: 0.9,
      });
      const plume = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.2, 24, 1, true), plumeMat);
      plume.rotation.x = Math.PI;
      plume.position.set(0, 3.9, 0);
      plumeMeshRef = plume;

      const archGrp = new THREE.Group();
      const archMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 4.6, 24, 1, true, 0, Math.PI),
        new THREE.MeshStandardMaterial({
          color: '#22D3EE',
          transparent: true,
          opacity: 0.26,
          roughness: 0.35,
          metalness: 0.6,
          side: THREE.DoubleSide,
        })
      );
      archMesh.rotation.z = Math.PI / 2;
      archMesh.rotation.y = Math.PI / 2;
      archMesh.position.set(0, 0.2, 0);
      archGrp.add(archMesh);
      archGrp.visible = false;
      shelterArchRef = archGrp;

      confGrp.add(plume, archGrp);
      tagComponentTree(confGrp, 'rbmk_confinement', 'radiation_safety');
      rootModelGroup.add(confGrp);
      parts.push({
        group: confGrp,
        componentId: 'rbmk_confinement',
        layer: 'radiation_safety',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 1.1, 0),
      });
    };

    const buildModernModel = () => {
      // 1. Prestressed Concrete Containment Dome (Cutaway Openable Cylinder + Dome)
      const contGrp = new THREE.Group();
      const domeShellMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.72,
        metalness: 0.16,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const steelLinerMat = new THREE.MeshStandardMaterial({
        color: '#0EA5E9',
        roughness: 0.35,
        metalness: 0.72,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      cutawayShellMats = [domeShellMat, steelLinerMat];

      const cylWall = new THREE.Mesh(
        new THREE.CylinderGeometry(3.05, 3.05, 3.2, 36, 1, true, Math.PI * 0.25, Math.PI * 1.5),
        domeShellMat
      );
      cylWall.position.set(0, 1.6, 0);
      const domeCap = new THREE.Mesh(
        new THREE.SphereGeometry(3.05, 36, 18, Math.PI * 0.25, Math.PI * 1.5, 0, Math.PI * 0.5),
        domeShellMat
      );
      domeCap.position.set(0, 3.2, 0);
      const linerRing = new THREE.Mesh(
        new THREE.CylinderGeometry(2.88, 2.88, 3.1, 36, 1, true, Math.PI * 0.25, Math.PI * 1.5),
        steelLinerMat
      );
      linerRing.position.set(0, 1.55, 0);
      contGrp.add(cylWall, domeCap, linerRing);
      tagComponentTree(contGrp, 'pwr_containment', 'containment');
      rootModelGroup.add(contGrp);
      parts.push({
        group: contGrp,
        componentId: 'pwr_containment',
        layer: 'containment',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 1.5, -1.2),
        cutawayFadeable: true,
      });

      // 2. Forged Steel Reactor Pressure Vessel (RPV)
      const rpvGrp = new THREE.Group();
      const steelMat = new THREE.MeshStandardMaterial({
        color: '#94A3B8',
        roughness: 0.24,
        metalness: 0.88,
        transparent: true,
        opacity: 0.82,
      });
      const rpvBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 1.95, 28, 1, true, Math.PI * 0.32, Math.PI * 1.45),
        steelMat
      );
      rpvBody.position.set(0, 1.25, 0);
      const rpvBottom = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 24, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
        steelMat
      );
      rpvBottom.position.set(0, 0.28, 0);
      const rpvHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.94, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.28, metalness: 0.85 })
      );
      rpvHead.position.set(0, 2.22, 0);
      rpvGrp.add(rpvBody, rpvBottom, rpvHead);
      tagComponentTree(rpvGrp, 'pwr_rpv', 'containment');
      rootModelGroup.add(rpvGrp);
      parts.push({
        group: rpvGrp,
        componentId: 'pwr_rpv',
        layer: 'containment',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(-0.9, 0.2, 0),
      });

      // 3. PWR Core Fuel Assemblies
      const coreGrp = new THREE.Group();
      const fuelGeo = new THREE.BoxGeometry(0.14, 1.12, 0.14);
      const fuelMat = new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#06B6D4',
        emissiveIntensity: 0.72,
        roughness: 0.28,
        metalness: 0.65,
      });
      coreGlowMats = [fuelMat];
      const fuelInst = new THREE.InstancedMesh(fuelGeo, fuelMat, 25);
      const dummy = new THREE.Object3D();
      let fIdx = 0;
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          if (Math.abs(x) + Math.abs(z) > 3) continue;
          dummy.position.set(x * 0.22, 1.08, z * 0.22);
          dummy.updateMatrix();
          fuelInst.setMatrixAt(fIdx++, dummy.matrix);
        }
      }
      fuelInst.count = fIdx;
      fuelInst.instanceMatrix.needsUpdate = true;
      fuelInst.computeBoundingSphere();
      coreGrp.add(fuelInst);
      tagComponentTree(coreGrp, 'pwr_core', 'core');
      rootModelGroup.add(coreGrp);
      parts.push({
        group: coreGrp,
        componentId: 'pwr_core',
        layer: 'core',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 0.4, 0),
      });

      // 4. Gravity-Drop SCRAM Control Rod Clusters
      const rodsGrp = new THREE.Group();
      const rodMat = new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.28, metalness: 0.8 });
      const driveMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.3, metalness: 0.88 });
      [
        [0, 0], [-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36],
      ].forEach(([rx, rz]) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.12, 10), rodMat);
        rod.position.set(rx, 2.2, rz);
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.48, 10), driveMat);
        housing.position.set(rx, 2.95, rz);
        rodsGrp.add(rod, housing);
      });
      controlRodsRef = rodsGrp;
      tagComponentTree(rodsGrp, 'pwr_control_rods', 'control_rods');
      rootModelGroup.add(rodsGrp);
      parts.push({
        group: rodsGrp,
        componentId: 'pwr_control_rods',
        layer: 'control_rods',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(0, 2.1, 0),
      });

      // 5. Isolated Primary Loop, Pressurizer, Steam Generator & Clean Turbine
      const loopGrp = new THREE.Group();
      const sgMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.52, 2.4, 24),
        new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.28, metalness: 0.78 })
      );
      sgMesh.position.set(1.85, 1.55, 0);
      const pzrMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 1.2, 18),
        new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.35, metalness: 0.72 })
      );
      pzrMesh.position.set(1.15, 2.25, 0.65);

      const primaryCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.85, 1.6, 0),
        new THREE.Vector3(1.85, 1.6, 0),
        new THREE.Vector3(1.85, 0.85, 0),
        new THREE.Vector3(0.85, 0.85, 0),
      ]);
      const primaryPipe = new THREE.Mesh(
        new THREE.TubeGeometry(primaryCurve, 28, 0.09, 10, false),
        new THREE.MeshStandardMaterial({ color: '#FB923C', roughness: 0.28, metalness: 0.8 })
      );

      // Clean Secondary Loop -> External Turbine Hall
      const secCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.85, 2.65, 0),
        new THREE.Vector3(3.2, 2.65, 0),
        new THREE.Vector3(4.3, 1.75, 0),
        new THREE.Vector3(4.3, 0.55, 0),
        new THREE.Vector3(1.85, 0.55, 0),
      ]);
      const secPipe = new THREE.Mesh(
        new THREE.TubeGeometry(secCurve, 32, 0.075, 10, false),
        new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.3, metalness: 0.75 })
      );
      const turbineBlock = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 1.45, 2.2),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.65, metalness: 0.32 })
      );
      turbineBlock.position.set(4.35, 0.72, 0);
      loopGrp.add(sgMesh, pzrMesh, primaryPipe, secPipe, turbineBlock);

      flowPulseMeshes = [0, 0.5].map((off) => {
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 10),
          new THREE.MeshBasicMaterial({ color: '#FB923C' })
        );
        loopGrp.add(pulse);
        return { mesh: pulse, curve: primaryCurve, offset: off };
      });
      [0.25, 0.75].forEach((off) => {
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.1, 10, 10),
          new THREE.MeshBasicMaterial({ color: '#34D399' })
        );
        loopGrp.add(pulse);
        flowPulseMeshes.push({ mesh: pulse, curve: secCurve, offset: off });
      });

      tagComponentTree(loopGrp, 'pwr_primary_loop', 'cooling');
      rootModelGroup.add(loopGrp);
      parts.push({
        group: loopGrp,
        componentId: 'pwr_primary_loop',
        layer: 'cooling',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(1.45, 0, 0),
      });

      // 6. ECCS Accumulator & Passive Residual Heat Removal (RHR)
      const safetyGrp = new THREE.Group();
      const eccsMat = new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#0891B2',
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.7,
      });
      eccsRingMatRef = eccsMat;
      const accumTank = new THREE.Mesh(new THREE.SphereGeometry(0.48, 22, 18), eccsMat);
      accumTank.position.set(-1.85, 1.35, 0.45);
      const eccsPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 1.15, 10),
        eccsMat
      );
      eccsPipe.rotation.z = Math.PI / 2;
      eccsPipe.position.set(-1.35, 1.05, 0.25);
      const rhrExchanger = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 1.3, 18),
        new THREE.MeshStandardMaterial({ color: '#14B8A6', roughness: 0.35, metalness: 0.72 })
      );
      rhrExchanger.position.set(-1.85, 0.72, -0.85);
      safetyGrp.add(accumTank, eccsPipe, rhrExchanger);
      tagComponentTree(safetyGrp, 'pwr_safety_systems', 'radiation_safety');
      rootModelGroup.add(safetyGrp);
      parts.push({
        group: safetyGrp,
        componentId: 'pwr_safety_systems',
        layer: 'radiation_safety',
        basePos: new THREE.Vector3(0, 0, 0),
        explodeOffset: new THREE.Vector3(-1.45, 0.35, 0),
      });
    };

    const rebuildActiveModel = (modelId: ReactorModelId) => {
      if (currentBuiltModel === modelId) return;
      currentBuiltModel = modelId;
      parts.forEach((p) => {
        rootModelGroup.remove(p.group);
        disposeGroup(p.group);
      });
      parts = [];
      ubsGroupRef = null;
      controlRodsRef = null;
      coreGlowMats = [];
      flowPulseMeshes = [];
      plumeMeshRef = null;
      shelterArchRef = null;
      eccsRingMatRef = null;
      cutawayShellMats = [];

      if (modelId === 'chernobyl') {
        buildChernobylModel();
      } else {
        buildModernModel();
      }
      requestRender();
    };

    // Raycast click picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // drag = orbit, not click
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(rootModelGroup.children, true);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        const cid = hit.object.userData?.componentId as string | undefined;
        if (cid) {
          liveRef.current.onSelectComponent(cid);
          break;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver (deferred to rAF to prevent ResizeObserver loop errors)
    let resizeRafId = 0;
    let lastObsW = initW;
    let lastObsH = initH;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry || !container) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 120);
      const h = Math.max(Math.floor(entry.contentRect.height), 120);
      if (w === lastObsW && h === lastObsH) return;
      lastObsW = w;
      lastObsH = h;
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
    });
    ro.observe(container);

    // WebGL context loss guard
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    // Render scheduling (render-on-demand + smooth transition damping + software-WebGL pacing)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastNow = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      frameId = window.setTimeout(cb, 80);
    };

    const stepAndRender = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const {
        snapshot: snap,
        selectedComponentId: selId,
        visibleLayers: visLayers,
        cutawayDepth: targetCutaway,
        explodeAmount: targetExplode,
        isPlaying: playing,
      } = liveRef.current;

      if (currentBuiltModel !== snap.modelId) {
        rebuildActiveModel(snap.modelId);
      }

      // Exponentially damp exploded-view, cutaway, rod travel, and shield disruption
      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 7, dt);
      currentCutaway = THREE.MathUtils.damp(currentCutaway, targetCutaway, 7, dt);
      currentDisruption = THREE.MathUtils.damp(
        currentDisruption,
        snap.visual.structuralDisruption,
        5.5,
        dt
      );
      currentRodInsert = THREE.MathUtils.damp(
        currentRodInsert,
        snap.visual.rodInsertion,
        7.5,
        dt
      );

      // Update part visibility, explosion offset, and selection highlights
      parts.forEach((p) => {
        p.group.visible = visLayers[p.layer] !== false;
        _tmpVec.copy(p.explodeOffset).multiplyScalar(currentExplode).add(p.basePos);
        p.group.position.copy(_tmpVec);

        const isSel = p.componentId === selId;
        p.group.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
          const std = m.material as THREE.MeshStandardMaterial;
          if ('emissive' in std && !coreGlowMats.includes(std) && std !== eccsRingMatRef) {
            std.emissive.setHex(isSel ? 0x6b5b10 : 0x000000);
          }
        });
      });

      // Apply cutaway transparency smoothly to outer building / containment shells
      cutawayShellMats.forEach((mat) => {
        mat.opacity = THREE.MathUtils.clamp(0.92 - currentCutaway * 0.76, 0.14, 0.92);
      });

      // Animate control rod drop
      if (controlRodsRef) {
        controlRodsRef.position.y = -currentRodInsert * 0.92;
      }

      // Animate RBMK UBS lift/tilt and conceptual plume / shelter
      if (ubsGroupRef) {
        ubsGroupRef.position.y = 1.82 + currentExplode * 1.65 + currentDisruption * 0.65;
        ubsGroupRef.rotation.z = currentDisruption * 0.34;
        ubsGroupRef.rotation.x = currentDisruption * 0.16;
      }
      if (plumeMeshRef) {
        const mat = plumeMeshRef.material as THREE.MeshStandardMaterial;
        const showPlume = snap.visual.structuralDisruption > 0.25 && !snap.visual.confinementActive;
        plumeMeshRef.visible = showPlume;
        mat.opacity = showPlume ? Math.min(0.55, currentDisruption * 0.52) : 0;
      }
      if (shelterArchRef) {
        shelterArchRef.visible = snap.visual.confinementActive;
      }

      // Core glow shift (cyan nominal -> amber caution -> crimson high stress, or emerald decay heat)
      if (coreGlowMats.length > 0) {
        const g = snap.visual.thermalGlow;
        if (snap.visual.residualHeatMode) {
          _tmpColor.set('#10B981');
        } else if (g > 0.72) {
          _tmpColor.set('#EF4444');
        } else if (g > 0.48) {
          _tmpColor.set('#F59E0B');
        } else {
          _tmpColor.set('#22D3EE');
        }
        coreGlowMats.forEach((m) => {
          m.color.copy(_tmpColor);
          m.emissive.copy(_tmpColor);
          m.emissiveIntensity = 0.35 + g * 0.95;
        });
        corePointLight.color.copy(_tmpColor);
        corePointLight.intensity = 1.1 + g * 1.8;
      }

      if (eccsRingMatRef) {
        eccsRingMatRef.emissiveIntensity =
          snap.visual.eccsFlowActive || snap.visual.residualHeatMode ? 0.9 : 0.2;
      }

      // Coolant flow pulse tracers along curves
      if (playing) {
        flowPhase = (flowPhase + dt * 0.35 * snap.visual.coolantFlowRate) % 1;
      } else {
        flowPhase = (snap.progress * 8) % 1;
      }
      flowPulseMeshes.forEach((fp) => {
        const u = (flowPhase + fp.offset) % 1;
        fp.curve.getPointAt(u, _tmpVec);
        fp.mesh.position.copy(_tmpVec);
      });

      // Smooth camera transition
      if (camTransition.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransition.pos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransition.pos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransition.pos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransition.target.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransition.target.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransition.target.z, 6, dt);
        _tmpTarget.copy(camera.position).sub(camTransition.pos);
        if (_tmpTarget.lengthSq() < 0.002) {
          camTransition.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const settling =
        playing ||
        camTransition.active ||
        Math.abs(currentExplode - targetExplode) > 0.005 ||
        Math.abs(currentCutaway - targetCutaway) > 0.005 ||
        Math.abs(currentDisruption - snap.visual.structuralDisruption) > 0.005 ||
        Math.abs(currentRodInsert - snap.visual.rodInsertion) > 0.005;

      const done = () => {
        renderBusy = false;
        if (!disposed && (settling || renderDirty)) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      renderDirty = false;
      frameId = window.requestAnimationFrame(stepAndRender);
    };

    controls.addEventListener('change', requestRender);

    sceneRefs.current = {
      requestRender,
      triggerCameraPreset,
      rebuildActiveModel,
    };

    rebuildActiveModel(liveRef.current.snapshot.modelId);
    requestRender();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.cancelAnimationFrame(resizeRafId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      parts.forEach((p) => disposeGroup(p.group));
      disposeGroup(basePlinth);
      grid.geometry.dispose();
      gridMat.dispose();
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Sync external state mutations to render loop cleanly without remounting WebGL
  useEffect(() => {
    sceneRefs.current?.requestRender();
  }, [snapshot, selectedComponentId, visibleLayers, cutawayDepth, explodeAmount, isPlaying]);

  useEffect(() => {
    if (!cameraPresetReq) return;
    sceneRefs.current?.triggerCameraPreset(cameraPresetReq.preset, snapshot.modelId);
  }, [cameraPresetReq, snapshot.modelId]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[380px] flex-col items-center justify-center bg-[#040814] p-6 text-center text-xs text-slate-300">
        <div className="rounded-xl border border-cyan-500/30 bg-[#0A1224] p-5 max-w-md space-y-2">
          <div className="font-mono font-semibold text-cyan-300">
            KHÔNG KHỞI TẠO ĐƯỢC BỘ DỰNG WEBGL 3D
          </div>
          <p className="text-slate-400">
            Trình duyệt hiện tại chưa bật tăng tốc đồ họa WebGL. Bạn vẫn có thể dùng Chế độ Kỹ thuật 2D đồng bộ đầy đủ với mọi kịch bản và thông số.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[380px] w-full overflow-hidden bg-[#040814]">
      <div ref={mountRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-3 bottom-3 rounded-lg border border-cyan-500/25 bg-[#040814]/88 px-2.5 py-1.5 font-mono text-[10px] text-slate-300">
        Kéo: Xoay · Cuộn: Zoom · Chuột phải: Di chuyển · Nhấp bộ phận để chọn
      </div>
    </div>
  );
}
