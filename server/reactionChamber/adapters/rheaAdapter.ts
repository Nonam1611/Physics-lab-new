import { fetchExternalWithPolicy } from '../httpClient.ts';

export interface RheaReactionCandidate {
  rhea_id: string;
  equation: string;
  chebi_ids: string[];
  ec_numbers: string[];
  enzyme_names: string[];
  url: string;
}

export interface RheaAdapterResult {
  source: 'rhea';
  query: string;
  cached: boolean;
  durationMs: number;
  records: RheaReactionCandidate[];
  warnings: string[];
  error?: string;
}

export async function searchRheaAdapter(rawQuery: string): Promise<RheaAdapterResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 80) {
    return {
      source: 'rhea',
      query,
      cached: false,
      durationMs: 0,
      records: [],
      warnings: [],
      error: 'Rhea query must be 1–80 characters.',
    };
  }

  // Official Rhea REST API (TSV format with rhea-id, equation, chebi, ec, enzyme)
  const url = `https://www.rhea-db.org/rhea/?query=${encodeURIComponent(
    query
  )}&columns=rhea-id,equation,chebi-id,ec&format=tsv&limit=6`;

  const res = await fetchExternalWithPolicy('rhea', url, {
    accept: 'text/tab-separated-values, text/plain',
    timeoutMs: 8500,
  });

  if (!res.ok) {
    return {
      source: 'rhea',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      records: [],
      warnings: [],
      error: res.error ?? 'Unable to query Rhea reaction database.',
    };
  }

  const lines = res.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return {
      source: 'rhea',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      records: [],
      warnings: [
        'Rhea specializes in biochemical and enzyme-catalyzed reactions; inorganic/school-level reactions may not appear.',
      ],
      error: `No biochemical reaction matched "${query}" in Rhea.`,
    };
  }

  const records: RheaReactionCandidate[] = [];
  for (const line of lines.slice(1)) {
    const cols = line.split('\t');
    const rheaIdRaw = (cols[0] ?? '').trim();
    const equation = (cols[1] ?? '').trim();
    const chebiRaw = (cols[2] ?? '').trim();
    const ecRaw = (cols[3] ?? '').trim();
    if (!rheaIdRaw || !equation) continue;

    const rheaId = rheaIdRaw.startsWith('RHEA:') ? rheaIdRaw : `RHEA:${rheaIdRaw}`;
    const numId = rheaId.replace('RHEA:', '');
    records.push({
      rhea_id: rheaId,
      equation,
      chebi_ids: chebiRaw ? chebiRaw.split(/[;\s,]+/).filter(Boolean) : [],
      ec_numbers: ecRaw ? ecRaw.split(/[;\s,]+/).filter(Boolean) : [],
      enzyme_names: [],
      url: `https://www.rhea-db.org/rhea/${encodeURIComponent(numId)}`,
    });
  }

  return {
    source: 'rhea',
    query,
    cached: res.cached,
    durationMs: res.durationMs,
    records,
    warnings: [
      'Rhea records represent curated biochemical/enzymatic reactions (CC BY 4.0) and do not include elementary molecular mechanisms.',
    ],
  };
}
