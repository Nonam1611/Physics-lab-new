import { useMemo, useState } from 'react';
import { Flame, GitBranch, ShieldAlert, Waves } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { resolveProteinBioAnnotation } from './proteinBiologyCatalog';
import type { ProteinColorScheme, ProteinHighlightOverlay, ProteinRecord } from './proteinTypes';

interface FoldingDynamicsPanelProps {
  record: ProteinRecord;
  onLoadPdb: (pdbId: string) => void;
  onLoadAlphaFold: (uniprotAcc: string) => void;
  onChangeColorScheme: (scheme: ProteinColorScheme) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
}

type FoldingStateId = 'unfolded' | 'intermediate' | 'native' | 'misfolded' | 'aggregate';

const FOLDING_STATES: Array<{
  id: FoldingStateId;
  titleVi: string;
  titleEn: string;
  energyLabel: string;
  descVi: string;
  descEn: string;
  badgeColor: string;
}> = [
  {
    id: 'unfolded',
    titleVi: '1. Chuỗi Duỗi thẳng (Unfolded)',
    titleEn: '1. Unfolded Polypeptide',
    energyLabel: 'High Entropy · High ΔG',
    descVi: 'Chuỗi mới tổng hợp từ ribosome có rất nhiều cấu hình ngẫu nhiên; nhóm kỵ nước tiếp xúc trực tiếp dung môi nước.',
    descEn: 'High conformational entropy ensemble exiting the ribosome with hydrophobic side chains exposed to water.',
    badgeColor: '#94A3B8',
  },
  {
    id: 'intermediate',
    titleVi: '2. Trung gian Molten Globule',
    titleEn: '2. Molten Globule Intermediate',
    energyLabel: 'Hydrophobic Collapse',
    descVi: 'Nhánh kỵ nước co cụm nhanh vào lõi nhờ hiệu ứng đẩy nước, đồng thời xuất hiện sớm khung xoắn α và phiến β.',
    descEn: 'Rapid hydrophobic collapse forms a compact core with nascent secondary structure before tight side-chain packing.',
    badgeColor: '#38BDF8',
  },
  {
    id: 'native',
    titleVi: '3. Trạng thái Tự nhiên (Native)',
    titleEn: '3. Native Functional Fold',
    energyLabel: 'Free Energy Minimum',
    descVi: 'Đạt cực tiểu nhiệt động học (phễu năng lượng gấp cuộn) với lõi kỵ nước nén chặt, cầu H và cầu S–S ổn định.',
    descEn: 'Thermodynamic free-energy funnel minimum featuring tightly packed core, hydrogen-bond networks, and active geometry.',
    badgeColor: '#10B981',
  },
  {
    id: 'misfolded',
    titleVi: '4. Gấp cuộn Sai (Misfolded)',
    titleEn: '4. Misfolded Trap State',
    energyLabel: 'Kinetic Trap · Exposed Hydrophobic Patch',
    descVi: 'Mắc kẹt ở cực tiểu cục bộ làm lộ vùng kỵ nước ra bề mặt; tế bào dùng HSP70/GroEL giải cứu hoặc đánh dấu Ubiquitin phân hủy.',
    descEn: 'Trapped in a non-native local minimum exposing sticky hydrophobic patches; rescued by HSP70/chaperonins or targeted to proteasome.',
    badgeColor: '#F59E0B',
  },
  {
    id: 'aggregate',
    titleVi: '5. Kết tụ / Sợi Amyloid',
    titleEn: '5. Amorphous / Amyloid Aggregate',
    energyLabel: 'Deep Kinetic Trap · Pathogenic',
    descVi: 'Nhiều phân tử gấp cuộn sai xếp chồng phiến β-liên phân tử tạo mảng không tan (liên quan bệnh lý thoái hóa thần kinh).',
    descEn: 'Intermolecular β-sheet stacking locks misfolded monomers into insoluble oligomers or amyloid fibrils.',
    badgeColor: '#F43F5E',
  },
];

