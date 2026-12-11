import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, FlaskConical, Play, Pause, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import {
  EC_TOP_LEVEL_CLASSES,
  PROTEIN_BIOLOGY_CATALOG,
  resolveProteinBioAnnotation,
  resolveResidueKeysByAuthSeqIds,
} from './proteinBiologyCatalog';
import { CURATED_PROTEIN_LIBRARY } from './proteinLibrary';
import type {
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinSelectionTarget,
} from './proteinTypes';

interface EnzymeSystemPanelProps {
  record: ProteinRecord;
  onLoadPdb: (pdbId: string) => void;
  onLoadAlphaFold: (uniprotAcc: string, nameOverride?: string) => void;
  onFocusSelection: (target?: ProteinSelectionTarget) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
}

type InhibitionMode = 'none' | 'competitive' | 'noncompetitive' | 'uncompetitive' | 'mixed';

const ENZYME_PDB_IDS = ['1LYZ', '1QQW', '1HNY', '1DP0', '1CA2', '1BMF', '5F9N'];

const INHIBITION_INFO: Record<
  InhibitionMode,
  { vi: string; en: string; effectVi: string; effectEn: string }
> = {
  none: {
    vi: 'Không có chất ức chế',
    en: 'Baseline (Uninhibited)',
    effectVi: 'Động học chuẩn Michaelis–Menten: v₀ = Vmax·[S] / (Km + [S])',
    effectEn: 'Standard hyperbolic Michaelis–Menten: v₀ = Vmax·[S] / (Km + [S])',
  },
  competitive: {
    vi: 'Ức chế Cạnh tranh (Competitive)',
    en: 'Competitive Inhibition',
    effectVi: 'I cạnh tranh trực tiếp vị trí gắn cơ chất → Km_app tăng (Km·α), Vmax không đổi.',
    effectEn: 'Inhibitor competes for active site → Apparent Km increases (Km·α), Vmax unchanged.',
  },
  noncompetitive: {
    vi: 'Ức chế Không cạnh tranh (Noncompetitive)',
    en: 'Pure Noncompetitive Inhibition',
    effectVi: 'I gắn vị trí dị lập thể với ái lực như nhau lên E & ES (α = α′) → Vmax_app giảm, Km không đổi.',
    effectEn: 'Binds E and ES equally (α = α′) → Apparent Vmax decreases, Km unchanged.',
  },
  uncompetitive: {
    vi: 'Ức chế Phi cạnh tranh (Uncompetitive)',
    en: 'Uncompetitive Inhibition',
    effectVi: 'I chỉ gắn phức hợp ES (α′ > 1, α = 1) → cả Vmax_app và Km_app đều giảm cùng tỉ lệ α′.',
    effectEn: 'Binds exclusively to ES complex → Both Vmax_app and Km_app decrease by α′.',
  },
  mixed: {
    vi: 'Ức chế Hỗn hợp (Mixed)',
    en: 'Mixed Inhibition (α ≠ α′)',
    effectVi: 'I gắn cả E và ES với hằng số Ki và Ki′ khác nhau → thay đổi cả Vmax_app lẫn Km_app.',
    effectEn: 'Distinct affinities for free E (Ki) and ES (Ki′) alter both Vmax_app and Km_app.',
  },
};

