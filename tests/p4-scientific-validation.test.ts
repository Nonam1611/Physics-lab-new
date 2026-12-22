import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { SIM_REGISTRY, getDefaultParams, verifyCatalogCoverage } from '../src/physics/models';
import { computeVcrCycle, DEFAULT_VCR_PARAMS } from '../src/propulsion/thermoEngine';
import {
  computeTurbofanScramjetSim,
  DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
} from '../src/propulsion/aeroPlasmaEngine';
import { computeExactPendulumPeriod } from '../src/mechanics/engines/pendulumEngine';
import { computeCollisionLab } from '../src/mechanics/engines/collisionEngine';
import {
  createNBodyState,
  stepNBody,
  computeForcesAndInvariants,
} from '../src/nbody/engine/NBodyEngine';
import {
  getPhotonAttenuation,
  PAIR_THRESHOLD_MEV,
  createSeededRng,
} from '../src/radiation/engine/radiationPhysics';
import { MATERIAL_BY_ID } from '../src/radiation/data/radiationData';
import { HBAR_C_MEV_FM, evaluateCustomHadron } from '../src/quark/engine/qcdPhysics';
import { analyzeAndBalanceChemicalEquation } from '../src/chemistry/reactionChamber/simulation/equationBalancer';
import {
  computeAlphas,
  generateTitrationCurve,
  getPresetById,
  solveExactPH,
} from '../src/chemistry/titration/titrationEngine';
import {
  computeNetChargeFromCounts,
  computeSequenceBiophysics,
  computeTheoreticalPI,
  analyzeProteinBiophysics,
} from '../src/biology/protein/biophysicsCalculator';
import { parseMmCifToProteinRecord } from '../src/biology/protein/mmcifPdbParser';
import { CURATED_PROTEIN_LIBRARY } from '../src/biology/protein/proteinLibrary';
import { runProteinValidationSuite } from '../src/biology/protein/proteinValidation';
import {
  reverseComplementDna,
  digestDnaLinear,
  computeMeltingTempC,
} from '../src/biology/molecularEngineeringEngine';
import { simulateActionPotential } from '../src/biology/neuroVirologyEngine';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS ${name}`);
}

function approx(actual: number, expected: number, tol: number, label: string) {
  const err = Math.abs(actual - expected);
  assert.ok(
    Number.isFinite(actual) && err <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual} (err=${err})`
  );
}

// ---------------------------------------------------------------------------
// 1. P4 REPAIR REGRESSION TESTS
// ---------------------------------------------------------------------------

test('P4 Repair 1: VCR slider-crank kinematics exact at 90 deg and smooth across 408->412 deg', () => {
  const res = computeVcrCycle({ ...DEFAULT_VCR_PARAMS, compressionRatio: 10.0, rpm: 3000 });
  const p0 = res.cyclePoints.find((pt) => pt.angleDeg === 0)!;
  const p88 = res.cyclePoints.find((pt) => pt.angleDeg === 88)!;
  const p92 = res.cyclePoints.find((pt) => pt.angleDeg === 92)!;
  const p180 = res.cyclePoints.find((pt) => pt.angleDeg === 180)!;
  const p408 = res.cyclePoints.find((pt) => pt.angleDeg === 408)!;
  const p412 = res.cyclePoints.find((pt) => pt.angleDeg === 412)!;

  assert.ok(p0 && p88 && p92 && p180 && p408 && p412, 'Expected cycle points at 0, 88, 92, 180, 408, 412 deg');
  const v90 = 0.5 * (p88.volumeCc + p92.volumeCc);
  const sNorm90 = (v90 - p0.volumeCc) / (p180.volumeCc - p0.volumeCc);
  const rodRatio = 0.28;
  const sNorm90Exact = 0.5 * (1 + (1 / rodRatio) * (1 - Math.sqrt(1 - rodRatio * rodRatio)));
  approx(sNorm90, sNorm90Exact, 0.002, 'sNorm(90°)');

  // Expansion transition 408 -> 412 must be strictly decreasing pressure & continuous volume (note: 0.92 post-burn factor yields ~17% step)
  assert.ok(p412.volumeCc > p408.volumeCc, 'Volume must increase from 408° to 412°');
  assert.ok(p412.pressureBar < p408.pressureBar, 'Pressure must fall smoothly from 408° to 412°');
  const ratioDrop = p412.pressureBar / p408.pressureBar;
  assert.ok(
    ratioDrop > 0.7 && ratioDrop < 0.99,
    `Unexpected pressure ratio across 408°->412°: ${ratioDrop.toFixed(4)} (${p408.pressureBar} -> ${p412.pressureBar} bar)`
  );
});

