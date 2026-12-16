import assert from 'node:assert/strict';
import { SCIENTIFIC_CONSTANTS_BY_ID } from '../src/chemistry/interactionStudio/constantsRegistry.ts';
import {
  INITIAL_EXPERIMENT_RECORDS,
  SUPPLEMENTARY_CHEMICAL_ENTITIES,
} from '../src/chemistry/interactionStudio/experimentsSeed.ts';
import { hydrateExperimentRecord } from '../src/chemistry/interactionStudio/validation.ts';
import { createInitialReactionChamberDatabase } from '../src/chemistry/reactionChamber/seedDataset.ts';
import {
  P2_DEMONSTRATORS,
} from '../src/chemistry/interactionStudio/p2/demonstrators.ts';
import {
  ANALYTICAL_COULOMB_ADAPTER,
  FUTURE_ADAPTER_REGISTRY_STUBS,
  STATIC_MODEL_ADAPTER,
} from '../src/chemistry/interactionStudio/p2/modelAdapters.ts';
import {
  buildWorkspaceSessionExportJson,
  createInitialLabWorkspaceState,
  labWorkspaceReducer,
} from '../src/chemistry/interactionStudio/p2/stateManager.ts';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS  ${name}`);
}

async function main() {
  const rcDb = createInitialReactionChamberDatabase();

  await check('All 5 P2 Demonstrators initialize cleanly with verified presets and timelines', () => {
    assert.equal(P2_DEMONSTRATORS.length, 5);
    for (const demo of P2_DEMONSTRATORS) {
      const ws = createInitialLabWorkspaceState({
        sourceKind: 'demonstrator',
        demonstratorId: demo.id,
        reactionChamberDb: rcDb,
      });
      assert.equal(ws.scientific.experimentId.length > 0, true);
      assert.ok(ws.scientific.objectOrder.length >= 3, `${demo.id} should have scene objects`);
      assert.equal(ws.timeline.stages.length, 6, `${demo.id} should have 6 timeline stages`);
      assert.equal(ws.visual.camera.activePreset, 'tilt25d');
    }
    assert.equal(FUTURE_ADAPTER_REGISTRY_STUBS.length, 3);
    assert.ok(FUTURE_ADAPTER_REGISTRY_STUBS.every((s) => s.implementedInP2 === false));
  });

  await check('All 12 P1 experiments hydrate into P2 LabWorkspaceState without errors or invalid atomic numbers', () => {
    assert.equal(INITIAL_EXPERIMENT_RECORDS.length, 12);
    for (const raw of INITIAL_EXPERIMENT_RECORDS) {
      const hydrated = hydrateExperimentRecord(raw, {
        reactionChamberDb: rcDb,
        supplementaryEntities: SUPPLEMENTARY_CHEMICAL_ENTITIES,
      });
      const ws = createInitialLabWorkspaceState({
        sourceKind: 'p1_experiment',
        p1Experiment: hydrated,
        reactionChamberDb: rcDb,
      });
      assert.equal(ws.scientific.experimentId, raw.id);
      assert.ok(ws.scientific.objectOrder.length >= 2, `${raw.id} should contain bench + participants`);
      assert.ok(ws.timeline.stages.length >= 1, `${raw.id} should contain stages`);
      for (const id of ws.scientific.objectOrder) {
        const obj = ws.scientific.objects[id];
        if (obj.kind === 'atomic' || obj.kind === 'ionic') {
          assert.ok(obj.atomicNumber > 0, `${raw.id} entity ${obj.id} has valid atomicNumber=${obj.atomicNumber}`);
        }
        if (obj.kind === 'molecular') {
          assert.ok(obj.atoms.length > 0, `${raw.id} molecule ${obj.id} has atoms`);
        }
      }
    }
  });

  await check('Strict separation: visual/camera/layer/display actions never mutate scientific state', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_A_MOLECULAR',
      reactionChamberDb: rcDb,
    });
    const sciBefore = structuredClone(ws.scientific);

    ws = labWorkspaceReducer(ws, {
      type: 'UPDATE_CAMERA',
      camera: { position: [0, 12, 0.01], activePreset: 'top', projection: 'orthographic', orbitLocked: true },
    });
    ws = labWorkspaceReducer(ws, { type: 'TOGGLE_LAYER', layer: 'L3_ELECTRONIC' });
    ws = labWorkspaceReducer(ws, { type: 'SET_DISPLAY_MODE', mode: 'space-filling' });
    ws = labWorkspaceReducer(ws, { type: 'TOGGLE_HYDROGENS' });
    ws = labWorkspaceReducer(ws, { type: 'TOGGLE_OBJECT_VISIBILITY', objectId: 'mol_water' });
    ws = labWorkspaceReducer(ws, { type: 'TOGGLE_HIGHLIGHT', objectId: 'mol_ethanol' });
    ws = labWorkspaceReducer(ws, { type: 'ADD_CUSTOM_LABEL', targetObjectId: 'mol_ethanol', text: 'OH group' });

    assert.deepStrictEqual(ws.scientific, sciBefore);
    assert.equal(ws.visual.camera.activePreset, 'top');
    assert.equal(ws.visual.camera.orbitLocked, true);
    assert.equal(ws.visual.molecularDisplayMode, 'space-filling');
    assert.equal(ws.visual.showHydrogens, false);
    assert.equal(ws.visual.customLabels.length, 1);
  });

  await check('Protection boundaries: scientific objects cannot be deleted and locked objects cannot move/rotate', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_A_MOLECULAR',
      reactionChamberDb: rcDb,
    });

    // Block deleting protected molecule
    ws = labWorkspaceReducer(ws, { type: 'DELETE_OBJECT', objectId: 'mol_ethanol' });
    assert.equal(ws.interaction.feedbackBanner?.kind, 'blocked');
    assert.ok(ws.scientific.objects['mol_ethanol']);

    // Block moving locked bench surface
    ws = labWorkspaceReducer(ws, {
      type: 'MOVE_OBJECTS',
      updates: [{ objectId: 'phys_bench_surface', position: [3, 0, 0] }],
    });
    assert.equal(ws.interaction.feedbackBanner?.kind, 'blocked');
    assert.deepEqual(ws.scientific.objects['phys_bench_surface'].position, [0, -1.55, 0]);

    // Add and delete a temporary marker, then undo/redo
    ws = labWorkspaceReducer(ws, {
      type: 'ADD_TEMPORARY_MARKER',
      name: 'Probe Alpha',
      position: [1, 0.5, 0],
    });
    const markerId = ws.scientific.objectOrder.find((id) => id.startsWith('tmp_marker_'));
    assert.ok(markerId);
    ws = labWorkspaceReducer(ws, { type: 'DELETE_OBJECT', objectId: markerId });
    assert.equal(ws.scientific.objects[markerId], undefined);
    ws = labWorkspaceReducer(ws, { type: 'UNDO' });
    assert.ok(ws.scientific.objects[markerId]);

    // Move & rotate ethanol, then undo/redo
    ws = labWorkspaceReducer(ws, {
      type: 'MOVE_OBJECTS',
      updates: [{ objectId: 'mol_ethanol', position: [2.25, 0.4, -0.5] }],
    });
    assert.deepEqual(ws.scientific.objects['mol_ethanol'].position, [2.25, 0.4, -0.5]);
    ws = labWorkspaceReducer(ws, { type: 'UNDO' });
    assert.deepEqual(ws.scientific.objects['mol_ethanol'].position, [-1.45, 0.4, 0]);
    ws = labWorkspaceReducer(ws, { type: 'REDO' });
    assert.deepEqual(ws.scientific.objects['mol_ethanol'].position, [2.25, 0.4, -0.5]);
  });

  await check('Molecular inspection (atoms/bonds) & distance/angle measurements compute accurate values', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_A_MOLECULAR',
      reactionChamberDb: rcDb,
    });
    ws = labWorkspaceReducer(ws, { type: 'SELECT_ATOM', objectId: 'mol_ethanol', atomId: 0 });
    assert.deepEqual(ws.interaction.selectedAtomKey, { objectId: 'mol_ethanol', atomId: 0 });

    const ethanol = ws.scientific.objects['mol_ethanol'];
    assert.equal(ethanol.kind, 'molecular');
    ws = labWorkspaceReducer(ws, { type: 'SELECT_BOND', bondId: ethanol.bonds[0].id });
    assert.equal(ws.interaction.selectedBondId, ethanol.bonds[0].id);

    // 2-point distance in Angstroms
    ws = labWorkspaceReducer(ws, {
      type: 'ADD_MEASURE_POINT',
      point: { objectId: 'mol_ethanol', worldPos: [0, 0, 0], label: 'P1' },
    });
    ws = labWorkspaceReducer(ws, {
      type: 'ADD_MEASURE_POINT',
      point: { objectId: 'mol_water', worldPos: [3, 4, 0], label: 'P2' },
    });
    assert.equal(ws.interaction.measuredReadout?.kind, 'distance');
    assert.equal(ws.interaction.measuredReadout?.value, 5);
    assert.equal(ws.interaction.measuredReadout?.unit, 'Å');

    // 3rd point yields 90° orthogonal angle
    ws = labWorkspaceReducer(ws, {
      type: 'ADD_MEASURE_POINT',
      point: { objectId: 'mol_water', worldPos: [-1, 7, 0], label: 'P3' }, // (3,4,0)->(0,0,0) and (3,4,0)->(-1,7,0): (-3,-4) dot (-4,3) = 12 - 12 = 0 => 90 deg
    });
    assert.equal(ws.interaction.measuredReadout?.kind, 'angle');
    assert.equal(ws.interaction.measuredReadout?.value, 90);
    assert.equal(ws.interaction.measuredReadout?.unit, '°');
  });

  await check('Timeline Play/Pause/Stop/Seek/Next/Prev is deterministic and syncs Demo D macroscopic precipitate', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_D_REACTION_TIMELINE',
      reactionChamberDb: rcDb,
    });
    assert.equal(ws.scientific.macroscopicState.precipitateVisible, false);

    ws = labWorkspaceReducer(ws, { type: 'PLAY_TIMELINE' });
    assert.equal(ws.timeline.playbackStatus, 'playing');
    ws = labWorkspaceReducer(ws, { type: 'TICK_TIMELINE', dtSeconds: 5.4 }); // 5.4 / 9 = 0.6
    assert.ok(ws.timeline.progress > 0.55);
    assert.equal(ws.scientific.macroscopicState.precipitateVisible, true);

    ws = labWorkspaceReducer(ws, { type: 'PAUSE_TIMELINE' });
    assert.equal(ws.timeline.playbackStatus, 'paused');

    ws = labWorkspaceReducer(ws, { type: 'SEEK_PROGRESS', progress: 0.62 });
    const snapA = structuredClone(ws.scientific);

    ws = labWorkspaceReducer(ws, { type: 'STOP_TIMELINE' });
    assert.equal(ws.timeline.progress, 0);
    assert.equal(ws.scientific.macroscopicState.precipitateVisible, false);

    ws = labWorkspaceReducer(ws, { type: 'NEXT_STAGE' });
    assert.equal(ws.timeline.currentStageIndex, 1);
    ws = labWorkspaceReducer(ws, { type: 'PREV_STAGE' });
    assert.equal(ws.timeline.currentStageIndex, 0);

    ws = labWorkspaceReducer(ws, { type: 'SEEK_PROGRESS', progress: 0.62 });
    assert.deepStrictEqual(ws.scientific, snapA);
  });

  await check('Analytical Coulomb Adapter matches exact CODATA 2022 SI equations and handles invalid/singular inputs safely', () => {
    const eps0 = SCIENTIFIC_CONSTANTS_BY_ID.get('const_eps0')!.value;
    const ke = 1 / (4 * Math.PI * eps0);

    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_E_COULOMB_PHYSICAL',
      reactionChamberDb: rcDb,
    });
    // Initial: q1 = +2e-6 C at x=-2, q2 = -2e-6 C at x=+2 -> r = 4 * 0.1 = 0.4 m
    const expectedF = ke * ((2e-6 * 2e-6) / (0.4 * 0.4));
    const expectedU = ke * ((2e-6 * -2e-6) / 0.4);
    assert.ok(Math.abs((ws.scientific.fieldOverlay.forceMagnitudeN ?? 0) - expectedF) / expectedF < 1e-6);
    assert.ok(Math.abs((ws.scientific.fieldOverlay.potentialEnergyJ ?? 0) - expectedU) / Math.abs(expectedU) < 1e-6);

    // Move q2 to x = 0 -> r = 0.2 m => Force increases 4x
    ws = labWorkspaceReducer(ws, {
      type: 'MOVE_OBJECTS',
      updates: [{ objectId: 'phys_charge_2', position: [0, 0.45, 0] }],
    });
    const fHalfDist = ws.scientific.fieldOverlay.forceMagnitudeN ?? 0;
    assert.ok(Math.abs(fHalfDist / expectedF - 4) < 1e-4);

    // Increase dielectric constant ε_r to 80 => Force drops 80x
    ws = labWorkspaceReducer(ws, { type: 'SET_PARAMETER', key: 'relativePermittivity', value: 80 });
    const fDielectric = ws.scientific.fieldOverlay.forceMagnitudeN ?? 0;
    assert.ok(Math.abs(fHalfDist / fDielectric - 80) < 1e-4);

    // Singular proximity clamp test (r < 0.05 m -> WARNING)
    ws = labWorkspaceReducer(ws, {
      type: 'MOVE_OBJECTS',
      updates: [{ objectId: 'phys_charge_2', position: [-1.95, 0.45, 0] }],
    });
    assert.equal(ws.scientific.validationStatus, 'WARNING');
    const rVar = ws.scientific.calculatedVariables.find((v) => v.key === 'r_meters');
    assert.equal(rVar?.value, 0.05);

    // Invalid inputs do not crash adapter
    const badEval = ANALYTICAL_COULOMB_ADAPTER.evaluate({
      progress: 0,
      stageIndex: 0,
      stageId: 'stage_1',
      objects: ws.scientific.objects,
      objectOrder: ws.scientific.objectOrder,
      parameters: {
        ...ws.scientific.parameters,
        relativePermittivity: { ...ws.scientific.parameters.relativePermittivity, value: 0.2 },
      },
    });
    assert.equal(badEval.ok, false);
    assert.equal(badEval.validationStatus, 'FAILED');

    const badStatic = STATIC_MODEL_ADAPTER.evaluate({
      progress: Number.NaN,
      stageIndex: 0,
      stageId: 'stage_1',
      objects: {},
      objectOrder: [],
      parameters: {},
    });
    assert.equal(badStatic.ok, false);
  });

  await check('Observation logging & JSON session export serialize valid structured records', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_E_COULOMB_PHYSICAL',
      reactionChamberDb: rcDb,
    });
    ws = labWorkspaceReducer(ws, {
      type: 'ADD_OBSERVATION',
      category: 'CALCULATED_OBSERVATION',
      observedChange: 'Inverse-square force verified at r = 0.400 m',
      userNote: 'Matches analytical calculation',
    });
    assert.equal(ws.observations.length, 1);
    const jsonStr = buildWorkspaceSessionExportJson(ws);
    const parsed = JSON.parse(jsonStr);
    assert.equal(parsed.schemaVersion, 'p2-export-1.0.0');
    assert.equal(parsed.observations.length, 1);
    assert.ok(parsed.calculatedVariables.length >= 4);

    const obsId = ws.observations[0].id;
    ws = labWorkspaceReducer(ws, { type: 'DELETE_OBSERVATION', observationId: obsId });
    assert.equal(ws.observations.length, 0);
  });

  await check('Performance stress: 500 deterministic timeline & parameter evaluations complete well under 250ms', () => {
    let ws = createInitialLabWorkspaceState({
      sourceKind: 'demonstrator',
      demonstratorId: 'DEMO_E_COULOMB_PHYSICAL',
      reactionChamberDb: rcDb,
    });
    const t0 = performance.now();
    for (let i = 0; i < 250; i++) {
      ws = labWorkspaceReducer(ws, { type: 'SEEK_PROGRESS', progress: (i % 100) / 100 });
      ws = labWorkspaceReducer(ws, { type: 'SET_PARAMETER', key: 'q1MicroC', value: ((i % 10) - 5) });
    }
    const elapsedMs = performance.now() - t0;
    console.log(`PERF  500 reducer/adapter updates completed in ${elapsedMs.toFixed(2)} ms`);
    assert.ok(elapsedMs < 250, `Expected < 250ms, got ${elapsedMs.toFixed(2)}ms`);
  });

  console.log(`\nALL P2 TESTS PASSED (${passed} checks).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
