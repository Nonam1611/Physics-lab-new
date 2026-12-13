import { getElementByAtomicNumber } from '../../../src/chemistry/elements.ts';
import type {
  ChemicalCompound,
  CoordinatePoint,
  DataSource,
  DisambiguationCandidate,
  MolecularStructure,
  ScientificProperty,
  TopologyAtomInfo,
  TopologyBondInfo,
} from '../../../src/chemistry/reactionChamber/types.ts';
import { fetchExternalWithPolicy } from '../httpClient.ts';

export interface PubChemAdapterSearchResult {
  source: 'pubchem';
  query: string;
  cached: boolean;
  durationMs: number;
  ambiguous: boolean;
  candidates: DisambiguationCandidate[];
  selectedRecord?: {
    compound: ChemicalCompound;
    structure: MolecularStructure;
    properties: ScientificProperty[];
    dataSource: DataSource;
  };
  warnings: string[];
  error?: string;
}

function sanitizeQuery(raw: string): string {
  const q = raw.trim().replace(/\s+/g, ' ');
  if (!q || q.length > 80) {
    throw new Error('PubChem query must be between 1 and 80 characters.');
  }
  if (!/^[A-Za-z0-9().,+\-=\s_\[\]]+$/.test(q)) {
    throw new Error('PubChem query contains unsupported characters.');
  }
  return q;
}

function parsePubChemGeometryRecord(
  pc: Record<string, unknown>,
  dimension: '2D' | '3D'
): {
  atoms: TopologyAtomInfo[];
  bonds: TopologyBondInfo[];
  coordinates: CoordinatePoint[];
  formalCharges: Array<{ atom_index: number; charge: number }>;
} | null {
  const atomsObj = pc.atoms as
    | { aid?: number[]; element?: number[]; charge?: Array<{ aid?: number; value?: number }> }
    | undefined;
  const coordsArr = pc.coords as
    | Array<{ conformers?: Array<{ x?: number[]; y?: number[]; z?: number[] }> }>
    | undefined;
  const bondsObj = pc.bonds as { aid1?: number[]; aid2?: number[]; order?: number[] } | undefined;

  const aids = atomsObj?.aid;
  const elements = atomsObj?.element;
  if (!Array.isArray(aids) || !Array.isArray(elements) || aids.length === 0) {
    return null;
  }

  const chargeByAid = new Map<number, number>();
  if (Array.isArray(atomsObj?.charge)) {
    for (const ch of atomsObj.charge) {
      if (typeof ch.aid === 'number' && typeof ch.value === 'number') {
        chargeByAid.set(ch.aid, ch.value);
      }
    }
  }

  const aidToIdx = new Map<number, number>();
  const atoms: TopologyAtomInfo[] = aids.map((aid, idx) => {
    aidToIdx.set(aid, idx);
    const zNum = Number(elements[idx]) || 6;
    const el = getElementByAtomicNumber(zNum);
    return {
      atom_index: idx,
      element: el.symbol,
      atomic_number: el.atomicNumber,
      formal_charge: chargeByAid.get(aid) ?? 0,
      label: `${el.symbol}${idx + 1}`,
    };
  });

  const bonds: TopologyBondInfo[] = [];
  if (bondsObj?.aid1 && bondsObj?.aid2 && bondsObj?.order) {
    for (let i = 0; i < bondsObj.aid1.length; i++) {
      const a = aidToIdx.get(bondsObj.aid1[i]);
      const b = aidToIdx.get(bondsObj.aid2[i]);
      if (a === undefined || b === undefined) continue;
      const rawOrder = Number(bondsObj.order[i]) || 1;
      const bond_order: 1 | 2 | 3 = rawOrder === 3 ? 3 : rawOrder === 2 ? 2 : 1;
      bonds.push({
        bond_index: bonds.length,
        atom_a: a,
        atom_b: b,
        bond_order,
        is_aromatic: rawOrder === 5,
      });
    }
  }

  const conf = coordsArr?.[0]?.conformers?.[0];
  const coordinates: CoordinatePoint[] = [];
  if (conf?.x && conf?.y && conf.x.length === aids.length && conf.y.length === aids.length) {
    for (let i = 0; i < aids.length; i++) {
      const pt: CoordinatePoint = {
        atom_index: i,
        x: Number(conf.x[i]) || 0,
        y: Number(conf.y[i]) || 0,
      };
      if (dimension === '3D' && conf.z && typeof conf.z[i] === 'number') {
        pt.z = Number(conf.z[i]);
      }
      coordinates.push(pt);
    }
  }

  const formalCharges = atoms
    .filter((a) => a.formal_charge !== 0)
    .map((a) => ({ atom_index: a.atom_index, charge: a.formal_charge }));

  return { atoms, bonds, coordinates, formalCharges };
}

