import { RADIATION_PARTICLES } from '../../radiation/data/radiationData';
import type {
  BilingualText,
  ColorChargeId,
  CuratedReactionSpec,
  GluonOctetState,
  HadronSpec,
  QcdLagrangianTerm,
  QuarkData,
  QuarkFlavorId,
  QuarkInteractionScenario,
  QuarkReferenceItem,
  R04ParticleHierarchyItem,
  ReactionParticipant,
  ScientificEquationItem,
} from '../types';

export const QP_DATA_VERSION = 'QP-DATA-v1.0.0 (PDG 2024 / CODATA 2022)';

// PDG 2024 strong coupling reference at Z-boson pole
export const ALPHA_S_MZ = 0.1180;
export const MZ_MASS_GEV = 91.1876;
export const LAMBDA_QCD_APPROX_GEV = 0.21; // ~210 MeV educational MS-bar scale

export const QUARK_SCIENTIFIC_REFERENCES: QuarkReferenceItem[] = [
  {
    id: 'ref_pdg_2024',
    code: 'PDG 2024',
    title: 'Review of Particle Physics (Phys. Rev. D 110, 030001)',
    organization: 'Particle Data Group (LBNL / CERN)',
    year: 2024,
    identifier: 'DOI: 10.1103/PhysRevD.110.030001',
    url: 'https://pdg.lbl.gov/',
    scope: {
      vi: 'Khối lượng quark hiện hành (MS-bar / pole), hằng số ghép mạnh α_s(M_Z) = 0.1180 ± 0.0009, phổ hadron p, n, π, K, Δ, Λ và số lượng tử.',
      en: 'Current quark masses (MS-bar / pole), strong coupling α_s(M_Z) = 0.1180 ± 0.0009, hadron masses (p, n, π, K, Δ, Λ), and quantum numbers.',
    },
  },
  {
    id: 'ref_pdg_qcd',
    code: 'PDG QCD Review',
    title: 'Quantum Chromodynamics (PDG Review Section 9)',
    organization: 'Particle Data Group',
    year: 2024,
    identifier: 'PDG-QCD-2024',
    url: 'https://pdg.lbl.gov/2024/reviews/rpp2024-rev-qcd.pdf',
    scope: {
      vi: 'Lagrangian QCD, nhóm đối xứng màu SU(3)_c, tự do tiệm cận (asymptotic freedom), hàm beta và giam cầm quark.',
      en: 'QCD Lagrangian, SU(3)_c gauge symmetry, asymptotic freedom, running coupling beta function, and confinement.',
    },
  },
  {
    id: 'ref_griffiths',
    code: 'Griffiths (2nd Ed.)',
    title: 'Introduction to Elementary Particles (2nd Edition)',
    organization: 'David Griffiths · Wiley-VCH',
    year: 2008,
    identifier: 'ISBN 978-3-527-40601-2',
    url: 'https://www.wiley.com/',
    scope: {
      vi: 'Mô hình quark cấu thành (constituent quarks), trạng thái đơn sắc màu SU(3), bát trọng gluon, định luật bảo toàn và đỉnh tương tác.',
      en: 'Constituent quark model, SU(3) color-singlet states, gluon octet, conservation laws, and fundamental interaction vertices.',
    },
  },
  {
    id: 'ref_codata_2022',
    code: 'CODATA 2022',
    title: 'CODATA Recommended Values of the Fundamental Physical Constants',
    organization: 'CODATA / NIST',
    year: 2022,
    identifier: 'NIST SP 961',
    url: 'https://physics.nist.gov/cuu/Constants/',
    scope: {
      vi: 'Khối lượng nghỉ proton (938.272 MeV/c²), neutron (939.565 MeV/c²), electron (0.511 MeV/c²) và chuẩn quy đổi MeV–kg–Joule.',
      en: 'Proton (938.272 MeV/c²), neutron (939.565 MeV/c²), electron (0.511 MeV/c²) rest energies and MeV–kg–Joule constants.',
    },
  },
  {
    id: 'ref_halzen_martin',
    code: 'Halzen & Martin',
    title: 'Quarks and Leptons: An Introductory Course in Modern Particle Physics',
    organization: 'F. Halzen & A. D. Martin · John Wiley & Sons',
    year: 1984,
    identifier: 'ISBN 978-0-471-88741-6',
    url: 'https://www.wiley.com/',
    scope: {
      vi: 'Cấu trúc parton, giam cầm dây thông lượng (string breaking), hadron hóa thành chùm tia (jets) và chuyển đổi vị yếu.',
      en: 'Parton model, flux-tube string breaking, jet hadronization concepts, and weak flavor-changing transitions.',
    },
  },
];

export const COLOR_CHARGE_META: Record<
  ColorChargeId,
  {
    id: ColorChargeId;
    shortLabel: string;
    name: BilingualText;
    hex: string;
    isAnti: boolean;
    rgbVector: [number, number, number];
  }
> = {
  r: {
    id: 'r',
    shortLabel: 'r',
    name: { vi: 'Đỏ (Red)', en: 'Red (r)' },
    hex: '#EF4444',
    isAnti: false,
    rgbVector: [1, 0, 0],
  },
  g: {
    id: 'g',
    shortLabel: 'g',
    name: { vi: 'Lục (Green)', en: 'Green (g)' },
    hex: '#10B981',
    isAnti: false,
    rgbVector: [0, 1, 0],
  },
  b: {
    id: 'b',
    shortLabel: 'b',
    name: { vi: 'Lam (Blue)', en: 'Blue (b)' },
    hex: '#3B82F6',
    isAnti: false,
    rgbVector: [0, 0, 1],
  },
  anti_r: {
    id: 'anti_r',
    shortLabel: 'r̄',
    name: { vi: 'Phản đỏ (Antired)', en: 'Antired (r̄)' },
    hex: '#06B6D4',
    isAnti: true,
    rgbVector: [-1, 0, 0],
  },
  anti_g: {
    id: 'anti_g',
    shortLabel: 'ḡ',
    name: { vi: 'Phản lục (Antigreen)', en: 'Antigreen (ḡ)' },
    hex: '#EC4899',
    isAnti: true,
    rgbVector: [0, -1, 0],
  },
  anti_b: {
    id: 'anti_b',
    shortLabel: 'b̄',
    name: { vi: 'Phản lam (Antiblue)', en: 'Antiblue (b̄)' },
    hex: '#EAB308',
    isAnti: true,
    rgbVector: [0, 0, -1],
  },
};

