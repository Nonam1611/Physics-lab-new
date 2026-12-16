import type { ScientificReference } from './types.ts';

const P1_CURATION_TIMESTAMP = '2026-12-15T00:00:00.000Z';

/**
 * Curated & External Scientific Reference Registry with explicit provenance,
 * license/attribution, and truthful runtime integration status.
 */
export const SCIENTIFIC_REFERENCES_REGISTRY: readonly ScientificReference[] = [
  {
    id: 'ref_pubchem',
    sourceType: 'pubchem',
    title: 'PubChem PUG-REST (NCBI / NLM)',
    externalId: 'PubChem-PUG-REST',
    url: 'https://pubchem.ncbi.nlm.nih.gov/',
    license: 'Public Domain (U.S. National Library of Medicine / NCBI)',
    attribution: 'National Center for Biotechnology Information (NCBI). PubChem Compound Database.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'PUG-REST API v1 (2026)',
    integrationStatus: 'ACTIVE_API_CACHED',
    notes: 'Reuses server/reactionChamber/adapters/pubchemAdapter.ts with 350 ms rate limit and 15-min TTL cache; never overwrites curated data silently.',
  },
  {
    id: 'ref_pubchem_water',
    sourceType: 'pubchem',
    title: 'PubChem Compound Summary · CID 962 (Water)',
    externalId: 'CID:962',
    url: 'https://pubchem.ncbi.nlm.nih.gov/compound/962',
    license: 'Public Domain (NCBI / NLM)',
    attribution: 'NCBI PubChem Compound Summary for CID 962, Water (Oxidane).',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'PubChem 2026',
    integrationStatus: 'ACTIVE_CURATED',
    notes: 'Linked directly to ReactionChamber cmp_h2o and VERIFIED_MOLECULE_PRESETS water.',
  },
  {
    id: 'ref_chebi',
    sourceType: 'chebi',
    title: 'ChEBI — Chemical Entities of Biological Interest (EMBL-EBI)',
    externalId: 'ChEBI-2.0-API',
    url: 'https://www.ebi.ac.uk/chebi/',
    license: 'CC BY 4.0 (EMBL-EBI)',
    attribution: 'Hastings J et al., ChEBI in 2016: Improved services and an expanding collection of metabolites. EMBL-EBI.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'ChEBI Release 2026',
    integrationStatus: 'ACTIVE_API_CACHED',
    notes: 'Reuses server/reactionChamber/adapters/chebiAdapter.ts for curated ions, molecular roles, and ontology classifications.',
  },
  {
    id: 'ref_nist_webbook',
    sourceType: 'nist',
    title: 'NIST Chemistry WebBook (NIST SRD 69)',
    externalId: 'NIST-SRD-69',
    url: 'https://webbook.nist.gov/chemistry/',
    license: 'U.S. Government / NIST Standard Reference Database 69',
    attribution: 'P.J. Linstrom and W.G. Mallard, Eds., NIST Chemistry WebBook, NIST Standard Reference Database Number 69, National Institute of Standards and Technology.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'NIST SRD 69',
    integrationStatus: 'ACTIVE_API_CACHED',
    notes: 'Reuses server/reactionChamber/adapters/nistAdapter.ts for thermochemical, heat capacity, and fluid property verification.',
  },
  {
    id: 'ref_iupac_goldbook',
    sourceType: 'iupac',
    title: 'IUPAC Compendium of Chemical Terminology (Gold Book)',
    externalId: 'IUPAC-GOLD-BOOK',
    url: 'https://goldbook.iupac.org/',
    license: 'IUPAC Terms of Use / Attribution Required (International Union of Pure and Applied Chemistry)',
    attribution: 'IUPAC. Compendium of Chemical Terminology, 2nd ed. (the "Gold Book"). Compiled by A. D. McNaught and A. Wilkinson.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'Gold Book XML / Online Compendium',
    integrationStatus: 'ACTIVE_API_CACHED',
    notes: 'Provides standardized definitions for hydrogen bond, acid-base, dynamic equilibrium, catalysis, adsorption, and oxidation-reduction with cached fallback.',
  },
  {
    id: 'ref_codata_2022',
    sourceType: 'codata',
    title: 'CODATA Recommended Values of the Fundamental Physical Constants (2022)',
    externalId: 'CODATA-2022',
    url: 'https://physics.nist.gov/cuu/Constants/',
    license: 'Public Reference (NIST / CODATA)',
    attribution: 'E. Tiesinga, P. J. Mohr, D. B. Newell, and B. N. Taylor, CODATA Recommended Values of the Fundamental Physical Constants: 2022.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'CODATA 2022 / SI 2019',
    integrationStatus: 'ACTIVE_CURATED',
    notes: 'Authoritative basis for Avogadro, Boltzmann, gas, elementary charge, Faraday, permittivity, Planck, and speed-of-light constants.',
  },
  {
    id: 'ref_rdkit',
    sourceType: 'rdkit',
    title: 'RDKit Open-Source Cheminformatics Toolkit',
    externalId: 'RDKit-Contract-P1',
    url: 'https://www.rdkit.org/',
    license: 'BSD 3-Clause License',
    attribution: 'RDKit: Open-source cheminformatics (https://www.rdkit.org).',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'Planned Adapter Contract (Not Installed in Current Runtime)',
    integrationStatus: 'UNAVAILABLE_IN_RUNTIME',
    notes: 'Container verification confirmed python3 module "rdkit" is not installed (ModuleNotFoundError). Structural validation currently uses ChemLab TypeScript normalizationService.ts; RDKit adapter reserved for future SMILES/descriptor worker.',
  },
  {
    id: 'ref_cantera',
    sourceType: 'cantera',
    title: 'Cantera Chemical Kinetics, Thermodynamics & Transport Suite',
    externalId: 'Cantera-Contract-P4',
    url: 'https://cantera.org/',
    license: 'BSD 3-Clause License',
    attribution: 'David G. Goodwin, Harry K. Moffat, Ingmar Schoegl, Raymond L. Speth, and Bryan W. Weber. Cantera.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'Planned Adapter Contract (Not Installed in Current Runtime)',
    integrationStatus: 'UNAVAILABLE_IN_RUNTIME',
    notes: 'Container verification confirmed python3 module "cantera" is not installed (ModuleNotFoundError). Reserved for P4/P5 chemical kinetics and thermodynamic mechanism evaluation.',
  },
  {
    id: 'ref_openmm_lammps',
    sourceType: 'openmm',
    title: 'OpenMM / LAMMPS Molecular Dynamics Integration Boundary',
    externalId: 'MD-Engine-Contract-P2-P3',
    url: 'https://openmm.org/',
    license: 'OpenMM: MIT/LGPL; LAMMPS: GPL v2',
    attribution: 'Eastman P et al. (OpenMM); Thompson AP et al. (LAMMPS).',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'Planned Adapter Contract (Not Installed in Current Runtime)',
    integrationStatus: 'UNAVAILABLE_IN_RUNTIME',
    notes: 'Container verification confirmed python3 modules "openmm" and "lammps" are not installed (ModuleNotFoundError). Prepared as P2/P3 trajectory/force-field schema hooks only.',
  },
  {
    id: 'ref_curriculum',
    sourceType: 'curriculum',
    title: 'ChemLab Curated Physical & Chemical Reference Corpus',
    externalId: 'ChemLab-P1-Curated',
    url: 'https://goldbook.iupac.org/',
    license: 'Curated Educational Reference',
    attribution: 'ChemLab P1 Scientific Knowledge Curation linked with ReactionChamber Seed Database.',
    retrievedAt: P1_CURATION_TIMESTAMP,
    datasetVersion: 'P1-1.0.0',
    integrationStatus: 'ACTIVE_CURATED',
    notes: 'Cross-referenced against ReactionChamberDatabase and VERIFIED_MOLECULE_PRESETS.',
  },
];

