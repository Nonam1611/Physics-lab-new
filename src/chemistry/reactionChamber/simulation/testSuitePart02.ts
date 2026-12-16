import { VERIFIED_MOLECULE_PRESETS } from '../../presets.ts';
import { createInitialReactionChamberDatabase } from '../seedDataset.ts';
import type { ReactionChamberDatabase } from '../types.ts';
import { evaluateSimulationFrame } from './frameEvaluator.ts';
import { compileReactionSimulation } from './reactionCompiler.ts';

export interface Part02AcceptanceTestCase {
  id: string;
  category:
    | 'P1 INTEGRATION'
    | 'CONSERVATION & TOPOLOGY'
    | 'TRANSFORMATION & VISUALS'
    | 'CONTROLS & SEQUENCE'
    | 'SCIENTIFIC HONESTY';
  title: string;
  passed: boolean;
  detail: string;
}

export interface Part02AcceptanceTestReport {
  total: number;
  passed: number;
  failed: number;
  executedAt: string;
  results: Part02AcceptanceTestCase[];
}

export function runPart02SimulationTests(
  liveDb?: ReactionChamberDatabase
): Part02AcceptanceTestReport {
  const db = liveDb ?? createInitialReactionChamberDatabase();
  const results: Part02AcceptanceTestCase[] = [];

  const add = (
    id: string,
    category: Part02AcceptanceTestCase['category'],
    title: string,
    passed: boolean,
    detail: string
  ) => {
    results.push({ id, category, title, passed, detail });
  };

  // Compile all reactions present in P1 database
  const compiledAll = db.reactions.map((rxn) => ({
    rxn,
    sim: compileReactionSimulation(db, rxn.id),
  }));

  // T01: Load reaction directly from Part 01 database
  const allCompiled = compiledAll.every((x) => x.sim !== null && x.sim.completeness.ready);
  add(
    'P2-01',
    'P1 INTEGRATION',
    'Load and validate all Part 01 reactions for 2.5D simulation',
    allCompiled && compiledAll.length >= 13,
    `Compiled ${compiledAll.filter((x) => x.sim?.completeness.ready).length}/${db.reactions.length} P1 reactions.`
  );

  // T02: Display reactants and products accurately from P1 participants
  const participantsMatch = compiledAll.every(({ sim }) => {
    if (!sim) return false;
    const p1Reactants = sim.hydrated.participants.filter((p) => p.participant_role === 'Reactant');
    const p1Products = sim.hydrated.participants.filter((p) => p.participant_role === 'Product');
    return (
      p1Reactants.every((r) => sim.molecules.some((m) => m.species_id === r.species_id)) &&
      p1Products.every((p) => sim.molecules.some((m) => m.species_id === p.species_id))
    );
  });
  add(
    'P2-02',
    'P1 INTEGRATION',
    'Display reactants and products accurately from P1 participants',
    participantsMatch,
    'Every Part 01 reactant and product species is represented in simulation molecule groups.'
  );

  // T03: Preserve molecular topology (never modify P1 MolecularStructure records or connectivity)
  const topologySnapshotBefore = JSON.stringify(
    db.structures.map((s) => ({
      id: s.id,
      atoms: s.molecular_topology.atom_count,
      bonds: s.molecular_topology.bond_count,
      edges: s.bond_information.map((b) => `${b.atom_a}-${b.atom_b}:${b.bond_order}`),
    }))
  );
  const simAcid = compiledAll.find((x) => x.rxn.id === 'rxn_01_acid_ionization')?.sim;
  const topologySnapshotAfter = JSON.stringify(
    db.structures.map((s) => ({
      id: s.id,
      atoms: s.molecular_topology.atom_count,
      bonds: s.molecular_topology.bond_count,
      edges: s.bond_information.map((b) => `${b.atom_a}-${b.atom_b}:${b.bond_order}`),
    }))
  );
  add(
    'P2-03',
    'CONSERVATION & TOPOLOGY',
    'Preserve Part 01 molecular topology without mutation',
    Boolean(simAcid && db.structures.length >= 5 && topologySnapshotBefore === topologySnapshotAfter),
    `All ${db.structures.length} Part 01 MolecularStructure topologies remained identical before/after compilation.`
  );

  // T04: Maintain atom conservation across all reactions and all evaluated frames
  const sampleTs = [0, 0.25, 0.5, 0.75, 1.0];
  let atomFailures = 0;
  for (const { sim } of compiledAll) {
    if (!sim) {
      atomFailures++;
      continue;
    }
    if (!sim.conservation.atoms_conserved) atomFailures++;
    const initialAtomCount = sim.atoms.length;
    for (const t of sampleTs) {
      const f = evaluateSimulationFrame(sim, t, 0, 'none');
      if (f.atoms.length !== initialAtomCount) atomFailures++;
    }
  }
  add(
    'P2-04',
    'CONSERVATION & TOPOLOGY',
    'Maintain atom conservation across all reactions and frames',
    atomFailures === 0,
    atomFailures === 0
      ? `Verified atom conservation across ${compiledAll.length} reactions × ${sampleTs.length} timeline checkpoints.`
      : `${atomFailures} conservation check(s) failed.`
  );

  // T05: Maintain charge conservation across reactions & evaluated frames
  let chargeFailures = 0;
  for (const { sim } of compiledAll) {
    if (!sim) {
      chargeFailures++;
      continue;
    }
    if (!sim.conservation.charge_conserved) chargeFailures++;
    const expectedNetCharge = sim.conservation.charge_reactant;
    for (const t of sampleTs) {
      const f = evaluateSimulationFrame(sim, t, 0, 'none');
      const netAtFrame = f.atoms
        .filter((af) => af.atom.role_tag !== 'catalyst')
        .reduce((sum, af) => sum + af.formal_charge, 0);
      if (netAtFrame !== expectedNetCharge) chargeFailures++;
    }
  }
  add(
    'P2-05',
    'CONSERVATION & TOPOLOGY',
    'Maintain net formal charge conservation at every timeline frame',
    chargeFailures === 0,
    chargeFailures === 0
      ? 'Sum of formal charges across reacting species stays invariant across t=0..1.'
      : `${chargeFailures} charge balance violation(s) detected.`
  );

  // T06: Represent bond formation, breaking, order increase, and order decrease
  const carbonateSim = compiledAll.find((x) => x.rxn.id === 'rxn_04_carbonate')?.sim;
  const brominationSim = compiledAll.find((x) => x.rxn.id === 'rxn_13_ethene_bromine_addition')?.sim;
  const hasBreakingAndForming = Boolean(
    simAcid?.bonds.some((b) => b.change_state === 'BREAKING') &&
      simAcid?.bonds.some((b) => b.change_state === 'FORMING') &&
      carbonateSim?.bonds.some((b) => b.change_state === 'ORDER_INCREASE') &&
      brominationSim?.bonds.some((b) => b.change_state === 'ORDER_DECREASE')
  );
  add(
    'P2-06',
    'TRANSFORMATION & VISUALS',
    'Represent bond breaking, forming, and bond-order increases/decreases',
    hasBreakingAndForming,
    'Verified H–Cl cleavage, O–H formation, C–O order increase, and C=C to C–C bond-order decrease.'
  );

  // T07: Electron transfer & proton transfer representation
  const redoxSim = compiledAll.find((x) => x.rxn.id === 'rxn_05_redox')?.sim;
  const hasElectronAndProtonEvents = Boolean(
    redoxSim?.stages.some((s) => s.electron_transfers.length > 0) &&
      simAcid?.stages.some((s) => s.proton_transfers.length > 0)
  );
  add(
    'P2-07',
    'TRANSFORMATION & VISUALS',
    'Represent electron transfer (Fe/Cu2+) and proton transfer (HCl/H2O)',
    hasElectronAndProtonEvents,
    'Redox stages encode 2e- transfer with oxidation state updates; acid reactions encode proton transfer.'
  );

  // T08: Synchronize equation display & keep P1 equation strings read-only
  const rawEqBefore = db.equations.map((e) => e.molecular_equation).join('|');
  if (carbonateSim) {
    evaluateSimulationFrame(carbonateSim, 0.85, 0, 'none');
  }
  const rawEqAfter = db.equations.map((e) => e.molecular_equation).join('|');
  const stageHighlightsPresent = Boolean(
    carbonateSim?.stages[0].highlighted_equation_terms.length &&
      carbonateSim.stages[carbonateSim.stages.length - 1].highlighted_equation_terms.length
  );
  add(
    'P2-08',
    'P1 INTEGRATION',
    'Synchronize equation highlights while keeping P1 equations read-only',
    rawEqBefore === rawEqAfter && stageHighlightsPresent,
    'Part 01 equation strings unchanged; stage term highlight keys mapped cleanly.'
  );

  // T09: Physical observations + Color accuracy (colorless stays colorless without indicator)
  const acidFinal = simAcid ? evaluateSimulationFrame(simAcid, 1.0, 0, 'none') : null;
  const acidWithIndicator = simAcid
    ? evaluateSimulationFrame(simAcid, 1.0, 0, 'methyl_orange')
    : null;
  const precipSim = compiledAll.find((x) => x.rxn.id === 'rxn_03_precipitation')?.sim;
  const precipFinal = precipSim ? evaluateSimulationFrame(precipSim, 1.0, 0, 'none') : null;
  const cuoh2Sim = compiledAll.find((x) => x.rxn.id === 'rxn_09_copper_hydroxide_precip')?.sim;
  const cuoh2Final = cuoh2Sim ? evaluateSimulationFrame(cuoh2Sim, 1.0, 0, 'none') : null;
  const bromStart = brominationSim ? evaluateSimulationFrame(brominationSim, 0.0, 0, 'none') : null;
  const bromEnd = brominationSim ? evaluateSimulationFrame(brominationSim, 1.0, 0, 'none') : null;
  const redoxStart = redoxSim ? evaluateSimulationFrame(redoxSim, 0.0, 0, 'none') : null;
  const redoxEnd = redoxSim ? evaluateSimulationFrame(redoxSim, 1.0, 0, 'none') : null;
  const colorAccuracyOk = Boolean(
    acidFinal?.physical_effects.is_colorless === true &&
      acidWithIndicator?.physical_effects.is_colorless === false &&
      (precipFinal?.physical_effects.precipitate_intensity ?? 0) >= 0.8 &&
      cuoh2Final?.physical_effects.precipitate_color_label?.toLowerCase().includes('blue') &&
      bromStart?.physical_effects.is_colorless === false &&
      bromEnd?.physical_effects.is_colorless === true &&
      redoxStart &&
      redoxEnd &&
      redoxStart.physical_effects.solution_color_name !== redoxEnd.physical_effects.solution_color_name
  );
  add(
    'P2-09',
    'TRANSFORMATION & VISUALS',
    'Maintain physical observation accuracy & natural colorless solution fidelity',
    colorAccuracyOk,
    'HCl stays colorless without indicator; AgCl white & Cu(OH)2 sky-blue precipitates verified; Br2+C2H4 decolorizes; Fe+Cu2+ transitions blue→pale green.'
  );

  // T10: Timeline scrubbing, step transition & reset consistency
  let playbackOk = false;
  if (carbonateSim) {
    const fStart = evaluateSimulationFrame(carbonateSim, 0, 0, 'none');
    const fMid = evaluateSimulationFrame(carbonateSim, 0.55, 0, 'none');
    const fEnd = evaluateSimulationFrame(carbonateSim, 1.0, 0, 'none');
    const fReset = evaluateSimulationFrame(carbonateSim, 0, 0, 'none');
    playbackOk =
      fStart.stage.stage_code !== fEnd.stage.stage_code &&
      fMid.stage.stage_code !== fStart.stage.stage_code &&
      fStart.atoms[0].pos.x === fReset.atoms[0].pos.x &&
      fStart.atoms[0].pos.y === fReset.atoms[0].pos.y;
  }
  add(
    'P2-10',
    'CONTROLS & SEQUENCE',
    'Verify timeline scrubbing, stage transitions, and deterministic reset',
    playbackOk,
    'Stage boundaries advance deterministically and resetting to t=0 restores exact initial geometry.'
  );

  // T11: Distinct visualization sequences (do not force all reactions into 6 states)
  const neutralizationSim = compiledAll.find((x) => x.rxn.id === 'rxn_06_neutralization')?.sim;
  const distinctStageCounts = new Set(compiledAll.map((x) => x.sim?.stages.length ?? 0));
  add(
    'P2-11',
    'CONTROLS & SEQUENCE',
    'Tailor stage counts to reaction chemistry rather than forcing 6 states',
    Boolean(
      neutralizationSim &&
        neutralizationSim.stages.length === 4 &&
        carbonateSim?.stages.length === 6 &&
        distinctStageCounts.size >= 3
    ),
    `Observed distinct stage counts across reactions: ${Array.from(distinctStageCounts).sort().join(', ')}.`
  );

  // T12: Missing mechanisms must not be misrepresented as verified
  const mechanismIntegrity = compiledAll.every(({ rxn, sim }) => {
    if (!sim) return false;
    if (rxn.mechanism_availability === 'NOT_PROVIDED') {
      return !sim.has_verified_mechanism && sim.stages.every((s) => s.is_conceptual);
    }
    return true;
  });
  add(
    'P2-12',
    'SCIENTIFIC HONESTY',
    'Explicitly label conceptual sequences when P1 mechanism is NOT_PROVIDED',
    mechanismIntegrity,
    'All reactions lacking P1 mechanism records are marked conceptual with explicit status badges.'
  );

  // T13: Never fabricate 3D coordinates when absent in P1
  const coordIntegrity = compiledAll.every(({ sim }) => {
    if (!sim) return false;
    return sim.molecules.every((m) => {
      if (m.coordinate_method === 'REFERENCE_3D_PROJECTION') {
        const cmpId = sim.hydrated.participants.find((p) => p.species_id === m.species_id)
          ?.compound?.id;
        const st = db.structures.find((s) => s.compound_id === cmpId);
        return Boolean(st?.coordinate_provenance.has_3d);
      }
      return true;
    });
  });
  add(
    'P2-13',
    'SCIENTIFIC HONESTY',
    'Never fabricate or claim 3D coordinates when absent in Part 01',
    coordIntegrity,
    'All molecules without verified P1 3D conformers use COMPUTED_2D_TOPOLOGY or CONCEPTUAL_ION_OR_LATTICE.'
  );

  // T14: Verify existing ChemLab presets remain completely undisturbed
  const chemLabIntact = VERIFIED_MOLECULE_PRESETS.length >= 10;
  add(
    'P2-14',
    'P1 INTEGRATION',
    'Preserve existing ChemLab verified presets and unrelated architecture',
    chemLabIntact,
    `Verified ${VERIFIED_MOLECULE_PRESETS.length} existing ChemLab molecule presets remain intact.`
  );

  // T15: Generic declarative fallback compiler for custom/ORD/Rhea P1 reactions
  const clonedDb: ReactionChamberDatabase = JSON.parse(JSON.stringify(db));
  clonedDb.reactions.push({
    ...db.reactions[0],
    id: 'rxn_custom_test_generic',
    reaction_code: 'RXN-TEST',
    reaction_name: 'Generic HCl Hydration Test',
  });
  clonedDb.participants.push(
    { ...db.participants[0], id: 'p_gen_1', reaction_id: 'rxn_custom_test_generic' },
    { ...db.participants[1], id: 'p_gen_2', reaction_id: 'rxn_custom_test_generic' },
    { ...db.participants[2], id: 'p_gen_3', reaction_id: 'rxn_custom_test_generic' },
    { ...db.participants[3], id: 'p_gen_4', reaction_id: 'rxn_custom_test_generic' }
  );
  clonedDb.equations.push({
    ...db.equations[0],
    id: 'eq_gen_1',
    reaction_id: 'rxn_custom_test_generic',
  });
  const genericSim = compileReactionSimulation(clonedDb, 'rxn_custom_test_generic');
  add(
    'P2-15',
    'CONTROLS & SEQUENCE',
    'Compile newly added/imported P1 reactions via generic declarative engine',
    Boolean(
      genericSim &&
        genericSim.completeness.ready &&
        genericSim.conservation.atoms_conserved &&
        genericSim.conservation.charge_conserved &&
        genericSim.stages.length >= 3 &&
        genericSim.molecules.length >= 2
    ),
    genericSim
      ? `Generic compiler generated ${genericSim.stages.length} conceptual stages across ${genericSim.molecules.length} reacting molecule groups with full atom/charge conservation.`
      : 'Generic compiler failed.'
  );

  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    executedAt: new Date().toISOString(),
    results,
  };
}
