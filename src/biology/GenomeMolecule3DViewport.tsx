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

function addBondCylinder(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material
) {
  const diff = p2.clone().sub(p1);
  const len = diff.length();
  if (len < 0.001) return;
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, len, 8),
    mat
  );
  cyl.position.copy(p1).addScaledVector(diff, 0.5);
  cyl.quaternion.setFromUnitVectors(_upVec, diff.normalize());
  parent.add(cyl);
}

function buildPentoseRing(isRna: boolean, isSoftwareGl = false): THREE.Group {
  const grp = new THREE.Group();
  const radius = 0.22;
  const ringMat = createBioPbrMaterial('structural_metal', {
    color: '#94A3B8',
    isSoftwareGl,
  });
  const oxygenMat = createBioPbrMaterial('protein_enzyme', {
    color: '#EF4444',
    emissive: '#7F1D1D',
    emissiveIntensity: 0.2,
    isSoftwareGl,
  });
  const carbonMat = createBioPbrMaterial('structural_metal', {
    color: '#CBD5E1',
    isSoftwareGl,
  });

  // Ring envelope pucker for 3D depth (O4' slightly raised out of plane)
  const verts: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const zPucker = i === 0 ? 0.045 : i === 2 ? -0.04 : 0;
    verts.push(
      new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.74, zPucker)
    );
  }

  const atomGeo = new THREE.SphereGeometry(0.056, 10, 10);
  for (let i = 0; i < 5; i++) {
    const p1 = verts[i];
    const p2 = verts[(i + 1) % 5];
    const atom = new THREE.Mesh(atomGeo, i === 0 ? oxygenMat : carbonMat);
    atom.position.copy(p1);
    grp.add(atom);
    addBondCylinder(grp, p1, p2, 0.024, ringMat);
  }

  // Exocyclic C5' methylene bridge pointing up toward Phosphate
  const c4Pos = verts[4];
  const c5Pos = new THREE.Vector3(c4Pos.x - 0.14, c4Pos.y + 0.14, 0.03);
  const c5Atom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), carbonMat);
  c5Atom.position.copy(c5Pos);
  grp.add(c5Atom);
  addBondCylinder(grp, c4Pos, c5Pos, 0.022, ringMat);

  // Ribose C2'-OH vs Deoxyribose C2'-H explicit chemical signature
  const c2Pos = verts[2];
  if (isRna) {
    const ohPos = new THREE.Vector3(c2Pos.x + 0.04, c2Pos.y - 0.17, 0.12);
    const ohMesh = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), oxygenMat);
    ohMesh.position.copy(ohPos);
    grp.add(ohMesh);
    addBondCylinder(grp, c2Pos, ohPos, 0.02, oxygenMat);
  } else {
    const hPos = new THREE.Vector3(c2Pos.x + 0.02, c2Pos.y - 0.12, 0.09);
    const hMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 8, 8),
      createBioPbrMaterial('structural_metal', { color: '#E2E8F0', roughness: 0.45, isSoftwareGl })
    );
    hMesh.position.copy(hPos);
    grp.add(hMesh);
    addBondCylinder(grp, c2Pos, hPos, 0.014, ringMat);
  }

  tagMoiety(grp, 'sugar');
  return grp;
}

