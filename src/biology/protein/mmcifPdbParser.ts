import {
  CHAIN_PALETTE,
  COFACTOR_COMP_IDS,
  DOMAIN_PALETTE,
  SOLVENT_COMP_IDS,
  STANDARD_POLYMER_CODES,
  getAminoAcidSpec,
} from './aminoAcidMeta';
import type {
  BiologicalAssemblySpec,
  ProteinAtom,
  ProteinBond,
  ProteinChain,
  ProteinDisulfideBond,
  ProteinDomain,
  ProteinLigand,
  ProteinProvenance,
  ProteinRecord,
  ProteinResidue,
  ProteinSecondaryRegion,
  SecondaryStructureKind,
} from './proteinTypes';

export interface ParseStructureOptions {
  proteinId?: string;
  nameVi?: string;
  nameEn?: string;
  alternativeNames?: string[];
  organism?: string;
  geneId?: string;
  uniprotAccession?: string;
  pdbId?: string;
  structureModelId?: string;
  structuralClassVi?: string;
  structuralClassEn?: string;
  foldingSummaryVi?: string;
  foldingSummaryEn?: string;
  dataSource?: ProteinProvenance['dataSource'];
  retrievedAt?: string;
  isCachedFallback?: boolean;
  cacheAgeSeconds?: number;
  forcePredicted?: boolean;
  paeMatrixSample?: number[][] | null;
  includeWaters?: boolean;
  domainHints?: Array<{
    id: string;
    nameVi: string;
    nameEn: string;
    chainId: string;
    startSeqId: number;
    endSeqId: number;
    descriptionVi: string;
    descriptionEn: string;
    source: string;
  }>;
}

// ---------------------------------------------------------------------------
// mmCIF Tokenization & Table Extraction
// ---------------------------------------------------------------------------

function stripQuotes(token: string): string {
  if (
    token.length >= 2 &&
    ((token.startsWith("'") && token.endsWith("'")) ||
      (token.startsWith('"') && token.endsWith('"')))
  ) {
    return token.slice(1, -1);
  }
  return token;
}

function tokenizeCifLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && (line[i] === ' ' || line[i] === '\t')) i++;
    if (i >= n) break;
    if (line[i] === '#') break;
    const ch = line[i];
    if (ch === "'" || ch === '"') {
      const q = ch;
      let j = i + 1;
      while (j < n) {
        if (line[j] === q && (j + 1 === n || line[j + 1] === ' ' || line[j + 1] === '\t')) {
          break;
        }
        j++;
      }
      out.push(line.slice(i + 1, j));
      i = j + 1;
    } else {
      let j = i;
      while (j < n && line[j] !== ' ' && line[j] !== '\t') j++;
      out.push(line.slice(i, j));
      i = j;
    }
  }
  return out;
}

interface CifLoopTable {
  columns: string[];
  rows: string[][];
}

interface ParsedCifDocument {
  kv: Record<string, string>;
  loops: Record<string, CifLoopTable>;
}

function parseCifDocument(text: string): ParsedCifDocument {
  // Index-based line split avoids allocating regex engine state across 80k+ mmCIF lines
  const lines: string[] = [];
  let lineStart = 0;
  const textLen = text.length;
  while (lineStart <= textLen) {
    const nl = text.indexOf('\n', lineStart);
    if (nl === -1) {
      lines.push(lineStart < textLen && text.charCodeAt(textLen - 1) === 13 ? text.slice(lineStart, textLen - 1) : text.slice(lineStart));
      break;
    }
    const lineEnd = nl > lineStart && text.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
    lines.push(text.slice(lineStart, lineEnd));
    lineStart = nl + 1;
  }
  const kv: Record<string, string> = {};
  const loops: Record<string, CifLoopTable> = {};

  let idx = 0;
  const total = lines.length;

  const readMultiline = (startIdx: number): { val: string; nextIdx: number } => {
    const first = lines[startIdx].slice(1);
    const chunks = [first];
    let k = startIdx + 1;
    while (k < total && !lines[k].startsWith(';')) {
      chunks.push(lines[k]);
      k++;
    }
    return { val: chunks.join('\n').trim(), nextIdx: k + 1 };
  };

  while (idx < total) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('data_')) {
      idx++;
      continue;
    }

    if (trimmed === 'loop_') {
      idx++;
      const columns: string[] = [];
      while (idx < total && lines[idx].trim().startsWith('_')) {
        columns.push(lines[idx].trim().split(/\s+/)[0]);
        idx++;
      }
      if (columns.length === 0) continue;

      const rows: string[][] = [];
      let currentRow: string[] = [];
      const colCount = columns.length;

      while (idx < total) {
        const l = lines[idx];
        const lt = l.trim();
        if (!lt || lt.startsWith('#')) {
          idx++;
          continue;
        }
        if (lt === 'loop_' || lt.startsWith('_') || lt.startsWith('data_')) {
          break;
        }
        if (l.startsWith(';')) {
          const ml = readMultiline(idx);
          currentRow.push(ml.val);
          idx = ml.nextIdx;
          if (currentRow.length === colCount) {
            rows.push(currentRow);
            currentRow = [];
          }
          continue;
        }
        const tokens = tokenizeCifLine(l);
        for (let t = 0; t < tokens.length; t++) {
          currentRow.push(tokens[t]);
          if (currentRow.length === colCount) {
            rows.push(currentRow);
            currentRow = [];
          }
        }
        idx++;
      }
      if (currentRow.length > 0 && currentRow.length === colCount) {
        rows.push(currentRow);
      }
      const category = columns[0].split('.')[0];
      loops[category] = { columns, rows };
      continue;
    }

    if (trimmed.startsWith('_')) {
      const spaceIdx = trimmed.search(/\s/);
      if (spaceIdx > 0) {
        const key = trimmed.slice(0, spaceIdx);
        const rest = trimmed.slice(spaceIdx + 1).trim();
        if (rest) {
          kv[key] = stripQuotes(rest);
          idx++;
          continue;
        }
      }
      // Value on next line
      const key = trimmed.split(/\s+/)[0];
      idx++;
      if (idx < total) {
        if (lines[idx].startsWith(';')) {
          const ml = readMultiline(idx);
          kv[key] = ml.val;
          idx = ml.nextIdx;
        } else {
          kv[key] = stripQuotes(lines[idx].trim());
          idx++;
        }
      }
      continue;
    }

    idx++;
  }

  // Normalize single-row mmCIF key-value categories into 1-row tables so callers handle 1-row and N-row identically
  const kvByCat = new Map<string, { cols: string[]; vals: string[] }>();
  for (const [k, v] of Object.entries(kv)) {
    const dot = k.indexOf('.');
    if (dot <= 0) continue;
    const cat = k.slice(0, dot);
    if (loops[cat]) continue;
    let bucket = kvByCat.get(cat);
    if (!bucket) {
      bucket = { cols: [], vals: [] };
      kvByCat.set(cat, bucket);
    }
    bucket.cols.push(k);
    bucket.vals.push(v);
  }
  for (const [cat, bucket] of kvByCat.entries()) {
    loops[cat] = { columns: bucket.cols, rows: [bucket.vals] };
  }

  return { kv, loops };
}

function getColIndex(table: CifLoopTable | undefined, colName: string): number {
  if (!table) return -1;
  return table.columns.indexOf(colName);
}

function isMissingCifVal(v: string | undefined): boolean {
  return !v || v === '.' || v === '?';
}

// ---------------------------------------------------------------------------
// Deterministic Spatial-Hash Bond Builder (Ångströms)
// ---------------------------------------------------------------------------

