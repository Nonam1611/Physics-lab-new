import assert from 'node:assert/strict';
import {
  computeFusionMhdSim,
  computeIonHallSim,
  computeTurbofanScramjetSim,
  DEFAULT_FUSION_MHD_PARAMS,
  DEFAULT_ION_HALL_PARAMS,
  DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
} from '../src/propulsion/aeroPlasmaEngine';
import { evaluatePhase3Occlusion } from '../src/propulsion/cullingUtils';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}`);
    throw err;
  }
}

runTest('Turbofan & Scramjet: higher BPR lowers TSFC, oblique shock compresses flow, and low Mach triggers unstart', () => {
  const lowBpr = computeTurbofanScramjetSim({
    ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
    mode: 'turbofan',
    bypassRatio: 2.5,
  });
  const highBpr = computeTurbofanScramjetSim({
    ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
    mode: 'turbofan',
    bypassRatio: 11.5,
  });

  const tsfcLow = parseFloat(lowBpr.metricC.value);
  const tsfcHigh = parseFloat(highBpr.metricC.value);
  assert.ok(highBpr.thrustValue > 0 && highBpr.specificImpulseSec > 1000);
  assert.ok(tsfcHigh < tsfcLow, `Expected high BPR TSFC (${tsfcHigh}) < low BPR TSFC (${tsfcLow})`);

  const scramCruise = computeTurbofanScramjetSim({
    ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
    mode: 'ramjet_scramjet',
    machNumber: 5.5,
    altitudeKm: 28,
    equivalenceRatio: 0.72,
    rampAngleDeg: 14,
  });
  const shockRatio = parseFloat(scramCruise.metricB.value);
  assert.ok(shockRatio > 1.0, `Expected oblique shock compression P2/P1 > 1, got ${shockRatio}`);
  assert.equal(scramCruise.stabilityAlert, false);

  const scramUnstart = computeTurbofanScramjetSim({
    ...DEFAULT_TURBOFAN_SCRAMJET_PARAMS,
    mode: 'ramjet_scramjet',
    machNumber: 2.0,
    altitudeKm: 20,
    equivalenceRatio: 0.9,
  });
  assert.equal(scramUnstart.stabilityAlert, true, 'Scramjet at Mach 2.0 must trigger thermal unstart warning');
});

runTest('Ion & Hall Thruster: higher voltage raises exhaust velocity/Isp, Krypton beats Xenon velocity, weak B-field warns', () => {
  const lowV = computeIonHallSim({
    ...DEFAULT_ION_HALL_PARAMS,
    dischargeVoltageV: 300,
    propellant: 'xenon',
  });
  const highV = computeIonHallSim({
    ...DEFAULT_ION_HALL_PARAMS,
    dischargeVoltageV: 1800,
    propellant: 'xenon',
  });
  const krypton = computeIonHallSim({
    ...DEFAULT_ION_HALL_PARAMS,
    dischargeVoltageV: 1800,
    propellant: 'krypton',
  });
  const weakMag = computeIonHallSim({
    ...DEFAULT_ION_HALL_PARAMS,
    magneticFieldMt: 10,
  });

  assert.ok(highV.exhaustVelocityKmS > lowV.exhaustVelocityKmS);
  assert.ok(highV.specificImpulseSec > lowV.specificImpulseSec);
  assert.ok(
    krypton.exhaustVelocityKmS > highV.exhaustVelocityKmS,
    `Lighter Krypton (${krypton.exhaustVelocityKmS} km/s) must exhaust faster than Xenon (${highV.exhaustVelocityKmS} km/s)`
  );
  assert.equal(weakMag.stabilityAlert, true, 'Weak radial B-field (<13.5 mT) must warn of lost electron confinement');
});

runTest('Fusion Mirror & MHD Channel: checks plasma beta confinement limit and Lorentz JxB vs Joule heating', () => {
  const confinedFusion = computeFusionMhdSim({
    ...DEFAULT_FUSION_MHD_PARAMS,
    concept: 'fusion_mirror',
    magneticFieldT: 10.5,
    plasmaTempKevOrCond: 22,
    densityOrCurrent: 1.8,
  });
  const highBetaFusion = computeFusionMhdSim({
    ...DEFAULT_FUSION_MHD_PARAMS,
    concept: 'fusion_mirror',
    magneticFieldT: 2.5,
    plasmaTempKevOrCond: 36,
    densityOrCurrent: 5.0,
  });

  assert.ok(parseFloat(confinedFusion.metricB.value) > 0, 'Fusion power MW must be positive');
  assert.ok(confinedFusion.specificImpulseSec > 5000);
  assert.equal(confinedFusion.stabilityAlert, false);
  assert.equal(highBetaFusion.stabilityAlert, true, 'Plasma beta >= 0.85 must trigger magnetic disruption alert');

  const mhdCruise = computeFusionMhdSim({
    ...DEFAULT_FUSION_MHD_PARAMS,
    concept: 'mhd_channel',
    magneticFieldT: 9.0,
    plasmaTempKevOrCond: 36,
    densityOrCurrent: 2.0,
  });
  const mhdOverheat = computeFusionMhdSim({
    ...DEFAULT_FUSION_MHD_PARAMS,
    concept: 'mhd_channel',
    magneticFieldT: 2.0,
    plasmaTempKevOrCond: 4,
    densityOrCurrent: 6.0,
  });

  assert.ok(parseFloat(mhdCruise.metricA.value) > 0, 'MHD Lorentz force kN must be positive');
  assert.equal(mhdCruise.stabilityAlert, false);
  assert.equal(mhdOverheat.stabilityAlert, true, 'Excessive Joule heating vs Lorentz power must trigger alert');
});

runTest('Phase 3 3D Occlusion Culling: hides core/chamber internals and plumes at blind angles behind closed or uncut shells', () => {
  // Cutaway open + front-facing camera -> everything visible
  const openFront = evaluatePhase3Occlusion({
    engineId: 'turbofan_scramjet',
    cutawayPct: 62,
    camDirX: 0.48,
    camDirY: 0.3,
    camDirZ: 0.82,
    jetMode: 'turbofan',
  });
  assert.equal(openFront.showCoreInternals, true);
  assert.equal(openFront.showExhaustPlume, true);

  // Looking at un-sliced rear (-Z) side blind spot -> core internals occluded
  const backSideBlind = evaluatePhase3Occlusion({
    engineId: 'turbofan_scramjet',
    cutawayPct: 62,
    camDirX: 0.1,
    camDirY: 0.1,
    camDirZ: -0.98,
    jetMode: 'turbofan',
  });
  assert.equal(backSideBlind.showCoreInternals, false);

  // Closed turbofan dead-ahead intake -> exhaust plume occluded behind nacelle
  const noseBlind = evaluatePhase3Occlusion({
    engineId: 'turbofan_scramjet',
    cutawayPct: 0,
    camDirX: -0.95,
    camDirY: 0.05,
    camDirZ: 0.3,
    jetMode: 'turbofan',
  });
  assert.equal(noseBlind.showExhaustPlume, false);

  // Ion thruster viewed from behind closed hull -> front discharge & internal ceramic channel hidden
  const ionRearBlind = evaluatePhase3Occlusion({
    engineId: 'ion_hall',
    cutawayPct: 0,
    camDirX: -0.65,
    camDirY: 0.2,
    camDirZ: 0.73,
  });
  assert.equal(ionRearBlind.showCoreInternals, false);
  assert.equal(ionRearBlind.showFrontStage, false);

  // MHD channel side blind spot hides interior vs open magnetic mirror keeps core visible
  const mhdBlind = evaluatePhase3Occlusion({
    engineId: 'fusion_mhd',
    cutawayPct: 0,
    camDirX: 0.05,
    camDirY: 0.15,
    camDirZ: 0.98,
    fusionConcept: 'mhd_channel',
  });
  const mirrorOpen = evaluatePhase3Occlusion({
    engineId: 'fusion_mhd',
    cutawayPct: 0,
    camDirX: 0.05,
    camDirY: 0.15,
    camDirZ: 0.98,
    fusionConcept: 'fusion_mirror',
  });
  assert.equal(mhdBlind.showCoreInternals, false);
  assert.equal(mirrorOpen.showCoreInternals, true);
});

console.log('All Propulsion Phase 3 jet, space, plasma & 3D culling tests passed (4/4).');
