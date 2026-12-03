# Môi trường demo (QA-06)

Hướng dẫn dựng một môi trường demo sạch, lặp lại được, chạy hoàn toàn trên máy cá nhân (Windows, 8 GB RAM). Demo dùng một database riêng tên `ielts_water_demo`, **không đụng tới** database phát triển `ielts_water`.

Mọi dữ liệu demo đều được đánh dấu rõ: tên hiển thị kết thúc bằng "(demo)", email dạng `*@example.test`, các khoản thanh toán đã seed được đánh dấu test mode (provider `seed`). Không có tài khoản Arena giả hay bảng xếp hạng giả: Arena được trình diễn trực tiếp bằng hai học viên. Không có điểm AI giả: chấm Writing/Speaking bằng AI để dành cho phần demo trực tiếp.

## 1. Cần có trước

- Node 24, `npm install` đã chạy ở thư mục gốc repo.
- Docker Desktop.
- Đã tạo client Prisma (thư mục sinh ra không nằm trong git), một lần sau khi clone hoặc khi schema đổi, từ thư mục gốc repo: `cd apps/api; npx prisma generate`.
- File `apps/api/.env` đã có cấu hình MinIO (`STORAGE_DRIVER=s3`, `S3_ENDPOINT=http://localhost:19000`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`). `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` phải trùng với `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` bạn đặt khi tạo container MinIO ở bước 2. Mẫu nằm trong `apps/api/.env.example`. MinIO bắt buộc: gia sư chỉ hiện trong danh sách khi có ảnh đại diện, và ảnh được lưu trong MinIO.

## 2. Bật Postgres và MinIO

Nếu hai container `demo-postgres` và `demo-minio` đã tồn tại:

```powershell
docker start demo-postgres demo-minio
```

Nếu chưa có, tạo mới (đặt user/mật khẩu MinIO của bạn, không commit vào git):

```powershell
docker run -d --name demo-postgres -p 127.0.0.1:15432:5432 `
  -e POSTGRES_DB=ielts_water -e POSTGRES_USER=ielts_water -e POSTGRES_PASSWORD=ielts_water_dev `
  postgres:16-alpine

docker run -d --name demo-minio -p 127.0.0.1:19000:9000 -p 127.0.0.1:19001:9001 `
  -e MINIO_ROOT_USER=<tên-người-dùng> -e MINIO_ROOT_PASSWORD=<mật-khẩu> `
  -v demo-minio-data:/bitnami/minio/data bitnamilegacy/minio:latest
```

Bucket được `npm run demo:setup` tự tạo nếu chưa có. Đừng chạy `npm run storage:init` cho demo: lệnh đó khởi động cả ứng dụng với `DATABASE_URL` trong `.env` (database dev) và có thể GHI vào database dev (ví dụ đánh dấu các trận Arena đang chạy là đã bỏ dở).

## 3. Dựng dữ liệu demo

**Mỗi khối lệnh trong tài liệu này bắt đầu từ thư mục gốc repo** (mở terminal mới ở đó, hoặc `cd` về gốc trước khi chạy khối tiếp theo).

Chọn một mật khẩu chung cho các tài khoản demo (tối thiểu 10 ký tự). Mật khẩu chỉ nằm trong biến môi trường của cửa sổ terminal, không ghi vào file nào. Dùng dấu nháy đơn trong PowerShell để ký tự dollar không bị PowerShell diễn giải:

```powershell
cd apps/api
$env:DEMO_PASSWORD = '<mật khẩu bạn chọn>'
npm run demo:setup
```

Lệnh này (mất khoảng 1 phút) sẽ:

1. Tạo bucket MinIO nếu chưa có, tạo database `ielts_water_demo` nếu chưa có, chạy migration.
2. Nạp nội dung có sẵn: Listening (10 đề), Writing (40 đề), Speaking (52 chủ đề, 10 mock test).
3. **Xoá toàn bộ người dùng và dữ liệu của họ trong `ielts_water_demo`**, rồi tạo lại bộ dữ liệu demo bên dưới. Chạy lại bao nhiêu lần cũng ra cùng một kết quả.

Các lớp bảo vệ cứng: từ chối chạy nếu `NODE_ENV=production`, nếu máy chủ database không phải `localhost`/`127.0.0.1`, hoặc nếu tên database khác đúng `ielts_water_demo`, hoặc nếu địa chỉ có query string hay ký tự mã hoá trong tên database (mật khẩu có ký tự đặc biệt phải được mã hoá phần trăm, ví dụ `@` thành `%40`). Địa chỉ mặc định là `postgresql://ielts_water:ielts_water_dev@localhost:15432/ielts_water_demo` (giá trị dev công khai); muốn đổi cổng thì đặt `DEMO_DATABASE_URL`.

Nên chạy lại `demo:setup` vào buổi sáng (hoặc tối hôm trước) ngày demo: buổi học "sắp tới" và các mốc thời gian được tính từ thời điểm chạy.

## 4. Chạy API với database demo

Mở terminal thứ nhất:

```powershell
cd apps/api
npm run demo:start     # build rồi lắng nghe cổng 3001
```

`demo:start` áp dụng cùng các lớp bảo vệ như `demo:setup` và tự đặt môi trường demo, đè lên `apps/api/.env`:

- Database là `ielts_water_demo`. **Một địa chỉ duy nhất điều khiển cả hai lệnh**: `DEMO_DATABASE_URL` (mặc định là Postgres local ở bước 2). Nếu bạn đổi nó, đặt cùng giá trị trước khi chạy cả `demo:setup` và `demo:start`; không cần đặt `DATABASE_URL` bằng tay.
- Email đi ra **console**, không gửi mail thật, kể cả khi `.env` có SMTP: mã xác minh và mã đặt lại mật khẩu được in trong log của terminal này. `AUTH_EMAIL_VERIFICATION=optional`, nên tài khoản đăng ký mới đăng nhập được ngay.
- `IDENTITY_PROVIDER=mock`: trang mô phỏng xác minh danh tính (có nhãn rõ là mô phỏng, không chạy được ở production).
- `PAYMENT_PROVIDER` **giữ nguyên theo `apps/api/.env`** (`payos` hoặc `none`; từ PAY-06 không còn thanh toán mô phỏng). Với `none`, trang đặt lịch báo thanh toán chưa sẵn sàng. Muốn đặt lịch có trả tiền khi demo, cần payOS (`PAYMENT_PROVIDER=payos` cùng ba khoá `PAYOS_*`) và một địa chỉ HTTPS công khai (tunnel / launcher chia sẻ) trỏ về API để payOS gọi webhook `/api/v1/payments/webhook/payos`: chạy local thuần tuý vẫn xem tutor và đặt giờ được, nhưng xác nhận thanh toán thì không. Các buổi học đã seed (đã xong, đánh giá, thu nhập, khiếu nại, buổi sắp tới) không cần payOS, và huỷ/hoàn tiền chúng hoạt động bình thường (hoàn ngay trong sổ cái, không gọi cổng thanh toán). **Lưu ý:** nếu `.env` còn `PAYMENT_PROVIDER=mock` hoặc `sepay` (đã bị gỡ ở PAY-06), server sẽ không khởi động: đổi thành `payos` hoặc `none`. Xem `docs/architecture/pay-06-remove-mock-sepay.md`.
- Khi khởi động, script in ra cấu hình đang bật (không in khoá hay mật khẩu). Hãy kiểm tra dòng `email    : console` trước khi demo. Ví dụ:

  ```
  database : ielts_water_demo (localhost)
  email    : console (codes are printed in this log, nothing is sent)
  payments : none (paid bookings unavailable)   # hoặc: payos (REAL money: payOS)
  identity : mock (simulated)
  storage  : s3 (http://localhost:19000, bucket ielts-water-audio)
  speech   : off (no pronunciation scoring)
  AI       : gemini
  ```
- Chấm bài bằng AI cần `AI_PROVIDER`/`GEMINI_API_KEY` trong `.env` (tuỳ chọn). Nếu để trống, các tính năng AI báo "chưa khả dụng" thay vì bịa kết quả.

## 5. Build và chạy web

Terminal thứ hai (dùng bản build, nhẹ hơn nhiều so với `next dev`):

```powershell
cd apps/web
npm run build
npm run start        # http://localhost:3000, tự chuyển /api/v1 sang API ở cổng 3001
```

## 6. Tài khoản demo

Tất cả dùng chung mật khẩu `DEMO_PASSWORD` bạn đã đặt (không ghi trong repo).

| Email | Tên hiển thị | Vai trò |
|---|---|---|
| `demo.hocvien@example.test` | Minh Anh (demo) | Học viên chính, có lịch sử học |
| `demo.hocvien2@example.test` | Quốc Bảo (demo) | Học viên thứ hai, dùng để đấu Arena ở trình duyệt khác |
| `demo.admin@example.test` | Quản trị viên (demo) | Admin |
| `demo.tutor.thuha@example.test` | Cô Thu Hà (demo) | Gia sư, Writing và Reading, band 8.0 |
| `demo.tutor.ducminh@example.test` | Thầy Đức Minh (demo) | Gia sư, Speaking và Listening, band 7.5 |
| `demo.tutor.hailinh@example.test` | Cô Hải Linh (demo) | Gia sư, bốn kỹ năng, band 7.0 |
| `demo.ungvien@example.test` | Ngọc Lan (demo) | Ứng viên gia sư, hồ sơ đang chờ duyệt |

### Dữ liệu đi kèm

- **Học viên chính**: chuỗi ngày học liên tục (khoảng 12 ngày, mỗi ngày một hoạt động); 4 bài Reading, 6 bài Listening (2 đề đầy đủ, 4 phần luyện), 2 bài Writing có bài viết thật, 2 phiên Speaking (không có file ghi âm); 14 từ vựng đã lưu (6 từ đến hạn ôn); vài thông báo (từ vựng đến hạn, đặt lịch thành công, bình luận mới).
- **Cộng đồng**: 6 bài viết tiếng Việt về việc học IELTS, kèm 14 bình luận, lượt bình chọn và thẻ.
- **Gia sư**: 3 gia sư đã duyệt, có tiêu đề, giới thiệu, band, mức giá, lịch rảnh hằng tuần và ảnh đại diện (hình tạo tự động với chữ cái đầu, lưu trong MinIO).
- **Đặt lịch và thanh toán (test mode)**: 4 buổi học đã xong và có đánh giá (đã chuyển tiền cho gia sư), 1 buổi sắp tới đã xác nhận (seed trực tiếp, provider `seed`; thanh toán mới cần payOS), 1 buổi học đã xong có báo cáo sự cố đang mở. Sổ cái cân bằng (tổng bằng 0).
- **Trang `/admin/disputes`** có đúng 1 khiếu nại đang mở; hàng chờ duyệt gia sư có 1 hồ sơ.

### Lưu ý về những gì hiển thị

- Các bài Reading demo được lưu trên tài khoản theo đúng dạng đồng bộ của web, nên chúng xuất hiện ở **Progress** (tổng quan, chuỗi ngày học, thống kê theo dạng câu hỏi, lịch sử). Các trang xem lại của Reading đọc dữ liệu lưu trong trình duyệt nên **không** hiển thị các bài này; trong lịch sử Progress, bài Reading hiện tên bài, chế độ và thời gian nhưng chưa có cột điểm (chỉ Listening có điểm trong danh sách).
- Phiên Speaking demo không có ghi âm, nên không tính vào chuỗi ngày học hay tiến độ Speaking.
- Bài Writing không có điểm AI. Để cho phần demo trực tiếp (cần cấu hình AI).

## 7. Đặt lại về trạng thái ban đầu

Chạy lại `npm run demo:setup` (bước 3), sau khi dừng API. Nó xoá người dùng, bài làm, bài viết, đặt lịch, đơn hàng, sổ cái và các trận Arena trong `ielts_water_demo`, xoá trong MinIO các ảnh đại diện, file ghi âm và tài liệu gia sư mà database demo đang tham chiếu (chỉ các khoá đọc từ database demo), rồi dựng lại. Giọng đọc của giám khảo AI được lưu đệm trong MinIO không gắn với người dùng nên không bị xoá. Sổ cái bị khoá chống sửa/xoá bằng trigger của database; script tạm tắt trigger đó, chỉ trong `ielts_water_demo` và trong một transaction, rồi bật lại. Database `ielts_water` không bị chạm tới.

Muốn xoá hẳn database demo: `DROP DATABASE` không xoá các file trong MinIO, nên 7 ảnh đại diện của lần dựng gần nhất sẽ còn lại (vài chục KB, vô hại; xoá tay trong bảng điều khiển MinIO ở `http://localhost:19001` nếu muốn): `docker exec demo-postgres psql -U ielts_water -d postgres -c "DROP DATABASE ielts_water_demo"`.

## 8. Mẹo cho máy 8 GB RAM

- Chỉ bật cái cần: Postgres, MinIO, API (một tiến trình Node), web bản build. Không chạy `next dev`, `nest start --watch`, Expo hay vitest song song.
- API: chỉ dùng `npm run demo:start`, **không bao giờ** `npm run start` (lệnh đó bỏ qua mọi lớp bảo vệ và cấu hình demo, sẽ dùng database dev và email thật). Web: `npm run build` + `npm run start` thay vì `next dev`.
- Trước demo: đóng Docker Desktop dashboard, bỏ các container không dùng (`docker ps`), đóng bớt tab trình duyệt. Có thể giới hạn bộ nhớ của Docker Desktop (WSL2) khoảng 2 GB trong `%UserProfile%\.wslconfig`.
- Nếu phải chạy test: `npx vitest run --maxWorkers=2`.
- Sau demo: dừng API và web (Ctrl+C), rồi `docker stop demo-postgres demo-minio`.
- Demo Arena cần hai trình duyệt (hoặc một cửa sổ ẩn danh) đăng nhập bằng hai học viên khác nhau.
