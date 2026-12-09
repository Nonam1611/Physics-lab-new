import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import { getHydrogenBondCount, inspectNucleotideAt } from './bioEngine';
import {
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
} from './threeStageHelper';
import type {
  CameraMolecularPreset,
  ComputedGeneState,
  NucleotideBase,
} from './types';

export type MolecularDisplayMode = 'helix' | 'ladder' | 'single_nucleotide';

interface GenomeMolecule3DViewportProps {
  geneState: ComputedGeneState;
  displayMode: MolecularDisplayMode;
  constructionStep: number; // 1..9 (9 = full expression preview)
  selectedNtIndex: number;
  windowStartIdx: number;
  onSelectNtIndex: (idx: number) => void;
  cameraPresetReq: { preset: CameraMolecularPreset; nonce: number } | null;
}

type ChemMoiety = 'phosphate' | 'sugar' | 'base' | 'hbond' | 'backbone';

interface MolHoverState {
  ntIndex: number;
  moiety: ChemMoiety;
  x: number;
  y: number;
  width: number;
  height: number;
}

const BASE_HEX: Record<NucleotideBase, string> = {
  A: '#10B981', // Bio-Emerald
  T: '#FB7185', // Coral-Rose
  U: '#F472B6', // Pink-Rose for Uracil
  G: '#F59E0B', // Warm Amber
  C: '#22D3EE', // Cyan-Teal
};

const _camPosTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

function tagMoiety(root: THREE.Object3D, moiety: ChemMoiety) {
  root.traverse((c) => {
    c.userData.chemMoiety = moiety;
  });
}

interface MolPalette {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  unitCylGeo: THREE.CylinderGeometry;
  pentAtomGeo: THREE.SphereGeometry;
  c5AtomGeo: THREE.SphereGeometry;
  ohAtomGeo: THREE.SphereGeometry;
  hAtomGeo: THREE.SphereGeometry;
  pCoreGeo: THREE.SphereGeometry;
  oxGeo: THREE.SphereGeometry;
  hexRingGeo: THREE.CylinderGeometry;
  pentRingGeo: THREE.CylinderGeometry;
  rimTorusGeo: THREE.TorusGeometry;
  subAtomGeo: THREE.SphereGeometry;
  ch3Geo: THREE.SphereGeometry;
  tagDotGeo: THREE.SphereGeometry;
  hBondDotGeo: THREE.SphereGeometry;
  ringMat: THREE.MeshStandardMaterial;
  oxygenMat: THREE.MeshStandardMaterial;
  carbonMat: THREE.MeshStandardMaterial;
  hAtomMat: THREE.MeshStandardMaterial;
  pCoreMat: THREE.MeshStandardMaterial;
  pBondMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  nDonorMat: THREE.MeshStandardMaterial;
  oAcceptorMat: THREE.MeshStandardMaterial;
  methylMat: THREE.MeshStandardMaterial;
  phosMatLine: THREE.MeshStandardMaterial;
  strand1RibbonMat: THREE.MeshStandardMaterial;
  strand2RibbonMat: THREE.MeshStandardMaterial;
  hBondMat: THREE.MeshStandardMaterial;
  baseMatNormal: Record<NucleotideBase, THREE.MeshStandardMaterial>;
  baseMatSelected: Record<NucleotideBase, THREE.MeshStandardMaterial>;
  dispose: () => void;
}

