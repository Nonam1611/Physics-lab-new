import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import { ORGANISM_PROFILES } from './bioCatalog';
import {
  createCapsidFacetTextures,
  createCapsuleTextures,
  createGramPositiveWallTextures,
  createLipidEnvelopeTextures,
  createOuterMembraneTextures,
  createPeptidoglycanTextures,
  createPlasmaMembraneTextures,
  createProteinSurfaceBumpMap,
  createStorageGranuleTextures,
} from './bioProceduralTextures';
import {
  computeObjectFocusFraming,
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
  type BioPbrPreset,
} from './threeStageHelper';
import type {
  AnatomicalPart,
  CameraMacroPreset,
  GramComparisonMode,
  GramStainType,
  OrganismId,
  ProkaryoteMorphology,
} from './types';

interface MacroBio3DViewportProps {
  organismId: OrganismId;
  selectedPartId: string;
  onSelectPart: (partId: string) => void;
  onEnterGenomeExplorer: () => void;
  visibleParts: Record<string, boolean>;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  cameraPresetReq: { preset: CameraMacroPreset; nonce: number } | null;
  focusPartReq?: { partId: string; nonce: number } | null;
  autoRotate: boolean;
  morphology?: ProkaryoteMorphology;
  gramType?: GramStainType;
  gramComparisonMode?: GramComparisonMode;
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
  focusPartReq,
  autoRotate,
  morphology = 'bacillus',
  gramType = 'gram_negative',
  gramComparisonMode = 'single',
}: MacroBio3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverState | null>(null);
  const [scaleReadout, setScaleReadout] = useState<{ barLabel: string; magLabel: string; barPx: number }>({
    barLabel: '1 µm',
    magLabel: '~25,000×',
    barPx: 68,
  });

  const liveRef = useRef({
    organismId,
    selectedPartId,
    hoveredPartId: null as string | null,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    morphology,
    gramType,
    gramComparisonMode,
    onSelectPart,
    onEnterGenomeExplorer,
  });
  liveRef.current.organismId = organismId;
  liveRef.current.selectedPartId = selectedPartId;
  liveRef.current.visibleParts = visibleParts;
  liveRef.current.cutawayDepth = cutawayDepth;
  liveRef.current.explodeAmount = explodeAmount;
  liveRef.current.autoRotate = autoRotate;
  liveRef.current.morphology = morphology;
  liveRef.current.gramType = gramType;
  liveRef.current.gramComparisonMode = gramComparisonMode;
  liveRef.current.onSelectPart = onSelectPart;
  liveRef.current.onEnterGenomeExplorer = onEnterGenomeExplorer;

  const controllerRef = useRef<{
    rebuildScene: () => void;
    applyCameraPreset: (preset: CameraMacroPreset) => void;
    focusOnPart: (partId: string) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [7.6, 4.2, 8.6],
      target: [0, 0.1, 0],
      minDistance: 2.3,
      maxDistance: 26,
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
    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);

    let partEntries: AnimatedPartEntry[] = [];
    let currentCutaway = liveRef.current.cutawayDepth;
    let currentExplode = liveRef.current.explodeAmount;
    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let nucleoidMeshGroups: THREE.Object3D[] = [];
    let flagellumMeshGroups: THREE.Object3D[] = [];

    let rafId = 0;
    const timerIds: number[] = [];
    let renderBusy = false;
    let renderDirty = false;
    let unmounted = false;
    let lastScaleUpdateTs = 0;
    let lastScaleReadout = { barLabel: '', magLabel: '', barPx: -1 };
    let entryVisualCache = new Map<
      string,
      { selected: boolean; hovered: boolean; opacityMult: number }
    >();

    const registerTimer = (id: number) => {
      timerIds.push(id);
    };

    const makePbr = (
      preset: BioPbrPreset,
      params: THREE.MeshPhysicalMaterialParameters & { cutaway?: boolean }
    ) =>
      createBioPbrMaterial(preset, {
        ...params,
        clipPlanes: [clipPlane],
        isSoftwareGl,
      });

    const registerPart = (
      partId: string,
      group: THREE.Group,
      explodeOffset: THREE.Vector3,
      opts?: { shellFade?: boolean; baseOpacity?: number; attachTo?: THREE.Group }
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
      (opts?.attachTo ?? modelRoot).add(group);
    };

    const buildProkaryoteUnit = (
      parentGroup: THREE.Group,
      unitMorphology: ProkaryoteMorphology,
      unitGram: GramStainType,
      isCompactSideBySide: boolean
    ) => {
      const capsuleTex = createCapsuleTextures(anisotropy);
      const outerTex = createOuterMembraneTextures(anisotropy);
      const peptidoTex = createPeptidoglycanTextures(anisotropy);
      const gramPosTex = createGramPositiveWallTextures(anisotropy);
      const plasmaTex = createPlasmaMembraneTextures(anisotropy);
      const granTex = createStorageGranuleTextures(anisotropy);
      const proteinBump = createProteinSurfaceBumpMap(anisotropy);
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);

      const isGramPos = unitGram === 'gram_positive';
      const isCoccus = unitMorphology === 'coccus';
      const isSpirillum = unitMorphology === 'spirillum';

      // Helper for Bacillus vs Coccus capsule/sphere geometry
      const makeShellGeo = (radius: number, length: number, segU = 22, segV = 34) => {
        if (isCoccus) {
          return new THREE.SphereGeometry(radius * 1.18, segV, segU);
        }
        return new THREE.CapsuleGeometry(radius, length, segU, segV);
      };

      // Helper for Spirillum helical backbone path
      const spirillumCurve = isSpirillum
        ? (() => {
            const pts: THREE.Vector3[] = [];
            const segs = 56;
            for (let i = 0; i <= segs; i++) {
              const t = i / segs;
              const x = (t - 0.5) * 5.2;
              const angle = t * Math.PI * 3.4;
              const amp = 0.62 * Math.sin(t * Math.PI * 0.8 + 0.3);
              pts.push(new THREE.Vector3(x, Math.cos(angle) * amp, Math.sin(angle) * amp));
            }
            return new THREE.CatmullRomCurve3(pts);
          })()
        : null;

      const makeBodyGeo = (radius: number, rodLen: number, segU = 22, segV = 34) => {
        if (spirillumCurve) {
          return new THREE.TubeGeometry(spirillumCurve, 76, radius * 0.68, 22, false);
        }
        return makeShellGeo(radius, rodLen, segU, segV);
      };

      const orientBodyMesh = (mesh: THREE.Mesh) => {
        if (!isCoccus && !isSpirillum) {
          mesh.rotation.z = Math.PI / 2;
        }
      };

      // 1. Hydrated Polysaccharide Capsule (strain-dependent)
      const capsuleGrp = new THREE.Group();
      const capsuleMat = makePbr('capsule_gel', {
        color: '#10B981',
        map: capsuleTex.map,
        bumpMap: capsuleTex.bumpMap,
        bumpScale: 0.032,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        cutaway: true,
      });
      const capsuleMesh = new THREE.Mesh(makeBodyGeo(1.52, 3.62, 20, 32), capsuleMat);
      orientBodyMesh(capsuleMesh);
      capsuleMesh.renderOrder = 5;
      capsuleGrp.add(capsuleMesh);
      registerPart('capsule', capsuleGrp, new THREE.Vector3(0, 1.35, 0), {
        shellFade: true,
        baseOpacity: 0.16,
        attachTo: parentGroup,
      });

      // 2. Gram-Negative Outer Membrane (Strictly EXCLUDED for Gram-Positive!)
      if (!isGramPos) {
        const outerMemGrp = new THREE.Group();
        const outerMemMat = makePbr('lipid_bilayer', {
          color: '#0D9488',
          map: outerTex.map,
          bumpMap: outerTex.bumpMap,
          bumpScale: 0.052,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          cutaway: true,
        });
        const outerOuter = new THREE.Mesh(makeBodyGeo(1.36, 3.55, 22, 34), outerMemMat);
        orientBodyMesh(outerOuter);
        outerOuter.renderOrder = 4;

        // Inner leaflet face for visible cross-section bilayer thickness
        const outerInner = new THREE.Mesh(
          makeBodyGeo(1.31, 3.52, 18, 28),
          makePbr('lipid_bilayer', {
            color: '#115E59',
            transparent: true,
            opacity: 0.44,
            depthWrite: false,
            cutaway: true,
          })
        );
        orientBodyMesh(outerInner);
        outerInner.renderOrder = 3;
        outerMemGrp.add(outerOuter, outerInner);

        // Trimeric Porin β-barrel channels + LPS O-antigen tufts (on Bacillus/Coccus)
        if (!isSpirillum) {
          const surfaceR = isCoccus ? 1.36 * 1.18 : 1.36;
          const porinCount = isCompactSideBySide ? 16 : 26;
          const porinGeo = new THREE.CylinderGeometry(0.068, 0.075, 0.085, 12, 1, true);
          const porinMat = makePbr('protein_enzyme', {
            color: '#5EEAD4',
            emissive: '#0F766E',
            emissiveIntensity: 0.25,
            side: THREE.DoubleSide,
            cutaway: true,
          });
          const porinInst = new THREE.InstancedMesh(porinGeo, porinMat, porinCount);
          for (let i = 0; i < porinCount; i++) {
            const theta = i * 2.39996 + 0.3;
            const u = (i / porinCount - 0.5) * (isCoccus ? 1.55 : 3.25);
            if (isCoccus) {
              const phi = Math.acos(Math.max(-0.92, Math.min(0.92, u)));
              const pos = new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * surfaceR,
                Math.cos(phi) * surfaceR,
                Math.sin(theta) * Math.sin(phi) * surfaceR
              );
              dummy.position.copy(pos);
              dummy.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
            } else {
              const ny = Math.cos(theta);
              const nz = Math.sin(theta);
              dummy.position.set(u, ny * surfaceR, nz * surfaceR);
              _tmpVec.set(0, ny, nz).normalize();
              dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
            }
            dummy.scale.setScalar(0.95);
            dummy.updateMatrix();
            porinInst.setMatrixAt(i, dummy.matrix);
          }
          porinInst.instanceMatrix.needsUpdate = true;
          porinInst.computeBoundingSphere();
          outerMemGrp.add(porinInst);

          const lpsCount = isCompactSideBySide ? 26 : 42;
          const lpsGeo = new THREE.CylinderGeometry(0.009, 0.015, 0.14, 5);
          lpsGeo.translate(0, 0.07, 0);
          const lpsMat = makePbr('capsule_gel', { color: '#2DD4BF', cutaway: true });
          const lpsInst = new THREE.InstancedMesh(lpsGeo, lpsMat, lpsCount);
          for (let i = 0; i < lpsCount; i++) {
            const theta = i * 2.39996 + 1.1;
            const u = (i / lpsCount - 0.5) * (isCoccus ? 1.65 : 3.45);
            if (isCoccus) {
              const phi = Math.acos(Math.max(-0.92, Math.min(0.92, u)));
              const pos = new THREE.Vector3(
                Math.cos(theta) * Math.sin(phi) * surfaceR,
                Math.cos(phi) * surfaceR,
                Math.sin(theta) * Math.sin(phi) * surfaceR
              );
              dummy.position.copy(pos);
              dummy.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
            } else {
              const ny = Math.cos(theta);
              const nz = Math.sin(theta);
              dummy.position.set(u, ny * surfaceR, nz * surfaceR);
              _tmpVec.set(0, ny, nz).normalize();
              dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
            }
            dummy.scale.setScalar(0.85 + (i % 3) * 0.15);
            dummy.updateMatrix();
            lpsInst.setMatrixAt(i, dummy.matrix);
          }
          lpsInst.instanceMatrix.needsUpdate = true;
          lpsInst.computeBoundingSphere();
          outerMemGrp.add(lpsInst);
        }

        registerPart('outer_membrane', outerMemGrp, new THREE.Vector3(0, 0.94, 0), {
          shellFade: true,
          baseOpacity: 0.56,
          attachTo: parentGroup,
        });
      }

      // 3. Peptidoglycan Cell Wall (THIN ~2-7 nm periplasmic in Gram- vs THICK ~20-80 nm exposed + Teichoic Acid in Gram+)
      const peptidoGrp = new THREE.Group();
      const wallOuterR = isGramPos ? 1.38 : 1.24;
      const wallInnerR = isGramPos ? 1.18 : 1.19;
      const wallMap = isGramPos ? gramPosTex : peptidoTex;
      const peptidoMat = makePbr('peptidoglycan', {
        color: isGramPos ? '#A78BFA' : '#F59E0B',
        map: wallMap.map,
        bumpMap: wallMap.bumpMap,
        bumpScale: isGramPos ? 0.085 : 0.06,
        transparent: true,
        opacity: isGramPos ? 0.68 : 0.54,
        depthWrite: false,
        cutaway: true,
      });
      const peptidoOuter = new THREE.Mesh(makeBodyGeo(wallOuterR, 3.52, 20, 32), peptidoMat);
      orientBodyMesh(peptidoOuter);
      peptidoOuter.renderOrder = 3;
      peptidoGrp.add(peptidoOuter);

      // Thick cross-section inner wall surface (clearly highlights wall thickness in Gram+ vs Gram-)
      const peptidoInner = new THREE.Mesh(
        makeBodyGeo(wallInnerR, 3.46, 18, 28),
        makePbr('peptidoglycan', {
          color: isGramPos ? '#6D28D9' : '#B45309',
          map: wallMap.map,
          bumpMap: wallMap.bumpMap,
          bumpScale: 0.05,
          transparent: true,
          opacity: isGramPos ? 0.62 : 0.42,
          depthWrite: false,
          cutaway: true,
        })
      );
      orientBodyMesh(peptidoInner);
      peptidoInner.renderOrder = 2;
      peptidoGrp.add(peptidoInner);

      // Teichoic Acid & Lipoteichoic Acid chains unique to Gram-Positive Peptidoglycan wall
      if (isGramPos && !isSpirillum) {
        const teiCount = isCompactSideBySide ? 24 : 38;
        const surfaceR = isCoccus ? wallOuterR * 1.18 : wallOuterR;
        const teiGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.2, 6);
        teiGeo.translate(0, 0.02, 0);
        const teiMat = makePbr('protein_enzyme', {
          color: '#DDD6FE',
          emissive: '#6D28D9',
          emissiveIntensity: 0.25,
          cutaway: true,
        });
        const teiInst = new THREE.InstancedMesh(teiGeo, teiMat, teiCount);
        for (let i = 0; i < teiCount; i++) {
          const theta = i * 2.39996 + 0.6;
          const u = (i / teiCount - 0.5) * (isCoccus ? 1.55 : 3.3);
          if (isCoccus) {
            const phi = Math.acos(Math.max(-0.92, Math.min(0.92, u)));
            const pos = new THREE.Vector3(
              Math.cos(theta) * Math.sin(phi) * surfaceR,
              Math.cos(phi) * surfaceR,
              Math.sin(theta) * Math.sin(phi) * surfaceR
            );
            dummy.position.copy(pos);
            dummy.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
          } else {
            const ny = Math.cos(theta);
            const nz = Math.sin(theta);
            dummy.position.set(u, ny * surfaceR, nz * surfaceR);
            _tmpVec.set(0, ny, nz).normalize();
            dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
          }
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          teiInst.setMatrixAt(i, dummy.matrix);
        }
        teiInst.instanceMatrix.needsUpdate = true;
        teiInst.computeBoundingSphere();
        peptidoGrp.add(teiInst);
      }

      registerPart('peptidoglycan', peptidoGrp, new THREE.Vector3(0, 0.5, 0), {
        shellFade: true,
        baseOpacity: isGramPos ? 0.68 : 0.54,
        attachTo: parentGroup,
      });

      // 4. Plasma Membrane + Embedded F0F1-ATPase & Respiratory Complexes
      const plasmaGrp = new THREE.Group();
      const plasmaMat = makePbr('lipid_bilayer', {
        color: '#22D3EE',
        map: plasmaTex.map,
        bumpMap: plasmaTex.bumpMap,
        bumpScale: 0.042,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        cutaway: true,
      });
      const plasmaMesh = new THREE.Mesh(makeBodyGeo(1.13, 3.42, 20, 32), plasmaMat);
      orientBodyMesh(plasmaMesh);
      plasmaMesh.renderOrder = 2;
      plasmaGrp.add(plasmaMesh);

      if (!isSpirillum) {
        const atpCount = isCompactSideBySide ? 14 : 22;
        const innerR = isCoccus ? 1.09 * 1.18 : 1.09;
        const atpGeo = new THREE.SphereGeometry(0.052, 8, 8);
        const atpMat = makePbr('protein_enzyme', {
          color: '#38BDF8',
          emissive: '#0284C7',
          emissiveIntensity: 0.28,
          cutaway: true,
        });
        const atpInst = new THREE.InstancedMesh(atpGeo, atpMat, atpCount);
        for (let i = 0; i < atpCount; i++) {
          const theta = i * 2.39996 + 0.7;
          const u = (i / atpCount - 0.5) * (isCoccus ? 1.45 : 3.1);
          if (isCoccus) {
            const phi = Math.acos(Math.max(-0.9, Math.min(0.9, u)));
            dummy.position.set(
              Math.cos(theta) * Math.sin(phi) * innerR,
              Math.cos(phi) * innerR,
              Math.sin(theta) * Math.sin(phi) * innerR
            );
          } else {
            dummy.position.set(u, Math.cos(theta) * innerR, Math.sin(theta) * innerR);
          }
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          atpInst.setMatrixAt(i, dummy.matrix);
        }
        atpInst.instanceMatrix.needsUpdate = true;
        atpInst.computeBoundingSphere();
        plasmaGrp.add(atpInst);
      }

      registerPart('plasma_membrane', plasmaGrp, new THREE.Vector3(0, -0.58, 0), {
        shellFade: true,
        baseOpacity: 0.48,
        attachTo: parentGroup,
      });

      // 5. Cytosol (Cytoplasmic Matrix)
      const cytoGrp = new THREE.Group();
      const cytoMat = makePbr('capsule_gel', {
        color: '#064E3B',
        transparent: true,
        opacity: 0.22,
        roughness: 0.65,
        metalness: 0.02,
        clearcoat: 0.1,
        depthWrite: false,
        cutaway: true,
      });
      const cytoMesh = new THREE.Mesh(makeBodyGeo(1.04, 3.34, 16, 28), cytoMat);
      orientBodyMesh(cytoMesh);
      cytoMesh.renderOrder = 1;
      cytoGrp.add(cytoMesh);

      registerPart('cytoplasm', cytoGrp, new THREE.Vector3(0, -1.04, 0), {
        shellFade: true,
        baseOpacity: 0.22,
        attachTo: parentGroup,
      });

      // Helper to scatter cytosolic structures safely inside Coccus, Bacillus, or Spirillum
      const placeInCytoplasm = (index: number, total: number, radialFrac: number): THREE.Vector3 => {
        if (spirillumCurve) {
          const u = 0.08 + (index / Math.max(1, total - 1)) * 0.84;
          const pt = spirillumCurve.getPointAt(u);
          const a = index * 2.39996;
          return pt.add(new THREE.Vector3(0, Math.cos(a) * 0.34 * radialFrac, Math.sin(a) * 0.34 * radialFrac));
        }
        if (isCoccus) {
          const y = (1 - (index / Math.max(1, total - 1)) * 2) * 0.82;
          const rSlice = Math.sqrt(Math.max(0.05, 1 - (y / 0.92) ** 2)) * 0.88 * radialFrac;
          const a = index * 2.39996;
          return new THREE.Vector3(Math.cos(a) * rSlice, y, Math.sin(a) * rSlice);
        }
        const x = (index / Math.max(1, total - 1) - 0.5) * 4.1;
        const a = index * 2.39996;
        const r = (0.48 + (index % 3) * 0.14) * radialFrac;
        return new THREE.Vector3(x, Math.cos(a) * r, Math.sin(a) * r);
      };

      // 6. NEW: Storage Granules (Glycogen carbohydrate clusters + PHB lipid spheres)
      const granGrp = new THREE.Group();
      const granCount = isCompactSideBySide ? 10 : 16;
      const phbGeo = new THREE.SphereGeometry(0.11, 14, 12);
      const phbMat = makePbr('storage_granule', {
        color: '#FB923C',
        map: granTex.map,
        bumpMap: granTex.bumpMap,
        bumpScale: 0.05,
        emissive: '#7C2D12',
        emissiveIntensity: 0.22,
      });
      const phbInst = new THREE.InstancedMesh(phbGeo, phbMat, granCount);
      for (let i = 0; i < granCount; i++) {
        const pt = placeInCytoplasm(i, granCount, 0.86);
        dummy.position.copy(pt);
        dummy.rotation.set(i * 0.5, i * 0.8, 0);
        dummy.scale.setScalar(0.75 + (i % 3) * 0.28);
        dummy.updateMatrix();
        phbInst.setMatrixAt(i, dummy.matrix);
      }
      phbInst.instanceMatrix.needsUpdate = true;
      phbInst.computeBoundingSphere();
      granGrp.add(phbInst);
      registerPart('storage_granules', granGrp, new THREE.Vector3(-0.35, -0.62, 0.72), {
        attachTo: parentGroup,
      });

      // 7. 70S Ribosomes (Instanced 50S + 30S bilobed complexes)
      const riboGrp = new THREE.Group();
      const riboCount = isCompactSideBySide ? 24 : isSoftwareGl ? 28 : 42;
      const geo50S = new THREE.SphereGeometry(0.06, 10, 10);
      const geo30S = new THREE.SphereGeometry(0.042, 10, 10);
      const mat50S = makePbr('protein_enzyme', {
        color: '#F59E0B',
        bumpMap: proteinBump,
        bumpScale: 0.025,
        emissive: '#92400E',
        emissiveIntensity: 0.26,
      });
      const mat30S = makePbr('protein_enzyme', {
        color: '#FDE68A',
        bumpMap: proteinBump,
        bumpScale: 0.02,
        emissive: '#B45309',
        emissiveIntensity: 0.18,
      });
      const inst50S = new THREE.InstancedMesh(geo50S, mat50S, riboCount);
      const inst30S = new THREE.InstancedMesh(geo30S, mat30S, riboCount);
      for (let i = 0; i < riboCount; i++) {
        const pt = placeInCytoplasm(i, riboCount, 0.72);
        dummy.position.copy(pt);
        dummy.rotation.set(i * 0.7, i * 0.5, 0);
        dummy.scale.set(1.15, 0.92, 0.95);
        dummy.updateMatrix();
        inst50S.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pt.x + Math.cos(i) * 0.042, pt.y + 0.052, pt.z + Math.sin(i) * 0.042);
        dummy.scale.set(1.08, 0.82, 0.85);
        dummy.updateMatrix();
        inst30S.setMatrixAt(i, dummy.matrix);
      }
      inst50S.instanceMatrix.needsUpdate = true;
      inst30S.instanceMatrix.needsUpdate = true;
      inst50S.computeBoundingSphere();
      inst30S.computeBoundingSphere();
      riboGrp.add(inst50S, inst30S);
      registerPart('ribosomes', riboGrp, new THREE.Vector3(0, -0.32, -0.78), {
        attachTo: parentGroup,
      });

      // 8. Nucleoid (Membrane-less supercoiled circular dsDNA + NAP proteins)
      const nucleoidGrp = new THREE.Group();
      const nucPoints: THREE.Vector3[] = [];
      const loops = 88;
      for (let i = 0; i < loops; i++) {
        const t = (i / loops) * Math.PI * 2;
        if (spirillumCurve) {
          const u = 0.15 + ((Math.sin(t) + 1) * 0.5) * 0.7;
          const pt = spirillumCurve.getPointAt(u);
          nucPoints.push(
            new THREE.Vector3(
              pt.x + Math.cos(t * 4) * 0.14,
              pt.y + Math.sin(t * 6) * 0.18,
              pt.z + Math.cos(t * 5) * 0.18
            )
          );
        } else if (isCoccus) {
          nucPoints.push(
            new THREE.Vector3(
              Math.sin(t * 2) * 0.62 + Math.cos(t * 5) * 0.16,
              Math.cos(t * 3) * 0.56 + Math.sin(t * 7) * 0.14,
              Math.sin(t * 4) * 0.54 + Math.cos(t * 6) * 0.14
            )
          );
        } else {
          nucPoints.push(
            new THREE.Vector3(
              Math.sin(t * 2) * 1.42 + Math.cos(t * 5) * 0.26,
              Math.cos(t * 3) * 0.48 + Math.sin(t * 7) * 0.15,
              Math.sin(t * 4) * 0.48 + Math.cos(t * 6) * 0.15
            )
          );
        }
      }
      const nucCurve = new THREE.CatmullRomCurve3(nucPoints, true);
      const nucTube = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 240, 0.066, 12, true),
        makePbr('nucleic_acid', {
          color: '#34D399',
          emissive: '#059669',
          emissiveIntensity: 0.45,
        })
      );
      const nucComplementary = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 180, 0.032, 8, true),
        makePbr('nucleic_acid', {
          color: '#67E8F9',
          emissive: '#0891B2',
          emissiveIntensity: 0.55,
        })
      );
      nucComplementary.rotation.x = 0.09;
      nucComplementary.position.y = 0.035;

      const napCount = isCompactSideBySide ? 14 : 22;
      const napGeo = new THREE.SphereGeometry(0.084, 10, 10);
      const napMat = makePbr('protein_enzyme', {
        color: '#22D3EE',
        emissive: '#0E7490',
        emissiveIntensity: 0.34,
      });
      const napInst = new THREE.InstancedMesh(napGeo, napMat, napCount);
      for (let i = 0; i < napCount; i++) {
        const pt = nucCurve.getPointAt(i / napCount);
        dummy.position.copy(pt);
        dummy.rotation.set(i * 0.4, i * 0.7, 0);
        dummy.scale.set(1.12, 0.85, 0.9);
        dummy.updateMatrix();
        napInst.setMatrixAt(i, dummy.matrix);
      }
      napInst.instanceMatrix.needsUpdate = true;
      napInst.computeBoundingSphere();
      nucleoidGrp.add(nucTube, nucComplementary, napInst);
      nucleoidMeshGroups.push(nucleoidGrp);
      registerPart('nucleoid', nucleoidGrp, new THREE.Vector3(0, 0, 0.95), {
        attachTo: parentGroup,
      });

      // 9. Extrachromosomal Plasmid (Illustrative accessory circular dsDNA)
      const plasmidGrp = new THREE.Group();
      if (isCoccus) plasmidGrp.position.set(0.62, -0.35, 0.42);
      else if (isSpirillum) plasmidGrp.position.set(1.05, 0.15, 0.35);
      else plasmidGrp.position.set(1.58, 0.26, 0.42);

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
      const plasmidRing = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(plasmidPts, true), 64, 0.032, 10, true),
        makePbr('nucleic_acid', {
          color: '#A78BFA',
          emissive: '#6D28D9',
          emissiveIntensity: 0.42,
        })
      );
      plasmidRing.rotation.set(0.55, 0.35, 0.2);
      plasmidGrp.add(plasmidRing);
      registerPart('plasmid', plasmidGrp, new THREE.Vector3(1.18, 0.45, 0.95), {
        attachTo: parentGroup,
      });

      // 10. Pili / Fimbriae (Toggleable filamentous surface appendages)
      const piliGrp = new THREE.Group();
      const piliCount = isCompactSideBySide ? 18 : 28;
      const piliGeo = new THREE.CylinderGeometry(0.011, 0.022, 0.62, 6);
      piliGeo.translate(0, 0.31, 0);
      const piliTipGeo = new THREE.SphereGeometry(0.022, 6, 6);
      const piliMat = makePbr('protein_enzyme', { color: '#6EE7B7', roughness: 0.46 });
      const piliTipMat = makePbr('protein_enzyme', {
        color: '#A7F3D0',
        emissive: '#059669',
        emissiveIntensity: 0.28,
      });
      const piliInst = new THREE.InstancedMesh(piliGeo, piliMat, piliCount);
      const piliTipInst = new THREE.InstancedMesh(piliTipGeo, piliTipMat, piliCount);
      const basePiliR = isCoccus ? 1.44 * 1.18 : 1.44;
      for (let i = 0; i < piliCount; i++) {
        const theta = i * 2.39996;
        const u = (i / piliCount - 0.5) * (isCoccus ? 1.7 : 4.2);
        const lenScale = 0.85 + (i % 3) * 0.14;
        if (spirillumCurve) {
          const cPt = spirillumCurve.getPointAt(0.08 + (i / piliCount) * 0.84);
          _tmpVec.set(0.1, Math.cos(theta), Math.sin(theta)).normalize();
          dummy.position.copy(cPt).addScaledVector(_tmpVec, 0.92);
        } else if (isCoccus) {
          const phi = Math.acos(Math.max(-0.92, Math.min(0.92, u)));
          _tmpVec.set(Math.cos(theta) * Math.sin(phi), Math.cos(phi), Math.sin(theta) * Math.sin(phi)).normalize();
          dummy.position.copy(_tmpVec).multiplyScalar(basePiliR);
        } else {
          const ny = Math.cos(theta);
          const nz = Math.sin(theta);
          _tmpVec.set(0.16 * (i % 2 === 0 ? 1 : -1), ny, nz).normalize();
          dummy.position.set(u, ny * basePiliR, nz * basePiliR);
        }
        dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
        dummy.scale.set(1, lenScale, 1);
        dummy.updateMatrix();
        piliInst.setMatrixAt(i, dummy.matrix);

        dummy.position.addScaledVector(_tmpVec, 0.62 * lenScale);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        piliTipInst.setMatrixAt(i, dummy.matrix);
      }
      piliInst.instanceMatrix.needsUpdate = true;
      piliTipInst.instanceMatrix.needsUpdate = true;
      piliInst.computeBoundingSphere();
      piliTipInst.computeBoundingSphere();
      piliGrp.add(piliInst, piliTipInst);
      registerPart('pili', piliGrp, new THREE.Vector3(0, 0.68, 0.58), {
        attachTo: parentGroup,
      });

      // 11. Bacterial Flagellum (Gram- adapts MS/P/L rings; Gram+ uses MS/C rings only)
      const flagGrp = new THREE.Group();
      if (spirillumCurve) {
        const endPt = spirillumCurve.getPointAt(0);
        flagGrp.position.copy(endPt);
      } else if (isCoccus) {
        flagGrp.position.set(-1.62, 0, 0);
      } else {
        flagGrp.position.set(-2.9, 0, 0);
      }
      const ringMat = makePbr('structural_metal', { color: '#F59E0B' });
      const msRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), ringMat);
      msRing.rotation.z = Math.PI / 2;
      msRing.position.x = 0.26;
      const pRing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), ringMat);
      pRing.rotation.z = Math.PI / 2;
      pRing.position.x = 0.14;
      flagGrp.add(msRing, pRing);

      if (!isGramPos) {
        // Outer membrane L-ring only exists in Gram-negative cells
        const lRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.05, 18),
          makePbr('structural_metal', { color: '#38BDF8' })
        );
        lRing.rotation.z = Math.PI / 2;
        lRing.position.x = 0.02;
        flagGrp.add(lRing);
      }

      const rodMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.064, 0.064, 0.36, 12),
        makePbr('structural_metal', { color: '#94A3B8' })
      );
      rodMesh.rotation.z = Math.PI / 2;
      rodMesh.position.x = 0.1;

      const fPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 54; i++) {
        const t = i / 54;
        const x = -0.06 - t * (isCompactSideBySide ? 2.5 : 3.45);
        const r = 0.28 * Math.sin(Math.min(1, t * 2.1) * Math.PI * 0.5);
        const y = Math.cos(t * Math.PI * 5.4) * r;
        const z = Math.sin(t * Math.PI * 5.4) * r;
        fPts.push(new THREE.Vector3(x, y, z));
      }
      const whipMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fPts), 88, 0.042, 10, false),
        makePbr('protein_enzyme', { color: '#22D3EE', bumpMap: proteinBump, bumpScale: 0.02 })
      );
      flagGrp.add(rodMesh, whipMesh);
      flagellumMeshGroups.push(flagGrp);
      registerPart('flagellum', flagGrp, new THREE.Vector3(-1.35, 0, 0), {
        attachTo: parentGroup,
      });
    };

    const buildProkaryoteOrganism = (
      unitMorphology: ProkaryoteMorphology,
      unitGram: GramStainType,
      comparison: GramComparisonMode
    ) => {
      if (comparison === 'side_by_side') {
        const leftGramPos = new THREE.Group();
        leftGramPos.position.set(-2.55, 0.1, 0);
        leftGramPos.scale.setScalar(0.58);
        modelRoot.add(leftGramPos);
        buildProkaryoteUnit(leftGramPos, unitMorphology, 'gram_positive', true);

        const rightGramNeg = new THREE.Group();
        rightGramNeg.position.set(2.55, 0.1, 0);
        rightGramNeg.scale.setScalar(0.58);
        modelRoot.add(rightGramNeg);
        buildProkaryoteUnit(rightGramNeg, unitMorphology, 'gram_negative', true);
      } else {
        buildProkaryoteUnit(modelRoot, unitMorphology, unitGram, false);
      }
    };

    const buildPhageT4 = () => {
      const capsidTex = createCapsidFacetTextures(anisotropy);
      const proteinBump = createProteinSurfaceBumpMap(anisotropy);

      // 1. Prolate Icosahedral Capsid Head with hexon capsomere bump relief
      const capsidGrp = new THREE.Group();
      capsidGrp.position.set(0, 1.55, 0);
      const capsidMat = makePbr('protein_enzyme', {
        color: '#10B981',
        map: capsidTex.map,
        bumpMap: capsidTex.bumpMap,
        bumpScale: 0.065,
        transparent: true,
        opacity: 0.78,
        flatShading: true,
        cutaway: true,
      });
      const icoGeo = new THREE.IcosahedronGeometry(1.18, 0);
      const capsidMesh = new THREE.Mesh(icoGeo, capsidMat);
      capsidMesh.scale.set(0.95, 1.28, 0.95);
      const wireOverlay = new THREE.LineSegments(
        new THREE.EdgesGeometry(icoGeo),
        new THREE.LineBasicMaterial({ color: '#6EE7B7', transparent: true, opacity: 0.65 })
      );
      wireOverlay.scale.copy(capsidMesh.scale).multiplyScalar(1.006);
      capsidGrp.add(capsidMesh, wireOverlay);
      registerPart('capsid', capsidGrp, new THREE.Vector3(0, 1.18, 0), {
        shellFade: true,
        baseOpacity: 0.78,
      });

      // 2. Densely Layered Toroidal-Solenoidal dsDNA Core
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
        makePbr('nucleic_acid', {
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.56,
        })
      );
      coreGrp.add(coreMesh);
      nucleoidMeshGroups.push(coreGrp);
      registerPart('nucleic_core', coreGrp, new THREE.Vector3(0, 0.35, 0.98));

      // 3. Portal Collar + 6 Fibritin Whiskers
      const collarGrp = new THREE.Group();
      collarGrp.position.set(0, 0.18, 0);
      const collarMat = makePbr('structural_metal', { color: '#F59E0B', bumpMap: proteinBump, bumpScale: 0.02 });
      const collarDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.14, 24), collarMat);
      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.04, 10, 24),
        makePbr('structural_metal', { color: '#FDE68A' })
      );
      collarRing.rotation.x = Math.PI / 2;
      collarGrp.add(collarDisc, collarRing);

      const whiskerMat = makePbr('protein_enzyme', { color: '#FBBF24' });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        const wPts = [
          new THREE.Vector3(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36),
          new THREE.Vector3(Math.cos(a) * 0.66, 0.14, Math.sin(a) * 0.66),
          new THREE.Vector3(Math.cos(a) * 0.88, 0.04, Math.sin(a) * 0.88),
        ];
        collarGrp.add(
          new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wPts), 14, 0.016, 6, false), whiskerMat)
        );
      }
      registerPart('collar', collarGrp, new THREE.Vector3(0, 0.22, 0));

      // 4. Contractile Tail Sheath
      const tailGrp = new THREE.Group();
      tailGrp.position.set(0, -0.78, 0);
      const innerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 1.88, 18),
        makePbr('structural_metal', { color: '#38BDF8' })
      );
      tailGrp.add(innerTube);

      const ringGeo = new THREE.TorusGeometry(0.245, 0.056, 10, 6);
      const ringMatA = makePbr('protein_enzyme', { color: '#059669', bumpMap: proteinBump, bumpScale: 0.025 });
      const ringMatB = makePbr('protein_enzyme', { color: '#10B981', bumpMap: proteinBump, bumpScale: 0.025 });
      for (let r = 0; r < 14; r++) {
        const ring = new THREE.Mesh(ringGeo, r % 2 === 0 ? ringMatA : ringMatB);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = r * 0.3;
        ring.position.y = 0.78 - r * 0.12;
        tailGrp.add(ring);
      }
      registerPart('tail_sheath', tailGrp, new THREE.Vector3(0, -0.35, 0));

      // 5. Hexagonal Baseplate + gp5 Lysozyme Needle
      const baseGrp = new THREE.Group();
      baseGrp.position.set(0, -1.78, 0);
      const baseMat = makePbr('structural_metal', { color: '#F59E0B' });
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.2, 6), baseMat);
      const baseRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.62, 0.08, 6),
        makePbr('structural_metal', { color: '#D97706' })
      );
      baseRim.position.y = -0.09;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.36, 8),
        makePbr('structural_metal', { color: '#22D3EE', metalness: 0.62 })
      );
      spike.rotation.x = Math.PI;
      spike.position.y = -0.26;
      baseGrp.add(basePlate, baseRim, spike);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pin = new THREE.Mesh(
          new THREE.ConeGeometry(0.036, 0.2, 6),
          makePbr('structural_metal', { color: '#FDE68A' })
        );
        pin.rotation.x = Math.PI;
        pin.position.set(Math.cos(a) * 0.42, -0.18, Math.sin(a) * 0.42);
        baseGrp.add(pin);
      }
      registerPart('baseplate', baseGrp, new THREE.Vector3(0, -0.82, 0));

      // 6. Articulated Long Tail Fibers
      const fibersGrp = new THREE.Group();
      fibersGrp.position.set(0, -1.78, 0);
      const fiberMat = makePbr('protein_enzyme', { color: '#34D399' });
      const jointMat = makePbr('structural_metal', { color: '#FBBF24' });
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
      const R = 1.62;
      const lipidTex = createLipidEnvelopeTextures(anisotropy);
      const proteinBump = createProteinSurfaceBumpMap(anisotropy);
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);

      // 1. Lipid Bilayer Membrane with thick bilayer core wall
      const envGrp = new THREE.Group();
      const envMat = makePbr('lipid_bilayer', {
        color: '#64748B',
        map: lipidTex.map,
        bumpMap: lipidTex.bumpMap,
        bumpScale: 0.08,
        transparent: true,
        opacity: 0.86,
        cutaway: true,
      });
      const envOuter = new THREE.Mesh(new THREE.SphereGeometry(R, 42, 32), envMat);
      const envInnerRim = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.88, 36, 26),
        makePbr('lipid_bilayer', {
          color: '#334155',
          map: lipidTex.map,
          bumpMap: lipidTex.bumpMap,
          bumpScale: 0.055,
          transparent: true,
          opacity: 0.78,
          cutaway: true,
        })
      );
      const envCoreWall = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.94, 34, 24),
        makePbr('lipid_bilayer', {
          color: '#94A3B8',
          transparent: true,
          opacity: 0.42,
          roughness: 0.78,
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

      // 2. Spike Glycoproteins (S)
      const spikeGrp = new THREE.Group();
      const spikeStalkGeo = new THREE.CylinderGeometry(0.048, 0.068, 0.28, 10);
      const spikeLobeGeo = new THREE.DodecahedronGeometry(0.115, 1);
      const spikeMat = makePbr('protein_enzyme', {
        color: '#E11D48',
        bumpMap: proteinBump,
        bumpScale: 0.035,
        emissive: '#881337',
        emissiveIntensity: 0.14,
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

      // 3. Membrane Protein (M)
      const mGrp = new THREE.Group();
      const mGeo = new THREE.CapsuleGeometry(0.055, 0.13, 6, 10);
      const mMat = makePbr('protein_enzyme', {
        color: '#F59E0B',
        emissive: '#92400E',
        emissiveIntensity: 0.18,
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

      // 4. Envelope Protein (E)
      const eGrp = new THREE.Group();
      const eMat = makePbr('protein_enzyme', {
        color: '#A3E635',
        emissive: '#4D7C0F',
        emissiveIntensity: 0.2,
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

      // 5. Hemagglutinin Esterase (HE)
      const heGrp = new THREE.Group();
      const heMat = makePbr('protein_enzyme', { color: '#E2E8F0' });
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

      // 6. Helical +ssRNA Genome + Bound Nucleocapsid (N) Oligomers
      const rnpGrp = new THREE.Group();
      const rnaPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const theta = u * Math.PI * 11.5;
        const phi = u * Math.PI;
        const rad = Math.sin(phi) * 0.98;
        rnaPts.push(new THREE.Vector3(Math.cos(theta) * rad, Math.cos(phi) * 0.96, Math.sin(theta) * rad));
      }
      const rnaCurve = new THREE.CatmullRomCurve3(rnaPts, false);
      const rnaTube = new THREE.Mesh(
        new THREE.TubeGeometry(rnaCurve, 220, 0.042, 10, false),
        makePbr('nucleic_acid', {
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.52,
        })
      );
      rnpGrp.add(rnaTube);

      const nGeo = new THREE.SphereGeometry(0.082, 10, 10);
      const nMat = makePbr('protein_enzyme', {
        color: '#FBBF24',
        bumpMap: proteinBump,
        bumpScale: 0.03,
        emissive: '#92400E',
        emissiveIntensity: 0.25,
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
      nucleoidMeshGroups.push(rnpGrp);
      registerPart('nucleocapsid_rna', rnpGrp, new THREE.Vector3(0, 0, 1.38));
    };

    const rebuildScene = () => {
      nucleoidMeshGroups = [];
      flagellumMeshGroups = [];
      partEntries = [];
      entryVisualCache.clear();
      liveRef.current.hoveredPartId = null;
      setHoverInfo(null);
      disposeObjectTree(modelRoot);
      modelRoot.clear();
      modelRoot.rotation.set(0, 0, 0);

      const state = liveRef.current;
      if (state.organismId === 'ecoli') {
        buildProkaryoteOrganism(state.morphology, state.gramType, state.gramComparisonMode);
      } else if (state.organismId === 'phage_t4') {
        buildPhageT4();
      } else {
        buildEnvelopedSsRnaVirus();
      }

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const applyCameraPreset = (preset: CameraMacroPreset) => {
      const state = liveRef.current;
      const isSide = state.organismId === 'ecoli' && state.gramComparisonMode === 'side_by_side';
      if (preset === 'reset') {
        modelRoot.rotation.set(0, 0, 0);
      }

      if (preset === 'nucleoid_focus') {
        animCamPos =
          state.organismId === 'phage_t4'
            ? new THREE.Vector3(2.4, 2.1, 3.0)
            : isSide
              ? new THREE.Vector3(2.55, 1.3, 4.4)
              : new THREE.Vector3(2.6, 1.3, 3.3);
        animCamTarget =
          state.organismId === 'phage_t4'
            ? new THREE.Vector3(0, 1.45, 0)
            : isSide
              ? new THREE.Vector3(2.55, 0.1, 0)
              : new THREE.Vector3(0, 0, 0);
      } else if (preset === 'cutaway') {
        animCamPos = isSide ? new THREE.Vector3(0, 1.6, 9.6) : new THREE.Vector3(0.4, 1.8, 7.6);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'front') {
        animCamPos = isSide ? new THREE.Vector3(0, 0.4, 10.6) : new THREE.Vector3(0, 0.4, 8.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'top') {
        animCamPos = new THREE.Vector3(0.1, 9.4, 0.6);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else {
        animCamPos = isSide
          ? new THREE.Vector3(0.3, 3.2, 10.2)
          : state.organismId === 'ecoli'
            ? new THREE.Vector3(6.2, 3.4, 7.2)
            : new THREE.Vector3(5.8, 3.2, 6.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      }
      requestRender();
    };

    const focusOnPart = (partId: string) => {
      const targetEntry = partEntries.find((e) => e.partId === partId && e.group.visible);
      if (!targetEntry) return;
      const framing = computeObjectFocusFraming(targetEntry.group, camera, 2.3);
      animCamPos = framing.camPos;
      animCamTarget = framing.target;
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

      clipPlane.constant = THREE.MathUtils.lerp(4.0, 0.02, currentCutaway);

      const inspectingInterior =
        state.selectedPartId === 'nucleoid' ||
        state.selectedPartId === 'plasmid' ||
        state.selectedPartId === 'storage_granules' ||
        state.selectedPartId === 'ribosomes' ||
        state.selectedPartId === 'nucleic_core' ||
        state.selectedPartId === 'nucleocapsid_rna';

      const cutFactor = currentCutaway > 0.1 ? THREE.MathUtils.lerp(1, 0.56, currentCutaway) : 1;

      partEntries.forEach((entry) => {
        const isVis = state.visibleParts[entry.partId] !== false;
        entry.group.visible = isVis;
        if (!isVis) return;

        _tmpVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, currentExplode);
        entry.group.position.copy(_tmpVec);

        const isSelected = state.selectedPartId === entry.partId;
        const isHovered = state.hoveredPartId === entry.partId;
        const focusDim = inspectingInterior && !isSelected && !isHovered ? 0.62 : 1;
        const opacityMult = entry.shellFade ? cutFactor * focusDim : 1;
        const prevVis = entryVisualCache.get(entry.partId);

        if (
          !prevVis ||
          prevVis.selected !== isSelected ||
          prevVis.hovered !== isHovered ||
          Math.abs(prevVis.opacityMult - opacityMult) > 0.004
        ) {
          entryVisualCache.set(entry.partId, {
            selected: isSelected,
            hovered: isHovered,
            opacityMult,
          });
          entry.materials.forEach((mat) => {
            if (entry.shellFade && entry.baseOpacity !== undefined) {
              mat.opacity = entry.baseOpacity * opacityMult;
            }
            const orig = (mat.userData.origEmissive as number | undefined) ?? 0x000000;
            mat.emissive.setHex(orig);
            if (isHovered && !isSelected) {
              _tmpColor.set('#22D3EE');
              mat.emissive.lerp(_tmpColor, 0.36);
            } else if (isSelected) {
              _tmpColor.set('#10B981');
              mat.emissive.lerp(_tmpColor, 0.48);
            }
          });
        }
      });

      if (state.autoRotate && !isSoftwareGl && state.gramComparisonMode !== 'side_by_side') {
        modelRoot.rotation.y += dt * 0.24;
      }
      if (!isSoftwareGl && state.autoRotate) {
        flagellumMeshGroups.forEach((fg) => {
          fg.rotation.x += dt * 1.4;
        });
        nucleoidMeshGroups.forEach((ng) => {
          ng.rotation.y -= dt * 0.12;
        });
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

      // Throttled live Scale Bar & Magnification update based on camera distance
      const now = performance.now();
      if (now - lastScaleUpdateTs > 140) {
        lastScaleUpdateTs = now;
        const dist = camera.position.distanceTo(controls.target);
        const norm = 9.5 / Math.max(2.3, dist);
        let nextBarLabel = '1 µm';
        let nextMagLabel = '';
        let nextBarPx = 62;
        if (state.organismId === 'ecoli') {
          nextBarPx = Math.round(THREE.MathUtils.clamp(62 * norm, 36, 128));
          const mag = Math.round((25000 * norm) / 1000) * 1000;
          nextBarLabel = '1 µm';
          nextMagLabel = `~${mag.toLocaleString()}×`;
        } else {
          nextBarPx = Math.round(THREE.MathUtils.clamp(64 * norm, 36, 128));
          const mag = Math.round((420000 * norm) / 10000) * 10000;
          nextBarLabel = '50 nm';
          nextMagLabel = `~${mag.toLocaleString()}×`;
        }
        if (
          nextBarLabel !== lastScaleReadout.barLabel ||
          nextMagLabel !== lastScaleReadout.magLabel ||
          nextBarPx !== lastScaleReadout.barPx
        ) {
          lastScaleReadout = { barLabel: nextBarLabel, magLabel: nextMagLabel, barPx: nextBarPx };
          setScaleReadout(lastScaleReadout);
        }
      }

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
    let lastHoverX = -999;
    let lastHoverY = -999;

    const findHitPartId = (clientX: number, clientY: number): { partId: string; rect: DOMRect } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(modelRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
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
          lastHoverX = -999;
          lastHoverY = -999;
          setHoverInfo(null);
          requestRender();
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 40) return;
      lastHoverTime = now;

      const hit = findHitPartId(e.clientX, e.clientY);
      if (hit) {
        const prev = liveRef.current.hoveredPartId;
        const nextX = e.clientX - hit.rect.left;
        const nextY = e.clientY - hit.rect.top;
        renderer.domElement.style.cursor = 'pointer';
        if (prev !== hit.partId || Math.hypot(nextX - lastHoverX, nextY - lastHoverY) >= 6) {
          liveRef.current.hoveredPartId = hit.partId;
          lastHoverX = nextX;
          lastHoverY = nextY;
          setHoverInfo({
            partId: hit.partId,
            x: nextX,
            y: nextY,
            width: hit.rect.width,
            height: hit.rect.height,
          });
          if (prev !== hit.partId) requestRender();
        }
      } else if (liveRef.current.hoveredPartId !== null) {
        liveRef.current.hoveredPartId = null;
        lastHoverX = -999;
        lastHoverY = -999;
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
        requestRender();
      }
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      if (liveRef.current.hoveredPartId !== null) {
        liveRef.current.hoveredPartId = null;
        lastHoverX = -999;
        lastHoverY = -999;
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

    controllerRef.current = { rebuildScene, applyCameraPreset, focusOnPart, requestRender };
    rebuildScene();
    applyCameraPreset('isometric');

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
    controllerRef.current?.rebuildScene();
    controllerRef.current?.applyCameraPreset('isometric');
  }, [organismId, morphology, gramType, gramComparisonMode]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [selectedPartId, visibleParts, cutawayDepth, explodeAmount, autoRotate]);

  useEffect(() => {
    if (cameraPresetReq) {
      controllerRef.current?.applyCameraPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  useEffect(() => {
    if (focusPartReq?.partId) {
      controllerRef.current?.focusOnPart(focusPartReq.partId);
    }
  }, [focusPartReq]);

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

  const tooltipW = 310;
  const tooltipH = 215;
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

  const showSideBySideLabels = organismId === 'ecoli' && gramComparisonMode === 'side_by_side';

  return (
    <div className="relative h-full w-full select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040814]/90 p-6 text-center text-xs text-amber-300">
          {isEn
            ? 'GPU WebGL context was interrupted and is restoring...'
            : 'Kết nối đồ họa WebGL tạm gián đoạn, đang tự động khôi phục...'}
        </div>
      )}

      {/* Side-by-Side Gram+ vs Gram- Non-Occluding Header Labels (UI-only, never baked on texture) */}
      {showSideBySideLabels && (
        <div className="pointer-events-none absolute top-[66px] left-4 right-4 z-10 grid grid-cols-2 gap-4">
          <div className="rounded-lg border border-violet-400/45 bg-[#0A1224] px-3 py-1.5 text-center">
            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-violet-300">
              {isEn ? 'Gram-Positive (Gram+)' : 'Vi khuẩn Gram Dương (Gram+)'}
            </div>
            <div className="text-[11px] text-slate-300">
              {isEn
                ? 'Thick multi-layer Peptidoglycan + Teichoic acid · NO Outer Membrane'
                : 'Thành Peptidoglycan dày + Acid Teichoic · KHÔNG có màng ngoài'}
            </div>
          </div>
          <div className="rounded-lg border border-teal-400/45 bg-[#0A1224] px-3 py-1.5 text-center">
            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-teal-300">
              {isEn ? 'Gram-Negative (Gram−)' : 'Vi khuẩn Gram Âm (Gram−)'}
            </div>
            <div className="text-[11px] text-slate-300">
              {isEn
                ? 'Outer Membrane (LPS + Porins) + Thin Peptidoglycan in Periplasm'
                : 'Màng ngoài (LPS + Porin) + Peptidoglycan mỏng trong chu chất'}
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Scale Bar & Scientific Magnification Disclaimer HUD */}
      <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-lg border border-emerald-500/25 bg-[#0A1224] px-3 py-1.5 text-right">
        <div className="flex items-center justify-end gap-2 font-mono text-[10.5px] tabular-nums text-emerald-300">
          <span>{scaleReadout.barLabel}</span>
          <span
            className="inline-block h-1.5 border-x border-b border-emerald-400"
            style={{ width: `${scaleReadout.barPx}px` }}
          />
          <span className="text-slate-400">{scaleReadout.magLabel}</span>
        </div>
        <div className="mt-0.5 font-mono text-[9.5px] text-slate-400">
          {organismId === 'ecoli'
            ? isEn
              ? 'Magnified scientific scale · Ref cell: 1–5 µm'
              : 'Tỷ lệ phóng đại minh họa · Tế bào chuẩn: 1–5 µm'
            : isEn
              ? 'Nanoscale magnified model · Ref: ~80–160 nm'
              : 'Tỷ lệ phóng đại nano · Tham chiếu: ~80–160 nm'}
        </div>
      </div>

      {/* Pure UI Anatomical Hover Callout (Zero text baked into textures) */}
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
                {organismId === 'ecoli' &&
                gramType === 'gram_positive' &&
                hoveredPart.gramPositiveCompositionEn
                  ? isEn
                    ? hoveredPart.gramPositiveCompositionEn
                    : hoveredPart.gramPositiveCompositionVi
                  : isEn
                    ? hoveredPart.compositionEn
                    : hoveredPart.compositionVi}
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
                {isEn ? 'Scale & Ref: ' : 'Tỷ lệ & Tham chiếu: '}
              </span>
              <span className="text-slate-300">
                {(isEn ? hoveredPart.sizeScaleEn : hoveredPart.sizeScaleVi) ??
                  (isEn ? hoveredPart.keyFeaturesEn : hoveredPart.keyFeaturesVi)}
              </span>
            </div>
          </div>

          <div className="mt-2 border-t border-slate-800/80 pt-1 font-mono text-[10px] text-slate-400">
            {hoveredPart.isGenomeTrigger
              ? isEn
                ? 'Click to inspect · Double-click to zoom Genome 3D'
                : 'Nhấn để chọn · Nhấn đúp để mở Genome 3D'
              : isEn
                ? 'Click to lock 9-field Scientific Inspector'
                : 'Nhấn chuột để khóa bảng 9 trường khoa học'}
          </div>
        </div>
      )}
    </div>
  );
}
