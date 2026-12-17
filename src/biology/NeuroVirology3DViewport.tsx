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
import type { ChannelBlockerType, VirusCycleMode } from './types';

export type NeuroVirologySceneMode = 'virus' | 'neuron';
export type NeuroVirologyCamPreset = 'overview' | 'closeup' | 'synapse';

interface NeuroVirology3DViewportProps {
  mode: NeuroVirologySceneMode;
  progress: number; // 0..1
  // Virus props
  virusCycleMode: VirusCycleMode;
  uvInduction: boolean;
  antiviralInhibitionPct: number;
  // Neuron props
  myelinated: boolean;
  fired: boolean;
  blocker: ChannelBlockerType;
  currentVoltageMv: number;
  currentGNa: number;
  currentGK: number;
  cameraPresetReq?: { preset: NeuroVirologyCamPreset; nonce: number } | null;
}

interface HoverTip {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const PART_LABELS: Record<string, { vi: string; en: string }> = {
  // Virus parts
  host_membrane: { vi: 'Màng tế bào chủ & Thụ thể bề mặt', en: 'Host Cell Membrane & Surface Receptors' },
  host_chromosome: { vi: 'Nhiễm sắc thể tế bào chủ (Vùng attB)', en: 'Host Chromosome (attB Integration Site)' },
  viral_capsid: { vi: 'Vỏ Capsid Protein / Hạt Virus trưởng thành', en: 'Viral Protein Capsid / Virion Head' },
  viral_sheath: { vi: 'Bao đuôi co rút & Chân bám Phage', en: 'Contractile Tail Sheath & Tail Fibers' },
  viral_genome: { vi: 'Hệ gene Virus (dsDNA / +ssRNA)', en: 'Viral Genome Strand (dsDNA / +ssRNA)' },
  viral_envelope: { vi: 'Màng bọc Lipid & Gai Glycoprotein', en: 'Lipid Envelope & Glycoprotein Spikes' },
  progeny_virions: { vi: 'Các hạt Virus thế hệ con (Progeny Virions)', en: 'Assembled Progeny Virions' },
  // Neuron parts
  axon_membrane: { vi: 'Màng sợi trục Neuron (Axolemma)', en: 'Axonal Plasma Membrane (Axolemma)' },
  myelin_sheath: { vi: 'Bao Myelin (Tế bào Schwann cách điện)', en: 'Myelin Sheath (Schwann Cell Insulation)' },
  node_ranvier: { vi: 'Eo Ranvier (Tập trung mật độ cao kênh Na⁺/K⁺)', en: 'Node of Ranvier (High-Density Ion Channels)' },
  na_channel: { vi: 'Kênh Na⁺ đóng mở theo điện thế (Bị khóa bởi TTX)', en: 'Voltage-Gated Na⁺ Channel (TTX Target)' },
  k_channel: { vi: 'Kênh K⁺ tái cực màng (Bị ức chế bởi TEA)', en: 'Delayed Rectifier K⁺ Channel (TEA Target)' },
  impulse_wave: { vi: 'Sóng Điện thế hoạt động lan truyền', en: 'Propagating Action Potential Wavefront' },
  presynaptic_terminal: { vi: 'Cúc tận cùng Tiền Synapse & Túi chất truyền', en: 'Presynaptic Bouton & Synaptic Vesicles' },
  postsynaptic_dendrite: { vi: 'Màng Hậu Synapse & Thụ thể kênh Ion', en: 'Postsynaptic Spine & Ligand-Gated Receptors' },
  ion_flux: { vi: 'Dòng ion Na⁺ / K⁺ / Chất dẫn truyền thần kinh', en: 'Na⁺ / K⁺ Ion Flux & Neurotransmitters' },
};

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

export function NeuroVirology3DViewport({
  mode,
  progress,
  virusCycleMode,
  uvInduction,
  antiviralInhibitionPct,
  myelinated,
  fired,
  blocker,
  currentVoltageMv,
  currentGNa,
  currentGK,
  cameraPresetReq,
}: NeuroVirology3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const liveRef = useRef({
    mode,
    progress,
    virusCycleMode,
    uvInduction,
    antiviralInhibitionPct,
    myelinated,
    fired,
    blocker,
    currentVoltageMv,
    currentGNa,
    currentGK,
  });
  liveRef.current = {
    mode,
    progress,
    virusCycleMode,
    uvInduction,
    antiviralInhibitionPct,
    myelinated,
    fired,
    blocker,
    currentVoltageMv,
    currentGNa,
    currentGK,
  };

  const ctrlRef = useRef<{
    rebuildAndRender: () => void;
    syncAnimatedProps: () => void;
    setCameraPreset: (preset: NeuroVirologyCamPreset) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.6, 3.0, 10.6],
      target: [0, 0.0, 0],
      minDistance: 2.6,
      maxDistance: 24,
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
    const camPosGoal = new THREE.Vector3(0.6, 3.0, 10.6);
    const camTargetGoal = new THREE.Vector3(0, 0, 0);
    let camTransitioning = false;
    let lastTime = performance.now();

    const registerTimer = (id: number) => timers.push(id);
    const onControlStart = () => {
      camTransitioning = false;
    };
    controls.addEventListener('start', onControlStart);

    // Dynamic animated handles populated on scene rebuild
    const dyn: {
      // Virus handles
      virionHero?: THREE.Group;
      tailSheath?: THREE.Mesh;
      dnaStream?: THREE.Mesh;
      prophageLoop?: THREE.Mesh;
      hostMembraneMat?: THREE.MeshStandardMaterial;
      hostMembraneGroup?: THREE.Group;
      progenyMesh?: THREE.InstancedMesh;
      progenySeeds: Array<{ base: THREE.Vector3; dir: THREE.Vector3; phase: number }>;
      // Neuron handles
      myelinGroups: THREE.Group[];
      waveRing?: THREE.Mesh;
      waveMat?: THREE.MeshStandardMaterial;
      naChannelMats: THREE.MeshStandardMaterial[];
      kChannelMats: THREE.MeshStandardMaterial[];
      naIonMesh?: THREE.InstancedMesh;
      kIonMesh?: THREE.InstancedMesh;
      vesicleMeshes: THREE.Mesh[];
      ntParticleMesh?: THREE.InstancedMesh;
    } = {
      progenySeeds: [],
      myelinGroups: [],
      naChannelMats: [],
      kChannelMats: [],
      vesicleMeshes: [],
    };

    const updateSceneKinematics = () => {
      const s = liveRef.current;
      const p = THREE.MathUtils.clamp(s.progress, 0, 1);

      if (s.mode === 'virus') {
        if (s.virusCycleMode === 'phage_lytic' || s.virusCycleMode === 'phage_lysogenic') {
          const isLysogenic = s.virusCycleMode === 'phage_lysogenic';
          if (dyn.virionHero) {
            // 0..0.18 approach & dock onto receptor at y = 1.65
            const approach = THREE.MathUtils.smoothstep(p, 0, 0.16);
            dyn.virionHero.position.set(0, THREE.MathUtils.lerp(3.2, 1.55, approach), 0);
            // Burst fades empty ghost slightly after lysis
            dyn.virionHero.visible = !( !isLysogenic && p > 0.92 );
          }
          if (dyn.tailSheath) {
            // Contract sheath between 0.18..0.36
            const contract = THREE.MathUtils.smoothstep(p, 0.18, 0.34);
            dyn.tailSheath.scale.y = THREE.MathUtils.lerp(1, 0.56, contract);
            dyn.tailSheath.position.y = THREE.MathUtils.lerp(0.28, 0.12, contract);
          }
          if (dyn.dnaStream) {
            const inject = THREE.MathUtils.smoothstep(p, 0.2, 0.38);
            const dissolve = isLysogenic ? THREE.MathUtils.smoothstep(p, 0.42, 0.6) : THREE.MathUtils.smoothstep(p, 0.5, 0.72);
            dyn.dnaStream.visible = inject > 0.02 && dissolve < 0.98;
            dyn.dnaStream.scale.y = Math.max(0.05, inject * (1 - dissolve * 0.45));
          }
          if (dyn.prophageLoop) {
            if (isLysogenic) {
              const integrated = THREE.MathUtils.smoothstep(p, 0.25, 0.48);
              const excised = s.uvInduction ? THREE.MathUtils.smoothstep(p, 0.78, 0.92) : 0;
              dyn.prophageLoop.visible = integrated > 0.04;
              dyn.prophageLoop.scale.setScalar(THREE.MathUtils.lerp(0.4, 1.0, integrated) * (1 + excised * 0.35));
              const pMat = dyn.prophageLoop.material as THREE.MeshStandardMaterial;
              pMat.emissive.set(s.uvInduction && p > 0.76 ? '#F59E0B' : '#10B981');
              pMat.emissiveIntensity = s.uvInduction && p > 0.76 ? 1.15 : 0.45;
            } else {
              dyn.prophageLoop.visible = false;
            }
          }
          if (dyn.hostMembraneGroup && dyn.hostMembraneMat) {
            const isLysing = (!isLysogenic && p > 0.82) || (isLysogenic && s.uvInduction && p > 0.86);
            const lysisFactor = isLysing ? THREE.MathUtils.smoothstep(p, isLysogenic ? 0.86 : 0.82, 1) : 0;
            dyn.hostMembraneMat.opacity = THREE.MathUtils.lerp(0.42, 0.14, lysisFactor);
            dyn.hostMembraneGroup.scale.setScalar(1 + lysisFactor * 0.08);
          }
          if (dyn.progenyMesh) {
            const inhibScale = 1 - Math.min(0.88, s.antiviralInhibitionPct / 100);
            const activeCount = isLysogenic && !s.uvInduction
              ? 0
              : Math.round(dyn.progenySeeds.length * inhibScale);
            const matStart = isLysogenic ? 0.82 : 0.45;
            const releaseStart = isLysogenic ? 0.88 : 0.82;
            const assembleProgress = THREE.MathUtils.smoothstep(p, matStart, releaseStart);
            const burstProgress = THREE.MathUtils.smoothstep(p, releaseStart, 1);

            for (let i = 0; i < dyn.progenySeeds.length; i++) {
              const seed = dyn.progenySeeds[i];
              if (i >= activeCount || assembleProgress < 0.02) {
                _pos.set(0, -99, 0);
                _scale.setScalar(0.001);
              } else {
                const localAppear = THREE.MathUtils.clamp((assembleProgress * activeCount - i * 0.5) / 6, 0, 1);
                _pos.copy(seed.base).addScaledVector(seed.dir, burstProgress * 3.4);
                _scale.setScalar(Math.max(0.01, localAppear * 0.85));
              }
              _quat.setFromEuler(new THREE.Euler(seed.phase + p * 2, seed.phase * 0.7, 0));
              _mat4.compose(_pos, _quat, _scale);
              dyn.progenyMesh.setMatrixAt(i, _mat4);
            }
            dyn.progenyMesh.instanceMatrix.needsUpdate = true;
          }
        } else {
          // Enveloped +ssRNA Virus budding cycle
          if (dyn.virionHero) {
            const dock = THREE.MathUtils.smoothstep(p, 0, 0.22);
            const fuse = THREE.MathUtils.smoothstep(p, 0.22, 0.42);
            dyn.virionHero.position.set(-2.2 + fuse * 0.35, THREE.MathUtils.lerp(3.1, 1.38 - fuse * 0.3, dock), 0);
            dyn.virionHero.scale.setScalar(Math.max(0.01, 1 - fuse * 0.92));
            dyn.virionHero.visible = fuse < 0.95;
          }
          if (dyn.dnaStream) {
            const rnaEnter = THREE.MathUtils.smoothstep(p, 0.2, 0.5);
            dyn.dnaStream.visible = rnaEnter > 0.05 && p < 0.75;
            dyn.dnaStream.scale.setScalar(0.5 + rnaEnter * 0.7);
          }
          if (dyn.progenyMesh) {
            const inhibScale = 1 - Math.min(0.88, s.antiviralInhibitionPct / 100);
            const activeCount = Math.round(dyn.progenySeeds.length * inhibScale);
            const budAppear = THREE.MathUtils.smoothstep(p, 0.55, 0.82);
            const budExit = THREE.MathUtils.smoothstep(p, 0.78, 1);

            for (let i = 0; i < dyn.progenySeeds.length; i++) {
              const seed = dyn.progenySeeds[i];
              if (i >= activeCount || budAppear < 0.02) {
                _pos.set(0, -99, 0);
                _scale.setScalar(0.001);
              } else {
                _pos.copy(seed.base).addScaledVector(seed.dir, budExit * 2.5);
                _scale.setScalar(budAppear * 0.95);
              }
              _quat.identity();
              _mat4.compose(_pos, _quat, _scale);
              dyn.progenyMesh.setMatrixAt(i, _mat4);
            }
            dyn.progenyMesh.instanceMatrix.needsUpdate = true;
          }
        }
      } else {
        // NEURON ACTION POTENTIAL PROPAGATION
        dyn.myelinGroups.forEach((grp) => {
          grp.visible = s.myelinated;
        });

        const axonStart = -4.6;
        const axonEnd = 2.4;
        const isTtx = s.blocker === 'ttx';
        const waveX = s.fired
          ? THREE.MathUtils.lerp(axonStart, axonEnd, THREE.MathUtils.clamp(p / 0.78, 0, 1))
          : THREE.MathUtils.lerp(axonStart, axonStart + 0.9, Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5));

        if (dyn.waveRing && dyn.waveMat) {
          dyn.waveRing.position.x = waveX;
          const intensity = s.fired ? (isTtx ? 0.15 : 1.0) : 0.25;
          // Saltatory boost glow at Nodes of Ranvier (-2.3 and +0.1)
          const nearNode =
            Math.abs(waveX - -2.3) < 0.55 || Math.abs(waveX - 0.1) < 0.55 || Math.abs(waveX - 2.3) < 0.55;
          const pulseScale = s.fired ? (nearNode || !s.myelinated ? 1.24 : 0.95) : 0.78;
          dyn.waveRing.scale.set(1, pulseScale, pulseScale);

          if (isTtx || !s.fired) {
            dyn.waveMat.color.set('#F59E0B');
            dyn.waveMat.emissive.set('#F59E0B');
            dyn.waveMat.emissiveIntensity = 0.35 * intensity;
          } else if (s.currentVoltageMv > 0) {
            dyn.waveMat.color.set('#22D3EE');
            dyn.waveMat.emissive.set('#06B6D4');
            dyn.waveMat.emissiveIntensity = 1.45;
          } else if (s.currentVoltageMv < -70.5) {
            dyn.waveMat.color.set('#A78BFA');
            dyn.waveMat.emissive.set('#7C3AED');
            dyn.waveMat.emissiveIntensity = 0.85;
          } else {
            dyn.waveMat.color.set('#10B981');
            dyn.waveMat.emissive.set('#10B981');
            dyn.waveMat.emissiveIntensity = 0.95;
          }
        }

        // Channel gating colors respond to live conductance
        const naGlow = isTtx ? 0.05 : THREE.MathUtils.clamp(s.currentGNa / 28, 0.08, 1.3);
        const kGlow = s.blocker === 'tea' ? 0.05 : THREE.MathUtils.clamp(s.currentGK / 18, 0.08, 1.25);
        dyn.naChannelMats.forEach((m) => {
          m.emissive.set(isTtx ? '#EF4444' : '#06B6D4');
          m.emissiveIntensity = isTtx ? 0.5 : naGlow;
        });
        dyn.kChannelMats.forEach((m) => {
          m.emissive.set(s.blocker === 'tea' ? '#EF4444' : '#F59E0B');
          m.emissiveIntensity = s.blocker === 'tea' ? 0.5 : kGlow;
        });

        // Na+ influx particles around active wavefront
        if (dyn.naIonMesh) {
          const count = dyn.naIonMesh.count;
          const active = s.fired && !isTtx && p > 0.06 && p < 0.84;
          for (let i = 0; i < count; i++) {
            if (!active) {
              _pos.set(0, -99, 0);
              _scale.setScalar(0.001);
            } else {
              const ang = (i / count) * Math.PI * 2 + p * 4;
              const phase = ((p * 8 + i * 0.23) % 1);
              const r = THREE.MathUtils.lerp(1.45, 0.35, phase);
              _pos.set(waveX + ((i % 3) - 1) * 0.22, Math.sin(ang) * r, Math.cos(ang) * r);
              _scale.setScalar(0.9 - phase * 0.3);
            }
            _quat.identity();
            _mat4.compose(_pos, _quat, _scale);
            dyn.naIonMesh.setMatrixAt(i, _mat4);
          }
          dyn.naIonMesh.instanceMatrix.needsUpdate = true;
        }

        // K+ efflux particles trailing slightly behind wavefront
        if (dyn.kIonMesh) {
          const count = dyn.kIonMesh.count;
          const active = s.fired && s.blocker !== 'tea' && p > 0.14 && p < 0.88;
          for (let i = 0; i < count; i++) {
            if (!active) {
              _pos.set(0, -99, 0);
              _scale.setScalar(0.001);
            } else {
              const ang = (i / count) * Math.PI * 2 - p * 3.5;
              const phase = ((p * 7 + i * 0.31) % 1);
              const r = THREE.MathUtils.lerp(0.38, 1.55, phase);
              _pos.set(waveX - 0.55 + ((i % 3) - 1) * 0.2, Math.sin(ang) * r, Math.cos(ang) * r);
              _scale.setScalar(0.85);
            }
            _quat.identity();
            _mat4.compose(_pos, _quat, _scale);
            dyn.kIonMesh.setMatrixAt(i, _mat4);
          }
          dyn.kIonMesh.instanceMatrix.needsUpdate = true;
        }

        // Synaptic vesicles dock & release neurotransmitters at presynaptic terminal when impulse arrives (p > 0.68)
        const exo = s.fired ? THREE.MathUtils.smoothstep(p, 0.68, 0.96) : 0;
        dyn.vesicleMeshes.forEach((v, idx) => {
          const baseX = 2.45 + (idx % 2) * 0.28;
          const baseY = -0.35 + idx * 0.24;
          const baseZ = ((idx % 3) - 1) * 0.24;
          v.position.set(
            THREE.MathUtils.lerp(baseX, 3.22, exo),
            THREE.MathUtils.lerp(baseY, baseY * 0.55, exo),
            THREE.MathUtils.lerp(baseZ, baseZ * 0.6, exo)
          );
          v.scale.setScalar(1 - exo * 0.35);
        });

        if (dyn.ntParticleMesh) {
          const count = dyn.ntParticleMesh.count;
          const release = s.fired ? THREE.MathUtils.smoothstep(p, 0.74, 1.0) : 0;
          for (let i = 0; i < count; i++) {
            if (release < 0.04) {
              _pos.set(0, -99, 0);
              _scale.setScalar(0.001);
            } else {
              const row = (i % 6) - 2.5;
              const col = Math.floor(i / 6) - 1.5;
              const xTravel = THREE.MathUtils.lerp(3.25, 4.18, Math.min(1, release * 1.15 - (i % 4) * 0.08));
              _pos.set(xTravel, row * 0.19, col * 0.21);
              _scale.setScalar(0.85);
            }
            _quat.identity();
            _mat4.compose(_pos, _quat, _scale);
            dyn.ntParticleMesh.setMatrixAt(i, _mat4);
          }
          dyn.ntParticleMesh.instanceMatrix.needsUpdate = true;
        }
      }
    };

