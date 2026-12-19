import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useI18n } from '../i18n/translations';
import {
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObject3DTree,
  getOptimalPixelRatio,
  prewarmRendererScene,
  scheduleAfterDraw,
} from '../shared/threeUtils';
import { evaluatePhase3Occlusion } from './cullingUtils';
import type { PropulsionEngineId } from './types';

export type PropulsionCamPreset = 'overview' | 'core' | 'exhaust';

interface PropulsionStage3DProps {
  engineId: PropulsionEngineId;
  cycleProgress: number; // 0..1 continuous phase
  cutawayPct: number; // 0..100
  // VCR props
  compressionRatio: number;
  boostBar: number;
  cylinders: 4 | 5;
  // Wankel props
  eccentricityMm: number;
  apexSealLeakagePct: number;
  // Stirling props
  hotTempK: number;
  coldTempK: number;
  phaseAngleDeg: number;
  // Phase 2 EM props (optional with safe defaults)
  syncFieldCurrentA?: number;
  syncPoles?: 4 | 6;
  syncTorqueAngleDeg?: number;
  servoLiveAngleDeg?: number;
  servoTargetDeg?: number;
  servoMicrostepDiv?: number;
  srmTopology?: 'rotary_srm' | 'linear_srm';
  srmPhaseCurrentA?: number;
  // Phase 3 Jet & Plasma props
  jetMode?: 'turbofan' | 'ramjet_scramjet';
  jetMach?: number;
  jetCombustorTempK?: number;
  scramRampDeg?: number;
  ionThrusterType?: 'hall_het' | 'gridded_ion';
  ionVoltageV?: number;
  ionMagneticMt?: number;
  fusionConcept?: 'fusion_mirror' | 'mhd_channel';
  fusionFieldT?: number;
  fusionBeta?: number;
  cameraPresetReq?: { preset: PropulsionCamPreset; nonce: number } | null;
}

interface HoverTip {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const PART_LABELS: Record<string, { vi: string; en: string }> = {
  // VCR parts
  vcr_block: { vi: 'Thân xi-lanh di động (Thay đổi tỉ số nén VCR)', en: 'Actuated Cylinder Block (VCR Lift)' },
  vcr_actuator: { vi: 'Trục lệch tâm & Tay đòn điều khiển VCR', en: 'VCR Harmonic Control Shaft & Link' },
  vcr_crankshaft: { vi: 'Trục khuỷu chính & Đối trọng cân bằng', en: 'Main Crankshaft & Counterweights' },
  vcr_piston: { vi: 'Piston hợp kim & Xéc-măng làm kín', en: 'Forged Alloy Piston & Compression Rings' },
  vcr_turbo: { vi: 'Cụm Turbo tăng áp (Nạp khí áp suất cao)', en: 'Turbocharger Compressor Wheel' },
  combustion_plasma: { vi: 'Buồng cháy & Khí cháy giãn nở', en: 'Combustion Chamber & Expanding Gas' },
  // Wankel parts
  wankel_housing: { vi: 'Buồng đốt Epitrochoid (Cắt mặt vỏ ngoài)', en: 'Epitrochoid Stator Housing (Cutaway)' },
  wankel_rotor: { vi: 'Rotor tam giác Reuleaux (Quay lệch tâm 3:1)', en: 'Reuleaux Triangular Rotor (3:1 Planetary)' },
  wankel_apex_seal: { vi: 'Phớt làm kín đỉnh (Apex Seal)', en: 'Spring-Loaded Apex Seal' },
  wankel_eccentric_shaft: { vi: 'Trục lệch tâm đầu ra & Bánh răng trung tâm', en: 'Eccentric Output Shaft & Phasing Gear' },
  wankel_spark: { vi: 'Cặp Bugi đánh lửa kép & Cổng nạp/xả', en: 'Twin Leading/Trailing Spark Plugs' },
  // Stirling parts
  stirling_hot_cyl: { vi: 'Xi-lanh Nóng (Buồng giãn nở đẳng nhiệt)', en: 'Hot Expansion Cylinder' },
  stirling_cold_cyl: { vi: 'Xi-lanh Lạnh (Cánh tản nhiệt làm mát)', en: 'Cold Compression Cylinder (Finned)' },
  stirling_regenerator: { vi: 'Bộ hồi nhiệt xốp (Regenerator Matrix)', en: 'Porous Copper Regenerator Matrix' },
  stirling_flywheel: { vi: 'Bánh đà & Trục khuỷu lệch pha', en: 'Phase-Offset Crankshaft & Flywheel' },
  stirling_gas: { vi: 'Dòng khí Helium tuần hoàn chu trình kín', en: 'Closed-Loop Working Gas (Helium)' },
  // Phase 2 EM parts
  sync_stator: { vi: 'Lõi thép Stator & Cuộn dây 3 pha (Tạo từ trường quay)', en: '3-Phase Laminated Stator & Copper Windings' },
  sync_rotor: { vi: 'Rotor cực lồi & Cuộn dây kích từ DC điều chỉnh được', en: 'Salient-Pole Rotor & Adjustable DC Field Windings' },
  sync_slip_rings: { vi: 'Vành trượt & Chổi than cấp dòng kích từ I_f', en: 'Excitation Slip Rings & Carbon Brushes' },
  sync_flux_field: { vi: 'Vectơ Từ trường quay Stator (Dẫn trước góc tải δ)', en: 'Stator Rotating Magnetic Flux Vector (Lead Angle δ)' },
  servo_stator: { vi: 'Stator 8 cực vi bước & Cuộn pha vuông góc (I_α / I_β)', en: 'Quadrature Stator Poles (I_α / I_β Microstep Coils)' },
  servo_rotor_pm: { vi: 'Rotor nam châm vĩnh cửu & Răng định vị chính xác', en: 'PM Toothed Rotor & Precision Shaft' },
  servo_encoder: { vi: 'Đĩa Encoder quang học phản hồi vòng kín PID/FOC', en: 'Optical Quadrature Encoder Feedback Disk' },
  servo_target_marker: { vi: 'Kim chỉ góc đặt (Target) vs Góc trục thực tế', en: 'Commanded Target vs Actual Rotor Position' },
  srm_stator_poles: { vi: 'Cực lồi Stator 6 cực (Kích xung từng pha A-B-C)', en: '6-Pole Doubly-Salient Stator (Switched Phases A-B-C)' },
  srm_rotor_salient: { vi: 'Rotor sắt từ không nam châm (4 cực từ trở)', en: 'Magnet-Free 4-Pole Laminated Iron Rotor' },
  srm_linear_rail: { vi: 'Ray dẫn Stator tuyến tính nhiều cuộn dây pha', en: 'Multi-Coil Linear Primary Stator Track' },
  srm_linear_carriage: { vi: 'Con trượt thứ cấp & Lõi cực từ trở tuyến tính', en: 'Linear Translator Carriage & Salient Iron Teeth' },
  srm_reluctance_flux: { vi: 'Cầu từ thông khe hở không khí (Lực từ trở phi tuyến)', en: 'Air-Gap Magnetic Reluctance Flux Bridge' },
  // Phase 3 Jet & Plasma parts
  jet_nacelle: { vi: 'Vỏ động cơ cắt mặt & Luồng khí Bypass', en: 'Cutaway Nacelle & Bypass Duct' },
  jet_fan: { vi: 'Cánh quạt Titan đầu vào (High-Bypass Fan)', en: 'Titanium Front Fan Blades' },
  jet_core_spool: { vi: 'Máy nén cao áp & Tuốc-bin đồng trục', en: 'High-Pressure Compressor & Turbine Spool' },
  jet_combustor: { vi: 'Buồng đốt vòng / Buồng cháy siêu thanh Scramjet', en: 'Annular / Supersonic Combustor Core' },
  scram_shock_ramp: { vi: 'Nêm nén tạo Sóng xung kích xiên (Oblique Shock)', en: 'Variable Oblique Shock Compression Ramp' },
  jet_plume: { vi: 'Luồng phụt phản lực & Đĩa xung kích Mach (Shock Diamonds)', en: 'Supersonic Exhaust & Mach Shock Diamonds' },
  ion_channel: { vi: 'Kênh phóng điện gốm BN & Cực từ trường Hall', en: 'BN Ceramic Discharge Channel & Magnetic Poles' },
  ion_coils: { vi: 'Cuộn dây tạo từ trường hướng kính giam giữ Electron', en: 'Radial Magnetic Electron-Trapping Coils' },
  ion_cathode: { vi: 'Catốt rỗng trung hòa chùm Ion thoát ra', en: 'Hollow Cathode Beam Neutralizer' },
  ion_plume: { vi: 'Chùm tia Ion gia tốc tĩnh điện tốc độ siêu cao', en: 'High-Isp Electrostatic Ion Exhaust Beam' },
  fusion_cryo_coils: { vi: 'Cuộn dây siêu dẫn giam giữ từ trường & Vòi từ', en: 'Superconducting Confinement & Magnetic Nozzle Coils' },
  fusion_plasma_core: { vi: 'Lõi Plasma D-T nhiệt hạch / Dòng dẫn điện MHD', en: 'Confined D-T Fusion Core / MHD Plasma Stream' },
  mhd_electrodes: { vi: 'Cặp điện cực Faraday dẫn dòng J qua kênh MHD', en: 'MHD Faraday Accelerator Electrode Rails' },
};

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _colHot = new THREE.Color('#F59E0B');
const _colCold = new THREE.Color('#06B6D4');
const _colTemp = new THREE.Color();
const _camDir = new THREE.Vector3();
const _projScreenMat = new THREE.Matrix4();
const _frustum = new THREE.Frustum();

function tagPart(obj: THREE.Object3D, partId: string) {
  obj.traverse((c) => {
    c.userData.partId = partId;
  });
}

function freezeTransform(obj: THREE.Object3D) {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

function mergeAndDisposeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeBoundingSphere();
  return merged;
}

function isHierarchyVisible(obj: THREE.Object3D | null): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export function PropulsionStage3D({
  engineId,
  cycleProgress,
  cutawayPct,
  compressionRatio,
  boostBar,
  cylinders,
  eccentricityMm,
  apexSealLeakagePct,
  hotTempK,
  coldTempK,
  phaseAngleDeg,
  syncFieldCurrentA = 4.2,
  syncPoles = 4,
  syncTorqueAngleDeg = 22,
  servoLiveAngleDeg = 180,
  servoTargetDeg = 180,
  servoMicrostepDiv = 16,
  srmTopology = 'rotary_srm',
  srmPhaseCurrentA = 14,
  jetMode = 'turbofan',
  jetMach = 0.82,
  jetCombustorTempK = 1620,
  scramRampDeg = 14,
  ionThrusterType = 'hall_het',
  ionVoltageV = 450,
  ionMagneticMt = 24,
  fusionConcept = 'fusion_mirror',
  fusionFieldT = 8.5,
  fusionBeta = 0.35,
  cameraPresetReq,
}: PropulsionStage3DProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const liveRef = useRef({
    engineId,
    cycleProgress,
    cutawayPct,
    compressionRatio,
    boostBar,
    cylinders,
    eccentricityMm,
    apexSealLeakagePct,
    hotTempK,
    coldTempK,
    phaseAngleDeg,
    syncFieldCurrentA,
    syncPoles,
    syncTorqueAngleDeg,
    servoLiveAngleDeg,
    servoTargetDeg,
    servoMicrostepDiv,
    srmTopology,
    srmPhaseCurrentA,
    jetMode,
    jetMach,
    jetCombustorTempK,
    scramRampDeg,
    ionThrusterType,
    ionVoltageV,
    ionMagneticMt,
    fusionConcept,
    fusionFieldT,
    fusionBeta,
  });
  liveRef.current = {
    engineId,
    cycleProgress,
    cutawayPct,
    compressionRatio,
    boostBar,
    cylinders,
    eccentricityMm,
    apexSealLeakagePct,
    hotTempK,
    coldTempK,
    phaseAngleDeg,
    syncFieldCurrentA,
    syncPoles,
    syncTorqueAngleDeg,
    servoLiveAngleDeg,
    servoTargetDeg,
    servoMicrostepDiv,
    srmTopology,
    srmPhaseCurrentA,
    jetMode,
    jetMach,
    jetCombustorTempK,
    scramRampDeg,
    ionThrusterType,
    ionVoltageV,
    ionMagneticMt,
    fusionConcept,
    fusionFieldT,
    fusionBeta,
  };

  const ctrlRef = useRef<{
    rebuildAndRender: () => void;
    syncProps: () => void;
    setCameraPreset: (preset: PropulsionCamPreset) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(getOptimalPixelRatio(isSoftwareGl, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 280);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      ctrlRef.current?.rebuildAndRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060913');
    scene.fog = new THREE.FogExp2('#060913', 0.015);

    const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
    if (envTexture) {
      scene.environment = envTexture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.85;
      }
    }

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 120);
    camera.position.set(4.8, 3.2, 8.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.8;
    controls.maxDistance = 22;
    controls.target.set(0, 0.1, 0);

    // 3-point metallic engineering studio lighting
    const hemi = new THREE.HemisphereLight('#E2F1FF', '#080D1A', 0.85);
    const keyLight = new THREE.DirectionalLight('#FFF5E8', 2.2);
    keyLight.position.set(7, 12, 9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    const cyanRim = new THREE.DirectionalLight('#22D3EE', 1.15);
    cyanRim.position.set(-8, 4, -7);
    const amberBounce = new THREE.DirectionalLight('#F59E0B', 0.65);
    amberBounce.position.set(2, -5, 6);
    scene.add(hemi, keyLight, cyanRim, amberBounce);

    // Grounded engineering testbench grid
    const grid = new THREE.GridHelper(22, 22, '#0E7490', '#0F172A');
    grid.position.y = -2.25;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    scene.add(grid);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Shared cutaway clipping plane along Z so sliding Cutaway % peels the front casing away
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.8);

    const makeMetal = (color: string, roughness = 0.24, metalness = 0.86, clipped = false) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness,
        metalness,
        clearcoat: isSoftwareGl ? 0 : 0.35,
        clippingPlanes: clipped ? [clipPlane] : [],
        clipShadows: clipped,
        side: clipped ? THREE.DoubleSide : THREE.FrontSide,
      });

    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;
    let isViewportVisible = true;
    const camPosGoal = new THREE.Vector3(4.8, 3.2, 8.6);
    const camTargetGoal = new THREE.Vector3(0, 0.1, 0);
    let camTransitioning = false;
    let lastTime = performance.now();