test('P4 Repair 2: p64_calorimetry preset matches aluminum (c1=900 J/kg·K) and exact Teq', () => {
  const cal = SIM_REGISTRY.p64_calorimetry;
  assert.ok(cal, 'p64_calorimetry must exist');
  const preset = cal.presets[0];
  assert.ok(preset.name.toLowerCase().includes('nhôm'), `Expected aluminum label, got: ${preset.name}`);
  assert.ok(
    (preset.nameEn || '').toLowerCase().includes('aluminum'),
    `Expected English aluminum label, got: ${preset.nameEn}`
  );
  const out = cal.compute(preset.params);
  const finalT1 = out.samples[out.samples.length - 1].y;
  const expectedTeq = (1 * 900 * 95 + 2 * 4200 * 20) / (1 * 900 + 2 * 4200);
  // At t=30s with tau=7s, T1 approaches Teq within ~1.05°C
  approx(finalT1, expectedTeq, 1.5, 'p64_calorimetry asymptotic Teq');
  assert.ok(out.checks.every((c) => c.passed), 'Calorimetry heat balance check must pass');
});

test('P4 Repair 3: ISA-1976 stratospheric model yields finite positive scramjet compression across 20-45 km', () => {
  for (const altKm of [11, 20, 28, 32, 42]) {
    const res = computeTurbofanScramjetSim({
      ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
      mode: 'ramjet_scramjet',
      machNumber: 5.5,
      altitudeKm: altKm,
      equivalenceRatio: 0.72,
      rampAngleDeg: 14,
    });
    assert.ok(Number.isFinite(res.thrustValue) && res.thrustValue > 0, `Finite positive thrust at ${altKm} km`);
    assert.ok(parseFloat(res.metricB.value) > 1.0, `Oblique shock P2/P1 > 1 at ${altKm} km`);
  }
});

// ---------------------------------------------------------------------------
// 2. PHYSICS ANALYTICAL BENCHMARKS & REGISTRY SWEEP
// ---------------------------------------------------------------------------

test('SIM_REGISTRY sweep: 142/142 catalog coverage, all default runs finite, 100% checks pass', () => {
  const coverage = verifyCatalogCoverage();
  assert.equal(coverage.missing.length, 0, `Missing catalog models: ${coverage.missing.join(', ')}`);
  let checkTotal = 0;
  for (const [id, model] of Object.entries(SIM_REGISTRY)) {
    const out = model.compute(getDefaultParams(model));
    assert.ok(out.samples.length > 0, `${id} must return samples`);
    for (const s of out.samples) {
      assert.ok(Number.isFinite(s.t) && Number.isFinite(s.x) && Number.isFinite(s.y), `${id} non-finite sample`);
    }
    for (const c of out.checks) {
      checkTotal++;
      assert.equal(c.passed, true, `${id} check failed: ${c.labelEn || c.label}`);
    }
  }
  assert.ok(checkTotal >= 200, `Expected >= 200 built-in checks, got ${checkTotal}`);
});

test('Pendulum AGM elliptic period matches small-angle limit and 90° analytic factor', () => {
  const L = 1.0;
  const g = 9.81;
  const t0 = 2 * Math.PI * Math.sqrt(L / g);
  approx(computeExactPendulumPeriod(L, g, 1e-4), t0, 1e-6, 'Small-angle period');
  // At θ0 = 90° (π/2), k = sin(π/4) = 1/√2, 2K(k)/π ≈ 1.180340599
  approx(computeExactPendulumPeriod(L, g, Math.PI / 2) / t0, 1.180340599, 1e-6, '90° elliptic ratio');
});

