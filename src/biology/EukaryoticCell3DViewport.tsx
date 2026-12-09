import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import {
  createCelluloseWallTextures,
  createChloroplastThylakoidTextures,
  createEukaryoticMembraneTextures,
  createMitochondrialCristaeTextures,
  createNuclearEnvelopeTextures,
  createProteinSurfaceBumpMap,
  createStorageGranuleTextures,
} from './bioProceduralTextures';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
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
  AnimalCellVariant,
  CameraMacroPreset,
  EukaryoticCellKind,
  EukaryoticStructureNode,
  ExplorationLevel,
  PlantCellVariant,
} from './types';

interface EukaryoticCell3DViewportProps {
  cellKind: EukaryoticCellKind;
  animalVariant: AnimalCellVariant;
  plantVariant: PlantCellVariant;
  ecmEnabled: boolean;
  explorationLevel: ExplorationLevel;
  activeOrganelleId: string;
  selectedStructureId: string;
  isolatedOrganelleId: string | null;
  visibleParts: Record<string, boolean>;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  autoRotate: boolean;
  cameraPresetReq: { preset: CameraMacroPreset; nonce: number } | null;
  focusPartReq?: { partId: string; nonce: number } | null;
  onSelectStructure: (structureId: string) => void;
  onEnterOrganelleDetail: (organelleId: string) => void;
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

export function EukaryoticCell3DViewport({
  cellKind,
  animalVariant,
  plantVariant,
  ecmEnabled,
  explorationLevel,
  activeOrganelleId,
  selectedStructureId,
  isolatedOrganelleId,
  visibleParts,
  cutawayDepth,
  explodeAmount,
  autoRotate,
  cameraPresetReq,
  focusPartReq,
  onSelectStructure,
  onEnterOrganelleDetail,
}: EukaryoticCell3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverState | null>(null);
  const [scaleReadout, setScaleReadout] = useState<{
    barLabel: string;
    magLabel: string;
    barPx: number;
  }>({
    barLabel: '5 µm',
    magLabel: '~12,000×',
    barPx: 68,
  });

  const liveRef = useRef({
    cellKind,
    animalVariant,
    plantVariant,
    ecmEnabled,
    explorationLevel,
    activeOrganelleId,
    selectedStructureId,
    isolatedOrganelleId,
    hoveredPartId: null as string | null,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    onSelectStructure,
    onEnterOrganelleDetail,
  });
  liveRef.current.cellKind = cellKind;
  liveRef.current.animalVariant = animalVariant;
  liveRef.current.plantVariant = plantVariant;
  liveRef.current.ecmEnabled = ecmEnabled;
  liveRef.current.explorationLevel = explorationLevel;
  liveRef.current.activeOrganelleId = activeOrganelleId;
  liveRef.current.selectedStructureId = selectedStructureId;
  liveRef.current.isolatedOrganelleId = isolatedOrganelleId;
  liveRef.current.visibleParts = visibleParts;
  liveRef.current.cutawayDepth = cutawayDepth;
  liveRef.current.explodeAmount = explodeAmount;
  liveRef.current.autoRotate = autoRotate;
  liveRef.current.onSelectStructure = onSelectStructure;
  liveRef.current.onEnterOrganelleDetail = onEnterOrganelleDetail;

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
      cameraPos: [7.6, 4.6, 8.6],
      target: [0, 0.2, 0],
      fov: 42,
      minDistance: 2.0,
      maxDistance: 28,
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

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.0);
    const clipPlanes = [clipPlane];
    let currentCutaway = liveRef.current.cutawayDepth;
    let currentExplode = liveRef.current.explodeAmount;
    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let lastScaleUpdateTs = 0;
    let lastScaleReadout = { barLabel: '', magLabel: '', barPx: -1 };
    let entryVisualCache = new Map<
      string,
      { selected: boolean; hovered: boolean; cutFactor: number }
    >();

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    let partEntries: AnimatedPartEntry[] = [];
    let rotatingSubGroups: THREE.Object3D[] = [];

