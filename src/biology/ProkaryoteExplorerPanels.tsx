import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  Dna,
  Eye,
  EyeOff,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type {
  AnatomicalPart,
  GramComparisonMode,
  GramStainType,
  OrganismProfile,
  ProkaryoteMorphology,
  ScalePrecisionTag,
  StructureTreeGroupId,
} from './types';

interface ProkaryoteStructureTreeProps {
  organism: OrganismProfile;
  selectedPartId: string;
  visibleParts: Record<string, boolean>;
  morphology: ProkaryoteMorphology;
  gramType: GramStainType;
  gramComparisonMode: GramComparisonMode;
  onSelectAndFocusPart: (partId: string) => void;
  onToggleVisibility: (partId: string) => void;
  onResetAllVisibility: () => void;
}

const TREE_GROUPS: Array<{
  id: StructureTreeGroupId;
  labelVi: string;
  labelEn: string;
  partOrder: string[];
}> = [
  {
    id: 'external',
    labelVi: 'Cấu trúc Bề mặt (External)',
    labelEn: 'External Structures',
    partOrder: ['pili', 'flagellum', 'capsule'],
  },
  {
    id: 'envelope',
    labelVi: 'Vỏ Tế bào (Cell Envelope)',
    labelEn: 'Cell Envelope',
    partOrder: ['outer_membrane', 'peptidoglycan', 'plasma_membrane'],
  },
  {
    id: 'cytoplasm',
    labelVi: 'Tế bào chất (Cytoplasm)',
    labelEn: 'Cytoplasm',
    partOrder: ['cytoplasm', 'ribosomes', 'storage_granules'],
  },
  {
    id: 'genetic',
    labelVi: 'Vùng Di truyền (Genetic Region)',
    labelEn: 'Genetic Region',
    partOrder: ['nucleoid', 'plasmid'],
  },
];

