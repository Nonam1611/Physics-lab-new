import assert from 'node:assert/strict';
import {
  addReagentToVessel,
  buildLabLogCsv,
  computeVesselMetrics,
  createEmptyVessel,
  mixBatchInVessel,
  type LogEntry,
} from '../src/chemistry/lab3d/lab3dEngine';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS  ${name}`);
}

runTest('Strong acid + strong base neutralization is exothermic and hits neutral pH 7.00', () => {
  const s0 = createEmptyVessel('bromothymol_blue', 25);
  const s1 = addReagentToVessel(s0, 'HCl', { volumeMl: 25, molarity: 1.0 });
  assert(s1.metrics.pH < 1.0);
  const s2 = addReagentToVessel(s1.nextState, 'NaOH', { volumeMl: 25, molarity: 1.0 });
  assert(Math.abs(s2.metrics.pH - 7.0) < 0.05);
  assert(s2.totalEnthalpyKj < -1.0);
  assert(s2.deltaTempC > 4.0);
});

runTest('AgNO3 + NaCl precipitates exact stoichiometric mass of AgCl', () => {
  const s0 = createEmptyVessel('none', 25);
  const s1 = addReagentToVessel(s0, 'AgNO3', { volumeMl: 20, molarity: 0.5 });
  const s2 = addReagentToVessel(s1.nextState, 'NaCl', { volumeMl: 30, molarity: 0.5 });
  const expectedG = 0.01 * 143.32;
  assert(Math.abs(s2.metrics.precipitateTotalG - expectedG) < 0.05);
  assert.equal(s2.metrics.dominantPrecipitate, 'AgCl');
});

runTest('AlCl3 + NaOH forms Al(OH)3 precipitate then redissolves with excess NaOH', () => {
  const s0 = createEmptyVessel('none', 25);
  const s1 = addReagentToVessel(s0, 'AlCl3', { volumeMl: 20, molarity: 0.5 });
  const s2 = addReagentToVessel(s1.nextState, 'NaOH', { volumeMl: 30, molarity: 1.0 });
  assert(s2.metrics.precipitateTotalG > 0.7);
  const s3 = addReagentToVessel(s2.nextState, 'NaOH', { volumeMl: 15, molarity: 1.0 });
  assert(s3.metrics.precipitateTotalG < 0.05);
});

runTest('Zn + HCl produces H2 gas exothermically and consumes limiting zinc', () => {
  const s0 = createEmptyVessel('none', 25);
  const s1 = addReagentToVessel(s0, 'HCl', { volumeMl: 50, molarity: 2.0 });
  const s2 = addReagentToVessel(s1.nextState, 'Zn', { grams: 1.3076 });
  assert(s2.metrics.gasTotalMl > 450 && s2.metrics.gasTotalMl < 540);
  assert.equal(s2.metrics.activeGasFormula, 'H₂');
  assert(s2.metrics.unreactedMetalG < 0.05);
});

runTest('Na2CO3 + HCl evolves CO2 gas cleanly', () => {
  const s0 = createEmptyVessel('phenolphthalein', 25);
  const s1 = addReagentToVessel(s0, 'Na2CO3', { volumeMl: 20, molarity: 0.5 });
  const s2 = addReagentToVessel(s1.nextState, 'HCl', { volumeMl: 25, molarity: 1.0 });
  assert(s2.metrics.gasTotalMl > 220 && s2.metrics.gasTotalMl < 270);
  assert.equal(s2.metrics.activeGasFormula, 'CO₂');
});

runTest('NH4NO3 dissolution is strongly endothermic and cools water', () => {
  const s0 = createEmptyVessel('none', 25);
  const s1 = addReagentToVessel(s0, 'H2O', { volumeMl: 50 });
  const s2 = addReagentToVessel(s1.nextState, 'NH4NO3', { grams: 16.0 });
  assert(s2.totalEnthalpyKj > 4.0);
  assert(s2.nextState.temperatureC < 10.0);
  assert.equal(computeVesselMetrics(s2.nextState).thermalState, 'endothermic');
});

// Wave 2 Tests
runTest('Batch FeSO4 + H2SO4 + HNO3 oxidizes Fe2+ to Fe3+ and logs oxidation states', () => {
  const s0 = createEmptyVessel('none', 25);
  const res = mixBatchInVessel(s0, [
    { reagentId: 'FeSO4', volumeMl: 30, molarity: 0.6 },
    { reagentId: 'H2SO4', volumeMl: 15, molarity: 1.5 },
    { reagentId: 'HNO3', volumeMl: 20, molarity: 10.0 },
  ]);
  assert(res.metrics.gasTotalMl > 100, `Expected NO2 gas > 100 mL, got ${res.metrics.gasTotalMl}`);
  assert(res.metrics.no2Intensity > 0.3, 'Expected visible NO2 brown fume intensity');
  assert(res.metrics.oxidationSteps.some((o) => o.element === 'Fe' && o.from === '+2' && o.to === '+3'));
  assert(res.metrics.oxidationSteps.some((o) => o.element === 'N' && o.from === '+5'));
  assert(res.metrics.safetyAlerts.some((a) => a.code === 'TOXIC_NO2' && a.severity === 'danger'));
});

runTest('Fe2(SO4)3 + HNO3 and Fe2O3 + HNO3 produce NO redox gas', () => {
  const sA = createEmptyVessel('none', 25);
  const rA = mixBatchInVessel(sA, [
    { reagentId: 'Fe2SO43', volumeMl: 30, molarity: 0.3 },
    { reagentId: 'HNO3', volumeMl: 20, molarity: 10.0 },
  ]);
  assert.equal(rA.metrics.gasTotalMl, 0, 'Fe3+ salt should not evolve redox gas');
  assert.equal(rA.events[0]?.kind, 'none');

  const sB = createEmptyVessel('none', 25);
  const rB = mixBatchInVessel(sB, [
    { reagentId: 'H2O', volumeMl: 20 },
    { reagentId: 'Fe2O3', grams: 1.6 },
    { reagentId: 'HNO3', volumeMl: 25, molarity: 6.0 },
  ]);
  assert.equal(rB.metrics.gasTotalMl, 0, 'Fe2O3 acid-oxide dissolution should not evolve gas');
  assert((rB.nextState.moles.Fe3 ?? 0) > 0.015, 'Expected dissolved Fe3+');
});

runTest('Cu + conc. HNO3 emits toxic NO2 fumes and blue Cu2+ solution', () => {
  const res = mixBatchInVessel(createEmptyVessel('none', 25), [
    { reagentId: 'Cu', grams: 1.6 },
    { reagentId: 'HNO3', volumeMl: 25, molarity: 12.0 },
  ]);
  assert.equal(res.metrics.activeGasFormula, 'NO₂');
  assert(res.metrics.no2Intensity > 0.8);
  assert(res.metrics.safetyAlerts.some((a) => a.code === 'TOXIC_NO2'));
  assert(res.metrics.safetyAlerts.some((a) => a.code === 'CONC_HNO3'));
});

runTest('Complexation: CuSO4 + NH3 forms [Cu(NH3)4]2+ and FeCl3 + KSCN forms [Fe(SCN)]2+', () => {
  const rCu = mixBatchInVessel(createEmptyVessel('none', 25), [
    { reagentId: 'CuSO4', volumeMl: 25, molarity: 0.3 },
    { reagentId: 'NH3', volumeMl: 30, molarity: 2.5 },
  ]);
  assert((rCu.nextState.moles.CuNH34 ?? 0) > 0.005);
  assert(rCu.metrics.colorLabel.vi.includes('Cu(NH₃)₄'));

  const rFe = mixBatchInVessel(createEmptyVessel('none', 25), [
    { reagentId: 'FeCl3', volumeMl: 25, molarity: 0.2 },
    { reagentId: 'KSCN', volumeMl: 15, molarity: 0.4 },
  ]);
  assert((rFe.nextState.moles.FeSCN ?? 0) > 0.003);
  assert(rFe.metrics.colorLabel.vi.includes('Fe(SCN)'));
});

runTest('Metal displacement: Fe + CuSO4 plates Cu and Cu + AgNO3 plates Ag', () => {
  const r1 = mixBatchInVessel(createEmptyVessel('none', 25), [
    { reagentId: 'CuSO4', volumeMl: 40, molarity: 0.3 },
    { reagentId: 'Fe', grams: 1.5 },
  ]);
  assert(r1.metrics.platedMetalG > 0.6, 'Expected plated copper');

  const r2 = mixBatchInVessel(createEmptyVessel('none', 25), [
    { reagentId: 'AgNO3', volumeMl: 40, molarity: 0.4 },
    { reagentId: 'Cu', grams: 1.5 },
  ]);
  assert(r2.metrics.platedMetalG > 1.2, 'Expected plated silver crystals');
  assert((r2.nextState.moles.Cu2 ?? 0) > 0.005);
});

runTest('Mixing non-reacting species reports no reaction honestly and CSV exports cleanly', () => {
  const s0 = createEmptyVessel('none', 25);
  const s1 = addReagentToVessel(s0, 'NaCl', { volumeMl: 20, molarity: 0.5 });
  const s2 = addReagentToVessel(s1.nextState, 'H2O', { volumeMl: 30 });
  assert.equal(s2.events[0]?.kind, 'none');
  const logs: LogEntry[] = [
    {
      step: 1,
      timeSec: 0,
      actionLabel: 'Add H2O',
      equations: ['H2O'],
      pH: 7,
      temperatureC: 25,
      enthalpyKj: 0,
      precipitateG: 0,
      gasMl: 0,
      note: 'Dilution',
    },
  ];
  assert(buildLabLogCsv(logs).includes('Step,Time_s,Action'));
});

console.log('ALL LAB 3D ENGINE TESTS PASSED (12/12)');
