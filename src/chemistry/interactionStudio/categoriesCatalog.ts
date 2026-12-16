import type { InteractionCategory } from './types.ts';

/**
 * 12 Physical Interaction Categories + 12 Chemical Interaction Categories.
 * Extensible: additional categories can be registered into InteractionStudioDatabase.customCategories
 * without changing core schema or UI architecture.
 */
export const PHYSICAL_INTERACTION_CATEGORIES: readonly InteractionCategory[] = [
  {
    id: 'cat_phys_hydrogen_bonding',
    slug: 'hydrogen-bonding',
    order: 1,
    domain: 'PHYSICAL',
    name: 'Hydrogen Bonding',
    scientificDefinition:
      'Directional attractive interaction between an electronegative donor-bound hydrogen atom (X–H, X = O, N, F) and an electron-rich acceptor atom (Y) bearing a lone pair.',
    mechanismDescription:
      'Combines strong local dipole–partial-charge electrostatics with partial charge transfer and orbital overlap into the X–H σ* antibonding orbital, enforcing near-linear X–H···Y geometry (~160°–180°).',
    equationIds: ['eq_dipole_dipole_keesom', 'eq_coulomb_force'],
    parametersAndUnits: [
      { name: 'Donor–acceptor distance', symbol: 'd(O···O)', unit: 'pm (Å)' },
      { name: 'Hydrogen bond angle', symbol: '∠(O–H···O)', unit: 'deg' },
      { name: 'Hydrogen bond dissociation enthalpy', symbol: 'ΔH_HB', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: [
      'Elevated boiling and melting points relative to heavier non-H-bonded homologs',
      'Tetrahedral local network in liquid water and open hexagonal ice-Ih lattice',
      'Redshift and broadening of O–H stretching band in IR spectroscopy',
    ],
    suggestedVisualizationType: '2.5D/3D directional dashed H-bond network with δ+/δ− partial-charge glyphs and angle probe',
    referenceIds: ['ref_iupac_goldbook', 'ref_pubchem_water', 'ref_nist_webbook'],
    modelLimitations: [
      'Classical fixed-charge point models cannot capture cooperative polarization or proton tunneling.',
      'Keesom free-rotor averaging does not apply directly to directional H-bonded networks.',
    ],
    extensibleTags: ['hydrogen-bond', 'water', 'intermolecular', 'directional'],
  },
  {
    id: 'cat_phys_intermolecular_forces',
    slug: 'intermolecular-forces',
    order: 2,
    domain: 'PHYSICAL',
    name: 'Intermolecular Forces',
    scientificDefinition:
      'Non-covalent attractive and repulsive forces acting between closed-shell molecules, encompassing Keesom dipole–dipole, Debye induction, London dispersion, and short-range Pauli repulsion.',
    mechanismDescription:
      'Permanent multipoles orient electrostatically while instantaneous quantum electron-density fluctuations induce correlated temporary dipoles (London dispersion ~ r⁻⁶) balanced by exponential/r⁻¹² exchange repulsion.',
    equationIds: ['eq_dipole_dipole_keesom', 'eq_coulomb_force'],
    parametersAndUnits: [
      { name: 'Intermolecular separation', symbol: 'r', unit: 'nm' },
      { name: 'Molecular dipole moment', symbol: 'μ', unit: 'D (C·m)' },
      { name: 'Lennard–Jones well depth', symbol: 'ε_LJ', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: [
      'Deviations from ideal-gas compressibility (van der Waals a, b behavior)',
      'Boiling point scaling with molar mass and polarizability',
      'Surface tension and cohesive liquid viscosity',
    ],
    suggestedVisualizationType: 'Pair potential U(r) curve synchronized with two-molecule approach and induced-dipole shading',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
    modelLimitations: [
      'Pairwise-additive potentials neglect three-body Axilrod–Teller and many-body polarization.',
    ],
    extensibleTags: ['van-der-waals', 'london-dispersion', 'dipole-dipole'],
  },
  {
    id: 'cat_phys_ion_dipole',
    slug: 'ion-dipole-interaction',
    order: 3,
    domain: 'PHYSICAL',
    name: 'Ion–Dipole Interaction',
    scientificDefinition:
      'Electrostatic and polarization interaction between an ion of net charge ze and a polar neutral solvent molecule possessing permanent dipole moment μ.',
    mechanismDescription:
      'Cations attract the partial negative pole (e.g. water oxygen lone pairs) while anions attract the partial positive hydrogens, overcoming thermal randomization to organize primary and secondary solvation shells.',
    equationIds: ['eq_ion_dipole_interaction', 'eq_coulomb_force'],
    parametersAndUnits: [
      { name: 'Ion charge number', symbol: 'z', unit: 'dimensionless' },
      { name: 'Solvent dipole moment', symbol: 'μ', unit: 'D (C·m)' },
      { name: 'First-shell ion–oxygen distance', symbol: 'r_M-O', unit: 'nm' },
      { name: 'Hydration enthalpy', symbol: 'Δ_hyd H°', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: [
      'Structured coordination geometry (typically 4–6 water molecules in primary shell)',
      'Exothermic hydration heat offset against crystal lattice dissociation',
      'Reduced dielectric response (dielectric saturation) near small multivalent ions',
    ],
    suggestedVisualizationType: 'Radial solvation shell view showing ion at center, oriented water dipoles, and orientation vectors',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_chebi'],
    modelLimitations: [
      'Point-dipole formula underestimates close-contact charge-density and covalent coordination effects.',
    ],
    extensibleTags: ['hydration', 'solvation-shell', 'electrolyte', 'polar-solvent'],
  },
  {
    id: 'cat_phys_electrostatic',
    slug: 'electrostatic-interaction',
    order: 4,
    domain: 'PHYSICAL',
    name: 'Electrostatic Interaction',
    scientificDefinition:
      'Long-range force and potential energy interaction governed by Coulomb’s law between stationary or quasi-static electric charges and charge distributions.',
    mechanismDescription:
      'Each charge generates a conservative electric field E = −∇V; test charges experience radial attraction (unlike signs) or repulsion (like signs) attenuated by medium relative permittivity ε_r.',
    equationIds: ['eq_coulomb_force', 'eq_electric_potential_energy'],
    parametersAndUnits: [
      { name: 'Electric charge', symbol: 'q', unit: 'C' },
      { name: 'Separation distance', symbol: 'r', unit: 'm' },
      { name: 'Relative permittivity', symbol: 'ε_r', unit: 'dimensionless' },
      { name: 'Electric potential', symbol: 'V', unit: 'V (J·C⁻¹)' },
    ],
    observablePhenomena: [
      'Inverse-square force decay with separation',
      'Equipotential contours and dipole field-line topology',
      'Dielectric screening lowering inter-ionic attraction in water (~78×)',
    ],
    suggestedVisualizationType: '2.5D electric field lines, scalar potential heatmap V(x,y), and force vector arrows',
    referenceIds: ['ref_codata_2022', 'ref_iupac_goldbook'],
    modelLimitations: [
      'Pure Coulomb law excludes ionic screening (Debye–Hückel) and quantum exchange at contact.',
    ],
    extensibleTags: ['coulomb', 'electric-field', 'potential-energy'],
  },
  {
    id: 'cat_phys_molecular_diffusion',
    slug: 'molecular-diffusion',
    order: 5,
    domain: 'PHYSICAL',
    name: 'Molecular Diffusion',
    scientificDefinition:
      'Net macroscopic transport of chemical species from regions of higher chemical potential (concentration) to lower concentration via thermally driven random molecular motion.',
    mechanismDescription:
      'Individual molecules undergo unbiased random collisions, yet statistical flux down concentration gradients follows Fick’s First and Second Laws until uniform equilibrium concentration is achieved.',
    equationIds: ['eq_fick_diffusion', 'eq_stokes_einstein_brownian'],
    parametersAndUnits: [
      { name: 'Diffusion coefficient', symbol: 'D', unit: 'm²·s⁻¹' },
      { name: 'Concentration gradient', symbol: '∂c/∂x', unit: 'mol·m⁻⁴' },
      { name: 'Molar diffusive flux', symbol: 'J', unit: 'mol·m⁻²·s⁻¹' },
    ],
    observablePhenomena: [
      'Spreading of dye or solute front scaling as √(2Dt)',
      'Smoothing of sharp concentration steps into error-function/Gaussian profiles',
      'Accelerated spreading at elevated temperature or lower solvent viscosity',
    ],
    suggestedVisualizationType: 'Split particle-ensemble chamber + live concentration profile c(x,t) curve',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
    modelLimitations: [
      'Constant-D Fickian model neglects convective bulk flow and concentrated-solution activity coupling.',
    ],
    extensibleTags: ['fick', 'transport', 'concentration-gradient'],
  },
  {
    id: 'cat_phys_brownian_motion',
    slug: 'brownian-motion',
    order: 6,
    domain: 'PHYSICAL',
    name: 'Brownian Motion',
    scientificDefinition:
      'Incessant stochastic translational and rotational jitter of mesoscopic particles suspended in a fluid caused by unbalanced thermal collisions with surrounding solvent molecules.',
    mechanismDescription:
      'Thermal fluctuations (k_B T) drive random impulses balanced by viscous Stokes drag (6πηa), yielding linear mean-square displacement ⟨Δr²(t)⟩ = 6Dt at times exceeding momentum relaxation.',
    equationIds: ['eq_stokes_einstein_brownian', 'eq_thermal_kinetic_energy'],
    parametersAndUnits: [
      { name: 'Particle hydrodynamic radius', symbol: 'a', unit: 'm (nm)' },
      { name: 'Fluid dynamic viscosity', symbol: 'η', unit: 'Pa·s' },
      { name: 'Mean-square displacement', symbol: '⟨Δr²⟩', unit: 'm²' },
    ],
    observablePhenomena: [
      'Erratic random-walk particle trajectories under optical/nanoparticle tracking',
      'Linear growth of ⟨Δr²⟩ with elapsed time t',
      'Faster dispersion for smaller particles and warmer, less viscous fluids',
    ],
    suggestedVisualizationType: 'Tracer random-walk path overlay with real-time ⟨Δr²⟩ vs t slope readout',
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook'],
    modelLimitations: [
      'Assumes overdamped diffusive regime and spherical particle geometry without boundary wall hindrance.',
    ],
    extensibleTags: ['stochastic', 'stokes-einstein', 'msd', 'random-walk'],
  },
  {
    id: 'cat_phys_thermal_motion',
    slug: 'thermal-motion',
    order: 7,
    domain: 'PHYSICAL',
    name: 'Thermal Motion',
    scientificDefinition:
      'Continuous microscopic translational, rotational, and vibrational kinetic agitation of atoms and molecules proportional to absolute thermodynamic temperature.',
    mechanismDescription:
      'Energy exchanges elastically and inelastically across collisions to maintain Maxwell–Boltzmann speed distributions with mean translational kinetic energy (3/2)k_B T.',
    equationIds: ['eq_thermal_kinetic_energy', 'eq_stokes_einstein_brownian'],
    parametersAndUnits: [
      { name: 'Absolute temperature', symbol: 'T', unit: 'K' },
      { name: 'Mean translational kinetic energy', symbol: '⟨E_k⟩', unit: 'J (kJ·mol⁻¹)' },
      { name: 'Root-mean-square speed', symbol: 'v_rms', unit: 'm·s⁻¹' },
    ],
    observablePhenomena: [
      'Broadening and right-shift of molecular speed distributions with rising T',
      'Increased vibrational amplitude around equilibrium lattice positions in solids',
      'Higher gas collision frequency and pressure at fixed volume',
    ],
    suggestedVisualizationType: 'Temperature-linked particle chamber + Maxwell–Boltzmann speed histogram',
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook'],
    modelLimitations: [
      'Classical equipartition ignores quantum vibrational freezing at low temperatures.',
    ],
    extensibleTags: ['kinetic-theory', 'temperature', 'equipartition'],
  },
  {
    id: 'cat_phys_heat_transfer',
    slug: 'heat-transfer',
    order: 8,
    domain: 'PHYSICAL',
    name: 'Heat Transfer',
    scientificDefinition:
      'Thermal energy transport driven by a temperature difference across a boundary or medium via conduction, convection, or thermal radiation.',
    mechanismDescription:
      'At molecular scales, conduction propagates kinetic/vibrational energy through nearest-neighbor collisions and lattice phonons (Fourier’s law), whereas convection couples macroscopic fluid flow.',
    equationIds: ['eq_thermal_kinetic_energy'],
    parametersAndUnits: [
      { name: 'Thermal energy transferred', symbol: 'q', unit: 'J' },
      { name: 'Specific heat capacity', symbol: 'c_p', unit: 'J·kg⁻¹·K⁻¹' },
      { name: 'Temperature difference', symbol: 'ΔT', unit: 'K' },
    ],
    observablePhenomena: [
      'Monotonic convergence of hot and cold subsystems toward thermal equilibrium',
      'Temperature-time plateaus during latent heat absorption',
      'Calorimetric temperature change in reaction vessels',
    ],
    suggestedVisualizationType: 'Dual thermal-zone chamber showing kinetic-color gradient and ΔT equilibration curve',
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook'],
    modelLimitations: [
      'Lumped calorimetric q = m c_p ΔT assumes spatial temperature uniformity and constant heat capacity.',
    ],
    extensibleTags: ['calorimetry', 'conduction', 'thermal-equilibrium'],
  },
  {
    id: 'cat_phys_phase_transition',
    slug: 'phase-transition',
    order: 9,
    domain: 'PHYSICAL',
    name: 'Phase Transition',
    scientificDefinition:
      'Discontinuous or continuous transformation of matter between thermodynamic phases (solid, liquid, gas, supercritical) when temperature or pressure crosses coexistence boundaries.',
    mechanismDescription:
      'Competes thermal agitation (~k_B T) against cohesive intermolecular attraction; during first-order transitions (melting, vaporization), added heat breaks intermolecular order at constant T_trs.',
    equationIds: ['eq_thermal_kinetic_energy', 'eq_dipole_dipole_keesom'],
    parametersAndUnits: [
      { name: 'Transition temperature', symbol: 'T_fus / T_vap', unit: 'K' },
      { name: 'Enthalpy of fusion / vaporization', symbol: 'Δ_fus H / Δ_vap H', unit: 'kJ·mol⁻¹' },
      { name: 'Pressure', symbol: 'p', unit: 'Pa (bar)' },
    ],
    observablePhenomena: [
      'Isothermal temperature plateaus on heating/cooling curves during melting and boiling',
      'Abrupt change in molar volume, density, and structural pair correlation g(r)',
      'Nucleation of vapor bubbles or crystalline nuclei',
    ],
    suggestedVisualizationType: 'Temperature-controlled molecular state chamber synchronized with T-vs-heat plateau diagram',
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook', 'ref_pubchem_water'],
    modelLimitations: [
      'Macroscopic coexistence curves omit kinetic supercooling/superheating hysteresis without nucleation models.',
    ],
    extensibleTags: ['melting', 'vaporization', 'latent-heat', 'states-of-matter'],
  },
  {
    id: 'cat_phys_surface_interaction',
    slug: 'surface-interaction',
    order: 10,
    domain: 'PHYSICAL',
    name: 'Surface Interaction',
    scientificDefinition:
      'Interfacial force imbalance, wetting, capillary adhesion, and surface free-energy phenomena arising where bulk symmetry terminates at a solid–liquid, liquid–gas, or solid–gas boundary.',
    mechanismDescription:
      'Boundary atoms or molecules lack full bulk coordination, generating excess surface free energy γ; cohesive vs adhesive intermolecular interactions govern contact angle and interfacial structuring.',
    equationIds: ['eq_langmuir_adsorption', 'eq_dipole_dipole_keesom'],
    parametersAndUnits: [
      { name: 'Surface tension / interfacial free energy', symbol: 'γ', unit: 'N·m⁻¹ (J·m⁻²)' },
      { name: 'Equilibrium contact angle', symbol: 'θ_c', unit: 'deg' },
      { name: 'Interaction binding energy', symbol: 'E_int', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: [
      'Liquid meniscus curvature and wetting/non-wetting contact angles',
      'Interfacial molecular ordering within ~1 nm of solid walls',
      'Surface-energy minimization driving droplet coalescence',
    ],
    suggestedVisualizationType: 'Cross-sectional solid–fluid interface showing surface-site potential and molecular orientation',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
    modelLimitations: [
      'Ideal flat homogeneous surface assumptions neglect nanoscale roughness, defects, and dynamic contact-angle hysteresis.',
    ],
    extensibleTags: ['interface', 'surface-energy', 'wetting'],
  },
  {
    id: 'cat_phys_adsorption',
    slug: 'adsorption',
    order: 11,
    domain: 'PHYSICAL',
    name: 'Adsorption',
    scientificDefinition:
      'Accumulation of gas or solute atoms/molecules (adsorbate) onto a solid or liquid surface (adsorbent) via weak physisorption (van der Waals) or strong chemisorption (covalent/ionic bonding).',
    mechanismDescription:
      'Adsorbate particles colliding with vacant surface sites experience an attractive potential well; dynamic adsorption–desorption equilibrium sets fractional coverage θ(p, T).',
    equationIds: ['eq_langmuir_adsorption', 'eq_arrhenius'],
    parametersAndUnits: [
      { name: 'Fractional surface coverage', symbol: 'θ', unit: 'dimensionless' },
      { name: 'Adsorption equilibrium constant', symbol: 'K_ads', unit: 'Pa⁻¹' },
      { name: 'Isosteric enthalpy of adsorption', symbol: 'Δ_ads H', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: [
      'Saturation plateau in θ vs p/c isotherm',
      'Exothermic heat release upon surface uptake',
      'Lowered activation barrier when surface binding weakens internal adsorbate bonds',
    ],
    suggestedVisualizationType: 'Lattice-site adsorption bed with incoming molecules, occupied sites, and θ vs p isotherm plot',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
    modelLimitations: [
      'Langmuir model assumes identical independent sites and strictly monolayer coverage.',
    ],
    extensibleTags: ['physisorption', 'chemisorption', 'langmuir', 'surface-sites'],
  },
  {
    id: 'cat_phys_light_matter',
    slug: 'light-matter-interaction',
    order: 12,
    domain: 'PHYSICAL',
    name: 'Light–Matter Interaction',
    scientificDefinition:
      'Quantized absorption, emission, or scattering of electromagnetic radiation by electrons, molecular vibrations, or rotational states obeying ΔE = hν.',
    mechanismDescription:
      'Oscillating electromagnetic fields couple to transition dipole moments or polarizabilities, exciting electronic (UV-Vis), vibrational (IR), or rotational (microwave) transitions.',
    equationIds: ['eq_thermal_kinetic_energy'],
    parametersAndUnits: [
      { name: 'Photon wavelength', symbol: 'λ', unit: 'nm' },
      { name: 'Wavenumber', symbol: 'ν̃', unit: 'cm⁻¹' },
      { name: 'Molar absorptivity', symbol: 'ε', unit: 'L·mol⁻¹·cm⁻¹' },
    ],
    observablePhenomena: [
      'Characteristic color and Beer–Lambert absorbance spectra of transition-metal ions or dyes',
      'Infrared bond-stretching absorption peaks (e.g. broad O–H stretch)',
      'Photochemical excitation above bond dissociation thresholds',
    ],
    suggestedVisualizationType: 'Incident photon wave packet interacting with molecular dipole / energy-level ladder',
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook'],
    modelLimitations: [
      'Harmonic oscillator IR approximations miss anharmonic overtones and Fermi resonances.',
    ],
    extensibleTags: ['spectroscopy', 'absorbance', 'photon', 'vibrational'],
  },
];

export const CHEMICAL_INTERACTION_CATEGORIES: readonly InteractionCategory[] = [
  {
    id: 'cat_chem_proton_transfer',
    slug: 'proton-transfer',
    order: 1,
    domain: 'CHEMICAL',
    name: 'Proton Transfer',
    scientificDefinition:
      'Elementary or net transfer of a hydrogen cation (H⁺, hydron) from a Brønsted–Lowry acid donor to a lone-pair acceptor site on a Brønsted–Lowry base.',
    mechanismDescription:
      'Starts with pre-association hydrogen bonding (A–H···:B), followed by heterolytic A–H bond cleavage as the B–H bond forms, yielding conjugate base A⁻ and conjugate acid HB⁺.',
    representativeReactantsAndProducts: 'HCl(aq) + H₂O(l) → H₃O⁺(aq) + Cl⁻(aq)',
    molecularOrIonicStructuresSummary: 'Polar covalent H–Cl and bent H₂O (2 lone pairs) → trigonal pyramidal H₃O⁺ + spherical Cl⁻ anion.',
    balancedEquationExample: 'HCl(aq) + H₂O(l) → H₃O⁺(aq) + Cl⁻(aq)',
    conditionsSummary: 'Aqueous solution at 298.15 K, 1 bar; rapid diffusion-controlled proton hopping.',
    observableChanges: [
      'Sharp drop in solution pH and rise in ionic electrical conductivity',
      'Exothermic heat of ionization in water',
    ],
    equationIds: ['eq_acid_base_ka_ph', 'eq_reaction_enthalpy'],
    parametersAndUnits: [
      { name: 'Acid dissociation constant', symbol: 'pK_a', unit: 'dimensionless' },
      { name: 'Solution acidity', symbol: 'pH', unit: 'dimensionless' },
    ],
    observablePhenomena: ['pH decrease', 'Electrical conductivity rise', 'Indicator color shift'],
    suggestedVisualizationType: 'Proton transfer trajectory across H-bond bridge with formal-charge redistribution',
    referenceIds: ['ref_iupac_goldbook', 'ref_pubchem', 'ref_chebi', 'ref_nist_webbook'],
    modelLimitations: [
      'Single-H₃O⁺ picture omits Eigen (H₉O₄⁺) / Zundel (H₅O₂⁺) solvated proton delocalization and Grotthuss hopping.',
    ],
    extensibleTags: ['bronsted-lowry', 'hydronium', 'proton-hop'],
  },
  {
    id: 'cat_chem_acid_base',
    slug: 'acid-base-interaction',
    order: 2,
    domain: 'CHEMICAL',
    name: 'Acid–Base Interaction',
    scientificDefinition:
      'Chemical reactions governed by Brønsted–Lowry proton exchange or Lewis electron-pair donor–acceptor adduct formation between acidic and basic species.',
    mechanismDescription:
      'Strong acids and bases neutralize virtually irreversibly (H₃O⁺ + OH⁻ → 2H₂O), whereas weak acids/bases establish reversible conjugate acid–base equilibria characterized by K_a / K_b.',
    representativeReactantsAndProducts: 'H₃O⁺(aq) + OH⁻(aq) → 2H₂O(l) ; CH₃COOH(aq) + H₂O(l) ⇌ CH₃COO⁻(aq) + H₃O⁺(aq)',
    molecularOrIonicStructuresSummary: 'Carboxyl O–H vs planar resonance-stabilized carboxylate CH₃COO⁻; tetrahedral NH₄⁺.',
    balancedEquationExample: 'H₃O⁺(aq) + OH⁻(aq) → 2H₂O(l)',
    conditionsSummary: 'Dilute aqueous electrolyte medium, 298.15 K.',
    observableChanges: [
      'Characteristic titration curve inflection and buffer plateau near pH = pK_a',
      'Standard neutralization enthalpy Δ_r H° = −55.8 kJ/mol for strong monoprotic acids/bases',
    ],
    equationIds: ['eq_acid_base_ka_ph', 'eq_equilibrium_constant', 'eq_reaction_enthalpy'],
    parametersAndUnits: [
      { name: 'pK_a / pK_b', symbol: 'pK_a', unit: 'dimensionless' },
      { name: 'pH', symbol: 'pH', unit: 'dimensionless' },
      { name: 'Standard neutralization enthalpy', symbol: 'Δ_r H°', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: ['pH titration response', 'Calorimetric temperature rise', 'Indicator transition'],
    suggestedVisualizationType: 'Conjugate pair state tracker coupled with pH/speciation curve',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_chebi'],
    modelLimitations: [
      'Concentrated solutions (> 0.5 M) deviate from concentration-based K_a due to ionic-strength activity effects.',
    ],
    extensibleTags: ['neutralization', 'buffer', 'conjugate-pair'],
  },
  {
    id: 'cat_chem_precipitation',
    slug: 'precipitation',
    order: 3,
    domain: 'CHEMICAL',
    name: 'Precipitation',
    scientificDefinition:
      'Formation of an insoluble crystalline or amorphous solid phase from a supersaturated aqueous ionic solution when ion activity product Q_sp exceeds K_sp.',
    mechanismDescription:
      'Desolvation of oppositely charged hydrated ions allows short-range electrostatic/lattice association, crystal nucleation above critical cluster size, and growth/sedimentation of solid crystallites.',
    representativeReactantsAndProducts: 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)',
    molecularOrIonicStructuresSummary: 'Hydrated Ag⁺(aq) and Cl⁻(aq) ions → face-centered cubic rock-salt AgCl(s) ionic lattice.',
    balancedEquationExample: 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)',
    conditionsSummary: 'Aqueous mixing at 298.15 K where [Ag⁺][Cl⁻] > K_sp(1.77×10⁻¹⁰).',
    observableChanges: [
      'Immediate white curdy turbidity and settling solid precipitate',
      'Decrease in residual solution conductivity as spectator-free ions exit solution',
    ],
    equationIds: ['eq_solubility_product', 'eq_ion_dipole_interaction'],
    parametersAndUnits: [
      { name: 'Solubility product', symbol: 'K_sp', unit: 'mol²·L⁻² (activity basis)' },
      { name: 'Supersaturation ratio', symbol: 'Q_sp / K_sp', unit: 'dimensionless' },
    ],
    observablePhenomena: ['Solid nucleation & turbidity', 'Color-specific solid deposit', 'Residual ion depletion'],
    suggestedVisualizationType: 'Dissolved hydrated ions coalescing into crystalline solid cluster at chamber floor',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_pubchem'],
    modelLimitations: [
      'Thermodynamic K_sp predicts saturation threshold but not nucleation induction time or particle-size distribution.',
    ],
    extensibleTags: ['ksp', 'solid-formation', 'net-ionic'],
  },
  {
    id: 'cat_chem_redox',
    slug: 'oxidation-reduction',
    order: 4,
    domain: 'CHEMICAL',
    name: 'Oxidation–Reduction',
    scientificDefinition:
      'Electron-transfer chemical reaction accompanied by formal oxidation-number changes: oxidation (electron loss, increased oxidation state) paired with reduction (electron gain, decreased oxidation state).',
    mechanismDescription:
      'Electrons transfer either directly at a metal/solution interface (inner-sphere/surface discharge) or via outer-sphere tunneling, driven by positive standard cell potential ΔE°.',
    representativeReactantsAndProducts: 'Fe(s) + Cu²⁺(aq) → Fe²⁺(aq) + Cu(s)',
    molecularOrIonicStructuresSummary: 'Metallic Fe(0) lattice + hydrated [Cu(H₂O)₆]²⁺ → hydrated Fe²⁺(aq) + metallic Cu(0) deposit.',
    balancedEquationExample: 'Fe(s) + Cu²⁺(aq) → Fe²⁺(aq) + Cu(s)',
    conditionsSummary: 'Aqueous solution at 298.15 K, mildly acidic/neutral to suppress iron hydroxide passivation.',
    observableChanges: [
      'Blue Cu²⁺(aq) color fades toward pale green Fe²⁺(aq)',
      'Reddish-brown metallic Cu deposits on the iron surface while Fe dissolves',
    ],
    equationIds: ['eq_nernst_electrochemical', 'eq_equilibrium_constant'],
    parametersAndUnits: [
      { name: 'Standard cell EMF', symbol: 'ΔE°', unit: 'V' },
      { name: 'Electrons transferred', symbol: 'n', unit: 'mol e⁻' },
    ],
    observablePhenomena: ['Solution color shift', 'Metal deposition / dissolution', 'Measurable galvanic potential'],
    suggestedVisualizationType: 'Electron transfer arcs between metal lattice atom and hydrated cation + oxidation-state counter',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_chebi'],
    modelLimitations: [
      'Standard potentials neglect surface passivation films and slow kinetic overpotentials.',
    ],
    extensibleTags: ['electron-transfer', 'redox', 'half-reactions'],
  },
  {
    id: 'cat_chem_dissolution_hydration',
    slug: 'dissolution-and-hydration',
    order: 5,
    domain: 'CHEMICAL',
    name: 'Dissolution and Hydration',
    scientificDefinition:
      'Disintegration of an ionic or molecular solid crystal in water accompanied by formation of oriented hydration shells around released solute ions or molecules.',
    mechanismDescription:
      'Polar water molecules attack crystal surface corners/edges via ion–dipole forces, offsetting lattice enthalpy Δ_lat H° with exothermic ion hydration enthalpy Δ_hyd H° and positive entropy of mixing.',
    representativeReactantsAndProducts: 'NaCl(s) → Na⁺(aq) + Cl⁻(aq) [in H₂O(l)]',
    molecularOrIonicStructuresSummary: 'Cubic NaCl rock-salt crystal lattice → octahedrally/loosely hydrated Na⁺ (O-inward) and Cl⁻ (H-inward).',
    balancedEquationExample: 'NaCl(s) ⇌ Na⁺(aq) + Cl⁻(aq)',
    conditionsSummary: 'Liquid water at 298.15 K, 1 bar; saturation reached at ~6.15 mol/kg.',
    observableChanges: [
      'Gradual crystal erosion and disappearance until saturation',
      'Dramatic increase in aqueous electrical conductivity and slight solution cooling (Δ_sol H° ≈ +3.9 kJ/mol)',
    ],
    equationIds: ['eq_ion_dipole_interaction', 'eq_solubility_product', 'eq_reaction_enthalpy'],
    parametersAndUnits: [
      { name: 'Enthalpy of solution', symbol: 'Δ_sol H°', unit: 'kJ·mol⁻¹' },
      { name: 'Hydration coordination number', symbol: 'N_coord', unit: 'dimensionless' },
    ],
    observablePhenomena: ['Crystal lattice breakup', 'Hydration shell alignment', 'Conductivity rise'],
    suggestedVisualizationType: 'Crystal corner ion detachment by oriented H₂O dipoles forming dynamic hydration cages',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_pubchem'],
    modelLimitations: [
      'Simple Born/point-dipole hydration omits ion-pairing at high molarity and water-structure making/breaking entropy.',
    ],
    extensibleTags: ['lattice-energy', 'hydration-shell', 'electrolyte-dissolution'],
  },
  {
    id: 'cat_chem_dynamic_equilibrium',
    slug: 'dynamic-equilibrium',
    order: 6,
    domain: 'CHEMICAL',
    name: 'Dynamic Equilibrium',
    scientificDefinition:
      'Reversible chemical state in a closed system where forward and reverse reaction rates are equal and non-zero, maintaining constant macroscopic concentrations.',
    mechanismDescription:
      'Both forward ionization/association and reverse recombination proceed continuously; perturbations in concentration, pressure, or temperature shift Q relative to K (Le Chatelier response) until v_f = v_r is restored.',
    representativeReactantsAndProducts: 'CH₃COOH(aq) + H₂O(l) ⇌ CH₃COO⁻(aq) + H₃O⁺(aq)',
    molecularOrIonicStructuresSummary: 'Neutral acetic acid molecule coexisting dynamically with acetate anion and hydronium cation.',
    balancedEquationExample: 'CH₃COOH(aq) + H₂O(l) ⇌ CH₃COO⁻(aq) + H₃O⁺(aq)',
    conditionsSummary: 'Closed aqueous system at 298.15 K (K_a = 1.75×10⁻⁵).',
    observableChanges: [
      'Constant equilibrium pH (~2.88 for 0.1 M CH₃COOH) and partial degree of ionization (~1.3%)',
      'Predictable pH shift upon addition of acetate common ion',
    ],
    equationIds: ['eq_equilibrium_constant', 'eq_acid_base_ka_ph', 'eq_reaction_rate_law'],
    parametersAndUnits: [
      { name: 'Equilibrium constant', symbol: 'K_c / K_a', unit: 'dimensionless (activity basis)' },
      { name: 'Reaction quotient', symbol: 'Q', unit: 'dimensionless' },
    ],
    observablePhenomena: ['Bidirectional forward/reverse particle counts stabilizing', 'Stable pH / absorbance plateau'],
    suggestedVisualizationType: 'Bidirectional flux monitor + Q vs K gauge alongside species count chart',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_pubchem'],
    modelLimitations: [
      'Stochastic small-particle counts show finite fluctuations around thermodynamic mean equilibrium.',
    ],
    extensibleTags: ['reversible', 'le-chatelier', 'weak-electrolyte'],
  },
  {
    id: 'cat_chem_kinetics',
    slug: 'chemical-kinetics',
    order: 7,
    domain: 'CHEMICAL',
    name: 'Chemical Kinetics',
    scientificDefinition:
      'Study of reaction rates, temporal concentration evolution, empirical rate laws, activation barriers, and elementary reaction pathways.',
    mechanismDescription:
      'Reactant collisions require sufficient kinetic energy (E ≥ E_a) and favorable steric orientation to traverse the transition state; overall rate is governed by the slowest rate-determining step.',
    representativeReactantsAndProducts: 'General A + B → Products (governed by v = k[A]^m[B]^n)',
    molecularOrIonicStructuresSummary: 'Reactant ground state → activated transition state complex [A···B]‡ → product ground state.',
    balancedEquationExample: 'a A + b B → c C + d D',
    conditionsSummary: 'Isothermal well-mixed reactor with specified reactant concentrations and T.',
    observableChanges: [
      'Exponential or power-law decay of reactant concentration over time',
      'Strong acceleration of rate upon temperature elevation (Arrhenius scaling)',
    ],
    equationIds: ['eq_reaction_rate_law', 'eq_arrhenius'],
    parametersAndUnits: [
      { name: 'Rate constant', symbol: 'k', unit: '(mol·L⁻¹)^(1−n)·s⁻¹' },
      { name: 'Activation energy', symbol: 'E_a', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: ['Reactant decay curve [A](t)', 'Half-life signature', 'Arrhenius ln(k) vs 1/T linearity'],
    suggestedVisualizationType: 'Reaction coordinate energy profile synchronized with concentration-time curves',
    referenceIds: ['ref_iupac_goldbook', 'ref_cantera'],
    modelLimitations: [
      'Macroscopic rate laws assume homogeneous well-mixed media and fail in diffusion-limited regimes.',
    ],
    extensibleTags: ['rate-law', 'activation-energy', 'arrhenius'],
  },
  {
    id: 'cat_chem_catalytic',
    slug: 'catalytic-interaction',
    order: 8,
    domain: 'CHEMICAL',
    name: 'Catalytic Interaction',
    scientificDefinition:
      'Rate acceleration achieved by a substance (catalyst) that participates in transient intermediate bonding to open a lower-activation-energy pathway and is regenerated unchanged.',
    mechanismDescription:
      'Acid/base, coordination, or solid-surface catalysts stabilize transition states or split a high-barrier step into lower-barrier catalytic cycle steps while strictly preserving Δ_r H°, Δ_r G°, and K_eq.',
    representativeReactantsAndProducts: 'CH₃COOH(l) + C₂H₅OH(l) ⇌ CH₃COOC₂H₅(l) + H₂O(l) [H₂SO₄ catalyst]',
    molecularOrIonicStructuresSummary: 'Carboxylic acid protonated on carbonyl oxygen by H₂SO₄ catalyst, activating nucleophilic attack by ethanol.',
    balancedEquationExample: 'CH₃COOH(l) + C₂H₅OH(l) ⇌ CH₃COOC₂H₅(l) + H₂O(l)  [H₂SO₄ cat.]',
    conditionsSummary: 'Acid-catalyzed liquid condensation under gentle heating (~340–355 K); catalyst mass remains conserved.',
    observableChanges: [
      'Much faster approach to equilibrium ester yield without altering final K_c (except via H₂O activity at high catalyst loading)',
      'Distinct catalytic cycle intermediates alongside unchanged overall Δ_r H°',
    ],
    equationIds: ['eq_arrhenius', 'eq_reaction_enthalpy', 'eq_equilibrium_constant'],
    parametersAndUnits: [
      { name: 'Uncatalyzed vs catalyzed barrier', symbol: 'E_a,uncat / E_a,cat', unit: 'kJ·mol⁻¹' },
      { name: 'Overall reaction enthalpy', symbol: 'Δ_r H°', unit: 'kJ·mol⁻¹' },
    ],
    observablePhenomena: ['Accelerated approach to equilibrium', 'Unchanged thermodynamic enthalpy Δ_r H°', 'Catalyst regeneration'],
    suggestedVisualizationType: 'Dual reaction-coordinate curve (uncatalyzed high barrier vs catalyzed multi-step lower barrier)',
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook', 'ref_pubchem'],
    modelLimitations: [
      'Concentrated H₂SO₄ in Fischer esterification can shift apparent equilibrium slightly by binding product H₂O beyond pure ideal catalysis.',
    ],
    extensibleTags: ['catalyst', 'activation-energy', 'reaction-pathway'],
  },
  {
    id: 'cat_chem_electron_bonding',
    slug: 'electron-distribution-and-bonding',
    order: 9,
    domain: 'CHEMICAL',
    name: 'Electron Distribution and Bonding',
    scientificDefinition:
      'Redistribution of valence electron density during covalent bond formation, bond polarization, resonance delocalization, or heterolytic/homolytic cleavage.',
    mechanismDescription:
      'Constructive orbital overlap lowers electronic energy along internuclear coordinates while electronegativity differences induce permanent partial charges δ+/δ− and dipole moments.',
    representativeReactantsAndProducts: 'C₂H₄(g) + Br₂(aq) → C₂H₄Br₂(l)',
    molecularOrIonicStructuresSummary: 'sp² planar C=C π-bond converting to sp³ tetrahedral C–C and C–Br σ-bonds.',
    balancedEquationExample: 'C₂H₄(g) + Br₂(aq) → C₂H₄Br₂(l)',
    conditionsSummary: 'Ambient temperature; electrophilic π-bond polarization.',
    observableChanges: [
      'Bond-order and hybridization shift (C=C → C–C)',
      'Decolorization of orange-brown aqueous bromine',
    ],
    equationIds: ['eq_coulomb_force', 'eq_reaction_enthalpy'],
    parametersAndUnits: [
      { name: 'Bond dissociation energy', symbol: 'BDE', unit: 'kJ·mol⁻¹' },
      { name: 'Bond order', symbol: 'BO', unit: 'dimensionless' },
    ],
    observablePhenomena: ['Partial-charge polarization', 'Hybridization geometry change', 'Chromophore loss'],
    suggestedVisualizationType: 'Electron-density / δ± charge surface shifting from π-cloud to σ-bonds',
    referenceIds: ['ref_iupac_goldbook', 'ref_pubchem'],
    modelLimitations: [
      'Classical partial-charge models cannot compute quantum bond breaking without reactive force fields or QM/DFT.',
    ],
    extensibleTags: ['covalent-bonding', 'partial-charge', 'hybridization'],
  },
  {
    id: 'cat_chem_organic_esterification',
    slug: 'esterification-and-organic-reactions',
    order: 10,
    domain: 'CHEMICAL',
    name: 'Esterification and Other Organic Reactions',
    scientificDefinition:
      'Covalent functional-group transformations of organic molecules including nucleophilic acyl substitution (Fischer esterification), electrophilic addition, and condensation.',
    mechanismDescription:
      'Electrophilic carbonyl or unsaturated π centers undergo regio- and stereoselective attack by nucleophiles or electrophiles through tetrahedral or bridged intermediates.',
    representativeReactantsAndProducts: 'CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O',
    molecularOrIonicStructuresSummary: 'Carboxylic acid (–COOH) + primary alcohol (–OH) → volatile ester (–COOC₂H₅) + water.',
    balancedEquationExample: 'CH₃COOH(l) + C₂H₅OH(l) ⇌ CH₃COOC₂H₅(l) + H₂O(l)',
    conditionsSummary: 'Acid catalysis (H₂SO₄), reflux heating (340–355 K).',
    observableChanges: [
      'Formation of fruity-smelling ethyl acetate layer',
      'Reversible equilibrium limit (~67% yield at equimolar 1:1 feed)',
    ],
    equationIds: ['eq_equilibrium_constant', 'eq_arrhenius'],
    parametersAndUnits: [
      { name: 'Equilibrium constant', symbol: 'K_c', unit: 'dimensionless (~4)' },
      { name: 'Temperature', symbol: 'T', unit: 'K' },
    ],
    observablePhenomena: ['Ester aroma / phase separation', 'Reversible yield plateau'],
    suggestedVisualizationType: 'Functional-group highlighting of acyl C–O bond formation and leaving H₂O',
    referenceIds: ['ref_pubchem', 'ref_nist_webbook', 'ref_iupac_goldbook'],
    modelLimitations: [
      'Conceptual condensation summaries omit competing ether dehydration at excessive temperatures.',
    ],
    extensibleTags: ['organic', 'esterification', 'functional-group'],
  },
  {
    id: 'cat_chem_electrochemical',
    slug: 'electrochemical-interaction',
    order: 11,
    domain: 'CHEMICAL',
    name: 'Electrochemical Interaction',
    scientificDefinition:
      'Coupled heterogeneous redox half-reactions occurring at separate electrode–electrolyte interfaces linked by external electron conduction and internal ion migration.',
    mechanismDescription:
      'Spatial separation of oxidation (anode) and reduction (cathode) converts chemical free energy Δ_r G into electrical work (Galvanic cell) or uses external potential to drive non-spontaneous conversion (electrolysis).',
    representativeReactantsAndProducts: 'Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s)',
    molecularOrIonicStructuresSummary: 'Solid metal electrodes immersed in hydrated divalent metal-cation electrolyte solutions with salt bridge.',
    balancedEquationExample: 'Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s)',
    conditionsSummary: '298.15 K, 1 M standard activities, open-circuit or controlled load.',
    observableChanges: [
      'Open-circuit cell potential ΔE° = +1.10 V (Daniell cell)',
      'Anode mass loss and cathode plating proportional to charge passed (Faraday law)',
    ],
    equationIds: ['eq_nernst_electrochemical', 'eq_equilibrium_constant'],
    parametersAndUnits: [
      { name: 'Cell potential', symbol: 'E_cell', unit: 'V' },
      { name: 'Charge passed', symbol: 'Q = I·t', unit: 'C' },
    ],
    observablePhenomena: ['Voltmeter EMF readout', 'Electrode mass change', 'Ion migration across salt bridge'],
    suggestedVisualizationType: 'Dual half-cell schematic with external e⁻ flow, salt-bridge ion migration, and E_cell readout',
    referenceIds: ['ref_iupac_goldbook', 'ref_codata_2022', 'ref_nist_webbook'],
    modelLimitations: [
      'Nernst equation yields reversible open-circuit EMF and excludes kinetic overpotential and concentration polarization under current.',
    ],
    extensibleTags: ['galvanic', 'nernst', 'electrolysis', 'faraday'],
  },
  {
    id: 'cat_chem_enzyme_catalyzed',
    slug: 'enzyme-catalyzed-reactions',
    order: 12,
    domain: 'CHEMICAL',
    name: 'Enzyme-Catalyzed Reactions',
    scientificDefinition:
      'Highly specific biological catalysis in which protein (or RNA) active sites bind substrates non-covalently and stabilize transition states to accelerate biochemical reactions by orders of magnitude.',
    mechanismDescription:
      'Substrate S binds reversibly to enzyme active site E forming complex ES, which undergoes chemical conversion to EP and releases product P; exhibits saturation kinetics at high [S].',
    representativeReactantsAndProducts: 'E + S ⇌ ES → E + P (e.g. Catalase: 2H₂O₂ → 2H₂O + O₂)',
    molecularOrIonicStructuresSummary: 'Active-site pocket complementary to transition state geometry with hydrogen-bonding, electrostatic, and acid–base residues.',
    balancedEquationExample: '2 H₂O₂(aq) → 2 H₂O(l) + O₂(g)  [Catalase]',
    conditionsSummary: 'Physiological temperature (~298–310 K) and narrow optimal pH window; thermal/pH denaturation outside stability limits.',
    observableChanges: [
      'Hyperbolic initial velocity v_0 vs [S] approaching V_max plateau',
      'Loss of activity above denaturation temperature',
    ],
    equationIds: ['eq_reaction_rate_law', 'eq_arrhenius'],
    parametersAndUnits: [
      { name: 'Michaelis constant', symbol: 'K_M', unit: 'mol·L⁻¹' },
      { name: 'Maximum velocity', symbol: 'V_max', unit: 'mol·L⁻¹·s⁻¹' },
    ],
    observablePhenomena: ['Rate saturation plateau', 'Bell-shaped pH/temperature activity optimum'],
    suggestedVisualizationType: 'Active-site lock/induced-fit binding diagram paired with v₀ vs [S] saturation curve',
    referenceIds: ['ref_iupac_goldbook', 'ref_chebi'],
    modelLimitations: [
      'Simple Michaelis–Menten steady state omits allosteric cooperativity, substrate inhibition, and thermal denaturation dynamics.',
    ],
    extensibleTags: ['biocatalysis', 'michaelis-menten', 'active-site'],
  },
];

export function getAllInteractionCategories(
  customCategories: readonly InteractionCategory[] = []
): InteractionCategory[] {
  return [
    ...PHYSICAL_INTERACTION_CATEGORIES,
    ...CHEMICAL_INTERACTION_CATEGORIES,
    ...customCategories,
  ];
}

export function buildCategoryLookup(
  customCategories: readonly InteractionCategory[] = []
): Map<string, InteractionCategory> {
  return new Map(getAllInteractionCategories(customCategories).map((c) => [c.id, c]));
}