export function ProkaryoteStructureTree({
  organism,
  selectedPartId,
  visibleParts,
  morphology,
  gramType,
  gramComparisonMode,
  onSelectAndFocusPart,
  onToggleVisibility,
  onResetAllVisibility,
}: ProkaryoteStructureTreeProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (gid: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [gid]: !prev[gid] }));
  };

  const partsMap = new Map<string, AnatomicalPart>(organism.parts.map((p) => [p.id, p]));
  const morphologyLabel =
    morphology === 'coccus'
      ? isEn
        ? 'Coccus (Spherical)'
        : 'Cầu khuẩn (Coccus)'
      : morphology === 'spirillum'
        ? isEn
          ? 'Spirillum (Helical)'
          : 'Xoắn khuẩn (Spirillum)'
        : isEn
          ? 'Bacillus (Rod · Primary)'
          : 'Trực khuẩn (Bacillus · Chuẩn)';

  const strainToggleIds = ['pili', 'flagellum', 'plasmid', 'capsule'] as const;

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs">
      {/* Root Node Header */}
      <div className="border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            Structure Explorer Tree
          </div>
          <button
            type="button"
            onClick={onResetAllVisibility}
            className="font-mono text-[10px] text-cyan-300 hover:underline"
          >
            {isEn ? 'Show All' : 'Hiện tất cả'}
          </button>
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-50">
          <Layers className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{isEn ? 'Bacterial Cell (Prokaryote)' : 'Bacterial Cell · Tế bào nhân sơ'}</span>
        </div>
        <div className="mt-1 font-mono text-[10.5px] tabular-nums text-slate-400">
          1–5 µm · {morphologyLabel} ·{' '}
          {gramComparisonMode === 'side_by_side'
            ? isEn
              ? 'Gram+ | Gram− Split'
              : 'Gram+ | Gram− Song song'
            : gramType === 'gram_positive'
              ? 'Gram+'
              : 'Gram−'}
        </div>
        <div className="mt-1 text-[11px] text-emerald-300/90">
          {isEn
            ? 'No nuclear membrane · No membrane-bound organelles'
            : 'Chưa có màng nhân · Không có bào quan có màng'}
        </div>
      </div>

      {/* Exact 4-Group Hierarchical Tree */}
      <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
        {TREE_GROUPS.map((grp) => {
          const isCollapsed = Boolean(collapsedGroups[grp.id]);
          const items = grp.partOrder
            .map((pid) => partsMap.get(pid))
            .filter((p): p is AnatomicalPart => Boolean(p));

          return (
            <div key={grp.id} className="rounded-lg border border-slate-800/90 bg-[#040814]">
              <button
                type="button"
                onClick={() => toggleGroup(grp.id)}
                className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-slate-200 hover:text-emerald-300"
              >
                <span className="flex items-center gap-1.5 text-[11.5px]">
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  <span>{isEn ? grp.labelEn : grp.labelVi}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">{items.length}</span>
              </button>

              {!isCollapsed && (
                <div className="space-y-1 border-t border-slate-800/70 px-2 py-1.5">
                  {items.map((part) => {
                    const isGramPosExcluded =
                      Boolean(part.gramPositiveExclude) &&
                      gramComparisonMode === 'single' &&
                      gramType === 'gram_positive';
                    const isVisible = !isGramPosExcluded && visibleParts[part.id] !== false;
                    const isActive = part.id === selectedPartId;

                    return (
                      <div
                        key={part.id}
                        className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1.5 transition-colors ${
                          isActive
                            ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-50'
                            : isGramPosExcluded
                              ? 'border-slate-900 bg-[#040814]/60 text-slate-500'
                              : 'border-transparent hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectAndFocusPart(part.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="truncate text-[11.5px] font-medium">
                            {isEn ? part.nameEn : part.nameVi}
                          </div>
                          {(part.optionalStrain || isGramPosExcluded) && (
                            <div className="font-mono text-[9.5px] text-slate-400 truncate">
                              {isGramPosExcluded
                                ? isEn
                                  ? 'Excluded in Gram+'
                                  : 'Không có ở Gram+'
                                : isEn
                                  ? 'Conditional / Strain toggle'
                                  : 'Tùy chủng · Bật/tắt'}
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectAndFocusPart(part.id)}
                          title={isEn ? 'Focus camera on structure' : 'Phóng tới cấu trúc'}
                          className="p-1 text-slate-400 hover:text-cyan-300"
                        >
                          <Crosshair className="h-3 w-3" />
                        </button>

                        <button
                          type="button"
                          disabled={isGramPosExcluded}
                          onClick={() => onToggleVisibility(part.id)}
                          aria-label={`Toggle ${part.nameEn}`}
                          className="p-1 text-slate-400 hover:text-emerald-300 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          {isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Conditional Strain Appendage & Feature Toggles */}
      <div className="border-t border-slate-800 pt-2.5">
        <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
          {isEn ? 'Conditional Strain Features' : 'Thành phần tùy chủng (Bật / Tắt)'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {strainToggleIds.map((pid) => {
            const p = partsMap.get(pid);
            if (!p) return null;
            const enabled = visibleParts[pid] !== false;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => onToggleVisibility(pid)}
                className={`rounded border px-2 py-1 text-left font-mono text-[10.5px] transition-colors ${
                  enabled
                    ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200'
                    : 'border-slate-800 bg-[#040814] text-slate-500'
                }`}
              >
                {enabled ? '● ' : '○ '}
                {pid === 'pili'
                  ? 'Pili/Fimbriae'
                  : pid === 'flagellum'
                    ? 'Flagellum'
                    : pid === 'plasmid'
                      ? 'Plasmid'
                      : 'Capsule'}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

interface ScientificInspectorPanelProps {
  organism: OrganismProfile;
  part: AnatomicalPart;
  gramType?: GramStainType;
  gramComparisonMode?: GramComparisonMode;
  onSelectPart: (partId: string) => void;
  onEnterGenomeExplorer: () => void;
}

function getPrecisionLabel(tag: ScalePrecisionTag | undefined, isEn: boolean): string {
  if (tag === 'textbook_reference') {
    return isEn ? '[Textbook Reference]' : '[Tham chiếu SGK]';
  }
  if (tag === 'illustrative') {
    return isEn ? '[Illustrative Scale]' : '[Minh họa tỷ lệ]';
  }
  return isEn ? '[Scientific Estimate]' : '[Ước lượng khoa học]';
}

export function ScientificInspectorPanel({
  organism,
  part,
  gramType = 'gram_negative',
  gramComparisonMode = 'single',
  onSelectPart,
  onEnterGenomeExplorer,
}: ScientificInspectorPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const isProkaryote = organism.id === 'ecoli';
  const isGramPosSingle = isProkaryote && gramComparisonMode === 'single' && gramType === 'gram_positive';
  const isSideBySide = isProkaryote && gramComparisonMode === 'side_by_side';

  const partsMap = new Map<string, AnatomicalPart>(organism.parts.map((p) => [p.id, p]));

  const activeComposition =
    isGramPosSingle && part.gramPositiveCompositionEn
      ? isEn
        ? part.gramPositiveCompositionEn
        : part.gramPositiveCompositionVi
      : isEn
        ? part.compositionEn
        : part.compositionVi;

  const activeFunction =
    isGramPosSingle && part.gramPositiveFunctionEn
      ? isEn
        ? part.gramPositiveFunctionEn
        : part.gramPositiveFunctionVi
      : isEn
        ? part.functionSummaryEn
        : part.functionSummaryVi;

  const activeSize =
    isGramPosSingle && part.gramPositiveSizeEn
      ? isEn
        ? part.gramPositiveSizeEn
        : part.gramPositiveSizeVi
      : (isEn ? part.sizeScaleEn : part.sizeScaleVi) ??
        (isEn ? part.keyFeaturesEn : part.keyFeaturesVi);

  const relatedParts = (part.relatedPartIds ?? [])
    .map((id) => partsMap.get(id))
    .filter((p): p is AnatomicalPart => Boolean(p));

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Scientific Inspector · 9 Fields
          </div>
          <div className="mt-0.5 text-sm font-semibold text-slate-50">
            {isEn ? part.nameEn : part.nameVi}
          </div>
        </div>
        {isProkaryote && (
          <span className="font-mono text-[10.5px] text-emerald-300 shrink-0">
            {isSideBySide ? 'Gram+ | Gram−' : isGramPosSingle ? 'Gram+' : 'Gram−'}
          </span>
        )}
      </div>

      {/* Warning notice if user inspects Outer Membrane while in Gram-Positive mode */}
      {isGramPosSingle && part.gramPositiveExclude && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
          {isEn ? part.gramPositiveNoteEn : part.gramPositiveNoteVi}
        </div>
      )}

      {/* Side-by-Side Gram+ vs Gram- Comparison Summary Card */}
      {(isSideBySide || (isProkaryote && (part.id === 'outer_membrane' || part.id === 'peptidoglycan'))) && (
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5 text-[11px]">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            {isEn ? 'Gram+ vs Gram− Envelope Contrast' : 'Đối chiếu thành Gram dương & Gram âm'}
          </div>
          <div className="text-violet-200">
            <span className="font-semibold">Gram+: </span>
            {isEn
              ? 'Thick multi-layered peptidoglycan (~20–80 nm est.) + teichoic acids · NO outer membrane.'
              : 'Peptidoglycan dày nhiều tầng (~20–80 nm ước lượng) + acid teichoic · KHÔNG có màng ngoài.'}
          </div>
          <div className="text-teal-200">
            <span className="font-semibold">Gram−: </span>
            {isEn
              ? 'Outer membrane (LPS + porins) + thin peptidoglycan (~2–7 nm est.) in periplasm.'
              : 'Màng ngoài (LPS + kênh porin) + lớp peptidoglycan mỏng (~2–7 nm ước lượng) trong khoang chu chất.'}
          </div>
        </div>
      )}

      {/* Exact 9-Field Scientific Inspector Table */}
      <dl className="space-y-2.5 max-h-[450px] overflow-y-auto pr-1 text-[11.5px] leading-relaxed">
        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            01. Structure ID
          </dt>
          <dd className="mt-0.5 font-mono text-[11.5px] text-emerald-300">{part.id}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            02. Scientific Name
          </dt>
          <dd className="mt-0.5 font-medium text-slate-100">{part.nameEn}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            03. {isEn ? 'Vietnamese Name' : 'Tên tiếng Việt'}
          </dt>
          <dd className="mt-0.5 font-medium text-slate-100">{part.nameVi}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            04. {isEn ? 'Geometry / Composition' : 'Hình học & Thành phần hóa học'}
          </dt>
          <dd className="mt-0.5 text-slate-200">{activeComposition}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            05. {isEn ? 'Biological Function' : 'Chức năng sinh học'}
          </dt>
          <dd className="mt-0.5 text-slate-200">{activeFunction}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            06. {isEn ? 'Location' : 'Vị trí giải phẫu'}
          </dt>
          <dd className="mt-0.5 text-slate-200">
            {(isEn ? part.locationEn : part.locationVi) ??
              (isEn ? part.categoryLabelEn : part.categoryLabelVi)}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            <span>07. {isEn ? 'Size / Scale' : 'Kích thước & Tỷ lệ'}</span>
            <span className="text-slate-300 normal-case">
              {getPrecisionLabel(part.scalePrecision, isEn)}
            </span>
          </dt>
          <dd className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-100">{activeSize}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            08. {isEn ? 'Scientific Reference' : 'Tài liệu tham chiếu'}
          </dt>
          <dd className="mt-0.5 text-slate-300">
            {(isEn ? part.scientificRefEn : part.scientificRefVi) ??
              (isEn ? part.molecularNoteEn : part.molecularNoteVi)}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            09. {isEn ? 'Related Structures' : 'Cấu trúc liên quan'}
          </dt>
          <dd className="mt-1.5 flex flex-wrap gap-1.5">
            {relatedParts.length > 0 ? (
              relatedParts.map((rp) => (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => onSelectPart(rp.id)}
                  className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[10.5px] text-cyan-300 hover:border-emerald-400 hover:text-emerald-200"
                >
                  {isEn ? rp.nameEn.split('(')[0].trim() : rp.nameVi.split('(')[0].trim()} →
                </button>
              ))
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </dd>
        </div>
      </dl>

      {/* Semantic Zoom Handoff to Genome Explorer */}
      <button
        type="button"
        onClick={onEnterGenomeExplorer}
        className="mt-auto flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-[#040814] transition-colors hover:bg-emerald-400"
      >
        <Dna className="h-3.5 w-3.5" />
        <span>
          {part.isGenomeTrigger
            ? isEn
              ? 'Semantic Zoom → Genome Explorer 3D'
              : 'Semantic Zoom → Mở Genome Explorer 3D'
            : isEn
              ? 'Inspect Host Genome → Genome Explorer'
              : 'Khám phá Bộ Gene → Genome Explorer'}
        </span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}
