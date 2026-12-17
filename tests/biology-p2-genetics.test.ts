import assert from 'node:assert/strict';
import {
  CURATED_PEDIGREE_PRESETS,
  evaluatePedigreeInheritance,
  runChiSquareOffspringTrial,
  simulateGeneticCross,
  simulateHardyWeinbergPopulation,
} from '../src/biology/geneticsEngine';

let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function approxEqual(actual: number, expected: number, eps = 1e-4, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? `${msg}: ` : ''}expected ${expected} ± ${eps}, got ${actual}`
  );
}

function main() {
  // 1. Monohybrid complete & incomplete dominance
  check('simulateGeneticCross computes exact 3:1 complete and 1:2:1 incomplete monohybrid ratios', () => {
    const complete = simulateGeneticCross({
      mode: 'monohybrid',
      paternalGenotype: 'Aa',
      maternalGenotype: 'Aa',
      dominance: 'complete',
    });
    const dom = complete.phenotypeRatios.find((r) => r.key === 'dominant');
    const rec = complete.phenotypeRatios.find((r) => r.key === 'recessive');
    approxEqual(dom?.probability ?? 0, 0.75, 1e-6);
    approxEqual(rec?.probability ?? 0, 0.25, 1e-6);

    const incomplete = simulateGeneticCross({
      mode: 'monohybrid',
      paternalGenotype: 'Aa',
      maternalGenotype: 'Aa',
      dominance: 'incomplete',
    });
    assert.equal(incomplete.phenotypeRatios.length, 3);
    approxEqual(incomplete.phenotypeRatios.find((r) => r.key === 'intermediate')?.probability ?? 0, 0.5, 1e-6);
    approxEqual(incomplete.phenotypeRatios.find((r) => r.key === 'dominant')?.probability ?? 0, 0.25, 1e-6);
    approxEqual(incomplete.phenotypeRatios.find((r) => r.key === 'recessive')?.probability ?? 0, 0.25, 1e-6);
  });

  // 2. Dihybrid 9:3:3:1 independent assortment & Morgan linkage f = 17%
  check('simulateGeneticCross produces 9:3:3:1 unlinked ratio and Morgan 17% cis linkage testcross ratio', () => {
    const dihybrid = simulateGeneticCross({
      mode: 'dihybrid',
      paternalGenotype: 'AaBb',
      maternalGenotype: 'AaBb',
      recombinationFreqPct: 50,
    });
    approxEqual(dihybrid.phenotypeRatios.find((r) => r.key === 'A_B_')?.probability ?? 0, 9 / 16, 1e-6);
    approxEqual(dihybrid.phenotypeRatios.find((r) => r.key === 'A_bb')?.probability ?? 0, 3 / 16, 1e-6);
    approxEqual(dihybrid.phenotypeRatios.find((r) => r.key === 'aaB_')?.probability ?? 0, 3 / 16, 1e-6);
    approxEqual(dihybrid.phenotypeRatios.find((r) => r.key === 'aabb')?.probability ?? 0, 1 / 16, 1e-6);

    const morgan = simulateGeneticCross({
      mode: 'dihybrid',
      paternalGenotype: 'AaBb',
      maternalGenotype: 'aabb',
      linkagePhase: 'cis',
      recombinationFreqPct: 17,
    });
    approxEqual(morgan.phenotypeRatios.find((r) => r.key === 'A_B_')?.probability ?? 0, 0.415, 1e-6);
    approxEqual(morgan.phenotypeRatios.find((r) => r.key === 'aabb')?.probability ?? 0, 0.415, 1e-6);
    approxEqual(morgan.phenotypeRatios.find((r) => r.key === 'A_bb')?.probability ?? 0, 0.085, 1e-6);
    approxEqual(morgan.phenotypeRatios.find((r) => r.key === 'aaB_')?.probability ?? 0, 0.085, 1e-6);
  });

  // 3. Sex-linked & ABO blood groups
  check('simulateGeneticCross accurately predicts X-linked carrier cross and ABO codominance', () => {
    const xLinked = simulateGeneticCross({
      mode: 'sex_linked',
      paternalGenotype: 'XAY',
      maternalGenotype: 'XAXa',
    });
    approxEqual(xLinked.phenotypeRatios.find((r) => r.key === 'male_affected')?.probability ?? 0, 0.25, 1e-6);
    approxEqual(xLinked.phenotypeRatios.find((r) => r.key === 'female_carrier')?.probability ?? 0, 0.25, 1e-6);
    approxEqual(xLinked.phenotypeRatios.find((r) => r.key === 'male_normal')?.probability ?? 0, 0.25, 1e-6);
    approxEqual(xLinked.phenotypeRatios.find((r) => r.key === 'female_normal')?.probability ?? 0, 0.25, 1e-6);

    const abo = simulateGeneticCross({
      mode: 'abo_blood',
      paternalGenotype: 'IAi',
      maternalGenotype: 'IBi',
      dominance: 'codominance',
    });
    assert.equal(abo.phenotypeRatios.length, 4);
    for (const key of ['type_A', 'type_B', 'type_AB', 'type_O']) {
      approxEqual(abo.phenotypeRatios.find((r) => r.key === key)?.probability ?? 0, 0.25, 1e-6);
    }
  });

  // 4. Chi-square offspring simulator conservation & mathematics
  check('runChiSquareOffspringTrial conserves sample size and computes valid chi-square statistic', () => {
    const dihybrid = simulateGeneticCross({
      mode: 'dihybrid',
      paternalGenotype: 'AaBb',
      maternalGenotype: 'AaBb',
      recombinationFreqPct: 50,
    });
    const trial = runChiSquareOffspringTrial(dihybrid, 320, 42);
    assert.equal(trial.sampleSize, 320);
    assert.equal(trial.degreesOfFreedom, 3);
    assert.equal(
      trial.rows.reduce((sum, r) => sum + r.observed, 0),
      320
    );
    approxEqual(
      trial.rows.reduce((sum, r) => sum + r.expected, 0),
      320,
      1e-2
    );
    assert.ok(trial.chiSquareValue >= 0);
  });

  // 5. Clinical pedigree solver classification and logical exclusion
  check('evaluatePedigreeInheritance matches AR, AD, XLR, Mitochondrial presets and excludes incompatible modes', () => {
    for (const preset of CURATED_PEDIGREE_PRESETS) {
      const res = evaluatePedigreeInheritance(preset.members);
      const expectedEval = res.evaluations.find((e) => e.mode === preset.expectedMode);
      assert.ok(expectedEval?.compatible, `${preset.id} should be compatible with ${preset.expectedMode}`);
      assert.equal(res.evaluations[0].mode, preset.expectedMode, `${preset.id} should rank ${preset.expectedMode} first`);
    }

    // In AR preset (unaffected parents have affected daughter II-2), AD, XLD, XLR, Mitochondrial must be excluded
    const arRes = evaluatePedigreeInheritance(CURATED_PEDIGREE_PRESETS[0].members);
    assert.equal(arRes.evaluations.find((e) => e.mode === 'AD')?.compatible, false);
    assert.equal(arRes.evaluations.find((e) => e.mode === 'XLD')?.compatible, false);
    assert.equal(arRes.evaluations.find((e) => e.mode === 'XLR')?.compatible, false);
    assert.equal(arRes.evaluations.find((e) => e.mode === 'Mitochondrial')?.compatible, false);

    // In AD preset (affected father II-3 has normal daughter III-2 and affected son III-1), XLD & Mito must be excluded
    const adRes = evaluatePedigreeInheritance(CURATED_PEDIGREE_PRESETS[1].members);
    assert.equal(adRes.evaluations.find((e) => e.mode === 'XLD')?.compatible, false);
    assert.equal(adRes.evaluations.find((e) => e.mode === 'Mitochondrial')?.compatible, false);
  });

  // 6. Hardy-Weinberg equilibrium preservation & heterozygote advantage
  check('simulateHardyWeinbergPopulation preserves ideal equilibrium and models balancing selection', () => {
    const ideal = simulateHardyWeinbergPopulation({
      initialP: 0.6,
      generations: 25,
      populationSizeN: 500,
      fitnessAA: 1,
      fitnessAa: 1,
      fitnessaa: 1,
      mutationAtoA: 0,
      migrationRate: 0,
      migrantP: 0.5,
      enableDrift: false,
      seed: 1,
    });
    const lastIdeal = ideal[ideal.length - 1];
    approxEqual(lastIdeal.pDet, 0.6, 1e-4);
    approxEqual(lastIdeal.freqAA + lastIdeal.freqAa + lastIdeal.freqaa, 1, 1e-3);

    // Overdominance (heterozygote advantage: wAA=0.6, wAa=1.0, waa=0.2) -> equilibrium p* = (1-0.2)/((1-0.6)+(1-0.2)) = 0.8/1.2 = 0.6667
    const overdom = simulateHardyWeinbergPopulation({
      initialP: 0.15,
      generations: 60,
      populationSizeN: 500,
      fitnessAA: 0.6,
      fitnessAa: 1.0,
      fitnessaa: 0.2,
      mutationAtoA: 0,
      migrationRate: 0,
      migrantP: 0.5,
      enableDrift: false,
      seed: 7,
    });
    const lastOverdom = overdom[overdom.length - 1];
    approxEqual(lastOverdom.pDet, 2 / 3, 0.01, 'Heterozygote advantage equilibrium p*');
  });

  console.log(`\nAll ${passed} Biology P2 genetics & pedigree checks passed.`);
}

main();
