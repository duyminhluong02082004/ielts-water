# Hướng dẫn cài đặt và khởi chạy (môi trường demo, QA-06)

Hướng dẫn dựng một môi trường demo sạch, lặp lại được, chạy hoàn toàn trên máy cá nhân (Windows, 8 GB RAM). Demo dùng một database riêng tên `ielts_water_demo`, **không đụng tới** database phát triển `ielts_water`.

Sau khi cài xong, xem [Hướng dẫn sử dụng](user-guide.md) để thử các chức năng theo từng vai trò.

**Hai môi trường khác nhau, đừng nhầm:**

| | Demo local (tài liệu này) | Môi trường chia sẻ của nhóm |
|---|---|---|
| Database | `ielts_water_demo` trên máy bạn | `ielts_water_shared` trên máy của thành viên nhóm, truy cập qua tunnel |
| Tài khoản | `demo.*@example.test`, mật khẩu do bạn đặt qua `DEMO_PASSWORD` | Người dùng thật và tài khoản trưng bày `showcase.*@example.test` (mục 9). Thông tin đăng nhập do nhóm cung cấp riêng, không có trong repo |
| Thanh toán | Theo `apps/api/.env` (mặc định tắt) | payOS thật (tiền thật) |
| Thời gian hoạt động | Khi bạn bật | Chỉ khi máy chủ của nhóm đang bật, không đảm bảo 24/7 |

Mọi dữ liệu demo đều được đánh dấu rõ: tên hiển thị kết thúc bằng "(demo)", email dạng `*@example.test`, các khoản thanh toán đã seed được đánh dấu test mode (provider `seed`). `ielts_water_demo` không có tài khoản Arena giả hay bảng xếp hạng giả: Arena được trình diễn trực tiếp bằng hai học viên (riêng database chia sẻ có dữ liệu trưng bày tuỳ chọn, xem mục 9). Không có điểm AI giả: chấm Writing/Speaking bằng AI để dành cho phần demo trực tiếp.

## 1. Cần có trước

### Phần mềm

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | 24.x | Phiên bản CI dùng (`engines` trong `package.json`) |
| npm | đi kèm Node 24 | |
| Git | bất kỳ | Để clone repository |
| Docker Desktop | bản mới | Chạy PostgreSQL 16 và MinIO |
| Trình duyệt | Chrome hoặc Edge bản mới | Listening dùng giọng đọc có sẵn của trình duyệt; Speaking cần quyền micro |
| Expo Go (tùy chọn) | theo Expo SDK 57 | Chỉ khi muốn chạy app Mobile trên điện thoại |

Các lệnh dưới đây viết cho PowerShell trên Windows. Nếu repository đang ở chế độ private, tài khoản GitHub của bạn cần được cấp quyền đọc thì mới clone được.

### Cài đặt lần đầu

```powershell
git clone https://github.com/duyminhluong02082004/ielts-water.git
cd ielts-water
npm ci                                   # cài dependencies cho apps/web và apps/api (npm workspace)
cd apps/api
Copy-Item .env.example .env              # tạo file cấu hình, không commit file này
npx prisma generate                      # tạo Prisma client (lặp lại khi schema thay đổi)
```

### Cấu hình `apps/api/.env`

Mở `apps/api/.env` vừa tạo và sửa:

- **Bắt buộc cho demo:** cấu hình MinIO.
  - Đặt `STORAGE_DRIVER=s3` và điền `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Hai giá trị này phải trùng `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` bạn đặt khi tạo container MinIO ở bước 2.
  - Các giá trị `S3_ENDPOINT=http://localhost:19000`, `S3_REGION`, `S3_BUCKET` trong mẫu dùng được ngay.
  - MinIO là bắt buộc vì gia sư chỉ hiện trong danh sách khi có ảnh đại diện, và ảnh được lưu trong MinIO.
- **Tùy chọn:** các dịch vụ ngoài. Để trống thì chức năng tương ứng báo "chưa khả dụng", phần còn lại vẫn chạy.

