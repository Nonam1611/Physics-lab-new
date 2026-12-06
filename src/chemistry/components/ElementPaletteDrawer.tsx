import { useMemo, useState } from 'react';
import {
  Atom,
  ChevronDown,
  ChevronUp,
  Eraser,
  GitBranchPlus,
  Layers,
  Magnet,
  Minus,
  Plus,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { ELEMENT_PALETTE_LIST, getElementBySymbol } from '../elements';
import { FUNCTIONAL_FRAGMENTS, type FunctionalFragmentTemplate } from '../builderEngine';
import { VERIFIED_MOLECULE_PRESETS } from '../presets';
import type { MoleculeData } from '../types';

const ROMAN_VALENCE: Record<number, string> = {
  0: '0',
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
  7: 'VII',
};

interface ElementPaletteDrawerProps {
  isLight: boolean;
  activeMolecule: MoleculeData | null;
  liveFormula: string;
  autoBondOnDrag: boolean;
  onToggleAutoBondOnDrag: (next: boolean) => void;
  onAddElement: (symbol: string, quantity: number, startFresh: boolean) => void;
  onGraftFragment: (fragment: FunctionalFragmentTemplate) => void;
  onGraftPreset: (preset: MoleculeData) => void;
  onSaturateHydrogens: () => void;
  onRelaxGeometry: () => void;
  onClearScene: () => void;
}

export function ElementPaletteDrawer({
  isLight,
  activeMolecule,
  liveFormula,
  autoBondOnDrag,
  onToggleAutoBondOnDrag,
  onAddElement,
  onGraftFragment,
  onGraftPreset,
  onSaturateHydrogens,
  onRelaxGeometry,
  onClearScene,
}: ElementPaletteDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState('C');
  const [quantity, setQuantity] = useState(1);
  const [elementSearch, setElementSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [graftPresetId, setGraftPresetId] = useState(VERIFIED_MOLECULE_PRESETS[0]?.id ?? '');

  const selectedEl = getElementBySymbol(selectedSymbol);

  const filteredElements = useMemo(() => {
    const q = elementSearch.trim().toLowerCase();
    return ELEMENT_PALETTE_LIST.filter((el) => {
      if (categoryFilter === 'nonmetal' && el.categoryVi !== 'Phi kim' && el.categoryVi !== 'Halogen') {
        return false;
      }
      if (
        categoryFilter === 'alkali' &&
        el.categoryVi !== 'Kim loại kiềm' &&
        el.categoryVi !== 'Kim loại kiềm thổ'
      ) {
        return false;
      }
      if (categoryFilter === 'transition' && el.categoryVi !== 'Kim loại chuyển tiếp') {
        return false;
      }
      if (
        categoryFilter === 'metalloid_post' &&
        el.categoryVi !== 'Á kim' &&
        el.categoryVi !== 'Kim loại yếu'
      ) {
        return false;
      }
      if (categoryFilter === 'lanthanide' && el.categoryVi !== 'Họ Lantan') {
        return false;
      }
      if (!q) return true;
      return (
        el.symbol.toLowerCase().includes(q) ||
        el.nameVi.toLowerCase().includes(q) ||
        el.nameEn.toLowerCase().includes(q) ||
        String(el.atomicNumber) === q
      );
    });
  }, [elementSearch, categoryFilter]);

  const panelClass = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/25 bg-[#0B1220] text-slate-100';
  const subBoxClass = isLight
    ? 'border-slate-200 bg-slate-50'
    : 'border-slate-800 bg-[#070D19]';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const adjustQty = (delta: number) => {
    setQuantity((prev) => Math.max(1, Math.min(12, prev + delta)));
  };

  return (
    <section className={`rounded-xl border transition-all ${panelClass}`}>
      {/* Compact Collapsible Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              expanded
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                : isLight
                  ? 'border-cyan-600/40 bg-cyan-50 text-cyan-800 hover:bg-cyan-100'
                  : 'border-cyan-500/40 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-500/20'
            }`}
          >
            <Atom className="h-4 w-4" />
            <span>Bảng nguyên tố &amp; Ghép phân tử 3D</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${subBoxClass}`}
          >
            <span className={`text-[11px] ${mutedText}`}>CTPT hiện tại:</span>
            <span className="font-mono font-bold text-cyan-400">
              {activeMolecule && activeMolecule.atoms.length > 0 ? liveFormula : 'Trống'}
            </span>
            {activeMolecule && activeMolecule.atoms.length > 0 && (
              <span className={`font-mono text-[11px] ${mutedText}`}>
                · {activeMolecule.atoms.length} ng.tử · {activeMolecule.bonds.length} liên kết
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
              autoBondOnDrag
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : isLight
                  ? 'border-slate-300 text-slate-600'
                  : 'border-slate-700 text-slate-400'
            }`}
          >
            <input
              type="checkbox"
              checked={autoBondOnDrag}
              onChange={(e) => onToggleAutoBondOnDrag(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            <Magnet className="h-3.5 w-3.5" />
            <span>Tự động nối khi kéo gần</span>
          </label>

          {activeMolecule && activeMolecule.atoms.length > 0 && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onSaturateHydrogens}
                title="Tự động điền nguyên tử Hydro vào các liên kết hoá trị còn trống"
                className={`h-7 text-[11px] ${
                  isLight
                    ? 'border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/15'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>Bổ sung H</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRelaxGeometry}
                title="Cân bằng độ dài liên kết và góc VSEPR 3D"
                className={`h-7 text-[11px] ${
                  isLight
                    ? 'border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/15'
                }`}
              >
                <Wand2 className="h-3 w-3" />
                <span>Cân bằng 3D</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Expanded Periodic Element Palette + Grafting Controls */}
      {expanded && (
        <div className="space-y-3.5 border-t border-slate-700/30 px-3.5 pb-3.5 pt-3">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left: CPK Periodic Element Tiles */}
            <div className={`rounded-lg border p-3 ${subBoxClass}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Bảng nguyên tố bền ({ELEMENT_PALETTE_LIST.length} nguyên tố · Z=1–83)
                  </span>
                  <p className={`text-[10px] ${mutedText}`}>
                    Đã loại trừ khí hiếm (He, Ne, Ar, Kr, Xe) &amp; nguyên tố phóng xạ không bền (Tc, Pm, Z≥84)
                  </p>
                </div>
                <div className="relative">
                  <Search className={`pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 ${mutedText}`} />
                  <input
                    type="text"
                    value={elementSearch}
                    onChange={(e) => setElementSearch(e.target.value)}
                    placeholder="Tìm Fe, Sắt, Au, 26..."
                    className={`h-7 w-44 rounded-md border pl-7 pr-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-slate-700 bg-[#0B1220] text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div className="mb-2 flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: `Tất cả (${ELEMENT_PALETTE_LIST.length})` },
                    { id: 'nonmetal', label: 'Phi kim & Halogen' },
                    { id: 'alkali', label: 'Kiềm & Kiềm thổ' },
                    { id: 'transition', label: 'Kim loại chuyển tiếp' },
                    { id: 'metalloid_post', label: 'Á kim & KL yếu' },
                    { id: 'lanthanide', label: 'Họ Lantan' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                      categoryFilter === cat.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                        : isLight
                          ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          : 'border-slate-700 bg-[#0B1220] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid max-h-[255px] grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6 md:grid-cols-8 xl:grid-cols-11">
                {filteredElements.map((el) => {
                  const active = selectedSymbol === el.symbol;
                  const valenceRoman = el.allowedValences
                    .map((v) => ROMAN_VALENCE[v] ?? String(v))
                    .slice(0, 2)
                    .join('/');
                  return (
                    <button
                      key={el.symbol}
                      type="button"
                      onClick={() => setSelectedSymbol(el.symbol)}
                      title={`${el.nameVi} (Z=${el.atomicNumber}) · Hoá trị ${valenceRoman}`}
                      className={`group flex flex-col items-start rounded-lg border p-1.5 text-left transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 ring-1 ring-cyan-400/50'
                          : isLight
                            ? 'border-slate-200 bg-white hover:border-cyan-500/60 hover:bg-slate-100'
                            : 'border-slate-800 bg-[#0B1220] hover:border-cyan-500/45 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between text-[9px] font-mono opacity-75">
                        <span>{el.atomicNumber}</span>
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/40"
                          style={{ backgroundColor: el.cpkColor }}
                        />
                      </div>
                      <span className="mt-0.5 font-mono text-sm font-bold leading-none">
                        {el.symbol}
                      </span>
                      <span className={`mt-0.5 w-full truncate text-[9px] ${mutedText}`}>
                        {el.nameVi}
                      </span>
                      <span className="mt-0.5 font-mono text-[8.5px] text-cyan-400/90">
                        HT {valenceRoman}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Quantity Control, Add-to-3D, Functional Group Grafting */}
            <div className="flex flex-col gap-2.5">
              <div className={`rounded-lg border p-3 ${subBoxClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-5 w-5 rounded-full border border-white/40 shadow-sm"
                      style={{ backgroundColor: selectedEl.cpkColor }}
                    />
                    <div>
                      <div className="text-xs font-bold">
                        {selectedEl.nameVi} ({selectedEl.symbol})
                      </div>
                      <div className={`text-[10px] ${mutedText}`}>
                        Z = {selectedEl.atomicNumber} · {selectedEl.categoryVi} · Hoá trị chuẩn:{' '}
                        {selectedEl.standardValence}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">Số lượng thêm:</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustQty(-1)}
                      aria-label="Giảm số lượng"
                      className={`flex h-7 w-7 items-center justify-center rounded border ${
                        isLight
                          ? 'border-slate-300 bg-white hover:bg-slate-100'
                          : 'border-slate-700 bg-[#0B1220] hover:bg-slate-800'
                      }`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          setQuantity(Math.max(1, Math.min(12, Math.floor(val))));
                        }
                      }}
                      className={`h-7 w-12 rounded border text-center font-mono text-xs font-bold focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-900'
                          : 'border-slate-700 bg-[#0B1220] text-cyan-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustQty(1)}
                      aria-label="Tăng số lượng"
                      className={`flex h-7 w-7 items-center justify-center rounded border ${
                        isLight
                          ? 'border-slate-300 bg-white hover:bg-slate-100'
                          : 'border-slate-700 bg-[#0B1220] hover:bg-slate-800'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    onClick={() => onAddElement(selectedSymbol, quantity, false)}
                    className="h-8 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      Thêm {quantity} {selectedSymbol} vào 3D
                    </span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onAddElement(selectedSymbol, quantity, true)}
                    className={`h-8 text-xs ${
                      isLight
                        ? 'border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/15'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>Tạo mới trống</span>
                  </Button>
                </div>
              </div>

              {/* Functional Group & Molecule Grafting */}
              <div className={`rounded-lg border p-3 ${subBoxClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    <GitBranchPlus className="h-3.5 w-3.5" />
                    <span>Ghép nhóm chức / phân tử</span>
                  </span>
                  {activeMolecule && activeMolecule.atoms.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearScene}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Xoá sạch 3D
                    </button>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {FUNCTIONAL_FRAGMENTS.map((frag) => (
                    <button
                      key={frag.id}
                      type="button"
                      onClick={() => onGraftFragment(frag)}
                      title={frag.description}
                      className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-800 hover:border-cyan-500 hover:bg-cyan-50'
                          : 'border-slate-700 bg-[#0B1220] text-cyan-200 hover:border-cyan-400 hover:bg-cyan-500/15'
                      }`}
                    >
                      + {frag.formula}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 flex items-center gap-1.5">
                  <select
                    value={graftPresetId}
                    onChange={(e) => setGraftPresetId(e.target.value)}
                    className={`h-8 flex-1 rounded-md border px-2 text-[11px] ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-slate-700 bg-[#0B1220] text-slate-200'
                    }`}
                  >
                    {VERIFIED_MOLECULE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.formula})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const found = VERIFIED_MOLECULE_PRESETS.find((p) => p.id === graftPresetId);
                      if (found) onGraftPreset(found);
                    }}
                    className={`h-8 shrink-0 text-[11px] ${
                      isLight
                        ? 'border-slate-300 text-slate-800'
                        : 'border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/15'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Ghép vào 3D</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