export const QUARKS_DATABASE: QuarkData[] = [
  {
    id: 'u',
    name: { vi: 'Quark Lên (Up)', en: 'Up Quark' },
    symbol: 'u',
    antiparticleName: { vi: 'Phản quark Lên (Anti-up)', en: 'Anti-up Quark' },
    antiparticleSymbol: 'ū',
    generation: 1,
    electricChargeThirds: 2,
    currentMassMeV: 2.16,
    currentMassRangeLabel: '2.16 (+0.49 / −0.26) MeV',
    massSchemeNote: {
      vi: 'Khối lượng hiện hành MS-bar tại thang μ = 2 GeV (PDG 2024).',
      en: 'Current quark mass in MS-bar scheme at μ = 2 GeV (PDG 2024).',
    },
    constituentMassMeV: 330,
    constituentMassNote: {
      vi: 'Khối lượng hiệu dụng (~330 MeV) khi bao bọc bởi đám mây gluon và cặp quark biển bên trong hadron nhẹ.',
      en: 'Effective constituent mass (~330 MeV) dressed by gluon fields and sea q-qbar clouds inside light hadrons.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: 0.5,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: -0.5,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    pointLikeLimitNote: {
      vi: 'Không phải quả cầu cổ điển có bán kính xác định; tán xạ sâu phi đàn hồi cho thấy bản chất điểm xuống tới < 10⁻¹⁹ m.',
      en: 'Not a classical sphere with a fixed radius; deep inelastic scattering indicates point-like behavior down to < 10⁻¹⁹ m.',
    },
    accentHex: '#38BDF8',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'd',
    name: { vi: 'Quark Xuống (Down)', en: 'Down Quark' },
    symbol: 'd',
    antiparticleName: { vi: 'Phản quark Xuống (Anti-down)', en: 'Anti-down Quark' },
    antiparticleSymbol: 'd̄',
    generation: 1,
    electricChargeThirds: -1,
    currentMassMeV: 4.67,
    currentMassRangeLabel: '4.67 (+0.48 / −0.17) MeV',
    massSchemeNote: {
      vi: 'Khối lượng hiện hành MS-bar tại thang μ = 2 GeV (PDG 2024).',
      en: 'Current quark mass in MS-bar scheme at μ = 2 GeV (PDG 2024).',
    },
    constituentMassMeV: 330,
    constituentMassNote: {
      vi: 'Khối lượng hiệu dụng (~330–336 MeV) bên trong nucleon; chênh lệch nhỏ m_d > m_u góp phần làm neutron nặng hơn proton.',
      en: 'Effective constituent mass (~330–336 MeV) inside nucleons; m_d > m_u helps make the neutron slightly heavier than the proton.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: -0.5,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: 0.5,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    pointLikeLimitNote: {
      vi: 'Kích thước điểm trong Mô hình Chuẩn; tồn tại ở trạng thái giam cầm bên trong hadron.',
      en: 'Point-like fermion in the Standard Model; exists in confined hadronic states.',
    },
    accentHex: '#F59E0B',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'c',
    name: { vi: 'Quark Duyên (Charm)', en: 'Charm Quark' },
    symbol: 'c',
    antiparticleName: { vi: 'Phản quark Duyên (Anti-charm)', en: 'Anti-charm Quark' },
    antiparticleSymbol: 'c̄',
    generation: 2,
    electricChargeThirds: 2,
    currentMassMeV: 1270,
    currentMassRangeLabel: '1.27 ± 0.02 GeV',
    massSchemeNote: {
      vi: 'Khối lượng MS-bar đánh giá tại chính thang μ = m_c (PDG 2024).',
      en: 'Running MS-bar mass evaluated at μ = m_c (PDG 2024).',
    },
    constituentMassMeV: 1550,
    constituentMassNote: {
      vi: 'Quark nặng: khối lượng phần lớn đến từ cơ chế Higgs (~1.27 GeV), cộng thêm ~0.3 GeV đóng góp năng lượng liên kết trong meson D/J/ψ.',
      en: 'Heavy quark: most mass originates from Higgs coupling (~1.27 GeV), with ~0.3 GeV effective dressing in charmonium/D mesons.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: 0,
      strangeness: 0,
      charm: 1,
      bottomness: 0,
      topness: 0,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: 0,
      strangeness: 0,
      charm: -1,
      bottomness: 0,
      topness: 0,
    },
    pointLikeLimitNote: {
      vi: 'Hạt cơ bản spin-1/2 điểm; tạo nên trạng thái charmonium (J/ψ) và hadron duyên.',
      en: 'Point-like spin-1/2 fermion; forms charmonium (J/ψ) and charmed hadrons.',
    },
    accentHex: '#22D3EE',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 's',
    name: { vi: 'Quark Lạ (Strange)', en: 'Strange Quark' },
    symbol: 's',
    antiparticleName: { vi: 'Phản quark Lạ (Anti-strange)', en: 'Anti-strange Quark' },
    antiparticleSymbol: 's̄',
    generation: 2,
    electricChargeThirds: -1,
    currentMassMeV: 93.4,
    currentMassRangeLabel: '93.4 (+8.6 / −3.4) MeV',
    massSchemeNote: {
      vi: 'Khối lượng hiện hành MS-bar tại μ = 2 GeV (PDG 2024).',
      en: 'Current MS-bar mass at μ = 2 GeV (PDG 2024).',
    },
    constituentMassMeV: 486,
    constituentMassNote: {
      vi: 'Khối lượng cấu thành (~486–500 MeV) phản ánh chênh lệch khối lượng đặc trưng giữa hyperon Λ/Σ và nucleon.',
      en: 'Effective constituent mass (~486–500 MeV), accounting for the mass gap between strange hyperons (Λ, Σ) and nucleons.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: 0,
      strangeness: -1,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: 0,
      strangeness: 1,
      charm: 0,
      bottomness: 0,
      topness: 0,
    },
    pointLikeLimitNote: {
      vi: 'Không có bán kính hình học cố định; mang số lượng tử lạ S = −1 (quy ước lịch sử).',
      en: 'No fixed classical radius; carries strangeness S = −1 by historical convention.',
    },
    accentHex: '#A855F7',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 't',
    name: { vi: 'Quark Đỉnh (Top)', en: 'Top Quark' },
    symbol: 't',
    antiparticleName: { vi: 'Phản quark Đỉnh (Anti-top)', en: 'Anti-top Quark' },
    antiparticleSymbol: 't̄',
    generation: 3,
    electricChargeThirds: 2,
    currentMassMeV: 172690,
    currentMassRangeLabel: '172.69 ± 0.30 GeV',
    massSchemeNote: {
      vi: 'Khối lượng đo trực tiếp (pole-related direct measurement, PDG 2024).',
      en: 'Direct top mass measurement (PDG 2024).',
    },
    constituentMassMeV: null,
    constituentMassNote: {
      vi: 'Không tạo trạng thái hadron liên kết vì phân rã yếu (t → W⁺b trong ~5×10⁻²⁵ s) nhanh hơn thời gian hadron hóa QCD (~10⁻²⁴ s).',
      en: 'Does not form bound hadrons because weak decay (t → W⁺b in ~5×10⁻²⁵ s) occurs faster than the QCD hadronization timescale.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: 0,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: 1,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: 0,
      strangeness: 0,
      charm: 0,
      bottomness: 0,
      topness: -1,
    },
    pointLikeLimitNote: {
      vi: 'Hạt cơ bản nặng nhất trong Mô hình Chuẩn (~184 lần khối lượng proton).',
      en: 'Heaviest known elementary particle in the Standard Model (~184× proton mass).',
    },
    accentHex: '#FB7185',
    referenceIds: ['ref_pdg_2024'],
    status: 'REFERENCE',
  },
  {
    id: 'b',
    name: { vi: 'Quark Đáy (Bottom)', en: 'Bottom Quark' },
    symbol: 'b',
    antiparticleName: { vi: 'Phản quark Đáy (Anti-bottom)', en: 'Anti-bottom Quark' },
    antiparticleSymbol: 'b̄',
    generation: 3,
    electricChargeThirds: -1,
    currentMassMeV: 4180,
    currentMassRangeLabel: '4.18 (+0.03 / −0.02) GeV',
    massSchemeNote: {
      vi: 'Khối lượng MS-bar đánh giá tại μ = m_b (PDG 2024).',
      en: 'Running MS-bar mass evaluated at μ = m_b (PDG 2024).',
    },
    constituentMassMeV: 4750,
    constituentMassNote: {
      vi: 'Khối lượng hadron B/Υ bị chi phối chủ yếu bởi khối lượng quark b hiện hành (~4.18 GeV) cộng năng lượng trường QCD nhẹ.',
      en: 'Meson/baryon masses (B, Υ) are dominated by the heavy b quark mass (~4.18 GeV) plus a smaller QCD binding contribution.',
    },
    quantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: 1,
      isospinI3: 0,
      strangeness: 0,
      charm: 0,
      bottomness: -1,
      topness: 0,
    },
    antiparticleQuantumNumbers: {
      spin: '1/2',
      baryonNumberThirds: -1,
      isospinI3: 0,
      strangeness: 0,
      charm: 0,
      bottomness: 1,
      topness: 0,
    },
    pointLikeLimitNote: {
      vi: 'Hạt cơ bản điểm; dấu ấn quan trọng trong phân rã meson B và vi phạm CP.',
      en: 'Point-like fermion; central to B-meson decays and CP-violation studies.',
    },
    accentHex: '#34D399',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
];

export const QUARK_BY_ID: Record<QuarkFlavorId, QuarkData> = Object.fromEntries(
  QUARKS_DATABASE.map((q) => [q.id, q])
) as Record<QuarkFlavorId, QuarkData>;

