import assert from 'node:assert/strict';
import {
  buildTitrationCsv,
  computeAlphas,
  evaluateIndicatorColor,
  evaluateTitrationAtVolume,
  generateTitrationCurve,
  getIndicatorById,
  getPresetById,
  solveExactPH,
} from '../src/chemistry/titration/titrationEngine';

let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function main() {
  check('Strong acid - strong base (HCl + NaOH) equivalence point is exactly pH 7.00', () => {
    const preset = getPresetById('hcl_naoh');
    const pH0 = solveExactPH(preset, [], 0.1, 25, 0.1, 0);
    const pHEq = solveExactPH(preset, [], 0.1, 25, 0.1, 25);
    const pHExcess = solveExactPH(preset, [], 0.1, 25, 0.1, 50);

    assert.ok(Math.abs(pH0 - 1.0) < 0.01, `Expected initial pH ~1.00, got ${pH0}`);
    assert.ok(Math.abs(pHEq - 7.0) < 1e-4, `Expected equivalence pH 7.00, got ${pHEq}`);
    assert.ok(Math.abs(pHExcess - 12.5229) < 0.01, `Expected excess pH ~12.52, got ${pHExcess}`);
  });

  check('Weak acid (CH3COOH + NaOH) satisfies Henderson-Hasselbalch pH = pKa at half-equivalence', () => {
    const preset = getPresetById('ch3cooh_naoh');
    const curve = generateTitrationCurve({
      presetId: 'ch3cooh_naoh',
      analyteMolarity: 0.1,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'phenolphthalein',
    });

    assert.equal(curve.equivalencePoints.length, 1);
    const eq = curve.equivalencePoints[0];
    assert.ok(Math.abs(eq.volumeMl - 25.0) < 1e-6);
    assert.ok(Math.abs(eq.halfPH - 4.76) < 0.02, `Expected half-eq pH ~4.76, got ${eq.halfPH}`);
    assert.ok(eq.pH > 8.65 && eq.pH < 8.8, `Expected basic eq pH ~8.72, got ${eq.pH}`);
    assert.equal(preset.pKas[0], 4.76);
  });

  check('Triprotic acid (H3PO4 + NaOH) generates 3 ordered equivalence points and normalized alphas', () => {
    const curve = generateTitrationCurve({
      presetId: 'h3po4_naoh',
      analyteMolarity: 0.06,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'phenolphthalein',
    });

    assert.equal(curve.equivalencePoints.length, 3);
    assert.ok(Math.abs(curve.equivalencePoints[0].volumeMl - 15) < 1e-6);
    assert.ok(Math.abs(curve.equivalencePoints[1].volumeMl - 30) < 1e-6);
    assert.ok(Math.abs(curve.equivalencePoints[2].volumeMl - 45) < 1e-6);
    assert.ok(
      curve.equivalencePoints[0].pH < curve.equivalencePoints[1].pH &&
        curve.equivalencePoints[1].pH < curve.equivalencePoints[2].pH
    );

    for (const pH of [1.0, 2.16, 4.7, 7.21, 9.7, 12.32, 13.5]) {
      const alphas = computeAlphas(pH, [2.16, 7.21, 12.32]);
      const sum = alphas.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, `Alpha sum drifted at pH=${pH}: ${sum}`);
    }
  });

  check('Weak base (NH3 + HCl) has acidic equivalence point and pH = pKa(NH4+) at half-equivalence', () => {
    const curve = generateTitrationCurve({
      presetId: 'nh3_hcl',
      analyteMolarity: 0.1,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'methyl_orange',
    });

    const eq = curve.equivalencePoints[0];
    assert.ok(Math.abs(eq.halfPH - 9.25) < 0.02, `Expected half-eq pH ~9.25, got ${eq.halfPH}`);
    assert.ok(eq.pH > 5.2 && eq.pH < 5.36, `Expected acidic eq pH ~5.28, got ${eq.pH}`);
  });

  check('Dibasic salt (Na2CO3 + HCl) resolves two descending steps accurately', () => {
    const curve = generateTitrationCurve({
      presetId: 'na2co3_hcl',
      analyteMolarity: 0.06,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'methyl_orange',
    });

    assert.equal(curve.equivalencePoints.length, 2);
    assert.ok(Math.abs(curve.equivalencePoints[0].volumeMl - 15) < 1e-6);
    assert.ok(Math.abs(curve.equivalencePoints[1].volumeMl - 30) < 1e-6);
    assert.ok(curve.equivalencePoints[0].pH > 8.1 && curve.equivalencePoints[0].pH < 8.6);
    assert.ok(curve.equivalencePoints[1].pH > 3.5 && curve.equivalencePoints[1].pH < 4.2);
  });

  check('Indicator blending produces valid hex colors and detects endpoint error ΔV', () => {
    const phenol = getIndicatorById('phenolphthalein');
    const cAcid = evaluateIndicatorColor(3.0, phenol);
    const cBase = evaluateIndicatorColor(11.0, phenol);
    assert.match(cAcid.hex, /^#[0-9A-F]{6}$/);
    assert.match(cBase.hex, /^#[0-9A-F]{6}$/);
    assert.notEqual(cAcid.hex, cBase.hex);

    const curveWrongInd = generateTitrationCurve({
      presetId: 'ch3cooh_naoh',
      analyteMolarity: 0.1,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'methyl_orange',
    });
    assert.ok(curveWrongInd.indicatorEndpointVolMl !== null);
    assert.ok(
      curveWrongInd.indicatorErrorMl !== null && Math.abs(curveWrongInd.indicatorErrorMl) > 10,
      'Methyl orange should show large premature error on weak acid titration'
    );
  });

  check('Snapshotting and CSV export contain valid monotonic volumes and finite values', () => {
    const curve = generateTitrationCurve({
      presetId: 'ch3cooh_naoh',
      analyteMolarity: 0.1,
      analyteVolMl: 25,
      titrantMolarity: 0.1,
      indicatorId: 'phenolphthalein',
    });

    const snap = evaluateTitrationAtVolume(curve.params, 25);
    assert.ok(Number.isFinite(snap.dpHdV) && snap.dpHdV > 0);
    assert.equal(snap.region, 'equivalence');

    const csv = buildTitrationCsv(curve);
    const lines = csv.trim().split('\n');
    assert.equal(lines.length, curve.points.length + 1);
    assert.ok(lines[0].startsWith('Volume_mL,TotalVolume_mL,pH,pOH,dpH_dV'));
  });

  console.log(`ALL TITRATION ENGINE TESTS PASSED (${passed}/${passed})`);
}

main();
