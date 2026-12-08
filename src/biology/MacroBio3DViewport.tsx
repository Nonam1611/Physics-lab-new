import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createBioStudioStage,
  disposeObjectTree,
  scheduleAfterDraw,
  tagPartHierarchy,
} from './threeStageHelper';
import type { CameraMacroPreset, OrganismId } from './types';

interface MacroBio3DViewportProps {
  organismId: OrganismId;
  selectedPartId: string;
  onSelectPart: (partId: string) => void;
  onEnterGenomeExplorer: () => void;
  visibleParts: Record<string, boolean>;
  cutawayDepth: number; // 0..1
  explodeAmount: number; // 0..1
  cameraPresetReq: { preset: CameraMacroPreset; nonce: number } | null;
  autoRotate: boolean;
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

const _tmpVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

export function MacroBio3DViewport({
  organismId,
  selectedPartId,
  onSelectPart,
  onEnterGenomeExplorer,
  visibleParts,
  cutawayDepth,
  explodeAmount,
  cameraPresetReq,
  autoRotate,
}: MacroBio3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const liveRef = useRef({
    organismId,
    selectedPartId,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    onSelectPart,
    onEnterGenomeExplorer,
  });
  liveRef.current = {
    organismId,
    selectedPartId,
    visibleParts,
    cutawayDepth,
    explodeAmount,
    autoRotate,
    onSelectPart,
    onEnterGenomeExplorer,
  };

  const controllerRef = useRef<{
    rebuildOrganism: (org: OrganismId) => void;
    applyCameraPreset: (preset: CameraMacroPreset, org: OrganismId) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const stage = createBioStudioStage(container, {
      cameraPos: [7.6, 4.2, 8.6],
      target: [0, 0.2, 0],
      minDistance: 2.5,
      maxDistance: 24,
    });
    if (!stage) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, scene, camera, controls, isSoftwareGl } = stage;
    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);

    let activeOrg: OrganismId | null = null;
    let partEntries: AnimatedPartEntry[] = [];
    let currentCutaway = liveRef.current.cutawayDepth;
    let currentExplode = liveRef.current.explodeAmount;
    let animCamPos: THREE.Vector3 | null = null;
    let animCamTarget: THREE.Vector3 | null = null;
    let nucleoidMeshGroup: THREE.Object3D | null = null;
    let flagellumMeshGroup: THREE.Object3D | null = null;

    let rafId = 0;
    let timerIds: number[] = [];
    let renderBusy = false;
    let renderDirty = false;
    let unmounted = false;

    const registerTimer = (id: number) => {
      timerIds.push(id);
    };

    const makeMat = (params: THREE.MeshStandardMaterialParameters & { cutaway?: boolean }) => {
      const mat = new THREE.MeshStandardMaterial({
        ...params,
        clippingPlanes: params.cutaway ? [clipPlane] : [],
        clipShadows: Boolean(params.cutaway),
        side: params.cutaway ? THREE.DoubleSide : params.side ?? THREE.FrontSide,
      });
      return mat;
    };