export function EnzymeSystemPanel({
  record,
  onLoadPdb,
  onLoadAlphaFold,
  onFocusSelection,
  onSetHighlightOverlays,
}: EnzymeSystemPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const bio = resolveProteinBioAnnotation(record);
  const enzyme = bio?.enzymeSpec;

  const [stepIdx, setStepIdx] = useState<number>(0);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  // Educational Kinetics Sandbox Parameters
  const [sandboxVmax, setSandboxVmax] = useState<number>(100);
  const [sandboxKm, setSandboxKm] = useState<number>(enzyme?.kineticsRef.kmMm ?? 1.0);
  const [substrateConc, setSubstrateConc] = useState<number>(2.0);
  const [inhibitorConc, setInhibitorConc] = useState<number>(1.5);
  const [ki, setKi] = useState<number>(1.0);
  const [kiPrime, setKiPrime] = useState<number>(2.5);
  const [inhibMode, setInhibMode] = useState<InhibitionMode>('competitive');

  useEffect(() => {
    setStepIdx(0);
    setAutoPlay(false);
    if (enzyme?.kineticsRef.kmMm) {
      setSandboxKm(enzyme.kineticsRef.kmMm);
      setSubstrateConc(Number((enzyme.kineticsRef.kmMm * 2).toFixed(3)));
    }
  }, [record.pdbId, enzyme?.kineticsRef.kmMm]);

  // Reaction Step Auto-Advance
  useEffect(() => {
    if (!autoPlay || !enzyme) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % enzyme.reactionSteps.length);
    }, 2100);
    return () => window.clearInterval(timer);
  }, [autoPlay, enzyme]);

  // Sync active reaction step highlights to 3D viewport
  useEffect(() => {
    if (!enzyme) return;
    const step = enzyme.reactionSteps[stepIdx];
    if (!step?.highlightChainId || !step.highlightAuthSeqIds?.length) return;
    const keys = resolveResidueKeysByAuthSeqIds(
      record,
      step.highlightChainId,
      step.highlightAuthSeqIds
    );
    if (keys.length > 0) {
      onSetHighlightOverlays([
        {
          id: `enz_step_${step.id}`,
          residueKeys: keys,
          color: step.id === 'catalysis' || step.id === 'es_complex' ? '#F43F5E' : '#F59E0B',
          radius: 1.5,
        },
      ]);
    }
  }, [enzyme, stepIdx, record, onSetHighlightOverlays]);

  const kineticsCalc = useMemo(() => {
    const I = Math.max(0, inhibitorConc);
    const KiSafe = Math.max(0.05, ki);
    const KiPrimeSafe = Math.max(0.05, kiPrime);

    let alpha = 1;
    let alphaPrime = 1;
    if (inhibMode === 'competitive') {
      alpha = 1 + I / KiSafe;
    } else if (inhibMode === 'noncompetitive') {
      alpha = 1 + I / KiSafe;
      alphaPrime = 1 + I / KiSafe;
    } else if (inhibMode === 'uncompetitive') {
      alphaPrime = 1 + I / KiPrimeSafe;
    } else if (inhibMode === 'mixed') {
      alpha = 1 + I / KiSafe;
      alphaPrime = 1 + I / KiPrimeSafe;
    }

    const vmaxApp = sandboxVmax / alphaPrime;
    const kmApp = sandboxKm * (alpha / alphaPrime);

    const sMax = Math.max(sandboxKm * 6, substrateConc * 1.4, 0.05);
    const rateBaseline = (s: number) => (sandboxVmax * s) / (sandboxKm + s);
    const rateInhib = (s: number) => (vmaxApp * s) / (kmApp + s);

    const W = 380;
    const H = 150;
    const padL = 32;
    const padR = 12;
    const padT = 12;
    const padB = 22;
    const pw = W - padL - padR;
    const ph = H - padT - padB;

    const ptsBase: string[] = [];
    const ptsInhib: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const s = (i / 50) * sMax;
      const x = padL + (s / sMax) * pw;
      const yBase = padT + ph - (rateBaseline(s) / sandboxVmax) * ph;
      const yInh = padT + ph - (rateInhib(s) / sandboxVmax) * ph;
      ptsBase.push(`${x.toFixed(1)},${yBase.toFixed(1)}`);
      ptsInhib.push(`${x.toFixed(1)},${yInh.toFixed(1)}`);
    }

    const curX = padL + Math.min(1, substrateConc / sMax) * pw;
    const curYBase = padT + ph - (rateBaseline(substrateConc) / sandboxVmax) * ph;
    const curYInh = padT + ph - (rateInhib(substrateConc) / sandboxVmax) * ph;

    return {
      vmaxApp: Number(vmaxApp.toFixed(2)),
      kmApp: Number(kmApp.toFixed(4)),
      vBaseAtS: Number(rateBaseline(substrateConc).toFixed(2)),
      vInhibAtS: Number(rateInhib(substrateConc).toFixed(2)),
      W,
      H,
      padL,
      padT,
      pw,
      ph,
      sMax,
      baseLinePts: ptsBase.join(' '),
      inhibLinePts: ptsInhib.join(' '),
      curX,
      curYBase,
      curYInh,
    };
  }, [sandboxVmax, sandboxKm, substrateConc, inhibitorConc, ki, kiPrime, inhibMode]);

  const enzymeEntries = useMemo(
    () => CURATED_PROTEIN_LIBRARY.filter((e) => ENZYME_PDB_IDS.includes(e.pdbId)),
    []
  );

  const highlightAllCatalyticResidues = () => {
    if (!enzyme) return;
    const keys: string[] = [];
    for (const cr of enzyme.catalyticResidues) {
      keys.push(...resolveResidueKeysByAuthSeqIds(record, cr.chainId, [cr.authSeqId]));
    }
    if (keys.length > 0) {
      onSetHighlightOverlays([{ id: 'enz_cat_all', residueKeys: keys, color: '#F43F5E', radius: 1.55 }]);
      onFocusSelection({
        kind: 'residue',
        chainId: enzyme.catalyticResidues[0].chainId,
        residueKey: keys[0],
        label: `${record.pdbId} Active Site`,
      });
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header & Representative 7-Enzyme Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-emerald-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'P2.5 · Enzyme System (EC 1–7 · 3D Active Site · Reaction Flow · Kinetics)'
              : 'P2.5 · Hệ thống Enzyme (Phân loại EC 1–7 · Tâm Hoạt động 3D · Cơ chế · Động học)'}
          </span>
        </div>
        {enzyme && (
          <span className="font-mono text-[11px] font-semibold text-cyan-300">
            EC {enzyme.ecNumber}
          </span>
        )}
      </div>

      {/* EC 1–7 Official Classification Strip */}
      <div className="grid gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
        {EC_TOP_LEVEL_CLASSES.map((ec) => {
          const isActiveClass = enzyme?.ecClass === ec.ecClass;
          return (
            <button
              key={ec.ecClass}
              type="button"
              disabled={!ec.representativePdb}
              onClick={() => ec.representativePdb && onLoadPdb(ec.representativePdb)}
              className={`rounded-lg border p-2 text-left transition-colors ${
                isActiveClass
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-50'
                  : ec.representativePdb
                    ? 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/45'
                    : 'border-slate-800/60 bg-[#040814]/60 text-slate-500 cursor-default'
              }`}
            >
              <div className="font-mono text-[10px] font-semibold text-cyan-300">{ec.code}</div>
              <div className="mt-0.5 text-[11px] font-medium truncate">
                {isEn ? ec.nameEn : ec.nameVi}
              </div>
              <div className="mt-0.5 text-[9.5px] text-slate-400 line-clamp-2">
                {ec.representativePdb
                  ? `PDB ${ec.representativePdb}`
                  : isEn
                    ? 'Ref. EC class'
                    : 'Nhóm EC chuẩn'}
              </div>
            </button>
          );
        })}
      </div>

      {/* 7 Required Verified Enzymes Strip */}
      <div className="flex flex-wrap gap-1.5">
        {enzymeEntries.map((entry) => {
          const enzSpec = PROTEIN_BIOLOGY_CATALOG[entry.pdbId]?.enzymeSpec;
          const active = record.pdbId?.toUpperCase() === entry.pdbId;
          return (
            <button
              key={entry.pdbId}
              type="button"
              onClick={() => onLoadPdb(entry.pdbId)}
              className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                active
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              <span className="font-mono text-[10.5px] text-emerald-400 mr-1.5">{entry.pdbId}</span>
              <span className="font-medium text-[11px]">
                {isEn ? entry.nameEn.split('(')[0].trim() : entry.nameVi.split('(')[0].trim()}
              </span>
              {enzSpec && (
                <span className="ml-1.5 font-mono text-[9.5px] text-slate-400">
                  EC {enzSpec.ecNumber}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Enzyme Deep Inspection (if loaded structure is one of our curated enzymes) */}
      {enzyme ? (
        <>
          <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
            {/* Catalytic Architecture & Active Site */}
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[10px] text-cyan-300">
                  {enzyme.ecHierarchy.join(' → ')}
                </div>
                <button
                  type="button"
                  onClick={highlightAllCatalyticResidues}
                  className="rounded border border-rose-500/50 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] text-rose-200 hover:bg-rose-500/25"
                >
                  {isEn ? 'Focus 3D Active Site' : 'Phóng to Tâm Xúc tác 3D'}
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-200">
                {isEn ? enzyme.catalyticMechanismEn : enzyme.catalyticMechanismVi}
              </p>

              <div className="grid gap-1.5 sm:grid-cols-2">
                {enzyme.catalyticResidues.map((cr) => (
                  <button
                    key={`${cr.chainId}_${cr.authSeqId}`}
                    type="button"
                    onClick={() => {
                      const keys = resolveResidueKeysByAuthSeqIds(record, cr.chainId, [cr.authSeqId]);
                      if (keys.length > 0) {
                        onSetHighlightOverlays([
                          { id: `cr_${cr.authSeqId}`, residueKeys: keys, color: '#F43F5E', radius: 1.55 },
                        ]);
                        onFocusSelection({
                          kind: 'residue',
                          chainId: cr.chainId,
                          residueKey: keys[0],
                          label: `${cr.resName} (${cr.chainId})`,
                        });
                      }
                    }}
                    className="rounded border border-slate-800 bg-[#0A1224] p-2 text-left hover:border-rose-400/60"
                  >
                    <div className="font-mono text-[10.5px] font-semibold text-rose-300">
                      {cr.resName} · Chain {cr.chainId}
                    </div>
                    <div className="text-[10.5px] text-slate-300">
                      {isEn ? cr.roleEn : cr.roleVi}
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 border-t border-slate-800 pt-2 text-[10.5px]">
                <div>
                  <span className="font-mono text-[10px] text-amber-300">COFACTORS: </span>
                  <span className="text-slate-200">{enzyme.cofactorsRequired.join(' · ')}</span>
                </div>
                <div>
                  <span className="font-mono text-[10px] text-cyan-300">BINDING MODEL: </span>
                  <span className="text-slate-300">
                    {isEn ? enzyme.lockAndKeyVsInducedFitEn : enzyme.lockAndKeyVsInducedFitVi}
                  </span>
                </div>
              </div>

              {(enzyme.catalyticWaterNoteEn || enzyme.catalyticWaterNoteVi) && (
                <div className="rounded border border-cyan-500/25 bg-cyan-500/5 px-2.5 py-1.5 text-[10.5px] text-cyan-200">
                  <span className="font-mono text-[10px] font-semibold">STRUCTURAL H₂O ROLE: </span>
                  {isEn ? enzyme.catalyticWaterNoteEn : enzyme.catalyticWaterNoteVi}
                </div>
              )}

              {enzyme.relatedHumanEntry && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-500/30 bg-emerald-500/5 px-2.5 py-1.5 text-[10.5px]">
                  <span className="text-slate-300">
                    {isEn ? enzyme.relatedHumanEntry.noteEn : enzyme.relatedHumanEntry.noteVi}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onLoadAlphaFold(
                        enzyme.relatedHumanEntry!.uniprotAccession,
                        enzyme.relatedHumanEntry!.name
                      )
                    }
                    className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-200 hover:bg-emerald-500/25 shrink-0"
                  >
                    AlphaFold {enzyme.relatedHumanEntry.uniprotAccession}
                  </button>
                </div>
              )}
            </div>

            {/* Interactive 6-Step Catalytic Cycle Progression */}
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-amber-300">
                  {isEn ? 'Catalytic Cycle Progression' : 'Tiến trình Phản ứng Xúc tác'}
                </span>
                <button
                  type="button"
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] ${
                    autoPlay
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 text-slate-300 hover:border-amber-400'
                  }`}
                >
                  {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  <span>{autoPlay ? (isEn ? 'Pause' : 'Dừng') : isEn ? 'Play Cycle' : 'Chạy Chu trình'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {enzyme.reactionSteps.map((st, idx) => {
                  const active = idx === stepIdx;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        setStepIdx(idx);
                      }}
                      className={`rounded border px-2 py-1.5 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-amber-50'
                          : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-mono text-[9.5px] text-amber-300">STEP {idx + 1}</div>
                      <div className="text-[10.5px] font-medium truncate">
                        {isEn ? st.titleEn : st.titleVi}
                      </div>
                    </button>
                  );
                })}
              </div>

              {enzyme.reactionSteps[stepIdx] && (
                <div className="rounded border border-amber-500/30 bg-[#060B18] p-2.5 space-y-1">
                  <div className="flex items-center gap-1 font-semibold text-amber-200">
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? enzyme.reactionSteps[stepIdx].titleEn
                        : enzyme.reactionSteps[stepIdx].titleVi}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {isEn
                      ? enzyme.reactionSteps[stepIdx].descriptionEn
                      : enzyme.reactionSteps[stepIdx].descriptionVi}
                  </p>
                </div>
              )}

              {/* Verified Reference Literature Kinetics (Strictly Read-Only, No Invention) */}
              <div className="border-t border-slate-800 pt-2 space-y-1">
                <div className="font-mono text-[10px] text-emerald-400">
                  VERIFIED LITERATURE KINETICS (READ-ONLY · {enzyme.kineticsRef.sourceRef})
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[10.5px] text-slate-100 tabular-nums">
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">Km (mM)</div>
                    <div>{enzyme.kineticsRef.kmMm ?? 'N/A'}</div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">kcat (s⁻¹)</div>
                    <div>
                      {enzyme.kineticsRef.kcatPerSec !== null
                        ? enzyme.kineticsRef.kcatPerSec.toLocaleString()
                        : 'N/A'}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">Opt. pH / T</div>
                    <div>
                      {enzyme.kineticsRef.optimumPh} · {enzyme.kineticsRef.optimumTempC}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400">
                  Substrate: {enzyme.kineticsRef.substrateName} · {enzyme.kineticsRef.assayContext}
                </div>
              </div>
            </div>
          </div>

          {/* Michaelis–Menten & Enzyme Inhibition Educational Kinetics Sandbox */}
          <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? 'Michaelis–Menten & Inhibition Kinetics Sandbox (Interactive Model)'
                    : 'Mô phỏng Động học Michaelis–Menten & Ức chế Enzyme (Tương tác)'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-amber-300">
                {isEn
                  ? 'Solid = Uninhibited Baseline · Dashed = Inhibited Curve'
                  : 'Nét liền = Chuẩn không ức chế · Nét đứt = Khi có chất ức chế'}
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
              {/* SVG Chart */}
              <div className="space-y-2">
                <svg
                  viewBox={`0 0 ${kineticsCalc.W} ${kineticsCalc.H}`}
                  className="w-full h-44 rounded border border-slate-800 bg-[#060B18]"
                >
                  {/* Axes */}
                  <line
                    x1={kineticsCalc.padL}
                    y1={kineticsCalc.padT}
                    x2={kineticsCalc.padL}
                    y2={kineticsCalc.padT + kineticsCalc.ph}
                    stroke="#475569"
                  />
                  <line
                    x1={kineticsCalc.padL}
                    y1={kineticsCalc.padT + kineticsCalc.ph}
                    x2={kineticsCalc.padL + kineticsCalc.pw}
                    y2={kineticsCalc.padT + kineticsCalc.ph}
                    stroke="#475569"
                  />
                  {/* Baseline curve (Solid Cyan) */}
                  <polyline
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="2"
                    points={kineticsCalc.baseLinePts}
                  />
                  {/* Inhibited curve (Dashed Amber) */}
                  {inhibMode !== 'none' && (
                    <polyline
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      points={kineticsCalc.inhibLinePts}
                    />
                  )}
                  <circle cx={kineticsCalc.curX} cy={kineticsCalc.curYBase} r="4" fill="#22D3EE" />
                  {inhibMode !== 'none' && (
                    <circle cx={kineticsCalc.curX} cy={kineticsCalc.curYInh} r="4" fill="#F59E0B" />
                  )}
                  <text x={kineticsCalc.padL + 6} y="20" fill="#22D3EE" fontSize="9" fontFamily="monospace">
                    Baseline v₀={kineticsCalc.vBaseAtS}
                  </text>
                  {inhibMode !== 'none' && (
                    <text x={kineticsCalc.padL + 145} y="20" fill="#F59E0B" fontSize="9" fontFamily="monospace">
                      Inhibited v₀={kineticsCalc.vInhibAtS}
                    </text>
                  )}
                  <text
                    x={kineticsCalc.padL + kineticsCalc.pw - 52}
                    y={kineticsCalc.H - 5}
                    fill="#94A3B8"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    [S] (mM)
                  </text>
                </svg>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10.5px] tabular-nums">
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">Vmax_app</div>
                    <div className="text-amber-300">{kineticsCalc.vmaxApp}</div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">Km_app (mM)</div>
                    <div className="text-amber-300">{kineticsCalc.kmApp}</div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">v₀ Baseline</div>
                    <div className="text-cyan-300">{kineticsCalc.vBaseAtS}</div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
                    <div className="text-[9.5px] text-slate-400">v₀ Inhibited</div>
                    <div className="text-amber-200">{kineticsCalc.vInhibAtS}</div>
                  </div>
                </div>
              </div>

              {/* Inhibition & Slider Controls */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(INHIBITION_INFO) as InhibitionMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setInhibMode(m)}
                      className={`rounded border px-2 py-1 text-[10.5px] font-medium ${
                        inhibMode === m
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-slate-800 bg-[#0A1224] text-slate-300'
                      }`}
                    >
                      {isEn
                        ? INHIBITION_INFO[m].en.replace(' Inhibition', '')
                        : INHIBITION_INFO[m].vi.split('(')[0].trim()}
                    </button>
                  ))}
                </div>
                <p className="text-[10.5px] text-slate-300">
                  {isEn ? INHIBITION_INFO[inhibMode].effectEn : INHIBITION_INFO[inhibMode].effectVi}
                </p>

                <div className="space-y-1.5 font-mono text-[10px]">
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>[S] Substrate: {substrateConc.toFixed(2)} mM</span>
                    <input
                      type="range"
                      min={0.01}
                      max={Math.max(10, sandboxKm * 5)}
                      step={0.05}
                      value={substrateConc}
                      onChange={(e) => setSubstrateConc(Number(e.target.value))}
                      className="w-40 accent-cyan-400"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>Km (sandbox): {sandboxKm.toFixed(2)} mM</span>
                    <input
                      type="range"
                      min={0.01}
                      max={30}
                      step={0.05}
                      value={sandboxKm}
                      onChange={(e) => setSandboxKm(Number(e.target.value))}
                      className="w-40 accent-emerald-400"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>Vmax (sandbox): {sandboxVmax}</span>
                    <input
                      type="range"
                      min={20}
                      max={200}
                      step={5}
                      value={sandboxVmax}
                      onChange={(e) => setSandboxVmax(Number(e.target.value))}
                      className="w-40 accent-emerald-400"
                    />
                  </label>
                  {inhibMode !== 'none' && (
                    <>
                      <label className="flex items-center justify-between gap-2 text-slate-300">
                        <span>[I] Inhibitor: {inhibitorConc.toFixed(2)} mM</span>
                        <input
                          type="range"
                          min={0}
                          max={8}
                          step={0.1}
                          value={inhibitorConc}
                          onChange={(e) => setInhibitorConc(Number(e.target.value))}
                          className="w-40 accent-amber-400"
                        />
                      </label>
                      {(inhibMode === 'competitive' ||
                        inhibMode === 'noncompetitive' ||
                        inhibMode === 'mixed') && (
                        <label className="flex items-center justify-between gap-2 text-slate-300">
                          <span>Ki: {ki.toFixed(2)} mM</span>
                          <input
                            type="range"
                            min={0.2}
                            max={6}
                            step={0.1}
                            value={ki}
                            onChange={(e) => setKi(Number(e.target.value))}
                            className="w-40 accent-amber-400"
                          />
                        </label>
                      )}
                      {(inhibMode === 'uncompetitive' || inhibMode === 'mixed') && (
                        <label className="flex items-center justify-between gap-2 text-slate-300">
                          <span>Ki′ (ES): {kiPrime.toFixed(2)} mM</span>
                          <input
                            type="range"
                            min={0.2}
                            max={6}
                            step={0.1}
                            value={kiPrime}
                            onChange={(e) => setKiPrime(Number(e.target.value))}
                            className="w-40 accent-amber-400"
                          />
                        </label>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-4 text-slate-300">
          {isEn
            ? 'The currently loaded structure is not an enzyme record. Select one of the 7 verified enzymes above (1LYZ, 1QQW, 1HNY, 1DP0, 1CA2, 1BMF, 5F9N) to explore EC classification, 3D active site, catalytic mechanism, and Michaelis–Menten kinetics.'
            : 'Cấu trúc đang mở không thuộc nhóm enzyme. Hãy chọn một trong 7 enzyme chuẩn ở trên (1LYZ, 1QQW, 1HNY, 1DP0, 1CA2, 1BMF, 5F9N) để phân tích phân loại EC, tâm hoạt động 3D, cơ chế xúc tác và động học Michaelis–Menten.'}
        </div>
      )}
    </div>
  );
}