export async function fetchPubChemCompoundByCid(cid: number): Promise<PubChemAdapterSearchResult> {
  const now = new Date().toISOString();
  const warnings: string[] = [];

  const propsUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/Title,IUPACName,MolecularFormula,MolecularWeight,Charge,CanonicalSMILES,IsomericSMILES,InChI,InChIKey,XLogP,TPSA/JSON`;
  const propsRes = await fetchExternalWithPolicy('pubchem', propsUrl);
  if (!propsRes.ok) {
    return {
      source: 'pubchem',
      query: `CID:${cid}`,
      cached: propsRes.cached,
      durationMs: propsRes.durationMs,
      ambiguous: false,
      candidates: [],
      warnings,
      error: propsRes.error ?? `PubChem CID ${cid} not found.`,
    };
  }

  let propRow: Record<string, unknown> | undefined;
  try {
    const parsed = JSON.parse(propsRes.text) as {
      PropertyTable?: { Properties?: Array<Record<string, unknown>> };
    };
    propRow = parsed.PropertyTable?.Properties?.[0];
  } catch {
    propRow = undefined;
  }

  if (!propRow) {
    return {
      source: 'pubchem',
      query: `CID:${cid}`,
      cached: propsRes.cached,
      durationMs: propsRes.durationMs,
      ambiguous: false,
      candidates: [],
      warnings,
      error: `Failed to parse PubChem property table for CID ${cid}.`,
    };
  }

  const [rec2dRes, rec3dRes] = await Promise.all([
    fetchExternalWithPolicy(
      'pubchem',
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/record/JSON?record_type=2d`
    ),
    fetchExternalWithPolicy(
      'pubchem',
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/record/JSON?record_type=3d`
    ),
  ]);

  let parsed2d: ReturnType<typeof parsePubChemGeometryRecord> = null;
  let parsed3d: ReturnType<typeof parsePubChemGeometryRecord> = null;

  if (rec2dRes.ok) {
    try {
      const pc = (JSON.parse(rec2dRes.text) as { PC_Compounds?: Array<Record<string, unknown>> })
        .PC_Compounds?.[0];
      if (pc) parsed2d = parsePubChemGeometryRecord(pc, '2D');
    } catch {
      parsed2d = null;
    }
  }

  if (rec3dRes.ok) {
    try {
      const pc = (JSON.parse(rec3dRes.text) as { PC_Compounds?: Array<Record<string, unknown>> })
        .PC_Compounds?.[0];
      if (pc) parsed3d = parsePubChemGeometryRecord(pc, '3D');
    } catch {
      parsed3d = null;
    }
  } else {
    warnings.push(
      `PubChem CID ${cid} does not provide a 3D conformer record (HTTP ${rec3dRes.status}); 3D coordinates are omitted rather than fabricated.`
    );
  }

  const canonicalName = String(propRow.Title || propRow.IUPACName || `PubChem CID ${cid}`);
  const formula = String(propRow.MolecularFormula || '');
  const mw = Number(propRow.MolecularWeight) || 0;
  const charge = Number(propRow.Charge) || 0;
  const smiles = typeof propRow.CanonicalSMILES === 'string' ? propRow.CanonicalSMILES : null;
  const isomericSmiles =
    typeof propRow.IsomericSMILES === 'string' ? propRow.IsomericSMILES : smiles;
  const inchi = typeof propRow.InChI === 'string' ? propRow.InChI : null;
  const inchikey = typeof propRow.InChIKey === 'string' ? propRow.InChIKey : null;

  const sourceId = `src_pubchem_${cid}`;
  const compoundId = `cmp_pubchem_${cid}`;
  const structureId = `str_pubchem_${cid}`;

  const dataSource: DataSource = {
    source_id: sourceId,
    source_name: `PubChem (NCBI) · CID ${cid}`,
    source_type: 'pubchem',
    source_url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
    external_record_id: `CID:${cid}`,
    license: 'Public Domain (NCBI / NLM)',
    attribution: `National Center for Biotechnology Information. PubChem Compound Summary for CID ${cid}, ${canonicalName}.`,
    retrieved_at: now,
    dataset_version: 'PubChem PUG-REST',
    original_record_reference: propsUrl,
  };

  const compound: ChemicalCompound = {
    id: compoundId,
    canonical_name: canonicalName,
    alternative_names:
      propRow.IUPACName && String(propRow.IUPACName) !== canonicalName
        ? [String(propRow.IUPACName)]
        : [],
    chemical_formula: formula,
    molecular_weight: Number(mw.toFixed(4)),
    compound_type: charge !== 0 ? 'ion' : 'other',
    molecular_charge: charge,
    preferred_phase: 'unknown',
    educational_topics: ['External PubChem Import'],
    description: `Imported from PubChem PUG-REST (CID ${cid}).`,
    identifiers: {
      pubchem_cid: cid,
      smiles: smiles ?? undefined,
      isomeric_smiles: isomericSmiles ?? undefined,
      inchi: inchi ?? undefined,
      inchikey: inchikey ?? undefined,
    },
    source_records: [sourceId],
    created_at: now,
    updated_at: now,
  };

  const topologySource = parsed3d ?? parsed2d;
  const coordinateRecords = [];
  if (parsed2d && parsed2d.coordinates.length > 0) {
    coordinateRecords.push({
      coordinate_id: `coord2d_${structureId}`,
      dimension: '2D' as const,
      coordinates: parsed2d.coordinates,
      units: 'arbitrary_2d' as const,
      generation_method: 'PubChem PUG-REST 2D Structure Record',
      provenance_source_id: sourceId,
      available: true,
    });
  }
  if (parsed3d && parsed3d.coordinates.length > 0) {
    coordinateRecords.push({
      coordinate_id: `coord3d_${structureId}`,
      dimension: '3D' as const,
      conformer_id: `pubchem_cid_${cid}_3d`,
      coordinates: parsed3d.coordinates,
      units: 'Angstrom' as const,
      generation_method: 'PubChem 3D Conformer (MMFF94s)',
      provenance_source_id: sourceId,
      available: true,
    });
  }

  const structure: MolecularStructure = {
    id: structureId,
    compound_id: compoundId,
    smiles,
    isomeric_smiles: isomericSmiles,
    inchi,
    inchikey,
    molecular_topology: {
      atom_count: topologySource?.atoms.length ?? 0,
      bond_count: topologySource?.bonds.length ?? 0,
      connectivity_verified: Boolean(topologySource && topologySource.atoms.length > 0),
    },
    atom_information: topologySource?.atoms ?? [],
    bond_information: topologySource?.bonds ?? [],
    formal_charges: topologySource?.formalCharges ?? [],
    stereochemistry: isomericSmiles && isomericSmiles !== smiles ? 'Isomeric SMILES stereochemistry present' : null,
    coordinate_records: coordinateRecords,
    coordinate_provenance: {
      has_2d: Boolean(parsed2d && parsed2d.coordinates.length > 0),
      has_3d: Boolean(parsed3d && parsed3d.coordinates.length > 0),
      conformer_source: parsed3d
        ? `PubChem CID ${cid} 3D Conformer`
        : parsed2d
          ? `PubChem CID ${cid} 2D Record Only`
          : `PubChem CID ${cid} Identifiers Only`,
      method_note: parsed3d
        ? '3D coordinates retrieved directly from PubChem PUG-REST.'
        : '3D conformer not available for this record; coordinates were NOT fabricated.',
      fabricated: false,
    },
    structure_source: sourceId,
  };

  const properties: ScientificProperty[] = [];
  if (typeof propRow.XLogP === 'number') {
    properties.push({
      id: `prop_xlogp_${cid}`,
      entity_type: 'compound',
      entity_id: compoundId,
      property_name: 'Computed XLogP3-AA partition coefficient',
      numerical_value: propRow.XLogP,
      unit: 'log P (dimensionless)',
      phase: 'unknown',
      conditions: 'Computed octanol–water descriptor',
      method: 'XLogP3-AA (PubChem computed)',
      source: sourceId,
      confidence_status: 'COMPUTED',
    });
  }
  if (typeof propRow.TPSA === 'number') {
    properties.push({
      id: `prop_tpsa_${cid}`,
      entity_type: 'compound',
      entity_id: compoundId,
      property_name: 'Topological Polar Surface Area (TPSA)',
      numerical_value: propRow.TPSA,
      unit: 'Å²',
      phase: 'unknown',
      conditions: '2D topological descriptor',
      method: 'Ertl TPSA (PubChem computed)',
      source: sourceId,
      confidence_status: 'COMPUTED',
    });
  }

  return {
    source: 'pubchem',
    query: `CID:${cid}`,
    cached: propsRes.cached,
    durationMs: propsRes.durationMs + rec2dRes.durationMs + rec3dRes.durationMs,
    ambiguous: false,
    candidates: [
      {
        candidate_id: `pubchem_${cid}`,
        source: 'pubchem',
        external_id: `CID:${cid}`,
        name: canonicalName,
        formula,
        charge,
        smiles,
        inchi,
        inchikey,
        has_3d: Boolean(parsed3d),
        url: dataSource.source_url,
        reason: 'Direct PubChem CID lookup',
      },
    ],
    selectedRecord: { compound, structure, properties, dataSource },
    warnings,
  };
}

export async function searchPubChemAdapter(rawQuery: string): Promise<PubChemAdapterSearchResult> {
  const query = sanitizeQuery(rawQuery);

  // If user enters numeric CID directly
  if (/^\d+$/.test(query)) {
    return fetchPubChemCompoundByCid(Number(query));
  }

  const enc = encodeURIComponent(query);
  let cids: number[] = [];
  let cached = false;
  let durationMs = 0;

  const nameRes = await fetchExternalWithPolicy(
    'pubchem',
    `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${enc}/cids/JSON`
  );
  cached = nameRes.cached;
  durationMs += nameRes.durationMs;

  if (nameRes.ok) {
    try {
      const parsed = JSON.parse(nameRes.text) as { IdentifierList?: { CID?: number[] } };
      cids = (parsed.IdentifierList?.CID ?? []).slice(0, 6);
    } catch {
      cids = [];
    }
  }

  if (cids.length === 0 && /^[A-Z][A-Za-z0-9()]+$/.test(query.replace(/\s+/g, ''))) {
    const fRes = await fetchExternalWithPolicy(
      'pubchem',
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastformula/${encodeURIComponent(
        query.replace(/\s+/g, '')
      )}/cids/JSON?MaxRecords=6`
    );
    cached = cached || fRes.cached;
    durationMs += fRes.durationMs;
    if (fRes.ok) {
      try {
        const parsed = JSON.parse(fRes.text) as { IdentifierList?: { CID?: number[] } };
        cids = (parsed.IdentifierList?.CID ?? []).slice(0, 6);
      } catch {
        cids = [];
      }
    }
  }

  if (cids.length === 0) {
    return {
      source: 'pubchem',
      query,
      cached,
      durationMs,
      ambiguous: false,
      candidates: [],
      warnings: [],
      error: `No PubChem compound matched "${query}".`,
    };
  }

  if (cids.length === 1) {
    return fetchPubChemCompoundByCid(cids[0]);
  }

  // Multiple CIDs -> fetch summary properties for all candidates and require disambiguation!
  const multiPropsRes = await fetchExternalWithPolicy(
    'pubchem',
    `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cids.join(',')}/property/Title,MolecularFormula,Charge,CanonicalSMILES,InChIKey/JSON`
  );
  durationMs += multiPropsRes.durationMs;

  const candidates: DisambiguationCandidate[] = [];
  if (multiPropsRes.ok) {
    try {
      const table = JSON.parse(multiPropsRes.text) as {
        PropertyTable?: { Properties?: Array<Record<string, unknown>> };
      };
      for (const row of table.PropertyTable?.Properties ?? []) {
        const cid = Number(row.CID);
        if (!Number.isInteger(cid)) continue;
        candidates.push({
          candidate_id: `pubchem_${cid}`,
          source: 'pubchem',
          external_id: String(cid),
          name: String(row.Title || `PubChem CID ${cid}`),
          formula: String(row.MolecularFormula || ''),
          charge: Number(row.Charge) || 0,
          smiles: typeof row.CanonicalSMILES === 'string' ? row.CanonicalSMILES : null,
          inchikey: typeof row.InChIKey === 'string' ? row.InChIKey : null,
          url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
          reason: `Multiple PubChem CID matches returned for "${query}"`,
        });
      }
    } catch {
      // fallback below
    }
  }

  return {
    source: 'pubchem',
    query,
    cached,
    durationMs,
    ambiguous: candidates.length > 1,
    candidates,
    warnings: [
      `PubChem returned ${candidates.length} candidate compounds for "${query}". Select an exact CID to disambiguate before importing.`,
    ],
  };
}