| Chức năng | Biến cần đặt |
|---|---|
| AI: giải thích, chấm Writing và Speaking, AI Tutor, AI Coach | `AI_PROVIDER=gemini`, `GEMINI_API_KEY`. Kiểm tra bằng `npm run ai:check` |
| Chấm phát âm và giọng giám khảo AI (Speaking) | `PRONUNCIATION_PROVIDER=azure`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (cần cả MinIO) |
| Tra nghĩa nhanh (Reading) | `DEEPL_API_KEY` |
| Thanh toán đặt lịch và Premium | `PAYMENT_PROVIDER=payos` và ba khoá `PAYOS_*` (tiền thật, xem mục 4) |

Không commit `.env` và không chia sẻ khoá API thật.

`DEMO_PASSWORD` **không** cần ghi vào `.env`: đặt trong cửa sổ terminal ở bước 3.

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

### Mobile (tùy chọn)

Terminal thứ ba, khi API đang chạy. Mobile là package riêng, cài trong thư mục của nó:

```powershell
cd apps/mobile
npm install
npx expo start          # quét mã QR bằng Expo Go (điện thoại cùng mạng Wi-Fi với máy tính)
npx expo start --web    # hoặc mở bản web của app trong trình duyệt
```

Điện thoại cùng Wi-Fi tự tìm API ở cổng 3001 của máy đang chạy `expo start`. Ở mạng khác, đặt `EXPO_PUBLIC_API_URL` trong `apps/mobile/.env` (xem `apps/mobile/.env.example` và [`apps/mobile/README.md`](../../apps/mobile/README.md)). Trên máy 8 GB RAM, không chạy Expo song song với web khi đang demo (mục 8).

### Địa chỉ truy cập local

| Thành phần | Địa chỉ |
|---|---|
| Web | `http://localhost:3000` |
| API | `http://localhost:3001/api/v1` (kiểm tra tiến trình: `http://localhost:3001/api/v1/health`) |
| PostgreSQL demo | `localhost:15432`, database `ielts_water_demo` |
| MinIO (API S3 / bảng điều khiển) | `http://localhost:19000` / `http://localhost:19001` |

### Dừng hệ thống

1. Nhấn Ctrl+C ở terminal chạy web, API (và Expo nếu có).
2. Dừng container: `docker stop demo-postgres demo-minio`. Dữ liệu vẫn còn, lần sau chỉ cần `docker start` (bước 2) rồi chạy lại bước 4 và 5. Không cần chạy lại `demo:setup`.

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

Về vai trò kỹ thuật: tất cả đều là `LEARNER`, trừ `demo.admin` là `ADMIN`. Gia sư là người học có hồ sơ gia sư đã được duyệt.

### Bài kiểm tra đầu vào bắt buộc

Mọi tài khoản `LEARNER` chưa làm bài kiểm tra đầu vào sẽ được chuyển tới `/placement` ở hầu hết các trang. Các trang được mở trong lúc này: tài khoản, cài đặt, điều khoản, đăng nhập. `demo:setup` không tạo sẵn kết quả kiểm tra đầu vào, nên **cả học viên và gia sư demo** đều gặp bài này ở lần đăng nhập đầu.

Bài gồm: đặt band mục tiêu, một phần Reading (20 phút) và một phần Listening (phát một lần), tổng khoảng 30 phút. Làm xong một lần là tài khoản dùng bình thường. Muốn trình diễn nhanh, hãy làm trước bài này cho tài khoản sẽ dùng (sau mỗi lần chạy lại `demo:setup` phải làm lại). Tài khoản `ADMIN` không bị chặn.

### Kiểm duyệt viên và Premium

Seed **không** có sẵn tài khoản kiểm duyệt viên hay tài khoản Premium.