function createMolPalette(isSoftwareGl: boolean): MolPalette {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    g.userData.__cached = true;
    geometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    m.userData.__cached = true;
    materials.push(m);
    return m;
  };

  const unitCylGeo = regGeo(new THREE.CylinderGeometry(1, 1, 1, 8));
  const pentAtomGeo = regGeo(new THREE.SphereGeometry(0.056, 10, 10));
  const c5AtomGeo = regGeo(new THREE.SphereGeometry(0.05, 8, 8));
  const ohAtomGeo = regGeo(new THREE.SphereGeometry(0.068, 10, 10));
  const hAtomGeo = regGeo(new THREE.SphereGeometry(0.034, 8, 8));
  const pCoreGeo = regGeo(new THREE.SphereGeometry(0.115, 14, 14));
  const oxGeo = regGeo(new THREE.SphereGeometry(0.056, 10, 10));
  const hexRingGeo = regGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.068, 6));
  const pentRingGeo = regGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.064, 5));
  const rimTorusGeo = regGeo(new THREE.TorusGeometry(0.18, 0.018, 8, 6));
  const subAtomGeo = regGeo(new THREE.SphereGeometry(0.063, 10, 10));
  const ch3Geo = regGeo(new THREE.SphereGeometry(0.088, 12, 12));
  const tagDotGeo = regGeo(new THREE.SphereGeometry(0.072, 10, 10));
  const hBondDotGeo = regGeo(new THREE.SphereGeometry(0.026, 6, 6));

  const ringMat = regMat(createBioPbrMaterial('structural_metal', { color: '#94A3B8', isSoftwareGl }));
  const oxygenMat = regMat(
    createBioPbrMaterial('protein_enzyme', {
      color: '#EF4444',
      emissive: '#7F1D1D',
      emissiveIntensity: 0.2,
      isSoftwareGl,
    })
  );
  const carbonMat = regMat(createBioPbrMaterial('structural_metal', { color: '#CBD5E1', isSoftwareGl }));
  const hAtomMat = regMat(
    createBioPbrMaterial('structural_metal', { color: '#E2E8F0', roughness: 0.45, isSoftwareGl })
  );
  const pCoreMat = regMat(
    createBioPbrMaterial('nucleic_acid', {
      color: '#F59E0B',
      emissive: '#78350F',
      emissiveIntensity: 0.3,
      isSoftwareGl,
    })
  );
  const pBondMat = regMat(createBioPbrMaterial('structural_metal', { color: '#FBBF24', isSoftwareGl }));
  const rimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      transparent: true,
      opacity: 0.35,
      roughness: 0.35,
    })
  );
  const nDonorMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.32, metalness: 0.18 })
  );
  const oAcceptorMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.32, metalness: 0.18 })
  );
  const methylMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.42, metalness: 0.15 })
  );
  const phosMatLine = regMat(createBioPbrMaterial('structural_metal', { color: '#64748B', isSoftwareGl }));
  const strand1RibbonMat = regMat(
    createBioPbrMaterial('nucleic_acid', {
      color: '#34D399',
      emissive: '#065F46',
      emissiveIntensity: 0.22,
      isSoftwareGl,
    })
  );
  const strand2RibbonMat = regMat(
    createBioPbrMaterial('nucleic_acid', {
      color: '#F59E0B',
      emissive: '#78350F',
      emissiveIntensity: 0.18,
      isSoftwareGl,
    })
  );
  const hBondMat = regMat(
    createBioPbrMaterial('capsule_gel', {
      color: '#67E8F9',
      emissive: '#06B6D4',
      emissiveIntensity: 0.65,
      isSoftwareGl,
    })
  );

  const bases: NucleotideBase[] = ['A', 'T', 'U', 'G', 'C'];
  const baseMatNormal = {} as Record<NucleotideBase, THREE.MeshStandardMaterial>;
  const baseMatSelected = {} as Record<NucleotideBase, THREE.MeshStandardMaterial>;
  bases.forEach((b) => {
    const hex = BASE_HEX[b];
    baseMatNormal[b] = regMat(
      createBioPbrMaterial('nucleic_acid', {
        color: hex,
        emissive: '#000000',
        emissiveIntensity: 0.08,
        isSoftwareGl,
      })
    );
    baseMatSelected[b] = regMat(
      createBioPbrMaterial('nucleic_acid', {
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.55,
        isSoftwareGl,
      })
    );
  });

  return {
    geometries,
    materials,
    unitCylGeo,
    pentAtomGeo,
    c5AtomGeo,
    ohAtomGeo,
    hAtomGeo,
    pCoreGeo,
    oxGeo,
    hexRingGeo,
    pentRingGeo,
    rimTorusGeo,
    subAtomGeo,
    ch3Geo,
    tagDotGeo,
    hBondDotGeo,
    ringMat,
    oxygenMat,
    carbonMat,
    hAtomMat,
    pCoreMat,
    pBondMat,
    rimMat,
    nDonorMat,
    oAcceptorMat,
    methylMat,
    phosMatLine,
    strand1RibbonMat,
    strand2RibbonMat,
    hBondMat,
    baseMatNormal,
    baseMatSelected,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function addBondCylinder(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  unitCylGeo: THREE.CylinderGeometry
) {
  const diff = p2.clone().sub(p1);
  const len = diff.length();
  if (len < 0.001) return;
  const cyl = new THREE.Mesh(unitCylGeo, mat);
  cyl.position.copy(p1).addScaledVector(diff, 0.5);
  cyl.scale.set(radius, len, radius);
  cyl.quaternion.setFromUnitVectors(_upVec, diff.normalize());
  parent.add(cyl);
}

function buildPentoseRing(isRna: boolean, pal: MolPalette): THREE.Group {
  const grp = new THREE.Group();
  const radius = 0.22;

  const verts: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const zPucker = i === 0 ? 0.045 : i === 2 ? -0.04 : 0;
    verts.push(
      new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.74, zPucker)
    );
  }

  for (let i = 0; i < 5; i++) {
    const p1 = verts[i];
    const p2 = verts[(i + 1) % 5];
    const atom = new THREE.Mesh(pal.pentAtomGeo, i === 0 ? pal.oxygenMat : pal.carbonMat);
    atom.position.copy(p1);
    grp.add(atom);
    addBondCylinder(grp, p1, p2, 0.024, pal.ringMat, pal.unitCylGeo);
  }

  const c4Pos = verts[4];
  const c5Pos = new THREE.Vector3(c4Pos.x - 0.14, c4Pos.y + 0.14, 0.03);
  const c5Atom = new THREE.Mesh(pal.c5AtomGeo, pal.carbonMat);
  c5Atom.position.copy(c5Pos);
  grp.add(c5Atom);
  addBondCylinder(grp, c4Pos, c5Pos, 0.022, pal.ringMat, pal.unitCylGeo);

  const c2Pos = verts[2];
  if (isRna) {
    const ohPos = new THREE.Vector3(c2Pos.x + 0.04, c2Pos.y - 0.17, 0.12);
    const ohMesh = new THREE.Mesh(pal.ohAtomGeo, pal.oxygenMat);
    ohMesh.position.copy(ohPos);
    grp.add(ohMesh);
    addBondCylinder(grp, c2Pos, ohPos, 0.02, pal.oxygenMat, pal.unitCylGeo);
  } else {
    const hPos = new THREE.Vector3(c2Pos.x + 0.02, c2Pos.y - 0.12, 0.09);
    const hMesh = new THREE.Mesh(pal.hAtomGeo, pal.hAtomMat);
    hMesh.position.copy(hPos);
    grp.add(hMesh);
    addBondCylinder(grp, c2Pos, hPos, 0.014, pal.ringMat, pal.unitCylGeo);
  }

  tagMoiety(grp, 'sugar');
  return grp;
}

