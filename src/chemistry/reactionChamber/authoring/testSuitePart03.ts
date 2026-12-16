import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { rmSync } from 'node:fs';
import type { Request } from 'express';
import { AuthoringAuthManager } from '../../../../server/reactionChamber/authoringAuth.ts';
import { ReactionAuthoringStore } from '../../../../server/reactionChamber/authoringStore.ts';
import { ReactionChamberStore } from '../../../../server/reactionChamber/reactionChamberStore.ts';
import { createInitialReactionChamberDatabase } from '../seedDataset.ts';
import { compileAuthoringPackageToSimulation } from '../simulation/authoringAdapter.ts';
import { evaluateSimulationFrame } from '../simulation/frameEvaluator.ts';
import { compileReactionSimulation } from '../simulation/reactionCompiler.ts';
import {
  checkSpeciesIdentityConflict,
  generateStructuredEquations,
} from './equationGenerator.ts';
import {
  buildPackageFromP1Reaction,
  createBlankDraftPackage,
  seedInitialAuthoringStateFromP1,
} from './p1Adapter.ts';
import { validateReactionAuthoringPackage } from './validationEnginePart03.ts';

export interface Part03TestResult {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
}

export function runPart03AuthoringTests(): {
  passed: number;
  failed: number;
  total: number;
  results: Part03TestResult[];
} {
  const results: Part03TestResult[] = [];
  const p1Db = createInitialReactionChamberDatabase();

  const runCase = (id: string, title: string, fn: () => string) => {
    try {
      const detail = fn();
      results.push({ id, title, passed: true, detail });
    } catch (err) {
      results.push({
        id,
        title,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // 1. Seed all curated P1 reactions as PUBLISHED v1.0.0
  runCase('P3-01', 'All curated Part 01 reactions seed as PUBLISHED v1.0.0 & pass validation', () => {
    const seeded = seedInitialAuthoringStateFromP1(p1Db);
    assert.equal(seeded.packages.length, p1Db.reactions.length);
    assert.ok(seeded.packages.length >= 13);
    for (const pkg of seeded.packages) {
      assert.equal(pkg.workflow_status, 'PUBLISHED');
      assert.equal(pkg.version, '1.0.0');
      assert.ok(pkg.last_validation);
      assert.notEqual(pkg.last_validation.overall_status, 'FAILED', `${pkg.reaction_id} failed`);
      const sim = compileReactionSimulation(p1Db, pkg.reaction_id, pkg);
      assert.ok(sim, `Simulation missing for ${pkg.reaction_id}`);
      const frame = evaluateSimulationFrame(sim, 0.5, 1.0, 'none');
      assert.ok(frame.atoms.length > 0);
    }
    return `All ${seeded.packages.length} P1 seed reactions published at v1.0.0 and verified in Part 02.`;
  });

  // 2. Anti-duplication Species Identity Conflict Check
  runCase('P3-02', 'Species Identity Conflict Checker detects existing P1 HCl(aq) without duplicating', () => {
    const hit = checkSpeciesIdentityConflict(p1Db, 'HCl', 0, 'Hydrogen chloride');
    assert.ok(hit.exactMatch, 'Expected exact match for HCl in P1 species');
    assert.equal(hit.exactMatch.id, 'sp_hcl_aq');
    return `Detected existing P1 species ${hit.exactMatch.id} (${hit.exactMatch.chemical_formula}).`;
  });

  // 3. Structured equation generator + unmeasured null conditions preservation
  runCase('P3-03', 'Structured Equation Builder & explicit null conditions preservation', () => {
    const basePkg = buildPackageFromP1Reaction(p1Db, 'rxn_01_acid_ionization');
    assert.ok(basePkg);
    const eq = generateStructuredEquations(basePkg.participants, false, true);
    assert.ok(eq.molecular_equation.includes('HCl(aq)'));
    assert.ok(eq.molecular_equation.includes('H3O+(aq)'));

    const blank = createBlankDraftPackage({
      reactionId: 'rxn_test_nulls',
      reactionCode: 'RXN-NULL',
      reactionName: 'Unmeasured Condition Test',
      actor: 'editor',
    });
    assert.equal(blank.conditions.temperature.value, null);
    assert.equal(blank.conditions.pressure.value, null);
    assert.equal(blank.conditions.ph.value, null);
    return `Generated "${eq.molecular_equation}" and preserved null unmeasured conditions.`;
  });

  // 4. Reject unbalanced stoichiometry & formal charge
  runCase('P3-04', 'Validation Pillar A catches unbalanced atoms and formal charge', () => {
    const pkg = buildPackageFromP1Reaction(p1Db, 'rxn_03_precipitation')!;
    pkg.participants[0] = { ...pkg.participants[0], stoichiometric_coefficient: 2 };
    const report = validateReactionAuthoringPackage(pkg, p1Db);
    assert.equal(report.overall_status, 'FAILED');
    const pillarA = report.pillars.find((p) => p.pillar === 'equation')!;
    assert.equal(pillarA.passed, false);
    assert.equal(report.atom_balance.conserved, false);
    assert.equal(report.charge_balance.conserved, false);
    return `Correctly blocked unbalanced stoichiometry: ${pillarA.errors[0]}`;
  });

  // 5. Reject executable JS / prototype pollution payloads in declarative stages
  runCase('P3-05', 'Validation Pillar E rejects executable JS or prototype pollution in stages', () => {
    const pkg = buildPackageFromP1Reaction(p1Db, 'rxn_01_acid_ionization')!;
    pkg.declarative_stages[0] = {
      ...pkg.declarative_stages[0],
      description: 'eval("alert(1)")',
    };
    const report = validateReactionAuthoringPackage(pkg, p1Db);
    assert.equal(report.overall_status, 'FAILED');
    const pillarE = report.pillars.find((p) => p.pillar === 'visualization')!;
    assert.equal(pillarE.passed, false);
    return `Rejected unsafe declarative payload: ${pillarE.errors[0]}`;
  });

  // 6. Reject fake colored bulk solution on colorless reaction without indicator
  runCase('P3-06', 'Validation Pillar D rejects unsupported tint on colorless aqueous reaction', () => {
    const pkg = buildPackageFromP1Reaction(p1Db, 'rxn_06_neutralization')!;
    pkg.visual_colors.bulk_solution_color.is_colorless_final = false;
    pkg.visual_colors.bulk_solution_color.indicator_supported = false;
    const report = validateReactionAuthoringPackage(pkg, p1Db);
    assert.equal(report.overall_status, 'FAILED');
    const pillarD = report.pillars.find((p) => p.pillar === 'observation')!;
    assert.equal(pillarD.passed, false);
    return `Rejected invalid color tint: ${pillarD.errors[0]}`;
  });

  // 7. Reject fabricated REFERENCE_SUPPORTED mechanism step without evidence
  runCase('P3-07', 'Validation Pillar C blocks REFERENCE_SUPPORTED steps lacking evidence', () => {
    const pkg = buildPackageFromP1Reaction(p1Db, 'rxn_01_acid_ionization')!;
    pkg.mechanism.classification = 'REFERENCE_SUPPORTED';
    pkg.mechanism.steps.push({
      step_id: 'step_fake',
      step_number: 1,
      title: 'Unverified Step',
      description: 'Hypothetical step',
      input_species_ids: ['sp_hcl_aq'],
      output_species_ids: ['sp_cl_minus_aq'],
      intermediate_species_ids: [],
      atom_mapping_ids: [],
      bond_change_ids: [],
      charge_deltas: [],
      proton_transfers: [],
      electron_transfers: [],
      reactive_events: [],
      scientific_evidence: '',
      mechanism_confidence: 'REFERENCE_SUPPORTED',
    });
    const report = validateReactionAuthoringPackage(pkg, p1Db);
    assert.equal(report.overall_status, 'FAILED');
    const pillarC = report.pillars.find((p) => p.pillar === 'mechanism')!;
    assert.equal(pillarC.passed, false);
    const evidenceErr = pillarC.errors.find((e) => e.includes('scientific evidence'));
    assert.ok(evidenceErr, `Expected evidence error, got: ${pillarC.errors.join('; ')}`);
    return `Enforced anti-fabrication rule: ${evidenceErr}`;
  });

  // 8. End-to-End Server RBAC + Store Lifecycle + Part 01/02 Sync + Versioning + Archive/Restore
  runCase('P3-08', 'Full Server RBAC, Create->Validate->Approve->Publish->P2 Sim->Clone->Archive->Restore', () => {
    const tmpDir = path.join(os.tmpdir(), `chemlab_p3_test_${Date.now()}`);
    const p1Path = path.join(tmpDir, 'p1.json');
    const p3Path = path.join(tmpDir, 'p3.json');
    const authPath = path.join(tmpDir, 'auth.json');

    try {
      const auth = new AuthoringAuthManager(authPath);
      assert.equal(auth.setupInitialRolePasscode('EDITOR', 'short').ok, false);
      assert.equal(auth.setupInitialRolePasscode('EDITOR', 'editor-pass-123').ok, true);
      assert.equal(auth.setupInitialRolePasscode('REVIEWER', 'reviewer-pass-123').ok, true);
      assert.equal(auth.setupInitialRolePasscode('ADMIN', 'admin-pass-123').ok, true);
      assert.equal(auth.verifyRolePasscode('EDITOR', 'wrong-pass'), false);
      assert.equal(auth.verifyRolePasscode('EDITOR', 'editor-pass-123'), true);

      const editorToken = auth.issueToken('EDITOR', 'dr.editor').token;
      const resolved = auth.resolveActor({
        headers: { authorization: `Bearer ${editorToken}` },
      } as unknown as Request);
      assert.equal(resolved.role, 'EDITOR');
      assert.equal(resolved.actor, 'dr.editor');

      const p1Store = new ReactionChamberStore(p1Path);
      const p3Store = new ReactionAuthoringStore(p1Store, p3Path);

      // Create new reaction draft (using existing P1 strong acid/base neutralization pair: H3O+ + OH- -> 2H2O)
      const draft = p3Store.createDraft({
        reaction_code: 'RXN-P3-CUSTOM',
        reaction_name: 'Custom Authored Hydronium-Hydroxide Neutralization',
        actor: 'dr.editor',
        role: 'EDITOR',
      });

      const h3o = p1Db.species.find((s) => s.id === 'sp_h3o_plus_aq')!;
      const oh = p1Db.species.find((s) => s.id === 'sp_oh_minus_aq')!;
      const h2o = p1Db.species.find((s) => s.id === 'sp_h2o_l')!;

      const participants = [
        {
          participant_id: 'p_r1',
          species_id: h3o.id,
          compound_id: h3o.compound_id,
          structure_id: null,
          species_name: h3o.species_name,
          formula: h3o.chemical_formula,
          formal_charge: h3o.formal_charge,
          stoichiometric_coefficient: 1,
          role: 'Reactant' as const,
          phase: 'aq' as const,
          source_reference: 'src_curriculum_chem11_12',
        },
        {
          participant_id: 'p_r2',
          species_id: oh.id,
          compound_id: oh.compound_id,
          structure_id: null,
          species_name: oh.species_name,
          formula: oh.chemical_formula,
          formal_charge: oh.formal_charge,
          stoichiometric_coefficient: 1,
          role: 'Reactant' as const,
          phase: 'aq' as const,
          source_reference: 'src_curriculum_chem11_12',
        },
        {
          participant_id: 'p_p1',
          species_id: h2o.id,
          compound_id: h2o.compound_id,
          structure_id: 'str_h2o_vsepr',
          species_name: h2o.species_name,
          formula: h2o.chemical_formula,
          formal_charge: h2o.formal_charge,
          stoichiometric_coefficient: 2,
          role: 'Product' as const,
          phase: 'l' as const,
          source_reference: 'src_curriculum_chem11_12',
        },
      ];

      const eq = generateStructuredEquations(participants, false, true);
      const upd = p3Store.updateDraft({
        authoringId: draft.authoring_id,
        patch: {
          info: {
            ...draft.info,
            description: 'Custom authored acid-base proton transfer producing liquid water.',
            confidence_status: 'REFERENCE',
          },
          participants,
          equation: {
            molecular_equation: eq.molecular_equation,
            complete_ionic_equation: eq.complete_ionic_equation ?? '',
            net_ionic_equation: eq.net_ionic_equation ?? '',
            reversible_notation: false,
            phase_notation: true,
            auto_generated_molecular: eq.molecular_equation,
          },
          declarative_stages: [
            {
              stage_id: 'st_custom_1',
              stage_code: 'STATE 01',
              stage_kind: 'initial_mixture',
              display_name: 'Approaching Hydronium and Hydroxide',
              description: 'Separated ions in colorless water.',
              duration_sec: 4,
              active_species_ids: [h3o.id, oh.id],
              species_layouts: {
                [h3o.id]: { x: -120, y: 0, z: 0, yaw_deg: 0, visible: true, highlight: 'reactant' },
                [oh.id]: { x: 120, y: 0, z: 0, yaw_deg: 0, visible: true, highlight: 'reactant' },
              },
              highlighted_bond_change_ids: [],
              observation_effects: {
                solution_color_name: 'Colorless aqueous medium',
                solution_rgba: [186, 230, 253, 0.04],
                is_colorless: true,
                gas_bubbles_intensity: 0,
                precipitate_intensity: 0,
                metal_deposit_intensity: 0,
                exothermic_intensity: 0.4,
                dissolution_intensity: 0,
                solvent_behavior: 'hydrating_ions',
              },
              scientific_classification: 'ILLUSTRATIVE',
            },
          ],
        },
        actor: 'dr.editor',
        role: 'EDITOR',
      });
      assert.equal(upd.ok, true);

      // VIEWER cannot see DRAFT records
      const viewerState = p3Store.getFullStateForRole('VIEWER');
      assert.equal(
        viewerState.packages.some((p) => p.authoring_id === draft.authoring_id),
        false
      );
      assert.equal(viewerState.audit_logs.length, 0);

      // Submit -> Review Approve -> Publish
      const sub = p3Store.submitForReview({
        authoringId: draft.authoring_id,
        actor: 'dr.editor',
        role: 'EDITOR',
      });
      assert.equal(sub.ok, true, sub.error);
      assert.equal(sub.pkg?.workflow_status, 'PENDING_REVIEW');

      const rev = p3Store.reviewRecord({
        authoringId: draft.authoring_id,
        decision: 'approve',
        notes: 'Balanced 4H + 2O, zero net charge, colorless solution.',
        actor: 'dr.reviewer',
        role: 'REVIEWER',
      });
      assert.equal(rev.ok, true, rev.error);
      assert.equal(rev.pkg?.workflow_status, 'APPROVED');

      const pub = p3Store.publishRecord({
        authoringId: draft.authoring_id,
        actor: 'prof.admin',
        role: 'ADMIN',
      });
      assert.equal(pub.ok, true, pub.error);
      assert.equal(pub.pkg?.workflow_status, 'PUBLISHED');
      assert.equal(pub.pkg?.version, '1.0.0');

      // Published reaction now appears in Part 01 DB & compiles cleanly in Part 02 engine
      const liveDb = p1Store.getDatabase();
      assert.ok(liveDb.reactions.some((r) => r.id === draft.reaction_id));
      const sim = compileAuthoringPackageToSimulation(liveDb, pub.pkg!);
      const frame = evaluateSimulationFrame(sim, 0.5, 1.0, 'none');
      assert.ok(frame.atoms.length >= 6);
      assert.equal(sim.conservation.charge_conserved, true);

      // Clone published v1.0.0 to v1.1.0-draft without breaking live v1.0.0
      const cloned = p3Store.clonePackageToDraft({
        authoringId: pub.pkg!.authoring_id,
        asNewReaction: false,
        actor: 'dr.editor',
        role: 'EDITOR',
      });
      assert.equal(cloned.ok, true);
      assert.equal(cloned.pkg?.version, '1.1.0-draft');

      // Archive published & verify VIEWER published map excludes it; restore snapshot into draft
      const archived = p3Store.archiveRecord({
        authoringId: pub.pkg!.authoring_id,
        actor: 'prof.admin',
        role: 'ADMIN',
      });
      assert.equal(archived.ok, true);
      assert.equal(Boolean(p3Store.getPublishedPackagesMap()[draft.reaction_id]), false);

      const snap = p3Store
        .getFullStateForRole('ADMIN')
        .snapshots.find((s) => s.reaction_id === draft.reaction_id && s.version === '1.0.0');
      assert.ok(snap);
      const restored = p3Store.restoreSnapshotAsDraft({
        snapshotId: snap.snapshot_id,
        actor: 'prof.admin',
        role: 'ADMIN',
      });
      assert.equal(restored.ok, true);
      assert.equal(restored.pkg?.workflow_status, 'DRAFT');

      return `Full RBAC + Lifecycle + P1/P2 sync + Version Archive/Restore verified for ${draft.reaction_id}.`;
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const passed = results.filter((r) => r.passed).length;
  return {
    passed,
    failed: results.length - passed,
    total: results.length,
    results,
  };
}
