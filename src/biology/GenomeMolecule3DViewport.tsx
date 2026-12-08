import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
} from './threeStageHelper';
import { getHydrogenBondCount } from './bioEngine';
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

const BASE_HEX: Record<NucleotideBase, string> = {
  A: '#10B981', // Bio-Emerald
  T: '#FB7185', // Coral-Rose
  U: '#F472B6', // Pink-Rose for Uracil
  G: '#F59E0B', // Warm Amber
  C: '#22D3EE', // Cyan-Teal
};

const _camPosTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function buildPentoseRing(isRna: boolean): THREE.Group {
  const grp = new THREE.Group();
  const radius = 0.21;
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.4,
    metalness: 0.25,
  });
  const oxygenMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    roughness: 0.35,
    metalness: 0.15,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.45,
    metalness: 0.2,
  });

  const verts: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    verts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.72, 0));
  }

  const bondGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 6);
  const atomGeo = new THREE.SphereGeometry(0.052, 8, 8);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < 5; i++) {
    const p1 = verts[i];
    const p2 = verts[(i + 1) % 5];
    const atom = new THREE.Mesh(atomGeo, i === 0 ? oxygenMat : carbonMat);
    atom.position.copy(p1);
    grp.add(atom);

    const diff = p2.clone().sub(p1);
    const len = diff.length();
    const bond = new THREE.Mesh(bondGeo, ringMat);
    bond.position.copy(p1).addScaledVector(diff, 0.5);
    bond.scale.set(1, len, 1);
    bond.quaternion.setFromUnitVectors(up, diff.normalize());
    grp.add(bond);
  }

  // Ribose C2'-OH visual distinction for RNA
  if (isRna) {
    const ohMesh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), oxygenMat);
    ohMesh.position.set(radius * 0.9, -radius * 0.85, 0.08);
    grp.add(ohMesh);
  }

  return grp;
}

function buildPhosphateGroup(): THREE.Group {
  const grp = new THREE.Group();
  const pCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 12),
    new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#78350F',
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.25,
    })
  );
  const oxMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    roughness: 0.4,
    metalness: 0.15,
  });
  const oxOffsets = [
    new THREE.Vector3(0.13, 0.08, 0),
    new THREE.Vector3(-0.13, 0.08, 0),
    new THREE.Vector3(0, -0.1, 0.12),
    new THREE.Vector3(0, -0.1, -0.12),
  ];
  const oxGeo = new THREE.SphereGeometry(0.052, 8, 8);
  grp.add(pCore);
  oxOffsets.forEach((off) => {
    const ox = new THREE.Mesh(oxGeo, oxMat);
    ox.position.copy(off);
    grp.add(ox);
  });
  return grp;
}

