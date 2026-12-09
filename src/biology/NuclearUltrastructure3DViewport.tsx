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
} from './types';

interface NuclearUltrastructure3DViewportProps {
  cellKind: EukaryoticCellKind;
  focusScene: NuclearFocusSceneId;
  visualMode: NuclearVisualizationMode;
  chromatinLevel: ChromatinDrillLevel;
  activeHistoneMods: HistoneModificationKey[];
  activeNuclearActivity: NuclearActivityKind;
  activityProgress: number; // 0..1
  activityParams: CellularActivityParams;
  selectedStructureId: string;
  visibleParts: Record<string, boolean>;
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
const _tmpColor = new THREE.Color();

export function NuclearUltrastructure3DViewport({
  cellKind,
  focusScene,
  visualMode,
  chromatinLevel,
  activeHistoneMods,
  activeNuclearActivity,
  activityProgress,
  activityParams,
  selectedStructureId,
  visibleParts,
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
    activeNuclearActivity,
    activityProgress,
    activityParams,
    selectedStructureId,
    hoveredPartId: null as string | null,
    visibleParts,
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
  liveRef.current.activeNuclearActivity = activeNuclearActivity;
  liveRef.current.activityProgress = activityProgress;
  liveRef.current.activityParams = activityParams;
  liveRef.current.selectedStructureId = selectedStructureId;
  liveRef.current.visibleParts = visibleParts;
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

        // Dynamic particles for overview mode (NPC shuttle + rRNA export glow)
        const shuttle = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 12, 10),
          makePbr('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.85 })
        );
        modelRoot.add(shuttle);

        updateDynamicCallback = (p, m) => {
          shuttle.visible = m === 'dynamic' || m === 'explanatory';
          if (shuttle.visible) {
            const ang = p * Math.PI * 2;
            const r = 1.45 + Math.sin(p * Math.PI * 4) * 0.85;
            shuttle.position.set(Math.cos(ang * 0.25) * r, Math.sin(p * Math.PI * 2) * 0.45, -0.35);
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
      // SCENE 3: NUCLEAR PORE COMPLEX (NPC) & RAN-GTP/GDP TRANSPORT (U1.2)
      // =========================================================================
      if (sceneId === 'npc_complex') {
        // Membrane cuff surrounding NPC
        const memRingGrp = new THREE.Group();
        memRingGrp.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(1.52, 0.32, 16, 36),
            makePbr('lipid_bilayer', { color: '#4338CA', transparent: true, opacity: 0.56, cutaway: true })
          )
        );
        registerPart('nuc_envelope', memRingGrp, new THREE.Vector3(0, 0, -0.6), {
          shellFade: true,
          baseOpacity: 0.56,
        });

        // Outer + Inner Scaffold Rings
        const scafGrp = new THREE.Group();
        const scafMat = makePbr('protein_enzyme', { color: '#22D3EE', bumpMap: bumpProt, bumpScale: 0.03 });
        const innerMat = makePbr('protein_enzyme', { color: '#0EA5E9' });
        const cytoR = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.16, 12, 36), scafMat);
        cytoR.position.z = 0.48;
        const innerR = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.2, 12, 36), innerMat);
        const nucR = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.15, 12, 36), scafMat);
        nucR.position.z = -0.48;
        scafGrp.add(cytoR, innerR, nucR);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.05), scafMat);
          spoke.position.set(Math.cos(ang) * 1.06, Math.sin(ang) * 1.06, 0);
          scafGrp.add(spoke);
        }
        registerPart('npc_scaffold_rings', scafGrp, new THREE.Vector3(0.45, 0, 0));

        // Central FG-Nup Selective Hydrogel Mesh
        const fgGrp = new THREE.Group();
        const fgMat = makePbr('capsule_gel', { color: '#67E8F9', transparent: true, opacity: 0.38 });
        fgGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.92, 20, 1, true), fgMat).rotateX(Math.PI / 2));
        for (let s = 0; s < 12; s++) {
          const ang = (s / 12) * Math.PI * 2;
          const strand = new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3([
                new THREE.Vector3(Math.cos(ang) * 0.65, Math.sin(ang) * 0.65, 0.2),
                new THREE.Vector3(Math.cos(ang + 0.5) * 0.18, Math.sin(ang + 0.5) * 0.18, 0),
                new THREE.Vector3(Math.cos(ang + 1.0) * 0.65, Math.sin(ang + 1.0) * 0.65, -0.2),
              ]),
              10,
              0.022,
              6,
              false
            ),
            makePbr('protein_enzyme', { color: '#A5F3FC' })
          );
          fgGrp.add(strand);
        }
        registerPart('npc_central_channel', fgGrp, new THREE.Vector3(0, 0, 0), {
          shellFade: true,
          baseOpacity: 0.45,
        });

        // 8 Cytoplasmic Filaments (+Z)
        const cFilGrp = new THREE.Group();
        const cFilMat = makePbr('structural_metal', { color: '#38BDF8' });
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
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
        }
        registerPart('npc_cytoplasmic_filaments', cFilGrp, new THREE.Vector3(0, 0, 0.95));

        // Nuclear Basket (-Z)
        const basketGrp = new THREE.Group();
        const basMat = makePbr('structural_metal', { color: '#A78BFA' });
        const distalRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.065, 10, 24), basMat);
        distalRing.position.z = -1.95;
        basketGrp.add(distalRing);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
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

        // Cargo + Receptor + Ran-GTP Transport Shuttle
        const cargoGrp = new THREE.Group();
        const cargoSphere = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 1),
          makePbr('protein_enzyme', { color: '#10B981', emissive: '#047857', emissiveIntensity: 0.6 })
        );
        const receptorCap = new THREE.Mesh(
          new THREE.TorusGeometry(0.26, 0.065, 8, 18),
          makePbr('protein_enzyme', { color: '#F59E0B', emissive: '#B45309', emissiveIntensity: 0.45 })
        );
        const ranOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 14, 12),
          makePbr('protein_enzyme', { color: '#F43F5E', emissive: '#BE123C', emissiveIntensity: 0.65 })
        );
        ranOrb.position.set(0.24, 0.22, 0);
        cargoGrp.add(cargoSphere, receptorCap, ranOrb);
        registerPart('npc_ran_transport_complex', cargoGrp, new THREE.Vector3(0, 0.35, 0));

        updateDynamicCallback = (p, _mode, prm) => {
          const dir = prm.npcDirection;
          const isPassive = dir === 'passive_small';
          const blockedPassive = isPassive && prm.cargoSizeKDa > 40;
          const blockedRan = !isPassive && !prm.ranGradientActive;

          receptorCap.visible = !isPassive;
          ranOrb.visible = !isPassive && prm.ranGradientActive && (dir === 'export' || p > 0.58);

          const scaleFactor = THREE.MathUtils.clamp(0.45 + (prm.cargoSizeKDa / 120) * 0.85, 0.45, 1.3);
          cargoSphere.scale.setScalar(scaleFactor);

          if (blockedPassive || blockedRan) {
            // Oscillate stalled at barrier entrance
            const stallZ = dir === 'export' ? -0.92 : 0.92;
            cargoGrp.position.set(0, 0, stallZ + Math.sin(p * Math.PI * 8) * 0.08);
          } else if (dir === 'export') {
            cargoGrp.position.set(0, 0, THREE.MathUtils.lerp(-1.95, 1.95, p));
            cargoGrp.rotation.z = p * Math.PI * 2;
          } else {
            cargoGrp.position.set(0, 0, THREE.MathUtils.lerp(1.95, -1.95, p));
            cargoGrp.rotation.z = -p * Math.PI * 2;
          }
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
      // SCENE 5: 7-LEVEL CHROMATIN & NUCLEOSOME DRILLDOWN (U1.4)
      // =========================================================================
      if (sceneId === 'chromatin_nucleosome') {
        const strandA = makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0E7490', emissiveIntensity: 0.38 });
        const strandB = makePbr('nucleic_acid', { color: '#38BDF8', emissive: '#0369A1', emissiveIntensity: 0.32 });
        const h2aMat = makePbr('protein_enzyme', { color: '#38BDF8', bumpMap: bumpProt, bumpScale: 0.025 });
        const h2bMat = makePbr('protein_enzyme', { color: '#2DD4BF', bumpMap: bumpProt, bumpScale: 0.025 });
        const h3Mat = makePbr('protein_enzyme', { color: '#10B981', bumpMap: bumpProt, bumpScale: 0.025 });
        const h4Mat = makePbr('protein_enzyme', { color: '#F59E0B', bumpMap: bumpProt, bumpScale: 0.025 });

        if (cLevel === 1) {
          // Level 1: ~2 nm DNA Double Helix
          const dnaGrp = new THREE.Group();
          const pts1: THREE.Vector3[] = [];
          const pts2: THREE.Vector3[] = [];
          for (let i = 0; i <= 80; i++) {
            const t = i / 80;
            const x = -2.4 + t * 4.8;
            const ang = t * Math.PI * 5;
            pts1.push(new THREE.Vector3(x, Math.cos(ang) * 0.56, Math.sin(ang) * 0.56));
            pts2.push(new THREE.Vector3(x, Math.cos(ang + Math.PI) * 0.56, Math.sin(ang + Math.PI) * 0.56));
          }
          dnaGrp.add(
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts1), 90, 0.075, 10, false), strandA),
            new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 90, 0.075, 10, false), strandB)
          );
          const rungGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.08, 6);
          const rungMat = makePbr('storage_granule', { color: '#FDE047' });
          for (let i = 2; i < 80; i += 4) {
            const mid = pts1[i].clone().add(pts2[i]).multiplyScalar(0.5);
            const rung = new THREE.Mesh(rungGeo, rungMat);
            rung.position.copy(mid);
            rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pts1[i].clone().sub(pts2[i]).normalize());
            dnaGrp.add(rung);
          }
          registerPart('chrom_dna_helix', dnaGrp, new THREE.Vector3(0, 0, 0));
          return;
        }

        if (cLevel === 2 || cLevel === 3) {
          // Level 2: 4 Separated Core Histone Monomers | Level 3: Assembled 8-subunit Histone Octamer
          const histGrp = new THREE.Group();
          const spread = cLevel === 2 ? 1.45 : 0.42;
          const pairs: Array<{ mat: THREE.Material; pos: [number, number, number] }> = [
            { mat: h3Mat, pos: [-spread * 0.65, 0.35 * spread, 0.35 * spread] },
            { mat: h3Mat, pos: [spread * 0.65, 0.35 * spread, -0.35 * spread] },
            { mat: h4Mat, pos: [-spread * 0.65, -0.35 * spread, 0.35 * spread] },
            { mat: h4Mat, pos: [spread * 0.65, -0.35 * spread, -0.35 * spread] },
            { mat: h2aMat, pos: [-spread * 1.15, 0.32 * spread, -0.4 * spread] },
            { mat: h2aMat, pos: [spread * 1.15, 0.32 * spread, 0.4 * spread] },
            { mat: h2bMat, pos: [-spread * 1.15, -0.32 * spread, -0.4 * spread] },
            { mat: h2bMat, pos: [spread * 1.15, -0.32 * spread, 0.4 * spread] },
          ];
          pairs.forEach((p, idx) => {
            const sub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), p.mat);
            sub.scale.set(1.05, 0.85, 0.95);
            sub.position.set(p.pos[0], p.pos[1], p.pos[2]);
            histGrp.add(sub);

            if (cLevel === 3) {
              // Emerging N-terminal histone tail
              const tail = new THREE.Mesh(
                new THREE.CylinderGeometry(0.032, 0.025, 0.65, 8),
                p.mat
              );
              tail.position.set(p.pos[0] * 1.65, p.pos[1] * 1.85, p.pos[2] * 1.65);
              tail.rotation.z = idx % 2 === 0 ? 0.5 : -0.5;
              histGrp.add(tail);
            }
          });
          registerPart(
            cLevel === 2 ? 'chrom_histone_core' : 'chrom_histone_octamer',
            histGrp,
            new THREE.Vector3(0, 0, 0)
          );
          return;
        }

        if (cLevel === 4 || cLevel === 5) {
          // Level 4: 147 bp Nucleosome Core Particle + Epigenetic Tails | Level 5: Chromatosome + Linker H1
          const octGrp = new THREE.Group();
          const octDiscs = [
            { mat: h3Mat, pos: [0, 0.25, 0.22] },
            { mat: h4Mat, pos: [0, -0.25, 0.22] },
            { mat: h2aMat, pos: [-0.36, 0.2, -0.2] },
            { mat: h2bMat, pos: [0.36, -0.2, -0.2] },
          ];
          octDiscs.forEach((d) => {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.28, 24), d.mat);
            m.position.set(d.pos[0] * 0.45, d.pos[1], d.pos[2] * 0.45);
            octGrp.add(m);
          });
          registerPart('chrom_histone_octamer', octGrp, new THREE.Vector3(0, -0.45, 0));

          // ~1.65 left-handed superhelical turns (~147 bp) wrapped around octamer
          const wrapGrp = new THREE.Group();
          const wrapPts: THREE.Vector3[] = [];
          const turns = 1.65;
          for (let i = 0; i <= 110; i++) {
            const t = i / 110;
            const ang = -t * Math.PI * 2 * turns;
            const y = 0.48 - t * 0.96;
            wrapPts.push(new THREE.Vector3(Math.cos(ang) * 1.05, y, Math.sin(ang) * 1.05));
          }
          // Linker entry & exit arms if Level 5
          if (cLevel === 5) {
            wrapPts.unshift(new THREE.Vector3(1.85, 0.85, 1.35));
            wrapPts.push(new THREE.Vector3(-1.85, -0.85, 1.45));
          }
          wrapGrp.add(
            new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wrapPts), 140, 0.088, 12, false),
              strandA
            )
          );
          registerPart('chrom_nucleosome', wrapGrp, new THREE.Vector3(0, 0.35, 0));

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
                  new THREE.Vector3(Math.cos(ang) * 0.72, (t % 2 === 0 ? 1 : -1) * 0.32, Math.sin(ang) * 0.72),
                  new THREE.Vector3(Math.cos(ang) * 1.38, (t % 2 === 0 ? 1 : -1) * 0.62, Math.sin(ang) * 1.38),
                ]),
                8,
                0.032,
                6,
                false
              ),
              h3Mat
            );
            tailGrp.add(tailStem);

            const modKey = activeMods[t % activeMods.length];
            const badge = new THREE.Mesh(
              new THREE.SphereGeometry(0.11, 14, 12),
              makePbr('protein_enzyme', {
                color: modColorMap[modKey],
                emissive: modColorMap[modKey],
                emissiveIntensity: 0.65,
              })
            );
            badge.position.set(Math.cos(ang) * 1.42, (t % 2 === 0 ? 1 : -1) * 0.65, Math.sin(ang) * 1.42);
            tailGrp.add(badge);
          }
          registerPart('chrom_histone_tails', tailGrp, new THREE.Vector3(0.45, 0.25, 0.45));

          // Linker Histone H1 locking DNA entry/exit dyad at Level 5
          if (cLevel === 5) {
            const h1Grp = new THREE.Group();
            const h1Body = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.26, 0.42, 10, 16),
              makePbr('protein_enzyme', { color: '#EC4899', emissive: '#9D174D', emissiveIntensity: 0.42 })
            );
            h1Body.position.set(0.88, 0.0, 1.02);
            h1Grp.add(h1Body);
            registerPart('chrom_linker_h1', h1Grp, new THREE.Vector3(0.4, 0, 0.8));
          }
          return;
        }

        // Level 6 & 7: Dynamic Chromatin Fiber (Open Euchromatin vs. Condensed Heterochromatin) & Domains
        const fiberGrp = new THREE.Group();
        const isHetero =
          cLevel === 7 ||
          liveRef.current.activityParams.chromatinState === 'heterochromatin' ||
          hMods.includes('methylation_repressive');
        const nucleosomeCount = 12;
        const nucInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16),
          makePbr('protein_enzyme', { color: isHetero ? '#F59E0B' : '#10B981' }),
          nucleosomeCount
        );
        const dnaWrapInst = new THREE.InstancedMesh(
          new THREE.TorusGeometry(0.35, 0.045, 8, 20),
          strandA,
          nucleosomeCount
        );

        const dummy = new THREE.Object3D();
        const dnaPts: THREE.Vector3[] = [];
        for (let i = 0; i < nucleosomeCount; i++) {
          const t = i / (nucleosomeCount - 1);
          const spacing = isHetero ? 0.32 : 0.56;
          const x = (i - (nucleosomeCount - 1) / 2) * spacing;
          const rad = isHetero ? 0.58 : 1.05;
          const ang = i * (isHetero ? 1.55 : 0.85);
          const pos = new THREE.Vector3(x, Math.sin(ang) * rad * 0.55, Math.cos(ang) * rad * 0.55);
          dnaPts.push(pos);

          dummy.position.copy(pos);
          dummy.rotation.set(ang * 0.5, t * Math.PI, 0.4);
          dummy.updateMatrix();
          nucInst.setMatrixAt(i, dummy.matrix);
          dnaWrapInst.setMatrixAt(i, dummy.matrix);
        }
        nucInst.instanceMatrix.needsUpdate = true;
        dnaWrapInst.instanceMatrix.needsUpdate = true;

        const linkerTube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dnaPts), 120, 0.042, 8, false),
          strandB
        );
        fiberGrp.add(nucInst, dnaWrapInst, linkerTube);

        // Optional RNA Pol II docked on open promoter in Euchromatin
        const polII = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28, 1),
          makePbr('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.5 })
        );
        polII.position.set(0, 0.72, 0);
        fiberGrp.add(polII);

        registerPart(
          isHetero ? 'chrom_heterochromatin' : 'chrom_euchromatin',
          fiberGrp,
          new THREE.Vector3(0, 0, 0)
        );

        updateDynamicCallback = (p, _m, prm) => {
          const heteroNow =
            prm.chromatinState === 'heterochromatin' ||
            (!prm.histoneAcetylated && prm.histoneH1Bound);
          polII.visible = !heteroNow;
          if (polII.visible) {
            polII.position.x = THREE.MathUtils.lerp(-1.9, 1.9, p);
          }
          fiberGrp.scale.x = heteroNow ? 0.68 : 1.15;
        };
        return;
      }

      // =========================================================================
      // SCENE 6: TRIPARTITE REFERENCE NUCLEOLUS (FC · DFC · GC, U1.5)
      // =========================================================================
      if (sceneId === 'nucleolus_tripartite') {
        // Inner Fibrillar Center (FC): rDNA loops + RNA Pol I clusters
        const fcGrp = new THREE.Group();
        const fcCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 24, 18),
          makePbr('nucleic_acid', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.45 })
        );
        const rDnaLoop = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.36, 0.042, 64, 8, 2, 3),
          makePbr('nucleic_acid', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.5 })
        );
        const pol1 = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.18, 1),
          makePbr('protein_enzyme', { color: '#34D399' })
        );
        pol1.position.set(0.45, 0.2, 0.35);
        fcGrp.add(fcCore, rDnaLoop, pol1);
        registerPart('nucleolus_fc', fcGrp, new THREE.Vector3(-0.7, 0.2, 0));

        // Middle Dense Fibrillar Component (DFC): nascent pre-rRNA & snoRNP collar
        const dfcGrp = new THREE.Group();
        dfcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.18, 28, 22),
            makePbr('nucleic_acid', {
              color: '#FB7185',
              emissive: '#BE123C',
              emissiveIntensity: 0.3,
              transparent: true,
              opacity: 0.56,
              cutaway: true,
            })
          )
        );
        registerPart('nucleolus_dfc', dfcGrp, new THREE.Vector3(0, 0.45, -0.35), {
          shellFade: true,
          baseOpacity: 0.56,
        });

        // Outer Granular Component (GC): pre-40S & pre-60S subunit assembly
        const gcGrp = new THREE.Group();
        gcGrp.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1.85, 34, 26),
            makePbr('protein_enzyme', {
              color: '#E11D48',
              transparent: true,
              opacity: 0.34,
              cutaway: true,
            })
          )
        );
        const preCount = 26;
        const preInst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          makePbr('protein_enzyme', { color: '#FBBF24', bumpMap: bumpProt, bumpScale: 0.02 }),
          preCount
        );
        const dummy = new THREE.Object3D();
        for (let i = 0; i < preCount; i++) {
          const y = 1 - (i / (preCount - 1)) * 2;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const th = i * 2.3999;
          dummy.position.set(Math.cos(th) * r * 1.48, y * 1.48, Math.sin(th) * r * 1.48);
          dummy.scale.setScalar(i % 2 === 0 ? 1.15 : 0.85);
          dummy.updateMatrix();
          preInst.setMatrixAt(i, dummy.matrix);
        }
        preInst.instanceMatrix.needsUpdate = true;
        gcGrp.add(preInst);
        registerPart('nucleolus_gc', gcGrp, new THREE.Vector3(0.75, -0.35, 0.35), {
          shellFade: true,
          baseOpacity: 0.34,
        });

        // Peripheral NPC Gateway for Ribosomal Protein Import (Stage 3) & Pre-40S/60S Export (Stage 5)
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

        // Animated maturation / ribosomal cargo orb
        const rnaStageOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 16, 14),
          makePbr('protein_enzyme', { color: '#10B981', emissive: '#059669', emissiveIntensity: 0.75 })
        );
        modelRoot.add(rnaStageOrb);

        updateDynamicCallback = (p) => {
          if (p < 0.2) {
            // Stage 1: FC transcription
            rnaStageOrb.position.set(0.2, 0.1, 0.2);
          } else if (p < 0.4) {
            // Stage 2: DFC pre-rRNA processing
            const u = (p - 0.2) / 0.2;
            rnaStageOrb.position.set(THREE.MathUtils.lerp(0.2, 1.05, u), 0.15, 0.2);
          } else if (p < 0.6) {
            // Stage 3: Cytosolic ribosomal proteins imported through NPC into GC
            const u = (p - 0.4) / 0.2;
            rnaStageOrb.position.set(THREE.MathUtils.lerp(3.4, 1.45, u), 0.15, 0);
          } else if (p < 0.82) {
            // Stage 4: Pre-40S/60S assembly in GC
            const u = (p - 0.6) / 0.22;
            rnaStageOrb.position.set(1.45, Math.sin(u * Math.PI * 2) * 0.45, 0.25);
          } else {
            // Stage 5: Pre-40S & Pre-60S exported out through NPC
            const u = (p - 0.82) / 0.18;
            rnaStageOrb.position.set(THREE.MathUtils.lerp(1.45, 3.65, u), 0.15, 0);
          }
        };
        return;
      }

      // =========================================================================
      // SCENE 7: ORGANIZED NUCLEOPLASM & NUCLEAR BODIES (U1.6)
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
        const isVisible = live.visibleParts[entry.partId] !== false;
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
  }, [cellKind, focusScene, chromatinLevel, activeHistoneMods, visualMode]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [
    selectedStructureId,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    activityProgress,
    activityParams,
    activeNuclearActivity,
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
