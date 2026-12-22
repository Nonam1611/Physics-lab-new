import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseMmCifToProteinRecord } from '../src/biology/protein/mmcifPdbParser.ts';
import {
  applyAssemblyViewMode,
  clearProteinDataCaches,
  getProteinCacheStats,
  loadBundledOrRemoteRcsb,
} from '../src/biology/protein/proteinDataClient.ts';
import {
  clearP3SimulationCache,
  executeP3SimulationAsync,
  getP3CacheStats,
  terminateP3Worker,
} from '../src/chemistry/interactionStudio/p3/computeBridge.ts';
import {
  clearP4SimulationCache,
  executeP4SimulationAsync,
  getP4CacheStats,
  terminateP4Worker,
} from '../src/chemistry/interactionStudio/p4/computeBridge.ts';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`PASS [${passed}]: ${name}`);
}

const EXPECTED_STATS: Record<string, { chains: number; atoms: number; bonds: number; res: number }> = {
  '1PCQ': { chains: 21, atoms: 59304, bonds: 59716, res: 8015 },
  '1DP0': { chains: 4, atoms: 32984, bonds: 33802, res: 4092 },
  '1BMF': { chains: 7, atoms: 22878, bonds: 23211, res: 3248 },
  '1KX5': { chains: 10, atoms: 13625, bonds: 14138, res: 1274 },
  '2HHB': { chains: 4, atoms: 4558, bonds: 4700, res: 574 },
};

async function main() {
  // 1. mmCIF parser exact scientific parity + timing benchmark
  const proteinDir = path.resolve(process.cwd(), 'public/proteins');
  const sample2hhbCif = fs.readFileSync(path.join(proteinDir, '2HHB.cif'), 'utf8');

  for (const [id, expected] of Object.entries(EXPECTED_STATS)) {
    await check(`mmCIF parity & benchmark: ${id}.cif`, () => {
      const text = fs.readFileSync(path.join(proteinDir, `${id}.cif`), 'utf8');
      const mb = (Buffer.byteLength(text, 'utf8') / (1024 * 1024)).toFixed(2);
      const t0 = performance.now();
      const rec = parseMmCifToProteinRecord(text, { pdbId: id });
      const dt = performance.now() - t0;
      console.log(`  -> ${id} (${mb} MB): ${dt.toFixed(1)} ms | chains=${rec.chains.length} atoms=${rec.atoms.length} bonds=${rec.bonds.length} res=${rec.totalSequenceLength}`);
      assert.equal(rec.chains.length, expected.chains, `${id} chains mismatch`);
      assert.equal(rec.atoms.length, expected.atoms, `${id} atoms mismatch`);
      assert.equal(rec.bonds.length, expected.bonds, `${id} bonds mismatch`);
      assert.equal(rec.totalSequenceLength, expected.res, `${id} residues mismatch`);
    });
  }

  // 2. proteinDataClient in-flight deduplication & AbortSignal isolation
  await check('proteinDataClient deduplicates concurrent requests & isolates AbortSignal', async () => {
    clearProteinDataCaches();
    let fetchCalls = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetchCalls++;
      await new Promise((r) => setTimeout(r, 40));
      return new Response(sample2hhbCif, { status: 200, headers: { 'content-type': 'text/plain' } });
    }) as typeof fetch;

    try {
      const abortCtrl = new AbortController();
      const p1 = loadBundledOrRemoteRcsb('2HHB', {}, abortCtrl.signal);
      const p2 = loadBundledOrRemoteRcsb('2HHB');
      abortCtrl.abort();

      await assert.rejects(() => p1, (err: Error) => err.name === 'AbortError');
      const rec2 = await p2;
      assert.equal(fetchCalls, 1, 'Expected exactly 1 network fetch for concurrent 2HHB loads');
      assert.equal(rec2.atoms.length, 4558);
      assert.equal(getProteinCacheStats().inFlightRecords, 0);

      // Assembly WeakMap caching check
      const asm1 = applyAssemblyViewMode(rec2, 'biological_assembly');
      const asm2 = applyAssemblyViewMode(rec2, 'biological_assembly');
      assert.equal(asm1, asm2, 'Expected assembly view mode to return cached reference');
    } finally {
      globalThis.fetch = origFetch;
      clearProteinDataCaches();
    }
  });

  // 3. proteinDataClient bounded LRU eviction
  await check('proteinDataClient enforces bounded LRU record cache (max 6)', async () => {
    clearProteinDataCaches();
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      return new Response(sample2hhbCif, { status: 200, headers: { 'content-type': 'text/plain' } });
    }) as typeof fetch;

    try {
      const ids = ['1MBN', '2HHB', '1LYZ', '1BKV', '1J4N', '3I40', '1KX5', '1QQW'];
      for (const id of ids) {
        await loadBundledOrRemoteRcsb(id);
      }
      const stats = getProteinCacheStats();
      assert.equal(stats.records, stats.maxRecords, 'Expected record cache capped at maxRecords');
      assert.equal(stats.maxRecords, 6);
    } finally {
      globalThis.fetch = origFetch;
      clearProteinDataCaches();
    }
  });

  // 4. P3 & P4 computeBridge cache hit, sync fallback, and worker terminate helper
  await check('P3 computeBridge caches deterministic results & supports terminateP3Worker', async () => {
    clearP3SimulationCache();
    const r1 = await executeP3SimulationAsync('mod_04_electrostatics', { q1_e: 1, q2_e: -1, r_nm: 0.5, eps_r: 1 });
    assert.equal(r1.executionMode, 'sync_fallback');
    const r2 = await executeP3SimulationAsync('mod_04_electrostatics', { q1_e: 1, q2_e: -1, r_nm: 0.5, eps_r: 1 });
    assert.equal(r2.executionMode, 'cache');
    assert.ok(getP3CacheStats().entries >= 1);
    terminateP3Worker();
    clearP3SimulationCache();
  });

  await check('P4 computeBridge caches deterministic results & supports terminateP4Worker', async () => {
    clearP4SimulationCache();
    const r1 = await executeP4SimulationAsync('mod_02_acid_base', 'C-002', { acid_M: 0.1, base_M: 0.1 });
    assert.equal(r1.executionMode, 'sync_fallback');
    const r2 = await executeP4SimulationAsync('mod_02_acid_base', 'C-002', { acid_M: 0.1, base_M: 0.1 });
    assert.equal(r2.executionMode, 'cache');
    assert.ok(getP4CacheStats().entries >= 1);
    terminateP4Worker();
    clearP4SimulationCache();
  });

  console.log(`\nALL P2 PERFORMANCE & LIFECYCLE CHECKS PASSED: ${passed}/${passed}`);
}

main().catch((err) => {
  console.error('P2 TEST FAILED:', err);
  process.exit(1);
});
