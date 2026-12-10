import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import {
  createEukaryoticMembraneTextures,
  createNuclearEnvelopeTextures,
  createProteinSurfaceBumpMap,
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
import {
  buildP6ReplicationAndRepair3D,
  buildP7TranscriptionAndRna3D,
  buildP8CellCycleDynamics3D,
} from './nuclearAdvanced3dBuilders';
import type {
  CameraMacroPreset,
  CellularActivityParams,
  ChromatinDrillLevel,
  EukaryoticCellKind,
  EukaryoticStructureNode,
  HistoneModificationKey,
  NuclearActivityKind,
  NuclearFocusSceneId,
  NuclearVisualizationMode,
  NucleosomeBuilderState,
  P5PathwayFlowId,
  P5TrackableCargoId,
} from './types';

interface NuclearUltrastructure3DViewportProps {
  cellKind: EukaryoticCellKind;
  focusScene: NuclearFocusSceneId;
  visualMode: NuclearVisualizationMode;
  chromatinLevel: ChromatinDrillLevel;
  activeHistoneMods: HistoneModificationKey[];
  nucleosomeBuilder?: NucleosomeBuilderState;
  activeNuclearActivity: NuclearActivityKind;
  activityProgress: number; // 0..1
  activityParams: CellularActivityParams;
  selectedStructureId: string;
  visibleParts: Record<string, boolean>;
  isolatedNpcPartId?: string | null;
  npcCrossSectionActive?: boolean;
  p5TrackCargo?: P5TrackableCargoId;
  p5ActiveFlow?: P5PathwayFlowId;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  autoRotate: boolean;
  cameraPresetReq: { preset: CameraMacroPreset; nonce: number } | null;
  focusPartReq: { partId: string; nonce: number } | null;
  onSelectStructure: (structureId: string) => void;
  onSelectFocusScene?: (scene: NuclearFocusSceneId) => void;
}

interface PartAnimEntry {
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
const _trackVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

export function NuclearUltrastructure3DViewport({
  cellKind,
  focusScene,
  visualMode,
  chromatinLevel,
  activeHistoneMods,
  nucleosomeBuilder,
  activeNuclearActivity,
  activityProgress,
  activityParams,
  selectedStructureId,
  visibleParts,
  isolatedNpcPartId = null,
  npcCrossSectionActive = false,
  p5TrackCargo = 'none',
  p5ActiveFlow = 'all',
  cutawayDepth,
  explodeAmount,
  autoRotate,
  cameraPresetReq,
  focusPartReq,
  onSelectStructure,
  onSelectFocusScene,
}: NuclearUltrastructure3DViewportProps) {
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
    barLabel: '1 µm',
    magLabel: '~45,000×',
    barPx: 66,
  });

  const liveRef = useRef({
    cellKind,
    focusScene,
    visualMode,
    chromatinLevel,
    activeHistoneMods,
    nucleosomeBuilder,
    activeNuclearActivity,
    activityProgress,
    activityParams,
    selectedStructureId,
    hoveredPartId: null as string | null,
    visibleParts,
    isolatedNpcPartId,
    npcCrossSectionActive,
    p5TrackCargo,
    p5ActiveFlow,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    onSelectStructure,
    onSelectFocusScene,
  });
  liveRef.current.cellKind = cellKind;
  liveRef.current.focusScene = focusScene;
  liveRef.current.visualMode = visualMode;
  liveRef.current.chromatinLevel = chromatinLevel;
  liveRef.current.activeHistoneMods = activeHistoneMods;
  liveRef.current.nucleosomeBuilder = nucleosomeBuilder;
  liveRef.current.activeNuclearActivity = activeNuclearActivity;
  liveRef.current.activityProgress = activityProgress;
  liveRef.current.activityParams = activityParams;
  liveRef.current.selectedStructureId = selectedStructureId;
  liveRef.current.visibleParts = visibleParts;
  liveRef.current.isolatedNpcPartId = isolatedNpcPartId;
  liveRef.current.npcCrossSectionActive = npcCrossSectionActive;
  liveRef.current.p5TrackCargo = p5TrackCargo;
  liveRef.current.p5ActiveFlow = p5ActiveFlow;
  liveRef.current.cutawayDepth = cutawayDepth;
  liveRef.current.explodeAmount = explodeAmount;
  liveRef.current.autoRotate = autoRotate;
  liveRef.current.onSelectStructure = onSelectStructure;
  liveRef.current.onSelectFocusScene = onSelectFocusScene;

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
      cameraPos: [4.8, 2.8, 5.6],
      target: [0, 0.1, 0],
      fov: 42,
      minDistance: 1.5,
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

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.4);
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

    let partEntries: PartAnimEntry[] = [];
    let updateDynamicCallback:
      | ((p: number, mode: NuclearVisualizationMode, prm: CellularActivityParams) => void)
      | null = null;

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

    // Helper: Build an 8-fold Nuclear Pore Complex rosette with cytoplasmic filaments & nuclear basket
    const createNpcUnit = (
      scale: number,
      detail: 'full' | 'compact',
      mats: {
        scaffold: THREE.Material;
        inner: THREE.Material;
        fgMesh: THREE.Material;
        filaments: THREE.Material;
        basket: THREE.Material;
      }
    ): THREE.Group => {
      const grp = new THREE.Group();

      // 3 Coaxial Scaffold Rings (Outer Cytoplasmic, Inner Channel Ring, Outer Nuclear)
      const cytoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.48 * scale, 0.095 * scale, 8, detail === 'full' ? 24 : 8),
        mats.scaffold
      );
      cytoRing.position.z = 0.24 * scale;

      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.36 * scale, 0.11 * scale, 8, detail === 'full' ? 24 : 8),
        mats.inner
      );

      const nucRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.46 * scale, 0.09 * scale, 8, detail === 'full' ? 24 : 8),
        mats.scaffold
      );
      nucRing.position.z = -0.24 * scale;

      // Central FG-Nup Selective Hydrogel Mesh Cylinder
      const fgMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * scale, 0.24 * scale, 0.42 * scale, 12, 1, true),
        mats.fgMesh
      );
      fgMesh.rotation.x = Math.PI / 2;

      grp.add(cytoRing, innerRing, nucRing, fgMesh);

      if (detail === 'full') {
        // 8-fold Y-complex spokes, 8 Cytoplasmic Filaments (+z) & 8-strut Nuclear Basket (-z)
        const terminalBasketRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.22 * scale, 0.036 * scale, 8, 16),
          mats.basket
        );
        terminalBasketRing.position.z = -0.92 * scale;
        grp.add(terminalBasketRing);

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const x = Math.cos(ang) * 0.44 * scale;
          const y = Math.sin(ang) * 0.44 * scale;

          // Y-complex modular spoke
          const spoke = new THREE.Mesh(
            new THREE.BoxGeometry(0.11 * scale, 0.11 * scale, 0.52 * scale),
            mats.scaffold
          );
          spoke.position.set(x, y, 0);
          grp.add(spoke);

          // Cytoplasmic filament waving outward (+z)
          const cPts = [
            new THREE.Vector3(x, y, 0.26 * scale),
            new THREE.Vector3(x * 1.15, y * 1.15, 0.56 * scale),
            new THREE.Vector3(x * 0.92, y * 0.92, 0.86 * scale),
          ];
          const cFil = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cPts), 8, 0.025 * scale, 6, false),
            mats.filaments
          );
          grp.add(cFil);

          // Nuclear basket strut converging toward distal ring (-z)
          const bPts = [
            new THREE.Vector3(x * 0.95, y * 0.95, -0.26 * scale),
            new THREE.Vector3(Math.cos(ang) * 0.22 * scale, Math.sin(ang) * 0.22 * scale, -0.92 * scale),
          ];
          const bStrut = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bPts), 4, 0.022 * scale, 6, false),
            mats.basket
          );
          grp.add(bStrut);
        }
      }
      return grp;
    };

    const buildScene = () => {
      disposeObjectTree(modelRoot);
      modelRoot.clear();
      partEntries = [];
      entryVisualCache.clear();
      updateDynamicCallback = null;

      const curCell = liveRef.current.cellKind;
      const sceneId = liveRef.current.focusScene;
      const mode = liveRef.current.visualMode;
      const cLevel = liveRef.current.chromatinLevel;
      const hMods = liveRef.current.activeHistoneMods;

      const texNuc = createNuclearEnvelopeTextures(anisotropy);
      const texMem = createEukaryoticMembraneTextures(anisotropy);
      const bumpProt = createProteinSurfaceBumpMap(anisotropy);

      // =========================================================================
      // SCENE 1: NUCLEUS OVERVIEW (Full U1 Subcellular Architecture)
      // =========================================================================
      if (sceneId === 'overview') {
        // 1. Outer Nuclear Membrane + ER Continuity Patch
        const onmGrp = new THREE.Group();
        const onmMesh = new THREE.Mesh(
          new THREE.SphereGeometry(2.14, 42, 30),
          makePbr('lipid_bilayer', {
            color: '#4F46E5',
            map: texNuc.map,
            bumpMap: texNuc.bumpMap,
            bumpScale: 0.055,
            transparent: true,
            opacity: 0.72,
            cutaway: true,
          })
        );
        onmGrp.add(onmMesh);
        registerPart('nuc_outer_membrane', onmGrp, new THREE.Vector3(0, 0.65, -0.65), {
          shellFade: true,
          baseOpacity: 0.72,
        });

        // ONM–RER Continuity Sheet attached externally
        const erBridgeGrp = new THREE.Group();
        const erMat = makePbr('lipid_bilayer', { color: '#2563EB', transparent: true, opacity: 0.8 });
        for (let r = 0; r < 3; r++) {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(2.34 + r * 0.22, 0.075, 10, 26, Math.PI * 0.55),
            erMat
          );
          arc.rotation.set(Math.PI / 2.2, 0.2 * r, -0.8);
          arc.position.set(0.15, (r - 1) * 0.22, -0.2);
          erBridgeGrp.add(arc);
        }
        registerPart('nuc_onm_er_continuity', erBridgeGrp, new THREE.Vector3(0.65, 0.35, -0.4));

        // 2. Perinuclear Space (~20-40 nm gap indicator shell)
        const periGrp = new THREE.Group();
        periGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(2.01, 34, 24),
            makePbr('capsule_gel', {
              color: '#38BDF8',
              transparent: true,
              opacity: mode === 'explanatory' ? 0.36 : 0.16,
              cutaway: true,
            })
          )
        );
        registerPart('nuc_perinuclear_space', periGrp, new THREE.Vector3(-0.35, 0.45, -0.35), {
          shellFade: true,
          baseOpacity: mode === 'explanatory' ? 0.36 : 0.16,
        });

        // 3. Inner Nuclear Membrane
        const inmGrp = new THREE.Group();
        inmGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.88, 36, 26),
            makePbr('lipid_bilayer', {
              color: '#3730A3',
              map: texMem.map,
              transparent: true,
              opacity: 0.68,
              cutaway: true,
            })
          )
        );
        registerPart('nuc_inner_membrane', inmGrp, new THREE.Vector3(0, -0.45, -0.45), {
          shellFade: true,
          baseOpacity: 0.68,
        });

        // 4. Fibrous Nuclear Lamina Meshwork (STRICTLY Fibrous weave — NOT a solid membrane!)
        const laminaGrp = new THREE.Group();
        const laminaColor = curCell === 'animal' ? '#F59E0B' : '#10B981';
        const laminaMat = makePbr('structural_metal', {
          color: laminaColor,
          emissive: curCell === 'animal' ? '#92400E' : '#065F46',
          emissiveIntensity: 0.25,
          cutaway: true,
        });
        for (let ringIdx = 0; ringIdx < 7; ringIdx++) {
          const lat = -0.82 + (ringIdx / 6) * 1.64;
          const r = Math.sqrt(Math.max(0.08, 1 - lat * lat)) * 1.81;
          const fibRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 6, 36), laminaMat);
          fibRing.rotation.x = Math.PI / 2;
          fibRing.position.y = lat * 1.81;
          laminaGrp.add(fibRing);
        }
        for (let lon = 0; lon < 8; lon++) {
          const meridian = new THREE.Mesh(new THREE.TorusGeometry(1.81, 0.02, 6, 36), laminaMat);
          meridian.rotation.y = (lon / 8) * Math.PI;
          laminaGrp.add(meridian);
        }
        registerPart('nuc_lamina', laminaGrp, new THREE.Vector3(-0.45, -0.35, 0.3));

        // 5. 8-Fold Nuclear Pore Complexes piercing envelope
        const poreGrp = new THREE.Group();
        const npcMats = {
          scaffold: makePbr('protein_enzyme', { color: '#22D3EE', bumpMap: bumpProt, bumpScale: 0.02 }),
          inner: makePbr('protein_enzyme', { color: '#06B6D4' }),
          fgMesh: makePbr('capsule_gel', { color: '#67E8F9', transparent: true, opacity: 0.45 }),
          filaments: makePbr('structural_metal', { color: '#38BDF8' }),
          basket: makePbr('structural_metal', { color: '#A5F3FC' }),
        };
        for (let i = 0; i < 20; i++) {
          const y = 1 - (i / 19) * 2;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const th = i * 2.3999;
          const pos = new THREE.Vector3(Math.cos(th) * r * 2.02, y * 2.02, Math.sin(th) * r * 2.02);
          if (pos.z > 0.75) continue;
          const unit = createNpcUnit(0.32, 'compact', npcMats);
          unit.position.copy(pos);
          unit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize());
          poreGrp.add(unit);
        }
        registerPart('nuc_pores', poreGrp, new THREE.Vector3(0.45, 0.4, -0.25));

        // 6. Structured Nucleoplasm + Non-Membrane-Bound Nuclear Bodies
        const npGrp = new THREE.Group();
        npGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.72, 26, 20),
            makePbr('capsule_gel', { color: '#1E1B4B', transparent: true, opacity: 0.24, cutaway: true })
          )
        );
        registerPart('nuc_nucleoplasm', npGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.24,
        });

        // Nuclear Speckles (Clusters)
        const spkGrp = new THREE.Group();
        const spkMat = makePbr('protein_enzyme', { color: '#34D399', emissive: '#065F46', emissiveIntensity: 0.35 });
        [
          [-0.78, 0.55, 0.28],
          [0.82, -0.58, 0.22],
          [-0.42, -0.82, -0.25],
        ].forEach(([sx, sy, sz]) => {
          const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), spkMat);
          c.position.set(sx, sy, sz);
          spkGrp.add(c);
        });
        registerPart('nuc_body_speckles', spkGrp, new THREE.Vector3(-0.3, 0.2, 0.35));

        // Cajal Bodies (near nucleolus)
        const cajGrp = new THREE.Group();
        const cajMat = makePbr('protein_enzyme', { color: '#FBBF24', emissive: '#B45309', emissiveIntensity: 0.35 });
        [
          [0.62, 0.56, 0.38],
          [-0.25, 0.85, -0.18],
        ].forEach(([cx, cy, cz]) => {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), cajMat);
          b.position.set(cx, cy, cz);
          cajGrp.add(b);
        });
        registerPart('nuc_body_cajal', cajGrp, new THREE.Vector3(0.3, 0.3, 0.35));

        // PML Nuclear Bodies (Hollow spheres)
        const pmlGrp = new THREE.Group();
        const pmlMat = makePbr('structural_metal', { color: '#F472B6', emissive: '#9D174D', emissiveIntensity: 0.32 });
        [
          [-0.95, -0.15, 0.15],
          [0.35, -0.95, 0.32],
        ].forEach(([px, py, pz]) => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), pmlMat);
          ring.position.set(px, py, pz);
          pmlGrp.add(ring);
        });
        registerPart('nuc_body_pml', pmlGrp, new THREE.Vector3(-0.3, -0.2, 0.3));

        // 7. Euchromatin (Interior Open) vs Peripheral Heterochromatin (Lamina-Tethered)
        const euGrp = new THREE.Group();
        const euPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 110; i++) {
          const t = i / 110;
          const a = t * Math.PI * 12;
          const rad = 0.42 + 0.38 * Math.sin(t * Math.PI * 3);
          euPts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a * 0.7) * 0.95, Math.sin(a) * rad));
        }
        euGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(euPts), 140, 0.042, 8, false),
            makePbr('nucleic_acid', { color: '#C084FC', emissive: '#7E22CE', emissiveIntensity: 0.38 })
          )
        );
        registerPart('chrom_euchromatin', euGrp, new THREE.Vector3(-0.25, 0.1, 0.45));

        const hetGrp = new THREE.Group();
        const hetMat = makePbr('nucleic_acid', { color: '#6D28D9' });
        for (let h = 0; h < 6; h++) {
          const ang = (h / 6) * Math.PI * 2;
          const clump = new THREE.Mesh(new THREE.TorusKnotGeometry(0.18, 0.045, 36, 6, 2, 3), hetMat);
          clump.position.set(Math.cos(ang) * 1.48, Math.sin(h * 1.3) * 0.72, Math.sin(ang) * 1.48);
          hetGrp.add(clump);
        }
        registerPart('chrom_heterochromatin', hetGrp, new THREE.Vector3(0.35, -0.25, 0.45));

        // 8. Tripartite Reference Nucleolus (FC / DFC / GC nested inside core)
        const fcGrp = new THREE.Group();
        fcGrp.position.set(0.24, 0.18, 0.25);
        fcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.19, 18, 14),
            makePbr('nucleic_acid', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.5 })
          )
        );
        registerPart('nucleolus_fc', fcGrp, new THREE.Vector3(0.2, 0.2, 0.5));

        const dfcGrp = new THREE.Group();
        dfcGrp.position.copy(fcGrp.position);
        dfcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.34, 20, 16),
            makePbr('nucleic_acid', {
              color: '#FB7185',
              emissive: '#BE123C',
              emissiveIntensity: 0.4,
              transparent: true,
              opacity: 0.68,
              cutaway: true,
            })
          )
        );
        registerPart('nucleolus_dfc', dfcGrp, new THREE.Vector3(0.35, 0.25, 0.55));

        const gcGrp = new THREE.Group();
        gcGrp.position.copy(fcGrp.position);
        gcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.54, 24, 18),
            makePbr('protein_enzyme', {
              color: '#E11D48',
              transparent: true,
              opacity: 0.45,
              cutaway: true,
            })
          )
        );
        registerPart('nucleolus_gc', gcGrp, new THREE.Vector3(0.5, 0.3, 0.6));

        // Dynamic particles + P5 Integrated Flow Trajectories (mRNA vs rRNA/Ribosome Biogenesis)
        const shuttle = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 12, 10),
          makePbr('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.85 })
        );
        const mrnaCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.22, 0.14, 0.25),
          new THREE.Vector3(-0.76, 0.54, 0.28),
          new THREE.Vector3(0.45, 0.42, -0.05),
          new THREE.Vector3(1.96, 0.28, -0.18),
          new THREE.Vector3(2.82, 0.34, -0.22),
        ]);
        const rrnaCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.24, 0.18, 0.25),
          new THREE.Vector3(0.95, -0.02, 0.1),
          new THREE.Vector3(1.96, -0.16, -0.18),
          new THREE.Vector3(2.85, -0.22, -0.22),
        ]);
        const nlsCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(2.85, 0.06, -0.18),
          new THREE.Vector3(1.96, 0.04, -0.18),
          new THREE.Vector3(0.45, 0.15, 0.15),
          new THREE.Vector3(0.24, 0.18, 0.25),
        ]);
        const activeFlowFilter = liveRef.current.p5ActiveFlow;
        const showMrnaFlow =
          activeFlowFilter !== 'rrna_biogenesis' &&
          (liveRef.current.p5TrackCargo === 'mrna' || liveRef.current.visualMode !== 'structural');
        const showRrnaFlow =
          activeFlowFilter !== 'mrna_biogenesis' &&
          (liveRef.current.p5TrackCargo === 'pre40s' ||
            liveRef.current.p5TrackCargo === 'pre60s' ||
            liveRef.current.p5TrackCargo === 'nls_cargo' ||
            liveRef.current.visualMode !== 'structural');
        const mrnaGuide = new THREE.Mesh(
          new THREE.TubeGeometry(mrnaCurve, 36, 0.026, 8, false),
          makePbr('protein_enzyme', {
            color: '#10B981',
            emissive: '#059669',
            emissiveIntensity: 0.72,
            transparent: true,
            opacity: 0.68,
          })
        );
        mrnaGuide.visible = showMrnaFlow;
        const rrnaGuide = new THREE.Mesh(
          new THREE.TubeGeometry(rrnaCurve, 32, 0.026, 8, false),
          makePbr('protein_enzyme', {
            color: '#F59E0B',
            emissive: '#B45309',
            emissiveIntensity: 0.72,
            transparent: true,
            opacity: 0.68,
          })
        );
        rrnaGuide.visible = showRrnaFlow;

        const trackedBeacon = new THREE.Group();
        const beaconOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.135, 16, 14),
          makePbr('protein_enzyme', { color: '#10B981', emissive: '#10B981', emissiveIntensity: 0.95 })
        );
        const beaconHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.23, 0.022, 8, 24),
          makePbr('structural_metal', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.8 })
        );
        trackedBeacon.add(beaconOrb, beaconHalo);
        trackedBeacon.visible = false;
        modelRoot.add(shuttle, mrnaGuide, rrnaGuide, trackedBeacon);

        updateDynamicCallback = (p, m) => {
          shuttle.visible = (m === 'dynamic' || m === 'explanatory') && liveRef.current.p5TrackCargo === 'none';
          if (shuttle.visible) {
            const ang = p * Math.PI * 2;
            const r = 1.45 + Math.sin(p * Math.PI * 4) * 0.85;
            shuttle.position.set(Math.cos(ang * 0.25) * r, Math.sin(p * Math.PI * 2) * 0.45, -0.35);
          }
          const trackId = liveRef.current.p5TrackCargo;
          trackedBeacon.visible = trackId !== 'none';
          if (trackId !== 'none') {
            const t = THREE.MathUtils.clamp(p, 0, 1);
            const curve =
              trackId === 'mrna' ? mrnaCurve : trackId === 'nls_cargo' ? nlsCurve : rrnaCurve;
            curve.getPointAt(t, _trackVec);
            trackedBeacon.position.copy(_trackVec);
            beaconHalo.rotation.y = p * Math.PI * 4;
            beaconHalo.rotation.x = Math.PI * 0.28;
            const hex =
              trackId === 'mrna'
                ? '#10B981'
                : trackId === 'nls_cargo'
                  ? '#F472B6'
                  : trackId === 'pre40s'
                    ? '#22D3EE'
                    : '#F59E0B';
            const mat = beaconOrb.material as THREE.MeshStandardMaterial;
            mat.color.set(hex);
            mat.emissive.set(hex);
            beaconOrb.scale.setScalar(trackId === 'pre60s' ? 1.25 : trackId === 'pre40s' ? 0.92 : 1.0);
          }
        };
        return;
      }

      // =========================================================================
      // SCENE 2: NUCLEAR ENVELOPE CROSS-SECTION & ONM–RER CONTINUITY (U1.1)
      // =========================================================================
      if (sceneId === 'nuclear_envelope') {
        const makeSlab = (y: number, h: number, color: string, opacity = 0.86) =>
          new THREE.Mesh(
            new THREE.BoxGeometry(4.4, h, 3.0),
            makePbr('lipid_bilayer', { color, transparent: opacity < 1, opacity, map: texMem.map })
          ).translateY(y);

        const onmGrp = new THREE.Group();
        onmGrp.add(makeSlab(0.82, 0.18, '#4F46E5', 0.92));
        // Attached 80S ribosomes on cytoplasmic face of ONM
        const riboMat = makePbr('protein_enzyme', { color: '#FBBF24' });
        for (let i = -3; i <= 3; i++) {
          const r = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), riboMat);
          r.position.set(i * 0.55, 0.98, 0.35 * ((i % 2) * 2 - 1));
          onmGrp.add(r);
        }
        registerPart('nuc_outer_membrane', onmGrp, new THREE.Vector3(0, 1.05, 0));

        // ONM–RER continuity arch on right side
        const erGrp = new THREE.Group();
        const erCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.65, 0.82, 0),
          new THREE.Vector3(2.45, 1.35, 0.1),
          new THREE.Vector3(3.15, 1.85, -0.1),
        ]);
        erGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(erCurve, 18, 0.24, 10, false),
            makePbr('lipid_bilayer', { color: '#2563EB', transparent: true, opacity: 0.85 })
          )
        );
        registerPart('nuc_onm_er_continuity', erGrp, new THREE.Vector3(0.75, 0.95, 0));

        // Perinuclear Space (~20-40 nm)
        const periGrp = new THREE.Group();
        periGrp.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(4.3, 0.42, 2.9),
            makePbr('capsule_gel', { color: '#22D3EE', transparent: true, opacity: 0.28 })
          ).translateY(0.45)
        );
        registerPart('nuc_perinuclear_space', periGrp, new THREE.Vector3(0, 0.55, 0), {
          shellFade: true,
          baseOpacity: 0.28,
        });

        // LINC SUN-KASH Complexes spanning Perinuclear Space
        const lincGrp = new THREE.Group();
        const lincMat = makePbr('protein_enzyme', { color: '#10B981', emissive: '#047857', emissiveIntensity: 0.35 });
        [-1.3, 1.25].forEach((lx) => {
          const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.96, 10), lincMat);
          bridge.position.set(lx, 0.45, 0.65);
          lincGrp.add(bridge);
        });
        registerPart('nuc_linc_complex', lincGrp, new THREE.Vector3(0, 0.45, 0.35));

        // Inner Nuclear Membrane
        const inmGrp = new THREE.Group();
        inmGrp.add(makeSlab(0.08, 0.18, '#3730A3', 0.92));
        registerPart('nuc_inner_membrane', inmGrp, new THREE.Vector3(0, -0.25, 0));

        // Fibrous Nuclear Lamina Meshwork underneath INM
        const lamGrp = new THREE.Group();
        const lamMat = makePbr('structural_metal', {
          color: curCell === 'animal' ? '#F59E0B' : '#10B981',
        });
        for (let r = -4; r <= 4; r++) {
          const barA = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 4.2, 8), lamMat);
          barA.rotation.z = Math.PI / 2;
          barA.position.set(0, -0.14, r * 0.32);
          lamGrp.add(barA);

          const barB = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.8, 8), lamMat);
          barB.rotation.x = Math.PI / 2;
          barB.position.set(r * 0.48, -0.14, 0);
          lamGrp.add(barB);
        }
        registerPart('nuc_lamina', lamGrp, new THREE.Vector3(0, -0.85, 0));

        // Embedded Central NPC spanning both membranes
        const npcGrp = createNpcUnit(0.88, 'full', {
          scaffold: makePbr('protein_enzyme', { color: '#22D3EE', bumpMap: bumpProt, bumpScale: 0.03 }),
          inner: makePbr('protein_enzyme', { color: '#06B6D4' }),
          fgMesh: makePbr('capsule_gel', { color: '#67E8F9', transparent: true, opacity: 0.48 }),
          filaments: makePbr('structural_metal', { color: '#38BDF8' }),
          basket: makePbr('structural_metal', { color: '#A5F3FC' }),
        });
        npcGrp.rotation.x = -Math.PI / 2;
        npcGrp.position.set(0, 0.45, 0);
        registerPart('nuc_pores', npcGrp, new THREE.Vector3(0, 0.2, 0));
        return;
      }

      // =========================================================================
      // SCENE 3: P2 NUCLEAR PORE COMPLEX (9 DISCRETE PARTS + CROSS-SECTION + 4 TRANSPORT MODULES)
      // =========================================================================
      if (sceneId === 'npc_complex') {
        const crossCut = Boolean(liveRef.current.npcCrossSectionActive);
        const arcSpan = crossCut ? Math.PI * 1.32 : Math.PI * 2;
        const arcSteps = crossCut ? 26 : 36;
        const includeSector = (ang: number) => !crossCut || ang <= arcSpan + 0.04;

        // Curved ONM-INM pore lipid bilayer cuff surrounding the NPC
        const memRingGrp = new THREE.Group();
        memRingGrp.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(1.56, 0.3, 16, arcSteps, arcSpan),
            makePbr('lipid_bilayer', { color: '#4338CA', transparent: true, opacity: 0.56, cutaway: true })
          )
        );
        registerPart('nuc_envelope', memRingGrp, new THREE.Vector3(0, 0, -0.7), {
          shellFade: true,
          baseOpacity: 0.56,
        });

        // 1. Cytoplasmic Ring (+Z, Y-complex double outer coat)
        const cytoRingGrp = new THREE.Group();
        const scafMat = makePbr('protein_enzyme', { color: '#22D3EE', bumpMap: bumpProt, bumpScale: 0.03 });
        const cytoRingMesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.18, 0.145, 12, arcSteps, arcSpan),
          scafMat
        );
        cytoRingMesh.position.z = 0.5;
        cytoRingGrp.add(cytoRingMesh);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const node = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.16), scafMat);
          node.position.set(Math.cos(ang) * 1.18, Math.sin(ang) * 1.18, 0.56);
          node.rotation.z = ang;
          cytoRingGrp.add(node);
        }
        registerPart('npc_cytoplasmic_ring', cytoRingGrp, new THREE.Vector3(0.32, 0.28, 0.55));

        // 2. Outer Scaffold Bridges (8 axial Y-complex spokes spanning rings)
        const outerScafGrp = new THREE.Group();
        const outerMat = makePbr('protein_enzyme', { color: '#06B6D4', bumpMap: bumpProt, bumpScale: 0.02 });
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.96), outerMat);
          spoke.position.set(Math.cos(ang) * 1.12, Math.sin(ang) * 1.12, 0);
          spoke.rotation.z = ang;
          outerScafGrp.add(spoke);
        }
        registerPart('npc_outer_scaffold', outerScafGrp, new THREE.Vector3(0.62, 0, 0));

        // 3. Inner Ring Scaffold (Equatorial elastic ring)
        const innerRingGrp = new THREE.Group();
        const innerMat = makePbr('protein_enzyme', { color: '#0284C7' });
        innerRingGrp.add(
          new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.19, 12, arcSteps, arcSpan), innerMat)
        );
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const block = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.34), innerMat);
          block.position.set(Math.cos(ang) * 0.88, Math.sin(ang) * 0.88, 0);
          block.rotation.z = ang;
          innerRingGrp.add(block);
        }
        registerPart('npc_inner_ring', innerRingGrp, new THREE.Vector3(-0.55, 0, 0));

        // 4. Nuclear Ring (-Z, nucleoplasmic Y-complex ring)
        const nucRingGrp = new THREE.Group();
        const nucRingMat = makePbr('protein_enzyme', { color: '#38BDF8', bumpMap: bumpProt, bumpScale: 0.03 });
        const nucRingMesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.14, 0.14, 12, arcSteps, arcSpan),
          nucRingMat
        );
        nucRingMesh.position.z = -0.5;
        nucRingGrp.add(nucRingMesh);
        registerPart('npc_nuclear_ring', nucRingGrp, new THREE.Vector3(-0.32, -0.28, -0.55));

        // 5. Membrane-Associated Nucleoporins (POMs: gp210 / NDC1 / POM121 anchors)
        const memNupGrp = new THREE.Group();
        const memNupMat = makePbr('structural_metal', {
          color: curCell === 'plant' ? '#34D399' : '#818CF8',
          emissive: curCell === 'plant' ? '#065F46' : '#3730A3',
          emissiveIntensity: 0.32,
        });
        for (let i = 0; i < 8; i++) {
          const ang = ((i + 0.5) / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const pom = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 10), memNupMat);
          pom.rotation.z = ang + Math.PI / 2;
          pom.position.set(Math.cos(ang) * 1.24, Math.sin(ang) * 1.24, 0);
          memNupGrp.add(pom);
        }
        registerPart('npc_membrane_nups', memNupGrp, new THREE.Vector3(0.45, -0.45, 0));

        // 6. Central Transport Channel (~40-55 nm open conduit cylinder)
        const chanGrp = new THREE.Group();
        const chanMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 0.94, arcSteps, 1, true, 0, arcSpan),
          makePbr('capsule_gel', { color: '#22D3EE', transparent: true, opacity: 0.34 })
        );
        chanMesh.rotation.x = Math.PI / 2;
        if (crossCut) chanMesh.rotation.y = Math.PI / 2;
        chanGrp.add(chanMesh);
        registerPart('npc_central_channel', chanGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.38,
        });

        // 7. FG-Nucleoporins (Intrinsically disordered selective hydrogel mesh — illustrative)
        const fgGrp = new THREE.Group();
        const fgStrandMat = makePbr('protein_enzyme', {
          color: '#A5F3FC',
          emissive: '#0E7490',
          emissiveIntensity: 0.28,
        });
        for (let s = 0; s < 12; s++) {
          const ang = (s / 12) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const strand = new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3([
                new THREE.Vector3(Math.cos(ang) * 0.64, Math.sin(ang) * 0.64, 0.24),
                new THREE.Vector3(Math.cos(ang + 0.5) * 0.16, Math.sin(ang + 0.5) * 0.16, 0),
                new THREE.Vector3(Math.cos(ang + 1.0) * 0.64, Math.sin(ang + 1.0) * 0.64, -0.24),
              ]),
              10,
              0.024,
              6,
              false
            ),
            fgStrandMat
          );
          fgGrp.add(strand);
        }
        registerPart('npc_fg_nucleoporins', fgGrp, new THREE.Vector3(0, 0.25, 0));

        // 8. Cytoplasmic Filaments (+Z, Nup358/RanBP2 & Dbp5 hub)
        const cFilGrp = new THREE.Group();
        const cFilMat = makePbr('structural_metal', { color: '#38BDF8' });
        const dbp5BeadMat = makePbr('protein_enzyme', {
          color: '#F59E0B',
          emissive: '#B45309',
          emissiveIntensity: 0.4,
        });
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          const x = Math.cos(ang) * 1.15;
          const y = Math.sin(ang) * 1.15;
          cFilGrp.add(
            new THREE.Mesh(
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3([
                  new THREE.Vector3(x, y, 0.52),
                  new THREE.Vector3(x * 1.18, y * 1.18, 1.25),
                  new THREE.Vector3(x * 0.96, y * 0.96, 1.85),
                ]),
                10,
                0.045,
                8,
                false
              ),
              cFilMat
            )
          );
          const dbpBead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), dbp5BeadMat);
          dbpBead.position.set(x * 0.92, y * 0.92, 0.92);
          cFilGrp.add(dbpBead);
        }
        registerPart('npc_cytoplasmic_filaments', cFilGrp, new THREE.Vector3(0, 0, 0.95));

        // 9. Nuclear Basket (-Z, Tpr/Nup153 or Plant NUA/Nup136)
        const basketGrp = new THREE.Group();
        const basMat = makePbr('structural_metal', { color: '#A78BFA' });
        const distalRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.065, 10, crossCut ? 18 : 24, arcSpan),
          basMat
        );
        distalRing.position.z = -1.95;
        basketGrp.add(distalRing);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (!includeSector(ang)) continue;
          basketGrp.add(
            new THREE.Mesh(
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3([
                  new THREE.Vector3(Math.cos(ang) * 1.1, Math.sin(ang) * 1.1, -0.52),
                  new THREE.Vector3(Math.cos(ang) * 0.56, Math.sin(ang) * 0.56, -1.95),
                ]),
                6,
                0.04,
                8,
                false
              ),
              basMat
            )
          );
        }
        registerPart('npc_nuclear_basket', basketGrp, new THREE.Vector3(0, 0, -0.95));

        // 4-Module Dynamic Transport Complex (Passive, NLS Import, NES Export, RNA/mRNP Export)
        const cargoGrp = new THREE.Group();
        const cargoSphere = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 1),
          makePbr('protein_enzyme', { color: '#10B981', emissive: '#047857', emissiveIntensity: 0.6 })
        );
        const mrnpStrand = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.21, 0.045, 32, 6, 2, 3),
          makePbr('nucleic_acid', { color: '#34D399', emissive: '#047857', emissiveIntensity: 0.65 })
        );
        mrnpStrand.visible = false;
        const receptorCap = new THREE.Mesh(
          new THREE.TorusGeometry(0.26, 0.065, 8, 18),
          makePbr('protein_enzyme', { color: '#F59E0B', emissive: '#B45309', emissiveIntensity: 0.45 })
        );
        const ranOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 14, 12),
          makePbr('protein_enzyme', { color: '#F43F5E', emissive: '#BE123C', emissiveIntensity: 0.65 })
        );
        ranOrb.position.set(0.24, 0.22, 0);
        const p5NpcRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.38, 0.024, 8, 22),
          makePbr('structural_metal', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.85 })
        );
        p5NpcRing.visible = false;
        cargoGrp.add(cargoSphere, mrnpStrand, receptorCap, ranOrb, p5NpcRing);
        registerPart('npc_ran_transport_complex', cargoGrp, new THREE.Vector3(0, 0.35, 0));

        updateDynamicCallback = (p, _mode, prm) => {
          const track = liveRef.current.p5TrackCargo;
          p5NpcRing.visible = track !== 'none';
          const dir =
            track === 'mrna'
              ? 'rna_export'
              : track === 'nls_cargo'
                ? 'import'
                : track === 'pre40s' || track === 'pre60s'
                  ? 'export'
                  : prm.npcDirection;
          const isPassive = dir === 'passive_small';
          const isRnaExport = dir === 'rna_export';
          const blockedPassive = isPassive && prm.cargoSizeKDa > 40;
          const blockedRan = !isPassive && !isRnaExport && !prm.ranGradientActive;

          cargoSphere.visible = !isRnaExport;
          mrnpStrand.visible = isRnaExport;
          receptorCap.visible = isRnaExport ? p < 0.78 : !isPassive;
          ranOrb.visible =
            !isPassive && !isRnaExport && prm.ranGradientActive && (dir === 'export' || p > 0.58);

          const scaleFactor =
            track === 'pre60s'
              ? 1.15
              : track === 'pre40s'
                ? 0.82
                : THREE.MathUtils.clamp(0.45 + (prm.cargoSizeKDa / 120) * 0.85, 0.45, 1.3);
          cargoSphere.scale.setScalar(scaleFactor);

          if (blockedPassive || blockedRan) {
            const stallZ = dir === 'export' ? -0.92 : 0.92;
            cargoGrp.position.set(0, 0, stallZ + Math.sin(p * Math.PI * 8) * 0.08);
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set('#F43F5E');
          } else if (isRnaExport) {
            cargoGrp.position.set(0, Math.sin(p * Math.PI * 3) * 0.07, THREE.MathUtils.lerp(-1.95, 1.95, p));
            cargoGrp.rotation.y = p * Math.PI * 2;
            receptorCap.scale.setScalar(p < 0.75 ? 1.05 : 0.65);
          } else if (dir === 'export') {
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set(
              track === 'pre60s' ? '#F59E0B' : '#22D3EE'
            );
            cargoGrp.position.set(0, 0, THREE.MathUtils.lerp(-1.95, 1.95, p));
            cargoGrp.rotation.z = p * Math.PI * 2;
          } else if (isPassive) {
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set('#34D399');
            const zOsc = Math.sin(p * Math.PI * 2) * 1.95;
            cargoGrp.position.set(0, 0, zOsc);
          } else {
            (cargoSphere.material as THREE.MeshStandardMaterial).color.set(
              track === 'nls_cargo' ? '#F472B6' : '#10B981'
            );
            cargoGrp.position.set(0, 0, THREE.MathUtils.lerp(1.95, -1.95, p));
            cargoGrp.rotation.z = -p * Math.PI * 2;
          }
          p5NpcRing.rotation.y = p * Math.PI * 4;
        };
        return;
      }

      // =========================================================================
      // SCENE 4: NUCLEAR LAMINA (Organism-Filtered Fibrous Meshwork, U1.3)
      // =========================================================================
      if (sceneId === 'nuclear_lamina') {
        const inmPatch = new THREE.Group();
        inmPatch.add(
          new THREE.Mesh(
            new THREE.CylinderGeometry(2.8, 2.8, 0.14, 36, 1, false, 0, Math.PI),
            makePbr('lipid_bilayer', { color: '#3730A3', transparent: true, opacity: 0.45 })
          ).rotateX(Math.PI / 2).translateZ(-0.55)
        );
        registerPart('nuc_inner_membrane', inmPatch, new THREE.Vector3(0, 0, -0.8), {
          shellFade: true,
          baseOpacity: 0.45,
        });

        // Fibrous Meshwork: Animal Lamin A/C + Lamin B1/B2 vs Plant NMCP/CRWN
        if (curCell === 'animal') {
          const acGrp = new THREE.Group();
          const acMat = makePbr('structural_metal', { color: '#F59E0B', emissive: '#92400E', emissiveIntensity: 0.3 });
          for (let i = -4; i <= 4; i++) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 4.4, 8), acMat);
            rod.rotation.z = Math.PI / 4;
            rod.position.set(i * 0.45, 0, 0.06);
            acGrp.add(rod);
          }
          registerPart('nuc_lamin_ac', acGrp, new THREE.Vector3(-0.35, 0.35, 0.2));

          const bGrp = new THREE.Group();
          const bMat = makePbr('structural_metal', { color: '#FB7185', emissive: '#9F1239', emissiveIntensity: 0.3 });
          for (let i = -4; i <= 4; i++) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 4.4, 8), bMat);
            rod.rotation.z = -Math.PI / 4;
            rod.position.set(i * 0.45, 0, -0.06);
            bGrp.add(rod);
          }
          registerPart('nuc_lamin_b1_b2', bGrp, new THREE.Vector3(0.35, -0.35, -0.15));
        } else {
          const plantLamGrp = new THREE.Group();
          const plantMat = makePbr('structural_metal', { color: '#10B981', emissive: '#065F46', emissiveIntensity: 0.32 });
          for (let i = -4; i <= 4; i++) {
            const rodA = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 4.3, 8), plantMat);
            rodA.rotation.z = Math.PI / 3;
            rodA.position.set(i * 0.45, 0, 0);
            const rodB = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 4.3, 8), plantMat);
            rodB.rotation.z = -Math.PI / 3;
            rodB.position.set(i * 0.45, 0, 0.04);
            plantLamGrp.add(rodA, rodB);
          }
          registerPart('nuc_lamina_plant_analogs', plantLamGrp, new THREE.Vector3(0, 0.25, 0.25));
        }

        // INM Anchors + Tethered Peripheral Heterochromatin Loops
        const ancGrp = new THREE.Group();
        const ancMat = makePbr('protein_enzyme', { color: '#22D3EE' });
        [
          [-1.1, 0.85, -0.25],
          [0.0, 0.1, -0.25],
          [1.15, -0.75, -0.25],
        ].forEach(([ax, ay, az]) => {
          const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), ancMat);
          node.position.set(ax, ay, az);
          ancGrp.add(node);
        });
        registerPart('nuc_lamina_inm_anchors', ancGrp, new THREE.Vector3(0, 0, -0.4));

        const hetLoopGrp = new THREE.Group();
        const loopCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.1, 0.85, 0.1),
          new THREE.Vector3(-0.6, 1.35, 0.85),
          new THREE.Vector3(0.0, 0.1, 0.12),
          new THREE.Vector3(0.65, -0.95, 0.9),
          new THREE.Vector3(1.15, -0.75, 0.1),
        ]);
        hetLoopGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(loopCurve, 64, 0.095, 10, false),
            makePbr('nucleic_acid', { color: '#7C3AED', emissive: '#4C1D95', emissiveIntensity: 0.35 })
          )
        );
        registerPart('chrom_heterochromatin', hetLoopGrp, new THREE.Vector3(0, 0, 0.85));
        return;
      }

      // =========================================================================
      // SCENE 5: P3 CHROMATIN, 8-STAGE NUCLEOSOME BUILDER & INDIVIDUAL HISTONES
      // =========================================================================
      if (sceneId === 'chromatin_nucleosome') {
        const strandA = makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0E7490', emissiveIntensity: 0.38 });
        const strandB = makePbr('nucleic_acid', { color: '#38BDF8', emissive: '#0369A1', emissiveIntensity: 0.32 });
        const h2aMat = makePbr('protein_enzyme', { color: '#38BDF8', bumpMap: bumpProt, bumpScale: 0.025 });
        const h2bMat = makePbr('protein_enzyme', { color: '#2DD4BF', bumpMap: bumpProt, bumpScale: 0.025 });
        const h3Mat = makePbr('protein_enzyme', { color: '#10B981', bumpMap: bumpProt, bumpScale: 0.025 });
        const h4Mat = makePbr('protein_enzyme', { color: '#F59E0B', bumpMap: bumpProt, bumpScale: 0.025 });
        const h1Mat = makePbr('protein_enzyme', { color: '#EC4899', emissive: '#9D174D', emissiveIntensity: 0.42 });

        const nb = liveRef.current.nucleosomeBuilder;
        const fallbackStage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 =
          cLevel === 1
            ? 1
            : cLevel === 2
              ? 2
              : cLevel === 3
                ? 3
                : cLevel === 4
                  ? 5
                  : cLevel === 5
                    ? 7
                    : 8;
        const nbStage = nb?.stage ?? fallbackStage;
        const dnaSeparated = Boolean(nb?.dnaSeparated);
        const compareMode = Boolean(nb?.compareConfigMode);
        const locusColor = nb?.activeGeneSymbol === 'rDNA_NOR' ? '#FBBF24' : '#34D399';

        // Helper for asymmetric major/minor groove B-DNA rungs
        const buildAsymmetricHelix = (dnaGrp: THREE.Group, separated: boolean) => {
          const pts1: THREE.Vector3[] = [];
          const pts2: THREE.Vector3[] = [];
          const grooveOffset = Math.PI * 0.76; // asymmetric major vs minor groove (~137 deg)
          for (let i = 0; i <= 88; i++) {
            const t = i / 88;
            const x = -2.6 + t * 5.2;
            const ang = t * Math.PI * 5.4;
            const unzipSpread = separated && t > 0.48 ? ((t - 0.48) / 0.52) * 0.72 : 0;
            pts1.push(new THREE.Vector3(x, Math.cos(ang) * 0.54 + unzipSpread, Math.sin(ang) * 0.54));
            pts2.push(
              new THREE.Vector3(
                x,
                Math.cos(ang + grooveOffset) * 0.54 - unzipSpread,
                Math.sin(ang + grooveOffset) * 0.54
              )
            );
          }
          dnaGrp.add(
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts1), 96, 0.072, 10, false), strandA),
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 96, 0.072, 10, false), strandB)
          );
          const atMat = makePbr('storage_granule', { color: '#FDE047', emissive: '#854D0E', emissiveIntensity: 0.25 });
          const gcMat = makePbr('protein_enzyme', { color: '#10B981', emissive: '#065F46', emissiveIntensity: 0.28 });
          for (let i = 3; i < 86; i += 4) {
            if (separated && i > 44) continue;
            const d = pts1[i].distanceTo(pts2[i]);
            const mid = pts1[i].clone().add(pts2[i]).multiplyScalar(0.5);
            const rung = new THREE.Mesh(
              new THREE.CylinderGeometry(0.03, 0.03, Math.max(0.25, d * 0.92), 6),
              i % 8 === 3 ? atMat : gcMat
            );
            rung.position.copy(mid);
            rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pts1[i].clone().sub(pts2[i]).normalize());
            dnaGrp.add(rung);
          }
          // Active locus ring tag on dsDNA
          const locusRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.68, 0.032, 8, 22),
            makePbr('protein_enzyme', { color: locusColor, emissive: locusColor, emissiveIntensity: 0.65 })
          );
          locusRing.rotation.y = Math.PI / 2;
          locusRing.position.set(-0.6, 0, 0);
          dnaGrp.add(locusRing);
        };

        // Helper for 5 individually selectable/hideable histones
        const registerIndividualHistones = (spreadMode: boolean) => {
          const sp = spreadMode ? 1.48 : 0.44;
          const h2aGrp = new THREE.Group();
          const h2bGrp = new THREE.Group();
          const h3Grp = new THREE.Group();
          const h4Grp = new THREE.Group();

          const addPair = (
            grp: THREE.Group,
            mat: THREE.Material,
            positions: Array<[number, number, number]>
          ) => {
            positions.forEach(([px, py, pz], idx) => {
              const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), mat);
              body.scale.set(1.08, 0.84, 0.96);
              body.position.set(px, py, pz);
              grp.add(body);
              const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.56, 7), mat);
              tail.position.set(px * 1.45, py + (idx === 0 ? 0.34 : -0.34), pz * 1.45);
              tail.rotation.z = idx === 0 ? 0.45 : -0.45;
              grp.add(tail);
            });
          };

          addPair(h3Grp, h3Mat, [
            [-sp * 0.62, 0.32 * sp, 0.34 * sp],
            [sp * 0.62, 0.32 * sp, -0.34 * sp],
          ]);
          addPair(h4Grp, h4Mat, [
            [-sp * 0.62, -0.32 * sp, 0.34 * sp],
            [sp * 0.62, -0.32 * sp, -0.34 * sp],
          ]);
          addPair(h2aGrp, h2aMat, [
            [-sp * 1.15, 0.3 * sp, -0.42 * sp],
            [sp * 1.15, 0.3 * sp, 0.42 * sp],
          ]);
          addPair(h2bGrp, h2bMat, [
            [-sp * 1.15, -0.3 * sp, -0.42 * sp],
            [sp * 1.15, -0.3 * sp, 0.42 * sp],
          ]);

          registerPart('chrom_histone_h3', h3Grp, new THREE.Vector3(0, 0.4, 0.4));
          registerPart('chrom_histone_h4', h4Grp, new THREE.Vector3(0, -0.4, 0.4));
          registerPart('chrom_histone_h2a', h2aGrp, new THREE.Vector3(-0.65, 0.3, -0.35));
          registerPart('chrom_histone_h2b', h2bGrp, new THREE.Vector3(0.65, -0.3, -0.35));
        };

        // Side-by-Side Open Euchromatin vs Compacted Heterochromatin Comparison Mode
        if (compareMode) {
          const buildSideArray = (
            xOffset: number,
            condensed: boolean,
            partId: string
          ) => {
            const grp = new THREE.Group();
            grp.position.set(xOffset, 0, 0);
            const count = 7;
            const nucInst = new THREE.InstancedMesh(
              new THREE.CylinderGeometry(0.28, 0.28, 0.15, 16),
              makePbr('protein_enzyme', { color: condensed ? '#F59E0B' : '#10B981' }),
              count
            );
            const wrapInst = new THREE.InstancedMesh(
              new THREE.TorusGeometry(0.31, 0.042, 8, 18),
              condensed ? strandB : strandA,
              count
            );
            const dummy = new THREE.Object3D();
            const pts: THREE.Vector3[] = [];
            for (let i = 0; i < count; i++) {
              const span = condensed ? 0.29 : 0.48;
              const y = (i - (count - 1) / 2) * span;
              const rad = condensed ? 0.42 : 0.78;
              const ang = i * (condensed ? 1.75 : 0.92);
              const pos = new THREE.Vector3(Math.cos(ang) * rad * 0.55, y, Math.sin(ang) * rad * 0.55);
              pts.push(pos);
              dummy.position.copy(pos);
              dummy.rotation.set(ang * 0.4, i * 0.6, 0.35);
              dummy.updateMatrix();
              nucInst.setMatrixAt(i, dummy.matrix);
              wrapInst.setMatrixAt(i, dummy.matrix);
              if (condensed) {
                const h1Lock = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), h1Mat);
                h1Lock.position.copy(pos).add(new THREE.Vector3(0.22, 0.05, 0.16));
                grp.add(h1Lock);
              } else if (i % 2 === 0) {
                const acTag = new THREE.Mesh(
                  new THREE.SphereGeometry(0.085, 8, 8),
                  makePbr('protein_enzyme', { color: '#10B981', emissive: '#059669', emissiveIntensity: 0.7 })
                );
                acTag.position.copy(pos).add(new THREE.Vector3(-0.24, 0.14, 0.18));
                grp.add(acTag);
              }
            }
            nucInst.instanceMatrix.needsUpdate = true;
            wrapInst.instanceMatrix.needsUpdate = true;
            const link = new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.036, 7, false),
              condensed ? strandB : strandA
            );
            grp.add(nucInst, wrapInst, link);
            registerPart(partId, grp, new THREE.Vector3(xOffset * 0.35, 0, 0));
          };

          buildSideArray(-1.55, false, 'chrom_euchromatin');
          buildSideArray(1.55, true, 'chrom_heterochromatin');

          // Center comparison divider bar
          const divGrp = new THREE.Group();
          const bar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.018, 3.2, 8),
            makePbr('structural_metal', { color: '#64748B', transparent: true, opacity: 0.45 })
          );
          divGrp.add(bar);
          registerPart('chrom_histone_tails', divGrp, new THREE.Vector3(0, 0, 0));
          return;
        }

        // Stage 1: B-dsDNA Double Helix
        if (nbStage === 1) {
          const dnaGrp = new THREE.Group();
          buildAsymmetricHelix(dnaGrp, dnaSeparated);
          registerPart('chrom_dna_helix', dnaGrp, new THREE.Vector3(0, 0, 0));
          return;
        }

        // Stages 2 & 3: 4 Core Histones -> 8-subunit Octamer Core
        if (nbStage === 2 || nbStage === 3) {
          registerIndividualHistones(nbStage === 2);
          if (nbStage === 3) {
            const octRing = new THREE.Group();
            const halo = new THREE.Mesh(
              new THREE.TorusGeometry(0.86, 0.03, 8, 28),
              makePbr('protein_enzyme', { color: '#34D399', transparent: true, opacity: 0.4 })
            );
            halo.rotation.x = Math.PI / 2;
            octRing.add(halo);
            registerPart('chrom_histone_octamer', octRing, new THREE.Vector3(0, 0, 0));
          }
          return;
        }

        // Stages 4–7: Electrostatic Docking -> 147 bp Nucleosome -> Linker DNA -> Chromatosome + H1
        if (nbStage >= 4 && nbStage <= 7) {
          // 4 individual histone octamer wedges (selectable & toggleable individually!)
          const addSector = (id: string, mat: THREE.Material, pos: [number, number, number]) => {
            const g = new THREE.Group();
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.34, 18), mat);
            cyl.position.set(pos[0], pos[1], pos[2]);
            g.add(cyl);
            registerPart(id, g, new THREE.Vector3(pos[0] * 1.4, pos[1] * 1.4, pos[2] * 1.4));
          };
          addSector('chrom_histone_h3', h3Mat, [0, 0.22, 0.16]);
          addSector('chrom_histone_h4', h4Mat, [0, -0.22, 0.16]);
          addSector('chrom_histone_h2a', h2aMat, [-0.24, 0.16, -0.18]);
          addSector('chrom_histone_h2b', h2bMat, [0.24, -0.16, -0.18]);

          // Superhelical DNA wrap (separated lifts outward cleanly to inspect octamer surface)
          const wrapGrp = new THREE.Group();
          const wrapPtsA: THREE.Vector3[] = [];
          const wrapPtsB: THREE.Vector3[] = [];
          const turns = nbStage === 4 ? 1.15 : 1.65;
          const wrapRad = dnaSeparated ? 1.66 : nbStage === 4 ? 1.26 : 1.04;
          const yLift = dnaSeparated ? 0.85 : 0;
          for (let i = 0; i <= 116; i++) {
            const t = i / 116;
            const ang = -t * Math.PI * 2 * turns;
            const y = 0.46 - t * 0.92 + yLift * (0.65 + 0.35 * Math.sin(t * Math.PI));
            wrapPtsA.push(new THREE.Vector3(Math.cos(ang) * wrapRad, y, Math.sin(ang) * wrapRad));
            wrapPtsB.push(
              new THREE.Vector3(
                Math.cos(ang + 0.14) * (wrapRad + 0.08),
                y - 0.09,
                Math.sin(ang + 0.14) * (wrapRad + 0.08)
              )
            );
          }

          if (nbStage >= 6) {
            const pinch = nbStage === 7 ? 0.38 : 0.95;
            wrapPtsA.unshift(new THREE.Vector3(1.92, 0.82 + yLift * 0.4, pinch));
            wrapPtsA.push(new THREE.Vector3(-1.92, -0.82 + yLift * 0.4, pinch + 0.2));
            wrapPtsB.unshift(new THREE.Vector3(1.92, 0.72 + yLift * 0.4, pinch + 0.08));
            wrapPtsB.push(new THREE.Vector3(-1.92, -0.92 + yLift * 0.4, pinch + 0.28));
          }

          wrapGrp.add(
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wrapPtsA), 140, 0.072, 10, false), strandA),
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wrapPtsB), 140, 0.064, 10, false), strandB)
          );

          // Electrostatic contact markers at Stage 4
          if (nbStage === 4 && !dnaSeparated) {
            for (let k = 0; k < 7; k++) {
              const ang = -(k / 7) * Math.PI * 2.2;
              const orb = new THREE.Mesh(
                new THREE.SphereGeometry(0.085, 10, 8),
                makePbr('protein_enzyme', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.75 })
              );
              orb.position.set(Math.cos(ang) * 0.96, 0.38 - k * 0.12, Math.sin(ang) * 0.96);
              wrapGrp.add(orb);
            }
          }

          // Active gene locus collar at Stage >= 6
          if (nbStage >= 6) {
            const locusCuff = new THREE.Mesh(
              new THREE.TorusGeometry(0.18, 0.036, 8, 18),
              makePbr('protein_enzyme', { color: locusColor, emissive: locusColor, emissiveIntensity: 0.8 })
            );
            locusCuff.position.set(1.55, 0.68 + yLift * 0.35, nbStage === 7 ? 0.52 : 0.95);
            locusCuff.rotation.y = 0.85;
            wrapGrp.add(locusCuff);
          }

          registerPart(
            nbStage === 6 ? 'chrom_linker_h1' : 'chrom_nucleosome',
            wrapGrp,
            new THREE.Vector3(0, 0.45, 0)
          );

          // Epigenetic Histone Tail Modifications
          const tailGrp = new THREE.Group();
          const modColorMap: Record<HistoneModificationKey, string> = {
            acetylation: '#10B981',
            methylation_active: '#22D3EE',
            methylation_repressive: '#F43F5E',
            phosphorylation: '#F59E0B',
            ubiquitination: '#A78BFA',
          };
          const activeMods = hMods.length > 0 ? hMods : (['acetylation'] as HistoneModificationKey[]);
          for (let t = 0; t < 4; t++) {
            const ang = (t / 4) * Math.PI * 2 + 0.4;
            const tailStem = new THREE.Mesh(
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3([
                  new THREE.Vector3(Math.cos(ang) * 0.66, (t % 2 === 0 ? 1 : -1) * 0.3, Math.sin(ang) * 0.66),
                  new THREE.Vector3(Math.cos(ang) * 1.32, (t % 2 === 0 ? 1 : -1) * 0.58, Math.sin(ang) * 1.32),
                ]),
                8,
                0.03,
                6,
                false
              ),
              h3Mat
            );
            tailGrp.add(tailStem);
            const modKey = activeMods[t % activeMods.length];
            const badge = new THREE.Mesh(
              new THREE.SphereGeometry(0.105, 14, 12),
              makePbr('protein_enzyme', {
                color: modColorMap[modKey],
                emissive: modColorMap[modKey],
                emissiveIntensity: 0.65,
              })
            );
            badge.position.set(Math.cos(ang) * 1.36, (t % 2 === 0 ? 1 : -1) * 0.61, Math.sin(ang) * 1.36);
            tailGrp.add(badge);
          }
          registerPart('chrom_histone_tails', tailGrp, new THREE.Vector3(0.45, 0.25, 0.45));

          // Linker Histone H1 at Stage 7 (chrom_histone_h1 discrete selectable & hideable!)
          if (nbStage === 7) {
            const h1Grp = new THREE.Group();
            const h1Body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.4, 10, 16), h1Mat);
            h1Body.position.set(0.86, 0.0, 0.72);
            h1Grp.add(h1Body);
            registerPart('chrom_histone_h1', h1Grp, new THREE.Vector3(0.4, 0, 0.8));
          }
          return;
        }

        // Stage 8 / Level 6 & 7: Dynamic ~5–24 nm Heterogeneous Chromatin Domains & SWI/SNF Remodeling
        const fiberGrp = new THREE.Group();
        const isHetero =
          cLevel === 7 ||
          liveRef.current.activityParams.chromatinState === 'heterochromatin' ||
          hMods.includes('methylation_repressive');
        const nucleosomeCount = 10;
        const nucBeads: THREE.Mesh[] = [];
        const wrapRings: THREE.Mesh[] = [];
        const h1Locks: THREE.Mesh[] = [];
        const basePosArr: THREE.Vector3[] = [];

        for (let i = 0; i < nucleosomeCount; i++) {
          const spacing = isHetero ? 0.34 : 0.56;
          const x = (i - (nucleosomeCount - 1) / 2) * spacing;
          const rad = isHetero ? 0.56 : 1.02;
          const ang = i * (isHetero ? 1.62 : 0.88);
          const pos = new THREE.Vector3(x, Math.sin(ang) * rad * 0.52, Math.cos(ang) * rad * 0.52);
          basePosArr.push(pos);

          const nMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.3, 0.3, 0.15, 16),
            makePbr('protein_enzyme', { color: isHetero ? '#F59E0B' : '#10B981' })
          );
          nMesh.position.copy(pos);
          nMesh.rotation.set(ang * 0.45, i * 0.35, 0.38);
          nucBeads.push(nMesh);
          fiberGrp.add(nMesh);

          const wMesh = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.042, 8, 18), strandA);
          wMesh.position.copy(pos);
          wMesh.rotation.copy(nMesh.rotation);
          wrapRings.push(wMesh);
          fiberGrp.add(wMesh);

          const h1Bead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), h1Mat);
          h1Bead.position.copy(pos).add(new THREE.Vector3(0.18, 0.22, 0.15));
          h1Locks.push(h1Bead);
          fiberGrp.add(h1Bead);
        }

        const linkerTube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(basePosArr), 110, 0.04, 8, false),
          strandB
        );
        fiberGrp.add(linkerTube);

        // Active Gene Locus glow cuff at central promoter region
        const locusMarker = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.036, 8, 18),
          makePbr('protein_enzyme', { color: locusColor, emissive: locusColor, emissiveIntensity: 0.78 })
        );
        locusMarker.position.set(0, 0.18, 0);
        fiberGrp.add(locusMarker);

        // RNA Pol II docked on open promoter in Euchromatin / NFR
        const polII = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28, 1),
          makePbr('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.55 })
        );
        polII.position.set(0, 0.72, 0);
        fiberGrp.add(polII);

        registerPart(
          isHetero ? 'chrom_heterochromatin' : 'chrom_euchromatin',
          fiberGrp,
          new THREE.Vector3(0, 0, 0)
        );

        updateDynamicCallback = (p, _m, prm) => {
          const action = prm.remodelingAction ?? 'none';
          const heteroNow =
            action !== 'evict' &&
            (prm.chromatinState === 'heterochromatin' ||
              (!prm.histoneAcetylated && prm.histoneH1Bound));

          for (let i = 0; i < nucleosomeCount; i++) {
            const base = basePosArr[i];
            const isCenterPromoter = i === 4 || i === 5;
            let dx = 0;
            let dy = 0;
            if (action === 'slide') {
              dx = i < 5 ? -0.42 : 0.42;
            } else if (action === 'reposition') {
              dx = (i - 4.5) * 0.11;
            } else if (action === 'evict' && isCenterPromoter) {
              dy = 1.25;
            }
            nucBeads[i].position.set(base.x + dx, base.y + dy, base.z);
            wrapRings[i].position.set(base.x + dx, base.y + (action === 'evict' && isCenterPromoter ? 0 : dy), base.z);
            nucBeads[i].visible = !(action === 'evict' && isCenterPromoter);
            h1Locks[i].visible = prm.histoneH1Bound && action !== 'evict';
            h1Locks[i].position.set(base.x + dx + 0.18, base.y + dy + 0.22, base.z + 0.15);
          }

          polII.visible = !heteroNow || action === 'slide';
          if (polII.visible) {
            polII.position.x = THREE.MathUtils.lerp(-1.9, 1.9, p);
          }
          fiberGrp.scale.x = heteroNow ? 0.72 : 1.12;
        };
        return;
      }

      // =========================================================================
      // SCENE 6: P4 TRIPARTITE REFERENCE NUCLEOLUS (FC · rDNA/Pol I · DFC · 5S Pol III · GC · Pre-40S/60S)
      // =========================================================================
      if (sceneId === 'nucleolus_tripartite') {
        // 1. Inner Fibrillar Center (FC) shell
        const fcGrp = new THREE.Group();
        fcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.64, 24, 18),
            makePbr('nucleic_acid', {
              color: '#FDE047',
              emissive: '#CA8A04',
              emissiveIntensity: 0.35,
              transparent: true,
              opacity: 0.45,
              cutaway: true,
            })
          )
        );
        registerPart('nucleolus_fc', fcGrp, new THREE.Vector3(-0.7, 0.2, 0), {
          shellFade: true,
          baseOpacity: 0.45,
        });

        // 2. rDNA NOR Repeats & RNA Pol I Holoenzyme (PDB 8A43) inside FC / FC-DFC interface
        const rdnaPol1Grp = new THREE.Group();
        const rDnaLoop = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.36, 0.042, 64, 8, 2, 3),
          makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.55 })
        );
        const pol1Mat = makePbr('protein_enzyme', { color: '#34D399', emissive: '#059669', emissiveIntensity: 0.45 });
        [
          [0.42, 0.18, 0.28],
          [-0.36, -0.24, 0.32],
          [0.12, 0.4, -0.25],
        ].forEach(([px, py, pz]) => {
          const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 1), pol1Mat);
          p.position.set(px, py, pz);
          rdnaPol1Grp.add(p);
        });
        rdnaPol1Grp.add(rDnaLoop);
        registerPart('nucleolus_rdna_pol1', rdnaPol1Grp, new THREE.Vector3(-0.95, -0.25, 0.25));

        // 3. Middle Dense Fibrillar Component (DFC): nascent pre-rRNA & snoRNP collar
        const dfcGrp = new THREE.Group();
        dfcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.18, 28, 22),
            makePbr('nucleic_acid', {
              color: '#FB7185',
              emissive: '#BE123C',
              emissiveIntensity: 0.28,
              transparent: true,
              opacity: 0.5,
              cutaway: true,
            })
          )
        );
        registerPart('nucleolus_dfc', dfcGrp, new THREE.Vector3(0, 0.45, -0.35), {
          shellFade: true,
          baseOpacity: 0.5,
        });

        // 4. Outer Granular Component (GC): pre-ribosomal assembly zone
        const gcGrp = new THREE.Group();
        gcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.82, 34, 26),
            makePbr('protein_enzyme', {
              color: '#E11D48',
              transparent: true,
              opacity: 0.28,
              cutaway: true,
            })
          )
        );
        const preCount = 20;
        const preInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.095, 10, 8),
          makePbr('protein_enzyme', { color: '#FBBF24', bumpMap: bumpProt, bumpScale: 0.02 }),
          preCount
        );
        const dummy = new THREE.Object3D();
        for (let i = 0; i < preCount; i++) {
          const y = 1 - (i / (preCount - 1)) * 2;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const th = i * 2.3999;
          dummy.position.set(Math.cos(th) * r * 1.46, y * 1.46, Math.sin(th) * r * 1.46);
          dummy.scale.setScalar(i % 2 === 0 ? 1.15 : 0.85);
          dummy.updateMatrix();
          preInst.setMatrixAt(i, dummy.matrix);
        }
        preInst.instanceMatrix.needsUpdate = true;
        gcGrp.add(preInst);
        registerPart('nucleolus_gc', gcGrp, new THREE.Vector3(0.55, -0.35, 0.35), {
          shellFade: true,
          baseOpacity: 0.28,
        });

        // 5. Extranucleolar 5S rRNA (RNA Pol III OUTSIDE FC/Nucleolus, importing into GC)
        const pol3Grp = new THREE.Group();
        pol3Grp.position.set(-2.35, 1.35, 0.55);
        const pol3Complex = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28, 1),
          makePbr('protein_enzyme', { color: '#A78BFA', emissive: '#6D28D9', emissiveIntensity: 0.55 })
        );
        const fiveSPath = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(0.85, -0.32, -0.15),
              new THREE.Vector3(1.55, -0.78, -0.32),
            ]),
            24,
            0.045,
            8,
            false
          ),
          makePbr('nucleic_acid', { color: '#C084FC', emissive: '#9333EA', emissiveIntensity: 0.55 })
        );
        pol3Grp.add(pol3Complex, fiveSPath);
        registerPart('nucleolus_5s_rrna_pol3', pol3Grp, new THREE.Vector3(-0.7, 0.55, 0.3));

        // 6. Peripheral NPC Gateway
        const npcPortal = createNpcUnit(0.55, 'compact', {
          scaffold: makePbr('protein_enzyme', { color: '#22D3EE' }),
          inner: makePbr('protein_enzyme', { color: '#06B6D4' }),
          fgMesh: makePbr('capsule_gel', { color: '#67E8F9', transparent: true, opacity: 0.5 }),
          filaments: makePbr('structural_metal', { color: '#38BDF8' }),
          basket: makePbr('structural_metal', { color: '#A5F3FC' }),
        });
        npcPortal.position.set(2.9, 0.15, 0);
        npcPortal.rotation.y = Math.PI / 2;
        registerPart('nuc_pores', npcPortal, new THREE.Vector3(0.8, 0, 0));

        // 7 & 8. Independent Pre-40S (Cyan) & Pre-60S (Amber) Subunit Particles
        const pre40Grp = new THREE.Group();
        const pre40Orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 16, 14),
          makePbr('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.72 })
        );
        pre40Grp.add(pre40Orb);
        pre40Grp.position.set(1.38, 0.45, 0.25);
        registerPart('nucleolus_pre40s', pre40Grp, new THREE.Vector3(0.45, 0.45, 0.25));

        const pre60Grp = new THREE.Group();
        const pre60Orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 18, 16),
          makePbr('protein_enzyme', { color: '#F59E0B', emissive: '#B45309', emissiveIntensity: 0.68 })
        );
        pre60Grp.add(pre60Orb);
        pre60Grp.position.set(1.32, -0.35, -0.2);
        registerPart('nucleolus_pre60s', pre60Grp, new THREE.Vector3(0.45, -0.45, -0.2));

        // Cytosolic imported R-protein orb + incoming 5S RNP orb
        const rProtOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 12, 10),
          makePbr('storage_granule', { color: '#F472B6', emissive: '#BE185D', emissiveIntensity: 0.65 })
        );
        const fiveSOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 12, 10),
          makePbr('nucleic_acid', { color: '#C084FC', emissive: '#9333EA', emissiveIntensity: 0.75 })
        );
        const trackHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.025, 8, 22),
          makePbr('structural_metal', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.85 })
        );
        trackHalo.visible = false;
        modelRoot.add(rProtOrb, fiveSOrb, trackHalo);

        const pre40Base = new THREE.Vector3(1.38, 0.45, 0.25);
        const pre60Base = new THREE.Vector3(1.32, -0.35, -0.2);
        const pre40Entry = partEntries.find((e) => e.partId === 'nucleolus_pre40s');
        const pre60Entry = partEntries.find((e) => e.partId === 'nucleolus_pre60s');

        updateDynamicCallback = (p, _m, prm) => {
          const ranOk = prm.ranGradientActive;
          const track = liveRef.current.p5TrackCargo;
          // 5S rRNA travel from extranucleolar Pol III (-2.35,1.35,0.55) into GC (-0.8, 0.57, 0.23)
          const fT = Math.min(1, p * 1.8);
          fiveSOrb.position.set(
            THREE.MathUtils.lerp(-2.35, -0.8, fT),
            THREE.MathUtils.lerp(1.35, 0.57, fT),
            THREE.MathUtils.lerp(0.55, 0.23, fT)
          );

          // Stage 3 R-protein import through NPC
          const impT = THREE.MathUtils.clamp((p - 0.35) / 0.28, 0, 1);
          rProtOrb.visible = track === 'nls_cargo' || (p >= 0.32 && p <= 0.7);
          rProtOrb.position.set(
            THREE.MathUtils.lerp(3.55, ranOk ? 1.35 : 2.9, impT),
            0.55,
            0
          );

          // Stage 5: Pre-40S exports FIRST, Pre-60S exports SECOND & INDEPENDENTLY
          if (p < 0.72) {
            pre40Base.set(1.38, 0.42 + Math.sin(p * Math.PI * 3) * 0.14, 0.22);
            pre60Base.set(1.32, -0.35 + Math.cos(p * Math.PI * 3) * 0.14, -0.2);
          } else {
            const u40 = THREE.MathUtils.clamp((p - 0.72) / 0.16, 0, 1);
            const u60 = THREE.MathUtils.clamp((p - 0.8) / 0.2, 0, 1);
            pre40Base.set(THREE.MathUtils.lerp(1.38, ranOk ? 3.8 : 2.45, u40), 0.24, 0.08);
            pre60Base.set(THREE.MathUtils.lerp(1.32, ranOk ? 3.65 : 2.3, u60), -0.05, -0.06);
          }
          if (pre40Entry) pre40Entry.basePos.copy(pre40Base);
          if (pre60Entry) pre60Entry.basePos.copy(pre60Base);

          trackHalo.visible = track === 'pre40s' || track === 'pre60s' || track === 'nls_cargo';
          if (track === 'pre40s') {
            trackHalo.position.copy(pre40Base);
          } else if (track === 'pre60s') {
            trackHalo.position.copy(pre60Base);
          } else if (track === 'nls_cargo') {
            trackHalo.position.copy(rProtOrb.position);
          }
          trackHalo.rotation.y = p * Math.PI * 4;
          trackHalo.rotation.x = Math.PI * 0.25;
        };
        return;
      }

      // =========================================================================
      // SCENE 7: P6 DNA REPLICATION & 5-PATHWAY REPAIR
      // =========================================================================
      if (sceneId === 'replication_repair') {
        const bundle = buildP6ReplicationAndRepair3D({
          cellKind: curCell,
          isSoftwareGl,
          clipPlanes,
          bumpMap: bumpProt,
        });
        bundle.parts.forEach((pItem) =>
          registerPart(pItem.partId, pItem.group, pItem.explodeOffset, {
            shellFade: pItem.shellFade,
            baseOpacity: pItem.baseOpacity,
          })
        );
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateDynamicCallback = (p, _m, prm) => bundle.updateTimeline(p, prm);
        return;
      }

      // =========================================================================
      // SCENE 8: P7 TRANSCRIPTION (POL I/II/III), LARIAT SPLICING & QC EXPORT
      // =========================================================================
      if (sceneId === 'transcription_rna') {
        const bundle = buildP7TranscriptionAndRna3D({
          cellKind: curCell,
          isSoftwareGl,
          clipPlanes,
          bumpMap: bumpProt,
        });
        bundle.parts.forEach((pItem) =>
          registerPart(pItem.partId, pItem.group, pItem.explodeOffset, {
            shellFade: pItem.shellFade,
            baseOpacity: pItem.baseOpacity,
          })
        );
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateDynamicCallback = (p, _m, prm) => bundle.updateTimeline(p, prm);
        return;
      }

      // =========================================================================
      // SCENE 9: P8 CELL CYCLE DYNAMICS (G1-S-G2-M · NEBD · ANIMAL VS PLANT)
      // =========================================================================
      if (sceneId === 'cell_cycle_dynamics') {
        const bundle = buildP8CellCycleDynamics3D({
          cellKind: curCell,
          isSoftwareGl,
          clipPlanes,
          bumpMap: bumpProt,
        });
        bundle.parts.forEach((pItem) =>
          registerPart(pItem.partId, pItem.group, pItem.explodeOffset, {
            shellFade: pItem.shellFade,
            baseOpacity: pItem.baseOpacity,
          })
        );
        bundle.extraObjects.forEach((obj) => modelRoot.add(obj));
        updateDynamicCallback = (p, _m, prm) => bundle.updateTimeline(p, prm);
        return;
      }

      // =========================================================================
      // SCENE 10: ORGANIZED NUCLEOPLASM & NUCLEAR BODIES (U1.6)
      // =========================================================================
      const territoryGrp = new THREE.Group();
      const terrColors = ['#8B5CF6', '#3B82F6', '#06B6D4', '#6366F1'];
      [
        [-1.1, 0.4, -0.4],
        [1.1, 0.3, -0.5],
        [-0.9, -0.7, 0.4],
        [0.95, -0.65, 0.45],
      ].forEach(([tx, ty, tz], idx) => {
        const terr = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.75, 1),
          makePbr('capsule_gel', {
            color: terrColors[idx],
            transparent: true,
            opacity: 0.24,
          })
        );
        terr.position.set(tx, ty, tz);
        territoryGrp.add(terr);
      });
      registerPart('nuc_chromatin_territories', territoryGrp, new THREE.Vector3(0, 0, -0.45), {
        shellFade: true,
        baseOpacity: 0.24,
      });

      const spkGrp = new THREE.Group();
      const spkMat = makePbr('protein_enzyme', { color: '#10B981', emissive: '#065F46', emissiveIntensity: 0.45 });
      [
        [-0.55, 0.65, 0.35],
        [0.62, -0.35, 0.55],
        [-0.1, -0.85, -0.1],
      ].forEach(([sx, sy, sz]) => {
        const spk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), spkMat);
        spk.position.set(sx, sy, sz);
        spkGrp.add(spk);
      });
      registerPart('nuc_body_speckles', spkGrp, new THREE.Vector3(-0.35, 0.35, 0.35));

      const cajGrp = new THREE.Group();
      const cajMat = makePbr('protein_enzyme', { color: '#F59E0B', emissive: '#B45309', emissiveIntensity: 0.45 });
      [
        [0.25, 0.55, -0.25],
        [-0.65, -0.15, 0.65],
      ].forEach(([cx, cy, cz]) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), cajMat);
        b.position.set(cx, cy, cz);
        cajGrp.add(b);
      });
      registerPart('nuc_body_cajal', cajGrp, new THREE.Vector3(0.35, 0.35, 0.35));

      const pmlGrp = new THREE.Group();
      const pmlMat = makePbr('structural_metal', { color: '#EC4899', emissive: '#9D174D', emissiveIntensity: 0.42 });
      [
        [0.05, 0.05, 0.85],
        [-1.05, 0.15, -0.1],
      ].forEach(([px, py, pz]) => {
        const shell = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 10, 22), pmlMat);
        shell.position.set(px, py, pz);
        pmlGrp.add(shell);
      });
      registerPart('nuc_body_pml', pmlGrp, new THREE.Vector3(0, -0.35, 0.45));
    };

    const applyCameraPreset = (preset: CameraMacroPreset) => {
      if (preset === 'cutaway') {
        animCamPos = new THREE.Vector3(0.3, 1.4, 6.2);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'front') {
        animCamPos = new THREE.Vector3(0, 0.2, 6.4);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'top') {
        animCamPos = new THREE.Vector3(0, 6.4, 0.5);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else if (preset === 'nucleoid_focus') {
        animCamPos = new THREE.Vector3(2.2, 1.4, 3.0);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else {
        animCamPos = new THREE.Vector3(4.6, 2.7, 5.4);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      }
      requestRender();
    };

    const focusOnPart = (partId: string) => {
      const entry = partEntries.find((e) => e.partId === partId);
      if (!entry) return;
      const framing = computeObjectFocusFraming(entry.group, camera, 2.2);
      animCamPos = framing.camPos;
      animCamTarget = framing.target;
      requestRender();
    };

    const renderFrame = (dt: number): boolean => {
      let animating = false;
      const live = liveRef.current;

      const damp = isSoftwareGl ? 1 : 1 - Math.exp(-9 * Math.min(dt, 0.05));
      currentCutaway = THREE.MathUtils.lerp(currentCutaway, live.cutawayDepth, damp);
      currentExplode = THREE.MathUtils.lerp(currentExplode, live.explodeAmount, damp);
      clipPlane.constant = THREE.MathUtils.lerp(2.8, -1.65, currentCutaway);

      if (Math.abs(currentCutaway - live.cutawayDepth) > 0.002) animating = true;
      if (Math.abs(currentExplode - live.explodeAmount) > 0.002) animating = true;

      if (animCamPos && animCamTarget) {
        camera.position.lerp(animCamPos, damp);
        controls.target.lerp(animCamTarget, damp);
        if (
          camera.position.distanceTo(animCamPos) < 0.04 &&
          controls.target.distanceTo(animCamTarget) < 0.04
        ) {
          camera.position.copy(animCamPos);
          controls.target.copy(animCamTarget);
          animCamPos = null;
          animCamTarget = null;
        } else {
          animating = true;
        }
      }

      if (live.autoRotate) {
        modelRoot.rotation.y += dt * 0.36;
        animating = true;
      }

      if (updateDynamicCallback) {
        updateDynamicCallback(live.activityProgress, live.visualMode, live.activityParams);
      }

      for (let i = 0; i < partEntries.length; i++) {
        const entry = partEntries[i];
        const isolatedMismatch =
          live.focusScene === 'npc_complex' &&
          Boolean(live.isolatedNpcPartId) &&
          entry.partId !== live.isolatedNpcPartId;
        const histoneHidden =
          live.focusScene === 'chromatin_nucleosome' &&
          Boolean(live.nucleosomeBuilder?.hiddenHistones?.[entry.partId]);
        const isVisible =
          live.visibleParts[entry.partId] !== false && !isolatedMismatch && !histoneHidden;
        entry.group.visible = isVisible;

        _tmpVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, currentExplode);
        entry.group.position.copy(_tmpVec);

        const isSelected = entry.partId === live.selectedStructureId;
        const isHovered = entry.partId === live.hoveredPartId;
        const cutFade = entry.shellFade ? Math.round((1 - currentCutaway * 0.45) * 100) : 100;

        const prev = entryVisualCache.get(entry.partId);
        if (
          !prev ||
          prev.selected !== isSelected ||
          prev.hovered !== isHovered ||
          prev.cutFactor !== cutFade
        ) {
          entryVisualCache.set(entry.partId, {
            selected: isSelected,
            hovered: isHovered,
            cutFactor: cutFade,
          });
          for (let mIdx = 0; mIdx < entry.materials.length; mIdx++) {
            const mat = entry.materials[mIdx];
            if (isSelected) {
              mat.emissive.set('#10B981');
              mat.emissiveIntensity = 0.42;
            } else if (isHovered) {
              mat.emissive.set('#22D3EE');
              mat.emissiveIntensity = 0.28;
            } else {
              _tmpColor.setHex((mat.userData.origEmissive as number) ?? 0x000000);
              mat.emissive.copy(_tmpColor);
              mat.emissiveIntensity = 0.14;
            }
            if (entry.shellFade && entry.baseOpacity !== undefined) {
              mat.opacity = Math.max(0.12, entry.baseOpacity * (cutFade / 100));
            }
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const nowTs = performance.now();
      if (nowTs - lastScaleUpdateTs > 140) {
        lastScaleUpdateTs = nowTs;
        const dist = camera.position.distanceTo(controls.target);
        const unitLabel =
          live.focusScene === 'chromatin_nucleosome'
            ? live.chromatinLevel <= 5
              ? `${Math.max(2, Math.round(dist * 2.4))} nm`
              : `${Math.max(10, Math.round(dist * 7.5))} nm`
            : live.focusScene === 'npc_complex'
              ? `${Math.max(20, Math.round(dist * 18))} nm`
              : `${(Math.max(0.2, dist * 0.34)).toFixed(1)} µm`;
        const mag =
          live.focusScene === 'chromatin_nucleosome'
            ? `~${Math.round(380000 / Math.max(1.5, dist)).toLocaleString()}×`
            : `~${Math.round(92000 / Math.max(1.5, dist)).toLocaleString()}×`;
        if (lastScaleReadout.barLabel !== unitLabel || lastScaleReadout.magLabel !== mag) {
          lastScaleReadout = { barLabel: unitLabel, magLabel: mag, barPx: 68 };
          setScaleReadout(lastScaleReadout);
        }
      }

      return animating;
    };

    const requestRender = () => {
      if (unmounted) return;
      renderDirty = true;
      if (renderBusy || rafId) {
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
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

    const findHitPartId = (clientX: number, clientY: number): { partId: string; rect: DOMRect } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(modelRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
        let obj: THREE.Object3D | null = hits[i].object;
        while (obj && !obj.userData.partId) obj = obj.parent;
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
        liveRef.current.onSelectStructure(hit.partId);
        requestRender();
      }
    };
    const onDoubleClick = (e: MouseEvent) => {
      const hit = findHitPartId(e.clientX, e.clientY);
      if (!hit) return;
      const node = EUKARYOTIC_STRUCTURE_REGISTRY[hit.partId];
      if (node?.nuclearFocusTarget && liveRef.current.onSelectFocusScene) {
        liveRef.current.onSelectFocusScene(node.nuclearFocusTarget);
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

    controllerRef.current = {
      rebuildScene: () => {
        buildScene();
        requestRender();
      },
      applyCameraPreset,
      focusOnPart,
      requestRender,
    };

    buildScene();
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
  }, [
    cellKind,
    focusScene,
    chromatinLevel,
    activeHistoneMods,
    visualMode,
    npcCrossSectionActive,
    nucleosomeBuilder?.stage,
    nucleosomeBuilder?.dnaSeparated,
    nucleosomeBuilder?.compareConfigMode,
    nucleosomeBuilder?.activeGeneSymbol,
    p5ActiveFlow,
    p5TrackCargo,
  ]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [
    selectedStructureId,
    visibleParts,
    isolatedNpcPartId,
    nucleosomeBuilder?.hiddenHistones,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    activityProgress,
    activityParams,
    activeNuclearActivity,
    p5TrackCargo,
    p5ActiveFlow,
  ]);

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

  return (
    <div className="relative h-full w-full select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040814]/90 p-6 text-center text-xs text-amber-300">
          {isEn ? 'WebGL context restoring...' : 'Đang khôi phục khung 3D...'}
        </div>
      )}

      {/* Calibrated Scale Bar & Mode Badge (Top Right) */}
      <div className="pointer-events-none absolute top-14 right-3 z-10 rounded-lg border border-emerald-500/25 bg-[#0A1224] px-3 py-1.5 text-right">
        <div className="flex items-center justify-end gap-2 font-mono text-[10.5px] tabular-nums text-emerald-300">
          <span>{scaleReadout.barLabel}</span>
          <span
            className="inline-block h-1.5 border-x border-b border-emerald-400"
            style={{ width: `${scaleReadout.barPx}px` }}
          />
          <span className="text-slate-400">{scaleReadout.magLabel}</span>
        </div>
        <div className="mt-0.5 font-mono text-[9.5px] text-slate-400">
          {visualMode === 'structural'
            ? isEn
              ? 'Structural Model · Anatomically Grounded'
              : 'Mô hình Cấu trúc · Giải phẫu 3D'
            : visualMode === 'explanatory'
              ? isEn
                ? 'Explanatory Model · Compartments & Gradients'
                : 'Mô hình Giải thích · Phân vùng & Gradient'
              : isEn
                ? 'Dynamic Model · Controlled Biological State'
                : 'Mô hình Động · Mô phỏng Trạng thái'}
        </div>
      </div>

      {/* Explanatory Callout Overlay Banner when Explanatory Mode is active */}
      {visualMode === 'explanatory' && (
        <div className="pointer-events-none absolute bottom-20 left-3 z-10 max-w-[340px] rounded-lg border border-cyan-500/35 bg-[#0A1224]/95 px-3 py-2 text-[11px] text-cyan-100">
          <div className="font-mono text-[9.5px] uppercase tracking-wider text-cyan-300">
            {isEn ? 'Explanatory Compartments' : 'Chú giải Phân vùng Khoa học'}
          </div>
          <div className="mt-0.5 leading-relaxed text-slate-200">
            {focusScene === 'npc_complex'
              ? isEn
                ? 'Ran-GTP (high inside nucleus) vs. Ran-GDP (high in cytosol) drives unidirectional NPC gating across the ~40 nm FG-Nup channel.'
                : 'Chênh lệch Ran-GTP (cao trong nhân) / Ran-GDP (cao ngoài bào tương) tạo hướng vận chuyển một chiều qua kênh ~40 nm FG-Nup.'
              : focusScene === 'nuclear_lamina'
                ? cellKind === 'animal'
                  ? isEn
                    ? 'Fibrous Lamin A/C + B1/B2 meshwork (NOT a bilayer membrane) scaffolds INM & tethers condensed LAD heterochromatin.'
                    : 'Mạng sợi Lamin A/C + B1/B2 (KHÔNG phải màng lipid) đỡ màng INM và neo dị nhiễm sắc ngoại vi.'
                  : isEn
                    ? 'Plant Profile: Animal Lamin A/C/B1/B2 excluded; NMCP/CRWN plant analog fibers support the peripheral vacuole-pressed nucleus.'
                    : 'Hồ sơ Thực vật: Không có Lamin động vật; hệ sợi NMCP/CRWN chống đỡ nhân bị không bào đẩy rìa.'
                : focusScene === 'chromatin_nucleosome'
                  ? isEn
                    ? '147 bp dsDNA wraps ~1.65 turns around 8 core histones; Lysine acetylation opens chromatin, while H1 and H3K9me3 compact it.'
                    : '147 bp DNA quấn ~1.65 vòng quanh 8 histone; Acetyl hóa mở gene, còn Histone H1 & H3K9me3 nén chặt dị nhiễm sắc.'
                  : focusScene === 'nucleolus_tripartite'
                    ? isEn
                      ? 'Reference Tripartite Nucleolus: rDNA Pol I (FC) → Pre-rRNA cleavage (DFC) → Pre-40S/60S subunit assembly (GC).'
                      : 'Mô hình tham chiếu 3 vùng Hạch nhân: rDNA/Pol I (FC) → Chế biến tiền-rRNA (DFC) → Lắp ráp 40S/60S (GC).'
                    : focusScene === 'replication_repair'
                      ? isEn
                        ? 'Semiconservative 5′→3′ Replication Fork: CMG Helicase unwinds multiple origins; Pol ε synthesizes continuous leading strand while Pol α/δ build Okazaki fragments; 5 distinct DNA repair modules.'
                        : 'Chạc chữ Y bán bảo toàn 5′→3′: CMG mở xoắn đa điểm khởi đầu; Pol ε tổng hợp liên tục, Pol α/δ tạo đoạn Okazaki; 5 cơ chế sửa DNA riêng biệt.'
                      : focusScene === 'transcription_rna'
                        ? isEn
                          ? 'Pol I (FC rDNA) vs Pol II (Euchromatin pre-mRNA + 5′-m7G cap + U1–U6 spliceosome + poly-A + Basket QC) vs Pol III (Extranucleolar 5S rRNA & tRNA).'
                          : 'Tách biệt Pol I (FC rDNA), Pol II (tiền-mRNA + mũ 5′-m7G + Spliceosome + poly-A + kiểm duyệt QC) và Pol III (5S rRNA ngoài hạch nhân & tRNA).'
                        : focusScene === 'cell_cycle_dynamics'
                          ? cellKind === 'plant'
                            ? isEn
                              ? 'Plant Mitosis: Acentriolar spindle poles + Preprophase Band + NEBD phosphorylation + Phragmoplast Golgi Cell Plate forming new cell wall.'
                              : 'Nguyên phân Thực vật: Cực thoi không trung tử + Đai tiền kỳ đầu + Tan vỏ nhân NEBD + Phragmoplast & Đĩa tế bào mọc từ tâm.'
                            : isEn
                              ? 'Animal Mitosis: Centriolar Centrosomes + NEBD Lamin A/C/B & NPC disassembly + Separase Cohesin cleavage + Actin–Myosin cleavage furrow.'
                              : 'Nguyên phân Động vật: Trung thể có trung tử + Phá vỡ Lamin A/C/B & NPC + Separase cắt Cohesin + Thắt eo Actin–Myosin.'
                          : isEn
                            ? 'Double Nuclear Envelope (~20–40 nm lumen continuous with Rough ER), fibrous Lamina meshwork, 8-fold NPCs, and non-membranous Nuclear Bodies.'
                            : 'Vỏ nhân kép (~20–40 nm thông với RER), Lá nhân sợi không màng, NPC 8 cánh và các Thể nhân tách pha.'}
          </div>
        </div>
      )}

      {/* Hover Tooltip */}
      {hoverInfo && hoveredNode && (
        <div
          className="pointer-events-none absolute z-20 w-[290px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-2.5 text-xs shadow-2xl"
          style={{
            left: `${Math.min(hoverInfo.width - 300, Math.max(12, hoverInfo.x + 14))}px`,
            top: `${Math.min(hoverInfo.height - 150, Math.max(12, hoverInfo.y + 12))}px`,
          }}
        >
          <div className="font-mono text-[9.5px] uppercase tracking-wider text-cyan-300">
            Level {hoveredNode.level} · {hoveredNode.confidenceTag ?? 'estimated'}
            {hoveredNode.pdbIds?.length ? ` · PDB ${hoveredNode.pdbIds[0]}` : ''}
          </div>
          <div className="mt-0.5 font-semibold text-slate-50 leading-snug">
            {isEn ? hoveredNode.nameEn : hoveredNode.nameVi}
          </div>
          <div className="mt-1 text-[11px] text-slate-300 line-clamp-2">
            {isEn ? hoveredNode.biologicalFunctionEn : hoveredNode.biologicalFunctionVi}
          </div>
          <div className="mt-1 font-mono text-[10px] text-amber-300">
            {isEn ? hoveredNode.scaleEn : hoveredNode.scaleVi}
          </div>
        </div>
      )}
    </div>
  );
}