function buildPhosphateGroup(isSoftwareGl = false): THREE.Group {
  const grp = new THREE.Group();
  const pCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 14, 14),
    createBioPbrMaterial('nucleic_acid', {
      color: '#F59E0B',
      emissive: '#78350F',
      emissiveIntensity: 0.3,
      isSoftwareGl,
    })
  );
  const oxMat = createBioPbrMaterial('protein_enzyme', {
    color: '#EF4444',
    isSoftwareGl,
  });
  const bondMat = createBioPbrMaterial('structural_metal', {
    color: '#FBBF24',
    isSoftwareGl,
  });
  const oxOffsets = [
    new THREE.Vector3(0.14, 0.09, 0),
    new THREE.Vector3(-0.14, 0.09, 0),
    new THREE.Vector3(0, -0.11, 0.13),
    new THREE.Vector3(0, -0.11, -0.13),
  ];
  const oxGeo = new THREE.SphereGeometry(0.056, 10, 10);
  const center = new THREE.Vector3(0, 0, 0);
  grp.add(pCore);
  oxOffsets.forEach((off) => {
    const ox = new THREE.Mesh(oxGeo, oxMat);
    ox.position.copy(off);
    grp.add(ox);
    addBondCylinder(grp, center, off, 0.022, bondMat);
  });

  tagMoiety(grp, 'phosphate');
  return grp;
}

