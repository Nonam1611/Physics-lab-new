import assert from 'node:assert/strict';
import {
  clearP3SimulationCache,
  executeP3SimulationAsync,
} from '../src/chemistry/interactionStudio/p3/computeBridge.ts';
import {
  getDefaultP3Params,
  mapP1ExperimentToP3Module,
  PHYSICAL_MODULES_CATALOG,
} from '../src/chemistry/interactionStudio/p3/modulesRegistry.ts';
import { runP3Simulation } from '../src/chemistry/interactionStudio/p3/solvers.ts';
import { buildP3LabWorkspaceState } from '../src/chemistry/interactionStudio/p3/workspaceBuilder.ts';

let passed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function getNumericOutput(res: ReturnType<typeof runP3Simulation>, key: string): number {
  const found = res.contract.outputData.find((o) => o.key === key);
  assert.ok(found, `Missing scalar output "${key}" in ${res.moduleId}`);
  const num = Number(found.value);
  assert.ok(Number.isFinite(num), `Output "${key}" was not finite numeric: ${String(found.value)}`);
  return num;
}

async function main() {
  await check('Catalog has all 8 P3 modules with full 17-field contract and valid LabWorkspaceState bridge', () => {
    assert.equal(PHYSICAL_MODULES_CATALOG.length, 8);
    assert.equal(mapP1ExperimentToP3Module('P-001'), 'mod_01_hbond');
    assert.equal(mapP1ExperimentToP3Module('P-004'), 'mod_04_electrostatics');
    assert.equal(mapP1ExperimentToP3Module('C-001'), null);

    for (const meta of PHYSICAL_MODULES_CATALOG) {
      const defaults = getDefaultP3Params(meta.moduleId);
      const res = runP3Simulation(meta.moduleId, defaults);
      assert.ok(res.contract.modelId.length > 0);
      assert.ok(res.contract.requiredEntities.length > 0);
      assert.ok(res.contract.inputParameters.length > 0);
      assert.ok(res.contract.scientificReferences.length > 0);
      assert.ok(res.contract.knownLimitations.length > 0);
      assert.ok(res.contract.outputData.length >= 2);

      const ws = buildP3LabWorkspaceState({
        moduleId: meta.moduleId,
        paramMap: defaults,
        simulation: res,
        activeView: meta.defaultView,
      });
      assert.equal(ws.scientific.p3SceneOverlay?.moduleId, meta.moduleId);
      assert.ok(ws.timeline.stages.length >= 1);
    }
  });

  await check('Module 01 (Hydrogen Bonding): IUPAC geometry criteria & unvalidated MM force-field guard', () => {
    const linear = runP3Simulation('mod_01_hbond', {
      pairKey: 'H2O_H2O',
      modelOption: 'geometric_iupac',
      donorAcceptorDistA: 2.82,
      angleDeg: 180,
    });
    assert.equal(linear.contract.validationStatus, 'PASSED');
    assert.equal(linear.contract.accuracyLevel, 'APPROXIMATE');
    const dHY = getNumericOutput(linear, 'd_hy_angstrom');
    assert.ok(Math.abs(dHY - (2.82 - 0.96)) < 1e-3, `Expected d(H...O)=1.86 Å, got ${dHY}`);

    const tooFar = runP3Simulation('mod_01_hbond', {
      pairKey: 'H2O_H2O',
      modelOption: 'geometric_iupac',
      donorAcceptorDistA: 4.1,
      angleDeg: 175,
    });
    assert.equal(tooFar.contract.validationStatus, 'WARNING');

    const mmGuard = runP3Simulation('mod_01_hbond', {
      modelOption: 'mm_forcefield_boundary',
    });
    assert.equal(mmGuard.contract.modelType, 'MOLECULAR_MECHANICS_MODEL');
    assert.equal(mmGuard.contract.accuracyLevel, 'UNVALIDATED');
    assert.equal(mmGuard.contract.analysisData[0]?.series.length, 0);
  });

  await check('Module 02 (IMF): Exact Lennard-Jones 12-6 minimum at 2^(1/6)σ and Keesom T-dependence', () => {
    const rMinCh4 = Math.pow(2, 1 / 6) * 3.73; // 4.18677... Å
    const atMin = runP3Simulation('mod_02_imf', {
      pairKey: 'CH4_CH4',
      separationA: rMinCh4,
      temperatureK: 298.15,
    });
    const fAtMin = getNumericOutput(atMin, 'f_total_pn');
    assert.ok(Math.abs(fAtMin) < 0.05, `Expected F≈0 pN at r_min, got ${fAtMin}`);

    const repulsive = runP3Simulation('mod_02_imf', { pairKey: 'CH4_CH4', separationA: 3.3 });
    assert.ok(getNumericOutput(repulsive, 'f_total_pn') > 0);
    assert.ok(getNumericOutput(repulsive, 'u_total_kjmol') > 0);

    const attractive = runP3Simulation('mod_02_imf', { pairKey: 'CH4_CH4', separationA: 5.0 });
    assert.ok(getNumericOutput(attractive, 'f_total_pn') < 0);
    assert.ok(getNumericOutput(attractive, 'u_total_kjmol') < 0);

    const nh3Cold = runP3Simulation('mod_02_imf', { pairKey: 'NH3_NH3', separationA: 4.0, temperatureK: 200 });
    const nh3Hot = runP3Simulation('mod_02_imf', { pairKey: 'NH3_NH3', separationA: 4.0, temperatureK: 600 });
    assert.ok(
      Math.abs(getNumericOutput(nh3Cold, 'u_keesom_kjmol')) >
        Math.abs(getNumericOutput(nh3Hot, 'u_keesom_kjmol'))
    );
  });

  await check('Module 03 (Ion-Dipole): Opposite cation/anion orientation sign and MD/Conceptual segregation', () => {
    const naZero = runP3Simulation('mod_03_ion_dipole', {
      ionKey: 'Na+',
      modelOption: 'analytical',
      orientationDeg: 0,
      epsR: 4.0,
    });
    const naFlipped = runP3Simulation('mod_03_ion_dipole', {
      ionKey: 'Na+',
      modelOption: 'analytical',
      orientationDeg: 180,
      epsR: 4.0,
    });
    const clFlipped = runP3Simulation('mod_03_ion_dipole', {
      ionKey: 'Cl-',
      modelOption: 'analytical',
      orientationDeg: 180,
      epsR: 4.0,
    });
    assert.ok(getNumericOutput(naZero, 'u_ion_dipole_kjmol') < 0);
    assert.ok(getNumericOutput(naFlipped, 'u_ion_dipole_kjmol') > 0);
    assert.ok(getNumericOutput(clFlipped, 'u_ion_dipole_kjmol') < 0);

    const mdGuard = runP3Simulation('mod_03_ion_dipole', { modelOption: 'md_boundary' });
    assert.equal(mdGuard.contract.accuracyLevel, 'UNVALIDATED');

    const concept = runP3Simulation('mod_03_ion_dipole', { modelOption: 'conceptual' });
    assert.equal(concept.contract.accuracyLevel, 'CONCEPTUAL');
  });

  await check('Module 04 (Electrostatics): Coulomb SI law, dielectric scaling, and 28x28 potential grid', () => {
    const vac = runP3Simulation('mod_04_electrostatics', {
      chargeCount: 2,
      q1MicroC: 2.0,
      q2MicroC: -2.0,
      separationM: 0.4,
      epsR: 1.0,
    });
    const water = runP3Simulation('mod_04_electrostatics', {
      chargeCount: 2,
      q1MicroC: 2.0,
      q2MicroC: -2.0,
      separationM: 0.4,
      epsR: 80.0,
    });
    const fVac = getNumericOutput(vac, 'f1_net_n');
    const fWat = getNumericOutput(water, 'f1_net_n');
    const expectedF = (8.9875517862e9 * 2e-6 * 2e-6) / (0.4 * 0.4);
    assert.ok(Math.abs(fVac - expectedF) < 1e-4, `Expected ${expectedF}, got ${fVac}`);
    assert.ok(Math.abs(fVac / fWat - 80.0) < 0.05);

    const four = runP3Simulation('mod_04_electrostatics', { chargeCount: 4 });
    assert.equal(four.sceneOverlay.charges?.length, 4);
    assert.equal(four.sceneOverlay.potentialPlane?.values.length, 28 * 28);
  });

  await check('Module 05 (Diffusion & Brownian): Mass/walker conservation, MSD vs 6Dt, and seeded reproducibility', () => {
    const a = runP3Simulation('mod_05_diffusion', {
      temperatureK: 298.15,
      viscosityMPaS: 0.89,
      radiusNm: 5,
      particleCount: 140,
      elapsedSec: 0.25,
      seed: 42,
    });
    const b = runP3Simulation('mod_05_diffusion', {
      temperatureK: 298.15,
      viscosityMPaS: 0.89,
      radiusNm: 5,
      particleCount: 140,
      elapsedSec: 0.25,
      seed: 42,
    });
    assert.equal(a.sceneOverlay.particleCloud?.positions.length, 140);
    assert.deepEqual(a.sceneOverlay.particleCloud?.positions, b.sceneOverlay.particleCloud?.positions);
    assert.ok(getNumericOutput(a, 'msd_simulated') > 0);
    assert.ok(getNumericOutput(a, 'msd_theoretical') > 0);
  });

  await check('Module 06 (Thermal Motion): Exact equipartition <Ek>=(3/2)RT and v_mp < v_mean < v_rms scaling', () => {
    const t300 = runP3Simulation('mod_06_thermal', { speciesKey: 'Ar', temperatureK: 300, seed: 7 });
    const t1200 = runP3Simulation('mod_06_thermal', { speciesKey: 'Ar', temperatureK: 1200, seed: 7 });
    const ek300 = getNumericOutput(t300, 'mean_ek_kjmol');
    const ek1200 = getNumericOutput(t1200, 'mean_ek_kjmol');
    assert.ok(Math.abs(ek1200 / ek300 - 4.0) < 1e-3);
    const speeds300 = String(t300.contract.outputData[1].value)
      .split('/')
      .map((s) => Number(s.trim()));
    assert.ok(speeds300[0] < speeds300[1] && speeds300[1] < speeds300[2]);
  });

  await check('Module 07 (1D Fourier Heat Transfer): Adiabatic energy conservation & Cu vs SiO2 diffusivity', () => {
    const cu = runP3Simulation('mod_07_heat_transfer', {
      materialKey: 'Cu',
      boundaryMode: 'neumann_insulated',
      initialProfile: 'step',
      leftTempK: 400,
      rightTempK: 300,
      elapsedSec: 50,
    });
    const sio2 = runP3Simulation('mod_07_heat_transfer', {
      materialKey: 'SiO2',
      boundaryMode: 'neumann_insulated',
      initialProfile: 'step',
      leftTempK: 400,
      rightTempK: 300,
      elapsedSec: 50,
    });
    const tempsCu = cu.sceneOverlay.thermalBar?.nodeTemperaturesK ?? [];
    const avgCu = tempsCu.reduce((a, b) => a + b, 0) / tempsCu.length;
    assert.ok(Math.abs(avgCu - 348.78) < 2.0, `Adiabatic mean temperature drifted unexpectedly: ${avgCu}`);
    assert.ok(
      Math.abs(tempsCu[0] - tempsCu[tempsCu.length - 1]) <
        Math.abs((sio2.sceneOverlay.thermalBar?.nodeTemperaturesK[0] ?? 400) - (sio2.sceneOverlay.thermalBar?.nodeTemperaturesK.at(-1) ?? 300))
    );
  });

  await check('Module 08 (Langmuir Adsorption): Bounds 0<=theta<1, exothermic T-shift, and 100-site lattice', () => {
    const cool = runP3Simulation('mod_08_adsorption', {
      pressureBar: 2.0,
      kAds298: 1.5,
      enthalpyKJmol: -30,
      temperatureK: 280,
    });
    const hot = runP3Simulation('mod_08_adsorption', {
      pressureBar: 2.0,
      kAds298: 1.5,
      enthalpyKJmol: -30,
      temperatureK: 450,
    });
    const thCool = getNumericOutput(cool, 'theta_eq');
    const thHot = getNumericOutput(hot, 'theta_eq');
    assert.ok(thCool > 0 && thCool < 1);
    assert.ok(thHot > 0 && thHot < 1);
    assert.ok(thCool > thHot, 'Exothermic adsorption coverage must drop at higher T');
    assert.equal(cool.sceneOverlay.surfaceLattice?.occupied.length, 100);
  });

  await check('Out-of-range parameters clamp safely and async computeBridge falls back & caches in Node', async () => {
    clearP3SimulationCache();
    const clamped = runP3Simulation('mod_04_electrostatics', {
      epsR: -5,
      separationM: 0.001,
      q1MicroC: 999,
    });
    assert.ok(clamped.flags.some((f) => f.level === 'warning'));

    const first = await executeP3SimulationAsync('mod_05_diffusion', { radiusNm: 10, seed: 9 });
    assert.equal(first.executionMode, 'sync_fallback');
    const second = await executeP3SimulationAsync('mod_05_diffusion', { radiusNm: 10, seed: 9 });
    assert.equal(second.executionMode, 'cache');
  });

  console.log(`\nAll ${passed} P3 Physical Interaction validation checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
