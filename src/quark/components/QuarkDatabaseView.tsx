import { useMemo, useState } from 'react';
import { AlertCircle, BookOpen, RefreshCw } from 'lucide-react';
import {
  QUARKS_DATABASE,
  QUARK_SCIENTIFIC_REFERENCES,
} from '../data/quarkData';
import { formatThirdsValue } from '../engine/qcdPhysics';
import type { QuarkData } from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';

interface QuarkDatabaseViewProps {
  lang: 'vi' | 'en';
}

export function QuarkDatabaseView({ lang }: QuarkDatabaseViewProps) {
  const isEn = lang === 'en';
  const [genFilter, setGenFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [showAntiquarks, setShowAntiquarks] = useState(false);
  const [selectedQuark, setSelectedQuark] = useState<QuarkData>(QUARKS_DATABASE[0]);

  const filtered = useMemo(() => {
    if (genFilter === 'all') return QUARKS_DATABASE;
    return QUARKS_DATABASE.filter((q) => q.generation === genFilter);
  }, [genFilter]);

  const refMap = useMemo(
    () => Object.fromEntries(QUARK_SCIENTIFIC_REFERENCES.map((r) => [r.id, r])),
    []
  );

  const selectedQn = showAntiquarks
    ? selectedQuark.antiparticleQuantumNumbers
    : selectedQuark.quantumNumbers;
  const selectedChargeThirds = showAntiquarks
    ? -selectedQuark.electricChargeThirds
    : selectedQuark.electricChargeThirds;

  // Log10 scale helper for mass bar (1 MeV -> 200,000 MeV)
  const logMassPercent = (mev: number) => {
    const safe = Math.max(1, mev);
    const norm = Math.log10(safe) / Math.log10(200000);
    return Math.max(4, Math.min(100, norm * 100));
  };

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
        <div>
          <h2 className="text-base font-semibold text-cyan-100">
            {isEn
              ? 'QP-01 · Six Quark Flavors & Antiquarks Database'
              : 'QP-01 · Cơ sở dữ liệu 6 Vị Quark & Phản quark'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isEn
              ? 'PDG 2024 reference values distinguishing bare current masses from effective QCD constituent masses.'
              : 'Dữ liệu chuẩn PDG 2024 — phân biệt rõ khối lượng quark hiện hành (MS-bar) và khối lượng cấu thành hiệu dụng trong hadron.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
            {(['all', 1, 2, 3] as const).map((g) => (
              <button
                key={String(g)}
                type="button"
                onClick={() => setGenFilter(g)}
                className={`rounded-md px-2.5 py-1 text-xs whitespace-nowrap transition-colors ${
                  genFilter === g
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-200'
                }`}
              >
                {g === 'all'
                  ? isEn
                    ? 'All (6)'
                    : 'Tất cả (6)'
                  : isEn
                    ? `Gen ${g}`
                    : `Thế hệ ${g}`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAntiquarks((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              showAntiquarks
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-cyan-500/25 bg-[#040814] text-slate-300 hover:border-cyan-400'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              {showAntiquarks
                ? isEn
                  ? 'Viewing Antiquarks (q̄)'
                  : 'Đang xem Phản quark (q̄)'
                : isEn
                  ? 'Switch to Antiquarks (q̄)'
                  : 'Chuyển sang Phản quark (q̄)'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split: 6-Quark Cards + Detailed Quantum Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Quark Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
          {filtered.map((q) => {
            const isSel = selectedQuark.id === q.id;
            const sym = showAntiquarks ? q.antiparticleSymbol : q.symbol;
            const label = showAntiquarks
              ? isEn
                ? q.antiparticleName.en
                : q.antiparticleName.vi
              : isEn
                ? q.name.en
                : q.name.vi;
            const qThirds = showAntiquarks ? -q.electricChargeThirds : q.electricChargeThirds;
            const bThirds = showAntiquarks ? -1 : 1;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedQuark(q)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  isSel
                    ? 'border-cyan-400 bg-cyan-500/12 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                    : 'border-cyan-500/20 bg-[#0A1224]/90 hover:border-cyan-400/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg font-mono text-lg font-bold text-[#040814]"
                      style={{ backgroundColor: q.accentHex }}
                    >
                      {sym}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-100">{label}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {isEn ? `Generation ${q.generation}` : `Thế hệ ${q.generation}`} · Spin 1/2
                      </div>
                    </div>
                  </div>
                  <QuarkStatusBadge status={q.status} />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-cyan-500/15 bg-[#040814]/80 p-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">Q</div>
                    <div className="text-cyan-200 font-semibold">
                      {formatThirdsValue(qThirds, 'e')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">B</div>
                    <div className="text-slate-200">{formatThirdsValue(bThirds, '')}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">
                      {isEn ? 'Curr. Mass' : 'KL hiện hành'}
                    </div>
                    <div className="text-amber-200 truncate">
                      {q.currentMassMeV >= 1000
                        ? `${(q.currentMassMeV / 1000).toFixed(2)} GeV`
                        : `${q.currentMassMeV} MeV`}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detailed Quantum Inspector */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-cyan-500/20 pb-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl font-mono text-2xl font-bold text-[#040814]"
                style={{ backgroundColor: selectedQuark.accentHex }}
              >
                {showAntiquarks ? selectedQuark.antiparticleSymbol : selectedQuark.symbol}
              </div>
              <div>
                <h3 className="text-base font-semibold text-cyan-100">
                  {showAntiquarks
                    ? isEn
                      ? selectedQuark.antiparticleName.en
                      : selectedQuark.antiparticleName.vi
                    : isEn
                      ? selectedQuark.name.en
                      : selectedQuark.name.vi}
                </h3>
                <p className="font-mono text-xs text-slate-400">
                  {isEn ? 'Antiparticle' : 'Phản hạt'}:{' '}
                  {showAntiquarks ? selectedQuark.symbol : selectedQuark.antiparticleSymbol} ·{' '}
                  {isEn ? `Generation ${selectedQuark.generation}` : `Thế hệ ${selectedQuark.generation}`}
                </p>
              </div>
            </div>
            <QuarkStatusBadge status={selectedQuark.status} />
          </div>

          {/* Quantum Numbers Grid */}
          <div className="mt-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Quantum Numbers' : 'Các số lượng tử'}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Q</div>
                <div className="text-cyan-200 font-semibold">
                  {formatThirdsValue(selectedChargeThirds, 'e')}
                </div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Spin J</div>
                <div className="text-slate-200">{selectedQn.spin}</div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Baryon B</div>
                <div className="text-slate-200">
                  {formatThirdsValue(selectedQn.baryonNumberThirds, '')}
                </div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Isospin I₃</div>
                <div className="text-slate-200">{selectedQn.isospinI3}</div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Strange S</div>
                <div className="text-slate-200">{selectedQn.strangeness}</div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Charm C</div>
                <div className="text-slate-200">{selectedQn.charm}</div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Bottom B′</div>
                <div className="text-slate-200">{selectedQn.bottomness}</div>
              </div>
              <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Top T</div>
                <div className="text-slate-200">{selectedQn.topness}</div>
              </div>
            </div>
          </div>

          {/* Current vs Constituent Mass Comparison */}
          <div className="mt-4 space-y-2.5 rounded-lg border border-cyan-500/20 bg-[#040814]/90 p-3">
            <div className="text-xs font-semibold text-cyan-200">
              {isEn
                ? 'Current Mass vs. Constituent Quark Mass'
                : 'So sánh Khối lượng Hiện hành vs. Khối lượng Cấu thành'}
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                  {isEn ? 'Current Mass (Bare / MS-bar)' : 'Khối lượng hiện hành (MS-bar)'}
                </span>
                <span className="text-cyan-200">{selectedQuark.currentMassRangeLabel}</span>
              </div>
              <div className="mt-1 h-2 w-full rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-cyan-400"
                  style={{ width: `${logMassPercent(selectedQuark.currentMassMeV)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {isEn ? selectedQuark.massSchemeNote.en : selectedQuark.massSchemeNote.vi}
              </p>
            </div>

            <div className="pt-1">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                  {isEn ? 'Constituent Mass (QCD Dressed)' : 'Khối lượng cấu thành (bọc trường QCD)'}
                </span>
                <span className="text-amber-300">
                  {selectedQuark.constituentMassMeV !== null
                    ? `~${selectedQuark.constituentMassMeV} MeV`
                    : isEn
                      ? 'N/A (decays before binding)'
                      : 'Không có (phân rã trước khi liên kết)'}
                </span>
              </div>
              {selectedQuark.constituentMassMeV !== null && (
                <div className="mt-1 h-2 w-full rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${logMassPercent(selectedQuark.constituentMassMeV)}%` }}
                  />
                </div>
              )}
              <p className="mt-1 text-[11px] text-slate-400">
                {isEn ? selectedQuark.constituentMassNote.en : selectedQuark.constituentMassNote.vi}
              </p>
            </div>
          </div>

          {/* Non-Classical Radius Disclaimer */}
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {isEn ? selectedQuark.pointLikeLimitNote.en : selectedQuark.pointLikeLimitNote.vi}
            </span>
          </div>

          {/* Provenance Footer */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
            <span>{isEn ? 'Provenance:' : 'Nguồn khoa học:'}</span>
            {selectedQuark.referenceIds.map((rid) => {
              const ref = refMap[rid];
              if (!ref) return null;
              return (
                <span
                  key={rid}
                  className="rounded border border-cyan-500/25 bg-[#040814] px-2 py-0.5 font-mono text-[10px] text-cyan-200"
                >
                  {ref.code} ({ref.year})
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
