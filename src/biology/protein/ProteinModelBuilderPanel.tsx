import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Database,
  Dna,
  Loader2,
  Search,
  Wrench,
} from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { ComputedGeneState } from '../types';
import { getAminoAcidSpec } from './aminoAcidMeta';
import {
  fetchUniProtSummary,
  searchProteinsCatalogRemote,
  type ClientProteinSearchHit,
  type ClientUniProtSummary,
} from './proteinDataClient';
import { CURATED_PROTEIN_LIBRARY } from './proteinLibrary';
import type { AssemblyViewMode, ProteinRecord } from './proteinTypes';

interface ProteinModelBuilderPanelProps {
  geneState: ComputedGeneState;
  activeRecord: ProteinRecord;
  assemblyMode: AssemblyViewMode;
  onLoadPdb: (pdbId: string, nameOverride?: string) => Promise<void>;
  onLoadAlphaFold: (uniprotAccession: string, nameOverride?: string) => Promise<void>;
  onChangeAssemblyMode: (mode: AssemblyViewMode) => void;
  isLoading: boolean;
}

export function ProteinModelBuilderPanel({
  geneState,
  activeRecord,
  assemblyMode,
  onLoadPdb,
  onLoadAlphaFold,
  onChangeAssemblyMode,
  isLoading,
}: ProteinModelBuilderPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const genePolypeptideSeq = useMemo(
    () => geneState.polypeptide.map((c) => c.aminoAcidCode1).join(''),
    [geneState.polypeptide]
  );

  const [sequenceInput, setSequenceInput] = useState<string>(genePolypeptideSeq || 'MVLSEGEWQLVLHVWAKVEADVAGHGQDILIRLFKSHPETLEKFDRFKHLKTEAEMKASEDLKKHGVTVLTALGAILKKKGHHEAELKPLAQSHATKHKIPIKYLEFISEAIIHVLHSRHPGDFGADAQGAMNKALELFRKDIAAKYKELGYQG');
  const [searchQuery, setSearchQuery] = useState<string>('Aquaporin');
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<ClientProteinSearchHit[]>([]);
  const [uniprotDetail, setUniprotDetail] = useState<ClientUniProtSummary | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const parsedSequenceResidues = useMemo(() => {
    const cleaned = sequenceInput
      .toUpperCase()
      .replace(/[^ACDEFGHIKLMNPQRSTVWY]/g, '')
      .slice(0, 600);
    return cleaned.split('').map((aa, idx) => ({
      pos: idx + 1,
      spec: getAminoAcidSpec(aa),
    }));
  }, [sequenceInput]);

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setLookupError(null);
    setUniprotDetail(null);
    try {
      // Direct PDB 4-char check
      if (/^[0-9][A-Za-z0-9]{3}$/.test(q)) {
        await onLoadPdb(q.toUpperCase());
        setSearching(false);
        return;
      }
      // Direct UniProt accession check
      if (/^[OPQ][0-9][A-Z0-9]{3}[0-9]$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}$/i.test(q)) {
        const summary = await fetchUniProtSummary(q);
        setUniprotDetail(summary);
        setSequenceInput(summary.sequence);
        setSearching(false);
        return;
      }
      const hits = await searchProteinsCatalogRemote(q);
      setSearchHits(hits);
      if (hits.length === 0) {
        setLookupError(
          isEn
            ? 'No matching RCSB PDB or UniProt entries found.'
            : 'Không tìm thấy mục phù hợp trên RCSB PDB hoặc UniProt.'
        );
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setSearching(false);
    }
  };

  const handleLoadUniProt = async (acc: string) => {
    setSearching(true);
    setLookupError(null);
    try {
      const summary = await fetchUniProtSummary(acc);
      setUniprotDetail(summary);
      if (summary.sequence) setSequenceInput(summary.sequence);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'UniProt lookup error');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header + Scientific Guardrail */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            <Wrench className="h-3.5 w-3.5" />
            <span>{isEn ? 'Part I · Protein Model Builder & External Lookup' : 'Trình Dựng & Tra cứu Cấu trúc Protein'}</span>
          </div>
          <h3 className="mt-1 text-sm font-semibold text-slate-100">
            {isEn
              ? 'Sequence Inspection, PDB / AlphaFold / UniProt Lookup & Subunit Assembly'
              : 'Kiểm tra Trình tự, Tra cứu PDB / AlphaFold / UniProt & Ghép Tổ hợp'}
          </h3>
        </div>
        <div className="max-w-md rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-100">
          {isEn
            ? 'Note: Structural exploration & assembly interface using real RCSB PDB / AlphaFold DB / UniProt records — does not predict ab initio 3D folds from arbitrary text.'
            : 'Lưu ý: Công cụ ghép & tra cứu cấu trúc từ dữ liệu thực RCSB PDB / AlphaFold / UniProt — không tự suy diễn nếp gấp 3D mới từ chuỗi tùy ý.'}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* LEFT COLUMN: Sequence Loader + Amino Acid Position Inspector */}
        <div className="space-y-3 rounded-lg border border-slate-800 bg-[#040814] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
              {isEn ? '1. Polypeptide Sequence Buffer' : '1. Trình tự Polypeptide'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {genePolypeptideSeq.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSequenceInput(genePolypeptideSeq)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Dna className="h-3 w-3" />
                  <span>
                    {isEn ? `From Gene ${geneState.gene.symbol}` : `Từ Gene ${geneState.gene.symbol}`} (
                    {genePolypeptideSeq.length} aa)
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const firstPoly = activeRecord.chains.find((c) => c.polymerType === 'polypeptide');
                  if (firstPoly) setSequenceInput(firstPoly.sequence1Letter);
                }}
                className="rounded border border-slate-700 bg-[#0A1224] px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-400"
              >
                {isEn ? 'From Active 3D' : 'Từ 3D đang mở'}
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            value={sequenceInput}
            onChange={(e) => setSequenceInput(e.target.value)}
            placeholder="Paste 1-letter amino acid sequence (e.g. MVLSEGEWQL...)"
            className="w-full rounded-lg border border-slate-800 bg-[#0A1224] p-2 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
          />

          <div className="flex items-center justify-between text-[10.5px] text-slate-400 font-mono">
            <span>
              {parsedSequenceResidues.length} {isEn ? 'valid amino acids' : 'amino acid hợp lệ'}
            </span>
            <span>
              {isEn ? 'Click position below to inspect chemistry' : 'Nhấn vị trí bên dưới để xem tính chất'}
            </span>
          </div>

          <div className="max-h-[110px] overflow-y-auto flex flex-wrap gap-1 rounded border border-slate-800/80 bg-[#0A1224] p-1.5">
            {parsedSequenceResidues.slice(0, 180).map((item) => (
              <span
                key={item.pos}
                title={`#${item.pos} ${item.spec.code3} (${item.spec.nameEn}) · ${item.spec.chemicalClass} · KD ${item.spec.hydrophobicity}`}
                className="rounded border border-slate-800 bg-[#040814] px-1 py-0.5 font-mono text-[10px] text-slate-200"
              >
                <span className="text-[8.5px] text-slate-500 mr-0.5">{item.pos}</span>
                {item.spec.code1}
              </span>
            ))}
            {parsedSequenceResidues.length > 180 && (
              <span className="font-mono text-[10px] text-slate-500 px-1">
                +{parsedSequenceResidues.length - 180} more
              </span>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Live RCSB PDB / UniProt / AlphaFold DB Search & Assembly Configurator */}
        <div className="space-y-3 rounded-lg border border-slate-800 bg-[#040814] p-3">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? '2. Search Official Databases (RCSB PDB · UniProt · AlphaFold DB)'
              : '2. Tra cứu Cơ sở dữ liệu Chính thức (RCSB PDB · UniProt · AlphaFold)'}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              placeholder={
                isEn
                  ? 'PDB ID (1AOI), UniProt (P02185), or protein name...'
                  : 'Mã PDB (1AOI), UniProt (P02185) hoặc tên protein...'
              }
              className="flex-1 rounded-lg border border-slate-800 bg-[#0A1224] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching || isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-[#040814] hover:bg-emerald-400 disabled:opacity-50"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              <span>{isEn ? 'Search' : 'Tra cứu'}</span>
            </button>
          </div>

          {lookupError && (
            <div className="flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{lookupError}</span>
            </div>
          )}

          {/* UniProt Selected Entry Card (shows mapped PDBs + AlphaFold direct load) */}
          {uniprotDetail && (
            <div className="rounded-lg border border-cyan-500/35 bg-[#0A1224] p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10.5px] text-cyan-300">
                    UniProt {uniprotDetail.accession} · {uniprotDetail.organism}
                  </div>
                  <div className="font-semibold text-slate-100">{uniprotDetail.proteinName}</div>
                </div>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onLoadAlphaFold(uniprotDetail.accession, uniprotDetail.proteinName)}
                  className="rounded border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 font-mono text-[10px] text-cyan-100 hover:bg-cyan-500/30 shrink-0"
                >
                  Load AlphaFold 3D
                </button>
              </div>
              {uniprotDetail.pdbRefs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {uniprotDetail.pdbRefs.slice(0, 6).map((ref) => (
                    <button
                      key={ref.pdbId}
                      type="button"
                      disabled={isLoading}
                      onClick={() => onLoadPdb(ref.pdbId, uniprotDetail.proteinName)}
                      className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-200 hover:bg-emerald-500/20"
                    >
                      PDB {ref.pdbId} {ref.resolution ? `(${ref.resolution})` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Search Hits */}
          {searchHits.length > 0 && (
            <div className="max-h-[135px] space-y-1.5 overflow-y-auto pr-1">
              {searchHits.map((hit) => (
                <div
                  key={`${hit.source}-${hit.id}`}
                  className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-emerald-300">
                      <Database className="h-3 w-3 shrink-0" />
                      <span>
                        {hit.source} · {hit.id}
                      </span>
                      {hit.resolution ? (
                        <span className="text-slate-400">({hit.resolution.toFixed(2)} Å)</span>
                      ) : null}
                    </div>
                    <div className="truncate text-[11px] text-slate-200">{hit.title}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {hit.source === 'RCSB PDB' ? (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => onLoadPdb(hit.id, hit.title)}
                        className="rounded border border-emerald-400 bg-emerald-500/15 px-2 py-1 font-mono text-[10px] text-emerald-100 hover:bg-emerald-500/25"
                      >
                        Load PDB
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLoadUniProt(hit.id)}
                          className="rounded border border-slate-700 px-2 py-1 font-mono text-[10px] text-slate-200 hover:border-cyan-400"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => onLoadAlphaFold(hit.id, hit.title)}
                          className="rounded border border-cyan-400 bg-cyan-500/15 px-2 py-1 font-mono text-[10px] text-cyan-100 hover:bg-cyan-500/25"
                        >
                          AlphaFold
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Assembly & Configuration Comparison Bar */}
          <div className="rounded-lg border border-slate-800 bg-[#0A1224] p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {isEn ? 'Compare Configuration:' : 'So sánh Cấu hình:'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChangeAssemblyMode('biological_assembly')}
                className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                  assemblyMode === 'biological_assembly'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-700 text-slate-300'
                }`}
              >
                Biological Assembly ({activeRecord.chains.length} chains)
              </button>
              <button
                type="button"
                onClick={() => onChangeAssemblyMode('asymmetric_unit')}
                className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                  assemblyMode === 'asymmetric_unit'
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 text-slate-300'
                }`}
              >
                Asymmetric Unit ({activeRecord.asymmetricChainIds.length} chains)
              </button>
              {activeRecord.uniprotAccession && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onLoadAlphaFold(activeRecord.uniprotAccession!)}
                  className="rounded border border-cyan-500/45 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
                >
                  AlphaFold ({activeRecord.uniprotAccession})
                </button>
              )}
            </div>
          </div>

          {/* Quick-Access Curated Verified References */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="font-mono text-[10px] text-slate-500">
              {isEn ? 'Verified Library:' : 'Thư viện chuẩn:'}
            </span>
            {CURATED_PROTEIN_LIBRARY.map((entry) => {
              const active = activeRecord.pdbId === entry.pdbId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => onLoadPdb(entry.pdbId)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/50'
                  }`}
                >
                  {active && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                  <span>
                    {entry.pdbId} · {entry.nameEn.split('(')[0].trim()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