- **Kiểm duyệt viên:**
  1. Đăng nhập `demo.admin`, mở `/admin/users`, chọn một tài khoản.
  2. Đổi vai trò thành `MODERATOR`. Phải ghi lý do; thao tác được lưu vào nhật ký.
  3. Đây là quy trình có sẵn trong giao diện quản trị.
  4. Nên dùng một tài khoản tự đăng ký (`/register`, email `@example.test`, mã xác minh in ở log API) để không làm thay đổi tài khoản demo khác.
  5. Khi xong, đổi vai trò về `LEARNER`. Muốn về đúng trạng thái ban đầu, chạy lại `demo:setup`.
- **Premium:**
  - Chỉ có được bằng cách mua gói qua payOS (10.000đ / 30 ngày, tiền thật, cần `PAYMENT_PROVIDER=payos` và địa chỉ HTTPS công khai cho webhook).
  - Không có chức năng hay script nào để cấp Premium trực tiếp. Không sửa database để giả lập Premium.
  - Theo mã nguồn, tài khoản `ADMIN`, `MODERATOR` và `TEACHER` được dùng hạn mức AI của Premium và AI Coach mà không cần mua.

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

> **Cảnh báo:** đặt lại sẽ **xoá toàn bộ người dùng và dữ liệu** trong `ielts_water_demo`, gồm cả tài khoản bạn tự đăng ký, bài làm, kết quả kiểm tra đầu vào và vai trò đã đổi. Không có cách hoàn tác. Lệnh chỉ chạy trên `ielts_water_demo` ở `localhost`, không bao giờ chạm vào database khác.

Chạy lại `npm run demo:setup` (bước 3), sau khi dừng API. Nó xoá người dùng, bài làm, bài viết, đặt lịch, đơn hàng, sổ cái và các trận Arena trong `ielts_water_demo`, xoá trong MinIO các ảnh đại diện, file ghi âm và tài liệu gia sư mà database demo đang tham chiếu (chỉ các khoá đọc từ database demo), rồi dựng lại. Giọng đọc của giám khảo AI được lưu đệm trong MinIO không gắn với người dùng nên không bị xoá. Sổ cái bị khoá chống sửa/xoá bằng trigger của database; script tạm tắt trigger đó, chỉ trong `ielts_water_demo` và trong một transaction, rồi bật lại. Database `ielts_water` không bị chạm tới.

Muốn xoá hẳn database demo: `DROP DATABASE` không xoá các file trong MinIO, nên 7 ảnh đại diện của lần dựng gần nhất sẽ còn lại (vài chục KB, vô hại; xoá tay trong bảng điều khiển MinIO ở `http://localhost:19001` nếu muốn): `docker exec demo-postgres psql -U ielts_water -d postgres -c "DROP DATABASE ielts_water_demo"`.

## 8. Mẹo cho máy 8 GB RAM

- Chỉ bật cái cần: Postgres, MinIO, API (một tiến trình Node), web bản build. Không chạy `next dev`, `nest start --watch`, Expo hay vitest song song.
- API: chỉ dùng `npm run demo:start`, **không bao giờ** `npm run start` (lệnh đó bỏ qua mọi lớp bảo vệ và cấu hình demo, sẽ dùng database dev và email thật). Web: `npm run build` + `npm run start` thay vì `next dev`.
- Trước demo: đóng Docker Desktop dashboard, bỏ các container không dùng (`docker ps`), đóng bớt tab trình duyệt. Có thể giới hạn bộ nhớ của Docker Desktop (WSL2) khoảng 2 GB trong `%UserProfile%\.wslconfig`.
- Nếu phải chạy test: `npx vitest run --maxWorkers=2`.
- Sau demo: dừng API và web (Ctrl+C), rồi `docker stop demo-postgres demo-minio`.
- Demo Arena cần hai trình duyệt (hoặc một cửa sổ ẩn danh) đăng nhập bằng hai học viên khác nhau.

## 9. Dữ liệu trưng bày cho database chia sẻ