function buildCovalentBonds(atoms: ProteinAtom[], disulfides: ProteinDisulfideBond[]): ProteinBond[] {
  const bonds: ProteinBond[] = [];
  const useNumericPair = atoms.length < 1_000_000;
  const seenNum = new Set<number>();
  const seenStr = new Set<string>();
  const addBond = (a: number, b: number, order: 1 | 2 = 1, isDisulfide = false) => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    if (useNumericPair) {
      const key = lo * 1_048_576 + hi;
      if (seenNum.has(key)) return;
      seenNum.add(key);
    } else {
      const key = `${lo}:${hi}`;
      if (seenStr.has(key)) return;
      seenStr.add(key);
    }
    bonds.push({ a: lo, b: hi, order, isDisulfide });
  };

  // Explicit disulfide SG-SG bonds first
  for (const ds of disulfides) {
    if (ds.atomIndexA >= 0 && ds.atomIndexB >= 0) {
      addBond(ds.atomIndexA, ds.atomIndexB, 1, true);
    }
  }

  // Spatial hashing with 2.4 Å grid cells using packed integer keys (zero string allocs in hot loop)
  const invCell = 1 / 2.4;
  const GRID_BIAS = 1024;
  const GRID_SPAN = 2048; // supports coordinates in [-2457, +2457] Å
  const grid = new Map<number, number[]>();
  const overflowGrid = new Map<string, number[]>();
  const inRange = (g: number) => g >= -GRID_BIAS && g < GRID_BIAS;
  const packKey = (gx: number, gy: number, gz: number) =>
    ((gx + GRID_BIAS) * GRID_SPAN + (gy + GRID_BIAS)) * GRID_SPAN + (gz + GRID_BIAS);

  for (let i = 0; i < atoms.length; i++) {
    const at = atoms[i];
    const gx = Math.floor(at.x * invCell);
    const gy = Math.floor(at.y * invCell);
    const gz = Math.floor(at.z * invCell);
    if (inRange(gx) && inRange(gy) && inRange(gz)) {
      const k = packKey(gx, gy, gz);
      const arr = grid.get(k);
      if (arr) arr.push(i);
      else grid.set(k, [i]);
    } else {
      const k = `${gx},${gy},${gz}`;
      const arr = overflowGrid.get(k);
      if (arr) arr.push(i);
      else overflowGrid.set(k, [i]);
    }
  }

  const hasOverflow = overflowGrid.size > 0;
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (a.element === 'H') continue;
    const gx = Math.floor(a.x * invCell);
    const gy = Math.floor(a.y * invCell);
    const gz = Math.floor(a.z * invCell);
    const aIsMetal = a.element === 'FE' || a.element === 'ZN';
    const aIsS = a.element === 'S';
    const aIsSG = a.atomName === 'SG';
    const aIsC = a.atomName === 'C';
    const aIsN = a.atomName === 'N';
    const aIsO = a.atomName === 'O';

    for (let dx = -1; dx <= 1; dx++) {
      const nx = gx + dx;
      const nxOk = inRange(nx);
      for (let dy = -1; dy <= 1; dy++) {
        const ny = gy + dy;
        const nxyOk = nxOk && inRange(ny);
        for (let dz = -1; dz <= 1; dz++) {
          const nz = gz + dz;
          const neighbors =
            nxyOk && inRange(nz)
              ? grid.get(packKey(nx, ny, nz))
              : hasOverflow
                ? overflowGrid.get(`${nx},${ny},${nz}`)
                : undefined;
          if (!neighbors) continue;
          for (let ni = 0; ni < neighbors.length; ni++) {
            const j = neighbors[ni];
            if (j <= i) continue;
            const b = atoms[j];
            if (b.element === 'H') continue;

            // Only bond within same residue, adjacent peptide C->N, same ligand, or SG-SG / metal-coord
            const sameResidue = a.residueKey === b.residueKey;
            const adjacentPeptide =
              !sameResidue &&
              a.chainId === b.chainId &&
              (a.seqId - b.seqId === 1 || b.seqId - a.seqId === 1) &&
              ((aIsC && b.atomName === 'N') || (aIsN && b.atomName === 'C'));
            const metalCoord =
              (aIsMetal || b.element === 'FE' || b.element === 'ZN') &&
              a.chainId === b.chainId;
            const sgPair = aIsSG && b.atomName === 'SG';

            if (!sameResidue && !adjacentPeptide && !metalCoord && !sgPair) continue;

            const ddx = a.x - b.x;
            const ddy = a.y - b.y;
            const ddz = a.z - b.z;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            const maxDist = sgPair || metalCoord ? 2.45 : aIsS || b.element === 'S' ? 2.05 : 1.92;
            if (d2 >= 0.2 && d2 <= maxDist * maxDist) {
              const isDouble =
                sameResidue && ((aIsC && b.atomName === 'O') || (aIsO && b.atomName === 'C'));
              addBond(i, j, isDouble ? 2 : 1, sgPair);
            }
          }
        }
      }
    }
  }

  return bonds;
}

// ---------------------------------------------------------------------------
// Cα Secondary Structure Fallback (ONLY when file has no HELIX/SHEET tags)
// ---------------------------------------------------------------------------