    const buildScene = () => {
      disposeObjectTree(rootGroup);
      rootGroup.clear();
      dyn.progenySeeds = [];
      dyn.myelinGroups = [];
      dyn.naChannelMats = [];
      dyn.kChannelMats = [];
      dyn.vesicleMeshes = [];
      dyn.virionHero = undefined;
      dyn.tailSheath = undefined;
      dyn.dnaStream = undefined;
      dyn.prophageLoop = undefined;
      dyn.hostMembraneMat = undefined;
      dyn.hostMembraneGroup = undefined;
      dyn.progenyMesh = undefined;
      dyn.waveRing = undefined;
      dyn.waveMat = undefined;
      dyn.naIonMesh = undefined;
      dyn.kIonMesh = undefined;
      dyn.ntParticleMesh = undefined;

      const s = liveRef.current;

      if (s.mode === 'virus') {
        // Host membrane dome cutaway + receptor posts + cytoplasm chromosome
        const hostGroup = new THREE.Group();
        const membraneMat = createBioPbrMaterial('lipid_bilayer', {
          color: s.virusCycleMode === 'enveloped_ssrna' ? '#0F766E' : '#1E3A8A',
          transparent: true,
          opacity: 0.42,
          roughness: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
          isSoftwareGl,
        });
        dyn.hostMembraneMat = membraneMat;
        dyn.hostMembraneGroup = hostGroup;

        const hostShell = new THREE.Mesh(
          new THREE.SphereGeometry(3.4, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.56),
          membraneMat
        );
        hostShell.position.y = -1.75;
        hostShell.renderOrder = 2;
        hostGroup.add(hostShell);

        // Cytoplasm floor disc
        const cytoFloor = new THREE.Mesh(
          new THREE.CircleGeometry(3.32, 48),
          createBioPbrMaterial('capsule_gel', {
            color: '#0B172A',
            roughness: 0.72,
            isSoftwareGl,
          })
        );
        cytoFloor.rotation.x = -Math.PI / 2;
        cytoFloor.position.y = -1.74;
        cytoFloor.receiveShadow = !isSoftwareGl;
        hostGroup.add(cytoFloor);

        // Surface receptors on host dome (OmpC / ACE2)
        const receptorMat = createBioPbrMaterial('protein_enzyme', {
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.35,
          isSoftwareGl,
        });
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const rec = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.32, 12), receptorMat);
          const rx = i === 0 ? 0 : Math.cos(ang) * 1.45;
          const rz = i === 0 ? 0 : Math.sin(ang) * 1.45;
          const ry = i === 0 ? 1.66 : 1.32;
          rec.position.set(rx, ry, rz);
          hostGroup.add(rec);
        }
        tagPartHierarchy(hostGroup, 'host_membrane');
        rootGroup.add(hostGroup);

        // Host chromosome / Nucleus inside cytoplasm
        const chromCurvePoints: THREE.Vector3[] = [];
        for (let i = 0; i <= 48; i++) {
          const t = (i / 48) * Math.PI * 2;
          chromCurvePoints.push(
            new THREE.Vector3(
              Math.cos(t) * 1.35 + Math.cos(3 * t) * 0.22,
              -1.15 + Math.sin(4 * t) * 0.14,
              Math.sin(t) * 1.05 + Math.sin(2 * t) * 0.2
            )
          );
        }
        const hostChrom = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chromCurvePoints, true), 72, 0.08, 10, true),
          createBioPbrMaterial('nucleic_acid', {
            color: '#64748B',
            roughness: 0.45,
            isSoftwareGl,
          })
        );
        tagPartHierarchy(hostChrom, 'host_chromosome');
        rootGroup.add(hostChrom);

        if (s.virusCycleMode === 'phage_lytic' || s.virusCycleMode === 'phage_lysogenic') {
          // Composite Phage T4 / Lambda 3D Hero
          const phage = new THREE.Group();
          const headMat = createBioPbrMaterial('protein_enzyme', {
            color: s.virusCycleMode === 'phage_lysogenic' ? '#10B981' : '#38BDF8',
            roughness: 0.25,
            metalness: 0.22,
            isSoftwareGl,
          });
          const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), headMat);
          head.scale.set(0.92, 1.22, 0.92);
          head.position.y = 1.08;
          head.castShadow = !isSoftwareGl;
          tagPartHierarchy(head, 'viral_capsid');
          phage.add(head);

          // Collar
          const collar = new THREE.Mesh(
            new THREE.TorusGeometry(0.18, 0.045, 10, 20),
            createBioPbrMaterial('structural_metal', { color: '#94A3B8', isSoftwareGl })
          );
          collar.rotation.x = Math.PI / 2;
          collar.position.y = 0.56;
          phage.add(collar);

          // Inner core + Contractile tail sheath
          const core = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.72, 12),
            createBioPbrMaterial('structural_metal', { color: '#CBD5E1', isSoftwareGl })
          );
          core.position.y = 0.22;
          phage.add(core);

          const sheath = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.16, 0.62, 16),
            createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', roughness: 0.36, isSoftwareGl })
          );
          sheath.position.y = 0.28;
          tagPartHierarchy(sheath, 'viral_sheath');
          dyn.tailSheath = sheath;
          phage.add(sheath);

          // Baseplate + 6 jointed tail fibers
          const baseplate = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.28, 0.08, 6),
            createBioPbrMaterial('structural_metal', { color: '#E2E8F0', isSoftwareGl })
          );
          baseplate.position.y = -0.14;
          tagPartHierarchy(baseplate, 'viral_sheath');
          phage.add(baseplate);

          const fiberMat = createBioPbrMaterial('structural_metal', { color: '#FBBF24', isSoftwareGl });
          for (let f = 0; f < 6; f++) {
            const ang = (f / 6) * Math.PI * 2;
            const pts = [
              new THREE.Vector3(Math.cos(ang) * 0.2, -0.14, Math.sin(ang) * 0.2),
              new THREE.Vector3(Math.cos(ang) * 0.58, 0.02, Math.sin(ang) * 0.58),
              new THREE.Vector3(Math.cos(ang) * 0.76, -0.36, Math.sin(ang) * 0.76),
            ];
            const leg = new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.024, 8, false),
              fiberMat
            );
            tagPartHierarchy(leg, 'viral_sheath');
            phage.add(leg);
          }

          dyn.virionHero = phage;
          rootGroup.add(phage);

          // Injected DNA helix stream entering cytoplasm
          const dnaPts: THREE.Vector3[] = [];
          for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            dnaPts.push(new THREE.Vector3(Math.sin(t * 14) * 0.08, 1.4 - t * 2.55, Math.cos(t * 14) * 0.08));
          }
          const dnaStream = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dnaPts), 36, 0.04, 8, false),
            createBioPbrMaterial('nucleic_acid', {
              color: '#34D399',
              emissive: '#10B981',
              emissiveIntensity: 0.9,
              isSoftwareGl,
            })
          );
          tagPartHierarchy(dnaStream, 'viral_genome');
          dyn.dnaStream = dnaStream;
          rootGroup.add(dnaStream);

          // Integrated prophage segment on host chromosome
          const proPts = [
            new THREE.Vector3(0.95, -1.15, 0.65),
            new THREE.Vector3(1.28, -0.98, 0.15),
            new THREE.Vector3(1.12, -1.12, -0.45),
          ];
          const proLoop = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(proPts), 24, 0.1, 10, false),
            createBioPbrMaterial('nucleic_acid', {
              color: '#10B981',
              emissive: '#10B981',
              emissiveIntensity: 0.55,
              isSoftwareGl,
            })
          );
          tagPartHierarchy(proLoop, 'viral_genome');
          dyn.prophageLoop = proLoop;
          rootGroup.add(proLoop);

          // Instanced progeny phages
          const progenyGeo = new THREE.OctahedronGeometry(0.22, 0);
          const progenyMat = createBioPbrMaterial('protein_enzyme', {
            color: '#38BDF8',
            emissive: '#0284C7',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          });
          const progenyCount = 28;
          const inst = new THREE.InstancedMesh(progenyGeo, progenyMat, progenyCount);
          inst.frustumCulled = false;
          for (let i = 0; i < progenyCount; i++) {
            const ang = (i / progenyCount) * Math.PI * 2 + i * 0.4;
            const rad = 0.45 + (i % 4) * 0.42;
            const base = new THREE.Vector3(Math.cos(ang) * rad, -0.8 + (i % 3) * 0.45, Math.sin(ang) * rad);
            const dir = base.clone().add(new THREE.Vector3(0, 1.8, 0)).normalize();
            dyn.progenySeeds.push({ base, dir, phase: i * 0.7 });
          }
          tagPartHierarchy(inst, 'progeny_virions');
          dyn.progenyMesh = inst;
          rootGroup.add(inst);
        } else {
          // Enveloped +ssRNA Virion Hero
          const envVirus = new THREE.Group();
          const envShell = new THREE.Mesh(
            new THREE.SphereGeometry(0.76, 28, 20),
            createBioPbrMaterial('lipid_bilayer', {
              color: '#0D9488',
              transparent: true,
              opacity: 0.72,
              isSoftwareGl,
            })
          );
          tagPartHierarchy(envShell, 'viral_envelope');
          envVirus.add(envShell);

          // 14 Trimeric spikes around envelope
          const spikeMat = createBioPbrMaterial('protein_enzyme', {
            color: '#F43F5E',
            emissive: '#E11D48',
            emissiveIntensity: 0.35,
            isSoftwareGl,
          });
          const golden = Math.PI * (3 - Math.sqrt(5));
          for (let i = 0; i < 16; i++) {
            const y = 1 - (i / 15) * 2;
            const radiusAtY = Math.sqrt(1 - y * y);
            const theta = golden * i;
            const dir = new THREE.Vector3(Math.cos(theta) * radiusAtY, y, Math.sin(theta) * radiusAtY);
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 8), spikeMat);
            spike.position.copy(dir).multiplyScalar(0.88);
            spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            tagPartHierarchy(spike, 'viral_envelope');
            envVirus.add(spike);
          }

          dyn.virionHero = envVirus;
          rootGroup.add(envVirus);

          // +ssRNA ribbon entering cytoplasm
          const rnaPts: THREE.Vector3[] = [];
          for (let i = 0; i <= 26; i++) {
            const t = i / 26;
            rnaPts.push(new THREE.Vector3(-1.8 + Math.sin(t * 10) * 0.65, 0.6 - t * 1.9, Math.cos(t * 10) * 0.45));
          }
          const rnaRibbon = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rnaPts), 40, 0.055, 8, false),
            createBioPbrMaterial('nucleic_acid', {
              color: '#F59E0B',
              emissive: '#D97706',
              emissiveIntensity: 0.75,
              isSoftwareGl,
            })
          );
          tagPartHierarchy(rnaRibbon, 'viral_genome');
          dyn.dnaStream = rnaRibbon;
          rootGroup.add(rnaRibbon);

          // Budding enveloped progeny virions
          const progenyGeo = new THREE.IcosahedronGeometry(0.26, 1);
          const progenyMat = createBioPbrMaterial('protein_enzyme', {
            color: '#14B8A6',
            emissive: '#0D9488',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          });
          const count = 22;
          const inst = new THREE.InstancedMesh(progenyGeo, progenyMat, count);
          inst.frustumCulled = false;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2;
            const base = new THREE.Vector3(0.4 + Math.cos(ang) * 1.25, 0.75 + (i % 3) * 0.25, Math.sin(ang) * 1.15);
            const dir = base.clone().add(new THREE.Vector3(0.3, 1.5, 0)).normalize();
            dyn.progenySeeds.push({ base, dir, phase: i });
          }
          tagPartHierarchy(inst, 'progeny_virions');
          dyn.progenyMesh = inst;
          rootGroup.add(inst);
        }
      } else {
        // ============================================================
        // NEURON MYELINATED AXON + NODES OF RANVIER + SYNAPSE 3D SCENE
        // ============================================================
        const axonLength = 7.2;
        const axonCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.44, 0.44, axonLength, 32, 1, false),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#0F766E',
            transparent: true,
            opacity: 0.54,
            roughness: 0.28,
            isSoftwareGl,
          })
        );
        axonCore.rotation.z = Math.PI / 2;
        axonCore.position.set(-1.1, 0, 0);
        tagPartHierarchy(axonCore, 'axon_membrane');
        rootGroup.add(axonCore);

        // Internal axoplasm cytoskeletal filament bundle
        for (let k = -1; k <= 1; k++) {
          const fil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.035, axonLength - 0.3, 10),
            createBioPbrMaterial('structural_metal', { color: '#334155', isSoftwareGl })
          );
          fil.rotation.z = Math.PI / 2;
          fil.position.set(-1.1, k * 0.14, ((k + 1) % 2 - 0.5) * 0.14);
          rootGroup.add(fil);
        }

        // 3 Segmented Myelin Sheaths (Schwann cells) leaving Nodes of Ranvier at x = -2.3 and x = +0.1
        const sheathXs = [-3.5, -1.1, 1.3];
        const sheathMat = createBioPbrMaterial('capsule_gel', {
          color: '#E2E8F0',
          roughness: 0.32,
          transparent: true,
          opacity: 0.78,
          isSoftwareGl,
        });
        const schwannMat = createBioPbrMaterial('protein_enzyme', {
          color: '#38BDF8',
          roughness: 0.4,
          isSoftwareGl,
        });
        sheathXs.forEach((sx) => {
          const grp = new THREE.Group();
          const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 1.78, 28, 1, false), sheathMat);
          sleeve.rotation.z = Math.PI / 2;
          sleeve.castShadow = !isSoftwareGl;
          grp.add(sleeve);

          // Schwann cell nucleus bump
          const nuc = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), schwannMat);
          nuc.scale.set(1.5, 0.65, 0.9);
          nuc.position.set(0, 0.74, 0.1);
          grp.add(nuc);

          grp.position.set(sx, 0, 0);
          tagPartHierarchy(grp, 'myelin_sheath');
          dyn.myelinGroups.push(grp);
          rootGroup.add(grp);
        });

        // Nodes of Ranvier (-2.3 and +0.1) with Na+ & K+ transmembrane channels
        const nodeXs = [-2.3, 0.1];
        nodeXs.forEach((nx) => {
          const nodeRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.47, 0.04, 10, 28),
            createBioPbrMaterial('protein_enzyme', { color: '#10B981', isSoftwareGl })
          );
          nodeRing.rotation.y = Math.PI / 2;
          nodeRing.position.set(nx, 0, 0);
          tagPartHierarchy(nodeRing, 'node_ranvier');
          rootGroup.add(nodeRing);

          // 4 Na+ channels (top/bottom) + 4 K+ channels (front/back)
          for (let c = 0; c < 4; c++) {
            const ang = (c / 4) * Math.PI * 2;
            const isNa = c % 2 === 0;
            const chMat = createBioPbrMaterial('protein_enzyme', {
              color: isNa ? '#06B6D4' : '#F59E0B',
              emissive: isNa ? '#06B6D4' : '#F59E0B',
              emissiveIntensity: 0.25,
              isSoftwareGl,
            });
            if (isNa) dyn.naChannelMats.push(chMat);
            else dyn.kChannelMats.push(chMat);

            const ch = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.045, 10, 18), chMat);
            ch.position.set(nx + (isNa ? -0.09 : 0.09), Math.cos(ang) * 0.48, Math.sin(ang) * 0.48);
            ch.lookAt(nx + (isNa ? -0.09 : 0.09), Math.cos(ang) * 2, Math.sin(ang) * 2);
            tagPartHierarchy(ch, isNa ? 'na_channel' : 'k_channel');
            rootGroup.add(ch);
          }
        });

        // Traveling Action Potential Wavefront Ring
        const waveMat = createBioPbrMaterial('protein_enzyme', {
          color: '#22D3EE',
          emissive: '#06B6D4',
          emissiveIntensity: 1.2,
          transparent: true,
          opacity: 0.85,
          isSoftwareGl,
        });
        const waveRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.08, 16, 36), waveMat);
        waveRing.rotation.y = Math.PI / 2;
        waveRing.position.set(-4.6, 0, 0);
        tagPartHierarchy(waveRing, 'impulse_wave');
        dyn.waveRing = waveRing;
        dyn.waveMat = waveMat;
        rootGroup.add(waveRing);

        // Na+ & K+ instanced ion fluxes
        const naInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.065, 10, 8),
          createBioPbrMaterial('protein_enzyme', {
            color: '#22D3EE',
            emissive: '#06B6D4',
            emissiveIntensity: 0.8,
            isSoftwareGl,
          }),
          18
        );
        naInst.frustumCulled = false;
        tagPartHierarchy(naInst, 'ion_flux');
        dyn.naIonMesh = naInst;
        rootGroup.add(naInst);

        const kInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.065, 10, 8),
          createBioPbrMaterial('protein_enzyme', {
            color: '#FBBF24',
            emissive: '#F59E0B',
            emissiveIntensity: 0.8,
            isSoftwareGl,
          }),
          18
        );
        kInst.frustumCulled = false;
        tagPartHierarchy(kInst, 'ion_flux');
        dyn.kIonMesh = kInst;
        rootGroup.add(kInst);

        // Presynaptic Terminal Bouton (x = 2.5 .. 3.45)
        const preGroup = new THREE.Group();
        const bouton = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 28, 22),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#0D9488',
            transparent: true,
            opacity: 0.45,
            isSoftwareGl,
          })
        );
        bouton.scale.set(1.1, 1.05, 1.05);
        bouton.position.set(2.75, 0, 0);
        preGroup.add(bouton);

        const vesMat = createBioPbrMaterial('capsule_gel', {
          color: '#34D399',
          emissive: '#10B981',
          emissiveIntensity: 0.45,
          isSoftwareGl,
        });
        for (let v = 0; v < 5; v++) {
          const ves = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), vesMat);
          dyn.vesicleMeshes.push(ves);
          preGroup.add(ves);
        }
        tagPartHierarchy(preGroup, 'presynaptic_terminal');
        rootGroup.add(preGroup);

        // Neurotransmitter cleft particles
        const ntInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.048, 8, 8),
          createBioPbrMaterial('protein_enzyme', {
            color: '#A78BFA',
            emissive: '#8B5CF6',
            emissiveIntensity: 0.9,
            isSoftwareGl,
          }),
          24
        );
        ntInst.frustumCulled = false;
        tagPartHierarchy(ntInst, 'ion_flux');
        dyn.ntParticleMesh = ntInst;
        rootGroup.add(ntInst);

        // Postsynaptic Dendritic Spine + Receptors (x = 4.25 .. 5.5)
        const postGroup = new THREE.Group();
        const dendrite = new THREE.Mesh(
          new THREE.CylinderGeometry(0.75, 0.52, 1.45, 28),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#4F46E5',
            transparent: true,
            opacity: 0.65,
            isSoftwareGl,
          })
        );
        dendrite.rotation.z = Math.PI / 2;
        dendrite.position.set(4.85, 0, 0);
        postGroup.add(dendrite);

        const postRecMat = createBioPbrMaterial('protein_enzyme', {
          color: '#A78BFA',
          emissive: '#7C3AED',
          emissiveIntensity: 0.4,
          isSoftwareGl,
        });
        for (let r = -2; r <= 2; r++) {
          const rec = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.24, 10), postRecMat);
          rec.rotation.z = Math.PI / 2;
          rec.position.set(4.12, r * 0.24, (r % 2) * 0.16);
          postGroup.add(rec);
        }
        tagPartHierarchy(postGroup, 'postsynaptic_dendrite');
        rootGroup.add(postGroup);
      }

      updateSceneKinematics();
    };

    const requestRender = () => {
      if (unmounted) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      rafId = requestAnimationFrame(() => {
        dirty = false;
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
        updateSceneKinematics();
        renderer.render(scene, camera);

        const done = () => {
          busy = false;
          if ((dirty || camTransitioning) && !unmounted) {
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

    // Throttled pointer raycasting for anatomical hover inspection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastRaycastAt = 0;

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastAt < 45) return;
      lastRaycastAt = now;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(rootGroup.children, true);
      const hitWithPart = hits.find((h) => Boolean(h.object.userData?.partId));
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
      syncAnimatedProps: () => {
        requestRender();
      },
      setCameraPreset: (preset) => {
        if (liveRef.current.mode === 'virus') {
          if (preset === 'overview') {
            camPosGoal.set(0.6, 3.0, 10.2);
            camTargetGoal.set(0, 0.1, 0);
          } else if (preset === 'closeup') {
            camPosGoal.set(0.2, 1.5, 4.8);
            camTargetGoal.set(0, 0.4, 0);
          } else {
            camPosGoal.set(0.4, 0.4, 5.4);
            camTargetGoal.set(0, -1.0, 0);
          }
        } else {
          if (preset === 'overview') {
            camPosGoal.set(0.1, 2.4, 10.4);
            camTargetGoal.set(0.1, 0, 0);
          } else if (preset === 'closeup') {
            camPosGoal.set(-1.1, 1.1, 4.4);
            camTargetGoal.set(-1.1, 0, 0);
          } else {
            camPosGoal.set(3.6, 1.2, 4.2);
            camTargetGoal.set(3.75, 0, 0);
          }
        }
        camTransitioning = true;
        requestRender();
      },
    };

    buildScene();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => clearTimeout(id));
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposeObjectTree(rootGroup);
      stage.dispose();
    };
  }, []);

  // Rebuild geometry only when structural mode changes
  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
    ctrlRef.current?.setCameraPreset('overview');
  }, [mode, virusCycleMode]);

  // Fast prop sync without geometry teardown
  useEffect(() => {
    ctrlRef.current?.syncAnimatedProps();
  }, [
    progress,
    uvInduction,
    antiviralInhibitionPct,
    myelinated,
    fired,
    blocker,
    currentVoltageMv,
    currentGNa,
    currentGK,
  ]);

  useEffect(() => {
    if (cameraPresetReq) {
      ctrlRef.current?.setCameraPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  if (webglUnavailable || contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#040814] p-6 text-center text-xs font-mono text-slate-300">
        {contextLost
          ? isEn
            ? 'WebGL context lost. Reloading 3D viewport...'
            : 'Mất ngữ cảnh WebGL. Đang khôi phục khung cảnh 3D...'
          : isEn
            ? '3D WebGL viewport unavailable in this browser context.'
            : 'Trình duyệt hiện tại không hỗ trợ WebGL 3D.'}
      </div>
    );
  }

  const hoverMeta = hoverTip ? PART_LABELS[hoverTip.partId] : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#040814]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {hoverTip && hoverMeta && (
        <div
          className="pointer-events-none absolute z-10 border border-emerald-500/40 bg-[#040814]/95 px-2.5 py-1.5 text-[11px] font-mono text-emerald-200"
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
