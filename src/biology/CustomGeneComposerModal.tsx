import { useMemo, useState } from 'react';
import { CheckCircle2, Dna, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  CURATED_CUSTOM_GENE_SAMPLES,
  saveCustomGeneRecord,
} from './customGeneStore';
import { compileCustomSequenceToGene } from './molecularEngineeringEngine';
import type { CustomGeneRecord, NucleicAcidKind } from './types';

interface CustomGeneComposerModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (record: CustomGeneRecord, updatedAll: CustomGeneRecord[]) => void;
}

export function CustomGeneComposerModal({
  open,
  onClose,
  onSaved,
}: CustomGeneComposerModalProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [symbol, setSymbol] = useState<string>('eGFP_mini');
  const [nameInput, setNameInput] = useState<string>('');
  const [acidChoice, setAcidChoice] = useState<'auto' | NucleicAcidKind>('auto');
  const [sequenceInput, setSequenceInput] = useState<string>(
    CURATED_CUSTOM_GENE_SAMPLES[0].sequence
  );

  const compilation = useMemo(
    () =>
      compileCustomSequenceToGene(sequenceInput, {
        symbol,
        nameVi: nameInput || undefined,
        nameEn: nameInput || undefined,
        acidKind: acidChoice,
      }),
    [sequenceInput, symbol, nameInput, acidChoice]
  );

  if (!open) return null;

  const handleSave = () => {
    if (!compilation.valid || !compilation.geneDefinition) return;
    const record: CustomGeneRecord = {
      id: compilation.geneDefinition.id,
      symbol: compilation.geneDefinition.symbol,
      nameVi: compilation.geneDefinition.nameVi,
      nameEn: compilation.geneDefinition.nameEn,
      sourceKind: 'user_input',
      createdAt: new Date().toISOString(),
      gene: compilation.geneDefinition,
    };
    const nextList = saveCustomGeneRecord(record);
    onSaved(record, nextList);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Custom DNA / mRNA / FASTA Compiler' : 'Trình biên dịch DNA / mRNA / FASTA'}
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-emerald-500/35 bg-[#0A1224] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-emerald-500/20 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Dna className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-emerald-100">
              {isEn
                ? 'Custom DNA / mRNA / FASTA → 3D Gene Compiler'
                : 'Biên dịch Chuỗi DNA / mRNA / FASTA tùy ý → Mô hình 3D'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-slate-700 p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Quick Sample Loaders */}
          <div>
            <div className="mb-1.5 font-mono text-[11px] text-slate-400">
              {isEn ? 'Quick Starter Templates:' : 'Nạp nhanh trình tự mẫu:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CURATED_CUSTOM_GENE_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSymbol(s.symbol);
                    setNameInput(isEn ? s.nameEn : s.nameVi);
                    setAcidChoice(s.acidKind);
                    setSequenceInput(s.sequence);
                  }}
                  className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 font-mono text-[11px] text-cyan-200 hover:border-cyan-400"
                >
                  {s.symbol} ({s.acidKind})
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-slate-400">
                {isEn ? 'Gene Symbol' : 'Ký hiệu Gene'}
              </span>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="eGFP_mini"
                className="w-full rounded-lg border border-slate-700 bg-[#040814] px-3 py-1.5 font-mono text-xs text-emerald-200"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-slate-400">
                {isEn ? 'Custom Name (Optional)' : 'Tên mô tả (Tùy chọn)'}
              </span>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={isEn ? 'Reporter gene...' : 'Đoạn gene nghiên cứu...'}
                className="w-full rounded-lg border border-slate-700 bg-[#040814] px-3 py-1.5 text-xs text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-slate-400">
                {isEn ? 'Nucleic Acid Mode' : 'Loại mạch'}
              </span>
              <select
                value={acidChoice}
                onChange={(e) => setAcidChoice(e.target.value as 'auto' | NucleicAcidKind)}
                className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 font-mono text-xs text-slate-100"
              >
                <option value="auto">{isEn ? 'Auto-detect (T→DNA, U→RNA)' : 'Tự nhận diện (T→DNA, U→RNA)'}</option>
                <option value="DNA">dsDNA (5’→3’)</option>
                <option value="RNA">+ssRNA (5’→3’)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-mono text-[11px] text-slate-400">
              {isEn
                ? 'Paste raw DNA/mRNA or FASTA (>header optional, 18–6000 nt):'
                : 'Dán trình tự DNA/mRNA hoặc FASTA (>header tùy chọn, 18–6000 nt):'}
            </span>
            <textarea
              rows={5}
              value={sequenceInput}
              onChange={(e) => setSequenceInput(e.target.value)}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-700 bg-[#040814] p-3 font-mono text-xs leading-relaxed text-emerald-200 focus:border-emerald-400 focus:outline-none"
            />
          </label>

          {/* Errors / Warnings */}
          {compilation.errors.length > 0 && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200">
              {compilation.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          {compilation.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-amber-200">
              {compilation.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          {/* Live Biophysical Preview */}
          {compilation.valid && (
            <div className="rounded-lg border border-emerald-500/25 bg-[#040814] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-medium text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isEn ? 'Valid Sequence Compiled' : 'Biên dịch trình tự hợp lệ'} ·{' '}
                  {compilation.acidKind} ({compilation.normalizedSeq5to3.length} nt)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums sm:grid-cols-4">
                <div>
                  <span className="text-slate-400">GC%: </span>
                  <span className="text-cyan-300">{compilation.gcPercent}%</span>
                </div>
                <div>
                  <span className="text-slate-400">Tm: </span>
                  <span className="text-amber-300">{compilation.tmCelsius}°C</span>
                </div>
                <div>
                  <span className="text-slate-400">ORF: </span>
                  <span className="text-emerald-300">
                    {compilation.detectedOrf
                      ? `Frame ${compilation.detectedOrf.frame} (${compilation.detectedOrf.aminoAcidCount} aa)`
                      : isEn
                        ? 'None (ncRNA)'
                        : 'Không có'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">PAM / Cut: </span>
                  <span className="text-violet-300">
                    {compilation.pamSites.length} PAM · {compilation.restrictionSites.length} RE
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-emerald-500/20 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:border-slate-500"
          >
            {isEn ? 'Cancel' : 'Hủy'}
          </button>
          <button
            type="button"
            disabled={!compilation.valid}
            onClick={handleSave}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#040814] disabled:opacity-40 hover:bg-emerald-400"
          >
            {isEn
              ? 'Save & Activate in 3D Lab →'
              : 'Lưu & Mở trong Phòng thí nghiệm 3D →'}
          </button>
        </div>
      </div>
    </div>
  );
}
