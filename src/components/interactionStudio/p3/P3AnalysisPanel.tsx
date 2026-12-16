import { BookOpen, AlertTriangle, CheckCircle2, Info, Sigma } from 'lucide-react';
import { SCIENTIFIC_REFERENCES_BY_ID } from '../../../chemistry/interactionStudio/referencesRegistry';
import type { P3ModuleMetadata, P3SimulationResult } from '../../../chemistry/interactionStudio/p3/types';
import { PrecisionSvgChart } from './PrecisionSvgChart';

interface P3AnalysisPanelProps {
  moduleMeta: P3ModuleMetadata;
  simulation: P3SimulationResult;
  executionMode: 'worker' | 'cache' | 'sync_fallback';
}

export function P3AnalysisPanel({
  moduleMeta,
  simulation,
  executionMode,
}: P3AnalysisPanelProps) {
  const { contract, flags, equationText, computeDurationMs } = simulation;

  return (
    <aside className="flex h-full flex-col gap-3 overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
      {/* Header & Model Provenance */}
      <div className="border-b border-cyan-500/20 pb-2.5">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
          <span className="uppercase tracking-wider text-cyan-300">
            Quantitative Analysis · {contract.modelType}
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              contract.validationStatus === 'PASSED' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {contract.validationStatus === 'PASSED' ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <AlertTriangle className="h-3 w-3" />
            )}
            <span>
              {contract.accuracyLevel} · {contract.validationStatus}
            </span>
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
          <span>Method: {moduleMeta.priorityTier}</span>
          <span>
            {executionMode} · {computeDurationMs.toFixed(1)} ms
          </span>
        </div>
      </div>

      {/* Validation Warnings / Flags */}
      {flags.length > 0 && (
        <div className="space-y-1.5">
          {flags.map((f, idx) => (
            <div
              key={idx}
              className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                f.level === 'blocked'
                  ? 'border-rose-400/50 bg-[#1B0912] text-rose-200'
                  : 'border-amber-400/45 bg-[#191206] text-amber-200'
              }`}
            >
              {f.message}
            </div>
          ))}
        </div>
      )}

      {/* Governing Equation Readout */}
      <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-cyan-400">
          <Sigma className="h-3 w-3" />
          <span>Active Evaluation Readout</span>
        </div>
        <div className="mt-1 font-mono text-[11px] leading-snug text-cyan-100 tabular-nums">
          {equationText}
        </div>
      </div>

      {/* Scalar Output Variables */}
      <div className="space-y-1.5">
        <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
          Simulation Outputs ({contract.units})
        </div>
        <div className="space-y-1.5">
          {contract.outputData.map((out) => (
            <div
              key={out.key}
              className="rounded-lg border border-cyan-500/15 bg-[#040814] px-2.5 py-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[11px] text-cyan-300">
                  {out.symbol} · <span className="font-sans text-slate-300">{out.name}</span>
                </span>
                <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-cyan-50">
                  {String(out.value)} <span className="text-[10px] text-slate-400">{out.unit}</span>
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <span>{out.basisNote}</span>
                <span className="shrink-0 font-mono text-slate-500">
                  {out.isCalculated ? 'COMPUTED' : 'CONCEPTUAL/REF'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quantitative Charts */}
      <div className="space-y-2.5">
        <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
          Quantitative Curves &amp; Distributions
        </div>
        {contract.analysisData.length === 0 ? (
          <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-[11px] text-slate-400">
            Active model option ({contract.modelType}) displays qualitative geometry without fabricated curves.
          </div>
        ) : (
          contract.analysisData.map((chart) => (
            <PrecisionSvgChart key={chart.id} chart={chart} />
          ))
        )}
      </div>

      {/* Boundary Conditions & Known Limitations */}
      <div className="space-y-2 rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px]">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
          <Info className="h-3 w-3 text-cyan-400" />
          <span>Model Scope, Conditions &amp; Limits</span>
        </div>
        <div className="text-slate-300">
          <span className="font-mono text-slate-400">Method:</span> {contract.simulationMethod}
        </div>
        <div className="text-slate-300">
          <span className="font-mono text-slate-400">Boundary:</span> {contract.boundaryConditions}
        </div>
        <ul className="list-disc space-y-1 pl-4 text-amber-200/90">
          {contract.knownLimitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </div>

      {/* Provenance Citations (Reused from P1 Registry) */}
      <div className="space-y-1 border-t border-cyan-500/15 pt-2 text-[10px]">
        <div className="flex items-center gap-1.5 font-mono uppercase text-slate-400">
          <BookOpen className="h-3 w-3" />
          <span>P1 Scientific References</span>
        </div>
        {contract.scientificReferences.map((rid) => {
          const ref = SCIENTIFIC_REFERENCES_BY_ID.get(rid);
          if (!ref) return null;
          return (
            <div key={rid} className="truncate text-slate-400">
              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-300 hover:underline"
              >
                {ref.title} ↗
              </a>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
