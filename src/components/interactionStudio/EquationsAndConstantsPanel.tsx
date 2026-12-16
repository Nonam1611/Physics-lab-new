import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type {
  ScientificConstant,
  ScientificEquation,
} from '../../chemistry/interactionStudio/types';

interface EquationsAndConstantsPanelProps {
  equations: ScientificEquation[];
  constants: ScientificConstant[];
}

export function EquationsAndConstantsPanel({
  equations,
  constants,
}: EquationsAndConstantsPanelProps) {
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'PHYSICAL_CHEMISTRY' | 'CHEMICAL_CHEMISTRY'>('ALL');
  const [query, setQuery] = useState('');

  const filteredEquations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return equations.filter((eq) => {
      if (groupFilter !== 'ALL' && eq.group !== groupFilter) return false;
      if (!q) return true;
      return (
        eq.name.toLowerCase().includes(q) ||
        eq.subtopic.toLowerCase().includes(q) ||
        eq.description.toLowerCase().includes(q) ||
        eq.formattedExpression.toLowerCase().includes(q)
      );
    });
  }, [equations, groupFilter, query]);

  return (
    <div className="space-y-8">
      {/* Equations Registry */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-cyan-500/20 pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-medium text-cyan-50">
              Scientific Equation Registry ({filteredEquations.length} / {equations.length})
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Every equation explicitly declares LaTeX syntax, variables with SI units, applicable conditions, assumptions, and unsupported parameter boundaries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter equations…"
                className="h-9 rounded-lg border border-cyan-500/30 bg-[#0A1224] pl-8 pr-3 text-xs text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-cyan-500/30 bg-[#0A1224] p-0.5">
              {(
                [
                  { id: 'ALL', label: 'All Groups' },
                  { id: 'PHYSICAL_CHEMISTRY', label: 'Physical Chemistry' },
                  { id: 'CHEMICAL_CHEMISTRY', label: 'Chemical Chemistry' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    groupFilter === tab.id
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'text-slate-300 hover:text-cyan-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4">
          {filteredEquations.map((eq) => (
            <article
              key={eq.id}
              className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">
                    {eq.group.replace('_', ' ')} · {eq.subtopic}
                  </div>
                  <h3 className="mt-1 font-display text-xl font-medium text-cyan-50">{eq.name}</h3>
                </div>
                <span className="font-mono text-xs text-slate-400">{eq.siUnitsSummary}</span>
              </div>

              <div className="mt-3 rounded-xl border border-cyan-500/20 bg-[#040814] px-4 py-3 font-mono text-sm text-cyan-200">
                {eq.formattedExpression}
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-slate-500">
                LaTeX: {eq.latex}
              </div>

              <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-300">{eq.description}</p>

              <div className="mt-4 grid gap-4 border-t border-cyan-500/15 pt-4 md:grid-cols-3">
                <div>
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
                    Variables & Units
                  </h4>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                    {eq.variables.map((v) => (
                      <li key={v.symbol}>
                        <span className="font-mono text-cyan-200">{v.symbol}</span> [{v.unit}] — {v.name}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
                    Applicable Conditions & Assumptions
                  </h4>
                  <p className="mt-1.5 text-xs text-slate-300">{eq.applicableConditions}</p>
                  <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-xs text-slate-400">
                    {eq.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
                    Parameter Range Boundaries
                  </h4>
                  <div className="mt-1.5 space-y-1.5 text-xs">
                    {eq.supportedParameterRanges.map((r, i) => (
                      <div key={i} className="text-emerald-300/90">
                        ✓ Supported <span className="font-mono">{r.parameterSymbol}</span>: {r.range} — <span className="text-slate-400">{r.note}</span>
                      </div>
                    ))}
                    {eq.unsupportedParameterRanges.map((r, i) => (
                      <div key={i} className="text-amber-300/90">
                        △ Unsupported <span className="font-mono">{r.parameterSymbol}</span>: {r.range} — <span className="text-slate-400">{r.note}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Authoritative Scientific Constants Registry */}
      <section className="space-y-4">
        <div className="border-b border-cyan-500/20 pb-3">
          <h2 className="font-display text-2xl font-medium text-cyan-50">
            Authoritative Scientific Constants Registry ({constants.length})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Single canonical registry avoiding duplicate inconsistent copies; Avogadro constant N_A directly reuses radiationData.ts#c_na.
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-cyan-500/20 bg-[#0A1224]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-cyan-500/20 font-mono text-[11px] uppercase text-cyan-300">
                <th className="px-4 py-3">Symbol</th>
                <th className="px-4 py-3">Constant Name</th>
                <th className="px-4 py-3 text-right">Value</th>
                <th className="px-4 py-3">SI / Reference Unit</th>
                <th className="px-4 py-3">Source & Version</th>
                <th className="px-4 py-3">Applicable Conditions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/10 text-slate-200">
              {constants.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono font-semibold text-cyan-300">{c.symbol}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-100">{c.name}</div>
                    {c.reusedFromModule && (
                      <div className="font-mono text-[11px] text-emerald-300">
                        Reused: {c.reusedFromModule}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-100">
                    {c.value}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">{c.unit}</td>
                  <td className="px-4 py-3">
                    <div className="text-slate-200">{c.source}</div>
                    <div className="font-mono text-[11px] text-slate-500">{c.referenceVersionOrDate} · {c.uncertainty}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-400 max-w-xs">{c.applicableConditions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