export const SCIENTIFIC_REFERENCES_BY_ID: ReadonlyMap<string, ScientificReference> = new Map(
  SCIENTIFIC_REFERENCES_REGISTRY.map((r) => [r.id, r])
);

export interface IupacTermEntry {
  term: string;
  slug: string;
  goldBookId: string;
  definition: string;
  url: string;
  source: string;
}

export const IUPAC_GOLD_BOOK_CURATED_TERMS: readonly IupacTermEntry[] = [
  {
    term: 'Hydrogen bond',
    slug: 'hydrogen-bond',
    goldBookId: 'H02899 / Pure Appl. Chem. 2011, 83, 1637',
    definition:
      'An attractive interaction between a hydrogen atom from a molecule or a molecular fragment X–H in which X is more electronegative than H, and an atom or a group of atoms in the same or a different molecule, in which there is evidence of bond formation.',
    url: 'https://goldbook.iupac.org/terms/view/H02899',
    source: 'IUPAC Gold Book (2011 Recommendation)',
  },
  {
    term: 'Diffusion',
    slug: 'diffusion',
    goldBookId: 'D01723',
    definition:
      'Spontaneous intermingling or transport of molecules, atoms, or ions driven by a gradient in chemical potential (commonly approximated by concentration gradient in isothermal ideal mixtures).',
    url: 'https://goldbook.iupac.org/terms/view/D01723',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Adsorption',
    slug: 'adsorption',
    goldBookId: 'A00155',
    definition:
      'An increase in the concentration of a dissolved or gaseous substance at the interface of a condensed and a liquid or gaseous phase due to the operation of surface forces.',
    url: 'https://goldbook.iupac.org/terms/view/A00155',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Brønsted acid / Proton transfer',
    slug: 'bronsted-acid',
    goldBookId: 'B00745',
    definition:
      'A molecular entity capable of donating a hydron (proton) to a Brønsted base, forming the conjugate base of the acid and the conjugate acid of the base.',
    url: 'https://goldbook.iupac.org/terms/view/B00745',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Chemical equilibrium',
    slug: 'chemical-equilibrium',
    goldBookId: 'C01023',
    definition:
      'A state of a reacting system in which forward and reverse reaction rates are equal so that macroscopic composition remains constant over time at constant T and p.',
    url: 'https://goldbook.iupac.org/terms/view/C01023',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Catalyst',
    slug: 'catalyst',
    goldBookId: 'C00876',
    definition:
      'A substance that increases the rate of a reaction without modifying the overall standard Gibbs energy change in the reaction; it provides an alternative pathway with lower Gibbs energy of activation.',
    url: 'https://goldbook.iupac.org/terms/view/C00876',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Oxidation–reduction (Redox) reaction',
    slug: 'redox',
    goldBookId: 'O04362 / R05222',
    definition:
      'A chemical reaction in which electrons are transferred (formally or actually) from a reducing agent (oxidized species) to an oxidizing agent (reduced species), changing oxidation numbers.',
    url: 'https://goldbook.iupac.org/terms/view/O04362',
    source: 'IUPAC Gold Book',
  },
  {
    term: 'Hydration',
    slug: 'hydration',
    goldBookId: 'H02889',
    definition:
      'Solvation in which the solvent is water, involving formation of structured orientation shells of H₂O molecules around ions or polar solutes.',
    url: 'https://goldbook.iupac.org/terms/view/H02889',
    source: 'IUPAC Gold Book',
  },
];