function inferSecondaryFromCaGeometry(residues: ProteinResidue[], atoms: ProteinAtom[]): SecondaryStructureKind[] {
  const n = residues.length;
  const result: SecondaryStructureKind[] = new Array(n).fill('loop');
  const caPts: Array<[number, number, number] | null> = residues.map((r) => {
    if (r.caAtomIndex === null) return null;
    const at = atoms[r.caAtomIndex];
    return [at.x, at.y, at.z];
  });

  const dist = (i: number, j: number): number | null => {
    const a = caPts[i];
    const b = caPts[j];
    if (!a || !b) return null;
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  };

  for (let i = 0; i < n; i++) {
    const d13 = i + 3 < n ? dist(i, i + 3) : null;
    const d14 = i + 4 < n ? dist(i, i + 4) : null;
    // α-helix signature: Cα(i)–Cα(i+3) ≈ 4.5–5.7 Å and Cα(i)–Cα(i+4) ≈ 5.6–6.8 Å
    if (d13 !== null && d14 !== null && d13 >= 4.4 && d13 <= 5.9 && d14 >= 5.3 && d14 <= 7.0) {
      for (let k = i; k <= Math.min(n - 1, i + 3); k++) {
        result[k] = 'helix';
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (result[i] === 'helix') continue;
    const d13 = i + 3 < n ? dist(i, i + 3) : null;
    // Extended β-strand signature: Cα(i)–Cα(i+3) ≈ 9.2–11.4 Å
    if (d13 !== null && d13 >= 9.0 && d13 <= 11.6) {
      let allFree = true;
      for (let k = i; k <= Math.min(n - 1, i + 2); k++) {
        if (result[k] === 'helix') allFree = false;
      }
      if (allFree) {
        for (let k = i; k <= Math.min(n - 1, i + 2); k++) {
          result[k] = 'sheet';
        }
      }
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Biological Assembly Matrix Expansion
// ---------------------------------------------------------------------------

export function buildAssemblyProteinRecord(
  baseRecord: ProteinRecord,
  assemblyIndex = 0
): ProteinRecord {
  const spec = baseRecord.biologicalAssemblies[assemblyIndex];
  if (!spec || spec.operators.length === 0) return baseRecord;

  // Check if identity-only single copy matching asymmetric unit
  let totalInstances = 0;
  for (const op of spec.operators) {
    totalInstances += op.chainIds.length * Math.max(1, op.transformIds.length);
  }
  if (totalInstances <= baseRecord.asymmetricChainIds.length) {
    return baseRecord;
  }

  const atoms: ProteinAtom[] = [];
  const chains: ProteinChain[] = [];
  const secondaryRegions: ProteinSecondaryRegion[] = [];
  const domains: ProteinDomain[] = [];
  const ligands: ProteinLigand[] = [];
  const disulfideBonds: ProteinDisulfideBond[] = [];

  const chainById = new Map(baseRecord.chains.map((c) => [c.chainId, c]));
  const usedChainNames = new Set<string>();
  const nextChainName = (orig: string, copyIdx: number): string => {
    if (copyIdx === 0 && !usedChainNames.has(orig)) {
      usedChainNames.add(orig);
      return orig;
    }
    const candidate = `${orig}${copyIdx + 1}`;
    usedChainNames.add(candidate);
    return candidate;
  };

  let chainCounter = 0;
  for (const op of spec.operators) {
    const tIds = op.transformIds.length > 0 ? op.transformIds : ['1'];
    for (let tIdx = 0; tIdx < tIds.length; tIdx++) {
      const m = spec.matrices[tIds[tIdx]] ?? [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1,
      ];

      for (const origChainId of op.chainIds) {
        const srcChain = chainById.get(origChainId);
        if (!srcChain) continue;
        const newChainId = nextChainName(origChainId, tIdx);
        const color = CHAIN_PALETTE[chainCounter % CHAIN_PALETTE.length];
        chainCounter++;

        const oldAtomToNew = new Map<number, number>();
        const newResidues: ProteinResidue[] = srcChain.residues.map((res) => {
          const newResKey = `${newChainId}:${res.seqId}`;
          const newAtomIndices: number[] = [];
          let newCaIdx: number | null = null;

          for (const oldIdx of res.atomIndices) {
            const oa = baseRecord.atoms[oldIdx];
            const nx = m[0] * oa.x + m[1] * oa.y + m[2] * oa.z + m[3];
            const ny = m[4] * oa.x + m[5] * oa.y + m[6] * oa.z + m[7];
            const nz = m[8] * oa.x + m[9] * oa.y + m[10] * oa.z + m[11];
            const newIdx = atoms.length;
            oldAtomToNew.set(oldIdx, newIdx);
            newAtomIndices.push(newIdx);
            if (oldIdx === res.caAtomIndex) newCaIdx = newIdx;
            atoms.push({
              ...oa,
              atomIndex: newIdx,
              serial: newIdx + 1,
              x: Number(nx.toFixed(3)),
              y: Number(ny.toFixed(3)),
              z: Number(nz.toFixed(3)),
              chainId: newChainId,
              residueKey: newResKey,
            });
          }

          return {
            ...res,
            key: newResKey,
            chainId: newChainId,
            caAtomIndex: newCaIdx,
            atomIndices: newAtomIndices,
          };
        });

        // Copy chain-scoped ligands
        for (const lig of baseRecord.ligands) {
          if (lig.chainId !== origChainId) continue;
          const ligAtomIndices: number[] = [];
          for (const oldIdx of lig.atomIndices) {
            const oa = baseRecord.atoms[oldIdx];
            const nx = m[0] * oa.x + m[1] * oa.y + m[2] * oa.z + m[3];
            const ny = m[4] * oa.x + m[5] * oa.y + m[6] * oa.z + m[7];
            const nz = m[8] * oa.x + m[9] * oa.y + m[10] * oa.z + m[11];
            const newIdx = atoms.length;
            oldAtomToNew.set(oldIdx, newIdx);
            ligAtomIndices.push(newIdx);
            atoms.push({
              ...oa,
              atomIndex: newIdx,
              serial: newIdx + 1,
              x: Number(nx.toFixed(3)),
              y: Number(ny.toFixed(3)),
              z: Number(nz.toFixed(3)),
              chainId: newChainId,
              residueKey: `${newChainId}:HET:${lig.authSeqId}`,
            });
          }
          ligands.push({
            ...lig,
            id: `${lig.compId}_${newChainId}_${lig.authSeqId}`,
            chainId: newChainId,
            atomIndices: ligAtomIndices,
          });
        }

        // Copy secondary regions & domains
        for (const sec of baseRecord.secondaryRegions) {
          if (sec.chainId === origChainId) {
            secondaryRegions.push({
              ...sec,
              id: `${sec.id}_${newChainId}`,
              chainId: newChainId,
            });
          }
        }
        for (const dom of baseRecord.domains) {
          if (dom.chainId === origChainId) {
            domains.push({
              ...dom,
              id: `${dom.id}_${newChainId}`,
              chainId: newChainId,
            });
          }
        }
        for (const ds of baseRecord.disulfideBonds) {
          if (ds.chainA === origChainId && ds.chainB === origChainId) {
            const na = oldAtomToNew.get(ds.atomIndexA);
            const nb = oldAtomToNew.get(ds.atomIndexB);
            if (na !== undefined && nb !== undefined) {
              disulfideBonds.push({
                ...ds,
                id: `${ds.id}_${newChainId}`,
                chainA: newChainId,
                chainB: newChainId,
                atomIndexA: na,
                atomIndexB: nb,
              });
            }
          }
        }

        chains.push({
          ...srcChain,
          chainId: newChainId,
          color,
          residues: newResidues,
        });
      }
    }
  }

  const bonds = buildCovalentBonds(atoms, disulfideBonds);

  return {
    ...baseRecord,
    chains,
    totalSequenceLength: chains.reduce((acc, c) => acc + c.sequenceLength, 0),
    atoms,
    bonds,
    secondaryRegions,
    domains,
    disulfideBonds,
    ligands,
    hasQuaternaryStructure: chains.length > 1,
  };
}

// ---------------------------------------------------------------------------
// Main mmCIF Parser
// ---------------------------------------------------------------------------

export function parseMmCifToProteinRecord(
  cifText: string,
  opts: ParseStructureOptions = {}
): ProteinRecord {
  const doc = parseCifDocument(cifText);
  const kv = doc.kv;
  const loops = doc.loops;

  const entryId = (opts.pdbId || kv['_entry.id'] || 'MODEL').toUpperCase();
  const titleRaw = kv['_struct.title'] || kv['_struct_descriptor.title'] || opts.nameEn || entryId;

  // Determine experimental vs predicted provenance strictly
  const softwareStr = `${kv['_software.name'] || ''} ${kv['_ma_model_list.model_group_name'] || ''} ${cifText.slice(0, 1200)}`;
  const isPredicted =
    Boolean(opts.forcePredicted) ||
    /AlphaFold|ModelCIF|_ma_qa_metric/i.test(softwareStr) ||
    entryId.startsWith('AF-');

  let expMethod = kv['_exptl.method'];
  if (!expMethod && loops['_exptl']) {
    const mCol = getColIndex(loops['_exptl'], '_exptl.method');
    if (mCol >= 0 && loops['_exptl'].rows[0]) {
      expMethod = stripQuotes(loops['_exptl'].rows[0][mCol]);
    }
  }

  let resolution: number | null = null;
  const rawRes =
    kv['_refine.ls_d_res_high'] ||
    kv['_em_3d_reconstruction.resolution'] ||
    kv['_reflns.d_resolution_high'];
  if (rawRes && !isMissingCifVal(rawRes)) {
    const n = Number(rawRes);
    if (Number.isFinite(n) && n > 0) resolution = Number(n.toFixed(2));
  }

  // Organism extraction
  let organism = opts.organism || '';
  if (!organism) {
    organism =
      kv['_entity_src_nat.pdbx_organism_scientific'] ||
      kv['_entity_src_gen.pdbx_gene_src_scientific_name'] ||
      '';
    if (!organism && loops['_entity_src_nat']) {
      const col = getColIndex(loops['_entity_src_nat'], '_entity_src_nat.pdbx_organism_scientific');
      if (col >= 0 && loops['_entity_src_nat'].rows[0]) {
        organism = stripQuotes(loops['_entity_src_nat'].rows[0][col]);
      }
    }
    if (!organism && loops['_entity_src_gen']) {
      const col = getColIndex(loops['_entity_src_gen'], '_entity_src_gen.pdbx_gene_src_scientific_name');
      if (col >= 0 && loops['_entity_src_gen'].rows[0]) {
        organism = stripQuotes(loops['_entity_src_gen'].rows[0][col]);
      }
    }
  }

  // Entity names, polymer types & UniProt refs
  const entityNames = new Map<string, string>();
  if (loops['_entity']) {
    const idCol = getColIndex(loops['_entity'], '_entity.id');
    const descCol = getColIndex(loops['_entity'], '_entity.pdbx_description');
    if (idCol >= 0 && descCol >= 0) {
      for (const row of loops['_entity'].rows) {
        entityNames.set(row[idCol], stripQuotes(row[descCol]));
      }
    }
  }

  const entityPolyType = new Map<string, 'polypeptide' | 'dna' | 'rna'>();
  if (loops['_entity_poly']) {
    const idCol = getColIndex(loops['_entity_poly'], '_entity_poly.entity_id');
    const typeCol = getColIndex(loops['_entity_poly'], '_entity_poly.type');
    if (idCol >= 0 && typeCol >= 0) {
      for (const row of loops['_entity_poly'].rows) {
        const t = row[typeCol].toLowerCase();
        entityPolyType.set(
          row[idCol],
          t.includes('deoxyribo') ? 'dna' : t.includes('ribonucleotide') ? 'rna' : 'polypeptide'
        );
      }
    }
  }

  const entityUniprot = new Map<string, string>();
  if (loops['_struct_ref']) {
    const eCol = getColIndex(loops['_struct_ref'], '_struct_ref.entity_id');
    const dbCol = getColIndex(loops['_struct_ref'], '_struct_ref.db_name');
    const accCol = getColIndex(loops['_struct_ref'], '_struct_ref.pdbx_db_accession');
    if (eCol >= 0 && dbCol >= 0 && accCol >= 0) {
      for (const row of loops['_struct_ref'].rows) {
        if (row[dbCol]?.toUpperCase() === 'UNP' && !isMissingCifVal(row[accCol])) {
          entityUniprot.set(row[eCol], row[accCol]);
        }
      }
    }
  }

  // Polymer canonical sequences (_entity_poly_seq)
  const entityPolySeq = new Map<string, Array<{ num: number; monId: string }>>();
  if (loops['_entity_poly_seq']) {
    const eCol = getColIndex(loops['_entity_poly_seq'], '_entity_poly_seq.entity_id');
    const nCol = getColIndex(loops['_entity_poly_seq'], '_entity_poly_seq.num');
    const mCol = getColIndex(loops['_entity_poly_seq'], '_entity_poly_seq.mon_id');
    if (eCol >= 0 && nCol >= 0 && mCol >= 0) {
      for (const row of loops['_entity_poly_seq'].rows) {
        const eid = row[eCol];
        const num = Number(row[nCol]);
        const monId = row[mCol].toUpperCase();
        if (!Number.isFinite(num)) continue;
        const arr = entityPolySeq.get(eid) ?? [];
        arr.push({ num, monId });
        entityPolySeq.set(eid, arr);
      }
    }
  }

  // AlphaFold _ma_qa_metric_local table (if present separately from B-factor column)
  const maPlddtMap = new Map<string, number>();
  if (loops['_ma_qa_metric_local']) {
    const cCol = getColIndex(loops['_ma_qa_metric_local'], '_ma_qa_metric_local.label_asym_id');
    const sCol = getColIndex(loops['_ma_qa_metric_local'], '_ma_qa_metric_local.label_seq_id');
    const vCol = getColIndex(loops['_ma_qa_metric_local'], '_ma_qa_metric_local.metric_value');
    if (cCol >= 0 && sCol >= 0 && vCol >= 0) {
      for (const row of loops['_ma_qa_metric_local'].rows) {
        const val = Number(row[vCol]);
        if (Number.isFinite(val)) {
          maPlddtMap.set(`${row[cCol]}:${row[sCol]}`, val);
        }
      }
    }
  }

  // Parse _atom_site (Model 1 only, primary altloc, non-water)
  const atomLoop = loops['_atom_site'];
  const atoms: ProteinAtom[] = [];
  const chainOrder: string[] = [];
  const chainEntity = new Map<string, string>();
  const chainAuthId = new Map<string, string>();
  const polymerResidueBucket = new Map<
    string,
    {
      chainId: string;
      authChainId: string;
      seqId: number;
      authSeqId: number;
      code3: string;
      atomIndices: number[];
      caAtomIndex: number | null;
      bFactors: number[];
      plddts: number[];
    }
  >();
  const ligandBucket = new Map<
    string,
    {
      compId: string;
      chainId: string;
      authSeqId: number;
      atomIndices: number[];
    }
  >();
  const sgAtomLookup = new Map<string, number>();

  if (atomLoop) {
    const colGroup = getColIndex(atomLoop, '_atom_site.group_PDB');
    const colId = getColIndex(atomLoop, '_atom_site.id');
    const colSym = getColIndex(atomLoop, '_atom_site.type_symbol');
    const colAtom = getColIndex(atomLoop, '_atom_site.label_atom_id');
    const colAlt = getColIndex(atomLoop, '_atom_site.label_alt_id');
    const colComp = getColIndex(atomLoop, '_atom_site.label_comp_id');
    const colAsym = getColIndex(atomLoop, '_atom_site.label_asym_id');
    const colEnt = getColIndex(atomLoop, '_atom_site.label_entity_id');
    const colSeq = getColIndex(atomLoop, '_atom_site.label_seq_id');
    const colAuthSeq = getColIndex(atomLoop, '_atom_site.auth_seq_id');
    const colAuthAsym = getColIndex(atomLoop, '_atom_site.auth_asym_id');
    const colX = getColIndex(atomLoop, '_atom_site.Cartn_x');
    const colY = getColIndex(atomLoop, '_atom_site.Cartn_y');
    const colZ = getColIndex(atomLoop, '_atom_site.Cartn_z');
    const colOcc = getColIndex(atomLoop, '_atom_site.occupancy');
    const colB = getColIndex(atomLoop, '_atom_site.B_iso_or_equiv');
    const colModel = getColIndex(atomLoop, '_atom_site.pdbx_PDB_model_num');

    let firstModel: string | null = null;
    for (let r = 0; r < atomLoop.rows.length; r++) {
      const row = atomLoop.rows[r];
      if (colModel >= 0) {
        const mod = row[colModel];
        if (firstModel === null) firstModel = mod;
        else if (mod !== firstModel) continue;
      }
      if (colAlt >= 0) {
        const alt = row[colAlt];
        if (alt !== '.' && alt !== '?' && alt !== 'A') continue;
      }

      const compId = (row[colComp] || 'UNK').toUpperCase();
      if (!opts.includeWaters && SOLVENT_COMP_IDS.has(compId)) continue;

      const element = (colSym >= 0 ? row[colSym] : 'C').toUpperCase();
      if (element === 'H' || element === 'D') continue; // keep heavy atoms for speed & clarity

      const groupPdb = colGroup >= 0 ? row[colGroup] : 'ATOM';
      const chainId = row[colAsym] || (colAuthAsym >= 0 ? row[colAuthAsym] : 'A');
      const authChainId = colAuthAsym >= 0 && !isMissingCifVal(row[colAuthAsym]) ? row[colAuthAsym] : chainId;
      const entityId = colEnt >= 0 ? row[colEnt] : '1';
      const rawSeq = colSeq >= 0 && !isMissingCifVal(row[colSeq]) ? Number(row[colSeq]) : Number.NaN;
      const rawAuthSeq =
        colAuthSeq >= 0 && !isMissingCifVal(row[colAuthSeq]) ? Number(row[colAuthSeq]) : rawSeq;
      const seqId = Number.isFinite(rawSeq) ? rawSeq : Number.isFinite(rawAuthSeq) ? rawAuthSeq : 0;
      const authSeqId = Number.isFinite(rawAuthSeq) ? rawAuthSeq : seqId;

      const x = Number(row[colX]);
      const y = Number(row[colY]);
      const z = Number(row[colZ]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

      const atomName = stripQuotes(row[colAtom] || element);
      const isStandardAa = STANDARD_POLYMER_CODES.has(compId);
      const isNucleic =
        compId === 'DA' || compId === 'DT' || compId === 'DG' || compId === 'DC' ||
        compId === 'A' || compId === 'U' || compId === 'G' || compId === 'C' ||
        entityPolyType.get(entityId) === 'dna' || entityPolyType.get(entityId) === 'rna';
      const isPolymerAtom = (groupPdb === 'ATOM' || isStandardAa || isNucleic) && !isMissingCifVal(row[colSeq]);

      const rawB = colB >= 0 && !isMissingCifVal(row[colB]) ? Number(row[colB]) : null;
      const maPlddt = maPlddtMap.get(`${chainId}:${seqId}`) ?? null;
      const plddtVal = isPredicted ? (maPlddt ?? rawB) : null;
      const bFactorVal = isPredicted ? null : rawB;

      const occ = colOcc >= 0 && !isMissingCifVal(row[colOcc]) ? Number(row[colOcc]) : 1.0;
      const atomIndex = atoms.length;
      const aaSpec = getAminoAcidSpec(compId);
      const residueKey = isPolymerAtom ? `${chainId}:${seqId}` : `${chainId}:HET:${compId}:${authSeqId}`;

      const atomRec: ProteinAtom = {
        atomIndex,
        serial: colId >= 0 ? Number(row[colId]) || atomIndex + 1 : atomIndex + 1,
        atomName,
        element,
        x,
        y,
        z,
        chainId,
        authChainId,
        seqId,
        authSeqId,
        resName3: compId,
        resName1: isPolymerAtom ? aaSpec.code1 : '•',
        residueKey,
        isBackbone: isPolymerAtom && (atomName === 'N' || atomName === 'CA' || atomName === 'C' || atomName === 'O'),
        isHet: !isPolymerAtom,
        occupancy: Number.isFinite(occ) ? occ : 1,
        bFactor: bFactorVal !== null && Number.isFinite(bFactorVal) ? bFactorVal : null,
        pLDDT: plddtVal !== null && Number.isFinite(plddtVal) ? plddtVal : null,
      };
      atoms.push(atomRec);

      if (isPolymerAtom) {
        if (!chainEntity.has(chainId)) {
          chainOrder.push(chainId);
          chainEntity.set(chainId, entityId);
          chainAuthId.set(chainId, authChainId);
        }
        let bucket = polymerResidueBucket.get(residueKey);
        if (!bucket) {
          bucket = {
            chainId,
            authChainId,
            seqId,
            authSeqId,
            code3: compId,
            atomIndices: [],
            caAtomIndex: null,
            bFactors: [],
            plddts: [],
          };
          polymerResidueBucket.set(residueKey, bucket);
        }
        bucket.atomIndices.push(atomIndex);
        if (atomName === 'CA') bucket.caAtomIndex = atomIndex;
        if (atomName === 'SG') sgAtomLookup.set(`${chainId}:${seqId}`, atomIndex);
        if (atomRec.bFactor !== null) bucket.bFactors.push(atomRec.bFactor);
        if (atomRec.pLDDT !== null) bucket.plddts.push(atomRec.pLDDT);
      } else {
        // Non-polymer ligand / cofactor / ion
        const ligKey = `${chainId}:${compId}:${authSeqId}`;
        let lb = ligandBucket.get(ligKey);
        if (!lb) {
          lb = { compId, chainId, authSeqId, atomIndices: [] };
          ligandBucket.set(ligKey, lb);
        }
        lb.atomIndices.push(atomIndex);
      }
    }
  }

  // Secondary structure annotations (_struct_conf & _struct_sheet_range)
  const secondaryMap = new Map<string, { kind: SecondaryStructureKind; regionId: string }>();
  const secondaryRegions: ProteinSecondaryRegion[] = [];

  if (loops['_struct_conf']) {
    const t = loops['_struct_conf'];
    const cType = getColIndex(t, '_struct_conf.conf_type_id');
    const cId = getColIndex(t, '_struct_conf.id');
    const cAsym = getColIndex(t, '_struct_conf.beg_label_asym_id');
    const cBeg = getColIndex(t, '_struct_conf.beg_label_seq_id');
    const cEnd = getColIndex(t, '_struct_conf.end_label_seq_id');
    if (cType >= 0 && cAsym >= 0 && cBeg >= 0 && cEnd >= 0) {
      for (let i = 0; i < t.rows.length; i++) {
        const row = t.rows[i];
        const confType = row[cType].toUpperCase();
        const kind: SecondaryStructureKind = confType.startsWith('HELX')
          ? 'helix'
          : confType.startsWith('TURN')
            ? 'turn'
            : 'loop';
        if (kind === 'loop') continue;
        const cid = row[cAsym];
        const start = Number(row[cBeg]);
        const end = Number(row[cEnd]);
        if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
        const regId = `${cid}_${cId >= 0 ? row[cId] : `${kind}_${i}`}`;
        secondaryRegions.push({
          id: regId,
          kind,
          label: `${kind === 'helix' ? 'α-Helix' : 'β-Turn'} (${cid}:${start}–${end})`,
          chainId: cid,
          startSeqId: Math.min(start, end),
          endSeqId: Math.max(start, end),
          assignedBy: isPredicted ? 'model_annotation' : 'experimental_annotation',
        });
        for (let s = Math.min(start, end); s <= Math.max(start, end); s++) {
          secondaryMap.set(`${cid}:${s}`, { kind, regionId: regId });
        }
      }
    }
  }

  if (loops['_struct_sheet_range']) {
    const t = loops['_struct_sheet_range'];
    const cSheet = getColIndex(t, '_struct_sheet_range.sheet_id');
    const cId = getColIndex(t, '_struct_sheet_range.id');
    const cAsym = getColIndex(t, '_struct_sheet_range.beg_label_asym_id');
    const cBeg = getColIndex(t, '_struct_sheet_range.beg_label_seq_id');
    const cEnd = getColIndex(t, '_struct_sheet_range.end_label_seq_id');
    if (cAsym >= 0 && cBeg >= 0 && cEnd >= 0) {
      for (let i = 0; i < t.rows.length; i++) {
        const row = t.rows[i];
        const cid = row[cAsym];
        const start = Number(row[cBeg]);
        const end = Number(row[cEnd]);
        if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
        const sheetId = cSheet >= 0 ? row[cSheet] : 'S1';
        const strandId = cId >= 0 ? row[cId] : `${i + 1}`;
        const regId = `${cid}_sheet_${sheetId}_${strandId}`;
        secondaryRegions.push({
          id: regId,
          kind: 'sheet',
          label: `β-Strand ${sheetId}.${strandId} (${cid}:${start}–${end})`,
          chainId: cid,
          startSeqId: Math.min(start, end),
          endSeqId: Math.max(start, end),
          assignedBy: isPredicted ? 'model_annotation' : 'experimental_annotation',
          sheetId,
        });
        for (let s = Math.min(start, end); s <= Math.max(start, end); s++) {
          secondaryMap.set(`${cid}:${s}`, { kind: 'sheet', regionId: regId });
        }
      }
    }
  }

  // Build Domains (from explicit hints or structural chain blocks)
  const domains: ProteinDomain[] = (opts.domainHints ?? []).map((dh, i) => ({
    ...dh,
    color: DOMAIN_PALETTE[i % DOMAIN_PALETTE.length],
  }));

  // Pre-index domains, secondary-region chains, and polymer residue buckets by chainId
  const domainsByChain = new Map<string, ProteinDomain[]>();
  for (const d of domains) {
    const arr = domainsByChain.get(d.chainId);
    if (arr) arr.push(d);
    else domainsByChain.set(d.chainId, [d]);
  }
  const chainsWithSecondary = new Set<string>();
  for (const s of secondaryRegions) {
    chainsWithSecondary.add(s.chainId);
  }
  const bucketsByChain = new Map<
    string,
    Array<{
      chainId: string;
      authChainId: string;
      seqId: number;
      authSeqId: number;
      code3: string;
      atomIndices: number[];
      caAtomIndex: number | null;
      bFactors: number[];
      plddts: number[];
    }>
  >();
  for (const bucket of polymerResidueBucket.values()) {
    const arr = bucketsByChain.get(bucket.chainId);
    if (arr) arr.push(bucket);
    else bucketsByChain.set(bucket.chainId, [bucket]);
  }

  // Build Chains & Residues
  const chains: ProteinChain[] = chainOrder.map((cid, cIdx) => {
    const eid = chainEntity.get(cid) ?? '1';
    const authCid = chainAuthId.get(cid) ?? cid;
    const polySeq = entityPolySeq.get(eid);
    const chainDomains = domainsByChain.get(cid) ?? [];
    const missingResidues: number[] = [];
    const residues: ProteinResidue[] = [];

    const findDomain = (seqId: number): ProteinDomain | undefined => {
      for (let di = 0; di < chainDomains.length; di++) {
        const d = chainDomains[di];
        if (seqId >= d.startSeqId && seqId <= d.endSeqId) return d;
      }
      return undefined;
    };

    if (polySeq && polySeq.length > 0) {
      const sortedSeq = [...polySeq].sort((a, b) => a.num - b.num);
      for (const item of sortedSeq) {
        const rKey = `${cid}:${item.num}`;
        const bucket = polymerResidueBucket.get(rKey);
        const aaSpec = getAminoAcidSpec(bucket?.code3 || item.monId);
        const sec = secondaryMap.get(rKey);
        const dom = findDomain(item.num);
        if (!bucket) missingResidues.push(item.num);

        const bMean =
          bucket && bucket.bFactors.length > 0
            ? Number((bucket.bFactors.reduce((a, b) => a + b, 0) / bucket.bFactors.length).toFixed(1))
            : null;
        const pMean =
          bucket && bucket.plddts.length > 0
            ? Number((bucket.plddts.reduce((a, b) => a + b, 0) / bucket.plddts.length).toFixed(1))
            : null;

        residues.push({
          key: rKey,
          chainId: cid,
          authChainId: authCid,
          seqId: item.num,
          authSeqId: bucket?.authSeqId ?? item.num,
          code3: aaSpec.code3,
          code1: aaSpec.code1,
          nameVi: aaSpec.nameVi,
          nameEn: aaSpec.nameEn,
          chemicalClass: aaSpec.chemicalClass,
          hydrophobicity: aaSpec.hydrophobicity,
          secondaryStructure: sec?.kind ?? 'loop',
          secondaryRegionId: sec?.regionId ?? null,
          domainId: dom?.id ?? null,
          bFactorMean: bMean,
          pLDDT: pMean,
          isMissing: !bucket,
          caAtomIndex: bucket?.caAtomIndex ?? null,
          atomIndices: bucket?.atomIndices ?? [],
        });
      }
    } else {
      const chainBuckets = (bucketsByChain.get(cid) ?? []).sort((a, b) => a.seqId - b.seqId);
      for (const bucket of chainBuckets) {
        const rKey = `${cid}:${bucket.seqId}`;
        const aaSpec = getAminoAcidSpec(bucket.code3);
        const sec = secondaryMap.get(rKey);
        const dom = findDomain(bucket.seqId);
        const bMean =
          bucket.bFactors.length > 0
            ? Number((bucket.bFactors.reduce((a, b) => a + b, 0) / bucket.bFactors.length).toFixed(1))
            : null;
        const pMean =
          bucket.plddts.length > 0
            ? Number((bucket.plddts.reduce((a, b) => a + b, 0) / bucket.plddts.length).toFixed(1))
            : null;

        residues.push({
          key: rKey,
          chainId: cid,
          authChainId: authCid,
          seqId: bucket.seqId,
          authSeqId: bucket.authSeqId,
          code3: aaSpec.code3,
          code1: aaSpec.code1,
          nameVi: aaSpec.nameVi,
          nameEn: aaSpec.nameEn,
          chemicalClass: aaSpec.chemicalClass,
          hydrophobicity: aaSpec.hydrophobicity,
          secondaryStructure: sec?.kind ?? 'loop',
          secondaryRegionId: sec?.regionId ?? null,
          domainId: dom?.id ?? null,
          bFactorMean: bMean,
          pLDDT: pMean,
          isMissing: false,
          caAtomIndex: bucket.caAtomIndex,
          atomIndices: bucket.atomIndices,
        });
      }
    }

    // Fallback secondary structure inference ONLY if file lacks explicit annotations
    if (!chainsWithSecondary.has(cid) && residues.length >= 6) {
      chainsWithSecondary.add(cid);
      const inferred = inferSecondaryFromCaGeometry(residues, atoms);
      let curKind: SecondaryStructureKind = 'loop';
      let runStart = -1;
      for (let i = 0; i <= residues.length; i++) {
        const k = i < residues.length ? inferred[i] : 'loop';
        if (k !== curKind) {
          if ((curKind === 'helix' || curKind === 'sheet') && runStart >= 0 && i - runStart >= 3) {
            const startSeq = residues[runStart].seqId;
            const endSeq = residues[i - 1].seqId;
            const regId = `${cid}_geom_${curKind}_${startSeq}`;
            secondaryRegions.push({
              id: regId,
              kind: curKind,
              label: `${curKind === 'helix' ? 'α-Helix' : 'β-Strand'}* (${cid}:${startSeq}–${endSeq})`,
              chainId: cid,
              startSeqId: startSeq,
              endSeqId: endSeq,
              assignedBy: 'ca_geometry_estimate',
            });
            for (let j = runStart; j < i; j++) {
              residues[j].secondaryStructure = curKind;
              residues[j].secondaryRegionId = regId;
            }
          }
          curKind = k;
          runStart = i;
        }
      }
    }

    // Group remaining contiguous loop regions >= 2 residues for explorer selection
    let loopStart = -1;
    for (let i = 0; i <= residues.length; i++) {
      const isLoop = i < residues.length && residues[i].secondaryStructure === 'loop' && !residues[i].isMissing;
      if (isLoop && loopStart < 0) loopStart = i;
      else if (!isLoop && loopStart >= 0) {
        if (i - loopStart >= 2) {
          const sSeq = residues[loopStart].seqId;
          const eSeq = residues[i - 1].seqId;
          const regId = `${cid}_loop_${sSeq}_${eSeq}`;
          secondaryRegions.push({
            id: regId,
            kind: 'loop',
            label: `Loop (${cid}:${sSeq}–${eSeq})`,
            chainId: cid,
            startSeqId: sSeq,
            endSeqId: eSeq,
            assignedBy: isPredicted ? 'model_annotation' : 'experimental_annotation',
          });
          for (let j = loopStart; j < i; j++) residues[j].secondaryRegionId = regId;
        }
        loopStart = -1;
      }
    }

    // If no domains were explicitly hinted, expose a whole-chain structural domain entry
    if (chainDomains.length === 0 && residues.length > 0) {
      const domId = `dom_${cid}_full`;
      const startSeq = residues[0].seqId;
      const endSeq = residues[residues.length - 1].seqId;
      const fullDom: ProteinDomain = {
        id: domId,
        nameVi: `Miền cấu trúc chuỗi ${cid}`,
        nameEn: `Chain ${cid} Structural Domain`,
        chainId: cid,
        startSeqId: startSeq,
        endSeqId: endSeq,
        descriptionVi: 'Miền gấp cuộn đơn vị suy xuất trực tiếp từ chuỗi polypeptide.',
        descriptionEn: 'Single structural folding domain spanning the modeled polypeptide chain.',
        color: DOMAIN_PALETTE[cIdx % DOMAIN_PALETTE.length],
        source: 'Chain Coordinate Boundary',
      };
      domains.push(fullDom);
      chainDomains.push(fullDom);
      domainsByChain.set(cid, chainDomains);
      for (const r of residues) r.domainId = domId;
    }

    const polyType = entityPolyType.get(eid) ?? 'polypeptide';
    const modeledCount = residues.filter((r) => !r.isMissing).length;
    const seq1 = residues.map((r) => r.code1).join('');
    return {
      chainId: cid,
      authChainId: authCid,
      entityId: eid,
      polymerType: polyType,
      moleculeName: entityNames.get(eid) || `Polymer Chain ${cid}`,
      uniprotAccession: entityUniprot.get(eid) || opts.uniprotAccession,
      sequence1Letter: seq1,
      sequenceLength: residues.length,
      modeledCount,
      missingResidues,
      coveragePercent: residues.length > 0 ? Number(((modeledCount / residues.length) * 100).toFixed(1)) : 0,
      residues,
      color: CHAIN_PALETTE[cIdx % CHAIN_PALETTE.length],
    };
  });

  // Disulfide bonds from _struct_conn
  const disulfideBonds: ProteinDisulfideBond[] = [];
  if (loops['_struct_conn']) {
    const t = loops['_struct_conn'];
    const cType = getColIndex(t, '_struct_conn.conn_type_id');
    const cA = getColIndex(t, '_struct_conn.ptnr1_label_asym_id');
    const cSA = getColIndex(t, '_struct_conn.ptnr1_label_seq_id');
    const cASA = getColIndex(t, '_struct_conn.ptnr1_auth_seq_id');
    const cB = getColIndex(t, '_struct_conn.ptnr2_label_asym_id');
    const cSB = getColIndex(t, '_struct_conn.ptnr2_label_seq_id');
    const cASB = getColIndex(t, '_struct_conn.ptnr2_auth_seq_id');
    if (cType >= 0 && cA >= 0 && cSA >= 0 && cB >= 0 && cSB >= 0) {
      for (let i = 0; i < t.rows.length; i++) {
        const row = t.rows[i];
        if (row[cType].toLowerCase() !== 'disulf') continue;
        const chA = row[cA];
        const seqA = Number(row[cSA]);
        const chB = row[cB];
        const seqB = Number(row[cSB]);
        const idxA = sgAtomLookup.get(`${chA}:${seqA}`) ?? -1;
        const idxB = sgAtomLookup.get(`${chB}:${seqB}`) ?? -1;
        let distAng = 2.05;
        if (idxA >= 0 && idxB >= 0) {
          const a = atoms[idxA];
          const b = atoms[idxB];
          distAng = Number(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z).toFixed(2));
        }
        disulfideBonds.push({
          id: `ss_${i}_${chA}${seqA}_${chB}${seqB}`,
          chainA: chA,
          seqIdA: seqA,
          authSeqIdA: cASA >= 0 ? Number(row[cASA]) || seqA : seqA,
          atomIndexA: idxA,
          chainB: chB,
          seqIdB: seqB,
          authSeqIdB: cASB >= 0 ? Number(row[cASB]) || seqB : seqB,
          atomIndexB: idxB,
          distanceAngstrom: distAng,
          kind: chA === chB ? 'intra_chain' : 'inter_chain',
        });
      }
    }
  }

  // Ligands & Cofactors
  const ligands: ProteinLigand[] = Array.from(ligandBucket.values()).map((lb) => ({
    id: `${lb.compId}_${lb.chainId}_${lb.authSeqId}`,
    compId: lb.compId,
    name: lb.compId === 'HEM' ? 'Heme (Protoporphyrin IX + Fe)' : lb.compId === 'ZN' ? 'Zinc Ion (Zn²⁺)' : lb.compId,
    chainId: lb.chainId,
    authSeqId: lb.authSeqId,
    atomIndices: lb.atomIndices,
    atomCount: lb.atomIndices.length,
    isCofactor: COFACTOR_COMP_IDS.has(lb.compId),
  }));

  // Biological Assemblies (_pdbx_struct_assembly + _pdbx_struct_assembly_gen + _pdbx_struct_oper_list)
  const matrices: Record<string, number[]> = {};
  if (loops['_pdbx_struct_oper_list']) {
    const t = loops['_pdbx_struct_oper_list'];
    const cId = getColIndex(t, '_pdbx_struct_oper_list.id');
    const cols = [
      ['_pdbx_struct_oper_list.matrix[1][1]', '_pdbx_struct_oper_list.matrix[1][2]', '_pdbx_struct_oper_list.matrix[1][3]', '_pdbx_struct_oper_list.vector[1]'],
      ['_pdbx_struct_oper_list.matrix[2][1]', '_pdbx_struct_oper_list.matrix[2][2]', '_pdbx_struct_oper_list.matrix[2][3]', '_pdbx_struct_oper_list.vector[2]'],
      ['_pdbx_struct_oper_list.matrix[3][1]', '_pdbx_struct_oper_list.matrix[3][2]', '_pdbx_struct_oper_list.matrix[3][3]', '_pdbx_struct_oper_list.vector[3]'],
    ].map((r) => r.map((cn) => getColIndex(t, cn)));
    if (cId >= 0) {
      for (const row of t.rows) {
        const id = row[cId];
        const m = [
          Number(row[cols[0][0]]) || 1, Number(row[cols[0][1]]) || 0, Number(row[cols[0][2]]) || 0, Number(row[cols[0][3]]) || 0,
          Number(row[cols[1][0]]) || 0, Number(row[cols[1][1]]) || 1, Number(row[cols[1][2]]) || 0, Number(row[cols[1][3]]) || 0,
          Number(row[cols[2][0]]) || 0, Number(row[cols[2][1]]) || 0, Number(row[cols[2][2]]) || 1, Number(row[cols[2][3]]) || 0,
          0, 0, 0, 1,
        ];
        matrices[id] = m;
      }
    }
  }

  const biologicalAssemblies: BiologicalAssemblySpec[] = [];
  if (loops['_pdbx_struct_assembly']) {
    const ta = loops['_pdbx_struct_assembly'];
    const cId = getColIndex(ta, '_pdbx_struct_assembly.id');
    const cDet = getColIndex(ta, '_pdbx_struct_assembly.details');
    const cOlig = getColIndex(ta, '_pdbx_struct_assembly.oligomeric_details');
    const cCnt = getColIndex(ta, '_pdbx_struct_assembly.oligomeric_count');

    const tg = loops['_pdbx_struct_assembly_gen'];
    const gAid = getColIndex(tg, '_pdbx_struct_assembly_gen.assembly_id');
    const gOp = getColIndex(tg, '_pdbx_struct_assembly_gen.oper_expression');
    const gAsym = getColIndex(tg, '_pdbx_struct_assembly_gen.asym_id_list');

    if (cId >= 0) {
      for (const row of ta.rows) {
        const aid = row[cId];
        const operators: BiologicalAssemblySpec['operators'] = [];
        if (tg && gAid >= 0 && gOp >= 0 && gAsym >= 0) {
          for (const gRow of tg.rows) {
            if (gRow[gAid] !== aid) continue;
            const rawOps = gRow[gOp].replace(/[()]/g, '').split(',').map((s) => s.trim()).filter(Boolean);
            const rawChains = gRow[gAsym].split(',').map((s) => s.trim()).filter((c) => chainEntity.has(c));
            if (rawChains.length > 0) {
              operators.push({ chainIds: rawChains, transformIds: rawOps.length ? rawOps : ['1'] });
            }
          }
        }
        biologicalAssemblies.push({
          id: aid,
          details: cDet >= 0 ? stripQuotes(row[cDet]) : 'author_defined_assembly',
          oligomericDetails: cOlig >= 0 ? stripQuotes(row[cOlig]) : '',
          oligomericCount: cCnt >= 0 ? Number(row[cCnt]) || chains.length : chains.length,
          operators,
          matrices,
        });
      }
    }
  }

  // Mean pLDDT & disordered regions for predicted models
  let meanPLDDT: number | null = null;
  const disorderedRegions: Array<{ chainId: string; startSeqId: number; endSeqId: number }> = [];
  if (isPredicted) {
    const scores: number[] = [];
    for (const ch of chains) {
      let runStart = -1;
      for (let i = 0; i <= ch.residues.length; i++) {
        const r = i < ch.residues.length ? ch.residues[i] : null;
        if (r && r.pLDDT !== null) scores.push(r.pLDDT);
        const low = r !== null && r.pLDDT !== null && r.pLDDT < 50;
        if (low && runStart < 0) runStart = r.seqId;
        else if (!low && runStart >= 0) {
          const prevSeq = ch.residues[i - 1].seqId;
          if (prevSeq - runStart >= 3) {
            disorderedRegions.push({ chainId: ch.chainId, startSeqId: runStart, endSeqId: prevSeq });
          }
          runStart = -1;
        }
      }
    }
    if (scores.length > 0) {
      meanPLDDT = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1));
    }
  }

  const bonds = buildCovalentBonds(atoms, disulfideBonds);
  const firstUniprot = opts.uniprotAccession || chains.find((c) => c.uniprotAccession)?.uniprotAccession;
  const refs: Array<{ label: string; url: string }> = [];
  if (!isPredicted && entryId !== 'MODEL') {
    refs.push({ label: `RCSB PDB ${entryId}`, url: `https://www.rcsb.org/structure/${entryId}` });
  }
  if (isPredicted && firstUniprot) {
    refs.push({ label: `AlphaFold DB ${firstUniprot}`, url: `https://alphafold.ebi.ac.uk/entry/${firstUniprot}` });
  }
  if (firstUniprot) {
    refs.push({ label: `UniProt ${firstUniprot}`, url: `https://www.uniprot.org/uniprotkb/${firstUniprot}` });
  }

  return {
    proteinId: opts.proteinId || entryId.toLowerCase(),
    nameVi: opts.nameVi || titleRaw,
    nameEn: opts.nameEn || titleRaw,
    alternativeNames: opts.alternativeNames ?? [],
    organism: organism || 'Verified Structural Record',
    geneId: opts.geneId,
    uniprotAccession: firstUniprot,
    pdbId: isPredicted ? undefined : entryId,
    structureModelId: opts.structureModelId || (isPredicted ? `AF-${firstUniprot || entryId}-F1` : entryId),
    structuralClassVi: opts.structuralClassVi || (chains.length > 1 ? 'Tổ hợp đa tiểu phần' : 'Chuỗi polypeptide đơn'),
    structuralClassEn: opts.structuralClassEn || (chains.length > 1 ? 'Multi-chain complex' : 'Monomeric chain'),
    foldingSummaryVi: opts.foldingSummaryVi || titleRaw,
    foldingSummaryEn: opts.foldingSummaryEn || titleRaw,
    chains,
    totalSequenceLength: chains.reduce((acc, c) => acc + c.sequenceLength, 0),
    atoms,
    bonds,
    secondaryRegions,
    domains,
    disulfideBonds,
    ligands,
    biologicalAssemblies,
    hasQuaternaryStructure: chains.length > 1 || (biologicalAssemblies[0]?.oligomericCount ?? 1) > 1,
    hasAtomicCoordinates: atoms.length > 0,
    provenance: {
      kind: isPredicted ? 'predicted' : 'experimental',
      dataSource: opts.dataSource || (isPredicted ? 'AlphaFold DB' : 'RCSB PDB'),
      experimentalMethod: isPredicted ? undefined : (expMethod || 'Experimental Structure'),
      resolutionAngstrom: isPredicted ? undefined : resolution,
      modelVersion: isPredicted ? 'AlphaFold Monomer v2/v4' : undefined,
      meanPLDDT: isPredicted ? meanPLDDT : undefined,
      paeAvailable: isPredicted && Boolean(opts.paeMatrixSample),
      paeMatrixSample: opts.paeMatrixSample ?? null,
      disorderedRegions: isPredicted ? disorderedRegions : undefined,
      retrievedAt: opts.retrievedAt || new Date().toISOString(),
      isCachedFallback: Boolean(opts.isCachedFallback),
      cacheAgeSeconds: opts.cacheAgeSeconds,
      references: refs,
    },
    biologyLabLinks: [],
    asymmetricAtomCount: atoms.length,
    asymmetricChainIds: [...chainOrder],
  };
}

// ---------------------------------------------------------------------------
// Legacy PDB Format Fallback Parser
// ---------------------------------------------------------------------------

export function parsePdbToProteinRecord(
  pdbText: string,
  opts: ParseStructureOptions = {}
): ProteinRecord {
  const lines = pdbText.split(/\r?\n/);
  const atoms: ProteinAtom[] = [];
  const chainOrder: string[] = [];
  const polymerResidueBucket = new Map<
    string,
    {
      chainId: string;
      seqId: number;
      code3: string;
      atomIndices: number[];
      caAtomIndex: number | null;
      bFactors: number[];
      plddts: number[];
    }
  >();
  const ligandBucket = new Map<string, { compId: string; chainId: string; authSeqId: number; atomIndices: number[] }>();
  const sgLookup = new Map<string, number>();
  const secondaryRegions: ProteinSecondaryRegion[] = [];
  const secondaryMap = new Map<string, { kind: SecondaryStructureKind; regionId: string }>();
  const disulfideBonds: ProteinDisulfideBond[] = [];

  let title = '';
  let expMethod = '';
  let resolution: number | null = null;
  let organism = opts.organism || '';
  const isPredicted = Boolean(opts.forcePredicted) || /ALPHAFOLD/i.test(pdbText.slice(0, 1500));

  for (const line of lines) {
    const rec = line.slice(0, 6).trim();
    if (rec === 'TITLE') {
      title += ` ${line.slice(10).trim()}`;
    } else if (rec === 'EXPDTA') {
      expMethod = line.slice(10).trim();
    } else if (rec === 'REMARK' && line.slice(7, 10).trim() === '2' && line.includes('RESOLUTION.')) {
      const m = line.match(/([\d.]+)\s+ANGSTROMS/);
      if (m) resolution = Number(m[1]);
    } else if (rec === 'SOURCE' && line.includes('ORGANISM_SCIENTIFIC:')) {
      organism = line.split('ORGANISM_SCIENTIFIC:')[1]?.replace(/;$/, '').trim() || organism;
    } else if (rec === 'HELIX') {
      const ch = line.slice(19, 20).trim() || 'A';
      const s = Number(line.slice(21, 25).trim());
      const e = Number(line.slice(33, 37).trim());
      const id = `${ch}_H_${line.slice(7, 10).trim() || secondaryRegions.length}`;
      if (Number.isFinite(s) && Number.isFinite(e)) {
        secondaryRegions.push({
          id,
          kind: 'helix',
          label: `α-Helix (${ch}:${s}–${e})`,
          chainId: ch,
          startSeqId: s,
          endSeqId: e,
          assignedBy: isPredicted ? 'model_annotation' : 'experimental_annotation',
        });
        for (let i = s; i <= e; i++) secondaryMap.set(`${ch}:${i}`, { kind: 'helix', regionId: id });
      }
    } else if (rec === 'SHEET') {
      const ch = line.slice(21, 22).trim() || 'A';
      const s = Number(line.slice(22, 26).trim());
      const e = Number(line.slice(33, 37).trim());
      const sid = line.slice(11, 14).trim() || 'S1';
      const id = `${ch}_S_${sid}_${secondaryRegions.length}`;
      if (Number.isFinite(s) && Number.isFinite(e)) {
        secondaryRegions.push({
          id,
          kind: 'sheet',
          label: `β-Strand ${sid} (${ch}:${s}–${e})`,
          chainId: ch,
          startSeqId: s,
          endSeqId: e,
          assignedBy: isPredicted ? 'model_annotation' : 'experimental_annotation',
          sheetId: sid,
        });
        for (let i = s; i <= e; i++) secondaryMap.set(`${ch}:${i}`, { kind: 'sheet', regionId: id });
      }
    } else if (rec === 'SSBOND') {
      const chA = line.slice(15, 16).trim() || 'A';
      const seqA = Number(line.slice(17, 21).trim());
      const chB = line.slice(29, 30).trim() || 'A';
      const seqB = Number(line.slice(31, 35).trim());
      if (Number.isFinite(seqA) && Number.isFinite(seqB)) {
        disulfideBonds.push({
          id: `ss_${disulfideBonds.length}`,
          chainA: chA,
          seqIdA: seqA,
          authSeqIdA: seqA,
          atomIndexA: -1,
          chainB: chB,
          seqIdB: seqB,
          authSeqIdB: seqB,
          atomIndexB: -1,
          distanceAngstrom: 2.04,
          kind: chA === chB ? 'intra_chain' : 'inter_chain',
        });
      }
    } else if (rec === 'ENDMDL') {
      break;
    } else if (rec === 'ATOM' || rec === 'HETATM') {
      const alt = line.slice(16, 17).trim();
      if (alt && alt !== 'A') continue;
      const compId = line.slice(17, 20).trim().toUpperCase();
      if (!opts.includeWaters && SOLVENT_COMP_IDS.has(compId)) continue;
      const atomName = line.slice(12, 16).trim();
      const element = (line.slice(76, 78).trim() || atomName.replace(/[^A-Za-z]/g, '')[0] || 'C').toUpperCase();
      if (element === 'H' || element === 'D') continue;

      const chainId = line.slice(21, 22).trim() || 'A';
      const seqId = Number(line.slice(22, 26).trim());
      const x = Number(line.slice(30, 38).trim());
      const y = Number(line.slice(38, 46).trim());
      const z = Number(line.slice(46, 54).trim());
      const occ = Number(line.slice(54, 60).trim()) || 1;
      const bVal = Number(line.slice(60, 66).trim());
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

      const isPoly = rec === 'ATOM' || STANDARD_POLYMER_CODES.has(compId);
      const aaSpec = getAminoAcidSpec(compId);
      const residueKey = isPoly ? `${chainId}:${seqId}` : `${chainId}:HET:${compId}:${seqId}`;
      const atomIndex = atoms.length;

      atoms.push({
        atomIndex,
        serial: Number(line.slice(6, 11).trim()) || atomIndex + 1,
        atomName,
        element,
        x,
        y,
        z,
        chainId,
        authChainId: chainId,
        seqId,
        authSeqId: seqId,
        resName3: compId,
        resName1: isPoly ? aaSpec.code1 : '•',
        residueKey,
        isBackbone: isPoly && (atomName === 'N' || atomName === 'CA' || atomName === 'C' || atomName === 'O'),
        isHet: !isPoly,
        occupancy: occ,
        bFactor: !isPredicted && Number.isFinite(bVal) ? bVal : null,
        pLDDT: isPredicted && Number.isFinite(bVal) ? bVal : null,
      });

      if (isPoly) {
        if (!chainOrder.includes(chainId)) chainOrder.push(chainId);
        let b = polymerResidueBucket.get(residueKey);
        if (!b) {
          b = { chainId, seqId, code3: compId, atomIndices: [], caAtomIndex: null, bFactors: [], plddts: [] };
          polymerResidueBucket.set(residueKey, b);
        }
        b.atomIndices.push(atomIndex);
        if (atomName === 'CA') b.caAtomIndex = atomIndex;
        if (atomName === 'SG') sgLookup.set(residueKey, atomIndex);
        if (Number.isFinite(bVal)) {
          if (isPredicted) b.plddts.push(bVal);
          else b.bFactors.push(bVal);
        }
      } else {
        const lKey = `${chainId}:${compId}:${seqId}`;
        let lb = ligandBucket.get(lKey);
        if (!lb) {
          lb = { compId, chainId, authSeqId: seqId, atomIndices: [] };
          ligandBucket.set(lKey, lb);
        }
        lb.atomIndices.push(atomIndex);
      }
    }
  }

  for (const ds of disulfideBonds) {
    ds.atomIndexA = sgLookup.get(`${ds.chainA}:${ds.seqIdA}`) ?? -1;
    ds.atomIndexB = sgLookup.get(`${ds.chainB}:${ds.seqIdB}`) ?? -1;
    if (ds.atomIndexA >= 0 && ds.atomIndexB >= 0) {
      const a = atoms[ds.atomIndexA];
      const b = atoms[ds.atomIndexB];
      ds.distanceAngstrom = Number(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z).toFixed(2));
    }
  }

  const domains: ProteinDomain[] = [];
  const chains: ProteinChain[] = chainOrder.map((cid, cIdx) => {
    const resList = Array.from(polymerResidueBucket.values())
      .filter((b) => b.chainId === cid)
      .sort((a, b) => a.seqId - b.seqId)
      .map((b) => {
        const key = `${cid}:${b.seqId}`;
        const spec = getAminoAcidSpec(b.code3);
        const sec = secondaryMap.get(key);
        return {
          key,
          chainId: cid,
          authChainId: cid,
          seqId: b.seqId,
          authSeqId: b.seqId,
          code3: spec.code3,
          code1: spec.code1,
          nameVi: spec.nameVi,
          nameEn: spec.nameEn,
          chemicalClass: spec.chemicalClass,
          hydrophobicity: spec.hydrophobicity,
          secondaryStructure: sec?.kind ?? 'loop',
          secondaryRegionId: sec?.regionId ?? null,
          domainId: `dom_${cid}_full`,
          bFactorMean: b.bFactors.length ? Number((b.bFactors.reduce((x, y) => x + y, 0) / b.bFactors.length).toFixed(1)) : null,
          pLDDT: b.plddts.length ? Number((b.plddts.reduce((x, y) => x + y, 0) / b.plddts.length).toFixed(1)) : null,
          isMissing: false,
          caAtomIndex: b.caAtomIndex,
          atomIndices: b.atomIndices,
        } satisfies ProteinResidue;
      });

    if (secondaryRegions.filter((s) => s.chainId === cid).length === 0 && resList.length >= 6) {
      const inferred = inferSecondaryFromCaGeometry(resList, atoms);
      inferred.forEach((k, i) => {
        resList[i].secondaryStructure = k;
      });
    }

    if (resList.length > 0) {
      domains.push({
        id: `dom_${cid}_full`,
        nameVi: `Miền cấu trúc chuỗi ${cid}`,
        nameEn: `Chain ${cid} Domain`,
        chainId: cid,
        startSeqId: resList[0].seqId,
        endSeqId: resList[resList.length - 1].seqId,
        descriptionVi: 'Miền cấu trúc chuỗi polypeptide.',
        descriptionEn: 'Polypeptide chain structural domain.',
        color: DOMAIN_PALETTE[cIdx % DOMAIN_PALETTE.length],
        source: 'PDB Coordinates',
      });
    }

    return {
      chainId: cid,
      authChainId: cid,
      entityId: String(cIdx + 1),
      polymerType: 'polypeptide' as const,
      moleculeName: `Chain ${cid}`,
      uniprotAccession: opts.uniprotAccession,
      sequence1Letter: resList.map((r) => r.code1).join(''),
      sequenceLength: resList.length,
      modeledCount: resList.length,
      missingResidues: [],
      coveragePercent: 100,
      residues: resList,
      color: CHAIN_PALETTE[cIdx % CHAIN_PALETTE.length],
    };
  });

  const ligands: ProteinLigand[] = Array.from(ligandBucket.values()).map((lb) => ({
    id: `${lb.compId}_${lb.chainId}_${lb.authSeqId}`,
    compId: lb.compId,
    name: lb.compId,
    chainId: lb.chainId,
    authSeqId: lb.authSeqId,
    atomIndices: lb.atomIndices,
    atomCount: lb.atomIndices.length,
    isCofactor: COFACTOR_COMP_IDS.has(lb.compId),
  }));

  const bonds = buildCovalentBonds(atoms, disulfideBonds);
  const cleanTitle = title.trim() || opts.nameEn || opts.pdbId || 'PDB Structure';

  return {
    proteinId: opts.proteinId || (opts.pdbId || 'pdb_upload').toLowerCase(),
    nameVi: opts.nameVi || cleanTitle,
    nameEn: opts.nameEn || cleanTitle,
    alternativeNames: opts.alternativeNames ?? [],
    organism: organism || 'PDB Record',
    geneId: opts.geneId,
    uniprotAccession: opts.uniprotAccession,
    pdbId: opts.pdbId,
    structureModelId: opts.structureModelId || opts.pdbId || 'PDB',
    structuralClassVi: opts.structuralClassVi || (chains.length > 1 ? 'Tổ hợp đa tiểu phần' : 'Chuỗi đơn'),
    structuralClassEn: opts.structuralClassEn || (chains.length > 1 ? 'Multi-chain complex' : 'Monomeric chain'),
    foldingSummaryVi: opts.foldingSummaryVi || cleanTitle,
    foldingSummaryEn: opts.foldingSummaryEn || cleanTitle,
    chains,
    totalSequenceLength: chains.reduce((a, c) => a + c.sequenceLength, 0),
    atoms,
    bonds,
    secondaryRegions,
    domains,
    disulfideBonds,
    ligands,
    biologicalAssemblies: [],
    hasQuaternaryStructure: chains.length > 1,
    hasAtomicCoordinates: atoms.length > 0,
    provenance: {
      kind: isPredicted ? 'predicted' : 'experimental',
      dataSource: opts.dataSource || (isPredicted ? 'AlphaFold DB' : 'RCSB PDB'),
      experimentalMethod: isPredicted ? undefined : (expMethod || 'Experimental Structure'),
      resolutionAngstrom: isPredicted ? undefined : resolution,
      modelVersion: isPredicted ? 'AlphaFold Model' : undefined,
      meanPLDDT: null,
      paeAvailable: false,
      retrievedAt: opts.retrievedAt || new Date().toISOString(),
      isCachedFallback: Boolean(opts.isCachedFallback),
      cacheAgeSeconds: opts.cacheAgeSeconds,
      references: [],
    },
    biologyLabLinks: [],
    asymmetricAtomCount: atoms.length,
    asymmetricChainIds: [...chainOrder],
  };
}
