import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FlaskConical,
  Layers,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  REAGENT_LIBRARY,
  getReagentById,
  normalizeChemSearch,
  type FeedRecord,
  type ReagentCategory,
  type ReagentDef,
} from './lab3dEngine';

export interface ReagentShelfDrawerProps {
  open: boolean;
  onClose: () => void;
  onPourReagent: (
    reagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number }
  ) => void;
  onQueueReagent: (
    reagentId: string,
    opts: { volumeMl?: number; molarity?: number; grams?: number }
  ) => void;
  feedHistory: FeedRecord[];
  lastAddedReagentId: string | null;
  lastAddedLabel: string | null;
  onEditLastReagent?: (reagentId: string) => void;
  onClearLastHint?: () => void;
  batchCount: number;
  isEn: boolean;
}

const SHELF_CATEGORIES: Array<{ id: 'all' | ReagentCategory; vi: string; en: string }> = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'acid', vi: 'Acid', en: 'Acid' },
  { id: 'base', vi: 'Base', en: 'Base' },
  { id: 'salt', vi: 'Muối', en: 'Salt' },
  { id: 'oxidizer', vi: 'Oxi hóa', en: 'Oxidizer' },
  { id: 'halogen', vi: 'Halogen', en: 'Halogen' },
  { id: 'metal', vi: 'Kim loại', en: 'Metal' },
  { id: 'oxide', vi: 'Oxit', en: 'Oxide' },
  { id: 'ligand', vi: 'Phối tử', en: 'Ligand' },
  { id: 'solvent', vi: 'Dung môi', en: 'Solvent' },
];

function ReagentGlyph({ reagent }: { reagent: ReagentDef }) {
  const accent =
    reagent.phase === 's'
      ? reagent.solidHex ?? '#CBD5E1'
      : reagent.solutionHex ?? '#38BDF8';
  const isConc = reagent.variantTag === 'conc';
  const isPure = reagent.variantTag === 'pure';

  if (reagent.phase === 's') {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" aria-hidden="true">
        <path
          d="M8 36 L17 19 L26 24 L33 17 L40 36 Z"
          fill={accent}
          fillOpacity="0.88"
          stroke="rgba(226,232,240,0.45)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="30" r="1.4" fill="rgba(255,255,255,0.45)" />
        <circle cx="29" cy="28" r="1.2" fill="rgba(255,255,255,0.4)" />
        <circle cx="34" cy="32" r="1.3" fill="rgba(15,23,42,0.3)" />
        <line x1="6" y1="36" x2="42" y2="36" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
      </svg>
    );
  }

  if (isPure) {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" aria-hidden="true">
        <path
          d="M24 8 C24 8 11 23 11 31 A13 13 0 0 0 37 31 C37 23 24 8 24 8 Z"
          fill={accent}
          fillOpacity="0.35"
          stroke="#67E8F9"
          strokeWidth="1.8"
        />
        <path
          d="M17 31 A7 7 0 0 0 24 38"
          fill="none"
          stroke="rgba(255,255,255,0.6)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" aria-hidden="true">
      <path
        d="M19 8 H29 V17 L38 35 A4 4 0 0 1 34.4 40 H13.6 A4 4 0 0 1 10 35 L19 17 Z"
        fill="rgba(15,23,42,0.55)"
        stroke={isConc ? '#FBBF24' : 'rgba(103,232,249,0.75)'}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 26 H33.5 L37.2 35 A2.6 2.6 0 0 1 34.8 38.4 H13.2 A2.6 2.6 0 0 1 10.8 35 Z"
        fill={accent}
        fillOpacity={isConc ? 0.92 : 0.72}
      />
      <line x1="17" y1="8" x2="31" y2="8" stroke={isConc ? '#FBBF24' : '#67E8F9'} strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="22" x2="23.5" y2="22" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      <line x1="18" y1="30" x2="22" y2="30" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      {isConc && (
        <polygon
          points="24,18 29,26 19,26"
          fill="#040814"
          stroke="#FBBF24"
          strokeWidth="1.3"
        />
      )}
    </svg>
  );
}

function getDefaultDoseOpts(reagent: ReagentDef): {
  volumeMl?: number;
  molarity?: number;
  grams?: number;
} {
  if (reagent.phase === 's') {
    return { grams: reagent.defaultGrams ?? 2.0 };
  }
  return {
    volumeMl: reagent.defaultVolMl ?? 25,
    molarity: reagent.id === 'H2O' ? undefined : reagent.defaultMolarity ?? 0.5,
  };
}

