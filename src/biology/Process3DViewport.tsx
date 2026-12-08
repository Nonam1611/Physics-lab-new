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

const _tmpV = new THREE.Vector3();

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

    const buildReplicationFork = (p: number) => {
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

      const forkX = THREE.MathUtils.lerp(-2.5, 2.4, p);

      // 1. Unreplicated Parental Duplex + Base-pair Rungs on Right (x >= forkX)
      const parentalGrp = new THREE.Group();
      if (forkX < 3.4) {
        const len = Math.max(0.4, 3.6 - forkX);
        const ptsA: THREE.Vector3[] = [];
        const ptsB: THREE.Vector3[] = [];
        const steps = 32;
        const rungMat = new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 });
        const upVec = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = forkX + u * len;
          const phase = x * 2.4;
          const pA = new THREE.Vector3(x, Math.sin(phase) * 0.34, Math.cos(phase) * 0.34);
          const pB = new THREE.Vector3(x, -Math.sin(phase) * 0.34, -Math.cos(phase) * 0.34);
          ptsA.push(pA);
          ptsB.push(pB);
          if (i % 3 === 1) {
            const diff = pB.clone().sub(pA);
            const rung = new THREE.Mesh(
              new THREE.CylinderGeometry(0.02, 0.02, diff.length(), 6),
              rungMat
            );
            rung.position.copy(pA).addScaledVector(diff, 0.5);
            rung.quaternion.setFromUnitVectors(upVec, diff.normalize());
            parentalGrp.add(rung);
          }
        }
        parentalGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 40, 0.068, 10, false),
            parentalMat
          ),
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 40, 0.068, 10, false),
            parentalMat
          )
        );
      }

      // Separated Parental Templates on Left (-3.6 .. forkX)
      const upperTemplatePts = [
        new THREE.Vector3(-3.6, 1.35, 0),
        new THREE.Vector3(forkX - 1.2, 1.15, 0),
        new THREE.Vector3(forkX, 0.24, 0),
      ];
      const lowerTemplatePts = [
        new THREE.Vector3(-3.6, -1.35, 0),
        new THREE.Vector3(forkX - 1.2, -1.15, 0),
        new THREE.Vector3(forkX, -0.24, 0),
      ];
      const uCurve = new THREE.CatmullRomCurve3(upperTemplatePts);
      const lCurve = new THREE.CatmullRomCurve3(lowerTemplatePts);
      parentalGrp.add(
        new THREE.Mesh(new THREE.TubeGeometry(uCurve, 36, 0.064, 10, false), parentalMat),
        new THREE.Mesh(new THREE.TubeGeometry(lCurve, 36, 0.064, 10, false), parentalMat)
      );
      addTagged('parental_dna', parentalGrp);

      // 2. Hexameric DnaB Helicase Ring (6 distinct ATPase subunits) at fork vertex
      const helicaseGrp = new THREE.Group();
      helicaseGrp.position.set(forkX, 0, 0);
      helicaseGrp.rotation.x = p * Math.PI * 4;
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

      // 3. SSB Tetramer Beads stabilizing exposed ssDNA regions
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
      for (let i = 0; i < 4; i++) {
        const t = 0.62 + i * 0.09;
        const ptL = lCurve.getPointAt(Math.min(0.92, t));
        const beadL = new THREE.Mesh(ssbGeo, ssbMat);
        beadL.position.copy(ptL).add(new THREE.Vector3(0, -0.14, 0.08));
        ssbGrp.add(beadL);

        const ptU = uCurve.getPointAt(Math.min(0.92, t));
        const beadU = new THREE.Mesh(ssbGeo, ssbMat);
        beadU.position.copy(ptU).add(new THREE.Vector3(0, 0.14, -0.08));
        ssbGrp.add(beadU);
      }
      addTagged('ssb', ssbGrp);

      // 4. DnaG Primase docked near lagging fork zone
      const primaseGrp = new THREE.Group();
      primaseGrp.position.set(
        THREE.MathUtils.lerp(-2.4, forkX - 0.55, Math.min(1, p * 1.35)),
        -0.78,
        0.26
      );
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

      // 5. Leading DNA Polymerase III + β-Sliding Clamp & Nascent DNA Strands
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

      if (p > 0.1) {
        const leadEnd = THREE.MathUtils.lerp(-3.5, forkX - 0.28, (p - 0.1) / 0.9);
        const leadPts = [
          new THREE.Vector3(-3.55, 1.08, 0.12),
          new THREE.Vector3((-3.55 + leadEnd) / 2, 0.96, 0.12),
          new THREE.Vector3(leadEnd, 0.44, 0.12),
        ];
        newDnaGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leadPts), 28, 0.058, 10, false),
            newMat
          )
        );

        // DNA Pol III palm/fingers dome + β-sliding clamp collar
        const polLead = new THREE.Group();
        polLead.position.set(leadEnd, 0.52, 0.15);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), polMat);
        palm.scale.set(1.25, 0.92, 0.92);
        const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.052, 10, 20), clampMat);
        clamp.rotation.y = Math.PI / 2;
        clamp.position.x = -0.22;
        polLead.add(palm, clamp);
        polGrp.add(polLead);
      }

      // Lagging Okazaki Fragments + RNA Primers
      const fragBoundaries = [
        [-3.5, -2.0],
        [-1.85, -0.35],
        [-0.2, 1.3],
      ];
      fragBoundaries.forEach(([fStart, fEnd], idx) => {
        const threshold = 0.18 + idx * 0.24;
        if (p < threshold) return;
        const localFrac = Math.min(1, (p - threshold) / 0.28);
        const curX = THREE.MathUtils.lerp(fEnd, fStart, localFrac);

        const primerMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 0.28, 10),
          primerMat
        );
        primerMesh.rotation.z = Math.PI / 2;
        primerMesh.position.set(fEnd - 0.12, -1.04, 0.1);
        primerGrp.add(primerMesh);

        const segLen = Math.max(0.15, fEnd - 0.26 - curX);
        const segMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.056, segLen, 10),
          newMat
        );
        segMesh.rotation.z = Math.PI / 2;
        segMesh.position.set(curX + segLen / 2, -1.04, 0.1);
        newDnaGrp.add(segMesh);

        if (localFrac < 0.96) {
          const lagPol = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), polMat);
          lagPol.position.set(curX, -1.04, 0.14);
          lagPol.scale.set(1.1, 0.85, 0.85);
          polGrp.add(lagPol);
        }
      });

      addTagged('new_dna', newDnaGrp);
      addTagged('rna_primer', primerGrp);
      addTagged('dna_pol_iii', polGrp);

      // 6. DNA Ligase sealing Okazaki junction
      if (p > 0.62) {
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
      }
    };

    const buildMeselsonStahlModels = (model: ReplicationModel, gen: number) => {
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
            const useParental =
              kind === 'parental' || (kind === 'hybrid' && s % Math.pow(2, Math.max(1, gen)) === 0);
            const segMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.044, 0.044, diff.length(), 8),
              useParental ? parentalMat : newMat
            );
            segMesh.position.copy(p0).addScaledVector(diff, 0.5);
            segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
            segMesh.userData.partId = useParental ? 'parental_dna' : 'new_dna';
            duplexGrp.add(segMesh);
          }
        };

        buildStrand(mol.left, 0);
        buildStrand(mol.right, Math.PI);

        for (let k = 0; k < 11; k++) {
          const y = -1.45 + k * 0.29;
          const t = (k / 11) * Math.PI * 3.2;
          const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), rungMat);
          rung.position.set(0, y, 0);
          rung.rotation.z = Math.PI / 2;
          rung.rotation.y = -t;
          rung.userData.partId = 'parental_dna';
          duplexGrp.add(rung);
        }

        procRoot.add(duplexGrp);
      });
    };

    const buildTranscriptionBubble = (gs: ComputedGeneState, p: number) => {
      const bubbleX = THREE.MathUtils.lerp(-2.8, 2.8, p);

      // 1. Multi-lobed Crab-Claw RNA Polymerase Holoenzyme (α2ββ' + σ cap + active cleft)
      const polGrp = new THREE.Group();
      polGrp.position.set(bubbleX, 0.04, 0);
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

      // 2. Coding (5'->3') & Template (3'->5') DNA Strands with unwound bubble
      const topPts: THREE.Vector3[] = [];
      const botPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 54; i++) {
        const u = i / 54;
        const x = -3.8 + u * 7.6;
        const distFromPol = Math.abs(x - bubbleX);
        const bubbleOpen = Math.exp(-Math.pow(distFromPol / 0.95, 2));
        const helixAmp = (1 - bubbleOpen) * 0.23;
        const phase = x * 2.8;
        topPts.push(
          new THREE.Vector3(x, bubbleOpen * 0.64 + Math.sin(phase) * helixAmp, Math.cos(phase) * helixAmp)
        );
        botPts.push(
          new THREE.Vector3(x, -bubbleOpen * 0.64 - Math.sin(phase) * helixAmp, -Math.cos(phase) * helixAmp)
        );
      }

      addTagged(
        'coding_dna',
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 84, 0.06, 10, false),
          new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.35 })
        )
      );
      addTagged(
        'template_dna',
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(botPts), 84, 0.06, 10, false),
          new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.35 })
        )
      );

      // 3. Growing 5'->3' RNA Transcript with ribonucleotide base ticks
      const synthCount = Math.max(1, Math.round(p * gs.rnaTranscript5to3.length));
      if (synthCount > 0) {
        const rnaGrp = new THREE.Group();
        const rnaPts: THREE.Vector3[] = [];
        const tailLen = Math.min(3.5, synthCount * 0.075);
        for (let k = 0; k <= 28; k++) {
          const frac = k / 28;
          const x = bubbleX - frac * tailLen;
          const y = -0.3 - Math.sin(frac * Math.PI * 0.85) * 1.18;
          const z = Math.sin(frac * 6.5) * 0.24;
          rnaPts.push(new THREE.Vector3(x, y, z));
        }
        const rnaCurve = new THREE.CatmullRomCurve3(rnaPts);
        rnaGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(rnaCurve, 44, 0.056, 10, false),
            new THREE.MeshStandardMaterial({
              color: '#22D3EE',
              emissive: '#06B6D4',
              emissiveIntensity: 0.48,
              roughness: 0.26,
            })
          )
        );
        const tickMat = new THREE.MeshStandardMaterial({ color: '#A5F3FC', roughness: 0.3 });
        for (let k = 1; k < 12; k++) {
          const pt = rnaCurve.getPointAt(k / 12);
          const tick = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), tickMat);
          tick.position.copy(pt).add(new THREE.Vector3(0, 0.075, 0));
          rnaGrp.add(tick);
        }
        addTagged('mrna_transcript', rnaGrp);
      }
    };

    const build70SRibosomeTranslation = (
      gs: ComputedGeneState,
      p: number,
      highlightedCodonIdx: number | null
    ) => {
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
        return;
      }

      const codons = gs.codons;
      const targetIdx =
        highlightedCodonIdx !== null
          ? Math.max(0, Math.min(codons.length - 1, highlightedCodonIdx))
          : Math.min(codons.length - 1, Math.floor(p * codons.length));

      // 1. Sculpted 30S Small Subunit (Body + Head + Platform)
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

      // 2. Sculpted 50S Large Subunit (Crown + Central Protuberance + L1/L7 Stalks)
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

      // 3. Sliding mRNA 5'->3' Track & Codon Triplets
      const mRnaGrp = new THREE.Group();
      const codonSpacing = 0.78;
      const mrnaShiftX = -targetIdx * codonSpacing;
      const backbone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, codons.length * codonSpacing + 1.8, 10),
        new THREE.MeshStandardMaterial({ color: '#22D3EE', roughness: 0.34 })
      );
      backbone.rotation.z = Math.PI / 2;
      backbone.position.set(mrnaShiftX + (codons.length * codonSpacing) / 2 - 0.4, -0.32, 0);
      mRnaGrp.add(backbone);

      codons.forEach((c, idx) => {
        const cx = mrnaShiftX + idx * codonSpacing;
        const isCurrent = idx === targetIdx;
        const codonBlock = new THREE.Group();
        codonBlock.position.set(cx, -0.22, 0);
        for (let b = -1; b <= 1; b++) {
          const basePeg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.042, 0.042, 0.2, 8),
            new THREE.MeshStandardMaterial({
              color: c.isStop ? '#FB7185' : isCurrent ? '#34D399' : '#0284C7',
              emissive: isCurrent ? '#10B981' : '#000000',
              emissiveIntensity: isCurrent ? 0.55 : 0,
              roughness: 0.3,
            })
          );
          basePeg.position.x = b * 0.13;
          codonBlock.add(basePeg);
        }
        mRnaGrp.add(codonBlock);
      });
      addTagged('mrna_transcript', mRnaGrp);

      // 4. Dual L-Shaped tRNAs (P-site peptidyl-tRNA + A-site incoming aminoacyl-tRNA)
      const activeCodon = codons[targetIdx];
      if (activeCodon && !activeCodon.isStop) {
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
        tRnaContainer.add(buildTRnaMesh(0, '#FBBF24'));
        if (targetIdx + 1 < codons.length && !codons[targetIdx + 1].isStop) {
          tRnaContainer.add(buildTRnaMesh(0.72, '#F59E0B'));
        }
        addTagged('trna', tRnaContainer);
      }

      // 5. Growing Polypeptide Chain exiting 50S tunnel
      const polyGrp = new THREE.Group();
      const builtCount = activeCodon?.isStop ? targetIdx : targetIdx + 1;
      const peptidePts: THREE.Vector3[] = [];
      for (let i = 0; i < builtCount; i++) {
        const entry = gs.polypeptide[i];
        if (!entry) break;
        const age = builtCount - 1 - i;
        _tmpV.set(-age * 0.24, 0.88 + age * 0.19, Math.sin(age * 0.85) * 0.26);
        peptidePts.push(_tmpV.clone());
        const aaSphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.145, 14, 14),
          new THREE.MeshStandardMaterial({
            color: AA_CLASS_COLORS[entry.chemicalClass] || '#34D399',
            roughness: 0.28,
            metalness: 0.22,
          })
        );
        aaSphere.position.copy(_tmpV);
        polyGrp.add(aaSphere);
      }
      if (peptidePts.length >= 2) {
        polyGrp.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(peptidePts), 40, 0.036, 8, false),
            new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.4 })
          )
        );
      }
      addTagged('polypeptide', polyGrp);
    };

    const rebuildAndRender = () => {
      setHoverState(null);
      disposeObjectTree(procRoot);
      procRoot.clear();
      const s = liveRef.current;

      if (s.mode === 'replication_fork') {
        buildReplicationFork(s.progress);
      } else if (s.mode === 'replication_models') {
        buildMeselsonStahlModels(s.replicationModel, s.replicationGeneration);
      } else if (s.mode === 'transcription') {
        buildTranscriptionBubble(s.geneState, s.progress);
      } else {
        build70SRibosomeTranslation(s.geneState, s.progress, s.activeCodonIndex);
      }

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
        if (obj?.userData.partId && PROCESS_PART_META[String(obj.userData.partId)]) {
          return { partId: String(obj.userData.partId), rect };
        }
      }
      return null;
    };

    const onDown = () => {
      isPointerDown = true;
      setHoverState(null);
    };
    const onUp = () => {
      isPointerDown = false;
    };
    const onLeave = () => {
      isPointerDown = false;
      renderer.domElement.style.cursor = 'grab';
      setHoverState(null);
    };
    const onMove = (e: PointerEvent) => {
      if (isPointerDown) return;
      const now = performance.now();
      if (now - lastHoverTs < 34) return;
      lastHoverTs = now;

      const hit = findHitPart(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverState({
          partId: hit.partId,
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

    ctrlRef.current = { rebuildAndRender };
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
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.rebuildAndRender();
  }, [mode, geneState, progress, replicationModel, replicationGeneration, activeCodonIndex]);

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
