import type { DisambiguationCandidate } from '../../../src/chemistry/reactionChamber/types.ts';
import { fetchExternalWithPolicy } from '../httpClient.ts';

export interface ChebiSearchCandidate extends DisambiguationCandidate {
  chebi_id: string;
  ontology_parents?: string[];
  definition?: string;
}

export interface ChebiAdapterResult {
  source: 'chebi';
  query: string;
  cached: boolean;
  durationMs: number;
  ambiguous: boolean;
  candidates: ChebiSearchCandidate[];
  warnings: string[];
  error?: string;
}

export async function searchChebiAdapter(rawQuery: string): Promise<ChebiAdapterResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 80) {
    return {
      source: 'chebi',
      query,
      cached: false,
      durationMs: 0,
      ambiguous: false,
      candidates: [],
      warnings: [],
      error: 'ChEBI query must be 1–80 characters.',
    };
  }

  // Official EMBL-EBI OLS4 ChEBI REST API
  const url = `https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(
    query
  )}&ontology=chebi&rows=6&exact=false`;

  const res = await fetchExternalWithPolicy('chebi', url, { timeoutMs: 8000 });
  if (!res.ok) {
    return {
      source: 'chebi',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      ambiguous: false,
      candidates: [],
      warnings: [],
      error: res.error ?? 'Failed to query EMBL-EBI ChEBI API.',
    };
  }

  try {
    const data = JSON.parse(res.text) as {
      response?: {
        docs?: Array<{
          obo_id?: string;
          label?: string;
          description?: string[];
          iri?: string;
        }>;
      };
    };

    const docs = data.response?.docs ?? [];
    if (docs.length === 0) {
      return {
        source: 'chebi',
        query,
        cached: res.cached,
        durationMs: res.durationMs,
        ambiguous: false,
        candidates: [],
        warnings: [],
        error: `No ChEBI entity found for "${query}".`,
      };
    }

    // Fetch detailed term annotations (formula, charge, smiles, inchi, inchikey) for top 4 docs
    const candidates: ChebiSearchCandidate[] = [];
    for (const doc of docs.slice(0, 4)) {
      const chebiId = doc.obo_id || '';
      if (!chebiId.startsWith('CHEBI:')) continue;

      let formula = '';
      let charge = 0;
      let smiles: string | null = null;
      let inchi: string | null = null;
      let inchikey: string | null = null;

      if (doc.iri) {
        const termUrl = `https://www.ebi.ac.uk/ols4/api/ontologies/chebi/terms/${encodeURIComponent(
          encodeURIComponent(doc.iri)
        )}`;
        const termRes = await fetchExternalWithPolicy('chebi', termUrl, { timeoutMs: 6500 });
        if (termRes.ok) {
          try {
            const termData = JSON.parse(termRes.text) as {
              annotation?: Record<string, unknown>;
            };
            const ann = termData.annotation ?? {};
            const firstStr = (k: string): string => {
              const v = ann[k];
              if (Array.isArray(v) && typeof v[0] === 'string') return v[0];
              if (typeof v === 'string') return v;
              return '';
            };
            formula = firstStr('formula') || firstStr('has_formula');
            const chStr = firstStr('charge') || firstStr('has_charge');
            if (chStr) {
              const n = Number(chStr);
              if (Number.isFinite(n)) charge = n;
            }
            smiles = firstStr('smiles') || firstStr('has_smiles') || null;
            inchi = firstStr('inchi') || firstStr('has_inchi') || null;
            inchikey = firstStr('inchikey') || firstStr('has_inchikey') || null;
          } catch {
            // keep basic info
          }
        }
      }

      const numId = chebiId.replace('CHEBI:', '');
      candidates.push({
        candidate_id: `chebi_${numId}`,
        source: 'chebi',
        external_id: chebiId,
        chebi_id: chebiId,
        name: doc.label || chebiId,
        formula: formula || query,
        charge,
        smiles,
        inchi,
        inchikey,
        has_3d: false,
        url: `https://www.ebi.ac.uk/chebi/searchId.do?chebiId=${encodeURIComponent(chebiId)}`,
        reason: 'ChEBI curated entity & ontology match',
        definition: doc.description?.[0],
      });
    }

    return {
      source: 'chebi',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      ambiguous: candidates.length > 1,
      candidates,
      warnings:
        candidates.length > 1
          ? ['Multiple ChEBI entities matched; verify charge and entity role before importing.']
          : [],
    };
  } catch {
    return {
      source: 'chebi',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      ambiguous: false,
      candidates: [],
      warnings: [],
      error: 'Unable to parse ChEBI JSON response.',
    };
  }
}