export const CURATED_HADRONS: HadronSpec[] = [
  {
    id: 'proton',
    name: { vi: 'Proton', en: 'Proton' },
    symbol: 'p',
    family: 'baryon',
    valenceFormula: 'uud',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 'u', isAnti: false, color: 'g' },
      { flavor: 'd', isAnti: false, color: 'b' },
    ],
    referenceMassMeV: 938.272088,
    massUncertaintyMeV: '± 0.000004 MeV',
    spinParity: '1/2⁺',
    lifetimeNote: {
      vi: 'Bền vững (giới hạn thực nghiệm > 10³⁴ năm); baryon nhẹ nhất.',
      en: 'Stable (experimental lifetime bound > 10³⁴ years); lightest baryon.',
    },
    seaAndGluonNote: {
      vi: '3 quark hóa trị (uud) chỉ chiếm ~1% khối lượng (≈ 9 MeV); ~99% khối lượng 938.3 MeV đến từ động năng quark và năng lượng liên kết trường gluon/quark biển.',
      en: 'The 3 valence quarks (uud) account for only ~1% (~9 MeV) of the 938.3 MeV mass; ~99% arises from QCD gluon field energy and relativistic quark/sea-pair dynamics.',
    },
    r04RelevanceNote: {
      vi: 'Hạt nhân nguyên tử ¹H và cấu tử mang điện dương của hạt alpha (⁴He²⁺) trong R04.',
      en: 'Hydrogen nucleus and positive nucleon constituent of R04 alpha particles (⁴He²⁺) and atomic targets.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_codata_2022', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'neutron',
    name: { vi: 'Neutron', en: 'Neutron' },
    symbol: 'n',
    family: 'baryon',
    valenceFormula: 'udd',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 'd', isAnti: false, color: 'g' },
      { flavor: 'd', isAnti: false, color: 'b' },
    ],
    referenceMassMeV: 939.56542,
    massUncertaintyMeV: '± 0.000005 MeV',
    spinParity: '1/2⁺',
    lifetimeNote: {
      vi: 'Neutron tự do phân rã beta yếu (n → p + e⁻ + ν̄_e) với thời gian sống trung bình 878.4 s; bền trong hạt nhân ổn định.',
      en: 'Free neutron undergoes weak beta decay (n → p + e⁻ + ν̄_e, τ ≈ 878.4 s); stabilized inside bound nuclei.',
    },
    seaAndGluonNote: {
      vi: 'Dù điện tích tổng bằng 0, neutron vẫn có phân bố điện tích và momen từ khác 0 nhờ 3 quark mang điện phân số (u, d, d), gluon và cặp quark biển.',
      en: 'Although net charge is 0, internal fractionally charged quarks (+2/3, −1/3, −1/3), gluons, and sea pairs give the neutron a nonzero magnetic moment and charge distribution.',
    },
    r04RelevanceNote: {
      vi: 'Trực tiếp là hạt tới của kênh Bức xạ Neutron (n⁰) trong R04 — tương tác qua lực hạt nhân mạnh tàn dư (tán xạ đàn hồi & bắt giữ).',
      en: 'Directly serves as the incident projectile in R04 Neutron Radiation — interacting via residual strong nuclear forces.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_codata_2022', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'pion_plus',
    name: { vi: 'Pion dương (π⁺)', en: 'Positive Pion (π⁺)' },
    symbol: 'π⁺',
    family: 'meson',
    valenceFormula: 'ud̄',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 'd', isAnti: true, color: 'anti_r' },
    ],
    referenceMassMeV: 139.57039,
    massUncertaintyMeV: '± 0.00018 MeV',
    spinParity: '0⁻',
    lifetimeNote: {
      vi: 'Phân rã yếu chủ yếu π⁺ → μ⁺ + ν_μ (τ ≈ 2.603×10⁻⁸ s).',
      en: 'Decays weakly predominantly via π⁺ → μ⁺ + ν_μ (τ ≈ 2.603×10⁻⁸ s).',
    },
    seaAndGluonNote: {
      vi: 'Meson nhẹ nhất (giả-Goldstone boson của phá vỡ đối xứng chiral); là chất trung gian chính của lực hạt nhân tầm xa giữa các nucleon.',
      en: 'Lightest meson (pseudo-Goldstone boson of chiral symmetry breaking); primary mediator of the long-range residual nuclear force.',
    },
    r04RelevanceNote: {
      vi: 'Sinh ra phổ biến trong va chạm tia vũ trụ và tương tác hadron năng lượng cao.',
      en: 'Copiously produced in cosmic-ray air showers and high-energy hadron collisions.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'pion_zero',
    name: { vi: 'Pion trung hòa (π⁰)', en: 'Neutral Pion (π⁰)' },
    symbol: 'π⁰',
    family: 'meson',
    valenceFormula: '(uū − dd̄)/√2',
    slots: [
      { flavor: 'u', isAnti: false, color: 'g' },
      { flavor: 'u', isAnti: true, color: 'anti_g' },
    ],
    superpositionNote: {
      vi: 'Trạng thái lượng tử π⁰ là tổ hợp chồng chập đối xứng (uū − dd̄)/√2; khung trực quan hiển thị thành phần đại diện uū.',
      en: 'Quantum state π⁰ is the flavor superposition (uū − dd̄)/√2; the visual slot shows a representative uū pair.',
    },
    referenceMassMeV: 134.9768,
    massUncertaintyMeV: '± 0.0005 MeV',
    spinParity: '0⁻',
    lifetimeNote: {
      vi: 'Phân rã điện từ rất nhanh π⁰ → γ + γ (τ ≈ 8.43×10⁻¹⁷ s), cấp nguồn photon gamma năng lượng cao.',
      en: 'Rapid electromagnetic decay π⁰ → γ + γ (τ ≈ 8.43×10⁻¹⁷ s), producing high-energy gamma pairs.',
    },
    seaAndGluonNote: {
      vi: 'Tổ hợp chồng chập quark–phản quark cùng màu–phản màu, tạo trạng thái đơn sắc màu trung hòa.',
      en: 'Flavor superposition of color–anticolor quark–antiquark pairs forming a color-singlet meson.',
    },
    r04RelevanceNote: {
      vi: 'Nguồn sinh trực tiếp cặp photon gamma năng lượng cao đi vào chuỗi suy giảm điện từ R04.',
      en: 'Direct electromagnetic source of high-energy gamma photons entering R04 photon attenuation cascades.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'pion_minus',
    name: { vi: 'Pion âm (π⁻)', en: 'Negative Pion (π⁻)' },
    symbol: 'π⁻',
    family: 'meson',
    valenceFormula: 'dū',
    slots: [
      { flavor: 'd', isAnti: false, color: 'b' },
      { flavor: 'u', isAnti: true, color: 'anti_b' },
    ],
    referenceMassMeV: 139.57039,
    massUncertaintyMeV: '± 0.00018 MeV',
    spinParity: '0⁻',
    lifetimeNote: {
      vi: 'Phản hạt của π⁺; phân rã π⁻ → μ⁻ + ν̄_μ.',
      en: 'Antiparticle of π⁺; decays weakly via π⁻ → μ⁻ + ν̄_μ.',
    },
    seaAndGluonNote: {
      vi: 'Cặp d và ū liên kết bởi ống thông lượng màu gluon.',
      en: 'Bound d and ū valence pair held together by a gluon color-flux field.',
    },
    r04RelevanceNote: {
      vi: 'Hạt mang điện âm −1e mất năng lượng ion hóa tương tự bức xạ nặng nhẹ hơn proton khi đi qua vật chất.',
      en: 'Charge −1e hadron losing energy via Bethe–Bloch ionization in matter.',
    },
    referenceIds: ['ref_pdg_2024'],
    status: 'REFERENCE',
  },
  {
    id: 'kaon_plus',
    name: { vi: 'Kaon dương (K⁺)', en: 'Positive Kaon (K⁺)' },
    symbol: 'K⁺',
    family: 'meson',
    valenceFormula: 'us̄',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 's', isAnti: true, color: 'anti_r' },
    ],
    referenceMassMeV: 493.677,
    massUncertaintyMeV: '± 0.016 MeV',
    spinParity: '0⁻',
    lifetimeNote: {
      vi: 'Chỉ phân rã qua tương tác yếu đổi vị (s̄ → ū...) nên có thời gian sống khá dài (~1.238×10⁻⁸ s).',
      en: 'Must decay via flavor-changing weak interaction (τ ≈ 1.238×10⁻⁸ s), hence classified as "strange".',
    },
    seaAndGluonNote: {
      vi: 'Chứa phản quark lạ s̄ (S = +1), giải thích vì sao khối lượng lớn hơn pion gần 3.5 lần.',
      en: 'Contains a strange antiquark s̄ (S = +1), accounting for its ~3.5× larger mass than the pion.',
    },
    r04RelevanceNote: {
      vi: 'Minh họa sự bảo toàn số lạ trong tương tác mạnh và vi phạm số lạ trong phân rã yếu.',
      en: 'Illustrates strangeness conservation in strong production vs. strangeness change in weak decay.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'kaon_zero',
    name: { vi: 'Kaon trung hòa (K⁰)', en: 'Neutral Kaon (K⁰)' },
    symbol: 'K⁰',
    family: 'meson',
    valenceFormula: 'ds̄',
    slots: [
      { flavor: 'd', isAnti: false, color: 'g' },
      { flavor: 's', isAnti: true, color: 'anti_g' },
    ],
    referenceMassMeV: 497.611,
    massUncertaintyMeV: '± 0.013 MeV',
    spinParity: '0⁻',
    lifetimeNote: {
      vi: 'Trộn thành hai trạng thái thời gian sống K_S⁰ và K_L⁰ (hệ chuẩn nghiên cứu dao động K⁰–K̄⁰ và vi phạm CP).',
      en: 'Mixes into K_S⁰ and K_L⁰ eigenstates (canonical system for neutral meson oscillation & CP violation).',
    },
    seaAndGluonNote: {
      vi: 'Cặp d s̄ trung hòa điện tích (−1/3 + 1/3 = 0) nhưng mang số lạ S = +1.',
      en: 'Electrically neutral (−1/3 + 1/3 = 0) d s̄ pair carrying strangeness S = +1.',
    },
    r04RelevanceNote: {
      vi: 'Khác biệt giữa điện tích tổng = 0 và các số lượng tử vị khác 0.',
      en: 'Contrasts net zero electric charge with nonzero flavor quantum numbers.',
    },
    referenceIds: ['ref_pdg_2024'],
    status: 'REFERENCE',
  },
  {
    id: 'delta_pp',
    name: { vi: 'Baryon Delta⁺⁺ (Δ⁺⁺)', en: 'Delta++ Baryon (Δ⁺⁺)' },
    symbol: 'Δ⁺⁺',
    family: 'baryon',
    valenceFormula: 'uuu',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 'u', isAnti: false, color: 'g' },
      { flavor: 'u', isAnti: false, color: 'b' },
    ],
    referenceMassMeV: 1232,
    massUncertaintyMeV: '± 2 MeV (Γ ≈ 117 MeV)',
    spinParity: '3/2⁺',
    lifetimeNote: {
      vi: 'Cộng hưởng mạnh (τ ≈ 5.6×10⁻²⁴ s), phân rã Δ⁺⁺ → p + π⁺.',
      en: 'Strong resonance (τ ≈ 5.6×10⁻²⁴ s), decaying rapidly via Δ⁺⁺ → p + π⁺.',
    },
    seaAndGluonNote: {
      vi: 'Chứng cứ lịch sử then chốt cho điện tích màu: 3 quark u giống hệt nhau có spin song song (J=3/2) chỉ thỏa mãn nguyên lý Pauli khi mang 3 trạng thái màu r, g, b phản đối xứng.',
      en: 'Historic proof of color charge: three identical u quarks with aligned spins (J=3/2) satisfy the Pauli exclusion principle only via an antisymmetric r, g, b color-singlet state.',
    },
    r04RelevanceNote: {
      vi: 'Trạng thái kích thích cộng hưởng của nucleon trong tán xạ pion–nucleon và photon–nucleon.',
      en: 'Key nucleon excited resonance in pion–nucleon and photonuclear interactions.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
  {
    id: 'lambda_zero',
    name: { vi: 'Baryon Lambda (Λ⁰)', en: 'Lambda Baryon (Λ⁰)' },
    symbol: 'Λ⁰',
    family: 'baryon',
    valenceFormula: 'uds',
    slots: [
      { flavor: 'u', isAnti: false, color: 'r' },
      { flavor: 'd', isAnti: false, color: 'g' },
      { flavor: 's', isAnti: false, color: 'b' },
    ],
    referenceMassMeV: 1115.683,
    massUncertaintyMeV: '± 0.006 MeV',
    spinParity: '1/2⁺',
    lifetimeNote: {
      vi: 'Hyperon nhẹ nhất; phân rã yếu Λ⁰ → p + π⁻ hoặc n + π⁰ (τ ≈ 2.63×10⁻¹⁰ s).',
      en: 'Lightest strange baryon; decays weakly via Λ⁰ → p + π⁻ or n + π⁰ (τ ≈ 2.63×10⁻¹⁰ s).',
    },
    seaAndGluonNote: {
      vi: 'Gồm đủ 3 vị (u, d, s) với 3 màu (r, g, b); sự thay thế một quark d bằng s làm khối lượng tăng ~176 MeV so với neutron.',
      en: 'Combines three distinct flavors (u, d, s) with three colors (r, g, b); replacing one d with s raises the mass by ~176 MeV above the neutron.',
    },
    r04RelevanceNote: {
      vi: 'Xuất hiện trong siêu hạt nhân (hypernuclei) khi Λ⁰ thay thế một nucleon trong vật chất hạt nhân.',
      en: 'Appears in hypernuclei when a Λ⁰ replaces a nucleon inside nuclear matter.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
    status: 'REFERENCE',
  },
];

export const GLUON_OCTET_STATES: GluonOctetState[] = [
  {
    index: 1,
    label: 'g₁',
    colorCombination: '(rḡ + gr̄) / √2',
    note: { vi: 'Hoán đổi màu đỏ ↔ lục đối xứng.', en: 'Symmetric red ↔ green color exchange.' },
  },
  {
    index: 2,
    label: 'g₂',
    colorCombination: '−i(rḡ − gr̄) / √2',
    note: { vi: 'Hoán đổi màu đỏ ↔ lục phản đối xứng.', en: 'Antisymmetric red ↔ green exchange.' },
  },
  {
    index: 3,
    label: 'g₃',
    colorCombination: '(rr̄ − gḡ) / √2',
    note: { vi: 'Trạng thái trung hòa chéo thuộc nhóm con SU(2).', en: 'Diagonal color-neutral octet generator.' },
  },
  {
    index: 4,
    label: 'g₄',
    colorCombination: '(rb̄ + br̄) / √2',
    note: { vi: 'Hoán đổi màu đỏ ↔ lam đối xứng.', en: 'Symmetric red ↔ blue color exchange.' },
  },
  {
    index: 5,
    label: 'g₅',
    colorCombination: '−i(rb̄ − br̄) / √2',
    note: { vi: 'Hoán đổi màu đỏ ↔ lam phản đối xứng.', en: 'Antisymmetric red ↔ blue exchange.' },
  },
  {
    index: 6,
    label: 'g₆',
    colorCombination: '(gb̄ + bḡ) / √2',
    note: { vi: 'Hoán đổi màu lục ↔ lam đối xứng.', en: 'Symmetric green ↔ blue color exchange.' },
  },
  {
    index: 7,
    label: 'g₇',
    colorCombination: '−i(gb̄ − bḡ) / √2',
    note: { vi: 'Hoán đổi màu lục ↔ lam phản đối xứng.', en: 'Antisymmetric green ↔ blue exchange.' },
  },
  {
    index: 8,
    label: 'g₈',
    colorCombination: '(rr̄ + gḡ − 2bb̄) / √6',
    note: {
      vi: 'Tổ hợp chéo trực giao; trạng thái đơn sắc thứ 9 (rr̄+gḡ+bb̄)/√3 tách rời vì không mang màu SU(3).',
      en: 'Orthogonal diagonal octet state; the 9th symmetric singlet (rr̄+gḡ+bb̄)/√3 carries no net color and is excluded from SU(3)_c gluons.',
    },
  },
];

export const QCD_LAGRANGIAN_TERMS: QcdLagrangianTerm[] = [
  {
    id: 'gluon_field_term',
    latex: '−(1/4) G^a_{μν} G^{a μν}',
    title: {
      vi: 'Số hạng động lực & tự tương tác trường Gluon',
      en: 'Gluon Field Strength Kinetic & Self-Interaction Term',
    },
    meaning: {
      vi: 'Mô tả sự lan truyền của 8 trường chuẩn gluon (a = 1..8) và các đỉnh tự tương tác 3-gluon, 4-gluon phi tuyến đặc trưng cho đối xứng không giao hoán SU(3)_c (khác hoàn toàn photon QED không tự tương tác).',
      en: 'Describes propagation of the 8 gluon fields (a = 1..8) plus nonlinear 3-gluon and 4-gluon self-interaction vertices arising from non-Abelian SU(3)_c symmetry (unlike non-self-interacting QED photons).',
    },
    variables: [
      { symbol: 'G^a_{μν}', meaning: { vi: 'Ten-xơ cường độ trường gluon (∂_μ A^a_ν − ∂_ν A^a_μ + g_s f^{abc} A^b_μ A^c_ν)', en: 'Gluon field-strength tensor with non-Abelian structure constants f^{abc}' } },
      { symbol: 'g_s', meaning: { vi: 'Hằng số ghép mạnh (α_s = g_s² / 4π)', en: 'Strong coupling constant (α_s = g_s² / 4π)' } },
    ],
  },
  {
    id: 'quark_dirac_term',
    latex: '∑_f q̄_f (i γ^μ D_μ − m_f) q_f',
    title: {
      vi: 'Số hạng Quark, Đạo hàm hiệp biến & Khối lượng vị',
      en: 'Quark Kinetic, Covariant Coupling & Current Mass Term',
    },
    meaning: {
      vi: 'Lấy tổng theo 6 vị quark f ∈ {u,d,c,s,t,b}. Đạo hàm hiệp biến D_μ = ∂_μ − i g_s T^a A^a_μ tạo đỉnh ghép cơ bản giữa quark, phản quark và gluon, nơi màu sắc được bảo toàn.',
      en: 'Summed over all 6 quark flavors f ∈ {u,d,c,s,t,b}. The covariant derivative D_μ = ∂_μ − i g_s T^a A^a_μ generates the fundamental quark–gluon coupling vertex while conserving color.',
    },
    variables: [
      { symbol: 'q_f, q̄_f', meaning: { vi: 'Trường spinor Dirac 3-màu của quark vị f', en: '3-color Dirac spinor fields for quark flavor f' } },
      { symbol: 'D_μ', meaning: { vi: 'Đạo hàm hiệp biến chuẩn SU(3)_c chứa ma trận Gell-Mann T^a = λ^a/2', en: 'SU(3)_c gauge-covariant derivative with Gell-Mann generators T^a = λ^a/2' } },
      { symbol: 'm_f', meaning: { vi: 'Khối lượng quark hiện hành (current mass)', en: 'Bare/current quark mass parameter' } },
    ],
  },
];

export const QUARK_INTERACTION_SCENARIOS: QuarkInteractionScenario[] = [
  {
    id: 'proton_qcd',
    title: { vi: 'Cấu trúc động học bên trong Proton (uud)', en: 'Dynamic Internal Structure of Proton (uud)' },
    interactionType: 'strong',
    defaultHadronId: 'proton',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.34],
        title: { vi: '1. Ba quark hóa trị đơn sắc màu', en: '1. Three Color-Singlet Valence Quarks' },
        conceptualSummary: {
          vi: 'Biểu diễn khái niệm 3 quark hóa trị u(r), u(g), d(b) liên kết trong vùng ~0.84 fm — không có vị trí cổ điển cố định.',
          en: 'Conceptual representation of valence quarks u(r), u(g), d(b) confined within ~0.84 fm — with no fixed classical coordinates.',
        },
        mathematicalSummary: {
          vi: 'Q = +2/3 + 2/3 − 1/3 = +1 e · B = 1/3 + 1/3 + 1/3 = +1 · |ψ_color⟩ = (1/√6) ε_{ijk} |q_i q_j q_k⟩.',
          en: 'Q = +2/3 + 2/3 − 1/3 = +1 e · B = 1/3 + 1/3 + 1/3 = +1 · |ψ_color⟩ = (1/√6) ε_{ijk} |q_i q_j q_k⟩.',
        },
        referenceSummary: {
          vi: 'PDG 2024: m_p = 938.272 MeV/c², tổng khối lượng hiện hành (2m_u + m_d) ≈ 9.0 MeV/c² (~1%).',
          en: 'PDG 2024: m_p = 938.272 MeV/c², sum of valence current masses (2m_u + m_d) ≈ 9.0 MeV/c² (~1%).',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.34, 0.68],
        title: { vi: '2. Trao đổi Gluon & Đổi màu liên tục', en: '2. Continuous Gluon Exchange & Color Rotation' },
        conceptualSummary: {
          vi: 'Gluon mang cặp màu–phản màu liên tục truyền giữa các quark, xoay hoán màu r ↔ g ↔ b trong khi tổng màu của proton luôn trung hòa.',
          en: 'Color-octet gluons continuously exchange color–anticolor between valence quarks, rotating r ↔ g ↔ b while preserving total color neutrality.',
        },
        mathematicalSummary: {
          vi: 'Đỉnh g_s q̄_i T^a_{ij} γ^μ q_j A^a_μ: ví dụ u(r) phát gluon rḡ → biến thành u(g) và truyền màu đỏ cho d(b).',
          en: 'Vertex g_s q̄_i T^a_{ij} γ^μ q_j A^a_μ: e.g., u(r) emits an rḡ gluon, shifting to u(g) while transferring r.',
        },
        referenceSummary: {
          vi: '8 trạng thái gluon không khối lượng (SU(3)_c) mang ~40–50% xung lượng của proton ở năng lượng cao.',
          en: '8 massless SU(3)_c gluons carry ~40–50% of proton momentum in deep inelastic scattering.',
        },
      },
      {
        stageIndex: 2,
        progressRange: [0.68, 1.0],
        title: { vi: '3. Biển quark ảo & Nguồn gốc 99% khối lượng', en: '3. Sea Quark–Antiquark Pairs & Origin of 99% Mass' },
        conceptualSummary: {
          vi: 'Gluon tự tương tác và tách tạm thời thành các cặp quark–phản quark ảo (biển uū, dd̄, ss̄), tạo phần lớn khối lượng nghỉ của nucleon qua E = mc².',
          en: 'Self-interacting gluons transiently split into virtual sea q–q̄ pairs; QCD field energy and kinetic confinement generate ~99% of nucleon mass.',
        },
        mathematicalSummary: {
          vi: 'm_p ≈ E_QCD / c² (938.3 MeV) >> ∑ m_current (~9.0 MeV).',
          en: 'm_p ≈ E_QCD / c² (938.3 MeV) >> ∑ m_current (~9.0 MeV).',
        },
        referenceSummary: {
          vi: 'Lattice QCD tái tạo khối lượng proton khớp PDG 2024 trong sai số vài phần trăm từ nguyên lý đầu tiên.',
          en: 'Lattice QCD reproduces the 938.3 MeV proton mass within a few percent from first-principles QCD dynamics.',
        },
      },
    ],
  },
  {
    id: 'meson_pion',
    title: { vi: 'Hệ Quark–Phản Quark trong Meson (π⁺: ud̄)', en: 'Quark–Antiquark System in Mesons (π⁺: ud̄)' },
    interactionType: 'strong',
    defaultHadronId: 'pion_plus',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.5],
        title: { vi: '1. Cặp màu – phản màu đơn sắc (r + r̄)', en: '1. Color–Anticolor Singlet Pair (r + r̄)' },
        conceptualSummary: {
          vi: 'Quark u mang màu r và phản quark d̄ mang phản màu r̄ liên kết chặt bởi ống thông lượng gluon ở giữa.',
          en: 'Valence u quark (color r) and d̄ antiquark (anticolor r̄) bound by a concentrated gluon flux tube.',
        },
        mathematicalSummary: {
          vi: 'Q = +2/3 − (−1/3) = +1 e · B = +1/3 − 1/3 = 0 · |ψ_color⟩ = (r r̄ + g ḡ + b b̄) / √3.',
          en: 'Q = +2/3 − (−1/3) = +1 e · B = +1/3 − 1/3 = 0 · |ψ_color⟩ = (r r̄ + g ḡ + b b̄) / √3.',
        },
        referenceSummary: {
          vi: 'PDG 2024: m(π⁺) = 139.570 MeV/c², spin 0⁻.',
          en: 'PDG 2024: m(π⁺) = 139.570 MeV/c², spin-parity 0⁻.',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.5, 1.0],
        title: { vi: '2. Vai trò cầu nối lực hạt nhân tàn dư', en: '2. Mediator of Residual Nuclear Force' },
        conceptualSummary: {
          vi: 'Trao đổi pion ảo giữa proton và neutron giải thích lực hút hạt nhân tầm ngắn (~1–2 fm) giữ hạt nhân nguyên tử bền vững.',
          en: 'Virtual pion exchange between nucleons produces the effective Yukawa nuclear force binding protons and neutrons in R04 nuclei.',
        },
        mathematicalSummary: {
          vi: 'Tầm tác dụng hiệu dụng λ_π = ħ / (m_π c) ≈ 1.41 fm.',
          en: 'Effective Yukawa range λ_π = ħ / (m_π c) ≈ 1.41 fm.',
        },
        referenceSummary: {
          vi: 'Khối lượng pion nhẹ hơn nhiều so với proton vì vai trò giả-Goldstone boson của đối xứng chiral.',
          en: 'Pion lightness stems from spontaneous chiral symmetry breaking in QCD.',
        },
      },
    ],
  },
  {
    id: 'gluon_exchange',
    title: { vi: 'Tương tác Mạnh qua Trao đổi & Tự tương tác Gluon', en: 'Strong Interaction via Gluon Exchange & Self-Coupling' },
    interactionType: 'strong',
    defaultHadronId: 'proton',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.5],
        title: { vi: '1. Đỉnh Quark–Gluon bảo toàn màu', en: '1. Color-Conserving Quark–Gluon Vertex' },
        conceptualSummary: {
          vi: 'Khác photon trung hòa điện (QED), gluon vừa mang lực vừa mang điện tích màu r ḡ nên trực tiếp đổi nhãn màu của quark tương tác.',
          en: 'Unlike electrically neutral QED photons, gluons carry color charge (e.g. rḡ) and flip the color label of interacting quarks.',
        },
        mathematicalSummary: {
          vi: 'Đỉnh g_s T^a: q(r) → q(g) + g(rḡ); tổng màu bảo toàn ở mọi đỉnh.',
          en: 'Vertex g_s T^a: q(r) → q(g) + g(rḡ); color charge is strictly conserved at each vertex.',
        },
        referenceSummary: {
          vi: 'α_s(M_Z) = 0.1180 (PDG 2024); giảm theo thang năng lượng Q cao (tự do tiệm cận).',
          en: 'α_s(M_Z) = 0.1180 (PDG 2024); decreases logarithmically at high momentum transfer Q (asymptotic freedom).',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.5, 1.0],
        title: { vi: '2. Đỉnh tự tương tác 3-Gluon', en: '2. Non-Abelian 3-Gluon Self-Interaction' },
        conceptualSummary: {
          vi: 'Các gluon hút lẫn nhau, nén đường sức trường màu thành ống thông lượng hẹp (flux tube) thay vì tỏa đều theo định luật 1/r² như điện trường.',
          en: 'Gluons attract one another, squeezing color field lines into a narrow flux tube rather than spreading as 1/r².',
        },
        mathematicalSummary: {
          vi: 'Số hạng g_s f^{abc} (∂_μ A^a_ν) A^{b μ} A^{c ν} trong G^a_{μν}G^{a μν} sinh liên kết 3-gluon và phản che chắn (anti-screening).',
          en: 'The non-Abelian f^{abc} term in G^a_{μν}G^{a μν} drives 3-gluon vertices and QCD anti-screening.',
        },
        referenceSummary: {
          vi: 'Giải Nobel Vật lý 2004 (Gross, Politzer, Wilczek) cho hiện tượng tự do tiệm cận trong QCD.',
          en: '2004 Nobel Prize in Physics (Gross, Politzer, Wilczek) for asymptotic freedom in non-Abelian gauge theory.',
        },
      },
    ],
  },
  {
    id: 'confinement_break',
    title: { vi: 'Giam cầm Quark & Đứt gãy dây thông lượng', en: 'Quark Confinement & Flux-Tube String Breaking' },
    interactionType: 'confinement',
    defaultHadronId: 'pion_plus',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.35],
        title: { vi: '1. Kéo giãn cặp q–q̄ trong vùng giam cầm', en: '1. Separating a Bound q–q̄ Pair' },
        conceptualSummary: {
          vi: 'Khi cố tách rời quark và phản quark, ống thông lượng gluon không yếu đi mà tích tụ năng lượng tuyến tính theo khoảng cách r.',
          en: 'As a quark and antiquark are pulled apart, the gluon flux tube concentrates energy linearly with separation r.',
        },
        mathematicalSummary: {
          vi: 'Thế Cornell (xấp xỉ hiện tượng học): V(r) ≈ −(4/3) α_s ħc / r + σ r, với sức căng dây σ ≈ 0.89 GeV/fm.',
          en: 'Phenomenological Cornell potential: V(r) ≈ −(4/3) α_s ħc / r + σ r, string tension σ ≈ 0.89 GeV/fm.',
        },
        referenceSummary: {
          vi: 'Ở khoảng cách ~1 fm, thế năng tích lũy đạt ~1 GeV — vượt ngưỡng tạo một cặp quark–phản quark mới.',
          en: 'By ~1 fm separation, stored flux-tube energy reaches ~1 GeV — exceeding the threshold to create a new light quark–antiquark pair.',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.35, 0.72],
        title: { vi: '2. Ngưỡng đứt dây & Tạo cặp từ chân không QCD', en: '2. String Breaking & Vacuum Pair Creation' },
        conceptualSummary: {
          vi: 'Ống thông lượng đứt gãy; năng lượng trường chuyển thành một cặp quark–phản quark mới (ví dụ uū hoặc dd̄) nhờ E = mc².',
          en: 'The flux tube snaps; stored field energy converts into a newly created light q′q̄′ pair via mass-energy equivalence.',
        },
        mathematicalSummary: {
          vi: 'V(r_break) ≥ 2 m_π c² / ... ; bảo toàn màu gộp: (r) + (r̄′ r′) + (r̄) → (r r̄′) + (r′ r̄).',
          en: 'Color conservation across break: (r) + vacuum(r̄′ + r′) + (r̄) → (r r̄′) + (r′ r̄).',
        },
        referenceSummary: {
          vi: 'Đây là lý do không bao giờ quan sát thấy quark đơn lẻ tự do trong điều kiện thông thường.',
          en: 'Explains why isolated color-charged quarks are never observed as free particles under ordinary conditions.',
        },
      },
      {
        stageIndex: 2,
        progressRange: [0.72, 1.0],
        title: { vi: '3. Hình thành hai Hadron trung hòa màu', en: '3. Two Observable Color-Neutral Hadrons' },
        conceptualSummary: {
          vi: 'Kết quả thu được là hai meson trung hòa màu hoàn chỉnh thay vì hai quark cô lập.',
          en: 'The final observable state consists of two separate color-neutral mesons rather than free quarks.',
        },
        mathematicalSummary: {
          vi: 'Mỗi hadron sản phẩm đều thỏa mãn điều kiện đơn sắc màu SU(3)_c và điện tích nguyên.',
          en: 'Each outgoing hadron satisfies SU(3)_c color neutrality and integer electric charge.',
        },
        referenceSummary: {
          vi: 'Chuyển pha giải giam cầm thành plasma quark–gluon chỉ xuất hiện ở nhiệt độ/mật độ cực hạn (> 150 MeV).',
          en: 'Deconfinement into Quark–Gluon Plasma occurs only at extreme temperatures/densities (> 150 MeV).',
        },
      },
    ],
  },
  {
    id: 'hadronization_jet',
    title: { vi: 'Hadron hóa & Chùm tia Hadron (Jets)', en: 'Hadronization & Hadronic Jet Formation' },
    interactionType: 'hadronization',
    defaultHadronId: 'pion_plus',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.35],
        title: { vi: '1. Cặp Parton năng lượng cao (q + q̄)', en: '1. High-Energy Parton Pair (q + q̄)' },
        conceptualSummary: {
          vi: 'Ở năng lượng rất cao (Q >> 1 GeV), tương tác ngắn hạn ở chế độ tự do tiệm cận sinh ra cặp quark–phản quark bay ngược hướng nhau.',
          en: 'At high momentum transfer Q >> 1 GeV, short-distance asymptotic freedom produces a back-to-back quark–antiquark parton pair.',
        },
        mathematicalSummary: {
          vi: 'α_s(Q) nhỏ (~0.118 ở M_Z); parton mang màu chưa phải hạt tự do quan sát được.',
          en: 'Small α_s(Q) (~0.118 at M_Z); colored partons are transient degrees of freedom, not detector observables.',
        },
        referenceSummary: {
          vi: 'Quá trình biến đổi sang hadron diễn ra ở thang Q ~ Λ_QCD ≈ 0.2 GeV.',
          en: 'Transition to observable hadrons occurs as virtuality drops toward Λ_QCD ≈ 0.2 GeV.',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.35, 0.7],
        title: { vi: '2. Thác bức xạ Gluon & Chuỗi đứt gãy', en: '2. Parton Shower & Multi-String Fragmentation' },
        conceptualSummary: {
          vi: 'Parton bức xạ thêm gluon (q → q + g), gluon tách thành q′q̄′, tạo thành đám mây các dây thông lượng kéo căng dọc theo hai hướng ban đầu.',
          en: 'Partons radiate collinear gluons (q → q + g) and g → q′q̄′ pairs, forming cascading color strings along the original parton axes.',
        },
        mathematicalSummary: {
          vi: 'Mỗi nhánh q → q + g bảo toàn điện tích, số baryon và màu SU(3)_c.',
          en: 'Every branching q → q + g strictly conserves electric charge, baryon number, and SU(3)_c color.',
        },
        referenceSummary: {
          vi: 'Phân biệt rạch ròi: Parton (q, g ở khoảng cách nhỏ) vs. Hadron (π, K, p ở detector).',
          en: 'Clear distinction: colored partons (short distance) vs. color-neutral observable hadrons.',
        },
      },
      {
        stageIndex: 2,
        progressRange: [0.7, 1.0],
        title: { vi: '3. Hai chùm tia Hadron (Hadronic Jets) quan sát được', en: '3. Two Observable Color-Neutral Hadron Jets' },
        conceptualSummary: {
          vi: 'Tất cả mảnh màu kết tụ thành chùm meson và baryon bay chuẩn trực (π⁺, π⁻, π⁰, K, p), giúp tái dựng năng lượng/hướng của quark ban đầu.',
          en: 'All colored fragments confine into collimated sprays of π, K, and nucleons whose summed momentum reconstructs the parent parton.',
        },
        mathematicalSummary: {
          vi: '∑ p_hadron ≈ p_parton · ∑ Q_hadron = Q_parton (bảo toàn 4-xung lượng & điện tích).',
          en: '∑ p_hadron ≈ p_parton · ∑ Q_hadron = Q_parton (4-momentum & charge conservation).',
        },
        referenceSummary: {
          vi: 'Các photon từ π⁰ → γγ và hạt mang điện trong chùm tia tương tác tiếp theo cơ chế R04.',
          en: 'Photons from π⁰ → γγ and charged hadrons inside jets subsequently deposit energy via R04 mechanisms.',
        },
      },
    ],
  },
  {
    id: 'weak_beta_quark',
    title: { vi: 'Đổi vị yếu trong Phân rã Beta (n → p + e⁻ + ν̄_e)', en: 'Weak Flavor Transition in Beta Decay (n → p + e⁻ + ν̄_e)' },
    interactionType: 'weak',
    defaultHadronId: 'neutron',
    status: 'CONCEPTUAL',
    stages: [
      {
        stageIndex: 0,
        progressRange: [0, 0.35],
        title: { vi: '1. Trạng thái ban đầu: Neutron (u d d)', en: '1. Initial State: Neutron (u d d)' },
        conceptualSummary: {
          vi: 'Neutron gồm 1 quark u và 2 quark d (điện tích tổng 0). Một quark d bước vào quá trình chuyển đổi yếu.',
          en: 'Neutron consists of u, d, d valence quarks (net charge 0). One d quark undergoes weak flavor transition.',
        },
        mathematicalSummary: {
          vi: 'Q_n = +2/3 − 1/3 − 1/3 = 0 · B = +1 · L_e = 0.',
          en: 'Q_n = +2/3 − 1/3 − 1/3 = 0 · B = +1 · L_e = 0.',
        },
        referenceSummary: {
          vi: 'm_n = 939.565 MeV/c² > m_p + m_e = 938.783 MeV/c² (dư Q_β ≈ 0.782 MeV).',
          en: 'm_n = 939.565 MeV/c² > m_p + m_e = 938.783 MeV/c² (available Q_β ≈ 0.782 MeV).',
        },
      },
      {
        stageIndex: 1,
        progressRange: [0.35, 0.7],
        title: { vi: '2. Đỉnh yếu: d → u + W⁻* (Đổi vị quark)', en: '2. Weak Vertex: d → u + W⁻* (Flavor Change)' },
        conceptualSummary: {
          vi: 'Chỉ tương tác yếu (qua boson W⁻ ảo) mới đổi được vị quark (d → u) mà vẫn giữ nguyên nhãn màu của quark đó!',
          en: 'Only the weak charged current (virtual W⁻) changes quark flavor (d → u) while preserving the quark’s QCD color label.',
        },
        mathematicalSummary: {
          vi: 'ΔQ(d → u) = +2/3 − (−1/3) = +1 e, cân bằng bởi W⁻ (−1 e); vị down không bảo toàn trong tương tác yếu.',
          en: 'ΔQ(d → u) = +1 e balanced by W⁻ (−1 e); individual quark flavor is NOT conserved in weak vertices.',
        },
        referenceSummary: {
          vi: 'M_W ≈ 80.369 GeV (PDG 2024) làm biên độ phân rã yếu rất chậm (τ_n ≈ 878.4 s).',
          en: 'Large W-boson mass (~80.37 GeV) suppresses decay rate, giving free neutrons τ_n ≈ 878.4 s.',
        },
      },
      {
        stageIndex: 2,
        progressRange: [0.7, 1.0],
        title: { vi: '3. Proton (uud) + Electron β⁻ (R04) + ν̄_e', en: '3. Proton (uud) + R04 Beta Electron (e⁻) + ν̄_e' },
        conceptualSummary: {
          vi: 'W⁻ ảo phân rã thành e⁻ + ν̄_e. Electron e⁻ sinh ra chính là bức xạ Beta⁻ (β⁻) được mô phỏng trong R04!',
          en: 'The virtual W⁻ decays into e⁻ + ν̄_e. The emitted electron e⁻ is the exact Beta-Minus (β⁻) radiation simulated in R04.',
        },
        mathematicalSummary: {
          vi: 'Q_f = +1 − 1 + 0 = 0 · B_f = +1 · L_e = +1 − 1 = 0 (Bảo toàn Q, B, L nghiêm ngặt).',
          en: 'Q_f = +1 − 1 + 0 = 0 · B_f = +1 · L_e = +1 − 1 = 0 (Strict conservation of Q, B, L).',
        },
        referenceSummary: {
          vi: 'Cầu nối trực tiếp giữa QCD/tương tác yếu mức quark và mô phỏng bức xạ β⁻ trong R04.',
          en: 'Direct cross-scale link from quark-level weak decay to R04 β⁻ energy-loss simulation.',
        },
      },
    ],
  },
];

