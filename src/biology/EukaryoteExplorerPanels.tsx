import { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Dna,
  ExternalLink,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Microscope,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { CELLULAR_ACTIVITY_CATALOG } from './cellularActivityCatalog';
import {
  EUKARYOTE_TREE_GROUPS,
  EUKARYOTIC_STRUCTURE_REGISTRY,
  getSubComponents,
  getVisibleOrganelles,
} from './eukaryoticCatalog';
import { NPC_MOLECULAR_CATEGORY_LABELS, PDB_EMDB_PROVENANCE } from './nuclearCatalog';
import type {
  AnimalCellVariant,
  CellularActivityId,
  DataConfidenceLevel,
  EukaryoticCellKind,
  EukaryoticStructureNode,
  ExplorationLevel,
  PlantCellVariant,
  ScalePrecisionTag,
} from './types';

interface EukaryoteStructureTreeProps {
  cellKind: EukaryoticCellKind;
  animalVariant: AnimalCellVariant;
  plantVariant: PlantCellVariant;
  ecmEnabled: boolean;
  explorationLevel: ExplorationLevel;
  activeOrganelleId: string;
  selectedStructureId: string;
  isolatedOrganelleId: string | null;
  visibleParts: Record<string, boolean>;
  onSelectStructure: (structureId: string) => void;
  onFocusStructure: (structureId: string) => void;
  onToggleVisibility: (structureId: string) => void;
  onResetAllVisibility: () => void;
  onToggleIsolate: (organelleId: string) => void;
  onEnterOrganelleDetail: (organelleId: string) => void;
  onExitToWholeCell: () => void;
}

export function EukaryoteStructureTree({
  cellKind,
  animalVariant,
  plantVariant,
  ecmEnabled,
  explorationLevel,
  activeOrganelleId,
  selectedStructureId,
  isolatedOrganelleId,
  visibleParts,
  onSelectStructure,
  onFocusStructure,
  onToggleVisibility,
  onResetAllVisibility,
  onToggleIsolate,
  onEnterOrganelleDetail,
  onExitToWholeCell,
}: EukaryoteStructureTreeProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const visibleOrganelles = getVisibleOrganelles(
    cellKind,
    animalVariant,
    plantVariant,
    ecmEnabled
  );
  const orgMap = new Map<string, EukaryoticStructureNode>(
    visibleOrganelles.map((n) => [n.structureId, n])
  );
  const activeOrganelle = EUKARYOTIC_STRUCTURE_REGISTRY[activeOrganelleId];
  const level3Children =
    explorationLevel >= 2
      ? getSubComponents(activeOrganelleId, cellKind, animalVariant, plantVariant, ecmEnabled)
      : [];

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs">
      {/* Header & Breadcrumb Level Control */}
      <div className="border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            Structure Explorer Tree
          </div>
          <div className="flex items-center gap-2">
            {isolatedOrganelleId && explorationLevel === 1 && (
              <button
                type="button"
                onClick={() => onToggleIsolate(isolatedOrganelleId)}
                className="font-mono text-[10px] text-amber-300 hover:underline"
              >
                {isEn ? 'Un-isolate' : 'Bỏ cô lập'}
              </button>
            )}
            <button
              type="button"
              onClick={onResetAllVisibility}
              className="font-mono text-[10px] text-cyan-300 hover:underline"
            >
              {isEn ? 'Show All' : 'Hiện tất cả'}
            </button>
          </div>
        </div>

        <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-50">
          <Layers className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>
            {cellKind === 'animal'
              ? isEn
                ? 'Animal Cell (Eukaryote)'
                : 'Tế bào Động vật (Nhân thực)'
              : isEn
                ? 'Plant Cell (Eukaryote)'
                : 'Tế bào Thực vật (Nhân thực)'}
          </span>
        </div>

        <div className="mt-1 font-mono text-[10.5px] text-slate-400">
          {cellKind === 'animal'
            ? `10–30 µm · ${animalVariant}${ecmEnabled ? ' · +ECM' : ''}`
            : `20–100 µm · ${
                plantVariant === 'leaf_mesophyll'
                  ? isEn
                    ? 'Leaf Mesophyll (+Chloroplast)'
                    : 'Mô lá (+Lục lạp)'
                  : isEn
                    ? 'Root Cell (0 Chloroplasts)'
                    : 'Tế bào rễ (0 Lục lạp)'
              }`}
        </div>

        {explorationLevel >= 2 && activeOrganelle && (
          <button
            type="button"
            onClick={onExitToWholeCell}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-2.5 py-1.5 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {isEn ? 'Back to Level 1 Whole Cell' : 'Quay lại Toàn Tế bào (Cấp độ 1)'}
            </span>
          </button>
        )}
      </div>

      {/* Level 2/3 Sub-Component List OR Level 1 Grouped Organelle Tree */}
      {explorationLevel >= 2 && activeOrganelle ? (
        <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
          <div className="rounded-lg border border-emerald-500/35 bg-[#040814] p-2.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
              Level 2 Organelle Focus
            </div>
            <div className="mt-0.5 text-[12.5px] font-semibold text-slate-100">
              {isEn ? activeOrganelle.nameEn : activeOrganelle.nameVi}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {level3Children.length > 0
                ? isEn
                  ? `${level3Children.length} internal Level-3 ultrastructures`
                  : `${level3Children.length} siêu cấu trúc thành phần bên trong (Cấp 3)`
                : isEn
                  ? 'Standalone specialized ultrastructure'
                  : 'Cấu trúc chuyên biệt cấp độ 2'}
            </div>
          </div>

          {level3Children.map((child) => {
            const isVis = visibleParts[child.structureId] !== false;
            const isActive = selectedStructureId === child.structureId;
            const level4Children = getSubComponents(
              child.structureId,
              cellKind,
              animalVariant,
              plantVariant,
              ecmEnabled
            );
            const isExpanded = !collapsedGroups[child.structureId];
            return (
              <div key={child.structureId} className="space-y-1">
                <div
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-50'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {level4Children.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [child.structureId]: !prev[child.structureId],
                        }))
                      }
                      aria-label={`Expand ${child.nameEn}`}
                      className="p-0.5 text-slate-400 hover:text-emerald-300"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStructure(child.structureId);
                      onFocusStructure(child.structureId);
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="truncate text-[11.5px] font-medium">
                      {isEn ? child.nameEn : child.nameVi}
                    </div>
                    <div className="truncate font-mono text-[9.5px] text-slate-500">
                      {isEn ? child.scaleEn : child.scaleVi}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVisibility(child.structureId)}
                    aria-label={`Toggle ${child.nameEn}`}
                    className="p-1 text-slate-400 hover:text-emerald-300"
                  >
                    {isVis ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {level4Children.length > 0 && isExpanded && (
                  <div className="ml-3.5 space-y-1 border-l border-emerald-500/25 pl-2">
                    {level4Children.map((grand) => {
                      const gActive = selectedStructureId === grand.structureId;
                      const gVis = visibleParts[grand.structureId] !== false;
                      return (
                        <div
                          key={grand.structureId}
                          className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 transition-colors ${
                            gActive
                              ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-50'
                              : 'border-slate-800/80 bg-[#040814]/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectStructure(grand.structureId);
                              onFocusStructure(grand.structureId);
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="truncate text-[11px] font-medium">
                              {isEn ? grand.nameEn.split('(')[0].trim() : grand.nameVi.split('(')[0].trim()}
                            </div>
                            <div className="truncate font-mono text-[9px] text-slate-500">
                              L{grand.level}
                              {grand.pdbIds?.length ? ` · PDB ${grand.pdbIds[0]}` : ''}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleVisibility(grand.structureId)}
                            aria-label={`Toggle ${grand.nameEn}`}
                            className="p-1 text-slate-400 hover:text-cyan-300"
                          >
                            {gVis ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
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
      ) : (
        <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
          {EUKARYOTE_TREE_GROUPS.map((grp) => {
            const items = Array.from(orgMap.values()).filter((n) => n.treeGroup === grp.id);
            if (items.length === 0) return null;
            const isCollapsed = Boolean(collapsedGroups[grp.id]);

            return (
              <div key={grp.id} className="rounded-lg border border-slate-800/90 bg-[#040814]">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))
                  }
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
                    {items.map((node) => {
                      const isVis = visibleParts[node.structureId] !== false;
                      const isActive = selectedStructureId === node.structureId;
                      const isIsolated = isolatedOrganelleId === node.structureId;

                      return (
                        <div
                          key={node.structureId}
                          className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 transition-colors ${
                            isActive
                              ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-50'
                              : 'border-transparent hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectStructure(node.structureId);
                              onFocusStructure(node.structureId);
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="truncate text-[11.5px] font-medium">
                              {isEn ? node.nameEn : node.nameVi}
                            </div>
                          </button>

                          {node.supportsLevel2Detail && (
                            <button
                              type="button"
                              onClick={() => onEnterOrganelleDetail(node.structureId)}
                              title={isEn ? 'Enter Organelle (Level 2)' : 'Xem chi tiết (Cấp 2)'}
                              className="rounded px-1 py-0.5 font-mono text-[9.5px] text-cyan-300 hover:bg-cyan-500/15"
                            >
                              L2
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onToggleIsolate(node.structureId)}
                            title={isEn ? 'Isolate organelle' : 'Cô lập bào quan'}
                            className={`p-1 ${
                              isIsolated
                                ? 'text-amber-300'
                                : 'text-slate-400 hover:text-amber-300'
                            }`}
                          >
                            <Focus className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onSelectStructure(node.structureId);
                              onFocusStructure(node.structureId);
                            }}
                            title={isEn ? 'Focus camera' : 'Phóng tới'}
                            className="p-1 text-slate-400 hover:text-cyan-300"
                          >
                            <Crosshair className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleVisibility(node.structureId)}
                            aria-label={`Toggle ${node.nameEn}`}
                            className="p-1 text-slate-400 hover:text-emerald-300"
                          >
                            {isVis ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5" />
                            )}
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
      )}

      {/* Biological Exclusion / Plant Root Note */}
      <div className="border-t border-slate-800 pt-2 text-[10.5px] leading-relaxed text-slate-400">
        {cellKind === 'plant'
          ? plantVariant === 'root_parenchyma'
            ? isEn
              ? 'Root Cell Variant: Chloroplasts excluded; lacks animal centrosomes & lysosomes.'
              : 'Biến thể Tế bào rễ: Không có Lục lạp; không có Trung thể & Lysosome động vật.'
            : isEn
              ? 'Leaf Mesophyll: Full chloroplasts + cell wall + vacuole + plasmodesmata (no centrosome).'
              : 'Tế bào mô lá: Đầy đủ lục lạp + thành cellulose + không bào lớn (không có trung thể).'
          : isEn
            ? 'Animal Cell: Lacks cellulose cell wall, chloroplasts, central vacuole & plasmodesmata.'
            : 'Tế bào Động vật: Không có thành cellulose, lục lạp, không bào lớn & cầu sinh chất.'}
      </div>
    </aside>
  );
}

interface EukaryoticScientificInspectorProps {
  cellKind: EukaryoticCellKind;
  animalVariant: AnimalCellVariant;
  plantVariant: PlantCellVariant;
  ecmEnabled: boolean;
  explorationLevel: ExplorationLevel;
  node: EukaryoticStructureNode;
  onSelectStructure: (structureId: string) => void;
  onEnterOrganelleDetail: (organelleId: string) => void;
  onLaunchActivity: (processId: CellularActivityId) => void;
  onOpenGenomeExplorer?: () => void;
  onOpenProteinInLab?: (pdbId: string) => void;
}

function getPrecisionLabel(tag: ScalePrecisionTag, isEn: boolean): string {
  if (tag === 'textbook_reference') {
    return isEn ? '[Textbook Reference]' : '[Tham chiếu SGK]';
  }
  if (tag === 'illustrative') {
    return isEn ? '[Illustrative Scale]' : '[Minh họa tỷ lệ]';
  }
  return isEn ? '[Scientific Estimate]' : '[Ước lượng khoa học]';
}

function getConfidenceMeta(tag: DataConfidenceLevel | undefined, isEn: boolean): {
  label: string;
  cls: string;
} {
  if (tag === 'measured') {
    return {
      label: isEn ? 'Measured (Structural/Cryo-EM/X-ray)' : 'Đo đạc thực nghiệm (PDB/Cryo-EM)',
      cls: 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200',
    };
  }
  if (tag === 'literature_derived') {
    return {
      label: isEn ? 'Literature-Derived (Consensus Model)' : 'Tổng hợp tài liệu khoa học',
      cls: 'border-cyan-500/45 bg-cyan-500/12 text-cyan-200',
    };
  }
  if (tag === 'illustrative') {
    return {
      label: isEn ? 'Illustrative Spatial Organization' : 'Minh họa tổ chức không gian',
      cls: 'border-amber-500/45 bg-amber-500/12 text-amber-200',
    };
  }
  return {
    label: isEn ? 'Estimated Physiological Range' : 'Ước lượng kích thước sinh lý',
    cls: 'border-slate-700 bg-[#040814] text-slate-300',
  };
}

export function EukaryoticScientificInspector({
  cellKind,
  animalVariant,
  plantVariant,
  ecmEnabled,
  explorationLevel,
  node,
  onSelectStructure,
  onEnterOrganelleDetail,
  onLaunchActivity,
  onOpenGenomeExplorer,
  onOpenProteinInLab,
}: EukaryoticScientificInspectorProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [showAdvanced, setShowAdvanced] = useState(false);

  const subParts = getSubComponents(
    node.structureId,
    cellKind,
    animalVariant,
    plantVariant,
    ecmEnabled
  );
  const relatedNodes = node.relatedStructureIds
    .map((id) => EUKARYOTIC_STRUCTURE_REGISTRY[id])
    .filter((n): n is EukaryoticStructureNode => Boolean(n));
  const confMeta = getConfidenceMeta(node.confidenceTag, isEn);
  const pdbList = [...(node.pdbIds ?? []), ...(node.emdbIds ?? [])];
  const isGenomeLinkedNode =
    node.structureId === 'nucleus' ||
    node.structureId === 'nuc_chromatin' ||
    node.structureId.startsWith('chrom_');

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs">
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Scientific Inspector · Level {node.level}
          </div>
          <div className="mt-0.5 text-sm font-semibold text-slate-50">
            {isEn ? node.nameEn : node.nameVi}
          </div>
        </div>
        <span className="font-mono text-[10px] text-emerald-300 shrink-0">
          {node.structureId}
        </span>
      </div>

      {/* Confidence Classification & PDB/EMDB Provenance Badges */}
      {(node.confidenceTag || pdbList.length > 0) && (
        <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-slate-400">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              {isEn ? 'Data Provenance' : 'Độ tin cậy dữ liệu'}
            </span>
            <span className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] ${confMeta.cls}`}>
              {confMeta.label}
            </span>
          </div>

          {pdbList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {pdbList.map((cid) => {
                const cit = PDB_EMDB_PROVENANCE[cid];
                if (!cit) {
                  return (
                    <span
                      key={cid}
                      className="rounded border border-slate-700 bg-[#0A1224] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300"
                    >
                      {cid}
                    </span>
                  );
                }
                return (
                  <a
                    key={cid}
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${isEn ? cit.titleEn : cit.titleVi} · ${cit.resolution}`}
                    className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/20"
                  >
                    <span>
                      {cit.kind} {cit.id}
                    </span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                );
              })}
            </div>
          )}

          {node.npcMolecularCategory && (
            <div className="pt-1">
              <span
                className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[9.5px] ${
                  NPC_MOLECULAR_CATEGORY_LABELS[node.npcMolecularCategory].colorClass
                }`}
              >
                {isEn
                  ? NPC_MOLECULAR_CATEGORY_LABELS[node.npcMolecularCategory].labelEn
                  : NPC_MOLECULAR_CATEGORY_LABELS[node.npcMolecularCategory].labelVi}
              </span>
            </div>
          )}
        </div>
      )}

      {node.accuracyClassificationEn && (
        <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 p-2 text-[11px] leading-relaxed text-cyan-100">
          {isEn ? node.accuracyClassificationEn : node.accuracyClassificationVi}
        </div>
      )}

      {node.organismIsoformsEn && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] leading-relaxed text-amber-200">
          {isEn ? node.organismIsoformsEn : node.organismIsoformsVi}
        </div>
      )}

      {cellKind === 'plant' && node.plantSpecificNoteEn && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2 text-[11px] leading-relaxed text-emerald-200">
          {isEn ? node.plantSpecificNoteEn : node.plantSpecificNoteVi}
        </div>
      )}

      {/* Exact 10-Field Scientific Inspector Card */}
      <dl className="space-y-2 max-h-[430px] overflow-y-auto pr-1 text-[11.5px] leading-relaxed">
        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            01. {isEn ? 'Vietnamese Name' : 'Tên tiếng Việt'}
          </dt>
          <dd className="mt-0.5 font-medium text-slate-100">{node.nameVi}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            02. English Scientific Name
          </dt>
          <dd className="mt-0.5 font-medium text-slate-100">{node.nameEn}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            03. {isEn ? 'Structural Composition' : 'Thành phần cấu tạo'}
          </dt>
          <dd className="mt-0.5 text-slate-200">
            {isEn ? node.compositionEn : node.compositionVi}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            04. {isEn ? '3D Geometry & Internal Parts' : 'Hình thái & Thành phần bên trong'}
          </dt>
          <dd className="mt-0.5 text-slate-200">
            {isEn ? node.geometryEn : node.geometryVi}
          </dd>
          {subParts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subParts.map((sp) => (
                <button
                  key={sp.structureId}
                  type="button"
                  onClick={() => {
                    if (explorationLevel === 1) {
                      onEnterOrganelleDetail(node.structureId);
                    }
                    onSelectStructure(sp.structureId);
                  }}
                  className="rounded border border-slate-700 bg-[#0A1224] px-2 py-0.5 font-mono text-[10px] text-emerald-300 hover:border-emerald-400"
                >
                  {isEn ? sp.nameEn.split('(')[0].trim() : sp.nameVi.split('(')[0].trim()}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            05. {isEn ? 'Biological Function' : 'Chức năng sinh học'}
          </dt>
          <dd className="mt-0.5 text-slate-200">
            {isEn ? node.biologicalFunctionEn : node.biologicalFunctionVi}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            06. {isEn ? 'Location inside Cell' : 'Vị trí trong tế bào'}
          </dt>
          <dd className="mt-0.5 text-slate-200">{isEn ? node.locationEn : node.locationVi}</dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            <span>07. {isEn ? 'Dimensions & Scale' : 'Kích thước & Tỷ lệ'}</span>
            <span className="normal-case text-slate-300">
              {getPrecisionLabel(node.scalePrecision, isEn)}
            </span>
          </dt>
          <dd className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-100">
            {isEn ? node.scaleEn : node.scaleVi}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            08. {isEn ? 'Associated Cellular Activities' : 'Hoạt động tế bào liên quan'}
          </dt>
          <dd className="mt-1.5 flex flex-wrap gap-1.5">
            {node.associatedProcesses.map((pid) => {
              const def = CELLULAR_ACTIVITY_CATALOG[pid];
              if (!def) return null;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onLaunchActivity(pid)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/12 px-2 py-1 font-mono text-[10px] text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Activity className="h-3 w-3" />
                  <span>{pid.replace('_', ' ')} →</span>
                </button>
              );
            })}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            09. {isEn ? 'Related Organelles' : 'Bào quan / Cấu trúc liên quan'}
          </dt>
          <dd className="mt-1.5 flex flex-wrap gap-1.5">
            {relatedNodes.map((rn) => (
              <button
                key={rn.structureId}
                type="button"
                onClick={() => onSelectStructure(rn.structureId)}
                className="rounded border border-slate-700 bg-[#0A1224] px-2 py-0.5 font-mono text-[10px] text-cyan-300 hover:border-emerald-400"
              >
                {isEn ? rn.nameEn.split('(')[0].trim() : rn.nameVi.split('(')[0].trim()} →
              </button>
            ))}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#040814] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            10. {isEn ? 'Scientific References (Grade 10 Default)' : 'Tài liệu tham chiếu (Chuẩn SGK Sinh 10)'}
          </dt>
          <dd className="mt-0.5 text-slate-300">
            {isEn ? node.scientificReferencesEn : node.scientificReferencesVi}
          </dd>

          {/* Collapsible Advanced Ultrastructure & Biochemistry Drawer */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="mt-2 flex w-full items-center justify-between border-t border-slate-800 pt-2 font-mono text-[10px] uppercase tracking-wider text-amber-300 hover:text-amber-200"
          >
            <span>
              {isEn
                ? 'Advanced Ultrastructure & Biochemistry'
                : 'Nâng cao: Siêu cấu trúc & Sinh hóa'}
            </span>
            <span>{showAdvanced ? '▾' : '▸'}</span>
          </button>
          {showAdvanced && (
            <div className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
              {isEn ? node.advancedNotesEn : node.advancedNotesVi}
            </div>
          )}
        </div>
      </dl>

      {/* Level 2 Detail Drill-Down OR Genome Explorer Deep Link */}
      <div className="mt-auto space-y-2">
        {node.pdbIds && node.pdbIds.length > 0 && onOpenProteinInLab && (
          <button
            type="button"
            onClick={() => onOpenProteinInLab(node.pdbIds![0])}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/25"
          >
            <Microscope className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? `Explore ${node.pdbIds[0]} in Protein Lab 3D`
                : `Mở cấu trúc PDB ${node.pdbIds[0]} tại Protein Lab 3D`}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}

        {isGenomeLinkedNode && onOpenGenomeExplorer && (
          <button
            type="button"
            onClick={onOpenGenomeExplorer}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/25"
          >
            <Dna className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'Inspect DNA Sequence in Genome Explorer'
                : 'Soi trình tự DNA tại Genome Explorer'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}

        {node.supportsLevel2Detail && explorationLevel === 1 && (
          <button
            type="button"
            onClick={() => onEnterOrganelleDetail(node.structureId)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-[#040814] transition-colors hover:bg-emerald-400"
          >
            <Microscope className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'Enter Organelle Ultrastructure (Level 2/3)'
                : 'Khám phá Chi tiết Bào quan (Cấp độ 2/3)'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </aside>
  );
}