    const registerTimer = (id: number) => timers.push(id);
    const onControlStart = () => {
      camTransitioning = false;
    };
    controls.addEventListener('start', onControlStart);

    // Dynamic handles for frame-by-frame kinematics
    const dyn: {
      // VCR
      vcrBlockGroup?: THREE.Group;
      vcrControlArm?: THREE.Mesh;
      vcrCrankGroup?: THREE.Group;
      vcrTurbine?: THREE.Group;
      vcrPistons: Array<{ piston: THREE.Group; rod: THREE.Mesh; phaseOffsetRad: number; xPos: number }>;
      vcrCombustionFlashes: THREE.Mesh[];
      // Wankel
      wankelEccentric?: THREE.Group;
      wankelRotorGroup?: THREE.Group;
      wankelGasMesh?: THREE.InstancedMesh;
      wankelSparkMat?: THREE.MeshStandardMaterial;
      // Stirling
      stirlingHotPiston?: THREE.Group;
      stirlingColdPiston?: THREE.Group;
      stirlingFlywheel?: THREE.Group;
      stirlingHeaterMat?: THREE.MeshStandardMaterial;
      stirlingGasMesh?: THREE.InstancedMesh;
      // Phase 2: Sync Excited
      syncRotorGroup?: THREE.Group;
      syncFluxRing?: THREE.Group;
      syncFieldMat?: THREE.MeshStandardMaterial;
      syncPhaseMats: THREE.MeshStandardMaterial[];
      // Phase 2: Servo & Microstep
      servoRotorGroup?: THREE.Group;
      servoTargetNeedle?: THREE.Group;
      servoActualNeedle?: THREE.Group;
      servoCoilAlphaMat?: THREE.MeshStandardMaterial;
      servoCoilBetaMat?: THREE.MeshStandardMaterial;
      // Phase 2: Linear / Rotary SRM
      srmRotorGroup?: THREE.Group;
      srmLinearCarriage?: THREE.Group;
      srmPhaseMats: THREE.MeshStandardMaterial[];
      srmFluxBars: THREE.Mesh[];
      // Phase 3: Jet, Ion, Fusion MHD (with blind-spot occlusion groups)
      turboFanGroup?: THREE.Group;
      turboCoreSpool?: THREE.Group;
      jetInternalGroup?: THREE.Group;
      scramRampMesh?: THREE.Mesh;
      jetCombustorMat?: THREE.MeshStandardMaterial;
      jetPlumeMesh?: THREE.InstancedMesh;
      ionInternalGroup?: THREE.Group;
      ionFrontGroup?: THREE.Group;
      ionCoilMat?: THREE.MeshStandardMaterial;
      ionPlasmaMat?: THREE.MeshStandardMaterial;
      mhdInternalGroup?: THREE.Group;
      fusionPlasmaMesh?: THREE.Mesh;
      fusionPlasmaMat?: THREE.MeshStandardMaterial;
      fusionCoilMat?: THREE.MeshStandardMaterial;
    } = {
      vcrPistons: [],
      vcrCombustionFlashes: [],
      syncPhaseMats: [],
      srmPhaseMats: [],
      srmFluxBars: [],
    };

    const updateKinematics = (dt: number) => {
      const s = liveRef.current;
      // Map cutawayPct 0..100 -> plane constant 2.4 (fully closed) down to -0.05 (deep center slice)
      const targetClip = THREE.MathUtils.lerp(2.4, -0.05, THREE.MathUtils.clamp(s.cutawayPct / 100, 0, 1));
      clipPlane.constant = THREE.MathUtils.damp(clipPlane.constant, targetClip, 12, Math.max(0.016, dt));

      // Compute camera frustum & view direction for blind-spot / off-frustum culling (zero GC)
      camera.updateMatrixWorld();
      _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMat);
      _camDir.copy(camera.position).sub(controls.target).normalize();

      const p = s.cycleProgress;

