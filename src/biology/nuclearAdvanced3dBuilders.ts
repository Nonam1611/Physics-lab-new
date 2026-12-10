import * as THREE from 'three';
import { resolvePhaseFromProgress } from './nuclearAdvancedP8';
import { createBioPbrMaterial, type BioPbrPreset } from './threeStageHelper';
import type { CellularActivityParams, EukaryoticCellKind } from './types';

export interface Built3DPartSpec {
  partId: string;
  group: THREE.Group;
  explodeOffset: THREE.Vector3;
  shellFade?: boolean;
  baseOpacity?: number;
}

export interface AdvancedNuclear3DBundle {
  parts: Built3DPartSpec[];
  extraObjects: THREE.Object3D[];
  updateTimeline: (p: number, prm: CellularActivityParams) => void;
}

interface BuilderCommonOpts {
  cellKind: EukaryoticCellKind;
  isSoftwareGl: boolean;
  clipPlanes?: THREE.Plane[];
  bumpMap?: THREE.Texture;
}

function makeMat(
  preset: BioPbrPreset,
  params: THREE.MeshPhysicalMaterialParameters & { cutaway?: boolean },
  opts: BuilderCommonOpts
): THREE.MeshStandardMaterial {
  return createBioPbrMaterial(preset, {
    ...params,
    clipPlanes: opts.clipPlanes,
    isSoftwareGl: opts.isSoftwareGl,
  });
}