test('1D Collision conserves momentum and obeys exact restitution KE dissipation', () => {
  const m1 = 2, m2 = 3, v1 = 4, v2 = -1, e = 0.6;
  const out = computeCollisionLab({ m1, m2, v1, v2, e });
  const pBefore = m1 * v1 + m2 * v2;
  const last = out.frames[out.frames.length - 1];
  assert.ok(last.vx2 !== undefined, 'Collision frame must include vx2');
  const pAfter = m1 * last.vx + m2 * last.vx2;
  approx(pAfter, pBefore, 1e-6, 'Total momentum conservation');
  const kBefore = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const kAfter = 0.5 * m1 * last.vx * last.vx + 0.5 * m2 * last.vx2 * last.vx2;
  const expectedLoss = 0.5 * ((m1 * m2) / (m1 + m2)) * (1 - e * e) * Math.pow(v1 - v2, 2);
  approx(kBefore - kAfter, expectedLoss, 1e-5, 'Exact KE dissipation');
});

test('N-Body symplectic integration preserves linear momentum and keeps energy drift bounded', () => {
  const state = createNBodyState('twobody', 'verlet', { massRatio: 0.25 });
  const inv0 = computeForcesAndInvariants(state.bodies, state.G, state.softening, state.invariants.time);
  for (let i = 0; i < 400; i++) {
    stepNBody(state, 4);
  }
  const inv1 = computeForcesAndInvariants(state.bodies, state.G, state.softening, state.invariants.time);
  const dp = Math.hypot(inv1.px - inv0.px, inv1.py - inv0.py);
  assert.ok(dp < 1e-9, `Linear momentum drift too high: ${dp}`);
  const relDE = Math.abs((inv1.totalEnergy - inv0.totalEnergy) / Math.max(1e-6, Math.abs(inv0.totalEnergy)));
  assert.ok(relDE < 1e-2, `Relative energy drift too high: ${relDE}`);
});

test('Radiation pair-production threshold and deterministic seeded PRNG', () => {
  approx(PAIR_THRESHOLD_MEV, 1.0219979, 1e-4, '2·m_e·c² pair threshold');
  const below = getPhotonAttenuation(MATERIAL_BY_ID.lead, 1.0);
  const above = getPhotonAttenuation(MATERIAL_BY_ID.lead, 2.5);
  assert.equal(below.pairProductionCm2G, 0, 'Pair production must be zero below 1.022 MeV');
  assert.ok(above.pairProductionCm2G > 0, 'Pair production must be positive above 1.022 MeV');

  const r1 = createSeededRng(42);
  const r2 = createSeededRng(42);
  assert.equal(r1(), r2(), 'Seeded Mulberry32 PRNG must be deterministic');
});

test('QCD CODATA 2022 ħc and color-singlet/charge conservation', () => {
  approx(HBAR_C_MEV_FM, 197.3269804, 1e-6, 'ħc CODATA 2022');
  const proton = evaluateCustomHadron('baryon', [
    { flavor: 'u', isAnti: false, color: 'r' },
    { flavor: 'u', isAnti: false, color: 'g' },
    { flavor: 'd', isAnti: false, color: 'b' },
  ]);
  assert.equal(proton.validColorSinglet, true, 'uud rgb proton must be valid color singlet');
  assert.equal(proton.electricChargeThirds, 3, 'Proton charge must be +3/3 e');
  assert.equal(proton.baryonNumberThirds, 3, 'Proton baryon number must be +3/3');

  const badColor = evaluateCustomHadron('baryon', [
    { flavor: 'u', isAnti: false, color: 'r' },
    { flavor: 'u', isAnti: false, color: 'r' },
    { flavor: 'd', isAnti: false, color: 'b' },
  ]);
  assert.equal(badColor.validColorSinglet, false, 'uud rrb must be rejected as non-singlet');
});

test('q06_quantum_orbital hydrogen radial probability densities integrate to 1.0 for all 5 orbitals', () => {
  const q = SIM_REGISTRY.q06_quantum_orbital;
  assert.ok(q, 'q06_quantum_orbital must exist in SIM_REGISTRY');
  for (let nIdx = 1; nIdx <= 5; nIdx++) {
    const out = q.compute({ mode: 1, n: nIdx, Lnm: 1 });
    let integral = 0;
    for (let i = 1; i < out.samples.length; i++) {
      const dr = out.samples[i].x - out.samples[i - 1].x;
      const pAvg = 0.5 * ((out.samples[i].extra?.prob ?? 0) + (out.samples[i - 1].extra?.prob ?? 0));
      integral += dr * pAvg;
    }
    approx(integral, 1.0, 0.005, `Hydrogen radial norm for orbital index ${nIdx}`);
    assert.ok(out.checks.every((c) => c.passed), `q06_quantum_orbital checks must pass for n=${nIdx}`);
  }
});

