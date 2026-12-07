import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Shield, Scale, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { clearLocalChemModels } from '../chemistry/savedModelsClient';

interface LegalPageProps {
  onNavigate: (path: string) => void;
}

export function TermsPage({ onNavigate }: LegalPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{isEn ? 'Back to Physics Lab' : 'Quay lại Physics Lab'}</span>
      </button>

      <div className="mt-6 border-b border-border pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase text-muted-foreground">
          <Scale className="h-4 w-4" />
          <span>{isEn ? 'Legal Notice' : 'Văn bản quy định'}</span>
        </div>
        <h1 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
          {isEn ? 'Terms of Use' : 'Điều khoản sử dụng'}
        </h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {isEn
            ? 'Effective date: December 2026 · Physics Lab & Chemistry Lab'
            : 'Hiệu lực: Tháng 12/2026 · Áp dụng cho Physics Lab & Chemistry Lab'}
        </p>
      </div>

      <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-foreground/90">
        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '1. Scope of Access & Permitted Use' : '1. Quyền truy cập & Phạm vi sử dụng hợp lệ'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'Physics Lab and Chemistry Lab provide free interactive 2D mechanics simulations, 3D molecular visualization, quantum orbital models, and stoichiometry analyzers for educational, teaching, and self-study purposes. You may run simulations, export charts (CSV/PNG), and export 3D molecular geometry (GLB/OBJ/STL/JSON) for non-commercial academic reports and classroom instruction.'
              : 'Physics Lab và Chemistry Lab cung cấp miễn phí các mô phỏng cơ học 2D, không gian phân tử 3D, mô hình nguyên tử – orbital lượng tử và công cụ phân tích hợp chất/phản ứng nhằm phục vụ mục đích học tập, giảng dạy và tự nghiên cứu. Người dùng được phép chạy mô phỏng, xuất bảng số liệu CSV/PNG và xuất mô hình 3D (GLB/OBJ/STL/JSON) phục vụ bài giảng hoặc báo cáo học thuật.'}
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '2. Prohibited Conduct & API Fair Use' : '2. Các hành vi không được phép & Sử dụng tài nguyên công'}
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
            <li>
              {isEn
                ? 'Do not send automated scraping floods, malformed payloads, or denial-of-service traffic through the molecular lookup proxy endpoints (PubChem, MolView / NCI CADD Resolver, RCSB PDB).'
                : 'Không sử dụng công cụ tự động gửi lượng truy vấn quá mức, dữ liệu độc hại hoặc gây quá tải tới các đầu mối tra cứu hoá học công cộng (PubChem, MolView / NCI CADD Resolver, RCSB PDB).'}
            </li>
            <li>
              {isEn
                ? 'Do not misrepresent this platform as certified laboratory safety instrumentation, clinical medical advice, or industrial engineering sign-off software.'
                : 'Không sử dụng kết quả mô phỏng làm căn cứ thay thế thiết bị đo kiểm định chuẩn, tư vấn y tế lâm sàng hoặc phê duyệt an toàn công nghiệp.'}
            </li>
            <li>
              {isEn
                ? 'Do not remove attribution for external open chemical data sources (NCBI PubChem, MolView, RCSB Protein Data Bank) when citing externally retrieved 3D conformers.'
                : 'Không xóa ghi nhận nguồn dữ liệu mở quốc tế (NCBI PubChem, MolView, RCSB PDB) khi trích dẫn toạ độ phân tử tải từ các cơ sở dữ liệu này.'}
            </li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '3. Scientific Accuracy & Model Boundaries' : '3. Miễn trừ trách nhiệm khoa học & Giới hạn mô hình'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'Physics simulations document explicit assumptions (such as frictionless planes, small-angle limits, or point-mass idealizations). In Chemistry Lab, 3D structures generated without external conformers use deterministic classical algorithms—VSEPR geometry, Hooke-spring molecular mechanics force fields, and Newton/steepest-descent energy minimization (No AI)—and provide approximate educational conformations rather than research-grade ab-initio DFT or X-ray crystallography coordinates.'
              : 'Các mô phỏng vật lý đều nêu rõ giả thiết đơn giản hoá (mặt phẳng không ma sát, dao động góc nhỏ, chất điểm lý tưởng). Trong Chemistry Lab, các cấu trúc 3D dựng tự động khi không có toạ độ thực nghiệm sử dụng thuần thuật toán cổ điển (hình học VSEPR, trường lực cơ học phân tử với lò xo liên kết – góc cân bằng và tối ưu theo định luật Newton — không dùng AI), mang giá trị trực quan hoá gần đúng thay vì kết quả tinh thể học tia X hay tính toán DFT chuyên sâu.'}
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '4. Service Availability & Updates' : '4. Duy trì dịch vụ & Thay đổi điều khoản'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'We may refine simulation solvers, update molecular lookup fallbacks, or revise these terms to reflect operational updates. Continued use after updates constitutes acceptance of the revised terms.'
              : 'Hệ thống có thể được cập nhật thuật toán giải phương trình, mở rộng bộ chuẩn dữ liệu phân tử hoặc điều chỉnh Điều khoản sử dụng để phù hợp thực tế vận hành mà vẫn giữ cam kết minh bạch cho người học.'}
          </p>
        </section>
      </div>
    </main>
  );
}

