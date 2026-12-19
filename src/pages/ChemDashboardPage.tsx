import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Atom,
  Box,
  Cpu,
  FlaskConical,
  Orbit,
  Search,
  Sparkles,
} from 'lucide-react';
import { VERIFIED_MOLECULE_PRESETS } from '../chemistry/presets';
import { listSavedChemModels } from '../chemistry/savedModelsClient';
import type { SavedMolecularModelEntity } from '../chemistry/types';
import { useI18n } from '../i18n/translations';

interface ChemDashboardPageProps {
  onNavigate: (path: string) => void;
}

const FEATURED_FORMULAS = [
  { formula: 'C5H10O5', labelVi: 'Ribose (Pentose)', labelEn: 'Ribose (Pentose)' },
  { formula: 'H2O', labelVi: 'Nước (V-104.5°)', labelEn: 'Water (Bent 104.5°)' },
  { formula: 'CH4', labelVi: 'Metan (Tứ diện)', labelEn: 'Methane (Tetrahedral)' },
  { formula: 'C6H6', labelVi: 'Benzen (Vòng thơm)', labelEn: 'Benzene (Aromatic)' },
  { formula: 'aspirin', labelVi: 'Aspirin (C9H8O4)', labelEn: 'Aspirin (C9H8O4)' },
  { formula: 'caffeine', labelVi: 'Caffeine', labelEn: 'Caffeine' },
];

