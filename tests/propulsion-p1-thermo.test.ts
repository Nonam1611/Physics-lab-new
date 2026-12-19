import assert from 'node:assert/strict';
import {
  computeStirlingCycle,
  computeVcrCycle,
  computeWankelCycle,
  DEFAULT_STIRLING_PARAMS,
  DEFAULT_VCR_PARAMS,
  DEFAULT_WANKEL_PARAMS,
} from '../src/propulsion/thermoEngine';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}`);
    throw err;
  }
}

runTest('VCR: compression ratio raises efficiency and obeys V_c = V_d / (CR - 1)', () => {
  const lowCr = computeVcrCycle({
    ...DEFAULT_VCR_PARAMS,
    compressionRatio: 8.5,
    boostBar: 0.4,
  });
  const highCr = computeVcrCycle({
    ...DEFAULT_VCR_PARAMS,
    compressionRatio: 13.5,
    boostBar: 0.4,
  });

  assert.ok(
    highCr.thermalEfficiencyPct > lowCr.thermalEfficiencyPct,
    `Expected high CR (${highCr.thermalEfficiencyPct}%) > low CR (${lowCr.thermalEfficiencyPct}%)`
  );

  // V_d = 1600 cc across 5 cylinders (320 cc/cyl) -> per-cylinder clearance volume shrinks as CR increases
  const expectedLowCc = (1600 / 5) / (8.5 - 1);
  const expectedHighCc = (1600 / 5) / (13.5 - 1);
  assert.ok(Math.abs(lowCr.clearanceVolumeCc - expectedLowCc) < 0.2);
  assert.ok(Math.abs(highCr.clearanceVolumeCc - expectedHighCc) < 0.2);
  assert.ok(highCr.indicatedWorkJPerCycle > 0);
  assert.equal(lowCr.cyclePoints.length, 181);
});

runTest('VCR: high boost at high compression flags knock risk and lowering CR restores safety margin', () => {
  const knocking = computeVcrCycle({
    ...DEFAULT_VCR_PARAMS,
    compressionRatio: 13.5,
    boostBar: 1.6,
    fuelOctane: 95,
  });
  const vcrRetarded = computeVcrCycle({
    ...DEFAULT_VCR_PARAMS,
    compressionRatio: 8.2,
    boostBar: 1.6,
    fuelOctane: 95,
  });

  assert.ok((knocking.knockMarginPct ?? 0) < 0, 'Expected knock warning when boost=1.6 bar & CR=13.5:1');
  assert.ok((vcrRetarded.knockMarginPct ?? 0) > 0, 'Expected positive knock margin after VCR lowers CR to 8.2:1');
  assert.ok(vcrRetarded.peakPressureBar < knocking.peakPressureBar);
});

runTest('Wankel: smoother torque ripple than piston VCR and apex seal blow-by degrades output', () => {
  const tightSeal = computeWankelCycle({
    ...DEFAULT_WANKEL_PARAMS,
    apexSealLeakagePct: 0.5,
  });
  const wornSeal = computeWankelCycle({
    ...DEFAULT_WANKEL_PARAMS,
    apexSealLeakagePct: 10.0,
  });
  const vcr = computeVcrCycle(DEFAULT_VCR_PARAMS);

  assert.ok(tightSeal.indicatedWorkJPerCycle > 0);
  assert.ok(tightSeal.torqueRipplePct < vcr.torqueRipplePct, 'Wankel torque ripple must be smoother than 5-cyl piston');
  assert.ok(
    wornSeal.brakePowerKw < tightSeal.brakePowerKw,
    `Expected worn apex seals (${wornSeal.brakePowerKw} kW) < tight seals (${tightSeal.brakePowerKw} kW)`
  );
  assert.ok(wornSeal.peakPressureBar < tightSeal.peakPressureBar);
});

runTest('Stirling: closed-cycle efficiency obeys Carnot bound and scales with regenerator effectiveness', () => {
  const lowRegen = computeStirlingCycle({
    ...DEFAULT_STIRLING_PARAMS,
    regeneratorEffPct: 50,
  });
  const highRegen = computeStirlingCycle({
    ...DEFAULT_STIRLING_PARAMS,
    regeneratorEffPct: 96,
  });
  const hotter = computeStirlingCycle({
    ...DEFAULT_STIRLING_PARAMS,
    hotTempK: 1120,
    regeneratorEffPct: 90,
  });

  assert.ok(lowRegen.carnotLimitPct !== undefined && highRegen.carnotLimitPct !== undefined);
  assert.ok(
    lowRegen.thermalEfficiencyPct < lowRegen.carnotLimitPct!,
    'Stirling thermal efficiency must stay below Carnot bound'
  );
  assert.ok(
    highRegen.thermalEfficiencyPct < highRegen.carnotLimitPct!,
    'High-regen Stirling must stay below Carnot bound'
  );
  assert.ok(
    highRegen.thermalEfficiencyPct > lowRegen.thermalEfficiencyPct,
    `Expected regen 96% (${highRegen.thermalEfficiencyPct}%) > regen 50% (${lowRegen.thermalEfficiencyPct}%)`
  );
  assert.ok(hotter.carnotLimitPct! > highRegen.carnotLimitPct!);
  assert.ok(hotter.brakePowerKw > highRegen.brakePowerKw);
});

console.log('All Propulsion Phase 1 thermodynamic tests passed (4/4).');