export function PrivacyPage({ onNavigate }: LegalPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [cleared, setCleared] = useState(false);

  const handleClearLocalData = () => {
    try {
      localStorage.removeItem('phys_lab_recent_v1');
      localStorage.removeItem('phys_lab_notebook_v1');
      localStorage.removeItem('phys_lab_telemetry_opt_out');
      clearLocalChemModels();
      setCleared(true);
    } catch {
      setCleared(true);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{isEn ? 'Back to Physics Lab' : 'Quay lại Physics Lab'}</span>
      </button>

      <div className="mt-6 border-b border-border pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase text-muted-foreground">
          <Shield className="h-4 w-4" />
          <span>{isEn ? 'Data Transparency' : 'Minh bạch dữ liệu'}</span>
        </div>
        <h1 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
          {isEn ? 'Privacy Policy' : 'Chính sách bảo mật'}
        </h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {isEn
            ? 'Effective date: December 2026 · Zero personal accounts required'
            : 'Hiệu lực: Tháng 12/2026 · Không yêu cầu đăng nhập hay thu thập hồ sơ cá nhân'}
        </p>
      </div>

      <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-foreground/90">
        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '1. Data We Do Not Collect' : '1. Dữ liệu chúng tôi KHÔNG thu thập'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'Physics Lab and Chemistry Lab do not require user registration and do not collect names, email addresses, passwords, payment details, GPS location, or cross-site advertising tracking cookies.'
              : 'Physics Lab và Chemistry Lab không yêu cầu tạo tài khoản và không thu thập họ tên, email, mật khẩu, thông tin thanh toán, định vị GPS hay cookie theo dõi quảng cáo liên trang.'}
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '2. Browser-Local Storage (Your Device Only)' : '2. Dữ liệu lưu cục bộ trên trình duyệt của bạn'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'To preserve your workspace preferences without an account, the browser stores only non-personal local state:'
              : 'Để giữ tiện ích làm việc mà không cần đăng nhập, trình duyệt chỉ lưu cục bộ các mục kỹ thuật sau trên chính thiết bị của bạn:'}
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
            <li>
              <strong className="text-foreground">phys_lab_lang</strong>:{' '}
              {isEn ? 'Selected display language (VI or EN).' : 'Ngôn ngữ hiển thị bạn đã chọn (VI hoặc EN).'}
            </li>
            <li>
              <strong className="text-foreground">phys_lab_recent_v1</strong>:{' '}
              {isEn ? 'Up to 8 recently opened physics simulation IDs.' : 'Danh sách tối đa 8 mô hình vật lý bạn vừa mở gần đây.'}
            </li>
            <li>
              <strong className="text-foreground">chem_lab_saved_models_v1</strong>:{' '}
              {isEn ? '3D molecular scenes you explicitly choose to save in Chemistry Lab.' : 'Các cấu trúc phân tử 3D bạn chủ động bấm “Lưu mô hình” trong Chemistry Lab.'}
            </li>
            <li>
              <strong className="text-foreground">phys_lab_telemetry_opt_out</strong>:{' '}
              {isEn
                ? 'Your choice to disable anonymous solver performance timing counters (controlled anytime from the footer).'
                : 'Trạng thái tắt/bật thống kê hiệu năng giải phương trình ẩn danh (có thể bật hoặc tắt bất kỳ lúc nào ở chân trang).'}
            </li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-medium text-foreground">
            {isEn ? '3. External Chemistry Databases (User-Initiated Queries)' : '3. Kết nối tới cơ sở dữ liệu hoá học công cộng'}
          </h2>
          <p className="text-muted-foreground">
            {isEn
              ? 'Only when you explicitly search for a chemical formula or run External Verification in Chemistry Lab, the formula or compound name (e.g. C5H10O5 or aspirin) is sent—without any personal identifiers—to public scientific APIs including NCBI PubChem, MolView / NCI CADD Resolver, and RCSB Protein Data Bank to fetch verified 3D molecular geometry.'
              : 'Chỉ khi bạn chủ động bấm tìm kiếm công thức hoá học hoặc chạy kiểm chứng cấu trúc trong Chemistry Lab, chuỗi công thức/tên chất (ví dụ C5H10O5, aspirin) mới được gửi — hoàn toàn không kèm định danh cá nhân — tới các thư viện khoa học công cộng như NCBI PubChem, MolView / NCI CADD Resolver và RCSB PDB để lấy toạ độ 3D chuẩn.'}
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg font-medium text-foreground">
            {isEn ? '4. Manage & Erase Local Data' : '4. Quyền kiểm soát & Xoá dữ liệu cục bộ'}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {isEn
              ? 'You can clear all locally stored simulation history, saved 3D molecular scenes, and preferences from this browser with one click.'
              : 'Bạn có thể xoá sạch lịch sử mô phỏng gần đây và toàn bộ mô hình phân tử 3D đã lưu cục bộ khỏi trình duyệt này bất kỳ lúc nào.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleClearLocalData}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {isEn ? 'Clear local browser data' : 'Xoá dữ liệu đã lưu trên trình duyệt'}
              </span>
            </button>
            {cleared && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isEn
                    ? 'Local browser storage cleared.'
                    : 'Đã xoá toàn bộ dữ liệu lưu cục bộ trên trình duyệt.'}
                </span>
              </span>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
