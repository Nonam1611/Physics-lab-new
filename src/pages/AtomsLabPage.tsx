import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Layers,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  ALL_118_ELEMENTS,
  ELEMENT_BY_Z,
  computeIonConfiguration,
  type AtomicElementFull,
  type AtomSubshell,
  type ElectronBlock,
  type ElementBroadClass,
} from '../chemistry/atomicData';
import { Atom2DViewer } from '../chemistry/components/Atom2DViewer';
import { Atom3DViewer } from '../chemistry/components/Atom3DViewer';
import { Button } from '../components/ui/button';

const SHELL_LETTERS = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

const CLASS_BADGE_STYLE: Record<ElementBroadClass, string> = {
  'Kim loại': 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  'Á kim': 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  'Phi kim': 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  'Khí hiếm': 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
};

const BLOCK_BADGE_STYLE: Record<ElectronBlock, string> = {
  s: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  p: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  d: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  f: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

function buildHundOrbitalBoxes(sub: AtomSubshell): Array<{ up: boolean; down: boolean }> {
  const numOrbitals = sub.capacity / 2;
  const boxes = Array.from({ length: numOrbitals }, () => ({ up: false, down: false }));
  for (let i = 0; i < sub.count; i++) {
    if (i < numOrbitals) {
      boxes[i].up = true;
    } else {
      boxes[i - numOrbitals].down = true;
    }
  }
  return boxes;
}

export function AtomsLabPage() {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [viewDim, setViewDim] = useState<'2d' | '3d'>('2d');
  const [selectedZ, setSelectedZ] = useState<number>(6); // Default: Carbon (C) with 12C / 13C / 14C
  const [selectedIsotopeIdx, setSelectedIsotopeIdx] = useState<number>(0);
  const [selectedCharge, setSelectedCharge] = useState<number>(0);

  const [tableOpen, setTableOpen] = useState<boolean>(true);
  const [query, setQuery] = useState<string>('');
  const [classFilter, setClassFilter] = useState<'all' | ElementBroadClass>('all');
  const [blockFilter, setBlockFilter] = useState<'all' | ElectronBlock>('all');

  const isLight = themeMode === 'light';
  const element: AtomicElementFull = ELEMENT_BY_Z[selectedZ] ?? ALL_118_ELEMENTS[5];
  const isotope = element.isotopes[selectedIsotopeIdx] ?? element.isotopes[0];
  const ionConfig = useMemo(
    () => computeIonConfiguration(element.z, selectedCharge),
    [element.z, selectedCharge]
  );
  const activeIonSpec = element.commonIons.find((ion) => ion.charge === selectedCharge) ?? null;

  const handleSelectElement = (z: number) => {
    setSelectedZ(z);
    setSelectedIsotopeIdx(0);
    setSelectedCharge(0);
  };

  const matchesFilter = (el: AtomicElementFull): boolean => {
    if (classFilter !== 'all' && el.broadClass !== classFilter) return false;
    if (blockFilter !== 'all' && el.block !== blockFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      el.symbol.toLowerCase().includes(q) ||
      el.nameVi.toLowerCase().includes(q) ||
      el.nameEn.toLowerCase().includes(q) ||
      String(el.z) === q
    );
  };

  const filteredList = useMemo(
    () => ALL_118_ELEMENTS.filter(matchesFilter),
    [query, classFilter, blockFilter]
  );

  // Separate main 18-col rows (periods 1-7) and f-block rows (57-70, 89-102) for authentic Periodic Table
  const mainGridMap = useMemo(() => {
    const map = new Map<string, AtomicElementFull>();
    for (const el of ALL_118_ELEMENTS) {
      const isFSeries = (el.z >= 57 && el.z <= 70) || (el.z >= 89 && el.z <= 102);
      if (!isFSeries) {
        map.set(`${el.period}-${el.group}`, el);
      }
    }
    return map;
  }, []);

  const lanthanides = useMemo(() => ALL_118_ELEMENTS.filter((e) => e.z >= 57 && e.z <= 70), []);
  const actinides = useMemo(() => ALL_118_ELEMENTS.filter((e) => e.z >= 89 && e.z <= 102), []);

  const panelBg = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/20 bg-[#0B1220] text-slate-100';
  const subBox = isLight
    ? 'border-slate-200 bg-slate-50'
    : 'border-slate-800 bg-[#080F1D]';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const outerSubshells = ionConfig.subshells.slice(-4);
  const netChargeLabel =
    selectedCharge === 0
      ? '0 (Trung hòa)'
      : selectedCharge > 0
        ? `+${selectedCharge} (Cation)`
        : `${selectedCharge} (Anion)`;
  const speciesDisplaySymbol = activeIonSpec ? activeIonSpec.formula : isotope.symbol;

  return (
    <div
      className={`min-h-[calc(100vh-4rem)] transition-colors ${
        isLight ? 'bg-[#F1F5F9] text-slate-900' : 'bg-[#070B14] text-slate-100'
      }`}
      style={{
        backgroundImage: isLight
          ? 'linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)'
          : 'linear-gradient(to right, rgba(34,211,238,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.045) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4 sm:px-6">
        {/* Top Controls & Filters Strip */}
        <section className={`rounded-xl border p-3.5 ${panelBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setTableOpen((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tableOpen
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                    : isLight
                      ? 'border-slate-300 bg-slate-50 text-slate-800'
                      : 'border-cyan-500/35 bg-[#080F1D] text-cyan-300'
                }`}
              >
                <Layers className="h-4 w-4" />
                <span>Bảng tuần hoàn 118 nguyên tố</span>
                {tableOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              <span className={`text-xs ${mutedText}`}>
                Hiển thị <strong className="text-cyan-400">{filteredList.length}</strong> / 118 nguyên tử
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-cyan-500/30 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewDim('2d')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    viewDim === '2d'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : mutedText
                  }`}
                >
                  <CircleDot className="h-3.5 w-3.5" />
                  <span>Mô hình 2D</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewDim('3d')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    viewDim === '3d'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : mutedText
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>Bohr 3D</span>
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setThemeMode((t) => (t === 'dark' ? 'light' : 'dark'))}
                className={
                  isLight
                    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }
              >
                {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-cyan-300" />}
                <span>{isLight ? 'Navy tối' : 'Nền sáng'}</span>
              </Button>
            </div>
          </div>

          {tableOpen && (
            <div className="mt-3 space-y-3 border-t border-slate-700/30 pt-3">
              {/* Filter Bar: Search + Classification + s/p/d/f Block */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedText}`} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên, ký hiệu, Z (VD: C, Urani, 79)..."
                    className={`h-8 w-56 rounded-md border pl-8 pr-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                      isLight
                        ? 'border-slate-300 bg-slate-50 text-slate-900'
                        : 'border-slate-700 bg-[#080F1D] text-slate-100'
                    }`}
                  />
                </div>

                {/* Class Filter */}
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'Kim loại', 'Á kim', 'Phi kim', 'Khí hiếm'] as const).map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setClassFilter(cls)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        classFilter === cls
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : isLight
                            ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            : 'border-slate-700 bg-[#080F1D] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cls === 'all' ? 'Tất cả loại' : cls}
                    </button>
                  ))}
                </div>

                {/* Block Filter s, p, d, f */}
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 's', 'p', 'd', 'f'] as const).map((blk) => (
                    <button
                      key={blk}
                      type="button"
                      onClick={() => setBlockFilter(blk)}
                      className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                        blockFilter === blk
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : isLight
                            ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            : 'border-slate-700 bg-[#080F1D] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {blk === 'all' ? 'Họ s/p/d/f' : `Họ ${blk}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 18-Column Authentic Periodic Table (scrollable horizontally on small screens) */}
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[880px] space-y-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((period) => (
                    <div key={period} className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
                      {Array.from({ length: 18 }, (_, i) => i + 1).map((group) => {
                        if (period === 6 && group === 3) {
                          return (
                            <div
                              key="lan-slot"
                              className={`flex items-center justify-center rounded border border-dashed text-[9px] font-mono ${mutedText} border-slate-700/60`}
                            >
                              57–70
                            </div>
                          );
                        }
                        if (period === 7 && group === 3) {
                          return (
                            <div
                              key="act-slot"
                              className={`flex items-center justify-center rounded border border-dashed text-[9px] font-mono ${mutedText} border-slate-700/60`}
                            >
                              89–102
                            </div>
                          );
                        }

                        const cell = mainGridMap.get(`${period}-${group}`);
                        if (!cell) return <div key={`empty-${period}-${group}`} />;

                        const active = cell.z === selectedZ;
                        const matched = matchesFilter(cell);
                        return (
                          <button
                            key={cell.z}
                            type="button"
                            onClick={() => handleSelectElement(cell.z)}
                            title={`${cell.z}. ${cell.nameVi} (${cell.symbol}) · ${cell.broadClass} · Họ ${cell.block}`}
                            className={`flex flex-col items-start rounded border px-1 py-1 text-left transition-all ${
                              active
                                ? 'border-cyan-400 bg-cyan-500/25 ring-1 ring-cyan-400'
                                : matched
                                  ? isLight
                                    ? 'border-slate-300 bg-slate-50 hover:border-cyan-500'
                                    : 'border-slate-800 bg-[#080F1D] hover:border-cyan-500/60'
                                  : 'border-transparent opacity-20'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between text-[8px] font-mono opacity-75">
                              <span>{cell.z}</span>
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: cell.cpkColor }}
                              />
                            </div>
                            <span className="font-mono text-[11px] font-bold leading-tight">
                              {cell.symbol}
                            </span>
                            <span className="font-mono text-[8px] text-cyan-400/80">
                              {cell.block}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}

                  {/* Lanthanides (57–70) & Actinides (89–102) */}
                  <div className="mt-2 space-y-1 pt-1">
                    {[
                      { label: 'Lantan', list: lanthanides },
                      { label: 'Actini', list: actinides },
                    ].map((row) => (
                      <div key={row.label} className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
                        <div
                          className={`col-span-4 flex items-center justify-end pr-2 font-mono text-[10px] ${mutedText}`}
                        >
                          {row.label}:
                        </div>
                        {row.list.map((cell) => {
                          const active = cell.z === selectedZ;
                          const matched = matchesFilter(cell);
                          return (
                            <button
                              key={cell.z}
                              type="button"
                              onClick={() => handleSelectElement(cell.z)}
                              title={`${cell.z}. ${cell.nameVi} (${cell.symbol}) · ${cell.subgroupVi}`}
                              className={`flex flex-col items-start rounded border px-1 py-1 text-left transition-all ${
                                active
                                  ? 'border-cyan-400 bg-cyan-500/25 ring-1 ring-cyan-400'
                                  : matched
                                    ? isLight
                                      ? 'border-slate-300 bg-slate-50 hover:border-cyan-500'
                                      : 'border-slate-800 bg-[#080F1D] hover:border-cyan-500/60'
                                    : 'border-transparent opacity-20'
                              }`}
                            >
                              <span className="text-[8px] font-mono opacity-75">{cell.z}</span>
                              <span className="font-mono text-[11px] font-bold leading-tight">
                                {cell.symbol}
                              </span>
                              <span className="font-mono text-[8px] text-emerald-400/80">
                                {cell.block}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Main 3-Column Atomic Lab Workspace */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)_360px]">
          {/* LEFT: Element Identity, p/n/e Particles & Isotope Switcher */}
          <section className={`flex flex-col gap-3 rounded-xl border p-3.5 ${panelBg}`}>
            <div className={`rounded-lg border p-3 ${subBox}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/30 font-mono text-xl font-bold text-slate-950 shadow-sm"
                    style={{ backgroundColor: element.cpkColor }}
                  >
                    {element.symbol}
                  </div>
                  <div>
                    <div className="font-mono text-xs text-cyan-400">
                      Z = {element.z} · Chu kỳ {element.period} · Nhóm {element.groupLabelVi}
                    </div>
                    <h1 className="text-base font-bold leading-tight">{element.nameVi}</h1>
                    <p className={`text-[11px] ${mutedText}`}>{element.nameEn}</p>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span
                  className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${CLASS_BADGE_STYLE[element.broadClass]}`}
                >
                  {element.broadClass}
                </span>
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${BLOCK_BADGE_STYLE[element.block]}`}
                >
                  Họ {element.block}
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[10.5px] ${
                    isLight ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-300'
                  }`}
                >
                  {element.subgroupVi}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/40 pt-2.5 font-mono text-[11px]">
                <div>
                  <span className={`block text-[10px] ${mutedText}`}>Nguyên tử khối</span>
                  <span>{element.atomicMass} u</span>
                </div>
                <div>
                  <span className={`block text-[10px] ${mutedText}`}>Độ âm điện (Pauling)</span>
                  <span className={element.electronegativity ? 'text-cyan-400 font-semibold' : ''}>
                    {element.electronegativity !== undefined ? element.electronegativity.toFixed(2) : '— (Khí hiếm)'}
                  </span>
                </div>
                <div>
                  <span className={`block text-[10px] ${mutedText}`}>Chu kỳ / Nhóm</span>
                  <span>CK {element.period} · Nhóm {element.groupLabelVi}</span>
                </div>
                <div>
                  <span className={`block text-[10px] ${mutedText}`}>Electron lớp ngoài</span>
                  <span>{element.valenceElectrons} e⁻ hoá trị</span>
                </div>
              </div>
            </div>

            {/* Ion / Cation / Anion Formation Selector */}
            <div className={`rounded-lg border p-3 ${subBox}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  Ion / Cation tạo thành
                </span>
                <span className="font-mono text-[10.5px] text-cyan-300">{netChargeLabel}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCharge(0)}
                  className={`rounded border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    selectedCharge === 0
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                      : isLight
                        ? 'border-slate-300 bg-white text-slate-700'
                        : 'border-slate-700 bg-[#0B1220] text-slate-300'
                  }`}
                >
                  {element.symbol} (0)
                </button>
                {element.commonIons.map((ion) => (
                  <button
                    key={ion.formula}
                    type="button"
                    onClick={() => setSelectedCharge(ion.charge)}
                    className={`rounded border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      selectedCharge === ion.charge
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                        : ion.kind === 'Cation'
                          ? isLight
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                          : isLight
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {ion.formula} ({ion.kind})
                  </button>
                ))}
              </div>
              <p className={`mt-2 text-[11px] leading-relaxed ${mutedText}`}>
                {activeIonSpec
                  ? activeIonSpec.noteVi
                  : element.commonIons.length === 0
                    ? 'Lớp vỏ ngoài bão hoà (khí hiếm), rất trơ và không có xu hướng tạo ion bền.'
                    : 'Chọn ion ở trên để xem cấu hình electron và mô hình Bohr thay đổi tương ứng.'}
              </p>
            </div>

            {/* Subatomic Particles Count (p, n, e) */}
            <div className={`rounded-lg border p-3 ${subBox}`}>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                Hạt cơ bản ({speciesDisplaySymbol})
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono">
                <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2">
                  <div className="text-[10px] text-red-300">Proton (p⁺)</div>
                  <div className="text-base font-bold text-red-400">{isotope.protons}</div>
                </div>
                <div className="rounded-lg border border-slate-500/35 bg-slate-500/10 p-2">
                  <div className="text-[10px] text-slate-300">Neutron (n⁰)</div>
                  <div className="text-base font-bold">{isotope.neutrons}</div>
                </div>
                <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 p-2">
                  <div className="text-[10px] text-cyan-300">Electron (e⁻)</div>
                  <div className="text-base font-bold text-cyan-400">{ionConfig.electronCount}</div>
                </div>
              </div>
              <div className={`mt-2 flex justify-between font-mono text-[11px] ${mutedText}`}>
                <span>Số khối A = {isotope.massNumber}</span>
                <span>Điện tích hạt nhân: +{isotope.protons}</span>
              </div>
            </div>

            {/* Isotope Selector */}
            <div className={`flex flex-1 flex-col rounded-lg border p-3 ${subBox}`}>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                Đồng vị của {element.nameVi} ({element.isotopes.length})
              </span>
              <div className="mt-2 space-y-1.5">
                {element.isotopes.map((iso, idx) => {
                  const active = idx === selectedIsotopeIdx;
                  return (
                    <button
                      key={iso.massNumber}
                      type="button"
                      onClick={() => setSelectedIsotopeIdx(idx)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : isLight
                            ? 'border-slate-200 bg-white hover:border-cyan-400'
                            : 'border-slate-800 bg-[#0B1220] hover:border-cyan-500/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{iso.nameVi}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            iso.stable
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {iso.stable ? 'Bền' : 'Phóng xạ'}
                        </span>
                      </div>
                      <div className={`mt-1 flex items-center justify-between text-[10.5px] ${mutedText}`}>
                        <span>n = {iso.neutrons}</span>
                        <span>{iso.abundanceOrHalfLife}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* CENTER: Interactive 2D / 3D Atomic Structure Viewport */}
          <section className="flex flex-col gap-3">
            {viewDim === '2d' ? (
              <Atom2DViewer
                element={element}
                isotope={isotope}
                isLight={isLight}
                shellsOverride={ionConfig.shells}
                electronCountOverride={ionConfig.electronCount}
                speciesLabelOverride={speciesDisplaySymbol}
              />
            ) : (
              <Atom3DViewer
                element={element}
                isotope={isotope}
                isLight={isLight}
                shellsOverride={ionConfig.shells}
              />
            )}
          </section>

          {/* RIGHT: Electron Subshells, s/p/d/f Block, Orbital Boxes & Nuclear Radiation */}
          <aside className={`flex flex-col gap-3 rounded-xl border p-3.5 ${panelBg}`}>
            {/* Electron Configuration & Shells */}
            <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Phân lớp ({activeIonSpec ? activeIonSpec.formula : element.symbol})</span>
                </span>
                <span className="font-mono text-[11px] text-cyan-300">
                  {ionConfig.shells.length} lớp
                </span>
              </div>

              <div className="mt-2.5 space-y-1.5">
                <div>
                  <span className={`text-[10.5px] ${mutedText}`}>Cấu hình viết gọn:</span>
                  <div className="mt-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-xs font-bold text-cyan-300">
                    {ionConfig.configShorthand}
                  </div>
                </div>
                <div>
                  <span className={`text-[10.5px] ${mutedText}`}>Cấu hình đầy đủ:</span>
                  <div className={`mt-0.5 break-words font-mono text-[11px] leading-relaxed ${mutedText}`}>
                    {ionConfig.configFull}
                  </div>
                </div>
              </div>

              {/* Shell Distribution K, L, M... */}
              <div className="mt-3 border-t border-slate-700/40 pt-2.5">
                <span className={`text-[10.5px] font-medium ${mutedText}`}>
                  Số electron theo từng lớp (K → Q):
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ionConfig.shells.map((cnt, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-slate-700/60 bg-slate-900/40 px-2 py-1 font-mono text-[11px]"
                    >
                      <span className="text-cyan-400">{SHELL_LETTERS[idx]}:</span> {cnt}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Orbital Boxes (Hund's Rule) for Outer Subshells */}
            <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                Ô lượng tử phân lớp ngoài cùng
              </span>
              <p className={`mt-1 text-[10.5px] ${mutedText}`}>
                Electron cuối điền vào phân lớp thuộc <strong>họ {element.block}</strong>.
              </p>
              <div className="mt-2.5 space-y-2">
                {outerSubshells.map((sub) => {
                  const boxes = buildHundOrbitalBoxes(sub);
                  return (
                    <div key={sub.label} className="flex items-center justify-between gap-2">
                      <span className="w-10 font-mono text-xs font-semibold text-cyan-300">
                        {sub.label}
                        <sup>{sub.count}</sup>
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {boxes.map((bx, bIdx) => (
                          <div
                            key={bIdx}
                            className={`flex h-6 w-7 items-center justify-center rounded border font-mono text-[11px] ${
                              isLight
                                ? 'border-slate-300 bg-white text-slate-900'
                                : 'border-slate-700 bg-[#0B1220] text-cyan-200'
                            }`}
                          >
                            <span>{bx.up ? '↑' : ''}</span>
                            <span className="text-amber-300">{bx.down ? '↓' : ''}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Nuclear Radiation & Decay Panel */}
            <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  <Radio className="h-3.5 w-3.5" />
                  <span>Bức xạ hạt nhân</span>
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    isotope.stable
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {isotope.radiationLabel}
                </span>
              </div>

              <div className="mt-2 space-y-1.5 text-[11px]">
                <div className={mutedText}>
                  Độ phổ biến / Chu kỳ bán rã:{' '}
                  <strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>
                    {isotope.abundanceOrHalfLife}
                  </strong>
                </div>
                <div
                  className={`rounded border px-2.5 py-2 font-mono text-[11px] leading-relaxed ${
                    isotope.stable
                      ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {isotope.decayNote}
                </div>

                {isotope.decayDaughter && (
                  <div className="mt-2 space-y-1.5 rounded border border-cyan-500/30 bg-cyan-500/5 p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-400">
                      Nguyên tử tạo thành sau phân rã
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-xs">
                      <span className="font-bold text-cyan-300">
                        {isotope.decayDaughter.symbol} ({isotope.decayDaughter.nameVi})
                      </span>
                      <span className={mutedText}>Z = {isotope.decayDaughter.z}</span>
                    </div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Hạt phát ra: <strong>{isotope.decayDaughter.emittedParticle}</strong>
                    </div>
                    {isotope.decayDaughter.secondaryNote && (
                      <p className={`text-[10.5px] ${mutedText}`}>
                        {isotope.decayDaughter.secondaryNote}
                      </p>
                    )}
                    {isotope.decayDaughter.z !== element.z && (
                      <button
                        type="button"
                        onClick={() => handleSelectElement(isotope.decayDaughter!.z)}
                        className="mt-1 inline-flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25"
                      >
                        <span>Xem nguyên tử sản phẩm ({isotope.decayDaughter.symbol})</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
                {isotope.radiationKind !== 'none' && isotope.radiationKind !== 'sf' && (
                  <a
                    href={`#/chemistry/radiation?particle=${encodeURIComponent(isotope.radiationKind)}`}
                    className="mt-2 inline-flex items-center gap-1.5 rounded border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Radio className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Mô phỏng tương tác bức xạ ({isotope.radiationLabel}) trong R04</span>
                    <ArrowRight className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