      if (s.engineId === 'vcr_engine') {
        const theta720 = p * Math.PI * 4; // 720 degrees (2 crank revs)
        if (dyn.vcrCrankGroup) {
          dyn.vcrCrankGroup.rotation.z = -theta720;
        }
        // VCR Block lift: 8:1 lifts block up (+0.34), 14:1 lowers block (-0.12)
        const targetLift = THREE.MathUtils.mapLinear(s.compressionRatio, 8, 14, 0.34, -0.12);
        if (dyn.vcrBlockGroup) {
          dyn.vcrBlockGroup.position.y = THREE.MathUtils.damp(
            dyn.vcrBlockGroup.position.y,
            targetLift,
            10,
            Math.max(0.016, dt)
          );
        }
        if (dyn.vcrControlArm) {
          const targetRot = THREE.MathUtils.mapLinear(s.compressionRatio, 8, 14, -0.35, 0.32);
          dyn.vcrControlArm.rotation.z = THREE.MathUtils.damp(
            dyn.vcrControlArm.rotation.z,
            targetRot,
            10,
            Math.max(0.016, dt)
          );
        }
        if (dyn.vcrTurbine) {
          dyn.vcrTurbine.rotation.x = p * Math.PI * 24 * (0.4 + s.boostBar);
        }

        const crankR = 0.56;
        const rodL = 1.48;
        dyn.vcrPistons.forEach((item, idx) => {
          const ang = theta720 + item.phaseOffsetRad;
          const pinX = Math.sin(ang) * crankR;
          const pinY = Math.cos(ang) * crankR - 0.65;
          const pY = pinY + Math.sqrt(Math.max(0.2, rodL * rodL - pinX * pinX));
          item.piston.position.set(item.xPos, pY, 0);

          // Connecting rod connects pin -> piston wrist pin
          item.rod.position.set((item.xPos + item.xPos + pinX) * 0.5, (pY + pinY) * 0.5, 0);
          item.rod.rotation.z = Math.atan2(pinX, pY - pinY);

          // Combustion flash intensity near 360 deg (mod 4pi near 2pi)
          const flash = dyn.vcrCombustionFlashes[idx];
          if (flash) {
            const normCycle = ((ang % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
            const distTdc = Math.abs(normCycle - Math.PI * 2);
            const glow = Math.max(0, 1 - distTdc / 0.55);
            flash.visible = glow > 0.03;
            flash.scale.set(1, 0.3 + glow * 0.9, 1);
            (flash.material as THREE.MeshStandardMaterial).emissiveIntensity = glow * 2.2;
          }
        });
      } else if (s.engineId === 'wankel_rotary') {
        // Eccentric shaft rotates 3 turns per 1 full rotor turn
        const shaftAngle = p * Math.PI * 6;
        const rotorAngle = shaftAngle / 3;
        const eccR = THREE.MathUtils.mapLinear(s.eccentricityMm, 12, 18, 0.28, 0.44);

        if (dyn.wankelEccentric) {
          dyn.wankelEccentric.rotation.z = -shaftAngle;
        }
        if (dyn.wankelRotorGroup) {
          dyn.wankelRotorGroup.position.set(
            Math.cos(-shaftAngle) * eccR,
            Math.sin(-shaftAngle) * eccR,
            0
          );
          dyn.wankelRotorGroup.rotation.z = -rotorAngle;
        }
        if (dyn.wankelSparkMat) {
          const pulse = Math.pow(Math.max(0, Math.cos(shaftAngle * 0.5)), 8);
          dyn.wankelSparkMat.emissiveIntensity = 0.25 + pulse * 2.2;
        }
        if (dyn.wankelGasMesh) {
          const count = dyn.wankelGasMesh.count;
          for (let i = 0; i < count; i++) {
            const chamberIdx = i % 3;
            const localAng = -rotorAngle + chamberIdx * ((Math.PI * 2) / 3) + 0.55 + ((i * 0.19) % 0.8);
            const rad = 1.65 + Math.sin(p * 12 + i) * 0.14;
            _pos.set(Math.cos(localAng) * rad, Math.sin(localAng) * rad, ((i % 5) - 2) * 0.15);
            _quat.identity();
            _scale.setScalar(0.85);
            _mat4.compose(_pos, _quat, _scale);
            dyn.wankelGasMesh.setMatrixAt(i, _mat4);
            // Right flank is combustion/power hot zone (#F59E0B), left flank is cool intake (#06B6D4)
            const heatFrac = THREE.MathUtils.clamp((Math.cos(localAng) + 1) * 0.5, 0, 1);
            _colTemp.copy(_colCold).lerp(_colHot, heatFrac);
            dyn.wankelGasMesh.setColorAt(i, _colTemp);
          }
          dyn.wankelGasMesh.instanceMatrix.needsUpdate = true;
          if (dyn.wankelGasMesh.instanceColor) dyn.wankelGasMesh.instanceColor.needsUpdate = true;
        }
      } else if (s.engineId === 'stirling_multistage') {
        const theta = p * Math.PI * 2;
        const alpha = (s.phaseAngleDeg * Math.PI) / 180;
        const strokeAmp = 0.68;

        const hotY = -0.35 + Math.cos(theta) * strokeAmp;
        const coldY = -0.35 + Math.cos(theta - alpha) * strokeAmp;

        if (dyn.stirlingHotPiston) {
          dyn.stirlingHotPiston.position.y = hotY;
        }
        if (dyn.stirlingColdPiston) {
          dyn.stirlingColdPiston.position.y = coldY;
        }
        if (dyn.stirlingFlywheel) {
          dyn.stirlingFlywheel.rotation.z = -theta;
        }
        if (dyn.stirlingHeaterMat) {
          const hotGlow = THREE.MathUtils.mapLinear(s.hotTempK, 650, 1150, 0.35, 1.45);
          dyn.stirlingHeaterMat.emissiveIntensity = hotGlow;
        }
        if (dyn.stirlingGasMesh) {
          const count = dyn.stirlingGasMesh.count;
          const flowOsc = Math.sin(theta - alpha * 0.5);
          for (let i = 0; i < count; i++) {
            const lane = (i / count) * 2 - 1; // -1 (hot) .. +1 (cold)
            const shiftedX = THREE.MathUtils.clamp(lane * 1.85 + flowOsc * 0.55, -2.0, 2.0);
            const inBridge = Math.abs(shiftedX) < 1.25;
            const yVal = inBridge
              ? 1.05 + ((i % 4) - 1.5) * 0.09
              : shiftedX < 0
                ? THREE.MathUtils.lerp(hotY + 0.35, 1.1, (i % 5) / 4)
                : THREE.MathUtils.lerp(coldY + 0.35, 1.1, (i % 5) / 4);
            _pos.set(shiftedX, yVal, ((i % 3) - 1) * 0.18);
            _quat.identity();
            _scale.setScalar(0.9);
            _mat4.compose(_pos, _quat, _scale);
            dyn.stirlingGasMesh.setMatrixAt(i, _mat4);

            const hotness = THREE.MathUtils.clamp(1 - (shiftedX + 2.0) / 4.0, 0, 1);
            _colTemp.copy(_colCold).lerp(_colHot, hotness);
            dyn.stirlingGasMesh.setColorAt(i, _colTemp);
          }
          dyn.stirlingGasMesh.instanceMatrix.needsUpdate = true;
          if (dyn.stirlingGasMesh.instanceColor) dyn.stirlingGasMesh.instanceColor.needsUpdate = true;
        }
      } else if (s.engineId === 'sync_excited') {
        const theta = p * Math.PI * 2;
        const deltaRad = ((s.syncTorqueAngleDeg ?? 20) * Math.PI) / 180;
        if (dyn.syncFluxRing) {
          dyn.syncFluxRing.rotation.z = -theta;
        }
        if (dyn.syncRotorGroup) {
          // Rotor lags stator RMF by torque angle delta
          dyn.syncRotorGroup.rotation.z = -(theta - deltaRad / (s.syncPoles / 2));
        }
        if (dyn.syncFieldMat) {
          const exNorm = THREE.MathUtils.clamp((s.syncFieldCurrentA - 1) / 7, 0, 1);
          dyn.syncFieldMat.emissiveIntensity = 0.25 + exNorm * 1.45;
        }
        dyn.syncPhaseMats.forEach((mat, idx) => {
          const phase = theta * (s.syncPoles / 2) - (idx * Math.PI * 2) / 3;
          const mag = 0.15 + Math.abs(Math.cos(phase)) * 1.25;
          mat.emissiveIntensity = mag;
        });
      } else if (s.engineId === 'servo_microstep') {
        const liveRad = ((s.servoLiveAngleDeg ?? 180) * Math.PI) / 180;
        const targetRad = ((s.servoTargetDeg ?? 180) * Math.PI) / 180;
        if (dyn.servoRotorGroup) {
          dyn.servoRotorGroup.rotation.z = -liveRad;
        }
        if (dyn.servoActualNeedle) {
          dyn.servoActualNeedle.rotation.z = -liveRad;
        }
        if (dyn.servoTargetNeedle) {
          dyn.servoTargetNeedle.rotation.z = -targetRad;
        }
        const elecRad = liveRad * 6;
        if (dyn.servoCoilAlphaMat) {
          dyn.servoCoilAlphaMat.emissiveIntensity = 0.2 + Math.abs(Math.cos(elecRad)) * 1.25;
        }
        if (dyn.servoCoilBetaMat) {
          dyn.servoCoilBetaMat.emissiveIntensity = 0.2 + Math.abs(Math.sin(elecRad)) * 1.25;
        }
      } else if (s.engineId === 'linear_srm') {
        const currNorm = THREE.MathUtils.clamp(s.srmPhaseCurrentA / 24, 0.2, 1.2);
        const activeIdx = Math.floor((p * 6) % 3);
        dyn.srmPhaseMats.forEach((mat, idx) => {
          const active = idx === activeIdx;
          mat.emissiveIntensity = active ? 1.45 * currNorm : 0.12;
        });

        if (s.srmTopology === 'linear_srm') {
          if (dyn.srmLinearCarriage) {
            const travelX = Math.sin(p * Math.PI * 2) * 2.15;
            dyn.srmLinearCarriage.position.x = travelX;
            dyn.srmFluxBars.forEach((bar, bIdx) => {
              bar.visible = Math.abs(bar.position.x - travelX) < 1.15;
              bar.scale.y = 0.7 + currNorm * 0.6;
              (bar.material as THREE.MeshStandardMaterial).emissiveIntensity =
                bIdx % 3 === activeIdx ? 1.5 * currNorm : 0.6;
            });
          }
        } else {
          const rotAng = p * Math.PI * 2;
          if (dyn.srmRotorGroup) {
            dyn.srmRotorGroup.rotation.z = -rotAng;
          }
          dyn.srmFluxBars.forEach((bar, bIdx) => {
            bar.visible = bIdx === activeIdx;
            (bar.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.6 * currNorm;
          });
        }
      } else if (s.engineId === 'turbofan_scramjet') {
        const occ = evaluatePhase3Occlusion({
          engineId: s.engineId,
          cutawayPct: s.cutawayPct,
          camDirX: _camDir.x,
          camDirY: _camDir.y,
          camDirZ: _camDir.z,
          jetMode: s.jetMode,
        });
        if (dyn.jetInternalGroup) {
          dyn.jetInternalGroup.visible = occ.showCoreInternals;
        }
        if (dyn.turboFanGroup) {
          dyn.turboFanGroup.visible = occ.showFrontStage;
          if (occ.showFrontStage) {
            dyn.turboFanGroup.rotation.x = p * Math.PI * 16;
          }
        }
        if (dyn.turboCoreSpool && occ.showCoreInternals) {
          dyn.turboCoreSpool.rotation.x = p * Math.PI * 36;
        }
        if (dyn.scramRampMesh && occ.showCoreInternals) {
          dyn.scramRampMesh.rotation.z = THREE.MathUtils.degToRad(-(s.scramRampDeg - 10) * 0.65);
        }
        if (dyn.jetCombustorMat && occ.showCoreInternals) {
          const glow = THREE.MathUtils.mapLinear(s.jetCombustorTempK, 1200, 2600, 0.5, 2.1);
          dyn.jetCombustorMat.emissiveIntensity = glow;
        }
        if (dyn.jetPlumeMesh) {
          dyn.jetPlumeMesh.visible = occ.showExhaustPlume;
          if (occ.showExhaustPlume && _frustum.intersectsObject(dyn.jetPlumeMesh)) {
            const count = dyn.jetPlumeMesh.count;
            const speedBoost = s.jetMode === 'ramjet_scramjet' ? 1.8 : 1.0;
            for (let i = 0; i < count; i++) {
              const t = (p * 2.5 * speedBoost + i / count) % 1;
              const x = 2.0 + t * 4.4;
              const ringAng = i * 1.15 + p * 8;
              const isCore = i % 3 !== 0;
              const rad = isCore
                ? (0.28 + 0.14 * Math.sin(t * Math.PI * 5)) * (1 - t * 0.35)
                : 0.92 * (1 - t * 0.25);
              _pos.set(x, Math.cos(ringAng) * rad, Math.sin(ringAng) * rad);
              _quat.identity();
              _scale.setScalar(0.85 * (1 - t * 0.35));
              _mat4.compose(_pos, _quat, _scale);
              dyn.jetPlumeMesh.setMatrixAt(i, _mat4);
              _colTemp.copy(isCore ? _colHot : _colCold);
              dyn.jetPlumeMesh.setColorAt(i, _colTemp);
            }
            dyn.jetPlumeMesh.instanceMatrix.needsUpdate = true;
            if (dyn.jetPlumeMesh.instanceColor) dyn.jetPlumeMesh.instanceColor.needsUpdate = true;
          }
        }
      } else if (s.engineId === 'ion_hall') {
        const occ = evaluatePhase3Occlusion({
          engineId: s.engineId,
          cutawayPct: s.cutawayPct,
          camDirX: _camDir.x,
          camDirY: _camDir.y,
          camDirZ: _camDir.z,
        });
        if (dyn.ionInternalGroup) {
          dyn.ionInternalGroup.visible = occ.showCoreInternals;
        }
        if (dyn.ionFrontGroup) {
          dyn.ionFrontGroup.visible = occ.showFrontStage;
        }
        if (dyn.ionCoilMat) {
          dyn.ionCoilMat.emissiveIntensity = THREE.MathUtils.mapLinear(s.ionMagneticMt, 10, 45, 0.25, 1.4);
        }
        if (dyn.ionPlasmaMat && occ.showFrontStage) {
          dyn.ionPlasmaMat.emissiveIntensity = THREE.MathUtils.mapLinear(s.ionVoltageV, 250, 2200, 0.7, 2.2);
        }
        if (dyn.jetPlumeMesh) {
          dyn.jetPlumeMesh.visible = occ.showExhaustPlume;
          if (occ.showExhaustPlume && _frustum.intersectsObject(dyn.jetPlumeMesh)) {
            const count = dyn.jetPlumeMesh.count;
            const vScale = THREE.MathUtils.mapLinear(s.ionVoltageV, 250, 2200, 1.2, 3.2);
            for (let i = 0; i < count; i++) {
              const t = (p * vScale + i / count) % 1;
              const x = 0.7 + t * 5.4;
              const ang = i * 0.93;
              const coneR = (s.ionThrusterType === 'hall_het' ? 0.65 : 0.45) * (0.6 + t * 0.85);
              _pos.set(x, Math.cos(ang) * coneR * ((i % 4) / 3), Math.sin(ang) * coneR * ((i % 4) / 3));
              _quat.identity();
              _scale.set(1.6, 0.65, 0.65);
              _mat4.compose(_pos, _quat, _scale);
              dyn.jetPlumeMesh.setMatrixAt(i, _mat4);
              _colTemp.set(i % 2 === 0 ? '#38BDF8' : '#A78BFA');
              dyn.jetPlumeMesh.setColorAt(i, _colTemp);
            }
            dyn.jetPlumeMesh.instanceMatrix.needsUpdate = true;
            if (dyn.jetPlumeMesh.instanceColor) dyn.jetPlumeMesh.instanceColor.needsUpdate = true;
          }
        }
      } else if (s.engineId === 'fusion_mhd') {
        const occ = evaluatePhase3Occlusion({
          engineId: s.engineId,
          cutawayPct: s.cutawayPct,
          camDirX: _camDir.x,
          camDirY: _camDir.y,
          camDirZ: _camDir.z,
          fusionConcept: s.fusionConcept,
        });
        if (dyn.mhdInternalGroup) {
          dyn.mhdInternalGroup.visible = occ.showCoreInternals;
        }
        if (dyn.fusionCoilMat) {
          dyn.fusionCoilMat.emissiveIntensity = THREE.MathUtils.mapLinear(s.fusionFieldT, 1.5, 14, 0.3, 1.55);
        }
        if (dyn.fusionPlasmaMat && occ.showCoreInternals) {
          const unstable = s.fusionBeta >= 0.85;
          dyn.fusionPlasmaMat.emissive.set(unstable ? '#F43F5E' : s.fusionConcept === 'fusion_mirror' ? '#C084FC' : '#22D3EE');
          dyn.fusionPlasmaMat.emissiveIntensity = unstable ? 1.5 + Math.sin(p * 30) * 0.6 : 1.55;
        }
        if (dyn.fusionPlasmaMesh && occ.showCoreInternals) {
          const wobble = s.fusionBeta >= 0.85 ? 1 + 0.14 * Math.sin(p * Math.PI * 16) : 1 + 0.03 * Math.sin(p * Math.PI * 6);
          dyn.fusionPlasmaMesh.scale.set(1, wobble, wobble);
        }
        if (dyn.jetPlumeMesh) {
          dyn.jetPlumeMesh.visible = occ.showExhaustPlume;
          if (occ.showExhaustPlume && _frustum.intersectsObject(dyn.jetPlumeMesh)) {
            const count = dyn.jetPlumeMesh.count;
            for (let i = 0; i < count; i++) {
              const t = (p * 3.0 + i / count) % 1;
              const x = 1.6 + t * 4.6;
              const ang = i * 1.1 + p * 12;
              const divR = 0.28 + Math.pow(t, 1.1) * 1.15;
              _pos.set(x, Math.cos(ang) * divR, Math.sin(ang) * divR);
              _quat.identity();
              _scale.set(1.5, 0.7, 0.7);
              _mat4.compose(_pos, _quat, _scale);
              dyn.jetPlumeMesh.setMatrixAt(i, _mat4);
              _colTemp.set(i % 2 === 0 ? '#E879F9' : '#38BDF8');
              dyn.jetPlumeMesh.setColorAt(i, _colTemp);
            }
            dyn.jetPlumeMesh.instanceMatrix.needsUpdate = true;
            if (dyn.jetPlumeMesh.instanceColor) dyn.jetPlumeMesh.instanceColor.needsUpdate = true;
          }
        }
      }
    };

    const buildScene = () => {
      disposeObject3DTree(rootGroup);
      rootGroup.clear();
      dyn.vcrPistons = [];
      dyn.vcrCombustionFlashes = [];
      dyn.vcrBlockGroup = undefined;
      dyn.vcrControlArm = undefined;
      dyn.vcrCrankGroup = undefined;
      dyn.vcrTurbine = undefined;
      dyn.wankelEccentric = undefined;
      dyn.wankelRotorGroup = undefined;
      dyn.wankelGasMesh = undefined;
      dyn.wankelSparkMat = undefined;
      dyn.stirlingHotPiston = undefined;
      dyn.stirlingColdPiston = undefined;
      dyn.stirlingFlywheel = undefined;
      dyn.stirlingHeaterMat = undefined;
      dyn.stirlingGasMesh = undefined;
      dyn.syncRotorGroup = undefined;
      dyn.syncFluxRing = undefined;
      dyn.syncFieldMat = undefined;
      dyn.syncPhaseMats = [];
      dyn.servoRotorGroup = undefined;
      dyn.servoTargetNeedle = undefined;
      dyn.servoActualNeedle = undefined;
      dyn.servoCoilAlphaMat = undefined;
      dyn.servoCoilBetaMat = undefined;
      dyn.srmRotorGroup = undefined;
      dyn.srmLinearCarriage = undefined;
      dyn.srmPhaseMats = [];
      dyn.srmFluxBars = [];
      dyn.turboFanGroup = undefined;
      dyn.turboCoreSpool = undefined;
      dyn.jetInternalGroup = undefined;
      dyn.scramRampMesh = undefined;
      dyn.jetCombustorMat = undefined;
      dyn.jetPlumeMesh = undefined;
      dyn.ionInternalGroup = undefined;
      dyn.ionFrontGroup = undefined;
      dyn.ionCoilMat = undefined;
      dyn.ionPlasmaMat = undefined;
      dyn.mhdInternalGroup = undefined;
      dyn.fusionPlasmaMesh = undefined;
      dyn.fusionPlasmaMat = undefined;
      dyn.fusionCoilMat = undefined;

      const s = liveRef.current;

      if (s.engineId === 'vcr_engine') {
        const cylCount = s.cylinders;
        const spacing = 1.15;
        const xStart = -((cylCount - 1) * spacing) * 0.5;
        const firingOffsetsDeg = cylCount === 5 ? [0, 144, 288, 432, 576] : [0, 180, 540, 360];

        // Crankcase base frame (stationary)
        const baseBed = new THREE.Mesh(
          new THREE.BoxGeometry(cylCount * spacing + 1.4, 0.75, 2.2),
          makeMetal('#1E293B', 0.45, 0.75, true)
        );
        baseBed.position.set(0, -1.65, 0);
        tagPart(baseBed, 'vcr_crankshaft');
        rootGroup.add(baseBed);

        // VCR Eccentric Control Shaft & Harmonic Actuator Arm
        const actShaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, cylCount * spacing + 0.9, 16),
          makeMetal('#06B6D4', 0.25, 0.8)
        );
        actShaft.rotation.z = Math.PI / 2;
        actShaft.position.set(0, -1.15, 1.05);
        tagPart(actShaft, 'vcr_actuator');
        rootGroup.add(actShaft);

        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 1.1, 0.28),
          makeMetal('#22D3EE', 0.22, 0.85)
        );
        arm.position.set(xStart - 0.55, -0.55, 1.05);
        tagPart(arm, 'vcr_actuator');
        dyn.vcrControlArm = arm;
        rootGroup.add(arm);

