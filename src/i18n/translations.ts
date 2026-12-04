import React, { createContext, useContext, useState, useEffect } from 'react';

export type Lang = 'vi' | 'en';

export const DICTIONARY: Record<Lang, Record<string, string>> = {
  vi: {
    'lang.label': 'Ngôn ngữ',
    'brand.tagline': 'cơ học 2D',
    'nav.dashboard': 'Dashboard',
    'nav.notebook': 'Sổ thí nghiệm',
    'nav.models': 'Mô hình',
    'nav.vectors': 'Vectơ',
    'nav.graphs': 'Đồ thị',
    'nav.validation': 'Kiểm chứng',
    'nav.principles': 'Nguyên tắc',
    'cta.lab': 'Mở phòng lab',
    'footer.tagline': 'Đúng vật lý trước, đẹp giao diện sau. Mọi đại lượng đều có đơn vị và giới hạn áp dụng.',
    'footer.library': 'Thư viện mô hình',
    'footer.vectors': 'Hệ trục vectơ',
    'footer.validation': 'Bảng kiểm chứng',
    'footer.principles': 'Nguyên tắc thiết kế',
    'home.badge': 'Phòng thí nghiệm vật lý · Cơ học',
    'home.title': 'Vật lý,',
    'home.titleAccent': 'nhìn thấy được.',
    'home.lead': 'Thay đổi một tham số, quan sát quỹ đạo, vectơ lực và đồ thị thay đổi ngay lập tức. Mỗi mô hình giải trực tiếp từ phương trình chuyển động, kèm bảng kiểm chứng công thức, đơn vị và dấu.',
    'home.models': 'Xem {count} mô hình',
    'home.fact.models': 'mô hình cơ học',
    'home.fact.axes': 'hệ toạ độ Descartes',
    'home.fact.units': 'đơn vị cho mọi đại lượng',
    'home.fact.hidden': 'công thức ẩn',
    'home.close.title': 'Bắt đầu với quỹ đạo ném xiên',
    'home.close.lead': 'Kéo góc ném, đổi gia tốc trọng trường sang Mặt Trăng và xem tầm bay thay đổi ngay trên cùng một hệ trục.',
    'home.close.cta': 'Mở mô phỏng →',
    'grid.eyebrow': 'Thư viện',
    'grid.title': '{count} mô hình, một hệ toạ độ',
    'grid.lead': 'Mỗi mô hình dùng chung một khung: hoạt ảnh, phương trình, bảng dữ liệu và đồ thị cùng đọc từ một nguồn số liệu duy nhất.',
    'grid.checkTitle': 'Bảng kiểm chứng',
    'grid.checkLead': 'Đối chiếu kết quả số với công thức giải tích, kiểm tra thứ nguyên và dấu của từng đại lượng.',
    'grid.checkCta': 'Mở bảng kiểm chứng →',
    'principles.eyebrow': 'Nguyên tắc',
    'principles.title': 'Đẹp sau,',
    'principles.titleAccent': 'đúng trước.',
    'principles.lead': 'Một mô phỏng chỉ có giá trị khi người học kiểm tra được nó. Vì vậy mỗi màn hình lab đều mở sẵn phần kiểm chứng bên cạnh hoạt ảnh.',
    'principles.1.title': 'Đúng vật lý trước',
    'principles.1.body': 'Mỗi chuyển động được giải từ phương trình chuyển động hoặc nghiệm giải tích. Hoạt ảnh chỉ hiển thị kết quả, không thay thế mô hình.',
    'principles.2.title': 'Đại lượng có đơn vị',
    'principles.2.body': 'Mọi con số hiển thị kèm đơn vị SI. Bảng thứ nguyên chạy song song để phát hiện sai lệch ngay khi thay tham số.',
    'principles.3.title': 'Giới hạn được nêu',
    'principles.3.body': 'Trọng lực không đổi, bỏ qua lực cản, góc nhỏ… mỗi giả thiết đều được ghi rõ để biết mô hình còn đúng tới đâu.',
    'principles.4.title': 'Kiểm chứng tự động',
    'principles.4.body': 'Kết quả số được so với công thức giải tích; sai số tương đối hiển thị minh bạch thay vì che đi.',
    'dash.eyebrow': 'Dashboard',
    'dash.title': 'Thư viện mô hình',
    'dash.lead': 'Mỗi mô hình giải trực tiếp từ phương trình chuyển động và dùng chung một khung: hoạt ảnh, vectơ, phương trình, bảng số liệu, đồ thị và bộ kiểm chứng.',
    'dash.stat.models': 'mô hình',
    'dash.stat.groups': 'nhóm nội dung',
    'dash.stat.units': 'đơn vị',
    'dash.checkLead': 'Bảng kiểm chứng chạy toàn bộ mô hình với tham số mặc định và đối chiếu từng kết quả với công thức giải tích.',
    'dash.recent': 'Thí nghiệm gần đây',
    'dash.saved': 'Ghi chú đã lưu',
    'browser.search': 'Tìm mô hình, khái niệm…',
    'browser.all': 'Tất cả',
    'browser.count': '{shown} / {total} mô hình',
    'browser.emptyTitle': 'Không có mô hình nào khớp',
    'browser.emptyLead': 'Thử từ khoá khác hoặc chọn “Tất cả”.',
    'browser.open': 'Mở phòng lab',
    'sim.play': 'Chạy',
    'sim.pause': 'Tạm dừng',
    'sim.reset': 'Đặt lại',
    'sim.step': 'Bước +1',
    'sim.speed': 'Tốc độ',
    'sim.vectors': 'Vectơ',
    'sim.components': 'Thành phần',
    'sim.trail': 'Quỹ đạo',
    'sim.grid': 'Lưới toạ độ',
    'sim.vectorLegend': 'Xanh dương: v · Đỏ: a / P · Vàng: F / T · Xanh ngọc: N · Nét đứt: thành phần',
    'sim.saveNotebook': 'Lưu vào sổ',
    'sim.saved': 'Đã lưu',
    'sim.params': 'Tham số đầu vào (kéo hoặc nhập số)',
    'sim.customInputHint': 'Nhập giá trị tuỳ chọn hoặc kéo thanh trượt',
    'sim.presets': 'Mẫu thiết lập nhanh',
    'sim.tab.equations': 'Phương trình & Đại lượng',
    'sim.tab.checks': 'Kiểm chứng',
    'sim.tab.graphs': 'Đồ thị',
    'sim.tab.table': 'Bảng số liệu',
    'sim.assumptions': 'Giả thiết & Giới hạn mô hình',
    'sim.formulas': 'Công thức tính đại lượng cần thiết',
    'sim.quantities': 'Chú thích các đại lượng & đơn vị SI',
    'sim.liveState': 'Trạng thái tức thời',
    'sim.analytical': 'Giải tích',
    'sim.numerical': 'Kết quả số',
    'sim.relError': 'Sai số',
    'sim.status': 'Trạng thái',
    'sim.pass': 'Đạt',
    'sim.warn': 'Giới hạn',
    'sim.exportCsv': 'Tải CSV',
    'vectors.eyebrow': 'Phòng thực hành Vectơ',
    'vectors.title': 'Hệ trục vectơ 2D',
    'vectors.lead': '14 bài tập tương tác về đại số vectơ, phép chiếu, tích vô hướng, cân bằng lực và cộng vận tốc trên hệ trục Descartes.',
    'graphs.eyebrow': 'Phân tích Đồ thị',
    'graphs.title': 'Đọc đồ thị & Khớp dữ liệu',
    'graphs.lead': '10 công cụ phân tích độ dốc tiếp tuyến, diện tích có dấu, công, xung lượng và hồi quy bình phương tối thiểu.',
    'validation.eyebrow': 'Kiểm chứng toàn hệ thống',
    'validation.title': 'Bảng kiểm chứng {count} mô hình',
    'validation.lead': 'Chạy tự động toàn bộ thư viện ở tham số mặc định, đối chiếu nghiệm số với công thức giải tích và kiểm tra thứ nguyên SI.',
    'notebook.eyebrow': 'Sổ thí nghiệm',
    'notebook.title': 'Nhật ký thí nghiệm của bạn',
    'notebook.lead': 'Ghi lại cấu hình tham số, kết quả đo và nhận xét vật lý từ bất kỳ mô hình nào.',
    'notebook.new': 'Tạo ghi chú mới',
    'notebook.empty': 'Chưa có ghi chú nào. Hãy mở một mô phỏng và bấm “Lưu vào sổ” hoặc tạo ghi chú mới.',
  },
  en: {
    'lang.label': 'Language',
    'brand.tagline': '2D mechanics',
    'nav.dashboard': 'Dashboard',
    'nav.notebook': 'Notebook',
    'nav.models': 'Models',
    'nav.vectors': 'Vectors',
    'nav.graphs': 'Graphs',
    'nav.validation': 'Validation',
    'nav.principles': 'Principles',
    'cta.lab': 'Open the lab',
    'footer.tagline': 'Physics first, interface second. Every quantity carries units and stated limits.',
    'footer.library': 'Model library',
    'footer.vectors': 'Vector workspace',
    'footer.validation': 'Validation table',
    'footer.principles': 'Design principles',
    'home.badge': 'Physics lab · Mechanics',
    'home.title': 'Physics,',
    'home.titleAccent': 'made visible.',
    'home.lead': 'Change one parameter and watch the path, force vectors and graphs respond at once. Every model solves the equations of motion directly, with built-in checks on formulas, units and signs.',
    'home.models': 'Browse {count} models',
    'home.fact.models': 'mechanics models',
    'home.fact.axes': 'Cartesian coordinate system',
    'home.fact.units': 'units on every quantity',
    'home.fact.hidden': 'hidden formulas',
    'home.close.title': 'Start with a projectile path',
    'home.close.lead': 'Drag the launch angle, switch gravity to the Moon and watch the range change on the same axes.',
    'home.close.cta': 'Open the simulation →',
    'grid.eyebrow': 'Library',
    'grid.title': '{count} models, one coordinate system',
    'grid.lead': 'Every model shares one frame: animation, equations, data table and graphs all read from a single dataset.',
    'grid.checkTitle': 'Validation table',
    'grid.checkLead': 'Compare numerical results with analytic formulas and check the dimensions and signs of each quantity.',
    'grid.checkCta': 'Open the validation table →',
    'principles.eyebrow': 'Principles',
    'principles.title': 'Beauty second,',
    'principles.titleAccent': 'correctness first.',
    'principles.lead': 'A simulation is only useful if the learner can verify it. So every lab screen opens the verification panel right alongside the animation.',
    'principles.1.title': 'Physics first',
    'principles.1.body': 'Every motion is solved from the equations of motion or analytic solution. Animation only renders the numbers; it never replaces the model.',
    'principles.2.title': 'Units on every quantity',
    'principles.2.body': 'Every displayed number carries SI units. A dimensional check runs alongside to flag discrepancies as parameters change.',
    'principles.3.title': 'Stated limits',
    'principles.3.body': 'Constant gravity, zero drag, small-angle limit… each assumption is explicitly documented so you know where the model holds.',
    'principles.4.title': 'Automatic validation',
    'principles.4.body': 'Numerical outputs are compared against analytic formulas; relative errors are shown transparently instead of hidden.',
    'dash.eyebrow': 'Dashboard',
    'dash.title': 'Model library',
    'dash.lead': 'Every model solves the equations of motion directly and shares one workspace: animation, vectors, equations, data table, graphs, and verification.',
    'dash.stat.models': 'models',
    'dash.stat.groups': 'topic groups',
    'dash.stat.units': 'units',
    'dash.checkLead': 'The validation suite runs every model with default parameters and checks each numerical output against analytic formulas.',
    'dash.recent': 'Recent models',
    'dash.saved': 'Saved notes',
    'browser.search': 'Search models, concepts…',
    'browser.all': 'All',
    'browser.count': '{shown} / {total} models',
    'browser.emptyTitle': 'No matching models',
    'browser.emptyLead': 'Try a different keyword or select “All”.',
    'browser.open': 'Open lab',
    'sim.play': 'Play',
    'sim.pause': 'Pause',
    'sim.reset': 'Reset',
    'sim.step': 'Step +1',
    'sim.speed': 'Speed',
    'sim.vectors': 'Vectors',
    'sim.components': 'Components',
    'sim.trail': 'Trajectory',
    'sim.grid': 'Grid',
    'sim.vectorLegend': 'Blue: v · Red: a / P · Amber: F / T · Teal: N · Dashed: components',
    'sim.saveNotebook': 'Save note',
    'sim.saved': 'Saved',
    'sim.params': 'Input parameters (drag or type)',
    'sim.customInputHint': 'Enter custom numeric value or drag slider',
    'sim.presets': 'Quick presets',
    'sim.tab.equations': 'Equations & Quantities',
    'sim.tab.checks': 'Validation',
    'sim.tab.graphs': 'Graphs',
    'sim.tab.table': 'Data Table',
    'sim.assumptions': 'Model Assumptions & Limits',
    'sim.formulas': 'Key Calculation Formulas',
    'sim.quantities': 'Physical Quantities & SI Units',
    'sim.liveState': 'Instantaneous State',
    'sim.analytical': 'Analytic',
    'sim.numerical': 'Numeric',
    'sim.relError': 'Rel. Error',
    'sim.status': 'Status',
    'sim.pass': 'Pass',
    'sim.warn': 'Limit',
    'sim.exportCsv': 'Export CSV',
    'vectors.eyebrow': 'Vector Lab',
    'vectors.title': '2D Vector Workspace',
    'vectors.lead': '14 interactive modules covering vector algebra, projections, dot products, force equilibrium, and relative velocity.',
    'graphs.eyebrow': 'Graph Analysis',
    'graphs.title': 'Graph Reading & Curve Fitting',
    'graphs.lead': '10 interactive instruments for secant/tangent slopes, signed areas, mechanical work, impulse, and least-squares regression.',
    'validation.eyebrow': 'System Validation',
    'validation.title': '{count}-Model Verification Table',
    'validation.lead': 'Runs all models at default parameters, verifying numerical outputs against closed-form analytic solutions and SI dimensions.',
    'notebook.eyebrow': 'Lab Notebook',
    'notebook.title': 'Your Experiment Notebook',
    'notebook.lead': 'Capture parameter sets, measured values, and physics observations from any simulation.',
    'notebook.new': 'New entry',
    'notebook.empty': 'No entries yet. Open any simulation and click “Save note”, or create a new entry.',
  }
};

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('phys_lab_lang');
      return saved === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('phys_lab_lang', lang);
      document.documentElement.lang = lang;
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = (next: Lang) => setLangState(next);

  const t = (key: string, vars?: Record<string, string | number>) => {
    const template = DICTIONARY[lang][key] ?? DICTIONARY.vi[key] ?? key;
    if (!vars) return template;
    return Object.entries(vars).reduce(
      (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
      template
    );
  };

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, t } },
    children
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
