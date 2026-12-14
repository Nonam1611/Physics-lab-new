import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  GitBranch,
  Layers,
  Plus,
  Sigma,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CURATED_REACTIONS,
  QUARK_SCIENTIFIC_REFERENCES,
  R04_PARTICLE_HIERARCHY,
  REACTION_PARTICLE_POOL,
  SCIENTIFIC_EQUATIONS_LIBRARY,
} from '../data/quarkData';
import {
  checkReactionConservation,
  computeRelativisticKinematics,
  formatThirdsValue,
} from '../engine/qcdPhysics';
import type {
  InteractionForceChannel,
  QuarkVisualizationMode,
  ReactionParticipant,
} from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';
import { QuarkViewport, type QuarkViewportElementInfo } from './QuarkViewport';

interface InteractionsAnalysisViewProps {
  section: 'interactions' | 'bridge' | 'equations';
  projectionMode: '3d' | '2d';
  onChangeProjectionMode: (m: '3d' | '2d') => void;
  vizMode: QuarkVisualizationMode;
  onChangeVizMode: (m: QuarkVisualizationMode) => void;
  lang: 'vi' | 'en';
}

export function InteractionsAnalysisView({
  section,
  projectionMode,
  onChangeProjectionMode,
  vizMode,
  onChangeVizMode,
  lang,
}: InteractionsAnalysisViewProps) {
  const isEn = lang === 'en';
  const poolList = useMemo(() => Object.values(REACTION_PARTICLE_POOL), []);

  // QP-06 State: Curated + Custom Reaction Checker
  const [selectedRxnId, setSelectedRxnId] = useState<string>(CURATED_REACTIONS[0].id);
  const [reactants, setReactants] = useState<ReactionParticipant[]>(CURATED_REACTIONS[0].reactants);
  const [products, setProducts] = useState<ReactionParticipant[]>(CURATED_REACTIONS[0].products);
  const [channel, setChannel] = useState<InteractionForceChannel>(CURATED_REACTIONS[0].channel);
  const [flavorChanging, setFlavorChanging] = useState<boolean>(CURATED_REACTIONS[0].flavorChanging);
  const [addTarget, setAddTarget] = useState<'reactant' | 'product'>('product');
  const [particleToAdd, setParticleToAdd] = useState<string>('gamma');

  // Mini QuarkViewport state for weak beta / gluon exchange
  const [weakTimeline, setWeakTimeline] = useState(0.75);
  const [weakPlaying, setWeakPlaying] = useState(false);
  const [weakScenario, setWeakScenario] = useState<'weak_beta_quark' | 'gluon_exchange'>(
    'weak_beta_quark'
  );
  const [showAnnot, setShowAnnot] = useState(true);
  const [selEl, setSelEl] = useState<QuarkViewportElementInfo | null>(null);

  useEffect(() => {
    if (!weakPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
      lastTs = now;
      setWeakTimeline((prev) => {
        const next = prev + dt * 0.28;
        if (next >= 1) {
          setWeakPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [weakPlaying]);

  // QP-08 Relativistic Calculator & Equation Filter
  const [calcMassMeV, setCalcMassMeV] = useState<number>(938.272);
  const [calcMomentumMeV, setCalcMomentumMeV] = useState<number>(1200);
  const [eqCategory, setEqCategory] = useState<
    'all' | 'composition' | 'relativity' | 'qcd' | 'conservation'
  >('all');

  const selectedCurated = useMemo(
    () => CURATED_REACTIONS.find((r) => r.id === selectedRxnId) ?? null,
    [selectedRxnId]
  );

  const loadCuratedReaction = (id: string) => {
    const found = CURATED_REACTIONS.find((r) => r.id === id);
    if (!found) return;
    setSelectedRxnId(found.id);
    setReactants([...found.reactants]);
    setProducts([...found.products]);
    setChannel(found.channel);
    setFlavorChanging(found.flavorChanging);
    if (found.channel === 'strong') {
      setWeakScenario('gluon_exchange');
    } else if (found.id === 'rxn_beta_minus' || found.id === 'rxn_weak_vertex') {
      setWeakScenario('weak_beta_quark');
    }
  };

  const addParticipant = () => {
    const p = REACTION_PARTICLE_POOL[particleToAdd];
    if (!p) return;
    setSelectedRxnId('custom');
    if (addTarget === 'reactant') {
      setReactants((prev) => [...prev.slice(0, 4), p]);
    } else {
      setProducts((prev) => [...prev.slice(0, 4), p]);
    }
  };

  const conservation = useMemo(
    () => checkReactionConservation(reactants, products, channel, flavorChanging),
    [reactants, products, channel, flavorChanging]
  );

  const relResult = useMemo(
    () => computeRelativisticKinematics(calcMassMeV, calcMomentumMeV),
    [calcMassMeV, calcMomentumMeV]
  );

  const filteredEquations = useMemo(
    () =>
      eqCategory === 'all'
        ? SCIENTIFIC_EQUATIONS_LIBRARY
        : SCIENTIFIC_EQUATIONS_LIBRARY.filter((eq) => eq.category === eqCategory),
    [eqCategory]
  );

  const refMap = useMemo(
    () => Object.fromEntries(QUARK_SCIENTIFIC_REFERENCES.map((r) => [r.id, r])),
    []
  );

  if (section === 'interactions') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-cyan-100">
                {isEn
                  ? 'QP-06 · Quark-Level Interactions, Vertices & Conservation Checker'
                  : 'QP-06 · Tương tác Mức Quark, Đỉnh Cơ bản & Kiểm tra Bảo toàn'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {isEn
                  ? 'Distinguish fundamental QCD/QED/Weak vertices from composite hadron reactions and test Q, B, L, color & flavor rules.'
                  : 'Phân biệt đỉnh tương tác cơ bản (Mạnh, Điện từ, Yếu) với phản ứng hadron tổ hợp; kiểm chứng định luật bảo toàn Q, B, L, màu và vị.'}
              </p>
            </div>
            <QuarkStatusBadge status={conservation.status} />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {CURATED_REACTIONS.map((rxn) => (
              <button
                key={rxn.id}
                type="button"
                onClick={() => loadCuratedReaction(rxn.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                  selectedRxnId === rxn.id
                    ? rxn.id === 'rxn_invalid_baryon'
                      ? 'border-rose-400 bg-rose-500/15 text-rose-200 font-semibold'
                      : 'border-cyan-400 bg-cyan-500/15 text-cyan-100 font-semibold'
                    : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                {isEn ? rxn.title.en : rxn.title.vi}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Conservation Checker */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 xl:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-cyan-300" />
                <h3 className="text-sm font-semibold text-cyan-100">
                  {isEn ? 'Interactive Reaction Equation Builder' : 'Bộ dựng & Kiểm tra Phương trình Phản ứng'}
                </h3>
              </div>

              {selectedCurated && (
                <span className="rounded border border-cyan-500/25 bg-[#040814] px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  {selectedCurated.level}
                </span>
              )}
            </div>

            {/* Force Channel & Flavor Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5">
              <div className="flex items-center gap-1.5">
                {(['strong', 'electromagnetic', 'weak'] as InteractionForceChannel[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setSelectedRxnId('custom');
                      setChannel(ch);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs capitalize transition-colors ${
                      channel === ch
                        ? 'bg-cyan-400 text-[#040814] font-semibold'
                        : 'text-slate-300 hover:text-cyan-200'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flavorChanging}
                  onChange={(e) => {
                    setSelectedRxnId('custom');
                    setFlavorChanging(e.target.checked);
                  }}
                  className="accent-violet-400"
                />
                <span>{isEn ? 'Quark flavor changed?' : 'Có đổi vị quark?'}</span>
              </label>
            </div>

            {/* Equation Reactants -> Products */}
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {reactants.map((p, idx) => (
                    <button
                      key={`r_${idx}_${p.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedRxnId('custom');
                        setReactants((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      title={isEn ? 'Click to remove' : 'Nhấn để xóa'}
                      className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-[#0A1224] px-2 py-1 font-mono text-xs text-cyan-100 hover:border-rose-400"
                    >
                      <span>{p.symbol}</span>
                      <Trash2 className="h-3 w-3 text-slate-400" />
                    </button>
                  ))}
                </div>

                <ArrowRight className="h-4 w-4 text-amber-300 shrink-0" />

                <div className="flex flex-wrap items-center gap-1.5">
                  {products.map((p, idx) => (
                    <button
                      key={`p_${idx}_${p.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedRxnId('custom');
                        setProducts((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      title={isEn ? 'Click to remove' : 'Nhấn để xóa'}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-[#0A1224] px-2 py-1 font-mono text-xs text-amber-100 hover:border-rose-400"
                    >
                      <span>{p.symbol}</span>
                      <Trash2 className="h-3 w-3 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Add Participant Row */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cyan-500/15 pt-2.5">
                <select
                  aria-label="Target side"
                  value={addTarget}
                  onChange={(e) => setAddTarget(e.target.value as 'reactant' | 'product')}
                  className="rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 text-xs text-slate-200"
                >
                  <option value="reactant">{isEn ? '+ Reactant' : '+ Vế đầu'}</option>
                  <option value="product">{isEn ? '+ Product' : '+ Vế cuối'}</option>
                </select>

                <select
                  aria-label="Particle to add"
                  value={particleToAdd}
                  onChange={(e) => setParticleToAdd(e.target.value)}
                  className="rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 font-mono text-xs text-cyan-100"
                >
                  {poolList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.symbol} ({isEn ? p.name.en : p.name.vi})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={addParticipant}
                  className="inline-flex items-center gap-1 rounded bg-cyan-400 px-2.5 py-1 text-xs font-semibold text-[#040814] hover:bg-cyan-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Add' : 'Thêm'}</span>
                </button>
              </div>
            </div>

            {/* Conservation Matrix */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 font-mono text-[11px]">
              {[
                {
                  label: 'ΔQ',
                  ok: conservation.conservesCharge,
                  val: formatThirdsValue(conservation.deltaChargeThirds, 'e'),
                },
                {
                  label: 'ΔB',
                  ok: conservation.conservesBaryon,
                  val: formatThirdsValue(conservation.deltaBaryonThirds, ''),
                },
                {
                  label: 'ΔL',
                  ok: conservation.conservesLepton,
                  val: `${conservation.deltaLepton}`,
                },
                {
                  label: isEn ? 'Color' : 'Màu',
                  ok: conservation.colorConsistent,
                  val: conservation.colorConsistent ? 'OK' : 'FAIL',
                },
                {
                  label: isEn ? 'Flavor' : 'Vị',
                  ok: conservation.flavorChangePermitted,
                  val: conservation.flavorChanged ? (channel === 'weak' ? 'Weak ΔF' : 'Forbidden') : 'Conserved',
                },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className={`rounded-lg border p-2 ${
                    cell.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <div className="text-[10px] opacity-80">{cell.label}</div>
                  <div className="font-semibold">{cell.val}</div>
                </div>
              ))}
            </div>

            <div
              className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                conservation.overallAllowed
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {conservation.overallAllowed ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div>
                <div className="font-semibold">
                  {isEn ? conservation.diagnostic.en : conservation.diagnostic.vi}
                </div>
                {selectedCurated && (
                  <p className="mt-1 text-slate-300 leading-relaxed">
                    {isEn ? selectedCurated.explanation.en : selectedCurated.explanation.vi}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right 6 cols: Interactive Vertex Viewport (Weak Beta / Gluon Exchange) */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 px-3 py-2">
              <span className="text-xs font-semibold text-cyan-100">
                {isEn ? 'Vertex & Exchange Visualizer' : 'Trực quan hóa Đỉnh & Trao đổi hạt'}
              </span>
              <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setWeakScenario('weak_beta_quark');
                    setWeakTimeline(0.75);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs ${
                    weakScenario === 'weak_beta_quark'
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'text-slate-300'
                  }`}
                >
                  {isEn ? 'Weak β⁻ (d → u W⁻)' : 'Phân rã β⁻ yếu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWeakScenario('gluon_exchange');
                    setWeakTimeline(0.75);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs ${
                    weakScenario === 'gluon_exchange'
                      ? 'bg-cyan-400 text-[#040814] font-semibold'
                      : 'text-slate-300'
                  }`}
                >
                  {isEn ? 'Strong 3-Gluon' : 'Trao đổi 3-Gluon'}
                </button>
              </div>
            </div>

            <QuarkViewport
              scenarioId={weakScenario}
              projectionMode={projectionMode}
              onChangeProjectionMode={onChangeProjectionMode}
              vizMode={vizMode}
              onChangeVizMode={onChangeVizMode}
              timelineProgress={weakTimeline}
              onChangeTimeline={(v) => {
                setWeakPlaying(false);
                setWeakTimeline(v);
              }}
              isPlaying={weakPlaying}
              onTogglePlay={() => {
                if (!weakPlaying && weakTimeline >= 0.99) setWeakTimeline(0);
                setWeakPlaying((p) => !p);
              }}
              onResetTimeline={() => {
                setWeakPlaying(false);
                setWeakTimeline(0.2);
              }}
              showAnnotations={showAnnot}
              onToggleAnnotations={() => setShowAnnot((v) => !v)}
              selectedElement={selEl}
              onSelectElement={setSelEl}
              lang={lang}
            />
          </div>
        </div>
      </div>
    );
  }

  if (section === 'bridge') {
    return (
      <div className="space-y-4">
        {/* Header */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-cyan-100">
                {isEn
                  ? 'QP-07 · R04 Radiation Integration Bridge: Particle Hierarchy & Mass Origin'
                  : 'QP-07 · Cầu nối Tích hợp R04: Phả hệ Hạt & Nguồn gốc Khối lượng'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {isEn
                  ? 'Connecting elementary quarks/leptons/photons, composite nucleons (p, n), and compound α nuclei back to R04 Radiation Interaction.'
                  : 'Liên kết trực tiếp từ quark/lepton/photon cơ bản sang nucleon tổ hợp (p, n) và hạt nhân α trong phân hệ Tương tác Bức xạ R04.'}
              </p>
            </div>
            <QuarkStatusBadge status="REFERENCE" />
          </div>
        </div>

        {/* Mass-Energy Origin Visual Comparison (~1% Higgs vs ~99% QCD) */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-cyan-100">
              {isEn
                ? 'Where Does Proton & Neutron Mass Come From? (E = mc² Breakdown)'
                : 'Khối lượng Proton & Neutron đến từ đâu? (Phân tách E = mc²)'}
            </h3>
          </div>

          <div className="h-7 w-full overflow-hidden rounded-lg border border-cyan-500/25 bg-[#040814] flex text-[11px] font-mono">
            <div
              className="flex items-center justify-center bg-amber-400 text-[#040814] font-bold"
              style={{ width: '4%' }}
              title="Higgs current valence masses ~1%"
            >
              ~1%
            </div>
            <div className="flex flex-1 items-center justify-center bg-gradient-to-r from-cyan-500/35 to-violet-500/35 text-cyan-100 font-semibold">
              {isEn
                ? '~99% QCD Confined Gluon Field & Relativistic Quark Energy (E_QCD / c² ≈ 929 MeV)'
                : '~99% Năng lượng Trường Gluon & Động năng Quark giam cầm QCD (≈ 929 MeV)'}
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {isEn
              ? 'Summing the current masses of two up quarks (2×2.16 MeV) and one down quark (4.67 MeV) gives only ~9.0 MeV (~1% of m_p = 938.272 MeV). Nearly 99% of ordinary nuclear mass is binding & kinetic energy of confined QCD fields, while the residual strong nuclear force (meson exchange) binds nucleons inside R04 targets and α particles.'
              : 'Tổng khối lượng hiện hành của (2u + d) chỉ đạt ~9.0 MeV (~1% khối lượng proton 938.272 MeV). Gần 99% khối lượng vật chất hạt nhân đến từ năng lượng giam cầm của trường gluon và quark tương đối tính; còn lực hạt nhân mạnh tàn dư (trao đổi meson π) giữ proton và neutron liên kết thành hạt nhân.'}
          </p>
        </div>

        {/* 3-Tier Particle Hierarchy Cards with Jump Links to R04 */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {R04_PARTICLE_HIERARCHY.map((item) => {
            const tierColor =
              item.tier === 'elementary'
                ? 'text-cyan-300 border-cyan-500/30'
                : item.tier === 'composite_hadron'
                  ? 'text-amber-300 border-amber-500/30'
                  : 'text-emerald-300 border-emerald-500/30';
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224]/90 p-4 space-y-2.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded border bg-[#040814] px-2 py-0.5 font-mono text-[10px] uppercase ${tierColor}`}
                      >
                        {item.tier.replace('_', ' ')}
                      </span>
                      <h4 className="mt-1.5 text-sm font-semibold text-slate-100">
                        {item.symbol} · {isEn ? item.name.en : item.name.vi}
                      </h4>
                    </div>
                    <QuarkStatusBadge status={item.status} />
                  </div>

                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    {isEn ? item.constituentsSummary.en : item.constituentsSummary.vi}
                  </p>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg border border-cyan-500/15 bg-[#040814] p-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[10px] text-slate-400">mc²</div>
                      <div className="text-cyan-200">{item.massEnergyMeV.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Q</div>
                      <div className="text-slate-100">{item.chargeE}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Jᴾ</div>
                      <div className="text-slate-100">{item.spin}</div>
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">
                    {isEn ? item.massOriginNote.en : item.massOriginNote.vi}
                  </p>
                  <p className="mt-1 text-[11px] text-cyan-200/90 leading-relaxed">
                    {isEn ? item.strongForceContext.en : item.strongForceContext.vi}
                  </p>
                </div>

                {item.r04RadiationId && (
                  <a
                    href={`#/chemistry/radiation?particle=${item.r04RadiationId}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400 hover:text-[#040814] transition-colors"
                  >
                    <span>
                      {isEn ? 'Simulate in R04 Radiation Lab' : 'Mở mô phỏng trong R04'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // QP-08: Relativistic Calculator + Scientific Equations Library
  return (
    <div className="space-y-4">
      {/* Relativistic Calculator */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-cyan-300" />
            <h2 className="text-base font-semibold text-cyan-100">
              {isEn
                ? 'QP-08 · Relativistic Kinematics Calculator & Scientific Equations Library'
                : 'QP-08 · Máy tính Động học Tương đối tính & Thư viện Phương trình Khoa học'}
            </h2>
          </div>
          <QuarkStatusBadge status="COMPUTED" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 lg:col-span-5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Proton (938.27)', m: 938.272 },
                { label: 'Pion± (139.57)', m: 139.57 },
                { label: 'Electron (0.511)', m: 0.511 },
                { label: 'Photon (0)', m: 0 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCalcMassMeV(preset.m)}
                  className="rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 font-mono text-[11px] text-cyan-200 hover:border-cyan-400"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-slate-400">{isEn ? 'Rest Mass m (MeV/c²)' : 'Khối lượng nghỉ (MeV/c²)'}</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={calcMassMeV}
                  onChange={(e) => setCalcMassMeV(Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2.5 py-1.5 font-mono text-xs text-cyan-100"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-400">{isEn ? 'Momentum p (MeV/c)' : 'Xung lượng p (MeV/c)'}</span>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={calcMomentumMeV}
                  onChange={(e) => setCalcMomentumMeV(Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2.5 py-1.5 font-mono text-xs text-cyan-100"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:col-span-7 font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="text-[10px] text-slate-400">E = √((pc)² + (mc²)²)</div>
              <div className="mt-1 text-sm font-bold text-cyan-200">
                {relResult.energyMeV.toFixed(3)} MeV
              </div>
              <div className="text-[10px] text-slate-400">{relResult.energyJoules.toExponential(3)} J</div>
            </div>
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="text-[10px] text-slate-400">{isEn ? 'Kinetic Energy T' : 'Động năng T'}</div>
              <div className="mt-1 text-sm font-bold text-amber-300">
                {relResult.kineticEnergyMeV.toFixed(3)} MeV
              </div>
              <div className="text-[10px] text-slate-400">E − mc²</div>
            </div>
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="text-[10px] text-slate-400">Lorentz γ / β</div>
              <div className="mt-1 text-sm font-bold text-emerald-300">
                γ = {Number.isFinite(relResult.gamma) ? relResult.gamma.toFixed(3) : '∞'}
              </div>
              <div className="text-[10px] text-slate-400">β = v/c = {relResult.beta.toFixed(5)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Equations Library */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sigma className="h-4 w-4 text-violet-300" />
            <h3 className="text-sm font-semibold text-cyan-100">
              {isEn ? 'Verified Equations & Dimensional Units' : 'Thư viện Phương trình & Hệ đơn vị Chuẩn'}
            </h3>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
            {(['all', 'composition', 'relativity', 'qcd', 'conservation'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setEqCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-xs capitalize ${
                  eqCategory === cat
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredEquations.map((eq) => (
            <div
              key={eq.id}
              className="rounded-xl border border-cyan-500/20 bg-[#040814]/90 p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-xs font-semibold text-cyan-100">
                  {isEn ? eq.title.en : eq.title.vi}
                </h4>
                <QuarkStatusBadge status={eq.status} />
              </div>

              <div className="rounded-lg border border-violet-400/25 bg-[#0A1224] px-3 py-2 font-mono text-xs text-violet-200 overflow-x-auto">
                {eq.formula}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {isEn ? eq.explanation.en : eq.explanation.vi}
              </p>

              <div className="space-y-1 pt-1">
                {eq.variables.map((v) => (
                  <div key={v.symbol} className="text-[11px] text-slate-400">
                    <span className="font-mono text-cyan-300">{v.symbol}</span> —{' '}
                    {isEn ? v.name.en : v.name.vi}{' '}
                    <span className="font-mono text-amber-300">[{v.unit}]</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {eq.referenceIds.map((rid) => {
                  const ref = refMap[rid];
                  if (!ref) return null;
                  return (
                    <span
                      key={rid}
                      className="rounded border border-cyan-500/20 bg-[#0A1224] px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
                    >
                      {ref.code}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
