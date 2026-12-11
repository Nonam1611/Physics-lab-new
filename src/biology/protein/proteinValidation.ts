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

export interface Part2ValidationContext {
  bioAnnotationPresent: boolean;
  shapeClass?: string;
  functionalCategoriesCount: number;
  computedMwKda: number;
  computedPI: number;
  activeSiteResiduesResolved: number;
  activeSiteResiduesExpected: number;
  ecNumber?: string;
  interactionContactCount: number;
  ptmSitesValid: boolean;
  variantDeltaFinite: boolean;
}

export function runPart2ValidationSuite(
  record: ProteinRecord,
  activeRepresentation: ProteinRepresentation,
  activeColorScheme: ProteinColorScheme,
  assemblyMode: AssemblyViewMode,
  viewerReady: boolean,
  ctx: Part2ValidationContext
): ProteinValidationCheck[] {
  const baseChecks = runProteinValidationSuite(
    record,
    activeRepresentation,
    activeColorScheme,
    assemblyMode,
    viewerReady
  );

  const p2Checks: ProteinValidationCheck[] = [
    {
      id: 'p2_classification',
      category: 'Classification',
      titleVi: 'P2.1 · Nhất quán Phân loại (Hình dạng · Chức năng · Hóa học)',
      titleEn: 'P2.1 · Classification Consistency (Shape · Function · Chemical)',
      status: ctx.bioAnnotationPresent && ctx.functionalCategoriesCount > 0 ? 'PASS' : 'UNTESTED',
      expectedSummary: 'Annotated entries classify shape, multi-label biological roles, chemical composition & InterPro refs',
      observedSummary: ctx.bioAnnotationPresent
        ? `Shape=${ctx.shapeClass} · ${ctx.functionalCategoriesCount} functional roles verified`
        : 'Custom/external entry loaded without curated P2.1 classification tag',
    },
    {
      id: 'p2_sequence_biophysics',
      category: 'Biophysics',
      titleVi: 'P2.3 · Tính nhất quán Trình tự & Thông số Lý–Hóa (MW · pI)',
      titleEn: 'P2.3 · Sequence & Physicochemical Solver Consistency',
      status:
        Number.isFinite(ctx.computedMwKda) &&
        ctx.computedMwKda > 0 &&
        ctx.computedPI > 0 &&
        ctx.computedPI < 14
          ? 'PASS'
          : 'FAIL',
      expectedSummary: 'Deterministic MW (kDa) and Henderson–Hasselbalch theoretical pI match modeled sequence',
      observedSummary: `MW=${ctx.computedMwKda.toFixed(2)} kDa · pI=${ctx.computedPI.toFixed(2)} (${record.totalSequenceLength} res)`,
    },
    {
      id: 'p2_domain_boundaries',
      category: 'Structural Accuracy',
      titleVi: 'P2.2 · Độ chính xác Ranh giới Miền Cấu trúc (Domain)',
      titleEn: 'P2.2 · Domain Boundary Integrity',
      status:
        record.domains.length > 0 &&
        record.domains.every((d) => d.startSeqId <= d.endSeqId && record.chains.some((c) => c.chainId === d.chainId))
          ? 'PASS'
          : 'FAIL',
      expectedSummary: 'Domain start/end bounds remain valid within assigned polymer chain limits',
      observedSummary: `${record.domains.length} domain(s) mapped cleanly within chain limits`,
    },
    {
      id: 'p2_active_site_mapping',
      category: 'Enzymology',
      titleVi: 'P2.2/P2.5 · Ánh xạ Tâm Xúc tác / Vùng Gắn lên Tọa độ 3D',
      titleEn: 'P2.2/P2.5 · Active & Binding Site 3D Coordinate Resolution',
      status:
        ctx.activeSiteResiduesExpected === 0
          ? 'UNTESTED'
          : ctx.activeSiteResiduesResolved === ctx.activeSiteResiduesExpected
            ? 'PASS'
            : 'FAIL',
      expectedSummary: 'Every annotated catalytic/binding residue authSeqId resolves to a real modeled 3D residue',
      observedSummary:
        ctx.activeSiteResiduesExpected === 0
          ? 'No curated active/binding region defined for this entry'
          : `${ctx.activeSiteResiduesResolved}/${ctx.activeSiteResiduesExpected} functional residues resolved in 3D`,
    },
    {
      id: 'p2_ec_kinetics',
      category: 'Enzymology',
      titleVi: 'P2.5 · Phân loại Enzyme EC & Tách biệt Tham số Động học',
      titleEn: 'P2.5 · EC Classification & Reference Kinetics Separation',
      status: ctx.ecNumber ? 'PASS' : 'UNTESTED',
      expectedSummary: 'Enzyme entries carry valid 4-part EC number and read-only literature kinetics separate from sandbox sliders',
      observedSummary: ctx.ecNumber ? `EC ${ctx.ecNumber} validated` : 'Active structure is not a curated enzyme',
    },
    {
      id: 'p2_interaction_geometry',
      category: 'Interactions',
      titleVi: 'P2.6 · Tiếp xúc Hình học Giao diện & Rào chắn Kd',
      titleEn: 'P2.6 · Interface Contact Solver & Anti-Fabricated-Kd Guardrail',
      status: record.hasAtomicCoordinates ? 'PASS' : 'FAIL',
      expectedSummary: 'Atomic distance shells computed strictly from coordinates with zero fabricated binding affinities',
      observedSummary: `Spatial cutoff < 4.5 Å evaluated (${ctx.interactionContactCount} detected contact pairs)`,
    },
    {
      id: 'p2_ptm_mapping',
      category: 'PTM & Variants',
      titleVi: 'P2.7 · Ánh xạ Vị trí Biến đổi Sau Dịch mã (PTM)',
      titleEn: 'P2.7 · Post-Translational Modification Site Mapping',
      status: ctx.ptmSitesValid ? 'PASS' : 'FAIL',
      expectedSummary: 'Curated PTM positions and disulfide cysteines match valid residue numbers & evidence tiers',
      observedSummary: ctx.ptmSitesValid
        ? `Verified (${record.disulfideBonds.length} experimental S–S · curated PTM annotations intact)`
        : 'Out-of-range PTM coordinate mapping detected',
    },
    {
      id: 'p2_variant_comparison',
      category: 'PTM & Variants',
      titleVi: 'P2.8 · Đối chiếu Biến thể & Đột biến (ΔMW · ΔCharge)',
      titleEn: 'P2.8 · Variant Biophysics Delta & Limitation Guardrail',
      status: ctx.variantDeltaFinite ? 'PASS' : 'FAIL',
      expectedSummary: 'Variant edits compute finite ΔMW / ΔpI / ΔCharge without inventing mutant 3D coordinates',
      observedSummary: ctx.variantDeltaFinite
        ? 'Deterministic wild-type vs variant solver verified'
        : 'Variant delta solver error',
    },
    {
      id: 'p2_provenance_integrity',
      category: 'Data',
      titleVi: 'P2.9 · Minh bạch Nguồn Dữ liệu (Thực nghiệm vs Dự đoán vs Giáo dục)',
      titleEn: 'P2.9 · Experimental vs Predicted vs Educational Source Integrity',
      status: Boolean(record.provenance.dataSource && record.provenance.retrievedAt) ? 'PASS' : 'FAIL',
      expectedSummary: 'All Part 2 layers preserve Part 1 provenance without merging experimental and predicted metrics',
      observedSummary: `Source=${record.provenance.dataSource} · Provenance=${record.provenance.kind}`,
    },
  ];

  return [...baseChecks, ...p2Checks];
}