export function ChemDashboardPage({ onNavigate }: ChemDashboardPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [quickQuery, setQuickQuery] = useState('');
  const [savedModels, setSavedModels] = useState<SavedMolecularModelEntity[]>([]);

  useEffect(() => {
    void listSavedChemModels().then(setSavedModels);
  }, []);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) {
      onNavigate('/chemistry/molecules');
      return;
    }
    onNavigate(`/chemistry/molecules?q=${encodeURIComponent(q)}`);
  };

  const modules = [
    {
      path: '/chemistry/molecules',
      meta: isEn ? '3D CPK · VSEPR · PubChem · MolView' : 'CPK 3D · VSEPR · PubChem · MolView',
      title: isEn ? '3D Molecular Studio' : 'Phân tử 3D & Liên kết',
      body: isEn
        ? 'Assemble atoms in 3D, resolve formulas from PubChem & MolView, or synthesize conformations directly via No-AI VSEPR & Force Fields.'
        : 'Lắp ghép phân tử 3D, tra cứu PubChem & MolView, tự dựng hình học bằng VSEPR & Cơ học phân tử (No AI) và mô phỏng tương tác đa phân tử.',
      icon: Box,
    },
    {
      path: '/chemistry/atoms',
      meta: isEn ? '118 elements · Bohr 2D/3D · Isotopes' : '118 nguyên tố · Bohr 2D/3D · Đồng vị',
      title: isEn ? 'Atoms & Periodic Table' : 'Nguyên tử & Bảng tuần hoàn',
      body: isEn
        ? 'Inspect protons, neutrons, electron shells (K–Q), s/p/d/f subshell Hund boxes, ion configurations, and isotope stability.'
        : 'Khám phá hạt nhân p/n, lớp vỏ electron, phân lớp s/p/d/f theo quy tắc Hund, cấu hình ion và đồng vị phóng xạ của 118 nguyên tố.',
      icon: Atom,
    },
    {
      path: '/chemistry/orbitals',
      meta: isEn ? 's, p, d, f · sp/sp²/sp³ · σ / π / δ' : 'Họ s, p, d, f · Lai hoá · Xen phủ σ, π, δ',
      title: isEn ? '3D Orbitals & Overlap' : 'Orbital lượng tử & Xen phủ',
      body: isEn
        ? 'Visualize hydrogenic wavefunctions, nodal planes, and animate σ, π, δ orbital overlap as internuclear distance changes.'
        : 'Quan sát hàm sóng 3D, mặt nút lượng tử và mô phỏng quá trình xen phủ trục/bên/mặt tạo liên kết σ, π, δ theo khoảng cách hạt nhân.',
      icon: Orbit,
    },
    {
      path: '/chemistry/compounds',
      meta: isEn ? '23 reaction types · pH · ΔH° · Ionic 2D' : '23 loại phản ứng · pH · ΔH° · CTCT Ion',
      title: isEn ? 'Compounds & Reactions' : 'Hợp chất, pH & Cân bằng phản ứng',
      body: isEn
        ? 'Detect functional groups, classify acids/bases/oxides/salts, inspect ionic Lewis diagrams, balance equations, and plot enthalpy ΔH°.'
        : 'Nhận diện nhóm chức, phân loại Oxide/Acid/Base/Muối/Hydroxide, xem CTCT ion, tính pH, cân bằng phương trình và vẽ biến thiên ΔH°.',
      icon: FlaskConical,
    },
  ];

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.045) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <main className="mx-auto max-w-6xl px-6 pt-12 pb-8">
        {/* Hero / Header matching PhyLab Dashboard cadence in Neon Dark Navy */}
        <div className="flex flex-col gap-6 border-b border-cyan-500/20 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] uppercase text-cyan-400">
              {isEn ? 'Chemistry Lab · Dashboard' : 'Chemistry Lab · Bảng điều khiển'}
            </p>
            <h1
              className="mt-2 font-display text-[clamp(2rem,4.2vw,3.1rem)] font-medium leading-tight text-cyan-50"
              style={{ textWrap: 'balance' }}
            >
              {isEn ? '3D Chemistry & Quantum Workspace' : 'Không gian Hoá học 3D & Lượng tử'}
            </h1>
            <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-slate-300/90">
              {isEn
                ? 'Explore molecules via PubChem, MolView, and deterministic VSEPR force-field synthesis (No AI), inspect all 118 elements, 3D orbitals, and chemical reactions.'
                : 'Tra cứu phân tử từ PubChem & MolView, tự dựng mô hình 3D bằng thuật toán VSEPR & Cơ học phân tử (No AI), khám phá 118 nguyên tố, orbital lượng tử và cân bằng phản ứng.'}
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-6 border-t border-cyan-500/20 pt-4 md:border-t-0 md:pt-0 shrink-0">
            <div>
              <dt className="font-mono text-2xl font-medium tabular text-cyan-300">118</dt>
              <dd className="text-xs text-slate-400">
                {isEn ? 'elements' : 'nguyên tố'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-2xl font-medium tabular text-cyan-300">23</dt>
              <dd className="text-xs text-slate-400">
                {isEn ? 'reaction types' : 'kiểu phản ứng'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-2xl font-medium tabular text-cyan-300">No AI</dt>
              <dd className="text-xs text-slate-400">VSEPR · MMFF · MD</dd>
            </div>
          </dl>
        </div>

        {/* Direct 3D Molecule Quick Launcher */}
        <section className="mt-8 rounded-2xl border border-cyan-500/25 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                <Cpu className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? 'Quick Launch 3D Molecule (PubChem · MolView · VSEPR)'
                    : 'Mở nhanh phân tử 3D (PubChem · MolView · VSEPR No-AI)'}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] text-slate-300">
                {isEn
                  ? 'Enter any chemical formula or IUPAC/common name (e.g. C5H10O5, aspirin, caffeine, H2SO4) to open directly in 3D Studio.'
                  : 'Nhập công thức hoá học hoặc tên chất (VD: C5H10O5, aspirin, caffeine, C6H6) để nạp trực tiếp vào không gian 3D.'}
              </p>
            </div>

            <form onSubmit={handleQuickSearch} className="flex w-full max-w-md gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400/70" />
                <input
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="C5H10O5, C2H5OH, aspirin..."
                  className="h-10 w-full rounded-xl border border-cyan-500/30 bg-[#040814] pl-9 pr-3 text-sm text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
              >
                <span>{isEn ? 'Open 3D' : 'Dựng 3D'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-cyan-500/15 pt-4">
            <span className="text-xs text-slate-400">
              {isEn ? 'Try sample:' : 'Thử nhanh:'}
            </span>
            {FEATURED_FORMULAS.map((item) => (
              <button
                key={item.formula}
                type="button"
                onClick={() =>
                  onNavigate(`/chemistry/molecules?q=${encodeURIComponent(item.formula)}`)
                }
                className="rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 py-1 font-mono text-xs text-cyan-200 transition-colors hover:border-cyan-400 hover:bg-cyan-500/15 whitespace-nowrap"
              >
                {item.formula} · {isEn ? item.labelEn : item.labelVi}
              </button>
            ))}
          </div>
        </section>

        {/* 4 Core ChemLab Workspaces */}
        <section className="mt-8 grid gap-4 md:grid-cols-2">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <a
                key={mod.path}
                href={`#${mod.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(mod.path);
                }}
                className="group flex flex-col justify-between rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 transition-colors hover:border-cyan-400/60 hover:bg-[#0E1830]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-cyan-400">{mod.meta}</span>
                    <Icon className="h-4 w-4 text-cyan-400/80 transition-transform group-hover:scale-110" />
                  </div>
                  <h2 className="mt-2.5 font-display text-xl font-medium text-cyan-50">
                    {mod.title}
                  </h2>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-slate-300/85">
                    {mod.body}
                  </p>
                </div>
                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 group-hover:text-cyan-200">
                  <span>{isEn ? 'Open module' : 'Mở phân hệ'}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </a>
            );
          })}
        </section>

        {/* 3D Virtual Chemistry Workbench Launcher */}
        <section className="mt-6 rounded-2xl border border-emerald-400/45 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-emerald-300">
                {isEn
                  ? 'Virtual Lab 3D · 4 Vessels · 18 Reagents · 10 Presets · Free Mixer'
                  : 'Bàn thí nghiệm 3D · 4 Loại bình · 18 Hóa chất · 10 Kịch bản · Phối trộn tự do'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? '3D Virtual Chemistry Workbench'
                  : 'Phòng Thí Nghiệm Hóa Học 3D Đa Năng'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Switch between Erlenmeyer, beaker, round flask, and test tube with pH meter, thermometer, hotplate, spirit burner, gas collection jar, pipette, and buret. Queue 3–5 reagents together for HNO₃ redox (NO/NO₂ fumes), iron oxides, [Cu(NH₃)₄]²⁺ / [Fe(SCN)]²⁺ complexes, and metal plating.'
                  : 'Chuyển đổi bình nón, cốc đong, bình cầu, ống nghiệm kèm pH kế, nhiệt kế, bếp từ, đèn cồn 3D, ống dẫn & bình thu khí, pipet và buret. Xếp giỏ 3–5 chất trộn cùng lúc cho phản ứng oxi hóa HNO₃ (khí nâu NO₂), oxit sắt, tạo phức chất đổi màu và mạ kim loại.'}
              </p>
            </div>
            <a
              href="#/chemistry/lab-3d"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/lab-3d');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-emerald-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Open Lab 3D' : 'Mở Phòng Lab 3D'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Acid-Base Titration & 3D pH Lab Launcher */}
        <section className="mt-4 rounded-2xl border border-cyan-400/45 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-cyan-300">
                {isEn
                  ? 'Titration Lab 3D · 6 Systems · Exact Charge Balance · 5 Indicators'
                  : 'Chuẩn độ 3D · 6 Hệ acid–base · Cân bằng điện tích · 5 Chất chỉ thị'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'Acid–Base Titration & 3D pH Curve Lab'
                  : 'Phòng Chuẩn độ Acid–Base & Đường cong pH 3D'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Operate an interactive 3D buret, magnetic stirrer, and digital pH meter synchronized with exact monoprotic/polyprotic pH(V), |dpH/dV| derivative, α(pH) species curves, indicator endpoint error, and CSV export.'
                  : 'Điều khiển buret 3D, máy khuấy từ và pH kế số đồng bộ chính xác với đồ thị pH(V), đạo hàm |dpH/dV|, phân bố dạng tồn tại α(pH), sai số chất chỉ thị màu và xuất CSV.'}
              </p>
            </div>
            <a
              href="#/chemistry/titration"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/titration');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Open Titration Lab 3D' : 'Mở Chuẩn độ pH 3D'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Micro-World 3D & Grade 11-12 Curriculum Lab Launcher */}
        <section className="mt-6 rounded-2xl border border-cyan-400/35 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-cyan-300">
                {isEn
                  ? 'Micro-World 3D · 6 Subsystems · 18 Grade 11–12 Units'
                  : 'Thế giới Vi mô 3D · 6 Phân hệ · 18 Chuyên đề Hóa 11–12'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'Micro-World 3D & Grade 11–12 Workbench'
                  : 'Phòng Lab Thế giới Vi mô 3D & Chuyên sâu Hóa 11–12'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Dedicated 5-zone Sci-Fi workbench uniting 3D reaction trajectories, coordination complexes, crystal lattices, Le Chatelier ICE tables, virtual pH titration, Galvanic/Faraday cells, and interactive IR & MS spectra.'
                  : 'Không gian thí nghiệm 5 vùng tích hợp chuyển động 3D phản ứng, phức chất, tinh thể kim loại cùng máy đo pH, bảng ICE Le Chatelier, pin Galvani/Faraday và phổ hồng ngoại IR – khối phổ MS Hóa 11–12.'}
              </p>
            </div>
            <a
              href="#/chemistry/microworld"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/microworld');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Launch Micro-World 3D' : 'Mở Thế giới Vi mô 3D'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Nuclear Systems 3D Simulator Launcher */}
        <section className="mt-4 rounded-2xl border border-amber-400/35 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-amber-300">
                {isEn
                  ? 'Nuclear Systems 3D · Chernobyl RBMK-1000 & Modern PWR Safety'
                  : 'Mô phỏng Hạt nhân 3D · Chernobyl RBMK-1000 & An toàn PWR Hiện đại'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'Nuclear Systems 3D Simulator (2D · 3D · Split-Screen)'
                  : 'Hệ thống Mô phỏng Hạt nhân 3D (2D · 3D · Split-Screen)'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Independent educational nuclear sandbox comparing Chernobyl RBMK-1000 historical dynamics and modern PWR 5-layer Defence in Depth (IAEA INSAG-7 & INSAG-10) across synchronized 2D schematics and 3D cutaways.'
                  : 'Phòng thí nghiệm mô phỏng hạt nhân độc lập đối chiếu tái hiện lịch sử Chernobyl RBMK-1000 và kiến trúc an toàn 5 tầng Defence in Depth (IAEA INSAG-7 & INSAG-10) trên cả sơ đồ 2D và mặt cắt 3D đồng bộ.'}
              </p>
            </div>
            <a
              href="#/chemistry/nuclear"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/nuclear');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-amber-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Launch Nuclear 3D' : 'Mở Mô phỏng Hạt nhân 3D'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* R04 Radiation Interaction System Launcher */}
        <section className="mt-4 rounded-2xl border border-cyan-400/35 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-cyan-300">
                {isEn
                  ? 'R04 · Radiation Interaction · Alpha · Beta · Gamma · Neutron'
                  : 'R04 · Tương tác Bức xạ & Vật chất · Alpha · Beta · Gamma · Neutron'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'R04 Radiation Interaction & Attenuation Studio (3D / 2D)'
                  : 'Hệ thống Tương tác Bức xạ R04 (3D / Chiếu 2D · Monte Carlo)'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Explore ionization, Bragg peak stopping power, Bremsstrahlung, Compton scattering, pair production, neutron moderation/capture, NIST XCOM/ASTAR/ESTAR reference tables, and a live 8-case validation benchmark.'
                  : 'Nghiên cứu ion hóa, đỉnh Bragg, bức xạ hãm Bremsstrahlung, quang điện, tán xạ Compton, tạo cặp, làm chậm/bắt neutron trên nền dữ liệu NIST XCOM/ASTAR/ESTAR/NCNR kèm bộ kiểm chứng 8 test cases.'}
              </p>
            </div>
            <a
              href="#/chemistry/radiation"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/radiation');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Launch R04 Radiation' : 'Mở Tương tác Bức xạ R04'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Molecular Reaction Chamber · Part 01 + Part 02: 2.5D Simulation & Reaction DB */}
        <section className="mt-4 rounded-2xl border border-cyan-500/30 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-cyan-300">
                {isEn
                  ? 'Molecular Reaction Chamber · Parts 01–03 · Data, 2.5D Engine & Authoring'
                  : 'Buồng Phản ứng Phân tử · Phần 01–03 · CSDL, Động cơ 2.5D & Biên soạn'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? '2.5D Molecular Reaction Chamber & Authoring Studio'
                  : 'Buồng Phản ứng Phân tử 2.5D & Xưởng Biên soạn Phản ứng'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Interactive 2.5D molecular collision, proton & electron transfer, bond breaking/forming, gas & precipitation chamber with an integrated Reaction Authoring & Scientific Validation workspace.'
                  : 'Không gian tương tác 2.5D mô phỏng tiếp cận phân tử, chuyển proton/electron, đứt/hình thành liên kết, kết tủa và sủi bọt khí tích hợp xưởng biên soạn & kiểm định phản ứng khoa học.'}
              </p>
            </div>
            <a
              href="#/chemistry/reaction-chamber"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/reaction-chamber');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-400/15 px-5 py-3 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/25 whitespace-nowrap"
            >
              <span>{isEn ? 'Launch 2.5D Chamber' : 'Mở Buồng Phản ứng 2.5D'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Interaction Studio · P1 Scientific Foundation & Interaction Library */}
        <section className="mt-4 rounded-2xl border border-cyan-400/35 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-cyan-300">
                {isEn
                  ? 'Interaction Studio · P1 Foundation · 24 Categories · 12 Experiments'
                  : 'Interaction Studio · Nền tảng Khoa học P1 · 24 Danh mục · 12 Thí nghiệm'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'Scientific Foundation & Physical/Chemical Interaction Library'
                  : 'Thư viện Tương tác Vật lý – Hóa học & Nền tảng Tri thức P1'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Browse 12 Physical + 12 Chemical interaction categories, versioned P-001..P-006 & C-001..C-006 experiments, CODATA 2022 constants, reusable equations, and source provenance (PubChem, ChEBI, NIST, IUPAC Gold Book).'
                  : 'Khám phá 12 nhóm tương tác Vật lý + 12 nhóm Hóa học, các hồ sơ thí nghiệm P-001..P-006 & C-001..C-006 có phiên bản, hằng số CODATA 2022, phương trình chuẩn hóa và nguồn tham chiếu khoa học.'}
              </p>
            </div>
            <a
              href="#/chemistry/interaction-studio"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/interaction-studio');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Open Interaction Studio' : 'Mở Interaction Studio'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* P4 – Chemical Interaction Laboratory Launcher */}
        <section className="mt-4 rounded-2xl border border-emerald-400/35 bg-[#0A1224] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.12em] text-emerald-300">
                {isEn
                  ? 'P4 · Chemical Interaction Laboratory · 5 Modules · RK45 & Newton–Raphson'
                  : 'P4 · Phòng thí nghiệm Tương tác Hóa học · 5 Mô-đun · RK45 & Newton–Raphson'}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-cyan-50">
                {isEn
                  ? 'Chemical Interaction Laboratory (Acid–Base · Redox · Ionic · Kinetics)'
                  : 'Phòng thí nghiệm Tương tác Hóa học (Axit–Bazơ · Oxi hóa–Khử · Ion · Động học)'}
              </h2>
              <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-300/90">
                {isEn
                  ? 'Explore proton transfer, Brønsted pairs, precipitation Qsp/Ksp, Fe/Cu²⁺ redox Nernst potentials, NaCl dissolution, and H₂SO₄-catalyzed esterification kinetics with Web Worker solvers and 2.5D P2 visualization.'
                  : 'Khám phá chuyển proton, cặp axit–bazơ liên hợp, kết tủa Qsp/Ksp, điện thế Nernst oxi hóa–khử, hòa tan NaCl và động học este hóa xúc tác H₂SO₄ bằng bộ giải tất định RK45 / Newton–Raphson trên Web Worker.'}
              </p>
            </div>
            <a
              href="#/chemistry/chemical-lab"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/chemistry/chemical-lab');
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-emerald-300 whitespace-nowrap"
            >
              <span>{isEn ? 'Open Chemical Lab P4' : 'Mở Phòng TN Hóa học P4'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        {/* Saved 3D Models (when user has saved scenes) */}
        {savedModels.length > 0 && (
          <section className="mt-10">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <h2 className="flex items-center gap-2 font-display text-xl font-medium text-cyan-50">
                <Sparkles className="h-4 w-4 text-cyan-400" />
                <span>
                  {isEn
                    ? `Saved 3D Models (${savedModels.length})`
                    : `Mô hình 3D đã lưu (${savedModels.length})`}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/chemistry/molecules')}
                className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                {isEn ? 'Manage in 3D Studio →' : 'Quản lý trong Phân tử 3D →'}
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {savedModels.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onNavigate(`/chemistry/molecules?scene=${encodeURIComponent(item.id)}`)
                  }
                  className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-left transition-colors hover:border-cyan-400/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-cyan-50">{item.name}</span>
                    {item.formula && (
                      <span className="shrink-0 font-mono text-xs text-cyan-400">
                        {item.formula}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-400">
                    {item.model_type} · {new Date(item.updated_at).toLocaleDateString('vi-VN')}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Verified Reference Library */}
        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-cyan-500/20 pb-3">
            <div>
              <h2 className="font-display text-xl font-medium text-cyan-50">
                {isEn
                  ? `Verified Reference Library (${VERIFIED_MOLECULE_PRESETS.length})`
                  : `Thư viện phân tử 3D chuẩn (${VERIFIED_MOLECULE_PRESETS.length})`}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {isEn
                  ? 'Click any verified structure to launch immediately in 3D Molecular Studio.'
                  : 'Chọn bất kỳ phân tử chuẩn nào để mở thẳng vào không gian tương tác 3D.'}
              </p>
            </div>
            <a
              href="https://molview.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-cyan-300 hover:underline"
            >
              {isEn ? 'Reference portal: MolView.org ↗' : 'Nguồn tham chiếu: MolView.org ↗'}
            </a>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {VERIFIED_MOLECULE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onNavigate(`/chemistry/molecules?q=${encodeURIComponent(preset.formula)}`)
                }
                className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-left transition-colors hover:border-cyan-400/60 hover:bg-[#0E1830]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-cyan-300">
                      {preset.formula}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular">
                      {preset.molecularWeight.toFixed(1)} u
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-medium text-cyan-50">
                    {isEn ? preset.nameEn : preset.name}
                  </h3>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  {preset.category} · {preset.atoms.length} {isEn ? 'atoms' : 'ng.tử'}
                </p>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
