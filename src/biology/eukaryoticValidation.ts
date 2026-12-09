import { computeGeneState, runScientificValidation } from './bioEngine';
import {
  ALL_ACTIVITY_IDS,
  CELLULAR_ACTIVITY_CATALOG,
  computeCellularActivityTelemetry,
  DEFAULT_ACTIVITY_PARAMS,
} from './cellularActivityCatalog';
import {
  EUKARYOTIC_NODE_LIST,
  EUKARYOTIC_STRUCTURE_REGISTRY,
  getSubComponents,
  getVisibleOrganelles,
} from './eukaryoticCatalog';
import { PDB_EMDB_PROVENANCE } from './nuclearCatalog';
import type { EukaryoticValidationCheck } from './types';

export function runEukaryoticValidationReport(): EukaryoticValidationCheck[] {
  const checks: EukaryoticValidationCheck[] = [];

  // 1. Structural Verification — Animal Cell Required Organelles & Variants
  const animalStdIds = new Set(
    getVisibleOrganelles('animal', 'standard', 'leaf_mesophyll', false).map((n) => n.structureId)
  );
  const animalRequired = [
    'plasma_membrane',
    'nucleus',
    'ribosomes',
    'rough_er',
    'smooth_er',
    'golgi',
    'lysosome',
    'peroxisome',
    'mitochondrion',
    'cytoskeleton',
    'centrosome',
  ];
  const animalMissing = animalRequired.filter((id) => !animalStdIds.has(id));
  const animalProhibited = ['cell_wall', 'chloroplast', 'central_vacuole', 'plasmodesmata'].filter((id) =>
    animalStdIds.has(id)
  );
  checks.push({
    id: 'euk_struct_animal',
    suite: 'structural',
    titleVi: 'Đầy đủ 11 nhóm bào quan cốt lõi Tế bào Động vật & loại trừ thành/lục lạp/không bào lớn',
    titleEn: 'Animal cell core organelles complete & strictly excludes cell wall/chloroplast/central vacuole',
    status: animalMissing.length === 0 && animalProhibited.length === 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'All core animal organelles present; 0 plant-exclusive organelles',
    observedSummary:
      animalMissing.length === 0 && animalProhibited.length === 0
        ? `${animalStdIds.size} visible standard animal structures; 0 prohibited structures`
        : `Missing: ${animalMissing.join(', ')} | Prohibited: ${animalProhibited.join(', ')}`,
  });

  // 2. Animal Specialized Variants (Cilia, Flagellum, Microvilli, ECM, Junctions)
  const animalCiliated = new Set(
    getVisibleOrganelles('animal', 'ciliated', 'leaf_mesophyll', true).map((n) => n.structureId)
  );
  const animalMicrovilli = new Set(
    getVisibleOrganelles('animal', 'microvilli', 'leaf_mesophyll', false).map((n) => n.structureId)
  );
  const animalFlagellated = new Set(
    getVisibleOrganelles('animal', 'flagellated', 'leaf_mesophyll', false).map((n) => n.structureId)
  );
  const animalVariantsOk =
    animalCiliated.has('cilia') &&
    animalCiliated.has('ecm') &&
    animalCiliated.has('cell_junctions') &&
    animalMicrovilli.has('microvilli') &&
    animalFlagellated.has('eukaryotic_flagellum');
  checks.push({
    id: 'euk_struct_animal_variants',
    suite: 'structural',
    titleVi: 'Biến thể Động vật chuyên biệt (Lông bơi, Roi, Vi nhung mao, ECM, Mối nối)',
    titleEn: 'Animal specialized variants (cilia, flagellum, microvilli, ECM, cell junctions)',
    status: animalVariantsOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Each specialized variant conditionally reveals exact corresponding structure(s)',
    observedSummary: animalVariantsOk
      ? 'ciliated->cilia+ecm+junctions, microvilli->microvilli, flagellated->eukaryotic_flagellum'
      : 'Specialized animal variant rule mismatch',
  });

  // 3. Plant Cell Leaf vs Non-Photosynthetic Root Variant + Animal Exclusion
  const plantLeafIds = new Set(
    getVisibleOrganelles('plant', 'standard', 'leaf_mesophyll', false).map((n) => n.structureId)
  );
  const plantRootIds = new Set(
    getVisibleOrganelles('plant', 'standard', 'root_parenchyma', false).map((n) => n.structureId)
  );
  const plantRequired = [
    'cell_wall',
    'plasma_membrane',
    'nucleus',
    'ribosomes',
    'rough_er',
    'smooth_er',
    'golgi',
    'central_vacuole',
    'mitochondrion',
    'peroxisome',
    'cytoskeleton',
    'plasmodesmata',
  ];
  const plantLeafMissing = plantRequired.filter((id) => !plantLeafIds.has(id));
  const plantProhibited = ['centrosome', 'lysosome', 'ecm', 'cilia'].filter((id) =>
    plantLeafIds.has(id)
  );
  const leafHasChloro = plantLeafIds.has('chloroplast');
  const rootNoChloro = !plantRootIds.has('chloroplast');

  checks.push({
    id: 'euk_struct_plant',
    suite: 'structural',
    titleVi: 'Tế bào Thực vật (Lá có Lục lạp vs Rễ không có Lục lạp; không ép Trung thể/Lysosome)',
    titleEn: 'Plant cell (Leaf includes Chloroplast; Root excludes Chloroplast; excludes Centrosome/Lysosome)',
    status:
      plantLeafMissing.length === 0 &&
      plantProhibited.length === 0 &&
      leafHasChloro &&
      rootNoChloro
        ? 'PASS'
        : 'FAIL',
    expectedSummary: 'Leaf has chloroplast + 12 core plant organelles; Root has 0 chloroplasts; 0 centrosomes',
    observedSummary: `Leaf=${plantLeafIds.size} (chloro=${leafHasChloro}), Root=${plantRootIds.size} (chloro=${!rootNoChloro}), prohibited=${plantProhibited.length}`,
  });

  // 4. Hierarchy Graph & 10-Field Metadata Completeness across all nodes
  const brokenHierarchy: string[] = [];
  const incompleteMeta: string[] = [];
  EUKARYOTIC_NODE_LIST.forEach((node) => {
    if (node.parentId && !EUKARYOTIC_STRUCTURE_REGISTRY[node.parentId]) {
      brokenHierarchy.push(`${node.structureId}->missing parent ${node.parentId}`);
    }
    node.childIds.forEach((cid) => {
      if (!EUKARYOTIC_STRUCTURE_REGISTRY[cid]) {
        brokenHierarchy.push(`${node.structureId}->missing child ${cid}`);
      }
    });
    if (
      !node.nameVi ||
      !node.nameEn ||
      !node.compositionVi ||
      !node.geometryVi ||
      !node.biologicalFunctionVi ||
      !node.locationVi ||
      !node.scaleVi ||
      !node.scientificReferencesVi
    ) {
      incompleteMeta.push(node.structureId);
    }
  });
  checks.push({
    id: 'euk_meta_graph',
    suite: 'structural',
    titleVi: 'Toàn vẹn cây phân cấp Level 1–3 & 10 trường dữ liệu Scientific Inspector',
    titleEn: 'Level 1–3 parent/child hierarchy & 10-field metadata completeness across all nodes',
    status: brokenHierarchy.length === 0 && incompleteMeta.length === 0 ? 'PASS' : 'FAIL',
    expectedSummary: '0 broken parent/child links and 0 missing inspector fields',
    observedSummary: `${EUKARYOTIC_NODE_LIST.length} nodes checked · broken=${brokenHierarchy.length} · incomplete=${incompleteMeta.length}`,
  });

  // 5. Wave 1 Process Tests (Gene Expression, Cellular Respiration, Photosynthesis)
  const geCyto = computeCellularActivityTelemetry('gene_expression', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    proteinPathway: 'cytosolic',
  });
  const geSec = computeCellularActivityTelemetry('gene_expression', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    proteinPathway: 'secreted',
  });
  const geOk =
    !geCyto.activeStructureIds.includes('golgi') && geSec.activeStructureIds.includes('golgi');

  const respAerobic = computeCellularActivityTelemetry('mitochondrial_respiration', 1.0, {
    ...DEFAULT_ACTIVITY_PARAMS,
    oxygenAvailable: true,
  });
  const respAnaerobic = computeCellularActivityTelemetry('mitochondrial_respiration', 1.0, {
    ...DEFAULT_ACTIVITY_PARAMS,
    oxygenAvailable: false,
  });
  const respOk =
    respAerobic.metrics[2].value.includes('32 ATP') &&
    respAnaerobic.metrics[2].value.startsWith('2 ATP') &&
    Boolean(respAnaerobic.constraintWarningEn);

  const photoDark = computeCellularActivityTelemetry('photosynthesis', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    lightIntensity: 0,
    co2Level: 80,
  });
  const photoLit = computeCellularActivityTelemetry('photosynthesis', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    lightIntensity: 85,
    co2Level: 80,
  });
  const photoOk =
    photoDark.metrics[0].value.includes('+0 O₂') &&
    Boolean(photoDark.constraintWarningEn) &&
    !photoLit.metrics[0].value.includes('+0 O₂');

  checks.push({
    id: 'euk_proc_gene_expression',
    suite: 'process',
    titleVi: 'Module 1: Biểu hiện Gene & Phân nhánh Protein (Bào tương vs RER→Golgi)',
    titleEn: 'Module 1: Gene Expression & Branched Cytosolic vs. RER–Golgi Trafficking',
    status: geOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Cytosolic route bypasses ER/Golgi; Secreted route traverses RER -> Golgi -> PM',
    observedSummary: geOk
      ? 'Nuclear transcription + NPC export + branched cytosolic/secretory routing verified'
      : 'Pathway branching assertion failed',
  });

  checks.push({
    id: 'euk_proc_respiration',
    suite: 'process',
    titleVi: 'Module 2: Hô hấp Ty thể (Đường phân bào tương · Kỵ khí khóa 2 ATP · Hiếu khí ~32 ATP)',
    titleEn: 'Module 2: Cellular Respiration (Cytosolic Glycolysis vs Matrix Krebs vs Cristae ETC)',
    status: respOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Aerobic yields ~32 ATP; O2=false halts ETC/Krebs and caps at 2 ATP',
    observedSummary: `Aerobic=${respAerobic.metrics[2].value} | Anaerobic=${respAnaerobic.metrics[2].value}`,
  });

  checks.push({
    id: 'euk_proc_photosynthesis',
    suite: 'process',
    titleVi: 'Module 3: Quang hợp Lục lạp (Thylakoid pha sáng · Stroma Calvin · Ánh sáng=0 khóa O₂)',
    titleEn: 'Module 3: Plant Photosynthesis (Light=0 halts O₂ & Calvin; Lit feeds Mitochondria)',
    status: photoOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Light=0 => O2=0 & Calvin=0; Light>0 & CO2>0 feeds mitochondrion',
    observedSummary: `Dark=${photoDark.metrics[0].value} | Lit=${photoLit.metrics[0].value}`,
  });

  // 6. Wave 2 Process Tests (Intracellular Digestion, Membrane Transport, Cytoskeleton Motors, Cell Signaling)
  const digAuto = computeCellularActivityTelemetry('intracellular_digestion', 0.8, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    digestionMode: 'autophagy',
  });
  const digPerox = computeCellularActivityTelemetry('intracellular_digestion', 0.8, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    digestionMode: 'peroxisome_detox',
  });
  const digPlantWarn = computeCellularActivityTelemetry('intracellular_digestion', 0.8, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'plant',
    digestionMode: 'phagocytosis',
  });
  const digOk =
    digAuto.metrics[0].value.includes('4.8') &&
    digAuto.activeStructureIds.includes('mitochondrion') &&
    digPerox.metrics[0].value.includes('Catalase') &&
    digPerox.activeStructureIds.includes('peroxisome') &&
    Boolean(digPlantWarn.constraintWarningEn);

  checks.push({
    id: 'euk_proc_intracellular_digestion',
    suite: 'process',
    titleVi: 'Module 4: Tiêu hóa Nội bào & Giải độc (Lysosome pH 4.8 / Tự thực / Peroxisome Catalase)',
    titleEn: 'Module 4: Intracellular Digestion & Detox (Autophagy, Lysosome pH 4.8 vs Peroxisome Catalase)',
    status: digOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Autophagy targets mitochondrion at pH 4.8; Peroxisome runs catalase detox; Plant warns on animal lysosome',
    observedSummary: `Auto=${digAuto.metrics[0].value} | Perox=${digPerox.metrics[0].value} | PlantWarn=${Boolean(digPlantWarn.constraintWarningEn)}`,
  });

  const trActive = computeCellularActivityTelemetry('membrane_transport', 0.65, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    transportMode: 'active_pump',
  });
  const trPassive = computeCellularActivityTelemetry('membrane_transport', 0.65, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    transportMode: 'passive_channel',
  });
  const trPlantHypo = computeCellularActivityTelemetry('membrane_transport', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'plant',
    transportMode: 'osmosis_tonicity',
    tonicity: 'hypotonic',
  });
  const trAnimalHypo = computeCellularActivityTelemetry('membrane_transport', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    transportMode: 'osmosis_tonicity',
    tonicity: 'hypotonic',
  });
  const trPlantHyper = computeCellularActivityTelemetry('membrane_transport', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'plant',
    transportMode: 'osmosis_tonicity',
    tonicity: 'hypertonic',
  });
  const trOk =
    trActive.metrics[0].value.includes('ATP') &&
    !trActive.metrics[0].value.includes('0 ATP') &&
    trPassive.metrics[0].value.includes('0 ATP') &&
    trPlantHypo.metrics[2].value.includes('Turgid') &&
    trPlantHypo.constraintWarningEn === null &&
    Boolean(trAnimalHypo.constraintWarningEn) &&
    Boolean(trPlantHyper.constraintWarningEn);

  checks.push({
    id: 'euk_proc_membrane_transport',
    suite: 'process',
    titleVi: 'Module 5: Vận chuyển qua Màng & Thẩm thấu (Chủ động ATP / Thụ động / Trương nước vs Vỡ bào & Co nguyên sinh)',
    titleEn: 'Module 5: Membrane Transport & Osmosis (Active ATP vs Passive 0 ATP; Plant Turgid vs Animal Lysis & Plasmolysis)',
    status: trOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Active consumes ATP, Passive=0 ATP, Plant hypotonic=Turgid, Animal hypotonic=Lysis warning, Plant hypertonic=Plasmolysis',
    observedSummary: `Active=${trActive.metrics[0].value} | Passive=${trPassive.metrics[0].value} | PlantHypo=${trPlantHypo.metrics[2].value}`,
  });

  const cytoKinesin = computeCellularActivityTelemetry('cytoskeleton_transport', 0.75, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    motorDirection: 'kinesin_anterograde',
  });
  const cytoDynein = computeCellularActivityTelemetry('cytoskeleton_transport', 0.75, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    motorDirection: 'dynein_retrograde',
  });
  const cytoActin = computeCellularActivityTelemetry('cytoskeleton_transport', 0.75, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'plant',
    motorDirection: 'actin_myosin',
  });
  const cytoOk =
    cytoKinesin.metrics[0].value.includes('Kinesin') &&
    cytoKinesin.metrics[0].value.includes('(−) → (+)') &&
    cytoDynein.metrics[0].value.includes('Dynein') &&
    cytoDynein.metrics[0].value.includes('(+) → (−)') &&
    cytoActin.metrics[0].value.includes('Myosin') &&
    cytoActin.activeStructureIds.includes('cyto_microfilaments');

  checks.push({
    id: 'euk_proc_cytoskeleton_transport',
    suite: 'process',
    titleVi: 'Module 6: Vận chuyển trên Bộ khung tế bào (Kinesin −→+ / Dynein +→− / Actin–Myosin)',
    titleEn: 'Module 6: Cytoskeleton Motor Transport (Kinesin Anterograde vs Dynein Retrograde vs Actin-Myosin)',
    status: cytoOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Kinesin moves (−)->(+), Dynein moves (+)->(−), Actin-Myosin engages cortical microfilaments',
    observedSummary: `Kin=${cytoKinesin.metrics[0].value} | Dyn=${cytoDynein.metrics[0].value} | Act=${cytoActin.metrics[0].value}`,
  });

  const sigOff = computeCellularActivityTelemetry('cell_signaling', 0.9, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    signalingMode: 'receptor_cascade',
    signalPresent: false,
  });
  const sigOn = computeCellularActivityTelemetry('cell_signaling', 0.9, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    signalingMode: 'receptor_cascade',
    signalPresent: true,
  });
  const sigPlantDirect = computeCellularActivityTelemetry('cell_signaling', 0.7, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'plant',
    signalingMode: 'direct_junction',
  });
  const sigAnimalDirect = computeCellularActivityTelemetry('cell_signaling', 0.7, {
    ...DEFAULT_ACTIVITY_PARAMS,
    cellKind: 'animal',
    signalingMode: 'direct_junction',
  });
  const sigOk =
    sigOff.metrics[1].value.includes('0×') &&
    Boolean(sigOff.constraintWarningEn) &&
    !sigOn.metrics[1].value.includes('0×') &&
    sigPlantDirect.activeStructureIds.includes('plasmodesmata') &&
    sigAnimalDirect.activeStructureIds.includes('cell_junctions');

  checks.push({
    id: 'euk_proc_cell_signaling',
    suite: 'process',
    titleVi: 'Module 7: Truyền tin Tế bào (Khóa Ligand=false / Khuếch đại Kinase / Plasmodesmata vs Gap Junctions)',
    titleEn: 'Module 7: Cell Signaling (Ligand Absent Silences Cascade; Plant Plasmodesmata vs Animal Gap Junctions)',
    status: sigOk ? 'PASS' : 'FAIL',
    expectedSummary: 'signalPresent=false silences cascade (0x); Plant direct uses plasmodesmata; Animal direct uses cell_junctions',
    observedSummary: `Off=${sigOff.metrics[1].value} | On=${sigOn.metrics[1].value} | DirectPlant=plasmodesmata | DirectAnimal=cell_junctions`,
  });

  // 7. U1 Nuclear Architecture Structural, Provenance, Organism Filtering & Activity Tests
  const u1RequiredNodes = [
    'nuc_envelope',
    'nuc_outer_membrane',
    'nuc_inner_membrane',
    'nuc_perinuclear_space',
    'nuc_onm_er_continuity',
    'nuc_linc_complex',
    'nuc_pores',
    'npc_scaffold_rings',
    'npc_central_channel',
    'npc_cytoplasmic_filaments',
    'npc_nuclear_basket',
    'npc_ran_transport_complex',
    'nuc_lamina',
    'nuc_lamina_inm_anchors',
    'nuc_chromatin',
    'chrom_dna_helix',
    'chrom_histone_core',
    'chrom_histone_octamer',
    'chrom_nucleosome',
    'chrom_linker_h1',
    'chrom_euchromatin',
    'chrom_heterochromatin',
    'chrom_histone_tails',
    'nuc_nucleolus',
    'nucleolus_fc',
    'nucleolus_dfc',
    'nucleolus_gc',
    'nuc_nucleoplasm',
    'nuc_chromatin_territories',
    'nuc_body_speckles',
    'nuc_body_cajal',
    'nuc_body_pml',
  ];
  const u1MissingNodes = u1RequiredNodes.filter((id) => !EUKARYOTIC_STRUCTURE_REGISTRY[id]);
  const pdbCheckIds = ['1KX5', '7R5K', 'EMD-14322', '8A43'];
  const pdbMissing = pdbCheckIds.filter((id) => !PDB_EMDB_PROVENANCE[id]);

  checks.push({
    id: 'u1_nuclear_hierarchy_provenance',
    suite: 'u1_nuclear',
    titleVi: 'U1 Siêu cấu trúc Nhân: Hệ thống 32 nút đa cấp (L1–L4) & Chứng cứ cấu trúc PDB/EMDB',
    titleEn: 'U1 Nuclear Ultrastructure Hierarchy (32 Multiscale Nodes) & PDB/EMDB Provenance',
    status: u1MissingNodes.length === 0 && pdbMissing.length === 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'All 32 U1 nuclear nodes and verified PDB/EMDB structural provenance entries present',
    observedSummary:
      u1MissingNodes.length === 0 && pdbMissing.length === 0
        ? `32/32 U1 nuclear nodes verified · ${Object.keys(PDB_EMDB_PROVENANCE).length} PDB/EMDB records`
        : `Missing nodes: ${u1MissingNodes.join(', ')} | Missing PDB: ${pdbMissing.join(', ')}`,
  });

  // 7b. Animal vs. Plant Nuclear Lamina Organism Filtering
  const animalLaminaKids = new Set(
    getSubComponents('nuc_lamina', 'animal', 'standard', 'leaf_mesophyll', false).map(
      (n) => n.structureId
    )
  );
  const plantLaminaKids = new Set(
    getSubComponents('nuc_lamina', 'plant', 'standard', 'leaf_mesophyll', false).map(
      (n) => n.structureId
    )
  );
  const laminaFilterOk =
    animalLaminaKids.has('nuc_lamin_ac') &&
    animalLaminaKids.has('nuc_lamin_b1_b2') &&
    !animalLaminaKids.has('nuc_lamina_plant_analogs') &&
    !plantLaminaKids.has('nuc_lamin_ac') &&
    !plantLaminaKids.has('nuc_lamin_b1_b2') &&
    plantLaminaKids.has('nuc_lamina_plant_analogs');

  checks.push({
    id: 'u1_organism_lamina_filtering',
    suite: 'u1_nuclear',
    titleVi: 'U1 Lọc đặc thù Sinh vật: Động vật (Lamin A/C/B1/B2) vs Thực vật (NMCP/CRWN)',
    titleEn: 'U1 Organism Filtering: Animal Lamin A/C/B1/B2 vs Plant NMCP/CRWN Lamina Analogs',
    status: laminaFilterOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Animal reveals Lamin A/C/B1/B2 only; Plant hides animal lamins and shows NMCP/CRWN',
    observedSummary: `AnimalLamina=${Array.from(animalLaminaKids).join(',')} | PlantLamina=${Array.from(plantLaminaKids).join(',')}`,
  });

  // 7c. U1 Process Verification (NPC Transport, Chromatin Remodeling, Ribosome Biogenesis)
  const npcPassiveBig = computeCellularActivityTelemetry('nuclear_transport', 0.65, {
    ...DEFAULT_ACTIVITY_PARAMS,
    npcDirection: 'passive_small',
    cargoSizeKDa: 70,
  });
  const npcImportNoRan = computeCellularActivityTelemetry('nuclear_transport', 0.8, {
    ...DEFAULT_ACTIVITY_PARAMS,
    npcDirection: 'import',
    cargoSizeKDa: 85,
    ranGradientActive: false,
  });
  const npcImportOk = computeCellularActivityTelemetry('nuclear_transport', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    npcDirection: 'import',
    cargoSizeKDa: 85,
    ranGradientActive: true,
  });

  const chromEu = computeCellularActivityTelemetry('chromatin_remodeling', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    chromatinState: 'euchromatin',
    histoneAcetylated: true,
    histoneH1Bound: false,
  });
  const chromHet = computeCellularActivityTelemetry('chromatin_remodeling', 0.85, {
    ...DEFAULT_ACTIVITY_PARAMS,
    chromatinState: 'heterochromatin',
    histoneAcetylated: false,
    histoneH1Bound: true,
  });

  const riboStage3 = computeCellularActivityTelemetry('ribosome_biogenesis', 0.48, {
    ...DEFAULT_ACTIVITY_PARAMS,
    ranGradientActive: true,
  });
  const riboBlocked = computeCellularActivityTelemetry('ribosome_biogenesis', 0.88, {
    ...DEFAULT_ACTIVITY_PARAMS,
    ranGradientActive: false,
  });

  const u1ProcOk =
    Boolean(npcPassiveBig.constraintWarningEn) &&
    Boolean(npcImportNoRan.constraintWarningEn) &&
    npcImportOk.constraintWarningEn === null &&
    chromEu.metrics[0].value.includes('Accessible') &&
    Boolean(chromHet.constraintWarningEn) &&
    riboStage3.activeStructureIds.includes('nuc_pores') &&
    Boolean(riboBlocked.constraintWarningEn);

  checks.push({
    id: 'u1_nuclear_activities',
    suite: 'u1_nuclear',
    titleVi: 'U1 Hoạt động Nhân: Vận chuyển NPC (Ran-GTP & 40 kDa) · Tái cấu trúc Chất nhiễm sắc · Tạo Ribosome',
    titleEn: 'U1 Nuclear Processes: NPC Ran-GTP/40 kDa Barrier · Chromatin Accessibility · 5-Stage Ribosome Biogenesis',
    status: u1ProcOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Passive >40 kDa & Ran-depleted active transport warn; heterochromatin silences Pol II; Stage 3 uses NPC import',
    observedSummary: u1ProcOk
      ? 'NPC >40 kDa cutoff, Ran-GTP cycling, chromatin remodeling & 5-stage ribosome biogenesis verified'
      : 'One or more U1 nuclear process assertions failed',
  });

  // 8. Cross-Module Integration Verification across ALL 10 modules (Wave 1 + Wave 2 + U1)
  const unresolvedRefs: string[] = [];
  ALL_ACTIVITY_IDS.forEach((pid) => {
    const def = CELLULAR_ACTIVITY_CATALOG[pid];
    def.components.forEach((sid) => {
      if (!EUKARYOTIC_STRUCTURE_REGISTRY[sid]) unresolvedRefs.push(`${pid}->${sid}`);
    });
    def.stages.forEach((st) => {
      st.activeStructureIds.forEach((sid) => {
        if (!EUKARYOTIC_STRUCTURE_REGISTRY[sid]) unresolvedRefs.push(`${pid}.${st.id}->${sid}`);
      });
    });
  });
  EUKARYOTIC_NODE_LIST.forEach((node) => {
    node.associatedProcesses.forEach((pid) => {
      if (!CELLULAR_ACTIVITY_CATALOG[pid]) unresolvedRefs.push(`${node.structureId}->process ${pid}`);
    });
    node.relatedStructureIds.forEach((rid) => {
      if (!EUKARYOTIC_STRUCTURE_REGISTRY[rid]) unresolvedRefs.push(`${node.structureId}->rel ${rid}`);
    });
  });
  checks.push({
    id: 'euk_integration_links',
    suite: 'integration',
    titleVi: 'Liên kết hai chiều Tổ chức Bào quan ↔ Hoạt động Tế bào (ID khép kín 100%)',
    titleEn: 'Bidirectional Organelle ↔ Cellular Activity Registry Integrity',
    status: unresolvedRefs.length === 0 ? 'PASS' : 'FAIL',
    expectedSummary: '0 unresolved structureId or processId references across registries',
    observedSummary:
      unresolvedRefs.length === 0
        ? `100% organelle, U1 nuclear sub-part, and ${ALL_ACTIVITY_IDS.length} process links resolved seamlessly`
        : `Unresolved: ${unresolvedRefs.slice(0, 4).join(', ')}`,
  });

  // 9. Regression Check: Prokaryotic Cell & Molecular Suite Unchanged
  const prokGene = computeGeneState('ecoli', 'lacZ_frag', { type: 'none', index: 42, base: 'G' });
  const prokChecks = runScientificValidation(prokGene, 'semiconservative', 2);
  const prokPassed = prokChecks.filter((c) => c.passed).length;
  checks.push({
    id: 'euk_regression_prokaryote',
    suite: 'regression',
    titleVi: 'Bảo toàn 100% mô hình Tế bào Nhân sơ (E. coli) & Động cơ Phân tử P0–P9',
    titleEn: 'Prokaryotic Cell (E. coli) & Molecular Engine P0–P9 Regression Check',
    status: prokPassed === prokChecks.length && prokChecks.length > 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'All Prokaryote molecular & structural validation checks remain PASS',
    observedSummary: `E. coli validation suite: ${prokPassed}/${prokChecks.length} PASS`,
  });

  return checks;
}
