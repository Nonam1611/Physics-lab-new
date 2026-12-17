import assert from 'node:assert/strict';
import {
  ACTION_POTENTIAL_PRESETS,
  simulateActionPotential,
  simulateVirusKinetics,
  VIRUS_CYCLE_PRESETS,
} from '../src/biology/neuroVirologyEngine';

let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function main() {
  // 1. Lytic cycle burst & antiviral dose response
  check('simulateVirusKinetics models Phage T4 eclipse, burst release, and antiviral inhibition', () => {
    const baseline = simulateVirusKinetics(VIRUS_CYCLE_PRESETS[0].params);
    assert.equal(baseline.effectiveBurstSize, 180);
    assert.ok(baseline.peakExtracellularPFU > 140);
    assert.ok(baseline.hostSurvivalAt90MinPct < 20);

    const treated = simulateVirusKinetics({
      ...VIRUS_CYCLE_PRESETS[0].params,
      antiviralInhibitionPct: 75,
    });
    assert.equal(treated.effectiveBurstSize, 45);
    assert.ok(treated.peakExtracellularPFU < baseline.peakExtracellularPFU * 0.35);
  });

  // 2. Lysogenic dormancy vs UV prophage induction
  check('simulateVirusKinetics keeps lysogenic host viable until UV induction triggers lysis', () => {
    const dormant = simulateVirusKinetics(VIRUS_CYCLE_PRESETS[1].params);
    assert.ok(dormant.hostSurvivalAt90MinPct > 90);
    assert.ok(dormant.timeline[dormant.timeline.length - 1].lysogenicHostPct > 50);

    const uv = simulateVirusKinetics({
      ...VIRUS_CYCLE_PRESETS[1].params,
      uvInduction: true,
    });
    assert.ok(uv.hostSurvivalAt90MinPct < 40);
    assert.ok(uv.peakExtracellularPFU > dormant.peakExtracellularPFU * 3);
  });

  // 3. Enveloped +ssRNA budding cycle
  check('simulateVirusKinetics models continuous enveloped virus budding release', () => {
    const env = simulateVirusKinetics(VIRUS_CYCLE_PRESETS[2].params);
    assert.equal(env.stages.length, 5);
    assert.ok(env.peakExtracellularPFU > 150);
    assert.ok(env.hostSurvivalAt90MinPct > 25);
  });

  // 4. Hodgkin-Huxley All-or-None firing vs subthreshold graded response
  check('simulateActionPotential enforces All-or-None threshold, overshoot, and hyperpolarization', () => {
    const normal = simulateActionPotential(ACTION_POTENTIAL_PRESETS[0].params);
    assert.equal(normal.fired, true);
    assert.ok(normal.peakMv > 20, `Expected overshoot > +20 mV, got ${normal.peakMv}`);
    assert.ok(normal.minUndershootMv < normal.restingPotentialMv, 'Expected post-spike hyperpolarization');
    assert.ok(normal.synapticVesicleReleasePct > 70);

    const sub = simulateActionPotential(ACTION_POTENTIAL_PRESETS[2].params);
    assert.equal(sub.fired, false);
    assert.ok(sub.peakMv < -40);
    assert.equal(sub.synapticVesicleReleasePct, 0);
    assert.equal(sub.conductionVelocityMs, 0);
  });

  // 5. Pharmacology (TTX & TEA) + Myelin Saltatory velocity + Nernst K+ shift
  check('simulateActionPotential captures TTX Na+ block, TEA K+ prolongation, and myelin velocity gain', () => {
    const myelinated = simulateActionPotential(ACTION_POTENTIAL_PRESETS[0].params);
    const unmyelinated = simulateActionPotential({
      ...ACTION_POTENTIAL_PRESETS[0].params,
      myelinated: false,
    });
    assert.ok(myelinated.conductionVelocityMs > unmyelinated.conductionVelocityMs * 8);

    const ttx = simulateActionPotential(ACTION_POTENTIAL_PRESETS[3].params);
    assert.equal(ttx.fired, false);
    const maxGNaTtx = Math.max(...ttx.samples.map((s) => s.gNa));
    const maxGNaNorm = Math.max(...myelinated.samples.map((s) => s.gNa));
    assert.ok(maxGNaTtx < maxGNaNorm * 0.1);

    const tea = simulateActionPotential(ACTION_POTENTIAL_PRESETS[4].params);
    assert.equal(tea.fired, true);
    const maxGKTea = Math.max(...tea.samples.map((s) => s.gK));
    const maxGKNorm = Math.max(...myelinated.samples.map((s) => s.gK));
    assert.ok(maxGKTea < maxGKNorm * 0.3);

    const hyperkalemia = simulateActionPotential({
      ...ACTION_POTENTIAL_PRESETS[0].params,
      extracellularPotassiumMm: 10,
    });
    assert.ok(hyperkalemia.restingPotentialMv > myelinated.restingPotentialMv + 10);
  });

  console.log(`\nAll ${passed} Biology P3 virology & neurophysiology checks passed.`);
}

main();
