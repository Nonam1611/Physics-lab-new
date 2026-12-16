import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { formatP5ReportMarkdown, runFullP5Audit } from '../src/chemistry/interactionStudio/p5/index.ts';

function main() {
  const report = runFullP5Audit();
  const reportsDir = path.resolve(process.cwd(), 'reports');
  mkdirSync(reportsDir, { recursive: true });

  const jsonPath = path.join(reportsDir, 'p5-verification-report.json');
  const mdPath = path.join(reportsDir, 'p5-verification-report.md');

  writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
  writeFileSync(mdPath, formatP5ReportMarkdown(report), 'utf-8');

  const s = report.sectionA_executiveSummary;
  console.log('==============================================================');
  console.log('ChemLab Interaction Studio · P5 External CLI Verification');
  console.log('==============================================================');
  console.log(`Overall Verdict          : ${s.overallVerdict}`);
  console.log(`P5 Adapters Verified     : ${s.counts.p5ModuleAdaptersVerified}`);
  console.log(
    `Multi-Level Checks       : ${s.counts.multiLevelChecksPass}/${s.counts.multiLevelChecksTotal} PASS`
  );
  console.log(`16 Numerical Benchmarks  : ${s.counts.benchmarksPassed}/${s.counts.benchmarksTotal} PASS`);
  console.log(
    `Executable Regressions   : ${s.counts.regressionExecutablePassed}/${s.counts.regressionExecutableTotal} PASS (${s.counts.browserRuntimeNotTested} NOT_TESTED)`
  );
  console.log(
    `Defects (Open P0/P1)     : P0=${s.counts.openP0Count}, P1=${s.counts.openP1Count} (Fixed=${s.counts.fixedP0P1Count})`
  );
  console.log(`JSON Report              : ${path.relative(process.cwd(), jsonPath)}`);
  console.log(`Markdown Report          : ${path.relative(process.cwd(), mdPath)}`);
  console.log('==============================================================');

  for (const bm of report.sectionC_scientificValidation.benchmarks.cases) {
    const rel = bm.relError === null ? 'N/A' : `${(bm.relError * 100).toFixed(4)}%`;
    console.log(
      `  [${bm.status}] ${bm.benchmarkId} | ${bm.metricName}=${bm.computedValue.toPrecision(5)} (ref=${bm.referenceValue.toPrecision(5)}, rel=${rel})`
    );
  }

  for (const reg of report.sectionD_regressionAndIntegration.checks) {
    console.log(`  [${reg.verdict}] ${reg.regressionId}: ${reg.detail}`);
  }

  const failed =
    s.overallVerdict !== 'PASS' ||
    s.counts.benchmarksPassed !== s.counts.benchmarksTotal ||
    !report.sectionD_regressionAndIntegration.allExecutablePassed ||
    s.counts.openP0Count > 0 ||
    s.counts.openP1Count > 0;

  if (failed) {
    console.error('\nERROR: P5 CLI verification failed one or more executable checks.');
    process.exit(1);
  }
}

main();
