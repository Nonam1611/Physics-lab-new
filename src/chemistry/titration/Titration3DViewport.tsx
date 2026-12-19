import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw } from 'lucide-react';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObject3DTree,
  getOptimalPixelRatio,
  prewarmRendererScene,
  scheduleAfterDraw,
} from '../../shared/threeUtils';
import type { TitrationSnapshot } from './titrationEngine';

export interface Titration3DViewportProps {
  snapshot: TitrationSnapshot;
  maxVolMl: number;
  titrantFormula: 'NaOH' | 'HCl';
  analyteFormula: string;
  isPlaying: boolean;
  stirring: boolean;
  dripSpeedMlPerSec: number;
  isEn: boolean;
  dropPulseNonce: number;
}

const _tmpColor = new THREE.Color();
const _targetColor = new THREE.Color();

function drawBuretScale(canvas: HTMLCanvasElement, maxVolMl: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const majorSteps = 5;
  const minorPerMajor = 5;
  const topY = 90;
  const bottomY = 930;
  const spanY = bottomY - topY;

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
  ctx.font = 'bold 28px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const totalMinor = majorSteps * minorPerMajor;
  for (let i = 0; i <= totalMinor; i++) {
    const t = i / totalMinor;
    const y = topY + t * spanY;
    const isMajor = i % minorPerMajor === 0;
    const xStart = 212;
    const xLen = isMajor ? 56 : 26;
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(xStart + xLen, y);
    ctx.stroke();

    if (isMajor) {
      const volLabel = Math.round(t * maxVolMl);
      ctx.fillText(`${volLabel}`, xStart + xLen + 12, y);
    }
  }

  ctx.font = 'bold 26px monospace';
  ctx.fillStyle = 'rgba(34, 211, 238, 0.96)';
  ctx.fillText('mL', 252, 46);
}

function createBuretScaleTexture(maxVolMl: number, anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  drawBuretScale(canvas, maxVolMl);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return {
    tex,
    update: (nextMaxVolMl: number) => {
      drawBuretScale(canvas, nextMaxVolMl);
      tex.needsUpdate = true;
    },
  };
}

function createPhLcdCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (pH: number, volMl: number) => {
    if (!ctx) return;
    ctx.fillStyle = '#06121E';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#0E7490';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    ctx.fillStyle = '#67E8F9';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('pH METER', 18, 28);

    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'right';
    ctx.fillText(`${volMl.toFixed(2)} mL`, canvas.width - 18, 28);

    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pH.toFixed(2), canvas.width / 2, 78);
    tex.needsUpdate = true;
  };

  draw(7.0, 0);
  return { tex, draw };
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.18)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildErlenmeyerProfile(): THREE.Vector2[] {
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

function buildLiquidProfile(fillFraction: number): THREE.Vector2[] {
  const f = Math.max(0.18, Math.min(0.84, fillFraction));
  const h = 0.22 + f * 1.38;
  // Conical wall interpolates linearly between (1.06, 0.08) and (0.42, 1.56)
  const t = Math.max(0, Math.min(1, (h - 0.08) / (1.56 - 0.08)));
  const rTop = 1.03 + (0.41 - 1.03) * t;
  return [
    new THREE.Vector2(0.0, 0.05),
    new THREE.Vector2(1.01, 0.05),
    new THREE.Vector2(1.03, 0.16),
    new THREE.Vector2(rTop, h),
    new THREE.Vector2(0.0, h),
  ];
}

export function Titration3DViewport({
  snapshot,
  maxVolMl,
  titrantFormula,
  analyteFormula,
  isPlaying,
  stirring,
  dripSpeedMlPerSec,
  isEn,
  dropPulseNonce,
}: Titration3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const liveRef = useRef({
    snapshot,
    maxVolMl,
    isPlaying,
    stirring,
    dripSpeedMlPerSec,
  });
  liveRef.current = { snapshot, maxVolMl, isPlaying, stirring, dripSpeedMlPerSec };

  const ctrlRef = useRef<{
    requestRender: () => void;
    resetCamera: () => void;
    triggerDrop: () => void;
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
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(getOptimalPixelRatio(isSoftwareGl, 1.5));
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
    scene.fog = new THREE.FogExp2('#040814', 0.025);

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.78;
      }
    }

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 80);
    camera.position.set(6.9, 5.1, 11.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.6;
    controls.maxDistance = 19;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0.0, 3.1, 0.0);

    // Calibrated 3-point warm/cool laboratory lighting
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#0B1324', 0.92);
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.8);
    keyLight.position.set(6, 12, 9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 9;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    const rimLight = new THREE.DirectionalLight('#22D3EE', 0.95);
    rimLight.position.set(-6, 5, -6);
    scene.add(hemi, keyLight, rimLight);

    // Subtle bench grid offset below plinth to eliminate z-fighting
    const grid = new THREE.GridHelper(20, 24, '#0E7490', '#0F1C32');
    grid.position.y = -0.105;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.3;
    gridMat.polygonOffset = true;
    gridMat.polygonOffsetFactor = 1;
    gridMat.polygonOffsetUnits = 1;
    scene.add(grid);

    const benchPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.85, 4.05, 0.1, 56),
      new THREE.MeshStandardMaterial({
        color: '#0B1322',
        roughness: 0.68,
        metalness: 0.25,
      })
    );
    benchPlinth.position.y = -0.05;
    benchPlinth.receiveShadow = !isSoftwareGl;
    scene.add(benchPlinth);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 4.6),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    scene.add(shadowPlane);

    // Shared brushed metal & ceramic materials
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.44,
      metalness: 0.72,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.2,
      metalness: 0.92,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.28,
      metalness: 0.05,
    });
    const ptfeMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.35,
      metalness: 0.02,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.47,
      envMapIntensity: 1.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 1. Retort Stand (Base + vertical steel rod + clamp arm)
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 2.5), darkAnodizedMat);
    standBase.position.set(-0.35, 0.08, -0.35);
    standBase.castShadow = !isSoftwareGl;
    standBase.receiveShadow = !isSoftwareGl;
    scene.add(standBase);

    const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.65, 20), steelMat);
    standRod.position.set(-1.55, 3.92, -0.75);
    standRod.castShadow = !isSoftwareGl;
    scene.add(standRod);

    const bossPos = new THREE.Vector3(-1.55, 5.75, -0.75);
    const collarPos = new THREE.Vector3(0, 5.75, 0);
    const bossHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), darkAnodizedMat);
    bossHead.position.copy(bossPos);
    scene.add(bossHead);

    const armDelta = new THREE.Vector3().subVectors(collarPos, bossPos);
    const armLen = armDelta.length();
    const clampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, armLen, 14), steelMat);
    clampArm.position.copy(bossPos).add(collarPos).multiplyScalar(0.5);
    clampArm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), armDelta.normalize());
    scene.add(clampArm);

    const clampCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 10, 24),
      darkAnodizedMat
    );
    clampCollar.rotation.x = Math.PI / 2;
    clampCollar.position.copy(collarPos);
    scene.add(clampCollar);

    // 2. Magnetic Stirrer Plate
    const stirrerBody = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.36, 2.35), darkAnodizedMat);
    stirrerBody.position.set(0, 0.34, 0);
    stirrerBody.castShadow = !isSoftwareGl;
    stirrerBody.receiveShadow = !isSoftwareGl;
    scene.add(stirrerBody);

    const stirrerTop = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.06, 40), ceramicMat);
    stirrerTop.position.set(0, 0.54, 0);
    stirrerTop.receiveShadow = !isSoftwareGl;
    scene.add(stirrerTop);

    // Stirrer front dial knob
    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', roughness: 0.3, metalness: 0.4 })
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.82, 0.34, 1.2);
    scene.add(knob);

    // 3. Erlenmeyer Flask + Dynamic Liquid + Stir Bar + Splash Ripple
    const flaskGroup = new THREE.Group();
    flaskGroup.position.set(0, 0.57, 0);
    scene.add(flaskGroup);

    const flaskGlass = new THREE.Mesh(
      new THREE.LatheGeometry(buildErlenmeyerProfile(), isSoftwareGl ? 28 : 44),
      glassMat
    );
    flaskGlass.renderOrder = 4;
    flaskGroup.add(flaskGlass);

    const flaskLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.032, 10, 32),
      glassMat
    );
    flaskLip.rotation.x = Math.PI / 2;
    flaskLip.position.y = 2.48;
    flaskLip.renderOrder = 5;
    flaskGroup.add(flaskLip);

    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: liveRef.current.snapshot.solutionHex,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    const liquidMesh = new THREE.Mesh(
      new THREE.LatheGeometry(buildLiquidProfile(0.32), isSoftwareGl ? 24 : 36),
      liquidMat
    );
    liquidMesh.renderOrder = 2;
    flaskGroup.add(liquidMesh);

    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rippleMesh = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.14, 28), rippleMat);
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.y = 0.68;
    rippleMesh.renderOrder = 3;
    flaskGroup.add(rippleMesh);

    const swirlRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.015, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.35, depthWrite: false })
    );
    swirlRing.rotation.x = Math.PI / 2;
    swirlRing.position.y = 0.66;
    flaskGroup.add(swirlRing);

    const stirBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 12), ptfeMat);
    stirBar.rotation.z = Math.PI / 2;
    stirBar.position.y = 0.12;
    stirBar.renderOrder = 1;
    flaskGroup.add(stirBar);

    // 4. Graduated Glass Buret + Titrant Liquid Column + Stopcock Valve (elevated clear of flask mouth)
    const buretGroup = new THREE.Group();
    buretGroup.position.set(0, 4.12, 0);
    scene.add(buretGroup);

    const buretGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 3.1, isSoftwareGl ? 20 : 32, 1, true),
      glassMat
    );
    buretGlass.position.y = 1.55;
    buretGlass.renderOrder = 4;
    buretGroup.add(buretGlass);

    const buretTopRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 8, 28), glassMat);
    buretTopRim.rotation.x = Math.PI / 2;
    buretTopRim.position.y = 3.1;
    buretTopRim.renderOrder = 5;
    buretGroup.add(buretTopRim);

    const buretScale = createBuretScaleTexture(
      liveRef.current.maxVolMl,
      isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
    );
    const buretScaleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.216, 0.216, 2.96, 24, 1, true),
      new THREE.MeshBasicMaterial({
        map: buretScale.tex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.FrontSide,
      })
    );
    buretScaleMesh.position.y = 1.56;
    buretScaleMesh.rotation.y = 0.26;
    buretScaleMesh.renderOrder = 6;
    buretGroup.add(buretScaleMesh);

    const buretTaper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.055, 0.48, 20, 1, true),
      glassMat
    );
    buretTaper.position.y = -0.24;
    buretTaper.renderOrder = 4;
    buretGroup.add(buretTaper);

    const stopcockBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.44, 16),
      ptfeMat
    );
    stopcockBody.rotation.z = Math.PI / 2;
    stopcockBody.position.set(0, -0.34, 0);
    buretGroup.add(stopcockBody);

    const stopcockHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.28, 0.07),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', roughness: 0.3, metalness: 0.25 })
    );
    stopcockHandle.position.set(0.24, -0.34, 0);
    buretGroup.add(stopcockHandle);

    const nozzleTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.025, 0.42, 16),
      glassMat
    );
    nozzleTip.position.y = -0.68;
    nozzleTip.renderOrder = 4;
    buretGroup.add(nozzleTip);

    const titrantMat = new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.52,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.7,
      depthWrite: false,
    });
    const titrantCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 1, 20),
      titrantMat
    );
    titrantCol.position.y = 1.6;
    titrantCol.renderOrder = 2;
    buretGroup.add(titrantCol);

    // 5. Falling Droplet Pool (lightweight spheres)
    const dropGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    const drops = Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      m.renderOrder = 3;
      scene.add(m);
      return { mesh: m, active: false, y: 2.35, vy: 0 };
    });

    // 6. Digital pH Meter & Submerged Glass Electrode Probe
    const meterBody = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.78, 0.52), darkAnodizedMat);
    meterBody.position.set(2.25, 0.39, -0.35);
    meterBody.rotation.y = -0.36;
    meterBody.castShadow = !isSoftwareGl;
    scene.add(meterBody);

    const lcd = createPhLcdCanvas();
    const lcdPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.56),
      new THREE.MeshBasicMaterial({ map: lcd.tex })
    );
    lcdPlane.position.set(2.15, 0.42, -0.08);
    lcdPlane.rotation.y = -0.36;
    scene.add(lcdPlane);

    const probeRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 2.35, 14),
      darkAnodizedMat
    );
    probeRod.position.set(0.32, 2.22, 0.22);
    probeRod.rotation.z = -0.16;
    scene.add(probeRod);

    const probeTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#06B6D4', emissive: '#0891B2', emissiveIntensity: 0.7 })
    );
    probeTip.position.set(0.13, 1.06, 0.22);
    scene.add(probeTip);

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.51, 3.35, 0.22),
      new THREE.Vector3(1.15, 3.7, 0.0),
      new THREE.Vector3(1.85, 2.2, -0.3),
      new THREE.Vector3(2.25, 0.76, -0.35),
    ]);
    const cableMesh = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 28, 0.024, 8, false),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
    );
    scene.add(cableMesh);

    // State tracking inside render loop
    let currentLiquidFrac = -1;
    let rippleTime = 99;
    let dropSpawnTimer = 0;
    let lastLcdSig = '';
    let lastBuretMaxVol = liveRef.current.maxVolMl;
    let lastNow = performance.now();
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let inView = true;

    const spawnDrop = () => {
      const slot = drops.find((d) => !d.active);
      if (!slot) return;
      slot.active = true;
      slot.y = 3.22;
      slot.vy = 0.3;
      slot.mesh.position.set(0, slot.y, 0);
      slot.mesh.visible = true;
    };

    const syncLiquidGeometry = (frac: number) => {
      const clamped = Math.max(0.18, Math.min(0.84, frac));
      if (Math.abs(clamped - currentLiquidFrac) < 0.008) return;
      currentLiquidFrac = clamped;
      const newGeo = new THREE.LatheGeometry(buildLiquidProfile(clamped), isSoftwareGl ? 24 : 36);
      liquidMesh.geometry.dispose();
      liquidMesh.geometry = newGeo;
      const hTop = 0.22 + clamped * 1.38;
      rippleMesh.position.y = hTop + 0.012;
      swirlRing.position.y = hTop - 0.01;
    };

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const st = liveRef.current;

      const volRatio = Math.max(0, Math.min(1, st.snapshot.volumeMl / Math.max(1, st.maxVolMl)));

      // Buret liquid column drops linearly with dispensed volume
      const colH = Math.max(0.04, (1 - volRatio) * 2.86);
      titrantCol.scale.set(1, colH, 1);
      titrantCol.position.y = 0.16 + colH * 0.5;
      titrantCol.visible = volRatio < 0.99;

      // Stopcock valve angle rotates with active flow
      const targetHandleX = st.isPlaying ? 1.15 : 0;
      stopcockHandle.rotation.x = THREE.MathUtils.damp(
        stopcockHandle.rotation.x,
        targetHandleX,
        10,
        dt
      );

      // Flask liquid volume & smooth color blending
      syncLiquidGeometry(0.24 + volRatio * 0.52);
      _targetColor.set(st.snapshot.solutionHex);
      _tmpColor.copy(liquidMat.color).lerp(_targetColor, 1 - Math.exp(-8 * dt));
      liquidMat.color.copy(_tmpColor);

      // Stir bar rotation + surface swirl ring
      if (st.stirring) {
        stirBar.rotation.y += dt * 11.5;
        swirlRing.visible = true;
        swirlRing.rotation.z += dt * 6.0;
        const sc = 0.85 + Math.sin(now * 0.008) * 0.08;
        swirlRing.scale.set(sc, sc, 1);
      } else {
        swirlRing.visible = false;
      }

      // Gravity droplets during active flow
      if (st.isPlaying && volRatio < 0.999) {
        const interval = Math.max(0.14, 0.72 / Math.max(0.35, st.dripSpeedMlPerSec));
        dropSpawnTimer += dt;
        if (dropSpawnTimer >= interval) {
          dropSpawnTimer = 0;
          spawnDrop();
        }
      }

      const liquidWorldY = 0.57 + (0.22 + currentLiquidFrac * 1.38);
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!d.active) continue;
        d.vy += 9.8 * dt;
        d.y -= d.vy * dt;
        d.mesh.position.y = d.y;
        if (d.y <= liquidWorldY) {
          d.active = false;
          d.mesh.visible = false;
          rippleTime = 0;
        }
      }

      // Radial surface ripple
      if (rippleTime < 0.65) {
        rippleTime += dt;
        const p = rippleTime / 0.65;
        const rScale = 0.6 + p * 2.2;
        rippleMesh.scale.set(rScale, rScale, 1);
        rippleMat.opacity = (1 - p) * 0.55;
      } else {
        rippleMat.opacity = 0;
      }

      // Update LCD texture & buret graduations only when rounded reading or scale changes
      if (Math.abs(st.maxVolMl - lastBuretMaxVol) > 0.01) {
        lastBuretMaxVol = st.maxVolMl;
        buretScale.update(st.maxVolMl);
      }
      const sig = `${st.snapshot.pH.toFixed(2)}:${st.snapshot.volumeMl.toFixed(2)}`;
      if (sig !== lastLcdSig) {
        lastLcdSig = sig;
        lcd.draw(st.snapshot.pH, st.snapshot.volumeMl);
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
      requestRender: () => {
        if (!disposed) {
          renderer.render(scene, camera);
        }
      },
      resetCamera: () => {
        camera.position.set(6.9, 5.1, 11.4);
        controls.target.set(0.0, 3.1, 0.0);
        controls.update();
      },
      triggerDrop: () => {
        spawnDrop();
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
      lcd.tex.dispose();
      buretScale.tex.dispose();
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
    if (dropPulseNonce > 0) {
      ctrlRef.current?.triggerDrop();
    }
  }, [dropPulseNonce]);

  return (
    <div className="relative h-[430px] w-full overflow-hidden rounded-xl border border-cyan-500/20 bg-[#040814] lg:h-[500px]">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-left crisp readout overlay (NO backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col gap-1.5 rounded-lg border border-cyan-500/25 bg-[#0A1224]/92 px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-cyan-300">
            {snapshot.pH.toFixed(2)}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
            pH
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono text-xs tabular-nums text-slate-200">
            {snapshot.volumeMl.toFixed(2)} mL {titrantFormula}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-300">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm border border-white/25"
            style={{ backgroundColor: snapshot.solutionHex }}
          />
          <span>{isEn ? snapshot.colorDesc.en : snapshot.colorDesc.vi}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-cyan-200">
            {isEn ? snapshot.regionLabel.en : snapshot.regionLabel.vi}
          </span>
        </div>
      </div>

      {/* Top-right compact camera reset control */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <span className="hidden rounded-lg border border-cyan-500/20 bg-[#0A1224]/90 px-2.5 py-1.5 font-mono text-[11px] text-slate-300 sm:inline-block">
          {analyteFormula} ← {titrantFormula}
        </span>
        <button
          type="button"
          onClick={() => ctrlRef.current?.resetCamera()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/25 bg-[#0A1224]/92 text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-300"
          title={isEn ? 'Reset 3D camera' : 'Đặt lại góc nhìn 3D'}
          aria-label={isEn ? 'Reset 3D camera' : 'Đặt lại góc nhìn 3D'}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-left subtle hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-cyan-500/15 bg-[#0A1224]/88 px-2.5 py-1 text-[11px] text-slate-400">
        {isEn
          ? 'Drag to orbit · Scroll to zoom'
          : 'Kéo để xoay · Cuộn để phóng to'}
      </div>

      {webglUnavailable && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#040814]/95 p-6 text-center text-sm text-amber-300">
          {isEn
            ? 'WebGL 3D is unavailable in this browser context. You can still run exact titration calculations and inspect all curves below.'
            : 'Không khởi tạo được WebGL 3D trên trình duyệt này. Bạn vẫn có thể chạy đầy đủ phép tính và xem đồ thị chuẩn độ ở phía dưới.'}
        </div>
      )}
    </div>
  );
}