    const registerPart = (
      partId: string,
      group: THREE.Group,
      explodeOffset: THREE.Vector3,
      opts?: { shellFade?: boolean; baseOpacity?: number }
    ) => {
      const mats: THREE.MeshStandardMaterial[] = [];
      group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = !isSoftwareGl && !(opts?.shellFade);
          m.receiveShadow = !isSoftwareGl;
          if (Array.isArray(m.material)) {
            m.material.forEach((mm) => {
              if (mm instanceof THREE.MeshStandardMaterial) {
                mm.userData.origEmissive = mm.emissive.getHex();
                mats.push(mm);
              }
            });
          } else if (m.material instanceof THREE.MeshStandardMaterial) {
            m.material.userData.origEmissive = m.material.emissive.getHex();
            mats.push(m.material);
          }
        }
      });
      tagPartHierarchy(group, partId);
      partEntries.push({
        partId,
        group,
        basePos: group.position.clone(),
        explodeOffset,
        shellFade: opts?.shellFade,
        baseOpacity: opts?.baseOpacity ?? 1,
        materials: mats,
      });
      modelRoot.add(group);
    };

    const buildEColi = () => {
      // Rod length along X: center cylinder length 3.6, cap radii ~1.25 -> total ~6.1 units
      // 1. Capsule (Outer polysaccharide translucent sheath)
      const capsuleGrp = new THREE.Group();
      const capsuleMat = makeMat({
        color: '#10B981',
        transparent: true,
        opacity: 0.16,
        roughness: 0.25,
        metalness: 0.05,
        depthWrite: false,
        cutaway: true,
      });
      const capsuleMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.48, 3.6, 20, 36),
        capsuleMat
      );
      capsuleMesh.rotation.z = Math.PI / 2;
      capsuleMesh.renderOrder = 4;
      capsuleGrp.add(capsuleMesh);
      registerPart('capsule', capsuleGrp, new THREE.Vector3(0, 1.35, 0), {
        shellFade: true,
        baseOpacity: 0.16,
      });

      // 2. Gram-negative Outer Membrane
      const outerMemGrp = new THREE.Group();
      const outerMemMat = makeMat({
        color: '#0D9488',
        transparent: true,
        opacity: 0.52,
        roughness: 0.42,
        metalness: 0.12,
        depthWrite: false,
        cutaway: true,
      });
      const outerMemMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.32, 3.55, 20, 36),
        outerMemMat
      );
      outerMemMesh.rotation.z = Math.PI / 2;
      outerMemMesh.renderOrder = 3;
      outerMemGrp.add(outerMemMesh);
      registerPart('outer_membrane', outerMemGrp, new THREE.Vector3(0, 0.88, 0), {
        shellFade: true,
        baseOpacity: 0.52,
      });

      // 3. Peptidoglycan thin periplasmic lattice wall
      const peptidoGrp = new THREE.Group();
      const peptidoMat = makeMat({
        color: '#F59E0B',
        transparent: true,
        opacity: 0.46,
        roughness: 0.58,
        metalness: 0.2,
        wireframe: true,
        cutaway: true,
      });
      const peptidoMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.22, 3.5, 16, 28),
        peptidoMat
      );
      peptidoMesh.rotation.z = Math.PI / 2;
      peptidoGrp.add(peptidoMesh);
      registerPart('peptidoglycan', peptidoGrp, new THREE.Vector3(0, 0.48, 0), {
        shellFade: true,
        baseOpacity: 0.46,
      });

      // 4. Inner Plasma Membrane
      const plasmaGrp = new THREE.Group();
      const plasmaMat = makeMat({
        color: '#22D3EE',
        transparent: true,
        opacity: 0.44,
        roughness: 0.32,
        metalness: 0.14,
        depthWrite: false,
        cutaway: true,
      });
      const plasmaMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.13, 3.45, 20, 32),
        plasmaMat
      );
      plasmaMesh.rotation.z = Math.PI / 2;
      plasmaMesh.renderOrder = 2;
      plasmaGrp.add(plasmaMesh);
      registerPart('plasma_membrane', plasmaGrp, new THREE.Vector3(0, -0.55, 0), {
        shellFade: true,
        baseOpacity: 0.44,
      });

      // 5. Cytoplasm matrix
      const cytoGrp = new THREE.Group();
      const cytoMat = makeMat({
        color: '#064E3B',
        transparent: true,
        opacity: 0.28,
        roughness: 0.65,
        metalness: 0.0,
        depthWrite: false,
        cutaway: true,
      });
      const cytoMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.06, 3.35, 16, 28),
        cytoMat
      );
      cytoMesh.rotation.z = Math.PI / 2;
      cytoMesh.renderOrder = 1;
      cytoGrp.add(cytoMesh);
      registerPart('cytoplasm', cytoGrp, new THREE.Vector3(0, -1.0, 0), {
        shellFade: true,
        baseOpacity: 0.28,
      });

      // 6. Nucleoid (Supercoiled circular dsDNA loop, NO nuclear membrane!)
      const nucleoidGrp = new THREE.Group();
      const nucPoints: THREE.Vector3[] = [];
      const loops = 64;
      for (let i = 0; i < loops; i++) {
        const t = (i / loops) * Math.PI * 2;
        const x = Math.sin(t * 2) * 1.35 + Math.cos(t * 5) * 0.24;
        const y = Math.cos(t * 3) * 0.48 + Math.sin(t * 7) * 0.14;
        const z = Math.sin(t * 4) * 0.48 + Math.cos(t * 6) * 0.14;
        nucPoints.push(new THREE.Vector3(x, y, z));
      }
      const nucCurve = new THREE.CatmullRomCurve3(nucPoints, true);
      const nucTube = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 220, 0.068, 10, true),
        makeMat({
          color: '#34D399',
          emissive: '#059669',
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.22,
        })
      );
      const nucGlowLoop = new THREE.Mesh(
        new THREE.TubeGeometry(nucCurve, 180, 0.028, 8, true),
        makeMat({
          color: '#67E8F9',
          emissive: '#0891B2',
          emissiveIntensity: 0.55,
          roughness: 0.3,
          metalness: 0.2,
        })
      );
      nucGlowLoop.rotation.x = 0.08;
      nucleoidGrp.add(nucTube, nucGlowLoop);
      nucleoidMeshGroup = nucleoidGrp;
      registerPart('nucleoid', nucleoidGrp, new THREE.Vector3(0, 0, 0.9));

      // 7. 70S Ribosomes (InstancedMesh distributed across cytoplasm)
      const riboGrp = new THREE.Group();
      const riboCount = 34;
      const riboGeo = new THREE.SphereGeometry(0.065, 10, 10);
      const riboMat = makeMat({
        color: '#FBBF24',
        emissive: '#78350F',
        emissiveIntensity: 0.25,
        roughness: 0.45,
        metalness: 0.15,
      });
      const riboInst = new THREE.InstancedMesh(riboGeo, riboMat, riboCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < riboCount; i++) {
        const angle = i * 2.39996;
        const x = ((i / riboCount) - 0.5) * 4.2;
        const rad = 0.55 + (i % 4) * 0.11;
        dummy.position.set(x, Math.cos(angle) * rad, Math.sin(angle) * rad);
        dummy.scale.set(1.2, 0.85, 0.95);
        dummy.updateMatrix();
        riboInst.setMatrixAt(i, dummy.matrix);
      }
      riboInst.instanceMatrix.needsUpdate = true;
      riboInst.computeBoundingSphere();
      riboGrp.add(riboInst);
      registerPart('ribosomes', riboGrp, new THREE.Vector3(0, -0.3, -0.75));

      // 8. Extrachromosomal Plasmid DNA ring
      const plasmidGrp = new THREE.Group();
      plasmidGrp.position.set(1.55, 0.28, 0.42);
      const plasmidRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.032, 12, 36),
        makeMat({
          color: '#A78BFA',
          emissive: '#6D28D9',
          emissiveIntensity: 0.35,
          roughness: 0.32,
          metalness: 0.25,
        })
      );
      plasmidRing.rotation.set(0.6, 0.3, 0.2);
      plasmidGrp.add(plasmidRing);
      registerPart('plasmid', plasmidGrp, new THREE.Vector3(1.15, 0.45, 0.95));

      // 9. Pili / Fimbriae (Instanced thin surface rods)
      const piliGrp = new THREE.Group();
      const piliCount = 26;
      const piliGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.62, 6);
      piliGeo.translate(0, 0.31, 0);
      const piliMat = makeMat({ color: '#6EE7B7', roughness: 0.55, metalness: 0.1 });
      const piliInst = new THREE.InstancedMesh(piliGeo, piliMat, piliCount);
      const upVec = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < piliCount; i++) {
        const theta = i * 2.39996;
        const x = ((i / piliCount) - 0.5) * 4.4;
        const ny = Math.cos(theta);
        const nz = Math.sin(theta);
        dummy.position.set(x, ny * 1.44, nz * 1.44);
        _tmpVec.set(0.15 * (i % 2 === 0 ? 1 : -1), ny, nz).normalize();
        dummy.quaternion.setFromUnitVectors(upVec, _tmpVec);
        dummy.scale.setScalar(0.85 + (i % 3) * 0.12);
        dummy.updateMatrix();
        piliInst.setMatrixAt(i, dummy.matrix);
      }
      piliInst.instanceMatrix.needsUpdate = true;
      piliInst.computeBoundingSphere();
      piliGrp.add(piliInst);
      registerPart('pili', piliGrp, new THREE.Vector3(0, 0.65, 0.55));

      // 10. Bacterial Flagellum (Rotary motor base + helical whip)
      const flagGrp = new THREE.Group();
      flagGrp.position.set(-2.95, 0, 0);
      const hookMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 0.28, 16),
        makeMat({ color: '#38BDF8', roughness: 0.35, metalness: 0.45 })
      );
      hookMesh.rotation.z = Math.PI / 2;
      const fPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const x = -0.14 - t * 3.4;
        const r = 0.28 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5);
        const y = Math.cos(t * Math.PI * 5.2) * r;
        const z = Math.sin(t * Math.PI * 5.2) * r;
        fPts.push(new THREE.Vector3(x, y, z));
      }
      const whipMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fPts), 84, 0.042, 8, false),
        makeMat({ color: '#22D3EE', roughness: 0.4, metalness: 0.25 })
      );
      flagGrp.add(hookMesh, whipMesh);
      flagellumMeshGroup = flagGrp;
      registerPart('flagellum', flagGrp, new THREE.Vector3(-1.3, 0, 0));
    };

    const buildPhageT4 = () => {
      // Positioned cleanly upright centered near y=0
      // 1. Icosahedral Prolate Capsid Head
      const capsidGrp = new THREE.Group();
      capsidGrp.position.set(0, 1.55, 0);
      const capsidMat = makeMat({
        color: '#10B981',
        transparent: true,
        opacity: 0.72,
        roughness: 0.3,
        metalness: 0.28,
        flatShading: true,
        cutaway: true,
      });
      const capsidMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 0), capsidMat);
      capsidMesh.scale.set(0.95, 1.28, 0.95);
      const wireOverlay = new THREE.LineSegments(
        new THREE.EdgesGeometry(capsidMesh.geometry),
        new THREE.LineBasicMaterial({ color: '#6EE7B7', transparent: true, opacity: 0.55 })
      );
      wireOverlay.scale.copy(capsidMesh.scale).multiplyScalar(1.005);
      capsidGrp.add(capsidMesh, wireOverlay);
      registerPart('capsid', capsidGrp, new THREE.Vector3(0, 1.15, 0), {
        shellFade: true,
        baseOpacity: 0.72,
      });

      // 2. Linear dsDNA Nucleic Acid Core inside head
      const coreGrp = new THREE.Group();
      coreGrp.position.set(0, 1.55, 0);
      const dnaPts: THREE.Vector3[] = [];
      for (let i = 0; i < 80; i++) {
        const u = i / 80;
        const y = -0.82 + u * 1.64;
        const radius = (0.58 - Math.abs(y) * 0.22) * (0.7 + 0.3 * Math.sin(u * 14));
        dnaPts.push(new THREE.Vector3(Math.cos(u * 26) * radius, y, Math.sin(u * 26) * radius));
      }
      const coreMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dnaPts), 140, 0.055, 8, false),
        makeMat({
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.55,
          roughness: 0.28,
          metalness: 0.2,
        })
      );
      coreGrp.add(coreMesh);
      nucleoidMeshGroup = coreGrp;
      registerPart('nucleic_core', coreGrp, new THREE.Vector3(0, 0.35, 0.95));

      // 3. Portal Collar
      const collarGrp = new THREE.Group();
      collarGrp.position.set(0, 0.18, 0);
      const collarDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.14, 18),
        makeMat({ color: '#F59E0B', roughness: 0.35, metalness: 0.45 })
      );
      collarGrp.add(collarDisc);
      registerPart('collar', collarGrp, new THREE.Vector3(0, 0.22, 0));

      // 4. Contractile Tail Sheath & Inner Hollow Tube
      const tailGrp = new THREE.Group();
      tailGrp.position.set(0, -0.78, 0);
      const innerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 1.85, 16),
        makeMat({ color: '#38BDF8', roughness: 0.3, metalness: 0.5 })
      );
      tailGrp.add(innerTube);
      // Stacked helical sheath rings
      for (let r = 0; r < 9; r++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.072, 10, 18),
          makeMat({
            color: r % 2 === 0 ? '#059669' : '#10B981',
            roughness: 0.4,
            metalness: 0.32,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.72 - r * 0.18;
        tailGrp.add(ring);
      }
      registerPart('tail_sheath', tailGrp, new THREE.Vector3(0, -0.35, 0));

      // 5. Hexagonal Baseplate
      const baseGrp = new THREE.Group();
      baseGrp.position.set(0, -1.78, 0);
      const basePlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.56, 0.22, 6),
        makeMat({ color: '#F59E0B', roughness: 0.42, metalness: 0.38 })
      );
      baseGrp.add(basePlate);
      registerPart('baseplate', baseGrp, new THREE.Vector3(0, -0.82, 0));

      // 6. Articulated Long Tail Fibers (6 legs)
      const fibersGrp = new THREE.Group();
      fibersGrp.position.set(0, -1.78, 0);
      const fiberMat = makeMat({ color: '#34D399', roughness: 0.38, metalness: 0.28 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const legPts = [
          new THREE.Vector3(Math.cos(a) * 0.44, 0.02, Math.sin(a) * 0.44),
          new THREE.Vector3(Math.cos(a) * 1.15, 0.42, Math.sin(a) * 1.15),
          new THREE.Vector3(Math.cos(a) * 1.65, -0.44, Math.sin(a) * 1.65),
        ];
        const legMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(legPts), 24, 0.036, 8, false),
          fiberMat
        );
        fibersGrp.add(legMesh);
      }
      registerPart('tail_fibers', fibersGrp, new THREE.Vector3(0, -1.25, 0));
    };

    const buildEnvelopedSsRnaVirus = () => {
      // Matches supplied coronavirus cross-section reference diagram:
      // Lipid bilayer shell, trimeric Spike S, Membrane M, Envelope E, HE dimers, internal N + ssRNA(+)
      const R = 1.62;

      // 1. Lipid Bilayer Membrane (Cutaway outer shell)
      const envGrp = new THREE.Group();
      const envMat = makeMat({
        color: '#475569',
        transparent: true,
        opacity: 0.78,
        roughness: 0.62,
        metalness: 0.08,
        cutaway: true,
      });
      const envOuter = new THREE.Mesh(new THREE.SphereGeometry(R, 36, 28), envMat);
      const envInnerRim = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.89, 32, 24),
        makeMat({
          color: '#334155',
          transparent: true,
          opacity: 0.65,
          roughness: 0.7,
          cutaway: true,
        })
      );
      envGrp.add(envOuter, envInnerRim);
      registerPart('lipid_envelope', envGrp, new THREE.Vector3(0, 0.45, -0.65), {
        shellFade: true,
        baseOpacity: 0.78,
      });

      // Helper to distribute Fibonacci points on sphere avoiding the cutaway front opening when exploded/cut
      const fibPoint = (idx: number, total: number, r: number) => {
        const y = 1 - (idx / (total - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = idx * 2.3999632;
        return new THREE.Vector3(Math.cos(theta) * rad * r, y * r, Math.sin(theta) * rad * r);
      };

      // 2. Spike Glycoproteins (S) - distinct club trimers matching red spikes in reference image
      const spikeGrp = new THREE.Group();
      const spikeStalkGeo = new THREE.CylinderGeometry(0.05, 0.075, 0.34, 8);
      const spikeHeadGeo = new THREE.DodecahedronGeometry(0.16, 0);
      const spikeMat = makeMat({ color: '#E11D48', roughness: 0.38, metalness: 0.14 });
      const upVec = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < 24; i++) {
        const pos = fibPoint(i, 24, R);
        // Leave front quadrant open slightly at default cutaway so interior ssRNA is visible
        if (pos.z > 1.1 && pos.y > -0.4) continue;
        const spikeUnit = new THREE.Group();
        spikeUnit.position.copy(pos);
        spikeUnit.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        const stalk = new THREE.Mesh(spikeStalkGeo, spikeMat);
        stalk.position.y = 0.16;
        const crown = new THREE.Mesh(spikeHeadGeo, spikeMat);
        crown.position.y = 0.38;
        crown.scale.set(1.15, 0.82, 1.15);
        spikeUnit.add(stalk, crown);
        spikeGrp.add(spikeUnit);
      }
      registerPart('spike_s', spikeGrp, new THREE.Vector3(0, 1.1, 0));

      // 3. Membrane Protein (M) - abundant orange embedded spans
      const mGrp = new THREE.Group();
      const mGeo = new THREE.CapsuleGeometry(0.055, 0.11, 4, 8);
      const mMat = makeMat({ color: '#F59E0B', roughness: 0.4, metalness: 0.2 });
      const mInst = new THREE.InstancedMesh(mGeo, mMat, 28);
      const dummy = new THREE.Object3D();
      let mIdx = 0;
      for (let i = 0; i < 34 && mIdx < 28; i++) {
        const pos = fibPoint(i + 3, 38, R + 0.02);
        if (pos.z > 1.15) continue;
        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        dummy.updateMatrix();
        mInst.setMatrixAt(mIdx++, dummy.matrix);
      }
      mInst.count = mIdx;
      mInst.instanceMatrix.needsUpdate = true;
      mInst.computeBoundingSphere();
      mGrp.add(mInst);
      registerPart('membrane_m', mGrp, new THREE.Vector3(-0.95, 0.25, 0));

      // 4. Envelope Protein (E) - sparse yellow-green viroporin clusters
      const eGrp = new THREE.Group();
      const eMat = makeMat({ color: '#A3E635', roughness: 0.35, metalness: 0.15 });
      for (let i = 0; i < 8; i++) {
        const pos = fibPoint(i * 3 + 2, 26, R + 0.03);
        if (pos.z > 1.0) continue;
        const eNode = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 6), eMat);
        eNode.position.copy(pos);
        eNode.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        eGrp.add(eNode);
      }
      registerPart('envelope_e', eGrp, new THREE.Vector3(0.95, -0.35, 0));

      // 5. Hemagglutinin Esterase (HE) - short silver-cyan surface dimers
      const heGrp = new THREE.Group();
      const heMat = makeMat({ color: '#CBD5E1', roughness: 0.32, metalness: 0.25 });
      for (let i = 0; i < 10; i++) {
        const pos = fibPoint(i * 2 + 5, 24, R + 0.08);
        if (pos.z > 0.95) continue;
        const heDim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.08), heMat);
        heDim.position.copy(pos);
        heDim.quaternion.setFromUnitVectors(upVec, pos.clone().normalize());
        heGrp.add(heDim);
      }
      registerPart('he_protein', heGrp, new THREE.Vector3(0.8, 0.85, 0));

      // 6. Helical ssRNA(+) Genome + Nucleocapsid Protein (N) beads inside
      const rnpGrp = new THREE.Group();
      const rnaPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 110; i++) {
        const u = i / 110;
        const theta = u * Math.PI * 10;
        const phi = u * Math.PI;
        const rad = Math.sin(phi) * 0.96;
        rnaPts.push(
          new THREE.Vector3(
            Math.cos(theta) * rad,
            Math.cos(phi) * 0.96,
            Math.sin(theta) * rad
          )
        );
      }
      const rnaCurve = new THREE.CatmullRomCurve3(rnaPts, false);
      const rnaTube = new THREE.Mesh(
        new THREE.TubeGeometry(rnaCurve, 180, 0.042, 8, false),
        makeMat({
          color: '#22D3EE',
          emissive: '#0891B2',
          emissiveIntensity: 0.48,
          roughness: 0.3,
        })
      );
      rnpGrp.add(rnaTube);

      // Nucleocapsid (N) beads bound along the helical ssRNA
      const nGeo = new THREE.SphereGeometry(0.082, 10, 10);
      const nMat = makeMat({
        color: '#FBBF24',
        emissive: '#92400E',
        emissiveIntensity: 0.22,
        roughness: 0.42,
      });
      const nBeads = 46;
      const nInst = new THREE.InstancedMesh(nGeo, nMat, nBeads);
      for (let i = 0; i < nBeads; i++) {
        const pt = rnaCurve.getPointAt(i / (nBeads - 1));
        dummy.position.copy(pt);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        nInst.setMatrixAt(i, dummy.matrix);
      }
      nInst.instanceMatrix.needsUpdate = true;
      nInst.computeBoundingSphere();
      rnpGrp.add(nInst);
      nucleoidMeshGroup = rnpGrp;
      registerPart('nucleocapsid_rna', rnpGrp, new THREE.Vector3(0, 0, 1.35));
    };

    const rebuildOrganism = (org: OrganismId) => {
      activeOrg = org;
      nucleoidMeshGroup = null;
      flagellumMeshGroup = null;
      partEntries = [];
      disposeObjectTree(modelRoot);
      modelRoot.clear();

      if (org === 'ecoli') buildEColi();
      else if (org === 'phage_t4') buildPhageT4();
      else buildEnvelopedSsRnaVirus();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };

    const applyCameraPreset = (preset: CameraMacroPreset, org: OrganismId) => {
      if (preset === 'nucleoid_focus') {
        animCamPos =
          org === 'phage_t4'
            ? new THREE.Vector3(2.4, 2.1, 3.0)
            : new THREE.Vector3(2.6, 1.3, 3.3);
        animCamTarget =
          org === 'phage_t4'
            ? new THREE.Vector3(0, 1.45, 0)
            : new THREE.Vector3(0, 0, 0);
      } else if (preset === 'cutaway') {
        animCamPos = new THREE.Vector3(0.4, 1.8, 7.6);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'front') {
        animCamPos = new THREE.Vector3(0, 0.4, 8.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      } else if (preset === 'top') {
        animCamPos = new THREE.Vector3(0.1, 9.2, 0.6);
        animCamTarget = new THREE.Vector3(0, 0, 0);
      } else {
        animCamPos =
          org === 'ecoli'
            ? new THREE.Vector3(6.2, 3.4, 7.2)
            : new THREE.Vector3(5.8, 3.2, 6.8);
        animCamTarget = new THREE.Vector3(0, 0.1, 0);
      }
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

      // Move clipping plane from z = +3.5 (no clip) down to z = 0 (mid-section cutaway)
      clipPlane.constant = THREE.MathUtils.lerp(4.0, 0.05, currentCutaway);

      partEntries.forEach((entry) => {
        const isVis = state.visibleParts[entry.partId] !== false;
        entry.group.visible = isVis;
        if (!isVis) return;

        _tmpVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, currentExplode);
        entry.group.position.copy(_tmpVec);

        const isSelected = state.selectedPartId === entry.partId;
        entry.materials.forEach((mat) => {
          if (entry.shellFade && entry.baseOpacity !== undefined) {
            mat.opacity =
              entry.baseOpacity *
              (currentCutaway > 0.1 ? THREE.MathUtils.lerp(1, 0.55, currentCutaway) : 1);
          }
          const orig = (mat.userData.origEmissive as number | undefined) ?? 0x000000;
          if (isSelected) {
            _tmpColor.set('#10B981');
            mat.emissive.lerp(_tmpColor, 0.45);
          } else {
            mat.emissive.setHex(orig);
          }
        });
      });

      if (state.autoRotate && !isSoftwareGl) {
        modelRoot.rotation.y += dt * 0.25;
      }
      if (flagellumMeshGroup && !isSoftwareGl) {
        flagellumMeshGroup.rotation.x += dt * 1.4;
      }
      if (nucleoidMeshGroup && state.autoRotate && !isSoftwareGl) {
        nucleoidMeshGroup.rotation.y -= dt * 0.12;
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
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Pointer click raycasting (distinguishes drag vs click cleanly)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(modelRoot.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.partId) {
          obj = obj.parent;
        }
        if (obj?.userData.partId) {
          liveRef.current.onSelectPart(String(obj.userData.partId));
          requestRender();
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // rAF-throttled ResizeObserver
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

    controllerRef.current = { rebuildOrganism, applyCameraPreset, requestRender };
    rebuildOrganism(liveRef.current.organismId);
    applyCameraPreset('isometric', liveRef.current.organismId);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      timerIds.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controllerRef.current = null;
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.rebuildOrganism(organismId);
    controllerRef.current?.applyCameraPreset('isometric', organismId);
  }, [organismId]);

  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [selectedPartId, visibleParts, cutawayDepth, explodeAmount, autoRotate]);

  useEffect(() => {
    if (cameraPresetReq) {
      controllerRef.current?.applyCameraPreset(cameraPresetReq.preset, organismId);
    }
  }, [cameraPresetReq, organismId]);

  if (webglUnavailable) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-emerald-500/25 bg-[#070E1D] p-6 text-center text-sm text-slate-300">
        WebGL 3D context unavailable in this browser environment.
      </div>
    );
  }

  return <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
