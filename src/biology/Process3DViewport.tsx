import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useI18n } from '../i18n/translations';
import { computeReplicationGenerations } from './bioEngine';
import { PROCESS_PART_META } from './processMeta';
import { createProteinSurfaceBumpMap } from './bioProceduralTextures';
import {
  createBioPbrMaterial,
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import type { ComputedGeneState, ReplicationModel } from './types';

export type ProcessSceneMode =
  | 'replication_fork'
  | 'replication_models'
  | 'transcription'
  | 'translation';

interface Process3DViewportProps {
  mode: ProcessSceneMode;
  geneState: ComputedGeneState;
  progress: number; // 0..1
  replicationModel: ReplicationModel;
  replicationGeneration: number; // 0..3
  activeCodonIndex: number | null;
  onSelectCodonIndex?: (idx: number) => void;
}

interface ProcessHoverState {
  partId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const AA_CLASS_COLORS: Record<string, string> = {
  hydrophobic: '#F59E0B',
  polar: '#22D3EE',
  positive: '#38BDF8',
  negative: '#FB7185',
  special: '#A78BFA',
  stop: '#EF4444',
};

export function Process3DViewport({
  mode,
  geneState,
  progress,
  replicationModel,
  replicationGeneration,
  activeCodonIndex,
}: Process3DViewportProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoverState, setHoverState] = useState<ProcessHoverState | null>(null);

  const liveRef = useRef({
    mode,
    geneState,
    progress,
    replicationModel,
    replicationGeneration,
    activeCodonIndex,
  });
  liveRef.current = {
    mode,
    geneState,
    progress,
    replicationModel,
    replicationGeneration,
    activeCodonIndex,
  };

  const ctrlRef = useRef<{
    rebuildAndRender: () => void;
    syncProgressOnly: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [0.4, 2.2, 8.6],
      target: [0, 0.1, 0],
      minDistance: 2.2,
      maxDistance: 24,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => {
        setContextLost(false);
        ctrlRef.current?.rebuildAndRender();
      },
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const anisotropy = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const enzymeBump = createProteinSurfaceBumpMap(anisotropy);
    const procRoot = new THREE.Group();
    scene.add(procRoot);

    let rafId = 0;
    const timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => timers.push(id);

    const addTagged = (partId: string, obj: THREE.Object3D) => {
      tagPartHierarchy(obj, partId);
      procRoot.add(obj);
    };

    type ProgressUpdater = (p: number, highlightedCodonIdx: number | null) => void;
    let activeUpdater: ProgressUpdater | null = null;
    let builtMode: ProcessSceneMode | null = null;
    let builtGeneRef: ComputedGeneState | null = null;
    let builtRepModel: ReplicationModel | null = null;
    let builtRepGen: number | null = null;

    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    const unitSphereGeo = new THREE.SphereGeometry(1, 10, 10);
    unitCylGeo.userData.__cached = true;
    unitSphereGeo.userData.__cached = true;
    const _upAxis = new THREE.Vector3(0, 1, 0);
    const _diffV = new THREE.Vector3();
    const _midV = new THREE.Vector3();
    const _qV = new THREE.Quaternion();
    const _sV = new THREE.Vector3();
    const _m4 = new THREE.Matrix4();

    const updateSegmentedTubeInstances = (
      segMesh: THREE.InstancedMesh,
      jointMesh: THREE.InstancedMesh | null,
      pts: THREE.Vector3[],
      radius: number,
      activeCount = pts.length - 1
    ) => {
      const totalSegs = pts.length - 1;
      for (let i = 0; i < totalSegs; i++) {
        if (i < activeCount) {
          _diffV.subVectors(pts[i + 1], pts[i]);
          const len = _diffV.length();
          if (len > 1e-4) {
            _midV.copy(pts[i]).addScaledVector(_diffV, 0.5);
            _qV.setFromUnitVectors(_upAxis, _diffV.divideScalar(len));
            _sV.set(radius, len, radius);
            _m4.compose(_midV, _qV, _sV);
          } else {
            _m4.makeScale(0, 0, 0);
          }
        } else {
          _m4.makeScale(0, 0, 0);
        }
        segMesh.setMatrixAt(i, _m4);
      }
      segMesh.instanceMatrix.needsUpdate = true;

      if (jointMesh) {
        _qV.identity();
        for (let i = 0; i < pts.length; i++) {
          if (i <= activeCount) {
            _sV.setScalar(radius);
            _m4.compose(pts[i], _qV, _sV);
          } else {
            _m4.makeScale(0, 0, 0);
          }
          jointMesh.setMatrixAt(i, _m4);
        }
        jointMesh.instanceMatrix.needsUpdate = true;
      }
    };

    const buildReplicationFork = (): ProgressUpdater => {
      const parentalMat = createBioPbrMaterial('nucleic_acid', {
        color: '#F59E0B',
        isSoftwareGl,
      });
      const newMat = createBioPbrMaterial('nucleic_acid', {
        color: '#10B981',
        emissive: '#059669',
        emissiveIntensity: 0.28,
        isSoftwareGl,
      });
      const primerMat = createBioPbrMaterial('nucleic_acid', {
        color: '#22D3EE',
        emissive: '#0891B2',
        emissiveIntensity: 0.42,
        isSoftwareGl,
      });
      const rungMat = new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 });

      const PAR_SEGS = 32;
      const TMPL_SEGS = 28;
      const LEAD_SEGS = 24;
      const RUNG_COUNT = 11;

      const parentalGrp = new THREE.Group();
      const parSegMesh = new THREE.InstancedMesh(unitCylGeo, parentalMat, PAR_SEGS);
      const parJointMesh = new THREE.InstancedMesh(unitSphereGeo, parentalMat, PAR_SEGS + 1);
      const parSegMeshB = new THREE.InstancedMesh(unitCylGeo, parentalMat, PAR_SEGS);
      const parJointMeshB = new THREE.InstancedMesh(unitSphereGeo, parentalMat, PAR_SEGS + 1);
      const rungInst = new THREE.InstancedMesh(unitCylGeo, rungMat, RUNG_COUNT);
      const upSegMesh = new THREE.InstancedMesh(unitCylGeo, parentalMat, TMPL_SEGS);
      const upJointMesh = new THREE.InstancedMesh(unitSphereGeo, parentalMat, TMPL_SEGS + 1);
      const lowSegMesh = new THREE.InstancedMesh(unitCylGeo, parentalMat, TMPL_SEGS);
      const lowJointMesh = new THREE.InstancedMesh(unitSphereGeo, parentalMat, TMPL_SEGS + 1);

      [parSegMesh, parJointMesh, parSegMeshB, parJointMeshB, rungInst, upSegMesh, upJointMesh, lowSegMesh, lowJointMesh].forEach(
        (m) => {
          m.frustumCulled = false;
          parentalGrp.add(m);
        }
      );
      addTagged('parental_dna', parentalGrp);

      // 2. Hexameric DnaB Helicase Ring
      const helicaseGrp = new THREE.Group();
      const helMat = createBioPbrMaterial('protein_enzyme', {
        color: '#38BDF8',
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        emissive: '#0284C7',
        emissiveIntensity: 0.35,
        isSoftwareGl,
      });
      const subGeo = new THREE.SphereGeometry(0.16, 12, 12);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const lobe = new THREE.Mesh(subGeo, helMat);
        lobe.position.set(0, Math.cos(a) * 0.36, Math.sin(a) * 0.36);
        lobe.scale.set(1.35, 0.95, 0.95);
        helicaseGrp.add(lobe);
      }
      const helCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.065, 10, 24),
        createBioPbrMaterial('structural_metal', { color: '#7DD3FC', isSoftwareGl })
      );
      helCollar.rotation.y = Math.PI / 2;
      helicaseGrp.add(helCollar);
      addTagged('helicase', helicaseGrp);

      // 3. SSB Tetramer Beads
      const ssbGrp = new THREE.Group();
      const ssbMat = createBioPbrMaterial('protein_enzyme', {
        color: '#FB7185',
        bumpMap: enzymeBump,
        bumpScale: 0.022,
        emissive: '#9F1239',
        emissiveIntensity: 0.22,
        isSoftwareGl,
      });
      const ssbGeo = new THREE.SphereGeometry(0.095, 10, 10);
      const ssbLowerBeads: THREE.Mesh[] = [];
      const ssbUpperBeads: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const beadL = new THREE.Mesh(ssbGeo, ssbMat);
        const beadU = new THREE.Mesh(ssbGeo, ssbMat);
        ssbGrp.add(beadL, beadU);
        ssbLowerBeads.push(beadL);
        ssbUpperBeads.push(beadU);
      }
      addTagged('ssb', ssbGrp);

      // 4. DnaG Primase
      const primaseGrp = new THREE.Group();
      const primMat = createBioPbrMaterial('protein_enzyme', {
        color: '#22D3EE',
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        emissive: '#0E7490',
        emissiveIntensity: 0.24,
        isSoftwareGl,
      });
      const primCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), primMat);
      const primCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), primMat);
      primCap.position.set(0.14, 0.12, 0.08);
      primaseGrp.add(primCore, primCap);
      addTagged('primase', primaseGrp);

      // 5. Leading DNA Pol III + Nascent Strands + Okazaki Fragments
      const newDnaGrp = new THREE.Group();
      const primerGrp = new THREE.Group();
      const polGrp = new THREE.Group();
      const polMat = createBioPbrMaterial('protein_enzyme', {
        color: '#34D399',
        bumpMap: enzymeBump,
        bumpScale: 0.028,
        emissive: '#047857',
        emissiveIntensity: 0.26,
        isSoftwareGl,
      });
      const clampMat = createBioPbrMaterial('structural_metal', {
        color: '#FBBF24',
        isSoftwareGl,
      });

      const leadSegMesh = new THREE.InstancedMesh(unitCylGeo, newMat, LEAD_SEGS);
      const leadJointMesh = new THREE.InstancedMesh(unitSphereGeo, newMat, LEAD_SEGS + 1);
      leadSegMesh.frustumCulled = false;
      leadJointMesh.frustumCulled = false;
      newDnaGrp.add(leadSegMesh, leadJointMesh);

      const polLead = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), polMat);
      palm.scale.set(1.25, 0.92, 0.92);
      const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.052, 10, 20), clampMat);
      clamp.rotation.y = Math.PI / 2;
      clamp.position.x = -0.22;
      polLead.add(palm, clamp);
      polGrp.add(polLead);

      const fragBoundaries: Array<[number, number]> = [
        [-3.5, -2.0],
        [-1.85, -0.35],
        [-0.2, 1.3],
      ];
      const primerCylGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.28, 10);
      const segUnitCylGeo = new THREE.CylinderGeometry(0.056, 0.056, 1, 10);
      const lagPolGeo = new THREE.SphereGeometry(0.22, 14, 14);
      const fragNodes = fragBoundaries.map(([fStart, fEnd]) => {
        const primerMesh = new THREE.Mesh(primerCylGeo, primerMat);
        primerMesh.rotation.z = Math.PI / 2;
        primerMesh.position.set(fEnd - 0.12, -1.04, 0.1);
        primerGrp.add(primerMesh);

        const segMesh = new THREE.Mesh(segUnitCylGeo, newMat);
        segMesh.rotation.z = Math.PI / 2;
        newDnaGrp.add(segMesh);

        const lagPol = new THREE.Mesh(lagPolGeo, polMat);
        lagPol.scale.set(1.1, 0.85, 0.85);
        polGrp.add(lagPol);

        return { fStart, fEnd, primerMesh, segMesh, lagPol };
      });

      addTagged('new_dna', newDnaGrp);
      addTagged('rna_primer', primerGrp);
      addTagged('dna_pol_iii', polGrp);

      // 6. DNA Ligase
      const ligaseGrp = new THREE.Group();
      ligaseGrp.position.set(-1.92, -1.04, 0.1);
      const ligRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.23, 0.075, 12, 24),
        new THREE.MeshStandardMaterial({
          color: '#A78BFA',
          emissive: '#7C3AED',
          emissiveIntensity: 0.38,
          roughness: 0.32,
        })
      );
      ligRing.rotation.y = Math.PI / 2;
      ligaseGrp.add(ligRing);
      addTagged('dna_ligase', ligaseGrp);

      // Pre-allocate curve point buffers
      const parPtsA = Array.from({ length: PAR_SEGS + 1 }, () => new THREE.Vector3());
      const parPtsB = Array.from({ length: PAR_SEGS + 1 }, () => new THREE.Vector3());
      const upCtrl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const lowCtrl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const upCurve = new THREE.CatmullRomCurve3(upCtrl);
      const lowCurve = new THREE.CatmullRomCurve3(lowCtrl);
      const upPts = Array.from({ length: TMPL_SEGS + 1 }, () => new THREE.Vector3());
      const lowPts = Array.from({ length: TMPL_SEGS + 1 }, () => new THREE.Vector3());
      const leadCtrl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const leadCurve = new THREE.CatmullRomCurve3(leadCtrl);
      const leadPts = Array.from({ length: LEAD_SEGS + 1 }, () => new THREE.Vector3());

      return (p: number) => {
        const forkX = THREE.MathUtils.lerp(-2.5, 2.4, p);
        const showParental = forkX < 3.4;
        parSegMesh.visible = showParental;
        parJointMesh.visible = showParental;
        parSegMeshB.visible = showParental;
        parJointMeshB.visible = showParental;
        rungInst.visible = showParental;

        if (showParental) {
          const len = Math.max(0.4, 3.6 - forkX);
          let rungIdx = 0;
          for (let i = 0; i <= PAR_SEGS; i++) {
            const u = i / PAR_SEGS;
            const x = forkX + u * len;
            const phase = x * 2.4;
            const sy = Math.sin(phase) * 0.34;
            const cz = Math.cos(phase) * 0.34;
            parPtsA[i].set(x, sy, cz);
            parPtsB[i].set(x, -sy, -cz);
            if (i % 3 === 1 && rungIdx < RUNG_COUNT) {
              _diffV.subVectors(parPtsB[i], parPtsA[i]);
              const dLen = _diffV.length();
              _midV.copy(parPtsA[i]).addScaledVector(_diffV, 0.5);
              _qV.setFromUnitVectors(_upAxis, _diffV.divideScalar(dLen || 1));
              _sV.set(0.02, dLen, 0.02);
              _m4.compose(_midV, _qV, _sV);
              rungInst.setMatrixAt(rungIdx++, _m4);
            }
          }
          for (let r = rungIdx; r < RUNG_COUNT; r++) {
            _m4.makeScale(0, 0, 0);
            rungInst.setMatrixAt(r, _m4);
          }
          rungInst.instanceMatrix.needsUpdate = true;
          updateSegmentedTubeInstances(parSegMesh, parJointMesh, parPtsA, 0.068);
          updateSegmentedTubeInstances(parSegMeshB, parJointMeshB, parPtsB, 0.068);
        }

        upCtrl[0].set(-3.6, 1.35, 0);
        upCtrl[1].set(forkX - 1.2, 1.15, 0);
        upCtrl[2].set(forkX, 0.24, 0);
        lowCtrl[0].set(-3.6, -1.35, 0);
        lowCtrl[1].set(forkX - 1.2, -1.15, 0);
        lowCtrl[2].set(forkX, -0.24, 0);
        for (let i = 0; i <= TMPL_SEGS; i++) {
          const u = i / TMPL_SEGS;
          upCurve.getPoint(u, upPts[i]);
          lowCurve.getPoint(u, lowPts[i]);
        }
        updateSegmentedTubeInstances(upSegMesh, upJointMesh, upPts, 0.064);
        updateSegmentedTubeInstances(lowSegMesh, lowJointMesh, lowPts, 0.064);

        helicaseGrp.position.set(forkX, 0, 0);
        helicaseGrp.rotation.x = p * Math.PI * 4;

        for (let i = 0; i < 4; i++) {
          const t = Math.min(0.92, 0.62 + i * 0.09);
          lowCurve.getPointAt(t, ssbLowerBeads[i].position);
          ssbLowerBeads[i].position.y -= 0.14;
          ssbLowerBeads[i].position.z += 0.08;
          upCurve.getPointAt(t, ssbUpperBeads[i].position);
          ssbUpperBeads[i].position.y += 0.14;
          ssbUpperBeads[i].position.z -= 0.08;
        }

        primaseGrp.position.set(
          THREE.MathUtils.lerp(-2.4, forkX - 0.55, Math.min(1, p * 1.35)),
          -0.78,
          0.26
        );

        const showLead = p > 0.1;
        leadSegMesh.visible = showLead;
        leadJointMesh.visible = showLead;
        polLead.visible = showLead;
        if (showLead) {
          const leadEnd = THREE.MathUtils.lerp(-3.5, forkX - 0.28, (p - 0.1) / 0.9);
          leadCtrl[0].set(-3.55, 1.08, 0.12);
          leadCtrl[1].set((-3.55 + leadEnd) / 2, 0.96, 0.12);
          leadCtrl[2].set(leadEnd, 0.44, 0.12);
          for (let i = 0; i <= LEAD_SEGS; i++) {
            leadCurve.getPoint(i / LEAD_SEGS, leadPts[i]);
          }
          updateSegmentedTubeInstances(leadSegMesh, leadJointMesh, leadPts, 0.058);
          polLead.position.set(leadEnd, 0.52, 0.15);
        }

        fragNodes.forEach(({ fStart, fEnd, primerMesh, segMesh, lagPol }, idx) => {
          const threshold = 0.18 + idx * 0.24;
          const active = p >= threshold;
          primerMesh.visible = active;
          segMesh.visible = active;
          if (!active) {
            lagPol.visible = false;
            return;
          }
          const localFrac = Math.min(1, (p - threshold) / 0.28);
          const curX = THREE.MathUtils.lerp(fEnd, fStart, localFrac);
          const segLen = Math.max(0.15, fEnd - 0.26 - curX);
          segMesh.scale.set(1, segLen, 1);
          segMesh.position.set(curX + segLen / 2, -1.04, 0.1);
          lagPol.visible = localFrac < 0.96;
          if (lagPol.visible) {
            lagPol.position.set(curX, -1.04, 0.14);
          }
        });

        ligaseGrp.visible = p > 0.62;
      };
    };

    const buildMeselsonStahlModels = (model: ReplicationModel, gen: number): ProgressUpdater => {
      const rows = computeReplicationGenerations(model, gen);
      const activeRow = rows[rows.length - 1];
      const molecules = activeRow.strandsPerMolecule;
      const count = molecules.length;
      const spacing = count > 4 ? 1.05 : count > 2 ? 1.5 : 2.1;
      const totalSpan = (count - 1) * spacing;

      const parentalMat = new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#92400E',
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      const newMat = new THREE.MeshStandardMaterial({
        color: '#10B981',
        emissive: '#065F46',
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      const rungMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.45 });
      const rungGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6);

      molecules.forEach((mol, mIdx) => {
        const cx = mIdx * spacing - totalSpan * 0.5;
        const duplexGrp = new THREE.Group();
        duplexGrp.position.set(cx, 0, 0);

        const buildStrand = (kind: 'parental' | 'new' | 'hybrid', phaseOffset: number) => {
          const segs = 18;
          for (let s = 0; s < segs; s++) {
            const y0 = -1.6 + (s / segs) * 3.2;
            const y1 = -1.6 + ((s + 1) / segs) * 3.2;
            const t0 = (s / segs) * Math.PI * 3.2 + phaseOffset;
            const t1 = ((s + 1) / segs) * Math.PI * 3.2 + phaseOffset;
            const r = 0.22;
            const p0 = new THREE.Vector3(Math.cos(t0) * r, y0, Math.sin(t0) * r);
            const p1 = new THREE.Vector3(Math.cos(t1) * r, y1, Math.sin(t1) * r);
            const diff = p1.clone().sub(p0);
            const dLen = diff.length();
            const useParental =
              kind === 'parental' || (kind === 'hybrid' && s % Math.pow(2, Math.max(1, gen)) === 0);
            const segMesh = new THREE.Mesh(
              unitCylGeo,
              useParental ? parentalMat : newMat
            );
            segMesh.position.copy(p0).addScaledVector(diff, 0.5);
            segMesh.scale.set(0.044, dLen, 0.044);
            segMesh.quaternion.setFromUnitVectors(_upAxis, diff.normalize());
            segMesh.userData.partId = useParental ? 'parental_dna' : 'new_dna';
            duplexGrp.add(segMesh);
          }
        };

        buildStrand(mol.left, 0);
        buildStrand(mol.right, Math.PI);

        for (let k = 0; k < 11; k++) {
          const y = -1.45 + k * 0.29;
          const t = (k / 11) * Math.PI * 3.2;
          const rung = new THREE.Mesh(rungGeo, rungMat);
          rung.position.set(0, y, 0);
          rung.rotation.z = Math.PI / 2;
          rung.rotation.y = -t;
          rung.userData.partId = 'parental_dna';
          duplexGrp.add(rung);
        }

        procRoot.add(duplexGrp);
      });

      return () => {};
    };

    const buildTranscriptionBubble = (gs: ComputedGeneState): ProgressUpdater => {
      // 1. Multi-lobed Crab-Claw RNA Polymerase Holoenzyme
      const polGrp = new THREE.Group();
      const polShellMat = createBioPbrMaterial('capsule_gel', {
        color: '#0EA5E9',
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        isSoftwareGl,
      });
      const polCoreMat = createBioPbrMaterial('protein_enzyme', {
        color: '#38BDF8',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        isSoftwareGl,
      });
      const upperClamp = new THREE.Mesh(new THREE.SphereGeometry(0.68, 22, 18), polShellMat);
      upperClamp.scale.set(1.45, 0.88, 1.0);
      upperClamp.position.set(0, 0.42, 0);
      upperClamp.renderOrder = 3;

      const lowerJaw = new THREE.Mesh(new THREE.SphereGeometry(0.65, 22, 18), polShellMat);
      lowerJaw.scale.set(1.45, 0.84, 1.0);
      lowerJaw.position.set(0, -0.38, 0);
      lowerJaw.renderOrder = 3;

      const sigmaCap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), polCoreMat);
      sigmaCap.position.set(0.65, 0.55, 0.22);
      sigmaCap.renderOrder = 3;

      const activeSiteGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 14, 14),
        new THREE.MeshStandardMaterial({
          color: '#34D399',
          emissive: '#10B981',
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.72,
        })
      );
      activeSiteGlow.position.set(0, -0.05, 0.08);
      polGrp.add(upperClamp, lowerJaw, sigmaCap, activeSiteGlow);
      addTagged('rna_polymerase', polGrp);

      // 2. Instanced Coding & Template DNA Strands
      const DNA_SEGS = 54;
      const codingMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.35 });
      const templateMat = new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.35 });
      const codingSegMesh = new THREE.InstancedMesh(unitCylGeo, codingMat, DNA_SEGS);
      const codingJointMesh = new THREE.InstancedMesh(unitSphereGeo, codingMat, DNA_SEGS + 1);
      const templateSegMesh = new THREE.InstancedMesh(unitCylGeo, templateMat, DNA_SEGS);
      const templateJointMesh = new THREE.InstancedMesh(unitSphereGeo, templateMat, DNA_SEGS + 1);
      [codingSegMesh, codingJointMesh, templateSegMesh, templateJointMesh].forEach((m) => {
        m.frustumCulled = false;
      });
      const codingGrp = new THREE.Group();
      codingGrp.add(codingSegMesh, codingJointMesh);
      const templateGrp = new THREE.Group();
      templateGrp.add(templateSegMesh, templateJointMesh);
      addTagged('coding_dna', codingGrp);
      addTagged('template_dna', templateGrp);

      // 3. Instanced Growing 5'->3' RNA Transcript
      const RNA_SEGS = 28;
      const rnaMat = new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#06B6D4',
        emissiveIntensity: 0.48,
        roughness: 0.26,
      });
      const tickMat = new THREE.MeshStandardMaterial({ color: '#A5F3FC', roughness: 0.3 });
      const rnaGrp = new THREE.Group();
      const rnaSegMesh = new THREE.InstancedMesh(unitCylGeo, rnaMat, RNA_SEGS);
      const rnaJointMesh = new THREE.InstancedMesh(unitSphereGeo, rnaMat, RNA_SEGS + 1);
      rnaSegMesh.frustumCulled = false;
      rnaJointMesh.frustumCulled = false;
      rnaGrp.add(rnaSegMesh, rnaJointMesh);

      const tickGeo = new THREE.SphereGeometry(0.052, 8, 8);
      const rnaTicks: THREE.Mesh[] = [];
      for (let k = 1; k < 12; k++) {
        const tick = new THREE.Mesh(tickGeo, tickMat);
        rnaGrp.add(tick);
        rnaTicks.push(tick);
      }
      addTagged('mrna_transcript', rnaGrp);

      const topPts = Array.from({ length: DNA_SEGS + 1 }, () => new THREE.Vector3());
      const botPts = Array.from({ length: DNA_SEGS + 1 }, () => new THREE.Vector3());
      const rnaPts = Array.from({ length: RNA_SEGS + 1 }, () => new THREE.Vector3());

      return (p: number) => {
        const bubbleX = THREE.MathUtils.lerp(-2.8, 2.8, p);
        polGrp.position.set(bubbleX, 0.04, 0);

        for (let i = 0; i <= DNA_SEGS; i++) {
          const u = i / DNA_SEGS;
          const x = -3.8 + u * 7.6;
          const distFromPol = Math.abs(x - bubbleX);
          const bubbleOpen = Math.exp(-Math.pow(distFromPol / 0.95, 2));
          const helixAmp = (1 - bubbleOpen) * 0.23;
          const phase = x * 2.8;
          const sinP = Math.sin(phase) * helixAmp;
          const cosP = Math.cos(phase) * helixAmp;
          topPts[i].set(x, bubbleOpen * 0.64 + sinP, cosP);
          botPts[i].set(x, -bubbleOpen * 0.64 - sinP, -cosP);
        }
        updateSegmentedTubeInstances(codingSegMesh, codingJointMesh, topPts, 0.06);
        updateSegmentedTubeInstances(templateSegMesh, templateJointMesh, botPts, 0.06);

        const synthCount = Math.max(1, Math.round(p * gs.rnaTranscript5to3.length));
        const tailLen = Math.min(3.5, synthCount * 0.075);
        for (let k = 0; k <= RNA_SEGS; k++) {
          const frac = k / RNA_SEGS;
          const x = bubbleX - frac * tailLen;
          const y = -0.3 - Math.sin(frac * Math.PI * 0.85) * 1.18;
          const z = Math.sin(frac * 6.5) * 0.24;
          rnaPts[k].set(x, y, z);
        }
        updateSegmentedTubeInstances(rnaSegMesh, rnaJointMesh, rnaPts, 0.056);
        rnaTicks.forEach((tick, idx) => {
          const frac = (idx + 1) / 12;
          const ptIdx = Math.min(RNA_SEGS, Math.round(frac * RNA_SEGS));
          tick.position.copy(rnaPts[ptIdx]);
          tick.position.y += 0.075;
        });
      };
    };

    const build70SRibosomeTranslation = (gs: ComputedGeneState): ProgressUpdater => {
      if (gs.gene.category === 'functional_rna' || gs.codons.length === 0) {
        const ncGrp = new THREE.Group();
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 56; i++) {
          const t = (i / 56) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(t) * 1.15, Math.sin(t * 2) * 0.82, Math.sin(t) * 0.95));
        }
        ncGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 110, 0.068, 10, true),
            new THREE.MeshStandardMaterial({
              color: '#22D3EE',
              emissive: '#0891B2',
              emissiveIntensity: 0.38,
              roughness: 0.28,
            })
          )
        );
        addTagged('ncrna_fold', ncGrp);
        return () => {};
      }

      const codons = gs.codons;

      // 1. Sculpted 30S Small Subunit
      const sub30Grp = new THREE.Group();
      const mat30S = createBioPbrMaterial('protein_enzyme', {
        color: '#0D9488',
        bumpMap: enzymeBump,
        bumpScale: 0.028,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        isSoftwareGl,
      });
      const body30 = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.3, 18, 26), mat30S);
      body30.rotation.z = Math.PI / 2;
      body30.position.set(0, -0.82, 0);
      body30.renderOrder = 2;
      const head30 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 16), mat30S);
      head30.position.set(-0.48, -0.62, 0.22);
      head30.renderOrder = 2;
      sub30Grp.add(body30, head30);
      addTagged('ribosome_30s', sub30Grp);

      // 2. Sculpted 50S Large Subunit
      const sub50Grp = new THREE.Group();
      const mat50S = createBioPbrMaterial('capsule_gel', {
        color: '#059669',
        bumpMap: enzymeBump,
        bumpScale: 0.025,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        isSoftwareGl,
      });
      const dome50 = new THREE.Mesh(new THREE.SphereGeometry(1.16, 26, 22), mat50S);
      dome50.scale.set(1.24, 0.94, 0.96);
      dome50.position.set(0, 0.72, 0);
      dome50.renderOrder = 3;
      const stalkL1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 8, 14), mat50S);
      stalkL1.position.set(-1.12, 0.95, 0.1);
      stalkL1.rotation.z = 0.55;
      stalkL1.renderOrder = 3;
      const stalkL7 = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.48, 8, 14), mat50S);
      stalkL7.position.set(1.16, 0.98, 0.08);
      stalkL7.rotation.z = -0.65;
      stalkL7.renderOrder = 3;
      sub50Grp.add(dome50, stalkL1, stalkL7);
      addTagged('ribosome_50s', sub50Grp);

      // 3. Sliding mRNA 5'->3' Track & Codon Triplets (built once, slid smoothly via mRnaGrp.position.x)
      const mRnaGrp = new THREE.Group();
      const codonSpacing = 0.78;
      const backbone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, codons.length * codonSpacing + 1.8, 10),
        new THREE.MeshStandardMaterial({ color: '#22D3EE', roughness: 0.34 })
      );
      backbone.rotation.z = Math.PI / 2;
      backbone.position.set((codons.length * codonSpacing) / 2 - 0.4, -0.32, 0);
      mRnaGrp.add(backbone);

      const basePegGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.2, 8);
      const stopCodonMat = new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.3 });
      const normalCodonMat = new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.3 });
      const activeCodonMat = new THREE.MeshStandardMaterial({
        color: '#34D399',
        emissive: '#10B981',
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });

      const codonPegMeshes: THREE.Mesh[][] = codons.map((c, idx) => {
        const codonBlock = new THREE.Group();
        codonBlock.position.set(idx * codonSpacing, -0.22, 0);
        const pegs: THREE.Mesh[] = [];
        for (let b = -1; b <= 1; b++) {
          const basePeg = new THREE.Mesh(
            basePegGeo,
            c.isStop ? stopCodonMat : normalCodonMat
          );
          basePeg.position.x = b * 0.13;
          codonBlock.add(basePeg);
          pegs.push(basePeg);
        }
        mRnaGrp.add(codonBlock);
        return pegs;
      });
      addTagged('mrna_transcript', mRnaGrp);

      // 4. Dual L-Shaped tRNAs (built once, visibility toggled)
      const buildTRnaMesh = (xOff: number, colorHex: string) => {
        const g = new THREE.Group();
        g.position.set(xOff, 0.05, 0.02);
        const mat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: '#92400E',
          emissiveIntensity: 0.26,
          roughness: 0.32,
        });
        const pts = [
          new THREE.Vector3(0, -0.14, 0),
          new THREE.Vector3(0, 0.42, 0),
          new THREE.Vector3(0.32, 0.65, 0.05),
        ];
        const arm = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.068, 8, false),
          mat
        );
        const anticodonLoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 8, 16), mat);
        anticodonLoop.position.set(0, -0.14, 0);
        g.add(arm, anticodonLoop);
        return g;
      };
      const tRnaContainer = new THREE.Group();
      const tRnaP = buildTRnaMesh(0, '#FBBF24');
      const tRnaA = buildTRnaMesh(0.72, '#F59E0B');
      tRnaContainer.add(tRnaP, tRnaA);
      addTagged('trna', tRnaContainer);

      // 5. Growing Polypeptide Chain (pre-allocated spheres + peptide links)
      const polyGrp = new THREE.Group();
      const aaGeo = new THREE.SphereGeometry(0.145, 14, 14);
      const linkMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.4 });
      const maxAa = gs.polypeptide.length;
      const aaMeshes: THREE.Mesh[] = [];
      const linkMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < maxAa; i++) {
        const entry = gs.polypeptide[i];
        const aaSphere = new THREE.Mesh(
          aaGeo,
          new THREE.MeshStandardMaterial({
            color: AA_CLASS_COLORS[entry.chemicalClass] || '#34D399',
            roughness: 0.28,
            metalness: 0.22,
          })
        );
        polyGrp.add(aaSphere);
        aaMeshes.push(aaSphere);
        if (i > 0) {
          const link = new THREE.Mesh(unitCylGeo, linkMat);
          polyGrp.add(link);
          linkMeshes.push(link);
        }
      }
      addTagged('polypeptide', polyGrp);

      let prevTargetIdx = -1;
      return (p: number, highlightedCodonIdx: number | null) => {
        const targetIdx =
          highlightedCodonIdx !== null
            ? Math.max(0, Math.min(codons.length - 1, highlightedCodonIdx))
            : Math.min(codons.length - 1, Math.floor(p * codons.length));

        mRnaGrp.position.x = -targetIdx * codonSpacing;

        if (prevTargetIdx !== targetIdx) {
          if (prevTargetIdx >= 0 && prevTargetIdx < codonPegMeshes.length) {
            const oldMat = codons[prevTargetIdx].isStop ? stopCodonMat : normalCodonMat;
            codonPegMeshes[prevTargetIdx].forEach((m) => {
              m.material = oldMat;
            });
          }
          if (targetIdx >= 0 && targetIdx < codonPegMeshes.length) {
            const newMat = codons[targetIdx].isStop ? stopCodonMat : activeCodonMat;
            codonPegMeshes[targetIdx].forEach((m) => {
              m.material = newMat;
            });
          }
          prevTargetIdx = targetIdx;
        }

        const activeCodon = codons[targetIdx];
        const showTrna = Boolean(activeCodon && !activeCodon.isStop);
        tRnaContainer.visible = showTrna;
        if (showTrna) {
          tRnaA.visible = targetIdx + 1 < codons.length && !codons[targetIdx + 1].isStop;
        }

        const builtCount = Math.min(
          maxAa,
          activeCodon?.isStop ? targetIdx : targetIdx + 1
        );
        for (let i = 0; i < maxAa; i++) {
          const vis = i < builtCount;
          aaMeshes[i].visible = vis;
          if (vis) {
            const age = builtCount - 1 - i;
            aaMeshes[i].position.set(
              -age * 0.24,
              0.88 + age * 0.19,
              Math.sin(age * 0.85) * 0.26
            );
          }
        }
        for (let i = 0; i < linkMeshes.length; i++) {
          const vis = i + 1 < builtCount;
          linkMeshes[i].visible = vis;
          if (vis) {
            _diffV.subVectors(aaMeshes[i + 1].position, aaMeshes[i].position);
            const len = _diffV.length();
            linkMeshes[i].position.copy(aaMeshes[i].position).addScaledVector(_diffV, 0.5);
            linkMeshes[i].scale.set(0.036, len, 0.036);
            linkMeshes[i].quaternion.setFromUnitVectors(_upAxis, _diffV.divideScalar(len || 1));
          }
        }
      };
    };

    const syncProgressOnly = () => {
      const s = liveRef.current;
      if (
        builtMode !== s.mode ||
        builtGeneRef !== s.geneState ||
        builtRepModel !== s.replicationModel ||
        builtRepGen !== s.replicationGeneration ||
        !activeUpdater
      ) {
        rebuildAndRender();
        return;
      }
      activeUpdater(s.progress, s.activeCodonIndex);
      requestRender();
    };

    const rebuildAndRender = () => {
      setHoverState(null);
      disposeObjectTree(procRoot);
      procRoot.clear();
      const s = liveRef.current;
      builtMode = s.mode;
      builtGeneRef = s.geneState;
      builtRepModel = s.replicationModel;
      builtRepGen = s.replicationGeneration;

      if (s.mode === 'replication_fork') {
        activeUpdater = buildReplicationFork();
      } else if (s.mode === 'replication_models') {
        activeUpdater = buildMeselsonStahlModels(s.replicationModel, s.replicationGeneration);
      } else if (s.mode === 'transcription') {
        activeUpdater = buildTranscriptionBubble(s.geneState);
      } else {
        activeUpdater = build70SRibosomeTranslation(s.geneState);
      }

      activeUpdater(s.progress, s.activeCodonIndex);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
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
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          busy = false;
          if (dirty) requestRender();
        };
        if (isSoftwareGl) scheduleAfterDraw(renderer, done, registerTimer);
        else done();
      });
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    // Throttled Hover Raycasting for Enzyme & Complex Callouts
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isPointerDown = false;
    let lastHoverTs = 0;

    const findHitPart = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(procRoot.children, true);
      for (let i = 0; i < hits.length; i++) {
        let obj: THREE.Object3D | null = hits[i].object;
        while (obj && !obj.userData.partId) {
          obj = obj.parent;
        }
        if (obj?.userData.partId && obj.visible !== false && PROCESS_PART_META[String(obj.userData.partId)]) {
          return { partId: String(obj.userData.partId), rect };
        }
      }
      return null;
    };

    const onDown = () => {
      isPointerDown = true;
      setHoverState((prev) => (prev ? null : prev));
    };
    const onUp = () => {
      isPointerDown = false;
    };
    const onLeave = () => {
      isPointerDown = false;
      renderer.domElement.style.cursor = 'grab';
      setHoverState((prev) => (prev ? null : prev));
    };
    const onMove = (e: PointerEvent) => {
      if (isPointerDown) return;
      const now = performance.now();
      if (now - lastHoverTs < 40) return;
      lastHoverTs = now;

      const hit = findHitPart(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        const nx = e.clientX - hit.rect.left;
        const ny = e.clientY - hit.rect.top;
        setHoverState((prev) => {
          if (
            prev &&
            prev.partId === hit.partId &&
            Math.abs(prev.x - nx) < 6 &&
            Math.abs(prev.y - ny) < 6
          ) {
            return prev;
          }
          return {
            partId: hit.partId,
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

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    renderer.domElement.addEventListener('pointermove', onMove);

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

    ctrlRef.current = { rebuildAndRender, syncProgressOnly };
    rebuildAndRender();

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      timers.forEach((t) => window.clearTimeout(t));
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      renderer.domElement.removeEventListener('pointermove', onMove);
      ctrlRef.current = null;
      unitCylGeo.dispose();
      unitSphereGeo.dispose();
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
  }, [mode, geneState, replicationModel, replicationGeneration]);

  useEffect(() => {
    ctrlRef.current?.syncProgressOnly();
  }, [progress, activeCodonIndex]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[380px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable.
      </div>
    );
  }

  const meta = hoverState ? PROCESS_PART_META[hoverState.partId] : null;
  const tipW = 300;
  const tipH = 195;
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

      {/* Unified Process PBR Scale HUD */}
      <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-lg border border-emerald-500/25 bg-[#0A1224] px-2.5 py-1 text-right font-mono text-[10px] tabular-nums text-emerald-300">
        <div>
          {mode === 'translation'
            ? '70S Ribosome ~21 nm'
            : mode === 'transcription'
              ? 'RNAP Complex ~15 nm'
              : 'Replisome / Duplex ~2–12 nm'}
        </div>
        <div className="text-[9.5px] text-slate-400">
          {isEn ? 'Unified Bio-PBR · Illustrative Process' : 'Bio-PBR đồng bộ · Minh họa cơ chế'}
        </div>
      </div>

      {hoverState && meta && (
        <div
          className="pointer-events-none absolute z-20 w-[300px] rounded-xl border border-cyan-400/55 bg-[#0A1224] p-3 text-xs shadow-2xl"
          style={{ left: `${left}px`, top: `${top}px` }}
        >
          <div className="border-b border-slate-800 pb-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              {isEn ? meta.roleLabelEn : meta.roleLabelVi}
            </div>
            <div className="mt-0.5 text-[13px] font-semibold text-slate-50 leading-snug">
              {isEn ? meta.nameEn : meta.nameVi}
            </div>
          </div>

          <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold text-emerald-300">
                {isEn ? 'Composition: ' : 'Cấu tạo: '}
              </span>
              <span className="text-slate-200">
                {isEn ? meta.compositionEn : meta.compositionVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-cyan-300">
                {isEn ? 'Function: ' : 'Chức năng: '}
              </span>
              <span className="text-slate-200">
                {isEn ? meta.functionEn : meta.functionVi}
              </span>
            </div>
            <div>
              <span className="font-semibold text-amber-300">
                {isEn ? 'Features: ' : 'Đặc điểm: '}
              </span>
              <span className="text-slate-300">
                {isEn ? meta.featuresEn : meta.featuresVi}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
