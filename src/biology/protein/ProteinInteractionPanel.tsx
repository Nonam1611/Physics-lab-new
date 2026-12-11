import { useMemo, useState } from 'react';
import { GitMerge, Link2, Ruler } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type {
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinSelectionTarget,
} from './proteinTypes';

interface ProteinInteractionPanelProps {
  record: ProteinRecord;
  measureMode: boolean;
  onLoadPdb: (pdbId: string) => void;
  onToggleMeasureMode: (v: boolean) => void;
  onToggleIsolate: (nodeId: string) => void;
  onSelectTarget: (target: ProteinSelectionTarget) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
}

interface ComputedContact {
  residueKeyA: string;
  labelA: string;
  labelB: string;
  distanceAngstrom: number;
  kind: 'polar_hbond' | 'electrostatic' | 'hydrophobic' | 'metal_coord';
}

const INTERACTION_SHOWCASE = [
  {
    id: 'ppi',
    pdbId: '2HHB',
    titleVi: 'Protein–Protein',
    titleEn: 'Protein–Protein',
    noteVi: 'Tương tác tiểu phần α/β Hemoglobin',
    noteEn: 'α₁β₁ / α₁β₂ quaternary interface',
  },
  {
    id: 'dna',
    pdbId: '1KX5',
    titleVi: 'Protein–DNA',
    titleEn: 'Protein–DNA',
    noteVi: 'Bát phân Histone ôm 147 bp DNA',
    noteEn: 'Histone octamer + 147 bp dsDNA',
  },
  {
    id: 'ligand',
    pdbId: '5F9N',
    titleVi: 'Protein–DNA–dNTP',
    titleEn: 'Protein–Ligand/DNA',
    noteVi: 'Pol η kẹp DNA + Mg²⁺ + nucleotide',
    noteEn: 'Ternary Pol η + DNA + dNTP',
  },
  {
    id: 'membrane',
    pdbId: '1J4N',
    titleVi: 'Protein–Màng',
    titleEn: 'Protein–Membrane',
    noteVi: '6 xoắn α xuyên màng Aquaporin-1',
    noteEn: '6-TM α-helical lipid-facing barrel',
  },
  {
    id: 'cofactor',
    pdbId: '1CA2',
    titleVi: 'Protein–Cofactor',
    titleEn: 'Protein–Cofactor',
    noteVi: 'Phối trí Zn²⁺ trong Carbonic Anhydrase II',
    noteEn: 'Zn²⁺ coordination triad (His94/96/119)',
  },
  {
    id: 'peptide',
    pdbId: '4PO2',
    titleVi: 'Chaperone–Peptide',
    titleEn: 'Protein–Peptide',
    noteVi: 'HSP70 giữ peptide kỵ nước C/D',
    noteEn: 'HSP70 SBD clamping peptide substrate',
  },
];