Mục này dành cho người quản lý môi trường chia sẻ của nhóm, không cần cho demo local.

Database chia sẻ (`ielts_water_shared`, bạn bè truy cập qua tunnel) chỉ có người đăng ký thật: chưa có bài cộng đồng, gia sư hay trận Arena nào. Lệnh `npm run seed:showcase` thêm dữ liệu mẫu để ứng dụng trông như đã có người dùng. Đây là ngoại lệ do chủ dự án yêu cầu so với nguyên tắc "không có tài khoản Arena giả" ở đầu tài liệu: các trận Arena này được dựng sẵn, và được đánh dấu rõ là demo (bên dưới).

**Cái được thêm vào**

- 10 học viên demo (tên Việt Nam, có ảnh đại diện chữ cái đầu, email đã xác minh) và 3 gia sư demo đã được duyệt (tiêu đề, giới thiệu, band, giá, ảnh đại diện, bản ghi duyệt trong nhật ký kiểm toán do "hệ thống" thực hiện, danh tính ghi là dữ liệu test). **Mặc định gia sư không có lịch rảnh hằng tuần, nên không ai đặt lịch (và trả tiền) được**: database chia sẻ bật payOS thật, một gia sư demo đặt được lịch sẽ nhận tiền thật mà không có người dạy. Gia sư vẫn hiện trong danh bạ. Chỉ khi cần trình diễn đặt lịch, đặt `$env:SHOWCASE_BOOKABLE_TUTORS = '1'` trước khi chạy (chạy lại với biến này sẽ thêm lịch cho gia sư đã có mà chưa có lịch; bỏ biến thì lịch đã thêm vẫn còn, phải xoá tay).
- Khoảng 18 bài cộng đồng (tiếng Việt, chủ đề học IELTS) với bình luận, bình chọn và thẻ, rải đều trong khoảng ba tuần gần nhất. Nội dung đã qua kiểm tra quy tắc chặn thông tin liên lạc của cộng đồng.
- 36 trận Arena **có xếp hạng** đã kết thúc giữa các học viên demo trong 14 ngày gần nhất, với câu hỏi lấy từ kho từ vựng thật, câu trả lời từng câu, điểm, thời gian, kết quả, `PlayerRating` và lịch sử rating. Các trận được xử lý theo thứ tự thời gian bằng đúng luật của Arena (`arena.rules.ts`: Elo bắt đầu 1200, K = 40 cho 10 ván đầu rồi 20, thắng bằng số câu đúng rồi đến tổng thời gian trả lời câu đúng), tối đa 3 trận có xếp hạng mỗi cặp mỗi ngày (UTC), không có trận bị huỷ vì không ai trả lời. Bảng xếp hạng có độ phân tán hợp lý (khoảng 1060 đến 1300).
- **Không** tạo bài làm, điểm, đánh giá AI, đặt lịch hay thanh toán.

**Cộng thêm, chạy lại được**

Script chỉ thêm, không bao giờ xoá hay sửa dòng nào không phải của nó. Tài khoản demo được tìm theo email `showcase.<tên>@example.test`. Tài khoản đã có chỉ được coi là của seed khi tên kết thúc bằng "(demo)", email đã xác minh **và** mật khẩu khớp `DEMO_PASSWORD`; nếu không, script dừng với lỗi rõ ràng và không đụng tới gì. Script cũng từ chối chạy nếu database đã có các tài khoản của `demo:setup` (`demo.*@example.test`), vì sẽ trùng gia sư và bài viết (`ielts_water_demo` đã có dữ liệu riêng từ `demo:setup`). Nếu một học viên demo đã có ván Arena không thuộc một lần seed hoàn chỉnh (`gamesPlayed > 0`), script từ chối ghi đè rating; nếu chỉ một phần các trận showcase có mặt, script giữ nguyên và cảnh báo. Tất cả học viên demo được tạo với ngày tham gia sớm hơn 22 ngày, nên không có bài, bình luận, bình chọn hay trận nào có trước tài khoản của người tạo ra nó. Bài viết, bình luận và trận Arena có id suy ra từ một khoá cố định, nên chạy lần hai thấy chúng đã có và không tạo thêm gì. Chạy lại không đổi mật khẩu của tài khoản đã có. 
**Gỡ bỏ** (không có giao diện cho việc này; chạy bằng `psql` trên đúng database, nên sao lưu trước). Xoá trận Arena của học viên demo **trước**, rồi mới xoá tài khoản (người dùng xoá kéo theo bài viết, bình luận, bình chọn, rating, lịch sử rating, hồ sơ gia sư và lịch rảnh, nhưng `ArenaMatch` không bị cascade):

