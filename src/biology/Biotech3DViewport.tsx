import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import { createProteinSurfaceBumpMap } from './bioProceduralTextures';
import {
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import type { CrisprRepairMode, PamTargetSite } from './types';

export type BiotechCameraPreset = 'overview' | 'cut_site' | 'top_down' | 'reset';

interface Biotech3DViewportProps {
  mode: 'crispr' | 'pcr';
  sequence5to3: string;
  progress: number; // 0..1
  pamSite?: PamTargetSite | null;
  gRNA20?: string;
  mismatchCount?: number;
  repairMode?: CrisprRepairMode;
  forwardPrimer?: string;
  reversePrimer?: string;
  ampliconStartBp?: number;
  ampliconEndBp?: number;
  annealingEfficiencyPct?: number;
  cameraPresetReq?: { preset: BiotechCameraPreset; nonce: number } | null;
}

interface HoverTip {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const BASE_COLORS: Record<string, string> = {
  A: '#10B981',
  T: '#FB7185',
  U: '#FB7185',
  G: '#F59E0B',
  C: '#22D3EE',
};

const COMPLEMENT_MAP: Record<string, string> = {
  A: 'T',
  T: 'A',
  U: 'A',
  G: 'C',
  C: 'G',
};

const PART_LABELS: Record<string, { vi: string; en: string }> = {
  dsdna_target: { vi: 'Mạch kép DNA mục tiêu (dsDNA)', en: 'Target dsDNA Duplex' },
  pam_ngg: { vi: 'Vị trí PAM 5’-NGG-3’', en: "PAM Motif 5'-NGG-3'" },
  cas9_rec: { vi: 'Thùy nhận diện Cas9 (REC Lobe)', en: 'Cas9 Recognition Lobe (REC)' },
  cas9_nuc: { vi: 'Thùy Nuclease Cas9 (HNH & RuvC)', en: 'Cas9 Nuclease Lobe (HNH & RuvC)' },
  cas9_pi: { vi: 'Miền tương tác PAM (PI Domain)', en: 'PAM-Interacting (PI) Domain' },
  sgrna_guide: { vi: 'RNA dẫn đường (sgRNA 20-nt + khung)', en: 'Guide RNA (20-nt sgRNA + Scaffold)' },
  dsb_spark: { vi: 'Điểm cắt đứt mạch kép (DSB)', en: 'Double-Strand Break (DSB) Cleavage Site' },
  hdr_donor: { vi: 'Đoạn khuôn sửa chữa HDR Donor', en: 'HDR Repair Donor Template' },
  sense_strand: { vi: 'Mạch DNA khuôn 5’→3’ (Sense)', en: "Template DNA Strand 5'→3'" },
  antisense_strand: { vi: 'Mạch DNA bổ sung 3’→5’', en: "Complementary Strand 3'→5'" },
  fwd_primer: { vi: 'Mồi xuôi (Forward Primer 5’→3’)', en: "Forward Primer (5'→3')" },
  rev_primer: { vi: 'Mồi ngược (Reverse Primer 5’→3’)', en: "Reverse Primer (5'→3')" },
  taq_polymerase: { vi: 'Enzyme Taq DNA Polymerase', en: 'Taq DNA Polymerase' },
  nascent_amplicon: { vi: 'Mạch DNA tổng hợp mới (Amplicon)', en: 'Newly Synthesized Amplicon Strand' },
};

export function Biotech3DViewport({
  mode,
  sequence5to3,
  progress,
  pamSite,
  gRNA20,
  mismatchCount = 0,
  repairMode = 'nhej_del',
  forwardPrimer,
  reversePrimer,
  ampliconStartBp = 0,
  ampliconEndBp = 60,
  annealingEfficiencyPct = 95,
  cameraPresetReq,
}: Biotech3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const liveRef = useRef({
    mode,
    sequence5to3,
    progress,
    pamSite,
    gRNA20,
    mismatchCount,
    repairMode,
    forwardPrimer,
    reversePrimer,
    ampliconStartBp,
    ampliconEndBp,
    annealingEfficiencyPct,
  });
  liveRef.current = {
    mode,
    sequence5to3,
    progress,
    pamSite,
    gRNA20,
    mismatchCount,
    repairMode,
    forwardPrimer,
    reversePrimer,
    ampliconStartBp,
    ampliconEndBp,
    annealingEfficiencyPct,
  };

  const ctrlRef = useRef<{
    rebuildAndRender: () => void;
    syncProgressOnly: () => void;
    setCameraPreset: (preset: BiotechCameraPreset) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.5, 2.5, 9.2],
      target: [0, 0.1, 0],
      minDistance: 2.5,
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
    const anisotropy = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const enzymeBump = createProteinSurfaceBumpMap(anisotropy);
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    const camTargetGoal = new THREE.Vector3(0, 0.1, 0);
    const camPosGoal = new THREE.Vector3(0.5, 2.5, 9.2);
    let camTransitioning = false;
    let lastTime = performance.now();

    const _vA = new THREE.Vector3();
    const _vB = new THREE.Vector3();
    const _mid = new THREE.Vector3();
    const _dir = new THREE.Vector3();
    const _up = new THREE.Vector3(0, 1, 0);
    const _quat = new THREE.Quaternion();

    const registerTimer = (id: number) => timers.push(id);

    const onControlStart = () => {
      camTransitioning = false;
    };
    controls.addEventListener('start', onControlStart);

    // Animated scene refs updated smoothly by progress without rebuilding geometry
    const animRefs: {
      cas9Group?: THREE.Group;
      hnhNuclease?: THREE.Mesh;
      ruvcNuclease?: THREE.Mesh;
      sgRnaRibbon?: THREE.Mesh;
      sparkMesh?: THREE.Mesh;
      donorMesh?: THREE.Mesh;
      dnaLeftHalf?: THREE.Group;
      dnaRightHalf?: THREE.Group;
      pcrTopStrand?: THREE.Group;
      pcrBotStrand?: THREE.Group;
      pcrFwdPrimer?: THREE.Group;
      pcrRevPrimer?: THREE.Group;
      pcrTaqTop?: THREE.Group;
      pcrTaqBot?: THREE.Group;
      pcrNascentTop?: THREE.Mesh;
      pcrNascentBot?: THREE.Mesh;
      pcrHeatHalo?: THREE.Mesh;
      cutLocalX: number;
      pamLocalX: number;
    } = {
      cutLocalX: -0.6,
      pamLocalX: 0.4,
    };

    const addTagged = (partId: string, obj: THREE.Object3D) => {
      tagPartHierarchy(obj, partId);
      return obj;
    };

    const buildCylinderBetween = (
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      radius: number,
      mat: THREE.Material
    ) => {
      _dir.subVectors(p2, p1);
      const len = Math.max(0.02, _dir.length());
      _dir.normalize();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, len, isSoftwareGl ? 6 : 10),
        mat
      );
      _mid.addVectors(p1, p2).multiplyScalar(0.5);
      mesh.position.copy(_mid);
      _quat.setFromUnitVectors(_up, _dir);
      mesh.quaternion.copy(_quat);
      return mesh;
    };

    const buildCrisprScene = () => {
      const { sequence5to3: rawSeq, pamSite: pam, repairMode: repMode } = liveRef.current;
      const seq = (rawSeq || 'ATGGCTAGCAAAGGTGAAGAACTGTTCACCGGCGTTGTGCCGATCCTGGTT').toUpperCase().replace(/U/g, 'T');

      const windowLen = 28;
      const centerBp = pam ? pam.cutIndex : Math.floor(seq.length / 2);
      const startBp = Math.max(0, Math.min(Math.max(0, seq.length - windowLen), centerBp - 12));
      const subSeq = seq.slice(startBp, startBp + windowLen);
      const spacing = 0.36;
      const halfSpan = ((subSeq.length - 1) * spacing) / 2;

      const cutIdxInWin = pam ? Math.max(4, Math.min(subSeq.length - 5, pam.cutIndex - startBp)) : Math.floor(subSeq.length / 2) - 2;
      const pamStartInWin = pam ? pam.pamStartIdx - startBp : cutIdxInWin + 3;
      const spacerStartInWin = pam ? pam.spacerStartIdx - startBp : Math.max(0, cutIdxInWin - 17);

      animRefs.cutLocalX = cutIdxInWin * spacing - halfSpan;
      animRefs.pamLocalX = (pamStartInWin + 1) * spacing - halfSpan;

      const dnaLeftHalf = new THREE.Group();
      const dnaRightHalf = new THREE.Group();
      rootGroup.add(dnaLeftHalf, dnaRightHalf);
      animRefs.dnaLeftHalf = dnaLeftHalf;
      animRefs.dnaRightHalf = dnaRightHalf;

      const backboneMat = createBioPbrMaterial('nucleic_acid', {
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.25,
        isSoftwareGl,
      });

      const pamMat = createBioPbrMaterial('nucleic_acid', {
        color: '#FBBF24',
        emissive: '#F59E0B',
        emissiveIntensity: 0.65,
        isSoftwareGl,
      });

      const leftPtsTop: THREE.Vector3[] = [];
      const leftPtsBot: THREE.Vector3[] = [];
      const rightPtsTop: THREE.Vector3[] = [];
      const rightPtsBot: THREE.Vector3[] = [];

      for (let i = 0; i < subSeq.length; i++) {
        const base = subSeq[i] || 'A';
        const comp = COMPLEMENT_MAP[base] ?? 'T';
        const x = i * spacing - halfSpan;
        const theta = i * 0.48;
        const r = 0.68;
        const topPos = new THREE.Vector3(x, Math.sin(theta) * r, Math.cos(theta) * r);
        const botPos = new THREE.Vector3(x, -Math.sin(theta) * r, -Math.cos(theta) * r);

        const isRightHalf = i >= cutIdxInWin;
        const host = isRightHalf ? dnaRightHalf : dnaLeftHalf;
        if (isRightHalf) {
          rightPtsTop.push(topPos);
          rightPtsBot.push(botPos);
        } else {
          leftPtsTop.push(topPos);
          leftPtsBot.push(botPos);
        }

        const isPam = i >= pamStartInWin && i < pamStartInWin + 3;
        const isSpacer = i >= spacerStartInWin && i < spacerStartInWin + 20;

        const topMat = isPam
          ? pamMat
          : createBioPbrMaterial('nucleic_acid', {
              color: BASE_COLORS[base] ?? '#10B981',
              emissive: isSpacer ? BASE_COLORS[base] ?? '#10B981' : '#000000',
              emissiveIntensity: isSpacer ? 0.35 : 0.08,
              isSoftwareGl,
            });

        const botMat = isPam
          ? pamMat
          : createBioPbrMaterial('nucleic_acid', {
              color: BASE_COLORS[comp] ?? '#22D3EE',
              emissive: isSpacer ? BASE_COLORS[comp] ?? '#22D3EE' : '#000000',
              emissiveIntensity: isSpacer ? 0.25 : 0.06,
              isSoftwareGl,
            });

        _mid.addVectors(topPos, botPos).multiplyScalar(0.5);
        const segTop = buildCylinderBetween(topPos, _mid, isPam ? 0.075 : 0.055, topMat);
        const segBot = buildCylinderBetween(botPos, _mid, isPam ? 0.075 : 0.055, botMat);

        const sphereGeo = new THREE.SphereGeometry(isPam ? 0.115 : 0.09, isSoftwareGl ? 8 : 12, 10);
        const ntTop = new THREE.Mesh(sphereGeo, topMat);
        ntTop.position.copy(topPos);
        const ntBot = new THREE.Mesh(sphereGeo, botMat);
        ntBot.position.copy(botPos);

        addTagged(isPam ? 'pam_ngg' : 'dsdna_target', segTop);
        addTagged(isPam ? 'pam_ngg' : 'dsdna_target', segBot);
        addTagged(isPam ? 'pam_ngg' : 'dsdna_target', ntTop);
        addTagged(isPam ? 'pam_ngg' : 'dsdna_target', ntBot);
        host.add(segTop, segBot, ntTop, ntBot);
      }

      const addBackboneTube = (pts: THREE.Vector3[], host: THREE.Group) => {
        if (pts.length < 2) return;
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, pts.length * 3, 0.065, isSoftwareGl ? 6 : 10, false),
          backboneMat
        );
        addTagged('dsdna_target', tube);
        host.add(tube);
      };
      addBackboneTube(leftPtsTop, dnaLeftHalf);
      addBackboneTube(leftPtsBot, dnaLeftHalf);
      addBackboneTube(rightPtsTop, dnaRightHalf);
      addBackboneTube(rightPtsBot, dnaRightHalf);

      // Composite Cas9 Ribonucleoprotein Complex
      const cas9Group = new THREE.Group();
      rootGroup.add(cas9Group);
      animRefs.cas9Group = cas9Group;

      const recMat = createBioPbrMaterial('protein_enzyme', {
        color: '#1E3A5F',
        emissive: '#0EA5E9',
        emissiveIntensity: 0.14,
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        transparent: true,
        opacity: 0.82,
        isSoftwareGl,
      });

      const nucMat = createBioPbrMaterial('protein_enzyme', {
        color: '#14532D',
        emissive: '#10B981',
        emissiveIntensity: 0.16,
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        transparent: true,
        opacity: 0.84,
        isSoftwareGl,
      });

      const piMat = createBioPbrMaterial('protein_enzyme', {
        color: '#78350F',
        emissive: '#F59E0B',
        emissiveIntensity: 0.25,
        isSoftwareGl,
      });

      const recLobe = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 18), recMat);
      recLobe.scale.set(1.25, 0.92, 0.95);
      recLobe.position.set(-0.65, 0.65, 0);
      addTagged('cas9_rec', recLobe);

      const nucLobe = new THREE.Mesh(new THREE.SphereGeometry(1.05, 22, 18), nucMat);
      nucLobe.scale.set(1.15, 0.85, 0.98);
      nucLobe.position.set(-0.55, -0.7, 0.1);
      addTagged('cas9_nuc', nucLobe);

      const piDomain = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 1.25), piMat);
      piDomain.position.set(0.95, -0.05, 0);
      addTagged('cas9_pi', piDomain);

      // Active nuclease scissors domains (HNH + RuvC)
      const scissorMat = createBioPbrMaterial('protein_enzyme', {
        color: '#34D399',
        emissive: '#10B981',
        emissiveIntensity: 0.45,
        isSoftwareGl,
      });
      const hnh = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 14), scissorMat);
      hnh.rotation.z = Math.PI;
      hnh.position.set(-0.15, 0.85, 0.2);
      addTagged('cas9_nuc', hnh);
      animRefs.hnhNuclease = hnh;

      const ruvc = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 14), scissorMat);
      ruvc.position.set(-0.15, -0.85, -0.2);
      addTagged('cas9_nuc', ruvc);
      animRefs.ruvcNuclease = ruvc;

      // Glowing sgRNA 20-nt spacer + tracrRNA stem loop inside Cas9
      const rnaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.1, 0.18, 0.25),
        new THREE.Vector3(-1.1, 0.22, 0.22),
        new THREE.Vector3(-0.2, 0.22, 0.18),
        new THREE.Vector3(0.45, 0.85, 0.25),
        new THREE.Vector3(0.85, 1.65, 0.15),
        new THREE.Vector3(0.35, 1.95, -0.1),
      ]);
      const sgRnaMat = createBioPbrMaterial('nucleic_acid', {
        color: '#A78BFA',
        emissive: '#8B5CF6',
        emissiveIntensity: 0.6,
        isSoftwareGl,
      });
      const sgRnaRibbon = new THREE.Mesh(
        new THREE.TubeGeometry(rnaCurve, 36, 0.085, 10, false),
        sgRnaMat
      );
      addTagged('sgrna_guide', sgRnaRibbon);
      animRefs.sgRnaRibbon = sgRnaRibbon;

      cas9Group.add(recLobe, nucLobe, piDomain, hnh, ruvc, sgRnaRibbon);

      // DSB cleavage spark halo
      const sparkMat = new THREE.MeshStandardMaterial({
        color: '#FBBF24',
        emissive: '#F59E0B',
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0,
      });
      const sparkMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 1), sparkMat);
      sparkMesh.position.set(animRefs.cutLocalX, 0, 0);
      addTagged('dsb_spark', sparkMesh);
      rootGroup.add(sparkMesh);
      animRefs.sparkMesh = sparkMesh;

      // HDR donor insert visual block (shown during repair phase if HDR mode)
      const donorMat = createBioPbrMaterial('nucleic_acid', {
        color: '#22D3EE',
        emissive: '#06B6D4',
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: repMode === 'hdr_knockin' ? 0.9 : 0,
        isSoftwareGl,
      });
      const donorMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 16), donorMat);
      donorMesh.rotation.z = Math.PI / 2;
      donorMesh.position.set(animRefs.cutLocalX, 1.4, 0);
      addTagged('hdr_donor', donorMesh);
      rootGroup.add(donorMesh);
      animRefs.donorMesh = donorMesh;
    };

    const buildPcrScene = () => {
      const { sequence5to3: rawSeq, ampliconStartBp, ampliconEndBp } = liveRef.current;
      const seq = (rawSeq || 'ATGGCTAGCAAAGGTGAAGAACTGTTCACCGGCGTTGTGCCGATCCTGGTT').toUpperCase().replace(/U/g, 'T');
      const winStart = Math.max(0, ampliconStartBp);
      const winLen = Math.min(34, Math.max(18, ampliconEndBp - winStart || 28));
      const subSeq = seq.slice(winStart, winStart + winLen).padEnd(20, 'A');
      const spacing = 0.29;
      const halfSpan = ((subSeq.length - 1) * spacing) / 2;

      const pcrTopStrand = new THREE.Group();
      const pcrBotStrand = new THREE.Group();
      rootGroup.add(pcrTopStrand, pcrBotStrand);
      animRefs.pcrTopStrand = pcrTopStrand;
      animRefs.pcrBotStrand = pcrBotStrand;

      const topBackPts: THREE.Vector3[] = [];
      const botBackPts: THREE.Vector3[] = [];

      for (let i = 0; i < subSeq.length; i++) {
        const b = subSeq[i];
        const comp = COMPLEMENT_MAP[b] ?? 'T';
        const x = i * spacing - halfSpan;
        const pTop = new THREE.Vector3(x, 0.42, Math.sin(i * 0.22) * 0.22);
        const pBot = new THREE.Vector3(x, -0.42, -Math.sin(i * 0.22) * 0.22);
        topBackPts.push(pTop);
        botBackPts.push(pBot);

        const topTooth = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8),
          createBioPbrMaterial('nucleic_acid', { color: BASE_COLORS[b] ?? '#10B981', isSoftwareGl })
        );
        topTooth.position.set(x, pTop.y - 0.18, pTop.z);
        addTagged('sense_strand', topTooth);
        pcrTopStrand.add(topTooth);

        const botTooth = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8),
          createBioPbrMaterial('nucleic_acid', { color: BASE_COLORS[comp] ?? '#22D3EE', isSoftwareGl })
        );
        botTooth.position.set(x, pBot.y + 0.18, pBot.z);
        addTagged('antisense_strand', botTooth);
        pcrBotStrand.add(botTooth);
      }

      const topTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topBackPts), subSeq.length * 2, 0.075, 10, false),
        createBioPbrMaterial('nucleic_acid', { color: '#38BDF8', isSoftwareGl })
      );
      addTagged('sense_strand', topTube);
      pcrTopStrand.add(topTube);

      const botTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(botBackPts), subSeq.length * 2, 0.075, 10, false),
        createBioPbrMaterial('nucleic_acid', { color: '#F472B6', isSoftwareGl })
      );
      addTagged('antisense_strand', botTube);
      pcrBotStrand.add(botTube);

      // Forward & Reverse Primers
      const primerLenWorld = Math.min(2.0, subSeq.length * spacing * 0.25);
      const fwdGroup = new THREE.Group();
      const fwdBar = new THREE.Mesh(
        new THREE.BoxGeometry(primerLenWorld, 0.18, 0.24),
        createBioPbrMaterial('nucleic_acid', {
          color: '#22D3EE',
          emissive: '#06B6D4',
          emissiveIntensity: 0.55,
          isSoftwareGl,
        })
      );
      addTagged('fwd_primer', fwdBar);
      fwdGroup.add(fwdBar);
      fwdGroup.position.set(-halfSpan + primerLenWorld * 0.5, 1.35, 0.3);
      rootGroup.add(fwdGroup);
      animRefs.pcrFwdPrimer = fwdGroup;

      const revGroup = new THREE.Group();
      const revBar = new THREE.Mesh(
        new THREE.BoxGeometry(primerLenWorld, 0.18, 0.24),
        createBioPbrMaterial('nucleic_acid', {
          color: '#A78BFA',
          emissive: '#8B5CF6',
          emissiveIntensity: 0.55,
          isSoftwareGl,
        })
      );
      addTagged('rev_primer', revBar);
      revGroup.add(revBar);
      revGroup.position.set(halfSpan - primerLenWorld * 0.5, -1.35, -0.3);
      rootGroup.add(revGroup);
      animRefs.pcrRevPrimer = revGroup;

      // Dual Taq DNA Polymerases
      const buildTaqComplex = () => {
        const g = new THREE.Group();
        const bodyMat = createBioPbrMaterial('protein_enzyme', {
          color: '#065F46',
          emissive: '#10B981',
          emissiveIntensity: 0.3,
          bumpMap: enzymeBump,
          bumpScale: 0.025,
          transparent: true,
          opacity: 0.88,
          isSoftwareGl,
        });
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), bodyMat);
        palm.scale.set(1.25, 0.85, 0.95);
        const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 10, 20), bodyMat);
        clamp.rotation.y = Math.PI / 2;
        clamp.position.set(-0.22, 0, 0);
        g.add(palm, clamp);
        addTagged('taq_polymerase', g);
        return g;
      };

      const taqTop = buildTaqComplex();
      const taqBot = buildTaqComplex();
      taqBot.rotation.z = Math.PI;
      rootGroup.add(taqTop, taqBot);
      animRefs.pcrTaqTop = taqTop;
      animRefs.pcrTaqBot = taqBot;

      // Nascent extended amplicon bars (scaled along X during 72°C Extension phase)
      const fullSpan = Math.max(2.0, halfSpan * 2);
      const nascentGeo = new THREE.BoxGeometry(fullSpan, 0.14, 0.18);
      const nascentMat = createBioPbrMaterial('nucleic_acid', {
        color: '#34D399',
        emissive: '#10B981',
        emissiveIntensity: 0.65,
        isSoftwareGl,
      });
      const nTop = new THREE.Mesh(nascentGeo, nascentMat);
      const nBot = new THREE.Mesh(nascentGeo, nascentMat);
      addTagged('nascent_amplicon', nTop);
      addTagged('nascent_amplicon', nBot);
      rootGroup.add(nTop, nBot);
      animRefs.pcrNascentTop = nTop;
      animRefs.pcrNascentBot = nBot;

      // Thermal Denaturation Ring Halo
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(halfSpan + 0.9, 0.045, 10, 48),
        new THREE.MeshBasicMaterial({
          color: '#FB7185',
          transparent: true,
          opacity: 0.18,
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -1.65;
      rootGroup.add(halo);
      animRefs.pcrHeatHalo = halo;
    };

    const syncProgressOnly = () => {
      const { mode: curMode, progress: p, mismatchCount: mm, repairMode: repMode, annealingEfficiencyPct: eff } =
        liveRef.current;

      if (curMode === 'crispr') {
        const {
          cas9Group,
          hnhNuclease,
          ruvcNuclease,
          sparkMesh,
          donorMesh,
          dnaLeftHalf,
          dnaRightHalf,
          cutLocalX,
          pamLocalX,
        } = animRefs;

        if (!cas9Group) return;

        const canCleave = mm <= 5;
        if (p < 0.25) {
          // Scanning along dsDNA toward PAM
          const t = p / 0.25;
          cas9Group.position.set(THREE.MathUtils.lerp(-4.2, pamLocalX - 0.55, t), 1.05 - t * 0.85, 0);
          cas9Group.scale.setScalar(1);
        } else if (p < 0.55) {
          // PAM Recognition & R-Loop lock
          const t = (p - 0.25) / 0.3;
          cas9Group.position.set(pamLocalX - 0.55, 0.2 - t * 0.18, 0);
          cas9Group.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.04);
        } else if (p < 0.8) {
          // DSB Cleavage
          const t = (p - 0.55) / 0.25;
          cas9Group.position.set(pamLocalX - 0.55, 0.02, 0);
          if (hnhNuclease && ruvcNuclease) {
            const pinch = canCleave ? Math.sin(t * Math.PI) * 0.42 : 0.05;
            hnhNuclease.position.y = 0.85 - pinch;
            ruvcNuclease.position.y = -0.85 + pinch;
          }
        } else {
          // Release & Repair
          const t = (p - 0.8) / 0.2;
          cas9Group.position.set(pamLocalX - 0.55, t * 2.1, -t * 0.8);
          if (hnhNuclease && ruvcNuclease) {
            hnhNuclease.position.y = 0.85;
            ruvcNuclease.position.y = -0.85;
          }
        }

        // DNA Duplex separation after cleavage
        if (dnaLeftHalf && dnaRightHalf) {
          if (canCleave && p >= 0.62) {
            const splitT = p < 0.82 ? (p - 0.62) / 0.2 : 1 - (p - 0.82) / 0.18;
            const sep = Math.max(0, splitT) * 0.55;
            dnaLeftHalf.position.x = -sep;
            dnaRightHalf.position.x = sep;
          } else {
            dnaLeftHalf.position.x = 0;
            dnaRightHalf.position.x = 0;
          }
        }

        // Cleavage spark intensity
        if (sparkMesh) {
          const mat = sparkMesh.material as THREE.MeshStandardMaterial;
          if (p >= 0.56 && p <= 0.82) {
            const pulse = Math.sin(((p - 0.56) / 0.26) * Math.PI);
            mat.color.set(canCleave ? '#FBBF24' : '#EF4444');
            mat.emissive.set(canCleave ? '#F59E0B' : '#DC2626');
            mat.opacity = Math.max(0, pulse * 0.92);
            sparkMesh.scale.setScalar(0.5 + pulse * 0.9);
            sparkMesh.position.x = cutLocalX;
          } else {
            mat.opacity = 0;
          }
        }

        if (donorMesh) {
          const mat = donorMesh.material as THREE.MeshStandardMaterial;
          if (canCleave && repMode === 'hdr_knockin' && p >= 0.72) {
            const t = Math.min(1, (p - 0.72) / 0.22);
            mat.opacity = 0.92;
            donorMesh.position.set(cutLocalX, THREE.MathUtils.lerp(1.7, 0, t), 0);
          } else {
            mat.opacity = 0;
          }
        }
      } else {
        // PCR Thermal Cycle Animation
        const {
          pcrTopStrand,
          pcrBotStrand,
          pcrFwdPrimer,
          pcrRevPrimer,
          pcrTaqTop,
          pcrTaqBot,
          pcrNascentTop,
          pcrNascentBot,
          pcrHeatHalo,
        } = animRefs;

        if (!pcrTopStrand || !pcrBotStrand) return;

        // 0..0.33 Denaturation (95°C), 0.33..0.62 Annealing (55°C), 0.62..1.0 Extension (72°C)
        const denatT = Math.min(1, p / 0.33);
        const strandOffsetY = 0.95 * denatT;
        pcrTopStrand.position.y = strandOffsetY;
        pcrBotStrand.position.y = -strandOffsetY;

        const spanHalf = 3.8;
        const annealT = p < 0.33 ? 0 : Math.min(1, (p - 0.33) / 0.29);
        const extT = p < 0.62 ? 0 : Math.min(1, (p - 0.62) / 0.38);

        const effScale = Math.max(0.2, (eff ?? 95) / 100);

        if (pcrFwdPrimer && pcrRevPrimer) {
          pcrFwdPrimer.position.set(
            -spanHalf + 0.75,
            THREE.MathUtils.lerp(2.15, strandOffsetY + 0.1, annealT),
            THREE.MathUtils.lerp(0.8, 0.05, annealT)
          );
          pcrRevPrimer.position.set(
            spanHalf - 0.75,
            THREE.MathUtils.lerp(-2.15, -strandOffsetY - 0.1, annealT),
            THREE.MathUtils.lerp(-0.8, -0.05, annealT)
          );
        }

        const topPolymeraseX = THREE.MathUtils.lerp(-spanHalf + 1.1, spanHalf * effScale, extT);
        const botPolymeraseX = THREE.MathUtils.lerp(spanHalf - 1.1, -spanHalf * effScale, extT);

        if (pcrTaqTop && pcrTaqBot) {
          pcrTaqTop.visible = p >= 0.42;
          pcrTaqBot.visible = p >= 0.42;
          pcrTaqTop.position.set(topPolymeraseX, strandOffsetY + 0.05, 0.12);
          pcrTaqBot.position.set(botPolymeraseX, -strandOffsetY - 0.05, -0.12);
        }

        if (pcrNascentTop && pcrNascentBot) {
          const grownFrac = Math.max(0.02, extT * effScale);
          pcrNascentTop.visible = extT > 0.02;
          pcrNascentBot.visible = extT > 0.02;
          pcrNascentTop.scale.x = grownFrac;
          pcrNascentBot.scale.x = grownFrac;
          const halfFull = 3.6;
          pcrNascentTop.position.set(-halfFull + halfFull * grownFrac, strandOffsetY + 0.12, 0.04);
          pcrNascentBot.position.set(halfFull - halfFull * grownFrac, -strandOffsetY - 0.12, -0.04);
        }

        if (pcrHeatHalo) {
          const mat = pcrHeatHalo.material as THREE.MeshBasicMaterial;
          if (p < 0.33) {
            mat.color.set('#FB7185');
            mat.opacity = 0.42;
          } else if (p < 0.62) {
            mat.color.set('#38BDF8');
            mat.opacity = 0.32;
          } else {
            mat.color.set('#10B981');
            mat.opacity = 0.36;
          }
        }
      }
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

      if (liveRef.current.mode === 'crispr') {
        buildCrisprScene();
      } else {
        buildPcrScene();
      }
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

    const setCameraPreset = (preset: BiotechCameraPreset) => {
      if (preset === 'cut_site') {
        camTargetGoal.set(animRefs.cutLocalX, 0.1, 0);
        camPosGoal.set(animRefs.cutLocalX + 0.5, 1.4, 5.4);
      } else if (preset === 'top_down') {
        camTargetGoal.set(0, 0, 0);
        camPosGoal.set(0, 10.2, 1.8);
      } else {
        camTargetGoal.set(0, 0.1, 0);
        camPosGoal.set(0.5, 2.5, 9.2);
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

    // Raycast hover handler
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
      enzymeBump.dispose();
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
  }, [
    mode,
    sequence5to3,
    pamSite?.id,
    repairMode,
    forwardPrimer,
    reversePrimer,
    ampliconStartBp,
    ampliconEndBp,
  ]);

  useEffect(() => {
    ctrlRef.current?.syncProgressOnly();
  }, [progress, mismatchCount, gRNA20, annealingEfficiencyPct]);

  useEffect(() => {
    if (cameraPresetReq) {
      ctrlRef.current?.setCameraPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#040814] p-6 text-center text-xs text-slate-300">
        {isEn
          ? 'WebGL 3D context is unavailable in this browser environment.'
          : 'Trình duyệt hiện tại không khả dụng WebGL 3D.'}
      </div>
    );
  }

  const hoverMeta = hoverTip ? PART_LABELS[hoverTip.partId] : null;

  return (
    <div className="relative h-full w-full">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#040814]/85 font-mono text-xs text-amber-300">
          {isEn ? 'Restoring WebGL 3D context...' : 'Đang khôi phục ngữ cảnh 3D...'}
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
