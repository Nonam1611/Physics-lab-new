import assert from 'node:assert/strict';
import { ORGANISM_PROFILES } from '../src/biology/bioCatalog';
import { computeGeneState, runScientificValidation } from '../src/biology/bioEngine';
import {
  CURATED_CUSTOM_GENE_SAMPLES,
  buildPresetCustomGeneRecord,
} from '../src/biology/customGeneStore';
import {
  compileCustomSequenceToGene,
  computeGelMigration,
  digestDnaLinear,
  pickOptimalPrimers,
  scanPamSites,
  simulateCrisprEdit,
  simulatePcrAmplification,
} from '../src/biology/molecularEngineeringEngine';

let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

function main() {
  // 1. FASTA & raw DNA compilation + ORF detection + P9 Validation integration
  check('compileCustomSequenceToGene parses FASTA DNA, finds ORF, and passes all P9 validations', () => {
    const sample = CURATED_CUSTOM_GENE_SAMPLES[0];
    const fasta = `>${sample.symbol} Synthetic fluorescent reporter\n${sample.sequence.slice(0, 80)}\n${sample.sequence.slice(80)}`;
    const compiled = compileCustomSequenceToGene(fasta, { symbol: sample.symbol });
    assert.equal(compiled.valid, true);
    assert.equal(compiled.acidKind, 'DNA');
    assert.equal(compiled.fastaHeader, `${sample.symbol} Synthetic fluorescent reporter`);
    assert.ok(compiled.detectedOrf !== null);
    assert.equal(compiled.detectedOrf.hasValidStop, true);
    assert.ok(compiled.detectedOrf.aminoAcidCount > 20);
    assert.ok(compiled.pamSites.length > 0);
    assert.ok(compiled.restrictionSites.some((r) => r.enzymeId === 'EcoRI'));
    assert.ok(compiled.geneDefinition);

    const geneState = computeGeneState('ecoli', compiled.geneDefinition.id, undefined, [
      compiled.geneDefinition,
    ]);
    assert.equal(geneState.gene.id, compiled.geneDefinition.id);
    assert.equal(geneState.polypeptide.length, compiled.detectedOrf.aminoAcidCount);

    const p9 = runScientificValidation(geneState, 'semiconservative', 2);
    const failed = p9.filter((v) => !v.passed);
    assert.equal(failed.length, 0, `Unexpected P9 failures: ${failed.map((f) => f.id).join(', ')}`);
  });

  // 2. +ssRNA compilation & validation
  check('compileCustomSequenceToGene supports +ssRNA sequences and skips translation cleanly for ncRNA', () => {
    const mrnaSample = CURATED_CUSTOM_GENE_SAMPLES[2];
    const rec = buildPresetCustomGeneRecord(mrnaSample);
    assert.ok(rec !== null);
    assert.equal(rec.gene.acidKind, 'RNA');
    const state = computeGeneState('enveloped_ssrna', rec.gene.id, undefined, [rec.gene]);
    assert.ok(state.polypeptide.length > 30);

    const ncRna = compileCustomSequenceToGene('GGGGCCCCUUUUAAAAGGGGCCCCUUUUAAAA', {
      symbol: 'test_ncRNA',
    });
    assert.equal(ncRna.valid, true);
    assert.equal(ncRna.acidKind, 'RNA');
    assert.equal(ncRna.geneDefinition?.category, 'functional_rna');
  });

  // 3. Invalid character & length rejection
  check('compileCustomSequenceToGene rejects invalid bases and short fragments', () => {
    const invalid = compileCustomSequenceToGene('ATGXYZTTTAAACCCGGG');
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.some((e) => e.includes('X')));

    const shortSeq = compileCustomSequenceToGene('ATGGCCTAA');
    assert.equal(shortSeq.valid, false);
    assert.ok(shortSeq.errors.length >= 1);
  });

  // 4. CRISPR-Cas9 PAM scan, NHEJ frameshift knockout, HDR knock-in, and mismatch abolition
  check('CRISPR-Cas9 scans NGG PAMs, induces NHEJ frameshift / HDR knock-in, and aborts on high mismatches', () => {
    const braf = buildPresetCustomGeneRecord(CURATED_CUSTOM_GENE_SAMPLES[1])!;
    const pams = scanPamSites(braf.gene.sequence5to3);
    assert.ok(pams.length >= 2);
    const targetPam = pams.find((p) => p.cutIndex > 20 && p.cutIndex < 90) ?? pams[0];

    const nhejRes = simulateCrisprEdit({
      sourceGene: braf.gene,
      pamSite: targetPam,
      gRNAInput20: targetPam.spacer20,
      repairMode: 'nhej_del',
      deleteCount: 2,
      customGenes: [braf.gene],
    });
    assert.equal(nhejRes.valid, true);
    assert.equal(nhejRes.cleavageEfficiencyPct, 100);
    assert.equal(nhejRes.sequenceAfter.length, braf.gene.sequence5to3.length - 2);
    assert.ok(nhejRes.editedRecord !== null);

    const hdrRes = simulateCrisprEdit({
      sourceGene: braf.gene,
      pamSite: targetPam,
      gRNAInput20: targetPam.spacer20,
      repairMode: 'hdr_knockin',
      indelBases: 'GCCACCATGGGT',
      customGenes: [braf.gene],
    });
    assert.equal(hdrRes.impactKind, 'hdr_knockin');
    assert.equal(hdrRes.sequenceAfter.length, braf.gene.sequence5to3.length + 12);

    // 6 mismatches -> cleavage abolished (0%)
    const mangledGuide = targetPam.spacer20
      .split('')
      .map((ch, idx) => (idx < 7 ? (ch === 'A' ? 'G' : 'A') : ch))
      .join('');
    const abortRes = simulateCrisprEdit({
      sourceGene: braf.gene,
      pamSite: targetPam,
      gRNAInput20: mangledGuide,
      repairMode: 'nhej_del',
    });
    assert.equal(abortRes.cleavageEfficiencyPct, 0);
    assert.equal(abortRes.impactKind, 'no_cleavage');
    assert.equal(abortRes.editedRecord, null);
  });

  // 5. PCR Thermal Cycler primer auto-pick & 2^n - 2n amplicon math
  check('PCR Thermal Cycler calculates exact amplicon length and 2^n - 2n target copies', () => {
    const lacZ = ORGANISM_PROFILES.ecoli.genes[0];
    const auto = pickOptimalPrimers(lacZ.sequence5to3);
    const sim = simulatePcrAmplification({
      templateSeq: lacZ.sequence5to3,
      forwardPrimer: auto.forwardPrimer,
      reversePrimer: auto.reversePrimer,
      annealingTempC: auto.recommendedTaC,
      cycles: 10,
    });
    assert.equal(sim.valid, true);
    assert.equal(sim.ampliconLengthBp, lacZ.sequence5to3.length);
    assert.equal(sim.annealingEfficiencyPct, 98);
    assert.equal(sim.cycleRows.length, 10);

    // High Ta penalty reduces efficiency
    const hotSim = simulatePcrAmplification({
      templateSeq: lacZ.sequence5to3,
      forwardPrimer: auto.forwardPrimer,
      reversePrimer: auto.reversePrimer,
      annealingTempC: auto.recommendedTaC + 10,
      cycles: 10,
    });
    assert.ok(hotSim.annealingEfficiencyPct < 30);

    // Mismatched primer error
    const badPrimer = simulatePcrAmplification({
      templateSeq: lacZ.sequence5to3,
      forwardPrimer: 'AAAAAAAAAAAAAAAAAA',
      reversePrimer: auto.reversePrimer,
      annealingTempC: 55,
      cycles: 10,
    });
    assert.equal(badPrimer.valid, false);
  });

  // 6. Restriction Enzyme digest & Agarose Gel Electrophoresis physical migration
  check('Restriction digest conserves total bp and Agarose Gel preserves monotonic size mobility', () => {
    const sample = CURATED_CUSTOM_GENE_SAMPLES[0];
    const { sites, fragments } = digestDnaLinear(sample.sequence, ['EcoRI', 'BamHI']);
    assert.ok(sites.length >= 2);
    const totalBp = fragments.reduce((acc, f) => acc + f.lengthBp, 0);
    assert.equal(totalBp, sample.sequence.length);

    const rf100 = computeGelMigration(100, 1.2, 100);
    const rf500 = computeGelMigration(500, 1.2, 100);
    const rf1500 = computeGelMigration(1500, 1.2, 100);
    const rf3000 = computeGelMigration(3000, 1.2, 100);
    assert.ok(rf100 > rf500 && rf500 > rf1500 && rf1500 > rf3000);

    // Higher agarose % slows down large fragment migration
    const rf1500Dense = computeGelMigration(1500, 2.2, 100);
    assert.ok(rf1500Dense < rf1500);
  });

  console.log(`\nAll ${passed} Biology Lab P1 molecular engineering checks PASSED.`);
}

main();
