import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import {
  fetchWithAllowlist,
  resolveStorageDir,
  safeEnsureDir,
  safeWriteJsonAtomic,
} from './runtimeConfig.ts';
import { getElementByAtomicNumber } from '../src/chemistry/elements.ts';
import { parseMolSdfV2000 } from '../src/chemistry/molSdfParser.ts';
import { findVerifiedPreset } from '../src/chemistry/presets.ts';
import type {
  AtomRecord,
  BondRecord,
  MoleculeData,
  SavedMolecularModelEntity,
} from '../src/chemistry/types.ts';

const ALLOWED_CHEM_HOSTS = new Set([
  'pubchem.ncbi.nlm.nih.gov',
  'cactus.nci.nih.gov',
  'data.rcsb.org',
  'search.rcsb.org',
]);
const MAX_CHEM_RESPONSE_BYTES = 4 * 1024 * 1024;

const getChemStoreDir = () => resolveStorageDir();
const getChemStorePath = () => path.join(getChemStoreDir(), 'chem-models.json');
const MAX_STORED_MODELS = 200;

interface CachedHttpResponse {
  expiresAt: number;
  status: number;
  body: string;
}

const CHEM_HTTP_CACHE = new Map<string, CachedHttpResponse>();
const MAX_CHEM_CACHE_ENTRIES = 200;
const CHEM_CACHE_TTL_MS = 20 * 60 * 1000;
const CHEM_NEGATIVE_CACHE_TTL_MS = 2 * 60 * 1000;

function readChemCache(url: string): CachedHttpResponse | null {
  const entry = CHEM_HTTP_CACHE.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    CHEM_HTTP_CACHE.delete(url);
    return null;
  }
  return entry;
}

function writeChemCache(url: string, status: number, body: string): void {
  const now = Date.now();
  if (CHEM_HTTP_CACHE.size >= MAX_CHEM_CACHE_ENTRIES) {
    for (const [k, v] of CHEM_HTTP_CACHE.entries()) {
      if (v.expiresAt <= now) CHEM_HTTP_CACHE.delete(k);
    }
    while (CHEM_HTTP_CACHE.size >= MAX_CHEM_CACHE_ENTRIES) {
      const oldest = CHEM_HTTP_CACHE.keys().next().value;
      if (!oldest) break;
      CHEM_HTTP_CACHE.delete(oldest);
    }
  }
  const ttl = status >= 200 && status < 300 ? CHEM_CACHE_TTL_MS : CHEM_NEGATIVE_CACHE_TTL_MS;
  CHEM_HTTP_CACHE.set(url, { expiresAt: now + ttl, status, body });
}

type StoredMolecularModelEntity = SavedMolecularModelEntity & {
  owner_key_hash?: string;
};

interface ChemDbPayload {
  version: 1;
  models: StoredMolecularModelEntity[];
}

function hashClientKey(clientKey: string): string {
  return createHash('sha256').update(clientKey).digest('hex');
}