        // Main Crankshaft + Counterweights
        const crankGroup = new THREE.Group();
        crankGroup.position.set(0, -0.65, 0);
        const mainJournal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.16, cylCount * spacing + 0.8, 18),
          makeMetal('#CBD5E1', 0.18, 0.92)
        );
        mainJournal.rotation.z = Math.PI / 2;
        crankGroup.add(mainJournal);

        for (let i = 0; i < cylCount; i++) {
          const cx = xStart + i * spacing;
          const phaseRad = (firingOffsetsDeg[i] * Math.PI) / 180;
          const throwArm = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.72, 0.42),
            makeMetal('#94A3B8', 0.28, 0.88)
          );
          throwArm.position.set(cx, Math.cos(phaseRad) * 0.28, Math.sin(phaseRad) * 0.28);
          throwArm.rotation.x = phaseRad;
          crankGroup.add(throwArm);
        }
        tagPart(crankGroup, 'vcr_crankshaft');
        dyn.vcrCrankGroup = crankGroup;
        rootGroup.add(crankGroup);

        // Upper Actuated Cylinder Block (moves vertically with VCR ratio!)
        const blockGroup = new THREE.Group();
        const blockOuter = new THREE.Mesh(
          new THREE.BoxGeometry(cylCount * spacing + 0.8, 2.35, 1.85),
          makeMetal('#334155', 0.36, 0.72, true)
        );
        blockOuter.position.set(0, 1.25, 0);
        blockOuter.castShadow = !isSoftwareGl;
        blockGroup.add(blockOuter);

        // Cylinder head + camshaft cover
        const headCap = new THREE.Mesh(
          new THREE.BoxGeometry(cylCount * spacing + 0.9, 0.48, 1.95),
          makeMetal('#0F172A', 0.3, 0.82, true)
        );
        headCap.position.set(0, 2.55, 0);
        blockGroup.add(headCap);

        // Individual cylinder sleeves & combustion chambers
        for (let i = 0; i < cylCount; i++) {
          const cx = xStart + i * spacing;
          const liner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.46, 2.1, 24, 1, true),
            makeMetal('#94A3B8', 0.22, 0.9, true)
          );
          liner.position.set(cx, 1.2, 0);
          blockGroup.add(liner);

          const flash = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.42, 0.36, 20),
            new THREE.MeshStandardMaterial({
              color: '#F59E0B',
              emissive: '#F59E0B',
              emissiveIntensity: 1.5,
              transparent: true,
              opacity: 0.75,
            })
          );
          flash.position.set(cx, 2.02, 0);
          tagPart(flash, 'combustion_plasma');
          dyn.vcrCombustionFlashes.push(flash);
          blockGroup.add(flash);
        }

        // Turbocharger housing & compressor wheel mounted on side
        const turboGroup = new THREE.Group();
        turboGroup.position.set(xStart + cylCount * spacing + 0.25, 1.75, -0.55);
        const volute = new THREE.Mesh(
          new THREE.TorusGeometry(0.55, 0.24, 16, 32),
          makeMetal('#64748B', 0.32, 0.82, true)
        );
        volute.rotation.y = Math.PI / 2;
        turboGroup.add(volute);

        const turbineWheel = new THREE.Group();
        const hub = new THREE.Mesh(
          new THREE.ConeGeometry(0.16, 0.4, 16),
          makeMetal('#E2E8F0', 0.16, 0.94)
        );
        hub.rotation.z = -Math.PI / 2;
        turbineWheel.add(hub);
        for (let b = 0; b < 8; b++) {
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.38, 0.04),
            makeMetal('#38BDF8', 0.2, 0.88)
          );
          const ang = (b / 8) * Math.PI * 2;
          blade.position.set(0, Math.cos(ang) * 0.22, Math.sin(ang) * 0.22);
          blade.rotation.x = ang;
          turbineWheel.add(blade);
        }
        dyn.vcrTurbine = turbineWheel;
        turboGroup.add(turbineWheel);
        tagPart(turboGroup, 'vcr_turbo');
        blockGroup.add(turboGroup);

        tagPart(blockGroup, 'vcr_block');
        dyn.vcrBlockGroup = blockGroup;
        rootGroup.add(blockGroup);

        // Pistons & Connecting rods
        for (let i = 0; i < cylCount; i++) {
          const cx = xStart + i * spacing;
          const pGrp = new THREE.Group();
          const crown = new THREE.Mesh(
            new THREE.CylinderGeometry(0.41, 0.41, 0.42, 24),
            makeMetal('#E2E8F0', 0.2, 0.92)
          );
          pGrp.add(crown);
          // Piston ring grooves
          for (let r = 0; r < 2; r++) {
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(0.415, 0.02, 8, 24),
              makeMetal('#F59E0B', 0.2, 0.9)
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.12 - r * 0.09;
            pGrp.add(ring);
          }
          tagPart(pGrp, 'vcr_piston');
          rootGroup.add(pGrp);

          const rod = new THREE.Mesh(
            new THREE.CylinderGeometry(0.065, 0.085, 1.48, 12),
            makeMetal('#94A3B8', 0.25, 0.9)
          );
          tagPart(rod, 'vcr_piston');
          rootGroup.add(rod);

          dyn.vcrPistons.push({
            piston: pGrp,
            rod,
            phaseOffsetRad: (firingOffsetsDeg[i] * Math.PI) / 180,
            xPos: cx,
          });
        }
      } else if (s.engineId === 'wankel_rotary') {
        // Epitrochoid Housing Shape with outer shell & inner trochoid cutout
        const R = 2.05;
        const ecc = THREE.MathUtils.mapLinear(s.eccentricityMm, 12, 18, 0.28, 0.44);

        const outerShape = new THREE.Shape();
        outerShape.absarc(0, 0, 3.05, 0, Math.PI * 2, false);

        const innerTrochoid = new THREE.Path();
        const segs = 96;
        for (let i = 0; i <= segs; i++) {
          const t = (i / segs) * Math.PI * 2;
          const x = R * Math.cos(t) + ecc * Math.cos(3 * t);
          const y = R * Math.sin(t) + ecc * Math.sin(3 * t);
          if (i === 0) innerTrochoid.moveTo(x, y);
          else innerTrochoid.lineTo(x, y);
        }
        outerShape.holes.push(innerTrochoid);

        const housingGeo = new THREE.ExtrudeGeometry(outerShape, {
          depth: 1.35,
          bevelEnabled: true,
          bevelThickness: 0.08,
          bevelSize: 0.08,
          bevelSegments: 2,
        });
        housingGeo.center();
        const housing = new THREE.Mesh(housingGeo, makeMetal('#334155', 0.36, 0.78, true));
        housing.castShadow = !isSoftwareGl;
        tagPart(housing, 'wankel_housing');
        rootGroup.add(housing);

        // Front transparent/cutaway side plate
        const frontCover = new THREE.Mesh(
          new THREE.CylinderGeometry(3.02, 3.02, 0.14, 48),
          makeMetal('#1E293B', 0.35, 0.82, true)
        );
        frontCover.rotation.x = Math.PI / 2;
        frontCover.position.z = 0.76;
        tagPart(frontCover, 'wankel_housing');
        rootGroup.add(frontCover);

        // Twin Spark Plugs on hot side (+X)
        const sparkMat = new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#F59E0B',
          emissiveIntensity: 0.5,
          roughness: 0.2,
        });
        dyn.wankelSparkMat = sparkMat;
        [-0.45, 0.45].forEach((sy) => {
          const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.75, 14), sparkMat);
          plug.rotation.z = Math.PI / 2;
          plug.position.set(2.85, sy, 0);
          tagPart(plug, 'wankel_spark');
          rootGroup.add(plug);
        });

        // Reuleaux Triangular Rotor built from 3 convex curved arcs
        const rotorR = R - 0.18;
        const rotorShape = new THREE.Shape();
        const corners = [0, 1, 2].map((k) => {
          const a = (k * Math.PI * 2) / 3;
          return new THREE.Vector2(Math.cos(a) * rotorR, Math.sin(a) * rotorR);
        });
        rotorShape.moveTo(corners[0].x, corners[0].y);
        for (let k = 0; k < 3; k++) {
          const p0 = corners[k];
          const p1 = corners[(k + 1) % 3];
          const mid = p0.clone().add(p1).multiplyScalar(0.5).normalize().multiplyScalar(rotorR * 0.72);
          rotorShape.quadraticCurveTo(mid.x, mid.y, p1.x, p1.y);
        }
        const centerHole = new THREE.Path();
        centerHole.absarc(0, 0, 0.62, 0, Math.PI * 2, true);
        rotorShape.holes.push(centerHole);

        const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, {
          depth: 1.15,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.04,
          bevelSegments: 2,
        });
        rotorGeo.center();

        const rotorGroup = new THREE.Group();
        const rotorMesh = new THREE.Mesh(rotorGeo, makeMetal('#CBD5E1', 0.22, 0.9));
        rotorGroup.add(rotorMesh);

        // 3 Apex Seals on rotor tips
        const sealMat = makeMetal(s.apexSealLeakagePct > 5 ? '#EF4444' : '#F59E0B', 0.18, 0.85);
        corners.forEach((pt, idx) => {
          const seal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.24), sealMat);
          seal.position.set(pt.x, pt.y, 0);
          seal.rotation.z = (idx * Math.PI * 2) / 3;
          tagPart(seal, 'wankel_apex_seal');
          rotorGroup.add(seal);
        });

        tagPart(rotorGroup, 'wankel_rotor');
        dyn.wankelRotorGroup = rotorGroup;
        rootGroup.add(rotorGroup);

        // Eccentric Shaft + Phasing Gear
        const eccGroup = new THREE.Group();
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 2.4, 24),
          makeMetal('#06B6D4', 0.2, 0.9)
        );
        shaft.rotation.x = Math.PI / 2;
        eccGroup.add(shaft);

        const eccLobe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.56, 0.85, 24),
          makeMetal('#94A3B8', 0.22, 0.9)
        );
        eccLobe.rotation.x = Math.PI / 2;
        eccLobe.position.set(ecc, 0, 0);
        eccGroup.add(eccLobe);

        tagPart(eccGroup, 'wankel_eccentric_shaft');
        dyn.wankelEccentric = eccGroup;
        rootGroup.add(eccGroup);

        // Chamber thermal gas flow InstancedMesh
        const gasGeo = new THREE.SphereGeometry(0.085, 8, 8);
        const gasMat = new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.3,
          emissive: '#38BDF8',
          emissiveIntensity: 0.45,
        });
        const gasInst = new THREE.InstancedMesh(gasGeo, gasMat, 36);
        gasInst.frustumCulled = false;
        tagPart(gasInst, 'combustion_plasma');
        dyn.wankelGasMesh = gasInst;
        rootGroup.add(gasInst);
      } else if (s.engineId === 'stirling_multistage') {
        // STIRLING MULTI-STAGE CLOSED-CYCLE ENGINE
        // Base Crankcase & Flywheel
        const crankFrame = new THREE.Mesh(
          new THREE.BoxGeometry(5.6, 0.85, 2.0),
          makeMetal('#1E293B', 0.4, 0.78, true)
        );
        crankFrame.position.set(0, -1.65, 0);
        rootGroup.add(crankFrame);

        // Left: Hot Expansion Cylinder (-1.85)
        const heaterMat = new THREE.MeshStandardMaterial({
          color: '#D97706',
          emissive: '#EA580C',
          emissiveIntensity: 0.85,
          roughness: 0.3,
          metalness: 0.7,
        });
        dyn.stirlingHeaterMat = heaterMat;

        const hotGroup = new THREE.Group();
        hotGroup.position.set(-1.85, 0.35, 0);
        const hotBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.86, 0.86, 2.5, 28),
          makeMetal('#78350F', 0.35, 0.75, true)
        );
        hotGroup.add(hotBarrel);
        // External burner heater fins around top
        for (let f = 0; f < 5; f++) {
          const fin = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 10, 28), heaterMat);
          fin.rotation.x = Math.PI / 2;
          fin.position.y = 0.45 + f * 0.18;
          hotGroup.add(fin);
        }
        tagPart(hotGroup, 'stirling_hot_cyl');
        rootGroup.add(hotGroup);

        // Right: Cold Compression Cylinder (+1.85)
        const coldGroup = new THREE.Group();
        coldGroup.position.set(1.85, 0.35, 0);
        const coldBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.86, 0.86, 2.5, 28),
          makeMetal('#0E7490', 0.3, 0.8, true)
        );
        coldGroup.add(coldBarrel);
        const finMat = makeMetal('#22D3EE', 0.25, 0.85);
        for (let f = 0; f < 6; f++) {
          const fin = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.05, 24), finMat);
          fin.position.y = 0.25 + f * 0.18;
          coldGroup.add(fin);
        }
        tagPart(coldGroup, 'stirling_cold_cyl');
        rootGroup.add(coldGroup);

        // Horizontal Regenerator Heat Exchanger Bridge
        const regenGroup = new THREE.Group();
        regenGroup.position.set(0, 1.05, 0);
        const regenTube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 2.6, 24),
          makeMetal('#475569', 0.4, 0.72, true)
        );
        regenTube.rotation.z = Math.PI / 2;
        regenGroup.add(regenTube);

        // Copper porous regenerator mesh disks inside
        const meshMat = makeMetal('#F59E0B', 0.45, 0.88);
        for (let d = -3; d <= 3; d++) {
          const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 20), meshMat);
          disk.rotation.z = Math.PI / 2;
          disk.position.x = d * 0.22;
          regenGroup.add(disk);
        }
        tagPart(regenGroup, 'stirling_regenerator');
        rootGroup.add(regenGroup);

        // Hot & Cold Pistons
        const hotP = new THREE.Group();
        hotP.position.set(-1.85, -0.2, 0);
        hotP.add(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.65, 24), makeMetal('#FBBF24', 0.24, 0.88)));
        tagPart(hotP, 'stirling_hot_cyl');
        dyn.stirlingHotPiston = hotP;
        rootGroup.add(hotP);

        const coldP = new THREE.Group();
        coldP.position.set(1.85, -0.2, 0);
        coldP.add(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.65, 24), makeMetal('#CBD5E1', 0.22, 0.9)));
        tagPart(coldP, 'stirling_cold_cyl');
        dyn.stirlingColdPiston = coldP;
        rootGroup.add(coldP);

        // Flywheel centered in front/between cylinders
        const flyGroup = new THREE.Group();
        flyGroup.position.set(0, -1.25, 0.95);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 14, 36), makeMetal('#94A3B8', 0.2, 0.92));
        flyGroup.add(rim);
        for (let sp = 0; sp < 4; sp++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.08), makeMetal('#64748B', 0.3, 0.88));
          spoke.rotation.z = (sp * Math.PI) / 4;
          flyGroup.add(spoke);
        }
        tagPart(flyGroup, 'stirling_flywheel');
        dyn.stirlingFlywheel = flyGroup;
        rootGroup.add(flyGroup);

        // Working Helium gas particles oscillating through regenerator
        const gasInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.08, 8, 8),
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            roughness: 0.25,
            emissive: '#38BDF8',
            emissiveIntensity: 0.35,
          }),
          42
        );
        gasInst.frustumCulled = false;
        tagPart(gasInst, 'stirling_gas');
        dyn.stirlingGasMesh = gasInst;
        rootGroup.add(gasInst);
      } else if (s.engineId === 'sync_excited') {
        // ADJUSTABLE FIELD-EXCITED SYNCHRONOUS MOTOR
        const statorShape = new THREE.Shape();
        statorShape.absarc(0, 0, 2.95, 0, Math.PI * 2, false);
        const boreHole = new THREE.Path();
        boreHole.absarc(0, 0, 2.15, 0, Math.PI * 2, true);
        statorShape.holes.push(boreHole);

        const statorCore = new THREE.Mesh(
          new THREE.ExtrudeGeometry(statorShape, { depth: 2.2, bevelEnabled: false }).center(),
          makeMetal('#334155', 0.35, 0.82, true)
        );
        tagPart(statorCore, 'sync_stator');
        rootGroup.add(statorCore);

        // 3-phase copper coils (12 slots -> A, B, C)
        const phaseColors = ['#22D3EE', '#F59E0B', '#10B981'];
        dyn.syncPhaseMats = phaseColors.map(
          (col) =>
            new THREE.MeshStandardMaterial({
              color: '#D97706',
              emissive: col,
              emissiveIntensity: 0.4,
              roughness: 0.25,
              metalness: 0.82,
            })
        );
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const coil = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.42, 2.35),
            dyn.syncPhaseMats[i % 3]
          );
          coil.position.set(Math.cos(ang) * 2.02, Math.sin(ang) * 2.02, 0);
          coil.rotation.z = ang + Math.PI / 2;
          tagPart(coil, 'sync_stator');
          rootGroup.add(coil);
        }

        // Rotating Salient-Pole Rotor + Field Excitation Windings
        const rotorGroup = new THREE.Group();
        const rotorHub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.75, 0.75, 2.25, 28),
          makeMetal('#94A3B8', 0.22, 0.9)
        );
        rotorHub.rotation.x = Math.PI / 2;
        rotorGroup.add(rotorHub);

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 3.8, 20),
          makeMetal('#E2E8F0', 0.16, 0.94)
        );
        shaft.rotation.x = Math.PI / 2;
        rotorGroup.add(shaft);

        const fieldMat = new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#F59E0B',
          emissiveIntensity: 0.75,
          roughness: 0.24,
          metalness: 0.82,
        });
        dyn.syncFieldMat = fieldMat;

        const numPoles = s.syncPoles;
        for (let pIdx = 0; pIdx < numPoles; pIdx++) {
          const ang = (pIdx / numPoles) * Math.PI * 2;
          const poleBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.54, 0.95, 2.0),
            makeMetal(pIdx % 2 === 0 ? '#EF4444' : '#38BDF8', 0.28, 0.75)
          );
          poleBody.position.set(Math.cos(ang) * 1.15, Math.sin(ang) * 1.15, 0);
          poleBody.rotation.z = ang - Math.PI / 2;
          rotorGroup.add(poleBody);

          const fieldCoil = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 2.08), fieldMat);
          fieldCoil.position.set(Math.cos(ang) * 1.05, Math.sin(ang) * 1.05, 0);
          fieldCoil.rotation.z = ang - Math.PI / 2;
          rotorGroup.add(fieldCoil);
        }

        // Rear Slip Rings & Brushes
        [-1.45, -1.72].forEach((rz) => {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.35, 0.06, 12, 28),
            makeMetal('#FBBF24', 0.18, 0.92)
          );
          ring.position.z = rz;
          tagPart(ring, 'sync_slip_rings');
          rotorGroup.add(ring);
        });
        tagPart(rotorGroup, 'sync_rotor');
        dyn.syncRotorGroup = rotorGroup;
        rootGroup.add(rotorGroup);

        // Stator Rotating Magnetic Flux Ring (shows torque lead angle delta)
        const fluxRing = new THREE.Group();
        const arrowMat = new THREE.MeshStandardMaterial({
          color: '#22D3EE',
          emissive: '#22D3EE',
          emissiveIntensity: 1.3,
          transparent: true,
          opacity: 0.85,
        });
        for (let k = 0; k < 2; k++) {
          const dir = k === 0 ? 1 : -1;
          const marker = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 12), arrowMat);
          marker.position.set(0, dir * 1.82, 1.25);
          if (dir < 0) marker.rotation.z = Math.PI;
          fluxRing.add(marker);
        }
        tagPart(fluxRing, 'sync_flux_field');
        dyn.syncFluxRing = fluxRing;
        rootGroup.add(fluxRing);
      } else if (s.engineId === 'servo_microstep') {
        // SERVO & MICROSTEPPING CLOSED-LOOP ACTUATOR
        const statorShape = new THREE.Shape();
        statorShape.absarc(0, 0, 2.75, 0, Math.PI * 2, false);
        const bore = new THREE.Path();
        bore.absarc(0, 0, 1.85, 0, Math.PI * 2, true);
        statorShape.holes.push(bore);

        const statorCore = new THREE.Mesh(
          new THREE.ExtrudeGeometry(statorShape, { depth: 2.0, bevelEnabled: false }).center(),
          makeMetal('#1E293B', 0.35, 0.82, true)
        );
        tagPart(statorCore, 'servo_stator');
        rootGroup.add(statorCore);

        const matAlpha = new THREE.MeshStandardMaterial({
          color: '#D97706',
          emissive: '#22D3EE',
          emissiveIntensity: 0.7,
          roughness: 0.25,
          metalness: 0.8,
        });
        const matBeta = new THREE.MeshStandardMaterial({
          color: '#D97706',
          emissive: '#F59E0B',
          emissiveIntensity: 0.7,
          roughness: 0.25,
          metalness: 0.8,
        });
        dyn.servoCoilAlphaMat = matAlpha;
        dyn.servoCoilBetaMat = matBeta;

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const coil = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.48, 2.1),
            i % 2 === 0 ? matAlpha : matBeta
          );
          coil.position.set(Math.cos(ang) * 1.72, Math.sin(ang) * 1.72, 0);
          coil.rotation.z = ang + Math.PI / 2;
          tagPart(coil, 'servo_stator');
          rootGroup.add(coil);
        }

        // Toothed PM Rotor + Optical Encoder Disk
        const rotorGroup = new THREE.Group();
        const pmBody = new THREE.Mesh(
          new THREE.CylinderGeometry(1.18, 1.18, 1.9, 28),
          makeMetal('#94A3B8', 0.22, 0.9)
        );
        pmBody.rotation.x = Math.PI / 2;
        rotorGroup.add(pmBody);

        // Alternating PM N/S magnet ribs on rotor
        for (let m = 0; m < 12; m++) {
          const a = (m / 12) * Math.PI * 2;
          const tooth = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.22, 1.94),
            makeMetal(m % 2 === 0 ? '#EF4444' : '#38BDF8', 0.25, 0.78)
          );
          tooth.position.set(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0);
          tooth.rotation.z = a;
          rotorGroup.add(tooth);
        }

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 3.8, 20),
          makeMetal('#E2E8F0', 0.16, 0.95)
        );
        shaft.rotation.x = Math.PI / 2;
        rotorGroup.add(shaft);

        // Rear Slotted Optical Encoder Wheel
        const encoderGroup = new THREE.Group();
        encoderGroup.position.z = -1.55;
        const encDisk = new THREE.Mesh(
          new THREE.CylinderGeometry(1.32, 1.32, 0.08, 36),
          makeMetal('#0F172A', 0.18, 0.88)
        );
        encDisk.rotation.x = Math.PI / 2;
        encoderGroup.add(encDisk);
        for (let sl = 0; sl < 24; sl++) {
          const a = (sl / 24) * Math.PI * 2;
          const slot = new THREE.Mesh(
            new THREE.BoxGeometry(0.05, 0.28, 0.1),
            new THREE.MeshStandardMaterial({
              color: '#38BDF8',
              emissive: '#38BDF8',
              emissiveIntensity: 1.1,
            })
          );
          slot.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
          slot.rotation.z = a - Math.PI / 2;
          encoderGroup.add(slot);
        }
        tagPart(encoderGroup, 'servo_encoder');
        rotorGroup.add(encoderGroup);

        tagPart(rotorGroup, 'servo_rotor_pm');
        dyn.servoRotorGroup = rotorGroup;
        rootGroup.add(rotorGroup);

        // Front Target (Amber) vs Actual Position (Cyan) Indicator Needles
        const targetNeedle = new THREE.Group();
        targetNeedle.position.z = 1.65;
        const tBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 1.45, 0.08),
          new THREE.MeshStandardMaterial({ color: '#F59E0B', emissive: '#F59E0B', emissiveIntensity: 1.3 })
        );
        tBar.position.y = 0.72;
        targetNeedle.add(tBar);
        tagPart(targetNeedle, 'servo_target_marker');
        dyn.servoTargetNeedle = targetNeedle;
        rootGroup.add(targetNeedle);

        const actualNeedle = new THREE.Group();
        actualNeedle.position.z = 1.82;
        const aBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 1.25, 0.1),
          new THREE.MeshStandardMaterial({ color: '#22D3EE', emissive: '#22D3EE', emissiveIntensity: 1.4 })
        );
        aBar.position.y = 0.62;
        actualNeedle.add(aBar);
        tagPart(actualNeedle, 'servo_target_marker');
        dyn.servoActualNeedle = actualNeedle;
        rootGroup.add(actualNeedle);
      } else if (s.engineId === 'linear_srm') {
        // LINEAR / ROTARY SWITCHED RELUCTANCE MOTOR (SRM)
        const srmPhaseCols = ['#22D3EE', '#F59E0B', '#10B981'];
        dyn.srmPhaseMats = srmPhaseCols.map(
          (col) =>
            new THREE.MeshStandardMaterial({
              color: '#B45309',
              emissive: col,
              emissiveIntensity: 0.35,
              roughness: 0.25,
              metalness: 0.85,
            })
        );

        if (s.srmTopology === 'linear_srm') {
          // Cutaway Linear Primary Track
          const railHousing = new THREE.Mesh(
            new THREE.BoxGeometry(7.2, 0.9, 2.1),
            makeMetal('#1E293B', 0.36, 0.82, true)
          );
          railHousing.position.set(0, -0.9, 0);
          tagPart(railHousing, 'srm_linear_rail');
          rootGroup.add(railHousing);

          for (let c = 0; c < 12; c++) {
            const x = -2.75 + c * 0.5;
            const coil = new THREE.Mesh(
              new THREE.BoxGeometry(0.32, 0.45, 1.55),
              dyn.srmPhaseMats[c % 3]
            );
            coil.position.set(x, -0.28, 0);
            tagPart(coil, 'srm_linear_rail');
            rootGroup.add(coil);

            const fluxBar = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, 0.42, 1.25),
              new THREE.MeshStandardMaterial({
                color: srmPhaseCols[c % 3],
                emissive: srmPhaseCols[c % 3],
                emissiveIntensity: 1.2,
                transparent: true,
                opacity: 0.55,
              })
            );
            fluxBar.position.set(x, 0.1, 0);
            tagPart(fluxBar, 'srm_reluctance_flux');
            dyn.srmFluxBars.push(fluxBar);
            rootGroup.add(fluxBar);
          }

          // Sliding Toothed Secondary Translator Carriage
          const carriage = new THREE.Group();
          carriage.position.set(0, 0.85, 0);
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(2.3, 0.72, 1.75),
            makeMetal('#CBD5E1', 0.22, 0.9, true)
          );
          carriage.add(body);
          for (let t = -1; t <= 1; t++) {
            const tooth = new THREE.Mesh(
              new THREE.BoxGeometry(0.36, 0.35, 1.55),
              makeMetal('#64748B', 0.25, 0.9)
            );
            tooth.position.set(t * 0.72, -0.48, 0);
            carriage.add(tooth);
          }
          tagPart(carriage, 'srm_linear_carriage');
          dyn.srmLinearCarriage = carriage;
          rootGroup.add(carriage);
        } else {
          // 6/4 Rotary Switched Reluctance Motor (Magnet-Free Salient Iron Rotor)
          const outerRing = new THREE.Shape();
          outerRing.absarc(0, 0, 2.95, 0, Math.PI * 2, false);
          const innerRing = new THREE.Path();
          innerRing.absarc(0, 0, 2.25, 0, Math.PI * 2, true);
          outerRing.holes.push(innerRing);

          const statorYoke = new THREE.Mesh(
            new THREE.ExtrudeGeometry(outerRing, { depth: 2.1, bevelEnabled: false }).center(),
            makeMetal('#334155', 0.35, 0.82, true)
          );
          tagPart(statorYoke, 'srm_stator_poles');
          rootGroup.add(statorYoke);

          // 6 Salient Stator Poles (A, B, C opposite pairs)
          for (let pIdx = 0; pIdx < 6; pIdx++) {
            const ang = (pIdx / 6) * Math.PI * 2;
            const phIdx = pIdx % 3;
            const pole = new THREE.Mesh(
              new THREE.BoxGeometry(0.56, 0.85, 2.0),
              makeMetal('#64748B', 0.28, 0.88)
            );
            pole.position.set(Math.cos(ang) * 1.92, Math.sin(ang) * 1.92, 0);
            pole.rotation.z = ang - Math.PI / 2;
            tagPart(pole, 'srm_stator_poles');
            rootGroup.add(pole);

            const coil = new THREE.Mesh(
              new THREE.BoxGeometry(0.76, 0.44, 2.12),
              dyn.srmPhaseMats[phIdx]
            );
            coil.position.set(Math.cos(ang) * 1.98, Math.sin(ang) * 1.98, 0);
            coil.rotation.z = ang - Math.PI / 2;
            tagPart(coil, 'srm_stator_poles');
            rootGroup.add(coil);
          }

          // 3 Air-Gap Flux Bridges
          for (let fIdx = 0; fIdx < 3; fIdx++) {
            const ang = (fIdx / 6) * Math.PI * 2;
            const bridge = new THREE.Mesh(
              new THREE.BoxGeometry(0.32, 2.85, 1.45),
              new THREE.MeshStandardMaterial({
                color: srmPhaseCols[fIdx],
                emissive: srmPhaseCols[fIdx],
                emissiveIntensity: 1.4,
                transparent: true,
                opacity: 0.35,
              })
            );
            bridge.rotation.z = ang - Math.PI / 2;
            tagPart(bridge, 'srm_reluctance_flux');
            dyn.srmFluxBars.push(bridge);
            rootGroup.add(bridge);
          }

          // 4-Pole Laminated Iron Rotor (No magnets, pure reluctance alignment)
          const rotorGroup = new THREE.Group();
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(0.68, 0.68, 2.15, 24),
            makeMetal('#CBD5E1', 0.22, 0.92)
          );
          hub.rotation.x = Math.PI / 2;
          rotorGroup.add(hub);
          for (let rIdx = 0; rIdx < 4; rIdx++) {
            const ang = (rIdx / 4) * Math.PI * 2;
            const tooth = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, 0.78, 2.02),
              makeMetal('#94A3B8', 0.24, 0.92)
            );
            tooth.position.set(Math.cos(ang) * 0.98, Math.sin(ang) * 0.98, 0);
            tooth.rotation.z = ang - Math.PI / 2;
            rotorGroup.add(tooth);
          }
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 3.6, 20),
            makeMetal('#E2E8F0', 0.16, 0.94)
          );
          shaft.rotation.x = Math.PI / 2;
          rotorGroup.add(shaft);

          tagPart(rotorGroup, 'srm_rotor_salient');
          dyn.srmRotorGroup = rotorGroup;
          rootGroup.add(rotorGroup);
        }
      } else if (s.engineId === 'turbofan_scramjet') {
        const combMat = new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          emissive: '#EA580C',
          emissiveIntensity: 1.25,
          roughness: 0.25,
        });
        dyn.jetCombustorMat = combMat;

        const internalGroup = new THREE.Group();
        dyn.jetInternalGroup = internalGroup;
        rootGroup.add(internalGroup);

        if (s.jetMode === 'turbofan') {
          // Cutaway outer fan nacelle (static transform frozen)
          const nacelle = new THREE.Mesh(
            new THREE.CylinderGeometry(1.85, 1.55, 4.6, 28, 1, true),
            makeMetal('#334155', 0.32, 0.82, true)
          );
          nacelle.rotation.z = Math.PI / 2;
          freezeTransform(nacelle);
          tagPart(nacelle, 'jet_nacelle');
          rootGroup.add(nacelle);

          // Inner Core Cowl inside nacelle
          const coreCowl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.85, 0.72, 3.8, 22, 1, true),
            makeMetal('#64748B', 0.28, 0.88, true)
          );
          coreCowl.rotation.z = Math.PI / 2;
          coreCowl.position.x = 0.25;
          freezeTransform(coreCowl);
          tagPart(coreCowl, 'jet_nacelle');
          internalGroup.add(coreCowl);

          // Front Titanium Fan: 14 blades merged into 1 single draw call
          const fanGroup = new THREE.Group();
          fanGroup.position.x = -1.8;
          const spinner = new THREE.Mesh(
            new THREE.ConeGeometry(0.45, 0.85, 16),
            makeMetal('#0F172A', 0.22, 0.88)
          );
          spinner.rotation.z = Math.PI / 2;
          spinner.position.x = -0.35;
          freezeTransform(spinner);
          fanGroup.add(spinner);

          const bladeGeos: THREE.BufferGeometry[] = [];
          for (let b = 0; b < 14; b++) {
            const ang = (b / 14) * Math.PI * 2;
            const g = new THREE.BoxGeometry(0.14, 1.25, 0.28);
            g.rotateY(0.35);
            g.translate(0, 1.05, 0);
            g.rotateX(ang);
            bladeGeos.push(g);
          }
          const fanBlades = new THREE.Mesh(
            mergeAndDisposeParts(bladeGeos),
            makeMetal('#CBD5E1', 0.18, 0.94)
          );
          freezeTransform(fanBlades);
          fanGroup.add(fanBlades);
          tagPart(fanGroup, 'jet_fan');
          dyn.turboFanGroup = fanGroup;
          rootGroup.add(fanGroup);

          // Core Compressor + Turbine Spool (disks merged by material -> 3 draw calls total)
          const spool = new THREE.Group();
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 3.6, 14),
            makeMetal('#E2E8F0', 0.18, 0.94)
          );
          shaft.rotation.z = Math.PI / 2;
          freezeTransform(shaft);
          spool.add(shaft);

          const compDisks: THREE.BufferGeometry[] = [];
          [-0.75, -0.35].forEach((sx) => {
            const dg = new THREE.CylinderGeometry(0.66, 0.66, 0.16, 18);
            dg.rotateZ(Math.PI / 2);
            dg.translate(sx, 0, 0);
            compDisks.push(dg);
          });
          const compMesh = new THREE.Mesh(
            mergeAndDisposeParts(compDisks),
            makeMetal('#94A3B8', 0.22, 0.9)
          );
          freezeTransform(compMesh);
          spool.add(compMesh);

          const turbDisks: THREE.BufferGeometry[] = [];
          [1.25, 1.65].forEach((sx) => {
            const dg = new THREE.CylinderGeometry(0.72, 0.72, 0.16, 18);
            dg.rotateZ(Math.PI / 2);
            dg.translate(sx, 0, 0);
            turbDisks.push(dg);
          });
          const turbMesh = new THREE.Mesh(
            mergeAndDisposeParts(turbDisks),
            makeMetal('#FBBF24', 0.22, 0.9)
          );
          freezeTransform(turbMesh);
          spool.add(turbMesh);

          tagPart(spool, 'jet_core_spool');
          dyn.turboCoreSpool = spool;
          internalGroup.add(spool);

          // Annular Combustor Core
          const burner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.62, 0.62, 0.95, 20),
            combMat
          );
          burner.rotation.z = Math.PI / 2;
          burner.position.x = 0.45;
          freezeTransform(burner);
          tagPart(burner, 'jet_combustor');
          internalGroup.add(burner);
        } else {
          // SUPERSONIC RAMJET / SCRAMJET WEDGE DUCT
          const duct = new THREE.Mesh(
            new THREE.BoxGeometry(5.6, 2.0, 1.85),
            makeMetal('#1E293B', 0.34, 0.85, true)
          );
          freezeTransform(duct);
          tagPart(duct, 'jet_nacelle');
          rootGroup.add(duct);

          // Variable Oblique Shock Compression Spike/Ramp at intake
          const ramp = new THREE.Mesh(
            new THREE.BoxGeometry(1.75, 0.42, 1.35),
            makeMetal('#94A3B8', 0.22, 0.92)
          );
          ramp.position.set(-2.2, -0.45, 0);
          tagPart(ramp, 'scram_shock_ramp');
          dyn.scramRampMesh = ramp;
          internalGroup.add(ramp);

          // Translucent Oblique Shock Wave Plane
          const shockMat = new THREE.MeshStandardMaterial({
            color: '#22D3EE',
            emissive: '#22D3EE',
            emissiveIntensity: 1.0,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const shockPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.5), shockMat);
          shockPlane.position.set(-2.1, 0.15, 0);
          shockPlane.rotation.z = -0.58;
          freezeTransform(shockPlane);
          tagPart(shockPlane, 'scram_shock_ramp');
          internalGroup.add(shockPlane);

          // Supersonic Combustor Core Glow
          const flame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 1.25), combMat);
          flame.position.set(0.55, 0, 0);
          freezeTransform(flame);
          tagPart(flame, 'jet_combustor');
          internalGroup.add(flame);
        }

        // Exhaust Shock Diamonds Plume (low-poly instanced + explicit boundingSphere for frustum culling)
        const plumeGeo = new THREE.SphereGeometry(0.11, 6, 5);
        plumeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(4.2, 0, 0), 3.4);
        const plume = new THREE.InstancedMesh(
          plumeGeo,
          new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#F59E0B', emissiveIntensity: 0.8 }),
          48
        );
        plume.boundingSphere = new THREE.Sphere(new THREE.Vector3(4.2, 0, 0), 3.4);
        plume.frustumCulled = true;
        freezeTransform(plume);
        tagPart(plume, 'jet_plume');
        dyn.jetPlumeMesh = plume;
        rootGroup.add(plume);
      } else if (s.engineId === 'ion_hall') {
        // HALL-EFFECT / GRIDDED ION THRUSTER
        const bodyShell = new THREE.Mesh(
          new THREE.CylinderGeometry(1.85, 1.85, 2.2, 28, 1, true),
          makeMetal('#334155', 0.34, 0.84, true)
        );
        bodyShell.rotation.z = Math.PI / 2;
        freezeTransform(bodyShell);
        tagPart(bodyShell, 'ion_channel');
        rootGroup.add(bodyShell);

        const internalGroup = new THREE.Group();
        dyn.ionInternalGroup = internalGroup;
        rootGroup.add(internalGroup);

        // Boron-Nitride White Ceramic Discharge Channel
        const bnRing = new THREE.Mesh(
          new THREE.CylinderGeometry(1.42, 1.42, 1.8, 24, 1, true),
          makeMetal('#E2E8F0', 0.45, 0.18, true)
        );
        bnRing.rotation.z = Math.PI / 2;
        bnRing.position.x = 0.1;
        freezeTransform(bnRing);
        tagPart(bnRing, 'ion_channel');
        internalGroup.add(bnRing);

        // Central Iron Pole
        const centerPole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.52, 0.52, 2.0, 20),
          makeMetal('#475569', 0.3, 0.88)
        );
        centerPole.rotation.z = Math.PI / 2;
        freezeTransform(centerPole);
        tagPart(centerPole, 'ion_channel');
        internalGroup.add(centerPole);

        // Solenoid Magnetic Confinement Coils: all 6 merged into 1 draw call
        const coilMat = new THREE.MeshStandardMaterial({
          color: '#D97706',
          emissive: '#F59E0B',
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.85,
        });
        dyn.ionCoilMat = coilMat;
        const coilGeos: THREE.BufferGeometry[] = [];
        for (let c = 0; c < 6; c++) {
          const ang = (c / 6) * Math.PI * 2;
          const cg = new THREE.CylinderGeometry(0.2, 0.2, 1.6, 12);
          cg.rotateZ(Math.PI / 2);
          cg.translate(0, Math.cos(ang) * 1.6, Math.sin(ang) * 1.6);
          coilGeos.push(cg);
        }
        const coilsMesh = new THREE.Mesh(mergeAndDisposeParts(coilGeos), coilMat);
        freezeTransform(coilsMesh);
        tagPart(coilsMesh, 'ion_coils');
        rootGroup.add(coilsMesh);

        // Front Discharge Plasma Torus or Gridded Ion Accelerator Screen (culled when viewed from behind)
        const frontGroup = new THREE.Group();
        dyn.ionFrontGroup = frontGroup;
        rootGroup.add(frontGroup);

        const plasmaMat = new THREE.MeshStandardMaterial({
          color: '#60A5FA',
          emissive: '#38BDF8',
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        dyn.ionPlasmaMat = plasmaMat;
        if (s.ionThrusterType === 'hall_het') {
          const plasmaRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.26, 12, 28), plasmaMat);
          plasmaRing.rotation.y = Math.PI / 2;
          plasmaRing.position.x = 0.65;
          freezeTransform(plasmaRing);
          tagPart(plasmaRing, 'ion_plume');
          frontGroup.add(plasmaRing);
        } else {
          const gridGeos: THREE.BufferGeometry[] = [];
          [0.72, 0.92].forEach((gx) => {
            const gg = new THREE.CylinderGeometry(1.36, 1.36, 0.06, 24);
            gg.rotateZ(Math.PI / 2);
            gg.translate(gx, 0, 0);
            gridGeos.push(gg);
          });
          const gridMesh = new THREE.Mesh(mergeAndDisposeParts(gridGeos), plasmaMat);
          freezeTransform(gridMesh);
          tagPart(gridMesh, 'ion_plume');
          frontGroup.add(gridMesh);
        }

        // Hollow Cathode Neutralizer mounted on upper outer rim
        const cathode = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.95, 12),
          makeMetal('#CBD5E1', 0.2, 0.92)
        );
        cathode.rotation.z = -0.95;
        cathode.position.set(1.05, 1.65, 0);
        freezeTransform(cathode);
        tagPart(cathode, 'ion_cathode');
        rootGroup.add(cathode);

        const ionPlumeGeo = new THREE.SphereGeometry(0.08, 6, 5);
        ionPlumeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(3.4, 0, 0), 3.6);
        const ionPlume = new THREE.InstancedMesh(
          ionPlumeGeo,
          new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#60A5FA', emissiveIntensity: 1.1 }),
          56
        );
        ionPlume.boundingSphere = new THREE.Sphere(new THREE.Vector3(3.4, 0, 0), 3.6);
        ionPlume.frustumCulled = true;
        freezeTransform(ionPlume);
        tagPart(ionPlume, 'ion_plume');
        dyn.jetPlumeMesh = ionPlume;
        rootGroup.add(ionPlume);
      } else {
        // FUSION MAGNETIC MIRROR / MHD LORENTZ ACCELERATOR
        const cryoMat = new THREE.MeshStandardMaterial({
          color: '#1E293B',
          emissive: '#06B6D4',
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.88,
          clippingPlanes: [clipPlane],
          side: THREE.DoubleSide,
        });
        dyn.fusionCoilMat = cryoMat;

        const plasmaMat = new THREE.MeshStandardMaterial({
          color: '#F5D0FE',
          emissive: '#C084FC',
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        dyn.fusionPlasmaMat = plasmaMat;

        const mhdInternal = new THREE.Group();
        dyn.mhdInternalGroup = mhdInternal;
        rootGroup.add(mhdInternal);

        if (s.fusionConcept === 'fusion_mirror') {
          // 6 Superconducting Cryo-Coils merged into 1 single draw call
          const coilXs = [-2.2, -1.3, -0.4, 0.4, 1.3, 2.2];
          const ringGeos: THREE.BufferGeometry[] = [];
          coilXs.forEach((cx, idx) => {
            const rad = idx === 0 || idx === 5 ? 1.35 : 1.85;
            const tg = new THREE.TorusGeometry(rad, 0.22, 12, 28);
            tg.rotateY(Math.PI / 2);
            tg.translate(cx, 0, 0);
            ringGeos.push(tg);
          });
          const coilsMesh = new THREE.Mesh(mergeAndDisposeParts(ringGeos), cryoMat);
          freezeTransform(coilsMesh);
          tagPart(coilsMesh, 'fusion_cryo_coils');
          rootGroup.add(coilsMesh);

          const plasmaCore = new THREE.Mesh(
            new THREE.CylinderGeometry(0.65, 0.65, 4.2, 20),
            plasmaMat
          );
          plasmaCore.rotation.z = Math.PI / 2;
          tagPart(plasmaCore, 'fusion_plasma_core');
          dyn.fusionPlasmaMesh = plasmaCore;
          mhdInternal.add(plasmaCore);
        } else {
          // MHD Channel with Top/Bottom Faraday Electrodes & Transverse Saddle Coils
          const duct = new THREE.Mesh(
            new THREE.BoxGeometry(4.4, 1.8, 1.65),
            makeMetal('#1E293B', 0.35, 0.84, true)
          );
          freezeTransform(duct);
          tagPart(duct, 'fusion_cryo_coils');
          rootGroup.add(duct);

          // Top + bottom Faraday electrode rails merged into 1 draw call
          const elecGeos: THREE.BufferGeometry[] = [];
          [-0.78, 0.78].forEach((ey) => {
            const eg = new THREE.BoxGeometry(3.8, 0.16, 1.15);
            eg.translate(0, ey, 0);
            elecGeos.push(eg);
          });
          const elecMesh = new THREE.Mesh(
            mergeAndDisposeParts(elecGeos),
            makeMetal('#F59E0B', 0.22, 0.92)
          );
          freezeTransform(elecMesh);
          tagPart(elecMesh, 'mhd_electrodes');
          mhdInternal.add(elecMesh);

          // 3 Saddle coils merged into 1 draw call
          const saddleGeos: THREE.BufferGeometry[] = [];
          [-1.3, 0, 1.3].forEach((mx) => {
            const sg = new THREE.TorusGeometry(1.45, 0.16, 10, 26);
            sg.translate(mx, 0, 0);
            saddleGeos.push(sg);
          });
          const saddleMesh = new THREE.Mesh(mergeAndDisposeParts(saddleGeos), cryoMat);
          freezeTransform(saddleMesh);
          tagPart(saddleMesh, 'fusion_cryo_coils');
          rootGroup.add(saddleMesh);

          const mhdStream = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.05, 0.95), plasmaMat);
          tagPart(mhdStream, 'fusion_plasma_core');
          dyn.fusionPlasmaMesh = mhdStream;
          mhdInternal.add(mhdStream);
        }

        const magPlumeGeo = new THREE.SphereGeometry(0.09, 6, 5);
        magPlumeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(3.8, 0, 0), 3.4);
        const magPlume = new THREE.InstancedMesh(
          magPlumeGeo,
          new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#E879F9', emissiveIntensity: 1.1 }),
          56
        );
        magPlume.boundingSphere = new THREE.Sphere(new THREE.Vector3(3.8, 0, 0), 3.4);
        magPlume.frustumCulled = true;
        freezeTransform(magPlume);
        tagPart(magPlume, 'jet_plume');
        dyn.jetPlumeMesh = magPlume;
        rootGroup.add(magPlume);
      }

      updateKinematics(0.016);
    };

    const requestRender = () => {
      if (unmounted || !isViewportVisible || document.hidden) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      rafId = requestAnimationFrame(() => {
        dirty = false;
        if (unmounted || !isViewportVisible || document.hidden) {
          busy = false;
          return;
        }
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (camTransitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camPosGoal.x, 7.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camPosGoal.y, 7.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camPosGoal.z, 7.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetGoal.x, 7.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetGoal.y, 7.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetGoal.z, 7.5, dt);
          if (
            camera.position.distanceTo(camPosGoal) < 0.02 &&
            controls.target.distanceTo(camTargetGoal) < 0.02
          ) {
            camTransitioning = false;
          }
        }

        controls.update();
        updateKinematics(dt);
        renderer.render(scene, camera);

        const done = () => {
          busy = false;
          if ((dirty || camTransitioning) && !unmounted && isViewportVisible && !document.hidden) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, done, registerTimer);
        } else {
          done();
        }
      });
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    // Pause WebGL render work when 3D viewport is scrolled offscreen or browser tab is hidden
    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isViewportVisible = entry.isIntersecting;
          if (isViewportVisible && !document.hidden) {
            lastTime = performance.now();
            requestRender();
          }
        },
        { threshold: 0.02 }
      );
      intersectionObserver.observe(container);
    }

    const onVisibilityChange = () => {
      if (!document.hidden && isViewportVisible) {
        lastTime = performance.now();
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Throttled pointer raycasting for mechanical inspection (ignores culled invisible objects)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastRay = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!isViewportVisible || document.hidden) return;
      const now = performance.now();
      if (now - lastRay < 45) return;
      lastRay = now;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(rootGroup.children, true);
      const hitWithPart = hits.find(
        (h) => isHierarchyVisible(h.object) && Boolean(h.object.userData?.partId)
      );
      if (hitWithPart) {
        setHoverTip({
          partId: String(hitWithPart.object.userData.partId),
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

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.round(entry.contentRect.width));
        const h = Math.max(220, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    ctrlRef.current = {
      rebuildAndRender: () => {
        buildScene();
        requestRender();
      },
      syncProps: () => requestRender(),
      setCameraPreset: (preset) => {
        if (preset === 'overview') {
          camPosGoal.set(4.8, 3.2, 8.6);
          camTargetGoal.set(0, 0.1, 0);
        } else if (preset === 'core') {
          camPosGoal.set(0.4, 1.3, 5.4);
          camTargetGoal.set(0, 0.5, 0);
        } else {
          camPosGoal.set(-4.6, 1.6, 5.8);
          camTargetGoal.set(0.5, 0.2, 0);
        }
        camTransitioning = true;
        requestRender();
      },
    };

    buildScene();
    if (!isSoftwareGl) {
      prewarmRendererScene(renderer, scene, camera, isSoftwareGl);
    }
    requestRender();

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      if (scene.environment === envTexture) scene.environment = null;
      if (envTarget) envTarget.dispose();
      disposeObject3DTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
    ctrlRef.current?.setCameraPreset('overview');
  }, [engineId, cylinders, eccentricityMm, syncPoles, srmTopology, jetMode, ionThrusterType, fusionConcept]);

  useEffect(() => {
    ctrlRef.current?.syncProps();
  }, [
    cycleProgress,
    cutawayPct,
    compressionRatio,
    boostBar,
    apexSealLeakagePct,
    hotTempK,
    coldTempK,
    phaseAngleDeg,
    syncFieldCurrentA,
    syncTorqueAngleDeg,
    servoLiveAngleDeg,
    servoTargetDeg,
    servoMicrostepDiv,
    srmPhaseCurrentA,
    jetMach,
    jetCombustorTempK,
    scramRampDeg,
    ionVoltageV,
    ionMagneticMt,
    fusionFieldT,
    fusionBeta,
  ]);

  useEffect(() => {
    if (cameraPresetReq) {
      ctrlRef.current?.setCameraPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  if (webglUnavailable || contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#060913] p-6 text-center text-xs font-mono text-slate-300">
        {contextLost
          ? isEn
            ? 'WebGL context lost. Reloading 3D studio...'
            : 'Mất ngữ cảnh WebGL. Đang khôi phục sân khấu 3D...'
          : isEn
            ? 'WebGL 3D is unavailable in this browser context.'
            : 'Trình duyệt hiện tại không hỗ trợ WebGL 3D.'}
      </div>
    );
  }

  const hoverMeta = hoverTip ? PART_LABELS[hoverTip.partId] : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060913]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {hoverTip && hoverMeta && (
        <div
          className="pointer-events-none absolute z-10 border border-cyan-500/40 bg-[#060913]/95 px-2.5 py-1.5 text-[11px] font-mono text-cyan-200"
          style={{
            left: Math.min(hoverTip.width - 230, Math.max(12, hoverTip.x + 12)),
            top: Math.min(hoverTip.height - 44, Math.max(12, hoverTip.y - 12)),
          }}
        >
          {isEn ? hoverMeta.en : hoverMeta.vi}
        </div>
      )}
    </div>
  );
}
