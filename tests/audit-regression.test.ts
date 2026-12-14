import assert from 'node:assert/strict';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { computeFrictionLab } from '../src/mechanics/engines/frictionEngine';
import { runAllMechanicsValidations } from '../src/mechanics/validation/mechanicsValidator';
import {
  ME_C2_MEV,
  sampleComptonKleinNishina,
} from '../src/radiation/engine/radiationPhysics';
import { runR04ValidationSuite } from '../src/radiation/validation/validationSuite';
import { detectSoftwareGl } from '../src/shared/threeUtils';
import { sanitizePdbId, sanitizeUniProtAcc } from '../server/proteinStore';
import { ChemModelStore } from '../server/chemStore';
import { verifySingleModelDirect } from '../src/alpha/pipeline';
import { MODELS_CATALOG } from '../src/data/catalog';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS  ${name}`);
}

async function main() {
  // 1. Friction engine extreme-acceleration ramp-end impact & energy conservation
  await check('frictionEngine exact work-energy balance under high driving force (300N, 0.2kg)', () => {
    const out = computeFrictionLab({ m: 0.2, angle: 15, muS: 0.1, muK: 0.05, Fapp: 300, g: 9.81 });
    assert.ok(out.frames.length > 10);
    assert.ok(out.duration > 0.005 && out.duration < 0.2);
    const f0 = out.frames[0];
    const fN = out.frames[out.frames.length - 1];
    const wApp = 300 * ((fN.sPos ?? 5) - (f0.sPos ?? 5));
    const dU = (fN.U ?? 0) - (f0.U ?? 0);
    const qLoss = fN.Q_loss ?? 0;
    const err = Math.abs(wApp - ((fN.K ?? 0) + dU + qLoss));
    assert.ok(Number.isFinite(err) && err < 1e-6, `Expected work-energy error < 1e-6, got ${err}`);
  });

  await check('all 5 mechanics lab validation suites pass (alpha + beta + stress)', () => {
    const reports = runAllMechanicsValidations();
    assert.equal(reports.length, 5);
    for (const rep of reports) {
      assert.equal(rep.overallStatus, 'PASSED', `Lab ${rep.labId} failed`);
    }
  });

  // 2. Compton Klein-Nishina rejection sampler bounds & R04 validation suite
  await check('sampleComptonKleinNishina respects Compton edge kinematics without NaN', () => {
    let state = 1234567;
    const rng = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return (state + 1) / 4294967297;
    };
    const e0 = 1.25;
    const alpha = e0 / ME_C2_MEV;
    const minScattered = e0 / (1 + 2 * alpha);
    for (let i = 0; i < 1000; i++) {
      const res = sampleComptonKleinNishina(e0, rng);
      assert.ok(Number.isFinite(res.scatteredEnergyMeV));
      assert.ok(Number.isFinite(res.recoilElectronMeV));
      assert.ok(res.scatteredEnergyMeV >= minScattered - 1e-6);
      assert.ok(res.scatteredEnergyMeV <= e0 + 1e-6);
      assert.ok(Math.abs(res.scatteredEnergyMeV + res.recoilElectronMeV - e0) < 1e-6);
    }
  });

  await check('R04 radiation validation suite passes 14/14 checks', () => {
    const rep = runR04ValidationSuite();
    assert.equal(rep.overallStatus, 'PASS');
    assert.equal(rep.passedCases, rep.totalCases);
    assert.ok(rep.totalCases >= 14);
  });

  // 3. Shared Three.js headless guard
  await check('detectSoftwareGl safely resolves in Node headless context', () => {
    assert.equal(detectSoftwareGl(), true);
  });

  // 4. Protein Store strict ID sanitization
  await check('proteinStore rejects path traversal and non-ID external payloads', () => {
    assert.equal(sanitizePdbId('1tim'), '1TIM');
    assert.throws(() => sanitizePdbId('../etc/passwd'));
    assert.throws(() => sanitizePdbId('https://evil.test/1TIM'));
    assert.equal(sanitizeUniProtAcc('p69905'), 'P69905');
    assert.throws(() => sanitizeUniProtAcc('../../secret'));
  });

  // 5. ChemModelStore per-client ownership isolation (restores disk state afterwards)
  await check('ChemModelStore strips owner_key_hash and blocks cross-client overwrite', () => {
    const storePath = path.resolve(process.cwd(), 'data', 'chem-models.json');
    const hadStore = existsSync(storePath);
    const backup = hadStore ? readFileSync(storePath, 'utf8') : null;

    try {
      const store = new ChemModelStore();
      const created = store.save({
        name: 'Audit Test Water',
        model_type: 'molecule_3d',
        configuration_json: '{}',
        scene_data_json: '{}',
        generator_version: '1.0.0',
        clientKey: 'client_key_owner_0123456789',
      });
      assert.equal(created.ok, true);
      if (!created.ok) return;

      assert.equal('owner_key_hash' in (created.model as unknown as Record<string, unknown>), false);

      const hijack = store.save({
        id: created.model.id,
        name: 'Tampered Name',
        model_type: 'molecule_3d',
        configuration_json: '{}',
        scene_data_json: '{}',
        generator_version: '1.0.0',
        clientKey: 'attacker_key_other_0123456789',
      });
      assert.equal(hijack.ok, false);
      if (!hijack.ok) {
        assert.equal(hijack.status, 403);
      }

      const delDenied = store.delete(created.model.id, 'attacker_key_other_0123456789', false);
      assert.equal(delDenied.ok, false);

      const delOwner = store.delete(created.model.id, 'client_key_owner_0123456789', false);
      assert.equal(delOwner.ok, true);
    } finally {
      if (hadStore && backup !== null) {
        writeFileSync(storePath, backup, { encoding: 'utf8', mode: 0o600 });
      } else if (!hadStore && existsSync(storePath)) {
        unlinkSync(storePath);
      }
    }
  });

  // 6. Alpha verification pipeline across all 142 catalog models
  await check('Alpha verification pipeline returns 0 failures across 142 catalog models', async () => {
    let failed = 0;
    for (const m of MODELS_CATALOG) {
      const res = await verifySingleModelDirect(m.id, { trigger: 'manual' });
      if (res.finalVerdict === 'FAILED') failed++;
    }
    assert.equal(failed, 0);
  });

  console.log(`\nALL AUDIT REGRESSION CHECKS PASSED (${passed}/${passed})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
