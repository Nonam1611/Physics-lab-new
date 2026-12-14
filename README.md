# Physics Lab, Chemistry Lab & Biology Lab — Nền Tảng Mô Phỏng Khoa Học 2D & 3D

Ứng dụng mô phỏng khoa học song ngữ (**Tiếng Việt / English**) chạy trên kiến trúc **React 19 + Vite SPA + Express API Server**, cung cấp **142 mô hình vật lý tương tác**, các phân hệ chuyên sâu **Mechanics / EM / CFD / N-Body / FEA**, **Chemistry Lab 3D** (Phân tử VSEPR, Nguyên tử, Orbital, Thế giới Vi mô, Buồng Phản ứng 2.5D), **Hạt nhân / Bức xạ / Quark**, **Biology & Protein Lab 3D**, **10 công cụ phân tích đồ thị**, bộ kiểm định tự động toàn thư viện và **Sổ tay thí nghiệm** cục bộ.

---

## Tính năng chính

- **142 mô hình Vật lý (12 chủ đề)**: Động học 1D/2D, Chuyển động ném & quỹ đạo, Định luật Newton & Động lực học, Công & Bảo toàn năng lượng, Va chạm & Động lượng, Dao động & Sóng cơ, Chất lưu, Nhiệt động lực học, Điện từ học, Mạch điện xoay chiều RLC, Quang hình & Giao thoa sóng, và Thiên văn / Quỹ đạo hấp dẫn.
- **Bộ giải số RK4 & Kiểm định giải tích**: Tích phân số Runge-Kutta bậc 4 theo bước thời gian, vẽ quỹ đạo, hiển thị đồng thời vector vận tốc / gia tốc / lực / phản lực **kèm vector thành phần nét đứt** (`vₓ, vᵧ, Pₓ, Pᵧ, F_dh, ...`), nhập trực tiếp tham số đầu vào tuỳ chọn, chú thích đại lượng SI & bảng đối chiếu sai số giải tích.
- **Phân hệ Mô phỏng Chuyên sâu**: Mechanics Lab (`#/mechanics`), Điện Từ học (`#/em`), CFD Navier–Stokes 2D (`#/cfd`), N-Body (`#/nbody`), FEA (`#/fea`), Chemistry Lab (`#/chemistry`), Buồng Phản ứng 2.5D (`#/chemistry/reaction-chamber`), Nuclear/Radiation/Quark, và Biology & Protein Explorer 3D (`#/biology`).
- **10 Công cụ Đồ thị (`#/graphs`)**: Độ dốc cát tuyến, diện tích dưới đường cong (tích phân số), đồ thị pha, phân tích hồi quy và dao động.
- **Kiểm định toàn bộ 142 mô hình (`#/validation`)**: Chạy kiểm tra tính hữu hạn, biên tọa độ, độ nhạy tham số và sai số giải tích cho toàn bộ thư viện mô hình.
- **Sổ tay thí nghiệm & Xuất dữ liệu**: Lưu bộ tham số, kết quả tóm tắt (`localStorage`) và xuất dữ liệu `.csv` / mô hình 3D trực tiếp trên trình duyệt.
- **Song ngữ VI / EN**: Chuyển đổi ngôn ngữ tức thì trên toàn bộ giao diện và tài liệu công thức.

---

## Công nghệ sử dụng

- **React 19** + **TypeScript** + **Three.js**
- **Express** (`server.ts`) + **Vite** + **Tailwind CSS v4**
- **Lucide React** + **Radix UI**
- Định tuyến SPA dạng hash (`#/sims/...`, `#/graphs`, `#/validation`, `#/chemistry/...`, `#/biology/...`, `#/dashboard`).

---

## Bảo mật & Quyền riêng tư

- **API Proxy bảo mật phía server**: Các truy vấn tra cứu hoá học / sinh học công cộng (PubChem, RCSB PDB, MolView) đi qua các tuyến Express server với danh sách tên miền cho phép (allowlist), giới hạn tần suất (rate limit), kiểm tra sở hữu mô hình đã lưu theo khóa trình duyệt (`X-Chem-Client-Key`), và xác thực quyền quản trị cho các thao tác hệ thống.
- **Lưu trữ cục bộ**: Dữ liệu sổ tay thí nghiệm và lịch sử mô hình gần đây chỉ lưu trong `localStorage` của trình duyệt người dùng.
- File `.gitignore` đã cấu hình sẵn để loại trừ `node_modules/`, `dist/`, `.vite/`, `.env*` (trừ `.env.example`), log và tệp cấu hình IDE.

---

## Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **Node.js** `>= 18` (khuyến nghị `20+`)
- `npm` hoặc `bun`

### Các bước chạy

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy server phát triển (http://localhost:3000)
npm run dev

# 3. Kiểm tra kiểu TypeScript
npm run lint

# 4. Build bản production (thư mục dist/)
npm run build

# 5. Xem trước bản build production
npm run preview
```

---

## Hướng dẫn đưa mã nguồn lên GitHub (Public Repository)

1. Tạo một repository mới (Public, **không** tích chọn thêm README/gitignore mặc định để tránh xung đột) trên GitHub.
2. Chạy các lệnh sau trong thư mục gốc của dự án:

```bash
# Khởi tạo git (nếu chưa có .git)
git init
git branch -M main

# Kiểm tra danh sách tệp chuẩn bị commit (đảm bảo không có .env, node_modules, dist)
git status

# Thêm và commit toàn bộ mã nguồn
git add .
git commit -m "Initial commit: Physics Lab 2D interactive simulations"

# Kết nối tới repository GitHub của bạn và đẩy code lên
git remote add origin https://github.com/<TEN_TAI_KHOAN>/<TEN_REPO>.git
git push -u origin main
```

---

## Triển khai (Deploy) miễn phí

Vì ứng dụng sử dụng **hash routing** (`#/...`) và không cần backend:

- **Vercel / Netlify / Cloudflare Pages**: Kết nối trực tiếp repo GitHub -> Build command: `npm run build` -> Output directory: `dist`.
- **GitHub Pages**: Build `npm run build` và publish nội dung thư mục `dist/` (hoặc cấu hình GitHub Actions triển khai từ nhánh `main`).
