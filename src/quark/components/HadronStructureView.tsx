import { useEffect, useMemo, useState } from 'react';
import { Atom, CheckCircle2, Info, Sparkles, XCircle } from 'lucide-react';
import {
  COLOR_CHARGE_META,
  CURATED_HADRONS,
  QUARKS_DATABASE,
  QUARK_BY_ID,
} from '../data/quarkData';
import { evaluateCustomHadron } from '../engine/qcdPhysics';
import type {
  ColorChargeId,
  HadronFamily,
  HadronQuarkSlot,
  HadronSpec,
  QuarkFlavorId,
  QuarkVisualizationMode,
} from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';
import { QuarkViewport, type QuarkViewportElementInfo } from './QuarkViewport';

interface HadronStructureViewProps {
  projectionMode: '3d' | '2d';
  onChangeProjectionMode: (m: '3d' | '2d') => void;
  vizMode: QuarkVisualizationMode;
  onChangeVizMode: (m: QuarkVisualizationMode) => void;
  lang: 'vi' | 'en';
}

const BARYON_COLORS: ColorChargeId[] = ['r', 'g', 'b'];
const MESON_QUARK_COLORS: ColorChargeId[] = ['r', 'g', 'b'];
const MESON_ANTI_COLORS: ColorChargeId[] = ['anti_r', 'anti_g', 'anti_b'];

