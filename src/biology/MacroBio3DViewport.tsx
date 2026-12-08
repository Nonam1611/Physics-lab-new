import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import { ORGANISM_PROFILES } from './bioCatalog';
import {
  createCapsidFacetTextures,
  createCapsuleTextures,
  createLipidEnvelopeTextures,
  createOuterMembraneTextures,
  createPeptidoglycanTextures,
  createPlasmaMembraneTextures,
} from './bioProceduralTextures';
import {
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import type { AnatomicalPart, CameraMacroPreset, OrganismId } from './types';

interface MacroBio3DViewportProps {
  organismId: OrganismId;
  selectedPartId: string;
  onSelectPart: (partId: string) => void;
  onEnterGenomeExplorer: () => void;
  visibleParts: Record<string, boolean>;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  cameraPresetReq: { preset: CameraMacroPreset; nonce: number } | null;
  autoRotate: boolean;
}

interface AnimatedPartEntry {
  partId: string;
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  shellFade?: boolean;
  baseOpacity?: number;
  materials: THREE.MeshStandardMaterial[];
}

interface HoverState {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const _tmpVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

export function MacroBio3DViewport({
  organismId,
  selectedPartId,
  onSelectPart,
  onEnterGenomeExplorer,
  visibleParts,
  cutawayDepth,
  explodeAmount,
  cameraPresetReq,
  autoRotate,
}: MacroBio3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverState | null>(null);

  const liveRef = useRef({
    organismId,
    selectedPartId,
    hoveredPartId: null as string | null,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    onSelectPart,
    onEnterGenomeExplorer,
  });
  liveRef.current.organismId = organismId;
  liveRef.current.selectedPartId = selectedPartId;
  liveRef.current.visibleParts = visibleParts;
  liveRef.current.cutawayDepth = cutawayDepth;
  liveRef.current.explodeAmount = explodeAmount;
  liveRef.current.autoRotate = autoRotate;
  liveRef.current.onSelectPart = onSelectPart;
  liveRef.current.onEnterGenomeExplorer = onEnterGenomeExplorer;

  const controllerRef = useRef<{
    rebuildOrganism: (org: OrganismId) => void;
    applyCameraPreset: (preset: CameraMacroPreset, org: OrganismId) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [7.6, 4.2, 8.6],
      target: [0, 0.2, 0],
      minDistance: 2.5,
      maxDistance: 24,
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const anisotropy = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);

    let partEntries: AnimatedPartEntry[] = [];
    let currentCutaway = liveRef.current.cutawayDepth;
    let currentExplode = liveRef.current.explodeAmount;
    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let nucleoidMeshGroup: THREE.Object3D | null = null;
    let flagellumMeshGroup: THREE.Object3D | null = null;

    let rafId = 0;
    const timerIds: number[] = [];
    let renderBusy = false;
    let renderDirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => {
      timerIds.push(id);
    };

    const makeStdMat = (
      params: THREE.MeshStandardMaterialParameters & { cutaway?: boolean }
    ) => {
      return new THREE.MeshStandardMaterial({
        ...params,
        clippingPlanes: params.cutaway ? [clipPlane] : [],
        clipShadows: Boolean(params.cutaway),
        side: params.cutaway ? THREE.DoubleSide : (params.side ?? THREE.FrontSide),
      });
    };

    const makePhysicalMat = (
      params: THREE.MeshPhysicalMaterialParameters & { cutaway?: boolean }
    ) => {
      if (isSoftwareGl) {
        return makeStdMat(params);
      }
      return new THREE.MeshPhysicalMaterial({
        ...params,
        clippingPlanes: params.cutaway ? [clipPlane] : [],
        clipShadows: Boolean(params.cutaway),
        side: params.cutaway ? THREE.DoubleSide : (params.side ?? THREE.FrontSide),
      });
    };

    const registerPart = (
      partId: string,
      group: THREE.Group,
      explodeOffset: THREE.Vector3,
      opts?: { shellFade?: boolean; baseOpacity?: number }
    ) => {
      const mats: THREE.MeshStandardMaterial[] = [];
      group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = !isSoftwareGl && !opts?.shellFade;
          m.receiveShadow = !isSoftwareGl;
          if (Array.isArray(m.material)) {
            m.material.forEach((mm) => {
              if (mm instanceof THREE.MeshStandardMaterial) {
                mm.userData.origEmissive = mm.emissive.getHex();
                mats.push(mm);
              }
            });
          } else if (m.material instanceof THREE.MeshStandardMaterial) {
            m.material.userData.origEmissive = m.material.emissive.getHex();
            mats.push(m.material);
          }
        }
      });
      tagPartHierarchy(group, partId);
      partEntries.push({
        partId,
        group,
        basePos: group.position.clone(),
        explodeOffset,
        shellFade: opts?.shellFade,
        baseOpacity: opts?.baseOpacity ?? 1,
        materials: mats,
      });
      modelRoot.add(group);
    };

    const buildEColi = () => {
      const capsuleTex = createCapsuleTextures(anisotropy);
      const outerTex = createOuterMembraneTextures(anisotropy);
      const peptidoTex = createPeptidoglycanTextures(anisotropy);
      const plasmaTex = createPlasmaMembraneTextures(anisotropy);
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);

      // 1. Hydrated Polysaccharide Capsule (outer translucent gel sheath with physical sheen)
      const capsuleGrp = new THREE.Group();
      const capsuleMat = makePhysicalMat({
        color: '#10B981',
        map: capsuleTex.map,
        bumpMap: capsuleTex.bumpMap,
        bumpScale: 0.032,
        transparent: true,
        opacity: 0.17,
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
        depthWrite: false,
        cutaway: true,
      });
      const capsuleMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.48, 3.6, 22, 36),
        capsuleMat
      );
      capsuleMesh.rotation.z = Math.PI / 2;
      capsuleMesh.renderOrder = 4;
      capsuleGrp.add(capsuleMesh);
      registerPart('capsule', capsuleGrp, new THREE.Vector3(0, 1.38, 0), {
        shellFade: true,
        baseOpacity: 0.17,
      });

      // 2. Gram-negative Outer Membrane + Trimeric OmpF/OmpC Porins + LPS O-antigen bristles
      const outerMemGrp = new THREE.Group();
      const outerMemMat = makePhysicalMat({
        color: '#0D9488',
        map: outerTex.map,
        bumpMap: outerTex.bumpMap,
        bumpScale: 0.048,
        transparent: true,
        opacity: 0.58,
        roughness: 0.4,
        metalness: 0.1,
        clearcoat: 0.2,
        depthWrite: false,
        cutaway: true,
      });
      const outerMemMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.32, 3.55, 22, 36),
        outerMemMat
      );
      outerMemMesh.rotation.z = Math.PI / 2;
      outerMemMesh.renderOrder = 3;
      outerMemGrp.add(outerMemMesh);

      // Trimeric β-barrel Porin channels embedded on outer membrane
      const porinCount = 26;
      const porinGeo = new THREE.CylinderGeometry(0.068, 0.075, 0.07, 12, 1, true);
      const porinMat = makeStdMat({
        color: '#5EEAD4',
        emissive: '#0F766E',
        emissiveIntensity: 0.25,
        roughness: 0.32,
        metalness: 0.35,
        side: THREE.DoubleSide,
        cutaway: true,
      });
      const porinInst = new THREE.InstancedMesh(porinGeo, porinMat, porinCount);
      for (let i = 0; i < porinCount; i++) {
        const theta = i * 2.39996 + 0.3;
        const x = ((i / porinCount) - 0.5) * 3.35;
        const ny = Math.cos(theta);
        const nz = Math.sin(theta);
        dummy.position.set(x, ny * 1.32, nz * 1.32);
        _tmpVec.set(0, ny, nz).normalize();
        dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
        dummy.scale.setScalar(0.95);
        dummy.updateMatrix();
        porinInst.setMatrixAt(i, dummy.matrix);
      }
      porinInst.instanceMatrix.needsUpdate = true;
      porinInst.computeBoundingSphere();
      outerMemGrp.add(porinInst);

      // LPS O-antigen delicate outward chain tufts on back/sides
      const lpsCount = 44;
      const lpsGeo = new THREE.CylinderGeometry(0.009, 0.014, 0.14, 5);
      lpsGeo.translate(0, 0.07, 0);
      const lpsMat = makeStdMat({
        color: '#2DD4BF',
        roughness: 0.55,
        cutaway: true,
      });
      const lpsInst = new THREE.InstancedMesh(lpsGeo, lpsMat, lpsCount);
      for (let i = 0; i < lpsCount; i++) {
        const theta = i * 2.39996 + 1.1;
        const x = ((i / lpsCount) - 0.5) * 3.5;
        const ny = Math.cos(theta);
        const nz = Math.sin(theta);
        dummy.position.set(x, ny * 1.32, nz * 1.32);
        _tmpVec.set(0, ny, nz).normalize();
        dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
        dummy.scale.setScalar(0.85 + (i % 3) * 0.15);
        dummy.updateMatrix();
        lpsInst.setMatrixAt(i, dummy.matrix);
      }
      lpsInst.instanceMatrix.needsUpdate = true;
      lpsInst.computeBoundingSphere();
      outerMemGrp.add(lpsInst);

      registerPart('outer_membrane', outerMemGrp, new THREE.Vector3(0, 0.92, 0), {
        shellFade: true,
        baseOpacity: 0.58,
      });

      // 3. Peptidoglycan Murein Lattice (textured relief lattice instead of raw wireframe)
      const peptidoGrp = new THREE.Group();
      const peptidoMat = makeStdMat({
        color: '#F59E0B',
        map: peptidoTex.map,
        bumpMap: peptidoTex.bumpMap,
        bumpScale: 0.065,
        transparent: true,
        opacity: 0.54,
        roughness: 0.5,
        metalness: 0.25,
        depthWrite: false,
        cutaway: true,
      });
      const peptidoMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.22, 3.5, 20, 32),
        peptidoMat
      );
      peptidoMesh.rotation.z = Math.PI / 2;
      peptidoMesh.renderOrder = 2;
      peptidoGrp.add(peptidoMesh);
      registerPart('peptidoglycan', peptidoGrp, new THREE.Vector3(0, 0.5, 0), {
        shellFade: true,
        baseOpacity: 0.54,
      });

      // 4. Inner Plasma Membrane + Embedded ATP Synthase / Respiratory Complexes
      const plasmaGrp = new THREE.Group();
      const plasmaMat = makePhysicalMat({
        color: '#22D3EE',
        map: plasmaTex.map,
        bumpMap: plasmaTex.bumpMap,
        bumpScale: 0.04,
        transparent: true,
        opacity: 0.5,
        roughness: 0.3,
        metalness: 0.12,
        clearcoat: 0.25,
        depthWrite: false,
        cutaway: true,
      });
      const plasmaMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.13, 3.45, 20, 32),
        plasmaMat
      );
      plasmaMesh.rotation.z = Math.PI / 2;
      plasmaMesh.renderOrder = 2;
      plasmaGrp.add(plasmaMesh);

      // Embedded F0F1-ATP synthase / permease knobs facing inward
      const atpCount = 22;
      const atpGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const atpMat = makeStdMat({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.3,
        roughness: 0.32,
        cutaway: true,
      });
      const atpInst = new THREE.InstancedMesh(atpGeo, atpMat, atpCount);
      for (let i = 0; i < atpCount; i++) {
        const theta = i * 2.39996 + 0.7;
        const x = ((i / atpCount) - 0.5) * 3.2;
        const ny = Math.cos(theta);
        const nz = Math.sin(theta);
        dummy.position.set(x, ny * 1.09, nz * 1.09);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        atpInst.setMatrixAt(i, dummy.matrix);
      }
      atpInst.instanceMatrix.needsUpdate = true;
      atpInst.computeBoundingSphere();
      plasmaGrp.add(atpInst);

      registerPart('plasma_membrane', plasmaGrp, new THREE.Vector3(0, -0.58, 0), {
        shellFade: true,
        baseOpacity: 0.5,
      });

      // 5. Cytoplasm matrix + cytosolic macromolecular granules
      const cytoGrp = new THREE.Group();
      const cytoMat = makeStdMat({
        color: '#064E3B',
        transparent: true,
        opacity: 0.26,
        roughness: 0.65,
        depthWrite: false,
        cutaway: true,
      });
      const cytoMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.05, 3.35, 16, 28),
        cytoMat
      );
      cytoMesh.rotation.z = Math.PI / 2;
      cytoMesh.renderOrder = 1;
      cytoGrp.add(cytoMesh);

      // Subtle cytosolic enzyme inclusions & glycogen/polyphosphate granules
      const granCount = 28;
      const granGeo = new THREE.IcosahedronGeometry(0.042, 0);
      const granMat = makeStdMat({
        color: '#34D399',
        transparent: true,
        opacity: 0.45,
        roughness: 0.5,
      });
      const granInst = new THREE.InstancedMesh(granGeo, granMat, granCount);
      for (let i = 0; i < granCount; i++) {
        const theta = i * 2.39996 + 0.5;
        const x = ((i / granCount) - 0.5) * 4.1;
        const rad = 0.65 + (i % 3) * 0.1;
        dummy.position.set(x, Math.cos(theta) * rad, Math.sin(theta) * rad);
        dummy.scale.setScalar(0.75 + (i % 4) * 0.22);
        dummy.updateMatrix();
        granInst.setMatrixAt(i, dummy.matrix);
      }
      granInst.instanceMatrix.needsUpdate = true;
      granInst.computeBoundingSphere();
      cytoGrp.add(granInst);

      registerPart('cytoplasm', cytoGrp, new THREE.Vector3(0, -1.04, 0), {
        shellFade: true,
        baseOpacity: 0.26,
      });

      // 6. Nucleoid (Supercoiled circular dsDNA loop + HU/IHF NAP beads, NO nuclear membrane!)
      const nucleoidGrp = new THREE.Group();
      const nucPoints: THREE.Vector3[] = [];
      const loops = 88;
      for (let i = 0; i < loops; i++) {
        const t = (i / loops) * Math.PI * 2;
        const x = Math.sin(t * 2) * 1.42 + Math.cos(t * 5) * 0.26;
        const y = Math.cos(t * 3) * 0.48 + Math.sin(t * 7) * 0.15;
        const z = Math.sin(t * 4) * 0.48 + Math.cos(t * 6) * 0.15;
        nucPoints.push(new THREE.Vector3(x, y, z));
      }
      const nucCurve = new THREE.CatmullRomCurve3(nucPoints, true);
      const nucTube = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 260, 0.068, 12, true),
        makeStdMat({
          color: '#34D399',
          emissive: '#059669',
          emissiveIntensity: 0.48,
          roughness: 0.32,
          metalness: 0.24,
        })
      );
      const nucComplementary = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 200, 0.032, 8, true),
        makeStdMat({
          color: '#67E8F9',
          emissive: '#0891B2',
          emissiveIntensity: 0.58,
          roughness: 0.28,
          metalness: 0.22,
        })
      );
      nucComplementary.rotation.x = 0.09;
      nucComplementary.position.y = 0.035;

      // Nucleoid-Associated Proteins (HU / H-NS compaction dimers)
      const napCount = 24;
      const napGeo = new THREE.SphereGeometry(0.088, 10, 10);
      const napMat = makeStdMat({
        color: '#22D3EE',
        emissive: '#0E7490',
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      });
      const napInst = new THREE.InstancedMesh(napGeo, napMat, napCount);
      for (let i = 0; i < napCount; i++) {
        const pt = nucCurve.getPointAt(i / napCount);
        dummy.position.copy(pt);
        dummy.rotation.set(i * 0.4, i * 0.7, 0);
        dummy.scale.set(1.15, 0.85, 0.9);
        dummy.updateMatrix();
        napInst.setMatrixAt(i, dummy.matrix);
      }
      napInst.instanceMatrix.needsUpdate = true;
      napInst.computeBoundingSphere();
      nucleoidGrp.add(nucTube, nucComplementary, napInst);
      nucleoidMeshGroup = nucleoidGrp;
      registerPart('nucleoid', nucleoidGrp, new THREE.Vector3(0, 0, 0.95));

      // 7. 70S Ribosomes (Dual-subunit 50S + 30S bilobed complexes)
      const riboGrp = new THREE.Group();
      const riboCount = 38;
      const geo50S = new THREE.SphereGeometry(0.062, 10, 10);
      const geo30S = new THREE.SphereGeometry(0.044, 10, 10);
      const mat50S = makeStdMat({
        color: '#F59E0B',
        emissive: '#92400E',
        emissiveIntensity: 0.28,
        roughness: 0.4,
        metalness: 0.16,
      });
      const mat30S = makeStdMat({
        color: '#FDE68A',
        emissive: '#B45309',
        emissiveIntensity: 0.2,
        roughness: 0.38,
        metalness: 0.14,
      });
      const inst50S = new THREE.InstancedMesh(geo50S, mat50S, riboCount);
      const inst30S = new THREE.InstancedMesh(geo30S, mat30S, riboCount);
      for (let i = 0; i < riboCount; i++) {
        const angle = i * 2.39996;
        const x = ((i / riboCount) - 0.5) * 4.25;
        const rad = 0.56 + (i % 4) * 0.1;
        const cx = x;
        const cy = Math.cos(angle) * rad;
        const cz = Math.sin(angle) * rad;

        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(angle, i * 0.5, 0);
        dummy.scale.set(1.15, 0.92, 0.95);
        dummy.updateMatrix();
        inst50S.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          cx + Math.cos(i) * 0.045,
          cy + 0.055,
          cz + Math.sin(i) * 0.045
        );
        dummy.scale.set(1.1, 0.8, 0.85);
        dummy.updateMatrix();
        inst30S.setMatrixAt(i, dummy.matrix);
      }
      inst50S.instanceMatrix.needsUpdate = true;
      inst30S.instanceMatrix.needsUpdate = true;
      inst50S.computeBoundingSphere();
      inst30S.computeBoundingSphere();
      riboGrp.add(inst50S, inst30S);
      registerPart('ribosomes', riboGrp, new THREE.Vector3(0, -0.32, -0.78));

      // 8. Extrachromosomal Supercoiled Plasmid DNA loop
      const plasmidGrp = new THREE.Group();
      plasmidGrp.position.set(1.58, 0.26, 0.42);
      const plasmidPts: THREE.Vector3[] = [];
      for (let i = 0; i < 40; i++) {
        const t = (i / 40) * Math.PI * 2;
        plasmidPts.push(
          new THREE.Vector3(
            Math.cos(t) * 0.25,
            Math.sin(t) * 0.22 + Math.sin(t * 2) * 0.055,
            Math.cos(t * 2) * 0.065
          )
        );
      }
      const plasmidCurve = new THREE.CatmullRomCurve3(plasmidPts, true);
      const plasmidRing = new THREE.Mesh(
        new THREE.TubeGeometry(plasmidCurve, 64, 0.03, 10, true),
        makeStdMat({
          color: '#A78BFA',
          emissive: '#6D28D9',
          emissiveIntensity: 0.42,
          roughness: 0.3,
          metalness: 0.25,
        })
      );
      plasmidRing.rotation.set(0.55, 0.35, 0.2);
      plasmidGrp.add(plasmidRing);
      registerPart('plasmid', plasmidGrp, new THREE.Vector3(1.18, 0.45, 0.95));

      // 9. Pili / Fimbriae with distal adhesin receptor tips
      const piliGrp = new THREE.Group();
      const piliCount = 28;
      const piliGeo = new THREE.CylinderGeometry(0.011, 0.022, 0.64, 6);
      piliGeo.translate(0, 0.32, 0);
      const piliTipGeo = new THREE.SphereGeometry(0.022, 6, 6);
      const piliMat = makeStdMat({ color: '#6EE7B7', roughness: 0.5, metalness: 0.12 });
      const piliTipMat = makeStdMat({
        color: '#A7F3D0',
        emissive: '#059669',
        emissiveIntensity: 0.3,
        roughness: 0.4,
      });
      const piliInst = new THREE.InstancedMesh(piliGeo, piliMat, piliCount);
      const piliTipInst = new THREE.InstancedMesh(piliTipGeo, piliTipMat, piliCount);
      for (let i = 0; i < piliCount; i++) {
        const theta = i * 2.39996;
        const x = ((i / piliCount) - 0.5) * 4.4;
        const ny = Math.cos(theta);
        const nz = Math.sin(theta);
        const lenScale = 0.85 + (i % 3) * 0.14;
        dummy.position.set(x, ny * 1.44, nz * 1.44);
        _tmpVec.set(0.16 * (i % 2 === 0 ? 1 : -1), ny, nz).normalize();
        dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
        dummy.scale.set(1, lenScale, 1);
        dummy.updateMatrix();
        piliInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, ny * 1.44, nz * 1.44).addScaledVector(_tmpVec, 0.64 * lenScale);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        piliTipInst.setMatrixAt(i, dummy.matrix);
      }
      piliInst.instanceMatrix.needsUpdate = true;
      piliTipInst.instanceMatrix.needsUpdate = true;
      piliInst.computeBoundingSphere();
      piliTipInst.computeBoundingSphere();
      piliGrp.add(piliInst, piliTipInst);
      registerPart('pili', piliGrp, new THREE.Vector3(0, 0.68, 0.58));

      // 10. Bacterial Flagellum (Basal MS/P/L anchor rings + curved hook + tapered helical whip)
      const flagGrp = new THREE.Group();
      flagGrp.position.set(-2.88, 0, 0);
      const ringMat = makeStdMat({
        color: '#F59E0B',
        roughness: 0.32,
        metalness: 0.48,
      });
      const msRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), ringMat);
      msRing.rotation.z = Math.PI / 2;
      msRing.position.x = 0.26;
      const pRing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), ringMat);
      pRing.rotation.z = Math.PI / 2;
      pRing.position.x = 0.14;
      const lRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.05, 18),
        makeStdMat({ color: '#38BDF8', roughness: 0.3, metalness: 0.5 })
      );
      lRing.rotation.z = Math.PI / 2;
      lRing.position.x = 0.02;
      const rodMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.36, 12),
        makeStdMat({ color: '#94A3B8', roughness: 0.35, metalness: 0.55 })
      );
      rodMesh.rotation.z = Math.PI / 2;
      rodMesh.position.x = 0.1;

      const fPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 54; i++) {
        const t = i / 54;
        const x = -0.06 - t * 3.55;
        const r = 0.3 * Math.sin(Math.min(1, t * 2.1) * Math.PI * 0.5);
        const y = Math.cos(t * Math.PI * 5.4) * r;
        const z = Math.sin(t * Math.PI * 5.4) * r;
        fPts.push(new THREE.Vector3(x, y, z));
      }
      const whipMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fPts), 96, 0.044, 10, false),
        makeStdMat({ color: '#22D3EE', roughness: 0.36, metalness: 0.28 })
      );
      flagGrp.add(msRing, pRing, lRing, rodMesh, whipMesh);
      flagellumMeshGroup = flagGrp;
      registerPart('flagellum', flagGrp, new THREE.Vector3(-1.35, 0, 0));
    };

    const buildPhageT4 = () => {
      const capsidTex = createCapsidFacetTextures(anisotropy);

      // 1. Prolate Icosahedral Capsid Head with hexon capsomere bump relief + penton vertex nodes
      const capsidGrp = new THREE.Group();
      capsidGrp.position.set(0, 1.55, 0);
      const capsidMat = makePhysicalMat({
        color: '#10B981',
        map: capsidTex.map,
        bumpMap: capsidTex.bumpMap,
        bumpScale: 0.06,
        transparent: true,
        opacity: 0.78,
        roughness: 0.3,
        metalness: 0.24,
        clearcoat: 0.3,
        flatShading: true,
        cutaway: true,
      });
      const icoGeo = new THREE.IcosahedronGeometry(1.18, 0);
      const capsidMesh = new THREE.Mesh(icoGeo, capsidMat);
      capsidMesh.scale.set(0.95, 1.28, 0.95);
      const wireOverlay = new THREE.LineSegments(
        new THREE.EdgesGeometry(icoGeo),
        new THREE.LineBasicMaterial({ color: '#6EE7B7', transparent: true, opacity: 0.68 })
      );
      wireOverlay.scale.copy(capsidMesh.scale).multiplyScalar(1.006);
      capsidGrp.add(capsidMesh, wireOverlay);
      registerPart('capsid', capsidGrp, new THREE.Vector3(0, 1.18, 0), {
        shellFade: true,
        baseOpacity: 0.78,
      });

      // 2. Densely Layered Toroidal-Solenoidal dsDNA Core inside prolate head
      const coreGrp = new THREE.Group();
      coreGrp.position.set(0, 1.55, 0);
      const dnaPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const y = -0.84 + u * 1.68;
        const envelope = Math.sqrt(Math.max(0.08, 1 - (y / 0.94) ** 2));
        const radius = envelope * (0.45 + 0.22 * Math.sin(u * 20));
        dnaPts.push(new THREE.Vector3(Math.cos(u * 38) * radius, y, Math.sin(u * 38) * radius));
      }
      const coreMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dnaPts), 200, 0.052, 10, false),
        makeStdMat({
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.58,
          roughness: 0.26,
          metalness: 0.24,
        })
      );
      coreGrp.add(coreMesh);
      nucleoidMeshGroup = coreGrp;
      registerPart('nucleic_core', coreGrp, new THREE.Vector3(0, 0.35, 0.98));

      // 3. Portal Collar + 6 Fibritin Collar Whiskers
      const collarGrp = new THREE.Group();
      collarGrp.position.set(0, 0.18, 0);
      const collarMat = makeStdMat({ color: '#F59E0B', roughness: 0.32, metalness: 0.45 });
      const collarDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.34, 0.14, 24),
        collarMat
      );
      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.04, 10, 24),
        makeStdMat({ color: '#FDE68A', roughness: 0.3, metalness: 0.5 })
      );
      collarRing.rotation.x = Math.PI / 2;
      collarGrp.add(collarDisc, collarRing);

      // 6 fibritin whiskers radiating outward & slightly upward
      const whiskerMat = makeStdMat({ color: '#FBBF24', roughness: 0.38, metalness: 0.25 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        const wPts = [
          new THREE.Vector3(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36),
          new THREE.Vector3(Math.cos(a) * 0.66, 0.14, Math.sin(a) * 0.66),
          new THREE.Vector3(Math.cos(a) * 0.88, 0.04, Math.sin(a) * 0.88),
        ];
        collarGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wPts), 14, 0.016, 6, false),
            whiskerMat
          )
        );
      }
      registerPart('collar', collarGrp, new THREE.Vector3(0, 0.22, 0));

      // 4. Contractile Tail Sheath (14 striated gp18 hexameric rings + inner gp19 tube)
      const tailGrp = new THREE.Group();
      tailGrp.position.set(0, -0.78, 0);
      const innerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 1.88, 18),
        makeStdMat({ color: '#38BDF8', roughness: 0.28, metalness: 0.52 })
      );
      tailGrp.add(innerTube);

      const ringGeo = new THREE.TorusGeometry(0.245, 0.056, 10, 6);
      const ringMatA = makeStdMat({ color: '#059669', roughness: 0.35, metalness: 0.34 });
      const ringMatB = makeStdMat({ color: '#10B981', roughness: 0.35, metalness: 0.34 });
      for (let r = 0; r < 14; r++) {
        const ring = new THREE.Mesh(ringGeo, r % 2 === 0 ? ringMatA : ringMatB);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = r * 0.3; // realistic helical 17.2° offset stack
        ring.position.y = 0.78 - r * 0.12;
        tailGrp.add(ring);
      }
      registerPart('tail_sheath', tailGrp, new THREE.Vector3(0, -0.35, 0));

      // 5. Hexagonal Baseplate + Wedge Pins + Central gp5 Lysozyme Needle Spike
      const baseGrp = new THREE.Group();
      baseGrp.position.set(0, -1.78, 0);
      const baseMat = makeStdMat({ color: '#F59E0B', roughness: 0.38, metalness: 0.42 });
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.2, 6), baseMat);
      const baseRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.62, 0.08, 6),
        makeStdMat({ color: '#D97706', roughness: 0.4, metalness: 0.45 })
      );
      baseRim.position.y = -0.09;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.36, 8),
        makeStdMat({ color: '#22D3EE', roughness: 0.25, metalness: 0.65 })
      );
      spike.rotation.x = Math.PI;
      spike.position.y = -0.26;
      baseGrp.add(basePlate, baseRim, spike);

      // 6 short tail pins under baseplate perimeter
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pin = new THREE.Mesh(
          new THREE.ConeGeometry(0.036, 0.2, 6),
          makeStdMat({ color: '#FDE68A', roughness: 0.35, metalness: 0.4 })
        );
        pin.rotation.x = Math.PI;
        pin.position.set(Math.cos(a) * 0.42, -0.18, Math.sin(a) * 0.42);
        baseGrp.add(pin);
      }
      registerPart('baseplate', baseGrp, new THREE.Vector3(0, -0.82, 0));

      // 6. Articulated Knee-Hinged Long Tail Fibers (gp34 + gp35 knee joint + gp36/gp37 tip)
      const fibersGrp = new THREE.Group();
      fibersGrp.position.set(0, -1.78, 0);
      const fiberMat = makeStdMat({ color: '#34D399', roughness: 0.34, metalness: 0.3 });
      const jointMat = makeStdMat({ color: '#FBBF24', roughness: 0.3, metalness: 0.45 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pHip = new THREE.Vector3(Math.cos(a) * 0.46, 0.02, Math.sin(a) * 0.46);
        const pKnee = new THREE.Vector3(Math.cos(a) * 1.15, 0.44, Math.sin(a) * 1.15);
        const pFoot = new THREE.Vector3(Math.cos(a) * 1.72, -0.42, Math.sin(a) * 1.72);
        const legMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pHip, pKnee, pFoot]), 24, 0.034, 8, false),
          fiberMat
        );
        const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), jointMat);
        kneeJoint.position.copy(pKnee);
        const receptorTip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), jointMat);
        receptorTip.position.copy(pFoot);
        fibersGrp.add(legMesh, kneeJoint, receptorTip);
      }
      registerPart('tail_fibers', fibersGrp, new THREE.Vector3(0, -1.25, 0));
    };

    const buildEnvelopedSsRnaVirus = () => {
      // High-detail cross-section matching the coronavirus diagram:
      // 3/4 textured Lipid Bilayer Envelope with thick cross-section rim + trimeric 3-lobed Spike (S) +
      // Membrane (M) + Envelope (E) viroporin rings + HE dimers + coiled +ssRNA with Nucleocapsid (N) beads.
      const R = 1.62;
      const lipidTex = createLipidEnvelopeTextures(anisotropy);
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);

      // 1. Lipid Bilayer Membrane (Outer leaflet + Inner leaflet + Cutaway Phospholipid rim wall)
      const envGrp = new THREE.Group();
      const envMat = makeStdMat({
        color: '#64748B',
        map: lipidTex.map,
        bumpMap: lipidTex.bumpMap,
        bumpScale: 0.075,
        transparent: true,
        opacity: 0.86,
        roughness: 0.62,
        metalness: 0.08,
        cutaway: true,
      });
      const envOuter = new THREE.Mesh(new THREE.SphereGeometry(R, 42, 32), envMat);
      const envInnerRim = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.88, 36, 26),
        makeStdMat({
          color: '#334155',
          map: lipidTex.map,
          bumpMap: lipidTex.bumpMap,
          bumpScale: 0.055,
          transparent: true,
          opacity: 0.78,
          roughness: 0.72,
          cutaway: true,
        })
      );
      // Interior lipid bilayer hydrophobic core shell for thick cross-section depth
      const envCoreWall = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.94, 34, 24),
        makeStdMat({
          color: '#94A3B8',
          transparent: true,
          opacity: 0.42,
          roughness: 0.8,
          cutaway: true,
        })
      );
      envGrp.add(envOuter, envCoreWall, envInnerRim);
      registerPart('lipid_envelope', envGrp, new THREE.Vector3(0, 0.45, -0.65), {
        shellFade: true,
        baseOpacity: 0.86,
      });

      const fibPoint = (idx: number, total: number, r: number) => {
        const y = 1 - (idx / (total - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = idx * 2.3999632;
        return new THREE.Vector3(Math.cos(theta) * rad * r, y * r, Math.sin(theta) * rad * r);
      };

      // 2. Spike Glycoproteins (S) - Sculpted 3-lobed homotrimeric S1 crown + S2 fusion stalk
      const spikeGrp = new THREE.Group();
      const spikeStalkGeo = new THREE.CylinderGeometry(0.048, 0.068, 0.28, 10);
      const spikeLobeGeo = new THREE.DodecahedronGeometry(0.115, 1);
      const spikeMat = makePhysicalMat({
        color: '#E11D48',
        emissive: '#881337',
        emissiveIntensity: 0.14,
        roughness: 0.36,
        metalness: 0.12,
        clearcoat: 0.25,
      });
      for (let i = 0; i < 28; i++) {
        const pos = fibPoint(i, 28, R);
        if (pos.z > 1.05 && pos.y > -0.45) continue;
        const spikeUnit = new THREE.Group();
        spikeUnit.position.copy(pos);
        spikeUnit.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());

        const stalk = new THREE.Mesh(spikeStalkGeo, spikeMat);
        stalk.position.y = 0.12;
        spikeUnit.add(stalk);

        // 3 trimeric S1 RBD lobes arranged 120° apart on top of the stalk
        for (let k = 0; k < 3; k++) {
          const ka = (k / 3) * Math.PI * 2;
          const lobe = new THREE.Mesh(spikeLobeGeo, spikeMat);
          lobe.position.set(Math.cos(ka) * 0.088, 0.34, Math.sin(ka) * 0.088);
          lobe.scale.set(0.95, 1.1, 0.95);
          spikeUnit.add(lobe);
        }
        spikeGrp.add(spikeUnit);
      }
      registerPart('spike_s', spikeGrp, new THREE.Vector3(0, 1.12, 0));

      // 3. Membrane Protein (M) - Abundant orange transmembrane triple-span dimers
      const mGrp = new THREE.Group();
      const mGeo = new THREE.CapsuleGeometry(0.055, 0.13, 6, 10);
      const mMat = makeStdMat({
        color: '#F59E0B',
        emissive: '#92400E',
        emissiveIntensity: 0.18,
        roughness: 0.36,
        metalness: 0.22,
      });
      const mInst = new THREE.InstancedMesh(mGeo, mMat, 30);
      let mIdx = 0;
      for (let i = 0; i < 38 && mIdx < 30; i++) {
        const pos = fibPoint(i + 3, 40, R + 0.02);
        if (pos.z > 1.05) continue;
        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mInst.setMatrixAt(mIdx++, dummy.matrix);
      }
      mInst.count = mIdx;
      mInst.instanceMatrix.needsUpdate = true;
      mInst.computeBoundingSphere();
      mGrp.add(mInst);
      registerPart('membrane_m', mGrp, new THREE.Vector3(-0.98, 0.26, 0));

      // 4. Envelope Protein (E) - Sparse yellow-green pentameric viroporin ring channels
      const eGrp = new THREE.Group();
      const eMat = makeStdMat({
        color: '#A3E635',
        emissive: '#4D7C0F',
        emissiveIntensity: 0.2,
        roughness: 0.34,
        metalness: 0.15,
      });
      for (let i = 0; i < 9; i++) {
        const pos = fibPoint(i * 3 + 2, 28, R + 0.03);
        if (pos.z > 0.98) continue;
        const eRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.028, 8, 5), eMat);
        eRing.position.copy(pos);
        const normal = pos.clone().normalize();
        eRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        eGrp.add(eRing);
      }
      registerPart('envelope_e', eGrp, new THREE.Vector3(0.98, -0.36, 0));

      // 5. Hemagglutinin Esterase (HE) - Paired silver-cyan surface dimers
      const heGrp = new THREE.Group();
      const heMat = makeStdMat({ color: '#E2E8F0', roughness: 0.28, metalness: 0.32 });
      for (let i = 0; i < 11; i++) {
        const pos = fibPoint(i * 2 + 5, 25, R + 0.07);
        if (pos.z > 0.92) continue;
        const dimer = new THREE.Group();
        dimer.position.copy(pos);
        dimer.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        const b1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 6, 8), heMat);
        b1.position.x = -0.038;
        const b2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 6, 8), heMat);
        b2.position.x = 0.038;
        dimer.add(b1, b2);
        heGrp.add(dimer);
      }
      registerPart('he_protein', heGrp, new THREE.Vector3(0.82, 0.86, 0));

      // 6. Helical +ssRNA Genome + Bound Nucleocapsid (N) Oligomer Beads inside cavity
      const rnpGrp = new THREE.Group();
      const rnaPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const theta = u * Math.PI * 11.5;
        const phi = u * Math.PI;
        const rad = Math.sin(phi) * 0.98;
        rnaPts.push(
          new THREE.Vector3(
            Math.cos(theta) * rad,
            Math.cos(phi) * 0.96,
            Math.sin(theta) * rad
          )
        );
      }
      const rnaCurve = new THREE.CatmullRomCurve3(rnaPts, false);
      const rnaTube = new THREE.Mesh(
        new THREE.TubeGeometry(rnaCurve, 220, 0.042, 10, false),
        makeStdMat({
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.52,
          roughness: 0.28,
        })
      );
      rnpGrp.add(rnaTube);

      const nGeo = new THREE.SphereGeometry(0.082, 10, 10);
      const nMat = makeStdMat({
        color: '#FBBF24',
        emissive: '#92400E',
        emissiveIntensity: 0.26,
        roughness: 0.38,
        metalness: 0.16,
      });
      const nBeads = 58;
      const nInst = new THREE.InstancedMesh(nGeo, nMat, nBeads);
      for (let i = 0; i < nBeads; i++) {
        const pt = rnaCurve.getPointAt(i / (nBeads - 1));
        dummy.position.copy(pt);
        dummy.rotation.set(i * 0.3, i * 0.5, 0);
        dummy.scale.set(1.1, 0.92, 0.92);
        dummy.updateMatrix();
        nInst.setMatrixAt(i, dummy.matrix);
      }
      nInst.instanceMatrix.needsUpdate = true;
      nInst.computeBoundingSphere();
      rnpGrp.add(nInst);
      nucleoidMeshGroup = rnpGrp;
      registerPart('nucleocapsid_rna', rnpGrp, new THREE.Vector3(0, 0, 1.38));
    };

    const rebuildOrganism = (org: OrganismId) => {
      nucleoidMeshGroup = null;
      flagellumMeshGroup = null;
      partEntries = [];
      liveRef.current.hoveredPartId = null;
      setHoverInfo(null);
      disposeObjectTree(modelRoot);
      modelRoot.clear();

      if (org === 'ecoli') buildEColi();
      else if (org === 'phage_t4') buildPhageT4();
      else buildEnvelopedSsRnaVirus();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const applyCameraPreset = (preset: CameraMacroPreset, org: OrganismId) => {
      if (preset === 'nucleoid_focus') {
        animCamPos =
          org === 'phage_t4'
            ? new THREE.Vector3(2.4, 2.1, 3.0)
            : new THREE.Vector3(2.6, 1.3, 3.3);
        animCamTarget =
          org === 'phage_t4'
            ? new THREE.Vector3(0, 1.45, 0)
            : new THREE.Vector3(0, 0, 0);
      } else if (preset === 'cutaway') {
        animCamPos = new THREE.Vector3(0.4, 1.8, 7.6);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'front') {
        animCamPos = new THREE.Vector3(0, 0.4, 8.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'top') {
        animCamPos = new THREE.Vector3(0.1, 9.2, 0.6);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else {
        animCamPos =
          org === 'ecoli'
            ? new THREE.Vector3(6.2, 3.4, 7.2)
            : new THREE.Vector3(5.8, 3.2, 6.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      }
      requestRender();
    };

    const updateFrameVisuals = (dt: number) => {
      const state = liveRef.current;
      let stillDamping = false;

      if (Math.abs(currentCutaway - state.cutawayDepth) > 0.002) {
        currentCutaway = THREE.MathUtils.damp(currentCutaway, state.cutawayDepth, 8, dt);
        stillDamping = true;
      } else {
        currentCutaway = state.cutawayDepth;
      }

      if (Math.abs(currentExplode - state.explodeAmount) > 0.002) {
        currentExplode = THREE.MathUtils.damp(currentExplode, state.explodeAmount, 8, dt);
        stillDamping = true;
      } else {
        currentExplode = state.explodeAmount;
      }

      clipPlane.constant = THREE.MathUtils.lerp(4.0, 0.05, currentCutaway);

      partEntries.forEach((entry) => {
        const isVis = state.visibleParts[entry.partId] !== false;
        entry.group.visible = isVis;
        if (!isVis) return;

        _tmpVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, currentExplode);
        entry.group.position.copy(_tmpVec);

        const isSelected = state.selectedPartId === entry.partId;
        const isHovered = state.hoveredPartId === entry.partId;
        entry.materials.forEach((mat) => {
          if (entry.shellFade && entry.baseOpacity !== undefined) {
            mat.opacity =
              entry.baseOpacity *
              (currentCutaway > 0.1 ? THREE.MathUtils.lerp(1, 0.55, currentCutaway) : 1);
          }
          const orig = (mat.userData.origEmissive as number | undefined) ?? 0x000000;
          mat.emissive.setHex(orig);
          if (isHovered && !isSelected) {
            _tmpColor.set('#22D3EE');
            mat.emissive.lerp(_tmpColor, 0.36);
          } else if (isSelected) {
            _tmpColor.set('#10B981');
            mat.emissive.lerp(_tmpColor, 0.45);
          }
        });
      });

      if (state.autoRotate && !isSoftwareGl) {
        modelRoot.rotation.y += dt * 0.25;
      }
      if (flagellumMeshGroup && !isSoftwareGl) {
        flagellumMeshGroup.rotation.x += dt * 1.4;
      }
      if (nucleoidMeshGroup && state.autoRotate && !isSoftwareGl) {
        nucleoidMeshGroup.rotation.y -= dt * 0.12;
      }

      if (animCamPos && animCamTarget) {
        const k = 1 - Math.exp(-7 * dt);
        camera.position.lerp(animCamPos, k);
        controls.target.lerp(animCamTarget, k);
        if (camera.position.distanceTo(animCamPos) < 0.04) {
          animCamPos = null;
          animCamTarget = null;
        } else {
          stillDamping = true;
        }
      }

      controls.update();
      return stillDamping || (!isSoftwareGl && state.autoRotate);
    };

    const renderFrame = (dt: number) => {
      const keepAnimating = updateFrameVisuals(dt);
      renderer.render(scene, camera);
      return keepAnimating;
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
        const keepGoing = renderFrame(0.016);
        const finish = () => {
          renderBusy = false;
          if (renderDirty || keepGoing) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, finish, registerTimer);
        } else {
          finish();
        }
      });
    };

    const onControlStart = () => {
      animCamPos = null;
      animCamTarget = null;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting for both Hover Callout Tooltips and Click Selection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let isPointerDown = false;
    let lastHoverTime = 0;

    const findHitPartId = (clientX: number, clientY: number): { partId: string; rect: DOMRect } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(modelRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
        // Respect active cutaway clipping plane so clipped front shell polygons don't block hidden interior hits
        if (clipPlane.distanceToPoint(hits[i].point) < -0.02) {
          const m = hits[i].object as THREE.Mesh;
          const mat = Array.isArray(m.material) ? m.material[0] : m.material;
          if (mat && mat.clippingPlanes && mat.clippingPlanes.length > 0) {
            continue;
          }
        }
        let obj: THREE.Object3D | null = hits[i].object;
        while (obj && !obj.userData.partId) {
          obj = obj.parent;
        }
        if (obj?.userData.partId && obj.visible !== false) {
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
        if (liveRef.current.hoveredPartId !== null) {
          liveRef.current.hoveredPartId = null;
          setHoverInfo(null);
          requestRender();
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 32) return;
      lastHoverTime = now;

      const hit = findHitPartId(e.clientX, e.clientY);
      if (hit) {
        const prev = liveRef.current.hoveredPartId;
        liveRef.current.hoveredPartId = hit.partId;
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({
          partId: hit.partId,
          x: e.clientX - hit.rect.left,
          y: e.clientY - hit.rect.top,
          width: hit.rect.width,
          height: hit.rect.height,
        });
        if (prev !== hit.partId) requestRender();
      } else if (liveRef.current.hoveredPartId !== null) {
        liveRef.current.hoveredPartId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
        requestRender();
      }
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      if (liveRef.current.hoveredPartId !== null) {
        liveRef.current.hoveredPartId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
        requestRender();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      isPointerDown = false;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = findHitPartId(e.clientX, e.clientY);
      if (hit) {
        liveRef.current.onSelectPart(hit.partId);
        requestRender();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      const hit = findHitPartId(e.clientX, e.clientY);
      if (!hit) return;
      const orgProfile = ORGANISM_PROFILES[liveRef.current.organismId];
      const partMeta = orgProfile.parts.find((p) => p.id === hit.partId);
      if (partMeta?.isGenomeTrigger) {
        liveRef.current.onEnterGenomeExplorer();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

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

    controllerRef.current = { rebuildOrganism, applyCameraPreset, requestRender };
    rebuildOrganism(liveRef.current.organismId);
    applyCameraPreset('isometric', liveRef.current.organismId);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      timerIds.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      controllerRef.current = null;
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.rebuildOrganism(organismId);
    controllerRef.current?.applyCameraPreset('isometric', organismId);
  }, [organismId]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [selectedPartId, visibleParts, cutawayDepth, explodeAmount, autoRotate]);

  useEffect(() => {
    if (cameraPresetReq) {
      controllerRef.current?.applyCameraPreset(cameraPresetReq.preset, organismId);
    }
  }, [cameraPresetReq, organismId]);

  const hoveredPart: AnatomicalPart | null = useMemo(() => {
    if (!hoverInfo) return null;
    return ORGANISM_PROFILES[organismId].parts.find((p) => p.id === hoverInfo.partId) ?? null;
  }, [hoverInfo, organismId]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable in this browser environment.
      </div>
    );
  }

  // Clamp tooltip position safely inside viewport bounds
  const tooltipW = 310;
  const tooltipH = 210;
  let tipLeft = 16;
  let tipTop = 16;
  if (hoverInfo) {
    tipLeft =
      hoverInfo.x + 18 + tooltipW > hoverInfo.width
        ? Math.max(12, hoverInfo.x - tooltipW - 14)
        : hoverInfo.x + 18;
    tipTop =
      hoverInfo.y + 16 + tooltipH > hoverInfo.height
        ? Math.max(12, hoverInfo.height - tooltipH - 14)
        : Math.max(12, hoverInfo.y + 12);
  }

  return (
    <div className="relative h-full w-full select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Solid High-Contrast Floating Anatomical Hover Callout (Zero backdrop-blur for smooth WebGL) */}
      {hoverInfo && hoveredPart && (
        <div
          className="pointer-events-none absolute z-20 w-[310px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-3 text-xs shadow-2xl"
          style={{ left: `${tipLeft}px`, top: `${tipTop}px` }}
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-1.5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                {isEn ? hoveredPart.categoryLabelEn : hoveredPart.categoryLabelVi}
              </div>
              <div className="mt-0.5 text-[13px] font-semibold text-slate-50 leading-snug">
                {isEn ? hoveredPart.nameEn : hoveredPart.nameVi}
              </div>
            </div>
            {hoveredPart.isGenomeTrigger && (
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-300 shrink-0">
                GENOME
              </span>
            )}
          </div>

          <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold text-emerald-300">
                {isEn ? 'Composition: ' : 'Thành phần: '}
              </span>
              <span className="text-slate-200">
                {isEn ? hoveredPart.compositionEn : hoveredPart.compositionVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-cyan-300">
                {isEn ? 'Function: ' : 'Chức năng: '}
              </span>
              <span className="text-slate-200">
                {isEn ? hoveredPart.functionSummaryEn : hoveredPart.functionSummaryVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-amber-300">
                {isEn ? 'Features: ' : 'Đặc điểm: '}
              </span>
              <span className="text-slate-300">
                {isEn ? hoveredPart.keyFeaturesEn : hoveredPart.keyFeaturesVi}
              </span>
            </div>
          </div>

          <div className="mt-2 border-t border-slate-800/80 pt-1 font-mono text-[10px] text-slate-400">
            {hoveredPart.isGenomeTrigger
              ? isEn
                ? 'Click to lock · Double-click to zoom Genome 3D'
                : 'Nhấn để chọn · Nhấn đúp để mở Genome 3D'
              : isEn
                ? 'Click to lock structure details'
                : 'Nhấn chuột để khóa thông tin cấu trúc'}
          </div>
        </div>
      )}
    </div>
  );
}