// ---------------------------------------------------------------------------
// 3. CHEMISTRY ANALYTICAL BENCHMARKS
// ---------------------------------------------------------------------------

test('Equation balancer exact rational nullspace on classic combustion and redox reactions', () => {
  const eq1 = analyzeAndBalanceChemicalEquation('C3H8 + O2 -> CO2 + H2O');
  assert.equal(eq1.valid, true);
  assert.deepEqual(
    eq1.reactants.map((r) => r.coefficient),
    [1, 5],
    'Propane combustion reactant coefficients'
  );
  assert.deepEqual(
    eq1.products.map((p) => p.coefficient),
    [3, 4],
    'Propane combustion product coefficients'
  );

  const eq2 = analyzeAndBalanceChemicalEquation('Fe + O2 -> Fe2O3');
  assert.equal(eq2.valid, true);
  assert.deepEqual(eq2.reactants.map((r) => r.coefficient), [4, 3]);
  assert.deepEqual(eq2.products.map((p) => p.coefficient), [2]);
});

test('Titration engine exact alpha fractions, strong equiv pH=7, weak half-equiv pH=pKa', () => {
  const alphas = computeAlphas(5.2, [2.16, 7.21, 12.32]);
  const alphaSum = alphas.reduce((a, b) => a + b, 0);
  approx(alphaSum, 1.0, 1e-12, 'Polyprotic alpha sum');

  // Strong acid / strong base equivalence point
  const strongPreset = getPresetById('hcl_naoh');
  const pHEqStrong = solveExactPH(strongPreset, [], 0.1, 25, 0.1, 25);
  approx(pHEqStrong, 7.0, 1e-4, 'HCl/NaOH equivalence pH');

  // Weak acid half-equivalence point pH ≈ pKa
  const weakPreset = getPresetById('ch3cooh_naoh');
  const pHHalfWeak = solveExactPH(weakPreset, weakPreset.pKas, 0.1, 25, 0.1, 12.5);
  approx(pHHalfWeak, 4.76, 0.05, 'CH3COOH half-equivalence pH ≈ pKa');

  // Diprotic curve sanity check
  const curve = generateTitrationCurve({
    presetId: 'h2c2o4_naoh',
    analyteMolarity: 0.1,
    analyteVolMl: 25,
    titrantMolarity: 0.1,
    indicatorId: 'phenolphthalein',
  });
  assert.ok(curve.equivalencePoints.length === 2, 'Diprotic oxalic acid must show 2 equivalence points');
});

// ---------------------------------------------------------------------------
// 4. BIOLOGY & PROTEIN + ALL 16 .CIF DATASETS
// ---------------------------------------------------------------------------

test('Protein biophysics MW water-loss and pI charge neutrality', () => {
  const seq = 'MKWVTFISLLFLFSSAYS';
  const stats = computeSequenceBiophysics(seq, 1);
  assert.ok(stats.molecularWeightDa > 1800 && stats.molecularWeightDa < 2400, 'Plausible peptide MW');
  const counts: Record<string, number> = {};
  for (const ch of seq) counts[ch] = (counts[ch] || 0) + 1;
  const pI = computeTheoreticalPI(counts, 1);
  const chargeAtPI = computeNetChargeFromCounts(counts, 1, pI);
  approx(chargeAtPI, 0, 0.02, 'Net charge at theoretical pI');
});

