import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Flame, RotateCcw, Thermometer, Waves } from 'lucide-react';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObject3DTree,
  getOptimalPixelRatio,
  prewarmRendererScene,
  scheduleAfterDraw,
} from '../../shared/threeUtils';
import type {
  DispenserType,
  HeaterType,
  VesselMetrics,
  VesselType,
} from './lab3dEngine';

export interface PourAnimationTrigger {
  nonce: number;
  hex: string;
  phase: 'aq' | 'l' | 's';
  nucleationHex?: string | null;
  isGoldenRain?: boolean;
}

export interface Lab3DViewportProps {
  vessel: VesselType;
  dispenser: DispenserType;
  heaterType: HeaterType;
  showGasCollection: boolean;
  metrics: VesselMetrics;
  volumeMl: number;
  temperatureC: number;
  stirring: boolean;
  heatingOn: boolean;
  heaterTargetC: number;
  showPhMeter: boolean;
  showThermometer: boolean;
  isDripping: boolean;
  gasBurstNonce: number;
  dropBurstNonce: number;
  solidBurstNonce: number;
  solidBurstHex: string;
  pourTrigger: PourAnimationTrigger;
  activeLabel: string;
  isEn: boolean;
  onToggleHeating?: () => void;
  onToggleStirring?: () => void;
}

const _color = new THREE.Color();
const _targetColor = new THREE.Color();
const _tmpColor = new THREE.Color();
const _dummy = new THREE.Object3D();
const _up = new THREE.Vector3(0, 1, 0);

function getVesselHeightAndRadius(vessel: VesselType): {
  lipY: number;
  innerRadiusAt: (y: number) => number;
  minLiquidY: number;
  maxLiquidY: number;
  scaleCenterY: number;
  scaleHeight: number;
  scaleRadius: number;
} {
  switch (vessel) {
    case 'beaker':
      return {
        lipY: 2.15,
        minLiquidY: 0.08,
        maxLiquidY: 1.9,
        innerRadiusAt: () => 0.89,
        scaleCenterY: 1.0,
        scaleHeight: 1.72,
        scaleRadius: 0.955,
      };
    case 'round_flask':
      return {
        lipY: 2.55,
        minLiquidY: 0.14,
        maxLiquidY: 1.72,
        innerRadiusAt: (y: number) => {
          const cy = 0.92;
          const r = 0.95;
          if (y <= 1.62) {
            const dy = y - cy;
            return Math.max(0.28, Math.sqrt(Math.max(0.04, r * r - dy * dy)));
          }
          return 0.34;
        },
        scaleCenterY: 0.95,
        scaleHeight: 1.25,
        scaleRadius: 1.015,
      };
    case 'test_tube':
      return {
        lipY: 2.65,
        minLiquidY: 0.16,
        maxLiquidY: 2.3,
        innerRadiusAt: () => 0.37,
        scaleCenterY: 1.32,
        scaleHeight: 1.85,
        scaleRadius: 0.435,
      };
    case 'erlenmeyer':
    default:
      return {
        lipY: 2.48,
        minLiquidY: 0.08,
        maxLiquidY: 1.68,
        innerRadiusAt: (y: number) => {
          if (y <= 0.18) return 1.01;
          if (y <= 1.56) {
            const t = (y - 0.18) / (1.56 - 0.18);
            return 1.01 + (0.41 - 1.01) * t;
          }
          return 0.35;
        },
        scaleCenterY: 0.86,
        scaleHeight: 1.26,
        scaleRadius: 0.88,
      };
  }
}

function buildGlassProfile(vessel: VesselType): THREE.Vector2[] {
  switch (vessel) {
    case 'beaker':
      return [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.91, 0.0),
        new THREE.Vector2(0.95, 0.06),
        new THREE.Vector2(0.94, 2.04),
        new THREE.Vector2(1.01, 2.15),
      ];
    case 'round_flask': {
      const pts: THREE.Vector2[] = [new THREE.Vector2(0.0, 0.02), new THREE.Vector2(0.32, 0.02)];
      for (let i = 0; i <= 14; i++) {
        const a = -Math.PI * 0.39 + (i / 14) * (Math.PI * 0.78);
        const r = Math.max(0.38, Math.cos(a) * 1.0);
        const y = 0.92 + Math.sin(a) * 0.92;
        if (y > 0.05 && y < 1.66) pts.push(new THREE.Vector2(r, y));
      }
      pts.push(new THREE.Vector2(0.38, 1.72));
      pts.push(new THREE.Vector2(0.38, 2.46));
      pts.push(new THREE.Vector2(0.45, 2.55));
      return pts;
    }
    case 'test_tube': {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
        pts.push(new THREE.Vector2(Math.cos(a) * 0.42, 0.42 + Math.sin(a) * 0.42));
      }
      pts.push(new THREE.Vector2(0.42, 2.58));
      pts.push(new THREE.Vector2(0.47, 2.65));
      return pts;
    }
    case 'erlenmeyer':
    default:
      return [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(1.06, 0.0),
        new THREE.Vector2(1.12, 0.06),
        new THREE.Vector2(1.09, 0.22),
        new THREE.Vector2(0.46, 1.56),
        new THREE.Vector2(0.38, 1.82),
        new THREE.Vector2(0.38, 2.38),
        new THREE.Vector2(0.44, 2.48),
      ];
  }
}

function buildLiquidProfile(vessel: VesselType, fillFrac: number): THREE.Vector2[] {
  const spec = getVesselHeightAndRadius(vessel);
  const f = Math.max(0.14, Math.min(0.86, fillFrac));
  const hTop = spec.minLiquidY + f * (spec.maxLiquidY - spec.minLiquidY);
  const pts: THREE.Vector2[] = [];

  if (vessel === 'test_tube') {
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
      const r = Math.cos(a) * 0.36;
      const y = Math.min(hTop, 0.42 + Math.sin(a) * 0.36);
      pts.push(new THREE.Vector2(r, y));
    }
    if (hTop > 0.42) pts.push(new THREE.Vector2(0.36, hTop));
    pts.push(new THREE.Vector2(0, hTop));
    return pts;
  }

  if (vessel === 'round_flask') {
    pts.push(new THREE.Vector2(0, 0.1));
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const y = 0.1 + (i / steps) * (hTop - 0.1);
      pts.push(new THREE.Vector2(spec.innerRadiusAt(y) - 0.03, y));
    }
    pts.push(new THREE.Vector2(0, hTop));
    return pts;
  }

  const rBot = spec.innerRadiusAt(spec.minLiquidY) - 0.03;
  const rTop = spec.innerRadiusAt(hTop) - 0.03;
  pts.push(new THREE.Vector2(0, spec.minLiquidY));
  pts.push(new THREE.Vector2(rBot, spec.minLiquidY));
  if (vessel === 'erlenmeyer') {
    pts.push(new THREE.Vector2(1.0, 0.18));
  }
  pts.push(new THREE.Vector2(rTop, hTop));
  pts.push(new THREE.Vector2(0, hTop));
  return pts;
}

/**
 * Generates crisp graduated volumetric markings (20 / 40 / 50 / 60 / 80 / 100 mL) for glassware.
 */
function createVesselScaleTexture(anisotropy: number, maxMl = 120): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const centerX = 512;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
    ctx.font = 'bold 34px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const ticks = maxMl / 10;
    for (let i = 1; i < ticks; i++) {
      const ml = i * 10;
      const frac = ml / maxMl;
      const y = 468 - frac * 412;
      const isMajor = ml === 50 || ml === 100;
      const isMid = ml % 20 === 0;
      const len = isMajor ? 116 : isMid ? 68 : 38;
      ctx.lineWidth = isMajor ? 6 : 3.5;
      ctx.beginPath();
      ctx.moveTo(centerX - len * 0.5, y);
      ctx.lineTo(centerX + len * 0.5, y);
      ctx.stroke();

      if (isMajor) {
        ctx.fillText(`${ml} mL`, centerX + len * 0.5 + 16, y);
      }
    }
    // Small brand/accuracy mark on left side
    ctx.fillStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('20°C', centerX - 88, 120);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createLcdCanvas(label: string, accentHex: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (bigValue: string, unit: string, subText: string, valueColor = accentHex) => {
    if (!ctx) return;
    ctx.fillStyle = '#06121E';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0E7490';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 18, 28);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '16px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(subText, canvas.width - 18, 28);

    ctx.fillStyle = valueColor;
    ctx.font = 'bold 52px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${bigValue}`, canvas.width / 2 - 14, 78);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(unit, canvas.width / 2 + 64, 86);

    tex.needsUpdate = true;
  };

  draw('--', '', '');
  return { tex, draw };
}

function createBuretTicksTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(226,232,240,0.88)';
    ctx.fillStyle = 'rgba(226,232,240,0.95)';
    ctx.font = 'bold 26px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (let i = 0; i <= 25; i++) {
      const t = i / 25;
      const y = 90 + t * 840;
      const major = i % 5 === 0;
      ctx.lineWidth = major ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(212, y);
      ctx.lineTo(212 + (major ? 56 : 26), y);
      ctx.stroke();
      if (major) {
        ctx.fillText(`${i * 2}`, 280, y);
      }
    }
    ctx.fillStyle = 'rgba(34,211,238,0.95)';
    ctx.fillText('mL', 250, 44);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0.52)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Lab3DViewport({
  vessel,
  dispenser,
  heaterType,
  showGasCollection,
  metrics,
  volumeMl,
  temperatureC,
  stirring,
  heatingOn,
  heaterTargetC,
  showPhMeter,
  showThermometer,
  isDripping,
  gasBurstNonce,
  dropBurstNonce,
  solidBurstNonce,
  solidBurstHex,
  pourTrigger,
  activeLabel,
  isEn,
  onToggleHeating,
  onToggleStirring,
}: Lab3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const liveRef = useRef({
    vessel,
    dispenser,
    heaterType,
    showGasCollection,
    metrics,
    volumeMl,
    temperatureC,
    stirring,
    heatingOn,
    heaterTargetC,
    showPhMeter,
    showThermometer,
    isDripping,
    solidBurstHex,
  });
  liveRef.current = {
    vessel,
    dispenser,
    heaterType,
    showGasCollection,
    metrics,
    volumeMl,
    temperatureC,
    stirring,
    heatingOn,
    heaterTargetC,
    showPhMeter,
    showThermometer,
    isDripping,
    solidBurstHex,
  };

  const ctrlRef = useRef<{
    resetCamera: () => void;
    triggerGasBurst: () => void;
    triggerDropBurst: () => void;
    triggerSolidBurst: (hex: string) => void;
    triggerPour: (t: PourAnimationTrigger) => void;
  } | null>(null);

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
    } catch {
      setWebglUnavailable(true);
      return;
    }
    setWebglUnavailable(false);

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 360);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(getOptimalPixelRatio(isSoftwareGl, 1.75));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    scene.fog = new THREE.FogExp2('#040814', 0.022);

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.85;
      }
    }

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 80);
    camera.position.set(6.8, 5.1, 11.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.2;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0.15, 2.55, 0.1);

    // 3-point studio lighting
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#0B1324', 0.98);
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.9);
    keyLight.position.set(7, 13, 9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -6.5;
      keyLight.shadow.camera.right = 6.5;
      keyLight.shadow.camera.top = 9.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    const rimLight = new THREE.DirectionalLight('#22D3EE', 1.0);
    rimLight.position.set(-7, 5, -6);
    scene.add(hemi, keyLight, rimLight);

    const grid = new THREE.GridHelper(22, 26, '#0E7490', '#0F1C32');
    grid.position.y = -0.115;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.25;
    gridMat.polygonOffset = true;
    gridMat.polygonOffsetFactor = 1;
    gridMat.polygonOffsetUnits = 1;
    scene.add(grid);

    const benchPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(4.35, 4.55, 0.1, 56),
      new THREE.MeshStandardMaterial({ color: '#0B1322', roughness: 0.66, metalness: 0.24 })
    );
    benchPlinth.position.y = -0.05;
    benchPlinth.receiveShadow = !isSoftwareGl;
    scene.add(benchPlinth);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 5.2),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.006;
    scene.add(shadowPlane);

    // Shared materials
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.44, metalness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.2, metalness: 0.92 });
    const ptfeMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35, metalness: 0.02 });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.28,
      metalness: 0.06,
      emissive: '#EA580C',
      emissiveIntensity: 0,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.47,
      envMapIntensity: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const corkMat = new THREE.MeshStandardMaterial({ color: '#85583A', roughness: 0.85, metalness: 0.02 });

    // 1. Retort Stand
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.55), darkMetalMat);
    standBase.position.set(-0.4, 0.08, -0.35);
    standBase.castShadow = !isSoftwareGl;
    standBase.receiveShadow = !isSoftwareGl;
    scene.add(standBase);

    const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 8.2, 20), steelMat);
    standRod.position.set(-1.62, 4.18, -0.78);
    standRod.castShadow = !isSoftwareGl;
    scene.add(standRod);

    const bossPos = new THREE.Vector3(-1.62, 5.75, -0.78);
    const collarPos = new THREE.Vector3(0, 5.75, 0);
    const clampGroup = new THREE.Group();
    const bossHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), darkMetalMat);
    bossHead.position.copy(bossPos);
    clampGroup.add(bossHead);
    const armDelta = new THREE.Vector3().subVectors(collarPos, bossPos);
    const clampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, armDelta.length(), 14), steelMat);
    clampArm.position.copy(bossPos).add(collarPos).multiplyScalar(0.5);
    clampArm.quaternion.setFromUnitVectors(_up, armDelta.clone().normalize());
    clampGroup.add(clampArm);
    const clampCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 10, 24), darkMetalMat);
    clampCollar.rotation.x = Math.PI / 2;
    clampCollar.position.copy(collarPos);
    clampGroup.add(clampCollar);
    scene.add(clampGroup);

    // 2. Magnetic Stirrer / Hotplate
    const hotplateGroup = new THREE.Group();
    const stirrerBody = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.36, 2.4), darkMetalMat);
    stirrerBody.position.set(0, 0.34, 0);
    stirrerBody.castShadow = !isSoftwareGl;
    stirrerBody.receiveShadow = !isSoftwareGl;
    hotplateGroup.add(stirrerBody);
    const hotplateTop = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.12, 0.06, 40), ceramicMat);
    hotplateTop.position.set(0, 0.54, 0);
    hotplateTop.receiveShadow = !isSoftwareGl;
    hotplateGroup.add(hotplateTop);
    const stirKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', roughness: 0.3, metalness: 0.35 })
    );
    stirKnob.rotation.x = Math.PI / 2;
    stirKnob.position.set(-0.78, 0.34, 1.22);
    hotplateGroup.add(stirKnob);
    const heatKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.3, metalness: 0.35 })
    );
    heatKnob.rotation.x = Math.PI / 2;
    heatKnob.position.set(0.78, 0.34, 1.22);
    hotplateGroup.add(heatKnob);
    scene.add(hotplateGroup);

    // 2b. Spirit Burner & Tripod
    const spiritBurnerGroup = new THREE.Group();
    spiritBurnerGroup.visible = false;
    const tripodRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 10, 32), darkMetalMat);
    tripodRing.rotation.x = Math.PI / 2;
    tripodRing.position.set(0, 1.0, 0);
    spiritBurnerGroup.add(tripodRing);
    const wireGauze = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 0.025, 28),
      new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.55, metalness: 0.8 })
    );
    wireGauze.position.set(0, 1.02, 0);
    spiritBurnerGroup.add(wireGauze);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const pTop = new THREE.Vector3(Math.cos(a) * 0.94, 0.99, Math.sin(a) * 0.94);
      const pBot = new THREE.Vector3(Math.cos(a) * 1.18, 0.16, Math.sin(a) * 1.18);
      const legVec = new THREE.Vector3().subVectors(pTop, pBot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, legVec.length(), 10), darkMetalMat);
      leg.position.copy(pTop).add(pBot).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(_up, legVec.clone().normalize());
      leg.castShadow = !isSoftwareGl;
      spiritBurnerGroup.add(leg);
    }
    const burnerGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.34, 24), glassMat);
    burnerGlass.position.set(0, 0.33, 0);
    burnerGlass.renderOrder = 4;
    spiritBurnerGroup.add(burnerGlass);
    const ethanolFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.39, 0.2, 22),
      new THREE.MeshPhysicalMaterial({ color: '#93C5FD', transparent: true, opacity: 0.55, roughness: 0.14, depthWrite: false })
    );
    ethanolFill.position.set(0, 0.27, 0);
    spiritBurnerGroup.add(ethanolFill);
    const brassMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.28, metalness: 0.88 });
    const burnerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 18), brassMat);
    burnerCollar.position.set(0, 0.55, 0);
    spiritBurnerGroup.add(burnerCollar);
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.042, 0.11, 10),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.9 })
    );
    wick.position.set(0, 0.64, 0);
    spiritBurnerGroup.add(wick);
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.36, 14),
      new THREE.MeshBasicMaterial({ color: '#F97316', transparent: true, opacity: 0.86, depthWrite: false })
    );
    flameOuter.position.set(0, 0.82, 0);
    flameOuter.renderOrder = 6;
    spiritBurnerGroup.add(flameOuter);
    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.22, 12),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.95, depthWrite: false })
    );
    flameInner.position.set(0, 0.77, 0);
    flameInner.renderOrder = 7;
    spiritBurnerGroup.add(flameInner);
    scene.add(spiritBurnerGroup);

    const corkRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.1, 12, 32), corkMat);
    corkRing.rotation.x = Math.PI / 2;
    corkRing.position.set(0, 0.63, 0);
    scene.add(corkRing);

    const tubeStandGroup = new THREE.Group();
    const tubeStandBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.12, 24), darkMetalMat);
    tubeStandBase.position.y = 0.62;
    const tubeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 10, 28), steelMat);
    tubeCollar.rotation.x = Math.PI / 2;
    tubeCollar.position.y = 1.65;
    const tubePost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 10), steelMat);
    tubePost.position.set(-0.48, 1.14, -0.2);
    tubeStandGroup.add(tubeStandBase, tubeCollar, tubePost);
    scene.add(tubeStandGroup);

    // 3. Interchangeable Glassware Vessel Group + GRADUATED mL SCALE
    const vesselGroup = new THREE.Group();
    vesselGroup.position.set(0, 0.57, 0);
    scene.add(vesselGroup);

    const vesselGlass = new THREE.Mesh(
      new THREE.LatheGeometry(buildGlassProfile(liveRef.current.vessel), isSoftwareGl ? 28 : 44),
      glassMat
    );
    vesselGlass.renderOrder = 5;
    vesselGroup.add(vesselGlass);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const vesselScaleTex = createVesselScaleTexture(maxAniso, 120);
    const vesselScaleMat = new THREE.MeshBasicMaterial({
      map: vesselScaleTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const initVSpec = getVesselHeightAndRadius(liveRef.current.vessel);
    const vesselScaleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(initVSpec.scaleRadius, initVSpec.scaleRadius, initVSpec.scaleHeight, 36, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      vesselScaleMat
    );
    vesselScaleMesh.position.y = initVSpec.scaleCenterY;
    vesselScaleMesh.rotation.y = 0.52;
    vesselScaleMesh.renderOrder = 6;
    vesselGroup.add(vesselScaleMesh);

    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: liveRef.current.metrics.solutionHex,
      transparent: true,
      opacity: 0.68,
      roughness: 0.14,
      metalness: 0.03,
      clearcoat: 0.72,
      clearcoatRoughness: 0.12,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    const liquidMesh = new THREE.Mesh(
      new THREE.LatheGeometry(buildLiquidProfile(liveRef.current.vessel, 0.35), isSoftwareGl ? 24 : 36),
      liquidMat
    );
    liquidMesh.renderOrder = 2;
    vesselGroup.add(liquidMesh);

    const stirBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 6, 12), ptfeMat);
    stirBar.rotation.z = Math.PI / 2;
    stirBar.position.y = 0.12;
    stirBar.renderOrder = 1;
    vesselGroup.add(stirBar);

    const swirlRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.015, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.36, depthWrite: false })
    );
    swirlRing.rotation.x = Math.PI / 2;
    swirlRing.renderOrder = 3;
    vesselGroup.add(swirlRing);

    // Impact ripple ring on liquid surface when pouring stream lands
    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.14, 32), rippleMat);
    rippleRing.rotation.x = -Math.PI / 2;
    rippleRing.renderOrder = 4;
    vesselGroup.add(rippleRing);

    // 4. Instanced Particle Systems inside vessel
    const BUBBLE_COUNT = isSoftwareGl ? 36 : 64;
    const bubbleGeo = new THREE.SphereGeometry(0.036, 8, 8);
    const bubbleMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.08,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const bubblesInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BUBBLE_COUNT);
    bubblesInst.frustumCulled = false;
    bubblesInst.renderOrder = 3;
    vesselGroup.add(bubblesInst);
    const bubbleState = Array.from({ length: BUBBLE_COUNT }, (_, i) => ({
      angle: (i * 2.399) % (Math.PI * 2),
      radFrac: 0.12 + ((i * 0.37) % 0.72),
      yFrac: (i * 0.19) % 1,
      speed: 0.55 + ((i * 0.23) % 0.65),
      scale: 0.65 + ((i * 0.17) % 0.75),
    }));

    // 4b. 420+ MICRO-PARTICLE HEXAGONAL CRYSTAL CLOUD (Golden Rain & Nucleation Bloom!)
    const MICRO_COUNT = 420;
    const microGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.008, 6);
    const microMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.24,
      metalness: 0.65,
      emissive: '#F59E0B',
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 0.94,
    });
    const microInst = new THREE.InstancedMesh(microGeo, microMat, MICRO_COUNT);
    microInst.frustumCulled = false;
    microInst.renderOrder = 3;
    vesselGroup.add(microInst);

    const microState = Array.from({ length: MICRO_COUNT }, (_, i) => {
      const seed1 = ((i * 73.137) % 1000) / 1000;
      const seed2 = ((i * 19.719) % 1000) / 1000;
      const seed3 = ((i * 41.911) % 1000) / 1000;
      return {
        angle: i * 2.39996,
        radFrac: Math.sqrt(seed1) * 0.88,
        y: 0.08 + seed2 * 0.18,
        ySettled: 0.055 + seed2 * 0.17,
        vy: 0,
        vx: 0,
        vz: 0,
        x: 0,
        z: 0,
        rotX: seed1 * Math.PI,
        rotY: seed2 * Math.PI,
        rotZ: seed3 * Math.PI,
        spinSpeed: 0.8 + seed3 * 2.4,
        scale: 0.62 + seed3 * 0.88,
        tintOffset: (seed2 - 0.5) * 0.22,
        phase: i * 0.37,
        suspended: 0,
      };
    });

    // Seed initial instance colors
    for (let i = 0; i < MICRO_COUNT; i++) {
      _tmpColor.set('#FACC15');
      microInst.setColorAt(i, _tmpColor);
    }
    if (microInst.instanceColor) microInst.instanceColor.needsUpdate = true;

    const METAL_COUNT = 14;
    const metalGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const metalMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.26, metalness: 0.88 });
    const metalInst = new THREE.InstancedMesh(metalGeo, metalMat, METAL_COUNT);
    metalInst.frustumCulled = false;
    metalInst.renderOrder = 2;
    vesselGroup.add(metalInst);
    const metalState = Array.from({ length: METAL_COUNT }, (_, i) => ({
      angle: (i * 2.1) % (Math.PI * 2),
      radFrac: 0.1 + ((i * 0.31) % 0.58),
      rot: i * 0.6,
      scale: 0.8 + ((i * 0.13) % 0.45),
    }));

    const PLATED_COUNT = 22;
    const platedGeo = new THREE.OctahedronGeometry(0.062, 0);
    const platedMat = new THREE.MeshStandardMaterial({ color: '#C86D3B', roughness: 0.16, metalness: 0.94 });
    const platedInst = new THREE.InstancedMesh(platedGeo, platedMat, PLATED_COUNT);
    platedInst.frustumCulled = false;
    platedInst.renderOrder = 3;
    vesselGroup.add(platedInst);
    const platedState = Array.from({ length: PLATED_COUNT }, (_, i) => ({
      angle: (i * 2.618) % (Math.PI * 2),
      radFrac: 0.12 + ((i * 0.29) % 0.62),
      heightOff: 0.09 + ((i % 4) * 0.055),
      scale: 0.72 + ((i * 0.17) % 0.68),
      rot: i * 0.85,
    }));

    const STEAM_COUNT = isSoftwareGl ? 14 : 24;
    const steamGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const steamMat = new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.18, depthWrite: false });
    const steamInst = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_COUNT);
    steamInst.frustumCulled = false;
    steamInst.renderOrder = 6;
    scene.add(steamInst);
    const steamState = Array.from({ length: STEAM_COUNT }, (_, i) => ({
      phase: i / STEAM_COUNT,
      angle: i * 2.4,
      spread: 0.12 + (i % 5) * 0.05,
    }));

    const FUME_COUNT = isSoftwareGl ? 16 : 28;
    const fumeGeo = new THREE.SphereGeometry(0.17, 8, 8);
    const fumeMat = new THREE.MeshBasicMaterial({ color: '#9A3412', transparent: true, opacity: 0.32, depthWrite: false });
    const fumeInst = new THREE.InstancedMesh(fumeGeo, fumeMat, FUME_COUNT);
    fumeInst.frustumCulled = false;
    fumeInst.renderOrder = 6;
    scene.add(fumeInst);
    const fumeState = Array.from({ length: FUME_COUNT }, (_, i) => ({
      phase: i / FUME_COUNT,
      angle: i * 1.97,
      spread: 0.08 + (i % 6) * 0.04,
    }));

    // 4d. Gas Delivery Rig
    const gasRigGroup = new THREE.Group();
    gasRigGroup.visible = false;
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.88, metalness: 0.05 });
    const gasStopper = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.33, 0.22, 22), rubberMat);
    gasRigGroup.add(gasStopper);
    const JAR_X = 1.95;
    const JAR_Z = 1.55;
    const jarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.08, 28), darkMetalMat);
    jarBase.position.set(JAR_X, 0.04, JAR_Z);
    gasRigGroup.add(jarBase);
    const jarGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 1.62, isSoftwareGl ? 22 : 34, 1, true),
      glassMat
    );
    jarGlass.position.set(JAR_X, 0.89, JAR_Z);
    jarGlass.renderOrder = 5;
    gasRigGroup.add(jarGlass);
    const jarRim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.032, 8, 28), glassMat);
    jarRim.rotation.x = Math.PI / 2;
    jarRim.position.set(JAR_X, 1.7, JAR_Z);
    gasRigGroup.add(jarRim);
    const jarCap = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 10, 24), rubberMat);
    jarCap.rotation.x = Math.PI / 2;
    jarCap.position.set(JAR_X, 1.7, JAR_Z);
    gasRigGroup.add(jarCap);
    const gasJarFillMat = new THREE.MeshBasicMaterial({
      color: '#9A3412',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const gasJarFill = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.48, 22), gasJarFillMat);
    gasJarFill.position.set(JAR_X, 0.84, JAR_Z);
    gasJarFill.renderOrder = 3;
    gasRigGroup.add(gasJarFill);

    const makeGasTubeGeo = (v: VesselType, baseY: number) => {
      const lipY = baseY + getVesselHeightAndRadius(v).lipY;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, lipY - 0.05, 0),
        new THREE.Vector3(0, lipY + 0.56, 0),
        new THREE.Vector3(0.48, lipY + 0.82, 0.38),
        new THREE.Vector3(1.52, lipY + 0.44, 1.2),
        new THREE.Vector3(JAR_X, 2.15, JAR_Z),
        new THREE.Vector3(JAR_X, 0.58, JAR_Z),
      ]);
      return new THREE.TubeGeometry(curve, 36, 0.044, 10, false);
    };
    const gasTubeMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.58,
      roughness: 0.1,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const gasTubeMesh = new THREE.Mesh(makeGasTubeGeo(liveRef.current.vessel, 0.57), gasTubeMat);
    gasTubeMesh.renderOrder = 5;
    gasRigGroup.add(gasTubeMesh);
    scene.add(gasRigGroup);

    // 5. Dispensers (Buret / Pipette)
    const buretGroup = new THREE.Group();
    buretGroup.position.set(0, 4.18, 0);
    scene.add(buretGroup);
    const buretGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 3.05, isSoftwareGl ? 20 : 32, 1, true),
      glassMat
    );
    buretGlass.position.y = 1.52;
    buretGlass.renderOrder = 5;
    buretGroup.add(buretGlass);
    const buretRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 8, 28), glassMat);
    buretRim.rotation.x = Math.PI / 2;
    buretRim.position.y = 3.05;
    buretRim.renderOrder = 5;
    buretGroup.add(buretRim);
    const buretTicksTex = createBuretTicksTexture(maxAniso);
    const buretScaleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.216, 0.216, 2.9, 24, 1, true),
      new THREE.MeshBasicMaterial({ map: buretTicksTex, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.FrontSide })
    );
    buretScaleMesh.position.y = 1.54;
    buretScaleMesh.rotation.y = 0.26;
    buretScaleMesh.renderOrder = 6;
    buretGroup.add(buretScaleMesh);
    const buretTaper = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.055, 0.45, 20, 1, true), glassMat);
    buretTaper.position.y = -0.22;
    buretGroup.add(buretTaper);
    const stopcockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 16), ptfeMat);
    stopcockBody.rotation.z = Math.PI / 2;
    stopcockBody.position.set(0, -0.32, 0);
    buretGroup.add(stopcockBody);
    const stopcockHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.28, 0.07),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', roughness: 0.3, metalness: 0.25 })
    );
    stopcockHandle.position.set(0.24, -0.32, 0);
    buretGroup.add(stopcockHandle);
    const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.38, 16), glassMat);
    nozzleTip.position.y = -0.64;
    buretGroup.add(nozzleTip);
    const buretLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 2.55, 18),
      new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.5, roughness: 0.14, depthWrite: false })
    );
    buretLiquid.position.y = 1.38;
    buretLiquid.renderOrder = 2;
    buretGroup.add(buretLiquid);

    const pipetteGroup = new THREE.Group();
    pipetteGroup.position.set(0, 4.15, 0);
    const pipTube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.55, 20, 1, true), glassMat);
    pipTube.position.y = 0.72;
    const pipTip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.026, 0.65, 18, 1, true), glassMat);
    pipTip.position.y = -0.38;
    const pipBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 14),
      new THREE.MeshStandardMaterial({ color: '#0891B2', roughness: 0.62, metalness: 0.05 })
    );
    pipBulb.scale.set(0.92, 1.38, 0.92);
    pipBulb.position.y = 1.65;
    const pipFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 1.1, 14),
      new THREE.MeshPhysicalMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.6, depthWrite: false })
    );
    pipFill.position.y = 0.55;
    pipetteGroup.add(pipTube, pipTip, pipBulb, pipFill);
    scene.add(pipetteGroup);

    // 5b. VIDEO-INSPIRED COMPOSITE TILTED POURING BEAKER + CONTINUOUS STREAM
    const pourGroup = new THREE.Group();
    pourGroup.visible = false;
    const pourGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.39, 0.98, 28, 1, true),
      glassMat
    );
    pourGlass.renderOrder = 6;
    const pourBottom = new THREE.Mesh(new THREE.CircleGeometry(0.39, 24), glassMat);
    pourBottom.rotation.x = Math.PI / 2;
    pourBottom.position.y = -0.49;
    const pourRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.026, 8, 28), glassMat);
    pourRim.rotation.x = Math.PI / 2;
    pourRim.position.y = 0.49;
    const pourFillMat = new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.82,
      roughness: 0.14,
      depthWrite: false,
    });
    const pourFill = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.35, 0.58, 24), pourFillMat);
    pourFill.position.y = -0.18;
    pourFill.renderOrder = 4;
    const pourScaleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.428, 0.398, 0.72, 24, 1, true, -0.5, 1.0),
      vesselScaleMat
    );
    pourScaleMesh.position.y = 0.02;
    pourScaleMesh.renderOrder = 7;
    pourGroup.add(pourGlass, pourBottom, pourRim, pourFill, pourScaleMesh);
    scene.add(pourGroup);

    const streamMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.86,
      roughness: 0.08,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const streamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 1.0, 12), streamMat);
    streamMesh.visible = false;
    streamMesh.renderOrder = 6;
    scene.add(streamMesh);

    // Falling droplet/solid pool
    const dropGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const drops = Array.from({ length: 10 }, () => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#E0F2FE',
        roughness: 0.14,
        metalness: 0.05,
        transparent: true,
        opacity: 0.92,
      });
      const m = new THREE.Mesh(dropGeo, mat);
      m.visible = false;
      m.renderOrder = 4;
      scene.add(m);
      return { mesh: m, mat, active: false, y: 3.4, vy: 0, xOff: 0, zOff: 0 };
    });

    // 6. Digital pH Meter (right)
    const phGroup = new THREE.Group();
    const phBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 0.52), darkMetalMat);
    phBody.position.set(2.45, 0.41, -0.35);
    phBody.rotation.y = -0.36;
    const phLcd = createLcdCanvas('pH METER', '#22D3EE');
    const phLcdPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.58), new THREE.MeshBasicMaterial({ map: phLcd.tex }));
    phLcdPlane.position.set(2.35, 0.44, -0.08);
    phLcdPlane.rotation.y = -0.36;
    const phProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.35, 14), darkMetalMat);
    phProbe.position.set(0.28, 2.25, 0.22);
    phProbe.rotation.z = -0.11;
    const phTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', emissive: '#0891B2', emissiveIntensity: 0.7 })
    );
    phTip.position.set(0.15, 1.08, 0.22);
    const phCable = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.41, 3.38, 0.22),
          new THREE.Vector3(1.18, 3.85, 0.0),
          new THREE.Vector3(2.05, 2.2, -0.3),
          new THREE.Vector3(2.45, 0.78, -0.35),
        ]),
        28,
        0.022,
        8,
        false
      ),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
    );
    phGroup.add(phBody, phLcdPlane, phProbe, phTip, phCable);
    scene.add(phGroup);

    // 7. Digital Thermometer (left-front)
    const thermoGroup = new THREE.Group();
    const thermoBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 0.52), darkMetalMat);
    thermoBody.position.set(-2.55, 0.41, 0.45);
    thermoBody.rotation.y = 0.42;
    const thermoLcd = createLcdCanvas('THERMO', '#F59E0B');
    const thermoLcdPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.58), new THREE.MeshBasicMaterial({ map: thermoLcd.tex }));
    thermoLcdPlane.position.set(-2.43, 0.44, 0.71);
    thermoLcdPlane.rotation.y = 0.42;
    const thermoProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.45, 12), steelMat);
    thermoProbe.position.set(-0.24, 2.28, 0.16);
    thermoProbe.rotation.z = 0.09;
    const thermoCable = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.35, 3.45, 0.16),
          new THREE.Vector3(-1.25, 3.85, 0.3),
          new THREE.Vector3(-2.15, 2.1, 0.45),
          new THREE.Vector3(-2.55, 0.78, 0.45),
        ]),
        28,
        0.02,
        8,
        false
      ),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 })
    );
    thermoGroup.add(thermoBody, thermoLcdPlane, thermoProbe, thermoCable);
    scene.add(thermoGroup);

    // Runtime animation state
    let curVessel: VesselType | null = null;
    let curLiquidFrac = -1;
    let curGasTubeSig = '';
    let curMicroColorSig = '';
    let gasBurst = 0;
    let dripTimer = 0;
    let bulbSqueeze = 0;
    let rippleProgress = 1;
    let lastPhSig = '';
    let lastThermoSig = '';
    let lastNow = performance.now();
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let inView = true;

    // Active tilted pour animation state
    const pourAnim = {
      active: false,
      elapsed: 0,
      duration: 1.55,
      hex: '#E0F2FE',
      phase: 'aq' as 'aq' | 'l' | 's',
      nucleated: false,
      nucleationHex: null as string | null,
      dripCooldown: 0,
    };

    const triggerNucleationBloom = (impactY: number, impactX: number, impactZ: number, burstStrength = 1.0) => {
      rippleProgress = 0;
      for (let i = 0; i < MICRO_COUNT; i++) {
        const p = microState[i];
        const spreadA = (i * 2.39996 + Math.random() * 0.4) % (Math.PI * 2);
        const speed = (0.28 + Math.random() * 0.85) * burstStrength;
        p.x = impactX + Math.cos(spreadA) * (0.04 + Math.random() * 0.14);
        p.z = impactZ + Math.sin(spreadA) * (0.04 + Math.random() * 0.14);
        p.y = Math.max(0.14, impactY - 0.04 - Math.random() * 0.24);
        p.vx = Math.cos(spreadA) * speed;
        p.vz = Math.sin(spreadA) * speed;
        p.vy = -(0.12 + Math.random() * 0.42);
        p.suspended = 1.0;
      }
    };

    const spawnDrop = (isSolid = false, hex = '#E0F2FE', xStart = 0, yStart = 3.36, zStart = 0) => {
      const slot = drops.find((d) => !d.active);
      if (!slot) return;
      slot.active = true;
      slot.y = yStart;
      slot.vy = isSolid ? 0.65 : 0.4;
      slot.xOff = xStart + (isSolid ? (Math.random() - 0.5) * 0.16 : 0);
      slot.zOff = zStart + (isSolid ? (Math.random() - 0.5) * 0.16 : 0);
      slot.mat.color.set(hex);
      slot.mesh.scale.setScalar(isSolid ? 1.15 : 0.92);
      slot.mesh.position.set(slot.xOff, slot.y, slot.zOff);
      slot.mesh.visible = true;
    };

    const rebuildVessel = (v: VesselType, frac: number) => {
      if (v !== curVessel) {
        curVessel = v;
        const spec = getVesselHeightAndRadius(v);
        const g = new THREE.LatheGeometry(buildGlassProfile(v), isSoftwareGl ? 28 : 44);
        vesselGlass.geometry.dispose();
        vesselGlass.geometry = g;
        vesselScaleMesh.geometry.dispose();
        vesselScaleMesh.geometry = new THREE.CylinderGeometry(
          spec.scaleRadius,
          spec.scaleRadius * (v === 'erlenmeyer' ? 1.24 : 1.0),
          spec.scaleHeight,
          36,
          1,
          true,
          -Math.PI * 0.45,
          Math.PI * 0.9
        );
        vesselScaleMesh.position.y = spec.scaleCenterY;
        corkRing.visible = v === 'round_flask';
        tubeStandGroup.visible = v === 'test_tube';
        const narrow = v === 'test_tube';
        phProbe.position.x = narrow ? 0.16 : 0.28;
        phTip.position.x = narrow ? 0.08 : 0.15;
        thermoProbe.position.x = narrow ? -0.14 : -0.24;
        curLiquidFrac = -1;
      }
      const clamped = Math.max(0.14, Math.min(0.86, frac));
      if (Math.abs(clamped - curLiquidFrac) > 0.01) {
        curLiquidFrac = clamped;
        const lg = new THREE.LatheGeometry(buildLiquidProfile(v, clamped), isSoftwareGl ? 24 : 36);
        liquidMesh.geometry.dispose();
        liquidMesh.geometry = lg;
      }
    };

    const updateMicroColors = (hex: string, isGold: boolean) => {
      const sig = `${hex}:${isGold}`;
      if (sig === curMicroColorSig) return;
      curMicroColorSig = sig;
      const base = new THREE.Color(hex);
      const hsl = { h: 0, s: 0, l: 0 };
      base.getHSL(hsl);
      for (let i = 0; i < MICRO_COUNT; i++) {
        const p = microState[i];
        const lit = isGold
          ? Math.max(0.38, Math.min(0.78, hsl.l + p.tintOffset * 0.85))
          : Math.max(0.2, Math.min(0.92, hsl.l + p.tintOffset * 0.45));
        _tmpColor.setHSL(hsl.h + (isGold ? p.tintOffset * 0.06 : 0), hsl.s, lit);
        microInst.setColorAt(i, _tmpColor);
      }
      if (microInst.instanceColor) microInst.instanceColor.needsUpdate = true;
      microMat.metalness = isGold ? 0.82 : 0.06;
      microMat.roughness = isGold ? 0.18 : 0.78;
      microMat.emissive.set(isGold ? '#D97706' : '#000000');
      microMat.emissiveIntensity = isGold ? 0.28 : 0;
    };

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const st = liveRef.current;

      const fillFrac = Math.min(0.86, 0.16 + (st.volumeMl / 120) * 0.68);
      rebuildVessel(st.vessel, fillFrac);
      liquidMesh.visible = st.volumeMl > 0.2;

      const vSpec = getVesselHeightAndRadius(st.vessel);
      const hTop = vSpec.minLiquidY + Math.max(0.14, fillFrac) * (vSpec.maxLiquidY - vSpec.minLiquidY);

      _targetColor.set(st.metrics.solutionHex);
      _color.copy(liquidMat.color).lerp(_targetColor, 1 - Math.exp(-7 * dt));
      liquidMat.color.copy(_color);
      liquidMat.opacity = 0.62 + st.metrics.turbidity * 0.26;

      // Apparatus swap: hotplate vs spirit burner
      const useBurner = st.heaterType === 'spirit_burner';
      hotplateGroup.visible = !useBurner;
      spiritBurnerGroup.visible = useBurner;
      const vesselBaseY = useBurner ? 1.04 : 0.57;
      const yLift = vesselBaseY - 0.57;
      vesselGroup.position.y = vesselBaseY;
      corkRing.position.y = vesselBaseY + 0.06;
      tubeStandGroup.position.y = yLift;
      clampGroup.position.y = yLift;
      buretGroup.position.y = 4.18 + yLift;
      pipetteGroup.position.y = 4.15 + yLift;
      phProbe.position.y = 2.25 + yLift;
      phTip.position.y = 1.08 + yLift;
      thermoProbe.position.y = 2.28 + yLift;

      // Spirit burner flame
      const showFlame = useBurner && st.heatingOn;
      flameOuter.visible = showFlame;
      flameInner.visible = showFlame;
      if (showFlame) {
        const flicker = 0.92 + Math.sin(now * 0.022) * 0.1 + Math.sin(now * 0.047) * 0.06;
        const intensity = Math.max(0.55, Math.min(1.25, (st.heaterTargetC - 25) / 55));
        flameOuter.scale.set(0.9 + Math.sin(now * 0.019) * 0.08, flicker * intensity, 0.9);
        flameInner.scale.set(0.92, (0.9 + Math.cos(now * 0.029) * 0.08) * intensity, 0.92);
      }

      // Gas collection rig
      gasRigGroup.visible = st.showGasCollection;
      if (st.showGasCollection) {
        const stopperScale = st.vessel === 'beaker' ? 2.25 : st.vessel === 'test_tube' ? 1.12 : 1.0;
        gasStopper.position.set(0, vesselBaseY + vSpec.lipY - 0.06, 0);
        gasStopper.scale.set(stopperScale, 1, stopperScale);
        const tubeSig = `${st.vessel}:${vesselBaseY.toFixed(2)}`;
        if (tubeSig !== curGasTubeSig) {
          curGasTubeSig = tubeSig;
          gasTubeMesh.geometry.dispose();
          gasTubeMesh.geometry = makeGasTubeGeo(st.vessel, vesselBaseY);
        }
        const no2Amt = st.metrics.no2Intensity;
        const hasGas = st.metrics.gasTotalMl > 2;
        gasJarFillMat.color.set(st.metrics.activeGasHex);
        const targetJarOpacity = no2Amt > 0.02
          ? Math.min(0.68, 0.16 + no2Amt * 0.52)
          : hasGas
            ? 0.12
            : 0;
        gasJarFillMat.opacity = THREE.MathUtils.damp(gasJarFillMat.opacity, targetJarOpacity, 5, dt);
      }

      // Dispensers (temporarily fade back while tilted pouring beaker performs)
      const hideFixedDispenser = pourAnim.active && !st.showGasCollection;
      buretGroup.visible = !st.showGasCollection && !hideFixedDispenser && st.dispenser === 'buret';
      pipetteGroup.visible = !st.showGasCollection && !hideFixedDispenser && st.dispenser === 'pipette';
      clampCollar.scale.setScalar(st.dispenser === 'buret' ? 1 : 0.78);
      stopcockHandle.rotation.x = THREE.MathUtils.damp(stopcockHandle.rotation.x, st.isDripping ? 1.15 : 0, 10, dt);
      bulbSqueeze = THREE.MathUtils.damp(bulbSqueeze, st.isDripping ? 1 : 0, 12, dt);
      pipBulb.scale.set(0.92 + bulbSqueeze * 0.08, 1.38 - bulbSqueeze * 0.28, 0.92 + bulbSqueeze * 0.08);

      // Meters
      phGroup.visible = st.showPhMeter;
      thermoGroup.visible = st.showThermometer;

      // Animate TILTED POURING BEAKER + CONTINUOUS FLUID STREAM
      const liquidWorldY = vesselBaseY + hTop;
      if (pourAnim.active) {
        pourAnim.elapsed += dt;
        const u = pourAnim.elapsed / pourAnim.duration;
        const lipWorldY = vesselBaseY + vSpec.lipY;
        const pourBaseX = -0.62;
        const pourBaseY = lipWorldY + 1.02;

        if (u >= 1.0) {
          pourAnim.active = false;
          pourGroup.visible = false;
          streamMesh.visible = false;
        } else {
          pourGroup.visible = true;
          pourFillMat.color.set(pourAnim.hex);
          pourFill.visible = pourAnim.phase !== 's';

          let enterT = 1;
          let tiltRad = 0;
          let streaming = false;
          if (u < 0.22) {
            enterT = u / 0.22;
            const e = 1 - Math.pow(1 - enterT, 3);
            pourGroup.position.set(-2.35 + (pourBaseX + 2.35) * e, pourBaseY + 0.55 * (1 - e), 0);
            tiltRad = -0.18 * e;
          } else if (u < 0.74) {
            const p = (u - 0.22) / 0.52;
            pourGroup.position.set(pourBaseX, pourBaseY, 0);
            tiltRad = -0.18 - Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * 1.05;
            streaming = p > 0.14 && p < 0.88;
            if (!pourAnim.nucleated && p > 0.34) {
              pourAnim.nucleated = true;
              if (pourAnim.nucleationHex) {
                triggerNucleationBloom(hTop, -0.08, 0, 1.0);
              } else {
                rippleProgress = 0;
              }
            }
          } else {
            const ret = (u - 0.74) / 0.26;
            const e = ret * ret;
            pourGroup.position.set(pourBaseX - 1.85 * e, pourBaseY + 0.65 * e, 0);
            tiltRad = -1.23 * (1 - e);
          }

          pourGroup.rotation.set(0, 0, tiltRad);
          // Estimate spout position in world space
          const spoutX = pourGroup.position.x + Math.sin(-tiltRad) * 0.58 + 0.24;
          const spoutY = pourGroup.position.y + Math.cos(-tiltRad) * 0.15 - 0.16;

          if (streaming && pourAnim.phase !== 's') {
            streamMesh.visible = true;
            const len = Math.max(0.25, spoutY - liquidWorldY);
            streamMesh.scale.set(1, len, 1);
            streamMesh.position.set(spoutX * 0.55, liquidWorldY + len * 0.5, 0);
            streamMesh.rotation.set(0, 0, Math.atan2(spoutX * 0.45, len) * 0.45);
            streamMat.color.set(pourAnim.hex);
            rippleProgress = Math.min(0.65, rippleProgress * 0.92);
          } else {
            streamMesh.visible = false;
            if (u >= 0.65 && u < 0.84) {
              pourAnim.dripCooldown -= dt;
              if (pourAnim.dripCooldown <= 0) {
                pourAnim.dripCooldown = 0.095;
                spawnDrop(pourAnim.phase === 's', pourAnim.hex, -0.05, spoutY, 0);
              }
            }
          }
          if (streaming && pourAnim.phase === 's') {
            pourAnim.dripCooldown -= dt;
            if (pourAnim.dripCooldown <= 0) {
              pourAnim.dripCooldown = 0.06;
              spawnDrop(true, pourAnim.hex, -0.06, spoutY, 0);
            }
          }
        }
      }

      // Surface impact ripple ring
      if (rippleProgress < 1) {
        rippleProgress = Math.min(1, rippleProgress + dt * 1.15);
        rippleRing.visible = st.volumeMl > 1;
        rippleRing.position.set(-0.04, hTop + 0.012, 0);
        const maxRad = vSpec.innerRadiusAt(hTop) * 2.1;
        rippleRing.scale.setScalar(0.5 + rippleProgress * maxRad);
        rippleMat.opacity = (1 - rippleProgress) * 0.58;
      } else {
        rippleRing.visible = false;
      }

      // Stir bar & swirl ring
      if (st.stirring && st.volumeMl > 2) {
        stirBar.rotation.y += dt * 11;
        swirlRing.visible = true;
        swirlRing.position.y = hTop - 0.015;
        swirlRing.rotation.z += dt * 5.5;
        const sc = (st.vessel === 'test_tube' ? 0.55 : 0.92) + Math.sin(now * 0.008) * 0.06;
        swirlRing.scale.set(sc, sc, 1);
      } else {
        swirlRing.visible = false;
      }

      // Hotplate glow
      const glowTarget = !useBurner && st.heatingOn
        ? Math.max(0.18, Math.min(1.0, (st.heaterTargetC - 30) / 75))
        : !useBurner && st.temperatureC > 45
          ? Math.min(0.45, (st.temperatureC - 40) / 70)
          : 0;
      ceramicMat.emissiveIntensity = THREE.MathUtils.damp(ceramicMat.emissiveIntensity, glowTarget, 4, dt);

      // Active dripping drops
      if (st.isDripping && !st.showGasCollection && !pourAnim.active) {
        dripTimer += dt;
        if (dripTimer >= 0.26) {
          dripTimer = 0;
          spawnDrop(false, '#E0F2FE');
        }
      }
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!d.active) continue;
        d.vy += 9.8 * dt;
        d.y -= d.vy * dt;
        d.mesh.position.set(d.xOff, d.y, d.zOff);
        if (d.y <= liquidWorldY) {
          d.active = false;
          d.mesh.visible = false;
        }
      }

      // Gas bubbles (Henry's law thermal multiplier + boiling)
      gasBurst = Math.max(0, gasBurst - dt * (0.2 / st.metrics.henryGasFactor));
      const boilingFactor = st.temperatureC > 92 ? Math.min(1, (st.temperatureC - 92) / 8) : 0;
      const bubbleActive = Math.max(gasBurst, boilingFactor);
      bubblesInst.visible = bubbleActive > 0.03 && st.volumeMl > 2;
      if (bubblesInst.visible) {
        bubbleMat.color.set(st.metrics.no2Intensity > 0.05 ? st.metrics.activeGasHex : '#F8FAFC');
        const visibleCount = Math.max(6, Math.floor(BUBBLE_COUNT * bubbleActive));
        for (let i = 0; i < BUBBLE_COUNT; i++) {
          if (i >= visibleCount) {
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            bubblesInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const b = bubbleState[i];
          b.yFrac = (b.yFrac + dt * b.speed * st.metrics.henryGasFactor * (0.7 + bubbleActive)) % 1;
          const by = vSpec.minLiquidY + 0.05 + b.yFrac * Math.max(0.2, hTop - vSpec.minLiquidY - 0.06);
          const maxR = Math.max(0.12, vSpec.innerRadiusAt(by) - 0.11);
          const br = b.radFrac * maxR;
          const ang = b.angle + (st.stirring ? now * 0.002 : 0);
          _dummy.position.set(Math.cos(ang) * br, by, Math.sin(ang) * br);
          _dummy.scale.setScalar(b.scale * (0.85 + b.yFrac * 0.45));
          _dummy.updateMatrix();
          bubblesInst.setMatrixAt(i, _dummy.matrix);
        }
        bubblesInst.instanceMatrix.needsUpdate = true;
      }

      // 420+ MICRO-PARTICLE NUCLEATION CLOUD & GOLDEN RAIN CRYSTAL PHYSICS
      const precipG = st.metrics.precipitateTotalG;
      microInst.visible = precipG > 0.008 && st.volumeMl > 1;
      if (microInst.visible) {
        const isGold = st.metrics.dominantPrecipitateIsGold;
        updateMicroColors(st.metrics.precipitateHex, isGold);
        const fillRatio = Math.min(1, precipG / 0.55);
        const activeCount = Math.max(40, Math.floor(MICRO_COUNT * Math.max(0.22, fillRatio)));
        const rainActive = st.metrics.isGoldenRainActive && isGold;

        for (let i = 0; i < MICRO_COUNT; i++) {
          if (i >= activeCount) {
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            microInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const p = microState[i];
          if (p.suspended > 0.02) {
            // Active burst cloud billowing down and outward from pour impact
            p.x += p.vx * dt;
            p.z += p.vz * dt;
            p.y += p.vy * dt;
            p.vx *= Math.exp(-2.1 * dt);
            p.vz *= Math.exp(-2.1 * dt);
            p.vy -= 0.18 * dt; // gentle gravity
            const maxR = Math.max(0.12, vSpec.innerRadiusAt(p.y) - 0.1);
            const r = Math.hypot(p.x, p.z);
            if (r > maxR) {
              p.x = (p.x / r) * maxR;
              p.z = (p.z / r) * maxR;
              p.vx *= -0.35;
              p.vz *= -0.35;
            }
            if (st.stirring) {
              const swirlAng = Math.atan2(p.z, p.x) + dt * 1.9;
              p.x = Math.cos(swirlAng) * Math.min(maxR, r);
              p.z = Math.sin(swirlAng) * Math.min(maxR, r);
            }
            if (p.y <= p.ySettled) {
              p.y = p.ySettled;
              p.vy = 0;
              p.suspended = Math.max(0, p.suspended - dt * 1.4);
            } else {
              p.suspended = Math.max(0, p.suspended - dt * 0.22);
            }
            _dummy.position.set(p.x, p.y, p.z);
          } else {
            // Settled gradient cloud bed (OR shimmering Golden Rain cascade!)
            const baseAng = p.angle + (st.stirring ? now * 0.002 : 0) + (rainActive ? Math.sin(now * 0.001 + p.phase) * 0.08 : 0);
            let py = p.ySettled;
            if (rainActive && i % 3 === 0) {
              // Continuous cascading golden flakes mimicking cooling supersaturation rain
              const rainCycle = (now * 0.00018 + p.phase) % 1;
              py = Math.max(p.ySettled, hTop * (1 - rainCycle * 0.92));
            } else if (st.stirring) {
              const lift = (0.14 + Math.abs(Math.sin(now * 0.0018 + p.phase)) * 0.35) * Math.min(1, hTop - 0.1);
              py = p.ySettled + lift * (i % 2 === 0 ? 1 : 0.4);
            }
            const maxR = Math.max(0.12, vSpec.innerRadiusAt(py) - 0.11);
            const pr = p.radFrac * maxR;
            p.x = Math.cos(baseAng) * pr;
            p.z = Math.sin(baseAng) * pr;
            p.y = py;
            _dummy.position.set(p.x, p.y, p.z);
          }
          p.rotX += dt * p.spinSpeed * (p.suspended > 0.05 || st.stirring || rainActive ? 1 : 0.1);
          p.rotY += dt * p.spinSpeed * 0.7 * (p.suspended > 0.05 || st.stirring || rainActive ? 1 : 0.08);
          _dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
          _dummy.scale.setScalar(p.scale * (isGold ? 1.05 : 0.92));
          _dummy.updateMatrix();
          microInst.setMatrixAt(i, _dummy.matrix);
        }
        microInst.instanceMatrix.needsUpdate = true;
      }

      // Unreacted metals / solids
      const metalG = st.metrics.unreactedMetalG;
      metalInst.visible = metalG > 0.02;
      if (metalInst.visible) {
        metalMat.color.set(st.metrics.unreactedMetalHex);
        const mRatio = Math.min(1, metalG / 2.0);
        const mCount = Math.max(2, Math.floor(METAL_COUNT * Math.max(0.2, mRatio)));
        for (let i = 0; i < METAL_COUNT; i++) {
          if (i >= mCount) {
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            metalInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const m = metalState[i];
          const maxR = Math.max(0.1, vSpec.innerRadiusAt(0.12) - 0.14);
          _dummy.position.set(Math.cos(m.angle) * m.radFrac * maxR, 0.1, Math.sin(m.angle) * m.radFrac * maxR);
          _dummy.rotation.set(m.rot, m.rot * 0.7, 0);
          _dummy.scale.setScalar(m.scale * (0.7 + mRatio * 0.4));
          _dummy.updateMatrix();
          metalInst.setMatrixAt(i, _dummy.matrix);
        }
        metalInst.instanceMatrix.needsUpdate = true;
      }

      // Plated metal crystals
      const platedG = st.metrics.platedMetalG;
      platedInst.visible = platedG > 0.01;
      if (platedInst.visible) {
        platedMat.color.set(st.metrics.platedMetalHex);
        const plRatio = Math.min(1, platedG / 1.4);
        const plCount = Math.max(4, Math.floor(PLATED_COUNT * Math.max(0.22, plRatio)));
        for (let i = 0; i < PLATED_COUNT; i++) {
          if (i >= plCount) {
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            platedInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const pl = platedState[i];
          const maxR = Math.max(0.1, vSpec.innerRadiusAt(pl.heightOff) - 0.14);
          _dummy.position.set(Math.cos(pl.angle) * pl.radFrac * maxR, pl.heightOff, Math.sin(pl.angle) * pl.radFrac * maxR);
          _dummy.rotation.set(pl.rot, pl.rot * 1.2 + now * 0.0004, pl.rot * 0.4);
          _dummy.scale.setScalar(pl.scale * (0.7 + plRatio * 0.65));
          _dummy.updateMatrix();
          platedInst.setMatrixAt(i, _dummy.matrix);
        }
        platedInst.instanceMatrix.needsUpdate = true;
      }

      // Rising steam (> 60°C)
      const steamFactor = st.temperatureC > 60 ? Math.min(1, (st.temperatureC - 60) / 40) : 0;
      steamInst.visible = steamFactor > 0.05 && !st.showGasCollection;
      if (steamInst.visible) {
        steamMat.opacity = 0.06 + steamFactor * 0.16;
        const mouthY = vesselBaseY + vSpec.lipY;
        for (let i = 0; i < STEAM_COUNT; i++) {
          const s = steamState[i];
          s.phase = (s.phase + dt * (0.28 + steamFactor * 0.35)) % 1;
          const sy = mouthY + s.phase * 1.45;
          const rad = s.spread * (0.6 + s.phase * 1.8);
          _dummy.position.set(Math.cos(s.angle + s.phase * 2) * rad, sy, Math.sin(s.angle + s.phase * 2) * rad);
          _dummy.scale.setScalar((0.55 + s.phase * 1.3) * (0.7 + steamFactor * 0.5));
          _dummy.updateMatrix();
          steamInst.setMatrixAt(i, _dummy.matrix);
        }
        steamInst.instanceMatrix.needsUpdate = true;
      }

      // Brown NO2 / N2O4 temperature-sensitive fumes
      const no2Lvl = st.metrics.no2Intensity;
      fumeInst.visible = no2Lvl > 0.04;
      if (fumeInst.visible) {
        fumeMat.color.set(st.metrics.activeGasHex);
        fumeMat.opacity = Math.min(0.46, 0.08 + no2Lvl * 0.36);
        const fCount = Math.max(6, Math.floor(FUME_COUNT * Math.min(1, 0.35 + no2Lvl * 0.65)));
        const mouthY = vesselBaseY + vSpec.lipY;
        for (let i = 0; i < FUME_COUNT; i++) {
          if (i >= fCount) {
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            fumeInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const fm = fumeState[i];
          fm.phase = (fm.phase + dt * (0.26 + no2Lvl * 0.32)) % 1;
          if (st.showGasCollection && i % 2 === 0) {
            const fy = 0.62 + fm.phase * 1.02;
            const fr = 0.08 + fm.spread * 0.7;
            _dummy.position.set(JAR_X + Math.cos(fm.angle + fm.phase * 3) * fr, fy, JAR_Z + Math.sin(fm.angle + fm.phase * 3) * fr);
            _dummy.scale.setScalar(0.65 + fm.phase * 0.55);
          } else {
            const fy = vesselBaseY + hTop + 0.1 + fm.phase * (st.showGasCollection ? mouthY - (vesselBaseY + hTop) - 0.12 : 1.75);
            const fr = fm.spread * (0.55 + fm.phase * (st.showGasCollection ? 0.5 : 2.1));
            _dummy.position.set(Math.cos(fm.angle + fm.phase * 2.2) * fr, fy, Math.sin(fm.angle + fm.phase * 2.2) * fr);
            _dummy.scale.setScalar((0.58 + fm.phase * (st.showGasCollection ? 0.35 : 1.25)) * (0.75 + no2Lvl * 0.4));
          }
          _dummy.updateMatrix();
          fumeInst.setMatrixAt(i, _dummy.matrix);
        }
        fumeInst.instanceMatrix.needsUpdate = true;
      }

      // LCD updates
      const phSig = `${st.metrics.pH.toFixed(2)}:${st.volumeMl.toFixed(0)}`;
      if (phSig !== lastPhSig) {
        lastPhSig = phSig;
        phLcd.draw(st.metrics.pH.toFixed(2), 'pH', `${st.volumeMl.toFixed(0)} mL`, '#22D3EE');
      }
      const tColor = st.temperatureC >= 60 ? '#FB923C' : st.temperatureC <= 19 ? '#60A5FA' : '#FCD34D';
      const tSig = `${st.temperatureC.toFixed(1)}:${st.heatingOn}`;
      if (tSig !== lastThermoSig) {
        lastThermoSig = tSig;
        thermoLcd.draw(st.temperatureC.toFixed(1), '°C', st.heatingOn ? `SET ${st.heaterTargetC}°` : 'AMBIENT', tColor);
      }

      controls.update();
      renderer.render(scene, camera);
    };

    const shouldRun = () => inView && !document.hidden && !disposed;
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
          lastNow = performance.now();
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

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      syncLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        syncLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);
    document.addEventListener('visibilitychange', syncLoop);

    let resizeRafId = 0;
    let lastW = 0;
    let lastH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nw = Math.max(Math.floor(entry.contentRect.width), 240);
      const nh = Math.max(Math.floor(entry.contentRect.height), 260);
      if (nw === lastW && nh === lastH) return;
      lastW = nw;
      lastH = nh;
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

    ctrlRef.current = {
      resetCamera: () => {
        camera.position.set(6.8, 5.1, 11.8);
        controls.target.set(0.15, 2.55, 0.1);
        controls.update();
      },
      triggerGasBurst: () => {
        gasBurst = 1.0;
      },
      triggerDropBurst: () => {
        spawnDrop(false, '#E0F2FE');
        setTimeout(() => {
          if (!disposed) spawnDrop(false, '#E0F2FE');
        }, 110);
      },
      triggerSolidBurst: (hex: string) => {
        spawnDrop(true, hex);
        setTimeout(() => {
          if (!disposed) spawnDrop(true, hex);
        }, 80);
      },
      triggerPour: (t: PourAnimationTrigger) => {
        pourAnim.active = true;
        pourAnim.elapsed = 0;
        pourAnim.hex = t.hex;
        pourAnim.phase = t.phase;
        pourAnim.nucleated = false;
        pourAnim.nucleationHex = t.nucleationHex ?? null;
        pourAnim.dripCooldown = 0;
        if (t.nucleationHex) {
          // Mild immediate swirl kick so particles animate crisply even during initial pour
          const vS = getVesselHeightAndRadius(liveRef.current.vessel);
          const fFrac = Math.min(0.86, 0.16 + (liveRef.current.volumeMl / 120) * 0.68);
          const yImpact = vS.minLiquidY + Math.max(0.14, fFrac) * (vS.maxLiquidY - vS.minLiquidY);
          setTimeout(() => {
            if (!disposed) triggerNucleationBloom(yImpact, -0.04, 0, t.isGoldenRain ? 1.15 : 0.9);
          }, 420);
        }
      },
    };

    prewarmRendererScene(renderer, scene, camera, isSoftwareGl);
    syncLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      window.clearTimeout(timerId);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      phLcd.tex.dispose();
      thermoLcd.tex.dispose();
      buretTicksTex.dispose();
      vesselScaleTex.dispose();
      bubblesInst.dispose();
      microInst.dispose();
      metalInst.dispose();
      steamInst.dispose();
      platedInst.dispose();
      fumeInst.dispose();
      if (scene.environment === envTexture) scene.environment = null;
      envTarget?.dispose();
      disposeObject3DTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      ctrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (gasBurstNonce > 0) ctrlRef.current?.triggerGasBurst();
  }, [gasBurstNonce]);

  useEffect(() => {
    if (dropBurstNonce > 0) ctrlRef.current?.triggerDropBurst();
  }, [dropBurstNonce]);

  useEffect(() => {
    if (solidBurstNonce > 0) ctrlRef.current?.triggerSolidBurst(solidBurstHex);
  }, [solidBurstNonce, solidBurstHex]);

  useEffect(() => {
    if (pourTrigger.nonce > 0) ctrlRef.current?.triggerPour(pourTrigger);
  }, [pourTrigger]);

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-xl border border-cyan-500/20 bg-[#040814] lg:h-[520px]">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-left compact telemetry (NO backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col gap-1 rounded-lg border border-cyan-500/25 bg-[#0A1224]/94 px-3 py-2">
        <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
          <span className="text-sm text-slate-200">{volumeMl.toFixed(0)} mL</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span
            className={`text-lg font-semibold ${
              temperatureC >= 60
                ? 'text-orange-300'
                : temperatureC <= 19
                  ? 'text-sky-300'
                  : 'text-amber-300'
            }`}
          >
            {temperatureC.toFixed(1)} °C
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-lg font-semibold text-cyan-300">pH {metrics.pH.toFixed(2)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm border border-white/25"
            style={{ backgroundColor: metrics.solutionHex }}
          />
          <span>{isEn ? metrics.colorLabel.en : metrics.colorLabel.vi}</span>
          {metrics.passivatedMetals.length > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-medium text-amber-300">
                {isEn
                  ? `Passivated: ${metrics.passivatedMetals.join(', ')}`
                  : `Thụ động hóa: ${metrics.passivatedMetals.join(', ')}`}
              </span>
            </>
          )}
          {metrics.activeGasFormula && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className={metrics.no2Intensity > 0.05 ? 'font-medium text-orange-300' : 'text-cyan-200'}>
                ↑ {metrics.activeGasFormula}
                {metrics.no2Intensity > 0.05 && ` (${isEn ? 'hotter = darker' : 'nóng đậm / lạnh nhạt'})`}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Top-right compact label + camera reset */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <span className="hidden rounded-lg border border-cyan-500/20 bg-[#0A1224]/92 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 sm:inline-block">
          {activeLabel}
        </span>
        <button
          type="button"
          onClick={() => ctrlRef.current?.resetCamera()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#0A1224]/94 text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-300"
          title={isEn ? 'Reset 3D camera' : 'Đặt lại góc nhìn 3D'}
          aria-label={isEn ? 'Reset 3D camera' : 'Đặt lại góc nhìn 3D'}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-right video-inspired quick controls (Heat & Stir) */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
        {onToggleStirring && (
          <button
            type="button"
            onClick={onToggleStirring}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              stirring
                ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-100'
                : 'border-cyan-500/25 bg-[#0A1224]/92 text-slate-300 hover:border-cyan-400/50'
            }`}
            title={isEn ? 'Toggle magnetic stirrer' : 'Bật / Tắt khuấy từ'}
          >
            <Waves className="h-3.5 w-3.5" />
            <span>{isEn ? 'Stir' : 'Khuấy'}</span>
          </button>
        )}
        {onToggleHeating && (
          <button
            type="button"
            onClick={onToggleHeating}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              heatingOn
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-100'
                : 'border-cyan-500/25 bg-[#0A1224]/92 text-slate-300 hover:border-amber-400/50'
            }`}
            title={isEn ? 'Toggle heating' : 'Bật / Tắt gia nhiệt'}
          >
            {heatingOn ? <Flame className="h-3.5 w-3.5 text-amber-300" /> : <Thermometer className="h-3.5 w-3.5 text-amber-300" />}
            <span>{heatingOn ? `${heaterTargetC}°C` : isEn ? 'Heat' : 'Đun nóng'}</span>
          </button>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-cyan-500/15 bg-[#0A1224]/90 px-2.5 py-1 text-[11px] text-slate-400">
        {isEn ? 'Drag to orbit · Scroll to zoom' : 'Kéo để xoay · Cuộn để phóng to'}
      </div>

      {webglUnavailable && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#040814]/95 p-6 text-center text-sm text-amber-300">
          {isEn
            ? 'WebGL 3D is unavailable in this browser context. You can still mix chemicals and inspect stoichiometry below.'
            : 'Không khởi tạo được WebGL 3D trên trình duyệt này. Bạn vẫn có thể phối trộn hóa chất và xem tính toán ở phía dưới.'}
        </div>
      )}
    </div>
  );
}
