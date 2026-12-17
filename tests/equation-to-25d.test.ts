import assert from 'node:assert/strict';
import {
  parseChemicalEquationString,
  parseChemicalFormulaScientific,
} from '../src/chemistry/reactionChamber/formulaParser.ts';
import { createInitialReactionChamberDatabase } from '../src/chemistry/reactionChamber/seedDataset.ts';
import { analyzeAndBalanceChemicalEquation } from '../src/chemistry/reactionChamber/simulation/equationBalancer.ts';
import { compileChemicalEquationToSimulation } from '../src/chemistry/reactionChamber/simulation/equationSimCompiler.ts';
import { evaluateSimulationFrame } from '../src/chemistry/reactionChamber/simulation/frameEvaluator.ts';
import { validateRawEquationString } from '../src/chemistry/reactionChamber/validationEngine.ts';

let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function main() {
  const db = createInitialReactionChamberDatabase();

  check('Formula parser supports Unicode superscripts, ASCII compact charges, complexes, and hydrates', () => {
    const f1 = parseChemicalFormulaScientific('SO₄²⁻(aq)');
    assert.equal(f1.valid, true);
    assert.equal(f1.formalCharge, -2);
    assert.deepEqual(f1.elementCounts, { S: 1, O: 4 });
    assert.equal(f1.phase, 'aq');

    const f2 = parseChemicalFormulaScientific('Fe2+');
    assert.equal(f2.valid, true);
    assert.equal(f2.formalCharge, 2);
    assert.deepEqual(f2.elementCounts, { Fe: 1 });

    const f3 = parseChemicalFormulaScientific('SO42-');
    assert.equal(f3.valid, true);
    assert.equal(f3.formalCharge, -2);
    assert.deepEqual(f3.elementCounts, { S: 1, O: 4 });

    const f4 = parseChemicalFormulaScientific('[Cu(NH3)4]2+');
    assert.equal(f4.valid, true);
    assert.equal(f4.formalCharge, 2);
    assert.deepEqual(f4.elementCounts, { Cu: 1, N: 4, H: 12 });

    const f5 = parseChemicalFormulaScientific('CuSO4*5H2O');
    assert.equal(f5.valid, true);
    assert.equal(f5.formalCharge, 0);
    assert.deepEqual(f5.elementCounts, { Cu: 1, S: 1, O: 9, H: 10 });

    const eqSplit = parseChemicalEquationString('Fe2++2Cl- -> FeCl2');
    assert.equal(eqSplit.valid, true);
    assert.equal(eqSplit.reactants.length, 2);
    assert.equal(eqSplit.reactants[0].parsed.formalCharge, 2);
    assert.equal(eqSplit.reactants[1].coefficient, 2);
    assert.equal(eqSplit.reactants[1].parsed.formalCharge, -1);
  });

  check('Part 01 raw equation validator retains strict unbalanced rejection', () => {
    const r1 = validateRawEquationString('H2 + O2 -> H2O');
    assert.equal(r1.validation_result, 'FAILED');
    const r2 = validateRawEquationString('Fe + Cu^2+ -> Fe^3+ + Cu');
    assert.equal(r2.validation_result, 'FAILED');
  });

  check('Stoichiometric balancer solves basic through advanced equations accurately', () => {
    // 2KMnO4 + 16HCl -> 2KCl + 2MnCl2 + 5Cl2 + 8H2O
    const perm = analyzeAndBalanceChemicalEquation('KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', 'aqueous');
    assert.equal(perm.valid, true);
    assert.equal(perm.autoBalancedApplied, true);
    assert.deepEqual(
      perm.reactants.map((r) => r.coefficient),
      [2, 16]
    );
    assert.deepEqual(
      perm.products.map((p) => p.coefficient),
      [2, 2, 5, 8]
    );

    // BaCl2 + Na2SO4 -> BaSO4 + 2NaCl with complete & net ionic breakdown
    const precip = analyzeAndBalanceChemicalEquation('BaCl2 + Na2SO4 -> BaSO4 + NaCl', 'aqueous');
    assert.equal(precip.valid, true);
    assert.deepEqual(
      precip.products.map((p) => p.coefficient),
      [1, 2]
    );
    assert.ok(precip.completeIonicEquation !== null);
    assert.ok(precip.netIonicEquation !== null);
    assert.ok(precip.spectatorIons.includes('Na⁺'));
    assert.ok(precip.spectatorIons.includes('Cl⁻'));
    assert.equal(precip.reactionFamily, 'PRECIPITATION');

    // Bracketed equilibrium condition tag
    const ester = analyzeAndBalanceChemicalEquation(
      'CH3COOH + C2H5OH <=>[H2SO4] CH3COOC2H5 + H2O',
      'non_aqueous'
    );
    assert.equal(ester.valid, true);
    assert.equal(ester.reversible, true);
    assert.equal(ester.conditionTag, 'H2SO4');
  });

  check('2.5D simulation compiler builds valid atom/charge-conserving interactive frames across 16 equations', () => {
    const cases: Array<{ eq: string; medium?: 'auto' | 'aqueous' | 'non_aqueous' }> = [
      { eq: 'HCl + H2O -> H3O+ + Cl-', medium: 'aqueous' },
      { eq: 'NH3 + H2O <=> NH4+ + OH-', medium: 'aqueous' },
      { eq: 'NaOH + HCl -> NaCl + H2O', medium: 'aqueous' },
      { eq: 'H2 + Cl2 -> HCl', medium: 'non_aqueous' },
      { eq: 'CaCO3 -> CaO + CO2', medium: 'non_aqueous' },
      { eq: 'BaCl2 + Na2SO4 -> BaSO4 + NaCl', medium: 'aqueous' },
      { eq: 'CuSO4 + NaOH -> Cu(OH)2 + Na2SO4', medium: 'aqueous' },
      { eq: 'CaCO3 + HCl -> CaCl2 + H2O + CO2', medium: 'aqueous' },
      { eq: 'CH3COOH + H2O <=> CH3COO- + H3O+', medium: 'aqueous' },
      { eq: 'Fe + Cu2+ -> Fe2+ + Cu', medium: 'aqueous' },
      { eq: 'Zn + HCl -> ZnCl2 + H2', medium: 'aqueous' },
      { eq: 'Cl2 + Br- -> Cl- + Br2', medium: 'aqueous' },
      { eq: 'Al(OH)3 + OH- -> [Al(OH)4]-', medium: 'aqueous' },
      { eq: 'Cu2+ + NH3 -> [Cu(NH3)4]2+', medium: 'aqueous' },
      { eq: 'H2O2 -> H2O + O2', medium: 'aqueous' },
      { eq: 'C2H4 + Br2 -> C2H4Br2', medium: 'non_aqueous' },
      { eq: 'CH3COOH + C2H5OH <=>[H2SO4] CH3COOC2H5 + H2O', medium: 'non_aqueous' },
      { eq: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', medium: 'aqueous' },
    ];

    for (const c of cases) {
      const res = compileChemicalEquationToSimulation(c.eq, {
        medium: c.medium ?? 'auto',
        lang: 'vi',
        db,
      });
      assert.equal(res.ok, true, `Expected compile success for ${c.eq}, got: ${res.error}`);
      assert.ok(res.simulation !== null);
      const sim = res.simulation;
      assert.equal(sim.conservation.atoms_conserved, true, `Atoms conserved for ${c.eq}`);
      assert.equal(sim.conservation.charge_conserved, true, `Charge conserved for ${c.eq}`);
      assert.equal(sim.overall_representation_status, 'ILLUSTRATIVE');
      assert.equal(sim.reaction.mechanism_availability, 'NOT_PROVIDED');
      assert.equal(sim.stages.length, 4);

      for (const t of [0, 0.25, 0.55, 0.85, 1]) {
        const frame = evaluateSimulationFrame(sim, t, t * 5, 'none');
        assert.equal(frame.atoms.length, sim.atoms.length, `All atoms evaluated at t=${t} for ${c.eq}`);
        for (const af of frame.atoms) {
          assert.ok(Number.isFinite(af.pos.x) && Number.isFinite(af.pos.y) && Number.isFinite(af.pos.z));
        }
      }
    }
  });

  check('Proton transfers, electron transfers, equilibrium oscillation, and macroscopic effects trigger accurately', () => {
    const acidSim = compileChemicalEquationToSimulation('HCl + H2O -> H3O+ + Cl-', {
      medium: 'aqueous',
      lang: 'en',
      db,
    }).simulation!;
    assert.ok(acidSim.stages[2].proton_transfers.length >= 1, 'HCl + H2O detects H+ proton transfer');

    const revSim = compileChemicalEquationToSimulation('NH3 + H2O <=> NH4+ + OH-', {
      medium: 'aqueous',
      lang: 'en',
      db,
    }).simulation!;
    assert.ok(revSim.stages[2].proton_transfers.length >= 1, 'NH3 + H2O detects H+ proton transfer');
    assert.equal(revSim.stages[3].physical_effects.reversible_oscillation, true);

    const redoxSim = compileChemicalEquationToSimulation('Fe + Cu2+ -> Fe2+ + Cu', {
      medium: 'aqueous',
      lang: 'en',
      db,
    }).simulation!;
    assert.ok(redoxSim.stages[2].electron_transfers.length >= 1, 'Fe + Cu2+ detects electron transfer');
    assert.ok(redoxSim.stages[3].physical_effects.metal_deposit_intensity > 0, 'Cu metal deposit visible');
    assert.equal(redoxSim.stages[0].physical_effects.is_colorless, false, 'Initial Cu2+ solution is blue');

    const gasSim = compileChemicalEquationToSimulation('CaCO3 + HCl -> CaCl2 + H2O + CO2', {
      medium: 'aqueous',
      lang: 'vi',
      db,
    }).simulation!;
    assert.ok(gasSim.stages[3].physical_effects.gas_bubbles_intensity > 0, 'CO2 gas bubbles triggered');

    const precipSim = compileChemicalEquationToSimulation('CuSO4 + NaOH -> Cu(OH)2 + Na2SO4', {
      medium: 'aqueous',
      lang: 'vi',
      db,
    }).simulation!;
    assert.ok(precipSim.stages[3].physical_effects.precipitate_intensity > 0, 'Cu(OH)2 precipitate triggered');
  });

  check('Representative Compact Mode renders 1 clean unit per species for multi-species high-coeff equations', () => {
    const feNo3 = compileChemicalEquationToSimulation(
      '3Fe3O4(s) + 28HNO3(aq) -> 9Fe(NO3)3(aq) + NO(g) + 14H2O(l)',
      { medium: 'aqueous', lang: 'vi', db, visualMode: 'auto' }
    );
    assert.equal(feNo3.ok, true, feNo3.error);
    assert.equal(feNo3.isRepresentativeCompact, true);
    const sim1 = feNo3.simulation!;
    assert.equal(sim1.molecules.length, 5, '2 reactants + 3 products = 5 representative units');
    assert.ok(sim1.molecules.every((m) => m.group_uid.startsWith('eq_rep_')));
    assert.ok(sim1.molecules.some((m) => m.formula.includes('×3')));
    assert.ok(sim1.molecules.some((m) => m.formula.includes('×28')));
    assert.ok(sim1.molecules.some((m) => m.formula.includes('×9')));
    assert.ok(sim1.molecules.some((m) => m.formula.includes('×14')));
    assert.ok(sim1.stages[2].electron_transfers.length >= 1, 'Detects Fe(+2->+3) to N(+5->+2) electron transfer');
    assert.ok(sim1.stages[3].physical_effects.gas_bubbles_intensity > 0, 'NO(g) gas evolution visible');

    const earlyFrame = evaluateSimulationFrame(sim1, 0.25, 1.0, 'none');
    assert.equal(earlyFrame.active_molecule_group_uids.length, 2, 'Only reactants active before transition');
    const lateFrame = evaluateSimulationFrame(sim1, 0.85, 3.0, 'none');
    assert.equal(lateFrame.active_molecule_group_uids.length, 3, 'Only products active after transition');

    const perm = compileChemicalEquationToSimulation('KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', {
      medium: 'aqueous',
      lang: 'vi',
      db,
      visualMode: 'auto',
    });
    assert.equal(perm.ok, true, perm.error);
    assert.equal(perm.isRepresentativeCompact, true);
    assert.equal(perm.simulation!.molecules.length, 6, '2 reactants + 4 products = 6 units instead of 35 clones');
    assert.ok(perm.simulation!.stages[2].electron_transfers.length >= 1, 'Detects Cl(-1->0) to Mn(+7->+2) redox');

    const forcedRep = compileChemicalEquationToSimulation('Fe + Cu2+ -> Fe2+ + Cu', {
      medium: 'aqueous',
      lang: 'en',
      db,
      visualMode: 'representative',
    });
    assert.equal(forcedRep.isRepresentativeCompact, true);
    assert.equal(forcedRep.simulation!.molecules.length, 4);

    const forcedFull = compileChemicalEquationToSimulation('H2O2 -> H2O + O2', {
      medium: 'aqueous',
      lang: 'en',
      db,
      visualMode: 'full',
    });
    assert.equal(forcedFull.isRepresentativeCompact, false);
    assert.equal(forcedFull.simulation!.atoms.length, 8);
  });

  check('Impossible or unbalanced-element equations fail gracefully with diagnostic errors', () => {
    const missingEl = analyzeAndBalanceChemicalEquation('Fe + Cu2+ -> Zn2+ + Cu');
    assert.equal(missingEl.valid, false);
    assert.ok(missingEl.errors.length >= 1);

    const badCharge = analyzeAndBalanceChemicalEquation('Na + Cl2 -> NaCl+');
    assert.equal(badCharge.valid, false);
    assert.ok(badCharge.errors.length >= 1);
  });

  console.log(`\nALL ${passed} EQUATION-TO-2.5D TESTS PASSED`);
}

main();