// Reusable particle dictionary for Reaction Conservation Checker
export const REACTION_PARTICLE_POOL: Record<string, ReactionParticipant> = {
  p: { id: 'p', symbol: 'p (uud)', name: { vi: 'Proton', en: 'Proton' }, category: 'hadron', chargeThirds: 3, baryonThirds: 3, leptonNumber: 0, isColorNeutral: true },
  n: { id: 'n', symbol: 'n (udd)', name: { vi: 'Neutron', en: 'Neutron' }, category: 'hadron', chargeThirds: 0, baryonThirds: 3, leptonNumber: 0, isColorNeutral: true },
  pi_plus: { id: 'pi_plus', symbol: 'π⁺ (ud̄)', name: { vi: 'Pion⁺', en: 'Pion⁺' }, category: 'hadron', chargeThirds: 3, baryonThirds: 0, leptonNumber: 0, isColorNeutral: true },
  pi_zero: { id: 'pi_zero', symbol: 'π⁰', name: { vi: 'Pion⁰', en: 'Pion⁰' }, category: 'hadron', chargeThirds: 0, baryonThirds: 0, leptonNumber: 0, isColorNeutral: true },
  pi_minus: { id: 'pi_minus', symbol: 'π⁻ (dū)', name: { vi: 'Pion⁻', en: 'Pion⁻' }, category: 'hadron', chargeThirds: -3, baryonThirds: 0, leptonNumber: 0, isColorNeutral: true },
  lambda: { id: 'lambda', symbol: 'Λ⁰ (uds)', name: { vi: 'Lambda⁰', en: 'Lambda⁰' }, category: 'hadron', chargeThirds: 0, baryonThirds: 3, leptonNumber: 0, isColorNeutral: true },
  e_minus: { id: 'e_minus', symbol: 'e⁻ (β⁻)', name: { vi: 'Electron', en: 'Electron' }, category: 'lepton', chargeThirds: -3, baryonThirds: 0, leptonNumber: 1, isColorNeutral: true },
  e_plus: { id: 'e_plus', symbol: 'e⁺ (β⁺)', name: { vi: 'Positron', en: 'Positron' }, category: 'lepton', chargeThirds: 3, baryonThirds: 0, leptonNumber: -1, isColorNeutral: true },
  mu_plus: { id: 'mu_plus', symbol: 'μ⁺', name: { vi: 'Phản muon', en: 'Antimuon' }, category: 'lepton', chargeThirds: 3, baryonThirds: 0, leptonNumber: -1, isColorNeutral: true },
  nu_e: { id: 'nu_e', symbol: 'ν_e', name: { vi: 'Neutrino electron', en: 'Electron neutrino' }, category: 'lepton', chargeThirds: 0, baryonThirds: 0, leptonNumber: 1, isColorNeutral: true },
  nubar_e: { id: 'nubar_e', symbol: 'ν̄_e', name: { vi: 'Phản neutrino e', en: 'Electron antineutrino' }, category: 'lepton', chargeThirds: 0, baryonThirds: 0, leptonNumber: -1, isColorNeutral: true },
  nu_mu: { id: 'nu_mu', symbol: 'ν_μ', name: { vi: 'Neutrino muon', en: 'Muon neutrino' }, category: 'lepton', chargeThirds: 0, baryonThirds: 0, leptonNumber: 1, isColorNeutral: true },
  gamma: { id: 'gamma', symbol: 'γ', name: { vi: 'Photon gamma', en: 'Gamma photon' }, category: 'boson', chargeThirds: 0, baryonThirds: 0, leptonNumber: 0, isColorNeutral: true },
  g: { id: 'g', symbol: 'g', name: { vi: 'Gluon (màu octet)', en: 'Gluon (color octet)' }, category: 'boson', chargeThirds: 0, baryonThirds: 0, leptonNumber: 0, isColorNeutral: false },
  w_minus: { id: 'w_minus', symbol: 'W⁻', name: { vi: 'Boson W⁻', en: 'W⁻ boson' }, category: 'boson', chargeThirds: -3, baryonThirds: 0, leptonNumber: 0, isColorNeutral: true },
  u_q: { id: 'u_q', symbol: 'u', name: { vi: 'Quark u', en: 'Up quark' }, category: 'quark', chargeThirds: 2, baryonThirds: 1, leptonNumber: 0, isColorNeutral: false, flavorTag: 'u' },
  d_q: { id: 'd_q', symbol: 'd', name: { vi: 'Quark d', en: 'Down quark' }, category: 'quark', chargeThirds: -1, baryonThirds: 1, leptonNumber: 0, isColorNeutral: false, flavorTag: 'd' },
  u_bar: { id: 'u_bar', symbol: 'ū', name: { vi: 'Phản quark ū', en: 'Anti-up quark' }, category: 'antiquark', chargeThirds: -2, baryonThirds: -1, leptonNumber: 0, isColorNeutral: false, flavorTag: 'u' },
};