export function ProteinInteractionPanel({
  record,
  measureMode,
  onLoadPdb,
  onToggleMeasureMode,
  onToggleIsolate,
  onSelectTarget,
  onSetHighlightOverlays,
}: ProteinInteractionPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const partnerOptions = useMemo(() => {
    const opts: Array<{ id: string; kind: 'chain' | 'ligand'; label: string }> = [];
    for (const c of record.chains) {
      opts.push({
        id: `chain:${c.chainId}`,
        kind: 'chain',
        label: `Chain ${c.chainId} (${c.polymerType})`,
      });
    }
    for (const l of record.ligands) {
      opts.push({
        id: `ligand:${l.id}`,
        kind: 'ligand',
        label: `${l.isCofactor ? 'Cofactor' : 'Ligand'} ${l.compId} (${l.chainId}:${l.authSeqId})`,
      });
    }
    return opts;
  }, [record]);

  const [sourceId, setSourceId] = useState<string>(partnerOptions[0]?.id || '');
  const [targetId, setTargetId] = useState<string>(
    partnerOptions.find((o) => o.kind === 'ligand')?.id || partnerOptions[1]?.id || partnerOptions[0]?.id || ''
  );

  // Sync defaults when switching proteins
  const validSourceId = partnerOptions.some((o) => o.id === sourceId) ? sourceId : (partnerOptions[0]?.id || '');
  const validTargetId = partnerOptions.some((o) => o.id === targetId && o.id !== validSourceId)
    ? targetId
    : (partnerOptions.find((o) => o.id !== validSourceId)?.id || validSourceId);

  const computedContacts = useMemo(() => {
    if (!validSourceId || !validTargetId || validSourceId === validTargetId) {
      return { contacts: [] as ComputedContact[], sourceResidueKeys: [] as string[], counts: { polar: 0, elec: 0, hydro: 0, metal: 0 } };
    }

    const getAtomsForNode = (nodeId: string) => {
      if (nodeId.startsWith('chain:')) {
        const cid = nodeId.slice(6);
        return record.atoms.filter((a) => !a.isHet && a.chainId === cid);
      }
      if (nodeId.startsWith('ligand:')) {
        const lid = nodeId.slice(7);
        const lig = record.ligands.find((l) => l.id === lid);
        if (!lig) return [];
        return lig.atomIndices.map((idx) => record.atoms[idx]).filter(Boolean);
      }
      return [];
    };

    const atomsA = getAtomsForNode(validSourceId);
    const atomsB = getAtomsForNode(validTargetId);
    if (atomsA.length === 0 || atomsB.length === 0) {
      return { contacts: [] as ComputedContact[], sourceResidueKeys: [] as string[], counts: { polar: 0, elec: 0, hydro: 0, metal: 0 } };
    }

    // Spatial hash B atoms at 4.6 Å cell size for instant O(N) contact detection even on 20k+ atoms
    const cell = 4.6;
    const grid = new Map<string, number[]>();
    for (let i = 0; i < atomsB.length; i++) {
      const b = atomsB[i];
      const key = `${Math.floor(b.x / cell)},${Math.floor(b.y / cell)},${Math.floor(b.z / cell)}`;
      const arr = grid.get(key);
      if (arr) arr.push(i);
      else grid.set(key, [i]);
    }

    const bestPerPair = new Map<string, ComputedContact>();
    const residueSet = new Set<string>();
    const METAL_ELS = new Set(['FE', 'ZN', 'MG', 'CA', 'MN', 'CU']);
    const POLAR_ELS = new Set(['N', 'O']);

    for (let i = 0; i < atomsA.length; i++) {
      const a = atomsA[i];
      const gx = Math.floor(a.x / cell);
      const gy = Math.floor(a.y / cell);
      const gz = Math.floor(a.z / cell);

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const list = grid.get(`${gx + dx},${gy + dy},${gz + dz}`);
            if (!list) continue;
            for (const bi of list) {
              const b = atomsB[bi];
              const d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
              if (d2 > 20.25) continue; // 4.5 Å cutoff
              const d = Math.sqrt(d2);

              let kind: ComputedContact['kind'] = 'hydrophobic';
              if ((METAL_ELS.has(a.element) || METAL_ELS.has(b.element)) && d <= 2.9) {
                kind = 'metal_coord';
              } else if (POLAR_ELS.has(a.element) && POLAR_ELS.has(b.element) && d <= 3.6) {
                const chargedA = ['LYS', 'ARG', 'HIS', 'ASP', 'GLU'].includes(a.resName3) && !a.isBackbone;
                const chargedB = ['LYS', 'ARG', 'HIS', 'ASP', 'GLU'].includes(b.resName3) && !b.isBackbone;
                kind = chargedA && chargedB ? 'electrostatic' : 'polar_hbond';
              } else if (a.element !== 'C' && b.element !== 'C' && d > 3.6) {
                continue;
              }

              const pairKey = `${a.residueKey}->${b.residueKey}`;
              const prev = bestPerPair.get(pairKey);
              if (!prev || d < prev.distanceAngstrom) {
                bestPerPair.set(pairKey, {
                  residueKeyA: a.residueKey,
                  labelA: `${a.resName3}${a.authSeqId}:${a.atomName}`,
                  labelB: `${b.resName3}${b.authSeqId}:${b.atomName}`,
                  distanceAngstrom: Number(d.toFixed(2)),
                  kind,
                });
                if (!a.isHet) residueSet.add(a.residueKey);
                if (!b.isHet) residueSet.add(b.residueKey);
              }
            }
          }
        }
      }
    }

    const contacts = Array.from(bestPerPair.values())
      .sort((x, y) => x.distanceAngstrom - y.distanceAngstrom)
      .slice(0, 60);

    const counts = {
      polar: contacts.filter((c) => c.kind === 'polar_hbond').length,
      elec: contacts.filter((c) => c.kind === 'electrostatic').length,
      hydro: contacts.filter((c) => c.kind === 'hydrophobic').length,
      metal: contacts.filter((c) => c.kind === 'metal_coord').length,
    };

    return { contacts, sourceResidueKeys: Array.from(residueSet), counts };
  }, [record, validSourceId, validTargetId]);

  const handleHighlightInterfaceIn3D = () => {
    if (computedContacts.sourceResidueKeys.length > 0) {
      onSetHighlightOverlays([
        {
          id: 'interaction_pocket',
          residueKeys: computedContacts.sourceResidueKeys,
          color: '#34D399',
          radius: 1.35,
        },
      ]);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <GitMerge className="h-4 w-4 text-emerald-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'P2.6 · Molecular Interaction & Interface Contact Analyzer'
              : 'P2.6 · Phân tích Tương tác Phân tử & Bề mặt Tiếp xúc'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onToggleMeasureMode(!measureMode)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
            measureMode
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
              : 'border-slate-700 bg-[#040814] text-slate-200 hover:border-cyan-400/60'
          }`}
        >
          <Ruler className="h-3.5 w-3.5" />
          <span>{isEn ? '3D Ångström Probe' : 'Thước đo Khoảng cách 3D (Å)'}</span>
        </button>
      </div>

      {/* 6 Interaction Category Showcase Cards */}
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {INTERACTION_SHOWCASE.map((item) => {
          const isCur = record.pdbId?.toUpperCase() === item.pdbId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onLoadPdb(item.pdbId)}
              className={`rounded-lg border p-2 text-left transition-colors ${
                isCur
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-50'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/45'
              }`}
            >
              <div className="font-mono text-[10px] text-emerald-400">{item.pdbId}</div>
              <div className="mt-0.5 font-semibold text-[11px]">
                {isEn ? item.titleEn : item.titleVi}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400 line-clamp-2">
                {isEn ? item.noteEn : item.noteVi}
              </div>
            </button>
          );
        })}
      </div>

      {/* Component Pair Selector & Geometric Shell Summary */}
      <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-3">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
            {isEn ? 'Select Interacting Components' : 'Chọn Hai Thành phần Tương tác'}
          </div>

          <div className="space-y-2">
            <div>
              <label className="block font-mono text-[10px] text-slate-400 mb-1">
                {isEn ? 'Component A' : 'Thành phần A'}
              </label>
              <select
                aria-label="Component A"
                value={validSourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1.5 text-[11px] text-slate-100"
              >
                {partnerOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] text-slate-400 mb-1">
                {isEn ? 'Component B' : 'Thành phần B'}
              </label>
              <select
                aria-label="Component B"
                value={validTargetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1.5 text-[11px] text-slate-100"
              >
                {partnerOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleHighlightInterfaceIn3D}
              className="rounded border border-emerald-400/70 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/25"
            >
              {isEn ? 'Highlight Pocket in 3D' : 'Tô vùng Tiếp xúc 3D'}
            </button>
            {validSourceId && (
              <button
                type="button"
                onClick={() => onToggleIsolate(validSourceId)}
                className="rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400"
              >
                {isEn ? 'Isolate A' : 'Cô lập A'}
              </button>
            )}
            {validTargetId && (
              <button
                type="button"
                onClick={() => onToggleIsolate(validTargetId)}
                className="rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400"
              >
                {isEn ? 'Isolate B' : 'Cô lập B'}
              </button>
            )}
          </div>

          <div className="rounded border border-amber-500/30 bg-amber-500/5 p-2.5 text-[10.5px] text-amber-200/90 leading-relaxed">
            {isEn
              ? 'Scientific guardrail: Geometric contacts (< 3.6–4.5 Å) are computed strictly from static 3D atomic coordinates. Physical proximity does not prove biological binding affinity (Kd / ΔG are never fabricated).'
              : 'Rào chắn khoa học: Tiếp xúc hình học (< 3.6–4.5 Å) được tính từ tọa độ nguyên tử tĩnh, không đồng nghĩa tự chứng minh ái lực liên kết sinh học (không tự bịa hằng số Kd / ΔG).'}
          </div>
        </div>

        {/* Contact Shell Results */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? `Computed Geometric Interface Contacts (${computedContacts.contacts.length})`
                  : `Các cặp Tiếp xúc Hình học (< 4.5 Å · ${computedContacts.contacts.length} cặp)`}
              </span>
            </div>
            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
              H-bond: {computedContacts.counts.polar} · Elec: {computedContacts.counts.elec} · Metal:{' '}
              {computedContacts.counts.metal} · Hydro/VDW: {computedContacts.counts.hydro}
            </div>
          </div>

          {computedContacts.contacts.length > 0 ? (
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {computedContacts.contacts.map((ct, idx) => (
                <button
                  key={`${ct.residueKeyA}_${ct.labelB}_${idx}`}
                  type="button"
                  onClick={() =>
                    onSelectTarget({
                      kind: 'residue',
                      residueKey: ct.residueKeyA,
                      label: `${ct.labelA} ↔ ${ct.labelB}`,
                    })
                  }
                  className="flex w-full items-center justify-between gap-2 rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5 text-left font-mono text-[10.5px] hover:border-emerald-400/60"
                >
                  <span className="text-slate-100">
                    {ct.labelA} <span className="text-slate-500">↔</span> {ct.labelB}
                  </span>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    <span
                      className={
                        ct.kind === 'metal_coord'
                          ? 'text-amber-300'
                          : ct.kind === 'polar_hbond'
                            ? 'text-cyan-300'
                            : ct.kind === 'electrostatic'
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                      }
                    >
                      {ct.kind.replace('_', ' ')}
                    </span>
                    <span className="text-slate-300">{ct.distanceAngstrom.toFixed(2)} Å</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded border border-slate-800 bg-[#0A1224] p-4 text-center text-slate-400">
              {partnerOptions.length < 2
                ? isEn
                  ? 'Single-chain structure with no co-complexed partner or ligand loaded. Pick a multi-component complex above (e.g., 2HHB, 1KX5, 5F9N, 1CA2) or toggle Biological Assembly.'
                  : 'Cấu trúc đơn chuỗi hiện tại không có đối tác hoặc phối tử đi kèm. Chọn một phức hợp ở trên (2HHB, 1KX5, 5F9N, 1CA2) hoặc bật Biological Assembly.'
                : isEn
                  ? 'No heavy-atom geometric contacts within 4.5 Å between these two selected components.'
                  : 'Không có cặp nguyên tử nào cách nhau dưới 4.5 Å giữa hai thành phần đang chọn.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