```sql
BEGIN;
DELETE FROM "ArenaMatch" WHERE id IN (
  SELECT "matchId" FROM "ArenaParticipant"
  WHERE "userId" IN (SELECT id FROM "User" WHERE email LIKE 'showcase.%@example.test'));
DELETE FROM "AuditLog" WHERE "targetType" = 'TUTOR_PROFILE' AND "targetId" IN (
  SELECT id FROM "TutorProfile"
  WHERE "userId" IN (SELECT id FROM "User" WHERE email LIKE 'showcase.%@example.test'));
DELETE FROM "User" WHERE email LIKE 'showcase.%@example.test';
COMMIT;
```

Các dòng audit `tutor.approve` (actor rỗng) không bị cascade, nên câu lệnh thứ hai xoá chúng khi hồ sơ gia sư còn tồn tại; nếu bỏ qua bước này chúng chỉ còn là các dòng "hệ thống đã duyệt" mồ côi trong `/admin/audit`. Ảnh đại diện nằm trong MinIO (khoá `avatars/<userId>/...`) và **không** bị xoá theo database: xoá tay trong bảng điều khiển MinIO nếu muốn. Nếu script chạy hỏng giữa chừng (sau khi lưu ảnh, trước khi ghi database) có thể còn vài ảnh mồ côi vài chục KB, vô hại, vì mỗi ảnh dùng khoá ngẫu nhiên và chạy lại sẽ tạo ảnh mới.

**Cách chạy (PowerShell, trong `apps/api`)**

Hai container `demo-postgres` và `demo-minio` phải đang chạy, và `apps/api/.env` có STORAGE_DRIVER cùng các biến S3_* (để lưu ảnh đại diện). Script không đọc `DATABASE_URL`.

```powershell
$env:SHOWCASE_DATABASE_URL = 'postgresql://<user>:<mật-khẩu>@localhost:15432/ielts_water_shared'
$env:DEMO_PASSWORD = '<mật khẩu cho các tài khoản demo, từ 10 ký tự>'
npm run seed:showcase
```

Lệnh dùng `tsc` biên dịch sang thư mục riêng `.showcase-dist` (không đụng `dist`), nên có thể chạy khi API đang chạy từ `dist`. Kết thúc, lệnh in số dòng đã tạo và số dòng đã có sẵn cho từng loại, không in bí mật.

**Các lớp bảo vệ cứng** (`showcase-guards.ts`): `SHOWCASE_DATABASE_URL` là bắt buộc (không có mặc định); từ chối nếu `NODE_ENV=production`, nếu máy chủ không phải `localhost`/`127.0.0.1`, nếu tên database không đúng `ielts_water_shared` hoặc `ielts_water_demo`, hoặc nếu địa chỉ có query string, fragment, hay phần đường dẫn không đúng từng ký tự tên database (không chấp nhận tên viết dưới dạng mã hoá phần trăm như `ielts_water_%73hared`, chữ hoa, dấu `/` thừa hay `/../`). Riêng mật khẩu trong địa chỉ vẫn được mã hoá phần trăm bình thường (`@` thành `%40`). `DEMO_PASSWORD` bắt buộc, dài 10 đến 128 ký tự, chỉ được băm, không bao giờ in ra.