function matchesClientKey(storedHash: string | undefined, clientKey: string | undefined): boolean {
  if (!storedHash || !clientKey || clientKey.length < 16) return false;
  const candidate = Buffer.from(hashClientKey(clientKey), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function toPublicModel(entity: StoredMolecularModelEntity): SavedMolecularModelEntity {
  const { owner_key_hash: _omit, ...rest } = entity;
  return rest;
}

export class ChemModelStore {
  private models: StoredMolecularModelEntity[] = [];

  constructor() {
    this.ensureLoaded();
  }

  private ensureLoaded(): void {
    try {
      const dir = getChemStoreDir();
      const storePath = getChemStorePath();
      safeEnsureDir(dir);
      if (existsSync(storePath)) {
        const raw = readFileSync(storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ChemDbPayload>;
        if (Array.isArray(parsed.models)) {
          this.models = parsed.models;
        }
      }
    } catch {
      this.models = [];
    }
  }

  private persist(): void {
    const payload: ChemDbPayload = { version: 1, models: this.models };
    safeWriteJsonAtomic(getChemStorePath(), payload, { mode: 0o600 });
  }

  list(): SavedMolecularModelEntity[] {
    return [...this.models]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .map(toPublicModel);
  }

  getById(id: string): SavedMolecularModelEntity | null {
    const found = this.models.find((m) => m.id === id);
    return found ? toPublicModel(found) : null;
  }

  save(input: {
    id?: string;
    name: string;
    model_type: string;
    configuration_json: string;
    scene_data_json: string;
    generator_version: string;
    formula?: string;
    atomCount?: number;
    clientKey?: string;
    isAdmin?: boolean;
  }): { ok: true; model: SavedMolecularModelEntity } | { ok: false; status: number; error: string } {
    const now = new Date().toISOString();
    const safeName = input.name.trim().slice(0, 120) || 'Mô hình phân tử';
    const safeModelType = input.model_type.trim().slice(0, 64) || 'molecule_3d';
    const safeGenerator = input.generator_version.trim().slice(0, 48) || '1.0.0';
    const existingIdx = input.id ? this.models.findIndex((m) => m.id === input.id) : -1;

    if (existingIdx >= 0) {
      const prev = this.models[existingIdx];
      const authorized =
        Boolean(input.isAdmin) ||
        matchesClientKey(prev.owner_key_hash, input.clientKey);
      if (!authorized) {
        return {
          ok: false,
          status: 403,
          error: 'Không có quyền ghi đè mô hình thuộc không gian làm việc khác.',
        };
      }
      const updated: StoredMolecularModelEntity = {
        ...prev,
        name: safeName,
        model_type: safeModelType,
        configuration_json: input.configuration_json,
        scene_data_json: input.scene_data_json,
        generator_version: safeGenerator,
        formula: input.formula ?? prev.formula,
        atomCount: input.atomCount ?? prev.atomCount,
        updated_at: now,
      };
      this.models[existingIdx] = updated;
      this.persist();
      return { ok: true, model: toPublicModel(updated) };
    }

    const ownerKeyHash =
      input.clientKey && input.clientKey.length >= 16 ? hashClientKey(input.clientKey) : undefined;
    const created: StoredMolecularModelEntity = {
      id: `mol_${randomUUID().slice(0, 10)}`,
      name: safeName,
      model_type: safeModelType,
      configuration_json: input.configuration_json,
      scene_data_json: input.scene_data_json,
      generator_version: safeGenerator,
      formula: input.formula,
      atomCount: input.atomCount,
      owner_key_hash: ownerKeyHash,
      created_at: now,
      updated_at: now,
    };
    this.models.unshift(created);
    if (this.models.length > MAX_STORED_MODELS) {
      this.models.length = MAX_STORED_MODELS;
    }
    this.persist();
    return { ok: true, model: toPublicModel(created) };
  }

  duplicate(id: string, clientKey?: string): SavedMolecularModelEntity | null {
    const source = this.models.find((m) => m.id === id);
    if (!source) return null;
    const now = new Date().toISOString();
    let nextSceneJson = source.scene_data_json;
    try {
      const parsed = JSON.parse(source.scene_data_json) as Record<string, unknown>;
      parsed.scene_id = `scene_${randomUUID().slice(0, 10)}`;
      parsed.title = `${source.name} (Bản sao)`;
      parsed.created_at = now;
      parsed.updated_at = now;
      nextSceneJson = JSON.stringify(parsed);
    } catch {
      // keep raw
    }
    const copy: StoredMolecularModelEntity = {
      ...source,
      id: `mol_${randomUUID().slice(0, 10)}`,
      name: `${source.name} (Bản sao)`,
      scene_data_json: nextSceneJson,
      owner_key_hash:
        clientKey && clientKey.length >= 16 ? hashClientKey(clientKey) : undefined,
      created_at: now,
      updated_at: now,
    };
    this.models.unshift(copy);
    if (this.models.length > MAX_STORED_MODELS) {
      this.models.length = MAX_STORED_MODELS;
    }
    this.persist();
    return toPublicModel(copy);
  }

  delete(
    id: string,
    clientKey?: string,
    isAdmin = false
  ): { ok: true } | { ok: false; status: number; error: string } {
    const target = this.models.find((m) => m.id === id);
    if (!target) {
      return { ok: false, status: 404, error: 'Không tìm thấy mô hình cần xoá.' };
    }
    const authorized = isAdmin || matchesClientKey(target.owner_key_hash, clientKey);
    if (!authorized) {
      return {
        ok: false,
        status: 403,
        error: 'Không có quyền xoá mô hình thuộc không gian làm việc khác.',
      };
    }
    this.models = this.models.filter((m) => m.id !== id);
    this.persist();
    return { ok: true };
  }
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

function sanitizePubChemQuery(raw: string): string {
  const normalized = raw
    .trim()
    .replace(/[₀-₉]/g, (c) => SUBSCRIPT_DIGITS[c] ?? c)
    .replace(/\s+/g, ' ');
  if (!normalized || normalized.length > 80) {
    throw new Error('Truy vấn công thức hoặc tên chất không hợp lệ (1–80 ký tự).');
  }
  if (!/^[A-Za-z0-9().,+\-\s_]+$/.test(normalized)) {
    throw new Error('Công thức/tên chất chứa ký tự không được hỗ trợ.');
  }
  return normalized;
}

const FORMULA_TO_CANONICAL_NAME: Record<string, string> = {
  C5H10O5: 'D-ribose',
  C6H12O6: 'D-glucose',
  C12H22O11: 'sucrose',
  C9H8O4: 'aspirin',
  C8H10N4O2: 'caffeine',
  C2H4O2: 'acetic acid',
  C2H6O: 'ethanol',
  C3H6O: 'acetone',
  C3H8O3: 'glycerol',
  C7H6O2: 'benzoic acid',
  C4H10: 'butane',
  C5H12: 'pentane',
  H2SO4: 'sulfuric acid',
  H3PO4: 'phosphoric acid',
  HNO3: 'nitric acid',
};

async function fetchTextWithTimeout(url: string, timeoutMs = 5500): Promise<{ status: number; text: string }> {
  const cached = readChemCache(url);
  if (cached) {
    return { status: cached.status, text: cached.body };
  }
  let lastStatus = 0;
  for (let attempt = 0; attempt <= 1; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const { res, text } = await fetchWithAllowlist(
        url,
        ALLOWED_CHEM_HOSTS,
        {
          signal: ctrl.signal,
          headers: { Accept: 'chemical/x-mdl-sdfile, text/plain, */*' },
        },
        MAX_CHEM_RESPONSE_BYTES
      );
      lastStatus = res.status;
      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
      }
      if (res.status >= 200 && res.status < 500) {
        writeChemCache(url, res.status, text);
      }
      return { status: res.status, text };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      return { status: lastStatus, text: '' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { status: lastStatus, text: '' };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 5500): Promise<{ status: number; data: unknown }> {
  const cached = readChemCache(url);
  if (cached) {
    try {
      return { status: cached.status, data: JSON.parse(cached.body) };
    } catch {
      return { status: cached.status, data: null };
    }
  }
  let lastStatus = 0;
  for (let attempt = 0; attempt <= 1; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const { res, text } = await fetchWithAllowlist(
        url,
        ALLOWED_CHEM_HOSTS,
        {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        },
        MAX_CHEM_RESPONSE_BYTES
      );
      lastStatus = res.status;
      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
      }
      let data: unknown = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (res.status >= 200 && res.status < 500) {
        writeChemCache(url, res.status, text);
      }
      return { status: res.status, data };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      return { status: lastStatus, data: null };
    } finally {
      clearTimeout(timer);
    }
  }
  return { status: lastStatus, data: null };
}

function parsePubChemRecord(pc: Record<string, unknown>, rawQuery: string): MoleculeData | null {
  const cidRaw = (pc.id as { id?: { cid?: number } } | undefined)?.id?.cid;
  const atomsObj = pc.atoms as { aid?: number[]; element?: number[] } | undefined;
  const coordsArr = pc.coords as
    | Array<{ conformers?: Array<{ x?: number[]; y?: number[]; z?: number[] }> }>
    | undefined;
  const bondsObj = pc.bonds as { aid1?: number[]; aid2?: number[]; order?: number[] } | undefined;

  const aids = atomsObj?.aid;
  const elements = atomsObj?.element;
  const conf = coordsArr?.[0]?.conformers?.[0];
  if (!Array.isArray(aids) || !Array.isArray(elements) || !conf?.x || !conf?.y || !conf?.z) {
    return null;
  }
  if (aids.length === 0 || conf.x.length !== aids.length || conf.y.length !== aids.length || conf.z.length !== aids.length) {
    return null;
  }

  // Extract formula, IUPAC name, and molecular weight from props when present
  let formula = rawQuery;
  let iupacName = rawQuery;
  let molecularWeight = 0;

  const props = Array.isArray(pc.props) ? (pc.props as Array<{ urn?: { label?: string; name?: string }; value?: { sval?: string; fval?: number } }>) : [];
  for (const pr of props) {
    const label = pr.urn?.label;
    const name = pr.urn?.name;
    if (label === 'Molecular Formula' && pr.value?.sval) {
      formula = pr.value.sval;
    } else if (label === 'IUPAC Name' && (name === 'Preferred' || iupacName === rawQuery) && pr.value?.sval) {
      iupacName = pr.value.sval;
    } else if (label === 'Molecular Weight') {
      const mw = pr.value?.sval ? Number(pr.value.sval) : pr.value?.fval;
      if (typeof mw === 'number' && Number.isFinite(mw)) molecularWeight = mw;
    }
  }

  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < aids.length; i++) {
    cx += Number(conf.x[i]) || 0;
    cy += Number(conf.y[i]) || 0;
    cz += Number(conf.z[i]) || 0;
  }
  cx /= aids.length;
  cy /= aids.length;
  cz /= aids.length;

  const confX = conf.x;
  const confY = conf.y;
  const confZ = conf.z;
  const aidToIdx = new Map<number, number>();
  let computedMass = 0;
  const atoms: AtomRecord[] = aids.map((aid, idx) => {
    aidToIdx.set(aid, idx);
    const zNum = Number(elements[idx]) || 6;
    const el = getElementByAtomicNumber(zNum);
    computedMass += el.atomicMass;
    return {
      id: idx,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number(((Number(confX[idx]) || 0) - cx).toFixed(4)),
      y: Number(((Number(confY[idx]) || 0) - cy).toFixed(4)),
      z: Number(((Number(confZ[idx]) || 0) - cz).toFixed(4)),
      label: `${el.symbol}${idx + 1}`,
    };
  });

  const bonds: BondRecord[] = [];
  if (bondsObj?.aid1 && bondsObj?.aid2 && bondsObj?.order) {
    for (let i = 0; i < bondsObj.aid1.length; i++) {
      const a = aidToIdx.get(bondsObj.aid1[i]);
      const b = aidToIdx.get(bondsObj.aid2[i]);
      if (a === undefined || b === undefined) continue;
      const rawOrder = Number(bondsObj.order[i]) || 1;
      const order: 1 | 2 | 3 = rawOrder === 3 ? 3 : rawOrder === 2 ? 2 : 1;
      bonds.push({
        id: bonds.length,
        a,
        b,
        order,
        aromatic: rawOrder === 5,
      });
    }
  }

  return {
    id: `pubchem_${cidRaw ?? 'unknown'}`,
    formula,
    canonicalFormula: formula,
    name: iupacName !== rawQuery ? iupacName : formula,
    nameEn: iupacName,
    iupacName,
    category: 'PubChem 3D',
    source: 'pubchem_3d',
    sourceDetail: `PubChem 3D Conformer (CID ${cidRaw ?? '?'}) · NCBI`,
    pubchemCid: typeof cidRaw === 'number' ? cidRaw : undefined,
    molecularWeight: molecularWeight > 0 ? Number(molecularWeight.toFixed(3)) : Number(computedMass.toFixed(3)),
    description: `Cấu trúc không gian 3D thực nghiệm/tối ưu hoá MMFF94s tải trực tiếp từ PubChem (CID ${cidRaw ?? '?'}).`,
    atoms,
    bonds,
  };
}

export async function resolvePubChemMolecule(rawQuery: string): Promise<{
  found: boolean;
  molecule?: MoleculeData;
  message?: string;
  cid?: number;
}> {
  let query: string;
  try {
    query = sanitizePubChemQuery(rawQuery);
  } catch (err) {
    return {
      found: false,
      message: err instanceof Error ? err.message : 'Truy vấn không hợp lệ.',
    };
  }

  const compactUpper = query.replace(/\s+/g, '').toUpperCase();
  const canonicalAlias = FORMULA_TO_CANONICAL_NAME[compactUpper];
  const primarySearchTerm = canonicalAlias || query;
  const enc = encodeURIComponent(primarySearchTerm);

  const candidateCids: number[] = [];
  const pushCids = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (typeof item === 'number' && Number.isInteger(item) && !candidateCids.includes(item)) {
        candidateCids.push(item);
      }
      if (candidateCids.length >= 6) break;
    }
  };

  // Strategy 1: Resolve CID by canonical name/alias or exact query synonym on PubChem
  const nameLookup = await fetchJsonWithTimeout(
    `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${enc}/cids/JSON`
  );
  if (nameLookup.status === 200 && nameLookup.data && typeof nameLookup.data === 'object') {
    pushCids((nameLookup.data as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID);
  }

  // Strategy 2: If input looks like a chemical formula, query fastformula (top 5 isomers)
  if (candidateCids.length === 0 && /^[A-Z][A-Za-z0-9()]+$/.test(query.replace(/\s+/g, ''))) {
    const cleanFormula = encodeURIComponent(query.replace(/\s+/g, ''));
    const fLookup = await fetchJsonWithTimeout(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastformula/${cleanFormula}/cids/JSON?MaxRecords=5`
    );
    if (fLookup.status === 200 && fLookup.data && typeof fLookup.data === 'object') {
      pushCids((fLookup.data as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID);
    }
  }

  // Strategy 3: Iterate through top candidate CIDs until one yields a valid 3D conformer
  for (const cid of candidateCids.slice(0, 5)) {
    const recordRes = await fetchJsonWithTimeout(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/record/JSON?record_type=3d`
    );
    if (recordRes.status === 200 && recordRes.data && typeof recordRes.data === 'object') {
      const compounds = (recordRes.data as { PC_Compounds?: Array<Record<string, unknown>> }).PC_Compounds;
      if (Array.isArray(compounds) && compounds.length > 0) {
        const molecule = parsePubChemRecord(compounds[0], primarySearchTerm);
        if (molecule) {
          return { found: true, cid, molecule };
        }
      }
    }
  }

  // Strategy 4: MolView / NCI CADD Chemical Identifier Resolver (CORINA 3D SDF)
  const cactusTargets = canonicalAlias ? [canonicalAlias, query] : [query];
  for (const target of cactusTargets) {
    const sdfRes = await fetchTextWithTimeout(
      `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(target)}/file?format=sdf&get3d=true`,
      7500
    );
    if (sdfRes.status === 200 && sdfRes.text) {
      const parsedMol = parseMolSdfV2000(sdfRes.text, {
        id: `molview_${target.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: canonicalAlias ? `${canonicalAlias} (${query})` : query,
        source: 'molview_3d',
        sourceDetail: `MolView / NCI CADD CORINA 3D SDF (${target})`,
        category: 'MolView / NCI 3D',
      });
      if (parsedMol) {
        return { found: true, cid: candidateCids[0], molecule: parsedMol };
      }
    }
  }

  return {
    found: false,
    cid: candidateCids[0],
    message: `Chưa tìm thấy toạ độ 3D khả dụng trên PubChem hoặc MolView cho "${query}".`,
  };
}

function toSpacedHillFormula(formula: string): string {
  const clean = formula.replace(/\s+/g, '');
  const tokens = clean.match(/[A-Z][a-z]?\d*/g);
  return tokens ? tokens.join(' ') : clean;
}

function normalizeFormulaKey(formula: string): string {
  return formula.replace(/\s+/g, '').trim().toUpperCase();
}

async function postJsonWithTimeout(
  url: string,
  body: unknown,
  timeoutMs = 7000
): Promise<{ status: number; data: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export interface ExternalVerificationReport {
  queryFormula: string;
  localReference: {
    found: boolean;
    id?: string;
    name?: string;
    formula?: string;
    iupacName?: string;
    atomCount?: number;
    bondCount?: number;
  };
  pubchem: {
    found: boolean;
    has3dConformer: boolean;
    cid?: number;
    iupacName?: string;
    formula?: string;
    molecularWeight?: number;
    atomCount?: number;
    bondCount?: number;
    bondOrderMatch?: boolean;
    url?: string;
    message?: string;
  };
  rcsb: {
    found: boolean;
    compId?: string;
    name?: string;
    formula?: string;
    formulaWeight?: number;
    url?: string;
    candidates?: Array<{ compId: string; name: string; formula: string; url: string }>;
    message?: string;
  };
  externalPortals: Array<{
    name: string;
    url: string;
    description: string;
  }>;
  checkedAt: string;
}

export async function searchRcsbLigands(rawQuery: string): Promise<{
  found: boolean;
  items: Array<{
    compId: string;
    name: string;
    formula: string;
    formulaWeight?: number;
    url: string;
  }>;
  message?: string;
}> {
  let query: string;
  try {
    query = sanitizePubChemQuery(rawQuery);
  } catch (err) {
    return {
      found: false,
      items: [],
      message: err instanceof Error ? err.message : 'Truy vấn RCSB không hợp lệ.',
    };
  }

  const trimmedNoSpace = query.replace(/\s+/g, '');
  // Direct 3-letter/alphanumeric ChemComp ID check first (e.g. ATP, HEM, ALA, GLC)
  if (/^[A-Za-z0-9]{1,5}$/.test(trimmedNoSpace)) {
    const directRes = await fetchJsonWithTimeout(
      `https://data.rcsb.org/rest/v1/core/chemcomp/${encodeURIComponent(trimmedNoSpace.toUpperCase())}`,
      5500
    );
    if (directRes.status === 200 && directRes.data && typeof directRes.data === 'object') {
      const cc = (directRes.data as { chem_comp?: { id?: string; name?: string; formula?: string; formula_weight?: number } }).chem_comp;
      if (cc?.id) {
        return {
          found: true,
          items: [
            {
              compId: cc.id,
              name: cc.name || cc.id,
              formula: cc.formula || '',
              formulaWeight: cc.formula_weight,
              url: `https://www.rcsb.org/ligand/${encodeURIComponent(cc.id)}`,
            },
          ],
        };
      }
    }
  }

  const isFormulaLike = /^[A-Z][A-Za-z0-9]+$/.test(trimmedNoSpace);
  const searchValue = isFormulaLike ? `"${toSpacedHillFormula(trimmedNoSpace)}"` : query;

  const searchRes = await postJsonWithTimeout(
    'https://search.rcsb.org/rcsbsearch/v2/query',
    {
      query: {
        type: 'terminal',
        service: 'full_text',
        parameters: { value: searchValue },
      },
      return_type: 'mol_definition',
      request_options: {
        paginate: { start: 0, rows: 5 },
      },
    },
    6500
  );

  if (searchRes.status !== 200 || !searchRes.data || typeof searchRes.data !== 'object') {
    return {
      found: false,
      items: [],
      message: `Không tìm thấy hợp chất khớp "${query}" trong từ điển thành phần hoá học RCSB PDB.`,
    };
  }

  const resultSet = (searchRes.data as { result_set?: Array<{ identifier?: string }> }).result_set;
  if (!Array.isArray(resultSet) || resultSet.length === 0) {
    return {
      found: false,
      items: [],
      message: `Không tìm thấy dữ liệu RCSB PDB cho "${query}".`,
    };
  }

  const identifiers = resultSet
    .map((r) => (typeof r.identifier === 'string' ? r.identifier : ''))
    .filter((id) => /^[A-Za-z0-9]{1,5}$/.test(id))
    .slice(0, 4);

  const metaResults = await Promise.all(
    identifiers.map(async (id) => {
      const r = await fetchJsonWithTimeout(
        `https://data.rcsb.org/rest/v1/core/chemcomp/${encodeURIComponent(id)}`,
        5500
      );
      if (r.status !== 200 || !r.data || typeof r.data !== 'object') return null;
      const cc = (r.data as { chem_comp?: { id?: string; name?: string; formula?: string; formula_weight?: number } }).chem_comp;
      if (!cc?.id) return null;
      return {
        compId: cc.id,
        name: cc.name || cc.id,
        formula: cc.formula || '',
        formulaWeight: cc.formula_weight,
        url: `https://www.rcsb.org/ligand/${encodeURIComponent(cc.id)}`,
      };
    })
  );

  const items = metaResults.filter((x): x is NonNullable<typeof x> => x !== null);
  return {
    found: items.length > 0,
    items,
    message: items.length === 0 ? `Không đọc được chi tiết ligand RCSB cho "${query}".` : undefined,
  };
}

export async function verifyMoleculeExternal(input: {
  formula: string;
  name?: string;
  atomCount?: number;
  bondCount?: number;
}): Promise<ExternalVerificationReport> {
  const cleanFormula = sanitizePubChemQuery(input.formula).replace(/\s+/g, '');
  const normFormula = normalizeFormulaKey(cleanFormula);
  const safeName =
    typeof input.name === 'string' && input.name.trim()
      ? sanitizePubChemQuery(input.name)
      : cleanFormula;

  const localPreset = findVerifiedPreset(cleanFormula) || findVerifiedPreset(safeName);

  const [pubchemSettled, rcsbSettled] = await Promise.allSettled([
    (async () => {
      let cid: number | null = null;
      const fLookup = await fetchJsonWithTimeout(
        `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastformula/${encodeURIComponent(cleanFormula)}/cids/JSON?MaxRecords=5`,
        6500
      );
      if (fLookup.status === 200 && fLookup.data && typeof fLookup.data === 'object') {
        const cids = (fLookup.data as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID;
        if (Array.isArray(cids) && cids.length > 0 && Number.isInteger(cids[0])) {
          cid = cids[0];
        }
      }

      if (cid === null && safeName !== cleanFormula) {
        const nLookup = await fetchJsonWithTimeout(
          `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(safeName)}/cids/JSON`,
          6500
        );
        if (nLookup.status === 200 && nLookup.data && typeof nLookup.data === 'object') {
          const cids = (nLookup.data as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID;
          if (Array.isArray(cids) && cids.length > 0 && Number.isInteger(cids[0])) {
            cid = cids[0];
          }
        }
      }

      if (cid === null) {
        return {
          found: false,
          has3dConformer: false,
          message: `Chưa tìm thấy hợp chất có CTPT ${cleanFormula} trên PubChem.`,
        };
      }

      const rec3d = await fetchJsonWithTimeout(
        `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/record/JSON?record_type=3d`,
        6500
      );

      if (rec3d.status === 200 && rec3d.data && typeof rec3d.data === 'object') {
        const compounds = (rec3d.data as { PC_Compounds?: Array<Record<string, unknown>> }).PC_Compounds;
        if (Array.isArray(compounds) && compounds.length > 0) {
          const parsed = parsePubChemRecord(compounds[0], cleanFormula);
          if (parsed) {
            const bondMatch =
              typeof input.atomCount === 'number' && typeof input.bondCount === 'number'
                ? parsed.atoms.length === input.atomCount && parsed.bonds.length === input.bondCount
                : undefined;
            return {
              found: true,
              has3dConformer: true,
              cid,
              iupacName: parsed.iupacName,
              formula: parsed.formula,
              molecularWeight: parsed.molecularWeight,
              atomCount: parsed.atoms.length,
              bondCount: parsed.bonds.length,
              bondOrderMatch: bondMatch,
              url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
              message: `Khớp hợp chất PubChem CID ${cid} (${parsed.iupacName}) với cấu hình 3D xác thực.`,
            };
          }
        }
      }

      // Fallback to 2D/property lookup if 3D conformer unavailable
      const propRes = await fetchJsonWithTimeout(
        `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/IUPACName,MolecularFormula,MolecularWeight/JSON`,
        5500
      );
      let iupacName = cleanFormula;
      let molFormula = cleanFormula;
      let mw: number | undefined;
      if (propRes.status === 200 && propRes.data && typeof propRes.data === 'object') {
        const props = (propRes.data as { PropertyTable?: { Properties?: Array<{ IUPACName?: string; MolecularFormula?: string; MolecularWeight?: string | number }> } }).PropertyTable?.Properties?.[0];
        if (props) {
          iupacName = props.IUPACName || iupacName;
          molFormula = props.MolecularFormula || molFormula;
          const n = Number(props.MolecularWeight);
          if (Number.isFinite(n)) mw = n;
        }
      }
      return {
        found: true,
        has3dConformer: false,
        cid,
        iupacName,
        formula: molFormula,
        molecularWeight: mw,
        url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
        message: `Tìm thấy PubChem CID ${cid} (${iupacName}) nhưng chưa có conformer 3D trực tiếp.`,
      };
    })(),
    searchRcsbLigands(cleanFormula),
  ]);

  const pubchemResult =
    pubchemSettled.status === 'fulfilled'
      ? pubchemSettled.value
      : {
          found: false,
          has3dConformer: false,
          message: 'Không thể kết nối PubChem tại thời điểm kiểm chứng.',
        };

  let rcsbResult: ExternalVerificationReport['rcsb'] = {
    found: false,
    message: 'Không tìm thấy hợp chất trùng CTPT trên RCSB PDB.',
  };

  if (rcsbSettled.status === 'fulfilled' && rcsbSettled.value.found) {
    const items = rcsbSettled.value.items;
    const exact = items.find((item) => normalizeFormulaKey(item.formula) === normFormula);
    const chosen = exact ?? items[0];
    if (exact) {
      rcsbResult = {
        found: true,
        compId: chosen.compId,
        name: chosen.name,
        formula: chosen.formula,
        formulaWeight: chosen.formulaWeight,
        url: chosen.url,
        candidates: items.slice(0, 3).map(({ compId, name, formula, url }) => ({
          compId,
          name,
          formula,
          url,
        })),
        message: `Khớp từ điển hoá học RCSB PDB (${chosen.compId} · ${chosen.name}).`,
      };
    } else {
      rcsbResult = {
        found: false,
        candidates: items.slice(0, 3).map(({ compId, name, formula, url }) => ({
          compId,
          name,
          formula,
          url,
        })),
        message: `Không khớp chính xác CTPT ${cleanFormula} trên RCSB PDB (có ${items.length} kết quả gần đúng).`,
      };
    }
  } else if (rcsbSettled.status === 'rejected') {
    rcsbResult = {
      found: false,
      message: 'Không thể kết nối RCSB PDB tại thời điểm kiểm chứng.',
    };
  }

  return {
    queryFormula: cleanFormula,
    localReference: localPreset
      ? {
          found: true,
          id: localPreset.id,
          name: localPreset.name,
          formula: localPreset.formula,
          iupacName: localPreset.iupacName,
          atomCount: localPreset.atoms.length,
          bondCount: localPreset.bonds.length,
        }
      : { found: false },
    pubchem: pubchemResult,
    rcsb: rcsbResult,
    externalPortals: [
      {
        name: 'MolView 3D (molview.org)',
        url: `https://molview.org/?q=${encodeURIComponent(cleanFormula)}`,
        description: 'Tra cứu & quan sát cấu trúc 2D/3D trực tuyến trên MolView',
      },
      {
        name: 'MolDraw 3D Molecular Viewer',
        url: 'https://www.moldraw.com/vi/tools/free-chem-tools/3d-molecular-model-viewer.html',
        description: 'Vẽ và đối chiếu mô hình phân tử 3D trực tuyến tiếng Việt',
      },
      {
        name: 'OpenClassroom Molecules',
        url: 'https://openclassroom.edu.vn/molecules/',
        description: 'Thư viện mô hình phân tử giáo dục OpenClassroom',
      },
      {
        name: 'RCSB Protein Data Bank (PDB)',
        url: rcsbResult.url || 'https://www.rcsb.org/',
        description:
          rcsbResult.compId
            ? `Xem hồ sơ ligand ${rcsbResult.compId} trên RCSB PDB`
            : 'Cơ sở dữ liệu cấu trúc phân tử & đại phân tử sinh học RCSB PDB',
      },
    ],
    checkedAt: new Date().toISOString(),
  };
}