function buildBaseRing(base: NucleotideBase, selected: boolean): THREE.Group {
  const grp = new THREE.Group();
  const isPurine = base === 'A' || base === 'G';
  const color = BASE_HEX[base] || '#10B981';

  const baseMat = new THREE.MeshStandardMaterial({
    color,
    emissive: selected ? color : '#000000',
    emissiveIntensity: selected ? 0.55 : 0,
    roughness: 0.34,
    metalness: 0.22,
  });

  // Hexagonal ring (6-membered pyrimidine ring or core of purine)
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.055, 6), baseMat);
  hex.rotation.x = Math.PI / 2;
  hex.position.x = isPurine ? 0.22 : 0.18;
  grp.add(hex);

  if (isPurine) {
    // Fused imidazole 5-membered ring for Purines (A, G)
    const pent = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.052, 5), baseMat);
    pent.rotation.x = Math.PI / 2;
    pent.position.x = 0.5;
    grp.add(pent);
  }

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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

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
    let timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => timers.push(id);

    const rebuildScene = () => {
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
        const phos = buildPhosphateGroup();
        phos.position.set(-1.35, 0.72, 0);
        phos.scale.setScalar(2.1);

        const sugar = buildPentoseRing(isRna);
        sugar.position.set(-0.45, 0, 0);
        sugar.scale.setScalar(2.2);

        const baseGrp = buildBaseRing(base, true);
        baseGrp.position.set(0.65, 0.12, 0);
        baseGrp.scale.setScalar(2.35);

        // Ester & N-glycosidic covalent connectors
        const bondMat = new THREE.MeshStandardMaterial({
          color: '#CBD5E1',
          roughness: 0.4,
          metalness: 0.25,
        });
        const esterBond = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.92, 10),
          bondMat
        );
        esterBond.position.set(-0.9, 0.36, 0);
        esterBond.rotation.z = Math.PI / 2 - 0.65;

        const glycosidicBond = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.82, 10),
          bondMat
        );
        glycosidicBond.position.set(0.28, 0.06, 0);
        glycosidicBond.rotation.z = Math.PI / 2;

        unitGrp.traverse((c) => {
          c.userData.ntIndex = clampedIdx;
        });
        unitGrp.add(phos, sugar, baseGrp, esterBond, glycosidicBond);
        moleculeRoot.add(unitGrp);
        requestRender();
        return;
      }

      // Render a 18-nucleotide interactive high-detail segment starting at windowStartIdx
      const visibleCount = Math.min(18, seq.length);
      const start = Math.max(0, Math.min(seq.length - visibleCount, winStart));
      const risePerBp = 0.48;
      const twistPerBp = mode === 'helix' && step >= 5 ? (36 * Math.PI) / 180 : 0;
      const backboneR = 1.28;
      const totalH = (visibleCount - 1) * risePerBp;

      const phosMatLine = new THREE.MeshStandardMaterial({
        color: '#64748B',
        roughness: 0.4,
        metalness: 0.3,
      });
      const hBondMat = new THREE.MeshStandardMaterial({
        color: '#67E8F9',
        emissive: '#06B6D4',
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      const hBondGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.24, 6);
      const backboneBondGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 8);
      const upVec = new THREE.Vector3(0, 1, 0);

      let prevLeftSugarPos: THREE.Vector3 | null = null;
      let prevRightSugarPos: THREE.Vector3 | null = null;

      for (let localI = 0; localI < visibleCount; localI++) {
        const ntIdx = start + localI;
        const base = seq[ntIdx] as NucleotideBase;
        const compBase = compSeq[ntIdx] as NucleotideBase;
        const y = localI * risePerBp - totalH * 0.5;
        const theta = localI * twistPerBp;
        const isSelected = ntIdx === selIdx;

        // Polar coordinates for strand 1 (5' -> 3')
        const lx = Math.cos(theta) * backboneR;
        const lz = Math.sin(theta) * backboneR;

        // Polar coordinates for antiparallel partner (3' <- 5')
        const rx = -lx;
        const rz = -lz;

        const pairGrp = new THREE.Group();
        pairGrp.position.set(0, y, 0);

        // Strand 1 Nucleotide (Sugar + Phosphate + Base)
        const s1Anchor = new THREE.Group();
        s1Anchor.position.set(lx, 0, lz);
        s1Anchor.rotation.y = -theta + Math.PI;

        const pent1 = buildPentoseRing(isRna);
        const phos1 = buildPhosphateGroup();
        phos1.position.set(-0.24, 0.2, 0);
        const base1 = buildBaseRing(base, isSelected);
        base1.position.set(0.24, 0, 0);

        // Step >= 6 highlights gene regulatory / coding region halo on the selected base
        if (step >= 6) {
          const region = gs.gene.regions.find((r) => ntIdx >= r.startIdx && ntIdx <= r.endIdx);
          if (region) {
            const tagDot = new THREE.Mesh(
              new THREE.SphereGeometry(0.068, 8, 8),
              new THREE.MeshStandardMaterial({
                color: region.color,
                emissive: region.color,
                emissiveIntensity: 0.4,
              })
            );
            tagDot.position.set(-0.34, 0, 0);
            s1Anchor.add(tagDot);
          }
        }

        s1Anchor.add(pent1, phos1, base1);
        pairGrp.add(s1Anchor);

        // Phosphodiester link to previous nucleotide on strand 1
        const curLeftWorld = new THREE.Vector3(lx, y, lz);
        if (prevLeftSugarPos && step >= 2) {
          const diff = curLeftWorld.clone().sub(prevLeftSugarPos);
          const link = new THREE.Mesh(backboneBondGeo, phosMatLine);
          link.position.copy(prevLeftSugarPos).addScaledVector(diff, 0.5);
          link.scale.set(1, diff.length(), 1);
          link.quaternion.setFromUnitVectors(upVec, diff.normalize());
          moleculeRoot.add(link);
        }
        prevLeftSugarPos = curLeftWorld;

        // Strand 2 Complementary Nucleotide + Hydrogen Bonds when double-stranded
        if (isDouble) {
          const s2Anchor = new THREE.Group();
          s2Anchor.position.set(rx, 0, rz);
          s2Anchor.rotation.y = -theta;

          const pent2 = buildPentoseRing(false);
          const phos2 = buildPhosphateGroup();
          phos2.position.set(-0.24, -0.2, 0); // inverted 3'->5' antiparallel orientation
          const base2 = buildBaseRing(compBase, isSelected);
          base2.position.set(0.24, 0, 0);
          s2Anchor.add(pent2, phos2, base2);
          pairGrp.add(s2Anchor);

          const curRightWorld = new THREE.Vector3(rx, y, rz);
          if (prevRightSugarPos) {
            const diffR = curRightWorld.clone().sub(prevRightSugarPos);
            const linkR = new THREE.Mesh(backboneBondGeo, phosMatLine);
            linkR.position.copy(prevRightSugarPos).addScaledVector(diffR, 0.5);
            linkR.scale.set(1, diffR.length(), 1);
            linkR.quaternion.setFromUnitVectors(upVec, diffR.normalize());
            moleculeRoot.add(linkR);
          }
          prevRightSugarPos = curRightWorld;

          // 2 H-bonds (A-T) or 3 H-bonds (G-C) centered across axis
          const hCount = getHydrogenBondCount(base, compBase);
          const dirX = new THREE.Vector3(-lx, 0, -lz).normalize();
          for (let h = 0; h < hCount; h++) {
            const hSeg = new THREE.Mesh(hBondGeo, hBondMat);
            const offsetSpread = (h - (hCount - 1) / 2) * 0.085;
            hSeg.position.set(0, offsetSpread, 0);
            hSeg.quaternion.setFromUnitVectors(upVec, dirX);
            pairGrp.add(hSeg);
          }
        }

        // Selection ring around active nucleotide pair
        if (isSelected) {
          const selRing = new THREE.Mesh(
            new THREE.TorusGeometry(backboneR + 0.16, 0.02, 8, 36),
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

      // Rotate helix slightly so 5'->3' horizontal view or vertical view reads cleanly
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
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(moleculeRoot.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && obj.userData.ntIndex === undefined) {
          obj = obj.parent;
        }
        if (typeof obj?.userData.ntIndex === 'number') {
          liveRef.current.onSelectNtIndex(obj.userData.ntIndex);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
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

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[380px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable.
      </div>
    );
  }

  return <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
