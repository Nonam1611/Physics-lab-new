import type { ScientificEquation } from './types.ts';

/**
 * Reusable Scientific Equation Registry for Physical Chemistry & Chemical Chemistry.
 * Every equation pairs LaTeX + readable math, explicit variables with SI units,
 * applicable conditions, assumptions, supported/unsupported ranges, and provenance.
 */
export const SCIENTIFIC_EQUATIONS_REGISTRY: readonly ScientificEquation[] = [
  // === PHYSICAL CHEMISTRY GROUP ===
  {
    id: 'eq_coulomb_force',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Electrostatic Interaction',
    name: "Coulomb's Law (Electrostatic Force)",
    latex: 'F = \\frac{1}{4\\pi\\varepsilon_0\\varepsilon_r}\\frac{|q_1 q_2|}{r^2}',
    formattedExpression: 'F = (1 / 4πε₀εᵣ) · |q₁·q₂| / r²',
    description:
      'Gives the magnitude of the electrostatic force between two point charges separated by distance r in a homogeneous linear dielectric medium.',
    variables: [
      { symbol: 'F', name: 'Electrostatic force magnitude', unit: 'N', description: 'Attractive for opposite signs, repulsive for same signs' },
      { symbol: 'q₁, q₂', name: 'Electric charges', unit: 'C', description: 'Net charge on interacting particles (e.g. z·e for ions)' },
      { symbol: 'r', name: 'Center-to-center separation', unit: 'm', description: 'Distance between point-charge centers' },
      { symbol: 'ε₀', name: 'Vacuum permittivity', unit: 'F·m⁻¹', description: '8.8541878×10⁻¹² F·m⁻¹' },
      { symbol: 'εᵣ', name: 'Relative permittivity', unit: 'dimensionless', description: '1 in vacuum; ~78.36 in bulk liquid water at 298.15 K' },
    ],
    siUnitsSummary: 'N = (m·F⁻¹)·C²·m⁻²',
    applicableConditions: 'Stationary or quasi-static point charges in an isotropic homogeneous medium; separation r large compared to ionic core radius.',
    assumptions: [
      'Point-charge approximation without electron-cloud overlap or Pauli repulsion.',
      'Continuum uniform dielectric constant εᵣ (breaks down in the first hydration shell).',
      'Non-relativistic electrostatics (negligible magnetic retardation).',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'r', range: '0.3 nm – 10 m', note: 'Continuum dielectric approximation improves above ~0.5 nm in solution' },
      { parameterSymbol: 'εᵣ', range: '1 – 200', note: 'Linear isotropic media' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'r', range: 'r → 0 or r < van der Waals contact', note: 'Singularity; short-range quantum repulsion and covalent bonding dominate' },
    ],
    constantIds: ['const_eps0', 'const_ke', 'const_e', 'const_h2o_eps_r_298'],
    referenceIds: ['ref_codata_2022', 'ref_iupac_goldbook'],
  },
  {
    id: 'eq_electric_potential_energy',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Electrostatic Interaction',
    name: 'Electrostatic Potential & Pair Potential Energy',
    latex: 'V(r) = \\frac{q_1}{4\\pi\\varepsilon_0\\varepsilon_r r}, \\quad U_{\\text{elec}}(r) = \\frac{q_1 q_2}{4\\pi\\varepsilon_0\\varepsilon_r r}',
    formattedExpression: 'V(r) = q₁ / (4πε₀εᵣ·r) ; U_elec(r) = q₁·q₂ / (4πε₀εᵣ·r)',
    description:
      'Defines the scalar electric potential V(r) created by charge q₁ and the work U_elec required to bring charge q₂ from infinity to distance r.',
    variables: [
      { symbol: 'V(r)', name: 'Electric potential', unit: 'V (J·C⁻¹)', description: 'Potential at distance r from q₁' },
      { symbol: 'U_elec(r)', name: 'Electrostatic potential energy', unit: 'J', description: 'Negative for net attraction, positive for repulsion' },
      { symbol: 'q₁, q₂', name: 'Point charges', unit: 'C', description: 'Signed electric charges' },
      { symbol: 'r', name: 'Separation distance', unit: 'm', description: 'Radial distance > 0' },
    ],
    siUnitsSummary: 'V = J·C⁻¹ ; U = J',
    applicableConditions: 'Conservative electrostatic field with zero reference potential at r → ∞.',
    assumptions: [
      'Neglects ionic screening by background electrolyte (Debye–Hückel screening required at finite ionic strength).',
      'Point-charge approximation without polarizability.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'r', range: 'r > 0.25 nm', note: 'Outside covalent/exchange overlap zone' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'r', range: 'r ≤ 0', note: 'Undefined mathematical pole' },
    ],
    constantIds: ['const_eps0', 'const_ke', 'const_e'],
    referenceIds: ['ref_codata_2022', 'ref_iupac_goldbook'],
  },
  {
    id: 'eq_ion_dipole_interaction',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Ion–Dipole & Intermolecular Forces',
    name: 'Ion–Dipole Potential Energy',
    latex: 'U_{\\text{ion-dipole}}(r, \\theta) = -\\frac{z e \\mu \\cos\\theta}{4\\pi\\varepsilon_0\\varepsilon_r r^2}',
    formattedExpression: 'U_ion-dipole(r, θ) = −(z·e·μ·cosθ) / (4πε₀εᵣ·r²)',
    description:
      'Quantifies the orientation-dependent interaction energy between an ion of charge ze and a permanent molecular electric dipole μ at angle θ.',
    variables: [
      { symbol: 'U_ion-dipole', name: 'Interaction energy', unit: 'J', description: 'Minimum energy at θ = 0 (aligned dipole)' },
      { symbol: 'z', name: 'Ion charge number', unit: 'dimensionless', description: 'Signed integer charge (+1, −1, +2, ...)' },
      { symbol: 'μ', name: 'Permanent dipole moment', unit: 'C·m', description: 'For H₂O(g), 1.8546 D = 6.186×10⁻³⁰ C·m' },
      { symbol: 'θ', name: 'Dipole orientation angle', unit: 'rad', description: 'Angle between dipole vector and ion–dipole axis' },
      { symbol: 'r', name: 'Ion–dipole center distance', unit: 'm', description: 'Distance larger than dipole bond length' },
    ],
    siUnitsSummary: 'J = C·(C·m)·(m·F⁻¹)·m⁻²',
    applicableConditions: 'Point-dipole regime where separation r is much greater than the molecular dipole charge separation d.',
    assumptions: [
      'Point-dipole multipole truncation (neglects quadrupole and higher multipoles).',
      'Neglects induced polarization (ion–induced-dipole) and charge transfer.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'r', range: '0.25 nm – 2.0 nm', note: 'Typical primary-to-secondary hydration shell scale (note point-dipole approximation is semi-quantitative at contact)' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'r', range: 'r < 0.18 nm', note: 'Point-dipole multipole expansion diverges from distributed partial charges' },
    ],
    constantIds: ['const_eps0', 'const_e', 'const_debye_to_cm', 'const_h2o_dipole_gas'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_dipole_dipole_keesom',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Intermolecular Forces & Hydrogen Bonding',
    name: 'Thermally Averaged Dipole–Dipole (Keesom) Interaction',
    latex: 'U_{\\text{Keesom}}(r) = -\\frac{2 \\mu_1^2 \\mu_2^2}{3 (4\\pi\\varepsilon_0)^2 k_B T r^6}',
    formattedExpression: 'U_Keesom(r) = −2·μ₁²·μ₂² / [3·(4πε₀)²·k_B·T·r⁶]',
    description:
      'Describes the Boltzmann-averaged attractive interaction between two freely rotating permanent electric dipoles in the high-temperature weak-coupling limit.',
    variables: [
      { symbol: 'U_Keesom', name: 'Mean dipole–dipole energy', unit: 'J', description: 'Scales as −r⁻⁶ with separation' },
      { symbol: 'μ₁, μ₂', name: 'Permanent dipole moments', unit: 'C·m', description: 'Molecular electric dipole magnitudes' },
      { symbol: 'k_B', name: 'Boltzmann constant', unit: 'J·K⁻¹', description: '1.380649×10⁻²³ J·K⁻¹' },
      { symbol: 'T', name: 'Absolute temperature', unit: 'K', description: 'Must satisfy |U_max| ≪ k_B T' },
      { symbol: 'r', name: 'Intermolecular distance', unit: 'm', description: 'Center-to-center distance' },
    ],
    siUnitsSummary: 'J',
    applicableConditions: 'Gas or dilute non-associated polar fluids where rotational thermal energy k_B T exceeds peak dipole alignment energy.',
    assumptions: [
      'Free molecular rotation (fails when directional hydrogen bonding locks orientation).',
      'Point-dipole approximation without London dispersion or Debye induction terms.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'T', range: '250 K – 1200 K (gas phase)', note: 'Weak-coupling expansion valid when μ₁μ₂/(4πε₀r³) < k_B T' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'T', range: 'Liquid water hydrogen-bond network (273–373 K)', note: 'Directional H-bonding invalidates free-rotor Keesom averaging; must treat H-bonding explicitly' },
    ],
    constantIds: ['const_eps0', 'const_kb', 'const_debye_to_cm'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_fick_diffusion',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Molecular Diffusion',
    name: "Fick's First and Second Laws of Diffusion",
    latex: 'J = -D \\frac{\\partial c}{\\partial x}, \\quad \\frac{\\partial c}{\\partial t} = D \\frac{\\partial^2 c}{\\partial x^2}',
    formattedExpression: 'J = −D · (∂c/∂x) ; ∂c/∂t = D · (∂²c/∂x²)',
    description:
      'Relates diffusive molar flux J to the spatial concentration gradient (First Law) and predicts concentration profile evolution over time (Second Law) for constant diffusivity D.',
    variables: [
      { symbol: 'J', name: 'Diffusive molar flux', unit: 'mol·m⁻²·s⁻¹', description: 'Net molar transport per unit area and time' },
      { symbol: 'D', name: 'Diffusion coefficient', unit: 'm²·s⁻¹', description: 'Binary diffusivity (~10⁻⁹ m²·s⁻¹ in liquid water, ~10⁻⁵ m²·s⁻¹ in gases)' },
      { symbol: 'c', name: 'Molar concentration', unit: 'mol·m⁻³', description: 'Species amount per unit volume' },
      { symbol: 'x, t', name: 'Position and time', unit: 'm, s', description: 'Spatial coordinate and elapsed time' },
    ],
    siUnitsSummary: 'J [mol·m⁻²·s⁻¹] = [m²·s⁻¹]·[mol·m⁻⁴]',
    applicableConditions: 'Isothermal, isobaric, non-convective dilute binary mixture without external electric fields or chemical reactions.',
    assumptions: [
      'Diffusion coefficient D is independent of concentration c.',
      'Bulk fluid velocity is zero (pure molecular diffusion without advection).',
      '1D planar symmetry shown; generalizes via ∇c and ∇²c in 3D.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'D', range: '10⁻¹² – 10⁻³ m²·s⁻¹', note: 'Condensed liquids through low-pressure gases' },
      { parameterSymbol: 'c', range: 'Dilute (< 0.1 M ideal-solution limit)', note: 'At high concentration, activity gradients replace concentration gradients' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'v_bulk', range: 'Non-zero convective flow or turbulent mixing', note: 'Requires advection–diffusion or Navier–Stokes coupling' },
    ],
    constantIds: ['const_r', 'const_t0_std'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_stokes_einstein_brownian',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Brownian Motion & Diffusion',
    name: 'Stokes–Einstein Diffusivity & Mean-Square Displacement',
    latex: 'D = \\frac{k_B T}{6\\pi \\eta a}, \\quad \\langle \\Delta r^2(t) \\rangle = 6 D t \\; (3\\text{D})',
    formattedExpression: 'D = k_B·T / (6π·η·a) ; ⟨Δr²(t)⟩ = 6·D·t (3D)',
    description:
      'Connects macroscopic fluid viscosity η and particle hydrodynamic radius a to microscopic thermal Brownian diffusivity D and mean-square displacement over time t.',
    variables: [
      { symbol: 'D', name: 'Translational diffusion coefficient', unit: 'm²·s⁻¹', description: 'Brownian diffusivity of spherical particle' },
      { symbol: 'k_B', name: 'Boltzmann constant', unit: 'J·K⁻¹', description: '1.380649×10⁻²³ J·K⁻¹' },
      { symbol: 'T', name: 'Absolute temperature', unit: 'K', description: 'Fluid temperature in Kelvin' },
      { symbol: 'η', name: 'Dynamic viscosity', unit: 'Pa·s', description: 'Liquid water at 298.15 K: 8.90×10⁻⁴ Pa·s' },
      { symbol: 'a', name: 'Hydrodynamic particle radius', unit: 'm', description: 'Effective radius of diffusing sphere' },
      { symbol: '⟨Δr²(t)⟩', name: 'Mean-square displacement', unit: 'm²', description: '4Dt in 2D, 6Dt in 3D in diffusive regime' },
    ],
    siUnitsSummary: 'm²·s⁻¹ = (J·K⁻¹·K) / (Pa·s·m)',
    applicableConditions: 'Spherical colloidal/large molecular solute much larger than solvent molecules, low Reynolds number, stick hydrodynamic boundary conditions.',
    assumptions: [
      'Solvent behaves as a continuous incompressible Newtonian fluid.',
      'Observation time t much longer than momentum relaxation time τ_p = m/(6πηa).',
      'Dilute suspension with negligible hydrodynamic inter-particle interactions.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'a', range: '1 nm – 10 μm', note: 'Quantitative for nanoparticles/colloids; small ions deviate due to hydration shells' },
      { parameterSymbol: 'T', range: '273 K – 373 K (aqueous at 0.1 MPa)', note: 'Viscosity η(T) must match temperature T' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'a', range: 'a ≤ solvent molecular radius (< 0.2 nm)', note: 'Continuum Stokes drag breaks down; small ions/H⁺ follow Grotthuss or discrete solvation dynamics' },
    ],
    constantIds: ['const_kb', 'const_h2o_viscosity_298', 'const_t0_std'],
    referenceIds: ['ref_codata_2022', 'ref_nist_webbook', 'ref_iupac_goldbook'],
  },
  {
    id: 'eq_thermal_kinetic_energy',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Thermal Motion & Phase Transition',
    name: 'Mean Translational Kinetic Energy & Sensible/Latent Heat',
    latex: '\\langle E_k \\rangle = \\frac{3}{2} k_B T, \\quad q_{\\text{sens}} = m c_p \\Delta T, \\quad q_{\\text{phase}} = n \\Delta_{\\text{trs}} H',
    formattedExpression: '⟨E_k⟩ = (3/2)·k_B·T ; q_sens = m·c_p·ΔT ; q_phase = n·Δ_trs H',
    description:
      'Relates absolute temperature T to average single-particle translational kinetic energy and accounts for heat transfer across single-phase heating and constant-T phase transitions.',
    variables: [
      { symbol: '⟨E_k⟩', name: 'Mean translational kinetic energy', unit: 'J', description: 'Translational kinetic energy per molecule' },
      { symbol: 'T', name: 'Absolute temperature', unit: 'K', description: 'Thermodynamic temperature > 0 K' },
      { symbol: 'q_sens, q_phase', name: 'Heat transferred', unit: 'J', description: 'Thermal energy added (+) or removed (−) at constant pressure' },
      { symbol: 'c_p', name: 'Specific heat capacity at constant p', unit: 'J·kg⁻¹·K⁻¹', description: 'Material property (~4184 J·kg⁻¹·K⁻¹ for liquid H₂O at 298 K)' },
      { symbol: 'Δ_trs H', name: 'Molar enthalpy of phase transition', unit: 'J·mol⁻¹', description: 'Fusion or vaporization molar enthalpy' },
    ],
    siUnitsSummary: 'J',
    applicableConditions: 'Classical thermal equipartition (T well above rotational/translational quantum degeneracy) and isobaric reversible heating/transition.',
    assumptions: [
      'Equipartition holds classically for translation; vibrational modes are quantized at room temperature.',
      'Phase transitions occur at equilibrium coexistence T_trs with constant pressure.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'T', range: '100 K – 2500 K', note: 'Classical translational equipartition; phase enthalpies depend on p' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'T', range: 'T → 0 K (cryogenic quantum limit)', note: 'Zero-point energy and Bose/Fermi statistics invalidate classical (3/2)k_B T' },
    ],
    constantIds: ['const_kb', 'const_r', 'const_t0_std'],
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook'],
  },
  {
    id: 'eq_langmuir_adsorption',
    group: 'PHYSICAL_CHEMISTRY',
    subtopic: 'Surface Interaction & Adsorption',
    name: 'Langmuir Monolayer Adsorption Isotherm',
    latex: '\\theta = \\frac{K_{\\text{ads}} p}{1 + K_{\\text{ads}} p}',
    formattedExpression: 'θ = (K_ads · p) / (1 + K_ads · p)',
    description:
      'Predicts equilibrium fractional surface coverage θ as a function of adsorbate partial pressure p (or concentration c) on an ideal uniform surface.',
    variables: [
      { symbol: 'θ', name: 'Fractional surface coverage', unit: 'dimensionless (0 to 1)', description: 'Occupied sites divided by total equivalent sites' },
      { symbol: 'K_ads', name: 'Adsorption equilibrium constant', unit: 'Pa⁻¹ (or L·mol⁻¹)', description: 'Ratio of adsorption to desorption rate constants at temperature T' },
      { symbol: 'p', name: 'Adsorbate partial pressure', unit: 'Pa', description: 'Equilibrium gas pressure above surface (replace with c for solution)' },
    ],
    siUnitsSummary: 'dimensionless',
    applicableConditions: 'Isothermal monolayer adsorption on energetically equivalent, non-interacting surface sites.',
    assumptions: [
      'Maximum coverage is strictly a single monolayer (θ ≤ 1); multilayer adsorption requires BET model.',
      'All binding sites have identical Δ_ads H° independent of coverage θ.',
      'No lateral adsorbate–adsorbate attractive or repulsive interactions.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'θ', range: '0 ≤ θ < 1', note: 'Sub-monolayer to monolayer saturation' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'p/p_sat', range: 'Multilayer condensation (p/p_sat > 0.35)', note: 'Requires BET isotherm or capillary condensation models' },
    ],
    constantIds: ['const_r', 'const_t0_std'],
    referenceIds: ['ref_iupac_goldbook'],
  },

  // === CHEMICAL CHEMISTRY GROUP ===
  {
    id: 'eq_reaction_rate_law',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Chemical Kinetics & Catalysis',
    name: 'Reaction Rate & Empirical Rate Law',
    latex: 'v = -\\frac{1}{\\nu_A}\\frac{d[A]}{dt} = k(T)\\,[A]^m[B]^n',
    formattedExpression: 'v = −(1/ν_A)·d[A]/dt = k(T)·[A]^m·[B]^n',
    description:
      'Defines the extent-normalized rate of chemical conversion v and relates it empirically to reactant concentrations raised to experimentally determined reaction orders m, n.',
    variables: [
      { symbol: 'v', name: 'Rate of reaction', unit: 'mol·L⁻¹·s⁻¹', description: 'Always non-negative for forward conversion' },
      { symbol: 'ν_A', name: 'Stoichiometric coefficient', unit: 'dimensionless', description: 'Positive integer magnitude for reactant A' },
      { symbol: 'k(T)', name: 'Rate constant', unit: '(mol·L⁻¹)^(1−m−n)·s⁻¹', description: 'Temperature- and catalyst-dependent rate coefficient' },
      { symbol: 'm, n', name: 'Partial reaction orders', unit: 'dimensionless', description: 'Determined from mechanism/experiment, NOT necessarily equal to stoichiometric coefficients' },
    ],
    siUnitsSummary: 'mol·m⁻³·s⁻¹ (or mol·L⁻¹·s⁻¹ in solution chemistry)',
    applicableConditions: 'Constant-volume homogeneous batch reaction at uniform temperature and mixing.',
    assumptions: [
      'Constant reaction volume V (otherwise rate must use dn/dt / V).',
      'Forward rate dominates (far from equilibrium; otherwise v_net = v_f − v_r).',
      'Orders m, n cannot be inferred from overall stoichiometry unless step is elementary.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: '[A], [B]', range: '0 – 10 mol·L⁻¹', note: 'Dilute-to-moderate solution or ideal gas regimes' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'orders', range: 'Complex chain/enzymatic saturation (Michaelis–Menten)', note: 'Simple power law breaks down when intermediate saturation occurs' },
    ],
    constantIds: ['const_r', 'const_t0_std'],
    referenceIds: ['ref_iupac_goldbook'],
  },
  {
    id: 'eq_arrhenius',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Chemical Kinetics & Catalysis',
    name: 'Arrhenius Equation (Temperature & Catalysis Dependence)',
    latex: 'k(T) = A \\exp\\!\\left(-\\frac{E_a}{R T}\\right)',
    formattedExpression: 'k(T) = A · exp(−E_a / (R·T))',
    description:
      'Relates the reaction rate constant k(T) to absolute temperature T and activation energy E_a; catalysts increase k(T) by opening an alternative pathway with lower E_a without altering Δ_r H° or K_eq.',
    variables: [
      { symbol: 'k(T)', name: 'Rate constant', unit: 's⁻¹ (1st order) or L·mol⁻¹·s⁻¹ (2nd order)', description: 'Temperature-dependent kinetic coefficient' },
      { symbol: 'A', name: 'Pre-exponential factor', unit: 'Same as k(T)', description: 'Collision frequency / steric factor' },
      { symbol: 'E_a', name: 'Activation energy', unit: 'J·mol⁻¹', description: 'Minimum kinetic/potential barrier along reaction coordinate' },
      { symbol: 'R', name: 'Molar gas constant', unit: 'J·mol⁻¹·K⁻¹', description: '8.314462618 J·mol⁻¹·K⁻¹' },
      { symbol: 'T', name: 'Absolute temperature', unit: 'K', description: 'Kelvin temperature' },
    ],
    siUnitsSummary: 'k units match A; E_a/(RT) dimensionless',
    applicableConditions: 'Single rate-limiting barrier over a moderate temperature interval where A and E_a are approximately constant.',
    assumptions: [
      'E_a and A are temperature-independent over the fitted T range.',
      'Thermal Boltzmann energy distribution holds (no quantum tunneling dominance).',
      'Catalyst lowers E_a via a new mechanism while leaving Δ_r G° and Δ_r H° unchanged.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'T', range: '250 K – 1000 K', note: 'Narrower intervals preserve constant E_a approximation' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'T', range: 'Enzyme denaturation temperatures (> 330 K for typical mesophiles)', note: 'Catalyst deactivation causes k(T) to drop rather than rise exponentially' },
    ],
    constantIds: ['const_r', 'const_t0_std'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_equilibrium_constant',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Dynamic Equilibrium',
    name: 'Thermodynamic & Concentration Equilibrium Constant',
    latex: 'K_c = \\frac{[\\text{C}]^c[\\text{D}]^d}{[\\text{A}]^a[\\text{B}]^b}, \\quad \\Delta_r G^\\circ = -R T \\ln K^\\circ',
    formattedExpression: 'K_c = ([C]^c·[D]^d) / ([A]^a·[B]^b) ; Δ_r G° = −R·T·ln(K°)',
    description:
      'Defines the equilibrium composition ratio at constant temperature when forward and reverse reaction rates are equal (v_f = v_r) and links K° to standard Gibbs free energy Δ_r G°.',
    variables: [
      { symbol: 'K_c / K°', name: 'Equilibrium constant', unit: 'dimensionless (K°) or (mol·L⁻¹)^Δν (K_c)', description: 'Constant at fixed T; independent of initial concentrations' },
      { symbol: 'Δ_r G°', name: 'Standard Gibbs energy of reaction', unit: 'J·mol⁻¹', description: 'Negative Δ_r G° implies K° > 1' },
      { symbol: 'R', name: 'Molar gas constant', unit: 'J·mol⁻¹·K⁻¹', description: '8.314462618 J·mol⁻¹·K⁻¹' },
      { symbol: 'T', name: 'Absolute temperature', unit: 'K', description: 'Equilibrium temperature' },
    ],
    siUnitsSummary: 'K° dimensionless; Δ_r G° [J·mol⁻¹]',
    applicableConditions: 'Closed isothermal system at dynamic chemical equilibrium; pure solids/liquids take unit activity and are omitted from K_c.',
    assumptions: [
      'Concentrations approximate activities only in dilute ideal solutions (ionic strength → 0).',
      'System has reached dynamic equilibrium (v_f = v_r ≠ 0).',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'c', range: '0 – 0.1 mol·L⁻¹', note: 'Activity coefficients γ ≈ 1 in dilute non-electrolytes; electrolytes deviate faster' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'I', range: 'High ionic strength (> 0.5 mol·L⁻¹)', note: 'Debye–Hückel / Pitzer activity corrections required' },
    ],
    constantIds: ['const_r', 'const_t0_std', 'const_p0_std'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_acid_base_ka_ph',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Acid–Base & Proton Transfer',
    name: 'Acid Dissociation Constant & pH / pKa Relationship',
    latex: 'K_a = \\frac{[\\text{H}_3\\text{O}^+][\\text{A}^-]}{[\\text{HA}]}, \\quad \\text{pH} = \\text{p}K_a + \\log_{10}\\!\\left(\\frac{[\\text{A}^-]}{[\\text{HA}]}\\right)',
    formattedExpression: 'K_a = [H₃O⁺][A⁻] / [HA] ; pH = pK_a + log₁₀([A⁻]/[HA])',
    description:
      'Describes Brønsted–Lowry weak acid ionization equilibrium in water and the Henderson–Hasselbalch relation linking buffer pH to conjugate base/acid ratio.',
    variables: [
      { symbol: 'K_a, pK_a', name: 'Acid dissociation constant & −log₁₀(K_a)', unit: 'dimensionless', description: 'Acetic acid: pK_a = 4.76 (K_a = 1.75×10⁻⁵) at 298.15 K' },
      { symbol: '[H₃O⁺], [A⁻], [HA]', name: 'Equilibrium molarities', unit: 'mol·L⁻¹', description: 'Hydronium, conjugate base, and undissociated acid' },
      { symbol: 'pH', name: 'Acidity index', unit: 'dimensionless', description: '−log₁₀(a_{H₃O⁺}) ≈ −log₁₀([H₃O⁺])' },
    ],
    siUnitsSummary: 'dimensionless (activity basis)',
    applicableConditions: 'Dilute aqueous Brønsted–Lowry monoprotic acid solutions at 298.15 K; water autoionization K_w becomes significant below 10⁻⁶ M.',
    assumptions: [
      'Pure liquid water activity a(H₂O) ≈ 1.',
      'Henderson–Hasselbalch neglects water autoionization and requires |pH − 7| and [HA] ≫ [H₃O⁺] or explicit charge-balance solution.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'C_0', range: '10⁻⁴ – 0.5 mol·L⁻¹', note: 'Charge-balance quadratic/cubic solver needed outside buffer window' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'C_0', range: 'C_0 < 10⁻⁶ mol·L⁻¹ or > 2 mol·L⁻¹', note: 'Water autoionization (K_w) or concentrated ion-activity shifts dominate' },
    ],
    constantIds: ['const_kw_298', 'const_t0_std'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_solubility_product',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Precipitation & Dissolution',
    name: 'Solubility Product Constant (K_sp) & Reaction Quotient (Q_sp)',
    latex: 'K_{sp} = [\\text{M}^{z+}]^{\\nu_+}[\\text{X}^{y-}]^{\\nu_-}, \\quad \\text{Precipitation if } Q_{sp} > K_{sp}',
    formattedExpression: 'K_sp = [M^(z+)]^ν+ · [X^(y−)]^ν− ; precipitates when Q_sp > K_sp',
    description:
      'Governs heterogeneous dissolution–precipitation equilibrium between a sparingly soluble ionic solid and its hydrated ions; precipitation occurs when ion product Q_sp exceeds K_sp.',
    variables: [
      { symbol: 'K_sp', name: 'Solubility product', unit: 'dimensionless (activity) or (mol·L⁻¹)^(ν+ + ν−)', description: 'AgCl at 298.15 K: K_sp = 1.77×10⁻¹⁰' },
      { symbol: 'Q_sp', name: 'Instantaneous ion activity product', unit: 'same as K_sp', description: 'Compared against K_sp to determine saturation direction' },
    ],
    siUnitsSummary: 'Activity-based dimensionless',
    applicableConditions: 'Sparingly soluble ionic solid in saturated aqueous contact at fixed temperature T.',
    assumptions: [
      'Solid phase has unit thermodynamic activity a(solid) = 1.',
      'Neglects ion-pair complexation (e.g. AgCl₂⁻ in high Cl⁻ excess) and supersaturation nucleation kinetics.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'K_sp', range: '10⁻⁵⁰ – 10⁻³', note: 'Highly soluble salts (e.g. NaCl, ~6.1 M saturation) cannot use ideal dilute K_sp without activity coefficients' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'soluble_salts', range: 'NaCl > 1 M aqueous saturation', note: 'Strong inter-ionic activities and ion pairing break ideal concentration K_sp' },
    ],
    constantIds: ['const_t0_std'],
    referenceIds: ['ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_nernst_electrochemical',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Oxidation–Reduction & Electrochemistry',
    name: 'Standard Cell Potential & Nernst Equation',
    latex: '\\Delta E^\\circ = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}, \\quad E_{\\text{cell}} = \\Delta E^\\circ - \\frac{R T}{n F}\\ln Q',
    formattedExpression: 'ΔE° = E°_cathode − E°_anode ; E_cell = ΔE° − (R·T / (n·F)) · ln Q',
    description:
      'Predicts spontaneous electron-transfer direction and cell electromotive force E_cell from standard reduction potentials, moles of electrons transferred n, and reaction quotient Q.',
    variables: [
      { symbol: 'ΔE°, E_cell', name: 'Cell potential (EMF)', unit: 'V', description: 'For Fe + Cu²⁺ → Fe²⁺ + Cu: ΔE° = +0.34 − (−0.44) = +0.78 V' },
      { symbol: 'n', name: 'Moles of electrons transferred', unit: 'mol e⁻ / mol rxn', description: 'Positive integer (n = 2 for Fe + Cu²⁺)' },
      { symbol: 'F', name: 'Faraday constant', unit: 'C·mol⁻¹', description: '96485.3321 C·mol⁻¹' },
      { symbol: 'Q', name: 'Reaction quotient', unit: 'dimensionless', description: 'Ratio of product to reactant activities' },
    ],
    siUnitsSummary: 'V = J·C⁻¹ = (J·mol⁻¹·K⁻¹ · K) / (mol · C·mol⁻¹)',
    applicableConditions: 'Reversible electrochemical half-cells near zero current draw (open-circuit EMF); zero concentration overpotential.',
    assumptions: [
      'Neglects ohmic drop (IR), activation overpotential, and diffusion polarization.',
      'Uses concentrations in Q only as dilute-limit approximation for activities.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'n', range: '1 – 12', note: 'Balanced stoichiometric electron transfer' },
      { parameterSymbol: 'T', range: '273 K – 373 K (aqueous)', note: 'Aqueous solvent stability window' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'I_current', range: 'High current density / passivation layer', note: 'Surface oxide passivation or kinetic overpotential alters apparent reactivity' },
    ],
    constantIds: ['const_r', 'const_faraday', 'const_t0_std'],
    referenceIds: ['ref_codata_2022', 'ref_iupac_goldbook', 'ref_nist_webbook'],
  },
  {
    id: 'eq_reaction_enthalpy',
    group: 'CHEMICAL_CHEMISTRY',
    subtopic: 'Thermochemistry & Catalysis Distinction',
    name: "Standard Enthalpy of Reaction (Hess's Law)",
    latex: '\\Delta_r H^\\circ = \\sum_{\\text{prod}} \\nu_i \\Delta_f H^\\circ_i - \\sum_{\\text{react}} \\nu_j \\Delta_f H^\\circ_j',
    formattedExpression: 'Δ_r H° = Σ ν_prod · Δ_f H°(products) − Σ ν_react · Δ_f H°(reactants)',
    description:
      'Computes the state-function enthalpy change of reaction Δ_r H° from standard enthalpies of formation; Δ_r H° depends only on initial and final states and is strictly unaffected by a catalyst.',
    variables: [
      { symbol: 'Δ_r H°', name: 'Standard enthalpy of reaction', unit: 'kJ·mol⁻¹ (or J·mol⁻¹)', description: 'Negative for exothermic, positive for endothermic' },
      { symbol: 'Δ_f H°_i', name: 'Standard enthalpy of formation', unit: 'kJ·mol⁻¹', description: 'Zero for reference-state elements at p° = 1 bar' },
      { symbol: 'ν_i', name: 'Stoichiometric coefficient', unit: 'dimensionless', description: 'Positive balanced equation coefficients' },
    ],
    siUnitsSummary: 'J·mol⁻¹ (tabulated kJ·mol⁻¹)',
    applicableConditions: 'Constant standard pressure p° = 1 bar and stated temperature (typically 298.15 K) with matching phase labels.',
    assumptions: [
      'Requires exact phase matching (s, l, g, aq) for every species.',
      'Temperature shifts require Kirchhoff heat-capacity integration ∫ΔC_p dT.',
    ],
    supportedParameterRanges: [
      { parameterSymbol: 'T', range: '298.15 K standard tables', note: 'Must apply Kirchhoff integral for T ≠ 298.15 K' },
    ],
    unsupportedParameterRanges: [
      { parameterSymbol: 'kinetic_barrier', range: 'Equating Δ_r H° with activation energy E_a', note: 'Thermodynamic Δ_r H° does not determine reaction rate or E_a' },
    ],
    constantIds: ['const_t0_std', 'const_p0_std'],
    referenceIds: ['ref_nist_webbook', 'ref_iupac_goldbook'],
  },
];

export const SCIENTIFIC_EQUATIONS_BY_ID: ReadonlyMap<string, ScientificEquation> = new Map(
  SCIENTIFIC_EQUATIONS_REGISTRY.map((eq) => [eq.id, eq])
);