// =============================================================================
// P6: DNA REPLICATION (MULTIPLE ORIGINS, CMG, POL α/δ/ε, PCNA, LIGASE I) & 5 REPAIR PATHWAYS
// =============================================================================
export function buildP6ReplicationAndRepair3D(opts: BuilderCommonOpts): AdvancedNuclear3DBundle {
  const parts: Built3DPartSpec[] = [];
  const extraObjects: THREE.Object3D[] = [];

  const templateMatA = makeMat('nucleic_acid', { color: '#4338CA' }, opts);
  const templateMatB = makeMat('nucleic_acid', { color: '#6366F1' }, opts);
  const nascentLeadMat = makeMat('nucleic_acid', { color: '#10B981', emissive: '#065F46', emissiveIntensity: 0.4 }, opts);
  const nascentLagMat = makeMat('nucleic_acid', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.4 }, opts);
  const rnaPrimerMat = makeMat('storage_granule', { color: '#F472B6', emissive: '#BE185D', emissiveIntensity: 0.5 }, opts);

  // 1. Origin Recognition Complex & Replication Origins (Multiple ORIs)
  const oriGrp = new THREE.Group();
  const oriMat = makeMat('protein_enzyme', { color: '#F59E0B', emissive: '#92400E', emissiveIntensity: 0.35 }, opts);
  // Parental DNA double track spanning chromosome fiber
  const parentLeftA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.2, 10), templateMatA);
  parentLeftA.rotation.z = Math.PI / 2;
  parentLeftA.position.set(-2.35, 0.08, 0.08);
  const parentLeftB = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.2, 10), templateMatB);
  parentLeftB.rotation.z = Math.PI / 2;
  parentLeftB.position.set(-2.35, -0.08, -0.08);

  const parentRightA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.1, 10), templateMatA);
  parentRightA.rotation.z = Math.PI / 2;
  parentRightA.position.set(2.55, 0.08, 0.08);
  const parentRightB = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.1, 10), templateMatB);
  parentRightB.rotation.z = Math.PI / 2;
  parentRightB.position.set(2.55, -0.08, -0.08);

  // Secondary flanking origin (ORI-2) illustrating multiple linear eukaryotic origins
  const ori1Ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 10, 20), oriMat);
  ori1Ring.rotation.y = Math.PI / 2;
  ori1Ring.position.set(-1.35, 0, 0);
  const ori2Ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 10, 20), oriMat);
  ori2Ring.rotation.y = Math.PI / 2;
  ori2Ring.position.set(-3.15, 0, 0);
  const cdc6Badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), oriMat);
  cdc6Badge.position.set(-1.35, 0.28, 0);
  oriGrp.add(parentLeftA, parentLeftB, parentRightA, parentRightB, ori1Ring, ori2Ring, cdc6Badge);
  parts.push({ partId: 'dna_origin_orc_cdc6_cdt1', group: oriGrp, explodeOffset: new THREE.Vector3(-0.4, 0.3, 0) });

  // Fork template arms spanning replication bubble (-1.35 to +1.55)
  const bubbleUpperArm = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.35, 0.08, 0),
        new THREE.Vector3(-0.45, 0.72, 0.12),
        new THREE.Vector3(0.65, 0.72, 0.12),
        new THREE.Vector3(1.55, 0.08, 0),
      ]),
      42,
      0.052,
      8,
      false
    ),
    templateMatA
  );
  const bubbleLowerArm = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.35, -0.08, 0),
        new THREE.Vector3(-0.45, -0.78, -0.12),
        new THREE.Vector3(0.65, -0.78, -0.12),
        new THREE.Vector3(1.55, -0.08, 0),
      ]),
      42,
      0.052,
      8,
      false
    ),
    templateMatB
  );
  extraObjects.push(bubbleUpperArm, bubbleLowerArm);

  // 2. Topoisomerase II/I ahead of fork
  const topoGrp = new THREE.Group();
  const topoRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.085, 10, 22),
    makeMat('structural_metal', { color: '#A855F7', emissive: '#6B21A8', emissiveIntensity: 0.4 }, opts)
  );
  topoRing.rotation.y = Math.PI / 2;
  topoRing.position.set(2.35, 0, 0);
  topoGrp.add(topoRing);
  parts.push({ partId: 'dna_topoisomerase', group: topoGrp, explodeOffset: new THREE.Vector3(0.55, 0.25, 0) });

  // 3. CMG Helicase Complex (Cdc45–MCM2-7–GINS) at Fork Junction
  const cmgGrp = new THREE.Group();
  const mcmRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.11, 12, 24),
    makeMat('protein_enzyme', { color: '#22D3EE', emissive: '#0891B2', emissiveIntensity: 0.55 }, opts)
  );
  mcmRing.rotation.y = Math.PI / 2;
  const cdc45Lobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 12),
    makeMat('protein_enzyme', { color: '#34D399' }, opts)
  );
  cdc45Lobe.position.set(-0.08, 0.28, 0.18);
  const ginsLobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 12),
    makeMat('protein_enzyme', { color: '#0EA5E9' }, opts)
  );
  ginsLobe.position.set(-0.08, -0.26, -0.16);
  cmgGrp.add(mcmRing, cdc45Lobe, ginsLobe);
  cmgGrp.position.set(1.25, 0, 0);
  parts.push({ partId: 'dna_mcm_cmg_helicase', group: cmgGrp, explodeOffset: new THREE.Vector3(0.3, 0.45, 0.3) });

  // 4. RPA ssDNA-Binding Proteins along lagging ssDNA template
  const rpaGrp = new THREE.Group();
  const rpaMat = makeMat('storage_granule', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.35 }, opts);
  const rpaBeads: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), rpaMat);
    bead.position.set(-0.55 + i * 0.42, -0.78, -0.12);
    rpaBeads.push(bead);
    rpaGrp.add(bead);
  }
  parts.push({ partId: 'dna_rpa_ssb', group: rpaGrp, explodeOffset: new THREE.Vector3(0, -0.5, 0.25) });

  // 5. DNA Pol α–Primase & RNA Primers on Lagging Strand
  const primaseGrp = new THREE.Group();
  const primaseBody = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.22, 1),
    makeMat('protein_enzyme', { color: '#EC4899', emissive: '#9D174D', emissiveIntensity: 0.45 }, opts)
  );
  primaseBody.position.set(0.75, -0.95, 0.18);
  const primerMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), rnaPrimerMat);
    pm.rotation.z = Math.PI / 2;
    pm.position.set(-0.85 + i * 0.68, -0.68, 0.04);
    primerMeshes.push(pm);
    primaseGrp.add(pm);
  }
  primaseGrp.add(primaseBody);
  parts.push({ partId: 'dna_pol_alpha_primase', group: primaseGrp, explodeOffset: new THREE.Vector3(0.2, -0.45, -0.2) });

  // 6. Leading Strand DNA Polymerase ε + Continuous 5'->3' Daughter Strand
  const polEpsGrp = new THREE.Group();
  const polEpsMesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.28, 1),
    makeMat('protein_enzyme', { color: '#10B981', emissive: '#047857', emissiveIntensity: 0.55 }, opts)
  );
  polEpsMesh.position.set(0.7, 0.64, 0.16);
  const leadDaughter = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1.9, 10), nascentLeadMat);
  leadDaughter.rotation.z = Math.PI / 2;
  leadDaughter.position.set(-0.2, 0.6, 0.12);
  polEpsGrp.add(polEpsMesh, leadDaughter);
  parts.push({ partId: 'dna_pol_epsilon_leading', group: polEpsGrp, explodeOffset: new THREE.Vector3(0, 0.6, 0.2) });

  // 7. Lagging Strand DNA Polymerase δ + Okazaki Fragments
  const polDeltaGrp = new THREE.Group();
  const polDeltaMesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.27, 1),
    makeMat('protein_enzyme', { color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.5 }, opts)
  );
  polDeltaMesh.position.set(-0.15, -0.66, 0.16);
  const okazakiFragments: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const frag = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 10), nascentLagMat);
    frag.rotation.z = Math.PI / 2;
    frag.position.set(-0.55 + i * 0.68, -0.66, 0.04);
    okazakiFragments.push(frag);
    polDeltaGrp.add(frag);
  }
  polDeltaGrp.add(polDeltaMesh);
  parts.push({ partId: 'dna_pol_delta_lagging', group: polDeltaGrp, explodeOffset: new THREE.Vector3(0, -0.65, 0.2) });

  // 8. PCNA Trimeric Sliding Clamp + RFC Clamp Loader (PDB 1AXC)
  const pcnaGrp = new THREE.Group();
  const pcnaMat = makeMat('structural_metal', { color: '#FBBF24', emissive: '#B45309', emissiveIntensity: 0.5 }, opts);
  const pcnaRingLead = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 10, 18), pcnaMat);
  pcnaRingLead.rotation.y = Math.PI / 2;
  pcnaRingLead.position.set(0.35, 0.64, 0.14);
  const pcnaRingLag = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 10, 18), pcnaMat);
  pcnaRingLag.rotation.y = Math.PI / 2;
  pcnaRingLag.position.set(-0.42, -0.66, 0.14);
  pcnaGrp.add(pcnaRingLead, pcnaRingLag);
  parts.push({ partId: 'dna_pcna_rfc_clamp', group: pcnaGrp, explodeOffset: new THREE.Vector3(0.25, 0, 0.45) });

  // 9. DNA Ligase I (PDB 1X9N) sealing Okazaki fragment nicks
  const ligGrp = new THREE.Group();
  const ligRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.06, 10, 20),
    makeMat('protein_enzyme', { color: '#818CF8', emissive: '#4338CA', emissiveIntensity: 0.55 }, opts)
  );
  ligRing.rotation.y = Math.PI / 2;
  ligRing.position.set(-0.85, -0.66, 0.04);
  ligGrp.add(ligRing);
  parts.push({ partId: 'dna_ligase_i_okazaki', group: ligGrp, explodeOffset: new THREE.Vector3(-0.35, -0.55, 0.2) });

  // 10. Downstream DNA Damage & 5 Distinct Repair Pathway Complexes (MMR, BER, NER, HR, NHEJ)
  const lesionMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    makeMat('storage_granule', { color: '#F43F5E', emissive: '#BE123C', emissiveIntensity: 0.75 }, opts)
  );
  lesionMarker.position.set(2.75, 0.18, 0.35);
  extraObjects.push(lesionMarker);

  // Sister chromatid reference arm shown when cell cycle is S/G2 (required for Homologous Recombination HR)
  const sisterHrTemplate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.5, 10),
    makeMat('nucleic_acid', { color: '#34D399', emissive: '#047857', emissiveIntensity: 0.4 }, opts)
  );
  sisterHrTemplate.rotation.z = Math.PI / 2;
  sisterHrTemplate.position.set(2.75, -0.82, 0.35);
  extraObjects.push(sisterHrTemplate);

  const repairDefs: Array<{ id: string; color: string; offset: [number, number, number] }> = [
    { id: 'repair_mmr', color: '#38BDF8', offset: [2.75, 0.58, 0.35] },
    { id: 'repair_ber', color: '#A3E635', offset: [2.35, 0.58, -0.35] },
    { id: 'repair_ner', color: '#F59E0B', offset: [3.15, 0.58, -0.35] },
    { id: 'repair_hr', color: '#10B981', offset: [2.75, -0.45, 0.35] },
    { id: 'repair_nhej', color: '#EC4899', offset: [3.2, -0.45, -0.25] },
  ];
  const repairMeshes: Record<string, THREE.Group> = {};
  repairDefs.forEach(({ id, color, offset }) => {
    const rGrp = new THREE.Group();
    const core = new THREE.Mesh(
      id === 'repair_hr' ? new THREE.TorusKnotGeometry(0.18, 0.045, 36, 8, 2, 3) : new THREE.DodecahedronGeometry(0.2, 1),
      makeMat('protein_enzyme', { color, emissive: color, emissiveIntensity: 0.45 }, opts)
    );
    core.position.set(offset[0], offset[1], offset[2]);
    rGrp.add(core);
    repairMeshes[id] = rGrp;
    parts.push({ partId: id, group: rGrp, explodeOffset: new THREE.Vector3(0.45, offset[1] * 0.4, offset[2]) });
  });

  const updateTimeline = (p: number, prm: CellularActivityParams) => {
    const forkX = THREE.MathUtils.lerp(-0.95, 1.45, THREE.MathUtils.clamp((p - 0.15) / 0.78, 0, 1));
    cmgGrp.position.x = forkX;
    cmgGrp.rotation.x = p * Math.PI * 6;
    topoRing.rotation.x = -p * Math.PI * 8;
    ori1Ring.visible = p < 0.32 || p > 0.92;
    cdc6Badge.visible = p < 0.24;

    // Leading Pol epsilon tracks cleanly right behind CMG helicase (5'->3')
    const leadExtent = THREE.MathUtils.clamp((p - 0.32) / 0.58, 0.06, 1);
    leadDaughter.scale.set(1, leadExtent, 1);
    leadDaughter.position.x = -1.1 + leadExtent * 0.95;
    polEpsMesh.position.x = THREE.MathUtils.clamp(forkX - 0.35, -1.0, 1.05);

    // RPA coats lagging ssDNA when fork opens
    rpaBeads.forEach((b, idx) => {
      b.visible = p >= 0.22 && p < 0.88 && idx / 5 <= THREE.MathUtils.clamp((p - 0.2) * 1.4, 0, 1);
    });

    // Primers and Okazaki fragments appear progressively
    primerMeshes.forEach((pm, idx) => {
      pm.visible = p >= 0.36 + idx * 0.12 && p < 0.86;
    });
    okazakiFragments.forEach((frag, idx) => {
      const appearP = 0.48 + idx * 0.12;
      const doneP = Math.min(1, Math.max(0.05, (p - appearP) / 0.16));
      frag.visible = p >= appearP;
      frag.scale.set(1, doneP, 1);
    });

    polDeltaMesh.position.x = THREE.MathUtils.lerp(0.85, -0.85, (p * 3) % 1);
    ligRing.visible = p >= 0.72;
    ligRing.position.x = THREE.MathUtils.lerp(-0.9, 0.65, THREE.MathUtils.clamp((p - 0.72) / 0.25, 0, 1));

    // Lesion + 5 Repair Pathway Highlighting & S/G2 Sister Chromatid Gating for HR
    const hasLesion = prm.replicationLesion !== 'none';
    lesionMarker.visible = hasLesion;
    lesionMarker.rotation.y = p * Math.PI * 5;
    const isSg2 = prm.cellCyclePhase === 's' || prm.cellCyclePhase === 'g2';
    sisterHrTemplate.visible = isSg2;

    Object.entries(repairMeshes).forEach(([id, grp]) => {
      const isSelectedRepair = id === `repair_${prm.repairPathway}`;
      grp.scale.setScalar(hasLesion && isSelectedRepair ? 1.38 : 0.85);
    });
  };

  return { parts, extraObjects, updateTimeline };
}

