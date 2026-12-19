import assert from 'node:assert/strict';
import {
  computeLinearSrmSim,
  computeServoMicrostepSim,
  computeSyncExcitedSim,
  DEFAULT_LINEAR_SRM_PARAMS,
  DEFAULT_SERVO_MICROSTEP_PARAMS,
  DEFAULT_SYNC_EXCITED_PARAMS,
} from '../src/propulsion/emEngine';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}`);
    throw err;
  }
}

runTest('Sync Excited: excitation current shifts V-curve PF and excessive load triggers pull-out warning', () => {
  const underExcited = computeSyncExcitedSim({
    ...DEFAULT_SYNC_EXCITED_PARAMS,
    fieldCurrentA: 1.6,
    loadTorqueNm: 45,
  });
  const overExcited = computeSyncExcitedSim({
    ...DEFAULT_SYNC_EXCITED_PARAMS,
    fieldCurrentA: 7.4,
    loadTorqueNm: 45,
  });

  assert.ok(underExcited.metricB.value.includes('Lag'), `Expected Lag PF at low If, got ${underExcited.metricB.value}`);
  assert.ok(overExcited.metricB.value.includes('Lead'), `Expected Lead PF at high If, got ${overExcited.metricB.value}`);
  assert.ok(underExcited.primaryCurve.length >= 25);

  const overloaded = computeSyncExcitedSim({
    ...DEFAULT_SYNC_EXCITED_PARAMS,
    fieldCurrentA: 1.4,
    loadTorqueNm: 155,
  });
  assert.equal(overloaded.stabilityAlert, true, 'Overloaded under-excited motor should trigger pull-out risk');
});

runTest('Servo & Microstep: closed-loop PID tracks target, Kd reduces overshoot, microstepping smooths ripple', () => {
  const underdamped = computeServoMicrostepSim({
    ...DEFAULT_SERVO_MICROSTEP_PARAMS,
    kp: 16,
    kd: 0.06,
    microstepDivisor: 1,
  });
  const wellDamped = computeServoMicrostepSim({
    ...DEFAULT_SERVO_MICROSTEP_PARAMS,
    kp: 8,
    kd: 0.55,
    microstepDivisor: 32,
  });

  const ovUnder = parseFloat(underdamped.metricB.value);
  const ovWell = parseFloat(wellDamped.metricB.value);
  assert.ok(ovWell < ovUnder, `Expected well-damped overshoot (${ovWell}%) < underdamped (${ovUnder}%)`);
  assert.ok(
    wellDamped.torqueRipplePct < underdamped.torqueRipplePct,
    '1/32 microstepping must exhibit lower torque ripple than full-step 1/1'
  );
  const steadyErr = parseFloat(wellDamped.metricD.value);
  assert.ok(steadyErr < 2.5, `Expected closed-loop steady error < 2.5 deg, got ${steadyErr}`);
});

runTest('Linear & Rotary SRM: supports rotary N·m and linear N thrust, flags late-dwell braking torque', () => {
  const rotary = computeLinearSrmSim({
    ...DEFAULT_LINEAR_SRM_PARAMS,
    topology: 'rotary_srm',
    phaseCurrentA: 16,
  });
  const linear = computeLinearSrmSim({
    ...DEFAULT_LINEAR_SRM_PARAMS,
    topology: 'linear_srm',
    phaseCurrentA: 16,
  });
  const lateDwell = computeLinearSrmSim({
    ...DEFAULT_LINEAR_SRM_PARAMS,
    topology: 'rotary_srm',
    turnOnAngleDeg: 10,
    dwellAngleDeg: 40,
  });

  assert.equal(rotary.torqueOrForceUnit, 'N·m');
  assert.equal(linear.torqueOrForceUnit, 'N');
  assert.ok(rotary.torqueOrForceValue > 0);
  assert.ok(linear.torqueOrForceValue > 0);
  assert.equal(lateDwell.stabilityAlert, true, 'Late turn-off past aligned position must warn of braking torque');
});

console.log('All Propulsion Phase 2 electromagnetic & control tests passed (3/3).');
