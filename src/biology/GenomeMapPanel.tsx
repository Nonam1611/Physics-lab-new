import { Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { ComputedGeneState, CustomGeneRecord, OrganismProfile } from './types';

interface GenomeMapPanelProps {
  organism: OrganismProfile;
  geneState: ComputedGeneState;
  customGenes?: CustomGeneRecord[];
  selectedNtIndex: number;
  onSelectGene: (geneId: string) => void;
  onDeleteCustomGene?: (id: string) => void;
  onOpenComposer?: () => void;
  onSelectNtIndex: (idx: number) => void;
  onFocus3DRange: (startIdx: number) => void;
}

export function GenomeMapPanel({
  organism,
  geneState,
  customGenes = [],
  selectedNtIndex,
  onSelectGene,
  onDeleteCustomGene,
  onOpenComposer,
  onSelectNtIndex,
  onFocus3DRange,
}: GenomeMapPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const isCircular = organism.genomeTopology === 'circular_dsdna';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-emerald-50">
            {isEn ? 'Mode B — Synchronized Genome Map' : 'Mode B — Bản đồ Bộ gene (Đồng bộ 3D)'}
          </h3>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
            {organism.genomeSizeLabel} · {organism.genomeTopology}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] tabular-nums text-emerald-300">
            {organism.genes.length + customGenes.length} {isEn ? 'loci' : 'vùng gene'}
          </span>
          {onOpenComposer && (
            <button
              type="button"
              onClick={onOpenComposer}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isEn ? 'Import DNA/FASTA' : 'Nhập Gene tùy ý'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Circular vs Linear Genome Diagram */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#040814] p-4">
        {isCircular ? (
          <div className="grid gap-4 md:grid-cols-[200px_1fr] items-center">
            <svg viewBox="0 0 220 220" className="mx-auto h-44 w-44" role="img" aria-label="Circular bacterial genome">
              <circle cx="110" cy="110" r="82" fill="none" stroke="#1E293B" strokeWidth="10" />
              <circle cx="110" cy="110" r="82" fill="none" stroke="#10B981" strokeOpacity="0.28" strokeWidth="2" />
              {/* oriC marker */}
              <circle cx="110" cy="28" r="5" fill="#F59E0B" />
              <text x="110" y="18" textAnchor="middle" fontSize="9" fill="#F59E0B" fontFamily="JetBrains Mono, monospace">
                oriC
              </text>
              {organism.genes.map((g, i) => {
                const angles = [0.65, 2.35, 4.4];
                const ang = angles[i % angles.length];
                const gx = 110 + Math.cos(ang - Math.PI / 2) * 82;
                const gy = 110 + Math.sin(ang - Math.PI / 2) * 82;
                const active = g.id === geneState.gene.id;
                return (
                  <g
                    key={g.id}
                    onClick={() => {
                      onSelectGene(g.id);
                      onFocus3DRange(0);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={gx}
                      cy={gy}
                      r={active ? 10 : 7}
                      fill={active ? '#34D399' : '#0F172A'}
                      stroke={active ? '#ECFDF5' : '#22D3EE'}
                      strokeWidth="2"
                    />
                    <text
                      x={110 + Math.cos(ang - Math.PI / 2) * 56}
                      y={110 + Math.sin(ang - Math.PI / 2) * 56 + 3}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill={active ? '#6EE7B7' : '#94A3B8'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {g.symbol}
                    </text>
                  </g>
                );
              })}
              <text x="110" y="106" textAnchor="middle" fontSize="10" fill="#CBD5E1" fontFamily="JetBrains Mono, monospace">
                E. coli
              </text>
              <text x="110" y="121" textAnchor="middle" fontSize="9" fill="#64748B" fontFamily="JetBrains Mono, monospace">
                4.64 Mb dsDNA
              </text>
            </svg>

            <div className="space-y-2">
              {organism.genes.map((g) => {
                const active = g.id === geneState.gene.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSelectGene(g.id);
                      onFocus3DRange(0);
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/12 text-emerald-50'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-300">
                        {g.symbol}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {g.genomeStartBp.toLocaleString()}–{g.genomeEndBp.toLocaleString()} bp · {g.strand} strand
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium">{isEn ? g.nameEn : g.nameVi}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {g.category === 'functional_rna'
                        ? isEn
                          ? 'Functional ncRNA (skips translation)'
                          : 'RNA chức năng (không dịch mã)'
                        : isEn
                          ? 'Protein-coding ORF'
                          : 'Gene mã hóa protein'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Linear viral genome track */}
            <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
              <span>5'</span>
              <span>{organism.genomeSizeLabel}</span>
              <span>3'</span>
            </div>
            <div className="relative h-9 rounded-lg border border-slate-800 bg-[#0A1224] px-3 flex items-center gap-3">
              <div className="h-1 flex-1 rounded bg-slate-800 relative">
                {organism.genes.map((g, idx) => {
                  const active = g.id === geneState.gene.id;
                  const leftPct = idx === 0 ? 18 : 62;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onSelectGene(g.id);
                        onFocus3DRange(0);
                      }}
                      style={{ left: `${leftPct}%` }}
                      className={`absolute -top-3.5 -translate-x-1/2 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400'
                      }`}
                    >
                      {g.symbol} →
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {organism.genes.map((g) => {
                const active = g.id === geneState.gene.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSelectGene(g.id);
                      onFocus3DRange(0);
                    }}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/12 text-emerald-50'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-emerald-300">{g.symbol}</span>
                      <span className="tabular-nums text-slate-400">
                        {g.genomeStartBp.toLocaleString()}–{g.genomeEndBp.toLocaleString()} nt
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium">{isEn ? g.nameEn : g.nameVi}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Synchronized Base-Pair Region Map + Clickable 3D Focus Window */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-emerald-100">
            {isEn
              ? `Active Gene Architecture: ${geneState.gene.symbol}`
              : `Cấu trúc vùng trên ${geneState.gene.symbol}`}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {isEn ? 'Click region to center 3D camera' : 'Nhấn vùng để định vị camera 3D'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {geneState.gene.regions.map((reg) => {
            const len = reg.endIdx - reg.startIdx + 1;
            const inReg =
              selectedNtIndex >= reg.startIdx && selectedNtIndex <= reg.endIdx;
            return (
              <button
                key={`${reg.role}-${reg.startIdx}`}
                type="button"
                onClick={() => {
                  onSelectNtIndex(reg.startIdx);
                  onFocus3DRange(Math.max(0, reg.startIdx - 2));
                }}
                className={`rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                  inReg
                    ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span
                    className="inline-block h-2 w-2 rounded-xs"
                    style={{ backgroundColor: reg.color }}
                  />
                  <span>{isEn ? reg.labelEn : reg.labelVi}</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                  nt {reg.startIdx + 1}–{reg.endIdx + 1} ({len})
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Saved Custom & CRISPR-Edited Constructs */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-cyan-200">
            {isEn ? 'Custom & CRISPR-Edited Constructs' : 'Thư viện Gene Tùy chỉnh & Biến thể CRISPR'}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {customGenes.length}
          </span>
        </div>

        {customGenes.length === 0 ? (
          <p className="mt-2 text-[11px] text-slate-400">
            {isEn
              ? 'No custom DNA/mRNA sequences imported yet. Click "Import DNA/FASTA" above to compile one into 3D.'
              : 'Chưa có chuỗi tùy chỉnh nào. Nhấn "Nhập Gene tùy ý" ở trên để dán chuỗi DNA/mRNA/FASTA và xem 3D.'}
          </p>
        ) : (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {customGenes.map((rec) => {
              const active = rec.gene.id === geneState.gene.id;
              return (
                <div
                  key={rec.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                      : 'border-slate-800 bg-[#040814] text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectGene(rec.gene.id);
                      onFocus3DRange(0);
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300 truncate">
                      <span>{rec.symbol}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">{rec.gene.acidKind}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-300">
                      {isEn ? rec.nameEn : rec.nameVi}
                    </div>
                  </button>
                  {onDeleteCustomGene && (
                    <button
                      type="button"
                      aria-label={`Delete ${rec.symbol}`}
                      onClick={() => onDeleteCustomGene(rec.id)}
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