// =============================================================================
// P7: POL I / POL II / POL III + GTF/MEDIATOR + 5'-m7G + LARIAT SPLICEOSOME + QC/EXOSOME
// =============================================================================
export function buildP7TranscriptionAndRna3D(opts: BuilderCommonOpts): AdvancedNuclear3DBundle {
  const parts: Built3DPartSpec[] = [];
  const extraObjects: THREE.Object3D[] = [];

  // A. Nucleolar Pol I Territory (Top Left)
  const pol1Grp = new THREE.Group();
  const pol1Shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 22, 18),
    makeMat('capsule_gel', { color: '#FB7185', transparent: true, opacity: 0.42 }, opts)
  );
  pol1Shell.position.set(-2.55, 1.45, -0.35);
  const pol1Enzyme = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.24, 1),
    makeMat('protein_enzyme', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.5 }, opts)
  );
  pol1Enzyme.position.set(-2.55, 1.45, -0.35);
  pol1Grp.add(pol1Shell, pol1Enzyme);
  parts.push({ partId: 'nucleolus_rdna_pol1', group: pol1Grp, explodeOffset: new THREE.Vector3(-0.6, 0.5, -0.2), shellFade: true, baseOpacity: 0.42 });

  // B. Extranucleolar Pol III Locus (Bottom Left)
  const pol3Grp = new THREE.Group();
  const pol3Enz = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.26, 1),
    makeMat('protein_enzyme', { color: '#A78BFA', emissive: '#6D28D9', emissiveIntensity: 0.55 }, opts)
  );
  pol3Enz.position.set(-2.55, -1.35, 0.25);
  const trnaClover = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.18, 0.04, 36, 8, 2, 3),
    makeMat('nucleic_acid', { color: '#C084FC', emissive: '#9333EA', emissiveIntensity: 0.5 }, opts)
  );
  trnaClover.position.set(-1.75, -1.35, 0.25);
  pol3Grp.add(pol3Enz, trnaClover);
  parts.push({ partId: 'tx_pol_iii_trna_loci', group: pol3Grp, explodeOffset: new THREE.Vector3(-0.6, -0.5, 0.2) });

  // Euchromatin DNA Gene Track (Center)
  const dnaTrack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 4.6, 12),
    makeMat('nucleic_acid', { color: '#3B82F6' }, opts)
  );
  dnaTrack.rotation.z = Math.PI / 2;
  dnaTrack.position.set(-0.2, 0.15, 0);
  extraObjects.push(dnaTrack);

  // C. Promoter GTFs (TFIID-TFIIH) & Mediator Coactivator
  const gtfGrp = new THREE.Group();
  const tbpBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.36, 0.34),
    makeMat('protein_enzyme', { color: '#F59E0B', emissive: '#B45309', emissiveIntensity: 0.45 }, opts)
  );
  tbpBox.position.set(-2.05, 0.22, 0);
  const mediatorArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.12, 10, 20, Math.PI),
    makeMat('protein_enzyme', { color: '#06B6D4', emissive: '#0E7490', emissiveIntensity: 0.4 }, opts)
  );
  mediatorArc.position.set(-1.95, 0.52, -0.15);
  gtfGrp.add(tbpBox, mediatorArc);
  parts.push({ partId: 'tx_gtf_mediator', group: gtfGrp, explodeOffset: new THREE.Vector3(-0.45, 0.4, 0) });

  // D. RNA Polymerase II Holoenzyme + CTD Tail
  const pol2Grp = new THREE.Group();
  const pol2Body = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.36, 1),
    makeMat('protein_enzyme', { color: '#10B981', emissive: '#059669', emissiveIntensity: 0.55 }, opts)
  );
  const ctdTail = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(-0.35, -0.58, 0.2), new THREE.Vector3(-0.65, -0.68, 0)]),
      16,
      0.04,
      6,
      false
    ),
    makeMat('structural_metal', { color: '#34D399' }, opts)
  );
  pol2Grp.add(pol2Body, ctdTail);
  pol2Grp.position.set(-0.5, 0.22, 0);
  parts.push({ partId: 'tx_pol_ii_holoenzyme', group: pol2Grp, explodeOffset: new THREE.Vector3(0, 0.55, 0.3) });

  // E. 5'-m7G Capping Complex
  const capGrp = new THREE.Group();
  const m7gCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12),
    makeMat('storage_granule', { color: '#FDE047', emissive: '#CA8A04', emissiveIntensity: 0.68 }, opts)
  );
  m7gCap.position.set(-0.95, -0.62, 0.15);
  capGrp.add(m7gCap);
  parts.push({ partId: 'tx_capping_complex', group: capGrp, explodeOffset: new THREE.Vector3(-0.25, -0.45, 0.25) });

  // F. Spliceosome U1-U6 snRNPs + Nuclear Speckles + Interactive Exon Spheres (1, 2, 3, 4) & Lariat Loop
  const spliceGrp = new THREE.Group();
  const snRnpRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.085, 10, 22),
    makeMat('protein_enzyme', { color: '#8B5CF6', emissive: '#5B21B6', emissiveIntensity: 0.5 }, opts)
  );
  snRnpRing.position.set(0.05, -0.68, 0.12);
  const lariatLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.036, 8, 22),
    makeMat('nucleic_acid', { color: '#FB7185', emissive: '#BE123C', emissiveIntensity: 0.4 }, opts)
  );
  lariatLoop.position.set(0.05, -1.18, 0.12);
  spliceGrp.add(snRnpRing, lariatLoop);
  parts.push({ partId: 'tx_spliceosome_u_snrnps', group: spliceGrp, explodeOffset: new THREE.Vector3(0, -0.6, 0.3) });

  // Interactive Exon Beads (Exon 1 constitutive, Exon 2 & 3 optional cassettes, Exon 4 constitutive)
  const exonBeads: Record<string, THREE.Mesh> = {};
  const exonColors: Record<string, string> = {
    exon1: '#10B981',
    exon2: '#22D3EE',
    exon3: '#F59E0B',
    exon4: '#34D399',
  };
  (['exon1', 'exon2', 'exon3', 'exon4'] as const).forEach((exId, idx) => {
    const bead = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.22, 8, 12),
      makeMat('nucleic_acid', { color: exonColors[exId], emissive: exonColors[exId], emissiveIntensity: 0.35 }, opts)
    );
    bead.rotation.z = Math.PI / 2;
    bead.position.set(-0.55 + idx * 0.42, -0.62, 0.15);
    exonBeads[exId] = bead;
    extraObjects.push(bead);
  });

  // G. 3' Cleavage & Poly(A) Tail Complex
  const polyAGrp = new THREE.Group();
  const cpsfComplex = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.3, 12),
    makeMat('protein_enzyme', { color: '#14B8A6', emissive: '#0F766E', emissiveIntensity: 0.45 }, opts)
  );
  cpsfComplex.position.set(1.25, -0.62, 0.15);
  const polyATail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.65, 8),
    makeMat('nucleic_acid', { color: '#FBBF24', emissive: '#B45309', emissiveIntensity: 0.45 }, opts)
  );
  polyATail.rotation.z = Math.PI / 2;
  polyATail.position.set(1.65, -0.62, 0.15);
  polyAGrp.add(cpsfComplex, polyATail);
  parts.push({ partId: 'tx_cleavage_polya', group: polyAGrp, explodeOffset: new THREE.Vector3(0.4, -0.3, 0.2) });

  // H. Nuclear Pore Gateway + NXF1 Export vs Exosome QC Decay
  const npcGateGrp = new THREE.Group();
  const npcRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.65, 0.14, 10, 24),
    makeMat('protein_enzyme', { color: '#22D3EE' }, opts)
  );
  npcRing.rotation.y = Math.PI / 2;
  npcRing.position.set(2.95, -0.15, 0);
  npcGateGrp.add(npcRing);
  parts.push({ partId: 'nuc_pores', group: npcGateGrp, explodeOffset: new THREE.Vector3(0.6, 0, 0) });

  const qcGrp = new THREE.Group();
  const nxf1Particle = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 14),
    makeMat('nucleic_acid', { color: '#34D399', emissive: '#059669', emissiveIntensity: 0.65 }, opts)
  );
  const exosomeBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.48, 12),
    makeMat('protein_enzyme', { color: '#F43F5E', emissive: '#BE123C', emissiveIntensity: 0.6 }, opts)
  );
  exosomeBarrel.position.set(2.15, 1.15, 0);
  qcGrp.add(nxf1Particle, exosomeBarrel);
  parts.push({ partId: 'tx_nxf1_qc_export', group: qcGrp, explodeOffset: new THREE.Vector3(0.45, 0.35, 0) });

  const updateTimeline = (p: number, prm: CellularActivityParams) => {
    const activePol = prm.activePolymerase;
    pol1Grp.scale.setScalar(activePol === 'pol1' ? 1.24 : 0.78);
    pol3Grp.scale.setScalar(activePol === 'pol3' ? 1.24 : 0.78);
    pol2Grp.scale.setScalar(activePol === 'pol2' ? 1.16 : 0.85);

    pol2Grp.position.x = THREE.MathUtils.lerp(-1.8, 1.1, THREE.MathUtils.clamp(p / 0.82, 0, 1));
    m7gCap.visible = !prm.rnaQcFaulty && p >= 0.18;
    snRnpRing.rotation.z = p * Math.PI * 6;
    lariatLoop.visible = p >= 0.38 && p <= 0.84;
    lariatLoop.position.y = -1.05 - Math.sin(THREE.MathUtils.clamp((p - 0.38) / 0.4, 0, 1) * Math.PI) * 0.35;

    // Exon cassettes 2 & 3 respond live to Alternative Splicing checkboxes
    exonBeads.exon2.visible = prm.includedOptionalExons.exon2 !== false;
    exonBeads.exon3.visible = prm.includedOptionalExons.exon3 !== false;

    polyATail.visible = p >= 0.64;

    if (prm.rnaQcFaulty) {
      // Blocked at Nuclear Basket and diverted to Nuclear Exosome for decay
      nxf1Particle.visible = p >= 0.7;
      const exT = THREE.MathUtils.clamp((p - 0.7) / 0.3, 0, 1);
      nxf1Particle.position.set(
        THREE.MathUtils.lerp(1.8, 2.15, exT),
        THREE.MathUtils.lerp(-0.4, 1.15, exT),
        0
      );
      (nxf1Particle.material as THREE.MeshStandardMaterial).color.set('#F43F5E');
      exosomeBarrel.scale.setScalar(1.25);
    } else {
      nxf1Particle.visible = p >= 0.75;
      const outT = THREE.MathUtils.clamp((p - 0.75) / 0.25, 0, 1);
      nxf1Particle.position.set(THREE.MathUtils.lerp(1.9, 3.85, outT), -0.15, 0);
      (nxf1Particle.material as THREE.MeshStandardMaterial).color.set('#34D399');
      exosomeBarrel.scale.setScalar(0.8);
    }
  };

  return { parts, extraObjects, updateTimeline };
}

