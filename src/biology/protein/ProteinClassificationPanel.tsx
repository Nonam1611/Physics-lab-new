import { useEffect, useMemo, useState } from 'react';
import { Filter, Layers, Loader2, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { CURATED_PROTEIN_LIBRARY } from './proteinLibrary';
import {
  CONJUGATED_SUBTYPE_LABELS,
  FUNCTIONAL_CATEGORY_LABELS,
  PROTEIN_BIOLOGY_CATALOG,
} from './proteinBiologyCatalog';
import { fetchInterProSummary, type ClientInterProEntry } from './proteinDataClient';
import type {
  ChemicalCompositionKind,
  ConjugatedSubtype,
  ProteinFunctionalCategory,
  ProteinRecord,
  ProteinShapeClass,
} from './proteinTypes';

interface ProteinClassificationPanelProps {
  activeRecord: ProteinRecord;
  onLoadPdb: (pdbId: string) => void;
}

const SHAPE_LABELS: Record<ProteinShapeClass, { vi: string; en: string; descVi: string; descEn: string }> = {
  globular: {
    vi: 'Protein Hình cầu (Globular)',
    en: 'Globular Proteins',
    descVi: 'Chuỗi polypeptide cuộn nén gọn dạng cầu với lõi kỵ nước bên trong và bề mặt phân cực tan trong nước.',
    descEn: 'Compact spherical fold burying hydrophobic core residues and exposing polar surfaces to solvent.',
  },
  fibrous: {
    vi: 'Protein Sợi (Fibrous)',
    en: 'Fibrous Proteins',
    descVi: 'Cấu trúc kéo dài lặp lại đều đặn tạo bó sợi chịu lực cơ học cao và thường không tan (ví dụ Collagen).',
    descEn: 'Elongated repetitive rods/helices forming insoluble tensile filaments and structural scaffolds.',
  },
  membrane: {
    vi: 'Protein Màng (Membrane)',
    en: 'Membrane Proteins',
    descVi: 'Gắn hoặc xuyên qua lớp kép phospholipid với bề mặt vòng kỵ nước tiếp xúc đuôi axit béo của màng.',
    descEn: 'Embedded in or spanning phospholipid bilayers with hydrophobic transmembrane helices or barrels.',
  },
};

export function ProteinClassificationPanel({
  activeRecord,
  onLoadPdb,
}: ProteinClassificationPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [shapeFilter, setShapeFilter] = useState<'all' | ProteinShapeClass>('all');
  const [funcFilter, setFuncFilter] = useState<'all' | ProteinFunctionalCategory>('all');
  const [compFilter, setCompFilter] = useState<'all' | ChemicalCompositionKind>('all');
  const [subtypeFilter, setSubtypeFilter] = useState<'all' | ConjugatedSubtype>('all');
  const [query, setQuery] = useState('');

  const [liveInterPro, setLiveInterPro] = useState<ClientInterProEntry[] | null>(null);
  const [interproLoading, setInterproLoading] = useState(false);
  const [interproError, setInterproError] = useState<string | null>(null);

  const activeBio = activeRecord.pdbId ? PROTEIN_BIOLOGY_CATALOG[activeRecord.pdbId.toUpperCase()] : undefined;

  useEffect(() => {
    const acc = activeRecord.uniprotAccession;
    if (!acc) {
      setLiveInterPro(null);
      setInterproError(null);
      return;
    }
    let cancelled = false;
    setInterproLoading(true);
    setInterproError(null);
    fetchInterProSummary(acc)
      .then((res) => {
        if (!cancelled) {
          setLiveInterPro(res.entries);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLiveInterPro(null);
          setInterproError(err instanceof Error ? err.message : 'InterPro unavailable');
        }
      })
      .finally(() => {
        if (!cancelled) setInterproLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRecord.uniprotAccession]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_PROTEIN_LIBRARY.filter((entry) => {
      const bio = PROTEIN_BIOLOGY_CATALOG[entry.pdbId];
      if (!bio) return false;
      if (shapeFilter !== 'all' && bio.shapeClass !== shapeFilter) return false;
      if (funcFilter !== 'all' && !bio.functionalCategories.includes(funcFilter)) return false;
      if (compFilter !== 'all' && bio.compositionKind !== compFilter) return false;
      if (subtypeFilter !== 'all' && !bio.conjugatedSubtypes.includes(subtypeFilter)) return false;
      if (q) {
        const hay = `${entry.pdbId} ${entry.nameEn} ${entry.nameVi} ${entry.organism} ${bio.interproAnnotations.map((i) => `${i.accession} ${i.name}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shapeFilter, funcFilter, compFilter, subtypeFilter, query]);

  const shapeCounts = useMemo(() => {
    const counts: Record<ProteinShapeClass, number> = { globular: 0, fibrous: 0, membrane: 0 };
    for (const e of CURATED_PROTEIN_LIBRARY) {
      const b = PROTEIN_BIOLOGY_CATALOG[e.pdbId];
      if (b) counts[b.shapeClass]++;
    }
    return counts;
  }, []);

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'P2.1 · Protein Classification System (Shape · Function · Chemical · InterPro)'
              : 'P2.1 · Hệ thống Phân loại Protein (Hình dạng · Chức năng · Hóa học · InterPro)'}
          </span>
        </div>
        <div className="font-mono text-[10.5px] text-slate-400">
          {isEn
            ? `Active: ${activeRecord.pdbId || activeRecord.structureModelId} · ${filteredEntries.length}/${CURATED_PROTEIN_LIBRARY.length} matched`
            : `Đang mở: ${activeRecord.pdbId || activeRecord.structureModelId} · ${filteredEntries.length}/${CURATED_PROTEIN_LIBRARY.length} khớp bộ lọc`}
        </div>
      </div>

      {/* Section A: Shape & Structural Organization + Comparison */}
      <div className="grid gap-3 md:grid-cols-3">
        {(['globular', 'fibrous', 'membrane'] as const).map((shape) => {
          const info = SHAPE_LABELS[shape];
          const selected = shapeFilter === shape;
          const isActiveShape = activeBio?.shapeClass === shape;
          return (
            <button
              key={shape}
              type="button"
              onClick={() => setShapeFilter(selected ? 'all' : shape)}
              className={`rounded-lg border p-3 text-left transition-colors ${
                selected
                  ? 'border-cyan-400 bg-cyan-500/15 text-slate-50'
                  : isActiveShape
                    ? 'border-emerald-400/70 bg-emerald-500/10 text-slate-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className={isActiveShape ? 'text-emerald-300' : 'text-cyan-300'}>
                  {shape.toUpperCase()} · {shapeCounts[shape]} models
                </span>
                {isActiveShape && (
                  <span className="text-emerald-400">{isEn ? 'CURRENT' : 'HIỆN TẠI'}</span>
                )}
              </div>
              <div className="mt-1 text-xs font-semibold">{isEn ? info.en : info.vi}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {isEn ? info.descEn : info.descVi}
              </p>
            </button>
          );
        })}
      </div>

      {/* Section B & C: 11 Functional Categories + Chemical Composition Filters */}
      <div className="grid gap-3 lg:grid-cols-[1.45fr_1fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
              {isEn
                ? 'Functional Categories (Multi-label supported)'
                : 'Phân loại Theo Chức năng Sinh học (Hỗ trợ đa vai trò)'}
            </span>
            {funcFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setFuncFilter('all')}
                className="font-mono text-[10px] text-slate-400 hover:text-cyan-300"
              >
                {isEn ? 'Reset' : 'Hiện tất cả'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {(Object.keys(FUNCTIONAL_CATEGORY_LABELS) as ProteinFunctionalCategory[]).map((cat) => {
              const lbl = FUNCTIONAL_CATEGORY_LABELS[cat];
              const isMatchedActive = activeBio?.functionalCategories.includes(cat);
              const isSel = funcFilter === cat;
              const count = CURATED_PROTEIN_LIBRARY.filter((e) =>
                PROTEIN_BIOLOGY_CATALOG[e.pdbId]?.functionalCategories.includes(cat)
              ).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFuncFilter(isSel ? 'all' : cat)}
                  className={`rounded border px-2 py-1.5 text-left transition-colors ${
                    isSel
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-50'
                      : isMatchedActive
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
                    <span className="truncate">{isEn ? lbl.en.replace(' Proteins', '') : lbl.vi.replace('Protein ', '')}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">{count}</span>
                  </div>
                </button>
              );
            })}
          </div>
          {funcFilter !== 'all' && (
            <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-300">
              <span className="font-semibold text-cyan-300">
                {isEn ? FUNCTIONAL_CATEGORY_LABELS[funcFilter].en : FUNCTIONAL_CATEGORY_LABELS[funcFilter].vi}:{' '}
              </span>
              {isEn ? FUNCTIONAL_CATEGORY_LABELS[funcFilter].noteEn : FUNCTIONAL_CATEGORY_LABELS[funcFilter].noteVi}
            </div>
          )}
        </div>

        {/* Chemical Composition */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-amber-300">
            {isEn
              ? 'Chemical Composition (Simple vs. Conjugated)'
              : 'Thành phần Hóa học (Thuần vs. Liên hợp)'}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['all', isEn ? 'All' : 'Tất cả'],
                ['simple', isEn ? 'Simple' : 'Thuần'],
                ['conjugated', isEn ? 'Conjugated' : 'Liên hợp'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setCompFilter(val);
                  if (val === 'simple') setSubtypeFilter('all');
                }}
                className={`rounded border px-2 py-1 text-[11px] font-medium ${
                  compFilter === val
                    ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                    : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(CONJUGATED_SUBTYPE_LABELS) as ConjugatedSubtype[]).map((sub) => {
              const info = CONJUGATED_SUBTYPE_LABELS[sub];
              const isSel = subtypeFilter === sub;
              const activeHas = activeBio?.conjugatedSubtypes.includes(sub);
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    setSubtypeFilter(isSel ? 'all' : sub);
                    if (!isSel) setCompFilter('conjugated');
                  }}
                  className={`rounded border px-2 py-1 text-left text-[10.5px] ${
                    isSel
                      ? 'border-amber-400 bg-amber-500/20 text-amber-50'
                      : activeHas
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {isEn ? info.en : info.vi}
                </button>
              );
            })}
          </div>

          {activeBio && (
            <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-300">
              <div className="font-mono text-[10px] text-emerald-300">
                {isEn ? 'ACTIVE PROSTHETIC / COFACTOR:' : 'THÀNH PHẦN PHI PROTEIN HIỆN TẠI:'}
              </div>
              <p className="mt-0.5 text-slate-300">
                {isEn ? activeBio.prostheticGroupsEn : activeBio.prostheticGroupsVi}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Section D: InterPro Evolutionary Families, Domains, Repeats & Live Query */}
      <div className="grid gap-3 lg:grid-cols-[1.1fr_1.4fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? 'InterPro Families, Domains & Motifs'
                  : 'Phân loại Tiến hóa InterPro (Họ · Miền · Motif)'}
              </span>
            </div>
            {interproLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />}
          </div>

          {activeBio && activeBio.interproAnnotations.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[10px] text-slate-500">
                CURATED INTERPRO REFERENCE ({activeRecord.uniprotAccession || activeRecord.pdbId})
              </div>
              {activeBio.interproAnnotations.map((ip) => (
                <div
                  key={ip.accession}
                  className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-violet-300">{ip.accession}</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-slate-100">{ip.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {ip.type.replace(/_/g, ' ')}
                    {ip.range ? ` (${ip.range})` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          {liveInterPro && liveInterPro.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-800">
              <div className="font-mono text-[10px] text-emerald-400">
                LIVE EBI INTERPRO API ({activeRecord.uniprotAccession} · {liveInterPro.length} entries)
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {liveInterPro.slice(0, 10).map((item) => (
                  <div
                    key={`${item.accession}_${item.type}`}
                    className="rounded border border-slate-800/80 bg-[#0A1224] px-2.5 py-1 text-[10.5px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-cyan-300">{item.accession}</span>
                      <span className="font-mono text-[9.5px] text-slate-400">
                        {item.type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-slate-200 truncate">{item.name}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {interproError && !liveInterPro && (
            <div className="text-[10.5px] text-slate-400">
              {isEn ? 'Live InterPro lookup offline — showing curated InterPro signatures.' : 'Đang dùng chữ ký InterPro chuẩn hóa cục bộ.'}
            </div>
          )}
        </div>

        {/* Filterable Classification Explorer Results */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
              <Filter className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? `Filtered Protein Explorer (${filteredEntries.length})`
                  : `Danh sách Protein sau lọc (${filteredEntries.length})`}
              </span>
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isEn ? 'Filter name, PDB, InterPro...' : 'Lọc tên, mã PDB, InterPro...'}
              className="w-48 rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2 pr-1">
            {filteredEntries.map((entry) => {
              const bio = PROTEIN_BIOLOGY_CATALOG[entry.pdbId];
              const isCurrent = activeRecord.pdbId?.toUpperCase() === entry.pdbId.toUpperCase();
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onLoadPdb(entry.pdbId)}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : 'border-slate-800 bg-[#0A1224] hover:border-emerald-500/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                    <span className="text-emerald-400">{entry.pdbId}</span>
                    <span className="text-slate-400">
                      {bio ? `${bio.shapeClass.toUpperCase()} · ${bio.compositionKind}` : ''}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11.5px] font-semibold text-slate-100 truncate">
                    {isEn ? entry.nameEn : entry.nameVi}
                  </div>
                  {bio && (
                    <div className="mt-1 text-[10px] text-cyan-300 truncate">
                      {bio.functionalCategories
                        .map((fc) =>
                          isEn
                            ? FUNCTIONAL_CATEGORY_LABELS[fc].en.replace(' Proteins', '')
                            : FUNCTIONAL_CATEGORY_LABELS[fc].vi.replace('Protein ', '')
                        )
                        .join(' · ')}
                    </div>
                  )}
                </button>
              );
            })}
            {filteredEntries.length === 0 && (
              <div className="col-span-2 py-6 text-center text-slate-400">
                {isEn
                  ? 'No protein matches all active filters. Clear one filter to view models.'
                  : 'Không có protein nào khớp đồng thời mọi bộ lọc. Hãy bỏ bớt điều kiện lọc.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