const CHAPERONE_CARDS = [
  {
    pdbId: '4PO2',
    title: 'HSP70 (HSPA1A · PDB 4PO2)',
    roleVi: 'Kẹp & bảo vệ chuỗi peptide kỵ nước mới dịch mã hoặc biến tính khỏi kết tụ.',
    roleEn: 'Clamps exposed hydrophobic polypeptide segments early to prevent off-pathway aggregation.',
  },
  {
    pdbId: '2CG9',
    title: 'HSP90–Sba1 (PDB 2CG9)',
    roleVi: 'Chaperone phụ thuộc ATP hoàn thiện giai đoạn cuối cho kinase và thụ thể tín hiệu.',
    roleEn: 'ATP-driven dimeric clamp guiding late-stage folding maturation of kinases and receptors.',
  },
  {
    pdbId: '1PCQ',
    title: 'GroEL–GroES Cage (PDB 1PCQ)',
    roleVi: 'Lồng phân tử 21 tiểu phần tạo buồng cách ly thân nước ("Anfinsen cage") để gấp cuộn an toàn.',
    roleEn: '21-subunit chaperonin barrel providing an isolated hydrophilic cavity for protected refolding.',
  },
];

export function FoldingDynamicsPanel({
  record,
  onLoadPdb,
  onLoadAlphaFold,
  onChangeColorScheme,
  onSetHighlightOverlays,
}: FoldingDynamicsPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [selectedState, setSelectedState] = useState<FoldingStateId>('native');

  const bio = resolveProteinBioAnnotation(record);

  // Measure real stabilizing geometry counts from active 3D record
  const stabilizingStats = useMemo(() => {
    let saltBridges = 0;
    const charged: Array<{ chainId: string; seqId: number; sign: 1 | -1; x: number; y: number; z: number }> = [];
    for (const c of record.chains) {
      if (c.polymerType !== 'polypeptide') continue;
      for (const r of c.residues) {
        if ((r.chemicalClass === 'positive' || r.chemicalClass === 'negative') && r.atomIndices.length > 0) {
          const tipAtom = record.atoms[r.atomIndices[r.atomIndices.length - 1]];
          if (tipAtom) {
            charged.push({
              chainId: c.chainId,
              seqId: r.seqId,
              sign: r.chemicalClass === 'positive' ? 1 : -1,
              x: tipAtom.x,
              y: tipAtom.y,
              z: tipAtom.z,
            });
          }
        }
      }
    }
    for (let i = 0; i < charged.length; i++) {
      for (let j = i + 1; j < charged.length; j++) {
        if (charged[i].sign === charged[j].sign) continue;
        if (charged[i].chainId === charged[j].chainId && Math.abs(charged[i].seqId - charged[j].seqId) <= 1) continue;
        const d2 =
          (charged[i].x - charged[j].x) ** 2 +
          (charged[i].y - charged[j].y) ** 2 +
          (charged[i].z - charged[j].z) ** 2;
        if (d2 <= 20.25) saltBridges++; // 4.5 Å distal charged cutoff
      }
    }

    const totalMissing = record.chains.reduce((a, c) => a + c.missingResidues.length, 0);
    const lowPlddtRegions = record.provenance.disorderedRegions ?? [];

    return {
      saltBridges,
      disulfides: record.disulfideBonds.length,
      totalMissing,
      lowPlddtRegions,
    };
  }, [record]);

  const activeState = FOLDING_STATES.find((s) => s.id === selectedState) ?? FOLDING_STATES[2];

  const handleHighlightIdrOrFlexible = () => {
    if (record.provenance.kind === 'predicted') {
      onChangeColorScheme('confidence');
      const lowKeys: string[] = [];
      for (const c of record.chains) {
        for (const r of c.residues) {
          if (r.pLDDT !== null && r.pLDDT < 70) lowKeys.push(r.key);
        }
      }
      if (lowKeys.length > 0) {
        onSetHighlightOverlays([{ id: 'idr_plddt', residueKeys: lowKeys, color: '#FF7D45', radius: 1.2 }]);
      }
    } else if (bio?.idrRegions && bio.idrRegions.length > 0) {
      const keys: string[] = [];
      for (const idr of bio.idrRegions) {
        const ch = record.chains.find((c) => c.chainId === idr.chainId);
        for (const r of ch?.residues ?? []) {
          if (r.seqId >= idr.startSeqId && r.seqId <= idr.endSeqId) keys.push(r.key);
        }
      }
      onSetHighlightOverlays([{ id: 'idr_curated', residueKeys: keys, color: '#A78BFA', radius: 1.25 }]);
    } else {
      onChangeColorScheme('confidence');
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header & Mandatory Simulation Boundary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Waves className="h-4 w-4 text-cyan-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
            {isEn
              ? 'P2.4 · Protein Folding, Stabilizing Contacts, Chaperones & IDRs'
              : 'P2.4 · Gấp cuộn Protein, Lực Ổn định, Chaperone & Vùng Vô định hình (IDR)'}
          </span>
        </div>
        <span className="font-mono text-[10px] text-amber-300">
          {isEn
            ? 'EDUCATIONAL CONCEPT DIAGRAM · NOT PHYSICAL MD OR AB-INITIO FOLDING'
            : 'MÔ HÌNH KHÁI NIỆM GIÁO DỤC · KHÔNG PHẢI MÔ PHỎNG ĐỘNG LỰC HỌC PHÂN TỬ MD'}
        </span>
      </div>

      {/* Folding Funnel / 5-State Interactive Comparison */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'Folding Energy Hierarchy & Misfolding Pathways'
              : 'Phễu Năng lượng Gấp cuộn & Con đường Sai hỏng / Kết tụ'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {isEn
              ? 'Separate explanatory states (distinct from experimental PDB coordinates)'
              : 'Các trạng thái minh họa tách biệt khỏi tọa độ tinh thể thực nghiệm'}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-5">
          {FOLDING_STATES.map((st) => {
            const active = st.id === selectedState;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedState(st.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-slate-800 bg-[#0A1224] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: st.badgeColor }}
                  />
                  <span className="text-[11px] font-semibold text-slate-100 truncate">
                    {isEn ? st.titleEn : st.titleVi}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[9.5px] text-slate-400 truncate">
                  {st.energyLabel}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 md:grid-cols-[1.2fr_1fr] items-center rounded border border-slate-800/80 bg-[#060B18] p-3">
          <div>
            <div className="font-semibold text-slate-100">
              {isEn ? activeState.titleEn : activeState.titleVi}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              {isEn ? activeState.descEn : activeState.descVi}
            </p>
            <div className="mt-2 font-mono text-[10px] text-slate-400">
              {isEn
                ? 'Active structure stabilizing interactions (measured from coordinates): '
                : 'Tương tác ổn định đo từ tọa độ cấu trúc đang mở: '}
              <span className="text-emerald-300 tabular-nums">
                {stabilizingStats.saltBridges} {isEn ? 'salt-bridge pairs (<4.5 Å)' : 'cầu muối (<4.5 Å)'} ·{' '}
                {stabilizingStats.disulfides} S–S
              </span>
            </div>
          </div>

          {/* Clean Folding Funnel SVG Diagram */}
          <svg viewBox="0 0 280 110" className="w-full h-28">
            <path
              d="M 25 14 Q 80 35 105 92 Q 125 98 145 92 Q 170 48 195 66 Q 225 45 258 14"
              fill="none"
              stroke="#334155"
              strokeWidth="1.5"
            />
            {/* Native basin */}
            <circle
              cx="125"
              cy="91"
              r={selectedState === 'native' ? 6 : 4}
              fill="#10B981"
              opacity={selectedState === 'native' ? 1 : 0.45}
            />
            <text x="108" y="106" fill="#34D399" fontSize="8.5" fontFamily="monospace">
              Native Min
            </text>
            {/* Unfolded */}
            <circle
              cx="45"
              cy="22"
              r={selectedState === 'unfolded' ? 6 : 4}
              fill="#94A3B8"
              opacity={selectedState === 'unfolded' ? 1 : 0.45}
            />
            <text x="16" y="12" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
              Unfolded
            </text>
            {/* Intermediate */}
            <circle
              cx="88"
              cy="56"
              r={selectedState === 'intermediate' ? 6 : 4}
              fill="#38BDF8"
              opacity={selectedState === 'intermediate' ? 1 : 0.45}
            />
            <text x="48" y="64" fill="#38BDF8" fontSize="8" fontFamily="monospace">
              Intermediate
            </text>
            {/* Misfolded trap */}
            <circle
              cx="192"
              cy="64"
              r={selectedState === 'misfolded' ? 6 : 4}
              fill="#F59E0B"
              opacity={selectedState === 'misfolded' ? 1 : 0.45}
            />
            <text x="172" y="80" fill="#F59E0B" fontSize="8" fontFamily="monospace">
              Misfolded
            </text>
            {/* Aggregate deep trap */}
            <path d="M 218 48 Q 238 98 260 54" fill="none" stroke="#F43F5E" strokeWidth="1.3" strokeDasharray="3 2" />
            <circle
              cx="239"
              cy="75"
              r={selectedState === 'aggregate' ? 6 : 4}
              fill="#F43F5E"
              opacity={selectedState === 'aggregate' ? 1 : 0.45}
            />
            <text x="218" y="92" fill="#F43F5E" fontSize="8" fontFamily="monospace">
              Aggregate
            </text>
          </svg>
        </div>
      </div>

      {/* Real 3D Chaperone Showcase + Intrinsically Disordered Regions (IDRs) */}
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
            <Flame className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'Real 3D Chaperone & Chaperonin Showcase (Click to Load)'
                : 'Bộ sưu tập Chaperone & Chaperonin 3D Thực nghiệm (Nhấn để Tải)'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {CHAPERONE_CARDS.map((ch) => {
              const isCurrent = record.pdbId?.toUpperCase() === ch.pdbId;
              return (
                <button
                  key={ch.pdbId}
                  type="button"
                  onClick={() => onLoadPdb(ch.pdbId)}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : 'border-slate-800 bg-[#0A1224] hover:border-emerald-500/45'
                  }`}
                >
                  <div className="font-mono text-[10.5px] font-semibold text-emerald-300">
                    {ch.title}
                  </div>
                  <p className="mt-1 text-[10.5px] text-slate-300 leading-relaxed">
                    {isEn ? ch.roleEn : ch.roleVi}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Intrinsically Disordered Regions (IDR) & AlphaFold Ensemble Context */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-violet-300">
              <GitBranch className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? 'Intrinsically Disordered Regions (IDRs)'
                  : 'Vùng Vô định hình (IDR) & Tính Linh động'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleHighlightIdrOrFlexible}
              className="rounded border border-violet-500/45 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] text-violet-200 hover:bg-violet-500/20"
            >
              {isEn ? 'Highlight in 3D' : 'Tô vùng linh động 3D'}
            </button>
          </div>

          <p className="text-[11px] text-slate-300 leading-relaxed">
            {record.provenance.kind === 'predicted'
              ? isEn
                ? `AlphaFold model reports ${stabilizingStats.lowPlddtRegions.length} continuous low-confidence segments (pLDDT < 50), commonly corresponding to conformationally flexible IDRs or linkers rather than fixed 3D helices.`
                : `Mô hình AlphaFold ghi nhận ${stabilizingStats.lowPlddtRegions.length} đoạn độ tin cậy thấp (pLDDT < 50), thường tương ứng vùng vô định hình linh động (IDR) thay vì cấu trúc cứng cố định.`
              : isEn
                ? `Experimental PDB record tracks ${stabilizingStats.totalMissing} unmodeled missing residues (disordered loops/tails lacking electron density) without inventing coordinates.`
                : `Cấu trúc thực nghiệm ghi nhận ${stabilizingStats.totalMissing} amino acid thiếu mật độ điện tử (đuôi/vòng linh động), được đánh dấu an toàn mà không bịa tọa độ.`}
          </p>

          {record.uniprotAccession && record.provenance.kind !== 'predicted' && (
            <button
              type="button"
              onClick={() => onLoadAlphaFold(record.uniprotAccession!)}
              className="inline-flex items-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? `Load AlphaFold (${record.uniprotAccession}) to inspect full-length pLDDT & IDRs`
                  : `Tải AlphaFold (${record.uniprotAccession}) để xem toàn trình tự & vùng pLDDT thấp`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
