import assert from 'node:assert/strict';
import { existsSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CHEMICAL_INTERACTION_CATEGORIES,
  PHYSICAL_INTERACTION_CATEGORIES,
  getAllInteractionCategories,
} from '../src/chemistry/interactionStudio/categoriesCatalog.ts';
import { SCIENTIFIC_CONSTANTS_REGISTRY } from '../src/chemistry/interactionStudio/constantsRegistry.ts';
import { SCIENTIFIC_EQUATIONS_REGISTRY } from '../src/chemistry/interactionStudio/equationsRegistry.ts';
import {
  INITIAL_EXPERIMENT_RECORDS,
  SUPPLEMENTARY_CHEMICAL_ENTITIES,
} from '../src/chemistry/interactionStudio/experimentsSeed.ts';
import {
  filterExperiments,
  hydrateExperimentRecord,
  validateExperimentRecord,
  validateInteractionStudioSystem,
} from '../src/chemistry/interactionStudio/validation.ts';
import { createInitialReactionChamberDatabase } from '../src/chemistry/reactionChamber/seedDataset.ts';
import { ReactionChamberStore } from '../server/reactionChamber/reactionChamberStore.ts';
import { InteractionStudioStore } from '../server/interactionStudio/interactionStudioStore.ts';
import {
  getReferenceIntegrationStatuses,
  lookupExternalScientificReference,
} from '../server/interactionStudio/referenceAdapters.ts';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS  ${name}`);
}

async function main() {
  const rcDb = createInitialReactionChamberDatabase();

  await check('Catalog contains 12 Physical and 12 Chemical Interaction categories with required metadata', () => {
    assert.equal(PHYSICAL_INTERACTION_CATEGORIES.length, 12);
    assert.equal(CHEMICAL_INTERACTION_CATEGORIES.length, 12);

    for (const cat of PHYSICAL_INTERACTION_CATEGORIES) {
      assert.equal(cat.domain, 'PHYSICAL');
      assert.ok(cat.name.length > 0);
      assert.ok(cat.scientificDefinition.length > 10);
      assert.ok(cat.mechanismDescription.length > 10);
      assert.ok(cat.equationIds.length > 0);
      assert.ok(cat.parametersAndUnits.length > 0);
      assert.ok(cat.observablePhenomena.length > 0);
      assert.ok(cat.suggestedVisualizationType.length > 5);
      assert.ok(cat.referenceIds.length > 0);
      assert.ok(cat.modelLimitations.length > 0);
    }

    for (const cat of CHEMICAL_INTERACTION_CATEGORIES) {
      assert.equal(cat.domain, 'CHEMICAL');
      assert.ok(cat.name.length > 0);
      assert.ok(cat.scientificDefinition.length > 10);
      assert.ok(cat.mechanismDescription.length > 10);
      assert.ok(cat.balancedEquationExample && cat.balancedEquationExample.length > 3);
      assert.ok(cat.conditionsSummary && cat.conditionsSummary.length > 5);
      assert.ok(cat.observableChanges && cat.observableChanges.length > 0);
      assert.ok(cat.referenceIds.length > 0);
      assert.ok(cat.modelLimitations.length > 0);
    }
  });

  await check('Initial 12 experiment records (P-001..P-006, C-001..C-006) pass schema, cross-ref, and anti-duplication audits', () => {
    assert.equal(INITIAL_EXPERIMENT_RECORDS.length, 12);
    const ids = INITIAL_EXPERIMENT_RECORDS.map((e) => e.id).sort();
    assert.deepEqual(ids, [
      'C-001',
      'C-002',
      'C-003',
      'C-004',
      'C-005',
      'C-006',
      'P-001',
      'P-002',
      'P-003',
      'P-004',
      'P-005',
      'P-006',
    ]);

    const systemReport = validateInteractionStudioSystem(
      {
        schemaVersion: 'p1-1.0.0',
        updatedAt: '2026-12-15T00:00:00.000Z',
        experiments: [...INITIAL_EXPERIMENT_RECORDS],
        supplementaryEntities: [...SUPPLEMENTARY_CHEMICAL_ENTITIES],
        validationRecords: [],
        customCategories: [],
        cachedReferences: [],
      },
      rcDb
    );

    assert.equal(systemReport.constantIntegrity.passed, true);
    assert.equal(systemReport.constantIntegrity.avogadroAlignedWithRadiationData, true);
    assert.equal(systemReport.equationIntegrity.passed, true);
    assert.equal(systemReport.antiDuplicationCheck.passed, true);
    assert.equal(systemReport.antiDuplicationCheck.duplicatedFromReactionChamber.length, 0);

    for (const val of systemReport.experimentValidations) {
      assert.notEqual(
        val.overallStatus,
        'FAILED',
        `Experiment ${val.experimentId} failed validation: ${JSON.stringify(val.checks)}`
      );
      assert.equal(val.duplicateIssueCount, 0);
    }
  });

  await check('Honest validation status distinguishes complete P-004 from incomplete P-006 / C-006', () => {
    const p004 = INITIAL_EXPERIMENT_RECORDS.find((e) => e.id === 'P-004')!;
    const p006 = INITIAL_EXPERIMENT_RECORDS.find((e) => e.id === 'P-006')!;
    const c006 = INITIAL_EXPERIMENT_RECORDS.find((e) => e.id === 'C-006')!;

    const ctx = {
      reactionChamberDb: rcDb,
      supplementaryEntities: SUPPLEMENTARY_CHEMICAL_ENTITIES,
      allExperiments: INITIAL_EXPERIMENT_RECORDS,
    };

    const val004 = validateExperimentRecord(p004, ctx);
    const val006 = validateExperimentRecord(p006, ctx);
    const valC006 = validateExperimentRecord(c006, ctx);

    assert.equal(val004.overallStatus, 'PASSED');
    assert.equal(val006.overallStatus, 'WARNING');
    assert.equal(p006.accuracyLevel, 'UNVALIDATED');
    assert.equal(p006.publicationStatus, 'DRAFT');
    assert.ok(val006.missingDataCount >= 2);
    assert.equal(valC006.overallStatus, 'WARNING');
  });

  await check('Duplicate detection flags duplicate experiment ID or slug collisions', () => {
    const p001 = INITIAL_EXPERIMENT_RECORDS.find((e) => e.id === 'P-001')!;
    const dup = { ...p001, title: 'Duplicate Copy' };
    const val = validateExperimentRecord(dup, {
      reactionChamberDb: rcDb,
      supplementaryEntities: SUPPLEMENTARY_CHEMICAL_ENTITIES,
      allExperiments: [...INITIAL_EXPERIMENT_RECORDS, dup],
    });
    assert.equal(val.overallStatus, 'FAILED');
    assert.ok(val.duplicateIssueCount >= 2);
  });

  await check('Hydration resolves ReactionChamber compounds, presets, and atomic entities without duplication', () => {
    const c001 = INITIAL_EXPERIMENT_RECORDS.find((e) => e.id === 'C-001')!;
    const hydrated = hydrateExperimentRecord(c001, {
      reactionChamberDb: rcDb,
      supplementaryEntities: SUPPLEMENTARY_CHEMICAL_ENTITIES,
    });
    assert.ok(hydrated.categoryMeta);
    assert.equal(hydrated.resolvedEntities.length, 4);
    for (const ent of hydrated.resolvedEntities) {
      assert.equal(ent.resolvedSource, 'reaction_chamber');
      assert.ok(ent.canonicalId?.startsWith('cmp_'));
    }
    const water = hydrated.resolvedEntities.find((e) => e.canonicalId === 'cmp_h2o')!;
    assert.equal(water.has3DCoordinates, true);
    assert.equal(water.pubchemCid, 962);
  });

  await check('Search and multi-facet filtering locate experiments accurately', () => {
    const byFormula = filterExperiments(INITIAL_EXPERIMENT_RECORDS, { q: 'AgCl' });
    assert.equal(byFormula.total, 1);
    assert.equal(byFormula.items[0].id, 'C-002');

    const byCrossDomain = filterExperiments(INITIAL_EXPERIMENT_RECORDS, { domain: 'CROSS_DOMAIN' });
    assert.equal(byCrossDomain.total, 1);
    assert.equal(byCrossDomain.items[0].id, 'C-004');

    const byMech = filterExperiments(INITIAL_EXPERIMENT_RECORDS, { mechanism: 'proton' });
    assert.ok(byMech.items.some((e) => e.id === 'C-001'));
    assert.ok(byMech.items.some((e) => e.id === 'C-005'));
  });

  await check('P2-P5 compatibility fields exist on all 12 experiments without pretending simulation exists', () => {
    for (const exp of INITIAL_EXPERIMENT_RECORDS) {
      assert.ok(exp.visualizationRequirements.timelineConfigRef.length > 0);
      assert.ok(exp.visualizationRequirements.interactionStages.length >= 2);
      assert.ok(exp.visualizationRequirements.layerVisibilityDefaults.length >= 2);
      assert.ok(exp.visualizationRequirements.placeholderNotice.toLowerCase().includes('p2'));
      assert.ok(exp.analysisRequirements.conservationChecks.length >= 1);
      assert.ok(exp.changeHistory.length >= 1);
    }
  });

  await check('Store supports isolated persistence, category extensibility, and experiment versioning', () => {
    const tmpRcPath = path.join(os.tmpdir(), `rc-test-${Date.now()}.json`);
    const tmpIsPath = path.join(os.tmpdir(), `is-test-${Date.now()}.json`);
    try {
      const rcStore = new ReactionChamberStore(tmpRcPath);
      const isStore = new InteractionStudioStore(rcStore, tmpIsPath);

      const summary = isStore.getOverviewSummary();
      assert.equal(summary.counts.physicalCategories, 12);
      assert.equal(summary.counts.chemicalCategories, 12);
      assert.equal(summary.counts.experiments, 12);
      assert.equal(summary.integritySummary.antiDuplicationPassed, true);

      // Test extensible category registration
      const customCatRes = isStore.registerCustomCategory({
        id: 'cat_phys_custom_test',
        slug: 'custom-test-category',
        order: 99,
        domain: 'PHYSICAL',
        name: 'Custom Acoustic Cavitation Test',
        scientificDefinition: 'Test extensible category registration.',
        mechanismDescription: 'Acoustic pressure oscillations.',
        equationIds: ['eq_thermal_kinetic_energy'],
        parametersAndUnits: [{ name: 'Pressure', symbol: 'p', unit: 'Pa' }],
        observablePhenomena: ['Bubble collapse'],
        suggestedVisualizationType: '2.5D bubble radius',
        referenceIds: ['ref_iupac_goldbook'],
        modelLimitations: ['Test only'],
        extensibleTags: ['custom'],
      });
      assert.equal(customCatRes.ok, true);
      assert.equal(isStore.getCategories('PHYSICAL').length, 13);

      // Test duplicate rejection
      const dupCatRes = isStore.registerCustomCategory(customCatRes.category!);
      assert.equal(dupCatRes.ok, false);

      // Test experiment version bumping
      const verRes = isStore.updateExperimentVersionAndStatus({
        experimentId: 'P-004',
        author: 'Test Reviewer',
        changeSummary: 'Reviewed CODATA 2022 Coulomb parameters.',
        publicationStatus: 'APPROVED',
      });
      assert.equal(verRes.ok, true);
      assert.equal(verRes.experiment?.version, '1.0.1');
      assert.equal(verRes.experiment?.publicationStatus, 'APPROVED');
      assert.equal(verRes.experiment?.changeHistory.length, 2);
    } finally {
      if (existsSync(tmpRcPath)) unlinkSync(tmpRcPath);
      if (existsSync(tmpIsPath)) unlinkSync(tmpIsPath);
    }
  });

  await check('Reference layer returns cached IUPAC definitions and truthful UNAVAILABLE_IN_RUNTIME for RDKit/Cantera/OpenMM', async () => {
    const statuses = getReferenceIntegrationStatuses();
    const rdkit = statuses.find((s) => s.sourceType === 'rdkit');
    const cantera = statuses.find((s) => s.sourceType === 'cantera');
    const openmm = statuses.find((s) => s.sourceType === 'openmm');
    assert.equal(rdkit?.integrationStatus, 'UNAVAILABLE_IN_RUNTIME');
    assert.equal(cantera?.integrationStatus, 'UNAVAILABLE_IN_RUNTIME');
    assert.equal(openmm?.integrationStatus, 'UNAVAILABLE_IN_RUNTIME');

    const iupacFirst = await lookupExternalScientificReference('iupac', 'hydrogen bond');
    assert.equal(iupacFirst.ok, true);
    assert.equal(iupacFirst.cached, false);
    assert.ok(iupacFirst.items.length >= 1);

    const iupacSecond = await lookupExternalScientificReference('iupac', 'hydrogen bond');
    assert.equal(iupacSecond.ok, true);
    assert.equal(iupacSecond.cached, true);

    const rdkitLookup = await lookupExternalScientificReference('rdkit', 'CCO');
    assert.equal(rdkitLookup.ok, false);
    assert.equal(rdkitLookup.integrationStatus, 'UNAVAILABLE_IN_RUNTIME');

    // Ensure registry helpers cover all constants & equations
    assert.ok(SCIENTIFIC_CONSTANTS_REGISTRY.length >= 15);
    assert.ok(SCIENTIFIC_EQUATIONS_REGISTRY.length >= 14);
    assert.equal(getAllInteractionCategories().length, 24);
  });

  console.log(`\nALL ${passed} P1 INTERACTION STUDIO TESTS PASSED.`);
}

void main();