// =============================================================================
// P8: FULL G1–S–G2–M CELL CYCLE, NEBD DISASSEMBLY & ANIMAL VS PLANT CYTOKINESIS
// =============================================================================
export function buildP8CellCycleDynamics3D(opts: BuilderCommonOpts): AdvancedNuclear3DBundle {
  const parts: Built3DPartSpec[] = [];
  const extraObjects: THREE.Object3D[] = [];
  const isPlant = opts.cellKind === 'plant';

  // 1. Nuclear Envelope + P2 NPC Rings (Intact in G1/S/G2 -> NEBD 0% in Metaphase/Anaphase -> Rebuilt in Telophase)
  const envGrp = new THREE.Group();
  const envMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 28, 22),
    makeMat('lipid_bilayer', { color: '#4F46E5', transparent: true, opacity: 0.42, cutaway: true }, opts)
  );
  envGrp.add(envMesh);
  parts.push({ partId: 'nuc_envelope', group: envGrp, explodeOffset: new THREE.Vector3(0, 0.55, -0.3), shellFade: true, baseOpacity: 0.42 });

  const npcGrp = new THREE.Group();
  const npcMat = makeMat('protein_enzyme', { color: '#22D3EE' }, opts);
  [
    [1.75, 0, 0],
    [-1.75, 0, 0],
    [0, 1.75, 0],
    [0, -1.75, 0],
  ].forEach(([x, y, z]) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), npcMat);
    r.position.set(x, y, z);
    r.lookAt(0, 0, 0);
    npcGrp.add(r);
  });
  parts.push({ partId: 'nuc_pores', group: npcGrp, explodeOffset: new THREE.Vector3(0.45, 0.45, 0) });

  // 2. Organism-Specific Nuclear Lamina (Animal Lamin A/C/B vs Plant NMCP/CRWN)
  const lamGrp = new THREE.Group();
  const lamColor = isPlant ? '#10B981' : '#F59E0B';
  const lamMat = makeMat('structural_metal', { color: lamColor, transparent: true, opacity: 0.72 }, opts);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.028, 8, 32), lamMat);
    ring.rotation.y = (i / 4) * Math.PI;
    lamGrp.add(ring);
  }
  parts.push({
    partId: isPlant ? 'nuc_lamina_plant_analogs' : 'nuc_lamina',
    group: lamGrp,
    explodeOffset: new THREE.Vector3(0, -0.45, -0.3),
  });

  // 3. Interphase Chromatin + Mitotic Condensin Chromosomes + Centromeric Cohesin Rings
  const interphaseChromGrp = new THREE.Group();
  const fiber = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.85, 0.05, 84, 8, 3, 4),
    makeMat('nucleic_acid', { color: '#818CF8', transparent: true, opacity: 0.85 }, opts)
  );
  interphaseChromGrp.add(fiber);
  parts.push({ partId: 'nuc_chromatin', group: interphaseChromGrp, explodeOffset: new THREE.Vector3(0, 0, 0) });

  // 4 Paired X-Chromatids separating cleanly in Anaphase
  const chrPairGrp = new THREE.Group();
  const condensinGrp = new THREE.Group();
  const cohesinGrp = new THREE.Group();
  const leftChromatids: THREE.Mesh[] = [];
  const rightChromatids: THREE.Mesh[] = [];
  const cohesinRings: THREE.Mesh[] = [];
  const chrMat = makeMat('nucleic_acid', { color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.35 }, opts);
  const condMat = makeMat('protein_enzyme', { color: '#A78BFA', emissive: '#6D28D9', emissiveIntensity: 0.45 }, opts);
  const cohMat = makeMat('structural_metal', { color: '#FBBF24', emissive: '#B45309', emissiveIntensity: 0.6 }, opts);

  [-0.95, -0.32, 0.32, 0.95].forEach((yPos, idx) => {
    const cLeft = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.68, 8, 12), chrMat);
    cLeft.position.set(-0.08, yPos, idx % 2 === 0 ? 0.18 : -0.18);
    cLeft.rotation.z = 0.16;
    const cRight = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.68, 8, 12), chrMat);
    cRight.position.set(0.08, yPos, idx % 2 === 0 ? 0.18 : -0.18);
    cRight.rotation.z = -0.16;

    const condCore = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), condMat);
    condCore.position.set(0, yPos, idx % 2 === 0 ? 0.18 : -0.18);

    const cohRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 8, 16), cohMat);
    cohRing.rotation.y = Math.PI / 2;
    cohRing.position.set(0, yPos, idx % 2 === 0 ? 0.18 : -0.18);

    leftChromatids.push(cLeft);
    rightChromatids.push(cRight);
    cohesinRings.push(cohRing);
    chrPairGrp.add(cLeft, cRight);
    condensinGrp.add(condCore);
    cohesinGrp.add(cohRing);
  });
  parts.push({ partId: 'dyn_mitotic_chromatid_pair', group: chrPairGrp, explodeOffset: new THREE.Vector3(0, 0.25, 0.25) });
  parts.push({ partId: 'dyn_condensin_mitotic', group: condensinGrp, explodeOffset: new THREE.Vector3(0, 0.45, -0.2) });
  parts.push({ partId: 'dyn_cohesin_ring', group: cohesinGrp, explodeOffset: new THREE.Vector3(0, -0.45, 0.2) });

  // 4. Daughter Nuclei Reassembly Shells (Left & Right at Telophase)
  const daughterGrp = new THREE.Group();
  const dLeft = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 22, 18),
    makeMat('lipid_bilayer', { color: '#6366F1', transparent: true, opacity: 0.45 }, opts)
  );
  dLeft.position.set(-1.75, 0, 0);
  const dRight = dLeft.clone();
  dRight.position.set(1.75, 0, 0);
  daughterGrp.add(dLeft, dRight);
  parts.push({ partId: 'dyn_daughter_nuclei_reassembly', group: daughterGrp, explodeOffset: new THREE.Vector3(0, 0, 0), shellFade: true, baseOpacity: 0.45 });

  // 5. Animal-Specific vs Plant-Specific Spindle & Cytokinesis Assemblies
  let animalSpindleGrp: THREE.Group | null = null;
  let furrowRing: THREE.Mesh | null = null;
  let plantSpindleGrp: THREE.Group | null = null;
  let plantCellPlate: THREE.Mesh | null = null;
  let preprophaseBand: THREE.Mesh | null = null;

  if (!isPlant) {
    animalSpindleGrp = new THREE.Group();
    const poleMat = makeMat('structural_metal', { color: '#F59E0B', emissive: '#92400E', emissiveIntensity: 0.5 }, opts);
    const fiberMat = makeMat('protein_enzyme', { color: '#38BDF8', transparent: true, opacity: 0.55 }, opts);
    [-2.85, 2.85].forEach((px) => {
      const centA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 9), poleMat);
      centA.position.set(px, 0, 0);
      const centB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 9), poleMat);
      centB.rotation.z = Math.PI / 2;
      centB.position.set(px, 0.16, 0.12);
      animalSpindleGrp!.add(centA, centB);
    });
    [-0.95, -0.32, 0.32, 0.95].forEach((yPos) => {
      const mt = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([new THREE.Vector3(-2.85, 0, 0), new THREE.Vector3(0, yPos, 0), new THREE.Vector3(2.85, 0, 0)]),
          24,
          0.025,
          6,
          false
        ),
        fiberMat
      );
      animalSpindleGrp!.add(mt);
    });
    furrowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.085, 10, 32),
      makeMat('protein_enzyme', { color: '#F43F5E', emissive: '#9F1239', emissiveIntensity: 0.45 }, opts)
    );
    furrowRing.rotation.y = Math.PI / 2;
    animalSpindleGrp.add(furrowRing);
    parts.push({ partId: 'dyn_animal_spindle_centrosome', group: animalSpindleGrp, explodeOffset: new THREE.Vector3(0.5, 0.4, 0) });
  } else {
    plantSpindleGrp = new THREE.Group();
    const wallBox = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 4.2, 3.6),
      makeMat('peptidoglycan', { color: '#10B981', wireframe: true, transparent: true, opacity: 0.35 }, opts)
    );
    const wallGrp = new THREE.Group();
    wallGrp.add(wallBox);
    parts.push({ partId: 'cell_wall', group: wallGrp, explodeOffset: new THREE.Vector3(0, 0, -0.4) });

    // Broad acentriolar poles (no centrioles)
    const capMat = makeMat('protein_enzyme', { color: '#22C55E', transparent: true, opacity: 0.55 }, opts);
    [-2.75, 2.75].forEach((px) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 0.35, 16), capMat);
      cap.rotation.z = px < 0 ? -Math.PI / 2 : Math.PI / 2;
      cap.position.set(px, 0, 0);
      plantSpindleGrp!.add(cap);
    });
    preprophaseBand = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.075, 8, 32),
      makeMat('protein_enzyme', { color: '#FBBF24', emissive: '#B45309', emissiveIntensity: 0.5 }, opts)
    );
    preprophaseBand.rotation.y = Math.PI / 2;
    plantCellPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 0.14, 24),
      makeMat('peptidoglycan', { color: '#34D399', emissive: '#059669', emissiveIntensity: 0.55 }, opts)
    );
    plantCellPlate.rotation.z = Math.PI / 2;
    plantSpindleGrp.add(preprophaseBand, plantCellPlate);
    parts.push({ partId: 'dyn_plant_phragmoplast_poles', group: plantSpindleGrp, explodeOffset: new THREE.Vector3(0, 0.45, 0.3) });
  }

  const updateTimeline = (p: number) => {
    const phase = resolvePhaseFromProgress(p);
    const neVisible = phase.envelopeIntegrityPct > 0 && phase.id !== 'telophase_cytokinesis';
    envGrp.visible = neVisible;
    npcGrp.visible = neVisible;
    lamGrp.visible = neVisible;

    if (neVisible) {
      const neFrac = phase.envelopeIntegrityPct / 100;
      (envMesh.material as THREE.MeshStandardMaterial).opacity = 0.42 * neFrac;
      (lamMat as THREE.MeshStandardMaterial).opacity = 0.72 * neFrac;
      npcGrp.scale.setScalar(0.85 + 0.15 * neFrac);
    }

    const isInterphase = phase.id === 'g1' || phase.id === 's' || phase.id === 'g2';
    interphaseChromGrp.visible = isInterphase || phase.id === 'telophase_cytokinesis';
    interphaseChromGrp.scale.setScalar(phase.id === 's' ? 1.15 : 1.0);

    const isCondensed = !isInterphase;
    chrPairGrp.visible = isCondensed;
    condensinGrp.visible = isCondensed && phase.id !== 'telophase_cytokinesis';

    // Cohesin holds sister chromatids until Anaphase (Separase cleavage)
    const isSeparated = phase.id === 'anaphase' || phase.id === 'telophase_cytokinesis';
    cohesinGrp.visible = phase.id === 's' || phase.id === 'g2' || phase.id === 'prophase' || phase.id === 'prometaphase' || phase.id === 'metaphase';

    const sepShift =
      phase.id === 'anaphase'
        ? THREE.MathUtils.lerp(0.18, 1.68, THREE.MathUtils.clamp((p - 0.78) / 0.11, 0, 1))
        : phase.id === 'telophase_cytokinesis'
          ? 1.72
          : phase.id === 'metaphase'
            ? 0.08
            : 0.14;

    leftChromatids.forEach((c, idx) => {
      c.position.x = -sepShift;
      c.rotation.z = isSeparated ? -0.42 : 0.16;
      c.position.y = [-0.95, -0.32, 0.32, 0.95][idx] * (phase.id === 'metaphase' ? 0.9 : 1.0);
    });
    rightChromatids.forEach((c, idx) => {
      c.position.x = sepShift;
      c.rotation.z = isSeparated ? 0.42 : -0.16;
      c.position.y = [-0.95, -0.32, 0.32, 0.95][idx] * (phase.id === 'metaphase' ? 0.9 : 1.0);
    });

    daughterGrp.visible = phase.id === 'telophase_cytokinesis';
    if (daughterGrp.visible) {
      const reT = THREE.MathUtils.clamp((p - 0.89) / 0.11, 0.25, 1);
      dLeft.scale.setScalar(reT);
      dRight.scale.setScalar(reT);
    }

    if (animalSpindleGrp && furrowRing) {
      animalSpindleGrp.visible = !isInterphase || phase.id === 'g2';
      furrowRing.visible = phase.id === 'anaphase' || phase.id === 'telophase_cytokinesis';
      if (furrowRing.visible) {
        const pinch = phase.id === 'telophase_cytokinesis' ? THREE.MathUtils.lerp(0.92, 0.28, THREE.MathUtils.clamp((p - 0.89) / 0.11, 0, 1)) : 0.96;
        furrowRing.scale.setScalar(pinch);
      }
    }

    if (plantSpindleGrp && plantCellPlate && preprophaseBand) {
      preprophaseBand.visible = phase.id === 'g2' || phase.id === 'prophase';
      plantCellPlate.visible = phase.id === 'anaphase' || phase.id === 'telophase_cytokinesis';
      if (plantCellPlate.visible) {
        const plateGrow = phase.id === 'telophase_cytokinesis' ? THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.clamp((p - 0.89) / 0.11, 0, 1)) : 0.28;
        plantCellPlate.scale.set(1, plateGrow, plateGrow);
      }
    }
  };

  return { parts, extraObjects, updateTimeline };
}
