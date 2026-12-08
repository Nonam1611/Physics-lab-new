import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { computeReplicationGenerations } from './bioEngine';
import {
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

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
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const procRoot = new THREE.Group();
    scene.add(procRoot);

    let rafId = 0;
    let timers: number[] = [];
    let busy = false;
    let dirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => timers.push(id);

    const buildReplicationFork = (p: number) => {
      const parentalMat = new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        roughness: 0.35,
        metalness: 0.2,
      });
      const newMat = new THREE.MeshStandardMaterial({
        color: '#10B981',
        emissive: '#059669',
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.2,
      });
      const primerMat = new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#0891B2',
        emissiveIntensity: 0.4,
        roughness: 0.28,
      });

      const forkX = THREE.MathUtils.lerp(-2.6, 2.5, p);

      // Unreplicated parental duplex on the right (x >= forkX)
      if (forkX < 3.4) {
        const len = Math.max(0.4, 3.6 - forkX);
        const ptsA: THREE.Vector3[] = [];
        const ptsB: THREE.Vector3[] = [];
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = forkX + u * len;
          const phase = x * 2.3;
          ptsA.push(new THREE.Vector3(x, Math.sin(phase) * 0.34, Math.cos(phase) * 0.34));
          ptsB.push(new THREE.Vector3(x, -Math.sin(phase) * 0.34, -Math.cos(phase) * 0.34));
        }
        procRoot.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 36, 0.065, 8, false),
            parentalMat
          ),
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 36, 0.065, 8, false),
            parentalMat
          )
        );
      }

      // Helicase enzyme complex positioned right at the fork vertex
      const helicase = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.14, 14, 24),
        new THREE.MeshStandardMaterial({
          color: '#38BDF8',
          emissive: '#0284C7',
          emissiveIntensity: 0.35,
          roughness: 0.28,
          metalness: 0.3,
        })
      );
      helicase.position.set(forkX, 0, 0);
      helicase.rotation.y = Math.PI / 2;
      helicase.rotation.z = p * Math.PI * 4;
      procRoot.add(helicase);

      // Separated parental templates to the left (-3.6 .. forkX)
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
      procRoot.add(
        new THREE.Mesh(new THREE.TubeGeometry(uCurve, 32, 0.062, 8, false), parentalMat),
        new THREE.Mesh(new THREE.TubeGeometry(lCurve, 32, 0.062, 8, false), parentalMat)
      );

      // Primase complex laying initial RNA primer on leading strand origin & Okazaki starts
      const primase = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: '#22D3EE', roughness: 0.35 })
      );
      primase.position.set(THREE.MathUtils.lerp(-2.5, forkX - 0.5, Math.min(1, p * 1.4)), -0.78, 0.26);
      procRoot.add(primase);

      // Leading strand synthesis (continuous 5' -> 3' toward the fork)
      if (p > 0.12) {
        const leadEnd = THREE.MathUtils.lerp(-3.5, forkX - 0.25, (p - 0.12) / 0.88);
        const leadPts = [
          new THREE.Vector3(-3.55, 1.08, 0.12),
          new THREE.Vector3(((-3.55 + leadEnd) / 2), 0.96, 0.12),
          new THREE.Vector3(leadEnd, 0.44, 0.12),
        ];
        procRoot.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leadPts), 24, 0.056, 8, false),
            newMat
          )
        );
        // Leading DNA Polymerase at growing 3' tip
        const polLead = new THREE.Mesh(
          new THREE.SphereGeometry(0.29, 16, 16),
          new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.32, metalness: 0.22 })
        );
        polLead.position.set(leadEnd, 0.56, 0.16);
        polLead.scale.set(1.2, 0.9, 0.9);
        procRoot.add(polLead);
      }

      // Lagging strand discontinuous Okazaki fragments (synthesized away from fork)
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
        // RNA primer cap on right side of Okazaki fragment
        const primerMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.058, 0.058, 0.26, 8),
          primerMat
        );
        primerMesh.rotation.z = Math.PI / 2;
        primerMesh.position.set(fEnd - 0.12, -1.04, 0.1);
        procRoot.add(primerMesh);

        // DNA Okazaki segment growing backward
        const segLen = Math.max(0.15, fEnd - 0.24 - curX);
        const segMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.054, 0.054, segLen, 8),
          newMat
        );
        segMesh.rotation.z = Math.PI / 2;
        segMesh.position.set(curX + segLen / 2, -1.04, 0.1);
        procRoot.add(segMesh);
      });

      // DNA Ligase ring sealing Okazaki junction when p > 0.65
      if (p > 0.65) {
        const ligase = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.07, 10, 20),
          new THREE.MeshStandardMaterial({
            color: '#A78BFA',
            emissive: '#7C3AED',
            emissiveIntensity: 0.35,
            roughness: 0.35,
          })
        );
        ligase.position.set(-1.92, -1.04, 0.1);
        ligase.rotation.y = Math.PI / 2;
        procRoot.add(ligase);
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

      molecules.forEach((mol, mIdx) => {
        const cx = mIdx * spacing - totalSpan * 0.5;
        const duplexGrp = new THREE.Group();
        duplexGrp.position.set(cx, 0, 0);

        const buildStrand = (kind: 'parental' | 'new' | 'hybrid', phaseOffset: number) => {
          const segs = 16;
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
              new THREE.CylinderGeometry(0.042, 0.042, diff.length(), 8),
              useParental ? parentalMat : newMat
            );
            segMesh.position.copy(p0).addScaledVector(diff, 0.5);
            segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
            duplexGrp.add(segMesh);
          }
        };

        buildStrand(mol.left, 0);
        buildStrand(mol.right, Math.PI);

        // Rungs connecting strands
        const rungMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 });
        for (let k = 0; k < 10; k++) {
          const y = -1.44 + k * 0.32;
          const t = (k / 10) * Math.PI * 3.2;
          const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), rungMat);
          rung.position.set(0, y, 0);
          rung.rotation.z = Math.PI / 2;
          rung.rotation.y = -t;
          duplexGrp.add(rung);
        }

        procRoot.add(duplexGrp);
      });
    };

    const buildTranscriptionBubble = (gs: ComputedGeneState, p: number) => {
      const bubbleX = THREE.MathUtils.lerp(-2.8, 2.8, p);

      // RNA Polymerase translucent capsule centered on active transcription bubble
      const rnaPol = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 24, 20),
        new THREE.MeshStandardMaterial({
          color: '#0EA5E9',
          transparent: true,
          opacity: 0.36,
          roughness: 0.3,
          metalness: 0.15,
          depthWrite: false,
        })
      );
      rnaPol.position.set(bubbleX, 0.05, 0);
      rnaPol.scale.set(1.25, 1.0, 0.95);
      rnaPol.renderOrder = 3;
      procRoot.add(rnaPol);

      // Coding DNA strand (top) and Template DNA strand (bottom) with local bubble separation
      const topPts: THREE.Vector3[] = [];
      const botPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const x = -3.8 + u * 7.6;
        const distFromPol = Math.abs(x - bubbleX);
        const bubbleOpen = Math.exp(-Math.pow(distFromPol / 0.95, 2));
        const helixAmp = (1 - bubbleOpen) * 0.22;
        const phase = x * 2.8;
        topPts.push(new THREE.Vector3(x, bubbleOpen * 0.62 + Math.sin(phase) * helixAmp, Math.cos(phase) * helixAmp));
        botPts.push(new THREE.Vector3(x, -bubbleOpen * 0.62 - Math.sin(phase) * helixAmp, -Math.cos(phase) * helixAmp));
      }

      procRoot.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 72, 0.058, 8, false),
          new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.38 })
        ),
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(botPts), 72, 0.058, 8, false),
          new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.38 })
        )
      );

      // Growing 5' -> 3' RNA transcript emerging from active site
      const synthCount = Math.max(1, Math.round(p * gs.rnaTranscript5to3.length));
      if (synthCount > 0) {
        const rnaPts: THREE.Vector3[] = [];
        const tailLen = Math.min(3.4, synthCount * 0.075);
        for (let k = 0; k <= 24; k++) {
          const frac = k / 24;
          const x = bubbleX - frac * tailLen;
          const y = -0.32 - Math.sin(frac * Math.PI * 0.85) * 1.15;
          const z = Math.sin(frac * 6) * 0.22;
          rnaPts.push(new THREE.Vector3(x, y, z));
        }
        procRoot.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rnaPts), 36, 0.055, 8, false),
            new THREE.MeshStandardMaterial({
              color: '#22D3EE',
              emissive: '#06B6D4',
              emissiveIntensity: 0.45,
              roughness: 0.28,
            })
          )
        );
      }
    };

    const build70SRibosomeTranslation = (
      gs: ComputedGeneState,
      p: number,
      highlightedCodonIdx: number | null
    ) => {
      if (gs.gene.category === 'functional_rna' || gs.codons.length === 0) {
        // Non-coding RNA folded hairpin representation cleanly shown instead of polypeptide
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 48; i++) {
          const t = (i / 48) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(t) * 1.1, Math.sin(t * 2) * 0.75, Math.sin(t) * 0.9));
        }
        procRoot.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.065, 10, true),
            new THREE.MeshStandardMaterial({
              color: '#22D3EE',
              emissive: '#0891B2',
              emissiveIntensity: 0.35,
              roughness: 0.3,
            })
          )
        );
        return;
      }

      const codons = gs.codons;
      const targetIdx =
        highlightedCodonIdx !== null
          ? Math.max(0, Math.min(codons.length - 1, highlightedCodonIdx))
          : Math.min(codons.length - 1, Math.floor(p * codons.length));

      // 70S Ribosome: 30S small subunit (bottom cradle) + 50S large subunit (top dome)
      const sub30S = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.68, 1.35, 16, 24),
        new THREE.MeshStandardMaterial({
          color: '#0D9488',
          transparent: true,
          opacity: 0.56,
          roughness: 0.4,
          depthWrite: false,
        })
      );
      sub30S.rotation.z = Math.PI / 2;
      sub30S.position.set(0, -0.78, 0);
      sub30S.renderOrder = 2;

      const sub50S = new THREE.Mesh(
        new THREE.SphereGeometry(1.18, 24, 20),
        new THREE.MeshStandardMaterial({
          color: '#059669',
          transparent: true,
          opacity: 0.34,
          roughness: 0.38,
          depthWrite: false,
        })
      );
      sub50S.scale.set(1.22, 0.95, 0.95);
      sub50S.position.set(0, 0.72, 0);
      sub50S.renderOrder = 3;
      procRoot.add(sub30S, sub50S);

      // mRNA 5'->3' track sliding leftward through the 30S-50S decoding cleft
      const mRnaGrp = new THREE.Group();
      const codonSpacing = 0.78;
      const mrnaShiftX = -targetIdx * codonSpacing;
      const backbone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, codons.length * codonSpacing + 1.6, 8),
        new THREE.MeshStandardMaterial({ color: '#22D3EE', roughness: 0.35 })
      );
      backbone.rotation.z = Math.PI / 2;
      backbone.position.set(mrnaShiftX + (codons.length * codonSpacing) / 2 - 0.4, -0.32, 0);
      mRnaGrp.add(backbone);

      codons.forEach((c, idx) => {
        const cx = mrnaShiftX + idx * codonSpacing;
        const isCurrent = idx === targetIdx;
        const codonNode = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.14, 0.18),
          new THREE.MeshStandardMaterial({
            color: c.isStop ? '#FB7185' : isCurrent ? '#34D399' : '#0284C7',
            emissive: isCurrent ? '#10B981' : '#000000',
            emissiveIntensity: isCurrent ? 0.55 : 0,
            roughness: 0.32,
          })
        );
        codonNode.position.set(cx, -0.22, 0);
        mRnaGrp.add(codonNode);
      });
      procRoot.add(mRnaGrp);

      // Active L-shaped tRNA docked in P/A decoding pocket unless stopped
      const activeCodon = codons[targetIdx];
      if (activeCodon && !activeCodon.isStop) {
        const tRnaGrp = new THREE.Group();
        const tRnaMat = new THREE.MeshStandardMaterial({
          color: '#FBBF24',
          emissive: '#B45309',
          emissiveIntensity: 0.28,
          roughness: 0.35,
        });
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.95, 10), tRnaMat);
        stem.position.set(0, 0.35, 0);
        const anticodonLoop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.048, 8, 16), tRnaMat);
        anticodonLoop.position.set(0, -0.06, 0);
        tRnaGrp.add(stem, anticodonLoop);
        procRoot.add(tRnaGrp);
      }

      // Growing Polypeptide Chain exiting 50S tunnel
      const builtCount = activeCodon?.isStop ? targetIdx : targetIdx + 1;
      for (let i = 0; i < builtCount; i++) {
        const entry = gs.polypeptide[i];
        if (!entry) break;
        const age = builtCount - 1 - i;
        _tmpV.set(-age * 0.26, 0.92 + age * 0.18, Math.sin(age * 0.85) * 0.25);
        const aaSphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 14, 14),
          new THREE.MeshStandardMaterial({
            color: AA_CLASS_COLORS[entry.chemicalClass] || '#34D399',
            roughness: 0.28,
            metalness: 0.2,
          })
        );
        aaSphere.position.copy(_tmpV);
        procRoot.add(aaSphere);
      }
    };

    const rebuildAndRender = () => {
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

  return <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
