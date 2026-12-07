import { parseMolSdfV2000 } from './molSdfParser';
import {
  normalizeChemicalFormulaInput,
  parseChemicalFormulaCounts,
  synthesizeMolecule3DNoAi,
  type ForceFieldMetrics,
} from './noAi3dBuilder';
import { findVerifiedPreset } from './presets';
import type { MoleculeData } from './types';

export interface MoleculeResolutionOutcome {
  found: boolean;
  molecule: MoleculeData | null;
  sourceKind: 'verified_reference' | 'pubchem_3d' | 'molview_3d' | 'no_ai_vsepr' | 'none';
  bannerMessage: string;
  isomerNote?: string;
  forceFieldMetrics?: ForceFieldMetrics;
  molviewUrl: string;
  pubchemUrl?: string;
}

const FORMULA_TO_PUBCHEM_NAME: Record<string, string> = {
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

function validateSafeQuery(raw: string): string | null {
  const cleaned = normalizeChemicalFormulaInput(raw);
  if (!cleaned || cleaned.length > 80) return null;
  if (!/^[A-Za-z0-9().,+\-=\s_]+$/.test(raw.trim())) return null;
  return raw.trim().replace(/\s+/g, ' ');
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit, timeoutMs = 7500): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url: string, timeoutMs = 7500): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryDirectPubChemAndMolView(rawQuery: string): Promise<MoleculeData | null> {
  const compactUpper = normalizeChemicalFormulaInput(rawQuery).toUpperCase();
  const alias = FORMULA_TO_PUBCHEM_NAME[compactUpper];
  const searchTerm = alias || rawQuery;

  // 1. Direct browser CORS attempt to PubChem PUG-REST (simple GET without custom headers)
  const cidsData = await fetchJsonSafe<{ IdentifierList?: { CID?: number[] } }>(
    `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(searchTerm)}/cids/JSON`
  );

  let cids = cidsData?.IdentifierList?.CID ?? [];
  if (cids.length === 0 && /^[A-Z][A-Za-z0-9()]+$/.test(compactUpper)) {
    const fastData = await fetchJsonSafe<{ IdentifierList?: { CID?: number[] } }>(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastformula/${encodeURIComponent(
        normalizeChemicalFormulaInput(rawQuery)
      )}/cids/JSON?MaxRecords=4`
    );
    cids = fastData?.IdentifierList?.CID ?? [];
  }

  for (const cid of cids.slice(0, 3)) {
    const sdfText = await fetchTextSafe(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/record/SDF?record_type=3d`
    );
    if (sdfText) {
      const parsed = parseMolSdfV2000(sdfText, {
        id: `pubchem_${cid}`,
        name: alias ? `${alias} (${rawQuery})` : rawQuery,
        source: 'pubchem_3d',
        sourceDetail: `PubChem 3D Conformer (CID ${cid}) · Direct`,
        pubchemCid: cid,
        category: 'PubChem 3D',
      });
      if (parsed) return parsed;
    }
  }

  // 2. Direct MolView / NCI CADD CORINA 3D SDF Resolver
  const targets = alias ? [alias, rawQuery] : [rawQuery];
  for (const t of targets) {
    const cactusSdf = await fetchTextSafe(
      `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(t)}/file?format=sdf&get3d=true`
    );
    if (cactusSdf) {
      const parsed = parseMolSdfV2000(cactusSdf, {
        id: `molview_${t.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: alias ? `${alias} (${rawQuery})` : rawQuery,
        source: 'molview_3d',
        sourceDetail: `MolView / NCI CADD CORINA 3D SDF (${t})`,
        category: 'MolView / NCI 3D',
      });
      if (parsed) return parsed;
    }
  }

  return null;
}

/**
 * Resolves any chemical formula or compound name through a 4-stage cascade:
 * 1) Verified local presets
 * 2) Serverless/Express API (/api/chem/pubchem) bridging PubChem & MolView/Cactus
 * 3) Direct browser CORS fallback (PubChem SDF & MolView/NCI CORINA SDF)
 * 4) Deterministic No-AI VSEPR + Molecular Mechanics + Newton MD 3D Synthesizer
 */
export async function resolveMolecule3DCascade(rawInput: string): Promise<MoleculeResolutionOutcome> {
  const safeQuery = validateSafeQuery(rawInput);
  const molviewUrl = `https://molview.org/?q=${encodeURIComponent(rawInput.trim() || 'H2O')}`;

  if (!safeQuery) {
    return {
      found: false,
      molecule: null,
      sourceKind: 'none',
      bannerMessage: 'Công thức hoặc tên chất chứa ký tự không hợp lệ.',
      molviewUrl,
    };
  }

  // Stage 1: Verified preset library
  const localHit = findVerifiedPreset(safeQuery);
  if (localHit) {
    return {
      found: true,
      molecule: localHit,
      sourceKind: 'verified_reference',
      bannerMessage: `Khớp thư viện đã kiểm chứng: ${localHit.name} (${localHit.formula}).`,
      molviewUrl,
      pubchemUrl: localHit.pubchemCid
        ? `https://pubchem.ncbi.nlm.nih.gov/compound/${localHit.pubchemCid}`
        : undefined,
    };
  }

  // Stage 2: Backend / Serverless proxy (/api/chem/pubchem handles both PubChem & MolView/Cactus)
  const apiPayload = await fetchJsonSafe<{ found?: boolean; molecule?: MoleculeData; message?: string }>(
    `/api/chem/pubchem?q=${encodeURIComponent(safeQuery)}`
  );
  if (apiPayload?.found && apiPayload.molecule) {
    const isMolView = apiPayload.molecule.source === 'molview_3d';
    return {
      found: true,
      molecule: apiPayload.molecule,
      sourceKind: isMolView ? 'molview_3d' : 'pubchem_3d',
      bannerMessage: isMolView
        ? `Đã nạp cấu trúc 3D từ MolView / NCI CORINA: ${apiPayload.molecule.name}.`
        : `Đã nạp cấu trúc 3D từ PubChem (CID ${apiPayload.molecule.pubchemCid ?? '?'}): ${apiPayload.molecule.name}.`,
      molviewUrl,
      pubchemUrl: apiPayload.molecule.pubchemCid
        ? `https://pubchem.ncbi.nlm.nih.gov/compound/${apiPayload.molecule.pubchemCid}`
        : undefined,
    };
  }

  // Stage 3: Direct browser CORS fallback (PubChem SDF + MolView/NCI Cactus SDF)
  const directMol = await tryDirectPubChemAndMolView(safeQuery);
  if (directMol) {
    const isMolView = directMol.source === 'molview_3d';
    return {
      found: true,
      molecule: directMol,
      sourceKind: isMolView ? 'molview_3d' : 'pubchem_3d',
      bannerMessage: isMolView
        ? `Đã nạp trực tiếp từ MolView / NCI CORINA 3D: ${directMol.name}.`
        : `Đã nạp trực tiếp từ PubChem 3D (CID ${directMol.pubchemCid ?? '?'}): ${directMol.name}.`,
      molviewUrl,
      pubchemUrl: directMol.pubchemCid
        ? `https://pubchem.ncbi.nlm.nih.gov/compound/${directMol.pubchemCid}`
        : undefined,
    };
  }

  // Stage 4: Deterministic No-AI VSEPR + Molecular Mechanics + Newton MD 3D Builder
  if (parseChemicalFormulaCounts(safeQuery)) {
    const synth = synthesizeMolecule3DNoAi(safeQuery);
    if (synth) {
      return {
        found: true,
        molecule: synth.molecule,
        sourceKind: 'no_ai_vsepr',
        bannerMessage: `Đã dựng 3D thuần thuật toán VSEPR & Cơ học phân tử (No AI) cho ${synth.molecule.formula} (E = ${synth.metrics.totalEnergyKcal} kcal/mol).`,
        isomerNote: synth.isomerNote,
        forceFieldMetrics: synth.metrics,
        molviewUrl,
      };
    }
  }

  return {
    found: false,
    molecule: null,
    sourceKind: 'none',
    bannerMessage: `Không tìm thấy dữ liệu 3D trên PubChem/MolView và không phân tích được công thức hoá học "${safeQuery}".`,
    molviewUrl,
  };
}