    const collectMaterials = (group: THREE.Object3D): THREE.MeshStandardMaterial[] => {
      const mats = new Set<THREE.MeshStandardMaterial>();
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.material) return;
        const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        arr.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.userData.origEmissive === undefined) {
              m.userData.origEmissive = m.emissive.getHex();
            }
            mats.add(m);
          }
        });
      });
      return Array.from(mats);
    };

    const registerPart = (
      partId: string,
      group: THREE.Group,
      explodeOffset: THREE.Vector3,
      opts?: { shellFade?: boolean; baseOpacity?: number; parent?: THREE.Group }
    ) => {
      tagPartHierarchy(group, partId);
      if (!isSoftwareGl) {
        group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = !opts?.shellFade;
            obj.receiveShadow = true;
          }
        });
      }
      (opts?.parent ?? modelRoot).add(group);
      partEntries.push({
        partId,
        group,
        basePos: group.position.clone(),
        explodeOffset,
        shellFade: opts?.shellFade,
        baseOpacity: opts?.baseOpacity,
        materials: collectMaterials(group),
      });
    };

    const makePbr = (
      preset: BioPbrPreset,
      params: THREE.MeshPhysicalMaterialParameters & { cutaway?: boolean }
    ) =>
      createBioPbrMaterial(preset, {
        ...params,
        clipPlanes,
        isSoftwareGl,
      });

    // Shared texture factory per rebuild (disposed via disposeObjectTree on scene clear)
    const buildTexBundle = () => ({
      membrane: createEukaryoticMembraneTextures(anisotropy),
      nuclear: createNuclearEnvelopeTextures(anisotropy),
      cellWall: createCelluloseWallTextures(anisotropy),
      cristae: createMitochondrialCristaeTextures(anisotropy),
      thylakoid: createChloroplastThylakoidTextures(anisotropy),
      granule: createStorageGranuleTextures(anisotropy),
      proteinBump: createProteinSurfaceBumpMap(anisotropy),
    });

    // Reusable detailed organelle builder (used at Level 1 mini-scale and Level 2/3 dedicated high-detail scale)
    const addMiniMitochondrion = (
      targetGrp: THREE.Group,
      tex: ReturnType<typeof buildTexBundle>,
      pos: THREE.Vector3,
      rot: THREE.Euler,
      scale = 1
    ) => {
      const mGrp = new THREE.Group();
      mGrp.position.copy(pos);
      mGrp.rotation.copy(rot);
      mGrp.scale.setScalar(scale);

      const outer = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 0.56, 10, 18),
        makePbr('lipid_bilayer', {
          color: '#EA580C',
          map: tex.cristae.map,
          bumpMap: tex.cristae.bumpMap,
          bumpScale: 0.03,
          transparent: true,
          opacity: 0.84,
          cutaway: true,
        })
      );
      outer.rotation.z = Math.PI / 2;
      mGrp.add(outer);

      const matrix = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.44, 8, 14),
        makePbr('capsule_gel', {
          color: '#F59E0B',
          emissive: '#B45309',
          emissiveIntensity: 0.25,
        })
      );
      matrix.rotation.z = Math.PI / 2;
      mGrp.add(matrix);

      // Cristae ridges inside
      const cristaMat = makePbr('protein_enzyme', { color: '#FDE68A' });
      for (let i = -2; i <= 2; i++) {
        const baffle = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 6, 14), cristaMat);
        baffle.rotation.y = Math.PI / 2;
        baffle.position.x = i * 0.11;
        mGrp.add(baffle);
      }
      targetGrp.add(mGrp);
    };

    const addMiniChloroplast = (
      targetGrp: THREE.Group,
      tex: ReturnType<typeof buildTexBundle>,
      pos: THREE.Vector3,
      rot: THREE.Euler,
      scale = 1
    ) => {
      const cGrp = new THREE.Group();
      cGrp.position.copy(pos);
      cGrp.rotation.copy(rot);
      cGrp.scale.setScalar(scale);

      const outer = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 22, 16),
        makePbr('lipid_bilayer', {
          color: '#059669',
          map: tex.thylakoid.map,
          bumpMap: tex.thylakoid.bumpMap,
          bumpScale: 0.03,
          transparent: true,
          opacity: 0.78,
          cutaway: true,
        })
      );
      outer.scale.set(1.42, 0.68, 0.96);
      cGrp.add(outer);

      const thyMat = makePbr('protein_enzyme', {
        color: '#22C55E',
        emissive: '#14532D',
        emissiveIntensity: 0.25,
      });
      const discGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.032, 12);
      const discInst = new THREE.InstancedMesh(discGeo, thyMat, 12);
      const dObj = new THREE.Object3D();
      let dIdx = 0;
      for (let g = -1; g <= 1; g++) {
        for (let disk = 0; disk < 4; disk++) {
          dObj.position.set(g * 0.22, -0.075 + disk * 0.048, (g % 2) * 0.08);
          dObj.rotation.set(0, 0, 0);
          dObj.scale.setScalar(1);
          dObj.updateMatrix();
          discInst.setMatrixAt(dIdx++, dObj.matrix);
        }
      }
      discInst.instanceMatrix.needsUpdate = true;
      discInst.frustumCulled = false;
      discInst.computeBoundingSphere();
      cGrp.add(discInst);
      targetGrp.add(cGrp);
    };

    // =========================================================================
    // LEVEL 1: COMPLETE WHOLE-CELL EUKARYOTIC MODELS (ANIMAL VS PLANT)
    // =========================================================================
    const buildWholeAnimalCell = (
      variant: AnimalCellVariant,
      showEcm: boolean
    ) => {
      const tex = buildTexBundle();
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);
      const R = 2.72;

      // 1. Plasma Membrane (Organic contoured cutaway shell + embedded proteins/channels/receptors/glycoproteins)
      const pmGrp = new THREE.Group();
      const pmGeo = new THREE.SphereGeometry(R, 44, 34);
      const pmPosAttr = pmGeo.attributes.position;
      for (let i = 0; i < pmPosAttr.count; i++) {
        const vx = pmPosAttr.getX(i);
        const vy = pmPosAttr.getY(i);
        const vz = pmPosAttr.getZ(i);
        const wave =
          1 +
          0.038 * Math.sin(vx * 2.2 + vy * 1.4) +
          0.025 * Math.cos(vz * 2.6 - vy * 1.8);
        pmPosAttr.setXYZ(i, vx * wave * 1.06, vy * wave * 0.94, vz * wave);
      }
      pmGeo.computeVertexNormals();

      const pmShell = new THREE.Mesh(
        pmGeo,
        makePbr('lipid_bilayer', {
          color: '#0EA5E9',
          map: tex.membrane.map,
          bumpMap: tex.membrane.bumpMap,
          bumpScale: 0.045,
          transparent: true,
          opacity: 0.62,
          cutaway: true,
        })
      );
      pmGrp.add(pmShell);

      // Cytosol gel bed
      const cytosolInner = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.93, 32, 24),
        makePbr('capsule_gel', {
          color: '#0C2D48',
          transparent: true,
          opacity: 0.28,
          cutaway: true,
        })
      );
      cytosolInner.scale.set(1.05, 0.93, 0.99);
      pmGrp.add(cytosolInner);

      // Membrane channels & Y-receptors on visible rim
      const chanMat = makePbr('protein_enzyme', { color: '#22D3EE' });
      const recMat = makePbr('protein_enzyme', { color: '#F472B6' });
      for (let i = 0; i < 16; i++) {
        const phi = (i / 16) * Math.PI * 2;
        const theta = 0.6 + (i % 3) * 0.52;
        const p = new THREE.Vector3(
          Math.sin(theta) * Math.cos(phi) * R * 1.05,
          Math.cos(theta) * R * 0.94,
          Math.sin(theta) * Math.sin(phi) * R
        );
        if (p.z > 1.15) continue;
        const unit = new THREE.Group();
        unit.position.copy(p);
        unit.quaternion.setFromUnitVectors(upVec, p.clone().normalize());
        if (i % 2 === 0) {
          unit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10), chanMat));
        } else {
          unit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.24, 8), recMat));
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), recMat);
          head.position.y = 0.14;
          unit.add(head);
        }
        pmGrp.add(unit);
      }
      registerPart('plasma_membrane', pmGrp, new THREE.Vector3(0, 0.35, -0.85), {
        shellFade: true,
        baseOpacity: 0.62,
      });

      // 2. Central Eukaryotic Nucleus (Double nuclear envelope + pores + chromatin + nucleolus)
      const nucGrp = new THREE.Group();
      nucGrp.position.set(-0.08, 0.12, -0.15);
      const outerNuc = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 34, 26),
        makePbr('lipid_bilayer', {
          color: '#4F46E5',
          map: tex.nuclear.map,
          bumpMap: tex.nuclear.bumpMap,
          bumpScale: 0.055,
          transparent: true,
          opacity: 0.86,
          cutaway: true,
        })
      );
      const innerNuc = new THREE.Mesh(
        new THREE.SphereGeometry(0.84, 28, 22),
        makePbr('capsule_gel', {
          color: '#312E81',
          transparent: true,
          opacity: 0.56,
          cutaway: true,
        })
      );
      const nucleolus = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 22, 18),
        makePbr('nucleic_acid', {
          color: '#F43F5E',
          emissive: '#9F1239',
          emissiveIntensity: 0.45,
        })
      );
      nucleolus.position.set(0.14, 0.08, -0.08);

      // Chromatin coils
      const chromPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 68; i++) {
        const t = i / 68;
        const a = t * Math.PI * 10;
        const rad = 0.34 + 0.24 * Math.sin(t * Math.PI * 3);
        chromPts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a * 0.7) * 0.46, Math.sin(a) * rad));
      }
      const chromMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chromPts), 120, 0.032, 7, false),
        makePbr('nucleic_acid', { color: '#A78BFA', emissive: '#6D28D9', emissiveIntensity: 0.3 })
      );
      nucGrp.add(outerNuc, innerNuc, nucleolus, chromMesh);
      rotatingSubGroups.push(chromMesh);
      registerPart('nucleus', nucGrp, new THREE.Vector3(0, 0.65, 0));

      // 3. Rough Endoplasmic Reticulum (Stacked curved cisternae hugging nucleus + attached ribosomes)
      const rerGrp = new THREE.Group();
      rerGrp.position.set(-0.92, -0.08, -0.18);
      const rerMat = makePbr('lipid_bilayer', {
        color: '#2563EB',
        bumpMap: tex.proteinBump,
        bumpScale: 0.025,
        transparent: true,
        opacity: 0.9,
      });
      const riboBoundGeo = new THREE.SphereGeometry(0.034, 8, 8);
      const riboMat = makePbr('protein_enzyme', {
        color: '#FBBF24',
        emissive: '#92400E',
        emissiveIntensity: 0.25,
      });
      const boundPositions: THREE.Vector3[] = [];
      for (let layer = 0; layer < 4; layer++) {
        const rad = 0.64 + layer * 0.16;
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(rad, 0.056, 10, 26, Math.PI * 1.15),
          rerMat
        );
        arc.rotation.y = Math.PI * 0.62;
        arc.rotation.x = Math.PI / 2 + (layer - 1.5) * 0.14;
        arc.position.y = (layer - 1.5) * 0.18;
        rerGrp.add(arc);

        for (let k = 0; k < 10; k++) {
          const ang = (k / 9) * Math.PI * 1.08;
          boundPositions.push(
            new THREE.Vector3(
              Math.cos(ang + 0.9) * rad * 0.85,
              (layer - 1.5) * 0.18 + 0.045,
              Math.sin(ang + 0.9) * rad * 0.85
            )
          );
        }
      }
      const boundInst = new THREE.InstancedMesh(riboBoundGeo, riboMat, boundPositions.length);
      boundPositions.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        boundInst.setMatrixAt(idx, dummy.matrix);
      });
      boundInst.instanceMatrix.needsUpdate = true;
      rerGrp.add(boundInst);
      registerPart('rough_er', rerGrp, new THREE.Vector3(-0.78, -0.05, 0.25));

      // 4. Smooth Endoplasmic Reticulum (Branching coral-like membrane tubules)
      const serGrp = new THREE.Group();
      serGrp.position.set(-1.68, 0.32, 0.34);
      const serMat = makePbr('lipid_bilayer', { color: '#14B8A6' });
      for (let b = 0; b < 5; b++) {
        const a = (b / 5) * Math.PI * 1.4 - 0.5;
        const pts = [
          new THREE.Vector3(0, (b - 2) * 0.1, 0),
          new THREE.Vector3(-0.22 * Math.cos(a), (b - 2) * 0.14 + 0.08, 0.24 * Math.sin(a)),
          new THREE.Vector3(-0.46 * Math.cos(a), (b - 2) * 0.18 - 0.05, 0.42 * Math.sin(a)),
        ];
        serGrp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.054, 8, false), serMat));
      }
      registerPart('smooth_er', serGrp, new THREE.Vector3(-1.05, 0.2, 0.4));

      // 5. Golgi Apparatus (Stacked cis/medial/trans cisternae + transport & secretory vesicles)
      const golgiGrp = new THREE.Group();
      golgiGrp.position.set(1.08, -0.35, 0.45);
      const golgiColors = ['#10B981', '#059669', '#0D9488', '#06B6D4', '#38BDF8'];
      for (let s = 0; s < 5; s++) {
        const sac = new THREE.Mesh(
          new THREE.TorusGeometry(0.42 + s * 0.04, 0.048, 10, 22, Math.PI * 0.85),
          makePbr('lipid_bilayer', { color: golgiColors[s] })
        );
        sac.rotation.x = Math.PI / 2;
        sac.rotation.z = -0.5;
        sac.position.set(s * 0.075 - 0.15, (s - 2) * 0.07, s * 0.04);
        golgiGrp.add(sac);
      }
      const vesMat = makePbr('capsule_gel', {
        color: '#67E8F9',
        emissive: '#0891B2',
        emissiveIntensity: 0.35,
      });
      [
        [-0.36, 0.12, -0.1],
        [0.42, -0.05, 0.25],
        [0.52, 0.18, 0.35],
      ].forEach(([vx, vy, vz]) => {
        const v = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), vesMat);
        v.position.set(vx, vy, vz);
        golgiGrp.add(v);
      });
      registerPart('golgi', golgiGrp, new THREE.Vector3(0.85, -0.25, 0.45));

      // 6. Mitochondria (3 distributed bioenergetic organelles)
      const mitoGrp = new THREE.Group();
      [
        { pos: new THREE.Vector3(1.18, 0.72, -0.32), rot: new THREE.Euler(0.3, 0.4, 0.2), s: 1.0 },
        { pos: new THREE.Vector3(-0.65, -1.05, 0.55), rot: new THREE.Euler(-0.2, 0.8, -0.3), s: 0.92 },
        { pos: new THREE.Vector3(0.45, -1.12, -0.78), rot: new THREE.Euler(0.4, -0.5, 0.1), s: 0.88 },
      ].forEach((m) => addMiniMitochondrion(mitoGrp, tex, m.pos, m.rot, m.s));
      registerPart('mitochondrion', mitoGrp, new THREE.Vector3(0.55, 0.5, -0.4));

      // 7. Lysosomes (Acid hydrolase digestion spheres)
      const lysoGrp = new THREE.Group();
      const lysoMat = makePbr('capsule_gel', {
        color: '#F43F5E',
        emissive: '#881337',
        emissiveIntensity: 0.25,
      });
      [
        [1.48, 0.05, -0.58],
        [-0.98, 0.88, 0.52],
        [0.15, -1.48, 0.42],
      ].forEach(([lx, ly, lz]) => {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), lysoMat);
        s.position.set(lx, ly, lz);
        lysoGrp.add(s);
      });
      registerPart('lysosome', lysoGrp, new THREE.Vector3(0.5, -0.5, 0.4));

      // 8. Peroxisomes (Oxidative H2O2 spheres with dense crystalline core)
      const peroxGrp = new THREE.Group();
      const peroxShellMat = makePbr('capsule_gel', {
        color: '#A3E635',
        transparent: true,
        opacity: 0.84,
      });
      const peroxCoreMat = makePbr('storage_granule', { color: '#65A30D' });
      [
        [-1.35, -0.82, -0.45],
        [0.85, 1.32, 0.32],
      ].forEach(([px, py, pz]) => {
        const unit = new THREE.Group();
        unit.position.set(px, py, pz);
        unit.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), peroxShellMat));
        unit.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), peroxCoreMat));
        peroxGrp.add(unit);
      });
      registerPart('peroxisome', peroxGrp, new THREE.Vector3(-0.4, 0.45, 0.4));

      // 9. Free 80S Cytosolic Ribosomes (InstancedMesh)
      const riboGrp = new THREE.Group();
      const freeCount = 38;
      const freeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 8, 8), riboMat, freeCount);
      for (let i = 0; i < freeCount; i++) {
        const a = i * 2.3999;
        const r = 1.2 + (i % 7) * 0.16;
        const y = ((i % 9) - 4) * 0.34;
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.72);
        dummy.scale.set(1.25, 0.9, 0.9);
        dummy.updateMatrix();
        freeInst.setMatrixAt(i, dummy.matrix);
      }
      freeInst.instanceMatrix.needsUpdate = true;
      riboGrp.add(freeInst);
      registerPart('ribosomes', riboGrp, new THREE.Vector3(0, -0.4, 0.4));

      // 10. Centrosome & Orthogonal Pair of Centrioles (9x3 microtubule barrels)
      const centroGrp = new THREE.Group();
      centroGrp.position.set(0.75, 1.05, 0.35);
      const pcmCloud = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 16, 14),
        makePbr('capsule_gel', {
          color: '#F59E0B',
          transparent: true,
          opacity: 0.28,
        })
      );
      centroGrp.add(pcmCloud);
      const centMat = makePbr('structural_metal', { color: '#FBBF24' });
      const buildCentrioleBarrel = (offset: THREE.Vector3, rot: THREE.Euler) => {
        const c = new THREE.Group();
        c.position.copy(offset);
        c.rotation.copy(rot);
        for (let t = 0; t < 9; t++) {
          const ang = (t / 9) * Math.PI * 2;
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6), centMat);
          rod.position.set(Math.cos(ang) * 0.075, 0, Math.sin(ang) * 0.075);
          c.add(rod);
        }
        return c;
      };
      centroGrp.add(
        buildCentrioleBarrel(new THREE.Vector3(-0.08, 0, 0), new THREE.Euler(0, 0, 0)),
        buildCentrioleBarrel(new THREE.Vector3(0.09, 0.03, 0.02), new THREE.Euler(Math.PI / 2, 0.3, 0))
      );
      registerPart('centrosome', centroGrp, new THREE.Vector3(0.55, 0.85, 0.3));

      // 11. Cytoskeleton (Microtubules radiating from centrosome + actin/intermediate mesh)
      const cytoGrp = new THREE.Group();
      const mtMat = makePbr('structural_metal', { color: '#38BDF8' });
      const actinMat = makePbr('protein_enzyme', { color: '#F472B6' });
      const mtTargets = [
        new THREE.Vector3(-1.8, 0.7, -0.7),
        new THREE.Vector3(1.9, 0.3, -0.9),
        new THREE.Vector3(-1.4, -1.4, 0.4),
        new THREE.Vector3(1.6, -1.2, 0.6),
        new THREE.Vector3(0.1, 1.9, -0.8),
      ];
      mtTargets.forEach((tgt) => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.75, 1.05, 0.35),
          tgt.clone().multiplyScalar(0.55),
          tgt,
        ]);
        cytoGrp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.022, 6, false), mtMat));
      });
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.36, 0.016, 6, 36, Math.PI * 1.15),
          actinMat
        );
        ring.rotation.set(i * 0.7, i * 1.1, 0);
        cytoGrp.add(ring);
      }
      registerPart('cytoskeleton', cytoGrp, new THREE.Vector3(0, 0.3, -0.45));

      // 12. Specialized Animal Variants (Cilia, Flagellum, Microvilli, ECM, Cell Junctions)
      if (variant === 'ciliated') {
        const ciliaGrp = new THREE.Group();
        const ciliaMat = makePbr('protein_enzyme', { color: '#67E8F9' });
        for (let i = -3; i <= 3; i++) {
          for (let j = -1; j <= 1; j++) {
            const x = i * 0.28;
            const z = j * 0.26 - 0.35;
            const yBase = Math.sqrt(Math.max(1, R * R * 0.88 - x * x - z * z));
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(x, yBase - 0.08, z),
              new THREE.Vector3(x + 0.08, yBase + 0.38, z),
              new THREE.Vector3(x + 0.24, yBase + 0.78, z + 0.06),
            ]);
            ciliaGrp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.036, 8, false), ciliaMat));
          }
        }
        registerPart('cilia', ciliaGrp, new THREE.Vector3(0, 0.9, 0));
      } else if (variant === 'microvilli') {
        const mvGrp = new THREE.Group();
        const mvMat = makePbr('lipid_bilayer', { color: '#22D3EE' });
        for (let i = -4; i <= 4; i++) {
          for (let j = -2; j <= 1; j++) {
            const x = i * 0.23;
            const z = j * 0.22 - 0.25;
            const yBase = Math.sqrt(Math.max(1, R * R * 0.88 - x * x - z * z));
            const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.36, 6, 10), mvMat);
            finger.position.set(x, yBase + 0.16, z);
            mvGrp.add(finger);
          }
        }
        registerPart('microvilli', mvGrp, new THREE.Vector3(0, 0.85, 0));
      } else if (variant === 'flagellated') {
        const flgGrp = new THREE.Group();
        const flgPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          flgPts.push(
            new THREE.Vector3(
              2.8 + u * 2.5,
              Math.sin(u * Math.PI * 3.2) * 0.38,
              Math.cos(u * Math.PI * 3.2) * 0.25
            )
          );
        }
        flgGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(flgPts), 40, 0.065, 10, false),
            makePbr('protein_enzyme', { color: '#34D399' })
          )
        );
        registerPart('eukaryotic_flagellum', flgGrp, new THREE.Vector3(0.95, 0, 0));
      }

      if (variant === 'ciliated' || variant === 'microvilli') {
        const juncGrp = new THREE.Group();
        const juncMat = makePbr('structural_metal', { color: '#F59E0B' });
        [
          [-2.82, 0.15, -0.3],
          [-2.78, -0.35, -0.5],
          [2.82, 0.15, -0.3],
          [2.78, -0.35, -0.5],
        ].forEach(([jx, jy, jz]) => {
          const plaque = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), juncMat);
          plaque.rotation.z = Math.PI / 2;
          plaque.position.set(jx, jy, jz);
          juncGrp.add(plaque);
        });
        registerPart('cell_junctions', juncGrp, new THREE.Vector3(0.4, 0, -0.4));
      }

      if (showEcm) {
        const ecmGrp = new THREE.Group();
        const ecmMat = makePbr('peptidoglycan', {
          color: '#E2E8F0',
          transparent: true,
          opacity: 0.68,
        });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const pts = [
            new THREE.Vector3(Math.cos(a) * 3.05, -1.6, Math.sin(a) * 3.05),
            new THREE.Vector3(Math.cos(a + 0.45) * 3.22, 0.1, Math.sin(a + 0.45) * 3.22),
            new THREE.Vector3(Math.cos(a + 0.9) * 3.05, 1.7, Math.sin(a + 0.9) * 3.05),
          ];
          ecmGrp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.038, 6, false), ecmMat));
        }
        registerPart('ecm', ecmGrp, new THREE.Vector3(0, 0.4, -0.9));
      }
    };

    const buildWholePlantCell = (variant: PlantCellVariant) => {
      const tex = buildTexBundle();
      const dummy = new THREE.Object3D();

      // 1. Cellulose Cell Wall (Polyhedral beveled rounded-box frame)
      const wallGrp = new THREE.Group();
      const wallOuter = new THREE.Mesh(
        new THREE.BoxGeometry(5.65, 3.85, 4.15, 6, 4, 4),
        makePbr('peptidoglycan', {
          color: '#059669',
          map: tex.cellWall.map,
          bumpMap: tex.cellWall.bumpMap,
          bumpScale: 0.065,
          transparent: true,
          opacity: 0.72,
          cutaway: true,
        })
      );
      const middleLamellaEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(5.72, 3.92, 4.22)),
        new THREE.LineBasicMaterial({ color: '#6EE7B7', transparent: true, opacity: 0.55 })
      );
      wallGrp.add(wallOuter, middleLamellaEdges);
      registerPart('cell_wall', wallGrp, new THREE.Vector3(0, 0.45, -1.1), {
        shellFade: true,
        baseOpacity: 0.72,
      });

      // 2. Appressed Plasma Membrane inside Cell Wall
      const pmGrp = new THREE.Group();
      const pmBox = new THREE.Mesh(
        new THREE.BoxGeometry(5.26, 3.48, 3.78),
        makePbr('lipid_bilayer', {
          color: '#0EA5E9',
          map: tex.membrane.map,
          bumpMap: tex.membrane.bumpMap,
          bumpScale: 0.035,
          transparent: true,
          opacity: 0.46,
          cutaway: true,
        })
      );
      pmGrp.add(pmBox);
      registerPart('plasma_membrane', pmGrp, new THREE.Vector3(0, 0.3, -0.75), {
        shellFade: true,
        baseOpacity: 0.46,
      });

      // 3. Plasmodesmata (Trans-wall cytoplasmic channels with central desmotubule)
      const plasmoGrp = new THREE.Group();
      const channelMat = makePbr('protein_enzyme', { color: '#22D3EE' });
      const desmoMat = makePbr('structural_metal', { color: '#FDE68A' });
      [
        [-2.82, 0.65, -0.4],
        [-2.82, -0.55, 0.25],
        [2.82, 0.55, -0.3],
        [2.82, -0.45, 0.3],
        [-1.1, 1.92, -0.5],
        [1.1, 1.92, -0.5],
      ].forEach(([px, py, pz]) => {
        const unit = new THREE.Group();
        unit.position.set(px, py, pz);
        if (Math.abs(py) > 1.8) unit.rotation.z = 0;
        else unit.rotation.z = Math.PI / 2;
        unit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 12), channelMat));
        unit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.44, 8), desmoMat));
        plasmoGrp.add(unit);
      });
      registerPart('plasmodesmata', plasmoGrp, new THREE.Vector3(0.45, 0.35, -0.3));

      // 4. Giant Central Vacuole (Dominant turgor compartment pressing organelles to periphery)
      const vacGrp = new THREE.Group();
      vacGrp.position.set(-0.48, -0.08, -0.1);
      const tonoplast = new THREE.Mesh(
        new THREE.SphereGeometry(1.42, 34, 24),
        makePbr('capsule_gel', {
          color: '#06B6D4',
          transparent: true,
          opacity: 0.42,
          cutaway: true,
        })
      );
      tonoplast.scale.set(1.38, 0.92, 0.92);
      const sapCore = new THREE.Mesh(
        new THREE.SphereGeometry(1.25, 24, 18),
        makePbr('capsule_gel', {
          color: '#38BDF8',
          transparent: true,
          opacity: 0.22,
          cutaway: true,
        })
      );
      sapCore.scale.copy(tonoplast.scale);
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        makePbr('storage_granule', { color: '#FDE047' })
      );
      crystal.position.set(0.32, -0.15, 0);
      vacGrp.add(tonoplast, sapCore, crystal);
      registerPart('central_vacuole', vacGrp, new THREE.Vector3(-0.65, 0.25, 0.2));

      // 5. Peripheral Nucleus pressed against right-upper boundary by vacuolar turgor
      const nucGrp = new THREE.Group();
      nucGrp.position.set(1.62, 0.62, -0.22);
      const outerNuc = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 30, 22),
        makePbr('lipid_bilayer', {
          color: '#4F46E5',
          map: tex.nuclear.map,
          bumpMap: tex.nuclear.bumpMap,
          bumpScale: 0.045,
          transparent: true,
          opacity: 0.88,
          cutaway: true,
        })
      );
      const nucleolus = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 18, 14),
        makePbr('nucleic_acid', { color: '#F43F5E', emissive: '#9F1239', emissiveIntensity: 0.42 })
      );
      const chrom = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.32, 0.032, 72, 8, 2, 3),
        makePbr('nucleic_acid', { color: '#A78BFA' })
      );
      nucGrp.add(outerNuc, nucleolus, chrom);
      registerPart('nucleus', nucGrp, new THREE.Vector3(0.8, 0.55, 0));

      // 6. Rough ER & Smooth ER hugging peripheral nucleus
      const rerGrp = new THREE.Group();
      rerGrp.position.set(1.42, 0.05, 0.38);
      const rerMat = makePbr('lipid_bilayer', { color: '#2563EB' });
      const riboMat = makePbr('protein_enzyme', { color: '#FBBF24' });
      for (let i = 0; i < 3; i++) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(0.45 + i * 0.12, 0.042, 8, 20, Math.PI * 0.9),
          rerMat
        );
        arc.rotation.x = Math.PI / 2;
        arc.position.y = (i - 1) * 0.14;
        rerGrp.add(arc);
      }
      registerPart('rough_er', rerGrp, new THREE.Vector3(0.75, -0.1, 0.45));

      const serGrp = new THREE.Group();
      serGrp.position.set(1.85, -0.48, 0.35);
      const serMat = makePbr('lipid_bilayer', { color: '#14B8A6' });
      for (let t = 0; t < 4; t++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.44, 8), serMat);
        tube.rotation.set(t * 0.4, 0, t * 0.6);
        tube.position.set((t - 1.5) * 0.08, 0, 0);
        serGrp.add(tube);
      }
      registerPart('smooth_er', serGrp, new THREE.Vector3(0.95, -0.35, 0.4));

      // 7. Golgi Dictyosomes
      const golgiGrp = new THREE.Group();
      golgiGrp.position.set(1.22, -1.05, 0.25);
      for (let s = 0; s < 4; s++) {
        const sac = new THREE.Mesh(
          new THREE.TorusGeometry(0.32 + s * 0.035, 0.038, 8, 18, Math.PI * 0.8),
          makePbr('lipid_bilayer', { color: '#10B981' })
        );
        sac.rotation.x = Math.PI / 2;
        sac.position.y = (s - 1.5) * 0.065;
        golgiGrp.add(sac);
      }
      registerPart('golgi', golgiGrp, new THREE.Vector3(0.65, -0.65, 0.45));

      // 8. Chloroplasts — ONLY IN PHOTOSYNTHETIC LEAF MESOPHYLL VARIANT!
      if (variant === 'leaf_mesophyll') {
        const chloroGrp = new THREE.Group();
        [
          { pos: new THREE.Vector3(-1.82, 1.08, 0.2), rot: new THREE.Euler(0.2, 0.3, -0.2), s: 1.0 },
          { pos: new THREE.Vector3(0.25, 1.24, -0.58), rot: new THREE.Euler(-0.3, 0.6, 0.1), s: 0.95 },
          { pos: new THREE.Vector3(-1.95, -0.92, -0.35), rot: new THREE.Euler(0.15, -0.4, 0.25), s: 1.0 },
          { pos: new THREE.Vector3(0.22, -1.25, -0.55), rot: new THREE.Euler(-0.2, -0.3, -0.15), s: 0.9 },
        ].forEach((c) => addMiniChloroplast(chloroGrp, tex, c.pos, c.rot, c.s));
        registerPart('chloroplast', chloroGrp, new THREE.Vector3(-0.7, 0.55, -0.3));
      }

      // 9. Plant Mitochondria
      const mitoGrp = new THREE.Group();
      [
        { pos: new THREE.Vector3(-0.75, 1.22, 0.42), rot: new THREE.Euler(0.2, -0.4, 0.3), s: 0.86 },
        { pos: new THREE.Vector3(1.85, -1.08, -0.45), rot: new THREE.Euler(-0.2, 0.5, -0.2), s: 0.86 },
      ].forEach((m) => addMiniMitochondrion(mitoGrp, tex, m.pos, m.rot, m.s));
      registerPart('mitochondrion', mitoGrp, new THREE.Vector3(0.35, 0.5, 0.35));

      // 10. Plant Peroxisomes
      const peroxGrp = new THREE.Group();
      const peroxMat = makePbr('capsule_gel', { color: '#A3E635', transparent: true, opacity: 0.85 });
      [
        [-1.35, 1.15, -0.25],
        [0.95, -1.22, -0.2],
      ].forEach(([px, py, pz]) => {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), peroxMat);
        s.position.set(px, py, pz);
        peroxGrp.add(s);
      });
      registerPart('peroxisome', peroxGrp, new THREE.Vector3(-0.35, 0.45, 0.3));

      // 11. Free 80S Ribosomes
      const riboGrp = new THREE.Group();
      const freeCount = 30;
      const freeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 8, 8), riboMat, freeCount);
      for (let i = 0; i < freeCount; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        dummy.position.set(
          side * (1.5 + (i % 5) * 0.2),
          ((i % 7) - 3) * 0.4,
          ((i % 3) - 1) * 0.55
        );
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        freeInst.setMatrixAt(i, dummy.matrix);
      }
      freeInst.instanceMatrix.needsUpdate = true;
      riboGrp.add(freeInst);
      registerPart('ribosomes', riboGrp, new THREE.Vector3(0.3, -0.3, 0.3));

      // 12. Cortical Cytoskeleton (Plant cells organize microtubules without animal centrosomes)
      const cytoGrp = new THREE.Group();
      const mtMat = makePbr('structural_metal', { color: '#38BDF8' });
      for (let i = 0; i < 6; i++) {
        const y = -1.35 + i * 0.54;
        const pts = [
          new THREE.Vector3(-2.45, y, -1.55),
          new THREE.Vector3(0, y + 0.08, -1.65),
          new THREE.Vector3(2.45, y, -1.55),
        ];
        cytoGrp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 6, false), mtMat));
      }
      registerPart('cytoskeleton', cytoGrp, new THREE.Vector3(0, 0, -0.55));
    };

    // =========================================================================
    // LEVEL 2 & 3: DEDICATED HIGH-DETAIL ORGANELLE CHAMBERS
    // =========================================================================
    const buildLevel2OrganelleDetail = (organelleId: string) => {
      const tex = buildTexBundle();
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);

      if (organelleId === 'nucleus') {
        const envGrp = new THREE.Group();
        envGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(2.15, 42, 32),
            makePbr('capsule_gel', { color: '#6366F1', transparent: true, opacity: 0.25, cutaway: true })
          )
        );
        registerPart('nuc_envelope', envGrp, new THREE.Vector3(0, 0.6, -0.6), {
          shellFade: true,
          baseOpacity: 0.25,
        });

        const outerGrp = new THREE.Group();
        outerGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(2.08, 42, 32),
            makePbr('lipid_bilayer', {
              color: '#4F46E5',
              map: tex.nuclear.map,
              bumpMap: tex.nuclear.bumpMap,
              bumpScale: 0.06,
              transparent: true,
              opacity: 0.78,
              cutaway: true,
            })
          )
        );
        registerPart('nuc_outer_membrane', outerGrp, new THREE.Vector3(0, 0.4, -0.7), {
          shellFade: true,
          baseOpacity: 0.78,
        });

        const innerGrp = new THREE.Group();
        innerGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.88, 36, 26),
            makePbr('lipid_bilayer', {
              color: '#3730A3',
              transparent: true,
              opacity: 0.72,
              cutaway: true,
            })
          )
        );
        registerPart('nuc_inner_membrane', innerGrp, new THREE.Vector3(0, -0.35, -0.55), {
          shellFade: true,
          baseOpacity: 0.72,
        });

        // Octagonal Nuclear Pore Complexes
        const poreGrp = new THREE.Group();
        const poreMat = makePbr('protein_enzyme', {
          color: '#22D3EE',
          emissive: '#0E7490',
          emissiveIntensity: 0.35,
        });
        for (let i = 0; i < 24; i++) {
          const y = 1 - (i / 23) * 2;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const th = i * 2.3999;
          const pos = new THREE.Vector3(Math.cos(th) * r * 2.04, y * 2.04, Math.sin(th) * r * 2.04);
          if (pos.z > 0.9) continue;
          const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 8, 8), poreMat);
          rosette.position.copy(pos);
          rosette.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize());
          poreGrp.add(rosette);
        }
        registerPart('nuc_pores', poreGrp, new THREE.Vector3(0.45, 0.35, -0.35));

        const npGrp = new THREE.Group();
        npGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.76, 26, 20),
            makePbr('capsule_gel', { color: '#1E1B4B', transparent: true, opacity: 0.36, cutaway: true })
          )
        );
        registerPart('nuc_nucleoplasm', npGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.36,
        });

        const chromGrp = new THREE.Group();
        const chromPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 140; i++) {
          const t = i / 140;
          const a = t * Math.PI * 16;
          const rad = 0.7 + 0.55 * Math.sin(t * Math.PI * 4);
          chromPts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a * 0.65) * 1.1, Math.sin(a) * rad));
        }
        chromGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chromPts), 180, 0.055, 8, false),
            makePbr('nucleic_acid', { color: '#C084FC', emissive: '#6D28D9', emissiveIntensity: 0.36 })
          )
        );
        registerPart('nuc_chromatin', chromGrp, new THREE.Vector3(-0.35, 0, 0.45));

        const nuclGrp = new THREE.Group();
        nuclGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.56, 26, 20),
            makePbr('nucleic_acid', { color: '#F43F5E', emissive: '#9F1239', emissiveIntensity: 0.52 })
          )
        );
        registerPart('nuc_nucleolus', nuclGrp, new THREE.Vector3(0.35, 0.2, 0.55));
        return;
      }

      if (organelleId === 'mitochondrion') {
        const outerGrp = new THREE.Group();
        const outerMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(1.25, 2.55, 16, 32),
          makePbr('lipid_bilayer', {
            color: '#EA580C',
            transparent: true,
            opacity: 0.66,
            cutaway: true,
          })
        );
        outerMesh.rotation.z = Math.PI / 2;
        outerGrp.add(outerMesh);
        registerPart('mito_outer_membrane', outerGrp, new THREE.Vector3(0, 0.65, -0.7), {
          shellFade: true,
          baseOpacity: 0.66,
        });

        const imsGrp = new THREE.Group();
        const imsMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(1.12, 2.38, 14, 24),
          makePbr('capsule_gel', {
            color: '#FB923C',
            transparent: true,
            opacity: 0.25,
            cutaway: true,
          })
        );
        imsMesh.rotation.z = Math.PI / 2;
        imsGrp.add(imsMesh);
        registerPart('mito_intermembrane_space', imsGrp, new THREE.Vector3(0, 0.3, -0.4), {
          shellFade: true,
          baseOpacity: 0.25,
        });

        const innerGrp = new THREE.Group();
        const innerMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.96, 2.15, 14, 26),
          makePbr('lipid_bilayer', {
            color: '#F59E0B',
            map: tex.cristae.map,
            bumpMap: tex.cristae.bumpMap,
            bumpScale: 0.04,
            transparent: true,
            opacity: 0.72,
            cutaway: true,
          })
        );
        innerMesh.rotation.z = Math.PI / 2;
        innerGrp.add(innerMesh);
        registerPart('mito_inner_membrane', innerGrp, new THREE.Vector3(0, -0.45, -0.45), {
          shellFade: true,
          baseOpacity: 0.72,
        });

        const cristaeGrp = new THREE.Group();
        const cristaeMat = makePbr('protein_enzyme', { color: '#FDE047', bumpMap: tex.proteinBump, bumpScale: 0.03 });
        for (let i = -4; i <= 4; i++) {
          const fold = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.095, 10, 24), cristaeMat);
          fold.rotation.y = Math.PI / 2;
          fold.position.x = i * 0.42;
          cristaeGrp.add(fold);
        }
        registerPart('mito_cristae', cristaeGrp, new THREE.Vector3(0, 0.15, 0.35));

        const matrixGrp = new THREE.Group();
        const matCore = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.68, 1.85, 10, 18),
          makePbr('capsule_gel', { color: '#D97706', transparent: true, opacity: 0.42, cutaway: true })
        );
        matCore.rotation.z = Math.PI / 2;
        matrixGrp.add(matCore);
        registerPart('mito_matrix', matrixGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.42,
        });

        // Circular mtDNA Plasmids
        const dnaGrp = new THREE.Group();
        const dnaMat = makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.55 });
        [-0.85, 0.85].forEach((dx) => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 8, 28), dnaMat);
          ring.position.set(dx, 0.05, 0.1);
          ring.rotation.x = Math.PI / 3;
          dnaGrp.add(ring);
        });
        registerPart('mito_dna', dnaGrp, new THREE.Vector3(-0.3, 0.35, 0.55));

        // 70S-type Mitochondrial Ribosomes
        const riboGrp = new THREE.Group();
        const rInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.068, 8, 8),
          makePbr('protein_enzyme', { color: '#F472B6' }),
          18
        );
        for (let i = 0; i < 18; i++) {
          dummy.position.set(-1.1 + i * 0.13, ((i % 3) - 1) * 0.25, ((i % 4) - 1.5) * 0.18);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          rInst.setMatrixAt(i, dummy.matrix);
        }
        rInst.instanceMatrix.needsUpdate = true;
        riboGrp.add(rInst);
        registerPart('mito_ribosomes', riboGrp, new THREE.Vector3(0.3, -0.35, 0.5));

        // F0F1-ATP Synthase Lollipop Complexes lining Cristae
        const atpGrp = new THREE.Group();
        const atpMat = makePbr('structural_metal', {
          color: '#10B981',
          emissive: '#065F46',
          emissiveIntensity: 0.35,
        });
        const atpCount = 28;
        const stalkInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6),
          atpMat,
          atpCount
        );
        const headInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.068, 10, 10),
          atpMat,
          atpCount
        );
        const headOffset = new THREE.Vector3(0, 0.1, 0);
        const dirVec = new THREE.Vector3();
        let aIdx = 0;
        for (let i = -3; i <= 3; i++) {
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2 + 0.4;
            dummy.position.set(i * 0.42, Math.cos(ang) * 0.65, Math.sin(ang) * 0.65);
            dirVec.set(0, -Math.cos(ang), -Math.sin(ang)).normalize();
            dummy.quaternion.setFromUnitVectors(upVec, dirVec);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            stalkInst.setMatrixAt(aIdx, dummy.matrix);

            headOffset.set(0, 0.1, 0).applyQuaternion(dummy.quaternion);
            dummy.position.add(headOffset);
            dummy.updateMatrix();
            headInst.setMatrixAt(aIdx, dummy.matrix);
            aIdx++;
          }
        }
        stalkInst.instanceMatrix.needsUpdate = true;
        headInst.instanceMatrix.needsUpdate = true;
        stalkInst.frustumCulled = false;
        headInst.frustumCulled = false;
        stalkInst.computeBoundingSphere();
        headInst.computeBoundingSphere();
        atpGrp.add(stalkInst, headInst);
        registerPart('mito_atp_synthase', atpGrp, new THREE.Vector3(0, 0.55, 0.45));
        return;
      }

      if (organelleId === 'chloroplast') {
        const outerGrp = new THREE.Group();
        const outerMesh = new THREE.Mesh(
          new THREE.SphereGeometry(2.1, 38, 28),
          makePbr('lipid_bilayer', { color: '#059669', transparent: true, opacity: 0.62, cutaway: true })
        );
        outerMesh.scale.set(1.45, 0.72, 1.0);
        outerGrp.add(outerMesh);
        registerPart('chloro_outer_membrane', outerGrp, new THREE.Vector3(0, 0.65, -0.7), {
          shellFade: true,
          baseOpacity: 0.62,
        });

        const innerGrp = new THREE.Group();
        const innerMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.94, 34, 24),
          makePbr('lipid_bilayer', { color: '#10B981', transparent: true, opacity: 0.55, cutaway: true })
        );
        innerMesh.scale.set(1.42, 0.68, 0.96);
        innerGrp.add(innerMesh);
        registerPart('chloro_inner_membrane', innerGrp, new THREE.Vector3(0, -0.45, -0.5), {
          shellFade: true,
          baseOpacity: 0.55,
        });

        const stromaGrp = new THREE.Group();
        const stromaCore = new THREE.Mesh(
          new THREE.SphereGeometry(1.78, 24, 18),
          makePbr('capsule_gel', { color: '#064E3B', transparent: true, opacity: 0.38, cutaway: true })
        );
        stromaCore.scale.set(1.4, 0.65, 0.92);
        stromaGrp.add(stromaCore);
        registerPart('chloro_stroma', stromaGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.38,
        });

        // Grana Stacks + Thylakoids + Chlorophyll Patches + Stroma Lamellae
        const granumGrp = new THREE.Group();
        const thyGrp = new THREE.Group();
        const chlGrp = new THREE.Group();
        const lamGrp = new THREE.Group();
        const thyMat = makePbr('protein_enzyme', {
          color: '#22C55E',
          map: tex.thylakoid.map,
          bumpMap: tex.thylakoid.bumpMap,
          bumpScale: 0.03,
        });
        const chlMat = makePbr('nucleic_acid', {
          color: '#A3E635',
          emissive: '#3F6212',
          emissiveIntensity: 0.42,
        });
        const stackCoords: Array<[number, number]> = [
          [-1.35, -0.2],
          [-0.45, 0.45],
          [0.45, -0.35],
          [1.35, 0.15],
        ];
        stackCoords.forEach(([sx, sz], idx) => {
          const stackRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.48, 0.48, 0.72, 16, 1, true),
            makePbr('capsule_gel', { color: '#34D399', transparent: true, opacity: 0.22 })
          );
          stackRing.position.set(sx, 0, sz);
          granumGrp.add(stackRing);

          for (let d = 0; d < 6; d++) {
            const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.075, 18), thyMat);
            disk.position.set(sx, -0.3 + d * 0.12, sz);
            thyGrp.add(disk);

            if (d % 2 === 0) {
              const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), chlMat);
              p.position.set(sx + Math.cos(idx + d) * 0.38, -0.3 + d * 0.12, sz + Math.sin(idx + d) * 0.38);
              chlGrp.add(p);
            }
          }
        });
        for (let i = 0; i < stackCoords.length - 1; i++) {
          const [x1, z1] = stackCoords[i];
          const [x2, z2] = stackCoords[i + 1];
          const bridge = new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3([new THREE.Vector3(x1, -0.06, z1), new THREE.Vector3(x2, 0.06, z2)]),
              12,
              0.042,
              8,
              false
            ),
            thyMat
          );
          lamGrp.add(bridge);
        }
        registerPart('chloro_granum', granumGrp, new THREE.Vector3(-0.3, 0.35, 0.3));
        registerPart('chloro_thylakoid', thyGrp, new THREE.Vector3(0, 0.1, 0.45));
        registerPart('chloro_chlorophyll', chlGrp, new THREE.Vector3(0.3, 0.45, 0.5));
        registerPart('chloro_lamellae', lamGrp, new THREE.Vector3(0, -0.25, 0.3));

        const cpDnaGrp = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.036, 8, 28),
          makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.45 })
        );
        ring.position.set(-0.9, -0.45, 0.55);
        ring.rotation.x = Math.PI / 3;
        cpDnaGrp.add(ring);
        registerPart('chloro_dna', cpDnaGrp, new THREE.Vector3(-0.4, -0.35, 0.6));

        const cpRiboGrp = new THREE.Group();
        const riboInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.06, 8, 8),
          makePbr('protein_enzyme', { color: '#FBBF24' }),
          14
        );
        for (let i = 0; i < 14; i++) {
          dummy.position.set(-1.2 + i * 0.19, ((i % 3) - 1) * 0.25, 0.55 + (i % 2) * 0.2);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          riboInst.setMatrixAt(i, dummy.matrix);
        }
        riboInst.instanceMatrix.needsUpdate = true;
        cpRiboGrp.add(riboInst);
        registerPart('chloro_ribosomes', cpRiboGrp, new THREE.Vector3(0.35, -0.3, 0.6));
        return;
      }

      if (organelleId === 'plasma_membrane') {
        // High-detail Fluid-Mosaic Bilayer Slab showing Heads, Tails, Cholesterol, Proteins, Channels, Receptors, Glycoproteins & Glycolipids
        const biGrp = new THREE.Group();
        const headMat = makePbr('lipid_bilayer', { color: '#38BDF8' });
        const tailMat = makePbr('capsule_gel', { color: '#FDE047', transparent: true, opacity: 0.85 });
        const headGeo = new THREE.SphereGeometry(0.11, 10, 10);
        const tailGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6);
        const count = 11 * 7 * 2;
        const headInst = new THREE.InstancedMesh(headGeo, headMat, count);
        const tailInst = new THREE.InstancedMesh(tailGeo, tailMat, count);
        let idx = 0;
        for (let ix = -5; ix <= 5; ix++) {
          for (let iz = -3; iz <= 3; iz++) {
            const x = ix * 0.42;
            const z = iz * 0.42;
            if (Math.abs(x) < 0.45 && Math.abs(z) < 0.45) continue; // leave space for central channel
            [0.44, -0.44].forEach((ySign) => {
              dummy.position.set(x, ySign, z);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.setScalar(1);
              dummy.updateMatrix();
              headInst.setMatrixAt(idx, dummy.matrix);
              dummy.position.set(x, ySign * 0.52, z);
              dummy.updateMatrix();
              tailInst.setMatrixAt(idx, dummy.matrix);
              idx++;
            });
          }
        }
        headInst.count = idx;
        tailInst.count = idx;
        headInst.instanceMatrix.needsUpdate = true;
        tailInst.instanceMatrix.needsUpdate = true;
        biGrp.add(headInst, tailInst);
        registerPart('pm_bilayer', biGrp, new THREE.Vector3(0, -0.35, 0));

        if (liveRef.current.cellKind === 'animal') {
          const cholGrp = new THREE.Group();
          const cholMat = makePbr('storage_granule', { color: '#F59E0B' });
          [
            [-1.4, 0.16, 0.6],
            [1.1, -0.16, -0.4],
            [-0.7, -0.16, -0.9],
            [1.6, 0.16, 0.8],
          ].forEach(([cx, cy, cz]) => {
            const ring = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.08), cholMat);
            ring.position.set(cx, cy, cz);
            cholGrp.add(ring);
          });
          registerPart('pm_cholesterol', cholGrp, new THREE.Vector3(-0.35, 0.25, 0.4));
        }

        const protGrp = new THREE.Group();
        const protMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.28, 0.85, 10, 16),
          makePbr('protein_enzyme', { color: '#818CF8', bumpMap: tex.proteinBump, bumpScale: 0.03 })
        );
        protMesh.position.set(-1.55, 0.05, 0.15);
        protGrp.add(protMesh);
        registerPart('pm_proteins', protGrp, new THREE.Vector3(-0.55, 0.35, 0));

        const chanGrp = new THREE.Group();
        const chanMat = makePbr('protein_enzyme', { color: '#10B981', bumpMap: tex.proteinBump, bumpScale: 0.03 });
        const leftHalf = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.15, 16, 1, false, 0, Math.PI), chanMat);
        const rightHalf = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.15, 16, 1, false, Math.PI, Math.PI), chanMat);
        leftHalf.position.x = -0.06;
        rightHalf.position.x = 0.06;
        chanGrp.add(leftHalf, rightHalf);
        registerPart('pm_channels', chanGrp, new THREE.Vector3(0, 0.55, 0.2));

        const recGrp = new THREE.Group();
        recGrp.position.set(1.5, 0.2, -0.1);
        const rMat = makePbr('protein_enzyme', { color: '#F43F5E' });
        recGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 12), rMat));
        const forkA = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), rMat);
        forkA.position.set(-0.14, 0.65, 0);
        const forkB = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), rMat);
        forkB.position.set(0.14, 0.65, 0);
        recGrp.add(forkA, forkB);
        registerPart('pm_receptors', recGrp, new THREE.Vector3(0.55, 0.5, 0));

        const gpGrp = new THREE.Group();
        gpGrp.position.set(-0.9, 0.45, 0.75);
        gpGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 10), makePbr('protein_enzyme', { color: '#06B6D4' })));
        const sugarMat = makePbr('nucleic_acid', { color: '#A3E635' });
        for (let b = 0; b < 5; b++) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), sugarMat);
          bead.position.set((b % 2 === 0 ? 0.08 : -0.08), 0.52 + b * 0.14, 0);
          gpGrp.add(bead);
        }
        registerPart('pm_glycoproteins', gpGrp, new THREE.Vector3(-0.35, 0.65, 0.4));

        const glGrp = new THREE.Group();
        glGrp.position.set(0.85, 0.55, 0.72);
        for (let b = 0; b < 4; b++) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), makePbr('nucleic_acid', { color: '#FDE047' }));
          bead.position.set(0, 0.1 + b * 0.13, 0);
          glGrp.add(bead);
        }
        registerPart('pm_glycolipids', glGrp, new THREE.Vector3(0.35, 0.6, 0.4));
        return;
      }

      if (organelleId === 'golgi') {
        const stacks: Array<{ id: string; color: string; y: number; r: number }> = [
          { id: 'golgi_cis', color: '#10B981', y: 0.75, r: 1.35 },
          { id: 'golgi_medial', color: '#0EA5E9', y: 0.0, r: 1.55 },
          { id: 'golgi_trans', color: '#8B5CF6', y: -0.75, r: 1.38 },
        ];
        stacks.forEach((st, idx) => {
          const grp = new THREE.Group();
          const sac = new THREE.Mesh(
            new THREE.TorusGeometry(st.r, 0.18, 14, 34, Math.PI * 1.08),
            makePbr('lipid_bilayer', { color: st.color })
          );
          sac.rotation.x = Math.PI / 2;
          sac.rotation.z = -Math.PI * 0.54;
          sac.position.y = st.y;
          grp.add(sac);
          registerPart(st.id, grp, new THREE.Vector3(0, (1 - idx) * 0.65, 0));
        });

        const tvGrp = new THREE.Group();
        const tvMat = makePbr('capsule_gel', { color: '#34D399', emissive: '#065F46', emissiveIntensity: 0.35 });
        [
          [-0.95, 1.45, 0.3],
          [0.15, 1.55, 0.5],
          [0.95, 1.42, 0.2],
        ].forEach(([x, y, z]) => {
          const v = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), tvMat);
          v.position.set(x, y, z);
          tvGrp.add(v);
        });
        registerPart('golgi_transport_vesicles', tvGrp, new THREE.Vector3(0, 0.85, 0.35));

        const svGrp = new THREE.Group();
        const svMat = makePbr('capsule_gel', { color: '#22D3EE', emissive: '#0E7490', emissiveIntensity: 0.4 });
        [
          [-1.05, -1.35, 0.35],
          [0.25, -1.48, 0.55],
          [1.1, -1.3, 0.3],
        ].forEach(([x, y, z]) => {
          const v = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), svMat);
          v.position.set(x, y, z);
          svGrp.add(v);
        });
        registerPart('golgi_secretory_vesicles', svGrp, new THREE.Vector3(0, -0.85, 0.35));
        return;
      }

      // Generic High-Detail Child-Subpart Builder for Remaining Level 2/3 Organelles (RER, SER, Ribosomes, Central Vacuole, Cell Wall, Lysosome, Peroxisome, Cytoskeleton, Centrosome, etc.)
      const parentNode = EUKARYOTIC_STRUCTURE_REGISTRY[organelleId];
      const childIds = parentNode?.childIds ?? [];
      if (organelleId === 'rough_er') {
        const cistGrp = new THREE.Group();
        const lumenGrp = new THREE.Group();
        const riboGrp = new THREE.Group();
        const cistMat = makePbr('lipid_bilayer', { color: '#2563EB', transparent: true, opacity: 0.84, cutaway: true });
        const lumMat = makePbr('capsule_gel', { color: '#60A5FA', transparent: true, opacity: 0.45 });
        const rMat = makePbr('protein_enzyme', { color: '#FBBF24' });
        const cistGeo = new THREE.BoxGeometry(2.8, 0.24, 1.8);
        const lumGeo = new THREE.BoxGeometry(2.55, 0.12, 1.55);
        const rerRiboInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 10, 10), rMat, 28);
        let rrIdx = 0;
        for (let i = 0; i < 4; i++) {
          const yPos = (i - 1.5) * 0.58;
          const sac = new THREE.Mesh(cistGeo, cistMat);
          sac.position.y = yPos;
          cistGrp.add(sac);
          const lum = new THREE.Mesh(lumGeo, lumMat);
          lum.position.y = yPos;
          lumenGrp.add(lum);
          for (let rx = -3; rx <= 3; rx++) {
            dummy.position.set(rx * 0.38, yPos + 0.16, 0.45 * (rx % 2 === 0 ? 1 : -1));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            rerRiboInst.setMatrixAt(rrIdx++, dummy.matrix);
          }
        }
        rerRiboInst.instanceMatrix.needsUpdate = true;
        rerRiboInst.frustumCulled = false;
        rerRiboInst.computeBoundingSphere();
        riboGrp.add(rerRiboInst);
        registerPart('rer_cisternae', cistGrp, new THREE.Vector3(0, 0, -0.4));
        registerPart('rer_lumen', lumenGrp, new THREE.Vector3(0, 0.35, 0));
        registerPart('rer_ribosomes', riboGrp, new THREE.Vector3(0, 0.55, 0.45));
        return;
      }

      if (organelleId === 'ribosomes') {
        const lGrp = new THREE.Group();
        lGrp.position.set(0, 0.42, 0);
        lGrp.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 22), makePbr('protein_enzyme', { color: '#10B981' })));
        registerPart('ribo_large_60s', lGrp, new THREE.Vector3(0, 0.75, 0));

        const sGrp = new THREE.Group();
        sGrp.position.set(0, -0.58, 0);
        const sm = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 18), makePbr('protein_enzyme', { color: '#0EA5E9' }));
        sm.scale.set(1.25, 0.78, 0.9);
        sGrp.add(sm);
        registerPart('ribo_small_40s', sGrp, new THREE.Vector3(0, -0.75, 0));

        const rnaGrp = new THREE.Group();
        rnaGrp.add(
          new THREE.Mesh(
            new THREE.TorusKnotGeometry(0.55, 0.055, 64, 8, 2, 3),
            makePbr('nucleic_acid', { color: '#F43F5E', emissive: '#9F1239', emissiveIntensity: 0.45 })
          )
        );
        registerPart('ribo_rrna', rnaGrp, new THREE.Vector3(-0.45, 0, 0.4));

        const protGrp = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), makePbr('protein_enzyme', { color: '#FBBF24' }));
          p.position.set(Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95);
          protGrp.add(p);
        }
        registerPart('ribo_proteins', protGrp, new THREE.Vector3(0.45, 0.2, 0.4));

        const fvbGrp = new THREE.Group();
        const mRna = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 3.2, 10),
          makePbr('nucleic_acid', { color: '#22D3EE' })
        );
        mRna.rotation.z = Math.PI / 2;
        mRna.position.y = -0.1;
        fvbGrp.add(mRna);
        registerPart('ribo_free_vs_bound', fvbGrp, new THREE.Vector3(0, -0.25, 0.55));
        return;
      }

      if (organelleId === 'cytoskeleton') {
        const mfGrp = new THREE.Group();
        const mfMat = makePbr('protein_enzyme', { color: '#F472B6' });
        for (let i = -2; i <= 2; i++) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-2.1, i * 0.4, -0.6),
            new THREE.Vector3(0, i * 0.4 + 0.25, 0),
            new THREE.Vector3(2.1, i * 0.4, 0.6),
          ]);
          mfGrp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.045, 8, false), mfMat));
        }
        registerPart('cyto_microfilaments', mfGrp, new THREE.Vector3(0, 0.65, 0));

        const ifGrp = new THREE.Group();
        const ifMat = makePbr('peptidoglycan', { color: '#FBBF24' });
        for (let i = -1; i <= 1; i++) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(i * 0.9, -1.5, -0.5),
            new THREE.Vector3(i * 0.4, 0, 0.4),
            new THREE.Vector3(i * 0.9, 1.5, -0.2),
          ]);
          ifGrp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.072, 8, false), ifMat));
        }
        registerPart('cyto_intermediate', ifGrp, new THREE.Vector3(-0.55, 0, 0.3));

        const mtGrp = new THREE.Group();
        const mtMat = makePbr('structural_metal', { color: '#38BDF8' });
        for (let k = -1; k <= 1; k++) {
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.4, 13, 1, true), mtMat);
          barrel.rotation.z = Math.PI / 2;
          barrel.position.set(0, k * 0.55 - 0.1, k * 0.35);
          mtGrp.add(barrel);
        }
        registerPart('cyto_microtubules', mtGrp, new THREE.Vector3(0.55, -0.45, 0.35));
        return;
      }

      if (organelleId === 'centrosome') {
        const centGrp = new THREE.Group();
        const centMat = makePbr('structural_metal', { color: '#FBBF24' });
        const buildBarrel = (offset: THREE.Vector3, rot: THREE.Euler) => {
          const g = new THREE.Group();
          g.position.copy(offset);
          g.rotation.copy(rot);
          for (let t = 0; t < 9; t++) {
            const a = (t / 9) * Math.PI * 2;
            for (let sub = 0; sub < 3; sub++) {
              const r = 0.42 + sub * 0.06;
              const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.45, 8), centMat);
              rod.position.set(Math.cos(a + sub * 0.08) * r, 0, Math.sin(a + sub * 0.08) * r);
              g.add(rod);
            }
          }
          return g;
        };
        centGrp.add(
          buildBarrel(new THREE.Vector3(-0.65, 0, 0), new THREE.Euler(0, 0, 0)),
          buildBarrel(new THREE.Vector3(0.65, 0, 0), new THREE.Euler(Math.PI / 2, 0.2, 0))
        );
        registerPart('centro_centrioles', centGrp, new THREE.Vector3(0, 0.25, 0.35));

        const pcmGrp = new THREE.Group();
        pcmGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.75, 24, 18),
            makePbr('capsule_gel', { color: '#F59E0B', transparent: true, opacity: 0.28, cutaway: true })
          )
        );
        registerPart('centro_pcm', pcmGrp, new THREE.Vector3(0, -0.4, -0.5), {
          shellFade: true,
          baseOpacity: 0.28,
        });
        return;
      }

      // Structured Fallback High-Detail Multi-Layer Assembly for remaining organelles (cell_wall, central_vacuole, smooth_er, lysosome, peroxisome, plasmodesmata, etc.)
      if (childIds.length > 0) {
        const palette = ['#10B981', '#22D3EE', '#F59E0B', '#A78BFA'];
        childIds.forEach((cid, i) => {
          const grp = new THREE.Group();
          const rad = 1.65 - i * 0.28;
          const isOuter = i === 0;
          const mesh = new THREE.Mesh(
            organelleId === 'cell_wall'
              ? new THREE.BoxGeometry(3.2 - i * 0.35, 2.2 - i * 0.25, 2.2 - i * 0.25)
              : new THREE.SphereGeometry(Math.max(0.42, rad), 28, 22),
            makePbr(isOuter ? 'lipid_bilayer' : 'protein_enzyme', {
              color: palette[i % palette.length],
              transparent: isOuter,
              opacity: isOuter ? 0.65 : 0.9,
              cutaway: true,
            })
          );
          grp.add(mesh);
          registerPart(
            cid,
            grp,
            new THREE.Vector3((i - 1) * 0.55, (i % 2 === 0 ? 0.4 : -0.4), 0.3),
            isOuter ? { shellFade: true, baseOpacity: 0.65 } : undefined
          );
        });
      } else {
        // Standalone specialized Level 2 scene (plasmodesmata, cilia, flagellum, microvilli)
        const grp = new THREE.Group();
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 2.8, 24),
          makePbr('protein_enzyme', { color: '#22D3EE', transparent: true, opacity: 0.72, cutaway: true })
        );
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 3.0, 14),
          makePbr('structural_metal', { color: '#FBBF24' })
        );
        grp.add(cyl, core);
        for (let d = 0; d < 9; d++) {
          const a = (d / 9) * Math.PI * 2;
          const doublet = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8),
            makePbr('protein_enzyme', { color: '#10B981' })
          );
          doublet.position.set(Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44);
          grp.add(doublet);
        }
        registerPart(organelleId, grp, new THREE.Vector3(0, 0.3, 0));
      }
    };

    const rebuildScene = () => {
      partEntries = [];
      rotatingSubGroups = [];
      entryVisualCache.clear();
      liveRef.current.hoveredPartId = null;
      setHoverInfo(null);
      disposeObjectTree(modelRoot);
      modelRoot.clear();
      modelRoot.rotation.set(0, 0, 0);

      const s = liveRef.current;
      if (s.explorationLevel >= 2) {
        buildLevel2OrganelleDetail(s.activeOrganelleId);
      } else if (s.cellKind === 'animal') {
        buildWholeAnimalCell(s.animalVariant, s.ecmEnabled);
      } else {
        buildWholePlantCell(s.plantVariant);
      }

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const applyCameraPreset = (preset: CameraMacroPreset) => {
      if (preset === 'reset') {
        modelRoot.rotation.set(0, 0, 0);
      }
      const isDetail = liveRef.current.explorationLevel >= 2;
      if (preset === 'cutaway') {
        animCamPos = new THREE.Vector3(0.35, 1.8, isDetail ? 6.4 : 8.2);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'front') {
        animCamPos = new THREE.Vector3(0, 0.35, isDetail ? 7.2 : 9.4);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'top') {
        animCamPos = new THREE.Vector3(0.1, isDetail ? 7.4 : 9.6, 0.5);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else if (preset === 'nucleoid_focus') {
        const nuc = partEntries.find((e) => e.partId === 'nucleus' || e.partId === 'nuc_chromatin');
        if (nuc) {
          const framing = computeObjectFocusFraming(nuc.group, camera, 2.2);
          animCamPos = framing.camPos;
          animCamTarget = framing.target;
        }
      } else {
        animCamPos = isDetail
          ? new THREE.Vector3(4.8, 3.0, 5.8)
          : new THREE.Vector3(6.6, 4.0, 7.8);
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

      clipPlane.constant = THREE.MathUtils.lerp(4.0, 0.05, currentCutaway);

      const cutFactor = currentCutaway > 0.1 ? THREE.MathUtils.lerp(1, 0.56, currentCutaway) : 1;

      partEntries.forEach((entry) => {
        const visFlag = state.visibleParts[entry.partId] !== false;
        const isoHide =
          state.isolatedOrganelleId &&
          state.explorationLevel === 1 &&
          entry.partId !== state.isolatedOrganelleId;
        entry.group.visible = visFlag && !isoHide;
        if (!entry.group.visible) return;

        _tmpVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, currentExplode);
        entry.group.position.copy(_tmpVec);

        const isSelected = state.selectedStructureId === entry.partId;
        const isHovered = state.hoveredPartId === entry.partId;
        const prevVis = entryVisualCache.get(entry.partId);
        const targetCut = entry.shellFade ? cutFactor : 1;

        if (
          !prevVis ||
          prevVis.selected !== isSelected ||
          prevVis.hovered !== isHovered ||
          Math.abs(prevVis.cutFactor - targetCut) > 0.004
        ) {
          entryVisualCache.set(entry.partId, {
            selected: isSelected,
            hovered: isHovered,
            cutFactor: targetCut,
          });
          entry.materials.forEach((mat) => {
            if (entry.shellFade && entry.baseOpacity !== undefined) {
              mat.opacity = entry.baseOpacity * targetCut;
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

      if (state.autoRotate && !isSoftwareGl) {
        modelRoot.rotation.y += dt * 0.22;
        rotatingSubGroups.forEach((g) => {
          g.rotation.y -= dt * 0.1;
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

      const now = performance.now();
      if (now - lastScaleUpdateTs > 140) {
        lastScaleUpdateTs = now;
        const dist = camera.position.distanceTo(controls.target);
        const norm = 9.5 / Math.max(2.0, dist);
        let nextBarLabel = '5 µm';
        let nextMagLabel = '';
        let nextBarPx = 64;
        if (state.explorationLevel === 1) {
          nextBarPx = Math.round(THREE.MathUtils.clamp(64 * norm, 36, 128));
          const mag = Math.round((12000 * norm) / 500) * 500;
          nextBarLabel = '5 µm';
          nextMagLabel = `~${mag.toLocaleString()}×`;
        } else {
          const isSmall =
            state.activeOrganelleId === 'plasma_membrane' ||
            state.activeOrganelleId === 'ribosomes' ||
            state.activeOrganelleId === 'centrosome';
          nextBarPx = Math.round(THREE.MathUtils.clamp(62 * norm, 36, 128));
          const mag = Math.round(((isSmall ? 380000 : 85000) * norm) / 5000) * 5000;
          nextBarLabel = isSmall ? '50 nm' : '500 nm';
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
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let isPointerDown = false;
    let lastHoverTime = 0;
    let lastHoverX = -999;
    let lastHoverY = -999;

    const findHitPartId = (
      clientX: number,
      clientY: number
    ): { partId: string; rect: DOMRect } | null => {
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
        liveRef.current.onSelectStructure(hit.partId);
        requestRender();
      }
    };
    const onDoubleClick = (e: MouseEvent) => {
      if (liveRef.current.explorationLevel !== 1) return;
      const hit = findHitPartId(e.clientX, e.clientY);
      if (!hit) return;
      const node = EUKARYOTIC_STRUCTURE_REGISTRY[hit.partId];
      if (node && (node.supportsLevel2Detail || node.childIds.length > 0)) {
        liveRef.current.onEnterOrganelleDetail(node.structureId);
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
  }, [cellKind, animalVariant, plantVariant, ecmEnabled, explorationLevel, activeOrganelleId]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [selectedStructureId, isolatedOrganelleId, visibleParts, cutawayDepth, explodeAmount, autoRotate]);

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

  const hoveredNode: EukaryoticStructureNode | null = useMemo(() => {
    if (!hoverInfo) return null;
    return EUKARYOTIC_STRUCTURE_REGISTRY[hoverInfo.partId] ?? null;
  }, [hoverInfo]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable in this browser environment.
      </div>
    );
  }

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

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040814]/90 p-6 text-center text-xs text-amber-300">
          {isEn
            ? 'GPU WebGL context was interrupted and is restoring...'
            : 'Kết nối đồ họa WebGL tạm gián đoạn, đang tự động khôi phục...'}
        </div>
      )}

      {/* Dynamic Scale Bar & Scientific Magnification HUD */}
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
          {explorationLevel === 1
            ? isEn
              ? `Level 1 Whole ${cellKind === 'animal' ? 'Animal' : 'Plant'} Cell · Ref: 10–100 µm`
              : `Cấp độ 1 Toàn Tế bào ${cellKind === 'animal' ? 'Động vật' : 'Thực vật'} · 10–100 µm`
            : isEn
              ? `Level ${explorationLevel} Organelle Ultrastructure`
              : `Cấp độ ${explorationLevel} Chi tiết Siêu cấu trúc Bào quan`}
        </div>
      </div>

      {/* Pure UI Anatomical Hover Callout */}
      {hoverInfo && hoveredNode && (
        <div
          className="pointer-events-none absolute z-20 w-[310px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-3 text-xs shadow-2xl"
          style={{ left: `${tipLeft}px`, top: `${tipTop}px` }}
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-1.5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                Level {hoveredNode.level} · {hoveredNode.structureType.replace('_', ' ')}
              </div>
              <div className="mt-0.5 text-[13px] font-semibold text-slate-50 leading-snug">
                {isEn ? hoveredNode.nameEn : hoveredNode.nameVi}
              </div>
            </div>
          </div>

          <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold text-emerald-300">
                {isEn ? 'Composition: ' : 'Thành phần: '}
              </span>
              <span className="text-slate-200 line-clamp-2">
                {isEn ? hoveredNode.compositionEn : hoveredNode.compositionVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-cyan-300">
                {isEn ? 'Function: ' : 'Chức năng: '}
              </span>
              <span className="text-slate-200 line-clamp-2">
                {isEn ? hoveredNode.biologicalFunctionEn : hoveredNode.biologicalFunctionVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-amber-300">
                {isEn ? 'Scale: ' : 'Kích thước: '}
              </span>
              <span className="text-slate-300">{isEn ? hoveredNode.scaleEn : hoveredNode.scaleVi}</span>
            </div>
          </div>

          <div className="mt-2 border-t border-slate-800/80 pt-1 font-mono text-[10px] text-slate-400">
            {explorationLevel === 1 && hoveredNode.supportsLevel2Detail
              ? isEn
                ? 'Click to inspect · Double-click to open Level 2 Detail'
                : 'Nhấn để chọn · Nhấn đúp để vào chi tiết Cấp độ 2'
              : isEn
                ? 'Click to lock 10-field Scientific Inspector'
                : 'Nhấn chuột để khóa bảng 10 trường khoa học'}
          </div>
        </div>
      )}
    </div>
  );
}
