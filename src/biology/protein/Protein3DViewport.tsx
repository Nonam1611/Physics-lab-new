import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../../i18n/translations';
import { CPK_ELEMENT_COLORS } from './aminoAcidMeta';
import {
  buildChainCartoonGeometry,
  computeProteinCenter,
  getAtomRenderRadius,
  resolveAtomColor,
  resolveResidueColorHex,
  type CartoonSegmentRef,
} from './proteinGeometryBuilders';
import { buildMolecularSurfaceGeometry } from './proteinSurfaceGenerator';
import {
  computeObjectFocusFraming,
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  type StudioStageHandle,
} from '../threeStageHelper';
import type {
  MeasuredAtomRef,
  ProteinAtom,
  ProteinChain,
  ProteinColorScheme,
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinRepresentation,
  ProteinResidue,
  ProteinSelectionTarget,
} from './proteinTypes';

export type ProteinCameraPreset = 'reset' | 'front' | 'top' | 'side' | 'focus_selected';

interface Protein3DViewportProps {
  record: ProteinRecord;
  representation: ProteinRepresentation;
  colorScheme: ProteinColorScheme;
  explodeAmount: number; // 0..1 for multichain assemblies
  showDisulfides: boolean;
  showLigands: boolean;
  highlightHydrophobic: boolean;
  highlightInterfaces: boolean;
  autoRotate: boolean;
  hiddenNodeIds: Set<string>;
  isolatedNodeId: string | null;
  selection: ProteinSelectionTarget | null;
  measureMode: boolean;
  measuredPair: MeasuredAtomRef[];
  cameraReq: { preset: ProteinCameraPreset; nonce: number } | null;
  highlightOverlays?: ProteinHighlightOverlay[];
  onSelectTarget: (target: ProteinSelectionTarget) => void;
  onPickMeasureAtom: (atomRef: MeasuredAtomRef) => void;
  onViewerReady?: (ready: boolean) => void;
}

interface HoverTip {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  subtitle: string;
  metric: string;
}

const _up = new THREE.Vector3(0, 1, 0);
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

function isResidueVisible(
  res: ProteinResidue,
  chain: ProteinChain,
  hiddenNodeIds: Set<string>,
  isolatedNodeId: string | null
): boolean {
  if (hiddenNodeIds.has(`chain:${chain.chainId}`)) return false;
  if (res.domainId && hiddenNodeIds.has(`domain:${res.domainId}`)) return false;
  if (res.secondaryRegionId && hiddenNodeIds.has(`sec:${res.secondaryRegionId}`)) return false;
  if (hiddenNodeIds.has(`res:${res.key}`)) return false;

  if (isolatedNodeId) {
    if (isolatedNodeId.startsWith('chain:')) {
      return isolatedNodeId === `chain:${chain.chainId}`;
    }
    if (isolatedNodeId.startsWith('domain:')) {
      return isolatedNodeId === `domain:${res.domainId || ''}`;
    }
    if (isolatedNodeId.startsWith('sec:')) {
      return isolatedNodeId === `sec:${res.secondaryRegionId || ''}`;
    }
    if (isolatedNodeId.startsWith('res:')) {
      return isolatedNodeId === `res:${res.key}`;
    }
  }
  return true;
}

function isSelectionMatch(
  res: ProteinResidue,
  chain: ProteinChain,
  selection: ProteinSelectionTarget | null
): boolean {
  if (!selection) return false;
  switch (selection.kind) {
    case 'chain':
      return selection.chainId === chain.chainId;
    case 'domain':
      return Boolean(selection.domainId && res.domainId === selection.domainId);
    case 'secondary':
      return Boolean(selection.secondaryRegionId && res.secondaryRegionId === selection.secondaryRegionId);
    case 'residue':
      return selection.residueKey === res.key;
    case 'atom':
      return selection.residueKey === res.key;
    default:
      return false;
  }
}

function buildCylinderTransform(a: THREE.Vector3, b: THREE.Vector3, radius: number): THREE.Matrix4 {
  _dir.subVectors(b, a);
  const len = _dir.length();
  if (len < 1e-4) {
    _scale.set(0.001, 0.001, 0.001);
    return _mat4.compose(a, _quat.identity(), _scale);
  }
  _mid.addVectors(a, b).multiplyScalar(0.5);
  _dir.normalize();
  _quat.setFromUnitVectors(_up, _dir);
  _scale.set(radius, len, radius);
  return _mat4.compose(_mid, _quat, _scale);
}