function buildPhosphateGroup(pal: MolPalette): THREE.Group {
  const grp = new THREE.Group();
  const pCore = new THREE.Mesh(pal.pCoreGeo, pal.pCoreMat);
  const oxOffsets = [
    new THREE.Vector3(0.14, 0.09, 0),
    new THREE.Vector3(-0.14, 0.09, 0),
    new THREE.Vector3(0, -0.11, 0.13),
    new THREE.Vector3(0, -0.11, -0.13),
  ];
  const center = new THREE.Vector3(0, 0, 0);
  grp.add(pCore);
  oxOffsets.forEach((off) => {
    const ox = new THREE.Mesh(pal.oxGeo, pal.oxygenMat);
    ox.position.copy(off);
    grp.add(ox);
    addBondCylinder(grp, center, off, 0.022, pal.pBondMat, pal.unitCylGeo);
  });

  tagMoiety(grp, 'phosphate');
  return grp;
}

function buildBaseRing(
  base: NucleotideBase,
  selected: boolean,
  pal: MolPalette,
  outRingMeshes?: THREE.Mesh[]
): THREE.Group {
  const grp = new THREE.Group();
  const isPurine = base === 'A' || base === 'G';
  const baseMat = (selected ? pal.baseMatSelected : pal.baseMatNormal)[base] ?? pal.baseMatNormal.A;

  const hex = new THREE.Mesh(pal.hexRingGeo, baseMat);
  hex.rotation.x = Math.PI / 2;
  hex.position.x = isPurine ? 0.24 : 0.2;
  grp.add(hex);
  outRingMeshes?.push(hex);

  const rim = new THREE.Mesh(pal.rimTorusGeo, pal.rimMat);
  rim.position.set(hex.position.x, 0, 0.036);
  grp.add(rim);

  if (isPurine) {
    const pent = new THREE.Mesh(pal.pentRingGeo, baseMat);
    pent.rotation.x = Math.PI / 2;
    pent.position.x = 0.52;
    grp.add(pent);
    outRingMeshes?.push(pent);
  }

  if (base === 'A') {
    const nh2 = new THREE.Mesh(pal.subAtomGeo, pal.nDonorMat);
    nh2.position.set(0.68, 0.16, 0);
    grp.add(nh2);
  } else if (base === 'G') {
    const o6 = new THREE.Mesh(pal.subAtomGeo, pal.oAcceptorMat);
    o6.position.set(0.68, 0.16, 0);
    const nh2 = new THREE.Mesh(pal.subAtomGeo, pal.nDonorMat);
    nh2.position.set(0.64, -0.16, 0);
    grp.add(o6, nh2);
  } else if (base === 'C') {
    const nh2 = new THREE.Mesh(pal.subAtomGeo, pal.nDonorMat);
    nh2.position.set(0.42, 0.17, 0);
    const o2 = new THREE.Mesh(pal.subAtomGeo, pal.oAcceptorMat);
    o2.position.set(0.4, -0.17, 0);
    grp.add(nh2, o2);
  } else if (base === 'T' || base === 'U') {
    const o4 = new THREE.Mesh(pal.subAtomGeo, pal.oAcceptorMat);
    o4.position.set(0.42, 0.17, 0);
    const o2 = new THREE.Mesh(pal.subAtomGeo, pal.oAcceptorMat);
    o2.position.set(0.4, -0.17, 0);
    grp.add(o4, o2);
    if (base === 'T') {
      const ch3 = new THREE.Mesh(pal.ch3Geo, pal.methylMat);
      ch3.position.set(0.22, 0.28, 0.04);
      grp.add(ch3);
      addBondCylinder(grp, new THREE.Vector3(0.22, 0.18, 0), ch3.position, 0.022, pal.methylMat, pal.unitCylGeo);
    }
  }

  tagMoiety(grp, 'base');
  return grp;
}