const P = REACTION_PARTICLE_POOL;

export const CURATED_REACTIONS: CuratedReactionSpec[] = [
  {
    id: 'rxn_beta_minus',
    title: { vi: 'Phân rã Beta trừ (n → p + e⁻ + ν̄_e)', en: 'Beta-Minus Decay (n → p + e⁻ + ν̄_e)' },
    channel: 'weak',
    level: 'composite_hadron',
    reactants: [P.n],
    products: [P.p, P.e_minus, P.nubar_e],
    flavorChanging: true,
    explanation: {
      vi: 'Ở mức quark, một quark d trong neutron chuyển vị thành u (d → u + W⁻* → u + e⁻ + ν̄_e). Vị quark thay đổi (Δd = −1, Δu = +1) nhưng tổng Q, B, L và đơn sắc màu được bảo toàn tuyệt đối.',
      en: 'At quark level, one d quark inside the neutron changes flavor to u (d → u + W⁻* → u + e⁻ + ν̄_e). Individual quark flavor changes while Q, B, L, and color neutrality remain conserved.',
    },
    r04LinkNote: {
      vi: 'Sinh ra hạt e⁻ (β⁻) là nguồn đầu vào cho mô phỏng mất năng lượng electron trong R04.',
      en: 'Produces the β⁻ electron modeled in R04 Beta Radiation transport.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'rxn_weak_vertex',
    title: { vi: 'Đỉnh tương tác yếu cơ bản (d → u + W⁻)', en: 'Fundamental Weak Vertex (d → u + W⁻)' },
    channel: 'weak',
    level: 'fundamental_vertex',
    reactants: [P.d_q],
    products: [P.u_q, P.w_minus],
    flavorChanging: true,
    explanation: {
      vi: 'Đỉnh tương tác điện-yếu cơ bản làm thay đổi vị quark nhờ ma trận trộn CKM (V_ud ≈ 0.974). Tương tác mạnh và điện từ KHÔNG bao giờ đổi vị quark như vậy.',
      en: 'Fundamental weak charged-current vertex changing quark flavor via CKM element V_ud ≈ 0.974. Strong and electromagnetic vertices never change quark flavor.',
    },
    r04LinkNote: {
      vi: 'Nền tảng vi mô giải thích sự chuyển hóa đồng vị phóng xạ phát tia β⁻.',
      en: 'Microscopic origin of nuclear β⁻ radioactive transmutation.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'rxn_qqbar_gluon',
    title: { vi: 'Hủy cặp Quark–Phản quark mạnh (u + ū → g + g)', en: 'Strong Quark–Antiquark Annihilation (u + ū → g + g)' },
    channel: 'strong',
    level: 'fundamental_vertex',
    reactants: [P.u_q, P.u_bar],
    products: [P.g, P.g],
    flavorChanging: false,
    explanation: {
      vi: 'Quark u và phản quark ū cùng vị hủy nhau qua kênh tương tác mạnh tạo thành hai gluon (hoặc cặp gluon năng lượng cao rồi hadron hóa thành chùm tia).',
      en: 'A quark–antiquark pair annihilates strongly into two color-octet gluons (which subsequently radiate and hadronize into jets).',
    },
    r04LinkNote: {
      vi: 'Minh họa bảo toàn màu QCD và số baryon B = +1/3 − 1/3 = 0.',
      en: 'Illustrates QCD color conservation and baryon number B = +1/3 − 1/3 = 0.',
    },
    referenceIds: ['ref_pdg_qcd', 'ref_halzen_martin'],
  },
  {
    id: 'rxn_pi0_gamma',
    title: { vi: 'Phân rã điện từ Pion trung hòa (π⁰ → γ + γ)', en: 'Electromagnetic Neutral Pion Decay (π⁰ → γ + γ)' },
    channel: 'electromagnetic',
    level: 'composite_hadron',
    reactants: [P.pi_zero],
    products: [P.gamma, P.gamma],
    flavorChanging: false,
    explanation: {
      vi: 'Cặp quark–phản quark bên trong π⁰ hủy cặp điện từ thành 2 photon gamma (~67.5 MeV mỗi photon trong hệ quy chiếu nghỉ π⁰), bảo toàn màu vì cả trạng thái đầu và cuối đều trung hòa màu.',
      en: 'Constituent q–q̄ inside π⁰ annihilate electromagnetically into two gamma photons (~67.5 MeV each in rest frame).',
    },
    r04LinkNote: {
      vi: 'Cung cấp photon γ trực tiếp đi vào hiệu ứng quang điện/Compton/tạo cặp trong R04.',
      en: 'Produces gamma photons governed by R04 photoelectric, Compton, and pair production cross sections.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'rxn_pion_weak',
    title: { vi: 'Phân rã yếu Pion dương (π⁺ → μ⁺ + ν_μ)', en: 'Weak Charged Pion Decay (π⁺ → μ⁺ + ν_μ)' },
    channel: 'weak',
    level: 'composite_hadron',
    reactants: [P.pi_plus],
    products: [P.mu_plus, P.nu_mu],
    flavorChanging: true,
    explanation: {
      vi: 'u và d̄ trong π⁺ (trung hòa màu) hủy thành W⁺ ảo rồi sinh cặp phản muon μ⁺ và neutrino muon ν_μ.',
      en: 'Valence u and d̄ inside π⁺ annihilate into a virtual W⁺ boson decaying to μ⁺ + ν_μ.',
    },
    r04LinkNote: {
      vi: 'Nguồn chính tạo muon tia vũ trụ đi xuyên sâu qua vật chất.',
      en: 'Primary source of penetrating atmospheric cosmic-ray muons.',
    },
    referenceIds: ['ref_pdg_2024'],
  },
  {
    id: 'rxn_lambda_weak',
    title: { vi: 'Phân rã yếu đổi vị lạ (Λ⁰ → p + π⁻)', en: 'Weak Strangeness-Changing Decay (Λ⁰ → p + π⁻)' },
    channel: 'weak',
    level: 'composite_hadron',
    reactants: [P.lambda],
    products: [P.p, P.pi_minus],
    flavorChanging: true,
    explanation: {
      vi: 'Quark lạ s bên trong Λ⁰ (uds) phân rã yếu s → u + W⁻* (W⁻* → dū), biến đổi từ số lạ S = −1 sang S = 0.',
      en: 'Strange quark s inside Λ⁰ (uds) undergoes weak transition s → u + W⁻* (→ dū), changing strangeness ΔS = +1.',
    },
    r04LinkNote: {
      vi: 'Chứng minh quark vị lạ không bảo toàn dưới tương tác yếu nhưng Q (+1 − 1 = 0) và B (+1 = +1 + 0) vẫn giữ nguyên.',
      en: 'Shows strangeness non-conservation in weak decays alongside strict Q and B conservation.',
    },
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'rxn_invalid_baryon',
    title: { vi: 'Kiểm thử cấm: p → π⁺ + π⁰ (Vi phạm số Baryon)', en: 'Forbidden Test: p → π⁺ + π⁰ (Violates Baryon Number)' },
    channel: 'strong',
    level: 'composite_hadron',
    reactants: [P.p],
    products: [P.pi_plus, P.pi_zero],
    flavorChanging: false,
    explanation: {
      vi: 'Dù tổng điện tích bảo toàn (+1 = +1 + 0), phản ứng này bị CẤM trong Mô hình Chuẩn vì số baryon giảm từ B = +1 xuống B = 0.',
      en: 'Although electric charge balances (+1 = +1 + 0), this decay is FORBIDDEN in the Standard Model because baryon number drops from B = +1 to B = 0.',
    },
    r04LinkNote: {
      vi: 'Giải thích vì sao proton bền vững trong nguyên tử và vật chất thông thường.',
      en: 'Explains why protons remain stable inside atoms and bulk matter.',
    },
    referenceIds: ['ref_pdg_2024'],
  },
];

// QP-07: Cross-scale classification bridging R04 particles & Quark/QCD substructure
export const R04_PARTICLE_HIERARCHY: R04ParticleHierarchyItem[] = [
  {
    id: 'hier_quarks',
    symbol: 'q (u,d,c,s,t,b)',
    name: { vi: 'Quark cơ bản (6 vị)', en: 'Elementary Quarks (6 Flavors)' },
    tier: 'elementary',
    constituentsSummary: {
      vi: 'Hạt cơ bản không cấu trúc nội tại đã biết; mang điện tích phân số (+2/3e, −1/3e) và điện tích màu SU(3)_c.',
      en: 'Elementary spin-1/2 fermions carrying fractional electric charge (+2/3e, −1/3e) and SU(3)_c color charge.',
    },
    massEnergyMeV: 2.16,
    massOriginNote: {
      vi: 'Khối lượng hiện hành (u ≈ 2.16 MeV, d ≈ 4.67 MeV) bắt nguồn từ tương tác Yukawa với trường Higgs.',
      en: 'Current quark masses (u ≈ 2.16 MeV, d ≈ 4.67 MeV) arise from Higgs Yukawa coupling.',
    },
    chargeE: '+2/3 or −1/3',
    spin: '1/2',
    strongForceContext: {
      vi: 'Tương tác mạnh cơ bản trực tiếp qua trao đổi 8 gluon; luôn bị giam cầm.',
      en: 'Couples directly to 8 gluons; confined inside color-neutral hadrons.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_gluon',
    symbol: 'g (8 states)',
    name: { vi: 'Gluon (Boson chuẩn mạnh)', en: 'Gluon (Strong Gauge Boson)' },
    tier: 'elementary',
    constituentsSummary: {
      vi: 'Boson cơ bản phi khối lượng, mang 1 trong 8 tổ hợp màu–phản màu.',
      en: 'Massless elementary spin-1 gauge boson carrying one of 8 color–anticolor octet states.',
    },
    massEnergyMeV: 0,
    massOriginNote: {
      vi: 'Khối lượng nghỉ = 0, nhưng năng lượng tự tương tác trường gluon đóng góp phần lớn vào khối lượng hadron.',
      en: 'Zero rest mass, yet gluon field self-energy dominates composite hadron mass.',
    },
    chargeE: '0',
    spin: '1',
    strongForceContext: {
      vi: 'Chất mang lực hạt nhân mạnh cơ bản và tự tương tác trực tiếp với các gluon khác.',
      en: 'Carrier of fundamental QCD force and undergoes direct 3- and 4-gluon self-interaction.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_electron',
    symbol: RADIATION_PARTICLES.beta_minus.symbol,
    name: { vi: 'Electron / Positron (Lepton R04)', en: 'Electron / Positron (R04 Lepton)' },
    tier: 'elementary',
    r04RadiationId: 'beta_minus',
    constituentsSummary: {
      vi: 'Lepton cơ bản; KHÔNG có cấu trúc quark và KHÔNG mang điện tích màu (chỉ tham gia tương tác điện-yếu).',
      en: 'Elementary lepton; has NO quark constituents and NO color charge (electroweak interactions only).',
    },
    massEnergyMeV: RADIATION_PARTICLES.beta_minus.restEnergyMeV,
    massOriginNote: {
      vi: 'm_e c² = 0.510999 MeV (CODATA 2022) thuần túy từ cơ chế Higgs, không có đóng góp liên kết QCD.',
      en: 'm_e c² = 0.510999 MeV (CODATA 2022) purely from electroweak Higgs coupling, with zero QCD binding contribution.',
    },
    chargeE: '−1 (β⁻) / +1 (β⁺)',
    spin: '1/2',
    strongForceContext: {
      vi: 'Miễn nhiễm với lực mạnh QCD — dùng làm đầu dò điện từ sạch để chụp cấu trúc quark trong proton.',
      en: 'Blind to strong QCD forces — ideal clean electromagnetic probe of quark substructure inside nucleons.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_gamma',
    symbol: RADIATION_PARTICLES.gamma.symbol,
    name: { vi: 'Photon Gamma (Boson QED R04)', en: 'Gamma Photon (R04 QED Boson)' },
    tier: 'elementary',
    r04RadiationId: 'gamma',
    constituentsSummary: {
      vi: 'Lượng tử trường điện từ cơ bản; trung hòa điện tích và trung hòa màu.',
      en: 'Elementary quantum of electromagnetic field; zero electric and color charge.',
    },
    massEnergyMeV: 0,
    massOriginNote: {
      vi: 'Khối lượng nghỉ bằng 0; năng lượng hoàn toàn ở dạng động năng E = hν = pc.',
      en: 'Zero rest mass; total energy is purely relativistic E = hν = pc.',
    },
    chargeE: '0',
    spin: '1',
    strongForceContext: {
      vi: 'Không mang màu như gluon; tương tác với quark và electron theo điện tích Q qua QED (Quang điện, Compton, Tạo cặp).',
      en: 'Carries no color unlike gluons; couples strictly to electric charge via QED.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_proton',
    symbol: 'p (uud)',
    name: { vi: 'Proton (Hadron tổ hợp)', en: 'Proton (Composite Hadron)' },
    tier: 'composite_hadron',
    constituentsSummary: {
      vi: 'Baryon cấu tạo từ 3 quark hóa trị (uud) + biển quark ảo + gluon; đơn sắc màu (r+g+b).',
      en: 'Composite baryon of 3 valence quarks (uud) + dynamic sea pairs + gluons in a color-singlet state.',
    },
    massEnergyMeV: 938.272088,
    massOriginNote: {
      vi: '∑ m_current(uud) ≈ 9.0 MeV (~1%); ~929 MeV (~99%) là năng lượng động học & liên kết QCD.',
      en: '∑ m_current(uud) ≈ 9.0 MeV (~1%); ~929 MeV (~99%) originates from QCD confinement dynamics.',
    },
    chargeE: '+1',
    spin: '1/2⁺',
    strongForceContext: {
      vi: 'Là đơn vị hạt nhân mang điện dương trong mọi nguyên tố bia của R04.',
      en: 'Positive nuclear building block in every R04 target absorber element.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_neutron',
    symbol: RADIATION_PARTICLES.neutron.symbol,
    name: { vi: 'Neutron (Hadron R04)', en: 'Neutron (R04 Composite Hadron)' },
    tier: 'composite_hadron',
    r04RadiationId: 'neutron',
    constituentsSummary: {
      vi: 'Baryon cấu tạo từ 3 quark hóa trị (udd) + gluon + biển quark; điện tích tổng bằng 0.',
      en: 'Composite baryon of 3 valence quarks (udd) + gluons + sea quarks; total charge 0.',
    },
    massEnergyMeV: RADIATION_PARTICLES.neutron.restEnergyMeV,
    massOriginNote: {
      vi: '∑ m_current(udd) ≈ 11.5 MeV (~1.2%); ~99% từ năng lượng trường QCD nội tại.',
      en: '∑ m_current(udd) ≈ 11.5 MeV (~1.2%); ~99% from internal QCD field energy.',
    },
    chargeE: '0',
    spin: '1/2⁺',
    strongForceContext: {
      vi: 'Tương tác hạt nhân hiệu dụng (tán xạ đàn hồi, bắt giữ n,γ trong R04) là lực tàn dư tầm ngắn của QCD (trao đổi meson π).',
      en: 'Effective nuclear forces governing R04 neutron scattering/capture are the short-range residual shadow of fundamental QCD.',
    },
    status: 'REFERENCE',
  },
  {
    id: 'hier_alpha',
    symbol: RADIATION_PARTICLES.alpha.symbol,
    name: { vi: 'Hạt Alpha (⁴He²⁺ · Hạt nhân tổ hợp)', en: 'Alpha Particle (⁴He²⁺ · Compound Nucleus)' },
    tier: 'compound_nucleus',
    r04RadiationId: 'alpha',
    constituentsSummary: {
      vi: 'Hạt nhân bền gồm 2 proton + 2 neutron = 12 quark hóa trị (6u + 6d) liên kết theo tầng hạt nhân → QCD.',
      en: 'Tightly bound ⁴He nucleus of 2 protons + 2 neutrons = 12 valence quarks (6u + 6d).',
    },
    massEnergyMeV: RADIATION_PARTICLES.alpha.restEnergyMeV,
    massOriginNote: {
      vi: '4 nucleon (3755.67 MeV) − Năng lượng liên kết hạt nhân (28.30 MeV) = 3727.38 MeV (tạo bởi lực hạt nhân mạnh tàn dư).',
      en: '4 free nucleons (3755.67 MeV) − Nuclear binding energy (28.30 MeV) = 3727.38 MeV via residual strong force.',
    },
    chargeE: '+2',
    spin: '0⁺',
    strongForceContext: {
      vi: 'Minh họa 2 tầng liên kết: lực QCD giam cầm quark trong p/n (~99% khối lượng) và lực hạt nhân tàn dư giữ 4 nucleon (~28.3 MeV liên kết).',
      en: 'Demonstrates 2 binding scales: QCD confinement inside p/n (~99% of mass) and residual nuclear binding (~28.3 MeV) holding ⁴He together.',
    },
    status: 'REFERENCE',
  },
];

export const SCIENTIFIC_EQUATIONS_LIBRARY: ScientificEquationItem[] = [
  {
    id: 'eq_charge_sum',
    title: { vi: 'Tổng hợp Điện tích Hadron từ Quark hóa trị', en: 'Hadron Electric Charge Composition' },
    formula: 'Q_hadron = ∑_{i=1}^{N} q_i  ⇒  Q_p = +2/3 + 2/3 − 1/3 = +1 e ;  Q_n = +2/3 − 1/3 − 1/3 = 0',
    category: 'composition',
    variables: [
      { symbol: 'Q_hadron', name: { vi: 'Điện tích toàn phần hadron', en: 'Total hadron electric charge' }, unit: 'e (1.602176634×10⁻¹⁹ C)' },
      { symbol: 'q_i', name: { vi: 'Điện tích phân số của quark/phản quark thứ i', en: 'Fractional charge of i-th valence quark/antiquark' }, unit: 'e (±2/3 or ±1/3)' },
    ],
    explanation: {
      vi: 'Điện tích là số lượng tử cộng tính bảo toàn tuyệt đối; phản quark đảo dấu điện tích so với quark tương ứng.',
      en: 'Electric charge is strictly additive; antiquarks carry opposite charge sign to their corresponding quarks.',
    },
    status: 'COMPUTED',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'eq_baryon_number',
    title: { vi: 'Số Baryon & Phân loại Meson / Baryon', en: 'Baryon Number & Hadron Classification' },
    formula: 'B = (n_q − n_q̄) / 3  ⇒  Baryon (qqq): B = +1 ;  Meson (qq̄): B = 0',
    category: 'composition',
    variables: [
      { symbol: 'n_q', name: { vi: 'Số lượng quark', en: 'Number of quarks' }, unit: 'dimensionless' },
      { symbol: 'n_q̄', name: { vi: 'Số lượng phản quark', en: 'Number of antiquarks' }, unit: 'dimensionless' },
      { symbol: 'B', name: { vi: 'Số Baryon toàn phần', en: 'Total baryon number' }, unit: 'dimensionless' },
    ],
    explanation: {
      vi: 'Mỗi quark mang B = +1/3 và mỗi phản quark mang B = −1/3. Số baryon bảo toàn trong mọi tương tác đã kiểm chứng của Mô hình Chuẩn.',
      en: 'Each quark carries B = +1/3 and each antiquark B = −1/3. Baryon number is conserved in all observed Standard Model processes.',
    },
    status: 'COMPUTED',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
  {
    id: 'eq_relativity',
    title: { vi: 'Hệ thức Năng lượng – Xung lượng Tương đối tính', en: 'Relativistic Energy–Momentum Relation' },
    formula: 'E² = (pc)² + (mc²)²  ;  E_rest = mc²',
    category: 'relativity',
    variables: [
      { symbol: 'E', name: { vi: 'Năng lượng toàn phần', en: 'Total relativistic energy' }, unit: 'MeV hoặc GeV (SI: J)' },
      { symbol: 'p', name: { vi: 'Xung lượng hạt', en: 'Relativistic momentum' }, unit: 'MeV/c (SI: kg·m/s)' },
      { symbol: 'm', name: { vi: 'Khối lượng bất biến (nghỉ)', en: 'Invariant rest mass' }, unit: 'MeV/c² (SI: kg)' },
      { symbol: 'c', name: { vi: 'Tốc độ ánh sáng chân không', en: 'Speed of light in vacuum' }, unit: '2.99792458×10⁸ m/s' },
    ],
    explanation: {
      vi: 'Áp dụng cho cả hạt không khối lượng nghỉ như photon/gluon (E = pc) lẫn quark chuyển động tương đối tính bên trong hadron tạo ra khối lượng nghỉ hadron M = E_internal / c².',
      en: 'Applies both to massless bosons (E = pc) and confined relativistic quarks whose internal kinetic + gluon field energy generates ~99% of hadron rest mass M = E_internal / c².',
    },
    status: 'REFERENCE',
    referenceIds: ['ref_codata_2022', 'ref_pdg_2024'],
  },
  {
    id: 'eq_alpha_s',
    title: { vi: 'Hằng số ghép mạnh chạy 1-vòng (Asymptotic Freedom)', en: '1-Loop Running Strong Coupling α_s(Q)' },
    formula: 'α_s(Q) ≈ α_s(M_Z) / [ 1 + (β₀ · α_s(M_Z) / 2π) · ln(Q / M_Z) ],  β₀ = 11 − (2/3) n_f',
    category: 'qcd',
    variables: [
      { symbol: 'α_s(Q)', name: { vi: 'Hằng số ghép mạnh tại thang Q', en: 'Running strong coupling at momentum scale Q' }, unit: 'dimensionless' },
      { symbol: 'Q', name: { vi: 'Thang truyền xung lượng', en: 'Momentum transfer scale' }, unit: 'GeV' },
      { symbol: 'n_f', name: { vi: 'Số vị quark hoạt động ở thang Q', en: 'Active quark flavors at scale Q' }, unit: 'dimensionless (3–6)' },
      { symbol: 'β₀', name: { vi: 'Hệ số hàm beta QCD bậc 1', en: '1-loop QCD beta coefficient' }, unit: 'dimensionless (> 0)' },
    ],
    explanation: {
      vi: 'Vì β₀ = 11 − 2n_f/3 > 0 (do số hạng tự tương tác gluon +11 thắng đóng góp sàng lọc quark −2n_f/3), α_s(Q) giảm khi Q tăng (Tự do tiệm cận) và phân kỳ khi Q → Λ_QCD (chế độ giam cầm phi nhiễu loạn).',
      en: 'Since β₀ > 0 (+11 gluon anti-screening beats −2n_f/3 quark screening), α_s(Q) shrinks at high Q (asymptotic freedom) and diverges near Λ_QCD (non-perturbative confinement).',
    },
    status: 'APPROXIMATE',
    referenceIds: ['ref_pdg_qcd', 'ref_pdg_2024'],
  },
  {
    id: 'eq_color_singlet',
    title: { vi: 'Điều kiện Đơn sắc màu SU(3)_c (Color Neutrality)', en: 'SU(3)_c Color-Singlet Neutrality Condition' },
    formula: 'Meson: (rr̄ + gḡ + bb̄)/√3  ;  Baryon: ε_{ijk} |c_i c_j c_k⟩ / √6  ⇒  ∑ color_vec = (0, 0, 0)',
    category: 'qcd',
    variables: [
      { symbol: 'c_i', name: { vi: 'Nhãn màu ∈ {r, g, b}', en: 'Color quantum label ∈ {r, g, b}' }, unit: 'SU(3) fundamental' },
      { symbol: 'ε_{ijk}', name: { vi: 'Ten-xơ Levi-Civita phản đối xứng hoàn toàn', en: 'Totally antisymmetric Levi-Civita tensor' }, unit: 'dimensionless' },
    ],
    explanation: {
      vi: 'Mọi hạt tự do quan sát được (hadron) phải bất biến dưới phép quay SU(3)_c, tức là tổ hợp r+g+b cân bằng đối với baryon hoặc c+c̄ cân bằng đối với meson.',
      en: 'All observable asymptotic states must be SU(3)_c color singlets: equal r+g+b for baryons or color–anticolor for mesons.',
    },
    status: 'REFERENCE',
    referenceIds: ['ref_griffiths', 'ref_pdg_qcd'],
  },
  {
    id: 'eq_reaction_conservation',
    title: { vi: 'Định luật Bảo toàn trong Phản ứng Hạt', en: 'Particle Reaction Conservation Laws' },
    formula: 'ΔQ = 0,  ΔB = 0,  ΔL_e,μ,τ = 0,  ΔColor = 0  (Chú ý: tương tác yếu cho phép ΔFlavor ≠ 0)',
    category: 'conservation',
    variables: [
      { symbol: 'ΔQ', name: { vi: 'Biến thiên điện tích toàn phần', en: 'Net electric charge change' }, unit: 'e' },
      { symbol: 'ΔB', name: { vi: 'Biến thiên số Baryon', en: 'Net baryon number change' }, unit: 'dimensionless' },
      { symbol: 'ΔL', name: { vi: 'Biến thiên số Lepton', en: 'Net lepton number change' }, unit: 'dimensionless' },
    ],
    explanation: {
      vi: 'Tương tác mạnh và điện từ bảo toàn từng vị quark riêng lẻ; tương tác yếu (W±) có thể đổi vị quark (ví dụ d ↔ u, s ↔ u) nhưng vẫn bảo toàn tuyệt đối Q, B, L và 4-xung lượng.',
      en: 'Strong and EM interactions conserve every individual quark flavor; weak charged currents can change quark flavor while strictly conserving Q, B, L, and 4-momentum.',
    },
    status: 'COMPUTED',
    referenceIds: ['ref_pdg_2024', 'ref_griffiths'],
  },
];

// Helper to build display color string from ColorChargeId
export function formatColorLabel(c: ColorChargeId): string {
  return COLOR_CHARGE_META[c].shortLabel;
}