test('Molecular engineering reverse-complement involution, restriction digest conservation, Tm sanity', () => {
  const dna = 'ATGGAATTCGCTAGCAAGCTTGGGATCCTAG';
  assert.equal(reverseComplementDna(reverseComplementDna(dna)), dna, 'Reverse complement is involution');
  const digest = digestDnaLinear(dna, ['EcoRI', 'BamHI', 'HindIII']);
  const totalBp = digest.fragments.reduce((sum, f) => sum + f.lengthBp, 0);
  assert.equal(totalBp, dna.length, 'Restriction digest fragment bp sum must equal input length');
  const tm = computeMeltingTempC('ATGCGTACGTAGCTAGCATGC');
  assert.ok(tm > 50 && tm < 75, `Plausible primer Tm: ${tm}`);
});

test('Hodgkin-Huxley action potential: normal spike, TTX block, and TEA prolongation', () => {
  const base = simulateActionPotential({
    stimulusUaCm2: 18,
    myelinated: true,
    axonDiameterUm: 10,
    extracellularPotassiumMm: 4.0,
    blocker: 'none',
  });
  const ttx = simulateActionPotential({
    stimulusUaCm2: 18,
    myelinated: true,
    axonDiameterUm: 10,
    extracellularPotassiumMm: 4.0,
    blocker: 'ttx',
  });
  const tea = simulateActionPotential({
    stimulusUaCm2: 18,
    myelinated: true,
    axonDiameterUm: 10,
    extracellularPotassiumMm: 4.0,
    blocker: 'tea',
  });
  assert.ok(base.fired && base.peakMv > 15, `Normal HH spike expected peak > 15 mV, got ${base.peakMv}`);
  assert.ok(!ttx.fired && ttx.peakMv < -20, `TTX-blocked axon must not spike, got peak ${ttx.peakMv}`);
  const baseWidth = base.samples.filter((s) => s.voltageMv > -20).length;
  const teaWidth = tea.samples.filter((s) => s.voltageMv > -20).length;
  assert.ok(
    teaWidth > baseWidth && tea.minUndershootMv > base.minUndershootMv,
    `TEA must prolong spike (${teaWidth} vs ${baseWidth} samples) and blunt undershoot (${tea.minUndershootMv} vs ${base.minUndershootMv} mV)`
  );
});

test('All 16 curated public/proteins/*.cif files parse with finite coords and exact library parity', () => {
  const dir = path.join(process.cwd(), 'public/proteins');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.cif')).sort();
  assert.equal(files.length, 16, `Expected 16 curated .cif files, found ${files.length}`);

  const diskIds = new Set(files.map((f) => f.replace('.cif', '').toUpperCase()));
  const libIds = new Set(CURATED_PROTEIN_LIBRARY.map((e) => e.pdbId.toUpperCase()));
  assert.deepEqual([...diskIds].sort(), [...libIds].sort(), 'Library and disk .cif IDs must match 1:1');

  const expectedDisulfides: Record<string, number> = {
    '1LYZ': 4,
    '3I40': 3,
    '1HNY': 5,
  };

  for (const file of files) {
    const pdbId = file.replace('.cif', '').toUpperCase();
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const rec = parseMmCifToProteinRecord(text, { pdbId });
    assert.ok(rec.atoms.length > 100, `${pdbId} must contain > 100 atoms`);
    assert.ok(rec.chains.length >= 1, `${pdbId} must contain >= 1 chain`);
    for (const a of rec.atoms) {
      assert.ok(
        Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z),
        `${pdbId} contains non-finite atom coordinates`
      );
    }
    if (pdbId in expectedDisulfides) {
      assert.equal(
        rec.disulfideBonds.length,
        expectedDisulfides[pdbId],
        `${pdbId} disulfide bond count mismatch`
      );
    }
    if (['1LYZ', '2HHB', '3I40'].includes(pdbId)) {
      const checks = runProteinValidationSuite(rec, 'cartoon', 'chain', 'asymmetric_unit', true);
      assert.ok(
        checks.every((c) => c.status === 'PASS'),
        `${pdbId} protein validation check failed: ${checks.filter((c) => c.status !== 'PASS').map((c) => c.id).join(', ')}`
      );
      const bio = analyzeProteinBiophysics(rec);
      assert.ok(Number.isFinite(bio.molecularWeightDa) && bio.molecularWeightDa > 1000, `${pdbId} valid MW`);
    }
  }
});

console.log(`\nALL P4 SCIENTIFIC VALIDATION BENCHMARKS PASSED (${passed}/${passed}).`);
