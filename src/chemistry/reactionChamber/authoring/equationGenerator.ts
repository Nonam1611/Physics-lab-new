import { parseChemicalFormulaScientific } from '../formulaParser.ts';
import type { ReactionChamberDatabase } from '../types.ts';
import type { AuthoringParticipantEntry } from './types.ts';

function formatParticipantTerm(
  p: AuthoringParticipantEntry,
  includePhase: boolean
): string {
  const coeff =
    p.stoichiometric_coefficient && p.stoichiometric_coefficient > 1
      ? `${p.stoichiometric_coefficient}`
      : '';
  const phaseSuffix = includePhase && p.phase !== 'unknown' ? `(${p.phase})` : '';
  return `${coeff}${p.formula}${phaseSuffix}`;
}

/**
 * Generates molecular, complete ionic, and net ionic equations strictly from
 * structured AuthoringParticipantEntry records so formatted strings never become
 * the sole source of truth.
 */
export function generateStructuredEquations(
  participants: AuthoringParticipantEntry[],
  reversible: boolean,
  includePhase: boolean
): {
  molecular_equation: string;
  complete_ionic_equation: string | null;
  net_ionic_equation: string | null;
} {
  const reactants = participants.filter((p) => p.role === 'Reactant');
  const products = participants.filter((p) => p.role === 'Product');
  const catalysts = participants.filter((p) => p.role === 'Catalyst');
  const arrow = reversible ? '⇌' : '→';
  const catNote =
    catalysts.length > 0
      ? ` [${catalysts.map((c) => c.formula).join(', ')}]`
      : '';

  const lhs = reactants.map((r) => formatParticipantTerm(r, includePhase)).join(' + ');
  const rhs = products.map((p) => formatParticipantTerm(p, includePhase)).join(' + ');
  const molecular_equation =
    lhs && rhs ? `${lhs} ${arrow}${catNote} ${rhs}` : `${lhs || '?'} ${arrow} ${rhs || '?'}`;

  const hasChargedSpecies = [...reactants, ...products].some((p) => p.formal_charge !== 0);
  const net_ionic_equation = hasChargedSpecies ? molecular_equation : null;
  const complete_ionic_equation = hasChargedSpecies ? molecular_equation : null;

  return {
    molecular_equation,
    complete_ionic_equation,
    net_ionic_equation,
  };
}

/**
 * Checks whether a newly proposed chemical species identity duplicates or conflicts
 * with an existing Part 01 ChemicalSpecies record.
 */
export function checkSpeciesIdentityConflict(
  db: ReactionChamberDatabase,
  formula: string,
  formalCharge: number,
  speciesName?: string
): {
  exactMatch: { id: string; species_name: string; chemical_formula: string } | null;
  ambiguousMatches: Array<{ id: string; species_name: string; chemical_formula: string; formal_charge: number }>;
} {
  const parsed = parseChemicalFormulaScientific(formula);
  const normFormula = parsed.valid ? parsed.normalizedFormula.toLowerCase() : formula.trim().toLowerCase();
  const normName = (speciesName ?? '').trim().toLowerCase();

  const sameFormulaAndCharge = db.species.filter((s) => {
    const spParsed = parseChemicalFormulaScientific(s.chemical_formula);
    const spFormula = spParsed.valid
      ? spParsed.normalizedFormula.toLowerCase()
      : s.chemical_formula.trim().toLowerCase();
    return spFormula === normFormula && s.formal_charge === formalCharge;
  });

  const exactByName = normName
    ? sameFormulaAndCharge.find((s) => {
        const spName = s.species_name.trim().toLowerCase();
        return spName === normName || spName.startsWith(normName) || spName.includes(normName);
      }) ?? (sameFormulaAndCharge.length === 1 ? sameFormulaAndCharge[0] : undefined)
    : sameFormulaAndCharge.length === 1
      ? sameFormulaAndCharge[0]
      : undefined;

  if (exactByName) {
    return {
      exactMatch: {
        id: exactByName.id,
        species_name: exactByName.species_name,
        chemical_formula: exactByName.chemical_formula,
      },
      ambiguousMatches: [],
    };
  }

  return {
    exactMatch: null,
    ambiguousMatches: sameFormulaAndCharge.map((s) => ({
      id: s.id,
      species_name: s.species_name,
      chemical_formula: s.chemical_formula,
      formal_charge: s.formal_charge,
    })),
  };
}