function buildBaseRing(base: NucleotideBase, selected: boolean, isSoftwareGl = false): THREE.Group {
  const grp = new THREE.Group();
  const isPurine = base === 'A' || base === 'G';
  const color = BASE_HEX[base] || '#10B981';

  const baseMat = createBioPbrMaterial('nucleic_acid', {
    color,
    emissive: selected ? color : '#000000',
    emissiveIntensity: selected ? 0.55 : 0.08,
    isSoftwareGl,
  });

  // 6-membered heterocyclic ring
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.068, 6), baseMat);
  hex.rotation.x = Math.PI / 2;
  hex.position.x = isPurine ? 0.24 : 0.2;
  grp.add(hex);

  // Inner aromatic ring rim bevel for depth
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.018, 8, 6),
    new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      transparent: true,
      opacity: 0.35,
      roughness: 0.35,
    })
  );
  rim.position.set(hex.position.x, 0, 0.036);
  grp.add(rim);

  if (isPurine) {
    // Fused 5-membered imidazole ring for Purines (A, G)
    const pent = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.064, 5), baseMat);
    pent.rotation.x = Math.PI / 2;
    pent.position.x = 0.52;
    grp.add(pent);
  }

  // Exocyclic chemical substituents distinguishing A / T / U / G / C
  const nDonorMat = new THREE.MeshStandardMaterial({
    color: '#38BDF8',
    roughness: 0.32,
    metalness: 0.18,
  });
  const oAcceptorMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    roughness: 0.32,
    metalness: 0.18,
  });
  const methylMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    roughness: 0.42,
    metalness: 0.15,
  });

  if (base === 'A') {
    const nh2 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), nDonorMat);
    nh2.position.set(0.68, 0.16, 0);
    grp.add(nh2);
  } else if (base === 'G') {
    const o6 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), oAcceptorMat);
    o6.position.set(0.68, 0.16, 0);
    const nh2 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), nDonorMat);
    nh2.position.set(0.64, -0.16, 0);
    grp.add(o6, nh2);
  } else if (base === 'C') {
    const nh2 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), nDonorMat);
    nh2.position.set(0.42, 0.17, 0);
    const o2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), oAcceptorMat);
    o2.position.set(0.4, -0.17, 0);
    grp.add(nh2, o2);
  } else if (base === 'T' || base === 'U') {
    const o4 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), oAcceptorMat);
    o4.position.set(0.42, 0.17, 0);
    const o2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), oAcceptorMat);
    o2.position.set(0.4, -0.17, 0);
    grp.add(o4, o2);
    // Thymine possesses an explicit C5-CH3 methyl cluster; Uracil lacks it
    if (base === 'T') {
      const ch3 = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), methylMat);
      ch3.position.set(0.22, 0.28, 0.04);
      grp.add(ch3);
      addBondCylinder(grp, new THREE.Vector3(0.22, 0.18, 0), ch3.position, 0.022, methylMat);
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
    const moleculeRoot = new THREE.Group();
    scene.add(moleculeRoot);

    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => timers.push(id);

    const rebuildScene = () => {
      setHoverState(null);
      disposeObjectTree(moleculeRoot);
      moleculeRoot.clear();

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
        const clampedIdx = Math.max(0, Math.min(seq.length - 1, selIdx));
        const base = seq[clampedIdx] as NucleotideBase;

        const unitGrp = new THREE.Group();
        const phos = buildPhosphateGroup(isSoftwareGl);
        phos.position.set(-1.35, 0.72, 0);
        phos.scale.setScalar(2.15);

        const sugar = buildPentoseRing(isRna, isSoftwareGl);
        sugar.position.set(-0.45, 0, 0);
        sugar.scale.setScalar(2.25);

        const baseGrp = buildBaseRing(base, true, isSoftwareGl);
        baseGrp.position.set(0.62, 0.1, 0);
        baseGrp.scale.setScalar(2.35);

        const bondMat = createBioPbrMaterial('structural_metal', {
          color: '#CBD5E1',
          isSoftwareGl,
        });
        addBondCylinder(
          unitGrp,
          new THREE.Vector3(-1.12, 0.56, 0),
          new THREE.Vector3(-0.78, 0.25, 0),
          0.048,
          bondMat
        );
        addBondCylinder(
          unitGrp,
          new THREE.Vector3(0.05, 0.05, 0),
          new THREE.Vector3(0.68, 0.1, 0),
          0.048,
          bondMat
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

      const visibleCount = Math.min(18, seq.length);
      const start = Math.max(0, Math.min(seq.length - visibleCount, winStart));
      const risePerBp = 0.48;
      const twistPerBp = mode === 'helix' && step >= 5 ? (36 * Math.PI) / 180 : 0;
      const backboneR = 1.28;
      const totalH = (visibleCount - 1) * risePerBp;

      const phosMatLine = createBioPbrMaterial('structural_metal', {
        color: '#64748B',
        isSoftwareGl,
      });
      const strand1RibbonMat = createBioPbrMaterial('nucleic_acid', {
        color: '#34D399',
        emissive: '#065F46',
        emissiveIntensity: 0.22,
        isSoftwareGl,
      });
      const strand2RibbonMat = createBioPbrMaterial('nucleic_acid', {
        color: '#F59E0B',
        emissive: '#78350F',
        emissiveIntensity: 0.18,
        isSoftwareGl,
      });
      const hBondMat = createBioPbrMaterial('capsule_gel', {
        color: '#67E8F9',
        emissive: '#06B6D4',
        emissiveIntensity: 0.65,
        isSoftwareGl,
      });
      const hBondDotGeo = new THREE.SphereGeometry(0.026, 6, 6);
      const backboneBondGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 8);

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

        const pent1 = buildPentoseRing(isRna, isSoftwareGl);
        const phos1 = buildPhosphateGroup(isSoftwareGl);
        phos1.position.set(-0.24, 0.2, 0);
        const base1 = buildBaseRing(base, isSelected, isSoftwareGl);
        base1.position.set(0.24, 0, 0);

        if (step >= 6) {
          const region = gs.gene.regions.find((r) => ntIdx >= r.startIdx && ntIdx <= r.endIdx);
          if (region) {
            const tagDot = new THREE.Mesh(
              new THREE.SphereGeometry(0.072, 10, 10),
              createBioPbrMaterial('nucleic_acid', {
                color: region.color,
                emissive: region.color,
                emissiveIntensity: 0.45,
                isSoftwareGl,
              })
            );
            tagDot.position.set(-0.36, 0, 0);
            s1Anchor.add(tagDot);
          }
        }

        s1Anchor.add(pent1, phos1, base1);
        pairGrp.add(s1Anchor);

        const curLeftWorld = new THREE.Vector3(lx, y, lz);
        if (prevLeftSugarPos && step >= 2) {
          const diff = curLeftWorld.clone().sub(prevLeftSugarPos);
          const link = new THREE.Mesh(backboneBondGeo, phosMatLine);
          link.position.copy(prevLeftSugarPos).addScaledVector(diff, 0.5);
          link.scale.set(1, diff.length(), 1);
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

          const pent2 = buildPentoseRing(false, isSoftwareGl);
          const phos2 = buildPhosphateGroup(isSoftwareGl);
          phos2.position.set(-0.24, -0.2, 0);
          const base2 = buildBaseRing(compBase, isSelected, isSoftwareGl);
          base2.position.set(0.24, 0, 0);
          s2Anchor.add(pent2, phos2, base2);
          pairGrp.add(s2Anchor);

          const curRightWorld = new THREE.Vector3(rx, y, rz);
          if (prevRightSugarPos) {
            const diffR = curRightWorld.clone().sub(prevRightSugarPos);
            const linkR = new THREE.Mesh(backboneBondGeo, phosMatLine);
            linkR.position.copy(prevRightSugarPos).addScaledVector(diffR, 0.5);
            linkR.scale.set(1, diffR.length(), 1);
            linkR.quaternion.setFromUnitVectors(_upVec, diffR.normalize());
            linkR.userData.ntIndex = ntIdx;
            linkR.userData.chemMoiety = 'backbone';
            moleculeRoot.add(linkR);
          }
          prevRightSugarPos = curRightWorld;

          // Dashed multi-bead Hydrogen Bond bridges (2 for A-T, 3 for G-C)
          const hCount = getHydrogenBondCount(base, compBase);
          const dirX = new THREE.Vector3(-lx, 0, -lz).normalize();
          for (let h = 0; h < hCount; h++) {
            const offsetSpread = (h - (hCount - 1) / 2) * 0.09;
            for (let dotIdx = -1; dotIdx <= 1; dotIdx++) {
              const hDot = new THREE.Mesh(hBondDotGeo, hBondMat);
              hDot.position.copy(dirX).multiplyScalar(dotIdx * 0.095);
              hDot.position.y = offsetSpread;
              hDot.userData.chemMoiety = 'hbond';
              pairGrp.add(hDot);
            }
          }
        }

        if (isSelected) {
          const selRing = new THREE.Mesh(
            new THREE.TorusGeometry(backboneR + 0.18, 0.022, 8, 40),
            new THREE.MeshStandardMaterial({
              color: '#34D399',
              emissive: '#10B981',
              emissiveIntensity: 0.85,
            })
          );
          selRing.rotation.x = Math.PI / 2;
          pairGrp.add(selRing);
        }

        pairGrp.traverse((c) => {
          c.userData.ntIndex = ntIdx;
        });
        moleculeRoot.add(pairGrp);
      }

      // Smooth outer helical backbone ribbons for instant double-helix groove readability
      if (s1RibbonPts.length >= 2 && step >= 2) {
        const rib1 = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s1RibbonPts), 96, 0.038, 8, false),
          strand1RibbonMat
        );
        rib1.userData.chemMoiety = 'backbone';
        moleculeRoot.add(rib1);
      }
      if (isDouble && s2RibbonPts.length >= 2 && step >= 4) {
        const rib2 = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s2RibbonPts), 96, 0.038, 8, false),
          strand2RibbonMat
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
        setHoverState(null);
        return;
      }
      const now = performance.now();
      if (now - lastHoverTs < 34) return;
      lastHoverTs = now;
      const hit = findHitNt(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverState({
          ntIndex: hit.ntIndex,
          moiety: hit.moiety,
          x: e.clientX - hit.rect.left,
          y: e.clientY - hit.rect.top,
          width: hit.rect.width,
          height: hit.rect.height,
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoverState((prev) => (prev ? null : prev));
      }
    };

    const onLeave = () => {
      isPointerDown = false;
      renderer.domElement.style.cursor = 'grab';
      setHoverState(null);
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

    ctrlRef.current = { rebuildScene, applyPreset, requestRender };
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
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildScene();
  }, [geneState, displayMode, constructionStep, selectedNtIndex, windowStartIdx]);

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