export function HadronStructureView({
  projectionMode,
  onChangeProjectionMode,
  vizMode,
  onChangeVizMode,
  lang,
}: HadronStructureViewProps) {
  const isEn = lang === 'en';

  const [selectedPresetId, setSelectedPresetId] = useState<string>('proton');
  const [builderMode, setBuilderMode] = useState<'preset' | 'custom'>('preset');
  const [family, setFamily] = useState<HadronFamily>('baryon');
  const [slots, setSlots] = useState<HadronQuarkSlot[]>(CURATED_HADRONS[0].slots);

  // Viewport playback local to Hadron Structure Studio
  const [timelineProgress, setTimelineProgress] = useState(0.75);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [selectedElement, setSelectedElement] = useState<QuarkViewportElementInfo | null>(null);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
      lastTs = now;
      setTimelineProgress((prev) => {
        const next = prev + dt * 0.25;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const selectPreset = (hadron: HadronSpec) => {
    setSelectedPresetId(hadron.id);
    setBuilderMode('preset');
    setFamily(hadron.family);
    setSlots(hadron.slots.map((s) => ({ ...s })));
    setSelectedElement(null);
  };

  const switchFamily = (nextFam: HadronFamily) => {
    setBuilderMode('custom');
    setFamily(nextFam);
    setSelectedElement(null);
    if (nextFam === 'baryon') {
      setSlots([
        { flavor: 'u', isAnti: false, color: 'r' },
        { flavor: 'u', isAnti: false, color: 'g' },
        { flavor: 'd', isAnti: false, color: 'b' },
      ]);
    } else {
      setSlots([
        { flavor: 'u', isAnti: false, color: 'r' },
        { flavor: 'd', isAnti: true, color: 'anti_r' },
      ]);
    }
  };

  const updateSlot = (idx: number, patch: Partial<HadronQuarkSlot>) => {
    setBuilderMode('custom');
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const autoBalanceColors = () => {
    setBuilderMode('custom');
    setSlots((prev) => {
      if (family === 'baryon') {
        const order: ColorChargeId[] = ['r', 'g', 'b'];
        return prev.slice(0, 3).map((s, i) => ({
          ...s,
          isAnti: false,
          color: order[i % 3],
        }));
      }
      const c = prev[0]?.color && !COLOR_CHARGE_META[prev[0].color].isAnti ? prev[0].color : 'r';
      const antiMap: Record<'r' | 'g' | 'b', ColorChargeId> = {
        r: 'anti_r',
        g: 'anti_g',
        b: 'anti_b',
      };
      return [
        { ...prev[0], isAnti: false, color: c },
        { ...prev[1], isAnti: true, color: antiMap[c as 'r' | 'g' | 'b'] },
      ];
    });
  };

  const evaluation = useMemo(() => evaluateCustomHadron(family, slots), [family, slots]);
  const matchedPreset = useMemo(() => {
    const id = builderMode === 'preset' ? selectedPresetId : evaluation.matchedKnownHadronId;
    return id ? CURATED_HADRONS.find((h) => h.id === id) ?? null : null;
  }, [builderMode, selectedPresetId, evaluation.matchedKnownHadronId]);

  const higgsMassPercent = matchedPreset
    ? (evaluation.currentMassSumMeV / matchedPreset.referenceMassMeV) * 100
    : (evaluation.currentMassSumMeV / Math.max(1, evaluation.constituentMassSumMeV)) * 100;

  return (
    <div className="space-y-4">
      {/* Curated Hadron Selector Strip */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-cyan-100">
              {isEn
                ? 'QP-02 · Hadron Structure Studio & Quark-Color Builder'
                : 'QP-02 · Xưởng Cấu trúc Hadron & Trình ghép Quark–Màu'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEn
                ? 'Inspect curated Baryons (qqq) & Mesons (qq̄) or assemble custom quark flavor + color combinations.'
                : 'Khảo sát Baryon (qqq) & Meson (qq̄) chuẩn hoặc tự ghép tổ hợp vị quark và điện tích màu SU(3)_c.'}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
            <button
              type="button"
              onClick={() => switchFamily('baryon')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                family === 'baryon'
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              {isEn ? 'Baryon (qqq)' : 'Baryon (3 quark)'}
            </button>
            <button
              type="button"
              onClick={() => switchFamily('meson')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                family === 'meson'
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-200'
              }`}
            >
              {isEn ? 'Meson (qq̄)' : 'Meson (q–q̄)'}
            </button>
          </div>
        </div>

        {/* Preset Buttons */}
        <div className="mt-3 flex flex-wrap gap-2">
          {CURATED_HADRONS.map((h) => {
            const active = builderMode === 'preset' && selectedPresetId === h.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => selectPreset(h)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100 font-semibold'
                    : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                <span className="font-mono font-bold text-cyan-300">{h.symbol}</span>
                <span className="text-slate-400 font-mono text-[11px]">({h.valenceFormula})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 7 cols: Live 3D/2D Viewport + Element Inspector */}
        <div className="space-y-3 xl:col-span-7">
          <QuarkViewport
            scenarioId={family === 'meson' ? 'meson_pion' : 'proton_qcd'}
            hadronFamily={family}
            slots={slots}
            projectionMode={projectionMode}
            onChangeProjectionMode={onChangeProjectionMode}
            vizMode={vizMode}
            onChangeVizMode={onChangeVizMode}
            timelineProgress={timelineProgress}
            onChangeTimeline={(v) => {
              setIsPlaying(false);
              setTimelineProgress(v);
            }}
            isPlaying={isPlaying}
            onTogglePlay={() => {
              if (!isPlaying && timelineProgress >= 0.99) setTimelineProgress(0);
              setIsPlaying((p) => !p);
            }}
            onResetTimeline={() => {
              setIsPlaying(false);
              setTimelineProgress(0.25);
            }}
            showAnnotations={showAnnotations}
            onToggleAnnotations={() => setShowAnnotations((v) => !v)}
            selectedElement={selectedElement}
            onSelectElement={setSelectedElement}
            lang={lang}
          />

          {selectedElement && (
            <div className="rounded-xl border border-cyan-400/40 bg-[#0A1224] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                  <span className="font-semibold text-cyan-100">
                    {selectedElement.symbol} ·{' '}
                    {isEn ? selectedElement.title.en : selectedElement.title.vi}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-amber-300">
                  {selectedElement.colorLabel}
                </span>
              </div>
              <p className="mt-1.5 text-slate-300">
                {isEn ? selectedElement.summary.en : selectedElement.summary.vi}
              </p>
              <div className="mt-1 font-mono text-[11px] text-cyan-300">
                {selectedElement.mathNote}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 cols: Interactive Quark-Color Builder + Composition Diagnostics */}
        <div className="space-y-4 xl:col-span-5">
          {/* Interactive Constituent Slots */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn ? 'Valence Quark & Color Slots' : 'Các khe Quark Hóa trị & Điện tích Màu'}
              </h3>
              <button
                type="button"
                onClick={autoBalanceColors}
                className="rounded-md border border-cyan-500/30 bg-[#040814] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400"
              >
                {isEn ? 'Balance Color Singlet' : 'Cân bằng Đơn sắc màu'}
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {slots.map((slot, idx) => {
                const q = QUARK_BY_ID[slot.flavor];
                const cMeta = COLOR_CHARGE_META[slot.color];
                const colorOptions =
                  family === 'baryon'
                    ? BARYON_COLORS
                    : slot.isAnti
                      ? MESON_ANTI_COLORS
                      : MESON_QUARK_COLORS;

                return (
                  <div
                    key={idx}
                    className="rounded-lg border border-cyan-500/20 bg-[#040814]/90 p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-sm font-bold text-[#040814]"
                          style={{ backgroundColor: cMeta.hex }}
                        >
                          {slot.isAnti ? q.antiparticleSymbol : q.symbol}
                        </span>
                        <span className="text-xs font-medium text-slate-200">
                          {isEn ? `Constituent #${idx + 1}` : `Thành phần #${idx + 1}`}{' '}
                          <span className="font-mono text-slate-400">
                            ({slot.isAnti ? 'q̄' : 'q'})
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Slot ${idx + 1} flavor`}
                          value={slot.flavor}
                          onChange={(e) =>
                            updateSlot(idx, { flavor: e.target.value as QuarkFlavorId })
                          }
                          className="rounded-md border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-xs text-cyan-100"
                        >
                          {QUARKS_DATABASE.map((qOpt) => (
                            <option key={qOpt.id} value={qOpt.id}>
                              {slot.isAnti ? qOpt.antiparticleSymbol : qOpt.symbol} (
                              {qOpt.electricChargeThirds > 0 ? '+2/3' : '−1/3'})
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={`Slot ${idx + 1} color`}
                          value={slot.color}
                          onChange={(e) =>
                            updateSlot(idx, { color: e.target.value as ColorChargeId })
                          }
                          className="rounded-md border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-xs text-slate-100"
                        >
                          {colorOptions.map((cid) => (
                            <option key={cid} value={cid}>
                              {isEn
                                ? COLOR_CHARGE_META[cid].name.en
                                : COLOR_CHARGE_META[cid].name.vi}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Color & Charge Evaluation */}
            <div className="mt-3 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {evaluation.validColorSinglet ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-400" />
                  )}
                  <span className="font-mono text-sm font-semibold text-cyan-100">
                    {matchedPreset
                      ? `${matchedPreset.symbol} (${evaluation.valenceFormula})`
                      : evaluation.valenceFormula}
                  </span>
                </div>
                <QuarkStatusBadge status={evaluation.status} />
              </div>

              <p
                className={`mt-2 text-xs leading-relaxed ${
                  evaluation.validColorSinglet ? 'text-emerald-200' : 'text-rose-300'
                }`}
              >
                {isEn ? evaluation.colorDiagnostic.en : evaluation.colorDiagnostic.vi}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div className="rounded border border-cyan-500/15 bg-[#0A1224] p-2">
                  <div className="text-[10px] text-slate-400">
                    {isEn ? 'Total Charge Q' : 'Điện tích tổng Q'}
                  </div>
                  <div className="text-cyan-200 font-semibold">
                    {evaluation.electricChargeDisplay}
                  </div>
                </div>
                <div className="rounded border border-cyan-500/15 bg-[#0A1224] p-2">
                  <div className="text-[10px] text-slate-400">Baryon B</div>
                  <div className="text-slate-100">{evaluation.baryonNumberDisplay}</div>
                </div>
                <div className="rounded border border-cyan-500/15 bg-[#0A1224] p-2">
                  <div className="text-[10px] text-slate-400">S / C / B′</div>
                  <div className="text-slate-100">
                    {evaluation.strangeness}/{evaluation.charm}/{evaluation.bottomness}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Valence vs Dynamic Sea Quarks + Gluon Mass Breakdown */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Atom className="h-4 w-4 text-cyan-300" />
                <h3 className="text-sm font-semibold text-cyan-100">
                  {isEn
                    ? 'Valence Composition vs. Dynamic QCD Interior'
                    : 'Quark Hóa trị vs. Cấu trúc Động học QCD'}
                </h3>
              </div>
              {matchedPreset && <QuarkStatusBadge status={matchedPreset.status} />}
            </div>

            {matchedPreset ? (
              <>
                {matchedPreset.superpositionNote && (
                  <div className="rounded-lg border border-violet-400/30 bg-violet-500/10 p-2 text-xs text-violet-200">
                    {isEn
                      ? matchedPreset.superpositionNote.en
                      : matchedPreset.superpositionNote.vi}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                    <div className="text-[10px] text-slate-400">
                      {isEn ? 'PDG Reference Mass' : 'Khối lượng chuẩn PDG'}
                    </div>
                    <div className="text-emerald-300 font-semibold">
                      {matchedPreset.referenceMassMeV.toFixed(3)} MeV/c²
                    </div>
                  </div>
                  <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                    <div className="text-[10px] text-slate-400">
                      {isEn ? 'Sum Current Masses' : 'Tổng KL hiện hành'}
                    </div>
                    <div className="text-amber-200">
                      {evaluation.currentMassSumMeV.toFixed(2)} MeV/c² (
                      {Math.min(100, higgsMassPercent).toFixed(1)}%)
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {isEn ? matchedPreset.seaAndGluonNote.en : matchedPreset.seaAndGluonNote.vi}
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {isEn ? matchedPreset.lifetimeNote.en : matchedPreset.lifetimeNote.vi}
                </p>
                <div className="flex items-start gap-2 rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-2 text-[11px] text-cyan-200">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isEn ? matchedPreset.r04RelevanceNote.en : matchedPreset.r04RelevanceNote.vi}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-300 leading-relaxed">
                {isEn
                  ? `Custom ${family} state (${evaluation.valenceFormula}): current quark mass sum = ${evaluation.currentMassSumMeV.toFixed(2)} MeV/c², constituent quark model estimate ≈ ${evaluation.constituentMassSumMeV.toFixed(0)} MeV/c². Real hadrons also contain fluctuating sea q–q̄ pairs and gluons.`
                  : `Trạng thái ${family} tùy chỉnh (${evaluation.valenceFormula}): tổng khối lượng quark hiện hành = ${evaluation.currentMassSumMeV.toFixed(2)} MeV/c², ước lượng mô hình cấu thành ≈ ${evaluation.constituentMassSumMeV.toFixed(0)} MeV/c². Hadron thực tế luôn chứa thêm biển cặp q–q̄ và gluon.`}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