**Kiểm thử**: `test/showcase-seed.e2e-spec.ts` chạy lõi của seed với Prisma client được truyền vào và storage giả trên database dev `ielts_water` (`TEST_DATABASE_URL=postgresql://ielts_water:ielts_water_dev@localhost:15432/ielts_water`), dùng không gian tên tạm rồi xoá sạch: kiểm tra idempotency, không dòng nào không phải của seed bị đổi, rating và lịch sử khớp với phép phát lại Elo, giới hạn cặp mỗi ngày, nội dung qua quy tắc liên lạc. Lớp bảo vệ của CLI được kiểm bằng test thuần, không cần database.

## 10. Lỗi thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| `demo:setup` báo thiếu hoặc sai `DEMO_PASSWORD` | Đặt `$env:DEMO_PASSWORD = '...'` (10–200 ký tự, dùng dấu nháy đơn) trong **cùng** cửa sổ terminal rồi chạy lại. |
| `demo:setup` báo "File storage is not configured" | `apps/api/.env` chưa có `STORAGE_DRIVER=s3` và các biến `S3_*` (mục 1). |
| API không khởi động, báo thiếu một biến `S3_*` | Khi đã đặt `STORAGE_DRIVER`, mọi biến `S3_*` đều bắt buộc. Điền đủ hoặc để trống `STORAGE_DRIVER`. |
| API không khởi động vì `PAYMENT_PROVIDER` | Giá trị `mock`, `sepay` đã bị gỡ. Chỉ dùng `payos` (kèm ba khoá `PAYOS_*`) hoặc để trống / `none`. |
| Lỗi không tìm thấy Prisma client hoặc `src/generated/prisma` | Chạy `cd apps/api; npx prisma generate`. |
| `demo:setup` từ chối địa chỉ database | Chỉ chấp nhận `ielts_water_demo` trên `localhost`/`127.0.0.1`, không có query string. Ký tự đặc biệt trong mật khẩu phải mã hoá phần trăm (`@` thành `%40`). |
| Không kết nối được database | Container chưa chạy (`docker ps`; `docker start demo-postgres demo-minio`) hoặc cổng 15432 đã bị chương trình khác dùng. |
| Cổng 3000 hoặc 3001 đã bị dùng | Tắt tiến trình đang chiếm cổng (một bản web/API khác đang chạy) rồi chạy lại. |
| Danh sách gia sư trống | MinIO chưa chạy hoặc khoá S3 không khớp `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD`. Sửa rồi chạy lại `demo:setup`. |
| Chức năng AI báo "chưa khả dụng" | Chưa đặt `AI_PROVIDER=gemini` và `GEMINI_API_KEY`, hoặc tài khoản đã dùng hết hạn mức AI trong 24 giờ (hạn mức xem ở hướng dẫn sử dụng, phần Premium). Kiểm tra khoá bằng `npm run ai:check`. |
| Speaking không có điểm phát âm | Chưa cấu hình Azure Speech (`PRONUNCIATION_PROVIDER=azure`). Ghi âm vẫn lưu và nghe lại được. |
| Listening không phát âm thanh | Trình duyệt không có giọng đọc tiếng Anh. Dùng Chrome hoặc Edge bản mới. |
| Đăng nhập xong luôn bị chuyển tới `/placement` | Đúng thiết kế: tài khoản học viên phải làm bài kiểm tra đầu vào một lần (mục 6). |
| Không thấy mã xác minh email | Ở chế độ demo, email không được gửi: mã in trong log của terminal chạy `demo:start`. |
| Đặt lịch báo thanh toán chưa sẵn sàng | `PAYMENT_PROVIDER` đang tắt. Các buổi học đã seed vẫn xem, huỷ, hoàn tiền được (mục 4). |
| Lỡ chạy `npm run start` trong `apps/api` | Lệnh này dùng database dev trong `.env` và email thật. Dừng lại, dùng `npm run demo:start`. |
