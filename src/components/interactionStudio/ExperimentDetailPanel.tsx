import { Activity, ArrowLeft, CheckCircle2, AlertTriangle, XCircle, Layers, History, BookOpen, Atom, FlaskConical, Play } from 'lucide-react';
import { mapP1ExperimentToP3Module } from '../../chemistry/interactionStudio/p3/modulesRegistry';
import type { P3ModuleId } from '../../chemistry/interactionStudio/p3/types';
import { mapP1ExperimentToP4Target } from '../../chemistry/interactionStudio/p4/p4ValidationSuite';
import type { P4ModuleId } from '../../chemistry/interactionStudio/p4/types';
import type { HydratedExperimentRecord, ValidationCheckStatus } from '../../chemistry/interactionStudio/types';

interface ExperimentDetailPanelProps {
  experiment: HydratedExperimentRecord;
  onBack: () => void;
  onRevalidate: (experimentId: string) => void;
  onLaunchInLab?: (experiment: HydratedExperimentRecord) => void;
  onLaunchInPhysicalLab?: (moduleId: P3ModuleId) => void;
  onLaunchInChemicalLab?: (moduleId: P4ModuleId, reactionId: string) => void;
  revalidating?: boolean;
}

function StatusLabel({ status }: { status: ValidationCheckStatus }) {
  if (status === 'PASSED') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>PASSED</span>
      </span>
    );
  }
  if (status === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>WARNING</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-rose-300">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      <span>FAILED</span>
    </span>
  );
}