export function Protein3DViewport({
  record,
  representation,
  colorScheme,
  explodeAmount,
  showDisulfides,
  showLigands,
  highlightHydrophobic,
  highlightInterfaces,
  autoRotate,
  hiddenNodeIds,
  isolatedNodeId,
  selection,
  measureMode,
  measuredPair,
  cameraReq,
  highlightOverlays,
  onSelectTarget,
  onPickMeasureAtom,
  onViewerReady,
}: Protein3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<StudioStageHandle | null>(null);
  const moleculeRootRef = useRef<THREE.Group | null>(null);
  const chainGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const measureGroupRef = useRef<THREE.Group | null>(null);
  const pickTargetsRef = useRef<THREE.Object3D[]>([]);

  const animatingCamRef = useRef(false);
  const explodeTargetRef = useRef(explodeAmount);
  explodeTargetRef.current = explodeAmount;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const requestRenderRef = useRef<() => void>(() => {});
  const contextLostRef = useRef(false);

  const [contextLost, setContextLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const callbacksRef = useRef({
    onSelectTarget,
    onPickMeasureAtom,
    measureMode,
    record,
  });
  callbacksRef.current = { onSelectTarget, onPickMeasureAtom, measureMode, record };

  // Compute global center offset and adaptive stage scale so any protein fits cleanly
  const layoutMetrics = useMemo(() => {
    const center = computeProteinCenter(record.atoms);
    let maxR = 12;
    for (let i = 0; i < record.atoms.length; i++) {
      const a = record.atoms[i];
      const dx = a.x - center.x;
      const dy = a.y - center.y;
      const dz = a.z - center.z;
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r > maxR) maxR = r;
    }
    const worldScale = Math.min(0.26, 4.8 / Math.max(12, maxR));
    return { center, maxR, worldScale };
  }, [record]);

  // Lookup maps for O(1) residue/chain access
  const residueIndexMap = useMemo(() => {
    const map = new Map<string, { res: ProteinResidue; chain: ProteinChain; idx: number }>();
    for (const chain of record.chains) {
      for (let i = 0; i < chain.residues.length; i++) {
        map.set(chain.residues[i].key, { res: chain.residues[i], chain, idx: i });
      }
    }
    return map;
  }, [record]);

  // Subunit interface residues (< 6.0 Å Cα distance across distinct chains)
  const interfaceResidueKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!highlightInterfaces || record.chains.length < 2) return keys;
    const caList: Array<{ key: string; chainId: string; x: number; y: number; z: number }> = [];
    for (const chain of record.chains) {
      for (const res of chain.residues) {
        if (res.caAtomIndex === null) continue;
        const a = record.atoms[res.caAtomIndex];
        caList.push({ key: res.key, chainId: chain.chainId, x: a.x, y: a.y, z: a.z });
      }
    }
    const cutoffSq = 36; // 6.0 Å
    for (let i = 0; i < caList.length; i++) {
      const a = caList[i];
      for (let j = i + 1; j < caList.length; j++) {
        const b = caList[j];
        if (a.chainId === b.chainId) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        if (dx * dx + dy * dy + dz * dz <= cutoffSq) {
          keys.add(a.key);
          keys.add(b.key);
        }
      }
    }
    return keys;
  }, [highlightInterfaces, record]);

  // Initialize Three.js Studio Stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [7.8, 4.4, 9.2],
      target: [0, 0.35, 0],
      minDistance: 1.0,
      maxDistance: 34,
      onContextLost: () => {
        contextLostRef.current = true;
        setContextLost(true);
      },
      onContextRestored: () => {
        contextLostRef.current = false;
        setContextLost(false);
        requestRenderRef.current();
      },
    });

    if (!stage) {
      setWebglFailed(true);
      onViewerReady?.(false);
      return;
    }

    stageRef.current = stage;
    const { renderer, scene, camera, controls, isSoftwareGl } = stage;

    const moleculeRoot = new THREE.Group();
    moleculeRoot.position.set(0, 0.35, 0);
    scene.add(moleculeRoot);
    moleculeRootRef.current = moleculeRoot;

    const overlayGroup = new THREE.Group();
    moleculeRoot.add(overlayGroup);
    overlayGroupRef.current = overlayGroup;

    const measureGroup = new THREE.Group();
    moleculeRoot.add(measureGroup);
    measureGroupRef.current = measureGroup;

    let dirty = true;
    let raf = 0;
    let initialReadySignaled = false;
    const timers: number[] = [];

    const requestRender = () => {
      dirty = true;
      if (!raf && !document.hidden && !contextLostRef.current) {
        raf = requestAnimationFrame(renderFrame);
      }
    };
    requestRenderRef.current = requestRender;

    const renderFrame = () => {
      raf = 0;
      if (document.hidden || contextLostRef.current) return;

      // Damped camera target/position animation
      if (animatingCamRef.current) {
        camera.position.lerp(_camGoal, 0.16);
        controls.target.lerp(_targetGoal, 0.16);
        dirty = true;
        if (
          camera.position.distanceTo(_camGoal) < 0.03 &&
          controls.target.distanceTo(_targetGoal) < 0.03
        ) {
          camera.position.copy(_camGoal);
          controls.target.copy(_targetGoal);
          animatingCamRef.current = false;
        }
      }

      // Smooth damped Exploded Assembly across chain groups
      const explodeVal = explodeTargetRef.current;
      let stillExploding = false;
      chainGroupsRef.current.forEach((grp) => {
        const radial = grp.userData.explodeOffset as THREE.Vector3 | undefined;
        if (!radial) return;
        const tx = radial.x * explodeVal;
        const ty = radial.y * explodeVal;
        const tz = radial.z * explodeVal;
        const dx = tx - grp.position.x;
        const dy = ty - grp.position.y;
        const dz = tz - grp.position.z;
        if (dx * dx + dy * dy + dz * dz > 0.0025) {
          grp.position.x += dx * 0.18;
          grp.position.y += dy * 0.18;
          grp.position.z += dz * 0.18;
          stillExploding = true;
          dirty = true;
        } else if (grp.position.x !== tx || grp.position.y !== ty || grp.position.z !== tz) {
          grp.position.set(tx, ty, tz);
          dirty = true;
        }
      });

      if (autoRotateRef.current) {
        moleculeRoot.rotation.y += 0.0045;
        dirty = true;
      }

      controls.update();

      if (dirty || stillExploding || autoRotateRef.current || animatingCamRef.current) {
        dirty = false;
        renderer.render(scene, camera);
        if (!initialReadySignaled) {
          initialReadySignaled = true;
          if (isSoftwareGl) {
            scheduleAfterDraw(
              renderer,
              () => onViewerReady?.(true),
              (id) => timers.push(id)
            );
          } else {
            onViewerReady?.(true);
          }
        }
      }

      if (stillExploding || autoRotateRef.current || animatingCamRef.current) {
        raf = requestAnimationFrame(renderFrame);
      }
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    let resizeRafId = 0;
    let lastObsW = 0;
    let lastObsH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const w = Math.max(Math.round(entry.contentRect.width), 280);
      const h = Math.max(Math.round(entry.contentRect.height), 260);
      if (w === lastObsW && h === lastObsH) return;
      lastObsW = w;
      lastObsH = h;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
    });
    ro.observe(container);

    // Pointer hover + click raycasting
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHitDetails = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickTargetsRef.current, false);
      if (hits.length === 0) return null;
      const hit = hits[0];
      const obj = hit.object;
      const meta = obj.userData as {
        pickKind?: 'cartoon' | 'atom' | 'ligand_atom' | 'surface';
        chainId?: string;
        segments?: CartoonSegmentRef[];
        atomIndices?: number[];
      };

      const curRecord = callbacksRef.current.record;

      if (meta.pickKind === 'cartoon' && meta.segments && hit.face) {
        const vIdx = hit.face.a;
        const seg = meta.segments.find(
          (s) => vIdx >= s.vertexStart && vIdx < s.vertexStart + s.vertexCount
        );
        if (seg) {
          return {
            rect,
            clientX,
            clientY,
            chainId: seg.chainId,
            residueKey: seg.residueKey,
            atomIndex: undefined as number | undefined,
            ligandId: undefined as string | undefined,
          };
        }
      }

      if ((meta.pickKind === 'atom' || meta.pickKind === 'ligand_atom') && meta.atomIndices && hit.instanceId !== undefined) {
        const atomIndex = meta.atomIndices[hit.instanceId];
        const atom = curRecord.atoms[atomIndex];
        if (atom) {
          const lig = atom.isHet
            ? curRecord.ligands.find((l) => l.atomIndices.includes(atom.atomIndex))
            : undefined;
          return {
            rect,
            clientX,
            clientY,
            chainId: atom.chainId,
            residueKey: atom.residueKey,
            atomIndex: atom.atomIndex,
            ligandId: lig?.id,
          };
        }
      }

      if (meta.pickKind === 'surface' && meta.chainId) {
        return {
          rect,
          clientX,
          clientY,
          chainId: meta.chainId,
          residueKey: undefined,
          atomIndex: undefined,
          ligandId: undefined,
        };
      }

      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const info = getHitDetails(e.clientX, e.clientY);
      if (!info) {
        setHoverTip(null);
        renderer.domElement.style.cursor = callbacksRef.current.measureMode ? 'crosshair' : 'grab';
        return;
      }
      renderer.domElement.style.cursor = callbacksRef.current.measureMode ? 'crosshair' : 'pointer';
      const curRecord = callbacksRef.current.record;
      const chain = curRecord.chains.find((c) => c.chainId === info.chainId);
      const res = chain?.residues.find((r) => r.key === info.residueKey);
      const atom = info.atomIndex !== undefined ? curRecord.atoms[info.atomIndex] : undefined;

      if (atom && atom.isHet) {
        setHoverTip({
          x: info.clientX - info.rect.left,
          y: info.clientY - info.rect.top,
          w: info.rect.width,
          h: info.rect.height,
          title: `${atom.resName3} ${atom.authSeqId} · ${atom.atomName}`,
          subtitle: `Chain ${atom.chainId} · Hetero / Ligand`,
          metric: atom.pLDDT !== null ? `pLDDT ${atom.pLDDT}` : atom.bFactor !== null ? `B ${atom.bFactor.toFixed(1)} Å²` : atom.element,
        });
      } else if (res) {
        const secLabel = res.secondaryStructure.toUpperCase();
        const metric =
          res.pLDDT !== null
            ? `pLDDT ${res.pLDDT.toFixed(1)}`
            : res.bFactorMean !== null
              ? `B-factor ${res.bFactorMean.toFixed(1)} Å²`
              : `${res.chemicalClass}`;
        setHoverTip({
          x: info.clientX - info.rect.left,
          y: info.clientY - info.rect.top,
          w: info.rect.width,
          h: info.rect.height,
          title: `${res.code3} ${res.authSeqId} (${res.code1}) · Chain ${res.chainId}`,
          subtitle: atom ? `Atom ${atom.atomName} (${atom.element}) · ${secLabel}` : `${secLabel} · ${res.chemicalClass}`,
          metric,
        });
      } else if (chain) {
        setHoverTip({
          x: info.clientX - info.rect.left,
          y: info.clientY - info.rect.top,
          w: info.rect.width,
          h: info.rect.height,
          title: `Chain ${chain.chainId} (${chain.polymerType})`,
          subtitle: chain.moleculeName,
          metric: `${chain.sequenceLength} residues`,
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 5) return;
      const info = getHitDetails(e.clientX, e.clientY);
      if (!info) return;

      const {
        record: curRecord,
        measureMode: isMeasuring,
        onPickMeasureAtom: pickMeasure,
        onSelectTarget: selectTarget,
      } = callbacksRef.current;

      if (isMeasuring) {
        let atom: ProteinAtom | undefined;
        if (info.atomIndex !== undefined) {
          atom = curRecord.atoms[info.atomIndex];
        } else if (info.residueKey) {
          const chain = curRecord.chains.find((c) => c.chainId === info.chainId);
          const res = chain?.residues.find((r) => r.key === info.residueKey);
          if (res && res.caAtomIndex !== null) {
            atom = curRecord.atoms[res.caAtomIndex];
          }
        }
        if (atom) {
          pickMeasure({
            atomIndex: atom.atomIndex,
            atomName: atom.atomName,
            element: atom.element,
            chainId: atom.chainId,
            resName3: atom.resName3,
            authSeqId: atom.authSeqId,
            x: atom.x,
            y: atom.y,
            z: atom.z,
          });
        }
        return;
      }

      if (info.ligandId) {
        const lig = curRecord.ligands.find((l) => l.id === info.ligandId);
        selectTarget({
          kind: 'ligand',
          chainId: info.chainId,
          ligandId: info.ligandId,
          label: lig ? `${lig.compId} (${lig.chainId}:${lig.authSeqId})` : 'Ligand',
        });
        return;
      }

      if (info.atomIndex !== undefined) {
        const atom = curRecord.atoms[info.atomIndex];
        if (atom) {
          selectTarget({
            kind: 'atom',
            chainId: atom.chainId,
            residueKey: atom.residueKey,
            atomIndex: atom.atomIndex,
            label: `${atom.resName3} ${atom.authSeqId} · ${atom.atomName}`,
          });
          return;
        }
      }

      if (info.residueKey) {
        const chain = curRecord.chains.find((c) => c.chainId === info.chainId);
        const res = chain?.residues.find((r) => r.key === info.residueKey);
        selectTarget({
          kind: 'residue',
          chainId: info.chainId,
          domainId: res?.domainId ?? undefined,
          secondaryRegionId: res?.secondaryRegionId ?? undefined,
          residueKey: info.residueKey,
          label: res ? `${res.code3} ${res.authSeqId} (Chain ${res.chainId})` : info.residueKey,
        });
        return;
      }

      if (info.chainId) {
        selectTarget({
          kind: 'chain',
          chainId: info.chainId,
          label: `Chain ${info.chainId}`,
        });
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    requestRender();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      timers.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      stage.dispose();
      stageRef.current = null;
      moleculeRootRef.current = null;
      chainGroupsRef.current.clear();
    };
  }, [onViewerReady]);

  // Trigger render loop whenever autoRotate or explodeAmount changes
  useEffect(() => {
    requestRenderRef.current();
  }, [autoRotate, explodeAmount]);

  // Rebuild Molecular Geometry when record / representation / colorScheme / visibility filters change
  useEffect(() => {
    const stage = stageRef.current;
    const root = moleculeRootRef.current;
    const overlayGroup = overlayGroupRef.current;
    const measureGroup = measureGroupRef.current;
    if (!stage || !root) return;

    root.scale.setScalar(layoutMetrics.worldScale);

    // Dispose old chain groups cleanly (leave overlayGroup and measureGroup attached)
    chainGroupsRef.current.forEach((grp) => {
      root.remove(grp);
      disposeObjectTree(grp);
    });
    chainGroupsRef.current.clear();
    pickTargetsRef.current = [];

    const { center, maxR } = layoutMetrics;
    const isSoft = stage.isSoftwareGl;
    const chainCount = record.chains.length;

    const unitSphereGeo = new THREE.SphereGeometry(1, isSoft ? 8 : 12, isSoft ? 6 : 10);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, isSoft ? 6 : 8);

    const cartoonMat = createBioPbrMaterial('protein_enzyme', {
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.14,
      isSoftwareGl: isSoft,
    });

    const atomMat = createBioPbrMaterial('protein_enzyme', {
      color: '#ffffff',
      roughness: 0.28,
      metalness: 0.12,
      isSoftwareGl: isSoft,
    });

    const bondMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      roughness: 0.42,
      metalness: 0.22,
    });

    const ligandMat = createBioPbrMaterial('structural_metal', {
      color: '#ffffff',
      roughness: 0.24,
      metalness: 0.3,
      isSoftwareGl: isSoft,
    });

    const disulfideMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#CA8A04',
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.35,
    });

    // Helper to resolve residue visibility + hydrophobic emphasis
    const buildResidueColor = (res: ProteinResidue, chain: ProteinChain, idx: number): THREE.Color => {
      const hex = resolveResidueColorHex(res, chain, idx, record, colorScheme);
      const col = new THREE.Color(hex);
      if (highlightHydrophobic && chain.polymerType === 'polypeptide') {
        if (res.chemicalClass === 'hydrophobic') {
          col.set('#F59E0B');
        } else {
          col.lerp(new THREE.Color('#1E293B'), 0.65);
        }
      }
      return col;
    };

    for (const chain of record.chains) {
      const chainGroup = new THREE.Group();

      // Compute chain centroid in Ångström relative to protein center for Exploded Assembly
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const res of chain.residues) {
        for (const ai of res.atomIndices) {
          const a = record.atoms[ai];
          sx += a.x - center.x;
          sy += a.y - center.y;
          sz += a.z - center.z;
          cnt++;
        }
      }
      const radialOffset = new THREE.Vector3();
      if (cnt > 0 && chainCount > 1) {
        radialOffset.set(sx / cnt, sy / cnt, sz / cnt);
        if (radialOffset.lengthSq() < 1) {
          radialOffset.set(1, 0, 0);
        } else {
          radialOffset.normalize().multiplyScalar(Math.max(12, maxR * 0.68));
        }
      }
      chainGroup.userData.explodeOffset = radialOffset;
      chainGroup.position.copy(radialOffset).multiplyScalar(explodeTargetRef.current);

      const hiddenResKeys = new Set<string>();
      const visibleResidues: Array<{ res: ProteinResidue; idx: number }> = [];
      for (let i = 0; i < chain.residues.length; i++) {
        const res = chain.residues[i];
        if (!isResidueVisible(res, chain, hiddenNodeIds, isolatedNodeId)) {
          hiddenResKeys.add(res.key);
        } else {
          visibleResidues.push({ res, idx: i });
        }
      }

      if (visibleResidues.length > 0) {
        if (representation === 'cartoon') {
          if (chain.polymerType === 'polypeptide') {
            const { geometry, segments } = buildChainCartoonGeometry(
              chain,
              record.atoms,
              center,
              record,
              colorScheme,
              hiddenResKeys
            );
            // Apply highlightHydrophobic tint if enabled
            if (highlightHydrophobic && geometry.getAttribute('color')) {
              const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
              for (const seg of segments) {
                const hit = residueIndexMap.get(seg.residueKey);
                if (!hit) continue;
                const c = buildResidueColor(hit.res, hit.chain, hit.idx);
                for (let v = seg.vertexStart; v < seg.vertexStart + seg.vertexCount; v++) {
                  colorAttr.setXYZ(v, c.r, c.g, c.b);
                }
              }
              colorAttr.needsUpdate = true;
            }
            const mesh = new THREE.Mesh(geometry, cartoonMat.clone());
            mesh.castShadow = !isSoft;
            mesh.receiveShadow = !isSoft;
            mesh.userData = {
              pickKind: 'cartoon',
              chainId: chain.chainId,
              segments,
            };
            chainGroup.add(mesh);
            pickTargetsRef.current.push(mesh);
          } else {
            // Co-complexed DNA / RNA backbone tube + sugar/base spheres
            const dnaPts: THREE.Vector3[] = [];
            const dnaAtomIndices: number[] = [];
            for (const { res } of visibleResidues) {
              const pAtomIdx = res.atomIndices.find((ai) => record.atoms[ai].atomName === 'P') ?? res.atomIndices[0];
              if (pAtomIdx !== undefined) {
                const a = record.atoms[pAtomIdx];
                dnaPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
                dnaAtomIndices.push(pAtomIdx);
              }
            }
            if (dnaPts.length >= 2) {
              const curve = new THREE.CatmullRomCurve3(dnaPts, false, 'catmullrom', 0.4);
              const tubeGeo = new THREE.TubeGeometry(curve, Math.min(260, dnaPts.length * 2), 0.72, 7, false);
              const tubeMat = createBioPbrMaterial('nucleic_acid', {
                color: colorScheme === 'chain' ? chain.color : '#38BDF8',
                roughness: 0.32,
                metalness: 0.2,
                isSoftwareGl: isSoft,
              });
              const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
              tubeMesh.userData = { pickKind: 'surface', chainId: chain.chainId };
              chainGroup.add(tubeMesh);
              pickTargetsRef.current.push(tubeMesh);
            }
          }
        } else if (representation === 'backbone') {
          const bbAtomIndices: number[] = [];
          const bbPairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
          let prevChainAnchor: THREE.Vector3 | null = null;
          let prevSeq = -9999;

          for (const { res } of visibleResidues) {
            const orderedPts: THREE.Vector3[] = [];
            const preferNames =
              chain.polymerType === 'polypeptide' ? ['N', 'CA', 'C'] : ['P', "O5'", "C5'", "C4'", "C3'", "O3'"];
            for (const nm of preferNames) {
              const ai = res.atomIndices.find((idx) => record.atoms[idx].atomName === nm);
              if (ai !== undefined) {
                bbAtomIndices.push(ai);
                const a = record.atoms[ai];
                orderedPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
              }
            }
            if (prevChainAnchor && orderedPts.length > 0 && Math.abs(res.seqId - prevSeq) <= 2) {
              if (prevChainAnchor.distanceTo(orderedPts[0]) < 4.5) {
                bbPairs.push([prevChainAnchor.clone(), orderedPts[0].clone()]);
              }
            }
            for (let k = 0; k < orderedPts.length - 1; k++) {
              bbPairs.push([orderedPts[k], orderedPts[k + 1]]);
            }
            if (orderedPts.length > 0) {
              prevChainAnchor = orderedPts[orderedPts.length - 1];
              prevSeq = res.seqId;
            }
          }

          if (bbAtomIndices.length > 0) {
            const inst = new THREE.InstancedMesh(unitSphereGeo, atomMat.clone(), bbAtomIndices.length);
            for (let i = 0; i < bbAtomIndices.length; i++) {
              const a = record.atoms[bbAtomIndices[i]];
              const r = getAtomRenderRadius(a, 'backbone');
              _mat4.makeScale(r, r, r);
              _mat4.setPosition(a.x - center.x, a.y - center.y, a.z - center.z);
              inst.setMatrixAt(i, _mat4);
              const hit = residueIndexMap.get(a.residueKey);
              const col = hit ? buildResidueColor(hit.res, hit.chain, hit.idx) : new THREE.Color(chain.color);
              inst.setColorAt(i, col);
            }
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            inst.userData = { pickKind: 'atom', chainId: chain.chainId, atomIndices: bbAtomIndices };
            chainGroup.add(inst);
            pickTargetsRef.current.push(inst);
          }

          if (bbPairs.length > 0) {
            const cylInst = new THREE.InstancedMesh(unitCylGeo, bondMat.clone(), bbPairs.length);
            for (let i = 0; i < bbPairs.length; i++) {
              cylInst.setMatrixAt(i, buildCylinderTransform(bbPairs[i][0], bbPairs[i][1], 0.22));
            }
            cylInst.instanceMatrix.needsUpdate = true;
            chainGroup.add(cylInst);
          }
        } else if (representation === 'ball_and_stick' || representation === 'space_filling') {
          const visAtomIndices: number[] = [];
          const visAtomSet = new Set<number>();
          for (const { res } of visibleResidues) {
            for (const ai of res.atomIndices) {
              const a = record.atoms[ai];
              if (a.element === 'H' && record.atoms.length > 3500) continue;
              visAtomIndices.push(ai);
              visAtomSet.add(ai);
            }
          }

          if (visAtomIndices.length > 0) {
            const inst = new THREE.InstancedMesh(unitSphereGeo, atomMat.clone(), visAtomIndices.length);
            for (let i = 0; i < visAtomIndices.length; i++) {
              const a = record.atoms[visAtomIndices[i]];
              const r = getAtomRenderRadius(
                a,
                representation === 'space_filling' ? 'space_filling' : 'ball_and_stick'
              );
              _mat4.makeScale(r, r, r);
              _mat4.setPosition(a.x - center.x, a.y - center.y, a.z - center.z);
              inst.setMatrixAt(i, _mat4);
              const col = highlightHydrophobic
                ? (() => {
                    const hit = residueIndexMap.get(a.residueKey);
                    return hit ? buildResidueColor(hit.res, hit.chain, hit.idx) : new THREE.Color('#94A3B8');
                  })()
                : resolveAtomColor(
                    a,
                    residueIndexMap,
                    record,
                    colorScheme,
                    representation === 'ball_and_stick'
                  );
              inst.setColorAt(i, col);
            }
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            inst.userData = { pickKind: 'atom', chainId: chain.chainId, atomIndices: visAtomIndices };
            chainGroup.add(inst);
            pickTargetsRef.current.push(inst);
          }

          if (representation === 'ball_and_stick') {
            const chainBonds: Array<{ a: ProteinAtom; b: ProteinAtom }> = [];
            for (const bond of record.bonds) {
              if (!visAtomSet.has(bond.a) || !visAtomSet.has(bond.b)) continue;
              chainBonds.push({ a: record.atoms[bond.a], b: record.atoms[bond.b] });
            }
            if (chainBonds.length > 0) {
              const cylInst = new THREE.InstancedMesh(unitCylGeo, bondMat.clone(), chainBonds.length);
              for (let i = 0; i < chainBonds.length; i++) {
                const { a, b } = chainBonds[i];
                _vA.set(a.x - center.x, a.y - center.y, a.z - center.z);
                _vB.set(b.x - center.x, b.y - center.y, b.z - center.z);
                cylInst.setMatrixAt(i, buildCylinderTransform(_vA, _vB, 0.13));
              }
              cylInst.instanceMatrix.needsUpdate = true;
              chainGroup.add(cylInst);
            }
          }
        } else if (representation === 'surface') {
          const chainAtoms: ProteinAtom[] = [];
          const atomColors: THREE.Color[] = [];
          for (const { res, idx } of visibleResidues) {
            const resCol = buildResidueColor(res, chain, idx);
            for (const ai of res.atomIndices) {
              const a = record.atoms[ai];
              if (a.element === 'H') continue;
              chainAtoms.push(a);
              atomColors.push(resCol);
            }
          }
          if (chainAtoms.length > 0) {
            const surfGeo = buildMolecularSurfaceGeometry(
              chainAtoms,
              center,
              atomColors,
              undefined,
              chainAtoms.length > 2500 ? 28 : 34
            );
            const surfMat = createBioPbrMaterial('capsule_gel', {
              vertexColors: true,
              roughness: 0.34,
              metalness: 0.08,
              clearcoat: 0.25,
              side: THREE.DoubleSide,
              isSoftwareGl: isSoft,
            });
            const surfMesh = new THREE.Mesh(surfGeo, surfMat);
            surfMesh.castShadow = !isSoft;
            surfMesh.receiveShadow = !isSoft;
            surfMesh.userData = { pickKind: 'surface', chainId: chain.chainId };
            chainGroup.add(surfMesh);
            pickTargetsRef.current.push(surfMesh);
          }
        }
      }

      // Render Ligands & Cofactors belonging to this chain (e.g. HEME in 1MBN/2HHB, ZN in 3I40)
      if (showLigands) {
        const chainLigands = record.ligands.filter(
          (l) =>
            l.chainId === chain.chainId &&
            !hiddenNodeIds.has(`chain:${chain.chainId}`) &&
            !hiddenNodeIds.has(`ligand:${l.id}`) &&
            (!isolatedNodeId ||
              isolatedNodeId === `chain:${chain.chainId}` ||
              isolatedNodeId === `ligand:${l.id}`)
        );
        const ligAtomIndices: number[] = [];
        const ligAtomSet = new Set<number>();
        for (const lig of chainLigands) {
          for (const ai of lig.atomIndices) {
            ligAtomIndices.push(ai);
            ligAtomSet.add(ai);
          }
        }
        if (ligAtomIndices.length > 0) {
          const ligInst = new THREE.InstancedMesh(unitSphereGeo, ligandMat.clone(), ligAtomIndices.length);
          for (let i = 0; i < ligAtomIndices.length; i++) {
            const a = record.atoms[ligAtomIndices[i]];
            const r = getAtomRenderRadius(a, 'ball_and_stick') * 1.18;
            _mat4.makeScale(r, r, r);
            _mat4.setPosition(a.x - center.x, a.y - center.y, a.z - center.z);
            ligInst.setMatrixAt(i, _mat4);
            ligInst.setColorAt(i, new THREE.Color(CPK_ELEMENT_COLORS[a.element] ?? '#F59E0B'));
          }
          ligInst.instanceMatrix.needsUpdate = true;
          if (ligInst.instanceColor) ligInst.instanceColor.needsUpdate = true;
          ligInst.userData = {
            pickKind: 'ligand_atom',
            chainId: chain.chainId,
            atomIndices: ligAtomIndices,
          };
          chainGroup.add(ligInst);
          pickTargetsRef.current.push(ligInst);

          // Covalent bonds inside ligand
          const ligBondMat = new THREE.MeshStandardMaterial({
            color: '#F59E0B',
            roughness: 0.3,
            metalness: 0.25,
          });
          const ligPairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
          for (const b of record.bonds) {
            if (ligAtomSet.has(b.a) && ligAtomSet.has(b.b)) {
              const aa = record.atoms[b.a];
              const bb = record.atoms[b.b];
              ligPairs.push([
                new THREE.Vector3(aa.x - center.x, aa.y - center.y, aa.z - center.z),
                new THREE.Vector3(bb.x - center.x, bb.y - center.y, bb.z - center.z),
              ]);
            }
          }
          if (ligPairs.length > 0) {
            const ligCyl = new THREE.InstancedMesh(unitCylGeo, ligBondMat, ligPairs.length);
            for (let i = 0; i < ligPairs.length; i++) {
              ligCyl.setMatrixAt(i, buildCylinderTransform(ligPairs[i][0], ligPairs[i][1], 0.16));
            }
            ligCyl.instanceMatrix.needsUpdate = true;
            chainGroup.add(ligCyl);
          }
        }
      }

      // Render intra-chain Disulfide Bonds (SSBOND) inside chainGroup so they move with the chain
      if (showDisulfides) {
        const intraBonds = record.disulfideBonds.filter(
          (d) =>
            d.kind === 'intra_chain' &&
            d.chainA === chain.chainId &&
            !hiddenNodeIds.has(`chain:${chain.chainId}`)
        );
        if (intraBonds.length > 0) {
          const ssInst = new THREE.InstancedMesh(unitCylGeo, disulfideMat.clone(), intraBonds.length);
          const sgInst = new THREE.InstancedMesh(unitSphereGeo, disulfideMat.clone(), intraBonds.length * 2);
          for (let i = 0; i < intraBonds.length; i++) {
            const d = intraBonds[i];
            const a = record.atoms[d.atomIndexA];
            const b = record.atoms[d.atomIndexB];
            if (!a || !b) continue;
            _vA.set(a.x - center.x, a.y - center.y, a.z - center.z);
            _vB.set(b.x - center.x, b.y - center.y, b.z - center.z);
            ssInst.setMatrixAt(i, buildCylinderTransform(_vA, _vB, 0.25));
            _mat4.makeScale(0.46, 0.46, 0.46).setPosition(_vA);
            sgInst.setMatrixAt(i * 2, _mat4);
            _mat4.makeScale(0.46, 0.46, 0.46).setPosition(_vB);
            sgInst.setMatrixAt(i * 2 + 1, _mat4);
          }
          ssInst.instanceMatrix.needsUpdate = true;
          sgInst.instanceMatrix.needsUpdate = true;
          chainGroup.add(ssInst, sgInst);
        }
      }

      root.add(chainGroup);
      chainGroupsRef.current.set(chain.chainId, chainGroup);
    }

    // Inter-chain Disulfide Bonds (e.g. Insulin 3I40 A7–B7, A20–B19) in root overlayGroup
    if (overlayGroup) {
      disposeObjectTree(overlayGroup);
      overlayGroup.clear();
      if (showDisulfides) {
        const interBonds = record.disulfideBonds.filter(
          (d) =>
            d.kind === 'inter_chain' &&
            !hiddenNodeIds.has(`chain:${d.chainA}`) &&
            !hiddenNodeIds.has(`chain:${d.chainB}`)
        );
        if (interBonds.length > 0) {
          const ssInst = new THREE.InstancedMesh(unitCylGeo, disulfideMat.clone(), interBonds.length);
          const sgInst = new THREE.InstancedMesh(unitSphereGeo, disulfideMat.clone(), interBonds.length * 2);
          for (let i = 0; i < interBonds.length; i++) {
            const d = interBonds[i];
            const a = record.atoms[d.atomIndexA];
            const b = record.atoms[d.atomIndexB];
            if (!a || !b) continue;
            _vA.set(a.x - center.x, a.y - center.y, a.z - center.z);
            _vB.set(b.x - center.x, b.y - center.y, b.z - center.z);
            ssInst.setMatrixAt(i, buildCylinderTransform(_vA, _vB, 0.28));
            _mat4.makeScale(0.48, 0.48, 0.48).setPosition(_vA);
            sgInst.setMatrixAt(i * 2, _mat4);
            _mat4.makeScale(0.48, 0.48, 0.48).setPosition(_vB);
            sgInst.setMatrixAt(i * 2 + 1, _mat4);
          }
          ssInst.instanceMatrix.needsUpdate = true;
          sgInst.instanceMatrix.needsUpdate = true;
          overlayGroup.add(ssInst, sgInst);
        }
      }
    }

    // Ensure measureGroup stays on top in draw order
    if (measureGroup) {
      root.remove(measureGroup);
      root.add(measureGroup);
    }

    unitSphereGeo.dispose();
    unitCylGeo.dispose();
    cartoonMat.dispose();
    atomMat.dispose();
    bondMat.dispose();
    ligandMat.dispose();
    disulfideMat.dispose();

    requestRenderRef.current();
  }, [
    record,
    representation,
    colorScheme,
    hiddenNodeIds,
    isolatedNodeId,
    showDisulfides,
    showLigands,
    highlightHydrophobic,
    layoutMetrics,
    residueIndexMap,
  ]);

  // Selection Halo + Interface Residue Markers (overlayGroup, zero geometry rebuild!)
  useEffect(() => {
    const overlayGroup = overlayGroupRef.current;
    if (!overlayGroup) return;

    // Remove previous selection/interface markers while preserving inter-chain disulfides
    const toRemove: THREE.Object3D[] = [];
    overlayGroup.children.forEach((child) => {
      if (child.userData.isSelectionOverlay) toRemove.push(child);
    });
    toRemove.forEach((c) => {
      overlayGroup.remove(c);
      disposeObjectTree(c);
    });

    const { center } = layoutMetrics;
    const sphereGeo = new THREE.SphereGeometry(1, 12, 10);

    // Highlight selected residues/atom/ligand
    const highlightPts: THREE.Vector3[] = [];
    let markerRadius = 1.05;
    if (selection) {
      if (selection.kind === 'atom' && selection.atomIndex !== undefined) {
        const a = record.atoms[selection.atomIndex];
        if (a) {
          highlightPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
          markerRadius = 0.72;
        }
      } else if (selection.kind === 'ligand' && selection.ligandId) {
        const lig = record.ligands.find((l) => l.id === selection.ligandId);
        if (lig) {
          markerRadius = 0.78;
          for (const ai of lig.atomIndices) {
            const a = record.atoms[ai];
            highlightPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
          }
        }
      } else {
        for (const chain of record.chains) {
          for (const res of chain.residues) {
            if (isSelectionMatch(res, chain, selection) && res.caAtomIndex !== null) {
              const a = record.atoms[res.caAtomIndex];
              highlightPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
            }
          }
        }
        markerRadius = selection.kind === 'residue' ? 1.25 : 0.85;
      }
    }

    if (highlightPts.length > 0 && highlightPts.length <= 260) {
      const selMat = new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const inst = new THREE.InstancedMesh(sphereGeo, selMat, highlightPts.length);
      inst.userData.isSelectionOverlay = true;
      for (let i = 0; i < highlightPts.length; i++) {
        _mat4.makeScale(markerRadius, markerRadius, markerRadius);
        _mat4.setPosition(highlightPts[i]);
        inst.setMatrixAt(i, _mat4);
      }
      inst.instanceMatrix.needsUpdate = true;
      overlayGroup.add(inst);
    }

    // Subunit interface highlight markers (<6 Å across chains)
    if (interfaceResidueKeys.size > 0) {
      const intPts: THREE.Vector3[] = [];
      for (const key of interfaceResidueKeys) {
        const hit = residueIndexMap.get(key);
        if (hit && hit.res.caAtomIndex !== null) {
          const a = record.atoms[hit.res.caAtomIndex];
          intPts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
        }
      }
      if (intPts.length > 0) {
        const intMat = new THREE.MeshBasicMaterial({
          color: '#34D399',
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });
        const inst = new THREE.InstancedMesh(sphereGeo, intMat, intPts.length);
        inst.userData.isSelectionOverlay = true;
        for (let i = 0; i < intPts.length; i++) {
          _mat4.makeScale(0.95, 0.95, 0.95).setPosition(intPts[i]);
          inst.setMatrixAt(i, _mat4);
        }
        inst.instanceMatrix.needsUpdate = true;
        overlayGroup.add(inst);
      }
    }

    // Part 2 Multi-Region Highlight Overlays (Active Sites, PTMs, Mutations, Contact Pockets)
    if (highlightOverlays && highlightOverlays.length > 0) {
      for (const layer of highlightOverlays) {
        const pts: THREE.Vector3[] = [];
        for (const rk of layer.residueKeys) {
          const hit = residueIndexMap.get(rk);
          if (hit && hit.res.caAtomIndex !== null) {
            const a = record.atoms[hit.res.caAtomIndex];
            pts.push(new THREE.Vector3(a.x - center.x, a.y - center.y, a.z - center.z));
          }
        }
        if (pts.length > 0) {
          const mat = new THREE.MeshBasicMaterial({
            color: layer.color,
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
          });
          const r = layer.radius ?? 1.25;
          const inst = new THREE.InstancedMesh(sphereGeo, mat, pts.length);
          inst.userData.isSelectionOverlay = true;
          for (let i = 0; i < pts.length; i++) {
            _mat4.makeScale(r, r, r).setPosition(pts[i]);
            inst.setMatrixAt(i, _mat4);
          }
          inst.instanceMatrix.needsUpdate = true;
          overlayGroup.add(inst);
        }
      }
    }

    sphereGeo.dispose();
    requestRenderRef.current();
  }, [selection, interfaceResidueKeys, highlightOverlays, record, layoutMetrics, residueIndexMap]);

  // Distance Measurement 3D Probe Rendering
  useEffect(() => {
    const grp = measureGroupRef.current;
    if (!grp) return;
    disposeObjectTree(grp);
    grp.clear();

    if (measuredPair.length === 0) {
      requestRenderRef.current();
      return;
    }

    const { center } = layoutMetrics;
    const probeMat = new THREE.MeshBasicMaterial({ color: '#22D3EE' });
    const sphereGeo = new THREE.SphereGeometry(0.62, 12, 10);

    for (const pt of measuredPair) {
      const m = new THREE.Mesh(sphereGeo, probeMat);
      m.position.set(pt.x - center.x, pt.y - center.y, pt.z - center.z);
      grp.add(m);
    }

    if (measuredPair.length === 2) {
      const a = measuredPair[0];
      const b = measuredPair[1];
      _vA.set(a.x - center.x, a.y - center.y, a.z - center.z);
      _vB.set(b.x - center.x, b.y - center.y, b.z - center.z);
      const cylGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 8);
      const cyl = new THREE.Mesh(cylGeo, probeMat);
      cyl.applyMatrix4(buildCylinderTransform(_vA, _vB, 1));
      grp.add(cyl);
    }

    requestRenderRef.current();
  }, [measuredPair, layoutMetrics]);

  // Camera Preset & Focus Selected Framing
  useEffect(() => {
    if (!cameraReq || !stageRef.current || !moleculeRootRef.current) return;
    const { camera } = stageRef.current;
    const root = moleculeRootRef.current;

    if (cameraReq.preset === 'focus_selected' && selection) {
      const { center, worldScale } = layoutMetrics;
      const box = new THREE.Box3();
      const tmp = new THREE.Vector3();
      const addAtom = (ai: number) => {
        const a = record.atoms[ai];
        if (!a) return;
        tmp
          .set((a.x - center.x) * worldScale, (a.y - center.y) * worldScale + 0.35, (a.z - center.z) * worldScale);
        box.expandByPoint(tmp);
      };

      if (selection.kind === 'atom' && selection.atomIndex !== undefined) {
        addAtom(selection.atomIndex);
      } else if (selection.kind === 'ligand' && selection.ligandId) {
        const lig = record.ligands.find((l) => l.id === selection.ligandId);
        lig?.atomIndices.forEach(addAtom);
      } else {
        for (const chain of record.chains) {
          for (const res of chain.residues) {
            if (isSelectionMatch(res, chain, selection)) {
              if (res.caAtomIndex !== null) addAtom(res.caAtomIndex);
              else res.atomIndices.slice(0, 4).forEach(addAtom);
            }
          }
        }
      }

      if (!box.isEmpty()) {
        const c = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const r = Math.max(0.65, size.length() * 0.5);
        const dist = Math.max(2.4, r * 2.7);
        _targetGoal.copy(c);
        _camGoal.copy(c).add(new THREE.Vector3(0.55, 0.36, 0.75).normalize().multiplyScalar(dist));
        animatingCamRef.current = true;
        requestRenderRef.current();
        return;
      }
    }

    const framing = computeObjectFocusFraming(root, camera, 2.35);
    _targetGoal.copy(framing.target);

    if (cameraReq.preset === 'front') {
      const d = framing.camPos.distanceTo(framing.target);
      _camGoal.copy(framing.target).add(new THREE.Vector3(0, 0.2, d));
    } else if (cameraReq.preset === 'top') {
      const d = framing.camPos.distanceTo(framing.target);
      _camGoal.copy(framing.target).add(new THREE.Vector3(0, d, 0.01));
    } else if (cameraReq.preset === 'side') {
      const d = framing.camPos.distanceTo(framing.target);
      _camGoal.copy(framing.target).add(new THREE.Vector3(d, 0.25, 0));
    } else {
      _camGoal.copy(framing.camPos);
    }
    animatingCamRef.current = true;
    requestRenderRef.current();
  }, [cameraReq, selection, record, layoutMetrics]);

  // Reframe automatically whenever a different protein is loaded
  useEffect(() => {
    if (!stageRef.current || !moleculeRootRef.current) return;
    const framing = computeObjectFocusFraming(moleculeRootRef.current, stageRef.current.camera, 2.35);
    stageRef.current.controls.target.copy(framing.target);
    stageRef.current.camera.position.copy(framing.camPos);
    stageRef.current.controls.update();
    requestRenderRef.current();
  }, [record.proteinId]);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-amber-500/35 bg-[#040814] p-6 text-center text-xs text-slate-300">
        <div className="font-semibold text-amber-200">
          {isEn ? 'WebGL 3D Viewport Unavailable' : 'Không thể khởi tạo WebGL 3D'}
        </div>
        <p className="mt-1 max-w-md text-slate-400">
          {isEn
            ? 'Your browser environment does not currently allow a WebGL2 context. Sequence, structural hierarchy, and scientific inspector remain active.'
            : 'Trình duyệt hiện tại không hỗ trợ WebGL2. Trình xem trình tự, cây cấu trúc và bảng thông số khoa học vẫn hoạt động đầy đủ.'}
        </p>
      </div>
    );
  }

  const tipLeft = hoverTip ? Math.min(Math.max(8, hoverTip.x + 12), Math.max(8, hoverTip.w - 220)) : 0;
  const tipTop = hoverTip ? Math.min(Math.max(8, hoverTip.y - 12), Math.max(8, hoverTip.h - 76)) : 0;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#040814]/90 text-xs text-amber-200">
          {isEn ? 'Restoring WebGL molecular context...' : 'Đang khôi phục ngữ cảnh 3D phân tử...'}
        </div>
      )}

      {hoverTip && (
        <div
          className="pointer-events-none absolute z-20 w-[210px] rounded-lg border border-emerald-500/45 bg-[#040814] px-2.5 py-1.5 text-[11px] shadow-lg"
          style={{ left: tipLeft, top: tipTop }}
        >
          <div className="font-mono font-semibold text-emerald-200 truncate">{hoverTip.title}</div>
          <div className="mt-0.5 text-[10px] text-slate-300 truncate">{hoverTip.subtitle}</div>
          <div className="mt-0.5 font-mono text-[10px] text-cyan-300">{hoverTip.metric}</div>
        </div>
      )}

      {measureMode && (
        <div className="pointer-events-none absolute top-3 right-3 rounded-lg border border-cyan-500/45 bg-[#040814]/95 px-2.5 py-1.5 font-mono text-[10.5px] text-cyan-200">
          {measuredPair.length === 0
            ? isEn
              ? 'Distance Probe: Click Atom 1'
              : 'Đo khoảng cách: Nhấn chọn Nguyên tử 1'
            : measuredPair.length === 1
              ? isEn
                ? `Anchor: ${measuredPair[0].resName3} ${measuredPair[0].authSeqId} (${measuredPair[0].atomName}) — Click Atom 2`
                : `Điểm 1: ${measuredPair[0].resName3} ${measuredPair[0].authSeqId} (${measuredPair[0].atomName}) — Chọn Nguyên tử 2`
              : (() => {
                  const a = measuredPair[0];
                  const b = measuredPair[1];
                  const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
                  return `${a.resName3}${a.authSeqId}:${a.atomName} ↔ ${b.resName3}${b.authSeqId}:${b.atomName} = ${dist.toFixed(2)} Å`;
                })()}
        </div>
      )}
    </div>
  );
}
