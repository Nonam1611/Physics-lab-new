import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, Search, X } from 'lucide-react';
import { MODELS_CATALOG } from '../data/catalog';
import { ALL_CURRICULUM_TOPICS } from '../chemistry/microworld/microWorldData';
import { useI18n } from '../i18n/translations';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

interface SearchHit {
  id: string;
  kind: 'tool' | 'model';
  index?: string;
  title: string;
  subtitle: string;
  path: string;
  accent?: string;
}

export function QuickSearchModal({ open, onClose, onNavigate }: QuickSearchModalProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const results = useMemo<SearchHit[]>(() => {
    if (!open) return [];
    const q = query.trim().toLowerCase();

    const quickTools: SearchHit[] = [
      {
        id: 'tool-dashboard',
        kind: 'tool',
        title: t('nav.dashboard'),
        subtitle: lang === 'en' ? 'Library overview & telemetry' : 'Tổng quan thư viện & thí nghiệm gần đây',
        path: '/dashboard',
      },
      {
        id: 'tool-graphs',
        kind: 'tool',
        title: t('graphs.title'),
        subtitle: t('graphs.eyebrow'),
        path: '/graphs',
      },
      {
        id: 'tool-validation',
        kind: 'tool',
        title: t('validation.title', { count: MODELS_CATALOG.length }),
        subtitle: t('validation.eyebrow'),
        path: '/validation',
      },
      {
        id: 'tool-cfd',
        kind: 'tool',
        title: 'P3 CFD Lab · Navier–Stokes 2D (CFD-01..06)',
        subtitle: lang === 'en'
          ? 'Velocity field, pressure map, laminar Poiseuille, turbulence demo, obstacles & viscous drag'
          : 'Trường vận tốc, bản đồ áp suất, chảy tầng Poiseuille, xoáy rối, vật cản & lực cản nhớt',
        path: '/cfd',
      },
      {
        id: 'tool-nbody',
        kind: 'tool',
        title: 'P4 N-Body Lab · Gravitational Simulation (NB-01..06)',
        subtitle: lang === 'en'
          ? 'Two-body CoM, orbital mechanics, multi-body, force vectors, E/L conservation & custom setup'
          : 'Bài toán 2 vật, cơ học quỹ đạo, hệ đa vật thể, vectơ F/a/v, bảo toàn E/L & điều kiện đầu',
        path: '/nbody',
      },
      {
        id: 'tool-fea',
        kind: 'tool',
        title: 'P5 FEA Lab · Finite Element Analysis (FEA-01..07)',
        subtitle: lang === 'en'
          ? '1D Bar, Euler-Bernoulli Beam, 2D CST/Q4 Plate, mesh convergence, materials & Von Mises map'
          : 'Thanh 1D, dầm Euler–Bernoulli, tấm phẳng 2D CST/Q4, hội tụ lưới, vật liệu & bản đồ Von Mises',
        path: '/fea',
      },
      {
        id: 'tool-propulsion',
        kind: 'tool',
        title: lang === 'en'
          ? 'Propulsion 3D Studio · VCR, Wankel & Stirling'
          : 'Propulsion 3D Studio · Động cơ VCR, Wankel & Stirling',
        subtitle: lang === 'en'
          ? '3D cutaway thermodynamic engines with live P-V & T-S cycle diagrams'
          : 'Động cơ 3D mặt cắt tương tác kèm đồ thị nhiệt động P-V & T-S trực tiếp',
        path: '/propulsion',
      },
      {
        id: 'tool-propulsion-em',
        kind: 'tool',
        title: lang === 'en'
          ? 'Propulsion 3D · Synchronous, Servo PID/FOC & Linear SRM'
          : 'Propulsion 3D · Đồng bộ Kích từ, Servo Vi bước & SRM Tuyến tính',
        subtitle: lang === 'en'
          ? '3D electromagnetic cutaways with V-curve, step response & nonlinear reluctance thrust'
          : 'Động cơ điện 3D mặt cắt kèm đường cong V, đáp ứng bước PID/FOC & lực từ trở SRM',
        path: '/propulsion/sync_excited',
      },
      {
        id: 'tool-propulsion-aero',
        kind: 'tool',
        title: lang === 'en'
          ? 'Propulsion 3D · Turbofan/Scramjet, Ion/Hall & Fusion MHD'
          : 'Propulsion 3D · Turbofan/Scramjet, Tên lửa Ion/Hall & Nhiệt hạch MHD',
        subtitle: lang === 'en'
          ? '3D aerospace & plasma cutaways with Brayton shocks, electrostatic Isp & Lorentz β confinement'
          : 'Động cơ phản lực & plasma 3D với sóng xung kích siêu thanh, xung lượng riêng Isp & giam giữ từ trường MHD',
        path: '/propulsion/turbofan_scramjet',
      },
      {
        id: 'tool-chemistry-dashboard',
        kind: 'tool',
        title: 'Chemistry Lab · Dashboard',
        subtitle: lang === 'en'
          ? 'Neon dark navy Chemistry Lab overview & quick launch'
          : 'Bảng điều khiển trung tâm Chemistry Lab nền xanh đen neon',
        path: '/chemistry',
      },
      {
        id: 'tool-chemistry-molecules',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · 3D Molecules (No-AI VSEPR, PubChem & MolView)'
          : 'Chemistry Lab · Phân tử 3D (VSEPR No-AI, PubChem & MolView)',
        subtitle: lang === 'en'
          ? 'Interactive 3D molecules, VSEPR force-field relaxation & crystal lattices'
          : 'Mô hình phân tử 3D CPK, dựng VSEPR cơ học phân tử & tương tác đa phân tử',
        path: '/chemistry/molecules',
      },
      {
        id: 'tool-chemistry-atoms',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · 2D/3D Atoms & Isotopes (118 elements)'
          : 'Chemistry Lab · Nguyên tử 2D/3D & Đồng vị (118 nguyên tố)',
        subtitle: lang === 'en'
          ? 'Bohr shells, electron subshells (s/p/d/f), p/n/e & nuclear decay'
          : 'Lớp Bohr, phân lớp s/p/d/f, hạt p/n/e, đồng vị & bức xạ hạt nhân',
        path: '/chemistry/atoms',
      },
      {
        id: 'tool-chemistry-orbitals',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · 3D Orbitals & σ / π / δ Overlap'
          : 'Chemistry Lab · Orbital s, p, d, f & Xen phủ σ, π, δ 3D',
        subtitle: lang === 'en'
          ? 'Hydrogenic orbitals, nodal cones & interactive bond formation simulation'
          : 'Hình dạng orbital 3D, mặt nút & mô phỏng xen phủ tạo liên kết σ, π, δ',
        path: '/chemistry/orbitals',
      },
      {
        id: 'tool-chemistry-compounds',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Compounds, Ionic Structures, pH & Reactions'
          : 'Chemistry Lab · Hợp chất, CTCT Ion, pH & Cân bằng Phản ứng (23 kiểu)',
        subtitle: lang === 'en'
          ? 'Functional groups, equation balancer, ΔH° enthalpy & redox shift'
          : 'Nhóm chức, cân bằng PTHH, biến thiên năng lượng ΔH° & 23 loại phản ứng',
        path: '/chemistry/compounds',
      },
      {
        id: 'tool-chemistry-microworld',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Micro-World 3D & Grade 11–12 Curriculum (18 units)'
          : 'Chemistry Lab · Thế giới Vi mô 3D & 18 Chuyên đề Hóa 11–12',
        subtitle: lang === 'en'
          ? '5-zone Sci-Fi 3D workbench, reaction trajectories, IR/MS spectra, Nernst & Faraday'
          : 'Không gian vi mô 3D 5 vùng, phản ứng động, phổ IR/MS, Kc, pH, Điện hóa & Phức chất',
        path: '/chemistry/microworld',
      },
      {
        id: 'tool-chemistry-nuclear',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Nuclear Systems 3D Simulator (Chernobyl & Modern Safety)'
          : 'Chemistry Lab · Mô phỏng Hệ thống Hạt nhân 3D (Chernobyl & An toàn PWR)',
        subtitle: lang === 'en'
          ? '2D, 3D & Split-Screen Chernobyl RBMK-1000 & IAEA INSAG-10 Defence in Depth simulator'
          : 'Tái hiện Chernobyl RBMK-1000 & Kiến trúc Phòng vệ 5 tầng IAEA INSAG-10 trên 2D/3D đồng bộ',
        path: '/chemistry/nuclear',
      },
      {
        id: 'tool-chemistry-radiation',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · R04 Radiation Interaction (α, β, γ, n⁰)'
          : 'Chemistry Lab · Tương tác Bức xạ R04 (α, β, γ, n⁰)',
        subtitle: lang === 'en'
          ? '3D/2D Visualization Studio, Monte Carlo attenuation, NIST ASTAR/ESTAR/XCOM & 8-case Validation'
          : 'Mô phỏng 3D/2D tương tác bức xạ – vật chất, Monte Carlo, dữ liệu NIST & Kiểm chứng 8 test cases',
        path: '/chemistry/radiation',
      },
      {
        id: 'tool-chemistry-quarks',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Quark Physics & Quantum Chromodynamics (QCD)'
          : 'Chemistry Lab · Vật lý Quark & Sắc động lực học Lượng tử (QCD)',
        subtitle: lang === 'en'
          ? '6 quark flavors, SU(3) color charge, gluons, hadron builder, confinement, reaction conservation & R04 bridge'
          : '6 vị quark, điện tích màu SU(3), gluon, dựng hadron, giam cầm, kiểm tra bảo toàn & cầu nối R04',
        path: '/chemistry/radiation/quarks',
      },
      {
        id: 'tool-chemistry-reaction-chamber',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Molecular Reaction Chamber (2.5D, DB & Authoring)'
          : 'Chemistry Lab · Buồng Phản ứng Phân tử (2.5D, CSDL & Biên soạn)',
        subtitle: lang === 'en'
          ? 'Interactive 2.5D proton/electron transfer, Part 01 Reaction DB, and Part 03 Reaction Authoring & Validation'
          : 'Mô phỏng tương tác 2.5D, CSDL Phần 01 và Xưởng Biên soạn & Kiểm định Phản ứng Phần 03',
        path: '/chemistry/reaction-chamber',
      },
      {
        id: 'tool-chemistry-interaction-studio',
        kind: 'tool',
        title: lang === 'en'
          ? 'Chemistry Lab · Interaction Studio P1 (24 Categories & 12 Experiments)'
          : 'Chemistry Lab · Interaction Studio P1 (24 Danh mục & 12 Thí nghiệm)',
        subtitle: lang === 'en'
          ? 'Physical & Chemical Interaction Library, CODATA constants, equations, provenance & P2–P5 readiness'
          : 'Thư viện tương tác Vật lý – Hóa học, hằng số CODATA, phương trình, truy xuất nguồn & chuẩn bị P2–P5',
        path: '/chemistry/interaction-studio',
      },
      ...ALL_CURRICULUM_TOPICS.map((topic) => ({
        id: `tool-chem-${topic.id}`,
        kind: 'tool' as const,
        title: `Hóa ${topic.grade} · ${topic.titleVi}`,
        subtitle: `${topic.shortDescVi} · ${topic.conceptsVi.join(', ')}`,
        path: `/chemistry/microworld?topic=${encodeURIComponent(topic.id)}`,
      })),
      {
        id: 'tool-biology-cells',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · Bacteria (E. coli) & Virus 3D (Phage T4 / ssRNA)'
          : 'Biology Lab · Vi khuẩn E. coli & Virus 3D (Phage T4 / ssRNA)',
        subtitle: lang === 'en'
          ? '3D prokaryotic nucleoid, Gram-negative wall, Bacteriophage T4, enveloped ssRNA(+) virus & Semantic Zoom'
          : 'Tế bào nhân sơ Gram âm, Bacteriophage T4, virus có màng bao ssRNA(+) & Semantic Zoom vào bộ gene',
        path: '/biology',
      },
      {
        id: 'tool-biology-genome',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · Genome Explorer 3D (Atom/Bond DNA & RNA)'
          : 'Biology Lab · Genome Explorer 3D (Cấu trúc Nguyên tử/Liên kết DNA & RNA)',
        subtitle: lang === 'en'
          ? 'Pentose, phosphate, purine/pyrimidine rings, H-bonds & synchronized circular/linear Genome Map'
          : 'Đường pentose, phosphate, purine/pyrimidine, liên kết H & bản đồ bộ gene đồng bộ 3D',
        path: '/biology/genome',
      },
      {
        id: 'tool-biology-gene',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · 9-Step Gene Structure Builder & Inspector'
          : 'Biology Lab · Dựng cấu trúc Gene (9 bước) & Khám phá Nucleotide',
        subtitle: lang === 'en'
          ? 'Promoter, 5’UTR, RBS, Start/Stop codons, functional ncRNA branching & per-nucleotide chemical view'
          : 'Promoter, 5’UTR, RBS, Start/Stop codon, RNA chức năng & phân tích hóa học từng nucleotide',
        path: '/biology/gene',
      },
      {
        id: 'tool-biology-replication',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · DNA Replication Engine & Meselson–Stahl Models'
          : 'Biology Lab · Mô phỏng Nhân đôi DNA & So sánh 3 mô hình bảo toàn',
        subtitle: lang === 'en'
          ? 'Helicase, Primase, Leading vs Okazaki Lagging strand, Ligase & Conservative/Semiconservative/Dispersive'
          : 'Helicase, Primase, mạch dẫn đầu & Okazaki, DNA Ligase cùng bảng thế hệ đồng bộ 3D',
        path: '/biology/replication',
      },
      {
        id: 'tool-biology-transcription',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · Transcription & 70S Ribosome Translation'
          : 'Biology Lab · Phiên mã từ mạch khuôn & Dịch mã Ribosome 70S',
        subtitle: lang === 'en'
          ? 'RNA polymerase 5’→3’ exact template synthesis, tRNA anticodon–codon pairing & live mutations'
          : 'Phiên mã 5’→3’ từ mạch khuôn 3’→5’, tRNA bắt cặp codon, polypeptide 70S & đột biến trực tiếp',
        path: '/biology/transcription',
      },
      {
        id: 'tool-biology-validation',
        kind: 'tool',
        title: lang === 'en'
          ? 'Biology Lab · P9 Automated Scientific Validation & Export'
          : 'Biology Lab · Kiểm định Khoa học P9 & Xuất CSV/JSON',
        subtitle: lang === 'en'
          ? 'Bidirectional entity trace, live mutation sandbox & automated Watson–Crick/frame/conservation checks'
          : 'Truy xuất hai chiều, thử nghiệm đột biến & bộ kiểm định tự động nguyên tắc sinh học phân tử',
        path: '/biology/validation',
      },
      {
        id: 'tool-terms',
        kind: 'tool',
        title: t('footer.terms'),
        subtitle: lang === 'en' ? 'Acceptable educational use & scientific disclaimers' : 'Quy định truy cập, sử dụng nội dung & miễn trừ khoa học',
        path: '/terms',
      },
      {
        id: 'tool-privacy',
        kind: 'tool',
        title: t('footer.privacy'),
        subtitle: lang === 'en' ? 'Local storage & public chemistry API disclosure' : 'Minh bạch lưu trữ cục bộ & truy vấn API hoá học',
        path: '/privacy',
      },
    ];

    const matchingTools = q
      ? quickTools.filter(
          (item) =>
            item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
        )
      : quickTools.slice(0, 3);

    const matchingModels: SearchHit[] = MODELS_CATALOG.filter((m) => {
      if (!q) return true;
      return (
        m.index.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.nameEn.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.categoryEn.toLowerCase().includes(q) ||
        m.tagline.toLowerCase().includes(q) ||
        m.taglineEn.toLowerCase().includes(q) ||
        m.tags.some((tg) => tg.toLowerCase().includes(q)) ||
        m.tagsEn.some((tg) => tg.toLowerCase().includes(q))
      );
    })
      .slice(0, q ? 24 : 8)
      .map((m) => ({
        id: m.id,
        kind: 'model' as const,
        index: m.index,
        title: lang === 'en' ? m.nameEn : m.name,
        subtitle: `${lang === 'en' ? m.categoryEn : m.category} · ${m.id}`,
        path: `/sims/${m.id}`,
        accent: m.accent,
      }));

    return [...matchingTools, ...matchingModels];
  }, [query, lang, t]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const commitSelection = (hit: SearchHit | undefined) => {
    if (!hit) return;
    onClose();
    onNavigate(hit.path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((idx) => (results.length ? (idx + 1) % results.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((idx) => (results.length ? (idx - 1 + results.length) % results.length : 0));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      commitSelection(results[activeIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-foreground/35 px-4 pt-[10vh] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('search.trigger')}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search.placeholder')}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              {t('search.empty')}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {results.map((hit, idx) => {
                const active = idx === activeIdx;
                return (
                  <li key={hit.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => commitSelection(hit)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        active ? 'bg-secondary text-foreground' : 'text-foreground hover:bg-secondary/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {hit.kind === 'tool' ? (
                          <Compass className="h-4 w-4 shrink-0 text-lab-velocity" />
                        ) : (
                          <span
                            className="inline-flex w-7 shrink-0 items-center justify-center font-mono text-xs font-semibold tabular"
                            style={{ color: hit.accent }}
                          >
                            {hit.index}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{hit.title}</div>
                          <div className="truncate font-mono text-[11px] text-muted-foreground">
                            {hit.subtitle}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                          active ? 'opacity-100 text-foreground' : 'opacity-0'
                        }`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-lab-paper px-4 py-2 font-mono text-[11px] text-muted-foreground">
          <span>{t('search.hint')}</span>
          <span>{MODELS_CATALOG.length} models</span>
        </div>
      </div>
    </div>
  );
}
