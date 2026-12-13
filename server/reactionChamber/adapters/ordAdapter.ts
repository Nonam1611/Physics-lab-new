import { normalizeParticipantRole } from '../../../src/chemistry/reactionChamber/normalizationService.ts';
import type { ParticipantRole } from '../../../src/chemistry/reactionChamber/types.ts';
import { fetchExternalWithPolicy } from '../httpClient.ts';

export interface OrdNormalizedRecord {
  reaction_id: string;
  dataset_id: string;
  provenance_url: string;
  license: string;
  inputs: Array<{
    key: string;
    name: string;
    smiles?: string;
    role: ParticipantRole;
  }>;
  products: Array<{
    name: string;
    smiles?: string;
    yield_percent?: number;
  }>;
  conditions: {
    temperature_c?: number;
    solvent?: string;
    notes?: string;
  };
  observations: string[];
}

export interface OrdAdapterResult {
  source: 'ord';
  query: string;
  cached: boolean;
  durationMs: number;
  records: OrdNormalizedRecord[];
  warnings: string[];
  error?: string;
}

/**
 * Parses an Open Reaction Database (ORD) JSON reaction payload according to the official ORD schema
 * (https://docs.open-reaction-database.org/en/latest/schema.html).
 */
export function parseOrdReactionJson(raw: Record<string, unknown>, datasetId = 'ORD-USER-INGEST'): OrdNormalizedRecord {
  const rxnId = String(raw.reaction_id || `ord_${Date.now()}`);
  const inputs: OrdNormalizedRecord['inputs'] = [];
  const rawInputs = (raw.inputs as Record<string, { components?: Array<Record<string, unknown>> }> | undefined) ?? {};

  for (const [inputKey, inputVal] of Object.entries(rawInputs)) {
    for (const comp of inputVal?.components ?? []) {
      const roleStr = String(comp.reaction_role || 'REACTANT');
      const role = normalizeParticipantRole(roleStr);
      const identifiers = Array.isArray(comp.identifiers)
        ? (comp.identifiers as Array<{ type?: string; value?: string }>)
        : [];
      const name =
        identifiers.find((i) => i.type === 'NAME')?.value ||
        identifiers.find((i) => i.type === 'SMILES')?.value ||
        inputKey;
      const smiles = identifiers.find((i) => i.type === 'SMILES')?.value;
      inputs.push({ key: inputKey, name, smiles, role });
    }
  }

  const products: OrdNormalizedRecord['products'] = [];
  const outcomes = Array.isArray(raw.outcomes) ? (raw.outcomes as Array<Record<string, unknown>>) : [];
  for (const out of outcomes) {
    const prods = Array.isArray(out.products) ? (out.products as Array<Record<string, unknown>>) : [];
    for (const p of prods) {
      const identifiers = Array.isArray(p.identifiers)
        ? (p.identifiers as Array<{ type?: string; value?: string }>)
        : [];
      const name =
        identifiers.find((i) => i.type === 'NAME')?.value ||
        identifiers.find((i) => i.type === 'SMILES')?.value ||
        'Unnamed Product';
      const smiles = identifiers.find((i) => i.type === 'SMILES')?.value;
      const measurements = Array.isArray(p.measurements)
        ? (p.measurements as Array<{ type?: string; percentage?: { value?: number } }>)
        : [];
      const yieldVal = measurements.find((m) => m.type === 'YIELD')?.percentage?.value;
      products.push({ name, smiles, yield_percent: yieldVal });
    }
  }

  const condObj = (raw.conditions as Record<string, unknown> | undefined) ?? {};
  const tempObj = condObj.temperature as { setpoint?: { value?: number; units?: string } } | undefined;
  let temperature_c: number | undefined;
  if (typeof tempObj?.setpoint?.value === 'number') {
    temperature_c =
      tempObj.setpoint.units === 'KELVIN'
        ? Number((tempObj.setpoint.value - 273.15).toFixed(2))
        : tempObj.setpoint.value;
  }

  const observations: string[] = [];
  const notesObj = raw.notes as { safety_notes?: string; procedure_details?: string } | undefined;
  if (notesObj?.procedure_details) observations.push(notesObj.procedure_details);
  if (notesObj?.safety_notes) observations.push(`Safety: ${notesObj.safety_notes}`);

  return {
    reaction_id: rxnId,
    dataset_id: datasetId,
    provenance_url: `https://open-reaction-database.org/id/${encodeURIComponent(rxnId)}`,
    license: 'CC-BY-SA 4.0 (Open Reaction Database)',
    inputs,
    products,
    conditions: {
      temperature_c,
      notes: typeof condObj.conditions_are_dynamic === 'boolean' ? 'ORD experimental setup record' : undefined,
    },
    observations,
  };
}

export async function searchOrdAdapter(rawQuery: string): Promise<OrdAdapterResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 80) {
    return {
      source: 'ord',
      query,
      cached: false,
      durationMs: 0,
      records: [],
      warnings: [],
      error: 'ORD query must be 1–80 characters.',
    };
  }

  // Attempt live ORD API lookup (official ORD client API)
  const ordUrl = `https://client.open-reaction-database.org/api/v1/reactions?limit=5&dataset_id=${encodeURIComponent(
    query
  )}`;
  const res = await fetchExternalWithPolicy('ord', ordUrl, { timeoutMs: 7000, maxRetries: 1 });

  if (res.ok) {
    try {
      const parsed = JSON.parse(res.text) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : (parsed as { reactions?: Array<Record<string, unknown>> })?.reactions ?? [];
      const records = arr
        .slice(0, 5)
        .map((r) => parseOrdReactionJson(r as Record<string, unknown>, query));
      if (records.length > 0) {
        return {
          source: 'ord',
          query,
          cached: res.cached,
          durationMs: res.durationMs,
          records,
          warnings: [
            'ORD supplies experimental organic/catalytic reaction records; it does not cover all Grade 11–12 aqueous ionic equilibria and does not supply elementary mechanisms.',
          ],
        };
      }
    } catch {
      // fall through cleanly
    }
  }

  return {
    source: 'ord',
    query,
    cached: res.cached,
    durationMs: res.durationMs,
    records: [],
    warnings: [
      'ORD live query returned no matching dataset ID (ORD indexes datasets like ord_dataset-... or allows direct ORD-schema JSON reaction ingestion).',
    ],
    error: res.error ?? `No ORD dataset records matched "${query}". You can also ingest official ORD JSON reaction payloads directly.`,
  };
}