export function ExperimentDetailPanel({
  experiment,
  onBack,
  onRevalidate,
  onLaunchInLab,
  onLaunchInPhysicalLab,
  onLaunchInChemicalLab,
  revalidating = false,
}: ExperimentDetailPanelProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-3 py-1.5 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400 hover:text-cyan-50 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Experiment Library</span>
        </button>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300 tabular-nums">
          <span>ID: {experiment.id}</span>
          <span className="text-slate-600">·</span>
          <span>v{experiment.version}</span>
          <span className="text-slate-600">·</span>
          <span>Accuracy: {experiment.accuracyLevel}</span>
          <span className="text-slate-600">·</span>
          <span>Pub: {experiment.publicationStatus}</span>
          <span className="text-slate-600">·</span>
          <StatusLabel status={experiment.validationStatus} />
          <button
            type="button"
            disabled={revalidating}
            onClick={() => onRevalidate(experiment.id)}
            className="rounded-lg border border-cyan-500/30 bg-[#0A1224] px-3 py-1.5 text-xs font-sans font-medium text-cyan-200 transition-colors hover:border-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {revalidating ? 'Validating…' : 'Run P1 Validation Check'}
          </button>
        </div>
      </div>

      {/* Header & Core Principle */}
      <section className="rounded-2xl border border-cyan-500/25 bg-[#0A1224] p-6">
        <div className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          {experiment.domain} · {experiment.categoryMeta?.name ?? experiment.category} · {experiment.educationLevel} · {experiment.modelType}
        </div>
        <h2 className="mt-2 font-display text-2xl font-medium text-cyan-50 sm:text-3xl">
          {experiment.title}
        </h2>
        {experiment.alternativeNames.length > 0 && (
          <p className="mt-1 text-xs text-slate-400">
            Also known as: {experiment.alternativeNames.join(' · ')}
          </p>
        )}
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {experiment.description}
        </p>

        <div className="mt-5 grid gap-4 border-t border-cyan-500/15 pt-5 md:grid-cols-2">
          <div>
            <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300">
              Scientific Principle
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              {experiment.scientificPrinciple}
            </p>
          </div>
          <div>
            <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300">
              Interaction Mechanism
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              {experiment.interactionMechanism}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t border-cyan-500/15 pt-5 md:grid-cols-2">
          <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Initial State
            </div>
            <p className="mt-1.5 text-sm text-slate-200">{experiment.initialState.summary}</p>
            <p className="mt-2 font-mono text-xs text-slate-400">
              Phases: {experiment.initialState.phasesPresent.join(', ')} · Species: {experiment.initialState.dominantSpecies.join(', ')}
            </p>
          </div>
          <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Final State
            </div>
            <p className="mt-1.5 text-sm text-slate-200">{experiment.finalState.summary}</p>
            <p className="mt-2 font-mono text-xs text-slate-400">
              Phases: {experiment.finalState.phasesPresent.join(', ')} · Species: {experiment.finalState.dominantSpecies.join(', ')}
            </p>
          </div>
        </div>
      </section>

      {/* P2 Interactive 2.5D Visualization Integration */}
      <section className="rounded-2xl border border-cyan-400/40 bg-[#070E1F] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.1em] text-cyan-300">
            <Layers className="h-4 w-4 shrink-0" />
            <span>P2 2.5D Laboratory Engine Integration · {experiment.visualizationRequirements.renderReadiness}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-slate-400">
              Timeline Ref: {experiment.visualizationRequirements.timelineConfigRef}
            </span>
            {(() => {
              const p3Mod = mapP1ExperimentToP3Module(experiment.id);
              return p3Mod && onLaunchInPhysicalLab ? (
                <button
                  type="button"
                  onClick={() => onLaunchInPhysicalLab(p3Mod)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>Simulate in Physical Lab (P3)</span>
                </button>
              ) : null;
            })()}
            {(() => {
              const p4Target = mapP1ExperimentToP4Target(experiment.id);
              return p4Target && onLaunchInChemicalLab ? (
                <button
                  type="button"
                  onClick={() => onLaunchInChemicalLab(p4Target.moduleId, p4Target.reactionId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Mở Chemical Lab (P4)</span>
                </button>
              ) : null;
            })()}
            {onLaunchInLab && (
              <button
                type="button"
                onClick={() => onLaunchInLab(experiment)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400 bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Launch in 2.5D Lab</span>
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-sm text-slate-200">
          {experiment.visualizationRequirements.placeholderNotice}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Target P2 Scene Spec: {experiment.visualizationRequirements.suggestedSceneType}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {experiment.visualizationRequirements.interactionStages.map((stage) => (
            <div key={stage.stageKey} className="rounded-xl border border-cyan-500/15 bg-[#040814] p-3">
              <div className="font-mono text-[11px] text-cyan-400 tabular-nums">
                Stage {stage.stageOrder} · {stage.title}
              </div>
              <p className="mt-1 text-xs text-slate-300">{stage.summary}</p>
              <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                Visual cue: {stage.expectedVisualCue}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Participating Entities & Reused ReactionChamber Links */}
      <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-5">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          <Atom className="h-4 w-4 shrink-0" />
          <span>Participating Chemical & Physical Entities (Zero-Duplication Links)</span>
        </div>

        {experiment.resolvedEntities.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-cyan-500/20 font-mono text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2 pr-3">Formula / Charge</th>
                  <th className="py-2 pr-3">Role · Phase</th>
                  <th className="py-2 pr-3">Resolved Source</th>
                  <th className="py-2 pr-3">Identifiers</th>
                  <th className="py-2 text-right">Molar Mass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                {experiment.resolvedEntities.map((ent) => (
                  <tr key={ent.refId}>
                    <td className="py-2.5 pr-3 font-medium">{ent.displayName}</td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">
                      {ent.formula} ({ent.formalCharge >= 0 ? `+${ent.formalCharge}` : ent.formalCharge})
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {ent.role} · ({ent.phase})
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {ent.resolvedSource} · {ent.canonicalId ?? 'unresolved'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">
                      {[
                        ent.pubchemCid ? `CID:${ent.pubchemCid}` : null,
                        ent.chebiId,
                        ent.has3DCoordinates ? '3D coords ready' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Curated / Atomic'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {ent.molecularWeightGmol !== null ? `${ent.molecularWeightGmol.toFixed(3)} g/mol` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {experiment.participatingEntities.physicalEntities.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {experiment.participatingEntities.physicalEntities.map((pe) => (
              <div key={pe.id} className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
                <div className="font-mono text-xs text-cyan-300">
                  {pe.entityKind} · {pe.name}
                </div>
                <p className="mt-1 text-xs text-slate-400">{pe.description}</p>
                <dl className="mt-3 space-y-1.5 border-t border-cyan-500/10 pt-2.5 text-xs">
                  {pe.properties.map((prop) => (
                    <div key={prop.name} className="flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-slate-300">
                        {prop.name} (<span className="font-mono text-cyan-300">{prop.symbol}</span>)
                      </dt>
                      <dd className="font-mono tabular-nums text-slate-200">
                        {String(prop.value)} {prop.unit}
                        {prop.uncertainty ? <span className="ml-1.5 text-[11px] text-slate-500">({prop.uncertainty})</span> : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}

        {experiment.participatingEntities.reactionRefs.length > 0 && (
          <div className="space-y-3 border-t border-cyan-500/15 pt-4">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-400">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Linked Reaction Records</span>
            </div>
            {experiment.participatingEntities.reactionRefs.map((rxn) => (
              <div key={rxn.id} className="rounded-xl border border-cyan-500/20 bg-[#040814] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-medium text-cyan-200">
                    {rxn.balancedEquation}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {rxn.reactionChamberReactionId ? `Reuses ReactionChamber: ${rxn.reactionChamberReactionId}` : 'P1 Supplemental Equation'} · {rxn.reversibility} · Mechanism: {rxn.mechanismStatus}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-300">{rxn.bondChangesSummary}</p>
                {rxn.catalystNote && (
                  <p className="mt-1 font-mono text-[11px] text-amber-300">Note: {rxn.catalystNote}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Equations, Constants & Conditions */}
      <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-5">
        <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
          Governing Equations, Variables & Applicability
        </h3>

        <div className="space-y-4">
          {experiment.resolvedEquations.map((eq) => (
            <div key={eq.id} className="rounded-xl border border-cyan-500/15 bg-[#040814] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-display text-lg font-medium text-cyan-50">{eq.name}</h4>
                <span className="font-mono text-[11px] text-slate-400">{eq.siUnitsSummary}</span>
              </div>
              <div className="mt-2 rounded-lg border border-cyan-500/15 bg-[#070E1F] px-3.5 py-2.5 font-mono text-sm text-cyan-200">
                {eq.formattedExpression}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">
                LaTeX: {eq.latex}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">{eq.description}</p>

              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <div className="font-mono text-[11px] uppercase text-slate-400">Variables & SI Units</div>
                  <ul className="mt-1 space-y-1 text-xs text-slate-300">
                    {eq.variables.map((v) => (
                      <li key={v.symbol}>
                        <span className="font-mono text-cyan-300">{v.symbol}</span> ({v.unit}) — {v.name}: {v.description}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase text-slate-400">Conditions & Assumptions</div>
                  <p className="mt-1 text-xs text-slate-300">{eq.applicableConditions}</p>
                  <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-xs text-slate-400">
                    {eq.assumptions.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>

        {experiment.resolvedConstants.length > 0 && (
          <div className="border-t border-cyan-500/15 pt-4">
            <h4 className="font-mono text-xs uppercase tracking-wider text-slate-400">
              Referenced Scientific Constants
            </h4>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {experiment.resolvedConstants.map((c) => (
                <div key={c.id} className="flex items-baseline justify-between gap-2 rounded-lg border border-cyan-500/15 bg-[#040814] px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono text-cyan-300">{c.symbol}</span> · {c.name}
                    <div className="text-[11px] text-slate-500">{c.source}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums text-slate-200">
                    {c.value} {c.unit}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Observables, Conditions, Missing Data & Validation Audit */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-4">
          <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
            Conditions, Parameters & Observables
          </h3>
          <div className="space-y-2 text-xs">
            {experiment.experimentConditions.map((cond) => (
              <div key={cond.id} className="flex justify-between gap-3 border-b border-cyan-500/10 pb-1.5">
                <span className="text-slate-300">{cond.parameter} ({cond.phaseContext})</span>
                <span className="font-mono tabular-nums text-cyan-200">{cond.value} {cond.unit}</span>
              </div>
            ))}
          </div>
          <div className="space-y-2 pt-2">
            {experiment.parameters.map((p) => (
              <div key={p.id} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs">
                <div className="flex justify-between font-mono">
                  <span className="text-cyan-300">{p.symbol} · {p.name}</span>
                  <span className="tabular-nums text-slate-200">
                    {p.defaultValue !== null ? `${p.defaultValue} ${p.unit}` : `UNPARAMETERIZED (${p.unit})`}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">{p.description}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2 pt-2">
            {experiment.observablePhenomena.map((obs) => (
              <div key={obs.id} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs">
                <div className="font-medium text-cyan-100">{obs.category} · {obs.name}</div>
                <p className="mt-1 text-slate-300">{obs.description}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-400">
                  Signature: {obs.measurableSignature}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 space-y-4">
          <h3 className="font-mono text-xs uppercase tracking-[0.1em] text-cyan-400">
            Validation Audit, Limitations & Version History
          </h3>

          {experiment.latestValidation && (
            <div className="space-y-2">
              {experiment.latestValidation.checks.map((chk) => (
                <div key={chk.checkId} className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{chk.label}</span>
                    <StatusLabel status={chk.status} />
                  </div>
                  <p className="mt-1 text-slate-400">{chk.message}</p>
                </div>
              ))}
            </div>
          )}

          {experiment.missingDataItems.length > 0 && (
            <div className="rounded-xl border border-amber-400/30 bg-[#040814] p-3.5 text-xs">
              <div className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
                Explicit Missing / Unverified Data ({experiment.missingDataItems.length})
              </div>
              <ul className="mt-1.5 list-disc pl-4 space-y-1 text-slate-300">
                {experiment.missingDataItems.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl border border-cyan-500/15 bg-[#040814] p-3.5 text-xs">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Model Limitations
            </div>
            <ul className="mt-1.5 list-disc pl-4 space-y-1 text-slate-300">
              {experiment.modelLimitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 border-t border-cyan-500/15 pt-3 text-xs">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Provenance References</span>
            </div>
            {experiment.resolvedReferences.map((r) => (
              <div key={r.id} className="text-slate-300">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-300 hover:underline"
                >
                  {r.title} ↗
                </a>
                <span className="ml-2 font-mono text-[11px] text-slate-500">
                  {r.datasetVersion} · {r.license}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-cyan-500/15 pt-3 text-xs">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              <History className="h-3.5 w-3.5" />
              <span>Version History</span>
            </div>
            {experiment.changeHistory.map((ver) => (
              <div key={`${ver.version}-${ver.timestamp}`} className="rounded-lg border border-cyan-500/10 bg-[#040814] px-3 py-2">
                <div className="flex justify-between font-mono text-[11px] text-cyan-300">
                  <span>v{ver.version} · {ver.publicationStatus}</span>
                  <span className="text-slate-500">{ver.timestamp.slice(0, 10)}</span>
                </div>
                <p className="mt-1 text-slate-300">{ver.changeSummary}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
