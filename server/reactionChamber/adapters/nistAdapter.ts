import { fetchExternalWithPolicy } from '../httpClient.ts';

export interface NistReferenceRecord {
  nist_id: string;
  name: string;
  formula: string;
  property_name: string;
  numerical_value: number | null;
  unit: string;
  phase: 's' | 'l' | 'g' | 'aq' | 'unknown';
  temperature_k: number | null;
  pressure_kpa: number | null;
  limitations: string;
  url: string;
  ir_spectrum_available: boolean;
  mass_spectrum_available: boolean;
}

export interface NistAdapterResult {
  source: 'nist';
  query: string;
  cached: boolean;
  durationMs: number;
  records: NistReferenceRecord[];
  warnings: string[];
  error?: string;
}

export async function searchNistWebBookAdapter(rawQuery: string): Promise<NistAdapterResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 80) {
    return {
      source: 'nist',
      query,
      cached: false,
      durationMs: 0,
      records: [],
      warnings: [],
      error: 'NIST WebBook query must be 1–80 characters.',
    };
  }

  // Official NIST Chemistry WebBook Name/Formula lookup (returns structured HTML/links; we only parse verifiable metadata without fabricating numbers)
  const url = `https://webbook.nist.gov/cgi/cbook.cgi?Name=${encodeURIComponent(query)}&Units=SI`;
  const res = await fetchExternalWithPolicy('nist', url, {
    accept: 'text/html,application/xhtml+xml',
    timeoutMs: 8500,
    maxRetries: 1,
  });

  if (!res.ok || !res.text) {
    return {
      source: 'nist',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      records: [],
      warnings: [],
      error: res.error ?? `Unable to reach NIST Chemistry WebBook for "${query}".`,
    };
  }

  const html = res.text;
  const idMatch = /ID=([A-Z0-9-]+)&amp;Mask=/i.exec(html) || /ID=([A-Z0-9-]+)&Mask=/i.exec(html);
  const titleMatch = /<h1[^>]*id="Top"[^>]*>([^<]+)<\/h1>/i.exec(html);
  const formulaMatch = /Formula<\/strong>:\s*([^<\n]+)/i.exec(html);

  if (!idMatch && !titleMatch) {
    return {
      source: 'nist',
      query,
      cached: res.cached,
      durationMs: res.durationMs,
      records: [],
      warnings: [],
      error: `No exact single-species NIST WebBook entry found for "${query}".`,
    };
  }

  const nistId = idMatch ? idMatch[1] : `NIST_${query.replace(/\s+/g, '_')}`;
  const name = titleMatch ? titleMatch[1].trim() : query;
  const formula = formulaMatch ? formulaMatch[1].replace(/<[^>]+>/g, '').trim() : query;
  const hasThermoGas = /Gas phase thermochemistry data/i.test(html);
  const hasThermoCond = /Condensed phase thermochemistry data/i.test(html);
  const hasIr = /IR Spectrum/i.test(html);
  const hasMs = /Mass Spectrum/i.test(html);

  const records: NistReferenceRecord[] = [];
  // Extract ΔfH°gas or ΔfH°liquid table row if explicitly present in NIST SI table
  const dhGasMatch = /Δ<sub>f<\/sub>H°<sub>gas<\/sub><\/td><td[^>]*>([+-]?\d+(?:\.\d+)?)/i.exec(html);
  if (dhGasMatch) {
    records.push({
      nist_id: nistId,
      name,
      formula,
      property_name: 'Standard enthalpy of formation ΔfH°(gas)',
      numerical_value: Number(dhGasMatch[1]),
      unit: 'kJ/mol',
      phase: 'g',
      temperature_k: 298.15,
      pressure_kpa: 101.325,
      limitations: 'Gas phase standard state (NIST SRD 69).',
      url: `https://webbook.nist.gov/cgi/cbook.cgi?ID=${encodeURIComponent(nistId)}&Units=SI`,
      ir_spectrum_available: hasIr,
      mass_spectrum_available: hasMs,
    });
  }

  const dhLiqMatch = /Δ<sub>f<\/sub>H°<sub>liquid<\/sub><\/td><td[^>]*>([+-]?\d+(?:\.\d+)?)/i.exec(html);
  if (dhLiqMatch) {
    records.push({
      nist_id: nistId,
      name,
      formula,
      property_name: 'Standard enthalpy of formation ΔfH°(liquid)',
      numerical_value: Number(dhLiqMatch[1]),
      unit: 'kJ/mol',
      phase: 'l',
      temperature_k: 298.15,
      pressure_kpa: 101.325,
      limitations: 'Condensed liquid phase (NIST SRD 69).',
      url: `https://webbook.nist.gov/cgi/cbook.cgi?ID=${encodeURIComponent(nistId)}&Units=SI`,
      ir_spectrum_available: hasIr,
      mass_spectrum_available: hasMs,
    });
  }

  if (records.length === 0) {
    records.push({
      nist_id: nistId,
      name,
      formula,
      property_name: hasThermoGas || hasThermoCond ? 'NIST Thermochemistry Record Available' : 'NIST WebBook Reference Entry',
      numerical_value: null,
      unit: 'kJ/mol / J/(mol·K)',
      phase: hasThermoGas ? 'g' : hasThermoCond ? 'l' : 'unknown',
      temperature_k: 298.15,
      pressure_kpa: null,
      limitations: 'Exact scalar value not parsed from sub-mask; direct NIST SRD 69 URL preserved without inventing missing numbers.',
      url: `https://webbook.nist.gov/cgi/cbook.cgi?ID=${encodeURIComponent(nistId)}&Units=SI`,
      ir_spectrum_available: hasIr,
      mass_spectrum_available: hasMs,
    });
  }

  return {
    source: 'nist',
    query,
    cached: res.cached,
    durationMs: res.durationMs,
    records,
    warnings: [
      'NIST WebBook values are only stored when explicitly present in the retrieved record; missing thermochemical constants are never invented.',
    ],
  };
}
