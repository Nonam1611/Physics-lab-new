import { useState } from 'react';
import { ExternalLink, Search, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { ReferenceSourceType, SupplementaryChemicalEntity } from '../../chemistry/interactionStudio/types';

export interface EntitiesSummaryPayload {
  reusedCompounds: Array<{
    id: string;
    canonicalName: string;
    formula: string;
    molecularWeight: number;
    charge: number;
    phase: string;
    pubchemCid: number | null;
    chebiId: string | null;
    smiles: string | null;
    inchiKey: string | null;
    localPresetId: string | null;
    source: string;
  }>;
  reusedReactions: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    reversibility: string;
    confidenceStatus: string;
    validationStatus: string;
    mechanismAvailability: string;
    source: string;
  }>;
  supplementaryChemicalEntities: SupplementaryChemicalEntity[];
  physicalEntities: Array<{
    id: string;
    experimentId: string;
    name: string;
    entityKind: string;
    phaseOrMedium: string;
    description: string;
    properties: Array<{
      name: string;
      symbol: string;
      value: number | string;
      unit: string;
      uncertainty?: string;
      sourceId: string;
    }>;
  }>;
}

export function MolecularAndMaterialDataPanel({ data }: { data: EntitiesSummaryPayload | null }) {
  const [searchTerm, setSearchTerm] = useState('');

  if (!data) {
    return (
      <div className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 text-sm text-slate-400">
        Loading molecular and material registries…
      </div>
    );
  }

  const q = searchTerm.trim().toLowerCase();
  const compounds = data.reusedCompounds.filter(
    (c) =>
      !q ||
      c.canonicalName.toLowerCase().includes(q) ||
      c.formula.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 border-b border-cyan-500/20 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-2xl font-medium text-cyan-50">
            Molecular, Ionic & Physical Material Data
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Reuses {data.reusedCompounds.length} ReactionChamber compounds and {data.reusedReactions.length} reactions directly by reference ID—zero duplicated canonical molecules.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter formula or compound…"
            className="h-9 rounded-lg border border-cyan-500/30 bg-[#0A1224] pl-8 pr-3 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Reused ReactionChamber Compounds */}
      <section className="space-y-3">
        <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          Reused ReactionChamber Compounds & Ions ({compounds.length})
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-cyan-500/20 bg-[#0A1224]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-cyan-500/20 font-mono text-[11px] uppercase text-slate-400">
                <th className="px-4 py-2.5">Ref ID</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Formula</th>
                <th className="px-4 py-2.5">Phase · Charge</th>
                <th className="px-4 py-2.5">PubChem / ChEBI / Preset</th>
                <th className="px-4 py-2.5 text-right">Molar Mass</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/10 text-slate-200">
              {compounds.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-mono text-cyan-300">{c.id}</td>
                  <td className="px-4 py-2.5 font-medium">{c.canonicalName}</td>
                  <td className="px-4 py-2.5 font-mono text-cyan-100">{c.formula}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-400">
                    ({c.phase}) · {c.charge >= 0 ? `+${c.charge}` : c.charge}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                    {[
                      c.pubchemCid ? `CID:${c.pubchemCid}` : null,
                      c.chebiId,
                      c.localPresetId ? `Preset:${c.localPresetId}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {c.molecularWeight.toFixed(3)} g/mol
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supplementary P1 Chemical Entities (only absent species) */}
      <section className="space-y-3">
        <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          P1 Supplementary Chemical Entities (Only Absent From ReactionChamber · {data.supplementaryChemicalEntities.length})
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          {data.supplementaryChemicalEntities.map((s) => (
            <div key={s.id} className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-cyan-300">{s.formula}</span>
                <span className="font-mono text-[11px] text-slate-400">{s.id}</span>
              </div>
              <div className="mt-1 font-medium text-slate-100">{s.canonicalName}</div>
              <p className="mt-1 text-slate-400">{s.structuralNote}</p>
              <div className="mt-2 font-mono text-[11px] text-slate-500">
                {[s.pubchemCid ? `CID:${s.pubchemCid}` : null, s.chebiId, s.smiles ? `SMILES:${s.smiles}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Physical Entities */}
      <section className="space-y-3">
        <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          Physical Entities & Interacting Systems ({data.physicalEntities.length})
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {data.physicalEntities.map((pe) => (
            <div key={pe.id} className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-cyan-50">{pe.name}</span>
                <span className="font-mono text-[11px] text-cyan-400">
                  {pe.experimentId} · {pe.entityKind}
                </span>
              </div>
              <p className="mt-1 text-slate-400">{pe.description}</p>
              <div className="mt-2.5 space-y-1 border-t border-cyan-500/10 pt-2">
                {pe.properties.map((prop) => (
                  <div key={prop.name} className="flex justify-between gap-2">
                    <span className="text-slate-300">{prop.name} ({prop.symbol})</span>
                    <span className="font-mono tabular-nums text-cyan-200">{String(prop.value)} {prop.unit}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

interface ReferenceStatusItem {
  id: string;
  sourceType: ReferenceSourceType;
  title: string;
  url: string;
  license: string;
  attribution: string;
  integrationStatus: string;
  notes: string;
}

export function ScientificReferencesPanel({
  references,
}: {
  references: ReferenceStatusItem[];
}) {
  const [source, setSource] = useState<ReferenceSourceType>('iupac');
  const [lookupQuery, setLookupQuery] = useState('hydrogen bond');
  const [loading, setLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<Record<string, unknown> | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(
        `/api/chem/interaction-studio/references/lookup?source=${encodeURIComponent(source)}&q=${encodeURIComponent(lookupQuery)}`
      );
      const data = (await res.json()) as Record<string, unknown>;
      setLookupResult(data);
    } catch (err) {
      setLookupResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Reference lookup failed.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-cyan-500/20 pb-4">
        <h2 className="font-display text-2xl font-medium text-cyan-50">
          Scientific References & Source Provenance Layer
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Every imported or curated value tracks source, license/attribution, dataset version, and truthful integration status. Curated P1 records are never silently overwritten by external lookups.
        </p>
      </div>

      {/* Interactive Read-Only Reference Lookup Sandbox */}
      <section className="rounded-2xl border border-cyan-500/25 bg-[#0A1224] p-6 space-y-4">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-300">
            Read-Only Cached Source Lookup (PubChem · ChEBI · NIST · IUPAC Gold Book)
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Test live/cached adapters or inspect truthful unavailable-runtime behavior for RDKit, Cantera, and OpenMM/LAMMPS.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex flex-col gap-2 sm:flex-row">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as ReferenceSourceType)}
            className="h-10 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-xs font-mono text-cyan-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="iupac">IUPAC Gold Book (Curated Cached)</option>
            <option value="pubchem">PubChem PUG-REST (Cached Adapter)</option>
            <option value="chebi">ChEBI EMBL-EBI (Cached Adapter)</option>
            <option value="nist">NIST Chemistry WebBook (Cached Adapter)</option>
            <option value="rdkit">RDKit (Runtime Check)</option>
            <option value="cantera">Cantera (Runtime Check)</option>
            <option value="openmm">OpenMM / LAMMPS (Runtime Check)</option>
          </select>
          <input
            type="text"
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            placeholder="e.g. hydrogen bond, acetic acid, water, AgCl…"
            className="h-10 flex-1 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-10 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {loading ? 'Querying…' : 'Query Reference'}
          </button>
        </form>

        {lookupResult && (
          <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2">
              <span className="font-mono text-cyan-300">
                Source: {String(lookupResult.source ?? source)} · Status: {String(lookupResult.integrationStatus ?? '—')} · Cached: {String(Boolean(lookupResult.cached))}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {String(lookupResult.retrievedAt ?? '')}
              </span>
            </div>
            {Boolean(lookupResult.error) && (
              <div className="mt-2 flex items-center gap-2 text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{String(lookupResult.error)}</span>
              </div>
            )}
            {Array.isArray(lookupResult.items) && lookupResult.items.length > 0 && (
              <div className="mt-3 space-y-2">
                {lookupResult.items.map((item, idx) => (
                  <pre
                    key={idx}
                    className="overflow-x-auto rounded-lg border border-cyan-500/10 bg-[#070E1F] p-3 font-mono text-[11px] text-slate-200"
                  >
                    {JSON.stringify(item, null, 2)}
                  </pre>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Source Cards */}
      <section className="grid gap-4 md:grid-cols-2">
        {references.map((ref) => {
          const isUnavailable = ref.integrationStatus === 'UNAVAILABLE_IN_RUNTIME';
          return (
            <article key={ref.id} className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
                    {ref.sourceType}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-medium text-cyan-50">{ref.title}</h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-[11px] shrink-0 ${
                    isUnavailable ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {isUnavailable ? (
                    <XCircle className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{ref.integrationStatus}</span>
                </span>
              </div>
              <p className="mt-2 leading-relaxed text-slate-300">{ref.notes}</p>
              <div className="mt-3 space-y-1 border-t border-cyan-500/15 pt-2.5 text-[11px] text-slate-400">
                <div>License: {ref.license}</div>
                <div>Attribution: {ref.attribution}</div>
              </div>
              <div className="mt-3">
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-cyan-300 hover:underline"
                >
                  <span>{ref.url}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
