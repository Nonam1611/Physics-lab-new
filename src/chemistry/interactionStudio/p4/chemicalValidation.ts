import { parseChemicalFormulaScientific } from '../../reactionChamber/formulaParser.ts';
import type { ValidationCheckStatus } from '../types.ts';
import type {
  ChemicalReactionModel,
  P4ChemicalValidationCheck,
  P4ChemicalValidationReport,
  P4SolverDiagnostics,
} from './types.ts';

function sumElementsFromSpecies(
  list: ChemicalReactionModel['reactants']
): { counts: Record<string, number>; charge: number; parseErrors: string[] } {
  const counts: Record<string, number> = {};
  let charge = 0;
  const parseErrors: string[] = [];

  for (const sp of list) {
    const coeff = sp.stoichiometricCoefficient ?? 1;
    const parsed = parseChemicalFormulaScientific(sp.formula);
    if (!parsed.valid) {
      parseErrors.push(`${sp.formula}: ${parsed.errors.join(', ')}`);
      continue;
    }
    for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
      counts[el] = (counts[el] ?? 0) + cnt * coeff;
    }
    charge += parsed.formalCharge * coeff;
  }

  return { counts, charge, parseErrors };
}

function mapsEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  }
  return true;
}

export function validateChemicalReactionModel(
  reaction: ChemicalReactionModel,
  diagnostics?: P4SolverDiagnostics
): P4ChemicalValidationReport {
  const checks: P4ChemicalValidationCheck[] = [];

  // 1. Composition & Stoichiometric Element Balance (via canonical P1 formulaParser)
  const reactSum = sumElementsFromSpecies(reaction.reactants);
  const prodSum = sumElementsFromSpecies(reaction.products);
  const parseErrors = [...reactSum.parseErrors, ...prodSum.parseErrors];
  const elementsMatch =
    parseErrors.length === 0 && mapsEqual(reactSum.counts, prodSum.counts);

  checks.push({
    checkId: 'chk_element_balance',
    category: 'COMPOSITION',
    labelVi: 'Bảo toàn nguyên tố & Cân bằng tỷ lượng',
    status: elementsMatch ? 'PASSED' : 'FAILED',
    detailVi: elementsMatch
      ? `Bảo toàn nguyên tố chính xác: ${Object.entries(reactSum.counts)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')}.`
      : `Sai lệch công thức hoặc cân bằng: ${parseErrors.join('; ') || 'Số nguyên tử vế trái ≠ vế phải'}.`,
  });

  // 2. Charge Conservation
  const chargeMatch =
    reactSum.charge === prodSum.charge &&
    reaction.equations.netChargeReactants === reactSum.charge &&
    reaction.equations.netChargeProducts === prodSum.charge;

  checks.push({
    checkId: 'chk_charge_balance',
    category: 'CHARGE',
    labelVi: 'Bảo toàn điện tích ròng',
    status: chargeMatch ? 'PASSED' : 'FAILED',
    detailVi: chargeMatch
      ? `Điện tích vế đầu (${reactSum.charge >= 0 ? '+' : ''}${reactSum.charge}) = vế sản phẩm (${prodSum.charge >= 0 ? '+' : ''}${prodSum.charge}).`
      : `Lệch điện tích: vế đầu ${reactSum.charge}, vế sản phẩm ${prodSum.charge}.`,
  });

  // 3. Redox Oxidation-State Electron Accounting (when applicable)
  if (reaction.oxidationStateChanges.length > 0) {
    let eLost = 0;
    let eGained = 0;
    for (const ox of reaction.oxidationStateChanges) {
      if (ox.process === 'oxidation') eLost += ox.electronsPerAtom;
      if (ox.process === 'reduction') eGained += ox.electronsPerAtom;
    }
    const oxBalanced = eLost === eGained && eLost > 0;
    checks.push({
      checkId: 'chk_redox_electrons',
      category: 'CHARGE',
      labelVi: 'Cân bằng số oxi hóa & electron trao đổi',
      status: oxBalanced ? 'PASSED' : 'FAILED',
      detailVi: oxBalanced
        ? `Số e⁻ nhường (${eLost}) = số e⁻ nhận (${eGained}).`
        : `Số electron nhường (${eLost}) ≠ số electron nhận (${eGained}).`,
    });
  }

  // 4. Canonical Entity Linkage (No Duplicated Molecules)
  const linkedCount = [...reaction.reactants, ...reaction.products, ...reaction.catalysts].filter(
    (sp) =>
      Boolean(
        sp.reactionChamberCompoundId ||
          sp.reactionChamberSpeciesId ||
          sp.localPresetId ||
          sp.supplementaryEntityId
      )
  ).length;
  const totalSpecies = reaction.reactants.length + reaction.products.length + reaction.catalysts.length;
  const allLinked = linkedCount === totalSpecies && totalSpecies > 0;

  checks.push({
    checkId: 'chk_canonical_linkage',
    category: 'STRUCTURE',
    labelVi: 'Liên kết thực thể chuẩn P1 / ReactionChamber (Không nhân bản)',
    status: allLinked ? 'PASSED' : 'WARNING',
    detailVi: `${linkedCount}/${totalSpecies} tiểu phân tham chiếu trực tiếp thực thể chuẩn của ChemLab.`,
  });

  // 5. Mechanism Honesty (Never claim conceptual mechanism as validated elementary kinetics)
  const hasConceptualStages = reaction.reactionMechanism.some((st) => st.isConceptual);
  const atomMapped = reaction.atomMapping.length > 0;
  checks.push({
    checkId: 'chk_mechanism_honesty',
    category: 'REACTION_MECHANISM',
    labelVi: 'Phân tách cơ chế khái niệm & định lượng',
    status: hasConceptualStages ? 'WARNING' : 'PASSED',
    detailVi: hasConceptualStages
      ? `Các bước trung gian được gắn nhãn CONCEPTUAL minh bạch (không giả mạo quỹ đạo lượng tử). Ánh xạ nguyên tử: ${atomMapped ? `${reaction.atomMapping.length} cặp` : 'không có'}.`
      : 'Toàn bộ giai đoạn phản ánh trạng thái cân bằng định lượng.',
  });

  // 6. Numerical Diagnostics Check (if simulation diagnostics supplied)
  if (diagnostics) {
    const numOk =
      diagnostics.converged &&
      diagnostics.nonNegativeConcentrations &&
      diagnostics.massConservationError < 1e-6 &&
      diagnostics.chargeConservationError < 1e-6;
    checks.push({
      checkId: 'chk_numerical_solver',
      category: 'NUMERICAL',
      labelVi: 'Hội tụ bộ giải số, nồng độ không âm & bảo toàn khối lượng',
      status: numOk ? 'PASSED' : 'FAILED',
      detailVi: numOk
        ? `${diagnostics.methodUsed}: hội tụ sau ${diagnostics.iterations} vòng, sai số bảo toàn khối lượng ${diagnostics.massConservationError.toExponential(1)}, điện tích ${diagnostics.chargeConservationError.toExponential(1)}.`
        : `Cảnh báo hội tụ/bảo toàn: converged=${String(diagnostics.converged)}, nonNeg=${String(diagnostics.nonNegativeConcentrations)}.`,
    });
  }

  // 7. Provenance & Limitations Check
  const hasProvenance = reaction.scientificReferences.length > 0 && reaction.knownLimitations.length > 0;
  checks.push({
    checkId: 'chk_provenance',
    category: 'PROVENANCE',
    labelVi: 'Nguồn tham chiếu khoa học & Giới hạn mô hình',
    status: hasProvenance ? 'PASSED' : 'WARNING',
    detailVi: `${reaction.scientificReferences.length} nguồn tham chiếu · ${reaction.knownLimitations.length} giới hạn mô hình đã công bố.`,
  });

  let overallStatus: ValidationCheckStatus = 'PASSED';
  if (checks.some((c) => c.status === 'FAILED')) {
    overallStatus = 'FAILED';
  } else if (checks.some((c) => c.status === 'WARNING')) {
    overallStatus = 'WARNING';
  }

  return {
    reactionId: reaction.reactionId,
    overallStatus,
    validationBadge: reaction.validationStatus,
    equationBalanced: elementsMatch,
    atomMappingConserved: atomMapped,
    chargeConserved: chargeMatch,
    mechanismIsConceptualOnly: hasConceptualStages,
    checks,
  };
}