function formatVariantSummary(reagent: ReagentDef, isEn: boolean): string {
  const tagLabel =
    reagent.phase === 's'
      ? isEn ? 'Solid' : 'Rắn'
      : reagent.variantTag === 'conc'
        ? isEn ? 'Conc.' : 'Đặc'
        : reagent.variantTag === 'pure'
          ? isEn ? 'Pure' : 'Tinh khiết'
          : isEn ? 'Dilute' : 'Loãng';

  if (reagent.phase === 's') {
    return `${tagLabel} · ${(reagent.defaultGrams ?? 1).toFixed(2).replace(/\.00$/, '')} g`;
  }
  if (reagent.id === 'H2O') {
    return `${tagLabel} · ${(reagent.defaultVolMl ?? 25).toFixed(0)} mL`;
  }
  const m = reagent.defaultMolarity ?? 0.5;
  const mStr = m >= 5 ? m.toFixed(1) : m.toFixed(2).replace(/0$/, '');
  return `${tagLabel} · ${mStr} M`;
}

export function ReagentShelfDrawer({
  open,
  onClose,
  onPourReagent,
  onQueueReagent,
  feedHistory,
  lastAddedReagentId,
  lastAddedLabel,
  onEditLastReagent,
  onClearLastHint,
  batchCount,
  isEn,
}: ReagentShelfDrawerProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ReagentCategory>('all');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [doseVolMl, setDoseVolMl] = useState<number>(25);
  const [doseMolarity, setDoseMolarity] = useState<number>(0.5);
  const [doseGrams, setDoseGrams] = useState<number>(2.0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    }
    return undefined;
  }, [open, onClose]);

  const countsByReagent = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of feedHistory) {
      map.set(rec.reagentId, (map.get(rec.reagentId) ?? 0) + 1);
    }
    return map;
  }, [feedHistory]);

  const filteredReagents = useMemo(() => {
    const normQ = normalizeChemSearch(query.trim());
    return REAGENT_LIBRARY.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (!normQ) return true;
      const haystack = normalizeChemSearch(
        `${r.id} ${r.formula} ${r.baseFormula ?? ''} ${r.name.vi} ${r.name.en} ${r.note.vi} ${r.note.en}`
      );
      return haystack.includes(normQ);
    });
  }, [catFilter, query]);

  const inspectedReagent = useMemo(
    () => (inspectedId ? getReagentById(inspectedId) : null),
    [inspectedId]
  );

  const openInspector = (reagent: ReagentDef) => {
    setInspectedId(reagent.id);
    setDoseVolMl(reagent.defaultVolMl ?? 25);
    setDoseMolarity(reagent.defaultMolarity ?? 0.5);
    setDoseGrams(reagent.defaultGrams ?? 2.0);
  };

  if (!open) return null;

  const maxM = inspectedReagent?.maxMolarity ?? 2.0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050E]/92 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Chemical Reagent Shelf' : 'Tủ hóa chất'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#0A1224] shadow-2xl">
        {/* Top Sticky Search & Chain Bar */}
        <div className="space-y-3 border-b border-cyan-500/20 bg-[#060C1B] px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search formula or name (e.g. Pb(NO3)2, KI, H2SO4, KMnO4)...'
                    : 'Tìm hóa chất (vd: Pb(NO3)2, KI, H2SO4, KMnO4)...'
                }
                className="h-10 w-full rounded-xl border border-cyan-500/30 bg-[#040814] pl-9 pr-8 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={isEn ? 'Clear search' : 'Xóa tìm kiếm'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {lastAddedReagentId && lastAddedLabel && (
              <div className="flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 text-xs">
                <span className="max-w-[210px] truncate font-mono text-cyan-100">
                  {lastAddedLabel}
                </span>
                {onEditLastReagent && (
                  <button
                    type="button"
                    onClick={() => {
                      openInspector(getReagentById(lastAddedReagentId));
                      onEditLastReagent(lastAddedReagentId);
                    }}
                    className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>{isEn ? 'Adjust' : 'Chỉnh'}</span>
                  </button>
                )}
                {onClearLastHint && (
                  <button
                    type="button"
                    onClick={onClearLastHint}
                    aria-label={isEn ? 'Dismiss previous chemical' : 'Bỏ ghim chất vừa đổ'}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close reagent shelf' : 'Đóng tủ hóa chất'}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-[#040814] text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-cyan-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Category filter row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {SHELF_CATEGORIES.map((cf) => (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => setCatFilter(cf.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    catFilter === cf.id
                      ? 'border border-cyan-400/50 bg-cyan-400/20 text-cyan-100'
                      : 'border border-transparent bg-[#040814] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {isEn ? cf.en : cf.vi}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              {isEn
                ? `${filteredReagents.length} items · click card to pour, magnifier to inspect`
                : `${filteredReagents.length} chất · chạm thẻ để rót ngay, bấm kính lúp để xem & chỉnh liều`}
            </p>
          </div>
        </div>

        {/* Body: Card Grid + Optional Inline Inspector */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {filteredReagents.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-cyan-500/25 bg-[#040814] p-6 text-center">
                <FlaskConical className="mb-2 h-6 w-6 text-cyan-400/70" />
                <p className="text-sm text-slate-300">
                  {isEn
                    ? `No reagents matched "${query}".`
                    : `Không tìm thấy hóa chất phù hợp với "${query}".`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCatFilter('all');
                  }}
                  className="mt-2 text-xs font-medium text-cyan-300 hover:underline"
                >
                  {isEn ? 'Show all reagents' : 'Hiện toàn bộ hóa chất'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {filteredReagents.map((reagent) => {
                  const addedCount = countsByReagent.get(reagent.id) ?? 0;
                  const isInspected = inspectedId === reagent.id;
                  const isDanger = reagent.hazardLevel === 'danger';
                  const isCaution = reagent.hazardLevel === 'caution';

                  return (
                    <div
                      key={reagent.id}
                      className={`group relative flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                        isInspected
                          ? 'border-cyan-400 bg-cyan-400/12'
                          : addedCount > 0
                            ? 'border-cyan-400/50 bg-[#071326] hover:border-cyan-300'
                            : 'border-cyan-500/20 bg-[#040814] hover:border-cyan-400/55 hover:bg-[#071122]'
                      }`}
                    >
                      {/* Top row: +N count & Magnifier button */}
                      <div className="mb-1 flex min-h-[22px] items-center justify-between gap-1">
                        {addedCount > 0 ? (
                          <span className="inline-flex h-5 items-center rounded-md bg-cyan-400 px-1.5 font-mono text-[10px] font-bold text-[#040814]">
                            +{addedCount}
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] font-mono ${
                              isDanger
                                ? 'text-red-300'
                                : isCaution
                                  ? 'text-amber-300'
                                  : 'text-slate-500'
                            }`}
                          >
                            {isDanger
                              ? isEn ? '[DANGER]' : '[ĐỘC/MẠNH]'
                              : isCaution
                                ? isEn ? '[CAUTION]' : '[LƯU Ý]'
                                : ''}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspector(reagent);
                          }}
                          title={isEn ? 'Inspect properties & adjust dose' : 'Xem tính chất & chỉnh liều'}
                          aria-label={
                            isEn ? `Inspect ${reagent.formula}` : `Xem thông tin ${reagent.formula}`
                          }
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-transparent text-slate-400 transition-colors hover:border-cyan-500/40 hover:bg-cyan-400/10 hover:text-cyan-200"
                        >
                          <Search className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Main clickable card surface = quick pour */}
                      <button
                        type="button"
                        onClick={() => {
                          onPourReagent(reagent.id, getDefaultDoseOpts(reagent));
                          onClose();
                        }}
                        className="flex flex-1 flex-col items-center text-center focus:outline-none"
                      >
                        <ReagentGlyph reagent={reagent} />
                        <span className="mt-2 font-mono text-base font-semibold tracking-tight text-cyan-50 group-hover:text-cyan-200">
                          {reagent.formula}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-slate-300">
                          {isEn ? reagent.name.en : reagent.name.vi}
                        </span>
                        <span className="mt-1.5 font-mono text-[10px] tabular-nums text-cyan-300/90">
                          {formatVariantSummary(reagent, isEn)}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inline Property & Custom Dose Panel */}
          {inspectedReagent && (
            <aside className="w-full shrink-0 overflow-y-auto border-t border-cyan-500/20 bg-[#060C1B] p-4 md:w-[300px] md:border-l md:border-t-0">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ReagentGlyph reagent={inspectedReagent} />
                  <div>
                    <h3 className="font-mono text-lg font-semibold text-cyan-100">
                      {inspectedReagent.formula}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {isEn ? inspectedReagent.name.en : inspectedReagent.name.vi}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedId(null)}
                  aria-label={isEn ? 'Close detail panel' : 'Đóng khung chi tiết'}
                  className="text-slate-400 hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5 border-y border-cyan-500/15 py-3 text-xs">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-slate-400">
                    {isEn ? 'Molar mass' : 'Khối lượng mol'}
                  </span>
                  <span className="text-slate-100">{inspectedReagent.molarMass.toFixed(2)} g/mol</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-400">{isEn ? 'State' : 'Trạng thái'}</span>
                  <span className="text-cyan-200">
                    {inspectedReagent.phase === 's'
                      ? isEn ? 'Solid (s)' : 'Rắn (s)'
                      : inspectedReagent.variantTag === 'conc'
                        ? isEn ? 'Concentrated (l/aq)' : 'Đặc (đặc)'
                        : isEn ? 'Aqueous (aq)' : 'Dung dịch (aq)'}
                  </span>
                </div>
                {inspectedReagent.solubilityNote && (
                  <p className="text-[11px] leading-snug text-cyan-200/90">
                    {isEn ? inspectedReagent.solubilityNote.en : inspectedReagent.solubilityNote.vi}
                  </p>
                )}
                <p className="text-[11px] leading-relaxed text-slate-300">
                  {isEn ? inspectedReagent.note.en : inspectedReagent.note.vi}
                </p>

                {inspectedReagent.hazardLevel && inspectedReagent.hazardLevel !== 'none' && (
                  <div
                    className={`flex items-start gap-2 rounded-lg border p-2 text-[11px] ${
                      inspectedReagent.hazardLevel === 'danger'
                        ? 'border-red-400/40 bg-red-950/35 text-red-100'
                        : 'border-amber-400/35 bg-amber-950/25 text-amber-100'
                    }`}
                  >
                    {inspectedReagent.hazardLevel === 'danger' ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    )}
                    <span>
                      {inspectedReagent.hazardLevel === 'danger'
                        ? isEn
                          ? '[DANGER] Corrosive / toxic — handle with goggles & fume hood.'
                          : '[NGUY HIỂM] Ăn mòn mạnh hoặc độc hại — cần kính bảo hộ và tủ hút.'
                        : isEn
                          ? '[CAUTION] Avoid skin/eye contact.'
                          : '[LƯU Ý] Tránh tiếp xúc trực tiếp với da và mắt.'}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 space-y-3">
                {inspectedReagent.phase === 's' ? (
                  <label className="block">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-300">{isEn ? 'Mass (g)' : 'Khối lượng (g)'}</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {doseGrams.toFixed(1)} g
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={20}
                      step={0.2}
                      value={doseGrams}
                      onChange={(e) => setDoseGrams(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                ) : (
                  <>
                    <label className="block">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-300">
                          {isEn ? 'Volume (mL)' : 'Thể tích (mL)'}
                        </span>
                        <span className="font-mono tabular-nums text-cyan-300">
                          {doseVolMl.toFixed(0)} mL
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={60}
                        step={1}
                        value={doseVolMl}
                        onChange={(e) => setDoseVolMl(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </label>
                    {inspectedReagent.id !== 'H2O' && (
                      <label className="block">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-slate-300">
                            {isEn ? 'Molarity (M)' : 'Nồng độ (M)'}
                          </span>
                          <span className="font-mono tabular-nums text-cyan-300">
                            {Math.min(doseMolarity, maxM).toFixed(maxM > 4 ? 1 : 2)} M
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={maxM}
                          step={maxM > 4 ? 0.5 : 0.05}
                          value={Math.min(doseMolarity, maxM)}
                          onChange={(e) => setDoseMolarity(Number(e.target.value))}
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    )}
                  </>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const opts =
                        inspectedReagent.phase === 's'
                          ? { grams: doseGrams }
                          : {
                              volumeMl: doseVolMl,
                              molarity:
                                inspectedReagent.id === 'H2O'
                                  ? undefined
                                  : Math.min(doseMolarity, maxM),
                            };
                      onPourReagent(inspectedReagent.id, opts);
                      onClose();
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Pour' : 'Rót vào'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchCount >= 5}
                    onClick={() => {
                      const opts =
                        inspectedReagent.phase === 's'
                          ? { grams: doseGrams }
                          : {
                              volumeMl: doseVolMl,
                              molarity:
                                inspectedReagent.id === 'H2O'
                                  ? undefined
                                  : Math.min(doseMolarity, maxM),
                            };
                      onQueueReagent(inspectedReagent.id, opts);
                      onClose();
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 text-xs font-medium text-cyan-100 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Queue' : '+ Giỏ'}</span>
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
