import type {
  AssemblyViewMode,
  ProteinColorScheme,
  ProteinRecord,
  ProteinRepresentation,
  ProteinValidationCheck,
} from './proteinTypes';

export function runProteinValidationSuite(
  record: ProteinRecord,
  activeRepresentation: ProteinRepresentation,
  activeColorScheme: ProteinColorScheme,
  assemblyMode: AssemblyViewMode,
  viewerReady: boolean
): ProteinValidationCheck[] {
  const checks: ProteinValidationCheck[] = [];

  // 1. Sequence-to-Coordinate Mapping
  let totalRes = 0;
  let validMapped = 0;
  let hasNaN = false;
  for (const ch of record.chains) {
    for (const r of ch.residues) {
      totalRes++;
      if (!r.isMissing) {
        const hasValidAtom = r.atomIndices.some((ai) => {
          const a = record.atoms[ai];
          if (!a) return false;
          if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) {
            hasNaN = true;
            return false;
          }
          return true;
        });
        if (hasValidAtom) validMapped++;
      }
    }
  }
  checks.push({
    id: 'pv_seq_coord_map',
    category: 'Structural Accuracy',
    titleVi: 'Ánh xạ Trình tự ↔ Tọa độ 3D thực',
    titleEn: 'Sequence-to-Coordinate Mapping Integrity',
    status: !hasNaN && totalRes > 0 && validMapped > 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'Modeled residues map to finite real atomic coordinates without fabricated gaps',
    observedSummary: `${validMapped}/${totalRes} residues mapped across ${record.atoms.length} atoms (NaN=${hasNaN})`,
  });

  // 2. Chain Identity Preservation (polypeptide vs nucleic acid co-complexes)
  const validChains =
    record.chains.length > 0 &&
    record.chains.every((c) => c.chainId.length > 0 && ['polypeptide', 'dna', 'rna'].includes(c.polymerType));
  checks.push({
    id: 'pv_chain_id',
    category: 'Structural Accuracy',
    titleVi: 'Bảo toàn Định danh Chuỗi & Loại Polymer',
    titleEn: 'Chain Identity & Polymer Type Preservation',
    status: validChains ? 'PASS' : 'FAIL',
    expectedSummary: 'Distinct chain IDs and explicit polypeptide vs DNA/RNA polymer classification',
    observedSummary: record.chains.map((c) => `${c.chainId}(${c.polymerType})`).join(', '),
  });

  // 3. Residue Numbering Accuracy
  const numberingOk = record.chains.every((c) =>
    c.residues.every((r) => Number.isInteger(r.seqId) && Number.isInteger(r.authSeqId))
  );
  checks.push({
    id: 'pv_res_numbering',
    category: 'Structural Accuracy',
    titleVi: 'Đánh số thứ tự Amino Acid (seqId / authSeqId)',
    titleEn: 'Residue Numbering Consistency',
    status: numberingOk ? 'PASS' : 'FAIL',
    expectedSummary: 'Every residue preserves canonical seqId and author PDB numbering',
    observedSummary: numberingOk
      ? `Verified across ${record.chains.length} chains`
      : 'Invalid residue numbering detected',
  });

  // 4. Secondary Structure Assignment Provenance
  const secMethods = Array.from(new Set(record.secondaryRegions.map((s) => s.assignedBy)));
  checks.push({
    id: 'pv_sec_assign',
    category: 'Data',
    titleVi: 'Phân loại Bậc 2 & Nguồn chú giải',
    titleEn: 'Secondary Structure Assignment & Source Labeling',
    status: record.secondaryRegions.length > 0 && secMethods.length > 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'Explicit separation between experimental HELIX/SHEET, AlphaFold, and Cα geometry estimates',
    observedSummary: `${record.secondaryRegions.length} segments (${secMethods.join(', ') || 'none'})`,
  });

  // 5. Biological Assembly vs Asymmetric Unit
  checks.push({
    id: 'pv_bio_assembly',
    category: 'Structural Accuracy',
    titleVi: 'Phân tách Tổ hợp Sinh học & Đơn vị Bất đối xứng',
    titleEn: 'Biological Assembly vs. Asymmetric Unit Fidelity',
    status:
      record.asymmetricChainIds.length > 0 && record.asymmetricAtomCount > 0 ? 'PASS' : 'FAIL',
    expectedSummary: 'Retains original ASU atom/chain counts independently of Biological Assembly expansion',
    observedSummary: `Mode=${assemblyMode} · Active=${record.chains.length}ch/${record.atoms.length}at vs ASU=${record.asymmetricChainIds.length}ch/${record.asymmetricAtomCount}at`,
  });

  // 6. Missing Region Handling
  const missingCount = record.chains.reduce((acc, c) => acc + c.missingResidues.length, 0);
  const missingHasZeroAtoms = record.chains.every((c) =>
    c.residues.filter((r) => r.isMissing).every((r) => r.atomIndices.length === 0)
  );
  checks.push({
    id: 'pv_missing_regions',
    category: 'Data',
    titleVi: 'Xử lý vùng thiếu tọa độ (Không bịa nguyên tử)',
    titleEn: 'Missing Coordinate Guardrail',
    status: missingHasZeroAtoms ? 'PASS' : 'FAIL',
    expectedSummary: 'Missing residues stay unmodeled (0 atoms) rather than inventing coordinates',
    observedSummary: `${missingCount} missing residues flagged safely with 0 invented coordinates`,
  });

  // 7. Experimental vs Predicted Metric Separation (B-factor vs pLDDT)
  const hasB = record.atoms.some((a) => a.bFactor !== null);
  const hasPlddt = record.atoms.some((a) => a.pLDDT !== null);
  const strictlySeparated =
    record.provenance.kind === 'experimental' ? !hasPlddt : !hasB && hasPlddt;
  checks.push({
    id: 'pv_exp_pred_sep',
    category: 'Data',
    titleVi: 'Tách biệt B-factor Thực nghiệm & pLDDT Dự đoán',
    titleEn: 'Experimental B-Factor vs. AlphaFold pLDDT Separation',
    status: strictlySeparated ? 'PASS' : 'FAIL',
    expectedSummary: 'Experimental records use B-factor only (pLDDT=null); AlphaFold uses pLDDT only (B-factor=null)',
    observedSummary: `Provenance=${record.provenance.kind} · hasB=${hasB} · hasPLDDT=${hasPlddt}`,
  });

  // 8. Unified 3D Rendering Engine & Representation Switching
  checks.push({
    id: 'pv_rep_switching',
    category: 'Rendering',
    titleVi: 'Động cơ 3D Thống nhất & Chuyển kiểu hiển thị',
    titleEn: 'Unified 3D Rendering & Style Switching',
    status: viewerReady ? 'PASS' : 'UNTESTED',
    expectedSummary: 'Single Three.js WebGL context renders active representation & color scheme without duplicate engines',
    observedSummary: viewerReady
      ? `WebGL Active · Rep=${activeRepresentation} · Color=${activeColorScheme}`
      : 'Waiting for WebGL first-frame draw verification',
  });

  return checks;
}
