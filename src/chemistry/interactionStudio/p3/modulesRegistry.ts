import type { P3ModuleId, P3ModuleMetadata, P3ParameterMap, P3ValidationFlag } from './types.ts';

/**
 * Authoritative P3 Physical Interaction Modules Catalog (Modules 01–08).
 * Reuses P1 scientific constants, equations, and references IDs without duplication.
 */
export const PHYSICAL_MODULES_CATALOG: readonly P3ModuleMetadata[] = [
  {
    moduleId: 'mod_01_hbond',
    order: 1,
    code: 'PHY-01',
    title: 'Hydrogen Bonding Geometry & Boundaries',
    categoryName: 'Hydrogen Bonding',
    p1CategoryId: 'cat_phys_01_hydrogen_bonding',
    linkedP1ExperimentIds: ['P-001'],
    priorityTier: 'Priority 1',
    scientificBackground:
      'Directional attractive interaction between a polarized X–H donor bond (X = O, N, F) and an electronegative acceptor lone-pair site Y.',
    interactionMechanism:
      'Evaluates IUPAC 2011 geometric hydrogen-bond criteria (d(X···Y) ≤ 3.50 Å, d(H···Y) ≤ 2.50 Å, ∠(X–H···Y) ≥ 120°) and contrasts geometric classification with an explicit force-field energetics boundary.',
    mathematicalModelSummary:
      'Law-of-cosines triangle geometry for H···Y distance + IUPAC directional cutoff classifier; conceptual thermal fraction trend clearly distinguished from quantum/MM binding energies.',
    equationText: 'd(H···Y) = r_XH·cosθ + √((r_XH·cosθ)² + d(X···Y)² − r_XH²)',
    defaultView: 'molecular_structure',
    supportedViews: ['molecular_structure', 'energy_view'],
    referenceIds: ['ref_pubchem_water', 'ref_iupac_goldbook', 'ref_openmm_lammps'],
    parameterSpecs: [
      {
        key: 'pairKey',
        label: 'Donor–Acceptor Pair',
        symbol: 'Pair',
        kind: 'select',
        defaultValue: 'H2O_H2O',
        unit: 'species',
        options: [
          { value: 'H2O_H2O', label: 'H₂O ··· H₂O (Water dimer)' },
          { value: 'C2H5OH_H2O', label: 'C₂H₅OH ··· H₂O (Ethanol–Water)' },
          { value: 'NH3_H2O', label: 'NH₃ ··· H₂O (Ammonia–Water)' },
          { value: 'CH3OH_H2O', label: 'CH₃OH ··· H₂O (Methanol–Water)' },
        ],
        description: 'ChemLab verified preset species forming X–H···Y interaction.',
      },
      {
        key: 'modelOption',
        label: 'Model Option',
        symbol: 'Model',
        kind: 'select',
        defaultValue: 'geometric_iupac',
        unit: 'tier',
        options: [
          { value: 'geometric_iupac', label: 'Option A · Geometric IUPAC Classifier' },
          { value: 'mm_forcefield_boundary', label: 'Option B · Molecular Mechanics Boundary (Unvalidated)' },
        ],
        description: 'Switches between geometric evaluation and explicit MM force-field boundary check.',
      },
      {
        key: 'donorAcceptorDistA',
        label: 'Heavy-Atom Distance d(X···Y)',
        symbol: 'd_XY',
        kind: 'number',
        defaultValue: 2.82,
        min: 2.2,
        max: 5.5,
        step: 0.02,
        unit: 'Å',
        description: 'Center-to-center heavy atom distance between donor X and acceptor Y.',
      },
      {
        key: 'angleDeg',
        label: 'H-Bond Angle ∠(X–H···Y)',
        symbol: 'θ',
        kind: 'number',
        defaultValue: 172,
        min: 90,
        max: 180,
        step: 1,
        unit: '°',
        description: 'Linearity angle around bridging hydrogen atom (180° = linear).',
      },
      {
        key: 'temperatureK',
        label: 'Temperature (Conceptual Trend)',
        symbol: 'T',
        kind: 'number',
        defaultValue: 298.15,
        min: 250,
        max: 420,
        step: 5,
        unit: 'K',
        description: 'Used solely for conceptual thermal persistence context (not MD ensemble average).',
      },
    ],
  },
  {
    moduleId: 'mod_02_imf',
    order: 2,
    code: 'PHY-02',
    title: 'Intermolecular Forces (LJ 12-6 + Keesom)',
    categoryName: 'Intermolecular Forces',
    p1CategoryId: 'cat_phys_02_intermolecular_forces',
    linkedP1ExperimentIds: ['P-002'],
    priorityTier: 'Priority 2',
    scientificBackground:
      'Balance between short-range Pauli exchange repulsion and medium-range van der Waals attraction (London dispersion and thermally averaged Keesom dipole–dipole terms).',
    interactionMechanism:
      'Computes exact Lennard–Jones 12-6 potential U_LJ(r) and radial force F_LJ(r) alongside thermally averaged Keesom dipole–dipole energy U_Keesom(r) across separation r.',
    mathematicalModelSummary:
      'U_total(r) = 4ε[(σ/r)¹² − (σ/r)⁶] + U_Keesom(r); F(r) = −dU/dr; equilibrium minimum at r_min = 2^(1/6)σ.',
    equationText: 'U_LJ(r) = 4ε[(σ/r)¹² − (σ/r)⁶]  |  U_Keesom = −2μ₁²μ₂² / [3(4πε₀)²k_B T r⁶]',
    defaultView: 'energy_view',
    supportedViews: ['energy_view', 'particle_interaction', 'molecular_structure'],
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook', 'ref_codata_2022'],
    parameterSpecs: [
      {
        key: 'pairKey',
        label: 'Neutral Molecule Pair',
        symbol: 'Species',
        kind: 'select',
        defaultValue: 'CH4_CH4',
        unit: 'pair',
        options: [
          { value: 'CH4_CH4', label: 'CH₄ – CH₄ (Nonpolar dispersion)' },
          { value: 'CO2_CO2', label: 'CO₂ – CO₂ (Linear sphericalized LJ)' },
          { value: 'NH3_NH3', label: 'NH₃ – NH₃ (Polar LJ + Keesom)' },
          { value: 'H2O_H2O', label: 'H₂O – H₂O (O-site LJ + Keesom approx.)' },
          { value: 'C6H6_C6H6', label: 'C₆H₆ – C₆H₆ (Aromatic effective LJ)' },
        ],
        description: 'Literature-parameterized neutral pair with explicit isotropic caveats.',
      },
      {
        key: 'separationA',
        label: 'Separation Distance r',
        symbol: 'r',
        kind: 'number',
        defaultValue: 4.19,
        min: 2.5,
        max: 11.0,
        step: 0.05,
        unit: 'Å',
        description: 'Center-to-center distance between molecular centroids.',
      },
      {
        key: 'temperatureK',
        label: 'Temperature T',
        symbol: 'T',
        kind: 'number',
        defaultValue: 298.15,
        min: 100,
        max: 1000,
        step: 10,
        unit: 'K',
        description: 'Governs thermal Keesom rotational averaging and thermal k_B T comparison.',
      },
    ],
  },
  {
    moduleId: 'mod_03_ion_dipole',
    order: 3,
    code: 'PHY-03',
    title: 'Ion–Dipole Interaction & Hydration Shell',
    categoryName: 'Ion–Dipole Interaction',
    p1CategoryId: 'cat_phys_03_ion_dipole',
    linkedP1ExperimentIds: ['P-003'],
    priorityTier: 'Priority 1',
    scientificBackground:
      'Electrostatic attraction between a discrete atomic cation/anion of charge ze and the permanent dipole moment μ of polar solvent molecules such as H₂O.',
    interactionMechanism:
      'Strictly separates Conceptual hydration shell arrangement, Analytical continuum point-dipole potential + Langevin orientation order, and Molecular Dynamics runtime boundary.',
    mathematicalModelSummary:
      'U(r, θ) = −(z·e·μ·cosθ)/(4πε₀εᵣ r²) with Langevin thermal dipole expectation ⟨cosθ⟩ = coth(ξ) − 1/ξ.',
    equationText: 'U(r,θ) = −(z·e·μ·cosθ) / (4πε₀εᵣ r²)',
    defaultView: 'molecular_structure',
    supportedViews: ['molecular_structure', 'particle_interaction', 'energy_view'],
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook', 'ref_openmm_lammps'],
    parameterSpecs: [
      {
        key: 'ionKey',
        label: 'Central Ion Species',
        symbol: 'Ion',
        kind: 'select',
        defaultValue: 'Na+',
        unit: 'species',
        options: [
          { value: 'Na+', label: 'Na⁺ (z = +1, Sodium cation)' },
          { value: 'K+', label: 'K⁺ (z = +1, Potassium cation)' },
          { value: 'Mg2+', label: 'Mg²⁺ (z = +2, Magnesium cation)' },
          { value: 'Ca2+', label: 'Ca²⁺ (z = +2, Calcium cation)' },
          { value: 'Cl-', label: 'Cl⁻ (z = −1, Chloride anion)' },
          { value: 'F-', label: 'F⁻ (z = −1, Fluoride anion)' },
        ],
        description: 'Determines sign z, charge density, and inward O vs. H water orientation.',
      },
      {
        key: 'modelOption',
        label: 'Model Option',
        symbol: 'Model',
        kind: 'select',
        defaultValue: 'analytical',
        unit: 'tier',
        options: [
          { value: 'analytical', label: 'B · Analytical Point-Dipole + Langevin' },
          { value: 'conceptual', label: 'A · Conceptual Hydration Shell' },
          { value: 'md_boundary', label: 'C · MD Trajectory Boundary (Unvalidated)' },
        ],
        description: 'Strictly segregates analytical electrostatics, conceptual animation, and MD boundary.',
      },
      {
        key: 'distanceNm',
        label: 'Ion–Dipole Center Distance r',
        symbol: 'r',
        kind: 'number',
        defaultValue: 0.24,
        min: 0.18,
        max: 1.5,
        step: 0.02,
        unit: 'nm',
        description: 'Radial distance from ion nucleus to water dipole center.',
      },
      {
        key: 'orientationDeg',
        label: 'Dipole Angle θ',
        symbol: 'θ',
        kind: 'number',
        defaultValue: 0,
        min: 0,
        max: 180,
        step: 5,
        unit: '°',
        description: '0° = oxygen atom inward; 180° = hydrogen atoms inward.',
      },
      {
        key: 'epsR',
        label: 'Effective Relative Permittivity εᵣ',
        symbol: 'εᵣ',
        kind: 'number',
        defaultValue: 4.0,
        min: 1.0,
        max: 78.36,
        step: 0.5,
        unit: 'dimless',
        description: '1 (vacuum) to ~4 (local shell screening) up to 78.36 (bulk liquid water at 298 K).',
      },
      {
        key: 'temperatureK',
        label: 'Temperature T',
        symbol: 'T',
        kind: 'number',
        defaultValue: 298.15,
        min: 273,
        max: 373,
        step: 5,
        unit: 'K',
        description: 'Thermal disruption energy k_B T used in Langevin ⟨cosθ⟩.',
      },
    ],
  },
  {
    moduleId: 'mod_04_electrostatics',
    order: 4,
    code: 'PHY-04',
    title: 'Multi-Charge Electrostatics & Potential Field',
    categoryName: 'Electrostatic Interaction',
    p1CategoryId: 'cat_phys_04_electrostatics',
    linkedP1ExperimentIds: ['P-004'],
    priorityTier: 'Priority 1',
    scientificBackground:
      'Linear superposition of Coulomb electric forces, electric field vectors E(x,z), and scalar electrostatic potential V(x,z) across multiple discrete charges in a dielectric.',
    interactionMechanism:
      'Evaluates exact SI pairwise forces, net electrostatic energy U_total, vector field grid, and 2D equipotential contour heatmap calibrated at 1 scene unit = 0.10 m.',
    mathematicalModelSummary:
      'F_i = Σ_{j≠i} k_e q_i q_j (r_i − r_j)/(εᵣ |r_i−r_j|³) ; V(r) = Σ_i k_e q_i/(εᵣ |r−r_i|) with singularity clamp r ≥ 0.05 m.',
    equationText: 'E(r) = Σ (q_i / 4πε₀εᵣ)·(r − r_i)/|r − r_i|³  |  U = Σ_{i<j} q_i q_j / (4πε₀εᵣ r_ij)',
    defaultView: 'electric_field',
    supportedViews: ['electric_field', 'energy_view', 'particle_interaction'],
    referenceIds: ['ref_codata_2022', 'ref_iupac_goldbook'],
    parameterSpecs: [
      {
        key: 'chargeCount',
        label: 'Number of Charges N',
        symbol: 'N',
        kind: 'number',
        defaultValue: 2,
        min: 2,
        max: 4,
        step: 1,
        unit: 'charges',
        description: 'Number of active point charges on the 2.5D electrostatic bench.',
      },
      {
        key: 'q1MicroC',
        label: 'Charge q₁',
        symbol: 'q₁',
        kind: 'number',
        defaultValue: 2.5,
        min: -5.0,
        max: 5.0,
        step: 0.25,
        unit: 'μC',
        description: 'Net electric charge on sphere 1 (microcoulombs).',
      },
      {
        key: 'q2MicroC',
        label: 'Charge q₂',
        symbol: 'q₂',
        kind: 'number',
        defaultValue: -2.0,
        min: -5.0,
        max: 5.0,
        step: 0.25,
        unit: 'μC',
        description: 'Net electric charge on sphere 2 (microcoulombs).',
      },
      {
        key: 'q3MicroC',
        label: 'Charge q₃ (when N ≥ 3)',
        symbol: 'q₃',
        kind: 'number',
        defaultValue: 1.5,
        min: -5.0,
        max: 5.0,
        step: 0.25,
        unit: 'μC',
        description: 'Net electric charge on sphere 3 when N ≥ 3.',
      },
      {
        key: 'q4MicroC',
        label: 'Charge q₄ (when N = 4)',
        symbol: 'q₄',
        kind: 'number',
        defaultValue: -1.5,
        min: -5.0,
        max: 5.0,
        step: 0.25,
        unit: 'μC',
        description: 'Net electric charge on sphere 4 when N = 4.',
      },
      {
        key: 'separationM',
        label: 'q₁–q₂ Separation r₁₂',
        symbol: 'r₁₂',
        kind: 'number',
        defaultValue: 0.4,
        min: 0.05,
        max: 0.85,
        step: 0.02,
        unit: 'm',
        description: 'Calibrated bench distance between q₁ and q₂ (clamped ≥ 0.05 m).',
      },
      {
        key: 'epsR',
        label: 'Medium Permittivity εᵣ',
        symbol: 'εᵣ',
        kind: 'number',
        defaultValue: 1.0,
        min: 1.0,
        max: 80.0,
        step: 1.0,
        unit: 'dimless',
        description: '1.0 for air/vacuum; 78.36 for aqueous dielectric screening.',
      },
    ],
  },
  {
    moduleId: 'mod_05_diffusion',
    order: 5,
    code: 'PHY-05',
    title: 'Diffusion & Brownian Motion (Fick + RW)',
    categoryName: 'Molecular Diffusion & Brownian Motion',
    p1CategoryId: 'cat_phys_05_diffusion',
    linkedP1ExperimentIds: ['P-005'],
    priorityTier: 'Priority 2',
    scientificBackground:
      'Macroscopic Fickian concentration spreading driven by concentration gradients emerges directly from microscopic Stokes–Einstein Brownian random walks in a thermal fluid.',
    interactionMechanism:
      'Couples a seeded 3D reflected random walk of N particles in a closed box with a stability-checked 1D finite-difference Fick PDE solver (∂c/∂t = D ∂²c/∂x²) and compares MSD vs. 6Dt.',
    mathematicalModelSummary:
      'D = k_B T / (6πηa); σ_step = √(2DΔt) per Cartesian axis; explicit FTCS diffusion solver sub-stepped with Fo ≤ 0.35 and strict particle/mass conservation.',
    equationText: 'D = k_B·T / (6π·η·a)  |  ∂c/∂t = D·∂²c/∂x²  |  ⟨Δr²(t)⟩ = 6·D·t',
    defaultView: 'diffusion_view',
    supportedViews: ['diffusion_view', 'particle_interaction', 'energy_view'],
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook'],
    parameterSpecs: [
      {
        key: 'temperatureK',
        label: 'Fluid Temperature T',
        symbol: 'T',
        kind: 'number',
        defaultValue: 298.15,
        min: 273,
        max: 373,
        step: 5,
        unit: 'K',
        description: 'Absolute temperature of aqueous medium.',
      },
      {
        key: 'viscosityMPaS',
        label: 'Dynamic Viscosity η',
        symbol: 'η',
        kind: 'number',
        defaultValue: 0.89,
        min: 0.25,
        max: 10.0,
        step: 0.05,
        unit: 'mPa·s',
        description: 'Pure water at 298.15 K = 0.890 mPa·s (8.90×10⁻⁴ Pa·s).',
      },
      {
        key: 'radiusNm',
        label: 'Hydrodynamic Radius a',
        symbol: 'a',
        kind: 'number',
        defaultValue: 5.0,
        min: 1.0,
        max: 100.0,
        step: 1.0,
        unit: 'nm',
        description: 'Nanoparticle/macromolecule radius (Stokes–Einstein valid a ≥ 1 nm).',
      },
      {
        key: 'particleCount',
        label: 'Simulated Ensemble Size N',
        symbol: 'N',
        kind: 'number',
        defaultValue: 140,
        min: 40,
        max: 240,
        step: 20,
        unit: 'particles',
        description: 'Conserved stochastic tracer population inside closed container.',
      },
      {
        key: 'elapsedSec',
        label: 'Elapsed Diffusion Time t',
        symbol: 't',
        kind: 'number',
        defaultValue: 0.25,
        min: 0.02,
        max: 1.5,
        step: 0.02,
        unit: 's',
        description: 'Simulation observation window across [−50 μm, +50 μm] domain.',
      },
      {
        key: 'seed',
        label: 'Deterministic RNG Seed',
        symbol: 'seed',
        kind: 'number',
        defaultValue: 42,
        min: 1,
        max: 999,
        step: 1,
        unit: 'int',
        description: 'Ensures bit-exact reproducible stochastic Brownian ensembles.',
      },
    ],
  },
  {
    moduleId: 'mod_06_thermal',
    order: 6,
    code: 'PHY-06',
    title: 'Thermal Motion & Maxwell–Boltzmann Speeds',
    categoryName: 'Thermal Motion & Phase Transition',
    p1CategoryId: 'cat_phys_07_thermal_motion',
    linkedP1ExperimentIds: ['P-006'],
    priorityTier: 'Priority 3',
    scientificBackground:
      'Thermal energy distributes particle speeds continuously according to the 3D Maxwell–Boltzmann probability density while establishing macroscopic phase stability regimes.',
    interactionMechanism:
      'Computes exact Maxwell–Boltzmann distribution f(v), v_mp, v_mean, v_rms, and mean kinetic energy ⟨E_k⟩ = (3/2)k_B T alongside a seeded Gaussian-velocity ensemble and reference NIST phase context.',
    mathematicalModelSummary:
      'f(v) = 4π(m/2πk_B T)^(3/2) v² exp(−mv²/2k_B T); ⟨E_k⟩ = (3/2)k_B T; phase regime boundary marked conceptual vs. kinetic statistics.',
    equationText: 'f(v) = 4π(m / 2πk_B T)^(3/2) v² exp(−mv² / 2k_B T)  |  ⟨E_k⟩ = (3/2)k_B T',
    defaultView: 'particle_interaction',
    supportedViews: ['particle_interaction', 'energy_view'],
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook'],
    parameterSpecs: [
      {
        key: 'speciesKey',
        label: 'Molecular Species',
        symbol: 'Gas',
        kind: 'select',
        defaultValue: 'N2',
        unit: 'species',
        options: [
          { value: 'H2O', label: 'H₂O (18.015 g/mol, Tm=273.15 K, Tb=373.15 K)' },
          { value: 'N2', label: 'N₂ (28.013 g/mol, Tm=63.15 K, Tb=77.36 K)' },
          { value: 'CH4', label: 'CH₄ (16.043 g/mol, Tm=90.69 K, Tb=111.67 K)' },
          { value: 'Ar', label: 'Ar (39.948 g/mol, Tm=83.80 K, Tb=87.30 K)' },
          { value: 'CO2', label: 'CO₂ (44.010 g/mol, sublimes 194.7 K @ 1 atm)' },
        ],
        description: 'Sets molecular mass m = M / (1000 N_A) and reference 1 atm phase thresholds.',
      },
      {
        key: 'temperatureK',
        label: 'Temperature T',
        symbol: 'T',
        kind: 'number',
        defaultValue: 300,
        min: 80,
        max: 1200,
        step: 10,
        unit: 'K',
        description: 'Thermodynamic temperature controlling kinetic speed dispersion.',
      },
      {
        key: 'seed',
        label: 'Velocity Sample Seed',
        symbol: 'seed',
        kind: 'number',
        defaultValue: 7,
        min: 1,
        max: 999,
        step: 1,
        unit: 'int',
        description: 'Deterministic seed for 150-particle Maxwellian velocity sampling.',
      },
    ],
  },
  {
    moduleId: 'mod_07_heat_transfer',
    order: 7,
    code: 'PHY-07',
    title: 'Heat Conduction (1D Fourier PDE)',
    categoryName: 'Heat Transfer',
    p1CategoryId: 'cat_phys_08_heat_transfer',
    linkedP1ExperimentIds: ['P-006'],
    priorityTier: 'Priority 3',
    scientificBackground:
      'Conductive thermal energy flows down temperature gradients according to Fourier’s law q = −k∇T at a rate governed by material thermal diffusivity α = k/(ρ c_p).',
    interactionMechanism:
      'Integrates the 1D heat equation ∂T/∂t = α ∂²T/∂x² − γ(T − T_∞) numerically with stability-enforced sub-stepping across verified solid and liquid material constants.',
    mathematicalModelSummary:
      'Explicit finite-difference solver (Fo = αΔt/Δx² ≤ 0.35) supporting fixed Dirichlet boundaries and insulated Neumann boundaries with energy conservation tracking.',
    equationText: 'q = −k·(∂T/∂x)  |  ∂T/∂t = α·(∂²T/∂x²)  (α = k / ρc_p)',
    defaultView: 'temperature_field',
    supportedViews: ['temperature_field', 'energy_view'],
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook'],
    parameterSpecs: [
      {
        key: 'materialKey',
        label: 'Conducting Material',
        symbol: 'Mat',
        kind: 'select',
        defaultValue: 'Cu',
        unit: 'material',
        options: [
          { value: 'Cu', label: 'Copper (k = 401 W/m·K, α = 1.16×10⁻⁴ m²/s)' },
          { value: 'Al', label: 'Aluminum (k = 237 W/m·K, α = 9.79×10⁻⁵ m²/s)' },
          { value: 'Fe', label: 'Iron (k = 80.2 W/m·K, α = 2.27×10⁻⁵ m²/s)' },
          { value: 'SiO2', label: 'Fused Silica (k = 1.38 W/m·K, α = 8.47×10⁻⁷ m²/s)' },
          { value: 'H2O', label: 'Water (stagnant, k = 0.606 W/m·K)' },
        ],
        description: 'Sets verified thermal conductivity k, density ρ, and specific heat c_p.',
      },
      {
        key: 'boundaryMode',
        label: 'Boundary Condition',
        symbol: 'BC',
        kind: 'select',
        defaultValue: 'dirichlet_fixed',
        unit: 'mode',
        options: [
          { value: 'dirichlet_fixed', label: 'Dirichlet Fixed Ends (T_left, T_right)' },
          { value: 'neumann_insulated', label: 'Neumann Adiabatic Insulated Ends (Conserves Energy)' },
        ],
        description: 'Fixed-temperature reservoirs vs. zero-flux adiabatic ends.',
      },
      {
        key: 'initialProfile',
        label: 'Initial Profile',
        symbol: 'Init',
        kind: 'select',
        defaultValue: 'step',
        unit: 'shape',
        options: [
          { value: 'step', label: 'Hot-Left / Cold-Right Step' },
          { value: 'gaussian_pulse', label: 'Central Thermal Pulse' },
        ],
        description: 'Initial temperature profile T(x, 0) along rod length L = 0.20 m.',
      },
      {
        key: 'leftTempK',
        label: 'Hot / Left Temperature',
        symbol: 'T_L',
        kind: 'number',
        defaultValue: 380,
        min: 250,
        max: 900,
        step: 10,
        unit: 'K',
        description: 'Hot boundary or left half initial temperature.',
      },
      {
        key: 'rightTempK',
        label: 'Cold / Right Temperature',
        symbol: 'T_R',
        kind: 'number',
        defaultValue: 290,
        min: 250,
        max: 900,
        step: 10,
        unit: 'K',
        description: 'Cold boundary or ambient base temperature.',
      },
      {
        key: 'elapsedSec',
        label: 'Conduction Time t',
        symbol: 't',
        kind: 'number',
        defaultValue: 35,
        min: 1,
        max: 300,
        step: 5,
        unit: 's',
        description: 'Elapsed conduction duration along the 0.20 m rod.',
      },
    ],
  },
  {
    moduleId: 'mod_08_adsorption',
    order: 8,
    code: 'PHY-08',
    title: 'Surface Adsorption (Langmuir + 10×10 Lattice)',
    categoryName: 'Surface Interaction & Adsorption',
    p1CategoryId: 'cat_phys_11_adsorption',
    linkedP1ExperimentIds: [],
    priorityTier: 'Priority 3',
    scientificBackground:
      'Equilibrium monolayer coverage of gas or solute molecules onto uniform non-interacting surface binding sites balances adsorption flux with thermally activated desorption.',
    interactionMechanism:
      'Combines exact analytical Langmuir isotherm θ(P) = K_ads P / (1 + K_ads P) (with van ’t Hoff enthalpy scaling) against a seeded 10×10 lattice kinetic simulation.',
    mathematicalModelSummary:
      'θ_eq = K_ads(T)·P / (1 + K_ads(T)·P); 100-site stochastic lattice relaxation compares discrete simulated coverage against exact kinetic saturation.',
    equationText: 'θ = (K_ads · P) / (1 + K_ads · P)  |  K_ads(T) = K₀·exp[−(ΔH_ads/R)(1/T − 1/T°)]',
    defaultView: 'surface_interaction',
    supportedViews: ['surface_interaction', 'energy_view'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
    parameterSpecs: [
      {
        key: 'pressureBar',
        label: 'Adsorbate Pressure / Activity P',
        symbol: 'P',
        kind: 'number',
        defaultValue: 1.5,
        min: 0.05,
        max: 10.0,
        step: 0.05,
        unit: 'bar',
        description: 'Bulk gas partial pressure (or dimensionless activity ratio P/P°).',
      },
      {
        key: 'kAds298',
        label: 'Equilibrium Constant K° (298 K)',
        symbol: 'K₀',
        kind: 'number',
        defaultValue: 1.2,
        min: 0.1,
        max: 12.0,
        step: 0.1,
        unit: 'bar⁻¹',
        description: 'Langmuir affinity constant at reference T° = 298.15 K.',
      },
      {
        key: 'enthalpyKJmol',
        label: 'Adsorption Enthalpy ΔH_ads',
        symbol: 'ΔH',
        kind: 'number',
        defaultValue: -28,
        min: -80,
        max: -5,
        step: 2,
        unit: 'kJ·mol⁻¹',
        description: 'Exothermic physisorption/chemisorption enthalpy (< 0 shifts K_ads down at high T).',
      },
      {
        key: 'temperatureK',
        label: 'Surface Temperature T',
        symbol: 'T',
        kind: 'number',
        defaultValue: 298.15,
        min: 200,
        max: 550,
        step: 5,
        unit: 'K',
        description: 'Surface temperature modulating K_ads(T) via van ’t Hoff relation.',
      },
      {
        key: 'seed',
        label: 'Lattice Monte Carlo Seed',
        symbol: 'seed',
        kind: 'number',
        defaultValue: 19,
        min: 1,
        max: 999,
        step: 1,
        unit: 'int',
        description: 'Deterministic seed for 10×10 discrete monolayer occupation.',
      },
    ],
  },
];

export const PHYSICAL_MODULES_BY_ID: ReadonlyMap<P3ModuleId, P3ModuleMetadata> = new Map(
  PHYSICAL_MODULES_CATALOG.map((m) => [m.moduleId, m])
);

export function getDefaultP3Params(moduleId: P3ModuleId): P3ParameterMap {
  const mod = PHYSICAL_MODULES_BY_ID.get(moduleId);
  const out: P3ParameterMap = {};
  if (!mod) return out;
  for (const spec of mod.parameterSpecs) {
    out[spec.key] = spec.defaultValue;
  }
  return out;
}

export function sanitizeAndValidateP3Params(
  moduleId: P3ModuleId,
  rawParams: Partial<P3ParameterMap>
): { params: P3ParameterMap; flags: P3ValidationFlag[] } {
  const mod = PHYSICAL_MODULES_BY_ID.get(moduleId);
  if (!mod) {
    return {
      params: {},
      flags: [{ level: 'blocked', message: `Unknown P3 physical module ID "${moduleId}".` }],
    };
  }

  const params: P3ParameterMap = {};
  const flags: P3ValidationFlag[] = [];

  for (const spec of mod.parameterSpecs) {
    const incoming = rawParams[spec.key];
    if (spec.kind === 'select') {
      const allowed = new Set((spec.options ?? []).map((o) => o.value));
      if (typeof incoming === 'string' && allowed.has(incoming)) {
        params[spec.key] = incoming;
      } else {
        if (incoming !== undefined && incoming !== spec.defaultValue) {
          flags.push({
            level: 'warning',
            message: `Invalid option for ${spec.label}; reverted to "${String(spec.defaultValue)}".`,
          });
        }
        params[spec.key] = spec.defaultValue;
      }
      continue;
    }

    const fallback = Number(spec.defaultValue);
    let num = typeof incoming === 'number' ? incoming : incoming !== undefined ? Number(incoming) : fallback;
    if (!Number.isFinite(num)) {
      flags.push({
        level: 'warning',
        message: `Non-finite value for ${spec.label} (${spec.symbol}); reset to ${fallback} ${spec.unit}.`,
      });
      num = fallback;
    }
    const min = spec.min ?? -Infinity;
    const max = spec.max ?? Infinity;
    if (num < min || num > max) {
      const clamped = Math.max(min, Math.min(max, num));
      flags.push({
        level: 'warning',
        message: `${spec.symbol} clamped from ${num} to supported range [${min}, ${max}] ${spec.unit}.`,
      });
      num = clamped;
    }
    params[spec.key] = num;
  }

  return { params, flags };
}

export function mapP1ExperimentToP3Module(experimentId: string): P3ModuleId | null {
  switch (experimentId) {
    case 'P-001':
      return 'mod_01_hbond';
    case 'P-002':
      return 'mod_02_imf';
    case 'P-003':
      return 'mod_03_ion_dipole';
    case 'P-004':
      return 'mod_04_electrostatics';
    case 'P-005':
      return 'mod_05_diffusion';
    case 'P-006':
      return 'mod_06_thermal';
    default:
      return null;
  }
}
