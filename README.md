# Physics Lab 2D — Phòng Thí Nghiệm Cơ Học & Vật Lý Tương Tác

Ứng dụng mô phỏng vật lý 2D song ngữ (**Tiếng Việt / English**) chạy hoàn toàn phía trình duyệt (client-side), cung cấp **121 mô hình thí nghiệm tương tác**, **14 công cụ vector**, **10 công cụ phân tích đồ thị**, bộ kiểm định tự động **121/121 mô hình**, và **Sổ tay thí nghiệm** lưu cục bộ trên `localStorage`.

---

## Tính năng chính

- **121 mô hình mô phỏng (12 chủ đề)**: Động học 1D/2D, Chuyển động ném & quỹ đạo, Định luật Newton & Động lực học, Công & Bảo toàn năng lượng, Va chạm & Động lượng, Dao động & Sóng cơ, Chất lưu, Nhiệt động lực học, Điện từ học, Mạch điện xoay chiều RLC, Quang hình & Giao thoa sóng, và Thiên văn / Quỹ đạo hấp dẫn.
- **Bộ giải số RK4 & Kiểm định giải tích**: Tích phân số Runge-Kutta bậc 4 theo bước thời gian, vẽ quỹ đạo, hiển thị đồng thời vector vận tốc / gia tốc / lực / phản lực **kèm vector thành phần nét đứt** (`vₓ, vᵧ, Pₓ, Pᵧ, F_dh, ...`), nhập trực tiếp tham số đầu vào tuỳ chọn, chú thích đại lượng SI & bảng đối chiếu sai số giải tích.
- **14 Công cụ Vector (`#/vectors`)**: Tổng hợp, phân tích thành phần, tích vô hướng, tích có hướng 2D, động lượng, hợp lực trên mặt phẳng nghiêng, v.v.
- **10 Công cụ Đồ thị (`#/graphs`)**: Độ dốc cát tuyến, diện tích dưới đường cong (tích phân số), đồ thị pha, phân tích hồi quy và dao động.
- **Kiểm định toàn bộ 121 mô hình (`#/validation`)**: Chạy kiểm tra tính hữu hạn, biên tọa độ, độ nhạy tham số và sai số giải tích cho toàn bộ thư viện mô hình.
- **Sổ tay thí nghiệm (`#/notebook`) & Xuất CSV**: Lưu bộ tham số, kết quả tóm tắt và xuất dữ liệu mẫu `.csv` trực tiếp trên trình duyệt.
- **Song ngữ VI / EN**: Chuyển đổi ngôn ngữ tức thì trên toàn bộ giao diện và tài liệu công thức.

---

## Công nghệ sử dụng

- **React 19** + **TypeScript**
- **Vite** + **Tailwind CSS v4**
- **Lucide React** (biểu tượng giao diện)
- Định tuyến SPA dạng hash (`#/sims/...`, `#/vectors`, `#/graphs`, `#/validation`, `#/notebook`, `#/dashboard`) giúp triển khai dễ dàng trên mọi dịch vụ static hosting (GitHub Pages, Vercel, Netlify, Cloudflare Pages).

---

## Bảo mật & Quyền riêng tư

- **100% Client-side**: Mọi tính toán vật lý đều chạy trực tiếp trên trình duyệt người dùng, không gọi backend bên ngoài và **không cần API key hay biến môi trường bí mật**.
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