export function GenomeMolecule3DViewport({
  geneState,
  displayMode,
  constructionStep,
  selectedNtIndex,
  windowStartIdx,
  onSelectNtIndex,
  cameraPresetReq,
}: GenomeMolecule3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverState, setHoverState] = useState<MolHoverState | null>(null);

  const liveRef = useRef({
    geneState,
    displayMode,
    constructionStep,
    selectedNtIndex,
    windowStartIdx,
    onSelectNtIndex,
  });
  liveRef.current = {
    geneState,
    displayMode,
    constructionStep,
    selectedNtIndex,
    windowStartIdx,
    onSelectNtIndex,
  };

  const ctrlRef = useRef<{
    rebuildScene: () => void;
    updateSelection: () => void;
    applyPreset: (preset: CameraMolecularPreset) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.5, 1.4, 7.6],
      target: [0, 0, 0],
      minDistance: 1.4,
      maxDistance: 22,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => {
        setContextLost(false);
        ctrlRef.current?.rebuildScene();
      },
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const pal = createMolPalette(isSoftwareGl);
    const moleculeRoot = new THREE.Group();
    scene.add(moleculeRoot);

    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    let builtSingleUnit = false;
    let currentHighlightIdx = -1;
    let selRingMesh: THREE.Mesh | null = null;
    const ntSelectionMap = new Map<
      number,
      {
        y: number;
        entries: Array<{ mesh: THREE.Mesh; base: NucleotideBase }>;
      }
    >();

    const registerTimer = (id: number) => timers.push(id);

    const setNtSelectedVisual = (ntIdx: number, selected: boolean) => {
      const slot = ntSelectionMap.get(ntIdx);
      if (!slot) return;
      const matMap = selected ? pal.baseMatSelected : pal.baseMatNormal;
      slot.entries.forEach(({ mesh, base }) => {
        mesh.material = matMap[base] ?? matMap.A;
      });
    };

    const updateSelection = () => {
      const { displayMode: mode, constructionStep: step, selectedNtIndex: selIdx } = liveRef.current;
      if (mode === 'single_nucleotide' || step === 1 || builtSingleUnit) {
        rebuildScene();
        return;
      }
      if (currentHighlightIdx === selIdx) return;
      if (currentHighlightIdx >= 0) {
        setNtSelectedVisual(currentHighlightIdx, false);
      }
      currentHighlightIdx = selIdx;
      const nextSlot = ntSelectionMap.get(selIdx);
      if (selRingMesh) {
        if (nextSlot) {
          selRingMesh.visible = true;
          selRingMesh.position.y = nextSlot.y;
          setNtSelectedVisual(selIdx, true);
        } else {
          selRingMesh.visible = false;
        }
      }
      requestRender();
    };

    const rebuildScene = () => {
      setHoverState(null);
      disposeObjectTree(moleculeRoot);
      moleculeRoot.clear();
      ntSelectionMap.clear();
      selRingMesh = null;

      const {
        geneState: gs,
        displayMode: mode,
        constructionStep: step,
        selectedNtIndex: selIdx,
        windowStartIdx: winStart,
      } = liveRef.current;

      const seq = gs.codingStrand5to3;
      const compSeq = gs.templateStrand3to5;
      const isDouble = gs.organism.isDoubleStranded && step >= 4 && mode !== 'single_nucleotide';
      const isRna = gs.gene.acidKind === 'RNA';

      if (mode === 'single_nucleotide' || step === 1) {
        builtSingleUnit = true;
        currentHighlightIdx = selIdx;
        const clampedIdx = Math.max(0, Math.min(seq.length - 1, selIdx));
        const base = seq[clampedIdx] as NucleotideBase;

        const unitGrp = new THREE.Group();
        const phos = buildPhosphateGroup(pal);
        phos.position.set(-1.35, 0.72, 0);
        phos.scale.setScalar(2.15);

        const sugar = buildPentoseRing(isRna, pal);
        sugar.position.set(-0.45, 0, 0);
        sugar.scale.setScalar(2.25);

        const baseGrp = buildBaseRing(base, true, pal);
        baseGrp.position.set(0.62, 0.1, 0);
        baseGrp.scale.setScalar(2.35);

        addBondCylinder(
          unitGrp,
          new THREE.Vector3(-1.12, 0.56, 0),
          new THREE.Vector3(-0.78, 0.25, 0),
          0.048,
          pal.carbonMat,
          pal.unitCylGeo
        );
        addBondCylinder(
          unitGrp,
          new THREE.Vector3(0.05, 0.05, 0),
          new THREE.Vector3(0.68, 0.1, 0),
          0.048,
          pal.carbonMat,
          pal.unitCylGeo
        );

        unitGrp.traverse((c) => {
          c.userData.ntIndex = clampedIdx;
        });
        unitGrp.add(phos, sugar, baseGrp);
        moleculeRoot.add(unitGrp);
        moleculeRoot.rotation.z = 0;
        requestRender();
        return;
      }

      builtSingleUnit = false;
      currentHighlightIdx = selIdx;

      const visibleCount = Math.min(18, seq.length);
      const start = Math.max(0, Math.min(seq.length - visibleCount, winStart));
      const risePerBp = 0.48;
      const twistPerBp = mode === 'helix' && step >= 5 ? (36 * Math.PI) / 180 : 0;
      const backboneR = 1.28;
      const totalH = (visibleCount - 1) * risePerBp;

      const regionColorMats = new Map<string, THREE.MeshStandardMaterial>();
      const getRegionMat = (color: string) => {
        let m = regionColorMats.get(color);
        if (!m) {
          m = createBioPbrMaterial('nucleic_acid', {
            color,
            emissive: color,
            emissiveIntensity: 0.45,
            isSoftwareGl,
          });
          regionColorMats.set(color, m);
        }
        return m;
      };

      let prevLeftSugarPos: THREE.Vector3 | null = null;
      let prevRightSugarPos: THREE.Vector3 | null = null;
      const s1RibbonPts: THREE.Vector3[] = [];
      const s2RibbonPts: THREE.Vector3[] = [];

      for (let localI = 0; localI < visibleCount; localI++) {
        const ntIdx = start + localI;
        const base = seq[ntIdx] as NucleotideBase;
        const compBase = compSeq[ntIdx] as NucleotideBase;
        const y = localI * risePerBp - totalH * 0.5;
        const theta = localI * twistPerBp;
        const isSelected = ntIdx === selIdx;

        const lx = Math.cos(theta) * backboneR;
        const lz = Math.sin(theta) * backboneR;
        const rx = -lx;
        const rz = -lz;

        s1RibbonPts.push(new THREE.Vector3(lx * 1.12, y, lz * 1.12));
        if (isDouble) {
          s2RibbonPts.push(new THREE.Vector3(rx * 1.12, y, rz * 1.12));
        }

        const pairGrp = new THREE.Group();
        pairGrp.position.set(0, y, 0);

        const s1Anchor = new THREE.Group();
        s1Anchor.position.set(lx, 0, lz);
        s1Anchor.rotation.y = -theta + Math.PI;

        const ringEntries: Array<{ mesh: THREE.Mesh; base: NucleotideBase }> = [];
        const base1Meshes: THREE.Mesh[] = [];
        const pent1 = buildPentoseRing(isRna, pal);
        const phos1 = buildPhosphateGroup(pal);
        phos1.position.set(-0.24, 0.2, 0);
        const base1 = buildBaseRing(base, isSelected, pal, base1Meshes);
        base1.position.set(0.24, 0, 0);
        base1Meshes.forEach((m) => ringEntries.push({ mesh: m, base }));

        if (step >= 6) {
          const region = gs.gene.regions.find((r) => ntIdx >= r.startIdx && ntIdx <= r.endIdx);
          if (region) {
            const tagDot = new THREE.Mesh(pal.tagDotGeo, getRegionMat(region.color));
            tagDot.position.set(-0.36, 0, 0);
            s1Anchor.add(tagDot);
          }
        }

        s1Anchor.add(pent1, phos1, base1);
        pairGrp.add(s1Anchor);

        const curLeftWorld = new THREE.Vector3(lx, y, lz);
        if (prevLeftSugarPos && step >= 2) {
          const diff = curLeftWorld.clone().sub(prevLeftSugarPos);
          const dLen = diff.length();
          const link = new THREE.Mesh(pal.unitCylGeo, pal.phosMatLine);
          link.position.copy(prevLeftSugarPos).addScaledVector(diff, 0.5);
          link.scale.set(0.032, dLen, 0.032);
          link.quaternion.setFromUnitVectors(_upVec, diff.normalize());
          link.userData.ntIndex = ntIdx;
          link.userData.chemMoiety = 'backbone';
          moleculeRoot.add(link);
        }
        prevLeftSugarPos = curLeftWorld;

        if (isDouble) {
          const s2Anchor = new THREE.Group();
          s2Anchor.position.set(rx, 0, rz);
          s2Anchor.rotation.y = -theta;

          const base2Meshes: THREE.Mesh[] = [];
          const pent2 = buildPentoseRing(false, pal);
          const phos2 = buildPhosphateGroup(pal);
          phos2.position.set(-0.24, -0.2, 0);
          const base2 = buildBaseRing(compBase, isSelected, pal, base2Meshes);
          base2.position.set(0.24, 0, 0);
          base2Meshes.forEach((m) => ringEntries.push({ mesh: m, base: compBase }));
          s2Anchor.add(pent2, phos2, base2);
          pairGrp.add(s2Anchor);

          const curRightWorld = new THREE.Vector3(rx, y, rz);
          if (prevRightSugarPos) {
            const diffR = curRightWorld.clone().sub(prevRightSugarPos);
            const dLenR = diffR.length();
            const linkR = new THREE.Mesh(pal.unitCylGeo, pal.phosMatLine);
            linkR.position.copy(prevRightSugarPos).addScaledVector(diffR, 0.5);
            linkR.scale.set(0.032, dLenR, 0.032);
            linkR.quaternion.setFromUnitVectors(_upVec, diffR.normalize());
            linkR.userData.ntIndex = ntIdx;
            linkR.userData.chemMoiety = 'backbone';
            moleculeRoot.add(linkR);
          }
          prevRightSugarPos = curRightWorld;

          const hCount = getHydrogenBondCount(base, compBase);
          const dirX = new THREE.Vector3(-lx, 0, -lz).normalize();
          for (let h = 0; h < hCount; h++) {
            const offsetSpread = (h - (hCount - 1) / 2) * 0.09;
            for (let dotIdx = -1; dotIdx <= 1; dotIdx++) {
              const hDot = new THREE.Mesh(pal.hBondDotGeo, pal.hBondMat);
              hDot.position.copy(dirX).multiplyScalar(dotIdx * 0.095);
              hDot.position.y = offsetSpread;
              hDot.userData.chemMoiety = 'hbond';
              pairGrp.add(hDot);
            }
          }
        }

        ntSelectionMap.set(ntIdx, { y, entries: ringEntries });

        pairGrp.traverse((c) => {
          c.userData.ntIndex = ntIdx;
        });
        moleculeRoot.add(pairGrp);
      }

      // Single movable Selection Torus Ring (updated in-place without rebuilding scene)
      selRingMesh = new THREE.Mesh(
        new THREE.TorusGeometry(backboneR + 0.18, 0.022, 8, 40),
        new THREE.MeshStandardMaterial({
          color: '#34D399',
          emissive: '#10B981',
          emissiveIntensity: 0.85,
        })
      );
      selRingMesh.rotation.x = Math.PI / 2;
      const selSlot = ntSelectionMap.get(selIdx);
      if (selSlot) {
        selRingMesh.visible = true;
        selRingMesh.position.y = selSlot.y;
      } else {
        selRingMesh.visible = false;
      }
      moleculeRoot.add(selRingMesh);

      if (s1RibbonPts.length >= 2 && step >= 2) {
        const rib1 = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s1RibbonPts), 96, 0.038, 8, false),
          pal.strand1RibbonMat
        );
        rib1.userData.chemMoiety = 'backbone';
        moleculeRoot.add(rib1);
      }
      if (isDouble && s2RibbonPts.length >= 2 && step >= 4) {
        const rib2 = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s2RibbonPts), 96, 0.038, 8, false),
          pal.strand2RibbonMat
        );
        rib2.userData.chemMoiety = 'backbone';
        moleculeRoot.add(rib2);
      }

      moleculeRoot.rotation.z = mode === 'ladder' ? Math.PI / 2 : 0.12;
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const applyPreset = (preset: CameraMolecularPreset) => {
      if (preset === 'single_nucleotide') {
        animCamPos = new THREE.Vector3(0, 0.35, 4.4);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'hbond_macro') {
        animCamPos = new THREE.Vector3(0.4, 0.1, 3.1);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else if (preset === 'polarity_5to3') {
        animCamPos = new THREE.Vector3(-4.2, 2.2, 5.4);
        animCamTarget = new THREE.Vector3(0, 0.2, 0);
      } else if (preset === 'polarity_3to5') {
        animCamPos = new THREE.Vector3(4.2, -2.0, -5.4);
        animCamTarget = new THREE.Vector3(0, -0.2, 0);
      } else {
        animCamPos = new THREE.Vector3(0.6, 1.4, 7.6);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      }
      requestRender();
    };

    const requestRender = () => {
      if (unmounted) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      rafId = requestAnimationFrame(() => {
        if (unmounted) return;
        dirty = false;
        let animating = false;
        if (animCamPos && animCamTarget) {
          _camPosTarget.copy(animCamPos);
          _lookTarget.copy(animCamTarget);
          const k = 1 - Math.exp(-8 * 0.016);
          camera.position.lerp(_camPosTarget, k);
          controls.target.lerp(_lookTarget, k);
          if (camera.position.distanceTo(_camPosTarget) < 0.04) {
            animCamPos = null;
            animCamTarget = null;
          } else {
            animating = true;
          }
        }
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          busy = false;
          if (dirty || animating) requestRender();
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, done, registerTimer);
        } else {
          done();
        }
      });
    };

    const onStart = () => {
      animCamPos = null;
      animCamTarget = null;
    };
    const onChange = () => requestRender();
    controls.addEventListener('start', onStart);
    controls.addEventListener('change', onChange);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let isPointerDown = false;
    let lastHoverTs = 0;

    const findHitNt = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(moleculeRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
        let obj: THREE.Object3D | null = hits[i].object;
        let moiety: ChemMoiety = (obj.userData.chemMoiety as ChemMoiety) ?? 'base';
        while (obj && obj.userData.ntIndex === undefined) {
          if (obj.userData.chemMoiety) moiety = obj.userData.chemMoiety as ChemMoiety;
          obj = obj.parent;
        }
        if (typeof obj?.userData.ntIndex === 'number') {
          return { ntIndex: obj.userData.ntIndex as number, moiety, rect };
        }
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      isPointerDown = true;
      downX = e.clientX;
      downY = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (isPointerDown) {
        setHoverState((prev) => (prev ? null : prev));
        return;
      }
      const now = performance.now();
      if (now - lastHoverTs < 40) return;
      lastHoverTs = now;
      const hit = findHitNt(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        const nx = e.clientX - hit.rect.left;
        const ny = e.clientY - hit.rect.top;
        setHoverState((prev) => {
          if (
            prev &&
            prev.ntIndex === hit.ntIndex &&
            prev.moiety === hit.moiety &&
            Math.abs(prev.x - nx) < 6 &&
            Math.abs(prev.y - ny) < 6
          ) {
            return prev;
          }
          return {
            ntIndex: hit.ntIndex,
            moiety: hit.moiety,
            x: nx,
            y: ny,
            width: hit.rect.width,
            height: hit.rect.height,
          };
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoverState((prev) => (prev ? null : prev));
      }
    };

    const onLeave = () => {
      isPointerDown = false;
      renderer.domElement.style.cursor = 'grab';
      setHoverState((prev) => (prev ? null : prev));
    };

    const onUp = (e: PointerEvent) => {
      isPointerDown = false;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = findHitNt(e.clientX, e.clientY);
      if (hit) {
        liveRef.current.onSelectNtIndex(hit.ntIndex);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    renderer.domElement.addEventListener('pointerup', onUp);

    let resizeRaf = 0;
    const ro = new ResizeObserver((entries) => {
      if (unmounted) return;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (unmounted) return;
        const e = entries[0];
        const w = Math.max(Math.round(e?.contentRect.width || container.clientWidth), 240);
        const h = Math.max(Math.round(e?.contentRect.height || container.clientHeight), 240);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
    });
    ro.observe(container);

    ctrlRef.current = { rebuildScene, updateSelection, applyPreset, requestRender };
    rebuildScene();

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      timers.forEach((t) => window.clearTimeout(t));
      ro.disconnect();
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('change', onChange);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      renderer.domElement.removeEventListener('pointerup', onUp);
      ctrlRef.current = null;
      stage.dispose();
      pal.dispose();
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildScene();
  }, [geneState, displayMode, constructionStep, windowStartIdx]);

  useEffect(() => {
    ctrlRef.current?.updateSelection();
  }, [selectedNtIndex]);

  useEffect(() => {
    if (cameraPresetReq) {
      ctrlRef.current?.applyPreset(cameraPresetReq.preset);
    }
  }, [cameraPresetReq]);

  const inspection = useMemo(() => {
    if (!hoverState) return null;
    return inspectNucleotideAt(geneState, hoverState.ntIndex);
  }, [geneState, hoverState]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[380px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable.
      </div>
    );
  }

  const tipW = 288;
  const tipH = 185;
  const left = hoverState
    ? hoverState.x + 16 + tipW > hoverState.width
      ? Math.max(12, hoverState.x - tipW - 14)
      : hoverState.x + 16
    : 12;
  const top = hoverState
    ? hoverState.y + 14 + tipH > hoverState.height
      ? Math.max(12, hoverState.height - tipH - 12)
      : Math.max(12, hoverState.y + 12)
    : 12;

  const moietyLabel = (m: ChemMoiety) => {
    if (m === 'phosphate') return isEn ? 'Phosphate Group (PO₄³⁻)' : 'Nhóm Phosphate (PO₄³⁻)';
    if (m === 'sugar') return isEn ? inspection?.sugarNameEn : inspection?.sugarNameVi;
    if (m === 'hbond')
      return isEn
        ? `${inspection?.hydrogenBonds ?? 2} Inter-strand H-Bonds`
        : `${inspection?.hydrogenBonds ?? 2} Liên kết Hydro giữa 2 mạch`;
    if (m === 'backbone')
      return isEn ? '3’→5’ Phosphodiester Backbone' : 'Khung đường-phosphate 3’→5’';
    return isEn ? `Nitrogenous Base (${inspection?.baseClass})` : `Base nitơ (${inspection?.baseClass})`;
  };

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

      {/* Molecular Scale Indicator (Angstrom / Nanometer) */}
      <div className="pointer-events-none absolute top-14 right-3 z-10 rounded-lg border border-emerald-500/25 bg-[#0A1224] px-2.5 py-1 text-right font-mono text-[10px] tabular-nums text-cyan-300">
        <div>1 nm (10 Å) · B-DNA pitch 3.4 nm</div>
        <div className="text-[9.5px] text-slate-400">
          {isEn ? 'Unified Bio-PBR Atomic Scale' : 'Tỷ lệ phân tử · Vật liệu Bio-PBR'}
        </div>
      </div>

      {hoverState && inspection && (
        <div
          className="pointer-events-none absolute z-20 w-[288px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-3 text-xs shadow-2xl"
          style={{ left: `${left}px`, top: `${top}px` }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
            <span className="font-mono text-[11px] font-semibold text-emerald-300">
              nt #{inspection.position1Based} · {inspection.base}
              {inspection.complementBase ? ` ≡ ${inspection.complementBase}` : ' (ssRNA)'}
            </span>
            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {inspection.baseClass}
            </span>
          </div>

          <div className="mt-2 space-y-1 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold text-amber-300">
                {isEn ? 'Component: ' : 'Thành phần: '}
              </span>
              <span className="text-slate-100">{moietyLabel(hoverState.moiety)}</span>
            </div>
            <div>
              <span className="font-semibold text-emerald-300">
                {isEn ? 'Sugar & Bonding: ' : 'Đường & Liên kết: '}
              </span>
              <span className="text-slate-200">
                {isEn ? inspection.sugarNameEn : inspection.sugarNameVi} ·{' '}
                {inspection.complementBase
                  ? `${inspection.hydrogenBonds} H-bonds`
                  : isEn
                    ? 'Single-stranded RNA'
                    : 'Mạch đơn RNA'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-cyan-300">
                {isEn ? 'Gene Region: ' : 'Vùng Gene: '}
              </span>
              <span className="text-slate-200">
                {isEn ? inspection.regionLabelEn : inspection.regionLabelVi}
                {inspection.codonTriplet
                  ? ` · Codon ${inspection.codonTriplet} (${inspection.aminoAcidLabel})`
                  : ''}
              </span>
            </div>
          </div>

          <div className="mt-1.5 border-t border-slate-800 pt-1 font-mono text-[10px] text-slate-400">
            {isEn ? 'Click to inspect & lock nucleotide' : 'Nhấn để khóa thông tin nucleotide'}
          </div>
        </div>
      )}
    </div>
  );
}
