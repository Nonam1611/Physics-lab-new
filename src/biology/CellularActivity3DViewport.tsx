import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import {
  createChloroplastThylakoidTextures,
  createMitochondrialCristaeTextures,
  createNuclearEnvelopeTextures,
} from './bioProceduralTextures';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
import {
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import {
  buildP6ReplicationAndRepair3D,
  buildP7TranscriptionAndRna3D,
  buildP8CellCycleDynamics3D,
} from './nuclearAdvanced3dBuilders';
import type { CellularActivityId, CellularActivityParams } from './types';

interface CellularActivity3DViewportProps {
  processId: CellularActivityId;
  progress: number; // 0..1
  params: CellularActivityParams;
  onInspectOrganelle: (structureId: string) => void;
}

interface HoverState {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function CellularActivity3DViewport({
  processId,
  progress,
  params,
  onInspectOrganelle,
}: CellularActivity3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverState | null>(null);

  const liveRef = useRef({
    processId,
    progress,
    params,
    onInspectOrganelle,
  });
  liveRef.current.processId = processId;
  liveRef.current.progress = progress;
  liveRef.current.params = params;
  liveRef.current.onInspectOrganelle = onInspectOrganelle;

  const controllerRef = useRef<{
    rebuildScene: () => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.4, 3.2, 9.2],
      target: [0, 0.1, 0],
      fov: 42,
      minDistance: 3.0,
      maxDistance: 22,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => {
        setContextLost(false);
        controllerRef.current?.rebuildScene();
      },
    });

    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const anisotropy = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());

    let unmounted = false;
    let rafId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const timerIds = new Set<number>();
    const registerTimer = (id: number) => timerIds.add(id);

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    // Dynamic update callback set per process scene
    let updateTimeline: ((p: number, prm: CellularActivityParams) => void) | null = null;

    const rebuildScene = () => {
      disposeObjectTree(modelRoot);
      modelRoot.clear();
      updateTimeline = null;

      const pid = liveRef.current.processId;

      if (pid === 'gene_expression') {
        const nucTex = createNuclearEnvelopeTextures(anisotropy);
        // 1. Nucleus (Left)
        const nucGrp = new THREE.Group();
        nucGrp.position.set(-3.1, 0.1, 0);
        const nucShell = new THREE.Mesh(
          new THREE.SphereGeometry(1.45, 32, 24, 0, Math.PI * 1.55),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#4F46E5',
            map: nucTex.map,
            bumpMap: nucTex.bumpMap,
            bumpScale: 0.04,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            isSoftwareGl,
          })
        );
        const dnaHelix = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.52, 0.045, 64, 8, 2, 3),
          createBioPbrMaterial('nucleic_acid', { color: '#C084FC', isSoftwareGl })
        );
        const npcRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.055, 8, 12),
          createBioPbrMaterial('protein_enzyme', { color: '#22D3EE', isSoftwareGl })
        );
        npcRing.position.set(1.42, 0.15, 0);
        npcRing.rotation.y = Math.PI / 2;
        nucGrp.add(nucShell, dnaHelix);
        tagPartHierarchy(nucGrp, 'nucleus');
        modelRoot.add(nucGrp);

        const npcGrp = new THREE.Group();
        npcGrp.position.copy(nucGrp.position);
        npcGrp.add(npcRing);
        tagPartHierarchy(npcGrp, 'nuc_pores');
        modelRoot.add(npcGrp);

        // 2. Rough ER (Center-Left)
        const rerGrp = new THREE.Group();
        rerGrp.position.set(-0.65, -0.35, 0);
        const rerMat = createBioPbrMaterial('lipid_bilayer', {
          color: '#2563EB',
          transparent: true,
          opacity: 0.85,
          isSoftwareGl,
        });
        for (let i = 0; i < 3; i++) {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 1.15), rerMat);
          slab.position.y = (i - 1) * 0.42;
          rerGrp.add(slab);
        }
        tagPartHierarchy(rerGrp, 'rough_er');
        modelRoot.add(rerGrp);

        // Free Cytosolic Ribosome (Upper Center)
        const freeRiboGrp = new THREE.Group();
        freeRiboGrp.position.set(-0.65, 1.45, 0.25);
        freeRiboGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 16, 14),
            createBioPbrMaterial('protein_enzyme', { color: '#FBBF24', isSoftwareGl })
          ),
          new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 14, 12),
            createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', isSoftwareGl })
          )
        );
        freeRiboGrp.children[1].position.y = -0.22;
        tagPartHierarchy(freeRiboGrp, 'ribosomes');
        modelRoot.add(freeRiboGrp);

        // 3. Golgi Apparatus (Center-Right)
        const golgiGrp = new THREE.Group();
        golgiGrp.position.set(1.55, -0.35, 0);
        ['#10B981', '#0EA5E9', '#8B5CF6'].forEach((c, idx) => {
          const cisterna = new THREE.Mesh(
            new THREE.TorusGeometry(0.58 + idx * 0.08, 0.095, 10, 22, Math.PI * 0.9),
            createBioPbrMaterial('lipid_bilayer', { color: c, isSoftwareGl })
          );
          cisterna.rotation.x = Math.PI / 2;
          cisterna.rotation.z = -0.45;
          cisterna.position.y = (1 - idx) * 0.34;
          golgiGrp.add(cisterna);
        });
        tagPartHierarchy(golgiGrp, 'golgi');
        modelRoot.add(golgiGrp);

        // 4. Plasma Membrane Barrier (Far Right)
        const pmGrp = new THREE.Group();
        pmGrp.position.set(3.65, 0.1, 0);
        const pmWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 3.3, 2.2),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#0EA5E9',
            transparent: true,
            opacity: 0.72,
            isSoftwareGl,
          })
        );
        pmGrp.add(pmWall);
        tagPartHierarchy(pmGrp, 'plasma_membrane');
        modelRoot.add(pmGrp);

        // Animated Dynamic Cargo Meshes
        const mrnaRibbon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.95, 10),
          createBioPbrMaterial('nucleic_acid', {
            color: '#22D3EE',
            emissive: '#0891B2',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );
        mrnaRibbon.rotation.z = Math.PI / 2;
        modelRoot.add(mrnaRibbon);

        const proteinOrb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.22, 1),
          createBioPbrMaterial('protein_enzyme', {
            color: '#34D399',
            emissive: '#059669',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          })
        );
        modelRoot.add(proteinOrb);

        const copVesicle = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 14),
          createBioPbrMaterial('capsule_gel', {
            color: '#67E8F9',
            transparent: true,
            opacity: 0.58,
            isSoftwareGl,
          })
        );
        modelRoot.add(copVesicle);

        updateTimeline = (p, prm) => {
          const isCyto = prm.proteinPathway === 'cytosolic';
          const isMembrane = prm.proteinPathway === 'membrane';
          dnaHelix.rotation.y = p * Math.PI * 2;

          // Dim inactive corridor depending on pathway
          rerMat.opacity = isCyto ? 0.28 : 0.88;

          if (p < 0.25) {
            const u = p / 0.25;
            mrnaRibbon.visible = true;
            mrnaRibbon.position.set(-3.1 + u * 0.95, 0.25, 0);
            mrnaRibbon.scale.set(1, Math.max(0.2, u), 1);
            proteinOrb.visible = false;
            copVesicle.visible = false;
          } else if (p < 0.44) {
            const u = (p - 0.25) / 0.19;
            mrnaRibbon.visible = true;
            mrnaRibbon.scale.set(1, 1, 1);
            mrnaRibbon.position.set(
              THREE.MathUtils.lerp(-2.15, -0.65, u),
              THREE.MathUtils.lerp(0.25, isCyto ? 1.35 : 0.25, u),
              0
            );
            proteinOrb.visible = false;
            copVesicle.visible = false;
          } else if (p < 0.68) {
            const u = (p - 0.44) / 0.24;
            mrnaRibbon.visible = true;
            mrnaRibbon.position.set(-0.65, isCyto ? 1.35 : 0.25, 0);
            proteinOrb.visible = true;
            proteinOrb.scale.setScalar(0.45 + 0.55 * u);
            if (isCyto) {
              proteinOrb.position.set(-0.65 + u * 0.75, 1.45, 0.25);
              copVesicle.visible = false;
            } else {
              proteinOrb.position.set(-0.65, 0.25 - u * 0.6, 0);
              copVesicle.visible = false;
            }
          } else {
            const u = (p - 0.68) / 0.32;
            mrnaRibbon.visible = false;
            proteinOrb.visible = true;
            proteinOrb.scale.setScalar(1);
            if (isCyto) {
              copVesicle.visible = false;
              proteinOrb.position.set(0.1 + u * 0.85, 1.45 + Math.sin(u * Math.PI) * 0.25, 0.25);
            } else {
              copVesicle.visible = true;
              const startX = -0.15;
              const endX = isMembrane ? 3.65 : u > 0.75 ? 4.45 : 3.45;
              const x = THREE.MathUtils.lerp(startX, endX, Math.min(1, u * 1.05));
              const y = u < 0.45 ? -0.35 + Math.sin(u * Math.PI * 2) * 0.25 : 0.1;
              copVesicle.position.set(x, y, 0);
              copVesicle.visible = u < 0.78;
              proteinOrb.position.set(x, y, 0);
            }
          }
        };
      } else if (pid === 'mitochondrial_respiration') {
        const cristaTex = createMitochondrialCristaeTextures(anisotropy);

        // Cytosolic Glycolysis Zone (Left)
        const cytoPad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.45, 1.45, 0.16, 28),
          createBioPbrMaterial('capsule_gel', {
            color: '#0E7490',
            transparent: true,
            opacity: 0.42,
            isSoftwareGl,
          })
        );
        cytoPad.position.set(-3.15, -0.8, 0);
        modelRoot.add(cytoPad);

        // Giant Cutaway Mitochondrion (Right-Center)
        const mitoGrp = new THREE.Group();
        mitoGrp.position.set(1.05, 0.1, 0);
        const outerM = new THREE.Mesh(
          new THREE.CapsuleGeometry(1.55, 3.2, 16, 30),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#EA580C',
            transparent: true,
            opacity: 0.54,
            isSoftwareGl,
          })
        );
        outerM.rotation.z = Math.PI / 2;
        mitoGrp.add(outerM);

        const matrixM = new THREE.Mesh(
          new THREE.CapsuleGeometry(1.18, 2.75, 14, 24),
          createBioPbrMaterial('capsule_gel', {
            color: '#B45309',
            map: cristaTex.map,
            bumpMap: cristaTex.bumpMap,
            bumpScale: 0.03,
            transparent: true,
            opacity: 0.48,
            isSoftwareGl,
          })
        );
        matrixM.rotation.z = Math.PI / 2;
        mitoGrp.add(matrixM);

        const cristaeMat = createBioPbrMaterial('protein_enzyme', { color: '#FDE047', isSoftwareGl });
        for (let i = -3; i <= 3; i++) {
          const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.085, 8, 20), cristaeMat);
          ridge.rotation.y = Math.PI / 2;
          ridge.position.x = i * 0.56;
          mitoGrp.add(ridge);
        }
        tagPartHierarchy(mitoGrp, 'mitochondrion');
        modelRoot.add(mitoGrp);

        // Spinning F0F1-ATP Synthase Turbine (Far Right Cristae)
        const atpGrp = new THREE.Group();
        atpGrp.position.set(2.9, 0.2, 0.75);
        const rotor = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.42, 8),
          createBioPbrMaterial('structural_metal', {
            color: '#10B981',
            emissive: '#065F46',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          })
        );
        atpGrp.add(rotor);
        tagPartHierarchy(atpGrp, 'mito_atp_synthase');
        modelRoot.add(atpGrp);

        // Dynamic Molecules: Glucose -> 2 Pyruvate -> Matrix Krebs -> ATP Burst
        const glucoseOrb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.14, 6),
          createBioPbrMaterial('storage_granule', { color: '#FDE047', isSoftwareGl })
        );
        const pyrA = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 14, 12),
          createBioPbrMaterial('protein_enzyme', { color: '#22D3EE', isSoftwareGl })
        );
        const pyrB = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 14, 12),
          createBioPbrMaterial('protein_enzyme', { color: '#22D3EE', isSoftwareGl })
        );
        const atpBurst = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          createBioPbrMaterial('nucleic_acid', {
            color: '#34D399',
            emissive: '#10B981',
            emissiveIntensity: 0.65,
            isSoftwareGl,
          })
        );
        modelRoot.add(glucoseOrb, pyrA, pyrB, atpBurst);

        updateTimeline = (p, prm) => {
          const hasO2 = prm.oxygenAvailable;
          const effP = hasO2 ? p : Math.min(p, 0.28);

          if (effP < 0.28) {
            const u = effP / 0.28;
            glucoseOrb.visible = u < 0.48;
            glucoseOrb.position.set(-3.15, 0.25, 0);
            pyrA.visible = u >= 0.45;
            pyrB.visible = u >= 0.45;
            pyrA.position.set(-3.15 + u * 0.65, 0.35, -0.32);
            pyrB.position.set(-3.15 + u * 0.65, 0.35, 0.32);
            atpBurst.visible = u >= 0.65;
            atpBurst.position.set(-2.95, 1.05, 0);
            atpBurst.scale.setScalar(0.65);
          } else if (effP < 0.6) {
            const u = (effP - 0.28) / 0.32;
            glucoseOrb.visible = false;
            pyrA.visible = true;
            pyrB.visible = true;
            pyrA.position.set(
              THREE.MathUtils.lerp(-2.5, 0.4, u),
              0.3 + Math.sin(u * Math.PI * 2) * 0.25,
              -0.3
            );
            pyrB.position.set(
              THREE.MathUtils.lerp(-2.5, 0.4, u),
              0.3 - Math.sin(u * Math.PI * 2) * 0.25,
              0.3
            );
            atpBurst.visible = true;
            atpBurst.position.set(0.55, 0.9, 0);
            atpBurst.scale.setScalar(0.8);
          } else {
            const u = (effP - 0.6) / 0.4;
            glucoseOrb.visible = false;
            pyrA.visible = false;
            pyrB.visible = false;
            rotor.rotation.y = u * Math.PI * 10;
            atpBurst.visible = true;
            atpBurst.position.set(2.9, 0.65 + u * 0.75, 0.75);
            atpBurst.scale.setScalar(1.05 + 0.55 * u);
          }
        };
      } else if (pid === 'photosynthesis') {
        // Photosynthesis + Chloroplast -> Mitochondrion Coupling
        const thyTex = createChloroplastThylakoidTextures(anisotropy);
        const chloroGrp = new THREE.Group();
        chloroGrp.position.set(-1.35, 0.1, 0);
        const cpShell = new THREE.Mesh(
          new THREE.SphereGeometry(2.05, 34, 24),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#059669',
            map: thyTex.map,
            bumpMap: thyTex.bumpMap,
            bumpScale: 0.03,
            transparent: true,
            opacity: 0.48,
            isSoftwareGl,
          })
        );
        cpShell.scale.set(1.38, 0.72, 0.95);
        chloroGrp.add(cpShell);

        const granumGrp = new THREE.Group();
        const thyMat = createBioPbrMaterial('protein_enzyme', { color: '#22C55E', isSoftwareGl });
        for (let g = -1; g <= 1; g++) {
          for (let d = 0; d < 5; d++) {
            const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), thyMat);
            disk.position.set(-1.35 + g * 0.95 - 0.3, -0.25 + d * 0.13, g % 2 === 0 ? -0.2 : 0.25);
            granumGrp.add(disk);
          }
        }
        tagPartHierarchy(chloroGrp, 'chloroplast');
        tagPartHierarchy(granumGrp, 'chloro_thylakoid');
        modelRoot.add(chloroGrp, granumGrp);

        // Connected Plant Mitochondrion (Right)
        const mitoGrp = new THREE.Group();
        mitoGrp.position.set(2.95, -0.1, 0);
        const mBody = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.72, 1.35, 12, 20),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#EA580C',
            transparent: true,
            opacity: 0.8,
            isSoftwareGl,
          })
        );
        mBody.rotation.z = Math.PI / 2;
        mitoGrp.add(mBody);
        tagPartHierarchy(mitoGrp, 'mitochondrion');
        modelRoot.add(mitoGrp);

        // Dynamic Photon Beam, O2 Bubble, Sugar Carrier, Plant ATP
        const photonBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.26, 2.2, 12),
          createBioPbrMaterial('nucleic_acid', {
            color: '#FDE047',
            emissive: '#CA8A04',
            emissiveIntensity: 0.7,
            transparent: true,
            opacity: 0.65,
            isSoftwareGl,
          })
        );
        photonBeam.position.set(-2.2, 1.45, 0);
        photonBeam.rotation.z = 0.28;

        const o2Orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 14, 12),
          createBioPbrMaterial('capsule_gel', {
            color: '#38BDF8',
            emissive: '#0284C7',
            emissiveIntensity: 0.5,
            isSoftwareGl,
          })
        );
        const sugarHex = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.16, 6),
          createBioPbrMaterial('storage_granule', {
            color: '#FBBF24',
            emissive: '#B45309',
            emissiveIntensity: 0.4,
            isSoftwareGl,
          })
        );
        modelRoot.add(photonBeam, o2Orb, sugarHex);

        updateTimeline = (p, prm) => {
          const light = prm.lightIntensity / 100;
          const co2 = prm.co2Level / 100;
          const activeCalvin = Math.min(light, co2);
          photonBeam.visible = light > 0.02;
          (photonBeam.material as THREE.MeshStandardMaterial).opacity = 0.15 + light * 0.7;

          if (light <= 0.02) {
            o2Orb.visible = false;
            sugarHex.visible = false;
            return;
          }

          if (p < 0.42) {
            const u = p / 0.42;
            o2Orb.visible = true;
            o2Orb.position.set(-2.1 + u * 0.4, 0.15 + u * 1.55, 0.35);
            sugarHex.visible = false;
          } else if (p < 0.78) {
            const u = (p - 0.42) / 0.36;
            o2Orb.visible = true;
            o2Orb.position.set(-1.7 + u * 1.2, 1.7, 0.35);
            sugarHex.visible = activeCalvin > 0.05;
            sugarHex.position.set(-0.55 + u * 0.8, 0.15, 0.2);
            sugarHex.scale.setScalar(0.45 + 0.65 * u * activeCalvin);
          } else {
            const u = (p - 0.78) / 0.22;
            o2Orb.visible = true;
            o2Orb.position.set(THREE.MathUtils.lerp(-0.5, 2.75, u), 1.4 - u * 1.1, 0.25);
            sugarHex.visible = activeCalvin > 0.05;
            sugarHex.position.set(THREE.MathUtils.lerp(0.25, 2.85, u), 0.15, 0.1);
            sugarHex.scale.setScalar(1.0);
          }
        };
      } else if (pid === 'intracellular_digestion') {
        // Wave 2 Module 4: Intracellular Digestion, Autophagy & Peroxisomal Catalase Detox
        const pmGrp = new THREE.Group();
        pmGrp.position.set(-3.4, 0, 0);
        pmGrp.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 3.2, 2.2),
            createBioPbrMaterial('lipid_bilayer', {
              color: '#0EA5E9',
              transparent: true,
              opacity: 0.65,
              isSoftwareGl,
            })
          )
        );
        tagPartHierarchy(pmGrp, 'plasma_membrane');
        modelRoot.add(pmGrp);

        // Target Mitochondrion (for autophagy mode)
        const wornMito = new THREE.Group();
        wornMito.position.set(-1.95, 0.85, 0);
        const wmBody = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.32, 0.72, 10, 16),
          createBioPbrMaterial('lipid_bilayer', { color: '#EA580C', isSoftwareGl })
        );
        wmBody.rotation.z = Math.PI / 2;
        wornMito.add(wmBody);
        tagPartHierarchy(wornMito, 'mitochondrion');
        modelRoot.add(wornMito);

        // Primary Lysosome (Center)
        const lysoGrp = new THREE.Group();
        lysoGrp.position.set(0.25, -0.1, 0);
        const lysoShell = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 28, 22),
          createBioPbrMaterial('capsule_gel', {
            color: '#F43F5E',
            transparent: true,
            opacity: 0.56,
            isSoftwareGl,
          })
        );
        lysoGrp.add(lysoShell);
        const hydrolaseMat = createBioPbrMaterial('protein_enzyme', {
          color: '#FDA4AF',
          emissive: '#9F1239',
          emissiveIntensity: 0.35,
          isSoftwareGl,
        });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const enz = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), hydrolaseMat);
          enz.position.set(Math.cos(a) * 0.52, ((i % 3) - 1) * 0.28, Math.sin(a) * 0.52);
          lysoGrp.add(enz);
        }
        tagPartHierarchy(lysoGrp, 'lysosome');
        modelRoot.add(lysoGrp);

        // Peroxisome (Right) with crystalline Catalase core
        const peroxGrp = new THREE.Group();
        peroxGrp.position.set(2.95, 0.15, 0);
        peroxGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 24, 18),
            createBioPbrMaterial('capsule_gel', {
              color: '#A3E635',
              transparent: true,
              opacity: 0.48,
              isSoftwareGl,
            })
          ),
          new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42, 0),
            createBioPbrMaterial('storage_granule', {
              color: '#65A30D',
              emissive: '#365314',
              emissiveIntensity: 0.35,
              isSoftwareGl,
            })
          )
        );
        tagPartHierarchy(peroxGrp, 'peroxisome');
        modelRoot.add(peroxGrp);

        // Dynamic Cargo / Phagosome / H2O2 / Monomer Orbs
        const cargoSphere = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42, 1),
          createBioPbrMaterial('storage_granule', { color: '#FBBF24', isSoftwareGl })
        );
        const monomerA = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          createBioPbrMaterial('nucleic_acid', { color: '#22D3EE', isSoftwareGl })
        );
        const monomerB = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          createBioPbrMaterial('nucleic_acid', { color: '#34D399', isSoftwareGl })
        );
        modelRoot.add(cargoSphere, monomerA, monomerB);

        updateTimeline = (p, prm) => {
          const mode = prm.digestionMode;
          const isPerox = mode === 'peroxisome_detox';
          const isAuto = mode === 'autophagy';
          lysoShell.material.opacity = isPerox ? 0.24 : 0.58;
          wornMito.visible = isAuto;

          if (isPerox) {
            cargoSphere.visible = p < 0.65;
            cargoSphere.position.set(THREE.MathUtils.lerp(1.4, 2.95, Math.min(1, p / 0.55)), 0.15, 0.2);
            cargoSphere.scale.setScalar(Math.max(0.15, 1 - Math.max(0, p - 0.35) * 1.4));
            monomerA.visible = p >= 0.4;
            monomerB.visible = p >= 0.4;
            const u = Math.max(0, (p - 0.4) / 0.6);
            monomerA.position.set(2.95 + u * 0.85, 0.4 + u * 0.9, 0.25);
            monomerB.position.set(2.95 - u * 0.45, 0.4 + u * 0.95, -0.25);
          } else if (isAuto) {
            cargoSphere.visible = false;
            const uCapture = Math.min(1, p / 0.55);
            wornMito.position.set(
              THREE.MathUtils.lerp(-1.95, 0.25, uCapture),
              THREE.MathUtils.lerp(0.85, -0.1, uCapture),
              0
            );
            wornMito.scale.setScalar(p < 0.55 ? 1 : Math.max(0.12, 1 - (p - 0.55) * 2));
            monomerA.visible = p >= 0.68;
            monomerB.visible = p >= 0.68;
            const uOut = Math.max(0, (p - 0.68) / 0.32);
            monomerA.position.set(0.25 + uOut * 1.1, 0.8 + uOut * 0.6, 0.3);
            monomerB.position.set(0.25 - uOut * 0.9, -0.9 - uOut * 0.4, 0.3);
          } else {
            // Phagocytosis
            if (p < 0.36) {
              const u = p / 0.36;
              cargoSphere.visible = true;
              cargoSphere.position.set(THREE.MathUtils.lerp(-3.1, 0.15, u), 0.1, 0);
              cargoSphere.scale.setScalar(1);
              monomerA.visible = false;
              monomerB.visible = false;
            } else if (p < 0.72) {
              const u = (p - 0.36) / 0.36;
              cargoSphere.visible = true;
              cargoSphere.position.set(0.25, -0.1, 0);
              cargoSphere.scale.setScalar(Math.max(0.15, 1 - u * 0.85));
              monomerA.visible = u > 0.5;
              monomerB.visible = u > 0.5;
              monomerA.position.set(0.5, 0.2, 0.3);
              monomerB.position.set(0.0, -0.4, 0.3);
            } else {
              const u = (p - 0.72) / 0.28;
              cargoSphere.visible = false;
              monomerA.visible = true;
              monomerB.visible = true;
              monomerA.position.set(0.5 + u * 1.1, 0.2 + u * 0.9, 0.3);
              monomerB.position.set(0.0 - u * 1.0, -0.4 - u * 0.7, 0.3);
            }
          }
        };
      } else if (pid === 'membrane_transport') {
        // Wave 2 Module 5: Membrane Transport & Osmotic Tonicity (Animal vs Plant Cell Wall + Vacuole)
        const isPlant = liveRef.current.params.cellKind === 'plant';

        const pmSlab = new THREE.Group();
        pmSlab.position.set(-0.6, 0, 0);
        const bilayer = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 3.4, 2.6),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#0EA5E9',
            transparent: true,
            opacity: 0.66,
            isSoftwareGl,
          })
        );
        pmSlab.add(bilayer);
        tagPartHierarchy(pmSlab, 'plasma_membrane');
        modelRoot.add(pmSlab);

        const chanGrp = new THREE.Group();
        chanGrp.position.set(-0.6, 0.1, 0);
        const chanMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.72, 16, 1, true),
          createBioPbrMaterial('protein_enzyme', {
            color: '#10B981',
            side: THREE.DoubleSide,
            isSoftwareGl,
          })
        );
        chanMesh.rotation.z = Math.PI / 2;
        chanGrp.add(chanMesh);
        tagPartHierarchy(chanGrp, 'pm_channels');
        modelRoot.add(chanGrp);

        // Interior Cell Compartment (Vacuole + Cell Wall if Plant, vs Free Animal Membrane Sac)
        let wallMesh: THREE.Mesh | null = null;
        if (isPlant) {
          const wallGrp = new THREE.Group();
          wallGrp.position.set(1.55, 0, 0);
          wallMesh = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 3.3, 2.7),
            createBioPbrMaterial('peptidoglycan', {
              color: '#059669',
              transparent: true,
              opacity: 0.34,
              isSoftwareGl,
            })
          );
          wallGrp.add(wallMesh);
          tagPartHierarchy(wallGrp, 'cell_wall');
          modelRoot.add(wallGrp);
        }

        const cellSac = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 28, 22),
          createBioPbrMaterial('capsule_gel', {
            color: isPlant ? '#06B6D4' : '#38BDF8',
            transparent: true,
            opacity: 0.5,
            isSoftwareGl,
          })
        );
        cellSac.position.set(1.55, 0, 0);
        tagPartHierarchy(cellSac, isPlant ? 'central_vacuole' : 'plasma_membrane');
        modelRoot.add(cellSac);

        // Moving Solute / Water Molecules & ATP Spark
        const soluteOrbs: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 12, 10),
            createBioPbrMaterial('nucleic_acid', { color: '#38BDF8', isSoftwareGl })
          );
          soluteOrbs.push(orb);
          modelRoot.add(orb);
        }
        const atpSpark = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.26, 0),
          createBioPbrMaterial('storage_granule', {
            color: '#FBBF24',
            emissive: '#B45309',
            emissiveIntensity: 0.6,
            isSoftwareGl,
          })
        );
        atpSpark.position.set(-0.2, -0.75, 0.35);
        modelRoot.add(atpSpark);

        updateTimeline = (p, prm) => {
          const mode = prm.transportMode;
          const tonic = prm.tonicity;
          const isActive = mode === 'active_pump';
          const isOsmosis = mode === 'osmosis_tonicity';
          atpSpark.visible = isActive;
          if (isActive) {
            atpSpark.rotation.y = p * Math.PI * 6;
            atpSpark.scale.setScalar(0.8 + 0.35 * Math.sin(p * Math.PI * 4));
          }

          // Direction: hypotonic/passive moves left->right (outside->inside); hypertonic/active moves right->left or uphill
          const dir =
            isActive || (isOsmosis && tonic === 'hypertonic') ? -1 : isOsmosis && tonic === 'isotonic' ? 0 : 1;

          soluteOrbs.forEach((orb, idx) => {
            const phase = (p + idx * 0.16) % 1;
            const y = ((idx % 3) - 1) * 0.65;
            const z = idx % 2 === 0 ? 0.25 : -0.25;
            if (dir === 0) {
              orb.position.set(idx < 3 ? -2.2 : 1.5, y, z);
            } else if (dir > 0) {
              orb.position.set(THREE.MathUtils.lerp(-2.8, 1.35, phase), y * (1 - phase * 0.5), z);
            } else {
              orb.position.set(THREE.MathUtils.lerp(1.35, -2.8, phase), y * 0.5, z);
            }
          });

          // Cell volume change under osmosis
          if (isOsmosis) {
            const targetScale =
              tonic === 'hypotonic'
                ? isPlant
                  ? 1.18
                  : 1.42
                : tonic === 'hypertonic'
                  ? 0.68
                  : 1.0;
            const s = THREE.MathUtils.lerp(1.0, targetScale, Math.min(1, p * 1.1));
            cellSac.scale.setScalar(s);
            (cellSac.material as THREE.MeshStandardMaterial).color.set(
              !isPlant && tonic === 'hypotonic' && p > 0.72
                ? '#F43F5E'
                : isPlant
                  ? '#06B6D4'
                  : '#38BDF8'
            );
          } else {
            cellSac.scale.setScalar(1.0);
          }
        };
      } else if (pid === 'cytoskeleton_transport') {
        // Wave 2 Module 6: Cytoskeletal Vesicle Trafficking (Microtubules & Actin Motors)
        const isPlant = liveRef.current.params.cellKind === 'plant';

        const mtGrp = new THREE.Group();
        const trackMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 6.8, 13),
          createBioPbrMaterial('structural_metal', { color: '#38BDF8', isSoftwareGl })
        );
        trackMesh.rotation.z = Math.PI / 2;
        trackMesh.position.set(0, -0.35, 0);
        mtGrp.add(trackMesh);
        tagPartHierarchy(mtGrp, 'cyto_microtubules');
        modelRoot.add(mtGrp);

        const actinGrp = new THREE.Group();
        const actinTrack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 6.6, 10),
          createBioPbrMaterial('protein_enzyme', { color: '#F472B6', isSoftwareGl })
        );
        actinTrack.rotation.z = Math.PI / 2;
        actinTrack.position.set(0, 1.15, 0);
        actinGrp.add(actinTrack);
        tagPartHierarchy(actinGrp, 'cyto_microfilaments');
        modelRoot.add(actinGrp);

        if (!isPlant) {
          const centGrp = new THREE.Group();
          centGrp.position.set(-3.35, -0.35, 0);
          centGrp.add(
            new THREE.Mesh(
              new THREE.CylinderGeometry(0.24, 0.24, 0.65, 9),
              createBioPbrMaterial('structural_metal', { color: '#FBBF24', isSoftwareGl })
            )
          );
          tagPartHierarchy(centGrp, 'centrosome');
          modelRoot.add(centGrp);
        }

        const pmGrp = new THREE.Group();
        pmGrp.position.set(3.55, 0.2, 0);
        pmGrp.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 3.2, 2.0),
            createBioPbrMaterial('lipid_bilayer', {
              color: '#0EA5E9',
              transparent: true,
              opacity: 0.62,
              isSoftwareGl,
            })
          )
        );
        tagPartHierarchy(pmGrp, 'plasma_membrane');
        modelRoot.add(pmGrp);

        // Motor + Vesicle Cargo Unit
        const motorCargo = new THREE.Group();
        const footA = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', isSoftwareGl })
        );
        footA.position.set(-0.14, -0.18, 0);
        const footB = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', isSoftwareGl })
        );
        footB.position.set(0.14, -0.18, 0);
        const cargo = new THREE.Mesh(
          new THREE.SphereGeometry(0.46, 20, 16),
          createBioPbrMaterial('capsule_gel', {
            color: '#10B981',
            emissive: '#065F46',
            emissiveIntensity: 0.35,
            isSoftwareGl,
          })
        );
        cargo.position.y = 0.42;
        motorCargo.add(footA, footB, cargo);
        tagPartHierarchy(motorCargo, 'golgi_secretory_vesicles');
        modelRoot.add(motorCargo);

        updateTimeline = (p, prm) => {
          const m = prm.motorDirection;
          const isActin = m === 'actin_myosin';
          const isDynein = m === 'dynein_retrograde';
          const startX = isDynein ? 2.75 : -2.65;
          const endX = isDynein ? -2.65 : 2.75;
          const x = THREE.MathUtils.lerp(startX, endX, p);
          const y = isActin ? 1.38 : -0.05;
          motorCargo.position.set(x, y, 0);
          footA.position.y = -0.18 + Math.max(0, Math.sin(p * Math.PI * 12)) * 0.08;
          footB.position.y = -0.18 + Math.max(0, -Math.sin(p * Math.PI * 12)) * 0.08;
        };
      } else if (pid === 'nuclear_transport') {
        // U1 Nuclear Activity 1: NPC 8-Fold Complex & Ran-GTP Bidirectional Transport
        const neSlab = new THREE.Group();
        const outerSlab = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 3.8, 3.2),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#4F46E5',
            transparent: true,
            opacity: 0.45,
            isSoftwareGl,
          })
        );
        outerSlab.position.x = -0.25;
        const innerSlab = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 3.8, 3.2),
          createBioPbrMaterial('lipid_bilayer', {
            color: '#6366F1',
            transparent: true,
            opacity: 0.5,
            isSoftwareGl,
          })
        );
        innerSlab.position.x = 0.25;
        neSlab.add(outerSlab, innerSlab);
        tagPartHierarchy(neSlab, 'nuc_envelope');
        modelRoot.add(neSlab);

        const scaffoldGrp = new THREE.Group();
        for (let r = 0; r < 3; r++) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.88, 0.16, 12, 24),
            createBioPbrMaterial('protein_enzyme', {
              color: r === 1 ? '#0EA5E9' : '#22D3EE',
              isSoftwareGl,
            })
          );
          ring.rotation.y = Math.PI / 2;
          ring.position.x = (r - 1) * 0.32;
          scaffoldGrp.add(ring);
        }
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const spoke = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10),
            createBioPbrMaterial('structural_metal', { color: '#38BDF8', isSoftwareGl })
          );
          spoke.rotation.z = Math.PI / 2;
          spoke.position.set(0, Math.sin(a) * 0.88, Math.cos(a) * 0.88);
          scaffoldGrp.add(spoke);
        }
        tagPartHierarchy(scaffoldGrp, 'npc_scaffold_rings');
        modelRoot.add(scaffoldGrp);

        // Cytoplasmic Filaments (-X) & Nuclear Basket (+X)
        const cytoFilGrp = new THREE.Group();
        const basketGrp = new THREE.Group();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const fil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.045, 0.88, 8),
            createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', isSoftwareGl })
          );
          fil.rotation.z = Math.PI / 2 + 0.18;
          fil.position.set(-0.78, Math.sin(a) * 0.82, Math.cos(a) * 0.82);
          cytoFilGrp.add(fil);

          const strut = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.035, 1.15, 8),
            createBioPbrMaterial('structural_metal', { color: '#A78BFA', isSoftwareGl })
          );
          strut.rotation.z = Math.PI / 2 - 0.34;
          strut.position.set(0.88, Math.sin(a) * 0.62, Math.cos(a) * 0.62);
          basketGrp.add(strut);
        }
        const basketRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.42, 0.045, 10, 20),
          createBioPbrMaterial('structural_metal', { color: '#C084FC', isSoftwareGl })
        );
        basketRing.rotation.y = Math.PI / 2;
        basketRing.position.x = 1.42;
        basketGrp.add(basketRing);
        tagPartHierarchy(cytoFilGrp, 'npc_cytoplasmic_filaments');
        tagPartHierarchy(basketGrp, 'npc_nuclear_basket');
        modelRoot.add(cytoFilGrp, basketGrp);

        // FG-Nucleoporin Central Channel
        const fgGrp = new THREE.Group();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const fg = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 10, 10),
            createBioPbrMaterial('capsule_gel', {
              color: '#34D399',
              transparent: true,
              opacity: 0.62,
              isSoftwareGl,
            })
          );
          fg.position.set(0, Math.sin(a) * 0.42, Math.cos(a) * 0.42);
          fgGrp.add(fg);
        }
        tagPartHierarchy(fgGrp, 'npc_central_channel');
        modelRoot.add(fgGrp);

        // Moving Cargo + Importin/Exportin + Ran-GTP Indicator + mRNP/Dbp5 (Module D)
        const cargoGrp = new THREE.Group();
        const cargoSphere = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28, 1),
          createBioPbrMaterial('storage_granule', {
            color: '#FBBF24',
            emissive: '#92400E',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          })
        );
        const carrierRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.06, 10, 18),
          createBioPbrMaterial('protein_enzyme', { color: '#38BDF8', isSoftwareGl })
        );
        const ranOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 12, 10),
          createBioPbrMaterial('nucleic_acid', {
            color: '#10B981',
            emissive: '#059669',
            emissiveIntensity: 0.65,
            isSoftwareGl,
          })
        );
        ranOrb.position.set(0.34, 0.28, 0);
        const mrnaRibbon = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.26, 0.055, 32, 6, 2, 3),
          createBioPbrMaterial('nucleic_acid', {
            color: '#34D399',
            emissive: '#047857',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );
        mrnaRibbon.visible = false;
        const dbp5Ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.055, 8, 16),
          createBioPbrMaterial('protein_enzyme', {
            color: '#F59E0B',
            emissive: '#B45309',
            emissiveIntensity: 0.5,
            isSoftwareGl,
          })
        );
        dbp5Ring.rotation.y = Math.PI / 2;
        dbp5Ring.position.set(-0.95, 0, 0);
        dbp5Ring.visible = false;
        cargoGrp.add(cargoSphere, carrierRing, ranOrb, mrnaRibbon);
        tagPartHierarchy(cargoGrp, 'npc_ran_transport_complex');
        modelRoot.add(cargoGrp, dbp5Ring);

        updateTimeline = (p, prm) => {
          const dir = prm.npcDirection;
          const sizeRatio = THREE.MathUtils.clamp(prm.cargoSizeKDa / 45, 0.55, 2.2);
          cargoSphere.scale.setScalar(sizeRatio);
          if (dir === 'passive_small') {
            cargoSphere.visible = true;
            mrnaRibbon.visible = false;
            dbp5Ring.visible = false;
            carrierRing.visible = false;
            ranOrb.visible = false;
            const blocked = prm.cargoSizeKDa > 40;
            const x = blocked
              ? -2.4 + Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5) * 1.55
              : THREE.MathUtils.lerp(-2.4, 2.4, p);
            cargoGrp.position.set(x, 0, 0);
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set(
              blocked ? '#F43F5E' : '#34D399'
            );
          } else if (dir === 'rna_export') {
            cargoSphere.visible = false;
            mrnaRibbon.visible = true;
            dbp5Ring.visible = true;
            carrierRing.visible = p < 0.78;
            ranOrb.visible = false;
            const x = THREE.MathUtils.lerp(2.45, -2.5, p);
            cargoGrp.position.set(x, Math.sin(p * Math.PI * 3) * 0.09, 0);
            carrierRing.scale.setScalar(p < 0.72 ? 1.05 : 0.7);
            dbp5Ring.scale.setScalar(p > 0.65 && p < 0.88 ? 1.25 : 0.95);
          } else if (dir === 'import') {
            cargoSphere.visible = true;
            mrnaRibbon.visible = false;
            dbp5Ring.visible = false;
            carrierRing.visible = true;
            ranOrb.visible = prm.ranGradientActive && p > 0.55;
            const stall = !prm.ranGradientActive;
            const x = stall
              ? THREE.MathUtils.lerp(-2.6, 0.25, Math.min(1, p * 1.3))
              : THREE.MathUtils.lerp(-2.6, 2.6, p);
            cargoGrp.position.set(x, Math.sin(p * Math.PI * 2) * 0.08, 0);
            carrierRing.scale.setScalar(p > 0.72 && !stall ? 0.65 : 1.0);
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set(
              stall ? '#F43F5E' : '#FBBF24'
            );
          } else {
            cargoSphere.visible = true;
            mrnaRibbon.visible = false;
            dbp5Ring.visible = false;
            carrierRing.visible = true;
            ranOrb.visible = prm.ranGradientActive && p < 0.65;
            const stall = !prm.ranGradientActive;
            const x = stall
              ? THREE.MathUtils.lerp(2.4, 1.35, Math.min(1, p * 1.3))
              : THREE.MathUtils.lerp(2.5, -2.5, p);
            cargoGrp.position.set(x, Math.sin(p * Math.PI * 2) * 0.08, 0);
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set('#22D3EE');
          }
          fgGrp.rotation.x = p * Math.PI * 0.8;
        };
      } else if (pid === 'chromatin_remodeling') {
        // U1 Nuclear Activity 2: Nucleosome Array & Euchromatin vs Heterochromatin Remodeling
        const histoneGroup = new THREE.Group();
        const dnaGroup = new THREE.Group();
        const h1Group = new THREE.Group();
        const rnaPolMesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.45, 1),
          createBioPbrMaterial('protein_enzyme', {
            color: '#10B981',
            emissive: '#065F46',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );

        const nucleosomeNodes: THREE.Group[] = [];
        const h1Nodes: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const nGrp = new THREE.Group();
          const oct = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16),
            createBioPbrMaterial('protein_enzyme', { color: '#F59E0B', isSoftwareGl })
          );
          const wrapA = new THREE.Mesh(
            new THREE.TorusGeometry(0.48, 0.065, 10, 22),
            createBioPbrMaterial('nucleic_acid', { color: '#38BDF8', isSoftwareGl })
          );
          wrapA.rotation.x = Math.PI / 2;
          wrapA.position.y = 0.08;
          const wrapB = wrapA.clone();
          wrapB.position.y = -0.08;
          nGrp.add(oct, wrapA, wrapB);
          nucleosomeNodes.push(nGrp);
          histoneGroup.add(nGrp);

          const h1 = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 12, 10),
            createBioPbrMaterial('structural_metal', { color: '#EC4899', isSoftwareGl })
          );
          h1Nodes.push(h1);
          h1Group.add(h1);
        }

        const linkerTrack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 6.4, 10),
          createBioPbrMaterial('nucleic_acid', { color: '#22D3EE', isSoftwareGl })
        );
        linkerTrack.rotation.z = Math.PI / 2;
        dnaGroup.add(linkerTrack);

        tagPartHierarchy(histoneGroup, 'chrom_nucleosome');
        tagPartHierarchy(dnaGroup, 'chrom_dna_helix');
        tagPartHierarchy(h1Group, 'chrom_linker_h1');
        tagPartHierarchy(rnaPolMesh, 'chrom_euchromatin');
        modelRoot.add(dnaGroup, histoneGroup, h1Group, rnaPolMesh);

        updateTimeline = (p, prm) => {
          const action = prm.remodelingAction ?? 'none';
          const isHetero = action !== 'evict' && prm.chromatinState === 'heterochromatin';
          const isEu = prm.chromatinState === 'euchromatin' || action === 'evict';
          const targetCompact = isHetero ? 1 : isEu ? 0 : 0.48;
          const modShift = (prm.histoneH1Bound && action !== 'evict' ? 0.2 : -0.15) + (prm.histoneAcetylated ? -0.2 : 0.15);
          const c = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(0.25, targetCompact + modShift, 0.72),
            0,
            1
          );

          nucleosomeNodes.forEach((n, idx) => {
            const u = idx - 2.5;
            const spread = THREE.MathUtils.lerp(1.08, 0.42, c);
            const zigY = (idx % 2 === 0 ? 1 : -1) * THREE.MathUtils.lerp(0.18, 0.62, c);
            const zigZ = (idx % 3 - 1) * THREE.MathUtils.lerp(0.08, 0.56, c);
            const isCenter = idx === 2 || idx === 3;
            const slideShift =
              action === 'slide' ? (idx < 3 ? -0.52 : 0.52) : action === 'reposition' ? u * 0.18 : 0;
            const evictLift = action === 'evict' && isCenter ? 1.45 : 0;
            n.visible = !(action === 'evict' && isCenter);
            n.position.set(u * spread + slideShift, zigY + evictLift, zigZ);
            n.rotation.y = p * Math.PI * 0.4 + idx * 0.5;
            h1Nodes[idx].visible = (prm.histoneH1Bound || isHetero) && action !== 'evict';
            h1Nodes[idx].position.set(u * spread + slideShift + 0.25, zigY + evictLift + 0.36, zigZ);
          });

          const accessible =
            action === 'evict' || action === 'slide' || (!isHetero && (prm.histoneAcetylated || !prm.histoneH1Bound));
          rnaPolMesh.visible = accessible;
          rnaPolMesh.position.set(THREE.MathUtils.lerp(-2.5, 2.5, p), 0.75, 0.35);
          rnaPolMesh.rotation.y = p * Math.PI * 3;
        };
      } else if (pid === 'ribosome_biogenesis') {
        // U1 Nuclear Activity 3: 5-Stage Nucleolus (FC -> DFC -> GC) -> NPC Export -> Cytosol 80S
        const fcGrp = new THREE.Group();
        fcGrp.position.set(-2.6, 0.1, 0);
        fcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 20, 16),
            createBioPbrMaterial('nucleic_acid', {
              color: '#FBBF24',
              emissive: '#B45309',
              emissiveIntensity: 0.45,
              isSoftwareGl,
            })
          )
        );
        tagPartHierarchy(fcGrp, 'nucleolus_fc');
        modelRoot.add(fcGrp);

        const dfcGrp = new THREE.Group();
        dfcGrp.position.set(-2.6, 0.1, 0);
        dfcGrp.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(0.88, 0.14, 12, 24),
            createBioPbrMaterial('protein_enzyme', { color: '#A78BFA', isSoftwareGl })
          )
        );
        tagPartHierarchy(dfcGrp, 'nucleolus_dfc');
        modelRoot.add(dfcGrp);

        const gcGrp = new THREE.Group();
        gcGrp.position.set(-1.35, 0.1, 0);
        for (let i = 0; i < 6; i++) {
          const g = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 12, 10),
            createBioPbrMaterial('protein_enzyme', { color: '#38BDF8', isSoftwareGl })
          );
          const a = (i / 6) * Math.PI * 2;
          g.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
          gcGrp.add(g);
        }
        tagPartHierarchy(gcGrp, 'nucleolus_gc');
        modelRoot.add(gcGrp);

        const npcGate = new THREE.Group();
        npcGate.position.set(0.85, 0.1, 0);
        const gateRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.15, 12, 24),
          createBioPbrMaterial('protein_enzyme', { color: '#22D3EE', isSoftwareGl })
        );
        gateRing.rotation.y = Math.PI / 2;
        npcGate.add(gateRing);
        tagPartHierarchy(npcGate, 'nuc_pores');
        modelRoot.add(npcGate);

        const cyto80S = new THREE.Group();
        cyto80S.position.set(2.9, 0.1, 0);
        const large60 = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 18, 14),
          createBioPbrMaterial('protein_enzyme', { color: '#10B981', isSoftwareGl })
        );
        const small40 = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 12),
          createBioPbrMaterial('protein_enzyme', { color: '#34D399', isSoftwareGl })
        );
        small40.position.y = -0.45;
        cyto80S.add(large60, small40);
        tagPartHierarchy(cyto80S, 'ribosomes');
        modelRoot.add(cyto80S);

        // Extranucleolar RNA Pol III 5S rRNA locus outside FC/Nucleolus
        const pol3FiveSGrp = new THREE.Group();
        pol3FiveSGrp.position.set(-2.2, 1.35, 0.4);
        pol3FiveSGrp.add(
          new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.26, 1),
            createBioPbrMaterial('protein_enzyme', { color: '#A78BFA', isSoftwareGl })
          )
        );
        tagPartHierarchy(pol3FiveSGrp, 'nucleolus_5s_rrna_pol3');
        modelRoot.add(pol3FiveSGrp);

        // Independent Pre-40S (Cyan) & Pre-60S (Amber) Subunit Export + R-Protein Import + 5S Delivery
        const pre40Orb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.22, 1),
          createBioPbrMaterial('protein_enzyme', {
            color: '#22D3EE',
            emissive: '#0891B2',
            emissiveIntensity: 0.6,
            isSoftwareGl,
          })
        );
        const pre60Orb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 1),
          createBioPbrMaterial('protein_enzyme', {
            color: '#F59E0B',
            emissive: '#B45309',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );
        tagPartHierarchy(pre40Orb, 'nucleolus_pre40s');
        tagPartHierarchy(pre60Orb, 'nucleolus_pre60s');

        const fiveSOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10),
          createBioPbrMaterial('nucleic_acid', {
            color: '#C084FC',
            emissive: '#9333EA',
            emissiveIntensity: 0.6,
            isSoftwareGl,
          })
        );
        const rProteinImport = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 12, 10),
          createBioPbrMaterial('storage_granule', {
            color: '#F472B6',
            emissive: '#BE185D',
            emissiveIntensity: 0.45,
            isSoftwareGl,
          })
        );
        modelRoot.add(pre40Orb, pre60Orb, fiveSOrb, rProteinImport);

        updateTimeline = (p, prm) => {
          const ranOk = prm.ranGradientActive;
          dfcGrp.rotation.z = p * Math.PI * 2;
          gcGrp.rotation.z = -p * Math.PI * 1.5;

          // Extranucleolar 5S rRNA moves from Pol III (-2.2, 1.35) into GC (-1.35, 0.25)
          const f5T = THREE.MathUtils.clamp(p / 0.65, 0, 1);
          fiveSOrb.position.set(
            THREE.MathUtils.lerp(-2.2, -1.35, f5T),
            THREE.MathUtils.lerp(1.35, 0.25, f5T),
            THREE.MathUtils.lerp(0.4, 0, f5T)
          );

          // Stage 3 R-protein import from Cytosol (+2.6) -> NPC (+0.85) -> GC (-1.35)
          const impT = THREE.MathUtils.clamp((p - 0.32) / 0.3, 0, 1);
          rProteinImport.visible = p >= 0.3 && p <= 0.72;
          rProteinImport.position.set(
            THREE.MathUtils.lerp(2.6, ranOk ? -1.35 : 0.85, impT),
            0.78,
            0
          );

          // Independent Pre-40S and Pre-60S NPC Export
          const t40 = THREE.MathUtils.clamp(p * 1.08, 0, 1);
          const t60 = THREE.MathUtils.clamp(Math.max(0, p - 0.12) * 1.14, 0, 1);
          pre40Orb.position.set(
            ranOk ? THREE.MathUtils.lerp(-2.4, 2.75, t40) : THREE.MathUtils.lerp(-2.4, 0.35, Math.min(1, t40 * 1.4)),
            0.32,
            0.12
          );
          pre60Orb.position.set(
            ranOk ? THREE.MathUtils.lerp(-2.35, 2.7, t60) : THREE.MathUtils.lerp(-2.35, 0.3, Math.min(1, t60 * 1.4)),
            -0.22,
            -0.12
          );
          cyto80S.scale.setScalar(p > 0.84 && ranOk ? 1.2 : 0.78);
        };
      } else if (pid === 'dna_replication_repair') {
        const bundle = buildP6ReplicationAndRepair3D({
          cellKind: liveRef.current.params.cellKind,
          isSoftwareGl,
        });
        bundle.parts.forEach((item) => {
          tagPartHierarchy(item.group, item.partId);
          modelRoot.add(item.group);
        });
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateTimeline = bundle.updateTimeline;
      } else if (pid === 'transcription_rna_processing') {
        const bundle = buildP7TranscriptionAndRna3D({
          cellKind: liveRef.current.params.cellKind,
          isSoftwareGl,
        });
        bundle.parts.forEach((item) => {
          tagPartHierarchy(item.group, item.partId);
          modelRoot.add(item.group);
        });
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateTimeline = bundle.updateTimeline;
      } else if (pid === 'nuclear_cell_cycle') {
        const bundle = buildP8CellCycleDynamics3D({
          cellKind: liveRef.current.params.cellKind,
          isSoftwareGl,
        });
        bundle.parts.forEach((item) => {
          tagPartHierarchy(item.group, item.partId);
          modelRoot.add(item.group);
        });
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateTimeline = bundle.updateTimeline;
      } else {
        // Wave 2 Module 7: Cell Signaling Cascade (Reception -> Smooth ER Ca2+ -> Nuclear Response)
        const isDirect = liveRef.current.params.signalingMode === 'direct_junction';
        const isPlant = liveRef.current.params.cellKind === 'plant';

        const pmGrp = new THREE.Group();
        pmGrp.position.set(-2.45, 0, 0);
        pmGrp.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 3.2, 2.2),
            createBioPbrMaterial('lipid_bilayer', {
              color: '#0EA5E9',
              transparent: true,
              opacity: 0.66,
              isSoftwareGl,
            })
          )
        );
        tagPartHierarchy(pmGrp, 'plasma_membrane');
        modelRoot.add(pmGrp);

        const recGrp = new THREE.Group();
        recGrp.position.set(-2.45, 0.25, 0);
        const recMat = createBioPbrMaterial('protein_enzyme', { color: '#F43F5E', isSoftwareGl });
        const recMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.72, 12), recMat);
        recMesh.rotation.z = Math.PI / 2;
        recGrp.add(recMesh);
        tagPartHierarchy(recGrp, isDirect ? (isPlant ? 'plasmodesmata' : 'cell_junctions') : 'pm_receptors');
        modelRoot.add(recGrp);

        const serGrp = new THREE.Group();
        serGrp.position.set(-0.2, -0.75, 0);
        for (let i = 0; i < 3; i++) {
          const tube = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.12, 1.1, 10),
            createBioPbrMaterial('lipid_bilayer', { color: '#14B8A6', isSoftwareGl })
          );
          tube.rotation.z = 0.4 * (i - 1);
          tube.position.x = (i - 1) * 0.35;
          serGrp.add(tube);
        }
        tagPartHierarchy(serGrp, 'smooth_er');
        modelRoot.add(serGrp);

        const nucGrp = new THREE.Group();
        nucGrp.position.set(2.45, 0.15, 0);
        nucGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.3, 28, 22, 0, Math.PI * 1.55),
            createBioPbrMaterial('lipid_bilayer', {
              color: '#4F46E5',
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              isSoftwareGl,
            })
          )
        );
        const targetGeneRing = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.45, 0.045, 56, 8, 2, 3),
          createBioPbrMaterial('nucleic_acid', {
            color: '#A78BFA',
            emissive: '#4C1D95',
            emissiveIntensity: 0.3,
            isSoftwareGl,
          })
        );
        nucGrp.add(targetGeneRing);
        tagPartHierarchy(nucGrp, 'nucleus');
        modelRoot.add(nucGrp);

        // Dynamic Signal Ligand + Cascade Relay + Transcription Factor
        const ligandOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 14, 12),
          createBioPbrMaterial('storage_granule', {
            color: '#FDE047',
            emissive: '#CA8A04',
            emissiveIntensity: 0.55,
            isSoftwareGl,
          })
        );
        const relayWave = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 0),
          createBioPbrMaterial('nucleic_acid', {
            color: '#22D3EE',
            emissive: '#0891B2',
            emissiveIntensity: 0.65,
            isSoftwareGl,
          })
        );
        modelRoot.add(ligandOrb, relayWave);

        updateTimeline = (p, prm) => {
          const active = prm.signalPresent;
          const direct = prm.signalingMode === 'direct_junction';
          if (direct) {
            ligandOrb.visible = false;
            relayWave.visible = true;
            relayWave.position.set(THREE.MathUtils.lerp(-3.2, 2.35, p), 0.25, 0);
            relayWave.scale.setScalar(1.0);
            (targetGeneRing.material as THREE.MeshStandardMaterial).emissiveIntensity =
              p > 0.72 ? 0.75 : 0.25;
            return;
          }

          ligandOrb.visible = active;
          if (!active) {
            relayWave.visible = false;
            (targetGeneRing.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.15;
            return;
          }

          if (p < 0.32) {
            const u = p / 0.32;
            ligandOrb.position.set(THREE.MathUtils.lerp(-3.8, -2.72, u), 0.25, 0);
            relayWave.visible = false;
            (targetGeneRing.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2;
          } else if (p < 0.72) {
            const u = (p - 0.32) / 0.4;
            ligandOrb.position.set(-2.72, 0.25, 0);
            relayWave.visible = true;
            relayWave.position.set(
              THREE.MathUtils.lerp(-2.1, 1.05, u),
              0.25 - Math.sin(u * Math.PI) * 0.85,
              0
            );
            relayWave.scale.setScalar(0.75 + u * 0.6);
            (targetGeneRing.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
          } else {
            const u = (p - 0.72) / 0.28;
            ligandOrb.position.set(-2.72, 0.25, 0);
            relayWave.visible = true;
            relayWave.position.set(THREE.MathUtils.lerp(1.05, 2.45, u), 0.15, 0);
            relayWave.scale.setScalar(1.1);
            (targetGeneRing.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.82;
          }
        };
      }

      if (updateTimeline) {
        updateTimeline(liveRef.current.progress, liveRef.current.params);
      }
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const requestRender = () => {
      if (unmounted) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (unmounted) return;
        renderDirty = false;
        if (updateTimeline) {
          updateTimeline(liveRef.current.progress, liveRef.current.params);
        }
        controls.update();
        renderer.render(scene, camera);
        const finish = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, finish, registerTimer);
        } else {
          finish();
        }
      });
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    // Raycast hover + click to inspect organelle
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let isPointerDown = false;
    let lastHoverTime = 0;
    let lastHoverX = -999;
    let lastHoverY = -999;
    let lastHoverPartId: string | null = null;

    const findHit = (cx: number, cy: number): { partId: string; rect: DOMRect } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(modelRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
        let obj: THREE.Object3D | null = hits[i].object;
        while (obj && !obj.userData.partId) obj = obj.parent;
        if (obj?.userData.partId) {
          return { partId: String(obj.userData.partId), rect };
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (isPointerDown) {
        if (lastHoverPartId !== null) {
          lastHoverPartId = null;
          setHoverInfo(null);
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 40) return;
      lastHoverTime = now;

      const hit = findHit(e.clientX, e.clientY);
      if (hit) {
        const nextX = e.clientX - hit.rect.left;
        const nextY = e.clientY - hit.rect.top;
        renderer.domElement.style.cursor = 'pointer';
        if (
          lastHoverPartId === hit.partId &&
          Math.hypot(nextX - lastHoverX, nextY - lastHoverY) < 6
        ) {
          return;
        }
        lastHoverPartId = hit.partId;
        lastHoverX = nextX;
        lastHoverY = nextY;
        setHoverInfo({
          partId: hit.partId,
          x: nextX,
          y: nextY,
          width: hit.rect.width,
          height: hit.rect.height,
        });
      } else if (lastHoverPartId !== null) {
        lastHoverPartId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
      }
    };
    const onPointerLeave = () => {
      isPointerDown = false;
      if (lastHoverPartId !== null) {
        lastHoverPartId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      isPointerDown = false;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = findHit(e.clientX, e.clientY);
      if (hit) {
        liveRef.current.onInspectOrganelle(hit.partId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let resizeRaf = 0;
    const ro = new ResizeObserver((entries) => {
      if (unmounted) return;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (unmounted) return;
        const entry = entries[0];
        const w = Math.max(Math.round(entry?.contentRect.width || container.clientWidth), 240);
        const h = Math.max(Math.round(entry?.contentRect.height || container.clientHeight), 240);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
    });
    ro.observe(container);

    controllerRef.current = { rebuildScene, requestRender };
    rebuildScene();

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      timerIds.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controllerRef.current = null;
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.rebuildScene();
  }, [processId, params.cellKind, params.signalingMode]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [progress, params]);

  const hoveredNode = useMemo(() => {
    if (!hoverInfo) return null;
    return EUKARYOTIC_STRUCTURE_REGISTRY[hoverInfo.partId] ?? null;
  }, [hoverInfo]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable in this browser environment.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040814]/90 p-6 text-center text-xs text-amber-300">
          WebGL context restoring...
        </div>
      )}

      {hoverInfo && hoveredNode && (
        <div
          className="pointer-events-none absolute z-20 w-[265px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-2.5 text-xs shadow-2xl"
          style={{
            left: `${Math.min(hoverInfo.width - 275, Math.max(12, hoverInfo.x + 14))}px`,
            top: `${Math.min(hoverInfo.height - 120, Math.max(12, hoverInfo.y + 12))}px`,
          }}
        >
          <div className="font-mono text-[10px] uppercase text-cyan-300">
            {isEn ? 'Click to Inspect Organelle' : 'Nhấn để mở giải phẫu Bào quan'}
          </div>
          <div className="mt-0.5 font-semibold text-slate-50">
            {isEn ? hoveredNode.nameEn : hoveredNode.nameVi}
          </div>
          <div className="mt-1 text-[11px] text-slate-300 line-clamp-2">
            {isEn ? hoveredNode.biologicalFunctionEn : hoveredNode.biologicalFunctionVi}
          </div>
        </div>
      )}
    </div>
  );
}
